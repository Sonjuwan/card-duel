import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

const [checkpoint]=process.argv.slice(2);
if(!checkpoint)throw Error('Supply the completed attribution journal.');
assert(!existsSync(checkpoint+'.lock'));
const plan=JSON.parse(readFileSync(checkpoint+'.plan.json'));
const journal=readFileSync(checkpoint);
const rows=journal.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
const bySeed=Map.groupBy(rows,row=>row.seed);
const arms=['A','B','M','U'];
assert.equal(journal.at(-1),10);
assert.equal(plan.identity.phase,'split-use');
assert.equal(plan.identity.seedBase,19730543);
assert.equal(plan.jobs,544);
assert.equal(rows.length,544);
assert.equal(bySeed.size,68);
assert.equal(new Set(rows.map(row=>row.key)).size,544);
const fixtures=new Map(plan.cases.map(fixture=>[fixture.seed,fixture]));
const groups=[...bySeed.entries()].map(([seed,block])=>{
  const fixture=fixtures.get(seed);
  assert(fixture);
  assert(block.every(row=>row.id===fixture.id&&row.style===fixture.style));
  const seats=Map.groupBy(block,row=>row.seat);
  assert.deepEqual([...seats.keys()].sort(),[0,1]);
  return {style:fixture.style,seats:[...seats.values()].map(positions=>{
    assert.deepEqual(positions.map(row=>row.arm).sort(),arms);
    assert(positions.every(row=>row.lowFloor===positions[0].lowFloor));
    assert(positions.every(row=>JSON.stringify(row.startingHand)===JSON.stringify(positions[0].startingHand)));
    return Object.fromEntries(positions.map(row=>[row.arm,row]));
  })};
});
const contrasts={
  'M-A':{M:1,A:-1},
  'U-A':{U:1,A:-1},
  'B-M':{B:1,M:-1},
  'B-U':{B:1,U:-1},
  'B-A':{B:1,A:-1},
  'interaction':{B:1,M:-1,U:-1,A:1},
};
const mean=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
function summarize(source,weights,low){
  const entry=Object.entries(weights);
  const values=source.flatMap(({seats})=>{
    const deltas=seats.filter(seat=>entry.every(([arm])=>seat[arm].score!==null&&(!low||seat[arm].lowFloor)))
      .map(seat=>entry.reduce((sum,[arm,weight])=>sum+seat[arm].score*weight,0));
    return deltas.length>=(low?1:2)?[mean(deltas)]:[];
  });
  const range=entry.length/2;
  const center=mean(values);
  const radius=range*Math.sqrt(2*Math.log(40)/values.length);
  return {valid:values.length,mean:center,
    interval:center===null?null:[Math.max(-range,center-radius),Math.min(range,center+radius)]};
}
const standard=groups.filter(group=>group.style!=='miracle');
const miracle=groups.filter(group=>group.style==='miracle');
assert.equal(standard.length,64);
assert.equal(miracle.length,4);
const policy=Object.fromEntries(arms.map(arm=>{
  const games=rows.filter(row=>row.arm===arm),completed=games.filter(row=>row.score!==null);
  return [arm,{games:games.length,completed:completed.length,points:completed.reduce((sum,row)=>sum+row.score,0),
    cpuSeconds:games.reduce((sum,row)=>sum+row.cpuMicros,0)/1e6,drawCalls:games.reduce((sum,row)=>sum+row.sampleCalls,0)}];
}));
assert(arms.every(arm=>policy[arm].drawCalls===0));
console.log(JSON.stringify({planHash:plan.planHash,seedBase:plan.identity.seedBase,
  journalSha256:createHash('sha256').update(journal).digest('hex'),policy,
  comparisons:Object.fromEntries(Object.entries(contrasts).map(([name,weights])=>[name,{
    standard:summarize(standard,weights,false),low:summarize(standard,weights,true),miracle:summarize(miracle,weights,false),
  }]))},null,2));
