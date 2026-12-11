import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {beginRegionalSearch,collectionRegions,newRegionalProgress,regionalDeck,regionalDistribution,regionalDifficulty,regionalOpponents,regionalSearchDelay,settleRegionalBattle} from '../../campaign/regional-adventure.ts';
import type {RegionalEncounter,RegionalProgress} from '../../campaign/regional-adventure.ts';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.39.0.json');
const deck=basicDeck(catalog,'mage');
const start=(progress:RegionalProgress,regionId:string,roll=0,pick=0)=>{
  const values=[roll,pick];
  return beginRegionalSearch(progress,regionId,deck,catalog,{id:'x'+progress.nextSearchAt,now:progress.nextSearchAt,seed:15,draw:()=>values.shift()!});
};
const win={phase:'finished',winner:0,reason:'health'} as const;
const lose={phase:'finished',winner:1,reason:'health'} as const;

test('D413 all 135 canonical decks are legal and their featured and regional cards actually play',()=>{
  const seen=new Set<string>();
  for(const [index,e] of regionalOpponents.entries()){
    const region=collectionRegions.find(r=>r.id===e.regionId)!;
    assert.ok(region.slots[e.rarity].includes(e.rewardCardId),e.id);
    const reward=catalog[e.rewardCardId];
    assert.ok(reward&&reward.kind!=='coin',e.id);
    assert.equal(reward.rarity,e.rarity,e.id);
    assert.ok(!seen.has(e.rewardCardId),e.id);seen.add(e.rewardCardId);
    const opponent=regionalDeck(e,catalog);
    const regionalSupport=opponent.cards.find(id=>id!==e.featuredCardId&&Object.values(region.slots).flat().includes(id));
    assert.ok(regionalSupport,e.id);
    let state=createGame(catalog,[deck,opponent],{seed:index,firstPlayer:1,seats:[{},{featuredOpeningCard:e.featuredCardId}]});
    const opener=state.players[1].hand.find(card=>card.instanceId===state.players[1].featuredOpeningId)!;
    assert.equal(opener.cardId,e.featuredCardId,e.id);
    assert.throws(()=>applyAction(state,1,{type:'mulligan',replace:[opener.instanceId]}));
    assert.ok(!('featuredOpeningId' in getPlayerView(state,0).opponent));
    state=applyAction(state,0,{type:'mulligan',replace:[]});
    state=applyAction(state,1,rankBotActions(getPlayerView(state,1),catalog,1,regionalDifficulty[e.rarity])[0]);
    state.players[1].mana=10;
    if(e.featuredCardId==='molten_giant')state.players[1].health=8;
    const play=rankBotActions(getPlayerView(state,1),catalog,1,regionalDifficulty[e.rarity])[0];
    assert.equal(play.type,'playCard',e.id);
    assert.equal(play.instanceId,opener.instanceId,e.id);
    const after=applyAction(state,1,play);
    assert.ok(!after.players[1].hand.some(card=>card.instanceId===opener.instanceId),e.id);

    let support=createGame(catalog,[deck,opponent],{seed:index,firstPlayer:1,seats:[{},{featuredOpeningCard:regionalSupport}]});
    support=applyAction(support,0,{type:'mulligan',replace:[]});
    support=applyAction(support,1,{type:'mulligan',replace:[]});
    support.players[1].mana=10;
    support.players[1].health=8;
    const supportMove=rankBotActions(getPlayerView(support,1),catalog,1,regionalDifficulty[e.rarity])[0];
    assert.equal(supportMove.type,'playCard',e.id);
    assert.equal(supportMove.instanceId,support.players[1].featuredOpeningId,e.id);
    assert.ok(!applyAction(support,1,supportMove).players[1].hand.some(c=>c.instanceId===supportMove.instanceId),e.id);

    const rows=regionalDistribution(newRegionalProgress(),e.regionId).rows;
    const roll=rows.slice(0,rows.findIndex(r=>r.rarity===e.rarity)).reduce((sum,r)=>sum+r.chance,0);
    const open=start(newRegionalProgress(),e.regionId,roll,rows.find(r=>r.rarity===e.rarity)!.pool.findIndex(r=>r.id===e.id));
    assert.deepEqual(open.active?.opponentDeck,opponent,e.id);
    const restored=JSON.parse(JSON.stringify(open)) as RegionalProgress;
    const paid=settleRegionalBattle(restored,open.active!.id,win,catalog);
    assert.equal(paid.commonCard,e.rewardCardId,e.id);
    assert.deepEqual(paid.progress.collected,[e.rewardCardId],e.id);
    assert.equal(settleRegionalBattle(paid.progress,open.active!.id,win,catalog).commonCard,undefined);
  }
  assert.equal(seen.size,135);
});

test('D415 exact distribution, spending exhaustion, guarantee retention, and one card on each of 15 wins',()=>{
  const region=collectionRegions[0],regionId=region.id;
  let progress=newRegionalProgress();
  const rows=(p:RegionalProgress)=>regionalDistribution(p,regionId).rows;
  assert.deepEqual(rows(progress).map(row=>row.chance),[5500,2800,1300,400]);
  let epic,legend;
  for(let i=1;i<=15;i++){
    const dist=regionalDistribution(progress,regionId);
    assert.equal(dist.rows.reduce((sum,row)=>sum+row.chance,0),10000);
    dist.rows.filter(row=>row.pool.length===0).forEach(row=>assert.equal(row.chance,0));
    const current=start(progress,regionId);
    const victim=regionalOpponents.find(e=>e.id===current.active!.encounterId) as RegionalEncounter;
    if(i===4||i===8){
      assert.equal(dist.guarantee,i===4?'epic':'legendary');
      const lost=settleRegionalBattle(current,current.active!.id,lose,catalog).progress;
      assert.equal(lost.nextSearchAt,progress.nextSearchAt+regionalSearchDelay);
      assert.deepEqual(rows(lost),rows(progress));
      assert.deepEqual(regionalDistribution(lost,collectionRegions[1].id).rows.map(r=>r.chance),[5500,2800,1300,400]);
      assert.throws(()=>beginRegionalSearch(lost,regionId,deck,catalog,{id:'early',now:lost.nextSearchAt-1,seed:2,draw:()=>0}));
    }
    if(victim.rarity==='epic'||victim.rarity==='legendary')epic??=i;
    if(victim.rarity==='legendary')legend??=i;
    const result=settleRegionalBattle(current,current.active!.id,win,catalog);
    assert.equal(result.commonCard,current.active!.rewardCardId);
    progress=result.progress;
    assert.equal(progress.collected.length,i);
  }
  assert.equal(epic,4);assert.equal(legend,8);
  assert.ok(regionalDistribution(progress,regionId).complete);
  assert.deepEqual(rows(progress).map(row=>row.chance),[0,0,0,0]);
  assert.throws(()=>start(progress,regionId));
});

test('D415 three losses give 130 XP, 24 games with 17 wins give 1550 XP, grants are atomic with the common reward',()=>{
  const region=collectionRegions[0].id;
  const play=(p:RegionalProgress,won:boolean)=>{const t=start(p,region);return settleRegionalBattle(t,t.active!.id,won?win:lose,catalog);};
  let three=newRegionalProgress();
  for(let match=0;match<3;match++)three=play(three,false).progress;
  assert.deepEqual(three.classes.mage,{games:3,xp:130});
  assert.equal(three.classCards.length,1);
  let season=newRegionalProgress();
  let sameBattle=false;
  for(let match=0;match<24;match++){
    const nextRegion=match>=22?collectionRegions[1].id:region;
    const t=start(season,nextRegion);
    const r=settleRegionalBattle(t,t.active!.id,match>=7?win:lose,catalog);
    if(r.commonCard&&r.classCards.length)sameBattle=true;
    season=r.progress;
  }
  assert.deepEqual(season.classes.mage,{games:24,xp:1550});
  assert.equal(season.classCards.length,15);
  assert.equal(season.collected.length,17);
  assert.ok(sameBattle);
  for(const result of [{phase:'finished',winner:1,reason:'concede'},{phase:'finished',winner:null,reason:'turnLimit'}] as const){
    const opened=start(three,region);
    const paid=settleRegionalBattle(opened,opened.active!.id,result,catalog);
    assert.equal(paid.xp,0);assert.equal(paid.commonCard,undefined);
    assert.deepEqual(paid.progress.classes,three.classes);
  }
});

test('D415 odds shown by the balanced rounding are the exact roll boundaries',()=>{
  const regionId=collectionRegions[0].id;
  const partial={...newRegionalProgress(),regionWins:{[regionId]:6},
    collected:[...collectionRegions[0].slots.common,collectionRegions[0].slots.epic[0]]};
  const {rows}=regionalDistribution(partial,regionId);
  assert.deepEqual(rows.map(r=>r.chance),[0,5397,3016,1587]);
  let roll=0;
  for(const row of rows.filter(row=>row.chance>0)){
    for(const value of [roll,roll+row.chance-1]){
      const drawn=start(partial,regionId,value,row.pool.length-1);
      assert.equal(drawn.active?.encounterId,row.pool.at(-1)?.id);
    }
    roll+=row.chance;
  }
  assert.equal(roll,10000);
});


test('D439–D442 change only four regional stats and preserve the previous catalog',()=>{
  const {catalog:before}=new CardStore().read('v0.38.0.json');
  const planned={
    citadel_knight:{attack:2,health:5},
    citadel_champion:{health:6},
    port_guard:{health:5},
    wr1_reed_rope:{attack:0,health:4},
  };
  assert.deepEqual({...catalog},{
    ...before,
    ...Object.fromEntries(Object.entries(planned).map(([id,stats])=>[id,{...before[id],...stats}])),
  });
  const playable=(hero:'mage'|'warlock',cardId:string,fixture:typeof catalog=catalog)=>{
    const draft=basicDeck(fixture,hero);
    let state=createGame(fixture,[draft,deck],{seed:1,firstPlayer:0});
    state=applyAction(state,0,{type:'mulligan',replace:[]});
    state=applyAction(state,1,{type:'mulligan',replace:[]});
    state.players[0].mana=10;
    state.players[0].hand=[{cardId,instanceId:'test-card'}];
    return state;
  };
  const play=(state:ReturnType<typeof createGame>)=>applyAction(state,0,{type:'playCard',instanceId:'test-card',position:0});
  const knight=play(playable('mage','citadel_knight')).players[0].board[0];
  assert.deepEqual([knight.attack,knight.health,knight.attacksRemaining],[2,5,1]);
  const champion=playable('mage','citadel_champion');
  champion.players[0].board=[{instanceId:'ally',cardId:'wolf',attack:3,health:2,maxHealth:2,attacksRemaining:0,originalOwner:0}];
  const buffed=play(champion).players[0].board;
  assert.deepEqual(buffed.map(m=>[m.attack,m.health]),[[5,6],[4,3]]);
  const withPort=play(playable('mage','port_guard'));
  const port=withPort.players[0].board[0];
  assert.deepEqual([port.attack,port.health],[4,5]);
  withPort.players[1].board=[{instanceId:'attacker',cardId:'ogre',attack:5,health:7,maxHealth:7,attacksRemaining:1,originalOwner:1}];
  const attackTurn=applyAction(withPort,0,{type:'endTurn'});
  assert.throws(()=>applyAction(attackTurn,1,{type:'attack',attackerId:'attacker',target:{kind:'hero',player:0}}));
  const afterAttack=applyAction(attackTurn,1,{type:'attack',attackerId:'attacker',target:{kind:'minion',instanceId:port.instanceId}});
  assert.equal(afterAttack.players[0].board.length,0);
  const reed=play(playable('mage','wr1_reed_rope')).players[0].board[0];
  const voidwalker=play(playable('warlock','void_sentinel')).players[0].board[0];
  assert.deepEqual([reed.attack,reed.health,voidwalker.attack,voidwalker.health],[0,4,1,3]);
  const previous=play(playable('mage','citadel_knight',before)).players[0].board[0];
  assert.deepEqual([previous.attack,previous.health],[3,4]);
});
