import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {applyAction,createGame} from '../src/index.ts';
import {candidates} from '../src/simulate.ts';
import type {Minion,GameState,Action} from '../src/types.ts';
import roster from '../../../data/designs/dec10-base/roster.json' with {type:'json'};
import order from '../../../data/designs/dec10-base/class-reward-order.json' with {type:'json'};
import {beginRegionalSearch,regionalDistribution,regionalOpponents,settleRegionalBattle,newRegionalProgress} from '../../campaign/regional-adventure.ts';

const store=new CardStore();
const {catalog}=store.read('v0.44.0.json');
const prev=store.read('v0.43.0.json').catalog;
const added=roster.cardIds.filter(id=>!prev[id]);
const deck=basicDeck(catalog,'mage');
const unit=(instanceId:string,cardId='wolf',health=4,attack=1):Minion=>({instanceId,cardId,attack,health,maxHealth:health,attacksRemaining:1});
const target=(instanceId:string)=>({kind:'minion',instanceId} as const);
const pass={type:'endTurn'} as const;
function ready(){
  let s=createGame(catalog,[deck,deck],{seed:51,firstPlayer:0});
  for(const seat of [0,1] as const)s=applyAction(s,seat,{type:'mulligan',replace:[]});
  s.players[0].mana=s.players[0].maxMana=10;
  s.players[0].hand=[];
  s.players[0].board=[];s.players[1].board=[];
  return s;
}
function use(s:GameState,n:number,opts:Partial<Extract<Action,{type:'playCard'}>>={}){
  const instanceId='play'+s.revision;
  s.players[0].hand.push({instanceId,cardId:added[n]});
  return applyAction(s,0,{type:'playCard',instanceId,...opts});
}
test('T227 new collection has 94 new IDs and only tower_mage changes in the former 477',()=>{
  assert.equal(added.length,94);assert.equal(new Set(roster.cardIds).size,571);
  for(const id of roster.cardIds)if(prev[id]&&id!=='tower_mage')assert.deepEqual(catalog[id],prev[id],id);
  assert.equal(catalog.tower_mage.kind,'minion');
  const mage=catalog.tower_mage;
  assert.deepEqual([mage.cost,mage.attack,mage.health,mage.spellDamage,mage.battlecry],[3,2,4,1,undefined]);
  assert.equal(prev.tower_mage.cost,2);
  const tiers=['basic','common','rare','epic','legendary'];
  const neutral=roster.cardIds.map(id=>catalog[id]).filter(c=>c.kind!=='coin'&&c.class==='neutral');
  let prior=tiers.map(()=>Infinity);
  for(let n=1;n<=9;n++){
    const row=tiers.map(r=>neutral.filter(c=>c.kind!=='coin'&&c.cost===n&&c.rarity===r).length);
    assert.ok(row.every((v,i)=>v<=prior[i]&&(!i||v<=row[i-1])),String(row));prior=row;
  }
});

test('all approved additions play using legal actions and both branches of choices',()=>{
  for(const id of added){
    const c=catalog[id];
    for(const choice of ((c.kind==='spell'||c.kind==='minion')&&c.choices?[0,1]:[undefined])){
      const s=ready(),[p,q]=s.players;
      p.hand=[{instanceId:'new',cardId:id},{instanceId:'extra',cardId:added[68]}];
      p.board=[unit('a'),unit('b','__squire'),unit('c','__magic_totem')];p.board[0].health--;
      q.board=[unit('x'),unit('y')];q.board[0].health--;q.board[0].frozenThroughTurn=s.turn+1;
      const plays=candidates(s,0).filter(a=>a.type==='playCard'&&a.instanceId==='new'&&a.choice===choice);
      const play=plays.find(a=>a.type==='playCard'&&(!id.endsWith('영혼의 교환')||a.secondTarget?.kind==='minion'&&a.secondTarget.instanceId==='x'));
      assert.ok(play,id);
      const after=applyAction(s,0,play);
      assert.ok(!after.players[0].hand.some(h=>h.instanceId==='new'),id);
    }
  }
});

test('T207 all-region repeat does not issue a second common reward, delay and save remain valid',()=>{
  const region=regionalOpponents[0].regionId;
  const progress={...newRegionalProgress(),activeQuestHero:'mage' as const,activeQuestWins:4,
    classes:{mage:{wins:4,xp:160,carryXp:60}},collected:regionalOpponents.map(e=>e.rewardCardId)};
  const r=regionalDistribution(progress,region);assert.ok(r.replay);
  assert.equal(r.rows.reduce((a,b)=>a+b.chance,0),10000);
  const active=beginRegionalSearch(progress,region,deck,catalog,{id:'replay',now:100,draw:n=>n-1,seed:1});
  assert.equal(active.active?.regionId,regionalOpponents.at(-1)?.regionId);
  assert.equal(active.nextSearchAt,300100);
  const win={phase:'finished',winner:0,reason:'health'} as const;
  const after=settleRegionalBattle(JSON.parse(JSON.stringify(active)),'replay',win,catalog);
  assert.equal(after.xp,340);assert.equal(after.commonCard,undefined);
  assert.deepEqual(after.classCards,order.mage.slice(0,4));
  assert.deepEqual(after.progress.collected,progress.collected);assert.deepEqual(after.progress.regionWins,{});
  assert.equal(settleRegionalBattle(after.progress,'replay',win,catalog).xp,0);
});

test('multi-target health trade and sacrifice enforce side, count and distinct targets',()=>{
  let s=ready();s.players[0].board=[unit('a'),unit('b')];s.players[1].board=[unit('x','wolf',8)];
  assert.throws(()=>use(s,91,{target:target('a'),secondTarget:target('b')}));
  s=use(readyWithPair(),91,{target:target('a'),secondTarget:target('x')});
  assert.deepEqual(s.players.map(p=>p.board[0].health),[8,4]);
  s=readyWithPair();s.players[0].hand.push({instanceId:'demon',cardId:added[68]});
  s=use(s,73,{target:target('a'),secondTarget:target('b')});
  assert.deepEqual(s.players[0].board.map(m=>m.cardId),[added[68]]);
  function readyWithPair(){const x=ready();x.players[0].board=[unit('a'),unit('b')];x.players[1].board=[unit('x','wolf',8)];return x;}
});

test('overload, locked growth, armor, triggered recruit, and combo effects',()=>{
  let s=ready();s.players[0].board=[unit('lord',added[30])];
  s=use(s,28);assert.equal(s.players[0].pendingOverload,2);
  s=applyAction(applyAction(s,0,pass),1,pass);
  assert.deepEqual([s.players[0].lockedMana,s.players[0].board[0].attack],[2,5]);
  s=ready();s.players[0].board=[unit('crew','wolf',5),unit('dead','wolf',2)];
  assert.equal(use(s,21).players[0].armor,2);
  s=ready();s.players[0].board=[unit('trainer',added[45]),unit('soldier','__squire')];
  s=use(s,40);assert.deepEqual(s.players[0].board.slice(2).map(m=>m.attack),[2,2]);
  s=use(s,47);assert.equal(s.players[0].board.filter(m=>m.cardId==='royal_knight_44').length,3);
  s=ready();s.players[0].board=[unit('lord',added[39])];
  s=use(use(use(s,13),32),32);
  assert.deepEqual(s.players[0].board.map(m=>m.attack),[1,7,5]);
});
