import {deployedTypes} from './deployment.ts';
import type { Card,Catalog,Deployment,Minion,PlayedCosts,PlayerId,ReservedCost,Tribe,Weapon } from './types.ts';

export function costReservationMatches(card:Card,r:ReservedCost,turn:number):boolean {
  const matches=r.cardKind==='any'||card.kind===r.cardKind||(r.cardKind==='spell'&&card.kind==='secret');
  return turn>=r.from&&turn<=r.until&&matches&&card.cost>=(r.minCost??0)&&(!r.tribe||card.kind==='minion'&&card.tribe===r.tribe);
}

/** Calculate the current price using only public board/weapon data. Used by both server and UI. */
export function currentCost(card:Card,catalog:Catalog,owner:PlayerId,boards:[Minion[],Minion[]],weapon:Weapon|null,discount=0,nextSecretFree=false,minionsPlayed=0,context:{handCount?:number;health?:number;maxHealth?:number;nextSpellDiscount?:number;freeSpellsThisTurn?:boolean;reservedCosts?:ReservedCost[];deployments?:Deployment[];playedMinionTribes?:Tribe[];playedCosts?:PlayedCosts;turn?:number;halfNextSpell?:true;highestSpellBaseCost?:number;friendlyDeathsByTribe?:Partial<Record<Tribe,number>>;zeroCostCopy?:true}={}):number {
  if(context.zeroCostCopy)return 0;
  if(nextSecretFree&&card.kind==='secret')return 0;
  let cost=card.cost;
  const kind=card.kind==='coin'||card.kind==='secret'?'spell':card.kind;
  if(kind==='spell'&&context.freeSpellsThisTurn)return 0;
  const modifiers:{amount:number;minimum?:number;order:number}[]=[];
  const applied=new Set<string>();
  for(const side of [0,1] as const)for(const m of boards[side]){
    if(m.health<=0||m.silenced)continue;
    const source=catalog[m.cardId];if(source?.kind!=='minion')continue;
    for(const aura of source.costAuras??[]){
      if(aura.side==='friendly'&&side!==owner)continue;
      if(aura.kind!=='any'&&aura.kind!==kind)continue;
      if(aura.minCost!==undefined&&card.cost<aura.minCost)continue;
      if(aura.firstSpellOnly&&(context.playedCosts?.spell??-1)>=(aura.minCost??0))continue;
      if(aura.firstMinionOnly&&(aura.minCost===undefined?minionsPlayed>0:(context.playedCosts?.minion??-1)>=aura.minCost))continue;
      if(aura.firstTribeOnly&&aura.tribe&&(aura.minCost===undefined?context.playedMinionTribes?.includes(aura.tribe):(context.playedCosts?.byTribe?.[aura.tribe]??-1)>=aura.minCost))continue;
      if(aura.minFriendlyTribe&&boards[side].filter(m=>{const d=catalog[m.cardId];return m.health>0&&d.kind==='minion'&&d.tribe===aura.tribe;}).length<aura.minFriendlyTribe)continue;
      if(aura.tribe&&(card.kind!=='minion'||card.tribe!==aura.tribe))continue;
      const key=side+':'+source.id;
      if(aura.unique&&applied.has(key))continue;
      if(aura.unique)applied.add(key);
      modifiers.push({amount:aura.amount,minimum:aura.minimum,order:m.enteredOrder??0});
    }
  }
  // Classic Summoning Portal applies before other cost modifiers, regardless of play order.
  // A minimum is a discount floor, never a cost increase for a card already below it.
  modifiers.sort((a,b)=>a.order-b.order);
  for(const a of modifiers)if(a.minimum!==undefined)cost=Math.max(Math.min(cost,a.minimum),cost+a.amount);
  cost-=discount;
  if(kind==='spell')cost-=context.nextSpellDiscount??0;
  if(card.kind==='spell'&&card.mourningTribe)cost-=context.friendlyDeathsByTribe?.[card.mourningTribe]??0;
  if(card.kind==='minion'&&card.discountByWeaponAttack)cost-=weapon?.attack??0;
  if(card.kind==='minion'){
    const before=cost;
    if(card.discountWithWeapon&&weapon)cost-=card.discountWithWeapon;
    if(card.discountBy==='highestSpellCost')cost-=context.highestSpellBaseCost??0;
    if(card.discountBy==='boardCount')cost-=boards[0].length+boards[1].length;
    if(card.discountBy==='otherHandCards')cost-=Math.max(0,(context.handCount??1)-1);
    if(card.discountBy==='deployedTypes')cost-=2*deployedTypes(context.deployments,catalog,card.id).length;
    if(card.discountBy==='missingHeroHealth')cost-=Math.floor(Math.max(0,(context.maxHealth??30)-(context.health??30))/(card.ownHealthDiscountDivisor??1));
    if(card.ownDiscountMin!==undefined)cost=Math.max(Math.min(before,card.ownDiscountMin),cost);
  }
  for(const a of modifiers)if(a.minimum===undefined)cost+=a.amount;
  for(const r of context.reservedCosts??[])if(costReservationMatches(card,r,context.turn??0)){
    const amount=r.amount+(r.bonusAtCost!==undefined&&card.cost>=r.bonusAtCost?Math.sign(r.amount):0);
    cost=amount<0?Math.max(Math.min(cost,r.minimum??0),cost+amount):cost+amount;
  }
  if(card.kind==='spell'&&context.halfNextSpell)cost=Math.ceil(cost/2);
  return Math.max(0,cost);
}
