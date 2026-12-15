import { addBoardReservation, boardIndexForSlot, boardReservations, boardSize, boardSlotForIndex, freeBoardReservation, insertBoardMinion, isPirateMuster, removeBoardMinions, isDelayedPirateMinion, markPirateTrialDeath, pirateLootEffect, pirateTrialDeathOwner, pirateTrialId, pirateTrialSchedule } from './pirate-trial.ts';
import type { PirateReservation } from './pirate-trial.ts';
import {clearMortal,emitCombat,markMortal,observedDeath,observeDamage,observedSummon,observingCombat} from './combat-observation.ts';
import type {CombatCause,CombatSource} from './combat-observation.ts';
import type { Card, CardInstance, Catalog, Deck, GameState, HeroClass, Minion, Player, PlayerId, PlayerView, PublicPlayer, SecretTrigger, Effect, Weapon, Target, Trigger } from './types.ts';
import { RULES, HERO_CLASSES, TRIBES, RuleError, requireRule, record, integer, isClass, other, validPlayer, random, setRuntime, opaqueId, emitVisual,emitVisualBoundary,withVisualCause,log,maxCardCopies } from './rules.ts';
import type { RuntimeOptions } from './rules.ts';
import { availableTargets, canAttackHeroOnEntry, chooseTarget, discountHeldCard, largeHandCards, spellSelectsTwoTargets,spellAllowsSingleTarget, isPart, effectiveTargetRule, hasDeathrattle, hasKeyword, hero, lookupTarget, resolveEffects, TARGET_RULES, KEYWORDS, validateEffects, minionDamageResult, freeze } from './effects.ts';
import type { Character, EffectContext, EffectOps, DeathPlacement, DeathSlot } from './effects.ts';
import { getHeroPower, HERO_TOKENS } from './hero-powers.ts';
import { refreshAuras } from './auras.ts';
import { costReservationMatches, currentCost } from './costs.ts';
import { snapshotBattleCatalog } from './catalog-snapshot.ts';
import { spellRequirementReason, heroPowerReason } from './playability.ts';
import {unknownCardFields} from './card-schema.ts';
export { RULES, HERO_CLASSES, RuleError };
function shuffle<T>(s: GameState, items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
import {randomCard} from './effects.ts';
import {originalAbilities} from './types.ts';
import {abilitySources,once,afterBeastKill} from './original.ts';
export function createCatalog(data: unknown): Catalog {
  requireRule(Array.isArray(data), '카드 데이터는 배열이어야 합니다.');
  const catalog: Catalog = Object.create(null);
  for (const c of data) {
    requireRule(record(c), '잘못된 카드 데이터');
    try{
    const unknownFields=unknownCardFields(c);requireRule(!unknownFields.length,'지원하지 않는 카드 필드: '+unknownFields.join(', '));
    requireRule(typeof c.id === 'string' && (/^[a-z0-9][a-z0-9_-]*$/.test(c.id) ||
      c.id==='draft_'+c.class+'_'+c.name&&/^draft_(warrior|shaman|rogue|paladin|hunter|druid|warlock|mage|priest)_[가-힣]+( [가-힣]+)*$/.test(c.id)) && !Object.hasOwn(catalog, c.id), '잘못된 카드 ID 또는 중복 ID');
    requireRule(typeof c.name === 'string' && c.name.trim().length > 0, '카드 이름이 필요합니다.');
    requireRule(integer(c.cost, 0, c.kind==='minion'&&c.discountBy!==undefined?30:10), '카드 비용이 올바르지 않습니다.');
    requireRule(['basic','common','rare','epic','legendary'].some(r => r === c.rarity), '지원하지 않는 희귀도');
    requireRule(c.class === 'neutral' || isClass(c.class), '지원하지 않는 직업');
    requireRule(typeof c.description === 'string' && (c.collectible===undefined||typeof c.collectible==='boolean'),'잘못된 카드 설명/수집 가능 여부');
    requireRule(c.targetRule===undefined||TARGET_RULES.some(t=>t===c.targetRule),'잘못된 대상 규칙');
    requireRule(c.detailDescription===undefined||typeof c.detailDescription==='string','잘못된 상세 설명');
    requireRule(c.keywords===undefined||(Array.isArray(c.keywords)&&c.keywords.every(k=>KEYWORDS.some(x=>x===k)&&(c.kind==='minion'||k==='lifesteal'))&&new Set(c.keywords).size===c.keywords.length),'지원하지 않는 키워드 또는 중복 키워드');
    switch(c.kind){
      case 'minion':
        requireRule(integer(c.attack,0,100)&&integer(c.health,1,100),'하수인 능력치가 올바르지 않습니다.');
        requireRule(TRIBES.some(t=>t===c.tribe),'지원하지 않는 종족');
        requireRule(c.repeatAttackDeathrattle===undefined||typeof c.repeatAttackDeathrattle==='boolean','잘못된 죽음의 메아리 반복');
        for(const field of ['guardCombatMechs','allyDeathrattleCombatBonus','allyBeastCombatBonus','soloAttackBonus','attackingDamageReduction'])requireRule(c[field]===undefined||integer(c[field],1,20),'잘못된 전투 지속 능력');
        requireRule(c.combatBonus===undefined||record(c.combatBonus)&&(c.combatBonus.higherAttack===undefined||c.combatBonus.higherAttack===true)&&integer(c.combatBonus.amount,1,100)&&(c.combatBonus.minCost===undefined||integer(c.combatBonus.minCost,0,30))&&(c.combatBonus.taunt===undefined||typeof c.combatBonus.taunt==='boolean')&&(c.combatBonus.onKillBuff===undefined||record(c.combatBonus.onKillBuff)&&integer(c.combatBonus.onKillBuff.attack,0,100)&&integer(c.combatBonus.onKillBuff.health,0,100)),'잘못된 전투 강화');
        requireRule(c.firstDamageBuffer===undefined||integer(c.firstDamageBuffer,1,100),'잘못된 기본 완충');
        requireRule(c.spellDamage===undefined||integer(c.spellDamage,0,10),'잘못된 주문 공격력');
        requireRule(c.enrageWindfury===undefined||typeof c.enrageWindfury==='boolean','잘못된 격노 질풍');
    requireRule(c.enrageWeaponAttack===undefined||integer(c.enrageWeaponAttack,1,20),'잘못된 격노 무기 공격력');
    for(const key of ['noAttack','chargeWithWeapon','untargetableBySpells'])requireRule(c[key]===undefined||typeof c[key]==='boolean','잘못된 하수인 지속 규칙');
    requireRule(c.enrageAttack===undefined||integer(c.enrageAttack,1,20),'잘못된 격노 공격력');
        for(const key of ['guardFriendlyHeroOnOpponentTurn','protectFirstOtherAttacker'])requireRule(c[key]===undefined||c[key]===true,'잘못된 전투 보호 효과');
        requireRule(c.requiresFriendlySacrifice===undefined||c.requiresFriendlySacrifice===true&&c.targetRule==='friendlyMinion','잘못된 하수인 희생 비용');
        requireRule(c.freezeAttackedMinion===undefined||c.freezeAttackedMinion===true,'잘못된 공격 대상 빙결 효과');
        requireRule(c.freezeOnCombatDamage===undefined||typeof c.freezeOnCombatDamage==='boolean','잘못된 전투 빙결 효과');
        requireRule(c.attackEqualsHealth===undefined||typeof c.attackEqualsHealth==='boolean','잘못된 공격력 및 생명력 연동 효과');
        requireRule(c.healingToDamageEnemyOnly===undefined||typeof c.healingToDamageEnemyOnly==='boolean','잘못된 적 회복 반전');
        for(const field of ['ownDiscountMin','ownHealthDiscountDivisor','discountWithWeapon'])requireRule(c[field]===undefined||integer(c[field],1,30),'잘못된 자체 비용 변화');
        requireRule(c.healingToDamage===undefined||typeof c.healingToDamage==='boolean','잘못된 치유 반전 효과');
        requireRule(c.spellAndPowerMultiplier===undefined||integer(c.spellAndPowerMultiplier,2,4),'잘못된 주문/영웅 능력 배율');
        const tribeAttack=c.attackPerOtherTribe;
        requireRule(tribeAttack===undefined||record(tribeAttack)&&TRIBES.some(t=>t===tribeAttack.tribe)&&integer(tribeAttack.amount,1,10),'잘못된 종족 공격력 지속 효과');
        requireRule(c.turnTimeLimitSeconds===undefined||integer(c.turnTimeLimitSeconds,5,120),'잘못된 턴 시간 제한');
        requireRule(c.chargeAuraTribe===undefined||TRIBES.some(t=>t===c.chargeAuraTribe),'잘못된 돌진 지속 효과 종족');
        requireRule(c.rushAuraTribe===undefined||TRIBES.some(t=>t===c.rushAuraTribe),'잘못된 속공 지속 효과 종족');
        requireRule(c.controlAfterUndeadDeath===undefined||c.controlAfterUndeadDeath===true&&c.targetRule==='enemyAttackAtMost2Minion','잘못된 언데드 대상 규칙');
        requireRule(c.discountBy===undefined||['boardCount','otherHandCards','missingHeroHealth','deployedTypes','highestSpellCost'].some(x=>x===c.discountBy),'잘못된 가변 비용');
        requireRule(c.discountByWeaponAttack===undefined||typeof c.discountByWeaponAttack==='boolean','잘못된 무기 비용 감소');
        requireRule(c.costAuras===undefined||(Array.isArray(c.costAuras)&&c.costAuras.length>0&&c.costAuras.length<=8&&c.costAuras.every(a=>record(a)&&['spell','minion','weapon','any'].some(k=>k===a.kind)&&(a.side==='friendly'||a.side==='both')&&integer(a.amount,-10,10)&&a.amount!==0&&(a.minimum===undefined||integer(a.minimum,0,10))&&(a.minCost===undefined||integer(a.minCost,0,30))&&(a.firstSpellOnly===undefined||a.kind==='spell'&&typeof a.firstSpellOnly==='boolean')&&(a.unique===undefined||typeof a.unique==='boolean')&&(a.firstTribeOnly===undefined||a.kind==='minion'&&typeof a.firstTribeOnly==='boolean'&&typeof a.tribe==='string')&&(a.minFriendlyTribe===undefined||a.kind==='minion'&&typeof a.tribe==='string'&&integer(a.minFriendlyTribe,1,7))&&(a.firstMinionOnly===undefined||(a.kind==='minion'&&typeof a.firstMinionOnly==='boolean'))&&(a.tribe===undefined||(a.kind==='minion'&&TRIBES.some(t=>t===a.tribe))))),'잘못된 비용 변화 지속 효과');
        requireRule(c.auras===undefined||(Array.isArray(c.auras)&&c.auras.length>0&&c.auras.length<=8&&c.auras.every(a=>record(a)&&['otherFriendlyMinions','adjacentFriendlyMinions','allOtherMinions'].some(t=>t===a.target)&&integer(a.attack,0,20)&&integer(a.health,0,20)&&a.attack+a.health>0&&(a.diverseNeighbors===undefined||a.target==='adjacentFriendlyMinions'&&record(a.diverseNeighbors)&&integer(a.diverseNeighbors.attack,0,20)&&integer(a.diverseNeighbors.health,0,20))&&(a.tribe===undefined||TRIBES.some(t=>t===a.tribe)))),'잘못된 지속 강화 효과');
        requireRule(c.triggers===undefined||(Array.isArray(c.triggers)&&c.triggers.length>0&&c.triggers.length<=8&&c.triggers.every(a=>record(a)&&['friendlyMinionSummoned','friendlySpellCast','friendlySpellPlayed','anySpellPlayed','friendlyMinionDied','friendlyFirstMinionDied','anyMinionDied','selfDamaged','anyMinionHealed','friendlyMinionDamaged','anyMinionDamaged','friendlyOverload','friendlyOverloadCardPlayed','anyCharacterHealed','anyMinionSummoned','firstOtherMinionSummoned','friendlyCardPlayed','anySecretPlayed','friendlyMinionPlayed','friendlyHeroAttackedMinion','friendlyHeroAttacked','friendlyMinionHealed','selfHealed','selfOverhealed','friendlyPartPlayed','friendlyCharacterHealed','friendlyMinionAttacked','friendlySurvivingMinionAttacked','enemyMinionPlayed','selfAttackCompleted','friendlyArmorGained','friendlyDeathrattle','selfMinionKill','friendlyHeroMinionKill','friendlyHeroSelfDamage','friendlyWeaponEquipped'].some(t=>t===a.event)&&(a.tribe===undefined||(!['friendlySpellCast','friendlySpellPlayed','anySpellPlayed','friendlyOverload','friendlyOverloadCardPlayed'].some(t=>t===a.event)&&TRIBES.some(t=>t===a.tribe)))&&(a.activeEventOwner===undefined||typeof a.activeEventOwner==='boolean')&&(a.spellNumber===undefined||integer(a.spellNumber,1,10))&&(a.combatOnly===undefined||typeof a.combatOnly==='boolean')&&(a.excludeSelf===undefined||typeof a.excludeSelf==='boolean')&&(a.opponentTurn===undefined||typeof a.opponentTurn==='boolean')&&(a.limitPerTurn===undefined||integer(a.limitPerTurn,1,10))&&(a.minOverload===undefined||integer(a.minOverload,1,10))&&(a.attackNumber===undefined||integer(a.attackNumber,1,2))&&(a.heroTarget===undefined||typeof a.heroTarget==='boolean')&&(a.collectibleOnly===undefined||typeof a.collectibleOnly==='boolean')&&(a.survived===undefined||typeof a.survived==='boolean')&&(a.activeOnly===undefined||typeof a.activeOnly==='boolean')&&(a.oncePerTurn===undefined||typeof a.oncePerTurn==='boolean')&&(a.maxAttack===undefined||integer(a.maxAttack,0,100))&&(a.minCost===undefined||integer(a.minCost,0,30))&&(a.minAmount===undefined||integer(a.minAmount,1,100))&&Array.isArray(a.effects))),'잘못된 이벤트 발동 조건');
        requireRule(c.targetRule===undefined||c.battlecry!==undefined||c.kind==='minion'&&c.requiresFriendlySacrifice,'대상 규칙에는 전투의 함성이 필요합니다.');
        requireRule(c.originalAbility===undefined||originalAbilities.some(k=>k===c.originalAbility),'잘못된 오리지널 능력');
        requireRule(c.originalAbility!==undefined||c.description.trim()===''||c.keywords!==undefined||c.battlecry!==undefined||c.deathrattle!==undefined||c.startTurn!==undefined||c.endTurn!==undefined||c.endAnyTurn!==undefined||c.spellAndPowerMultiplier!==undefined||c.attackPerOtherTribe!==undefined||c.attackAfterUndeadDeath!==undefined||c.pirateLoot!==undefined||c.turnTimeLimitSeconds!==undefined||c.spellDamage!==undefined||c.firstDamageBuffer!==undefined||c.combatBonus!==undefined||c.soloAttackBonus!==undefined||c.attackingDamageReduction!==undefined||c.guardFriendlyHeroOnOpponentTurn===true||c.protectFirstOtherAttacker===true||c.requiresFriendlySacrifice===true||c.guardCombatMechs!==undefined||c.repeatAttackDeathrattle===true||c.allyDeathrattleCombatBonus!==undefined||c.allyBeastCombatBonus!==undefined||c.enrageAttack!==undefined||c.enrageWindfury||c.enrageWeaponAttack!==undefined||c.noAttack||c.chargeWithWeapon||c.untargetableBySpells||c.freezeOnCombatDamage===true||c.freezeAttackedMinion===true||c.attackEqualsHealth===true||c.healingToDamage===true||c.healingToDamageEnemyOnly===true||c.discountWithWeapon!==undefined||c.chargeAuraTribe!==undefined||c.rushAuraTribe!==undefined||c.costAuras!==undefined||c.discountByWeaponAttack===true||c.discountBy!==undefined||c.auras!==undefined||c.triggers!==undefined||c.choices!==undefined,'설명에 대응하는 효과가 필요합니다.');
        break;
      case 'spell':requireRule((c.mourningTribe===undefined||TRIBES.some(t=>t===c.mourningTribe))&&(c.part===undefined||c.part===true&&c.collectible===false)&&(Array.isArray(c.effects)||Array.isArray(c.choices)),'주문 효과가 필요합니다.');break;
      case 'weapon':requireRule(c.survivorBeastBuff===undefined||integer(c.survivorBeastBuff,1,10),'잘못된 야수 강화');for(const key of ['poisonousWeapon','windfury','immuneWhileAttacking','attackLossVsMinion','attackLossOnMinionKill','immuneAgainstMinions','secretOncePerTurn','afterMinionKillOnce'])requireRule(c[key]===undefined||typeof c[key]==='boolean','잘못된 무기 특수 규칙');requireRule((c.onPartPlayed===undefined||integer(c.onPartPlayed,1,20))&&(c.durabilityGainOnKill===undefined||integer(c.durabilityGainOnKill,1,20))&&integer(c.attack,0,100)&&integer(c.durability,1,100)&&(c.targetRule===undefined||Array.isArray(c.battlecry))&&[c.battlecry,c.beforeAttack,c.afterAttack,c.afterMinionAttack,c.afterMinionKill,c.secretRevealed,c.friendlySummon,c.friendlyDeathThisTurn,c.firstMinionPlayed].every(v=>v===undefined||Array.isArray(v))&&(c.secretRevealedSide===undefined||Array.isArray(c.secretRevealed)&&['friendly','both'].some(side=>side===c.secretRevealedSide)),'잘못된 무기 수치 또는 효과');break;
      case 'secret':requireRule(['enemySummon','enemyAttackHero','enemyAttackAny','enemyMinionAttack','enemyAttackFriendlyMinion','enemyPlayMinion','enemyCastSpell','enemySpellResolved','enemyMinionAttackedHero','enemyTargetMinionSpell','friendlyMinionDied','friendlyHeroDamaged','friendlyHeroLethal','friendlySpellDamage','friendlyHeroCombatDamage'].some(t=>t===c.trigger)&&(c.needsBoardSpace===undefined||typeof c.needsBoardSpace==='boolean')&&(c.onlyOncePerGame===undefined||typeof c.onlyOncePerGame==='boolean')&&(c.eventMinionMinCost===undefined||integer(c.eventMinionMinCost,0,30))&&(c.needsFriendlyMinion===undefined||typeof c.needsFriendlyMinion==='boolean')&&(c.needsMinionAttacker===undefined||typeof c.needsMinionAttacker==='boolean')&&c.targetRule===undefined&&Array.isArray(c.effects),'잘못된 비밀 발동 조건 또는 효과');break;
      default:throw new RuleError('지원하지 않는 카드 종류');
    }
    if(c.choices!==undefined)requireRule((c.kind==='minion'||c.kind==='spell')&&c.targetRule===undefined&&c.battlecry===undefined&&c.effects===undefined&&Array.isArray(c.choices)&&c.choices.length>=2&&c.choices.length<=4&&c.choices.every(x=>record(x)&&typeof x.label==='string'&&x.label.trim().length>0&&(x.targetRule===undefined||TARGET_RULES.some(t=>t===x.targetRule))&&Array.isArray(x.effects)),'잘못된 선택 효과');
    catalog[c.id] = structuredClone(c) as unknown as Card;
    }catch(e){if(e instanceof RuleError&&typeof c.id==='string')throw new RuleError(`[${c.id}] ${e.message}`);throw e;}
  }
  catalog.__coin = { id: '__coin', name: '동전', kind: 'coin', cost: 0, effects:[{kind:'gainMana',amount:1}] };
  // Two-pass validation lets JSON cards summon cards declared later in the file.
  const refs:Catalog={...catalog,...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c]))};
  for(const c of Object.values(catalog)){
    try{
    if(c.kind==='minion'){
      if(c.battlecry!==undefined)validateEffects(c.battlecry,refs,'battlecry',c.targetRule);
      for(const list of [c.deathrattle,c.startTurn,c.endTurn,c.endAnyTurn])if(list!==undefined)validateEffects(list,refs,'trigger');
      for(const trigger of c.triggers??[])validateEffects(trigger.effects,refs,'event');
    }else if(c.kind==='spell'&&c.effects){
      const reservedOnly=pirateTrialSchedule(c.id,c)&&(c.collectible===false||c.class==='pirate')&&c.effects.length===1&&c.effects[0].kind==='noEffect';
      validateEffects(c.effects,refs,reservedOnly?'battlecry':'spell',c.targetRule);
    }
    else if(c.kind==='weapon'){
      if(c.battlecry)validateEffects(c.battlecry,refs,'weaponBattlecry',c.targetRule);
      for(const list of [c.beforeAttack,c.afterAttack,c.afterMinionAttack,c.afterMinionKill,c.secretRevealed])if(list)validateEffects(list,refs,'weapon');
      for(const effects of [c.friendlySummon,c.friendlyDeathThisTurn,c.firstMinionPlayed])if(effects)validateEffects(effects,refs,'event');
    }
    else if(c.kind==='secret')validateEffects(c.effects,refs,'secret');
    if(c.kind==='minion'){
      requireRule(c.attackAfterUndeadDeath===undefined||integer(c.attackAfterUndeadDeath,1,20),'잘못된 언데드 사망 강화');
      requireRule(c.maxBattlecryTargets===undefined||integer(c.maxBattlecryTargets,1,7)&&c.battlecry?.some(e=>e.kind==='bindSelected'||e.kind==='swapSelectedMinionStats'),'잘못된 전투의 함성 대상 수');
      requireRule(c.multiBattlecryTargetRule===undefined||c.maxBattlecryTargets!==undefined&&(c.multiBattlecryTargetRule==='enemyMinion'||c.multiBattlecryTargetRule==='friendlyMinion'),'잘못된 복수 전투의 함성 대상');
      requireRule(c.firstUnstealthedMinionAttackDamage===undefined||integer(c.firstUnstealthedMinionAttackDamage,1,100),'잘못된 은신 해제 공격 효과');
      if(c.pirateLoot)validateEffects(c.pirateLoot,refs,'battlecry');
    }
    if(c.kind==='minion'||c.kind==='spell')requireRule(c.pirateDelay===undefined||c.class==='pirate'&&integer(c.pirateDelay,0,10),'잘못된 지연');
    if(c.kind==='minion'||c.kind==='spell')for(const choice of c.choices??[])validateEffects(choice.effects,refs,c.kind==='spell'?'spell':'battlecry',choice.targetRule);
    }catch(e){if(e instanceof RuleError)throw new RuleError(`[${c.id}] ${e.message}`);throw e;}
  }
  return catalog;
}
export function validateDeck(deck: Deck, catalog: Catalog, allowedExclusive:ReadonlySet<string>=new Set(),practiceFiller?:string): void {
  requireRule(record(deck) && isClass(deck.heroClass) && Array.isArray(deck.cards), '잘못된 덱 정보');
  requireRule(deck.cards.length === RULES.deckSize, '덱은 정확히 30장이어야 합니다.');
  const counts = new Map<string, number>();
  for (const id of deck.cards) {
    requireRule(typeof id === 'string' && Object.hasOwn(catalog, id), '존재하지 않는 카드');
    const c = catalog[id];
    requireRule(c.kind !== 'coin', '동전은 덱에 넣을 수 없습니다.');
    const exclusive=c.collectible===false&&allowedExclusive.has(id);
    requireRule(c.collectible!==false||exclusive,'토큰은 덱에 넣을 수 없습니다.');
    requireRule(c.class === 'neutral' || c.class === deck.heroClass, '다른 직업 카드입니다.');
    const count = (counts.get(id) ?? 0) + 1;
    const filler=id===practiceFiller&&exclusive&&c.kind==='spell'&&(c.cost===0||id==='tutorial_blank_spell'&&c.cost===10)&&
      !c.targetRule&&!c.choices&&c.effects?.length===1&&c.effects[0].kind==='noEffect';
    requireRule(filler||count <= (exclusive?c.rarity==='legendary'?1:2:maxCardCopies(c)), c.rarity==='legendary'?'동일 전설 카드는 최대 1장입니다.':'동일 카드는 최대 2장입니다.');
    counts.set(id, count);
  }
}
function instance(s: GameState, cardId: string): CardInstance {
  const serial=s.nextId++;return { instanceId:opaqueId(s)??`c${serial}`, cardId };
}
function blankPlayer(heroClass: HeroClass): Player {
  return { heroClass, health: RULES.heroHealth, mana: 0, maxMana: 0, armor:0, heroAttack:0, heroAttacksRemaining:0, heroPowerUsed:false, pendingOverload:0,lockedMana:0,cardsPlayedThisTurn:0,weapon:null, secrets:[], fatigue: 0, deck: [], hand: [], board: [], mulliganDone: false };
}
function finish(s: GameState, winner: PlayerId|null, reason: NonNullable<GameState['reason']>): void {
  s.phase = 'finished'; s.winner = winner; s.reason = reason;
  delete s.pendingChoice;
  log(s,winner??s.activePlayer,winner===null?'무승부':`플레이어 ${winner+1} 승리`);
}
function draw(s: GameState, id: PlayerId, deferLethal=false,resolver?:Resolver,source=id): string|undefined {
  const p = s.players[id];
  const card = p.deck.shift();
  if (!card) {
    p.fatigue++;
    emitVisual(s,{kind:'fatigue',side:id,target:{kind:'hero',player:id},amount:p.fatigue});
    log(s,id,`탈진 피해 ${p.fatigue}`);
    damage(s,hero(id),p.fatigue,resolver);
    if (p.health === 0&&!deferLethal) finish(s, other(id), 'fatigue');
    return;
  }
  // Full hand burns the drawn card; no fatigue while deck still has cards.
  const burned=p.hand.length>=RULES.maxHand;
  if(!burned){card.drawTurn=s.turn;p.hand.push(card);}
  emitVisual(s,{kind:'draw',side:id,burned,...(burned?{burnedCardId:card.cardId}:{})});
  if(!burned){
    if(s.phase==='playing'&&source===id&&observingCombat(s))emitCombat(s,{kind:'draw',owner:id});
  }else log(s,id,'손패가 가득 차 카드 1장 소실');
  return card.cardId;
}
function startTurn(s: GameState, id: PlayerId): void {
  if(s.turn>=RULES.maxTurns){log(s,s.activePlayer,'최대 89턴 도달');finish(s,null,'turnLimit');return;}
  s.activePlayer = id;
  s.turn++;
  emitVisualBoundary(s,{kind:'turnOpened',side:id});
  log(s,id,'턴 시작');
  const p = s.players[id];
  // A player's prior own turn is two global turns before this one. Current
  // plays never change the snapshot read by conditions during this turn.
  if(p.lastElementalPlayTurn===s.turn-2)p.elementalStreak=(p.elementalStreak??0)+1;
  else if(p.elementalStreak!==undefined)delete p.elementalStreak;
  if(p.reservedCosts)p.reservedCosts=p.reservedCosts.filter(r=>r.until>=s.turn);
  p.maxMana = Math.min(RULES.maxMana, p.maxMana + 1);
  p.lockedMana=Math.min(p.maxMana,p.pendingOverload);p.pendingOverload=0;
  if(p.lockedMana)p.totalOverload=(p.totalOverload??0)+p.lockedMana;
  p.mana = p.maxMana-p.lockedMana;p.cardsPlayedThisTurn=0;p.minionsPlayedThisTurn=0;delete p.playedMinionTribes;delete p.playedCosts;
  delete p.originalPlays;delete p.rootDraw;
  delete p.heroAttackedMinionThisTurn;delete p.heroHealThisTurn;delete p.spellsPlayedThisTurn;delete p.printedSpellsThisTurn;delete p.partsPlayedThisTurn;delete p.partIdsThisTurn;delete p.cheapOriginalSpells;
  for(const player of s.players)if(player.smallMechDeaths)player.smallMechDeaths=player.smallMechDeaths.filter(d=>d.turn>=s.turn);
  if(p.freeSpellsNextTurn){p.freeSpellsThisTurn=true;delete p.freeSpellsNextTurn;}
  p.heroAttacksMadeThisTurn=0;p.heroAttacksRemaining=heroAttackLimit(s,id); p.heroPowerUsed=false; p.heroAttack=0;
  for (const m of p.board){m.attacksRemaining = hasKeyword(m,'windfury')?2:1;m.attacksMadeThisTurn=0;}
  for(const player of s.players)for(const minion of player.board)if(minion.attackLossUntilStart){
    minion.attackLossUntilStart=minion.attackLossUntilStart.filter(loss=>{
      if(loss.owner!==id)return true;
      minion.attack+=loss.amount;return false;
    });
    if(!minion.attackLossUntilStart.length)delete minion.attackLossUntilStart;
  }
  for(const player of s.players)for(const m of player.board){if(m.stealthUntilStartOf===id)delete m.stealthUntilStartOf;if(m.buffer?.until===id)delete m.buffer;if(m.tauntUntilStartOf===id){m.keywords=m.keywords?.filter(k=>k!=='taunt');delete m.tauntUntilStartOf;}if(m.startTurnAttackBonus?.player===id){m.attack=Math.max(0,m.attack+(m.appliedAttackDebuff??0)-m.startTurnAttackBonus.amount);delete m.appliedAttackDebuff;delete m.startTurnAttackBonus;}}
  for(const player of s.players)for(const m of player.board)if(m.destroyAtStartOf?.includes(id))destroyTimed(s,m,id);
  resolution(s).settle();if(s.phase==='finished')return;
  for(const cardId of p.nextTurnCards??[])if(p.hand.length<RULES.maxHand)p.hand.push(instance(s,cardId));delete p.nextTurnCards;
  for(const cardId of p.nextTurnNonReturningCards??[])if(p.hand.length<RULES.maxHand)p.hand.push({...instance(s,cardId),noDelayedReturn:true});delete p.nextTurnNonReturningCards;
  delete p.prairieFirstMinionCost;
  if(p.prairieMark){
    const {id:instanceId,entry}=p.prairieMark;
    delete p.prairieMark;
    const target=s.players[other(id)].board.find(m=>m.instanceId===instanceId&&m.enteredOrder===entry);
    if(target)runEffects(s,[{kind:'damage',target:'chosen',amount:3}],{owner:id,combatSource:'power',chosen:{kind:'minion',player:other(id),minion:target}});
  }
  for(const m of p.board)if(m.cardId==='prairie_s08_boss_device'&&!m.silenced&&!m.prairieDeviceActivated){
    m.prairieDeviceActivated=true;
    runEffects(s,[{kind:'buff',target:'chosen',attack:2,health:1}],{owner:id,chosen:{kind:'minion',player:id,minion:m}});
  }
  if(s.phase==='playing')turnEffects(s,id,'startTurn');
  if(s.phase==='playing')resolvePirateReservations(s,id,'start');
  if(s.phase==='playing'&&!p.skipDrawRounds?.includes(Math.ceil(s.turn/2)))draw(s, id);
}
export interface GameSeatOptions {
  exclusiveDeckIds?:readonly string[];
  startingHealth?:number;
  openingHandSize?:number;
  skipOpeningCoin?:true;
  disableHeroPower?:true;
  skipDrawRounds?:readonly number[];
  practiceFiller?:string;
  openingOrder?:readonly string[];
  featuredOpeningCard?:string;
  power?:import('./types.ts').HeroPower;
  generationPool?:readonly string[];
}
export function createGame(catalog: Catalog, decks: [Deck, Deck], options: { seed: number; firstPlayer?: PlayerId; runtime?:RuntimeOptions;seats?:readonly [GameSeatOptions,GameSeatOptions] }): GameState {
  requireRule(integer(options.seed, 0, 0xffffffff), 'seed는 32비트 부호 없는 정수여야 합니다.');
  requireRule(options.firstPlayer === undefined || validPlayer(options.firstPlayer), '잘못된 선공 지정');
  for(const id of [0,1] as const)validateDeck(decks[id],catalog,new Set(options.seats?.[id].exclusiveDeckIds),options.seats?.[id].practiceFiller);
  const s: GameState = {
    phase: 'mulligan', firstPlayer: 0, activePlayer: 0, turn: 0,
    players: [blankPlayer(decks[0].heroClass), blankPlayer(decks[1].heroClass)],
    winner: null, reason: null, catalog: snapshotBattleCatalog(catalog), rng: options.seed, nextId: 1,nextEntryOrder:1, revision: 0,history:[],
  };
  setRuntime(s,options.runtime);
  s.firstPlayer = options.firstPlayer ?? (random(s) < 0.5 ? 0 : 1);
  s.activePlayer = s.firstPlayer;
  for (const id of [0, 1] as const) {
    const p = s.players[id];
    const config=options.seats?.[id];
    if(config?.skipOpeningCoin)p.skipOpeningCoin=true;
    if(config?.disableHeroPower)p.heroPowerDisabled=true;
    if(config?.skipDrawRounds)p.skipDrawRounds=[...config.skipDrawRounds];
    if(config?.startingHealth!==undefined){
      requireRule(integer(config.startingHealth,1,100),'잘못된 시작 생명력');
      p.health=p.maxHealth=config.startingHealth;
    }
    if(config?.power){
      requireRule(typeof config.power.name==='string'&&integer(config.power.cost,0,10)&&(!config.power.targetRule||TARGET_RULES.some(rule=>rule===config.power!.targetRule)),'잘못된 영웅 능력');
      validateEffects(config.power.effects,s.catalog,'spell',config.power.targetRule);
      p.customPower=structuredClone(config.power);
    }
    if(config?.generationPool){
      requireRule(config.generationPool.every(cardId=>{const card=s.catalog[cardId];return card&&card.kind!=='coin'&&card.collectible!==false;}),'잘못된 전투 생성 카드 목록');
      p.generationPool=[...new Set(config.generationPool)];
    }
    const startingLarge=decks[id].cards.filter(cardId=>catalog[cardId].kind==='minion'&&catalog[cardId].cost>=6).length;
    if(startingLarge)p.startingLargeMinions=startingLarge;
    p.deck = decks[id].cards.map(cardId=>({...instance(s,cardId),startDeckOwner:id}));
    if(config?.openingOrder){
      const prefix=config.openingOrder.map(cardId=>{
        const index=p.deck.findIndex(card=>card.cardId===cardId);
        requireRule(index>=0,'시작 카드가 덱에 없습니다.');
        return p.deck.splice(index,1)[0];
      });
      shuffle(s,p.deck);
      p.deck.unshift(...prefix);
      p.keepOpeningOrder=true;
    }else shuffle(s, p.deck);
    const openingSize=config?.openingHandSize??(id===s.firstPlayer?3:4);
    requireRule(integer(openingSize,0,RULES.maxHand),'잘못된 시작 손패 수');
    for(let i=0;i<openingSize;i++)draw(s,id);
    if(config?.featuredOpeningCard){
      const dealt=p.hand.find(card=>card.cardId===config.featuredOpeningCard);
      if(dealt)p.featuredOpeningId=dealt.instanceId;
      else {
        const index=p.deck.findIndex(card=>card.cardId===config.featuredOpeningCard);
        requireRule(p.hand.length>0&&index>=0,'조우 목표 카드가 시작 덱에 없습니다.');
        const slot=Math.floor(random(s)*p.hand.length),featured=p.deck[index];
        p.deck[index]=p.hand[slot];featured.drawTurn=0;p.hand[slot]=featured;p.featuredOpeningId=featured.instanceId;
      }
    }

  }
  return s;
}
function mulligan(s: GameState, id: PlayerId, replacement: unknown): void {
  const p = s.players[id];
  requireRule(!p.mulliganDone, '멀리건을 이미 완료했습니다.');
  requireRule(Array.isArray(replacement) && replacement.every(i => typeof i === 'string'), '잘못된 멀리건 목록');
  const ids = new Set<string>(replacement);
  requireRule(ids.size === replacement.length && [...ids].every(i => p.hand.some(c => c.instanceId === i)), '자신의 손패만 한 번씩 선택할 수 있습니다.');
  requireRule(!p.featuredOpeningId||!ids.has(p.featuredOpeningId),'조우 목표 카드는 첫 손패에 남습니다.');
  const returned = p.hand.filter(c => ids.has(c.instanceId));
  p.hand = p.hand.filter(c => !ids.has(c.instanceId));
  for (const card of returned) {
    card.mulliganReturned=true;
    const next=p.deck[0];
    draw(s,id);
    if(next&&p.hand.includes(next))next.mulliganReplacement=true;
  }
  p.deck.push(...returned);
  if(!p.keepOpeningOrder||returned.length)shuffle(s, p.deck);
  delete p.keepOpeningOrder;
  p.mulliganDone = true;
  log(s,id,'시작 카드 선택 완료');
  if (s.players.every(player => player.mulliganDone)) {
    const second=s.players[other(s.firstPlayer)];
    if(!second.skipOpeningCoin)second.hand.push(instance(s,'__coin'));
    s.phase = 'playing';
    startTurn(s, s.firstPlayer);
  }
}
function visualTarget(c:Character):Target{return c.kind==='hero'?{kind:'hero',player:c.player}:{kind:'minion',instanceId:c.minion.instanceId};}
function destroyTimed(s:GameState,m:Minion,owner:PlayerId){
  if(observingCombat(s)&&m.health>0)markMortal(s,m,{owner,source:'spell'});
  m.health=0;
}
const attackProtection=new WeakMap<Minion,{immune:boolean;reduction:number}>();
function damage(s:GameState,target:Character,amount:number,resolver?:Resolver,cause?:CombatCause,combat=false):number {
  if(amount<=0)return 0;
  if(target.kind==='hero'){
    const p=s.players[target.player];
    if(p.heroImmuneThisTurn){emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'immune'});return 0;}
    if(s.phase==='playing'&&target.player!==s.activePlayer){
      const guard=p.board.filter(m=>m.health>0&&!m.silenced&&s.catalog[m.cardId].kind==='minion'&&(s.catalog[m.cardId] as import('./types.ts').MinionCard).guardFriendlyHeroOnOpponentTurn).sort(entryOrder)[0];
      if(guard){
        const receiver:Character={kind:'minion',player:target.player,minion:guard};
        return resolver?resolver.damage(receiver,amount,cause,combat):damage(s,receiver,amount,undefined,cause,combat);
      }
    }
    if(s.phase==='playing'&&target.player!==s.activePlayer&&amount>=p.health+p.armor){
      triggerSecrets(s,target.player,'friendlyHeroLethal',target,undefined,undefined,amount,resolver?{...resolver,settle:()=>{}}:undefined);
      if(p.heroImmuneThisTurn){emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'immune'});return 0;}
    }
    const absorbed=Math.min(p.armor,amount);
    const before=p.health,healthAfter=before-(amount-absorbed);p.armor-=absorbed;p.health=Math.max(0,healthAfter);if(!combat&&cause?.owner===target.player&&before>p.health)p.selfDamageHealth=(p.selfDamageHealth??0)+before-p.health;log(s,target.player,`영웅 피해 ${before-p.health}${absorbed?` (방어도 ${absorbed} 소모)`:''}`);const actual=absorbed+before-p.health;if(actual>0)emitVisual(s,{kind:'damage',target:visualTarget(target),side:target.player,amount,armorAbsorbed:absorbed,...(healthAfter<=0?{lethalHealth:healthAfter}:{})});observeDamage(s,cause,target.player,'hero',actual);return actual>0?amount:0;
  } else {
    const m=target.minion;
    if(m.health<=0)return 0;
    const protection=attackProtection.get(m);
    if(m.immuneThisTurn||protection?.immune){emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'immune'});return 0;}
    if(protection?.reduction){
      amount=Math.max(0,amount-protection.reduction);
      if(amount===0){emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'buffer'});return 0;}
    }
    if(hasKeyword(m,'divineShield')){m.keywords=m.keywords!.filter(k=>k!=='divineShield');log(s,target.player,`${s.catalog[m.cardId].name} 천상의 보호막 소모`);emitVisual(s,{kind:'shield',target:visualTarget(target),side:target.player});return 0;}
    const card=s.catalog[m.cardId];
    if(combat&&card.kind==='minion'&&card.tribe==='mech'){
      const allies=s.players[target.player].board.filter(x=>x.health>0);
      const reduction=allies.reduce((sum,x)=>{
        const def=s.catalog[x.cardId];
        if(x===m||x.silenced||def.kind!=='minion'||!def.guardCombatMechs)return sum;
        const peers=allies.filter(y=>{const d=s.catalog[y.cardId];return y!==x&&d.kind==='minion'&&d.tribe==='mech';});
        return sum+(peers.length>=2?def.guardCombatMechs:0);
      },0);
      amount=Math.max(1,amount-reduction);
    }
    if(target.player!==s.activePlayer&&!m.silenced&&card.kind==='minion'&&card.firstDamageBuffer&&m.usedDamageBufferTurn!==s.turn){
      m.usedDamageBufferTurn=s.turn;amount=Math.max(0,amount-card.firstDamageBuffer);
    }
    if(amount>0&&m.buffer){amount=Math.max(0,amount-m.buffer.amount);delete m.buffer;}
    if(amount===0){emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'buffer'});return 0;}
    const before=m.health;m.health=s.players[target.player].protectMinionsThisTurn?Math.max(1,m.health-amount):m.health-amount;
    if(before>m.health){log(s,target.player,`${s.catalog[m.cardId].name} 피해 ${before-m.health}`);emitVisual(s,{kind:'damage',target:visualTarget(target),side:target.player,amount:before-m.health,...(m.health<=0?{lethalHealth:m.health}:{})});if(cause){observeDamage(s,cause,target.player,'minion',before-Math.max(0,m.health));if(m.health<=0){markMortal(s,m,cause);markPirateTrialDeath(s,m,cause.owner);} }}
    else {
      log(s,target.player,`${s.catalog[m.cardId].name} 생명력 보호`);
      emitVisualBoundary(s,{kind:'prevented',side:target.player,target:visualTarget(target),reason:'protected'});
    }
    return Math.max(0,before-m.health);
  }
}
function summon(s:GameState,owner:PlayerId,cardId:string,card?:CardInstance,position?:number,slot?:number):Minion|undefined {
  const p=s.players[owner],def=s.catalog[cardId];
  requireRule(def?.kind==='minion','잘못된 소환 카드');
  if(boardSize(s,owner)>=RULES.maxBoard)return;
  const keywords=[...new Set([...(def.keywords??[]),...(card?.handKeywords??[])])];
  const enteredOrder=s.nextEntryOrder??1;s.nextEntryOrder=enteredOrder+1;
  const baseAttack=card?.copyBaseStats??def.attack,baseHealth=card?.copyBaseStats??def.health;
  const m:Minion={...(card??instance(s,cardId)),originalOwner:owner,attack:baseAttack+(card?.handAttack??0),health:baseHealth+(card?.handHealth??0),maxHealth:baseHealth+(card?.handHealth??0),attacksRemaining:(keywords.includes('charge')||keywords.includes('rush'))&&s.activePlayer===owner?(keywords.includes('windfury')?2:1):0,attacksMadeThisTurn:0,summonedTurn:s.turn,enteredOrder,keywords};
  if(card?.copyBaseStats){m.transformedBaseAttack=baseAttack;m.transformedBaseHealth=baseHealth;delete m.copyBaseStats;}
  delete m.costDiscount;delete m.handAttack;delete m.handHealth;delete m.handKeywords;
  if(card?.startDeckOwner===owner&&def.collectible!==false&&!p.deployments?.some(d=>d.instanceId===card.instanceId)){
    (p.deployments??=[]).push({instanceId:card.instanceId,cardId});
  }
  insertBoardMinion(s,owner,slot??(position===undefined?boardSize(s,owner):boardSlotForIndex(s,owner,position)),m);
  if(s.firstMinionSummons?.turn!==s.turn)s.firstMinionSummons={turn:s.turn,ids:[]};
  const first=s.firstMinionSummons.ids;
  if(first.length<2&&!first.includes(m.instanceId))first.push(m.instanceId);
  if(!card)log(s,owner,`${def.name} 소환`);
  emitVisualBoundary(s,{kind:'summoned',side:owner,target:{kind:'minion',instanceId:m.instanceId}});
  return m;
}
/** Shared death queue: simultaneous deaths are removed before deathrattles; order of entry is independent of board position. */
function entryOrder(a:Minion,b:Minion):number{return (a.enteredOrder??0)-(b.enteredOrder??0);}
type GameEvent={kind:'summon'|'spell'|'spellPlayed'|'death'|'damage'|'heal'|'overheal'|'overload'|'overloadCardPlayed'|'cardPlayed'|'secretPlayed'|'heroAttacked'|'minionAttacked'|'armor'|'deathrattle'|'minionKilled'|'heroKilledMinion'|'selfDamage'|'weaponEquipped';owner:PlayerId;target?:Character;cardId?:string;amount?:number;attackTarget?:Character;deathNumber?:number;overload?:number;combat?:boolean;noDelayedReturn?:boolean;partCopy?:EffectContext['partCopy']};
function matchesTrigger(s:GameState,event:GameEvent,trigger:Trigger['event'],owner:PlayerId,m:Minion):boolean {
  const friendly=owner===event.owner;
  const subject=event.target?.kind==='minion'?event.target.minion:undefined;
  const another=subject!==m;
  switch(trigger){
    case 'friendlyWeaponEquipped':return event.kind==='weaponEquipped'&&friendly;
    case 'friendlyHeroMinionKill':return event.kind==='heroKilledMinion'&&friendly;
    case 'selfMinionKill':return event.kind==='minionKilled'&&subject===m;
    case 'friendlyHeroSelfDamage':return event.kind==='selfDamage'&&friendly;
    case 'friendlyDeathrattle':return event.kind==='deathrattle'&&friendly&&another;
    case 'friendlyArmorGained':return event.kind==='armor'&&friendly;
    case 'enemyMinionPlayed':return event.kind==='cardPlayed'&&!friendly&&!!subject;
    case 'friendlySurvivingMinionAttacked':return event.kind==='minionAttacked'&&friendly&&another&&!!subject&&subject.health>0&&s.players[event.owner].board.includes(subject);
    case 'friendlyMinionAttacked':return event.kind==='minionAttacked'&&friendly&&another;
    case 'selfAttackCompleted':return event.kind==='minionAttacked'&&subject===m;
    case 'friendlyCharacterHealed':return event.kind==='heal'&&friendly;
    case 'friendlyMinionHealed':return event.kind==='heal'&&friendly&&!!subject&&another;
    case 'selfOverhealed':return event.kind==='overheal'&&subject===m;
    case 'selfHealed':return event.kind==='heal'&&subject===m;
    case 'anyCharacterHealed':return event.kind==='heal';
    case 'anyMinionHealed':return event.kind==='heal'&&!!subject;
    case 'friendlyPartPlayed':return event.kind==='spellPlayed'&&friendly&&!!event.cardId&&isPart(s.catalog[event.cardId]);
    case 'friendlyMinionPlayed':return event.kind==='cardPlayed'&&friendly&&!!subject&&another;
    case 'friendlyHeroAttackedMinion':return event.kind==='heroAttacked'&&friendly&&!!subject;
    case 'friendlyHeroAttacked':return event.kind==='heroAttacked'&&friendly;
    case 'firstOtherMinionSummoned':
      return event.kind==='summon'&&!!subject&&another&&s.firstMinionSummons?.turn===s.turn&&s.firstMinionSummons.ids.find(id=>id!==m.instanceId)===subject.instanceId;
    case 'anyMinionSummoned':return event.kind==='summon'&&another;
    case 'friendlyMinionSummoned':return event.kind==='summon'&&friendly&&another;
    case 'friendlyCardPlayed':return event.kind==='cardPlayed'&&friendly&&another;
    case 'friendlyOverloadCardPlayed':return event.kind==='overloadCardPlayed'&&friendly&&another;
    case 'friendlyOverload':return event.kind==='overload'&&friendly;
    case 'anySecretPlayed':return event.kind==='secretPlayed';
    case 'anySpellPlayed':return event.kind==='spellPlayed';
    case 'friendlySpellPlayed':return event.kind==='spellPlayed'&&friendly;
    case 'friendlySpellCast':return event.kind==='spell'&&friendly;
    case 'friendlyFirstMinionDied':return event.kind==='death'&&friendly&&event.deathNumber===1;
    case 'friendlyMinionDied':return event.kind==='death'&&friendly;
    case 'anyMinionDied':return event.kind==='death';
    case 'friendlyMinionDamaged':return event.kind==='damage'&&friendly;
    case 'anyMinionDamaged':return event.kind==='damage';
    case 'selfDamaged':return event.kind==='damage'&&subject===m;
  }
}
interface Resolver extends EffectOps {event(event:GameEvent):void}
function resolution(s:GameState):Resolver {
  const queue:{owner:PlayerId;effects:Effect[];source:Character;live?:boolean;eventTarget?:Character;eventCardId?:string;eventOwner?:PlayerId;eventAmount?:number;noDelayedReturn?:boolean;partCopy?:EffectContext['partCopy'];deathSecret?:boolean;deathrattle?:boolean;weapon?:Weapon}[]=[];
  const damageQueue:typeof queue=[];
  const heroSecretEvents:{owner:PlayerId;target:Character;amount:number}[]=[];
  const placements=new Map<Minion,DeathPlacement>();
  const announcedRattles=new Set<Minion>();
  let processing=false,processingDamage=false,budget=256,fatigueLethal=false;
  const effectDraw=(id:PlayerId,source=id)=>{const p=s.players[id],previous=p.fatigue,life=p.health+p.armor,card=draw(s,id,true,ops,source);if(p.fatigue>previous){if(p.health===0)fatigueLethal=true;if(id!==s.activePlayer&&p.health+p.armor<life)heroSecretEvents.push({owner:id,target:hero(id),amount:p.fatigue});}return card;};
  const emit=(event:GameEvent)=>{
    if(event.kind==='summon'&&event.owner===s.activePlayer&&event.target&&s.players[other(event.owner)].secrets.length){
      triggerSecrets(s,other(event.owner),'enemySummon',event.target);
    }
    if(event.kind==='cardPlayed'&&event.target?.kind==='minion'&&event.owner===s.activePlayer&&s.players[event.owner].minionsPlayedThisTurn===1){
      const w=s.players[event.owner].weapon,def=w?.cardId?s.catalog[w.cardId]:undefined;
      if(def?.kind==='weapon'&&def.firstMinionPlayed)queue.push({owner:event.owner,effects:def.firstMinionPlayed,source:hero(event.owner),eventTarget:event.target,weapon:w!});
    }
    if(event.kind==='death'&&event.owner===s.activePlayer){
      const w=s.players[event.owner].weapon,def=w?.cardId?s.catalog[w.cardId]:undefined;
      if(def?.kind==='weapon'&&def.friendlyDeathThisTurn)queue.push({owner:event.owner,effects:def.friendlyDeathThisTurn,source:hero(event.owner),eventTarget:event.target,weapon:w!});
    }
    if(event.kind==='summon'&&event.target?.kind==='minion'){
      const w=s.players[event.owner].weapon,def=w?.cardId?s.catalog[w.cardId]:undefined;
      if(def?.kind==='weapon'&&def.friendlySummon)queue.push({owner:event.owner,effects:def.friendlySummon,source:hero(event.owner),eventTarget:event.target,weapon:w!});
    }
    for(const {owner,m} of ([0,1] as const).flatMap(owner=>s.players[owner].board.map(m=>({owner,m}))).sort((a,b)=>entryOrder(a.m,b.m))){
      if((m.health<=0&&event.kind!=='damage')||m.silenced)continue;const def=s.catalog[m.cardId];if(def?.kind!=='minion'||!def.triggers)continue;
      for(const [index,trigger] of def.triggers.entries()){
        const target=event.target,subject=target?.kind==='minion'?target.minion:undefined;
        const matches=matchesTrigger(s,event,trigger.event,owner,m);
        if(!matches||trigger.activeOnly&&s.activePlayer!==owner||trigger.opponentTurn&&s.activePlayer===owner)continue;
        if(trigger.activeEventOwner&&event.owner!==s.activePlayer)continue;
        if(trigger.spellNumber!==undefined){
          const spells=s.players[event.owner].printedSpellsThisTurn??[];
          if(spells.filter(cost=>cost>=(trigger.minCost??0)).length!==trigger.spellNumber)continue;
        }
        if(trigger.combatOnly&&!event.combat||trigger.excludeSelf&&subject===m)continue;
        const limit=trigger.limitPerTurn??(trigger.oncePerTurn?1:0);
        const count=m.triggerTurns?.[index]===s.turn?(m.triggerCounts?.[index]??1):0;
        if(limit&&count>=limit)continue;
        if(trigger.minOverload!==undefined&&(event.overload??0)<trigger.minOverload)continue;
        if(trigger.attackNumber!==undefined&&subject?.attacksMadeThisTurn!==trigger.attackNumber)continue;
        if(trigger.heroTarget&&(event.attackTarget?.kind!=='hero'||event.attackTarget.player===owner))continue;
        if(trigger.survived&&m.health<=0)continue;
        const subjectCard=subject?s.catalog[subject.cardId]:undefined;
        if(trigger.collectibleOnly&&(subjectCard?.kind!=='minion'||subjectCard.collectible===false))continue;
        if(trigger.maxAttack!==undefined&&(!subject||subject.attack>trigger.maxAttack))continue;
        const played=event.cardId??subject?.cardId;
        if(trigger.minCost!==undefined&&(!played||s.catalog[played].cost<trigger.minCost))continue;
        if(trigger.minAmount!==undefined&&(event.amount??0)<trigger.minAmount)continue;
        if(trigger.tribe){const c=subject?s.catalog[subject.cardId]:undefined;if(c?.kind!=='minion'||c.tribe!==trigger.tribe)continue;}
        if(limit){(m.triggerTurns??={})[index]=s.turn;(m.triggerCounts??={})[index]=count+1;}
        (event.kind==='damage'?damageQueue:queue).push({owner,effects:trigger.effects,source:{kind:'minion',player:owner,minion:m},live:event.kind!=='damage',eventTarget:target,eventCardId:event.cardId,eventOwner:event.owner,eventAmount:event.amount,noDelayedReturn:event.noDelayedReturn,partCopy:event.partCopy});
      }
    }
  };
  const ops:Resolver={event:emit,fight:(a,b)=>{if(a.kind==='minion')combat(s,a,b,a.minion.attack,'minion',()=>{});},overload:id=>emit({kind:'overload',owner:id}),deathPlacement:m=>placements.get(m),damage:(c,n,cause,combat)=>{const before=c.kind==='minion'?c.minion.health:s.players[c.player].health;const armorBefore=c.kind==='hero'?s.players[c.player].armor:0;const dealt=damage(s,c,n,ops,cause,combat);
    if(c.kind==='hero'&&dealt&&c.player===s.activePlayer){
      for(const m of abilitySources(s,c.player,'painGrowth'))m.attack++;
    }
    if(c.kind==='hero'&&!combat&&cause?.owner===c.player&&s.players[c.player].health<before)emit({kind:'selfDamage',owner:c.player,target:c});if(c.kind==='hero'&&(s.players[c.player].health<before||s.players[c.player].armor<armorBefore)&&c.player!==s.activePlayer&&s.phase==='playing')heroSecretEvents.push({owner:c.player,target:c,amount:n});if(c.kind==='minion'&&dealt)emit({kind:'damage',owner:c.player,target:c,combat,amount:before-Math.max(0,c.minion.health)});return dealt;},heal:(c,n,owner)=>{if(c.kind==='hero'){const p=s.players[c.player];const before=p.health;p.health=Math.min(p.maxHealth??RULES.heroHealth,p.health+n);if(p.health>before){if(owner===c.player){p.heroHealing=(p.heroHealing??0)+p.health-before;if(s.activePlayer===c.player)p.heroHealThisTurn=(p.heroHealThisTurn??0)+p.health-before;}emitVisual(s,{kind:'heal',target:visualTarget(c),side:c.player,amount:p.health-before});if(owner===c.player&&observingCombat(s))emitCombat(s,{kind:'heal',owner,amount:p.health-before});emit({kind:'heal',owner:c.player,target:c,amount:p.health-before});}}else{const before=c.minion.health;const excess=before+n-c.minion.maxHealth;c.minion.health=Math.min(c.minion.maxHealth,before+n);if(excess>0)emit({kind:'overheal',owner:c.player,target:c,amount:excess});if(c.minion.health>before){if(c.minion.health>0&&observingCombat(s))clearMortal(s,c.minion);emitVisual(s,{kind:'heal',target:visualTarget(c),side:c.player,amount:c.minion.health-before});if(owner===c.player){const p=s.players[c.player];p.minionHealing=(p.minionHealing??0)+c.minion.health-before;c.minion.healedByOwnSide=c.player;if(observingCombat(s))emitCombat(s,{kind:'minionHeal',owner,amount:c.minion.health-before});}if(c.player===s.activePlayer&&owner===c.player&&c.minion.health===c.minion.maxHealth){
        for(const m of abilitySources(s,c.player,'fullHealAttack'))if(once(s,m))c.minion.attack=c.minion.health;
      }
      emit({kind:'heal',owner:c.player,target:c,amount:c.minion.health-before});}}},draw:(id,source)=>{effectDraw(id,source);},drawCard:effectDraw,summon:(id,c,card,position,source=id,observe=true)=>{
    const m=summon(s,id,c,card,position);
    if(m){
      if(observe&&source===id&&observingCombat(s))observedSummon(s,id,m);
      emit({kind:'summon',owner:id,target:{kind:'minion',player:id,minion:m}});
    }
    return m;
  },copyMinionAsOne:(id,subject,zone)=>{
    if(zone==='hand'){
      if(s.players[id].hand.length<RULES.maxHand)s.players[id].hand.push({...instance(s,subject.cardId),copyBaseStats:1});
    }else if(boardSize(s,id)<RULES.maxBoard){
      const copy={...instance(s,subject.cardId),copyBaseStats:1 as const};
      if(ops.summon(id,subject.cardId,copy))log(s,id,`${s.catalog[subject.cardId].name} 복사본 소환`);
    }
  },addCard:(id,c,noPartRecursion,discount,noDelayedReturn)=>{if(s.players[id].hand.length<RULES.maxHand)s.players[id].hand.push({...instance(s,c),...(noPartRecursion?{noPartRecursion:true}:{}),...(discount?{costDiscount:discount}:{}),...(noDelayedReturn?{noDelayedReturn:true}:{})});},weaponEquipped:owner=>emit({kind:'weaponEquipped',owner}),armor:(owner,amount)=>{if(amount>0){s.players[owner].armor+=amount;emit({kind:'armor',owner,amount});}},settle:()=>{
    if(s.phase==='finished'||processingDamage)return;
    // Damage reactions resolve before removing mortally wounded minions, so
    // armor and draw effects can trigger on their source's lethal damage.
    processingDamage=true;
    while((heroSecretEvents.length||damageQueue.length)&&(s as GameState).phase!=='finished'){
      if(heroSecretEvents.length){const e=heroSecretEvents.shift()!;triggerSecrets(s,e.owner,'friendlyHeroDamaged',e.target,undefined,undefined,e.amount,ops);continue;}
      requireRule(--budget>=0,'효과 연쇄 처리 한도를 초과했습니다.');
      const next=damageQueue.shift()!;resolveEffects(s,next.effects,{owner:next.owner,source:next.source,eventTarget:next.eventTarget,eventAmount:next.eventAmount,noDelayedReturn:next.noDelayedReturn,partCopy:next.partCopy},ops);
    }
    processingDamage=false;
    if((s as GameState).phase==='finished'){
      for(const side of [0,1] as const)removeBoardMinions(s,side,m=>{
        if(m.health>0)return true;
        if(observingCombat(s))observedDeath(s,m,side);
        return false;
      });
      return;
    }
    let changed:boolean;
    // Aura loss can cause additional death waves before any deathrattle runs.
    // Keep the initial positional anchors throughout that entire removal phase.
    const waveSlots:[DeathSlot[]|undefined,DeathSlot[]|undefined]=[undefined,undefined];
    do{
      refreshAuras(s);changed=false;
      const dead=([0,1] as const).flatMap(id=>{
        const board=s.players[id].board;if(!board.some(m=>m.health<=0))return [];
        const slots=waveSlots[id]??=board.map(minion=>({minion,replacements:[]}));
        return board.flatMap(m=>{if(m.health>0)return [];const index=slots.findIndex(slot=>slot.minion===m);placements.set(m,{slots,index});return [{id,m}];});
      }).sort((a,b)=>entryOrder(a.m,b.m));
      if(dead.length)changed=true;
      for(const side of [0,1] as const)removeBoardMinions(s,side,m=>m.health>0);
      const deathNumbers=new Map<Minion,number>();
      for(const {id,m} of dead){
        const card=s.catalog[m.cardId],p=s.players[id];
        if(card.kind==='minion'){
          if(m.startDeckOwner===id){const first=p.deployments?.find(d=>d.instanceId===m.instanceId&&d.cardId===m.cardId);if(first)first.died=true;}
          if(s.catalog.requiem_soul){
            (p.friendlyDeathCards??=[]).push(card.id);
            const deaths=p.friendlyDeathsByTribe??={};
            deaths[card.tribe]=(deaths[card.tribe]??0)+1;
          }
          p.minionDeaths={turn:s.turn,count:(p.minionDeaths?.turn===s.turn?p.minionDeaths.count:0)+1};
          deathNumbers.set(m,p.minionDeaths.count);
          if(card.tribe==='undead'){if(s.activePlayer===id)p.undeadDiedOwnTurn=s.turn;else p.undeadDiedOpponentTurn=s.turn;}
          if(card.collectible!==false){
            p.collectibleDeaths={turn:s.turn,count:(p.collectibleDeaths?.turn===s.turn?p.collectibleDeaths.count:0)+1};
            if(card.cost>=4&&m.healedByOwnSide===id&&!p.healedDeaths?.includes(m.cardId))(p.healedDeaths??=[]).push(m.cardId);
            if(card.tribe==='mech'){
              const lineage=m.lineage??m.instanceId;
              if(!p.mechDeaths?.some(d=>d.lineage===lineage))(p.mechDeaths??=[]).push({lineage,cardId:m.cardId});
              if(card.cost<=3&&m.revivedTurn!==s.turn)(p.smallMechDeaths??=[]).push({turn:s.turn,lineage,cardId:m.cardId});
            }
          }
        }
      }
      for(const player of [0,1] as const){
        const pending=s.players[player].pendingDemons;
        if(!pending)continue;
        delete s.players[player].pendingDemons;
        for(const _ of pending)ops.summon(player,'abyss_demon_22');
      }
      for(const {id,m} of dead){const queueStart=queue.length,c=s.catalog[m.cardId],source={kind:'minion' as const,player:id,minion:m,deathPlacement:placements.get(m)};if(c)log(s,id,`${c.name} 사망`);emitVisual(s,{kind:'death',target:visualTarget(source),side:id});if(observingCombat(s))observedDeath(s,m,id);if(!m.silenced&&c?.kind==='minion'&&c.deathrattle)queue.push({owner:id,effects:c.deathrattle,source,deathrattle:true});if(m.deathrattleSummons?.length)queue.push({owner:id,effects:m.deathrattleSummons.map(cardId=>({kind:'summon',cardId,count:1})),source,deathrattle:true});if(m.deathrattleAttackSummons?.length)queue.push({owner:id,effects:m.deathrattleAttackSummons.map(cardId=>({kind:'summon',cardId,count:1,inheritAttack:true})),source,deathrattle:true});
        if(m.diedWhileAttacking&&id===s.activePlayer&&queue.length>queueStart&&s.players[id].board.some(ally=>{const def=s.catalog[ally.cardId];return ally.health>0&&!ally.silenced&&def.kind==='minion'&&def.repeatAttackDeathrattle;}))queue.push(...queue.slice(queueStart));
        emit({kind:'death',owner:id,target:source,combat:m.diedInCombat,deathNumber:deathNumbers.get(m)});if(id!==s.activePlayer&&s.phase==='playing')queue.push({owner:id,effects:[],source,deathSecret:true});}
    }while(changed);
    if(s.players.some(p=>p.health===0)){
      const winner=s.players[0].health===0?(s.players[1].health===0?null:1):0;
      finish(s,winner,fatigueLethal?'fatigue':'health');return;
    }
    if(processing)return;
    processing=true;
    while(queue.length&&(s as GameState).phase!=='finished'){
      requireRule(--budget>=0,'효과 연쇄 처리 한도를 초과했습니다.');
      const next=queue.shift()!;if(next.weapon&&s.players[next.owner].weapon!==next.weapon)continue;if(next.deathSecret){triggerSecrets(s,next.owner,'friendlyMinionDied',next.source,undefined,undefined,undefined,ops);continue;}if(next.live&&next.source.kind==='minion'&&(!s.players[next.owner].board.includes(next.source.minion)||next.source.minion.silenced))continue;
      if(next.deathrattle){
        emitVisual(s,{kind:'deathrattle',side:next.owner,target:visualTarget(next.source)});
        if(next.source.kind==='minion'&&!announcedRattles.has(next.source.minion)){announcedRattles.add(next.source.minion);emit({kind:'deathrattle',owner:next.owner,target:next.source});}
      }
      resolveEffects(s,next.effects,{owner:next.owner,source:next.source,eventTarget:next.eventTarget,eventCardId:next.eventCardId,eventOwner:next.eventOwner,eventAmount:next.eventAmount,noDelayedReturn:next.noDelayedReturn,partCopy:next.partCopy},ops);
    }
    processing=false;
  }};
  return ops;
}
function runEffects(s:GameState,effects:Effect[],ctx:EffectContext):void {resolveEffects(s,effects,ctx,resolution(s));}
function turnEffects(s:GameState,owner:PlayerId,trigger:'startTurn'|'endTurn'):void {
  const snapshot=([owner,other(owner)] as PlayerId[]).flatMap(id=>s.players[id].board.map(m=>({id,m}))).sort((a,b)=>entryOrder(a.m,b.m));
  for(const {id,m} of snapshot){if(s.phase==='finished')break;if(m.silenced||!s.players[id].board.includes(m))continue;const c=s.catalog[m.cardId];if(c?.kind!=='minion')continue;
    if(id===owner&&c[trigger])runEffects(s,c[trigger]!,{owner:id,source:{kind:'minion',player:id,minion:m}});
    if(trigger==='endTurn'&&c.endAnyTurn&&s.players[id].board.includes(m))runEffects(s,c.endAnyTurn,{owner:id,source:{kind:'minion',player:id,minion:m}});
  }
}
function reservePirateCard(s:GameState,owner:PlayerId,card:CardInstance,target?:Character,reduction=0,position=boardSize(s,owner)):void {
  const schedule=pirateTrialSchedule(card.cardId,s.catalog[card.cardId]);
  if(!schedule)return;
  const turns=schedule.timing==='start'?Math.max(0,schedule.turns-reduction):schedule.turns;
  const reservation:PirateReservation={owner,card,turn:s.turn+turns*2,timing:schedule.timing,
    ...(target?.kind==='hero'?{targetHero:target.player}:target?.kind==='minion'?{targetId:target.minion.instanceId,targetEntry:target.minion.enteredOrder}:{})};
  const minion=isDelayedPirateMinion(s.catalog[card.cardId]);
  const muster=isPirateMuster(card.cardId);
  (s.pirateReservations??=[]).push(reservation);
  const count=minion?1:muster?Math.min(3,RULES.maxBoard-boardSize(s,owner)):0;
  for(let i=0;i<count;i++)addBoardReservation(s,reservation,position+i,`${card.instanceId}:${i}`,minion?card.cardId:pirateTrialId('muster_sailor'));
  // A zero-slot muster must not summon retroactively when a space later opens.
  if(muster)reservation.slots??=[];
  if(schedule.timing==='start'&&(turns===0||s.players[owner].board.some(m=>m.cardId===pirateTrialId('fleet_commander')&&!m.silenced&&m.health>0)))resolvePirateCard(s,reservation);
}
function resolvePirateReservations(s:GameState,owner:PlayerId,timing:PirateReservation['timing']):void {
  const queue=s.pirateReservations;
  if(!queue)return;
  const due=queue.filter(r=>r.owner===owner&&r.timing===timing&&r.turn<=s.turn);
  for(const reservation of due){if(s.phase!=='playing')break;resolvePirateCard(s,reservation);}
}
function resolvePirateCard(s:GameState,reservation:PirateReservation):void {
  const {owner,card,targetHero,targetId,targetEntry,slots}=reservation;
  log(s,owner,`${s.catalog[card.cardId].name} 예약 해결`);
  const arrival=(cardId:string,original?:CardInstance)=>{
    const minion=summon(s,owner,cardId,original,undefined,freeBoardReservation(s,reservation));
    if(minion){
      if(!original&&observingCombat(s))observedSummon(s,owner,minion);
      const ops=resolution(s);ops.event({kind:'summon',owner,target:{kind:'minion',player:owner,minion}});ops.settle();
    }
    else log(s,owner,'전장이 가득 차 증원 불발');
  };
  try {
    if(slots){
      while(slots.length&&s.phase==='playing')arrival(slots[0].cardId,isPirateMuster(card.cardId)?undefined:card);
      return;
    }
    const enemy=other(owner);
    const target=s.players[enemy].board.find(m=>m.instanceId===targetId&&m.enteredOrder===targetEntry);
    const chosen:Character|undefined=target?{kind:'minion',player:enemy,minion:target}:targetHero===enemy?{kind:'hero',player:enemy}:undefined;
    let effects:Effect[];
    switch(card.cardId){
      case 'pirate_trial_muster': effects=[{kind:'summon',cardId:pirateTrialId('muster_sailor'),count:3}];break;
      case 'pirate_trial_deck_cannon': if(!chosen){log(s,owner,'예약 대상 이탈로 불발');return;} effects=[{kind:'damage',target:'chosen',amount:5}];break;
      case 'pirate_trial_musket_volley': effects=[{kind:'damage',target:'enemyMinions',amount:2}];break;
      case 'pirate_trial_sea_supplies': effects=[{kind:'draw',amount:4},{kind:'summon',cardId:pirateTrialId('supply_token'),count:1}];break;
      case 'pirate_trial_towing_harpoon': if(!target){log(s,owner,'예약 대상 이탈로 불발');return;} effects=[{kind:'destroy',target:'chosen'}];break;
      case 'pirate_trial_eat_tangerine': effects=[{kind:'heal',target:'friendlyHero',amount:12}];break;
      case 'pirate_trial_broadside': effects=[{kind:'damage',target:'enemyMinions',amount:5}];break;
      case 'pirate_trial_heavy_transport': effects=[{kind:'searchDeck',count:1,cardKind:'minion',minCost:6,discount:3}];break;
      default:{
        arrival(card.cardId,card);
        return;
      }
    }
    runEffects(s,effects,{owner,combatSource:'spell',chosen,lifesteal:s.catalog[card.cardId].keywords?.includes('lifesteal')});
  }finally{
    while(reservation.slots?.length)freeBoardReservation(s,reservation);
    s.pirateReservations=s.pirateReservations?.filter(item=>item!==reservation);
  }
}
function spellPowerMultiplier(s:GameState,id:PlayerId):number{return s.players[id].board.reduce((n,m)=>{const c=s.catalog[m.cardId];return n*(!m.silenced&&m.health>0&&c?.kind==='minion'?(c.spellAndPowerMultiplier??1):1);},1);}
/** Temporary control lasts through the current player's end-turn effects. */
function returnTemporaryControl(s:GameState,actor:PlayerId):void{
  const p=s.players[actor];let changed=false;
  for(const m of [...p.board]){
    const dest=m.returnController;if(dest===undefined)continue;delete m.returnController;changed=true;
    if(boardSize(s,dest)>=RULES.maxBoard){m.health=0;continue;}
    removeBoardMinions(s,actor,x=>x!==m);m.attacksRemaining=0;insertBoardMinion(s,dest,boardSize(s,dest),m);log(s,actor,`${s.catalog[m.cardId].name} 조종 종료`);
  }
  if(changed)resolution(s).settle();
}
function triggerSecrets(s:GameState,owner:PlayerId,trigger:SecretTrigger,eventTarget?:Character,eventAttacker?:Character,attackEvent?:{target:Character},eventDamage?:number,resolver?:Resolver,spellEvent?:{target?:Character},transportOnly=false):boolean {
  const p=s.players[owner];
  for(const secret of [...p.secrets]){
    if(s.phase==='finished')return true;
    const c=s.catalog[secret.cardId];
    if(c?.kind!=='secret'||c.onlyOncePerGame&&p.secretsActivated?.includes(c.id))continue;
    const current=attackEvent?.target??spellEvent?.target??eventTarget;
    const matches=attackEvent?(c.trigger==='enemyAttackAny'||c.trigger==='enemyAttackHero'&&current?.kind==='hero'&&current.player===owner||c.trigger==='enemyMinionAttack'&&eventAttacker?.kind==='minion'||c.trigger==='enemyAttackFriendlyMinion'&&current?.kind==='minion'&&current.player===owner):c.trigger===trigger||trigger==='enemyCastSpell'&&c.trigger==='enemyTargetMinionSpell'&&current?.kind==='minion';
    if(c.id===pirateTrialId('hidden_reinforcements')&&(current?.kind!=='minion'||pirateTrialDeathOwner(current.minion)!==other(owner)))continue;
    if(transportOnly&&c.id!==pirateTrialId('emergency_transport')&&c.id!==pirateTrialId('grappling_hooks'))continue;
    if(c.id===pirateTrialId('emergency_transport')&&s.catalog[pirateTrialId('grappling_hooks')]?.kind!=='secret'&&!largeHandCards(s.catalog,p.hand).length)continue;
    if(!matches||c.needsBoardSpace&&boardSize(s,owner)>=RULES.maxBoard||c.needsMinionAttacker&&eventAttacker?.kind!=='minion'||c.needsFriendlyMinion&&!p.board.some(m=>m.health>0))continue;
    if(c.effects.some(e=>e.kind==='copyBasicMinion'&&e.from==='event'&&current?.kind==='minion'&&s.catalog[current.minion.cardId].cost<(e.minCostForArmor??Infinity))&&boardSize(s,owner)>=RULES.maxBoard)continue;
    if(c.eventMinionMinCost!==undefined&&(current?.kind!=='minion'||s.catalog[current.minion.cardId].cost<c.eventMinionMinCost))continue;
    if(c.effects.some(e=>e.kind==='redirectAttackRandom')&&eventAttacker?.kind==='hero'&&!s.players.some(p=>p.board.length))continue;
    p.secrets=p.secrets.filter(x=>x.instanceId!==secret.instanceId);if(c.onlyOncePerGame)(p.secretsActivated??=[]).push(c.id);
    log(s,owner,`비밀 발동: ${c.name}`);
    emitVisual(s,{kind:'secretTriggered',cardId:c.id,side:owner});
    const ctx:EffectContext={owner,combatSource:'card',eventTarget:current,eventAttacker,eventDamage,lifesteal:c.keywords?.includes('lifesteal')};
    withVisualCause(s,{kind:'secret',side:owner,cardId:c.id},()=>{
      if(resolver)resolveEffects(s,c.effects,ctx,resolver);else runEffects(s,c.effects,ctx);
    });
    if(attackEvent&&ctx.redirected)attackEvent.target=ctx.redirected;if(spellEvent&&ctx.redirected)spellEvent.target=ctx.redirected;
    for(const wielder of [owner,other(owner)]){const w=s.players[wielder].weapon,weapon=w?.cardId?s.catalog[w.cardId]:undefined;if(s.phase==='playing'&&weapon?.kind==='weapon'&&weapon.secretRevealed&&(wielder===owner||weapon.secretRevealedSide==='both')&&(!weapon.secretOncePerTurn||w?.lastSecretTurn!==s.turn)){if(weapon.secretOncePerTurn&&w)w.lastSecretTurn=s.turn;weaponEffects(s,wielder,weapon.id,weapon.secretRevealed,resolver);}}
    if(ctx.canceled || (eventAttacker?.kind==='minion'&&(eventAttacker.minion.health<=0||!s.players[eventAttacker.player].board.includes(eventAttacker.minion))))return true;
  }
  return false;
}
function completeSpell(s:GameState,id:PlayerId,def:Card,chosen?:Character):void {
  if(def.kind==='spell'&&s.catalog.requiem_soul){
    const p=s.players[id],history=p.resolvedSpellIds??=[];
    if(!history.includes(def.id))history.push(def.id);
    p.highestSpellBaseCost=Math.max(p.highestSpellBaseCost??0,def.cost);
  }
  if(s.phase!=='playing')return;
  const ops=resolution(s);ops.event({kind:'spell',owner:id,target:chosen,cardId:def.id});ops.settle();
  if(def.kind==='spell'&&s.phase==='playing')triggerSecrets(s,other(id),'enemySpellResolved',chosen);
}
function playCard(s: GameState, id: PlayerId, instanceId: unknown, target:unknown, position:unknown,choiceIndex:unknown,secondTarget:unknown,targets:unknown): void {
  const p = s.players[id];
  const index = p.hand.findIndex(c => c.instanceId === instanceId);
  requireRule(index >= 0, '자신의 손패에 없는 카드입니다.');
  const card = p.hand[index];
  const def = s.catalog[card.cardId];
  const cost=currentCost(def,s.catalog,id,[s.players[0].board,s.players[1].board],p.weapon,card.costDiscount,p.nextSecretFree,p.minionsPlayedThisTurn,{...p,handCount:p.hand.length,turn:s.turn,zeroCostCopy:card.zeroCostCopy});
  requireRule(p.mana >= cost, '마나가 부족합니다.');
  if (def.kind === 'minion') {
    requireRule(boardSize(s,id) < RULES.maxBoard||def.requiresFriendlySacrifice, '전장은 최대 7개 하수인입니다.');
    requireRule(position===undefined||integer(position,0,boardSize(s,id)),'잘못된 배치 위치');
  } else {
    requireRule(position===undefined,'하수인만 배치 위치를 지정할 수 있습니다.');
  }
  const choices=(def.kind==='minion'||def.kind==='spell')?def.choices:undefined;
  requireRule(choices?integer(choiceIndex,0,choices.length-1):choiceIndex===undefined,'올바른 카드 효과를 선택해야 합니다.');
  const choice=choices?.[choiceIndex as number];
  let effects=choice?.effects??(def.kind==='minion'||def.kind==='weapon'?def.battlecry:def.kind==='spell'||def.kind==='coin'?def.effects:undefined);
  const rule=effectiveTargetRule(def,p.cardsPlayedThisTurn>0,choiceIndex as number|undefined,{player:p,turn:s.turn});
  const chosen=chooseTarget(s,id,rule,target,def.kind==='minion'||def.kind==='weapon',def.kind==='spell',typeof position==='number'?boardIndexForSlot(s,id,position):undefined);
  if(def.kind==='minion'&&def.requiresFriendlySacrifice)requireRule(chosen?.kind==='minion'&&chosen.player===id,'내 하수인 하나를 희생해야 합니다.');
  requireRule(targets===undefined||def.kind==='minion'&&def.maxBattlecryTargets!==undefined&&Array.isArray(targets)&&targets.length<=def.maxBattlecryTargets,'잘못된 전투의 함성 대상');
  const multiRule=def.kind==='minion'?def.multiBattlecryTargetRule??'enemyCharacter':'enemyCharacter';
  const chosenTargets=Array.isArray(targets)?targets.map(target=>chooseTarget(s,id,multiRule,target)!):undefined;
  if(def.kind==='minion'&&effects?.some(e=>e.kind==='swapSelectedMinionStats')){
    const required=availableTargets(s,id,multiRule).length>=2?2:0;
    requireRule((chosenTargets?.length??0)===required,'서로 다른 아군 하수인 둘을 선택해야 합니다.');
  }
  if(chosenTargets)requireRule(new Set(chosenTargets.map(c=>c.kind==='hero'?c.player:c.minion.instanceId)).size===chosenTargets.length,'서로 다른 적을 선택해야 합니다.');
  const bothSides=effects?.some(e=>e.kind==='original'&&e.op==='exchangeHealth');
  const sacrificePair=effects?.some(e=>e.kind==='original'&&e.op==='doubleSacrifice');
  if(bothSides||sacrificePair)requireRule(secondTarget!==undefined,'두 번째 대상이 필요합니다.');
  const needsSecond=spellSelectsTwoTargets(def,choiceIndex as number|undefined)&&rule!==undefined&&availableTargets(s,id,rule,true).length>1;
  let secondChosen:Character|undefined;
  const optionalSecond=def.id===pirateTrialId('grappling_hooks')||spellAllowsSingleTarget(def,choiceIndex as number|undefined);
  if(needsSecond&&(!optionalSecond||secondTarget!==undefined)){
    secondChosen=chooseTarget(s,id,rule,secondTarget,false,true);
    requireRule(chosen?.kind==='minion'&&secondChosen?.kind==='minion'&&chosen.minion!==secondChosen.minion,'서로 다른 적 하수인을 선택해야 합니다.');
  }else requireRule(secondTarget===undefined,'두 번째 대상을 지정할 수 없습니다.');
  if(bothSides)requireRule(chosen?.player!==secondChosen?.player,'양측 하수인을 하나씩 선택하세요.');
  if(def.kind==='spell'){const reason=spellRequirementReason(effects,{...p,boardReservations:boardReservations(s,id)},s.players[other(id)],s.catalog);requireRule(!reason,reason??'주문을 사용할 수 없습니다.');}
  if(def.kind==='secret'){
    requireRule(p.secrets.length<RULES.maxSecrets,'비밀은 최대 5개입니다.');
    requireRule(!p.secrets.some(c=>c.cardId===def.id),'같은 비밀은 동시에 사용할 수 없습니다.');
  }
  const rooted=def.kind==='minion'&&p.rootDraw;
  if(rooted)delete p.rootDraw;
  if(p.featuredOpeningId===card.instanceId)delete p.featuredOpeningId;
  if(observingCombat(s))emitCombat(s,{kind:'play',owner:id,card:def,paid:cost});
  p.mana -= cost;if(def.kind==='secret')delete p.nextSecretFree;if(def.kind==='spell'||def.kind==='coin'||def.kind==='secret')delete p.nextSpellDiscount;
  if(def.kind==='spell')delete p.halfNextSpell;
  if(p.reservedCosts)p.reservedCosts=p.reservedCosts.filter(r=>!costReservationMatches(def,r,s.turn));
  p.hand.splice(index, 1);
  const comboActive=p.cardsPlayedThisTurn>0;p.cardsPlayedThisTurn++;if(def.kind==='minion'){
    p.minionsPlayedThisTurn=(p.minionsPlayedThisTurn??0)+1;
    if(!p.playedMinionTribes?.includes(def.tribe))(p.playedMinionTribes??=[]).push(def.tribe);
    const played=p.playedCosts??={};played.minion=Math.max(played.minion??0,def.cost);
    const byTribe=played.byTribe??={};byTribe[def.tribe]=Math.max(byTribe[def.tribe]??0,def.cost);
  }
  log(s,id,def.kind==='secret'?'비밀 설치':`${def.name} 사용${choice?` (${choice.label})`:''}`);
  if(def.kind==='spell'&&card.startDeckOwner===id&&def.collectible!==false){
    if(def.cost<=2&&!p.cheapOriginalSpells?.includes(def.id))(p.cheapOriginalSpells??=[]).push(def.id);
    const removal=(effects??[]).some(e=>e.kind==='damageSplit'||'target' in e&&e.target==='chosen'&&['damage','damageFromArmor','damageFromHeroAttack','damageSplash','destroy','silence','transform','bounce'].includes(e.kind));
    if(def.cost<=3&&removal&&rule?.endsWith('Minion')&&!rule.startsWith('friendly')&&!p.originalRemovalSpells?.includes(def.id))(p.originalRemovalSpells??=[]).push(def.id);
  }
  if(def.kind==='spell')p.lastPlayedSpellId=def.id;
  if(def.kind==='spell'||def.kind==='secret'){
    p.spellsPlayedThisTurn=(p.spellsPlayedThisTurn??0)+1;
    (p.printedSpellsThisTurn??=[]).push(def.cost);
    const played=p.playedCosts??={};played.spell=Math.max(played.spell??0,def.cost);
  }
  if(isPart(def)){
    p.partsPlayedThisTurn=(p.partsPlayedThisTurn??0)+1;
    if(!p.partIdsThisTurn?.includes(def.id))(p.partIdsThisTurn??=[]).push(def.id);
    if(!p.partIdsUsed?.includes(def.id))(p.partIdsUsed??=[]).push(def.id);
    const w=p.weapon,d=w?.cardId?s.catalog[w.cardId]:undefined;
    if(w&&d?.kind==='weapon'&&d.onPartPlayed){w.attack+=d.onPartPlayed;w.temporaryAttack=(w.temporaryAttack??0)+d.onPartPlayed;}
  }
  if(def.kind==='minion'&&p.customPower?.prairieStage===15)p.prairieFirstMinionCost??=cost;
  const delayReduction=s.pirateDelayReduction?.[id]??0;
  if(s.pirateDelayReduction)s.pirateDelayReduction[id]=0;
  if(comboActive&&effects?.some(e=>e.condition?.kind==='combo'||e.kind==='damage'&&e.bonusIfCombo)){
    const extras=effects.flatMap((e):Effect[]=>e.condition?.kind==='combo'?[e]:
      e.kind==='damage'&&e.bonusIfCombo?[{kind:'damage',target:e.target,amount:e.bonusIfCombo}]:[]);
    for(const m of abilitySources(s,id,'doubleCombo'))if(once(s,m))effects=[...effects,...extras];
  }
  const overloadCard=effects?.reduce((n,e)=>n+(e.kind==='overload'?e.amount:0),0)??0;
  if(def.kind!=='minion'){const ops=resolution(s);ops.event({kind:'cardPlayed',owner:id,cardId:def.id});if(overloadCard)ops.event({kind:'overloadCardPlayed',owner:id,overload:overloadCard});ops.settle();if(s.phase==='finished')return;}
  if(def.kind==='spell'||def.kind==='coin'||def.kind==='secret'){const ops=resolution(s);ops.event({kind:'spellPlayed',owner:id,target:chosen,cardId:def.id,noDelayedReturn:card.noDelayedReturn,partCopy:isPart(def)?{used:false,forbidden:!!card.noPartRecursion}:undefined});if(def.kind==='secret')ops.event({kind:'secretPlayed',owner:id});ops.settle();if(s.phase==='finished')return;}
  switch(def.kind){
    case 'minion':{
      if(isDelayedPirateMinion(def)){reservePirateCard(s,id,card,undefined,delayReduction,position as number|undefined);if(s.phase==='playing')triggerSecrets(s,other(id),'enemyPlayMinion',undefined,undefined,undefined,undefined,undefined,undefined,true);break;}
      let slot=position as number|undefined;
      if(def.requiresFriendlySacrifice&&chosen?.kind==='minion'){
        const sacrificed=boardSlotForIndex(s,id,p.board.indexOf(chosen.minion));
        destroyTimed(s,chosen.minion,id);
        resolution(s).settle();
        if(s.phase!=='playing')break;
        if(slot!==undefined)slot=Math.min(boardSize(s,id),slot>sacrificed?slot-1:slot);
        requireRule(boardSize(s,id)<RULES.maxBoard,'희생 후 하수인을 배치할 자리가 없습니다.');
      }
      const m=summon(s,id,def.id,card,undefined,slot)!;
      if(def.id===pirateTrialId('cargo_hound')&&!def.pirateLoot){const candidates=largeHandCards(s.catalog,p.hand);if(candidates.length)s.pendingChoice={owner:id,cards:candidates,handDiscount:1};}
      if(def.tribe==='elemental')p.lastElementalPlayTurn=s.turn;
      if(observingCombat(s))observedSummon(s,id,m);
      const source:Character={kind:'minion',player:id,minion:m};const cardOps=resolution(s);cardOps.event({kind:'cardPlayed',owner:id,target:source});if(overloadCard)cardOps.event({kind:'overloadCardPlayed',owner:id,target:source,overload:overloadCard});cardOps.settle();
      resolution(s).settle();
      if(effects&&s.phase==='playing'){
        if(choice&&observingCombat(s))emitCombat(s,{kind:'choose',owner:id});
      }
      if(effects)runEffects(s,effects,{owner:id,chosen,chosenTargets,source,comboActive});
      if(p.board.includes(m)&&s.phase==='playing'){const ops=resolution(s);ops.event({kind:'summon',owner:id,target:source});ops.settle();}
      if(s.phase==='playing')triggerSecrets(s,other(id),'enemyPlayMinion',source,undefined,undefined,undefined,undefined,undefined,!p.board.includes(m));
      break;
    }
    case 'spell':case 'coin':{
      const spellEvent={target:chosen};const canceled=triggerSecrets(s,other(id),'enemyCastSpell',chosen,undefined,undefined,undefined,undefined,spellEvent);
      if(!canceled&&s.phase==='playing'){
        const spellDamage=p.board.reduce((sum,m)=>{const c=s.catalog[m.cardId];return sum+(!m.silenced&&c?.kind==='minion'?(c.spellDamage??0)+(m.bonusSpellDamage??0):0);},0);
        if(choice&&observingCombat(s))emitCombat(s,{kind:'choose',owner:id});
        const spellHits=new Set<PlayerId>();
        if(pirateTrialSchedule(def.id,def))reservePirateCard(s,id,card,spellEvent.target,delayReduction);
        if(def.id===pirateTrialId('grappling_hooks')&&secondChosen)runEffects(s,[{kind:'freeze',target:'chosen'}],{owner:id,chosen:secondChosen});
        if(def.id!==pirateTrialId('deck_cannon'))runEffects(s,effects??[],{owner:id,spellHits,lifesteal:def.keywords?.includes('lifesteal'),noDelayedReturn:card.noDelayedReturn,combatSource:def.kind==='spell'?'spell':'card',chosen:spellEvent.target,secondChosen,spellDamage,spellPowerMultiplier:spellPowerMultiplier(s,id),comboActive});
        if(s.phase==='playing'&&def.kind==='spell'&&spellEvent.target?.kind==='minion'&&spellEvent.target.player===id&&
          effects?.some(e=>'target' in e&&e.target==='chosen'&&['buff','giveKeyword','temporaryAttack','multiplyHealth','doubleAttack','temporaryCharge','immuneThisTurn','grantDeathrattleSummon'].includes(e.kind)||e.kind==='original'&&e.op==='faithBond')){
          const original=spellEvent.target.minion;
          for(const m of abilitySources(s,id,'echoBuff')){
            if(!once(s,m))continue;
            const target=randomCard(s,availableTargets(s,id,rule!,true).filter(c=>c.kind==='minion'&&c.player===id&&c.minion!==original));
            if(target)runEffects(s,effects??[],{owner:id,combatSource:'spell',chosen:target,spellDamage,comboActive});
          }
        }
        if(s.phase==='playing'&&def.kind==='spell'&&spellHits.has(other(id)))triggerSecrets(s,other(id),'friendlySpellDamage');
        if(def.kind==='spell'&&s.catalog.requiem_soul&&s.pendingChoice)s.pendingChoice.resolvedSpellId=def.id;
        else if(!s.pendingChoice)completeSpell(s,id,def,chosen);
      }break;
    }
    case 'weapon':{p.weapon={attack:def.attack,durability:def.durability,cardId:def.id};const ops=resolution(s);ops.weaponEquipped(id);ops.settle();p.heroAttacksRemaining=Math.max(0,heroAttackLimit(s,id)-(p.heroAttacksMadeThisTurn??0));resolution(s).settle();if(effects)runEffects(s,effects,{owner:id,chosen,comboActive,combatSource:'card',lifesteal:def.keywords?.includes('lifesteal')});break;}
    case 'secret':{
      if(!triggerSecrets(s,other(id),'enemyCastSpell')&&s.phase==='playing'){
        p.secrets.push(card);const ops=resolution(s);ops.event({kind:'spell',owner:id,cardId:def.id});ops.settle();
      }break;
    }
  }
  if(s.catalog['draft_rogue_밤길의 약탈자'])(p.originalPlays??=[]).push(def.id);
  if(rooted&&def.cost>=7&&s.phase==='playing')runEffects(s,[{kind:'draw',amount:1}],{owner:id});
}
function attackTarget(s:GameState,id:PlayerId,target:unknown):Character {
  requireRule(record(target), '잘못된 공격 대상');
  const d=lookupTarget(s,id,target);
  requireRule(d.player===other(id),'상대 전장의 하수인 또는 영웅만 공격 가능합니다.');
  requireRule(d.kind==='hero'?!s.players[d.player].heroImmuneThisTurn:!d.minion.immuneThisTurn&&!hasKeyword(d.minion,'stealth'),'은신 또는 면역인 대상은 공격할 수 없습니다.');
  const taunts=s.players[other(id)].board.filter(m=>hasKeyword(m,'taunt')&&!hasKeyword(m,'stealth')&&!m.immuneThisTurn);
  requireRule(!taunts.length||(d.kind==='minion'&&taunts.includes(d.minion)),'도발 하수인을 먼저 공격해야 합니다.');
  return d;
}
function awardPirateLoot(s:GameState,source:Character,ops:Resolver):void {
  const owner=source.player;
  const id=source.kind==='minion'
    ? source.minion.silenced?undefined:source.minion.cardId
    : s.players[owner].weapon?.cardId;
  const revised=s.catalog[pirateTrialId('grappling_hooks')]?.kind==='secret';
  const card=id?s.catalog[id]:undefined;
  const activeMinion=source.kind==='minion'&&!source.minion.silenced?source.minion:undefined;
  const effects=revised&&card?.kind==='minion'?card.pirateLoot:id?pirateLootEffect(id):undefined;
  if(revised&&activeMinion?.pirateCoins)for(let i=0;i<activeMinion.pirateCoins;i++)ops.addCard(owner,'__coin');
  if(revised){
    if(effects?.length&&(!activeMinion||activeMinion.health>0||id===pirateTrialId('cargo_hound')))
      resolveEffects(s,effects,{owner,source,combatSource:'card'},{...ops,settle:()=>{}});
    return;
  }
  if(!effects)return;
  if(id===pirateTrialId('ironclad_assault'))(s.pirateDelayReduction??=[0,0])[owner]++;
  for(const held of s.players[owner].hand){
    if(held.cardId===pirateTrialId('loot_giant')||held.cardId===pirateTrialId('ironclad_assault')){
      held.costDiscount=Math.min(s.catalog[held.cardId].cost,(held.costDiscount??0)+1);
    }
  }
  if(effects.length)resolveEffects(s,effects,{owner,source,combatSource:'card'},{...ops,settle:()=>{}});
}
function combat(s:GameState,attacker:Character,defender:Character,attackValue:number,source:CombatSource,onContact:()=>void):boolean {
  onContact();
  emitVisual(s,{kind:'combat',target:visualTarget(defender),side:defender.player});
  const heroTotal=defender.kind==='hero'?s.players[defender.player].health+s.players[defender.player].armor:undefined;
  const retaliation=defender.kind==='minion'?defender.minion.attack:0;
  const name=(c:Character)=>c.kind==='hero'?'영웅':s.catalog[c.minion.cardId]?.name??'하수인';
  log(s,attacker.player,`${name(attacker)} → ${name(defender)} 공격 (${attackValue})`);
  const tracked=observingCombat(s),cause=tracked?{owner:attacker.player,source}:undefined;
  if(cause&&attackValue>0){
    const card=attacker.kind==='minion'?s.catalog[attacker.minion.cardId]:undefined;
    emitCombat(s,{kind:'attack',...cause,target:defender.kind,tribe:card?.kind==='minion'?card.tribe:undefined});
  }
  const ops=resolution(s),dealt=ops.damage(defender,attackValue,cause,true);let returned=0;
  if(retaliation>0){if(defender.kind==='minion'){defender.minion.keywords=defender.minion.keywords?.filter(k=>k!=='stealth');delete defender.minion.stealthUntilStartOf;}returned=ops.damage(attacker,retaliation,undefined,true);}
  emitVisualBoundary(s,{kind:'combatResolved'});
  const weaponId=s.players[attacker.player].weapon?.cardId;
  const attackerLifesteal=attacker.kind==='minion'
    ?!attacker.minion.silenced&&hasKeyword(attacker.minion,'lifesteal')
    :weaponId!==undefined&&s.catalog[weaponId]?.keywords?.includes('lifesteal');
  if(dealt&&attackerLifesteal)ops.heal(hero(attacker.player),dealt,attacker.player);
  if(returned&&defender.kind==='minion'&&!defender.minion.silenced&&hasKeyword(defender.minion,'lifesteal'))
    ops.heal(hero(defender.player),returned,defender.player);
  if(attacker.kind==='minion'&&defender.kind==='minion'&&defender.minion.health>0&&!attacker.minion.silenced){
    const card=s.catalog[attacker.minion.cardId];
    if(card.kind==='minion'&&card.freezeAttackedMinion)freeze(s,defender,attacker.player);
  }
  minionDamageResult(s,attacker,defender,dealt>0,cause);minionDamageResult(s,defender,attacker,returned>0);
  if(attacker.kind==='hero'&&weaponId&&defender.kind==='minion'&&dealt>0){
    const w=s.catalog[weaponId];
    if(w?.kind==='weapon'&&w.poisonousWeapon)defender.minion.health=0;
  }
  const killed=dealt>0&&defender.kind==='minion'&&defender.player!==attacker.player&&defender.minion.health<=0;
  if(killed&&defender.kind==='minion')markPirateTrialDeath(s,defender.minion,attacker.player);
  if(returned&&attacker.kind==='minion'&&attacker.minion.health<=0)markPirateTrialDeath(s,attacker.minion,defender.player);
  if(attacker.kind==='minion'&&attacker.minion.health<=0){attacker.minion.diedWhileAttacking=true;attacker.minion.diedInCombat=true;}
  if(defender.kind==='minion'&&defender.minion.health<=0)defender.minion.diedInCombat=true;
  if(killed)afterBeastKill(s,attacker,ops);
  if(killed)awardPirateLoot(s,attacker,ops);
  if(returned&&attacker.kind==='minion'&&attacker.minion.health<=0)awardPirateLoot(s,defender,ops);
  ops.settle();
  if(defender.kind==='hero'&&attacker.kind==='minion'&&s.phase==='playing'){
    for(const shield of s.players[defender.player].board)if(shield.cardId===pirateTrialId('deck_shield')&&!shield.silenced&&s.catalog[pirateTrialId('grappling_hooks')]?.kind!=='secret'){shield.health++;shield.maxHealth++;}
  }
  if(defender.kind==='hero'&&heroTotal!==undefined&&heroTotal>s.players[defender.player].health+s.players[defender.player].armor&&s.phase==='playing'&&defender.player!==s.activePlayer)triggerSecrets(s,defender.player,'friendlyHeroCombatDamage',defender,attacker);
  if(defender.kind==='hero'&&attacker.kind==='minion'&&s.phase==='playing'&&defender.player!==s.activePlayer)triggerSecrets(s,defender.player,'enemyMinionAttackedHero',defender,attacker);
  return killed;
}
function attack(s:GameState,id:PlayerId,attackerId:unknown,target:unknown):void {
  const a=s.players[id].board.find(m=>m.instanceId===attackerId);
  requireRule(a&&a.attacksRemaining>0&&a.attack>0&&(a.silenced||!(s.catalog[a.cardId].kind==='minion'&&(s.catalog[a.cardId] as import('./types.ts').MinionCard).noAttack)), '공격할 수 없는 하수인입니다.');
  requireRule(a.attackBlockedThrough===undefined||a.attackBlockedThrough<s.turn,'일시적으로 공격할 수 없는 하수인입니다.');
  requireRule(a.frozenThroughTurn===undefined,'빙결된 하수인은 공격할 수 없습니다.');
  requireRule(a.boundThroughTurn===undefined,'포박된 하수인은 공격할 수 없습니다.');
  let d=attackTarget(s,id,target);
  requireRule(d.kind!=='hero'||canAttackHeroOnEntry(a,s.turn),'속공 또는 임시 질풍 제한으로 지금은 적 하수인만 공격할 수 있습니다.');
  const source:Character={kind:'minion',player:id,minion:a};
  a.attacksRemaining--;a.attacksMadeThisTurn=(a.attacksMadeThisTurn??0)+1;a.keywords=a.keywords?.filter(k=>k!=='stealth');
  delete a.stealthUntilStartOf;
  if(s.firstMinionAttackers?.turn!==s.turn)s.firstMinionAttackers={turn:s.turn,idsByPlayer:[[],[]]};
  const previous=s.firstMinionAttackers.idsByPlayer[id];
  let immune=false;
  for(const ally of s.players[id].board){
    const guard=s.catalog[ally.cardId];
    if(ally===a||ally.health<=0||ally.silenced||ally.protectedAttackTurn===s.turn||previous.some(instanceId=>instanceId!==ally.instanceId)||guard.kind!=='minion'||!guard.protectFirstOtherAttacker)continue;
    ally.protectedAttackTurn=s.turn;
    immune=true;
  }
  if(previous.length<2&&!previous.includes(a.instanceId))previous.push(a.instanceId);
  const attacker=s.catalog[a.cardId];
  const reduction=attacker.kind==='minion'&&!a.silenced?attacker.attackingDamageReduction??0:0;
  if(immune||reduction)attackProtection.set(a,{immune,reduction});
  let contacted=false;
  try{
  const attackEvent={target:d};if(triggerSecrets(s,other(id),'enemyAttackAny',d,source,attackEvent))return;d=attackEvent.target;
  if(s.phase==='playing'&&a.health>0&&s.players[id].board.includes(a)&&(d.kind==='hero'||s.players[d.player].board.includes(d.minion))){for(const owner of a.drawOnAttackOwners??[])if(s.phase==='playing')draw(s,owner);if(s.phase==='playing'){
    const def=s.catalog[a.cardId],ability=def.kind==='minion'&&!a.silenced?def.combatBonus:undefined;
    const bonus=ability&&d.kind==='minion'&&d.player!==id&&(!ability.higherAttack||d.minion.attack>a.attack)&&(!ability.taunt||hasKeyword(d.minion,'taunt'))&&s.catalog[d.minion.cardId].cost>=(ability.minCost??0)?ability:undefined;
    let attackValue=a.attack+(bonus?.amount??0)+(a.temporaryWindfury?.turn===s.turn?a.temporaryWindfury.combatAttack:0);
    for(const ally of s.players[id].board){
      const card=s.catalog[ally.cardId];
      if(ally===a||ally.health<=0||ally.silenced||ally.combatBonusUsedTurn===s.turn||card.kind!=='minion')continue;
      const bonus=(d.kind==='minion'&&d.player!==id&&card.allyDeathrattleCombatBonus&&hasDeathrattle(s,a)?card.allyDeathrattleCombatBonus:0)
        +(card.allyBeastCombatBonus&&def.kind==='minion'&&def.tribe==='beast'?card.allyBeastCombatBonus:0);
      if(bonus){ally.combatBonusUsedTurn=s.turn;attackValue+=bonus;}
    }
    if(d.kind==='minion'&&def.kind==='minion'&&!a.silenced&&!hasKeyword(a,'stealth')&&!a.usedUnstealthedMinionAttackBonus&&def.firstUnstealthedMinionAttackDamage){
      attackValue+=def.firstUnstealthedMinionAttackDamage;
      a.usedUnstealthedMinionAttackBonus=true;
    }
    const prey=d.kind==='minion'&&d.minion.preyMark?.owner===id&&d.minion.preyMark.turn===s.turn&&def.kind==='minion'&&(def.tribe==='beast'||def.tribe==='mech');
    const killed=combat(s,source,d,prey?attackValue*2:attackValue,'minion',()=>{contacted=true;});
    if(prey&&killed&&s.phase==='playing'){const ops=resolution(s);ops.draw(id);ops.settle();if(s.phase==='playing'){ops.draw(id);ops.settle();}}
    if(killed&&a.armorOnKill?.turn===s.turn&&s.phase==='playing'){const ops=resolution(s);ops.armor(id,a.armorOnKill.amount);ops.settle();}
    if(a.attacksMadeThisTurn===1&&s.phase==='playing')for(const owner of a.drawAfterFirstAttackOwners??[])if(owner===id&&s.phase==='playing')draw(s,owner);
    if(killed&&bonus?.onKillBuff&&s.players[id].board.includes(a)&&!a.silenced&&s.phase==='playing'){
      a.attack+=bonus.onKillBuff.attack;a.health+=bonus.onKillBuff.health;a.maxHealth+=bonus.onKillBuff.health;
    }
    if(s.phase==='playing'){const ops=resolution(s);if(killed)ops.event({kind:'minionKilled',owner:id,target:source,attackTarget:d});ops.event({kind:'minionAttacked',owner:id,target:source,attackTarget:d});ops.settle();}
  }}
  }finally{attackProtection.delete(a);if(!contacted)emitVisualBoundary(s,{kind:'attackCanceled'});}
}
function heroAttackLimit(s:GameState,id:PlayerId):number {const w=s.players[id].weapon,def=w?.cardId?s.catalog[w.cardId]:undefined;return def?.kind==='weapon'&&def.windfury?2:1;}
function weaponEffects(s:GameState,owner:PlayerId,cardId:string,effects:Effect[],resolver?:Resolver){
  withVisualCause(s,{kind:'weapon',side:owner,cardId},()=>{
    const context={owner,lifesteal:s.catalog[cardId]?.keywords?.includes('lifesteal')};
    if(resolver)resolveEffects(s,effects,context,resolver);
    else runEffects(s,effects,context);
  });
}
function heroAttack(s:GameState,id:PlayerId,target:unknown):void {
  const p=s.players[id];
  requireRule(p.heroAttacksRemaining>0&&(p.heroAttacksMadeThisTurn??0)<heroAttackLimit(s,id)&&p.heroAttack+(p.weapon?.attack??0)>0,'영웅이 공격할 수 없습니다.');
  requireRule(p.heroFrozenThroughTurn===undefined,'빙결된 영웅은 공격할 수 없습니다.');
  requireRule(p.heroBoundThroughTurn===undefined,'포박된 영웅은 공격할 수 없습니다.');
  let d=attackTarget(s,id,target);const source=hero(id);p.heroAttacksRemaining--;p.heroAttacksMadeThisTurn=(p.heroAttacksMadeThisTurn??0)+1;
  const attackWeapon=p.weapon?.cardId?s.catalog[p.weapon.cardId]:undefined;
  const hadImmunity=p.heroImmuneThisTurn;let immune=false,contacted=false;
  try {
  const attackEvent={target:d};if(triggerSecrets(s,other(id),'enemyAttackAny',d,source,attackEvent))return;d=attackEvent.target;
  if(s.phase==='finished')return;
  const ability=p.weapon?.cardId?s.catalog[p.weapon.cardId]:undefined;
  if(ability?.kind==='weapon'&&ability.beforeAttack)weaponEffects(s,id,ability.id,ability.beforeAttack);
  if(s.phase!=='playing'||(d.kind==='minion'&&!s.players[d.player].board.includes(d.minion)))return;
  const weapon=p.weapon;
  // June 2014: Longbow prevented combat retaliation, not the earlier
  // attack-triggered secret damage (that interaction changed in 2016).
  immune=ability?.kind==='weapon'&&(ability.immuneWhileAttacking===true||d.kind==='minion'&&ability.immuneAgainstMinions===true);if(immune)p.heroImmuneThisTurn=true;
  if(d.kind==='minion')p.heroAttackedMinionThisTurn=true;
  const weaponAttack=weapon?.attack;
  const killed=combat(s,source,d,p.heroAttack+(weaponAttack??0),weapon?'weapon':'card',()=>{contacted=true;});
  if(immune&&!hadImmunity)delete p.heroImmuneThisTurn;
  if(weapon&&p.weapon===weapon){
    if(killed&&ability?.kind==='weapon'&&ability.durabilityGainOnKill&&weapon.lastKillBonusTurn!==s.turn){weapon.lastKillBonusTurn=s.turn;weapon.durability+=ability.durabilityGainOnKill;}
    if(ability?.kind==='weapon'&&ability.attackLossVsMinion&&d.kind==='minion'){weapon.attack--;if(weapon.attack<=0)p.weapon=null;}
    else if(ability?.kind==='weapon'&&ability.attackLossOnMinionKill&&killed&&weapon.attack-(weapon.auraAttack??0)>1)weapon.attack--;
    else{weapon.durability--;p.weaponDurabilityUsed=(p.weaponDurabilityUsed??0)+1;if(weapon.durability<=0)p.weapon=null;}
    refreshAuras(s);
  }
  if(s.phase==='playing'&&attackWeapon?.kind==='weapon'&&attackWeapon.afterAttack)weaponEffects(s,id,attackWeapon.id,attackWeapon.afterAttack);
  if(d.kind==='minion'&&ability?.kind==='weapon'){
    if(ability.survivorBeastBuff&&!killed&&d.minion.health>0&&s.players[d.player].board.includes(d.minion)){
      const beast=randomCard(s,p.board.filter(m=>{const c=s.catalog[m.cardId];return c.kind==='minion'&&c.tribe==='beast';}));
      if(beast)beast.attack+=ability.survivorBeastBuff;
    }
    if(ability.afterMinionAttack)weaponEffects(s,id,ability.id,ability.afterMinionAttack);
    if(killed&&ability.afterMinionKill&&(!ability.afterMinionKillOnce||weapon&&!weapon.minionKillUsed)){
      if(weapon&&ability.afterMinionKillOnce)weapon.minionKillUsed=true;
      weaponEffects(s,id,ability.id,ability.afterMinionKill);
    }
  }
  if(s.phase==='playing'){
    const ops=resolution(s);
    ops.event({kind:'heroAttacked',owner:id,target:d,amount:weaponAttack??2});
    if(killed&&d.kind==='minion')ops.event({kind:'heroKilledMinion',owner:id,target:d});
    ops.settle();
  }
  }finally{if(immune&&!hadImmunity)delete p.heroImmuneThisTurn;p.heroAttacksRemaining=Math.max(0,heroAttackLimit(s,id)-(p.heroAttacksMadeThisTurn??0));if(!contacted)emitVisualBoundary(s,{kind:'attackCanceled'});}
}
function heroPower(s:GameState,id:PlayerId,target:unknown):void {
  const p=s.players[id],power=getHeroPower(p);
  const reason=heroPowerReason({...p,boardReservations:boardReservations(s,id)});requireRule(!reason,reason??'영웅 능력을 사용할 수 없습니다.');
  const chosen=chooseTarget(s,id,power.targetRule,target,false,true);
  let second:Character|undefined;
  switch(power.prairieStage){
    case 3: requireRule(p.minionDeaths?.turn===s.turn&&boardSize(s,id)<RULES.maxBoard,'아군 사망과 빈 전장 칸이 필요합니다.');break;
    case 4: requireRule(!p.weapon,'무기 칸이 비어 있어야 합니다.');break;
    case 8: requireRule(boardSize(s,id)<RULES.maxBoard&&!p.board.some(m=>m.cardId==='prairie_s08_boss_device'),'시운전 장치가 없는 빈 전장 칸이 필요합니다.');break;
    case 9: requireRule(p.hand.length<7,'손패가 7장 미만이어야 합니다.');break;
    case 11: requireRule((p.spellsPlayedThisTurn??0)>0&&boardSize(s,id)<RULES.maxBoard,'이번 턴 주문 사용과 빈 전장 칸이 필요합니다.');break;
    case 12:{
      const m=p.board.find(m=>chosen?.kind==='minion'&&m!==chosen.minion);
      requireRule(m,'서로 다른 아군 하수인 둘이 필요합니다.');
      second={kind:'minion',player:id,minion:m};
      break;
    }
    case 13: requireRule(!p.prairieMark,'이미 낙석 표식이 있습니다.');break;
    case 14: requireRule(s.players.some(player=>player.board.some(m=>m.health<m.maxHealth)),'피해를 입은 하수인이 필요합니다.');break;
    case 15: requireRule((p.prairieFirstMinionCost??0)>=5,'이번 턴 첫 하수인에 마나를 5 이상 지불해야 합니다.');break;
  }
  p.heroPowerUsed=true;p.mana-=power.cost;
  emitVisualBoundary(s,{kind:'powerUsed',side:id});
  if((power.prairieStage===1||power.prairieStage===7)&&chosen?.kind==='minion'&&!hasKeyword(chosen.minion,'taunt'))
    chosen.minion.tauntUntilStartOf=id;
  if(power.prairieStage===13&&chosen?.kind==='minion'){
    p.prairieMark={id:chosen.minion.instanceId,entry:chosen.minion.enteredOrder};
    log(s,id,'낙석 표식: '+s.catalog[chosen.minion.cardId].name);
  }
  log(s,id,`영웅 능력: ${power.name}`);
  if(observingCombat(s))emitCombat(s,{kind:'power',owner:id});
  if(power.prairieStage!==13){
    runEffects(s,power.effects,{owner:id,combatSource:'power',chosen,spellPowerMultiplier:spellPowerMultiplier(s,id)});
    if(second)runEffects(s,power.effects,{owner:id,combatSource:'power',chosen:second});
  }
}
/** Pure transaction: all invalid actions throw without altering the input state. */
export function applyAction(state: GameState, actor: PlayerId, action: unknown, runtime?:RuntimeOptions): GameState {
  requireRule(validPlayer(actor), '잘못된 플레이어');
  requireRule(state.phase !== 'finished', '이미 종료된 게임입니다.');
  requireRule(record(action), '잘못된 행동');
  const {catalog,...dynamic}=state;
  const s:GameState={...structuredClone(dynamic),catalog:snapshotBattleCatalog(catalog)};
  setRuntime(s,runtime);
  if (action.type === 'concede') {log(s,actor,'항복');finish(s, other(actor), 'concede');}
  else if (s.phase === 'mulligan') {
    requireRule(action.type === 'mulligan', '멀리건을 먼저 완료해야 합니다.');
    mulligan(s, actor, action.replace);
  } else {
    requireRule(actor === s.activePlayer, '자신의 턴이 아닙니다.');
    requireRule(!s.pendingChoice||action.type==='chooseDeckCard','덱 카드 선택을 먼저 완료해야 합니다.');
    switch (action.type) {
      case 'chooseDeckCard':{
        const choice=s.pendingChoice;requireRule(choice?.owner===actor,'선택할 카드가 없습니다.');
        const card=choice.cards.find(c=>c.instanceId===action.instanceId);requireRule(card,'잘못된 카드 선택');
        delete s.pendingChoice;
        if(choice.scryTop!==undefined){
          const deck=s.players[actor].deck;
          requireRule(deck[0]?.instanceId===choice.scryTop,'확인 중인 덱 맨 위 카드가 바뀌었습니다.');
          if(card===choice.cards[1])deck.push(deck.shift()!);
          log(s,actor,'내 덱 맨 위 카드 확인 완료');break;
        }
        if(choice.peekOnly){log(s,actor,'상대 덱 맨 위 카드 확인 완료');break;}
        const p=s.players[actor];
        if(choice.scoutDiscount){
          const item=p.deck.find(item=>item.instanceId===card.instanceId);
          requireRule(item,'선택한 카드가 덱에 없습니다.');
          const candidates=new Set(choice.cards.map(item=>item.instanceId));
          const top=p.deck.findIndex(item=>candidates.has(item.instanceId));
          p.deck.splice(p.deck.indexOf(item),1);p.deck.splice(top,0,item);
          item.costDiscount=(item.costDiscount??0)+choice.scoutDiscount;
        }else if(choice.copyStats){
          requireRule(p.hand.some(item=>item.instanceId===card.instanceId),'선택한 카드가 손패에 없습니다.');
          const ops=resolution(s),m=ops.summon(actor,card.cardId);
          if(m){m.attack=choice.copyStats;m.health=choice.copyStats;m.maxHealth=choice.copyStats;}
          ops.settle();
        }else if(choice.recoverRemaining){
          if(p.hand.length<RULES.maxHand)p.hand.push({...instance(s,card.cardId),zeroCostCopy:true});
          if(choice.recoverRemaining>1){
            s.pendingChoice={...choice,cards:choice.cards.filter(item=>item!==card),recoverRemaining:choice.recoverRemaining-1};
            break;
          }
        }else if(choice.handDiscount){
          const item=largeHandCards(s.catalog,p.hand).find(c=>c.instanceId===card.instanceId);
          requireRule(item,'선택한 카드가 손패에 없습니다.');
          if(choice.originalDiscount)item.costDiscount=(item.costDiscount??0)+choice.handDiscount;
          else discountHeldCard(s,actor,item,choice.handDiscount);
        }else{
          if(choice.bottomOthers)p.deck.push(...choice.cards.filter(c=>c!==card));
          if(p.hand.length<RULES.maxHand)p.hand.push(card);
        }
        log(s,actor,choice.handDiscount||choice.copyStats?'손패 카드 선택 완료':'카드 선택 완료');
        if(choice.resolvedSpellId)completeSpell(s,actor,s.catalog[choice.resolvedSpellId]);
        else if(!choice.scoutDiscount){const ops=resolution(s);ops.event({kind:'spell',owner:actor});ops.settle();}
        break;
      }
      case 'playCard': playCard(s, actor, action.instanceId,action.target,action.position,action.choice,action.secondTarget,action.targets); break;
      case 'attack': attack(s, actor, action.attackerId, action.target); break;
      case 'heroAttack':heroAttack(s,actor,action.target);break;
      case 'heroPower':heroPower(s,actor,action.target);break;
      case 'endTurn':{
        turnEffects(s,actor,'endTurn');if(s.phase==='playing')resolvePirateReservations(s,actor,'end');const p=s.players[actor];p.heroAttack=0;delete p.protectMinionsThisTurn;delete p.nextSecretFree;delete p.nextSpellDiscount;delete p.freeSpellsThisTurn;
        for(const player of s.players){delete player.heroImmuneThisTurn;for(const m of player.board)delete m.immuneThisTurn;}
        if(s.phase==='playing')for(const player of s.players)for(const m of player.board)if(m.destroyAtEndOf?.includes(actor))destroyTimed(s,m,actor);
        resolution(s).settle();
        for(const player of s.players)for(const m of player.board){
          delete m.temporaryCharge;delete m.temporaryRush;
          if(m.temporaryWindfury?.turn===s.turn){if(m.temporaryWindfury.grant)m.keywords=m.keywords?.filter(k=>k!=='windfury');delete m.temporaryWindfury;}
          if(m.armorOnKill?.turn===s.turn)delete m.armorOnKill;
          if(m.temporaryHealth){m.maxHealth=Math.max(1,m.maxHealth-m.temporaryHealth);m.health=Math.min(m.health,m.maxHealth);delete m.temporaryHealth;}
          if(m.preyMark?.turn===s.turn)delete m.preyMark;
          if(m.attackDebuffs)m.attackDebuffs=m.attackDebuffs.filter(d=>d.expires>s.turn);
        }
        for(const player of s.players)for(const m of player.board){
          m.attack=Math.max(0,m.attack+(m.appliedAttackDebuff??0)-(m.temporaryAttack??0));m.temporaryAttack=0;delete m.appliedAttackDebuff;
        }
        if(p.weapon?.temporaryAttack){p.weapon.attack-=p.weapon.temporaryAttack;delete p.weapon.temporaryAttack;}
        if(p.heroFrozenThroughTurn!==undefined&&p.heroFrozenThroughTurn<=s.turn)delete p.heroFrozenThroughTurn;
        if(p.heroBoundThroughTurn!==undefined&&p.heroBoundThroughTurn<=s.turn)delete p.heroBoundThroughTurn;
        for(const m of p.board){if(m.frozenThroughTurn!==undefined&&m.frozenThroughTurn<=s.turn)delete m.frozenThroughTurn;if(m.boundThroughTurn!==undefined&&m.boundThroughTurn<=s.turn)delete m.boundThroughTurn;if(m.attackBlockedThrough!==undefined&&m.attackBlockedThrough<=s.turn)delete m.attackBlockedThrough;}
        if(s.phase==='playing')returnTemporaryControl(s,actor);
        if(s.phase==='playing')startTurn(s, other(actor));break;
      }
      default: throw new RuleError('지원하지 않는 행동');
    }
  }
  s.revision++;
  return s;
}
function publicPlayer(p: Player): PublicPlayer {
  return { ...(p.heroPowerDisabled?{heroPowerDisabled:true as const}:{}), heroClass: p.heroClass, health: p.health, mana: p.mana, maxMana: p.maxMana, armor:p.armor,heroAttack:p.heroAttack,heroAttacksRemaining:p.heroAttacksRemaining,heroAttacksMadeThisTurn:p.heroAttacksMadeThisTurn,heroPowerUsed:p.heroPowerUsed,heroImmuneThisTurn:p.heroImmuneThisTurn,shadowformLevel:p.shadowformLevel,...(p.customPower?{customPower:structuredClone(p.customPower)}:{}),...(p.generationPool?{generationPool:[...p.generationPool]}:{}),shadowformT1100:p.shadowformT1100,heroForm:p.heroForm,maxHealth:p.maxHealth,freeSpellsThisTurn:p.freeSpellsThisTurn,freeSpellsNextTurn:p.freeSpellsNextTurn,nextSpellDiscount:p.nextSpellDiscount,halfNextSpell:p.halfNextSpell,highestSpellBaseCost:p.highestSpellBaseCost,friendlyDeathsByTribe:p.friendlyDeathsByTribe?{...p.friendlyDeathsByTribe}:undefined,protectMinionsThisTurn:p.protectMinionsThisTurn,nextSecretFree:p.nextSecretFree,heroFrozenThroughTurn:p.heroFrozenThroughTurn,heroBoundThroughTurn:p.heroBoundThroughTurn,pendingOverload:p.pendingOverload,lockedMana:p.lockedMana,cardsPlayedThisTurn:p.cardsPlayedThisTurn,minionsPlayedThisTurn:p.minionsPlayedThisTurn,
    ...(p.lastElementalPlayTurn!==undefined?{lastElementalPlayTurn:p.lastElementalPlayTurn}:{}),
    ...(p.elementalStreak!==undefined?{elementalStreak:p.elementalStreak}:{}),
    ...(p.printedSpellsThisTurn?{printedSpellsThisTurn:[...p.printedSpellsThisTurn]}:{}),
    ...(p.playedCosts?{playedCosts:structuredClone(p.playedCosts)}:{}),
    ...(p.playedMinionTribes?{playedMinionTribes:[...p.playedMinionTribes]}:{}),
    ...(p.reservedCosts?.length?{reservedCosts:structuredClone(p.reservedCosts)}:{}),
    ...(p.heroAttackedMinionThisTurn?{heroAttackedMinionThisTurn:true}:{}),
    ...(p.spellsPlayedThisTurn?{spellsPlayedThisTurn:p.spellsPlayedThisTurn}:{}),
    ...(p.partIdsThisTurn?{partIdsThisTurn:[...p.partIdsThisTurn]}:{}),
    ...(p.partsPlayedThisTurn?{partsPlayedThisTurn:p.partsPlayedThisTurn,partIdsUsed:[...p.partIdsUsed??[]]}:p.partIdsUsed?{partIdsUsed:[...p.partIdsUsed]}:{}),
    ...(p.minionDeaths?{minionDeaths:{...p.minionDeaths}}:{}),
    ...(p.totalOverload?{totalOverload:p.totalOverload}:{}),
    ...(p.heroHealThisTurn?{heroHealThisTurn:p.heroHealThisTurn}:{}),
    ...(p.heroHealing?{heroHealing:p.heroHealing}:{}),
    ...(p.weaponDurabilityUsed?{weaponDurabilityUsed:p.weaponDurabilityUsed}:{}),
    ...(p.collectibleDeaths?{collectibleDeaths:{...p.collectibleDeaths}}:{}),
    ...(p.undeadDiedOwnTurn!==undefined?{undeadDiedOwnTurn:p.undeadDiedOwnTurn}:{}),
    ...(p.undeadDiedOpponentTurn!==undefined?{undeadDiedOpponentTurn:p.undeadDiedOpponentTurn}:{}),weapon:structuredClone(p.weapon),secretCount:p.secrets.length,fatigue: p.fatigue, board: p.board.map(({imprisonedMinion:_prisoner,startDeckOwner:_privateOrigin,lineage:_privateLineage,...m})=>structuredClone(m)), deckCount: p.deck.length, handCount: p.hand.length, handDrawTraces:p.hand.map(({drawTurn,mulliganReplacement})=>({drawTurn,mulliganReplacement})), mulliganDone: p.mulliganDone };
}
function privateBattleProgress(p:Player):Partial<PublicPlayer>{
  const {deployments,cheapOriginalSpells,originalRemovalSpells,selfDamageHealth,minionHealing,healedDeaths,mechDeaths,smallMechDeaths,lifetimeCardUses}=p;
  return structuredClone({deployments,cheapOriginalSpells,originalRemovalSpells,selfDamageHealth,minionHealing,healedDeaths,mechDeaths,smallMechDeaths,lifetimeCardUses});
}
/** The viewer owns these counts. Sorting by ID discards draw order and instance identity. */
export function countDeckCards(deck:readonly CardInstance[]):import('./types.ts').DeckRemaining{
  const counts=new Map<string,number>();
  for(const {cardId} of deck)counts.set(cardId,(counts.get(cardId)??0)+1);
  return [...counts].sort(([a],[b])=>a.localeCompare(b,'en'));
}
/** Whitelist, never serialize the complete GameState to a client. */
export function getPlayerView(s: GameState, viewer: PlayerId): PlayerView {
  requireRule(validPlayer(viewer), '잘못된 플레이어');
  const self = s.players[viewer];
  const markers=(side:PlayerId)=>{
    const reservations=boardReservations(s,side);
    return reservations.length?{boardReservations:reservations}:{};
  };
  return { phase: s.phase, activePlayer: s.activePlayer, firstPlayer: s.firstPlayer, turn: s.turn, winner: s.winner, reason: s.reason, revision: s.revision,history:s.history.map(({turn,player,message})=>({turn,player,message})), ...(s.pendingChoice?{choicePending:true}:{}), self: { ...publicPlayer(self),deckRemaining:countDeckCards(self.deck),...(self.featuredOpeningId?{featuredOpeningId:self.featuredOpeningId}:{}),...markers(viewer), ...(self.startingLargeMinions!==undefined?{startingLargeMinions:self.startingLargeMinions}:{}), ...privateBattleProgress(self),...(self.resolvedSpellIds?{resolvedSpellIds:[...self.resolvedSpellIds]}:{}),...(self.friendlyDeathCards?{friendlyDeathCards:[...self.friendlyDeathCards]}:{}), hand: structuredClone(self.hand),secrets:structuredClone(self.secrets), ...(s.pendingChoice?.owner===viewer?{pendingChoice:structuredClone(s.pendingChoice.cards),...(s.pendingChoice.bottomOthers?{bottomChoiceOthers:true}:{}),...(s.pendingChoice.handDiscount||s.pendingChoice.copyStats?{handChoice:true}:{}),...(s.pendingChoice.scryTop!==undefined?{choiceKind:'scry' as const}:s.pendingChoice.peekOnly?{choiceKind:'peek' as const}:s.pendingChoice.scoutDiscount?{choiceKind:'scout' as const}:s.pendingChoice.copyStats?{choiceKind:'copy' as const}:s.pendingChoice.recoverRemaining?{choiceKind:'recover' as const}:{})}:{}) }, opponent: {...publicPlayer(s.players[other(viewer)]),...markers(other(viewer))} };
}
