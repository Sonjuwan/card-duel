import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const [checkpoint] = process.argv.slice(2);
const phaseArms = {
  all: ['A', 'B', 'C', 'D'],
  a: ['A'],
  ce: ['C', 'E'],
  al: ['A', 'L'],
  aq: ['A', 'Q'],
  aqr: ['A', 'Q', 'R'],
  aqs: ['A', 'Q', 'S'],
  av: ['A', 'V'],
  ap: ['A', 'P'],
  'd421-all': ['A', 'B', 'C', 'D'],
  acf: ['A', 'C', 'F'],
  acfh: ['A', 'C', 'F', 'H'],
  pg: ['P', 'G'],
  'turn-draw-cross': ['A', 'C', 'P', 'Z'],
  pw: ['P', 'W'],
  py: ['P', 'Y'],
  pk: ['P', 'K'],
  pkn: ['P', 'K'],
  pkl: ['P', 'K'],
  pkw: ['P', 'K'],
  pkd: ['P', 'K'],
  pkb: ['P', 'K'],
  pkc: ['P', 'K'],
  pkk: ['P', 'K'],
  pkv: ['P', 'K'],
  peod: ['K', 'EOD'],
  peon: ['K', 'EOD'],
  prsd: ['K', 'RS'],
  'prsd-dev': ['K', 'RS'],
  'ptd-dev': ['K', 'TD'],
  'ptn-dev': ['K', 'TD'],
  ptd: ['K', 'TD'],
  ptdc: ['K', 'TD'],
  ptdx: ['K', 'P', 'TD', 'TO'],
  'ptdf-dev': ['TD', 'TF'],
  ptdf: ['TD', 'TF'],
  ptdfc: ['TD', 'TF'],
  ptdfl: ['TD', 'TF'],
  ptdflw: ['TD', 'TF'],
  ptdfln: ['TD', 'TF'],
  ptdfx: ['K', 'KF', 'TD', 'TF'],
  ptdfmirror: ['K', 'TF'],
  'ptr-dev': ['K', 'TR'],
  ptr: ['K', 'TR'],
  ptrc: ['K', 'TR'],
  'psb-dev': ['K', 'SB'],
  'prtb-dev': ['TR', 'RT'],
  'pgc-dev': ['K', 'N', 'GC'],
  psbx: ['K', 'P', 'SB'],
  kn: ['K', 'N'],
  kt: ['K', 'T'],
  ktr: ['K', 'Trade'],
  kpl: ['K', 'Pair'],
  kreach: ['K', 'Reach'],
  'aggro-tempo-cross': ['S00', 'S10', 'S01', 'S11'],
  'aggro-opening-b': ['P', 'BM'],
  'aggro-opening-b-transfer': ['P', 'BM'],
  'opening-shaman-b': ['P', 'BM'],
  prc: ['P', 'RC'],
  pj: ['P', 'J'],
  px: ['P', 'X'],
  'split-use': ['A', 'M', 'U', 'B'],
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

assert(checkpoint, 'Supply the stopped or completed holdout checkpoint.');
assert(!existsSync(checkpoint + '.lock'), 'Wait for the research process to close the journal.');
const plan = JSON.parse(readFileSync(checkpoint + '.plan.json', 'utf8'));
assert.equal(plan.identity.mode, ['prsd-dev', 'ptd-dev', 'ptn-dev', 'ptr-dev', 'ptdf-dev', 'psb-dev', 'prtb-dev', 'pgc-dev'].includes(plan.identity.phase) ? 'development' : 'holdout');
assert.equal(plan.planHash, sha256(JSON.stringify(plan.identity)));
const arms = phaseArms[plan.identity.phase];
assert(arms, 'Unsupported holdout phase: '+plan.identity.phase);
const crossedDeck = plan.identity.phase === 'aggro-tempo-cross';
const jobs = plan.cases.flatMap(fixture => [0, 1].flatMap(seat => arms.map((_, index) => {
  const arm = arms[(index + seat + fixture.seed) % arms.length];
  return { fixture: fixture.id, seed: fixture.seed, seat, arm,
    key: sha256(JSON.stringify([plan.planHash, fixture.id, fixture.seed, seat, arm])) };
})));
assert.equal(jobs.length, plan.jobs);
const bytes = readFileSync(checkpoint);
assert(bytes.length === 0 || bytes.at(-1) === 10, 'Checkpoint has an unterminated row.');
const lines = bytes.toString('utf8').trimEnd().split('\n').filter(Boolean);
assert(lines.length <= jobs.length);
for (const [index, line] of lines.entries()) {
  const row = JSON.parse(line);
  const expected = jobs[index];
  if (crossedDeck) assert.equal(row.arm, expected.arm.endsWith('1') ? 'B' : 'P');
  assert.deepEqual(
    { fixture: row.id, seed: row.seed, seat: row.seat, arm: crossedDeck ? row.cell : row.arm, key: row.key },
    expected,
  );
}

console.log(JSON.stringify({
  checkpoint,
  phase: plan.identity.phase,
  seedBase: plan.identity.seedBase,
  planHash: plan.planHash,
  journalSha256: sha256(bytes),
  stored: lines.length,
  total: jobs.length,
  last: jobs[lines.length - 1] ?? null,
  next: jobs[lines.length] ?? null,
}, null, 2));
