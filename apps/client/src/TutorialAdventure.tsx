import {useEffect,useRef,useState} from 'react';
import {snapshotBattleCatalog} from '../../../packages/engine/src/catalog-snapshot.ts';
import type {Action,GameState,PlayerId} from '../../../packages/engine/src/index.ts';
import {scaledBattleTiming} from '../../../packages/protocol.ts';
import {InlineOfflineNotice} from './OfflineStatus.tsx';
import {Battle} from './Battle.tsx';
import {LandscapeExperience} from './LandscapeExperience.tsx';
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {homeTheme} from './world-themes.ts';
import {catalog,catalogHash} from './data.ts';
import {dawnPlaytestStorageKey} from './solo-slots.ts';
import {encounters,startTutorialBattle,tutorialOpponentAction,tutorialMove,tutorialRoom} from './tutorial-adventure.ts';
import {TUTORIAL_KEY} from './tutorial-progress.ts';
import './tutorial-adventure.css';

type Hint=[string,string];
type SavedBattle={hash:string;index:number;state:Omit<GameState,'catalog'>;shown:string[]};
export type AdventureProgress={version:2;seen:boolean;started:boolean;current:number;completed:number[];finished:boolean;skipped:boolean;battle?:SavedBattle};
const lastEncounter=encounters.length-1;
const key=()=>dawnPlaytestStorageKey('runehall-tutorial-v2');
export function readAdventure():AdventureProgress{
  const initial:AdventureProgress={version:2,seen:false,started:false,current:0,completed:[],finished:false,skipped:false};
  try{
    const stored=JSON.parse(localStorage.getItem(key())??'null');
    if(stored?.version===2&&Number.isInteger(stored.current)&&encounters[stored.current]&&Array.isArray(stored.completed))
      return {...initial,...stored,
        completed:stored.completed.filter((index:unknown)=>Number.isInteger(index)&&typeof index==='number'&&Boolean(encounters[index])),
        // Old completion suppresses first-run prompts and keeps replay available.
        current:stored.finished&&stored.completed.length<=4&&stored.completed.includes(3)&&!stored.battle?4:stored.current,
      };
    const legacy=JSON.parse(localStorage.getItem(dawnPlaytestStorageKey(TUTORIAL_KEY))??'null');
    if(legacy?.version===1&&legacy.seen){
      const skipped=Boolean(legacy.skipped?.length)||!legacy.started;
      return {...initial,seen:true,finished:legacy.finished===true,skipped};
    }
  }catch{}
  return initial;
}
export function writeAdventure(progress:AdventureProgress){
  try{localStorage.setItem(key(),JSON.stringify(progress));}catch{}
}

const hintText=[
  ['카드를 전장으로 드래그하여 소환하세요.','하수인은 일반적으로 다음 턴부터 공격할 수 있습니다.','행동을 마쳤다면 턴을 종료하세요.','하수인을 공격할 대상에게 드래그하세요.'],
  ['영웅 능력으로 피해 1을 줄 수 있습니다. 체력이 낮은 적을 제거할 때 유용합니다.','적을 제거하면서 아군을 살렸습니다. 좋은 교환입니다.','주문을 사용하면 카드에 적힌 효과가 발동합니다.'],
  ['도발 하수인이 있으면 일반 공격은 도발 하수인을 먼저 대상으로 지정해야 합니다.','전투의 함성은 하수인을 손에서 직접 사용할 때 발동합니다.','돌진은 소환한 턴에 바로 공격할 수 있습니다. 속공은 소환한 턴에 상대 하수인만 공격할 수 있습니다.','광역 주문은 여러 하수인을 한 번에 제거할 수 있습니다.'],
  ['초반에는 비용이 낮은 카드를 남기는 것이 유리합니다. 후공은 이번 턴의 마나를 1 늘려주는 동전을 받습니다.','무기를 장착한 영웅은 직접 공격할 수 있습니다. 공격할 때마다 일반적으로 무기 내구도가 감소합니다.','비밀은 특정 조건을 만족하면 자동으로 발동합니다.'],
  ['생명력이 1인 적이 여럿 모였습니다. 신비한 폭발은 모두에게 피해를 줍니다.','불기둥으로 큰 적이 섞인 필드를 정리할 수 있습니다.'],
  ['초반에 바로 낼 수 있는 카드가 있으면 무기를 든 상대를 따라가기 쉽습니다.','도발부터 넘길지, 주문으로 길을 열지 살펴보세요.','적 영웅의 생명력과 이번 턴에 줄 수 있는 피해를 비교해 보세요.'],
];
function availableHints(index:number,state:GameState,goodTrade:boolean):Hint[]{
  const [own,enemy]=state.players;
  const mine=state.phase==='playing'&&state.activePlayer===0;
  const playable=(id:string)=>mine&&own.hand.some(card=>card.cardId===id&&state.catalog[id].cost<=own.mana);
  const flags=[
    [playable('reef_scout'),own.board.some(unit=>unit.cardId==='reef_scout'),mine&&own.board.length>0,mine&&own.board.some(unit=>unit.attacksRemaining>0)],
    [mine&&own.mana>=2&&!own.heroPowerUsed&&enemy.board.some(unit=>unit.health===1),goodTrade,playable('ice_shard')||playable('flame_sphere')],
    [mine&&enemy.board.some(unit=>unit.keywords?.includes('taunt')),playable('archer'),['citadel_knight','reef_charger','wild_boar'].some(playable),playable('mana_burst')&&enemy.board.length>=2],
    [state.phase==='mulligan',Boolean(enemy.weapon),playable('ice_barrier')],
    [mine&&enemy.board.length>=2&&playable('mana_burst'),mine&&enemy.board.length>=2&&playable('flame_tide')],
    [state.phase==='mulligan',mine&&enemy.board.some(unit=>unit.keywords?.includes('taunt')),playable('flame_sphere')],
  ][index];
  return hintText[index].flatMap((message,i)=>flags[i]?[[String(i),message] as Hint]:[]);
}

export function TutorialAdventure({progress,save,leave,first}:{progress:AdventureProgress;save:(value:AdventureProgress)=>void;leave:()=>void;first:boolean}){
  const stateFor=(index:number)=>startTutorialBattle(index,catalog);
  const [index,setIndex]=useState(first?0:progress.current);
  const [screen,setScreen]=useState<'map'|'battle'|'result'>(first?'battle':'map');
  const [state,setState]=useState(()=>first?stateFor(0):undefined);
  const [room,setRoom]=useState(()=>state&&tutorialRoom(state,'TUTORIAL-0'));
  const [hint,setHint]=useState('');
  const [intro,setIntro]=useState(first?encounters[0].intro:'');
  const [error,setError]=useState('');
  const [fullscreen,setFullscreen]=useState<HTMLDivElement|null>(null);
  const resultHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(screen==='result')resultHeading.current?.focus();},[screen]);
  const shown=useRef(new Set<string>());
  const [trade,setTrade]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const match=encounters[index];
  const snapshot=(current:GameState,stage:number)=>{
    const {catalog:_,...data}=current;
    return {hash:catalogHash,index:stage,state:data,shown:[...shown.current]};
  };
  const open=(stage:number,resume=false)=>{
    const pending=progress.battle;
    const saved=resume&&pending?.hash===catalogHash&&pending.index===stage?pending:undefined;
    const next=saved?{...saved.state,catalog:snapshotBattleCatalog(catalog)}:stateFor(stage);
    shown.current=new Set(saved?.shown);
    save({...progress,seen:true,started:true,current:stage,battle:snapshot(next,stage)});
    setIndex(stage);setState(next);setRoom(tutorialRoom(next,'TUTORIAL-'+stage));
    setHint('');setIntro(saved?'':encounters[stage].intro);setTrade(false);
    setError('');setAttempt(value=>value+1);setScreen(next.phase==='finished'?'result':'battle');
  };
  const move=(action:Action,actor:PlayerId=0)=>{
    if(!state||state.phase==='finished')return;
    try{
      const next=tutorialMove(state,actor,action,'TUTORIAL-'+index);
      if(index===1&&actor===0&&action.type==='attack'&&action.target.kind==='minion'){
        const target=action.target.instanceId;
        if(!next.state.players[1].board.some(unit=>unit.instanceId===target)&&next.state.players[0].board.some(unit=>unit.instanceId===action.attackerId))setTrade(true);
      }
      const won=next.state.phase==='finished'&&next.state.winner===0;
      const completed=won?[...new Set([...progress.completed,index])]:progress.completed;
      save({...progress,seen:true,started:true,current:index,completed,battle:snapshot(next.state,index)});
      setState(next.state);setRoom(next.room);setError('');
    }catch(e){setError(e instanceof Error?e.message:'행동을 처리할 수 없습니다.');}
  };
  useEffect(()=>{
    if(!first||!state)return;
    save({...progress,seen:true,started:true,current:0,battle:snapshot(state,0)});
  },[]);
  useEffect(()=>{
    if(!intro)return;
    const timer=setTimeout(()=>setIntro(''),3200);
    return()=>clearTimeout(timer);
  },[intro]);
  useEffect(()=>{
    if(screen!=='battle'||!state||state.phase!=='playing'||
      (state.pendingChoice?state.pendingChoice.owner!==1:state.activePlayer!==1))return;
    const delay=room?.animation?scaledBattleTiming(room.animation,'normal').duration+180:350;
    const timer=setTimeout(()=>move(tutorialOpponentAction(state,index),1),delay);
    return()=>clearTimeout(timer);
  },[screen,state,room,index]);
  useEffect(()=>{
    if(screen!=='battle'||!state||intro||hint||state.phase==='finished')return;
    const candidate=availableHints(index,state,trade).find(([id])=>!shown.current.has(id));
    if(!candidate)return;
    shown.current.add(candidate[0]);
    setHint(candidate[1]);save({...progress,battle:snapshot(state,index)});
  },[screen,state,index,intro,hint,trade]);
  useEffect(()=>{
    if(!hint)return;
    const timer=setTimeout(()=>setHint(''),4000);
    return()=>clearTimeout(timer);
  },[hint]);
  const skip=()=>{
    if(!window.confirm('튜토리얼을 건너뛰고 메인 화면으로 돌아갈까요?'))return;
    save({...progress,seen:true,skipped:true,battle:undefined});leave();
  };
  const finish=()=>{
    if(index!==lastEncounter||state?.winner!==0||!encounters.every((_,i)=>progress.completed.includes(i)))return;
    save({...progress,finished:true,battle:undefined});leave();
  };
  if(screen==='battle'&&room)return <main className="game-main tutorial-field adventure-training" data-game-viewport="landscape">
    <LandscapeExperience battleMenu={fullscreen}/>
    <div className="screen-content"><Battle key={attempt} room={room} opponentName={match.opponent} send={move} connected busy={false} compactUi
      resultReturnLabel="튜토리얼 결과로 이동"
      leave={()=>state?.phase==='finished'?setScreen('result'):setScreen('map')} fullscreenMenu={setFullscreen}/></div>
    {state?.phase!=='finished'&&(intro||hint||error)&&<p role="status" className="adventure-training-hint">{error||intro||hint}</p>}
    <button type="button" className="secondary adventure-training-skip" onClick={skip}>튜토리얼 건너뛰기</button>
  </main>;
  const unlocked=(i:number)=>i===0||progress.completed.includes(i-1);
  return <main className="lobby-main adventure-training-map" data-game-viewport="landscape">
    <RunehallBackdrop world={homeTheme()} animated={false}/><LandscapeExperience/>
    <section aria-label="튜토리얼 모험 지도">
      <h1 ref={screen==='result'?resultHeading:undefined} tabIndex={screen==='result'?-1:undefined}>{screen==='result'?match.title:'첫 모험'}</h1>
      <InlineOfflineNotice/>
      {screen==='result'?<>
        <p>{state?.winner===0?match.win:'같은 경기에서 다시 도전할 수 있습니다.'}</p>
        {state?.winner===0&&index<lastEncounter&&<button onClick={()=>open(index+1)}>다음 경기</button>}
        {state?.winner!==0&&<button onClick={()=>open(index)}>다시 도전</button>}
        {index===lastEncounter&&state?.winner===0&&<button onClick={finish}>튜토리얼 마치기</button>}
        <button className="secondary" onClick={()=>setScreen('map')}>모험 지도</button>
      </>:<ol className="adventure-training-stops">{encounters.map((entry,i)=><li key={entry.title}>
        <button disabled={!unlocked(i)} aria-current={i===progress.current?'step':undefined}
          onClick={()=>open(i,progress.battle?.index===i)}>
          <strong>{entry.location}</strong><span>{entry.title}</span>
          <small>{progress.battle?.index===i?'이어하기':progress.completed.includes(i)?'다시 플레이':unlocked(i)?'도전':'잠김'}</small>
        </button></li>)}</ol>}
      <div className="adventure-training-controls"><button className="secondary" onClick={leave}>메인 화면</button>
      <button className="secondary" onClick={skip}>튜토리얼 건너뛰기</button></div>
    </section>
  </main>;
}
