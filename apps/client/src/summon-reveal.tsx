import {useLayoutEffect,useRef} from 'react';
import type {RefObject} from 'react';
import {getHeroPower} from '../../../packages/engine/src/index.ts';
import {LocalPowerArt} from './local-art.tsx';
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
  const line=cue.cardDialogue;
  return <div key={action.revision} ref={overlay} className="summon-reveal" data-summon-side={action.actor===seat?'own':'enemy'} data-summon-revision={action.revision}
    data-card-caption={!!line||undefined} style={{'--summon-reveal-time':duration+'ms','--summon-reveal-edge':edge+'ms'} as React.CSSProperties}>
    <BattleCard card={card} displayOnly/>
    {line&&<div className="summon-card-caption" data-card-dialogue={line.cardId} role="status">
      <small>{line.speaker}</small><span>{line.text}</span>
    </div>}
  </div>;
}

/** The accepted ability owns this reveal for the duration of its existing playback. */
export function OpponentPowerReveal({cue,arena,seat}:{cue:PlaybackCue|null;arena:RefObject<HTMLDivElement|null>;seat:PlayerId}){
  const overlay=useRef<HTMLDivElement>(null);
  const action=cue?.animation;
  const actor=action?.kind==='power'&&action.actor!==seat?cue?.before.state?.opponent:undefined;
  useLeftRevealPosition(arena,overlay,actor&&action?.revision);
  if(!actor||!cue||!action)return null;
  const power=getHeroPower(actor);
  return <div key={action.revision} ref={overlay} className="summon-reveal opponent-power-reveal"
    style={{'--summon-reveal-time':cue.duration+'ms','--summon-reveal-edge':'100ms'} as React.CSSProperties}
    aria-label={power.name}>
    <LocalPowerArt heroClass={actor.heroClass} shadowformLevel={actor.shadowformLevel} heroForm={actor.heroForm}/>
    <strong>{power.name}</strong>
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
