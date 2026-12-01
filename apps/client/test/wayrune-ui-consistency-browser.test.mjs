import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {levelProgress} from '../../../packages/career.ts';

const progressKey='runehall-tutorial-v3';
const chapterKey=slot=>`card-duel-ui-preview-slot-${slot}:card-duel-adventure-chapter-v1`;
const growthDb=slot=>slot===1?'card-duel-solo-saves-v1-ui-preview':`card-duel-solo-saves-v1-slot-${slot}-ui-preview`;
const tutorial={version:3,seen:true,started:true,current:2,completed:[0,1],finished:false,skipped:false};
const hero=(xp,wins,losses)=>({xp,wins,losses,draws:0,streak:0,bestStreak:wins,quests:0});
const pirate=hero(520,2,1),rogue=hero(1400,4,0);
const growth=withPirate=>{
  const record={wins:rogue.wins+(withPirate?pirate.wins:0),losses:withPirate?pirate.losses:0,draws:0};
  const revision=record.wins+record.losses;
  return {schema:1,profile:{revision,decks:[],xp:1200,rank:1,rankWins:0,questGames:0,ownedCards:[],
    matchStats:{ranked:record,pvp:{wins:0,losses:0,draws:0}},career:{schema:1,record,heroes:{rogue,...(withPirate?{pirate}:{})}}},
    settledMatchIds:Array.from({length:revision},(_,i)=>'fixture-'+i)};
};

test('chapter, picker, class growth and bookmark paths stay consistent at three sizes',{timeout:160000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',request=>{request.url=request.url.replace(/^\/ui-preview(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());

  for(const [width,height,touch] of [[640,300,true],[844,390,true],[1280,800,false]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'});
      const act=locator=>touch?locator.tap():locator.click();
      const focused=locator=>locator.evaluate(node=>document.activeElement===node);
      const storage=key=>page.evaluate(key=>localStorage.getItem(key),key);
      const picker=page.getByRole('dialog',{name:'모험 챕터 선택'});
      const prairie=page.getByRole('region',{name:'모험 · 여명의 길목'});
      const learning=page.getByRole('region',{name:'튜토리얼 모험 지도'});
      const arena=page.getByRole('region',{name:'투기장'});
      const play=page.getByRole('region',{name:'플레이'});
      const home=page.getByRole('navigation',{name:'게임 메뉴'});
      const enterPlay=()=>act(button('플레이',home));
      const enterAdventure=async()=>{await enterPlay();await act(button('모험',play));};
      const pickChapter=async (map,chapter)=>{
        await act(button('챕터 선택',map));
        await act(button(chapter,picker));
      };
      const headerIsAligned=async root=>{
        const header=root.locator('header').first();
        const title=await header.getByRole('heading').boundingBox();
        const chooser=await button('챕터 선택',header).boundingBox();
        assert.ok(title&&chooser&&title.y<chooser.y+chooser.height&&chooser.y<title.y+title.height);
        assert.ok(title.y<height*.3&&chooser.x+chooser.width<=width);
      };
      const backFrom=async (dialog,opener)=>{
        await act(button('뒤로',dialog));
        await dialog.waitFor({state:'hidden'});
        await opener.waitFor();
        await page.waitForFunction(name=>document.activeElement?.textContent?.trim()===name,await opener.textContent().then(s=>s.trim()));
        assert.ok(await focused(opener));
      };

      await page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`);
      await page.evaluate(async ({progressKey,tutorial,records})=>{
        localStorage.setItem(progressKey,JSON.stringify(tutorial));
        for(const [name,record] of records){
          const db=await new Promise((resolve,reject)=>{
            const open=indexedDB.open(name,2);
            open.onupgradeneeded=()=>{
              open.result.createObjectStore('matches',{keyPath:'hash'});
              open.result.createObjectStore('growth');
            };
            open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
          });
          await new Promise((resolve,reject)=>{
            const tx=db.transaction('growth','readwrite');
            tx.objectStore('growth').put(record,'player');
            tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
          });
          db.close();
        }
      },{progressKey,tutorial,records:[[growthDb(1),growth(true)],[growthDb(2),growth(false)]]});
      await page.reload();
      await enterAdventure();
      await act(button('튜토리얼',page.getByRole('region',{name:'모험 챕터 선택'})));
      const current=learning.locator('[aria-current="step"]');
      assert.match(await current.textContent(),/동전과 돌진/);
      await headerIsAligned(learning);
      const tutorialOpener=button('챕터 선택',learning);
      await act(tutorialOpener);
      await backFrom(picker,tutorialOpener);
      assert.match(await current.textContent(),/동전과 돌진/);
      assert.deepEqual(JSON.parse(await storage(progressKey)),tutorial);
      let confirmation;
      page.once('dialog',dialog=>{confirmation=dialog.message();void dialog.dismiss();});
      await act(button('튜토리얼 건너뛰기',learning));
      assert.match(confirmation,/튜토리얼을 건너뛰고/);
      assert.ok(await learning.isVisible());
      assert.deepEqual(JSON.parse(await storage(progressKey)),tutorial);
      await act(button('뒤로',learning));
      await play.waitFor();
      await act(button('모험',play));
      await learning.waitFor();
      await pickChapter(learning,'여명의 길목');

      await act(button('다음 챕터',prairie));
      await act(button(/^5번 /,prairie));
      const title=prairie.locator('aside h3'),selected=await title.textContent();
      await headerIsAligned(prairie);
      const prairieOpener=button('챕터 선택',prairie);
      await act(prairieOpener);
      await backFrom(picker,prairieOpener);
      assert.equal(await title.textContent(),selected);
      assert.equal(await button(/^5번 /,prairie).getAttribute('aria-pressed'),'true');
      await act(button('이전 챕터',prairie));
      const prairieDeck=button('덱 선택',prairie);
      await act(prairieDeck);
      await backFrom(page.getByRole('dialog',{name:'초원길 덱 선택'}),prairieDeck);
      assert.match(await title.textContent(),/^1 ·/);
      await act(button('뒤로',prairie));

      await act(button('투기장',play));
      const arenaDeck=button('덱 선택',arena);
      await act(arenaDeck);
      const arenaPicker=page.getByRole('dialog',{name:'덱 선택',exact:true});
      await act(button('새 덱 만들기',arenaPicker));
      await act(button('해적',arenaPicker));
      const editor=arenaPicker.locator('.deck-builder');
      await editor.getByPlaceholder('저장할 덱 이름').fill('유지할 해적 덱');
      await act(button('카드 필터',editor));
      const filter=page.getByRole('dialog',{name:'카드 필터'});
      await filter.getByLabel('카드 종류').selectOption('minion');
      await act(button('닫기',filter));
      await filter.waitFor({state:'hidden'});
      await act(button('다음 페이지',editor));
      const pageLabel=editor.locator('.book-page-status');
      const pageBefore=await pageLabel.textContent();
      const card=editor.locator('.collection-book .battle-card').first();
      await act(card);
      if(touch)await act(editor.locator('.collection-read-card').first());
      else {if(!await editor.locator('[data-deck-copy-limit=true]').count())await act(card);await act(card);}
      const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
      const count=await editor.locator('.deck-live-count').textContent();
      await act(button('닫기',detail));
      await detail.waitFor({state:'hidden'});
      assert.ok(await editor.isVisible());
      assert.equal(await editor.getByPlaceholder('저장할 덱 이름').inputValue(),'유지할 해적 덱');
      assert.equal(await editor.locator('.deck-live-count').textContent(),count);
      assert.equal(await pageLabel.textContent(),pageBefore);
      await act(button('카드 필터',editor));
      assert.equal(await filter.getByLabel('카드 종류').inputValue(),'minion');
      await act(button('닫기',filter));
      await backFrom(arenaPicker,arenaDeck);
      await act(button('뒤로',arena));
      await act(button('뒤로'));

      await act(button('카드 도감',home));
      const catalog=page.locator('.integrated-browser');
      for(const [name,short] of [['사제','사'],['사냥꾼',touch?'냥':'사']]){
        const bookmark=button(name,catalog.getByRole('navigation',{name:'카드 직업'}));
        assert.equal((await bookmark.textContent()).trim(),short);
        await act(bookmark);
        assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
        assert.match(await catalog.locator('.book-page-status').textContent(),new RegExp(`^${name} 1/`));
      }
      assert.equal(await catalog.locator('.collection-book').getAttribute('data-book-size'),touch?'4':'8');
      await act(button('뒤로'));

      const more=page.getByRole('region',{name:'기타'});
      const growthView=page.getByRole('region',{name:'직업별 성장'});
      const checkGrowth=async entry=>{
        await act(button('기타',home));
        await act(button('직업별 성장',more));
        const tile=button('해적 성장 상세',growthView);
        await tile.getByText(new RegExp(`${entry.wins}승 ${entry.losses}패`)).waitFor();
        assert.equal(await button('도적 성장 상세',growthView).count(),0);
        await act(tile);
        const detail=page.getByRole('dialog',{name:/해적 · Lv\./});
        await detail.getByRole('heading',{name:`해적 · Lv. ${levelProgress(entry.xp,'hero').level}`}).waitFor();
        await detail.getByText(`${entry.wins}승 ${entry.losses}패 0무`,{exact:true}).waitFor();
        const collection=detail.getByText('직업 카드 수집률',{exact:true}).locator('xpath=following-sibling::dd[1]');
        assert.match(await collection.textContent(),/\d+% \(\d+\/\d+\)/);
        await act(button('닫기',detail));
        await act(button('뒤로'));
      };
      await checkGrowth(pirate);
      await act(button('슬롯 선택',more));
      await act(button('슬롯 2'));
      await checkGrowth(hero(0,0,0));
      await act(button('뒤로'));
      await enterAdventure();
      assert.ok(await page.getByRole('region',{name:'모험 챕터 선택'}).isVisible());
      assert.equal(await storage(chapterKey(1)),'dawn');
      assert.equal(await storage(chapterKey(2)),null);
      await act(button('튜토리얼',page.getByRole('region',{name:'모험 챕터 선택'})));
      await learning.waitFor();
      await page.reload();await enterAdventure();await learning.waitFor();
      assert.equal(await storage(chapterKey(2)),'tutorial');
      const preserved=await page.evaluate(async name=>{
        const db=await new Promise((resolve,reject)=>{
          const req=indexedDB.open(name,2);
          req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
        });
        const record=await new Promise((resolve,reject)=>{
          const req=db.transaction('growth').objectStore('growth').get('player');
          req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
        });
        db.close();return record.profile.career.heroes;
      },growthDb(2));
      assert.deepEqual(preserved,{rogue});
      t.diagnostic(`${width}×${height}: chapter, picker, growth and bookmarks`);
    }finally{await context.close();}
  }
});
