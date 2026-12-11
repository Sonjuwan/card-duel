import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {catalog as liveCatalog,loadPublicCatalog} from '../src/data.ts';
import {LocalDuel} from '../src/local-duel.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {prairieOwned,prairieTicket,prairieVersion,setupPrairie} from '../../../packages/campaign/prairie.ts';
import {regionalDifficulty} from '../../../packages/campaign/regional-adventure.ts';
import opponents from '../../../data/designs/dec10-base/d413-encounters.json' with {type:'json'};
import project from '../../../package.json' with {type:'json'};

const profileKey='card-duel-ui-preview-slot-1:card-duel-regional-adventure-candidate-v1';
const legacyKey='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
const evidence=process.env.WAYRUNE_EVIDENCE;
function legacySave(){
  const {cards}=new CardStore().read('v0.35.0.json');
  const hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
  loadPublicCatalog(cards,hash,true);
  const progress={stage:2,cleared:1,xp:2100,attempt:3,seed:412};
  const ticket=prairieTicket(progress);
  const deck=basicDeck(Object.fromEntries(prairieOwned(progress).map(id=>[id,liveCatalog[id]])),'priest');
  const setup=setupPrairie(liveCatalog,progress,deck,ticket);
  const duel=new LocalDuel({catalog:setup.catalog,catalogHash:hash,deck,seed:ticket.seed,firstPlayer:0,
    code:ticket.id,heroClass:setup.opponent.heroClass,difficulty:3,practiceOpponentDeck:setup.opponent,campaignSeats:setup.seats});
  return {schema:3,version:prairieVersion,revision:9,progress:{...progress,attempt:ticket.attempt},pending:{ticket,checkpoint:duel.checkpoint()}};
}

for(const [width,height] of [[1280,800],[844,390],[640,300]]){
  test(`D424 actual home through reward and offline resume at ${width}×${height}`,{timeout:200000},async t=>{
    const publicUrl=process.env.WAYRUNE_VERIFY_URL;
    const server=publicUrl?null:createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
    if(server){
      server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
      await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    }
    const configuredProxy=publicUrl&&(process.env.HTTPS_PROXY||process.env.https_proxy||process.env.HTTP_PROXY||process.env.http_proxy);
    const proxyUrl=configuredProxy?new URL(configuredProxy):null;
    const proxy=proxyUrl?{server:proxyUrl.origin,...(proxyUrl.username?{username:decodeURIComponent(proxyUrl.username),password:decodeURIComponent(proxyUrl.password)}:{})}:undefined;
    const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,proxy,args:publicUrl?['--ignore-certificate-errors']:[]});
    t.after(async()=>{await browser.close();server?.closeAllConnections();server?.close();});
    const context=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,ignoreHTTPSErrors:Boolean(publicUrl)});
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const url=publicUrl??`http://127.0.0.1:${server.address().port}/ui-preview/`;
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const click=locator=>width<1000?locator.tap():locator.click();
    const go=()=>page.goto(url,{waitUntil:'domcontentloaded'});
    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),profileKey);
    const deck=page.getByRole('dialog',{name:'모험 덱 선택'});
    const intro=page.getByRole('dialog',{name:'이번 조우'});
    const mulligan=page.getByRole('heading',{name:'첫 손패를 선택하세요'});
    const resume=async()=>{await click(button('모험'));await click(button('지역 조우 이어하기'));await click(button('전투 이어하기'));};
    const pickMage=async()=>{await click(deck.getByRole('button',{name:/^기본 덱/}));await click(deck.getByRole('button',{name:'마법사',exact:true}));};
    const launch=()=>deck.getByRole('button',{name:'시작',exact:true});
    const start=async()=>{await click(button('게임 시작'));await deck.waitFor();await pickMage();await click(launch());await intro.waitFor();};
    const shot=async stage=>{
      if(evidence){await mkdir(evidence,{recursive:true});await page.screenshot({path:`${evidence}/${width}-${stage}.jpg`,quality:84});}
    };
    await go();
    assert.equal(await page.locator('meta[name=card-duel-build]').getAttribute('content'),project.version);
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,undefined,{timeout:60000});
    await button('모험').waitFor();
    assert.equal(await button('투기장').count(),0);
    await click(button('튜토리얼'));
    await page.getByRole('region',{name:'튜토리얼 모험 지도'}).waitFor();
    await click(button('뒤로'));
    await button('모험').waitFor();
    await shot('01-home');
    await click(button('배경화면 보기'));
    await button('배경 보기 닫기').waitFor();
    await page.waitForFunction(()=>document.querySelector('audio[data-chapter-music="main"]')?.currentTime>.05);
    const beforeWallpaper=await page.locator('audio[data-chapter-music="main"]').evaluate(audio=>audio.currentTime);
    await shot('01-wallpaper');
    await click(button('배경 보기 닫기'));
    await button('모험').waitFor();
    assert.ok(await page.locator('audio[data-chapter-music="main"]').evaluate(audio=>audio.currentTime)>=beforeWallpaper);
    const legacy=legacySave();
    await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key:legacyKey,legacy});
    await click(button('모험'));
    await shot('02-sets');
    await click(button(/^기본판 오리지널 수집/));
    await page.getByRole('heading',{name:'기본판 · 9지역'}).waitFor();
    assert.equal(await page.locator('.regional-grid button').count(),9);
    const imageSources=await page.locator('.regional-grid img').evaluateAll(images=>images.map(img=>img.src));
    assert.equal(new Set(imageSources).size,9);
    assert.ok(imageSources.every(src=>src.startsWith('data:image/webp;base64,')));
    await shot('03-regions');
    if(width===1280){
      await click(button('새 모험 도감'));
      const totems=page.locator('[data-preview-card=totem_resilience]');
      await totems.getByText('토템의 힘',{exact:true}).waitFor();
      await totems.getByText('무작위 기본 토템 둘을 소환합니다.',{exact:true}).waitFor();
      await page.locator('[data-preview-card=shadow_lance]').getByText(/피해 7을 주고 내 마나 수정 하나를 파괴/).waitFor();
      const collection=page.locator('.regional-collection');
      await collection.locator('.card-copy').first().hover();
      const collectionBottom=()=>collection.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop);
      assert.ok(await collectionBottom()>0);
      for(let turn=0;turn<12&&await collectionBottom()>2;turn++){
        await page.mouse.wheel(0,650);
        await page.waitForTimeout(120);
      }
      assert.ok(await collectionBottom()<=2,'wheel over card text reaches the end of the list');
      await click(button('뒤로'));
    }
    await click(button(/^초원길/));
    const odds=page.getByRole('region',{name:'다음 상대 출현 확률'});
    assert.deepEqual(await odds.locator('dd:last-child').allTextContents(),['55%','28%','13%','4%']);
    assert.ok(await page.locator('audio[data-chapter-music="main"]').evaluate(audio=>audio.currentTime)>=beforeWallpaper);
    assert.deepEqual(await odds.locator('.regional-rate-track span').evaluateAll(spans=>spans.map(span=>Number(span.dataset.basisPoints))),[5500,2800,1300,400]);
    const ratesBox=await odds.boundingBox(),searchBox=await button('게임 시작').boundingBox();
    assert.ok(ratesBox.y+ratesBox.height<=searchBox.y&&searchBox.y+searchBox.height<=height,'odds and the search control fit above the fold');
    const landscape=await page.locator('.regional-view>img').boundingBox();
    const panel=await page.locator('.regional-info').boundingBox();
    assert.ok(landscape.width>width*.35&&landscape.x+landscape.width<=panel.x+1);
    const barWidths=await odds.locator('.regional-rate-track span').evaluateAll(spans=>spans.map(span=>Math.abs(
      span.getBoundingClientRect().width-span.parentElement.getBoundingClientRect().width*Number(span.dataset.basisPoints)/10000)));
    assert.ok(barWidths.every(error=>error<.1));
    await shot('04-odds');
    const beforePicker=await save();
    await click(button('게임 시작'));await deck.waitFor();await shot('04-deck');
    await click(deck.getByRole('button',{name:'새 덱 만들기',exact:true}));
    await deck.getByRole('heading',{name:'새 덱의 직업 선택'}).waitFor();
    assert.equal(await deck.getByRole('button',{name:'뒤로',exact:true}).count(),1);
    await shot('04-deck-class');
    await click(deck.getByRole('button',{name:'뒤로',exact:true}));
    await deck.getByRole('heading',{name:'덱 선택'}).waitFor();
    await click(deck.getByRole('button',{name:'뒤로',exact:true}));await deck.waitFor({state:'hidden'});
    assert.deepEqual(await save(),beforePicker);
    await click(button('게임 시작'));await deck.waitFor();
    await pickMage();await launch().evaluate(button=>{button.click();button.click();});
    await intro.waitFor();
    assert.equal(await mulligan.count(),0);
    assert.equal((await save()).introPending,true);
    const ticket=(await save()).progress.active;
    const matchup=opponents.encounters.find(row=>row.id===ticket.encounterId);
    assert.equal(ticket.opponentDeck.heroClass,matchup.heroClass);
    assert.equal(ticket.opponentDeck.cards.length,30);
    assert.equal((await save()).checkpoint.input.difficulty,regionalDifficulty[ticket.rarity]);
    const rewardPreview=intro.getByRole('region',{name:'이번 상대 카드'});
    assert.equal(await rewardPreview.locator('[data-preview-card]').getAttribute('data-preview-card'),ticket.featuredCardId);
    const artBefore=await rewardPreview.locator('.painted-art').first().evaluate(art=>getComputedStyle(art).backgroundImage);
    assert.ok((await rewardPreview.locator('.battle-card').boundingBox()).width>=145);
    await shot('05-opponent');
    const beforeIntro=await save();
    await go();await resume();await intro.waitFor();assert.deepEqual(await save(),beforeIntro);
    await click(intro.getByRole('button',{name:'첫 손패 고르기'}));await mulligan.waitFor();
    assert.equal((await save()).introPending,undefined);
    assert.equal((await save()).checkpoint.state.players[0].mulliganDone,false);
    assert.deepEqual((await save()).progress.active,ticket);
    await go();await resume();await mulligan.waitFor();assert.equal(await intro.count(),0);
    const mulliganPortrait=page.locator('.mulligan-opponent .hero-portrait');
    assert.equal(await mulliganPortrait.getAttribute('data-portrait-card'),ticket.featuredCardId);
    await click(button(/^확정/));
    await page.locator('.battle.phase-playing').waitFor();
    assert.deepEqual((await save()).checkpoint.input.practiceOpponentDeck,ticket.opponentDeck);
    assert.equal(await page.locator('.battle').getAttribute('data-regional-board'),'grassroad');
    assert.equal(await page.locator('.battle').evaluate(board=>board.style.getPropertyValue('--regional-landscape')),`url("${imageSources[0]}")`);
    const art=await page.locator('.battle').evaluate(board=>board.style.getPropertyValue('--regional-board'));
    assert.match(art,/^url\("data:image\/webp;base64,/);
    assert.notEqual(art,`url("${imageSources[0]}")`);
    const portrait=page.locator('.enemy-hero-zone .hero-portrait');
    assert.equal(await portrait.getAttribute('data-portrait-card'),ticket.featuredCardId);
    assert.equal(await portrait.locator('.painted-art').first().evaluate(art=>getComputedStyle(art).backgroundImage),artBefore);
    assert.ok(await page.locator(`.enemy-hero-zone .hero-power.faction-${matchup.heroClass}`).isVisible());
    assert.equal(await page.locator('.app-header').evaluate(header=>getComputedStyle(header).display),'none');
    await shot('06-battle');
    await context.setOffline(true);
    await go();await click(button('모험'));await click(button('지역 조우 이어하기'));await click(button('전투 이어하기'));
    await page.locator('.battle.phase-playing').waitFor();
    assert.deepEqual((await save()).progress.active,ticket);
    assert.equal((await save()).checkpoint.input.difficulty,regionalDifficulty[ticket.rarity]);
    assert.equal(await portrait.getAttribute('data-portrait-card'),ticket.featuredCardId);

    // Begin with a real match save. Give the player a visible lethal to exercise
    // actual attack resolution, reward presentation, and settlement deterministically.
    await go();
    await page.evaluate(key=>{
      const stored=JSON.parse(localStorage.getItem(key));
      const state=stored.checkpoint.state;
      state.activePlayer=0;
      state.players[0].board=[{cardId:'wolf',instanceId:'finisher',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
      state.players[1].board=[];state.players[1].health=1;state.players[1].armor=0;
      localStorage.setItem(key,JSON.stringify(stored));
    },profileKey);
    await click(button('모험'));await click(button('지역 조우 이어하기'));await click(button('전투 이어하기'));
    await page.locator('[data-preview-minion=finisher]').press('Enter');
    await page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
    const result=page.getByRole('dialog',{name:'대전 결과'});
    const reward=result.getByRole('region',{name:'조우 보상'}).locator('[data-preview-card]');
    await reward.waitFor();
    assert.equal(await reward.getAttribute('data-preview-card'),ticket.rewardCardId);
    assert.equal(await reward.locator('.painted-art').first().evaluate(art=>getComputedStyle(art).backgroundImage),artBefore);
    await result.getByText('지역 수집 0/15 → 1/15').waitFor();
    assert.deepEqual((await save()).progress.collected,[ticket.rewardCardId]);
    await shot('07-reward');
    await go();await click(button('모험'));await click(button('지역 조우 이어하기'));await click(button('전투 이어하기'));
    await click(result.getByRole('button',{name:'지역 복귀'}));
    await page.getByText('공용 1/15종',{exact:true}).waitFor();
    assert.deepEqual((await save()).progress.collected,[ticket.rewardCardId]);
    assert.equal((await save()).progress.classes.mage.xp,60);
    await shot('08-return');
    await click(button('뒤로'));await click(button('새 모험 도감'));
    assert.equal(await page.locator(`[data-preview-card="${ticket.rewardCardId}"]`).count(),1);
    await go();await click(button('모험'));assert.deepEqual((await save()).progress.collected,[ticket.rewardCardId]);
    assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),legacyKey),legacy);
    if(width===1280){
      const afterWin=(await save()).progress;
      await click(button(/^기본판 오리지널 수집/));await click(button(/^초원길/));
      assert.equal(await button(/^지역 재탐색/).isDisabled(),true);
      await page.clock.setFixedTime(new Date(afterWin.nextSearchAt+1000));
      await go();await click(button('모험'));await click(button(/^기본판 오리지널 수집/));await click(button(/^초원길/));
      await start();await click(intro.getByRole('button',{name:'첫 손패 고르기'}));await click(button(/^확정/));
      await page.locator('.battle.phase-playing').waitFor();
      const retry=(await save()).progress.active;
      assert.notEqual(retry.rewardCardId,ticket.rewardCardId);
      await go();
      await page.evaluate(key=>{
        const data=JSON.parse(localStorage.getItem(key));
        const state=data.checkpoint.state;
        state.activePlayer=0;
        state.players[1].board=[{cardId:'wolf',instanceId:'opponent-finisher',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
        state.players[0].board=[];state.players[0].health=1;state.players[0].armor=0;
        localStorage.setItem(key,JSON.stringify(data));
      },profileKey);
      await click(button('모험'));await click(button('지역 조우 이어하기'));await click(button('전투 이어하기'));
      await click(button('턴 종료'));
      await result.getByRole('button',{name:'지역 복귀'}).waitFor();
      assert.deepEqual((await save()).progress.classes.mage,{games:2,xp:90});
      assert.deepEqual((await save()).progress.collected,[ticket.rewardCardId]);
      assert.deepEqual((await save()).receipt.classCards,[]);
      await click(result.getByRole('button',{name:'지역 복귀'}));
      await page.getByText('공용 1/15종',{exact:true}).waitFor();
      assert.equal(await button(/^지역 재탐색/).isDisabled(),true);
      await page.clock.setFixedTime(new Date((await save()).progress.nextSearchAt+1000));
      await button('게임 시작').waitFor();
      assert.equal(await button('게임 시작').isEnabled(),true);
      await go();await click(button('모험'));
      await click(page.getByText('이전 저장 이어하기',{exact:true}));
      await click(button('이전 지역 경기'));
      await click(button('초원길 이어하기'));
      await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
      const old=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),legacyKey);
      assert.deepEqual(old.pending.checkpoint.state.players[0].hand,legacy.pending.checkpoint.state.players[0].hand);
      await shot('09-legacy-resume');

      const full=opponents.encounters.filter(entry=>entry.regionId==='grassroad').map(entry=>entry.rewardCardId);
      await go();
      await page.evaluate(({profileKey,full})=>{
        const save=JSON.parse(localStorage.getItem(profileKey));
        save.progress.collected=full;save.progress.regionWins.grassroad=15;
        localStorage.setItem(profileKey,JSON.stringify(save));
      },{profileKey,full});
      await click(button('모험'));await click(button(/^기본판 오리지널 수집/));await click(button(/^초원길/));
      await page.getByRole('status').filter({hasText:'지역 수집 완료 · 15/15'}).waitFor();
      assert.equal(await button('게임 시작').count(),0);
      await shot('10-complete');
      await click(button('뒤로'));
      await page.getByRole('heading',{name:'기본판 · 9지역'}).waitFor();
    }
    assert.deepEqual(errors,[]);
    t.diagnostic(JSON.stringify({viewport:[width,height],opponent:matchup.id,reward:ticket.rewardCardId,offline:true}));
  });
}
