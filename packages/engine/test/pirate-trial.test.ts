import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPirateTrial } from '../../../apps/cli/pirate-playtest.ts';
import { CardStore } from '../../../apps/server/card-store.ts';
import { rankBotActions } from '../src/bot.ts';
import { applyAction, getPlayerView, validateDeck } from '../src/engine.ts';
import { boardReservations, publicBoardSlots, pirateTrialId as id } from '../src/pirate-trial.ts';
import type { Action, GameState, Minion, PlayerId, Target } from '../src/types.ts';

function fixture(role: 'aggro'|'control'|'big' = 'aggro') {
  let state = createPirateTrial(role);
  for(const seat of [0,1] as const) state=applyAction(state,seat,{type:'mulligan',replace:[]});
  const act=(action:Action)=>{state=applyAction(state,state.activePlayer,action);};
  const end=()=>act({type:'endTurn'});
  const round=()=>{end();end();};
  const play=(key:string,target?:Target,secondTarget?:Target,discount=0,position?:number)=>{
    const p=state.players[state.activePlayer],instanceId='trial-'+state.nextId++;
    p.mana=10;
    p.hand.push({cardId:id(key),instanceId,costDiscount:discount});
    act({type:'playCard',instanceId,target,secondTarget,position});
  };
  const minion=(seat:PlayerId,health=5,attack=2,key?:string):Minion=>{
    const m={cardId:key?id(key):'pirate_trial_supply_token',instanceId:'target-'+state.nextId++,enteredOrder:state.nextEntryOrder??1,attack,health,maxHealth:health,attacksRemaining:1,summonedTurn:0};
    state.nextEntryOrder=m.enteredOrder+1;
    state.players[seat].board.push(m);
    return m;
  };
  const aimed=(m:Minion):Target=>({kind:'minion',instanceId:m.instanceId});
  return { get state(){return state;},act,end,round,play,minion,aimed };
}

test('trial IDs and decks are isolated from the original catalog',()=>{
  const original=new CardStore().read().catalog;
  for(const role of ['aggro','control','big'] as const){
    const state=createPirateTrial(role);
    const first=state.players[0],second=state.players[1];
    assert.equal(first.deck.length+first.hand.length,30);
    assert.equal(second.deck.length+second.hand.filter(c=>c.cardId!=='__coin').length,30);
    assert.equal(first.heroClass,'pirate');
    assert.ok(!second.customPower);
    assert.equal(Object.keys(state.catalog).filter(k=>k.startsWith('pirate_trial_')).length,28);
    const cards=[...first.deck,...first.hand].map(c=>c.cardId);
    assert.throws(()=>validateDeck({heroClass:'warrior',cards},original));
    assert.ok(cards.some(k=>original[k]?.kind==='minion'));
  }
});

test('opening research can value a paid delayed minion without changing its arrival time', () => {
  const f=fixture();
  f.state.players[0].mana=1;
  f.state.players[0].hand=[{cardId:id('advance_boarder'),instanceId:'boarder'}];
  const view=getPlayerView(f.state,0);
  const openingSearch={nodes:96,depth:4,positionCopy:'plain'} as const;
  assert.equal(rankBotActions(view,f.state.catalog,0,6,{openingSearch})[0].type,'endTurn');
  const [action]=rankBotActions(view,f.state.catalog,0,6,{openingSearch:{...openingSearch,valueScheduledBoard:true}});
  assert.ok(action.type==='playCard');
  assert.equal(action.instanceId,'boarder');
  f.act(action);
  assert.equal(f.state.players[0].board.length,0);
  assert.deepEqual(boardReservations(f.state,0).map(reservation=>reservation.cardId),[id('advance_boarder')]);
  f.round();
  assert.equal(f.state.players[0].board[0].cardId,id('advance_boarder'));
});

test('delayed arrivals occupy their chosen slots through deaths and checkpoint cloning',()=>{
  const f=fixture();
  const left=f.minion(0,1);
  const right=f.minion(0);
  f.play('boarding_crew',undefined,undefined,0,1);
  f.play('armored_boarders',undefined,undefined,0,0);
  const initial=getPlayerView(f.state,0);
  assert.deepEqual(publicBoardSlots(initial.self).map(m=>m.cardId),[id('armored_boarders'),left.cardId,id('boarding_crew'),right.cardId]);
  assert.deepEqual(initial.self.boardReservations?.map(m=>m.turns),[1,1]);
  assert.deepEqual(getPlayerView(f.state,1).opponent.boardReservations,initial.self.boardReservations);
  const enemy=f.minion(1,5,3);
  f.end();
  const marker=initial.self.boardReservations![0];
  assert.throws(()=>f.act({type:'attack',attackerId:enemy.instanceId,target:{kind:'minion',instanceId:marker.id}}));
  f.act({type:'attack',attackerId:enemy.instanceId,target:f.aimed(left)});
  const restored=JSON.parse(JSON.stringify(f.state));
  assert.deepEqual(boardReservations(restored,0).map(m=>m.slot),[0,1]);
  const next=applyAction(restored,1,{type:'endTurn'});
  assert.deepEqual(next.players[0].board.map(m=>m.cardId),[id('armored_boarders'),id('boarding_crew'),right.cardId]);
  assert.equal(next.players[0].board[0].attacksRemaining,1);
});
test('muster claims up to three free slots at play, then cannot be displaced by later summons',()=>{
  for(let free=0;free<=3;free++){
    const f=fixture();
    for(let i=0;i<7-free;i++)f.minion(0);
    f.play('muster');
    assert.equal(boardReservations(f.state,0).length,free);
    assert.throws(()=>f.play('armored_boarders'));
    f.round();
    assert.equal(f.state.players[0].board.length,7);
    assert.equal(f.state.players[0].board.filter(m=>m.cardId===id('muster_sailor')).length,free);
    assert.ok(!f.state.pirateReservations?.length);
  }
});

test('cannon stores an enemy hero target and resolves for five only on the next owner turn',()=>{
  const f=fixture();
  const health=f.state.players[1].health;
  assert.throws(()=>f.play('deck_cannon',{kind:'hero',player:0}));
  assert.throws(()=>f.play('deck_cannon',f.aimed(f.minion(0))));
  f.play('deck_cannon',{kind:'hero',player:1});
  assert.equal(f.state.players[1].health,health);
  assert.equal(f.state.pirateReservations?.[0].targetHero,1);
  f.end();
  const saved:GameState=JSON.parse(JSON.stringify(f.state));
  assert.equal(saved.players[1].health,health);
  const next=applyAction(saved,1,{type:'endTurn'});
  assert.equal(next.players[1].health,health-5);
  assert.equal(next.pirateReservations?.length,0);
  const cannon=next.catalog[id('deck_cannon')];
  assert.ok(cannon.kind==='spell');
  assert.equal(cannon.description,'지연 +1: 적 캐릭터 하나에게 피해를 5 줍니다.');
});

test('cannon targets never reacquire a minion which has left the board; broadside is an end-turn reservation',()=>{
  const f=fixture();
  const m=f.minion(1,8);
  f.play('deck_cannon',f.aimed(m));
  assert.equal(f.state.players[1].board[0].health,8);
  const [leaving]=f.state.players[1].board.splice(0,1);
  f.state.players[1].board.push({...leaving,enteredOrder:999});
  f.round();
  assert.equal(f.state.players[1].board[0].health,8);
  f.play('broadside');
  f.round();
  f.round();
  assert.equal(f.state.players[1].board[0].health,8);
  f.end();
  assert.equal(f.state.players[1].board[0].health,3);
});

test('commander affects only new start-turn reservations',()=>{
  const f=fixture();
  f.play('boarding_crew');
  f.play('fleet_commander');
  f.play('advance_boarder');
  f.play('broadside');
  assert.ok(f.state.players[0].board.some(m=>m.cardId===id('advance_boarder')));
  assert.equal(f.state.pirateReservations?.length,2);
  f.state.players[0].board=f.state.players[0].board.filter(m=>m.cardId!==id('fleet_commander'));
  f.play('armored_boarders');
  f.round();
  assert.ok(f.state.players[0].board.some(m=>m.cardId===id('boarding_crew')));
  assert.ok(f.state.players[0].board.some(m=>m.cardId===id('armored_boarders')));
  assert.equal(f.state.pirateReservations?.length,1);
});

test('grappling hooks freezes one or two minions and repeat freeze is not cumulative',()=>{
  const f=fixture();
  const a=f.minion(1);
  f.play('grappling_hooks',f.aimed(a));
  const b=f.minion(1);
  f.play('grappling_hooks',f.aimed(a));
  assert.equal(f.state.players[1].board[1].frozenThroughTurn,undefined);
  f.play('grappling_hooks',f.aimed(a),f.aimed(b));
  assert.deepEqual(f.state.players[1].board.map(m=>m.frozenThroughTurn),[2,2]);
  f.round();
  assert.deepEqual(f.state.players[1].board.map(m=>m.frozenThroughTurn),[undefined,undefined]);
});

test('ambush cancels a lethal hit; a surviving attacker hits once and grows the shieldman once',()=>{
  for(const health of [6,7]){
    const f=fixture();
    f.play('deck_shield');
    f.play('deck_ambush');
    const a=f.minion(1,health,2);
    f.end();
    f.act({type:'attack',attackerId:a.instanceId,target:{kind:'hero',player:0}});
    assert.equal(f.state.players[0].health,health===6?30:28);
    assert.equal(f.state.players[0].board[0].health,health===6?4:5);
    assert.equal(f.state.players[0].secrets.length,0);
  }
});

test('ranged shots suppress retaliation and fire loot only for direct kills',()=>{
  const f=fixture();
  f.play('twin_pistols');
  const a=f.minion(1,2,7), b=f.minion(1,2,7);
  const hand=f.state.players[0].hand.length;
  f.act({type:'heroAttack',target:f.aimed(a)});
  assert.equal(f.state.players[0].health,30);
  assert.equal(f.state.players[0].hand.length,hand+1);
  assert.equal(f.state.players[0].weapon?.durability,1);
  f.round();
  f.act({type:'heroAttack',target:f.aimed(b)});
  assert.equal(f.state.players[0].weapon,null);
  const c=f.minion(1,2,8);
  f.play('deck_pistol');
  f.play('deck_cannon',f.aimed(c));
  f.round();
  assert.equal(f.state.players[1].health,30);
  f.act({type:'heroAttack',target:f.aimed(f.minion(1,2,8))});
  assert.equal(f.state.players[1].health,28);
});

test('assault loot reduces the next delay after a mutual lethal trade',()=>{
  const f=fixture('big');
  f.play('ironclad_assault',undefined,undefined,3);
  const enemy=f.minion(1,4,7);
  f.round();
  const assault=f.state.players[0].board[0];
  f.act({type:'attack',attackerId:assault.instanceId,target:f.aimed(enemy)});
  assert.equal(f.state.players[0].board.length,0);
  assert.equal(f.state.pirateDelayReduction?.[0],1);
  f.state.players[0].health=12;
  f.play('eat_tangerine');
  assert.equal(f.state.players[0].health,24);
  assert.equal(f.state.pirateDelayReduction?.[0],0);
});

test('tangerine heals at the next friendly turn and captain buffs other sailors on loot only',()=>{
  const f=fixture('control');
  f.state.players[0].health=10;
  const sailor=f.minion(0,6,2,'muster_sailor');
  const other=f.minion(0,6,2);
  f.play('eat_tangerine');
  f.play('ironclad_captain');
  assert.equal(f.state.players[0].health,10);
  f.round();
  assert.equal(f.state.players[0].health,22);
  const captain=f.state.players[0].board.find(m=>m.cardId===id('ironclad_captain'))!;
  assert.deepEqual([captain.attack,captain.health],[6,7]);
  assert.equal(f.state.players[0].board[0].attack,2);
  f.round();
  f.act({type:'attack',attackerId:captain.instanceId,target:f.aimed(f.minion(1,4,1))});
  assert.equal(f.state.players[0].board.find(m=>m.instanceId===sailor.instanceId)?.attack,3);
  assert.equal(f.state.players[0].board.find(m=>m.instanceId===other.instanceId)?.attack,2);
});

test('lesser musket hits the enemy hero on an empty board and samples only enemies otherwise',()=>{
  const targets=new Set<string>();
  for(let seed=1;seed<=80;seed++){
    const f=fixture();
    f.state.rng=seed*83409;
    const ally=f.minion(0,6);
    const enemy=seed===1?undefined:f.minion(1,6);
    f.state.players[0].mana=2;
    f.act({type:'heroPower'});
    assert.equal(f.state.players[0].mana,0);
    assert.equal(f.state.players[0].health,30);
    assert.equal(f.state.players[0].board.find(m=>m.instanceId===ally.instanceId)?.health,6);
    if(!enemy)assert.equal(f.state.players[1].health,28);
    else targets.add(f.state.players[1].health===28?'hero':'minion');
  }
  assert.deepEqual([...targets].sort(),['hero','minion']);
});

test('emergency transport waits for a big minion and stacks with transport using printed cost',()=>{
  const f=fixture('big');
  f.state.players[0].hand=[];
  f.state.players[0].deck=[{instanceId:'big-from-deck',cardId:id('ironclad_assault')}];
  f.play('emergency_transport');
  f.play('heavy_transport');
  f.end();
  f.play('loot_striker');
  assert.equal(f.state.players[0].secrets.length,1);
  f.state.players[0].deck.unshift({instanceId:'filler',cardId:id('loot_striker')});
  f.end();
  f.round();
  let big=f.state.players[0].hand.find(c=>c.instanceId==='big-from-deck');
  assert.equal(big?.costDiscount,3);
  f.end();
  f.play('loot_striker');
  big=f.state.players[0].hand.find(c=>c.instanceId==='big-from-deck');
  assert.equal(big?.costDiscount,6);
  assert.equal(f.state.players[0].secrets.length,0);
});

test('hidden reinforcements uses an enemy kill and leaves the secret armed if the resulting board is full',()=>{
  const f=fixture();
  f.play('hidden_reinforcements');
  const target=f.minion(0,1,1);
  const a=f.minion(1,5,3);
  f.end();
  f.act({type:'attack',attackerId:a.instanceId,target:f.aimed(target)});
  assert.equal(f.state.players[0].board[0].cardId,id('hidden_sailor'));
  assert.equal(f.state.players[0].secrets.length,0);

  const g=fixture();
  g.play('hidden_reinforcements');
  const golem=g.minion(0,1,1);
  golem.cardId='harvest_golem';
  for(let i=0;i<6;i++)g.minion(0);
  const enemy=g.minion(1,5,3);
  g.end();
  g.act({type:'attack',attackerId:enemy.instanceId,target:g.aimed(golem)});
  assert.equal(g.state.players[0].board.length,7);
  assert.ok(g.state.players[0].board.some(m=>m.cardId==='broken_golem'));
  assert.equal(g.state.players[0].secrets.length,1);
});

test('sea supplies resolves after two own starts and burns excess draws',()=>{
  const f=fixture();
  f.play('sea_supplies');
  for(let i=f.state.players[0].hand.length;i<10;i++){
    f.state.players[0].hand.push({instanceId:'fill-'+i,cardId:id('loot_striker')});
  }
  const remaining=f.state.players[0].deck.length;
  f.round();
  assert.equal(f.state.players[0].board.length,0);
  f.round();
  assert.equal(f.state.players[0].deck.length,remaining-6);
  assert.equal(f.state.players[0].hand.length,10);
  assert.equal(f.state.players[0].board[0].cardId,id('supply_token'));
});

test('successive assault loot reductions stack for the next card only',()=>{
  const f=fixture('big');
  const assault=f.minion(0,10,7,'ironclad_assault');
  f.minion(1,3,1);
  f.minion(1,3,1);
  f.end();
  for(let i=0;i<2;i++){
    const enemy=f.state.players[1].board[0];
    f.act({type:'attack',attackerId:enemy.instanceId,target:f.aimed(assault)});
  }
  assert.equal(f.state.pirateDelayReduction?.[0],2);
  f.end();
  f.play('loot_striker');
  assert.equal(f.state.pirateDelayReduction?.[0],0);
  f.play('boarding_crew');
  assert.equal(f.state.pirateReservations?.length,1);
});

test('6-turn examples use the actual engine for each test deck',()=>{
  const aggro=fixture();
  for(let turn=1;turn<=4;turn++) aggro.round();
  aggro.play('armored_boarders');
  aggro.round();
  assert.equal(aggro.state.turn,11);
  assert.equal(aggro.state.players[0].board[0].attacksRemaining,1);

  const control=fixture('control');
  for(let turn=1;turn<=2;turn++) control.round();
  control.play('deck_shield');
  const a=control.minion(1,7,2);
  control.end();
  control.act({type:'attack',attackerId:a.instanceId,target:{kind:'hero',player:0}});
  control.end();
  control.round();
  control.play('broadside');
  control.round();
  assert.equal(control.state.turn,11);
  assert.equal(control.state.players[0].health,28);
  assert.equal(control.state.players[0].board[0].health,5);
  control.round();
  control.end();
  assert.equal(control.state.players[1].board[0].health,2);

  const big=fixture('big');
  big.state.players[0].hand.push({instanceId:'big-held',cardId:id('ironclad_assault')});
  big.round();
  big.play('emergency_transport');
  big.end();
  big.play('loot_striker');
  big.end();
  big.round();
  big.state.players[0].deck=['one','two','three'].map(instanceId=>({instanceId,cardId:id('loot_striker')}));
  big.state.players[0].deck.push({instanceId:'big-drawn',cardId:id('ironclad_captain')});
  big.play('heavy_transport');
  big.round();
  big.round();
  assert.equal(big.state.turn,11);
  assert.equal(big.state.players[0].hand.find(c=>c.instanceId==='big-held')?.costDiscount,3);
  assert.equal(big.state.players[0].hand.find(c=>c.instanceId==='big-drawn')?.costDiscount,3);
});

test('a loot minion also gets credit for a direct kill by retaliation',()=>{
  const f=fixture();
  f.play('loot_striker');
  const attacker=f.minion(1,3,3);
  const defender=f.state.players[0].board[0];
  f.end();
  f.act({type:'attack',attackerId:attacker.instanceId,target:f.aimed(defender)});
  assert.equal(f.state.players[1].health,27);
  assert.equal(f.state.players[0].board.length,0);
  assert.equal(f.state.players[1].board.length,0);
});

test('playable pirate and pre-upgrade rogue checkpoints keep their own deck IDs',async()=>{
  const {PIRATE_CARDS,PIRATE_TOKENS}=await import('../src/pirate-cards.ts');
  const {createCatalog,PLAYABLE_HERO_CLASSES,HERO_POWERS}=await import('../src/index.ts');
  const {basicDeck}=await import('../../basic-decks.ts');
  const {LocalDuel}=await import('../../../apps/client/src/local-duel.ts');
  const {cards,catalog:legacy}=new CardStore().read();
  const candidate=createCatalog([...cards,...PIRATE_CARDS,...PIRATE_TOKENS]);
  const hash='a'.repeat(64);
  assert.equal(PLAYABLE_HERO_CLASSES.length,9);
  assert.ok(PLAYABLE_HERO_CLASSES.includes('pirate'));
  assert.ok(!PLAYABLE_HERO_CLASSES.includes('rogue'));
  assert.equal(HERO_POWERS.pirate.effects[0].kind,'damage');
  for(const heroClass of ['rogue','pirate','mage'] as const){
    const catalog=heroClass==='pirate'?candidate:legacy;
    const deck=basicDeck(catalog,heroClass);
    assert.equal(deck.cards.length,30);
    if(heroClass==='pirate')assert.ok(deck.cards.some(id=>PIRATE_CARDS.some(card=>card.id===id)));
    const duel=new LocalDuel({catalog,catalogHash:hash,deck,heroClass:'mage',difficulty:3,seed:1,code:'PIRATE-COMPAT'});
    const saved=duel.checkpoint()!;
    const restored=LocalDuel.restore(JSON.parse(JSON.stringify(saved)),candidate,hash);
    assert.deepEqual(restored.checkpoint()?.input.deck,deck);
    assert.equal(restored.checkpoint()?.summary.heroClass,heroClass);
  }
});

test('emergency transport consumes once and discounts exactly one of multiple printed big minions',()=>{
  const f=fixture('big');
  f.state.players[0].hand=[
    {instanceId:'big-a',cardId:id('ironclad_assault')},
    {instanceId:'big-b',cardId:id('ironclad_captain')},
    {instanceId:'small',cardId:id('loot_striker')},
  ];
  f.play('emergency_transport');
  f.end();
  f.play('boarding_crew');
  assert.equal(f.state.players[0].secrets.length,0);
  assert.deepEqual(f.state.players[0].hand.map(c=>c.costDiscount??0).sort(),[0,0,3]);
  assert.equal(f.state.players[0].hand.find(c=>c.instanceId==='small')?.costDiscount,undefined);
});

test('a local checkpoint restores reserved slots and secret visibility together and accepts legacy reservations',async()=>{
  const {LocalDuel}=await import('../../../apps/client/src/local-duel.ts');
  const {basicDeck}=await import('../../basic-decks.ts');
  const f=fixture();
  f.minion(0);
  f.play('boarding_crew',undefined,undefined,0,0);
  f.play('emergency_transport');
  f.play('deck_cannon',{kind:'hero',player:1});
  const {catalog,...state}=f.state;
  const hash='a'.repeat(64);
  const duel=new LocalDuel({catalog,catalogHash:hash,deck:basicDeck(catalog,'pirate'),heroClass:'warrior',difficulty:3,seed:1,code:'SAVED-RESERVATION'});
  const previous=duel.checkpoint()!;
  const checkpoint={...previous,state,summary:{...previous.summary,phase:state.phase,turn:state.turn,revision:state.revision,opponent:state.players[1].heroClass},
    input:{...previous.input,heroClass:state.players[1].heroClass}};
  const restored=LocalDuel.restore(JSON.parse(JSON.stringify(checkpoint)),catalog,hash);
  assert.deepEqual(restored.view().state?.self.boardReservations,boardReservations(f.state,0));
  assert.equal(restored.view().state?.self.secrets[0].cardId,id('emergency_transport'));
  assert.equal(restored.checkpoint()?.state.pirateReservations?.find(r=>r.card.cardId===id('deck_cannon'))?.targetHero,1);
  assert.equal(restored.view().state?.opponent.health,30);
  restored.act(restored.view().state!.revision,{type:'endTurn'});
  for(let step=0;restored.botReady()&&step<16;step++)restored.botStep();
  assert.equal(restored.view().state?.activePlayer,0);
  assert.equal(restored.view().state?.opponent.health,25);
  const legacy=structuredClone(checkpoint);
  legacy.state.pirateReservations=legacy.state.pirateReservations?.filter(r=>r.targetHero===undefined);
  for(const reservation of legacy.state.pirateReservations??[])delete reservation.slots;
  assert.equal(LocalDuel.restore(legacy,catalog,hash).view().state?.self.boardReservations,undefined);
});

test('transferring a real minion between boards preserves the other slots in order',()=>{
  const f=fixture();
  const moved=f.minion(0),stays=f.minion(0);
  f.play('boarding_crew',undefined,undefined,0,1);
  f.end();
  f.state.players[1].hand.push({instanceId:'steal',cardId:'mind_claim'});
  f.state.players[1].mana=10;
  f.act({type:'playCard',instanceId:'steal',target:f.aimed(moved)});
  assert.equal(f.state.players[1].board.at(-1)?.instanceId,moved.instanceId);
  assert.deepEqual(publicBoardSlots(getPlayerView(f.state,0).self).map(item=>item.cardId),[id('boarding_crew'),stays.cardId]);
});
