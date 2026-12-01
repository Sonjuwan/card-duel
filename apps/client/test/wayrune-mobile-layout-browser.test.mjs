import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

test('Wayrune landscape journey and collection fit the viewport',{timeout:150000},async t=>{
  const baseline=process.env.T005_MOBILE_BASELINE;
  const evidence=process.env.T005_MOBILE_EVIDENCE;
  if(evidence)mkdirSync(evidence,{recursive:true});
  const server=createSoloAppServer(baseline);
  server.prependListener('request',request=>{request.url=request.url.replace(/^\/dawn-playtest(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const metrics={};
  for(const [width,height,touch] of [[640,300,true],[844,390,true],[1280,800,false]]){
    const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
    try{
      await context.addInitScript(()=>localStorage.setItem('runehall-dawn-playtest:runehall-tutorial-v2',JSON.stringify({version:2,seen:true,skipped:true,current:0,completed:[]})));
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      const button=name=>page.getByRole('button',{name,exact:true});
      const click=async name=>touch?button(name).tap():button(name).click();
      const capture=async name=>{if(evidence)await page.screenshot({path:`${evidence}/${name}-${width}x${height}.png`});};
      await page.goto('http://127.0.0.1:'+server.address().port+'/dawn-playtest/');
      await click('플레이');await click('모험');
      if(await page.getByRole('button',{name:'여명의 길목',exact:true}).isVisible())await page.getByRole('button',{name:'여명의 길목',exact:true}).click();
      await page.locator('.prairie-map').waitFor();
      await capture('map');
      await click('현재 플레이 가능한 여정');await click('새 여행 시작');
      await page.locator('.dawn-objectives progress').waitFor();
      const measureJourney=()=>page.evaluate(()=>{
        const page=document.querySelector('.dawn-page'),body=page.querySelector('.dawn-content')??page;
        const boss=page.querySelector('.dawn-objectives, .wayrune-arena-actions').getBoundingClientRect();
        const button=page.querySelector('.dawn-heading .dawn-back')??document.querySelector('.floating-home button');
        const title=page.querySelector('.dawn-heading h2').getBoundingClientRect(),back=button.getBoundingClientRect();
        return {right:boss.right,scrollWidth:body.scrollWidth,clientWidth:body.clientWidth,
          overlap:back.left<title.right&&back.right>title.left&&back.top<title.bottom&&back.bottom>title.top};
      });
      const adventure=await measureJourney();
      await capture('adventure');
      if(!baseline){
        assert.ok(adventure.right<=width&&adventure.scrollWidth<=adventure.clientWidth+1&&!adventure.overlap,JSON.stringify(adventure));
        await click('지역 보상 카드');
        const rewards=page.getByRole('dialog',{name:'지역 보상 카드'});
        await rewards.getByRole('button',{name:'뒤로',exact:true}).click();
        await click('덱 선택');
        await page.getByRole('dialog',{name:'덱 선택'}).getByRole('button',{name:'뒤로',exact:true}).click();
      }
      await click('뒤로');await click('뒤로');await click('투기장');
      await page.locator('.wayrune-honor').waitFor();
      const arena=await measureJourney();
      await capture('arena');
      if(!baseline){
        assert.ok(arena.right<=width&&arena.scrollWidth<=arena.clientWidth+1&&!arena.overlap,JSON.stringify(arena));
        await page.locator('.wayrune-honor').click();
        await page.getByRole('dialog',{name:/명예 등급/}).getByRole('button',{name:'닫기'}).click();
      }
      await click('뒤로');await click('뒤로');await click('카드 도감');
      const measureBook=()=>page.locator('.collection-book').evaluate(book=>{
        const card=book.querySelector('[data-preview-card="fatal_finish"]')??book.querySelector('.battle-card');
        const {width,height,top,bottom}=card.getBoundingClientRect();
        const art=card.querySelector('.card-art').getBoundingClientRect();
        return {id:card.dataset.previewCard,grid:book.getBoundingClientRect().width,width,height,art:art.height,top,bottom,size:Number(book.dataset.bookSize)};
      });
      await page.locator('.collection-book .battle-card').first().waitFor();
      const catalog=await measureBook();
      await capture('catalog');
      await click('뒤로');await click('덱 편집');await click('새 덱 만들기');await click('전사');
      await page.locator('.collection-book .battle-card').first().waitFor();
      const deck=await measureBook();
      await capture('deck');
      metrics[`${width}x${height}`]={adventure,arena,catalog,deck};
      if(!baseline){
        for(const book of [catalog,deck]){
          assert.equal(book.size,touch?4:8);
          assert.ok(Math.abs(book.height/book.width-1.55)<0.02);
          if(touch)assert.ok(book.art/book.height>0.24);
        }
        const next=button('다음 페이지');
        await (touch?next.tap():next.click());
        await click('이전 페이지');
      }
    }finally{await context.close();}
  }
  if(evidence)writeFileSync(evidence+'/measurements.json',JSON.stringify(metrics,null,2)+'\n');
  t.diagnostic(JSON.stringify(metrics));
});
