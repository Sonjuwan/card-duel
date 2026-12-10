import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

const [checkpoint]=process.argv.slice(2);
assert(checkpoint&&!existsSync(checkpoint+'.lock'),'Supply the completed patch journal.');
const bytes=readFileSync(checkpoint);
assert.equal(bytes.at(-1),10);
const rows=bytes.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
const plan=JSON.parse(readFileSync(checkpoint+'.plan.json','utf8'));
const {pool,mode,phase,repeats,seedBase,settings}=plan.identity;
assert.equal(pool.version,'v0.38.0');
assert.equal(pool.activeCards,403);
assert.equal(mode,'holdout');
assert.equal(repeats,4);
assert.equal(settings.nodes,36);
assert(['a','all'].includes(phase));
assert.equal(seedBase,phase==='a'?34061801:36461093);
const arms=phase==='a'?['A']:['A','B','C','D'];
const sha256=content=>createHash('sha256').update(content).digest('hex');
assert.equal(plan.planHash,sha256(JSON.stringify(plan.identity)));
assert.equal(rows.length,68*2*arms.length);
assert.equal(rows.length,plan.jobs);
assert.equal(new Set(rows.map(row=>row.key)).size,rows.length);
const groups=Map.groupBy(rows,row=>row.seed);
const fixtures=new Map(plan.cases.map(scene=>[scene.seed,scene]));
assert.equal(groups.size,68);
for(const [seed,group] of groups){
  const fixture=fixtures.get(seed);
  assert(fixture);
  for(const seat of [0,1]){
    const matched=group.filter(row=>row.seat===seat);
    assert.deepEqual(matched.map(row=>row.arm).sort(),arms);
    for(const row of matched){
      assert.equal(row.id,fixture.id);
      assert.equal(row.style,fixture.style);
      assert.equal(row.opponentStyle,fixture.opponentStyle);
      assert.equal(row.key,sha256(JSON.stringify([plan.planHash,row.id,seed,seat,row.arm])));
      assert.deepEqual(row.startingHand,matched[0].startingHand);
      assert.equal(row.lowFloor,matched[0].lowFloor);
    }
  }
}
const sum=values=>values.reduce((total,value)=>total+value,0);
const mean=values=>values.length?sum(values)/values.length:null;
function summarize(matchRows){
  return Object.fromEntries(arms.map(arm=>{
    const matches=matchRows.filter(row=>row.arm===arm);
    const scored=matches.filter(row=>row.score!==null);
    const times=matches.flatMap(row=>row.times).sort((a,b)=>a-b);
    return [arm,{games:matches.length,completed:scored.length,points:sum(scored.map(row=>row.score)),
      cpuSeconds:sum(matches.map(row=>row.cpuMicros))/1e6,p95Ms:times[Math.ceil(.95*times.length)-1],
      firstDifferences:matches.filter(row=>row.firstDifference).length}];
  }));
}
function paired(matchRows,next,baseline,low=false){
  const valid=[...Map.groupBy(matchRows,row=>row.seed).values()].flatMap(group=>{
    const seats=[0,1].flatMap(seat=>{
      const a=group.find(row=>row.seat===seat&&row.arm===next),b=group.find(row=>row.seat===seat&&row.arm===baseline);
      return a&&b&&a.score!==null&&b.score!==null&&(!low||a.lowFloor&&b.lowFloor)?[a.score-b.score]:[];
    });
    return seats.length>=(low?1:2)?[mean(seats)]:[];
  });
  const delta=mean(valid),radius=Math.sqrt(2*Math.log(40)/valid.length);
  return {groups:valid.length,delta,interval:delta===null?null:[Math.max(-1,delta-radius),Math.min(1,delta+radius)]};
}
const standard=rows.filter(row=>row.style!=='miracle');
const miracle=rows.filter(row=>row.style==='miracle');
const contrasts=phase==='all'?[['B','A'],['C','A'],['D','A'],['D','B'],['D','C']]:[];
const commonCpu=Math.min(...arms.map(arm=>sum(standard.filter(row=>row.arm===arm).map(row=>row.cpuMicros))));
const spent=new Map(arms.map(arm=>[arm,0]));
const equalCpu=standard.filter(row=>{
  const used=spent.get(row.arm)+row.cpuMicros;
  spent.set(row.arm,used);
  return used<=commonCpu;
});
const matchups=Map.groupBy(standard,row=>row.style+'/'+row.opponentStyle);
assert.equal(matchups.size,16);
const comparisons=Object.fromEntries(contrasts.map(([a,b])=>[a+'-'+b,{
  standard:paired(standard,a,b),low:paired(standard,a,b,true),miracle:paired(miracle,a,b),
  equalCpu:paired(equalCpu,a,b),
  matchups:Object.fromEntries([...matchups].map(([name,rows])=>[name,paired(rows,a,b)])),
}]));
const standardArms=summarize(standard);
const gates=Object.fromEntries(arms.filter(arm=>arm!=='A').map(arm=>{
  const measured=comparisons[arm+'-A'], run=standardArms[arm];
  return [arm,{main:measured.standard.groups>=50,low:measured.low.groups>=30,
    matchupCoverage:Object.values(measured.matchups).every(result=>result.groups>=16),
    matchupRegression:Object.entries(measured.matchups).filter(([,result])=>result.groups>=16&&result.delta<-.10).map(([name])=>name),
    score:measured.standard.interval!==null&&measured.standard.interval[0]>.02,
    completion:run.completed/run.games>=.98,latency:run.p95Ms<50&&run.p95Ms<=1.25*standardArms.A.p95Ms}];
}));
console.log(JSON.stringify({pool,phase,seedBase,planHash:plan.planHash,journalSha256:sha256(bytes),
  standard:standardArms,miracle:summarize(miracle),commonCpuSeconds:commonCpu/1e6,comparisons,gates,
  promotion:'unreviewed'},null,2));
