import {createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import {candidateCards,newRegionalProgress} from '../../../packages/campaign/regional-adventure.ts';
import type {RegionalProgress} from '../../../packages/campaign/regional-adventure.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import type {SlotStorage,SoloSlot} from './solo-slots.ts';
import pack from '../../../data/cards/v0.40.0.json' with {type:'json'};

import beforePlacement from '../../../data/cards/v0.39.0.json' with {type:'json'};
export {beforePlacement};

declare const __REGIONAL_CATALOG_HASH__:string;
export const regionalCatalogHash=typeof __REGIONAL_CATALOG_HASH__==='string'?__REGIONAL_CATALOG_HASH__:'';
export const regionalCatalog:Catalog=regionalCatalogHash?{...createCatalog(pack),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))}:{};
export const currentPool:Catalog=Object.fromEntries(candidateCards(regionalCatalog).map(card=>[card.id,card]));
export const currentCardIds=Object.keys(currentPool);
const basics=currentCardIds.filter(id=>currentPool[id].kind!=='coin'&&currentPool[id].rarity==='basic');
export const regionalProfileKey='card-duel-regional-adventure-candidate-v1';
export const regionalProfileLock=(slot:SoloSlot)=>regionalProfileKey+':'+slot;
const placementKey='wayrune-regional-placement-v1';
const previousBasic=beforePlacement.filter(card=>{
  const current=currentPool[card.id];
  return card.rarity==='basic'&&card.class!=='neutral'&&current&&current.kind!=='coin'&&current.rarity!=='basic';
}).map(card=>card.id);

export function currentPlacement(progress:RegionalProgress,existing:boolean):RegionalProgress{
  return progress.placementVersion===1?progress:{
    ...progress,placementVersion:1,classCards:existing?[...new Set([...progress.classCards,...previousBasic])]:progress.classCards,
  };
}

export function hasPrePlacementProgress(storage:SlotStorage):boolean{
  const origin=storage.getItem(placementKey);
  if(origin!==null)return origin==='existing';
  return ['card-duel-saved-decks','current-pool:card-duel-last-draft','card-duel-prairie-v1'].some(key=>storage.getItem(key)!==null);
}

export function rememberRegionalPlacement(storage:SlotStorage):void{
  if(storage.getItem(placementKey)===null)storage.setItem(placementKey,hasPrePlacementProgress(storage)?'existing':'new');
}

export function currentOwnedCards(progress:Pick<RegionalProgress,'collected'|'classCards'>):string[]{
  return [...new Set([...basics,...progress.collected,...progress.classCards])].filter(id=>Object.hasOwn(currentPool,id));
}

export function readCurrentOwnedCards(storage:SlotStorage):string[]{
  try{
    const progress=JSON.parse(storage.getItem(regionalProfileKey)??'null')?.progress;
    if(Array.isArray(progress?.collected)&&Array.isArray(progress.classCards))return currentOwnedCards(currentPlacement(progress,true));
    return currentOwnedCards(currentPlacement(newRegionalProgress(),hasPrePlacementProgress(storage)));
  }catch{/* Leave unreadable legacy bytes untouched. */}
  return currentOwnedCards(newRegionalProgress());
}

export function readRegionalUnread(storage:SlotStorage):string[]{
  try{
    const list=JSON.parse(storage.getItem(regionalProfileKey)??'null')?.progress?.unreadCards;
    return Array.isArray(list)?list.filter((id:unknown):id is string=>typeof id==='string'&&Object.hasOwn(currentPool,id)):[];
  }catch{return [];}
}

export async function viewRegionalCard(storage:SlotStorage,slot:SoloSlot,id:string):Promise<void>{
  await navigator.locks.request(regionalProfileLock(slot),()=>{
    const saved=JSON.parse(storage.getItem(regionalProfileKey)??'null');
    const unread=saved?.progress?.unreadCards;
    if(Array.isArray(unread)&&unread.includes(id)){
      saved.progress.unreadCards=unread.filter(card=>card!==id);
      storage.setItem(regionalProfileKey,JSON.stringify(saved));
    }
  });
}
