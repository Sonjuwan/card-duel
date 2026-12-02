import type {Card,Catalog,Minion} from '../../../packages/engine/src/index.ts';

export function activeSpellPower(board:readonly Minion[],catalog:Catalog){
  let bonus=0,multiplier=1;
  for(const unit of board){
    const card=catalog[unit.cardId];
    if(unit.silenced||unit.health<=0||card?.kind!=='minion')continue;
    bonus+=(card.spellDamage??0)+(unit.bonusSpellDamage??0);
    multiplier*=card.spellAndPowerMultiplier??1;
  }
  return {bonus,multiplier};
}

const damageEffects=new Set([
  'damage','damageDistinct','damageSplash','damageFromHeroAttack','missiles',
  'weaponBurst','sacrificeBlast','drawCostDamage','damageFrozen','doubleDamage',
]);

export function spellPowerCue(card:Card,bonus:number,multiplier=1){
  if(card.kind!=='spell'||bonus<=0)return undefined;
  const effects=[...(card.effects??[]),...card.choices?.flatMap(choice=>choice.effects)??[]];
  if(!effects.some(effect=>damageEffects.has(effect.kind)))return undefined;
  const damage=effects.filter(effect=>damageEffects.has(effect.kind));
  const effect=damage[0];
  // Report only the deterministic printed damage per recipient. Random targets,
  // conditional quantities and alternate modes remain marker-only.
  if(card.choices?.length||damage.length!==1||effect.kind!=='damage'||
    !['chosen','enemyHero','enemyMinions','enemyCharacters','allMinions','allCharacters'].includes(effect.target)||
    Object.keys(effect).some(key=>!['kind','target','amount'].includes(key)))return {bonus};
  return {bonus,effective:(effect.amount+bonus)*multiplier};
}
