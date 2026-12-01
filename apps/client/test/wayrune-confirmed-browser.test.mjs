import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import pirate from '../../../data/playtests/d112-pirate-playtest.json' with {type:'json'};
import landscapes from '../src/dawn-landscapes.json' with {type:'json'};

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const inlineHash=value=>{
  const match=value.match(/data:image\/webp;base64,([^"')]+)/);
  assert.ok(match,'expected inline WebP');
  return hash(Buffer.from(match[1],'base64'));
};
const evidence=process.env.WAYRUNE_EVIDENCE_DIR;
if(evidence)mkdirSync(evidence,{recursive:true});

test('the published stylesheet maps every active pirate card and token to its dedicated source',async()=>{
  const css=process.env.WAYRUNE_CANDIDATE_URL
    ?await (await fetch(new URL('game.css',process.env.WAYRUNE_CANDIDATE_URL))).text()
    :readFileSync('dist/solo-app/game.css','utf8');
  const cards=[...pirate.cards,...pirate.tokens];
  assert.equal(cards.length,28);
  for(const {id} of cards){
    const rule=css.match(new RegExp('\\[data-card-art-id=["\']?'+id+'["\']?\\]\\s*>\\s*\\.painted-art\\s*\\{([^}]+)'));
    assert.ok(rule,id);
    assert.equal(inlineHash(rule[1]),hash(readFileSync('apps/client/src/assets/pirate-card-art/'+id+'.webp')),id);
  }
});

test('adventure chapters, stage art and Pirate details at desktop and mobile sizes',{timeout:230000},async t=>{
  const server=process.env.WAYRUNE_CANDIDATE_URL?null:createSoloAppServer();
  if(server){
    server.prependListener('request',request=>{request.url=request.url.replace(/^\/dawn-playtest(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
  }
  const url=process.env.WAYRUNE_CANDIDATE_URL??('http://127.0.0.1:'+server.address().port+'/dawn-playtest/');
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  for(const [width,height,touch] of [[640,300,true],[844,390,true],[1280,800,false]])await t.test(width+'×'+height,async t=>{
    const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce',ignoreHTTPSErrors:true});
    t.after(()=>context.close());
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const btn=(name,root=page)=>root.getByRole('button',{name,exact:true});
    const activate=target=>touch?target.tap():target.click();
    const adventure=async()=>{await activate(btn('플레이'));await activate(btn('모험'));};
    const screenshot=async id=>{if(evidence)await page.screenshot({path:evidence+'/'+id+'-'+width+'.png'});};
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
    await activate(btn('설정'));
    assert.equal(await page.getByRole('button',{name:/튜토리얼 (이어하기|다시 하기)/}).count(),0);
    await page.getByRole('dialog',{name:'설정'}).getByRole('button',{name:'닫기',exact:true}).click();
    await adventure();
    const selector=page.getByRole('region',{name:'모험 챕터 선택'});
    assert.equal(await btn('미정 확장팩 · 잠김',selector).isDisabled(),true);
    await screenshot('chapter-picker');
    await activate(btn('여명의 길목',selector));
    const map=page.getByRole('region',{name:'모험 · 여명의 길목'});
    await map.waitFor();
    const scene=map.locator('.prairie-landscape img');
    await scene.waitFor();
    assert.equal(inlineHash(await scene.getAttribute('src')),landscapes.scenes[1].sha256);
    await activate(btn('2번 바람의 목초지',map));
    assert.match(await map.locator('aside h3').textContent(),/바람의 목초지/);
    assert.equal(inlineHash(await scene.getAttribute('src')),landscapes.scenes[2].sha256);
    await activate(btn('챕터 선택',map));
    const modal=page.getByRole('dialog',{name:'모험 챕터 선택'});
    await activate(btn('뒤로',modal));
    assert.match(await map.locator('aside h3').textContent(),/바람의 목초지/);
    await screenshot('stage-landscape');
    await page.reload();
    await adventure();
    await map.waitFor();
    assert.equal(await selector.count(),0);
    await activate(btn('챕터 선택',map));
    await activate(btn('튜토리얼',modal));
    const tutorial=page.getByRole('region',{name:'튜토리얼 모험 지도'});
    await tutorial.waitFor();
    assert.equal(await tutorial.locator('ol li button').count(),5);
    await activate(btn('챕터 선택',tutorial));
    await page.getByRole('region',{name:'모험 챕터 선택'}).waitFor();
    await page.reload();
    await adventure();
    await tutorial.waitFor();
    await activate(btn('메인 화면',tutorial));
    await activate(page.getByRole('button',{name:'뒤로',exact:true}));
    await activate(btn('카드 도감'));
    await activate(btn('해적',page.getByRole('navigation',{name:'카드 직업'})));
    await page.locator('.collection-book .battle-card').first().waitFor({timeout:25000});
    const card=page.locator('[data-preview-card="pirate_trial_boarding_crew"]');
    while(!await card.count()){
      const next=btn('다음 페이지');
      assert.equal(await next.isEnabled(),true);
      await activate(next);
    }
    const expected=hash(readFileSync('apps/client/src/assets/pirate-card-art/pirate_trial_boarding_crew.webp'));
    const current=async root=>inlineHash(await root.locator('.painted-art').first().evaluate(node=>getComputedStyle(node).backgroundImage));
    assert.equal(await current(card),expected);
    await activate(touch?btn('승선조 상세 보기'):card);
    const details=page.getByRole('dialog',{name:'카드 확대 상세'});
    await details.waitFor();
    assert.equal(await current(details),expected);
    assert.match(await details.textContent(),/선원/);
    assert.match(await details.textContent(),/해적/);
    await screenshot('pirate-card-detail');
  });
});
