import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [checkout, journal] = process.argv.slice(2);
assert(checkout && journal, 'Supply the frozen checkout and a completed RC journal.');
assert(!existsSync(journal + '.lock') && !existsSync(journal + '.hour-slot.lock'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = action => JSON.parse(JSON.stringify(action));
const plan = JSON.parse(readFileSync(journal + '.plan.json', 'utf8'));
const { mode, phase } = plan.identity;
assert((mode === 'development' && phase === 'prc-dev') || (mode === 'holdout' && phase === 'prc'));
assert.equal(plan.planHash, hash(JSON.stringify(plan.identity)));
const directory = pathToFileURL(resolve(checkout) + '/');
const sources = ['four-policy-pilot.ts', 'research-match.ts', 'research-pool.ts'];
assert.equal(plan.identity.runner, hash(Buffer.concat(sources.map(name => readFileSync(new URL('apps/cli/' + name, directory))))));
const { applyAction, createGame, getPlayerView, rankBotActions } = await import(new URL('packages/engine/src/index.ts', directory));
const { researchOptions, settings } = await import(new URL('apps/cli/research-match.ts', directory));
const { readPool } = await import(new URL('apps/cli/research-pool.ts', directory));
const pool = readPool({
  catalog: new URL('data/cards/v0.38.0.json', directory),
  roster: new URL('data/designs/dec10-base/roster-v0.38.0.json', directory),
});
assert.deepEqual(pool.info, plan.identity.pool);
assert.deepEqual(settings, plan.identity.settings);
const fixtures = new Map(plan.cases.map(row => [row.seed, row]));
const bytes = readFileSync(journal);
assert.equal(bytes.at(-1), 10);
const rows = bytes.toString('utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(rows.length, plan.jobs);
const keys = plan.cases.flatMap(fixture => [0, 1].flatMap(seat => {
  const arms = ['P', 'RC'];
  return arms.map((_, index) => hash(JSON.stringify([
    plan.planHash, fixture.id, fixture.seed, seat, arms[(index + seat + fixture.seed) % arms.length],
  ])));
}));
assert.deepEqual(rows.map(row => row.key), keys);
const pairs = Map.groupBy(rows, row => `${row.seed}/${row.seat}`);
const cases = [...pairs.values()].flatMap(pair => {
  const baseline = pair.find(row => row.arm === 'P');
  const candidate = pair.find(row => row.arm === 'RC');
  assert(baseline && candidate);
  if (!candidate.firstDifference || baseline.score === null || candidate.score === null) return [];
  const fixture = fixtures.get(candidate.seed);
  return [{ baseline, candidate, fixture, direction: Math.sign(candidate.score - baseline.score) }];
});
const byOpponent = Map.groupBy(cases, row => row.fixture.opponentStyle);
const examples = [...byOpponent.values()].flatMap(group => [1, -1, 0].flatMap(direction => {
  const matching = group.filter(row => row.direction === direction);
  return mode === 'development' && direction !== 0 ? matching : matching.slice(-1);
}));
for (const { baseline, candidate, fixture, direction } of examples) {
  const first = candidate.firstDifference;
  const p = replay(fixture, baseline, first);
  const rc = replay(fixture, candidate, first);
  const oneChange = replay(fixture, baseline, first, true);
  assert.deepEqual(p.choice.action, first.from);
  assert.deepEqual(rc.choice.action, first.to);
  assert.deepEqual(p.position, rc.position);
  console.log(JSON.stringify({ seed: candidate.seed, seat: candidate.seat, candidateClass: fixture.candidate.heroClass,
    opponentClass: fixture.opponent.heroClass, style: fixture.style, opponentStyle: fixture.opponentStyle,
    direction, first, p, rc, oneChange }));
}

function replay(fixture, row, first, substitute = false) {
  const { seat } = row;
  const decks = seat === 0 ? [fixture.candidate, fixture.opponent] : [fixture.opponent, fixture.candidate];
  let state = createGame(pool.catalog, decks, { seed: fixture.seed, firstPlayer: 0 });
  let choice, position, coverage;
  function step(actor) {
    const selected = actor === seat && state.revision === first.revision;
    const view = getPlayerView(state, actor);
    const options = researchOptions(view, actor === seat ? row.arm : 'A', decks[actor], undefined, true);
    if (selected) options.research = { ...options.research, observeOpeningCoverage: value => { coverage = value; } };
    const ranked = rankBotActions(view, pool.catalog, actor, 25, options);
    if (selected) {
      assert.equal(state.turn, first.turn);
      const action = substitute ? first.to : ranked[0];
      choice = describe(action);
      position = state.players.map(player => ({ health: player.health, armor: player.armor,
        board: player.board.map(unit => ({ card: name(unit), attack: unit.attack, health: unit.health })) }));
      if (substitute) return applyAction(state, actor, action);
    }
    for (const action of [...ranked, { type: 'endTurn' }]) {
      try { return applyAction(state, actor, action); }
      catch (error) { if (error.name !== 'RuleError') throw error; }
    }
    throw Error('No executable action.');
  }
  for (const actor of [0, 1]) state = step(actor);
  for (let n = 0; n < settings.actionCap && state.phase === 'playing' && state.turn <= settings.turnCap; n++) {
    state = step(state.activePlayer);
  }
  assert(choice);
  const score = state.phase !== 'finished' ? null : state.winner === null ? 0.5 : Number(state.winner === seat);
  if (!substitute) assert.equal(score, row.score);
  return { score, choice, position, endTurn: state.turn,
    coverage: coverage && { ...coverage, roots: coverage.roots.map(root => ({ ...root, action: plain(root.action) })) } };

  function name(card) { return card && (pool.catalog[card.cardId]?.name ?? card.cardId); }
  function describe(action) {
    const unit = id => state.players.flatMap(player => player.board).find(card => card.instanceId === id);
    const card = action.type === 'playCard' ? state.players[seat].hand.find(item => item.instanceId === action.instanceId)
      : action.type === 'attack' ? unit(action.attackerId) : undefined;
    return { action: plain(action), card: name(card),
      target: action.target?.kind === 'minion' ? name(unit(action.target.instanceId)) : action.target?.kind };
  }
}
