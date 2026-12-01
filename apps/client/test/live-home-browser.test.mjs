import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

test('installed home uses the active reward route, isolates slots and keeps wallpaper playback continuous',{timeout:105000},async t=>{
  const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
  server.prependListener('request',req=>{if(req.url?.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  mkdirSync('ui-evidence',{recursive:true});
  const endpoint='http://127.0.0.1:'+server.address().port+'/ui-preview/';

  for(const [width,height,touch] of [[1440,900,false],[844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(9000);
    const button=name=>page.getByRole('button',{name,exact:true});
    const scene=page.locator('.rh-live-backdrop');
    const running=page.locator('.rh-live-backdrop[data-motion=running]');
    const wallpaper=page.locator('.lobby-main[data-wallpaper=true]');
    const restored=()=>running.locator('img').waitFor();
    const screenshot=name=>page.screenshot({path:`ui-evidence/live-${width}-${name}.png`});
    await page.goto(endpoint);
    await button('건너뛰기').click();
    await restored();
    assert.equal(await page.locator('.rh-brand').textContent(),'WAYRUNE');
    assert.match(await page.title(),/^WAYRUNE/);
    await page.locator('.rh-rank-link .rank-crest').waitFor();
    assert.equal(await page.locator('#runehall-boot').isVisible(),false);
    assert.equal(await scene.getAttribute('data-home-world'),'original');
    assert.equal(await scene.locator('img').evaluate(img=>img.naturalWidth),touch?720:1440);
    await screenshot('original');

    const cdp=await context.newCDPSession(page);
    const manifest=await cdp.send('Page.getAppManifest');
    assert.equal(manifest.errors.length,0);
    const identity=JSON.parse(manifest.data);
    assert.deepEqual([identity.name,identity.short_name,identity.id,identity.scope,identity.start_url],['WAYRUNE','WAYRUNE','./','./','./']);
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),'WAYRUNE');
    for(const size of [192,512]){
      const icon=await page.evaluate(size=>new Promise((resolve,reject)=>{
        const image=new Image();image.onload=()=>resolve([image.naturalWidth,image.naturalHeight]);image.onerror=reject;
        image.src=`icon-${size}.png`;
      }),size);
      assert.deepEqual(icon,[size,size]);
    }
    await cdp.detach();

    await button('보상의 길').click();
    assert.equal(await page.getByRole('button',{name:/제1확장팩/}).count(),0);
    assert.equal(await page.getByRole('region',{name:'보상의 길'}).getAttribute('data-reward-theme'),'hall');
    assert.equal(await scene.count(),0);
    await button('메인으로').click();
    await restored();
    assert.equal(await scene.getAttribute('data-home-world'),'original');

    const previous=await page.evaluate(async()=>{
      const open=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
      const db=await new Promise((resolve,reject)=>{open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);});
      try{
        return await new Promise((resolve,reject)=>{
          const tx=db.transaction('growth','readwrite'),store=tx.objectStore('growth'),get=store.get('player');
          let owned=0;
          get.onsuccess=()=>{
            const saved=get.result;
            owned=saved.profile.ownedCards.length;
            saved.profile.xp=69800;
            store.put(saved,'player');
          };
          tx.oncomplete=()=>resolve(owned);tx.onabort=()=>reject(tx.error);
        });
      }finally{db.close();}
    });
    assert.ok(previous>0);
    // The quest screen requests the real worker's fresh growth snapshot. This
    // also verifies that surplus XP cannot open the developer-only route.
    await button('퀘스트').click();
    await button('메인으로').click();
    await scene.locator('.rh-layer-rune').waitFor();
    assert.equal(await scene.getAttribute('data-home-world'),'original');
    await page.reload();
    await scene.locator('.rh-layer-rune').waitFor();
    assert.equal(await scene.getAttribute('data-home-world'),'original');
    assert.equal(await scene.locator('img').evaluate(img=>img.naturalWidth),touch?720:1440);
    await screenshot('locked-expansion');

    for(const [slot,id] of [[2,'original'],[1,'original']]){
      await button('슬롯 선택').click();
      await button('슬롯 '+slot).click();
      await page.locator(`.rh-live-backdrop[data-home-world="${id}"][data-motion=running]`).waitFor();
      await page.locator('.rh-rank-link .rank-crest').waitFor();
    }

    const timestamp=()=>scene.locator('.rh-layer-rune').evaluate(wheel=>wheel.getAnimations({subtree:true})[0]?.currentTime);
    const oldTime=await timestamp(),before=await scene.elementHandle();
    assert.equal(typeof oldTime,'number');
    assert.equal(await scene.evaluate(el=>getComputedStyle(el,'::after').opacity),'1');
    await button('배경화면 보기').click();
    await wallpaper.waitFor();
    assert.equal(await page.getByRole('navigation',{name:'게임 메뉴'}).count(),0);
    assert.ok(await scene.evaluate((element,old)=>element===old,before));
    assert.ok(await timestamp()>oldTime);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.rh-live-backdrop'),'::after').opacity==='0');
    await screenshot('wallpaper');
    if(touch){
      await page.setViewportSize({width:390,height:844});
      assert.equal(await page.locator('.rotate-device-message').isVisible(),false);
      await page.setViewportSize({width,height});
      assert.equal(await page.locator('.screen-content').evaluate(element=>element.inert),true);
    }
    const back=button('메인 화면으로 돌아가기');
    await page.locator('.rh-close-wallpaper[data-revealed=false]').waitFor();
    if(touch)await page.touchscreen.tap(width*.5,height*.55);
    else await page.mouse.move(width*.5,height*.55);
    await page.locator('.rh-close-wallpaper[data-revealed=true]').waitFor();
    await back.click();
    await wallpaper.waitFor({state:'detached'});
    assert.ok(await scene.evaluate((element,old)=>element===old,before));
    await button('배경화면 보기').click();
    if(touch)await page.evaluate(()=>history.back());else await page.keyboard.press('Escape');
    await wallpaper.waitFor({state:'detached'});

    await button('설정').click();
    await page.getByRole('checkbox',{name:'배경 애니메이션'}).uncheck();
    assert.equal(await scene.locator('.rh-scene-layer').count(),0);
    assert.equal(await scene.getAttribute('data-home-world'),'original');
    await page.getByRole('dialog',{name:'설정',exact:true}).getByRole('button',{name:'닫기'}).click();
    await button('배경화면 보기').click();
    await page.reload();
    assert.equal(await wallpaper.count(),0);
    await page.locator('.rh-live-backdrop[data-home-world="original"]').waitFor();
    assert.equal(await scene.getAttribute('data-motion'),'paused');
    assert.equal(await scene.locator('.rh-scene-layer').count(),0);
    await button('설정').click();
    await page.getByRole('checkbox',{name:'배경 애니메이션'}).check();
    await page.getByRole('dialog',{name:'설정',exact:true}).getByRole('button',{name:'닫기'}).click();
    await restored();
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
    await page.locator('.rh-live-backdrop[data-motion=paused]').waitFor();
    assert.equal(await scene.locator('.rh-layer-rune').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
    await restored();
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await scene.locator('.rh-layer-rune').isVisible(),false);
    if(touch){
      await page.setViewportSize({width:568,height:320});
      const box=await button('배경화면 보기').boundingBox();
      assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=568&&box.y+box.height<=320,JSON.stringify(box));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight),320);
    }
    await button('대전').click();
    assert.equal(await scene.count(),0);
    assert.deepEqual(errors,[]);
    await context.close();
  }
});
