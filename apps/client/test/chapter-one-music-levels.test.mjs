import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {prairieStage,prairieVersion} from '../../../packages/campaign/prairie.ts';
import score from '../../../data/prairie/music/soundtrack.json' with {type:'json'};

const key='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
const evidence=process.env.WAYRUNE_EVIDENCE;
const trackName=stage=>'stage-'+String(stage).padStart(2,'0');
async function openBrowser(t,mobile){
  let url=process.env.WAYRUNE_VERIFY_URL;
  if(!url){
    const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    url=`http://127.0.0.1:${server.address().port}/ui-preview/`;
  }
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--ignore-certificate-errors']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:mobile?{width:768,height:355}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  await context.addInitScript(key=>{
    const tutorial='runehall-tutorial-v3';
    if(!localStorage.getItem(tutorial))localStorage.setItem(tutorial,JSON.stringify({version:3,seen:true,started:false,current:0,completed:[],finished:false,skipped:true}));
    localStorage.setItem(key+':chapter-one-opening','seen');
    const native=AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor=function(){
      const compressor=native.call(this),destination=this.createMediaStreamDestination();
      compressor.connect(destination);
      window.captureMix=async ()=>{
        const chunks=[],recorder=new MediaRecorder(destination.stream,{mimeType:'audio/webm;codecs=opus'});
        recorder.ondataavailable=event=>chunks.push(event.data);
        recorder.start();
        return ()=>new Promise(resolve=>{
          recorder.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())));
          recorder.stop();
        });
      };
      return compressor;
    };
    const start=AudioBufferSourceNode.prototype.start;
    window.soundStarts=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration)window.soundStarts.push({duration:this.buffer.duration,at:performance.now(),
        musicTime:document.querySelector('audio')?.currentTime});
      return start.apply(this,args);
    };
  },key);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(14000);
  t.after(()=>assert.deepEqual(errors,[]));
  const button=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'});
  const act=locator=>mobile?locator.tap():locator.click();
  const home=()=>page.goto(url,{waitUntil:'domcontentloaded'});
  const map=page.getByRole('region',{name:'모험 · 여명의 길목'});
  const seed=async (stage,boss=false,prior={})=>{
    const progress={stage,cleared:stage-1,xp:boss?prairieStage(stage).xp:0,attempt:0,seed:2193};
    await page.evaluate(({key,save})=>localStorage.setItem(key,JSON.stringify(save)),
      {key,save:{schema:3,version:prairieVersion,revision:1,progress,...prior}});
  };
  const reach=async()=>{
    await act(button('플레이'));
    await act(button('모험'));
    if(await button('여명의 길목').isVisible())await act(button('여명의 길목'));
    await map.waitFor();
  };
  const choose=async boss=>{
    await act(button(boss?'소보스 · 덱 선택':'덱 선택',map));
    const picker=page.getByRole('dialog',{name:'초원길 덱 선택'});
    await act(picker.locator('[data-picker-action=basic]'));
    await act(button('해적',picker));
    await act(button('시작',picker));
    await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
  };
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const playing=async id=>{
    const track=score[id];
    const handle=await page.waitForFunction(({id,file,seconds})=>{
      const audio=document.querySelector(`audio[data-chapter-music="${id}"]`);
      return audio&&!audio.paused&&!audio.loop&&audio.currentTime>.1&&
        Math.abs(audio.duration-seconds)<.45&&audio.currentSrc.endsWith('/'+file)&&audio.duration;
    },{id,file:track.file,seconds:track.durationSeconds});
    assert.equal(await page.locator('audio[data-chapter-music]').count(),1);
    return Number(await handle.jsonValue());
  };
  const shot=async name=>{
    if(!evidence)return;
    await mkdir(evidence,{recursive:true});await page.screenshot({path:`${evidence}/${name}.jpg`,type:'jpeg',quality:82});
  };
  const record=()=>page.evaluate(async()=>{window.endMix=await window.captureMix();});
  const saveRecording=async name=>{
    if(!evidence)return;
    const bytes=await page.evaluate(()=>window.endMix());
    assert.ok(bytes.length>1000);
    await mkdir(evidence,{recursive:true});await writeFile(`${evidence}/${name}.webm`,Buffer.from(bytes));
  };
  return {url,context,page,button,act,home,map,seed,reach,choose,read,playing,record,saveRecording,shot};
}

for(const [first,last,mobile] of [[1,8,false],[9,15,true]]){
  test(`D352/D389 actual new battles at stages ${first}–${last}`,{timeout:300000},async t=>{
    const game=await openBrowser(t,mobile);
    await game.home();
    for(let stage=first;stage<=last;stage++){
      for(const boss of [false,true]){
        await game.seed(stage,boss);
        await game.home();await game.reach();await game.choose(boss);
        const {pending}=await game.read(),expected=[15,15,15,16,16,16,17,17,17,18,18,19,19,20,20][stage-1];
        assert.equal(pending.ticket.kind,boss?'boss':'regular');
        assert.equal(pending.checkpoint.input.difficulty,expected);
        assert.equal(pending.checkpoint.input.practiceOpponentDeck.cards.length,30);
        if(boss){
          assert.equal(pending.ticket.exclusiveIds.length,4);
          assert.equal(pending.checkpoint.input.campaignSeats[1].power.prairieStage,stage);
          await game.playing(trackName(stage));
          t.diagnostic(`stage ${stage} boss Lv.${expected}`);
        }else{
          assert.equal(score[trackName(stage)].stageName,prairieStage(stage).name);
          t.diagnostic(`stage ${stage} regular Lv.${expected} · ${score[trackName(stage)].title} · ${(await game.playing(trackName(stage))).toFixed(2)} s`);
        }
      }
    }
  });
}
test('D365 grouped scores persist through actual deck edit and collection changes',{timeout:80000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  await game.home();
  assert.equal(await page.locator('audio[data-chapter-music=main]').evaluate(audio=>audio.paused),true);
  await page.getByRole('heading',{name:'WAYRUNE'}).click();
  await game.playing('main');
  await act(button('설정'));
  const settings=page.getByRole('dialog',{name:'설정'});
  const mute=button('전체 음소거',settings);
  await act(mute);
  const mutedAt=await page.locator('audio[data-chapter-music=main]').evaluate(audio=>{
    if(!audio.paused)throw new Error('Global mute did not pause the score');
    return audio.currentTime;
  });
  const volume=settings.getByRole('slider',{name:'배경음악 음량'});
  await volume.press('End');
  assert.equal(await volume.getAttribute('aria-valuetext'),'100%');
  await volume.press('Home');
  await volume.press('ArrowRight');
  assert.equal(await volume.getAttribute('aria-valuetext'),'1%');
  await volume.press('End');
  await act(mute);
  await page.waitForFunction(before=>document.querySelector('audio[data-chapter-music=main]')?.currentTime>before+.2,mutedAt);
  await act(button('닫기',settings));
  await act(button('덱 편집'));await game.playing('catalog');
  await act(page.locator('[data-picker-action=build]'));
  await act(button('전사'));
  const media=page.locator('audio[data-chapter-music=catalog]');
  const before=await media.evaluate(audio=>audio.currentTime);
  const card=page.locator('[data-deck-screen=build] .collection-book button.battle-card').first();
  await act(card);
  await page.waitForFunction(before=>document.querySelector('audio[data-chapter-music=catalog]')?.currentTime>before+.2,before);
  await act(button('← 덱 목록'));
  await act(button('뒤로'));
  await act(button('카드 도감'));await game.playing('catalog');
  const cardPreview=page.locator('.card-browser .collection-book button.battle-card').first();
  const position=await page.locator('audio[data-chapter-music=catalog]').evaluate(audio=>audio.currentTime);
  if(await cardPreview.count()){
    await act(cardPreview);
    await page.waitForFunction(before=>document.querySelector('audio[data-chapter-music=catalog]')?.currentTime>before+.2,position);
    const close=page.getByRole('button',{name:'닫기',exact:true});if(await close.isVisible())await act(close);
  }
  await act(button('뒤로'));
  await page.getByRole('heading',{name:'WAYRUNE'}).waitFor();
  await act(button('기타'));await act(button('음악 크레디트'));
  const credits=page.getByRole('dialog',{name:'음악 크레디트'});
  assert.equal(await credits.locator('li').count(),17);
  assert.equal(await credits.getByRole('link',{name:'음원 출처'}).count(),17);
  await game.shot('music-credits');
});

test('D352 the PWA caches a played track and restores existing battle offline',{timeout:110000},async t=>{
  const game=await openBrowser(t,true),{page,context,button,act}=game;
  await game.home();await game.seed(4);
  await page.reload();
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>null));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const cachedTrackNames=()=>page.evaluate(async ()=>{
    const musicCache=(await caches.keys()).find(name=>name.endsWith(':chapter-music'));
    return musicCache?(await (await caches.open(musicCache)).keys()).map(request=>request.url.split('/').at(-1)):[];
  });
  assert.deepEqual(await cachedTrackNames(),[]);
  await game.reach();await game.choose(false);await game.playing('stage-04');
  await act(button(/^확정/));await page.locator('.battle.phase-playing.my-turn').waitFor();
  const original=await game.read();
  for(const track of ['music-main.mp3','music-stage-04.mp3'])assert.ok((await cachedTrackNames()).includes(track),track);
  assert.ok((await cachedTrackNames()).length<5);
  await context.setOffline(true);
  await page.reload();await game.reach();await act(button('초원길 이어하기'));await game.playing('stage-04');
  assert.deepEqual((await game.read()).pending,original.pending);
  await game.shot('offline-stage-04');
});

test('D389 first boss plays a real Lv.15 match using the saved boss deck and hero power',{timeout:230000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  await game.home();await game.seed(1,true);await game.home();await game.reach();await game.choose(true);
  const start=(await game.read()).pending;
  assert.equal(start.checkpoint.input.difficulty,15);
  const power=start.checkpoint.input.campaignSeats[1].power.name;
  const exclusives=prairieStage(1).cards.filter(card=>start.ticket.exclusiveIds.includes(card.id)).map(card=>card.name);
  await act(button(/^확정/));
  let observed=[];
  for(let round=0;round<9;round++){
    await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:65000});
    const pending=(await game.read()).pending;
    const events=pending.checkpoint.state.history.filter(event=>event.player===1);
    observed=events.filter(({message})=>[power,...exclusives].some(name=>message.includes(name)));
    if(observed.length)break;
    const minion=page.locator('.battle-hand .battle-card.kind-minion.is-ready[aria-disabled=false]').first();
    if(await minion.isVisible())await minion.press('Enter');
    await act(button('턴 종료'));
    const after=await game.read();
    assert.equal(after.pending?.checkpoint.input.difficulty,15);
  }
  assert.ok(observed.length,`Boss had no observed exclusive or power play: ${[power,...exclusives].join(', ')}`);
  t.diagnostic(JSON.stringify({power,exclusives,observed}));
  await game.shot('first-boss-level-15');
});

test('D352 live stage 4 score continues through a turn and stage 12 signal is in the mix',{timeout:130000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  await game.home();await game.seed(4);await game.home();await game.reach();await game.choose(false);
  await game.playing('stage-04');await act(button(/^확정/));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor();
  const level=page.locator('audio[data-chapter-music=stage-04]');
  const before=await level.evaluate(audio=>audio.currentTime);
  await game.record();
  const minion=page.locator('.battle-hand .battle-card.kind-minion.is-ready[aria-disabled=false]').first();
  if(await minion.isVisible())await minion.press('Enter');
  await act(button('턴 종료'));
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).pending.checkpoint.state.activePlayer===1,key);
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:30000});
  await page.waitForFunction(before=>document.querySelector('audio[data-chapter-music=stage-04]')?.currentTime>before+1,before);
  t.diagnostic(JSON.stringify(await page.evaluate(()=>window.soundStarts.filter(cue=>cue.musicTime>0))));
  await game.saveRecording('stage-04-battle-mix');
  await game.shot('stage-04-battle');
  await game.seed(12);await game.home();await game.reach();await game.choose(false);await game.playing('stage-12');
  // The first victory scene is independent of the battle that preceded it. Seed
  // the already settled reward in this isolated save to replay the cue directly.
  await game.seed(13,false,{firstWin:12});
  await game.home();
  await page.getByRole('heading',{name:'WAYRUNE'}).click();await game.playing('main');
  await game.record();
  await act(button('플레이'));await act(button('모험'));
  if(await button('여명의 길목').isVisible())await act(button('여명의 길목'));
  await page.locator('[data-first-victory="12"]').waitFor();
  await game.playing('stage-12');
  await page.waitForFunction(()=>window.soundStarts.some(cue=>cue.duration>.7&&cue.duration<1.2&&cue.musicTime>0));
  await page.waitForTimeout(1200);
  t.diagnostic(JSON.stringify(await page.evaluate(()=>window.soundStarts)));
  await game.saveRecording('stage-12-railing-mix');
  await game.shot('stage-12-railing');
});

test('D389 retry reassigns the stage level and the first boss grants the unchanged reward',{timeout:130000},async t=>{
  const game=await openBrowser(t,true),{page,button,act}=game;
  await game.home();await game.seed(1,true);await game.home();await game.reach();await game.choose(true);
  const original=(await game.read()).pending;
  await act(button(/^확정/));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor();
  await act(button('전투 설정'));
  page.once('dialog',dialog=>void dialog.accept());
  await button('항복하기').click();
  await act(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
  assert.equal((await game.read()).progress.xp,prairieStage(1).xp);
  await game.choose(true);
  assert.equal((await game.read()).pending.ticket.attempt,original.ticket.attempt+1);
  assert.equal((await game.read()).pending.checkpoint.input.difficulty,15);
  await act(button(/^확정/));await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor();
  // Exercise a win through the real engine's next fatigue draw from an
  // isolated endgame checkpoint with the same ticket, difficulty and deck.
  await page.evaluate(key=>{
    const stored=JSON.parse(localStorage.getItem(key));
    stored.pending.checkpoint.state.players[1].health=1;
    stored.pending.checkpoint.state.players[1].deck=[];
    localStorage.setItem(key,JSON.stringify(stored));
  },key);
  await game.home();await game.reach();await act(button('초원길 이어하기'));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor();
  await act(button('턴 종료'));
  await act(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
  const reward=page.locator('[data-first-victory="1"]');
  await reward.waitFor();
  await act(button('카드 보기',reward));
  const gallery=page.getByRole('dialog',{name:'지역 보상 카드'});
  const rewards=[];
  for(let pageIndex=0;pageIndex<4;pageIndex++){
    const cards=await gallery.locator('[data-reward-card]').evaluateAll(elems=>elems.map(el=>el.dataset.rewardCard));
    rewards.push(...cards);
    if(pageIndex<3)await act(button('다음 페이지',gallery));
  }
  assert.deepEqual(rewards,prairieStage(1).rewards);
  await act(button('뒤로',gallery));
  await act(button('바람의 목초지로 →',reward));
  const pasture=page.locator('[data-prairie-arrival="2"][data-arrival-ready="true"]');
  await pasture.getByText(/밀가루 수레가 지나온 목초지/).waitFor();
  assert.equal(await pasture.locator('.prairie-arrival-tracks').count(),1);
  await act(button('바람의 목초지 지도로',pasture));
  await game.map.getByRole('heading',{name:/^2 ·/}).waitFor();
  const next=await game.read();
  assert.deepEqual([next.progress.stage,next.progress.cleared,next.progress.xp],[2,1,0]);
  assert.equal(next.pending,undefined);
  assert.equal(next.firstWin,undefined);
  await game.shot('first-boss-stage-unlock');
});

for(const mobile of [false,true]){
  test(`D373/D375 region gallery, arrival and ending replay — ${mobile?'mobile':'desktop'}`,{timeout:60000},async t=>{
    const game=await openBrowser(t,mobile),{page,button,act,map}=game;
    await page.setViewportSize(mobile?{width:844,height:390}:{width:1280,height:800});
    await game.home();await game.seed(2);await game.home();
    await act(button('플레이'));await act(button('모험'));
    if(await button('여명의 길목').isVisible())await act(button('여명의 길목'));
    const arrival=page.locator('[data-prairie-arrival="2"][data-arrival-ready="true"]');
    await arrival.waitFor();
    const arrivalStart=Date.now();
    await arrival.getByText('2 · 바람의 목초지',{exact:true}).waitFor();
    const tracks=arrival.locator('.prairie-arrival-tracks');
    const landscape=arrival.locator('.prairie-arrival-landscape');
    assert.ok(await tracks.evaluate(img=>img.complete&&img.naturalWidth>0));
    assert.ok(await landscape.evaluate(img=>img.complete&&img.naturalWidth>0));
    assert.equal(await tracks.evaluate(img=>getComputedStyle(img).animationName),'prairie-arrival-reveal');
    await game.shot(`pasture-tracks-${mobile?'mobile':'desktop'}`);
    if(mobile)await act(button('바람의 목초지 지도로',arrival));
    else{
      await page.waitForFunction(()=>document.querySelector('.prairie-arrival-tracks')?.getAnimations()
        .some(animation=>animation.playState==='finished'));
      assert.ok(await landscape.evaluate(img=>img.complete&&img.naturalWidth>0));
      await game.shot('pasture-wide-desktop');
      await map.waitFor();
      assert.ok(Date.now()-arrivalStart>1250,'the first arrival should remain briefly before automatic return');
    }
    await map.waitFor();
    await game.home();await game.reach();
    assert.equal(await arrival.count(),0);
    await act(button('1번 마을 밖 검문소',map));
    await act(button('지역 보상 카드',map));
    const gallery=page.getByRole('dialog',{name:'지역 보상 카드'});
    assert.equal(await gallery.locator('[data-reward-card]').count(),mobile?4:8);
    const visibleCards=gallery.locator('[data-reward-card] button');
    const boxes=await visibleCards.evaluateAll(cards=>cards.map(card=>{
      const {width,height,x,y}=card.getBoundingClientRect();
      return [Math.round(x),Math.round(y),card.contains(document.elementFromPoint(x+width/2,y+height/2))];
    }));
    assert.equal(new Set(boxes.map(([x])=>x)).size,4,JSON.stringify(boxes));
    assert.equal(new Set(boxes.map(([,y])=>y)).size,mobile?1:2,JSON.stringify(boxes));
    assert.ok(boxes.every(([,,hit])=>hit),JSON.stringify(boxes));
    await game.shot(`reward-gallery-${mobile?'mobile':'desktop'}`);
    assert.equal(await gallery.getByRole('button',{name:/^(전체|직업|공용)$/}).count(),0);
    const pageBefore=await gallery.getByRole('status').textContent();
    const firstCard=visibleCards.first();
    const cardId=await firstCard.getAttribute('data-preview-card');
    await act(firstCard);
    const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
    await detail.waitFor();
    await detail.locator(`[data-preview-card="${cardId}"]`).first().waitFor();
    await act(button('닫기',detail));
    assert.equal(await gallery.getByRole('status').textContent(),pageBefore);
    await act(button('뒤로',gallery));
    assert.equal(await button('1번 마을 밖 검문소',map).getAttribute('aria-pressed'),'true');
    const before=await game.read();
    await act(button('이 지역 결말 다시보기',map));
    const end=page.locator('[data-first-victory="1"]');
    await end.waitFor();
    assert.ok(await end.locator('img').first().evaluate(img=>img.complete&&img.naturalWidth>0));
    await game.shot(`first-ending-${mobile?'mobile':'desktop'}`);
    await act(button('이 지역 지도로',end));
    assert.deepEqual(await game.read(),before);
    assert.equal(await button('1번 마을 밖 검문소',map).getAttribute('aria-pressed'),'true');
    if(mobile){
      await act(button('지역 보상 카드',map));
      const bounds=await gallery.getByRole('group',{name:'카드책 펼침'}).boundingBox();
      const session=await game.context.newCDPSession(page);
      const point=ratio=>({x:bounds.x+bounds.width*ratio,y:bounds.y+bounds.height/2});
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(.82)]});
      for(const ratio of [.65,.48,.33,.18])await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(ratio)]});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await session.detach();
      await gallery.getByRole('status').filter({hasText:'2 / 4'}).waitFor();
    }
  });
}

test('D371 arena ranked and practice switch the lobby score at mulligan',{timeout:100000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  await game.home();
  await act(button('플레이'));await act(button('투기장'));
  for(const label of ['덱 선택','연습전 덱 선택']){
    await game.playing('main');
    await act(button(label));
    const picker=page.getByRole('dialog',{name:'덱 선택'});
    await act(picker.locator('[data-picker-action=basic]'));
    await act(button('전사',picker));
    await act(button('시작',picker));
    await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
    await game.playing('stage-07');
    const atHand=await page.locator('audio[data-chapter-music=stage-07]').evaluate(a=>a.currentTime);
    await act(button(/^확정/));
    await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:30000});
    await page.waitForFunction(atHand=>document.querySelector('audio[data-chapter-music=stage-07]')?.currentTime>atHand,atHand);
    await act(button('전투 설정'));
    page.once('dialog',d=>void d.accept());
    await button('항복하기').click();
    await act(button('투기장으로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
  }
  await game.playing('main');
});

for(const mobile of [false,true]){
  test(`D386/D387 migrate legacy XP and settle one new win — ${mobile?'mobile':'desktop'}`,{timeout:65000},async t=>{
    const game=await openBrowser(t,mobile),{page,button,act}=game;
    if(mobile)await page.setViewportSize({width:844,height:390});
    const xp=mobile?290:200,converted=xp*10;
    const setting=()=>button(/^스토리 XP 획득 10배/);
    await game.home();await game.seed(1);
    await page.evaluate(({key,xp,enabled})=>{
      const save=JSON.parse(localStorage.getItem(key));save.schema=1;save.progress.xp=xp;
      localStorage.setItem(key,JSON.stringify(save));
      localStorage.setItem('card-duel-prairie-acceleration',enabled?'on':'off');
    },{key,xp,enabled:mobile});
    await act(button('기타'));
    assert.equal(await setting().count(),0);
    await button('AI 테스트').waitFor();
    await game.home();await game.reach();
    const bar=game.map.getByRole('progressbar',{name:'소보스 개방 XP'});
    const meter=()=>bar.evaluate(el=>[el.value,el.max]);
    assert.deepEqual(await meter(),[converted,3000]);
    const migrated=await game.read();
    assert.equal(migrated.schema,3);
    assert.equal(migrated.progress.xp,converted);
    await game.home();await game.reach();
    assert.deepEqual(await game.read(),migrated);
    await game.choose(false);
    await act(button(/^확정/));
    await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:30000});
    await page.evaluate(key=>{
      const stored=JSON.parse(localStorage.getItem(key));
      stored.pending.checkpoint.state.players[1].health=1;
      stored.pending.checkpoint.state.players[1].deck=[];
      localStorage.setItem(key,JSON.stringify(stored));
    },key);
    await game.home();await game.reach();
    await act(button('초원길 이어하기'));
    await act(button('턴 종료'));
    await act(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
    const after=await game.read();
    assert.equal(after.progress.xp,converted+100);
    assert.equal(after.progress.cleared,0);
    assert.equal(after.pending,undefined);
    assert.ok(await button(mobile?'소보스 · 덱 선택':'덱 선택',game.map).isEnabled());
    await game.shot(`t132-xp-${mobile?'mobile':'desktop'}`);
    await game.home();await game.reach();
    assert.deepEqual(await game.read(),after);
    t.diagnostic(`legacy ${xp}/300 → ${converted}/3000 → ${after.progress.xp}/3000`);
  });
}

test('D374 stage 12 continues the same score from the boss to its signal',{timeout:95000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  await game.home();await game.seed(12,true);await game.home();await game.reach();await game.choose(true);
  await game.playing('stage-12');await act(button(/^확정/));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:45000});
  await page.evaluate(key=>{
    const save=JSON.parse(localStorage.getItem(key));const enemy=save.pending.checkpoint.state.players[1];
    enemy.health=1;enemy.deck=[];
    localStorage.setItem(key,JSON.stringify(save));
  },key);
  await game.home();await game.reach();await act(button('초원길 이어하기'));
  await game.playing('stage-12');await game.record();
  const track=page.locator('audio[data-chapter-music=stage-12]');
  await track.evaluate(a=>{a.dataset.testContinuity='same';a.addEventListener('loadstart',()=>delete a.dataset.testContinuity);});
  await act(button('턴 종료'));
  const result=page.getByRole('dialog',{name:'대전 결과'});
  await result.waitFor();
  const before=await track.evaluate(a=>a.currentTime);
  await act(button('초원길로 돌아가기',result));
  await page.locator('[data-first-victory="12"]').waitFor();
  const after=await track.evaluate(a=>a.currentTime);
  assert.equal(await track.getAttribute('data-test-continuity'),'same');
  assert.ok(after>=before,[before,after].join(' → '));
  await page.waitForFunction(()=>window.soundStarts.some(c=>c.duration>=.65&&c.duration<1.4&&c.musicTime>0));
  await page.waitForTimeout(1100);
  await game.saveRecording('stage-12-boss-to-ending');
  await game.shot('stage-12-boss-to-ending');
  t.diagnostic(JSON.stringify({from:before,to:after,cues:await page.evaluate(()=>window.soundStarts.filter(c=>c.duration<1.4))}));
});

test('D375 a migrated visit shows the correct static opening and supports region replay',{timeout:60000},async t=>{
  const game=await openBrowser(t,true),{page,button,act,map}=game;
  await page.setViewportSize({width:844,height:390});
  await game.home();await game.seed(2);
  const before=await game.read();
  await page.evaluate(key=>{
    localStorage.setItem('runehall-background-motion-v1','off');
    localStorage.setItem(key+':arrivals',JSON.stringify([1,2]));
  },key);
  await game.home();
  await act(button('플레이'));await act(button('모험'));
  if(await button('여명의 길목').isVisible())await act(button('여명의 길목'));
  const pasture=page.locator('[data-prairie-arrival="2"][data-arrival-ready="true"]');
  await pasture.getByText(/밀가루 수레가 지나온 목초지/).waitFor();
  assert.equal(await pasture.getAttribute('data-animated'),'false');
  assert.equal(await pasture.locator('.prairie-arrival-tracks').count(),0);
  assert.equal(await pasture.locator('img').evaluate(img=>getComputedStyle(img).animationName),'none');
  await game.shot('pasture-static-mobile');
  await act(button('바람의 목초지 지도로',pasture));
  await map.getByRole('heading',{name:'2 · 바람의 목초지',exact:true}).waitFor();
  assert.deepEqual(await game.read(),before);
  await game.home();await game.reach();
  assert.equal(await pasture.count(),0);
  await act(button('바람의 목초지 오프닝 다시보기',map));
  await pasture.waitFor();
  assert.equal(await page.locator('[data-chapter-scene]').count(),0);
  await act(button('바람의 목초지 지도로',pasture));
  await act(button('1번 마을 밖 검문소',map));
  await act(button('마을 밖 검문소 오프닝 다시보기',map));
  const first=page.locator('[data-prairie-arrival="1"]');
  await first.getByText(/마을로 돌아온 밀가루 수레/).waitFor();
  await act(button('마을 밖 검문소 지도로',first));
  await act(button('3번 버려진 야영지',map));
  assert.equal(await button('버려진 야영지 오프닝 다시보기',map).count(),0);
  await act(button('챕터 오프닝 다시보기',map));
  await page.locator('[data-chapter-scene="1"]').getByText('돌아온 마차',{exact:true}).waitFor();
  await act(button('오프닝 건너뛰기'));
  assert.deepEqual(await game.read(),before);
});

test('D380 the 2nd region gallery fits a 640×296 landscape without vertical panning',{timeout:60000},async t=>{
  const game=await openBrowser(t,true),{page,button,act,map}=game;
  await page.setViewportSize({width:640,height:296});
  await game.home();await game.seed(2);
  const before=await game.read();
  await page.evaluate(key=>{
    localStorage.setItem(key+':arrivals','[1,2]');
    localStorage.setItem(key+':pasture-opening-v2','seen');
  },key);
  await game.home();await game.reach();
  await act(button('지역 보상 카드',map));
  const gallery=page.getByRole('dialog',{name:'지역 보상 카드'});
  const status=gallery.getByRole('status');
  assert.match(await gallery.getByRole('heading',{name:'2 · 바람의 목초지',exact:true}).innerText(),/바람의 목초지/);
  assert.equal(await gallery.getByRole('button',{name:/^(전체|직업|공용)$/}).count(),0);
  const read=()=>gallery.evaluate(dialog=>{
    const book=dialog.querySelector('.collection-book');
    const spread=dialog.querySelector('.collection-spread');
    const edge=dialog.getBoundingClientRect();
    const leaf=book.getBoundingClientRect();
    const nodes=[...dialog.querySelectorAll('[data-reward-card] .battle-card, .book-edge, .book-page-status')];
    const bottom=el=>el.getBoundingClientRect().bottom;
    return {height:dialog.clientHeight,scrollHeight:dialog.scrollHeight,
      scrollTop:[dialog.scrollTop,spread.scrollTop,book.scrollTop,window.scrollY],
      allInView:nodes.every(el=>{
        const r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.left>=edge.left&&r.right<=edge.right&&r.top>=edge.top&&bottom(el)<=edge.bottom;
      }),
      cardsInBook:[...book.querySelectorAll('.battle-card')].every(el=>bottom(el)<=leaf.bottom),
    };
  });
  const initial=await read();
  assert.ok(initial.allInView&&initial.cardsInBook,JSON.stringify(initial));
  assert.equal(initial.scrollHeight,initial.height,JSON.stringify(initial));
  await game.shot('reward-gallery-640x296');
  const listed=[];
  for(let n=0;n<4;n++){
    await status.filter({hasText:`${n+1} / 4`}).waitFor();
    listed.push(...await gallery.locator('[data-reward-card]').evaluateAll(cards=>cards.map(card=>card.getAttribute('data-reward-card'))));
    assert.ok((await read()).allInView);
    if(n<3)await act(button('다음 페이지',gallery));
  }
  assert.deepEqual(listed,prairieStage(2).rewards);
  assert.equal(await status.innerText(),'4 / 4');
  await act(gallery.locator('[data-reward-card] button').first());
  const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
  await detail.waitFor();
  await act(button('닫기',detail));
  assert.equal(await status.innerText(),'4 / 4');
  await act(button('뒤로',gallery));
  assert.equal(await button('2번 바람의 목초지',map).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await game.read(),before);
  await act(button('지역 보상 카드',map));
  const bounds=await gallery.getByRole('group',{name:'카드책 펼침'}).boundingBox();
  const beforeSwipe=await status.innerText();
  const cdp=await game.context.newCDPSession(page);
  const point=ratio=>({x:bounds.x+bounds.width*.35,y:bounds.y+bounds.height*ratio});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(.82)]});
  for(const ratio of [.68,.50,.31,.13])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(ratio)]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  assert.deepEqual((await read()).scrollTop,initial.scrollTop);
  assert.equal(await status.innerText(),beforeSwipe);
});

test('D387 an already unlocked legacy boss stays open and migrates once across tabs',{timeout:65000},async t=>{
  const game=await openBrowser(t,true),{page,button,act,context}=game;
  await page.setViewportSize({width:844,height:390});
  await game.home();await game.seed(8);
  await page.evaluate(key=>{
    const save=JSON.parse(localStorage.getItem(key));
    save.schema=1;save.progress.xp=500;
    localStorage.setItem(key,JSON.stringify(save));
    localStorage.setItem(key+':arrivals','[1,2,3,4,5,6,7,8]');
  },key);
  const other=await context.newPage();
  await Promise.all([game.home(),other.goto(game.url,{waitUntil:'domcontentloaded'})]);
  await Promise.all([game.reach(),(async()=>{
    for(const name of ['플레이','모험'])await other.getByRole('button',{name,exact:true}).tap();
    const choice=other.getByRole('button',{name:'여명의 길목',exact:true});
    if(await choice.isVisible())await choice.tap();
    await other.getByRole('region',{name:'모험 · 여명의 길목'}).waitFor();
  })()]);
  for(const tab of [page,other]){
    const map=tab.getByRole('region',{name:'모험 · 여명의 길목'});
    const boss=map.getByRole('button',{name:'소보스 · 덱 선택',exact:true});
    await boss.waitFor();
    assert.deepEqual(await map.getByRole('progressbar').evaluate(el=>[el.value,el.max]),[5000,5000]);
  }
  const migrated=await game.read();
  assert.deepEqual([migrated.schema,migrated.progress.xp,migrated.progress.cleared],[3,5000,7]);
  await game.choose(true);
  assert.equal((await game.read()).pending.checkpoint.input.difficulty,17);
  await other.close();
});

test('D389 official arena menu creates rank 3 battles at the same Lv.22 and opens target practice',{timeout:110000},async t=>{
  const game=await openBrowser(t,true),{page,button,act}=game;
  await page.setViewportSize({width:844,height:390});
  await game.home();
  const key='runehall-dawn-crossroads-v1';
  const database=(operation,value)=>page.evaluate(({key,operation,value})=>new Promise((resolve,reject)=>{
    const request=indexedDB.open(key,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('journeys',{keyPath:'slot'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('journeys',operation==='put'?'readwrite':'readonly');
      const store=tx.objectStore('journeys');
      const record=operation==='put'?store.put(value):store.get(1);
      tx.oncomplete=()=>{db.close();resolve(record.result);};
      tx.onerror=()=>reject(tx.error);
    };
  }),{key,operation,value});
  const open=async label=>{
    await act(button('플레이'));await act(button('투기장'));await act(button(label));
    const picker=page.getByRole('dialog',{name:'덱 선택'});
    await act(picker.locator('[data-picker-action=basic]'));
    await act(button('전사',picker));
    await act(button('시작',picker));
    await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
    await game.playing('stage-07');
    return database('get');
  };
  for(const [label,mode,points,lv] of [
    ['덱 선택','arena',100,22],
    ['연습전 덱 선택','arenaPractice',100,22],
    ['덱 선택','arenaPractice',128,22],
  ]){
    await game.home();
    await database('put',{schema:1,slot:1,seed:123,stage:5,conquered:[1,2,3,4],stageXp:0,carryXp:0,rewardedWins:0,
      activityXp:0,regularWins:0,regularAttempts:0,arenaAttempts:0,rankPoints:points,nextBattle:1,speed:'normal'});
    const saved=await open(label);
    assert.deepEqual([saved.rankPoints,saved.battle.mode,saved.battle.aiLevel,saved.checkpoint.input.difficulty],[points,mode,lv,lv]);
    if(points===100&&mode==='arena')await game.shot('t133-arena-rank-3');
  }
});

test('D386 displays AI 테스트 and still loads the original test-only deck address',{timeout:70000},async t=>{
  const game=await openBrowser(t,false),{page,button,act}=game;
  const {basicDeck}=await import('../../../packages/basic-decks.ts');
  const {CardStore}=await import('../../server/card-store.ts');
  const deck=basicDeck(new CardStore().read().catalog,'mage');
  const name='이전 버전 시험 마법사';
  const savedKey='card-duel-ui-preview-slot-1:developer:card-duel-saved-decks';
  await game.home();
  await page.evaluate(({savedKey,deck,name})=>localStorage.setItem(savedKey,JSON.stringify([{name,deck}])),{savedKey,deck,name});
  await game.home();await act(button('기타'));
  assert.equal(await button('개발자 모드').count(),0);
  assert.equal(await button(/^스토리 XP 획득 10배/).count(),0);
  await act(button('AI 테스트'));
  const panel=page.locator('.preview-developer');
  await panel.getByRole('heading',{name:'AI 테스트',exact:true}).waitFor();
  await act(button('AI 테스트',panel));
  assert.equal(await button('AI 테스트',panel).getAttribute('aria-pressed'),'true');
  await panel.getByRole('region',{name:'AI 테스트 자유 대전'}).waitFor();
  await game.shot('t132-ai-test');
  await act(button('시험 덱 구성',panel));
  const saved=page.getByText(name,{exact:true});
  await saved.first().waitFor();
  const remains=await page.evaluate(savedKey=>JSON.parse(localStorage.getItem(savedKey)),savedKey);
  assert.deepEqual(remains,[{name,deck}]);
});

async function priestCatalog(game,id,set,name,rarity,count){
  const {page,button,act}=game;
  await game.home();await act(button('카드 도감'));
  const catalog=page.locator('.card-browser');
  const filter=button('카드 필터',catalog);
  if(await filter.isVisible())await act(filter);
  await act(button(set,catalog.getByRole('group',{name:'카드 세트'})));
  await page.getByRole('searchbox',{name:'카드 이름 또는 효과 검색'}).fill(name);
  const filters=page.getByRole('dialog',{name:'카드 필터'});
  if(await filters.isVisible())await act(button('닫기',filters));
  const priest=button('사제',catalog);
  if(await priest.isVisible())await act(priest);
  const card=catalog.locator(`[data-preview-card="${id}"]`);
  if(count===0){
    assert.equal(await card.count(),0);
    await catalog.getByText(/검색 결과가 없습니다/).waitFor();
    return;
  }
  await card.waitFor();
  assert.match(await card.getAttribute('aria-label'),new RegExp(`${rarity} 등급`));
  await card.locator('..').getByLabel(`보유 ${count}장`,{exact:true}).waitFor();
}

async function priestEditor(game,id,name,available){
  const {page,button,act}=game;
  await game.home();await act(button('덱 편집'));
  await act(button('새 덱 만들기'));await act(button('사제'));
  const editor=page.locator('.deck-builder');
  await act(button('카드 필터',editor));
  await page.getByRole('searchbox',{name:'카드 이름 또는 효과 검색'}).fill(name);
  await act(button('닫기',page.getByRole('dialog',{name:'카드 필터'})));
  const card=editor.locator(`.collection-book [data-preview-card="${id}"]`);
  if(available){
    await card.waitFor();await act(card);
    await editor.locator(`[data-deck-card="${id}"]`).waitFor();
  }else assert.equal(await card.count(),0);
}

async function projectionReward(game,container,earned){
  const {page,button,act}=game;
  const gallery=page.getByRole('dialog',{name:'지역 보상 카드'});
  const expected=prairieStage(2).rewards;
  const seen=[];
  for(let i=0;seen.length<expected.length;i++){
    assert.ok(i<expected.length);
    seen.push(...await gallery.locator('[data-reward-card]').evaluateAll(cards=>cards.map(card=>card.getAttribute('data-reward-card'))));
    const projection=gallery.locator('[data-reward-card="mental_glimpse"]');
    if(await projection.count()){
      assert.match(await projection.getByRole('button').getAttribute('aria-label'),/영혼의 투영, 마나 3, 주문, 일반 등급/);
      await game.shot(earned?'d390-earned-projection':'d390-upcoming-projection');
    }
    if(seen.length<expected.length)await act(button('다음 페이지',gallery));
  }
  assert.deepEqual(seen,expected);
  assert.equal(seen.filter(id=>id==='mental_glimpse').length,1);
  assert.ok(!seen.includes('silencing_rune'));
  await act(button('뒤로',gallery));
  await container.waitFor();
}

test('D390 a fresh slot shows Silence in Basic and keeps Projection out of the deck editor',{timeout:85000},async t=>{
  const game=await openBrowser(t,false);
  await priestCatalog(game,'silencing_rune',/^기본 카드/,'침묵','기본',2);
  await game.shot('d390-starter-silence');
  await priestCatalog(game,'mental_glimpse',/^룬홀 오리지널/,'영혼의 투영','일반',0);
  await game.shot('d390-locked-projection');
  await priestEditor(game,'silencing_rune','침묵',true);
  await priestEditor(game,'mental_glimpse','영혼의 투영',false);
  assert.equal(await game.read(),null);
});

test('D390 real stage 2 settlement aligns preview, first-clear reward, collection and deck editing',{timeout:120000},async t=>{
  const game=await openBrowser(t,true),{page,button,act,map}=game;
  await page.setViewportSize({width:844,height:390});
  await game.home();await game.seed(2,true);
  await page.evaluate(key=>{
    localStorage.setItem(key+':arrivals','[1,2,3]');
    localStorage.setItem(key+':pasture-opening-v2','seen');
  },key);
  await game.home();await game.reach();
  await act(button('지역 보상 카드',map));await projectionReward(game,map,false);
  await game.choose(true);
  await act(button(/^확정/));
  const ready=page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)');
  await ready.waitFor({timeout:35000});
  // Start from a controlled endgame while using the real turn and settlement path.
  await page.evaluate(key=>{
    const save=JSON.parse(localStorage.getItem(key));
    const opponent=save.pending.checkpoint.state.players[1];opponent.health=1;opponent.deck=[];
    localStorage.setItem(key,JSON.stringify(save));
  },key);
  await game.home();await game.reach();await act(button('초원길 이어하기'));await ready.waitFor();
  await act(button('턴 종료'));
  await act(button('초원길로 돌아가기',page.getByRole('dialog',{name:'대전 결과'})));
  const victory=page.locator('[data-first-victory="2"]');
  await victory.waitFor();
  const won=await game.read();
  assert.deepEqual([won.progress.cleared,won.progress.stage,won.firstWin,won.pending],[2,3,2,undefined]);
  await act(button('카드 보기',victory));await projectionReward(game,victory,true);
  await act(button(/^버려진 야영지로/,victory));
  await map.waitFor();
  const saved=await game.read();
  assert.equal(saved.firstWin,undefined);
  await game.home();await game.reach();
  await act(button('2번 바람의 목초지',map));
  assert.ok(await button('덱 선택',map).isDisabled());
  assert.deepEqual(await game.read(),saved);
  await priestCatalog(game,'mental_glimpse',/^룬홀 오리지널/,'영혼의 투영','일반',2);
  await priestEditor(game,'mental_glimpse','영혼의 투영',true);
});

test('D390 an old pre-clear slot retains Projection through a single migration',{timeout:65000},async t=>{
  const game=await openBrowser(t,false),{page}=game;
  await game.home();await game.seed(1);
  await page.evaluate(key=>{
    const save=JSON.parse(localStorage.getItem(key));save.schema=2;
    localStorage.setItem(key,JSON.stringify(save));
    localStorage.setItem(key+':arrivals','[1]');
  },key);
  await priestCatalog(game,'mental_glimpse',/^룬홀 오리지널/,'영혼의 투영','일반',2);
  await game.home();await game.reach();
  const migrated=await game.read();
  assert.deepEqual([migrated.schema,migrated.progress.cleared,migrated.progress.legacyProjection],[3,0,true]);
  await game.home();await game.reach();
  assert.deepEqual(await game.read(),migrated);
});

for(const mobile of [false,true]){
  test(`D402 opened collection detail explains keywords once and omits an empty glossary — ${mobile?'mobile':'desktop'}`,{timeout:65000},async t=>{
    const game=await openBrowser(t,mobile),{page,button,act}=game;
    for(const [id,name,label] of [['frost_guard','서리 망령','도발'],['ogre','동굴 거인',null]]){
      await game.home();await act(button('카드 도감'));
      const catalog=page.locator('.card-browser'),filter=button('카드 필터',catalog);
      if(await filter.isVisible())await act(filter);
      await page.getByRole('searchbox',{name:'카드 이름 또는 효과 검색'}).fill(name);
      const filters=page.getByRole('dialog',{name:'카드 필터'});
      if(await filters.isVisible())await act(button('닫기',filters));
      const card=catalog.locator(`[data-preview-card="${id}"]`);
      if(mobile)await act(button(`${name} 상세 보기`,catalog));else await act(card);
      const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
      await detail.waitFor();
      const glossary=detail.locator('dl[aria-label="키워드 풀이"]');
      if(label){
        assert.deepEqual(await glossary.locator('dt').allTextContents(),[label]);
        assert.match(await glossary.innerText(),/적은 도발 하수인부터/);
        await game.shot(`d402-detail-${mobile?'mobile':'desktop'}`);
      }else assert.equal(await glossary.count(),0);
      await act(button('닫기',detail));
    }
  });
}

test('D402 battle touch compares current and printed cards with one shared glossary',{timeout:70000},async t=>{
  const game=await openBrowser(t,true),{page,button,act}=game;
  await page.setViewportSize({width:844,height:390});
  await game.home();await game.seed(1);await game.home();await game.reach();await game.choose(false);
  await act(button(/^확정/));
  await page.locator('.battle.phase-playing.my-turn:not(.is-playing-fx)').waitFor({timeout:40000});
  await page.evaluate(key=>{
    const save=JSON.parse(localStorage.getItem(key));
    const state=save.pending.checkpoint.state,m=state.players[0];
    m.board=[{instanceId:'d402-live',cardId:'frost_elemental',enteredOrder:state.nextEntryOrder++,attack:5,health:5,
      maxHealth:5,attacksRemaining:0,summonedTurn:state.turn,frozenThroughTurn:state.turn,keywords:[]}];
    localStorage.setItem(key,JSON.stringify(save));
  },key);
  await game.home();await game.reach();await act(button('초원길 이어하기'));
  const unit=page.locator('[data-preview-minion="d402-live"]');
  await unit.tap({force:true});
  const comparison=page.locator('.battle-card-comparison:visible');
  await comparison.getByRole('region',{name:'현재 상태'}).waitFor();
  await comparison.getByRole('region',{name:'원본 설명'}).waitFor();
  const labels=await comparison.locator('.card-keyword-help dt').allTextContents();
  assert.deepEqual(labels,['전투의 함성','빙결']);
  await game.shot('d402-battle-comparison');
});
