import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

const [directory,selection]=process.argv.slice(2);
if(!directory)throw Error('Supply the directory of completed coverage journals.');
assert(selection===undefined||selection==='d417','Unknown coverage plan.');
const d417=selection==='d417';
const panels=d417?[41320387,43390631,45460489,47362753]:[1834567,3379517,5901731,8709643];
const prefix=d417?'d417-coverage-':'coverage-';
const version=d417?'v0.38.0':'v0.36.0';
const arms=['A','B','C','D'];
const seats=[0,1];
const contrasts=[['B','A'],['C','A'],['D','B'],['D','C'],['D','A']];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>JSON.parse(readFileSync(join(directory,name),'utf8'));
const sum=values=>values.reduce((total,value)=>total+value,0);
const mean=values=>values.length?sum(values)/values.length:null;
const oldSeeds=new Set();
for(const file of readdirSync(directory).filter(file=>file.endsWith('.jsonl')&&!file.startsWith(prefix))){
  for(const line of readFileSync(join(directory,file),'utf8').trim().split('\n').filter(Boolean))oldSeeds.add(JSON.parse(line).seed);
}

const seedSet=new Set();
const keys=new Set();
let commonIdentity;
const runs=panels.map(base=>{
  const name=prefix+base;
  assert(!existsSync(join(directory,name+'.jsonl.lock')),name+' is still active');
  const plan=read(name+'.jsonl.plan.json');
  const {seedBase,fixtures,...conditions}=plan.identity;
  assert.equal(seedBase,base);
  assert.equal(plan.identity.mode,'holdout');
  assert.equal(plan.identity.phase,'all');
  assert.equal(plan.identity.repeats,4);
  assert.equal(plan.identity.pool.activeCards,403);
  assert.equal(plan.identity.pool.version,version);
  assert.equal(plan.identity.settings.nodes,36);
  assert.equal(plan.identity.settings.turnCap,54);
  assert.equal(plan.identity.settings.actionCap,650);
  commonIdentity??=conditions;
  assert.deepEqual(commonIdentity,conditions);
  assert.equal(plan.planHash,sha(JSON.stringify(plan.identity)));
  const bytes=readFileSync(join(directory,name+'.jsonl'));
  assert.equal(bytes.at(-1),10);
  const lines=bytes.toString('utf8').trimEnd().split('\n');
  assert.equal(plan.jobs,544);
  assert.equal(lines.length,plan.jobs);
  if(!d417&&base===panels[0]){
    const resume=read(name+'-resume.json');
    assert.equal(resume.stored,128);
    assert.equal(resume.sha256,sha(lines.slice(0,resume.stored).join('\n')+'\n'));
  }
  let newGames,reused;
  if(d417){
    const dispatches=readFileSync(join(directory,name+'.jsonl.dispatch.jsonl'),'utf8').trimEnd().split('\n')
      .map(line=>JSON.parse(line)).filter(item=>item.event==='checkpoint'||item.event==='complete');
    let stored=0;
    reused=0;
    for(const run of dispatches){
      reused+=stored;
      stored+=run.newGames;
      assert.equal(run.stored,stored);
      assert.equal(run.journalSha256,sha(lines.slice(0,stored).join('\n')+'\n'));
    }
    assert.equal(dispatches.at(-1)?.event,'complete');
    assert.equal(stored,lines.length);
    newGames=stored;
  }else{
    const report=read(name+'-complete.json');
    assert.equal(report.planHash,plan.planHash);
    assert.equal(report.target,plan.jobs);
    assert.equal(report.newGames+report.reused,plan.jobs);
    assert.equal(report.reused,base===panels[0]?128:0);
    ({newGames,reused}=report);
  }

  const rows=lines.map(line=>JSON.parse(line));
  const bySeed=Map.groupBy(rows,row=>row.seed);
  assert.equal(plan.cases.length,68);
  assert.equal(bySeed.size,plan.cases.length);
  for(const fixture of plan.cases){
    assert(!seedSet.has(fixture.seed)&&!oldSeeds.has(fixture.seed),'Duplicate seed '+fixture.seed);
    seedSet.add(fixture.seed);
    const group=bySeed.get(fixture.seed);
    assert.equal(group?.length,8);
    for(const seat of seats){
      const games=group.filter(row=>row.seat===seat);
      assert.deepEqual(games.map(row=>row.arm).sort(),arms);
      assert(games.every(row=>row.lowFloor===games[0].lowFloor));
      assert(games.every(row=>JSON.stringify(row.startingHand)===JSON.stringify(games[0].startingHand)));
    }
    for(const row of group){
      assert.equal(row.id,fixture.id);
      assert.equal(row.style,fixture.style);
      assert.equal(row.opponentStyle,fixture.opponentStyle);
      assert.equal(row.cell,row.arm);
      assert.equal(row.key,sha(JSON.stringify([plan.planHash,row.id,row.seed,row.seat,row.cell])));
      assert(!keys.has(row.key),'Duplicate game key '+row.key);
      keys.add(row.key);
      assert([null,0,.5,1].includes(row.score));
      assert(Number.isFinite(row.cpuMicros)&&row.cpuMicros>0);
      assert(row.times.every(ms=>Number.isFinite(ms)&&ms>=0));
    }
  }
  return {rows,proof:{seedBase,planHash:plan.planHash,journalSha256:sha(bytes),
    newGames,reopened:reused,games:plan.jobs}};
});

// Interleave fixed panels for the equal-CPU comparison and then use
// complete matched seed groups within the common CPU cap.
const interleaved=runs[0].rows.flatMap((_,index)=>runs.map(run=>run.rows[index]));
const matchup=row=>row.style+'/'+row.opponentStyle;
const standard=interleaved.filter(row=>row.style!=='miracle');
const miracle=interleaved.filter(row=>row.style==='miracle');
assert.equal(standard.length,2048);
assert.equal(miracle.length,128);
const styles=Map.groupBy(standard,matchup);
assert.equal(styles.size,16);
assert([...styles.values()].every(rows=>rows.length===128));

function metrics(rows){
  return Object.fromEntries(arms.map(arm=>{
    const games=rows.filter(row=>row.arm===arm), scored=games.filter(row=>row.score!==null);
    const times=games.flatMap(row=>row.times).sort((a,b)=>a-b);
    return [arm,{games:games.length,completed:scored.length,capped:games.length-scored.length,
      score:sum(scored.map(row=>row.score)),cpuSeconds:sum(games.map(row=>row.cpuMicros))/1e6,
      p95Ms:times[Math.ceil(.95*times.length)-1],over50Ms:times.filter(ms=>ms>50).length,
      decisions:times.length,sampleCalls:sum(games.map(row=>row.sampleCalls)),
      firstDifferences:games.filter(row=>row.firstDifference).length}];
  }));
}
function bounded(values){
  const delta=mean(values),radius=Math.sqrt(2*Math.log(40)/values.length);
  return {groups:values.length,delta,interval:delta===null?null:[Math.max(-1,delta-radius),Math.min(1,delta+radius)]};
}
function pair(rows,next,reference,low=false){
  const matched=Map.groupBy(rows.filter(row=>row.arm===next||row.arm===reference),row=>row.seed);
  const values=[...matched.values()].flatMap(group=>{
    const differences=seats.flatMap(seat=>{
      const a=group.find(row=>row.seat===seat&&row.arm===next);
      const b=group.find(row=>row.seat===seat&&row.arm===reference);
      if(!a||!b||a.score===null||b.score===null||low&&(!a.lowFloor||!b.lowFloor))return [];
      return [a.score-b.score];
    });
    return differences.length>=(low?1:2)?[mean(differences)]:[];
  });
  return bounded(values);
}
const standardMetrics=metrics(standard);
const commonCpu=Math.min(...arms.map(arm=>sum(standard.filter(row=>row.arm===arm).map(row=>row.cpuMicros))));
const spent=new Map(arms.map(arm=>[arm,0]));
const cpuMatched=standard.filter(row=>{
  const cost=spent.get(row.arm)+row.cpuMicros;
  spent.set(row.arm,cost);
  return cost<=commonCpu;
});
const comparisons=Object.fromEntries(contrasts.map(([next,reference])=>[next+'-'+reference,{
  standard:pair(standard,next,reference),
  low:pair(standard,next,reference,true),
  equalCpu:pair(cpuMatched,next,reference),
  miracle:pair(miracle,next,reference),
  matchups:Object.fromEntries([...styles.entries()].map(([style,rows])=>[style,pair(rows,next,reference)])),
}]));
const gateFor=(name,arm)=>{
  const result=comparisons[name];
  const run=standardMetrics[arm];
  return {mainSample:result.standard.groups>=50,lowSample:result.low.groups>=30,
    scoreLowerAbove2pp:result.standard.interval!==null&&result.standard.interval[0]>.02,
    matchupSamples:Object.values(result.matchups).every(row=>row.groups>=16),
    matchupRegressions:Object.entries(result.matchups).filter(([,row])=>row.groups>=16&&row.delta<-.10).map(([style])=>style),
    completion:run.completed/run.games>=.98,
    latency:run.p95Ms<50&&run.p95Ms<=1.25*standardMetrics.A.p95Ms};
};
console.log(JSON.stringify({identity:commonIdentity,panels:runs.map(run=>run.proof),newGames:sum(runs.map(run=>run.proof.newGames)),
  previouslySavedGames:d417?0:runs[0].proof.reopened, reloadedAcrossRuns:sum(runs.map(run=>run.proof.reopened)),uniqueSeeds:seedSet.size,gameKeys:keys.size,
  standard:standardMetrics,miracle:metrics(miracle),commonCpuSeconds:commonCpu/1e6,comparisons,
  gates:{B:gateFor('B-A','B'),C:gateFor('C-A','C'),D:gateFor('D-A','D')}},null,2));
