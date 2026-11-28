import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {CardStore} from '../../../apps/server/card-store.ts';
import patch from '../../../data/designs/t2250/confirmed-patch.json' with {type:'json'};
import {applyAction,candidates,createGame,getPlayerView,publicCardReason,rankBotActions,starterDeck} from '../src/index.ts';
import type {Action,GameState,HeroClass,Minion,PlayerId,Target} from '../src/index.ts';

const {catalog,cards,version}=new CardStore().read('v0.30.0.json');
const face:Target={kind:'hero',player:1};
const choose=(id:string):Target=>({kind:'minion',instanceId:id});
function setup(hero:HeroClass,id:string){
  let game=createGame(catalog,[starterDeck(catalog,hero),starterDeck(catalog,'mage')],{seed:2250,firstPlayer:0});
  for(const actor of [0,1] as const)game=applyAction(game,actor,{type:'mulligan',replace:[]});
  game.players[0].mana=game.players[0].maxMana=10;
  game.players[0].hand=[{cardId:id,instanceId:'spell'}];
  return game;
}
function place(game:GameState,id:string,owner:PlayerId=1,fields:Partial<Minion>={}){
  game.players[owner].board.push({instanceId:id,cardId:'wolf',attack:3,health:7,maxHealth:7,attacksRemaining:0,...fields});
}
function cast(target?:Target,secondTarget?:Target):Action{
  return {type:'playCard',instanceId:'spell',target,secondTarget};
}

test('historical T2250 snapshot changes exactly nine IDs in the approved scope and preserves all 607 definitions',()=>{
  assert.equal(version,'v0.30.0.json');
  assert.equal(patch.changes.length,12);
  assert.equal(patch.changes.filter(x=>Object.keys(x.fields).length>0).length,9);
  const base=readFileSync(new URL('../../../data/cards/'+patch.base.file,import.meta.url));
  assert.equal(createHash('sha256').update(base).digest('hex'),patch.base.sha256);
  const changes=new Map(patch.changes.map(x=>[x.id,x.fields]));
  const old=JSON.parse(base.toString()) as Record<string,unknown>[];
  assert.deepEqual(cards.map(card=>card.id),old.map(card=>card.id));
  for(const previous of old){
    const id=String(previous.id),updated={...previous};
    for(const [key,{before,after}] of Object.entries(changes.get(id)??{})){
      assert.deepEqual(previous[key]??null,before,id+' '+key);
      if(after===null)delete updated[key];else updated[key]=after;
    }
    assert.deepEqual(catalog[id],updated,id);
  }
  assert.equal(cards.length,607);
  assert.equal(cards.filter(c=>c.collectible!==false).length,535);
});

test('Cleave requires one designated enemy and damages one other enemy even if it cannot be targeted directly',()=>{
  let game=setup('warrior','twin_cleave');
  assert.throws(()=>applyAction(game,0,cast()),/대상/);
  place(game,'first',1,{health:2});
  place(game,'hidden',1,{keywords:['stealth']});
  place(game,'ally',0);
  assert.throws(()=>applyAction(game,0,cast(choose('hidden'))),/대상/);
  assert.throws(()=>applyAction(game,0,cast(choose('first'),choose('hidden'))),/두 번째/);
  game=applyAction(game,0,cast(choose('first')));
  assert.equal(game.players[0].mana,8);
  assert.deepEqual(game.players[1].board.map(m=>[m.instanceId,m.health]),[['hidden',5]]);
  assert.equal(game.players[0].board[0].health,7);

  game=setup('warrior','twin_cleave');
  place(game,'alone');
  game=applyAction(game,0,cast(choose('alone')));
  assert.equal(game.players[1].board[0].health,5);
});

test('Double Volley validates zero, one and two valid selections and applies spell power to both hits',()=>{
  const game=setup('hunter','double_volley');
  assert.match(publicCardReason(getPlayerView(game,0),0,game.players[0].hand[0],catalog)??'',/효과 대상/);
  assert.throws(()=>applyAction(game,0,cast(face)),/대상/);
  assert.ok(!candidates(game,0).some(a=>a.type==='playCard'));
  place(game,'one');
  place(game,'hidden',1,{keywords:['stealth']});
  assert.equal(applyAction(game,0,cast(choose('one'))).players[1].board[0].health,4);
  assert.throws(()=>applyAction(game,0,cast(choose('one'),choose('hidden'))),/두 번째/);
  place(game,'two',1,{keywords:['divineShield']});
  place(game,'three');
  place(game,'mage',0,{cardId:'earth_mage'});
  assert.throws(()=>applyAction(game,0,cast(choose('one'))),/대상/);
  assert.throws(()=>applyAction(game,0,cast(choose('one'),choose('one'))),/서로 다른/);
  assert.throws(()=>applyAction(game,0,cast(choose('one'),choose('mage'))),/대상/);
  assert.equal(game.players[0].mana,10);
  assert.equal(game.players[0].hand.length,1);
  const next=applyAction(game,0,cast(choose('one'),choose('two')));
  assert.equal(next.players[0].mana,6);
  assert.equal(next.players[0].hand.length,0);
  assert.deepEqual(next.players[1].board.map(m=>[m.instanceId,m.health]),[['one',3],['hidden',7],['two',7],['three',7]]);
  assert.ok(!next.players[1].board.find(m=>m.instanceId==='two')?.keywords?.includes('divineShield'));
  const moves=candidates(game,0).filter(a=>a.type==='playCard');
  assert.equal(moves.length,3);
  for(const move of moves){
    assert.ok(move.target&&move.secondTarget);
    assert.doesNotThrow(()=>applyAction(game,0,move));
  }
  assert.ok(rankBotActions(getPlayerView(game,0),catalog,0,5).some(a=>a.type==='playCard'&&a.instanceId==='spell'&&a.secondTarget));
});

test('Double Volley resolves both hits before resolving deathrattles',()=>{
  const game=setup('hunter','double_volley');
  place(game,'death',1,{cardId:'harvest_golem',health:2});
  place(game,'second',1,{health:2});
  const observed:string[]=[];
  const next=applyAction(game,0,cast(choose('death'),choose('second')),{visualEvent:event=>observed.push(event.kind)});
  assert.ok(next.players[1].board.every(m=>m.instanceId!=='death'&&m.instanceId!=='second'));
  assert.deepEqual(observed.filter(e=>e==='damage'||e==='death').slice(0,4),['damage','damage','death','death']);
});

test('approved changes retain targeting scope and use the confirmed values',()=>{
  let game=setup('warlock','life_siphon');
  game.players[0].health=20;
  place(game,'enemy');
  assert.throws(()=>applyAction(game,0,cast(face)),/대상/);
  game=applyAction(game,0,cast(choose('enemy')));
  assert.equal(game.players[0].health,23);
  assert.equal(game.players[1].board[0].health,4);
  assert.equal(applyAction(setup('priest','mind_burst'),0,cast()).players[1].health,25);
  assert.throws(()=>applyAction(setup('priest','mind_burst'),0,cast(face)),/대상 선택이 필요 없는/);

  const guardian=setup('druid','ironwood_guardian');
  guardian.players[0].health=20;
  const after=applyAction(guardian,0,cast());
  assert.equal(after.players[0].health,25);
  const minion=after.players[0].board[0];
  assert.deepEqual([minion.attack,minion.health,minion.keywords?.includes('taunt')],[9,9,false]);

  const hammer=setup('paladin','judgment_hammer');
  const hit=applyAction(hammer,0,cast(face));
  assert.equal(hit.players[1].health,26);
  assert.equal(hit.players[0].deck.length,hammer.players[0].deck.length-1);

  assert.equal(catalog.silent_execution.name,'암살');
  game=setup('rogue','silent_execution');
  place(game,'enemy');
  assert.equal(applyAction(game,0,cast(choose('enemy'))).players[0].mana,6);
  for(const [id,cls,remaining] of [['shadow_lance','warlock',2],['sacred_spark','priest',4]] as const){
    game=setup(cls,id);
    place(game,'enemy');
    assert.equal(applyAction(game,0,cast(choose('enemy'))).players[1].board[0].health,remaining);
  }
});
