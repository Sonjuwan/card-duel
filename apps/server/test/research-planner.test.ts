import assert from 'node:assert/strict';
import {test} from 'node:test';
import {choose,judge} from '../../cli/research-planner.ts';
import type {Evidence,Finding} from '../../cli/research-planner.ts';

const estimate=(pairs:number,delta:number,low:number,high:number)=>({pairs,delta,interval:[low,high] as [number,number]});
function finding(evidence:Partial<Evidence>):Finding{
  return {kind:'baseline',candidate:'B',deckEffect:null,evidence:[{
    candidate:'B',overall:estimate(64,.05,-.03,.13),low:estimate(12,.04,-.10,.18),equalCpu:estimate(60,.04,-.04,.12),
    matchup:[],opportunities:752,changed:20,observedGames:128,sampledGames:0,
    cpuRatio:1.02,proposedP95:20,baselineP95:19,completion:1,...evidence,
  }]};
}
test('the same checkpoint with different completed evidence selects different actual experiment types',()=>{
  const rare=finding({changed:1}), sparse=finding({}), regression=finding({overall:estimate(64,-.12,-.22,-.02)});
  const transfer=finding({matchup:[
    {name:'aggression/legendary',score:estimate(5,.13,-.12,.42),changed:4},
    {name:'control/control',score:estimate(4,-.08,-.24,.12),changed:4},
  ]});
  const promising=finding({low:estimate(120,.08,.03,.13)});
  assert.deepEqual([rare,sparse,regression,transfer,promising].map(report=>choose(report,[report])?.kind),
    ['replay','extend','deck','transfer','independent']);
  assert.equal(judge(sparse.evidence[0]),'미판정');
  const full={...promising.evidence[0],matchup:Array.from({length:16},(_,i)=>({name:String(i),changed:4,score:estimate(16,.04,-.03,.12)}))};
  assert.equal(judge(full),'독립 승점·비용 기준 충족');
  assert.equal(judge({...full,cpuRatio:1.3}),'기각');
  assert.equal(judge({...full,matchup:[{...full.matchup[0],score:estimate(16,-.11,-.20,-.02)},...full.matchup.slice(1)]}),'기각');
  const sealed={...promising,kind:'independent' as const};
  assert.equal(choose(sealed,[promising,sealed]),null);
});
