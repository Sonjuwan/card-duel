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
