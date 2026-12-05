import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {catalog,loadPublicCatalog} from '../src/data.ts';
import {LocalDuel} from '../src/local-duel.ts';
import {chapterOneStage,chapterOpponentLine} from '../src/chapter-one-story.ts';
import chapter from '../../../data/prairie/story/chapter-one.json' with {type:'json'};
import approvedNames from '../../../data/prairie/story/presentation-names.json' with {type:'json'};
import {displayCardName} from '../src/card-names.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {prairieOwned,prairieStage,prairieTicket,prairieVersion,setupPrairie} from '../../../packages/campaign/prairie.ts';

const {cards}=new CardStore().read();
const hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
loadPublicCatalog(cards,hash,true);
const tutorialKey='runehall-tutorial-v3',prairieKey='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
const evidence=process.env.WAYRUNE_EVIDENCE;

function fixture(stage=1,{boss=false,firstPlayer=0,turn=1,enemyTurn=false,mulligan=false,seed=61}={}){
  const origin={stage,xp:boss?prairieStage(stage).xp:0,cleared:stage-1,attempt:0,seed};
  const ticket=prairieTicket(origin);
  const playerDeck=basicDeck(Object.fromEntries(prairieOwned(origin).map(id=>[id,catalog[id]])),'priest');
  const setup=setupPrairie(catalog,origin,playerDeck,ticket);
  const duel=new LocalDuel({catalog:setup.catalog,catalogHash:hash,deck:playerDeck,seed:ticket.seed,firstPlayer,
    code:ticket.id,heroClass:setup.opponent.heroClass,difficulty:3,practiceOpponentDeck:setup.opponent,campaignSeats:setup.seats});
  const checkpoint=duel.checkpoint();
  if(!mulligan){
    const activePlayer=enemyTurn?1:0,state=checkpoint.state;
    Object.assign(state,{phase:'playing',turn,activePlayer});
    Object.assign(checkpoint.summary,{phase:'playing',turn});
    for(const player of state.players){
      player.mulliganDone=true;player.mana=5;player.maxMana=5;
    }
    state.players[0].hand=[{cardId:'wolf',instanceId:'fixture-play'}];
    state.players[1].hand=[{cardId:'wisp',instanceId:'fixture-enemy-play'}];
    state.players[1].deck=[{cardId:'molten_giant',instanceId:'deferred-draw'}];
    if(boss){
      state.players[0].board=[{cardId:'wolf',instanceId:'finisher',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
      state.players[1].health=1;
    }
  }
  return {schema:3,version:prairieVersion,revision:1,progress:{...origin,attempt:ticket.attempt},pending:{ticket,checkpoint}};
}
async function browser(t,{width=1280,height=800,saved,muted=false}={}){
  const mobile=width<1000;
  let url=process.env.WAYRUNE_VERIFY_URL;
  if(!url){
    const server=createSoloAppServer();
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    url=`http://127.0.0.1:${server.address().port}/ui-preview/`;
  }
  const instance=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,
    args:['--ignore-certificate-errors']});
  t.after(()=>instance.close());
  const context=await instance.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  const page=await context.newPage();
  page.setDefaultTimeout(17000);page.setDefaultNavigationTimeout(40000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await context.addInitScript(({tutorialKey,prairieKey,saved,muted})=>{
    if(!localStorage.getItem(tutorialKey))localStorage.setItem(tutorialKey,JSON.stringify({version:3,seen:true,started:false,current:0,completed:[],finished:false,skipped:true}));
    if(saved&&!localStorage.getItem(prairieKey))localStorage.setItem(prairieKey,JSON.stringify(saved));
    localStorage.setItem('card-duel-dialogue-voice','on');
    if(muted)localStorage.setItem('card-duel-sound','off');
    window.soundTrace={placements:[],clips:[],speeches:0};
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const duration=this.buffer?.duration||0;
      if(Math.abs(duration-.115)<.001)window.soundTrace.placements.push(performance.now());
      if(duration>.6)window.soundTrace.clips.push(duration);
      return start.apply(this,args);
    };
    const compressor=AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor=function(){
      const node=compressor.call(this),monitor=this.createMediaStreamDestination();
      node.connect(monitor);
      if(MediaRecorder.isTypeSupported('audio/webm;codecs=opus')){
        const recorder=new MediaRecorder(monitor.stream,{mimeType:'audio/webm;codecs=opus'});
        const chunks=[];window.mixerCapture=()=>new Promise(resolve=>{
          recorder.onstop=async()=>resolve([...new Uint8Array(await new Blob(chunks).arrayBuffer())]);
          recorder.stop();
        });
        recorder.ondataavailable=event=>chunks.push(event.data);
        recorder.start();
      }
      return node;
    };
    const synth=speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak=utterance=>{window.soundTrace.speeches++;return synth(utterance);};
    window.bubbleTrace=[];
    const record=()=>{
      const text=document.querySelector('[data-opponent-bubble]')?.innerText??'';
      if(text!==window.bubbleTrace.at(-1)?.text){
        let revision;
        try{revision=JSON.parse(localStorage.getItem(prairieKey))?.pending?.checkpoint.state.revision;}catch{}
        window.bubbleTrace.push({text,at:performance.now(),revision});
      }
    };
    document.addEventListener('DOMContentLoaded',()=>new MutationObserver(record).observe(document.body,{childList:true,subtree:true,characterData:true}));
  },{tutorialKey,prairieKey,saved,muted});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const touch=loc=>mobile?loc.tap():loc.click();
  const go=async()=>{
    await page.goto(url,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('meta[name=card-duel-build]').getAttribute('content'),process.env.WAYRUNE_BUILD_VERSION||'0.393.0');
    await touch(button('플레이'));await touch(button('모험'));
    if(await button('여명의 길목').isVisible())await touch(button('여명의 길목'));
  };
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),prairieKey);
  const shot=async name=>{
    if(!evidence)return;
    await mkdir(evidence,{recursive:true});await page.screenshot({path:`${evidence}/${name}.jpg`,type:'jpeg',quality:81});
  };
  const audio=async name=>{
    if(!evidence)return;
    const bytes=await page.evaluate(()=>window.mixerCapture?.());
    if(bytes?.length)await writeFile(`${evidence}/${name}.webm`,Buffer.from(bytes));
  };
  return {page,button,touch,go,save,shot,audio,close:()=>instance.close()};
}

test('D320 design coverage matches current stage, variant and card IDs',()=>{
  assert.deepEqual(Object.keys(chapter.stages).map(Number),Array.from({length:15},(_,i)=>i+1));
  for(const row of Object.values(chapter.stages))assert.ok(row.name&&row.summary&&row.win);
  assert.equal(Object.keys(chapter.opponents).length,135);
  assert.equal(Object.values(chapter.opponents).flatMap(row=>Object.values(row.lines)).length,540);
  for(let i=1;i<=15;i++)for(const rival of prairieStage(i).opponents)
    for(const turn of [1,4,7,10])assert.ok(chapterOpponentLine(rival.id,turn)?.text,rival.id);
  assert.equal(Object.keys(approvedNames).length,7);
  for(const [id,name] of Object.entries(approvedNames)){
    assert.equal(displayCardName(catalog[id],false),name);
    assert.equal(displayCardName(catalog[id],true),name);
  }
});

for(const [width,height] of [[1280,800],[640,300],[768,355],[844,390]]){
  test(`D312 opening, regional art and all 15 map summaries at ${width}×${height}`, {timeout:90000},async t=>{
    const {page,button,touch,go,shot,audio}=await browser(t,{width,height});
    const viewportSuffix=width===1280?'':`-${width}`;
    await go();
    for(let beat=1;beat<=3;beat++){
      const scene=page.locator(`[data-chapter-scene="${beat}"]`);
      await scene.waitFor();
      assert.ok(await scene.locator('img').evaluate(img=>img.complete&&img.naturalWidth>500));
      await shot('opening-'+beat+viewportSuffix);
      if(beat===1)await page.waitForTimeout(2650);
      if(beat===3)await page.waitForTimeout(920);
      await touch(scene.locator('.chapter-story-next'));
    }
    await page.locator('.prairie-map').waitFor();
    const rendered=await page.evaluate(()=>window.soundTrace);
    assert.ok(rendered.clips.some(seconds=>seconds>2));
    assert.ok(rendered.clips.some(seconds=>seconds>.75&&seconds<1));
    assert.equal(rendered.speeches,0);
    await audio('opening-mix'+viewportSuffix);
    for(let i=1;i<=15;i++){
      const stageButton=button(new RegExp(`^${i}번 `));
      if(!await stageButton.isVisible())await touch(button('다음 챕터'));
      await touch(stageButton);
      assert.equal(await page.locator('.prairie-story-summary').innerText(),chapterOneStage(i).summary);
      if([5,6,13].includes(i)){
        const landscape=page.locator(`.prairie-landscape[data-prairie-stage="${i}"] img`);
        const point={5:[.846,.72],6:[.32,.69],13:[.55,.075]}[i];
        assert.ok(await landscape.evaluate((img,[x,y])=>{
          const image=img.getBoundingClientRect(),clip=img.closest('.prairie-landscape').getBoundingClientRect();
          const cx=image.left+image.width*x,cy=image.top+image.height*y;
          return cx>clip.left+16&&cx<clip.right-16&&cy>clip.top+12&&cy<clip.bottom-12;
        },point),`clue ${i} lies inside the map crop`);
        await shot('landscape-'+i+viewportSuffix);
      }
    }
    await go();await page.locator('.prairie-map').waitFor();
    assert.equal(await page.locator('[data-chapter-scene]').count(),0);
  });
}

for(const [width,height] of [[1280,800],[640,300],[768,355],[844,390]]){
  test(`D335 card/reveal, opponent dialogue handoff, audio and layout at ${width}×${height}`,{timeout:95000},async t=>{
    const old=fixture(1);
    const {page,button,touch,go,save,shot,audio}=await browser(t,{width,height,saved:old,muted:width===640});
    await go();
    await touch(button('초원길 이어하기'));
    await page.locator('.battle.phase-playing').waitFor();
    assert.equal(await page.locator('[data-chapter-scene]').count(),0);
    assert.deepEqual((await save()).pending.checkpoint.state,old.pending.checkpoint.state);
    const toggle=page.locator('.folded-hand[aria-expanded=false]');
    if(await toggle.isVisible())await touch(toggle);
    await page.locator('[data-action-source="card:fixture-play"]').press('Enter');
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).pending.checkpoint.state.players[0].board.length===1,prairieKey);
    await page.locator('.battle.phase-playing:not(.is-playing-fx)').waitFor();
    await touch(button('턴 종료'));
    const line=chapterOpponentLine(old.pending.ticket.opponentId,1);
    const bubble=page.locator('[data-opponent-bubble]').filter({hasText:line.text});
    await bubble.waitFor();
    const before=await save();
    await shot('opponent-bubble-'+width);
    assert.ok(await bubble.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&el.scrollHeight<=el.clientHeight+2;
    }));
    await page.waitForTimeout(500);
    assert.equal((await save()).pending.checkpoint.state.revision,before.pending.checkpoint.state.revision);
    await bubble.waitFor({state:'detached'});
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).pending.checkpoint.state.players[1].board.some(card=>card.cardId==='wisp'),prairieKey);
    const times=await page.evaluate(text=>{
      const index=window.bubbleTrace.findIndex(row=>row.text.includes(text));
      return window.bubbleTrace.slice(index,index+2);
    },line.text);
    assert.equal(times.length,2);assert.equal(times[1].text,'');
    assert.equal(times[0].revision,times[1].revision);
    assert.ok(times[1].at-times[0].at>=1400);
    t.diagnostic(JSON.stringify({width,duration:Math.round(times[1].at-times[0].at),revision:times[0].revision}));
    const sound=await page.evaluate(()=>window.soundTrace);
    assert.equal(sound.placements.length,width===640?0:2);
    assert.equal(sound.speeches,0);
    if(width===1280||width===768)await audio('battle-mix-'+width);
  });
}

test('D335 enemy first-player mulligan reaches the first clue; a restored turn skips old cues',{timeout:100000},async t=>{
  const old=fixture(1,{firstPlayer:1,mulligan:true});
  const {page,button,touch,go,close}=await browser(t,{width:768,height:355,saved:old});
  await go();await touch(button('초원길 이어하기'));
  await touch(button(/^확정/));
  const line=chapterOpponentLine(old.pending.ticket.opponentId,1);
  await page.locator('[data-opponent-bubble]').filter({hasText:line.text}).waitFor();
  await close();
  const resumed=fixture(1,{firstPlayer:1,turn:7,enemyTurn:true});
  const real=await browser(t,{width:844,height:390,saved:resumed});
  await real.go();await real.touch(real.button('초원길 이어하기'));
  await real.page.waitForFunction(({key,revision})=>
    JSON.parse(localStorage.getItem(key)).pending.checkpoint.state.revision>revision,{key:prairieKey,revision:resumed.pending.checkpoint.state.revision});
  assert.ok(!(await real.page.evaluate(()=>window.bubbleTrace)).some(row=>row.text.includes(chapterOpponentLine(resumed.pending.ticket.opponentId,4)?.text??'invalid')));
});

test('D320 every boss first-victory scene uses the approved manuscript and commits rewards once',{timeout:240000},async t=>{
  const app=await browser(t,{width:844,height:390,saved:fixture(1,{boss:true})});
  for(let stage=1;stage<=15;stage++){
    const previous=fixture(stage,{boss:true});
    if(stage>1)await app.page.evaluate(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key:prairieKey,data:previous});
    await app.go();
    await app.touch(app.button('초원길 이어하기'));
    await app.page.locator('[data-preview-minion=finisher]').press('Enter');
    await app.page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
    await app.touch(app.button('초원길로 돌아가기'));
    const scene=app.page.locator(`[data-first-victory="${stage}"]`);
    await scene.waitFor();
    assert.match(await scene.locator('.chapter-story-copy').innerText(),new RegExp(chapterOneStage(stage).name));
    assert.ok((await scene.locator('.chapter-story-copy').innerText()).includes(chapterOneStage(stage).win));
    assert.equal(await scene.locator('li').count(),prairieStage(stage).rewards.length);
    for(const id of prairieStage(stage).rewards){
      const reward=scene.locator(`[data-reward-card="${id}"]`);
      assert.equal(await reward.innerText(),displayCardName(catalog[id],false));
      await reward.locator(`[data-card-art-id="${id}"] .painted-art`).waitFor();
    }
    assert.equal((await app.save()).progress.cleared,stage);
    if([1,3,8,10,12,15].includes(stage))await app.shot('first-victory-'+stage);
    if(stage===8){
      await app.go();await scene.waitFor();
      assert.equal((await app.save()).progress.cleared,stage);
    }
    await app.touch(scene.locator('.chapter-story-next'));
    await app.page.locator('.prairie-map').waitFor();
    const saved=await app.save();
    assert.equal(saved.progress.cleared,stage);
    assert.equal(saved.firstWin,undefined);
    assert.equal(saved.pending,undefined);
  }
});


test('D136 all seven names and approved images are attached to rendered card IDs',{timeout:55000},async t=>{
  const state=fixture(1);
  state.pending.checkpoint.state.players[0].hand=Object.keys(approvedNames).map(cardId=>({cardId,instanceId:'art-'+cardId}));
  const app=await browser(t,{saved:state});
  await app.go();await app.touch(app.button('초원길 이어하기'));
  for(const [id,name] of Object.entries(approvedNames)){
    const card=app.page.locator(`.battle-hand [data-preview-card="${id}"]`);
    assert.equal(await card.locator('.card-name').innerText(),name);
    const source=await readFile(new URL(`../src/assets/wayrune-card-art/${id}.webp`,import.meta.url));
    const art=await card.locator('.painted-art').evaluate(el=>getComputedStyle(el).backgroundImage);
    assert.ok(art.includes(source.toString('base64')),id);
  }
  await app.shot('approved-cards-in-hand');
  await app.go();
  await app.touch(app.button('지역 보상 카드'));
  const rewards=app.page.getByRole('dialog',{name:'지역 보상 카드'});
  for(const id of ['crystal_sentinel','field_medic']){
    const card=rewards.locator(`[data-reward-card="${id}"]`);
    assert.equal(await card.innerText(),approvedNames[id]);
    const source=await readFile(new URL(`../src/assets/wayrune-card-art/${id}.webp`,import.meta.url));
    const art=await card.locator('.painted-art').evaluate(el=>getComputedStyle(el).backgroundImage);
    assert.ok(art.includes(source.toString('base64')),id);
  }
  await app.shot('approved-reward-cards');
});


test('D335 later opponent rounds and long lines use the same display queue',{timeout:105000},async t=>{
  for(const [width,height,stage,turn,id] of [[1280,800,15,1,'prairie_s15_pirate'],[640,300,6,19,'prairie_s06_warrior']]){
    let seed=0;
    while(!prairieTicket({stage,xp:0,cleared:stage-1,attempt:0,seed}).opponentId.startsWith(id+'_'))seed++;
    const old=fixture(stage,{turn,seed});
    const app=await browser(t,{width,height,saved:old,muted:true});
    await app.go();await app.touch(app.button('초원길 이어하기'));
    await app.touch(app.button('턴 종료'));
    const turnNumber=Math.ceil((turn+1)/2);
    const line=chapterOpponentLine(old.pending.ticket.opponentId,turnNumber).text;
    const bubble=app.page.locator('[data-opponent-bubble]').filter({hasText:line});
    await bubble.waitFor();
    await app.shot('long-round-'+turnNumber);
    await bubble.waitFor({state:'detached'});
    const times=await app.page.evaluate(text=>{
      const index=window.bubbleTrace.findIndex(row=>row.text.includes(text));
      return window.bubbleTrace.slice(index,index+2);
    },line);
    const elapsed=times[1].at-times[0].at,goal=850+Array.from(line).length*65;
    assert.ok(elapsed>=goal-180,{elapsed,goal});
    t.diagnostic(JSON.stringify({width,turn:turnNumber,characters:Array.from(line).length,elapsed:Math.round(elapsed),goal}));
    await app.close();
  }
});
