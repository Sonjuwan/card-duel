import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CardStore} from '../apps/server/card-store.ts';
import {elapsed, runner, hero, minion} from './tutorial-paths.mjs';
import {encounters,startTutorialBattle} from '../apps/client/src/tutorial-adventure.ts';
import {readAdventure,recordTutorialVictory,tutorialStarterIds} from '../apps/client/src/tutorial-progress.ts';

const {catalog}=new CardStore().read();

test('D179 provides five battles, two legal 30-card decks per battle and the expected coin',()=>{
  assert.equal(encounters.length,5);
  for(const [index,entry] of encounters.entries()){
    const battle=runner(catalog,index);
    const game=startTutorialBattle(index,catalog);
    for(const [seat,spec] of entry.seats.entries()){
      const player=game.players[seat];
      const drawnOnStart=seat===1&&index!==0&&index!==2?1:0;
      assert.equal(player.health,spec.health);
      assert.equal(player.hand.filter(card=>card.cardId!=='__coin').length+player.deck.length,30);
      assert.deepEqual(player.hand.slice(0,spec.opening.length).map(card=>card.cardId),spec.opening);
      assert.deepEqual(player.deck.slice(0,spec.draws.length-drawnOnStart).map(card=>card.cardId),spec.draws.slice(drawnOnStart));
    }
    assert.equal(battle.state.firstPlayer,1);
    if(index===0)assert.equal(game.players[0].hand.length,0);
    if(index===2)battle.move({type:'mulligan',replace:[]});
    assert.equal(battle.state.players[0].hand.filter(card=>card.cardId==='__coin').length,index<2?0:1);
  }
  assert.equal(catalog.tutorial_training_titan,undefined);
});

test('the first lesson draws only the scout before the planned win and disables mage power',()=>{
  const battle=runner(catalog,0);
  battle.opponent();
  assert.equal(battle.state.players[0].heroClass,'mage');
  assert.deepEqual(battle.state.players[0].hand.map(card=>card.cardId),['reef_scout']);
  battle.play('reef_scout').advance();
  assert.equal(battle.state.players[0].hand.length,0);
  assert.throws(()=>battle.power(hero(1)),/영웅 능력을 사용할 수 없습니다/);
  battle.advance();
  assert.equal(battle.state.players[0].hand.length,0);
  for(const player of battle.state.players)for(const item of player.deck){
    const card=battle.state.catalog[item.cardId];
    assert.equal(card.kind,'spell');
    assert.equal(card.cost,0);
    assert.equal(card.collectible,false);
    assert.deepEqual(card.effects,[{kind:'noEffect'}]);
  }
});

function first(omit){
  const b=runner(catalog,0);
  b.opponent();
  if(omit!=='summon')b.play('reef_scout');
  b.advance();
  if(omit==='summon')b.play('reef_scout');
  if(!omit)b.attack('reef_scout',hero(1));
  b.advance();
  b.attack('reef_scout',hero(1));
  if(omit)b.advance();
  return b.state;
}
test('1. Early summon and two attacks win; delaying either loses to the wolf',()=>{
  assert.equal(first().winner,0);
  for(const omit of ['summon','attack']){
    const lost=first(omit);
    assert.equal(lost.winner,1,omit);
    assert.equal(lost.reason,'health');
    assert.equal(lost.players[0].health,0);
  }
});

function favorable(omit){
  const b=runner(catalog,1);
  const opening=b.state.players[0].hand.map(card=>card.cardId);
  assert.deepEqual(opening,['reef_scout','mana_burst','river_lizard','sheep_hex']);
  assert.equal(b.state.players[0].health,2);
  b.opponent().play('reef_scout').advance();
  assert.equal(elapsed(b.state),2);
  assert.deepEqual(b.state.players[0].hand.map(card=>card.cardId),opening.slice(1));
  assert.deepEqual(b.state.players[1].board.map(unit=>[
    unit.cardId,unit.attack,unit.health,unit.keywords.includes('stealth'),
  ]),[['night_cat',2,1,true],['night_cat',2,1,true]]);
  if(omit==='area'||omit==='minion'){
    if(omit==='minion')b.play('river_lizard');
    b.attack('reef_scout',hero(1)).advance();
    assert.match(b.state.history.at(-3).message,/공격 \(2\)$/);
    return b.state;
  }

  b.play('mana_burst');
  assert.equal(b.state.players[1].board.length,0);
  b.attack('reef_scout',hero(1)).advance();
  for(const turn of [3,4]){
    assert.equal(elapsed(b.state),turn);
    assert.equal(b.state.players[1].board.length,0);
    b.attack('reef_scout',hero(1)).power(hero(1)).advance();
  }
  if(omit!=='poly')b.play('sheep_hex',b.enemy('arena_berserker'));
  b.attack('reef_scout',hero(1)).advance();
  if(b.state.phase==='finished')return b.state;
  assert.equal(b.state.players[0].health,1);
  assert.equal(b.state.players[1].board.find(unit=>unit.cardId==='arena_master').health,6);
  const sheep=b.state.players[1].board.find(unit=>unit.cardId!=='arena_master');
  assert.equal(sheep.attack,1);
  assert.equal(sheep.health,1);
  if(omit!=='sheep')b.power(minion(sheep.instanceId));
  if(omit!=='fireball'){
    b.play('flame_sphere',b.enemy('arena_master')).attack('reef_scout',hero(1));
  }
  b.advance();
  if(omit==='sheep'){
    const sheepName=b.state.catalog[sheep.cardId].name;
    const hits=b.state.history.filter(event=>event.player===1&&event.message.startsWith(sheepName+' →')&&event.message.endsWith('공격 (1)'));
    assert.deepEqual(hits.map(event=>event.turn),[11,13]);
  }
  if(b.state.phase==='finished')return b.state;
  b.play('flame_sphere',hero(1)).attack('reef_scout',hero(1));
  return b.state;
}

test('2. Clearing both stealth minions wins; choosing a minion, skipping removal or leaving the sheep loses to attacks',()=>{
  assert.equal(favorable().winner,0);
  for(const omit of ['area','minion','poly','sheep','fireball']){
    const state=favorable(omit);
    assert.equal(state.winner,1,omit);
    assert.equal(state.reason,'health',omit);
    assert.equal(state.players[0].health,0,omit);
  }
});

function coin({change=[],omit}={}){
  const b=runner(catalog,2);
  const hand=b.state.players[0].hand;
  const golem=hand[0];
  b.move({type:'mulligan',replace:change.map(index=>hand[index].instanceId)});
  b.opponent();
  b.advance();
  const own=b.state.players[0];
  const instances=[...own.hand,...own.deck];
  assert.equal(instances.length,31);
  assert.equal(new Set(instances.map(item=>item.instanceId)).size,31);
  assert.equal(own.hand.filter(item=>item.cardId==='__coin').length,1);
  assert.equal(own.hand.filter(item=>item.cardId==='arcane_golem').length,1);
  assert.equal(own.hand.find(item=>item.cardId==='arcane_golem').instanceId,golem.instanceId);
  assert.ok(own.hand.filter(item=>!['__coin','arcane_golem'].includes(item.cardId)).every(item=>catalog[item.cardId].cost>=4));
  if(omit!=='coin'){
    b.play('__coin');
    assert.equal(b.state.players[0].mana,3);
    b.play('arcane_golem');
    if(!omit)b.attack('arcane_golem',b.enemy('wolf'));
  }
  b.advance();
  if(b.state.phase==='playing'){
    assert.equal(b.state.players[0].health,3);
    assert.equal(b.state.players[1].board.length,0);
    b.play('swift_horse');b.attack('swift_horse',hero(1));
  }
  return b.state;
}
test('3. Keeping, swapping, or fully replacing the hand keeps one coin and the same golem instance',()=>{
  for(let mask=0;mask<16;mask++){
    const change=[0,1,2,3].filter(index=>mask&(1<<index));
    assert.equal(coin({change}).winner,0,String(change));
  }
  for(const omit of ['coin','attack']){
    const state=coin({omit});
    assert.equal(state.winner,1);
    assert.equal(state.reason,'health');
  }
});

function four({omit,extra}={}){
  const b=runner(catalog,3);
  b.opponent();
  if(extra)b.play('__coin').power(hero(1));
  b.advance();
  b.play('river_lizard');b.advance();
  if(omit!=='frost'){
    assert.throws(()=>b.attack('river_lizard',b.enemy('knife_juggler')));
    b.play('ice_shard',b.enemy('knife_juggler'));
  }
  b.attack('river_lizard',b.enemy('recruit'));b.advance();
  b.play('river_lizard');
  if(omit!=='frost')b.attack('river_lizard',hero(1));
  if(extra)b.power(hero(1));
  b.advance();
  if(omit==='frost'){
    while(b.state.phase==='playing'&&elapsed(b.state)<=10)b.advance();
    return b.state;
  }
  assert.equal(b.state.players[0].health,20);
  assert.equal(b.state.players[1].board[0].health,10);
  b.attack('river_lizard',omit==='waste'?b.enemy('tutorial_training_titan'):hero(1));
  b.attack('river_lizard',hero(1));
  if(extra)b.power(hero(1));
  assert.equal(b.state.phase,'playing');
  b.advance();
  assert.equal(b.state.players[0].health,10);
  assert.equal(b.state.players[0].hand.some(card=>catalog[card.cardId]?.keywords?.includes('taunt')),false);
  if(omit==='waste')b.advance();
  else{
    b.attack('river_lizard',hero(1));
    if(b.state.phase==='playing')b.attack('river_lizard',hero(1));
  }
  return b.state;
}
test('4. Frostbolt bypasses taunt; the 10/10 needs two attacks and wasting one swing loses',()=>{
  assert.equal(four().winner,0);
  assert.equal(four({extra:true}).winner,0);
  const lost=four({omit:'waste'});
  assert.equal(lost.winner,1);
  assert.equal(lost.reason,'health');
  assert.equal(four({omit:'frost'}).winner,1);
});

function five(omit,variation){
  const b=runner(catalog,4);
  b.opponent();
  b.play('recruit');b.advance();
  const turns=[
    [2,'iron_axe','river_lizard',24,20,1],
    [3,null,'wolf',21,19,0],
    [4,null,null,15,16,0],
    [5,'great_waraxe','snow_brute',11,13,1],
    [6,null,'snow_brute',7,10,0],
    [7,null,null,1,5,0],
    [8,null,null,1,0,0],
  ];
  for(const [turn,axe,enemy,health,enemyHealth,durability] of turns){
    if(b.state.phase==='finished')break;
    if(axe)b.play(axe);
    if(enemy){
      if(turn===omit){
        if(variation==='face')b.heroAttack(hero(1));
      }else b.heroAttack(b.enemy(enemy));
    }
    if(turn===omit&&variation==='armor'&&b.state.players[0].mana<2&&b.state.players[0].hand.some(card=>card.cardId==='__coin'))b.play('__coin');
    if(variation==='armor'&&b.state.players[0].mana>=2)b.power();
    if(turn===4||turn===7)b.tryPlay('battle_cry',b.own('recruit'));
    if(b.own('recruit')&&!b.state.players[1].board.some(unit=>unit.keywords?.includes('taunt')))b.attack('recruit',hero(1));
    if(!omit&&!variation){
      assert.deepEqual([b.state.players[0].health,b.state.players[1].health,b.state.players[0].weapon?.durability??0],[health,enemyHealth,durability],String(turn));
    }
    if(b.state.phase==='playing')b.advance();
    if(omit===turn)assert.equal(b.state.players[0].board.some(unit=>unit.cardId==='recruit'),false);
  }
  while(b.state.phase==='playing'&&elapsed(b.state)<13)b.advance();
  return b.state;
}
test('5. Both axes resolve retaliation and durability; each missed cleanup loses the finisher',()=>{
  assert.equal(five().winner,0);
  for(const turn of [2,3,5,6]){
    for(const variation of [undefined,'face','armor']){
      const state=five(turn,variation);
      assert.equal(state.winner,1,`${turn} ${variation}`);
      assert.equal(state.reason,'health');
    }
  }
});

test('Migrates old completed and skipped flags, restarts an incompatible board, and deduplicates the 133 Prairie cards',()=>{
  const read=legacy=>readAdventure({getItem:key=>key.endsWith('v2')?JSON.stringify(legacy):null});
  const old={version:2,seen:true,started:true,current:5,completed:[0,1,2,3,4],battle:{state:{turn:7}}};
  const fresh=read(old);
  assert.equal(fresh.current,0);
  assert.equal(fresh.battle,undefined);
  assert.deepEqual(fresh.completed,[]);
  assert.equal(read({...old,finished:true}).finished,true);
  assert.equal(read({...old,skipped:true}).skipped,true);
  assert.equal(tutorialStarterIds.length,133);
  assert.ok(tutorialStarterIds.every(id=>catalog[id]||id.startsWith('pirate_trial_')));
  const total=[0,1,2,3,4,4].reduce(recordTutorialVictory,fresh);
  assert.equal(total.finished,true);
  assert.deepEqual(total.starterIds,tutorialStarterIds);
});
