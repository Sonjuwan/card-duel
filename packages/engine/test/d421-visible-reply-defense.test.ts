import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyAction,createCatalog,createGame,getPlayerView,rankBotActions,starterDeck} from '../src/index.ts';
import type {BotOptions} from '../src/bot-profile.ts';

const catalog=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.38.0.json',import.meta.url),'utf8')));
const baseline:BotOptions={nodeLimit:36,responseLimit:0,policyVersion:2,endTurnD421:true};
const candidate:BotOptions={...baseline,research:{visibleAttackReply:true}};

test('a visible two-attack reply can favor armor over a weapon',()=>{
  let game=createGame(catalog,[starterDeck(catalog,'rogue'),starterDeck(catalog,'warrior')],{seed:42,firstPlayer:1});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.turn=18;
  game.players[1].hand=[{instanceId:'waraxe',cardId:'great_waraxe'}];
  game.players[1].mana=5;
  game.players[1].health=9;
  game.players[0].weapon={attack:3,durability:1};
  game.players[0].board=[{
    instanceId:'attacker',cardId:'wr1_ridge_ox',attack:6,health:6,maxHealth:6,attacksRemaining:0,originalOwner:0,
  }];

  const view=getPlayerView(game,1);
  const first=rankBotActions(view,catalog,1,25,baseline)[0];
  const defend=rankBotActions(view,catalog,1,25,candidate)[0];
  assert(first.type==='playCard'&&first.instanceId==='waraxe');
  assert.equal(defend.type,'heroPower');
  const resolveReply=(action:typeof first|typeof defend)=>{
    let s=applyAction(game,1,action);
    s=applyAction(s,1,{type:'endTurn'});
    s=applyAction(s,0,{type:'attack',attackerId:'attacker',target:{kind:'hero',player:1}});
    return applyAction(s,0,{type:'heroAttack',target:{kind:'hero',player:1}});
  };
  assert.equal(resolveReply(first).winner,0);
  assert.equal(resolveReply(defend).phase,'playing');

  game.players[0].deck.reverse();
  game.rng=123456;
  assert.deepEqual(rankBotActions(getPlayerView(game,1),catalog,1,25,candidate),
    rankBotActions(view,catalog,1,25,candidate));

  const win=structuredClone(game);
  win.players[0].health=1;
  win.players[1].board=[{instanceId:'ready',cardId:'silver_squire',attack:1,health:1,maxHealth:1,attacksRemaining:1,originalOwner:1}];
  const lethal=rankBotActions(getPlayerView(win,1),catalog,1,25,candidate)[0];
  assert.deepEqual(lethal,{type:'attack',attackerId:'ready',target:{kind:'hero',player:0}});
  assert.equal(applyAction(win,1,lethal).winner,1);

  game.players[0].secrets=[{instanceId:'hidden',cardId:'mirror_entity'}];
  const obscured=getPlayerView(game,1);
  assert.deepEqual(rankBotActions(obscured,catalog,1,25,candidate),
    rankBotActions(obscured,catalog,1,25,baseline));
});
