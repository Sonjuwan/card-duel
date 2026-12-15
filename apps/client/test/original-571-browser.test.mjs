import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import order from '../../../data/designs/dec10-base/class-reward-order.json' with {type:'json'};
import regions from '../../../data/designs/dec10-base/regions.json' with {type:'json'};

const profileKey='card-duel-ui-preview-slot-1:card-duel-regional-adventure-candidate-v1';
import roster from '../../../data/designs/dec10-base/roster.json' with {type:'json'};

async function expectedDigest(id){
  const path=folder=>new URL(`../src/assets/${folder}/${id}.webp`,import.meta.url);
  const journey=path('original-journey-cards');
  const wayrune=path('wayrune-card-art');
  const file=existsSync(journey)?journey:existsSync(wayrune)?wayrune:path('t1100-card-art');
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

for(const [width,height] of [[1280,800],[844,390],[640,300]]){
  test(`T227 complete collection, class quests and rematch at ${width}×${height}`,{timeout:180000},async t=>{
    const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    const remote=process.env.WAYRUNE_CHECK_URL;
    const url=remote&&(process.env.HTTPS_PROXY||process.env.https_proxy);
    const u=url?new URL(url):undefined;
    const proxy=u?{server:u.origin,username:decodeURIComponent(u.username),password:decodeURIComponent(u.password)}:undefined;
    const browser=await chromium.launch({proxy,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
    t.after(()=>browser.close());
    const context=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,deviceScaleFactor:width<1000?2:1});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const click=locator=>width<1000?locator.tap():locator.click();
    const go=()=>page.goto(remote||`http://127.0.0.1:${server.address().port}/ui-preview/`,{waitUntil:'domcontentloaded'});
    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),profileKey);
    const shot=async name=>{
      const dir=process.env.WAYRUNE_EVIDENCE;
      if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/${width}-${name}.jpg`,quality:84});}
    };
    page.setDefaultTimeout(remote?90000:25000);await go();
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);

    await shot('home');
    const collected=regions.flatMap(r=>Object.values(r.slots).flat());
    const classCards=Object.values(order).flat();
    const profile=async ids=>page.evaluate(({key,ids,collected})=>{
      localStorage.setItem(key,JSON.stringify({schema:1,progress:{collected,regionWins:{grassroad:22},activeQuestHero:'mage',activeQuestWins:4,
        classCards:ids,classes:{mage:{wins:4,xp:160,carryXp:60}},nextSearchAt:0,placementVersion:1}}));
    },{key:profileKey,ids,collected});
    const regionsPage=async()=>{await click(button('모험'));await click(button(/^기본판 오리지널 수집/));};
    await profile(classCards);
    await regionsPage();
    await click(button('새 모험 도감'));
    const all=page.locator('.regional-collection [data-card-art-id]');
    await all.first().waitFor();
    assert.equal(await all.count(),571);
    const rows=await all.evaluateAll(async elements=>{
      const rows=[];
      for(const el of elements){
        const url=getComputedStyle(el.querySelector('.painted-art')).backgroundImage.slice(5,-2);
        const img=new Image();img.src=url;
        await img.decode();
        const hash=await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0)));
        rows.push([el.dataset.cardArtId,Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')]);
      }
      return rows;
    });
    assert.deepEqual(new Set(rows.map(x=>x[0])),new Set(roster.cardIds));
    for(const [id,hash] of rows)if(id.startsWith('draft_'))assert.equal(hash,await expectedDigest(id),id);
    assert.equal(new Set(rows.map(x=>x[1])).size,571);
    if(process.env.WAYRUNE_EVIDENCE){
      const {writeFile}=await import('node:fs/promises');
      await writeFile(process.env.WAYRUNE_EVIDENCE+'/'+width+'-images.json',JSON.stringify(rows));
    }
    for(const family of ['priest','warlock','rogue']){
      const item=page.locator('.regional-collection [data-card-art-id^="draft_'+family+'_"]').first();
      await item.evaluate(el=>el.closest('.battle-card').scrollIntoView({block:'center'}));
      await shot(family);
    }
    const selected=page.locator('.regional-collection [data-preview-card="draft_priest_그림자의 속삭임"]');
    await click(selected);
    const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
    await detail.waitFor();
    assert.match(await detail.innerText(),/그림자의 속삭임/);
    await shot('expanded');
    await click(detail.getByRole('button',{name:'닫기'}));
    await all.last().evaluate(el=>el.closest('.battle-card').scrollIntoView({block:'end'}));
    assert.ok(await all.last().evaluate(el=>el.closest('.battle-card').getBoundingClientRect().bottom<=el.closest('.regional-collection').getBoundingClientRect().bottom+1));
    await shot('all');
    const clipped=await all.evaluateAll(els=>els.filter(el=>[...el.closest('.battle-card').querySelectorAll('.card-name,.card-copy')].some(text=>
      text.scrollWidth>text.clientWidth+1||text.scrollHeight>text.clientHeight+1)).map(el=>el.dataset.cardArtId));
    assert.deepEqual(clipped,[]);
    await go();
    await profile(order.mage.slice(0,1));
    await regionsPage();
    await click(button('직업 5승 퀘스트'));
    const quests=page.getByRole('dialog',{name:'직업 5승 퀘스트'});
    assert.equal(await quests.locator('[data-next-reward]').getAttribute('data-next-reward'),order.mage[1]);
    await click(quests.locator('summary'));
    for(const [hero,ids] of Object.entries(order)){
      await quests.locator('select').selectOption(hero);
      const expected=hero==='mage'?ids.slice(1):ids;
      assert.deepEqual(await quests.locator('li').evaluateAll(xs=>xs.map(x=>x.dataset.rewardId)),expected);
    }
    await quests.locator('select').selectOption('mage');
    await shot('quests');
    await click(quests.getByRole('button',{name:'닫기'}));
    await click(button(/^초원길/));
    await shot('complete');
    await click(button('무작위 재대결'));
    const picker=page.getByRole('dialog',{name:'모험 덱 선택'});
    await click(picker.getByRole('button',{name:/^기본 덱/}));
    await click(picker.getByRole('button',{name:'마법사',exact:true}));
    await click(picker.getByRole('button',{name:'시작',exact:true}));
    const intro=page.getByRole('dialog',{name:'이번 조우'});
    await intro.waitFor();
    const ticket=(await save()).progress.active;
    assert.ok(regions.some(r=>r.id===ticket.regionId&&r.slots[ticket.rarity].includes(ticket.rewardCardId)));
    assert.match(await intro.innerText(),/재대결/);
    await shot('intro');
    await click(intro.getByRole('button',{name:'첫 손패 고르기'}));
    await click(button(/^확정/));
    await page.locator('.battle.phase-playing').waitFor();
    const portrait=page.locator('.enemy-hero-zone [data-portrait-card]');
    assert.equal(await portrait.getAttribute('data-portrait-card'),ticket.rewardCardId);
    await shot('battle');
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

    await page.locator('[data-preview-minion=t230-finisher]').press('Enter');
    await page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
    const result=page.getByRole('dialog',{name:'대전 결과'});

    await result.waitFor();
    const after=await save();
    assert.equal(after.receipt.commonCard,undefined);
    assert.equal(after.receipt.xp,340);
    assert.deepEqual(after.progress.collected,collected);
    assert.deepEqual(after.progress.classCards,order.mage.slice(0,5));
    assert.equal(after.progress.activeQuestWins,0);
    assert.notEqual(after.progress.activeQuestHero,'mage');
    assert.equal(await result.getByRole('region',{name:'조우 보상'}).count(),0);
    await shot('victory');
    await click(result.getByRole('button',{name:'건너뛰기'}));
    assert.deepEqual((await save()).progress,after.progress);
    await button(/^지역 재탐색/).waitFor();
    assert.deepEqual(errors,[]);
  });
}
