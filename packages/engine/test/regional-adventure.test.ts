import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {basicDeck} from '../../basic-decks.ts';
import {candidateOwnedDeck,beginRegionalSearch,collectionRegions,newRegionalProgress,regionalDeck,regionalDistribution,regionalDifficulty,regionalOpponents,regionalSearchDelay,regionalClassProgress,regionalActiveQuest,regionalClassUnlockOrder,settleRegionalBattle} from '../../campaign/regional-adventure.ts';
import type {RegionalEncounter,RegionalProgress} from '../../campaign/regional-adventure.ts';
import {applyAction,canAttackMinion,createGame,getPlayerView,rankBotActions} from '../src/index.ts';

const {catalog}=new CardStore().read('v0.41.0.json');
const liveCatalog=new CardStore().read('v0.43.0.json').catalog;
const deck=basicDeck(liveCatalog,'mage');
const start=(progress:RegionalProgress,regionId:string,roll=0,pick=0)=>{
  const values=[roll,pick];
  return beginRegionalSearch(progress,regionId,deck,liveCatalog,{id:'x'+progress.nextSearchAt,now:progress.nextSearchAt,seed:15,draw:()=>values.shift()!});
};
const win={phase:'finished',winner:0,reason:'health'} as const;
const lose={phase:'finished',winner:1,reason:'health'} as const;

test('D464 all 198 playtest decks are legal and the featured reward actually plays',()=>{
  const catalog=liveCatalog;
  const seen=new Set<string>();
  for(const [index,e] of regionalOpponents.entries()){
    const region=collectionRegions.find(r=>r.id===e.regionId)!;
    assert.ok(region.slots[e.rarity].includes(e.rewardCardId),e.id);
    const reward=catalog[e.rewardCardId];
    assert.ok(reward&&reward.kind!=='coin',e.id);
    assert.equal(reward.rarity,e.rarity,e.id);
    assert.ok(!seen.has(e.rewardCardId),e.id);seen.add(e.rewardCardId);
    const opponent=regionalDeck(e,catalog);
    assert.equal(opponent.cards.length,30,e.id);
    let state=createGame(catalog,[deck,opponent],{seed:index,firstPlayer:1,seats:[{},{featuredOpeningCard:e.featuredCardId}]});
    const opener=state.players[1].hand.find(card=>card.instanceId===state.players[1].featuredOpeningId)!;
    assert.equal(opener.cardId,e.featuredCardId,e.id);
    assert.throws(()=>applyAction(state,1,{type:'mulligan',replace:[opener.instanceId]}));
    assert.ok(!('featuredOpeningId' in getPlayerView(state,0).opponent));
    state=applyAction(state,0,{type:'mulligan',replace:[]});
    state=applyAction(state,1,rankBotActions(getPlayerView(state,1),catalog,1,regionalDifficulty[e.rarity])[0]);
    state.players[1].mana=10;
    if(reward.kind==='minion'&&reward.requiresFriendlySacrifice)state.players[1].board=[{instanceId:'required-sacrifice',cardId:'wolf',attack:3,health:2,maxHealth:2,attacksRemaining:0}];
    if(e.featuredCardId==='molten_giant')state.players[1].health=8;
    const play=rankBotActions(getPlayerView(state,1),catalog,1,regionalDifficulty[e.rarity])[0];
    assert.equal(play.type,'playCard',e.id);
    assert.equal(play.instanceId,opener.instanceId,e.id);
    const after=applyAction(state,1,play);
    assert.ok(!after.players[1].hand.some(card=>card.instanceId===opener.instanceId),e.id);

    const rows=regionalDistribution(newRegionalProgress(),e.regionId).rows;
    const roll=rows.slice(0,rows.findIndex(r=>r.rarity===e.rarity)).reduce((sum,r)=>sum+r.chance,0);
    const open=start(newRegionalProgress(),e.regionId,roll,rows.find(r=>r.rarity===e.rarity)!.pool.findIndex(r=>r.id===e.id));
    assert.deepEqual(open.active?.opponentDeck,opponent,e.id);
    const restored=JSON.parse(JSON.stringify(open)) as RegionalProgress;
    const paid=settleRegionalBattle(restored,open.active!.id,win,catalog);
    assert.equal(paid.commonCard,e.rewardCardId,e.id);
    assert.deepEqual(paid.progress.collected,[e.rewardCardId],e.id);
    assert.deepEqual(paid.progress.unreadCards,[e.rewardCardId],e.id);
    assert.equal(settleRegionalBattle(paid.progress,open.active!.id,win,catalog).commonCard,undefined);
  }
  assert.equal(seen.size,198);
  for(const region of collectionRegions){
    assert.equal(Object.values(region.slots).flat().length,regionalOpponents.filter(e=>e.regionId===region.id).length);
  }
});

test('D415 exact distribution, spending exhaustion, guarantee retention, and one card on each win until region completion',()=>{
  const region=collectionRegions[0],regionId=region.id;
  let progress=newRegionalProgress();
  const rows=(p:RegionalProgress)=>regionalDistribution(p,regionId).rows;
  assert.deepEqual(rows(progress).map(row=>row.chance),[5500,2800,1300,400]);
  let epic,legend;
  for(let i=1;i<=Object.values(region.slots).flat().length;i++){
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

test('D472 class quests repeat across days and heroes; 3 wins unlock 1 and 5 unlock 5',()=>{
  const region=collectionRegions[0].id;
  let progress:RegionalProgress={...newRegionalProgress(),activeQuestHero:'mage',activeQuestWins:0};
  function play(outcome:Parameters<typeof settleRegionalBattle>[2],otherClass=false){
    const player=otherClass?basicDeck(catalog,'rogue'):deck;
    const opened=beginRegionalSearch(progress,region,player,liveCatalog,{id:'x'+progress.nextSearchAt,now:progress.nextSearchAt+86400000,seed:3,draw:()=>0});
    const result=settleRegionalBattle(JSON.parse(JSON.stringify(opened)),opened.active!.id,outcome,catalog);
    const repeat=settleRegionalBattle(result.progress,opened.active!.id,outcome,catalog);
    assert.equal(repeat.xp,0);
    assert.equal(repeat.commonCard,undefined);
    assert.deepEqual(repeat.progress,result.progress);
    progress=result.progress;
    return result;
  }
  for(const outcome of [lose,{phase:'finished',winner:1,reason:'concede'},{phase:'finished',winner:null,reason:'turnLimit'}] as const){
    assert.equal(play(outcome).xp,0);
    assert.deepEqual(progress.classes,{});
  }
  for(let i=0;i<3;i++)assert.equal(play(win).xp,40);
  assert.equal(progress.classCards.length,1);
  assert.deepEqual(regionalClassProgress(progress,'mage'),{xp:120,wins:3,questWins:3,carryXp:20});
  assert.equal(play(win,true).xp,40);
  assert.equal(play(win).xp,40);
  const fifth=play(win);
  assert.equal(fifth.xp,340);
  assert.equal(fifth.classCards.length,4);
  assert.equal(progress.classCards.length,5);
  assert.deepEqual(regionalClassProgress(progress,'mage'),{xp:500,wins:5,questWins:0,carryXp:0});
  assert.deepEqual(regionalClassProgress(progress,'rogue'),{xp:40,wins:1,questWins:1,carryXp:40});
  assert.equal(play(win).xp,40);
  assert.deepEqual(regionalActiveQuest(progress),{hero:'warrior',wins:0});
});

test('D472 preserves historical XP and cards, including leftover XP after exhausting the queue',()=>{
  const ordered=regionalClassUnlockOrder(catalog,'mage',[]).map(card=>card.id);
  let progress={...newRegionalProgress(),classes:{mage:{games:17,xp:1780}},classCards:ordered.slice(0,-2)} as RegionalProgress;
  assert.deepEqual(regionalClassProgress(progress,'mage'),{xp:1780,wins:0,questWins:0,carryXp:80});
  progress.classes.mage={...progress.classes.mage!,wins:4};
  let opened=start(progress,collectionRegions[0].id);
  let result=settleRegionalBattle(opened,opened.active!.id,win,catalog);
  assert.deepEqual(result.progress.classCards,ordered);
  assert.equal(result.classCards.length,2);
  assert.deepEqual(result.progress.classes.mage,{games:17,xp:2120,wins:5,carryXp:220});
  opened=start(result.progress,collectionRegions[0].id);
  result=settleRegionalBattle(opened,opened.active!.id,win,catalog);
  assert.deepEqual(result.classCards,[]);
  assert.deepEqual(result.progress.classes.mage,{games:17,xp:2160,wins:6,carryXp:260});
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
  const {catalog}=new CardStore().read('v0.39.0.json');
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

const ready=(hero:'warrior'|'hunter'|'shaman'='warrior')=>{
  let s=createGame(catalog,[basicDeck(catalog,hero),deck],{seed:147,firstPlayer:0});
  for(const side of [0,1] as const)s=applyAction(s,side,{type:'mulligan',replace:[]});
  s.players[0].maxMana=s.players[0].mana=10;
  s.players[0].hand=[];
  s.players[0].board=[];
  s.players[1].board=[];
  return s;
};
const target=(instanceId:string)=>({kind:'minion' as const,instanceId});
const minion=(id:string,cardId='wolf')=>({instanceId:id,cardId,attack:2,health:10,maxHealth:10,attacksRemaining:1});
const playCard=(s:ReturnType<typeof ready>,cardId:string,first?:string,second?:string)=>{
  s.players[0].hand=[{cardId,instanceId:'played'}];
  return applyAction(s,0,{type:'playCard',instanceId:'played',...(first?{target:target(first)}:{}),...(second?{secondTarget:target(second)}:{})});
};

test('D450 and D451 swap nine starter pairs while preserving class totals and unresolved effects',()=>{
  const {catalog}=new CardStore().read('v0.40.0.json');
  const previous=new CardStore().read('v0.39.0.json').catalog;
  const pairs=[
    ['warlock','demon_pact','imp_scout'],['paladin','humbling_light','peacekeeper'],['druid','moon_spark','nature_choice'],
    ['shaman','ancestral_renewal','spirit_pack'],['priest','mind_burst','thought_echo'],['warrior','twin_cleave','test_of_steel'],
    ['rogue','night_strike','twin_strike'],['mage','mirage_patrol','mana_wyrm'],['hunter','double_volley','tripwire'],
  ] as const;
  for(const [hero,promotedToOriginal,promotedToBasic] of pairs){
    const demoted=catalog[promotedToOriginal],promoted=catalog[promotedToBasic];
    assert.ok(demoted.kind!=='coin'&&demoted.rarity!=='basic',promotedToOriginal);
    assert.ok(promoted.kind!=='coin'&&promoted.rarity==='basic',promotedToBasic);
    const counts=(pool:typeof catalog)=>Object.values(pool).filter(c=>c.kind!=='coin'&&c.collectible!==false&&c.class===hero).map(c=>c.kind==='coin'?'basic':c.rarity).sort();
    assert.deepEqual(counts(catalog),counts(previous),hero);
    const starter=basicDeck(catalog,hero);
    assert.equal(starter.cards.length,30);
    assert.ok(starter.cards.every(id=>{const card=catalog[id];return card.kind!=='coin'&&card.rarity==='basic';}));
    if(promotedToOriginal!=='twin_cleave'&&promotedToOriginal!=='double_volley'){
      const original=previous[promotedToOriginal];
      assert.deepEqual(demoted,{...original,rarity:demoted.rarity});
    }
  }
  assert.deepEqual(catalog.mental_glimpse,previous.mental_glimpse);
});

test('D452 and D455 distinct targets, damage, and next-turn overload',()=>{
  for(const n of [1,2,3,4,7]){
    const s=ready();
    s.players[1].board=Array.from({length:n},(_,index)=>minion('enemy'+index));
    const next=playCard(s,'twin_cleave');
    assert.equal(next.players[0].mana,8);
    assert.deepEqual(next.players[1].board.map(m=>m.health).sort(),[...Array(n-Math.min(n,3)).fill(10),...Array(Math.min(n,3)).fill(8)]);
  }
  const s=ready('shaman');
  s.players[1].board=[minion('a'),minion('b'),minion('c')];
  const bolt=playCard(s,'forked_bolt');
  assert.deepEqual(bolt.players[1].board.map(m=>m.health).sort(),[10,8,8]);
  assert.equal(bolt.players[0].mana,9);
  assert.equal(bolt.players[0].pendingOverload,1);
  const next=applyAction(applyAction(bolt,0,{type:'endTurn'}),1,{type:'endTurn'});
  assert.equal(next.players[0].lockedMana,1);
  assert.equal(next.players[0].mana,9);
});

test('D454 volley accepts one or two different minions and AI considers legal pairs',()=>{
  const s=ready('hunter');
  s.players[1].board=[minion('enemy-a'),minion('enemy-b'),minion('enemy-c')];
  s.players[0].board=[minion('ally')];
  assert.deepEqual(playCard(s,'double_volley','enemy-b').players[1].board.map(m=>m.health),[10,7,10]);
  assert.deepEqual(playCard(s,'double_volley','enemy-b','enemy-c').players[1].board.map(m=>m.health),[10,7,7]);
  assert.throws(()=>playCard(s,'double_volley','enemy-b','enemy-b'),/서로 다른/);
  assert.throws(()=>playCard(s,'double_volley','ally'),/대상/);
  const ranked=rankBotActions(getPlayerView(s,0),catalog,0,25);
  assert.ok(ranked.some(a=>a.type==='playCard'&&a.instanceId==='played'&&a.target?.kind==='minion'&&!a.secondTarget));
  const best=ranked.find(a=>a.type==='playCard'&&a.instanceId==='played');
  assert.ok(best?.type==='playCard'&&best.target&&best.secondTarget);
  assert.doesNotThrow(()=>applyAction(s,0,best));
});

test('D456 and D461 preserve dual-seat shields, Murlocs, and legendary triggers',()=>{
  for(let n=0;n<=2;n++){
    const s=ready();
    if(n>=1)s.players[0].board=[{...minion('ally'),keywords:['divineShield']}];
    if(n>=2)s.players[1].board=[{...minion('enemy'),keywords:['divineShield']}];
    const after=playCard(s,'blood_knight');
    const knight=after.players[0].board.at(-1)!;
    assert.deepEqual([knight.attack,knight.health],[3+3*n,3+3*n]);
    for(const owner of after.players)assert.ok(owner.board.every(m=>!m.keywords?.includes('divineShield')));
  }
  {
    const s=ready();
    s.players[0].board=[minion('friendly-murloc','concert_murloc')];
    s.players[1].board=[minion('opposing-murloc','concert_murloc'),minion('wolf')];
    const after=playCard(s,'cold_seer');
    assert.deepEqual(after.players.map(p=>p.board.map(m=>m.health)),[[12,3],[12,10]]);
  }
  {
    const s=ready();
    const after=playCard(s,'knife_juggler');
    assert.equal(after.players[1].health,30);
    assert.equal(after.players[0].board[0].attack,3);
    assert.equal(playCard(after,'wolf').players[1].health,29);
  }
  {
    const s=ready();
    const after=playCard(playCard(playCard(s,'quest_adventurer'),'silver_squire'),'wr1_reed_rope');
    assert.deepEqual([after.players[0].board[0].attack,after.players[0].board[0].health],[4,5]);
  }
});

test('D459 end-turn and deathrattle emit the approved damage and token stats',()=>{
  const ragnaros=playCard(ready(),'ragnaros');
  assert.equal(ragnaros.players[0].mana,3);
  assert.equal(canAttackMinion({...ragnaros.players[0].board[0],attacksRemaining:1},catalog),false);
  assert.equal(applyAction(ragnaros,0,{type:'endTurn'}).players[1].health,24);
  const hogger=playCard(ready(),'hogger');
  assert.equal(hogger.players[0].mana,5);
  const gnoll=applyAction(hogger,0,{type:'endTurn'}).players[0].board[1];
  assert.deepEqual([gnoll.cardId,gnoll.attack,gnoll.health],['hogger_gnoll',1,2]);
  assert.ok(gnoll.keywords?.includes('taunt'));
  const cairne=playCard(ready(),'cairne_bloodhoof');
  assert.equal(cairne.players[0].mana,5);
  cairne.players[1].board=[{...minion('attacker'),attack:6}];
  const battle=applyAction(cairne,0,{type:'endTurn'});
  const descendant=applyAction(battle,1,{type:'attack',attackerId:'attacker',target:target(battle.players[0].board[0].instanceId)}).players[0].board[0];
  assert.deepEqual([descendant.cardId,descendant.attack,descendant.health],['baine_bloodhoof',3,4]);
  assert.equal(catalog.malygos.kind==='minion'&&catalog.malygos.spellDamage,5);
});

test('D502 keeps a returning mulligan card’s real draw turn and exposes anonymous opponent traces',()=>{
  let state=createGame(catalog,[deck,deck],{seed:17,firstPlayer:0});
  const original=state.players[0].hand[0];
  assert.equal(original.drawTurn,0);
  state=applyAction(state,0,{type:'mulligan',replace:[original.instanceId]});
  assert.equal(state.players[0].hand.at(-1)?.mulliganReplacement,true);
  const returned=state.players[0].deck.find(card=>card.instanceId===original.instanceId)!;
  assert.equal(returned.mulliganReturned,true);
  state.players[0].deck=state.players[0].deck.filter(card=>card!==returned);
  state.players[0].deck.unshift(returned);
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  const redrawn=state.players[0].hand.at(-1)!;
  assert.equal(redrawn.instanceId,original.instanceId);
  assert.equal(redrawn.drawTurn,1);
  assert.equal(redrawn.mulliganReturned,true);
  const opponent=getPlayerView(state,1).opponent;
  assert.equal(Object.hasOwn(opponent,'hand'),false);
  assert.deepEqual(opponent.handDrawTraces?.at(-1),{drawTurn:1,mulliganReplacement:undefined});
});

test('D499 executioner plays from a legal encounter deck, rushes a minion and keeps its reward ID',()=>{
  const id='draft_neutral_1';
  const card=liveCatalog[id];
  assert.ok(card.kind==='minion');
  assert.deepEqual([card.cost,card.attack,card.health,card.keywords],[7,9,3,['rush']]);

  const existing=regionalOpponents.find(encounter=>encounter.regionId==='grassroad'&&encounter.rarity==='common')!;
  const counts={...existing.deck};
  const replacedId=existing.featuredCardId;
  counts[replacedId]=counts[replacedId]!-1;
  if(counts[replacedId]===0)delete counts[replacedId];
  const opponent=regionalDeck({...existing,featuredCardId:id,rewardCardId:id,deck:{...counts,[id]:1}},liveCatalog);

  let state=createGame(liveCatalog,[deck,opponent],{seed:504,firstPlayer:1,seats:[{},{featuredOpeningCard:id}]});
  state=applyAction(state,0,{type:'mulligan',replace:[]});
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  const opener=state.players[1].hand.find(handCard=>handCard.cardId===id)!;
  state.players[1].mana=7;
  state.players[0].board=[{instanceId:'target',cardId:'wolf',attack:2,health:8,maxHealth:8,attacksRemaining:0}];
  state=applyAction(state,1,{type:'playCard',instanceId:opener.instanceId});
  const attacker=state.players[1].board[0];
  assert.throws(()=>applyAction(state,1,{type:'attack',attackerId:attacker.instanceId,target:{kind:'hero',player:0}}));
  state=applyAction(state,1,{type:'attack',attackerId:attacker.instanceId,target:{kind:'minion',instanceId:'target'}});
  assert.equal(state.players[0].board.length,0);
  assert.equal(state.players[1].board[0].health,1);

  const progress=newRegionalProgress();
  progress.active={id:'d499',encounterId:'staged-d499',regionId:'grassroad',seed:504,searchedAt:0,playerDeck:deck,opponentDeck:opponent,opponentName:card.name,rarity:'common',featuredCardId:id,rewardCardId:id};
  const result=settleRegionalBattle(progress,'d499',win,liveCatalog);
  assert.equal(result.commonCard,id);
  assert.ok(result.progress.unreadCards?.includes(id));
  assert.equal(settleRegionalBattle(result.progress,'d499',win,liveCatalog).commonCard,undefined);
});

test('T230 featured minions have enablers in the actual encounter decks',()=>{
  const support=(id:number)=>{
    const key='draft_neutral_'+id;
    const e=regionalOpponents.find(row=>row.featuredCardId===key)!;
    return regionalDeck(e,liveCatalog).cards.filter(c=>c!==key).map(c=>liveCatalog[c]);
  };
  for(const id of [29,41]){
    const murlocs=support(id).filter(c=>c.kind==='minion'&&c.tribe==='murloc');
    assert.ok(murlocs.length>=8&&murlocs.some(c=>c.kind==='minion'&&c.keywords?.includes('charge')));
  }
  assert.ok(support(21).filter(c=>c.kind==='minion'&&c.tribe==='dragon'&&c.cost>=7).length>=4);
  assert.ok(support(30).filter(c=>c.kind==='weapon').length>=4);
  for(const id of [45,50]){
    const mechs=support(id).filter(c=>c.kind==='minion'&&c.tribe==='mech');
    assert.ok(mechs.length>=6&&mechs.some(c=>c.kind==='minion'&&c.keywords?.includes('divineShield')));
  }
});


test('T217 all eleven basic minions are free on new and returning slots without regional unlocks',()=>{
  const ids=['logbridge_sentry','hillside_goat','apprentice_scrivener','pasture_herder','march_standard_bearer',
    'woodtrail_banner_bearer','charcoal_kiln_warden','ledge_matriarch','chainbridge_gatekeeper','ferryway_rescue_ship',
    'avalanche_waker'].map(id=>'wr1_'+id);
  const updated={...deck,cards:[...ids,...deck.cards.filter(id=>!ids.includes(id)).slice(0,30-ids.length)]};
  const returning={...newRegionalProgress(),collected:['wr1_ferry_elk'],regionWins:{woodpath:1}};
  for(const progress of [newRegionalProgress(),returning]){
    const snapshot=structuredClone(progress);
    candidateOwnedDeck(liveCatalog,progress,updated);
    candidateOwnedDeck(liveCatalog,progress,deck);
    assert.deepEqual(progress,snapshot);
    assert.ok(ids.every(id=>!regionalOpponents.some(encounter=>encounter.rewardCardId===id)));
  }
});
