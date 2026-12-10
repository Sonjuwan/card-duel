import {useEffect,useMemo,useRef,useState} from 'react';
import type {Action,Catalog,Deck,HeroClass} from '../../../packages/engine/src/index.ts';
import type {AnimationSpeed} from '../../../packages/protocol.ts';
import {completePracticeDeck,createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import {
  beginRegionalSearch,collectionRegions,candidateCards,candidateOwnedDeck,newRegionalProgress,regionalDistribution,settleRegionalBattle,
} from '../../../packages/campaign/regional-adventure.ts';
import type {RegionalProgress,RegionalTicket} from '../../../packages/campaign/regional-adventure.ts';
import {deckIdentity,readDecks} from './named-decks.ts';
import {className} from './data.ts';
import {Battle} from './Battle.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {LocalHeroArt} from './local-art.tsx';
import {prairieBattleTrack,preloadChapterScore,useChapterScore} from './chapter-music.ts';
import {LocalDuel} from './local-duel.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';
import {soloSlotStorage} from './solo-slots.ts';
import type {SoloSlot} from './solo-slots.ts';
import pack from '../../../data/cards/v0.38.0.json' with {type:'json'};
import previousPack from '../../../data/cards/v0.36.0.json' with {type:'json'};
import art from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};
import {BEFORE_JOURNEY_REGIONAL_HASH,previousFlameTotem} from './saved-battle-catalog.ts';
import {regionalLandscape} from './regional-art.ts';
import './regional-adventure.css';

declare const __REGIONAL_CATALOG_HASH__:string;
const catalogHash=typeof __REGIONAL_CATALOG_HASH__==='string'?__REGIONAL_CATALOG_HASH__:'';
const regionalCatalog:Catalog=catalogHash?{...createCatalog(pack),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c]))}:{};
let previousCatalog:Catalog|undefined;
function regionalBattleCatalog(hash:string):Catalog{
  if(hash!==BEFORE_JOURNEY_REGIONAL_HASH)return regionalCatalog;
  previousCatalog??={...createCatalog(previousPack),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c])),__flame_totem:previousFlameTotem};
  return previousCatalog;
}
const restoreRegional=(checkpoint:LocalDuelCheckpoint)=>LocalDuel.restore(checkpoint,regionalBattleCatalog(checkpoint.catalogHash),checkpoint.catalogHash);
const profileKey='card-duel-regional-adventure-candidate-v1';
const rarities={common:'일반',rare:'희귀',epic:'영웅',legendary:'전설'};
const heroes=['warrior','shaman','rogue','paladin','hunter','druid','warlock','mage','priest'] as const;

type Receipt=Pick<RegionalTicket,'id'|'regionId'|'opponentName'|'opponentDeck'|'rarity'|'rewardCardId'>&{commonCard?:string;classCards:string[];xp:number;before?:number;after?:number};
type Save={schema:1;progress:RegionalProgress;checkpoint?:LocalDuelCheckpoint;receipt?:Receipt;introPending?:true};
type Room=ReturnType<LocalDuel['view']>;
const random32=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const regionCount=(regionId:string,owned:readonly string[])=>Object.values(collectionRegions.find(item=>item.id===regionId)!.slots).flat().filter(id=>owned.includes(id)).length;
function randomBelow(upper:number){
  const limit=0x100000000-0x100000000%upper;
  let value=random32();
  while(value>=limit)value=random32();
  return value%upper;
}

type Props={
  slot:SoloSlot;onBattle:(playing:boolean)=>void;onTutorial?:()=>void;onLegacy:(mode:'dawn'|'dawnArena'|'slots')=>void;
  fullscreenMenu?:React.ComponentProps<typeof Battle>['fullscreenMenu'];animationSpeed:AnimationSpeed;
};
export function RegionalAdventure({slot,onBattle,onTutorial,onLegacy,fullscreenMenu,animationSpeed}:Props){
  const storage=useMemo(()=>soloSlotStorage(slot),[slot]);
  const [raw,setRaw]=useState(()=>storage.getItem(profileKey));
  const currentRaw=useRef(raw);
  const [screen,setScreen]=useState<'sets'|'regions'|'explore'|'collection'>('sets');
  const [regionId,setRegionId]=useState(collectionRegions[0].id);
  const deckPicker=useRef<HTMLDialogElement>(null);
  const [selection,setSelection]=useState('mage');
  const [room,setRoom]=useState<Room>();
  const [now,setNow]=useState(Date.now);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [presentationBusy,setPresentationBusy]=useState(false);
  const planned=useRef<{revision:number;actions:Action[];readyAt:number}|null>(null);
  const actionEpoch=useRef(performance.now());
  const duel=useRef<LocalDuel|null>(null);
  const writing=useRef(false);
  const region=collectionRegions.find(item=>item.id===regionId)!;
  const active=Boolean(room);
  useEffect(()=>{onBattle(active);return()=>onBattle(false);},[active,onBattle]);
  useEffect(()=>{
    if(screen!=='explore'||active)return;
    setNow(Date.now());
    const tick=window.setInterval(()=>setNow(Date.now()),1000);
    return()=>window.clearInterval(tick);
  },[active,screen]);

  const readSave=(value:string|null):Save=>{
    if(value===null)return {schema:1,progress:newRegionalProgress()};
    const save=JSON.parse(value) as Save;
    if(save.schema!==1||!Array.isArray(save.progress?.collected)||!Array.isArray(save.progress.classCards)||
      save.checkpoint&&(save.checkpoint.input.code!==(save.progress.active?.id??save.receipt?.id)||
        ![catalogHash,BEFORE_JOURNEY_REGIONAL_HASH].includes(save.checkpoint.catalogHash)))
      throw Error('지역 저장을 읽을 수 없습니다.');
    return save;
  };
  let save:Save|undefined;
  try{save=readSave(raw);}catch{/* Keep the bytes for recovery. */}
  const progress=save?.progress;
  const ticket=progress?.active;
  const savedEncounter=ticket??save?.receipt;
  const scene=art.regions.find(item=>item.regionId===regionId);
  const trackStage=art.regions.find(item=>item.regionId===(savedEncounter?.regionId??(screen==='explore'?regionId:undefined)))?.musicCandidate.sourceStage;
  const track=trackStage===undefined?undefined:prairieBattleTrack(trackStage);
  useChapterScore(active?track:undefined,2);
  useEffect(()=>{if(track&&!active)preloadChapterScore(track);},[track,active]);

  function commit(next:Save,match:LocalDuel|null){
    const value=JSON.stringify(next);
    storage.setItem(profileKey,value);
    currentRaw.current=value;
    duel.current=match;planned.current=null;actionEpoch.current=performance.now();
    setRaw(value);setRoom(match?.view());setNow(Date.now());setError('');
  }

  async function change(action:(persisted:Save)=>void){
    if(writing.current)return;
    writing.current=true;setBusy(true);
    try{
      await navigator.locks.request(profileKey+':'+slot,()=>{
        const stored=storage.getItem(profileKey);
        if(stored!==currentRaw.current)throw Error('다른 창의 모험 진행을 불러왔습니다. 다시 선택해 주세요.');
        action(readSave(stored));
      });
    }catch(problem){
      const stored=storage.getItem(profileKey);
      currentRaw.current=stored;
      setRaw(stored);
      // Roll back in-memory actions if the checkpoint could not be written.
      try{
        const checkpoint=readSave(stored).checkpoint;
        duel.current=active&&checkpoint?restoreRegional(checkpoint):null;
      }catch{duel.current=null;}
      setRoom(duel.current?.view());
      setError(problem instanceof Error?problem.message:String(problem));
    }finally{
      writing.current=false;setBusy(false);
    }
  }

  function saveMatch(current:Save,match:LocalDuel){
    const checkpoint=match.checkpoint();
    if(!checkpoint)throw Error('지역 전투를 저장할 수 없습니다.');
    const opened=current.progress.active;
    if(opened&&checkpoint.state.phase==='finished'){
      const {progress,commonCard,classCards,xp}=settleRegionalBattle(current.progress,opened.id,checkpoint.state,regionalCatalog);
      const {id,regionId,opponentName,opponentDeck,rarity,rewardCardId}=opened;
      const before=regionCount(regionId,current.progress.collected),after=regionCount(regionId,progress.collected);
      commit({schema:1,progress,checkpoint,receipt:{id,regionId,opponentName,opponentDeck,rarity,rewardCardId,commonCard,classCards,xp,before,after}},match);
    }else commit({...current,checkpoint},match);
  }

  useEffect(()=>{
    const match=duel.current;
    if(error||!room?.state||!match?.botReady())return;
    const revision=room.state.revision;
    if(planned.current?.revision!==revision){
      const {actions,duration}=match.planTimedBotActions(animationSpeed);
      planned.current={revision,actions,readyAt:actionEpoch.current+duration};
    }
    if(presentationBusy)return;
    const plan=planned.current;
    const timer=window.setTimeout(()=>void change(current=>{
      if(duel.current===match&&match.botStep(plan.actions))saveMatch(current,match);
    }),Math.max(0,plan.readyAt-performance.now()));
    return()=>window.clearTimeout(timer);
  },[room,error,presentationBusy,animationSpeed]);

  function openMatch(fixed:RegionalTicket){
    return new LocalDuel({
      catalog:regionalCatalog,catalogHash,code:fixed.id,seed:fixed.seed,deck:fixed.playerDeck,
      heroClass:fixed.opponentDeck.heroClass,difficulty:15,practiceOpponentDeck:fixed.opponentDeck,
      campaignSeats:[{},{featuredOpeningCard:fixed.featuredCardId}],animationSpeed,
    });
  }

  function chooseDeck(){
    void change(current=>{
      if(current.progress.active||current.checkpoint)throw Error('진행 중인 조우를 먼저 이어가 주세요.');
      const selected=selection.startsWith('saved:')?readDecks(storage).find(entry=>'saved:'+deckIdentity(entry)===selection)?.deck:undefined;
      if(selection.startsWith('saved:')&&!selected)throw Error('저장 덱을 다시 선택해 주세요.');
      const available=Object.fromEntries(candidateCards(regionalCatalog).filter(c=>c.rarity==='basic').map(c=>[c.id,c]));
      const deck=selected??completePracticeDeck(available,{heroClass:selection as HeroClass,cards:[]});
      candidateOwnedDeck(regionalCatalog,current.progress,deck);
      const next=beginRegionalSearch(current.progress,region.id,deck,regionalCatalog,{
        id:crypto.randomUUID(),now:Date.now(),seed:random32(),draw:randomBelow,
      });
      if(!next.active)throw Error('조우를 시작할 수 없습니다.');
      saveMatch({schema:1,progress:next,introPending:true},openMatch(next.active));
      deckPicker.current?.close();
    });
  }

  const start=()=>void change(current=>{
    const fixed=current.progress.active;
    if(current.checkpoint){
      setRegionId((fixed??current.receipt)!.regionId);
      commit(current,restoreRegional(current.checkpoint));
      return;
    }
    if(!fixed)throw Error('저장된 조우를 찾을 수 없습니다.');
    saveMatch({...current,introPending:true},openMatch(fixed));setRegionId(fixed.regionId);
  });

  const acknowledgeIntro=()=>void change(current=>{
    if(!current.introPending||!duel.current||current.checkpoint?.state.phase!=='mulligan')return;
    const {introPending:_,...next}=current;
    commit(next,duel.current);
  });

  const act=(action:Action)=>void change(current=>{
    const match=duel.current;
    if(!match||!room?.state)return;
    match.act(room.state.revision,action);
    saveMatch(current,match);
  });

  const finish=()=>void change(current=>{
    const match=duel.current;
    if(!match)return;
    const {state,code}=match.forfeit();
    if(!state)return;
    const settled=settleRegionalBattle(current.progress,code,state,regionalCatalog);
    setPresentationBusy(false);commit({schema:1,progress:settled.progress},null);
  });

  const menu=(heading:string,children:React.ReactNode,page:string=screen)=> <section className="regional-adventure" data-page={page} aria-label={heading}
    style={page==='explore'?{'--regional-landscape':`url("${regionalLandscape(regionId)}")`} as React.CSSProperties:undefined}>
    <h2>{heading}</h2>{error&&<p role="alert">{error}</p>}{children}
  </section>;
  if(!save||!progress)return menu('지역 모험',<p role="alert">저장된 새 모험을 복원할 수 없습니다. 저장 내용은 보존했습니다.</p>);
  if(room){
    const settlement=save.receipt;
    const battleCatalog=regionalBattleCatalog(save.checkpoint?.catalogHash??catalogHash);
    const reward=settlement?.commonCard?battleCatalog[settlement.commonCard]:undefined;
    const battleRegion=savedEncounter?.regionId;
    const image=battleRegion?regionalLandscape(battleRegion):undefined;
    const after=settlement?.after??(battleRegion?regionCount(battleRegion,progress.collected):0);
    return <>
      {error&&<p role="alert">{error}</p>}
      <Battle room={room} battleCatalog={battleCatalog} opponentName={savedEncounter?.opponentName} regionalScenery={battleRegion&&image?{id:battleRegion,image}:undefined}
        compactUi connected busy={busy} send={act} leave={finish}
        preMulligan={save.introPending&&ticket&&<section className="regional-battle-intro" role="dialog" aria-modal="true" aria-label="이번 조우" onClick={acknowledgeIntro}>
          <div className="regional-intro-opponent">
            <div className="regional-opponent-portrait"><LocalHeroArt heroClass={ticket.opponentDeck.heroClass}/></div>
            <h3>{ticket.opponentName}</h3><p>{className[ticket.opponentDeck.heroClass]}</p>
          </div>
          <section aria-label="승리로 얻는 카드"><span>승리 보상 · {rarities[ticket.rarity]}</span><BattleCard displayOnly card={battleCatalog[ticket.rewardCardId]}/></section>
          <button type="button" autoFocus disabled={busy}>첫 손패 고르기</button>
        </section>}
        autoSaved onPause={()=>{duel.current=null;setRoom(undefined);setPresentationBusy(false);}} onPresentationBusy={setPresentationBusy} fullscreenMenu={fullscreenMenu} resultReturnLabel="지역 복귀"
        resultDetails={settlement&&<div className="regional-awards">
          {reward&&<section aria-label="조우 보상"><BattleCard card={reward}/>
            <p className="regional-result-count">지역 수집 {settlement.before??Math.max(0,after-1)}/15 → <strong>{after}/15</strong></p>
          </section>}
          {settlement.xp>0&&<p>직업 XP +{settlement.xp}</p>}
          {settlement.classCards.map(id=><p key={id}>직업 카드 획득 · {regionalCatalog[id].name}</p>)}
        </div>}/>
    </>;
  }
  if(screen==='sets')return menu('모험 · 세트 선택',<>
    <button type="button" className="regional-set-choice" onClick={()=>setScreen('regions')}>
      <span>기본판</span><small>오리지널 수집 {progress.collected.length+progress.classCards.length}/270</small>
    </button>
    {savedEncounter&&<button type="button" onClick={()=>{setRegionId(savedEncounter.regionId);setScreen('explore');}}>지역 조우 이어하기</button>}
    <details><summary>이전 저장 이어하기</summary>
      <button type="button" onClick={()=>onLegacy('dawn')}>이전 지역 경기</button>
      <button type="button" onClick={()=>onLegacy('dawnArena')}>이전 투기장 경기</button>
      <button type="button" onClick={()=>onLegacy('slots')}>기존 저장 슬롯</button>
    </details>
    {onTutorial&&<button type="button" className="secondary" onClick={onTutorial}>튜토리얼</button>}
  </>);
  const earnedHere=regionCount(regionId,progress.collected);
  if(screen==='regions')return menu('기본판 · 9지역',<>
    <button type="button" className="secondary" onClick={()=>setScreen('sets')}>세트 선택</button>
    <div className="regional-grid">{collectionRegions.map(item=><button key={item.id} type="button" onClick={()=>{setError('');setRegionId(item.id);setScreen('explore');}}>
      <img src={regionalLandscape(item.id)} alt=""/>
      <span><strong>{item.name}</strong><small>{regionCount(item.id,progress.collected)}/15</small></span>
    </button>)}</div>
    <button type="button" className="secondary" onClick={()=>setScreen('collection')}>새 모험 도감</button>
  </>);
  if(screen==='collection')return menu('새 모험 도감',<>
    <button type="button" onClick={()=>setScreen('regions')}>지역 선택</button>
    <div className="regional-collection">
      {candidateCards(regionalCatalog).filter(card=>card.rarity==='basic'||progress.collected.includes(card.id)||progress.classCards.includes(card.id))
        .map(card=><BattleCard key={card.id} card={card}/>)}
    </div>
  </>);
  const rates=regionalDistribution(progress,region.id);
  const remaining=Math.max(0,Math.ceil((progress.nextSearchAt-now)/1000));
  const savedDecks=readDecks(storage);
  const selectedHero=selection.startsWith('saved:')?savedDecks.find(entry=>'saved:'+deckIdentity(entry)===selection)?.deck.heroClass:heroes.find(hero=>hero===selection);
  const classProgress=selectedHero?progress.classes[selectedHero]:undefined;
  if(savedEncounter&&regionId!==savedEncounter.regionId)return menu(region.name,<>
    <button type="button" className="secondary" onClick={()=>setScreen('regions')}>지역 선택</button>
    <button type="button" onClick={()=>setRegionId(savedEncounter.regionId)}>진행 중인 지역 조우 보기</button>
  </>,'complete');
  if(savedEncounter)return menu(region.name,<>
    <button type="button" className="secondary regional-explore-back" onClick={()=>setScreen('regions')}>지역 선택</button>
    <button type="button" disabled={busy} onClick={start}>{save.checkpoint?'전투 이어하기':'이전 조우 이어하기'}</button>
  </>,'encounter');
  if(rates.complete)return menu(region.name,<>
    <strong role="status">지역 수집 완료 · 15/15</strong>
    <button type="button" onClick={()=>setScreen('regions')}>다른 지역 선택</button>
  </>,'complete');
  return menu(region.name,<>
    <button type="button" className="secondary regional-explore-back" onClick={()=>setScreen('regions')}>지역 선택</button>
    <p>공용 {earnedHere}/15종</p>
    {scene&&<p className="regional-scene">{scene.scene}</p>}
      <section aria-label="다음 상대 출현 확률">
        <h3>다음 상대 출현 확률</h3>
        {rates.guarantee&&<p>{rates.guarantee==='legendary'?'다음 상대 전설 확정':'다음 상대 영웅 이상 확정'}</p>}
        <div className="regional-rate-bar" aria-hidden="true">{rates.rows.map(row=><span key={row.rarity} data-rarity={row.rarity}
          data-basis-points={row.chance} style={{width:`${row.chance/100}%`}}/>)}</div>
        <dl className="regional-rates">{rates.rows.map(row=><div key={row.rarity} data-rarity={row.rarity}><dt>{rarities[row.rarity]}</dt><dd>{(row.chance/100).toLocaleString('ko-KR',{maximumFractionDigits:2})}%</dd></div>)}</dl>
      </section>
      <button type="button" className="regional-start" disabled={busy||remaining>0} onClick={()=>deckPicker.current?.showModal()}>{remaining>0?`지역 재탐색 · ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`:'게임 시작'}</button>
      <dialog ref={deckPicker} className="regional-deck-picker" aria-label="내 덱 선택">
        <h3>내 덱 선택</h3>
        <label>사용할 덱 <select value={selection} onChange={event=>setSelection(event.target.value)}>
          {heroes.map(hero=><option key={hero} value={hero}>{className[hero]} 기본 덱</option>)}
          {savedDecks.map(entry=><option key={deckIdentity(entry)} value={'saved:'+deckIdentity(entry)}>{entry.name}</option>)}
        </select></label>
        {selectedHero&&<div className="regional-deck-portrait"><LocalHeroArt heroClass={selectedHero} fullPortrait/></div>}
        {classProgress&&<p>직업 XP {classProgress.xp} · 반복 퀘스트 {classProgress.games%3}/3</p>}
        {error&&<p role="alert">{error}</p>}
        <div><button type="button" onClick={()=>deckPicker.current?.close()} disabled={busy}>취소</button> <button type="button" onClick={chooseDeck} disabled={busy}>이 덱으로 시작</button></div>
      </dialog>
  </>);
}
