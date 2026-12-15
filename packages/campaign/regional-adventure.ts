import classRewards from '../../data/designs/dec10-base/class-reward-order.json' with {type:'json'};
import canonical from '../../data/designs/dec10-base/d413-encounters.json' with {type:'json'};
import roster from '../../data/designs/dec10-base/roster.json' with {type:'json'};
import regionSlots from '../../data/designs/dec10-base/regions.json' with {type:'json'};
import {validateDeck} from '../engine/src/index.ts';
import type {BotDifficulty,Catalog,Deck,HeroClass,GameState} from '../engine/src/index.ts';

export const collectionRegions=regionSlots;
const cardRegions=new Map(collectionRegions.flatMap(region=>Object.values(region.slots).flat().map(id=>[id,region] as const)));
export const regionalCardOrigin=(id:string)=>cardRegions.get(id);
export const regionalRarities=['common','rare','epic','legendary'] as const;
export type RegionalRarity=(typeof regionalRarities)[number];
export const regionalDifficulty:Readonly<Record<RegionalRarity,BotDifficulty>>={common:10,rare:15,epic:20,legendary:25};
export type RegionalEncounter={
  id:string;regionId:string;opponent:string;heroClass:HeroClass;rarity:RegionalRarity;
  featuredCardId:string;rewardCardId:string;deck:Readonly<Record<string,number|undefined>>;
};
export const regionalOpponents=canonical.encounters as RegionalEncounter[];
export const regionalOpponentById=new Map(regionalOpponents.map(e=>[e.id,e]));
export const regionalSearchDelay=5*60*1000;
const whole=10000;

type ClassProgress={xp:number;games?:number;wins?:number;carryXp?:number};
export const regionalWinsPerQuest=5;
export const regionalXpPerWin=40;
export const regionalQuestBonusXp=300;
export const regionalXpPerUnlock=100;

export function regionalClassProgress(progress:RegionalProgress,hero:HeroClass){
  const current=progress.classes[hero];
  const xp=current?.xp??0;
  const wins=current?.wins??0;
  return {xp,wins,questWins:wins%regionalWinsPerQuest,carryXp:current?.carryXp??xp%regionalXpPerUnlock};
}
export type RegionalTicket={
  id:string;encounterId:string;regionId:string;seed:number;searchedAt:number;playerDeck:Deck;opponentDeck:Deck;
  opponentName:string;rarity:RegionalRarity;featuredCardId:string;rewardCardId:string;
};
export type RegionalProgress={
  collected:string[];
  regionWins:Partial<Record<string,number>>;
  classes:Partial<Record<HeroClass,ClassProgress>>;
  classCards:string[];
  activeQuestHero?:HeroClass;
  activeQuestWins?:number;
  unreadCards?:string[];
  placementVersion?:1;
  nextSearchAt:number;
  active?:RegionalTicket;
};
export const newRegionalProgress=():RegionalProgress=>({collected:[],regionWins:{},classes:{},classCards:[],nextSearchAt:0});

export const regionalQuestHeroes:readonly HeroClass[]=Object.keys(classRewards) as HeroClass[];
export function regionalActiveQuest(progress:RegionalProgress){
  const hero=progress.activeQuestHero??regionalQuestHeroes.find(hero=>regionalClassProgress(progress,hero).questWins>0)??regionalQuestHeroes[0];
  return {hero,wins:progress.activeQuestWins??regionalClassProgress(progress,hero).questWins};
}

export function regionalDeck(encounter:RegionalEncounter,catalog:Catalog):Deck{
  const deck={heroClass:encounter.heroClass,cards:Object.entries(encounter.deck).flatMap(([id,n])=>Array<string>(n??0).fill(id))};
  validateDeck(deck,catalog);
  if(deck.cards.length!==30||!deck.cards.includes(encounter.featuredCardId)||encounter.featuredCardId!==encounter.rewardCardId)
    throw Error('조우 목표와 보상이 일치하지 않습니다.');
  return deck;
}

/** D415 collection policy. The returned integer basis points are the actual
 * distribution used by both the picker and its on-screen percentages. */
export function regionalDistribution(progress:RegionalProgress,regionId:string){
  const entries=regionalOpponents.filter(e=>e.regionId===regionId);
  const owned=new Set(progress.collected);
  // Keep normal collection complete in each region. Only all nine finished
  // together unlock replay, with the same weighted picker and cooldown.
  const replay=entries.length>0&&regionalOpponents.every(e=>owned.has(e.rewardCardId));
  const poolEntries=replay?regionalOpponents:entries;
  const pools=regionalRarities.map(rarity=>poolEntries.filter(e=>e.rarity===rarity&&(replay||!owned.has(e.rewardCardId))));
  const has=(rarities:readonly RegionalRarity[])=>entries.some(e=>rarities.includes(e.rarity)&&owned.has(e.rewardCardId));
  const wins=progress.regionWins[regionId]??0;
  const guarantee=wins>=7&&pools[3].length&&!has(['legendary'])?'legendary':
    wins>=3&&(pools[2].length||pools[3].length)&&!has(['epic','legendary'])?'epic':null;
  const steps=Math.min(6,wins);
  const weights=(replay?pools.map(pool=>pool.length):[55-3*steps,28+steps,13+steps,4+steps]).map((weight,i)=>
    pools[i].length&&(guarantee==='legendary'?i===3:guarantee==='epic'?i>=2:true)?weight:0);
  const total=weights.reduce((sum,weight)=>sum+weight,0);
  if(!total)return {replay,guarantee,rows:regionalRarities.map((rarity,i)=>({rarity,chance:0,pool:pools[i]})),complete:true};
  const rounded=weights.map((weight,index)=>({index,chance:Math.floor(weight*whole/total),fraction:weight*whole%total}));
  const leftover=whole-rounded.reduce((sum,row)=>sum+row.chance,0);
  for(const row of rounded.slice().sort((a,b)=>b.fraction-a.fraction||a.index-b.index).slice(0,leftover))row.chance++;
  return {replay,guarantee,rows:regionalRarities.map((rarity,i)=>({rarity,chance:rounded[i].chance,pool:pools[i]})),complete:false};
}

export function beginRegionalSearch(progress:RegionalProgress,regionId:string,playerDeck:Deck,catalog:Catalog,options:{
  id:string;seed:number;now:number;draw:(upper:number)=>number;
}):RegionalProgress{
  if(progress.active||options.now<progress.nextSearchAt)throw Error('진행 중인 조우나 재탐색 대기 시간이 있습니다.');
  if(!collectionRegions.some(r=>r.id===regionId))throw Error('알 수 없는 지역입니다.');
  validateDeck(playerDeck,catalog);
  const distribution=regionalDistribution(progress,regionId);
  if(distribution.complete)throw Error('지역 수집을 완료했습니다.');
  const draw=(upper:number)=>{
    const value=options.draw(upper);
    if(!Number.isInteger(value)||value<0||value>=upper)throw Error('탐색 추첨 범위를 벗어났습니다.');
    return value;
  };
  let roll=distribution.replay?0:draw(whole);
  const row=distribution.rows.find(entry=>(roll-=entry.chance)<0)!;
  const encounter=distribution.replay?regionalOpponents[draw(regionalOpponents.length)]:row.pool[draw(row.pool.length)];
  return {...progress,nextSearchAt:options.now+regionalSearchDelay,active:{
    id:options.id,seed:options.seed,regionId:encounter.regionId,searchedAt:options.now,playerDeck:structuredClone(playerDeck),
    encounterId:encounter.id,opponentDeck:regionalDeck(encounter,catalog),opponentName:encounter.opponent,rarity:encounter.rarity,
    featuredCardId:encounter.featuredCardId,rewardCardId:encounter.rewardCardId,
  }};
}

export function candidateCards(catalog:Catalog){
  return roster.cardIds.map(id=>catalog[id]).filter(card=>card!==undefined&&card.kind!=='coin');
}

export function regionalClassUnlockOrder(catalog:Catalog,hero:HeroClass,owned:readonly string[]){
  const acquired=new Set(owned);
  const ids=hero==='pirate'?[]:classRewards[hero];
  return ids.map(id=>catalog[id]).filter(card=>card&&card.kind!=='coin'&&card.class===hero&&card.rarity!=='basic'&&!acquired.has(card.id));
}

export type RegionalSettlement={progress:RegionalProgress;commonCard?:string;classCards:string[];xp:number};
export function settleRegionalBattle(progress:RegionalProgress,id:string,state:Pick<GameState,'phase'|'winner'|'reason'>,catalog:Catalog):RegionalSettlement{
  const ticket=progress.active;
  if(!ticket||ticket.id!==id||state.phase!=='finished')return {progress,classCards:[],xp:0};
  const {active:_,...next}=progress;
  const normalWin=state.winner===0&&state.reason!=='concede';
  const commonCard=state.winner===0&&!next.collected.includes(ticket.rewardCardId)?ticket.rewardCardId:undefined;
  if(commonCard){
    next.collected=[...next.collected,commonCard];
    next.regionWins={...next.regionWins,[ticket.regionId]:(next.regionWins[ticket.regionId]??0)+1};
  }
  const classCards:string[]=[];
  let xp=0;
  if(normalWin){
    const hero=ticket.playerDeck.heroClass;
    const old=regionalClassProgress(next,hero);
    const wins=old.wins+1;
    const quest=regionalActiveQuest(next);
    const questWins=quest.wins+Number(hero===quest.hero);
    const completed=questWins===regionalWinsPerQuest;
    next.activeQuestHero=completed?regionalQuestHeroes[(regionalQuestHeroes.indexOf(quest.hero)+1)%regionalQuestHeroes.length]:quest.hero;
    next.activeQuestWins=completed?0:questWins;
    xp=regionalXpPerWin+(completed?regionalQuestBonusXp:0);
    const availableXp=old.carryXp+xp;
    const unlocked=regionalClassUnlockOrder(catalog,hero,next.classCards).slice(0,Math.floor(availableXp/regionalXpPerUnlock));
    classCards.push(...unlocked.map(card=>card.id));
    next.classes={...next.classes,[hero]:{...next.classes[hero],xp:old.xp+xp,wins,carryXp:availableXp-classCards.length*regionalXpPerUnlock}};
    next.classCards=[...next.classCards,...classCards];
  }
  const acquired=[...(commonCard?[commonCard]:[]),...classCards];
  if(acquired.length)next.unreadCards=[...new Set([...(next.unreadCards??[]),...acquired])];
  return {progress:next,commonCard,classCards,xp};
}

export function candidateOwnedDeck(catalog:Catalog,progress:RegionalProgress,deck:Deck){
  const unlocked=new Set([...progress.collected,...progress.classCards]);
  const available=Object.fromEntries(candidateCards(catalog).filter(c=>c.rarity==='basic'||unlocked.has(c.id)).map(c=>[c.id,c]));
  validateDeck(deck,available);
}
