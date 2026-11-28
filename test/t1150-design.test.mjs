import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {CardStore} from '../apps/server/card-store.ts';
import design from '../data/designs/t1150/runehall-t1150-design.json' with {type:'json'};
import expansion from '../data/progression/t1100-expansion-rewards.json' with {type:'json'};
import {FIRST_EXPANSION_LABEL} from '../packages/reward-path-config.ts';
import {buildGrowth} from '../packages/progression.ts';

test('T1150 activates the approved changes while retaining all card IDs, sets and unlisted mechanics',()=>{
  const sourceURL=new URL('../data/designs/t1100/runehall-t1100-design.json',import.meta.url);
  const bytes=readFileSync(sourceURL);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),design.source.sha256);
  const oldDesign=new Map(JSON.parse(bytes).cards.map(c=>[c.id,c]));
  const changes=new Map(design.changes.map(row=>[row.id,row]));
  assert.equal(changes.size,260);
  assert.equal(design.changes.filter(row=>row.category==='gameplay_proposal').length,51);

  const store=new CardStore();
  const {cards,catalog,version}=store.read('v0.29.0.json');
  const old=store.read('v0.28.0.json').catalog;
  assert.equal(version,'v0.29.0.json');
  assert.equal(cards.length,607);
  assert.equal(cards.filter(c=>c.collectible!==false).length,535);
  assert.deepEqual(new Set(cards.map(c=>c.id)),new Set(design.cards.map(c=>c.id)));

  for(const card of design.cards){
    const row=changes.get(card.id);
    const before=structuredClone(oldDesign.get(card.id));
    for(const [field,change] of Object.entries(row?.fields??{})){
      assert.deepEqual(before[field],change.before,card.id+' '+field);
      before[field]=change.after;
    }
    assert.deepEqual(before,card,card.id);

    const runtime=catalog[card.id],previous=old[card.id];
    const {name,description,detailDescription,...mechanics}=runtime;
    const {name:_name,description:_text,detailDescription:_detail,...previousMechanics}=previous;
    assert.equal(runtime.collectible!==false,card.collectible,card.id);
    assert.equal(name,card.name,card.id);
    for(const field of ['cost','attack','health','durability'])
      assert.equal(runtime[field]??null,card[field]??null,card.id+' '+field);
    if(row){
      assert.equal(description,card.display_text,card.id);
      assert.equal(detailDescription??description,card.effect,card.id);
      if(row.category!=='gameplay_proposal')assert.deepEqual(mechanics,previousMechanics,card.id);
    }else{
      assert.deepEqual(runtime,previous,card.id);
    }
  }
});

test('강철과 잿더미 combines both themes under the existing reward path and XP thresholds',()=>{
  const {catalog}=new CardStore().read();
  const {rewardPaths:paths,starterIds}=buildGrowth(catalog);
  assert.equal(starterIds.length,133);
  assert.deepEqual(paths.map(path=>[path.id,path.cardIds.length]),[['original',249],['expansion-1',153]]);
  assert.equal(paths[1].name,FIRST_EXPANSION_LABEL);
  assert.match(paths[1].name,/강철과 잿더미/);
  assert.deepEqual(paths.map(path=>path.unlocks.at(-1).xp),[69600,46000]);
  assert.deepEqual(new Set(paths[1].cardIds),new Set(expansion.map(card=>card.id)));
  assert.deepEqual(design.rules.expansion_groups['강철과 잿더미'],{
    id:'steel_and_ashes',themes:['잿빛 성채','강철 공방'],collectible_count:153
  });
});
