import {useEffect} from 'react';
import soundtrack from '../../../data/prairie/music/soundtrack.json' with {type:'json'};
import {battleSoundEnabled,connectChapterMusic,subscribeBattleSound} from './battle-sound.ts';

export const chapterSoundtrack=Object.values(soundtrack).filter(track=>track.file!==soundtrack.deck.file);
export type ChapterTrack=Exclude<keyof typeof soundtrack,'deck'>;
export function prairieBattleTrack(stage:number):ChapterTrack|undefined{
  const track='stage-'+String(stage).padStart(2,'0');
  return Object.hasOwn(soundtrack,track)?track as ChapterTrack:undefined;
}

type ScoreRequest={track:ChapterTrack;priority:number};
const requests=new Map<symbol,ScoreRequest>();
let media:HTMLAudioElement|undefined,playingTrack:ChapterTrack|undefined;
let interacted=false,connected=false;
function play(){
  if(!interacted||!media||!playingTrack||media.ended||media.error||document.hidden||!battleSoundEnabled())return;
  if(!connected)connected=connectChapterMusic(media);
  // The same media element keeps its browser activation across route changes.
  // Browsers can still reject play until a subsequent real user gesture.
  if(connected&&media.paused)void media.play().catch(()=>{});
}
function player(){
  if(media)return media;
  const element=document.createElement('audio');
  element.preload='none';
  element.hidden=true;
  document.body.append(element);
  media=element;
  const gesture=(event:Event)=>{
    if(!event.isTrusted)return;
    interacted=true;
    play();
  };
  document.addEventListener('click',gesture,true);
  document.addEventListener('keydown',gesture,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)element.pause();else play();});
  subscribeBattleSound(()=>{if(battleSoundEnabled())play();else element.pause();});
  window.addEventListener('online',()=>{if(playingTrack&&element.error){element.load();play();}});
  window.addEventListener('pagehide',()=>element.pause());
  window.addEventListener('pageshow',play);
  return element;
}

/** Give an already available score a moment to start while the scene remains interactive. */
export function cueOverChapterScore(track:ChapterTrack,cue:()=>void){
  let active=true;
  let cleanup:(()=>void)|undefined;
  // Route owners register their requests in effects; wait for that batch to
  // select the score before timing the cue against the media element.
  queueMicrotask(()=>{
    if(!active)return;
    syncScore();
    const element=playingTrack===track?media:undefined;
    if(!element||!interacted||!battleSoundEnabled()||element.error||element.currentTime>0){cue();return;}
    const start=()=>{cleanup?.();if(active)cue();};
    const ready=()=>{if(element.currentTime>0)start();};
    const timeout=window.setTimeout(start,700);
    cleanup=()=>{
      window.clearTimeout(timeout);
      element.removeEventListener('timeupdate',ready);
      element.removeEventListener('error',start);
    };
    element.addEventListener('timeupdate',ready);
    element.addEventListener('error',start);
  });
  return ()=>{active=false;cleanup?.();};
}

function syncScore(){
  const next=[...requests.values()].sort((a,b)=>b.priority-a.priority)[0]?.track;
  if(next===playingTrack)return;
  playingTrack=next;
  const element=next?player():media;
  if(!element)return;
  if(next){
    element.dataset.chapterMusic=next;
    element.src=new URL(soundtrack[next].file,document.baseURI).href;
    play();
  }else{
    element.pause();
    delete element.dataset.chapterMusic;
    element.removeAttribute('src');
    element.load();
  }
}

export function useChapterScore(track?:ChapterTrack,priority=0){
  useEffect(()=>{
    if(!track||!['https:','http:'].includes(window.location.protocol))return;
    const token=Symbol();
    requests.set(token,{track,priority});
    // React can remove one owner and mount another in the same transition.
    // Apply the winning track once so a shared score keeps its playhead.
    queueMicrotask(syncScore);
    return ()=>{requests.delete(token);queueMicrotask(syncScore);};
  },[track,priority]);
}
