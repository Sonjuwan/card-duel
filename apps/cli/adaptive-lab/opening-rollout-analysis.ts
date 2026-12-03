import { readFileSync } from 'node:fs';
import { atomicJson } from './research.ts';
import { matchesOpeningRule, parseOpeningRule } from './opening-rollout.ts';
import type { OpeningOpportunity, OpeningRule } from './opening-rollout.ts';

type Sample = {choice: OpeningOpportunity & {applied: boolean}; delta: number | null};
type Row = {seed: number; delta: number | null; rolloutSeats?: Sample[]};
type Checkpoint = {plan: {engine: string; cardHash: string; mode: string; groups: number; inputs: string}; rows: Row[]};

function readCheckpoint(path: string, mode: string): Checkpoint {
  const checkpoint: Checkpoint = JSON.parse(readFileSync(path, 'utf8'));
  if (checkpoint.plan.mode !== mode || checkpoint.rows.length !== checkpoint.plan.groups
      || checkpoint.rows.some(row => row.delta === null)) throw Error(`Incomplete or invalid ${mode}`);
  const seeds = checkpoint.rows.map(row => row.seed);
  if (new Set(seeds).size !== seeds.length) throw Error('Duplicate seeds');
  return checkpoint;
}

function measure(checkpoint: Checkpoint, rule: OpeningRule) {
  const selected = checkpoint.rows.flatMap(row => row.rolloutSeats ?? [])
    .filter(seat => seat.choice.applied && matchesOpeningRule(seat.choice, rule));
  const deltas = selected.flatMap(seat => seat.delta === null ? [] : [seat.delta]);
  const gain = deltas.reduce((sum, delta) => sum + delta, 0);
  return {
    n: deltas.length,
    improved: deltas.filter(delta => delta > 0).length,
    worsened: deltas.filter(delta => delta < 0).length,
    gain,
    withinRule: deltas.length ? gain / deltas.length : null,
    overall: gain / (2 * checkpoint.rows.length),
  };
}

const [mode, trainingPath, rulePath, developmentPath] = process.argv.slice(2);
if (!['fit', 'review'].includes(mode) || !trainingPath || !rulePath || (mode === 'review' && !developmentPath)) {
  throw Error('Usage: node opening-rollout-analysis.ts <fit|review> <training> <rule> [development]');
}
const training = readCheckpoint(trainingPath, 'rollout-train');

function fit(training: Checkpoint) {
  const rules = new Map<string, OpeningRule>();
  for (const row of training.rows) for (const {choice} of row.rolloutSeats ?? []) {
    const general = {choice: choice.choice, board: choice.board};
    for (const rule of [general, {...general, style: choice.style}]) rules.set(JSON.stringify(rule), rule);
  }
  const results = [...rules.values()].map(rule => {
    const measured = measure(training, rule);
    return {rule, ...measured, score: measured.gain * measured.n / (measured.n + 32)};
  }).sort((a, b) => b.score - a.score || JSON.stringify(a.rule).localeCompare(JSON.stringify(b.rule)));
  const selected = results.find(row => row.n >= 24 && row.gain >= 2.5 && (row.withinRule ?? 0) >= .04);
  return {selected, leading: results.slice(0, 6)};
}

const {selected, leading} = fit(training);
if (mode === 'fit') {
  console.log(JSON.stringify({selected: selected ?? null, leading}, null, 2));
  if (selected) atomicJson(rulePath, selected.rule);
} else {
  const rule = parseOpeningRule(JSON.parse(readFileSync(rulePath, 'utf8')));
  if (JSON.stringify(selected?.rule) !== JSON.stringify(rule)) throw Error('Rule differs from the training selection');
  const development = readCheckpoint(developmentPath, 'rollout-development');
  const seen = new Set(training.rows.map(row => row.seed));
  if (development.plan.engine !== training.plan.engine || development.plan.cardHash !== training.plan.cardHash
      || development.plan.inputs !== training.plan.inputs || development.rows.some(row => seen.has(row.seed))) {
    throw Error('Training and development conditions overlap or differ');
  }
  const result = measure(development, rule);
  console.log(JSON.stringify({rule, ...result, proceed: result.n >= 24 && result.gain > 0}, null, 2));
}
