import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import roster from '../../../data/designs/dec10-base/roster.json' with {type:'json'};
import {applyAction,createGame,getPlayerView,rankBotActions} from '../src/index.ts';
import type {Action,HeroClass,Minion} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.41.0.json');
const historicalIds=roster.cardIds.filter(id=>Object.hasOwn(catalog,id));
const definitions=historicalIds.map(id=>catalog[id]).filter(card=>card.kind!=='coin');
const unit=(instanceId:string,attack=3,health=10,cardId='wolf'):Minion=>({instanceId,cardId,attack,health,maxHealth:health,attacksRemaining:1});
const minion=(instanceId:string)=>({kind:'minion' as const,instanceId});
const hero=(player:0|1)=>({kind:'hero' as const,player});
const pass={type:'endTurn'} as const;
type CardAction=Extract<Action,{type:'playCard'}>;

function ready(className:HeroClass='mage'){
  let state=createGame(catalog,[basicDeck(catalog,className),basicDeck(catalog,'mage')],{seed:541,firstPlayer:0});
  for(const owner of [0,1] as const)state=applyAction(state,owner,{type:'mulligan',replace:[]});
  state.players[0].mana=state.players[0].maxMana=10;
  state.players[0].hand=[];
  return state;
}
function play(state:ReturnType<typeof ready>,cardId:string,action:Partial<CardAction>={}){
  state.players[0].hand.push({cardId,instanceId:'fixture-'+state.revision});
  return applyAction(state,0,{type:'playCard',instanceId:'fixture-'+state.revision,...action});
}

test('D466 and D467 match all 45 approved cells and count the 17 excluded costs separately',()=>{
  assert.equal(new Set(historicalIds).size,403);
  const rarities=['basic','common','rare','epic','legendary'];
  const result=Array.from({length:9},(_,i)=>rarities.map(tier=>definitions.filter(c=>c.cost===i+1&&c.rarity===tier).length));
  assert.deepEqual(result,[
    [25,21,13,7,3],[25,20,13,7,3],[25,20,13,7,3],[19,13,13,7,3],[15,12,12,6,3],
    [8,7,6,6,3],[5,4,4,4,3],[4,3,3,3,3],[3,3,2,2,2],
  ]);
  assert.equal(definitions.filter(c=>c.cost===0).length,12);
  assert.equal(definitions.filter(c=>c.cost>=10).length,5);
});

test('D463 Roha draws the most expensive minion and does not draw a more expensive spell',()=>{
  const s=ready();
  s.players[0].deck=['holy_wrath','silver_squire','river_lizard'].map((cardId,i)=>({cardId,instanceId:'draw'+i}));
  s.players[1].board=[unit('attacker')];
  const after=play(s,'wr1_ferry_roha');
  const r=after.players[0].board[0];
  assert.deepEqual([r.attack,r.health,after.players[0].mana],[1,1,9]);
  const enemy=applyAction(after,0,pass);
  const combat=applyAction(enemy,1,{type:'attack',attackerId:'attacker',target:minion(r.instanceId)});
  assert.equal(combat.players[0].hand[0].cardId,'river_lizard');
  assert.equal(combat.players[0].deck[0].cardId,'holy_wrath');
});

test('D465 high-cost battlecries, end-turn timing, and tokens resolve from the new definitions',()=>{
  const shield=ready();
  shield.players[1].board=[unit('enemy',4)];
  const debuff=play(shield,'heavy_shield',{target:minion('enemy')});
  assert.equal(debuff.players[1].board[0].attack,2);
  const during=applyAction(debuff,0,pass);
  assert.equal(during.players[1].board[0].attack,2);
  assert.equal(applyAction(during,1,pass).players[1].board[0].attack,4);

  const runner=ready();
  runner.players[0].board=[unit('ally',1,1)];
  const buffed=play(runner,'wr1_shoal_runner',{target:minion('ally')});
  assert.deepEqual([buffed.players[0].board[0].attack,buffed.players[0].board[0].health],[3,3]);

  const shot=ready();
  shot.players[1].board=[unit('target',3,5)];
  const planted=play(shot,'demolisher');
  assert.equal(planted.players[1].board[0].health,5);
  const fired=applyAction(planted,0,pass);
  assert.equal(fired.players[1].board[0].health,2);
  assert.equal(fired.players[1].health,30);
  assert.equal(applyAction(fired,1,pass).players[1].board[0].health,2);

  const gnome=ready();
  gnome.players[1].board=[unit('attacker',9)];
  const summoned=applyAction(play(gnome,'plague_gnome'),0,pass);
  const undead=applyAction(summoned,1,{type:'attack',attackerId:'attacker',target:minion(summoned.players[0].board[0].instanceId)});
  assert.deepEqual(undead.players[0].board.map(m=>[m.cardId,m.attack,m.health]),Array(2).fill(['plague_wraith_token',3,2]));

  const kodo=ready();
  kodo.players[1].board=[unit('legal',3),unit('high',4)];
  assert.deepEqual(play(kodo,'stampede_kodo').players[1].board.map(m=>m.instanceId),['high']);
  assert.deepEqual(play(ready(),'clockwork_smith').players[0].board.slice(1).map(m=>[m.attack,m.health]),[[2,1],[2,1]]);
});

test('D465 Holy Wrath summons first and reads the printed cost of the drawn card',()=>{
  const state=ready('paladin');
  state.players[1].board=[unit('target',3,12)];
  state.players[0].deck=[{cardId:'wolf',instanceId:'discounted',costDiscount:4}];
  const next=play(state,'holy_wrath');
  assert.deepEqual(next.players[0].board.map(m=>[m.attack,m.health]),[[6,6]]);
  assert.equal(next.players[0].hand[0].cardId,'wolf');
  assert.equal(next.players[1].board[0].health,7);
  assert.equal(next.players[1].health,30);
});

test('D467 Frost Guard may freeze up to two distinct enemy minions; the bot selects two',()=>{
  const state=ready();
  state.players[1].board=[unit('a'),unit('b'),unit('c')];
  for(const chosen of [[],[minion('b')],[minion('b'),minion('c')]]){
    const s=play(structuredClone(state),'frost_guard',{targets:chosen});
    assert.deepEqual(s.players[1].board.filter(m=>m.frozenThroughTurn!==undefined).map(m=>m.instanceId),chosen.map(c=>c.instanceId));
  }
  assert.throws(()=>play(structuredClone(state),'frost_guard',{targets:[minion('b'),minion('b')]}));
  assert.throws(()=>play(structuredClone(state),'frost_guard',{targets:[hero(1)]}));
  state.players[0].hand=[{cardId:'frost_guard',instanceId:'guard'}];
  const option=rankBotActions(getPlayerView(state,0),catalog,0,25).find(a=>a.type==='playCard'&&a.instanceId==='guard');
  assert.ok(option?.type==='playCard'&&option.targets?.length===2);
});

test('D467 printed-cost discount, lowest-attack control, healing ties and weapon summons',()=>{
  for(const [id,amount] of [['silver_squire',0],['wolf',1]] as const){
    const state=ready('shaman');
    state.players[0].deck=[{instanceId:'draw',cardId:id}];
    assert.equal(play(state,'far_sight').players[0].hand[0].costDiscount??0,amount);
  }
  const control=ready();
  control.players[1].board=[unit('a',3),unit('weak-a',1),unit('b',6),unit('weak-b',1)];
  const stolen=play(control,'crowd_recruiter');
  assert.equal(stolen.players[1].board.length,3);
  assert.ok(['weak-a','weak-b'].includes(stolen.players[0].board[1].instanceId));
  control.players[1].board.pop();
  assert.equal(play(control,'crowd_recruiter').players[1].board.length,3);
  for(const [health,expected] of [[[13,15],[16,15]],[[15,13],[15,16]],[[13,13],[13,13]]]){
    const state=ready();
    state.players[0].health=health[0];state.players[1].health=health[1];
    assert.deepEqual(play(state,'alexstrasza').players.map(p=>p.health),expected);
  }
  const weapon=ready('paladin');
  const equipped=play(weapon,'sword_of_justice');
  const summoned=play(equipped,'silver_squire');
  assert.equal(summoned.players[0].weapon?.durability,3);
  const card=catalog.silver_squire;
  assert.equal(card.kind,'minion');
  if(card.kind==='minion')assert.deepEqual(summoned.players[0].board.map(m=>[m.attack,m.health]),[[card.attack+2,card.health+2]]);
});

test('D467 revised combat stats, triggers, tokens and formation effects',()=>{
  const melee=ready();
  melee.players[0].board=[{...unit('cat',5,11,'night_cat'),keywords:['stealth'],attacksRemaining:2}];
  melee.players[1].board=[unit('enemy',1,20)];
  const first=applyAction(melee,0,{type:'attack',attackerId:'cat',target:minion('enemy')});
  assert.equal(first.players[1].board[0].health,13);
  assert.equal(applyAction(first,0,{type:'attack',attackerId:'cat',target:minion('enemy')}).players[1].board[0].health,8);
  for(const [id,expected] of [['reef_scout',[[1,1]]],['recruit',[[2,2]]],['wisp',[[1,1],[1,1]]]] as const){
    assert.deepEqual(play(ready(),id).players[0].board.slice(1).map(m=>[m.attack,m.health]),expected);
  }
  const placement=ready();
  placement.players[0].board=[unit('a'),unit('b'),unit('c')];
  const trained=play(placement,'ancient_mage',{position:1});
  assert.deepEqual(trained.players[0].board.map(m=>m.bonusSpellDamage??0),[2,0,2,0]);
  const druid=ready('druid');
  druid.players[0].board=[unit('a',1,1)];
  assert.deepEqual(play(structuredClone(druid),'cenarius',{choice:0}).players[0].board.slice(-1).map(m=>[m.attack,m.health]),[[1,1]]);
  assert.deepEqual(play(druid,'cenarius',{choice:1,target:minion('a')}).players[0].board.slice(0,1).map(m=>[m.attack,m.health]),[[2,2]]);
});

test('D470 Edwin excludes himself and King Krush can attack the enemy hero on entry',()=>{
  for(let prior=0;prior<=3;prior++){
    let s=ready('rogue');
    for(let n=0;n<prior;n++)s=play(s,'silver_squire');
    const entered=play(s,'edwin_vancleef');
    const edwin=entered.players[0].board.at(-1)!;
    assert.deepEqual([edwin.attack,edwin.health],[1+2*prior,1+2*prior]);
  }
  const next=play(ready('hunter'),'king_krush');
  const krush=next.players[0].board[0];
  assert.deepEqual([krush.attack,krush.health,next.players[0].mana],[4,4,6]);
  assert.equal(applyAction(next,0,{type:'attack',attackerId:krush.instanceId,target:hero(1)}).players[1].health,26);
});

test('D485 four missiles can kill their source and continue resolving',()=>{
  const nextCatalog=new CardStore().read('v0.42.0.json').catalog;
  let found=false;
  for(let seed=1;seed<=250&&!found;seed++){
    let state=createGame(nextCatalog,[basicDeck(nextCatalog,'mage'),basicDeck(nextCatalog,'mage')],{seed,firstPlayer:0});
    for(const side of [0,1] as const)state=applyAction(state,side,{type:'mulligan',replace:[]});
    state.players[0].mana=2;
    state.players[0].hand=[{instanceId:'bomber',cardId:'chaos_bomber'}];
    // A one-health modifier makes the first self-hit lethal. With an empty
    // board, all other hits must hit heroes, including the later missiles.
    state.players[0].hand[0].handHealth=-1;
    const after=applyAction(state,0,{type:'playCard',instanceId:'bomber'});
    if(!after.players[0].board.length&&after.players[0].health<30&&after.players[1].health<30){
      assert.equal(after.players[0].health+after.players[1].health,57);
      found=true;
    }
  }
  assert.ok(found);
});

test('candidate neutral patch preserves all historical collectible IDs and adds eleven approved starting cards',()=>{
  const next=new CardStore().read('v0.43.0.json').catalog;
  assert.equal(new Set(roster.cardIds).size,477);
  assert.ok(historicalIds.every(id=>roster.cardIds.includes(id)));
  const additions=roster.cardIds.filter(id=>!historicalIds.includes(id)&&!id.startsWith('draft_neutral_'));
  assert.equal(additions.length,11);
  for(const id of additions){
    const card=next[id];
    assert.ok(card?.kind==='minion'&&card.rarity==='basic'&&card.class==='neutral'&&card.collectible!==false);
  }
  assert.deepEqual([next.wr1_reed_rope.cost,next.wr1_logbridge_sentry.cost],[1,1]);
  assert.equal(next.wr1_reed_rope.kind==='minion'&&next.wr1_reed_rope.health,3);
  assert.equal(next.wr1_logbridge_sentry.kind==='minion'&&next.wr1_logbridge_sentry.health,3);
});

test('D481 bound minions cannot attack, but Ice Lance still freezes them on its first hit',()=>{
  const state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('enemy',2)];
  const bound=play(state,'tower_mage',{target:minion('enemy')});
  assert.equal(bound.players[1].board[0].boundThroughTurn,bound.turn+1);
  assert.equal(bound.players[1].board[0].frozenThroughTurn,undefined);
  bound.players[0].mana=8;
  const rebound=play(bound,'tower_mage',{target:minion('enemy')});
  assert.equal(rebound.players[1].board[0].boundThroughTurn,bound.turn+1);
  const resumed=JSON.parse(JSON.stringify(bound)) as typeof bound;
  const opponentTurn=applyAction(resumed,0,pass);
  assert.throws(()=>applyAction(opponentTurn,1,{type:'attack',attackerId:'enemy',target:hero(0)}),/포박/);
  assert.equal(applyAction(opponentTurn,1,pass).players[1].board[0].boundThroughTurn,undefined);
  const frozen=play(rebound,'ice_lance',{target:minion('enemy')});
  assert.equal(frozen.players[1].board[0].health,10);
  assert.equal(frozen.players[1].board[0].frozenThroughTurn,frozen.turn+1);
  assert.equal(play(frozen,'ice_lance',{target:minion('enemy')}).players[1].board[0].health,6);
});

test('Five approved regional candidates use their latest printed stats and resolve their effects',()=>{
  const live=new CardStore().read('v0.43.0.json').catalog;
  function readyCandidate(){
    const state=ready();
    state.catalog=live;
    return state;
  }
  for(const [id,cost,attack,health] of [[2,7,4,5],[3,8,9,10],[4,8,5,8],[5,9,7,7],[6,9,12,12]]){
    const unit=live['draft_neutral_'+id];
    assert.ok(unit.kind==='minion');
    assert.deepEqual([unit.cost,unit.attack,unit.health],[cost,attack,health]);
  }

  let state=readyCandidate();
  state.players[1].board=[unit('breaker',7)];
  state=play(state,'draft_neutral_2');
  const giant=state.players[0].board[0];
  state=applyAction(state,0,pass);
  state.players[1].board[0].attacksRemaining=1;
  state=applyAction(state,1,{type:'attack',attackerId:'breaker',target:minion(giant.instanceId)});
  assert.deepEqual(state.players[0].board.map(m=>[m.cardId,m.attack,m.health]),Array.from({length:2},()=>['draft_neutral_2_shard_token',3,3]));

  state=readyCandidate();
  state.players[0].health=17;
  assert.equal(play(state,'draft_neutral_4').players[0].health,25);

  const taunt={...unit('taunt'),keywords:['taunt' as const]};
  state=readyCandidate();
  state.players[0].board=[{...taunt,instanceId:'friendly-taunt'}];
  state.players[1].board=[taunt,unit('plain'),{...taunt,instanceId:'second-taunt'}];
  state=play(state,'draft_neutral_5');
  assert.deepEqual(state.players[1].board.map(m=>m.instanceId),['plain']);
  assert.ok(state.players[0].board.some(m=>m.instanceId==='friendly-taunt'));

  state=readyCandidate();
  state.players[0].board=[unit('ally'),unit('second-ally')];
  state.players[1].board=[unit('enemy')];
  state=play(state,'draft_neutral_6',{position:1});
  assert.deepEqual(state.players[0].board.map(m=>m.cardId),['draft_neutral_6']);
  assert.equal(state.players[1].board[0].instanceId,'enemy');
});

test('T230 approved defensive cards resolve against the right player, hand, and board',()=>{
  const next=new CardStore().read('v0.43.0.json').catalog;
  let state=ready();
  state.catalog=next;
  state.players[0].health=18;
  state=play(state,'draft_neutral_22');
  assert.equal(state.players[0].mana,9);
  state=applyAction(state,0,pass);
  assert.equal(state.players[0].health,27);

  state=ready();
  state.catalog=next;
  state.players[0].board=[{...unit('hurt'),health:5},unit('healthy')];
  state.players[1].board=[{...unit('enemy'),health:5}];
  state=play(state,'draft_neutral_56');
  assert.ok(state.players[0].board[0].keywords?.includes('divineShield'));
  assert.ok(!state.players[0].board[1].keywords?.includes('divineShield'));
  assert.ok(!state.players[1].board[0].keywords?.includes('divineShield'));

  state.players[0].mana=8;
  state=play(state,'draft_neutral_66');
  assert.equal(state.players[1].board[0].health,3);
  assert.equal(state.players[0].board[0].health,5);

  state=ready();
  state.catalog=next;
  state.players[0].hand=[{cardId:'wolf',instanceId:'hand-wolf'}];
  state.players[1].board=[unit('attacker')];
  state=play(state,'draft_neutral_20');
  const shard=state.players[0].board[0];
  state=applyAction(state,0,pass);
  state.players[1].board[0].attacksRemaining=1;
  state=applyAction(state,1,{type:'attack',attackerId:'attacker',target:minion(shard.instanceId)});
  assert.ok(state.players[0].hand[0].handKeywords?.includes('divineShield'));
});

test('T230 scout privately acknowledges the opposing top card without moving it',()=>{
  const state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  const originalDeck=structuredClone(state.players[1].deck);
  const revealed=play(state,'draft_neutral_7');
  const view=getPlayerView(revealed,0);
  assert.equal(view.self.choiceKind,'peek');
  assert.equal(view.self.pendingChoice?.[0].cardId,originalDeck[0].cardId);
  assert.notEqual(view.self.pendingChoice?.[0].instanceId,originalDeck[0].instanceId);
  assert.equal(getPlayerView(revealed,1).self.pendingChoice,undefined);
  const resumed=applyAction(revealed,0,{type:'chooseDeckCard',instanceId:view.self.pendingChoice![0].instanceId});
  assert.deepEqual(resumed.players[1].deck,originalDeck);
  assert.equal(resumed.players[0].hand.length,0);
  assert.equal(resumed.pendingChoice,undefined);

  state.players[1].deck=[];
  assert.equal(play(state,'draft_neutral_7').pendingChoice,undefined);
});

test('T230 hero attack triggers use the weapon attack at contact, including its last charge',()=>{
  for(const weapon of [null,{attack:4,durability:1}]){
    let state=ready();
    state.catalog=new CardStore().read('v0.43.0.json').catalog;
    state=play(state,'draft_neutral_19');
    state=play(state,'draft_neutral_51');
    state.players[0].weapon=weapon;
    state.players[0].heroAttack=1;
    state.players[0].heroAttacksRemaining=1;
    state=applyAction(state,0,{type:'heroAttack',target:hero(1)});
    const [smuggler,smith]=state.players[0].board;
    assert.equal(smuggler.attack,3);
    assert.ok(smuggler.keywords?.includes('stealth'));
    assert.equal(smith.attack,4+(weapon?.attack??2));
    assert.equal(state.players[0].weapon,null);
  }
});

test('T230 twin wraith copies in hand retain their deathrattle through successive deaths',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('attacker',3,10)];
  state=play(state,'draft_neutral_33');
  const attackWraith=()=>{
    state=applyAction(state,0,pass);
    state.players[1].board[0].attacksRemaining=1;
    state=applyAction(state,1,{type:'attack',attackerId:'attacker',target:minion(state.players[0].board[0].instanceId)});
  };
  attackWraith();
  const first=state.players[0].hand.find(c=>c.cardId==='draft_neutral_33')!;
  assert.equal(first.copyBaseStats,1);
  state=applyAction(state,1,pass);
  state.players[0].mana=2;
  state=applyAction(state,0,{type:'playCard',instanceId:first.instanceId});
  assert.deepEqual([state.players[0].board[0].attack,state.players[0].board[0].health],[1,1]);
  attackWraith();
  const second=state.players[0].hand.find(c=>c.cardId==='draft_neutral_33')!;
  assert.equal(second.copyBaseStats,1);
  assert.notEqual(second.instanceId,first.instanceId);
});

test('T230 Mor summons one 1/1 copy with original deathrattle and ignores later deaths in that turn',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('blocker',5,10)];
  state=play(state,'draft_neutral_24');
  state=play(state,'draft_neutral_33');
  state.players[0].board.push(unit('second',1,1));
  const wraith=state.players[0].board[1];
  wraith.attacksRemaining=1;
  state=applyAction(state,0,{type:'attack',attackerId:wraith.instanceId,target:minion('blocker')});
  const copies=state.players[0].board.filter(c=>c.cardId==='draft_neutral_33');
  assert.equal(copies.length,1);
  assert.deepEqual([copies[0].attack,copies[0].health],[1,1]);
  state=applyAction(state,0,{type:'attack',attackerId:'second',target:minion('blocker')});
  assert.equal(state.players[0].board.filter(c=>c.cardId==='wolf').length,0);
  const copy=state.players[0].board.find(c=>c.cardId==='draft_neutral_33')!;
  copy.attacksRemaining=1;
  state=applyAction(state,0,{type:'attack',attackerId:copy.instanceId,target:minion('blocker')});
  assert.equal(state.players[0].hand.filter(c=>c.cardId==='draft_neutral_33'&&c.copyBaseStats===1).length,2);
});

test('T230 leviathan freezes the attacked minion through Divine Shield and never freezes heroes',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[{...unit('shield',0,10),keywords:['divineShield']}];
  state=play(state,'draft_neutral_72');
  const attackerId=state.players[0].board[0].instanceId;
  state=applyAction(state,0,{type:'attack',attackerId,target:minion('shield')});
  assert.equal(state.players[1].board[0].health,10);
  assert.equal(state.players[1].board[0].frozenThroughTurn,state.turn+1);
  state=applyAction(state,0,pass);
  state=applyAction(state,1,pass);
  state=applyAction(state,0,{type:'attack',attackerId,target:hero(1)});
  assert.equal(state.players[1].heroFrozenThroughTurn,undefined);
});

test('T230 Mor only reacts to the first allied death even when played mid-turn',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[0].board=[unit('first',1,1),unit('second',1,1)];
  state.players[1].board=[unit('blocker',5,10)];
  state=applyAction(state,0,{type:'attack',attackerId:'first',target:minion('blocker')});
  state=play(state,'draft_neutral_24');
  state=applyAction(state,0,{type:'attack',attackerId:'second',target:minion('blocker')});
  assert.deepEqual(state.players[0].board.map(m=>m.cardId),['draft_neutral_24']);
});

test('T230 sacrifice is mandatory before entry and frees a full-board slot',()=>{
  const state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[0].board=Array.from({length:7},(_,i)=>unit('ally-'+i));
  assert.throws(()=>play(structuredClone(state),'draft_neutral_67'),/희생|대상/);
  const after=play(state,'draft_neutral_67',{target:minion('ally-2'),position:7});
  assert.equal(after.players[0].board.length,7);
  assert.ok(!after.players[0].board.some(m=>m.instanceId==='ally-2'));
  assert.equal(after.players[0].board.at(-1)?.cardId,'draft_neutral_67');
});

test('T230 prison removes a minion without a death and returns the same card when destroyed',()=>{
  const state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('prisoner',2,4),unit('breaker',30,10)];
  let after=play(state,'draft_neutral_68',{target:minion('prisoner')});
  assert.equal(after.players[1].minionDeaths,undefined);
  assert.deepEqual(after.players[1].board.map(m=>m.instanceId),['breaker']);
  const prisonId=after.players[0].board[0].instanceId;
  after=applyAction(after,0,pass);
  after.players[1].board[0].attacksRemaining=1;
  after=applyAction(after,1,{type:'attack',attackerId:'breaker',target:minion(prisonId)});
  assert.deepEqual(after.players[1].board.map(m=>m.instanceId),['breaker','prisoner']);
  assert.equal(after.players[0].board.length,0);
});

test('T230 stat swap takes two distinct allies and keeps both card identities',()=>{
  const state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[0].board=[{...unit('left',1,4),health:3},unit('right',6,8)];
  assert.throws(()=>play(structuredClone(state),'draft_neutral_37',{targets:[minion('left')]}),/둘/);
  assert.throws(()=>play(structuredClone(state),'draft_neutral_37',{targets:[minion('left'),minion('left')]}),/서로 다른/);
  const after=play(state,'draft_neutral_37',{targets:[minion('left'),minion('right')]});
  assert.deepEqual(after.players[0].board.slice(0,2).map(m=>[m.instanceId,m.attack,m.health,m.maxHealth]),[['left',6,8,8],['right',1,3,4]]);
});

test('T230 attack protection is used once, and the bodyguard receives opposing turn hero damage',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[0].board=[unit('first',1,4),unit('second',1,4)];
  state.players[1].board=[unit('opponent',3,10)];
  state=play(state,'draft_neutral_61');
  state=applyAction(state,0,{type:'attack',attackerId:'first',target:minion('opponent')});
  assert.equal(state.players[0].board[0].health,4);
  state=applyAction(state,0,{type:'attack',attackerId:'second',target:minion('opponent')});
  assert.equal(state.players[0].board[1].health,1);
  state.players[0].mana=10;
  state=play(state,'draft_neutral_60');
  const guard=state.players[0].board.at(-1)!;
  state=applyAction(state,0,pass);
  state.players[1].board[0].attacksRemaining=1;
  const heroHealth=state.players[0].health;
  state=applyAction(state,1,{type:'attack',attackerId:'opponent',target:hero(0)});
  assert.equal(state.players[0].health,heroHealth);
  assert.equal(state.players[0].board.find(m=>m.instanceId===guard.instanceId)?.health,guard.health-3);
});

test('T230 combat modifiers compare current attack, then expire after contact',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('strong',6,12),unit('equal',4,12)];
  state=play(state,'draft_neutral_44');
  const gladiator=state.players[0].board[0];
  gladiator.health=12;
  gladiator.maxHealth=12;
  gladiator.attacksRemaining=1;
  const higher=applyAction(state,0,{type:'attack',attackerId:gladiator.instanceId,target:minion('strong')});
  const equal=applyAction(state,0,{type:'attack',attackerId:gladiator.instanceId,target:minion('equal')});
  assert.equal(higher.players[1].board[0].health,5);
  assert.equal(equal.players[1].board[1].health,8);
  assert.equal(higher.players[0].board[0].attack,4);

  state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state.players[1].board=[unit('weak',1,20)];
  state=play(state,'draft_neutral_54');
  const rhino=state.players[0].board[0];
  state=applyAction(state,0,{type:'attack',attackerId:rhino.instanceId,target:minion('weak')});
  assert.equal(state.players[0].board[0].health,rhino.health);
});

test('T230 regional deathrattle copies the opponent’s latest spell even when previously used',()=>{
  let state=ready();
  state.catalog=new CardStore().read('v0.43.0.json').catalog;
  state=play(state,'draft_neutral_23');
  const collector=state.players[0].board[0];
  state=applyAction(state,0,pass);
  state.players[1].mana=10;
  for(const [index,cardId] of ['arcane_notes','mirage_patrol','arcane_notes'].entries()){
    const instanceId='opposing-history-'+index;
    state.players[1].hand.push({instanceId,cardId});
    state=applyAction(state,1,{type:'playCard',instanceId});
  }
  state.players[1].board=[unit('attacker',20,20)];
  state=applyAction(state,1,{type:'attack',attackerId:'attacker',target:minion(collector.instanceId)});
  assert.ok(state.players[0].hand.some(c=>c.cardId==='arcane_notes'));
  assert.ok(!state.players[0].hand.some(c=>c.cardId==='mirage_patrol'));
});

test('T230 first-summon health buff does not reset when its source enters mid-turn',()=>{
  const live=new CardStore().read('v0.43.0.json').catalog;
  let state=ready();
  state.catalog=live;
  state=play(state,'draft_neutral_25');
  state.players[0].mana=10;
  state=play(state,'wolf');
  state=play(state,'wolf');
  const wolf=live.wolf;
  assert.ok(wolf.kind==='minion');
  assert.deepEqual(state.players[0].board.slice(1).map(m=>m.health),[wolf.health+1,wolf.health]);

  state=ready();
  state.catalog=live;
  state=play(state,'wolf');
  state.players[0].mana=10;
  state=play(state,'draft_neutral_25');
  state.players[0].mana=10;
  state=play(state,'wolf');
  assert.equal(state.players[0].board.at(-1)?.health,wolf.health);
});

const regionalLive=new CardStore().read('v0.43.0.json').catalog;
function regionalFixture(){
  const state=ready();
  state.catalog=regionalLive;
  return state;
}
function deploy(state:ReturnType<typeof ready>,n:number,action:Partial<CardAction>={}){
  state.players[0].mana=10;
  return play(state,'draft_neutral_'+n,action);
}

test('T230 murloc attacks and deaths trigger different rewards, never from the source itself',()=>{
  let state=deploy(deploy(regionalFixture(),41),29);
  const [ambusher,warrior]=state.players[0].board;
  assert.ok(ambusher.keywords?.includes('stealth'));
  state.players[0].board.push(unit('charger',2,1,'reef_charger'));
  state.players[1].board.push(unit('defender',3,8));
  state=applyAction(state,0,{type:'attack',attackerId:'charger',target:minion('defender')});
  assert.equal(state.players[0].board[0].attack,ambusher.attack+1);
  assert.equal(state.players[0].board[1].health,warrior.health+1);
});

test('T230 spell listeners distinguish friendly casts and the second opposing spell',()=>{
  let s=deploy(deploy(deploy(deploy(regionalFixture(),17),47),13),42);
  const [parasite,,apprentice]=s.players[0].board;
  s=play(s,'ice_shard',{target:hero(1)});
  assert.equal(s.players[0].armor,2);
  assert.equal(s.players[0].board[2].health,apprentice.health+1);
  assert.equal(s.players[0].board[0].attack,parasite.attack);
  s=applyAction(s,0,pass);
  s.players[1].mana=10;
  for(let i=1;i<=3;i++){
    s.players[1].hand=[{instanceId:'cast-'+i,cardId:'ice_shard'}];
    s=applyAction(s,1,{type:'playCard',instanceId:'cast-'+i,target:hero(0)});
    assert.equal(s.players[0].board[0].attack,parasite.attack+i);
    assert.equal(s.players[0].hand.length,i>=2?2:0);
  }
});

test('T230 damage, deathrattle tokens, draws, healing and weapon durability resolve on death',()=>{
  for(const n of [9,10,14,30,43,59,74]){
    let s=deploy(regionalFixture(),n);
    const p=s.players[0];
    p.health=20;
    p.weapon={attack:2,durability:1};
    p.board[0].attacksRemaining=1;
    s.players[1].board.push(unit('wall',30,60));
    const hit=p.board[0].attack;
    s=applyAction(s,0,{type:'attack',attackerId:p.board[0].instanceId,target:minion('wall')});
    const after=s.players[0];
    assert.equal(after.health,n===9?23:n===10?18:20);
    assert.equal(after.weapon?.durability,n===30?2:1);
    assert.equal(s.players[1].board[0].health,60-hit-(n===14?1:0));
    assert.equal(after.hand.length,n===43?2:0);
    const stats=after.board.map(m=>[m.attack,m.health]);
    assert.deepEqual(stats,n===59?[[2,2],[2,2],[2,2]]:n===74?[[4,4],[4,4]]:[]);
  }
});

test('T230 kill effects, temporary attack bonus, survival draw and damage reaction',()=>{
  for(const n of [46,76,55]){
    let s=deploy(deploy(regionalFixture(),36),n);
    const attacker=s.players[0].board[1];
    attacker.attacksRemaining=1;
    s.players[1].board.push(unit('victim',1,n===55?15:1));
    s=applyAction(s,0,{type:'attack',attackerId:attacker.instanceId,target:minion('victim')});
    const after=s.players[0].board[1];
    if(n===46)assert.ok(after.keywords?.includes('divineShield'));
    if(n===76)assert.equal(after.health,after.maxHealth);
    if(n===55)assert.equal(s.players[1].board[0].health,15-attacker.attack-2);
    assert.equal(after.attack,attacker.attack);
    assert.equal(s.players[0].hand.length,1);
    s.players[0].board.push(unit('next'));
    s=applyAction(s,0,{type:'attack',attackerId:'next',target:hero(1)});
    assert.equal(s.players[0].hand.length,1);
  }
});

test('T230 dragons, keywords and hand discounts affect only the approved tribe',()=>{
  let s=deploy(regionalFixture(),11);
  const before=s.players[0].board[0].attack;
  s=deploy(s,21);
  assert.equal(s.players[0].board[0].attack,before+1);
  s=play(s,'draft_neutral_3');
  assert.equal(s.players[0].mana,2);
  s=play(s,'recruit');
  assert.equal(s.players[0].mana,1,'a cost-1 dragon does not receive the high-cost discount');
  s=regionalFixture();
  s.players[0].hand=[{instanceId:'mech',cardId:'harvest_golem'},{instanceId:'other',cardId:'wolf'}];
  s=deploy(s,45);
  assert.deepEqual(s.players[0].hand.map(c=>c.costDiscount??0),[2,0]);
  s.players[0].board.push({...unit('machine',4,4,'wr1_glass_wing'),keywords:['rush','divineShield']});
  s=deploy(s,50,{target:minion('machine')});
  assert.deepEqual(new Set(s.players[0].board.at(-1)?.keywords),new Set(['rush','divineShield']));
});

test('T230 friendly and opposing draws, turn hooks, coin and hero recovery',()=>{
  let s=deploy(regionalFixture(),65);
  assert.equal(s.players[0].hand.length,3);
  const enemy=s.players[1].hand.length;
  s=deploy(s,15);
  assert.equal(s.players[1].hand.length,enemy+1);
  s.players[0].health=10;
  s=deploy(deploy(deploy(deploy(s,73),53),57),52);
  assert.equal(s.players[0].health,17);
  s.players[0].heroAttack=1;
  s.players[0].heroAttacksRemaining=1;
  s=applyAction(s,0,{type:'heroAttack',target:hero(1)});
  assert.equal(s.players[0].hand.at(-1)?.cardId,'__coin');
  s=applyAction(s,0,pass);
  assert.equal(s.players[0].health,20);
  s=applyAction(s,1,pass);
  assert.equal(s.players[0].hand.length,4);
});

test('T230 spell power stacks with the cost penalty and stealth; solo attack bonus drops on summon',()=>{
  let s=deploy(regionalFixture(),8);
  assert.equal(s.players[0].board[0].attack,2);
  s=deploy(deploy(s,48),32);
  assert.equal(s.players[0].board[0].attack,1);
  assert.ok(s.players[0].board[1].keywords?.includes('stealth'));
  s.players[0].mana=10;
  s=play(s,'flame_sphere',{target:hero(1)});
  assert.equal(s.players[0].mana,5);
  assert.equal(s.players[1].health,21);
});

test('T230 silence, temporary doubling, ally shields and two-sided return',()=>{
  let s=regionalFixture();
  s.players[0].board=[{...unit('friend',3,5),health:2,keywords:['taunt']}];
  s.players[1].board=[{...unit('foe'),keywords:['taunt']}];
  s=deploy(s,31,{target:minion('friend')});
  assert.equal(s.players[0].board[0].health,s.players[0].board[0].maxHealth);
  assert.ok(s.players[0].board[0].silenced);
  s=deploy(s,49);
  assert.ok(s.players[1].board[0].silenced);
  assert.ok(s.players[0].board[1].silenced);
  const base=s.players[0].board[0].attack;
  s=deploy(s,18,{target:minion('friend')});
  assert.equal(s.players[0].board[0].attack,base*2);
  s=applyAction(s,0,pass);
  assert.equal(s.players[0].board[0].attack,base);
  s=applyAction(s,1,pass);
  s=deploy(s,75);
  assert.ok(s.players[0].board.slice(0,-1).every(m=>m.keywords?.includes('divineShield')));
  assert.ok(!s.players[0].board.at(-1)?.keywords?.includes('divineShield'));
  s=deploy(s,69);
  assert.deepEqual(s.players[0].board.map(c=>c.cardId),['draft_neutral_69']);
  assert.equal(s.players[1].board.length,0);
  assert.ok(s.players[1].hand.some(c=>c.instanceId==='foe'));
});

test('T230 mirror swaps attack only with a played opposing minion',()=>{
  let s=deploy(regionalFixture(),58);
  s=applyAction(s,0,pass);
  s.players[1].mana=10;
  s.players[1].hand=[{instanceId:'from-hand',cardId:'wolf'}];
  s=applyAction(s,1,{type:'playCard',instanceId:'from-hand'});
  const wolf=regionalLive.wolf;
  assert.ok(wolf.kind==='minion');
  assert.deepEqual([s.players[0].board[0].attack,s.players[1].board[0].attack],[wolf.attack,5]);
});

test('T230 the two zero attack minions react to enemy attacks without attacking themselves',()=>{
  for(const n of [12,16]){
    let s=deploy(regionalFixture(),n);
    s.players[1].board=[unit('invader',2,4)];
    s=applyAction(s,0,pass);
    s=applyAction(s,1,{type:'attack',attackerId:'invader',target:minion(s.players[0].board[0].instanceId)});
    const after=s.players[0];
    if(n===12){
      assert.equal(after.board.length,0);
      const token=regionalLive[after.hand[0].cardId];
      assert.ok(token.kind==='minion');
      assert.deepEqual([token.tribe,token.cost,token.attack,token.health,token.collectible],['mech',1,2,1,false]);
    }else{
      assert.deepEqual([after.board[0].attack,after.board[0].health],[2,1]);
    }
  }
});

test('D489 scrivener privately keeps or bottoms the same instance across a save',()=>{
  const state=regionalFixture(),deck=state.players[0].deck;
  deck[0].costDiscount=1;
  const after=play(state,'wr1_apprentice_scrivener');
  const view=getPlayerView(after,0).self;
  assert.equal(view.choiceKind,'scry');
  assert.equal(view.pendingChoice![0].cardId,deck[0].cardId);
  assert.equal(getPlayerView(after,1).self.pendingChoice,undefined);
  assert.throws(()=>applyAction(after,0,{type:'chooseDeckCard',instanceId:deck[0].instanceId}));
  for(const index of [0,1]){
    const next=applyAction(JSON.parse(JSON.stringify(after)),0,{type:'chooseDeckCard',instanceId:view.pendingChoice![index].instanceId});
    assert.equal(next.pendingChoice,undefined);
    assert.equal(next.players[0].hand.length,0);
    assert.deepEqual(next.players[0].deck,index?[...deck.slice(1),deck[0]]:deck);
  }
  state.players[0].deck=[];
  assert.equal(play(state,'wr1_apprentice_scrivener').pendingChoice,undefined);
});

test('D489 standard bearer moves the same damaged ally without resummoning or refreshing attacks',()=>{
  const s=regionalFixture(),a=unit('a');
  a.health=2;a.attacksRemaining=0;
  s.players[0].board=[a,unit('b')];
  s.players[1].board=[unit('enemy')];
  const id='wr1_march_standard_bearer';
  assert.throws(()=>play(structuredClone(s),id,{choice:0,target:minion('enemy')}));
  const kept=play(structuredClone(s),id,{choice:1});
  assert.equal(kept.players[0].board[0].instanceId,'a');
  const moved=play(s,id,{choice:0,target:minion('a')}).players[0].board;
  assert.equal(moved.length,3);
  assert.deepEqual(moved.at(-1),{...a,auraAttack:0,auraHealth:0});
});

test('D497 forest banner only gains +2/+1 after an allied minion attacked this turn, even if it died',()=>{
  const s=regionalFixture(),id='wr1_woodtrail_banner_bearer';
  const stats=(state:typeof s)=>play(state,id).players[0].board.slice(-1).map(m=>[m.attack,m.health]);
  assert.deepEqual(stats(structuredClone(s)),[[3,4]]);
  s.players[0].board=[unit('a',1,1)];
  s.players[1].board=[unit('b',2,2)];
  const next=applyAction(s,0,{type:'attack',attackerId:'a',target:minion('b')});
  assert.equal(next.players[0].board.length,0);
  assert.deepEqual(stats(structuredClone(next)),[[5,5]]);
  assert.deepEqual(stats(applyAction(applyAction(next,0,pass),1,pass)),[[3,4]]);
});

test('D489 matriarch may return only another damaged ally',()=>{
  const s=regionalFixture(),id='wr1_ledge_matriarch';
  s.players[0].board=[unit('hurt'),unit('healthy')];
  s.players[1].board=[unit('enemy')];
  s.players[0].board[0].health=s.players[1].board[0].health=1;
  for(const target of ['healthy','enemy'])assert.throws(()=>play(structuredClone(s),id,{choice:0,target:minion(target)}));
  assert.equal(play(structuredClone(s),id,{choice:1}).players[0].board.length,3);
  const next=play(s,id,{choice:0,target:minion('hurt')}).players[0];
  assert.equal(next.board.length,2);
  assert.deepEqual(next.hand.map(c=>c.cardId),['wolf']);
});

test('D489 rescue ship deploys up to two cheap minions from hand within space without battlecries',()=>{
  for(const [size,expected] of [[0,2],[5,1],[6,0]]){
    const s=regionalFixture(),p=s.players[0];
    p.board=Array.from({length:size},(_,i)=>unit('ally-'+i));
    p.hand=['wr1_apprentice_scrivener','wr1_logbridge_sentry','wr1_woodtrail_banner_bearer','ice_lance'].map((cardId,i)=>({instanceId:'hand-'+i,cardId}));
    const next=play(s,'wr1_ferryway_rescue_ship');
    assert.equal(next.pendingChoice,undefined);
    assert.equal(next.players[0].board.length,size+1+expected);
    assert.equal(next.players[0].hand.length,4-expected);
    assert.deepEqual(next.players[0].hand.slice(-2),p.hand.slice(2,4));
  }
});

test('D497 ferry elk summons an actual opposing hand minion without its battlecry and respects a full board',()=>{
  for(const [count,hasMinion] of [[0,true],[7,true],[0,false]] as const){
    const s=regionalFixture(),enemy=s.players[1];
    enemy.board=Array.from({length:count},(_,i)=>unit('enemy-'+i));
    enemy.hand=[{instanceId:'spell',cardId:'ice_lance'}];
    if(hasMinion)enemy.hand.push({instanceId:'guest',cardId:'wr1_apprentice_scrivener'});
    const next=play(s,'wr1_ferry_elk'),elk=next.players[0].board[0];
    assert.deepEqual([elk.attack,elk.health,next.players[0].mana],[7,5,5]);
    assert.ok(elk.keywords?.includes('rush'));
    assert.equal(next.pendingChoice,undefined);
    const pulled=count<7&&hasMinion;
    assert.equal(next.players[1].board.length,count+Number(pulled));
    assert.deepEqual(next.players[1].hand,pulled?enemy.hand.slice(0,1):enemy.hand);
    if(pulled)assert.equal(next.players[1].board[0].instanceId,'guest');
  }
});
