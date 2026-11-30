import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {loadCatalog} from '../../server/server.ts';

test('installation failure and deck removal are independently usable',{timeout:90000},async t=>{
  const server=createSoloAppServer(process.env.T005_BANNER_BUILD);
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/dawn-playtest(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const deck=basicDeck(loadCatalog(),'warrior');
  for(const [width,height,touch] of [[844,390,true],[640,300,true],[1366,768,false]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
    try{
      await context.addInitScript(deck=>{
        navigator.serviceWorker.register=()=>Promise.reject(new Error('fixture: service worker script unavailable'));
        const key='runehall-dawn-playtest:slot-1:card-duel-saved-decks';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([{name:'전사 시험 덱',deck}]));
        localStorage.setItem('runehall-dawn-playtest:runehall-tutorial-v2',JSON.stringify({version:2,seen:true,started:false,current:0,completed:[],skipped:[],finished:false}));
      },deck);
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
      const activate=locator=>touch?locator.tap():locator.click();
      const enterDeck=async()=>{
        await activate(button('덱 편집'));
        await activate(button(/전사 시험 덱/));
        await activate(button('편집'));
      };
      await page.goto('http://127.0.0.1:'+server.address().port+'/dawn-playtest/');
      await enterDeck();
      const banner=page.locator('#solo-app-banner');
      await banner.getByText(/오프라인 앱 준비 실패/).waitFor();
      const remove=button('마무리 일격 한 장 제거');
      const close=button('상태 알림 닫기');
      const count=page.locator('.deck-live-count');
      const row=remove.locator('..');
      const hit=locator=>locator.evaluate(el=>{
        const r=el.getBoundingClientRect(),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return {hit:el.contains(target),target:target?.id||target?.className};
      });
      assert.equal(await count.textContent(),'30/30');
      const capture=process.env.T005_BANNER_EVIDENCE;
      if(capture)await page.screenshot({path:`${capture}/banner-${width}x${height}.png`});
      const removeHit=await hit(remove);
      assert.ok(removeHit.hit,JSON.stringify({width,height,removeHit}));
      const closeHit=await hit(close);
      assert.ok(closeHit.hit,JSON.stringify({width,height,closeHit}));
      if(touch){
        const cardHit=await hit(page.locator('.collection-book .battle-card').first());
        assert.ok(cardHit.hit,JSON.stringify({width,height,cardHit}));
        const pageHit=await hit(button('다음 페이지'));
        assert.ok(pageHit.hit,JSON.stringify({width,height,pageHit}));
      }
      await activate(remove);
      assert.equal(await count.textContent(),'29/30');
      assert.match(await row.innerText(),/×1/);
      await activate(close);
      await banner.waitFor({state:'hidden'});
      await activate(row.locator('.deck-inspect-row'));
      await activate(page.locator('.collection-book .battle-card[data-preview-card="fatal_finish"]'));
      assert.equal(await count.textContent(),'30/30');
      page.once('dialog',dialog=>dialog.accept());
      await activate(button('덱 저장'));
      await button(/전사 시험 덱/).waitFor();
      await page.reload();
      await enterDeck();
      assert.equal(await count.textContent(),'30/30');
      assert.match(await row.innerText(),/×2/);
    }finally{await context.close();}
  }
});
