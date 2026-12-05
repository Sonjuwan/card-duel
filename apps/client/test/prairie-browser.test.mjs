import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

const local=process.env.PRAIRIE_PUBLIC_URL;
const namespace=process.env.PRAIRIE_ROUTE==='ui-preview'||local&&new URL(local).pathname.includes('/ui-preview/')?'ui-preview':'dawn-playtest';
const officialKey='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
const playtestKey='wayrune-dawn-playtest-prairie-v1:1';
const storageKey=namespace==='ui-preview'?officialKey:playtestKey;
const otherStorageKey=namespace==='ui-preview'?playtestKey:officialKey;
test('Prairie regular retry, boss restore and first-clear reward survive reload on desktop and landscape',{timeout:120000},async t=>{
  const server=local?null:createSoloAppServer();
  if(server){
    server.prependListener('request',(req)=>{req.url=req.url.replace(/^\/(?:dawn-playtest|ui-preview)(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const target=local??'http://127.0.0.1:'+server.address().port+'/'+namespace+'/';
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  for(const [width,height,touch] of [[1280,800,false],[844,390,true]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
      await context.addInitScript(({namespace,otherStorageKey})=>{
        const key=(namespace==='dawn-playtest'?'runehall-dawn-playtest:':'')+'runehall-tutorial-v2';
        if(!localStorage.getItem(otherStorageKey))localStorage.setItem(otherStorageKey,'other-route-sentinel');
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:2,seen:true,started:false,current:0,completed:[],skipped:[],finished:false}));
      },{namespace,otherStorageKey});
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(10000);
      page.on('pageerror',error=>errors.push(error.message));
      const button=(name,root=page)=>root.getByRole('button',{name,exact:true});
      const activate=locator=>touch?locator.tap():locator.click();
      const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);
      const map=page.getByRole('region',{name:'모험 · 여명의 길목'});
      const reach=async()=>{
        await activate(button('플레이'));
        await activate(button('모험'));
      if(await page.getByRole('button',{name:'여명의 길목',exact:true}).isVisible())await page.getByRole('button',{name:'여명의 길목',exact:true}).click();
        await map.waitFor();
      };
      const reloadMap=async()=>{await page.reload();await reach();};
      const choose=async(name)=>{
        await activate(button(name,map));
        const picker=page.getByRole('dialog',{name:'초원길 덱 선택'});
        const basic=picker.locator('[data-picker-action="basic"]');
        await activate(basic);
        await activate(button('해적',picker));
        await activate(button('시작',picker));
        await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor().catch(async error=>{
          throw Error((await page.locator('body').innerText()).slice(-2000)+'\n'+errors.join('\n'),{cause:error});
        });
      };
      await page.goto(target);
      await reach();
      const art=map.locator('.prairie-opponent-art [data-card-art-id]');
      const previewId=await art.getAttribute('data-card-art-id');
      assert.ok(previewId);
      await choose('덱 선택');
      assert.equal(await page.locator('.mulligan-opponent .prairie-battle-portrait [data-card-art-id]').getAttribute('data-card-art-id'),previewId);
      const first=await read();
      assert.equal(first.pending.ticket.kind,'regular');
      assert.equal(first.pending.checkpoint.input.deck.cards.length,30);
      assert.equal(first.pending.checkpoint.input.deck.heroClass,'pirate');
      await reloadMap();
      await activate(button('초원길 이어하기',map));
      await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
      assert.deepEqual((await read()).pending.ticket,first.pending.ticket);
      await activate(page.getByRole('button',{name:/^확정/}));
      await page.locator('.battle.phase-playing').waitFor();
      assert.equal(await page.locator('.enemy-hero-zone .prairie-battle-portrait [data-card-art-id]').getAttribute('data-card-art-id'),previewId);
      const scenery=page.locator('[data-prairie-board="1"] .prairie-battle-scenery');
      const expected=readFileSync(new URL('../src/assets/prairie-boards/stage-01.webp',import.meta.url)).toString('base64');
      assert.ok(await scenery.evaluate((el,base64)=>{
        const style=getComputedStyle(el);
        return style.maskImage==='none' && style.opacity==='1' &&
          getComputedStyle(el,'::before').borderImageSource.includes(base64);
      },expected),'the full stage board is visible');
      const arena=page.locator('.battle-arena');
      const decks=await arena.locator('.arena-right .deck-number').evaluateAll(nodes=>nodes.map(el=>{
        const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        return x>innerWidth/2 && el.contains(document.elementFromPoint(x,y));
      }));
      assert.deepEqual(decks,[true,true]);
      if(touch){
        const hand=await arena.locator('.hidden-hand').boundingBox();
        const mana=await arena.locator('.enemy-mana').boundingBox();
        assert.ok(hand.x+hand.width<width/2 && mana.x+mana.width<width/2);
      }
      await activate(button('전투 설정'));
      page.once('dialog',dialog=>void dialog.accept());
      await button('항복하기').click();
      await activate(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
      assert.equal((await read()).progress.xp,0);
      await choose('덱 선택');
      assert.equal((await read()).pending.ticket.attempt,first.pending.ticket.attempt+1);
      // Seed only this isolated copy at the real boss gate.
      await page.evaluate(key=>{
        const save=JSON.parse(localStorage.getItem(key));
        delete save.pending;
        save.progress.xp=3000;
        localStorage.setItem(key,JSON.stringify(save));
      },storageKey);
      await reloadMap();
      await choose('소보스 · 덱 선택');
      const boss=await read();
      assert.equal(boss.pending.ticket.kind,'boss');
      assert.equal(new Set(boss.pending.ticket.exclusiveIds).size,4);
      assert.equal(boss.pending.checkpoint.input.practiceOpponentDeck.cards.length,30);
      await reloadMap();
      await activate(button('초원길 이어하기',map));
      assert.deepEqual((await read()).pending.ticket,boss.pending.ticket);
      await activate(page.getByRole('button',{name:/^확정/}));
      await page.locator('.battle.phase-playing.my-turn').waitFor();
      // Keep the real ticket and deck definition, and seed endgame fatigue in
      // the duplicated playing checkpoint after both mulligans have settled.
      await page.evaluate(key=>{
        const save=JSON.parse(localStorage.getItem(key)),state=save.pending.checkpoint.state;
        state.players[1].health=1;state.players[1].deck=[];
        localStorage.setItem(key,JSON.stringify(save));
      },storageKey);
      await reloadMap();
      await activate(button('초원길 이어하기',map));
      await page.locator('.battle.phase-playing.my-turn').waitFor();
      await activate(button('턴 종료'));
      await activate(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
      const cleared=await read();
      assert.deepEqual([cleared.progress.stage,cleared.progress.cleared,cleared.progress.xp],[2,1,0]);
      assert.equal(cleared.pending,undefined);
      await reloadMap();
      assert.deepEqual(await read(),cleared);
      await map.getByRole('heading',{name:/^2 ·/}).waitFor();
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),otherStorageKey),'other-route-sentinel');
      assert.equal(errors.length,0,errors.join('\n'));
    }finally{await context.close();}
  }
});
