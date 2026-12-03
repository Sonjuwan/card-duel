import assert from 'node:assert/strict';
import test from 'node:test';
import { strategicDeck } from '../../../packages/engine/src/index.ts';
import { loadBundledCards } from './cards.ts';
import { runGame } from './game.ts';
import { matchesOpeningRule, parseOpeningRule } from './opening-rollout.ts';
import type { GameJob, GameResult } from './game.ts';

test('opening rollout executes the frozen alternate only in its matching public situation', () => {
  const {catalog} = loadBundledCards();
  const job: GameJob = {
    decks: [strategicDeck(catalog,'warrior','aggression',638), strategicDeck(catalog,'mage','control',777)],
    own: 'aggro', seed: 20261203, seat: 0, strength: 0, nodes: 6, trace: false,
  };
  const probe = runGame(catalog,{...job, openingRollout:'probe'});
  assert.ok(probe.rollout?.applied);
  const {choice, board, style} = probe.rollout;
  const frozen = runGame(catalog,{...job, openingRollout:{choice, board, style}});
  const result = ({score,moves,turns,truncated}:GameResult) => ({score,moves,turns,truncated});
  assert.deepEqual(frozen.rollout,probe.rollout);
  assert.deepEqual(result(frozen),result(probe));

  const baseline = runGame(catalog,job);
  const nonmatching = runGame(catalog,{...job, openingRollout:{choice,board,style:'control'}});
  assert.equal(nonmatching.rollout?.applied,false);
  assert.equal(nonmatching.rollout?.revision,probe.rollout.revision);
  assert.deepEqual(result(nonmatching),result(baseline));
});

test('the printed-body gate excludes weaker or more expensive alternatives', () => {
  const rule = parseOpeningRule({
    choice: 'minion-choice', board: 'behind', style: 'control', largerBodyAtNoHigherPrintedCost: true,
  });
  const choice = {choice: 'minion-choice', board: 'behind', style: 'control', turn: 5, revision: 12} as const;
  assert.equal(matchesOpeningRule({...choice, largerBodyAtNoHigherPrintedCost: true}, rule), true);
  assert.equal(matchesOpeningRule({...choice, largerBodyAtNoHigherPrintedCost: false}, rule), false);
  assert.throws(() => parseOpeningRule({...rule, choice: 'hold-minion'}));
});

test('waiting for a match leaves the first nonmatching decision alone and changes a later choice', () => {
  const {catalog} = loadBundledCards();
  const seed = 1288340562;
  const job: GameJob = {
    decks: [strategicDeck(catalog,'druid','control',638), strategicDeck(catalog,'warlock','aggression',seed)],
    own: 'control', seed, seat: 1, strength: 0, nodes: 6, trace: false,
  };
  const rule = parseOpeningRule({
    choice: 'minion-choice', board: 'behind', style: 'control', largerBodyAtNoHigherPrintedCost: true,
  });
  const first = runGame(catalog,{...job, openingRollout:rule});
  const awaited = runGame(catalog,{...job, openingRollout:{...rule, waitUntilMatch:true}});
  assert.equal(first.rollout?.applied,false);
  assert.equal(awaited.rollout?.applied,true);
  assert.ok(awaited.rollout.revision > first.rollout.revision);
});
