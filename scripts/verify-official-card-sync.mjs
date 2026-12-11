import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {release} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from 'playwright';

const [oldDir,distDir,proofDir]=process.argv.slice(2).map(path=>resolve(path));
const session=join(oldDir,'wayrune-research-session');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline=read('research-channel/card-pools/latest.json');
const stableCards=readFileSync('data/cards/v0.39.0.json');
const stableRoster=readFileSync('research-channel/card-pools/roster-'+baseline.rosterSha256+'.json');
const nextCards=JSON.parse(stableCards);
nextCards.find(c=>c.id==='citadel_champion').health+=1;
const patchCatalog=Buffer.from(JSON.stringify(nextCards));
const patchRoster=Buffer.from(JSON.stringify({...JSON.parse(stableRoster),version:'v0.40.0'}));
const patch={...baseline,gameVersion:'0.411.0',release:'a'.repeat(64),sourceCommit:'b'.repeat(40),cardVersion:'v0.40.0',
  catalogSha256:sha(patchCatalog),rosterSha256:sha(patchRoster)};
let manifest=baseline, corrupt=false;
const serveOfficial=async url=>{
  const name=new URL(url).pathname.split('/').at(-1);
  if(name==='version.json')return Response.json({version:manifest.gameVersion,release:manifest.release});
  if(name==='latest.json')return Response.json(manifest);
  if(name==='roster-'+manifest.rosterSha256+'.json')return new Response(manifest===baseline?stableRoster:patchRoster);
  assert.equal(name,manifest.cardVersion+'.json');
  return new Response(corrupt?Buffer.from('[]'):manifest===baseline?stableCards:patchCatalog);
};
const updateSource={
  latest:async()=>read(join(distDir,'validation-1.4.0.json')),
  download:async()=>readFileSync(join(distDir,'Wayrune-AI-Research-1.4.0.zip')),
};
const servers=[];
let url='', version='1.3.0';
async function launch(dir){
  const {startResearchUI}=await import(pathToFileURL(join(dir,'research-ui.mjs')).href);
  const extras=version==='1.4.0'?{cardSource:(await import(pathToFileURL(join(dir,'research-card-sync.ts')).href)).officialCardSource(serveOfficial)}:{};
  const server=startResearchUI({root:oldDir,session,noOpen:true,source:updateSource,...extras,relaunch:async entry=>{
    version=read(join(oldDir,'research-install','active-research.json')).version;
    return launch(dirname(entry));
  }});
  servers.push(server);
  if(!server.listening)await new Promise((done,fail)=>{server.once('listening',done);server.once('error',fail);});
  url='http://127.0.0.1:'+server.address().port+'/';
  return url;
}
async function until(predicate,timeout=280000){
  for(const start=Date.now();Date.now()-start<timeout;){
    const result=await fetch(url+'status').then(r=>r.json());
    assert(!result.workerError,result.workerError);
    assert(!result.upgrade?.error,result.upgrade?.error);
    if(predicate(result))return result;
    await sleep(300);
  }
  const latest=await fetch(url+'status').then(r=>r.json());
  console.log(JSON.stringify({state:latest.state,progress:latest.progress,cardSync:latest.cardSync}));
  throw Error('Timed out verifying official card sync.');
}
function work(pool){
  return join(session,'environments',pool,'autonomous-v3');
}
const study=workDir=>join(workDir,'study-0001');
const games=workDir=>readdirSync(join(study(workDir),'games')).filter(name=>/^\d{6}\.json$/.test(name)).sort();
const gameHashes=(workDir,names)=>names.map(name=>sha(readFileSync(join(study(workDir),'games',name))));
const browser=await chromium.launch({headless:true,executablePath:process.env.WAYRUNE_CHROMIUM||undefined});
const page=await browser.newPage();
async function start(){
  await page.locator('[value=unlimited]').check();
  await page.locator('[name=experiments]').fill('1');
  await page.locator('#start').click();
}
try{
  mkdirSync(proofDir,{recursive:true});
  await launch(join(oldDir,'apps','cli'));
  await page.goto(url);
  await start();
  await until(s=>s.running&&s.progress?.stored>=4);
  await page.locator('#stop').click();
  const old=await until(s=>!s.running&&!s.launching&&s.progress?.stored>=4);
  assert(old.progress.stored<old.progress.total);
  const oldWork=work(old.active), oldPlan=read(join(study(oldWork),'plan.json'));
  const saved=games(oldWork), oldHashes=gameHashes(oldWork,saved);

  await page.locator('#update').click();
  await until(s=>s.program==='1.4.0');
  await page.waitForURL(url);
  await start();
  await until(s=>s.running&&s.progress?.stored>=saved.length+3&&s.progress?.reused===saved.length);
  await page.locator('#official-card-sync').click();
  await until(s=>s.cardSync?.state==='current'&&!s.cardSyncing&&s.running);
  const same=await until(s=>s.active===old.active);
  assert.equal(same.cardSync.changed,false);

  manifest=patch;
  corrupt=true;
  await page.locator('#official-card-sync').click();
  const rejected=await until(s=>s.cardSync?.state==='error'&&!s.cardSyncing);
  assert.match(rejected.cardSync.error,/SHA-256/);
  assert.equal(rejected.active,old.active);
  assert.equal(rejected.running,true);

  corrupt=false;
  await page.locator('#official-card-sync').click();
  const switched=await until(s=>s.cardSync?.changed&&!s.cardSyncing&&!s.running&&!s.launching);
  assert.equal(switched.approved.version,'v0.40.0');
  assert.notEqual(switched.active,old.active);
  assert.deepEqual(switched.history,[]);
  assert.deepEqual(gameHashes(oldWork,saved),oldHashes);
  assert.equal(read(join(study(oldWork),'plan.json')).hash,oldPlan.hash);
  const oldSaved=games(oldWork);
  assert(oldSaved.length>saved.length);
  const archiveHashes=gameHashes(oldWork,oldSaved);

  await start();
  const done=await until(s=>s.history?.length===1&&!s.running&&!s.launching);
  assert.equal(done.latest.kind,'baseline');
  assert.equal(done.latest.reused,0);
  const currentWork=work(done.active),result=done.latest;
  const plan=read(join(study(currentWork),'plan.json'));
  assert.equal(done.latest.newGames,plan.expectedGames);
  assert.match(plan.officialPoolSource,/^official-pool:v0\.411\.0:/);
  assert.equal(plan.cardVersion,'v0.40.0');
  assert.equal(plan.pool.catalogHash,patch.catalogSha256);
  assert.notEqual(plan.hash,oldPlan.hash);
  assert.equal(new Set(plan.fixture.filter(f=>!f.combo&&f.style!=='inherited').map(f=>f.style)).size,16);
  assert.equal(existsSync(join(session,'research.lock')),false);
  assert.deepEqual(gameHashes(oldWork,oldSaved),archiveHashes);
  const proof={platform:process.platform,os:release(),node:process.version,upgrade:['1.3.0','1.4.0'],
    identicalPool:{keptRunning:true,resumed:saved.length},corruptedDownload:{rejected:true,keptRunning:true},
    isolatedPatch:{from:'v0.39.0',to:'v0.40.0',verifiedHash:plan.pool.catalogHash,oldGamesSaved:oldSaved.length,
      previousPlanHash:oldPlan.hash,newPlanHash:plan.hash,newGames:result.newGames,reused:result.reused,baseline:result.kind,
      journalHash:result.journalHash,standardMatchups:16,legacyGamesPreserved:true},productionPatchFixture:false};
  await page.screenshot({path:join(proofDir,'dashboard.png'),fullPage:true});
  writeFileSync(join(proofDir,'proof.json'),JSON.stringify(proof,null,2)+'\n');
  console.log('WAYRUNE_CARD_SYNC_PROOF '+JSON.stringify(proof));
}finally{
  await browser.close();
  for(const server of servers)server.close();
}
