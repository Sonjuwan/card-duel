import { createHash } from 'node:crypto';

/** Use a separate deterministic random stream for fixture selection. */
export function uniformFixtureIndex(seed: number, count: number): number {
  if (!Number.isSafeInteger(count) || count < 1 || count > 0x100000000) {
    throw Error('Invalid fixture count');
  }
  const limit = 0x100000000 - 0x100000000 % count;
  for (let attempt = 0; ; attempt++) {
    const word = createHash('sha256').update(`t032/fixture/v1/${seed}/${attempt}`).digest().readUInt32BE();
    if (word < limit) return word % count;
  }
}

export function independentAttemptAlpha(attempt: number) {
  if (!Number.isSafeInteger(attempt) || attempt < 1) throw Error('Invalid holdout attempt');
  return .05 / (attempt * (attempt + 1));
}

/**
 * For i.i.d. paired score differences in [-1, 1], scale the empirical
 * Bernstein bound of Maurer and Pontil (2009, Theorem 4) to this range
 * and split alpha across the two tails.
 */
export function pairedBernstein(values: number[], alpha: number): [number, number] {
  const n = values.length;
  if (n < 2 || !(alpha > 0 && alpha < 1) || values.some(x => !Number.isFinite(x) || Math.abs(x) > 1)) {
    throw Error('Invalid paired sample or error probability');
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
  const log = Math.log(4 / alpha);
  const radius = Math.sqrt(2 * variance * log / n) + 14 * log / (3 * (n - 1));
  return [Math.max(-1, mean - radius), Math.min(1, mean + radius)];
}

const fixedStakes = [.025, .05, .10, .20, .30, .40, .45];

/** Invert a fixed mixture of bets on the mean of independent differences in [-1, 1]. */
export function pairedBetting(values: readonly number[], alpha: number): [number, number] {
  if (values.length < 2 || !(alpha > 0 && alpha < 1) || values.some(value =>
    !Number.isFinite(value) || Math.abs(value) > 1)) throw Error('Invalid paired sample or error probability');
  const counts = new Map<number,number>();
  for (const value of values) counts.set(value,(counts.get(value) ?? 0) + 1);
  const threshold = Math.log(2 / alpha);
  const lower = (sign: number) => {
    const rejects = (mean: number) => {
      const logs = fixedStakes.map(stake => {
        let result = 0;
        for (const [value, count] of counts) result += count * Math.log1p(stake * (sign * value - mean));
        return result;
      });
      const largest = Math.max(...logs);
      return largest + Math.log(logs.reduce((sum, log) => sum + Math.exp(log - largest),0) / logs.length) > threshold;
    };
    let left = -1;
    let right = 1;
    for (let step = 0; step < 44; step++) {
      const mid = (left + right) / 2;
      if (rejects(mid)) left = mid;
      else right = mid;
    }
    return left;
  };
  return [lower(1), -lower(-1)];
}

/** Resample entire seat-swapped groups, preserving the paired CPU measurements. */
export function pairedCpuSaving(pairs: readonly (readonly [number, number])[]) {
  if (pairs.length < 2 || pairs.some(([baseline, candidate]) =>
    !(baseline > 0 && candidate > 0 && Number.isFinite(baseline) && Number.isFinite(candidate)))) {
    throw Error('Invalid paired CPU measurements');
  }
  const saving = (sample: readonly (readonly [number, number])[]) => {
    const baseline = sample.reduce((sum, pair) => sum + pair[0], 0);
    const candidate = sample.reduce((sum, pair) => sum + pair[1], 0);
    return 1 - candidate / baseline;
  };
  let seed = 0x03fb124f;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000;
  };
  const draws = Array.from({length: 4000}, () => {
    let baseline = 0;
    let candidate = 0;
    for (let index = 0; index < pairs.length; index++) {
      const pair = pairs[Math.floor(random() * pairs.length)];
      baseline += pair[0];
      candidate += pair[1];
    }
    return 1 - candidate / baseline;
  }).sort((left, right) => left - right);
  const mid = Math.floor(pairs.length / 2);
  return {saving: saving(pairs), interval: [draws[100], draws[3899]],
    halves: [saving(pairs.slice(0, mid)), saving(pairs.slice(mid))]};
}
