import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../../../packages/engine/src/index.ts';
import type {GameState,Minion} from '../../../packages/engine/src/index.ts';
import {comboOpening,comboRoles,comboUse} from '../../../packages/engine/src/bot-research-combo.ts';
import {comboDeck,standardDeck,standardStyles} from '../../cli/research-decks.ts';
import {readPool} from '../../cli/research-pool.ts';
import {elapsedBudget,validateBudget} from '../../cli/research-budget.mjs';
import {researchOptions} from '../../cli/research-match.ts';

const pool=readPool();
test('T178 keeps CPU, experiments and stop independent of a 25-hour clock',()=>{
  const unlimited=validateBudget({minutes:null,cpuMinutes:60,experiments:8});
  assert.equal(elapsedBudget(unlimited,25*3600000,0,1,false).reason,null);
  assert.equal(elapsedBudget({...unlimited,minutes:1440},25*3600000,0,1,false).reason,'경과 시간 한도');
  assert.equal(elapsedBudget(unlimited,25*3600000,3600000000,1,false).reason,'CPU 한도');
  assert.equal(elapsedBudget(unlimited,25*3600000,0,8,false).reason,'이번 실행의 실험 한도');
  assert.equal(elapsedBudget(unlimited,25*3600000,0,1,true).reason,'사용자 요청');
  assert.equal(validateBudget({minutes:120,cpuMinutes:60,experiments:8}).minutes,120);
  assert.throws(()=>validateBudget({minutes:'',cpuMinutes:60,experiments:8}));
});

test('T179 compares four different curves and reserves the combo lists for separate trials',()=>{
  const lists=standardStyles.map(style=>standardDeck(pool,'druid',style,43));
  assert.equal(new Set(lists.map(deck=>[...deck.cards].sort().join())).size,4);
  const costs=(index:number)=>lists[index].cards.map(id=>pool.catalog[id].cost);
  assert(costs(0).filter(cost=>cost<=3).length>=21);
  assert(costs(1).filter(cost=>cost>=3&&cost<=5).length>=19);
  assert(costs(1).every(cost=>cost<=7));
  assert(costs(3).filter(cost=>cost>=6).length>=10);
  assert.equal(comboDeck(pool,'miracle',1).heroClass,'rogue');
  assert.equal(comboDeck(pool,'health-burst',1).heroClass,'priest');
});

function scene(kind:'miracle'|'health-burst',ids:string[],mana:number,own:Minion[],enemy:Minion[]){
  const deck=comboDeck(pool,kind,3),opponent=standardDeck(pool,'warrior','aggression',9);
  let game=createGame(pool.catalog,[deck,opponent],{seed:37,firstPlayer:0});
  game=applyAction(game,0,{type:'mulligan',replace:[]});game=applyAction(game,1,{type:'mulligan',replace:[]});
  Object.assign(game.players[0],{mana,maxMana:mana,hand:ids.map((cardId,i)=>({cardId,instanceId:'hand-'+i})),board:own});
  game.players[1].board=enemy;
  return {game,deck};
}
function piece(id:string,cardId:string,attack:number,health:number,owner:0|1):Minion{
  return {instanceId:id,cardId,originalOwner:owner,attack,health,maxHealth:health,attacksRemaining:1};
}
test('T181 public pressure changes the value of spending a chain card to survive',t=>{
  const threat=piece('danger','river_lizard',4,1,1), own=piece('friend','silver_squire',1,1,0);
  const {game,deck}=scene('miracle',['needle_cut','auctioneer','silver_squire'],2,[own],[threat]);
  const answer={type:'playCard',instanceId:'hand-0',target:{kind:'minion',instanceId:'danger'},position:undefined} as const;
  const baseline=comboUse(game,applyAction(game,0,answer),0,answer,'spell-chain');
  const low={...game,players:[{...game.players[0],health:4},game.players[1]]} as GameState;
  const needed=comboUse(low,applyAction(low,0,answer),0,answer,'spell-chain');
  assert(needed.answeredDanger);assert(needed.bonus>baseline.bonus);
  const view=getPlayerView(low,0);
  const selected=rankBotActions(view,pool.catalog,0,25,researchOptions(view,'B',deck,undefined,true,'spell-chain'))[0];
  if(selected.type==='attack'&&selected.target.kind==='hero'){
    const nextGame=applyAction(low,0,selected),nextView=getPlayerView(nextGame,0);
    assert.deepEqual(rankBotActions(nextView,pool.catalog,0,25,researchOptions(nextView,'B',deck,undefined,true,'spell-chain'))[0],answer);
  }else assert.deepEqual(selected,answer);
  t.diagnostic('4 health: remove the 4-attack threat with a cycling spell; confirmed by the full B decision.');
});

test('T181 conversion values a ready body and a legal follow-up within remaining mana',t=>{
  const body=piece('body','light_entity',4,7,0);
  const {game,deck}=scene('health-burst',['spirit_doubling','inner_light','silver_squire'],2,[body],[]);
  const buff={type:'playCard',instanceId:'hand-0',target:{kind:'minion',instanceId:'body'}} as const;
  const cheap=comboUse(game,applyAction(game,0,buff),0,buff,'health-conversion');
  const prepared={...game,players:[{...game.players[0],mana:3},game.players[1]]} as GameState;
  const funded=comboUse(prepared,applyAction(prepared,0,buff),0,buff,'health-conversion');
  assert(cheap.spentWithoutPurpose);
  assert(funded.bonus>cheap.bonus);
  const view=getPlayerView(prepared,0);
  const ranked=rankBotActions(view,pool.catalog,0,25,researchOptions(view,'B',deck,undefined,true,'health-conversion'));
  assert(ranked.some(move=>JSON.stringify(move)===JSON.stringify(buff)));
  const first=ranked[0];
  assert(first.type==='playCard'||first.type==='attack');
  t.diagnostic('The funded line may convert after doubling or take visible board/hero value while preserving a legal combo.');
});

test('T181 both plans rate cheap defense or development before a payoff with no support',()=>{
  for(const [plan,payoff,early] of [['spell-chain','auctioneer','needle_cut'],['health-conversion','inner_light','river_lizard']] as const){
    assert(comboRoles(pool.catalog[payoff],plan).payoff);
    assert(!comboOpening([pool.catalog[payoff]],plan).early);
    assert(comboOpening([pool.catalog[early]],plan).early);
  }
});

test('T181 B develops a cheap body while the Miracle engine is unavailable',()=>{
  const {game,deck}=scene('miracle',['auctioneer','mana_addict','silver_squire'],2,[],[]);
  const view=getPlayerView(game,0);
  const action=rankBotActions(view,pool.catalog,0,25,researchOptions(view,'B',deck,undefined,true,'spell-chain'))[0];
  assert.equal(action.type,'playCard');
  if(action.type!=='playCard')return;
  assert(['hand-1','hand-2'].includes(action.instanceId));
  const after=applyAction(game,0,action);
  assert(after.players[0].hand.some(card=>card.cardId==='auctioneer'));
  assert.equal(after.players[0].board.length,1);
});

test('T181 B spends both conversion pieces in order for a legal lethal',()=>{
  const {game,deck}=scene('health-burst',['spirit_doubling','inner_light'],3,[piece('body','stone_warden',3,8,0)],[]);
  game.players[1].health=16;
  let current=game;
  const sequence=[];
  for(let i=0;i<3;i++){
    const view=getPlayerView(current,0);
    const action=rankBotActions(view,pool.catalog,0,25,researchOptions(view,'B',deck,undefined,true,'health-conversion'))[0];
    sequence.push(action.type==='playCard'?action.instanceId:action.type);
    current=applyAction(current,0,action);
  }
  assert.deepEqual(sequence,['hand-0','hand-1','attack']);
  assert.equal(current.winner,0);
});
