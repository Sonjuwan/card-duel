// Run against a separate implementation checkout using Node 24.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.argv[2]) throw new Error('Pass the path of the game checkout.');
const root = resolve(process.argv[2]);
const { createGame, createCatalog, applyAction } = await import(pathToFileURL(resolve(root, 'packages/engine/src/engine.ts')));
const active = JSON.parse(readFileSync(resolve(root, 'data/cards/active.json')));
const catalog = createCatalog(JSON.parse(readFileSync(resolve(root, 'data/cards', active.file))));
const seed = readFileSync(new URL('seed.json', import.meta.url));
assert.equal(createHash('sha256').update(seed).digest('hex'), 'bc9f56c9bca5c7331b3d466344a8098df94b830155f39425624fdb4e39ab74bf');
const storage = JSON.parse(seed).origins[0].localStorage;
function savedValue(key) {
  const entry = storage.find(item => item.name === 'runehall-dawn-playtest:' + key);
  return JSON.parse(entry.value);
}
const mage = savedValue('runehall-dawn-deck-1-adventure');
const warrior = savedValue('slot-1:card-duel-saved-decks')[0].deck;
const candidates = JSON.parse(readFileSync(new URL('../../cards/d085-text-candidates.json', import.meta.url))).candidates;
const ids = new Set(candidates.map(row => row.id));
assert.equal(ids.size, 78);
for (const [deck, expected] of [[warrior, ['reef_guard', 'reef_guard']], [mage, ['reef_guard', 'reef_guard', 'starlight_barrage', 'starlight_barrage']]]) {
  assert.equal(deck.cards.length, 30);
  assert.deepEqual(deck.cards.filter(id => ids.has(id)).sort(), expected);
}
function ready(cardId) {
  let game = createGame(catalog, [mage, warrior], { seed: 601, firstPlayer: 0, seats: [{ openingOrder: [cardId] }, {}] });
  for (const seat of [0, 1]) game = applyAction(game, seat, { type: 'mulligan', replace: [] });
  game.players[0].mana = 10;
  return game;
}
function place(game, seat, cardId) {
  const card = catalog[cardId];
  const minion = {
    cardId, instanceId: 'board-' + game.nextId++, attack: card.attack,
    health: card.health, maxHealth: card.health, attacksRemaining: 0
  };
  game.players[seat].board.push(minion);
  return minion;
}
function play(game, cardId) {
  const card = game.players[0].hand.find(item => item.cardId === cardId);
  return applyAction(game, 0, { type: 'playCard', instanceId: card.instanceId });
}
for (const [occupied, expectedTokens] of [[0, 1], [6, 0]]) {
  const game = ready('reef_guard');
  for (let i = 0; i < occupied; i++) place(game, 0, 'ogre');
  const board = play(game, 'reef_guard').players[0].board;
  const tokens = board.filter(minion => minion.cardId === 'reef_token');
  assert.equal(tokens.length, expectedTokens);
  assert.equal(board.length, occupied + 1 + expectedTokens);
  for (const token of tokens) assert.deepEqual([token.attack, token.health, catalog[token.cardId].tribe], [1, 1, 'murloc']);
  console.log('reef_guard', { occupied, tokens: tokens.length, board: board.length });
}
const missileCases = [
  { enemies: ['ogre'], power: 0, hits: [1, 1, 1], health: [4] },
  { enemies: ['ogre'], power: 1, hits: [2, 1, 1], health: [3] },
  { enemies: ['ogre'], power: 2, hits: [3, 1, 1], health: [2] },
  { enemies: [], power: 2, hits: [], health: [] },
  { enemies: ['reef_scout', 'ogre'], power: 0, hits: [1, 1, 1], health: [5] }
];
for (const scenario of missileCases) {
  const game = ready('starlight_barrage');
  const enemies = scenario.enemies.map(id => place(game, 1, id));
  for (let i = 0; i < scenario.power; i++) place(game, 0, 'cave_mage');
  const events = [];
  const card = game.players[0].hand.find(item => item.cardId === 'starlight_barrage');
  const end = applyAction(game, 0, { type: 'playCard', instanceId: card.instanceId }, {
    random: () => 0,
    visualEvent: event => events.push(event)
  });
  const damage = events.filter(event => event.kind === 'damage');
  assert.deepEqual(damage.map(event => event.amount), scenario.hits);
  assert.ok(damage.every(event => event.side === 1 && event.target.kind === 'minion'));
  assert.deepEqual(end.players[1].board.map(minion => minion.health), scenario.health);
  assert.equal(end.players[1].health, game.players[1].health);
  if (enemies.length === 2) {
    assert.deepEqual(damage.map(event => event.target.instanceId), [enemies[0].instanceId, enemies[1].instanceId, enemies[1].instanceId]);
  }
  console.log('starlight_barrage', { enemies: scenario.enemies, power: scenario.power, hits: scenario.hits });
}
