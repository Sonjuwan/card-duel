import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CardStore} from '../apps/server/card-store.ts';
import {encounters,startTutorialBattle,tutorialOpponentAction} from '../apps/client/src/tutorial-adventure.ts';
import {applyAction,candidates,getPlayerView,rankBotActions,RuleError} from '../packages/engine/src/index.ts';

const {catalog}=new CardStore().read();
const hand=(s,seat)=>s.players[seat].hand.map(x=>x.cardId);
function opponentTurn(state,index){
  for(let n=0;n<32&&state.phase==='playing'&&state.activePlayer===1;n++){
    state=applyAction(state,1,tutorialOpponentAction(state,index));
  }
  assert.ok(state.phase==='finished'||state.activePlayer===0);
  return state;
}
const end=s=>applyAction(s,0,{type:'endTurn'});
function play(s,id){
  const card=s.players[0].hand.find(c=>c.cardId===id);
  const action=candidates(s,0).find(a=>a.type==='playCard'&&a.instanceId===card?.instanceId);
  assert.ok(action,id);
  return applyAction(s,0,action);
}
function attackFace(s){
  while(s.phase==='playing'){
    const a=candidates(s,0).find(a=>a.type==='attack'&&a.target.kind==='hero');
    if(!a)break;
    s=applyAction(s,0,a);
  }
  return s;
}
test('all six matches have legal decks and preserve the specified opening order',()=>{
  assert.equal(encounters.length,6);
  for(const [i,info] of encounters.entries()){
    const s=startTutorialBattle(i,catalog);
    assert.equal(s.players[0].health,30);
    assert.equal(s.players[1].health,info.health);
    assert.deepEqual(hand(s,0),info.normalMulligan?info.hand:[...info.hand,info.draw[0]]);
    assert.deepEqual(s.players[0].deck.slice(0,info.normalMulligan?info.draw.length:Math.max(0,info.draw.length-1)).map(x=>x.cardId),info.normalMulligan?info.draw:info.draw.slice(1));
  }
});
test('the instructor can be defeated through four ordinary turns',()=>{
  let s=startTutorialBattle(0,catalog);
  s=opponentTurn(end(play(s,'reef_scout')),0);
  s=opponentTurn(end(play(attackFace(s),'river_lizard')),0);
  s=attackFace(s);
  assert.equal(s.players[1].health,4);
  s=opponentTurn(end(play(play(s,'wolf'),'reef_scout')),0);
  s=attackFace(s);
  assert.equal(s.phase,'finished');
  assert.equal(s.winner,0);
});
test('the forest encounter permits the mage power and spell through normal targeting',()=>{
  let s=opponentTurn(end(startTutorialBattle(1,catalog)),1);
  const target=s.players[1].board[0].instanceId;
  s=applyAction(s,0,{type:'heroPower',target:{kind:'minion',instanceId:target}});
  assert.equal(s.players[1].board.length,0);
  s=opponentTurn(end(s),1);
  s=play(s,'ice_shard');
  assert.ok(!hand(s,0).includes('ice_shard'));
});
test('the gate summons all three small minions on turn three',()=>{
  let s=startTutorialBattle(2,catalog);
  for(let i=0;i<3;i++)s=opponentTurn(end(s),2);
  assert.equal(s.players[1].board.filter(unit=>unit.health===1).length,3);
  s=play(s,'mana_burst');
  assert.equal(s.players[1].board.filter(unit=>unit.health===1).length,0);
});
test('the knight equips and attacks with a weapon and the player receives the Coin',()=>{
  let s=startTutorialBattle(3,catalog);
  const id=s.players[0].hand[0].instanceId;
  s=applyAction(s,0,{type:'mulligan',replace:[id]});
  assert.ok(hand(s,0).includes('__coin'));
  assert.equal(s.players[1].hand.at(-1).cardId,'recruit');
  s=opponentTurn(s,3);
  s=opponentTurn(end(s),3);
  assert.equal(s.players[1].weapon.cardId,'iron_axe');
  assert.equal(s.players[1].weapon.durability,1);
});
test('the training secret really triggers when the knight attacks the mage',()=>{
  let s=applyAction(startTutorialBattle(3,catalog),0,{type:'mulligan',replace:[]});
  s=opponentTurn(s,3);
  for(let i=0;i<2;i++)s=opponentTurn(end(s),3);
  s=end(play(s,'ice_barrier'));
  const recruit=s.players[1].board.find(unit=>unit.cardId==='recruit');
  assert.ok(recruit);
  s=applyAction(s,1,{type:'attack',attackerId:recruit.instanceId,target:{kind:'hero',player:0}});
  assert.equal(s.players[0].secrets.length,0);
  assert.equal(s.players[0].armor,7);
});

test('the ambush board can defeat a player who develops early but ignores the swarm',()=>{
  const index=4;
  let opening=startTutorialBattle(index,catalog);
  opening=opponentTurn(end(play(opening,'reef_scout')),index);
  opening=opponentTurn(end(play(opening,'river_lizard')),index);
  assert.equal(opening.players[1].board.filter(unit=>unit.health===1).length,3);
  let cleared=play(opening,'mana_burst');
  let ignored=opening;
  for(let i=0;i<3;i++){
    cleared=opponentTurn(end(cleared),index);
    ignored=opponentTurn(end(ignored),index);
  }
  assert.equal(cleared.phase,'playing');
  assert.equal(ignored.winner,1);
  assert.equal(ignored.reason,'health');
});

for(const [index,encounter] of encounters.entries())test('legal wins and defeats are both possible: '+encounter.title,()=>{
  for(const playNormally of [true,false]){
    let state=startTutorialBattle(index,catalog);
    if(state.phase==='mulligan'){
      const replace=playNormally?state.players[0].hand.filter(card=>catalog[card.cardId].cost>3).map(card=>card.instanceId):[];
      state=applyAction(state,0,{type:'mulligan',replace});
    }
    for(let i=0;i<240&&state.phase==='playing';i++){
      const actor=state.activePlayer;
      const actions=actor===1?[tutorialOpponentAction(state,index)]:playNormally?rankBotActions(getPlayerView(state,0),catalog,0,4):[{type:'endTurn'}];
      for(const action of actions){
        try{state=applyAction(state,actor,action);break;}catch(error){if(!(error instanceof RuleError))throw error;}
      }
    }
    assert.equal(state.phase,'finished');
    assert.equal(state.winner,playNormally?0:1);
    assert.equal(state.reason,'health');
  }
});
