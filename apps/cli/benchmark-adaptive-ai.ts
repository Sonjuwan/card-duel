import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createCatalog, strategicDeck } from '../../packages/engine/src/index.ts';
import { aiCatalogHash } from '../server/ai-profile-store.ts';
import { CardStore } from '../server/card-store.ts';
import { adaptiveMatch, strategies, styles } from './adaptive-policy.ts';
import type { Strategy } from './adaptive-policy.ts';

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

const games = ([0,1] as const).flatMap(seat => [adaptiveMatch(catalog,decks,ownStrategy,seed,seat,0),adaptiveMatch(catalog,decks,ownStrategy,seed,seat,1,true)]);
console.log(JSON.stringify({
  experiment: 'adaptive-ai-smoke', cardFile: values.cards ?? 'active', catalogHash, seed,
  ownStrategy, fixtureOpponent: opponentStrategy, games,
  usablePairs: games.every(game => !game.truncated) ? 2 : 0,
  scoreDelta: games.some(game => game.truncated) ? null
    : (games[1].score + games[3].score - games[0].score - games[2].score) / 2,
},null,2));
