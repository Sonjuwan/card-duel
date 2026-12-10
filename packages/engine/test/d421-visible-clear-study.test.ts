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

test('research protects another attacker by trading into a persistent public effect',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'priest')],{seed:42,firstPlayer:0});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.turn=7;
  game.players[0].mana=0;
  game.players[0].hand=[];
  game.players[1].mana=0;
  game.players[1].hand=[];
  game.players[0].board=[
    {instanceId:'attacker',cardId:'ogre',attack:3,health:6,maxHealth:6,attacksRemaining:1,originalOwner:0},
    {instanceId:'ally',cardId:'knife_juggler',attack:2,health:2,maxHealth:2,attacksRemaining:0,originalOwner:0},
  ];
  game.players[1].health=15;
  game.players[1].board=[
    {instanceId:'engine',cardId:'young_priestess',attack:2,health:1,maxHealth:1,attacksRemaining:0,originalOwner:1},
  ];
  const intervention:BotOptions={...candidate,research:{...candidate.research,protectPersistentTrade:true}};
  const rank=(settings:BotOptions)=>rankBotActions(getPlayerView(game,0),catalog,0,25,settings);
  assert.deepEqual(rank(candidate)[0],{type:'attack',attackerId:'attacker',target:{kind:'hero',player:1}});
  const preferred=rank(intervention);
  assert.deepEqual(preferred[0],{type:'attack',attackerId:'attacker',target:{kind:'minion',instanceId:'engine'}});
  const traded=applyAction(game,0,preferred[0]);
  assert.equal(traded.players[1].board.length,0);
  assert.equal(traded.players[0].board.length,2);

  game.players[1].deck.reverse();
  game.rng=991;
  assert.deepEqual(rank(intervention),preferred);

  game.players[1].board[0].cardId='harsh_sergeant';
  assert.deepEqual(rank(intervention),rank(candidate));
  game.players[1].board[0].cardId='young_priestess';
  game.players[1].board[0].silenced=true;
  assert.deepEqual(rank(intervention),rank(candidate));

  game.players[1].board[0].silenced=false;
  game.players[1].health=3;
  assert.deepEqual(rank(intervention)[0],{type:'attack',attackerId:'attacker',target:{kind:'hero',player:1}});
});
