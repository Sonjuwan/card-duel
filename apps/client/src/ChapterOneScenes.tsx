import arrivalClip from './assets/chapter-one/arrival.mp3?inline';
import spoonClip from './assets/chapter-one/spoon.mp3?inline';
import railingClip from './assets/chapter-one/railing.mp3?inline';
import {useContext,useEffect,useState} from 'react';
import {chapterOneOpening,chapterOneStage} from './chapter-one-story.ts';
import {playChapterFoley,stopBattleSound,unlockBattleSound} from './battle-sound.ts';
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {dawnLandscape} from './world-themes.ts';
import type {Card,Catalog} from '../../../packages/engine/src/index.ts';
import {ClassicNamesContext,displayCardName} from './card-names.ts';
import {LocalCardArt} from './local-art.tsx';
import {cueOverChapterScore,useChapterScore} from './chapter-music.ts';
import './chapter-one-story.css';

const openingArt=import.meta.glob<string>('./assets/chapter-one/*.webp',{eager:true,import:'default',query:'?inline'});

export function ChapterOneOpening({animated,onDone,replay=false}:{animated:boolean;onDone:()=>void;replay?:boolean}){
  const [beat,setBeat]=useState(0);
  const shot=chapterOneOpening[beat];
  const art=openingArt[`./assets/chapter-one/${beat+1}.webp`];
  useEffect(()=>{
    if(beat===0)playChapterFoley(arrivalClip);
    if(beat===2)playChapterFoley(spoonClip);
    return stopBattleSound;
  },[beat]);
  return <section className="chapter-story" data-chapter-scene={beat+1} aria-label="돌아온 마차" data-animated={animated}>
    <button type="button" className="chapter-story-next" aria-label={`${shot.shot} · ${beat===2?(replay?'스테이지 선택으로':'첫 지역으로'):'다음 장면'}`} onClick={()=>{
      unlockBattleSound();
      if(beat===2)onDone();else setBeat(beat+1);
    }}>
      <span className="chapter-story-image">
        {art?<img src={art} alt=""/>:<RunehallBackdrop world={dawnLandscape(1)} animated={false}/>}
      </span>
      <span className="chapter-story-copy">
        <strong>{beat===0?'돌아온 마차':shot.shot}</strong>
        {'caption' in shot&&<span className="chapter-story-foley">{shot.caption}</span>}
        <span>{shot.line}</span>
      </span>
    </button>
    <button type="button" className="secondary chapter-story-skip" onClick={onDone}>오프닝 건너뛰기</button>
  </section>;
}

export function ChapterRewardCard({card,id}:{card?:Card;id:string}){
  const classic=useContext(ClassicNamesContext);
  return <li className="chapter-reward-card" data-reward-card={id}>
    {card&&<span className="chapter-reward-art"><LocalCardArt card={card}/></span>}
    {card?displayCardName(card,classic):id}
  </li>;
}

export function ChapterFirstVictory({stage,animated,rewardIds,catalog,onDone}:{stage:number;animated:boolean;rewardIds:readonly string[];catalog:Catalog;onDone:()=>void}){
  const story=chapterOneStage(stage);
  useChapterScore(stage===12?'stage-12':undefined,2);
  useEffect(()=>{
    if(stage!==12)return;
    const cancel=cueOverChapterScore('stage-12',()=>playChapterFoley(railingClip));
    return ()=>{cancel?.();stopBattleSound();};
  },[stage]);
  return <section className="chapter-story" data-first-victory={stage} aria-label={`${story.name} 첫 승리`} data-animated={animated}>
    <button type="button" className="chapter-story-next" aria-label="이야기를 읽고 초원길로 돌아가기" onClick={onDone}>
      <span className="chapter-story-image"><RunehallBackdrop world={dawnLandscape(stage)} animated={false}/></span>
      <span className="chapter-story-copy">
        <strong>{story.name}</strong>
        {stage===12&&<span className="chapter-story-foley">탕, 탕…… 탕.</span>}
        <span>{story.win}</span>
      </span>
    </button>
    {rewardIds.length>0&&<ul className="chapter-story-rewards" aria-label="획득 카드">{rewardIds.map(id=><ChapterRewardCard key={id} id={id} card={catalog[id]}/>)}</ul>}
  </section>;
}
