import assert from 'node:assert/strict';
import test from 'node:test';
import {chooseFloorDiagnostic,chooseTuning} from '../../cli/research-tuning.ts';
import type {TuningRecord} from '../../cli/research-tuning.ts';
import type {Evidence} from '../../cli/research-planner.ts';

const estimate={pairs:7,delta:-.05,interval:[-.4,.3] as [number,number]};
const evidence:Evidence={candidate:'B',overall:estimate,low:estimate,equalCpu:estimate,matchup:[],changed:5,
  opportunities:70,observedGames:24,sampledGames:0,cpuRatio:1,proposedP95:10,baselineP95:10,completion:1};

function observations(stats:{diedAfterHolding?:number;spentWithoutPurpose?:number}):TuningRecord{
  return {id:'study-0006',journalHash:'1'.repeat(64),kind:'baseline',candidate:'B',evidence:[evidence],deckEffect:null,
    decision:{kind:'baseline',candidate:'B',reason:'개발 기준선',scope:[],alternatives:[]},
    cohorts:{miracle:{fixtures:12,observations:{B:stats}}}};
}

test('opposite development observations generate different legal changes and exclude independent evidence',()=>{
  const survival=observations({diedAfterHolding:8}),preserve=observations({spentWithoutPurpose:12});
  assert.deepEqual(chooseTuning([survival],[])?.tuning,{survival:.7});
  assert.deepEqual(chooseTuning([preserve],[])?.tuning,{preserve:.55});
  assert.equal(chooseTuning([{...preserve,kind:'independent'}],[]),null);
  assert.deepEqual(chooseTuning([survival,{...preserve,kind:'independent'}],[])?.tuning,{survival:.7});
});

test('the old policy stays in place once there is no distinct evidenced adjustment',()=>{
  const base=observations({spentWithoutPurpose:12});
  let output=chooseTuning([base],[]);
  assert.equal(output?.problem,'preserve');
  const first:TuningRecord={...base,kind:'tune',decision:output!};
  output=chooseTuning([base,first],[first]);
  assert.equal(output?.problem,'fallback');
  assert.notEqual(output?.candidateHash,first.decision.candidateHash);
  assert.equal(output?.generation,2);
  const second:TuningRecord={...base,kind:'tune',decision:output!};
  assert.equal(chooseTuning([base,first,second],[first,second]),null);
});

test('a changed combo with neutral parent score and zero low openings gets one development diagnostic',()=>{
  const base=observations({spentWithoutPurpose:12});
  const source=chooseTuning([base],[])!;
  const trial:TuningRecord={...base,id:'study-0010',kind:'tune',decision:source,cohorts:{
    miracle:{fixtures:8,evidence:[{...evidence,changed:3}],parentComparison:{...estimate,delta:0},
      parentLow:{pairs:0,delta:null,interval:null}},
    'health-burst':{fixtures:8,evidence:[evidence],parentComparison:{...estimate,delta:-.2}},
  }};
  const decision=chooseFloorDiagnostic([trial])!;
  assert.equal(decision.kind,'diagnose');
  assert.deepEqual(decision.diagnostic,{study:'study-0010',combo:'miracle',lowPairs:0,changed:3});
  assert.equal(decision.candidateHash,source.candidateHash);
  assert.deepEqual(decision.tuning,source.tuning);
  const diagnostic={...trial,kind:decision.kind,decision};
  assert.equal(chooseFloorDiagnostic([trial,diagnostic]),null);
  assert.equal(chooseFloorDiagnostic([trial,{...diagnostic,kind:'confirm'}]),null);
  assert.equal(chooseFloorDiagnostic([{...trial,kind:'independent'}]),null);
  const healthy={...trial.cohorts!.miracle as object,parentLow:{...estimate,pairs:30}};
  assert.equal(chooseFloorDiagnostic([{...trial,cohorts:{miracle:healthy}}]),null);
});
