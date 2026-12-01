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
  const activate=locator=>mobile?locator.tap():locator.click();
  const openTutorial=async()=>{
    await activate(button('플레이'));
    await activate(button('모험'));
    const chapter=button('튜토리얼');
    const prairieSelector=page.getByRole('region',{name:'모험 · 여명의 길목'}).getByRole('button',{name:'챕터 선택'});
    const map=page.getByRole('region',{name:'튜토리얼 모험 지도'});
    await chapter.or(prairieSelector).or(map).first().waitFor();
    if(await prairieSelector.isVisible())await activate(prairieSelector);
    if(await chapter.isVisible())await activate(chapter);
    await map.waitFor();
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

  };
  await page.goto(url);
  return {openTutorial,page,button,activate,read,turn,openHand,drag,advance};
}

test('First-turn arrows and the unguided second-lesson choice at three sizes',{timeout:160000},async t=>{
  for(const [width,height,mobile] of [[1280,800,false],[640,300,true],[844,390,true]])
    await t.test(`${width}×${height}`,async t=>{
      const {openTutorial,page,button,activate,read,turn,openHand,drag,advance}=await fixture(t,width,height,mobile);
      const guide=id=>page.locator(`[data-tutorial-guide="${id}"]`);
      const scout=page.locator('.battle-hand [data-preview-card="reef_scout"]');
      const unit=page.locator('.friendly-board [data-preview-card="reef_scout"]');
      await openTutorial();
      await activate(button(/모험가 마을 훈련장/));
      await activate(page.locator('[data-tutorial-explanation=intro]'));
      await turn();
      if(mobile){
        await guide('open-hand').waitFor();
        await openHand();
      }
      await guide('play-card').waitFor();
      assert.equal(await guide('open-hand').count(),0);
      assert.deepEqual((await read()).battle.state.players[0].hand.map(card=>card.cardId),['reef_scout']);
      assert.equal(await page.locator('.self-hero-zone .hero-power').getAttribute('aria-disabled'),'true');
      await drag(scout,page.locator('.friendly-board'));
      await unit.waitFor();
      for(const id of ['attack-stat','health-stat','attack-demo','end-turn']){
        await guide(id).waitFor();
        assert.equal(await guide(id).locator('svg line').count(),1);
        if(id==='end-turn')break;
        const explanation=page.locator(`[data-tutorial-explanation="${id}"]`);
        const before=(await read()).battle.state.revision;
        if(id==='attack-stat'){await page.waitForTimeout(1800);assert.ok(await explanation.isVisible());}
        await activate(explanation);
        assert.equal((await read()).battle.state.revision,before,'the explanation touch must not reach the battle');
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
      await activate(page.locator('[data-tutorial-explanation=intro]'));
      await turn();
      if(mobile){
        await guide('open-hand').waitFor();
        await openHand();
      }
      await guide('play-card').waitFor();
      const checkpoint=await read();
      assert.deepEqual(checkpoint.completed,[0]);
      assert.equal(checkpoint.battle.state.players[0].health,2);
      assert.deepEqual(checkpoint.battle.state.players[0].hand.map(card=>card.cardId),['reef_scout','mana_burst','river_lizard','sheep_hex']);
      await drag(scout,page.locator('.friendly-board'));
      await guide('attack-stat').waitFor();
      const explanation=page.locator('[data-tutorial-explanation="attack-stat"]');
      const toggle=page.locator('.own-hand .folded-hand');
      await activate(toggle);
      assert.equal(await toggle.getAttribute('aria-expanded'),'false');
      assert.equal(await page.locator('.battle-hand').isVisible(),false);
      assert.equal(await explanation.isVisible(),true);
      await activate(toggle);
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      assert.equal(await explanation.isVisible(),true);
      for(const id of ['attack-stat','health-stat','attack-demo']){
        await guide(id).waitFor();
        await activate(page.locator(`[data-tutorial-explanation="${id}"]`));
      }
      await guide('end-turn').waitFor();
      await advance(4);
      const choice=(await read()).battle.state;
      assert.deepEqual(choice.players[1].board.map(unit=>unit.cardId),['night_cat','night_cat']);
      assert.deepEqual(choice.players[0].hand.map(card=>card.cardId),['mana_burst','river_lizard','sheep_hex']);
      assert.equal(await page.locator('[data-tutorial-guide]').count(),0);
      await openHand();
      const answer=width===640?'river_lizard':'mana_burst';
      await drag(page.locator(`.battle-hand [data-preview-card="${answer}"]`),page.locator('.friendly-board'));
      await page.waitForFunction(({key,answer})=>!JSON.parse(localStorage.getItem(key)).battle.state.players[0].hand.some(card=>card.cardId===answer),{key,answer});
      if(width===640){
        await page.locator('.battle:not(.is-playing-fx) .end-turn:enabled').waitFor();
        await activate(button('턴 종료'));
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.winner===1,key);
        assert.equal((await read()).battle.state.players[0].health,0);
      }else{
        assert.deepEqual((await read()).battle.state.players[1].board,[]);
      }
    });
});

test('an old in-progress second lesson restarts at the new opening and then resumes normally',{timeout:45000},async t=>{
  const old=runner(catalog,1).opponent().play('reef_scout').advance().state;
  const {catalog:_,...state}=old;
  state.players[0].health=5;
  state.players[0].hand.push({cardId:'__coin',instanceId:'legacy-coin'});
  const checkpoint={...fresh,current:1,completed:[0],battle:{hash,index:1,state,shown:[]}};
  const {openTutorial,page,button,read,turn}=await fixture(t,1280,800,false,{key,value:checkpoint});
  await openTutorial();
  await button(/유리한 교환/).click();
  await page.locator('[data-tutorial-explanation=intro]').click();
  await turn();
  const restarted=await read();
  assert.deepEqual(restarted.completed,[0]);
  assert.equal(restarted.battle.secondLessonRevision,1);
  assert.equal(restarted.battle.state.turn,2);
  assert.equal(restarted.battle.state.players[0].health,2);
  assert.ok(!restarted.battle.state.players[0].hand.some(card=>card.cardId==='__coin'));
  await page.reload();
  await openTutorial();
  await button(/유리한 교환/).click();
  await turn();
  assert.equal(await page.locator('[data-tutorial-explanation=intro]').count(),0);
  assert.deepEqual((await read()).battle.state,restarted.battle.state);
});

test('migrates a copied six-game save, preserves its old key, and keeps a new checkpoint after reload',{timeout:45000},async t=>{
  const old=legacyCheckpoint;
  const {openTutorial,page,button,read,turn}=await fixture(t,1280,800,false,{key:oldKey,value:old});
  await openTutorial();
  const map=page.getByRole('region',{name:'튜토리얼 모험 지도'});
  assert.equal(await map.locator('li').count(),5);
  assert.equal(await map.locator('li button:disabled').count(),4);
  await button(/모험가 마을 훈련장/).click();
  await page.locator('[data-tutorial-explanation=intro]').click();
  await turn();
  await button('턴 종료').click();
  await turn();
  const checkpoint=(await read()).battle.state.turn;
  await page.reload();
  await openTutorial();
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
  const {openTutorial,page,button,activate,read,turn,drag}=await fixture(t,844,390,true,{key,value:save(lost.state)});
  const open=async()=>{
    await openTutorial();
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
  await activate(page.locator('[data-tutorial-explanation=intro]'));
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
  await openTutorial();
  assert.equal(await page.getByRole('region',{name:'튜토리얼 모험 지도'}).locator('li button:enabled').count(),5);
  await activate(button('1판부터 다시 하기'));
  await page.locator('[data-tutorial-explanation=intro]').waitFor();
  assert.deepEqual((await read()).starterIds,completed.starterIds);
  assert.deepEqual((await read()).completed,completed.completed);
});

test('lesson three skips the mulligan and restores a compatible opening', {timeout:35000},async t=>{
  const {openTutorial,page,button,read}=await fixture(t,1280,800,false,{key,value:{...fresh,current:2,completed:[0,1]}});
  const throughMap=async()=>{
    await openTutorial();
    await button(/초원의 갈림길/).click();
  };
  await throughMap();
  await page.locator('[data-tutorial-explanation=intro]').click();
  await page.locator('.phase-playing').waitFor();
  assert.equal(await page.locator('.mulligan-confirm').count(),0);
  const checkpoint=(await read()).battle;
  assert.equal(checkpoint.thirdLessonRevision,1);
  assert.deepEqual(checkpoint.state.players[0].hand.map(card=>card.cardId),['__coin','master_smith']);
  await page.reload();
  await throughMap();
  await page.locator('.phase-playing').waitFor();
  assert.deepEqual((await read()).battle.state,checkpoint.state);
});

for(const [width,height,mobile] of [[1280,800,false],[640,300,true],[844,390,true]])test(
  `power and secrets keep their public details and gesture semantics at ${width}×${height}`,
  {timeout:40000},async t=>{
  const b=runner(catalog,0);
  b.opponent().advance();
  const {catalog:_,...state}=b.state;
  state.players[0].heroClass='pirate';
  delete state.players[0].heroPowerDisabled;
  delete state.players[1].heroPowerDisabled;
  const mana=width===640?1:2;
  state.players[0].mana=mana;
  state.players[0].secrets=[{instanceId:'own-secret',cardId:'pirate_trial_emergency_transport'}];
  state.players[1].secrets=[{instanceId:'enemy-secret',cardId:'ice_block'}];
  state.pirateReservations=[{owner:0,turn:state.turn+2,timing:'start',card:{instanceId:'waiting-minion',cardId:'pirate_trial_boarding_crew'},
    slots:[{id:'waiting-minion:0',slot:0,cardId:'pirate_trial_boarding_crew'}]}];
  const {openTutorial,page,button,read,activate}=await fixture(t,width,height,mobile,{key,value:{...fresh,battle:{firstLessonRevision:1,hash,index:0,state,shown:[]}}});
  await openTutorial();
  await activate(button(/모험가 마을 훈련장/));
  await page.locator('.phase-playing').waitFor();
  assert.equal(await page.locator('.enemy-hero-zone [aria-label="상대 비밀 1개"]').count(),1);
  const reservation=page.locator('.friendly-board [data-board-reservation]');
  await reservation.getByText('1턴').waitFor();
  assert.equal(await reservation.locator('[data-action-source], [data-preview-minion]').count(),0);
  assert.equal(await page.getByText('얼음 방패',{exact:true}).count(),0);
  await activate(button('내 비밀 1개'));
  const secret=page.getByRole('dialog',{name:'내 비밀 상세'});
  await secret.getByText('비상 수송',{exact:true}).waitFor();
  await activate(secret.getByRole('button',{name:'닫기'}));
  const pointer=mobile?await page.context().newCDPSession(page):undefined;
  for(const [zone,title] of [['self','하급 머스킷'],['enemy','방어 태세']]){
    const power=page.locator(`.${zone}-hero-zone .hero-power`);
    const before=(await read()).battle.state.revision;
    const box=await power.boundingBox();
    const touch=(type,touchPoints)=>pointer.send('Input.dispatchTouchEvent',{type,touchPoints});
    const x=box.x+box.width/2,y=box.y+box.height/2;
    if(mobile)await touch('touchStart',[{x,y}]);
    else{await page.mouse.move(x,y);await page.mouse.down();}
    const details=page.locator(`.${zone}-hero-zone dialog[open]`);
    await details.waitFor();
    if(mobile)await touch('touchEnd',[]);else await page.mouse.up();
    if(zone==='self'){
      assert.equal(await details.getByText(/무작위 적 하나/).count(),1);
      assert.equal(await power.locator('img.musket-power-art').count(),1);
      assert.equal(await details.locator('img.musket-power-art').count(),1);
    }
    assert.ok((await details.locator('h3').textContent()).startsWith(title));
    await activate(details.getByRole('button',{name:'닫기'}));
    assert.equal((await read()).battle.state.revision,before);
    assert.equal((await read()).battle.state.players[0].mana,mana);
  }
  if(mana===2){
    await activate(page.locator('.self-hero-zone .hero-power'));
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.players[0].heroPowerUsed,key);
    assert.equal((await read()).battle.state.players[0].mana,0);
    assert.equal((await read()).battle.state.players[1].health,2);
  }
  await pointer?.detach();
});
