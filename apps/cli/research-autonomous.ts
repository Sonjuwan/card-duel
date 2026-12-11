import {standardDeck,standardStyles,comboDeck,comboKinds} from './research-decks.ts';
import {defaultBudget,elapsedBudget,validateBudget} from './research-budget.mjs';
import type {Budget} from './research-budget.mjs';
import {randomInt} from 'node:crypto';
import {closeSync,existsSync,mkdirSync,openSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setImmediate} from 'node:timers/promises';
import {cardRoles} from '../../packages/engine/src/deck-strategies.ts';
import {maxCardCopies} from '../../packages/engine/src/rules.ts';
import type {Deck,HeroClass} from '../../packages/engine/src/index.ts';
import {checkResearchDeck,hash,readPool,rulesHash} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';
import {hasComboLowOpening,runResearchMatch,settings} from './research-match.ts';
import type {Arm} from './research-match.ts';
import {analyze,compare} from './research-evidence.ts';
import type {Batch,Match} from './research-evidence.ts';
import {atomic,isOfficialPoolTransition,selectPool} from './research-session.ts';
import {chooseFloorDiagnostic,chooseTuning} from './research-tuning.ts';
import {candidates,captions,choose,gate,judge,source} from './research-planner.ts';
import type {Decision,Estimate,Finding} from './research-planner.ts';

const read=<T>(path:string):T=>JSON.parse(readFileSync(path,'utf8'));
const allStyles=standardStyles;
const homeHeroes=['hunter','druid','priest','warlock'] as const;
const awayHeroes=['rogue','paladin','warrior','mage'] as const;
const transposedHeroes=['shaman','hunter','mage','druid'] as const;
const scienceVersion=3;
// 1.4.0 adds official pool selection without changing the existing v3 games or plan format.
const compatibleV130='a4098278d5d95b2cfd724b07f8a7e573f15a875c6933a9f90d17e80f5d41d996';
// 1.4.2 keeps the same match behavior and checkpoint keys for frozen 1.4.1 plans.
const compatibleV141='505e718975eae477a0438e3d468adc88d0f43b9a6568d3f5480bb980dd4825df';
const density={baseline:1,replay:2,extend:4,deck:2,cross:2,transfer:4,independent:16,tune:1,diagnose:8,confirm:16};
const forecastMicros=2_000_000; // Conservative allowance, actual use governs stopping.
const gameVersion='v0.411.0';
export {defaultBudget};
type Fixture={seed:number;style:string;combo?:'spell-chain'|'health-conversion';deck:Deck;opponent:Deck;variant?:Deck};
type Plan={version:number;id:string;parentId:string|null;source:string;hash:string;decision:Decision;createdAt:string;
  pool:{id:string;catalogHash:string;rosterHash:string;rulesHash:string;policyHash:string}; fixture:Fixture[];
  cells:{cell:string;arm:Arm;useVariant:boolean}[];mode:'development'|'independent';baseline:'A';opponent:'A';
  settings:typeof settings;gate:typeof gate;stopConditions:readonly string[];expectedGames:number;expectedCpuMicros:number;
  startBudget:Budget;programVersion?:string;cardVersion?:string;runnerHash?:string;rulesVersion?:string;officialPoolSource?:string;previousJournal?:string; replay?:{parent:string;game:number};};
type Summary=Finding & {id:string;parentId:string|null;planHash:string;journalHash:string;endedAt:string;startedAt:string;
  decision:Decision;newGames:number;reused:number;cpuMicros:number;elapsedMs:number;verdict:string;policy:'A';
  parentChange?:Match['firstDifference']|null;firstChange:Match['firstDifference']|null;cohorts:Record<string,unknown>;contrasts:Record<string,Estimate>;crossInteraction:number|null;replay:unknown;};
type Campaign={seedRoot:number;legacyPool?:string;legacyCount?:number;version:number;pool:Plan['pool'];runner:string};
const threadCpu=(start:NodeJS.CpuUsage)=>{const used=process.threadCpuUsage(start);return used.user+used.system;};
const poolIdentity=(pool:ResearchPool)=>({id:pool.id,catalogHash:pool.info.catalogHash,rosterHash:pool.info.rosterHash,
  rulesHash:pool.info.rulesHash,policyHash:pool.info.policyHash});
function runnerIdentity(){
  const names=['research-match.ts','research-planner.ts','research-evidence.ts','research-autonomous.ts','research-pool.ts','research-decks.ts','research-budget.mjs','research-tuning.ts'];
  return hash(Buffer.concat(names.map(name=>readFileSync(new URL(name,import.meta.url)))));
}
function matchingCampaign(campaign:Campaign,pool:ResearchPool,runner=runnerIdentity()){
  return campaign.version===scienceVersion&&[runner,compatibleV130,compatibleV141].includes(campaign.runner)
    &&JSON.stringify(campaign.pool)===JSON.stringify(poolIdentity(pool));
}
function savedFolder(root:string,id:string){return join(root,'environments',id);}
function workFolder(root:string,id:string){return join(savedFolder(root,id),'autonomous-v3');}
function paths(root:string,id:string){
  const folder=savedFolder(root,id);
  return {catalog:join(folder,'catalog.json'),roster:join(folder,'roster.json')};
}
function pickFixtures(pool:ResearchPool,campaign:Campaign,index:number,decision:Decision,parents:Plan[],ready:Deck[]){
  const repeat=density[decision.kind];
  const reuse=decision.kind==='extend'||decision.kind==='replay';
  const sealed=decision.kind==='independent'||decision.kind==='confirm';
  const fresh=decision.kind==='transfer'||sealed;
  const prior=parents.flatMap(p=>p.fixture);
  const deckCode=(deck:Deck)=>hash(JSON.stringify([deck.heroClass,[...deck.cards].sort()]));
  const possibleDecks=new Set(prior.flatMap(f=>[f.deck,f.opponent,f.variant].flatMap(deck=>deck?[deckCode(deck)]:[])));
  const allowed=(deck:Deck,exclude?:Deck)=>!(exclude&&deckCode(deck)===deckCode(exclude))&&
    (!sealed||!possibleDecks.has(deckCode(deck)));
  const roles=new Map<string,ReturnType<typeof cardRoles>>();
  function role(id:string){
    let value=roles.get(id);
    if(!value){value=cardRoles(pool.catalog[id],pool.catalog);roles.set(id,value);}
    return Object.values(value);
  }
  function deck(hero:HeroClass,style:typeof standardStyles[number],seed:number,exclude?:Deck){
    const generated=standardDeck(pool,hero,style,seed);
    if(allowed(generated,exclude))return generated;
    // Some archetypes, including the legendary library, use a fixed list.
    // Change one legal slot while preferring the same curve and card role.
    const original=exclude??generated;
    const counts=new Map([...Map.groupBy(original.cards,id=>id)].map(([id,ids])=>[id,ids.length]));
    const choices=pool.cards.filter(card=>pool.active.has(card.id)&&(card.class===hero||card.class==='neutral')
      &&(counts.get(card.id)??0)<maxCardCopies(card));
    const alternatives=original.cards.flatMap((id,slot)=>{
      const old=pool.catalog[id],before=role(id);
      return choices.filter(card=>card.kind===old.kind&&card.id!==id).map(card=>({slot,id:card.id,
        rank:Math.abs(card.cost-old.cost)*3+Number(card.rarity!==old.rarity)
          +role(card.id).reduce((sum,value,i)=>sum+Math.abs(value-before[i]),0)}));
    }).sort((a,b)=>a.rank-b.rank||a.slot-b.slot||a.id.localeCompare(b.id));
    for(const edit of alternatives){
      const candidate={heroClass:hero,cards:original.cards.with(edit.slot,edit.id)};
      if(!allowed(candidate,exclude))continue;
      try{checkResearchDeck(pool,candidate);return candidate;}catch{ /* Consider the next legal slot. */ }
    }
    throw Error('승인 카드풀에 비교할 수 있는 다른 합법 덱이 없습니다.');
  }
  const seedAt=(offset:number)=>((campaign.seedRoot+Math.imul(index*16384+offset+1,2654435761))>>>0);
  const fixtures:Fixture[]=decision.diagnostic?[]:allStyles.flatMap((style,i)=>allStyles.flatMap((enemy,j)=>{
    const name=style+'/'+enemy;
    if(decision.scope.length&&!decision.scope.includes(name))return [];
    const earlier=reuse?parents.findLast(p=>p.mode==='development'&&p.fixture.some(f=>f.style===name))?.fixture.find(f=>f.style===name)
      :decision.kind==='cross'?parents.findLast(p=>p.decision.kind==='deck'&&p.decision.candidate===decision.candidate)?.fixture.find(f=>f.style===name)
      :undefined;
    const family=fresh?transposedHeroes:homeHeroes;
    const original=earlier?.deck??deck(family[i],style,seedAt(i*37+1000));
    const opponent=earlier?.opponent??deck(fresh?transposedHeroes[j]:j===3?'druid':awayHeroes[j],enemy,seedAt(j*41+2000));
    const variant=decision.kind==='deck'||decision.kind==='cross'
      ?earlier?.variant??deck(original.heroClass,style,seedAt(i*137+3000),original):undefined;
    return Array.from({length:repeat},(_,n)=>({style:name,seed:seedAt((i*4+j)*1024+n),deck:original,opponent,variant}));
  }));
  if(decision.kind==='baseline'||sealed||decision.kind==='tune'){
    for(const [k,kind] of comboKinds.entries()){
      let own=comboDeck(pool,kind,seedAt(10100+k));
      if(sealed){
        for(let i=1;i<=64&&possibleDecks.has(deckCode(own));i++)own=comboDeck(pool,kind,seedAt(11100+k*64+i));
        if(possibleDecks.has(deckCode(own)))throw Error('개발과 다른 승인 콤보덱을 구성하지 못했습니다.');
      }
      for(const [j,style] of allStyles.entries()){
        const opponent=deck(fresh?transposedHeroes[j]:j===3?'druid':awayHeroes[j],style,seedAt(j*41+2000));
        const repetitions=sealed?repeat:2;
        for(let n=0;n<repetitions;n++)fixtures.push({style:kind+'/'+style,seed:seedAt((k*4+j)*1024+64+n),
          deck:own,opponent,combo:k===0?'spell-chain':'health-conversion',variant:undefined});
      }
    }
  }
  if(decision.diagnostic){
    const {study,combo}=decision.diagnostic;
    const original=parents.find(plan=>plan.id===study&&plan.decision.candidateHash===decision.candidateHash);
    if(!original)throw Error('불리한 시작 패 집단의 원래 개발 계획을 찾을 수 없습니다.');
    for(const [j,style] of allStyles.entries()){
      const origin=original.fixture.find(f=>f.style===combo+'/'+style&&f.combo);
      if(!origin?.combo)continue;
      for(let i=0,count=0;i<512&&count<repeat;i++){
        const seed=seedAt(8192+j*512+i);
        if(hasComboLowOpening(pool,seed,origin.deck,origin.opponent,origin.combo)){
          fixtures.push({...origin,seed});
          count++;
        }
      }
    }
  }
  if(decision.kind==='baseline'&&ready.length>=2)fixtures.push({style:'inherited',seed:seedAt(31),
    deck:ready[0],opponent:ready[1],variant:undefined});
  const oldSeeds=new Set(prior.map(row=>row.seed));
  if(new Set(fixtures.map(row=>row.seed)).size!==fixtures.length||fixtures.some(row=>oldSeeds.has(row.seed)))
    throw Error('기존 실험과 새 대진 시드가 겹칩니다.');
  return fixtures;
}
function plansIn(work:string):Plan[]{
  if(!existsSync(work))return [];
  return readdirSync(work).filter(name=>/^study-\d{4,}$/.test(name)&&existsSync(join(work,name,'plan.json'))).sort()
    .map(name=>{
      const plan=read<Plan>(join(work,name,'plan.json'));
      const {hash:stored,...frozen}=plan;
      if(plan.id!==name||hash(JSON.stringify(frozen))!==stored)throw Error('실험 동결 해시가 다릅니다.');
      return plan;
    });
}
function namedCells(decision:Decision):Plan['cells']{
  if(decision.kind==='tune'||decision.kind==='diagnose'||decision.kind==='confirm')return [{cell:'A',arm:'A',useVariant:false},
    {cell:'R',arm:'B',useVariant:false},{cell:'T',arm:'B',useVariant:false}];
  if(decision.kind==='deck')return [{cell:'S00',arm:'A',useVariant:false},{cell:'S10',arm:'A',useVariant:true}];
  if(decision.kind==='cross')return [
    {cell:'S00',arm:'A',useVariant:false},{cell:'S10',arm:'A',useVariant:true},
    {cell:'S01',arm:decision.candidate,useVariant:false},{cell:'S11',arm:decision.candidate,useVariant:true}];
  return (decision.kind==='baseline'?['A',...candidates]:['A',decision.candidate]).map(arm=>({cell:arm,arm:arm as Arm,useVariant:false}));
}
function jobsFor(plan:Plan){
  return plan.fixture.flatMap((fixture,group)=>([0,1] as const).flatMap(seat=>plan.cells.map((_,i)=>{
    const cell=plan.cells[(i+seat+(fixture.seed%plan.cells.length))%plan.cells.length];
    return {fixture,group,seat,...cell,key:hash(JSON.stringify([plan.hash,fixture.seed,seat,cell.cell]))};
  })));
}
type Job=ReturnType<typeof jobsFor>[number];
function researchGame(pool:ResearchPool,plan:Plan,job:Job){
  const deck=job.useVariant?job.fixture.variant!:job.fixture.deck;
  const tuning=job.cell==='T'?plan.decision.tuning:job.cell==='R'?plan.decision.parent?.tuning:undefined;
  const reference=job.cell==='T'?plan.decision.parent?.tuning:undefined;
  return runResearchMatch(pool,job.fixture.seed,deck,job.fixture.opponent,job.seat,job.arm,undefined,true,job.fixture.combo,tuning,reference);
}
const gameName=(i:number)=>String(i).padStart(6,'0')+'.json';
function gameRows(folder:string,jobs:Job[]){
  const names=readdirSync(folder).filter(name=>/^\d{6}\.json$/.test(name)).sort();
  return names.map((name,index)=>{
    const row=read<Match>(join(folder,name));
    const job=jobs[index];
    if(name!==gameName(index)||!job||row.key!==job.key||row.seed!==job.fixture.seed||row.arm!==job.arm||row.seat!==job.seat||row.cell!==job.cell)
      throw Error('이미 저장한 경기 키 또는 순서가 다릅니다.');
    return row;
  });
}
const journalHash=(rows:Match[])=>hash(rows.map(row=>JSON.stringify(row)+'\n').join(''));
const sum=(numbers:number[])=>numbers.reduce((a,b)=>a+b,0);
const progressFile=(work:string)=>join(work,'progress.json');

function summarize(plan:Plan,rows:Match[],reused:number,extra:unknown):Summary{
  const jobs=jobsFor(plan),batches:(Batch&{combo?:Fixture['combo']})[]=plan.fixture.map(({style,seed,combo})=>({seed,style,combo,matches:[]}));
  rows.forEach((row,index)=>batches[jobs[index].group].matches.push(row));
  const sealed=plan.mode==='independent';
  const tuned=plan.decision.kind==='tune'||plan.decision.kind==='diagnose'||plan.decision.kind==='confirm';
  const comparable=batches.filter(batch=>batch.style!=='inherited'&&!batch.combo);
  const cohorts=Object.fromEntries(comboKinds.flatMap(kind=>{
    const group=batches.filter(batch=>batch.style.startsWith(kind+'/'));
    if(!group.length)return [];
    return [[kind,{fixtures:group.length,verdict:'미판정',
      evidence:plan.cells.filter(cell=>tuned?cell.cell==='T':cell.arm!=='A'&&cell.arm!=='P').map(cell=>analyze(group,cell.arm as 'B'|'C'|'D',cell.cell,'A',sealed)),
      ...(tuned?{parentComparison:compare(group,'T','R',{sealed}),parentLow:compare(group,'T','R',{sealed,low:true})}:{}),
      observations:Object.fromEntries([...Map.groupBy(group.flatMap(batch=>batch.matches),m=>tuned?m.cell:m.arm)].map(([arm,matches])=>[arm,{
        spentWithoutPurpose:sum(matches.map(m=>m.combo?.spentWithoutPurpose??0)),
        answeredDanger:sum(matches.map(m=>m.combo?.answeredDanger??0)),
        passedWithSurvival:sum(matches.map(m=>m.combo?.passedWithSurvival??0)),
        diedAfterHolding:sum(matches.map(m=>m.combo?.diedAfterHolding??0))}])),
      firstChange:group.flatMap(batch=>batch.matches).find(row=>(!tuned||row.cell==='T')&&row.firstDifference)?.firstDifference??null}]];
  }));
  const cross=plan.decision.kind==='cross';
  const evaluations=plan.decision.kind==='baseline'?candidates:[plan.decision.candidate];
  const evidence=plan.decision.diagnostic||plan.decision.kind==='deck'?[]:tuned?[analyze(comparable,'B','T','A',sealed)]
    :evaluations.map(c=>analyze(comparable,c,cross?'S01':c,cross?'S00':'A',sealed));
  const deckEffect=plan.decision.kind==='deck'||cross?compare(comparable,'S10','S00'):null;
  const crossGroups=cross?comparable.map(batch=>({...batch,matches:batch.matches.map(row=>{
    const other=batch.matches.find(m=>m.seat===row.seat&&m.cell===(row.cell==='S11'?'S10':'S00'));
    return row.cell==='S11'||row.cell==='S01'?{...row,score:row.score===null||other?.score==null?null:(row.score-other.score+1)/2}:row;
  })})):null;
  const interaction=crossGroups?compare(crossGroups,'S11','S01').delta:null;
  const requested=tuned?[['T','A'],['T','R'],['R','A']]:plan.decision.kind==='baseline'?[['B','A'],['C','A'],['D','A'],['D','B'],['D','C']]
    :cross?[['S01','S00'],['S10','S00'],['S11','S10'],['S11','S01']]
    :plan.decision.kind==='deck'?[['S10','S00']]:[[plan.decision.candidate,'A']];
  const contrasts=Object.fromEntries(requested.map(([candidate,baseline])=>[
    candidate+'−'+baseline,compare(tuned?batches:comparable,candidate,baseline,{sealed})]));
  const comboBatches=batches.filter(batch=>batch.combo);
  if(tuned&&comboBatches.length){
    contrasts['ComboT−R']=compare(comboBatches,'T','R',{sealed});
    contrasts['LowT−R']=compare(comboBatches,'T','R',{sealed,low:true});
  }
  let verdict=sealed?judge(evidence[0]):plan.decision.diagnostic?'저점 개발 진단 · 기준 A 유지':'미판정 · 기준 A 유지';
  if(sealed&&tuned){
    const low=contrasts['LowT−R'];
    const groupCosts=Object.values(cohorts).flatMap(group=>group.evidence);
    if((low?.pairs??0)<gate.minLowPairs)verdict='미판정';
    else if((low.interval?.[0]??-1)<=gate.minLower||(contrasts['ComboT−R']?.delta??-1)<0
        ||groupCosts.some(e=>e.cpuRatio>gate.maxCpuRatio||e.proposedP95>gate.maxP95Ms))verdict='기각';
  }
  return {kind:plan.decision.kind,candidate:plan.decision.candidate,id:plan.id,parentId:plan.parentId,planHash:plan.hash,
    journalHash:journalHash(rows),startedAt:plan.createdAt,endedAt:new Date().toISOString(),decision:plan.decision,newGames:rows.length-reused,reused,
    cpuMicros:sum(rows.map(row=>row.cpuSpent)),elapsedMs:sum(rows.map(row=>row.elapsedMs)),verdict,policy:'A',evidence,deckEffect,
    parentChange:tuned?rows.find(row=>row.cell==='T'&&row.firstDifference)?.firstDifference??null:undefined,
    firstChange:rows.find((row,i)=>!jobs[i].fixture.combo&&row.firstDifference)?.firstDifference??null,cohorts,contrasts,crossInteraction:interaction===null?null:interaction*2,replay:extra};
}
function validatedReports(work:string,plans:Plan[]){
  const reports=plans.flatMap(plan=>existsSync(join(work,plan.id,'result.json'))?[read<Summary>(join(work,plan.id,'result.json'))]:[]);
  if(reports.some((report,index)=>report.id!==plans[index]?.id||report.planHash!==plans[index].hash))
    throw Error('완료 결과와 동결 계획의 순서가 다릅니다.');
  return reports;
}
function previousCampaign(root:string,preferred?:string){
  const home=join(root,'environments');
  if(!existsSync(home))return;
  const candidates=readdirSync(home).filter(id=>/^[a-f0-9]{64}$/.test(id)).map(id=>{
    const work=join(home,id,'autonomous-v2'),plans=plansIn(work),reports=validatedReports(work,plans);
    return {id,work,plans,reports};
  }).filter(entry=>entry.reports.length&&(!preferred||entry.id===preferred));
  candidates.sort((a,b)=>b.reports.at(-1)!.endedAt.localeCompare(a.reports.at(-1)!.endedAt));
  return candidates[0];
}
function inheritDevelopment(legacy:ReturnType<typeof previousCampaign>){
  if(!legacy)return [];
  return legacy.reports.filter(row=>row.kind!=='independent').map(row=>{
    const plan=legacy.plans.find(p=>p.id===row.id)!;
    const rows=gameRows(join(legacy.work,plan.id,'games'),jobsFor(plan));
    if(rows.length!==plan.expectedGames||journalHash(rows)!==row.journalHash)
      throw Error('상속할 개발 원장 해시 또는 경기 수가 다릅니다.');
    return row;
  });
}
function nextDecision(results:Summary[],inherited:Summary[]){
  const standard=results.filter(row=>!row.decision.candidateHash);
  const nextStandard=standard.length||!inherited.length?choose(standard.at(-1),standard):null;
  const nextTuning=chooseTuning([...inherited,...results],results);
  const preferTuning=inherited.length||results.some(row=>row.kind==='tune');
  return (preferTuning?nextTuning??nextStandard:nextStandard??nextTuning)??chooseFloorDiagnostic(results);
}
export function canResumeAutonomous(root:string){
  const pointer=join(root,'active-pool.json');
  if(!existsSync(pointer))return false;
  const {id}=read<{id:string}>(pointer), config=join(workFolder(root,id),'campaign.json');
  if(!existsSync(config))return false;
  const campaign=read<Campaign>(config);
  const pool=readPool(paths(root,id));
  return matchingCampaign(campaign,pool);
}
export function autonomousStatus(root:string){
  const pointer=join(root,'active-pool.json');
  if(!existsSync(pointer))return {program:readPool().info.programVersion,approved:readPool().info,state:'준비',history:[],standardStyles};
  const {id}=read<{id:string}>(pointer),work=workFolder(root,id);
  const info=read<{info:ResearchPool['info']}>(join(savedFolder(root,id),'environment.json')).info;
  const progress=existsSync(progressFile(work))?read<Record<string,unknown>>(progressFile(work)):undefined;
  const history=plansIn(work).flatMap(plan=>existsSync(join(work,plan.id,'result.json'))?[read<Summary>(join(work,plan.id,'result.json'))]:[]);
  const latest=history.at(-1);
  const locked=existsSync(join(root,'research.lock'));
  const state=(!locked&&progress?.state==='실행 중')?'저장 후 재개 대기':progress?.state??'준비';
  return {program:readPool().info.programVersion,approved:info,active:id,gameVersion,standardStyles,state,running:locked,progress,
    requiresCardSync:info.rulesHash!==rulesHash,
    latest,history,canResume:canResumeAutonomous(root),previousLedger:existsSync(join(savedFolder(root,id),'autonomous','campaign.json'))||!!previousCampaign(root),next:progress?.state==='완료'?null:progress?.next};
}

export async function runAutonomous(root:string,budget:Budget=defaultBudget){
  validateBudget(budget,{resume:true});
  mkdirSync(root,{recursive:true});
  const lock=join(root,'research.lock'),stop=join(root,'stop.flag'),lease=openSync(lock,'wx');
  const requestStop=()=>writeFileSync(stop,'stop\n',{flush:true});
  process.once('SIGTERM',requestStop);process.once('SIGINT',requestStop);
  try{
    writeFileSync(lease,String(process.pid),{flush:true});
    if(existsSync(stop))unlinkSync(stop);
    const bundled=readPool(),pointer=join(root,'active-pool.json');
    const previous=existsSync(pointer)?read<{id:string}>(pointer).id:undefined;
    const selected=previous?readPool(paths(root,previous)):bundled;
    if(previous&&selected.id!==previous)
      throw Error('기존 대진과 전투 규칙이 다릅니다. [최신 정식 카드 동기화]로 전환하거나 원래 연구기 버전에서 대진을 이어가세요.');
    const pool=selected;
    if(pool.info.activeCards!==403)throw Error('이 실행기는 승인 403종 연구 환경에서 실행됩니다.');
    const saved=selectPool(root,pool,undefined,undefined,true);
    const ready=Object.values(saved.decks).filter(item=>item.state==='ready').map(item=>item.deck);
    const work=workFolder(root,pool.id);
    mkdirSync(work,{recursive:true});
    const config=join(work,'campaign.json'),runner=runnerIdentity();
    if(!existsSync(config)){
      const legacy=isOfficialPoolTransition(saved.source)?undefined:previousCampaign(root);
      atomic(config,{version:scienceVersion,pool:poolIdentity(pool),seedRoot:randomInt(1,0x100000000),runner,
        ...(legacy?{legacyPool:legacy.id,legacyCount:legacy.reports.length}:{})} satisfies Campaign);
    }
    const campaign=read<Campaign>(config);
    if(!matchingCampaign(campaign,pool,runner))
      throw Error('실험 코드가 달라졌습니다. 원장을 이어가려면 이전 프로그램으로 돌아가세요.');
    const start=performance.now(),cpu=process.threadCpuUsage();
    const legacy=campaign.legacyPool?previousCampaign(root,campaign.legacyPool):undefined;
    const inherited=inheritDevelopment(legacy?{...legacy,reports:legacy.reports.slice(0,campaign.legacyCount)}:undefined);
    const reservedPlans=legacy?.plans??[];
    let completed=0;
    const remaining=()=>elapsedBudget(budget,performance.now()-start,threadCpu(cpu),completed,existsSync(stop));
    const stopReason=()=>remaining().reason;
    for(;;){
      const plans=plansIn(work);
      const reports=validatedReports(work,plans);
      const parent=reports.at(-1);
      let plan=plans[reports.length];
      const next=plan?.decision??nextDecision(reports,inherited);
      const reason=stopReason();
      if(reason||!next){
        atomic(progressFile(work),{state:reason?'저장됨':'완료',workerProgram:pool.info.programVersion,reason:reason??'완료한 개발 결과에서 행동 변화와 손익을 확인했습니다. 현재 비교할 새 판단이나 추가 진단 근거가 없습니다. 연구 기준 A를 유지합니다.',
          policy:'A',completed,next,remaining:remaining(),current:plan?.id,latest:parent?.id,
          ...(plan?{stored:readdirSync(join(work,plan.id,'games')).filter(n=>/^\d{6}\.json$/.test(n)).length,total:plan.expectedGames}:{})});
        return;
      }
      if(!plan){
        const fixture=pickFixtures(pool,campaign,plans.length,next,[...reservedPlans,...plans],ready);
        const cells=namedCells(next),id='study-'+String((campaign.legacyCount??0)+plans.length+1).padStart(4,'0');
        const expectedGames=fixture.length*cells.length*2;
        const eligible=(job:Job)=>job.arm===next.candidate&&next.scope.includes(job.fixture.style);
        const replayPlan=next.kind==='replay'?plans.findLast(candidate=>candidate.mode==='development'&&jobsFor(candidate).some(eligible)):undefined;
        let replayIndex=-1;
        if(replayPlan){
          const earlier=jobsFor(replayPlan);
          const rows=gameRows(join(work,replayPlan.id,'games'),earlier);
          replayIndex=earlier.findIndex((job,index)=>eligible(job)&&rows[index].firstDifference);
          if(replayIndex===-1)replayIndex=earlier.findIndex(eligible);
        }
        const frozen={version:scienceVersion,id,parentId:next.diagnostic?.study??next.parent?.id??parent?.id??null,source,decision:next,createdAt:new Date().toISOString(),
          pool:campaign.pool,fixture,cells,startBudget:budget,mode:next.kind==='independent'||next.kind==='confirm'?'independent':'development',
          programVersion:pool.info.programVersion,cardVersion:pool.info.version,runnerHash:runner,rulesVersion:'D421',
          ...(isOfficialPoolTransition(saved.source)?{officialPoolSource:saved.source}:{}),
          baseline:'A',opponent:'A',settings,gate,expectedGames,expectedCpuMicros:expectedGames*forecastMicros,
          stopConditions:['사용자 저장 중지','경과 시간 한도','CPU 한도','이번 실행의 실험 한도'],
          previousJournal:next.parent?.journal??parent?.journalHash,
          ...(replayIndex>=0&&replayPlan?{replay:{parent:replayPlan.id,game:replayIndex}}:{})} as const;
        plan={...frozen,hash:hash(JSON.stringify(frozen))};
        mkdirSync(join(work,id,'games'),{recursive:true});
        atomic(join(work,id,'plan.json'),plan);
      }
      const stage=join(work,plan.id),folder=join(stage,'games'),jobs=jobsFor(plan);
      const rows=gameRows(folder,jobs),reused=rows.length;
      let replay:unknown;
      const replayFile=join(stage,'replay.json');
      if(existsSync(replayFile))replay=read(replayFile);
      else if(plan.replay&&!stopReason()){
        const origin=plans.find(item=>item.id===plan.replay!.parent);
        if(!origin)throw Error('원래 장면의 계획을 찾을 수 없습니다.');
        const originalJobs=jobsFor(origin),original=originalJobs[plan.replay.game];
        const originalMatch=read<Match>(join(work,origin.id,'games',gameName(plan.replay.game)));
        const result=researchGame(pool,origin,original);
        if(originalMatch.key!==original.key||JSON.stringify(result.firstDifference)!==JSON.stringify(originalMatch.firstDifference)
            ||result.score!==originalMatch.score)throw Error('재생 장면의 실제 행동이나 승점이 저장 근거와 다릅니다.');
        replay={parentId:origin.id,gameKey:original.key,seed:result.seed,seat:result.seat,decision:result.firstDifference??null,score:result.score,
          recordedAt:new Date().toISOString(),countedAsNewGame:false};
        atomic(replayFile,replay);
      }
      const checkpoint=(state:string,reason?:string)=>atomic(progressFile(work),{state,reason,workerProgram:pool.info.programVersion,
        current:plan.id,caption:captions[plan.decision.kind],source:plan.decision,parent:plan.parentId,
        latest:parent?.id, next:plan.decision,stored:rows.length,total:jobs.length,reused,remaining:remaining(),
        nextGame:jobs[rows.length]?.key,completeGroups:Math.floor(rows.length/(plan.cells.length*2)),
        expectedCpuMicros:plan.expectedCpuMicros,stopConditions:plan.stopConditions,updatedAt:new Date().toISOString()});
      checkpoint('실행 중');
      for(let i=rows.length;i<jobs.length;i++){
        const reason=stopReason();
        if(reason){checkpoint('저장됨',reason);return;}
        const job=jobs[i],startCpu=process.threadCpuUsage(),startWall=performance.now();
        const result=researchGame(pool,plan,job);
        const row={...result,key:job.key,cell:job.cell,cpuSpent:threadCpu(startCpu),elapsedMs:performance.now()-startWall};
        atomic(join(folder,gameName(i)),row);
        rows.push(row);
        checkpoint('실행 중');
        await setImmediate();
      }
      const result=summarize(plan,rows,reused,replay);
      atomic(join(stage,'result.json'),result);
      completed++;
      atomic(progressFile(work),{state:'저장됨',workerProgram:pool.info.programVersion,latest:plan.id,policy:'A',stored:rows.length,total:jobs.length,
        verdict:result.verdict,next:nextDecision([...reports,result],inherited),remaining:remaining()});
    }
  }finally{
    process.off('SIGTERM',requestStop);process.off('SIGINT',requestStop);
    closeSync(lease);unlinkSync(lock);
  }
}
