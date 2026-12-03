import assert from 'node:assert/strict';
import test from 'node:test';
import { independentAttemptAlpha, pairedBernstein, pairedBetting, pairedCpuSaving, uniformFixtureIndex } from './paired-confidence.ts';

test('fixture stream is reproducible and can select every fixture', () => {
  const seeds = Array.from({length: 4096}, (_, index) => Math.imul(index, 0x9e3779b1) >>> 0);
  const indices = seeds.map(seed => uniformFixtureIndex(seed, 144));
  assert.deepEqual(indices, seeds.map(seed => uniformFixtureIndex(seed, 144)));
  assert.equal(new Set(indices).size, 144);
  assert.equal(uniformFixtureIndex(42, 1), 0);
  assert.throws(() => uniformFixtureIndex(42, 0));
});

test('paired bound accounts for the full difference range even at zero observed variance', () => {
  const alpha = independentAttemptAlpha(1);
  const expected = 14 * Math.log(4 / alpha) / (3 * 2303);
  assert.deepEqual(pairedBernstein(Array(2304).fill(0), alpha), [-expected, expected]);
  const moreVariable = pairedBernstein(Array.from({length: 2304}, (_, index) => index % 2 ? 1 : -1), alpha);
  assert.ok(moreVariable[1] > expected);
  assert.ok(independentAttemptAlpha(2) < alpha);
  assert.throws(() => pairedBernstein([0, 1.01], alpha));
});

test('CPU savings resample both measurements of each group together', () => {
  const pairs = [[100, 75], [200, 150], [400, 300], [800, 600]] as const;
  assert.deepEqual(pairedCpuSaving(pairs), {
    saving: .25, interval: [.25, .25], halves: [.25, .25],
  });
  assert.throws(() => pairedCpuSaving([[0, 1], [1, 1]]));
});

test('fixed betting bounds reverse with the scores and stay inside the score range', () => {
  const values = Array.from({length:4608}, (_, index) => index % 9 ? 0 : .5);
  const interval = pairedBetting(values, .001);
  const flipped = pairedBetting(values.map(value => -value), .001);
  assert.deepEqual(flipped, [-interval[1], -interval[0]]);
  assert(interval[0] > .02 && interval[1] < 1);
  assert.equal(pairedBetting([-1, -1], .05)[0], -1);
  assert.throws(() => pairedBetting([0,2], .05));
});
