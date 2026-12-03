import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { strategicDeck, validateDeck } from '../../../packages/engine/src/index.ts';
import { strategies, styles } from '../adaptive-policy.ts';
import { loadBundledCards, professions } from './cards.ts';
import { runGame } from './game.ts';
import { atomicJson, defaults, protocol, settingsFrom } from './research.ts';
import type { Ledger } from './research.ts';

const [checkpointPath, batchText, ledgerPath] = process.argv.slice(2);
const batch = Number(batchText);
if (!checkpointPath || !Number.isSafeInteger(batch) || batch < 1) {
  throw Error('Usage: node compare.ts <comparison-checkpoint> <groups-this-run> [source-ledger]');
}

const cards = loadBundledCards();
const fixture = ledgerPath ? readFileSync(ledgerPath) : undefined;
if (fixture && basename(ledgerPath) !== cards.hash + '.t032-v2.json') {
  throw Error('Source ledger filename does not match bundled card hash.');
}
const source: Ledger | undefined = fixture ? JSON.parse(fixture.toString('utf8')) : undefined;
if (source && source.protocol !== protocol) throw Error('Source engine revision mismatch.');
const settings = settingsFrom(source?.settings ?? defaults);
const cells = professions.flatMap((hero, index) => {
  const opponent = professions[(index + 1) % professions.length];
  return strategies.flatMap(own => strategies.map(their => {
    const key = `${hero}:${own}:${opponent}:${their}`;
    const strength = source ? source.cells[key]?.models[0] : 0;
    if (!Number.isFinite(strength)) throw Error(`Missing saved lead model: ${key}`);
    const deck = strategicDeck(cards.catalog, hero, styles[own], settings.seed);
    validateDeck(deck, cards.catalog);
    return {key, opponent, own, their, strength: strength!, deck};
  }));
});

const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const plan = {
  revision: 1, engine: protocol, cardVersion: cards.version, cardHash: cards.hash,
  mode: source ? 'restored-vs-original' : 'original-reproduction',
  ledgerHash: fixture ? digest(fixture) : null,
  seed: settings.seed, seedOrdinalStart: source ? 0x90000000 : 0x80000000, nodes: settings.nodes,
  groups: cells.length * (source ? 32 : 1), effect: .02, alpha: .05,
  coverage: cells.map(cell => cell.key), inputs: digest(JSON.stringify(cells)),
};
type Group = {
  fixture: string; seed: number; delta: number | null; cpuMicros: number;
  differences: number; differencesWithChangedScore: number;
  firstDifference?: NonNullable<ReturnType<typeof runGame>['change']>;
};
const checkpoint: {plan: typeof plan; rows: Group[]} = existsSync(checkpointPath)
  ? JSON.parse(readFileSync(checkpointPath, 'utf8'))
  : {plan, rows: []};
if (JSON.stringify(checkpoint.plan) !== JSON.stringify(plan) || checkpoint.rows.length > plan.groups) {
  throw Error('Comparison conditions changed. Use a separate checkpoint.');
}

const end = Math.min(plan.groups, checkpoint.rows.length + batch);
for (let index = checkpoint.rows.length; index < end; index++) {
  const cell = cells[index % cells.length];
  const seed = (plan.seed + Math.imul(plan.seedOrdinalStart + index, 0x9e3779b1)) >>> 0;
  const decks = [cell.deck, strategicDeck(cards.catalog, cell.opponent, styles[cell.their], seed)] as const;
  const scores = ([0, 1] as const).map(seat => {
    const job = {decks: [...decks] as [typeof cell.deck, typeof cell.deck], own: cell.own, seed, seat, nodes: plan.nodes};
    const baseline = runGame(cards.catalog, {...job, strength: 0, trace: false});
    const candidate = runGame(cards.catalog, {...job, strength: cell.strength, trace: true});
    return {baseline, candidate};
  });
  const valid = scores.every(({baseline, candidate}) => !baseline.truncated && !candidate.truncated);
  checkpoint.rows.push({
    fixture: cell.key, seed,
    delta: valid ? scores.reduce((sum, {baseline, candidate}) => sum + candidate.score - baseline.score, 0) / 2 : null,
    cpuMicros: scores.reduce((sum, {baseline, candidate}) => sum + baseline.cpuMicros + candidate.cpuMicros, 0),
    differences: scores.filter(({candidate}) => candidate.change).length,
    differencesWithChangedScore: scores.filter(({baseline, candidate}) =>
      candidate.change && !baseline.truncated && !candidate.truncated && baseline.score !== candidate.score).length,
    firstDifference: scores.find(({candidate}) => candidate.change)?.candidate.change,
  });
  atomicJson(checkpointPath, checkpoint);
}

const {rows} = checkpoint;
const valid = rows.flatMap(row => row.delta === null ? [] : [row.delta]);
const complete = rows.length === plan.groups;
const delta = complete && valid.length === plan.groups
  ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
const error = Math.sqrt(2 * Math.log(2 / plan.alpha) / plan.groups);
const interval = delta === null ? null : [Math.max(-1, delta - error), Math.min(1, delta + error)];
console.log(JSON.stringify({
  mode: plan.mode, engine: plan.engine, cardHash: plan.cardHash, fixtures: cells.length,
  newGames: rows.length * 4, reused: 0, validGroups: valid.length, plannedGroups: plan.groups,
  cpuSeconds: rows.reduce((sum, row) => sum + row.cpuMicros, 0) / 1e6,
  differences: rows.reduce((sum, row) => sum + row.differences, 0),
  differencesWithChangedScore: rows.reduce((sum, row) => sum + row.differencesWithChangedScore, 0),
  delta, interval: source ? interval : null, improved: source && interval ? interval[0] > plan.effect : null,
}, null, 2));
