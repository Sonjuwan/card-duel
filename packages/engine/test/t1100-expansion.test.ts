import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createGame,getPlayerView,starterDeck,validateDeck} from '../src/index.ts';
import {CardStore} from '../../../apps/server/card-store.ts';
import {candidates} from '../src/simulate.ts';
import type {Action,GameState,HeroClass,Minion,PlayerId,Target} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.28.0.json');
function setup(hero:HeroClass){
  let s=createGame(catalog,[starterDeck(catalog,hero),starterDeck(catalog,'warrior')],{seed:21,firstPlayer:0});
  for(const player of [0,1] as const)s=applyAction(s,player,{type:'mulligan',replace:[]});
  s.players[0].mana=10;s.players[0].maxMana=10;
  return s;
}
function play(s:GameState,id:string,options:Partial<Extract<Action,{type:'playCard'}>>={}){
  const instanceId='test-'+s.nextId++;
  s.players[0].hand.push({cardId:id,instanceId});
  return applyAction(s,0,{type:'playCard',instanceId,...options});
}
function board(s:GameState,owner:PlayerId,id:string,health:number,attack=1,maxHealth=health){
  const m={instanceId:'test-'+s.nextId++,cardId:id,health,maxHealth,attack,attacksRemaining:1};
  s.players[owner].board.push(m);
  return m;
}

test('new collectible expansion cards are legal in their class decks and their tokens are not',()=>{
  const deck=starterDeck(Object.fromEntries(Object.entries(catalog).filter(([id])=>id!=='exp1_c_0270')),'warlock');
  deck.cards[0]='exp1_c_0270';
  validateDeck(deck,catalog);
  deck.cards[0]='exp1_t_0590';
  assert.throws(()=>validateDeck(deck,catalog));
});

test('Ash Citadel resolves deathrattle summon, armor, and damage to injured enemies only',()=>{
  let s=setup('warlock');
  board(s,0,'exp1_c_0068',3);
  board(s,0,'exp1_c_0067',3);
  board(s,0,'exp1_c_0070',3);
  const wounded=board(s,1,'ogre',4,1,6);
  const full=board(s,1,'ogre',5);
  s=play(s,'twisting_nether');
  assert.equal(s.players[0].armor,2);
  assert.equal(s.players[0].board[0].cardId,'exp1_t_0584');

  s=setup('druid');
  board(s,0,'exp1_c_0070',1);
  const woundedEnemy=board(s,1,wounded.cardId,4,1,6);
  const fullEnemy=board(s,1,full.cardId,5);
  s=play(s,'moon_spark',{target:{kind:'minion',instanceId:s.players[0].board[0].instanceId}});
  assert.equal(s.players[1].board.find(m=>m.instanceId===woundedEnemy.instanceId)?.health,2);
  assert.equal(s.players[1].board.find(m=>m.instanceId===fullEnemy.instanceId)?.health,5);
});

test('Steel Workshop mech search draws the existing deck instance without replacement or fatigue',()=>{
  let s=setup('druid');
  s.players[0].deck=[{cardId:'wolf',instanceId:'non-mech'},{cardId:'exp1_c_0390',instanceId:'mech',costDiscount:1}];
  s=play(s,'exp1_c_0409');
  assert.ok(s.players[0].hand.some(c=>c.instanceId==='mech'&&c.costDiscount===1));
  assert.ok(s.players[0].deck.some(c=>c.instanceId==='non-mech'));
  s=play(s,'exp1_c_0409');
  assert.equal(s.players[0].deck.length,1);
  assert.equal(s.players[0].fatigue,0);
});

test('Steel Workshop selected recovery heals machines fully and ordinary minions for three',()=>{
  let s=setup('priest');
  const ordinary=board(s,0,'ogre',1,1,7);
  const machine=board(s,0,'exp1_c_0390',1,1,7);
  s=play(s,'exp1_c_0410',{target:{kind:'minion',instanceId:ordinary.instanceId}});
  s=play(s,'exp1_c_0410',{target:{kind:'minion',instanceId:machine.instanceId}});
  assert.equal(s.players[0].board[0].health,4);
  assert.equal(s.players[0].board[1].health,7);
});

test('Rush permits immediate minion attacks, respects taunt, and permits face attacks from the next own turn',()=>{
  let s=setup('warrior');
  s=play(s,'vanguard_elite');
  const reaper=s.players[0].board[0];
  const face={kind:'hero' as const,player:1 as const};
  const strike=(target:Target)=>({type:'attack',attackerId:reaper.instanceId,target});
  assert.equal(reaper.attacksRemaining,1);
  assert.throws(()=>applyAction(s,0,strike(face)),/적 하수인만/);
  assert.ok(!candidates(s,0).some(a=>a.type==='attack'&&a.attackerId===reaper.instanceId&&a.target.kind==='hero'));
  const regular=board(s,1,'wolf',2);
  const guard:Minion=board(s,1,'recruit',1);
  guard.keywords=['taunt'];
  assert.throws(()=>applyAction(s,0,strike({kind:'minion',instanceId:regular.instanceId})),/도발/);
  s=applyAction(s,0,strike({kind:'minion',instanceId:guard.instanceId}));
  assert.equal(s.players[0].board[0].attacksRemaining,0);
  s=applyAction(applyAction(s,0,{type:'endTurn'}),1,{type:'endTurn'});
  s=applyAction(s,0,strike(face));
  assert.equal(s.players[1].health,26);
});

test('first qualifying direct play grants Rush once; the hound spell caps at five',()=>{
  let s=setup('warrior');
  s=play(s,'charge_officer');
  s=play(s,'wolf');
  s=play(s,'wolf');
  assert.deepEqual(s.players[0].board.slice(1).map(m=>m.attacksRemaining),[1,0]);
  assert.deepEqual(s.players[0].board[1].keywords,['rush']);
  s=setup('hunter');
  for(let i=0;i<7;i++)board(s,1,'wolf',2);
  s=play(s,'hound_release');
  assert.equal(s.players[0].board.length,5);
  assert.ok(s.players[0].board.every(m=>m.cardId==='hound_token'&&m.attacksRemaining===1));
});

test('own-turn undead deaths and prior opponent-turn deaths qualify separately',()=>{
  const target=(m:Minion)=>({target:{kind:'minion' as const,instanceId:m.instanceId}});
  let s=setup('priest');
  const undead=board(s,0,'vanguard_elite',1),enemy=board(s,1,'wolf',4);
  s=play(s,'test_of_steel',target(undead));
  s=play(s,'sacred_spark',target(enemy));
  assert.equal(s.players[1].board[0].health,2);
  s=play(s,'shadow_blade');
  assert.equal(s.players[1].health,27);

  s=setup('priest');
  board(s,0,'vanguard_elite',1);
  s=applyAction(s,0,{type:'endTurn'});
  const attacker=board(s,1,'wolf',4);
  s=applyAction(s,1,{type:'attack',attackerId:attacker.instanceId,target:{kind:'minion',instanceId:s.players[0].board[0].instanceId}});
  s=applyAction(s,1,{type:'endTurn'});
  s.players[0].mana=10;
  s=play(s,'sacred_spark',target(attacker));
  assert.equal(s.players[1].board.length,0);
  s=play(s,'shadow_blade');
  assert.equal(s.players[1].health,28);
});

test('parts use the six-token pool, track distinct direct uses, consume a qualifying reservation and preserve a stronger buffer',()=>{
  let s=setup('rogue');
  s.players[0].hand=[];
  s=play(s,'exp1_c_0202');
  assert.ok(/^exp1_t_057[0-5]$/.test(s.players[0].hand[0].cardId));
  const m=board(s,0,'wolf',3);
  const target={kind:'minion' as const,instanceId:m.instanceId};
  s.players[0].mana=10;
  s=play(s,'exp1_t_0575',{target});
  s=play(s,'exp1_t_0575',{target});
  s=play(s,'exp1_t_0574',{target});
  assert.deepEqual(s.players[0].partIdsUsed,['exp1_t_0575','exp1_t_0574']);
  assert.equal(s.players[0].partsPlayedThisTurn,3);
  assert.equal(s.players[0].board[1].buffer?.amount,2);
  s=play(s,'exp1_t_0573');
  s.players[0].mana=10;
  s=play(s,'wolf');
  assert.equal(s.players[0].reservedCosts?.length,1);
  s=play(s,'exp1_c_0390');
  assert.equal(s.players[0].mana,10-catalog.wolf.cost-Math.max(1,catalog.exp1_c_0390.cost-1));
  assert.equal(s.players[0].reservedCosts?.length,0);
  s=applyAction(s,0,{type:'endTurn'});
  const attacker=board(s,1,'ogre',7,3);
  s=applyAction(s,1,{type:'attack',attackerId:attacker.instanceId,target});
  assert.equal(s.players[0].board[1].health,2);
  assert.equal(s.players[0].board[1].buffer,undefined);
});

test('hand growth is attached to the original card instance and armor is spent only once by area damage',()=>{
  let s=setup('druid');
  s.players[0].hand=[{cardId:'ogre',instanceId:'large'},{cardId:'wolf',instanceId:'small'}];
  s=play(s,'exp1_c_0254');
  assert.equal(s.players[0].hand[0].handHealth,1);
  assert.equal(s.players[0].hand[0].costDiscount,1);
  assert.equal(s.players[0].hand[1].handHealth,undefined);
  s.players[0].mana=10;
  s=applyAction(s,0,{type:'playCard',instanceId:'large'});
  assert.equal(s.players[0].board[0].maxHealth,8);
  assert.equal(s.players[0].mana,5);
  s.players[0].mana=10;
  s.players[0].armor=3;
  board(s,1,'ogre',7);board(s,1,'wolf',3);
  s=play(s,'exp1_c_0173');
  assert.equal(s.players[0].armor,0);
  assert.equal(s.players[1].board.length,1);
  assert.equal(s.players[1].board[0].health,4);
});

test('first-time class expansion cards always have a legal action in a seeded representative board',()=>{
  for(const card of Object.values(catalog)){
    if(!card.id.startsWith('exp1_c_')||card.kind==='coin'||card.collectible===false)continue;
    const s=setup(card.class==='neutral'?'warrior':card.class);
    s.players[0].hand=[{cardId:card.id,instanceId:'expansion'}];
    s.players[0].armor=3;
    s.players[0].weapon={attack:2,durability:1};
    board(s,0,'exp1_c_0390',1,2,4);
    board(s,0,'wolf',1,2,3);
    board(s,1,'exp1_c_0390',2,2,4);
    board(s,1,'ogre',5,6,7);
    const options=candidates(s,0).filter(a=>a.type==='playCard'&&a.instanceId==='expansion');
    assert.ok(options.length,card.id);
    assert.doesNotThrow(()=>applyAction(s,0,options[0]),card.id);
  }
});

test('first deployment tracks distinct starting-deck originals and keeps private origin out of the opponent view',()=>{
  let s=setup('druid');
  s.players[0].hand=[
    {cardId:'ogre',instanceId:'original-a',startDeckOwner:0},
    {cardId:'ogre',instanceId:'original-b',startDeckOwner:0},
    {cardId:'core_hound',instanceId:'generated'},
  ];
  for(const id of ['original-a','original-b','generated']){
    s.players[0].mana=10;
    s=applyAction(s,0,{type:'playCard',instanceId:id});
  }
  assert.deepEqual(s.players[0].deployments?.map(d=>d.instanceId),['original-a','original-b']);
  assert.ok(!getPlayerView(s,1).opponent.board.some(m=>Object.hasOwn(m,'startDeckOwner')));
  assert.equal(getPlayerView(s,1).opponent.deployments,undefined);
  s.players[0].mana=10;
  s=play(s,'twisting_nether');
  assert.ok(s.players[0].deployments?.every(d=>d.died));
  s.players[0].mana=10;
  s=play(s,'exp1_c_0133');
  assert.deepEqual(s.players[0].board.map(m=>m.cardId),['exp1_c_0133','ogre']);
  assert.equal(s.players[0].board[1].startDeckOwner,undefined);
  assert.equal(s.players[0].deployments?.length,2);
});

test('direct recruitment from the deck preserves original eligibility and summons no duplicate types',()=>{
  let s=setup('druid');
  s.players[0].deck=[
    {cardId:'exp1_c_0500',instanceId:'deck-a',startDeckOwner:0},
    {cardId:'exp1_c_0500',instanceId:'deck-b',startDeckOwner:0},
    {cardId:'exp1_c_0425',instanceId:'deck-c',startDeckOwner:0},
  ];
  s=play(s,'exp1_c_0260');
  assert.deepEqual(new Set(s.players[0].board.slice(1).map(m=>m.cardId)),new Set(['exp1_c_0500','exp1_c_0425']));
  assert.equal(s.players[0].deck.length,1);
  assert.equal(s.players[0].deployments?.length,2);
});

test('circuit replication pays at most once and a generated replica cannot trigger the next copy',()=>{
  let s=setup('rogue');
  s.players[0].hand=[];
  for(const id of ['exp1_c_0431','exp1_c_0431','exp1_c_0390','exp1_c_0390'])board(s,0,id,4);
  const target={kind:'minion' as const,instanceId:s.players[0].board[2].instanceId};
  s=play(s,'exp1_t_0575',{target});
  assert.equal(s.players[0].hand.length,1);
  const replica=s.players[0].hand[0];
  assert.equal(replica.noPartRecursion,true);
  s=applyAction(s,0,{type:'playCard',instanceId:replica.instanceId,target});
  assert.equal(s.players[0].hand.length,0);
  assert.deepEqual(s.players[0].partIdsUsed,['exp1_t_0575']);
});

test('the Arcane Reflector consumes only after actual minion spell damage, after the spell has resolved',()=>{
  let s=setup('mage');
  s.players[1].secrets.push({cardId:'exp1_c_0291',instanceId:'secret'});
  const minion=board(s,1,'wolf',5);
  (s.players[1].board[0] as Minion).keywords=['divineShield'];
  const target={kind:'minion' as const,instanceId:minion.instanceId};
  s=play(s,'ice_shard',{target});
  assert.equal(s.players[1].secrets.length,1);
  s=play(s,'ice_shard',{target});
  assert.equal(s.players[1].secrets.length,0);
  assert.equal(s.players[0].health,27);
  assert.ok(s.players[1].hand.some(c=>/^exp1_t_057[0-5]$/.test(c.cardId)));
});

test('temporary Windfury permits a second attack only against minions and expires at end of turn',()=>{
  let s=setup('shaman');
  const own:Minion=board(s,0,'wolf',5,3),enemy=board(s,1,'ogre',7,1);
  const heroHit={type:'attack',attackerId:own.instanceId,target:{kind:'hero',player:1}};
  s=play(s,'wind_blessing',{target:{kind:'minion',instanceId:own.instanceId}});
  assert.equal(s.players[0].board[0].attacksRemaining,2);
  s=applyAction(s,0,heroHit);
  assert.throws(()=>applyAction(s,0,heroHit),/임시 질풍/);
  s=applyAction(s,0,{type:'attack',attackerId:own.instanceId,target:{kind:'minion',instanceId:enemy.instanceId}});
  s=applyAction(s,0,{type:'endTurn'});
  assert.ok(!s.players[0].board[0].keywords?.includes('windfury'));
});

test('Void Devourer can take one adjacent ally at the selected insertion gap',()=>{
  let s=setup('warlock');
  const near=board(s,0,'wolf',2,3);
  board(s,0,'wolf',2,3);
  const far=board(s,0,'ogre',6,6);
  const source={cardId:'void_devourer',instanceId:'devourer'};
  s.players[0].hand.push(source);
  const playDevourer=(m:Minion)=>({type:'playCard',instanceId:source.instanceId,position:0,choice:0,target:{kind:'minion',instanceId:m.instanceId}});
  assert.throws(()=>applyAction(s,0,playDevourer(far)),/선택할 수 없는/);
  s=applyAction(s,0,playDevourer(near));
  assert.ok(!s.players[0].board.some(m=>m.instanceId===near.instanceId));
  assert.ok(s.players[0].board.some(m=>m.instanceId===far.instanceId));
  const card=catalog.void_devourer;
  assert.equal(card.kind,'minion');
  assert.equal(s.players[0].board[0].attack,card.attack+3);
  assert.equal(s.players[0].board[0].health,card.health+2);
});

test('Cabal possession accepts a third attack point only after a qualifying undead death',()=>{
  let s=setup('priest');
  const enemy=board(s,1,'wolf',2,3);
  s.players[0].hand.push({cardId:'cabal_shadow_priest',instanceId:'cabal'});
  const act={type:'playCard',instanceId:'cabal',target:{kind:'minion',instanceId:enemy.instanceId}};
  assert.throws(()=>applyAction(s,0,act),/선택할 수 없는/);
  s.players[0].undeadDiedOwnTurn=s.turn;
  s=applyAction(s,0,act);
  assert.equal(s.players[1].board.length,0);
  assert.ok(s.players[0].board.some(m=>m.instanceId===enemy.instanceId));
});

test('Tracking places the unselected original cards at the bottom in presentation order',()=>{
  let s=setup('hunter');
  s.players[0].deck=['wolf','ogre','recruit','core_hound'].map((cardId,i)=>({cardId,instanceId:'tracking-'+i}));
  s=play(s,'tracking_trail');
  assert.equal(s.pendingChoice?.cards.length,3);
  assert.equal(getPlayerView(s,0).self.bottomChoiceOthers,true);
  s=applyAction(s,0,{type:'chooseDeckCard',instanceId:'tracking-1'});
  assert.deepEqual(s.players[0].deck.map(c=>c.instanceId),['tracking-3','tracking-0','tracking-2']);
});
