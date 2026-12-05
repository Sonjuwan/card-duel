import {createCatalog,HERO_TOKENS} from '../engine/src/index.ts';
import type {Catalog,Deck,GameSeatOptions,HeroPower} from '../engine/src/index.ts';
import {dawnOpponentDeck,dawnDeckPool,validateDawnPlayerDeck} from './decks.ts';
import {dawnCrossroads,dawnStages} from './design.ts';
import {dawnExclusiveDefinitions} from './exclusive-cards.ts';
import {dawnTokenDefinitions} from './tokens.ts';
import {isDawnArena} from './progress.ts';
import type {DawnBattle} from './progress.ts';

const bossPowers:Readonly<Partial<Record<number,HeroPower>>>={
  6:{name:'왕립 검술',cost:2,effects:[{kind:'heroAttack',amount:2},{kind:'armor',amount:1}]},
  7:{name:'길드 단검',cost:2,effects:[{kind:'equip',cardId:'adv_base_s07_dagger',attack:2,durability:2}]},
  8:{name:'비전 일격',cost:2,targetRule:'anyCharacter',effects:[{kind:'damage',target:'chosen',amount:2}]},
  9:{name:'왕실 소집',cost:2,effects:[{kind:'summon',cardId:'adv_base_s09_t2',count:1}]},
  10:{name:'금단의 서약',cost:2,effects:[{kind:'draw',amount:1},{kind:'damage',target:'friendlyHero',amount:1}]},
  11:{name:'성소 토템 소환',cost:2,effects:[{kind:'summonUniqueRandom',cardIds:HERO_TOKENS.filter(c=>c.tribe==='totem').map(c=>c.id),buff:{attack:2,health:1}}]},
  12:{name:'고룡의 무장',cost:2,effects:[{kind:'heroAttack',amount:2},{kind:'armor',amount:3}]},
  13:{name:'관문의 결의',cost:2,effects:[{kind:'draw',amount:1},{kind:'armor',amount:2}]},
};
const baseCatalogs=new WeakMap<Catalog,Map<number,Catalog>>();
/** Normal catalogs remain immutable and shared. Extra cards exist only inside
 * battles for their own stage, so arena and legacy play cannot see them. */
export function dawnMatchCatalog(catalog:Catalog,battle:DawnBattle):Catalog{
  if(isDawnArena(battle.mode))return catalog;
  let stages=baseCatalogs.get(catalog);
  if(!stages){stages=new Map();baseCatalogs.set(catalog,stages);}
  const cached=stages.get(battle.stage);
  if(cached)return cached;
  const raw=Object.values(catalog).filter(card=>card.kind!=='coin'&&!card.id.startsWith('__'));
  const additions=[...dawnExclusiveDefinitions(battle.stage),...dawnTokenDefinitions(battle.stage)];
  const merged={...createCatalog([...raw,...additions]),...Object.fromEntries(HERO_TOKENS.map(token=>[token.id,token]))};
  stages.set(battle.stage,merged);
  return merged;
}
export function dawnMatchSetup(catalog:Catalog,battle:DawnBattle,deck:Deck,projectionUnlocked?:boolean){
  const stage=dawnStages[battle.stage-1];
  if(!stage)throw new Error('잘못된 모험 지역');
  validateDawnPlayerDeck(deck,catalog,battle.playerUnlockIndex,projectionUnlocked);
  const {deck:opponent,exclusiveIds}=dawnOpponentDeck(battle,catalog);
  const playerPool=dawnDeckPool(battle.playerUnlockIndex,catalog);
  const opponentPool=isDawnArena(battle.mode)?dawnDeckPool(battle.playerUnlockIndex,battle.opponentRevision===3?catalog:undefined):dawnDeckPool(
    (battle.mode==='boss'?stage.end_owned_count:stage.start_owned_count)-dawnCrossroads.initial_cards.length);
  const seats:[GameSeatOptions,GameSeatOptions]=[
    {generationPool:playerPool},
    {generationPool:opponentPool,exclusiveDeckIds:exclusiveIds,
      ...(battle.mode==='boss'?{startingHealth:stage.boss.health,power:bossPowers[stage.id]&&{...bossPowers[stage.id]!,description:stage.boss.hero_power}}:{})},
  ];
  return {catalog:dawnMatchCatalog(catalog,battle),opponent,seats};
}
