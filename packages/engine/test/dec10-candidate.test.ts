import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {applyAction,getPlayerView,rankBotActions} from '../src/index.ts';
import {collectionRegions,createRegionDuel,encounterDeck,newRegionCollection,openRegionEncounter,regionalEncounters,settleRegionEncounter,unownedEncounters} from '../../campaign/dec10-encounters.ts';
import roster from '../../../data/designs/dec10-base/roster.json' with {type:'json'};
import type {GameState,Minion} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.36.0.json');
const deck=basicDeck(catalog,'mage');

test('D393–D405: final roster count, class counts and exact latest basic specifications',()=>{
  const cards=roster.cardIds.map(id=>catalog[id]);
  assert.equal(new Set(roster.cardIds).size,403);
  assert.equal(cards.filter(c=>c.kind!=='coin'&&c.rarity==='basic').length,133);
  assert.equal(cards.filter(c=>c.kind!=='coin'&&c.class==='neutral'&&c.rarity==='basic'&&c.keywords?.includes('taunt')).length,5);
  for(const hero of ['warrior','shaman','rogue','paladin','hunter','druid','warlock','mage','priest']){
    const members=cards.filter(c=>c.kind!=='coin'&&c.class===hero);
    assert.equal(members.length,25);
    assert.equal(members.filter(c=>c.kind!=='coin'&&c.rarity!=='basic').length,15);
  }
  assert.equal(catalog.blizzard.cost,6);
  for(const [id,cost,attack,health] of [['frost_guard',2,2,2],['core_hound',7,7,6],['war_construct',7,6,6],['arena_master',6,5,6],
    ['silver_gorilla',3,1,3],['tower_mage',3,2,4],['earth_mage',2,2,2],['cave_mage',4,3,5],['high_mage',6,4,8]] as const){
    const card=catalog[id];assert.equal(card.kind,'minion');assert.deepEqual([card.cost,card.attack,card.health],[cost,attack,health]);
    assert.equal(card.spellDamage,['silver_gorilla','earth_mage','cave_mage','high_mage'].includes(id)?1:undefined);
  }
  assert.deepEqual(catalog.silver_gorilla.keywords,['charge','taunt']);
  const golem=catalog.war_construct;assert.equal(golem.kind,'minion');
  assert.deepEqual(golem.deathrattle,[{kind:'summon',cardId:'clockwork_token',count:1}]);
  assert.ok(!roster.cardIds.includes('nozdormu')&&catalog.nozdormu);
});

test('D397: 135 legal encounter decks protect and actually play the matching reward card',()=>{
  assert.equal(collectionRegions.length,9);
  assert.equal(new Set(regionalEncounters.map(e=>e.rewardCardId)).size,135);
  for(const region of collectionRegions){
    assert.deepEqual(Object.values(region.slots).map(ids=>ids.length),[6,4,3,2]);
    const declared=Object.values(region.slots).flat();
    assert.deepEqual(regionalEncounters.filter(e=>e.regionId===region.id).map(e=>e.featuredCardId),declared);
  }
  let played=0;
  for(const [index,encounter] of regionalEncounters.entries()){
    const expected=encounter.featuredCardId,opponent=encounterDeck(encounter.id,catalog);
    assert.equal(opponent.cards.length,30);
    const key='candidate-'+index,collection=openRegionEncounter(newRegionCollection(),encounter.id,key,10000);
    let state=createRegionDuel(collection,deck,catalog,index);
    const opening=state.players[1].hand.find(c=>c.instanceId===state.players[1].featuredOpeningId)!;
    assert.equal(opening.cardId,expected,encounter.id);
    assert.equal(getPlayerView(state,0).self.featuredOpeningId,undefined);
    assert.throws(()=>applyAction(state,1,{type:'mulligan',replace:[opening.instanceId]}));
    const mulligan=rankBotActions(getPlayerView(state,1),catalog,1,15)[0];
    assert.equal(mulligan.type,'mulligan');
    assert.ok(!mulligan.replace.includes(opening.instanceId));
    state=applyAction(state,1,mulligan);
    state=applyAction(state,0,{type:'mulligan',replace:[]});
    if(state.activePlayer===0)state=applyAction(state,0,{type:'endTurn'});
    // Provide a controlled legal opportunity at full mana, independent of the
    // deck's ability to reach this turn in a complete human match.
    state.players[1].mana=10;
    if(expected==='molten_giant')state.players[1].health=8;
    const play=rankBotActions(getPlayerView(state,1),catalog,1,15)[0];
    assert.equal(play.type,'playCard',encounter.id);
    assert.equal(play.instanceId,opening.instanceId,encounter.id);
    state=applyAction(state,1,play);
    assert.ok(!state.players[1].hand.some(c=>c.instanceId===opening.instanceId),encounter.id);
    played++;
    const won=settleRegionEncounter(collection,key,applyAction(state,1,{type:'concede'}));
    assert.deepEqual(won.collected,[encounter.rewardCardId]);
    assert.equal(settleRegionEncounter(JSON.parse(JSON.stringify(won)),key,{phase:'finished',winner:0}).collected.length,1);
  }
  assert.equal(played,135);
});

function boardCard(id:string,instanceId:string,attack:number):Minion{
  return {id:instanceId,instanceId,cardId:id,attack,health:1,maxHealth:1,attacksRemaining:1} as Minion;
}

test('D397: cooldown includes the fight, early wins still award, other results never award and full board can trade',()=>{
  const encounter=regionalEncounters[0],start=newRegionCollection();
  const open=openRegionEncounter(start,encounter.id,'one',1000);
  const state=createRegionDuel(open,deck,catalog,1);
  for(const winner of [null,1] as const)assert.deepEqual(settleRegionEncounter(open,'one',{phase:'finished',winner}).collected,[]);
  const won=settleRegionEncounter(open,'one',applyAction(state,1,{type:'concede'}));
  assert.deepEqual(won.collected,[encounter.rewardCardId]);
  assert.ok(!unownedEncounters(won,encounter.regionId).includes(encounter));
  const done={...won,collected:collectionRegions.flatMap(r=>Object.values(r.slots).flat())};
  assert.equal(unownedEncounters(done,encounter.regionId).length,0);
  const other=regionalEncounters[1].id;
  assert.throws(()=>openRegionEncounter(won,other,'two',300999));
  assert.equal(openRegionEncounter(won,other,'two',301000).active?.battleId,'two');

  let fight=applyAction(applyAction(state,0,{type:'mulligan',replace:[]}),1,{type:'mulligan',replace:[]});
  if(fight.activePlayer===0)fight=applyAction(fight,0,{type:'endTurn'});
  fight.players[1].mana=10;
  fight.players[1].board=Array.from({length:7},(_,i)=>boardCard('recruit','own-'+i,1));
  fight.players[0].board=[boardCard('recruit','enemy',2)];
  const first=rankBotActions(getPlayerView(fight,1),catalog,1,15)[0];
  assert.equal(first.type,'attack');
  const after=applyAction(fight,1,first);
  assert.equal(after.players[1].board.length,6);
  const second=rankBotActions(getPlayerView(after,1),catalog,1,15)[0];
  assert.equal(second.type,'playCard');assert.equal(second.instanceId,after.players[1].featuredOpeningId);
});

test('D405 snapshots opposing minions, stacks reductions, and clears them on silence or expiry',()=>{
  const match=openRegionEncounter(newRegionCollection(),regionalEncounters[0].id,'temporary',1000);
  let state=createRegionDuel(match,deck,catalog,1);
  state=applyAction(applyAction(state,0,{type:'mulligan',replace:[]}),1,{type:'mulligan',replace:[]});
  if(state.activePlayer===1)state=applyAction(state,1,{type:'endTurn'});
  state.players[0].mana=10;
  state.players[0].hand=[{cardId:'arena_master',instanceId:'first'}, {cardId:'arena_master',instanceId:'second'},{cardId:'silencing_rune',instanceId:'silence'}];
  state.players[1].board=[boardCard('archer','one',1),boardCard('wolf','two',3),boardCard('wolf','three',3)];
  state=applyAction(state,0,{type:'playCard',instanceId:'first'});
  state.players[0].mana=10;
  state.players[1].board.push(boardCard('wolf','later',3));
  assert.deepEqual(state.players[1].board.map(m=>m.attack),[0,2,2,3]);
  state=applyAction(state,0,{type:'playCard',instanceId:'second'});
  assert.deepEqual(state.players[1].board.map(m=>m.attack),[0,1,1,2]);
  state=applyAction(state,0,{type:'playCard',instanceId:'silence',target:{kind:'minion',player:1,instanceId:'two'}});
  assert.deepEqual(state.players[1].board.map(m=>m.attack),[0,3,1,2]);
  state=applyAction(state,0,{type:'endTurn'});
  assert.deepEqual(state.players[1].board.map(m=>m.attack),[0,3,1,2]);
  state=applyAction(state,1,{type:'endTurn'});
  assert.deepEqual(state.players[1].board.map(m=>m.attack),[1,3,3,3]);
});
