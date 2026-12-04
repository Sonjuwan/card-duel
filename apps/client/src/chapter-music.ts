import {useEffect} from 'react';
import soundtrack from '../../../data/prairie/music/soundtrack.json' with {type:'json'};
import {battleSoundEnabled,connectChapterMusic,subscribeBattleSound} from './battle-sound.ts';

export const chapterSoundtrack=soundtrack;
export type ChapterTrack=keyof typeof soundtrack;
export function prairieBattleTrack(stage:number):ChapterTrack|undefined{
  const track='stage-'+String(stage).padStart(2,'0');
  return Object.hasOwn(soundtrack,track)?track as ChapterTrack:undefined;
}

let media:HTMLAudioElement|undefined,owner:symbol|undefined,playingTrack:ChapterTrack|undefined;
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
  const element=playingTrack===track?media:undefined;
  if(!element||!interacted||!battleSoundEnabled()||element.error||element.currentTime>0){cue();return;}
  const cancel=()=>{
    window.clearTimeout(fallback);
    element.removeEventListener('timeupdate',ready);
    element.removeEventListener('error',start);
  };
  const start=()=>{cancel();cue();};
  const ready=()=>{if(element.currentTime>0)start();};
  const fallback=window.setTimeout(start,700);
  element.addEventListener('timeupdate',ready);
  element.addEventListener('error',start);
  return cancel;
}

export function useChapterScore(track?:ChapterTrack){
  useEffect(()=>{
    if(!track||!['https:','http:'].includes(window.location.protocol))return;
    const token=Symbol(),element=player();
    owner=token;
    playingTrack=track;
    element.dataset.chapterMusic=track;
    element.src=new URL(soundtrack[track].file,document.baseURI).href;
    play();
    return ()=>{
      if(owner!==token)return;
      owner=undefined;
      playingTrack=undefined;
      element.pause();
      delete element.dataset.chapterMusic;
      element.removeAttribute('src');
      element.load();
    };
  },[track]);
}
