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
const descriptor=read('research-channel/card-pools/latest.json');
const catalog=readFileSync('data/cards/'+descriptor.cardVersion+'.json');
const roster=readFileSync('research-channel/card-pools/roster-'+descriptor.rosterSha256+'.json');
assert.equal(sha(catalog),descriptor.catalogSha256);
let corrupt=false, publicationPending=false;
const serveOfficial=async url=>{
  if(url==='https://sonjuwan.github.io/card-duel/ui-preview/version.json')
    return Response.json({version:descriptor.gameVersion,release:publicationPending?'d'.repeat(64):descriptor.release});
  const channel='https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/card-pools/';
  if(url===channel+'latest.json')return Response.json(descriptor);
  if(url===channel+'roster-'+descriptor.rosterSha256+'.json')return new Response(roster);
  assert.equal(url,'https://raw.githubusercontent.com/Sonjuwan/card-duel/'+descriptor.sourceCommit+'/data/cards/'+descriptor.cardVersion+'.json');
  return new Response(corrupt?Buffer.from('[]'):catalog);
};
const updateSource={
  latest:async()=>read(join(distDir,'validation-1.4.1.json')),
  download:async()=>readFileSync(join(distDir,'Wayrune-AI-Research-1.4.1.zip')),
};
const servers=[];
let url='', version='1.4.0';
async function launch(dir){
  const {startResearchUI}=await import(pathToFileURL(join(dir,'research-ui.mjs')).href);
  const {officialCardSource}=await import(pathToFileURL(join(dir,'research-card-sync.ts')).href);
  const server=startResearchUI({root:oldDir,session,noOpen:true,source:updateSource,cardSource:officialCardSource(serveOfficial),relaunch:async entry=>{
    version=read(join(oldDir,'research-install','active-research.json')).version;
    return launch(dirname(entry));
  }});
  servers.push(server);
  if(!server.listening)await new Promise((done,fail)=>{server.once('listening',done);server.once('error',fail);});
  url='http://127.0.0.1:'+server.address().port+'/';
  return url;
}
async function until(predicate,timeout=300000){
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
const work=pool=>join(session,'environments',pool,'autonomous-v3');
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
  const old=await until(s=>s.running&&s.progress?.stored>=4);
  const oldWork=work(old.active),oldPlan=read(join(study(oldWork),'plan.json'));
  const prefix=games(oldWork),oldHashes=gameHashes(oldWork,prefix);
  assert.equal(oldPlan.cardVersion,'v0.39.0');

  await page.locator('#update').click();
  const upgraded=await until(s=>s.program==='1.4.1'&&!s.running&&!s.launching);
  await page.waitForURL(url);
  await page.locator('#start').waitFor({state:'visible'});
  assert.equal(upgraded.active,old.active);
  assert.equal(upgraded.requiresCardSync,true);
  assert.equal(upgraded.canResume,false);
  assert.equal(await page.locator('#start').isEnabled(),false);
  assert.deepEqual(gameHashes(oldWork,prefix),oldHashes);

  publicationPending=true;
  await page.locator('#official-card-sync').click();
  const waiting=await until(s=>s.cardSync?.state==='pending'&&!s.cardSyncing);
  assert.equal(waiting.active,old.active);
  publicationPending=false;
  corrupt=true;
  await page.locator('#official-card-sync').click();
  const rejected=await until(s=>s.cardSync?.state==='error'&&!s.cardSyncing);
  assert.match(rejected.cardSync.error,/SHA-256/);
  assert.equal(rejected.active,old.active);

  corrupt=false;
  await page.locator('#official-card-sync').click();
  const switched=await until(s=>s.cardSync?.changed&&!s.cardSyncing&&!s.running&&!s.launching);
  assert.equal(switched.approved.version,descriptor.cardVersion);
  assert.equal(switched.requiresCardSync,false);
  assert.notEqual(switched.active,old.active);
  assert.deepEqual(switched.history,[]);
  assert.equal(read(join(study(oldWork),'plan.json')).hash,oldPlan.hash);
  const archived=games(oldWork), archiveHashes=gameHashes(oldWork,archived);
  assert(archived.length>=prefix.length&&archived.length<oldPlan.expectedGames);

  await start();
  await until(s=>s.running&&s.progress?.stored>=3);
  await page.locator('#official-card-sync').click();
  const same=await until(s=>s.cardSync?.state==='current'&&!s.cardSyncing&&s.running);
  assert.equal(same.cardSync.changed,false);
  const done=await until(s=>s.history?.length===1&&!s.running&&!s.launching);
  assert.equal(done.latest.kind,'baseline');
  assert.equal(done.latest.reused,0);
  const currentWork=work(done.active),result=done.latest,plan=read(join(study(currentWork),'plan.json'));
  assert.equal(result.newGames,plan.expectedGames);
  assert.equal(plan.cardVersion,descriptor.cardVersion);
  assert.equal(plan.officialPoolSource,'official-pool:v'+descriptor.gameVersion+':'+descriptor.sourceCommit+':'+descriptor.release);
  assert.equal(plan.pool.catalogHash,descriptor.catalogSha256);
  assert.equal(plan.pool.rulesHash,descriptor.rulesHash);
  assert.notEqual(plan.hash,oldPlan.hash);
  assert.equal(new Set(plan.fixture.filter(f=>!f.combo&&f.style!=='inherited').map(f=>f.style)).size,16);
  assert.equal(existsSync(join(session,'research.lock')),false);
  assert.deepEqual(gameHashes(oldWork,archived),archiveHashes);
  const proof={platform:process.platform,os:release(),node:process.version,upgrade:['1.4.0','1.4.1'],
    archived:{cardVersion:oldPlan.cardVersion,games:archived.length,planHash:oldPlan.hash,previousRulesPreserved:true},
    pendingPublication:{keptOldEnvironment:true},corruptedDownload:{rejected:true,keptOldEnvironment:true},
    currentPool:{keptRunning:true},official:{gameVersion:'v'+descriptor.gameVersion,cardVersion:descriptor.cardVersion,
      sourceCommit:descriptor.sourceCommit,catalogSha256:descriptor.catalogSha256,rulesHash:descriptor.rulesHash,
      actualCardFiles:true,transport:'isolated fixture for verified official bytes',newGames:result.newGames,reused:result.reused,
      standardMatchups:16,planHash:plan.hash,journalHash:result.journalHash}};
  await page.screenshot({path:join(proofDir,'dashboard.png'),fullPage:true});
  writeFileSync(join(proofDir,'proof.json'),JSON.stringify(proof,null,2)+'\n');
  console.log('WAYRUNE_CARD_RELEASE_PROOF '+JSON.stringify(proof));
}finally{
  await browser.close();
  for(const server of servers)server.close();
}
