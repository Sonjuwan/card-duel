import type {Catalog,Deck,GameState,HeroClass} from '../engine/src/index.ts';
import {createGame,validateDeck} from '../engine/src/index.ts';
import data from '../../data/designs/dec10-base/encounters.json' with {type:'json'};

export const regionalEncounters=data.encounters;
export const collectionRegions=data.regions;
const byId=new Map(regionalEncounters.map(encounter=>[encounter.id,encounter]));
const cooldownMs=5*60*1000;
export interface RegionCollection {
  collected: readonly string[];
  regionWins: Readonly<Record<string,number>>;
  nextSearchAt: number;
  active?:{encounterId:string;battleId:string};
}
export const newRegionCollection=():RegionCollection=>({collected:[],regionWins:{},nextSearchAt:0});

export function encounterDeck(id:string,catalog:Catalog):Deck{
  const encounter=byId.get(id);
  if(!encounter)throw Error('알 수 없는 지역 조우');
  const cards=Object.entries(encounter.deck).flatMap(([cardId,count])=>Array<string>(count??0).fill(cardId));
  const deck={heroClass:encounter.heroClass as HeroClass,cards};
  validateDeck(deck,catalog);
  if(!cards.includes(encounter.featuredCardId)||encounter.featuredCardId!==encounter.rewardCardId)
    throw Error('조우 목표와 보상이 일치하지 않습니다.');
  return deck;
}

/** Selection weights are supplied by the caller's approved table. The encounter
 * remains an explicit input until the live rarity and migration rules are set. */
export function unownedEncounters(progress:RegionCollection,regionId:string){
  return regionalEncounters.filter(encounter=>encounter.regionId===regionId&&!progress.collected.includes(encounter.rewardCardId));
}
export function openRegionEncounter(progress:RegionCollection,id:string,battleId:string,now:number){
  const encounter=byId.get(id);
  if(!encounter||!battleId||!Number.isSafeInteger(now)||now<progress.nextSearchAt||progress.active||progress.collected.includes(encounter.rewardCardId))
    throw Error('이 지역 조우를 시작할 수 없습니다.');
  return {...progress,nextSearchAt:now+cooldownMs,active:{encounterId:id,battleId}};
}
export function createRegionDuel(progress:RegionCollection,deck:Deck,catalog:Catalog,seed:number){
  if(!progress.active)throw Error('진행 중인 지역 조우가 없습니다.');
  const encounter=byId.get(progress.active.encounterId)!;
  return createGame(catalog,[deck,encounterDeck(encounter.id,catalog)],{seed,seats:[{},{featuredOpeningCard:encounter.featuredCardId}]});
}

export function settleRegionEncounter(progress:RegionCollection,battleId:string,state:Pick<GameState,'phase'|'winner'>){
  if(progress.active?.battleId!==battleId||state.phase!=='finished')return progress;
  const encounter=byId.get(progress.active.encounterId);
  if(!encounter)throw Error('저장된 지역 조우가 없습니다.');
  const {active:_,...settled}=progress;
  if(state.winner!==0)return settled;
  return {...settled,collected:[...new Set([...settled.collected,encounter.rewardCardId])],
    regionWins:{...settled.regionWins,[encounter.regionId]:(settled.regionWins[encounter.regionId]??0)+1}};
}
