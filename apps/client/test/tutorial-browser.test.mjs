import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

async function fixture(t,mobile){
  const server=createSoloAppServer();
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
  const url='http://127.0.0.1:'+server.address().port+'/ui-preview/';
  const button=name=>page.getByRole('button',{name,exact:true});
  return {page,url,button};
}

for(const mobile of [false,true])test('starts a real match, saves a turn and resumes on '+(mobile?'mobile':'desktop'),{timeout:60000},async t=>{
  const {page,url,button}=await fixture(t,mobile);
  await page.goto(url);
  await button('모험 시작').click();
  await page.locator('.battle.phase-playing').waitFor();
  assert.equal(await page.getByText('첫 손패를 선택하세요').count(),0);
  await button('턴 종료').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2'))?.battle?.state.turn>=3);
  await page.reload();
  await button('설정').click();
  await button('튜토리얼 이어하기').click();
  const map=page.getByRole('region',{name:'튜토리얼 모험 지도'});
  await map.waitFor();
  assert.equal(await map.locator('li').count(),6);
  assert.equal(await map.locator('li button:disabled').count(),5);
  await map.getByRole('button',{name:/모험가 마을 훈련장.*이어하기/}).click();
  await page.locator('.battle.phase-playing').waitFor();
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2')).battle.state.turn>=3));
  page.once('dialog',dialog=>void dialog.accept());
  await button('튜토리얼 건너뛰기').click();
  await page.getByRole('navigation',{name:'게임 메뉴'}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2')).skipped),true);
});

test('legacy completion suppresses a new first-run prompt and leaves replay available',{timeout:45000},async t=>{
  const {page,url,button}=await fixture(t,false);
  await page.addInitScript(()=>{
    localStorage.setItem('runehall-tutorial-v1',JSON.stringify({version:1,seen:true,started:true,finished:true,completed:[0],skipped:[],current:0}));
  });
  await page.goto(url);
  await button('설정').click();
  await button('튜토리얼 다시 보기').click();
  await page.getByRole('region',{name:'튜토리얼 모험 지도'}).waitFor();
  assert.equal(await page.getByText('룬홀에 오신 것을 환영합니다.').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v1')).finished),true);
});

test('all six tutorial battles can be won through the real desktop controls',{timeout:520000},async t=>{
  const {CardStore}=await import('../../server/card-store.ts');
  const {applyAction,rankBotActions,getPlayerView,RuleError}=await import('../../../packages/engine/src/index.ts');
  const {catalog}=new CardStore().read();
  const {page,url,button}=await fixture(t,false);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2'))?.battle?.state);
  const press=async selector=>{
    const element=page.locator(selector);
    await element.waitFor();
    await element.press('Enter');
  };
  const target=async selected=>{
    if(!selected)return;
    const selector=selected.kind==='hero'
      ?(selected.player===0?'.self-hero-zone':'.enemy-hero-zone')+' .hero-portrait.is-targeted'
      :'[data-preview-minion="'+selected.instanceId+'"].is-targeted';
    await press(selector);
  };
  await page.goto(url);
  await button('모험 시작').click();
  for(let i=0;i<6;i++){
    const start=performance.now();
    for(let attempt=0;attempt<150;attempt++){
      await page.waitForFunction(()=>{
        const battle=JSON.parse(localStorage.getItem('runehall-tutorial-v2'))?.battle?.state;
        return battle&&(battle.phase!=='playing'||(battle.pendingChoice?.owner??battle.activePlayer)===0);
      },null,{timeout:30000});
      const state={...await read(),catalog};
      if(state.phase==='finished')break;
      if(state.phase==='mulligan'){
        await page.locator('.mulligan-cards [data-preview-card="ogre"]').click();
        await page.getByRole('button',{name:/^확정/}).click();
      }else{
        const action=[...rankBotActions(getPlayerView(state,0),catalog,0,4),{type:'endTurn'}].find(candidate=>{
          try{applyAction(state,0,candidate);return true;}
          catch(e){if(!(e instanceof RuleError))throw e;return false;}
        });
        assert.ok(action);
        if(action.type==='endTurn')await button('턴 종료').click();
        else if(action.type==='playCard'){
          await press('.battle-hand [data-action-source="card:'+action.instanceId+'"][aria-disabled="false"]');
          await target(action.target);
          await target(action.secondTarget);
        }else if(action.type==='heroPower'){
          await press('[data-action-source="power"][aria-disabled="false"]');
          await target(action.target);
        }else if(action.type==='attack'){
          await press('[data-action-source="minion:'+action.attackerId+'"][aria-disabled="false"]');
          await target(action.target);
        }else assert.fail('Unexpected tutorial action '+action.type);
      }
      await page.waitForFunction(revision=>JSON.parse(localStorage.getItem('runehall-tutorial-v2')).battle.state.revision>revision,state.revision,{timeout:18000});
    }
    assert.equal((await read()).winner,0,'battle '+(i+1));
    const result=page.getByRole('dialog',{name:'대전 결과'});
    await result.getByText('대전 승리',{exact:true}).waitFor();
    await result.getByRole('button',{name:'튜토리얼 결과로 이동'}).click();
    await page.waitForFunction(()=>document.activeElement?.matches('.adventure-training-map h1'));
    t.diagnostic('Battle '+(i+1)+': '+Math.round((performance.now()-start)/1000)+' seconds via browser controls');
    if(i<5)await button('다음 경기').click();
  }
  await button('튜토리얼 마치기').click();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2')).completed),[0,1,2,3,4,5]);
  assert.deepEqual(errors,[]);
});

test('mobile hand drag plays a minion while the welcome dialogue is visible',{timeout:45000},async t=>{
  const {page,url,button}=await fixture(t,true);
  await page.goto(url);
  await button('모험 시작').tap();
  await page.locator('.folded-hand').tap();
  const card=page.locator('.battle-hand [data-preview-card="reef_scout"]');
  await card.waitFor();
  const middle=rect=>({x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)});
  const start=middle(await card.boundingBox()),end=middle(await page.locator('.friendly-board').boundingBox());
  const pointer=await page.context().newCDPSession(page);
  const touch=(type,point)=>pointer.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  await touch('touchStart',start);
  await touch('touchMove',{x:start.x,y:start.y-32});
  await touch('touchMove',end);
  await page.locator('.duel-screen.is-dragging').waitFor();
  await touch('touchEnd');
  await page.locator('.friendly-minions [data-preview-card="reef_scout"]').waitFor();
  await page.locator('.adventure-training-hint').waitFor();
  for(const selector of ['.own-mana','.turn-control','.impact-rail']){
    const area=page.locator(selector).first();
    if(!await area.isVisible())continue;
    const [a,b]=await Promise.all([area.boundingBox(),page.locator('.adventure-training-hint').boundingBox()]);
    assert.ok(!b||a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y,'hint overlaps '+selector);
  }
});

for(const [width,height,mobile] of [[640,300,true],[844,390,true],[1280,800,false]]){
  test(`tutorial notice leaves opponent controls and end turn clear at ${width}×${height}`,{timeout:45000},async t=>{
    const {page,url,button}=await fixture(t,mobile);
    await page.setViewportSize({width,height});
    const activate=locator=>mobile?locator.tap():locator.click();
    await page.goto(url);
    await activate(button('모험 시작'));
    const hint=page.locator('.adventure-training-hint');
    await hint.waitFor();
    const rect=await hint.boundingBox();
    assert.ok(rect);
    for(const selector of ['.enemy-hero-zone .hero-portrait','.enemy-hero-zone .hero-power','.turn-control']){
      const area=await page.locator(selector).first().boundingBox();
      assert.ok(area,selector);
      assert.ok(rect.x+rect.width<=area.x||area.x+area.width<=rect.x||
        rect.y+rect.height<=area.y||area.y+area.height<=rect.y,selector+' overlaps tutorial notice');
    }
    await activate(button('턴 종료'));
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2'))?.battle?.state.turn>=2);
  });
}

test('the final opponent permits retry and requires a win',{timeout:60000},async t=>{
  const {page,url,button}=await fixture(t,false);
  await page.addInitScript(()=>{
    if(!localStorage.getItem('runehall-tutorial-v2'))localStorage.setItem('runehall-tutorial-v2',JSON.stringify({
      version:2,seen:true,started:true,current:5,completed:[0,1,2,3,4],finished:false,skipped:false,
    }));
  });
  await page.goto(url);
  await button('설정').click();
  await button('튜토리얼 이어하기').click();
  await page.getByRole('button',{name:/변경 수비대 시험장/}).click();
  const concede=async()=>{
    await page.getByRole('button',{name:/^확정/}).click();
    await button('전투 설정').click();
    page.once('dialog',dialog=>void dialog.accept());
    await button('항복하기').click();
    const result=page.getByRole('dialog',{name:'대전 결과'});
    await result.getByText('대전 패배',{exact:true}).waitFor();
    await result.getByRole('button',{name:'튜토리얼 결과로 이동'}).click();
    await page.waitForFunction(()=>document.activeElement?.matches('.adventure-training-map h1'));
  };
  await concede();
  await button('다시 도전').click();
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  await concede();
  assert.equal(await button('튜토리얼 마치기').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('runehall-tutorial-v2')).finished),false);
});

test('tutorial replay map keeps exit and skip in the landscape viewport',{timeout:40000},async t=>{
  const {page,url,button}=await fixture(t,true);
  await page.addInitScript(()=>localStorage.setItem('runehall-tutorial-v2',JSON.stringify({
    version:2,seen:true,started:true,current:5,completed:[0,1,2,3,4,5],finished:true,skipped:false,
  })));
  for(const [width,height] of [[640,300],[844,390],[1280,800]]){
    await page.setViewportSize({width,height});
    await page.goto(url);
    await button('설정').tap();
    await button('튜토리얼 다시 보기').tap();
    for(const name of ['메인 화면','튜토리얼 건너뛰기']){
      const hit=await button(name).evaluate(el=>{
        const box=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
      });
      assert.ok(hit,`${name} is reachable at ${width}×${height}`);
    }
    await button('메인 화면').tap();
    await button('대전').waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='설정');
  }
});

test('replay map keeps unlocked gates and the offline notice independently usable',{timeout:45000},async t=>{
  const {page,url,button}=await fixture(t,true);
  await page.setViewportSize({width:640,height:300});
  await page.addInitScript(()=>{
    navigator.serviceWorker.register=()=>Promise.reject(new Error('fixture: registration unavailable'));
    localStorage.setItem('runehall-tutorial-v2',JSON.stringify({
      version:2,seen:true,started:true,current:5,completed:[0,1,2,3,4,5],finished:true,skipped:false,
    }));
  });
  await page.goto(url);
  await button('설정').tap();
  await button('튜토리얼 다시 보기').tap();
  const notice=page.locator('.adventure-training-map #solo-app-banner');
  const gate=page.getByRole('button',{name:/마을 밖 숲길/});
  await notice.getByText(/오프라인 앱 준비 실패/).waitFor();
  for(const target of [gate,button('상태 알림 닫기'),button('메인 화면')]){
    assert.ok(await target.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    }));
  }
  await gate.tap();
  await page.locator('.battle.phase-playing').waitFor();
  await page.reload();
  await button('설정').tap();
  await button('튜토리얼 다시 보기').tap();
  await button('상태 알림 닫기').tap();
  await notice.waitFor({state:'hidden'});
  await gate.tap();
  await page.locator('.battle.phase-playing').waitFor();
});
