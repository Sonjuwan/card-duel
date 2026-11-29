import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../apps/server/card-store.ts';
import {exercises,acceptedExerciseAction,planAction,tutorialMove,tutorialState} from '../apps/client/src/tutorial-scenarios.ts';
import {emptyTutorial,advanceTutorial,chapterStatus} from '../apps/client/src/tutorial-progress.ts';
import {chapterStart,lessons} from '../apps/client/src/tutorial-lessons.ts';

const {catalog}=new CardStore().read();
for(const [id,exercise] of Object.entries(exercises)){
  if(['3-2','3-10'].includes(id))continue;
  test('tutorial '+id+' reaches its objective with legal engine actions',()=>{
    for(const reverse of [false,true]){
      let state=tutorialState(catalog,exercise.setup),opponent=0,steps=0;
      while(!exercise.done(state)&&steps++<8){
        const plan=state.activePlayer===1?exercise.opponent[opponent++]:exercise.plans(state).at(reverse?-1:0);
        assert.ok(plan,id);
        const action=planAction(state,state.activePlayer,plan);
        if(state.activePlayer===0)assert.equal(acceptedExerciseAction(state,exercise,action),true);
        state=tutorialMove(state,state.activePlayer,action,'TRAIN-TEST').state;
      }
      assert.equal(exercise.done(state),true,id);
    }
  });
}
test('incorrect actions are rejected without changing game state',()=>{
  const exercise=exercises['4-3a'],state=tutorialState(catalog,exercise.setup);
  const wrong={type:'attack',attackerId:state.players[0].board[0].instanceId,target:{kind:'hero',player:1}};
  assert.equal(acceptedExerciseAction(state,exercise,wrong),false);
  assert.throws(()=>tutorialMove(state,0,wrong,'TRAIN-TEST'));
  assert.equal(state.players[1].health,30);
});
test('chapter skip, lesson skip and replay completion remain distinct',()=>{
  const skipped=advanceTutorial(emptyTutorial(),0,'chapter');
  assert.equal(chapterStatus(skipped.progress,1),'건너뜀');
  assert.equal(skipped.progress.current,chapterStart(2));
  const completed=advanceTutorial(skipped.progress,0,'complete');
  assert.ok(completed.progress.completed.includes(0));
  assert.ok(!completed.progress.skipped.includes(0));
  const end=advanceTutorial(completed.progress,lessons.length-1,'complete');
  assert.equal(chapterStatus(end.progress,5),'완료');
  assert.equal(end.finished,true);
});

test('the lowest-difficulty practice duel reaches an engine result with both current basic decks',async()=>{
  const {LocalDuel}=await import('../apps/client/src/local-duel.ts');
  const {basicDeck}=await import('../packages/basic-decks.ts');
  const {rankBotActions}=await import('../packages/engine/src/index.ts');
  const duel=new LocalDuel({catalog,deck:basicDeck(catalog,'mage'),practiceOpponentDeck:basicDeck(catalog,'warrior'),
    heroClass:'warrior',difficulty:1,seed:100,code:'TRAIN-TEST-PRACTICE'});
  for(let n=0;n<800;n++){
    const room=duel.view(),state=room.state;
    if(state.phase==='finished'){
      assert.equal(duel.rankedAward(),undefined);
      assert.equal(duel.checkpoint(),null);
      assert.equal(state.self.heroClass,'mage');
      assert.equal(state.opponent.heroClass,'warrior');
      return;
    }
    if(duel.botReady()){assert.ok(duel.botStep());continue;}
    if(state.phase==='mulligan'){duel.act(state.revision,{type:'mulligan',replace:[]});continue;}
    let acted=false;
    for(const action of rankBotActions(state,catalog,0,2)){
      try{duel.act(state.revision,action);acted=true;break;}catch{}
    }
    assert.ok(acted);
  }
  assert.fail('Practice duel did not reach a result');
});

test('all lessons complete in order without recording any skips',()=>{
  let progress=emptyTutorial();
  for(let index=0;index<lessons.length;index++){
    assert.equal(progress.current,index);
    const result=advanceTutorial(progress,index,'complete');
    assert.equal(result.finished,index===lessons.length-1);
    progress=result.progress;
  }
  assert.equal(progress.completed.length,lessons.length);
  assert.deepEqual(progress.skipped,[]);
  for(let chapter=1;chapter<=5;chapter++)assert.equal(chapterStatus(progress,chapter),'완료');
});
