import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {createCatalog,HERO_CLASSES,strategicDeck,validateDeck} from '../../packages/engine/src/index.ts';
import type {Card,Deck,DeckStyle,HeroClass} from '../../packages/engine/src/index.ts';
import {hasUnconditionalStartClear} from '../../packages/engine/src/bot-research-use.ts';

const program = JSON.parse(readFileSync(new URL('../../research-program.json', import.meta.url),'utf8')) as {version:string};
export const programVersion = program.version;
export const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const root = new URL('../../', import.meta.url);
const bundled = {catalog:new URL('data/cards/v0.36.0.json',root),roster:new URL('data/designs/dec10-base/roster.json',root)};
const engine = new URL('packages/engine/src/',root);
const fingerprint = (files: URL[]) => hash(files.map(file=>hash(readFileSync(file))).join('\n'));
export const rulesHash = fingerprint(readdirSync(engine).filter(name=>name.endsWith('.ts')&&!/^bot(?:-.*)?\.ts$/.test(name)).sort().map(name=>new URL(name,engine)));
export const policyHash = fingerprint(['bot.ts','bot-profile.ts','bot-research-use.ts'].map(name=>new URL(name,engine)));

export type ResearchPool = ReturnType<typeof readPool>;
export function readPool(selection?: {catalog:string;roster:string}|{legacy:'v0.35.0'}) {
  const legacy = selection && 'legacy' in selection ? selection.legacy : undefined;
  if (legacy && legacy !== 'v0.35.0') throw Error('Unknown historical research catalog.');
  const sources = selection && 'roster' in selection ? selection : bundled;
  const raw = readFileSync(legacy ? new URL('data/cards/v0.35.0.json',root) : sources.catalog);
  const cards = JSON.parse(raw.toString()) as Exclude<Card,{kind:'coin'}>[];
  const catalog = createCatalog(cards);
  const rosterBytes = legacy ? undefined : readFileSync(sources.roster);
  const roster: {version:string;cardIds:string[]} = rosterBytes ? JSON.parse(rosterBytes.toString())
    : {version:legacy!,cardIds:cards.filter(card=>card.collectible!==false).map(card=>card.id)};
  if(!Array.isArray(roster.cardIds))throw Error('Research roster must list card IDs.');
  const active = new Set(roster.cardIds);
  if (!/^v\d+\.\d+\.\d+$/.test(roster.version) || !Array.isArray(roster.cardIds) || !active.size
      || active.size!==roster.cardIds.length || [...active].some(id=>!catalog[id] || catalog[id].kind==='coin' || catalog[id].collectible===false)) {
    throw Error('Research roster contains missing, duplicate or noncollectible card IDs.');
  }
  const activeCards = cards.filter(card=>active.has(card.id));
  const original = activeCards.filter(card=>card.rarity!=='basic');
  if (!selection && (cards.length!==632 || active.size!==403 || original.length!==270
      || original.filter(card=>card.class==='neutral').length!==135
      || HERO_CLASSES.some(hero=>activeCards.filter(card=>card.class===hero).length!==25))) {
    throw Error('Bundled D414 roster must match the approved 403-card breakdown.');
  }
  const info = {programVersion, rulesHash, policyHash, version:roster.version, activeCards:active.size,
    definitions:cards.length, catalogHash:hash(raw), rosterHash:hash(rosterBytes??JSON.stringify(roster))};
  return {info, id:hash(JSON.stringify({...info,programVersion:undefined,policyHash:undefined})), active, cards, catalog, raw, roster, rosterBytes};
}

export function researchDeck(pool: ResearchPool, hero: HeroClass, style: DeckStyle, seed: number) {
  const selectable = Object.fromEntries(Object.entries(pool.catalog).map(([id,card])=>
    [id,pool.active.has(id)||card.kind==='coin'||card.collectible===false?card:{...card,collectible:false}]));
  const deck = strategicDeck(selectable,hero,style,seed);
  checkResearchDeck(pool,deck);
  return deck;
}

export function legendaryDeckWithStartClear(pool:ResearchPool, hero:HeroClass, seed:number):Deck {
  const base=researchDeck(pool,hero,'legendary',seed);
  const clear=pool.cards.find(card=>pool.active.has(card.id)&&card.class==='neutral'
    &&card.rarity!=='legendary'&&hasUnconditionalStartClear(card));
  if(!clear)throw Error('No approved neutral start-of-turn clear with a two-copy limit.');
  const cards=[...base.cards];
  const missing=2-cards.filter(id=>id===clear.id).length;
  const replacements=cards.map((id,index)=>({card:pool.catalog[id],index}))
    .filter(({card})=>card.kind==='minion'&&card.id!==clear.id&&card.rarity!=='legendary')
    .sort((a,b)=>Math.abs(a.card.cost-clear.cost)-Math.abs(b.card.cost-clear.cost)
      ||cards.filter(id=>id===b.card.id).length-cards.filter(id=>id===a.card.id).length
      ||a.index-b.index);
  if(replacements.length<missing)throw Error('Not enough replaceable minions in the legendary deck.');
  for(const {index} of replacements.slice(0,missing))cards[index]=clear.id;
  const deck={...base,cards};
  checkResearchDeck(pool,deck);
  return deck;
}

export function checkResearchDeck(pool: ResearchPool, deck: Deck) {
  const missing = deck.cards.filter(id=>!pool.active.has(id));
  if(missing.length) throw Error('Cards outside approved roster: '+[...new Set(missing)].join(', '));
  validateDeck(deck,pool.catalog);
}

type Encounter = {id:string; regionId:string; rarity:string; heroClass:HeroClass; opponent:string;
  featuredCardId:string; rewardCardId:string; deck:Record<string,number>};
export function approvedEncounters(pool:ResearchPool) {
  const raw = readFileSync(new URL('data/designs/dec10-base/regional-encounters.json',root));
  const data = JSON.parse(raw.toString()) as {encounters:Encounter[]};
  const regions = Map.groupBy(data.encounters,row=>row.regionId);
  if (data.encounters.length!==135 || new Set(data.encounters.map(row=>row.id)).size!==135
      || new Set(data.encounters.map(row=>row.featuredCardId)).size!==135 || regions.size!==9
      || [...regions.values()].some(rows=>Object.entries({common:6,rare:4,epic:3,legendary:2}).some(([rarity,n])=>rows.filter(row=>row.rarity===rarity).length!==n))) {
    throw Error('Invalid D413 encounter distribution.');
  }
  return {hash:hash(raw), entries:data.encounters.map(row=>{
    const deck = {heroClass:row.heroClass,cards:Object.entries(row.deck).flatMap(([id,count])=>Array<string>(count).fill(id))};
    checkResearchDeck(pool,deck);
    const target=pool.catalog[row.featuredCardId];
    if (!deck.cards.includes(row.featuredCardId)||row.featuredCardId!==row.rewardCardId
        ||!target||target.kind==='coin'||target.rarity!==row.rarity) throw Error('Invalid encounter: '+row.id);
    return {...row, deck};
  })};
}
