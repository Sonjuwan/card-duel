import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {applyAction,createGame,starterDeck,getPlayerView} from '../src/index.ts';
import type {Catalog,GameState,HeroClass,Minion,PlayerId} from '../src/index.ts';
import {BEFORE_JOURNEY_CARD_HASH,savedBattleCatalog} from '../../../apps/client/src/saved-battle-catalog.ts';

const revisions=['v0.37.0.json','v0.38.0.json'];
function start(catalog:Catalog,hero:HeroClass,seed=2417){
  let s=createGame(catalog,[starterDeck(catalog,hero),starterDeck(catalog,'priest')],{seed,firstPlayer:0});
  for(const player of [0,1] as const)s=applyAction(s,player,{type:'mulligan',replace:[]});
  s.players[0].mana=s.players[0].maxMana=10;
  return s;
}
function place(s:GameState,seat:PlayerId,cardId:string,health?:number){
  const c=s.catalog[cardId];
  assert.equal(c.kind,'minion');
  const m:Minion={cardId,instanceId:'board-'+s.nextId++,attack:c.attack,health:health??c.health,maxHealth:health??c.health,attacksRemaining:0};
  s.players[seat].board.push(m);
  return m;
}
for(const rev of revisions)test('D417 approved targeting, crystal loss and shared totem '+rev,()=>{
  const {catalog}=new CardStore().read(rev);
  let s=start(catalog,'warlock');
  const minion=place(s,1,'wolf',8);
  s.players[0].hand.push({cardId:'shadow_lance',instanceId:'lance'});
  assert.equal(s.catalog.shadow_lance.cost,3);
  assert.throws(()=>applyAction(s,0,{type:'playCard',instanceId:'lance',target:{kind:'hero',player:1}}));
  s=applyAction(s,0,{type:'playCard',instanceId:'lance',target:{kind:'minion',instanceId:minion.instanceId}});
  assert.equal(s.players[1].board[0].health,1);
  assert.equal(s.players[0].maxMana,9);
  assert.equal(s.players[0].mana,7);
  const types=['__stone_totem','__healing_totem','__magic_totem','__flame_totem'];
  for(const spaces of [0,1,2]){
    let totems=start(catalog,'shaman',2417);
    for(let i=0;i<7-spaces;i++)place(totems,0,'__stone_totem');
    assert.equal(totems.catalog.totem_resilience.cost,0);
    totems.players[0].hand.push({cardId:'totem_resilience',instanceId:'spell'});
    if(!spaces){
      assert.throws(()=>applyAction(totems,0,{type:'playCard',instanceId:'spell'}),/전장이 가득 차/);
      continue;
    }
    const spell=applyAction(totems,0,{type:'playCard',instanceId:'spell'});
    const newIds=spell.players[0].board.slice(7-spaces).map(m=>m.cardId);
    assert.equal(newIds.length,spaces);
    assert.equal(new Set(newIds).size,spaces);
    assert.ok(newIds.every(id=>types.includes(id)));
  }
  let flame=start(catalog,'shaman');
  for(const id of types.slice(0,3))place(flame,0,id);
  flame=applyAction(flame,0,{type:'heroPower'});
  const newTotem=flame.players[0].board.at(-1)!;
  assert.equal(newTotem.cardId,'__flame_totem');
  assert.deepEqual([newTotem.attack,newTotem.health],[0,2]);
  assert.equal(getPlayerView(flame,0).opponent.health,30);
  const end=applyAction(flame,0,{type:'endTurn'});
  assert.equal(end.players[1].health,29);
  assert.equal(catalog.ember_totem.cost,2);
  const token=end.catalog.__flame_totem;
  assert.equal(token.kind,'minion');
  assert.equal(token.collectible,false);
  assert.notEqual(token.id,catalog.ember_totem.id);
});

test('A continuing v0.35.0 match keeps its old spell effects and its 1/1 flame totem',()=>{
  const {catalog}=new CardStore().read('v0.37.0.json');
  const old=savedBattleCatalog(catalog,BEFORE_JOURNEY_CARD_HASH);
  const match=start(old,'shaman');
  const totem=place(match,0,'__flame_totem');
  assert.deepEqual([totem.attack,totem.health],[1,1]);
  assert.equal(applyAction(match,0,{type:'endTurn'}).players[1].health,30);
  assert.equal(match.catalog.totem_resilience.cost,8);
  const spell=match.catalog.shadow_lance;
  assert.equal(spell.kind,'spell');
  assert.deepEqual(spell.effects,[{kind:'damage',target:'chosen',amount:4}]);
});
