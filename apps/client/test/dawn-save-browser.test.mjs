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
