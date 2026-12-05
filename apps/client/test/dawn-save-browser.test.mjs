import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('Dawn journey saves keep slots separate and settle a pending battle once',{timeout:30000},async()=>{
  const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0}});
  await server.listen(0);
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  try{
    const page=await browser.newPage();
    const port=server.httpServer.address().port;
    await page.goto(`http://127.0.0.1:${port}/package.json`);
    const result=await page.evaluate(async()=>{
      const {DawnSaveStore}=await import('/apps/client/src/dawn-save.ts');
      const store=new DawnSaveStore('dawn-browser-test');
      const before=await store.read(1);
      await store.startJourney(1,123);
      await store.startJourney(2,321);
      const battle=await store.startBattle(1,'adventure');
      const resumed=await new DawnSaveStore('dawn-browser-test').read(1);
      const receipts=await Promise.all([
        store.finishBattle(1,battle.battle.id,'win'),
        store.finishBattle(1,battle.battle.id,'win'),
      ]);
      return {before,battle,resumed,receipts,saved:await store.read(1),other:await store.read(2)};
    });
    assert.equal(result.before,null);
    assert.deepEqual(result.resumed,result.battle);
    assert.deepEqual(result.receipts,[result.saved,result.saved]);
    assert.equal(result.saved.regularWins,1);
    assert.equal(result.saved.stageXp,44);
    assert.equal(result.other.seed,321);
    assert.equal(result.other.regularWins,0);
  }finally{
    await browser.close();
    await server.close();
  }
});

test('Dawn restores a played turn and atomically settles an engine victory',{timeout:30000},async()=>{
  const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0}});
  await server.listen(0);
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  try{
    const page=await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/package.json`);
    const result=await page.evaluate(async()=>{
      const {DawnSaveStore}=await import('/apps/client/src/dawn-save.ts');
      const {newDawnDuel,restoreDawnDuel}=await import('/apps/client/src/dawn-duel.ts');
      const {dawnDeckPool}=await import('/packages/campaign/decks.ts');
      const {dawnMatchCatalog}=await import('/packages/campaign/match.ts');
      const {applyAction,createCatalog,strategicDeck}=await import('/packages/engine/src/index.ts');
      const catalog=createCatalog(await (await fetch('/data/cards/v0.31.0.json')).json());
      const initialPool=new Set(dawnDeckPool(0));
      const unlocked=Object.fromEntries(Object.entries(catalog).filter(([id])=>initialPool.has(id)));
      const deck=strategicDeck(unlocked,'mage','aggression',23);
      const hash='a'.repeat(64);
      const store=new DawnSaveStore('dawn-played-turn-test');
      await store.startJourney(1,19);
      let duel;
      const opened=await store.openMatch(1,'adventure',catalog,journey=>{
        duel=newDawnDuel(journey,catalog,deck,hash,'instant');
        return duel.checkpoint();
      });
      const play=async action=>{
        const revision=duel.view().state.revision;
        if(duel.botReady())duel.botStep([action]);
        else duel.act(revision,action);
        return store.saveTurn(1,revision,duel.checkpoint());
      };
      await play({type:'mulligan',replace:[]});
      await play({type:'mulligan',replace:[]});
      const played=await play({type:'endTurn'});
      const frozen=await new DawnSaveStore('dawn-played-turn-test').read(1);
      const restored=restoreDawnDuel(frozen,catalog,frozen.checkpoint,hash);
      const matches=JSON.stringify(restored.checkpoint(0))===JSON.stringify(duel.checkpoint(0));
      const stale=await Promise.allSettled([store.saveTurn(1,opened.checkpoint.summary.revision,played.checkpoint)]);
      const checkpoint=restored.checkpoint();
      const revision=checkpoint.state.revision;
      const {catalog:_,...state}=applyAction({...checkpoint.state,catalog:dawnMatchCatalog(catalog,frozen.battle)},1,{type:'concede'});
      const won={...checkpoint,state,summary:{...checkpoint.summary,phase:state.phase,revision:state.revision}};
      const receipts=await Promise.allSettled([store.saveTurn(1,revision,won),store.saveTurn(1,revision,won)]);
      const saved=await store.read(1);
      return {matches,activeTurn:played.checkpoint.state.turn,stale:stale[0].status,results:receipts.map(entry=>entry.status).sort(),
        saved:{wins:saved.regularWins,xp:saved.stageXp,battle:saved.battle??null,checkpoint:saved.checkpoint??null}};
    });
    assert.deepEqual(result,{matches:true,activeTurn:2,stale:'rejected',results:['fulfilled','rejected'],
      saved:{wins:1,xp:44,battle:null,checkpoint:null}});
  }finally{
    await browser.close();
    await server.close();
  }
});

test('D389 creates real ranked and practice checkpoints across all 25 honor ranks',{timeout:90000},async()=>{
  const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0}});
  await server.listen(0);
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  try{
    const page=await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/package.json`);
    const result=await page.evaluate(async()=>{
      const {DawnSaveStore}=await import('/apps/client/src/dawn-save.ts');
      const {newDawnDuel,restoreDawnDuel}=await import('/apps/client/src/dawn-duel.ts');
      const {basicDeck}=await import('/packages/basic-decks.ts');
      const {dawnRank,dawnRankLevels,dawnStages}=await import('/packages/campaign/design.ts');
      const {dawnUnlockIndex,finishDawnBattle,newDawnProgress}=await import('/packages/campaign/progress.ts');
      const {dawnDeckPool}=await import('/packages/campaign/decks.ts');
      const {dawnMatchCatalog}=await import('/packages/campaign/match.ts');
      const {applyAction}=await import('/packages/engine/src/index.ts');
      const data=await import('/apps/client/src/data.ts');
      const raw=await (await fetch('/data/cards/v0.34.0.json')).json(),hash='b'.repeat(64);
      data.loadPublicCatalog(raw,hash,true);
      const base=data.catalog;
      const name='t133-arena-ranks',store=new DawnSaveStore(name);
      await store.startJourney(1,198);
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open(name);
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      const write=progress=>new Promise((resolve,reject)=>{
        const tx=db.transaction('journeys','readwrite');
        tx.objectStore('journeys').put(progress);
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error);
      });
      const progressAt=(rankPoints,stage=dawnStages.find(s=>s.arena_cumulative_points_required>rankPoints).id)=>({
        ...newDawnProgress(1,198),stage,rankPoints,conquered:Array.from({length:stage-1},(_,i)=>i+1)
      });
      const create=async(progress,mode)=>{
        await write(progress);
        const allowed=new Set(dawnDeckPool(dawnUnlockIndex(progress),base));
        const deck=basicDeck(Object.fromEntries(Object.entries(base).filter(([id])=>allowed.has(id))),'mage');
        return store.openMatch(1,mode,base,state=>newDawnDuel(state,base,deck,hash,'instant').checkpoint());
      };
      const recordResult=async(record,winner)=>{
        const {checkpoint,battle}=record;
        const {catalog:_,...state}=applyAction({...checkpoint.state,catalog:dawnMatchCatalog(base,battle)},winner===0?1:0,{type:'concede'});
        return store.saveTurn(1,checkpoint.state.revision,{...checkpoint,state,summary:{...checkpoint.summary,phase:state.phase,revision:state.revision}});
      };
      const rows=[];
      let points=0;
      for(const rank of dawnRankLevels){
        const levels=[];
        for(const mode of ['arena','arenaPractice']){
          const opened=await create(progressAt(points),mode);
          const duel=restoreDawnDuel(opened,base,opened.checkpoint,hash);
          levels.push([opened.battle.mode,opened.battle.aiLevel,opened.checkpoint.input.difficulty,duel.view().botDifficulty]);
        }
        rows.push([dawnRank(points).index,...levels]);
        points+=rank.points_required;
      }
      const win=await recordResult(await create(progressAt(10),'arena'),0);
      const loss=await recordResult(await create(progressAt(3),'arena'),1);
      const floor=await recordResult(await create(progressAt(14),'arena'),1);
      const nearCap=await create(progressAt(13),'arena');
      const {checkpoint:_,matchQuestSerial:__,...pending}=nearCap;
      const draw=finishDawnBattle(pending,pending.battle.id,'draw');
      const cap=await recordResult(nearCap,0);
      let locked=false;
      try{await create(cap,'arena');}catch{locked=true;}
      const practice=await recordResult(await create(cap,'arenaPractice'),0);
      db.close();
      return {rows,win:win.rankPoints,loss:loss.rankPoints,floor:floor.rankPoints,draw:draw.rankPoints,cap:cap.rankPoints,
        locked,practice:[practice.rankPoints-cap.rankPoints,practice.stageXp-cap.stageXp,practice.activityXp-cap.activityXp]};
    });
    const expected=[21,21,21,21,21,22,22,22,22,22,23,23,23,23,23,24,24,24,24,24,25,25,25,25,25];
    assert.deepEqual(result.rows,expected.map((lv,i)=>[i,['arena',lv,lv,lv],['arenaPractice',lv,lv,lv]]));
    assert.deepEqual({...result,rows:undefined},{rows:undefined,win:12,loss:2,floor:14,draw:13,cap:14,locked:true,practice:[0,0,0]});
  }finally{
    await browser.close();
    await server.close();
  }
});
