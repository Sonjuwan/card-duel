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

test('visible clear setup searches a public boost followed by an attack within the normal budget',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'paladin'),starterDeck(catalog,'mage')],{seed:42,firstPlayer:0});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.turn=7;
  game.players[0].mana=4;
  game.players[0].maxMana=4;
  game.players[0].hand=[
    {instanceId:'boost',cardId:'valor_blessing'},
    {instanceId:'body',cardId:'knife_juggler'},
  ];
  game.players[0].board=[
    {instanceId:'own0',cardId:'knife_juggler',attack:3,health:3,maxHealth:3,attacksRemaining:1,originalOwner:0,enteredTurn:3},
    {instanceId:'own1',cardId:'knife_juggler',attack:2,health:3,maxHealth:3,attacksRemaining:1,originalOwner:0,enteredTurn:3},
  ];
  game.players[1].board=[
    {instanceId:'hazard',cardId:'doomsayer',attack:0,health:6,maxHealth:6,attacksRemaining:0,originalOwner:1},
  ];
  const focused:BotOptions={...candidate,research:{...candidate.research,visibleClearSetup:true}};
  const rank=(options:BotOptions)=>rankBotActions(getPlayerView(game,0),catalog,0,25,options);
  assert.deepEqual(rank(candidate)[0],{type:'attack',attackerId:'own0',target:{kind:'hero',player:1}});
  const before=rank(focused);
  assert.deepEqual(JSON.parse(JSON.stringify(before[0])),{type:'playCard',instanceId:'boost',target:{kind:'minion',instanceId:'own0'}});
  game.players[1].hand.reverse();
  game.players[1].deck.reverse();
  game.rng=902;
  assert.deepEqual(rank(focused),before);

  game=applyAction(game,0,before[0]);
  const hit=rank(focused)[0];
  assert.deepEqual(hit,{type:'attack',attackerId:'own0',target:{kind:'minion',instanceId:'hazard'}});
  game=applyAction(game,0,hit);
  assert.deepEqual(game.players[1].board,[]);
  assert.deepEqual(rank(focused),rank(candidate));
});
