import type {Action,Card,Catalog,GameState,PlayerId,PlayerView} from './types.ts';

export function researchOpeningReplacements(view:PlayerView,catalog:Catalog,baseline:readonly string[]):string[]{
  const hand=view.self.hand;
  const replacement=new Set(baseline);
  const earlyBody=hand.some(item=>{
    const card=catalog[item.cardId];
    return card?.kind==='minion'&&card.cost<=2;
  });
  const earlyDiscountTarget=hand.some(item=>{
    const card=catalog[item.cardId];
    return card?.kind==='spell'&&card.cost>=2&&card.cost<=4
      &&card.effects?.some(effect=>effect.kind==='draw'||effect.kind==='damage'&&effect.target==='chosen');
  });
  for(const item of hand){
    if(item.instanceId===view.self.featuredOpeningId)continue;
    const card=catalog[item.cardId];
    if(card?.kind==='minion'&&card.cost<=2)replacement.delete(item.instanceId);
    if(item.cardId==='preparation'&&(!earlyDiscountTarget||!earlyBody))replacement.add(item.instanceId);
  }
  return hand.filter(item=>replacement.has(item.instanceId)).map(item=>item.instanceId);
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
