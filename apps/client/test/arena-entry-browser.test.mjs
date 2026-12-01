import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {dawnRank,dawnRankLevels} from '../../../packages/campaign/design.ts';
import {newDawnProgress} from '../../../packages/campaign/progress.ts';

const before=process.env.ARENA_BASELINE;
const publicUrl=process.env.ARENA_PUBLIC_URL;
const evidence=process.env.ARENA_EVIDENCE;

test('arena entry, deck selection, resume, and settlement on desktop and landscape touch',{timeout:180000},async t=>{
  const server=publicUrl?null:createSoloAppServer(before);
  if(server){
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/dawn-playtest(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const url=publicUrl??`http://127.0.0.1:${server.address().port}/dawn-playtest/`;
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  if(evidence)mkdirSync(evidence,{recursive:true});

  for(const [width,height,touch,match] of [[640,300,true,'practice'],[844,390,true,'win'],[1280,800,false,'loss']]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    try{
      await context.addInitScript(()=>localStorage.setItem('runehall-dawn-playtest:runehall-tutorial-v3',
        JSON.stringify({version:3,seen:true,started:false,current:0,completed:[],skipped:true,finished:false})));
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'});
      const act=loc=>touch?loc.tap():loc.click();
      const capture=async name=>{if(evidence)await page.screenshot({path:`${evidence}/${name}-${width}x${height}.png`});};
      const reach=async()=>{await act(button('플레이'));await act(button('투기장'));};
      const firstRank=dawnRankLevels[0].points_required+dawnRankLevels[1].points_required;
      const points=match==='practice'?0:match==='win'?firstRank-1:firstRank;
      const db=(operation,seed)=>page.evaluate(async ({operation,seed})=>{
        const database=await new Promise((resolve,reject)=>{
          const open=indexedDB.open('runehall-dawn-playtest:runehall-dawn-crossroads-v1',1);
          open.onupgradeneeded=()=>open.result.createObjectStore('journeys',{keyPath:'slot'});
          open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
        });
        try{
          return await new Promise((resolve,reject)=>{
            const tx=database.transaction('journeys',operation==='read'?'readonly':'readwrite');
            const store=tx.objectStore('journeys'),read=store.get(1);
            let record;
            read.onsuccess=()=>{
              record=read.result;
              if(operation==='seed')store.put(seed);
              if(operation==='lethal'){
                const state=record.checkpoint.state;
                state.players[0].board=[{cardId:'wolf',instanceId:'fixture-wolf',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
                state.players[1].board=[];
                state.players[1].health=1;
                store.put(record);
              }
            };
            tx.oncomplete=()=>resolve(record);tx.onabort=()=>reject(tx.error);
          });
        }finally{database.close();}
      },{operation,seed});
      await page.goto(url,{waitUntil:'domcontentloaded'});
      if(before||points)await db('seed',{...newDawnProgress(1,128),rankPoints:points,...(points?{stage:2,conquered:[1]}:{}),speed:'fast'});
      await reach();
      const honor=button(dawnRank(points).name);
      await honor.waitFor();
      await capture('entry');
      await act(honor);
      const honors=page.getByRole('dialog',{name:before?'투기장 명예 등급':'명예 등급'});
      await honors.waitFor();
      await capture('honors');
      if(before)continue;
      assert.equal(await honors.locator('figure').count(),5);
      const bounds=await honors.evaluate(dialog=>[...dialog.querySelectorAll('figure,button')].map(node=>{
        const {top,left,bottom,right}=node.getBoundingClientRect();return {top,left,bottom,right};
      }));
      assert.ok(bounds.every(box=>box.top>=0&&box.left>=0&&box.bottom<=height&&box.right<=width));
      assert.equal(new Set(bounds.slice(1).map(box=>box.top)).size,1);
      await act(button('닫기',honors));
      await page.waitForFunction(()=>document.activeElement?.matches('.wayrune-honor'));

      await act(button('덱 선택'));
      const picker=page.getByRole('dialog',{name:'덱 선택'});
      assert.equal(await picker.locator('.preview-deck-grid>*').count(),9);
      assert.ok(await button('시작',picker).isDisabled());
      if(width===640){
        await act(button('새 덱 만들기',picker));
        await act(button('해적',picker));
        const editor=picker.locator('.deck-builder');
        await editor.getByPlaceholder('저장할 덱 이름').fill('투기장 테스트');
        await act(editor.locator('.collection-book .battle-card').first());
        await act(editor.locator('.collection-read-card').first());
        const card=page.getByRole('dialog',{name:'카드 확대 상세'});
        await act(button('닫기',card));
        assert.equal(await editor.locator('.deck-live-count').textContent(),'1/30');
        assert.equal(await editor.getByPlaceholder('저장할 덱 이름').inputValue(),'투기장 테스트');
        await act(button('← 덱 목록',picker));
      }
      await act(button('뒤로',picker));
      await honor.waitFor();
      if(!points)assert.equal(await db('read'),undefined,'opening and backing out must not start a journey');
      await act(button(match==='practice'?'연습전 덱 선택':'덱 선택'));
      await act(button('기본 덱',picker));
      await act(button('해적',picker));
      await capture('picker');
      await act(button('시작',picker));
      const hand=page.getByRole('heading',{name:'첫 손패를 선택하세요'});
      await hand.waitFor();
      const started=await db('read'),checkpoint=started.checkpoint;
      assert.deepEqual(checkpoint.state.players.map(player=>player.health),[30,30]);
      assert.equal(checkpoint.input.deck.cards.length,30);
      assert.equal(checkpoint.input.practiceOpponentDeck.cards.length,30);
      assert.equal(started.battle.mode,match==='practice'?'arenaPractice':'arena');
      assert.ok(!checkpoint.input.deck.cards.some(id=>id.startsWith('dawn_')));
      await page.reload();await reach();await act(button(/^투기장.* 이어하기$/));
      await hand.waitFor();
      assert.equal((await db('read')).battle.id,started.battle.id);
      await act(button(/^확정/));
      await page.locator('.battle.phase-playing').waitFor();
      if(match==='win'){
        await page.locator('.battle.my-turn').waitFor();
        await act(button('전투 설정'));await act(button('저장 후 나가기'));
        await button('투기장 이어하기').waitFor();
        await db('lethal');
        await act(button('투기장 이어하기'));
        const minion=page.locator('[data-preview-minion="fixture-wolf"]');
        await minion.press('Enter');
        await page.locator('.enemy-hero-zone .hero-portrait').click();
      }else{
        await act(button('전투 설정'));
        page.once('dialog',dialog=>void dialog.accept());
        await button('항복하기').click();
      }
      const result=page.getByRole('dialog',{name:'대전 결과'});
      const after=points+(match==='win'?2:match==='loss'?-1:0);
      await result.getByText(match==='practice'?/연습전 · 명예/:new RegExp(`명예 점수 ${points} → ${after}.*${match==='win'?'승급':'강등'}`)).waitFor();
      await capture('result');
      const settled=await db('read');
      assert.equal(settled.rankPoints,after);
      assert.equal(settled.arenaAttempts,match==='practice'?0:1);
      assert.equal(settled.activityXp,match==='win'?50:0);
      assert.equal(settled.battle,undefined);
      await act(button('투기장으로 돌아가기',result));
      if(await button('확인',page.getByRole('dialog',{name:'모험 카드 획득'})).isVisible())await act(button('확인'));
      await button(dawnRank(after).name).waitFor();
      await page.reload();await reach();
      await button(dawnRank(after).name).waitFor();
      assert.deepEqual(await db('read'),settled);
    }finally{await context.close();}
  }
});
