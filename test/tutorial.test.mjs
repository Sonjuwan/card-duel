import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankBotActions,getPlayerView,candidates} from '../packages/engine/src/index.ts';
import {CardStore} from '../apps/server/card-store.ts';
import {elapsed, runner, hero, minion} from './tutorial-paths.mjs';
import {encounters,startTutorialBattle,restoreTutorialInstructor} from '../apps/client/src/tutorial-adventure.ts';
import {readAdventure,recordTutorialVictory,tutorialStarterIds} from '../apps/client/src/tutorial-progress.ts';

const {catalog}=new CardStore().read();

test('The tutorial provides six battles, two legal 30-card decks per battle and the expected coin',()=>{
  assert.equal(encounters.length,6);
  for(const [index,lesson] of encounters.entries()){
    const state=startTutorialBattle(index,catalog);
    assert.equal(lesson.opponent,'훈련 교관');
    assert.equal(state.players[1].heroPowerDisabled,true);
    assert.ok(!candidates(state,1).some(action=>action.type==='heroPower'));
  }
  for(const [index,entry] of encounters.slice(0,5).entries()){
    const battle=runner(catalog,index);
    const game=startTutorialBattle(index,catalog);
    for(const [seat,spec] of entry.seats.entries()){
      const player=game.players[seat];
      const drawnOnStart=index===2?Number(seat===0):Number(seat===1&&index!==0);
      assert.equal(player.health,spec.health);
      assert.equal(player.hand.filter(card=>card.cardId!=='__coin').length+player.deck.length,30);
      assert.deepEqual(player.hand.slice(0,spec.opening.length).map(card=>card.cardId),spec.opening);
      assert.deepEqual(player.deck.slice(0,Math.max(0,spec.draws.length-drawnOnStart)).map(card=>card.cardId),spec.draws.slice(drawnOnStart));
    }
    assert.equal(battle.state.firstPlayer,index===2?0:1);
    if(index===0)assert.equal(game.players[0].hand.length,0);
    assert.equal(battle.state.players[0].hand.filter(card=>card.cardId==='__coin').length,index===2?1:0);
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
    assert.equal(card.cost,10);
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
    if(turn===4&&omit!=='sheep')b.play('river_lizard');
    b.attack('reef_scout',hero(1)).power(hero(1)).advance();
  }
  if(omit!=='poly'){
    b.play('sheep_hex',b.enemy('arena_berserker'));
    if(omit!=='sheep')b.attack('river_lizard',b.enemy('forest_sheep'));
  }
  b.attack('reef_scout',hero(1)).advance();
  if(omit==='sheep'){
    assert.equal(b.state.winner,1);
    assert.equal(b.state.history.some(event=>event.message===catalog.arena_master.name+' 사용'),false);
    assert.ok(b.state.history.some(event=>event.player===1&&event.message.includes('공격 (1)')));
    assert.ok(b.state.history.some(event=>event.player===1&&event.message===catalog.archer.name+' 사용'));
    return b.state;
  }
  if(b.state.phase==='finished')return b.state;
  assert.equal(b.state.players[1].board.find(unit=>unit.cardId==='arena_master').health,6);
  assert.ok(b.state.players[1].health>7);
  if(omit==='face'){
    b.play('flame_sphere',hero(1)).power(hero(1));
    assert.ok(b.state.players[1].health>0);
  }else if(omit!=='fireball'){
    b.play('flame_sphere',b.enemy('arena_master')).attack('reef_scout',hero(1)).attack('river_lizard',hero(1)).power(hero(1));
  }
  b.advance();
  if(b.state.phase==='finished')return b.state;
  assert.equal(b.state.players[1].health,4);
  assert.equal(b.state.players[0].board.length,0);
  assert.equal(b.state.players[1].board[0].cardId,'molten_giant');
  assert.equal(b.state.players[1].board[0].health,8);
  if(omit==='giant'){
    b.play('flame_sphere',b.enemy('molten_giant')).power(b.enemy('molten_giant')).advance();
  }else b.play('flame_sphere',hero(1));
  return b.state;
}

test('2. Clearing both stealth minions wins; choosing a minion, skipping removal or leaving the sheep loses to attacks',()=>{
  assert.equal(favorable().winner,0);
  for(const omit of ['area','minion','poly','sheep','fireball','face','giant']){
    const state=favorable(omit);
    assert.equal(state.winner,1,omit);
    assert.equal(state.reason,'health',omit);
    assert.equal(state.players[0].health,0,omit);
  }
});

test('a saved turn-six instructor at five health survives seven damage and resumes only once',()=>{
  const state=runner(catalog,1).opponent().state;
  const enemy=state.players[1];
  delete enemy.heroPowerDisabled;enemy.health=5;enemy.maxHealth=16;state.turn=12;
  enemy.hand.push({cardId:'ogre',instanceId:'historic-giant'});
  const updated=restoreTutorialInstructor(state,1);
  assert.equal(updated.players[1].hand,enemy.hand);
  assert.equal(updated.players[1].deck,enemy.deck);
  assert.equal(updated.players[1].health,8);
  assert.equal(updated.players[1].heroPowerDisabled,true);
  assert.equal(updated.players[0],state.players[0]);
  assert.equal(restoreTutorialInstructor(updated,1),updated);
  state.turn=14;
  assert.equal(restoreTutorialInstructor(state,1).players[1].health,5);
});

test('3. The coin is needed on turn two and the second charge must finish the opposing hero',()=>{
  for(const miss of [undefined,'early coin','skip coin','skip attack','attack reinforcement','miss lethal']){
    const b=runner(catalog,2);
    assert.equal(b.state.phase,'playing');
    assert.equal(b.state.players[0].health,3);
    assert.deepEqual(b.state.players[0].hand.map(card=>card.cardId),['__coin','master_smith']);
    if(miss==='early coin')b.play('__coin').play('master_smith');
    b.advance();
    assert.ok(b.enemy('tutorial_roadblock'));
    if(miss!=='early coin'&&miss!=='skip coin'){
      b.play('__coin').play('swift_horse');
      if(miss!=='skip attack')b.attack('swift_horse',b.enemy('tutorial_roadblock'));
    }
    b.advance();
    if(b.state.phase==='playing'){
      assert.equal(b.state.players[0].health,3);
      assert.ok(b.enemy('tutorial_reinforcement'));
      b.play('swift_horse');
      if(miss==='attack reinforcement')b.attack('swift_horse',b.enemy('tutorial_reinforcement'));
      else if(miss!=='miss lethal')b.attack('swift_horse',hero(1));
      if(b.state.phase==='playing')b.advance();
    }
    assert.equal(b.state.winner,miss?1:0,miss);
    assert.equal(b.state.reason,'health',miss);
  }
});

test('4. Trade into taunt, remove growth, heal, survive the giant and archer at one, and win on turn six',()=>{
  for(const omit of ['', 'frost', 'power4', 'power5', 'power6', 'giant']){
    const b=runner(catalog,3);
    assert.deepEqual(b.state.players.map(p=>p.health),[10,9]);
    assert.ok(!b.state.players[0].deck.some(c=>c.cardId==='starlight_barrage'));
    b.opponent().advance().play('river_lizard').advance();
    assert.ok(b.state.players[0].hand.some(c=>c.cardId==='field_medic'));
    b.attack('river_lizard',b.enemy('tutorial_gate_guard'));
    if(omit!=='frost')b.play('ice_shard',b.enemy('tutorial_growing_guard'));
    b.advance();
    if(omit!=='frost'){
      if(omit!=='power4')b.power(b.enemy('tutorial_gate_guard'));
      b.play('river_lizard').advance();
      b.attack('river_lizard',b.enemy('tutorial_gate_guard')??(omit==='giant'?b.enemy('tutorial_late_giant'):hero(1)));
      if(omit!=='power5')b.power(hero(1));
      b.play('field_medic',hero(0)).advance();
      if(b.state.phase==='playing'){
        assert.equal(b.state.players[0].health,1);
        for(const id of ['river_lizard','field_medic'])if(b.own(id))b.attack(id,hero(1));
        if(omit!=='power6')b.power(hero(1));
        if(b.state.phase==='playing')b.advance();
      }
    }
    assert.equal(b.state.winner,omit?1:0,omit);
    assert.equal(b.state.reason,'health');
  }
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
  const total=[0,1,2,3,4,5,5].reduce(recordTutorialVictory,fresh);
  assert.equal(total.finished,true);
  assert.deepEqual(total.starterIds,tutorialStarterIds);
});

test('6. All eight exchanges are legal; keeping the 1 replaces exactly 10/10 with 2/3',()=>{
  for(let mask=0;mask<8;mask++){
    const b=runner(catalog,5),initial=b.state.players[0].hand;
    assert.deepEqual(initial.map(card=>catalog[card.cardId].cost),[1,10,10]);
    b.move({type:'mulligan',replace:initial.filter((_,index)=>mask&(1<<index)).map(card=>card.instanceId)});
    assert.deepEqual(b.state.players.map(p=>p.health),[20,20]);
    assert.equal(b.state.players[0].hand.length,3);
    if(mask===6)assert.deepEqual(b.state.players[0].hand.map(card=>catalog[card.cardId].cost),[1,2,3]);
  }
});

test('6. The free match permits an ordinary engine win with no scripted actions',()=>{
  const b=runner(catalog,5);
  b.move({type:'mulligan',replace:b.state.players[0].hand.slice(1).map(card=>card.instanceId)});
  for(let n=0;n<500&&b.state.phase==='playing';n++){
    const side=b.state.activePlayer;
    if(side===1)b.opponent();
    else b.move(rankBotActions(getPlayerView(b.state,0),b.state.catalog,0,6)[0]??{type:'endTurn'});
  }
  assert.equal(b.state.winner,0);
  assert.equal(b.state.reason,'health');
});

test('6. Passing every turn loses to ordinary opponent damage',()=>{
  const b=runner(catalog,5);
  b.move({type:'mulligan',replace:[]});
  for(let n=0;n<30&&b.state.phase==='playing';n++)b.advance();
  assert.equal(b.state.winner,1);
  assert.equal(b.state.reason,'health');
});

test('6. Dalaran Mage buffs both two-health targets using the fixed turn-four Explosion',()=>{
  const b=runner(catalog,5);
  b.move({type:'mulligan',replace:b.state.players[0].hand.slice(1).map(card=>card.instanceId)});
  b.advance().advance().play('tower_mage').advance();
  assert.equal(b.state.players[0].hand.at(-1).cardId,'mana_burst');
  assert.deepEqual(b.state.players[1].board.map(unit=>unit.health),[2,2]);
  b.play('mana_burst');
  assert.equal(b.state.players[1].board.length,0);
});
