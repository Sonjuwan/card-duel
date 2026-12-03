import type { Action, Catalog, PlayerView } from '../../../packages/engine/src/index.ts';
import type { Strategy } from '../adaptive-policy.ts';

export interface OpeningRule {
  choice: 'minion-choice' | 'hold-minion' | 'deploy-minion';
  board: 'ahead' | 'level' | 'behind';
  style?: Strategy;
  largerBodyAtNoHigherPrintedCost?: true;
  waitUntilMatch?: true;
}

export interface OpeningOpportunity {
  choice: OpeningRule['choice'];
  board: OpeningRule['board'];
  style: Strategy;
  turn: number;
  revision: number;
  largerBodyAtNoHigherPrintedCost: boolean;
}

export type OpeningRollout = 'probe' | OpeningRule;

/** Compare the first eligible ranked minion decision in turns two to four. */
export function openingPair(view: PlayerView, catalog: Catalog, ranked: Action[], style: Strategy) {
  if (view.phase !== 'playing' || view.turn < 3 || view.turn > 8) return;
  const [primary] = ranked;
  const minionId = (action: Action | undefined) => {
    if (action?.type !== 'playCard') return;
    const held = view.self.hand.find(card => card.instanceId === action.instanceId);
    if (held && catalog[held.cardId]?.kind === 'minion') return held.cardId;
  };
  const deployed = minionId(primary);
  let alternate: Action | undefined;
  let choice: OpeningRule['choice'];
  if (deployed) {
    alternate = ranked.find(action => {
      const id = minionId(action);
      return id !== undefined && id !== deployed;
    });
    choice = alternate ? 'minion-choice' : 'hold-minion';
    alternate ??= ranked.find(action => action.type === 'endTurn');
  } else if (primary?.type === 'endTurn') {
    alternate = ranked.find(action => minionId(action) !== undefined);
    choice = 'deploy-minion';
  } else return;
  if (!alternate) return;
  const value = (minions: PlayerView['self']['board']) =>
    minions.reduce((total, minion) => total + minion.attack + minion.health, 0);
  const gap = value(view.self.board) - value(view.opponent.board);
  const primaryMinion = deployed ? catalog[deployed] : undefined;
  const alternateId = minionId(alternate);
  const alternateMinion = alternateId ? catalog[alternateId] : undefined;
  const largerBodyAtNoHigherPrintedCost = primaryMinion?.kind === 'minion' && alternateMinion?.kind === 'minion'
    && alternateMinion.cost <= primaryMinion.cost
    && alternateMinion.attack + alternateMinion.health > primaryMinion.attack + primaryMinion.health;
  const opportunity: OpeningOpportunity = {
    choice, board: gap > 0 ? 'ahead' : gap < 0 ? 'behind' : 'level', style,
    turn: view.turn, revision: view.revision, largerBodyAtNoHigherPrintedCost,
  };
  return {primary, alternate, opportunity};
}

export function matchesOpeningRule(opportunity: OpeningOpportunity, rule: OpeningRule) {
  return opportunity.choice === rule.choice && opportunity.board === rule.board
    && (rule.style === undefined || opportunity.style === rule.style)
    && (!rule.largerBodyAtNoHigherPrintedCost || opportunity.largerBodyAtNoHigherPrintedCost);
}

export function parseOpeningRule(input: unknown): OpeningRule {
  if (!input || typeof input !== 'object') throw Error('Invalid opening rule');
  const {choice, board, style, largerBodyAtNoHigherPrintedCost, waitUntilMatch} = input as OpeningRule;
  if (!['minion-choice', 'hold-minion', 'deploy-minion'].includes(choice)
      || !['ahead', 'level', 'behind'].includes(board)
      || (style !== undefined && !['aggro', 'midrange', 'control', 'big'].includes(style))
      || (waitUntilMatch !== undefined && waitUntilMatch !== true)
      || (largerBodyAtNoHigherPrintedCost !== undefined && (largerBodyAtNoHigherPrintedCost !== true || choice !== 'minion-choice'))) {
    throw Error('Invalid opening rule');
  }
  return {choice, board, ...(style !== undefined && {style}),
    ...(largerBodyAtNoHigherPrintedCost && {largerBodyAtNoHigherPrintedCost}),
    ...(waitUntilMatch && {waitUntilMatch})};
}
