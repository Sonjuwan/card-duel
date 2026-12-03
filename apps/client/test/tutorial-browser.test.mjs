import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from "node:crypto";
import {chromium} from 'playwright';
import legacyCheckpoint from "./fixtures/tutorial-v2-in-progress.json" with {type:"json"};
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {getPlayerView,rankBotActions} from '../../../packages/engine/src/index.ts';
import {runner,hero} from '../../../test/tutorial-paths.mjs';

import previousFourth from './fixtures/tutorial-v371-fourth-in-progress.json' with {type:'json'};

const key='runehall-dawn-playtest:runehall-tutorial-v3';
const oldKey='runehall-dawn-playtest:runehall-tutorial-v2';
const {catalog,cards}=new CardStore().read();
const hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
const fresh={version:3,seen:true,started:true,current:0,completed:[],finished:false,skipped:false};

async function fixture(t,width,height,mobile,prepare,reducedMotion='reduce'){
  const server=createSoloAppServer();
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/(?:dawn-playtest|ui-preview)(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion});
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
    if(await chapter.isVisible())await activate(chapter);
    const selector=button('챕터 선택');
    const map=page.getByRole('region',{name:'튜토리얼 모험 지도'});
    if(!await map.isVisible()){
      if(await selector.isVisible())await activate(selector);
      if(await chapter.isVisible())await activate(chapter);
    }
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

test('First-turn arrows and the unguided second-lesson choice at three sizes',{timeout:320000},async t=>{
  for(const [width,height,mobile] of [[1280,800,false],[640,300,true],[844,390,true]])
    if(!process.env.TUTORIAL_TEST_WIDTH||Number(process.env.TUTORIAL_TEST_WIDTH)===width)await t.test(`${width}×${height}`,async t=>{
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
      assert.match(await page.locator('.enemy-hero-zone .hero-portrait').getAttribute('aria-label'),/교관/);
      const checkpoint=await read();
      assert.deepEqual(checkpoint.completed,[0]);
      assert.equal(checkpoint.battle.state.players[0].health,2);
      assert.deepEqual(checkpoint.battle.state.players[0].hand.map(card=>card.cardId),['reef_scout','mana_burst','river_lizard','sheep_hex']);
      assert.equal(await page.locator('[data-tutorial-guide],[data-tutorial-guide-waiting]').count(),0);
      await openHand();
      await drag(scout,page.locator('.friendly-board'));
      await unit.waitFor();
      assert.equal(await page.locator('[data-tutorial-explanation="attack-stat"]').count(),0);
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
  assert.equal(await map.locator('li').count(),6);
  assert.equal(await map.locator('li button:disabled').count(),5);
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

test('the v0.371 fourth lesson resumes the same checkpoint and original opponents',{timeout:35000},async t=>{
  const {openTutorial,page,button,activate,read}=await fixture(t,844,390,true,{key,value:previousFourth});
  await openTutorial();
  await activate(button(/왕국 관문/));
  await page.locator('.phase-playing').waitFor();
  assert.equal((await read()).battle.hash,previousFourth.battle.hash);
  assert.deepEqual((await read()).battle.state,previousFourth.battle.state);
  assert.ok(await page.locator('.enemy-board [data-preview-card="knife_juggler"]').isVisible());
  assert.ok(await page.locator('.enemy-board [data-preview-card="recruit"]').isVisible());
});

test('fourth lesson: remove growth through taunt and win after surviving eight damage',{timeout:100000},async t=>{
  const b=runner(catalog,3);
  b.opponent().advance().advance();
  const {catalog:_,...state}=b.state;
  const checkpoint={...fresh,current:3,completed:[0,1,2],battle:{hash,index:3,state,shown:[],lessonPack:2}};
  const {openTutorial,page,button,activate,read,openHand,drag,advance}=await fixture(t,1280,800,false,{key,value:checkpoint});
  await openTutorial();
  await activate(button(/왕국 관문/));
  const own=id=>page.locator(`.friendly-board [data-preview-card="${id}"]`);
  const enemy=id=>page.locator(`.enemy-board [data-preview-card="${id}"]`);
  const hand=id=>page.locator(`.battle-hand [data-preview-card="${id}"]`).first();
  const face=page.locator('.enemy-hero-zone .hero-portrait');
  await openHand();
  await drag(hand('ice_shard'),enemy('tutorial_growing_guard'));
  await enemy('tutorial_growing_guard').waitFor({state:'hidden'});
  await page.locator('.battle:not(.is-playing-fx)').waitFor();
  await hand('starlight_barrage').press('Enter');
  await enemy('tutorial_gate_guard').waitFor({state:'hidden'});
  await advance(8);
  await openHand();
  await drag(hand('river_lizard'),page.locator('.friendly-board'));
  await own('river_lizard').waitFor();
  await advance(10);
  assert.equal(await page.locator('[data-tutorial-explanation="two-turns-5"]').count(),0);
  await drag(own('river_lizard'),face);
  await openHand();
  await drag(hand('river_lizard'),page.locator('.friendly-board'));
  await page.waitForFunction(()=>document.querySelectorAll('.friendly-board [data-preview-card="river_lizard"]').length===2);
  await advance(12);
  assert.equal((await read()).battle.state.players[0].health,2);
  assert.equal(await page.locator('[data-tutorial-explanation="two-turns-6"]').count(),0);
  for(let i=0;i<2;i++){
    await drag(own('river_lizard').and(page.locator('.is-ready')).first(),face);
    await page.locator('.battle:not(.is-playing-fx)').waitFor();
  }
  await activate(button('튜토리얼 결과로 이동'));
  assert.equal((await read()).battle.state.winner,0);
});

test('game five normal loss retries; a real final swing opens the sixth mulligan',{timeout:100000},async t=>{
  const lost=runner(catalog,4);
  lost.opponent().play('recruit').advance().advance().advance().advance().advance();
  const save=(state)=>{
    const {catalog:_,...copy}=state;
    return {...fresh,current:4,completed:[0,1,2,3],battle:{hash,index:4,state:copy,shown:[],lessonPack:2}};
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
  assert.equal((await read()).finished,false);
  await activate(button('다음 경기'));
  await page.locator('.mulligan-confirm').waitFor();
  assert.deepEqual((await read()).battle.state.players[0].hand.map(card=>catalog[card.cardId].cost),[1,10,10]);
});

for(const [width,height,mobile] of [[640,300,true],[844,390,true],[1280,800,false]])test(
  `sixth mulligan, resume and complete on ${width}×${height}`,{timeout:130000},async t=>{
    const b=runner(catalog,5);
    const save=(state)=>{
      const {catalog:_,...copy}=state;
      return {...fresh,current:5,completed:[0,1,2,3,4],battle:{hash,index:5,state:copy,shown:[],lessonPack:2}};
    };
    const {openTutorial,page,button,activate,read,drag,openHand}=await fixture(t,width,height,mobile,{key,value:save(b.state)});
    const open=async()=>{await openTutorial();await activate(button(/시작 카드 교체와 자유 경기/));};
    await open();
    await page.getByText(/1마나 카드를 남기면/).waitFor();
    for(const id of ['sea_giant','mountain_giant'])await activate(page.locator(`.mulligan-arena [data-preview-card="${id}"]`));
    await activate(button('확정 (2장 교체)'));
    await page.locator('.phase-playing').waitFor();
    const state=(await read()).battle.state;
    assert.deepEqual(state.players[0].hand.map(card=>catalog[card.cardId].cost),[1,2,3]);
    assert.deepEqual(state.players.map(player=>player.health),[20,20]);
    assert.equal(await page.locator('[data-tutorial-guide]').count(),0);
    await page.reload();await open();await page.locator('.phase-playing').waitFor();
    assert.deepEqual((await read()).battle.state,state);

    if(width===844){
      const losing=runner(catalog,5);
      losing.move({type:'mulligan',replace:[]});
      let beforeLoss;
      for(let n=0;n<30&&losing.state.phase==='playing';n++){
        beforeLoss=losing.state;
        losing.advance();
      }
      assert.equal(losing.state.winner,1);
      await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:save(beforeLoss)});
      await page.reload();await open();
      await activate(button('턴 종료'));
      await activate(button('튜토리얼 결과로 이동'));
      assert.equal((await read()).battle.state.reason,'health');
      await activate(button('다시 도전'));
      await page.locator('.phase-mulligan').waitFor();
      assert.equal((await read()).finished,false);
    }

    b.move({type:'mulligan',replace:b.state.players[0].hand.slice(1).map(card=>card.instanceId)});
    let lethal;
    for(let n=0;n<500&&b.state.phase==='playing';n++){
      if(b.state.activePlayer===1){b.opponent();continue;}
      const action=rankBotActions(getPlayerView(b.state,0),b.state.catalog,0,6)[0]??{type:'endTurn'};
      const before=b.state;
      b.move(action);
      if(b.state.winner===0)lethal={action,before};
    }
    assert.ok(lethal);
    assert.deepEqual(lethal.action.target,hero(1));
    await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:save(lethal.before)});
    await page.reload();await open();
    const face=page.locator('.enemy-hero-zone .hero-portrait');
    if(lethal.action.type==='attack')await drag(page.locator(`[data-preview-minion="${lethal.action.attackerId}"]`),face);
    else {
      assert.equal(lethal.action.type,'playCard');
      await openHand();
      await drag(page.locator(`[data-action-source="card:${lethal.action.instanceId}"]`),face);
    }
    await activate(button('튜토리얼 결과로 이동'));
    const complete=page.getByRole('heading',{name:'튜토리얼 완료'});
    await complete.waitFor();
    const award=page.getByText('기본 카드 133장 보유');
    const next=button('초원길로 가기');
    for(const item of [complete,award,next]){
      const rect=await item.boundingBox();
      assert.ok(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
    }
    const done=await read();
    assert.equal(done.finished,true);
    assert.deepEqual(done.completed,[0,1,2,3,4,5]);
    assert.equal(new Set(done.starterIds).size,133);
    await activate(next);
    await page.getByRole('region',{name:'모험 · 여명의 길목'}).waitFor();
    await page.reload();
    assert.deepEqual((await read()).starterIds,done.starterIds);
  });

test('lesson three skips the mulligan and restores a compatible opening', {timeout:35000},async t=>{
  const {openTutorial,page,button,read}=await fixture(t,1280,800,false,{key,value:{...fresh,current:2,completed:[0,1]}});
  const throughMap=async()=>{
    await openTutorial();
    await button(/초원의 갈림길/).click();
  };
  await throughMap();
  assert.equal(await page.locator('[data-tutorial-explanation=intro]').count(),0);
  await page.locator('.phase-playing').waitFor();
  assert.equal(await page.locator('.mulligan-confirm').count(),0);
  const checkpoint=(await read()).battle;
  assert.equal(checkpoint.thirdLessonRevision,1);
  assert.deepEqual(checkpoint.state.players[0].hand.map(card=>card.cardId),['__coin','master_smith']);
  await page.reload();
  await throughMap();
  await page.locator('.phase-playing').waitFor();
  assert.deepEqual((await read()).battle.state,checkpoint.state);
  const third=runner(catalog,2);
  third.advance().play('__coin').play('swift_horse').attack('swift_horse',third.enemy('tutorial_roadblock')).advance();
  const {catalog:_,...state}=third.state;
  await page.evaluate(({key,state})=>{
    const p=JSON.parse(localStorage.getItem(key));
    p.battle.state=state;
    localStorage.setItem(key,JSON.stringify(p));
  },{key,state});
  await page.reload();await throughMap();
  await page.locator('.phase-playing.my-turn').waitFor();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-tutorial-guide]').count(),0);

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

test('the charge rule names no card or target while the mobile hand stays folded', {timeout:45000},async t=>{
  const b=runner(catalog,2).advance().play('__coin');
  const {catalog:_,...state}=b.state;
  const saved={...fresh,current:2,completed:[0,1],battle:{hash,index:2,state,shown:[],thirdLessonRevision:1}};
  const {openTutorial,page,button,activate}=await fixture(t,640,300,true,{key,value:saved});
  await openTutorial();
  await activate(button(/초원의 갈림길/));
  await page.locator('.folded-hand[aria-expanded=false]').waitFor();
  await page.getByText('돌진은 낸 턴에 바로 공격할 수 있어요.',{exact:true}).waitFor();
  assert.equal(await page.locator('.tutorial-guide svg circle').count(),0);
  assert.equal(await page.locator('[data-tutorial-explanation]').count(),0);
});

test('a lethal tutorial attack keeps its size and renders impact before death and input handoff', {timeout:45000},async t=>{
  const b=runner(catalog,3).opponent().advance().advance();
  const {catalog:_,...state}=b.state;
  state.players[0].board.push({instanceId:'test-wolf',cardId:'wolf',attack:3,health:2,maxHealth:2,attacksRemaining:1,keywords:[]});
  const saved={...fresh,current:3,completed:[0,1,2],battle:{hash,index:3,state,shown:[],lessonPack:2}};
  const {openTutorial,page,button,activate,drag,openHand,read,turn}=await fixture(t,844,390,true,{key,value:saved},'no-preference');
  await openTutorial();
  await activate(button(/왕국 관문/));
  await turn();
  const enemy=page.locator('[data-preview-card=tutorial_gate_guard]');
  const wolf=page.locator('.friendly-board [data-preview-card=wolf]');
  const id=await enemy.getAttribute('data-preview-minion');
  await page.evaluate(id=>{
    const trace=window.tutorialImpact={steps:[],sizes:[]};
    const record=label=>{if(!trace.steps.includes(label))trace.steps.push(label);};
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(this.canvas.matches('.battle-fx-canvas')&&/^[−-]3$/.test(text))record('damage');
      return fill.call(this,text,...args);
    };
    const observer=new MutationObserver(()=>{
      const motion=document.querySelector('.presentation-motion')?.dataset.motion;
      const target=document.querySelector(`[data-preview-minion="${id}"]`);
      if(motion)record(motion);
      if(target?.querySelector('.motion-delta.damage')||document.querySelector('.motion-delta.damage'))record('damage');
      if(!target)record('removed');
    });
    observer.observe(document.querySelector('.battle-arena'),{subtree:true,childList:true,attributes:true});
    const sample=()=>{
      const actor=document.querySelector('.presentation-actor');
      if(actor){
        const {width,height}=actor.getBoundingClientRect();
        trace.sizes.push([width,height]);
      }
      if(!trace.steps.includes('removed')||actor)requestAnimationFrame(sample);
      else{
        observer.disconnect();
        CanvasRenderingContext2D.prototype.fillText=fill;
      }
    };
    requestAnimationFrame(sample);
  },id);
  await drag(wolf,enemy);
  await enemy.waitFor({state:'detached'});
  await page.locator('.presentation-motion').waitFor({state:'detached'});
  const trace=await page.evaluate(()=>window.tutorialImpact);
  assert.ok(trace.steps.indexOf('lunge')>=0&&trace.steps.indexOf('contact')>trace.steps.indexOf('lunge'),JSON.stringify(trace.steps));
  assert.ok(trace.steps.indexOf('damage')>=0&&trace.steps.indexOf('removed')>trace.steps.indexOf('damage'),JSON.stringify(trace.steps));
  assert.ok(trace.sizes.length>4);
  assert.ok(trace.sizes.every(([w,h])=>Math.abs(w-trace.sizes[0][0])<1&&Math.abs(h-trace.sizes[0][1])<1));
  const combat=(await read()).battle.state;
  await openHand();
  const frostbolt=page.locator('.battle-hand [data-preview-card=ice_shard]');
  const bounds=await frostbolt.boundingBox();
  assert.ok(bounds && bounds.width>=44 && bounds.height>=44,'the open card has a usable touch target');
  await drag(frostbolt,page.locator('[data-preview-card=tutorial_growing_guard]'));
  await page.waitForFunction(({key,revision})=>JSON.parse(localStorage.getItem(key)).battle.state.revision===revision+1,{key,revision:combat.revision});
  await page.locator('[data-preview-card=tutorial_growing_guard]').waitFor({state:'detached'});
  assert.equal((await read()).battle.state.players[1].board.length,0);
});

test('one mobile result tap stops on the second lesson result', {timeout:45000},async t=>{
  const b=runner(catalog,1).opponent().play('reef_scout').advance();
  b.play('mana_burst').attack('reef_scout',hero(1)).advance();
  b.attack('reef_scout',hero(1)).power(hero(1)).advance();
  b.play('river_lizard').attack('reef_scout',hero(1)).power(hero(1)).advance();
  b.play('sheep_hex',b.enemy('arena_berserker')).attack('river_lizard',b.enemy('forest_sheep')).attack('reef_scout',hero(1)).advance();
  b.play('flame_sphere',b.enemy('arena_master')).attack('reef_scout',hero(1)).advance();
  const {catalog:_,...state}=b.state;
  const saved={...fresh,current:1,completed:[0],battle:{hash,index:1,state,shown:['first-attack'],secondLessonRevision:1,lessonPack:2}};
  const {openTutorial,page,button,activate,drag,openHand,read}=await fixture(t,640,300,true,{key,value:saved});
  await openTutorial();
  await activate(button(/유리한 교환/));
  await openHand();
  await drag(page.locator('.battle-hand [data-preview-card=flame_sphere]'),page.locator('.enemy-hero-zone .hero-portrait'));
  await activate(button('튜토리얼 결과로 이동'));
  const next=button('다음 경기');
  await next.waitFor();
  assert.equal((await read()).current,1);
  assert.equal((await read()).battle.state.winner,0);
  if(process.env.WAYRUNE_AUDIT_CAPTURE)await page.screenshot({path:`${process.env.WAYRUNE_AUDIT_CAPTURE}/result-after-640.png`});
  await activate(next);
  await page.locator('.battle.phase-playing').waitFor();
  assert.equal((await read()).current,2);
});


test('the sixth practice uses the drawn spell-power bonus for both targets',{timeout:45000},async t=>{
  const b=runner(catalog,5);
  b.move({type:'mulligan',replace:b.state.players[0].hand.slice(1).map(card=>card.instanceId)});
  b.advance().advance().play('tower_mage').advance();
  const {catalog:_,...state}=b.state;
  const saved={...fresh,current:5,completed:[0,1,2,3,4],battle:{hash,index:5,state,shown:[],lessonPack:2}};
  const {openTutorial,page,button,read,drag,turn}=await fixture(t,1280,800,false,{key,value:saved});
  await openTutorial();
  await button(/시작 카드 교체와 자유 경기/).click();
  await turn();
  assert.equal(await page.locator('.folded-hand').count(),0);
  const spell=page.locator('.battle-hand [data-preview-card="mana_burst"]');
  assert.match(await spell.locator('.hand-spell-power').innerText(),/✦ \+1/);
  assert.equal(await spell.locator('.hand-spell-power').getAttribute('title'),'대상당 피해 2');
  assert.deepEqual((await read()).battle.state.players[1].board.map(unit=>unit.health),[2,2]);
  await drag(spell,page.locator('.friendly-board'));
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.players[1].board.length===0,key);
  await page.locator('.enemy-board [data-preview-minion]').first().waitFor({state:'hidden'});
});

test('D278/D288: a second-lesson teacher uses lethal ability, reveals it and spends the button on mobile', {timeout:60000},async t=>{
  const {catalog:_,...state}=runner(catalog,1).opponent().state;
  state.players[0].health=1;
  const checkpoint={...fresh,current:1,completed:[0],battle:{secondLessonRevision:1,hash,index:1,state,shown:['intro']}};
  const {openTutorial,page,button,activate,read,turn}=await fixture(t,768,355,true,{key,value:checkpoint},'no-preference');
  await openTutorial();
  await activate(button(/유리한 교환.*이어하기/));
  await turn();
  await activate(button('턴 종료'));
  const reveal=page.locator('.opponent-power-reveal');
  await reveal.waitFor();
  assert.match(await reveal.textContent(),/화염 작렬|불꽃|화염/);
  const art=await reveal.locator('.original-art').boundingBox();
  assert.ok(art?.width>=25&&art.height>=25,'ability art is visible with its title');
  await page.locator('.enemy-hero-zone .hero-power[data-power-spent]').waitFor();
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).battle.state.winner===1,key);
  assert.equal((await read()).battle.state.players[0].health,0);
});

test('D293: closing the mandatory deck choice preserves the cards, including after reopening a saved battle', {timeout:60000},async t=>{
  const playing=runner(catalog,0).opponent().state;
  playing.players[0].mana=5;
  playing.players[0].hand=[{cardId:'tracking_trail',instanceId:'test-tracking'}];
  const {catalog:_,...state}=runner(catalog,0,playing).play('tracking_trail').state;
  assert.ok(state.pendingChoice?.cards.length);
  const checkpoint={...fresh,battle:{firstLessonRevision:1,hash,index:0,state,shown:['intro']}};
  const {openTutorial,page,button,activate,read}=await fixture(t,844,390,true,{key,value:checkpoint},'no-preference');
  const resume=async()=>{await openTutorial();await activate(button(/모험가 마을 훈련장.*이어하기/));};
  await resume();
  const dialog=page.getByRole('dialog',{name:'덱 카드 선택'});
  await dialog.waitFor();
  assert.equal(await dialog.locator('h3').count(),0);
  assert.equal(await dialog.getByRole('button',{name:/나가기/}).count(),0);
  const before=(await read()).battle.state;
  await activate(button('카드 선택 접기'));
  await button('카드 선택 펼치기').waitFor();
  assert.equal(await dialog.count(),0);
  assert.equal(await page.locator('.arena-field').getAttribute('inert'),null);
  assert.deepEqual((await read()).battle.state,before);
  await activate(button('카드 선택 펼치기'));
  await dialog.waitFor();
  await page.reload();
  await resume();
  await dialog.waitFor();
  assert.deepEqual((await read()).battle.state,before);
  const chosen=before.pendingChoice.cards[0];
  await activate(dialog.locator('.choice-cards .battle-card').first());
  await page.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)).battle.state.players[0].hand.some(card=>card.instanceId===id),{key,id:chosen.instanceId});
});
