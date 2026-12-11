import type { Card } from '../../../packages/engine/src/index.ts';
import { maxCardCopies } from '../../../packages/engine/src/index.ts';
import { HISTORICAL_BASIC, HISTORICAL_ORIGINAL } from './card-set-data.ts';
import expansionCards from '../../../data/progression/t1100-expansion-rewards.json' with {type:'json'};
import { displayCardName } from './card-names.ts';
import { FIRST_EXPANSION_LABEL } from '../../../packages/reward-path-config.ts';
export { FIRST_EXPANSION_LABEL };
const expansionIds=new Set(expansionCards.map(card=>card.id));
export type CardSet='basic'|'original'|'expansion-1'|'token';
export type CardSetFilter='all'|Exclude<CardSet,'token'>;
export function cardSet(card:Card,currentPool=false):CardSet{
  if(card.kind==='coin'||card.collectible===false)return'token';
  if(currentPool)return card.rarity==='basic'?'basic':'original';
  if(expansionIds.has(card.id))return'expansion-1';
  if(card.id==='mental_glimpse'||card.id==='silencing_rune')return card.rarity==='basic'?'basic':'original';
  if(HISTORICAL_BASIC.has(card.id))return'basic';
  if(HISTORICAL_ORIGINAL.has(card.id))return'original';
  // Newly authored cards have no historical set; classify by their chosen rarity.
  return card.rarity==='basic'?'basic':'original';
}
export function matchesCardSet(card:Card,filter:CardSetFilter|'token',currentPool=false){return filter==='all'||cardSet(card,currentPool)===filter;}
export function cardSetLabel(card:Card,currentPool=false){return {basic:'기본 카드',original:'룬홀 오리지널','expansion-1':FIRST_EXPANSION_LABEL,token:'생성 카드'}[cardSet(card,currentPool)];}
// Presentation only: preserve the catalog and engine's deck order.
const cardNameCollator=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
export function sortCardsForDisplay<T extends Card>(cards:readonly T[],classicNames=true):T[]{
  return [...cards].sort((a,b)=>a.cost-b.cost||cardNameCollator.compare(displayCardName(a,classicNames),displayCardName(b,classicNames))||a.id.localeCompare(b.id));
}
export function deckAddReason(card:Card,deckSize:number,copies:number):string|undefined{
  const limit=maxCardCopies(card);
  if(copies>=limit)return `동일 카드 최대 ${limit}장`;
  if(deckSize>=30)return '덱이 30장으로 찼습니다.';
}

/** Count each card once. The all bucket includes generated cards, just like
 * matchesCardSet(card,'all'); classification follows the original function. */
export function collectionSetCounts(cards:readonly Card[],currentPool=false):Record<CardSetFilter|'token',number>{
  const counts={all:cards.length,basic:0,original:0,'expansion-1':0,token:0};
  for(const card of cards)counts[cardSet(card,currentPool)]++;
  return counts;
}
