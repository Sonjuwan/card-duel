import { readFileSync } from 'node:fs';
import { HERO_TOKENS } from '../packages/engine/src/hero-powers.ts';

const folder = new URL('../data/cards/', import.meta.url);
const { file } = JSON.parse(readFileSync(new URL('active.json', folder), 'utf8'));
const cards = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
console.log(JSON.stringify({ file, cards: [...cards, ...HERO_TOKENS] }));
