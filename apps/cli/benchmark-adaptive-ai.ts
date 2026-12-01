import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { strategicDeck } from '../../packages/engine/src/index.ts';
import { adaptiveMatch, strategies, styles } from './adaptive-policy.ts';
import { loadBundledCards, loadCards, parseProfession, professions } from './adaptive-lab/cards.ts';
import type { Strategy } from './adaptive-policy.ts';

const { values } = parseArgs({options:{
  cards: {type:'string'},
  hero: {type:'string'},
  'opponent-hero': {type:'string'},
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

const cards = values.cards ? loadCards(readFileSync(values.cards, 'utf8'), basename(values.cards)) : loadBundledCards();
const {catalog} = cards;
const ownHero = values.hero ? parseProfession(values.hero) : undefined;
const opponentHero = values['opponent-hero'] ? parseProfession(values['opponent-hero']) : undefined;
if (Boolean(ownHero) !== Boolean(opponentHero)) throw Error('--hero와 --opponent-hero를 함께 입력하세요.');
const fixtures = ownHero && opponentHero ? [[ownHero, opponentHero] as const]
  : professions.map((hero, index) => [hero, professions[(index + 1) % professions.length]] as const);

const results = fixtures.map(([hero, rival]) => {
  const decks = [strategicDeck(catalog, hero, styles[ownStrategy], seed),
    strategicDeck(catalog, rival, styles[opponentStrategy], seed)] as const;
  const games = ([0,1] as const).flatMap(seat => [
    adaptiveMatch(catalog, decks, ownStrategy, seed, seat, 0),
    adaptiveMatch(catalog, decks, ownStrategy, seed, seat, 1, true),
  ]);
  const usablePairs = games.every(game => !game.truncated) ? 2 : 0;
  return {hero, opponentHero:rival, decks, games, usablePairs, scoreDelta: usablePairs
    ? (games[1].score + games[3].score - games[0].score - games[2].score) / 2 : null};
});
console.log(JSON.stringify({
  experiment:'adaptive-ai-smoke', cardFile:cards.filename, cardVersion:cards.version, catalogHash:cards.hash,
  collectible:cards.count, seed, ownStrategy, fixtureOpponent:opponentStrategy, results,
},null,2));
