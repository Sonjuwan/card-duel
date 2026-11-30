import type { Card, CardInstance, Effect, GameState, Minion, PlayerId } from './types.ts';

export const pirateTrialId = (name: string) => `pirate_trial_${name}`;
const delayedMinions = new Set(['boarding_crew', 'armored_boarders', 'advance_boarder', 'ironclad_captain'].map(pirateTrialId));
export const isDelayedPirateMinion = (card: Card) => delayedMinions.has(card.id);

export interface PirateReservation {
  owner: PlayerId;
  turn: number;
  timing: 'start' | 'end';
  card: CardInstance;
  targetId?: string;
  targetEntry?: number;
}

export function pirateTrialSchedule(id: string): { turns: number; timing: 'start' | 'end' } | undefined {
  if (id === pirateTrialId('broadside')) return { turns: 2, timing: 'end' };
  if (id === pirateTrialId('sea_supplies') || id === pirateTrialId('heavy_transport')) return { turns: 2, timing: 'start' };
  if (delayedMinions.has(id) || ['muster', 'deck_cannon', 'musket_volley', 'towing_harpoon', 'eat_tangerine'].some(name => id === pirateTrialId(name))) {
    return { turns: 1, timing: 'start' };
  }
}

export function pirateLootEffect(id: string): Effect[] | undefined {
  switch (id) {
    case 'pirate_trial_twin_pistols': return [{ kind: 'draw', amount: 1 }];
    case 'pirate_trial_deck_pistol': return [{ kind: 'damage', target: 'enemyHero', amount: 2 }];
    case 'pirate_trial_loot_striker': return [{ kind: 'damage', target: 'enemyHero', amount: 3 }];
    case 'pirate_trial_ironclad_captain': return [{kind:'buff',target:'otherFriendlyMinions',tribe:'pirate',attack:1,health:0}];
    case 'pirate_trial_ironclad_assault': return [];
  }
}

const lethalOwner = new WeakMap<Minion,PlayerId>();
export function markPirateTrialDeath(state: GameState, minion: Minion, owner: PlayerId): void {
  if (state.catalog.pirate_trial_hidden_reinforcements) lethalOwner.set(minion,owner);
}
export const pirateTrialDeathOwner = (minion: Minion) => lethalOwner.get(minion);
