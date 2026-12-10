import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyAction,createCatalog,createGame,getPlayerView,rankBotActions,starterDeck} from '../src/index.ts';
import type {BotOptions} from '../src/bot-profile.ts';

const catalog=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.38.0.json',import.meta.url),'utf8')));
const baseline:BotOptions={nodeLimit:36,responseLimit:0,policyVersion:2,endTurnD421:true};
const candidate:BotOptions={...baseline,research:{separateExpiringAttack:true}};

test('expiring-attack evaluation keeps a real same-turn buff and its exact lethal line',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'mage')],{seed:42,firstPlayer:1});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.players[1].hand=[];
  game.players[1].mana=1;
  game.players[1].board=[{instanceId:'ready',cardId:'silver_squire',attack:1,health:1,maxHealth:1,attacksRemaining:1,originalOwner:1}];
  const ordinary=getPlayerView(game,1);
  assert.deepEqual(rankBotActions(ordinary,catalog,1,25,candidate),rankBotActions(ordinary,catalog,1,25,baseline));

  game.players[0].health=3;
  game.players[1].hand=[{instanceId:'bonus',cardId:'harsh_sergeant'}];
  const select=()=>rankBotActions(getPlayerView(game,1),catalog,1,25,candidate)[0];
  const buff=select();
  assert.ok(buff.type==='playCard'&&buff.instanceId==='bonus');
  assert.deepEqual(buff.target,{kind:'minion',instanceId:'ready'});
  game=applyAction(game,1,buff);
  const lethal=select();
  assert.deepEqual(lethal,{type:'attack',attackerId:'ready',target:{kind:'hero',player:0}});
  assert.equal(applyAction(game,1,lethal).winner,1);
});
