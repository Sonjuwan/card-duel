import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {platform,release,arch} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

const [bundleArg,evidenceArg,legacyArg]=process.argv.slice(2);
assert(bundleArg&&evidenceArg);
const bundle=resolve(bundleArg),output=resolve(evidenceArg);
mkdirSync(output,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const windows=process.platform==='win32';
const children=new Set();
let browser;
const program='START-APPROVED-RESEARCH.cmd', updater='RESEARCH-UPDATE.cmd';
const startAt=new Date().toISOString(),clock=performance.now();
function closeUI(child){
  if(child.exitCode!==null||child.signalCode!==null)return;
  if(windows&&child.pid)spawnSync('taskkill.exe',['/pid',String(child.pid),'/t','/f'],{stdio:'ignore',timeout:10_000});
  else child.kill();
}
function run(cwd,bat,args){
  const invocation=windows?['cmd.exe',['/d','/c',bat,...args]]
    :[process.execPath,[bat===updater?'apps/cli/research-update.mjs':'apps/cli/research-launch.mjs',...args]];
  const result=spawnSync(invocation[0],invocation[1],{cwd,encoding:'utf8',timeout:60_000});
  if(result.error)throw result.error;
  return result;
}
async function ui(session){
  const argv=windows?['cmd.exe',['/d','/c',program,'ui',session,'--no-open']]
    :[process.execPath,['apps/cli/research-ui.mjs',session,'--no-open']];
  const processHandle=spawn(argv[0],argv[1],{cwd:bundle,stdio:['ignore','pipe','pipe'],windowsHide:true});
  children.add(processHandle);
  let text='', stderr='';
  processHandle.stderr.setEncoding('utf8').on('data',data=>stderr+=data);
  const address=await new Promise((done,fail)=>{
    const timer=setTimeout(()=>fail(Error('UI not ready: '+stderr)),30_000);
    processHandle.once('error',fail);
    processHandle.once('close',code=>fail(Error('UI exited '+code+' '+stderr)));
    processHandle.stdout.setEncoding('utf8').on('data',data=>{
      text+=data;
      const match=text.match(/WAYRUNE research UI (http:\/\/127\.0\.0\.1:\d+\/)/);
      if(match){clearTimeout(timer);done(match[1]);}
    });
  });
  const page=await browser.newPage();
  const offsite=[];
  await page.route('**/*',route=>{
    if(route.request().url().startsWith(address))return route.continue();
    offsite.push(route.request().url());return route.abort();
  });
  let clicks=0;
  page.on('request',request=>{if(request.method()==='POST'&&request.url()===address+'start')clicks++;});
  await page.goto(address);
  await page.getByRole('button',{name:'연구 시작'}).waitFor();
  return {page,offsite,clicks:()=>clicks,address,processHandle};
}
async function status(instance){
  const value=await fetch(instance.address+'status').then(r=>r.json());
  assert(!value.error,value.error);
  assert(!value.workerError,value.workerError);
  return value;
}
async function until(instance,condition,ms=480_000){
  const deadline=Date.now()+ms;
  while(Date.now()<deadline){
    const current=await status(instance);
    if(condition(current))return current;
    await new Promise(done=>setTimeout(done,400));
  }
  throw Error('Research timeout: '+JSON.stringify(await status(instance)));
}
const work=(session,id)=>join(bundle,session,'environments',id,'autonomous');
const entries=directory=>readdirSync(directory).filter(name=>/^\d{6}\.json$/.test(name)).sort().map(name=>read(join(directory,name)));
const bytes=rows=>rows.map(row=>JSON.stringify(row)+'\n').join('');
const manifestRoot=join(bundle,'research-release.json');
assert.equal(read(manifestRoot).activeCards,403);

try{
  browser=await chromium.launch({executablePath:process.env.WAYRUNE_CHROMIUM||undefined});
  const handoff=await ui('handoff-session');
  await handoff.page.locator('[name="experiments"]').fill('2');
  await handoff.page.getByRole('button',{name:'연구 시작'}).click();
  const final=await until(handoff,s=>s.history.length===2&&!s.running&&!s.launching);
  assert.equal(handoff.clicks(),1);
  assert.deepEqual(handoff.offsite,[]);
  assert.equal(final.approved.version,'v0.38.0');
  assert.equal(final.approved.activeCards,403);
  const [first,next]=final.history;
  assert.equal(first.kind,'baseline');
  assert.notEqual(next.kind,first.kind);
  assert.equal(next.parentId,first.id);
  assert(next.decision.reason&&next.decision.alternatives.length);
  assert(Date.parse(next.startedAt)>=Date.parse(first.endedAt));
  assert.equal(first.policy,'A');assert.equal(next.policy,'A');
  const homedir=work('handoff-session',final.active),used=new Set(),seeds=new Set();
  for(const result of [first,next]){
    const source=join(homedir,result.id),plan=read(join(source,'plan.json')),rows=entries(join(source,'games'));
    assert.equal(rows.length,result.newGames+result.reused);
    assert.equal(rows.length,plan.expectedGames);
    assert.equal(result.reused,0);
    assert.equal(sha(bytes(rows)),result.journalHash);
    for(const row of rows){assert(!used.has(row.key));used.add(row.key);}
    for(const fixture of plan.fixture){assert(!seeds.has(fixture.seed));seeds.add(fixture.seed);}
    cpSync(source,join(output,result.id),{recursive:true});
  }
  await handoff.page.locator('#history tr').nth(1).waitFor();
  await handoff.page.screenshot({path:join(output,'dashboard.png'),fullPage:true});
  await handoff.page.close();

  const before=await ui('recovery-session');
  await before.page.locator('[name="experiments"]').fill('1');
  await before.page.getByRole('button',{name:'연구 시작'}).click();
  const live=await until(before,s=>s.running&&s.progress?.stored>=2,60_000);
  await before.page.getByRole('button',{name:'저장 후 중지'}).click();
  const stopped=await until(before,s=>!s.running&&!s.launching&&s.state==='저장됨',60_000);
  const recovery=work('recovery-session',live.active);
  const games=join(recovery,'study-0001','games');
  const prefix=entries(games);
  assert(prefix.length>=2&&prefix.length<stopped.progress.total);
  assert.equal(stopped.progress.stored,prefix.length);
  await before.page.close();
  closeUI(before.processHandle);

  // A packaging-only update exercises the same committed game science under
  // another program version. Its files and metadata exist only in this test.
  const updated=join(bundle,'validation-candidate');
  const manifest=read(manifestRoot);
  mkdirSync(updated);
  for(const name of Object.keys(manifest.files)){
    const parts=name.split('/');
    mkdirSync(join(updated,...parts.slice(0,-1)),{recursive:true});
    cpSync(join(bundle,name),join(updated,name));
  }
  const fixtureVersion=manifest.version.replace(/\d+$/,patch=>String(Number(patch)+1));
  const candidateProgram={...read(join(updated,'research-program.json')),version:fixtureVersion};
  const programBytes=JSON.stringify(candidateProgram,null,2)+'\n';
  writeFileSync(join(updated,'research-program.json'),programBytes);
  const nextManifest={...manifest,version:fixtureVersion,files:{...manifest.files,'research-program.json':sha(programBytes)}};
  const nextBytes=JSON.stringify(nextManifest,null,2)+'\n';
  writeFileSync(join(updated,'research-release.json'),nextBytes);
  const digest=sha(nextBytes),marker=join(bundle,'research-install','active-research.json');
  const install=run(bundle,updater,['apply','validation-candidate',digest,'research-install','recovery-session']);
  assert.equal(install.status,0,install.stderr);
  const installed=readFileSync(marker,'utf8');
  const failedUpdate=run(bundle,updater,['apply','validation-candidate','a'.repeat(64),'research-install','recovery-session']);
  assert.notEqual(failedUpdate.status,0);
  assert.equal(readFileSync(marker,'utf8'),installed);
  assert.deepEqual(entries(games),prefix);

  const restarted=await ui('recovery-session');
  assert.equal((await status(restarted)).program,fixtureVersion);
  await restarted.page.locator('[name="experiments"]').fill('1');
  await restarted.page.getByRole('button',{name:'연구 시작'}).click();
  const after=await until(restarted,s=>s.history.length===1&&!s.running&&!s.launching);
  const recovered=entries(games);
  assert.deepEqual(recovered.slice(0,prefix.length),prefix);
  assert.equal(after.latest.reused,prefix.length);
  assert.equal(after.latest.newGames+prefix.length,recovered.length);
  assert.equal(new Set(recovered.map(row=>row.key)).size,recovered.length);
  assert.equal(sha(bytes(recovered)),after.latest.journalHash);
  const rollback=run(bundle,updater,['rollback','research-install','recovery-session']);
  assert.equal(rollback.status,0,rollback.stderr);
  assert(!existsSync(marker));
  assert.deepEqual(entries(games),recovered);

  let migration=null;
  if(legacyArg){
    const legacy=resolve(legacyArg);
    const old=run(legacy,program,['start','legacy-session','1','1']);
    assert.equal(old.status,0,old.stderr);
    cpSync(join(legacy,'legacy-session'),join(bundle,'legacy-session'),{recursive:true});
    const pool=read(join(bundle,'legacy-session','active-pool.json')).id;
    const env=join(bundle,'legacy-session','environments',pool),runs=join(env,'runs');
    const [runId]=readdirSync(runs);
    const oldJournal=join(runs,runId,'baseline.jsonl'),original=readFileSync(oldJournal);
    const migrationUI=await ui('legacy-session');
    await migrationUI.page.locator('[name="experiments"]').fill('1');
    await migrationUI.page.getByRole('button',{name:'연구 시작'}).click();
    const moved=await until(migrationUI,s=>s.active!==pool&&s.progress?.stored>=2,60_000);
    await migrationUI.page.getByRole('button',{name:'저장 후 중지'}).click();
    await until(migrationUI,s=>!s.running&&!s.launching&&s.state==='저장됨',60_000);
    assert.deepEqual(readFileSync(oldJournal),original);
    const newEnv=read(join(bundle,'legacy-session','environments',moved.active,'environment.json'));
    assert.equal(newEnv.parent,pool);assert.equal(newEnv.info.activeCards,403);
    const oldEnv=read(join(env,'environment.json'));
    assert.deepEqual(newEnv.inventory,oldEnv.inventory);
    migration={prior:oldEnv.info.version,next:newEnv.info.version,oldJournalSha256:sha(original),carriedDecks:Object.keys(newEnv.decks).length};
  }
  const proof={platform:platform(),osRelease:release(),architecture:arch(),node:process.version,
    launcher:windows?'packaged CMD + local dashboard':'packaged Node entry + local dashboard',
    startedAt:startAt,wallSeconds:(performance.now()-clock)/1000,program:manifest.version,
    manifestSha256:sha(readFileSync(manifestRoot)),pool:final.approved,firstStartRequests:handoff.clicks(),
    outboundBrowserRequests:handoff.offsite,results:[first,next],
    recovery:{saved:prefix.length,resumed:after.latest.newGames,reused:after.latest.reused,programFixture:fixtureVersion,
      prefixSha256:sha(bytes(prefix)),finalSha256:after.latest.journalHash,corruptUpdateRejected:true,rollbackKeptAllGames:true},migration};
  writeFileSync(join(output,'handoff-proof.json'),JSON.stringify(proof,null,2)+'\n');
  console.log(JSON.stringify({platform:proof.platform,wallSeconds:proof.wallSeconds,
    results:proof.results.map(({id,kind,newGames,reused,journalHash,decision})=>({id,kind,newGames,reused,journalHash,reason:decision.reason})),
    recovery:proof.recovery,migration},null,2));
}finally{
  await browser?.close();
  for(const child of children)closeUI(child);
}
