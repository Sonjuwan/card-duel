import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../packages/engine/src/index.ts';
import {researchOptions,settings} from '../apps/cli/research-match.ts';
import {readPool} from '../apps/cli/research-pool.ts';

const [journal,summary,catalog,roster]=process.argv.slice(2);
assert(journal&&summary&&catalog&&roster);
const plan=JSON.parse(readFileSync(journal+'.plan.json','utf8'));
const check=JSON.parse(readFileSync(summary,'utf8'));
const pool=readPool({catalog,roster});
assert.equal(plan.identity.phase,'ptdfmirror');
assert.equal(check.planHash,plan.planHash);
assert.deepEqual(pool.info,plan.identity.pool);
const rows=readFileSync(journal,'utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(rows.length,plan.jobs);
const fixtures=new Map(plan.cases.map(row=>[row.seed,row]));
function replay(row){
  const fixture=fixtures.get(row.seed);
  const decks=row.seat===0?[fixture.candidate,fixture.opponent]:[fixture.opponent,fixture.candidate];
  const scene=row.firstDifference;
  let state=createGame(pool.catalog,decks,{seed:row.seed,firstPlayer:0});
  let before,details;
  const turn=(game,actor,override)=>{
    const view=getPlayerView(game,actor);
    if(override)return applyAction(game,actor,override);
    const label=actor===row.seat?row.arm:row.opponentPolicy;
    const moves=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,label,decks[actor],undefined,true));
    if(game.revision===scene.revision&&actor===row.seat){
      before=game;
      assert.deepEqual(moves[0],scene.to);
      const baseline=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,'K',decks[actor],undefined,true))[0];
      assert.deepEqual(baseline,scene.from);
      const name=id=>game.catalog[game.players.flatMap(p=>[...p.hand,...p.board]).find(card=>card.instanceId===id)?.cardId]?.name;
      const display=action=>({type:action.type,card:name(action.instanceId??action.attackerId),target:action.target?.instanceId&&name(action.target.instanceId)});
      details={from:display(baseline),to:display(moves[0])};
    }
    for(const action of [...moves,{type:'endTurn'}]){
      try{return applyAction(game,actor,action);}catch(error){if(error.name!=='RuleError')throw error;}
    }
    throw Error('No executable decision.');
  };
  for(const actor of [0,1])state=turn(state,actor);
  const score=game=>game.phase!=='finished'?null:game.winner===null?.5:Number(game.winner===row.seat);
  let remaining;
  for(let count=0;count<settings.actionCap&&state.phase==='playing'&&state.turn<=settings.turnCap;count++){
    if(state.revision===scene.revision)remaining=settings.actionCap-count-1;
    state=turn(state,state.activePlayer);
  }
  assert.equal(score(state),row.score);
  assert(before&&details);
  let modified=turn(before,row.seat,scene.from);
  for(let i=0;i<remaining&&modified.phase==='playing'&&modified.turn<=settings.turnCap;i++)modified=turn(modified,modified.activePlayer);
  return {seed:row.seed,seat:row.seat,turn:scene.turn,score:row.score,scoreWithFirstChangeOnly:score(modified),...details};
}
for(const score of [1,0,.5]){
  const row=rows.find(row=>row.arm==='TF'&&row.score===score&&row.firstDifference);
  if(row)console.log(JSON.stringify(replay(row)));
}
