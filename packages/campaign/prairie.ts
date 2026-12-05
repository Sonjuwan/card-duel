import portraits from '../../data/prairie/d190-portraits.json' with {type:'json'};
import manifest from '../../data/prairie/d184.json' with {type:'json'};
import {adventureAiLevel} from './difficulty.ts';
import {createCatalog,HERO_TOKENS,validateDeck} from '../engine/src/index.ts';
import type {BotDifficulty,Card,Catalog,Deck,Effect,HeroClass,HeroPower,TargetRule} from '../engine/src/index.ts';
import type {GameSeatOptions} from '../engine/src/engine.ts';

type Minion=Extract<Card,{kind:'minion'}>;
export const PRAIRIE_LEGACY_XP_MULTIPLIER=10;
const PRAIRIE_WIN_XP=100;
export const prairieStages=manifest.stages.map(stage=>({...stage,xp:stage.xp*PRAIRIE_LEGACY_XP_MULTIPLIER}));
export const prairieVersion=manifest.designCommit;
type Stage=typeof prairieStages[number];
export type PrairieProgress={stage:number;xp:number;cleared:number;attempt:number;seed:number;legacyProjection?:true};
export type PrairieTicket={stage:number;attempt:number;id:string;seed:number;kind:'regular'|'boss';opponentId:string;exclusiveIds:string[]};
export function prairieStage(id:number){
  const stage=prairieStages[id-1];
  if(!stage)throw Error('초원길 스테이지가 없습니다.');
  return stage;
}
export function prairieAiLevel(stage:number):BotDifficulty{
  return adventureAiLevel(prairieStage(stage).id);
}
export const prairieHasProjection=(progress:PrairieProgress)=>!!progress.legacyProjection||progress.cleared>=2;
export function prairieOwned(progress:PrairieProgress,catalog?:Catalog){
  const owned=new Set([...manifest.starter,...prairieStages.slice(0,progress.cleared).flatMap(stage=>stage.rewards)]);
  if(prairieHasProjection(progress))owned.add('mental_glimpse');
  const order=catalog?.pirate_trial_loot_giant;
  // This slot became a Basic card. Preserve the prior starter and reward IDs.
  if(order?.kind==='spell'&&order.rarity==='basic')owned.add(order.id);
  return [...owned];
}
export function validatePrairieDeck(catalog:Catalog,deck:Deck,progress:PrairieProgress){
  validateDeck(deck,catalog);
  const owned=new Set(prairieOwned(progress,catalog));
  if(deck.heroClass==='rogue'||deck.cards.some(id=>!owned.has(id)))throw Error('초원길에서 아직 사용할 수 없는 카드가 있습니다.');
}
const expand=(counts:Record<string,number|undefined>)=>Object.entries(counts).flatMap(([id,copies])=>{
  if(copies===undefined||!Number.isInteger(copies)||copies<1||copies>2)throw Error('초원길 덱 장수가 올바르지 않습니다.');
  return Array<string>(copies).fill(id);
});
const mix=(seed:number)=>{let n=seed>>>0;n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return (n^(n>>>16))>>>0;};
export function drawPrairieBoss(stage:Stage,seed:number){
  const {pool,early,middle}=stage.boss.draw, high=new Set(stage.cards.filter(card=>card.cost>=6).map(card=>card.id));
  // Select uniformly from the approved early/middle/flex slot assignments.
  const choices=85050;
  const ceiling=Math.floor(0x100000000/choices)*choices;
  let sample=mix(seed);
  while(sample>=ceiling)sample=(sample+0x9e3779b1)>>>0;
  let remaining=sample%choices;
  for(const a of early)for(const b of middle)for(const [index,c] of pool.entries()){
    if(c===a||c===b)continue;
    for(let j=index+1;j<pool.length;j++){
      const d=pool[j];
      if(d===a||d===b||high.has(c)&&high.has(d))continue;
      if(remaining--===0)return [a,b,c,d];
    }
  }
  throw Error('소보스 추첨 자료가 올바르지 않습니다.');
}
export function prairieTicket(progress:PrairieProgress):PrairieTicket{
  if(progress.cleared>=15)throw Error('초원길을 완료했습니다.');
  const stage=prairieStage(progress.stage),attempt=progress.attempt+1;
  const seed=mix(progress.seed^Math.imul(attempt,0x9e3779b1)^stage.id);
  const info={stage:stage.id,attempt,id:`prairie-${progress.seed}-${attempt}`,seed};
  if(progress.xp>=stage.xp)return {...info,kind:'boss',opponentId:stage.boss.id,exclusiveIds:drawPrairieBoss(stage,seed)};
  const opponent=stage.opponents[seed%stage.opponents.length];
  return {...info,kind:'regular',opponentId:opponent.id,exclusiveIds:[opponent.exclusive]};
}
export function settlePrairie(progress:PrairieProgress,ticket:PrairieTicket,winner:0|1|null){
  if(progress.stage!==ticket.stage||progress.attempt!==ticket.attempt)throw Error('현재 초원길 전투와 일치하지 않습니다.');
  if(winner!==0)return progress;
  const stage=prairieStage(ticket.stage);
  if(ticket.kind==='regular')return {...progress,xp:Math.min(stage.xp,progress.xp+PRAIRIE_WIN_XP)};
  if(progress.cleared>=stage.id)return progress;
  return {...progress,cleared:stage.id,stage:Math.min(15,stage.id+1),xp:stage.id===15?stage.xp:0};
}
export function prairiePower(stage:Stage):HeroPower{
  const targetRules:Partial<Record<number,TargetRule>>={
    1:'friendlyMinion',2:'friendlyBeastMinion',5:'friendlyDamagedMinion',6:'enemyMinion',7:'friendlyMinion',
    10:'enemyMinion',12:'friendlyMinion',13:'enemyMinion'
  };
  const taunt:Effect={kind:'giveKeyword',target:'chosen',keyword:'taunt'};
  const temporaryAttack=(amount:number):Effect=>({kind:'temporaryAttack',target:'chosen',amount});
  const effects:Record<number,Effect[]>={
    1:[taunt],2:[temporaryAttack(2)],3:[{kind:'summon',cardId:'prairie_s03_boss_sentry',count:1}],
    4:[{kind:'equip',attack:1,durability:2}],5:[{kind:'heal',target:'chosen',amount:2}],
    6:[{kind:'reduceAttack',target:'chosen',amount:1}],7:[temporaryAttack(1),taunt],
    8:[{kind:'summon',cardId:'prairie_s08_boss_device',count:1}],9:[{kind:'draw',amount:1}],
    10:[{kind:'damage',target:'chosenAndAdjacent',amount:1}],
    11:[{kind:'summon',cardId:'prairie_s11_boss_accomplice',count:1}],12:[temporaryAttack(1)],
    13:[{kind:'damage',target:'chosen',amount:3}],14:[{kind:'damage',target:'damagedOtherMinions',amount:1}],15:[{kind:'draw',amount:1},{kind:'armor',amount:2}],
  };
  return {name:stage.boss.ability.name,cost:2,description:stage.boss.ability.description,
    targetRule:targetRules[stage.id],effects:effects[stage.id],prairieStage:stage.id};
}
export function prairieRival(ticket:PrairieTicket){
  if(ticket.kind!=='regular')return;
  const rival=prairieStage(ticket.stage).opponents.find(item=>item.id===ticket.opponentId);
  if(rival)return {...rival,heroClass:rival.heroClass as HeroClass,
    regionalMinionId:(portraits as Record<string,string>)[rival.id.slice(0,-rival.style.length-1)]};
}
export function setupPrairie(base:Catalog,progress:PrairieProgress,deck:Deck,ticket:PrairieTicket){
  const stage=prairieStage(ticket.stage);
  validatePrairieDeck(base,deck,progress);
  const boss=ticket.kind==='boss';
  const candidate=boss?stage.boss:stage.opponents.find(item=>item.id===ticket.opponentId);
  if(!candidate||candidate.id!==ticket.opponentId)throw Error('초원길 상대 정보가 손상되었습니다.');
  const allowed=boss?drawPrairieBoss(stage,ticket.seed):[stage.opponents.find(item=>item.id===ticket.opponentId)!.exclusive];
  if(JSON.stringify(allowed)!==JSON.stringify(ticket.exclusiveIds))throw Error('초원길 전용 카드 기록이 일치하지 않습니다.');
  const attached=stage.cards.filter(card=>allowed.includes(card.id)) as Exclude<Card,{kind:'coin'}>[];
  const tokens=stage.boss.tokens.map(({id,name,attack,health,tribe})=>({
    id,name,attack,health,tribe,kind:'minion',class:'neutral',collectible:false,rarity:'basic',cost:0,description:'',
  })) as Minion[];
  const engineTokens=Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]));
  const catalog={...createCatalog([...Object.values(base).filter(card=>card.kind!=='coin'&&!(card.id in engineTokens)),
    ...attached,...tokens]),...engineTokens};
  const opponent={heroClass:candidate.heroClass as HeroClass,
    cards:boss?[...expand(stage.boss.fixed),...allowed]:expand(stage.opponents.find(item=>item.id===ticket.opponentId)!.cards)};
  validateDeck(opponent,catalog,new Set(allowed));
  const pool=prairieOwned(progress,catalog);
  const seats:[GameSeatOptions,GameSeatOptions]=[{generationPool:pool},
    {exclusiveDeckIds:allowed,generationPool:pool,...(boss?{power:prairiePower(stage)}:{})}];
  return {catalog,opponent,seats,name:candidate.name,portraitId:prairieRival(ticket)?.regionalMinionId};
}
