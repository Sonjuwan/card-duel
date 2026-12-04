import {canResumeCardVersion,savedBattleCatalog} from './saved-battle-catalog.ts';
import {useEffect,useRef,useState} from 'react';
import {snapshotBattleCatalog} from '../../../packages/engine/src/catalog-snapshot.ts';
import type {Action,GameState,PlayerId} from '../../../packages/engine/src/index.ts';
import {scaledBattleTiming} from '../../../packages/protocol.ts';
import {InlineOfflineNotice} from './OfflineStatus.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {Battle} from './Battle.tsx';
import {makePresentationPlan} from './battle-presentation-plan.ts';
import {LandscapeExperience} from './LandscapeExperience.tsx';
import {catalog,catalogHash} from './data.ts';
import {dawnPlaytestStorageKey} from './solo-slots.ts';
import {encounters,startTutorialBattle,tutorialOpponentAction,tutorialMove,tutorialRoom,tutorialCatalog,restoreTutorialInstructor} from './tutorial-adventure.ts';
import {recordTutorialVictory,tutorialStarterIds} from './tutorial-progress.ts';
import type {AdventureProgress} from './tutorial-progress.ts';
import {TutorialGuide} from './TutorialGuide.tsx';

import {AdventureChapterChoices} from './WayruneMenus.tsx';
import './tutorial-adventure.css';

const lastEncounter=encounters.length-1;

export function TutorialAdventure({progress,save,leave,enterPrairie,chapterPickerEnabled,first}:{progress:AdventureProgress;save:(value:AdventureProgress)=>void;leave:()=>void;enterPrairie:()=>void;chapterPickerEnabled?:boolean;first:boolean}){
  const stateFor=(index:number)=>startTutorialBattle(index,catalog);
  const [index,setIndex]=useState(first?0:progress.current);
  const [screen,setScreen]=useState<'map'|'battle'|'result'>(first?'battle':'map');
  const [state,setState]=useState(()=>first?stateFor(0):undefined);
  const [room,setRoom]=useState(()=>state&&tutorialRoom(state,'TUTORIAL-0'));
  const presentationMs=useRef(0);
  const [intro,setIntro]=useState(first?encounters[0].intro:'');
  const [error,setError]=useState('');
  const [fullscreen,setFullscreen]=useState<HTMLDivElement|null>(null);
  const chapterPicker=useRef<HTMLDialogElement>(null);
  const chapterButton=useRef<HTMLButtonElement>(null);
  const resultHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(screen==='result')resultHeading.current?.focus();},[screen]);
  useEffect(()=>{
    let handled=false;
    const consume=(event:KeyboardEvent)=>{event.preventDefault();event.stopPropagation();};
    const keyDown=(event:KeyboardEvent)=>{
      if(event.code!=='Space')return;
      if(handled){consume(event);return;}
      if(event.repeat||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||event.isComposing||
        !window.matchMedia('(hover:hover) and (pointer:fine)').matches)return;
      const action=document.querySelector<HTMLButtonElement>('button[data-tutorial-continue]');
      if(!action||action.disabled||!action.getClientRects().length||action.closest('[inert]'))return;
      const blockingDialog=[...document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')].some(dialog=>
        !dialog.contains(action)&&dialog.getClientRects().length>0&&getComputedStyle(dialog).visibility==='visible');
      if(blockingDialog)return;
      const target=event.target;
      if(target instanceof Element&&target!==action&&target.closest('button, input, select, textarea, a[href], summary, [contenteditable], [role="button"], [role="textbox"]'))return;
      handled=true;
      consume(event);
      action.click();
    };
    const keyUp=(event:KeyboardEvent)=>{
      if(event.code!=='Space'||!handled)return;
      handled=false;
      consume(event);
    };
    const reset=()=>{handled=false;};
    window.addEventListener('keydown',keyDown,true);
    window.addEventListener('keyup',keyUp,true);
    window.addEventListener('blur',reset);
    return()=>{
      window.removeEventListener('keydown',keyDown,true);
      window.removeEventListener('keyup',keyUp,true);
      window.removeEventListener('blur',reset);
    };
  },[]);
  const shown=useRef(new Set<string>());
  const [field,attachField]=useState<HTMLDivElement|null>(null);
  const [attempt,setAttempt]=useState(0);
  const match=encounters[index];
  const legacyLesson=useRef(false);
  const previousMissiles=useRef(false);
  const oldMissileBattle=progress.battle?.index===3&&progress.battle.lessonPack===2&&progress.battle.state.players[0].skipOpeningCoin&&!progress.battle.fourthLessonRevision&&progress.battle.state.phase!=='finished';
  const activeCardHash=useRef(catalogHash);
  const snapshot=(current:GameState,stage:number)=>{
    const {catalog:_,...data}=current;
    return {...(!legacyLesson.current?{lessonPack:2 as const}:{}),firstLessonRevision:1 as const,secondLessonRevision:1 as const,thirdLessonRevision:1 as const,...(stage===3&&!legacyLesson.current&&!previousMissiles.current?{fourthLessonRevision:1 as const}:{}),hash:activeCardHash.current,index:stage,state:data,shown:[...shown.current]};
  };
  const open=(stage:number,resume=false)=>{
    const pending=progress.battle;
    const currentRevision=stage===0?pending?.firstLessonRevision===1:stage===1?pending?.secondLessonRevision===1:stage===2?pending?.thirdLessonRevision===1:true;
    const saved=resume&&pending&&canResumeCardVersion(pending.hash,catalogHash)&&pending.index===stage&&
      (currentRevision||pending.state.phase==='finished')?pending:undefined;
    activeCardHash.current=saved?.hash??catalogHash;
    legacyLesson.current=Boolean(saved&&saved.lessonPack!==2);
    previousMissiles.current=Boolean(saved&&stage===3&&saved.lessonPack===2&&saved.state.players[0].skipOpeningCoin&&!saved.fourthLessonRevision);
    const next=saved?restoreTutorialInstructor({...saved.state,catalog:snapshotBattleCatalog(tutorialCatalog(savedBattleCatalog(catalog,activeCardHash.current),legacyLesson.current,previousMissiles.current))},stage):stateFor(stage);
    shown.current=new Set(saved?.shown);
    save({...progress,seen:true,started:true,current:stage,battle:snapshot(next,stage)});
    presentationMs.current=0;
    setIndex(stage);setState(next);setRoom({...tutorialRoom(next,'TUTORIAL-'+stage),restored:Boolean(saved)});
    setIntro(saved?'':encounters[stage].intro);
    setError('');setAttempt(value=>value+1);setScreen(next.phase==='finished'?'result':'battle');
  };
  const move=(action:Action,actor:PlayerId=0)=>{
    if(!state||state.phase==='finished')return;
    try{
      const next=tutorialMove(state,actor,action,'TUTORIAL-'+index,legacyLesson.current);
      if(actor===0&&index<2&&action.type==='attack'&&state.players[0].board.some(unit=>unit.instanceId===action.attackerId&&unit.cardId==='reef_scout'))
        shown.current.add('first-attack');
      const won=next.state.phase==='finished'&&next.state.winner===0;
      const updated=won?recordTutorialVictory(progress,index):progress;
      save({...updated,seen:true,started:true,current:index,battle:snapshot(next.state,index)});
      const animation=next.room.animation;
      presentationMs.current=animation?(room&&makePresentationPlan(room,next.room,animation,0)?.duration)
        ||scaledBattleTiming(animation,'normal').duration:0;
      setState(next.state);setRoom(next.room);setError('');
    }catch(e){setError(e instanceof Error?e.message:'행동을 처리할 수 없습니다.');}
  };
  useEffect(()=>{
    if(!first||!state)return;
    save({...progress,seen:true,started:true,current:0,battle:snapshot(state,0)});
  },[]);
  useEffect(()=>{
    if(screen!=='battle'||intro||!state||state.phase!=='playing'||
      (state.pendingChoice?state.pendingChoice.owner!==1:state.activePlayer!==1))return;
    const delay=room?.animation?presentationMs.current+510:650;
    const timer=setTimeout(()=>move(tutorialOpponentAction(state,index,legacyLesson.current),1),delay);
    return()=>clearTimeout(timer);
  },[screen,state,room,index,intro]);
  const [skippedReward,setSkippedReward]=useState(false);
  const skip=()=>{
    if(!window.confirm('튜토리얼을 건너뛰고 메인 화면으로 돌아갈까요?'))return;
    save({...progress,seen:true,skipped:progress.finished?progress.skipped:true,battle:undefined});setSkippedReward(true);setScreen('result');
  };
  const finish=()=>{
    if(index!==lastEncounter||state?.winner!==0||!encounters.every((_,i)=>progress.completed.includes(i)))return;
    save({...progress,battle:undefined});enterPrairie();
  };
  const battleControls=<div className="tutorial-battle-controls" role="group" aria-label="튜토리얼 경기 관리">
    <button type="button" className="secondary tutorial-restart" onClick={()=>{if(window.confirm('현재 경기만 처음부터 다시 시작할까요?'))open(index);}}>다시 시작하기</button>
    <button type="button" className="secondary adventure-training-skip" onClick={skip}>튜토리얼 건너뛰기</button>
  </div>;
  if(screen==='battle'&&room)return <main className="game-main tutorial-field adventure-training" data-game-viewport="landscape">
    <LandscapeExperience battleMenu={fullscreen}/>
    <div className="screen-content" ref={attachField}><Battle key={attempt} battleCatalog={state?.catalog} room={room} opponentName={match.opponent} send={move} connected busy={false} compactUi tutorialControls tutorialToolbar={battleControls}
      resultReturnLabel="튜토리얼 결과로 이동"
      leave={()=>state?.phase==='finished'?setScreen('result'):setScreen('map')} fullscreenMenu={setFullscreen}/></div>
    {state&&field&&<TutorialGuide key={attempt} field={field} state={state} index={index} shown={shown.current} intro={intro?`${match.opponent} · ${intro}`:''} dismissIntro={()=>setIntro('')} remember={()=>save({...progress,battle:snapshot(state,index)})}/>}
    {error&&<p role="status" className="adventure-training-hint">{error}</p>}
  </main>;
  const completedFinal=screen==='result'&&(skippedReward||index===lastEncounter&&state?.winner===0);
  const unlocked=(i:number)=>i===0||progress.completed.includes(i-1);
  return <main className="lobby-main adventure-training-map" data-game-viewport="landscape">
    <LandscapeExperience/>
    <section aria-label="튜토리얼 모험 지도" className={screen==='result'?(completedFinal?"tutorial-result tutorial-completion":"tutorial-result"):undefined}>
      {screen==='map'&&chapterPickerEnabled?<header className="tutorial-map-header">
        <button type="button" className="secondary tutorial-map-back" onClick={leave}>뒤로</button>
        <div className="dawn-chapter-heading">
          <h1>튜토리얼</h1>
          <button ref={chapterButton} type="button" className="secondary" aria-haspopup="dialog" onClick={()=>chapterPicker.current?.showModal()}>챕터 선택</button>
        </div>
      </header>:<h1 ref={screen==='result'?resultHeading:undefined} tabIndex={screen==='result'?-1:undefined}>{completedFinal?'튜토리얼 완료':screen==='result'?match.title:'튜토리얼'}</h1>}
      {screen==='map'&&chapterPickerEnabled&&<dialog ref={chapterPicker} className="lobby-dialog wayrune-chapter-picker" aria-label="모험 챕터 선택" onClose={()=>chapterButton.current?.focus()}>
        <form method="dialog"><button className="secondary" autoFocus>뒤로</button></form>
        <h2>모험 · 챕터 선택</h2>
        <AdventureChapterChoices select={chapter=>{
          chapterPicker.current?.close();
          if(chapter==='dawn')enterPrairie();
        }}/>
      </dialog>}
      {!completedFinal&&<InlineOfflineNotice/>}
      {screen==='result'?<>
        {!completedFinal&&<p>{state?.winner===0?match.win:'같은 경기에서 다시 도전할 수 있습니다.'}</p>}
        {completedFinal&&<div className="tutorial-reward-fan" aria-hidden="true">{tutorialStarterIds.slice(0,9).flatMap((id,i)=>catalog[id]?[<i key={id} style={{'--reward-index':i-4} as React.CSSProperties}><BattleCard card={catalog[id]} displayOnly/></i>]:[])}</div>}
        {completedFinal&&<p className="tutorial-completion-award">기본 카드 {tutorialStarterIds.length}장 보유</p>}
        <div className="tutorial-result-actions">
          {completedFinal
            ? <button type="button" data-tutorial-continue={!skippedReward||undefined} className="tutorial-completion-primary" onClick={skippedReward?enterPrairie:finish}>초원길로 가기</button>
            : state?.winner===0
              ? <button type="button" data-tutorial-continue onClick={()=>open(index+1)}>다음 경기</button>
              : <button onClick={()=>open(index)}>다시 도전</button>}
          <button className="secondary" onClick={()=>setScreen('map')}>모험 지도</button>
          <button className="secondary" onClick={leave}>{chapterPickerEnabled?(index===0?'플레이로 돌아가기':'뒤로'):'메인 화면'}</button>
          {!completedFinal&&<button className="secondary" onClick={skip}>튜토리얼 건너뛰기</button>}
        </div>
      </>:<>{progress.finished&&<button onClick={()=>open(0)}>1판부터 다시 하기</button>}<ol className="adventure-training-stops">{encounters.map((entry,i)=><li key={entry.title}>
        <button disabled={!unlocked(i)} aria-current={i===progress.current?'step':undefined}
          onClick={()=>open(i,progress.battle?.index===i&&!(i===3&&oldMissileBattle))}>
          <span className="training-location">{entry.location}</span><strong>{entry.title}</strong><span>{entry.opponent}</span>
          <small>{i===3&&oldMissileBattle?'새 구성으로 시작':progress.battle?.index===i?'이어하기':progress.completed.includes(i)?'다시 플레이':unlocked(i)?'도전':'잠김'}</small>
        </button>{i===3&&oldMissileBattle&&<button className="secondary" onClick={()=>open(i,true)}>이전 구성 이어하기</button>}</li>)}</ol></>}
      {screen==='map'&&<div className="adventure-training-controls">
        {!chapterPickerEnabled&&<button className="secondary" onClick={leave}>메인 화면</button>}
        <button className="secondary" onClick={skip}>튜토리얼 건너뛰기</button>
      </div>}
      {completedFinal&&<InlineOfflineNotice/>}
    </section>
  </main>;
}
