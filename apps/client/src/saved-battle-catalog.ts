import previousCards from '../../../data/cards/v0.31.0.json' with {type:'json'};
import neutralRestorationCards from '../../../data/cards/v0.32.0.json' with {type:'json'};
import classRestorationCards from '../../../data/cards/v0.33.0.json' with {type:'json'};
import beforeJourneyCards from '../../../data/cards/v0.35.0.json' with {type:'json'};
import {PIRATE_CARDS,PIRATE_TOKENS} from '../../../packages/engine/src/pirate-cards.ts';
import {HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import type {Catalog,MinionCard,SpellCard} from '../../../packages/engine/src/index.ts';

// Hash of the published v0.371.0 card array, used only for games already underway.
export const PREVIOUS_CARD_HASH='56face8cfc2684a0b13618c4870a1159bae8d43c1c4201794cc858556f7e1662';
export const NEUTRAL_RESTORATION_CARD_HASH='b77e847ea1b30c93cb361c70f34e3cc77080a655fe9bb33d645fee356006d613';
export const CLASS_RESTORATION_CARD_HASH='25e26425f6497d6506f2a219fcfe97155d8b938d13cdde6aeacee4ddf3e661b2';
export const PRIEST_PLACEMENT_PREVIOUS_HASH='e2638b4490fb89dc3977b18a583d7c3f7f570c3b7cf0f4b1fb4cb62cef49db5b';
export const BEFORE_JOURNEY_CARD_HASH='5b2b49120a02c3112e68e336acbd498f1576be3eebe24949d658dd8381009a3a';
export const BEFORE_COST_RARITY_HASH='bea9c0829cbc2da47a542ad31b38ca2cf3ffd4a49924458ffe37deaf03eab1c8';
export const BEFORE_REGIONAL_PLACEMENT_HASH='1d6a813abe11f7cf91c3224147f9bf4484124823c25717007445d25de9243431';
export const BEFORE_REGIONAL_BALANCE_HASH='88bca65824f579686ab413c2d222c5acd351a391ebb3e2c7878db87b8f885d79';
export const BEFORE_JOURNEY_REGIONAL_HASH='aff7bddb40a18f6951a41effbcb9f6c00f4d15e71de87cce700d3ba468a423c1';
export const COMPATIBLE_CARD_HASHES=[BEFORE_JOURNEY_CARD_HASH,PRIEST_PLACEMENT_PREVIOUS_HASH,CLASS_RESTORATION_CARD_HASH,NEUTRAL_RESTORATION_CARD_HASH,PREVIOUS_CARD_HASH] as const;
const beforeJourneySpells=Object.fromEntries(beforeJourneyCards.filter(card=>card.id==='totem_resilience'||card.id==='shadow_lance').map(card=>[card.id,card])) as Catalog;
const {endTurn:_,...flameTotem}=HERO_TOKENS.find(card=>card.id==='__flame_totem')!;
export const previousFlameTotem:MinionCard={...flameTotem,attack:1,health:1,description:''};
const classRestoration=Object.fromEntries(classRestorationCards.map(card=>[card.id,card])) as Catalog;
const priorPirates=Object.fromEntries([...PIRATE_CARDS,...PIRATE_TOKENS].map(card=>[card.id,card]));
const previous=Object.fromEntries(previousCards.map(card=>[card.id,card])) as Catalog;
const neutralRestoration=Object.fromEntries(neutralRestorationCards.map(card=>[card.id,card])) as Catalog;

export function canResumeCardVersion(saved:string,current:string):boolean {
  return saved===current||COMPATIBLE_CARD_HASHES.some(hash=>hash===saved);
}

export function savedBattleCatalog(base:Catalog,hash:string):Catalog {
  if(!COMPATIBLE_CARD_HASHES.some(old=>old===hash))return base;
  const beforeJourney:Catalog={...base,...beforeJourneySpells,__flame_totem:previousFlameTotem};
  if(hash===BEFORE_JOURNEY_CARD_HASH)return beforeJourney;
  if(hash===PRIEST_PLACEMENT_PREVIOUS_HASH){
    const projection=beforeJourney.mental_glimpse,silence=beforeJourney.silencing_rune;
    return projection?.kind==='spell'&&silence?.kind==='spell'?{...beforeJourney,
      mental_glimpse:{...projection,rarity:'basic'},silencing_rune:{...silence,rarity:'common'}}:beforeJourney;
  }
  const legacy:Catalog={...beforeJourney,...(beforeJourney.pirate_trial_boarding_crew?priorPirates:{})};
  // The marker also gates histories and events introduced with card v0.34.
  delete legacy.requiem_soul;delete legacy.twin_flame_elemental;delete legacy.rift_lord_imp;
  if(hash===CLASS_RESTORATION_CARD_HASH)return {...legacy,...classRestoration};
  if(hash===NEUTRAL_RESTORATION_CARD_HASH)return {...legacy,...neutralRestoration};
  const cannon=legacy.pirate_trial_deck_cannon as SpellCard|undefined;
  return {...legacy,...previous,...(cannon?{[cannon.id]:{...cannon,targetRule:'enemyMinion' as const,
    description:'적 하수인 하나를 지정합니다. 지연 +1: 그 하수인에게 피해를 5 줍니다.'}}:{})};
}
