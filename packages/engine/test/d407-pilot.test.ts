import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../src/index.ts';
import {drawSamples} from '../src/bot-research-use.ts';

const {catalog}=new CardStore().read('v0.35.0.json');
const deck=basicDeck(catalog,'rogue');
const open=(ids:string[])=>{
  const state=createGame(catalog,[deck,deck],{seed:312});
  state.players[0].hand=ids.map((cardId,i)=>({cardId,instanceId:'scene'+i}));
  return state;
};
test('D407 opening development scene compares separate factors with deck order hidden',()=>{
  for(const third of ['preparation','river_lizard']){
    const state=open(['precise_stab','shadow_duelist',third]);
    const view=getPlayerView(state,0);
    const find=(cardUse:boolean,knownDrawPool?:readonly string[])=>rankBotActions(view,catalog,0,25,{research:{cardUse,knownDrawPool}})[0];
    const a=find(false),b=find(true),c=find(false,['recruit','wolf']),d=find(true,['recruit','wolf']);
    assert.deepEqual(a,c);assert.deepEqual(b,d);
    assert.deepEqual(a,{type:'mulligan',replace:third==='preparation'?['scene1']:[]});
    assert.deepEqual(b,{type:'mulligan',replace:third==='preparation'?['scene1','scene2']:[]});
    state.players[0].deck.reverse();state.players[1].hand.reverse();state.rng++;
    assert.deepEqual(rankBotActions(getPlayerView(state,0),catalog,0,25,{research:{cardUse:true}})[0],b);
  }
});
test('D407 draw samples are without replacement and do not depend on caller order',()=>{
  const ids=['recruit','wolf','river_lizard','wolf'];
  assert.deepEqual(drawSamples(ids,42,4),drawSamples([...ids].reverse(),42,4));
  assert.deepEqual(drawSamples(ids,42,5).sort(),ids.sort());
});
test('D407 play-phase development sample is invariant to hidden hands, deck order and RNG',()=>{
  let state=applyAction(applyAction(open(['precise_stab','needle_cut','river_lizard']),0,{type:'mulligan',replace:[]}),1,{type:'mulligan',replace:[]});
  if(state.activePlayer===1)state=applyAction(state,1,{type:'endTurn'});
  state.players[0].mana=4;
  const rank=()=>rankBotActions(getPlayerView(state,0),catalog,0,25,{nodeLimit:25,responseLimit:0,research:{cardUse:true,knownDrawPool:['wolf','recruit','fire_trap','ogre']}})[0];
  const action=rank();applyAction(state,0,action);
  state.players[0].deck.reverse();state.players[1].deck.reverse();
  state.players[1].hand.reverse();state.rng+=2;
  assert.deepEqual(rank(),action);
});
