import adventure from '../../data/designs/dawn-crossroads/03-adventure-deck-seeds.json' with {type:'json'};
import arena from '../../data/designs/dawn-crossroads/04-arena-deck-seeds.json' with {type:'json'};
import updates from '../../data/designs/dawn-crossroads/07-arena-prefix-updates.json' with {type:'json'};
import exclusive from '../../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import {HERO_CLASSES,validateDeck} from '../engine/src/index.ts';
import type {Catalog,Deck,HeroClass} from '../engine/src/index.ts';
import {dawnCrossroads,dawnRewardIds,dawnStages} from './design.ts';
import {isDawnArena} from './progress.ts';
import type {DawnBattle} from './progress.ts';
import {dawnIntroDeck} from './intro-decks.ts';

type SeedDeck={id:string;class:string;cards:Record<string,number>};
const classIds=new Map(dawnCrossroads.classes.map((name,index)=>[name,HERO_CLASSES[index]]));
const journeyCards=[...dawnCrossroads.initial_cards,...dawnRewardIds];
const namedAdventureDecks=new Map([...adventure.decks,...adventure.bosses].map(row=>[row.id,row]));
const exclusiveCards=new Map(exclusive.cards.map(row=>[row.id,row]));
const snapshots=Array.from({length:dawnStages.length+1},()=>new Map<string,SeedDeck>());
const arenaSlot=(id:string)=>id.replace(/^arena_pool\d+_/,'');
for(const deck of arena.decks)snapshots[deck.snapshot_after_stage].set(arenaSlot(deck.id),deck);
const prefixUpdates=updates.entries.map(row=>({
  reset:row.reset_snapshot_after_stage,
  bySlot:Map.groupBy(row.changes,change=>change.slot),
}));

function arenaSeed(prefix:number,slot:string):SeedDeck{
  if(!Number.isInteger(prefix)||prefix<0||prefix>prefixUpdates.length)throw new Error('잘못된 투기장 카드 해금 단계');
  let start=prefix;
  while(start>0&&prefixUpdates[start-1].reset===null)start--;
  const source=snapshots[start===0?0:prefixUpdates[start-1].reset!].get(slot);
  if(!source)throw new Error('존재하지 않는 투기장 덱 후보');
  const cards={...source.cards};
  for(let i=start;i<prefix;i++){
    for(const {remove,add} of prefixUpdates[i].bySlot.get(slot)??[]){
      if(!cards[remove])throw new Error('투기장 덱 변경의 원본 카드가 없습니다.');
      if(--cards[remove]===0)delete cards[remove];
      cards[add]=(cards[add]??0)+1;
    }
  }
  return {id:`arena_prefix${prefix}_${slot}`,class:source.class,cards};
}
function namedDeck(seed:SeedDeck):Deck{
  const heroClass=classIds.get(seed.class);
  if(!heroClass)throw new Error('모험 덱의 직업이 올바르지 않습니다.');
  return {heroClass,cards:Object.entries(seed.cards).flatMap(([id,copies])=>Array<string>(copies).fill(id))};
}
export function dawnDeckPool(unlockIndex:number):string[]{
  if(!Number.isInteger(unlockIndex)||unlockIndex<0||unlockIndex>dawnRewardIds.length)throw new Error('잘못된 카드 해금 범위');
  return journeyCards.slice(0,dawnCrossroads.initial_cards.length+unlockIndex);
}
export function validateDawnPlayerDeck(deck:Deck,catalog:Catalog,unlockIndex:number):void{
  validateDeck(deck,catalog);
  const allowed=new Set(dawnDeckPool(unlockIndex));
  if(deck.cards.some(id=>!allowed.has(id)))throw new Error('여명의 길목에서 아직 사용할 수 없는 카드입니다.');
}

/** Resolve a frozen battle ticket to its exact design candidate. Arena cards
 * are recalculated from that ticket's ownership, never the latest ownership. */
export function dawnOpponentDeck(battle:DawnBattle,catalog:Catalog):{id:string;deck:Deck;exclusiveIds:string[]}{
  const {mode,stage,playerUnlockIndex,deckId}=battle;
  if(isDawnArena(mode)){
    const seed=arenaSeed(playerUnlockIndex,deckId);
    const deck=namedDeck(seed);
    validateDawnPlayerDeck(deck,catalog,playerUnlockIndex);
    return {id:seed.id,deck,exclusiveIds:[]};
  }
  const data=dawnStages[stage-1],seed=namedAdventureDecks.get(deckId);
  if(!data||!seed||seed.stage!==stage||(seed.id===data.boss.deck_id)!==(mode==='boss'))throw new Error('이 지역에서 사용할 수 없는 모험 후보입니다.');
  const allowedExclusive=new Set(mode==='boss'?[...data.op_card_ids,...data.boss_card_ids]:data.op_card_ids);
  const limit=mode==='boss'?data.end_owned_count:data.start_owned_count;
  const pool=new Set(journeyCards.slice(0,limit));
  const original=namedDeck(seed);
  const deck=battle.opponentRevision===1&&mode!=='boss'?dawnIntroDeck(original,catalog,stage,pool):original;
  const special=deck.cards.filter(id=>exclusiveCards.has(id));
  if(deck.cards.length!==30||special.some(id=>!allowedExclusive.has(id))||
    special.length!==(mode==='boss'?data.boss_ai_op_copies:data.ordinary_ai_op_copies)||
    deck.cards.some(id=>!allowedExclusive.has(id)&&(!pool.has(id)||!ordinaryCard(catalog,id,deck.heroClass))))throw new Error('이 모험 후보에 사용할 수 없는 카드가 있습니다.');
  if(mode==='boss'&&!data.boss_card_ids.every(id=>special.filter(card=>card===id).length===2))throw new Error('보스 전용 카드가 정확하지 않습니다.');
  return {id:seed.id,deck,exclusiveIds:special};
}
function ordinaryCard(catalog:Catalog,id:string,heroClass:HeroClass){
  const card=catalog[id];
  return card&&card.kind!=='coin'&&card.collectible!==false&&(card.class==='neutral'||card.class===heroClass);
}

export function dawnTrainingTickets():DawnBattle[]{
  const adventureTickets=[...adventure.decks,...adventure.bosses].map(seed=>{
    const stage=dawnStages[seed.stage-1];
    const boss=seed.id===stage.boss.deck_id;
    return {mode:boss?'boss' as const:'adventure' as const,id:seed.id,deckId:seed.id,stage:seed.stage,
      playerUnlockIndex:(boss?stage.end_owned_count:stage.start_owned_count)-133,aiLevel:seed.ai_level,seed:0};
  });
  return [...adventureTickets,...arena.decks.map(seed=>{
    const level=dawnStages[Math.min(dawnStages.length-1,seed.snapshot_after_stage)].arena_rank_start_completed;
    return {mode:'arena' as const,id:seed.id,deckId:arenaSlot(seed.id),stage:Math.min(dawnStages.length,seed.snapshot_after_stage+1),
      playerUnlockIndex:seed.owned_count-133,aiLevel:1+Math.floor(14*level/24),seed:0};
  })];
}
