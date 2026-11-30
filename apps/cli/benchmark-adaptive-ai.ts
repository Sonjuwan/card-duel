import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createCatalog, DEFAULT_BOT_WEIGHTS, rankBotActions, strategicDeck } from '../../packages/engine/src/index.ts';
import type { BotWeights, DeckStyle, PlayerId } from '../../packages/engine/src/index.ts';
import { cardRoles } from '../../packages/engine/src/deck-strategies.ts';
import { aiCatalogHash } from '../server/ai-profile-store.ts';
import { CardStore } from '../server/card-store.ts';
import { playConfiguredTrainingMatch } from './ai-training-match.ts';

const strategies = ['aggro', 'midrange', 'control', 'big'] as const;
type Strategy = typeof strategies[number];

const styles: Record<Strategy, DeckStyle> = {
  aggro: 'aggression', midrange: 'practice', control: 'control', big: 'legendary',
};

// Starting policies for the experiment. Deck lists and card IDs are input data.
const ownPlan: Record<Strategy, Partial<BotWeights>> = {
  aggro: { face: 1.5, pressure: 1.25 },
  midrange: { initiative: 1.2, trade: 1.2 },
  control: { hand: 1.2, fatigue: 1.2 },
  big: { handQuality: 1.3, lowHealth: 1.15 },
};
const response: Record<Strategy, Partial<BotWeights>> = {
  aggro: { criticalHealth: 1.35, trade: 1.3, face: .75 },
  midrange: { initiative: 1.15, trade: 1.15 },
  control: { hand: 1.2, face: 1.2 },
  big: { face: 1.35, pressure: 1.2 },
};

const { values } = parseArgs({options:{
  cards: {type:'string'},
  strategy: {type:'string',default:'midrange'},
  opponent: {type:'string',default:'aggro'},
  seed: {type:'string',default:'638'},
}});

function parseStrategy(input: string): Strategy {
  const strategy = strategies.find(item => item === input);
  if (!strategy) throw new Error('Strategy must be aggro, midrange, control or big');
  return strategy;
}

const ownStrategy = parseStrategy(values.strategy);
const opponentStrategy = parseStrategy(values.opponent);
const seed = Number(values.seed);
if (!/^\d+$/.test(values.seed) || !Number.isInteger(seed) || seed > 0xffffffff) {
  throw new Error('Seed must be an unsigned 32-bit integer');
}

const catalog = values.cards ? createCatalog(JSON.parse(readFileSync(values.cards, 'utf8'))) : new CardStore().read().catalog;
const catalogHash = aiCatalogHash(catalog);
const decks = [
  strategicDeck(catalog,'mage',styles[ownStrategy],seed),
  strategicDeck(catalog,'hunter',styles[opponentStrategy],seed),
] as const;

function compare(candidateSeat: PlayerId, adaptive: boolean) {
  const evidence: Record<Strategy, number> = { aggro: 1, midrange: 1, control: 1, big: 1 };
  const probabilities = () => {
    const sum = strategies.reduce((total, key) => total + evidence[key], 0);
    return Object.fromEntries(strategies.map(key => [key, evidence[key] / sum])) as Record<Strategy, number>;
  };
  const rank: typeof rankBotActions = (view, cards, actor, level, options) => {
    const estimated = probabilities();
    const weights: BotWeights = { ...DEFAULT_BOT_WEIGHTS };
    for (const key of Object.keys(weights) as Array<keyof BotWeights>) {
      const adjustment = adaptive ? strategies.reduce((sum, strategy) =>
        sum + estimated[strategy] * (response[strategy][key] ?? 1), 0) : 1;
      weights[key] *= (ownPlan[ownStrategy][key] ?? 1) * adjustment;
    }
    return rankBotActions(view, cards, actor, level, {...options, weights});
  };
  const seating = candidateSeat === 0 ? [decks[0], decks[1]] as const : [decks[1], decks[0]] as const;
  const result = playConfiguredTrainingMatch(catalog,[...seating],{
    seed, classes: [seating[0].heroClass,seating[1].heroClass], styles: [false,false],
    firstPlayer: 0, candidateSeat, candidate: DEFAULT_BOT_WEIGHTS, opponent: DEFAULT_BOT_WEIGHTS,
    nodes: 24, level: 6,
  },undefined,undefined,event => {
    // Play events may contain the identity of an unrevealed secret.
    if (event.owner === candidateSeat || event.kind !== 'play' || event.card.kind === 'secret') return;
    const { card } = event;
    const roles = cardRoles(card,catalog);
    evidence.aggro += (card.cost <= 2 ? .7 : 0) + Math.min(roles.reach,.8) * .4;
    evidence.midrange += card.kind === 'minion' && card.cost >= 3 && card.cost <= 5 ? .9 : 0;
    evidence.control += Math.min(roles.removal + roles.sustain,.9) * .8;
    evidence.big += card.kind === 'minion' && card.cost >= 6 ? 1 : 0;
    if (card.kind === 'spell' && card.effects?.some(effect => effect.kind === 'gainCrystal')) evidence.big += .8;
  },rank);
  return { candidateSeat, adaptive, ...result, opponentEvidenceShares: probabilities() };
}

const games = ([0,1] as const).flatMap(seat => [compare(seat,false),compare(seat,true)]);
console.log(JSON.stringify({
  experiment: 'adaptive-ai-smoke', cardFile: values.cards ?? 'active', catalogHash, seed,
  ownStrategy, fixtureOpponent: opponentStrategy, games,
  usablePairs: games.every(game => !game.truncated) ? 2 : 0,
  scoreDelta: games.some(game => game.truncated) ? null
    : (games[1].score + games[3].score - games[0].score - games[2].score) / 2,
},null,2));
