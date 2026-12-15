import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import snapshots from '../../../data/designs/dec10-base/pre-d494-playtests.json' with {type:'json'};
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
const profileKey='card-duel-ui-preview-slot-1:card-duel-regional-adventure-candidate-v1';
const earlier=['wr1_logbridge_sentry','wr1_hillside_goat','wr1_pasture_herder','wr1_charcoal_kiln_warden','wr1_chainbridge_gatekeeper','wr1_avalanche_waker'];
const added=['wr1_apprentice_scrivener','wr1_march_standard_bearer','wr1_woodtrail_banner_bearer','wr1_ledge_matriarch','wr1_ferryway_rescue_ship'];
for(const [width,height] of [[1280,800],[844,390],[640,300]]){
  test(`T217 basic hand, artwork and offline deck decision at ${width}×${height}`,{timeout:180000},async t=>{
    const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
    t.after(()=>browser.close());
    const context=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,deviceScaleFactor:width<1000?2:1});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const click=locator=>width<1000?locator.tap():locator.click();
    const go=()=>page.goto(`http://127.0.0.1:${server.address().port}/ui-preview/`,{waitUntil:'domcontentloaded'});
    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),profileKey);
    const shot=async name=>{
      const dir=process.env.WAYRUNE_EVIDENCE;
      if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/${width}-${name}.jpg`,quality:84});}
    };
    await go();
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await click(button('모험'));
    await click(button(/^기본판 오리지널 수집/));
    await click(button(/^초원길/));
    await click(button('게임 시작'));
    const picker=page.getByRole('dialog',{name:'모험 덱 선택'});
    await click(picker.getByRole('button',{name:/^기본 덱/}));
    await click(picker.getByRole('button',{name:'마법사',exact:true}));
    await click(picker.getByRole('button',{name:'시작',exact:true}));
    const intro=page.getByRole('dialog',{name:'이번 조우'});
    await intro.waitFor();
    await click(intro.getByRole('button',{name:'첫 손패 고르기'}));
    await click(button(/^확정/));
    await page.locator('.battle.phase-playing').waitFor();
    await context.setOffline(true);
    const resume=async()=>{
      await click(button('모험'));
      await click(button('지역 조우 이어하기'));
      await click(button('전투 이어하기'));
      await page.locator('.battle.phase-playing').waitFor();
    };
    const hand=page.locator('.battle-hand');
    const checkHand=async(ids,label)=>{
      await go();
      await page.evaluate(({key,ids})=>{
        const stored=JSON.parse(localStorage.getItem(key));
        const state=stored.checkpoint.state;
        state.activePlayer=0;
        const p=state.players[0];
        p.mana=p.maxMana=10;
        p.hand=ids.map((cardId,i)=>({cardId,instanceId:'t217-hand-'+i}));
        localStorage.setItem(key,JSON.stringify(stored));
      },{key:profileKey,ids});
      await resume();
      if(width<1000)await click(button(/내 손패 .*장 펼치기/));
      for(const id of ids){
        const image=hand.locator(`[data-preview-card="${id}"] .painted-art`).first();
        await image.waitFor({state:'visible'});
        const url=await image.evaluate(el=>getComputedStyle(el).backgroundImage);
        const file=await readFile(new URL(`../src/assets/original-journey-cards/${id}.webp`,import.meta.url));
        assert.equal(createHash('sha256').update(Buffer.from(url.split(',')[1],'base64')).digest('hex'),createHash('sha256').update(file).digest('hex'),id);
      }
      await shot(label);
    };
    await checkHand(earlier,'earlier');
    await checkHand(added,'basics');
    const deck=(await save()).checkpoint.state.players[0].deck;
    await hand.locator('[data-preview-card="wr1_apprentice_scrivener"][aria-disabled=false]').press('Enter');
    const bottom=button('맨 아래로 보내기');
    await bottom.waitFor();
    if(width<1000)await hand.waitFor({state:'hidden'});
    assert.ok(await page.locator('.choice-cards .battle-card').evaluate(el=>{
      const card=el.getBoundingClientRect(),row=el.parentElement.getBoundingClientRect();
      return card.top>=row.top-1&&card.bottom<=row.bottom+1&&card.bottom<innerHeight;
    }),'the whole revealed card must fit above the collapse button');
    await shot('scry');
    assert.equal(await page.locator('.choice-cards .battle-card').getAttribute('data-preview-card'),deck[0].cardId);
    await go();
    await resume();
    await click(bottom);
    await bottom.waitFor({state:'hidden'});
    await page.waitForFunction(key=>!JSON.parse(localStorage.getItem(key)).checkpoint.state.pendingChoice,profileKey);
    assert.deepEqual((await save()).checkpoint.state.players[0].deck,[...deck.slice(1),deck[0]]);
    // Replay the same position with the exact two previous staging hashes.
    const current=await save();
    for(const [label,hash] of [['before-472',snapshots.earlier.hash],['before-477',snapshots.hash],['after',current.checkpoint.catalogHash]]){
      await go();
      await page.evaluate(({key,current,hash,omit,allowed})=>{
        const cp=current.checkpoint;
        cp.catalogHash=cp.input.catalogHash=cp.summary.catalogHash=hash;
        // The 472-card save predates the five extra basic IDs.
        for(const side of [...cp.input.campaignSeats,...cp.state.players]){
          if(side.generationPool)side.generationPool=side.generationPool.filter(id=>(!allowed||allowed.includes(id))&&!omit.includes(id));
        }
        const p=cp.state.players[0];
        p.hand=['wisp','frost_guard','wr1_ferry_elk','ragnaros','wr1_weir_keeper'].map((cardId,i)=>({cardId,instanceId:'t221-'+i}));
        p.board=[];p.mana=p.maxMana=10;
        localStorage.setItem(key,JSON.stringify(current));
      },{key:profileKey,current,hash,allowed:label==='after'?null:snapshots.cards.map(c=>c.id),omit:hash===snapshots.earlier.hash?snapshots.earlier.omit:[]});
      await resume();
      if(width<1000)await click(button(/내 손패 5장 펼치기/));
      const after=label==='after';
      const costs=await hand.locator('[data-preview-cost]').evaluateAll(items=>items.map(item=>Number(item.dataset.previewCost)));
      assert.deepEqual(costs,after?[0,2,5,8,6]:[5,8,5,7,6]);
      await shot('t221-'+label);
      await hand.locator('[data-preview-card="wisp"][aria-disabled=false]').press('Enter');
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).checkpoint.state.players[0].hand.length===4,profileKey);
      const result=await save(),p=result.checkpoint.state.players[0];
      assert.deepEqual(result.progress,current.progress);
      assert.equal(result.checkpoint.catalogHash,hash);
      assert.equal(p.mana,after?10:5);
      assert.equal(p.board.length,after?1:3);
      assert.equal(p.board.find(m=>m.cardId==='wisp').health,after?1:3);
    }
    assert.deepEqual(errors,[]);
  });
}
