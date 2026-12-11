import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

const [journal]=process.argv.slice(2);
assert(journal&&!existsSync(journal+'.lock')&&!existsSync(journal+'.hour-slot.lock'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const plan=JSON.parse(readFileSync(journal+'.plan.json','utf8'));
const {identity}=plan;
assert.equal(hash(JSON.stringify(identity)),plan.planHash);
assert.equal(identity.phase,'pgc-dev');
assert.equal(identity.mode,'development');
assert.equal(identity.seedBase,370809791);
assert.equal(identity.fixedOpponent,'C');
assert.equal(identity.pool.version,'v0.38.0');
assert.equal(identity.pool.activeCards,403);
const bytes=readFileSync(journal);
assert.equal(bytes.at(-1),10);
const rows=bytes.toString('utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(rows.length,864);
const arms=['K','N','GC'];
let index=0;
const seats=[];
for(const fixture of plan.cases)for(const seat of [0,1]){
  const matches={};
  for(let armIndex=0;armIndex<arms.length;armIndex++){
    const arm=arms[(armIndex+seat+fixture.seed)%arms.length];
    const row=rows[index++];
    assert.equal(row.key,hash(JSON.stringify([plan.planHash,fixture.id,fixture.seed,seat,arm])));
    assert.equal(row.id,fixture.id);
    assert.equal(row.arm,arm);
    assert.equal(row.seat,seat);
    assert.equal(row.seed,fixture.seed);
    assert.equal(row.opponentPolicy,'C');
    assert.equal(row.opponentMulliganChanged,false);
    matches[arm]=row;
  }
  for(const arm of ['N','GC']){
    assert.deepEqual(matches[arm].startingHand,matches.K.startingHand);
    if(matches[arm].firstDifference)assert.equal(matches[arm].firstDifference.reason,'visible opponent clear fallback');
    else assert.equal(matches[arm].score,matches.K.score);
  }
  seats.push({fixture,seat,matches});
}
assert.equal(index,rows.length);
assert(arms.every(arm=>rows.some(row=>row.arm===arm&&row.sampleCalls>0)));
const sum=values=>values.reduce((total,value)=>total+value,0);
const byArm=Map.groupBy(rows,row=>row.arm);
const timing=Object.fromEntries(arms.map(arm=>{
  const matches=byArm.get(arm),times=matches.flatMap(row=>row.times).sort((a,b)=>a-b);
  return [arm,{cpuSeconds:sum(matches.map(row=>row.cpuMicros))/1e6,p95:times[Math.ceil(times.length*.95)-1]}];
}));
function compare(cohort,candidate,baseline,pairedSeats=true,allowed){
  const valid=cohort.filter(({matches})=>[candidate,baseline].every(arm=>matches[arm].score!==null&&(!allowed||allowed.has(matches[arm].key))));
  const groups=Map.groupBy(valid,seat=>seat.fixture.seed);
  const scores=[...groups.values()].filter(group=>!pairedSeats||group.length===2).map(group=>
    sum(group.map(({matches})=>matches[candidate].score-matches[baseline].score))/group.length);
  const n=scores.length,delta=n?sum(scores)/n:null;
  const radius=n>1?1.96*Math.sqrt(sum(scores.map(value=>(value-delta)**2))/(n*(n-1))):null;
  return {groups:n,delta,interval:radius===null?null:[delta-radius,delta+radius]};
}
const exposed=seats.filter(({matches})=>matches.K.visibleClearTurns>0);
const comparisons=Object.fromEntries([['GC','K'],['N','K'],['GC','N']].map(([candidate,baseline])=>{
  const cap=Math.min(timing[candidate].cpuSeconds,timing[baseline].cpuSeconds)*1e6;
  const allowed=new Set();
  for(const arm of [candidate,baseline]){
    let cpu=0;
    for(const row of byArm.get(arm))if((cpu+=row.cpuMicros)<=cap)allowed.add(row.key);
  }
  return [candidate+'-'+baseline,{standard:compare(seats,candidate,baseline),
    exposed:compare(exposed,candidate,baseline,false),
    equalCpu:compare(seats,candidate,baseline,true,allowed)}];
}));
const changes=seats.filter(({matches})=>matches.GC.firstDifference)
  .map(({fixture,seat,matches})=>({seed:fixture.seed,seat,style:fixture.style,
    baseScore:matches.K.score,nScore:matches.N.score,candidateScore:matches.GC.score,...matches.GC.firstDifference}));
const status=comparisons['GC-K'].standard;
const developmentPassed=['GC-K','GC-N'].every(label=>comparisons[label].standard.delta>0
  &&comparisons[label].exposed.groups>0&&comparisons[label].exposed.delta>=0)
  &&timing.GC.cpuSeconds<=1.1*timing.K.cpuSeconds&&timing.GC.p95<=50;
console.log(JSON.stringify({status:'complete',seedBase:identity.seedBase,planHash:plan.planHash,journalSha256:hash(bytes),
  sha256:hash(bytes),games:rows.length,...status,comparisons,timing,changes,developmentPassed},null,2));
