import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setImmediate } from 'node:timers/promises';
import { HERO_CLASSES } from '../packages/engine/src/index.ts';
import { runResearchMatch, settings } from '../apps/cli/research-match.ts';
import { readPool, researchDeck } from '../apps/cli/research-pool.ts';

const [directory] = process.argv.slice(2);
assert(directory, 'Supply a private run directory.');
const root = new URL('../', import.meta.url);
const pool = readPool({
  catalog: fileURLToPath(new URL('data/cards/v0.38.0.json', root)),
  roster: fileURLToPath(new URL('data/designs/dec10-base/roster-v0.38.0.json', root)),
});
assert.equal(pool.info.activeCards, 403);
const base = resolve(directory);
const seedBase = 160509467;
const opponents = ['aggression', 'synergy', 'control', 'legendary'];
const arms = ['P', 'BM', 'BC'];
const groups = 108;
const stem = `d421-opening-canonical-order-${seedBase}-development`;
const journal = join(base, stem + '.jsonl');
const planFile = join(base, stem + '.plan.json');
const lock = journal + '.lock';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const deckKey = deck => JSON.stringify([deck.heroClass, [...deck.cards].sort()]);
const seedHistory = new Set();
const deckHistory = new Set();
for (const name of readdirSync(base).filter(name => name.endsWith('.plan.json') && name !== stem + '.plan.json')) {
  const plan = JSON.parse(readFileSync(join(base, name), 'utf8'));
  for (const row of plan.cases ?? plan.identity?.cases ?? plan.planned ?? []) {
    if (Number.isInteger(row.seed)) seedHistory.add(row.seed);
    for (const deck of [row.candidate, row.variant, row.base, row.standard, row.alternative, row.change?.variant]) {
      if (deck?.cards) deckHistory.add(deckKey(deck));
    }
  }
}
function newFixtures() {
  return Array.from({ length: groups }, (_, index) => {
    const style = opponents[index % opponents.length];
    const variant = Math.floor(index / opponents.length);
    const hero = HERO_CLASSES[variant % HERO_CLASSES.length];
    const enemy = HERO_CLASSES[(variant + Math.floor(variant / HERO_CLASSES.length) + 2) % HERO_CLASSES.length];
    const seed = (seedBase + Math.imul(index + 1, 2654435761)) >>> 0;
    assert(!seedHistory.has(seed));
    seedHistory.add(seed);
    const opponent = researchDeck(pool, enemy, style, seedBase + 977 * opponents.indexOf(style) + 17 * HERO_CLASSES.indexOf(enemy));
    for (let attempt = 0; attempt < 128; attempt++) {
      const candidate = researchDeck(pool, hero, 'aggression', (seedBase + index * 17519 + attempt * 109987) >>> 0);
      const key = deckKey(candidate);
      if (deckHistory.has(key)) continue;
      deckHistory.add(key);
      return { seed, candidate, opponent, style };
    }
    throw Error(`No fresh deck for ${variant}/${style}`);
  });
}
const lease = openSync(lock, 'wx', 0o600);
let stop = false;
process.once('SIGINT', () => { stop = true; });
process.once('SIGTERM', () => { stop = true; });
try {
  writeFileSync(lease, String(process.pid), { flush: true });
  const oldPlan = existsSync(planFile) ? JSON.parse(readFileSync(planFile, 'utf8')) : null;
  const runner = sha(Buffer.concat([new URL(import.meta.url), new URL('apps/cli/research-match.ts', root),
    new URL('apps/cli/research-pool.ts', root)].map(file => readFileSync(file))));
  const identity = { seedBase, groups, settings, arms, opponents, pool: pool.info, runner, cases: oldPlan?.identity.cases ?? newFixtures() };
  const planHash = sha(JSON.stringify(identity));
  if (oldPlan) assert.equal(planHash, oldPlan.planHash);
  else writeFileSync(planFile, JSON.stringify({ planHash, identity }, null, 2) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  const rows = existsSync(journal) ? readFileSync(journal, 'utf8').trimEnd().split('\n').filter(Boolean).map(JSON.parse) : [];
  const keyAt = index => sha(JSON.stringify([planHash, identity.cases[index].seed, index]));
  assert(rows.every((row, index) => row.seed === identity.cases[index].seed && row.key === keyAt(index)));
  console.error(JSON.stringify({ at: new Date().toISOString(), seedBase, planHash, reused: rows.length * 6, total: groups * 6 }));
  for (let index = rows.length; index < groups && !stop; index++) {
    const { seed, candidate, opponent, style } = identity.cases[index];
    const seats = [0, 1].map(seat => Object.fromEntries(arms.map((_, offset) => {
      const arm = arms[(offset + seat + seed) % arms.length];
      const game = runResearchMatch(pool, seed, candidate, opponent, seat, arm, undefined, true);
      if (game.firstDifference) assert.equal(game.firstDifference.reason, 'opening roles');
      return [arm, { score: game.score, cpuMicros: game.cpuMicros, changedTo: game.firstDifference?.to?.replace }];
    })));
    for (const seat of seats) {
      if (!seat.BM.changedTo) assert.equal(seat.BM.score, seat.P.score);
      if (!seat.BC.changedTo) assert.equal(seat.BC.score, seat.P.score);
      if (JSON.stringify(seat.BM.changedTo) === JSON.stringify(seat.BC.changedTo)) assert.equal(seat.BC.score, seat.BM.score);
    }
    const row = { key: keyAt(index), seed, style, seats };
    appendFileSync(journal, JSON.stringify(row) + '\n', { flush: true, mode: 0o600 });
    rows.push(row);
    await setImmediate();
  }
  const summarize = (source, arm, baseline) => {
    const differences = source.filter(row => row.seats.every(seat => seat[arm].score !== null && seat[baseline].score !== null))
      .map(row => row.seats.reduce((sum, seat) => sum + seat[arm].score - seat[baseline].score, 0) / 2);
    const n = differences.length;
    const delta = n ? differences.reduce((sum, x) => sum + x, 0) / n : null;
    const half = n > 1 ? 1.96 * Math.sqrt(differences.reduce((sum, x) => sum + (x - delta) ** 2, 0) / (n * (n - 1))) : null;
    return { groups: n, delta, interval: half === null ? null : [delta - half, delta + half] };
  };
  const contrasts = Object.fromEntries([['BC', 'BM'], ['BC', 'P'], ['BM', 'P']]
    .map(([arm, previous]) => [`${arm}-${previous}`, summarize(rows, arm, previous)]));
  const byStyle = Object.fromEntries(opponents.map(style => [style, summarize(rows.filter(row => row.style === style), 'BC', 'BM')]));
  const cpuSeconds = Object.fromEntries(arms.map(arm => [arm, rows.reduce((sum, row) => sum
    + row.seats.reduce((n, seat) => n + seat[arm].cpuMicros, 0), 0) / 1e6]));
  const differingSeats = rows.flatMap(row => row.seats).filter(seat => JSON.stringify(seat.BM.changedTo) !== JSON.stringify(seat.BC.changedTo));
  console.log(JSON.stringify({ status: rows.length === groups ? 'complete' : 'checkpoint', seedBase, planHash,
    games: rows.length * 6, contrasts, byStyle, cpuSeconds, differingSeats: differingSeats.length }, null, 2));
} finally {
  closeSync(lease);
  unlinkSync(lock);
}
