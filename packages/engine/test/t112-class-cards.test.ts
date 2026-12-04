import test from 'node:test';
import assert from 'node:assert/strict';
import cards from '../../../data/cards/v0.34.0.json' with {type:'json'};
import previousCards from '../../../data/cards/v0.33.0.json' with {type:'json'};
import {applyAction, createCatalog, createGame, getPlayerView, PLAYABLE_HERO_CLASSES, practiceDeck, publicCardCost, validateDeck} from '../src/index.ts';
import {PIRATE_CARDS, PIRATE_TOKENS, T112_PIRATE_CATALOG} from '../src/pirate-cards.ts';
import type {Action, CardInstance, GameState, Minion, PlayerId, Target} from '../src/index.ts';
import {cardSet} from '../../../apps/client/src/card-sets.ts';
import {CLASS_RESTORATION_CARD_HASH,savedBattleCatalog} from '../../../apps/client/src/saved-battle-catalog.ts';

const catalog=createCatalog([...cards,...T112_PIRATE_CATALOG]);
const pirate=(id:string)=>'pirate_trial_'+id;
const hero=(player:PlayerId):Target=>({kind:'hero',player});
const aim=(instanceId:string):Target=>({kind:'minion',instanceId});
const copy=(cardId:string,instanceId=cardId):CardInstance=>({cardId,instanceId});
const minion=(cardId:string,id:string,attack:number,health:number,extra:Partial<Minion>={}):Minion=>({...copy(cardId,id),attack,health,maxHealth:health,attacksRemaining:1,...extra});
function game():GameState{
  const decks=[practiceDeck(catalog,'paladin'),practiceDeck(catalog,'mage')] as const;
  const g=createGame(catalog,[...decks],{seed:7,firstPlayer:0});
  g.phase='playing';g.turn=7;
  for(const p of g.players){p.hand=[];p.deck=[];p.board=[];p.mana=10;p.maxMana=10;p.mulliganDone=true;p.heroAttacksRemaining=1;}
  return g;
}
function play(g:GameState,id:string,fields:Partial<Extract<Action,{type:'playCard'}>>={}):GameState{
  g.players[g.activePlayer].hand.push(copy(id,'played-'+id));
  return applyAction(g,g.activePlayer,{type:'playCard',instanceId:'played-'+id,...fields});
}
const choose=(g:GameState,id:string)=>applyAction(g,g.activePlayer,{type:'chooseDeckCard',instanceId:id});
const price=(g:GameState,id:string,instance?:CardInstance)=>publicCardCost(getPlayerView(g,g.activePlayer),g.activePlayer,catalog[id],catalog,instance?.costDiscount,instance?.zeroCostCopy);

test('T112 preserves the 225 base slots and original deck IDs; older saves use the former effects',()=>{
  const old=createCatalog([...previousCards,...PIRATE_CARDS,...PIRATE_TOKENS]);
  for(const hero of PLAYABLE_HERO_CLASSES){
    const ids=(source:typeof catalog)=>Object.values(source).filter(c=>c.kind!=='coin'&&c.class===hero&&['basic','original'].includes(cardSet(c))).map(c=>c.id).sort();
    assert.equal(ids(catalog).length,25);
    assert.deepEqual(ids(catalog),ids(old));
    validateDeck(practiceDeck(old,hero),catalog);
  }
  const saved=savedBattleCatalog(catalog,CLASS_RESTORATION_CARD_HASH);
  for(const [id,card] of Object.entries(old))assert.deepEqual(saved[id],card);
  assert.equal(saved.requiem_soul,undefined);
  assert.equal(T112_PIRATE_CATALOG.filter(c=>c.kind==='secret').length,4);
});

test('일기토 summons both, resolves summoning reactions, then simultaneous combat and ordered deathrattles',()=>{
  let g=game();
  g.players[0].deck=[copy('harvest_golem','a')];
  g.players[1].deck=[copy('harvest_golem','b')];
  // Two 2/3 Golems, raised to 3/3 before either deals damage.
  g.players[0].deck[0].handAttack=1;g.players[1].deck[0].handAttack=1;
  const events:string[]=[];
  g.players[0].hand=[copy('restoring_ray')];
  g=applyAction(g,0,{type:'playCard',instanceId:'restoring_ray'},{visualEvent:event=>{if('target' in event&&event.target.kind==='minion')events.push(event.kind+':'+event.target.instanceId);}});
  assert.equal(g.players[0].deck.length,0);assert.equal(g.players[1].deck.length,0);
  assert.deepEqual(events.filter(e=>e.startsWith('death')),['death:a','death:b','deathrattle:a','deathrattle:b']);
  assert.equal(g.players[0].board.length,1);assert.equal(g.players[1].board.length,1);
  assert.notEqual(g.players[0].board[0].instanceId,'a');
  const watch=minion('knife_juggler','watch',3,2);
  assert.equal(catalog[watch.cardId]?.kind,'minion');
  g=game();g.players[0].board=[watch];g.players[0].deck=[copy('recruit','a')];g.players[1].deck=[copy('recruit','b')];
  g=play(g,'restoring_ray');
  const log=g.history.findIndex(e=>e.message.includes(' → '));
  const reaction=g.history.findIndex(e=>e.message.includes('피해'));
  assert.ok(reaction!==-1&&(log===-1||reaction<log));
});

test('일기토 leaves the other deck alone if its board is full, and never attacks with one summon',()=>{
  for(const opponentMode of ['full','spell-only','empty']){
    let g=game();
    g.players[0].deck=[copy('recruit','a')];
    if(opponentMode==='full'){
      g.players[1].board=Array.from({length:7},(_,i)=>minion('recruit','enemy'+i,1,1));
      g.players[1].deck=[copy('recruit','b')];
    }else if(opponentMode==='spell-only')g.players[1].deck=[copy('flame_sphere','spell')];
    const foe=structuredClone(g.players[1]);
    g=play(g,'restoring_ray');
    assert.equal(g.players[0].board[0]?.instanceId,'a');
    assert.equal(g.players[0].board[0].attacksRemaining,0);
    assert.deepEqual(g.players[1].deck,foe.deck);
    assert.equal(g.players[1].board.length,foe.board.length);
    assert.ok(!g.history.some(e=>e.message.includes(' → ')));
  }
});

test('추적 samples up to three card instances, keeps deck count, and stacks the selected discount',()=>{
  for(const count of [0,1,2,3,5]){
    let g=game();
    g.players[0].deck=Array.from({length:count},(_,i)=>copy('recruit','d'+i));
    g=play(g,'tracking_trail');
    assert.equal(g.pendingChoice?.cards.length??0,Math.min(3,count));
    if(!g.pendingChoice)continue;
    const offered=g.pendingChoice.cards.map(item=>item.instanceId);
    assert.equal(new Set(offered).size,offered.length);
    const original=g.players[0].deck.map(item=>item.instanceId);
    const nearest=original.findIndex(id=>offered.includes(id));
    const selected=original.filter(id=>offered.includes(id)).at(-1)!;
    const expected=original.filter(id=>id!==selected);expected.splice(nearest,0,selected);
    g=choose(g,selected);
    assert.deepEqual(g.players[0].deck.map(item=>item.instanceId),expected);
    assert.equal(g.players[0].deck[nearest].costDiscount,1);
    if(count===1){g=play(g,'tracking_trail');g=choose(g,selected);assert.equal(g.players[0].deck[nearest].costDiscount,2);}
  }
});

test('핏자국 단궁 triggers once per equipped weapon and only offers beasts',()=>{
  let g=game();
  g.players[0].deck=[copy('river_lizard'),copy('flame_sphere'),copy('recruit')];
  g.players[1].board=[minion('recruit','a',1,1),minion('recruit','b',1,1)];
  g=play(g,'misdirection');
  g=applyAction(g,0,{type:'heroAttack',target:aim('a')});
  assert.deepEqual(g.pendingChoice?.cards.map(card=>card.cardId),['river_lizard']);
  g=choose(g,'river_lizard');
  assert.equal(g.players[0].deck[0].costDiscount,2);
  g.players[0].heroAttacksMadeThisTurn=0;g.players[0].heroAttacksRemaining=1;
  g=applyAction(g,0,{type:'heroAttack',target:aim('b')});
  assert.equal(g.pendingChoice,undefined);
});

test('대마법사의 기억 needs two different earlier spells, then offers distinct zero-cost copies',()=>{
  for(const ids of [[],['arcane_notes'],['arcane_notes','ice_shard','flame_sphere']]){
    let g=game();g.players[0].resolvedSpellIds=[...ids];
    g=play(g,'pyroblast');
    if(ids.length<2){assert.equal(g.pendingChoice,undefined);assert.equal(g.players[0].hand.length,0);continue;}
    assert.deepEqual(g.pendingChoice?.cards.map(c=>c.cardId),ids);
    g=choose(g,g.pendingChoice!.cards[0].instanceId);
    assert.equal(g.pendingChoice?.cards.length,2);
    assert.ok(!g.pendingChoice?.cards.some(c=>c.cardId===ids[0]));
    g=choose(g,g.pendingChoice!.cards[0].instanceId);
    assert.deepEqual(g.players[0].hand.map(c=>c.cardId),ids.slice(0,2));
    assert.deepEqual(g.players[0].hand.map(c=>price(g,c.cardId,c)),[0,0]);
    assert.equal(g.players[0].highestSpellBaseCost,10);
    assert.equal(price(g,'ether_mage'),2);
  }
});

test('룬 세공사 rounds only after the additive modifiers, and uses the next spell only',()=>{
  let g=game();
  g=play(g,'cold_cone');
  for(const [id,expected] of [['ice_shard',1],['flame_sphere',2],['blizzard',3]] as const)assert.equal(price(g,id),expected);
  assert.equal(price(g,'blizzard',{...copy('blizzard'),costDiscount:1}),3);
  assert.equal(price(g,'blizzard',{...copy('blizzard'),costDiscount:2}),2);
  assert.equal(price(g,'blizzard',{...copy('blizzard'),costDiscount:6}),0);
  g=play(g,'recruit');assert.equal(g.players[0].halfNextSpell,true);
  g=play(g,'ice_shard',{target:hero(1)});assert.equal(g.players[0].halfNextSpell,undefined);
  assert.equal(g.players[0].highestSpellBaseCost,catalog.ice_shard.cost);
});

test('망령 결투사 gains attack once before or after it enters and loses it at turn end',()=>{
  let g=game();
  g.players[0].board=[minion('requiem_soul','first',1,1),minion('requiem_soul','second',1,1)];
  g.players[1].board=[minion('recruit','enemy',1,4)];g.players[1].deck=[copy('recruit')];
  g=applyAction(g,0,{type:'attack',attackerId:'first',target:aim('enemy')});
  g=play(g,'shadow_lease');
  assert.equal(g.players[0].board.find(m=>m.cardId==='shadow_lease')?.attack,3);
  g=applyAction(g,0,{type:'attack',attackerId:'second',target:aim('enemy')});
  assert.equal(g.players[0].board.find(m=>m.cardId==='shadow_lease')?.attack,3);
  g=applyAction(g,0,{type:'endTurn'});
  assert.equal(g.players[0].board.find(m=>m.cardId==='shadow_lease')?.attack,2);
});

test('성전의 진혼룡 triggers only when actually overhealed on itself; priest copies leave sources in place',()=>{
  let g=game();g.players[0].heroClass='priest';
  g=play(g,'temple_guardian');
  const dragon=g.players[0].board[0].instanceId;
  g=applyAction(g,0,{type:'heroPower',target:hero(0)});
  assert.equal(g.players[0].board.length,1);
  g.players[0].heroPowerUsed=false;
  g=applyAction(g,0,{type:'heroPower',target:aim(dragon)});
  assert.equal(g.players[0].board.filter(m=>m.cardId==='requiem_soul').length,1);
  g.players[0].mana=10;g.players[0].deck=[copy('ogre','still-in-deck')];g.players[0].hand=[copy('ogre','still-in-hand')];
  g=play(g,'mental_glimpse');g=play(g,'mindgames');g=choose(g,'still-in-hand');
  assert.deepEqual(g.players[0].board.filter(m=>m.cardId==='ogre').map(m=>[m.attack,m.health]),[[1,1],[3,3]]);
  assert.equal(g.players[0].deck[0].instanceId,'still-in-deck');assert.equal(g.players[0].hand[0].instanceId,'still-in-hand');
});

test('해적 전리품 accumulates while instant Muster, binding selection, and hidden net use the actual board',()=>{
  let g=game();
  g=play(g,pirate('muster'));
  assert.equal(g.players[0].board.length,2);assert.equal(g.pirateReservations?.length??0,0);
  g=play(g,pirate('cargo_hound'));
  g.players[0].mana=10;
  g=play(g,pirate('loot_giant'));
  g.players[1].board=[minion('recruit','a',1,1),minion('recruit','b',1,1),minion('recruit','c',1,1)];
  const ship=g.players[0].board.find(m=>m.cardId===pirate('cargo_hound'))!;
  g=applyAction(g,0,{type:'attack',attackerId:ship.instanceId,target:aim('a')});
  assert.equal(g.players[0].hand.filter(c=>c.cardId==='__coin').length,2);
  g=play(g,pirate('heavy_transport'),{targets:[hero(1),aim('b')]});
  assert.equal(g.players[1].heroFrozenThroughTurn,g.turn+1);
  assert.equal(g.players[1].board.find(m=>m.instanceId==='b')?.frozenThroughTurn,g.turn+1);
  assert.equal(g.players[1].board.find(m=>m.instanceId==='c')?.frozenThroughTurn,undefined);
  g=game();g=play(g,pirate('grappling_hooks'));g=applyAction(g,0,{type:'endTurn'});
  g.players[1].mana=10;g=play(g,'recruit');
  assert.equal(g.players[0].secrets.length,0);assert.ok(g.players[1].board[0].frozenThroughTurn!==undefined);
});

test('warrior cleave hits only the chosen minion and its right neighbor',()=>{
  let g=game();
  g.players[1].board=[minion('ogre','left',6,7),minion('ogre','middle',6,7),minion('ogre','right',6,7)];
  g=play(g,'twin_cleave',{target:aim('middle')});
  assert.deepEqual(g.players[1].board.map(m=>m.health),[7,5,5]);
  assert.equal(catalog.battle_frenzy.cost,1);assert.equal(catalog.final_stand.cost,6);
});

test('paladin joust leaves showcased cards in their decks and the beacon acts after the spell',()=>{
  let g=game();
  g.players[0].deck=[copy('ogre')];
  g.players[1].deck=[copy('recruit')];
  g=play(g,'dawn_mace');
  assert.equal(g.players[0].weapon?.durability,3);
  assert.deepEqual(g.players.map(p=>p.deck.length),[1,1]);
  assert.equal(g.history.filter(e=>e.message.startsWith('창시합 공개')).length,2);
  g=play(g,'eye_for_eye');g=applyAction(g,0,{type:'endTurn'});
  g=play(g,'flame_tide');
  assert.deepEqual(g.players[0].board.map(m=>m.cardId),['__squire','__squire']);
});

test('shaman counts friendly totem deaths and deploys the most expensive held minion without battlecry',()=>{
  let g=game();
  g.players[0].board=[minion('__stone_totem','totem',1,1)];
  g.players[1].board=[minion('recruit','attacker',1,2)];
  g=applyAction(g,0,{type:'attack',attackerId:'totem',target:aim('attacker')});
  assert.equal(price(g,'totem_resilience'),7);
  g.players[0].hand=[copy('recruit'),copy('earth_elemental')];
  g=play(g,'totem_resilience');
  assert.equal(g.players[0].board[0].cardId,'earth_elemental');
  assert.equal(g.players[0].pendingOverload,0);
  assert.equal(catalog.dust_wraith.kind,'minion');
  g=play(g,'dust_wraith');assert.equal(g.players[0].pendingOverload,1);
});

test('druid can accelerate or buff, and Wild Surge uses current hero attack plus two',()=>{
  let g=game();g.players[0].maxMana=9;
  g=play(g,'grove_choice',{choice:0});
  assert.equal(g.players[0].maxMana,10);
  g=play(g,'fanged_bite');
  assert.equal(g.players[0].heroAttack,4);
  g.players[1].board=[minion('ogre','ogre',6,7)];
  g=play(g,'wild_surge',{target:aim('ogre')});
  assert.equal(g.players[1].board[0].health,1);
});

test('warlock sacrifices before deploying an eligible demon and drains only on lethal damage',()=>{
  let g=game();
  g.players[0].health=20;
  g.players[0].board=[minion('ogre','sacrifice',6,7)];
  g.players[0].hand=[copy('earth_elemental'),copy('fel_guard')];
  g=play(g,'decay_mark',{target:aim('sacrifice')});
  assert.deepEqual(g.players[0].board.map(m=>m.cardId),['fel_guard']);
  assert.deepEqual(g.players[0].hand.map(m=>m.cardId),['earth_elemental']);
  g.players[1].board=[minion('recruit','small',1,3),minion('ogre','large',6,7)];
  g=play(g,'life_siphon',{target:aim('large')});
  assert.equal(g.players[0].health,20);
  g=play(g,'life_siphon',{target:aim('small')});
  assert.equal(g.players[0].health,22);
});

test('mage accumulation follows minion contact; Twin Flames and Star Surge use live damage events',()=>{
  let g=game();
  g.players[0].deck=[copy('blizzard'),copy('ice_shard')];
  g=play(g,'ice_barrier');
  g.players[1].board=[minion('recruit','enemy',1,1)];
  g=applyAction(g,0,{type:'endTurn'});
  g=applyAction(g,1,{type:'attack',attackerId:'enemy',target:hero(0)});
  assert.equal(g.players[0].hand.find(item=>item.cardId==='blizzard')?.costDiscount,2);
  assert.equal(g.players[0].secrets.length,0);
  g=applyAction(g,1,{type:'endTurn'});
  g=applyAction(g,0,{type:'playCard',instanceId:'blizzard',target:hero(1)});
  assert.deepEqual(g.players[0].board.map(m=>[m.cardId,m.attack,m.health]),[['twin_flame_elemental',4,4],['twin_flame_elemental',4,4]]);
  g.players[1].board=[];g.players[0].deck=[copy('ice_shard')];g.players[0].mana=10;
  const before=g.players[1].health;
  g=play(g,'mirage_patrol');
  assert.equal(g.players[1].health,before-catalog.ice_shard.cost);
  assert.equal(g.players[0].deck[0].cardId,'ice_shard');
});

test('pirate delay markers, Fleet Commander, transport secrets and self-heal follow the real timing',()=>{
  let g=game();
  g=play(g,pirate('ironclad_captain'));
  assert.equal(g.pirateReservations?.[0].turn,g.turn+4);
  assert.equal(g.players[0].board.length,0);
  g.players[0].mana=10;
  g=play(g,pirate('fleet_commander'));
  g=play(g,pirate('advance_boarder'));
  assert.equal(g.players[0].board.find(m=>m.cardId===pirate('advance_boarder'))?.attacksRemaining,1);
  g=game();g=play(g,pirate('emergency_transport'));g=applyAction(g,0,{type:'endTurn'});
  g.players[1].mana=10;g=play(g,'recruit');
  assert.equal(g.players[0].secrets.length,0);
  g=game();g.players[1].board=[minion('recruit','enemy',3,5)];
  g=play(g,pirate('ironclad_assault'));
  const ship=g.players[0].board[0];
  g=applyAction(g,0,{type:'attack',attackerId:ship.instanceId,target:aim('enemy')});
  assert.equal(g.players[0].board[0].health,7);
});

test('D363 reads deck counts after ordinary and burned draws, then direct recruitment',()=>{
  let g=game();
  g.players[0].deck=[copy('recruit','d1'),copy('recruit','d2'),copy('harvest_golem','d3')];
  g.players[0].hand=Array.from({length:9},(_,i)=>copy('recruit','h'+i));
  const remaining=()=>getPlayerView(g,0).self.deckRemaining;
  assert.deepEqual(remaining(),[['harvest_golem',1],['recruit',2]]);
  g=play(g,'arcane_notes');
  assert.equal(g.players[0].hand.length,10);
  assert.deepEqual(remaining(),[['harvest_golem',1]]);
  g.players[0].mana=10;g.players[1].deck=[];
  g=play(g,'restoring_ray');
  assert.equal(g.players[0].board[0].cardId,'harvest_golem');
  assert.deepEqual(remaining(),[]);
  assert.equal(getPlayerView(g,0).self.deckCount,0);
});
