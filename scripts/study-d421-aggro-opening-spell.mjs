import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';
import { replaceOneOpeningDamageSpell } from '../apps/cli/research-opening-spell-ablation.ts';
import { retainOneOpeningThreeCostBody } from '../apps/cli/research-opening-curve-ablation.ts';

const [checkout, directory, study = 'replace-spell'] = process.argv.slice(2);
assert(checkout && directory, 'Expected frozen D421 checkout and private run directory.');
assert(['replace-spell', 'keep-three'].includes(study), 'Unknown opening development study.');
const root = pathToFileURL(resolve(checkout) + '/');
const runDirectory = resolve(directory);
const { applyAction, createGame, getPlayerView, HERO_CLASSES, rankBotActions } = await import(new URL('packages/engine/src/index.ts', root));
const { researchOptions, settings } = await import(new URL('apps/cli/research-match.ts', root));
const { readPool, researchDeck } = await import(new URL('apps/cli/research-pool.ts', root));
const pool = readPool({
  catalog: fileURLToPath(new URL('data/cards/v0.38.0.json', root)),
  roster: fileURLToPath(new URL('data/designs/dec10-base/roster-v0.38.0.json', root)),
});
assert.equal(pool.info.activeCards, 403);
const groups = 72;
const experiment = study === 'keep-three' ? {
  seedBase: 174004169, slug: 'curve-ablation', arm: 'P-keep-three', testedClasses: HERO_CLASSES,
  pick: retainOneOpeningThreeCostBody, file: 'research-opening-curve-ablation.ts',
} : {
  seedBase: 170814817, slug: 'spell-ablation', arm: 'P-one-damage-spell', testedClasses: ['shaman', 'mage', 'rogue'],
  pick: replaceOneOpeningDamageSpell, file: 'research-opening-spell-ablation.ts',
};
const { seedBase, testedClasses, arm: ablationArm } = experiment;
const arms = ['P', 'B-opening', ablationArm];
const stem = `d421-aggro-opening-${experiment.slug}-${seedBase}-development`;
const planPath = join(runDirectory, `${stem}.plan.json`);
const journal = join(runDirectory, `${stem}.jsonl`);
const lock = `${journal}.lock`;
const digest = value => createHash('sha256').update(value).digest('hex');
const deckKey = deck => JSON.stringify([deck.heroClass, [...deck.cards].sort()]);
const previousSeeds = new Set();
const previousDecks = new Set();

for (const name of readdirSync(runDirectory).filter(name => name.endsWith('.plan.json'))) {
  if (name === `${stem}.plan.json`) continue;
  const plan = JSON.parse(readFileSync(join(runDirectory, name), 'utf8'));
  const rows = plan.cases ?? plan.identity?.cases ?? plan.planned ?? [];
  for (const row of rows) {
    if (Number.isInteger(row.seed)) previousSeeds.add(row.seed);
    for (const deck of [row.candidate, row.variant, row.base, row.standard, row.alternative, row.change?.variant]) {
      if (deck?.cards) previousDecks.add(deckKey(deck));
    }
  }
}

const matchDecks = (fixture, seat) => seat === 0
  ? [fixture.candidate, fixture.opponent] : [fixture.opponent, fixture.candidate];
const create = (decks, fixture) => createGame(pool.catalog, decks, { seed: fixture.seed, firstPlayer: 0 });
const actions = (view, decks, actor, arm) => rankBotActions(
  view, pool.catalog, actor, 25, researchOptions(view, arm, decks[actor], undefined, true),
);
function openingChoices(view, decks, seat) {
  const baseline = actions(view, decks, seat, 'P')[0];
  const use = actions(view, decks, seat, 'B')[0];
  assert.equal(baseline.type, 'mulligan');
  assert.equal(use.type, 'mulligan');
  const ablation = experiment.pick(view, pool.catalog, baseline, use);
  return [baseline, use, ablation];
}
function isExposed(fixture, seat) {
  const decks = matchDecks(fixture, seat);
  let game = create(decks, fixture);
  if (seat === 1) {
    const opponentOpening = actions(getPlayerView(game, 0), decks, 0, 'A')[0];
    game = applyAction(game, 0, opponentOpening);
  }
  const [baseline, , ablation] = openingChoices(getPlayerView(game, seat), decks, seat);
  return ablation.replace.length !== baseline.replace.length;
}
function selectCases() {
  return Array.from({ length: groups }, (_, index) => {
    const hero = testedClasses[index % testedClasses.length];
    const target = HERO_CLASSES[(index + Math.floor(index / HERO_CLASSES.length) + 1) % HERO_CLASSES.length];
    for (let attempt = 0; attempt < 1_024; attempt++) {
      const seed = (seedBase + Math.imul(index + 1, 2654435761) + Math.imul(attempt, 2246822519)) >>> 0;
      if (previousSeeds.has(seed)) continue;
      const candidate = researchDeck(pool, hero, 'aggression', (seedBase + index * 17509 + attempt * 110119) >>> 0);
      const key = deckKey(candidate);
      if (previousDecks.has(key)) continue;
      const opponent = researchDeck(pool, target, 'legendary', seedBase + index * 15383 + 17);
      const fixture = { seed, candidate, opponent };
      const exposed = [0, 1].map(seat => isExposed(fixture, seat));
      if (!exposed.some(Boolean)) continue;
      previousSeeds.add(seed);
      previousDecks.add(key);
      return { ...fixture, exposed };
    }
    throw Error(`Could not find an exposed opening for ${hero} in group ${index}.`);
  });
}

const lease = openSync(lock, 'wx', 0o600);
let shouldStop = false;
process.once('SIGTERM', () => { shouldStop = true; });
process.once('SIGINT', () => { shouldStop = true; });
try {
  writeFileSync(lease, String(process.pid), { flush: true });
  const fingerprint = digest(Buffer.concat([
    readFileSync(new URL(import.meta.url)),
    readFileSync(new URL(`../apps/cli/${experiment.file}`, import.meta.url)),
  ]));
  const frozen = { seedBase, arms, groups, testedClasses, settings, pool: pool.info, fingerprint };
  const identity = { ...frozen, cases: existsSync(planPath)
    ? JSON.parse(readFileSync(planPath, 'utf8')).identity.cases : selectCases() };
  const planHash = digest(JSON.stringify(identity));
  if (existsSync(planPath)) assert.equal(JSON.parse(readFileSync(planPath, 'utf8')).planHash, planHash);
  else writeFileSync(planPath, JSON.stringify({ planHash, identity }, null, 2) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  const rows = existsSync(journal) ? readFileSync(journal, 'utf8').trimEnd().split('\n').filter(Boolean).map(JSON.parse) : [];
  const keyAt = (fixture, index) => digest(JSON.stringify([planHash, fixture.seed, index]));
  assert(rows.every((row, index) => row.seed === identity.cases[index].seed && row.key === keyAt(identity.cases[index], index)));
  console.error(JSON.stringify({ at: new Date().toISOString(), seedBase, planHash, reused: rows.length * 6, total: groups * 6 }));

  for (let index = rows.length; index < groups && !shouldStop; index++) {
    const fixture = identity.cases[index];
    const seats = [0, 1].map(seat => Object.fromEntries(arms.map((_, offset) => {
      const arm = arms[(offset + seat + fixture.seed) % arms.length];
      return [arm, play(fixture, seat, arm)];
    })));
    const row = { seed: fixture.seed, hero: fixture.candidate.heroClass, exposed: fixture.exposed, key: keyAt(fixture, index), seats };
    appendFileSync(journal, JSON.stringify(row) + '\n', { mode: 0o600, flush: true });
    rows.push(row);
    await setImmediate();
  }
  const complete = rows.filter(row => row.seats.every(seat => arms.every(arm => seat[arm].score !== null)));
  const comparisons = [[ablationArm, 'B-opening'], [ablationArm, 'P'], ['B-opening', 'P']];
  const contrasts = Object.fromEntries(comparisons.map(([a, b]) => {
    const differences = complete.map(row => row.seats.reduce((sum, seat) => sum + seat[a].score - seat[b].score, 0) / 2);
    const n = differences.length;
    const difference = differences.reduce((sum, value) => sum + value, 0) / n;
    const radius = 1.994 * Math.sqrt(differences.reduce((sum, value) => sum + (value - difference) ** 2, 0) / (n * (n - 1)));
    return [`${a}−${b}`, { groups: n, difference, interval: [difference - radius, difference + radius] }];
  }));
  const cpuSeconds = Object.fromEntries(arms.map(arm => [arm, rows.reduce((sum, row) => sum
    + row.seats.reduce((seatSum, seat) => seatSum + seat[arm].cpuMicros, 0), 0) / 1e6]));
  console.log(JSON.stringify({ status: rows.length === groups ? 'complete' : 'checkpoint', seedBase, planHash,
    games: rows.length * 6, exposedSeats: complete.flatMap(row => row.exposed).filter(Boolean).length, contrasts, cpuSeconds }, null, 2));
} finally {
  closeSync(lease);
  unlinkSync(lock);
}

function play(fixture, seat, arm) {
  const decks = matchDecks(fixture, seat);
  const cpu = process.threadCpuUsage();
  let game = create(decks, fixture);
  function turn(actor) {
    const view = getPlayerView(game, actor);
    const mode = actor === seat ? 'P' : 'A';
    let ranked;
    if (actor === seat && view.phase === 'mulligan' && arm !== 'P') {
      const [, use, ablation] = openingChoices(view, decks, seat);
      ranked = [arm === ablationArm ? ablation : use];
    } else {
      ranked = actions(view, decks, actor, mode);
    }
    for (const action of [...ranked, { type: 'endTurn' }]) {
      try { return applyAction(game, actor, action); }
      catch (error) { if (error.name !== 'RuleError') throw error; }
    }
    throw Error('No executable action.');
  }
  for (const actor of [0, 1]) game = turn(actor);
  for (let n = 0; n < settings.actionCap && game.phase === 'playing' && game.turn <= settings.turnCap; n++) {
    game = turn(game.activePlayer);
  }
  const consumed = process.threadCpuUsage(cpu);
  return { score: game.phase !== 'finished' ? null : game.winner === null ? 0.5 : Number(game.winner === seat),
    cpuMicros: consumed.user + consumed.system };
}
