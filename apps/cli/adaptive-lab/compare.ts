import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import type { GameJob, GameResult, GameWork } from './game.ts';
import { basename } from 'node:path';
import { deckCards, strategicDeck, validateDeck } from '../../../packages/engine/src/index.ts';
import { PIRATE_CARDS, PIRATE_TOKENS } from '../../../packages/engine/src/pirate-cards.ts';
import { strategies, styles } from '../adaptive-policy.ts';
import type { PublicDeckEvidence, Strategy } from '../adaptive-policy.ts';
import type { HeroClass } from '../../../packages/engine/src/index.ts';
import { loadBundledCards, loadCards, professions } from './cards.ts';
import { runGame } from './game.ts';
import { atomicJson, defaults, protocol, settingsFrom } from './research.ts';
import type { OpeningRule } from './opening-rollout.ts';
import { independentAttemptAlpha, pairedBernstein, pairedBetting, pairedCpuSaving, uniformFixtureIndex } from './paired-confidence.ts';
import { parseOpeningRule } from './opening-rollout.ts';
import type { Ledger } from './research.ts';

const [checkpointPath, batchText, ledgerPath, experiment = 'policy', inputPath] = process.argv.slice(2);
const reuseMatchedOpening = process.env.T032_REUSE_MATCHED_OPENING === '1';
if (reuseMatchedOpening && experiment !== 'opening-early-empty-clear-v033-shaman-varied-screen'
    && experiment !== 'opening-early-empty-curve-v033-shaman-varied-screen') {
  throw Error('Matched-opening reuse is available only for the two turn-four clear comparisons.');
}
const transfer = experiment === 'opening-pirate-scheduled-board-v033-screen'
  || experiment === 'opening-pirate-scheduled-board-v033-holdout'
  || experiment === 'opening-pirate-scheduled-board-v033-opponent90-screen'
  || experiment === 'opening-pirate-scheduled-board-v033-opponent90-holdout'
  || experiment === 'opening-pirate-confirm-lethal-v033-opponent90-screen'
  || experiment === 'opening-start-clear-v033-screen'
  || experiment === 'opening-start-clear-v033-coverage-screen'
  || experiment === 'opening-expanded-public-reply-v033-screen'
  || experiment === 'opening-aggro-persistent-v033-screen'
  || experiment === 'opening-board-triggers-v033-screen'
  || experiment === 'opening-board-triggers-v033-holdout'
  || experiment === 'opening-damage-race-v033-screen'
  || experiment === 'opening-closing-race-v033-screen'
  || experiment === 'opening-aggro-persistent-v033-big-midrange-screen'
  || experiment === 'opening-hero-combat-v033-screen'
  || experiment === 'opening-public-replies-v033-screen'
  || experiment === 'opening-aggro-persistent-v033-big-midrange-holdout'
  || experiment === 'opening-aggro-persistent-v033-control-opponent90-screen'
  || experiment === 'opening-aggro-persistent-v033-control-opponent90-holdout'
  || experiment === 'opening-clear-development-v033-screen'
  || experiment === 'opening-clear-development-v033-midrange-direct-screen'
  || experiment === 'opening-clear-development-v033-midrange-opponent90-screen'
  || experiment === 'opening-clear-development-v033-midrange-shaman-opponent90-screen'
  || experiment === 'opening-clear-development-v033-midrange-shaman-opponent90-holdout'
  || experiment === 'opening-clear-development-v033-midrange-shaman-opponent90-ablation'
  || experiment === 'opening-start-clear-v033-midrange-shaman-opponent90-screen'
  || experiment === 'opening-start-clear-v033-midrange-shaman-varied-own-deck-screen'
  || experiment === 'opening-early-empty-clear-v033-shaman-varied-screen'
  || experiment === 'opening-early-empty-curve-v033-shaman-varied-screen'
  || experiment === 'opening-spent-hero-v033-druid-varied-screen'
  || experiment === 'opening-inactive-attack-v033-druid-varied-screen'
  || experiment === 'opening-overload-curve-v033-shaman-screen'
  || experiment === 'opening-retained-line-v033-shaman-opponent90-screen'
  || experiment === 'opening-known-weapon-lethal-v033-shaman-opponent90-screen'
  || experiment === 'opening-aggro-persistent-v033-control-holdout';
const rulePath = transfer ? undefined : inputPath;
const batch = Number(batchText);
type ReplyMode = {seed: number; repetitions: number; balanced?: boolean; prune?: boolean; roots?: boolean; tradeFirst?: boolean; mulligan?: boolean; openingCurveMulligan?: boolean; openingStrategyGates?: GameJob['openingStrategyGates']; openingWeight?: GameJob['openingWeight']; spareTwo?: boolean; retainStronger?: boolean; nativeNodes?: boolean; candidateBudget?: number; horizon?: number; pressure?: boolean; rankVersion?: 2 | 3; coin?: boolean; evidenceScale?: number; confidence?: boolean; cheapMinions?: boolean; faceThrough?: number; center?: boolean; referenceDecks?: boolean; variantOpponents?: boolean; balancedAllClassPairs?: boolean; forecast?: boolean; oracle?: boolean; tradeCounterfactual?: boolean; faceCounterfactual?: boolean; aggroFace?: boolean; inferredBigFace?: boolean; bigTop?: boolean; passEvidence?: boolean; passFaceOnly?: boolean; rollout?: boolean; rolloutControlBody?: 'first-decision' | 'first-match'; turnSearch?: GameJob['openingSearch']; referenceTurnDepth?: number; referenceTurnNodes?: number; referenceSearch?: GameJob['openingSearch']; referenceHorizon?: number; referenceIntegratedOpening?: boolean; minCpuSaving?: number; minScoreGain?: number; maxCpuIncrease?: number; betting?: boolean; iidAttempt?: number; ownHero?: HeroClass; ownHeroes?: readonly HeroClass[]; ownDecks?: readonly (readonly [HeroClass, Strategy])[]; excludeOwnHero?: HeroClass; ownStrategies?: readonly Strategy[]; opponentStrategies?: readonly Strategy[]; opponentHeroes?: readonly HeroClass[]; opponentNodes?: number; currentPortfolio?: boolean; reseedOwnDeck?: boolean} & Partial<NonNullable<GameJob['openingReply']>>;
const fastOpeningReference = {nodes:96, depth:4, positionCopy:'plain'} as const;
const strategyGates = {curve:['aggro','control','big'], reply:['aggro','midrange','control']} as const;
const integratedOpening = {...fastOpeningReference, visibleReply: true} as const;
const integratedComparison = {
  nativeNodes: true, horizon: 20, balanced: true, prune: true, roots: true,
  referenceSearch: integratedOpening, referenceIntegratedOpening: true,
  openingCurveMulligan: true, openingStrategyGates: strategyGates,
} as const;
const boardTriggerDecks = [['hunter','control'],['mage','aggro']] as const;
const scheduledBoardDecks = ['aggro','midrange','big'] as const;
const unmodifiedAggroDecks = ['warrior','shaman','paladin','hunter','druid','warlock','priest'] as const;
const clearDevelopmentMidrangeComparison = {
  ...integratedComparison, ownHeroes: unmodifiedAggroDecks,
  ownStrategies: ['aggro'], opponentStrategies: ['midrange'],
  currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
  turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true, valueDevelopmentDeniedByClear: true},
} as const;
function portfolioSearch(hero: HeroClass, style: Strategy): Partial<NonNullable<GameJob['openingSearch']>> {
  if (hero === 'pirate' && scheduledBoardDecks.some(deck => deck === style)) return {valueScheduledBoard: true};
  if (boardTriggerDecks.some(([owner, deck]) => owner === hero && deck === style)) {
    return {forecastStartOfTurnClears: true, forecastPassSecret: true};
  }
  return {};
}
const replyModes = {
  'reply-screen': {seed: 0xc0000000, repetitions: 1},
  'reply-holdout': {seed: 0xd0000000, repetitions: 8},
  'selective-screen': {seed: 0xc2000000, repetitions: 1, closeRootsOnly: true},
  'selective-holdout': {seed: 0xd2000000, repetitions: 8, closeRootsOnly: true},
  'distinct-screen': {seed: 0xc2000000, repetitions: 1, closeRootsOnly: true, distinctBoard: true},
  'distinct-holdout': {seed: 0xd4000000, repetitions: 8, closeRootsOnly: true, distinctBoard: true},
  'priority-screen': {seed: 0xc2000000, repetitions: 1, closeRootsOnly: true, distinctBoard: true, prioritizeThreats: true},
  'balanced-screen': {seed: 0xc2000000, repetitions: 1, balanced: true},
  'balanced-holdout': {seed: 0xd8000000, repetitions: 8, balanced: true},
  'pruned-screen': {seed: 0xc2000000, repetitions: 1, balanced: true, prune: true},
  'pruned-holdout': {seed: 0xda000000, repetitions: 8, balanced: true, prune: true},
  'roots-screen': {seed: 0xc2000000, repetitions: 1, balanced: true, prune: true, roots: true},
  'roots-holdout': {seed: 0xdc000000, repetitions: 8, balanced: true, prune: true, roots: true},
  'trade-screen': {seed: 0xc2000000, repetitions: 1, balanced: true, prune: true, roots: true, tradeFirst: true},
  'trade-holdout': {seed: 0xde000000, repetitions: 8, balanced: true, prune: true, roots: true, tradeFirst: true},
  'mulligan-screen': {seed: 0xe2000000, repetitions: 8, mulligan: true},
  'mulligan-holdout': {seed: 0xe4000000, repetitions: 32, mulligan: true},
  'curve-screen': {seed: 0xe2000000, repetitions: 8, mulligan: true, spareTwo: true},
  'curve-holdout': {seed: 0xe6000000, repetitions: 32, mulligan: true, spareTwo: true},
  'curve-quality-screen': {seed: 0xe2000000, repetitions: 8, mulligan: true, spareTwo: true, retainStronger: true},
  'curve-quality-holdout': {seed: 0xe8000000, repetitions: 32, mulligan: true, spareTwo: true, retainStronger: true},
  'roots-native-screen': {seed: 0xea000000, repetitions: 1, balanced: true, prune: true, roots: true, nativeNodes: true},
  'trade-native-screen': {seed: 0xea000000, repetitions: 1, balanced: true, prune: true, roots: true, tradeFirst: true, nativeNodes: true},
  'budget-screen': {seed: 0xec000000, repetitions: 1, nativeNodes: true, candidateBudget: 16},
  'budget-holdout': {seed: 0xee000000, repetitions: 8, nativeNodes: true, candidateBudget: 16},
  'extended-screen': {seed: 0xea000000, repetitions: 1, balanced: true, prune: true, roots: true, nativeNodes: true, horizon: 12},
  'extended-holdout': {seed: 0xf0000000, repetitions: 8, balanced: true, prune: true, roots: true, nativeNodes: true, horizon: 12},
  'pressure-screen': {seed: 0xf2000000, repetitions: 8, nativeNodes: true, pressure: true},
  'pressure-holdout': {seed: 0xf4000000, repetitions: 32, nativeNodes: true, pressure: true},
  'version-screen': {seed: 0xf6000000, repetitions: 1, nativeNodes: true, rankVersion: 2},
  'version-holdout': {seed: 0xf8000000, repetitions: 8, nativeNodes: true, rankVersion: 2},
  'coin-screen': {seed: 0xfa000000, repetitions: 2, nativeNodes: true, coin: true},
  'coin-holdout': {seed: 0xfc000000, repetitions: 8, nativeNodes: true, coin: true},
  'evidence-scale-screen': {seed: 0xe1000000, repetitions: 4, nativeNodes: true, evidenceScale: .5},
  'evidence-scale-holdout': {seed: 0xe5000000, repetitions: 16, nativeNodes: true, evidenceScale: .5},
  'evidence-light-screen': {seed: 0xe3000000, repetitions: 4, nativeNodes: true, evidenceScale: .75},
  'evidence-light-holdout': {seed: 0xe7000000, repetitions: 16, nativeNodes: true, evidenceScale: .75},
  'evidence-confidence-screen': {seed: 0xe9000000, repetitions: 4, nativeNodes: true, evidenceScale: .75, confidence: true},
  'evidence-card-kind-screen': {seed: 0xeb000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, cheapMinions: true},
  'evidence-card-kind-holdout': {seed: 0xed000000, repetitions: 16, nativeNodes: true, evidenceScale: 1, cheapMinions: true},
  'evidence-face-window-screen': {seed: 0xef000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, faceThrough: 2},
  'evidence-center-screen': {seed: 0xf1000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, cheapMinions: true, center: true},
  'evidence-deck-reference-screen': {seed: 0xf3000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, referenceDecks: true},
  'evidence-deck-reference-holdout': {seed: 0xf5000000, repetitions: 16, nativeNodes: true, evidenceScale: 1, referenceDecks: true, variantOpponents: true},
  'evidence-deck-confidence-screen': {seed: 0xf7000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, confidence: true, referenceDecks: true},
  'evidence-forecast-screen': {seed: 0xf9000000, repetitions: 4, evidenceScale: 1,
    referenceDecks: true, closeRootsOnly: true, distinctBoard: true, forecast: true},
  'evidence-oracle-diagnostic': {seed: 0xfb000000, repetitions: 4, nativeNodes: true, evidenceScale: 1, oracle: true},
  'trade-counterfactual-diagnostic': {seed: 0xfd000000, repetitions: 2, nativeNodes: true, tradeCounterfactual: true},
  'face-counterfactual-diagnostic': {seed: 0xfe000000, repetitions: 2, nativeNodes: true, faceCounterfactual: true},
  'face-aggro-holdout': {seed: 0xe7800000, repetitions: 32, nativeNodes: true, faceCounterfactual: true, aggroFace: true},
  'face-big-screen': {seed: 0xe7c00000, repetitions: 8, nativeNodes: true, referenceDecks: true,
    faceCounterfactual: true, aggroFace: true, inferredBigFace: true},
  'face-big-top-screen': {seed: 0xe7e00000, repetitions: 8, nativeNodes: true, referenceDecks: true,
    faceCounterfactual: true, aggroFace: true, inferredBigFace: true, bigTop: true},
  'evidence-pass-screen': {seed: 0xf1800000, repetitions: 4, nativeNodes: true, evidenceScale: 1,
    referenceDecks: true, passEvidence: true},
  'face-big-pass-screen': {seed: 0xe7f00000, repetitions: 8, nativeNodes: true, referenceDecks: true,
    faceCounterfactual: true, aggroFace: true, inferredBigFace: true, bigTop: true, passFaceOnly: true},
  'rollout-train': {seed: 0x90010000, repetitions: 4, nativeNodes: true, rollout: true},
  'rollout-development': {seed: 0x90020000, repetitions: 4, nativeNodes: true, rollout: true},
  'rollout-holdout': {seed: 0x90030000, repetitions: 8, nativeNodes: true, rollout: true},
  'rollout-control-body-holdout': {seed: 0x90040000, repetitions: 32, nativeNodes: true, rollout: true, rolloutControlBody: 'first-decision'},
  'rollout-control-body-later-holdout': {seed: 0x90050000, repetitions: 32, nativeNodes: true,
    rollout: true, rolloutControlBody: 'first-match'},
  'turn-depth-screen': {seed: 0x90060000, repetitions: 2, nativeNodes: true, horizon: 12,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}},
  'turn-depth-holdout': {seed: 0x90080000, repetitions: 16, nativeNodes: true, horizon: 12,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}, iidAttempt: 1},
  'depth-vs-width-screen': {seed: 0x90090000, repetitions: 2, nativeNodes: true, horizon: 12,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}, referenceTurnDepth: 2},
  'turn-depth-replication': {seed: 0x900a0000, repetitions: 43, nativeNodes: true, horizon: 12,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}, iidAttempt: 2},
  'extended-depth-screen': {seed: 0x900b0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 96, depth: 4}},
  'extended-depth-holdout': {seed: 0x900c0000, repetitions: 32, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 96, depth: 4}, iidAttempt: 3},
  'paladin-depth-holdout': {seed: 0x900d0000, repetitions: 144, nativeNodes: true, horizon: 12,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}, iidAttempt: 4, ownHero: 'paladin'},
  'opening-64-cost-screen': {seed: 0x900e0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4}, referenceTurnNodes: 96},
  'opening-48-cost-screen': {seed: 0x900f0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 48, depth: 4}, referenceTurnNodes: 96},
  'opening-copy-screen': {seed: 0x90110000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 96, depth: 4, positionCopy: 'plain'}, referenceTurnNodes: 96},
  'opening-copy-holdout': {seed: 0x90120000, repetitions: 16, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 96, depth: 4, positionCopy: 'plain'},
    referenceTurnNodes: 96, iidAttempt: 5, minCpuSaving: .08},
  'opening-64-cost-holdout': {seed: 0x90130000, repetitions: 44, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 64, depth: 4},
    referenceTurnNodes: 96, iidAttempt: 6, minCpuSaving: .08},
  'opening-wider-screen': {seed: 0x90140000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 140, depth: 4, beam: 8, positionCopy: 'plain'},
    referenceSearch: fastOpeningReference},
  'opening-longer-lines-screen': {seed: 0x90150000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 140, depth: 6, positionCopy: 'plain'},
    referenceSearch: fastOpeningReference},
  'opening-visible-reply-screen': {seed: 0x90160000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: {nodes: 96, depth: 4, positionCopy: 'plain', visibleReply: true},
    referenceSearch: fastOpeningReference},
  'opening-curve-mulligan-screen': {seed: 0x90170000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, turnSearch: fastOpeningReference,
    openingCurveMulligan: true, referenceSearch: fastOpeningReference},
  'opening-transition-screen': {seed: 0x90180000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, transition: {throughTurn: 30, nodes: 40, depth: 4}}},
  'opening-curve-reply-screen': {seed: 0x90190000, repetitions: 3, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true},
  'opening-attack-lethal-screen': {seed: 0x901a0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, exactLethalThrough: 30}},
  'opening-style-aware-screen': {seed: 0x901b0000, repetitions: 4, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true, openingStrategyGates: strategyGates},
  'opening-persistent-eval-screen': {seed: 0x901c0000, repetitions: 3, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, evaluation: 'persistent'}},
  'opening-sampled-response-screen': {seed: 0x901d0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, evaluation: 'sampled-response'}},
  'opening-body-weight-screen': {seed: 0x901e0000, repetitions: 3, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: fastOpeningReference, openingWeight: {key: 'body', multiplier: 1.52}},
  'opening-pressure-weight-screen': {seed: 0x901f0000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: fastOpeningReference, openingWeight: {key: 'pressure', multiplier: .68}},
  'opening-style-aware-holdout': {seed: 0x90200000, repetitions: 48, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true,
    openingStrategyGates: strategyGates, iidAttempt: 7, betting: true, maxCpuIncrease: .24},
  'opening-style-aware-coverage': {seed: 0x90210000, repetitions: 2, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true, openingStrategyGates: strategyGates,
    balancedAllClassPairs: true, variantOpponents: true, iidAttempt: 8, betting: true, maxCpuIncrease: .24},
  'opening-style-aware-scoped-holdout': {seed: 0x90220000, repetitions: 64, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true, openingStrategyGates: strategyGates,
    ownStrategies: ['midrange','control'], iidAttempt: 9, betting: true, maxCpuIncrease: .24},
  'opening-sampled-light-screen': {seed: 0x90230000, repetitions: 3, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, evaluation: 'selective-sampled-response'}},
  'opening-style-aware-control-holdout': {seed: 0x90240000, repetitions: 128, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true,
    openingStrategyGates: strategyGates, ownStrategies: ['control'], iidAttempt: 10, betting: true, maxCpuIncrease: .24},
  'opening-sampled-rank-screen': {seed: 0x90250000, repetitions: 3, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: fastOpeningReference,
    turnSearch: {...fastOpeningReference, evaluation: 'sampled-rank'}},
  'opening-style-aware-integrated-holdout': {seed: 0x90260000, repetitions: 60, nativeNodes: true, horizon: 20,
    balanced: true, prune: true, roots: true, referenceSearch: {nodes:96, depth:4},
    turnSearch: {...fastOpeningReference, visibleReply: true}, openingCurveMulligan: true, openingStrategyGates: strategyGates,
    iidAttempt: 11, betting: true, minCpuSaving: .08, minScoreGain: .01},
  'opening-extended-integrated-screen': {...integratedComparison, seed: 0x90300000, repetitions: 2,
    horizon: 30, referenceHorizon: 20, turnSearch: integratedOpening},
  'opening-wide-integrated-screen': {...integratedComparison, seed: 0x90310000, repetitions: 2,
    turnSearch: {...integratedOpening, nodes: 176, beam: 8}},
  'opening-integrated-parity': {...integratedComparison, seed: 0x90320000, repetitions: 1,
    turnSearch: integratedOpening},
  'opening-continuation-mix-screen': {...integratedComparison, seed: 0x90350000, repetitions: 2,
    turnSearch: {...integratedOpening, alternateDevelopmentAndCombat: true}},
  'opening-aggro-wide-and-defense-screen': {...integratedComparison, seed: 0x903c0000, repetitions: 1,
    ownStrategies: ['aggro'], balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, nodes: 176, beam: 8, visibleCounterLethal: true}},
  'opening-pirate-scheduled-board-holdout': {...integratedComparison, seed: 0x90400000, repetitions: 32,
    ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'], balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 12, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, valueScheduledBoard: true}},
  'opening-pirate-scheduled-board-v033-screen': {...integratedComparison, seed: 0x90410000, repetitions: 2,
    ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'], balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, valueScheduledBoard: true}},
  'opening-pirate-scheduled-board-v033-holdout': {...integratedComparison, seed: 0x90420000, repetitions: 16,
    ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'], balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 13, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, valueScheduledBoard: true}},
  'opening-pirate-scheduled-board-v033-opponent90-screen': {...integratedComparison,
    seed: 0x90c00000, repetitions: 2, ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'],
    balancedAllClassPairs: true, variantOpponents: true, opponentNodes: 90,
    turnSearch: {...integratedOpening, valueScheduledBoard: true}},
  'opening-pirate-scheduled-board-v033-opponent90-holdout': {...integratedComparison,
    seed: 0x90c10000, repetitions: 24, ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'],
    balancedAllClassPairs: true, variantOpponents: true, opponentNodes: 90,
    iidAttempt: 22, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, valueScheduledBoard: true}},
  'opening-pirate-confirm-lethal-v033-opponent90-screen': {...integratedComparison,
    seed: 0x90c30000, repetitions: 2, ownHero: 'pirate', ownStrategies: ['aggro','midrange','big'],
    balancedAllClassPairs: true, variantOpponents: true, opponentNodes: 90,
    referenceSearch: {...integratedOpening, valueScheduledBoard: true},
    turnSearch: {...integratedOpening, valueScheduledBoard: true, confirmProjectedLethal: true}},
  'opening-start-clear-v033-screen': {...integratedComparison, seed: 0x90510000, repetitions: 2,
    excludeOwnHero: 'pirate', ownStrategies: ['aggro','control'], variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true}},
  'opening-start-clear-v033-coverage-screen': {...integratedComparison, seed: 0x90580000, repetitions: 1,
    excludeOwnHero: 'pirate', ownStrategies: ['aggro','control'], balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true}},
  'opening-expanded-public-reply-v033-screen': {...integratedComparison, seed: 0x90590000, repetitions: 3,
    excludeOwnHero: 'pirate', ownStrategies: ['aggro','midrange','control'], variantOpponents: true,
    turnSearch: {...integratedOpening, expandedPublicCombatReply: true}},
  'opening-aggro-persistent-v033-screen': {...integratedComparison, seed: 0x905a0000, repetitions: 1,
    excludeOwnHero: 'pirate', ownStrategies: ['aggro'], balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-board-triggers-v033-screen': {...integratedComparison, seed: 0x905b0000, repetitions: 1,
    ownHeroes: ['paladin','hunter','mage'], ownStrategies: ['aggro','control'], balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, forecastPassSecret: true}},
  'opening-board-triggers-v033-holdout': {...integratedComparison, seed: 0x905c0000, repetitions: 48,
    ownDecks: boardTriggerDecks, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 14, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, forecastPassSecret: true}},
  'opening-board-triggers-v032-transfer-screen': {...integratedComparison, seed: 0x905d0000, repetitions: 2,
    ownDecks: boardTriggerDecks, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, forecastPassSecret: true}},
  'opening-board-triggers-v032-holdout': {...integratedComparison, seed: 0x90610000, repetitions: 48,
    ownDecks: boardTriggerDecks, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 15, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, forecastPassSecret: true}},
  'opening-damage-race-v033-screen': {...integratedComparison, seed: 0x90950000, repetitions: 1,
    ownStrategies: ['aggro'], opponentStrategies: ['midrange','control','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, openingDamageRace: true}},
  'opening-closing-race-v033-screen': {...integratedComparison, seed: 0x90990000, repetitions: 1,
    ownStrategies: ['aggro'], opponentStrategies: ['midrange','control','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, openingDamageRace: 'closing'}},
  'opening-aggro-persistent-v033-control-holdout': {...integratedComparison, seed: 0x90970000, repetitions: 48,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['control'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 16, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-aggro-persistent-v033-control-opponent90-screen': {...integratedComparison, seed: 0x90c40000, repetitions: 3,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['control'], opponentNodes: 90,
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-aggro-persistent-v033-control-opponent90-holdout': {...integratedComparison, seed: 0x90c60000, repetitions: 56,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['control'], opponentNodes: 90,
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 23, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-aggro-persistent-v033-big-midrange-screen': {...integratedComparison, seed: 0x90a30000, repetitions: 2,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['midrange','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-hero-combat-v033-screen': {...integratedComparison, seed: 0x90a40000, repetitions: 4,
    ownStrategies: ['aggro'], opponentHeroes: ['druid','mage'], opponentStrategies: ['midrange','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastHeroCombatReply: true}},
  'opening-public-replies-v033-screen': {...integratedComparison, seed: 0x90a50000, repetitions: 8,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentHeroes: ['druid','mage'],
    opponentStrategies: ['midrange','big'], currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true, forecastHeroCombatReply: true}},
  'opening-aggro-persistent-v033-big-midrange-holdout': {...integratedComparison, seed: 0x90a60000, repetitions: 80,
    ownHeroes: ['shaman','paladin'], ownStrategies: ['aggro'], opponentStrategies: ['midrange','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 18, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-clear-development-v033-screen': {...integratedComparison, seed: 0x90b30000, repetitions: 2,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['midrange','big'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    referenceSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true},
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true, valueDevelopmentDeniedByClear: true}},
  'opening-clear-development-v033-midrange-direct-screen': {...clearDevelopmentMidrangeComparison, seed: 0x90b40000, repetitions: 4},
  'opening-clear-development-v033-midrange-opponent90-screen': {...clearDevelopmentMidrangeComparison, seed: 0x90b50000, repetitions: 2, opponentNodes: 90},
  'opening-clear-development-v033-midrange-shaman-opponent90-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90b60000, repetitions: 14, ownHeroes: ['shaman'], opponentNodes: 90},
  'opening-clear-development-v033-midrange-shaman-opponent90-holdout': {...clearDevelopmentMidrangeComparison,
    seed: 0x90b70000, repetitions: 504, ownHeroes: ['shaman'], opponentNodes: 90,
    iidAttempt: 21, betting: true, minScoreGain: .05},
  'opening-clear-development-v033-midrange-shaman-opponent90-ablation': {...clearDevelopmentMidrangeComparison,
    seed: 0x90b80000, repetitions: 42, ownHeroes: ['shaman'], opponentNodes: 90,
    referenceSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-start-clear-v033-midrange-shaman-opponent90-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90b90000, repetitions: 42, ownHeroes: ['shaman'], opponentNodes: 90,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-start-clear-v033-midrange-shaman-varied-own-deck-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90ba0000, repetitions: 28, ownHeroes: ['shaman'], opponentNodes: 90, reseedOwnDeck: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-early-empty-clear-v033-shaman-varied-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90bb0000, repetitions: 56, ownHeroes: ['shaman'], opponentNodes: 90, reseedOwnDeck: true,
    referenceSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true},
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true,
      valueDevelopmentDeniedByClear: 'early-empty'}},
  'opening-early-empty-curve-v033-shaman-varied-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90bc0000, repetitions: 14, ownHeroes: ['shaman'], opponentNodes: 90, reseedOwnDeck: true,
    referenceSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true},
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true,
      valueDevelopmentDeniedByClear: 'early-empty-curve'}},
  'opening-spent-hero-v033-druid-varied-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90bd0000, repetitions: 14, ownHeroes: ['druid'], opponentNodes: 90, reseedOwnDeck: true,
    referenceSearch: clearDevelopmentMidrangeComparison.turnSearch,
    turnSearch: {...clearDevelopmentMidrangeComparison.turnSearch, discountSpentHeroPressure: true}},
  'opening-inactive-attack-v033-druid-varied-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90be0000, repetitions: 14, ownHeroes: ['druid'], opponentNodes: 90, reseedOwnDeck: true,
    referenceSearch: clearDevelopmentMidrangeComparison.turnSearch,
    turnSearch: {...clearDevelopmentMidrangeComparison.turnSearch, ignoreInactiveAttackCredit: true}},
  'opening-overload-curve-v033-shaman-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90bf0000, repetitions: 14, ownHeroes: ['shaman'], opponentNodes: 90,
    referenceSearch: clearDevelopmentMidrangeComparison.turnSearch,
    turnSearch: {...clearDevelopmentMidrangeComparison.turnSearch, valueOverloadDevelopmentRisk: true}},
  'opening-retained-line-v033-shaman-opponent90-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90c20000, repetitions: 28, ownHeroes: ['shaman'], opponentNodes: 90,
    referenceSearch: clearDevelopmentMidrangeComparison.turnSearch,
    turnSearch: {...clearDevelopmentMidrangeComparison.turnSearch, carryOpeningPlan: true}},
  'opening-known-weapon-lethal-v033-shaman-opponent90-screen': {...clearDevelopmentMidrangeComparison,
    seed: 0x90c50000, repetitions: 6, ownHeroes: ['shaman'], opponentNodes: 90,
    opponentStrategies: ['aggro','midrange','control','big'],
    referenceSearch: clearDevelopmentMidrangeComparison.turnSearch,
    turnSearch: {...clearDevelopmentMidrangeComparison.turnSearch, knownWeaponLethal: true}},
  'opening-aggro-persistent-v032-control-screen': {...integratedComparison, seed: 0x90980000, repetitions: 2,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['control'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'opening-aggro-persistent-v032-control-holdout': {...integratedComparison, seed: 0x909a0000, repetitions: 32,
    ownHeroes: unmodifiedAggroDecks, ownStrategies: ['aggro'], opponentStrategies: ['control'],
    currentPortfolio: true, balancedAllClassPairs: true, variantOpponents: true,
    iidAttempt: 17, betting: true, minScoreGain: .05,
    turnSearch: {...integratedOpening, forecastStartOfTurnClears: true, separateExpiringAttack: true}},
  'global-budget-screen': {seed: 0x90070000, repetitions: 2, nativeNodes: true, candidateBudget: 96},
  'priority-holdout': {seed: 0xd6000000, repetitions: 8, closeRootsOnly: true, distinctBoard: true, prioritizeThreats: true},
} satisfies Record<string, ReplyMode>;
const reply: ReplyMode | undefined =
  Object.hasOwn(replyModes, experiment) ? replyModes[experiment as keyof typeof replyModes] : undefined;
if (!checkpointPath || !Number.isSafeInteger(batch) || batch < 1
    || (!reply && !['policy', 'gate', 'deck'].includes(experiment)) || (!ledgerPath && experiment !== 'policy' && !transfer)) {
  const modes = ['policy', 'gate', 'deck', ...Object.keys(replyModes)].join('|');
  throw Error(`Usage: node compare.ts <comparison-checkpoint> <groups-this-run> [source-ledger] [${modes}]`);
}
if (transfer && (ledgerPath || !inputPath)) {
  throw Error('V0.33 transfer expects an empty ledger argument and the public v0.33.0 JSON as its final argument.');
}
const {seed: replySeed, repetitions, balanced = false, prune = false, roots = false, tradeFirst = false, mulligan = false, openingCurveMulligan = false, openingStrategyGates, openingWeight, spareTwo = false, retainStronger = false, nativeNodes = false, candidateBudget, horizon, pressure = false, rankVersion, coin = false, evidenceScale, confidence = false, cheapMinions = false, faceThrough, center = false, referenceDecks = false, variantOpponents = false, balancedAllClassPairs = false, forecast = false, oracle = false, tradeCounterfactual = false, faceCounterfactual = false, aggroFace = false, inferredBigFace = false, bigTop = false, passEvidence = false, passFaceOnly = false, rollout = false, rolloutControlBody, turnSearch, referenceTurnDepth, referenceTurnNodes, referenceSearch, referenceHorizon, referenceIntegratedOpening, minCpuSaving, minScoreGain, maxCpuIncrease, betting = false, iidAttempt, ownHero, ownHeroes, ownDecks, excludeOwnHero, ownStrategies, opponentStrategies, opponentHeroes, opponentNodes, currentPortfolio, reseedOwnDeck, ...replyOptions} = reply ?? {} as Partial<ReplyMode>;
if (Boolean(rulePath) !== (experiment === 'rollout-holdout')) {
  throw Error('Pass the frozen rule JSON path after rollout-holdout.');
}
if (opponentNodes !== undefined && (!Number.isSafeInteger(opponentNodes) || opponentNodes < 1)) {
  throw Error('Opponent nodes must be a positive integer.');
}
const rolloutRule: OpeningRule | undefined = rolloutControlBody
  ? {choice:'minion-choice', board:'behind', style:'control', largerBodyAtNoHigherPrintedCost:true,
    ...(rolloutControlBody === 'first-match' && {waitUntilMatch:true})}
  : rulePath ? parseOpeningRule(JSON.parse(readFileSync(rulePath, 'utf8'))) : undefined;
const openingReply = reply && !rollout && !balanced && !mulligan && !pressure && !coin && !tradeCounterfactual && !faceCounterfactual && (evidenceScale === undefined || forecast) && rankVersion === undefined && candidateBudget === undefined ? {margin: .75, nodesPerMove: 2, ...replyOptions} : undefined;
const trackTrades = evidenceScale !== undefined || coin || pressure || rankVersion !== undefined || candidateBudget !== undefined || balanced || !!(openingReply && 'closeRootsOnly' in openingReply);
const traceActions = turnSearch?.positionCopy === 'plain';
const trackOpeningMinion = mulligan || openingCurveMulligan;
const timed = minCpuSaving !== undefined || maxCpuIncrease !== undefined || referenceSearch !== undefined;
const referenceTurnSearch = referenceSearch ?? (turnSearch && (referenceTurnNodes !== undefined || referenceTurnDepth !== undefined)
  ? {nodes: referenceTurnNodes ?? turnSearch.nodes, depth: referenceTurnDepth ?? turnSearch.depth} : undefined);

const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const rawTransferCards = transfer ? readFileSync(inputPath!) : undefined;
const releasedCardHash = rawTransferCards && digest(rawTransferCards);
if (transfer && releasedCardHash !== 'cf01c36250363921fb626fca659a0e3b153086955987696acb964f55d4c2ca06') {
  throw Error('V0.33 transfer requires the released card file from 8885254.');
}
const cards = rawTransferCards
  ? loadCards(JSON.stringify([...JSON.parse(rawTransferCards.toString('utf8')), ...PIRATE_CARDS, ...PIRATE_TOKENS]), 'v0.33.0.json')
  : loadBundledCards();
if (transfer && cards.hash !== '18eeb6660284390aec13f5f66ab4993b5c2f62ce50384da1a830a849a28d520b') {
  throw Error('V0.33 transfer catalog differs from the verified research fingerprint.');
}
const fixture = ledgerPath ? readFileSync(ledgerPath) : undefined;
if (fixture && basename(ledgerPath) !== cards.hash + '.t032-v2.json') {
  throw Error('Source ledger filename does not match bundled card hash.');
}
const source: Ledger | undefined = fixture ? JSON.parse(fixture.toString('utf8')) : undefined;
if (source && source.protocol !== protocol) throw Error('Source engine revision mismatch.');
const settings = settingsFrom(source?.settings ?? defaults);
const ownProfessions = professions.filter(hero =>
  (!ownHero || ownHero === hero) && (!ownHeroes || ownHeroes.includes(hero)) && hero !== excludeOwnHero);
const eligibleOwnStrategies = (hero: HeroClass) => strategies.filter(own =>
  (!ownStrategies || ownStrategies.includes(own)) && (!ownDecks || ownDecks.some(([owner, style]) => owner === hero && style === own)));
const eligibleOpponentHeroes = professions.filter(hero => !opponentHeroes || opponentHeroes.includes(hero));
const eligibleOpponentStrategies = strategies.filter(style => !opponentStrategies || opponentStrategies.includes(style));
const cells = ownProfessions.flatMap(hero => {
  const index = professions.indexOf(hero);
  const opponents = balancedAllClassPairs || evidenceScale !== undefined || opponentHeroes
    ? eligibleOpponentHeroes : [professions[(index + 1) % professions.length]];
  return opponents.flatMap(opponent => eligibleOwnStrategies(hero).flatMap(own => eligibleOpponentStrategies.map(their => {
    const key = `${hero}:${own}:${opponent}:${their}`;
    const strength = source ? source.cells[key]?.models[0] : 0;
    if (!Number.isFinite(strength)) throw Error(`Missing saved lead model: ${key}`);
    const deck = strategicDeck(cards.catalog, hero, styles[own], settings.seed);
    validateDeck(deck, cards.catalog);
    const restoredDeck = experiment === 'deck' ? source!.cells[key].deck : undefined;
    if (restoredDeck) validateDeck(restoredDeck, cards.catalog);
    return {...{key, ...(currentPortfolio && {hero}), opponent, own, their, strength: strength!, deck}, ...(restoredDeck && {restoredDeck})};
  })));
}).filter(cell => ((experiment !== 'gate' && evidenceScale === undefined) || cell.strength !== 0) && (!(mulligan || pressure || aggroFace) || cell.own === 'aggro')
  && (!rolloutControlBody || cell.own === 'control'));
if (!cells.length) throw Error('Comparison has no eligible fixtures.');
const expectedCoverage = ownProfessions.reduce((size, hero) => size + eligibleOwnStrategies(hero).length, 0)
  * eligibleOpponentHeroes.length * eligibleOpponentStrategies.length;
if (balancedAllClassPairs && cells.length !== expectedCoverage) {
  throw Error('Coverage comparison requires every class and strategy fixture.');
}

const plan = {
  revision: prune ? 4 : openingReply && 'distinctBoard' in openingReply ? 2 : 1, engine: protocol, cardVersion: cards.version, cardHash: cards.hash,
  mode: reply ? experiment : experiment === 'gate' ? 'evidence-gate-vs-restored'
    : experiment === 'deck' ? 'restored-deck-vs-original-deck'
    : source ? 'restored-vs-original' : 'original-reproduction',
  ledgerHash: fixture ? digest(fixture) : null,
  ...(transfer && {releasedCardHash, startingStrength: 0}),
  seed: settings.seed,
  seedOrdinalStart: replySeed ?? (experiment === 'gate' ? 0xa0000000 : experiment === 'deck' ? 0xb0000000
    : source ? 0x90000000 : 0x80000000),
  nodes: reply && !nativeNodes ? 16 : settings.nodes,
  ...(candidateBudget !== undefined && {candidateBudget}),
  ...(opponentNodes !== undefined && {opponentNodes}),
  ...(turnSearch && {openingSearch: turnSearch}),
  ...(referenceTurnDepth !== undefined && {referenceTurnDepth}),
  ...(referenceTurnNodes !== undefined && {referenceTurnNodes}),
  ...(traceActions && {traceActions}),
  ...(minCpuSaving !== undefined && {minCpuSaving}),
  ...(referenceSearch && {referenceSearch}),
  ...(referenceHorizon !== undefined && {referenceHorizon}),
  ...(referenceIntegratedOpening && {referenceIntegratedOpening: true}),
  ...(minScoreGain !== undefined && {minScoreGain}),
  ...(maxCpuIncrease !== undefined && {maxCpuIncrease}),
  ...(timed && {timingOrder: 'balanced-by-seat-and-group'}),
  ...(ownHero && {ownHero}),
  ...(ownHeroes && {ownHeroes}),
  ...(ownDecks && {ownDecks}),
  ...(excludeOwnHero && {excludeOwnHero}),
  ...(ownStrategies && {ownStrategies}),
  ...(opponentStrategies && {opponentStrategies}),
  ...(opponentHeroes && {opponentHeroes}),
  ...(currentPortfolio && {currentPortfolio: {pirate: scheduledBoardDecks, boardTriggers: boardTriggerDecks}}),
  ...(reseedOwnDeck && {ownDeckSampling: {kind: 'strategic-seed-xor', salt: 0xad99db9a}}),
  ...(horizon !== undefined && {openingHorizon: horizon}),
  ...(pressure && {openingPressure: true}),
  ...(coin && {openingCoinFollowup: true}),
  ...(evidenceScale !== undefined && {aggroEvidenceScale: evidenceScale}),
  ...(confidence && {confidentResponse: true, referenceAggroEvidenceScale: evidenceScale,
    ...(referenceDecks && {referenceUsesPublicDeckEvidence: true})}),
  ...(cheapMinions && {cheapMinionEvidenceOnly: true}),
  ...(faceThrough !== undefined && {faceEvidenceThroughTurn: faceThrough}),
  ...(center && {centerOpponentEvidence: true, referenceCheapMinionEvidenceOnly: true}),
  ...(forecast && {forecastRemoval: true, sameVisibleReplyReference: true}),
  ...(oracle && {diagnosticOpponentLabel: true}),
  ...(tradeCounterfactual && {diagnosticTradeInsteadOfFace: true}),
  ...(faceCounterfactual && {diagnosticFaceInsteadOfTrade: true}),
  ...(aggroFace && {aggroOpeningFace: true}),
  ...(inferredBigFace && {faceOnlyAgainstInferredBig: true, referenceUsesPublicDeckEvidence: true}),
  ...(bigTop && {faceWhenBigRanksFirst: true}),
  ...(passEvidence && {openingPassEvidence: true, referenceUsesPublicDeckEvidence: true}),
  ...(passFaceOnly && {openingPassFaceOnly: true}),
  ...(rollout && {openingRollout: rolloutRule ?? "probe"}),
  ...(variantOpponents && {opponentDeckVariant: {replacements: 3, sameKind: true, maxCostChange: 1}}),
  ...(referenceDecks && {publicReferenceDecks: {seed: 638, ordinal: 0x02000000, decksPerType: 24, smoothing: .5}}),
  ...(rankVersion !== undefined && {openingRankVersion: rankVersion}),
  ...(openingReply && {openingReply}),
  ...(balanced && {openingBalancedBeam: true}),
  ...(prune && {openingPruneOptions: true}),
  ...(roots && {openingPruneRoots: true}),
  ...(tradeFirst && {openingTradeFirst: true}),
  ...(retainStronger && {retainStrongerTwo: true}),
  ...(openingCurveMulligan && {openingCurveMulligan}),
  ...(openingStrategyGates && {openingStrategyGates}),
  ...(openingWeight && {openingWeight}),
  ...(mulligan && (spareTwo ? {replaceSpareTwo: true} : {seekOpeningMinion: true})),
  groups: cells.length * (repetitions ?? (experiment === 'gate' ? Math.ceil(1152 / cells.length)
    : experiment === 'deck' ? 4 : source ? 32 : 1)), effect: .02, alpha: iidAttempt === undefined ? .05 : independentAttemptAlpha(iidAttempt),
  ...(iidAttempt !== undefined && {fixtureSampler: balancedAllClassPairs ? 'balanced-rotation-v1' : 'uniform-sha256-v1', confidence: betting ? 'paired-fixed-betting' : 'paired-empirical-bernstein', iidAttempt}),
  coverage: cells.map(cell => cell.key), inputs: digest(JSON.stringify(cells)),
};
type Group = {
  fixture: string; seed: number; delta: number | null; cpuMicros: number;
  reused?: number;
  reusedOpeningResults?: number;
  examined?: number;
  switches?: number;
  gains?: number;
  tradeDelta?: number;
  baselineCpuMicros?: number;
  candidateCpuMicros?: number;
  actionTraceMismatches?: number;
  retainedOpeningPlans?: {matched: number; improved: number};
  rolloutSeats?: Array<{choice: NonNullable<GameResult['rollout']>; delta: number | null}>;
  forcedTrades?: number;
  forcedWins?: number;
  forcedLosses?: number;
  firstForcedTrade?: GameResult['forcedTrade'];
  changedDeckSlots?: number;
  ownDeckHash?: string;
  confidentDecisions?: number;
  classifierBigPairs?: number;
  classifierBigBaselineHits?: number;
  classifierBigCandidateHits?: number;
  classifierPairs?: number;
  classifierBaselineHits?: number;
  classifierCandidateHits?: number;
  classifierBaselineLogLoss?: number;
  classifierCandidateLogLoss?: number;
  openingMinionDelta?: number;
  openingMinionDeltaOnPlay?: number;
  changedMulligans?: number;
  differences: number; differencesWithChangedScore: number;
  firstDifference?: NonNullable<ReturnType<typeof runGame>['change']>;
};
const checkpoint: {plan: typeof plan; rows: Group[]} = existsSync(checkpointPath)
  ? JSON.parse(readFileSync(checkpointPath, 'utf8'))
  : {plan, rows: []};
if (JSON.stringify(checkpoint.plan) !== JSON.stringify(plan) || checkpoint.rows.length > plan.groups) {
  throw Error('Comparison conditions changed. Use a separate checkpoint.');
}

const workerCount = Number(process.env.T032_COMPARISON_WORKERS ?? 4);
if (!Number.isInteger(workerCount) || workerCount < 1 || workerCount > 4) {
  throw Error('T032_COMPARISON_WORKERS must be an integer from 1 to 4.');
}
const workers = Array.from({length: workerCount}, () => new Worker(new URL('./game.ts', import.meta.url), {
  workerData: cards.catalog,
}));
const execute = (worker: Worker, work: GameWork) => new Promise<GameResult[]>((resolve, reject) => {
  const exited = (code: number) => reject(Error(`Comparison worker exited: ${code}`));
  worker.once('exit', exited);
  worker.once('error', reject);
  worker.once('message', reply => {
    worker.off('exit', exited);
    worker.off('error', reject);
    if (Array.isArray(reply)) resolve(reply);
    else reject(Error(reply.error));
  });
  worker.postMessage(work);
});

const deckEvidence = new Map<HeroClass,PublicDeckEvidence>();
if(referenceDecks)for(const hero of new Set(cells.map(cell=>cell.opponent))){
  const counts = new Map<Strategy,Map<string,number>>();
  const allCards = new Set<string>();
  for(const strategy of strategies){
    const count = new Map<string,number>();
    for(let sample=0;sample<24;sample++){
      const seed=(638+Math.imul(0x02000000+sample,0x9e3779b1))>>>0;
      for(const id of strategicDeck(cards.catalog,hero,styles[strategy],seed).cards){
        count.set(id,(count.get(id)??0)+1);
        allCards.add(id);
      }
    }
    counts.set(strategy,count);
  }
  const total = 24*30 + .5*allCards.size;
  deckEvidence.set(hero,Object.fromEntries([...allCards].map(id=>[
    id, Object.fromEntries(strategies.map(key=>[key,Math.log(((counts.get(key)?.get(id)??0)+.5)/total)])) as Record<Strategy,number>,
  ])));
}

const end = Math.min(plan.groups, checkpoint.rows.length + batch);
function opponentDeck(hero: HeroClass, their: Strategy, seed: number) {
  const original = strategicDeck(cards.catalog,hero,styles[their],seed);
  if(!variantOpponents)return {deck: original, changed:0};
  const pool=deckCards(cards.catalog,hero);
  let deck=original, changed=0;
  for(let index=0;index<3;index++){
    const slot=(seed+index*7)%deck.cards.length;
    const prior=cards.catalog[deck.cards[slot]];
    const next=pool.filter(card=>card.id!==prior.id&&card.kind===prior.kind&&Math.abs(card.cost-prior.cost)<=1);
    for(let offset=0;offset<next.length;offset++){
      const pick=next[(seed+index*13+offset)%next.length];
      const candidate={...deck,cards:deck.cards.with(slot,pick.id)};
      try {validateDeck(candidate,cards.catalog);} catch {continue;}
      deck=candidate;
      changed++;
      break;
    }
  }
  return {deck,changed};
}
async function group(index: number, worker: Worker): Promise<Group> {
  const seed = (plan.seed + Math.imul(plan.seedOrdinalStart + index, 0x9e3779b1)) >>> 0;
  const cell = cells[iidAttempt === undefined || balancedAllClassPairs ? index % cells.length : uniformFixtureIndex(seed, cells.length)];
  const opponent = opponentDeck(cell.opponent, cell.their, seed);
  const own = plan.ownDeckSampling
    ? strategicDeck(cards.catalog, cell.deck.heroClass, styles[cell.own], (seed ^ plan.ownDeckSampling.salt) >>> 0)
    : cell.deck;
  const decks = [own, opponent.deck] as const;
  const specialization = currentPortfolio ? portfolioSearch(cell.deck.heroClass, cell.own) : {};
  const baselineSearch = referenceTurnSearch && {...referenceTurnSearch, ...specialization};
  const candidateSearch = turnSearch && {...turnSearch, ...specialization};
  const same = !!source && (experiment === 'policy' ? cell.strength === 0 : experiment === 'deck'
    && JSON.stringify(cell.deck) === JSON.stringify(cell.restoredDeck));
  const jobs = ([0, 1] as const).flatMap(seat => {
    const job = {decks: [...decks] as GameJob['decks'], own: cell.own, seed, seat, nodes: plan.nodes, traceActions,
      ...(opponentNodes !== undefined && {opponentNodes})};
    const referenceStrength = experiment === 'gate' || reply ? cell.strength : 0;
    const baseline = {...job, strength: referenceStrength, trace: false,
      ...(baselineSearch && {
        openingSearch: baselineSearch, openingHorizon: referenceHorizon ?? horizon,
        openingPruneRoots: roots, openingPruneOptions: prune, openingBalancedBeam: balanced,
      }),
      ...(referenceIntegratedOpening && {openingCurveMulligan: true, openingStrategyGates}),
      trackTrades, trackOpeningEvidence: evidenceScale !== undefined, trackOpeningMinion,
      aggroEvidenceScale: confidence ? evidenceScale : undefined, cheapMinionEvidenceOnly: center,
      publicDeckEvidence: confidence || forecast || inferredBigFace || passEvidence ? deckEvidence.get(cell.opponent) : undefined,
      openingReply: forecast ? openingReply : undefined};
    const candidate = {...job,
      openingRollout: rollout ? rolloutRule ?? "probe" as const : undefined,
      ...(candidateBudget !== undefined && {nodes: candidateBudget, opponentNodes: opponentNodes ?? plan.nodes}),
      decks: [cell.restoredDeck ?? own, decks[1]] as GameJob['decks'],
      strength: experiment === 'deck' ? 0 : cell.strength, trace: experiment !== 'deck',
      publicDeckEvidence: deckEvidence.get(cell.opponent), forecastRemoval: forecast, openingPassEvidence: passEvidence, openingPassFaceOnly: passFaceOnly,
      diagnosticOpponentType: oracle ? cell.their : undefined, diagnosticTradeInsteadOfFace: tradeCounterfactual, diagnosticFaceInsteadOfTrade: faceCounterfactual, faceOnlyAgainstInferredBig: inferredBigFace, faceWhenBigRanksFirst: bigTop,
      openingReply, openingBalancedBeam: balanced, openingPruneOptions: prune, openingPruneRoots: roots, openingTradeFirst: tradeFirst, openingHorizon: horizon, openingSearch: candidateSearch, openingPressure: pressure, openingRankVersion: rankVersion, openingCoinFollowup: coin, trackTrades,
      trackOpeningEvidence: evidenceScale !== undefined, aggroEvidenceScale: evidenceScale, confidentResponse: confidence, cheapMinionEvidenceOnly: cheapMinions, faceEvidenceThroughTurn: faceThrough, centerOpponentEvidence: center, trackOpeningMinion, openingCurveMulligan, openingStrategyGates, openingWeight, seekOpeningMinion: mulligan && !spareTwo, replaceSpareTwo: spareTwo, retainStrongerTwo: retainStronger, evidenceGate: experiment === 'gate', referenceStrength,
    };
    return same ? [baseline] : [baseline, candidate];
  });
  let scores: Array<{baseline: GameResult; candidate: GameResult}>;
  if(reuseMatchedOpening){
    const [a,b,c,d] = await execute(worker,{openingPairs:[[jobs[0],jobs[1]],[jobs[2],jobs[3]]]});
    scores = [{baseline:a,candidate:b},{baseline:c,candidate:d}];
  }else if(tradeCounterfactual||faceCounterfactual||rollout){
    const candidates = await execute(worker, [jobs[1],jobs[3]]);
    // These diagnostics change at most one action. With no intervention the
    // candidate ran the exact baseline policy on the same game seed.
    const changedAction = (candidate: GameResult) => candidate.forcedTrade || candidate.rollout?.applied;
    const changed = candidates.flatMap((candidate,index)=>changedAction(candidate)?[jobs[2*index]]:[]);
    const baselines = changed.length ? await execute(worker, changed) : [];
    let nextBaseline = 0;
    scores = candidates.map(candidate=>({
      candidate, baseline: changedAction(candidate) ? baselines[nextBaseline++] : candidate,
    }));
  }else{
    // Both policies run first once per group, with the seat alternating across groups.
    const order = !timed || same ? undefined : index % 2 ? [1, 0, 2, 3] : [0, 1, 3, 2];
    const measured = await execute(worker, order ? order.map(slot => jobs[slot]) : jobs);
    const results = order ? order.map(slot => measured[slot]) : measured;
    const [a, b, c, d] = same ? [results[0], results[0], results[1], results[1]] : results;
    scores = [{baseline:a,candidate:b},{baseline:c,candidate:d}];
  }
  const [{baseline:a,candidate:b},{baseline:c,candidate:d}] = scores;
  const reusedOpeningResults = scores.filter(({candidate})=>candidate.reusedOpeningResult).length;
  const reused = scores.filter(({baseline,candidate})=>baseline===candidate).length + reusedOpeningResults;
  const classified = scores.filter(({baseline,candidate})=>baseline.openingEvidenceShares&&candidate.openingEvidenceShares);
  const isCorrect = (p: NonNullable<GameResult['openingEvidenceShares']>) =>
    strategies.reduce((best, strategy)=>p[best]>=p[strategy]?best:strategy) === cell.their;
  const valid = scores.every(({baseline, candidate}) => !baseline.truncated && !candidate.truncated);
  return {
    fixture: cell.key, seed, reused,
    ...(reuseMatchedOpening && {reusedOpeningResults}),
    ...(rollout && {rolloutSeats: scores.flatMap(({baseline,candidate})=>candidate.rollout ? [{
      choice: candidate.rollout,
      delta: baseline.truncated||candidate.truncated ? null : candidate.score-baseline.score,
    }] : [])}),
    ...((tradeCounterfactual || faceCounterfactual) && {
      forcedTrades: scores.filter(({candidate})=>candidate.forcedTrade).length,
      forcedWins: scores.filter(({baseline,candidate})=>candidate.forcedTrade&&candidate.score>baseline.score).length,
      forcedLosses: scores.filter(({baseline,candidate})=>candidate.forcedTrade&&candidate.score<baseline.score).length,
      firstForcedTrade: scores.find(({candidate})=>candidate.forcedTrade)?.candidate.forcedTrade,
    }),
    ...(variantOpponents && {changedDeckSlots: opponent.changed}),
    ...(reseedOwnDeck && {ownDeckHash: digest(JSON.stringify(own.cards.toSorted()))}),
    delta: valid ? scores.reduce((sum, {baseline, candidate}) => sum + candidate.score - baseline.score, 0) / 2 : null,
    cpuMicros: scores.reduce((sum, {baseline, candidate}) => sum + baseline.cpuMicros + (baseline===candidate ? 0 : candidate.cpuMicros), 0),
    ...((candidateBudget !== undefined || turnSearch) && {
      baselineCpuMicros: a.cpuMicros + c.cpuMicros,
      candidateCpuMicros: b.cpuMicros + d.cpuMicros,
    }),
    ...(confidence && {confidentDecisions: (b.confidentDecisions??0)+(d.confidentDecisions??0)}),
    ...(evidenceScale !== undefined && {
      classifierPairs: classified.length,
      ...(passEvidence && cell.their==='big' && {
        classifierBigPairs: classified.length,
        classifierBigBaselineHits: classified.filter(({baseline})=>isCorrect(baseline.openingEvidenceShares!)).length,
        classifierBigCandidateHits: classified.filter(({candidate})=>isCorrect(candidate.openingEvidenceShares!)).length,
      }),
      classifierBaselineHits: classified.filter(({baseline})=>isCorrect(baseline.openingEvidenceShares!)).length,
      classifierCandidateHits: classified.filter(({candidate})=>isCorrect(candidate.openingEvidenceShares!)).length,
      ...(evidenceScale === .75 && {
        classifierBaselineLogLoss: classified.reduce((sum,{baseline})=>sum-Math.log(baseline.openingEvidenceShares![cell.their]),0),
        classifierCandidateLogLoss: classified.reduce((sum,{candidate})=>sum-Math.log(candidate.openingEvidenceShares![cell.their]),0),
      }),
    }),
    ...(trackOpeningMinion && {
      openingMinionDelta: scores.reduce((sum, {baseline, candidate}) =>
        sum + Number(candidate.firstTurnMinion) - Number(baseline.firstTurnMinion), 0) / 2,
      openingMinionDeltaOnPlay: Number(b.firstTurnMinion) - Number(a.firstTurnMinion),
      changedMulligans: scores.filter(({candidate}) => candidate.changedMulligan).length,
    }),
    ...(reply && {
      ...(trackTrades && {tradeDelta: scores.reduce((sum, {baseline, candidate}) =>
        sum + (candidate.earlyTrades ?? 0) - (baseline.earlyTrades ?? 0), 0) / 2}),
      examined: scores.reduce((sum, {candidate}) => sum + (candidate.opening?.examined ?? 0), 0),
      switches: scores.reduce((sum, {candidate}) => sum + (candidate.opening?.changed ?? 0), 0),
      gains: scores.reduce((sum, {candidate}) => sum + (candidate.opening?.gains ?? 0), 0),
    }),
    ...(traceActions && {actionTraceMismatches: scores.filter(({baseline, candidate}) =>
      !baseline.actionHash || baseline.actionHash !== candidate.actionHash).length}),
    ...(candidateSearch?.carryOpeningPlan && {retainedOpeningPlans: {
      matched: (b.retainedOpeningPlans?.matched ?? 0) + (d.retainedOpeningPlans?.matched ?? 0),
      improved: (b.retainedOpeningPlans?.improved ?? 0) + (d.retainedOpeningPlans?.improved ?? 0),
    }}),
    differences: scores.filter(({candidate}) => candidate.change).length,
    differencesWithChangedScore: scores.filter(({baseline, candidate}) =>
      candidate.change && !baseline.truncated && !candidate.truncated && baseline.score !== candidate.score).length,
    firstDifference: scores.find(({candidate}) => candidate.change)?.candidate.change,
  };
}
try {
  const flushEvery = workers.length * 4;
  for (let start = checkpoint.rows.length; start < end; start += flushEvery) {
    const stop = Math.min(start + flushEvery, end);
    const rows: Group[] = Array(stop - start);
    let next = start;
    await Promise.all(workers.map(async worker => {
      while (next < stop) {
        const index = next++;
        rows[index - start] = await group(index, worker);
      }
    }));
    checkpoint.rows.push(...rows);
    atomicJson(checkpointPath, checkpoint);
  }
} finally {
  await Promise.all(workers.map(worker => worker.terminate()));
}

const {rows} = checkpoint;
const valid = rows.flatMap(row => row.delta === null ? [] : [row.delta]);
const complete = rows.length === plan.groups;
const delta = complete && valid.length === plan.groups
  ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
const error = Math.sqrt(2 * Math.log(2 / plan.alpha) / plan.groups);
const interval = delta === null ? null : iidAttempt === undefined
  ? [Math.max(-1, delta - error), Math.min(1, delta + error)] : betting ? pairedBetting(valid, plan.alpha) : pairedBernstein(valid, plan.alpha);
const reportInterval = Boolean(source) || iidAttempt !== undefined;
const reused = rows.reduce((sum, row) => sum + (row.reused ?? 0), 0);
const reusedOpeningResults = rows.reduce((sum,row)=>sum+(row.reusedOpeningResults??0),0);
const actionTraceMismatches = rows.reduce((sum, row) => sum + (row.actionTraceMismatches ?? 0), 0);
const cpuSaving = (minCpuSaving !== undefined || maxCpuIncrease !== undefined || minScoreGain !== undefined) && interval !== null
  ? pairedCpuSaving(rows.map(row => [row.baselineCpuMicros!, row.candidateCpuMicros!])) : null;
const meetsCostGoal = minCpuSaving === undefined || !cpuSaving || !interval ? null
  : interval[0] > -plan.effect && cpuSaving.interval[0] > minCpuSaving
    && cpuSaving.halves.every(saving => saving >= minCpuSaving)
    && (!traceActions || actionTraceMismatches === 0);
const meetsIntegratedGoal = minScoreGain === undefined || minCpuSaving === undefined || !cpuSaving || !interval ? null
  : interval[0] > minScoreGain && cpuSaving.interval[0] > minCpuSaving
    && cpuSaving.halves.every(saving => saving >= minCpuSaving);
const meetsStrengthGoal = maxCpuIncrease === undefined || !cpuSaving || !interval ? null
  : interval[0] > (minScoreGain ?? plan.effect) && cpuSaving.interval[0] > -maxCpuIncrease
    && cpuSaving.halves.every(saving => saving >= -maxCpuIncrease);
console.log(JSON.stringify({
  mode: plan.mode, engine: plan.engine, cardHash: plan.cardHash, fixtures: cells.length,
  newGames: rows.length * 4 - reused, reused, validGroups: valid.length, plannedGroups: plan.groups,
  ...(reusedOpeningResults > 0 && {reusedOpeningResults}),
  cpuSeconds: rows.reduce((sum, row) => sum + row.cpuMicros, 0) / 1e6,
  ...((candidateBudget !== undefined || turnSearch) && {
    baselineCpuSeconds: rows.reduce((sum,row)=>sum+(row.baselineCpuMicros??0),0)/1e6,
    candidateCpuSeconds: rows.reduce((sum,row)=>sum+(row.candidateCpuMicros??0),0)/1e6,
  }),
  ...(traceActions && {actionTraceMismatches}),
  ...(turnSearch?.carryOpeningPlan && {retainedOpeningPlans: rows.reduce((total, row) => ({
    matched: total.matched + (row.retainedOpeningPlans?.matched ?? 0),
    improved: total.improved + (row.retainedOpeningPlans?.improved ?? 0),
  }), {matched: 0, improved: 0})}),
  ...(minCpuSaving !== undefined && minScoreGain === undefined && {cpuSaving, meetsCostGoal}),
  ...(minCpuSaving !== undefined && minScoreGain !== undefined && {cpuSaving, meetsIntegratedGoal}),
  ...(maxCpuIncrease !== undefined && {cpuSaving, meetsStrengthGoal}),
  ...(minScoreGain !== undefined && minCpuSaving === undefined && maxCpuIncrease === undefined && {
    cpuSaving, meetsScoreGain: interval ? interval[0] > minScoreGain : null,
  }),
  ...((tradeCounterfactual || faceCounterfactual) && {
    forcedTrades: rows.reduce((sum,row)=>sum+(row.forcedTrades??0),0),
    forcedWins: rows.reduce((sum,row)=>sum+(row.forcedWins??0),0),
    forcedLosses: rows.reduce((sum,row)=>sum+(row.forcedLosses??0),0),
  }),
  ...(rollout && {
    eligibleSeats: rows.reduce((sum,row)=>sum+(row.rolloutSeats?.length??0),0),
    appliedSeats: rows.flatMap(row=>row.rolloutSeats??[]).filter(seat=>seat.choice.applied).length,
  }),
  ...(variantOpponents && {changedDeckSlots: rows.reduce((sum,row)=>sum+(row.changedDeckSlots??0),0)}),
  ...(confidence && {confidentDecisions: rows.reduce((sum,row)=>sum+(row.confidentDecisions??0),0)}),
  ...(passEvidence && {
    classifierBigPairs: rows.reduce((sum,row)=>sum+(row.classifierBigPairs??0),0),
    classifierBigBaselineHits: rows.reduce((sum,row)=>sum+(row.classifierBigBaselineHits??0),0),
    classifierBigCandidateHits: rows.reduce((sum,row)=>sum+(row.classifierBigCandidateHits??0),0),
  }),
  ...(evidenceScale !== undefined && {
    classifierPairs: rows.reduce((sum,row)=>sum+(row.classifierPairs??0),0),
    classifierBaselineHits: rows.reduce((sum,row)=>sum+(row.classifierBaselineHits??0),0),
    classifierCandidateHits: rows.reduce((sum,row)=>sum+(row.classifierCandidateHits??0),0),
    ...(evidenceScale === .75 && {
      classifierBaselineLogLoss: rows.reduce((sum,row)=>sum+(row.classifierBaselineLogLoss??0),0)
        / rows.reduce((sum,row)=>sum+(row.classifierPairs??0),0),
      classifierCandidateLogLoss: rows.reduce((sum,row)=>sum+(row.classifierCandidateLogLoss??0),0)
        / rows.reduce((sum,row)=>sum+(row.classifierPairs??0),0),
    }),
  }),
  ...(trackOpeningMinion && {
    firstTurnMinionDelta: rows.reduce((sum, row) => sum + (row.openingMinionDelta ?? 0), 0) / rows.length,
    firstTurnMinionDeltaOnPlay: rows.reduce((sum, row) => sum + (row.openingMinionDeltaOnPlay ?? 0), 0) / rows.length,
    changedMulligans: rows.reduce((sum, row) => sum + (row.changedMulligans ?? 0), 0),
  }),
  ...(reply && {
    ...(trackTrades && {meanTradeDelta: rows.reduce((sum, row) => sum + (row.tradeDelta ?? 0), 0) / rows.length}),
    examined: rows.reduce((sum, row) => sum + (row.examined ?? 0), 0),
    switches: rows.reduce((sum, row) => sum + (row.switches ?? 0), 0),
    gains: rows.reduce((sum, row) => sum + (row.gains ?? 0), 0),
  }),
  ...((!reply || pressure || rankVersion !== undefined || center || oracle) && {
    differences: rows.reduce((sum, row) => sum + row.differences, 0),
    differencesWithChangedScore: rows.reduce((sum, row) => sum + row.differencesWithChangedScore, 0),
  }),
  ...(iidAttempt !== undefined && {alpha: plan.alpha, sampledFixtures: new Set(rows.map(row=>row.fixture)).size}),
  delta, interval: reportInterval ? interval : null,
  improved: reportInterval && interval && !oracle && (!rollout || !!rolloutRule) && !tradeCounterfactual && (!faceCounterfactual || aggroFace) && !inferredBigFace ? interval[0] > plan.effect : null,
}, null, 2));
