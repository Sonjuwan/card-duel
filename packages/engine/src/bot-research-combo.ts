import type {Action,Card,Catalog,GameState,PlayerId} from './types.ts';

export type ComboPlan='spell-chain'|'health-conversion';
export type ComboTuning=Readonly<{survival?:number;preserve?:number;fallback?:number}>;
type Roles={starter:boolean;link:boolean;payoff:boolean;cycle:boolean;defense:boolean};
export function comboRoles(card:Card,plan:ComboPlan):Roles{
  const effects=card.kind==='spell'?card.effects??[]:card.kind==='minion'?card.battlecry??[]:[];
  const triggers=card.kind==='minion'?card.triggers??[]:[];
  const spellTrigger=triggers.some(t=>['friendlySpellCast','friendlySpellPlayed','friendlyCardPlayed','anySpellPlayed'].includes(t.event));
  const effectsAre=(...kinds:string[])=>effects.some(effect=>kinds.includes(effect.kind));
  return {
    starter:plan==='spell-chain'?effectsAre('discountNextSpell','gainMana'):effectsAre('multiplyHealth','buff'),
    link:plan==='spell-chain'?card.kind==='spell'&&card.cost<=3:card.kind==='minion'&&card.health>2,
    payoff:plan==='spell-chain'?spellTrigger:effectsAre('attackToHealth'),
    cycle:effectsAre('draw','drawDiscounted')||triggers.some(t=>t.effects.some(e=>e.kind==='draw')),
    defense:effectsAre('damage','destroy','freeze','heal','armor','silence','bounce')||card.kind==='minion'&&!!card.keywords?.includes('taunt'),
  };
}
export function comboOpening(cards:readonly Card[],plan:ComboPlan){
  const roles=cards.map(card=>comboRoles(card,plan));
  const early=cards.some((card,i)=>card.cost<=3&&(card.kind==='minion'||roles[i].defense));
  const connected=cards.some((card,i)=>roles[i].payoff&&cards.some((other,j)=>i!==j
    && (roles[j].starter||roles[j].link)&&card.cost+other.cost<=4));
  return {early,connected,score:(early?.75:0)+(connected?.85:0)};
}
type Force={board:ReadonlyArray<{attack:number;health:number;keywords?:readonly string[]}>;health:number;armor:number;weapon?:{attack:number}|null};
export function comboPressure(own:Force,enemy:Force){
  const attack=enemy.board.reduce((sum,minion)=>sum+Math.max(0,minion.attack),enemy.weapon?.attack??0);
  const blockers=own.board.reduce((sum,minion)=>sum+(minion.keywords?.includes('taunt')?minion.health:0),0);
  return attack-blockers-own.health-own.armor;
}
export function comboUse(before:GameState,after:GameState,actor:PlayerId,action:Action,plan:ComboPlan,tuning?:ComboTuning){
  const empty={bonus:0,spentWithoutPurpose:false,answeredDanger:false};
  if(action.type!=='playCard')return empty;
  const own=before.players[actor],enemy=before.players[actor===0?1:0],afterOwn=after.players[actor],afterEnemy=after.players[actor===0?1:0];
  const instance=own.hand.find(card=>card.instanceId===action.instanceId);
  if(!instance)return empty;
  const card=before.catalog[instance.cardId],role=comboRoles(card,plan);
  const priorPressure=comboPressure(own,enemy),nextPressure=comboPressure(afterOwn,afterEnemy);
  const answeredDanger=priorPressure>=0&&nextPressure<0;
  if(!role.starter&&!role.payoff){
    const develops=card.kind==='minion'&&card.cost<=3&&own.board.length<3&&afterOwn.board.length>own.board.length;
    return {bonus:answeredDanger?.8+(tuning?.survival??0):develops?(tuning?.fallback??0):0,spentWithoutPurpose:false,answeredDanger};
  }
  const useful=enemy.health-afterEnemy.health>0||enemy.board.length>afterEnemy.board.length||afterOwn.hand.length>=own.hand.length;
  const boardPartner=plan==='spell-chain'&&role.starter&&own.board.some(minion=>!minion.silenced&&comboRoles(before.catalog[minion.cardId],plan).payoff);
  const rest=own.hand.filter(item=>item.instanceId!==instance.instanceId).map(item=>before.catalog[item.cardId]);
  const partner=rest.some(other=>{
    const r=comboRoles(other,plan);
    return (role.payoff?r.starter||(plan==='spell-chain'&&r.link):r.payoff)&&
      other.cost<=afterOwn.mana+(plan==='spell-chain'&&role.starter?2:0);
  });
  const target=action.target?.kind==='minion'?action.target.instanceId:undefined;
  const usableBody=plan==='spell-chain'||!!target&&own.board.some(minion=>minion.instanceId===target&&minion.attacksRemaining>0);
  const actualWindow=boardPartner||partner&&usableBody;
  const spending=card.kind==='spell'||role.payoff;
  const spentWithoutPurpose=spending&&!useful&&!actualWindow&&!answeredDanger&&after.phase!=='finished';
  return {bonus:answeredDanger?1.15+(tuning?.survival??0):actualWindow?.55:spentWithoutPurpose?(priorPressure>=0?-.2:-.9-(tuning?.preserve??0)):0,spentWithoutPurpose,answeredDanger};
}
