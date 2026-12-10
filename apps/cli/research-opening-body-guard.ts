import type { Action, Catalog, PlayerView } from '../../packages/engine/src/index.ts';

type Mulligan = Extract<Action, { type: 'mulligan' }>;

// Used by development studies comparing a guarded B opening against the same P/B pair.
export function preserveEarlyMulliganBodies(
  view: PlayerView,
  catalog: Catalog,
  baseline: Mulligan,
  candidate: Mulligan,
): Mulligan {
  const baselineReplacements = new Set(baseline.replace);
  const keptEarlyBodies = new Set(view.self.hand.flatMap(item => {
    const card = catalog[item.cardId];
    return card.kind === 'minion' && card.cost <= 2 && !baselineReplacements.has(item.instanceId)
      ? [item.instanceId]
      : [];
  }));
  return { ...candidate, replace: candidate.replace.filter(id => !keptEarlyBodies.has(id)) };
}
