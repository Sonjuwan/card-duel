import { createHash } from 'node:crypto';
import { createCatalog, deckCards, PLAYABLE_HERO_CLASSES, strategicDeck } from '../../../packages/engine/src/index.ts';
import type { Card, HeroClass } from '../../../packages/engine/src/index.ts';
import { PIRATE_CARDS, PIRATE_TOKENS } from '../../../packages/engine/src/pirate-cards.ts';
import expansion from '../../../data/progression/t1100-expansion-rewards.json' with {type:'json'};
import bundled from '../../../data/cards/v0.32.0.json' with {type:'json'};
import { strategies, styles } from '../adaptive-policy.ts';

export const professions = PLAYABLE_HERO_CLASSES;
const expansionIds = new Set(expansion.map(card => card.id));
const singleCardReferences = new Set([
  'cardId', 'excludeCardId', 'fallbackCardId', 'overflowCardId', 'summonOnKill', 'weaponCardId',
]);

function references(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(references);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => {
    if (singleCardReferences.has(key) && typeof item === 'string') return [item];
    if (key === 'cardIds' && Array.isArray(item)) return item.filter(id => typeof id === 'string');
    return references(item);
  });
}

export function loadCards(raw: string, filename: string) {
  const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  const source = createCatalog(Array.isArray(parsed) ? parsed : parsed?.cards);
  const collectible = Object.values(source).filter((card): card is Exclude<Card, {kind:'coin'}> =>
    card.kind !== 'coin' && card.collectible !== false);
  const base = collectible.filter(card => !expansionIds.has(card.id) && card.class !== 'rogue');
  const included = new Set(base.map(card => card.id));
  const tokens: Exclude<Card, {kind:'coin'}>[] = [];
  const pending = [...base.flatMap(references)];
  // Some pirate tokens are created by the engine's delayed-effect handlers.
  pending.push(...PIRATE_TOKENS.map(card => card.id));
  while (pending.length) {
    const id = pending.pop()!;
    if (included.has(id)) continue;
    const card = source[id];
    if (!card || card.kind === 'coin') continue;
    if (card.collectible !== false || expansionIds.has(id)) {
      throw Error(`기본판 효과가 연구 범위 밖의 수집 카드 ${id}를 참조합니다.`);
    }
    tokens.push(card);
    included.add(id);
    pending.push(...references(card));
  }
  const catalog = createCatalog([...base, ...tokens]);
  for (const hero of professions) {
    if (!deckCards(catalog, hero).some(card => card.class === hero)) {
      throw Error(`카드 파일에 ${hero} 직업 카드가 없습니다.`);
    }
    for (const strategy of strategies) strategicDeck(catalog, hero, styles[strategy], 638);
  }
  if (base.some(card => card.class === 'pirate')) {
    for (const token of PIRATE_TOKENS) {
      if (!catalog[token.id]) throw Error(`해적 판정에 필요한 생성 카드 ${token.id}가 없습니다.`);
    }
  }
  const version = typeof parsed?.version === 'string' ? parsed.version : filename.match(/v\d+\.\d+\.\d+/)?.[0] ?? '버전 정보 없음';
  const hash = createHash('sha256').update(JSON.stringify(catalog)).digest('hex');
  return {catalog, hash, version, filename, count: base.length, tokens: tokens.length,
    excludedExpansion: collectible.filter(card => expansionIds.has(card.id)).length,
    excludedRogue: collectible.filter(card => card.class === 'rogue' && !expansionIds.has(card.id)).length};
}

export function loadBundledCards() {
  return loadCards(JSON.stringify([...bundled, ...PIRATE_CARDS, ...PIRATE_TOKENS]), '웨이룬 기본·오리지널 v0.32.0');
}

export type CardInput = ReturnType<typeof loadCards>;

export function parseProfession(input: string): HeroClass {
  const hero = professions.find(profession => profession === input);
  if (!hero) throw Error(`연구 직업을 선택하세요. ${professions.join(', ')}`);
  return hero;
}
