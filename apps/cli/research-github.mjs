import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {replaceResearchFile} from './research-files.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const hashPattern=/^[a-f0-9]{64}$/;
const studyPattern=/^study-\d{4,}$/;
const repositoryPattern=/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i;
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const folders=path=>existsSync(path)?readdirSync(path,{withFileTypes:true}).filter(row=>row.isDirectory()).map(row=>row.name).sort():[];
function store(file,value,replace=true){
  if(!replace&&existsSync(file))return;
  const staged=file+'.'+randomUUID()+'.tmp';
  writeFileSync(staged,JSON.stringify(value,null,2)+'\n',{flag:'wx',flush:true});
  replaceResearchFile(staged,file);
}

function protectWindows(text,operation){
  if(process.platform!=='win32')throw Error('GitHub 연결은 Windows 보호 저장소에서만 등록할 수 있습니다.');
  const scripts={
    protect:"[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))",
    unprotect:"[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String([Console]::In.ReadToEnd()),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))",
  };
  return new Promise((done,fail)=>{
    const path=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const child=spawn(path,['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; "+scripts[operation]],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    let value='';
    child.stdout.setEncoding('utf8').on('data',chunk=>{value+=chunk;});
    child.on('error',()=>fail(Error('Windows 보호 저장소를 열지 못했습니다.')));
    child.stdin.on('error',()=>{});
    child.on('close',code=>code===0?done(value.trim()):fail(Error('이 Windows 계정에서 GitHub 인증 정보를 열 수 없습니다.')));
    child.stdin.end(text);
  });
}
export const windowsVault={
  encrypt:value=>protectWindows(value,'protect'),
  decrypt:value=>protectWindows(value,'unprotect'),
};

class GitHubError extends Error {
  constructor(status){
    super(({401:'GitHub 승인이 만료됐습니다. 다시 연결하세요.',403:'저장소 쓰기 권한 또는 GitHub 요청 한도를 확인하세요.',
      404:'대상 저장소에 접근할 수 없습니다. 비공개 저장소 권한을 확인하세요.',
      409:'GitHub에서 다른 변경과 충돌했습니다. 대기 후 다시 확인합니다.',
      422:'GitHub에서 이번 파일 생성을 거절했습니다. 원격 상태를 다시 확인합니다.'})[status]??'GitHub가 요청을 완료하지 못했습니다.');
    this.status=status;
  }
}
export function githubClient(fetcher=fetch){
  return async (token,route,method='GET',body)=>{
    let response;
    try{
      response=await fetcher('https://api.github.com/'+route,{method,redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Wayrune-Research',
          ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    }catch{throw Error('GitHub에 연결하지 못했습니다. 로컬 연구는 계속합니다.');}
    if(!response.ok)throw new GitHubError(response.status);
    return response.json();
  };
}
function repoName(value){
  if(typeof value!=='string'||!repositoryPattern.test(value)||value.toLowerCase()==='sonjuwan/card-duel')
    throw Error('공개 게임 저장소와 다른 비공개 연구 저장소를 소유자/이름으로 입력하세요.');
  return value;
}
const repoRoute=name=>'repos/'+name.split('/').map(encodeURIComponent).join('/');
async function verifyRepo(api,token,name,expectedId){
  const info=await api(token,repoRoute(name));
  if(!info.private||info.visibility!=='private')throw Error('대상 저장소가 비공개 상태일 때만 전송할 수 있습니다.');
  if(!Number.isSafeInteger(info.id)||(expectedId!=null&&expectedId!==info.id)||repoName(info.full_name).toLowerCase()!==name.toLowerCase())
    throw Error('최초 승인한 GitHub 저장소 식별자와 현재 대상이 다릅니다.');
  if(!info.permissions?.push)throw Error('비공개 저장소의 Contents 쓰기 권한을 확인할 수 없습니다.');
  if(typeof info.default_branch!=='string'||!info.default_branch)throw Error('시험 또는 연구 저장소에 기본 브랜치를 먼저 준비하세요.');
  return info;
}

const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const word=value=>typeof value==='string'&&/^[a-z\d][a-z\d_.+-]{0,127}$/i.test(value)?value:null;
const plain=value=>typeof value==='string'&&value.length<=450&&!/[\\/]|@|github_pat_|gh[pousr]_/.test(value)?value:null;
const entries=(data,map)=>Object.fromEntries(Object.entries(data??{}).flatMap(([key,value])=>word(key)?[[key,map(value)]]:[]));
const estimate=e=>e?{pairs:number(e.pairs),delta:number(e.delta),interval:Array.isArray(e.interval)?e.interval.slice(0,2).map(number):null}:null;
const stats=e=>({candidate:word(e.candidate),overall:estimate(e.overall),low:estimate(e.low),equalCpu:estimate(e.equalCpu),
  opportunities:number(e.opportunities),changed:number(e.changed),observedGames:number(e.observedGames),sampledGames:number(e.sampledGames),
  cpuRatio:number(e.cpuRatio),proposedP95:number(e.proposedP95),baselineP95:number(e.baselineP95),completion:number(e.completion),
  matchup:(e.matchup??[]).map(m=>({name:typeof m.name==='string'&&/^[a-z-]+\/[a-z-]+$/.test(m.name)?m.name:null,
    score:estimate(m.score),changed:number(m.changed)}))});
const instant=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)?value:null;
const deck=d=>d?{heroClass:word(d.heroClass),cards:d.cards.map(word)}:null;
const action=a=>a?{type:word(a.type),instanceId:word(a.instanceId),attackerId:word(a.attackerId),choiceIndex:number(a.choiceIndex),
  replace:Array.isArray(a.replace)?a.replace.map(word):null,target:a.target?{kind:word(a.target.kind),instanceId:word(a.target.instanceId),player:number(a.target.player)}:null}:null;
const scene=s=>s?{turn:number(s.turn),revision:number(s.revision),from:action(s.from),to:action(s.to),
  fromCard:plain(s.fromCard),toCard:plain(s.toCard),reason:plain(s.reason)}:null;

function countMatch(counts,cohort,cell,row){
  if(!word(cell)||cell==='constructor'||cell==='prototype')throw Error('정책 셀 ID가 올바르지 않습니다.');
  const arms=counts[cohort]??={};
  const bucket=arms[cell]??={wins:0,draws:0,losses:0,incomplete:0,low:0,lowWins:0,lowDraws:0,lowLosses:0,lowIncomplete:0};
  const outcome=row.score===1?'wins':row.score===0?'losses':row.score===.5?'draws':'incomplete';
  bucket[outcome]++;
  if(row.lowFloor){bucket.low++;bucket['low'+outcome[0].toUpperCase()+outcome.slice(1)]++;}
}
export function completedResearch(root){
  const home=join(root,'environments');
  return folders(home).filter(env=>hashPattern.test(env)).flatMap(env=>{
    const path=join(home,env),environment=join(path,'environment.json');
    const studies=folders(path).filter(name=>/^autonomous(?:-v\d+)?$/.test(name)).flatMap(campaign=>
      folders(join(path,campaign)).filter(name=>studyPattern.test(name)&&existsSync(join(path,campaign,name,'result.json')))
        .map(id=>({env,campaign,id,path:join(path,campaign,id),environment})));
    const runs=folders(join(path,'runs')).filter(name=>hashPattern.test(name)).flatMap(run=>{
      const pathForRun=join(path,'runs',run);
      return readdirSync(pathForRun,{withFileTypes:true}).filter(entry=>entry.isFile()&&/^[a-z][a-z-\d]+\.jsonl\.plan\.json$/.test(entry.name))
        .flatMap(entry=>{
          const id=entry.name.split('.')[0];
          const report=join(pathForRun,id+'.json');
          if(!existsSync(report))return [];
          const archived={env,campaign:'pilot-'+run,id,path:pathForRun,environment,legacy:true};
          try{
            const result=read(report);
            return result.target>0&&result.target===result.newGames+result.reused?[archived]:[];
          }catch{return [archived];}
        });
    });
    return [...studies,...runs];
  });
}
function pilotResearch(study){
  const {path,id,env,campaign}=study;
  const result=read(join(path,id+'.json')),header=read(join(path,id+'.jsonl.plan.json'));
  if(result.planHash!==header.planHash||digest(JSON.stringify(header.identity))!==header.planHash
      ||header.jobs!==result.target||result.target!==result.newGames+result.reused)
    throw Error('구형 연구 기록의 계획 해시 또는 경기 수가 다릅니다.');
  const bytes=readFileSync(join(path,id+'.jsonl'));
  if(bytes.at(-1)!==10)throw Error('구형 연구 기록의 마지막 줄이 완료되지 않았습니다.');
  const rows=bytes.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
  const caseSeeds=new Map(header.cases.map(c=>[c.id,c.seed]));
  const keys=new Set(),counts={};
  for(const row of rows){
    if(caseSeeds.get(row.id)!==row.seed||!([0,1].includes(row.seat))
        ||row.key!==digest(JSON.stringify([result.planHash,row.id,row.seed,row.seat,row.cell]))||keys.has(row.key))
      throw Error('구형 연구 기록의 경기 키가 일치하지 않습니다.');
    keys.add(row.key);
    countMatch(counts,row.style==='miracle'?'spell-chain':'historical',row.cell,row);
  }
  if(rows.length!==result.target)throw Error('구형 연구 원장이 완료되지 않았습니다.');
  const info=header.identity.pool,fixtures=header.cases.map(f=>({seed:number(f.seed),
    style:word(f.style),opponentStyle:word(f.opponentStyle),deck:deck(f.candidate),opponent:deck(f.opponent)}));
  const payload={schema:1,experimentId:digest(JSON.stringify([env,campaign,result.planHash])),study:id,campaign,
    mode:word(header.identity.mode),environment:{id:env,poolVersion:word(info.version),program:word(info.programVersion),rulesVersion:null,
      catalogHash:word(info.catalogHash),rosterHash:word(info.rosterHash),rulesHash:word(info.rulesHash),policyHash:word(info.policyHash),runnerHash:word(header.identity.runner)},
    lineage:null,judgment:{kind:word(header.identity.mode),candidate:word(header.identity.phase),reason:null},
    startedAt:null,endedAt:null,planHash:result.planHash,journalHash:digest(bytes),newGames:result.newGames,reused:result.reused,
    cpuMicros:rows.reduce((sum,row)=>sum+(number(row.cpuMicros)??0),0),elapsedMs:null,verdict:plain(result.promotion),policy:null,
    counts,settings:entries(header.identity.settings,number),standard:null,
    combos:counts['spell-chain']?{'spell-chain':{representative:scene(rows.find(row=>row.style==='miracle'&&row.firstDifference)?.firstDifference)}}:{},
    historical:{representative:scene(rows.find(row=>row.style!=='miracle'&&row.firstDifference)?.firstDifference),
      costs:entries(result.arms,arm=>({games:number(arm.games),cpuMicros:number(arm.cpuMicros),p95:number(arm.p95)})),
      comparisons:(result.comparisons??[]).map(c=>({name:word(c.comparison),overall:estimate(c),low:estimate(c.low),equalCpu:estimate(c.cpu)}))},
    fixtures};
  return {payload,sha256:digest(JSON.stringify(payload))};
}

export function bundleResearch(study){
  if(study.legacy)return pilotResearch(study);
  const {env,campaign,id,path,environment}=study;
  const plan=read(join(path,'plan.json')),result=read(join(path,'result.json')),info=read(environment).info;
  const campaignFile=join(dirname(path),'campaign.json');
  const metadata=existsSync(campaignFile)?read(campaignFile):null;
  const {hash,...frozen}=plan;
  if(id!==plan.id||id!==result.id||env!==plan.pool.id||hash!==digest(JSON.stringify(frozen))
      ||hash!==result.planHash||!hashPattern.test(result.journalHash)
      ||plan.expectedGames!==result.newGames+result.reused||!Number.isSafeInteger(plan.expectedGames)||plan.expectedGames<=0)throw Error(id+'의 완료 기록을 검증할 수 없습니다.');
  const fixtures=plan.fixture;
  const keys=fixtures.flatMap(f=>[0,1].flatMap(seat=>plan.cells.map((_,i)=>{
    const cell=plan.cells[(i+seat+f.seed%plan.cells.length)%plan.cells.length];
    return {seed:f.seed,seat,cell:cell.cell,arm:cell.arm,cohort:f.combo??(f.style==='inherited'?'inherited':'standard'),
      key:digest(JSON.stringify([hash,f.seed,seat,cell.cell]))};
  })));
  if(keys.length!==plan.expectedGames)throw Error(id+'의 계획 경기 수가 다릅니다.');
  const counts={};
  const journal=createHash('sha256');
  for(const [i,k] of keys.entries()){
    const row=read(join(path,'games',String(i).padStart(6,'0')+'.json'));
    if(row.key!==k.key||row.arm!==k.arm||row.cell!==k.cell||row.seat!==k.seat||row.seed!==k.seed)
      throw Error(id+'의 경기 키가 일치하지 않습니다.');
    journal.update(JSON.stringify(row)+'\n');
    countMatch(counts,k.cohort,k.cell,row);
  }
  if(journal.digest('hex')!==result.journalHash)throw Error(id+'의 원장 해시가 일치하지 않습니다.');
  const change=plan.decision.tuning;
  const official=typeof plan.officialPoolSource==='string'?
    plan.officialPoolSource.match(/^official-pool:(v\d+\.\d+\.\d+):([a-f0-9]{40}):([a-f0-9]{64})$/):null;
  const payload={
    schema:1,experimentId:digest(JSON.stringify([env,campaign,hash])),study:id,campaign,mode:word(plan.mode),
    environment:{id:env,poolVersion:word(plan.cardVersion??info.version),program:word(plan.programVersion),environmentProgram:word(info.programVersion),
      rulesVersion:word(plan.rulesVersion??(plan.settings?.profile===2?'D421':null)),
      catalogHash:word(plan.pool.catalogHash),rosterHash:word(plan.pool.rosterHash),rulesHash:word(plan.pool.rulesHash),policyHash:word(plan.pool.policyHash),runnerHash:word(plan.runnerHash??(metadata?.pool?.id===env?metadata.runner:null)),
      ...(official?{officialGameVersion:official[1],officialSourceCommit:official[2],officialBuild:official[3]}:{})},
    lineage:{parentStudy:word(plan.decision.parent?.id??plan.parentId),parentJournalHash:word(plan.decision.parent?.journal??plan.previousJournal),
      parentCandidate:word(plan.decision.parent?.hash),candidateHash:word(plan.decision.candidateHash),generation:number(plan.decision.generation)},
    judgment:{kind:word(plan.decision.kind),candidate:word(plan.decision.candidate),reason:plain(plan.decision.reason),
      before:entries(plan.decision.parent?.tuning,number),after:entries(change,number),problem:word(plan.decision.problem),
      sourceScene:scene(plan.decision.parent?.scene),expected:plain(plan.decision.expected),
      ...(plan.decision.diagnostic?{diagnostic:{study:word(plan.decision.diagnostic.study),combo:word(plan.decision.diagnostic.combo),
        lowPairs:number(plan.decision.diagnostic.lowPairs),changed:number(plan.decision.diagnostic.changed)}}:{})},
    startedAt:instant(result.startedAt),endedAt:instant(result.endedAt),planHash:hash,journalHash:result.journalHash,newGames:number(result.newGames),reused:number(result.reused),
    cpuMicros:number(result.cpuMicros),elapsedMs:number(result.elapsedMs),verdict:plain(result.verdict),policy:word(result.policy),
    counts,settings:entries(plan.settings,number),standard:{evidence:(result.evidence??[]).map(stats),representative:scene(result.firstChange),parentComparison:scene(result.parentChange),
      deckEffect:estimate(result.deckEffect),contrasts:Object.fromEntries(Object.entries(result.contrasts??{}).filter(([key])=>/^[\w]+−[\w]+$/.test(key)).map(([key,value])=>[key,estimate(value)]))},
    combos:entries(result.cohorts,c=>({fixtures:number(c.fixtures),evidence:(c.evidence??[]).map(stats),representative:scene(c.firstChange),
      parentComparison:estimate(c.parentComparison),parentLow:estimate(c.parentLow),observations:entries(c.observations,arm=>entries(arm,number))})),
    fixtures:fixtures.map(f=>({seed:number(f.seed),style:typeof f.style==='string'&&/^[a-z-]+(?:\/[a-z-]+)?$/.test(f.style)?f.style:null,
      combo:word(f.combo),deck:deck(f.deck),opponent:deck(f.opponent),variant:deck(f.variant)})),
  };
  return {payload,sha256:digest(JSON.stringify(payload))};
}

class RemoteConflict extends Error {}

async function upload(api,token,connection,entry){
  const root=repoRoute(connection.name);
  const {default_branch:branch}=await verifyRepo(api,token,connection.name,connection.id);
  const {experimentId,study}=entry.payload;
  const path='experiments/'+experimentId+'.json',route=root+'/contents/'+path;
  const bytes=Buffer.from(JSON.stringify(entry,null,2)+'\n');
  if(bytes.length>900_000)throw Error('내보내기 결과가 한 실험의 허용 용량을 넘습니다.');
  async function verify(ref){
    let data;
    try{data=await api(token,route+'?ref='+encodeURIComponent(ref));}
    catch(error){if(error.status===404)return false;throw error;}
    const remote=Buffer.from(data.content??'','base64');
    if(!remote.equals(bytes))throw new RemoteConflict(study+'의 원격 실험 ID에 다른 내용이 있습니다. 원격 기록을 보존했습니다.');
    return true;
  }
  let commit;
  if(!await verify(branch)){
    await verifyRepo(api,token,connection.name,connection.id);
    const created=await api(token,route,'PUT',{message:'Record research '+study+' '+experimentId.slice(0,12),content:bytes.toString('base64'),branch});
    commit=created.commit?.sha;
    if(!/^[a-f0-9]{40}$/.test(commit??'')||!await verify(commit))throw Error('전송한 실험을 되읽지 못했습니다. 다시 확인합니다.');
  }
  if(!commit){
    const commits=await api(token,root+'/commits?sha='+encodeURIComponent(branch)+'&per_page=1&path='+encodeURIComponent(path));
    commit=commits[0]?.sha;
    if(!/^[a-f0-9]{40}$/.test(commit??'')||!await verify(commit))throw Error('원격 실험 커밋을 되읽지 못했습니다.');
  }
  return {experimentId,study,sha256:entry.sha256,commit,at:new Date().toISOString(),
    url:'https://github.com/'+connection.name+'/blob/'+commit+'/'+path};
}

export function researchSync(root,{api=githubClient(),vault=windowsVault}={}){
  const storage=join(root,'github-sync'),exports=join(storage,'outbox'),receipts=join(storage,'receipts'),config=join(storage,'connection.json');
  let connection=existsSync(config)?read(config):null,running=null,closed=false,connecting=false,error='';
  let view={repository:connection?.name??null,completed:0,pending:0,lastSuccess:null,error:'',links:[],busy:false};
  const dirs=()=>{for(const path of [exports,receipts])mkdirSync(path,{recursive:true});};
  function receipt(entry){
    const path=join(receipts,connection.id+'-'+entry.payload.experimentId+'.json');
    const row=existsSync(path)?read(path):undefined;
    return {path,row:row?.sha256===entry.sha256?row:undefined};
  }
  function refresh(){
    const entries=existsSync(exports)?readdirSync(exports).filter(name=>/^[a-f0-9]{64}\.json$/.test(name)).map(name=>{
      const entry=read(join(exports,name));
      if(name!==entry.payload.experimentId+'.json'||digest(JSON.stringify(entry.payload))!==entry.sha256)
        throw Error('로컬 내보내기 대기열의 실험 해시가 일치하지 않습니다.');
      return entry;
    }):[];
    const done=connection?entries.flatMap(entry=>{const item=receipt(entry).row;return item?[item]:[];}):[];
    const links=done.sort((a,b)=>b.at.localeCompare(a.at));
    view={repository:connection?.name??null,completed:done.length,pending:entries.length-done.length,lastSuccess:links[0]?.at??null,
      links:links.slice(0,12).map(({experimentId,study,url})=>({experimentId,study,url})),error,busy:!!running||connecting};
    return entries;
  }
  async function flush(){
    dirs();
    let exportError='';
    for(const study of completedResearch(root)){
      try{
        const planHash=study.legacy?read(join(study.path,study.id+'.jsonl.plan.json')).planHash:read(join(study.path,'plan.json')).hash;
        const id=digest(JSON.stringify([study.env,study.campaign,planHash]));
        const target=join(exports,id+'.json');
        if(!existsSync(target))store(target,bundleResearch(study),false);
      }catch{exportError=study.id+'의 로컬 완료 원장을 검증하지 못했습니다.';}
    }
    const pending=refresh().filter(entry=>connection&&!receipt(entry).row);
    error=exportError;
    if(pending.length){
      const token=await vault.decrypt(connection.protectedToken);
      for(const entry of pending){
        if(closed)break;
        try{
          const result=await upload(api,token,connection,entry);
          store(receipt(entry).path,result);
          refresh();
        }catch(problem){
          if(!(problem instanceof RemoteConflict))throw problem;
          error=problem.message;
        }
      }
    }
  }
  function tick(){
    if(closed||running||connecting)return running;
    running=Promise.resolve().then(flush).catch(problem=>{error=problem.message;}).finally(()=>{
      running=null;
      try{refresh();}catch(problem){view={...view,error:problem.message,busy:false};}
    });
    return running;
  }
  async function connect(name,token){
    if(connecting)throw Error('GitHub 연결을 확인 중입니다.');
    connecting=true;
    try{
      await running;
      name=repoName(name?.trim());
      if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{25,255}$/.test(token.trim()))
        throw Error('이 저장소에 한정한 GitHub fine-grained token을 입력하세요.');
      token=token.trim();
      const info=await verifyRepo(api,token,name,connection?.name.toLowerCase()===name.toLowerCase()?connection.id:undefined);
      const protectedToken=await vault.encrypt(token);
      dirs();
      const next={id:info.id,name:info.full_name,protectedToken};
      store(config,next);
      connection=next;
      error='';
    }finally{
      connecting=false;
      void tick();
    }
  }
  return {tick,connect,status:()=>({...view,busy:!!running||connecting}),close:()=>{closed=true;}};
}
