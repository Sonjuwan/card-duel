import type {ComboTuning} from '../../packages/engine/src/bot-research-combo.ts';
import type {Parent} from './research-tuning.ts';
import type {Arm} from './research-match.ts';
import type {ComboKind} from './research-decks.ts';

export type Candidate = Exclude<Arm,'A'|'P'>;
export const candidates = ['B','C','D'] as const;
export const kinds = ['baseline','replay','extend','deck','cross','transfer','independent','tune','diagnose','confirm'] as const;
export type Kind = typeof kinds[number];
export const captions: Record<Kind,string> = {
  baseline:'A/B/C/D 공통 대진',replay:'실제 판단 장면 재생과 노출 대진',extend:'짝표본 보강',deck:'덱 변경 단독',
  cross:'덱과 판단 교차',transfer:'새 덱과 상성 전이',independent:'새 덱·시드 독립 심사',tune:'새 판단 후보 개발',
  diagnose:'콤보 불리한 시작 패 진단',confirm:'새 판단 후보 독립 심사',
};
const meanings: Record<Kind,string> = {
  baseline:'승인 카드풀의 A와 B/C/D를 동일 덱·상대에서 처음 측정합니다.',
  replay:'발동이 드문 장면을 재생하고 변화가 관측된 상성을 새 시드로 확인합니다.',
  extend:'기존 덱과 고정 상대에서 새 시드로 짝표본을 보강합니다.',
  deck:'A를 고정해 합법적으로 생성한 덱의 효과만 측정합니다.',
  cross:'동일 상대에서 기준 덱과 후보 덱에 기준 정책과 후보 정책을 교차합니다.',
  transfer:'상승과 퇴행이 발생한 유형에 새로운 생성 덱과 시드를 적용합니다.',
  independent:'개발에 사용하지 않은 덱·시드에서 사전에 고정한 기준을 적용합니다.',
  tune:'개발 근거에서 새 후보를 만듭니다.',diagnose:'행동이 달라진 콤보 후보의 부족한 불리한 시작 패 근거를 확인합니다.',
  confirm:'새 후보를 미사용 덱과 시드에서 독립 심사합니다.',
};
export const source = '79decbc · D025/D027/D396/D407/D409/D414/D421 · I263';
export type Estimate={pairs:number;delta:number|null;interval:[number,number]|null};
export type Evidence={
  candidate:Candidate; matchup:{name:string;score:Estimate;changed:number}[];
  overall:Estimate; low:Estimate; equalCpu:Estimate;
  opportunities:number; changed:number; observedGames:number; sampledGames:number;
  cpuRatio:number; proposedP95:number; baselineP95:number; completion:number;
};
export type Decision={kind:Kind;candidate:Candidate;reason:string;scope:string[];alternatives:{kind:Kind;reason:string}[];tuning?:ComboTuning;candidateHash?:string;generation?:number;parent?:Parent;problem?:keyof ComboTuning;expected?:string;
  diagnostic?:{study:string;combo:ComboKind;lowPairs:number;changed:number}};
export type Finding={kind:Kind;candidate:Candidate;evidence:Evidence[];deckEffect:Estimate|null};
export const gate=Object.freeze({minPairs:50,minLowPairs:30,minMatchupPairs:16,minLower:.02,maxRegression:.10,
  minCompletion:.98,maxCpuRatio:1.10,maxP95Ms:50,maxP95Ratio:1.25,familyAlpha:.05,independentCandidates:6});

export function judge(e:Evidence) {
  const enough=e.overall.pairs>=gate.minPairs&&e.low.pairs>=gate.minLowPairs
    && e.matchup.length===16&&e.matchup.every(m=>m.score.pairs>=gate.minMatchupPairs)
    && e.equalCpu.pairs>=gate.minPairs;
  const robust=(e.low.interval?.[0]??-1)>gate.minLower
    && (e.overall.delta??-1)>=0&&(e.equalCpu.delta??-1)>=0
    && e.matchup.every(m=>(m.score.delta??-1)>=-gate.maxRegression);
  const cost=e.cpuRatio<=gate.maxCpuRatio&&e.proposedP95<=gate.maxP95Ms
    && e.proposedP95<=e.baselineP95*gate.maxP95Ratio;
  if(!enough||e.completion<gate.minCompletion)return '미판정';
  return robust&&cost?'독립 승점·비용 기준 충족':'기각';
}

export function choose(last:Finding|undefined, history:Finding[]):Decision|null {
  const used=(kind:Kind,candidate:Candidate)=>history.some(item=>item.kind===kind&&item.candidate===candidate);
  function decision(kind:Kind,candidate:Candidate,reason:string,scope:string[]=[]):Decision {
    return {kind,candidate,reason,scope,alternatives:(['replay','extend','deck','cross','transfer','independent'] as Kind[])
      .filter(item=>item!==kind).map(item=>({kind:item,reason:used(item,candidate)?'이 후보의 해당 검사를 완료했습니다.':
        meanings[item]}))};
  }
  if(!last)return decision('baseline','B',meanings.baseline);
  // Development evidence is the only input for candidate selection. Once
  // sealed, a candidate cannot get another attempt in this environment.
  const input=last.kind==='independent'?history.filter(item=>item.kind!=='independent').at(-1):last;
  const development=[...history.filter(item=>item.kind!=='independent')];
  if(last.kind!=='independent'&&development.at(-1)!==last)development.push(last);
  const evidence=candidates.flatMap(candidate=>{
    const latest=development.findLast(result=>result.evidence.some(row=>row.candidate===candidate));
    return latest&&!used('independent',candidate)?latest.evidence.filter(row=>row.candidate===candidate):[];
  }).sort((a,b)=>(b.low.delta??b.overall.delta??-1)-(a.low.delta??a.overall.delta??-1)
      || candidates.indexOf(a.candidate)-candidates.indexOf(b.candidate));
  if(input?.kind==='deck'&&(input.deckEffect?.delta??0)>=.02&&!used('cross',input.candidate))
    return decision('cross',input.candidate,'A 고정 덱 대진에서 +2%p 이상의 덱 효과가 관측됐습니다. 판단 효과와 상호작용을 확인합니다.');
  for(const e of evidence){
    const c=e.candidate;
    const ranked=[...e.matchup].sort((a,b)=>b.changed-a.changed||b.score.pairs-a.score.pairs||a.name.localeCompare(b.name));
    const varied=[...e.matchup].sort((a,b)=>(a.score.delta??0)-(b.score.delta??0));
    const worst=varied[0],best=varied.at(-1);
    if(e.cpuRatio>gate.maxCpuRatio||e.proposedP95>gate.maxP95Ms
        ||(e.overall.delta??0)<=-.05||(worst?.score.pairs>=4&&(worst.score.delta??0)<-.15)){
      if(!used('deck',c))return decision('deck',c,'비용 초과 또는 관측된 퇴행으로 A를 유지하고 덱 효과만 확인합니다.');
      continue;
    }
    if(e.changed<=Math.max(1,e.observedGames*.03)&&!used('replay',c))
      return decision('replay',c,'행동 변화가 드물어 원장 속 공개 장면을 재생하고 노출을 다시 측정합니다.',ranked.slice(0,4).map(row=>row.name));
    if(best&&worst&&(best.score.delta??0)>=.08&&(worst.score.delta??0)<-.04&&!used('transfer',c))
      return decision('transfer',c,'상성에 따라 효과의 방향이 달라 새 덱에서 상승과 퇴행이 재현되는지 확인합니다.',
        [...new Set([...varied.slice(0,2),...varied.slice(-2)].map(row=>row.name))]);
    if((e.low.pairs<30||(e.low.interval?.[0]??-1)<=0)&&!used('extend',c))
      return decision('extend',c,'저점 짝표본이나 구간 근거가 부족합니다. 같은 덱에서 사용하지 않은 시드로 보강합니다.');
    if((e.low.delta??0)>=.02&&(e.overall.delta??0)>0&&e.changed>0&&!used('independent',c))
      return decision('independent',c,'저점과 전체의 개선 및 실제 행동 변화가 관측돼 고정 기준으로 독립 심사합니다.');
    if(!used('deck',c))return decision('deck',c,'정책의 개선 근거가 부족합니다. A를 유지한 채 덱 효과를 분리합니다.');
  }
  return null;
}
