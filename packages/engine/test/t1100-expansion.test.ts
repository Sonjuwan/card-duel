import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createGame,starterDeck,validateDeck} from '../src/index.ts';
import {CardStore} from '../../../apps/server/card-store.ts';
import type {Action,GameState,HeroClass,PlayerId} from '../src/index.ts';

const {catalog}=new CardStore().read();
function setup(hero:HeroClass){
  let s=createGame(catalog,[starterDeck(catalog,hero),starterDeck(catalog,'warrior')],{seed:21,firstPlayer:0});
  for(const player of [0,1] as const)s=applyAction(s,player,{type:'mulligan',replace:[]});
  s.players[0].mana=10;s.players[0].maxMana=10;
  return s;
}
function play(s:GameState,id:string,options:Partial<Extract<Action,{type:'playCard'}>>={}){
  const instanceId='test-'+s.nextId++;
  s.players[0].hand.push({cardId:id,instanceId});
  return applyAction(s,0,{type:'playCard',instanceId,...options});
}
function board(s:GameState,owner:PlayerId,id:string,health:number,attack=1,maxHealth=health){
  const m={instanceId:'test-'+s.nextId++,cardId:id,health,maxHealth,attack,attacksRemaining:1};
  s.players[owner].board.push(m);
  return m;
}

test('new collectible expansion cards are legal in their class decks and their tokens are not',()=>{
  const deck=starterDeck(Object.fromEntries(Object.entries(catalog).filter(([id])=>id!=='exp1_c_0270')),'warlock');
  deck.cards[0]='exp1_c_0270';
  validateDeck(deck,catalog);
  deck.cards[0]='exp1_t_0590';
  assert.throws(()=>validateDeck(deck,catalog));
});

test('Ash Citadel resolves deathrattle summon, armor, and damage to injured enemies only',()=>{
  let s=setup('warlock');
  board(s,0,'exp1_c_0068',3);
  board(s,0,'exp1_c_0067',3);
  board(s,0,'exp1_c_0070',3);
  const wounded=board(s,1,'ogre',4,1,6);
  const full=board(s,1,'ogre',5);
  s=play(s,'twisting_nether');
  assert.equal(s.players[0].armor,2);
  assert.equal(s.players[0].board[0].cardId,'exp1_t_0584');

  s=setup('druid');
  board(s,0,'exp1_c_0070',1);
  const woundedEnemy=board(s,1,wounded.cardId,4,1,6);
  const fullEnemy=board(s,1,full.cardId,5);
  s=play(s,'moon_spark',{target:{kind:'minion',instanceId:s.players[0].board[0].instanceId}});
  assert.equal(s.players[1].board.find(m=>m.instanceId===woundedEnemy.instanceId)?.health,2);
  assert.equal(s.players[1].board.find(m=>m.instanceId===fullEnemy.instanceId)?.health,5);
});

test('Steel Workshop mech search draws the existing deck instance without replacement or fatigue',()=>{
  let s=setup('druid');
  s.players[0].deck=[{cardId:'wolf',instanceId:'non-mech'},{cardId:'exp1_c_0390',instanceId:'mech',costDiscount:1}];
  s=play(s,'exp1_c_0409');
  assert.ok(s.players[0].hand.some(c=>c.instanceId==='mech'&&c.costDiscount===1));
  assert.ok(s.players[0].deck.some(c=>c.instanceId==='non-mech'));
  s=play(s,'exp1_c_0409');
  assert.equal(s.players[0].deck.length,1);
  assert.equal(s.players[0].fatigue,0);
});

test('Steel Workshop selected recovery heals machines fully and ordinary minions for three',()=>{
  let s=setup('priest');
  const ordinary=board(s,0,'ogre',1,1,7);
  const machine=board(s,0,'exp1_c_0390',1,1,7);
  s=play(s,'exp1_c_0410',{target:{kind:'minion',instanceId:ordinary.instanceId}});
  s=play(s,'exp1_c_0410',{target:{kind:'minion',instanceId:machine.instanceId}});
  assert.equal(s.players[0].board[0].health,4);
  assert.equal(s.players[0].board[1].health,7);
});
