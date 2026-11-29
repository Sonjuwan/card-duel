import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {RefObject} from 'react';
import type {Card,Catalog,PlayerId} from '../../../packages/engine/src/index.ts';
import type {PlaybackCue} from './battle-playback.ts';
import {BattleCard} from './battle-pieces.tsx';

const SUMMON_REVEAL_MS=3000;
type SummonFace={card:Extract<Card,{kind:'minion'}>;actor:PlayerId;revision:number};

export function SummonReveal({cue,catalog,seat,arena,enabled}:{
  cue:PlaybackCue|null;catalog:Catalog;seat:PlayerId;arena:RefObject<HTMLDivElement|null>;enabled:boolean;
}){
  const [face,setFace]=useState<SummonFace>();
  const overlay=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!enabled){setFace(undefined);return;}
    const action=cue?.animation;
    if(!action||document.hidden)return;
    if(action.kind==='summon'){
      const card=action.cardId?catalog[action.cardId]:undefined;
      setFace(card?.kind==='minion'?{card,actor:action.actor,revision:action.revision}:undefined);
    }else if(action.kind==='spell'||action.kind==='weapon'||action.kind==='secret'||action.kind==='coin'){
      setFace(undefined);
    }
  },[cue,catalog,enabled]);

  useEffect(()=>{
    if(!face)return;
    const timeout=setTimeout(()=>setFace(undefined),SUMMON_REVEAL_MS);
    return()=>clearTimeout(timeout);
  },[face]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)setFace(undefined);};
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[]);

  useLeftRevealPosition(arena,overlay,face);

  if(!face||!enabled)return null;
  return <div key={face.revision} ref={overlay} className="summon-reveal" data-summon-side={face.actor===seat?'own':'enemy'} data-summon-revision={face.revision}
    style={{'--summon-reveal-time':SUMMON_REVEAL_MS+'ms'} as React.CSSProperties} inert aria-hidden="true">
    <BattleCard card={face.card} displayOnly/>
  </div>;
}

export function useLeftRevealPosition(arena:RefObject<HTMLDivElement|null>,overlay:RefObject<HTMLDivElement|null>,key:unknown){
  useLayoutEffect(()=>{
    const table=arena.current,element=overlay.current;
    const rail=table?.querySelector<HTMLElement>('.arena-left');
    if(!table||!element||!rail)return;
    const position=()=>{
      const bounds=table.getBoundingClientRect(),history=rail.getBoundingClientRect();
      const latest=rail.querySelector('.impact-latest')?.getBoundingClientRect();
      const edge=history.width<bounds.width*.33?Math.max(history.right,latest?.right??0)-bounds.left:0;
      element.style.setProperty('--summon-rail-edge',Math.max(0,edge-table.clientLeft)+'px');
    };
    position();
    const observer=new ResizeObserver(position);
    observer.observe(table);
    observer.observe(rail);
    // The latest-history control can appear during the reveal when the rail
    // is scrolled back. Keep it outside the card's footprint.
    const contents=new MutationObserver(position);
    contents.observe(rail,{childList:true,subtree:true});
    return()=>{observer.disconnect();contents.disconnect();};
  },[arena,overlay,key]);
}
