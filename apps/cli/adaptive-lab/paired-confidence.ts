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
