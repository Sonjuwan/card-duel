import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [checkout, journal] = process.argv.slice(2);
assert(checkout && journal, 'Supply the frozen checkout and completed B-opening journal.');
assert(!existsSync(journal + '.hour-slot.lock'));
const verifier = fileURLToPath(new URL('approved-research-checkpoint.mjs', import.meta.url));
const proof = JSON.parse(execFileSync(process.execPath, [verifier, journal], { encoding: 'utf8' }));
assert(['aggro-opening-b', 'aggro-opening-b-transfer', 'opening-shaman-b'].includes(proof.phase));
assert.equal(proof.stored, proof.total);
assert.equal(proof.next, null);
const plan = JSON.parse(readFileSync(journal + '.plan.json', 'utf8'));
const root = pathToFileURL(resolve(checkout) + '/');
const sourceFiles = ['four-policy-pilot.ts', 'research-match.ts', 'research-pool.ts'];
const runner = createHash('sha256').update(Buffer.concat(sourceFiles.map(name => readFileSync(new URL(`apps/cli/${name}`, root))))).digest('hex');
assert.equal(runner, plan.identity.runner);

const { applyAction, createGame, getPlayerView, rankBotActions } = await import(new URL('packages/engine/src/index.ts', root));
const { researchOptions, settings } = await import(new URL('apps/cli/research-match.ts', root));
const { readPool } = await import(new URL('apps/cli/research-pool.ts', root));
const pool = readPool({
  catalog: fileURLToPath(new URL('data/cards/v0.38.0.json', root)),
  roster: fileURLToPath(new URL('data/designs/dec10-base/roster-v0.38.0.json', root)),
});
assert.deepEqual(pool.info, plan.identity.pool);
assert.deepEqual(settings, plan.identity.settings);
const fixtures = new Map(plan.cases.map(fixture => [fixture.seed, fixture]));
const pairs = Map.groupBy(readFileSync(journal, 'utf8').trimEnd().split('\n').map(JSON.parse), row => `${row.seed}/${row.seat}`);
const cases = [...pairs.values()].flatMap(pair => {
  const p = pair.find(row => row.arm === 'P');
  const bm = pair.find(row => row.arm === 'BM');
  assert(p && bm);
  if (!bm.firstDifference || p.score === null || bm.score === null) return [];
  return [{ seed: bm.seed, seat: bm.seat, p, bm, direction: Math.sign(bm.score - p.score) }];
});
const examples = [...Map.groupBy(cases, row => fixtures.get(row.seed).opponentStyle).values()].flatMap(matchup =>
  [1, -1, 0].flatMap(direction => matchup.filter(row => row.direction === direction)
    .slice(0, proof.phase === 'aggro-opening-b-transfer' ? 1 : 3)));
for (const row of examples) {
  const fixture = fixtures.get(row.seed);
  const p = play(fixture, row.seat, row.p);
  const bm = play(fixture, row.seat, row.bm);
  assert.deepEqual(p.opening, bm.opening);
  assert.notDeepEqual(p.replacedInstances, bm.replacedInstances);
  console.log(JSON.stringify({ seed: row.seed, seat: row.seat, hero: fixture.candidate.heroClass, opponentStyle: fixture.opponentStyle, direction: row.direction, p, bm }));
}

function play(fixture, seat, expected) {
  const decks = seat === 0 ? [fixture.candidate, fixture.opponent] : [fixture.opponent, fixture.candidate];
  let state = createGame(pool.catalog, decks, { seed: fixture.seed, firstPlayer: 0 });
  const name = id => pool.catalog[id].name;
  const opening = state.players[seat].hand.map(card => name(card.cardId));
  let replaced = [], replacedInstances = [], firstEarlyBody;
  function step(actor) {
    const view = getPlayerView(state, actor);
    const options = researchOptions(view, actor === seat ? expected.arm : 'A', decks[actor], undefined, true);
    for (const action of [...rankBotActions(view, pool.catalog, actor, 25, options), { type: 'endTurn' }]) {
      try {
        const next = applyAction(state, actor, action);
        if (actor === seat && action.type === 'mulligan') {
          replaced = view.self.hand.filter(card => action.replace.includes(card.instanceId)).map(card => name(card.cardId));
          replacedInstances = [...action.replace].sort();
        }
        if (actor === seat && action.type === 'playCard' && !firstEarlyBody) {
          const item = view.self.hand.find(card => card.instanceId === action.instanceId);
          const card = item && pool.catalog[item.cardId];
          if (card?.kind === 'minion' && card.cost <= 2) firstEarlyBody = { name: card.name, turn: state.turn };
        }
        return next;
      } catch (error) {
        if (error.name !== 'RuleError') throw error;
      }
    }
    throw Error('No executable action.');
  }
  for (const actor of [0, 1]) state = step(actor);
  for (let n = 0; n < settings.actionCap && state.phase === 'playing' && state.turn <= settings.turnCap; n++) {
    state = step(state.activePlayer);
  }
  const score = state.phase !== 'finished' ? null : state.winner === null ? 0.5 : Number(state.winner === seat);
  assert.equal(score, expected.score);
  return { opening, replaced, replacedInstances, firstEarlyBody, score };
}
