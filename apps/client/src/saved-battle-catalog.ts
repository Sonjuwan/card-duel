import previousCards from '../../../data/cards/v0.31.0.json' with {type:'json'};
import neutralRestorationCards from '../../../data/cards/v0.32.0.json' with {type:'json'};
import type {Catalog,SpellCard} from '../../../packages/engine/src/index.ts';

// Hash of the published v0.371.0 card array, used only for games already underway.
export const PREVIOUS_CARD_HASH='56face8cfc2684a0b13618c4870a1159bae8d43c1c4201794cc858556f7e1662';
export const NEUTRAL_RESTORATION_CARD_HASH='b77e847ea1b30c93cb361c70f34e3cc77080a655fe9bb33d645fee356006d613';
export const COMPATIBLE_CARD_HASHES=[NEUTRAL_RESTORATION_CARD_HASH,PREVIOUS_CARD_HASH] as const;
const previous=Object.fromEntries(previousCards.map(card=>[card.id,card])) as Catalog;
const neutralRestoration=Object.fromEntries(neutralRestorationCards.map(card=>[card.id,card])) as Catalog;

export function canResumeCardVersion(saved:string,current:string):boolean {
  return saved===current||COMPATIBLE_CARD_HASHES.some(hash=>hash===saved);
}

export function savedBattleCatalog(base:Catalog,hash:string):Catalog {
  if(hash===NEUTRAL_RESTORATION_CARD_HASH)return {...base,...neutralRestoration};
  if(hash!==PREVIOUS_CARD_HASH)return base;
  const cannon=base.pirate_trial_deck_cannon as SpellCard|undefined;
  return {...base,...previous,...(cannon?{[cannon.id]:{...cannon,targetRule:'enemyMinion' as const,
    description:'적 하수인 하나를 지정합니다. 지연 +1: 그 하수인에게 피해를 5 줍니다.'}}:{})};
}
