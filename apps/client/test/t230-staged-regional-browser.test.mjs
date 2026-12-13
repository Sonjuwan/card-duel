import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import regions from '../../../data/designs/dec10-base/regions.json' with {type:'json'};

const profileKey='card-duel-ui-preview-slot-1:card-duel-regional-adventure-candidate-v1';
const rewardId='draft_neutral_1';

for(const [width,height] of [[1280,800],[844,390],[640,300]]){
  test(`T230 staged encounter, artwork, reward and offline save at ${width}×${height}`,{timeout:90000},async t=>{
    const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
    t.after(()=>browser.close());
    const context=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,deviceScaleFactor:width<1000?2:1});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const click=locator=>width<1000?locator.tap():locator.click();
    const go=()=>page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`,{waitUntil:'domcontentloaded'});
    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),profileKey);
    const art=locator=>locator.locator('.painted-art').first().evaluate(el=>getComputedStyle(el).backgroundImage);
    const shot=async name=>{
      const dir=process.env.WAYRUNE_EVIDENCE;
      if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/${width}-${name}.jpg`,quality:84});}
    };
    await go();
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    const [grassroad]=regions;
    const collected=Object.values(grassroad.slots).flat().filter(id=>id!==rewardId);
    assert.equal(collected.length,16);
    await page.evaluate(({key,collected})=>{
      localStorage.setItem(key,JSON.stringify({schema:1,progress:{collected,regionWins:{grassroad:16},classCards:[],classes:{},nextSearchAt:0}}));
    },{key:profileKey,collected});
    await click(button('모험'));
    await click(button(/^기본판 오리지널 수집/));
    if(width===1280){
      for(const region of regions){
        await click(page.locator('.regional-grid button').filter({hasText:region.name}));
        await click(button('등장 카드'));
        const regionList=page.getByRole('dialog',{name:'등장 카드'});
        const ids=Object.values(region.slots).flat();
        const displayed=await regionList.locator('[data-encounter-card]').evaluateAll(rows=>rows.map(row=>row.dataset.encounterCard));
        assert.deepEqual(displayed.sort(),ids.sort());
        for(const id of ids.filter(id=>id.startsWith('draft_neutral_'))){
          const preview=regionList.locator(`[data-encounter-card="${id}"]`);
          const decoded=await preview.locator('.painted-art').evaluate(async element=>{
            const url=getComputedStyle(element).backgroundImage.slice(5,-2);
            const image=new Image();
            image.src=url;
            await image.decode();
            return [image.naturalWidth,image.naturalHeight];
          });
          assert.deepEqual(decoded,[600,800],id);
        }
        await click(regionList.getByRole('button',{name:'닫기'}));
        await click(page.locator('.regional-view').getByRole('button',{name:'뒤로'}));
      }
    }
    await click(button(/^초원길/));
    await click(button('등장 카드'));
    const list=page.getByRole('dialog',{name:'등장 카드'});
    const rows=list.locator('[data-encounter-card]');
    assert.equal(await rows.count(),17);
    const costs=await rows.evaluateAll(entries=>entries.map(entry=>Number(entry.dataset.cost)));
    assert.deepEqual(costs,[...costs].sort((a,b)=>a-b));
    const featured=list.locator(`[data-encounter-card="${rewardId}"]`);
    const sourceArt=await art(featured);
    assert.match(sourceArt,/^url\("data:image\/webp;base64,/);
    await click(list.getByRole('button',{name:'닫기'}));
    await click(button('게임 시작'));
    const picker=page.getByRole('dialog',{name:'모험 덱 선택'});
    await click(picker.getByRole('button',{name:/^기본 덱/}));
    await click(picker.getByRole('button',{name:'마법사',exact:true}));
    await click(picker.getByRole('button',{name:'시작',exact:true}));
    const intro=page.getByRole('dialog',{name:'이번 조우'});
    await intro.waitFor();
    const ticket=(await save()).progress.active;
    assert.equal(ticket.featuredCardId,rewardId);
    assert.equal(ticket.rewardCardId,rewardId);
    assert.equal(ticket.opponentDeck.cards.length,30);
    assert.ok(ticket.opponentDeck.cards.includes(rewardId));
    assert.equal(await art(intro),sourceArt);
    await shot('intro');
    await click(intro.getByRole('button',{name:'첫 손패 고르기'}));
    await click(button(/^확정/));
    await page.locator('.battle.phase-playing').waitFor();
    const portrait=page.locator('.enemy-hero-zone [data-portrait-card]');
    assert.equal(await portrait.getAttribute('data-portrait-card'),rewardId);
    assert.equal(await art(portrait),sourceArt);

    await context.setOffline(true);
    await go();
    await page.evaluate(key=>{
      const stored=JSON.parse(localStorage.getItem(key));
      const state=stored.checkpoint.state;
      state.activePlayer=0;
      state.players[0].board=[{cardId:'wolf',instanceId:'t230-finisher',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
      state.players[1].board=[];state.players[1].health=1;state.players[1].armor=0;
      localStorage.setItem(key,JSON.stringify(stored));
    },profileKey);
    await click(button('모험'));
    await click(button('지역 조우 이어하기'));
    await click(button('전투 이어하기'));
    assert.equal(await art(portrait),sourceArt);
    await page.locator('[data-preview-minion=t230-finisher]').press('Enter');
    await page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
    const result=page.getByRole('dialog',{name:'대전 결과'});
    const reward=result.getByRole('region',{name:'조우 보상'});
    await reward.waitFor();
    assert.equal(await reward.locator('[data-preview-card]').getAttribute('data-preview-card'),rewardId);
    assert.equal(await art(reward),sourceArt);
    assert.deepEqual((await save()).progress.collected,[...collected,rewardId]);
    await shot('reward');
    await click(result.getByRole('button',{name:'덱도감으로 이동하기'}));
    const owned=page.locator('.collection-item').filter({has:page.locator(`[data-preview-card="${rewardId}"]`)});
    await owned.locator('.new-card-badge').waitFor();
    assert.equal(await art(owned),sourceArt);
    await shot('collection');
    assert.deepEqual(errors,[]);
  });
}
