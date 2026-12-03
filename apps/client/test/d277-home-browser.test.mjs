import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {test} from 'node:test';
import {chromium} from 'playwright';
import packageMetadata from '../../../package.json' with {type:'json'};
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

const publishedUrl=process.env.WAYRUNE_D277_URL;
const approvedHash='d8fed7b3bae66e0c58bf760bb70a4433865260a345853cfadf431ebd3d213faf';

test('D277 · published dawn artwork and Play control on the initial screen and offline',{timeout:180000},async t=>{
  const server=publishedUrl?null:createSoloAppServer();
  if(server){
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const address=publishedUrl??'http://127.0.0.1:'+server.address().port+'/ui-preview/';
  const ignoreHTTPSErrors=process.env.WAYRUNE_BROWSER_IGNORE_CERTIFICATE==='1';
  const browser=await chromium.launch({
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,
    args:ignoreHTTPSErrors?['--ignore-certificate-errors']:[],
  });
  t.after(()=>browser.close());
  for(const [width,height] of [[1280,800],[640,300],[768,355],[844,390]])await t.test(`${width}×${height}`,async t=>{
    const mobile=width<1000;
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,
      isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',ignoreHTTPSErrors});
    t.after(()=>context.close());
    const page=await context.newPage();
    page.setDefaultTimeout(22000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const play=page.getByRole('button',{name:'플레이',exact:true});
    async function verifyHome(){
      await page.goto(address,{waitUntil:'domcontentloaded'});
      await play.waitFor();
      const picture=page.locator('.rh-live-backdrop[data-home-world="dawn-crossroads"] img');
      const current=await picture.evaluate(async img=>{await img.decode();return img.currentSrc;});
      assert.match(current,/^data:image\/png;base64,/);
      assert.equal(createHash('sha256').update(Buffer.from(current.split(',')[1],'base64')).digest('hex'),approvedHash);
      const layout=await play.evaluate(button=>{
        const image=document.querySelector('.rh-live-backdrop[data-home-world="dawn-crossroads"] img');
        const picture=image.getBoundingClientRect(),control=button.getBoundingClientRect();
        const x=control.left+control.width/2,y=control.top+control.height/2;
        // Refer to the blue ridge, east horizon and fork in the approved painting.
        const landmarks=[[.4,.38],[.87,.36],[.50,.74]].map(([cx,cy])=>
          [Math.round(picture.left+cx*picture.width),Math.round(picture.top+cy*picture.height)]);
        return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,game:document.querySelector('meta[name="card-duel-build"]').content,
          artwork:[image.naturalWidth,image.naturalHeight],play:[x,y],hit:button.contains(document.elementFromPoint(x,y)),landmarks};
      });
      assert.deepEqual([layout.width,layout.height,layout.dpr,layout.game],[width,height,mobile?2:1,packageMetadata.version]);
      assert.deepEqual(layout.artwork,[1672,941]);
      assert.ok(layout.hit&&Math.abs(layout.play[0]-width/2)<8);
      assert.ok(layout.landmarks.every(([x,y])=>x>=0&&x<width&&y>=0&&y<height));
      assert.deepEqual(errors,[]);
      return layout;
    }
    const layout=await verifyHome();
    t.diagnostic(JSON.stringify(layout));
    if(process.env.WAYRUNE_D277_CAPTURES)await page.screenshot({
      path:join(process.env.WAYRUNE_D277_CAPTURES,`home-${width}x${height}.jpg`),quality:92,
    });
    if(width===768){
      await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:70000});
      assert.equal(await page.evaluate(()=>navigator.serviceWorker.getRegistration(location.href).then(r=>r.scope)),address);
      await context.setOffline(true);
      await verifyHome();
      await play.tap();
    }else if(mobile)await play.tap();
    else await play.click();
    await page.getByRole('button',{name:'모험',exact:true}).waitFor();
  });
});
