import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

async function openTutorial(t, options) {
  const server=createSoloAppServer();
  server.prependListener('request', req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage(options);
  await page.goto('http://127.0.0.1:'+server.address().port+'/ui-preview/',{waitUntil:'domcontentloaded'});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  await button('플레이').click();
  await button('모험').click();
  if(await button('튜토리얼').isVisible())await button('튜토리얼').click();
  await button(/모험가 마을 훈련장/).click();
  await page.locator('[data-tutorial-explanation="intro"]').press('Enter');
  await page.locator('.end-turn:enabled').waitFor();
  return page;
}

test('desktop tutorial summons once with the primary mouse after cancelling a drag',async t=>{
  const page=await openTutorial(t,{viewport:{width:1280,height:800}});
  const card=page.locator('.battle-hand [data-preview-card="reef_scout"]');
  const board=page.locator('.friendly-board');
  const count=await page.locator('.battle-hand .battle-card').count();
  const drag=async cancel=>{
    await card.hover();
    await card.evaluate(async el=>{await Promise.all(el.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
    const grip=await card.boundingBox(),target=await board.boundingBox();
    const x=grip.x+grip.width/2,y=grip.y+grip.height*.6;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:15});
    if(cancel)await page.mouse.move(x,y,{steps:10});
    await page.mouse.up();
  };
  await drag(true);
  assert.equal(await board.locator('.battle-minion').count(),0);
  assert.equal(await page.locator('.battle-hand .battle-card').count(),count);
  await drag(false);
  await page.locator('[data-tutorial-guide="attack-stat"]').waitFor();
  assert.equal(await board.locator('.battle-minion').count(),1);
  assert.equal(await page.locator('.battle-hand .battle-card').count(),count-1);
  assert.match(await page.locator('.battle-floor-tone').evaluate(el=>getComputedStyle(el).backdropFilter),/contrast\(0\.76\)/);
});

test('compact battle exposes an offline failure through settings and keeps its live dismissal',async t=>{
  const page=await openTutorial(t,{viewport:{width:640,height:300},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const gear=page.getByRole('button',{name:'전투 설정',exact:true});
  const warning=page.locator('#solo-app-banner[data-urgent="true"]:not([hidden])');
  await warning.waitFor({state:'attached'});
  assert.ok(!await warning.isVisible());
  assert.equal(await gear.getAttribute('data-install-alert'),'true');
  await gear.tap();
  await warning.waitFor();
  assert.equal(await warning.evaluate(el=>el.closest('dialog')?.open),true);
  await warning.locator('#solo-app-dismiss').tap();
  await page.getByRole('button',{name:'게임 계속하기'}).tap();
  assert.equal(await gear.getAttribute('data-install-alert'),null);
});
