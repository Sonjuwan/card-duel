import {useLayoutEffect,useRef} from 'react';
import type {RefObject} from 'react';
import type {Catalog,PlayerId} from '../../../packages/engine/src/index.ts';
import type {PlaybackCue} from './battle-playback.ts';
import {hasPublicFace,REVEAL_EDGE_MS} from '../../../packages/protocol.ts';
import {BattleCard} from './battle-pieces.tsx';

export function SummonReveal({cue,catalog,seat,arena,enabled}:{
  cue:PlaybackCue|null;catalog:Catalog;seat:PlayerId;arena:RefObject<HTMLDivElement|null>;enabled:boolean;
}){
  const overlay=useRef<HTMLDivElement>(null);
  const action=cue?.animation;
  const card=enabled&&action&&hasPublicFace(action)?catalog[action.cardId!]:undefined;
  useLeftRevealPosition(arena,overlay,card&&action?.revision);
  if(!card||!action||!cue)return null;
  const edge=Math.round(REVEAL_EDGE_MS*(cue.after.animationSpeed==='fast'?.55:1));
  const duration=cue.duration;
  return <div key={action.revision} ref={overlay} className="summon-reveal" data-summon-side={action.actor===seat?'own':'enemy'} data-summon-revision={action.revision}
    style={{'--summon-reveal-time':duration+'ms','--summon-reveal-edge':edge+'ms'} as React.CSSProperties} inert aria-hidden="true">
    <BattleCard card={card} displayOnly/>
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
