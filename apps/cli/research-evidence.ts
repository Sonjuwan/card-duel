import type {runResearchMatch} from './research-match.ts';
import type {Candidate,Estimate,Evidence} from './research-planner.ts';
import {gate} from './research-planner.ts';

export type Match = ReturnType<typeof runResearchMatch> & {key:string;cell:string;cpuSpent:number;elapsedMs:number};
export type Batch = {seed:number;style:string;matches:Match[]};
const mean=(values:number[])=>values.length?values.reduce((sum,x)=>sum+x,0)/values.length:null;
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
const p95=(times:number[])=>times.sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1]??0;

export function compare(batches:Batch[],next:string,base:string,options:{low?:boolean;allowed?:Set<string>;sealed?:boolean}={}):Estimate {
  const values=batches.flatMap(({matches})=>{
    const paired=[0,1].flatMap(seat=>{
      const a=matches.find(m=>m.seat===seat&&m.cell===next);
      const b=matches.find(m=>m.seat===seat&&m.cell===base);
      if(!a||!b||a.score===null||b.score===null||options.low&&!(a.lowFloor&&b.lowFloor)
          ||options.allowed&&!(options.allowed.has(a.key)&&options.allowed.has(b.key)))return [];
      return [a.score-b.score];
    });
    const result=mean(paired);
    return result===null||(!options.low&&paired.length!==2)?[]:[result];
  });
  const pairs=values.length,delta=mean(values);
  if(delta===null)return {pairs,delta,interval:null};
  const alpha=options.sealed?gate.familyAlpha/gate.independentCandidates:gate.familyAlpha;
  const radius=Math.sqrt(2*Math.log(2/alpha)/pairs);
  return {pairs,delta,interval:[Math.max(-1,delta-radius),Math.min(1,delta+radius)]};
}

export function analyze(batches:Batch[],candidate:Candidate,next:string=candidate,base='A',sealed=false):Evidence {
  const all=batches.flatMap(batch=>batch.matches);
  const proposed=all.filter(row=>row.cell===next),reference=all.filter(row=>row.cell===base);
  const a=sum(reference.map(row=>row.cpuMicros)), b=sum(proposed.map(row=>row.cpuMicros));
  const cap=Math.min(a,b),allowed=new Set<string>();
  for(const group of [reference,proposed]){
    let cost=0;
    for(const row of group)if((cost+=row.cpuMicros)<=cap)allowed.add(row.key);
  }
  const changed=(matches:Match[])=>matches.filter(row=>row.cell===next&&row.firstDifference).length;
  return {candidate, overall:compare(batches,next,base,{sealed}), low:compare(batches,next,base,{low:true,sealed}),
    equalCpu:compare(batches,next,base,{allowed,sealed}),
    matchup:[...Map.groupBy(batches,group=>group.style)].map(([name,group])=>({name,
      score:compare(group,next,base,{sealed}),changed:changed(group.flatMap(row=>row.matches))})),
    opportunities:sum(proposed.map(row=>row.opportunities)),observedGames:proposed.length,changed:changed(proposed),
    sampledGames:proposed.filter(row=>row.sampleCalls>0).length,
    cpuRatio:a?b/a:1,proposedP95:p95(proposed.flatMap(row=>row.times)),baselineP95:p95(reference.flatMap(row=>row.times)),
    completion:(proposed.filter(row=>row.score!==null).length+reference.filter(row=>row.score!==null).length)
      /Math.max(1,proposed.length+reference.length)};
}
