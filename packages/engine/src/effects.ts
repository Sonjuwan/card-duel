import { boardSize, insertBoardMinion, markPirateTrialDeath, removeBoardMinions } from './pirate-trial.ts';
import {clearMortal,emitCombat,markMortal,observedSummon,observingCombat} from './combat-observation.ts';
import type {CombatCause,CombatSource} from './combat-observation.ts';
import type { Card, Catalog, CardInstance, Effect, EffectCondition, GameState, Keyword, Minion, Player, PlayerId, Selector, TargetRule, Tribe } from './types.ts';
import { emitVisual, emitVisualBoundary, withVisualCause, log, RULES, TRIBES, integer, other, random, record, requireRule, validPlayer } from './rules.ts';
import {currentCost} from './costs.ts';
import {deployedTypes} from './deployment.ts';
import {unknownEffectFields,unknownConditionFields} from './card-schema.ts';

import {originalOps} from './types.ts';
import {resolveOriginal,triggerSacrifice,abilitySources} from './original.ts';
export const TARGET_RULES = ['friendlyRecruitMinion','friendlyTotemMinion','enemyFrozenMinion','anyCharacter','enemyCharacter','friendlyCharacter','anyHero','anyMinion','enemyMinion','friendlyMinion','damagedMinion','enemyDamagedMinion','undamagedMinion','lowAttackEnemyMinion','highAttackEnemyMinion','lowAttackMinion','highAttackMinion','friendlyBeastMinion','demonMinion','attackAtLeast7Minion','enemyAttackAtMost2Minion','murlocMinion','tauntMinion','enemyTauntMinion','enemyUndamagedMinion','friendlyMechMinion','friendlyTauntOrMechMinion','friendlyLargeMechMinion','friendlyDemonOrUndeadMinion','enemyGiantMinion','enemyWeakPointMinion','enemyHighAttackMinion','enemyMurlocMinion','friendlySmallMinion','friendlyLargeMinion','friendlyDamagedMinion','friendlyAdjacentMinion'] as const;
export const KEYWORDS = ['taunt','charge','rush','divineShield','windfury','stealth','poisonous','lifesteal'] as const;
const SELECTORS: readonly Selector[] = ['chosen','self','friendlyHero','enemyHero','friendlyMinions','damagedFriendlyMinions','enemyMinions','damagedEnemyMinions','allMinions','otherMinions','allCharacters','friendlyCharacters','enemyCharacters','otherCharacters','randomEnemy','randomCharacter','randomFriendlyMinion','randomOtherFriendlyMinion','randomDamagedFriendlyCharacter','randomEnemyMinion','eventTarget','eventAttacker','adjacent','chosenAndAdjacent','randomLowAttackEnemyMinion','otherFriendlyMinions','randomMinion','randomOtherMinion','randomDamagedCharacter','damagedOtherFriendlyMinions','lowestDamagedFriendlyCharacter','lowestOtherFriendlyMinion','lowestFriendlyMinion','damagedOtherMinions','highestEnemyMinion','adjacentToChosen','lowestAttackEnemyMinion','strictLowestHealthHero'];
/** A transient death-wave snapshot: each original board slot remembers its replacements. */
export interface DeathSlot { minion:Minion; replacements:Minion[] }
export interface DeathPlacement { slots:DeathSlot[]; index:number }
export type Character = { kind:'hero'; player:PlayerId } | { kind:'minion'; player:PlayerId; minion:Minion; deathPlacement?:DeathPlacement };
export interface EffectContext { owner: PlayerId; lifesteal?:boolean; combatSource?:CombatSource; chosen?: Character; secondChosen?: Character; chosenTargets?:Character[]; source?: Character; eventTarget?: Character; eventAttacker?: Character; spellDamage?: number; spellPowerMultiplier?:number; eventCardId?:string; eventOwner?:PlayerId; canceled?: boolean; comboActive?:boolean; redirected?:Character; eventDamage?:number; eventAmount?:number; partCopy?:{used:boolean;forbidden:boolean}; noDelayedReturn?:boolean; spellHits?:Set<PlayerId> }
export interface EffectOps {
  /** Damage after prevention, including armor loss and overkill. */
  damage(target:Character, amount:number,cause?:CombatCause,combat?:boolean):number;
  heal(target:Character,amount:number,source?:PlayerId):void;
  draw(owner:PlayerId,source?:PlayerId):void;
  drawCard(owner:PlayerId):string|undefined;
  summon(owner:PlayerId, cardId:string,card?:import('./types.ts').CardInstance,position?:number,source?:PlayerId,observe?:boolean):Minion|undefined;
  copyMinionAsOne(owner:PlayerId,subject:Minion,zone:'hand'|'board'):void;
  deathPlacement(minion:Minion):DeathPlacement|undefined;
  addCard(owner:PlayerId,cardId:string,noPartRecursion?:boolean,discount?:number,noDelayedReturn?:boolean):void;
  armor(owner:PlayerId,amount:number):void;
  weaponEquipped(owner:PlayerId):void;
  overload(owner:PlayerId):void;
  settle():void;
  fight?(attacker:Character,defender:Character):void;
}
export function hasKeyword(m:Minion, keyword:string):boolean { return (keyword==='windfury'&&m.auraWindfury===true)||(keyword==='charge'&&(m.auraCharge===true||m.temporaryCharge===true))||(keyword==='rush'&&(m.auraRush===true||m.temporaryRush===true))||(keyword==='stealth'&&m.stealthUntilStartOf!==undefined)||(m.keywords?.some(k=>k===keyword) ?? false); }
export function hasDeathrattle(s:GameState,m:Minion):boolean {
  const card=s.catalog[m.cardId];
  return !!(card.kind==='minion'&&!m.silenced&&(card.deathrattle?.length)||m.deathrattleSummons?.length||m.deathrattleAttackSummons?.length);
}
export function isPart(card:Card):boolean {return card.kind==='spell'&&card.part===true;}
export function canAttackHeroOnEntry(m:Minion, turn:number):boolean {
  if(m.temporaryWindfury?.turn===turn&&m.temporaryWindfury.minionsOnlyOnSecondAttack!==false&&(m.attacksMadeThisTurn??0)>0)return false;
  return m.summonedTurn!==turn||m.returnController!==undefined||!hasKeyword(m,'rush')||hasKeyword(m,'charge');
}
export function minions(s:GameState, player:PlayerId):Character[] {
  return s.players[player].board.filter(m=>m.health>0).map(minion=>({kind:'minion',player,minion}));
}
export function hero(player:PlayerId):Character { return {kind:'hero',player}; }
export function lookupTarget(s:GameState, owner:PlayerId, target:unknown):Character {
  requireRule(record(target),'잘못된 대상');
  if(target.kind==='hero') { requireRule(target.player===undefined || validPlayer(target.player),'잘못된 영웅 대상'); return hero(target.player ?? other(owner)); }
  requireRule(target.kind==='minion','잘못된 대상');
  const found=[...minions(s,0),...minions(s,1)].find(c=>c.kind==='minion' && c.minion.instanceId===target.instanceId);
  requireRule(found,'존재하지 않는 하수인 대상'); return found;
}
export function targetMatchesRule(rule:TargetRule,owner:PlayerId,targetOwner:PlayerId,m?:Minion,catalog?:Catalog,spellOrPower=false,heroForm?:'jaraxxus'):boolean {
  if(m&&spellOrPower&&!m.silenced){const d=catalog?.[m.cardId];if(d?.kind==='minion'&&d.untargetableBySpells)return false;}
  if(m && targetOwner!==owner && (hasKeyword(m,'stealth')||m.immuneThisTurn)) return false;
  if(rule.endsWith('Minion') && !m) return rule==='demonMinion'&&heroForm==='jaraxxus';
  if(rule==='anyHero'&&m)return false;
  if((rule.startsWith('enemy')||rule==='lowAttackEnemyMinion'||rule==='highAttackEnemyMinion') && targetOwner===owner) return false;
  if(rule.startsWith('friendly') && targetOwner!==owner) return false;
  if(m){
    if((rule==='tauntMinion'||rule==='enemyTauntMinion')&&!hasKeyword(m,'taunt'))return false;
    if(rule==='friendlyRecruitMinion'&&m.cardId!=='__squire')return false;
    if(rule==='friendlyTotemMinion'){const card=catalog?.[m.cardId];if(card?.kind!=='minion'||card.tribe!=='totem')return false;}
    if(rule==='enemyFrozenMinion'&&m.frozenThroughTurn===undefined)return false;
    if(rule==='friendlyBeastMinion'||rule==='demonMinion'){
      const c=catalog?.[m.cardId];if(c?.kind!=='minion'||c.tribe!==(rule==='friendlyBeastMinion'?'beast':'demon'))return false;
    }
    if((rule==='damagedMinion'||rule==='enemyDamagedMinion'||rule==='friendlyDamagedMinion')&&m.health>=m.maxHealth)return false;
    if((rule==='undamagedMinion'||rule==='enemyUndamagedMinion')&&m.health<m.maxHealth)return false;
    if((rule==='lowAttackEnemyMinion'||rule==='lowAttackMinion')&&m.attack>3)return false;
    if((rule==='highAttackEnemyMinion'||rule==='highAttackMinion')&&m.attack<5)return false;
    if(rule==='attackAtLeast7Minion'&&m.attack<7)return false;
    if(rule==='enemyAttackAtMost2Minion'&&m.attack>2)return false;
    if(rule==='friendlyMechMinion'||rule==='friendlyTauntOrMechMinion'||rule==='friendlyLargeMechMinion'){const d=catalog?.[m.cardId];if((d?.kind!=='minion'||d.tribe!=='mech')&&!(rule==='friendlyTauntOrMechMinion'&&hasKeyword(m,'taunt')))return false;}
    if(rule==='friendlySmallMinion'&&(catalog?.[m.cardId]?.cost??0)>3)return false;
    if(rule==='friendlyLargeMinion'&&(catalog?.[m.cardId]?.cost??0)<6)return false;
    if(rule==='enemyHighAttackMinion'&&m.attack<7)return false;
    if(rule==='enemyGiantMinion'&&(catalog?.[m.cardId]?.cost??0)<6&&m.attack<6)return false;
    if(rule==='enemyWeakPointMinion'&&m.attack>(m.health<m.maxHealth?3:2))return false;
    if(rule==='friendlyDemonOrUndeadMinion'){const d=catalog?.[m.cardId];if(d?.kind!=='minion'||d.tribe!=='demon'&&d.tribe!=='undead')return false;}
    if(rule==='friendlyLargeMechMinion'&&(catalog?.[m.cardId]?.cost??0)<5)return false;
    if(rule==='murlocMinion'||rule==='enemyMurlocMinion'){const d=catalog?.[m.cardId];if(d?.kind!=='minion'||d.tribe!=='murloc')return false;}
  }
  return true;
}
export function spellSelectsTwoTargets(card:Card,choice?:number):boolean{
  if(card.kind!=='spell')return false;
  if(card.id==='pirate_trial_grappling_hooks')return true;
  const effects=choice===undefined?card.effects:card.choices?.[choice]?.effects;
  return effects?.some(e=>e.kind==='original'&&(e.op==='exchangeHealth'||e.op==='doubleSacrifice')||e.kind==='damageSplit'&&e.second!=='random')??false;
}
export function spellAllowsSingleTarget(card:Card,choice?:number):boolean{
  if(card.kind!=='spell')return false;
  const effects=choice===undefined?card.effects:card.choices?.[choice]?.effects;
  return effects?.some(e=>e.kind==='damageSplit'&&e.second==='optionalChosen')??false;
}
export function effectiveTargetRule(card:Card,comboActive:boolean,choiceIndex?:number,history?:{player:Pick<Player,'undeadDiedOwnTurn'|'undeadDiedOpponentTurn'>;turn:number}):TargetRule|undefined{
  if(card.kind!=='spell'&&card.kind!=='minion'&&card.kind!=='weapon')return;
  const choice=card.kind==='weapon'||choiceIndex===undefined?undefined:card.choices?.[choiceIndex];
  const effects=choice?.effects??(card.kind==='spell'?card.effects:card.battlecry)??[];
  const targeted=effects.filter(e=>'target' in e&&e.target==='chosen');
  if(!comboActive&&targeted.length>0&&targeted.every(e=>e.condition?.kind==='combo'))return;
  if(card.kind==='minion'&&card.controlAfterUndeadDeath&&history&&(history.player.undeadDiedOwnTurn===history.turn||history.player.undeadDiedOpponentTurn===history.turn-1))return 'lowAttackEnemyMinion';
  if(comboActive&&card.kind==='spell'&&targeted.length>0&&targeted.every(e=>e.condition?.kind==='not'&&e.condition.condition.kind==='combo'))return;
  return choice?.targetRule??card.targetRule;
}
function legalTarget(s:GameState,c:Character, owner:PlayerId, rule:TargetRule,spellOrPower=false):boolean{return !(c.kind==='hero'&&c.player!==owner&&s.players[c.player].heroImmuneThisTurn)&&targetMatchesRule(rule,owner,c.player,c.kind==='minion'?c.minion:undefined,s.catalog,spellOrPower,c.kind==='hero'?s.players[c.player].heroForm:undefined);}
export function adjacentAt(board:readonly Minion[],position=board.length):Minion[] {
  return [board[position-1],board[position]].filter((m):m is Minion=>m!==undefined);
}
export function availableTargets(s:GameState, owner:PlayerId, rule:TargetRule,spellOrPower=false,position?:number):Character[] {
  return [hero(0),hero(1),...minions(s,0),...minions(s,1)].filter(c=>legalTarget(s,c,owner,rule,spellOrPower)
    &&(rule!=='friendlyAdjacentMinion'||c.kind==='minion'&&adjacentAt(s.players[owner].board,position).includes(c.minion)));
}
export function chooseTarget(s:GameState, owner:PlayerId, rule:TargetRule|undefined, target:unknown, optionalIfEmpty=false,spellOrPower=false,position?:number):Character|undefined {
  if(!rule) { requireRule(target===undefined,'대상 선택이 필요 없는 카드입니다.'); return; }
  if(target===undefined && optionalIfEmpty && availableTargets(s,owner,rule,spellOrPower,position).length===0) return;
  requireRule(target!==undefined,'효과 대상을 선택해야 합니다.');
  const c=lookupTarget(s,owner,target);
  requireRule(legalTarget(s,c,owner,rule,spellOrPower)&&(rule!=='friendlyAdjacentMinion'||c.kind==='minion'&&adjacentAt(s.players[owner].board,position).includes(c.minion)),'선택할 수 없는 효과 대상'); return c;
}
function validateCondition(condition:unknown,context:string,rule?:TargetRule,depth=0):void {
  requireRule(depth<=3&&record(condition),'잘못된 효과 조건');
  const fields=unknownConditionFields(condition);
  requireRule(!fields.length,'지원하지 않는 효과 조건 필드: '+fields.join(', '));
  const optionalInteger=(v:unknown,min:number,max:number)=>v===undefined||integer(v,min,max);
  const optionalBoolean=(v:unknown)=>v===undefined||typeof v==='boolean';
  const tribe=(v:unknown)=>TRIBES.some(t=>t===v);
  const keyword=(v:unknown)=>KEYWORDS.some(k=>k===v);
  const check=(ok:unknown)=>requireRule(ok,'잘못된 효과 조건');
  switch(condition.kind){
    case 'all':case 'any':{
      const items=condition.conditions;
      requireRule(Array.isArray(items)&&items.length>=2&&items.length<=4,'잘못된 복합 조건');
      for(const item of items)validateCondition(item,context,rule,depth+1);
      break;
    }
    case 'not':validateCondition(condition.condition,context,rule,depth+1);break;
    case 'friendlyTribe':check(tribe(condition.tribe)&&optionalInteger(condition.minCount,1,7));break;
    case 'combo':check(context==='spell'||context==='battlecry'||context==='weaponBattlecry');break;
    case 'chosenSurvived':check(rule?.endsWith('Minion'));break;
    case 'chosenDied':check(!!rule);break;
    case 'chosenFriendlyTribe':check(rule?.endsWith('Minion')&&tribe(condition.tribe)&&optionalBoolean(condition.negate));break;
    case 'chosenFrozen':check(!!rule&&optionalBoolean(condition.negate));break;
    case 'resonance':check(optionalInteger(condition.minTurns,1,RULES.maxTurns)&&optionalBoolean(condition.negate));break;
    case 'dragonHand':check(optionalBoolean(condition.negate));break;
    case 'eventTargetAttackAtMost':check(context==='event'&&integer(condition.amount,0,100));break;
    case 'chance':check(integer(condition.percent,0,100));break;
    case 'friendlyMinionAttackedThisTurn':check(context==='battlecry');break;
    case 'heroAttacked':check(optionalBoolean(condition.minionOnly));break;
    case 'undeadDeath':check(condition.when==='ownTurn'||condition.when==='previousOpponentTurn');break;
    case 'chosenSide':check(condition.side==='friendly'||condition.side==='enemy');break;
    case 'noChosen':case 'successfulBounce':check(!!rule);break;
    case 'sourceDidNotAttack':case 'sourceCombatDeath':check(context==='trigger');break;
    case 'eventTargetAlive':case 'eventFriendly':check(context==='event');break;
    case 'eventHadDeathrattle':check(context==='event');break;
    case 'eventTribe':check(context==='event'&&tribe(condition.tribe));break;
    case 'chosenTribe':check(tribe(condition.tribe));break;
    case 'chosenKeyword':check(keyword(condition.keyword));break;
    case 'hasSecret':case 'hasWeapon':case 'enemyWeapon':case 'chosenMinion':case 'chosenDamaged':break;
    case 'lockedMana':case 'spellsPlayed':case 'friendlyDeaths':check(integer(condition.minCount,1,100));break;
    case 'enemyMinionCount':check(integer(condition.minCount,1,7));break;
    case 'previousCards':case 'eventCost':case 'chosenAttack':case 'chosenCost':case 'chosenHealth':case 'chosenMaxHealth':case 'selfDamageHealth':case 'handSize':case 'heroHealThisTurn':case 'sourceAttack':case 'eventAmount':case 'lastHeal':
    case 'startingLargeCount':case 'enemyDeckCount':case 'lastSearch':case 'partMastery':case 'enemyDeaths':
      check(integer(condition.min,0,100));break;
    case 'tribeDiversity':{
      const tribes=condition.tribes;
      check(Array.isArray(tribes)&&tribes.length>=2&&tribes.every(tribe)&&new Set(tribes).size===tribes.length
        &&integer(condition.minEach,1,7)&&integer(condition.minTribes,1,tribes.length));break;
    }
    case 'deckCount':check(integer(condition.minCount,1,30)&&optionalInteger(condition.minCost,0,30)
      &&(condition.tribe===undefined||tribe(condition.tribe)));break;
    case 'boardCount':check(['friendlyMinions','otherFriendlyMinions','enemyMinions','damagedOtherFriendlyMinions'].some(k=>k===condition.target)
      &&integer(condition.minCount,1,7)&&optionalInteger(condition.minCost,0,30)
      &&(condition.tribe===undefined||tribe(condition.tribe))&&(condition.excludeTribe===undefined||tribe(condition.excludeTribe))
      &&(condition.keyword===undefined||keyword(condition.keyword)));break;
    default:check(false);
  }
}
export function validateEffects(raw:unknown, catalog:Catalog, context:'spell'|'battlecry'|'trigger'|'secret'|'event'|'weaponBattlecry'|'weapon', rule?:TargetRule):void {
  requireRule(Array.isArray(raw) && raw.length>0 && raw.length<=16,'효과 목록은 1~16개여야 합니다.');
  for(const e of raw){
    requireRule(record(e),'잘못된 효과 데이터');
    const unknown=unknownEffectFields(e);requireRule(!unknown.length,'지원하지 않는 효과 필드: '+unknown.join(', '));
    if((e.kind==='deployFromZone'||e.kind==='summonUniqueRandom')&&e.buff!==undefined){
      const buff=e.buff;
      requireRule(record(buff)&&integer(buff.attack,0,20)&&integer(buff.health,0,20),'잘못된 소환 강화');
    }
    if(e.kind==='summon')requireRule(e.temporaryCharge===undefined||e.temporaryCharge===true&&e.side!=='enemy','잘못된 임시 돌진');
    if(e.condition!==undefined)validateCondition(e.condition,context,rule);
    if(['copyMinionKeywords','damage','heal','healFull','deferredDestroy','buff','destroy','freeze','bind','silence','bounce','transform','giveKeyword','control','temporaryControl','setStats','temporaryAttack','temporaryCharge','temporaryRush','multiplyHealth','damageFromHeroAttack','grantDeathrattleSummon','temporaryStealth','betrayal','sacrificeBlast','attackToHealth','doubleAttack','drawOnAttack','removeStealth','drawCostDamage','swapStats','grantSpellDamage','damageFromArmor','immuneThisTurn','copyChosenMinion','copyMinionKeywords','buffer','spendArmorForHealth','buffFromEventAmount','reduceAttack','reduceAttackUntilSourceTurn','markPrey','limitedWindfury','copyPrintedStats','reducePermanentAttack','temporaryStats','awardArmorOnKill','consumeChosen'].some(k=>k===e.kind)) {
      requireRule(SELECTORS.some(t=>t===e.target),'지원하지 않는 대상 선택자');
      requireRule(!['chosen','chosenAndAdjacent'].some(t=>t===e.target)||!!rule,'chosen 효과에는 targetRule이 필요합니다.');
      requireRule(!['eventTarget','eventAttacker'].some(t=>t===e.target)||context==='secret'||context==='event','이벤트 대상은 비밀/이벤트 효과에만 사용 가능합니다.');
      requireRule(!['self','adjacent'].some(t=>t===e.target)||context==='battlecry'||context==='trigger'||context==='event','self/adjacent는 하수인 효과에만 사용 가능합니다.');
      requireRule(e.excludeTribe===undefined||TRIBES.some(t=>t===e.excludeTribe),'잘못된 제외 종족');
      requireRule(e.tribe===undefined||TRIBES.some(t=>t===e.tribe),'잘못된 종족 필터');
      for(const key of ['keywordFilter','excludeKeyword'])requireRule(e[key]===undefined||KEYWORDS.some(k=>k===e[key]),'잘못된 키워드 필터');
      requireRule((e.minCost===undefined||integer(e.minCost,0,30))&&(e.maxAttack===undefined||integer(e.maxAttack,0,100))&&(e.minHealth===undefined||integer(e.minHealth,1,100)),'잘못된 하수인 필터');
      if(e.kind==='damageFromArmor')requireRule((e.cap===undefined||integer(e.cap,1,100))&&(e.consume===undefined||typeof e.consume==='boolean'),'잘못된 방어도 피해 설정');
      if(e.kind==='grantSpellDamage')requireRule(integer(e.amount,1,10),'잘못된 부여 주문 공격력');
      if(e.kind==='bind')requireRule(e.independent===undefined||e.independent===true,'잘못된 포박 형식');
      if(e.kind==='damage'||e.kind==='heal') requireRule(integer(e.amount,1,100),'피해/치유 수치가 잘못됐습니다.');
      if(e.kind==='spendArmorForHealth')requireRule(integer(e.cap,1,100)&&integer(e.multiplier,1,10),'잘못된 방어도 소비');
      if(e.kind==='heal'&&e.onActual!==undefined){const on=e.onActual;requireRule(record(on)&&(on.attack===undefined||integer(on.attack,1,20))&&(on.attackFromHealCap===undefined||integer(on.attackFromHealCap,1,100))&&(on.keyword===undefined||KEYWORDS.some(k=>k===on.keyword))&&(on.minCost===undefined||integer(on.minCost,0,30)),'잘못된 치유 후 효과');}
      if(e.kind==='buffer')requireRule(integer(e.amount,1,100),'잘못된 완충 수치');
      if((e.kind==='damage'||e.kind==='heal')&&e.bonusIf!==undefined){
        requireRule(record(e.bonusIf)&&integer(e.bonusIf.amount,1,100),'잘못된 조건부 수치');
        validateCondition(e.bonusIf.condition,context,rule);
      }
      if(e.kind==='damage')requireRule((e.damagedBonus===undefined||integer(e.damagedBonus,1,20))&&(e.shieldCountBonus===undefined||typeof e.shieldCountBonus==='boolean')&&(e.summonOnKill===undefined||typeof e.summonOnKill==='string'&&catalog[e.summonOnKill]?.kind==='minion'),'잘못된 추가 피해 또는 소환 설정');
      if(e.kind==='damage')requireRule([e.frozenBonus,e.resonanceBonusCap,e.fallbackHeroAmount].every(v=>v===undefined||integer(v,1,20)),'잘못된 조건부 피해');
      if(e.kind==='damage')requireRule(e.per===undefined||['friendlyDeaths','lockedMana','partMastery'].some(k=>k===e.per),'잘못된 피해 배율');
      if(e.kind==='heal')requireRule(e.per===undefined||['partMastery','otherFriendlyShields','remainingMana'].some(k=>k===e.per),'잘못된 회복 배율');
      if(e.kind==='damage'&&e.amountMax!==undefined)requireRule(integer(e.amountMax,e.amount as number,100),'무작위 피해 범위가 잘못됐습니다.');
      if(e.kind==='damage'&&e.bonusIfTribe!==undefined){const bonus=e.bonusIfTribe;requireRule(record(bonus)&&TRIBES.some(t=>t===bonus.tribe)&&integer(bonus.amount,1,100),'잘못된 종족 추가 피해');}
      if(e.kind==='damage'&&e.bonusIfHeroHealthAtMost!==undefined){const bonus=e.bonusIfHeroHealthAtMost;requireRule(record(bonus)&&integer(bonus.health,1,30)&&integer(bonus.amount,1,100),'잘못된 생명력 조건 추가 피해');}
      if(e.kind==='damage'&&e.bonusIfCombo!==undefined)requireRule((context==='spell'||context==='battlecry'||context==='weaponBattlecry')&&integer(e.bonusIfCombo,1,100),'잘못된 연계 추가 피해');
      if(e.kind==='damage'&&e.excludeCardId!==undefined)requireRule(typeof e.excludeCardId==='string'&&catalog[e.excludeCardId]?.kind==='minion','제외 하수인 ID가 잘못됐습니다.');
      if(e.kind==='buffFromEventAmount')requireRule(context==='event'&&integer(e.attack,0,20)&&integer(e.health,0,20)&&e.attack+e.health>0,'잘못된 이벤트 수치 강화');
      if(e.kind==='buff') requireRule(integer(e.attack,0,100)&&integer(e.health,0,100)&&e.attack+e.health>0&&(e.attackPer===undefined||typeof e.attackPer==='boolean')&&(e.per===undefined||['otherFriendlyMinions','hand','enemyHand','friendlyWeaponAttack','previousCards','friendlyMechs','otherFriendlyShields','partMastery','partsPlayedThisTurn','damagedOtherFriendlyMinions','deadMechPairs'].some(x=>x===e.per)),'강화 수치 또는 배율이 잘못됐습니다.');
      if(['buff','destroy','silence','bounce','transform','giveKeyword','control','temporaryControl','setStats','temporaryCharge','temporaryRush','multiplyHealth','deferredDestroy','grantDeathrattleSummon','temporaryStealth','betrayal','sacrificeBlast','attackToHealth','doubleAttack','drawOnAttack','removeStealth','swapStats','grantSpellDamage','buffer'].some(k=>k===e.kind)) requireRule(!['friendlyHero','enemyHero','allCharacters','friendlyCharacters','enemyCharacters','otherCharacters','randomEnemy','randomCharacter','randomDamagedFriendlyCharacter'].some(t=>t===e.target) && (e.target!=='chosen'||rule?.endsWith('Minion')),'이 효과는 하수인만 대상으로 합니다.');
      if(e.kind==='grantDeathrattleSummon')requireRule((e.limit===undefined||integer(e.limit,1,7))&&(e.preferCollectible===undefined||typeof e.preferCollectible==='boolean')&&(e.inheritAttack===undefined||e.inheritAttack===true&&typeof e.cardId==='string')&&(e.unique===undefined||typeof e.unique==='boolean')&&(e.cardId===undefined||(typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&catalog[e.cardId].kind==='minion')),'잘못된 죽음의 메아리 소환 카드');
      if(e.kind==='deferredDestroy')requireRule(e.timing===undefined||e.timing==='startTurn'||e.timing==='endTurn','잘못된 파멸 시점');
      if(e.kind==='sacrificeBlast')requireRule(e.target==='chosen'&&rule==='friendlyMinion'&&(e.cap===undefined||integer(e.cap,1,100))&&(e.bonus===undefined||integer(e.bonus,1,20)),'아군 하수인 하나를 선택해야 합니다.');
      if(e.kind==='drawOnAttack')requireRule(e.afterFirst===undefined||typeof e.afterFirst==='boolean','잘못된 공격 드로우 타이밍');
      if(e.kind==='awardArmorOnKill')requireRule(integer(e.amount,1,20),'잘못된 처치 방어도');
      if(e.kind==='temporaryStats')requireRule(integer(e.attack,0,20)&&integer(e.health,0,20),'잘못된 임시 능력치');
      if(e.kind==='temporaryStealth')requireRule(e.count===undefined||integer(e.count,1,7),'잘못된 은신 대상 수');
      if(e.kind==='drawCostDamage')requireRule(e.cap===undefined||integer(e.cap,1,100),'잘못된 비용 피해 상한');
      if(e.kind==='limitedWindfury')requireRule((e.combatAttack===undefined||integer(e.combatAttack,1,20))&&(e.minionsOnlyOnSecondAttack===undefined||typeof e.minionsOnlyOnSecondAttack==='boolean')&&e.target==='chosen'&&(rule==='friendlyMinion'||rule==='friendlyBeastMinion'),'잘못된 임시 질풍');
      if(e.kind==='reducePermanentAttack')requireRule(integer(e.amount,1,100)&&(e.setToOneAt===undefined||integer(e.setToOneAt,1,100)),'잘못된 공격력 변경');
      if(e.kind==='copyPrintedStats')requireRule(context==='battlecry'&&e.target==='chosen'&&rule==='anyMinion','잘못된 기본 능력치 복사');
      if(e.kind==='reduceAttack'||e.kind==='reduceAttackUntilSourceTurn')requireRule(integer(e.amount,1,100),'잘못된 공격력 감소');
      if(e.kind==='markPrey')requireRule(context==='spell'&&rule==='enemyMinion'&&e.target==='chosen','잘못된 사냥감 표식');
      if(e.kind==='bounce')requireRule((e.discount===undefined||integer(e.discount,-10,10))&&(e.minimum===undefined||integer(e.minimum,0,10))&&(e.perMech===undefined||typeof e.perMech==='boolean')&&(e.preserveOnOverflow===undefined||typeof e.preserveOnOverflow==='boolean'),'잘못된 반환 카드 할인');
      if(e.kind==='betrayal')requireRule(e.target==='chosen'&&rule==='enemyMinion','배반은 적 하수인 하나를 선택해야 합니다.');
      if(e.kind==='consumeChosen')requireRule(context==='battlecry'&&rule==='friendlyAdjacentMinion'&&e.target==='chosen','잘못된 인접 희생');
      if(e.kind==='transform')requireRule((e.baseAttack===undefined||integer(e.baseAttack,0,100))&&(e.baseHealth===undefined||integer(e.baseHealth,1,100))&&typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&catalog[e.cardId].kind==='minion','잘못된 변신 카드');
      if(e.kind==='giveKeyword')requireRule(KEYWORDS.some(k=>k===e.keyword),'잘못된 키워드');
      if(e.kind==='setStats')requireRule((e.attack!==undefined||e.health!==undefined)&&(e.attack===undefined||integer(e.attack,0,100))&&(e.health===undefined||integer(e.health,1,100)),'잘못된 설정 능력치');
      if(e.kind==='temporaryAttack')requireRule(integer(e.amount,1,100)&&(e.per===undefined||e.per==='lockedMana'||e.per==='targetAttack'&&e.target==='chosen')&&(e.untilNextOwnTurn===undefined||typeof e.untilNextOwnTurn==='boolean'),'잘못된 임시 공격력');
      if(e.kind==='multiplyHealth')requireRule(integer(e.factor,2,5),'잘못된 생명력 배수');
      if(e.kind==='control'||e.kind==='temporaryControl')requireRule(e.target==='randomEnemyMinion'||e.target==='lowestAttackEnemyMinion'||(e.target==='chosen'&&['enemyMinion','enemyDamagedMinion','lowAttackEnemyMinion','highAttackEnemyMinion','enemyAttackAtMost2Minion'].some(r=>r===rule)),'정신 지배는 적 하수인을 선택해야 합니다.');
      if(e.kind==='copyChosenMinion')requireRule(context==='battlecry'&&e.target==='chosen'&&rule==='anyMinion','복사 대상은 하수인이어야 합니다.');
      if(e.kind==='immuneThisTurn')requireRule(rule?.endsWith('Minion')&&e.target==='chosen','면역 대상은 하수인이어야 합니다.');
    } else if(e.kind==='randomTransform')requireRule(['randomMinion','randomOtherMinion','randomEnemyMinion'].some(t=>t===e.target)&&(e.maxCost===undefined||integer(e.maxCost,0,30))&&Array.isArray(e.cardIds)&&e.cardIds.length>0&&e.cardIds.length<=20&&e.cardIds.every(id=>typeof id==='string'&&catalog[id]?.kind==='minion'),'잘못된 무작위 변신');
    else if(e.kind==='setHeroHealth')requireRule(context==='battlecry'&&rule==='anyHero'&&e.target==='chosen'&&integer(e.amount,1,30),'잘못된 영웅 체력 설정');
    else if(e.kind==='replaceHero')requireRule(context==='battlecry'&&e.form==='jaraxxus'&&integer(e.health,1,30)&&typeof e.weaponCardId==='string'&&catalog[e.weaponCardId]?.kind==='weapon','잘못된 영웅 교체');
    else if(e.kind==='enemyFreeSpellsNextTurn'||e.kind==='destroyEnemyWeaponDraw')requireRule(context==='battlecry','하수인 전투의 함성 전용 효과');
    else if(e.kind==='copySpellToOther')requireRule(context==='event','주문 복사는 이벤트 전용');
    else if(e.kind==='missiles')requireRule(['randomEnemy','randomEnemyMinion','randomOtherCharacter','randomCharacter'].some(t=>t===e.target)&&integer(e.count,1,20)&&integer(e.amount,1,20)&&(e.cap===undefined||integer(e.cap,1,100))&&(e.spellPowerFirstHit===undefined||typeof e.spellPowerFirstHit==='boolean')&&(e.per===undefined||['lockedMana','totalOverload','weaponDurabilityUsed'].some(k=>k===e.per)),'잘못된 연속 무작위 피해');
    else if(e.kind==='damageDistinct')requireRule(integer(e.count,1,7)&&integer(e.amount,1,100)&&(e.allowFewer===undefined||typeof e.allowFewer==='boolean'),'잘못된 다중 무작위 피해');
    else if(e.kind==='damageSplit')requireRule(context==='spell'&&rule==='enemyMinion'&&raw.length===1&&e.condition===undefined&&integer(e.amount,1,100)&&(e.second==='chosen'||e.second==='optionalChosen'||e.second==='random'),'잘못된 분할 피해 주문');
    else if(e.kind==='damageSplash')requireRule(e.target==='chosen'&&((rule==='enemyCharacter'&&e.scope==='enemyCharacters')||(rule==='enemyMinion'&&e.scope==='enemyMinions')||(rule==='anyCharacter'&&e.scope==='enemyNeighbors')||(rule?.endsWith('Minion')&&(e.scope==='chosenAndAdjacent'||e.scope==='chosenAndRight')))&&integer(e.amount,1,100)&&integer(e.splash,1,100),'잘못된 범위 피해');
    else if(e.kind==='gainCrystal')requireRule(integer(e.amount,1,100)&&(e.overflowCardId===undefined||typeof e.overflowCardId==='string'&&Object.hasOwn(catalog,e.overflowCardId))&&(e.filled===undefined||typeof e.filled==='boolean')&&(e.drawAtCap===undefined||typeof e.drawAtCap==='boolean')&&(e.side===undefined||e.side==='friendly'||e.side==='enemy'),'잘못된 마나 수정 또는 초과 카드');
    else if(e.kind==='modifyLargeHand')requireRule((e.mode==='all'||e.mode==='random'||e.mode==='choose')&&integer(e.discount,1,10)&&(e.shield===undefined||e.mode!=='choose'&&typeof e.shield==='boolean')&&(e.mode!=='choose'||context==='spell'&&!rule&&raw.length===1)&&e.condition===undefined,'잘못된 손패 강화');
    else if(e.kind==='chooseTopDeck')requireRule(context==='spell'&&!rule&&raw.length===1&&e.condition===undefined&&integer(e.count,1,10)&&(e.bottomOthers===undefined||typeof e.bottomOthers==='boolean'),'덱 선택은 대상 없는 단일 주문 효과여야 합니다.');
    else if(e.kind==='draw')requireRule(integer(e.amount,1,100)&&(e.side===undefined||['friendly','enemy','both'].some(x=>x===e.side))&&(e.divisor===undefined||integer(e.divisor,1,10))&&(e.cap===undefined||integer(e.cap,1,100))&&(e.per===undefined||['damagedFriendlyCharacters','enemyHandDifference','friendlyMinions','friendlyDeaths','chosenCost','lastHealedCharacters','tribes'].some(x=>x===e.per)),'잘못된 드로우 조건');
    else if(e.kind==='armor')requireRule(integer(e.amount,1,100)&&(e.per===undefined||['otherFriendlyShields','damagedOtherFriendlyMinions','partMastery','totalOverload','weaponDurabilityUsed','heroHealing'].some(x=>x===e.per)),'잘못된 방어도 수치 또는 배율');
    else if(['gainMana','heroAttack','overload','discard'].some(k=>k===e.kind)) requireRule(integer(e.amount,1,100),'잘못된 효과 수치');
    else if(e.kind==='addCard')requireRule(typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&integer(e.count,1,10)&&(e.side===undefined||['friendly','enemy','both'].some(x=>x===e.side)),'잘못된 손패 추가 카드 또는 수량');
    else if(e.kind==='addRandomCard')requireRule(Array.isArray(e.cardIds)&&e.cardIds.length>0&&e.cardIds.length<=20&&e.cardIds.every(id=>typeof id==='string'&&Object.hasOwn(catalog,id))&&integer(e.count,1,10)&&(e.side===undefined||['friendly','enemy','both'].some(x=>x===e.side)),'잘못된 무작위 손패 추가');
    else if(e.kind==='addCardNextTurn')requireRule(typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&(e.oncePerLineage===undefined||typeof e.oncePerLineage==='boolean'),'잘못된 다음 턴 카드');
    else if(e.kind==='searchDeck'){
      requireRule(integer(e.count,1,10)
        &&(e.cardKind===undefined||['minion','spell','weapon','secret'].some(kind=>kind===e.cardKind))
        &&(e.tribe===undefined||((e.cardKind===undefined||e.cardKind==='minion')&&TRIBES.some(tribe=>tribe===e.tribe)))
        &&(e.minCost===undefined||integer(e.minCost,0,30))
        &&(e.maxCost===undefined||integer(e.maxCost,0,30))
        &&(typeof e.minCost!=='number'||typeof e.maxCost!=='number'||e.minCost<=e.maxCost)
        &&(e.highestCost===undefined||typeof e.highestCost==='boolean')
        &&(e.distinct===undefined||typeof e.distinct==='boolean')
        &&(e.minCandidatesForExtra===undefined||integer(e.minCandidatesForExtra,1,30))
        &&(e.sourceLimit===undefined||integer(e.sourceLimit,1,10))&&(e.halveCost===undefined||typeof e.halveCost==='boolean')&&(e.discount===undefined||integer(e.discount,1,10)),'탐색 조건이 올바르지 않습니다.');
    }
    else if(e.kind==='drawTribe')requireRule(TRIBES.some(t=>t===e.tribe)&&integer(e.count,1,10)&&(e.fallbackCardId===undefined||(typeof e.fallbackCardId==='string'&&Object.hasOwn(catalog,e.fallbackCardId))),'잘못된 종족 드로우');
    else if(e.kind==='loseCrystal')requireRule(integer(e.amount,1,10),'잘못된 마나 수정 감소');
    else if(e.kind==='consumeAdjacent')requireRule(context==='battlecry','전투의 함성 전용 효과');
    else if(e.kind==='consumeDivineShields')requireRule(context==='battlecry'&&[e.attack,e.health,e.cap].every(v=>v===undefined||integer(v,1,100)),'잘못된 천상의 보호막 흡수');
    else if(e.kind==='weaponArmor')requireRule(context==='battlecry'&&integer(e.cap,1,100),'잘못된 무기 분해');
    else if(e.kind==='returnBoard')requireRule(context==='spell'&&(e.discountFriendly===undefined||integer(e.discountFriendly,1,10)),'잘못된 전체 반환');
    else if(e.kind==='copyBasicMinion')requireRule((e.from==='event'?context==='secret':e.from==='enemy'&&context==='trigger')&&[e.maxAttack,e.placeArmor,e.minCostForArmor].every(v=>v===undefined||integer(v,0,100)),'잘못된 기본 하수인 복사');
    else if(e.kind==='drawEventOwner')requireRule(context==='event','잘못된 이벤트 드로우');
    else if(e.kind==='redirectToFriendly')requireRule(context==='secret','잘못된 비밀 공격 변경');
    else if(e.kind==='brawl'||e.kind==='brawlHighest'||e.kind==='shadowform')requireRule(context==='spell','주문 전용 효과');
    else if(e.kind==='discountNextSpell'||e.kind==='drawDiscounted')requireRule(context==='spell'&&integer(e.amount,1,20)&&(e.lockedMana===undefined||typeof e.lockedMana==='boolean')&&(e.minimum===undefined||integer(e.minimum,0,10))&&(e.minPrintedCost===undefined||integer(e.minPrintedCost,0,30)),'잘못된 비용 할인 효과');
    else if(e.kind==='armorFromLastDamage')requireRule(context==='event','잘못된 피해 후 방어도 획득');
    else if(e.kind==='manaFromChosenCost')requireRule(context==='spell'&&integer(e.cap,1,10)&&integer(e.divisor,1,10)&&!!rule,'잘못된 비용 기준 마나 획득');
    else if(e.kind==='deployFromZone')requireRule((e.zone==='hand'||e.zone==='deck')&&(e.selection===undefined||e.selection==='highestCost')&&integer(e.count,1,7)&&integer(e.minCost,0,30)&&(e.maxCost===undefined||integer(e.maxCost,e.minCost as number,30))&&(e.tribe===undefined||TRIBES.some(t=>t===e.tribe))&&(e.distinct===undefined||typeof e.distinct==='boolean')&&(e.cannotAttackNextOwnTurn===undefined||typeof e.cannotAttackNextOwnTurn==='boolean')&&(e.selfDamageBonus===undefined||integer(e.selfDamageBonus,0,20)),'잘못된 카드 위치 소환');
    else if(e.kind==='recoverDeployments')requireRule((e.mode==='copy'||e.mode==='summon')&&(e.count===undefined||integer(e.count,1,10))&&(e.extraAt===undefined||integer(e.extraAt,1,10))&&(e.discount===undefined||integer(e.discount,0,10))&&(e.tribe===undefined||TRIBES.some(t=>t===e.tribe)),'잘못된 최초 전개 회수');
    else if(e.kind==='freezeExistingDamage')requireRule(context==='spell'&&integer(e.amount,1,100),'잘못된 사전 빙결 피해');
    else if(e.kind==='copyDeathToHand')requireRule(context==='secret'&&integer(e.discount,1,10),'잘못된 사망 카드 복사');
    else if(e.kind==='protectLowestFriendly')requireRule(context==='secret'&&integer(e.amount,1,100),'잘못된 아군 보호 효과');
    else if(e.kind==='copyPlayedSpells')requireRule((e.pool==='cheapThisTurn'||e.pool==='targetedRemoval')&&integer(e.count,1,7),'잘못된 사용 주문 복사');
    else if(e.kind==='recoverHealed'||e.kind==='healFromSelfDamage'||e.kind==='recoverSmallMechs')requireRule(context==='battlecry','잘못된 전투의 함성 기록 효과');
    else if(e.kind==='partSpellBonus')requireRule(context==='event','잘못된 부품 주문 강화');
    else if(e.kind==='copyPartEvent')requireRule(context==='event','부품 복제는 사용 이벤트 효과입니다.');
    else if(e.kind==='reclaimParts')requireRule(context==='battlecry','잘못된 부품 회수');
    else if(e.kind==='discardParts')requireRule(context==='battlecry'&&integer(e.attack,0,100)&&integer(e.health,0,100),'잘못된 부품 버리기');
    else if(e.kind==='reserveCost')requireRule((e.side==='friendly'||e.side==='enemy')&&(e.nextTurn===undefined||typeof e.nextTurn==='boolean')&&(e.throughNextOwnTurn===undefined||typeof e.throughNextOwnTurn==='boolean')&&(e.per===undefined||e.per==='distinctParts'||e.per==='largeInHand')&&(e.cap===undefined||integer(e.cap,1,20))&&['spell','minion','secret','any'].some(k=>k===e.cardKind)&&integer(e.amount,-10,10)&&e.amount!==0&&(e.tribe===undefined||e.cardKind==='minion'&&TRIBES.some(t=>t===e.tribe))&&(e.minCost===undefined||integer(e.minCost,0,30))&&(e.minimum===undefined||integer(e.minimum,0,10))&&(e.bonusAtCost===undefined||integer(e.bonusAtCost,0,30)),'잘못된 예약 비용 효과');
    else if(e.kind==='gainParts')requireRule(integer(e.count,1,6)&&(e.cap===undefined||integer(e.cap,1,10))&&(e.plus===undefined||integer(e.plus,0,6))&&(e.distinct===undefined||typeof e.distinct==='boolean')&&(e.per===undefined||e.per==='otherStealth'||e.per==='otherMechPairs'),'잘못된 부품 제작');
    else if(e.kind==='modifyHandMinions'){
      requireRule(['attack','health','discount'].every(k=>e[k]===undefined||integer(e[k],0,20))&&[e.attack,e.health,e.discount,e.keyword].some(x=>x!==undefined),'잘못된 손패 강화');
      requireRule((e.matchTauntOrMech===undefined||typeof e.matchTauntOrMech==='boolean')&&[e.tribe,e.excludeTribe].every(x=>x===undefined||TRIBES.some(t=>t===x))&&(e.minCost===undefined||integer(e.minCost,0,30))&&(e.keyword===undefined||KEYWORDS.some(k=>k===e.keyword))&&(e.randomOne===undefined||typeof e.randomOne==='boolean')&&(e.lowestCost===undefined||typeof e.lowestCost==='boolean')&&(e.limit===undefined||integer(e.limit,1,10)),'잘못된 손패 필터');
      requireRule(e.fallback===undefined||(record(e.fallback)&&TRIBES.some(t=>t===(e.fallback as Record<string,unknown>).tribe)&&integer(e.fallback.attack,1,20)),'잘못된 대체 손패 강화');
    }
    else if(e.kind==='drawOpponentDiscounted')requireRule(integer(e.amount,1,20),'잘못된 상대 드로우 할인');
    else if(e.kind==='heroImmuneThisTurn')requireRule(context==='secret','비밀 전용 영웅 면역');
    else if(e.kind==='summonEnemyDeckMinion')requireRule(context==='spell'&&typeof e.fallbackCardId==='string'&&Object.hasOwn(catalog,e.fallbackCardId)&&catalog[e.fallbackCardId].kind==='minion','잘못된 덱 소환 효과');
    else if(e.kind==='weaponBurst')requireRule(context==='spell'&&(e.minionsOnly===undefined||typeof e.minionsOnly==='boolean'),'무기 폭발은 주문으로만 지원합니다.');
    else if(e.kind==='swapHandMinion')requireRule(context==='trigger'&&(e.minCost===undefined||integer(e.minCost,0,30)),'손패 교체는 하수인 턴 효과입니다.');
    else if(e.kind==='damageWeapon')requireRule((e.side==='friendly'||e.side==='enemy')&&integer(e.amount,1,10),'잘못된 무기 내구도 피해');
    else if(e.kind==='destroyWeapon')requireRule(e.side==='friendly'||e.side==='enemy','잘못된 무기 대상');
    else if(e.kind==='buffWeapon'){const equip=e.equipIfMissing;requireRule(integer(e.attack,0,100)&&integer(e.durability,0,100)&&e.attack+e.durability>0&&(equip===undefined||(record(equip)&&integer(equip.attack,0,100)&&integer(equip.durability,1,100))),'잘못된 무기 강화 수치');}
    else if(e.kind==='protectMinionsThisTurn')requireRule(context==='spell','일시 피해 보호는 주문 효과로만 지원합니다.');
    else if(e.kind==='copyEnemyCard')requireRule((e.zone==='hand'||e.zone==='deck')&&integer(e.count,1,10)&&[e.collectibleOnly,e.distinct,e.minionOnly].every(v=>v===undefined||typeof v==='boolean')&&(e.discountLarge===undefined||integer(e.discountLarge,0,10)),'잘못된 카드 복사 설정');
    else if(e.kind==='summon') requireRule(typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&catalog[e.cardId].kind==='minion'&&integer(e.count,1,7)&&(e.limit===undefined||integer(e.limit,1,7))&&(e.countMax===undefined||integer(e.countMax,e.count as number,7))&&(e.plus===undefined||integer(e.plus,0,7))&&(e.divisor===undefined||integer(e.divisor,1,10))&&(e.keyword===undefined||KEYWORDS.some(k=>k===e.keyword))&&(e.inheritAttack===undefined||typeof e.inheritAttack==='boolean')&&(e.temporaryTaunt===undefined||typeof e.temporaryTaunt==='boolean')&&(e.attack===undefined||integer(e.attack,0,100))&&(e.health===undefined||integer(e.health,1,100))&&(e.side===undefined||e.side==='friendly'||e.side==='enemy')&&(e.tribe===undefined||TRIBES.some(t=>t===e.tribe))&&(e.per===undefined||['enemyMinions','sourceAttack','missingHeroHealth','friendlyShields','deployedTypes','spellsPlayed'].some(k=>k===e.per)),'잘못된 소환 카드 또는 개수');
    else if(e.kind==='summonUniqueRandom'||e.kind==='summonRandom') {
      requireRule(Array.isArray(e.cardIds)&&e.cardIds.length>0&&e.cardIds.length<=20&&e.cardIds.every(id=>typeof id==='string'&&Object.hasOwn(catalog,id)&&catalog[id].kind==='minion')&&new Set(e.cardIds).size===e.cardIds.length,'잘못된 무작위 소환 카드');
      if(e.kind==='summonRandom'&&e.count!==undefined)requireRule(integer(e.count,1,Math.min(RULES.maxBoard,e.cardIds.length)),'잘못된 무작위 소환 수');
    }
    else if(e.kind==='equip') requireRule(integer(e.attack,0,100)&&integer(e.durability,1,100)&&(e.cardId===undefined||typeof e.cardId==='string'&&catalog[e.cardId]?.kind==='weapon'),'잘못된 무기 수치');
    else if(e.kind==='nextSecretFree'||e.kind==='destroyEnemySecrets')requireRule(context==='spell'||context==='battlecry','잘못된 비밀 조작 효과');
    else if(['redirectAttackRandom','copyEventMinion','reviveEventMinion','reflectDamage'].some(k=>k===e.kind))requireRule(context==='secret','비밀 전용 효과입니다.');
    else if(e.kind==='joust'){
      requireRule((context==='battlecry'||context==='weaponBattlecry')&&Array.isArray(e.onWin)&&e.onWin.length>0&&e.onWin.every(nested=>record(nested)&&nested.kind!=='joust'),'잘못된 창시합');
      validateEffects(e.onWin,catalog,context,rule);
    }
    else if(e.kind==='moveChosenRight')requireRule(context==='battlecry'&&rule==='friendlyMinion'&&e.target==='chosen','잘못된 이동 대상');
    else if(e.kind==='imprisonChosenMinion')requireRule(context==='battlecry'&&rule==='enemyMinion'&&e.target==='chosen','잘못된 감금 대상');
    else if(e.kind==='releaseImprisonedMinion')requireRule(context==='trigger','잘못된 감금 해제 시점');
    else if(e.kind==='copyLastEnemySpell')requireRule(context==='trigger','주문 복사 시점이 올바르지 않습니다.');
    else if(e.kind==='swapEventMinionAttack')requireRule(context==='event','공격력 교환 시점이 올바르지 않습니다.');
    else if(e.kind==='deployEnemyHandMinion')requireRule(context==='battlecry','상대 손에서 소환하는 효과는 전투의 함성 전용입니다.');
    else if(e.kind==='peekEnemyDeck'||e.kind==='scryTop')requireRule(context==='battlecry','덱 확인은 전투의 함성 전용입니다.');
    else if(e.kind==='copySelfToHandAsOne')requireRule(context==='trigger','자신 복사는 죽음의 메아리 전용입니다.');
    else if(e.kind==='copyDeadMinionAsOne')requireRule(context==='event','사망 하수인 복사는 사건 효과입니다.');
    else if(e.kind==='scoutDeck')requireRule((context==='battlecry'||context==='weapon')&&integer(e.discount,1,10)&&(e.tribe===undefined||TRIBES.some(t=>t===e.tribe)),'잘못된 추적');
    else if(e.kind==='copyMinion')requireRule(context==='spell'&&(e.zone==='deck'||e.zone==='hand')&&integer(e.stats,1,20),'잘못된 하수인 복사');
    else if(e.kind==='sacrificeToDeployFromHand')requireRule(context==='spell'&&rule==='friendlyMinion'&&e.target==='chosen'&&TRIBES.some(t=>t===e.tribe)&&integer(e.maxPrintedCostMultiplier,1,5),'잘못된 제물 소환');
    else if(e.kind==='halveNextSpell'||e.kind==='bindSelected'||e.kind==='swapSelectedMinionStats')requireRule(context==='battlecry','잘못된 전투의 함성');
    else if(['duelFromDeck','reviveFriendly','recoverSpellPair','revealSpellMissiles','grantPirateCoin'].some(kind=>kind===e.kind))requireRule(context==='spell','주문 전용 효과');
    else if(e.kind==='original')requireRule(originalOps.some(op=>op===e.op),'잘못된 오리지널 효과');
    else if(e.kind==='noEffect')requireRule(context==='battlecry','대상 없음 선택은 전투의 함성 전용입니다.');
    else if(e.kind==='redirectAttackSummon')requireRule(context==='secret'&&typeof e.cardId==='string'&&Object.hasOwn(catalog,e.cardId)&&catalog[e.cardId].kind==='minion','잘못된 공격 대상 소환');
    else if(e.kind==='cancelEvent') requireRule(context==='secret','이벤트 취소는 비밀만 가능');
    else requireRule(false,'지원하지 않는 효과');
  }
  if(rule) requireRule(raw.some(e=>e.kind==='original'&&['returnAndSummon','packHunt','sacrificeGain','doubleSacrifice','shadowCopy','faithBond','exchangeHealth'].includes(e.op)||e.kind==='damageSplit'||e.target==='chosen'||e.target==='chosenAndAdjacent'||e.target==='adjacentToChosen'),'targetRule에 대응하는 chosen 효과가 필요합니다.');
}
function getTribe(s:GameState,c:Character):Tribe|undefined { if(c.kind!=='minion')return; const card=s.catalog[c.minion.cardId]; return card?.kind==='minion'?card.tribe:undefined; }
function currentCharacter(s:GameState,c:Character):Character{if(c.kind==='minion'&&!s.players[c.player].board.includes(c.minion)&&s.players[other(c.player)].board.includes(c.minion))return {...c,player:other(c.player)};return c;}
function select(s:GameState,ctx:EffectContext,selector:Selector,tribe?:Tribe,filter?:{excludeTribe?:Tribe;keywordFilter?:Keyword;excludeKeyword?:Keyword;minCost?:number;maxCost?:number;maxAttack?:number;minHealth?:number;excludeCardId?:string}):Character[] {
  const ally=ctx.owner,enemy=other(ally);
  let list:Character[];
  switch(selector){
    case 'chosen':list=ctx.chosen?[ctx.chosen]:[];break;
    case 'self':list=ctx.source?[ctx.source]:[];break;
    case 'eventTarget':list=ctx.eventTarget?[ctx.eventTarget]:[];break;
    case 'eventAttacker':list=ctx.eventAttacker?[ctx.eventAttacker]:[];break;
    case 'strictLowestHealthHero':{
      const difference=s.players[ally].health-s.players[enemy].health;
      list=difference===0?[]:[hero(difference<0?ally:enemy)];break;
    }
    case 'friendlyHero':list=[hero(ally)];break;
    case 'enemyHero':list=[hero(enemy)];break;
    case 'damagedFriendlyMinions':case 'friendlyMinions':case 'lowestFriendlyMinion':case 'randomFriendlyMinion':list=minions(s,ally);break;
    case 'damagedOtherFriendlyMinions':case 'otherFriendlyMinions':case 'lowestOtherFriendlyMinion':case 'randomOtherFriendlyMinion':list=minions(s,ally).filter(c=>ctx.source?.kind!=='minion'||c.kind!=='minion'||ctx.source.minion!==c.minion);break;
    case 'lowestDamagedFriendlyCharacter':case 'randomDamagedFriendlyCharacter':case 'randomDamagedCharacter':list=(selector==='randomDamagedCharacter'?[hero(ally),hero(enemy),...minions(s,ally),...minions(s,enemy)]:[hero(ally),...minions(s,ally)]).filter(c=>c.kind==='hero'?s.players[c.player].health<(s.players[c.player].maxHealth??RULES.heroHealth):c.minion.health<c.minion.maxHealth);break;
    case 'randomLowAttackEnemyMinion':list=minions(s,enemy).filter(c=>c.kind==='minion'&&c.minion.attack<=2);break;
    case 'enemyMinions':case 'highestEnemyMinion':case 'lowestAttackEnemyMinion':case 'randomEnemyMinion':list=minions(s,enemy);break;
    case 'damagedEnemyMinions':list=minions(s,enemy).filter(c=>c.kind==='minion'&&c.minion.health<c.minion.maxHealth);break;
    case 'allMinions':case 'damagedOtherMinions':case 'otherMinions':case 'randomMinion':case 'randomOtherMinion':list=[...minions(s,ally),...minions(s,enemy)];if(selector==='damagedOtherMinions'||selector==='otherMinions'||selector==='randomOtherMinion')list=list.filter(c=>ctx.source?.kind!=='minion'||c.kind!=='minion'||ctx.source.minion!==c.minion);break;
    case 'randomCharacter':case 'allCharacters':case 'otherCharacters':list=[hero(ally),hero(enemy),...minions(s,ally),...minions(s,enemy)];if(selector==='otherCharacters')list=list.filter(c=>ctx.source?.kind==='minion'?(c.kind!=='minion'||c.minion!==ctx.source.minion):ctx.source?.kind==='hero'?(c.kind!=='hero'||c.player!==ctx.source.player):true);break;
    case 'friendlyCharacters':list=[hero(ally),...minions(s,ally)];break;
    case 'enemyCharacters':list=[hero(enemy),...minions(s,enemy)];break;
    case 'randomEnemy':list=[hero(enemy),...minions(s,enemy)];break;
    case 'adjacentToChosen':case 'chosenAndAdjacent':{list=[];if(ctx.chosen?.kind==='minion'){const board=s.players[ctx.chosen.player].board,i=board.indexOf(ctx.chosen.minion);if(i>=0)for(const m of [board[i-1],selector==='chosenAndAdjacent'?board[i]:undefined,board[i+1]])if(m)list.push({kind:'minion',player:ctx.chosen.player,minion:m});}break;}
    case 'adjacent':{
      list=[];if(ctx.source?.kind==='minion'){const board=s.players[ctx.source.player].board,i=board.indexOf(ctx.source.minion);if(i>=0){for(const m of [board[i-1],board[i+1]])if(m)list.push({kind:'minion',player:ctx.source.player,minion:m});}}break;
    }
  }
  list=list.filter(c=>c.kind==='hero'||(c.minion.health>0&&s.players[c.player].board.includes(c.minion)));
  if(filter?.excludeTribe)list=list.filter(c=>getTribe(s,c)!==filter.excludeTribe);
  if(tribe)list=list.filter(c=>getTribe(s,c)===tribe);
  if(filter?.keywordFilter)list=list.filter(c=>c.kind==='minion'&&hasKeyword(c.minion,filter.keywordFilter!));
  if(filter?.excludeKeyword)list=list.filter(c=>c.kind==='minion'&&!hasKeyword(c.minion,filter.excludeKeyword!));
  if(filter?.minCost!==undefined)list=list.filter(c=>c.kind==='minion'&&s.catalog[c.minion.cardId].cost>=filter.minCost!);
  if(filter?.excludeCardId)list=list.filter(c=>c.kind!=='minion'||c.minion.cardId!==filter.excludeCardId);
  if(filter?.maxCost!==undefined)list=list.filter(c=>c.kind==='minion'&&s.catalog[c.minion.cardId].cost<=filter.maxCost!);
  if(filter?.maxAttack!==undefined)list=list.filter(c=>c.kind==='minion'&&c.minion.attack<=filter.maxAttack!);
  if(filter?.minHealth!==undefined)list=list.filter(c=>c.kind==='minion'&&c.minion.health>=filter.minHealth!);
  if(selector==='damagedFriendlyMinions'||selector==='damagedOtherFriendlyMinions'||selector==='damagedOtherMinions')list=list.filter(c=>c.kind==='minion'&&c.minion.health<c.minion.maxHealth);
  if((selector.startsWith('lowest')||selector==='highestEnemyMinion')&&list.length){
    const value=(c:Character)=>c.kind==='hero'?s.players[c.player].health:selector==='lowestAttackEnemyMinion'?c.minion.attack:c.minion.health;
    const extreme=(selector==='highestEnemyMinion'?Math.max:Math.min)(...list.map(value));list=list.filter(c=>value(c)===extreme);
  }
  return (selector.startsWith('random')||selector.startsWith('lowest')||selector==='highestEnemyMinion')&&list.length?[list[Math.floor(random(s)*list.length)]]:list;
}
export function uniqueSummonChoices(s:GameState,owner:PlayerId,cardIds:string[]):string[]{
  return cardIds.filter(id=>!s.players[owner].board.some(m=>m.cardId===id));
}
export function randomCard<T>(s:GameState,cards:readonly T[]):T|undefined {
  return cards.length?cards[Math.floor(random(s)*cards.length)]:undefined;
}
function attackLockThrough(s:GameState,c:Character):number {
  const canAttack=c.kind==='hero'?s.players[c.player].heroAttacksRemaining>0:c.minion.attacksRemaining>0;
  return s.turn+(s.activePlayer===c.player?(canAttack?0:2):1);
}

function bind(s:GameState,c:Character):void {
  const through=attackLockThrough(s,c);
  if(c.kind==='hero'){
    const player=s.players[c.player];
    player.heroBoundThroughTurn=Math.max(player.heroBoundThroughTurn??0,through);
  }else{
    c.minion.boundThroughTurn=Math.max(c.minion.boundThroughTurn??0,through);
  }
}

export function freeze(s:GameState,c:Character,source?:PlayerId):void {
  const p=s.players[c.player];
  const through=attackLockThrough(s,c);
  const before=c.kind==='hero'?p.heroFrozenThroughTurn:c.minion.frozenThroughTurn;
  if(source!==undefined&&source!==c.player&&(before===undefined||through>before)&&observingCombat(s))emitCombat(s,{kind:'freeze',owner:source});
  if(c.kind==='hero')p.heroFrozenThroughTurn=Math.max(p.heroFrozenThroughTurn??0,through);
  else c.minion.frozenThroughTurn=Math.max(c.minion.frozenThroughTurn??0,through);
}
/** Original-era damage-sourced abilities apply to combat AND non-combat damage. */
export function minionDamageResult(s:GameState,source:Character,target:Character,dealt:boolean,cause?:CombatCause):void {
  if(!dealt||source.kind!=='minion')return;
  const def=s.catalog[source.minion.cardId];
  if(!source.minion.silenced&&def?.kind==='minion'&&def.freezeOnCombatDamage&&(target.kind==='hero'||target.minion.health>0))freeze(s,target,cause?.owner);
  if(target.kind==='minion'&&hasKeyword(source.minion,'poisonous')){
    if(cause)markMortal(s,target.minion,cause);
    target.minion.health=0;
  }
}
/** Executes declarative data only; never evaluates card-supplied code. */
const areaSelectors=new Set(['enemyMinions','damagedEnemyMinions','enemyCharacters','allMinions','allCharacters','otherMinions','otherCharacters','chosenAndAdjacent','adjacent']);
const buffEffects=new Set(['buff','temporaryAttack','temporaryCharge','temporaryRush','multiplyHealth','doubleAttack','setStats','giveKeyword','attackToHealth','consumeDivineShields','consumeAdjacent','grantSpellDamage','grantDeathrattleSummon']);
export function largeHandCards(catalog:Catalog,hand:CardInstance[]):CardInstance[]{
  return hand.filter(item=>{const card=catalog[item.cardId];return card?.kind==='minion'&&card.cost>=6;});
}
export function discountHeldCard(s:GameState,owner:PlayerId,item:CardInstance,amount:number){
  const p=s.players[owner],card=s.catalog[item.cardId];
  const cost=currentCost(card,s.catalog,owner,[s.players[0].board,s.players[1].board],p.weapon,item.costDiscount,p.nextSecretFree,p.minionsPlayedThisTurn,{...p,handCount:p.hand.length,turn:s.turn});
  const reduction=Math.min(amount,Math.max(0,cost-1));
  if(reduction)item.costDiscount=(item.costDiscount??0)+reduction;
}
function temporaryCharge(m:Minion,active:boolean){
  m.temporaryCharge=true;
  if(active)m.attacksRemaining=Math.max(m.attacksRemaining,(hasKeyword(m,'windfury')?2:1)-(m.attacksMadeThisTurn??0));
}
export function resolveEffects(s:GameState,effects:Effect[],ctx:EffectContext,ops:EffectOps):void {
  const source=ctx.source;
  if(source?.kind==='minion'){
    const {instanceId,cardId}=source.minion;
    withVisualCause(s,{kind:'minion',side:source.player,instanceId,cardId},()=>resolveEffectList(s,effects,ctx,ops));
  }else resolveEffectList(s,effects,ctx,ops);
}
function resolveEffectList(s:GameState,effects:Effect[],ctx:EffectContext,ops:EffectOps):void {
  const p=s.players[ctx.owner],tracking=observingCombat(s);
  let cause:CombatCause|undefined;
  let comboReported=false;
  const destroy=(m:Minion)=>{if(m.health>0&&p.board.includes(m))triggerSacrifice(s,ctx.owner,m,ops);
    if(cause&&m.health>0){markMortal(s,m,cause);markPirateTrialDeath(s,m,cause.owner);}m.health=0;};
  // A minion-generated token belongs next to its source. Spell/hero-power tokens
  // go to the right edge. A deathrattle uses the source's old board slot even
  // if multiple minions died and their triggers resolve in a different order.
  let previousSummon:Minion|undefined;
  const summonNear=(cardId:string,source=ctx.source,card?:CardInstance):Minion|undefined=>{
    let position:number|undefined;
    const placement=source?.kind==='minion'&&source.player===ctx.owner?(source.deathPlacement??ops.deathPlacement(source.minion)):undefined;
    if(placement){
      const {slots,index}=placement,board=p.board;
      const indices=(slot:DeathSlot)=>[slot.minion,...slot.replacements].map(m=>board.indexOf(m)).filter(i=>i>=0);
      const own=indices(slots[index]);
      if(own.length)position=Math.max(...own)+1;
      else {
        for(let i=index+1;i<slots.length&&position===undefined;i++){const found=indices(slots[i]);if(found.length)position=Math.min(...found);}
        if(position===undefined){for(let i=index-1;i>=0&&position===undefined;i--){const found=indices(slots[i]);if(found.length)position=Math.max(...found)+1;}}
        position??=0;
      }
    }else if(source?.kind==='minion'&&source.player===ctx.owner){
      const index=p.board.indexOf(previousSummon??source.minion);
      if(index>=0)position=index+1;
      else {const original=p.board.indexOf(source.minion);if(original>=0)position=original+1;}
    }
    const m=ops.summon(ctx.owner,cardId,card,position);
    if(m){previousSummon=m;if(placement)placement.slots[placement.index].replacements.push(m);}
    return m;
  };
  const dealDamage=(c:Character,n:number,source=ctx.source,multiplier=ctx.spellPowerMultiplier??1)=>{
    if(n<=0)return;
    if(source?.kind==='minion'){const m=source.minion;m.keywords=m.keywords?.filter(k=>k!=='stealth');delete m.stealthUntilStartOf;}
    const spellBonus=ctx.combatSource==='spell'&&c.kind==='minion'&&c.player!==ctx.owner?p.board.reduce((sum,m)=>sum+(m.health>0&&!m.silenced&&m.minionSpellBoost?.turn===s.turn?m.minionSpellBoost.amount:0),0):0;
    const dealt=ops.damage(c,(n+spellBonus)*multiplier,cause);
    if(dealt>0&&(ctx.lifesteal||source?.kind==='minion'&&!source.minion.silenced&&hasKeyword(source.minion,'lifesteal')))ops.heal(hero(ctx.owner),dealt,ctx.owner);
    if(dealt&&c.kind==='minion'&&c.player!==ctx.owner)ctx.spellHits?.add(c.player);
    if(source)minionDamageResult(s,source,c,dealt>0,cause);
  };
  let lastHeal=0,lastHealedCharacters=0,lastSearch=0,successfulBounce=false;
  const nDeaths=()=>p.collectibleDeaths?.turn===s.turn?p.collectibleDeaths.count:0;
  const randomPool=(ids:string[],owner=ctx.owner)=>{
    const allowed=s.players[owner].generationPool;
    return allowed?ids.filter(id=>{
      const card=s.catalog[id];
      return card?.kind!=='coin'&&(card?.collectible===false||allowed.includes(id));
    }):ids;
  };
  const otherShields=()=>select(s,ctx,'otherFriendlyMinions',undefined,{keywordFilter:'divineShield'}).length;
  const partMastery=()=>p.partIdsUsed?.length??0;
  const matchesCondition=(c:EffectCondition):boolean=>{
    const chosen=ctx.chosen,subject=chosen?.kind==='minion'?chosen.minion:undefined;
    switch(c.kind){
      case 'all':return c.conditions.every(matchesCondition);
      case 'any':return c.conditions.some(matchesCondition);
      case 'not':return !matchesCondition(c.condition);
      case 'resonance':return ((p.elementalStreak??0)>=(c.minTurns??1))!==!!c.negate;
      case 'dragonHand':return p.hand.some(card=>{const def=s.catalog[card.cardId];return def.kind==='minion'&&def.tribe==='dragon';})!==!!c.negate;
      case 'hasSecret':return p.secrets.length>0;
      case 'hasWeapon':return !!p.weapon;
      case 'enemyWeapon':return !!s.players[other(ctx.owner)].weapon;
      case 'selfDamageHealth':return (p.selfDamageHealth??0)>=c.min;
      case 'handSize':return p.hand.length>=c.min;
      case 'heroHealThisTurn':return (p.heroHealThisTurn??0)>=c.min;
      case 'chosenMaxHealth':return !!subject&&subject.maxHealth>=c.min;
      case 'chance':return random(s)*100<c.percent;
      case 'combo':return !!ctx.comboActive;
      case 'chosenFrozen':return !!(chosen?.kind==='hero'?s.players[chosen.player].heroFrozenThroughTurn!==undefined:subject&&subject.frozenThroughTurn!==undefined)!==!!c.negate;
      case 'chosenSurvived':return chosen?.kind==='minion'&&chosen.minion.health>0&&s.players[chosen.player].board.includes(chosen.minion);
      case 'chosenDied':return !!subject&&subject.health<=0;
      case 'chosenFriendlyTribe':return !!(chosen?.kind==='minion'&&chosen.player===ctx.owner&&getTribe(s,chosen)===c.tribe)!==!!c.negate;
      case 'enemyMinionCount':return minions(s,other(ctx.owner)).length>=c.minCount;
      case 'eventTargetAttackAtMost':return ctx.eventTarget?.kind==='minion'&&ctx.eventTarget.minion.attack<=c.amount;
      case 'friendlyTribe':return select(s,ctx,'otherFriendlyMinions',c.tribe).length>=(c.minCount??1);
      case 'friendlyMinionAttackedThisTurn':return s.firstMinionAttackers?.turn===s.turn&&s.firstMinionAttackers.idsByPlayer[ctx.owner].length>0;
      case 'heroAttacked':return c.minionOnly?!!p.heroAttackedMinionThisTurn:(p.heroAttacksMadeThisTurn??0)>0;
      case 'lockedMana':return p.lockedMana>=c.minCount;
      case 'spellsPlayed':return (p.spellsPlayedThisTurn??0)>=c.minCount;
      case 'friendlyDeaths':return p.collectibleDeaths?.turn===s.turn&&p.collectibleDeaths.count>=c.minCount;
      case 'undeadDeath':return s.activePlayer===ctx.owner&&(c.when==='ownTurn'?p.undeadDiedOwnTurn===s.turn:p.undeadDiedOpponentTurn===s.turn-1);
      case 'chosenSide':return chosen!==undefined&&(chosen.player===ctx.owner)===(c.side==='friendly');
      case 'chosenTribe':return chosen!==undefined&&getTribe(s,chosen)===c.tribe;
      case 'chosenMinion':return subject!==undefined;
      case 'chosenDamaged':return !!subject&&subject.health<subject.maxHealth;
      case 'chosenAttack':return !!subject&&subject.attack>=c.min;
      case 'chosenHealth':return !!subject&&subject.health>=c.min;
      case 'startingLargeCount':return (p.startingLargeMinions??0)>=c.min;
      case 'enemyDeckCount':return s.players[other(ctx.owner)].deck.length>=c.min;
      case 'lastSearch':return lastSearch>=c.min;
      case 'enemyDeaths':{const d=s.players[other(ctx.owner)].minionDeaths;return d?.turn===s.turn&&d.count>=c.min;}
      case 'tribeDiversity':return c.tribes.filter(tribe=>select(s,ctx,'friendlyMinions',tribe).length>=c.minEach).length>=c.minTribes;
      case 'partMastery':return partMastery()>=c.min;
      case 'deckCount':return p.deck.filter(item=>{const card=s.catalog[item.cardId];return card.kind==='minion'&&card.cost>=(c.minCost??0)&&(!c.tribe||card.tribe===c.tribe);}).length>=c.minCount;
      case 'chosenCost':return !!subject&&s.catalog[subject.cardId].cost>=c.min;
      case 'chosenKeyword':return !!subject&&hasKeyword(subject,c.keyword);
      case 'sourceAttack':return ctx.source?.kind==='minion'&&ctx.source.minion.attack>=c.min;
      case 'noChosen':return !chosen;
      case 'successfulBounce':return successfulBounce;
      case 'sourceDidNotAttack':return ctx.source?.kind==='minion'&&!(ctx.source.minion.attacksMadeThisTurn??0);
      case 'previousCards':return p.cardsPlayedThisTurn-1>=c.min;
      case 'eventCost':return !!ctx.eventCardId&&s.catalog[ctx.eventCardId].cost>=c.min;
      case 'sourceCombatDeath':return ctx.source?.kind==='minion'&&!!ctx.source.minion.diedInCombat&&s.activePlayer===ctx.owner;
      case 'eventTargetAlive':return ctx.eventTarget?.kind==='minion'&&ctx.eventTarget.minion.health>0;
      case 'eventFriendly':return ctx.eventOwner===ctx.owner;
      case 'eventHadDeathrattle':return ctx.eventTarget?.kind==='minion'&&hasDeathrattle(s,ctx.eventTarget.minion);
      case 'eventTribe':return ctx.eventTarget!==undefined&&getTribe(s,ctx.eventTarget)===c.tribe;
      case 'eventAmount':return (ctx.eventAmount??0)>=c.min;
      case 'lastHeal':return lastHeal>=c.min;
      case 'boardCount':return select(s,ctx,c.target,c.tribe,{keywordFilter:c.keyword,minCost:c.minCost,excludeTribe:c.excludeTribe}).length>=c.minCount;
    }
  };
  for(const e of effects){
    if(s.phase==='finished')break;
    if(ctx.chosen)ctx.chosen=currentCharacter(s,ctx.chosen);
    if(ctx.source)ctx.source=currentCharacter(s,ctx.source);
    if(ctx.eventTarget)ctx.eventTarget=currentCharacter(s,ctx.eventTarget);
    if(ctx.eventAttacker)ctx.eventAttacker=currentCharacter(s,ctx.eventAttacker);
    if(e.condition&&!matchesCondition(e.condition))continue;
    cause={owner:ctx.owner,source:ctx.combatSource??(ctx.source?.kind==='minion'?'minion':'card'),
      area:('target' in e&&areaSelectors.has(e.target))||e.kind==='damageDistinct'&&e.count>1||
        e.kind==='brawl'||e.kind==='damageSplit'||e.kind==='damageSplash'||e.kind==='weaponBurst'||e.kind==='sacrificeBlast'};
    const beforeBuff=tracking&&buffEffects.has(e.kind)?p.board.filter(m=>m.health>0).map(m=>({
      m,attack:m.attack,maxHealth:m.maxHealth,keywords:m.keywords?.length??0,spellDamage:m.bonusSpellDamage??0,deathrattles:m.deathrattleSummons?.length??0,
    })):undefined;
    const preMana=p.mana,preCrystals=p.maxMana,preArmor=p.armor,preOverload=p.pendingOverload;
    const combo=tracking&&!comboReported&&ctx.comboActive&&(e.condition?.kind==='combo'||e.kind==='damage'&&!!e.bonusIfCombo);
    let comboApplied=false;
    switch(e.kind){
      case 'original':resolveOriginal(e.op,s,ctx,ops);break;
      case 'damage':{
        const bonus=e.bonusIfTribe&&minions(s,ctx.owner).some(c=>getTribe(s,c)===e.bonusIfTribe!.tribe)?e.bonusIfTribe.amount:0;
        const healthBonus=e.bonusIfHeroHealthAtMost&&p.health<=e.bonusIfHeroHealthAtMost.health?e.bonusIfHeroHealthAtMost.amount:0;
        const conditional=e.bonusIf&&matchesCondition(e.bonusIf.condition)?e.bonusIf.amount:0;
        const units=e.per==='friendlyDeaths'?nDeaths():e.per==='lockedMana'?p.lockedMana:e.per==='partMastery'?partMastery():1;
        if(!units)break;
        const pool=select(s,ctx,e.target,e.tribe,e);
        if(!pool.length&&e.fallbackHeroAmount!==undefined)dealDamage(hero(other(ctx.owner)),e.fallbackHeroAmount);
        const shields=e.shieldCountBonus?select(s,ctx,'friendlyMinions',undefined,{keywordFilter:'divineShield'}).length:0;
        const damaged=pool.map(c=>c.kind==='minion'&&c.minion.health<c.minion.maxHealth);
        let directKills=0;
        for(const [index,c] of pool.entries()){
          const wasAlive=c.kind==='minion'&&c.minion.health>0&&c.player!==ctx.owner;
          comboApplied=true;
          dealDamage(c,e.amount*units+conditional+(c.kind==='minion'&&c.minion.frozenThroughTurn!==undefined?e.frozenBonus??0:0)+Math.min(e.resonanceBonusCap??0,p.elementalStreak??0)+(e.amountMax===undefined?0:Math.floor(random(s)*(e.amountMax-e.amount+1)))+bonus+healthBonus+(ctx.comboActive?e.bonusIfCombo??0:0)+(ctx.spellDamage??0)+shields+(damaged[index]?e.damagedBonus??0:0));
          if(e.summonOnKill&&wasAlive&&c.kind==='minion'&&c.minion.health<=0)directKills++;
        }
        if(e.summonOnKill&&directKills){
          ops.settle();
          for(let i=0;i<directKills&&(s as GameState).phase!=='finished'&&boardSize(s,ctx.owner)<RULES.maxBoard;i++)summonNear(e.summonOnKill);
        }
        break;
      }
      case 'damageDistinct':{
        const pool=minions(s,other(ctx.owner));
        for(let i=0;i<e.count&&pool.length;i++){const [c]=pool.splice(Math.floor(random(s)*pool.length),1);dealDamage(c,e.amount+(ctx.spellDamage??0));}
        break;
      }
      case 'damageSplit':{
        const first=ctx.chosen,amount=e.amount+(ctx.spellDamage??0);
        if(first)dealDamage(first,amount);
        const others=minions(s,other(ctx.owner)).filter(c=>c.kind==='minion'&&(first?.kind!=='minion'||c.minion!==first.minion));
        const second=e.second==='random'
          ?(others.length?others[Math.floor(random(s)*others.length)]:undefined)
          :others.find(c=>c.kind==='minion'&&ctx.secondChosen?.kind==='minion'&&c.minion===ctx.secondChosen.minion);
        if(second)dealDamage(second,amount);
        break;
      }
      case 'damageFromHeroAttack':for(const c of select(s,ctx,e.target,e.tribe,e))dealDamage(c,p.heroAttack+(p.weapon?.attack??0)+(e.bonus??0)+(ctx.spellDamage??0));break;
      case 'damageFromArmor':{
        const amount=Math.min(p.armor,e.cap??Infinity);
        if(e.consume)p.armor-=amount;
        if(amount||!e.consume)for(const c of select(s,ctx,e.target,e.tribe,e))dealDamage(c,amount+(ctx.spellDamage??0));
        break;
      }
      case 'immuneThisTurn':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.immuneThisTurn=true;break;
      case 'heroImmuneThisTurn':p.heroImmuneThisTurn=true;break;
      case 'brawl':{
        const pool=select(s,ctx,'allMinions');if(pool.length>1){const survivor=pool[Math.floor(random(s)*pool.length)];for(const c of pool)if(c!==survivor&&c.kind==='minion')destroy(c.minion);}break;
      }
      case 'brawlHighest':{
        for(const side of [ctx.owner,other(ctx.owner)]){
          const board=s.players[side].board.filter(m=>m.health>0);if(board.length<2)continue;
          const best=Math.max(...board.map(m=>m.attack));const finalists=board.filter(m=>m.attack===best);
          const survivor=finalists[Math.floor(random(s)*finalists.length)];
          for(const m of board)if(m!==survivor)destroy(m);
        }break;
      }
      case 'weaponArmor':{const target=s.players[other(ctx.owner)];if(target.weapon){ops.armor(ctx.owner,Math.min(e.cap,target.weapon.durability));target.weapon=null;}else ops.draw(ctx.owner);break;}
      case 'consumeDivineShields':{
        let n=0;for(const c of select(s,ctx,'allMinions'))if(c.kind==='minion'&&hasKeyword(c.minion,'divineShield')){c.minion.keywords=c.minion.keywords?.filter(k=>k!=='divineShield');n++;}
        if(n&&ctx.source?.kind==='minion'){const m=ctx.source.minion,count=Math.min(n,e.cap??Infinity);m.attack+=(e.attack??3)*count;const health=(e.health??3)*count;m.health+=health;m.maxHealth+=health;}break;
      }
      case 'copyChosenMinion':if(ctx.chosen?.kind==='minion'&&ctx.source?.kind==='minion'){
        const source=ctx.source.minion,copy=structuredClone(ctx.chosen.minion);
        const {instanceId,originalOwner,enteredOrder}=source;
        for(const key of Object.keys(source))delete (source as unknown as Record<string,unknown>)[key];
        Object.assign(source,copy,{instanceId,originalOwner,enteredOrder,summonedTurn:s.turn,attacksMadeThisTurn:0});
        delete source.returnController;delete source.startDeckOwner;source.lineage=copy.lineage??copy.instanceId;delete source.auraCharge;delete source.auraRush;delete source.auraWindfury;
        if(copy.auraCharge&&!source.keywords?.includes('charge'))source.keywords=[...(source.keywords??[]),'charge'];
        source.attacksRemaining=(hasKeyword(source,'charge')||hasKeyword(source,'rush'))?(hasKeyword(source,'windfury')?2:1):0;
        break;
      }break;
      case 'discountNextSpell':p.nextSpellDiscount=(p.nextSpellDiscount??0)+e.amount;break;
      case 'enemyFreeSpellsNextTurn':s.players[other(ctx.owner)].freeSpellsNextTurn=true;break;
      case 'destroyEnemyWeaponDraw':{const enemy=s.players[other(ctx.owner)],durability=enemy.weapon?.durability??0;enemy.weapon=null;for(let i=0;i<durability;i++)ops.draw(ctx.owner);break;}
      case 'copySpellToOther':if(ctx.eventCardId&&ctx.eventOwner!==undefined)ops.addCard(other(ctx.eventOwner),ctx.eventCardId,ctx.partCopy?.forbidden,undefined,ctx.noDelayedReturn);break;
      case 'setHeroHealth':if(ctx.chosen?.kind==='hero'){const h=s.players[ctx.chosen.player];h.health=Math.min(h.maxHealth??RULES.heroHealth,e.amount);}break;
      case 'replaceHero':if(ctx.source?.kind==='minion'&&p.board.includes(ctx.source.minion)){
        const w=s.catalog[e.weaponCardId];if(w.kind!=='weapon')break;
        const source=ctx.source.minion;removeBoardMinions(s,ctx.owner,m=>m!==source);p.heroForm=e.form;p.maxHealth=e.health;p.health=e.health;p.armor=0;delete p.shadowformLevel;delete p.heroFrozenThroughTurn;p.heroAttack=0;p.heroPowerUsed=false;p.weapon={attack:w.attack,durability:w.durability,cardId:w.id};
      }break;
      case 'drawOpponentDiscounted':case 'drawDiscounted':{
        const side=e.kind==='drawDiscounted'?ctx.owner:other(ctx.owner),player=s.players[side],card=player.deck[0];
        ops.draw(side,ctx.owner);if(card&&player.hand.includes(card)&&(e.kind!=='drawDiscounted'||s.catalog[card.cardId].cost>=(e.minPrintedCost??0))){const current=card.costDiscount??0;const amount=e.kind==='drawDiscounted'&&e.lockedMana?Math.min(p.lockedMana,e.amount):e.amount;const floor=e.kind==='drawDiscounted'?e.minimum??0:0;card.costDiscount=current+Math.min(amount,Math.max(0,s.catalog[card.cardId].cost-floor-current));}break;
      }
      case 'shadowform':
        if(e.updated){if(p.shadowformLevel)ops.heal(hero(ctx.owner),4,ctx.owner);else{p.shadowformLevel=1;p.shadowformT1100=true;}}
        else if(p.shadowformLevel!==2){p.shadowformLevel=p.shadowformLevel===1?2:1;p.heroPowerUsed=false;}break;
      case 'summonEnemyDeckMinion':{const pool=s.players[other(ctx.owner)].deck.filter(c=>s.catalog[c.cardId]?.kind==='minion');summonNear(pool.length?pool[Math.floor(random(s)*pool.length)].cardId:e.fallbackCardId);break;}
      case 'weaponBurst':{const weapon=p.weapon;if(weapon){p.weapon=null;for(const c of select(s,ctx,e.minionsOnly?'enemyMinions':'enemyCharacters'))dealDamage(c,weapon.attack+(ctx.spellDamage??0));}break;}
      case 'betrayal':{
        const chosen=ctx.chosen;if(chosen?.kind==='minion'){const board=s.players[chosen.player].board,i=board.indexOf(chosen.minion);for(const m of [board[i-1],board[i+1]])if(m&&i>=0)dealDamage({kind:'minion',player:chosen.player,minion:m},chosen.minion.attack,chosen);}break;
      }
      case 'damageSplash':{
        const chosen=ctx.chosen;if(!chosen)break;
        const row=s.players[chosen.player].board;
        const right=chosen.kind==='minion'?row[row.indexOf(chosen.minion)+1]:undefined;
        const pool=e.scope==='chosenAndRight'?[chosen,...(right?[{kind:'minion' as const,player:chosen.player,minion:right}]:[])]:e.scope==='enemyNeighbors'?[chosen,...(chosen.player===ctx.owner?[]:select(s,ctx,'adjacentToChosen'))]:select(s,ctx,e.scope);
        for(const c of pool){
          const same=c.kind==='hero'?chosen.kind==='hero'&&c.player===chosen.player:chosen.kind==='minion'&&c.minion===chosen.minion;
          dealDamage(c,(same?e.amount:e.splash)+(ctx.spellDamage??0));
        }break;
      }
      case 'missiles':{
        const units=e.per==='lockedMana'?p.lockedMana:e.per==='totalOverload'?(p.totalOverload??0):e.per==='weaponDurabilityUsed'?(p.weaponDurabilityUsed??0):1;
        const spellPower=ctx.spellDamage??0,shots=Math.min(e.cap??Infinity,e.count*units)+(e.spellPowerFirstHit?0:spellPower);
        for(let i=0;i<shots*(ctx.spellPowerMultiplier??1);i++){
          if((s as GameState).phase==='finished')break;
          const enemy=other(ctx.owner);const pool=e.target==='randomEnemy'?[hero(enemy),...minions(s,enemy)]:e.target==='randomEnemyMinion'?minions(s,enemy):[hero(0),hero(1),...minions(s,0),...minions(s,1)].filter(c=>e.target!=='randomOtherCharacter'||ctx.source?.kind!=='minion'||c.kind!=='minion'||c.minion!==ctx.source.minion);
          if(!pool.length)break;dealDamage(pool[Math.floor(random(s)*pool.length)],e.amount+(e.spellPowerFirstHit&&i===0?spellPower:0),ctx.source,1);ops.settle();
        }break;
      }
      case 'heal':case 'healFull':{
        const invert=p.board.some(m=>{const d=s.catalog[m.cardId];return m.health>0&&!m.silenced&&d.kind==='minion'&&d.healingToDamage;});
        const enemyInvert=s.activePlayer===ctx.owner&&p.board.some(m=>{const d=s.catalog[m.cardId];return m.health>0&&!m.silenced&&d.kind==='minion'&&d.healingToDamageEnemyOnly;});
        lastHeal=0;lastHealedCharacters=0;
        for(const c of select(s,ctx,e.target,e.tribe,e)){
          const status=c.kind==='hero'?s.players[c.player]:c.minion,missing=(status.maxHealth??RULES.heroHealth)-status.health;
          const units=e.kind==='heal'?(e.per==='partMastery'?partMastery():e.per==='otherFriendlyShields'?otherShields():e.per==='remainingMana'?p.mana:1):1;
          const n=e.kind==='heal'?e.amount*units+(e.bonusIf&&matchesCondition(e.bonusIf.condition)?e.bonusIf.amount:0):missing;
          if(n===0)continue;
          if(invert||enemyInvert&&c.player!==ctx.owner)dealDamage(c,n+(ctx.spellDamage??0));
          else{
            const before=status.health;ops.heal(c,n*(ctx.spellPowerMultiplier??1),ctx.owner);const healed=status.health-before;
            lastHeal+=healed;if(healed>0)lastHealedCharacters++;
            if(healed>0&&e.kind==='heal'&&e.onActual&&c.kind==='minion'&&s.catalog[c.minion.cardId].cost>=(e.onActual.minCost??0)){
              const on=e.onActual;c.minion.attack+=(on.attack??0)+(on.attackFromHealCap===undefined?0:Math.min(healed,on.attackFromHealCap));
              if(on.keyword&&!hasKeyword(c.minion,on.keyword))c.minion.keywords=[...(c.minion.keywords??[]),on.keyword];
            }
          }
        }break;
      }
      case 'deferredDestroy':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const key=e.timing==='endTurn'?'destroyAtEndOf':'destroyAtStartOf';c.minion[key]=[...new Set([...(c.minion[key]??[]),ctx.owner])];}break;
      case 'spendArmorForHealth':{
        const amount=Math.min(p.armor,e.cap);p.armor-=amount;
        for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){c.minion.health+=amount*e.multiplier;c.minion.maxHealth+=amount*e.multiplier;}
        break;
      }
      case 'buffer':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'&&e.amount>=(c.minion.buffer?.amount??0))c.minion.buffer={amount:e.amount,until:ctx.owner};break;
      case 'awardArmorOnKill':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.armorOnKill={turn:s.turn,amount:e.amount};break;
      case 'temporaryStats':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const m=c.minion;m.attack+=e.attack;m.health+=e.health;m.maxHealth+=e.health;m.temporaryAttack=(m.temporaryAttack??0)+e.attack;m.temporaryHealth=(m.temporaryHealth??0)+e.health;}break;
      case 'temporaryStealth':{
        const pool=e.count===undefined?select(s,ctx,e.target,e.tribe,e):select(s,ctx,'friendlyMinions',e.tribe,e);
        const n=Math.min(pool.length,e.count??pool.length);
        for(let i=0;i<n;i++){const [c]=pool.splice(e.count===undefined?0:Math.floor(random(s)*pool.length),1);if(c.kind==='minion')c.minion.stealthUntilStartOf=ctx.owner;}
        break;
      }
      case 'grantDeathrattleSummon':{
        const pool=select(s,ctx,e.target,e.tribe,e);const keep:Character[]=[];
        if(e.limit===undefined)keep.push(...pool);
        else while(pool.length&&keep.length<e.limit){
          const collectible=pool.filter(c=>c.kind==='minion'&&s.catalog[c.minion.cardId].kind!=='coin'&&(s.catalog[c.minion.cardId] as Exclude<Card,{kind:'coin'}>).collectible!==false);
          const choices=e.preferCollectible&&collectible.length?collectible:pool;
          keep.push(pool.splice(pool.indexOf(choices[Math.floor(random(s)*choices.length)]),1)[0]);
        }
        for(const c of keep)if(c.kind==='minion'){
        const id=e.cardId??c.minion.cardId,key=e.inheritAttack?'deathrattleAttackSummons':'deathrattleSummons',previous=c.minion[key]??[];
        if(!e.unique||!previous.includes(id))c.minion[key]=[...previous,id];
        }break;
      }
      case 'consumeChosen':if(ctx.source?.kind==='minion'&&ctx.chosen?.kind==='minion'&&ctx.chosen.minion.health>0){
        const from=ctx.chosen.minion,to=ctx.source.minion;to.attack+=from.attack;to.health+=from.health;to.maxHealth+=from.health;destroy(from);
      }break;
      case 'consumeAdjacent':if(ctx.source?.kind==='minion'){
        const source=ctx.source.minion;for(const c of select(s,ctx,'adjacent'))if(c.kind==='minion'){source.attack+=c.minion.attack;source.health+=c.minion.health;source.maxHealth+=c.minion.health;destroy(c.minion);}
      }break;
      case 'sacrificeBlast':if(ctx.chosen?.kind==='minion'){const n=Math.min(ctx.chosen.minion.attack,e.cap??Infinity);destroy(ctx.chosen.minion);if(e.bonus!==undefined)ops.settle();if((s as GameState).phase!=='finished')for(const c of select(s,ctx,'enemyMinions'))dealDamage(c,n+(e.bonus??0)+(ctx.spellDamage??0));}break;
      case 'grantSpellDamage':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.bonusSpellDamage=(c.minion.bonusSpellDamage??0)+e.amount;break;
      case 'swapSelectedMinionStats':{
        const pair=ctx.chosenTargets??[];
        if(pair.length!==2)break;
        const [left,right]=pair;
        if(left.kind!=='minion'||right.kind!=='minion'||!s.players[ctx.owner].board.includes(left.minion)||!s.players[ctx.owner].board.includes(right.minion))break;
        const a=left.minion,b=right.minion;
        [a.attack,b.attack]=[b.attack,a.attack];
        [a.health,b.health]=[b.health,a.health];
        [a.maxHealth,b.maxHealth]=[b.maxHealth,a.maxHealth];
        a.temporaryAttack=0;b.temporaryAttack=0;
        delete a.temporaryHealth;delete b.temporaryHealth;
        break;
      }
      case 'swapStats':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const m=c.minion,a=m.attack,h=m.health;m.attack=h+(m.auraAttack??0);m.health=a+(m.auraHealth??0);m.maxHealth=m.health;m.temporaryAttack=0;}break;
      case 'swapHandMinion':if(ctx.source?.kind==='minion'){const m=ctx.source.minion,i=p.board.indexOf(m),options=p.hand.filter(x=>s.catalog[x.cardId].kind==='minion'&&s.catalog[x.cardId].cost>=(e.minCost??0));if(i>=0&&options.length){const card=options[Math.floor(random(s)*options.length)];p.hand=p.hand.filter(x=>x!==card);removeBoardMinions(s,ctx.owner,x=>x!==m);p.hand.push({instanceId:m.instanceId,cardId:m.cardId,...(m.startDeckOwner!==undefined?{startDeckOwner:m.startDeckOwner}:{}),...(m.lineage?{lineage:m.lineage}:{})});ops.summon(ctx.owner,card.cardId,card,i);}}break;
      case 'damageWeapon':{const t=s.players[e.side==='friendly'?ctx.owner:other(ctx.owner)],w=t.weapon;if(w){w.durability-=e.amount;if(w.durability<=0)t.weapon=null;}break;}
      case 'doubleAttack':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.attack*=2;break;
      case 'drawOnAttack':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const key=e.afterFirst?'drawAfterFirstAttackOwners':'drawOnAttackOwners';c.minion[key]=[...(c.minion[key]??[]),ctx.owner];};break;
      case 'removeStealth':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){c.minion.keywords=c.minion.keywords?.filter(k=>k!=='stealth');delete c.minion.stealthUntilStartOf;}break;
      case 'drawCostDamage':{const id=ops.drawCard(ctx.owner);if(id)for(const c of select(s,ctx,e.target,e.tribe,e))dealDamage(c,Math.min(s.catalog[id].cost,e.cap??Infinity)+(ctx.spellDamage??0));break;}
      case 'nextSecretFree':p.nextSecretFree=true;break;
      case 'destroyEnemySecrets':s.players[other(ctx.owner)].secrets=[];break;
      case 'reflectDamage':dealDamage(hero(other(ctx.owner)),ctx.eventDamage??0);break;
      case 'redirectAttackSummon':{const m=ops.summon(ctx.owner,e.cardId);if(m)ctx.redirected={kind:'minion',player:ctx.owner,minion:m};break;}
      case 'redirectToFriendly':{const choices=minions(s,ctx.owner);if(choices.length)ctx.redirected=choices[Math.floor(random(s)*choices.length)];break;}
      case 'copyBasicMinion':{
        const subject=ctx.eventTarget;
        if(e.from==='event'&&subject?.kind==='minion'){
          if(e.minCostForArmor!==undefined&&s.catalog[subject.minion.cardId].cost>=e.minCostForArmor)ops.armor(ctx.owner,e.placeArmor??0);
          else{const m=summonNear(subject.minion.cardId);if(m)m.lineage=subject.minion.lineage??subject.minion.instanceId;}
        }else if(e.from==='enemy'){
          const c=select(s,ctx,'randomEnemyMinion',undefined,{maxAttack:e.maxAttack})[0];
          if(c?.kind==='minion'){const m=summonNear(c.minion.cardId);if(m)m.lineage=c.minion.lineage??c.minion.instanceId;}
          else ops.armor(ctx.owner,e.placeArmor??0);
        }break;
      }
      case 'redirectAttackRandom':{const same=(a:Character,b?:Character)=>a.kind==='hero'?b?.kind==='hero'&&a.player===b.player:b?.kind==='minion'&&a.minion===b.minion;const pool=select(s,ctx,'allCharacters').filter(c=>!same(c,ctx.eventTarget)&&!same(c,ctx.eventAttacker));if(pool.length)ctx.redirected=pool[Math.floor(random(s)*pool.length)];break;}
      case 'copyEventMinion':if(ctx.eventTarget?.kind==='minion'){const src=ctx.eventTarget.minion,m=ops.summon(ctx.owner,src.cardId,undefined,undefined,ctx.owner,false);if(m){const {instanceId,originalOwner,attacksRemaining,summonedTurn,attacksMadeThisTurn,enteredOrder}=m;Object.assign(m,structuredClone(src),{instanceId,originalOwner,attacksRemaining,summonedTurn,attacksMadeThisTurn,enteredOrder});delete m.returnController;delete m.startDeckOwner;m.lineage=src.lineage??src.instanceId;if(tracking)observedSummon(s,ctx.owner,m);}}break;
      case 'reviveEventMinion':if(ctx.eventTarget?.kind==='minion'){const m=summonNear(ctx.eventTarget.minion.cardId,ctx.eventTarget);if(m){m.health=1;m.lineage=ctx.eventTarget.minion.lineage??ctx.eventTarget.minion.instanceId;m.revivedTurn=s.turn;}}break;
      case 'attackToHealth':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){c.minion.attack=c.minion.health+(c.minion.auraAttack??0);c.minion.temporaryAttack=0;}break;
      case 'buffFromEventAmount':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const n=ctx.eventAmount??0;c.minion.attack+=e.attack*n;c.minion.health+=e.health*n;c.minion.maxHealth+=e.health*n;}break;
      case 'buff':{
        const n=e.per==='otherFriendlyMinions'?minions(s,ctx.owner).filter(c=>ctx.source?.kind!=='minion'||c.kind!=='minion'||c.minion!==ctx.source.minion).length:e.per==='hand'?p.hand.length:e.per==='enemyHand'?s.players[other(ctx.owner)].hand.length:e.per==='friendlyWeaponAttack'?p.weapon?.attack??0:e.per==='previousCards'?Math.max(0,p.cardsPlayedThisTurn-1)
          :e.per==='friendlyMechs'?select(s,ctx,'friendlyMinions','mech').length
          :e.per==='otherFriendlyShields'?otherShields()
          :e.per==='partMastery'?partMastery()
          :e.per==='partsPlayedThisTurn'?(p.partsPlayedThisTurn??0)
          :e.per==='damagedOtherFriendlyMinions'?select(s,ctx,'damagedOtherFriendlyMinions').length
          :e.per==='deadMechPairs'?Math.floor((p.mechDeaths??[]).filter(d=>ctx.source?.kind!=='minion'||d.lineage!==(ctx.source.minion.lineage??ctx.source.minion.instanceId)).length/2):1;
        for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){c.minion.attack+=e.attack*n;const health=e.health*(e.attackPer?1:n);c.minion.health+=health;c.minion.maxHealth+=health;}break;
      }
      case 'multiplyHealth':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const gain=c.minion.health*(e.factor-1);c.minion.health+=gain;c.minion.maxHealth+=gain;}break;
      case 'destroy':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')destroy(c.minion);else if(e.target==='chosen'&&s.players[c.player].heroForm==='jaraxxus')s.players[c.player].health=0;break;
      case 'freezeExistingDamage':{
        const enemies=minions(s,other(ctx.owner));
        const frozen=enemies.filter(c=>c.kind==='minion'&&c.minion.frozenThroughTurn!==undefined);
        for(const c of enemies)freeze(s,c,ctx.owner);
        for(const c of frozen)dealDamage(c,e.amount+(ctx.spellDamage??0));
        break;
      }
      case 'copyDeathToHand':if(ctx.eventTarget?.kind==='minion')ops.addCard(ctx.owner,ctx.eventTarget.minion.cardId,false,e.discount);break;
      case 'protectLowestFriendly':{
        const c=select(s,ctx,'lowestFriendlyMinion')[0];
        if(c?.kind==='minion'){if(!hasKeyword(c.minion,'divineShield'))c.minion.keywords=[...(c.minion.keywords??[]),'divineShield'];ops.heal(c,e.amount,ctx.owner);}
        break;
      }
      case 'bind':
        for(const c of select(s,ctx,e.target,e.tribe,e)){
          if(e.independent)bind(s,c);
          else freeze(s,c,ctx.owner);
        }
        break;
      case 'bindSelected':for(const c of ctx.chosenTargets??[])freeze(s,c,ctx.owner);break;
      case 'grantPirateCoin':for(const m of p.board)if(m.health>0)m.pirateCoins=(m.pirateCoins??0)+1;break;
      case 'freeze':for(const c of select(s,ctx,e.target,e.tribe,e))freeze(s,c,ctx.owner);break;
      case 'silence':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
        const m=c.minion,def=s.catalog[m.cardId];if(def.kind!=='minion')continue;
        if(tracking&&(!m.silenced||m.keywords?.length||m.attack!==def.attack+(m.auraAttack??0)||m.maxHealth!==def.health+(m.auraHealth??0)||m.frozenThroughTurn!==undefined))
          emitCombat(s,{kind:'silence',owner:ctx.owner});
        m.silenced=true;m.keywords=[];delete m.imprisonedMinion;delete m.immuneThisTurn;delete m.frozenThroughTurn;delete m.boundThroughTurn;delete m.destroyAtStartOf;delete m.destroyAtEndOf;delete m.stealthUntilStartOf;delete m.deathrattleSummons;delete m.deathrattleAttackSummons;delete m.attackDebuffs;delete m.appliedAttackDebuff;delete m.temporaryWindfury;delete m.temporaryCharge;delete m.temporaryRush;delete m.attackLossUntilStart;delete m.startTurnAttackBonus;delete m.temporaryHealth;delete m.armorOnKill;delete m.drawOnAttackOwners;delete m.drawAfterFirstAttackOwners;delete m.tauntUntilStartOf;delete m.bonusSpellDamage;delete m.buffer;delete m.auraWindfury;m.temporaryAttack=0;m.attack=(m.transformedBaseAttack??def.attack)+(m.auraAttack??0);const oldMax=m.maxHealth;m.maxHealth=(m.transformedBaseHealth??def.health)+(m.auraHealth??0);m.health=Math.min(m.health+Math.max(0,m.maxHealth-oldMax),m.maxHealth);m.attacksRemaining=m.summonedTurn===s.turn||((m.attacksMadeThisTurn??0)>0)?0:Math.min(m.attacksRemaining,1);
        const former=m.returnController;delete m.returnController;
        if(former!==undefined&&former!==c.player){if(boardSize(s,former)>=RULES.maxBoard)destroy(m);else{removeBoardMinions(s,c.player,x=>x!==m);m.attacksRemaining=0;insertBoardMinion(s,former,boardSize(s,former),m);}}
      }break;
      case 'markPrey':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.preyMark={owner:ctx.owner,turn:s.turn};break;
      case 'copyPrintedStats':if(ctx.chosen?.kind==='minion'&&ctx.source?.kind==='minion'){const t=ctx.chosen.minion,def=s.catalog[t.cardId],m=ctx.source.minion;if(def.kind==='minion'){m.attack=(t.transformedBaseAttack??def.attack)+(m.auraAttack??0);m.health=m.maxHealth=(t.transformedBaseHealth??def.health)+(m.auraHealth??0);}}break;
      case 'reducePermanentAttack':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')c.minion.attack=c.minion.attack>=(e.setToOneAt??Infinity)?1:Math.max(0,c.minion.attack-e.amount);break;
      case 'reduceAttackUntilSourceTurn':
        for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
          const minion=c.minion,amount=Math.min(minion.attack,e.amount);
          if(amount>0){minion.attack-=amount;(minion.attackLossUntilStart??=[]).push({owner:ctx.owner,amount});}
        }
        break;
      case 'reduceAttack':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')(c.minion.attackDebuffs??=[]).push({amount:e.amount,expires:s.turn+1});break;
      case 'returnBoard':{
        const returned:CardInstance[]=[];
        const all=select(s,ctx,'allMinions').sort((a,b)=>(a.kind==='minion'?a.minion.enteredOrder??0:0)-(b.kind==='minion'?b.minion.enteredOrder??0:0));
        for(const c of all)if(c.kind==='minion'){
          const player=s.players[c.player],m=c.minion;if(player.hand.length>=RULES.maxHand){destroy(m);continue;}
          removeBoardMinions(s,c.player,x=>x!==m);const {instanceId,cardId,startDeckOwner,lineage}=m;
          const copy={instanceId,cardId,startDeckOwner,lineage};player.hand.push(copy);if(c.player===ctx.owner)returned.push(copy);
        }
        if(returned.length&&e.discountFriendly)returned[Math.floor(random(s)*returned.length)].costDiscount=e.discountFriendly;
        break;
      }
      case 'bounce':for(const c of select(s,ctx,e.target,e.tribe,e).sort((a,b)=>(a.kind==='minion'?a.minion.enteredOrder??0:0)-(b.kind==='minion'?b.minion.enteredOrder??0:0)))if(c.kind==='minion'){
        comboApplied=true;const p=s.players[c.player];if(p.hand.length<RULES.maxHand){removeBoardMinions(s,c.player,m=>m!==c.minion);successfulBounce=true;
          const discount=e.perMech?Math.min(Math.max(0,s.catalog[c.minion.cardId].cost-(e.minimum??0)),p.board.filter(m=>{const d=s.catalog[m.cardId];return m.health>0&&d.kind==='minion'&&d.tribe==='mech';}).length):e.discount===undefined?undefined:e.minimum===undefined?e.discount:Math.min(e.discount,Math.max(0,s.catalog[c.minion.cardId].cost-e.minimum));
          p.hand.push({instanceId:c.minion.instanceId,cardId:c.minion.cardId,...(c.minion.startDeckOwner!==undefined?{startDeckOwner:c.minion.startDeckOwner}:{}),...(c.minion.lineage?{lineage:c.minion.lineage}:{}),...(discount?{costDiscount:discount}:{})});}else if(!e.preserveOnOverflow)destroy(c.minion);
      }break;
      case 'randomTransform':case 'transform':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
        const choices=e.kind==='randomTransform'?randomPool(e.cardIds):undefined;
        if(choices?.length===0)continue;
        const m=c.minion,def=s.catalog[e.kind==='transform'?e.cardId:choices![Math.floor(random(s)*choices!.length)]];
        if(def?.kind!=='minion')continue;
        if(tracking)clearMortal(s,m);m.cardId=def.id;delete m.imprisonedMinion;delete m.usedUnstealthedMinionAttackBonus;
        m.transformedBaseAttack=e.kind==='transform'?e.baseAttack:undefined;m.transformedBaseHealth=e.kind==='transform'?e.baseHealth:undefined;
        m.attack=m.transformedBaseAttack??def.attack;m.health=m.maxHealth=m.transformedBaseHealth??def.health;m.keywords=[...(def.keywords??[])];m.auraAttack=0;m.auraHealth=0;m.temporaryAttack=0;delete m.silenced;delete m.immuneThisTurn;delete m.frozenThroughTurn;delete m.boundThroughTurn;delete m.destroyAtStartOf;delete m.destroyAtEndOf;delete m.stealthUntilStartOf;delete m.deathrattleSummons;delete m.deathrattleAttackSummons;delete m.attackDebuffs;delete m.appliedAttackDebuff;delete m.temporaryWindfury;delete m.temporaryCharge;delete m.temporaryRush;delete m.attackLossUntilStart;delete m.startTurnAttackBonus;delete m.temporaryHealth;delete m.armorOnKill;delete m.drawOnAttackOwners;delete m.drawAfterFirstAttackOwners;delete m.tauntUntilStartOf;delete m.bonusSpellDamage;delete m.buffer;delete m.auraWindfury;delete m.auraCharge;delete m.auraRush;
        m.summonedTurn=s.turn;m.attacksMadeThisTurn=0;m.attacksRemaining=c.player===s.activePlayer&&(m.keywords.includes('charge')||m.keywords.includes('rush'))?(m.keywords.includes('windfury')?2:1):0;m.enteredOrder=s.nextEntryOrder??1;s.nextEntryOrder=m.enteredOrder+1;
        // Transformation replaces the temporary control enchantment; the new
        // minion stays on its current controller's side.
        delete m.returnController;delete m.startDeckOwner;delete m.preyMark;delete m.attackBlockedThrough;delete m.minionSpellBoost;delete m.healedByOwnSide;m.originalOwner=c.player;
      }break;
      case 'control':case 'temporaryControl':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'&&c.player!==ctx.owner&&boardSize(s,ctx.owner)<RULES.maxBoard){const m=c.minion;removeBoardMinions(s,c.player,x=>x!==m);m.originalOwner??=c.player;
        if(e.kind==='temporaryControl'){m.returnController=c.player;m.attacksRemaining=s.activePlayer===ctx.owner?(hasKeyword(m,'windfury')?2:1):0;}
        else{delete m.returnController;m.attacksRemaining=(hasKeyword(m,'charge')||hasKeyword(m,'rush'))&&s.activePlayer===ctx.owner?(hasKeyword(m,'windfury')?2:1):0;}
        m.summonedTurn=s.turn;m.attacksMadeThisTurn=0;insertBoardMinion(s,ctx.owner,boardSize(s,ctx.owner),m);}break;
      case 'setStats':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){const m=c.minion;if(e.attack!==undefined){m.attack=e.attack+(m.auraAttack??0);m.temporaryAttack=0;}if(e.health!==undefined){m.maxHealth=e.health+(m.auraHealth??0);m.health=m.maxHealth;}}break;
      case 'limitedWindfury':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
        const m=c.minion,previous=m.temporaryWindfury;
        const grant=previous?.grant??!m.keywords?.includes('windfury');
        const alreadyRestricted=previous!==undefined&&previous.minionsOnlyOnSecondAttack!==false;
        m.temporaryWindfury={turn:s.turn,grant,combatAttack:Math.max(previous?.combatAttack??0,e.combatAttack??0),minionsOnlyOnSecondAttack:alreadyRestricted||e.minionsOnlyOnSecondAttack!==false};
        if(grant&&!m.keywords?.includes('windfury'))m.keywords=[...(m.keywords??[]),'windfury'];
        if(c.player===s.activePlayer&&(m.summonedTurn!==s.turn||hasKeyword(m,'charge')||hasKeyword(m,'rush')||m.returnController!==undefined))m.attacksRemaining=Math.max(m.attacksRemaining,2-(m.attacksMadeThisTurn??0));
      }break;
      case 'temporaryRush':
        for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
          const minion=c.minion;minion.temporaryRush=true;
          if(c.player===s.activePlayer)minion.attacksRemaining=Math.max(minion.attacksRemaining,(hasKeyword(minion,'windfury')?2:1)-(minion.attacksMadeThisTurn??0));
        }
        break;
      case 'temporaryCharge':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion')temporaryCharge(c.minion,c.player===s.activePlayer);break;
      case 'temporaryAttack':{
        const amount=e.amount*(e.per==='lockedMana'?p.lockedMana:e.per==='targetAttack'&&ctx.chosen?.kind==='minion'?ctx.chosen.minion.attack:1);
        for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'){
          const m=c.minion;m.attack+=amount;
          if(e.untilNextOwnTurn)m.startTurnAttackBonus={amount:(m.startTurnAttackBonus?.amount??0)+amount,player:ctx.owner};
          else m.temporaryAttack=(m.temporaryAttack??0)+amount;
        }else s.players[c.player].heroAttack+=amount;
        break;
      }
      case 'giveKeyword':for(const c of select(s,ctx,e.target,e.tribe,e))if(c.kind==='minion'&&!c.minion.keywords?.includes(e.keyword)){
        const m=c.minion;m.keywords=[...(m.keywords??[]),e.keyword];
        if(tracking&&c.player===ctx.owner&&e.keyword==='divineShield')emitCombat(s,{kind:'shieldGain',owner:ctx.owner});
        if(c.player===s.activePlayer&&(e.keyword==='charge'||e.keyword==='rush'||e.keyword==='windfury')&&(m.summonedTurn!==s.turn||hasKeyword(m,'charge')||hasKeyword(m,'rush')||m.returnController!==undefined))m.attacksRemaining=Math.max(m.attacksRemaining,(hasKeyword(m,'windfury')?2:1)-(m.attacksMadeThisTurn??0));
      }break;
      case 'drawEventOwner':if(ctx.eventOwner!==undefined)ops.draw(ctx.eventOwner);break;
      case 'draw':{
        const units=e.per==='damagedFriendlyCharacters'?(p.health<(p.maxHealth??RULES.heroHealth)?1:0)+select(s,ctx,'friendlyMinions').filter(c=>c.kind==='minion'&&c.minion.health<c.minion.maxHealth).length
          :e.per==='enemyHandDifference'?Math.max(0,s.players[other(ctx.owner)].hand.length-p.hand.length)
          :e.per==='friendlyMinions'?select(s,ctx,'friendlyMinions').length
          :e.per==='friendlyDeaths'?(p.collectibleDeaths?.turn===s.turn?p.collectibleDeaths.count:0)
          :e.per==='chosenCost'?(ctx.chosen?.kind==='minion'?s.catalog[ctx.chosen.minion.cardId].cost:0)
          :e.per==='lastHealedCharacters'?lastHealedCharacters
          :e.per==='tribes'?new Set(select(s,ctx,'otherFriendlyMinions').map(c=>getTribe(s,c)).filter(t=>t&&t!=='none')).size:1;
        const n=Math.min(e.cap??Infinity,Math.ceil(e.amount*units/(e.divisor??1)));
        const owners=e.side==='both'?[ctx.owner,other(ctx.owner)]:[e.side==='enemy'?other(ctx.owner):ctx.owner];
        for(const owner of owners)for(let i=0;i<n;i++){if((s as GameState).phase==='finished')break;ops.draw(owner,ctx.owner);}break;
      }
      case 'manaFromChosenCost':if(ctx.chosen?.kind==='minion')p.mana=Math.min(RULES.maxMana,p.mana+Math.min(e.cap,Math.ceil(s.catalog[ctx.chosen.minion.cardId].cost/e.divisor)));break;
      case 'gainMana':p.mana=Math.min(RULES.maxMana,p.mana+e.amount);break;
      case 'reserveCost':{
        const owner=e.side==='friendly'?ctx.owner:other(ctx.owner),receiver=s.players[owner];
        const from=owner===s.activePlayer?s.turn+(e.nextTurn?2:0):s.turn+1;
        const units=e.per==='distinctParts'?(p.partIdsThisTurn?.length??0):e.per==='largeInHand'?p.hand.filter(item=>{const c=s.catalog[item.cardId];return c.kind==='minion'&&c.cost>=6;}).length:1;
        const amount=Math.sign(e.amount)*Math.min(e.cap??Infinity,Math.abs(e.amount)*units);
        if(!amount)break;
        const pending={cardKind:e.cardKind,tribe:e.tribe,minCost:e.minCost,amount,bonusAtCost:e.bonusAtCost,minimum:e.minimum,from,until:from+(e.throughNextOwnTurn?2:0),dynamic:e.per};
        const costs=receiver.reservedCosts??=[];
        const match=costs.findIndex(c=>c.cardKind===pending.cardKind&&c.tribe===pending.tribe&&c.minCost===pending.minCost&&c.minimum===pending.minimum&&c.bonusAtCost===pending.bonusAtCost&&c.from===from&&c.dynamic===pending.dynamic&&Math.sign(c.amount)===Math.sign(amount));
        if(match<0)costs.push(pending);else if(Math.abs(amount)>Math.abs(costs[match].amount))costs[match]=pending;
        break;
      }
      case 'gainCrystal':{
        const who=e.side==='enemy'?other(ctx.owner):ctx.owner,receiver=s.players[who],gain=Math.min(RULES.maxMana-receiver.maxMana,e.amount);
        if(receiver.maxMana===RULES.maxMana){if(e.overflowCardId)ops.addCard(who,e.overflowCardId);if(e.drawAtCap)ops.draw(who,ctx.owner);}
        if(gain)for(const m of abilitySources(s,who,'crystalGrowth')){m.attack+=gain;m.health+=gain;m.maxHealth+=gain;}
        receiver.maxMana+=gain;if(e.filled)receiver.mana=Math.min(RULES.maxMana,receiver.mana+gain);break;
      }
      case 'modifyLargeHand':{
        const eligible=largeHandCards(s.catalog,p.hand);
        if(e.mode==='choose'){
          if(eligible.length)s.pendingChoice={owner:ctx.owner,cards:eligible,handDiscount:e.discount};
          break;
        }
        const selected=e.mode==='random'&&eligible.length?[eligible[Math.floor(random(s)*eligible.length)]]:eligible;
        for(const item of selected){
          discountHeldCard(s,ctx.owner,item,e.discount);
          if(e.shield&&!item.handKeywords?.includes('divineShield'))(item.handKeywords??=[]).push('divineShield');
        }
        break;
      }
      case 'chooseTopDeck':{const cards=p.deck.splice(0,e.count);if(cards.length)s.pendingChoice={owner:ctx.owner,cards,...(e.bottomOthers?{bottomOthers:true}:{})};break;}
      case 'overload':p.pendingOverload=Math.min(RULES.maxMana,p.pendingOverload+e.amount);ops.overload(ctx.owner);break;
      case 'loseCrystal':p.maxMana=Math.max(0,p.maxMana-e.amount);p.mana=Math.min(p.mana,p.maxMana);p.lockedMana=Math.min(p.lockedMana,p.maxMana);break;
      case 'drawTribe':case 'searchDeck':{
        const seen=e.kind==='searchDeck'&&e.distinct?new Set<string>():undefined;
        lastSearch=0;let count=e.count;
        if(e.kind==='searchDeck'&&e.sourceLimit!==undefined&&ctx.source?.kind==='minion'){
          const m=ctx.source.minion,key=m.lineage??m.instanceId,uses=p.lifetimeCardUses??={};
          if((uses[key]??0)>=e.sourceLimit)break;uses[key]=(uses[key]??0)+1;
        }
        for(let i=0;i<count;i++){
          const choices:number[]=[];
          for(const [index,card] of p.deck.entries()){
            const def=s.catalog[card.cardId];
            if(e.kind==='drawTribe'){
              if(def.kind!=='minion'||def.tribe!==e.tribe)continue;
            }else if((e.cardKind!==undefined&&def.kind!==e.cardKind)
              ||(e.tribe!==undefined&&(def.kind!=='minion'||def.tribe!==e.tribe))
              ||def.cost<(e.minCost??0)||def.cost>(e.maxCost??Infinity)
              ||seen?.has(card.cardId))continue;
            choices.push(index);
          }
          if(!choices.length){
            if(e.kind==='drawTribe'&&e.fallbackCardId)ops.addCard(ctx.owner,e.fallbackCardId);
            else break;
            continue;
          }
          if(i===0&&e.kind==='searchDeck'&&e.minCandidatesForExtra!==undefined&&choices.length>=e.minCandidatesForExtra)count++;
          const highest=e.kind==='searchDeck'&&e.highestCost?Math.max(...choices.map(index=>s.catalog[p.deck[index].cardId].cost)):undefined;
          const eligible=highest===undefined?choices:choices.filter(index=>s.catalog[p.deck[index].cardId].cost===highest);
          const [card]=p.deck.splice(eligible[Math.floor(random(s)*eligible.length)],1);
          seen?.add(card.cardId);lastSearch++;
          if(e.kind==='searchDeck'&&e.halveCost)card.costDiscount=Math.max(card.costDiscount??0,Math.floor(s.catalog[card.cardId].cost/2));
          const burned=p.hand.length>=RULES.maxHand;
          if(!burned){
            p.hand.push(card);
            if(e.kind==='searchDeck'&&e.discount)discountHeldCard(s,ctx.owner,card,e.discount);
          }
          emitVisual(s,{kind:'draw',side:ctx.owner,burned,...(burned?{burnedCardId:card.cardId}:{})});
          if(!burned){
            if(tracking)emitCombat(s,{kind:'draw',owner:ctx.owner});
          }
        }
        break;
      }
      case 'deployFromZone':{
        const list=p[e.zone],seen=new Set<string>();
        for(let i=0;i<e.count&&boardSize(s,ctx.owner)<RULES.maxBoard;i++){
          let options=list.filter(item=>{const card=s.catalog[item.cardId];return card.kind==='minion'&&card.cost>=e.minCost&&card.cost<=(e.maxCost??Infinity)&&(!e.tribe||card.tribe===e.tribe)&&!seen.has(card.id);});
          if(!options.length)break;
          if(e.selection==='highestCost'){
            const price=(item:CardInstance)=>currentCost(s.catalog[item.cardId],s.catalog,ctx.owner,[s.players[0].board,s.players[1].board],p.weapon,item.costDiscount,p.nextSecretFree,p.minionsPlayedThisTurn,{...p,handCount:p.hand.length,turn:s.turn});
            const highest=Math.max(...options.map(price));
            options=options.filter(item=>price(item)===highest);
          }
          const item=options[Math.floor(random(s)*options.length)];
          list.splice(list.indexOf(item),1);
          const m=summonNear(item.cardId,ctx.source,item);
          if(m&&e.cannotAttackNextOwnTurn)m.attackBlockedThrough=s.turn+(s.activePlayer===ctx.owner?2:1);
          if(m&&e.buff){m.attack+=e.buff.attack;m.health+=e.buff.health;m.maxHealth+=e.buff.health;}
          if(m&&e.selfDamageBonus!==undefined)dealDamage(hero(ctx.owner),s.catalog[item.cardId].cost+e.selfDamageBonus);
          if(e.distinct)seen.add(item.cardId);
          ops.settle();if((s as GameState).phase==='finished')break;
        }break;
      }
      case 'recoverDeployments':{
        const pool=deployedTypes(p.deployments,s.catalog,ctx.source?.kind==='minion'?ctx.source.minion.cardId:'',{tribe:e.tribe,deceased:true});
        if(e.mode==='copy'){for(const id of pool)ops.addCard(ctx.owner,id,false,e.discount);break;}
        const count=(e.count??1)+(e.extraAt!==undefined&&pool.length>=e.extraAt?1:0);
        for(let i=0;i<count&&pool.length&&boardSize(s,ctx.owner)<RULES.maxBoard;i++){
          const id=pool.splice(Math.floor(random(s)*pool.length),1)[0],m=summonNear(id);
          if(m){m.revivedTurn=s.turn;m.lineage=p.deployments?.find(d=>d.cardId===id&&d.died)?.instanceId;}
        }
        break;
      }
      case 'copyPlayedSpells':{
        const pool=[...(e.pool==='cheapThisTurn'?p.cheapOriginalSpells??[]:p.originalRemovalSpells??[])];
        for(let i=0;i<e.count&&pool.length;i++)ops.addCard(ctx.owner,pool.splice(Math.floor(random(s)*pool.length),1)[0]);
        break;
      }
      case 'healFromSelfDamage':if(ctx.source?.kind==='minion'&&p.selfDamageHealth){
        const before=p.health;ops.heal(hero(ctx.owner),p.selfDamageHealth,ctx.owner);ctx.source.minion.attack+=p.health-before;
        break;
      }break;
      case 'recoverHealed':{
        const ownId=ctx.source?.kind==='minion'?ctx.source.minion.cardId:undefined;
        const pool=(p.healedDeaths??[]).filter(id=>id!==ownId);
        const count=Math.floor((p.minionHealing??0)/6);
        for(let i=0;i<count&&pool.length&&boardSize(s,ctx.owner)<RULES.maxBoard;i++)summonNear(pool.splice(Math.floor(random(s)*pool.length),1)[0]);
        break;
      }
      case 'recoverSmallMechs':{
        const pool=(p.smallMechDeaths??[]).filter(d=>d.turn===s.turn&&!d.revived);
        while(pool.length&&boardSize(s,ctx.owner)<RULES.maxBoard){
          const d=pool.splice(Math.floor(random(s)*pool.length),1)[0],m=summonNear(d.cardId);
          if(m){m.lineage=d.lineage;m.revivedTurn=s.turn;d.revived=true;}
        }break;
      }
      case 'partSpellBonus':if(ctx.source?.kind==='minion'){const m=ctx.source.minion;m.minionSpellBoost={turn:s.turn,amount:(m.minionSpellBoost?.turn===s.turn?m.minionSpellBoost.amount:0)+1};}break;
      case 'copyPartEvent':if(ctx.partCopy&&!ctx.partCopy.used&&!ctx.partCopy.forbidden&&ctx.eventCardId&&isPart(s.catalog[ctx.eventCardId])){ctx.partCopy.used=true;ops.addCard(ctx.owner,ctx.eventCardId,true);}break;
      case 'reclaimParts':for(const id of p.partIdsUsed??[])ops.addCard(ctx.owner,id,true);break;
      case 'discardParts':{
        const discarded=p.hand.filter(item=>isPart(s.catalog[item.cardId]));
        p.hand=p.hand.filter(item=>!isPart(s.catalog[item.cardId]));
        for(const item of discarded){emitVisual(s,{kind:'discard',side:ctx.owner,cardId:item.cardId});log(s,ctx.owner,`${s.catalog[item.cardId].name} 버림`);}
        if(ctx.source?.kind==='minion'){const m=ctx.source.minion,n=discarded.length;m.attack+=(e.attack??0)*n;m.health+=(e.health??0)*n;m.maxHealth+=(e.health??0)*n;}
        break;
      }
      case 'gainParts':{
        const pool=Object.values(s.catalog).filter(isPart);if(!pool.length)break;
        const units=e.per==='otherStealth'?select(s,ctx,'otherFriendlyMinions',undefined,{keywordFilter:'stealth'}).length
          :e.per==='otherMechPairs'?Math.floor(select(s,ctx,'otherFriendlyMinions','mech').length/2):1;
        const count=Math.min(e.cap??Infinity,e.count*units+(e.plus??0));
        for(let i=0;i<count&&pool.length;i++){const index=Math.floor(random(s)*pool.length);ops.addCard(ctx.owner,pool[index].id);if(e.distinct)pool.splice(index,1);}
        break;
      }
      case 'modifyHandMinions':{
        let pool=p.hand.filter(item=>{const c=s.catalog[item.cardId];return c.kind==='minion'&&c.cost>=(e.minCost??0)&&(!e.tribe||c.tribe===e.tribe)&&c.tribe!==e.excludeTribe&&(!e.matchTauntOrMech||c.tribe==='mech'||c.keywords?.includes('taunt')||item.handKeywords?.includes('taunt'));});
        let attack=e.attack;
        if(!pool.length&&e.fallback){pool=p.hand.filter(item=>{const c=s.catalog[item.cardId];return c.kind==='minion'&&c.tribe===e.fallback?.tribe;});attack=e.fallback.attack;}
        if(e.lowestCost&&pool.length){
          const price=(card:CardInstance)=>currentCost(s.catalog[card.cardId],s.catalog,ctx.owner,[s.players[0].board,s.players[1].board],p.weapon,card.costDiscount,p.nextSecretFree,p.minionsPlayedThisTurn,{...p,handCount:p.hand.length,turn:s.turn,zeroCostCopy:card.zeroCostCopy});
          const cheapest=Math.min(...pool.map(price));pool=pool.filter(card=>price(card)===cheapest);
        }
        if(e.randomOne&&pool.length)pool=[pool[Math.floor(random(s)*pool.length)]];
        if(e.limit!==undefined&&pool.length>e.limit){const choices=[];for(let i=0;i<e.limit;i++)choices.push(pool.splice(Math.floor(random(s)*pool.length),1)[0]);pool=choices;}
        for(const c of pool){
          if(attack)c.handAttack=(c.handAttack??0)+attack;
          if(e.health)c.handHealth=(c.handHealth??0)+e.health;
          if(e.discount)c.costDiscount=(c.costDiscount??0)+e.discount;
          if(e.keyword&&!c.handKeywords?.includes(e.keyword))c.handKeywords=[...(c.handKeywords??[]),e.keyword];
        }break;
      }
      case 'discard':{
        for(let i=0;i<e.amount&&p.hand.length;i++){
          const [discarded]=p.hand.splice(Math.floor(random(s)*p.hand.length),1);
          emitVisual(s,{kind:'discard',side:ctx.owner,cardId:discarded.cardId});
          log(s,ctx.owner,`${s.catalog[discarded.cardId].name} 버림`);
        }
        break;
      }
      case 'addRandomCard':case 'addCard':{
        const owners=e.side==='both'?[ctx.owner,other(ctx.owner)]:[e.side==='enemy'?other(ctx.owner):ctx.owner];
        for(const owner of owners){
          const choices=e.kind==='addCard'?[e.cardId]:randomPool(e.cardIds,owner);
          for(let i=0;i<e.count&&choices.length;i++)ops.addCard(owner,e.kind==='addCard'?e.cardId:choices[Math.floor(random(s)*choices.length)]);
        }
        break;
      }
      case 'addCardNextTurn':if(!e.oncePerLineage||!ctx.noDelayedReturn){const key=e.oncePerLineage?'nextTurnNonReturningCards':'nextTurnCards';(p[key]??=[]).push(e.cardId);comboApplied=true;}break;
      case 'destroyWeapon':s.players[e.side==='friendly'?ctx.owner:other(ctx.owner)].weapon=null;break;
      case 'buffWeapon':if(p.weapon){p.weapon.attack+=e.attack;p.weapon.durability+=e.durability;}else if(e.equipIfMissing){p.weapon={...e.equipIfMissing};ops.weaponEquipped(ctx.owner);}break;
      case 'protectMinionsThisTurn':p.protectMinionsThisTurn=true;break;
      case 'copyEnemyCard':{
        let pool=s.players[other(ctx.owner)][e.zone].filter(item=>{const c=s.catalog[item.cardId];return (!e.collectibleOnly||c.kind!=='coin'&&c.collectible!==false&&(!p.generationPool||p.generationPool.includes(c.id)))&&(!e.minionOnly||c.kind==='minion');});
        for(let i=0;i<e.count&&pool.length;i++){
          const c=pool.splice(Math.floor(random(s)*pool.length),1)[0];
          ops.addCard(ctx.owner,c.cardId,c.noPartRecursion,s.catalog[c.cardId].cost>=6?e.discountLarge:0,c.noDelayedReturn);
          if(e.distinct)pool=pool.filter(item=>item.cardId!==c.cardId);
        }break;
      }
      case 'armorFromLastDamage':ops.armor(ctx.owner,ctx.eventAmount??0);break;
      case 'armor':{
        const units=e.per==='otherFriendlyShields'?otherShields():e.per==='damagedOtherFriendlyMinions'?select(s,ctx,'damagedOtherFriendlyMinions').length:e.per==='partMastery'?partMastery():e.per==='totalOverload'?(p.totalOverload??0):e.per==='weaponDurabilityUsed'?(p.weaponDurabilityUsed??0):e.per==='heroHealing'?(p.heroHealing??0):1;
        ops.armor(ctx.owner,e.amount*units);break;
      }
      case 'heroAttack':p.heroAttack+=e.amount;break;
      case 'summon':{
        const count=e.count+(e.countMax===undefined?0:Math.floor(random(s)*(e.countMax-e.count+1)));
        const multiplier=e.per==='enemyMinions'?minions(s,other(ctx.owner)).length
          :e.per==='sourceAttack'?(ctx.source?.kind==='minion'?ctx.source.minion.attack:0)
          :e.per==='missingHeroHealth'?(p.maxHealth??RULES.heroHealth)-p.health
          :e.per==='spellsPlayed'?(p.printedSpellsThisTurn?.length??1)
          :e.per==='deployedTypes'?deployedTypes(p.deployments,s.catalog,ctx.source?.kind==='minion'?ctx.source.minion.cardId:'',{tribe:e.tribe}).length
          :e.per==='friendlyShields'?select(s,ctx,'friendlyMinions',undefined,{keywordFilter:'divineShield'}).length:1;
        const limit=Math.min(e.limit??RULES.maxBoard,(e.plus??0)+Math.floor(count*multiplier/(e.divisor??1)));
        for(let i=0;i<limit;i++){
          const m=e.side==='enemy'?ops.summon(other(ctx.owner),e.cardId,undefined,undefined,ctx.owner):summonNear(e.cardId);
          if(m&&e.buffAttack)m.attack+=e.buffAttack;
          if(m&&e.buffHealth){m.health+=e.buffHealth;m.maxHealth+=e.buffHealth;}
          if(m&&e.attack!==undefined)m.attack=e.attack;
          if(m&&e.health!==undefined)m.health=m.maxHealth=e.health;
          if(m&&e.inheritAttack&&ctx.source?.kind==='minion')m.attack=Math.max(0,ctx.source.minion.attack);
          if(m&&e.temporaryTaunt&&!hasKeyword(m,'taunt')){m.tauntUntilStartOf=ctx.owner;m.keywords=[...(m.keywords??[]),'taunt'];}
          if(m&&e.keyword&&!hasKeyword(m,e.keyword))m.keywords=[...(m.keywords??[]),e.keyword];
          if(m&&e.temporaryCharge)temporaryCharge(m,s.activePlayer===ctx.owner);
          if(m&&e.side!=='enemy')comboApplied=true;
        }
        break;
      }
      case 'summonUniqueRandom':{const options=uniqueSummonChoices(s,ctx.owner,e.cardIds);if(options.length){const m=summonNear(options[Math.floor(random(s)*options.length)]);if(m&&e.buff){m.attack+=e.buff.attack;m.health+=e.buff.health;m.maxHealth+=e.buff.health;}}break;}
      case 'summonRandom':{
        const pool=randomPool(e.cardIds);
        if(e.count===undefined){
          if(pool.length)summonNear(pool[Math.floor(random(s)*pool.length)]);
          break;
        }
        const choices=[...pool];
        const count=Math.min(e.count,choices.length,RULES.maxBoard-boardSize(s,ctx.owner));
        for(let i=0;i<count;i++){
          const [cardId]=choices.splice(Math.floor(random(s)*choices.length),1);
          summonNear(cardId);
        }
        break;
      }
      case 'equip':{const w=e.cardId?s.catalog[e.cardId]:undefined;p.weapon={attack:w?.kind==='weapon'?w.attack:e.attack,durability:w?.kind==='weapon'?w.durability:e.durability,...(e.cardId?{cardId:e.cardId}:{})};ops.weaponEquipped(ctx.owner);break;}
      case 'deployEnemyHandMinion':{
        const owner=other(ctx.owner),hand=s.players[owner].hand;
        if(boardSize(s,owner)>=RULES.maxBoard)break;
        const item=randomCard(s,hand.filter(card=>s.catalog[card.cardId].kind==='minion'));
        if(item){
          hand.splice(hand.indexOf(item),1);
          ops.summon(owner,item.cardId,item,undefined,ctx.owner);
        }
        break;
      }
      case 'duelFromDeck':{
        const deploy=(owner:PlayerId):Character|undefined=>{
          if(boardSize(s,owner)>=RULES.maxBoard)return;
          const deck=s.players[owner].deck;
          const item=randomCard(s,deck.filter(card=>s.catalog[card.cardId].kind==='minion'));
          if(!item)return;
          deck.splice(deck.indexOf(item),1);
          const minion=ops.summon(owner,item.cardId,item,undefined,owner);
          if(minion)return {kind:'minion',player:owner,minion};
        };
        const friendly=deploy(ctx.owner),enemy=deploy(other(ctx.owner));
        ops.settle();
        if(friendly?.kind==='minion'&&enemy?.kind==='minion'&&
          s.players[friendly.player].board.includes(friendly.minion)&&s.players[enemy.player].board.includes(enemy.minion)&&s.phase==='playing')ops.fight?.(friendly,enemy);
        break;
      }
      case 'joust':{
        const reveal=(owner:PlayerId)=>{
          const item=randomCard(s,s.players[owner].deck.filter(card=>s.catalog[card.cardId].kind==='minion'));
          if(item)log(s,owner,`창시합 공개: ${s.catalog[item.cardId].name}`);
          return item&&s.catalog[item.cardId].cost;
        };
        const own=reveal(ctx.owner),opponent=reveal(other(ctx.owner));
        if(own!==undefined&&opponent!==undefined&&own>opponent)resolveEffects(s,e.onWin,ctx,ops);
        break;
      }
      case 'moveChosenRight':{
        const target=ctx.chosen;
        if(target?.kind!=='minion'||target.player!==ctx.owner||!p.board.includes(target.minion))break;
        removeBoardMinions(s,ctx.owner,m=>m!==target.minion);
        insertBoardMinion(s,ctx.owner,boardSize(s,ctx.owner),target.minion);
        break;
      }
      case 'imprisonChosenMinion':{
        const target=ctx.chosen,source=ctx.source;
        if(source?.kind!=='minion'||target?.kind!=='minion'||!s.players[target.player].board.includes(target.minion)||!s.players[ctx.owner].board.includes(source.minion))break;
        const captive=target.minion;
        removeBoardMinions(s,target.player,m=>m!==captive);
        const {instanceId,cardId,startDeckOwner,lineage}=captive;
        source.minion.imprisonedMinion={owner:target.player,card:{instanceId,cardId,startDeckOwner,lineage}};
        break;
      }
      case 'releaseImprisonedMinion':{
        if(ctx.source?.kind!=='minion')break;
        const prisoner=ctx.source.minion.imprisonedMinion;
        delete ctx.source.minion.imprisonedMinion;
        if(prisoner)ops.summon(prisoner.owner,prisoner.card.cardId,prisoner.card);
        break;
      }
      case 'copyLastEnemySpell':{
        const spell=s.players[other(ctx.owner)].lastPlayedSpellId;
        if(spell)ops.addCard(ctx.owner,spell);
        break;
      }
      case 'swapEventMinionAttack':
        if(ctx.source?.kind==='minion'&&ctx.eventTarget?.kind==='minion'){
          const a=ctx.source.minion,b=ctx.eventTarget.minion;
          if(b.health>0&&s.players[ctx.eventTarget.player].board.includes(b)){
            const attack=a.attack;
            a.attack=b.attack;
            b.attack=attack;
          }
        }
        break;
      case 'copyMinionKeywords':
        if(ctx.source?.kind==='minion'&&ctx.chosen?.kind==='minion'&&s.players[ctx.chosen.player].board.includes(ctx.chosen.minion)){
          const chosen=ctx.chosen.minion;
          const keywords=KEYWORDS.filter(k=>hasKeyword(chosen,k));
          for(const keyword of keywords)resolveEffects(s,[{kind:'giveKeyword',target:'self',keyword}],ctx,ops);
        }
        break;
      case 'scryTop':{
        const top=p.deck[0];
        // Choice handles are private. The real instance never leaves the deck.
        if(top)s.pendingChoice={owner:ctx.owner,scryTop:top.instanceId,cards:[
          {instanceId:`keep-${s.revision}`,cardId:top.cardId},
          {instanceId:`bottom-${s.revision}`,cardId:top.cardId}
        ]};
        break;
      }
      case 'peekEnemyDeck':{
        const top=s.players[other(ctx.owner)].deck[0];
        if(top)s.pendingChoice={owner:ctx.owner,cards:[{instanceId:`peek-${s.revision}`,cardId:top.cardId}],peekOnly:true};
        break;
      }
      case 'copySelfToHandAsOne':
        if(ctx.source?.kind==='minion')ops.copyMinionAsOne(ctx.owner,ctx.source.minion,'hand');
        break;
      case 'copyDeadMinionAsOne':
        if(ctx.eventTarget?.kind==='minion')ops.copyMinionAsOne(ctx.owner,ctx.eventTarget.minion,'board');
        break;
      case 'scoutDeck':{
        const eligible=p.deck.filter(item=>{
          const card=s.catalog[item.cardId];
          return !e.tribe||(card.kind==='minion'&&card.tribe===e.tribe);
        });
        const cards:CardInstance[]=[];
        while(eligible.length&&cards.length<3)cards.push(eligible.splice(Math.floor(random(s)*eligible.length),1)[0]);
        if(cards.length)s.pendingChoice={owner:ctx.owner,cards,scoutDiscount:e.discount};
        break;
      }
      case 'copyMinion':{
        if(boardSize(s,ctx.owner)>=RULES.maxBoard)break;
        const cards=p[e.zone].filter(item=>s.catalog[item.cardId].kind==='minion');
        if(e.zone==='hand'){
          if(cards.length)s.pendingChoice={owner:ctx.owner,cards,copyStats:e.stats};
        }else{
          const item=randomCard(s,cards);
          if(item){const m=ops.summon(ctx.owner,item.cardId);if(m){m.attack=e.stats;m.health=e.stats;m.maxHealth=e.stats;}}
        }
        break;
      }
      case 'reviveFriendly':{
        if(boardSize(s,ctx.owner)>=RULES.maxBoard)break;
        const cardId=randomCard(s,p.friendlyDeathCards??[]);
        if(cardId)ops.summon(ctx.owner,cardId);
        break;
      }
      case 'sacrificeToDeployFromHand':{
        const sacrifice=ctx.chosen;
        if(sacrifice?.kind!=='minion'||sacrifice.player!==ctx.owner)break;
        const cap=s.catalog[sacrifice.minion.cardId].cost*e.maxPrintedCostMultiplier;
        sacrifice.minion.health=0;ops.settle();
        if(s.phase!=='playing'||boardSize(s,ctx.owner)>=RULES.maxBoard)break;
        const item=randomCard(s,p.hand.filter(item=>{
          const card=s.catalog[item.cardId];
          return card.kind==='minion'&&card.tribe===e.tribe&&card.cost<=cap;
        }));
        if(item){p.hand.splice(p.hand.indexOf(item),1);ops.summon(ctx.owner,item.cardId,item);}
        break;
      }
      case 'recoverSpellPair':{
        const ids=p.resolvedSpellIds??[];
        if(ids.length>=2)s.pendingChoice={owner:ctx.owner,cards:ids.map((cardId,index)=>({cardId,instanceId:`spell-memory-${index}`})),recoverRemaining:2};
        break;
      }
      case 'halveNextSpell':p.halfNextSpell=true;break;
      case 'revealSpellMissiles':{
        const item=randomCard(s,p.deck.filter(item=>s.catalog[item.cardId].kind==='spell'));
        if(!item)break;
        const spell=s.catalog[item.cardId];
        log(s,ctx.owner,`별의 폭주 공개: ${spell.name}`);
        resolveEffects(s,[{kind:'missiles',target:'randomEnemy',amount:1,count:spell.cost}],ctx,ops);
        break;
      }
      case 'grantPirateCoin':for(const m of p.board)m.pirateCoins=(m.pirateCoins??0)+1;break;
      case 'bindSelected':for(const c of ctx.chosenTargets??[])freeze(s,c,ctx.owner);break;
      case 'noEffect':break;
      case 'cancelEvent':ctx.canceled=true;break;
    }
    if(beforeBuff)for(const {m,attack,maxHealth,keywords,spellDamage,deathrattles} of beforeBuff){
      if(!p.board.includes(m)||m.health<=0)continue;
      if(m.attack>attack||m.maxHealth>maxHealth||(m.keywords?.length??0)>keywords||(m.bonusSpellDamage??0)>spellDamage||(m.deathrattleSummons?.length??0)>deathrattles){
        emitCombat(s,{kind:'buff',owner:ctx.owner,amount:1});comboApplied=true;
      }
      if(m.maxHealth>maxHealth)emitCombat(s,{kind:'healthBuff',owner:ctx.owner,amount:m.maxHealth-maxHealth});
    }
    if(tracking){
      if(combo&&comboApplied){comboReported=true;emitCombat(s,{kind:'combo',owner:ctx.owner});}
      if(e.kind==='armor'&&p.armor>preArmor)emitCombat(s,{kind:'armor',owner:ctx.owner,amount:p.armor-preArmor});
      if(e.kind==='overload'&&p.pendingOverload>preOverload)emitCombat(s,{kind:'overload',owner:ctx.owner,amount:p.pendingOverload-preOverload});
      if(e.kind==='gainMana'||e.kind==='gainCrystal'){
        const amount=Math.max(p.mana-preMana,p.maxMana-preCrystals);
        if(amount>0)emitCombat(s,{kind:'mana',owner:ctx.owner,amount});
      }
    }
    ops.settle();
    emitVisualBoundary(s,{kind:'effectSettled'});
  }
}
