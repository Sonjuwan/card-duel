import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';

test('mobile catalog and deck builder switch between four- and eight-card pages, inline collection details and direct deck editing',{timeout:120000},async t=>{
  const server=createSoloAppServer();
  server.prependListener('request',req=>{if(req.url?.startsWith('/dawn-playtest/'))req.url=req.url.slice('/dawn-playtest'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
  await context.addInitScript(()=>localStorage.setItem('runehall-dawn-playtest:runehall-tutorial-v2',JSON.stringify({version:2,seen:true,started:false,current:0,completed:[],skipped:true,finished:false})));
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/dawn-playtest/');
  await page.getByRole('button',{name:'카드 도감',exact:true}).tap();
  const sizes=[[640,300],[844,390],[1024,768],[1366,768]];
  mkdirSync('ui-evidence',{recursive:true});
  async function checkWorkspace(mode,width,height){
    await page.locator('.game-toast').waitFor({state:'detached'});
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const geometry=await page.evaluate(mode=>{
      const workspace=document.querySelector(mode==='catalog'?'.integrated-browser':'.deck-builder');
      const book=workspace.querySelector('.collection-book');
      const box=el=>el.getBoundingClientRect();
      const rect=el=>box(el).toJSON();
      const visible=(el,hitTest=true)=>{
        const b=box(el);
        if(b.width<1||b.height<1||b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)return false;
        for(let p=el;p;p=p.parentElement){
          const style=getComputedStyle(p);
          if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)return false;
          if(p===el)continue;
          const r=box(p);
          if(/hidden|clip|auto|scroll/.test(style.overflowX)&&(b.left<r.left-1||b.right>r.right+1))return false;
          if(/hidden|clip|auto|scroll/.test(style.overflowY)&&(b.top<r.top-1||b.bottom>r.bottom+1))return false;
        }
        if(!hitTest)return true;
        const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return !!top&&el.contains(top);
      };
      const cards=[...book.querySelectorAll('.battle-card')],tabs=[...workspace.querySelectorAll('.book-class-tabs button')],edges=[...workspace.querySelectorAll('.book-edge')];
      const settings=document.querySelector('.lobby-settings-entry>button'),home=document.querySelector('.floating-home>button');
      const toolbar=workspace.querySelector('.collection-toolbar'),buttons=[...toolbar.querySelectorAll(':scope>button')];
      const back=document.querySelector('.preview-deck-back');
      const left=[settings,...buttons].filter(Boolean),right=mode==='builder'?[back]:[home];
      const row=left.concat(right);
      const overlap=row.some((a,i)=>row.slice(i+1).some(b=>{const x=box(a),y=box(b);return x.left<y.right-.5&&x.right>y.left+.5&&x.top<y.bottom-.5&&x.bottom>y.top+.5;}));
      const badges=[...book.querySelectorAll('.collection-copy-badge')];
      const badBadges=badges.filter(badge=>{
        const r=box(badge),c=box(badge.parentElement.querySelector('.battle-card'));
        return !/^\d+(?:\/\d+)?$/.test(badge.textContent)||!r.width||r.right>innerWidth||r.bottom>innerHeight||
          (r.left<c.right-1&&r.right>c.left+1&&r.top<c.bottom-1&&r.bottom>c.top+1);
      }).map(badge=>badge.textContent);
      const status=workspace.querySelector('.book-page-status');
      const badMana=cards.map((c,i)=>{const mana=c.querySelector('.card-mana'),m=box(mana),b=box(c);return m.left<b.left-.5||m.top<b.top-.5||m.right>b.right+.5||m.bottom>b.bottom+.5||!visible(mana,false)?i:null;}).filter(i=>i!==null);
      const save=workspace.querySelector('.deck-save-primary');
      let saveTextFits=true;
      if(save?.getBoundingClientRect().width){const range=document.createRange();range.selectNodeContents(save);const t=range.getBoundingClientRect(),b=box(save);saveTextFits=t.left>=b.left&&t.right<=b.right&&t.top>=b.top&&t.bottom<=b.bottom&&Math.abs((t.left+t.right-b.left-b.right)/2)<3;}
      return {artShares:cards.map(card=>{
        const art=box(card.querySelector('.card-art')).height;
        return art/(art+box(card.querySelector('.card-copy')).height);
      }),rarities:cards.every(card=>card.querySelector('.card-name')?.dataset.rarity&&!card.querySelector('.rarity-gem')),
        lines:cards.map(card=>getComputedStyle(card.querySelector('.card-copy')).webkitLineClamp),fullDescriptions:cards.every(card=>{
        const copy=card.querySelector('.card-copy');
        return getComputedStyle(copy).display!=='none'&&getComputedStyle(copy).visibility==='visible'&&copy.getBoundingClientRect().height>0;
      }),badBadges,badgeCount:badges.length,badMana,pageStatusVisible:visible(status),saveTextFits,count:cards.length,book:rect(book),workspace:rect(workspace),cardRects:cards.map(rect),badCards:cards.map((c,i)=>visible(c)?null:i).filter(i=>i!==null),badTabs:tabs.filter(t=>!visible(t)).map(t=>t.textContent),badEdges:edges.filter(t=>!visible(t)).map(t=>t.textContent),badControls:row.filter(t=>!visible(t)).map(t=>t.textContent),controls:row.map(rect),overlap,toolbarAbove:row.every(el=>cards.every(card=>{const r=box(el),b=box(card);return r.bottom<=b.top+1||r.top>=b.bottom-1||r.right<=b.left+1||r.left>=b.right-1;})),order:(innerHeight<=540||left.every((el,i)=>!i||box(left[i-1]).right<=box(el).left+.5))&&right.every((el,i)=>!i||box(right[i-1]).right<=box(el).left+.5),duplicateCount:!!toolbar.querySelector(':scope>strong'),documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight};
    },mode);
    const msg=JSON.stringify({mode,width,height,...geometry});
    await page.screenshot({path:'ui-evidence/'+mode+'-'+width+'x'+height+'.png'});
    assert.equal(geometry.fullDescriptions,true,msg);
    assert.ok(geometry.artShares.every(share=>share>=.65&&share<=.74),msg);
    assert.ok(geometry.lines.every(lines=>lines==='3'),msg);
    assert.equal(geometry.rarities,true,msg);
    const expected=height<=540?4:8;
    assert.deepEqual(geometry.badBadges,[],msg);assert.equal(geometry.badgeCount,expected,msg);
    assert.equal(geometry.count,expected,msg);assert.ok(geometry.book.height>100,msg);
    assert.ok(Math.max(...geometry.cardRects.map(r=>r.width))-Math.min(...geometry.cardRects.map(r=>r.width))<2,msg);
    assert.ok(geometry.cardRects.every(r=>r.height/r.width>1.5&&r.height/r.width<1.6),msg);
    assert.deepEqual(geometry.badMana,[],msg);assert.equal(geometry.pageStatusVisible,true,msg);assert.equal(geometry.saveTextFits,true,msg);
    assert.deepEqual(geometry.badCards,[],msg);assert.deepEqual(geometry.badTabs,[],msg);assert.deepEqual(geometry.badEdges,[],msg);assert.deepEqual(geometry.badControls,[],msg);
    assert.equal(geometry.overlap,false,msg);assert.equal(geometry.toolbarAbove,true,msg);assert.equal(geometry.order,true,msg);assert.equal(geometry.duplicateCount,false,msg);
    assert.ok(geometry.documentWidth<=width+2&&geometry.documentHeight<=height+2,msg);
  }
  const catalog=page.locator('.integrated-browser'),cards=catalog.locator('.collection-book .battle-card');
  await cards.first().waitFor();
  assert.equal(await catalog.locator('.collection-book').getAttribute('data-book-size'),'4');
  for(const [width,height] of sizes)await checkWorkspace('catalog',width,height);
  await page.setViewportSize({width:844,height:390});
  await catalog.getByRole('button',{name:'카드 필터',exact:true}).tap();
  const filters=page.getByRole('dialog',{name:'카드 필터',exact:true});
  await filters.getByRole('searchbox',{name:'카드 이름 또는 효과 검색'}).fill('대조 대상 없음');
  await filters.getByRole('button',{name:'닫기',exact:true}).tap();
  await catalog.getByText('검색 결과가 없습니다.',{exact:false}).waitFor();
  await catalog.getByRole('button',{name:'카드 필터',exact:true}).tap();
  await filters.getByRole('button',{name:'필터 초기화',exact:true}).tap();
  await filters.getByRole('button',{name:'닫기',exact:true}).tap();
  assert.equal(await catalog.locator('.catalog-inline-filters').isVisible(),false);
  await page.setViewportSize({width:1024,height:768});
  assert.equal(await catalog.locator('.catalog-inline-filters').isVisible(),true);
  await page.setViewportSize({width:844,height:390});
  await cards.first().tap({force:true});
  const detail=page.getByRole('dialog',{name:'카드 확대 상세'});
  assert.equal(await detail.count(),0);
  assert.ok(await cards.first().locator('.card-copy').isVisible());
  await page.getByRole('button',{name:'뒤로',exact:true}).tap();
  await page.getByRole('button',{name:'덱 편집',exact:true}).tap();
  await page.getByRole('button',{name:'새 덱 만들기',exact:true}).tap();
  await page.getByRole('button',{name:'전사',exact:true}).tap();
  const builder=page.locator('.deck-builder'),count=builder.locator('.deck-live-count');
  await count.waitFor({state:'attached'});
  assert.equal(await count.textContent(),'0/30');
  const card=builder.locator('.collection-book .battle-card').first();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await card.tap();
  const flying=page.locator('.deck-motion-ghost');
  await flying.waitFor();
  await flying.waitFor({state:'detached'});
  assert.equal(await count.textContent(),'1/30');
  assert.equal(await detail.count(),0);
  await card.tap();await card.tap();
  assert.equal(await count.textContent(),'2/30','the copy limit applies to consecutive taps');
  await detail.waitFor();
  await detail.getByRole('button',{name:'닫기',exact:true}).tap();
  await builder.getByRole('button',{name:'공용',exact:true}).tap();
  await builder.locator('.deck-inspect-row').first().tap();
  assert.equal(await builder.locator('.deck-card-located').count(),1);
  assert.equal(await count.textContent(),'2/30','locating a card does not change the deck');
  await builder.locator('.deck-remove').first().tap();
  await flying.first().waitFor();
  await flying.first().waitFor({state:'detached'});
  assert.equal(await count.textContent(),'1/30');
  await card.tap();
  assert.equal(await count.textContent(),'2/30');
  await page.emulateMedia({reducedMotion:'reduce'});
  const locatedId=await card.getAttribute('data-preview-card');
  await page.setViewportSize({width:1366,height:768});
  assert.equal(await builder.locator(`[data-preview-card="${locatedId}"]`).count(),1);
  await page.setViewportSize({width:844,height:390});
  for(const [width,height] of sizes){
    await checkWorkspace('builder',width,height);
    if(height<=540)continue;
    const forward=builder.getByRole('button',{name:'다음 페이지',exact:true});
    const back=builder.getByRole('button',{name:'이전 페이지',exact:true});
    const initial=await card.getAttribute('data-preview-card');
    await forward.tap();
    assert.notEqual(await card.getAttribute('data-preview-card'),initial);
    const before=await count.textContent();
    const added=await card.getAttribute('data-preview-card');
    await card.tap();
    await builder.locator(`[data-deck-card="${added}"] .deck-remove`).tap();
    assert.equal(await count.textContent(),before);
    await back.tap();
    assert.equal(await card.getAttribute('data-preview-card'),initial);
  }
  await page.setViewportSize({width:844,height:390});
  const tabs=builder.locator('.book-class-tabs button');
  const next=builder.getByRole('button',{name:'다음 페이지',exact:true}),previous=builder.getByRole('button',{name:'이전 페이지',exact:true});
  await tabs.first().tap();
  assert.ok(await previous.isDisabled());
  for(let i=0;i<60&&await tabs.first().getAttribute('aria-pressed')==='true';i++)await next.evaluate(button=>button.click());
  assert.equal(await tabs.last().getAttribute('aria-pressed'),'true','class last page crosses into neutral');
  await previous.tap();assert.equal(await tabs.first().getAttribute('aria-pressed'),'true','neutral first page returns to class last');
  async function checkLastPage(workspace){
    const forward=workspace.getByRole('button',{name:'다음 페이지',exact:true});
    for(let index=0;index<150&&!await forward.isDisabled();index++){
      await forward.evaluate(button=>button.click());
    }
    assert.ok(await forward.isDisabled());
    const occupied=await workspace.locator('.collection-item:not(.collection-empty-slot)').count();
    const empty=await workspace.locator('.collection-empty-slot').count();
    assert.ok(occupied>0);
    assert.equal(occupied+empty,4);
  }
  await checkLastPage(builder);
  await page.getByRole('button',{name:'← 덱 목록',exact:true}).tap();
  await page.getByRole('button',{name:'뒤로',exact:true}).tap();
  await page.getByRole('button',{name:'기타',exact:true}).tap();
  await page.getByRole('button',{name:'AI 테스트',exact:true}).tap();
  await page.locator('.preview-mode-choices').getByRole('button',{name:'AI 테스트',exact:true}).tap();
  await page.getByRole('button',{name:'시험 덱 구성',exact:true}).tap();
  await page.getByRole('button',{name:'새 덱 만들기',exact:true}).tap();
  await page.getByRole('button',{name:'전사',exact:true}).tap();
  const samples=[
    ['twin_cleave','회전베기'],
    ['charge_officer','전쟁노래 사령관'],
    ['tinkmaster_overspark','수석땜장이 오버스파크'],
    ['ragnaros','불의 군주 라그나로스'],
  ];
  async function findCard(workspace,id,name){
    await workspace.getByRole('button',{name:'카드 필터',exact:true}).tap();
    await filters.getByRole('searchbox').fill(name);
    await filters.getByRole('button',{name:'닫기',exact:true}).tap();
    const result=workspace.locator(`.collection-item:has(>.battle-card[data-preview-card="${id}"])`);
    await result.waitFor();
    return result;
  }
  async function readSample(workspace,id,name){
    const item=await findCard(workspace,id,name);
    const face=item.locator('.battle-card');
    const geometry=await face.evaluate(card=>Object.fromEntries(['name','copy'].map(part=>{
      const node=card.querySelector('.card-'+part);
      return [part,{height:node.clientHeight,scroll:node.scrollHeight,width:node.clientWidth,scrollWidth:node.scrollWidth,text:node.textContent.trim()}];
    })));
    assert.equal(geometry.name.text,name);
    assert.ok(geometry.name.scroll<=geometry.name.height+1&&geometry.name.scrollWidth<=geometry.name.width+1,JSON.stringify(geometry));
    if(id==='twin_cleave'||id==='charge_officer')assert.ok(geometry.copy.scroll<=geometry.copy.height+1,JSON.stringify(geometry));
    await item.getByRole('button',{name:name+' 상세 보기',exact:true}).tap();
    await detail.waitFor();
    assert.equal((await detail.locator('.collection-detail-card .card-copy').textContent()).trim(),geometry.copy.text);
    assert.ok(await detail.locator('.card-inspector p').isVisible());
    await detail.getByRole('button',{name:'닫기',exact:true}).tap();
    return item;
  }
  for(const [width,height] of [[640,300],[844,390]]){
    await page.setViewportSize({width,height});
    for(const [id,name] of samples){
      const before=await count.textContent();
      await readSample(builder,id,name);
      assert.equal(await count.textContent(),before);
    }
  }
  const legend=await findCard(builder,'ragnaros','불의 군주 라그나로스');
  const legendFace=legend.locator('.battle-card');
  const beforeLegend=Number((await count.textContent()).split('/')[0]);
  await legendFace.tap();
  assert.equal(await count.textContent(),`${beforeLegend+1}/30`);
  await legendFace.tap();
  await detail.waitFor();
  assert.equal(await count.textContent(),`${beforeLegend+1}/30`);
  await detail.getByRole('button',{name:'닫기',exact:true}).tap();
  await builder.locator('[data-deck-card="ragnaros"] .deck-remove').tap();
  await legendFace.tap();
  assert.equal(await count.textContent(),`${beforeLegend+1}/30`);
  await builder.getByRole('button',{name:'카드 필터',exact:true}).tap();
  await filters.getByRole('button',{name:'필터 초기화',exact:true}).tap();
  await filters.getByRole('button',{name:'닫기',exact:true}).tap();
  await page.getByRole('button',{name:'← 덱 목록',exact:true}).tap();
  await page.getByRole('button',{name:'뒤로',exact:true}).tap();
  await page.getByRole('button',{name:'카드 도감',exact:true}).tap();
  await catalog.getByRole('button',{name:'공용',exact:true}).tap();
  await checkLastPage(catalog);
  await catalog.getByRole('button',{name:'카드 필터',exact:true}).tap();
  await filters.getByRole('button',{name:'필터 초기화',exact:true}).tap();
  await filters.getByRole('button',{name:'닫기',exact:true}).tap();
  for(const [width,height] of [[640,300],[844,390]]){
    await page.setViewportSize({width,height});
    for(const [id,name] of samples)await readSample(catalog,id,name);
  }
  assert.deepEqual(errors,[]);
});
