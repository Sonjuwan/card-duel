import {useEffect,useMemo,useRef,useState} from 'react';
import type {Action,Catalog,Deck,HeroClass} from '../../../packages/engine/src/index.ts';
import type {AnimationSpeed} from '../../../packages/protocol.ts';
import {completePracticeDeck,createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import {collectionRegions} from '../../../packages/campaign/dec10-encounters.ts';
import {
  beginRegionalSearch,candidateCards,candidateOwnedDeck,newRegionalProgress,regionalDistribution,settleRegionalBattle,
} from '../../../packages/campaign/regional-adventure.ts';
import type {RegionalProgress,RegionalTicket} from '../../../packages/campaign/regional-adventure.ts';
import {deckIdentity,readDecks} from './named-decks.ts';
import {className} from './data.ts';
import {Battle} from './Battle.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {prairieBattleTrack,useChapterScore} from './chapter-music.ts';
import {LocalDuel} from './local-duel.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';
import {soloSlotStorage} from './solo-slots.ts';
import type {SoloSlot} from './solo-slots.ts';
import pack from '../../../data/cards/v0.36.0.json' with {type:'json'};
import art from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};
import './regional-adventure.css';

declare const __REGIONAL_PREVIEW_HASH__:string;
const catalogHash=typeof __REGIONAL_PREVIEW_HASH__==='string'?__REGIONAL_PREVIEW_HASH__:'';
const regionalCatalog:Catalog=catalogHash?{...createCatalog(pack),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c]))}:{};
const profileKey='card-duel-regional-adventure-candidate-v1';
const rarities={common:'일반',rare:'희귀',epic:'영웅',legendary:'전설'};
const heroes=['warrior','shaman','rogue','paladin','hunter','druid','warlock','mage','priest'] as const;

type Receipt=Pick<RegionalTicket,'id'|'regionId'|'opponentName'|'opponentDeck'|'rarity'|'rewardCardId'>&{commonCard?:string;classCards:string[];xp:number};
type Save={schema:1;progress:RegionalProgress;checkpoint?:LocalDuelCheckpoint;receipt?:Receipt};
type Room=ReturnType<LocalDuel['view']>;
const random32=()=>crypto.getRandomValues(new Uint32Array(1))[0];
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
      save.checkpoint&&(save.checkpoint.input.code!==(save.progress.active?.id??save.receipt?.id)||save.checkpoint.catalogHash!==catalogHash))
      throw Error('지역 저장을 읽을 수 없습니다.');
    return save;
  };
  let save:Save|undefined;
  try{save=readSave(raw);}catch{/* Keep the bytes for recovery. */}
  const progress=save?.progress;
  const ticket=progress?.active;
  const savedEncounter=ticket??save?.receipt;
  const track=art.regions.find(item=>item.regionId===savedEncounter?.regionId)?.musicCandidate.sourceStage;
  useChapterScore(active&&track!==undefined?prairieBattleTrack(track):undefined,2);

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
        duel.current=active&&checkpoint?LocalDuel.restore(checkpoint,regionalCatalog,catalogHash):null;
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
      commit({schema:1,progress,checkpoint,receipt:{id,regionId,opponentName,opponentDeck,rarity,rewardCardId,commonCard,classCards,xp}},match);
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

  function search(){
    void change(current=>{
      const seed=random32();
      const selected=selection.startsWith('saved:')?readDecks(storage).find(entry=>'saved:'+deckIdentity(entry)===selection)?.deck:undefined;
      if(selection.startsWith('saved:')&&!selected)throw Error('저장 덱을 다시 선택해 주세요.');
      const available=Object.fromEntries(candidateCards(regionalCatalog).filter(c=>c.rarity==='basic').map(c=>[c.id,c]));
      const deck=selected??completePracticeDeck(available,{heroClass:selection as HeroClass,cards:[]});
      candidateOwnedDeck(regionalCatalog,current.progress,deck);
      const next=beginRegionalSearch(current.progress,region.id,deck,regionalCatalog,{id:crypto.randomUUID(),now:Date.now(),seed,draw:randomBelow});
      commit({schema:1,progress:next},null);
    });
  }

  const start=()=>void change(current=>{
    const fixed=current.progress.active;
    if(current.checkpoint){
      setRegionId((fixed??current.receipt)!.regionId);
      saveMatch(current,LocalDuel.restore(current.checkpoint,regionalCatalog,catalogHash));
      return;
    }
    if(!fixed)throw Error('저장된 조우를 찾을 수 없습니다.');
    const match=new LocalDuel({
      catalog:regionalCatalog,catalogHash,code:fixed.id,seed:fixed.seed,deck:fixed.playerDeck,
      heroClass:fixed.opponentDeck.heroClass,difficulty:15,practiceOpponentDeck:fixed.opponentDeck,
      campaignSeats:[{},{featuredOpeningCard:fixed.featuredCardId}],animationSpeed,
    });
    saveMatch(current,match);setRegionId(fixed.regionId);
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

  const menu=(heading:string,children:React.ReactNode)=> <section className="regional-adventure" data-page={screen} aria-label={heading}>
    <h2>{heading}</h2>{error&&<p role="alert">{error}</p>}{children}
  </section>;
  if(!save||!progress)return menu('지역 모험',<p role="alert">저장된 새 모험을 복원할 수 없습니다. 저장 내용은 보존했습니다.</p>);
  if(room){
    const settlement=save.receipt;
    const reward=settlement?.commonCard?regionalCatalog[settlement.commonCard]:undefined;
    return <div className="regional-adventure-battle">
      {error&&<p role="alert">{error}</p>}
      <Battle room={room} battleCatalog={regionalCatalog} opponentName={savedEncounter?.opponentName} compactUi connected busy={busy} send={act} leave={finish}
        autoSaved onPause={()=>{duel.current=null;setRoom(undefined);setPresentationBusy(false);}} onPresentationBusy={setPresentationBusy} fullscreenMenu={fullscreenMenu} resultReturnLabel="지역으로 돌아가기"
        resultDetails={settlement&&<div className="regional-awards">
          {reward&&<section aria-label="조우 보상"><BattleCard card={reward}/></section>}
          {settlement.xp>0&&<p>직업 XP +{settlement.xp}</p>}
          {settlement.classCards.map(id=><p key={id}>직업 카드 획득 · {regionalCatalog[id].name}</p>)}
        </div>}/>
    </div>;
  }
  if(screen==='sets')return menu('모험 · 세트 선택',<>
    <button type="button" onClick={()=>setScreen('regions')}>기본판</button>
    {savedEncounter&&<button type="button" onClick={()=>{setRegionId(savedEncounter.regionId);setScreen('explore');}}>지역 조우 이어하기</button>}
    <details><summary>이전 저장 이어하기</summary>
      <button type="button" onClick={()=>onLegacy('dawn')}>이전 지역 경기</button>
      <button type="button" onClick={()=>onLegacy('dawnArena')}>이전 투기장 경기</button>
      <button type="button" onClick={()=>onLegacy('slots')}>기존 저장 슬롯</button>
    </details>
    {onTutorial&&<button type="button" className="secondary" onClick={onTutorial}>튜토리얼</button>}
  </>);
  const earnedHere=Object.values(region.slots).flat().filter(id=>progress.collected.includes(id));
  if(screen==='regions')return menu('기본판 · 9지역',<>
    <button type="button" className="secondary" onClick={()=>setScreen('sets')}>세트 선택</button>
    <div className="regional-grid">{collectionRegions.map(item=><button key={item.id} type="button" onClick={()=>{setError('');setRegionId(item.id);setScreen('explore');}}>
      <strong>{item.name}</strong>
      <span>{Object.values(item.slots).flat().filter(id=>progress.collected.includes(id)).length}/15</span>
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
  return menu(region.name,<>
    <button type="button" className="secondary regional-explore-back" onClick={()=>setScreen('regions')}>지역 선택</button>
    <p>공용 {earnedHere.length}/15종</p>
    <small>D415 후보 확률 · 직업 XP</small>
    {savedEncounter?<div className="regional-encounter">
      <h3>{savedEncounter.opponentName}</h3><p>{className[savedEncounter.opponentDeck.heroClass]} · {rarities[savedEncounter.rarity]}</p>
      <section aria-label="승리로 얻는 카드"><BattleCard card={regionalCatalog[savedEncounter.rewardCardId]}/></section>
      <button type="button" disabled={busy} onClick={start}>{save.checkpoint?'전투 이어하기':'전투 시작'}</button>
    </div>:rates.complete?<strong role="status">지역 수집 완료</strong>:<>
      <label>덱 선택 <select value={selection} onChange={event=>setSelection(event.target.value)}>
        {heroes.map(hero=><option key={hero} value={hero}>{className[hero]} 기본 덱</option>)}
        {savedDecks.map(entry=><option key={deckIdentity(entry)} value={'saved:'+deckIdentity(entry)}>{entry.name}</option>)}
      </select></label>
      {classProgress&&<p>직업 XP {classProgress.xp} · 반복 퀘스트 {classProgress.games%3}/3</p>}
      <section aria-label="다음 상대 출현 확률">
        <h3>다음 상대 출현 확률</h3>
        {rates.guarantee&&<p>{rates.guarantee==='legendary'?'다음 상대 전설 확정':'다음 상대 영웅 이상 확정'}</p>}
        <dl className="regional-rates">{rates.rows.map(row=><div key={row.rarity}><dt>{rarities[row.rarity]}</dt><dd>{(row.chance/100).toLocaleString('ko-KR',{maximumFractionDigits:2})}%</dd></div>)}</dl>
      </section>
      <button type="button" disabled={busy||remaining>0} onClick={search}>{remaining>0?`지역 재탐색 · ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`:'지역 탐색'}</button>
    </>}
  </>);
}
