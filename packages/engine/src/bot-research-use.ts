import {cardRoles} from './deck-strategies.ts';
import type {Action,Card,Catalog,GameState,PlayerId,PlayerView} from './types.ts';

export function hasUnconditionalStartClear(card: Card | undefined): boolean {
  return card?.kind === 'minion' && Boolean(card.startTurn?.some(effect =>
    effect.kind === 'destroy' && effect.target === 'allMinions' && !effect.condition));
}

export function hasKnownOwnEndBoardEffect(card: Card | undefined, kind: 'all' | 'damage' = 'all'): boolean {
  return card?.kind === 'minion' && Boolean(card.endTurn?.length && card.endTurn.every(effect =>
    !effect.condition && ((kind === 'all' && effect.kind === 'summon') || effect.kind === 'damage' &&
      (effect.target === 'self' || effect.target === 'otherCharacters') && effect.amountMax === undefined)));
}

export function canMarkOwnEndRemoval(card: Card | undefined): boolean {
  return card?.kind==='spell'&&card.targetRule==='friendlyMinion'&&Boolean(card.effects?.some(effect=>
    effect.kind==='deferredDestroy'&&effect.target==='chosen'&&effect.timing==='endTurn'&&!effect.condition));
}

export function canBorrowAnOpponentMinion(card: Card | undefined): boolean {
  return card?.kind==='spell'&&Boolean(card.effects?.some(effect=>
    effect.kind==='temporaryControl'&&effect.target==='chosen'&&!effect.condition));
}

export function researchOpeningReplacements(view:PlayerView,catalog:Catalog,baseline:readonly string[],deck?:readonly string[],legalCurve?:(ids:readonly string[])=>number,actor=view.activePlayer):string[]{
  const hand=view.self.hand, fixed=view.self.featuredOpeningId;
  const early=(card:Card)=>card.kind==='minion'&&card.cost<=3;
  const opportunity=(deck??[]).map(id=>catalog[id]).filter(card=>card&&early(card)).length/Math.max(deck?.length??0,1);
  const aggressive=['hunter','rogue','pirate'].includes(view.opponent.heroClass);
  const behind=view.firstPlayer!==actor;
  const roles=hand.map(item=>cardRoles(catalog[item.cardId],catalog));
  let best=-Infinity, replace=[...baseline];
  for(let mask=0;mask<2**hand.length;mask++){
    const keep=hand.map((_,index)=>Boolean(mask&(1<<index)));
    if(fixed && !keep[hand.findIndex(item=>item.instanceId===fixed)])continue;
    const cards=hand.filter((_,index)=>keep[index]).map(item=>catalog[item.cardId]);
    const removal=roles.filter((role,index)=>keep[index]&&role.removal>0&&catalog[hand[index].cardId].cost<=3).length;
    const bodies=cards.filter(early);
    const discount=cards.some(card=>card.id==='preparation')&&cards.some(card=>card.kind==='spell'&&card.cost>=2&&card.cost<=4);
    const paired=cards.some(card=>card.id==='precise_stab')&&cards.some(card=>card.id==='shadow_duelist')&&bodies.some(card=>card.cost<3);
    const costs=bodies.map(card=>card.cost).sort((a,b)=>a-b);
    const curve=[1,2,3];
    if(behind&&costs[0]===2)curve[0]=2;
    let score=(hand.length-cards.length)*(.35+.65*opportunity)+(paired?1.05:0)+(discount?.65:0);
    if(legalCurve)score+=legalCurve(hand.filter((_,index)=>keep[index]).map(item=>item.instanceId));
    else for (const mana of curve) if(costs.length&&costs[0]<=mana){score+=1.25+.25*(4-mana);costs.shift();}
    score+=removal?aggressive?.95:.55:0;
    score-=Math.max(0,removal-1)*.40;
    score+=roles.reduce((n,role,index)=>n+(keep[index]&&catalog[hand[index].cardId].kind==='weapon'&&catalog[hand[index].cardId].cost<=3?Math.min(1.1,role.tempo*.45):0),0);
    if(score>best){best=score;replace=hand.filter((_,index)=>!keep[index]).map(item=>item.instanceId);}
  }
  return replace;
}

export function researchUseAdjustment(before:GameState,after:GameState,actor:PlayerId,action:Action):number{
  if(action.type!=='playCard'||after.phase==='finished')return 0;
  const own=before.players[actor],enemy=before.players[actor===0?1:0],item=own.hand.find(card=>card.instanceId===action.instanceId);
  if(!item)return 0;
  const card=before.catalog[item.cardId];
  if(card.kind!=='spell'||!card.effects?.some(effect=>effect.kind==='damage'||effect.kind==='destroy'))return 0;
  const pressure=enemy.board.reduce((total,minion)=>total+Math.max(0,minion.attack),0);
  const boardLoss=enemy.board.length-after.players[actor===0?1:0].board.length;
  if(pressure>=own.health+own.armor-3&&boardLoss>0)return Math.min(boardLoss,3)*.45;
  if(action.target?.kind==='hero'&&boardLoss===0&&pressure>=4&&own.hand.length<5)return -.45;
  return 0;
}

export function drawsFromOwnDeck(card:Card):boolean{
  return card.kind==='spell'&&!!card.effects?.some(e=>e.kind==='draw'&&e.side!=='enemy');
}

export function mayDrawWhenPlayed(state:GameState,actor:PlayerId,action:Action):boolean{
  if(action.type!=='playCard')return false;
  const own=state.players[actor], played=own.hand.find(item=>item.instanceId===action.instanceId);
  const card=played&&state.catalog[played.cardId];
  return !!card&&(drawsFromOwnDeck(card)||card.kind==='spell'&&own.board.some(minion=>{
    const source=state.catalog[minion.cardId];
    return !minion.silenced&&source.kind==='minion'&&source.triggers?.some(trigger=>
      ['friendlySpellCast','friendlySpellPlayed','anySpellPlayed'].includes(trigger.event)
      &&trigger.effects.some(effect=>effect.kind==='draw'&&effect.side!=='enemy'));
  }));
}

/** A development-only, reproducible sample of explicitly supplied known cards.
 * Sorting drops caller input order and instance identity before choosing cards. */
export function drawSamples(known:readonly string[],seed:number,sampleCount=4):string[]{
  const pool=[...known].sort(),sample:string[]=[];
  let random=seed>>>0;
  while(pool.length&&sample.length<sampleCount){
    random=(Math.imul(random,1664525)+1013904223)>>>0;
    sample.push(pool.splice(random%pool.length,1)[0]);
  }
  return sample;
}
