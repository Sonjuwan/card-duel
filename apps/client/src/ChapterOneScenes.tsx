import arrivalClip from './assets/chapter-one/arrival.mp3?inline';
import spoonClip from './assets/chapter-one/spoon.mp3?inline';
import railingClip from './assets/chapter-one/railing.mp3?inline';
import pastureTracks from './assets/chapter-one/pasture-wheel-tracks.webp?inline';
import {useEffect,useState} from 'react';
import {chapterOneOpening,chapterOneStage,prairieStageScenes} from './chapter-one-story.ts';
import {playChapterFoley,stopBattleSound,unlockBattleSound} from './battle-sound.ts';
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {dawnLandscape} from './world-themes.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import {PrairieRewardGallery} from './PrairieRewardGallery.tsx';
import {cueOverChapterScore,useChapterScore} from './chapter-music.ts';
import './chapter-one-story.css';

const openingArt=import.meta.glob<string>('./assets/chapter-one/[1-3].webp',{eager:true,import:'default',query:'?inline'});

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

export function PrairieArrival({stage,animated,onDone}:{stage:number;animated:boolean;onDone:()=>void}){
  const story=chapterOneStage(stage);
  const landscape=dawnLandscape(stage);
  const showTracks=stage===2&&animated;
  const [landscapeReady,setLandscapeReady]=useState(false);
  const [tracksReady,setTracksReady]=useState(false);
  const ready=(!landscape.picture||landscapeReady)&&(!showTracks||tracksReady);
  useEffect(()=>{
    // Keep the full viewing time even on a cold load or after an app update.
    if(!ready)return;
    const timer=window.setTimeout(onDone,2000);
    return ()=>window.clearTimeout(timer);
  },[ready,onDone]);
  return <section className="chapter-story" data-prairie-arrival={stage} data-arrival-ready={ready} data-animated={animated} aria-label={story.name+' 도착'}>
    <button type="button" className="chapter-story-next" onClick={onDone} aria-label={story.name+' 지도로'}>
      <span className="chapter-story-image">
        <img className="prairie-arrival-landscape" src={landscape.picture?.desktop} alt=""
          onLoad={()=>setLandscapeReady(true)} onError={()=>setLandscapeReady(true)}/>
        {showTracks&&<img className="prairie-arrival-tracks" src={pastureTracks} alt=""
          onLoad={()=>setTracksReady(true)} onError={()=>setTracksReady(true)}/>}
      </span>
      <span className="chapter-story-copy"><strong>{stage} · {story.name}</strong><span>{prairieStageScenes[stage-1].arrival}</span></span>
    </button>
  </section>;
}

export function ChapterFirstVictory({stage,animated,rewardIds,catalog,onDone,replay=false}:{
  stage:number;animated:boolean;rewardIds:readonly string[];catalog:Catalog;onDone:()=>void;replay?:boolean;
}){
  const story=chapterOneStage(stage);
  const next=stage<15?chapterOneStage(stage+1):undefined;
  useChapterScore(stage===12?'stage-12':undefined,2);
  useEffect(()=>{
    if(stage!==12)return;
    const cancel=cueOverChapterScore('stage-12',()=>playChapterFoley(railingClip));
    return ()=>{cancel?.();stopBattleSound();};
  },[stage]);
  return <section className="chapter-story" data-first-victory={stage} aria-label={`${story.name} 첫 격파`} data-animated={animated}>
    <div className="chapter-story-next">
      <div className="chapter-story-image"><img src={dawnLandscape(stage).picture?.desktop} alt=""/></div>
      <div className="chapter-story-copy">
        <strong>{stage} · {story.name} — 첫 격파</strong>
        {stage===12&&<span className="chapter-story-foley">딱, 딱…… 딱.</span>}
        <span>{prairieStageScenes[stage-1].victory}</span>
      </div>
    </div>
    <div className="chapter-story-rewards" aria-label="지역 보상">
      <span>지역 보상 {rewardIds.length}장 획득</span>
      <PrairieRewardGallery stage={stage} name={story.name} rewardIds={rewardIds} cleared catalog={catalog} label="카드 보기"/>
      <button type="button" onClick={onDone}>{replay?'이 지역 지도로':next?`${next.name}로 →`:'여명의 길목 지도로'}</button>
    </div>
  </section>;
}
