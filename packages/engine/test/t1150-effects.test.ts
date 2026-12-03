import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CardStore} from '../../../apps/server/card-store.ts';
import {applyAction,candidates,createGame,starterDeck} from '../src/index.ts';
import {hasKeyword} from '../src/effects.ts';
import type {GameState,HeroClass,Minion,PlayerId,Target} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.32.0.json');
const face:Target={kind:'hero',player:1};
const target=(m:Minion):Target=>({kind:'minion',instanceId:m.instanceId});
function start(hero:HeroClass){
  let game=createGame(catalog,[starterDeck(catalog,hero),starterDeck(catalog,'priest')],{seed:1150,firstPlayer:0});
  for(const actor of [0,1] as const)game=applyAction(game,actor,{type:'mulligan',replace:[]});
  game.players[0].mana=game.players[0].maxMana=10;
  return game;
}
function play(game:GameState,cardId:string,chosen?:Target){
  const instanceId='fixture-'+game.nextId++;
  game.players[0].hand.push({cardId,instanceId});
  return applyAction(game,0,{type:'playCard',instanceId,target:chosen});
}
function place(game:GameState,owner:PlayerId,cardId:string,health=10){
  const card=catalog[cardId];
  assert.equal(card.kind,'minion');
  const minion={instanceId:'fixture-'+game.nextId++,cardId,attack:card.attack,health,maxHealth:health,attacksRemaining:1};
  game.players[owner].board.push(minion);
  return minion;
}
const attack=(game:GameState,m:Minion,chosen:Target)=>applyAction(game,0,{type:'attack',attackerId:m.instanceId,target:chosen});

test('the charge officer grants Rush to every other direct play with attack at most three',()=>{
  let game=play(start('warrior'),'charge_officer');
  assert.equal(game.players[0].board[0].attacksRemaining,0);
  game=play(game,'boar_trapper');
  game=play(game,'wolf');
  game.players[0].mana=3;
  game=play(game,'lava_rager');
  const board=game.players[0].board;
  assert.deepEqual(board.map(m=>[m.cardId,hasKeyword(m,'rush'),m.attacksRemaining]),[
    ['charge_officer',false,0],['boar_trapper',true,1],['boar_token',false,0],
    ['wolf',true,1],['lava_rager',false,0]
  ]);
});

test('the snowfield aura applies to other allied Beasts and tokens, respects taunt, and expires with its source',()=>{
  let game=start('hunter');
  const defender=place(game,1,'wolf');
  game.players[1].board[0].attack=0;
  const guard=place(game,1,'recruit');
  game.players[1].board[1].keywords=['taunt'];
  game.players[1].board[1].attack=0;
  game=play(game,'tundra_beast');
  game=play(game,'boar_trapper');
  game=play(game,'wolf');
  const [aura,nonBeast,token,wolf]=game.players[0].board;
  assert.deepEqual([aura,nonBeast,token,wolf].map(m=>[hasKeyword(m,'rush'),m.attacksRemaining]),[[false,0],[false,0],[true,1],[true,1]]);
  assert.ok(!hasKeyword(game.players[1].board[0],'rush'));
  assert.throws(()=>attack(game,token,target(defender)),/도발/);
  game=attack(game,token,target(guard));
  assert.equal(game.players[0].board.find(m=>m.instanceId===token.instanceId)?.attacksRemaining,0);
  assert.ok(!candidates(game,0).some(a=>a.type==='attack'&&a.attackerId===wolf.instanceId&&a.target.kind==='hero'));
  // Remove the aura source through a normal damage action and settle the board.
  game.players[0].mana=10;
  game.players[0].board[0].health=1;
  game=play(game,'wild_arrow',target(aura));
  assert.equal(game.players[0].board.find(m=>m.instanceId===wolf.instanceId)?.attacksRemaining,0);
  assert.ok(!game.players[0].board.find(m=>m.instanceId===wolf.instanceId)?.auraRush);
});

test('direct Charge takes precedence over Rush without restoring a spent attack',()=>{
  let game=play(start('warrior'),'vanguard_elite');
  const minion=game.players[0].board[0];
  assert.throws(()=>attack(game,minion,face),/속공/);
  game=play(game,'battle_cry',target(minion));
  assert.equal(game.players[0].mana,3);
  assert.ok(hasKeyword(game.players[0].board[0],'rush'));
  assert.ok(hasKeyword(game.players[0].board[0],'charge'));
  assert.ok(candidates(game,0).some(a=>a.type==='attack'&&a.attackerId===minion.instanceId&&a.target.kind==='hero'));
  game=attack(game,minion,face);
  assert.equal(game.players[1].health,24);
  assert.equal(game.players[0].board[0].attacksRemaining,0);
});

for(const grant of ['wind_blessing','wind_oracle']){
  test(grant+' grants a second hero attack and expires at the end of the turn',()=>{
    let game=start('shaman');
    const minion=place(game,0,'wolf');
    game=attack(game,minion,face);
    game=play(game,grant,target(minion));
    assert.equal(game.players[0].board[0].attacksRemaining,1);
    assert.ok(candidates(game,0).some(a=>a.type==='attack'&&a.attackerId===minion.instanceId&&a.target.kind==='hero'));
    game=attack(game,minion,face);
    assert.equal(game.players[1].health,30-2*minion.attack);
    assert.equal(game.players[0].board[0].attacksRemaining,0);
    game=applyAction(game,0,{type:'endTurn'});
    assert.ok(!hasKeyword(game.players[0].board[0],'windfury'));
  });
}

test('T1150 spells use the revised numbers and preserve token rules',()=>{
  let game=start('warrior');
  const warriorDeckSize=game.players[0].deck.length;
  game=play(game,'shield_wall');
  assert.equal(game.players[0].armor,5);
  assert.equal(game.players[0].heroAttack,0);
  assert.equal(game.players[0].deck.length,warriorDeckSize-1);

  game=play(start('shaman'),'totem_resilience');
  assert.equal(game.players[0].mana,10);
  assert.equal(game.players[0].board.length,0);

  game=start('hunter');
  place(game,0,'wolf');
  game=play(game,'wild_arrow',face);
  assert.equal(game.players[1].health,25);

  game=play(start('mage'),'mirage_patrol');
  assert.deepEqual(game.players[0].board.map(m=>[m.cardId,m.attack,m.health,hasKeyword(m,'taunt')]),[
    ['mirage_token',0,2,true],['mirage_token',0,2,true]
  ]);

  game=start('warlock');
  game.players[0].hand=[{instanceId:'a',cardId:'wolf'},{instanceId:'b',cardId:'ogre'}];
  game=play(game,'doom_guard');
  assert.equal(game.players[0].hand.length,0);
  assert.equal(game.players[0].health,30);
  game=attack(game,game.players[0].board[0],face);
  assert.equal(game.players[1].health,25);
});
