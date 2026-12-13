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
type Player={element:HTMLAudioElement;track?:ChapterTrack;gain?:ReturnType<typeof connectChapterMusic>};
const requests=new Map<symbol,ScoreRequest>();
const positions=new Map<ChapterTrack,number>();
const players:Player[]=[];
const fadeSeconds=3;
const incomingDelaySeconds=2;
let requested:ChapterTrack|undefined,current:Player|undefined;
let interacted=false;

function remember(player:Player){
  const {track,element}=player;
  if(!track)return;
  if(element.ended)positions.delete(track);
  else if(element.currentTime>0)positions.set(track,element.currentTime);
}

function promote(player:Player){
  if(player.track!==requested||!player.track)return;
  const outgoing=current;
  if(outgoing===player)return;
  current=player;
  player.element.dataset.chapterMusic=player.track;
  player.gain?.(1,outgoing?fadeSeconds:0,outgoing?incomingDelaySeconds:0);
  if(outgoing){
    delete outgoing.element.dataset.chapterMusic;
    const outgoingTrack=outgoing.track;
    outgoing.gain?.(0,fadeSeconds);
    window.setTimeout(()=>{
      if(current!==outgoing&&requested!==outgoing.track&&outgoing.track===outgoingTrack){
        remember(outgoing);outgoing.element.pause();
      }
    },fadeSeconds*1000+20);
  }
}

function play(){
  if(!interacted||!requested||document.hidden||!battleSoundEnabled())return;
  const player=players.find(slot=>slot.track===requested);
  if(!player||player.element.ended||player.element.error)return;
  player.gain??=connectChapterMusic(player.element);
  if(!player.gain)return;
  if(player.element.paused)void player.element.play().catch(()=>{});
  else if(player.element.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA)promote(player);
}

function createPlayer():Player{
  const element=document.createElement('audio');
  element.hidden=true;
  element.preload='none';
  document.body.append(element);
  const player:Player={element};
  element.addEventListener('loadedmetadata',()=>{
    const position=player.track?positions.get(player.track):undefined;
    if(position&&position<element.duration)element.currentTime=position;
  });
  element.addEventListener('playing',()=>promote(player));
  return player;
}

function setUp(){
  if(players.length)return;
  players.push(createPlayer(),createPlayer());
  const gesture=(event:Event)=>{
    if(!event.isTrusted)return;
    interacted=true;
    play();
  };
  const pause=()=>players.forEach(({element})=>element.pause());
  document.addEventListener('click',gesture,true);
  document.addEventListener('keydown',gesture,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else play();});
  subscribeBattleSound(()=>{if(battleSoundEnabled())play();else pause();});
  window.addEventListener('online',()=>{
    const player=players.find(slot=>slot.track===requested);
    if(player?.element.error){player.element.load();play();}
  });
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',play);
}

function prepare(track:ChapterTrack):Player|undefined{
  setUp();
  const existing=players.find(player=>player.track===track);
  if(existing)return existing;
  const player=players.find(slot=>slot!==current&&slot.track!==requested)??players.find(slot=>slot!==current);
  if(!player)return;
  remember(player);
  player.element.pause();
  player.gain?.(0,0);
  delete player.element.dataset.chapterMusic;
  player.track=track;
  player.element.preload='auto';
  player.element.src=new URL(soundtrack[track].file,document.baseURI).href;
  return player;
}

/** A revealed region lets the browser fetch the battle score while the menu continues playing. */
export function preloadChapterScore(track:ChapterTrack){
  if(!['https:','http:'].includes(window.location.protocol)||requested===track)return;
  if(requested&&current?.track!==requested)return;
  prepare(track);
}

/** Give an already available score a moment to start while the scene remains interactive. */
export function cueOverChapterScore(track:ChapterTrack,cue:()=>void){
  let active=true;
  let cleanup:(()=>void)|undefined;
  queueMicrotask(()=>{
    if(!active)return;
    syncScore();
    const element=requested===track?players.find(player=>player.track===track)?.element:undefined;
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
  if(next===requested)return;
  requested=next;
  if(next){
    const player=prepare(next);
    if(player)player.element.dataset.chapterMusic=next;
    if(current&&current!==player)delete current.element.dataset.chapterMusic;
    play();
  }else{
    for(const player of players){
      remember(player);
      player.element.pause();
      delete player.element.dataset.chapterMusic;
    }
    current=undefined;
  }
}

export function useChapterScore(track?:ChapterTrack,priority=0){
  useEffect(()=>{
    if(!track||!['https:','http:'].includes(window.location.protocol))return;
    const token=Symbol();
    requests.set(token,{track,priority});
    queueMicrotask(syncScore);
    return ()=>{requests.delete(token);queueMicrotask(syncScore);};
  },[track,priority]);
}
