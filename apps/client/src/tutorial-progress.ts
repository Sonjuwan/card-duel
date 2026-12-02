import type {GameState} from '../../../packages/engine/src/index.ts';
import {prairieOwned} from '../../../packages/campaign/prairie.ts';
import {currentSoloNamespace,dawnPlaytestStorageKey} from './solo-slots.ts';

export const TUTORIAL_KEY='runehall-tutorial-v1';
export async function isFirstTutorialLaunch(){
  try{
    const playtest=currentSoloNamespace()==='dawn-playtest';
    const existingKeys=playtest?dawnPlaytestStorageKey('slot-'):undefined;
    if(Object.keys(localStorage).some(key=>existingKeys?key.startsWith(existingKeys):/^(?:card-duel-|runehall-slot-reset:)/.test(key)))return false;
    if(typeof indexedDB.databases!=='function')return false;
    const databases=await indexedDB.databases();
    return !databases.some(db=>db.name?.startsWith(dawnPlaytestStorageKey('card-duel-solo-saves-')));
  }catch{return false;}
}

const version=3;
export const tutorialStarterIds=[...new Set(prairieOwned({stage:1,xp:0,cleared:0,attempt:0,seed:0}))];
export type SavedTutorialBattle={lessonPack?:2;firstLessonRevision?:1;secondLessonRevision?:1;thirdLessonRevision?:1;hash:string;index:number;state:Omit<GameState,'catalog'>;shown:string[]};
export type AdventureProgress={version:3;seen:boolean;started:boolean;current:number;completed:number[];finished:boolean;skipped:boolean;
  battle?:SavedTutorialBattle;starterIds?:string[]};
const key=()=>dawnPlaytestStorageKey('runehall-tutorial-v3');
const encounters=[0,1,2,3,4,5];

export function readAdventure(storage?:Pick<Storage,'getItem'>):AdventureProgress{
  const initial:AdventureProgress={version,seen:false,started:false,current:0,completed:[],finished:false,skipped:false};
  const read=(key:string)=>{
    try{return JSON.parse((storage??localStorage).getItem(key)??'null');}catch{return null;}
  };
  const stored=read(key());
  if(stored?.version===version&&encounters.includes(stored.current)&&Array.isArray(stored.completed))
    return {...initial,...stored,completed:encounters.filter(index=>stored.completed.includes(index))};
  const legacy=read(dawnPlaytestStorageKey('runehall-tutorial-v2'))??read(dawnPlaytestStorageKey(TUTORIAL_KEY));
  if(!legacy?.seen)return initial;
  const finished=legacy.finished===true;
  const skipped=legacy.skipped===true||Array.isArray(legacy.skipped)&&legacy.skipped.length>0||legacy.version===1&&!legacy.started;
  // Legacy boards use different hands, health, and turn scripts. Keep the old key intact and start the new lessons at game one.
  return {...initial,seen:true,started:legacy.started===true,current:finished?4:0,completed:finished?encounters.slice(0,5):[],finished,skipped};
}
export function writeAdventure(progress:AdventureProgress){
  try{localStorage.setItem(key(),JSON.stringify(progress));}catch{}
}

export function recordTutorialVictory(progress:AdventureProgress,index:number):AdventureProgress{
  const completed=[...new Set([...progress.completed,index])].sort((a,b)=>a-b);
  if(index!==5||!encounters.every(value=>completed.includes(value)))return {...progress,completed};
  return {...progress,completed,finished:true,starterIds:[...new Set([...(progress.starterIds??[]),...tutorialStarterIds])]};
}
