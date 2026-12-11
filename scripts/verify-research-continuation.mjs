import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {release} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [original,dist,output]=process.argv.slice(2).map(path=>resolve(path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const write=(file,value)=>writeFileSync(file,JSON.stringify(value));
const manifest=read(join(dist,'validation-1.4.2.json'));
const bytes=readFileSync(join(dist,'Wayrune-AI-Research-1.4.2.zip'));
assert.equal(sha(bytes),manifest.zipSha256);
const source={latest:async()=>manifest,download:async()=>bytes};
const servers=[];
let url='';
async function launch(folder,session,resume,root=original){
  const {startResearchUI}=await import(pathToFileURL(join(folder,'research-ui.mjs')).href);
  const cardSource={read:async()=>{throw Error('Official card network is unused in this test.');}};
  const server=startResearchUI({root,session,resume,noOpen:true,source,cardSource,
    relaunch:(entry,options)=>launch(dirname(entry),options.session,options.resume)});
  servers.push(server);
  if(!server.listening)await new Promise((done,fail)=>{server.once('listening',done);server.once('error',fail);});
  url='http://127.0.0.1:'+server.address().port+'/';
  return url;
}
async function until(check,timeout=480_000){
  for(const start=Date.now();Date.now()-start<timeout;){
    const status=await fetch(url+'status').then(response=>response.json());
    assert(!status.workerError,status.workerError);
    assert(!status.upgrade?.error,status.upgrade?.error);
    if(check(status))return status;
    await sleep(200);
  }
  const status=await fetch(url+'status').then(response=>response.json());
  throw Error('Timed out: '+JSON.stringify({state:status.state,progress:status.progress}));
}
const work=(session,pool)=>join(session,'environments',pool,'autonomous-v3');
const gameDir=(folder,id)=>join(folder,id,'games');
const saved=(folder,id)=>readdirSync(gameDir(folder,id)).filter(name=>/^\d{6}\.json$/.test(name)).sort();
const snapshot=(folder,id)=>Object.fromEntries(saved(folder,id).map(name=>[name,sha(readFileSync(join(gameDir(folder,id),name)))]));
function samePrefix(folder,id,prefix){
  assert(Object.keys(prefix).length>0);
  for(const [name,hash] of Object.entries(prefix))assert.equal(sha(readFileSync(join(gameDir(folder,id),name))),hash);
}
const browser=await chromium.launch({headless:true,executablePath:process.env.WAYRUNE_CHROMIUM||undefined});
const page=await browser.newPage();
async function start(count){
  await page.locator('[value=unlimited]').check();
  await page.locator('[name=experiments]').fill(String(count));
  await page.locator('#start').click();
}

try{
  const oldApp=join(original,'apps','cli'),firstSession=join(original,'compatibility-test');
  await launch(oldApp,firstSession);
  await page.goto(url);
  await start(4);
  const playing=await until(s=>s.program==='1.4.1'&&s.running&&s.progress?.stored>=4);
  const firstWork=work(firstSession,playing.active),firstPlanFile=join(firstWork,'study-0001','plan.json');
  const firstPlan=read(firstPlanFile),firstPlanBytes=sha(readFileSync(firstPlanFile));
  assert.equal(firstPlan.cardVersion,'v0.40.0');
  assert.equal(firstPlan.runnerHash,'505e718975eae477a0438e3d468adc88d0f43b9a6568d3f5480bb980dd4825df');
  const prefix=snapshot(firstWork,firstPlan.id);

  await page.locator('#update').click();
  const upgraded=await until(s=>s.program==='1.4.2'&&s.canResume&&s.running&&s.progress?.stored>Object.keys(prefix).length);
  await page.waitForURL(url);
  assert.equal(upgraded.active,playing.active);
  assert.equal(upgraded.progress.current,firstPlan.id);
  await page.locator('#stop').click();
  const paused=await until(s=>!s.running&&!s.launching&&s.progress?.reason==='사용자 요청');
  assert.equal(paused.progress.current,firstPlan.id);
  assert.equal(sha(readFileSync(firstPlanFile)),firstPlanBytes);
  samePrefix(firstWork,firstPlan.id,prefix);
  assert(paused.progress.stored<firstPlan.expectedGames);
  const marker=join(original,'research-install','active-research.json');
  const installed=dirname(read(marker).entry);
  await page.locator('#run-outcome').waitFor({state:'visible'});
  assert.match(await page.locator('#run-outcome').innerText(),/사용자 요청/);
  assert.match(await page.locator('#remaining').innerText(),/실험 4개/);
  console.log(JSON.stringify({compatibility:true,saved:paused.progress.stored}));

  // Synthetic historical summaries reproduce a planner boundary without private data.
  // All diagnostic games below run in the shipped engine with real decks and fresh seeds.
  const secondSession=join(original,'planner-test');
  const secondPool=join(secondSession,'environments',playing.active);
  const secondWork=work(secondSession,playing.active);
  const campaign=read(join(firstWork,'campaign.json'));
  campaign.seedRoot=271750927;
  mkdirSync(secondWork,{recursive:true});
  for(const name of ['environment.json','catalog.json','roster.json'])
    copyFileSync(join(dirname(firstWork),name),join(secondPool,name));
  write(join(secondSession,'active-pool.json'),{id:playing.active});
  write(join(secondWork,'campaign.json'),campaign);
  const estimate={pairs:8,delta:0,interval:[-.9,.9]};
  const absent={pairs:0,delta:null,interval:null};
  const matched={candidate:'B',changed:3,low:absent,overall:estimate,equalCpu:estimate,matchup:[],
    opportunities:100,observedGames:16,sampledGames:0,cpuRatio:1,proposedP95:20,baselineP95:20,completion:1};
  function archive(id,decision,parentId,cohorts){
    const {hash,...base}=firstPlan;
    const frozen={...base,id,parentId,decision,fixture:base.fixture.filter(f=>f.combo),expectedGames:0};
    const planHash=sha(JSON.stringify(frozen)),journalHash=sha('');
    mkdirSync(gameDir(secondWork,id),{recursive:true});
    write(join(secondWork,id,'plan.json'),{...frozen,hash:planHash});
    write(join(secondWork,id,'result.json'),{id,kind:decision.kind,candidate:decision.candidate,decision,deckEffect:null,
      planHash,parentId,evidence:[],cohorts,journalHash,firstChange:null,contrasts:{},cpuMicros:0,newGames:0,reused:0,verdict:'미판정 · 기준 A 유지'});
    return planHash;
  }
  const shared={candidate:'B',reason:'Synthetic continuation fixture',scope:[],alternatives:[]};
  archive('study-0001',{...shared,kind:'baseline'},null,{});
  const sources=['miracle','health-burst'].map((combo,i)=>{
    const problem=i?'fallback':'preserve',tuning={[problem]:.55};
    const id='study-000'+(i+2);
    const plan=archive(id,{...shared,kind:'tune',problem,tuning,generation:i+1,candidateHash:sha(JSON.stringify(Object.entries(tuning))),
      parent:{id:'study-0001',journal:sha(''),tuning:{}}},'study-0001',
      {[combo]:{fixtures:8,evidence:[matched],observations:{},parentComparison:estimate,parentLow:absent}});
    return {id,combo,plan};
  });
  archive('study-0004',{...shared,kind:'tune',problem:'survival',tuning:{survival:.7},generation:3,
    candidateHash:sha(JSON.stringify([['survival',.7]])),parent:{id:'study-0001',journal:sha(''),tuning:{}}},'study-0001',{});
  const oldOnly=join(original,'old-only');
  mkdirSync(oldOnly);
  await launch(oldApp,secondSession,undefined,oldOnly);
  await page.goto(url);
  await start(4);
  const exhausted=await until(s=>s.program==='1.4.1'&&!s.running&&!s.launching&&s.state==='완료');
  assert.match(exhausted.progress.reason,/소진/);
  assert.equal(exhausted.history.length,4);
  console.log(JSON.stringify({previousStopped:true,completed:exhausted.latest.id}));

  await launch(installed,secondSession);
  await page.goto(url);
  await start(4);
  const collecting=await until(s=>s.running&&s.progress?.current==='study-0005'&&s.progress.stored>=5);
  assert.equal(collecting.progress.source.diagnostic.combo,'miracle');
  await page.locator('#stop').click();
  const save=await until(s=>!s.running&&!s.launching&&s.progress?.reason==='사용자 요청');
  const diagnosticPrefix=snapshot(secondWork,'study-0005');
  assert.equal(Object.keys(diagnosticPrefix).length,save.progress.stored);
  assert(Object.keys(diagnosticPrefix).length>=5);
  console.log(JSON.stringify({diagnosticSaved:save.progress.stored}));

  await start(4);
  await until(s=>s.running&&s.progress?.current==='study-0006'&&s.progress.stored>0);
  const completed=await until(s=>!s.running&&!s.launching&&s.history.length===6);
  assert.equal(completed.state,'완료');
  assert.match(completed.progress.reason,/추가 진단 근거가 없습니다/);
  samePrefix(secondWork,'study-0005',diagnosticPrefix);
  const distinctSeeds=new Set(firstPlan.fixture.map(row=>row.seed));
  const keys=new Set();
  const diagnostics=completed.history.slice(-2).map((result,i)=>{
    const {id}=result,plan=read(join(secondWork,id,'plan.json'));
    const {combo}=sources[i];
    assert.equal(plan.mode,'development');
    assert.equal(plan.decision.kind,'diagnose');
    assert.equal(plan.decision.diagnostic.study,sources[i].id);
    assert.equal(plan.decision.diagnostic.combo,combo);
    assert.equal(read(join(secondWork,sources[i].id,'plan.json')).hash,sources[i].plan);
    assert.equal(result.policy,'A');
    assert.equal(result.evidence.length,0);
    assert.equal(result.newGames+result.reused,plan.expectedGames);
    // The bounded seed search may find fewer than eight low openings per matchup.
    assert(plan.fixture.length>0);
    for(const group of Map.groupBy(plan.fixture,row=>row.style).values())assert(group.length<=8);
    assert.deepEqual([...new Set(plan.cells.map(c=>c.cell))].sort(),['A','R','T']);
    for(const fixture of plan.fixture){
      assert(!distinctSeeds.has(fixture.seed));distinctSeeds.add(fixture.seed);
      const parent=firstPlan.fixture.find(row=>row.style===fixture.style);
      assert(parent);
      assert.deepEqual(fixture.deck,parent.deck);
      assert.deepEqual(fixture.opponent,parent.opponent);
    }
    const rows=saved(secondWork,id).map(name=>read(join(gameDir(secondWork,id),name)));
    const bySeed=Map.groupBy(rows,row=>row.seed);
    assert.equal(bySeed.size,plan.fixture.length);
    for(const group of bySeed.values()){
      assert.equal(group.length,6);
      assert(group.some(row=>row.lowFloor));
      for(const row of group){assert(!keys.has(row.key));keys.add(row.key);}
    }
    return {id,combo,groups:bySeed.size,newGames:result.newGames,reused:result.reused,low:result.cohorts[combo].parentLow,
      cpuMicros:result.cpuMicros,journalHash:result.journalHash};
  });
  assert.equal(existsSync(join(secondSession,'research.lock')),false);
  await page.locator('#run-outcome').waitFor({state:'visible'});
  assert.match(await page.locator('#run-outcome').innerText(),/추가 진단 근거가 없습니다/);
  const proof={platform:process.platform,os:release(),node:process.version,upgrade:['1.4.1','1.4.2'],
    cardVersion:firstPlan.cardVersion,originalContinued:paused.progress.stored,
    preservedOriginalPrefix:Object.keys(prefix).length,oldPlannerStopped:true,diagnostics,
    disjointSeeds:true,uniqueKeys:keys.size,finishedWithoutExtraInput:true};
  mkdirSync(output,{recursive:true});
  write(join(output,'research-continuation-proof.json'),proof);
  console.log('WAYRUNE_CONTINUATION_PROOF '+JSON.stringify(proof));
}finally{
  await browser.close();
  await Promise.all(servers.map(server=>new Promise(done=>server.close(done))));
}
