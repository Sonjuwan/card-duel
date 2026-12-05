import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {LocalDuel} from '../../../apps/client/src/local-duel.ts';
import {basicDeck} from '../../basic-decks.ts';
import {drawPrairieBoss,prairieOwned,prairieStages,prairieTicket,settlePrairie,setupPrairie} from '../../campaign/prairie.ts';
import type {PrairieProgress} from '../../campaign/prairie.ts';
import {applyAction,createCatalog,createGame,HERO_TOKENS} from '../src/index.ts';
import type {GameState,Minion} from '../src/index.ts';
import {PIRATE_CARDS,PIRATE_TOKENS} from '../src/pirate-cards.ts';

const base={...createCatalog([...new CardStore().read().cards,...PIRATE_CARDS,...PIRATE_TOKENS]),
  ...Object.fromEntries(HERO_TOKENS.map(card=>[card.id,card]))};
const entry=(id:number,xp=0):PrairieProgress=>({stage:id,cleared:id-1,xp,attempt:0,seed:42});
const deckFor=(progress:PrairieProgress)=>basicDeck(Object.fromEntries(prairieOwned(progress).map(id=>[id,base[id]])),'warrior');
const boss=(number:number)=>{
  const stage=prairieStages[number-1],progress=entry(number,stage.xp),ticket=prairieTicket(progress),player=deckFor(progress);
  const match=setupPrairie(base,progress,player,ticket);
  let game=createGame(match.catalog,[player,match.opponent],{seed:ticket.seed,seats:match.seats,firstPlayer:1});
  for(const id of [0,1] as const)game=applyAction(game,id,{type:'mulligan',replace:[]});
  game.players[1].mana=10;
  return game;
};
function placed(game:GameState,side:0|1,id:string,cardId='river_lizard'){
  const card=base[cardId] as Extract<typeof base[string],{kind:'minion'}>;
  const m:Minion={instanceId:id,enteredOrder:game.nextEntryOrder,summonedTurn:0,cardId,attack:card.attack,
    health:card.health,maxHealth:card.health,attacksRemaining:1};
  game.nextEntryOrder=(game.nextEntryOrder??1)+1;
  game.players[side].board.push(m);
  return m;
}

test('all fifteen bosses load real powers and four legal unique local cards; rewards grant exactly once',()=>{
  let progress=entry(1);
  const rewards=new Set<string>();
  for(const stage of prairieStages){
    while(progress.xp<stage.xp){
      const ticket=prairieTicket(progress);
      const deck=deckFor(progress),match=setupPrairie(base,progress,deck,ticket);
      assert.equal(match.opponent.cards.length,30);
      progress={...progress,attempt:ticket.attempt};
      assert.equal(settlePrairie(progress,ticket,1).xp,progress.xp);
      progress=settlePrairie(progress,ticket,0);
    }
    const ticket=prairieTicket(progress);
    assert.equal(ticket.kind,'boss');
    assert.equal(new Set(ticket.exclusiveIds).size,4);
    assert.deepEqual(drawPrairieBoss(stage,ticket.seed),ticket.exclusiveIds);
    assert.equal(boss(stage.id).players[1].customPower?.name,stage.boss.ability.name);
    progress={...progress,attempt:ticket.attempt};
    assert.equal(settlePrairie(progress,ticket,1).cleared,stage.id-1);
    const retry=prairieTicket(progress);
    assert.notEqual(retry.seed,ticket.seed);
    progress=settlePrairie(progress,ticket,0);
    if(stage.id<15)assert.throws(()=>settlePrairie(progress,ticket,0));
    else assert.deepEqual(settlePrairie(progress,ticket,0),progress);
    stage.rewards.forEach(id=>{assert.ok(!rewards.has(id));rewards.add(id);});
  }
  assert.equal(prairieOwned(progress).length,382);
  assert.equal(rewards.size,249);
  assert.throws(()=>prairieTicket(progress));
});

test('a boss ticket and frozen deck restore from a serialized checkpoint',()=>{
  const progress=entry(8,prairieStages[7].xp),ticket=prairieTicket(progress),deck=deckFor(progress);
  const match=setupPrairie(base,progress,deck,ticket),hash='a'.repeat(64);
  const duel=new LocalDuel({catalog:match.catalog,catalogHash:hash,code:ticket.id,seed:ticket.seed,
    deck,heroClass:match.opponent.heroClass,difficulty:3,practiceOpponentDeck:match.opponent,campaignSeats:match.seats});
  duel.act(0,{type:'mulligan',replace:[]});
  const saved=JSON.parse(JSON.stringify(duel.checkpoint()));
  const restored=LocalDuel.restore(saved,match.catalog,hash);
  assert.deepEqual(restored.checkpoint()?.state,saved.state);
  assert.deepEqual(restored.checkpoint()?.input.practiceOpponentDeck,match.opponent);
});

test('boss powers enforce targets, triggers, durations and delayed target identity',()=>{
  for(let n=1;n<=15;n++){
    const s=boss(n);
    const friendly=placed(s,1,'a','river_lizard'),ally=placed(s,1,'b'),enemy=placed(s,0,'c');
    placed(s,0,'d');
    const target=(id:string)=>({kind:'minion',instanceId:id});
    const targets:Record<number,unknown>={1:target('a'),2:target('a'),5:target('a'),6:target('c'),7:target('a'),
      10:target('c'),12:target('a'),13:target('c')};
    if([3,5,11,14,15].includes(n))assert.throws(()=>applyAction(s,1,{type:'heroPower',target:targets[n]}));
    if(n===3)s.players[1].minionDeaths={turn:s.turn,count:1};
    if(n===5||n===14)friendly.health=1;
    if(n===11)s.players[1].spellsPlayedThisTurn=1;
    if(n===15){
      s.players[1].hand.push({instanceId:'ogre',cardId:'ogre'});
      const paid=applyAction(s,1,{type:'playCard',instanceId:'ogre'});
      s.players=paid.players;s.players[1].mana=10;
    }
    let result=applyAction(s,1,{type:'heroPower',target:targets[n]});
    const p=result.players[1],q=result.players[0];
    assert.equal(p.mana,8,n.toString());
    assert.throws(()=>applyAction(result,1,{type:'heroPower',target:targets[n]}));
    switch(n){
      case 1: assert.ok(p.board[0].keywords?.includes('taunt'));break;
      case 2: assert.equal(p.board[0].attack,friendly.attack+2);break;
      case 3: assert.equal(p.board.at(-1)?.cardId,'prairie_s03_boss_sentry');break;
      case 4: assert.deepEqual([p.weapon?.attack,p.weapon?.durability],[1,2]);break;
      case 5: assert.equal(p.board[0].health,friendly.maxHealth);break;
      case 6: assert.equal(q.board[0].attack,enemy.attack-1);break;
      case 7: assert.equal(p.board[0].attack,friendly.attack+1);assert.ok(p.board[0].keywords?.includes('taunt'));break;
      case 8: assert.equal(p.board.at(-1)?.cardId,'prairie_s08_boss_device');break;
      case 9: assert.equal(p.hand.length,s.players[1].hand.length+1);break;
      case 10: assert.deepEqual(q.board.map(m=>m.health),s.players[0].board.map(m=>m.health-1));break;
      case 11: assert.equal(p.board.at(-1)?.cardId,'prairie_s11_boss_accomplice');break;
      case 12: assert.deepEqual(p.board.map(m=>m.attack),[friendly.attack+1,ally.attack+1]);break;
      case 13: assert.equal(q.board[0].health,enemy.health);break;
      case 14: assert.ok(!p.board.some(m=>m.instanceId==='a'));break;
      case 15: assert.equal(p.armor,2);break;
    }
    result=applyAction(result,1,{type:'endTurn'});
    result=applyAction(result,0,{type:'endTurn'});
    if(n===1||n===7)assert.ok(!result.players[1].board[0].keywords?.includes('taunt'));
    if(n===6)assert.equal(result.players[0].board[0].attack,enemy.attack);
    if(n===8)assert.deepEqual([result.players[1].board.at(-1)?.attack,result.players[1].board.at(-1)?.health],[2,3]);
    if(n===13)assert.ok(!result.players[0].board.some(m=>m.instanceId==='c'));
  }
});

test('D387 awards 100 XP per regular win at each regional ceiling and no XP on other outcomes',()=>{
  const targets=[3000,4000,5000,6000,7000];
  for(const stage of prairieStages){
    assert.equal(stage.xp,targets[Math.floor((stage.id-1)/3)]);
    const progress=entry(stage.id,stage.xp-200),ticket=prairieTicket(progress);
    const waiting={...progress,attempt:ticket.attempt};
    assert.equal(settlePrairie(waiting,ticket,0).xp,stage.xp-100);
    assert.equal(settlePrairie(waiting,ticket,1),waiting);
    assert.equal(settlePrairie(waiting,ticket,null),waiting);
    const near={...waiting,xp:stage.xp-30};
    const unlocked=settlePrairie(near,ticket,0);
    assert.equal(unlocked.xp,stage.xp);
    assert.equal(prairieTicket(unlocked).kind,'boss');
  }
});
