import {boardSize,boardSlotForIndex} from './pirate-trial.ts';
import { applyAction, createGame, RuleError } from './engine.ts';
import { canAttackHeroOnEntry, availableTargets, hasKeyword, effectiveTargetRule, spellSelectsTwoTargets,spellAllowsSingleTarget } from './effects.ts';
import type { Character } from './effects.ts';
import { getHeroPower } from './hero-powers.ts';
import { currentCost } from './costs.ts';
import type { Action, Card, Catalog, Deck, GameState, PlayerId, Target, TargetRule } from './types.ts';
function toTarget(c:Character):Target{return c.kind==='hero'?{kind:'hero',player:c.player}:{kind:'minion',instanceId:c.minion.instanceId};}
function targets(s:GameState,actor:PlayerId,rule:TargetRule|undefined,optional=false,spellOrPower=false,position?:number):(Target|undefined)[]{if(!rule)return[undefined];const list=availableTargets(s,actor,rule,spellOrPower,position).map(toTarget);return list.length?list:optional?[undefined]:[];}
export function candidates(s:GameState,actor:PlayerId):Action[]{
  if(s.phase==='finished')return[];
  const p=s.players[actor],enemy=actor===0?1:0;
  if(s.phase==='mulligan')return p.mulliganDone?[]:[{type:'mulligan',replace:p.hand.filter(c=>s.catalog[c.cardId].cost>=4).map(c=>c.instanceId)}];
  if(s.activePlayer!==actor)return[];
  if(s.pendingChoice)return s.pendingChoice.owner===actor?s.pendingChoice.cards.map(c=>({type:'chooseDeckCard',instanceId:c.instanceId})):[];
  const list:Action[]=[];
  const attackTargets:Target[]=[{kind:'hero',player:enemy},...s.players[enemy].board.filter(m=>!hasKeyword(m,'stealth')).map(m=>({kind:'minion' as const,instanceId:m.instanceId}))];
  for(const a of p.board)if(a.attacksRemaining>0&&a.attack>0&&a.attackBlockedThrough===undefined&&a.frozenThroughTurn===undefined&&a.boundThroughTurn===undefined&&(a.silenced||!(s.catalog[a.cardId].kind==='minion'&&(s.catalog[a.cardId] as import('./types.ts').MinionCard).noAttack)))for(const target of attackTargets)if(target.kind==='minion'||canAttackHeroOnEntry(a,s.turn))list.push({type:'attack',attackerId:a.instanceId,target});
  if(p.heroAttacksRemaining>0&&p.heroAttack+(p.weapon?.attack??0)>0&&p.heroFrozenThroughTurn===undefined&&p.heroBoundThroughTurn===undefined)for(const target of attackTargets)list.push({type:'heroAttack',target});
  function addCardActions(card:Card,instanceId:string,position:number|undefined,choice?:number){
    if(card.kind==='minion'&&card.maxBattlecryTargets){
      const legal=availableTargets(s,actor,card.multiBattlecryTargetRule??'enemyCharacter').sort((a,b)=>{
        const priority=(c:Character)=>c.kind==='minion'?c.minion.attack:s.players[c.player].heroAttack+(s.players[c.player].weapon?.attack??0);
        return priority(b)-priority(a);
      });
      list.push({type:'playCard',instanceId,position:position===undefined?undefined:boardSlotForIndex(s,actor,position),targets:card.multiBattlecryTargetRule==='friendlyMinion'&&legal.length<2?[]:legal.slice(0,card.maxBattlecryTargets).map(toTarget)});
      return;
    }
    const rule=effectiveTargetRule(card,p.cardsPlayedThisTurn>0,choice,{player:p,turn:s.turn});
    const legal=targets(s,actor,rule,card.kind==='minion'||card.kind==='weapon',card.kind==='spell',position);
    const paired=legal.length>1&&spellSelectsTwoTargets(card,choice);
    for(const [index,target] of legal.entries()){
      const action={type:'playCard' as const,instanceId,target,position:position===undefined?undefined:boardSlotForIndex(s,actor,position),...(choice===undefined?{}:{choice})};
      if(paired){
        for(const secondTarget of legal.slice(index+1))list.push({...action,secondTarget});
      }
      if(!paired||spellAllowsSingleTarget(card,choice))list.push(action);
    }
  }
  for(const h of p.hand){
    const card=s.catalog[h.cardId];
    if(currentCost(card,s.catalog,actor,[s.players[0].board,s.players[1].board],p.weapon,h.costDiscount,p.nextSecretFree,p.minionsPlayedThisTurn,{...p,handCount:p.hand.length,turn:s.turn,zeroCostCopy:h.zeroCostCopy})>p.mana)continue;
    if(card.kind==='minion'&&(card.requiresFriendlySacrifice?!p.board.some(m=>m.health>0):boardSize(s,actor)>=7))continue;
    const choices=card.kind==='spell'||card.kind==='minion'?card.choices:undefined;
    const position=card.kind==='minion'?Math.floor(p.board.length/2):undefined;
    if(choices)for(const [choice] of choices.entries())addCardActions(card,h.instanceId,position,choice);
    else addCardActions(card,h.instanceId,position);
  }
  const power=getHeroPower(p);if(!p.heroPowerDisabled&&!p.heroPowerUsed&&p.mana>=power.cost)for(const target of targets(s,actor,power.targetRule,false,true))list.push({type:'heroPower',target});
  return list;
}
/** Noncompetitive test agent. Tries actions through the same engine as a human. */
export function simulate(catalog:Catalog,decks:[Deck,Deck],seed:number,onStep?:(state:GameState,action:Action)=>void):GameState{
  let s=createGame(catalog,decks,{seed}),botSeed=seed^0x12345678;
  const next=()=>{botSeed=(Math.imul(botSeed,1664525)+1013904223)>>>0;return botSeed/4294967296;};
  let turn=s.turn;
  const playedCopies=new Set<string>();
  for(let i=0;i<600;i++){
    if(s.phase==='finished')return s;
    const actor=s.phase==='mulligan'?(s.players[0].mulliganDone?1:0):s.activePlayer;
    if(turn!==s.turn){turn=s.turn;playedCopies.clear();}
    const optionCopy=(action:Action)=>{
      if(action.type!=='playCard')return;
      const card=s.players[actor].hand.find(card=>card.instanceId===action.instanceId);
      if(card?.zeroCostCopy)return card.cardId;
    };
    // The test agent should sample varied actions, even when a spell can be
    // recovered at zero cost again during the same turn.
    const options=candidates(s,actor).filter(action=>{
      const id=optionCopy(action);
      return !id||!playedCopies.has(id);
    });
    for(let j=options.length-1;j>0;j--){const k=Math.floor(next()*(j+1));[options[j],options[k]]=[options[k],options[j]];}
    if(s.phase==='playing')options.push({type:'endTurn'});
    let done=false;
    for(const action of options){try{const id=optionCopy(action);s=applyAction(s,actor,action);if(id)playedCopies.add(id);onStep?.(s,action);done=true;break;}catch(e){if(!(e instanceof RuleError))throw e;}}
    if(!done)throw new Error('No legal simulation action');
  }
  throw new Error('Simulation exceeded 600 actions');
}
