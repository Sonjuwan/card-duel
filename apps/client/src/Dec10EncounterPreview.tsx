import {useEffect,useRef,useState} from 'react';
import type {Action} from '../../../packages/engine/src/index.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {collectionRegions,encounterDeck,newRegionCollection,openRegionEncounter,settleRegionEncounter,unownedEncounters} from '../../../packages/campaign/dec10-encounters.ts';
import presentation from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};
import {Battle} from './Battle.tsx';
import {BattleCard} from './battle-pieces.tsx';
import {cardSearchTerms,matchesCardSearch} from './card-names.ts';
import {catalog,catalogHash} from './data.ts';
import {LocalDuel} from './local-duel.ts';
import {prairieBattleTrack,useChapterScore} from './chapter-music.ts';
import './dec10-encounter-preview.css';

/** Runs only in the isolated DEC10 development build. This explicit encounter
 * picker keeps the unapproved rarity lottery out of the public save routes. */
export function Dec10EncounterPreview(){
  const [regionId,setRegion]=useState(collectionRegions[0].id);
  const [search,setSearch]=useState('');
  const [progress,setProgress]=useState(newRegionCollection);
  const [room,setRoom]=useState<ReturnType<LocalDuel['view']>>();
  const [error,setError]=useState('');
  const duel=useRef<LocalDuel|null>(null);
  const region=collectionRegions.find(entry=>entry.id===regionId)!;
  const visual=presentation.regions.find(item=>item.regionId===region.id);
  const choices=unownedEncounters(progress,region.id).filter(item=>matchesCardSearch(catalog[item.featuredCardId],cardSearchTerms(search)));
  useChapterScore(room&&visual?prairieBattleTrack(visual.musicCandidate.sourceStage):undefined,2);
  useEffect(()=>{
    const match=duel.current;
    if(!match?.botReady())return;
    const timer=window.setTimeout(()=>{if(duel.current===match&&match.botStep())setRoom(match.view());},250);
    return ()=>window.clearTimeout(timer);
  },[room]);
  const play=(id:string)=>{
    try{
      const chosen=choices.find(item=>item.id===id);
      if(!chosen)throw Error('이 지역에서 아직 만날 수 없는 상대입니다.');
      const seed=crypto.getRandomValues(new Uint32Array(1))[0],code='dec10-'+seed;
      const next=openRegionEncounter(progress,id,code,Date.now());
      const opponent=encounterDeck(id,catalog);
      const match=new LocalDuel({catalog,catalogHash,code,seed,difficulty:15,deck:basicDeck(catalog,'mage'),
        heroClass:opponent.heroClass,practiceOpponentDeck:opponent,campaignSeats:[{},{featuredOpeningCard:chosen.featuredCardId}]});
      duel.current=match;setProgress(next);setRoom(match.view());setError('');
    }catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
  };
  const finish=()=>{
    const match=duel.current;
    if(match){
      const current=match.view().state!;
      const terminal=current.phase==='finished'?current:{phase:'finished' as const,winner:1 as const};
      setProgress(saved=>settleRegionEncounter(saved,match.view().code,terminal));
    }
    duel.current=null;setRoom(undefined);
  };
  const act=(action:Action)=>{
    const match=duel.current;
    if(!match||!room?.state)return;
    try{match.act(room.state.revision,action);setRoom(match.view());setError('');}
    catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
  };
  if(room)return <main className="game-main">
    {error&&<p role="alert">{error}</p>}
    <Battle room={room} battleCatalog={catalog} opponentName={region.npc} compactUi busy={false} connected send={act} leave={finish} resultReturnLabel="지역으로 돌아가기"/>
  </main>;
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
