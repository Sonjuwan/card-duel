import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {CardStore} from '../apps/server/card-store.ts';
import compiled from '../data/designs/t1100/compiled-basic.json' with {type:'json'};
import tokens from '../data/designs/t1100/compiled-tokens.json' with {type:'json'};
import firstPatch from '../data/designs/t1100/compiled-patch-01.json' with {type:'json'};
import secondPatch from '../data/designs/t1100/compiled-patch-02.json' with {type:'json'};
import patch from '../data/designs/t1100/compiled-patch-03.json' with {type:'json'};
import latestPatch from '../data/designs/t1100/compiled-patch-04.json' with {type:'json'};
import preview from '../data/progression/t1100-expansion-rewards.json' with {type:'json'};

const bytes=readFileSync(new URL('../data/designs/t1100/runehall-t1100-design.json',import.meta.url));
const source=JSON.parse(bytes);
const distribution=(items,key)=>Object.fromEntries(Object.entries(Object.groupBy(items,item=>item[key])).map(([value,group])=>[value,group.length]));
const tribes={'없음':'none','야수':'beast','악마':'demon','용족':'dragon','멀록':'murloc','해적':'pirate','토템':'totem','기계':'mech','언데드':'undead','정령':'elemental'};
const rarities={'기본':'basic','일반':'common','희귀':'rare','영웅':'epic','전설':'legendary'};
const classes={'전사':'warrior','주술사':'shaman','도적':'rogue','성기사':'paladin','사냥꾼':'hunter','드루이드':'druid','흑마법사':'warlock','마법사':'mage','사제':'priest','공용':'neutral'};

test('T1100 design has 607 unique cards and preserves every currently published ID',()=>{
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'0eca2ccab431b2ab930243ea02fee79c30b1acf9bbda12942818760f116c5029');
  const {cards,keyword_glossary:glossary}=source;
  assert.equal(cards.length,607);
  assert.equal(new Set(cards.map(card=>card.id)).size,607);
  const collectible=cards.filter(card=>card.collectible);
  assert.equal(collectible.length,535);
  assert.equal(collectible.reduce((copies,card)=>copies+(card.rarity==='전설'?1:2),0),1008);
  assert.deepEqual(distribution(collectible,'set'),{'기본':133,'오리지널':249,'잿빛 성채':30,'강철 공방':123});
  assert.deepEqual(distribution(cards.filter(card=>!card.collectible),'set'),{'본편 비수집':55,'확장팩 비수집':17});
  assert.deepEqual(distribution(collectible,'kind'),{minion:341,spell:160,weapon:15,secret:19});
  assert.deepEqual(distribution(collectible.filter(card=>card.kind==='minion'),'tribe'),
    {'없음':135,'기계':46,'야수':34,'언데드':30,'정령':25,'용족':21,'악마':18,'해적':15,'멀록':12,'토템':5});
  assert.equal(Object.keys(glossary).length,17);
  assert.ok(cards.every(card=>card.keyword_refs.every(keyword=>Object.hasOwn(glossary,keyword))));
  const {cards:base}=new CardStore().read();
  const byId=new Map(cards.map(card=>[card.id,card]));
  for(const card of base)assert.equal(byId.get(card.id)?.collectible,card.collectible!==false,card.id);
});

test('T1100 reward preview and staged card faces match the canonical design',()=>{
  const expansion=source.cards.filter(card=>card.collectible&&['잿빛 성채','강철 공방'].includes(card.set));
  assert.deepEqual(preview,expansion.map(card=>({id:card.id,name:card.name,rarity:rarities[card.rarity],class:classes[card.class],set:card.set})));
  for(const [rarity,classCount,neutralCount] of [['common',4,22],['rare',2,23],['epic',2,10],['legendary',1,17]]){
    const group=preview.filter(card=>card.rarity===rarity);
    assert.equal(group.filter(card=>card.class==='neutral').length,neutralCount);
    for(const hero of Object.values(classes).filter(hero=>hero!=='neutral'))assert.equal(group.filter(card=>card.class===hero).length,classCount);
  }
  const staged=[...compiled,...tokens];
  assert.equal(new Set(staged.map(card=>card.id)).size,staged.length);
  for(const card of staged){
    const design=source.cards.find(item=>item.id===card.id);
    assert.equal(design.set,card.collectible===false?'본편 비수집':'기본');
    assert.equal(design.collectible,card.collectible!==false);
    for(const key of ['name','kind','cost','attack','health','durability'])assert.equal(card[key]??null,design[key]??null,card.id+' '+key);
    assert.equal(card.description,design.display_text);
    assert.equal(card.class,classes[design.class]);
    assert.equal(card.tribe,tribes[design.tribe]);
  }
});


test('the active server catalog uses the verified T1100 definitions and preserves every other card',()=>{
  const store=new CardStore();
  const {version,cards:active}=store.read(),{cards:previous}=store.read('v0.26.0.json');
  const {cards:first}=store.read('v0.25.0.json');
  assert.equal(version,'v0.28.0.json');
  const {cards:full}=store.read('v0.27.0.json');
  const {cards:released}=store.read('v0.24.0.json');
  const firstUpdates=new Map(firstPatch.map(card=>[card.id,card]));
  const releasedIds=new Set(released.map(card=>card.id));
  assert.deepEqual(first,[...released.map(card=>firstUpdates.get(card.id)??card),...firstPatch.filter(card=>!releasedIds.has(card.id))]);
  const secondUpdates=new Map(secondPatch.map(card=>[card.id,card]));
  const firstIds=new Set(first.map(card=>card.id));
  assert.deepEqual(previous,[...first.map(card=>secondUpdates.get(card.id)??card),...secondPatch.filter(card=>!firstIds.has(card.id))]);
  assert.equal(active.length,607);
  assert.equal(active.filter(card=>card.collectible!==false).length,535);
  assert.deepEqual(new Set(active.map(card=>card.id)),new Set(source.cards.map(card=>card.id)));
  const updates=new Map(patch.map(card=>[card.id,card]));
  const oldIds=new Set(previous.map(card=>card.id));
  const additions=patch.filter(card=>!oldIds.has(card.id));
  assert.equal(patch.length,updates.size);
  assert.deepEqual(full,[...previous.map(card=>updates.get(card.id)??card),...additions]);
  const activeById=new Map(active.map(card=>[card.id,card]));
  for(const spec of source.cards){
    const card=activeById.get(spec.id);
    for(const key of ['name','cost','attack','health','durability'])assert.equal(card[key]??null,spec[key]??null,spec.id+' '+key);
    assert.equal(card.tribe,tribes[spec.tribe],spec.id);
    assert.equal(card.class,classes[spec.class]??'neutral',spec.id);
    assert.equal(card.rarity,rarities[spec.rarity]??'basic',spec.id);
    assert.equal(card.kind,spec.kind==='part'?'spell':spec.kind,spec.id);
    if(spec.collectible&&spec.effect!=='효과 없음.')assert.equal(card.description,spec.display_text,spec.id);
  }
  const latestUpdates=new Map(latestPatch.map(card=>[card.id,card]));
  assert.deepEqual(active,full.map(card=>latestUpdates.get(card.id)??card));
  assert.equal(additions.filter(card=>card.collectible!==false).length,36);
  assert.equal(additions.filter(card=>card.collectible===false).length,3);
  const byId=new Map(source.cards.map(card=>[card.id,card]));
  for(const card of [...firstPatch,...secondPatch,...patch,...latestPatch]){
    const spec=byId.get(card.id);
    assert.equal(card.name,spec.name,card.id);
    assert.equal(card.class,classes[spec.class]??'neutral',card.id);
    assert.equal(card.rarity,rarities[spec.rarity]??'basic',card.id);
    assert.equal(card.tribe,tribes[spec.tribe],card.id);
    assert.equal(card.kind,spec.kind==='part'?'spell':spec.kind,card.id);
    assert.equal(card.part??false,spec.kind==='part',card.id);
    for(const key of ['cost','attack','health','durability'])assert.equal(card[key]??null,spec[key]??null,card.id+' '+key);
    if(card.description)assert.equal(card.description,spec.display_text,card.id);
    assert.equal(card.collectible!==false,spec.collectible,card.id);
  }
});
