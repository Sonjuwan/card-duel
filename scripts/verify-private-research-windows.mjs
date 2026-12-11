import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {release} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from 'playwright';
import {syncTestRemote} from './research-sync-test-remote.mjs';

const [rootArg,distArg,recordArg]=process.argv.slice(2);
assert(rootArg&&distArg&&recordArg);
const root=resolve(rootArg),output=resolve(recordArg),dist=resolve(distArg),session=join(root,'wayrune-research-session');
mkdirSync(output,{recursive:true});
const remote=syncTestRemote();
const checksum=value=>createHash('sha256').update(value).digest('hex');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const ss=name=>join(root,'research-install',name);
const servers=new Set();
const token='github_pat_'+String(4).repeat(38);
const packageInfo=version=>read(join(dist,'info-'+version+'.json'));
const source=version=>({latest:async()=>packageInfo(version),download:async()=>readFileSync(join(dist,'Wayrune-AI-Research-'+version+'.zip'))});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage();
const proof={platform:process.platform,os:release(),runtime:process.version};
let url,version='1.2.0';
async function app(directory){
  const {startResearchUI}=await import(pathToFileURL(join(directory,'research-ui.mjs')).href);
  const server=startResearchUI({root,session,noOpen:true,source:source(version==='1.2.0'?'1.3.0':'1.3.1'),
    syncOptions:{api:remote.api},relaunch:async entry=>{
      version=read(ss('active-research.json')).version;
      return app(dirname(entry));
    }});
  servers.add(server);
  if(!server.listening)await new Promise((done,fail)=>{server.once('listening',done);server.once('error',fail);});
  url='http://127.0.0.1:'+server.address().port+'/';
  return url;
}
async function until(condition,timeout=420000){
  const start=Date.now();
  while(Date.now()-start<timeout){
    const status=await fetch(url+'status').then(r=>r.json());
    if(status.workerError)throw Error(status.workerError);
    if(status.upgrade?.error)throw Error(status.upgrade.error);
    if(condition(status))return status;
    await sleep(400);
  }
  const status=await fetch(url+'status').then(r=>r.json());
  console.log(JSON.stringify({state:status.state,progress:status.progress,sync:status.sync}).slice(0,5000));
  throw Error('Timed out waiting for research state.');
}
async function start(experiments){
  await page.locator('[value=unlimited]').check();
  await page.locator('[name=experiments]').fill(String(experiments));
  await page.locator('#start').click();
}
function currentDir(){
  return read(ss('active-research.json')).entry.replace(/[/\\][^/\\]+$/,'');
}
function activeFolder(work){
  return join(session,'environments',read(join(session,'active-pool.json')).id,work);
}
try{
  const legacyCli=join(root,'apps','cli');
  execFileSync(process.execPath,[join(legacyCli,'research-session.ts'),'select',session],{cwd:root});
  const legacyId=read(join(session,'active-pool.json')).id;
  const legacyBase=join(session,'environments',legacyId);
  const {info}=read(join(legacyBase,'environment.json'));
  const legacyWork=join(legacyBase,'autonomous-v2');
  mkdirSync(legacyWork,{recursive:true});
  const files=['research-match.ts','research-planner.ts','research-evidence.ts','research-autonomous.ts',
    'research-pool.ts','research-decks.ts','research-budget.mjs'];
  const runner=checksum(Buffer.concat(files.map(name=>readFileSync(join(legacyCli,name)))));
  const {catalogHash,rosterHash,rulesHash,policyHash}=info;
  writeFileSync(join(legacyWork,'campaign.json'),JSON.stringify({version:2,seedRoot:3921086084,runner,
    pool:{id:legacyId,catalogHash,rosterHash,rulesHash,policyHash}}));
  await app(legacyCli);
  await page.goto(url);
  await start(1);
  const legacy=await until(v=>v.history?.length===1&&!v.running&&!v.launching);
  const oldWork=activeFolder('autonomous-v2'),oldId=legacy.latest.id;
  const legacyPath=join(oldWork,oldId,'result.json'),legacyHash=checksum(readFileSync(legacyPath));

  await page.locator('#update').click();
  await until(v=>v.program==='1.3.0');
  await page.waitForURL(url);
  await page.locator('#github-connect').click();
  await page.locator('[name=repository]').fill(remote.repository);
  await page.locator('[name=credential]').fill(token);
  await page.locator('#github-save').click();
  const first=await until(v=>v.sync?.completed===1&&v.sync.pending===0);
  assert.match(first.sync.links[0].url,/github\.com\/fixture\/research-private/);
  assert(!readFileSync(join(session,'github-sync','connection.json'),'utf8').includes(token));
  assert.equal(checksum(readFileSync(legacyPath)),legacyHash);

  remote.online(false);
  await start(2);
  const two=await until(v=>v.history?.length===2&&!v.running&&!v.launching&&v.sync?.pending===2);
  assert.equal(two.history.every(study=>study.kind==='tune'),true);
  assert.equal(new Set(two.history.map(study=>study.decision.candidateHash)).size,2);
  assert.equal(two.history.every(study=>study.decision.parent.journal&&study.planHash),true);
  assert.equal(two.history.some(study=>study.parentChange),true);
  assert.equal(remote.files.size,1);
  proof.tuning=two.history.map(study=>({id:study.id,generation:study.decision.generation,kind:study.kind,
    parent:study.decision.parent.id,parentJournalHash:study.decision.parent.journal,hash:study.decision.candidateHash,
    change:study.decision.tuning,scene:study.parentChange,games:study.newGames,reused:study.reused,verdict:study.verdict,journalHash:study.journalHash}));
  proof.legacy={id:oldId,preservedSha256:legacyHash,backfillCommit:[...remote.files.values()][0].sha,games:legacy.latest.newGames};

  // Restart and then update a stopped session while leaving both reports queued.
  for(const server of servers)server.close();
  servers.clear();
  await app(currentDir());
  await page.goto(url);
  await until(v=>v.sync?.pending===2&&!v.running);
  await page.locator('#update').click();
  await until(v=>v.program==='1.3.1'&&v.sync?.pending===2&&!v.running);
  await page.waitForURL(url);
  assert.equal(checksum(readFileSync(legacyPath)),legacyHash);

  // Retry a permission failure, a concurrent commit, and a lost upload response.
  remote.online(true);remote.permission(false);
  await page.locator('#github-retry').click();
  await until(v=>v.sync?.pending===2&&v.sync.error.includes('쓰기 권한'));
  remote.permission(true);remote.concurrentCommit();
  await until(v=>v.sync?.pending===2&&v.sync.error.includes('409'));
  remote.loseNextResponse();
  await until(v=>v.sync?.completed===3&&v.sync.pending===0);
  assert.equal(remote.files.size,3);
  assert.equal(new Set(remote.commits).size,4);
  const outbox=join(session,'github-sync','outbox');
  for(const [path,file] of remote.files){
    const local=readFileSync(join(outbox,path.split('/').at(-1)));
    assert(Buffer.from(file.content,'base64').equals(local));
    const bundle=JSON.parse(local);
    assert.equal(bundle.sha256,checksum(JSON.stringify(bundle.payload)));
  }
  assert.equal(readdirSync(join(session,'github-sync','receipts')).length,3);
  proof.sync={remoteKind:'isolated-github-api-contract',queueBeforeRestart:2,queueAfterUpdate:2,verifiedFiles:remote.files.size,
    duplicateCommits:remote.commits.length-new Set(remote.commits).size,resultCommits:[...remote.files.values()].map(row=>row.sha),
    deniedWrite:true,concurrentCommit:true,lostResponse:true,storedToken:process.platform==='win32'?'DPAPI CurrentUser':'test'};
  await page.screenshot({path:join(output,'dashboard.png'),fullPage:true});
  writeFileSync(join(output,'proof.json'),JSON.stringify(proof,null,2)+'\n');
  console.log('WAYRUNE_SYNC_PROOF '+JSON.stringify(proof));
}finally{
  await browser.close();
  for(const server of servers)server.close();
}
