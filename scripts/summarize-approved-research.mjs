import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const [folder]=process.argv.slice(2);
if(!folder)throw Error('Supply the local directory containing the completed research reports.');
const mean=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
function bounded(values){
  const delta=mean(values),radius=Math.sqrt(2*Math.log(40)/values.length);
  return {pairs:values.length,delta,interval:delta===null?null:[Math.max(-1,delta-radius),Math.min(1,delta+radius)]};
}
function lowFloor(report,next,reference,include){
  const pairs=Map.groupBy(report.matches.filter(row=>include(row)&&(row.arm===next||row.arm===reference)),row=>row.id);
  return bounded([...pairs.values()].flatMap(rows=>{
    const seats=Map.groupBy(rows,row=>row.seat);
    const deltas=[...seats.values()].flatMap(seat=>{
      if(seat.length!==2||seat.some(row=>row.score===null)||!seat.every(row=>row.lowFloor))return [];
      return [seat.find(row=>row.arm===next).score-seat.find(row=>row.arm===reference).score];
    });
    const delta=mean(deltas);
    return delta===null?[]:[delta];
  }));
}
const reports=['b-development','c-development','holdout','deck','cross','regions','inherited'].map(name=>{
  const bytes=readFileSync(join(folder,name+'.json'));
  const report=JSON.parse(bytes);
  assert.equal(report.matches.length,report.target);
  assert.equal(new Set(report.matches.map(row=>row.key)).size,report.target);
  const {identity,arms,comparisons,interaction,planHash,commonCpu}=report;
  const summary={name,identity,planHash,reportHash:createHash('sha256').update(bytes).digest('hex'),newGames:report.newGames,reused:report.reused,
    arms:Object.fromEntries(Object.entries(arms).map(([label,{lowFloor:low,...rest}])=>[label,{...rest,lowStarts:low.length,lowScore:mean(low)}])),
    comparisons,commonCpu,interaction};
  if(name==='holdout'){
    summary.comparisons=comparisons.map(contrast=>{
      const [next,reference]=contrast.comparison.split('-');
      const {low:_oldAggregate,...remaining}=contrast;
      return {...remaining,low:lowFloor(report,next,reference,row=>row.style!=='miracle'),
        miracle:contrast.matchups&&Object.fromEntries(Object.entries(contrast.matchups).filter(([key])=>key.startsWith('miracle/')))};
    });
  }
  if(name==='regions'){
    const tiers=['common','rare','epic','legendary'];
    const group=Map.groupBy(report.matches,row=>row.region);
    const cells=[...group.values()].map(rows=>{
      const avg=(rarity,seat)=>mean(rows.filter(row=>row.opponentStyle===rarity&&row.seat===seat&&row.score!==null).map(row=>row.score));
      return Object.fromEntries(tiers.map(tier=>[tier,mean([avg(tier,0),avg(tier,1)].filter(value=>value!==null))]));
    });
    summary.tiers=Object.fromEntries(tiers.map(tier=>[tier,{games:report.tiers[tier].games,
      regionMean:mean(cells.map(row=>row[tier]).filter(value=>value!==null)),
      pairedAgainstCommon:bounded(cells.flatMap(row=>row[tier]===null||row.common===null?[]:[row[tier]-row.common]))}]));
  }
  return summary;
});
console.log(JSON.stringify({reports,promotion:'unreviewed'},null,2));
