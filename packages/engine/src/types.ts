export type PlayerId = 0 | 1;
export type HeroClass = 'warrior' | 'shaman' | 'rogue' | 'pirate' | 'paladin' | 'hunter' | 'druid' | 'warlock' | 'mage' | 'priest';
export type Rarity = 'basic' | 'common' | 'rare' | 'epic' | 'legendary';
export type Tribe = 'beast' | 'demon' | 'dragon' | 'murloc' | 'pirate' | 'totem' | 'mech' | 'undead' | 'elemental' | 'none';
export type Keyword = 'taunt' | 'charge' | 'rush' | 'divineShield' | 'windfury' | 'stealth' | 'poisonous' | 'lifesteal';
export type TargetRule = 'friendlyRecruitMinion'|'friendlyTotemMinion'|'enemyFrozenMinion' | 'anyCharacter' | 'enemyCharacter' | 'friendlyCharacter' | 'anyHero' | 'anyMinion' | 'enemyMinion' | 'friendlyMinion' | 'damagedMinion' | 'enemyDamagedMinion' | 'undamagedMinion' | 'lowAttackEnemyMinion' | 'highAttackEnemyMinion' | 'lowAttackMinion' | 'highAttackMinion' | 'friendlyBeastMinion' | 'demonMinion' | 'attackAtLeast7Minion' | 'enemyAttackAtMost2Minion' | 'murlocMinion' | 'tauntMinion' | 'enemyTauntMinion' | 'enemyUndamagedMinion' | 'friendlyMechMinion' | 'friendlyTauntOrMechMinion' | 'friendlyLargeMechMinion' | 'friendlyDemonOrUndeadMinion' | 'enemyGiantMinion' | 'enemyWeakPointMinion' | 'enemyHighAttackMinion' | 'enemyMurlocMinion' | 'friendlySmallMinion' | 'friendlyLargeMinion' | 'friendlyDamagedMinion' | 'friendlyAdjacentMinion';
export type Selector = 'chosen' | 'self' | 'friendlyHero' | 'enemyHero' | 'friendlyMinions' | 'damagedFriendlyMinions' | 'enemyMinions' | 'damagedEnemyMinions' | 'allMinions' | 'otherMinions' | 'allCharacters' | 'friendlyCharacters' | 'enemyCharacters' | 'otherCharacters' | 'randomEnemy' | 'randomCharacter' | 'randomFriendlyMinion' | 'randomOtherFriendlyMinion' | 'randomDamagedFriendlyCharacter' | 'randomEnemyMinion' | 'eventTarget' | 'eventAttacker' | 'adjacent' | 'chosenAndAdjacent' | 'randomLowAttackEnemyMinion' | 'otherFriendlyMinions' | 'randomMinion' | 'randomOtherMinion' | 'randomDamagedCharacter' | 'damagedOtherFriendlyMinions' | 'lowestDamagedFriendlyCharacter' | 'lowestOtherFriendlyMinion' | 'lowestFriendlyMinion' | 'damagedOtherMinions' | 'highestEnemyMinion' | 'adjacentToChosen' | 'lowestAttackEnemyMinion' | 'strictLowestHealthHero';
export type EffectCondition = { kind: 'friendlyTribe'; tribe: Tribe; minCount?: number } | {kind:'combo'} | {kind:'chosenSurvived'} | {kind:'chosenDied'} | {kind:'chosenFriendlyTribe';tribe:Tribe;negate?:boolean} | {kind:'enemyMinionCount';minCount:number} | {kind:'eventTargetAttackAtMost';amount:number} | {kind:'chosenFrozen';negate?:boolean} | {kind:'resonance';minTurns?:number;negate?:boolean} | {kind:'dragonHand';negate?:boolean} | {kind:'hasSecret'} | {kind:'chance';percent:number}
  | {kind:'all'|'any';conditions:EffectCondition[]} | {kind:'not';condition:EffectCondition}
  | {kind:'friendlyMinionAttackedThisTurn'}
  | {kind:'heroAttacked';minionOnly?:boolean} | {kind:'hasWeapon'|'enemyWeapon'}
  | {kind:'lockedMana'|'spellsPlayed'|'friendlyDeaths';minCount:number}
  | {kind:'undeadDeath';when:'ownTurn'|'previousOpponentTurn'}
  | {kind:'chosenSide';side:'friendly'|'enemy'} | {kind:'chosenTribe';tribe:Tribe}
  | {kind:'sourceCombatDeath'|'noChosen'|'successfulBounce'|'sourceDidNotAttack'} | {kind:'eventCost'|'previousCards';min:number} | {kind:'eventFriendly'|'eventTargetAlive'}
  | {kind:'eventHadDeathrattle'} | {kind:'eventTribe';tribe:Tribe}
  | {kind:'chosenMinion'|'chosenDamaged'} | {kind:'chosenAttack'|'chosenMaxHealth'|'chosenCost'|'chosenHealth'|'sourceAttack'|'eventAmount'|'lastHeal'|'startingLargeCount'|'enemyDeckCount'|'lastSearch'|'partMastery'|'enemyDeaths'|'selfDamageHealth'|'handSize'|'heroHealThisTurn';min:number}
  | {kind:'chosenKeyword';keyword:Keyword}
  | {kind:'tribeDiversity';tribes:Tribe[];minEach:number;minTribes:number}
  | {kind:'deckCount';minCost?:number;tribe?:Tribe;minCount:number}
  | {kind:'boardCount';target:Selector;tribe?:Tribe;keyword?:Keyword;minCount:number;minCost?:number;excludeTribe?:Tribe};
type TargetedEffect = { target: Selector; tribe?: Tribe; excludeTribe?:Tribe; keywordFilter?:Keyword; excludeKeyword?:Keyword; minCost?:number; maxAttack?:number; minHealth?:number; condition?: EffectCondition };
export const originalOps=["drawAfterHeroAttack", "armorDiscount", "kingShockwave", "lockedBolts", "overloadInsight", "lockedGrowth", "discountSpell", "copyPreviousPlay", "returnAndSummon", "callRecruits", "shieldRecruit", "trainRecruit", "promoteRecruits", "packHunt", "rootDraw", "chooseDiscount", "elderTrees", "sacrificeGain", "doubleSacrifice", "demonOath", "echoElemental", "spellElemental", "faithBond", "shadowCopy", "exchangeHealth", "sanctuary"] as const;
export const originalAbilities=["doubleCombo", "echoBuff", "beastStudy", "greaterBeast", "crystalGrowth", "painGrowth", "sacrificeDemon", "sacrificeDiscount", "fullHealAttack"] as const;
export type OriginalAbility=typeof originalAbilities[number];
export type Effect =
  | {kind:'original';op:typeof originalOps[number];condition?:EffectCondition}
  | (TargetedEffect & { kind: 'damage'; amount: number; amountMax?:number; damagedBonus?:number; shieldCountBonus?:boolean; summonOnKill?:string; excludeCardId?:string; bonusIfTribe?:{tribe:Tribe;amount:number}; bonusIfHeroHealthAtMost?:{health:number;amount:number}; bonusIfCombo?:number;bonusIf?:{condition:EffectCondition;amount:number};per?:'friendlyDeaths'|'lockedMana'|'partMastery';frozenBonus?:number;resonanceBonusCap?:number;fallbackHeroAmount?:number })
  | (TargetedEffect & { kind: 'heal'; amount: number;bonusIf?:{condition:EffectCondition;amount:number};per?:'partMastery'|'otherFriendlyShields'|'remainingMana';onActual?:{attack?:number;keyword?:Keyword;attackFromHealCap?:number;minCost?:number} })
  | (TargetedEffect & {kind:'healFull'})
  | (TargetedEffect & {kind:'deferredDestroy';timing?:'startTurn'|'endTurn'})
  | {kind:'duelFromDeck'|'reviveFriendly'|'recoverSpellPair'|'halveNextSpell'|'revealSpellMissiles'|'grantPirateCoin';condition?:EffectCondition}
  | {kind:'joust';onWin:Effect[];condition?:EffectCondition}
  | {kind:'scoutDeck';discount:number;tribe?:Tribe;condition?:EffectCondition}
  | {kind:'imprisonChosenMinion'|'moveChosenRight';target:'chosen';condition?:EffectCondition}
  | {kind:'copyLastEnemySpell'|'swapEventMinionAttack'|'releaseImprisonedMinion';condition?:EffectCondition}
  | (TargetedEffect & {kind:'copyMinionKeywords'})
  | {kind:'deployEnemyHandMinion'|'scryTop'|'peekEnemyDeck'|'copySelfToHandAsOne'|'copyDeadMinionAsOne';condition?:EffectCondition}
  | {kind:'copyMinion';zone:'deck'|'hand';stats:number;condition?:EffectCondition}
  | {kind:'sacrificeToDeployFromHand';target:'chosen';tribe:Tribe;maxPrintedCostMultiplier:number;condition?:EffectCondition}
  | {kind:'swapSelectedMinionStats';condition?:EffectCondition}
  | {kind:'bindSelected';condition?:EffectCondition}
  | {kind:'damageDistinct';count:number;amount:number;allowFewer?:boolean;condition?:EffectCondition}
  | {kind:'damageSplit';amount:number;second:'chosen'|'optionalChosen'|'random';condition?:never}
  | {kind:'damageSplash';target:'chosen';amount:number;splash:number;scope:'enemyCharacters'|'enemyMinions'|'chosenAndAdjacent'|'chosenAndRight'|'enemyNeighbors';condition?:EffectCondition}
  | (TargetedEffect & {kind:'multiplyHealth';factor:number})
  | (TargetedEffect & {kind:'damageFromHeroAttack';bonus?:number})
  | (TargetedEffect & {kind:'immuneThisTurn'|'copyChosenMinion'})
  | (TargetedEffect & {kind:'damageFromArmor';cap?:number;consume?:boolean})
  | {kind:'brawl';condition?:EffectCondition}
  | {kind:'shadowform';updated?:boolean;condition?:EffectCondition}
  | {kind:'returnBoard';discountFriendly?:number;condition?:EffectCondition}
  | {kind:'copyBasicMinion';from:'event'|'enemy';maxAttack?:number;placeArmor?:number;minCostForArmor?:number;condition?:EffectCondition}
  | {kind:'drawEventOwner'|'redirectToFriendly';condition?:EffectCondition}
  | {kind:'consumeDivineShields';cap?:number;attack?:number;health?:number;condition?:EffectCondition}
  | {kind:'discountNextSpell';amount:number;condition?:EffectCondition}
  | {kind:'drawDiscounted';amount:number;lockedMana?:boolean;minimum?:number;minPrintedCost?:number;condition?:EffectCondition}
  | {kind:'summonEnemyDeckMinion';fallbackCardId:string;condition?:EffectCondition}
  | {kind:'heroImmuneThisTurn';condition?:EffectCondition}
  | (TargetedEffect & {kind:'grantDeathrattleSummon';cardId?:string;unique?:boolean;inheritAttack?:boolean;limit?:number;preferCollectible?:boolean})
  | (TargetedEffect & {kind:'temporaryStealth'|'markPrey';count?:number})
  | (TargetedEffect & {kind:'temporaryCharge'|'temporaryRush'})
  | (TargetedEffect & {kind:'temporaryStats';attack:number;health:number})
  | (TargetedEffect & {kind:'awardArmorOnKill';amount:number})
  | (TargetedEffect & {kind:'limitedWindfury';combatAttack?:number;minionsOnlyOnSecondAttack?:boolean})
  | (TargetedEffect & {kind:'reduceAttack'|'reduceAttackUntilSourceTurn';amount:number})
  | (TargetedEffect & {kind:'reducePermanentAttack';amount:number;setToOneAt?:number})
  | (TargetedEffect & {kind:'copyPrintedStats'})
  | {kind:'weaponArmor';cap:number;condition?:EffectCondition}
  | {kind:'noEffect';condition?:EffectCondition}
  | (TargetedEffect & {kind:'betrayal'})
  | {kind:'weaponBurst';minionsOnly?:boolean;condition?:EffectCondition}
  | {kind:'addCardNextTurn';cardId:string;oncePerLineage?:boolean;condition?:EffectCondition}
  | {kind:'searchDeck';count:number;highestCost?:boolean;cardKind?:'minion'|'spell'|'weapon'|'secret';tribe?:Tribe;minCost?:number;maxCost?:number;distinct?:boolean;sourceLimit?:number;minCandidatesForExtra?:number;halveCost?:boolean;discount?:number;condition?:EffectCondition}
  | {kind:'drawTribe';tribe:Tribe;count:number;fallbackCardId?:string;condition?:EffectCondition}
  | {kind:'loseCrystal';amount:number;condition?:EffectCondition}
  | {kind:'consumeAdjacent';condition?:EffectCondition}
  | (TargetedEffect & {kind:'sacrificeBlast';cap?:number;bonus?:number})
  | {kind:'modifyLargeHand';mode:'all'|'random'|'choose';discount:number;shield?:boolean;condition?:never}
  | (TargetedEffect & {kind:'attackToHealth'|'doubleAttack'|'removeStealth'})
  | (TargetedEffect & {kind:'swapStats'})
  | (TargetedEffect & {kind:'drawOnAttack';afterFirst?:boolean})
  | (TargetedEffect & {kind:'drawCostDamage';cap?:number})
  | (TargetedEffect & {kind:'grantSpellDamage';amount:number})
  | {kind:'damageWeapon';side:'friendly'|'enemy';amount:number;condition?:EffectCondition}
  | {kind:'armorFromLastDamage';condition?:EffectCondition}
  | {kind:'modifyHandMinions';attack?:number;health?:number;discount?:number;keyword?:Keyword;tribe?:Tribe;matchTauntOrMech?:boolean;excludeTribe?:Tribe;minCost?:number;randomOne?:boolean;lowestCost?:boolean;limit?:number;fallback?:{tribe:Tribe;attack:number};condition?:EffectCondition}
  | ({kind:'reserveCost';side:'friendly'|'enemy';nextTurn?:boolean;throughNextOwnTurn?:boolean;per?:'distinctParts'|'largeInHand';cap?:number;condition?:EffectCondition} & Omit<ReservedCost,'from'|'until'>)
  | {kind:'deployFromZone';zone:'hand'|'deck';count:number;minCost:number;maxCost?:number;tribe?:Tribe;distinct?:boolean;selection?:'highestCost';selfDamageBonus?:number;cannotAttackNextOwnTurn?:boolean;buff?:{attack:number;health:number};condition?:EffectCondition}
  | {kind:'recoverDeployments';mode:'copy'|'summon';count?:number;extraAt?:number;discount?:number;tribe?:Tribe;condition?:EffectCondition}
  | {kind:'freezeExistingDamage';amount:number;condition?:EffectCondition}
  | {kind:'copyDeathToHand';discount:number;condition?:EffectCondition}
  | {kind:'protectLowestFriendly';amount:number;condition?:EffectCondition}
  | {kind:'copyPlayedSpells';pool:'cheapThisTurn'|'targetedRemoval';count:number;condition?:EffectCondition}
  | {kind:'recoverHealed';condition?:EffectCondition}
  | {kind:'healFromSelfDamage';condition?:EffectCondition}
  | {kind:'recoverSmallMechs';condition?:EffectCondition}
  | {kind:'partSpellBonus';condition?:EffectCondition}
  | {kind:'swapHandMinion'; minCost?:number;condition?:EffectCondition}
  | {kind:'copyPartEvent';condition?:EffectCondition}
  | {kind:'reclaimParts'|'discardParts';attack?:number;health?:number;condition?:EffectCondition}
  | (TargetedEffect & {kind:'spendArmorForHealth';cap:number;multiplier:number})
  | {kind:'manaFromChosenCost';divisor:number;cap:number;condition?:EffectCondition}
  | {kind:'gainParts';count:number;distinct?:boolean;per?:'otherStealth'|'otherMechPairs';plus?:number;cap?:number;condition?:EffectCondition}
  | (TargetedEffect & {kind:'buffer';amount:number})
  | {kind:'drawOpponentDiscounted';amount:number;condition?:EffectCondition}
  | {kind:'brawlHighest';condition?:EffectCondition}
  | {kind:'nextSecretFree'|'destroyEnemySecrets';condition?:EffectCondition}
  | {kind:'redirectAttackRandom'|'copyEventMinion'|'reviveEventMinion'|'reflectDamage';condition?:EffectCondition}
  | {kind:'redirectAttackSummon';cardId:string;condition?:EffectCondition}
  | {kind:'missiles';target:'randomEnemy'|'randomEnemyMinion'|'randomOtherCharacter'|'randomCharacter';count:number;amount:number;per?:'lockedMana'|'totalOverload'|'weaponDurabilityUsed';cap?:number;spellPowerFirstHit?:boolean;condition?:EffectCondition}
  | (TargetedEffect & {kind:'buffFromEventAmount';attack:number;health:number})
  | (TargetedEffect & { kind: 'buff'; attack: number; health: number; per?:'otherFriendlyMinions'|'hand'|'enemyHand'|'friendlyWeaponAttack'|'previousCards'|'friendlyMechs'|'otherFriendlyShields'|'partMastery'|'partsPlayedThisTurn'|'damagedOtherFriendlyMinions'|'deadMechPairs';attackPer?:boolean })
  | (TargetedEffect & {kind:'bind';independent?:true})
  | (TargetedEffect & { kind: 'destroy' | 'freeze' | 'silence' })
  | (TargetedEffect & {kind:'bounce';discount?:number;perMech?:boolean;minimum?:number;preserveOnOverflow?:boolean})
  | (TargetedEffect & { kind:'transform'; cardId:string; baseAttack?:number;baseHealth?:number })
  | (TargetedEffect & {kind:'consumeChosen'})
  | (TargetedEffect & { kind:'randomTransform'; cardIds:string[];maxCost?:number })
  | {kind:'setHeroHealth';target:'chosen';amount:number;condition?:EffectCondition}
  | {kind:'replaceHero';form:'jaraxxus';health:number;weaponCardId:string;condition?:EffectCondition}
  | {kind:'enemyFreeSpellsNextTurn'|'destroyEnemyWeaponDraw'|'copySpellToOther';condition?:EffectCondition}
  | (TargetedEffect & { kind:'giveKeyword'; keyword:Keyword })
  | (TargetedEffect & { kind:'control'|'temporaryControl' })
  | (TargetedEffect & { kind:'setStats'; attack?:number; health?:number })
  | (TargetedEffect & { kind:'temporaryAttack'; amount:number;per?:'lockedMana'|'targetAttack'; untilNextOwnTurn?:boolean })
  | {kind:'destroyWeapon'; side:'friendly'|'enemy'; condition?:EffectCondition}
  | {kind:'buffWeapon'; attack:number; durability:number; condition?:EffectCondition; equipIfMissing?:{attack:number;durability:number}}
  | {kind:'protectMinionsThisTurn';condition?:EffectCondition}
  | {kind:'copyEnemyCard'; zone:'hand'|'deck'; count:number; collectibleOnly?:boolean; distinct?:boolean; minionOnly?:boolean; discountLarge?:number; condition?:EffectCondition}
  | {kind:'draw';amount:number;side?:'friendly'|'enemy'|'both';per?:'damagedFriendlyCharacters'|'enemyHandDifference'|'friendlyMinions'|'friendlyDeaths'|'chosenCost'|'lastHealedCharacters'|'tribes';divisor?:number;cap?:number;condition?:EffectCondition}
  | {kind:'armor';amount:number;per?:'otherFriendlyShields'|'damagedOtherFriendlyMinions'|'partMastery'|'totalOverload'|'weaponDurabilityUsed'|'heroHealing';condition?:EffectCondition}
  | { kind: 'gainMana' | 'heroAttack' | 'overload' | 'discard'; amount: number; condition?: EffectCondition }
  | {kind:'gainCrystal';amount:number;overflowCardId?:string;filled?:boolean;drawAtCap?:boolean;side?:'friendly'|'enemy';condition?:EffectCondition}
  | {kind:'chooseTopDeck';count:number;bottomOthers?:boolean;condition?:never}
  | { kind:'addCard'; cardId:string; count:number; side?:'friendly'|'enemy'|'both'; condition?:EffectCondition }
  | { kind:'addRandomCard'; cardIds:string[]; count:number; side?:'friendly'|'enemy'|'both'; condition?:EffectCondition }
  | { kind: 'summon'; attack?:number;health?:number; cardId: string; count: number; countMax?:number; limit?:number; side?:'friendly'|'enemy'; per?:'enemyMinions'|'sourceAttack'|'missingHeroHealth'|'friendlyShields'|'deployedTypes'|'spellsPlayed'; tribe?:Tribe; plus?:number; divisor?:number; keyword?:Keyword; inheritAttack?:boolean; buffAttack?:number; buffHealth?:number; temporaryTaunt?:boolean; temporaryCharge?:boolean; condition?:EffectCondition }
  | { kind: 'summonUniqueRandom'; cardIds: string[]; buff?:{attack:number;health:number}; condition?: EffectCondition }
  | { kind: 'summonRandom'; cardIds: string[]; count?:number; condition?: EffectCondition }
  | { kind: 'equip'; attack: number; durability: number; cardId?:string; condition?: EffectCondition }
  | { kind: 'cancelEvent'; condition?: EffectCondition };
export interface CardBase {
  id: string;
  name: string;
  cost: number;
  rarity: Rarity;
  class: HeroClass | 'neutral';
  description: string;
  detailDescription?: string;
  collectible?: boolean;
  keywords?: Keyword[];
}
export interface MinionCard extends CardBase {
  originalAbility?:OriginalAbility;
  kind: 'minion'; attack: number; health: number; tribe: Tribe;
  firstDamageBuffer?:number;
  repeatAttackDeathrattle?:boolean;
  guardCombatMechs?:number;
  allyDeathrattleCombatBonus?:number;
  allyBeastCombatBonus?:number;
  firstUnstealthedMinionAttackDamage?:number;
  combatBonus?:{amount:number;higherAttack?:true;minCost?:number;taunt?:boolean;onKillBuff?:{attack:number;health:number}};
  spellDamage?: number;
  enrageAttack?: number;
  enrageWindfury?:boolean;
  enrageWeaponAttack?:number;
  noAttack?:boolean;
  chargeWithWeapon?:boolean;
  untargetableBySpells?:boolean;
  freezeOnCombatDamage?: boolean;
  freezeAttackedMinion?: true;
  soloAttackBonus?:number;
  attackingDamageReduction?:number;
  guardFriendlyHeroOnOpponentTurn?:true;
  protectFirstOtherAttacker?:true;
  requiresFriendlySacrifice?:true;
  attackEqualsHealth?:boolean;
  healingToDamage?:boolean;
  healingToDamageEnemyOnly?:boolean;
  spellAndPowerMultiplier?:number;
  attackPerOtherTribe?:{tribe:Tribe;amount:number};
  turnTimeLimitSeconds?:number;
  costAuras?: CostAura[];
  discountByWeaponAttack?: boolean;
  discountBy?: 'boardCount'|'otherHandCards'|'missingHeroHealth'|'deployedTypes'|'highestSpellCost';
  attackAfterUndeadDeath?:number;
  pirateDelay?:number;
  pirateLoot?:Effect[];
  maxBattlecryTargets?:number;
  multiBattlecryTargetRule?:'enemyMinion'|'friendlyMinion';
  controlAfterUndeadDeath?:boolean;
  ownDiscountMin?:number; ownHealthDiscountDivisor?:number; discountWithWeapon?:number;
  targetRule?: TargetRule;
  battlecry?: Effect[];
  deathrattle?: Effect[];
  startTurn?: Effect[];
  endTurn?: Effect[];
  endAnyTurn?: Effect[];
  auras?: Aura[];
  chargeAuraTribe?:Tribe;
  rushAuraTribe?:Tribe;
  triggers?: Trigger[];
  choices?:CardChoice[];
}
export interface CardChoice {label:string; targetRule?:TargetRule; effects:Effect[]}
export interface Aura { target:'otherFriendlyMinions'|'adjacentFriendlyMinions'|'allOtherMinions'; attack:number; health:number; tribe?:Tribe; diverseNeighbors?:{attack:number;health:number} }
export interface CostAura { kind:'spell'|'minion'|'weapon'|'any'; side:'friendly'|'both'; amount:number; tribe?:Tribe; minimum?:number; firstMinionOnly?:boolean; firstTribeOnly?:boolean; minFriendlyTribe?:number; unique?:boolean; minCost?:number; firstSpellOnly?:boolean; }
export interface Trigger { survived?:boolean; combatOnly?:boolean; excludeSelf?:boolean; opponentTurn?:boolean; limitPerTurn?:number; collectibleOnly?:boolean; minOverload?:number; heroTarget?:boolean; attackNumber?:number; activeOnly?:boolean; oncePerTurn?:boolean; activeEventOwner?:boolean; spellNumber?:number; maxAttack?:number; minCost?:number; minAmount?:number; event:'friendlyMinionSummoned'|'friendlySpellCast'|'friendlySpellPlayed'|'anySpellPlayed'|'friendlyMinionDied'|'friendlyFirstMinionDied'|'anyMinionDied'|'selfDamaged'|'anyMinionHealed'|'friendlyMinionDamaged'|'anyMinionDamaged'|'friendlyOverload'|'friendlyOverloadCardPlayed'|'anyCharacterHealed'|'anyMinionSummoned'|'firstOtherMinionSummoned'|'friendlyCardPlayed'|'anySecretPlayed'|'friendlyMinionPlayed'|'friendlyHeroAttackedMinion'|'friendlyHeroAttacked'|'friendlyMinionHealed'|'selfHealed'|'selfOverhealed'|'friendlyPartPlayed'|'friendlyCharacterHealed'|'friendlyMinionAttacked'|'friendlySurvivingMinionAttacked'|'enemyMinionPlayed'|'selfAttackCompleted'|'friendlyArmorGained'|'friendlyDeathrattle'|'selfMinionKill'|'friendlyHeroMinionKill'|'friendlyHeroSelfDamage'|'friendlyWeaponEquipped'; tribe?:Tribe; effects:Effect[] }
export interface SpellCard extends CardBase { kind: 'spell'; mourningTribe?:Tribe; pirateDelay?:number; part?:boolean; targetRule?: TargetRule; effects?: Effect[]; choices?:CardChoice[] }
export interface WeaponCard extends CardBase { poisonousWeapon?:boolean;survivorBeastBuff?:number; kind: 'weapon'; attack: number; durability: number; targetRule?:TargetRule; battlecry?:Effect[]; beforeAttack?:Effect[]; afterAttack?:Effect[]; afterMinionAttack?:Effect[]; onPartPlayed?:number; durabilityGainOnKill?:number; afterMinionKill?:Effect[]; afterMinionKillOnce?:boolean; secretRevealed?:Effect[]; secretRevealedSide?:'friendly'|'both'; windfury?:boolean; immuneWhileAttacking?:boolean; attackLossVsMinion?:boolean; attackLossOnMinionKill?:boolean; immuneAgainstMinions?:boolean; secretOncePerTurn?:boolean; friendlySummon?:Effect[]; friendlyDeathThisTurn?:Effect[]; firstMinionPlayed?:Effect[] }
export type SecretTrigger = 'enemySummon'|'enemyAttackHero' | 'enemyAttackAny' | 'enemyMinionAttack' | 'enemyAttackFriendlyMinion' | 'enemyPlayMinion' | 'enemyCastSpell' |'enemySpellResolved'|'enemyMinionAttackedHero'| 'enemyTargetMinionSpell' | 'friendlyMinionDied' | 'friendlyHeroDamaged' | 'friendlyHeroLethal' | 'friendlySpellDamage' | 'friendlyHeroCombatDamage';
export interface SecretCard extends CardBase { kind: 'secret'; trigger: SecretTrigger; effects: Effect[]; needsBoardSpace?:boolean; needsMinionAttacker?:boolean; needsFriendlyMinion?:boolean; eventMinionMinCost?:number; onlyOncePerGame?:boolean }
export interface CoinCard {
  id: '__coin'; keywords?: never; name: string; kind: 'coin'; cost: 0; effects: Effect[];
}
export type Card = MinionCard | SpellCard | WeaponCard | SecretCard | CoinCard;
export type Catalog = Record<string, Card>;
export interface Deck {
  heroClass: HeroClass;
  cards: string[];
}
export type HandDrawTrace={drawTurn?:number;mulliganReturned?:true;mulliganReplacement?:true};
export interface CardInstance extends HandDrawTrace { zeroCostCopy?:true; copyBaseStats?:1; instanceId: string; cardId: string; costDiscount?:number; handAttack?:number; handHealth?:number; handKeywords?:Keyword[]; noPartRecursion?:boolean; startDeckOwner?:PlayerId; lineage?:string; noDelayedReturn?:boolean }
export interface Minion extends CardInstance {
  originalUsedTurn?:number;
  usedUnstealthedMinionAttackBonus?:true;
  pirateCoins?:number;
  originalOwner?: PlayerId;
  transformedBaseAttack?:number;
  transformedBaseHealth?:number;
  returnController?: PlayerId;
  attack: number;
  health: number;
  maxHealth: number;
  attacksRemaining: number;
  attacksMadeThisTurn?:number;
  summonedTurn?:number;
  enteredOrder?:number;
  keywords?: Keyword[];
  silenced?: boolean;
  frozenThroughTurn?: number;
  boundThroughTurn?: number;
  auraAttack?:number;
  auraHealth?:number;
  temporaryAttack?:number;
  temporaryCharge?:boolean;
  temporaryRush?:boolean;
  attackLossUntilStart?:{owner:PlayerId;amount:number}[];
  immuneThisTurn?:boolean;
  auraCharge?:boolean;
  auraRush?:boolean;
  auraWindfury?:boolean;
  bonusSpellDamage?:number;
  destroyAtStartOf?:PlayerId[];
  destroyAtEndOf?:PlayerId[];
  stealthUntilStartOf?:PlayerId;
  deathrattleSummons?:string[];
  deathrattleAttackSummons?:string[];
  triggerTurns?:Record<number,number>;
  triggerCounts?:Record<number,number>;
  diedInCombat?:boolean;
  temporaryWindfury?:{turn:number;grant:boolean;combatAttack:number;minionsOnlyOnSecondAttack?:boolean};
  temporaryHealth?:number;
  armorOnKill?:{turn:number;amount:number};
  drawAfterFirstAttackOwners?:PlayerId[];
  tauntUntilStartOf?:PlayerId;
  prairieDeviceActivated?:boolean;
  startTurnAttackBonus?:{player:PlayerId;amount:number};
  buffer?:{amount:number;until:PlayerId};
  usedDamageBufferTurn?:number;
  attackBlockedThrough?:number;
  diedWhileAttacking?:boolean;
  revivedTurn?:number;
  healedByOwnSide?:PlayerId;
  minionSpellBoost?:{turn:number;amount:number};
  preyMark?:{owner:PlayerId;turn:number};
  combatBonusUsedTurn?:number;
  protectedAttackTurn?:number;
  imprisonedMinion?:{owner:PlayerId;card:CardInstance};
  attackDebuffs?:{amount:number;expires:number}[];
  appliedAttackDebuff?:number;
  drawOnAttackOwners?:PlayerId[];
}
export interface Weapon { attack: number; auraAttack?:number; durability: number; cardId?: string; temporaryAttack?:number; lastSecretTurn?:number; lastKillBonusTurn?:number; minionKillUsed?:true }
export interface Deployment {instanceId:string;cardId:string;died?:boolean}
export interface ReservedCost { cardKind:'spell'|'minion'|'secret'|'any'; tribe?:Tribe; minCost?:number; amount:number; bonusAtCost?:number; minimum?:number; from:number; until:number; dynamic?:'distinctParts'|'largeInHand' }
export interface PlayedCosts {spell?:number;minion?:number;byTribe?:Partial<Record<Tribe,number>>}
export interface HeroPower {prairieStage?:number;name:string;cost:number;description?:string;targetRule?:TargetRule;effects:Effect[]}
export interface Player {
  originalPlays?:string[];
  pendingDemons?:string[];
  rootDraw?:true;
  featuredOpeningId?:string;
  resolvedSpellIds?:string[];
  lastPlayedSpellId?:string;
  friendlyDeathCards?:string[];
  skipOpeningCoin?:true;
  skipDrawRounds?:number[];
  heroPowerDisabled?:true;
  prairieFirstMinionCost?:number;
  prairieMark?:{id:string;entry?:number};
  customPower?:HeroPower;
  generationPool?:string[];
  heroClass: HeroClass;
  health: number;
  mana: number;
  maxMana: number;
  armor: number;
  heroAttack: number;
  heroAttacksRemaining: number;
  heroAttacksMadeThisTurn?:number;
  heroImmuneThisTurn?:boolean;
  shadowformLevel?:1|2;
  shadowformT1100?:boolean;
  heroForm?:'jaraxxus';
  maxHealth?:number;
  freeSpellsNextTurn?:boolean;
  freeSpellsThisTurn?:boolean;
  nextSpellDiscount?:number;
  halfNextSpell?:true;
  highestSpellBaseCost?:number;
  friendlyDeathsByTribe?:Partial<Record<Tribe,number>>;
  reservedCosts?:ReservedCost[];
  heroPowerUsed: boolean;
  protectMinionsThisTurn?:boolean;
  nextSecretFree?:boolean;
  nextTurnCards?:string[];
  nextTurnNonReturningCards?:string[];
  secretsActivated?:string[];
  lifetimeCardUses?:Record<string,number>;
  heroFrozenThroughTurn?: number;
  heroBoundThroughTurn?: number;
  pendingOverload: number;
  lockedMana: number;
  cardsPlayedThisTurn: number;
  minionsPlayedThisTurn?:number;
  playedMinionTribes?:Tribe[];
  playedCosts?:PlayedCosts;
  lastElementalPlayTurn?:number;
  heroAttackedMinionThisTurn?:boolean;
  spellsPlayedThisTurn?:number;
  printedSpellsThisTurn?:number[];
  partIdsUsed?:string[];
  partsPlayedThisTurn?:number;
  partIdsThisTurn?:string[];
  totalOverload?:number;
  heroHealing?:number;
  heroHealThisTurn?:number;
  weaponDurabilityUsed?:number;
  startingLargeMinions?:number;
  deployments?:Deployment[];
  cheapOriginalSpells?:string[];
  originalRemovalSpells?:string[];
  selfDamageHealth?:number;
  minionHealing?:number;
  healedDeaths?:string[];
  mechDeaths?:{lineage:string;cardId:string}[];
  smallMechDeaths?:{turn:number;lineage:string;cardId:string;revived?:boolean}[];
  collectibleDeaths?:{turn:number;count:number};
  minionDeaths?:{turn:number;count:number};
  undeadDiedOwnTurn?:number;
  undeadDiedOpponentTurn?:number;
  elementalStreak?:number;
  weapon: Weapon | null;
  secrets: CardInstance[];
  fatigue: number;
  deck: CardInstance[];
  hand: CardInstance[];
  board: Minion[];
  mulliganDone: boolean;
  keepOpeningOrder?: boolean;
}
export type DeckRemaining = [cardId:string,count:number][];
export type Target = { kind: 'hero'; player?: PlayerId } | { kind: 'minion'; instanceId: string };
/** Optional presentation trace. Targets are already public characters, never
 * hidden hand/deck objects. Discards expose only the removed card definition. It is not stored in authoritative game state. */
export type BattleVisualEvent =
  | {kind:'damage';target:Target;side:PlayerId;amount:number;armorAbsorbed?:number;lethalHealth?:number}
  | {kind:'heal';target:Target;side:PlayerId;amount:number}
  | {kind:'shield'|'death'|'deathrattle';target:Target;side:PlayerId}
  | {kind:'draw';side:PlayerId;burned:boolean;burnedCardId?:string}
  | {kind:'fatigue';side:PlayerId;target:Target;amount:number}
  | {kind:'combat';target:Target;side:PlayerId}
  | {kind:'secretTriggered';cardId:string;side:PlayerId}
  | {kind:'discard';cardId:string;side:PlayerId};
/** Presentation-only boundaries emitted by the rules at their actual execution point. */
export type BattleVisualBoundary =
  | {kind:'effectSettled'|'combatResolved'|'attackCanceled'}
  | {kind:'turnOpened'|'powerUsed';side:PlayerId}
  | {kind:'causeClosed'}
  | {kind:'causeOpened';source:BattleVisualSource}
  | {kind:'summoned';side:PlayerId;target:Target}
  | {kind:'prevented';side:PlayerId;target:Target;reason:'immune'|'buffer'|'protected'};
export type BattleVisualSource =
  | {kind:'minion';side:PlayerId;instanceId:string;cardId:string}
  | {kind:'secret'|'weapon';side:PlayerId;cardId:string}
  | {kind:'anonymous';side:PlayerId};
export type BattleVisualObservation=BattleVisualEvent|BattleVisualBoundary;
export type Action =
  | { type: 'mulligan'; replace: string[] }
  | { type: 'playCard'; instanceId: string; target?: Target; secondTarget?: Target; targets?:Target[]; position?: number; choice?:number }
  | { type: 'attack'; attackerId: string; target: Target }
  | { type: 'heroAttack'; target: Target }
  | { type: 'heroPower'; target?: Target }
  | { type: 'endTurn' }
  | { type: 'chooseDeckCard'; instanceId:string }
  | { type: 'concede' };
export interface GameState {
  pirateDelayReduction?: [number, number];
  pirateReservations?: import('./pirate-trial.ts').PirateReservation[];
  phase: 'mulligan' | 'playing' | 'finished';
  firstPlayer: PlayerId;
  activePlayer: PlayerId;
  turn: number;
  players: [Player, Player];
  winner: PlayerId | null;
  reason: 'health' | 'fatigue' | 'concede' | 'turnLimit' | null;
  catalog: Catalog;
  rng: number;
  nextId: number;
  nextEntryOrder?:number;
  firstMinionSummons?:{turn:number;ids:string[]};
  firstMinionAttackers?:{turn:number;idsByPlayer:[string[],string[]]};
  revision: number;
  history: PublicEvent[];
  pendingChoice?: {owner:PlayerId;cards:CardInstance[];bottomOthers?:boolean;handDiscount?:number;originalDiscount?:true;scoutDiscount?:number;peekOnly?:true;scryTop?:string;copyStats?:number;recoverRemaining?:number;resolvedSpellId?:string};
}
export interface PublicEvent {turn:number;player:PlayerId;message:string}
export interface PublicPlayer {
  heroPowerDisabled?:true;
  boardReservations?:import('./pirate-trial.ts').BoardReservation[];
  customPower?:HeroPower;
  generationPool?:string[];
  heroAttacksMadeThisTurn?:number;
  heroClass: HeroClass;
  health: number;
  mana: number;
  maxMana: number;
  armor: number;
  heroAttack: number;
  heroAttacksRemaining: number;
  heroImmuneThisTurn?:boolean;
  shadowformLevel?:1|2;
  shadowformT1100?:boolean;
  heroForm?:'jaraxxus';
  maxHealth?:number;
  freeSpellsNextTurn?:boolean;
  freeSpellsThisTurn?:boolean;
  nextSpellDiscount?:number;
  halfNextSpell?:true;
  highestSpellBaseCost?:number;
  friendlyDeathsByTribe?:Partial<Record<Tribe,number>>;
  reservedCosts?:ReservedCost[];
  heroPowerUsed: boolean;
  protectMinionsThisTurn?:boolean;
  nextSecretFree?:boolean;
  heroFrozenThroughTurn?: number;
  heroBoundThroughTurn?: number;
  pendingOverload: number;
  lockedMana: number;
  cardsPlayedThisTurn: number;
  minionsPlayedThisTurn?:number;
  playedMinionTribes?:Tribe[];
  playedCosts?:PlayedCosts;
  lastElementalPlayTurn?:number;
  heroAttackedMinionThisTurn?:boolean;
  spellsPlayedThisTurn?:number;
  printedSpellsThisTurn?:number[];
  partIdsUsed?:string[];
  partsPlayedThisTurn?:number;
  partIdsThisTurn?:string[];
  totalOverload?:number;
  heroHealing?:number;
  heroHealThisTurn?:number;
  weaponDurabilityUsed?:number;
  startingLargeMinions?:number;
  deployments?:Deployment[];
  lifetimeCardUses?:Record<string,number>;
  cheapOriginalSpells?:string[];
  originalRemovalSpells?:string[];
  selfDamageHealth?:number;
  minionHealing?:number;
  healedDeaths?:string[];
  mechDeaths?:{lineage:string;cardId:string}[];
  smallMechDeaths?:{turn:number;lineage:string;cardId:string;revived?:boolean}[];
  collectibleDeaths?:{turn:number;count:number};
  minionDeaths?:{turn:number;count:number};
  undeadDiedOwnTurn?:number;
  undeadDiedOpponentTurn?:number;
  elementalStreak?:number;
  weapon: Weapon | null;
  secretCount: number;
  fatigue: number;
  deckCount: number;
  handCount: number;
  handDrawTraces?:HandDrawTrace[];
  board: Minion[];
  mulliganDone: boolean;
}
export interface PlayerView {
  phase: GameState['phase'];
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  turn: number;
  winner: PlayerId | null;
  reason: GameState['reason'];
  revision: number;
  history: PublicEvent[];
  choicePending?:boolean;
  self: PublicPlayer & { featuredOpeningId?:string;deckRemaining?:DeckRemaining; resolvedSpellIds?:string[]; friendlyDeathCards?:string[]; hand: CardInstance[]; secrets: CardInstance[]; pendingChoice?:CardInstance[];bottomChoiceOthers?:boolean;handChoice?:boolean;choiceKind?:'scout'|'copy'|'recover'|'peek'|'scry' };
  opponent: PublicPlayer;
}
