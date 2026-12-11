import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {arch,release} from 'node:os';
import {crc32} from 'node:zlib';
import {chromium} from 'playwright';

const [oldDirectory,transitionArg,outputArg]=process.argv.slice(2);
assert(oldDirectory&&transitionArg&&outputArg);
const root=resolve(oldDirectory),transition=resolve(transitionArg),output=resolve(outputArg),session=join(root,'wayrune-research-session');
const node=process.execPath,windows=process.platform==='win32',start=Date.now();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const load=path=>JSON.parse(readFileSync(path,'utf8'));
mkdirSync(output,{recursive:true});
const marker=join(root,'research-install','active-research.json');
const launch=join(root,'apps/cli/research-launch.mjs');
const exe=(cmd,args)=>new Promise((done,fail)=>{
  const proc=spawn(cmd,args,{cwd:root,env:{...process.env,WAYRUNE_NO_BROWSER:'1'},windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';proc.stdout.on('data',data=>stdout+=data);proc.stderr.on('data',data=>stderr+=data);
  proc.once('error',fail);proc.once('close',code=>code?fail(Error(stdout+' '+stderr+' exit '+code)):done(stdout));
});
async function until(func,ms=480_000){
  const deadline=Date.now()+ms;
  while(Date.now()<deadline){const value=await func();if(value)return value;await new Promise(done=>setTimeout(done,225));}
  throw Error('Timed out waiting for verified progress.');
}
const work=(sub,id)=>join(session,'environments',id,sub);
const rows=folder=>readdirSync(folder).filter(n=>/^\d{6}\.json$/.test(n)).sort().map(name=>readFileSync(join(folder,name),'utf8'));
function zipFiles(files){
  const local=[],central=[];let offset=0;
  for(const [name,text] of Object.entries(files)){
    const path=Buffer.from(name),data=Buffer.from(text),check=crc32(data),a=Buffer.alloc(30),b=Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt32LE(check,14);a.writeUInt32LE(data.length,18);a.writeUInt32LE(data.length,22);a.writeUInt16LE(path.length,26);
    b.writeUInt32LE(0x02014b50);b.writeUInt16LE(20,4);b.writeUInt16LE(20,6);b.writeUInt32LE(check,16);b.writeUInt32LE(data.length,20);b.writeUInt32LE(data.length,24);
    b.writeUInt16LE(path.length,28);b.writeUInt32LE(offset,42);
    local.push(a,path,data);central.push(b,path);offset+=a.length+path.length+data.length;
  }
  const index=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(central.length/2,8);
  end.writeUInt16LE(central.length/2,10);end.writeUInt32LE(index.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,index,end]);
}
function makeFixture(release){
  const manifest=load(join(release,'research-release.json'));
  const version=manifest.version.replace(/\d+$/,value=>String(Number(value)+1));
  const files=Object.fromEntries(Object.keys(manifest.files).map(name=>[name,readFileSync(join(release,name))]));
  const program={...load(join(release,'research-program.json')),version};
  files['research-program.json']=Buffer.from(JSON.stringify(program));manifest.files['research-program.json']=sha(files['research-program.json']);
  manifest.version=version;files['research-release.json']=Buffer.from(JSON.stringify(manifest));
  const bytes=zipFiles(files);
  return {version,bytes,info:{version,changes:['시험 채널 · 포장 버전만 변경'],zipSha256:sha(bytes),manifestSha256:sha(files['research-release.json']),
    download:'https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/Wayrune-AI-Research-'+version+'.zip'}};
}
const children=[];
async function launchFixtureUI(entry,fixture){
  const script=`
    import {startResearchUI} from ${JSON.stringify(pathToFileURL(join(dirname(entry),'research-ui.mjs')).href)};
    import {updateSource} from ${JSON.stringify(pathToFileURL(join(dirname(entry),'research-online.mjs')).href)};
    import {readFileSync} from 'node:fs';
    const [info,archive,mode,root,session]=process.argv.slice(1);
    const failure=()=>readFileSync(mode,'utf8').trim();
    const source=updateSource(async url=>{
      if(url.endsWith('/latest.json'))return new Response(readFileSync(info),{status:200});
      if(failure()==='network')throw Error('시험 네트워크 단절');
      return new Response(failure()==='hash'?'damaged ZIP':readFileSync(archive),{status:200});
    });
    const {openResearchUI}=await import(${JSON.stringify(pathToFileURL(join(dirname(entry),'research-online.mjs')).href)});
    startResearchUI({root,session,noOpen:true,source,relaunch:async (...args)=>{
      if(failure()==='boot')throw Error('시험 재실행 실패');
      return openResearchUI(...args);
    }});
  `;
  const info=join(output,'test-channel.json'),archive=join(output,'test-channel.zip'),mode=join(output,'test-mode');
  writeFileSync(info,JSON.stringify(fixture.info));writeFileSync(archive,fixture.bytes);writeFileSync(mode,'');
  const proc=spawn(node,['--input-type=module','-e',script,info,archive,mode,root,session],{cwd:root,windowsHide:true});
  children.push(proc);let stdout='',stderr='';proc.stdout.on('data',data=>stdout+=data);proc.stderr.on('data',data=>stderr+=data);
  const address=await until(()=>{if(proc.exitCode!==null)throw Error(stderr);return stdout.match(/WAYRUNE research UI (http:\/\/127\.0\.0\.1:\d+\/)/)?.[1];},25_000);
  return {address,mode};
}
const status=address=>fetch(address+'status').then(r=>r.json());

let browser;
try{
  // Start and stop a real 1.1.1 worker. The one-time transition works on
  // those exact bytes with the program still installed at its original path.
  const old=exe(node,[launch,'start',session,'120','10','1']);
  const oldActive=await until(()=>{
    const active=join(session,'active-pool.json');if(!existsSync(active))return;
    const id=load(active).id,path=join(work('autonomous',id),'progress.json');
    return existsSync(path)&&load(path).stored>=3?id:null;
  },60000);
  await exe(node,[launch,'stop',session]);await old;
  const oldFolder=join(work('autonomous',oldActive),'study-0001','games'),legacy=rows(oldFolder),legacyHash=sha(legacy.join(''));
  assert(legacy.length>=3);
  const started=windows?await exe('cmd.exe',['/d','/c',transition])
    :await exe(node,['--input-type=module','-e',`
       const prior=process.argv[1];process.argv[2]=prior;await import(${JSON.stringify(pathToFileURL(resolve('apps/cli/research-bootstrap.mjs')).href)});
     `,root]);
  const nextAddress=started.match(/WAYRUNE research UI (http:\/\/127\.0\.0\.1:\d+\/)/)?.[1];assert(nextAddress);
  const migration=await status(nextAddress),current=load(marker);
  assert.equal(migration.program,'1.2.0');
  assert.equal(migration.session,session);
  assert.equal(migration.running,false);
  assert(migration.previousLedger);
  assert.equal(sha(rows(oldFolder).join('')),legacyHash);

  const fixture=makeFixture(join(dirname(current.entry),'..','..'));
  const installedBefore=readFileSync(marker,'utf8'),ui=await launchFixtureUI(current.entry,fixture);
  browser=await chromium.launch({executablePath:process.env.WAYRUNE_CHROMIUM||undefined});
  const page=await browser.newPage();
  let updateClicks=0;
  page.on('request',request=>{if(request.method()==='POST'&&request.url().endsWith('/update'))updateClicks++;});
  await page.goto(ui.address);
  const button=page.getByRole('button',{name:'업데이트',exact:true});
  await button.waitFor();
  const failures=[];
  for(const mode of ['network','hash','boot']){
    writeFileSync(ui.mode,mode);
    await button.click();
    const state=await until(async()=>{const value=await status(ui.address);return value.upgrade?.state==='실패'&&!value.updating?value:null;});
    assert.equal(readFileSync(marker,'utf8'),installedBefore);
    assert.equal(sha(rows(oldFolder).join('')),legacyHash);
    assert.equal(state.running,false);failures.push(state.upgrade.error);
  }
  assert.match(failures[0],/단절/);assert.match(failures[1],/SHA-256/);assert.match(failures[2],/재실행 실패/);
  writeFileSync(ui.mode,'');
  await page.locator('[name="minutes"]').fill('');
  await page.getByRole('radio',{name:'무제한'}).check();
  assert(await page.locator('[name="minutes"]').isDisabled());
  await page.locator('[name="experiments"]').fill('2');
  await page.getByRole('button',{name:'연구 시작'}).click();
  const before=await until(async()=>{const value=await status(ui.address);return value.progress?.stored>=8&&value.running?value:null;},60000);
  const folder=join(work('autonomous-v2',before.active),'study-0001','games'),prefix=rows(folder);
  assert.equal(before.progress.remaining.minutes,null);
  const beforeGood=updateClicks;await button.click();
  const upgraded=await until(async()=>{
    const url=page.url();if(!url.startsWith('http://127.0.0.1:')||url.startsWith(ui.address))return;
    const value=await status(url);return value.program===fixture.version?{address:url,value}:null;
  },60000);
  assert.equal(updateClicks-beforeGood,1);
  assert.equal(upgraded.value.session,session);
  const handled=await until(async()=>{
    const state=await status(upgraded.address);
    assert(!state.workerError,state.workerError);
    return state.history?.length===2&&!state.running&&!state.launching?state:null;
  });
  const [first,second]=handled.history;
  assert.equal(second.parentId,first.id);assert.notEqual(second.kind,'baseline');
  assert(first.reused>=prefix.length);assert.equal(first.newGames+first.reused,rows(folder).length);
  assert.deepEqual(rows(folder).slice(0,prefix.length),prefix);
  assert.equal(new Set(rows(folder).map(value=>JSON.parse(value).key)).size,rows(folder).length);
  const frozen=load(join(dirname(folder),'plan.json'));
  assert.equal(frozen.startBudget.minutes,null);
  assert.equal(new Set(frozen.fixture.filter(f=>!f.combo&&f.style!=='inherited').map(f=>f.style)).size,16);
  assert(first.cohorts.miracle?.fixtures>0&&first.cohorts['health-burst']?.fixtures>0);
  assert.equal(load(marker).version,fixture.version);
  const actualWorkerProgram=handled.progress.workerProgram;
  assert.equal(actualWorkerProgram,fixture.version);
  assert.equal(sha(rows(oldFolder).join('')),legacyHash);
  const proof={platform:process.platform,os:release(),arch:arch(),node:process.version,wallSeconds:(Date.now()-start)/1000,
    transition:{from:'1.1.1',to:'1.2.0',saved:legacy.length,journalHash:legacyHash,didNotAutoStart:migration.running===false},
    button:{from:'1.2.0',to:fixture.version,manifest:sha(Buffer.from(JSON.stringify(fixture.info))),clicks:updateClicks-beforeGood,
      saved:prefix.length,reused:first.reused,newGames:first.newGames,sharedSession:true,unlimited:true,workerProgram:actualWorkerProgram,
      failures,results:handled.history.map(result=>({id:result.id,parentId:result.parentId,kind:result.kind,planHash:result.planHash,
        journalHash:result.journalHash,newGames:result.newGames,reused:result.reused,reason:result.decision.reason,verdict:result.verdict}))}};
  writeFileSync(join(output,'windows-proof.json'),JSON.stringify(proof,null,2)+'\n');
  await page.screenshot({path:join(output,'updated-ui.png'),fullPage:true});
  console.log('WAYRUNE_COMBO_PROOF '+JSON.stringify(proof));
}finally{
  await browser?.close();
  for(const child of children){
    if(windows&&child.pid&&child.exitCode===null)spawnSync('taskkill.exe',['/pid',String(child.pid),'/t','/f'],{stdio:'ignore',timeout:10000});
    else child.kill();
  }
}
