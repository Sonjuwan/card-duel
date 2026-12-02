import type {Card,Effect} from './engine/src/index.ts';

function effectMotion(effect:Effect):string {
  const target='target' in effect?effect.target:'';
  if(/(?:Minions|Characters)$/.test(target)||['damageSplash','brawl','damageDistinct'].includes(effect.kind))return 'area';
  if(effect.kind==='missiles')return 'volley';
  if(['damage','freeze','damageCost','damageByArmor','damageByAttack'].includes(effect.kind))return 'projectile';
  if(/transform|silence|shield|destroy|bounce/i.test(effect.kind))return 'alteration';
  if(/heal|buff|armor|attack|protect|keyword/i.test(effect.kind))return 'blessing';
  if(/draw|searchDeck|discover|addCard|copy|shuffle/i.test(effect.kind))return 'draw';
  if(/summon|resurrect/i.test(effect.kind))return 'summon';
  if(/mana|crystal|overload|cost/i.test(effect.kind))return 'mana';
  if(/delay|schedule|reserve/i.test(effect.kind))return 'delayed';
  return 'ritual';
}

export function spellMotion(card:Card,choice?:number):string {
  if(card.kind==='secret'||card.kind==='coin')return card.kind;
  if(card.kind!=='spell')return 'ritual';
  const effects=(choice===undefined?undefined:card.choices?.[choice]?.effects)??card.effects??[];
  const motions=effects.map(effectMotion);
  return ['volley','area','projectile','alteration','blessing','draw','summon','mana','delayed','ritual']
    .find(motion=>motions.includes(motion))??'ritual';
}
