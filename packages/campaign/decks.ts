import adventure from '../../data/designs/dawn-crossroads/03-adventure-deck-seeds.json' with {type:'json'};
import arena from '../../data/designs/dawn-crossroads/04-arena-deck-seeds.json' with {type:'json'};
import updates from '../../data/designs/dawn-crossroads/07-arena-prefix-updates.json' with {type:'json'};
import exclusive from '../../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import {HERO_CLASSES,maxCardCopies,validateDeck} from '../engine/src/index.ts';
import type {Catalog,Deck,HeroClass} from '../engine/src/index.ts';
import {dawnCrossroads,dawnRewardIds,dawnStages} from './design.ts';
import {isDawnArena} from './progress.ts';
import type {DawnBattle} from './progress.ts';
import {requireRule} from '../engine/src/rules.ts';
import {PIRATE_BASIC_IDS} from '../engine/src/pirate-cards.ts';
import {dawnIntroDeck} from './intro-decks.ts';
import {hasDawnOpponentTuning} from './opponent-ai.ts';

type SeedDeck={id:string;class:string;cards:Record<string,number>};
const classIds=new Map(dawnCrossroads.classes.map((name,index)=>[name,HERO_CLASSES[index]]));
const journeyCards=[...dawnCrossroads.initial_cards,...dawnRewardIds];
const originalIds=new Set(dawnRewardIds);
const regionalOriginals:ReadonlyArray<readonly string[]>=[
  ['young_hawk','scarred_rager','harvest_golem','courier','harsh_sergeant'],
  ['jungle_cat','pack_wolf','jungle_tiger','silent_owl'],
  ['tide_caller','cold_seer','murloc_warleader'],
  ['venom_snake','jungle_tiger','ancient_of_war'],
  ['iron_dwarf','banner_captain','master_smith','crowd_recruiter'],
  ['scarred_rager','silver_champion','venture_merc'],
  ['night_cat','silent_owl','raven_assassin'],
  ['mana_addict','violet_teacher','ancient_mage'],
  ['silver_squire','sun_protector','sun_walker','banner_captain'],
  ['plague_gnome','battle_watcher','cult_master'],
  ['wisp','frost_elemental','wind_harpy'],
  ['faerie_drake','twilight_drake','azure_drake','frost_elemental'],
  ['stone_warden','sun_walker','big_game_hunter'],
];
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
export function dawnDeckPool(unlockIndex:number,catalog?:Catalog):string[]{
  if(!Number.isInteger(unlockIndex)||unlockIndex<0||unlockIndex>dawnRewardIds.length)throw new Error('잘못된 카드 해금 범위');
  return [...journeyCards.slice(0,dawnCrossroads.initial_cards.length+unlockIndex),...dawnPirateOwnedIds(catalog)];
}
export function dawnPlayerPool(unlockIndex:number,catalog:Catalog,projectionUnlocked?:boolean):string[]{
  const pool=new Set(dawnDeckPool(unlockIndex,catalog));
  if(catalog.silencing_rune?.kind==='spell'&&catalog.silencing_rune.rarity==='basic')pool.add('silencing_rune');
  if(projectionUnlocked===false)pool.delete('mental_glimpse');
  return [...pool];
}
export function validateDawnPlayerDeck(deck:Deck,catalog:Catalog,unlockIndex:number,projectionUnlocked?:boolean):void{
  validateDeck(deck,catalog);
  const allowed=new Set(dawnPlayerPool(unlockIndex,catalog,projectionUnlocked));
  if(deck.cards.some(id=>!allowed.has(id)))throw new Error('여명의 길목에서 아직 사용할 수 없는 카드입니다.');
}

/** Resolve a frozen battle ticket to its exact design candidate. Arena cards
 * are recalculated from that ticket's ownership, never the latest ownership. */
function pirateBasicIds(catalog?:Catalog):readonly string[]{
  if(!catalog?.pirate_trial_grappling_hooks)return [];
  if(catalog.pirate_trial_grappling_hooks.kind!=='secret')return PIRATE_BASIC_IDS;
  return PIRATE_BASIC_IDS.map(id=>id==='pirate_trial_sea_supplies'?'pirate_trial_loot_giant':id);
}
// Keep formerly unlocked cards valid in existing campaign decks.
export function dawnPirateOwnedIds(catalog?:Catalog):string[]{
  return [...new Set([...pirateBasicIds(catalog),...PIRATE_BASIC_IDS])].filter(id=>catalog?.[id]);
}
function pirateOpponent(deck:Deck,catalog:Catalog,offset:number):Deck{
  const options=pirateBasicIds(catalog).filter(id=>catalog[id]);
  requireRule(options.length===PIRATE_BASIC_IDS.length,'해적 기본 카드가 누락되었습니다.');
  const replacements=[...options.slice(offset),...options.slice(0,offset)].flatMap(id=>[id,id]);
  let next=0;
  const cards=deck.cards.map(id=>{
    const card=catalog[id];
    return card&&card.kind!=='coin'&&card.class==='rogue'?replacements[next++]:id;
  });
  requireRule(cards.every(Boolean),'해적 덱 교체 카드가 부족합니다.');
  return {heroClass:'pirate',cards};
}
export function dawnOpponentDeck(battle:DawnBattle,catalog:Catalog):{id:string;deck:Deck;exclusiveIds:string[]}{
  const {mode,stage,playerUnlockIndex,deckId}=battle;
  if(isDawnArena(mode)){
    const seed=arenaSeed(playerUnlockIndex,deckId);
    const base=namedDeck(seed);
    const deck=battle.opponentRevision===3?pirateOpponent(base,catalog,battle.seed%PIRATE_BASIC_IDS.length):base;
    validateDawnPlayerDeck(deck,catalog,playerUnlockIndex);
    return {id:seed.id,deck,exclusiveIds:[]};
  }
  const data=dawnStages[stage-1],seed=namedAdventureDecks.get(deckId);
  if(!data||!seed||seed.stage!==stage||(seed.id===data.boss.deck_id)!==(mode==='boss'))throw new Error('이 지역에서 사용할 수 없는 모험 후보입니다.');
  const allowedExclusive=new Set(mode==='boss'?[...data.op_card_ids,...data.boss_card_ids]:data.op_card_ids);
  const limit=mode==='boss'?data.end_owned_count:data.start_owned_count;
  const pool=new Set(journeyCards.slice(0,limit));
  const original=namedDeck(seed);
  const tuned=mode!=='boss'&&(battle.opponentRevision===1||(battle.opponentRevision===2||battle.opponentRevision===3)&&hasDawnOpponentTuning(stage));
  const base=tuned?dawnIntroDeck(original,catalog,stage,pool):original;
  const themes=regionalOriginals[stage-1];
  if(battle.opponentRevision===2||battle.opponentRevision===3){
    for(const id of themes)if(originalIds.has(id))pool.add(id);
    if(seed.id==='adv_s09_boss')pool.add('sword_of_justice');
  }
  const themed=(battle.opponentRevision===2||battle.opponentRevision===3)?stageOriginals(base,catalog,stage,seed.id,themes):base;
  const deck=battle.opponentRevision===3?pirateOpponent(themed,catalog,battle.seed%PIRATE_BASIC_IDS.length):themed;
  if(battle.opponentRevision===3)for(const id of pirateBasicIds(catalog))pool.add(id);
  const special=deck.cards.filter(id=>exclusiveCards.has(id));
  if(deck.cards.length!==30||special.some(id=>!allowedExclusive.has(id))||
    special.length!==(mode==='boss'?data.boss_ai_op_copies:data.ordinary_ai_op_copies)||
    deck.cards.some(id=>!allowedExclusive.has(id)&&(!pool.has(id)||!ordinaryCard(catalog,id,deck.heroClass))))throw new Error('이 모험 후보에 사용할 수 없는 카드가 있습니다.');
  if(mode==='boss'&&!data.boss_card_ids.every(id=>special.filter(card=>card===id).length===2))throw new Error('보스 전용 카드가 정확하지 않습니다.');
  return {id:seed.id,deck,exclusiveIds:special};
}
function stageOriginals(deck:Deck,catalog:Catalog,stage:number,deckId:string,themes:readonly string[]):Deck{
  const cards=[...deck.cards];
  const counts=new Map<string,number>();
  for(const id of cards)counts.set(id,(counts.get(id)??0)+1);
  let featured=0;
  for(const id of themes){
    const card=catalog[id];
    if(!card||card.kind==='coin'||!originalIds.has(id)||!ordinaryCard(catalog,id,deck.heroClass)||(counts.get(id)??0)>=maxCardCopies(card))continue;
    const at=cards.findIndex(old=>{
      const current=catalog[old];
      return current&&current.kind!=='coin'&&current.rarity==='basic'&&!themes.includes(old)&&current.kind===card.kind&&current.cost===card.cost&&
        (current.class===card.class||current.class==='neutral'&&card.class===deck.heroClass);
    });
    if(at<0)continue;
    cards[at]=id;
    counts.set(id,(counts.get(id)??0)+1);
    if(++featured>=(stage===1?2:1))break;
  }
  if(deckId==='adv_s09_boss'&&catalog.sword_of_justice&&!cards.includes('sword_of_justice')){
    const at=cards.indexOf('arena_master');
    if(at>=0)cards[at]='sword_of_justice';
  }
  return {...deck,cards};
}

function ordinaryCard(catalog:Catalog,id:string,heroClass:HeroClass):boolean{
  const card=catalog[id];
  return Boolean(card)&&card.kind!=='coin'&&card.collectible!==false&&(card.class==='neutral'||card.class===heroClass);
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
