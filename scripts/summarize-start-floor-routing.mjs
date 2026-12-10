import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const [checkpoint] = process.argv.slice(2);
assert(checkpoint && !existsSync(checkpoint + '.lock'), 'Supply the completed routing journal.');
const plan = JSON.parse(readFileSync(checkpoint + '.plan.json', 'utf8'));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(JSON.stringify(plan.identity)), plan.planHash);
const { seedBase, phase, mode, pool, settings } = plan.identity;
assert.equal(seedBase, 22470571);
assert.equal(phase, 'al');
assert.equal(mode, 'holdout');
assert.equal(pool.activeCards, 403);
assert.equal(settings.nodes, 36);
assert.equal(plan.jobs, 528);

const bytes = readFileSync(checkpoint);
assert.equal(bytes.at(-1), 10);
const rows = bytes.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
assert.equal(rows.length, plan.jobs);
assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
const seeds = Map.groupBy(rows, row => row.seed);
assert.equal(seeds.size, 132);
const groups = plan.cases.map(fixture => {
  const games = seeds.get(fixture.seed);
  assert.equal(games?.length, 4);
  const pairs = [0, 1].map(seat => {
    const [a, l] = games.filter(row => row.seat === seat).sort((a, b) => a.arm.localeCompare(b.arm));
    assert.equal(a.arm, 'A');
    assert.equal(l.arm, 'L');
    for (const row of [a, l]) {
      assert.equal(row.id, fixture.id);
      assert.equal(row.style, fixture.style);
      assert.equal(row.opponentStyle, fixture.opponentStyle);
      assert.equal(row.key, sha256(JSON.stringify([plan.planHash, fixture.id, fixture.seed, seat, row.arm])));
    }
    assert.deepEqual(a.startingHand, l.startingHand);
    assert.equal(a.lowFloor, l.lowFloor);
    if (!a.lowFloor) {
      assert.equal(a.score, l.score);
      assert.equal(a.turn, l.turn);
      assert.equal(a.end, l.end);
      assert.equal(a.opportunities, l.opportunities);
      assert.equal(l.firstDifference, undefined);
    }
    return { low: a.lowFloor, delta: a.score === null || l.score === null ? null : l.score - a.score };
  });
  return { style: fixture.style, opponent: fixture.opponentStyle, pairs };
});
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
function summarize(groups, low = false) {
  const values = groups.flatMap(({ pairs }) => {
    const selected = pairs.filter(pair => pair.delta !== null && (!low || pair.low));
    return selected.length >= (low ? 1 : 2) ? [mean(selected.map(pair => pair.delta))] : [];
  });
  const valid = values.length;
  const delta = valid ? mean(values) : null;
  const radius = valid > 1 ? 1.96 * Math.sqrt(values.reduce((sum, value) => sum + (value - delta) ** 2, 0) / (valid * (valid - 1))) : null;
  return { groups: groups.length, valid, delta,
    interval: radius === null ? null : [Math.max(-1, delta - radius), Math.min(1, delta + radius)],
    improved: values.filter(value => value > 0).length, worsened: values.filter(value => value < 0).length };
}
const standardGroups = groups.filter(group => group.style !== 'miracle');
const standard = summarize(standardGroups);
const low = summarize(standardGroups, true);
const byMatchup = Map.groupBy(standardGroups, group => group.style + '/' + group.opponent);
assert.equal(byMatchup.size, 16);
assert([...byMatchup.values()].every(groups => groups.length === 8));
const timing = Object.fromEntries(['A', 'L'].map(arm => {
  const matches = rows.filter(row => row.arm === arm);
  const times = matches.flatMap(row => row.times).sort((a, b) => a - b);
  return [arm, { games: matches.length, completed: matches.filter(row => row.score !== null).length,
    lowFloor: matches.filter(row => row.lowFloor).length, firstDifferences: matches.filter(row => row.firstDifference).length,
    cpuSeconds: matches.reduce((sum, row) => sum + row.cpuMicros, 0) / 1e6, p95Ms: times[Math.ceil(.95 * times.length) - 1] }];
}));

console.log(JSON.stringify({ seedBase, planHash: plan.planHash, journalSha256: sha256(bytes), standard, low,
  miracle: summarize(groups.filter(group => group.style === 'miracle')), timing,
  matchups: Object.fromEntries([...byMatchup].map(([name, groups]) => [name, summarize(groups)])),
  eligibleForIndependent: standard.valid >= 120 && low.valid >= 40 && standard.delta >= .01 && standard.interval[0] > 0,
}, null, 2));
