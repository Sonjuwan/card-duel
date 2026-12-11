import {hash} from './research-pool.ts';
import type {ComboTuning} from '../../packages/engine/src/bot-research-combo.ts';
import type {Match} from './research-evidence.ts';
import type {Decision,Estimate,Finding} from './research-planner.ts';
import {gate} from './research-planner.ts';

export type Parent={id:string;journal:string;hash?:string;tuning:ComboTuning;scene?:Match['firstDifference']};
export type TuningRecord=Finding & {id:string;journalHash:string;decision:Decision;firstChange?:Match['firstDifference']|null;
  parentChange?:Match['firstDifference']|null;cohorts?:Record<string,unknown>;contrasts?:Record<string,Estimate>};
type Observations={diedAfterHolding?:number;spentWithoutPurpose?:number;answeredDanger?:number;passedWithSurvival?:number};
type ComboCohort={fixtures:number;observations?:Record<string,Observations>;firstChange?:Match['firstDifference']};
const settings={
  survival:{increment:.7,reason:'생존 수를 쓰지 않고 패배한 공개 장면이 반복됐습니다.',expected:'즉시 위협을 해소하는 부품 사용을 더 높게 평가합니다.'},
  preserve:{increment:.55,reason:'연결이나 생존에 기여하지 않은 핵심 부품 사용이 반복됐습니다.',expected:'위험이 낮고 연결할 수 없을 때 보관 비용을 줄입니다.'},
  fallback:{increment:.55,reason:'낮은 시작 패와 초기 공개 판단 차이가 반복됐습니다.',expected:'연결 대신 가능한 저비용 하수인 전개의 가치를 높입니다.'},
} as const;
const knobs=Object.keys(settings) as (keyof typeof settings)[];
export const tuningLimit=knobs.length;
function score(report:TuningRecord,arm:string){
  const combos=Object.values(report.cohorts??{}) as ComboCohort[];
  const sum=(key:keyof Observations)=>combos.reduce((total,cohort)=>total+(cohort.observations?.[arm]?.[key]??0),0);
  const evidence=report.evidence.find(row=>row.candidate==='B');
  return {
    survival:sum('diedAfterHolding')*3+sum('passedWithSurvival')*2,
    preserve:sum('spentWithoutPurpose'),
    fallback:(evidence?.low.pairs??0)>=2&&(evidence?.low.delta??0)<=0
      ?Math.min(evidence?.changed??0,evidence?.low.pairs??0):0,
    scene:combos.find(row=>row.firstChange)?.firstChange??report.firstChange??undefined,
  };
}

export function chooseTuning(history:TuningRecord[], series:TuningRecord[]):Decision|null{
  const development=history.filter(row=>row.kind!=='independent'&&row.kind!=='confirm');
  const trials=series.filter(row=>row.kind==='tune');
  const confirmed=new Set(series.filter(row=>row.kind==='confirm').map(row=>row.decision.candidateHash));
  const parentGain=(row:TuningRecord)=>row.contrasts?.['ComboT−R']?.delta??0;
  const promising=trials.find(row=>!confirmed.has(row.decision.candidateHash)&&parentGain(row)>=.02&&row.parentChange
    && (row.contrasts?.['LowT−R']?.delta??0)>=.02&&row.evidence.some(e=>(e.overall.delta??-1)>=0&&e.cpuRatio<=gate.maxCpuRatio
      &&e.proposedP95<=gate.maxP95Ms&&e.matchup.every(m=>(m.score.delta??0)>=-.15)));
  if(promising)return {...promising.decision,kind:'confirm',reason:'개발에서 부모보다 승점과 저점이 올라 미사용 덱과 시드로 독립 심사합니다.'};
  if(trials.length>=tuningLimit)return null;
  const considered=new Set(trials.map(row=>row.decision.problem));
  const untested=(values:ReturnType<typeof score>)=>knobs.filter(key=>!considered.has(key)&&values[key]>=2);
  const source=development.findLast(row=>untested(score(row,row.kind==='tune'?'T':'B')).length>0);
  if(!source)return null;
  const acceptedParent=trials.findLast(row=>parentGain(row)>=.02&&row.evidence.some(e=>(e.overall.delta??-1)>=0&&(e.low.delta??-1)>=0));
  const parent:Parent={id:(acceptedParent??source).id,journal:(acceptedParent??source).journalHash,
    hash:acceptedParent?.decision.candidateHash,tuning:acceptedParent?.decision.tuning??{}};
  const observation=score(source,source.kind==='tune'?'T':'B');
  parent.scene=observation.scene;
  const available=untested(observation)
    .sort((a,b)=>observation[b]-observation[a]);
  if(!available.length)return null;
  const problem=available[0],change=settings[problem];
  const tuning={...parent.tuning,[problem]:change.increment};
  const candidateHash=hash(JSON.stringify(Object.entries(tuning).sort(([a],[b])=>a.localeCompare(b))));
  return {kind:'tune',candidate:'B',reason:change.reason+' 관측 '+observation[problem]+'건.',scope:[],alternatives:
    available.slice(1).map(key=>({kind:'tune',reason:settings[key].reason+' 관측 '+observation[key]+'건.'})),
    parent,candidateHash,tuning,problem,expected:change.expected,generation:trials.length+1};
}
