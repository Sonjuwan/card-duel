import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bundleResearch,completedResearch,researchSync,windowsVault} from '../../cli/research-github.mjs';
import {syncTestRemote} from '../../../scripts/research-sync-test-remote.mjs';

const token='github_pat_'+String(3).repeat(32);
const vault={encrypt:async value=>value.split('').reverse().join(''),decrypt:async value=>value.split('').reverse().join('')};
const sha=s=>createHash('sha256').update(s).digest('hex');
const put=(path,data)=>writeFileSync(path,JSON.stringify(data));
function fixture(root,campaign='autonomous-v2',seed=17){
  const id='study-0006',env=sha('same approved pool'),home=join(root,'environments',env);
  const path=join(home,campaign,id);
  mkdirSync(join(path,'games'),{recursive:true});
  put(join(home,'environment.json'),{info:{version:'v0.38.0'}});
  const plan={id,pool:{id:env},fixture:[{seed,style:'aggression/big',
    deck:{heroClass:'mage',cards:['ember']},opponent:{heroClass:'druid',cards:['grove']}}],cells:[{cell:'A',arm:'A'}],
    expectedGames:2,mode:'development',settings:{profile:2},decision:{kind:'baseline',reason:'C:\\Users\\private'}};
  const hash=sha(JSON.stringify(plan));
  const rows=[0,1].map(seat=>({key:sha(JSON.stringify([hash,seed,seat,'A'])),seed,seat,cell:'A',arm:'A',lowFloor:seat===1,score:seat}));
  for(const [index,row] of rows.entries())put(join(path,'games',String(index).padStart(6,'0')+'.json'),row);
  put(join(path,'plan.json'),{...plan,hash});
  put(join(path,'result.json'),{id,planHash:hash,journalHash:sha(rows.map(row=>JSON.stringify(row)+'\n').join('')),newGames:2,reused:0,
    arbitrarySecret:'C:\\Users\\private',evidence:[]});
}

test('backfills and restores an append-only result after noise, outage, restart and lost acknowledgements',async()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-sync-'));
  try{
    fixture(root);
    const remote=syncTestRemote(),options={api:remote.api,vault};
    let sync=researchSync(root,options);
    await sync.tick();
    assert.equal(sync.status().pending,1);
    assert.equal(remote.commits.length,0);
    await assert.rejects(sync.connect('Sonjuwan/card-duel',token),/비공개 연구 저장소/);
    remote.visibility(false);await assert.rejects(sync.connect(remote.repository,token),/비공개 상태/);
    remote.visibility(true);await sync.connect(remote.repository,token);await sync.tick();
    assert.equal(sync.status().completed,1);
    assert.doesNotMatch(readFileSync(join(root,'github-sync','connection.json'),'utf8'),/github_pat_/);
    const [uploaded]=remote.files.values();
    const remoteBytes=Buffer.from(uploaded.content,'base64');
    assert.doesNotMatch(remoteBytes.toString(),/arbitrarySecret|Users|private/);
    const record=JSON.parse(remoteBytes);
    assert.equal(record.sha256,sha(JSON.stringify(record.payload)));
    assert.equal(record.payload.counts.standard.A.lowWins,1);
    const original=completedResearch(root)[0];
    const source=readFileSync(join(original.path,'result.json'));

    remote.online(false);fixture(root,'autonomous-v3',19);await sync.tick();
    assert.equal(sync.status().pending,1);
    sync.close();
    sync=researchSync(root,options);
    await sync.tick();assert.equal(sync.status().pending,1);
    remote.online(true);remote.permission(false);await sync.tick();assert.match(sync.status().error,/쓰기 권한/);
    remote.permission(true);remote.visibility(false);await sync.tick();assert.match(sync.status().error,/비공개 상태/);
    remote.visibility(true);remote.concurrentCommit();await sync.tick();
    assert.equal(sync.status().pending,1);
    remote.loseNextResponse();await sync.tick();
    assert.equal(sync.status().pending,1);
    sync.close();
    sync=researchSync(root,options);await sync.tick();
    assert.equal(sync.status().completed,2);
    assert.equal(sync.status().pending,0);
    assert.equal(remote.files.size,2);
    assert.equal(new Set(remote.commits).size,3);
    assert.deepEqual(readFileSync(join(original.path,'result.json')),source);
    assert.equal(readdirSync(join(root,'github-sync','receipts')).length,2);
    for(const study of completedResearch(root))assert.equal(bundleResearch(study).payload.study,'study-0006');
    sync.close();
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('a remote ID with different bytes is left intact and other designs can still sync',async()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-conflict-'));
  try{
    fixture(root);fixture(root,'autonomous-v3',39);
    const remote=syncTestRemote(),sync=researchSync(root,{api:remote.api,vault});
    const conflict=bundleResearch(completedResearch(root)[0]),key='experiments/'+conflict.payload.experimentId+'.json';
    remote.files.set(key,{sha:'8'.repeat(40),content:Buffer.from('previous experiment').toString('base64')});
    await sync.connect(remote.repository,token);await sync.tick();
    assert.equal(sync.status().pending,1);
    assert.equal(sync.status().completed,1);
    assert.match(sync.status().error,/다른 내용/);
    assert.equal(Buffer.from(remote.files.get(key).content,'base64').toString(),'previous experiment');
    sync.close();
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('Windows DPAPI CurrentUser round trips without plaintext', {skip:process.platform!=='win32'}, async()=>{
  const protectedBytes=await windowsVault.encrypt(token);
  assert.doesNotMatch(protectedBytes,/github_pat_/);
  assert.equal(await windowsVault.decrypt(protectedBytes),token);
});

test('old pilot results retain known source version and remain outside the current 16 matchups',()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-old-pilot-'));
  try{
    const env=sha('previous approved pool'),path=join(root,'environments',env,'runs',sha('pilot'));
    mkdirSync(path,{recursive:true});
    const identity={pool:{programVersion:'1.0.1',version:'v0.36.0'},mode:'development',phase:'a',settings:{nodes:36}};
    const planHash=sha(JSON.stringify(identity)),id='aggression/big/0',seed=117;
    const cases=[{id,style:'aggression',opponentStyle:'big',seed}];
    put(join(path,'baseline.jsonl.plan.json'),{identity,cases,planHash,jobs:2});
    const rows=[0,1].map(seat=>({id,seed,seat,style:'aggression',cell:'A',score:seat,
      key:sha(JSON.stringify([planHash,id,seed,seat,'A']))}));
    writeFileSync(join(path,'baseline.jsonl'),rows.map(row=>JSON.stringify(row)+'\n').join(''));
    const summary={target:2,newGames:1,reused:0,planHash,checkpoint:'C:\\Users\\private'};
    put(join(path,'baseline.json'),summary);
    assert.equal(completedResearch(root).length,0);
    put(join(path,'baseline.json'),{...summary,reused:1});
    const {payload}=bundleResearch(completedResearch(root)[0]);
    assert.equal(payload.environment.program,'1.0.1');
    assert.equal(payload.standard,null);
    assert.equal(payload.counts.historical.A.wins,1);
    assert.doesNotMatch(JSON.stringify(payload),/Users|checkpoint/);
  }finally{rmSync(root,{recursive:true,force:true});}
});
