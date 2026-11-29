import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

test('installed journey enters real adventure and arena battles, resumes after reload and keeps legacy access',{timeout:65000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url.startsWith('/ui-preview/'))req.url=req.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const url=`http://127.0.0.1:${server.address().port}/ui-preview/`;
  for(const [width,height,hasTouch,homeMode] of [[1280,800,false,'모험'],[1024,768,true,'모험'],[844,390,true,'투기장']]){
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
      await page.getByRole('dialog',{name:'대전 결과'}).waitFor();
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
  await page.getByRole('navigation',{name:'게임 메뉴'}).getByRole('button',{name:'개발자 모드'}).click();
  await page.locator('.preview-developer').getByRole('button',{name:'개발자 모드',exact:true}).click();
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
});
