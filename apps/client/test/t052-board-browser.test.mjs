import assert from 'node:assert/strict';
import {join} from 'node:path';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

const candidate=process.env.WAYRUNE_T052_URL;
const validationPrefix='runehall-t052-validation:';
const viewports=[[768,355],[640,300],[844,390],[1280,800]];

for(const [width,height] of viewports)test(`T052 · Prairie entry and live HUD at ${width}×${height}`,{timeout:60000},async t=>{
  const server=candidate?null:createSoloAppServer();
  if(server){
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/(?:t052-validation|ui-preview)(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const address=candidate??'http://127.0.0.1:'+server.address().port+'/t052-validation/';
  const validation=new URL(address).pathname.includes('/t052-validation/');
  const tutorialKey=(validation?validationPrefix:'')+'runehall-tutorial-v3';
  const prairieKey=(validation?`${validationPrefix}slot-1:`:'card-duel-ui-preview-slot-1:')+'card-duel-prairie-v1';
  const landscape=width<1000;
  const browser=await chromium.launch({
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,
    args:process.env.WAYRUNE_BROWSER_IGNORE_CERTIFICATE==='1'?['--ignore-certificate-errors']:[],
  });
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:landscape?2:1,
    isMobile:landscape,hasTouch:landscape,ignoreHTTPSErrors:process.env.WAYRUNE_BROWSER_IGNORE_CERTIFICATE==='1'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
      version:3,seen:true,started:false,completed:[],current:0,finished:false,skipped:true,
    }));
  },tutorialKey);
  const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'});
  const activate=locator=>landscape?locator.tap():locator.click();
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).pending.checkpoint.state,prairieKey);
  await page.goto(address,{waitUntil:'domcontentloaded'});
  await activate(button('플레이'));
  await activate(button('모험'));
  if(await button('여명의 길목').isVisible())await activate(button('여명의 길목'));
  const map=page.getByRole('region',{name:'모험 · 여명의 길목'});
  await activate(button('덱 선택',map));
  const picker=page.getByRole('dialog',{name:'초원길 덱 선택'});
  if(await button('기본 덱',picker).isVisible()){
    await activate(button('기본 덱',picker));
    await activate(button('해적',picker));
  }
  await activate(button('시작',picker));
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  const mulligan=page.locator('.phase-mulligan[data-prairie-board="1"] .classic-mulligan .prairie-battle-scenery');
  const readBoardImage=el=>getComputedStyle(el,'::before').borderImageSource;
  const mulliganImage=await mulligan.evaluate(readBoardImage);
  assert.ok(mulliganImage.startsWith('url('));
  assert.equal(await mulligan.evaluate(el=>getComputedStyle(el).zIndex),'-1');
  await activate(button(/^확정/));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor();
  assert.equal(await page.locator('.classic-table .prairie-battle-scenery').evaluate(readBoardImage),mulliganImage);
  const layout=await page.evaluate(()=>{
    const inspect=selector=>{
      const el=document.querySelector(selector);
      if(!el)return null;
      const rect=el.getBoundingClientRect();
      const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      return {x,y,w:rect.width,h:rect.height,touch:el.contains(document.elementFromPoint(x,y)),text:el.textContent};
    };
    return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
      upperHand:inspect('.arena-field > .hidden-hand'),lowerHand:inspect('.own-hand .folded-hand')??inspect('.own-hand .battle-hand'),
      upperMana:inspect('.battle-arena > .enemy-mana'),lowerMana:inspect('.battle-arena > .own-mana'),
      upperDeck:inspect('.opponent-resources .deck-number'),lowerDeck:inspect('.arena-right .own-resources .deck-number'),
      end:inspect('.end-turn'),history:inspect('.arena-left'),
      upperHero:inspect('.enemy-hero-zone .hero-portrait'),lowerHero:inspect('.self-hero-zone .hero-portrait'),
      upperPower:inspect('.enemy-hero-zone .hero-power'),lowerPower:inspect('.self-hero-zone .hero-power'),
      rowBackgrounds:[...document.querySelectorAll('.arena-board')].map(el=>{
        const style=getComputedStyle(el);
        return [style.backgroundImage,style.backgroundColor];
      }),
      board:document.querySelector('.battle').getAttribute('data-prairie-board')};
  });
  t.diagnostic(JSON.stringify(layout));
  if(process.env.WAYRUNE_T052_CAPTURES)await page.screenshot({path:join(process.env.WAYRUNE_T052_CAPTURES,`prairie-${width}x${height}.jpg`),quality:89});
  assert.deepEqual([layout.width,layout.height,layout.dpr],[width,height,landscape?2:1]);
  if(landscape){
    assert.ok(layout.upperHand.x<width/2&&layout.upperHand.y<height/2);
    assert.ok(layout.upperMana.x<width/2&&layout.upperMana.y<height/2);
    assert.ok(layout.lowerHand.x>width/2&&layout.lowerHand.y>height/2&&layout.lowerHand.touch);
    assert.ok(layout.lowerMana.x>width/2&&layout.lowerMana.y>height/2);
  }else{
    assert.ok(Math.abs(layout.upperHand.x-width/2)<width/10);
    assert.ok(Math.abs(layout.lowerHand.x-width/2)<width/10);
    assert.equal(await page.locator('.battle-hand').getAttribute('inert'),null);
  }
  assert.ok(layout.history.x<width/2);
  assert.ok(layout.upperDeck.x>width/2&&layout.end.x>width/2&&layout.lowerDeck.x>width/2);
  assert.ok(layout.upperDeck.y<layout.end.y&&layout.end.y<layout.lowerDeck.y);
  assert.ok(layout.upperDeck.touch&&layout.end.touch&&layout.lowerDeck.touch);
  assert.ok(Math.abs(layout.upperHero.x-layout.lowerHero.x)<4);
  assert.ok(layout.upperPower.x>layout.upperHero.x&&layout.lowerPower.x>layout.lowerHero.x);
  assert.equal(layout.board,'1');
  assert.deepEqual(layout.rowBackgrounds,[['none','rgba(0, 0, 0, 0)'],['none','rgba(0, 0, 0, 0)']]);
  const checkpoint=await read();
  assert.equal(Number(layout.upperDeck.text),checkpoint.players[1].deck.length);
  assert.equal(Number(layout.lowerDeck.text),checkpoint.players[0].deck.length);
  if(landscape){
    const meters=page.locator('.battle-arena > .battle-mana .mana-display');
    const assertCollapsed=async()=>{
      assert.equal(await meters.count(),2);
      for(const meter of await meters.all()){
        const count=meter.locator('.mana-number');
        assert.match((await count.innerText()).trim(),/^\d+$/);
        assert.ok(await count.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=21));
        assert.equal(await meter.locator('.mana-crystals').isVisible(),false);
        assert.match(await meter.getAttribute('aria-label'),/마나 \d+\/\d+/);
      }
    };
    await assertCollapsed();
    const toggle=page.locator('.folded-hand');
    await toggle.tap();
    await page.locator('.own-hand[data-hand-open="true"] .battle-hand').waitFor({state:'visible'});
    const mana=page.locator('.own-mana .mana-crystals');
    const columns=await mana.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    const rows=await mana.evaluate(el=>getComputedStyle(el).gridTemplateRows.split(' ').length);
    assert.deepEqual([columns,rows],[2,5]);
    const card=page.locator('.battle-hand [data-preview-card]').last();
    const preview=page.locator('[data-hover-preview]');
    await card.tap({force:true});
    await preview.waitFor();
    await button('턴 종료').tap();
    await preview.waitFor({state:'detached'});
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal((await read()).revision,checkpoint.revision);
    const emptyRow=page.locator('.enemy-board');
    const row=await emptyRow.boundingBox();
    await emptyRow.tap({position:{x:row.width*.67,y:row.height*.62}});
    await page.locator('.own-hand[data-hand-open="false"]').waitFor();
    await assertCollapsed();
  }
  await activate(button('턴 종료'));
  await page.waitForFunction(({key,revision})=>JSON.parse(localStorage.getItem(key)).pending.checkpoint.state.revision>revision,
    {key:prairieKey,revision:checkpoint.revision});
  assert.deepEqual(errors,[]);
});
