import {createContext,useContext} from 'react';
import type {Card,Catalog} from '../../../packages/engine/src/index.ts';
import oldClassCards from '../../../data/cards/v0.33.0.json' with {type:'json'};
import regionalReview from '../../../data/designs/dec10-base/t230-presentation-review.json' with {type:'json'};
import roster from '../../../data/designs/dec10-base/roster.json' with {type:'json'};
import selectedNames from '../../../data/designs/t2350/card-names.json' with {type:'json'};
import nameChanges from '../../../data/designs/t2350/changes.json' with {type:'json'};
import chapterNames from '../../../data/prairie/story/presentation-names.json' with {type:'json'};
import {REFERENCE_CARDS} from './reference-art-data.ts';
import {keywords,tribes} from './data.ts';


const t2350Names:Readonly<Record<string,string>>=selectedNames;
const wayruneNames:Readonly<Partial<Record<string,string>>>={
  ...chapterNames,
  clockwork_smith:'태엽 장치 정비사',
  rocket_raider:'로켓 돌격병',
  crowd_recruiter:'전열 교란병',
  big_game_hunter:'거인 사냥꾼',
  ...chapterNames,
};
const preT112Names=new Map(oldClassCards.map(card=>[card.id,card.name]));
// D504 approved labels. Keep printed combat names and previous search keys intact.
export const regionalReviewNames:Readonly<Partial<Record<string,string>>>=regionalReview.names;
const regionalAliases:Readonly<Partial<Record<string,readonly string[]>>>=roster.aliases;
const previousNames=new Map(nameChanges.map(change=>[change.id,change.before]));

/** Prefer the Wayrune presentation labels, then the existing T2350 name policy. */
export const ClassicNamesContext=createContext(true);
export function displayCardName(card:Card,classic:boolean):string{
  const regionalName=regionalReviewNames[card.id];
  if(regionalName)return regionalName;
  const oldName=preT112Names.get(card.id);
  if(oldName!==undefined&&oldName!==card.name)return card.name;
  const name=wayruneNames[card.id];
  if(name)return name;
  if(t2350Names[card.id]===card.name)return card.name;
  return classic?(REFERENCE_CARDS[card.id]?.name??card.name):card.name;
}
export function useCardName(card:Card):string{return displayCardName(card,useContext(ClassicNamesContext));}

// Search both names regardless of the display preference, and accept words in any order.
const normalizeSearch=(text:string)=>text.normalize('NFKC').toLocaleLowerCase().trim();
export function cardSearchTerms(query:string):string[]{return normalizeSearch(query).split(/\s+/u).filter(Boolean);}
export const coinDescription='이번 턴에 마나 1을 얻습니다.';
// Catalog definitions are replaced on catalog load. Weak keys let an old catalog
// and its index be collected together, even when the new one reuses card IDs.
const searchFields=new WeakMap<Card,readonly string[]>();
function indexSearchFields(card:Card):readonly string[]{
  const cached=searchFields.get(card);
  if(cached)return cached;
  const fields=[card.id,card.name,displayCardName(card,true),...(regionalAliases[card.id]??[])];
  const previous=previousNames.get(card.id);
  if(previous)fields.push(previous);
  fields.push(card.kind==='coin'?coinDescription:card.description);
  if(card.kind!=='coin'){
    if(card.detailDescription)fields.push(card.detailDescription);
    if(card.description.includes('속공')||card.kind==='minion'&&card.keywords?.includes('rush'))fields.push('돌파');
  }
  if(card.kind==='minion'){
    if(card.tribe==='pirate')fields.push('해적');
    fields.push(tribes[card.tribe],...((card.keywords??[]).map(k=>keywords[k])));
    if(card.battlecry?.length)fields.push('전투의 함성');
    if(card.deathrattle?.length)fields.push('죽음의 메아리');
  }
  if(card.kind==='weapon'&&card.battlecry?.length)fields.push('전투의 함성');
  const normalized=fields.map(field=>normalizeSearch(field).replace(/[\s_-]+/gu,''));
  searchFields.set(card,normalized);
  return normalized;
}
export function matchesCardSearch(card:Card,terms:readonly string[]):boolean{
  if(!terms.length)return true;
  const normalized=indexSearchFields(card);
  return terms.every(term=>{
    const compact=term.replace(/[\s_-]+/gu,'');
    return normalized.some(field=>field.includes(compact));
  });
}


const historyNames=new WeakMap<Catalog,{names:Map<string,string>;pattern:RegExp}>();
/** Translate names already present in public history without changing saves. */
export function classicHistoryText(text:string,catalog:Catalog):string{
  let labels=historyNames.get(catalog);
  if(!labels){
    const names=new Map(Object.values(catalog).flatMap(card=>{
      const name=displayCardName(card,true);
      return name===card.name?[]:[[card.name,name] as const];
    }));
    const escaped=[...names.keys()].sort((a,b)=>b.length-a.length).map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    if(!escaped.length)return text;
    labels={names,pattern:new RegExp(escaped.join('|'),'gu')};
    historyNames.set(catalog,labels);
  }
  return text.replace(labels.pattern,name=>labels.names.get(name)??name);
}
