import { cardRoles } from '../../../packages/engine/src/deck-strategies.ts';
import type { Catalog, Deck, PlayerId, PlayerView } from '../../../packages/engine/src/index.ts';

type CurveCard = {cost:number; tempo:number; removal:number};
type Arrival = {card:CurveCard; turn:number};
const turnWeight = [1, .79, .58];

function curveValue(cards: Arrival[], coin: boolean, removalWeight: number): number {
  // Three bits per turn store spent mana. The high bits store the coin turn.
  let states = new Map<number, number>([[0, 0]]);
  let removal = 0;
  for (const {card, turn} of cards) {
    removal = Math.max(removal, card.removal * turnWeight[turn]);
    if (!card.tempo) continue;
    const next = new Map(states);
    for (const [used, value] of states) {
      const coinTurn = used >>> 9;
      for (let play = turn; play < 3; play++) {
        const shift = play * 3;
        const total = ((used >>> shift) & 7) + card.cost;
        const extra = total > play + 1;
        if (total > play + 2 || extra && (!coin || coinTurn !== 0 && coinTurn !== play + 1)) continue;
        const key = used + (card.cost << shift) + (extra && coinTurn === 0 ? (play + 1) << 9 : 0);
        const score = value + card.tempo * turnWeight[play];
        next.set(key, Math.max(score, next.get(key) ?? 0));
      }
    }
    states = next;
  }
  return Math.max(...states.values()) + removalWeight * removal;
}

/** Sample only the controlled player's deck, with separate local randomness. */
export function planOpeningMulligan(
  view: PlayerView, actor: PlayerId, deck: Deck, catalog: Catalog, normal: string[], removalWeight: number,
): string[] {
  const hand = view.self.hand;
  if (hand.length < 1 || hand.length > 4) return normal;
  const unseen = deck.cards.slice();
  for (const card of hand) {
    const index = unseen.indexOf(card.cardId);
    if (index < 0) return normal;
    unseen.splice(index, 1);
  }
  if (unseen.length < hand.length + 3) return normal;

  const roles = new Map([...new Set(deck.cards)].map(id => {
    const card = catalog[id];
    const role = cardRoles(card, catalog);
    const tempo = card.cost > 3 ? 0 : card.kind === 'minion'
      ? .8 + .85 * card.attack + .72 * card.health + .2 * Math.min(role.tempo, 4)
      : card.kind === 'weapon' ? .8 * card.attack * Math.min(card.durability, 2)
      : card.kind === 'spell' && card.effects?.some(effect => effect.kind === 'summon' && effect.side !== 'enemy')
        ? role.tempo : 0;
    return [id, {cost:card.cost, tempo, removal:card.cost <= 3 && card.kind === 'spell' ? Math.min(role.removal, 4) : 0}];
  }));
  let seed = 0x87cae31d;
  for (const {cardId} of hand) for (const c of cardId) seed = Math.imul(seed ^ c.charCodeAt(0), 0x01000193);
  const sampleIndex = (size: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 0x100000000 * size);
  };
  const scenarios = Array.from({length:24}, () => {
    const order = unseen.slice();
    for (let index = 0; index < hand.length; index++) {
      const swap = index + sampleIndex(order.length - index);
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return {order, draws:Array.from({length:3}, () => sampleIndex(0x100000000))};
  });
  const normalMask = hand.reduce((mask, card, index) => mask | (normal.includes(card.instanceId) ? 1 << index : 0), 0);
  const coin = actor !== view.firstPlayer;
  const evaluate = (mask: number) => {
    const returned = hand.filter((_, index) => mask & (1 << index)).map(card => card.cardId);
    const kept = hand.filter((_, index) => !(mask & (1 << index))).map(card => card.cardId);
    let total = 0;
    for (const {order, draws} of scenarios) {
      const incoming = [...kept, ...order.slice(0, returned.length)];
      const planned = incoming.map(id => ({card:roles.get(id)!, turn:0}));
      const deckAfterMulligan = [...order.slice(returned.length), ...returned];
      for (const [turn, draw] of draws.entries()) {
        const index = Math.floor(draw / 0x100000000 * deckAfterMulligan.length);
        const [id] = deckAfterMulligan.splice(index, 1);
        planned.push({card:roles.get(id)!, turn});
      }
      total += curveValue(planned, coin, removalWeight);
    }
    return total / scenarios.length;
  };
  let best = normalMask;
  let bestValue = evaluate(normalMask) + .30;
  for (let mask = 0; mask < 1 << hand.length; mask++) {
    if (mask === normalMask) continue;
    const value = evaluate(mask);
    if (value > bestValue) {best = mask; bestValue = value;}
  }
  return hand.filter((_, index) => best & (1 << index)).map(card => card.instanceId);
}
