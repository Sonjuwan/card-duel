import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import design from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};

const output=process.env.WAYRUNE_AUDIO_EVIDENCE;
const oldPackage=process.env.CARD_DUEL_PREVIOUS_RELEASE_DIR;
const packagePath=process.env.CARD_DUEL_SOLO_APP_DIST_DIR;

async function install(t,dir){
  const server=createSoloAppServer(dir);
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  return `http://127.0.0.1:${server.address().port}/ui-preview/`;
}

async function listen(browser,url,region,baseline){
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  try{
    await context.addInitScript(()=>{
      const create=AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor=function(){
        const node=create.call(this);
        const monitor=this.createMediaStreamDestination();
        node.connect(monitor);
        window.beginJourneyCapture=()=>{
          const chunks=[];
          const recorder=new MediaRecorder(monitor.stream,{mimeType:'audio/webm;codecs=opus'});
          recorder.ondataavailable=event=>chunks.push(event.data);
          recorder.start();
          return ()=>new Promise(resolve=>{
            recorder.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())));
            recorder.stop();
          });
        };
        return node;
      };
      const start=AudioBufferSourceNode.prototype.start;
      window.journeyEffects=0;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration)window.journeyEffects++;
        return start.apply(this,args);
      };
      const startTone=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...args){
        window.journeyEffects++;
        return startTone.apply(this,args);
      };
    });
    const page=await context.newPage();
    page.setDefaultTimeout(25000);
    const b=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await b('모험').tap();
    await b(baseline?'기본판':/^기본판 오리지널 수집/).tap();
    const tile=page.locator('.regional-grid button').filter({hasText:region.name});
    const art=baseline?null:await tile.locator('img').getAttribute('src');
    await tile.tap();
    if(baseline){await b('지역 탐색').tap();await b('전투 시작').waitFor();}
    else{await b('게임 시작').tap();await b('기본 덱').tap();await b('마법사').tap();await b('시작').waitFor();}
    const startTime=await page.waitForFunction(()=>document.querySelector('audio[data-chapter-music="main"]')?.currentTime>.3);
    await startTime.dispose();
    await page.evaluate(()=>{
      window.journeyEffects=0;
      window.captureStop=window.beginJourneyCapture();
      window.overlap=false;
      window.capturePoll=setInterval(()=>{
        const playing=[...document.querySelectorAll('audio')].filter(a=>!a.paused&&!a.ended&&a.currentTime>0);
        if(playing.length===2)window.overlap=true;
      },15);
    });
    await page.waitForTimeout(1000);
    await b(baseline?'전투 시작':'시작').tap();
    const board=page.locator('.battle');
    await board.waitFor();
    const target='stage-'+String(region.musicCandidate.sourceStage).padStart(2,'0');
    await page.waitForFunction(id=>[...document.querySelectorAll('audio')].some(a=>a.dataset.chapterMusic===id&&!a.paused&&a.currentTime>.1),target);
    if(!baseline){
      assert.equal(await board.getAttribute('data-regional-board'),region.regionId);
      assert.equal(await board.evaluate(b=>b.style.getPropertyValue('--regional-landscape')),`url("${art}")`);
      assert.match(await board.evaluate(b=>b.style.getPropertyValue('--regional-board')), /^url\("data:image\/webp;base64,/);
      await b('첫 손패 고르기').tap();
    }
    await b(/^확정/).tap();
    await page.locator('.battle.phase-playing.my-turn').waitFor();
    await b('턴 종료').tap();
    await page.waitForFunction(()=>window.journeyEffects>0,undefined,{timeout:16000});
    await page.waitForTimeout(3400);
    const measured=await page.evaluate(async()=>{
      clearInterval(window.capturePoll);
      return {audio:await window.captureStop(),overlap:window.overlap,effects:window.journeyEffects};
    });
    assert.equal(measured.overlap,!baseline);
    assert.ok(measured.effects>0);
    if(output){
      await mkdir(output,{recursive:true});
      await writeFile(`${output}/${baseline?'previous-':''}${region.regionId}.webm`,Buffer.from(measured.audio));
    }
    return {region:region.regionId,track:target,overlap:measured.overlap,effectSources:measured.effects};
  }finally{
    await context.close();
  }
}

test('D419 nine region boards and battle mixes, with the previous Skye → Sunset cut as reference',{timeout:240000},async t=>{
  const url=await install(t,packagePath);
  const previousUrl=oldPackage?await install(t,oldPackage):null;
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const rows=[];
  if(previousUrl)rows.push(await listen(browser,previousUrl,design.regions[0],true));
  for(let index=0;index<design.regions.length;index+=3){
    rows.push(...await Promise.all(design.regions.slice(index,index+3).map(region=>listen(browser,url,region,false))));
  }
  for(const row of rows)t.diagnostic(JSON.stringify(row));
});
