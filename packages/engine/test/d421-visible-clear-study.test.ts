import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyAction,createCatalog,createGame,getPlayerView,rankBotActions,starterDeck} from '../src/index.ts';
import type {BotOptions} from '../src/bot-profile.ts';

const catalog=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.38.0.json',import.meta.url),'utf8')));
const baseline:BotOptions={nodeLimit:36,responseLimit:0,policyVersion:2,endTurnD421:true};
const candidate:BotOptions={...baseline,research:{visibleOpponentStartClear:true}};

test('research scores a visible imminent clear using public card effects and preserves other positions',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'mage')],{seed:42,firstPlayer:1});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.players[1].hand=[{instanceId:'body',cardId:'knife_juggler'}];
  game.players[1].mana=2;
  const clear={instanceId:'clear',cardId:'doomsayer',attack:0,health:7,maxHealth:7,attacksRemaining:0,originalOwner:0} as const;
  game.players[0].board=[clear];
  const view=getPlayerView(game,1);
  const [planned]=rankBotActions(view,catalog,1,25,baseline);
  assert.equal(planned.type,'playCard');
  const swept=applyAction(applyAction(game,1,planned),1,{type:'endTurn'});
  assert.equal(swept.players[1].board.length,0);
  assert.deepEqual(rankBotActions(view,catalog,1,25,candidate)[0],{type:'heroPower',target:{kind:'hero',player:0}});

  const original=catalog.doomsayer;
  assert.equal(original.kind,'minion');
  const alternateCard={...original,id:'unseen_public_clear',name:'다른 전장 정리 효과'};
  const alternateCatalog={...catalog,[alternateCard.id]:alternateCard};
  const renamed=structuredClone(game);
  renamed.players[0].board=[{...clear,cardId:alternateCard.id}];
  assert.deepEqual(rankBotActions(getPlayerView(renamed,1),alternateCatalog,1,25,candidate)[0],
    rankBotActions(view,catalog,1,25,candidate)[0]);

  game.players[0].deck.reverse();
  game.players[0].hand.reverse();
  game.rng=991;
  assert.deepEqual(rankBotActions(getPlayerView(game,1),catalog,1,25,candidate),rankBotActions(view,catalog,1,25,candidate));
  game.players[0].board=[{...clear,silenced:true}];
  const silenced=getPlayerView(game,1);
  assert.deepEqual(rankBotActions(silenced,catalog,1,25,candidate),rankBotActions(silenced,catalog,1,25,baseline));
});

test('paired clear uses two legal attacks from the existing search budget',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'mage')],{seed:42,firstPlayer:0});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.turn=7;
  game.players[0].mana=5;
  game.players[1].mana=0;
  game.players[0].hand=[{instanceId:'knife',cardId:'knife_juggler'}];
  game.players[1].hand=[];
  game.players[0].board=[4,3,1].map((attack,index)=>({
    instanceId:'a'+index,cardId:'knife_juggler',attack,health:3,maxHealth:3,originalOwner:0,attacksRemaining:1,
  }));
  game.players[1].board=[
    {instanceId:'hazard',cardId:'doomsayer',attack:0,health:7,maxHealth:7,originalOwner:1,attacksRemaining:0},
    {instanceId:'b0',cardId:'knife_juggler',attack:2,health:3,maxHealth:3,originalOwner:1,attacksRemaining:0},
  ];
  const pair:BotOptions={...candidate,research:{...candidate.research,pairedClearAttacks:true}};
  const rank=(g:typeof game,options:BotOptions)=>rankBotActions(getPlayerView(g,0),catalog,0,25,options);
  assert.deepEqual(rank(game,candidate)[0],{type:'attack',attackerId:'a0',target:{kind:'hero',player:1}});
  const before=rank(game,pair);
  assert.deepEqual(before[0],{type:'attack',attackerId:'a0',target:{kind:'minion',instanceId:'hazard'}});
  game.players[1].deck.reverse();
  game.rng=991;
  assert.deepEqual(rank(game,pair),before);
  const first=applyAction(game,0,before[0]);
  assert(first.players[1].board.some(unit=>unit.instanceId==='hazard'));
  const second=rank(first,pair)[0];
  assert.deepEqual(second,{type:'attack',attackerId:'a1',target:{kind:'minion',instanceId:'hazard'}});
  assert(!applyAction(first,0,second).players[1].board.some(unit=>unit.instanceId==='hazard'));
  game.players[1].health=4;
  assert.deepEqual(rank(game,pair)[0],{type:'attack',attackerId:'a0',target:{kind:'hero',player:1}});
});

test('a confirmed sequence of three attacks on the opposing hero takes precedence over trades',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'mage'),starterDeck(catalog,'paladin')],{seed:151,firstPlayer:1});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.turn=18;
  const [opponent,own]=game.players;
  opponent.health=3;
  opponent.board=[
    {instanceId:'tutor-a',cardId:'spell_tutor',attack:3,health:2,maxHealth:2,attacksRemaining:0,originalOwner:0},
    {instanceId:'mage',cardId:'archmage_antonidas',attack:5,health:7,maxHealth:7,attacksRemaining:0,originalOwner:0},
    {instanceId:'tutor-b',cardId:'spell_tutor',attack:3,health:1,maxHealth:2,attacksRemaining:0,originalOwner:0},
    {instanceId:'ogre',cardId:'ogre',attack:6,health:1,maxHealth:7,attacksRemaining:0,originalOwner:0},
  ];
  own.health=10;
  own.hand=[{instanceId:'keeper',cardId:'secret_keeper'}];
  own.mana=9;
  own.maxMana=9;
  own.board=[0,1,2].map(index=>({
    instanceId:'squire-'+index,cardId:'__squire',attack:1,health:1,maxHealth:1,attacksRemaining:1,originalOwner:1 as const,
  }));
  const baseline:BotOptions={nodeLimit:36,responseLimit:0,policyVersion:2,endTurnD421:true,
    research:{visibleOpponentStartClear:true}};
  const reach:BotOptions={...baseline,research:{...baseline.research,confirmedFaceReach:true}};
  const rank=(state:typeof game,settings:BotOptions)=>rankBotActions(getPlayerView(state,1),catalog,1,25,settings);
  const trading=rank(game,baseline)[0];
  assert(trading.type==='attack'&&trading.target.kind==='minion');
  const safe=rank(game,reach)[0];
  assert(safe.type==='attack'&&safe.target.kind==='hero');

  const obscured=structuredClone(game);
  obscured.players[0].secrets=[{instanceId:'hidden',cardId:'mirror_entity'}];
  assert.deepEqual(rank(obscured,reach),rank(obscured,baseline));
  const blocked=structuredClone(game);
  blocked.players[0].board[0].keywords=['taunt'];
  assert.deepEqual(rank(blocked,reach),rank(blocked,baseline));

  opponent.deck.reverse();
  opponent.hand.reverse();
  game.rng=35271;
  assert.deepEqual(rank(game,reach)[0],safe);
  for(let action=0;action<3;action++)game=applyAction(game,1,rank(game,reach)[0]);
  assert.equal(game.winner,1);
});
