import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CardStore} from '../../../apps/server/card-store.ts';
import {cardSearchTerms,displayCardName,matchesCardSearch} from '../../../apps/client/src/card-names.ts';
import names from '../../../data/designs/t2350/card-names.json' with {type:'json'};
import presentationNames from '../../../data/prairie/story/presentation-names.json' with {type:'json'};
import changes from '../../../data/designs/t2350/changes.json' with {type:'json'};
import {validateDeck} from '../src/index.ts';
import {basicDeck} from '../../basic-decks.ts';

test('T2350 applies the entire chosen name map with identical IDs and combat data',()=>{
  const store=new CardStore();
  const {cards,catalog,version}=store.read('v0.31.0.json');
  const previous=store.read('v0.30.0.json').catalog;
  const selected:Readonly<Record<string,string>>=names;
  assert.equal(version,'v0.31.0.json');
  assert.equal(cards.length,607);
  assert.equal(cards.filter(card=>card.collectible!==false).length,535);
  assert.equal(Object.keys(selected).length,cards.length);
  const updates:Readonly<Partial<Record<string,string>>>={
    ...presentationNames,
    clockwork_smith:'태엽 장치 정비사',
    rocket_raider:'로켓 돌격병',
    crowd_recruiter:'전열 교란병',
    big_game_hunter:'거인 사냥꾼',
  };
  const actual=[];
  for(const card of cards){
    const before=previous[card.id];
    assert.deepEqual(card,{...before,name:selected[card.id]},card.id);
    assert.equal(displayCardName(card,true),updates[card.id]??card.name,card.id);
    assert.equal(displayCardName(card,false),updates[card.id]??card.name,card.id);
    assert.ok(matchesCardSearch(card,cardSearchTerms(updates[card.id]??card.name)),card.id);
    assert.ok(matchesCardSearch(card,cardSearchTerms(before.name)),card.id);
    if(before.name!==card.name)actual.push({id:card.id,before:before.name,after:card.name});
  }
  assert.deepEqual(actual,changes);
  assert.equal(actual.length,331);
  assert.ok(actual.every(change=>!change.id.startsWith('exp1_')));
  const savedDeck=basicDeck(previous,'warrior');
  validateDeck(savedDeck,catalog);
  assert.equal(displayCardName(catalog.shield_wall,true),'방패 올리기');
  assert.equal(displayCardName(catalog.archmage_antonidas,true),'별빛의 용 아르키온');
});
