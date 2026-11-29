import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {TUTORIAL_KEY} from '../src/tutorial-progress.ts';
import {lessons} from '../src/tutorial-lessons.ts';

async function fixture(t,width,height,touch){
  const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
  server.prependListener('request',req=>{if(req.url?.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  const url='http://127.0.0.1:'+server.address().port+'/ui-preview/';
  const button=name=>page.getByRole('button',{name,exact:true});
  const guide=page.getByRole('region',{name:'튜토리얼 안내'});
  const open=async (name,capture)=>{
    await button('설정').click();
    await page.getByText('튜토리얼',{exact:true}).click();
    if(capture)await shot(capture);
    await button(name).click();
  };
  mkdirSync('ui-evidence',{recursive:true});
  const shot=name=>page.screenshot({path:`ui-evidence/tutorial-${width}-${name}.png`});
  return {context,page,url,button,guide,open,shot};
}

test('first launch, deck practice, card reading and resume on desktop',{timeout:65000},async t=>{
  const {page,url,button,guide,open,shot}=await fixture(t,1280,800,false);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);
  await page.getByRole('heading',{name:'룬홀에 오신 것을 환영합니다.'}).waitFor();
  await shot('welcome');
  await button('튜토리얼 시작').click();
  await guide.getByRole('heading',{name:'등급 문장'}).waitFor();
  await shot('home');
  for(let step=0;step<9;step++)await button('다음').click();
  await button('대전').click();
  await button('기본 덱').click();
  await button('마법사').click();
  await button('편집').click();
  const river=page.locator('.deck-list-scroll > [data-deck-card=river_lizard]');
  await river.locator('.deck-remove').click();
  assert.match(await page.locator('.deck-live-count').innerText(),/29\/30/);
  await river.locator('.deck-inspect-row').click();
  const face=page.locator('.collection-book [data-preview-card=river_lizard]');
  await face.click();
  await face.click();
  const info=page.getByRole('dialog',{name:'카드 확대 상세'});
  await info.waitFor();
  // The guide tracks the same open card detail used by the editor.
  await guide.getByText(/상세 정보를 닫고/).waitFor();
  await info.getByRole('button',{name:'닫기'}).click();
  await shot('deck');
  await button('덱 저장').click();
  await guide.getByRole('heading',{name:'마나 비용'}).waitFor();
  await shot('card');
  assert.equal(await page.evaluate(()=>localStorage.getItem('card-duel-ui-preview-slot-1:card-duel-saved-decks')),null);
  await button('현재 실습 건너뛰기').click();
  await guide.getByRole('heading',{name:'공격력'}).waitFor();
  await page.reload();
  await open('이어서 진행','settings');
  await guide.getByRole('heading',{name:'공격력'}).waitFor();
  await button('현재 장 건너뛰기').click();
  await guide.getByRole('heading',{name:'멀리건'}).waitFor();
  await page.locator('.mulligan-cards [data-preview-card=ogre]').click();
  await page.locator('.mulligan-confirm').click();
  await guide.getByText(/후공은 시작 카드 4장/).waitFor();
  await button('다음').click();
  await guide.getByRole('heading',{name:'손패와 상세 정보'}).waitFor();
  await page.locator('.battle-hand [data-preview-card=river_lizard]').hover();
  await guide.getByText(/마우스를 옮기거나/).waitFor();
  await page.mouse.move(5,400);
  await guide.getByRole('heading',{name:'드래그 취소와 소환'}).waitFor();
  assert.deepEqual(errors,[]);
});

test('mobile can skip welcome, restart a lesson and use real touch info and battle inputs',{timeout:65000},async t=>{
  const {page,url,button,guide,open,shot,context}=await fixture(t,844,390,true);
  await page.goto(url);
  await button('건너뛰기').tap();
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:18000});
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).seen,TUTORIAL_KEY),true);
  await open('실제 전투 조작');
  const ogre=page.locator('.mulligan-cards [data-preview-card=ogre]');
  await ogre.tap();
  await button('현재 실습 다시 시작').tap();
  assert.equal(await ogre.getAttribute('aria-pressed'),'false');
  await ogre.tap();await page.locator('.mulligan-confirm').tap();
  await guide.getByText(/후공은 시작 카드 4장/).waitFor();
  await button('다음').tap();
  await page.locator('.folded-hand').tap();
  await page.locator('.battle-hand [data-preview-card=river_lizard]').tap();
  await page.locator('[data-hover-preview]').waitFor();
  await shot('touch');
  await page.touchscreen.tap(420,180);
  await guide.getByRole('heading',{name:'드래그 취소와 소환'}).waitFor();
  const pointer=await page.context().newCDPSession(page);
  await page.locator('.folded-hand').tap();
  const river=page.locator('.battle-hand [data-preview-card=river_lizard]');
  const card=await river.boundingBox(),field=await page.locator('.friendly-board').boundingBox();
  const start={x:Math.round(card.x+card.width*.5),y:Math.round(card.y+card.height*.5)};
  const end={x:Math.round(field.x+field.width*.5),y:Math.round(field.y+field.height*.5)};
  const touch=async(type,point)=>pointer.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  const drag=async cancel=>{
    await touch('touchStart',start);
    await touch('touchMove',{x:start.x,y:start.y-32});
    await touch('touchMove',end);
    await page.locator('.duel-screen.is-dragging').waitFor();
    if(cancel)await touch('touchMove',start);
    await touch('touchEnd');
  };
  await drag(true);
  await guide.getByText(/마나와 카드가 그대로/).waitFor();
  await drag(false);
  await guide.getByRole('heading',{name:'턴 종료 및 공격'}).waitFor();
  await page.locator('.friendly-minions [data-preview-card=river_lizard]').waitFor();
  await shot('summon');
  await button('현재 장 건너뛰기').tap();
  await guide.getByRole('heading',{name:'유리한 하수인 교환'}).waitFor();
  await shot('tactics');
  await button('현재 장 건너뛰기').tap();
  await guide.getByRole('heading',{name:'실전 연습 대전'}).waitFor();
  await page.locator('.mulligan-confirm').tap();
  await page.locator('.phase-playing').waitFor();
  await shot('practice');
  await button('현재 실습 건너뛰기').tap();
  await page.getByRole('heading',{name:'튜토리얼 완료'}).waitFor();
  assert.match(await page.locator('.tutorial-finish li').last().innerText(),/건너뜀/);
});

test('an existing slot preference prevents a new welcome after an update',{timeout:12000},async t=>{
  const {page,url,button,open}=await fixture(t,1024,640,true);
  await page.addInitScript(()=>localStorage.setItem('card-duel-ui-preview-active-solo-slot-v1','2'));
  await page.goto(url);
  await button('슬롯 선택').waitFor();
  assert.equal(await button('건너뛰기').count(),0);
  await open('기초 전술 실습');
  await page.getByRole('region',{name:'튜토리얼 안내'}).getByRole('heading',{name:'유리한 하수인 교환'}).waitFor();
  await button('튜토리얼 종료').click();
  await button('종료하고 메인으로').click();
  assert.match(await page.locator('.rh-slot').innerText(),/2/);
});

test('mobile reviews six real events, the battle settings and the folded hand before a tactical trade',{timeout:45000},async t=>{
  const {page,url,button,guide,open,shot}=await fixture(t,780,360,true);
  const progress={version:1,seen:true,started:true,current:lessons.findIndex(lesson=>lesson.id==='3-10'),completed:[],skipped:[],finished:false};
  await page.addInitScript(({key,progress})=>localStorage.setItem(key,JSON.stringify(progress)),{key:TUTORIAL_KEY,progress});
  await page.goto(url);
  await open('이어서 진행');
  await guide.getByRole('heading',{name:'기록 및 전투 편의 기능'}).waitFor();
  const entries=page.locator('.impact-icon');
  assert.equal(await entries.count(),6);
  await entries.first().tap();
  await guide.getByText(/이전 행동을 확인/).waitFor();
  await page.locator('.impact-rail').evaluate(log=>{log.scrollTop=log.scrollHeight;});
  await guide.getByText('인게임 설정을 여세요.',{exact:true}).waitFor();
  await button('전투 설정').tap();
  await page.locator('.battle-settings-display button').tap();
  await guide.getByText('설정을 닫으세요.',{exact:true}).waitFor();
  const settings=page.locator('.battle-settings-dialog');
  await settings.getByRole('button',{name:'게임 계속하기'}).tap();
  await guide.getByText('손패를 펼치세요.',{exact:true}).waitFor();
  for(const instruction of ['손패를 접으세요.','손패를 다시 펼치세요.','오른쪽의 확대 마나 수정을 확인하세요.']){
    await page.locator('.folded-hand').tap();
    await guide.getByText(instruction,{exact:true}).waitFor();
  }
  await shot('history-mana');
  await button('다음').tap();
  await guide.getByRole('heading',{name:'유리한 하수인 교환'}).waitFor();
  const source=await page.locator('.friendly-minions [data-preview-card=river_lizard]').boundingBox();
  const target=await page.locator('.enemy-board [data-preview-card=reef_scout]').boundingBox();
  const pointer=await page.context().newCDPSession(page);
  const position=rect=>({x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)});
  const start=position(source),end=position(target);
  await pointer.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
  await pointer.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x,y:start.y-25}]});
  await pointer.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]});
  await page.locator('.duel-screen.is-dragging').waitFor();
  await pointer.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await guide.getByText(/하수인을 살리면서 상대의 하수인을 없애는 교환/).waitFor();
  assert.equal(await page.locator('.enemy-board .battle-minion').count(),0);
  assert.equal(await page.locator('.friendly-minions .stat-health').innerText(),'1');
  await shot('trade');
});

test('idle hints appear at ten and twenty seconds and a restart clears them',{timeout:24000},async t=>{
  const {page,url,button,guide,open}=await fixture(t,1280,800,false);
  await page.addInitScript(key=>localStorage.setItem(key,JSON.stringify({
    version:1,seen:true,started:false,current:0,completed:[],skipped:[],finished:false,
  })),TUTORIAL_KEY);
  await page.goto(url);
  await page.clock.install();
  await open('기초 전술 실습');
  await page.clock.fastForward(10050);
  await guide.getByText('강조된 위치와 안내 문구를 확인하세요.',{exact:true}).waitFor();
  await page.clock.fastForward(10050);
  await guide.getByText(/출발점에서 대상까지 드래그/).waitFor();
  assert.equal(await page.locator('.tutorial-arrow line').count(),1);
  await button('현재 실습 다시 시작').click();
  assert.equal(await page.locator('.tutorial-arrow').count(),0);
});
