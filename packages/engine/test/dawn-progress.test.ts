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
