import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

test('installed journey resumes real adventure and arena battles and returns focus to the journey',{timeout:90000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const url=`http://127.0.0.1:${server.address().port}/ui-preview/`;
  for(const [width,height,hasTouch,homeMode] of [[1280,800,false,'모험'],[1024,768,true,'모험'],[844,390,true,'투기장'],[640,300,true,'모험']]){
    const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,reducedMotion:'reduce'});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(9000);
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const button=(name)=>page.getByRole('button',{name,exact:typeof name==='string'});
      await page.goto(url);
      await button('건너뛰기').click({timeout:12000});
      const menu=page.getByRole('navigation',{name:'게임 메뉴'});
      await menu.getByRole('button',{name:'대전',exact:true}).waitFor();
      await menu.getByRole('button',{name:homeMode,exact:true}).click();
      await button('새 여행 시작').click();
      await page.getByRole('heading',{name:'초원의 갈림길'}).waitFor();
      assert.match(await page.locator('.dawn-objectives').innerText(),/보유 133\/382종/);
      assert.equal(await page.getByRole('region',{name:'여명의 길목'}).evaluate(el=>el.scrollWidth<=el.clientWidth+2),true);
      const journey=page.getByRole('region',{name:'여명의 길목'});
      const modes=journey.getByRole('group',{name:'플레이 모드'});
      const professions=(mode)=>journey.getByRole('combobox',{name:mode+' 덱 직업'});
      await modes.getByRole('button',{name:'모험',exact:true}).click();
      await professions('모험').selectOption('mage');
      await modes.getByRole('button',{name:'투기장',exact:true}).click();
      await professions('투기장').selectOption('hunter');
      await modes.getByRole('button',{name:homeMode,exact:true}).click();
      assert.equal(await professions(homeMode).inputValue(),homeMode==='모험'?'mage':'hunter');
      await journey.getByText(/^지역 카드 보상/).click();
      await journey.getByText(/다음 보상.*100 XP 남음/).waitFor();
      await journey.getByRole('button',{name:/격돌.*100 XP/}).click();
      const cardInfo=page.getByRole('dialog',{name:'모험 카드 상세'});
      await cardInfo.waitFor();
      await cardInfo.getByRole('button',{name:'닫기'}).click();
      await journey.getByText(/^지역 카드 보상/).click();
      await page.getByText('전투 속도',{exact:false}).locator('select').selectOption('fast');
      await button(homeMode==='모험'?'모험 전투 시작':'투기장 경기 시작').click();
      await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
      await page.reload();
      await menu.getByRole('button',{name:homeMode,exact:true}).click();
      await button(homeMode+' 이어하기').click();
      await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
      await button(/^확정/).click();
      const arena=page.locator('.battle.phase-playing .battle-arena');
      await arena.waitFor();
      const dimensions=await arena.evaluate(board=>({
        viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
        width:board.getBoundingClientRect().width,
      }));
      assert.ok(dimensions.width<=dimensions.viewport+2 && dimensions.scroll<=dimensions.viewport+2,JSON.stringify(dimensions));
      await button('전투 설정').click();
      page.once('dialog',dialog=>void dialog.accept());
      await button('항복하기').click();
      const result=page.getByRole('dialog',{name:'대전 결과'});
      await result.getByRole('button',{name:'여명의 길목으로 돌아가기',exact:true}).click();
      await page.waitForFunction(()=>document.activeElement?.matches('.dawn-heading h2'));
      await page.keyboard.press('Tab');
      assert.equal(await journey.getByRole('group',{name:'플레이 모드'}).getByRole('button',{name:'모험',exact:true})
        .evaluate(button=>document.activeElement===button),true);
      await button('메인으로').click();
      await menu.getByRole('button',{name:homeMode,exact:true}).waitFor();
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  }
});

test('developer can trial a locked region boss without writing a journey',{timeout:40000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const button=(name)=>page.getByRole('button',{name,exact:true});
  await page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`);
  await button('건너뛰기').click();
  await page.getByRole('navigation',{name:'게임 메뉴'}).getByRole('button',{name:'AI 테스트'}).click();
  await page.locator('.preview-developer').getByRole('button',{name:'AI 테스트',exact:true}).click();
  await button('여명의 길목 시험').click();
  const trial=page.getByRole('region',{name:'여명의 길목 시험'});
  await trial.getByRole('combobox',{name:'장소',exact:true}).selectOption('11');
  await trial.getByRole('combobox',{name:'상대',exact:true}).selectOption('boss');
  await trial.getByRole('combobox',{name:'AI 단계',exact:true}).selectOption('6');
  await trial.getByText(/생명력 35/).waitFor();
  await trial.getByRole('button',{name:'카이론의 폭풍',exact:true}).click();
  const card=page.getByRole('dialog',{name:'모험 카드 상세'});
  await card.waitFor();
  await card.getByText(/AI 전용/).waitFor();
  await card.getByRole('button',{name:'닫기',exact:true}).click();
  await button('시험 전투 시작').click();
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  assert.equal(await page.evaluate(async()=>{
    const databases=await indexedDB.databases();
    return databases.some(info=>info.name==='runehall-dawn-crossroads-v1');
  }),false);
  await page.getByRole('button',{name:/^확정/}).click();
  await button('전투 설정').click();
  page.once('dialog',dialog=>void dialog.accept());
  await button('항복하기').click();
  await page.getByRole('dialog',{name:'대전 결과'}).getByRole('button',{name:'시험 설정으로 돌아가기',exact:true}).click();
  await page.waitForFunction(()=>document.activeElement?.textContent==='여명의 길목 시험'&&document.activeElement?.tagName==='H2');
  assert.equal(await trial.getByRole('combobox',{name:'장소',exact:true}).inputValue(),'11');
});

test('an adventure keeps the saved turn while hidden and resumes the AI on return',{timeout:45000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    let hidden=false;
    Object.defineProperty(document,'hidden',{get:()=>hidden});
    window.setTestBackground=(value)=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'));};
    window.readDawnRevision=async()=>{
      const db=await new Promise((resolve,reject)=>{
        const open=indexedDB.open('runehall-dawn-crossroads-v1');
        open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
      });
      try{
        const progress=await new Promise((resolve,reject)=>{
          const read=db.transaction('journeys').objectStore('journeys').get(1);
          read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);
        });
        const state=progress?.checkpoint?.state;
        return state&&{revision:state.revision,actor:state.activePlayer};
      }finally{db.close();}
    };
  });
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  await page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`);
  await button('건너뛰기').click();
  await button('모험').click();
  await button('새 여행 시작').click();
  await page.getByText('전투 속도',{exact:false}).locator('select').selectOption('fast');
  await button('모험 전투 시작').click();
  await button(/^확정/).click();
  const end=button('턴 종료');
  await page.waitForFunction(()=>document.querySelector('.battle.phase-playing .end-turn.your-turn:not(:disabled)'));
  const before=await page.evaluate(()=>window.readDawnRevision());
  await end.click();
  await page.evaluate(()=>window.setTestBackground(true));
  await page.waitForFunction(async rev=>{
    const after=await window.readDawnRevision();return after?.actor===1&&after.revision===rev+1;
  },before.revision);
  await page.waitForTimeout(3000);
  assert.deepEqual(await page.evaluate(()=>window.readDawnRevision()),{actor:1,revision:before.revision+1});
  await page.evaluate(()=>window.setTestBackground(false));
  await page.waitForFunction(async rev=>(await window.readDawnRevision())?.revision>rev+1,before.revision);
});

test('a real third adventure win reveals exactly the first reward card',{timeout:50000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const editFixture=phase=>page.evaluate(async phase=>{
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('runehall-dawn-crossroads-v1');
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('journeys','readwrite'),store=tx.objectStore('journeys'),read=store.get(1);
        read.onsuccess=()=>{
          const record=read.result;
          if(phase==='before')Object.assign(record,{stageXp:88,regularWins:2,rewardedWins:2,activityXp:100,nextBattle:3});
          else{
            const state=record.checkpoint.state;
            state.players[0].board=[{cardId:'wolf',instanceId:'fixture-wolf',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
            state.players[1].board=[];
            state.players[1].health=1;
            record.quests.active={}; // Isolate the 44 XP battle reward.
          }
          store.put(record);
        };
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },phase);
  await page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`);
  await button('건너뛰기').click();
  await button('모험').click();
  await button('새 여행 시작').click();
  await page.getByRole('heading',{name:'초원의 갈림길'}).waitFor();
  await editFixture('before');
  await page.getByText('전투 속도',{exact:false}).locator('select').selectOption('fast');
  await button('모험 전투 시작').click();
  await button(/^확정/).click();
  await page.waitForFunction(()=>document.querySelector('.end-turn.your-turn:not(:disabled)'));
  await button('전투 설정').click();
  await button('저장 후 나가기').click();
  await button('모험 이어하기').waitFor();
  await page.waitForFunction(()=>document.activeElement?.matches('.dawn-heading h2'));
  await editFixture('lethal');
  await button('모험 이어하기').click();
  await page.locator('[data-preview-minion="fixture-wolf"]').press('Enter');
  await page.locator('.enemy-hero-zone .hero-portrait').click();
  await page.getByRole('dialog',{name:'대전 결과'}).getByRole('heading',{name:'대전 승리'}).waitFor();
  await button('여명의 길목으로 돌아가기').click();
  const reward=page.getByRole('dialog',{name:'모험 카드 획득'});
  await reward.getByText('격돌',{exact:true}).waitFor();
  assert.equal(await reward.locator('.battle-card').count(),1);
  const confirm=reward.getByRole('button',{name:'확인',exact:true});
  assert.equal(await confirm.evaluate(button=>document.activeElement===button),true);
  await confirm.click();
  await page.waitForFunction(()=>document.activeElement?.matches('.dawn-heading h2'));
  assert.match(await page.locator('.dawn-objectives').innerText(),/일반 모험 3\/36 · 보유 134\/382종/);
  await page.reload();
  await button('모험').click();
  assert.match(await page.locator('.dawn-objectives').innerText(),/일반 모험 3\/36 · 보유 134\/382종/);
  assert.equal(await reward.count(),0);
});

test('the public Dawn path starts fresh, saves a real match, and leaves the official path alone',{timeout:65000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{
    req.url=req.url.replace(/^\/(?:ui-preview|dawn-playtest)(?=\/)/,'');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const origin='http://127.0.0.1:'+server.address().port;
  const stable=origin+'/ui-preview/',playtest=origin+'/dawn-playtest/';
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const campaign=()=>page.getByRole('region',{name:'여명의 길목'});
  const hero=()=>campaign().getByRole('combobox',{name:'모험 덱 직업'});

  await page.goto(stable);
  await button('건너뛰기').click();
  await button('모험').click();
  await button('새 여행 시작').click();
  await hero().selectOption('mage');
  await page.getByText('전투 속도',{exact:false}).locator('select').selectOption('fast');
  const readStable=()=>page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('runehall-dawn-crossroads-v1');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    try{
      const journey=await new Promise((resolve,reject)=>{
        const read=db.transaction('journeys').objectStore('journeys').get(1);
        read.onsuccess=()=>resolve(read.result);
        read.onerror=()=>reject(read.error);
      });
      const keys=Object.fromEntries(Object.entries(localStorage).filter(([key])=>!key.startsWith('runehall-dawn-playtest:')));
      return {keys,journey};
    }finally{db.close();}
  });
  const stableBefore=await readStable();
  assert.equal(stableBefore.journey.speed,'fast');
  assert.equal(JSON.parse(stableBefore.keys['runehall-dawn-deck-1-adventure']).heroClass,'mage');

  await page.goto(playtest);
  await button('건너뛰기').click();
  await page.getByText('● 여명의 길목 플레이테스트',{exact:true}).waitFor({state:'attached'});
  await button('플레이').click();
  await button('모험').click();
  await button('현재 플레이 가능한 여정').click();
  await button('새 여행 시작').click();
  await page.getByRole('heading',{name:'초원의 갈림길'}).waitFor();
  await button('덱 선택').click();
  const picker=page.getByRole('dialog',{name:'덱 선택'});
  await picker.getByRole('button',{name:'기본 덱',exact:true}).click();
  await picker.getByRole('button',{name:'성기사',exact:true}).click();
  await picker.getByRole('button',{name:'시작',exact:true}).click();
  await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  await button(/^확정/).click();
  await page.locator('.battle.phase-playing .battle-arena').waitFor();
  await page.reload();
  await button('플레이').click();
  await button('모험').click();
  await button('모험 이어하기').click();
  await page.locator('.battle.phase-playing .battle-arena').waitFor();
  assert.deepEqual(await readStable(),stableBefore);
  assert.ok(await page.evaluate(async()=>(await indexedDB.databases()).some(db=>db.name==='runehall-dawn-playtest:runehall-dawn-crossroads-v1')));
  assert.equal(await page.evaluate(()=>navigator.serviceWorker.ready.then(sw=>sw.scope)),playtest);
});
