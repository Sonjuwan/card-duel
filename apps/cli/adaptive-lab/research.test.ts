import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { strategicDeck, validateDeck } from '../../../packages/engine/src/index.ts';
import { PIRATE_CARDS, PIRATE_TOKENS } from '../../../packages/engine/src/pirate-cards.ts';
import bundled from '../../../data/cards/v0.32.0.json' with {type:'json'};
import { styles } from '../adaptive-policy.ts';
import { loadBundledCards, loadCards, professions } from './cards.ts';
import { casesPerGeneration, defaults, matchupAt, Research } from './research.ts';

const cards = loadBundledCards();
const settings = {...defaults, candidates:[2,1,1], groups:[1,1,1], nodes:2, independent:1};

test('all nine playable professions use 36 legal decks from the base catalog', () => {
  assert.equal(cards.version, 'v0.32.0');
  assert.equal(cards.hash, '52e32243288d514c85a741b6f686a4c3998add5412b57a7dbeac88fdce6f818f');
  assert.equal(cards.count, 382);
  assert.equal(cards.excludedExpansion, 153);
  assert.equal(Object.values(cards.catalog).filter(card => card.kind !== 'coin' &&
    card.collectible !== false && card.class === 'pirate').length, 25);
  assert.deepEqual(professions, ['warrior','shaman','pirate','paladin','hunter','druid','warlock','mage','priest']);
  assert.ok(!Object.values(cards.catalog).some(card => card.kind !== 'coin' && card.class === 'rogue' && card.collectible !== false));
  assert.ok(cards.catalog.pirate_trial_muster_sailor);
  const exported = JSON.stringify(Object.values(cards.catalog).filter(card => card.kind !== 'coin'));
  assert.equal(loadCards(exported, 'v0.32.0.json').hash, cards.hash);
  for (const hero of professions) {
    for (const style of Object.values(styles)) {
      const deck = strategicDeck(cards.catalog, hero, style, 638);
      validateDeck(deck, cards.catalog);
      assert.ok(deck.cards.some(id => {
        const card = cards.catalog[id];
        return card.kind !== 'coin' && card.class === hero;
      }));
    }
  }
});

test('the research catalog retains generated cards referenced by overflow, fallback, and hero replacement effects', () => {
  const baseCards: readonly {id: string}[] = bundled;
  const updated = baseCards.map(card => {
    switch (card.id) {
      case 'root_bloom':
        return {...card, effects: [{kind:'gainCrystal', amount:1, overflowCardId:'overflow_bloom'}]};
      case 'demon_seek':
        return {...card, effects: [{kind:'drawTribe', tribe:'demon', count:2, fallbackCardId:'lesser_imp'}]};
      case 'lord_jaraxxus':
        return {...card, battlecry: [{kind:'replaceHero', form:'jaraxxus', health:15, weaponCardId:'blood_fury'}]};
      default:
        return card;
    }
  });
  const catalog = loadCards(JSON.stringify([...updated, ...PIRATE_CARDS, ...PIRATE_TOKENS]), 'generated card fixture').catalog;
  assert.equal(catalog.overflow_bloom?.kind, 'spell');
  assert.equal(catalog.lesser_imp?.kind, 'minion');
  assert.equal(catalog.blood_fury?.kind, 'weapon');
});

test('every generation covers 36 deck types and nine generations cover all directed fixtures', () => {
  assert.equal(casesPerGeneration, 288);
  const seen = new Set<string>();
  for (let generation = 1; generation <= 9; generation++) {
    const own = new Set<string>();
    for (let cursor = 0; cursor < casesPerGeneration; cursor += 2) {
      const fixture = matchupAt(generation, cursor);
      assert.deepEqual(fixture, matchupAt(generation, cursor + 1));
      own.add(fixture.ownHero + ':' + fixture.own);
      seen.add(Object.values(fixture).join(':'));
    }
    assert.equal(own.size, 36);
  }
  assert.equal(seen.size, 1296);
});

test('nine professions play AI and deck fixtures, and a saved pirate fixture resumes identically', async () => {
  const root = mkdtempSync(join(tmpdir(), 't032-'));
  const normalize = (data: unknown) => JSON.stringify(data, (key, value) =>
    key === 'cpuMicros' || key === 'savedAt' ? undefined : value);
  try {
    const old = join(root, cards.hash + '.json');
    writeFileSync(old, '{"protocol":"t032-v1:1a59ee5"}');
    const research = new Research(cards, settings, root);
    const width = casesPerGeneration / professions.length;
    for (const [heroIndex, hero] of professions.entries()) {
      research.ledger.cursor = heroIndex * width;
      const length = research.ledger.results.length;
      await research.step();
      if (hero === 'pirate') {
        const folder = join(root, 'resume');
        const save = new Research(cards, settings, folder);
        copyFileSync(research.path, save.path);
        const resumed = new Research(cards, settings, folder);
        await resumed.step();
        await research.step();
        assert.equal(normalize(resumed.ledger), normalize(research.ledger));
      }
      while (research.ledger.results.length < length + 2) await research.step();
      const [ai, deck] = research.ledger.results.slice(-2);
      assert.equal(ai.ownHero, hero);
      assert.equal(deck.ownHero, hero);
      assert.equal(ai.opponentHero, professions[(heroIndex + 1) % professions.length]);
      assert.ok(ai.valid > 0 && deck.valid > 0);
      assert.deepEqual(ai.baseline.deck, ai.winner.deck);
      assert.equal(deck.baseline.strength, deck.winner.strength);
      assert.notDeepEqual(deck.baseline.deck, deck.winner.deck);
    }
    assert.equal(research.ledger.played, Object.keys(research.ledger.cache).length);
    assert.ok(research.ledger.reused > 0);
    assert.equal(readFileSync(old, 'utf8'), '{"protocol":"t032-v1:1a59ee5"}');
    console.log(JSON.stringify({played:research.ledger.played, reused:research.ledger.reused,
      valid:research.ledger.results.reduce((sum, row) => sum + row.valid, 0)}));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
