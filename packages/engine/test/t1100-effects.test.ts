import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyAction,createCatalog,createGame,getPlayerView,starterDeck} from '../src/index.ts';
import type {Deck,GameState,HeroClass,Minion,PlayerId,Target} from '../src/index.ts';

const load=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const base=load('../../../data/cards/v0.23.0.json');
const compiled=load('../../../data/designs/t1100/compiled-basic.json');
const entries=new Map<string,unknown>(base.map((card:{id:string})=>[card.id,card]));
for(const card of compiled)entries.set(card.id,card);
const vanilla={kind:'minion',class:'neutral',rarity:'common',attack:1,health:6,cost:6,description:''};
const tribes=['mech','undead','elemental'] as const;
for(const tribe of tribes)entries.set('test-'+tribe,{...vanilla,id:'test-'+tribe,name:tribe,tribe});
entries.set('test-search',{id:'test-search',name:'탐색 시험',kind:'spell',class:'neutral',rarity:'basic',cost:0,
  description:'',effects:[{kind:'searchDeck',count:3,cardKind:'minion',tribe:'mech',minCost:6,maxCost:6,distinct:true}]});
entries.set('test-other-mech',{...vanilla,id:'test-other-mech',name:'다른 기계',tribe:'mech'});
const catalog=createCatalog([...entries.values()]);

function ready(heroClass:HeroClass,seed=42){
  const decks:[Deck,Deck]=[starterDeck(catalog,heroClass),starterDeck(catalog,'warrior')];
  let s=createGame(catalog,decks,{seed,firstPlayer:0});
  s=applyAction(s,0,{type:'mulligan',replace:[]});
  s=applyAction(s,1,{type:'mulligan',replace:[]});
  s.players[0].mana=10;s.players[0].maxMana=10;s.players[0].hand=[];s.players[0].deck=[];
  return s;
}

function putMinion(s:GameState,player:PlayerId,cardId:string,health?:number):Minion {
  const card=s.catalog[cardId];
  assert.equal(card.kind,'minion');
  const minion={cardId,instanceId:'fixture-'+s.nextId++,health:health??card.health,maxHealth:card.health,attack:card.attack,attacksRemaining:0};
  s.players[player].board.push(minion);
  return minion;
}

function play(s:GameState,cardId:string,target?:Target){
  const instanceId='fixture-'+s.nextId++;
  s.players[0].hand.push({cardId,instanceId});
  return applyAction(s,0,{type:'playCard',instanceId,target});
}

test('compiled cards apply Moon Spark, full heal only to an ally, and the dragon recruit in battle',()=>{
  let s=ready('druid');
  s=play(s,'moon_spark',{kind:'hero',player:1});
  assert.equal(s.players[1].health,29);
  assert.equal(s.players[0].mana,10);
  s=play(s,'recruit');
  assert.equal(s.players[0].board[0].cardId,'recruit');
  assert.deepEqual(s.players[0].board[0].keywords,['taunt']);
  assert.equal(catalog.recruit.kind==='minion'&&catalog.recruit.tribe,'dragon');

  s=ready('shaman');
  const own=putMinion(s,0,'test-undead',1),enemy=putMinion(s,1,'test-elemental',1);
  assert.throws(()=>play(s,'ancestral_renewal',{kind:'minion',instanceId:enemy.instanceId}),/선택할 수 없는/);
  s=play(s,'ancestral_renewal',{kind:'minion',instanceId:own.instanceId});
  assert.equal(s.players[0].mana,9);
  assert.equal(s.players[0].board[0].health,6);
  assert.deepEqual(s.players[0].board[0].keywords,['taunt']);
  assert.equal(s.players[1].board[0].health,1);
});

test('dragon hand excludes the source, accepts another dragon, and only applies the replacement heal',()=>{
  for(const otherDragon of [false,true]){
    const initial=ready('paladin');
    initial.players[0].health=15;
    if(otherDragon)initial.players[0].hand.push({cardId:'crown_sentinel',instanceId:'another-dragon'});
    const s=play(initial,'crown_sentinel');
    assert.equal(s.players[0].health,otherDragon?21:19);
    assert.ok(s.players[0].board[0].keywords?.includes('taunt'));
    assert.ok(!JSON.stringify(getPlayerView(s,1)).includes('another-dragon'));
  }
  const s=ready('mage');
  putMinion(s,1,'test-mech');
  s.players[0].hand.push({cardId:'recruit',instanceId:'held-dragon'});
  const result=play(s,'winter_field');
  assert.ok(result.players[1].board[0].frozenThroughTurn);
  assert.equal(result.players[0].armor,2);
});

test('search uses printed cost and actual deck instances, stops without fatigue, burns full hands and is deterministic',()=>{
  const initial=ready('druid');
  const enemy=putMinion(initial,1,'test-undead');
  const dragon={cardId:'crown_sentinel',instanceId:'large-dragon',costDiscount:6};
  initial.players[0].deck=[{cardId:'recruit',instanceId:'not-large'},dragon];
  const s=play(initial,'star_fall',{kind:'minion',instanceId:enemy.instanceId});
  assert.equal(s.players[1].board[0].health,1);
  assert.deepEqual(s.players[0].hand,[dragon]);
  assert.equal(s.players[0].armor,2); // Condition resolves after search.
  assert.equal(s.players[0].fatigue,0);

  const start=ready('mage',15);
  const items=['test-mech','test-other-mech','test-mech','test-elemental'].map((cardId,i)=>({cardId,instanceId:'deck-'+i}));
  start.players[0].deck=items;
  const first=play(structuredClone(start),'test-search');
  const second=play(structuredClone(start),'test-search');
  assert.deepEqual(first.players[0].hand,second.players[0].hand);
  assert.deepEqual(first.players[0].hand.map(c=>c.cardId).sort(),['test-mech','test-other-mech']);
  assert.equal(first.players[0].deck.length,2);
  assert.equal(first.players[0].fatigue,0);

  const full=ready('mage');
  full.players[0].hand=Array.from({length:9},(_,i)=>({cardId:'recruit',instanceId:'held-'+i}));
  full.players[0].deck=items.slice(0,2);
  const burned=play(full,'test-search');
  assert.equal(burned.players[0].hand.length,10);
  assert.equal(burned.players[0].deck.length,0);
  assert.equal(burned.players[0].fatigue,0);
});
