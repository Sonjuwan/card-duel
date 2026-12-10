import {InstructorArt} from './InstructorArt.tsx';
import {useEffect,useState} from 'react';
import type {Card,PlayerView} from '../../../packages/engine/src/index.ts';
import {LocalCardArt,LocalCardBack,LocalHeroArt} from './local-art.tsx';

export function BattleOpening({view,portrait,instructor,onDone}:{view:PlayerView;portrait?:Card;instructor?:boolean;onDone:()=>void}){
  const [stage,setStage]=useState(0);
  useEffect(()=>{
    const timer=setTimeout(()=>{if(stage<2)setStage(stage+1);else onDone();},stage===0?720:320);
    return()=>clearTimeout(timer);
  },[stage]);
  return <section className="battle-opening" data-opening-stage={['decks','self-light','opponent-light'][stage]} aria-label="전투 시작">
    {[view.self,view.opponent].map((hero,index)=><div key={index} className="battle-opening-seat" data-spotlight={stage===index+1||undefined}>
      <div className="battle-opening-portrait">{index===1&&instructor?<InstructorArt/>:index===1&&portrait?<LocalCardArt card={portrait}/>:<LocalHeroArt heroClass={hero.heroClass} fullPortrait/>}</div>
      <div className="battle-opening-deck" aria-hidden="true">{Array.from({length:4},(_,card)=><span key={card}><LocalCardBack/></span>)}</div>

    </div>)}
  </section>;
}
