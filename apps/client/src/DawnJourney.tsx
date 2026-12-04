import {savedBattleCatalog} from './saved-battle-catalog.ts';
import {hasPendingPrairie,PrairiePlaytest} from './PrairiePlaytest.tsx';
import {PrairieStageMap} from './PrairieStageMap.tsx';
import {RankCrest} from './RankCrest.tsx';
/// <reference types="vite/client" />
import {currentSoloNamespace,dawnPlaytestStorageKey,usesIntegratedUi} from './solo-slots.ts';
import {useContext,useEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {dawnCrossroads,dawnFinalTitle,dawnRank,dawnRankLevels,dawnStages} from '../../../packages/campaign/design.ts';
import {dawnMatchCatalog} from '../../../packages/campaign/match.ts';
import {dawnPirateOwnedIds} from '../../../packages/campaign/decks.ts';
import {dawnOwnedCards,dawnProgressView,dawnUnlockIndex,newDawnProgress} from '../../../packages/campaign/progress.ts';
import type {DawnMode,DawnSlot,DawnSpeed} from '../../../packages/campaign/progress.ts';
import {adventureOrder} from '../../../packages/campaign/opponents.ts';
import {dawnExclusiveDefinitions} from '../../../packages/campaign/exclusive-cards.ts';
import {validateDawnPlayerDeck} from '../../../packages/campaign/decks.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {BOT_DIFFICULTIES,HERO_CLASSES,PLAYABLE_HERO_CLASSES} from '../../../packages/engine/src/index.ts';
import type {Card,Catalog,Deck,HeroClass} from '../../../packages/engine/src/index.ts';
import type {AnimationSpeed,RoomView} from '../../../packages/protocol.ts';
import {Battle} from './Battle.tsx';
import {BattleCard,CardInspector} from './battle-pieces.tsx';
import {LocalHeroArt} from './local-art.tsx';
import {className} from './data.ts';
import {ClassicNamesContext,displayCardName} from './card-names.ts';
import type {DawnOverview,DawnRequest,DawnResponse} from './dawn-protocol.ts';
import {canDawnBotMove} from './dawn-duel.ts';
import {useChapterScore} from './chapter-music.ts';
import DawnWorker from './dawn.worker.ts?worker&inline';
import './dawn-journey.css';

type Props={slot:DawnSlot;catalog:Catalog;hash:string;initialMode:'adventure'|'arena';animationSpeed:AnimationSpeed;trial?:boolean;integratedUi?:boolean;backgroundMotion?:boolean;prairieAcceleration?:boolean;onBack?:()=>void;onChapterSelect?:(button:HTMLButtonElement)=>void;existingJourney?:boolean;setExistingJourney?:(show:boolean)=>void;
  picker?:(deck:Deck,update:(deck:Deck)=>void,owned:string[],start:(deck:Deck)=>void,validate:(deck:Deck)=>void)=>ReactNode;
  onBattle:(active:boolean)=>void;fullscreenMenu:(menu:HTMLDivElement|null)=>void;
  editor:(deck:Deck,update:(deck:Deck)=>void,owned:string[])=>ReactNode};
const modes:Record<DawnMode,string>={adventure:'모험',arena:'투기장',boss:'보스',adventurePractice:'모험 연습',arenaPractice:'투기장 연습'};
const gating={adventure:'일반 모험 36조합 격파',cards:'지역 보상 카드 전부 해금',arena:'투기장 목표 달성'};
const xp=new Intl.NumberFormat('ko-KR');
type JourneyMode='adventure'|'arena';
function storageDeck(key:string):Deck|undefined{
  try{return JSON.parse(localStorage.getItem(key)??'null')??undefined;}catch{return undefined;}
}
export function DawnJourney({slot,catalog,hash,initialMode,animationSpeed,trial=false,integratedUi=false,backgroundMotion=true,prairieAcceleration=false,onBack,onChapterSelect,existingJourney,setExistingJourney,picker,onBattle,fullscreenMenu,editor}:Props){
  const classicNames=useContext(ClassicNamesContext);
  const rewardCardName=({id,name}:{id:string;name:string})=>catalog[id]?displayCardName(catalog[id],classicNames):name;
  const worker=useRef<Worker|null>(null),timer=useRef<number|undefined>(undefined);
  const view=useRef<RoomView|undefined>(undefined);
  const [overview,setOverview]=useState<DawnOverview|null|undefined>(undefined);
  const [room,setRoom]=useState<RoomView>();
  const [battleCardHash,setBattleCardHash]=useState<string>();
  const [battleDefinition,setBattleDefinition]=useState<Extract<DawnResponse,{type:'update'}>['battleDefinition']>();
  useChapterScore(integratedUi&&room&&(battleDefinition?.mode==='arena'||battleDefinition?.mode==='arenaPractice')?'stage-07':undefined,2);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [mode,setMode]=useState(initialMode),[stagePreview,setPreview]=useState<number>();
  const [trialLevel,setTrialLevel]=useState<number>(1),[trialBoss,setTrialBoss]=useState(false);
  const [trialClass,setTrialClass]=useState(1),[trialStyle,setTrialStyle]=useState(1),[trialVariant,setTrialVariant]=useState(1);
  const route=useRef<HTMLElement>(null);
  const hubHeading=useRef<HTMLHeadingElement>(null);
  const returnFocusPending=useRef(false);
  const inBattle=Boolean(room);
  const inspectorDialog=useRef<HTMLDialogElement>(null),rewardDialog=useRef<HTMLDialogElement>(null);
  const [rewards,setRewards]=useState<string[]>([]),[inspected,inspect]=useState<Card>();
  useEffect(()=>{if(inspected&&!inspectorDialog.current?.open)inspectorDialog.current?.showModal();},[inspected]);
  useEffect(()=>{if(!room&&rewards.length&&!rewardDialog.current?.open)rewardDialog.current?.showModal();},[room,rewards]);
  useEffect(()=>{
    if(inBattle){returnFocusPending.current=true;return;}
    if(!returnFocusPending.current||rewards.length||!hubHeading.current)return;
    returnFocusPending.current=false;
    hubHeading.current.focus();
  },[inBattle,rewards.length]);
  const [plannedStage,setPlannedStage]=useState(1);
  const [launchMode,setLaunchMode]=useState<DawnMode>();
  const [pickerDraft,setPickerDraft]=useState<Deck>();
  const pickerOpener=useRef<HTMLButtonElement>(null);
  const selectionDialog=useRef<HTMLDialogElement>(null);
  const honorButton=useRef<HTMLButtonElement>(null);
  const rankDialog=useRef<HTMLDialogElement>(null);
  const cardsDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(launchMode&&!selectionDialog.current?.open)selectionDialog.current?.showModal();},[launchMode]);
  const [saveRetryable,setSaveRetryable]=useState(false);
  const [editing,setEditing]=useState(false),[questOpen,setQuestOpen]=useState(false);
  const namespace=currentSoloNamespace();
  const prairieEnabled=usesIntegratedUi(namespace,import.meta.env.VITE_WAYRUNE_OFFICIAL_UI==='1');
  const [preferPrairie]=useState(()=>prairieEnabled&&hasPendingPrairie(slot));
  useEffect(()=>{
    if(prairieEnabled&&integratedUi&&initialMode==='adventure'&&!trial&&!preferPrairie&&existingJourney===undefined&&overview?.pending)
      setExistingJourney?.(true);
  },[prairieEnabled,integratedUi,initialMode,trial,preferPrairie,existingJourney,overview?.pending,setExistingJourney]);
  const draftKey=dawnPlaytestStorageKey(`runehall-dawn-deck-${slot}`);
  const [saved,setSaved]=useState<Partial<Record<JourneyMode,Deck>>>(()=>{
    const previous=storageDeck(draftKey);
    return {adventure:storageDeck(`${draftKey}-adventure`)??previous,arena:storageDeck(`${draftKey}-arena`)??previous};
  });
  const owned=useMemo(()=>[...(overview?dawnOwnedCards(overview):dawnCrossroads.initial_cards),...dawnPirateOwnedIds(catalog)],[overview,catalog]);
  const arenaEntry=integratedUi&&mode==='arena';
  const journey:DawnOverview|null=overview??(arenaEntry?newDawnProgress(slot,0):null);
  const unlockIndex=journey?dawnUnlockIndex(journey):0;
  const draft=saved[mode]??basicDeck(catalog,'warrior');
  let legalDraft=true;
  try{validateDawnPlayerDeck(draft,catalog,unlockIndex);}catch{legalDraft=false;}
  const saveDeck=(next:Deck)=>{
    setSaved(previous=>({...previous,[mode]:next}));
    try{localStorage.setItem(`${draftKey}-${mode}`,JSON.stringify(next));}catch{setError(`${modes[mode]} 덱을 저장할 수 없습니다.`);}
  };

  useEffect(()=>{
    const path=route.current,center=path?.querySelector<HTMLElement>('[aria-current="step"]');
    if(!path||!center)return;
    path.scrollLeft+=center.getBoundingClientRect().left-path.getBoundingClientRect().left+(center.clientWidth-path.clientWidth)/2;
  },[overview?.stage,inBattle]);

  useEffect(()=>{
    const connection=new DawnWorker();
    worker.current=connection;
    const stopTimer=()=>{if(timer.current!==undefined)window.clearTimeout(timer.current);timer.current=undefined;};
    const onVisibility=()=>{
      stopTimer();
      const match=view.current;
      const visible=!document.hidden;
      connection.postMessage({type:'visibility',visible,at:performance.timeOrigin+performance.now()} satisfies DawnRequest);
      if(visible&&match?.state&&canDawnBotMove(match))connection.postMessage({type:'plan',revision:match.state.revision} satisfies DawnRequest);
    };
    connection.onmessage=({data}:MessageEvent<DawnResponse>)=>{
      if(data.type==='error'){stopTimer();setBusy(false);setError(data.message);setSaveRetryable(!!data.saveRetryable);return;}
      if(data.type==='planned'){
        if(document.hidden||view.current?.state?.revision!==data.revision)return;
        stopTimer();
        timer.current=window.setTimeout(()=>{
          if(!document.hidden&&view.current?.state?.revision===data.revision)connection.postMessage({type:'bot',revision:data.revision} satisfies DawnRequest);
        },data.wait);
        return;
      }
      stopTimer();setSaveRetryable(false);
      view.current=data.room;setRoom(data.room);setBattleCardHash(data.battleCardHash);setBattleDefinition(data.battleDefinition);setOverview(data.overview);setBusy(false);
      onBattle(!!data.room);
      if(data.rewards?.length)setRewards(data.rewards);
      if(!document.hidden&&data.room?.state&&canDawnBotMove(data.room))connection.postMessage({type:'plan',revision:data.room.state.revision} satisfies DawnRequest);
    };
    connection.onerror=()=>{setBusy(false);setError('여명의 길목 전투 모듈을 시작할 수 없습니다.');};
    document.addEventListener('visibilitychange',onVisibility);
    connection.postMessage({type:'load',slot,catalog,hash,trial,namespace} satisfies DawnRequest);
    if(document.hidden)onVisibility();
    return ()=>{stopTimer();document.removeEventListener('visibilitychange',onVisibility);connection.terminate();worker.current=null;onBattle(false);};
  },[catalog,hash,slot,trial,namespace,onBattle]);
  const send=(message:DawnRequest)=>{setError('');setBusy(true);worker.current?.postMessage(message);};
  const scopedCatalog=useMemo(()=>{
    const pending=battleDefinition;
    const base=battleCardHash?savedBattleCatalog(catalog,battleCardHash):catalog;
    return pending?dawnMatchCatalog(base,{...pending,id:'ui',deckId:'ui',playerUnlockIndex:0,aiLevel:1,seed:0}):base;
  },[catalog,battleCardHash,battleDefinition?.stage,battleDefinition?.mode]);

  if(room)return <>
    {error&&<p role="alert" className="error game-error-toast">{error}</p>}
    <Battle key={room.code} room={room} battleCatalog={scopedCatalog} opponentName={battleDefinition?.opponentName} arenaBattle={battleDefinition?battleDefinition.mode==='arena'||battleDefinition.mode==='arenaPractice':arenaEntry} dawnRegion={dawnStages[(battleDefinition?.stage??1)-1].region} connected busy={busy} compactUi fullscreenMenu={fullscreenMenu}
      resultReturnLabel={trial?'시험 설정으로 돌아가기':arenaEntry?'투기장으로 돌아가기':'여명의 길목으로 돌아가기'}
      resultDetails={battleDefinition?.mode==='arenaPractice'?<p>연습전 · 명예 점수 및 여정 XP 변동 없음</p>:battleDefinition?.arenaPoints&&(()=>{
        const {before,after}=battleDefinition.arenaPoints,previous=dawnRank(before),next=dawnRank(after);
        return <p aria-label="투기장 정산">명예 점수 {before} → {after}{previous.index!==next.index&&<> · {next.index>previous.index?'승급':'강등'} · {next.name}</>}</p>;
      })()}
      autoSaved={trial?undefined:!saveRetryable} savePending={!trial&&busy} saveRetryable={saveRetryable} onRetrySave={()=>send({type:'retrySave'})}
      send={action=>{if(room.state)send({type:'act',revision:room.state.revision,action});}}
      leave={()=>send({type:'pause'})} onPause={trial?undefined:()=>send(saveRetryable?{type:'retrySave',leaveAfter:true}:{type:'pause'})}/>
  </>;
  if(overview===undefined)return <p className="dawn-status" role={error?'alert':'status'}>{error||'여명의 길목을 불러오는 중입니다.'}</p>;
  const cardPopup=inspected&&<dialog className="dawn-popup" ref={inspectorDialog} aria-label="모험 카드 상세" onClose={()=>inspect(undefined)}><button type="button" autoFocus onClick={()=>inspectorDialog.current?.close()}>닫기</button><CardInspector item={{card:inspected}} catalog={catalog}/></dialog>;
  if(trial){
    const stage=dawnStages[(stagePreview??1)-1];
    const trialCards=dawnExclusiveDefinitions(stage.id);
    return <section className="dawn-page" aria-label="여명의 길목 시험" data-region={stage.region}>
      <h2 ref={hubHeading} tabIndex={-1}>여명의 길목 시험</h2>
      <div className="dawn-controls">
      {integratedUi&&<button type="button" onClick={()=>cardsDialog.current?.showModal()}>지역 보상 카드</button>}
        <label>장소 <select value={stage.id} onChange={event=>{const id=Number(event.target.value);setPreview(id);setTrialLevel(trialBoss?dawnStages[id-1].boss_ai_level:dawnStages[id-1].ai_level);}}>{dawnStages.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>상대 <select value={trialBoss?'boss':'regular'} onChange={event=>{const boss=event.target.value==='boss';setTrialBoss(boss);setTrialLevel(boss?stage.boss_ai_level:stage.ai_level);}}><option value="regular">일반 모험</option><option value="boss">{stage.boss.name}</option></select></label>
        {!trialBoss&&<>
          <label>상대 직업 <select value={trialClass} onChange={event=>setTrialClass(Number(event.target.value))}>{dawnCrossroads.classes.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label>
          <label>유형 <select value={trialStyle} onChange={event=>setTrialStyle(Number(event.target.value))}>{dawnCrossroads.archetypes.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label>
          <label>변형 <select value={trialVariant} onChange={event=>setTrialVariant(Number(event.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        </>}
        <label>AI 단계 <select value={trialLevel} onChange={event=>setTrialLevel(Number(event.target.value))}>{BOT_DIFFICULTIES.map(level=><option key={level} value={level}>{level}</option>)}</select></label>
        <button type="button" disabled={busy} onClick={()=>send({type:'trial',stage:stage.id,candidate:trialBoss?'boss':`c${trialClass}_a${trialStyle}_v${trialVariant}`,level:trialLevel,seed:crypto.getRandomValues(new Uint32Array(1))[0],deck:basicDeck(catalog,'warrior'),animationSpeed})}>시험 전투 시작</button>
      </div>
      <p>{trialBoss?`생명력 ${stage.boss.health} · ${stage.boss.hero_power}`:stage.encounter_titles[trialClass-1].name}</p>
      <div className="dawn-cards" aria-label="지역 전용 카드">{trialCards.map(card=><button type="button" key={card.id} onClick={()=>inspect(card)}>{card.name}</button>)}</div>
      {error&&<p role="alert">{error}</p>}{cardPopup}
    </section>;
  }
  if(integratedUi&&!trial&&initialMode==='adventure'&&!(existingJourney??Boolean(overview?.pending&&!preferPrairie)))
    return prairieEnabled?<PrairiePlaytest slot={slot} catalog={catalog} hash={hash} animated={backgroundMotion} animationSpeed={animationSpeed} accelerated={prairieAcceleration}
      onBack={onBack} onChapterSelect={onChapterSelect} selected={plannedStage} setSelected={setPlannedStage}
      onBattle={onBattle} fullscreenMenu={fullscreenMenu} picker={picker}/>:
      <PrairieStageMap animated={backgroundMotion} onBack={onBack} onChapterSelect={onChapterSelect} selected={plannedStage} setSelected={setPlannedStage}/>;
  if(!journey)return <section className="dawn-page dawn-village" aria-label={dawnCrossroads.name}>
    <h2>{dawnCrossroads.name}</h2><p>모험가 마을</p>
    <button type="button" disabled={busy} onClick={()=>send({type:'journey',seed:crypto.getRandomValues(new Uint32Array(1))[0]})}>새 여행 시작</button>
    {error&&<p role="alert">{error}</p>}
  </section>;
  const progress=dawnProgressView(journey),current=progress.stage;
  const stage=dawnStages[(stagePreview??current.id)-1];
  const visiting=stage.id!==current.id;
  const rewardProgress=journey.conquered.includes(stage.id)?stage.xp_required:visiting?0:journey.stageXp;
  const nextReward=stage.rewards.find(reward=>reward.stage_xp>rewardProgress);
  const floor=dawnStages[current.id-2]?.arena_cumulative_points_required??0;
  const target=current.arena_cumulative_points_required===360?dawnFinalTitle:dawnRank(current.arena_cumulative_points_required).name;
  const locked=!!overview?.pending;
  const validate=(selected:Deck)=>validateDawnPlayerDeck(selected,catalog,unlockIndex);
  const open=(next:DawnMode,opener:HTMLButtonElement)=>{if(integratedUi&&picker){pickerOpener.current=opener;setPickerDraft(draft);setLaunchMode(next);}else if(legalDraft)send({type:'start',mode:next,stage:stage.id,deck:draft,animationSpeed});};
  const choose=(selected:Deck)=>{
    if(!launchMode)return;
    try{validate(selected);}catch(error){setError((error as Error).message);return;}
    selectionDialog.current?.close();
    saveDeck(selected);
    send({type:'start',mode:launchMode,stage:stage.id,deck:selected,animationSpeed,...(!overview&&arenaEntry?{journeySeed:crypto.getRandomValues(new Uint32Array(1))[0]}:{})});
  };
  const honor=(level:(typeof dawnRankLevels)[number])=>({
    rank:level.index+1,division:5-level.index%5,league:level.name.replace(/ [1-5]$/,''),
    name:level.name,deckPower:0,intelligence:0,
  });
  const deckPicker=launchMode&&picker&&<dialog ref={selectionDialog} className="wayrune-campaign-picker" aria-label="덱 선택" onClose={event=>{
    if(event.target!==event.currentTarget||event.currentTarget.open)return;
    setLaunchMode(undefined);
    pickerOpener.current?.focus({preventScroll:true});
  }}>
    <form method="dialog"><button className="secondary" autoFocus>뒤로</button></form>
    {arenaEntry&&<strong className="wayrune-arena-match-mode">{launchMode==='arena'?'랭크전':'연습전'}</strong>}
    {picker(pickerDraft??draft,setPickerDraft,owned,choose,validate)}
  </dialog>;
  if(arenaEntry)return <section className="dawn-page dawn-integrated wayrune-arena" aria-label="투기장" data-region={current.region}>
    <header className="dawn-heading wayrune-arena-heading">
      {onBack&&<button type="button" className="secondary dawn-back" onClick={onBack}>뒤로</button>}
      <h2 ref={hubHeading} tabIndex={-1}>투기장</h2>
    </header>
    <div className="dawn-content wayrune-arena-content">
      <div className="wayrune-arena-panels">
        <div className="wayrune-arena-rank">
          <button ref={honorButton} type="button" className="wayrune-honor" aria-haspopup="dialog" onClick={()=>rankDialog.current?.showModal()}>
            <span aria-hidden="true"><RankCrest rank={honor(progress.rank)} artwork="arena"/></span>
            {progress.rank.name}
          </button>
          <div className="wayrune-arena-progress">
            <progress aria-label="명예 점수" max={current.arena_cumulative_points_required-floor} value={journey.rankPoints-floor}/>
            <small>현재 단계 {progress.rank.points} / {progress.rank.points_required}점</small>
            <small>명예 {journey.rankPoints} / {current.arena_cumulative_points_required}점 · 목표 {target}</small>
            <small>해금 카드풀 {owned.length}종</small>
          </div>
        </div>
        <div className="wayrune-arena-actions">
          <h3>투기장 입장</h3>
          {overview?.pending?
            <button type="button" disabled={busy} onClick={()=>send({type:'resume'})}>{modes[overview.pending.mode]} 이어하기</button>:
            <>
              <button type="button" disabled={busy} onClick={event=>open(progress.rankLocked?'arenaPractice':'arena',event.currentTarget)}>덱 선택</button>
              {progress.rankLocked?<small>지역 랭크 목표 달성 · 연습전</small>:
                <button type="button" className="secondary" disabled={busy} onClick={event=>open('arenaPractice',event.currentTarget)}>연습전 덱 선택</button>}
            </>}
        </div>
      </div>
      {error&&<p role="alert" className="error">{error}</p>}
    </div>
    <dialog ref={rankDialog} className="lobby-dialog wayrune-honors" aria-label="명예 등급" onClose={()=>honorButton.current?.focus()}>
      <form method="dialog"><h3>명예 등급</h3><button autoFocus>닫기</button></form>
      <div>{dawnRankLevels.filter(level=>level.index%5===0).map(level=><figure key={level.index}>
        <span aria-hidden="true"><RankCrest rank={honor(level)} artwork="arena" showDivision={false}/></span><figcaption>{honor(level).league}</figcaption>
      </figure>)}</div>
    </dialog>
    {deckPicker}
    {rewards.length>0&&<dialog className="dawn-popup" ref={rewardDialog} aria-label="모험 카드 획득" onClose={()=>setRewards([])}><h3>새 카드 획득</h3><button type="button" autoFocus onClick={()=>rewardDialog.current?.close()}>확인</button>
      <div className="dawn-reveal">{rewards.map(id=><BattleCard key={id} card={catalog[id]} enabled={false}/>)}</div></dialog>}
  </section>;
  const representative=journey.rival?.representative&&dawnExclusiveDefinitions(current.id).find(c=>c.id===journey.rival?.representative);
  const quests=Object.values(journey.quests?.active??{});
  return <section className={`dawn-page${integratedUi?' dawn-integrated':''}`} aria-label={dawnCrossroads.name} data-region={current.region}>
    <header className="dawn-heading">{onBack&&<button type="button" className="secondary dawn-back" onClick={()=>{
      if(prairieEnabled&&integratedUi&&initialMode==='adventure'&&setExistingJourney){
        setExistingJourney(false);
        requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-current-journey]')?.focus());
      }else onBack();
    }}>뒤로</button>}<div><p>{dawnCrossroads.name} · 슬롯 {slot}</p><h2 ref={hubHeading} tabIndex={-1}>{stage.name}</h2>{initialMode==='adventure'&&onChapterSelect&&<button type="button" className="secondary" aria-haspopup="dialog" onClick={event=>onChapterSelect(event.currentTarget)}>챕터 선택</button>}</div>
      {integratedUi&&mode==='adventure'&&<button type="button" className="secondary" onClick={()=>setExistingJourney?.(false)}>스테이지 지도</button>}
      {!integratedUi&&<div className="dawn-tabs" role="group" aria-label="플레이 모드">
        {(['adventure','arena'] as const).map(tab=><button key={tab} type="button" aria-pressed={mode===tab} onClick={()=>{setMode(tab);setEditing(false);}}>{modes[tab]}</button>)}
      </div>}
    </header>
    <div className="dawn-content">
    <nav ref={route} className="dawn-route" aria-label="여정 지도">
      {dawnStages.map(item=><button type="button" key={item.id} data-current={item.id===current.id||undefined}
        aria-current={item.id===current.id?'step':undefined} aria-pressed={item.id===stage.id} onClick={()=>setPreview(item.id)}>
        {journey.conquered.includes(item.id)?'✓ ':item.id>current.id?'🔒 ':''}{item.name}
      </button>)}
    </nav>
    <div className="dawn-body">
      <article className="dawn-summary">
        <p>{stage.region}</p>
        <h3>{visiting?stage.environment:mode==='arena'?progress.rank.name:progress.subarea.name}</h3>
        <p>{visiting?stage.story:mode==='arena'?journey.rival?.arenaName:journey.rival?.name}</p>
        {!visiting&&mode==='adventure'&&<>
          <div className="dawn-rival-actions">{journey.rival?.heroClass&&<span className="dawn-rival"><LocalHeroArt heroClass={journey.rival.heroClass as HeroClass}/>{journey.rival.archetype}</span>}
          {representative&&<button type="button" className="secondary" onClick={()=>inspect(representative)}>상대 전용 카드 · {representative.name}</button>}</div>
          <div className="dawn-subareas">{current.subareas.map((area,index)=><span key={area.name} data-active={area===progress.subarea||undefined}>{area.name}<progress aria-label={area.name} max={9} value={Math.max(0,Math.min(9,journey.regularWins-index*9))}/></span>)}</div>
          <details className="dawn-encounters"><summary>36조합 진행 상세</summary><ol>{adventureOrder(journey.seed,current.id).map((combo,index)=><li key={`${combo.classIndex}-${combo.typeIndex}`}>
            {dawnCrossroads.classes[combo.classIndex]} · {dawnCrossroads.archetypes[combo.typeIndex]} · {index<journey.regularWins?'승리':index===journey.regularWins?'현재 상대':'대기'}
          </li>)}</ol></details>
        </>}
        {!visiting&&mode==='arena'&&<><progress aria-label="명예 점수" max={current.arena_cumulative_points_required-floor} value={journey.rankPoints-floor}/><p>{target} · {Math.max(0,current.arena_cumulative_points_required-journey.rankPoints)}점 남음</p></>}
        {visiting&&<p>{stage.id>current.id?'이전 지역의 보스를 격파하면 열립니다.':'정복한 장소'}</p>}
      </article>
      <aside className="dawn-objectives">
        <h3>{stage.boss.name}</h3>
        <p>생명력 {stage.boss.health} · {stage.boss.hero_power}</p>
        {journey.conquered.includes(stage.id)&&<p>획득 칭호 · {stage.boss.reward_title}</p>}
        {!visiting&&<>
          <span>일반 모험 {journey.regularWins}/36 · 보유 {owned.length}/382종</span>
          <progress aria-label={integratedUi?"소보스 개방 XP":"지역 보상 카드 XP"} max={current.xp_required} value={journey.stageXp}/>
          <span>{xp.format(journey.stageXp)} / {xp.format(current.xp_required)} XP</span>
          {progress.missing.length>0&&<p>보스 개방 조건 · {progress.missing.map(key=>gating[key]).join(' · ')}</p>}
        </>}
      </aside>
    </div>
    {integratedUi?<>
      <dialog ref={cardsDialog} className="lobby-dialog" aria-label="지역 보상 카드">
        <form method="dialog"><button autoFocus>뒤로</button></form>
        <h3>{stage.name}</h3>
      <div className="dawn-cards" aria-label={stage.name+' 보상 카드'}>{stage.rewards.map(reward=><button type="button" key={reward.id}
        data-owned={rewardProgress>=reward.stage_xp||undefined} onClick={()=>inspect(catalog[reward.id])}>
        {rewardCardName(reward)} · {reward.stage_xp} XP
      </button>)}</div>
      </dialog></>:<details className="dawn-road">
      <summary>지역 카드 보상 · {Math.floor(rewardProgress/100)}/{stage.reward_count}종</summary>
      {nextReward&&<p className="dawn-next-reward">다음 보상 {rewardCardName(nextReward)} · {xp.format(nextReward.stage_xp-rewardProgress)} XP 남음</p>}
      <div className="dawn-cards" aria-label={stage.name+' 보상 카드'}>{stage.rewards.map(reward=><button type="button" key={reward.id}
        data-owned={rewardProgress>=reward.stage_xp||undefined} onClick={()=>inspect(catalog[reward.id])}>
        {rewardCardName(reward)} · {reward.stage_xp} XP
      </button>)}</div>
    </details>}
    <div className="dawn-controls">
      {integratedUi&&<button type="button" onClick={()=>cardsDialog.current?.showModal()}>지역 보상 카드</button>}
      <label>전투 속도 <select value={journey.speed} disabled={busy} onChange={e=>send({type:'speed',speed:e.target.value as DawnSpeed})}><option value="fast">빠름</option><option value="normal">보통</option><option value="slow">느림</option></select></label>
      {!integratedUi&&<><label>직업 <select aria-label={`${modes[mode]} 덱 직업`} value={draft.heroClass} disabled={locked} onChange={e=>saveDeck(basicDeck(catalog,e.target.value as HeroClass))}>{(catalog.pirate_trial_boarding_crew?PLAYABLE_HERO_CLASSES:HERO_CLASSES).map(hero=><option key={hero} value={hero}>{className[hero]}</option>)}</select></label>
      <button type="button" disabled={locked} onClick={()=>setEditing(!editing)}>{editing?'덱 편집 닫기':`${modes[mode]} 덱 편집`}</button></>}
      <button type="button" aria-expanded={questOpen} onClick={()=>setQuestOpen(!questOpen)}>여정 퀘스트</button>
      {!locked&&stage.id<=current.id&&(visiting||progress.complete||mode==='arena'&&progress.rankLocked||mode==='adventure'&&journey.regularWins===36)&&
        <button type="button" disabled={busy||!integratedUi&&!legalDraft} onClick={event=>open(mode==='arena'?'arenaPractice':'adventurePractice',event.currentTarget)}>{modes[mode]} 연습 시작</button>}
      {locked?<button type="button" disabled={busy} onClick={()=>{setExistingJourney?.(true);send({type:'resume'});}}>{modes[journey.pending!.mode]} 이어하기</button>:!visiting&&<>
        {mode==='adventure'&&journey.regularWins<36&&<button type="button" disabled={busy||!integratedUi&&!legalDraft} onClick={event=>open('adventure',event.currentTarget)}>{integratedUi?'덱 선택':'모험 전투 시작'}</button>}
        {mode==='arena'&&!progress.rankLocked&&<button type="button" disabled={busy||!integratedUi&&!legalDraft} onClick={event=>open('arena',event.currentTarget)}>{integratedUi?'덱 선택':'투기장 경기 시작'}</button>}
        {mode==='adventure'&&progress.bossReady&&<button type="button" disabled={busy||!integratedUi&&!legalDraft} onClick={event=>open('boss',event.currentTarget)}>{integratedUi?'보스 덱 선택':'보스 도전'}</button>}
        {progress.complete&&<strong>{dawnFinalTitle}</strong>}
      </>}
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    {!legalDraft&&<p role="status">{modes[mode]} 덱을 보유 카드 30장으로 맞춰 주세요.</p>}
    {editing&&editor(draft,saveDeck,owned)}
    {questOpen&&<section className="dawn-quests" aria-label="여정 퀘스트 목록">{quests.length?quests.map(quest=><p key={quest.id}>{quest.title} · {quest.progress}/{quest.target} · {quest.xp} XP</p>):<p>현재 활성 퀘스트가 없습니다.</p>}</section>}
    </div>
    {deckPicker}
    {cardPopup}
    {rewards.length>0&&<dialog className="dawn-popup" ref={rewardDialog} aria-label="모험 카드 획득" onClose={()=>setRewards([])}><h3>새 카드 획득</h3><button type="button" autoFocus onClick={()=>rewardDialog.current?.close()}>확인</button>
      <div className="dawn-reveal">{rewards.map(id=><BattleCard key={id} card={catalog[id]} enabled={false}/>)}</div></dialog>}
  </section>;
}
