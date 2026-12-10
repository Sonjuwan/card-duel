import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const [checkpoint] = process.argv.slice(2);
const arms = ['A', 'Q', 'R'];
const contrasts = [['Q', 'A'], ['R', 'Q'], ['R', 'A']];
assert(checkpoint && !existsSync(checkpoint + '.lock'), 'Supply the completed three-policy journal.');
const plan = JSON.parse(readFileSync(checkpoint + '.plan.json', 'utf8'));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(JSON.stringify(plan.identity)), plan.planHash);
const { seedBase, phase, mode, pool, settings } = plan.identity;
assert.equal(seedBase, 28281317);
assert.equal(phase, 'aqr');
assert.equal(mode, 'holdout');
assert.equal(pool.activeCards, 403);
assert.equal(settings.nodes, 36);
assert.equal(plan.jobs, 864);
const bytes = readFileSync(checkpoint);
assert.equal(bytes.at(-1), 10);
const rows = bytes.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
assert.equal(rows.length, plan.jobs);
assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
const seeds = Map.groupBy(rows, row => row.seed);
assert.equal(seeds.size, 144);
const groups = plan.cases.map(fixture => {
  const games = seeds.get(fixture.seed);
  assert.equal(games?.length, 6);
  const seats = [0, 1].map(seat => {
    const paired = games.filter(row => row.seat === seat).sort((a, b) => a.arm.localeCompare(b.arm));
    assert.deepEqual(paired.map(row => row.arm), arms);
    const baseline = paired[0];
    for (const row of paired) {
      assert.equal(row.id, fixture.id);
      assert.equal(row.style, fixture.style);
      assert.equal(row.opponentStyle, fixture.opponentStyle);
      assert.equal(row.key, sha256(JSON.stringify([plan.planHash, fixture.id, fixture.seed, seat, row.arm])));
      assert.deepEqual(row.startingHand, baseline.startingHand);
      assert.equal(row.lowFloor, baseline.lowFloor);
      if (!baseline.lowFloor) {
        assert.equal(row.score, baseline.score);
        assert.equal(row.turn, baseline.turn);
        assert.equal(row.end, baseline.end);
        assert.equal(row.opportunities, baseline.opportunities);
        assert.equal(row.firstDifference, undefined);
      }
    }
    return { low: baseline.lowFloor, score: Object.fromEntries(paired.map(row => [row.arm, row.score])) };
  });
  return { style: fixture.style, opponent: fixture.opponentStyle, heroClass: fixture.candidate.heroClass,
    opponentClass: fixture.opponent.heroClass, seats };
});
const byMatchup = Map.groupBy(groups, group => group.style + '/' + group.opponent);
assert.equal(byMatchup.size, 16);
for (const matchup of byMatchup.values()) {
  assert.equal(matchup.length, 9);
  assert.equal(new Set(matchup.map(group => group.heroClass)).size, 9);
  assert.equal(new Set(matchup.map(group => group.opponentClass)).size, 9);
}
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
function paired(groups, [candidate, baseline], low = false) {
  const differences = groups.flatMap(({ seats }) => {
    const valid = seats.filter(seat => (!low || seat.low) && seat.score[candidate] !== null && seat.score[baseline] !== null);
    return valid.length >= (low ? 1 : 2) ? [mean(valid.map(seat => seat.score[candidate] - seat.score[baseline]))] : [];
  });
  const valid = differences.length;
  const delta = valid ? mean(differences) : null;
  const radius = valid > 1 ? 1.96 * Math.sqrt(differences.reduce((sum, value) => sum + (value - delta) ** 2, 0) / (valid * (valid - 1))) : null;
  return { valid, delta, interval: radius === null ? null : [Math.max(-1, delta - radius), Math.min(1, delta + radius)],
    improved: differences.filter(value => value > 0).length, worsened: differences.filter(value => value < 0).length };
}
const comparisons = Object.fromEntries(contrasts.map(contrast => [contrast.join('-'), {
  standard: paired(groups, contrast), low: paired(groups, contrast, true),
  matchups: Object.fromEntries([...byMatchup].map(([name, matchup]) => [name, paired(matchup, contrast)])),
}]));
const timing = Object.fromEntries(arms.map(arm => {
  const matches = rows.filter(row => row.arm === arm);
  const times = matches.flatMap(row => row.times).sort((a, b) => a - b);
  const completed = matches.filter(row => row.score !== null);
  return [arm, { games: matches.length, completed: completed.length,
    points: completed.reduce((sum, row) => sum + row.score, 0), firstDifferences: matches.filter(row => row.firstDifference).length,
    cpuSeconds: matches.reduce((sum, row) => sum + row.cpuMicros, 0) / 1e6,
    p95Ms: times[Math.ceil(.95 * times.length) - 1] }];
}));
const gate = name => {
  const { standard, low } = comparisons[name];
  return standard.valid >= 140 && low.valid >= 40 && standard.delta >= .01 && standard.interval[0] > 0;
};

console.log(JSON.stringify({ seedBase, pool, planHash: plan.planHash, journalSha256: sha256(bytes), comparisons, timing,
  eligibleForIndependent: gate('R-Q') && gate('R-A') }, null, 2));
