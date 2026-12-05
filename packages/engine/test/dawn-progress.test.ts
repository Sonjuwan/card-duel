import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dawnCrossroads,dawnStages,dawnRank,dawnRewardIds} from '../../campaign/design.ts';
import {adventureOrder,arenaOpponent} from '../../campaign/opponents.ts';
import {dawnOwnedCards,dawnProgressView,finishDawnBattle,newDawnProgress,startDawnBattle,validateDawnProgress} from '../../campaign/progress.ts';
import type {DawnProgress,DawnMode,DawnOutcome} from '../../campaign/progress.ts';

const ready=()=>newDawnProgress(1,2250);
function play(progress:DawnProgress,mode:DawnMode,outcome:DawnOutcome='win',questXp=0){
  const started=startDawnBattle(progress,mode);
  const saved=validateDawnProgress(JSON.parse(JSON.stringify(started)),1);
  return finishDawnBattle(saved,saved.battle!.id,outcome,questXp);
}

test('full undefeated path works with either mode played first and awards exactly the design prefix',()=>{
  for(const first of ['adventure','arena'] as const){
    let progress=ready(),regular=0,arena=0,boss=0;
    assert.equal(dawnOwnedCards(progress).length,133);
    assert.equal(dawnRank(progress.rankPoints).name,'견습 모험가 5');
    for(const stage of dawnStages){
      assert.equal(progress.stage,stage.id);
      const before=['adventure','cards','arena'];
      assert.deepEqual(dawnProgressView(progress).missing,before);
      const modes=first==='adventure'?['adventure','arena'] as const:['arena','adventure'] as const;
      for(const mode of modes){
        const count=mode==='adventure'?36:stage.arena_min_wins_no_losses;
        for(let i=0;i<count;i++){
          progress=play(progress,mode);
          if(mode==='adventure')regular++;else arena++;
          if(stage.id===1&&i===2&&mode===first){
            assert.equal(progress.stageXp,132);
            assert.equal(dawnOwnedCards(progress).at(-1),'test_of_steel');
          }
        }
      }
      assert.equal(progress.stageXp,stage.xp_required);
      assert.equal(progress.rankPoints,stage.arena_cumulative_points_required);
      assert.equal(dawnOwnedCards(progress).length,stage.end_owned_count);
      assert.equal(dawnProgressView(progress).bossReady,true);
      const lost=play(progress,'boss','loss');
      assert.ok(dawnProgressView(lost).bossReady);
      assert.deepEqual(dawnOwnedCards(lost),dawnOwnedCards(progress));
      progress=play(lost,'boss');
      assert.equal(progress.conquered.at(-1),stage.id);
      boss++;
    }
    assert.deepEqual([regular,arena,boss,regular+arena+boss],[468,180,13,661]);
    assert.equal(progress.activityXp,(468+180)*50+13*100);
    assert.deepEqual(dawnOwnedCards(progress),[...dawnCrossroads.initial_cards,...dawnRewardIds]);
    const {rank}=dawnProgressView(progress);
    assert.ok(rank.complete);
    assert.equal(rank.title,'여명의 개척자');
    assert.ok(dawnProgressView(progress).complete);
  }
});
test('XP caps, receipts, quest overflow and arena floor are enforced',()=>{
  const started=startDawnBattle(ready(),'adventure');
  assert.throws(()=>startDawnBattle(started,'arena'));
  assert.throws(()=>startDawnBattle(ready(),'boss'));
  assert.equal(finishDawnBattle(started,'stale','win'),started);
  let progress=finishDawnBattle(started,started.battle!.id,'win',1800);
  assert.equal(finishDawnBattle(progress,started.battle!.id,'win'),progress);
  assert.equal(progress.stageXp,1844);
  progress=play(play(progress,'adventure'),'adventure');
  assert.equal(progress.stageXp,1900);
  assert.equal(progress.carryXp,32);
  progress=play(progress,'adventure','win',600);
  assert.equal(progress.carryXp,32);
  assert.equal(progress.activityXp,800);
  assert.throws(()=>validateDawnProgress({...started,battle:{...started.battle,deckId:'wrong'}},1));
  assert.throws(()=>validateDawnProgress(progress,2));
  while(progress.regularWins<36)progress=play(progress,'adventure');
  while(!dawnProgressView(progress).rankLocked)progress=play(progress,'arena');
  assert.throws(()=>startDawnBattle(progress,'arena'));
  progress=play(progress,'boss');
  assert.equal(progress.stageXp,32);
  assert.equal(progress.carryXp,0);
  assert.equal(play(progress,'arena','loss').rankPoints,14);
  assert.equal(play(play(progress,'arena'),'arena','loss').rankPoints,15);
  assert.equal(play(progress,'arena','draw').rankPoints,14);
  assert.equal(play(progress,'adventure','loss').regularWins,0);
});
test('D389 assigns new Dawn battles by mode and validates old tickets at their saved levels',()=>{
  for(const stage of [dawnStages[0],dawnStages.at(-1)!]){
    const progress={...ready(),stage:stage.id,conquered:Array.from({length:stage.id-1},(_,index)=>index+1),
      rankPoints:dawnStages[stage.id-2]?.arena_cumulative_points_required??0};
    const expected=stage.id===1?15:20;
    const bossReady={...progress,rankPoints:stage.arena_cumulative_points_required,
      regularWins:stage.general_required_wins,stageXp:stage.xp_required};
    for(const [state,mode,level,legacy] of [[progress,'adventure',expected,stage.ai_level],
      [progress,'adventurePractice',expected,stage.ai_level],[bossReady,'boss',expected,stage.boss_ai_level],
      [progress,'arena',stage.id===1?21:25,dawnRank(progress.rankPoints).ai_profile_level],
      [progress,'arenaPractice',stage.id===1?21:25,dawnRank(progress.rankPoints).ai_profile_level]] as const){
      const started=startDawnBattle(state,mode);
      assert.equal(started.battle!.aiLevel,level);
      const legacySave={...started,battle:{...started.battle!,aiLevel:legacy}};
      assert.equal(validateDawnProgress(legacySave,1).battle!.aiLevel,legacy);
      assert.throws(()=>validateDawnProgress({...legacySave,battle:{...legacySave.battle,aiLevel:0}},1));
    }
  }
});
test('campaign and arena independently cover each combination, with five distinct retry variants',()=>{
  for(const stage of dawnStages){
    const order=adventureOrder(2250,stage.id);
    assert.equal(new Set(order.map(combo=>JSON.stringify(combo))).size,36);
    for(let i=0;i<36;i+=9)assert.equal(new Set(order.slice(i,i+9).map(combo=>combo.classIndex)).size,9);
  }
  let progress=ready();
  const seen=new Set<string>();
  for(let i=0;i<5;i++){
    const started=startDawnBattle(progress,'adventure');
    seen.add(started.battle!.deckId);
    progress=finishDawnBattle(started,started.battle!.id,'loss');
  }
  assert.equal(seen.size,5);
  const cycle=Array.from({length:36},(_,index)=>arenaOpponent(2250,index));
  assert.equal(new Set(cycle.map(x=>`${x.classIndex}/${x.typeIndex}`)).size,36);
});

test('frozen arena candidates follow the exact owned prefix and adventure candidates retain their exclusive slots',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {dawnDeckPool,dawnOpponentDeck,validateDawnPlayerDeck}=await import('../../campaign/decks.ts');
  const {catalog}=new CardStore().read();
  const initial=ready();
  const arena=startDawnBattle(initial,'arena').battle!;
  const baseline=dawnOpponentDeck(arena,catalog);
  assert.equal(baseline.deck.cards.length,30);
  assert.ok(baseline.deck.cards.every(id=>dawnDeckPool(0).includes(id)));
  assert.deepEqual(baseline.exclusiveIds,[]);
  assert.match(dawnOpponentDeck({...arena,playerUnlockIndex:249},catalog).id,/arena_prefix249/);
  assert.deepEqual(dawnOpponentDeck(arena,catalog),baseline);
  assert.throws(()=>validateDawnPlayerDeck({...baseline.deck,cards:[...baseline.deck.cards.slice(1),'exp1_c_0051']},catalog,249));
  const encounter=startDawnBattle(initial,'adventure').battle!;
  const opponent=dawnOpponentDeck(encounter,catalog);
  assert.equal(opponent.exclusiveIds.length,3);
  assert.throws(()=>validateDawnPlayerDeck(opponent.deck,catalog,0));
  assert.throws(()=>dawnOpponentDeck({...encounter,stage:2},catalog));
});

test('the tuned introductory rosters keep cost curves, exclusive slots and five distinct variants',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {dawnOpponentDeck,dawnTrainingTickets}=await import('../../campaign/decks.ts');
  const {dawnMatchCatalog}=await import('../../campaign/match.ts');
  const {validateDeck}=await import('../src/index.ts');
  const {catalog}=new CardStore().read();
  const tickets=dawnTrainingTickets().filter(ticket=>ticket.mode==='adventure'&&ticket.stage<=5);
  const variants=Map.groupBy(tickets,ticket=>ticket.id.slice(0,-2));
  let adjusted=0;
  for(const group of variants.values()){
    const decks=group.map(ticket=>{
      const original=dawnOpponentDeck(ticket,catalog);
      const tuned=dawnOpponentDeck({...ticket,opponentRevision:1},catalog);
      const scoped=dawnMatchCatalog(catalog,ticket);
      validateDeck(tuned.deck,scoped,new Set(tuned.exclusiveIds));
      assert.deepEqual(tuned.exclusiveIds,original.exclusiveIds);
      assert.deepEqual(tuned.deck.cards.map(id=>scoped[id].cost),original.deck.cards.map(id=>scoped[id].cost));
      if(tuned.deck.cards.some((id,i)=>id!==original.deck.cards[i]))adjusted++;
      return tuned.deck.cards;
    });
    assert.equal(decks.length,5);
    for(const [index,cards] of decks.entries())for(const earlier of decks.slice(0,index)){
      const remaining=[...earlier];
      for(const id of cards){const matched=remaining.indexOf(id);if(matched>=0)remaining.splice(matched,1);}
      assert.ok(remaining.length>=6,group[index].id);
    }
  }
  assert.equal(tickets.length,900);
  assert.ok(adjusted>0);
});

test('a saved early battle retains its original deck and AI after the introduction update',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {basicDeck}=await import('../../basic-decks.ts');
  const {newDawnDuel,restoreDawnDuel}=await import('../../../apps/client/src/dawn-duel.ts');
  const {catalog}=new CardStore().read();
  const hash='a'.repeat(64),player=basicDeck(catalog,'warrior');
  const newest=startDawnBattle(ready(),'adventure');
  assert.equal(newest.battle?.opponentRevision,2);
  const revised:typeof newest={...newest,battle:{...newest.battle!,opponentRevision:1}};
  const {opponentRevision:_,...oldTicket}=revised.battle!;
  const old:typeof revised={...revised,battle:oldTicket};
  for(const progress of [old,revised,newest]){
    assert.equal(validateDawnProgress(progress,progress.slot),progress);
    const duel=newDawnDuel(progress,catalog,player,hash,'normal');
    duel.act(duel.view().state!.revision,{type:'mulligan',replace:[]});
    const checkpoint=duel.checkpoint(0)!;
    const restored=restoreDawnDuel(progress,catalog,checkpoint,hash);
    assert.deepEqual(restored.checkpoint(0),checkpoint);
    assert.deepEqual(restored.planBotActions(),duel.planBotActions());
    assert.equal(checkpoint.input.dawnOpponentRevision,progress===old?undefined:1);
    const other=progress===old?revised:old;
    assert.throws(()=>restoreDawnDuel(other,catalog,checkpoint,hash),/현재|변경/);
  }
});

test('D211 resumes an active Dawn journey with its original card printing and unchanged ticket',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {basicDeck}=await import('../../basic-decks.ts');
  const {PREVIOUS_CARD_HASH}=await import('../../../apps/client/src/saved-battle-catalog.ts');
  const {newDawnDuel,restoreDawnDuel}=await import('../../../apps/client/src/dawn-duel.ts');
  const store=new CardStore();
  const previous=store.read('v0.31.0.json').catalog,current=store.read().catalog;
  const progress=startDawnBattle(ready(),'adventure');
  const old=newDawnDuel(progress,previous,basicDeck(previous,'warrior'),PREVIOUS_CARD_HASH,'normal');
  old.act(old.view().state!.revision,{type:'mulligan',replace:[]});
  const saved=old.checkpoint(0)!;
  const restored=restoreDawnDuel(progress,current,structuredClone(saved),'a'.repeat(64));
  assert.deepEqual(restored.checkpoint(0),saved);
  assert.deepEqual(restored.planBotActions(),old.planBotActions());
});

test('campaign thinking time follows the situation and keeps speed separate from game state',async()=>{
  const {dawnThinkingMs}=await import('../../../apps/client/src/battle-ai-pacing.ts');
  const turn={phase:'playing' as const,turn:3,acted:false,boardCount:2,danger:false};
  for(const {situation,legalActions,lethal,ends,low,high} of [
    {situation:turn,legalActions:0,lethal:false,ends:true,low:500,high:800},
    {situation:turn,legalActions:1,lethal:false,ends:false,low:1000,high:2000},
    {situation:{...turn,turn:9},legalActions:4,lethal:false,ends:false,low:2000,high:3000},
    {situation:turn,legalActions:12,lethal:false,ends:false,low:3000,high:5000},
    {situation:turn,legalActions:1,lethal:true,ends:false,low:4000,high:6000},
    {situation:{...turn,acted:true},legalActions:4,lethal:false,ends:false,low:0,high:0},
    {situation:{...turn,acted:true},legalActions:0,lethal:false,ends:true,low:0,high:0},
  ]){
    const decision={legalActions,lethal},normal=dawnThinkingMs(situation,decision,ends,'normal',91,4);
    assert.ok(normal>=low&&normal<=high);
    assert.ok(Math.abs(dawnThinkingMs(situation,decision,ends,'fast',91,4)-normal*.2)<=1);
    assert.ok(Math.abs(dawnThinkingMs(situation,decision,ends,'slow',91,4)-normal*2)<=1);
  }
});

test('the 22 design tokens validate as non-collectible engine definitions scoped to their region',async()=>{
  const {createCatalog,maxCardCopies}=await import('../src/index.ts');
  const {dawnTokenDefinitions}=await import('../../campaign/tokens.ts');
  const tokens=dawnStages.flatMap(stage=>dawnTokenDefinitions(stage.id));
  assert.equal(tokens.length,22);
  const catalog=createCatalog(tokens);
  assert.ok(tokens.every(token=>maxCardCopies(catalog[token.id])===0));
  assert.equal(catalog.adv_base_s07_dagger.kind,'weapon');
  assert.ok(dawnTokenDefinitions(1).every(card=>card.id.startsWith('adv_base_s01_')));
});

test('implemented first-region exclusive cards validate without entering the player deck pool',async()=>{
  const {createCatalog,maxCardCopies}=await import('../src/index.ts');
  const {dawnTokenDefinitions}=await import('../../campaign/tokens.ts');
  const {dawnExclusiveDefinitions}=await import('../../campaign/exclusive-cards.ts');
  const specials=dawnExclusiveDefinitions(1);
  assert.equal(specials.length,18);
  const catalog=createCatalog([...specials,...dawnTokenDefinitions(1)]);
  assert.ok(specials.every(card=>maxCardCopies(catalog[card.id])===0));
});

test('first-stage summon and combined damage resolve through the existing battle engine',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {createCatalog,createGame,applyAction,starterDeck}=await import('../src/index.ts');
  const {dawnTokenDefinitions}=await import('../../campaign/tokens.ts');
  const {dawnExclusiveDefinitions}=await import('../../campaign/exclusive-cards.ts');
  const {cards}=new CardStore().read();
  const catalog=createCatalog([...cards,...dawnExclusiveDefinitions(1),...dawnTokenDefinitions(1)]);
  const deck=starterDeck(catalog,'warrior');
  let game=createGame(catalog,[deck,deck],{seed:12,firstPlayer:0});
  game=applyAction(game,0,{type:'mulligan',replace:[]});
  game=applyAction(game,1,{type:'mulligan',replace:[]});
  game.players[0].mana=game.players[0].maxMana=10;
  game.players[0].hand=[{cardId:'adv_base_s01_c06',instanceId:'summon'},{cardId:'adv_base_s01_c09',instanceId:'damage'}];
  game.players[1].board=[{cardId:'wolf',instanceId:'target',attack:2,health:4,maxHealth:4,attacksRemaining:0}];
  game=applyAction(game,0,{type:'playCard',instanceId:'summon'});
  assert.deepEqual(game.players[0].board.map(card=>[card.cardId,card.attack,card.health]),[
    ['adv_base_s01_t2',2,2],['adv_base_s01_t2',2,2],
  ]);
  game=applyAction(game,0,{type:'playCard',instanceId:'damage',target:{kind:'minion',instanceId:'target'}});
  assert.equal(game.players[1].board[0].health,1);
  assert.equal(game.players[0].armor,1);
});

test('new adventure opponents use original cards through all thirteen regions',async()=>{
  const {CardStore}=await import('../../../apps/server/card-store.ts');
  const {dawnOpponentDeck,dawnTrainingTickets}=await import('../../campaign/decks.ts');
  const {dawnMatchCatalog}=await import('../../campaign/match.ts');
  const {dawnRewardIds}=await import('../../campaign/design.ts');
  const {validateDeck}=await import('../src/index.ts');
  const {catalog}=new CardStore().read();
  const originalIds=new Set(dawnRewardIds);
  const tickets=dawnTrainingTickets().filter(ticket=>ticket.mode==='adventure'||ticket.mode==='boss');
  assert.equal(tickets.length,2353);
  for(const ticket of tickets){
    const next={...ticket,opponentRevision:2 as const};
    const legacy=dawnOpponentDeck(ticket,catalog);
    const {deck,exclusiveIds}=dawnOpponentDeck(next,catalog);
    validateDeck(deck,dawnMatchCatalog(catalog,next),new Set(exclusiveIds));
    assert.deepEqual(exclusiveIds,legacy.exclusiveIds);
    assert.ok(deck.cards.some(id=>originalIds.has(id)),ticket.id);
    if(ticket.deckId==='adv_s09_boss')assert.ok(deck.cards.includes('sword_of_justice'));
  }
});
