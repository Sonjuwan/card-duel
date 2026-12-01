import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from "node:crypto";
import {chromium} from 'playwright';
import legacyCheckpoint from "./fixtures/tutorial-v2-in-progress.json" with {type:"json"};
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {runner} from '../../../test/tutorial-paths.mjs';

const key='runehall-dawn-playtest:runehall-tutorial-v3';
const oldKey='runehall-dawn-playtest:runehall-tutorial-v2';
const {catalog,cards}=new CardStore().read();
const hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
const fresh={version:3,seen:true,started:true,current:0,completed:[],finished:false,skipped:false};

async function fixture(t,width,height,mobile,prepare){
  const server=createSoloAppServer();
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/dawn-playtest(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  if(prepare)await context.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value));},prepare);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  const url='http://127.0.0.1:'+server.address().port+'/dawn-playtest/';
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const pointer=mobile?await context.newCDPSession(page):undefined;
  const touch=(type,point)=>pointer.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  const center=async locator=>{
    const box=await locator.boundingBox();
    return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
  };
  let lastDragEnded=0;
  const activate=async locator=>{
    if(!mobile)return locator.click();
    // Keep emulated taps out of Chromium's post-drag touch sequence.
    const delay=350-(Date.now()-lastDragEnded);
    if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
    await locator.tap();
  };
  const read=(from=key)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),from);
  const turn=()=>page.locator('.end-turn:enabled').waitFor();
  const advance=async expected=>{
    await activate(button('턴 종료'));
    await page.waitForFunction(({key,expected})=>{
      const state=JSON.parse(localStorage.getItem(key))?.battle?.state;
      return state?.phase==='playing'&&state.activePlayer===0&&state.turn===expected;
    },{key,expected});
    await turn();
  };
  const openHand=async()=>{
    const folded=page.locator('.folded-hand[aria-expanded="false"]');
    if(await folded.isVisible())await activate(folded);
  };
  const drag=async(from,to)=>{
    await from.waitFor();
    if(!mobile){await from.dragTo(to);return;}
    const start=await center(from),end=await center(to);
    await touch('touchStart',start);
    await touch('touchMove',{x:start.x,y:start.y-24});
    await touch('touchMove',end);
    await page.locator('.duel-screen.is-dragging').waitFor();
    await touch('touchEnd');
    lastDragEnded=Date.now();

  };
  await page.goto(url);
  return {page,button,activate,read,turn,openHand,drag,advance};
}

test('D179 first-turn arrows and actual play at three landscape sizes',{timeout:110000,concurrency:true},async t=>{
  await Promise.all([[1280,800,false],[640,300,true],[844,390,true]].map(([width,height,mobile])=>
    t.test(`${width}×${height}`,async t=>{
      const {page,button,activate,read,turn,openHand,drag,advance}=await fixture(t,width,height,mobile);
      const guide=id=>page.locator(`[data-tutorial-guide="${id}"]`);
      const scout=page.locator('.battle-hand [data-preview-card="reef_scout"]');
      const unit=page.locator('.friendly-board [data-preview-card="reef_scout"]');
      await activate(button('모험 시작'));
      await turn();
      if(mobile){
        await guide('open-hand').waitFor();
        await openHand();
      }
      await guide('play-card').waitFor();
      assert.equal(await guide('open-hand').count(),0);
      await drag(scout,page.locator('.friendly-board'));
      await unit.waitFor();
      for(const id of ['attack-stat','health-stat','attack-demo','end-turn']){
        await guide(id).waitFor();
        assert.equal(await guide(id).locator('svg line').count(),1);
        assert.equal(await guide(id).evaluate(el=>getComputedStyle(el).pointerEvents),'none');
      }
      await advance(4);
      await guide('first-attack').waitFor();
      await drag(unit,page.locator('.enemy-hero-zone .hero-portrait'));
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.players[1].health===2,key);
      await page.locator('.battle:not(.is-playing-fx) .end-turn:enabled').waitFor();
      await advance(6);
      await unit.and(page.locator('.is-ready')).waitFor();
      await drag(unit,page.locator('.enemy-hero-zone .hero-portrait'));
      await activate(button('튜토리얼 결과로 이동'));
      await activate(button('다음 경기'));
      await turn();
      if(mobile){
        await guide('open-hand').waitFor();
        await openHand();
      }
      await guide('play-card').waitFor();
      assert.deepEqual((await read()).completed,[0]);
    })));
});

test('migrates a copied six-game save, preserves its old key, and keeps a new checkpoint after reload',{timeout:45000},async t=>{
  const old=legacyCheckpoint;
  const {page,button,read,turn}=await fixture(t,1280,800,false,{key:oldKey,value:old});
  await button('설정').click();
  await button('튜토리얼 이어하기').click();
  const map=page.getByRole('region',{name:'튜토리얼 모험 지도'});
  assert.equal(await map.locator('li').count(),5);
  assert.equal(await map.locator('li button:disabled').count(),4);
  await button(/모험가 마을 훈련장/).click();
  await turn();
  await button('턴 종료').click();
  await turn();
  const checkpoint=(await read()).battle.state.turn;
  await page.reload();
  await button('설정').click();
  await button('튜토리얼 이어하기').click();
  await button(/모험가 마을 훈련장.*이어하기/).click();
  await turn();
  assert.equal((await read()).battle.state.turn,checkpoint);
  assert.deepEqual(await read(oldKey),old);
});

test('game five normal loss retries; a real final swing saves 133 IDs and opens Prairie',{timeout:100000},async t=>{
  const lost=runner(catalog,4);
  lost.opponent().play('recruit').advance().advance().advance().advance().advance();
  const save=(state)=>{
    const {catalog:_,...copy}=state;
    return {...fresh,current:4,completed:[0,1,2,3],battle:{hash,index:4,state:copy,shown:[]}};
  };
  const {page,button,activate,read,turn,drag}=await fixture(t,844,390,true,{key,value:save(lost.state)});
  const open=async()=>{
    await activate(button('설정'));
    await activate(button(/튜토리얼 이어하기|튜토리얼 다시 보기/));
    await activate(button(/변경 수비대 시험장/));
  };
  await open();
  while((await read()).battle.state.phase!=='finished'){
    const last=(await read()).battle.state.turn;
    await turn();
    await activate(button('턴 종료'));
    await page.waitForFunction(({key,last})=>{
      const state=JSON.parse(localStorage.getItem(key)).battle.state;
      return state.phase==='finished'||state.turn>last&&state.activePlayer===0;
    },{key,last});
  }
  assert.equal((await read()).battle.state.reason,'health');
  await activate(button('튜토리얼 결과로 이동'));
  await activate(button('다시 도전'));
  await turn();
  assert.equal((await read()).battle.state.players[0].health,26);
  const win=runner(catalog,4);
  win.opponent().play('recruit').advance();
  for(const [weapon,target,buff] of [['iron_axe','river_lizard'],[null,'wolf'],[null,null,true],['great_waraxe','snow_brute'],[null,'snow_brute'],[null,null,true]]){
    if(weapon)win.play(weapon);
    if(target)win.heroAttack(win.enemy(target));
    if(buff)win.play('battle_cry',win.own('recruit'));
    win.attack('recruit',{kind:'hero',player:1}).advance();
  }
  await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:save(win.state)});
  await page.reload();
  await open();
  await turn();
  assert.equal((await read()).battle.state.players[1].health,5);
  const recruit=page.locator('.friendly-board [data-preview-card="recruit"].is-ready');
  await drag(recruit,page.locator('.enemy-hero-zone .hero-portrait'));
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.phase==='finished',key);
  assert.equal((await read()).battle.state.winner,0);
  await activate(button('튜토리얼 결과로 이동'));
  await page.getByText('튜토리얼 완료 · 기본 카드 133종 보유').waitFor();
  const completed=await read();
  assert.equal(completed.finished,true);
  assert.deepEqual(completed.completed,[0,1,2,3,4]);
  assert.equal(new Set(completed.starterIds).size,133);
  await activate(button('초원길로 가기'));
  await page.getByRole('region',{name:'모험 · 여명의 길목'}).waitFor();
  await button('덱 선택').waitFor();
  await page.reload();
  assert.deepEqual((await read()).starterIds,completed.starterIds);
  await activate(button('설정'));
  await activate(button('튜토리얼 다시 보기'));
  assert.equal(await page.getByRole('region',{name:'튜토리얼 모험 지도'}).locator('li button:enabled').count(),5);
});
