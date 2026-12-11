import {createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import {candidateCards,newRegionalProgress} from '../../../packages/campaign/regional-adventure.ts';
import type {RegionalProgress} from '../../../packages/campaign/regional-adventure.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import type {SlotStorage} from './solo-slots.ts';
import pack from '../../../data/cards/v0.39.0.json' with {type:'json'};

declare const __REGIONAL_CATALOG_HASH__:string;
export const regionalCatalogHash=typeof __REGIONAL_CATALOG_HASH__==='string'?__REGIONAL_CATALOG_HASH__:'';
export const regionalCatalog:Catalog=regionalCatalogHash?{...createCatalog(pack),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))}:{};
export const currentPool:Catalog=Object.fromEntries(candidateCards(regionalCatalog).map(card=>[card.id,card]));
export const currentCardIds=Object.keys(currentPool);
const basics=currentCardIds.filter(id=>currentPool[id].kind!=='coin'&&currentPool[id].rarity==='basic');
export const regionalProfileKey='card-duel-regional-adventure-candidate-v1';

export function currentOwnedCards(progress:Pick<RegionalProgress,'collected'|'classCards'>):string[]{
  return [...new Set([...basics,...progress.collected,...progress.classCards])].filter(id=>Object.hasOwn(currentPool,id));
}

export function readCurrentOwnedCards(storage:SlotStorage):string[]{
  try{
    const progress=JSON.parse(storage.getItem(regionalProfileKey)??'null')?.progress;
    if(Array.isArray(progress?.collected)&&Array.isArray(progress.classCards))return currentOwnedCards(progress);
  }catch{/* Leave unreadable legacy bytes untouched. */}
  return currentOwnedCards(newRegionalProgress());
}
