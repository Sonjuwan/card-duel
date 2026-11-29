import {currentSoloNamespace,dawnPlaytestStorageKey} from './solo-slots.ts';
import {chapterOf,chapterStart,lessons} from './tutorial-lessons.ts';

export const TUTORIAL_KEY='runehall-tutorial-v1';
export type TutorialProgress={version:1;seen:boolean;started:boolean;current:number;completed:number[];skipped:number[];finished:boolean};
export const emptyTutorial=():TutorialProgress=>({version:1,seen:false,started:false,current:0,completed:[],skipped:[],finished:false});
function validIndices(value:unknown):value is number[]{
  return Array.isArray(value)&&value.every(index=>Number.isInteger(index)&&index>=0&&index<lessons.length);
}
export function readTutorial():TutorialProgress{
  try{
    const p=JSON.parse(localStorage.getItem(dawnPlaytestStorageKey(TUTORIAL_KEY))??'null');
    if(p?.version===1&&typeof p.seen==='boolean'&&typeof p.started==='boolean'&&typeof p.finished==='boolean'&&
      Number.isInteger(p.current)&&p.current>=0&&p.current<lessons.length&&validIndices(p.completed)&&validIndices(p.skipped))return p;
  }catch{/* Storage can be unavailable in private browsing. */}
  return emptyTutorial();
}
export function writeTutorial(progress:TutorialProgress){
  try{localStorage.setItem(dawnPlaytestStorageKey(TUTORIAL_KEY),JSON.stringify(progress));}catch{/* The current session remains usable. */}
}
export async function isFirstTutorialLaunch(){
  try{
    if(readTutorial().seen)return false;
    const playtest=currentSoloNamespace()==='dawn-playtest';
    const existingKeys=playtest?dawnPlaytestStorageKey('slot-'):undefined;
    if(Object.keys(localStorage).some(key=>existingKeys?key.startsWith(existingKeys):/^(?:card-duel-|runehall-slot-reset:)/.test(key)))return false;
    if(typeof indexedDB.databases!=='function')return false;
    const databases=await indexedDB.databases();
    return !databases.some(db=>db.name?.startsWith(dawnPlaytestStorageKey('card-duel-solo-saves-')));
  }catch{return false;}
}
export function chapterStatus(progress:TutorialProgress,chapter:number){
  const start=chapterStart(chapter);
  const end=chapterStart(chapter+1);
  const indices=Array.from({length:(end<0?lessons.length:end)-start},(_,offset)=>start+offset);
  if(indices.every(index=>progress.completed.includes(index)))return '완료';
  if(indices.some(index=>progress.skipped.includes(index)))return '건너뜀';
  if(indices.some(index=>progress.completed.includes(index)))return '진행 중';
  return '미진행';
}
export function advanceTutorial(progress:TutorialProgress,index:number,mode:'complete'|'skip'|'chapter'){
  const next={...progress,completed:[...progress.completed],skipped:[...progress.skipped]};
  let end=index+1;
  if(mode==='chapter')while(end<lessons.length&&chapterOf(end)===chapterOf(index))end++;
  for(let step=index;step<end;step++){
    if(mode==='complete'){
      if(!next.completed.includes(step))next.completed.push(step);
      next.skipped=next.skipped.filter(item=>item!==step);
    }else if(!next.completed.includes(step)&&!next.skipped.includes(step))next.skipped.push(step);
  }
  next.current=Math.min(end,lessons.length-1);
  next.finished=progress.finished||end===lessons.length;
  return {progress:next,finished:end===lessons.length};
}
