import {preD494Catalog,preD494Hashes} from './pre-d494-catalog.ts';
import beforeNeutralPatch from '../../../data/cards/v0.42.0.json' with {type:'json'};
import beforeBomber from '../../../data/cards/v0.41.0.json' with {type:'json'};
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Action,Catalog,Deck} from '../../../packages/engine/src/index.ts';
import type {AnimationSpeed} from '../../../packages/protocol.ts';
import {createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import {
  beginRegionalSearch,collectionRegions,candidateCards,candidateOwnedDeck,newRegionalProgress,regionalDistribution,regionalDifficulty,regionalClassProgress,regionalActiveQuest,regionalQuestHeroes,regionalClassUnlockOrder,regionalWinsPerQuest,regionalXpPerWin,regionalQuestBonusXp,regionalXpPerUnlock,settleRegionalBattle,
} from '../../../packages/campaign/regional-adventure.ts';
import type {RegionalProgress,RegionalTicket} from '../../../packages/campaign/regional-adventure.ts';
import {displayCardName,regionalReviewNames} from './card-names.ts';
import {Battle} from './Battle.tsx';
import {className} from './data.ts';
import {LobbyDialog} from './lobby-dialog.tsx';
import {CollectionDetailDialog} from './collection-book.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {prairieBattleTrack,preloadChapterScore,useChapterScore} from './chapter-music.ts';
import {LocalDuel} from './local-duel.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';
import {soloSlotStorage} from './solo-slots.ts';
import type {SoloSlot} from './solo-slots.ts';
import previousPack from '../../../data/cards/v0.36.0.json' with {type:'json'};
import beforeCostRarity from '../../../data/cards/v0.40.0.json' with {type:'json'};
import beforeBalance from '../../../data/cards/v0.38.0.json' with {type:'json'};
import art from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};
import {BEFORE_JOURNEY_REGIONAL_HASH,BEFORE_REGIONAL_BALANCE_HASH,BEFORE_REGIONAL_PLACEMENT_HASH,BEFORE_COST_RARITY_HASH,previousFlameTotem} from './saved-battle-catalog.ts';
import {beforePlacement,currentCardIds,currentOwnedCards,currentPlacement,hasPrePlacementProgress,regionalProfileLock,regionalCatalog,regionalCatalogHash as catalogHash,regionalProfileKey as profileKey} from './current-pool.ts';
import {regionalBoard,regionalLandscape} from './regional-art.ts';
import './regional-adventure.css';

import pre571 from '../../../data/cards/v0.43.0.json' with {type:'json'};
const pre571Hash='db15efa197af560ff07ac3ba527171f010c6569391c022d4c386f7739b9a72e9';
let previousCatalog:Catalog|undefined;
const beforeBomberHash='a12d9836963b5044cc0d744dc606852f5ff4c2e0a9cd7439690dcda4a21d8167';
const beforeNeutralPatchHash='10ee7a4c943289c8d8a750e98c2255b17085398de2ca98d4f26d49792b327c55';
let beforeNeutralPatchCatalog:Catalog|undefined;
let beforeBomberCatalog:Catalog|undefined;
let beforeCostRarityCatalog:Catalog|undefined;
let beforePlacementCatalog:Catalog|undefined;
let beforeBalanceCatalog:Catalog|undefined;
function regionalBattleCatalog(hash:string):Catalog{
  if(hash===pre571Hash)return {...createCatalog(pre571),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c]))};
  const playtest=preD494Catalog(hash);
  if(playtest)return playtest;
  if(hash===beforeNeutralPatchHash){
    beforeNeutralPatchCatalog??={...createCatalog(beforeNeutralPatch),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))};
    return beforeNeutralPatchCatalog;
  }
  if(hash===beforeBomberHash){
    beforeBomberCatalog??={...createCatalog(beforeBomber),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))};
    return beforeBomberCatalog;
  }
  if(hash===BEFORE_COST_RARITY_HASH){
    beforeCostRarityCatalog??={...createCatalog(beforeCostRarity),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))};
    return beforeCostRarityCatalog;
  }
  if(hash===BEFORE_REGIONAL_PLACEMENT_HASH){
    beforePlacementCatalog??={...regionalCatalog,...createCatalog(beforePlacement)};
    return beforePlacementCatalog;
  }
  if(hash===BEFORE_REGIONAL_BALANCE_HASH){
    beforeBalanceCatalog??={...regionalCatalog,...createCatalog(beforeBalance)};
    return beforeBalanceCatalog;
  }
  if(hash!==BEFORE_JOURNEY_REGIONAL_HASH)return regionalCatalog;
  previousCatalog??={...createCatalog(previousPack),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c])),__flame_totem:previousFlameTotem};
  return previousCatalog;
}
const restoreRegional=(checkpoint:LocalDuelCheckpoint)=>LocalDuel.restore(checkpoint,regionalBattleCatalog(checkpoint.catalogHash),checkpoint.catalogHash);
const originalCollectionSize=candidateCards(regionalCatalog).filter(card=>card.rarity!=='basic').length;
const rarities={common:'일반',rare:'희귀',epic:'영웅',legendary:'전설'};

type Receipt=Pick<RegionalTicket,'id'|'regionId'|'opponentName'|'opponentDeck'|'rarity'|'rewardCardId'>&{commonCard?:string;classCards:string[];xp:number;before?:number;after?:number};
type Save={schema:1;progress:RegionalProgress;checkpoint?:LocalDuelCheckpoint;receipt?:Receipt;introPending?:true};
type Room=ReturnType<LocalDuel['view']>;
const random32=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const regionalCardIds=(regionId:string)=>Object.values(collectionRegions.find(item=>item.id===regionId)!.slots).flat();
const regionCount=(regionId:string,owned:readonly string[])=>regionalCardIds(regionId).filter(id=>owned.includes(id)).length;
function randomBelow(upper:number){
  const limit=0x100000000-0x100000000%upper;
  let value=random32();
  while(value>=limit)value=random32();
  return value%upper;
}

function ClassQuest({progress}:{progress:RegionalProgress}){
  const quest=regionalActiveQuest(progress);
  const [selected,setSelected]=useState(quest.hero);
  const next=regionalClassUnlockOrder(regionalCatalog,quest.hero,progress.classCards)[0];
  const rewards=regionalClassUnlockOrder(regionalCatalog,selected,progress.classCards);
  const xp=regionalClassProgress(progress,quest.hero).carryXp;
  return <LobbyDialog label="직업 5승 퀘스트" showTitle>
    <div className="regional-quest">
      <section aria-label="진행 중인 직업 퀘스트">
        <h3>{className[quest.hero]} · {quest.wins}/{regionalWinsPerQuest}승</h3>
        <div className="quest-steps" aria-hidden="true">{Array.from({length:regionalWinsPerQuest},(_,i)=>
          <span key={i} data-done={i<quest.wins}/>)}</div>
        <p>승리한 직업에 {regionalXpPerWin} XP. {className[quest.hero]}로 {regionalWinsPerQuest}승을 채우면 {regionalQuestBonusXp} XP를 더 받고 다음 직업으로 넘어갑니다.</p>
        <p>{next?<>다음 보상 <strong data-next-reward={next.id}>{displayCardName(next,true)}</strong> · {xp}/{regionalXpPerUnlock} XP</>:'이 직업의 카드를 모두 모았습니다.'}</p>
      </section>
      <details>
        <summary>직업별 카드 보상 순서</summary>
        <label>보상 목록
          <select value={selected} onChange={event=>setSelected(event.target.value as typeof selected)}>
            {regionalQuestHeroes.map(hero=><option value={hero} key={hero}>{className[hero]}</option>)}
          </select>
        </label>
        {rewards.length?<ol key={selected} aria-label="남은 직업 카드 보상" tabIndex={0}>
          {rewards.map(card=><li key={card.id} data-reward-id={card.id}>{displayCardName(card,true)}</li>)}
        </ol>:<p>모든 카드를 획득했습니다.</p>}
      </details>
    </div>
  </LobbyDialog>;
}

type Props={
  slot:SoloSlot;onBattle:(playing:boolean)=>void;picker:(owned:string[],launch:(deck:Deck)=>void,validate:(deck:Deck)=>void,busy:boolean,back:()=>void)=>React.ReactNode;back:()=>void;onRewardCatalog:(id:string)=>void;onLegacy:(mode:'dawn'|'dawnArena'|'slots')=>void;
  fullscreenMenu?:React.ComponentProps<typeof Battle>['fullscreenMenu'];animationSpeed:AnimationSpeed;
};
export function RegionalAdventure({slot,onBattle,picker,back,onRewardCatalog,onLegacy,fullscreenMenu,animationSpeed}:Props){
  const storage=useMemo(()=>soloSlotStorage(slot),[slot]);
  const [raw,setRaw]=useState(()=>storage.getItem(profileKey));
  const currentRaw=useRef(raw);
  const [screen,setScreen]=useState<'sets'|'regions'|'explore'|'collection'>('sets');
  const [regionId,setRegionId]=useState(collectionRegions[0].id);
  const [choosing,setChoosing]=useState(false);
  const pickerDialog=useRef<HTMLDialogElement>(null);
  const encounterDetail=useRef<HTMLDialogElement>(null);
  const [inspectedId,setInspectedId]=useState<string>();
  useLayoutEffect(()=>{
    if(inspectedId&&!encounterDetail.current?.open)encounterDetail.current?.showModal();
  },[inspectedId]);
  useLayoutEffect(()=>{if(choosing&&!pickerDialog.current?.open)pickerDialog.current?.showModal();},[choosing]);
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
    if(value===null)return {schema:1,progress:currentPlacement(newRegionalProgress(),hasPrePlacementProgress(storage))};
    const save=JSON.parse(value) as Save;
    if(save.schema!==1||!Array.isArray(save.progress?.collected)||!Array.isArray(save.progress.classCards)||
      save.checkpoint&&(save.checkpoint.input.code!==(save.progress.active?.id??save.receipt?.id)||
        ![catalogHash,pre571Hash,...preD494Hashes,beforeNeutralPatchHash,beforeBomberHash,BEFORE_COST_RARITY_HASH,BEFORE_REGIONAL_PLACEMENT_HASH,BEFORE_REGIONAL_BALANCE_HASH,BEFORE_JOURNEY_REGIONAL_HASH].includes(save.checkpoint.catalogHash)))
      throw Error('지역 저장을 읽을 수 없습니다.');
    const progress=currentPlacement(save.progress,true);
    if(!save.progress.placementVersion&&save.receipt){
      const pending=[save.receipt.commonCard,...save.receipt.classCards].filter((id):id is string=>typeof id==='string');
      if(pending.length)progress.unreadCards=[...new Set([...(progress.unreadCards??[]),...pending])];
    }
    return {...save,progress};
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
      await navigator.locks.request(regionalProfileLock(slot),()=>{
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
      heroClass:fixed.opponentDeck.heroClass,difficulty:regionalDifficulty[fixed.rarity],practiceOpponentDeck:fixed.opponentDeck,
      campaignSeats:[{generationPool:currentCardIds},{featuredOpeningCard:fixed.featuredCardId,generationPool:currentCardIds}],animationSpeed,
    });
  }

  function chooseDeck(deck:Deck){
    void change(current=>{
      if(current.progress.active||current.checkpoint)throw Error('진행 중인 조우를 먼저 이어가 주세요.');
      candidateOwnedDeck(regionalCatalog,current.progress,deck);
      const next=beginRegionalSearch(current.progress,region.id,deck,regionalCatalog,{
        id:crypto.randomUUID(),now:Date.now(),seed:random32(),draw:randomBelow,
      });
      if(!next.active)throw Error('조우를 시작할 수 없습니다.');
      saveMatch({schema:1,progress:next,introPending:true},openMatch(next.active));
      setRegionId(next.active.regionId);setChoosing(false);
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

  const finish=(openCatalog=false)=>void change(current=>{
    const match=duel.current;
    if(!match)return;
    const {state,code}=match.forfeit();
    if(!state)return;
    const settled=settleRegionalBattle(current.progress,code,state,regionalCatalog);
    setPresentationBusy(false);commit({schema:1,progress:settled.progress},null);
    const reward=current.receipt?.commonCard??current.receipt?.classCards[0];
    if(openCatalog&&reward)onRewardCatalog(reward);
  });

  const backButton=(onClick:()=>void)=><button type="button" className="secondary regional-back" onClick={onClick}>뒤로</button>;
  const showRegions=()=>{setError('');setScreen('regions');};
  const menu=(heading:string,children:React.ReactNode,onBack:()=>void,page:string=screen)=>
    <section className="regional-adventure" data-page={page} aria-label={heading}>
      {backButton(onBack)}<h2>{heading}</h2>{error&&<p role="alert">{error}</p>}{children}
    </section>;
  if(!save||!progress)return menu('지역 모험',<p role="alert">저장된 새 모험을 복원할 수 없습니다. 저장 내용은 보존했습니다.</p>,back);
  if(room){
    const settlement=save.receipt;
    const quest=regionalActiveQuest(progress);
    const carryXp=room.state?regionalClassProgress(progress,room.state.self.heroClass).carryXp:0;
    const battleCatalog=regionalBattleCatalog(save.checkpoint?.catalogHash??catalogHash);
    const reward=settlement?.commonCard?battleCatalog[settlement.commonCard]:undefined;
    const battleRegion=savedEncounter?.regionId;
    const scenery=battleRegion?{id:battleRegion,board:regionalBoard(battleRegion),landscape:regionalLandscape(battleRegion)}:undefined;
    const rewardRegionTotal=regionalCardIds(battleRegion??regionId).length;
    const after=settlement?.after??(battleRegion?regionCount(battleRegion,progress.collected):0);
    return <>
      {error&&<p role="alert">{error}</p>}
      <Battle room={room} battleCatalog={battleCatalog} opponentName={savedEncounter&&(regionalReviewNames[savedEncounter.rewardCardId]??savedEncounter.opponentName)} opponentPortraitId={ticket?.featuredCardId??settlement?.rewardCardId} regionalScenery={scenery}
        compactUi connected busy={busy} send={act} leave={()=>finish()}
        preMulligan={save.introPending&&ticket&&<section className="regional-battle-intro" role="dialog" aria-modal="true" aria-label="이번 조우" onClick={acknowledgeIntro}>
          <section aria-label="이번 상대 카드"><BattleCard enabled card={battleCatalog[ticket.featuredCardId]}/>
            <span>{progress.collected.includes(ticket.rewardCardId)?'재대결 · 직업 XP만 지급':'승리 보상 · '+rarities[ticket.rarity]}</span>
          </section>
          <button type="button" autoFocus disabled={busy}>첫 손패 고르기</button>
        </section>}
        autoSaved onPause={()=>{duel.current=null;setRoom(undefined);setPresentationBusy(false);}} onPresentationBusy={setPresentationBusy} fullscreenMenu={fullscreenMenu} resultReturnLabel={reward||settlement?.classCards.length?'건너뛰기':'지역 복귀'}
        resultPrimaryAction={reward||settlement?.classCards.length?{label:'덱도감으로 이동하기',onClick:()=>finish(true)}:undefined}
        resultDetails={settlement&&<div className="regional-awards">
          {reward&&<section aria-label="조우 보상"><BattleCard card={reward}/>
            <div className="regional-award-copy">
              <strong>{displayCardName(reward,true)}</strong>
              {reward.kind!=='coin'&&reward.description&&<span>{reward.description}</span>}
            </div>
            <p className="regional-result-count">지역 수집 {settlement.before??Math.max(0,after-1)}/{rewardRegionTotal} → <strong>{after}/{rewardRegionTotal}</strong></p>
          </section>}
          {settlement.xp>0&&<p>직업 XP +{settlement.xp}{quest&&<> · 직업 퀘스트 {className[quest.hero]} {quest.wins}/{regionalWinsPerQuest} · 잔여 {carryXp} XP</>}</p>}
          {settlement.classCards.map(id=><p key={id}>직업 카드 획득 · {displayCardName(regionalCatalog[id],true)}</p>)}
        </div>}/>
    </>;
  }
  const owned=currentOwnedCards(progress);
  if(choosing&&!savedEncounter)return <dialog ref={pickerDialog} className="wayrune-campaign-picker" aria-label="모험 덱 선택"
    onClose={event=>{if(event.target===event.currentTarget&&!event.currentTarget.open)setChoosing(false);}}>
    {error&&<p role="alert">{error}</p>}{picker(owned,chooseDeck,deck=>candidateOwnedDeck(regionalCatalog,progress,deck),busy,()=>pickerDialog.current?.close())}
  </dialog>;
  if(screen==='sets')return menu('모험 · 세트 선택',<>
    <button type="button" className="regional-set-choice" onClick={()=>setScreen('regions')}>
      <span>기본판</span><small>오리지널 수집 {owned.filter(id=>regionalCatalog[id].kind!=='coin'&&regionalCatalog[id].rarity!=='basic').length}/{originalCollectionSize}</small>
    </button>
    {savedEncounter&&<button type="button" onClick={()=>{setRegionId(savedEncounter.regionId);setScreen('explore');}}>지역 조우 이어하기</button>}
    <details><summary>이전 저장 이어하기</summary>
      <button type="button" onClick={()=>onLegacy('dawn')}>이전 지역 경기</button>
      <button type="button" onClick={()=>onLegacy('dawnArena')}>이전 투기장 경기</button>
      <button type="button" onClick={()=>onLegacy('slots')}>기존 저장 슬롯</button>
    </details>
  </>,back);
  const totalHere=regionalCardIds(regionId).length;
  const earnedHere=regionCount(regionId,progress.collected);
  if(screen==='regions')return menu('기본판 · 9지역',<>
    <div className="regional-region-tools"><button type="button" className="secondary" onClick={()=>setScreen('collection')}>새 모험 도감</button>
      <ClassQuest progress={progress}/>
    </div>
    <div className="regional-grid">{collectionRegions.map(item=><button key={item.id} type="button" onClick={()=>{setError('');setRegionId(item.id);setScreen('explore');}}>
      <img src={regionalLandscape(item.id)} alt=""/>
      <span><strong>{item.name}</strong><small>{regionCount(item.id,progress.collected)}/{regionalCardIds(item.id).length}</small></span>
    </button>)}</div>
  </>,()=>setScreen('sets'));
  const cardDetail=<CollectionDetailDialog dialogRef={encounterDetail} catalog={regionalCatalog}
      item={inspectedId?{card:regionalCatalog[inspectedId]}:null} currentPool owned={new Set(owned)}
      onClosed={()=>setInspectedId(undefined)}/>;
  if(screen==='collection')return menu('새 모험 도감',<>
    {cardDetail}
    <div className="regional-collection" tabIndex={0} aria-label="보유 카드 목록">
      {candidateCards(regionalCatalog).filter(card=>owned.includes(card.id))
        .map(card=><BattleCard key={card.id} card={card} enabled actionLabel="카드 확대 상세" onClick={()=>setInspectedId(card.id)}/>)}
    </div>
  </>,showRegions);
  const rates=regionalDistribution(progress,region.id);
  const remaining=Math.max(0,Math.ceil((progress.nextSearchAt-now)/1000));
  return <section className="regional-adventure regional-explore" data-page="explore" aria-label={region.name}>
    <div className="regional-view">{backButton(showRegions)}<img src={regionalLandscape(regionId)} alt=""/></div>
    {cardDetail}
    <section className="regional-info" aria-label="지역 정보">
      <header><div><h2>{region.name}</h2><p>공용 {earnedHere}/{totalHere}종</p></div>
        <LobbyDialog label="등장 카드" showTitle><div className="regional-encounter-list">
          <ul>{regionalCardIds(region.id).sort((a,b)=>regionalCatalog[a].cost-regionalCatalog[b].cost).map(id=>{
            const card=regionalCatalog[id];
            const rarity=card.kind==='coin'?'common':card.rarity;
            return <li key={id} data-encounter-card={id} data-rarity={rarity} data-cost={card.cost} data-owned={owned.includes(id)}>
              <BattleCard card={card} enabled actionLabel="카드 확대 상세" onClick={()=>setInspectedId(id)}/><small><span>{rarities[rarity as keyof typeof rarities]}</span> · <span>{owned.includes(id)?'보유':'미보유'}</span></small>
            </li>;
          })}</ul>
        </div></LobbyDialog>
      </header>
      {rates.replay?<p className="regional-scene">9지역 무작위 재대결 · 공용 카드 중복 지급 없음</p>:scene&&<p className="regional-scene">{scene.scene}</p>}
      {error&&<p role="alert">{error}</p>}
      <section aria-label="다음 상대 출현 확률">
        <h3>다음 상대 출현 확률</h3>
        {rates.guarantee&&<p className="regional-guarantee">{rates.guarantee==='legendary'?'다음 상대 전설 확정':'다음 상대 영웅 이상 확정'}</p>}
        <dl className="regional-rates">{rates.rows.map(({rarity,chance})=>{
          const percent=chance/100;
          return <div key={rarity} data-rarity={rarity}>
            <dt>{rarities[rarity]}</dt>
            <dd className="regional-rate-track" aria-hidden="true"><span data-basis-points={chance} style={{width:`${percent}%`}}/></dd>
            <dd>{percent.toLocaleString('ko-KR',{maximumFractionDigits:2})}%</dd>
          </div>;
        })}</dl>
      </section>
      {savedEncounter?regionId===savedEncounter.regionId
        ?<button type="button" disabled={busy} onClick={start}>{save.checkpoint?'전투 이어하기':'이전 조우 이어하기'}</button>
        :<button type="button" onClick={()=>setRegionId(savedEncounter.regionId)}>진행 중인 지역 조우 보기</button>
      :rates.complete?<strong role="status">지역 수집 완료 · {totalHere}/{totalHere}</strong>
      :<button type="button" className="regional-start" disabled={busy||remaining>0} onClick={()=>setChoosing(true)}>
        {remaining>0?`지역 재탐색 · ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`:rates.replay?'무작위 재대결':'게임 시작'}
      </button>}
    </section>
  </section>;
}
