import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {chooseBasicDeck} from './deck-selection-browser.ts';

test('mobile hand keeps its size, visible costs and independent mana with zero to ten cards',{timeout:60000},async t=>{
  const server=createSoloAppServer(process.env.RUNEHALL_HAND_APP_DIR||undefined);
  server.prependListener('request',r=>{if(r.url.startsWith('/ui-preview/'))r.url=r.url.slice('/ui-preview'.length);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8500);
  const baseline=process.env.RUNEHALL_HAND_BASELINE==='1';
  await page.addInitScript(()=>{
    const WorkerBase=window.Worker;
    window.Worker=class extends WorkerBase{
      set onmessage(handler){
        super.onmessage=handler?event=>{
          const message=event.data;
          if(message?.type==='view'&&message.view.state?.phase==='playing'){
            if(window.setHandFixture)return;
            let revision=message.view.state.revision;
            window.setHandFixture=(count,mana=7,maxMana=10,lockedMana=0,pendingOverload=0)=>{
              const fixture=structuredClone(message),state=fixture.view.state;
              state.revision=++revision;
              state.activePlayer=fixture.view.seat;
              state.opponent.handCount=count;
              Object.assign(state.opponent,{heroClass:'mage',mana:3,maxMana:5});
              Object.assign(state.self,{mana,maxMana,lockedMana,pendingOverload});
              state.self.handCount=count;
              const cards=['wolf','fatal_finish','iron_axe','grommash_hellscream','wolf','fatal_finish','wolf','iron_axe','wolf','wolf'];
              state.self.hand=Array.from({length:count},(_,i)=>({instanceId:'fixture-'+i,cardId:cards[i]}));
              for(const [which,side] of [['ally',state.self],['enemy',state.opponent]]){
                side.board=Array.from({length:7},(_,i)=>({cardId:'wolf',instanceId:which+i,attack:3,health:2,maxHealth:2,keywords:[],attacksRemaining:1}));
              }
              fixture.view.animation=undefined;
              handler.call(this,new MessageEvent('message',{data:fixture}));
            };
          }
          handler.call(this,event);
        }:null;
      }
    };
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/ui-preview/');
  await page.getByRole('button',{name:'대전',exact:true}).click();
  await chooseBasicDeck(page,'전사');
  await page.getByRole('button',{name:'선택한 덱으로 대전 시작'}).click();
  await page.locator('.mulligan-confirm').click();
  await page.waitForFunction(()=>typeof window.setHandFixture==='function');
  mkdirSync('ui-evidence',{recursive:true});
  if(!baseline){
    await page.evaluate(()=>window.setHandFixture(3));
    const folded=page.locator('.folded-hand[aria-expanded=false]');
    const thumbnail=folded.locator('.compact-hand-thumbnail.faction-warrior').first();
    await thumbnail.waitFor();
    const frame=locator=>locator.evaluate(el=>{
      const style=getComputedStyle(el,'::before');
      return {sides:['Top','Right','Bottom','Left'].map(side=>parseFloat(style['padding'+side])),
        texture:style.backgroundImage.includes('data:'),blend:style.backgroundBlendMode};
    });
    assert.deepEqual(await frame(thumbnail),{sides:[2.4,2.4,2.4,2.4],texture:true,blend:'soft-light, normal'});
    assert.equal((await frame(folded.locator('.compact-hand-thumbnail.faction-neutral').first())).texture,false);
    await page.screenshot({path:'ui-evidence/material-folded-phone.png'});
    await folded.tap();
    const opened=page.locator('.own-hand[data-hand-open=true]');
    const classCard=opened.locator('.battle-card.faction-warrior').first();
    await classCard.waitFor();
    const rim=await frame(classCard);
    assert.ok(rim.texture&&rim.sides[0]>=3.6&&rim.sides.every(side=>side===rim.sides[0]));
    assert.equal((await frame(opened.locator('.battle-card.faction-neutral').first())).texture,false);
    await page.screenshot({path:'ui-evidence/material-expanded-phone.png'});
  }
  for(const [width,height] of [[568,320],[640,360],[844,390],[932,430]]){
    await page.setViewportSize({width,height});
    const open=page.locator('.folded-hand[aria-expanded=true]');
    if(await open.count())await open.tap();
    let first;
    for(let count=0;count<=10;count++){
      await page.evaluate(n=>window.setHandFixture(n),count);
      await page.locator('.battle-hand[data-count="'+count+'"]').waitFor({state:'attached'});
      if(!count){
        const folded=page.locator('.folded-hand[aria-expanded=false]');
        await folded.waitFor();
        assert.equal(await page.locator('.battle-hand').isVisible(),false);
        continue;
      }
      if(count===1){
        const folded=page.locator('.folded-hand[aria-expanded=false]');
        assert.equal(await folded.locator('.compact-hand-thumbnail .painted-art').count(),1);
        assert.equal(await page.locator('.own-mana .mana-crystals').isVisible(),false);
        await page.screenshot({path:'ui-evidence/hand-folded-'+width+'.png'});
        if(!baseline){
          const symmetry=await page.evaluate(()=>{
            const get=s=>document.querySelector(s);
            const rect=s=>get(s).getBoundingClientRect().toJSON();
            const settings=rect('.compact-settings-trigger');
            const countText=get('.hidden-hand .compact-hand-count').textContent;
            const own=get('.folded-hand>b');
            return {board:rect('.battle-arena'),settings,countText,ownCount:own.textContent+JSON.parse(getComputedStyle(own,'::after').content),
              foeType:getComputedStyle(get('.hidden-hand .compact-hand-count')).font,
              ownType:getComputedStyle(own).font,
              pairs:[['.arena-field>.hidden-hand','.folded-hand'],['.enemy-mana .mana-display','.own-mana .mana-display'],
                ['.opponent-resources .deck-pile','.arena-right .own-resources .deck-pile']].map(pair=>pair.map(rect)),
              album:[rect('.hidden-hand .card-back-row'),rect('.folded-cards')]};
          });
          assert.equal(symmetry.countText,symmetry.ownCount);
          assert.equal(symmetry.foeType,symmetry.ownType);
          for(const [upper,lower] of symmetry.pairs){
            assert.ok(Math.abs(upper.width-lower.width)<.1&&Math.abs(upper.height-lower.height)<.1&&Math.abs(upper.x-lower.x)<.1,JSON.stringify({width,upper,lower}));
            assert.ok(Math.abs(upper.top+lower.bottom-symmetry.board.top-symmetry.board.bottom)<1.5,JSON.stringify({width,upper,lower,board:symmetry.board}));
          }
          assert.ok(symmetry.pairs[2][0].left>=symmetry.settings.right-.1,JSON.stringify(symmetry));
          assert.deepEqual(symmetry.album.map(r=>[r.width,r.height]),[[28,32],[28,32]]);
        }
        await folded.tap();
      }
      await page.locator('.own-hand[data-hand-open=true] .battle-card').first().waitFor();
      const report=await page.evaluate(()=>{
        const rect=selector=>document.querySelector(selector).getBoundingClientRect();
        const enemy=rect('.enemy-board'),friendly=rect('.friendly-board'),hero=rect('.self-hero-zone');
        const mana=rect('.own-mana'),turn=rect('.end-turn'),deck=rect('.arena-right>.own-resources');
        const gems=getComputedStyle(document.querySelector('.own-mana .mana-crystals'));
        const hand=[...document.querySelectorAll('.battle-hand .battle-card')];
        const cards=hand.map(card=>{
          const box=card.getBoundingClientRect(),badge=card.querySelector('.card-mana').getBoundingClientRect();
          const hit=document.elementFromPoint(badge.x+badge.width*.5,badge.y+badge.height*.5);
          return {width:box.width,height:box.height,left:box.left,right:box.right,top:box.top,bottom:box.bottom,
            hit:hit?.closest('[data-action-source]')===card,compact:!card.querySelector('.card-copy,.card-tribe,.rarity-gem')};
        });
        const overlaps=(a,b)=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5;
        const fieldClear=cards.every(card=>!overlaps(card,enemy)&&!overlaps(card,mana)&&!overlaps(card,turn)&&!overlaps(card,deck));
        const boardClear=[...document.querySelectorAll('.minion-row .battle-minion')].every(unit=>!overlaps(unit.getBoundingClientRect(),turn));
        const foeHand=document.querySelector('.arena-field>.hidden-hand');
        const ownFold=rect('.folded-hand');
        const crystals=[...document.querySelectorAll('.own-mana .mana-crystal')].map(c=>c.getBoundingClientRect());
        return {cards,fieldClear,boardClear,
          crystalLayout:gems.display==='grid'&&new Set(crystals.map(r=>r.x)).size===2&&new Set(crystals.map(r=>r.y)).size===5,
          crystal:[crystals[0].width,crystals[0].height], boxes:[mana,deck,turn,ownFold].map(r=>r.toJSON()),
          separate:!overlaps(mana,deck)&&!overlaps(mana,turn)&&!overlaps(mana,ownFold),
          stableHand:foeHand.getBoundingClientRect().x===ownFold.x,
          overlap:(friendly.bottom-cards[0].top)/friendly.height,
          center:(cards[0].left+cards.at(-1).right)/2,
          full:cards[0].top<hero.top&&cards[0].bottom>hero.bottom-18,
          border:getComputedStyle(document.querySelector('.battle-arena')).borderTopWidth};
      });
      assert.equal(report.cards.length,count);
      const card=report.cards[0];
      if(count===1)first=card;
      if(count===1)await page.screenshot({path:'ui-evidence/hand-open-first-'+width+'.png'});
      if(!baseline){
        const diagnostic=JSON.stringify({width,count,report});
        assert.ok(report.cards.every(item=>item.hit&&item.compact&&Math.abs(item.width-first.width)<.2&&Math.abs(item.height-first.height)<.2),diagnostic);
        assert.ok(report.fieldClear&&report.boardClear&&report.crystalLayout&&report.separate&&report.stableHand&&report.full,diagnostic);
        assert.ok(report.overlap>=.33&&report.overlap<=.501,diagnostic);
        assert.ok(Math.abs(report.center-width/2)<2,diagnostic);
        if(count===10&&width<=844)assert.ok(report.cards[1].left-report.cards[0].left<card.width,diagnostic);
        if(count===10){
          const hands=await page.evaluate(()=>['.arena-field>.hidden-hand','.folded-hand'].map(selector=>{
            const panel=document.querySelector(selector),box=panel.getBoundingClientRect();
            const readout=panel.querySelector('.compact-hand-count,b').getBoundingClientRect();
            const cards=[...panel.querySelectorAll('.opponent-card-slot,.folded-cards>i')].slice(0,3).map(card=>card.getBoundingClientRect());
            return {innerRight:box.right-readout.right,artGap:readout.left-Math.max(...cards.map(card=>card.right)),
              cardSizes:cards.map(card=>[card.width.toFixed(2),card.height.toFixed(2)])};
          }));
          assert.ok(hands.every(hand=>hand.innerRight>1&&hand.artGap>=1),JSON.stringify({width,hands}));
          assert.deepEqual(hands[0].cardSizes,hands[1].cardSizes);
        }
      }
      if([1,5,7,10].includes(count)){
        await page.screenshot({path:'ui-evidence/hand-'+width+'-'+count+'.png'});
        t.diagnostic(JSON.stringify({width,count,card:[card.width,card.height],overlap:report.overlap,crystal:report.crystal,step:count>1?report.cards[1].left-card.left:null,border:report.border}));
      }
    }
    if(!baseline){
      const own=page.locator('.own-mana .mana-display');
      for(let mana=0;mana<=10;mana++){
        await page.evaluate(n=>window.setHandFixture(10,n,10),mana);
        await page.waitForFunction(n=>document.querySelector('.own-mana .mana-number')?.textContent===n+'/10',mana);
        assert.equal(await own.locator('.mana-crystal.filled').count(),mana);
        assert.equal(await own.locator('.mana-crystal.spent').count(),10-mana);
      }
      await page.evaluate(()=>window.setHandFixture(10,3,7,2,3));
      await own.locator('.mana-crystal.locked').first().waitFor();
      for(const [state,total] of [['filled',3],['spent',2],['locked',2],['future',3]])
        assert.equal(await own.locator('.mana-crystal.'+state).count(),total);
      assert.match(await own.getAttribute('aria-label'),/잠긴 마나 2.*과부하 3/);
      const boxes=await page.evaluate(()=>['.end-turn','.own-mana','.folded-hand'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()));
      assert.ok(boxes[0].bottom<=boxes[1].top&&boxes[1].bottom<=boxes[2].top,JSON.stringify({width,boxes}));
      await page.screenshot({path:'ui-evidence/mana-overload-'+width+'.png'});
    }
  }
});
