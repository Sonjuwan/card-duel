import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {dawnMatchCatalog,dawnMatchSetup} from '../../campaign/match.ts';
import {dawnTrainingTickets} from '../../campaign/decks.ts';
import {dawnExclusiveDefinitions} from '../../campaign/exclusive-cards.ts';
import {applyAction,candidates,createGame,getPlayerView,hasKeyword,RuleError,validateDeck} from '../src/index.ts';
import type {GameState,Minion} from '../src/index.ts';
import type {DawnBattle} from '../../campaign/progress.ts';

const {catalog:base}=new CardStore().read();
const ticket=(stage:number):DawnBattle=>({id:'test',mode:'adventure',stage,deckId:'',playerUnlockIndex:0,aiLevel:1,seed:19});
const player=basicDeck(base,'warrior');
function setup(stage:number){
  let game=createGame(dawnMatchCatalog(base,ticket(stage)),[player,player],{seed:123,firstPlayer:0});
  for(const actor of [0,1] as const)game=applyAction(game,actor,{type:'mulligan',replace:[]});
  game.players[0].mana=game.players[0].maxMana=10;
  return game;
}
function unit(instanceId:string,health=7,cardId='wolf'):Minion{return {instanceId,cardId,health,maxHealth:7,attack:2,attacksRemaining:1};}
function hold(game:GameState,cardId:string){game.players[0].hand=[{cardId,instanceId:'trial'}];}
function play(game:GameState,target?:string){return applyAction(game,0,{type:'playCard',instanceId:'trial',...(target?{target:{kind:'minion',instanceId:target}}:{})});}

test('each exclusive card validates and has a legal engine action in a controlled scene',()=>{
  let total=0;
  for(let stage=1;stage<=13;stage++){
    for(const card of dawnExclusiveDefinitions(stage)){
      let game=setup(stage);
      game.players[0].board=[unit('ally',4)];
      game.players[1].board=[unit('enemy',4)];
      game.players[0].deck=[{cardId:'ogre',instanceId:'draw'}];
      hold(game,card.id);
      game.players[0].hand.push({cardId:'ogre',instanceId:'large'});
      const playable=candidates(game,0).filter(a=>a.type==='playCard'&&a.instanceId==='trial');
      assert.ok(playable.length,card.id);
      const action=playable[0];
      if(card.cost>0){
        const unpaid={...game,players:[{...game.players[0],mana:0},game.players[1]] as GameState['players']};
        assert.throws(()=>applyAction(unpaid,0,action),RuleError,card.id);
      }
      if(action.type==='playCard'&&action.target){
        assert.throws(()=>applyAction(game,0,{...action,target:{kind:'minion',instanceId:'absent'}}),RuleError,card.id);
      }
      if(card.kind==='minion'){
        const crowded={...game,players:[{...game.players[0],board:Array.from({length:7},(_,i)=>unit('ally-'+i))},game.players[1]] as GameState['players']};
        assert.throws(()=>applyAction(crowded,0,action),RuleError,card.id);
      }
      game=applyAction(game,0,action);
      if(game.pendingChoice)game=applyAction(game,0,{type:'chooseDeckCard',instanceId:'large'});
      assert.ok(!game.players[0].hand.some(c=>c.instanceId==='trial'),card.id);
      assert.equal(card.collectible,false);
      total++;
    }
  }
  assert.equal(total,234);
});
test('large hand discount is a private selection, applies once and never raises an already free card',()=>{
  let game=setup(1);
  hold(game,'adv_base_s01_c12');
  assert.throws(()=>play(game),/손패에 선택할/);
  game.players[0].hand.push({cardId:'ogre',instanceId:'free',costDiscount:6},{cardId:'ogre',instanceId:'expensive'});
  const chose=play(game);
  assert.equal(chose.players[0].mana,7);
  assert.deepEqual(getPlayerView(chose,0).self.pendingChoice?.map(c=>c.instanceId),['free','expensive']);
  assert.equal(getPlayerView(chose,1).self.pendingChoice,undefined);
  const free=applyAction(chose,0,{type:'chooseDeckCard',instanceId:'free'});
  assert.equal(free.players[0].hand.find(c=>c.instanceId==='free')?.costDiscount,6);
  const discounted=applyAction(chose,0,{type:'chooseDeckCard',instanceId:'expensive'});
  assert.equal(discounted.players[0].hand.find(c=>c.instanceId==='expensive')?.costDiscount,2);
  assert.equal(discounted.players[0].hand.length,2);
});
test('boss recruit fills the last board slot, can attack a hero and loses charge at end of turn',()=>{
  let game=setup(1);
  game.players[0].board=Array.from({length:6},(_,i)=>unit('ally-'+i));
  hold(game,'adv_base_s01_c17');
  game=play(game);
  const recruit=game.players[0].board.at(-1)!;
  assert.equal(game.players[0].board.length,7);
  assert.ok(hasKeyword(recruit,'charge'));
  game=applyAction(game,0,{type:'attack',attackerId:recruit.instanceId,target:{kind:'hero',player:1}});
  assert.equal(game.players[1].health,28);
  game=applyAction(game,0,{type:'endTurn'});
  assert.equal(hasKeyword(game.players[0].board.at(-1)!,'charge'),false);
});
test('13 bosses load canonical health, opponent cards and public power; arena uses symmetric pools',()=>{
  for(const battle of dawnTrainingTickets().filter(item=>item.mode==='boss')){
    const configured=dawnMatchSetup(base,battle,player);
    assert.throws(()=>validateDeck(configured.opponent,configured.catalog));
    let game=createGame(configured.catalog,[player,configured.opponent],{seed:7,firstPlayer:1,seats:configured.seats});
    assert.equal(getPlayerView(game,0).opponent.health,configured.seats[1].startingHealth);
    assert.equal(getPlayerView(game,0).opponent.customPower?.name,configured.seats[1].power?.name);
    assert.ok(game.players[1].deck.some(c=>c.cardId.startsWith('adv_base_'))||game.players[1].hand.some(c=>c.cardId.startsWith('adv_base_')));
    for(const actor of [0,1] as const)game=applyAction(game,actor,{type:'mulligan',replace:[]});
    game.players[1].mana=10;
    if(configured.seats[1].power){
      const attack=candidates(game,1).find(a=>a.type==='heroPower');
      assert.ok(attack,battle.id);
      game=applyAction(game,1,attack);
      assert.equal(game.players[1].mana,8);
      assert.equal(game.players[1].heroPowerUsed,true);
    }
  }
  const arena=dawnTrainingTickets().find(item=>item.mode==='arena')!;
  const configured=dawnMatchSetup(base,arena,player);
  assert.equal(configured.catalog,base);
  assert.deepEqual(configured.seats[0].generationPool,configured.seats[1].generationPool);
  assert.deepEqual(configured.seats[1].exclusiveDeckIds,[]);
});
test('weapon effects resolve on the final strike, damaged bonuses use the original board, and practice cannot award progress',async()=>{
  let game=setup(3);
  game.players[0].weapon={cardId:'adv_base_s03_c14',attack:1,durability:1};
  game.players[0].heroAttacksRemaining=1;
  game=applyAction(game,0,{type:'heroAttack',target:{kind:'hero',player:1}});
  assert.equal(game.players[0].weapon,null);
  assert.equal(game.players[0].board[0].cardId,'adv_base_s03_t1');
  game=setup(6);
  game.players[1].board=[unit('wounded',6),unit('full')];
  hold(game,'adv_base_s06_c08');
  game=play(game);
  assert.deepEqual(game.players[1].board.map(card=>card.health),[1,4]);
  const {newDawnProgress,startDawnBattle,finishDawnBattle}=await import('../../campaign/progress.ts');
  const initial=newDawnProgress(1,3);
  const before=startDawnBattle(initial,'arenaPractice');
  assert.deepEqual(finishDawnBattle(before,before.battle!.id,'win',900),{...initial,nextBattle:2});
  assert.throws(()=>startDawnBattle(initial,'adventurePractice',2));
});

test('direct destruction counts only the spell kills and excludes deathrattle chain deaths',()=>{
  let game=setup(13);
  game.players[1].board=[unit('bleeding',3,'abomination'),unit('near',5),unit('safe',7)];
  hold(game,'adv_base_s13_c08');
  game=play(game);
  assert.deepEqual(game.players[1].board.map(c=>[c.instanceId,c.health]),[['safe',1]]);
  assert.equal(game.players[0].board.filter(c=>c.cardId==='adv_base_s13_t1').length,1);
});
test('sacrifice resolves deathrattle before replacing it and draw filters cause no fatigue',()=>{
  let game=setup(10);
  hold(game,'adv_base_s10_c04');
  assert.throws(()=>play(game,'missing'),/존재하지 않는/);
  game.players[0].board=[unit('sacrifice',4,'harvest_golem'),...Array.from({length:6},(_,i)=>unit('friend'+i))];
  game=play(game,'sacrifice');
  assert.equal(game.players[0].board.length,7);
  assert.ok(!game.players[0].board.some(c=>c.cardId==='adv_base_s10_t6'));
  game=setup(2);
  game.players[0].deck=[];
  hold(game,'adv_base_s02_c11');
  game=play(game);
  assert.equal(game.players[0].fatigue,0);
  assert.equal(game.players[0].armor,0);
});

test('campaign minions support baseline copy, control and silence without becoming legal collection cards',()=>{
  const cardId='adv_base_s01_c01';
  let game=setup(1);
  game.players[1].board=[unit('exclusive',2,cardId)];
  hold(game,'faceless_manipulator');
  const copied=play(game,'exclusive');
  assert.equal(copied.players[0].board.length,1);
  const printed=game.catalog[cardId];
  assert.equal(printed.kind,'minion');
  assert.equal(copied.players[0].board[0].attack,game.players[1].board[0].attack);
  hold(game,'mind_claim');
  game=play(game,'exclusive');
  assert.equal(game.players[1].board.length,0);
  assert.equal(game.players[0].board[0].cardId,cardId);
  hold(game,'silencing_rune');
  game=play(game,'exclusive');
  assert.equal(game.players[0].board[0].silenced,true);
  assert.throws(()=>validateDeck({...player,cards:[cardId,...player.cards.slice(1)]},game.catalog));
});

test('campaign summons count available space and previous spells without an extra summon',()=>{
  let game=setup(3);
  game.players[0].board=Array.from({length:3},(_,i)=>unit('ally-'+i));
  hold(game,'adv_base_s03_c17');
  game=play(game);
  assert.equal(game.players[0].board.filter(card=>card.cardId==='adv_base_s03_t1').length,4);
  game=setup(8);
  game.players[0].spellsPlayedThisTurn=2;
  game.players[0].printedSpellsThisTurn=[1,2];
  hold(game,'adv_base_s08_c06');
  const summoned=play(game);
  assert.equal(summoned.players[0].board.length,3);
  game.players[0].board=Array.from({length:5},(_,i)=>unit('ally-'+i));
  assert.equal(play(game).players[0].board.filter(card=>card.cardId==='adv_base_s08_t2').length,2);
});

test('campaign area spells resolve their conditional bonus exactly once',()=>{
  let game=setup(5);
  game.players[1].board=[unit('enemy')];
  hold(game,'adv_base_s05_c08');
  assert.equal(play(game).players[1].board[0].health,4);
  game.players[0].board=[{...unit('taunt'),keywords:['taunt']}];
  assert.equal(play(game).players[1].board[0].health,2);
  game=setup(9);
  game.players[0].board=['shield-1','shield-2'].map(id=>({...unit(id),keywords:['divineShield']}));
  game.players[1].board=[{...unit('shielded'),keywords:['divineShield']},unit('unshielded')];
  hold(game,'adv_base_s09_c08');
  const resolved=play(game);
  assert.deepEqual(resolved.players[1].board.map(card=>card.health),[7,3]);
  assert.equal(hasKeyword(resolved.players[1].board[0],'divineShield'),false);
  game=setup(10);
  game.players[0].board=[{...unit('sacrifice'),attack:4}];
  game.players[1].board=[unit('enemy-1'),unit('enemy-2')];
  hold(game,'adv_base_s10_c08');
  const sacrificed=play(game,'sacrifice');
  assert.equal(sacrificed.players[0].board.length,0);
  assert.deepEqual(sacrificed.players[1].board.map(card=>card.health),[1,1]);
});

test('resonance reads the previous turn, dragon affinity reads the hand, and a full board retains deck summons',()=>{
  let game=setup(11);
  game.players[1].board=[unit('enemy')];
  hold(game,'adv_base_s11_c01');
  game=play(game);
  hold(game,'adv_base_s11_c08');
  assert.equal(play(game).players[1].board[0].health,4);
  game=applyAction(game,0,{type:'endTurn'});
  game=applyAction(game,1,{type:'endTurn'});
  assert.equal(play(game).players[1].board[0].health,2);
  game=setup(12);
  game.players[1].board=[unit('enemy')];
  hold(game,'adv_base_s12_c08');
  assert.equal(play(game).players[1].board[0].health,4);
  game.players[0].hand.push({instanceId:'dragon-hand',cardId:'recruit'});
  assert.equal(play(game).players[1].board[0].health,2);
  hold(game,'adv_base_s12_c17');
  game.players[0].board=Array.from({length:7},(_,i)=>unit('ally-'+i));
  game.players[0].deck=[{instanceId:'dragon-deck',cardId:'adv_base_s12_c10'}];
  assert.deepEqual(play(game).players[0].deck,game.players[0].deck);
});
