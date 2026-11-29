import source from '../../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import type {Card,Tribe} from '../engine/src/index.ts';

export const dawnTribes:Readonly<Record<string,Tribe>>={
  없음:'none',야수:'beast',악마:'demon',용족:'dragon',멀록:'murloc',해적:'pirate',
  토템:'totem',기계:'mech',언데드:'undead',정령:'elemental',
};

export function dawnTokenDefinitions(stage:number):Exclude<Card,{kind:'coin'}>[]{
  return source.tokens.filter(token=>token.stage_id===stage).map(token=>{
    const base={id:token.id,name:token.name,cost:token.cost,description:token.display_text,
      rarity:'common' as const,class:'neutral' as const,collectible:false as const};
    // The supplied tokens have no intrinsic effects. A spell or hero power
    // granting a temporary keyword owns that rule, not the token definition.
    if(token.effect||token.collectible||token.deckEligible||token.adventureAiDeckEligible||token.class!=='공용')throw new Error(`지원하지 않는 모험 토큰: ${token.id}`);
    if(token.kind==='weapon'&&token.attack!=null&&token.durability!=null)return {...base,kind:'weapon',attack:token.attack,durability:token.durability};
    if(token.kind==='minion'&&token.attack!=null&&token.health!=null&&token.tribe&&dawnTribes[token.tribe]){
      return {...base,kind:'minion',attack:token.attack,health:token.health,tribe:dawnTribes[token.tribe]};
    }
    throw new Error(`잘못된 모험 토큰: ${token.id}`);
  });
}
