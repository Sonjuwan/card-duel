import type { Action, Catalog, PlayerView } from '../../packages/engine/src/index.ts';

type Mulligan = Extract<Action, { type: 'mulligan' }>;

export function replaceOneOpeningDamageSpell(
  view: PlayerView,
  catalog: Catalog,
  baseline: Mulligan,
  roleBased: Mulligan,
): Mulligan {
  const baselineIds = new Set(baseline.replace);
  const roleBasedIds = new Set(roleBased.replace);
  const hasEarlyBody = view.self.hand.some(item => {
    const card = catalog[item.cardId];
    return card.kind === 'minion' && card.cost <= 2 && !baselineIds.has(item.instanceId) && !roleBasedIds.has(item.instanceId);
  });
  if (!hasEarlyBody) return baseline;
  const eligible = view.self.hand.filter(item => {
    const card = catalog[item.cardId];
    return roleBasedIds.has(item.instanceId) && !baselineIds.has(item.instanceId) && card.kind === 'spell'
      && card.cost <= 2 && card.effects?.some(effect => effect.kind === 'damage' || effect.kind === 'destroy');
  });
  if (eligible.length !== 1) return baseline;
  baselineIds.add(eligible[0].instanceId);
  return { ...baseline, replace: view.self.hand.filter(item => baselineIds.has(item.instanceId)).map(item => item.instanceId) };
}
