import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { strategicDeck } from '../../../packages/engine/src/index.ts';
import { loadBundledCards } from './cards.ts';
import { digest, folderSnapshot, History, makeSnapshot } from './history.ts';
import { defaults, gameKey, matchupAt, Research } from './research.ts';
import type { GameJob } from './game.ts';
import { download, githubRepository, publish, SyncQueue } from './sync.ts';

const tiny={...defaults,candidates:[2,1,1],groups:[1,1,1],nodes:2,independent:1,cpu:100};
const comparable=(value:unknown)=>JSON.stringify(value,(key,item)=>['cpuMicros','savedAt'].includes(key)?undefined:item);
function sandbox() {
  const base=mkdtempSync(join(tmpdir(),'t032-sync-'));
  return {base,close:()=>rmSync(base,{recursive:true,force:true})};
}
const localGit=(cwd:string,...args:string[])=>execFileSync('git',args,{cwd,encoding:'utf8'});

test('original files are read-only, second import deduplicates, and a compatible checkpoint resumes exactly',async()=>{
  const sandboxed=sandbox();
  try {
    const cards=loadBundledCards();
    assert.equal(cards.count,382);
    assert.equal(Object.values(cards.catalog).filter(card=>card.kind!=='coin'&&card.class==='pirate'&&card.collectible!==false).length,25);
    const source=new Research(cards,tiny,join(sandboxed.base,'wayrune-t032-data'));
    await source.step();
    await source.step();
    const frozen=readFileSync(source.path,'utf8');
    const history=new History(join(sandboxed.base,'destination'));
    const raw=JSON.stringify(folderSnapshot(join(sandboxed.base,'wayrune-t032-data'),history.directory));
    const first=history.import(raw);
    assert.deepEqual(first.resumed,[cards.hash]);
    assert.equal(history.entries[0].files[0].compatible,true);
    assert.equal(history.import(raw).resumed.length,0);
    assert.equal(history.entries.length,1);
    assert.equal(history.totals(cards.hash,source.ledger.played,source.ledger.cache).previous,source.ledger.played);
    assert.equal(readFileSync(source.path,'utf8'),frozen);
    const resumed=new Research(cards,tiny,history.directory);
    const restarted=new History(history.directory);
    resumed.inheritedLookup=key=>restarted.getGame(key);
    assert.equal(comparable(source.ledger),comparable(resumed.ledger));
    while(source.ledger.cursor<2) await source.step();
    while(resumed.ledger.cursor<2) await resumed.step();
    assert.equal(comparable(source.ledger),comparable(resumed.ledger));
    assert.equal(Object.keys(resumed.ledger.cache).length,resumed.ledger.played);
  } finally {sandboxed.close();}
});

test('reuse requires every keyed condition, and imported independent samples stay out of new reviews',async()=>{
  const sandboxed=sandbox();
  try {
    const cards=loadBundledCards();
    const source=new Research(cards,tiny,join(sandboxed.base,'source'));
    while(source.ledger.cursor===0) await source.step();
    const snapshot=folderSnapshot(join(sandboxed.base,'source'),new History(join(sandboxed.base,'reference')).directory);
    const history=new History(join(sandboxed.base,'target'));
    history.import(JSON.stringify(snapshot),false);
    const fixture=matchupAt(1,0);
    const seed=tiny.seed;
    const job:GameJob={seed,seat:0,own:fixture.own,nodes:tiny.nodes,trace:false,strength:0,
      decks:[strategicDeck(cards.catalog,fixture.ownHero,'aggression',seed),
        strategicDeck(cards.catalog,fixture.opponentHero,'aggression',seed)]};
    const original=gameKey(cards.hash,false,job);
    assert.ok(history.getGame(original));
    for(const key of [
      gameKey('0'.repeat(64),false,job),
      gameKey(cards.hash,false,job,'changed-engine'),
      gameKey(cards.hash,false,{...job,strength:.9}),
      gameKey(cards.hash,false,{...job,decks:[job.decks[1],job.decks[0]]}),
      gameKey(cards.hash,false,{...job,seed:1234}),
      gameKey(cards.hash,false,{...job,nodes:tiny.nodes+1}),
      gameKey(cards.hash,true,job),
    ]) { assert.notEqual(key,original);assert.equal(history.getGame(key),undefined); }
    const otherSeat=gameKey(cards.hash,false,{...job,seat:1});
    assert.notEqual(otherSeat,original);
    assert.equal(history.getGame(otherSeat)?.candidateSeat,1);
    const onlyOne=structuredClone(source.ledger);
    onlyOne.active=null;
    onlyOne.results=[];
    onlyOne.cache={[original]:source.ledger.cache[original]};
    onlyOne.played=1;
    const seatHistory=new History(join(sandboxed.base,'single-seat'));
    seatHistory.import(JSON.stringify(makeSnapshot(snapshot.origin,[{
      name:cards.hash+'.t032-v2.json',text:JSON.stringify(onlyOne),
    }])),false);
    assert.ok(seatHistory.getGame(original));
    assert.equal(seatHistory.getGame(otherSeat),undefined);
    const fresh=new Research(cards,tiny,history.directory);
    fresh.inheritedLookup=key=>history.getGame(key);
    while(fresh.ledger.cursor===0) await fresh.step();
    assert.equal(fresh.ledger.played,4);
    assert.ok(fresh.ledger.reused>=4);
    const [result]=fresh.ledger.results;
    assert.ok(result.developmentGroups.every(group=>group.games.every(key=>Object.hasOwn(fresh.ledger.inheritedGames??{},key))));
    assert.ok(result.independentEvidence.every(group=>group.games.every(key=>Object.hasOwn(fresh.ledger.cache,key))));
    const changed=structuredClone(snapshot);
    const checkpoint=changed.files.find(file=>file.name===cards.hash+'.t032-v2.json')!;
    const corrupt=JSON.parse(checkpoint.text);
    corrupt.protocol='unknown-history-only';
    const raw=JSON.stringify(makeSnapshot(snapshot.origin,[{name:checkpoint.name,text:JSON.stringify(corrupt)}]));
    const legacy=new History(join(sandboxed.base,'legacy'));
    assert.deepEqual(legacy.import(raw).resumed,[]);
    assert.equal(legacy.getGame(original),undefined);
    assert.equal(legacy.entries.length,1);
  } finally {sandboxed.close();}
});

test('local Git simulates offline queue, restart, duplicate delivery, concurrent PCs, corruption and empty restore',async()=>{
  const sandboxed=sandbox();
  try {
    await assert.rejects(githubRepository(sandboxed.base,'Sonjuwan/card-duel',true),/별개/);
    await assert.rejects(githubRepository(sandboxed.base,'https://github.com/example/research',true),/별개/);
    const cards=loadBundledCards();
    const folder=join(sandboxed.base,'pc-a');
    const history=new History(folder);
    const research=new Research(cards,tiny,folder);
    await research.step();
    const first=JSON.stringify(history.snapshot(cards,research.path));
    const bare=join(sandboxed.base,'research.git');
    mkdirSync(bare);
    localGit(bare,'init','--bare','-q');
    let online=false;
    const remote={url:pathToFileURL(bare).href,local:true,verify:async()=>{
      if(!online) throw Error('테스트 네트워크 끊김');
    }};
    let queue=new SyncQueue(folder,{id:22,remote});
    assert.equal(queue.state().enabled,false);
    await queue.configure('example/private',1);
    queue.enqueue(cards.hash,research.ledger.played,()=>first,true);
    queue.retry();
    await queue.settled();
    assert.equal(queue.state().pending,1);
    assert.match(queue.state().failure??'',/네트워크/);
    online=true;
    // Terminate a real queue process at its pre-push gate. No in-memory
    // state from that process is needed when the queued job is reopened.
    const module=new URL('./sync.ts',import.meta.url).href;
    const script=`import { SyncQueue } from ${JSON.stringify(module)};
      let checks=0;
      const q=new SyncQueue(process.argv[1],{id:22,remote:{url:process.argv[2],local:true,verify:async()=>{
        if(++checks===2) { console.log('pre-push'); await new Promise(()=>{}); }
      }}});
      q.retry();
      setInterval(()=>{},1000);`;
    const child=spawn(process.execPath,['--input-type=module','-e',script,folder,remote.url],{stdio:['ignore','pipe','inherit']});
    try {
      const [message]=await once(child.stdout,'data',{signal:AbortSignal.timeout(15000)});
      assert.match(String(message),/pre-push/);
    } finally {
      const closed=once(child,'exit');
      child.kill('SIGKILL');
      await closed;
    }
    assert.equal(queue.state().pending,1);
    // The upload reached the remote before the originating process could
    // remove its pending job. Recovery should acknowledge the same commit.
    await publish(queue.repository,remote,first);
    const uploaded=localGit(bare,'rev-parse','wayrune-research');
    queue=new SyncQueue(folder,{id:22,remote});
    queue.retry();
    await queue.settled();
    assert.equal(queue.state().pending,0);
    assert.ok(queue.state().lastSuccess);
    assert.equal(localGit(bare,'rev-parse','wayrune-research'),uploaded);
    const empty=new History(join(sandboxed.base,'new-pc'));
    let remoteSnapshots=await queue.restore('example/private');
    assert.deepEqual(empty.restore(remoteSnapshots).resumed,[cards.hash]);
    assert.equal(comparable(new Research(cards,tiny,empty.directory).ledger),comparable(research.ledger));
    const other=new History(join(sandboxed.base,'pc-b'));
    const divergent=new Research(cards,{...tiny,seed:872},other.directory);
    await divergent.step();
    const second=JSON.stringify(other.snapshot(cards,divergent.path));
    await research.step();
    const third=JSON.stringify(history.snapshot(cards,research.path));
    const b=new SyncQueue(other.directory,{id:22,remote});
    await b.configure('example/private',1);
    b.enqueue(cards.hash,divergent.ledger.played,()=>second,true);
    queue.enqueue(cards.hash,research.ledger.played,()=>third,true);
    queue.retry();b.retry();
    await Promise.all([queue.settled(),b.settled()]);
    assert.equal(queue.state().pending+b.state().pending,0);
    remoteSnapshots=await download(queue.repository,remote);
    assert.equal(remoteSnapshots.length,3);
    const conflict=new History(join(sandboxed.base,'conflict'));
    assert.equal(conflict.restore(remoteSnapshots).multiple,true);
    assert.equal(conflict.entries.length,3);
    assert.equal(existsSync(new Research(cards,tiny,conflict.directory).path),false);
    assert.deepEqual(conflict.resume(digest(third)).resumed,[cards.hash]);
    assert.deepEqual(conflict.resume(digest(second)).held,[cards.hash]);
    const filename=cards.hash+'.t032-v2.json';
    assert.equal(readFileSync(join(conflict.directory,filename),'utf8'),readFileSync(research.path,'utf8'));
    const damaged=JSON.parse(first);
    damaged.files[0].text+=' ';
    assert.throws(()=>conflict.import(JSON.stringify(damaged)),/무결성/);
    assert.equal(readdirSync(conflict.archive).length,3);
  } finally {sandboxed.close();}
});
