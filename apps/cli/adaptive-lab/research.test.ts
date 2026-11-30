import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { defaults, loadCards, Research } from './research.ts';

test('two generations, checkpoint replay and game accounting', async () => {
  const root = mkdtempSync(join(tmpdir(), 't032-'));
  try {
    const cards = loadCards(readFileSync(new URL('../../../data/cards/v0.31.0.json', import.meta.url), 'utf8'), 'v0.31.0.json');
    const settings = {...defaults, candidates:[2,1,1], groups:[1,1,1], nodes:2, independent:1};
    const continuous = new Research(cards, settings, join(root,'continuous'));
    let resumed = new Research(cards, settings, join(root,'resumed'));
    while (continuous.ledger.generation === 1) await continuous.step();
    copyFileSync(continuous.path, resumed.path);
    resumed = new Research(cards, settings, join(root,'resumed'));
    while (continuous.ledger.generation === 2) await continuous.step();
    while (resumed.ledger.generation === 2) await resumed.step();
    const normalize = (data: unknown) => JSON.stringify(data, (key, value) =>
      key === 'cpuMicros' || key === 'savedAt' ? undefined : value);
    assert.equal(normalize(continuous.ledger), normalize(resumed.ledger));
    const { ledger } = resumed;
    assert.equal(ledger.played, Object.keys(ledger.cache).length);
    assert.deepEqual([ledger.results.length, Object.keys(ledger.cells).length], [64, 16]);
    assert.ok(ledger.reused > 0);
    assert.ok(Object.values(ledger.cells).every(cell => cell.models.length > 1));
    assert.ok(ledger.results.every(result => result.candidates === 2));
    for (const result of ledger.results) {
      if (result.arm === 'ai') assert.deepEqual(result.baseline.deck, result.winner.deck);
      else assert.equal(result.baseline.strength, result.winner.strength);
    }
    console.log(JSON.stringify({played: ledger.played, reused: ledger.reused,
      actionChanges: ledger.results.filter(row => row.change).length,
      valid: ledger.results.reduce((sum, row) => sum + row.valid, 0),
      positive: ledger.results.filter(row => (row.delta ?? 0) > 0).length,
      negative: ledger.results.filter(row => (row.delta ?? 0) < 0).length,
      cpuSeconds: ledger.cpuMicros / 1e6}));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
