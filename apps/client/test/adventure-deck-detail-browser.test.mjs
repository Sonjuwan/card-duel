import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

const publicUrl=process.env.ADVENTURE_DETAIL_URL;
const route=process.env.ADVENTURE_DETAIL_ROUTE??'dawn-playtest';
const boardingCrew='pirate_trial_boarding_crew';

test('closing card detail preserves the adventure deck editor and its draft',{timeout:120000},async t=>{
  const server=publicUrl?null:createSoloAppServer();
  if(server){
    server.prependListener('request',request=>{request.url=request.url.replace(/^\/(?:dawn-playtest|ui-preview)(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const url=publicUrl??`http://127.0.0.1:${server.address().port}/${route}/`;
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());

  for(const [width,height,touch] of [[640,300,true],[844,390,true],[1280,800,false]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    try{
      await context.addInitScript(()=>{
        const key=(location.pathname.includes('dawn-playtest')?'runehall-dawn-playtest:':'')+'runehall-tutorial-v2';
        localStorage.setItem(key,JSON.stringify({version:2,seen:true,started:false,current:0,completed:[],skipped:[],finished:false}));
      });
      const page=await context.newPage();
      page.setDefaultTimeout(6000);
      const button=(name,root=page)=>root.getByRole('button',{name,exact:true});
      const activate=locator=>touch?locator.tap():locator.click();
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
      await activate(button('플레이'));
      await activate(button('모험'));
      if(await page.getByRole('button',{name:'여명의 길목',exact:true}).isVisible())await page.getByRole('button',{name:'여명의 길목',exact:true}).click();
      const map=page.getByRole('region',{name:'모험 · 여명의 길목'});
      await activate(button('덱 선택',map));
      const picker=page.getByRole('dialog',{name:'초원길 덱 선택'});
      await activate(button('새 덱 만들기',picker));
      await activate(button('해적',picker));
      const editor=picker.locator('.deck-builder');
      const name=editor.getByPlaceholder('저장할 덱 이름');
      const count=editor.locator('.deck-live-count');
      const filter=editor.getByRole('dialog',{name:'카드 필터'});
      const row=editor.locator(`[data-deck-card="${boardingCrew}"]`);
      const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
      await name.fill('초원길 승선조 회귀');
      await activate(button('카드 필터',editor));
      await filter.getByLabel('카드 종류').selectOption('minion');
      await activate(button('닫기',filter));

      const card=editor.locator(`[data-preview-card="${boardingCrew}"]`);
      while(!await card.count()){
        const next=button('다음 페이지',editor);
        assert.ok(await next.isEnabled(),'승선조 must be on a filtered page');
        await activate(next);
      }
      await activate(card);
      if(!touch)await activate(card);
      const draftCount=touch?'1/30':'2/30';
      const bookPage=await editor.locator('.book-page-status').textContent();
      assert.equal(await count.textContent(),draftCount);
      await activate(touch?button('승선조 상세 보기',editor):card);
      await detail.locator('.collection-detail-body').waitFor();
      await activate(button('닫기',detail));
      await detail.waitFor({state:'hidden'});
      assert.equal(await editor.isVisible(),true,`${width}×${height}: the first close must leave the editor visible`);
      assert.equal(await name.inputValue(),'초원길 승선조 회귀');
      assert.equal(await count.textContent(),draftCount);
      assert.equal(await editor.locator('.book-page-status').textContent(),bookPage);
      assert.equal(await row.locator('b').textContent(),touch?'×1':'×2');
      await activate(button('카드 필터',editor));
      assert.equal(await filter.getByLabel('카드 종류').inputValue(),'minion');
      await activate(button('닫기',filter));
      await activate(button('승선조 한 장 제거',editor));
      await activate(card);
      assert.equal(await count.textContent(),draftCount);
      await activate(button('덱 관리',editor));
      const manage=editor.getByRole('dialog',{name:'덱 관리'});
      await activate(button('빈칸 자동 채우기',manage));
      await activate(button('닫기',manage));
      assert.equal(await count.textContent(),'30/30');
      await activate(button('덱 저장',editor));
      await picker.getByRole('button',{name:/초원길 승선조 회귀/}).waitFor();
      await activate(button('편집',picker));
      assert.equal(await count.textContent(),'30/30');
      await activate(button('← 덱 목록',picker));
      await picker.getByRole('button',{name:/초원길 승선조 회귀/}).waitFor();
      await activate(button('뒤로',picker));
      await picker.waitFor({state:'hidden'});
      await button('덱 선택',map).waitFor();
      await activate(button('뒤로',map));
      await map.waitFor({state:'hidden'});

      if(touch){
        await activate(button('뒤로'));
        await activate(button('카드 도감'));
        const catalog=page.locator('.integrated-browser');
        await activate(catalog.locator('.collection-read-card').first());
        await detail.locator('.collection-detail-body').waitFor();
        await activate(button('닫기',detail));
        await detail.waitFor({state:'hidden'});
        assert.ok(await catalog.locator('.collection-book').isVisible());
      }
    }finally{
      await context.close();
    }
  }
});
