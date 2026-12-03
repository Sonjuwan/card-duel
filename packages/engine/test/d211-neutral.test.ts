import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {validateDeck} from '../src/index.ts';

test('D211 changes only effects and descriptions of sourced common-pool cards',()=>{
  const store=new CardStore();
  const before=store.read('v0.31.0.json');
  const after=store.read('v0.32.0.json');
  assert.equal(after.version,'v0.32.0.json');
  assert.deepEqual(after.cards.map(card=>card.id),before.cards.map(card=>card.id));
  const fields=['id','name','class','kind','rarity','tribe','cost','attack','health','durability','collectible'] as const;
  let changed=0;
  for(const card of after.cards){
    const previous=before.catalog[card.id];
    for(const field of fields)assert.equal(Reflect.get(card,field),Reflect.get(previous,field),card.id+' '+field);
    if(card.class!=='neutral'||card.id.startsWith('exp1_'))assert.deepEqual(card,previous,card.id);
    if(JSON.stringify(card)!==JSON.stringify(previous))changed++;
  }
  assert.equal(changed,79);
  for(const hero of ['mage','warrior','rogue'] as const)
    assert.doesNotThrow(()=>validateDeck(basicDeck(before.catalog,hero),after.catalog));
  const {war_banner,citadel_knight,poultryizer}=after.catalog;
  assert.ok(war_banner.kind==='minion'&&citadel_knight.kind==='minion'&&poultryizer.kind==='minion');
  assert.deepEqual(war_banner.auras,[{target:'otherFriendlyMinions',attack:1,health:0}]);
  assert.deepEqual(citadel_knight.keywords,['charge']);
  assert.deepEqual(poultryizer.startTurn,[{kind:'randomTransform',target:'randomMinion',cardIds:['poultry_chicken']}]);
});
