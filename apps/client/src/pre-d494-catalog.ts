import {createCatalog,HERO_TOKENS} from '../../../packages/engine/src/index.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import playtests from '../../../data/designs/dec10-base/pre-d494-playtests.json' with {type:'json'};

// The two staging builds shared a version number. Never interpret their
// checkpoints using today's battlecries or the current encounter deck.
export const preD494Hashes=[playtests.hash,playtests.earlier.hash];
const cache=new Map<string,Catalog>();
export function preD494Catalog(hash:string):Catalog|undefined{
  if(!preD494Hashes.includes(hash))return undefined;
  const saved=cache.get(hash);
  if(saved)return saved;
  const {cards,earlier}=playtests;
  const snapshot=hash===earlier.hash
    ?cards.filter(card=>!earlier.omit.includes(card.id)).map(card=>earlier.replace.find(old=>old.id===card.id)??card)
    :cards;
  const catalog={...createCatalog(snapshot),...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))};
  cache.set(hash,catalog);
  return catalog;
}
