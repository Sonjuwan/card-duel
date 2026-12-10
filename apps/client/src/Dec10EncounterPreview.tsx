import {useEffect,useRef,useState} from 'react';
import type {Action} from '../../../packages/engine/src/index.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {collectionRegions,encounterDeck,newRegionCollection,openRegionEncounter,regionalEncounters,settleRegionEncounter,unownedEncounters} from '../../../packages/campaign/dec10-encounters.ts';
import type {RegionCollection} from '../../../packages/campaign/dec10-encounters.ts';
import presentation from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};
import {Battle} from './Battle.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {cardSearchTerms,matchesCardSearch} from './card-names.ts';
import {catalog,catalogHash} from './data.ts';
import {LocalDuel} from './local-duel.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';
import {prairieBattleTrack,useChapterScore} from './chapter-music.ts';
import './dec10-encounter-preview.css';

const previewSlot='wayrune-dec10-isolated-encounters-v1';
type PreviewSave={progress:RegionCollection;regionId:string;checkpoint?:LocalDuelCheckpoint};
function loadPreview(){
  const raw=window.localStorage.getItem(previewSlot);
  const save:PreviewSave=raw?JSON.parse(raw):{progress:newRegionCollection(),regionId:collectionRegions[0].id};
  if(!collectionRegions.some(region=>region.id===save.regionId)||save.progress.active?.battleId!==save.checkpoint?.input.code)
    throw Error('지역 조우 저장이 일치하지 않습니다.');
  const duel=save.checkpoint?LocalDuel.restore(save.checkpoint,catalog,catalogHash):null;
  return {raw,save,duel};
}

/** Runs only in the isolated DEC10 development build. This explicit encounter
 * picker keeps the unapproved rarity lottery out of the public save routes. */
export function Dec10EncounterPreview(){
  const [initial]=useState(loadPreview);
  const rawSave=useRef(initial.raw);
  const [regionId,setRegion]=useState(initial.save.regionId);
  const [search,setSearch]=useState('');
  const [progress,setProgress]=useState(initial.save.progress);
  const [room,setRoom]=useState(initial.duel?.view());
  const [error,setError]=useState('');
  const duel=useRef(initial.duel);
  const region=collectionRegions.find(entry=>entry.id===regionId)!;
  const visual=presentation.regions.find(item=>item.regionId===region.id);
  const choices=unownedEncounters(progress,region.id).filter(item=>matchesCardSearch(catalog[item.featuredCardId],cardSearchTerms(search)));
  useChapterScore(room&&visual?prairieBattleTrack(visual.musicCandidate.sourceStage):undefined,2);
  function updatePreview(next:RegionCollection,match:LocalDuel|null){
    const checkpoint=match?.checkpoint()??undefined;
    if(match&&!checkpoint)throw Error('지역 조우를 저장할 수 없습니다.');
    const serialized=JSON.stringify({progress:next,regionId,checkpoint} satisfies PreviewSave);
    window.localStorage.setItem(previewSlot,serialized);
    rawSave.current=serialized;
    duel.current=match;setProgress(next);setRoom(match?.view());setError('');
  }
  async function changePreview(change:()=>void){
    try{
      await navigator.locks.request(previewSlot,()=>{
        if(window.localStorage.getItem(previewSlot)!==rawSave.current)throw Error('다른 창에서 조우를 저장했습니다. 화면을 새로 고치세요.');
        change();
      });
    }catch(reason){
      // A storage error preserves the last committed match, including its reward state.
      const saved=loadPreview();
      duel.current=saved.duel;
      rawSave.current=saved.raw;
      setRoom(saved.duel?.view());setRegion(saved.save.regionId);setProgress(saved.save.progress);
      setError(reason instanceof Error?reason.message:String(reason));
    }
  }
  useEffect(()=>{
    const match=duel.current;
    if(!match?.botReady()||error)return;
    const timer=window.setTimeout(()=>void changePreview(()=>{
      if(duel.current===match&&match.botStep())updatePreview(progress,match);
    }),250);
    return ()=>window.clearTimeout(timer);
  },[room,error]);
  const play=(id:string)=>void changePreview(()=>{
    const chosen=choices.find(item=>item.id===id);
    if(!chosen)throw Error('이 지역에서 아직 만날 수 없는 상대입니다.');
    const seed=crypto.getRandomValues(new Uint32Array(1))[0],code='dec10-'+seed;
    const next=openRegionEncounter(progress,id,code,Date.now());
    const opponent=encounterDeck(id,catalog);
    const match=new LocalDuel({catalog,catalogHash,code,seed,difficulty:15,deck:basicDeck(catalog,'mage'),
      heroClass:opponent.heroClass,practiceOpponentDeck:opponent,campaignSeats:[{},{featuredOpeningCard:chosen.featuredCardId}]});
    updatePreview(next,match);
  });
  const finish=()=>void changePreview(()=>{
    const match=duel.current;
    if(!match)return;
    const {state,code}=match.forfeit();
    if(state)updatePreview(settleRegionEncounter(progress,code,state),null);
  });
  const act=(action:Action)=>void changePreview(()=>{
    const match=duel.current;
    if(!match||!room?.state)return;
    match.act(room.state.revision,action);updatePreview(progress,match);
  });
  if(room){
    const encounter=regionalEncounters.find(item=>item.id===progress.active?.encounterId);
    const award=room.state?.phase==='finished'&&room.state.winner===0&&encounter?catalog[encounter.rewardCardId]:undefined;
    return <main className="game-main">
      {error&&<p role="alert">{error}</p>}
      <Battle room={room} battleCatalog={catalog} opponentName={region.npc} compactUi busy={false} connected send={act} leave={finish}
        resultReturnLabel="지역으로 돌아가기" resultDetails={award&&<section className="dec10-reward" aria-label="조우 보상">
          <BattleCard card={award}/>
        </section>}/>
    </main>;
  }
  return <main className="game-main dec10-preview">
    <header><h1>지역 조우 검증</h1><p>{region.name} · {progress.collected.length}종 획득</p></header>
    <nav aria-label="지역 선택">{collectionRegions.map(item=><button key={item.id} type="button" aria-pressed={item.id===regionId}
      onClick={()=>{setRegion(item.id);setSearch('');setError('');}}>{item.name}</button>)}</nav>
    <label>목표 카드 <input type="search" value={search} onChange={event=>setSearch(event.target.value)} /></label>
    {error&&<p role="alert">{error}</p>}
    {choices.length===0&&<p>조건에 맞는 미보유 카드가 없습니다.</p>}
    <div className="dec10-preview-grid">{choices.map(item=><section key={item.id} data-encounter={item.id}>
      <BattleCard card={catalog[item.featuredCardId]}/>
      <button type="button" onClick={()=>play(item.id)}>{catalog[item.featuredCardId].name} 조우</button>
    </section>)}</div>
  </main>;
}
