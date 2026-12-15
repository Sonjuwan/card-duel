import type {GameState,Minion,PlayerId,OriginalAbility,Effect,CardInstance} from './types.ts';
import {resolveEffects,hero,minions,randomCard} from './effects.ts';
import type {EffectContext,EffectOps,Character} from './effects.ts';
import {other,requireRule} from './rules.ts';
import {boardSize} from './pirate-trial.ts';

export function abilitySources(s:GameState,owner:PlayerId,ability:OriginalAbility){
  return s.players[owner].board.filter(m=>{
    const c=s.catalog[m.cardId];
    return m.health>0&&!m.silenced&&c?.kind==='minion'&&c.originalAbility===ability;
  });
}
export function once(s:GameState,m:Minion){
  if(m.originalUsedTurn===s.turn)return false;
  m.originalUsedTurn=s.turn;
  return true;
}
const discount=(item:CardInstance|undefined,n:number)=>{
  if(item&&n>0)item.costDiscount=(item.costDiscount??0)+n;
};
export function triggerSacrifice(s:GameState,id:PlayerId,victim:Minion,ops:EffectOps){
  if(s.activePlayer!==id)return;
  for(const m of abilitySources(s,id,'sacrificeDiscount')){
    if(m===victim||!once(s,m))continue;
    const demons=s.players[id].hand.filter(c=>{const d=s.catalog[c.cardId];return d.kind==='minion'&&d.tribe==='demon';});
    discount(randomCard(s,demons),s.catalog[victim.cardId].cost);
  }
  for(const m of abilitySources(s,id,'sacrificeDemon')){
    if(m!==victim&&once(s,m))(s.players[id].pendingDemons??=[]).push(m.instanceId);
  }
}
export function afterBeastKill(s:GameState,a:Character,ops:EffectOps){
  if(a.kind!=='minion'||s.activePlayer!==a.player)return;
  const card=s.catalog[a.minion.cardId];
  if(card.kind!=='minion'||card.tribe!=='beast')return;
  for(const m of abilitySources(s,a.player,'beastStudy'))if(once(s,m))ops.draw(a.player);
  for(const m of abilitySources(s,a.player,'greaterBeast')){
    resolveEffects(s,[{kind:'searchDeck',cardKind:'minion',tribe:'beast',count:1,minCost:card.cost+1}],{owner:a.player,source:{kind:'minion',player:a.player,minion:m}},ops);
  }
}

type OriginalOp=Extract<Effect,{kind:'original'}>['op'];
export function resolveOriginal(op:OriginalOp,s:GameState,ctx:EffectContext,ops:EffectOps){
  const id=ctx.owner,p=s.players[id],enemy=other(id);
  const chosen=ctx.chosen,source=ctx.source?.kind==='minion'?ctx.source.minion:undefined;
  const run=(effects:Effect[],target=chosen)=>resolveEffects(s,effects,{...ctx,chosen:target},ops);
  const self=(m:Minion):Character=>({kind:'minion',player:id,minion:m});
  const living=()=>p.board.filter(m=>m.health>0);
  const handMinions=p.hand.filter(item=>s.catalog[item.cardId].kind==='minion');
  const recruit=(m:Minion)=>m.cardId==='__squire';
  const summonDemon=()=>{
    const item=randomCard(s,handMinions.filter(c=>{const d=s.catalog[c.cardId];return d.kind==='minion'&&d.tribe==='demon';}));
    if(!item||boardSize(s,id)>=7||!p.hand.includes(item))return;
    p.hand.splice(p.hand.indexOf(item),1);
    ops.summon(id,item.cardId,item);
    return s.catalog[item.cardId].cost;
  };
  switch(op){
    case 'drawAfterHeroAttack':if(p.heroAttacksMadeThisTurn)run([{kind:'draw',amount:2}]);break;
    case 'armorDiscount':{
      const max=Math.max(...handMinions.map(item=>s.catalog[item.cardId].cost));
      discount(randomCard(s,handMinions.filter(item=>s.catalog[item.cardId].cost===max)),Math.min(4,p.armor));break;
    }
    case 'kingShockwave':{
      const before=living().filter(m=>m!==source).map(m=>({m,h:m.health}));
      run([{kind:'damage',amount:3,target:'otherMinions'}]);
      const survived=before.filter(({m,h})=>p.board.includes(m)&&m.health>0&&m.health<h);
      if(survived.length)ops.armor(id,survived.length*2);
      break;
    }
    case 'lockedBolts':
      for(let i=0;i<p.lockedMana&&s.phase==='playing'&&s.players[enemy].board.length;i++)
        run([{kind:'damage',target:'randomEnemyMinion',amount:1}]);
      break;
    case 'overloadInsight':
      for(let i=0;i<2&&s.phase==='playing';i++){
        const n=p.hand.length;ops.draw(id);
        const item=p.hand[n];if(!item)continue;
        const c=s.catalog[item.cardId];
        const effects=c.kind==='spell'?c.effects:c.kind==='minion'||c.kind==='weapon'?c.battlecry:undefined;
        if(effects?.some(e=>e.kind==='overload'))discount(item,2);
      }break;
    case 'lockedGrowth':if(p.lockedMana)run([{kind:'buff',target:'self',attack:p.lockedMana*2,health:p.lockedMana*2}]);break;
    case 'discountSpell':discount(randomCard(s,p.hand.filter(c=>['spell','secret'].includes(s.catalog[c.cardId].kind))),1);break;
    case 'copyPreviousPlay':{
      const copy=randomCard(s,p.originalPlays??[]);
      if(copy)ops.addCard(id,copy);break;
    }
    case 'returnAndSummon':if(chosen?.kind==='minion'){
      const cardId=chosen.minion.cardId;
      run([{kind:'bounce',target:'chosen'}]);
      ops.summon(id,cardId);
    }break;
    case 'callRecruits':run([{kind:'summon',cardId:'__squire',count:living().some(recruit)?2:1}]);break;
    case 'shieldRecruit':if(chosen?.kind==='minion'&&recruit(chosen.minion))run([{kind:'giveKeyword',keyword:'divineShield',target:'chosen'}]);break;
    case 'trainRecruit':if(ctx.eventTarget?.kind==='minion'&&recruit(ctx.eventTarget.minion))
      run([{kind:'buff',target:'eventTarget',attack:1,health:0}]);break;
    case 'promoteRecruits':for(const m of living().filter(recruit))run([{kind:'transform',target:'chosen',cardId:'royal_knight_44'}],self(m));break;
    case 'packHunt':if(chosen?.kind==='minion'){
      for(const m of living()){
        const c=s.catalog[m.cardId];
        if(s.phase!=='playing'||!s.players[enemy].board.includes(chosen.minion))break;
        if(c.kind==='minion'&&c.tribe==='beast'&&m.attack>0&&m.health>0&&p.board.includes(m)&&m.frozenThroughTurn===undefined&&m.boundThroughTurn===undefined)ops.fight?.(self(m),chosen);
      }
    }break;
    case 'rootDraw':p.rootDraw=true;break;
    case 'chooseDiscount':if(handMinions.length)s.pendingChoice={owner:id,cards:handMinions,handDiscount:5,originalDiscount:true};break;
    case 'elderTrees':if(p.maxMana===10)run([{kind:'summon',cardId:'cenarius_treant',count:2,attack:5,health:5}]);break;
    case 'sacrificeGain':if(chosen?.kind==='minion')run([{kind:'destroy',target:'chosen'},{kind:'buff',target:'self',attack:2,health:2}]);break;
    case 'doubleSacrifice':{
      requireRule(chosen?.kind==='minion'&&ctx.secondChosen?.kind==='minion','아군 하수인 둘을 선택하세요.');
      run([{kind:'destroy',target:'chosen'}]);run([{kind:'destroy',target:'chosen'}],ctx.secondChosen);
      summonDemon();break;
    }
    case 'demonOath':{
      const cost=summonDemon();
      if(cost)ops.damage(hero(id),cost,{owner:id,source:'spell'});
      break;
    }
    case 'echoElemental':if((p.spellsPlayedThisTurn??0)>1)ops.summon(id,'arcane_elemental_32');break;
    case 'spellElemental':{
      const cost=ctx.eventCardId?s.catalog[ctx.eventCardId].cost:0;
      if(cost)run([{kind:'summon',cardId:'arcane_star',count:1,attack:cost,health:cost}]);break;
    }
    case 'faithBond':if(chosen?.kind==='minion'){
      const damaged=chosen.minion.health<chosen.minion.maxHealth;
      run([{kind:'buff',target:'chosen',attack:0,health:2}]);
      if(damaged)run([{kind:'heal',target:'chosen',amount:2}]);
    }break;
    case 'shadowCopy':if(chosen?.kind==='minion'){
      const cardId=chosen.minion.cardId;
      run([{kind:'damage',target:'chosen',amount:2}]);ops.addCard(id,cardId);
    }break;
    case 'exchangeHealth':{
      requireRule(chosen?.kind==='minion'&&ctx.secondChosen?.kind==='minion'&&ctx.secondChosen.player!==chosen.player,'양측 하수인을 하나씩 선택하세요.');
      const a=chosen.minion,b=ctx.secondChosen.minion;
      [a.health,b.health]=[b.health,a.health];
      for(const m of [a,b])m.maxHealth=Math.max(m.maxHealth,m.health);
      break;
    }
    case 'sanctuary':{
      let total=0;
      for(const m of living()){
        const before=m.health;
        run([{kind:'heal',amount:m.maxHealth-m.health,target:'chosen'}],self(m));
        total+=Math.max(0,m.health-before);
      }
      for(let i=0;i<total&&s.phase==='playing'&&s.players[enemy].board.length;i++)
        run([{kind:'damage',target:'randomEnemyMinion',amount:1}]);
      break;
    }
  }
}
