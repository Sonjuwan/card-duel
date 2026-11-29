import {chooseBasicDeck} from './deck-selection-browser.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {LocalDuel} from '../src/local-duel.ts';
import {createOfflineRankedInput} from '../src/offline-growth.ts';
import {createHash} from 'node:crypto';
import {CardStore} from '../../server/card-store.ts';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {loadCatalog} from '../../server/server.ts';
import {offlineGrowth,readOfflineGrowth} from '../src/offline-growth.ts';

async function previewBrowser(t){
  const server=createSoloAppServer(process.env.CARD_DUEL_GEOMETRY_BASELINE);
  server.prependListener('request',req=>{
    if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  }));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  return {browser,url:'http://127.0.0.1:'+server.address().port+'/ui-preview/'};
}

async function expectFullCard(card){
  const geometry=await card.evaluate(element=>{
    const face=element.getBoundingClientRect();
    const art=element.querySelector('.card-art').getBoundingClientRect();
    const badge=element.querySelector('.card-mana').getBoundingClientRect();
    const copy=element.querySelector('.card-copy');
    return {ratio:face.width/face.height,artFraction:art.height/face.height,artCenter:art.x+art.width/2-face.x-face.width/2,
      badgeOverArt:badge.right>art.left&&badge.left<art.left+art.width/2&&badge.bottom>art.top&&badge.top<art.bottom,
      copyHeight:copy.clientHeight,copyOverflow:getComputedStyle(copy).overflowY};
  });
  assert.ok(Math.abs(geometry.ratio-1/1.55)<.02,JSON.stringify(geometry));
  assert.ok(geometry.artFraction>.43&&geometry.artFraction<.6,JSON.stringify(geometry));
  assert.ok(Math.abs(geometry.artCenter)<1,JSON.stringify(geometry));
  assert.ok(geometry.badgeOverArt&&geometry.copyHeight>0,JSON.stringify(geometry));
  assert.ok(['auto','scroll'].includes(geometry.copyOverflow),JSON.stringify(geometry));
}

test('preview book, audio settings and saved match work across desktop, tablet and phone',{timeout:90000},async t=>{
  const {browser,url}=await previewBrowser(t);
  mkdirSync('ui-evidence',{recursive:true});
  for(const [label,width,height,hasTouch] of [['pc',1920,1080,false],['tablet',1024,768,true],['phone',844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch});
    const page=await context.newPage();
    page.setDefaultTimeout(6500);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.getByRole('button',{name:'설정',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'설정',exact:true});
    const effects=settings.getByRole('slider',{name:'효과음 볼륨'});
    const mute=settings.getByRole('button',{name:'전체 음소거'});
    assert.equal(await settings.getByRole('slider',{name:'배경음악 음량'}).count(),0);
    assert.equal(await effects.inputValue(),'75');
    await effects.fill('27');
    await mute.click();
    assert.equal(await mute.getAttribute('aria-pressed'),'true');
    assert.equal(await effects.inputValue(),'27');
    await settings.getByRole('button',{name:'기본 설정으로 복원'}).click();
    assert.equal(await mute.getAttribute('aria-pressed'),'false');
    assert.equal(await effects.inputValue(),'75');
    await page.screenshot({path:'ui-evidence/audio-'+label+'.png'});
    await settings.getByRole('button',{name:'닫기',exact:true}).click();
    await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
    assert.equal(await page.locator('input[type=file]').count(),0);
    assert.equal(await page.getByRole('button',{name:/백업|복원/}).count(),0);
    const reward=await page.locator('.road-stop .battle-card').first().boundingBox();
    assert.ok(reward&&Math.abs(reward.width/reward.height-1/1.55)<.025,label+' reward ratio '+JSON.stringify(reward));
    await page.getByRole('button',{name:'다음 보상 구간'}).click();
    await page.getByRole('button',{name:'이전 보상 구간'}).click();
    await page.screenshot({path:'ui-evidence/road-'+label+'.png'});
    await page.getByRole('button',{name:'메인으로'}).click();
    await page.getByRole('button',{name:/등급/}).click();
    await page.getByRole('img',{name:'브론즈 V',exact:true}).waitFor();
    await page.screenshot({path:'ui-evidence/rank-'+label+'.png'});
    await page.getByRole('button',{name:'메인으로'}).click();
    await page.getByRole('button',{name:'카드 도감',exact:true}).click();
    const settingsRect=await page.getByRole('button',{name:'설정',exact:true}).boundingBox();
    const homeRect=await page.getByRole('button',{name:'메인으로'}).boundingBox();
    assert.ok(settingsRect.x+settingsRect.width<width*.5&&homeRect.x>width*.5);
    const pageCards=page.locator('.collection-leaf .battle-card');
    await pageCards.first().waitFor();
    assert.equal(await pageCards.count(),height<=540?4:8,label);
    assert.deepEqual(await page.locator('.book-class-tabs button').allTextContents(),['전','주','도','성','냥','드','흑','마','사','공']);
    const size=await pageCards.first().boundingBox();
    assert.ok(Math.abs(size.width/size.height-1/1.55)<.04,JSON.stringify(size));
    await page.getByRole('button',{name:'주술사',exact:true}).click();
    assert.match(await page.locator('.book-page-status').textContent(),/주술사 1\//);
    await page.getByRole('button',{name:'이전 페이지',exact:true}).click();
    assert.match(await page.locator('.book-page-status').textContent(),/전사 \d+\//);
    if(height<=540)await page.getByRole('button',{name:'카드 필터',exact:true}).click();
    await page.getByRole('button',{name:'10마나 이상',exact:true}).click();
    await page.getByRole('button',{name:'필터 초기화',exact:true}).click();
    if(height<=540)await page.getByRole('dialog',{name:'카드 필터',exact:true}).getByRole('button',{name:'닫기',exact:true}).click();
    assert.equal(await page.locator('.collection-inspector-sidebar').count(),0);
    await page.waitForFunction(()=>{
      const selected=document.querySelector('.book-class-tabs button[aria-pressed=true]');
      const other=document.querySelector('.book-class-tabs button[aria-pressed=false]');
      const ratio=selected?.getBoundingClientRect().width/other?.getBoundingClientRect().width;
      return ratio>=1.39&&ratio<=1.51;
    });
    const bookmarks=await page.locator('.book-class-tabs button').evaluateAll(tabs=>{
      const selected=tabs.find(tab=>tab.getAttribute('aria-pressed')==='true');
      const other=tabs.find(tab=>tab!==selected);
      return {width:selected.getBoundingClientRect().width/other.getBoundingClientRect().width,
        left:selected.getBoundingClientRect().left};
    });
    assert.ok(bookmarks.width>=1.39&&bookmarks.width<=1.51&&bookmarks.left>=0,label+' '+JSON.stringify(bookmarks));
    const geometry=await page.locator('.collection-book').evaluate(book=>({
      scrolling:book.scrollHeight>book.clientHeight+2,
      edge:book.previousElementSibling.getBoundingClientRect().height,
      book:book.getBoundingClientRect().height,
      top:Math.min(...Array.from(book.querySelectorAll('.battle-card'),card=>card.getBoundingClientRect().top)),
      tab:document.querySelector('.book-class-tabs button[aria-pressed=true]').getBoundingClientRect().top,
    }));
    assert.equal(geometry.scrolling,false);
    assert.ok(geometry.edge>=geometry.book);
    assert.ok(geometry.top>=0&&geometry.tab>=0,label+' spread clipping '+JSON.stringify(geometry));
    await page.screenshot({path:'ui-evidence/integrated-'+label+'-catalog.png'});
    await page.getByRole('button',{name:'메인으로'}).click();
    await page.getByRole('button',{name:'대전',exact:true}).click();
    assert.equal(await page.locator('.preview-deck-grid > *').count(),9);
    assert.equal(await page.locator('.preview-hero-grid').count(),0);
    await chooseBasicDeck(page,'전사');
    await page.getByRole('button',{name:'선택한 덱으로 대전 시작'}).click();
    await page.locator('.mulligan-cards .battle-card').first().waitFor();
    const selected=page.locator('.mulligan-cards .battle-card').first();
    assert.equal(await page.locator('.compact-home-trigger').count(),0);
    await selected.click();
    assert.equal(await selected.getAttribute('aria-pressed'),'true');
    assert.equal(await selected.locator('.mulligan-replace-cross').isVisible(),true);
    await expectFullCard(selected);
    const confirm=await page.locator('.mulligan-confirm').boundingBox();
    const heading=await page.locator('.mulligan-heading').boundingBox();
    assert.ok(confirm&&confirm.height>=44&&confirm.y+confirm.height<=height,label+' confirm fit');
    assert.ok(heading&&heading.y>=0&&heading.y+heading.height<confirm.y,label+' heading fit');
    await page.screenshot({path:'ui-evidence/mulligan-'+label+'.png'});
    await selected.click();assert.equal(await selected.getAttribute('aria-pressed'),'false');
    const battleSettings=page.getByRole('button',{name:'전투 설정'});
    await battleSettings.click();
    const toolbar=page.locator('.battle-settings-dialog');
    for(const heading of ['오디오','전투 연출','게임 관리']){
      assert.equal(await toolbar.getByRole('heading',{name:heading,exact:true}).count(),1);
    }
    const continueGame=toolbar.getByRole('button',{name:'게임 계속하기',exact:true});
    const continueBounds=await continueGame.boundingBox(),panel=await toolbar.boundingBox();
    assert.ok(panel&&panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width&&panel.y+panel.height<=height);
    assert.ok(continueBounds&&continueBounds.x>=0&&continueBounds.y>=0&&
      continueBounds.x+continueBounds.width<=width&&continueBounds.y+continueBounds.height<=height,JSON.stringify({label,continueBounds,panel}));
    for(const name of ['오디오','전투 연출','게임 관리']){
      const section=await toolbar.getByRole('heading',{name,exact:true}).boundingBox();
      assert.ok(section&&section.x>=panel.x&&section.x+section.width<=panel.x+panel.width,JSON.stringify({label,name,panel,section}));
    }
    assert.equal(await toolbar.evaluate(el=>el.scrollHeight>el.clientHeight+2),false,label+' settings fit');
    assert.equal(await toolbar.getByRole('button',{name:'기록',exact:true}).count(),0);
    const sound=toolbar.getByRole('button',{name:/^효과음 (켜짐|꺼짐)$/});
    const allMute=toolbar.getByRole('button',{name:'전체 음소거'});
    await sound.click();
    assert.equal(await sound.getAttribute('aria-pressed'),'false');
    assert.equal(await allMute.getAttribute('aria-pressed'),'false');
    await toolbar.getByRole('button',{name:'기본 설정으로 복원'}).click();
    assert.equal(await sound.getAttribute('aria-pressed'),'true');
    await page.screenshot({path:'ui-evidence/battle-settings-'+label+'.png'});
    const quality=toolbar.getByRole('combobox',{name:'전투 연출 품질',exact:true});
    const initialQuality=await quality.inputValue();
    await quality.selectOption('economy');
    await continueGame.click();
    await selected.waitFor();
    await battleSettings.click();
    assert.equal(await quality.inputValue(),'economy');
    await quality.selectOption(initialQuality);
    await page.getByRole('button',{name:'저장 후 나가기'}).click();
    const resume=page.getByRole('button',{name:'이어서 플레이하기'});
    const restart=page.getByRole('button',{name:'새로운 게임 시작'});
    await resume.waitFor();
    const left=await resume.boundingBox(),right=await restart.boundingBox();
    assert.ok(left&&right&&left.y+left.height<right.y);
    page.once('dialog',dialog=>dialog.dismiss());
    await restart.click();
    await resume.click();
    await page.locator('.mulligan-cards .battle-card').first().waitFor();
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button',{name:'대전',exact:true}).click();
    await resume.click();
    await page.locator('.mulligan-cards .battle-card').first().waitFor();
    await page.locator('.mulligan-cards .battle-card').first().click();
    await page.locator('.mulligan-confirm').click();
    await page.locator('.mulligan-cards[data-exchange=reveal] .mulligan-card-back').first().waitFor();
    // A turn-start draw legitimately redistributes the hand fan. Measure hover
    // only once the local player's turn and its last playback frame are settled.
    await page.waitForFunction(()=>document.querySelector('.end-turn.your-turn')&&
      !document.querySelector('.duel-screen.is-playing-fx'),null,{timeout:30000});
    const hand=page.locator('.own-hand .hand-card-slot .battle-card').first();
    assert.equal(await page.locator('.compact-home-trigger').count(),0);
    if(height<=540){
      const folded=page.locator('.folded-hand');
      await folded.waitFor();
      await hand.waitFor({state:'hidden'});
      const board=page.locator('.friendly-board');
      const before=await board.boundingBox();
      await folded.tap();
      await hand.waitFor();
      assert.deepEqual(await board.boundingBox(),before,label+' hand does not reflow the board');
      await page.screenshot({path:'ui-evidence/hand-'+label+'.png'});
      assert.equal(await folded.getAttribute('aria-expanded'),'true',label+' hand stays open between touches');
      await folded.tap();
      await hand.waitFor({state:'hidden'});
    }else if(!hasTouch){
      await hand.waitFor();
      await page.mouse.move(3,3);
      const before=await hand.boundingBox();
      const mana=await page.locator('.battle-mana .mana-display').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON()));
      await hand.hover();
      if(process.env.CARD_DUEL_GEOMETRY_BASELINE){
        await page.locator('[data-hover-preview]').waitFor();
        assert.deepEqual(await hand.boundingBox(),before);
      }else{
        await page.waitForFunction(width=>document.querySelector('.own-hand .hand-card-slot .battle-card').getBoundingClientRect().width>width*1.2,before.width);
        const expanded=await hand.boundingBox();
        assert.ok(expanded.y<before.y&&expanded.width/before.width<1.24,`${label} ${JSON.stringify(expanded)}`);
        assert.ok(await hand.locator('.card-copy').isVisible());
        assert.deepEqual(await page.locator('.battle-mana .mana-display').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON())),mana);
        await page.mouse.move(3,3);
        await page.waitForFunction(width=>Math.abs(document.querySelector('.own-hand .hand-card-slot .battle-card').getBoundingClientRect().width-width)<1,before.width);
      }
    }else{
      assert.equal(await page.locator('.folded-hand').isVisible(),false,label+' large-screen layout');
      await hand.waitFor();
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
});

test('all nine class portraits fit the requested landscape viewports',{timeout:90000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const sizes=[[1920,1080,false],[1600,900,false],[1366,768,false],[1280,720,false],
    [1280,800,true],[1180,820,true],[1024,768,true],[932,430,true],[844,390,true],[780,360,true],[640,360,true]];
  for(const [width,height,hasTouch] of sizes){
    const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,deviceScaleFactor:hasTouch?2:1});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(url);
      await page.getByRole('button',{name:'대전',exact:true}).click();
      await page.getByRole('button',{name:'새 덱 만들기',exact:true}).click();
      const tiles=page.locator('.preview-hero-tile');
      await tiles.first().waitFor();
      const home=await page.getByRole('button',{name:'메인으로',exact:true}).boundingBox();
      const settings=await page.getByRole('button',{name:'설정',exact:true}).boundingBox();
      const geometry=await tiles.evaluateAll(items=>items.map(tile=>{
        const rect=tile.getBoundingClientRect();
        const art=tile.querySelector('.preview-hero-art');
        const portrait=art.getBoundingClientRect();
        return {x:rect.x,y:rect.y,right:rect.right,bottom:rect.bottom,
          width:portrait.width/rect.width,height:portrait.height/rect.height,
          corner:parseFloat(getComputedStyle(art).borderTopLeftRadius)};
      }));
      assert.equal(geometry.length,9);
      for(const tile of geometry){
        const context=width+'x'+height+' '+JSON.stringify(tile);
        assert.ok(tile.x>=0&&tile.y>=0&&tile.right<=width+1&&tile.bottom<=height+1,context);
        for(const control of [home,settings]){
          assert.ok(control&&
            (tile.x>=control.x+control.width||tile.right<=control.x||
              tile.y>=control.y+control.height||tile.bottom<=control.y),context+' overlaps navigation '+JSON.stringify(control));
        }
        assert.ok(tile.width>=.85&&tile.height>=.65&&tile.corner>=8&&tile.corner<=12,context);
      }
    }finally{await context.close();}
  }
});


test('previously saved card rewards open each exact collection page without consuming ownership',{timeout:30000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const growth=offlineGrowth(loadCatalog());
  const record=readOfflineGrowth(undefined,growth);
  const cards=growth.unlocks.filter(item=>!record.profile.ownedCards.includes(item.cardId)).slice(0,2);
  assert.equal(cards.length,2);
  const xp=cards.at(-1).xp;
  record.profile.xp=xp;
  record.profile.ownedCards.push(...cards.map(item=>item.cardId));
  record.profile.rewardRoad.paths.original.xp=xp;
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.setDefaultTimeout(9000);
  await page.goto(url);
  const openRewards=()=>page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
  await openRewards();
  await page.getByRole('heading',{name:'오리지널 보상의 길'}).waitFor();
  await page.evaluate(async record=>{
    const request=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('growth','readwrite');
        tx.objectStore('growth').put(record,'player');
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },record);
  await page.reload();
  await openRewards();
  assert.equal(await page.locator('input[type=file]').count(),0);
  mkdirSync('ui-evidence',{recursive:true});
  for(const {cardId} of cards){
    const reward=page.locator(`.road-stop[data-state="owned"] button[data-preview-card="${cardId}"]`);
    const count=await reward.count();
    if(count===0)await page.getByRole('button',{name:'이전 보상 구간'}).click();
    await reward.click();
    const highlight=page.locator(`.reward-card-focus [data-preview-card="${cardId}"]`);
    await highlight.waitFor();
    assert.equal(await highlight.count(),1);
    await page.screenshot({path:`ui-evidence/reward-${cardId}.png`});
    await page.getByRole('button',{name:'메인으로',exact:true}).click();
    await openRewards();
  }
});

test('saved match awards persist before each click-confirmed reveal on desktop, tablet and phone',{timeout:50000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const {catalog,cards}=new CardStore().read();
  const growth=offlineGrowth(catalog),hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
  const initial=readOfflineGrowth(undefined,growth);
  initial.profile.xp=85;
  initial.profile.rank=25;
  initial.profile.rewardRoad.paths.original.xp=85;
  const input=createOfflineRankedInput({
    catalog,catalogHash:hash,deck:basicDeck(catalog,'warrior'),heroClass:'mage',difficulty:1,seed:3,code:'LOCAL-REWARD-CHECK'
  },initial,growth);
  const duel=new LocalDuel(input);
  duel.act(0,{type:'mulligan',replace:[]});
  duel.botStep();
  const snapshot=duel.checkpoint();
  snapshot.state.turn=snapshot.summary.turn=6;
  const expected=growth.unlocks.slice(0,2).map(item=>item.cardId);
  for (const [label,width,height,touch] of [['desktop',1280,800,false],['tablet',1024,768,true],['phone',844,390,true]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(7500);
      page.on('dialog',dialog=>void dialog.accept());
      await page.goto(url);
      await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
      await page.getByRole('heading',{name:'오리지널 보상의 길'}).waitFor();
      await page.evaluate(async({initial,snapshot})=>{
        const req=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
        const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
        await new Promise((resolve,reject)=>{
          const tx=db.transaction(['growth','matches'],'readwrite');
          tx.objectStore('growth').put(initial,'player');
          tx.objectStore('matches').put({hash:snapshot.catalogHash,owner:'fixture',snapshot});
          tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
        });
        db.close();
      },{initial,snapshot});
      await page.reload();
      await page.getByRole('button',{name:'대전',exact:true}).click();
      await page.getByRole('button',{name:'새로운 게임 시작'}).click();
      const overlay=page.getByRole('dialog',{name:'새 카드 획득'});
      const card=overlay.locator('[data-preview-card]');
      await overlay.waitFor();
      const press=()=>touch?page.touchscreen.tap(20,Math.floor(height/2)):page.mouse.click(20,Math.floor(height/2));
      await press();
      const ready=overlay.and(page.locator('[data-ready="true"]'));
      await ready.waitFor();
      await page.waitForTimeout(2450);
      assert.equal(await card.getAttribute('data-preview-card'),expected[0],label);
      assert.ok(await card.locator('.card-copy').isVisible());
      const bounds=await card.boundingBox();
      mkdirSync('ui-evidence',{recursive:true});
      await page.screenshot({path:`ui-evidence/reveal-${label}.png`});
      assert.ok(bounds&&bounds.height>=192&&bounds.y>=0&&bounds.y+bounds.height<=height,label+' '+JSON.stringify(bounds));
      await expectFullCard(card);
      const popup=await overlay.locator('.reward-reveal').boundingBox();
      assert.ok(Math.abs(bounds.x+bounds.width/2-popup.x-popup.width/2)<1,label+' reward center');
      const record=()=>page.evaluate(async()=>{
        const req=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
        const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
        try{
          return await new Promise((resolve,reject)=>{
            const read=db.transaction('growth').objectStore('growth').get('player');
            read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);
          });
        }finally{db.close();}
      });
      const saved=await record();
      assert.equal(saved.profile.xp,220);
      assert.deepEqual(saved.settledMatchIds,[input.code]);
      assert.ok(expected.every(id=>saved.profile.ownedCards.includes(id)));
      if(touch){await press();await press();}
      else await page.mouse.dblclick(20,Math.floor(height/2));
      await overlay.locator(`[data-preview-card="${expected[1]}"]`).waitFor();
      await ready.waitFor();
      assert.equal(await card.count(),1);
      if(label==='phone'){
        await page.reload();
        await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).waitFor();
      }else{
        await press();
        await overlay.waitFor({state:'detached'});
      }
      assert.deepEqual(await record(),saved,label);
    }finally{await context.close();}
  }
});

test('basic deck can be copied without replacing a named deck',{timeout:25000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const original=basicDeck(loadCatalog(),'mage');
  const prior={name:'기존 마법사 덱',deck:original};
  const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  try{
    await context.addInitScript(saved=>{
      localStorage.setItem('card-duel-ui-preview-slot-1:card-duel-saved-decks',JSON.stringify([saved]));
    },prior);
    const page=await context.newPage();
    await page.goto(url);
    await page.getByRole('button',{name:'대전',exact:true}).tap();
    await chooseBasicDeck(page,'마법사');
    assert.equal(await page.getByRole('button',{name:'선택한 덱으로 대전 시작'}).isEnabled(),true);
    assert.equal(await page.getByRole('button',{name:'편집',exact:true}).isDisabled(),true);
    await page.getByRole('button',{name:'새 덱 만들기',exact:true}).tap();
    await page.getByRole('button',{name:'마법사',exact:true}).tap();
    await page.getByRole('button',{name:'덱 관리',exact:true}).tap();
    const deckManagement=page.getByRole('dialog',{name:'덱 관리',exact:true});
    await deckManagement.getByRole('button',{name:'기본 덱 복제',exact:true}).tap();
    await deckManagement.getByRole('button',{name:'닫기',exact:true}).tap();
    await page.locator('.deck-sidebar').waitFor();
    assert.equal(await page.getByPlaceholder('저장할 덱 이름').inputValue(),'');
    await page.getByPlaceholder('저장할 덱 이름').fill('기본 덱 복제본');
    await page.getByRole('button',{name:'덱 저장',exact:true}).tap();
    await page.waitForFunction(()=>localStorage.getItem('card-duel-ui-preview-slot-1:card-duel-saved-decks')?.includes('기본 덱 복제본'));
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('card-duel-ui-preview-slot-1:card-duel-saved-decks')));
    assert.deepEqual(saved.find(entry=>entry.name===prior.name),prior);
    assert.deepEqual(saved.find(entry=>entry.name==='기본 덱 복제본').deck,original);
  }finally{await context.close();}
});

test('mixed-class decks share one picker, selection and editing across desktop and phone',{timeout:55000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const key='card-duel-ui-preview-slot-1:card-duel-saved-decks';
  const source=basicDeck(loadCatalog(),'mage');
  const paladin=basicDeck(loadCatalog(),'paladin');
  const fixtures=Array.from({length:10},(_,index)=>({name:'보관 덱 '+(index+1),deck:index%2?paladin:source}));
  mkdirSync('ui-evidence',{recursive:true});
  for(const [label,width,height,touch] of [['pc',1366,768,false],['tablet',1024,768,true],['phone',844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
      await context.addInitScript(({key,fixtures})=>{
        if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(fixtures));
      },{key,fixtures});
      const page=await context.newPage();
      page.setDefaultTimeout(6500);
      await page.goto(url);
      const button=name=>page.getByRole('button',{name,exact:true});
      const picker=page.locator('.preview-deck-select');
      const grid=picker.locator('.preview-deck-grid');
      assert.equal(await button('덱 목록').count(),0);
      await button('대전').click();
      assert.equal(await page.locator('.preview-hero-tile').count(),0);
      const first=await grid.locator('button').first().boundingBox();
      assert.equal(await grid.locator(':scope > button').count(),9);
      assert.ok(await grid.locator('.faction-mage .deck-slot-portrait [data-art-asset]').count());
      assert.ok(await grid.locator('.faction-paladin .deck-slot-portrait [data-art-asset]').count());
      assert.deepEqual(await grid.locator('button').first().locator('strong').evaluate(node=>[getComputedStyle(node).color,getComputedStyle(node).fontWeight]),['rgb(255, 255, 255)','900']);
      const ready=button('선택한 덱으로 대전 시작');
      assert.ok(await ready.isDisabled());
      const start=await button('선택한 덱으로 대전 시작').boundingBox();
      assert.ok(Math.abs(start.x+start.width/2-width/2)<2,label+' centered start');
      const actions=await picker.locator('.preview-deck-shortcuts button').evaluateAll(items=>items.map(item=>{
        const box=item.getBoundingClientRect();return [Math.round(box.width),Math.round(box.height)];
      }));
      assert.ok(actions.every(size=>Math.abs(size[0]-actions[0][0])<=1&&size[1]===actions[0][1]));
      const firstDeck=grid.locator('button').first();
      await firstDeck.click();
      assert.equal(await firstDeck.getAttribute('aria-pressed'),'true');
      assert.equal(await firstDeck.evaluate(node=>getComputedStyle(node).borderTopColor),'rgb(237, 200, 137)');
      await page.screenshot({path:`ui-evidence/deck-select-${label}.png`});
      await button('다음 덱 페이지').click();
      const last=grid.locator('button').first();
      assert.equal(await grid.locator(':scope > *').count(),9);
      const lastSize=await last.boundingBox();
      assert.deepEqual([lastSize.width,lastSize.height],[first.width,first.height]);
      await last.click();
      await button('편집').click();
      assert.equal(await page.getByPlaceholder('저장할 덱 이름').inputValue(),fixtures[9].name);
      assert.equal(await page.locator('.deck-live-count').textContent(),'30/30');
      page.once('dialog',dialog=>void dialog.accept());
      await button('덱 저장').click();
      assert.equal(await grid.locator('button[aria-pressed=true] strong').textContent(),fixtures[9].name);
      page.once('dialog',dialog=>void dialog.accept());
      await button('덱 삭제').click();
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).length===9,key);
      assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),fixtures.slice(0,9));
      await button('메인으로').click();
      await button('대전').click();
      assert.equal(await grid.locator(':scope > button').count(),9);
      await chooseBasicDeck(page,'주술사');
      assert.equal(await button('편집').isDisabled(),true);
      assert.equal(await page.locator('[data-deck-screen=saved]').count(),0);
    }finally{await context.close();}
  }
});

test('expansion rewards are hidden for players and browsable for developers on desktop and phone',{timeout:50000},async t=>{
  const {browser,url}=await previewBrowser(t);
  mkdirSync('ui-evidence',{recursive:true});
  for(const viewport of [{width:1280,height:800},{width:844,height:390}]){
    const page=await browser.newPage({viewport});
    try{
      await page.goto(url);
      await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
      const road=page.getByRole('region',{name:'보상의 길',exact:true});
      await road.getByText('0 / 69,600 XP',{exact:true}).waitFor();
      assert.equal(await road.getByRole('button',{name:/제1확장팩/}).count(),0);
      await page.getByRole('button',{name:'메인으로',exact:true}).click();
      await page.getByRole('button',{name:'개발자 모드',exact:true}).click();
      await page.locator('.preview-mode-choices').getByRole('button',{name:'개발자 모드',exact:true}).click();
      await page.getByRole('button',{name:'메인으로',exact:true}).click();
      await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
      const original=road.getByRole('button',{name:/오리지널 보상의 길.*진행 중/});
      await road.getByRole('button',{name:/제1확장팩.*잠금.*0\/153/}).click();
      await road.getByText('0 / 46,000 XP',{exact:true}).waitFor();
      const next=road.getByRole('button',{name:'다음 보상 구간'});
      while(await next.isEnabled())await next.click();
      await road.getByRole('button',{name:/전설 묶음.*9종/}).click();
      const dialog=page.getByRole('dialog',{name:'전설 묶음 카드'});
      assert.equal(await dialog.getByRole('listitem').count(),9);
      await dialog.getByText('묶음 해금 비용 7,200 XP · 누적 32,400 XP',{exact:true}).waitFor();
      assert.equal(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1),true);
      await dialog.getByRole('button',{name:'닫기',exact:true}).click();
      await original.click();
      await road.getByText('0 / 69,600 XP',{exact:true}).waitFor();
      assert.equal(await road.evaluate(el=>el.scrollHeight<=el.clientHeight+1),true);
      await road.getByText(/다음 보상까지 100 XP · 해금 비용 100 XP/).waitFor();
      await page.screenshot({path:`ui-evidence/reward-xp-${viewport.width}.png`});
    }finally{await page.close();}
  }
});

test('legacy reward progress is archived in IndexedDB before the migrated record is committed',{timeout:25000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await page.goto(url);
  const openRewards=()=>page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
  await openRewards();
  await page.getByRole('heading',{name:'오리지널 보상의 길'}).waitFor();
  const legacy=readOfflineGrowth(undefined,offlineGrowth(loadCatalog()));
  legacy.profile.xp=50;
  legacy.profile.ownedCards.push('harvest_golem');
  legacy.profile.rewardRoad={selectedPathId:'original',paths:{original:{xp:40,complete:false}}};
  const access=(record)=>page.evaluate(async record=>{
    const request=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('growth',record?'readwrite':'readonly'),store=tx.objectStore('growth');
        const current=record?store.put(record,'player'):store.get('player');
        const backup=store.get('before-sequential-rewards');
        tx.oncomplete=()=>resolve({current:current.result,backup:backup.result});
        tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },record);
  await access(legacy);
  await page.reload();
  await openRewards();
  await page.getByText('50 / 69,600 XP',{exact:true}).waitFor();
  const {current,backup}=await access(null);
  assert.deepEqual(backup,legacy);
  assert.equal(current.profile.rewardRoad.schema,3);
  assert.equal(current.profile.rewardRoad.migration.previousPaths.original.xp,40);
  assert.ok(current.profile.ownedCards.includes('harvest_golem'));
  await page.close();
});

test('developer collection exposes actual T1100 expansion cards in their own filter',{timeout:30000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await page.goto(url);
  await page.getByRole('button',{name:'개발자 모드',exact:true}).click();
  await page.locator('.preview-mode-choices').getByRole('button',{name:'개발자 모드',exact:true}).click();
  await page.getByRole('button',{name:'카드 도감',exact:true}).click();
  await page.locator('.developer-catalog-count').getByText(/덱 구성 535종/).waitFor();
  await page.getByRole('button',{name:/제1확장팩.*153/}).click();
  const visible=await page.locator('.collection-leaf [data-preview-card]').evaluateAll(cards=>cards.map(card=>card.getAttribute('data-preview-card')));
  assert.ok(visible.length>0 && visible.length<=8);
  assert.ok(visible.every(id=>id?.startsWith('exp1_c_')));
  await page.close();
});

test('Double Volley waits for two distinct targets on desktop and a touch screen',{timeout:60000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const {catalog,cards}=new CardStore().read();
  const catalogHash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
  const deck=basicDeck(catalog,'hunter');
  const duel=new LocalDuel({catalog,catalogHash,deck,heroClass:'mage',difficulty:1,seed:2250,firstPlayer:0,code:'LOCAL-T2250'});
  duel.act(0,{type:'mulligan',replace:[]});
  duel.botStep();
  const snapshot=duel.checkpoint();
  assert.equal(snapshot.state.phase,'playing');
  assert.equal(snapshot.state.activePlayer,0);
  snapshot.state.players[0].mana=snapshot.state.players[0].maxMana=10;
  snapshot.state.players[0].hand=[{cardId:'double_volley',instanceId:'volley'}];
  snapshot.state.players[1].board=['first','second','third'].map((instanceId,enteredOrder)=>({
    cardId:'wolf',instanceId,attack:3,health:7,maxHealth:7,attacksRemaining:0,enteredOrder,
  }));
  for(const [width,height,hasTouch] of [[1280,800,false],[844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,reducedMotion:'reduce'});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(9000);
      await page.goto(url);
      await page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
      await page.getByRole('heading',{name:'오리지널 보상의 길'}).waitFor();
      await page.evaluate(async snapshot=>{
        const request=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
        const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
        try{
          await new Promise((resolve,reject)=>{
            const tx=db.transaction('matches','readwrite');
            tx.objectStore('matches').put({hash:snapshot.catalogHash,owner:'fixture',snapshot});
            tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
          });
        }finally{db.close();}
      },snapshot);
      await page.reload();
      await page.getByRole('button',{name:'대전',exact:true}).click();
      await page.getByRole('button',{name:'이어서 플레이하기'}).click();
      const mana=page.locator('.own-mana .mana-number');
      const spell=page.locator('.battle-hand [data-preview-card="double_volley"]');
      const first=page.locator('[data-preview-minion="first"]');
      const second=page.locator('[data-preview-minion="second"]');
      const third=page.locator('[data-preview-minion="third"]');
      await first.waitFor();
      if(hasTouch){
        await page.locator('.folded-hand').tap();
        const cdp=await context.newCDPSession(page);
        const a=await spell.boundingBox(),b=await first.boundingBox();
        assert.ok(a&&b);
        const start={x:Math.round(a.x+a.width/2),y:Math.round(a.y+a.height/2)};
        const end={x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};
        const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        await touch('touchStart',[start]);
        for(let step=1;step<=8;step++){
          await touch('touchMove',[{x:Math.round(start.x+(end.x-start.x)*step/8),y:Math.round(start.y+(end.y-start.y)*step/8)}]);
        }
        await touch('touchEnd',[]);
      }else{
        await spell.press('Enter');
        await first.press('Enter');
      }
      await page.getByRole('status').filter({hasText:'두 번째 적 하수인을 선택하세요.'}).waitFor();
      assert.equal(await mana.textContent(),'10/10');
      assert.match(await first.getAttribute('aria-label'),/생명력 7/);
      assert.equal(await first.getAttribute('aria-disabled'),'true');
      assert.equal(await second.getAttribute('aria-disabled'),'false');
      if(hasTouch)await second.tap();
      else await second.press('Enter');
      await page.waitForFunction(()=>['first','second'].every(id=>
        document.querySelector(`[data-preview-minion="${id}"]`)?.getAttribute('aria-label')?.includes('생명력 4')))
        .catch(async error=>{
          t.diagnostic(`${width}x${height}, mana ${await mana.textContent()}, ${await page.locator('.arena-message').innerText()}, targets ${await first.getAttribute('aria-label')} / ${await second.getAttribute('aria-label')}`);
          throw error;
        });
      assert.equal(await mana.textContent(),'6/10');
      for(const minion of [first,second])assert.match(await minion.getAttribute('aria-label'),/생명력 4/);
      assert.match(await third.getAttribute('aria-label'),/생명력 7/);
      assert.equal(await spell.count(),0);
    }finally{await context.close();}
  }
});

test('flat-price balances migrate once in every save slot',{timeout:45000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  await page.goto(url);
  const catalog=loadCatalog(),growth=offlineGrowth(catalog),[original,expansion]=growth.rewardPaths;
  const access=(slot,record)=>page.evaluate(async ({slot,record})=>{
    const name='card-duel-solo-saves-v1'+(slot===1?'':'-slot-'+slot)+'-ui-preview';
    const request=indexedDB.open(name,2);
    const db=await new Promise((resolve,reject)=>{
      request.onupgradeneeded=()=>{request.result.createObjectStore('growth');request.result.createObjectStore('matches');};
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('growth',record?'readwrite':'readonly'),store=tx.objectStore('growth');
        const current=record?store.put(record,'player'):store.get('player');
        const backup=store.get('before-rarity-reward-pricing');
        tx.oncomplete=()=>resolve({current:current.result,backup:backup.result});
        tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },{slot,record});
  for(const [slot,xp,first,second,ownedFirst,ownedSecond,shown] of [
    [1,22199,{xp:22199,complete:false},{xp:0,complete:false},213,0,'41,699 / 69,600 XP'],
    [2,25050,{xp:24900,complete:true},{xp:150,complete:false},249,1,'69,600 / 69,600 XP'],
    [3,40300,{xp:24900,complete:true},{xp:15300,complete:true},249,153,'69,600 / 69,600 XP'],
  ]){
    const old=readOfflineGrowth(undefined,growth);
    const held=(path,count)=>path.unlocks.slice(0,count).map(card=>card.cardId);
    const deck={name:'보존 덱 '+slot,deck:basicDeck(catalog,'warrior')};
    Object.assign(old.profile,{xp,decks:[deck],ownedCards:[...growth.starterIds,...held(original,ownedFirst),...held(expansion,ownedSecond)].sort(),
      rewardRoad:{schema:2,selectedPathId:slot===1?original.id:expansion.id,paths:{[original.id]:first,[expansion.id]:second},legacyCompletionXp:{},reservedXp:slot===3?100:0}});
    await access(slot,old);
    await page.evaluate(slot=>localStorage.setItem('card-duel-ui-preview-active-solo-slot-v1',String(slot)),slot);
    await page.reload();
    const open=()=>page.getByRole('button',{name:/보상의 길|경험치 · 카드 획득/}).click();
    await open();
    await page.getByText(shown,{exact:true}).waitFor();
    const migrated=await access(slot,null);
    assert.deepEqual(migrated.backup,old);
    assert.equal(migrated.current.profile.rewardRoad.schema,3);
    assert.equal(migrated.current.profile.xp,xp);
    assert.deepEqual(migrated.current.profile.rewardRoad.paths[expansion.id],second);
    assert.deepEqual(migrated.current.profile.decks,[deck]);
    assert.deepEqual(migrated.current.profile.ownedCards,old.profile.ownedCards);
    await page.reload();
    await open();
    await page.getByText(shown,{exact:true}).waitFor();
    assert.deepEqual(await access(slot,null),migrated);
  }
  await page.close();
});

test('deck copy limits are shown immediately and stay separate from the catalogue',{timeout:60000},async t=>{
  const {browser,url}=await previewBrowser(t);
  mkdirSync('ui-evidence',{recursive:true});
  const catalog=loadCatalog();
  const ordinary=Object.values(catalog).find(card=>card.kind==='minion'&&card.class==='warrior'&&card.rarity==='common');
  const legendary=Object.values(catalog).find(card=>card.kind==='minion'&&card.class==='warrior'&&card.rarity==='legendary');
  for(const [width,height,touch] of [[1280,800,false],[844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
      const page=await context.newPage(),button=name=>page.getByRole('button',{name,exact:true});
      await page.goto(url);
      await button('개발자 모드').click();
      await page.locator('.preview-mode-choices').getByRole('button',{name:'개발자 모드',exact:true}).click();
      await button('시험 덱 구성').click();
      await button('새 덱 만들기').click();
      await button('전사').click();
      const book=page.locator('.deck-builder .collection-book');
      await book.waitFor();
      assert.equal(await book.locator('.battle-card').count(),height<=540?4:8);
      const filter=async (rarity,card)=>{
        await button('카드 필터').click();
        const dialog=page.getByRole('dialog',{name:'카드 필터',exact:true});
        await dialog.getByRole('combobox',{name:'카드 등급'}).selectOption(rarity);
        await dialog.getByRole('searchbox').fill(card.name);
        await dialog.getByRole('button',{name:'닫기',exact:true}).click();
      };
      for(const [card,limit] of [[ordinary,2],[legendary,1]]){
        await filter(card.rarity,card);
        const face=book.locator(`[data-preview-card="${card.id}"]`);
        const tile=face.locator('..');
        await face.waitFor();
        const initial=await face.boundingBox();
        assert.equal(await tile.getAttribute('data-deck-copy-limit'),null);
        for(let copies=1;copies<=limit;copies++){
          await face.click();
          assert.equal(await tile.getAttribute('data-deck-copy-limit'),copies===limit?'true':null);
        }
        await page.mouse.move(5,5);
        const full=await face.boundingBox();
        assert.ok(Math.abs(full.width-initial.width)<.5&&Math.abs(full.height-initial.height)<.5);
        assert.equal(await tile.locator('.deck-copy-complete').isVisible(),true);
        assert.equal(await face.locator('.card-copy').isVisible(),true);
        await page.screenshot({path:`ui-evidence/deck-cap-${card.rarity}-${width}.png`});
        const count=await page.locator('.deck-live-count').textContent();
        await face.click();
        const popup=page.getByRole('dialog',{name:'카드 확대 상세',exact:true});
        assert.equal(await popup.locator(`[data-preview-card="${card.id}"]`).count(),1);
        assert.equal(await page.locator('.deck-live-count').textContent(),count);
        await popup.getByRole('button',{name:'닫기',exact:true}).click();
        await page.locator(`[data-deck-card="${card.id}"] .deck-remove`).click();
        assert.equal(await tile.getAttribute('data-deck-copy-limit'),null);
      }
      await button('메인으로').click();
      await button('카드 도감').click();
      assert.equal(await page.locator('.collection-book [data-deck-copy-limit]').count(),0);
    }finally{await context.close();}
  }
});

test('player mode hides owned expansions and blocks legacy expansion decks without rewriting them',{timeout:30000},async t=>{
  const {browser,url}=await previewBrowser(t);
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  await page.goto(url);
  await page.getByRole('button',{name:'보상의 길',exact:true}).click();
  await page.getByRole('heading',{name:'오리지널 보상의 길'}).waitFor();
  const catalog=loadCatalog(),growth=offlineGrowth(catalog),[original,expansion]=growth.rewardPaths;
  const record=readOfflineGrowth(undefined,growth);
  const expansionId=expansion.cardIds.find(id=>catalog[id].class==='neutral');
  const deck=basicDeck(catalog,'warrior');
  deck.cards[0]=expansionId;
  const saved=[{name:'확장팩 보존 덱',deck}];
  const key='card-duel-ui-preview-slot-1:card-duel-saved-decks';
  const xp=original.unlocks.at(-1).xp+500;
  Object.assign(record.profile,{xp,ownedCards:[...growth.starterIds,expansionId].sort()});
  await page.evaluate(async ({record,key,saved})=>{
    localStorage.setItem(key,JSON.stringify(saved));
    const open=indexedDB.open('card-duel-solo-saves-v1-ui-preview',2);
    const db=await new Promise((resolve,reject)=>{
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('growth','readwrite');
        tx.objectStore('growth').put(record,'player');
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },{record,key,saved});
  await page.reload();
  await page.getByRole('button',{name:'카드 도감',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:/강철과 잿더미/}).count(),0);
  await page.getByRole('button',{name:'메인으로',exact:true}).click();
  await page.getByRole('button',{name:'대전',exact:true}).click();
  await page.getByRole('button',{name:/확장팩 보존 덱/}).click();
  assert.equal(await page.getByRole('button',{name:'선택한 덱으로 대전 시작'}).isDisabled(),true);
  await page.getByRole('button',{name:'편집',exact:true}).click();
  await page.getByText('개발자 전용 확장팩 카드 1장',{exact:true}).waitFor();
  assert.equal(await page.locator(`[data-preview-card="${expansionId}"]`).count(),0);
  assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),saved);
  await page.close();
});
