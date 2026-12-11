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

test('research fallback preserves a spell until after a certain public clear',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'warrior')],{seed:42,firstPlayer:1});
  for(const seat of [0,1] as const)game=applyAction(game,seat,{type:'mulligan',replace:[]});
  game.players[1].hand=[{instanceId:'spell',cardId:'blade_cyclone'}];
  game.players[1].mana=2;
  game.players[1].heroPowerUsed=true;
  game.players[1].board=[{instanceId:'own',cardId:'frenzy_fighter',attack:3,health:4,maxHealth:4,attacksRemaining:0,originalOwner:1}];
  const clear={instanceId:'clear',cardId:'doomsayer',attack:0,health:7,maxHealth:7,attacksRemaining:0,originalOwner:0} as const;
  game.players[0].board=[clear];
  const view=getPlayerView(game,1);
  for(const mode of [undefined,'minion'] as const){
    assert.equal(rankBotActions(view,catalog,1,25,{...candidate,research:{visibleOpponentStartClear:true,visibleClearFallback:mode}})[0].type,'playCard');
  }
  const guard:BotOptions={...candidate,research:{visibleOpponentStartClear:true,visibleClearFallback:'resource'}};
  assert.deepEqual(rankBotActions(view,catalog,1,25,guard)[0],{type:'endTurn'});
  const passed=applyAction(game,1,{type:'endTurn'});
  assert.equal(passed.players[0].board.length+passed.players[1].board.length,0);
  assert.equal(passed.players[1].hand[0].cardId,'blade_cyclone');

  const card=catalog.doomsayer;
  const alias={...card,id:'alternate_clear_source'};
  game.players[0].board=[{...clear,cardId:alias.id}];
  game.players[0].hand.reverse();
  game.players[0].deck.reverse();
  game.rng=4531;
  assert.deepEqual(rankBotActions(getPlayerView(game,1),{...catalog,[alias.id]:alias},1,25,guard)[0],{type:'endTurn'});
});
