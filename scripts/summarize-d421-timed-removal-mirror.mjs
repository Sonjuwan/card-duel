import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

const [journal]=process.argv.slice(2);
assert(journal&&!existsSync(journal+'.lock')&&!existsSync(journal+'.hour-slot.lock'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const plan=JSON.parse(readFileSync(journal+'.plan.json','utf8'));
const {identity}=plan;
assert.equal(hash(JSON.stringify(identity)),plan.planHash);
assert.equal(identity.phase,'ptdfmirror');
assert.equal(identity.mode,'holdout');
assert.equal(identity.seedBase,375304807);
assert.deepEqual(identity.opposingPolicyByArm,{K:'TF',TF:'K'});
assert.equal(identity.pool.version,'v0.38.0');
assert.equal(identity.pool.activeCards,403);
assert.equal(identity.settings.nodes,36);
assert.equal(plan.jobs,2304);
assert.equal(plan.cases.length,576);
assert.equal(new Set(plan.cases.map(row=>row.seed)).size,576);

const bytes=readFileSync(journal);
assert.equal(bytes.at(-1),10);
const rows=bytes.toString('utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(rows.length,plan.jobs);
const arms=['K','TF'];
let index=0;
const groups=plan.cases.map(fixture=>{
  assert.equal(fixture.candidate.heroClass,'warlock');
  assert.equal(fixture.opponent.heroClass,'warlock');
  assert(!fixture.featured&&!fixture.ownFeatured);
  const games=[];
  for(const seat of [0,1]){
    const pair=[];
    for(let offset=0;offset<arms.length;offset++){
      const arm=arms[(offset+seat+fixture.seed)%arms.length];
      const row=rows[index++];
      assert.deepEqual([row.id,row.seed,row.seat,row.arm,row.opponentPolicy],
        [fixture.id,fixture.seed,seat,arm,identity.opposingPolicyByArm[arm]]);
      assert.equal(row.key,hash(JSON.stringify([plan.planHash,fixture.id,fixture.seed,seat,arm])));
      assert.equal(row.sampleCalls,0);
      assert(Number.isSafeInteger(row.timedRemovalTurns));
      pair.push(row);games.push(row);
    }
    assert.deepEqual(pair[0].startingHand,pair[1].startingHand);
    assert.equal(pair[0].lowFloor,pair[1].lowFloor);
  }
  return {style:fixture.style+'/'+fixture.opponentStyle,games};
});
assert.equal(index,rows.length);
const matrix=Map.groupBy(groups,group=>group.style);
assert.equal(matrix.size,16);
assert([...matrix.values()].every(group=>group.length===36));
const sum=values=>values.reduce((a,b)=>a+b,0);
const paired=(cohort,allowed)=>{
  const values=[];
  let wins=0,draws=0,losses=0;
  for(const {games} of cohort){
    if(!games.every(row=>row.score!==null&&(!allowed||allowed.has(row.key))))continue;
    const points=games.map(row=>row.arm==='TF'?row.score:1-row.score);
    wins+=points.filter(value=>value===1).length;
    draws+=points.filter(value=>value===.5).length;
    losses+=points.filter(value=>value===0).length;
    values.push(sum(points)/2-1);
  }
  const n=values.length,delta=n?sum(values)/n:null;
  const radius=n>1?1.96*Math.sqrt(sum(values.map(value=>(value-delta)**2))/(n*(n-1))):null;
  const interval=radius===null?null:[Math.max(-1,delta-radius),Math.min(1,delta+radius)];
  return {groups:n,delta,interval,tfScore:n ? .5+delta/2 : null,tfScoreInterval:interval?.map(point=>.5+point/2),wins,draws,losses};
};
const timing=Object.fromEntries(arms.map(arm=>{
  const matches=rows.filter(row=>row.arm===arm);
  const times=matches.flatMap(row=>row.times).sort((a,b)=>a-b);
  return [arm,{games:matches.length,completed:matches.filter(row=>row.score!==null).length,
    cpuSeconds:sum(matches.map(row=>row.cpuMicros))/1e6,p95Ms:times[Math.ceil(times.length*.95)-1]}];
}));
const cpuLimit=Math.min(timing.K.cpuSeconds,timing.TF.cpuSeconds)*1e6;
const spent={K:0,TF:0};
const allowed=new Set(rows.filter(row=>(spent[row.arm]+=row.cpuMicros)<=cpuLimit).map(row=>row.key));
const standard=paired(groups);
const equalCpu=paired(groups,allowed);
const matchups=Object.fromEntries([...matrix].map(([name,cohort])=>[name,paired(cohort)]));
const gate={minGroups:560,minGain:.06,minInterval:.02,minEqualCpuGroups:500,minEqualCpuGain:.03,maxCpuRatio:1.10,maxP95Ms:50};
const meetsStudyThreshold=standard.groups>=gate.minGroups&&standard.delta>=gate.minGain
  &&standard.interval[0]>gate.minInterval&&equalCpu.groups>=gate.minEqualCpuGroups&&equalCpu.delta>=gate.minEqualCpuGain
  &&timing.TF.cpuSeconds<=timing.K.cpuSeconds*gate.maxCpuRatio&&timing.TF.p95Ms<=gate.maxP95Ms;
console.log(JSON.stringify({phase:identity.phase,seedBase:identity.seedBase,planHash:plan.planHash,journalSha256:hash(bytes),
  pool:identity.pool,comparisons:{'TF-K':{standard,equalCpu,matchups}},timing,gate,meetsStudyThreshold},null,2));
