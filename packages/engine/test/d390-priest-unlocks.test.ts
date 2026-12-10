import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import previous from '../../../data/cards/v0.34.0.json' with {type:'json'};
import current from '../../../data/cards/v0.35.0.json' with {type:'json'};
import expansion from '../../../data/progression/t1100-expansion-rewards.json' with {type:'json'};
import {CardStore} from '../../../apps/server/card-store.ts';
import {cardSet} from '../../../apps/client/src/card-sets.ts';
import {PRIEST_PLACEMENT_PREVIOUS_HASH,previousFlameTotem,savedBattleCatalog} from '../../../apps/client/src/saved-battle-catalog.ts';
import {basicDeck} from '../../basic-decks.ts';
import {dawnPlayerPool,validateDawnPlayerDeck} from '../../campaign/decks.ts';
import {prairieOwned,prairieStage,prairieTicket,settlePrairie,validatePrairieDeck} from '../../campaign/prairie.ts';
import {buildGrowth,syncOwned} from '../../progression.ts';

const before=new CardStore().read('v0.34.0.json');
const after=new CardStore().read('v0.35.0.json');
const projection='mental_glimpse',silence='silencing_rune';

test('D390 changes only two rarity fields and keeps the 25-card Priest distribution',()=>{
  assert.deepEqual(current,previous.map(card=>card.id===projection?{...card,rarity:'common'}:card.id===silence?{...card,rarity:'basic'}:card));
  const expansionIds=new Set(expansion.map(card=>card.id));
  const cards=current.filter(card=>card.class==='priest'&&card.collectible!==false&&!expansionIds.has(card.id));
  const counts=Object.fromEntries([...Map.groupBy(cards,card=>card.rarity)].map(([rarity,group])=>[rarity,group.length]));
  assert.deepEqual(counts,{basic:10,common:6,rare:5,epic:3,legendary:1});
  assert.equal(cardSet(after.catalog[silence]),'basic');
  assert.equal(cardSet(after.catalog[projection]),'original');
  assert.equal(createHash('sha256').update(JSON.stringify(before.cards)).digest('hex'),PRIEST_PLACEMENT_PREVIOUS_HASH);
  assert.deepEqual(savedBattleCatalog(after.catalog,PRIEST_PLACEMENT_PREVIOUS_HASH),{...before.catalog,__flame_totem:previousFlameTotem});
});

test('D390 grants Projection once at the second clear and accepts both historical and newly earned decks',()=>{
  const initial={stage:1,cleared:0,xp:0,attempt:0,seed:1845};
  const stage2={...initial,stage:2,cleared:1,xp:prairieStage(2).xp};
  for(const progress of [initial,stage2]){
    const owned=prairieOwned(progress);
    assert.ok(owned.includes(silence));
    assert.ok(!owned.includes(projection));
  }
  assert.equal(prairieStage(2).rewards.filter(id=>id===projection).length,1);
  assert.ok(!prairieStage(2).rewards.includes(silence));
  const ticket=prairieTicket(stage2),waiting={...stage2,attempt:ticket.attempt};
  const won=settlePrairie(waiting,ticket,0);
  assert.equal(won.cleared,2);
  assert.equal(prairieOwned(won).filter(id=>id===projection).length,1);
  assert.throws(()=>settlePrairie(won,ticket,0));
  const oldDeck=basicDeck(before.catalog,'priest'),newDeck=basicDeck(after.catalog,'priest');
  assert.equal(oldDeck.cards.filter(id=>id===projection).length,2);
  assert.equal(newDeck.cards.filter(id=>id===silence).length,2);
  assert.throws(()=>validatePrairieDeck(after.catalog,oldDeck,initial));
  validatePrairieDeck(after.catalog,oldDeck,won);
  validatePrairieDeck(after.catalog,oldDeck,{...initial,legacyProjection:true});
  validatePrairieDeck(after.catalog,newDeck,initial);
  assert.ok(!dawnPlayerPool(0,after.catalog,false).includes(projection));
  assert.throws(()=>validateDawnPlayerDeck(oldDeck,after.catalog,0,false));
  validateDawnPlayerDeck(oldDeck,after.catalog,0,true);
  validateDawnPlayerDeck(newDeck,after.catalog,0,false);
});

test('D390 refreshes starter ownership without losing old profile cards or decks',()=>{
  const fresh={revision:0,decks:[],xp:0,rank:1,rankWins:0,questGames:0,ownedCards:[]};
  const newGrowth=buildGrowth(after.catalog),current=syncOwned(fresh,newGrowth);
  assert.ok(current.ownedCards.includes(silence));
  assert.ok(!current.ownedCards.includes(projection));
  const legacy=syncOwned(fresh,buildGrowth(before.catalog));
  const oldProfile={...legacy,decks:[{name:'기존 사제 덱',deck:basicDeck(before.catalog,'priest')}]};
  const updated=syncOwned(oldProfile,newGrowth);
  assert.deepEqual(updated.decks,oldProfile.decks);
  assert.deepEqual(updated.ownedCards,[...new Set([...oldProfile.ownedCards,silence])].sort());
  assert.deepEqual(syncOwned(updated,newGrowth),updated);
});
