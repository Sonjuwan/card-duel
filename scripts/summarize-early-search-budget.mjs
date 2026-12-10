import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const [checkpoint] = process.argv.slice(2);
assert(checkpoint && !existsSync(checkpoint + '.lock'), 'Supply the completed routing journal.');
const plan = JSON.parse(readFileSync(checkpoint + '.plan.json', 'utf8'));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(JSON.stringify(plan.identity)), plan.planHash);
const { seedBase, phase, mode, pool, settings } = plan.identity;
assert.equal(seedBase, 31810469);
assert.equal(phase, 'av');
assert.equal(mode, 'holdout');
assert.equal(pool.activeCards, 403);
assert.equal(settings.nodes, 36);
assert.equal(plan.jobs, 576);

const bytes = readFileSync(checkpoint);
assert.equal(bytes.at(-1), 10);
const rows = bytes.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
assert.equal(rows.length, plan.jobs);
assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
const seeds = Map.groupBy(rows, row => row.seed);
assert.equal(seeds.size, 144);
const groups = plan.cases.map(fixture => {
  const games = seeds.get(fixture.seed);
  assert.equal(games?.length, 4);
  const pairs = [0, 1].map(seat => {
    const [a, v] = games.filter(row => row.seat === seat).sort((a, b) => a.arm.localeCompare(b.arm));
    assert.equal(a.arm, 'A');
    assert.equal(v.arm, 'V');
    for (const row of [a, v]) {
      assert.equal(row.id, fixture.id);
      assert.equal(row.style, fixture.style);
      assert.equal(row.opponentStyle, fixture.opponentStyle);
      assert.equal(row.key, sha256(JSON.stringify([plan.planHash, fixture.id, fixture.seed, seat, row.arm])));
    }
    assert.deepEqual(a.startingHand, v.startingHand);
    assert.equal(a.lowFloor, v.lowFloor);
    return { low: a.lowFloor, delta: a.score === null || v.score === null ? null : v.score - a.score };
  });
  return { style: fixture.style, opponent: fixture.opponentStyle, heroClass: fixture.candidate.heroClass, opponentClass: fixture.opponent.heroClass, pairs };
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
assert(groups.every(group => group.style !== 'miracle'));
const standardGroups = groups;
const standard = summarize(standardGroups);
const low = summarize(standardGroups, true);
const byMatchup = Map.groupBy(standardGroups, group => group.style + '/' + group.opponent);
assert.equal(byMatchup.size, 16);
for (const matchup of byMatchup.values()) {
  assert.equal(matchup.length, 9);
  assert.equal(new Set(matchup.map(group => group.heroClass)).size, 9);
  assert.equal(new Set(matchup.map(group => group.opponentClass)).size, 9);
}
const timing = Object.fromEntries(['A', 'V'].map(arm => {
  const matches = rows.filter(row => row.arm === arm);
  const times = matches.flatMap(row => row.times).sort((a, b) => a - b);
  return [arm, { games: matches.length, completed: matches.filter(row => row.score !== null).length,
    lowFloor: matches.filter(row => row.lowFloor).length, firstDifferences: matches.filter(row => row.firstDifference).length,
    cpuSeconds: matches.reduce((sum, row) => sum + row.cpuMicros, 0) / 1e6, p95Ms: times[Math.ceil(.95 * times.length) - 1] }];
}));

console.log(JSON.stringify({ seedBase, planHash: plan.planHash, journalSha256: sha256(bytes), standard, low,
  timing, classes: Object.fromEntries([...Map.groupBy(groups, group => group.heroClass)].map(([heroClass, group]) => [heroClass, summarize(group)])),
  matchups: Object.fromEntries([...byMatchup].map(([name, groups]) => [name, summarize(groups)])),
  eligibleForIndependent: standard.valid >= 140 && standard.delta >= .02 && standard.interval[0] > 0
    && timing.A.completed / timing.A.games >= .98 && timing.V.completed / timing.V.games >= .98
    && timing.V.cpuSeconds <= timing.A.cpuSeconds && timing.V.p95Ms <= 1.25 * timing.A.p95Ms,
}, null, 2));
