import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {loadSoloRelease} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';

test('official Prairie update preserves an existing Rogue deck and a legacy journey battle',{timeout:130000},async t=>{
  const oldDirectory=process.env.PRAIRIE_PRIOR_OFFICIAL_DIR;
  assert.ok(oldDirectory,'PRAIRIE_PRIOR_OFFICIAL_DIR is required');
  const old=loadSoloRelease(oldDirectory),candidate=loadSoloRelease();
  let release=old;
  const publicUrl=process.env.PRAIRIE_PUBLIC_OFFICIAL_URL;
  const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',
    json:'application/json',png:'image/png',webmanifest:'application/manifest+json'};
  const server=publicUrl?null:createServer((request,response)=>{
    const name=new URL(request.url,'http://127.0.0.1').pathname.replace(/^\/ui-preview\//,'')||'index.html';
    const file=release.files.get(name);
    if(!file)return response.writeHead(404).end();
    response.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'});
    response.end(file);
  });
  if(server){
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,serviceWorkers:'block',ignoreHTTPSErrors:!!publicUrl});
  t.after(()=>context.close());
  const prairieKey='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
  const saveKey='card-duel-ui-preview-slot-1:card-duel-saved-decks';
  const catalog=new CardStore().read().catalog;
  const deck=basicDeck(catalog,'rogue');
  const extra=basicDeck(catalog,'mage');
  const journeyDeckKey='runehall-dawn-library-1:card-duel-saved-decks';
  const oldVersion=process.env.PRAIRIE_PRIOR_OFFICIAL_VERSION??'0.365.0';
  const candidateVersion=process.env.PRAIRIE_CANDIDATE_OFFICIAL_VERSION??'0.367.0';
  const shared=process.env.PRAIRIE_VERIFY_SHARED_DECKS==='1';
  await context.addInitScript(({deck,saveKey,extra,journeyDeckKey,shared})=>{
    const tutorial='runehall-tutorial-v2';
    if(!localStorage.getItem(tutorial))localStorage.setItem(tutorial,JSON.stringify({version:2,seen:true,started:false,current:0,completed:[],skipped:[],finished:false}));
    if(!localStorage.getItem(saveKey))localStorage.setItem(saveKey,JSON.stringify([{name:'정식 도적 보존 덱',deck}]));
    if(shared&&!localStorage.getItem(journeyDeckKey))localStorage.setItem(journeyDeckKey,JSON.stringify([{name:'정식 도적 보존 덱',deck:extra}]));
  },{deck,saveKey,extra,journeyDeckKey,shared});
  const url=publicUrl??'http://127.0.0.1:'+server.address().port+'/ui-preview/';
  if(publicUrl)await context.route(url+'**',route=>{
    const name=new URL(route.request().url()).pathname.slice(new URL(url).pathname.length)||'index.html';
    const bytes=old.files.get(name);
    return bytes?route.fulfill({body:bytes,contentType:mime[name.split('.').at(-1)]}):route.abort();
  });
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(publicUrl?30000:15000);
  const button=(name,root=page)=>root.getByRole('button',{name,exact:true});
  const enter=async()=>{
    await button('플레이').tap();await button('모험').tap();
    const chapter=button('여명의 길목');
    if(await chapter.isVisible())await chapter.tap();
  };
  const grabDeck=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(await page.locator('meta[name="card-duel-build"]').getAttribute('content'),oldVersion);
  await enter();
  await button('현재 플레이 가능한 여정').tap();
  await button('새 여행 시작').tap();
  await button('덱 선택').tap();
  const picker=page.getByRole('dialog',{name:'덱 선택',exact:true});
  await button('기본 덱',picker).tap();
  await button('전사',picker).tap();
  await button('시작',picker).tap();
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  const hand=await page.locator('.mulligan-cards [data-preview-card]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-preview-card')));
  assert.ok(hand.length>=3);
  assert.deepEqual(await grabDeck(),[{name:'정식 도적 보존 덱',deck}]);

  release=candidate;
  if(publicUrl)await context.unrouteAll({behavior:'wait'});
  await page.reload({waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(await page.locator('meta[name="card-duel-build"]').getAttribute('content'),candidateVersion);
  await enter();
  await button('모험 이어하기').tap();
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  assert.deepEqual(await page.locator('.mulligan-cards [data-preview-card]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-preview-card'))),hand);
  if(shared){
    const rows=await grabDeck();
    assert.deepEqual(rows,[{id:'main:0',name:'정식 도적 보존 덱',deck},{id:'journey:0',name:'정식 도적 보존 덱',deck:extra}]);
  }else assert.deepEqual(await grabDeck(),[{name:'정식 도적 보존 덱',deck}]);
  await page.reload({waitUntil:'domcontentloaded',timeout:45000});
  await enter();
  await button('뒤로',page.locator('.dawn-heading')).tap();
  await page.getByRole('region',{name:'모험 · 여명의 길목'}).getByRole('progressbar',{name:'소보스 개방 XP'}).waitFor().catch(async error=>{throw Error((await page.locator('body').innerText()).slice(-1500),{cause:error});});
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),prairieKey),null);
  assert.equal(errors.length,0,errors.join('\n'));
});
