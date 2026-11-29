import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {CardStore} from '../apps/server/card-store.ts';
import {HERO_CLASSES,maxCardCopies} from '../packages/engine/src/index.ts';
import {dawnCrossroads as campaign,dawnRankLevels,dawnStages,dawnRewardIds} from '../packages/campaign/design.ts';
import reference from '../data/designs/dawn-crossroads/05-base-card-reference.json' with {type:'json'};
import exclusive from '../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import adventure from '../data/designs/dawn-crossroads/03-adventure-deck-seeds.json' with {type:'json'};
import arena from '../data/designs/dawn-crossroads/04-arena-deck-seeds.json' with {type:'json'};
import updates from '../data/designs/dawn-crossroads/07-arena-prefix-updates.json' with {type:'json'};

const {catalog,version,cards}=new CardStore().read();
const classes=new Map(campaign.classes.map((name,i)=>[name,HERO_CLASSES[i]]));
const referenceTribes={'없음':'none','야수':'beast','악마':'demon','용족':'dragon','멀록':'murloc','해적':'pirate','토템':'totem','기계':'mech','언데드':'undead','정령':'elemental'};
const differences=[];
for(const source of reference.cards){
  const live=catalog[source.id];
  assert.ok(live,source.id);
  const comparable={name:source.name,cost:source.cost,attack:source.attack,health:source.health,durability:source.durability,tribe:source.tribe==null?null:referenceTribes[source.tribe],description:source.display_text};
  for(const [field,value] of Object.entries(comparable)){
    if((live[field]??null)!==value)differences.push({id:source.id,field,design:value,approved:live[field]??null});
  }
}
const owned=[...campaign.initial_cards,...dawnRewardIds];
assert.equal(campaign.initial_cards.length,133);
assert.equal(dawnRewardIds.length,249);
assert.equal(new Set(owned).size,382);
assert.deepEqual([...new Set(owned)].sort(),cards.filter(c=>c.collectible!==false&&!c.id.startsWith('exp1_')).map(c=>c.id).sort());
assert.equal(dawnStages.length,13);
assert.equal(dawnStages.flatMap(stage=>stage.subareas).length,52);
assert.equal(dawnRankLevels.reduce((n,level)=>n+level.points_required,0),360);
assert.equal(dawnStages.reduce((n,stage)=>n+stage.xp_required,0),24900);
assert.deepEqual(dawnStages.flatMap(s=>s.rewards).map(r=>r.global_index),Array.from({length:249},(_,i)=>i+1));
assert.equal(exclusive.cards.length,234);
assert.equal(exclusive.tokens.length,22);
const aiCards=new Map(exclusive.cards.map(card=>[card.id,card]));
assert.equal(new Set([...aiCards.keys(),...exclusive.tokens.map(c=>c.id)]).size,256);
assert.ok([...aiCards.keys(),...exclusive.tokens.map(c=>c.id)].every(id=>!catalog[id]));
const errors=[];
function check(deck,pool,stage,boss=false){
  let size=0,op=0;
  for(const [id,copies] of Object.entries(deck.cards)){
    size+=copies;
    const live=catalog[id],ai=aiCards.get(id);
    if(ai){
      op+=copies;
      if(!stage||ai.stage_id!==stage.id||!ai.adventureAiDeckEligible||(!boss&&ai.boss_only)||copies<1||copies>2)errors.push({deck:deck.id,id,reason:'exclusive eligibility'});
    }else if(!pool.has(id)||!live||copies<1||copies>maxCardCopies(live)||!(live.class==='neutral'||live.class===classes.get(deck.class)))errors.push({deck:deck.id,id,reason:'approved catalogue eligibility'});
  }
  if(size!==30||op!==(stage?(boss?stage.boss_ai_op_copies:stage.ordinary_ai_op_copies):0))errors.push({deck:deck.id,reason:'deck size or exclusive copies'});
}
assert.equal(adventure.decks.length,2340);
assert.equal(adventure.bosses.length,13);
const variants=Map.groupBy(adventure.decks,deck=>`${deck.stage}/${deck.class}/${deck.archetype}`);
assert.equal(variants.size,13*36);
for(const group of variants.values()){
  assert.deepEqual(group.map(deck=>deck.variant).sort((a,b)=>a-b),[1,2,3,4,5]);
  for(const [i,a] of group.entries())for(const b of group.slice(i+1)){
    const retained=Object.entries(a.cards).reduce((n,[id,count])=>n+Math.min(count,b.cards[id]??0),0);
    assert.ok(30-retained>=6,`${a.id} / ${b.id}`);
  }
}
assert.equal(arena.decks.length,2520);
for(const deck of adventure.decks){
  const stage=dawnStages[deck.stage-1];
  check(deck,new Set(owned.slice(0,stage.start_owned_count)),stage);
}
for(const deck of adventure.bosses){
  const stage=dawnStages[deck.stage-1];
  check(deck,new Set(owned.slice(0,stage.end_owned_count)),stage,true);
  assert.ok(stage.boss_card_ids.every(id=>deck.cards[id]===2),deck.id);
}
const bySnapshot=Array.from({length:14},()=>new Map());
for(const deck of arena.decks)bySnapshot[deck.snapshot_after_stage].set(deck.id.replace(/^arena_pool\d+_/,'') ,deck);
assert.ok(bySnapshot.every(slots=>slots.size===180));
let slots=new Map(bySnapshot[0]);
const legal=new Set(campaign.initial_cards);
for(const deck of slots.values())check(deck,legal);
for(const [i,update] of updates.entries.entries()){
  assert.equal(update.unlock_index,i+1);
  assert.equal(update.unlocked_card_id,dawnRewardIds[i]);
  legal.add(update.unlocked_card_id);
  if(update.reset_snapshot_after_stage!=null)slots=new Map(bySnapshot[update.reset_snapshot_after_stage]);
  for(const {slot,remove,add} of update.changes){
    const deck=slots.get(slot);
    const cards={...deck.cards};
    assert.ok(cards[remove]>0,slot);
    if(--cards[remove]===0)delete cards[remove];
    cards[add]=(cards[add]??0)+1;
    slots.set(slot,{...deck,cards});
  }
  for(const [slot,deck] of slots)check({...deck,id:`prefix-${i+1}/${slot}`},legal);
}
assert.equal(updates.entries.length,249);
const report={version,differences,invalidDeckEntries:errors};
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({version,cardDifferences:differences.length,invalidDeckEntries:errors.length,candidates:4873,arenaPrefixes:250}));
if(errors.length)process.exitCode=1;
