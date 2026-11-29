import {maxCardCopies} from '../engine/src/index.ts';
import type {Catalog,Deck} from '../engine/src/index.ts';

// Each pair keeps the same cost, card kind and neutral eligibility. Early
// opponents have fewer reach or multi-card payoff cards in their starting deck.
const substitutions=[
  ['peak_commando','moon_healer'],
  ['shadow_blade','moon_healer'],
  ['war_banner','iron_bear'],
  ['swift_horse','silver_gorilla'],
  ['reef_charger','earth_mage'],
] as const;
const replacementsPerStage=[3,2,2,1,1];

export function dawnIntroDeck(deck:Deck,catalog:Catalog,stage:number,pool:ReadonlySet<string>):Deck{
  let remaining=replacementsPerStage[stage-1]??0;
  if(!remaining)return deck;
  const cards=[...deck.cards];
  for(const [source,destination] of substitutions){
    if(!remaining)break;
    const at=cards.indexOf(source),card=catalog[destination],original=catalog[source];
    if(at<0||!pool.has(destination)||card?.kind!=='minion'||original?.kind!=='minion'||card.cost!==original.cost||
      card.class!==original.class||card.collectible===false||
      cards.filter(id=>id===destination).length>=maxCardCopies(card))continue;
    cards[at]=destination;
    remaining--;
  }
  return {...deck,cards};
}
