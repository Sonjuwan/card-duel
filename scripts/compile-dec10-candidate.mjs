import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const design=process.argv[2];
if(!design)throw Error('Usage: node scripts/compile-dec10-candidate.mjs <canonical docs/design-master directory>');
const read=(path)=>JSON.parse(readFileSync(path,'utf8'));
const write=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2)+'\n');
const ds=name=>read(resolve(design,name+'.json'));
const previous=read('data/cards/v0.35.0.json');
const roster=ds('cards/d393-original-roster');
const restoration=ds('cards/d394-original-restorations');
const active=new Set(roster.existing.filter(card=>card.action!=='퇴역').map(card=>card.id));
const cards=new Map(previous.map(card=>[card.id,card]));
for(const {id,afterPatch} of roster.existing)Object.assign(cards.get(id),afterPatch);
const history=new Map();
for(const {id,source,overrides} of restoration.rows){
  if(!history.has(source))history.set(source,new Map(read(source).map(card=>[card.id,card])));
  assert.ok(history.get(source).has(id),id);
  cards.set(id,{...history.get(source).get(id),...overrides});
}

const targeted=(kind,target,amount)=>({kind,target,amount});
const draw={kind:'draw',amount:1};
const newEffects={
  wr1_reed_rope:{keywords:['taunt']},
  wr1_ash_finch:{deathrattle:[targeted('heal','friendlyHero',2)]},
  wr1_shoal_runner:{targetRule:'friendlyMinion',battlecry:[{kind:'buff',target:'chosen',attack:0,health:2}]},
  wr1_ford_smith:{battlecry:[{kind:'armor',amount:2}]},
  wr1_reed_moth:{deathrattle:[draw]},
  wr1_kiln_guard:{keywords:['taunt'],battlecry:[targeted('heal','friendlyHero',2)]},
  wr1_lock_bridge:{targetRule:'friendlyMinion',battlecry:[{kind:'giveKeyword',target:'chosen',keyword:'taunt'}]},
  wr1_ferry_elk:{keywords:['rush']},
  wr1_flint_diver:{targetRule:'enemyMinion',battlecry:[targeted('damage','chosen',2)]},
  wr1_ridge_ox:{deathrattle:[draw]},
  wr1_sluice_ram:{keywords:['rush']},
  wr1_chalk_warden:{keywords:['taunt']},
  wr1_ember_carrier:{targetRule:'enemyMinion',battlecry:[targeted('damage','chosen',3)]},
  wr1_marsh_back:{battlecry:[targeted('heal','friendlyHero',6)]},
  wr1_lamp_keeper:{targetRule:'friendlyMinion',battlecry:[targeted('temporaryAttack','chosen',1),{kind:'temporaryRush',target:'chosen'}]},
  wr1_toll_ringer:{deathrattle:[{kind:'searchDeck',count:1,cardKind:'minion',minCost:1,maxCost:1}]},
  wr1_glass_wing:{keywords:['divineShield','rush']},
  wr1_flood_scribe:{battlecry:[{...draw,side:'both'}],deathrattle:[draw]},
  wr1_bell_hart:{battlecry:[{kind:'modifyHandMinions',discount:2,lowestCost:true,randomOne:true}]},
  wr1_weir_keeper:{deathrattle:[targeted('damage','enemyMinions',2)]},
  wr1_gate_winch:{keywords:['rush'],deathrattle:[{kind:'armor',amount:5}]},
  wr1_ferry_roha:{deathrattle:[{kind:'searchDeck',count:1,cardKind:'minion',highestCost:true}]},
};
for(const {id,text,role:_,...values} of roster.newCards){
  cards.set(id,{id,...values,description:text,...newEffects[id]});
  active.add(id);
}
const balance=ds('cards/d395-high-cost-and-class-balance');
for(const {id,after:{text,role:_,...numeric}} of balance.neutral)Object.assign(cards.get(id),numeric,{description:text});
for(const change of balance.classReview.filter(row=>row.action==='조정')){
  const card=cards.get(change.id);
  const path=change.field.split('.');
  const leaf=path.pop();
  const target=path.reduce((object,key)=>object[key],card);
  assert.equal(target[leaf],change.before,change.id+':'+change.field);
  target[leaf]=change.after;
  if(change.description){card.description=change.description;delete card.detailDescription;}
}
for(const {id,after} of ds('cards/d400-rarity-balance').changes)Object.assign(cards.get(id),after);

const basicEffects={
  frost_guard:{targetRule:'enemyMinion',battlecry:[{kind:'freeze',target:'chosen'}]},
  core_hound:{targetRule:'friendlyMinion',battlecry:[{kind:'buff',target:'chosen',attack:2,health:0}]},
  arena_master:{battlecry:[targeted('reduceAttackUntilSourceTurn','enemyMinions',1)]},
  war_construct:{deathrattle:[{kind:'summon',cardId:'clockwork_token',count:1}]},
  tower_mage:{targetRule:'enemyMinion',battlecry:[targeted('reducePermanentAttack','chosen',2)]},
};
for(const {id,after:{text,...values}} of ds('cards/d401-basic-control').changes.filter(card=>card.id!=='silver_gorilla')){
  const card=cards.get(id);
  delete card.keywords;
  delete card.detailDescription;
  Object.assign(card,values,basicEffects[id],{description:text});
}
for(const {id,text,searchAliases:_,resolution,...values} of ds('cards/d404-basic-spellpower').cards){
  const card=cards.get(id);
  delete card.detailDescription;
  if(id==='tower_mage')delete card.spellDamage;
  Object.assign(card,values,basicEffects[id],{description:text});
}

const regions=ds('art/d399-regional-card-review');
const aliasEntries=[];
for(const {id,displayName,searchAliases,previousName} of regions.cards){
  const card=cards.get(id);assert.ok(active.has(id),id);
  const aliases=[...new Set([card.name,previousName,...searchAliases])].filter(name=>name!==displayName);
  if(aliases.length)aliasEntries.push([id,aliases]);
  card.name=displayName;
}
for(const {id,searchAliases} of ds('cards/d404-basic-spellpower').cards)if(searchAliases)aliasEntries.push([id,searchAliases]);

const chosen=[...active].map(id=>cards.get(id));
const classNames=ds('cards/d391-d392-collection-and-classes').classes;
assert.equal(chosen.length,403);
assert.equal(chosen.filter(card=>card.rarity==='basic').length,133);
assert.equal(chosen.filter(card=>card.rarity!=='basic'&&card.class==='neutral').length,135);
assert.equal(chosen.filter(card=>card.class==='neutral'&&card.rarity==='basic'&&card.keywords?.includes('taunt')).length,5);
for(const hero of new Set(chosen.filter(card=>card.class!=='neutral').map(card=>card.class))){
  assert.equal(chosen.filter(card=>card.class===hero).length,25,hero);
  assert.equal(chosen.filter(card=>card.class===hero&&card.rarity==='basic').length,10,hero);
}
assert.equal(new Set(chosen.map(card=>card.class)).size,classNames.length+1);
const encounters=ds('cards/d397-nine-region-encounters');
mkdirSync('data/designs/dec10-base',{recursive:true});
write('data/cards/v0.36.0.json',[...cards.values()]);
write('data/designs/dec10-base/roster.json',{version:'v0.36.0',designCommit:'13e82ff',cardIds:[...active],retiredCardIds:roster.existing.filter(card=>card.action==='퇴역').map(card=>card.id),aliases:Object.fromEntries(aliasEntries)});
write('data/designs/dec10-base/encounters.json',{regions:encounters.regions,encounters:encounters.encounters});
write('data/designs/dec10-base/presentation.json',{cards:regions.cards,regions:ds('art/d398-region-presentation').regions});
