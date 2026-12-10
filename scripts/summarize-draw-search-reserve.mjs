import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const [checkpointPath]=process.argv.slice(2);
if(!checkpointPath)throw Error('Supply the completed draw reserve journal.');
const checkpoint=resolve(checkpointPath);
assert(!existsSync(checkpoint+'.lock'));
const plan=JSON.parse(readFileSync(checkpoint+'.plan.json'));
const journal=readFileSync(checkpoint);
assert.equal(journal.at(-1),10);
const rows=journal.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
assert.equal(plan.identity.seedBase,13063231);
assert.equal(plan.identity.phase,'ce');
assert.equal(plan.identity.pool.activeCards,403);
assert.equal(plan.identity.settings.nodes,36);
assert.equal(plan.jobs,400);
assert.equal(rows.length,plan.jobs);
assert.equal(new Set(rows.map(row=>row.key)).size,rows.length);
const bySeed=Map.groupBy(rows,row=>row.seed);
assert.equal(bySeed.size,100);
const cases=new Map(plan.cases.map(fixture=>[fixture.seed,fixture]));
const blocks=[...bySeed.entries()].map(([seed,group])=>{
  const fixture=cases.get(seed);
  assert(fixture);
  assert.equal(group.length,4);
  const baseline=group.filter(row=>row.arm==='C').sort((a,b)=>a.seat-b.seat);
  const candidate=group.filter(row=>row.arm==='E').sort((a,b)=>a.seat-b.seat);
  assert.deepEqual(baseline.map(row=>row.seat),[0,1]);
  assert.deepEqual(candidate.map(row=>row.seat),[0,1]);
  for(const seat of [0,1]){
    assert.deepEqual(candidate[seat].startingHand,baseline[seat].startingHand);
    assert.equal(candidate[seat].lowFloor,baseline[seat].lowFloor);
  }
  assert(group.every(row=>row.id===fixture.id&&row.style===fixture.style));
  const delta=group.some(row=>row.score===null)?null:
    (candidate[0].score-baseline[0].score+candidate[1].score-baseline[1].score)/2;
  return {style:fixture.style,opponentStyle:fixture.opponentStyle,delta};
});
function summarize(blocks){
  const values=blocks.map(row=>row.delta).filter(delta=>delta!==null);
  const total=values.reduce((sum,value)=>sum+value,0);
  const count=values.length;
  const mean=count?total/count:null;
  const standardError=count>1?Math.sqrt(values.reduce((sum,value)=>sum+(value-mean)**2,0)/(count*(count-1))):null;
  return {groups:blocks.length,valid:count,mean,interval:standardError===null?null:
    [Math.max(-1,mean-1.96*standardError),Math.min(1,mean+1.96*standardError)],
    changedGroups:values.filter(value=>value!==0).length};
}
const standard=summarize(blocks.filter(row=>row.style!=='miracle'));
const miracle=summarize(blocks.filter(row=>row.style==='miracle'));
const timing=Object.fromEntries(['C','E'].map(arm=>{
  const matched=rows.filter(row=>row.arm===arm);
  const times=matched.flatMap(row=>row.times).sort((a,b)=>a-b);
  return [arm,{games:matched.length,completed:matched.filter(row=>row.score!==null).length,
    sampleCalls:matched.reduce((total,row)=>total+row.sampleCalls,0),
    cpuSeconds:matched.reduce((total,row)=>total+row.cpuMicros,0)/1e6,
    p95Ms:times[Math.ceil(.95*times.length)-1]}];
}));
console.log(JSON.stringify({planHash:plan.planHash,seedBase:plan.identity.seedBase,pool:plan.identity.pool,
  journalSha256:createHash('sha256').update(journal).digest('hex'),standard,miracle,timing,
  eligibleForIndependent:standard.mean>=.0125&&standard.interval!==null&&standard.interval[0]>0},null,2));
