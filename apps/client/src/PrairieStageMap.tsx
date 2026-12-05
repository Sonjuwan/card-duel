import {LocalCardArt} from './local-art.tsx';
import {Sigil} from './battle-pieces.tsx';
import type {HeroClass} from '../../../packages/engine/src/index.ts';
import {useRef,useState} from 'react';
import layout from './d152-stage-layout.json' with {type:'json'};
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {catalog,className} from './data.ts';
import {chapterOneStage} from './chapter-one-story.ts';
import {dawnLandscape} from './world-themes.ts';
import {ChapterOneOpening,ChapterFirstVictory,PrairieArrival} from './ChapterOneScenes.tsx';
import {PrairieRewardGallery} from './PrairieRewardGallery.tsx';

type Preview={rival?:{name:string;regionalMinionId:string;heroClass:HeroClass};xp:number;target:number;rewardIds:readonly string[];cleared:boolean;boss:string;current:number;bossReady:boolean;
  canStart:boolean;locked:boolean;busy:boolean;pending:boolean;onPick:(opener:HTMLButtonElement)=>void;onResume:()=>void};

export function PrairieStageMap({animated,selected,setSelected,onBack,onChapterSelect,playtest}:{animated:boolean;selected:number;setSelected:(stage:number)=>void;onBack?:()=>void;onChapterSelect?:(button:HTMLButtonElement)=>void;playtest?:Preview}){
  const story=chapterOneStage(selected);
  const stage=layout.stages[selected-1];
  const chapter=stage.chapter;
  const localReplayButton=useRef<HTMLButtonElement>(null);
  const replayButton=useRef<HTMLButtonElement>(null);
  const arrivalButton=useRef<HTMLButtonElement>(null);
  const [replaying,setReplaying]=useState<'opening'|'arrival'|'local'>();
  if(replaying==='arrival')return <PrairieArrival stage={selected} animated={animated} onDone={()=>{
    setReplaying(undefined);
    requestAnimationFrame(()=>arrivalButton.current?.focus({preventScroll:true}));
  }}/>;
  if(replaying==='local'&&playtest?.cleared)return <ChapterFirstVictory stage={selected} animated={animated}
    rewardIds={playtest.rewardIds} catalog={catalog} replay onDone={()=>{
      setReplaying(undefined);
      requestAnimationFrame(()=>localReplayButton.current?.focus({preventScroll:true}));
    }}/>;
  if(replaying==='opening')return <ChapterOneOpening animated={animated} replay onDone={()=>{
    setReplaying(undefined);
    requestAnimationFrame(()=>replayButton.current?.focus({preventScroll:true}));
  }}/>;
  const travel=(direction:number)=>{
    const next=chapter+direction;
    if(next<1||next>layout.chapters.length)return;
    setSelected(layout.stages.find(item=>item.chapter===next)!.stage);
  };
  return <section className="prairie-map" aria-label="모험 · 여명의 길목">
    <header>{onBack&&<button type="button" className="secondary dawn-back" onClick={onBack}>뒤로</button>}<div className="dawn-chapter-heading"><h2>모험 · 여명의 길목</h2>{onChapterSelect&&<button type="button" className="secondary" aria-haspopup="dialog" onClick={event=>onChapterSelect(event.currentTarget)}>챕터 선택</button>}</div><button type="button" className="secondary" ref={replayButton} data-opening-replay onClick={()=>setReplaying('opening')}>챕터 오프닝 다시보기</button></header>
    <div className="prairie-panels">
      <div className="prairie-map-left">
        <div className="prairie-landscape" data-prairie-stage={selected} aria-hidden="true"><RunehallBackdrop key={selected} world={dawnLandscape(selected)} animated={animated}/></div>
        <nav aria-label="챕터 탐색" className="prairie-chapters">
          <button type="button" aria-label="이전 챕터" disabled={chapter===1} onClick={()=>travel(-1)}>‹</button>
          <strong>{chapter}장 · {layout.chapters[chapter-1]}</strong>
          <button type="button" aria-label="다음 챕터" disabled={chapter===layout.chapters.length} onClick={()=>travel(1)}>›</button>
        </nav>
        <nav aria-label="스테이지 탐색" className="prairie-stages">
          {layout.stages.filter(item=>item.chapter===chapter).map(item=><button key={item.stage} type="button"
            aria-label={`${item.stage}번 ${item.name}`} aria-pressed={selected===item.stage}
            onClick={()=>setSelected(item.stage)}>{item.stage}</button>)}
        </nav>
      </div>
      <aside className="prairie-progress">
        <h3>{stage.stage} · {stage.name}</h3>
        {playtest&&!playtest.locked&&<button type="button" className="secondary" ref={arrivalButton}
          onClick={()=>setReplaying('arrival')}>{stage.name} 오프닝 다시보기</button>}
        {story&&<p className="prairie-story-summary" data-stage-summary={selected}>{story.summary}</p>}
        {playtest?.rival&&catalog[playtest.rival.regionalMinionId]&&<div className="prairie-opponent">
          <div className="prairie-opponent-art"><LocalCardArt card={catalog[playtest.rival.regionalMinionId]}/></div>
          <span><Sigil kind={playtest.rival.heroClass}/>{playtest.rival.name} · {className[playtest.rival.heroClass]}</span>
        </div>}
        {playtest?<div><span>소보스 개방 XP</span><progress aria-label="소보스 개방 XP" max={playtest.target} value={playtest.xp}/>
          <small>{playtest.xp.toLocaleString('ko-KR')} / {playtest.target.toLocaleString('ko-KR')} XP · {playtest.cleared?'격파 완료':playtest.locked?'잠김':playtest.bossReady?playtest.boss:'일반전'}</small></div>:
        <div><span>소보스 개방 XP</span><progress aria-label="소보스 개방 XP 미연결" max={1} value={0}/><small>— / — XP · 전투 연결 대기</small></div>}
        <PrairieRewardGallery key={selected} stage={selected} name={stage.name} rewardIds={playtest?.rewardIds??stage.neutralRewardCardIds}
          cleared={!!playtest?.cleared} catalog={catalog}/>
        {playtest?.cleared&&<button type="button" className="secondary" ref={localReplayButton} onClick={()=>setReplaying('local')}>이 지역 결말 다시보기</button>}
        {playtest?.pending?<button type="button" onClick={playtest.onResume} disabled={playtest.busy}>초원길 이어하기</button>:
        <button type="button" className="secondary" onClick={event=>playtest?.onPick(event.currentTarget)} disabled={!playtest?.canStart||playtest.busy}>{playtest?.bossReady?'소보스 · 덱 선택':'덱 선택'}</button>}
      </aside>
    </div>
  </section>;
}
