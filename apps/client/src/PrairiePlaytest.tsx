import {canResumeCardVersion,savedBattleCatalog} from './saved-battle-catalog.ts';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {Battle} from './Battle.tsx';
import {ChapterOneOpening,ChapterFirstVictory,PrairieArrival} from './ChapterOneScenes.tsx';
import {prairieBattleTrack,useChapterScore} from './chapter-music.ts';
import {PrairieStageMap} from './PrairieStageMap.tsx';
import {basicDeck} from '../../../packages/basic-decks.ts';
import type {Action,Catalog,Deck} from '../../../packages/engine/src/index.ts';
import {PRAIRIE_LEGACY_XP_MULTIPLIER,prairieAiLevel,prairieHasProjection,prairieRival,prairieOwned,prairieStage,prairieTicket,prairieVersion,settlePrairie,setupPrairie,validatePrairieDeck} from '../../../packages/campaign/prairie.ts';
import type {PrairieProgress,PrairieTicket} from '../../../packages/campaign/prairie.ts';
import type {AnimationSpeed,RoomView} from '../../../packages/protocol.ts';
import {LocalDuel} from './local-duel.ts';
import {currentSoloNamespace,readSlotReset,slotPrefix} from './solo-slots.ts';
import type {SoloSlot} from './solo-slots.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';

type Save={schema:3;version:string;revision:number;progress:PrairieProgress;firstWin?:number;pending?:{ticket:PrairieTicket;checkpoint:LocalDuelCheckpoint}};
type LegacySave=Omit<Save,'schema'>&{schema:1|2};
type Picker=(deck:Deck,update:(deck:Deck)=>void,owned:string[],start:(deck:Deck)=>void,validate:(deck:Deck)=>void)=>ReactNode;
type Props={slot:SoloSlot;catalog:Catalog;hash:string;animated:boolean;animationSpeed:AnimationSpeed;selected:number;setSelected:(stage:number)=>void;
  onBack?:()=>void;onChapterSelect?:(button:HTMLButtonElement)=>void;onBattle:(active:boolean)=>void;fullscreenMenu:(menu:HTMLDivElement|null)=>void;picker?:Picker;projectionUnlocked?:boolean};
function storageKey(slot:SoloSlot){
  const namespace=currentSoloNamespace();
  if(namespace==='ui-preview'||namespace==='t052-validation')
    return slotPrefix(slot,namespace,readSlotReset(slot,namespace).generation)+'card-duel-prairie-v1';
  return `wayrune-${namespace}-prairie-v1:${slot}`;
}
export function hasPendingPrairie(slot:SoloSlot){
  try{return !!readSave(storageKey(slot))?.pending;}catch{return false;}
}
export function hasPrairieProjection(slot:SoloSlot){
  try{const progress=readSave(storageKey(slot))?.progress;return !!progress&&prairieHasProjection(progress);}catch{return false;}
}
function readArrivals(key:string):number[]{
  try{
    const value:unknown=JSON.parse(localStorage.getItem(key+':arrivals')??'[]');
    return Array.isArray(value)?value.filter((stage):stage is number=>Number.isInteger(stage)&&stage>=1&&stage<=15):[];
  }catch{return [];}
}
const errorText=(error:unknown)=>error instanceof Error?error.message:String(error);
function readSave(key:string,migrate=false):Save|null{
  const raw=localStorage.getItem(key);
  if(!raw)return null;
  const save=JSON.parse(raw) as Save|LegacySave;
  const p=save?.progress;
  const multiplier=save?.schema===1?PRAIRIE_LEGACY_XP_MULTIPLIER:1;
  if(save?.schema!==1&&save?.schema!==2&&save?.schema!==3||save.version!==prairieVersion||!Number.isSafeInteger(save.revision)||save.revision<0||
    !p||!Number.isSafeInteger(p.cleared)||p.cleared<0||p.cleared>15||p.stage!==Math.min(15,p.cleared+1)||
    p.legacyProjection!==undefined&&p.legacyProjection!==true||
    !Number.isSafeInteger(p.xp)||p.xp<0||p.xp>prairieStage(p.stage).xp/multiplier||
    save.firstWin!==undefined&&(!Number.isInteger(save.firstWin)||save.firstWin<1||save.firstWin>p.cleared)||
    !Number.isSafeInteger(p.attempt)||p.attempt<0||!Number.isSafeInteger(p.seed)||p.seed<0||p.seed>0xffffffff||
    save.pending&&(save.pending.ticket.attempt!==p.attempt||save.pending.ticket.stage!==p.stage||
      save.pending.checkpoint.summary.code!==save.pending.ticket.id||save.pending.checkpoint.state.phase==='finished'))
    throw Error('초원길 저장을 읽을 수 없습니다. 기존 기록을 보존했습니다.');
  if(save.schema===3)return save;
  const converted:Save={...save,schema:3,progress:{...p,xp:p.xp*multiplier,legacyProjection:true}};
  if(migrate)localStorage.setItem(key,JSON.stringify(converted));
  return converted;
}

export function PrairiePlaytest({slot,catalog,hash,animated,animationSpeed,selected,setSelected,onBack,onChapterSelect,onBattle,fullscreenMenu,picker,projectionUnlocked}:Props){
  const key=storageKey(slot);
  const pastureOpeningKey=key+':pasture-opening-v2';
  const [save,setSave]=useState<Save|null>(null),current=useRef<Save|null>(null);
  const [loaded,setLoaded]=useState(false),[arrived,setArrived]=useState<number[]>();
  const [showOpening,setShowOpening]=useState(false),[presentationBusy,setPresentationBusy]=useState(false);
  const [loadFailed,setLoadFailed]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [room,setRoom]=useState<RoomView>(),[active,setActive]=useState<{name:string;portraitId?:string;catalog:Catalog;ticket:PrairieTicket}>();
  const [draft,setDraft]=useState<Deck>();
  const [saveRetryable,setSaveRetryable]=useState(false);
  const retrySave=useRef<()=>Promise<void>>(undefined);
  useChapterScore(room&&active?prairieBattleTrack(active.ticket.stage):save?.firstWin===12?'stage-12':undefined,2);
  const dialog=useRef<HTMLDialogElement>(null),duel=useRef<LocalDuel|null>(null),inFlight=useRef(false);
  const pickerOpener=useRef<HTMLButtonElement>(null);
  const actionEpoch=useRef(0);
  const planned=useRef<{revision:number;actions:Action[];readyAt:number}>(undefined);
  const mounted=useRef(false),battleCallback=useRef(onBattle);
  battleCallback.current=onBattle;
  useEffect(()=>{
    mounted.current=true;
    let canceled=false;
    const restore=()=>{
      if(canceled)return;
      if(storageKey(slot)!==key)throw Error('저장 슬롯이 닫혔습니다.');
      const restored=readSave(key,true);
      current.current=restored;setSave(restored);
      if(restored&&selected===1)setSelected(restored.progress.stage);
      setShowOpening(!restored&&localStorage.getItem(key+':chapter-one-opening')!=='seen');
    };
    void (async()=>{
      try{if(navigator.locks)await navigator.locks.request(key,restore);else restore();}
      catch(e){if(!canceled){setLoadFailed(true);setError(errorText(e));}}
      finally{if(!canceled)setLoaded(true);}
    })();
    const visits=readArrivals(key);
    // v0.397.0 could record the pasture as seen without showing its opening.
    try{setArrived(localStorage.getItem(pastureOpeningKey)==='seen'?visits:visits.filter(stage=>stage!==2));}
    catch{setArrived(visits.filter(stage=>stage!==2));}
    return ()=>{canceled=true;mounted.current=false;duel.current=null;battleCallback.current(false);};
  },[key,pastureOpeningKey]);
  useEffect(()=>{if(draft&&!dialog.current?.open)dialog.current?.showModal();},[draft]);
  async function persist(expected:Save|null,next:Save){
    const write=()=>{
      if(storageKey(slot)!==key)throw Error('저장 슬롯이 닫혔습니다.');
      const stored=readSave(key);
      if(JSON.stringify(stored)!==JSON.stringify(expected))throw Error('다른 창에서 진행이 바뀌었습니다. 새로고침해 최신 기록을 불러오세요.');
      localStorage.setItem(key,JSON.stringify(next));
    };
    if(navigator.locks)await navigator.locks.request(key,write);else write();
    current.current=next;
    if(mounted.current)setSave(next);
  }
  async function run(job:()=>void|Promise<void>){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{await job();}catch(e){if(mounted.current)setError(errorText(e));}
    finally{inFlight.current=false;if(mounted.current)setBusy(false);}
  }
  const savedProgress=save?.progress??{stage:1,xp:0,cleared:0,attempt:0,seed:0};
  const progress=projectionUnlocked&&!prairieHasProjection(savedProgress)?{...savedProgress,legacyProjection:true as const}:savedProgress;
  const stage=prairieStage(selected);
  const canStart=!loadFailed&&!save?.pending&&progress.cleared<15&&selected===progress.stage;
  const bossReady=canStart&&progress.xp>=stage.xp;
  const finishArrival=useCallback(()=>{
    setArrived(visits=>visits?.includes(selected)?visits:[...(visits??[]),selected]);
    try{
      const visits=readArrivals(key);
      if(!visits.includes(selected))localStorage.setItem(key+':arrivals',JSON.stringify([...visits,selected]));
      if(selected===2)localStorage.setItem(pastureOpeningKey,'seen');
    }catch{}
  },[key,pastureOpeningKey,selected]);
  const [prospectSeed]=useState(()=>crypto.getRandomValues(new Uint32Array(1))[0]);

  function show(next:LocalDuel,setup:ReturnType<typeof setupPrairie>,ticket:PrairieTicket){
    duel.current=next;
    planned.current=undefined;actionEpoch.current=performance.now();
    if(!mounted.current)return;
    setActive({catalog:setup.catalog,name:setup.name,portraitId:setup.portraitId,ticket});
    setRoom(next.view());battleCallback.current(true);
  }
  function open(){
    const saved=(()=>{try{return JSON.parse(localStorage.getItem(key+':deck')??'null') as Deck|null;}catch{return null;}})();
    const permitted=new Set(prairieOwned(progress,catalog));
    const available=Object.fromEntries(Object.entries(catalog).filter(([id])=>permitted.has(id)));
    if(saved)try{validatePrairieDeck(catalog,saved,progress);setDraft(saved);return;}catch{}
    setDraft(basicDeck(available,'warrior'));
  }
  function start(deck:Deck){
    void run(async()=>{
      const previous=current.current;
      if(!canStart||previous?.pending)throw Error('현재 스테이지를 선택해 주세요.');
      const origin=previous?progress:{...progress,seed:prospectSeed};
      const ticket=prairieTicket(origin),setup=setupPrairie(catalog,origin,deck,ticket);
      const next=new LocalDuel({catalog:setup.catalog,catalogHash:hash,code:ticket.id,seed:ticket.seed,
        difficulty:prairieAiLevel(ticket.stage),deck,heroClass:setup.opponent.heroClass,
        practiceOpponentDeck:setup.opponent,campaignSeats:setup.seats,animationSpeed});
      const checkpoint=next.checkpoint();
      if(!checkpoint)throw Error('초원길 전투를 저장할 수 없습니다.');
      await persist(previous,{schema:3,version:prairieVersion,revision:(previous?.revision??0)+1,
        progress:{...origin,attempt:ticket.attempt},pending:{ticket,checkpoint}});
      try{localStorage.setItem(key+':deck',JSON.stringify(deck));}catch{}
      dialog.current?.close();setDraft(undefined);show(next,setup,ticket);
    });
  }
  function resume(){
    void run(()=>{
      const previous=current.current,pending=previous?.pending;
      if(!previous||!pending)throw Error('이어서 할 초원길 전투가 없습니다.');
      const {ticket,checkpoint}=pending;
      if(!canResumeCardVersion(checkpoint.catalogHash,hash))throw Error('이 경기의 카드 버전을 복원할 수 없습니다.');
      const setup=setupPrairie(savedBattleCatalog(catalog,checkpoint.catalogHash),previous.progress,checkpoint.input.deck,ticket);
      if(JSON.stringify(checkpoint.input.practiceOpponentDeck)!==JSON.stringify(setup.opponent))
        throw Error('저장된 상대 덱과 현재 초원길 명세가 다릅니다.');
      show(LocalDuel.restore(checkpoint,setup.catalog,checkpoint.catalogHash),setup,ticket);
    });
  }
  function act(action?:Action,botActions?:Action[]){
    if(retrySave.current&&action?.type!=='concede')return;
    void run(async()=>{
      const previous=current.current,pending=previous?.pending;
      if(!previous||!pending||!active||!duel.current)return;
      const deadline=duel.current.turnDeadline();
      const savedAt=deadline===undefined?undefined:deadline-(pending.checkpoint.remainingMs??0);
      const next=LocalDuel.restore(pending.checkpoint,active.catalog,pending.checkpoint.catalogHash,undefined,savedAt);
      if(!next.expireTurn()){
        if(action)next.act(pending.checkpoint.state.revision,action);
        else if(!next.botStep(botActions))return;
      }
      const checkpoint=next.checkpoint()!;
      const finished=checkpoint.state.phase==='finished';
      const p=finished?settlePrairie(previous.progress,pending.ticket,checkpoint.state.winner):previous.progress;
      const firstWin=finished&&p.cleared>previous.progress.cleared?pending.ticket.stage:previous.firstWin;
      const commit=async()=>{
        await persist(previous,{...previous,revision:previous.revision+1,progress:p,firstWin,
          pending:finished?undefined:{ticket:pending.ticket,checkpoint}});
        retrySave.current=undefined;setSaveRetryable(false);
        duel.current=next;
        planned.current=undefined;actionEpoch.current=performance.now();
        if(mounted.current)setRoom(next.view());
      };
      retrySave.current=commit;
      try{await commit();}catch(error){setSaveRetryable(true);throw error;}
    });
  }
  useEffect(()=>{
    const match=duel.current;
    if(!room?.state||!active||busy||error||!match)return;
    const revision=room.state.revision;
    if(match.botReady()&&planned.current?.revision!==revision){
      const {actions,duration}=match.planTimedBotActions(animationSpeed);
      planned.current={revision,actions,readyAt:actionEpoch.current+duration};
    }
    // Planning can overlap playback. Applying independent actions waits for both.
    if(presentationBusy)return;
    const deadline=match.turnDeadline();
    const timeout=deadline===undefined?Infinity:Math.max(1,deadline-Date.now()+1);
    const plan=planned.current;
    const wait=plan?Math.max(0,plan.readyAt-performance.now()):Infinity;
    const delay=Math.min(timeout,wait);
    if(!Number.isFinite(delay))return;
    const timer=window.setTimeout(()=>act(undefined,plan?.actions),delay);
    return ()=>window.clearTimeout(timer);
  },[room,active,busy,error,presentationBusy,animationSpeed]);

  function leaveBattle(){
    duel.current=null;setRoom(undefined);setActive(undefined);setSelected(current.current?.progress.stage??1);
    battleCallback.current(false);
  }
  function retryBattleSave(leaveAfter=false){
    const commit=retrySave.current;
    if(!commit){if(leaveAfter&&!inFlight.current)leaveBattle();return;}
    void run(async()=>{await commit();if(leaveAfter)leaveBattle();});
  }
  function finishOpening(){
    try{localStorage.setItem(key+':chapter-one-opening','seen');}catch{}
    setSelected(current.current?.progress.stage??1);
    setShowOpening(false);
  }
  function clearFirstWin(){
    void run(async()=>{
      const previous=current.current;
      if(previous?.firstWin){
        await persist(previous,{...previous,revision:previous.revision+1,firstWin:undefined});
        setSelected(previous.progress.stage);
      }
    });
  }
  if(room&&active)return <>
    {error&&<p role="alert" className="error game-error-toast">{error}</p>}
    {error&&!saveRetryable&&duel.current?.botReady()&&<button type="button" onClick={()=>act()}>상대 턴 다시 시도</button>}
    <Battle key={room.code} room={room} battleCatalog={active.catalog} prairieStageId={active.ticket.stage} opponentName={active.name} opponentPortraitId={active.portraitId} connected busy={busy}
      chapterOpponentId={active.ticket.kind==='regular'?active.ticket.opponentId:undefined} onPresentationBusy={setPresentationBusy}
      compactUi fullscreenMenu={fullscreenMenu} autoSaved={!saveRetryable} savePending={busy} saveRetryable={saveRetryable}
      resultReturnLabel="초원길로 돌아가기" send={act} leave={()=>retryBattleSave(true)} onPause={()=>retryBattleSave(true)} onRetrySave={()=>retryBattleSave()}/>
  </>;
  if(!loaded)return null;
  if(showOpening)return <ChapterOneOpening animated={animated} onDone={finishOpening}/>;
  if(save?.firstWin)return <>
    <ChapterFirstVictory stage={save.firstWin} animated={animated} rewardIds={prairieStage(save.firstWin).rewards} catalog={catalog} onDone={clearFirstWin}/>
    {error&&<p role="alert" className="error">{error}</p>}
  </>;
  if(canStart&&arrived&&!arrived.includes(selected))
    return <PrairieArrival key={selected} stage={selected} animated={animated} onDone={finishArrival}/>;
  const upcoming=selected===progress.stage&&progress.cleared<15?(save?.pending?.ticket??prairieTicket({...progress,seed:save?progress.seed:prospectSeed})):undefined;
  const rival=upcoming?prairieRival(upcoming):undefined;
  return <>
    <PrairieStageMap animated={animated} selected={selected} setSelected={setSelected} onBack={onBack} onChapterSelect={onChapterSelect}
      playtest={{xp:progress.cleared>=selected?stage.xp:progress.stage===selected?progress.xp:0,
        target:stage.xp,rewardIds:stage.rewards,cleared:progress.cleared>=selected,boss:stage.boss.name,
        current:progress.stage,bossReady,canStart,locked:progress.stage<selected,
        rival,onPick:opener=>{pickerOpener.current=opener;void run(open);},busy,pending:!!save?.pending,onResume:resume}}/>
    {error&&!draft&&<p role="alert" className="error">{error}</p>}
    <dialog ref={dialog} className="wayrune-campaign-picker" aria-label="초원길 덱 선택" onClose={event=>{
      // React propagates close events from dialogs nested inside the deck editor.
      if(event.target!==event.currentTarget||event.currentTarget.open)return;
      setDraft(undefined);
      pickerOpener.current?.focus({preventScroll:true});
    }}>
      <form method="dialog"><button className="secondary" autoFocus>뒤로</button></form>
      {error&&draft&&<p role="alert" className="error">{error}</p>}
      {draft&&(picker?picker(draft,setDraft,prairieOwned(progress,catalog),start,d=>validatePrairieDeck(catalog,d,progress)):
        <button type="button" disabled={busy} onClick={()=>start(draft)}>기본 덱으로 시작</button>)}
    </dialog>
  </>;
}
