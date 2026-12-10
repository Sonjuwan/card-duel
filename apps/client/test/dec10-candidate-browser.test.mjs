import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import details from '../../../data/designs/dec10-base/presentation.json' with {type:'json'};

test('Dec 10 isolated build shows nine regions, approved alias and an actual encounter',{timeout:100000},async t=>{
  const server=createSoloAppServer(process.env.CARD_DUEL_SOLO_APP_DIST_DIR);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close();});
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const url='http://127.0.0.1:'+server.address().port+'/';
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'지역 조우 검증'}).waitFor();
  const nav=page.getByRole('navigation',{name:'지역 선택'});
  assert.equal(await nav.getByRole('button').count(),9);
  for(const name of ['산악 교역로','잊힌 교역로']){
    const region=details.regions.find(item=>item.name===name);
    await nav.getByRole('button',{name,exact:true}).tap();
    const selected=details.cards.find(card=>card.regionId===region.regionId&&card.searchAliases.length);
    await page.getByRole('searchbox',{name:'목표 카드'}).fill(selected.searchAliases[0]);
    const choice=page.locator('[data-encounter]').filter({has:page.getByRole('button',{name:selected.displayName+' 조우',exact:true})});
    await choice.waitFor();
    assert.equal(await choice.locator('[data-preview-card]').getAttribute('data-preview-card'),selected.id);
    await choice.getByRole('button',{name:selected.displayName+' 조우',exact:true}).tap();
    await page.getByRole('heading',{name:'첫 손패를 선택하세요'}).waitFor();
    await page.getByRole('button',{name:/^확정/}).tap();
    await page.locator('.battle.phase-playing').waitFor();
    await page.waitForFunction(()=>{const audio=document.querySelector('audio[data-chapter-music]');return audio&&!audio.paused&&audio.currentTime>0;});
    t.diagnostic(name+' · '+selected.displayName+' · '+await page.locator('audio[data-chapter-music]').getAttribute('data-chapter-music'));
    await page.goto(url,{waitUntil:'domcontentloaded'});
  }
  assert.deepEqual(errors,[]);
});
