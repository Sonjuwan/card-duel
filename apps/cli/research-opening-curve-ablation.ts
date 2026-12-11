import type { Action, Catalog, PlayerView } from '../../packages/engine/src/index.ts';

type Mulligan = Extract<Action, { type: 'mulligan' }>;

export function retainOneOpeningThreeCostBody(
  view: PlayerView,
  catalog: Catalog,
  baseline: Mulligan,
  roleBased: Mulligan,
): Mulligan {
  const baselineIds = new Set(baseline.replace);
  const roleBasedIds = new Set(roleBased.replace);
  const eligible = view.self.hand.filter(item => {
    const card = catalog[item.cardId];
    return baselineIds.has(item.instanceId) && !roleBasedIds.has(item.instanceId) && card.kind === 'minion' && card.cost === 3;
  });
  if (eligible.length !== 1) return baseline;
  return { ...baseline, replace: baseline.replace.filter(id => id !== eligible[0].instanceId) };
}
