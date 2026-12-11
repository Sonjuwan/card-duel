import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {officialCardSource,officialCardStatus,synchronizeOfficialCards} from '../../cli/research-card-sync.ts';
import {hash,readPool,rulesHash} from '../../cli/research-pool.ts';
import {selectPool} from '../../cli/research-session.ts';

const bundle=readPool(),certifiedCommit='a'.repeat(40);
function fixture(){
  const cards=JSON.parse(bundle.raw.toString()) as {id:string;health:number}[];
  const card=cards.find(c=>c.id==='citadel_champion');
  assert(card);
  card.health+=1;
  const catalog=Buffer.from(JSON.stringify(cards));
  const roster=Buffer.from(JSON.stringify({...bundle.roster,version:'v0.41.0'}));
  const state={
    game:{version:'0.411.0',release:'b'.repeat(64)},
    info:{schema:1,gameVersion:'0.411.0',release:'b'.repeat(64),sourceCommit:certifiedCommit,cardVersion:'v0.41.0',
      catalogSha256:hash(catalog),rosterSha256:hash(roster),rulesHash,activeCards:403},
    catalog,roster,offline:false,downloads:0,
  };
  const source=officialCardSource(async (input,options)=>{
    assert.equal(options?.redirect,'error');
    if(state.offline)throw Error('오프라인 시험');
    const url=String(input);
    if(url==='https://sonjuwan.github.io/card-duel/ui-preview/version.json')return Response.json(state.game);
    const channel='https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/card-pools/';
    if(url===channel+'latest.json')return Response.json(state.info);
    state.downloads++;
    if(url===channel+'roster-'+state.info.rosterSha256+'.json')return new Response(Buffer.from(state.roster));
    assert.equal(url,'https://raw.githubusercontent.com/Sonjuwan/card-duel/'+certifiedCommit+'/data/cards/'+state.info.cardVersion+'.json');
    return new Response(Buffer.from(state.catalog));
  });
  return {state,source};
}

test('official card sync verifies the two sources and keeps all old checkpoint bytes',async()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-cards-'));
  try{
    const previous=selectPool(root,bundle,{policies:{parent:'A'},hypotheses:{use:'opening'}});
    const pointer=join(root,'active-pool.json'),previousBytes=readFileSync(pointer);
    const oldWork=join(root,'environments',previous.id,'autonomous-v3');
    mkdirSync(oldWork,{recursive:true});
    const checkpoint=join(oldWork,'progress.json');
    const oldProgress='{"state":"저장됨","stored":13}\n';
    writeFileSync(checkpoint,oldProgress);
    const {source,state}=fixture();
    let stops=0;
    const stop=async()=>{stops++;assert.deepEqual(readFileSync(pointer),previousBytes);};
    assert.equal((await officialCardStatus(root,source)).state,'available');
    state.game.version='0.412.0';
    assert.equal((await synchronizeOfficialCards(root,source,stop)).state,'pending');
    state.game.version=state.info.gameVersion;
    const goodRules=state.info.rulesHash;
    state.info.rulesHash='f'.repeat(64);
    assert.equal((await synchronizeOfficialCards(root,source,stop)).state,'incompatible');
    assert.equal(state.downloads,0);
    state.info.rulesHash=goodRules;
    state.offline=true;
    await assert.rejects(synchronizeOfficialCards(root,source,stop),/오프라인/);
    state.offline=false;
    const goodCatalog=state.catalog;
    state.catalog=Buffer.from('[]');
    await assert.rejects(synchronizeOfficialCards(root,source,stop),/SHA-256/);
    state.catalog=goodCatalog;
    assert.equal(stops,0);
    assert.deepEqual(readFileSync(pointer),previousBytes);

    const switched=await synchronizeOfficialCards(root,source,stop);
    assert.equal(switched.changed,true);
    assert.equal(stops,1);
    assert('changedDefinitions' in switched);
    assert.equal(switched.changedDefinitions,1);
    const active=JSON.parse(readFileSync(pointer,'utf8')).id;
    assert.notEqual(active,previous.id);
    const saved=JSON.parse(readFileSync(join(root,'environments',active,'environment.json'),'utf8'));
    assert.equal(saved.info.version,'v0.41.0');
    assert.equal(saved.parent,previous.id);
    assert.deepEqual(saved.changes,[{id:'citadel_champion',kind:'changed'}]);
    assert.equal(saved.inventory.policies.parent,'A');
    assert.equal(readFileSync(checkpoint,'utf8'),oldProgress);
    assert.equal(existsSync(join(root,'research.lock')),false);
    assert.equal((await synchronizeOfficialCards(root,source,stop)).changed,false);
    assert.equal(stops,1);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('a worker that acquires the lease before commit keeps its card environment',async()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-lease-'));
  try{
    selectPool(root,bundle);
    const active=join(root,'active-pool.json'),before=readFileSync(active);
    const lock=join(root,'research.lock');
    const {source}=fixture();
    await assert.rejects(synchronizeOfficialCards(root,source,async()=>{
      writeFileSync(lock,String(process.pid),{flag:'wx'});
    }),{code:'EEXIST'});
    assert.deepEqual(readFileSync(active),before);
    assert.equal(existsSync(lock),true);
    unlinkSync(lock);
  }finally{rmSync(root,{recursive:true,force:true});}
});
