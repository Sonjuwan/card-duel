import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {PREVIOUS_CARD_HASH} from '../src/saved-battle-catalog.ts';
import {startTutorialBattle} from '../src/tutorial-adventure.ts';
import {applyAction} from '../../../packages/engine/src/index.ts';

const key='runehall-dawn-playtest:runehall-tutorial-v3';
const {catalog,version}=new CardStore().read();
const cardData=JSON.parse(readFileSync('data/cards/'+version,'utf8'));
const hash=createHash('sha256').update(JSON.stringify(cardData)).digest('hex');

function saved(secret,behind,ranged,version=hash,queueDemo=false){
  const {catalog:_,...state}=applyAction(startTutorialBattle(0,catalog),1,{type:'endTurn'});
  state.players[0].board=[{cardId:'wolf',instanceId:'t006-attacker',attack:3,health:3,maxHealth:3,
    attacksRemaining:1,keywords:['windfury']},
    ...(behind?[{cardId:'ogre',instanceId:'t006-second',attack:6,health:7,maxHealth:7,attacksRemaining:1}]:[])];
  if(ranged){state.players[0].weapon={cardId:'pirate_trial_deck_pistol',attack:2,durability:1};state.players[0].heroAttacksRemaining=1;}
  if(queueDemo){
    state.players[0].hand=Array.from({length:queueDemo===10?10:1},(_,i)=>({cardId:'wisp',instanceId:i?'dense-'+i:'queued-summon'}));
    state.players[1].health=30;
  }
  state.players[1].secrets=secret?[{cardId:secret,instanceId:'armed-secret'},{cardId:'ice_block',instanceId:'hidden-secret'}]:[];
  return {version:3,seen:true,started:true,current:0,completed:[],finished:false,skipped:false,
    battle:{firstLessonRevision:1,hash:version,index:0,state,shown:['0','1','2','3']}};
}
async function open(t,secret,mobile,behind=false,ranged=false,version=hash,queueDemo=false){
  const server=createSoloAppServer();
  server.prependListener('request',req=>{req.url=req.url.replace(/^\/dawn-playtest(?=\/)/,'');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:mobile?{width:640,height:300}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  t.after(()=>assert.deepEqual(errors,[]));
  await page.addInitScript(({key,data})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));},{key,data:saved(secret,behind,ranged,version,queueDemo)});
  await page.goto('http://127.0.0.1:'+server.address().port+'/dawn-playtest/');
  const resume=async()=>{
    await page.getByRole('button',{name:'플레이',exact:true}).click();
    await page.getByRole('button',{name:'모험',exact:true}).click();
    const choose=page.getByRole('button',{name:'튜토리얼',exact:true});
    if(await choose.isVisible())await choose.click();
    await page.getByRole('button',{name:/모험가 마을 훈련장.*이어하기/}).click();
    await page.locator('.battle.phase-playing').waitFor();
  };
  await resume();
  await page.evaluate(()=>{
    const seen=new Set();
    window.battleBeats=[];
    window.lungeTarget=undefined;
    window.ranged={};
    window.minionMotionSizes=[];
    const sample=()=>{
      const ghost=document.querySelector('.presentation-actor.battle-minion');
      if(ghost){
        const art=ghost.querySelector('.minion-medallion');
        const rect=art.getBoundingClientRect();
        window.minionMotionSizes.push([rect.width,rect.height]);
      }
      requestAnimationFrame(sample);
    };
    sample();
    const scan=()=>{
      const phase=document.querySelector('.presentation-motion');
      const secret=document.querySelector('[data-secret-phase]');
      const projectile=document.querySelector('.battle-ranged-projectile');
      if(projectile&&window.ranged.during===undefined){
        window.ranged.during=document.querySelector('.enemy-hero-zone .hero-health')?.textContent;
        window.ranged.actorMoved=Boolean(document.querySelector('.presentation-actor'));
      }
      if(phase?.dataset.motion==='lunge')window.lungeTarget=phase.dataset.motionTarget;
      const next=[
        phase&&'motion:'+phase.dataset.motion,
        secret&&'secret:'+secret.dataset.secretPhase,
        document.querySelector('.enemy-hero-zone [data-secret-reacting]')&&'secret:icon',
        document.querySelector('.enemy-board [data-preview-minion]')&&'defender',
      ];
      for(const beat of next){if(beat&&!seen.has(beat)){seen.add(beat);window.battleBeats.push(beat);}}
    };
    const observer=new MutationObserver(scan);
    observer.observe(document.querySelector('.battle-arena'),{attributes:true,childList:true,subtree:true,attributeFilter:['data-motion','data-secret-reacting','data-secret-phase']});
    scan();
  });
  const attack=async(id='t006-attacker')=>{
    await page.locator('[data-action-source="minion:'+id+'"]').press('Enter');
    await page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
  };
  return {page,resume,attack};
}

for(const mobile of [false,true]){
  test('renders the trap before canceling with no contact on '+(mobile?'landscape mobile':'desktop'),{timeout:60000},async t=>{
    const {page,attack}=await open(t,'freeze_trap',mobile);
    await attack();
    await page.locator('[data-secret-phase="card"] [data-preview-card="freeze_trap"]').waitFor();
    await page.waitForFunction(()=>window.battleBeats.includes('motion:cancel'),null,{timeout:5000});
    assert.deepEqual(await page.evaluate(()=>window.battleBeats),[
      'motion:prepare','secret:icon','secret:card','secret:effect','motion:cancel',
    ]);
    await page.locator('[data-preview-minion="t006-attacker"]').waitFor({state:'detached'});
    assert.equal(await page.locator('[data-preview-card="ice_block"]').count(),0);
  });

  test('resumes against the summoned defender on '+(mobile?'landscape mobile':'desktop'),{timeout:60000},async t=>{
    const {page,attack}=await open(t,'noble_sacrifice',mobile);
    await attack();
    await page.locator('[data-secret-phase="card"] [data-preview-card="noble_sacrifice"]').waitFor();
    await page.locator('.presentation-motion').waitFor({state:'detached',timeout:12000});
    const {beats,lungeTarget}=await page.evaluate(()=>({beats:window.battleBeats,lungeTarget:window.lungeTarget}));
    t.diagnostic(JSON.stringify({beats,lungeTarget}));
    assert.ok(beats.includes('motion:return'));
    assert.ok(lungeTarget&&lungeTarget!=='1');
    assert.ok(beats.indexOf('secret:effect')<beats.indexOf('defender'));
    assert.ok(beats.indexOf('defender')<beats.indexOf('motion:lunge'));
    assert.ok(beats.includes('motion:contact'));
    const sizes=await page.evaluate(()=>window.minionMotionSizes);
    assert.ok(sizes.length>5);
    for(const [width,height] of sizes){
      assert.ok(Math.abs(width-sizes[0][0])<1,'minion art width stays fixed');
      assert.ok(Math.abs(height-sizes[0][1])<1,'minion art height stays fixed');
    }
    await page.locator('.presentation-motion').waitFor({state:'detached'});
    assert.equal(await page.locator('[data-fx-owned]').count(),0);
  });
}

test('reload during the secret reveal uses saved results and clears the old playback',{timeout:60000},async t=>{
  const {page,resume,attack}=await open(t,'freeze_trap',false,false,false,PREVIOUS_CARD_HASH);
  await attack();
  await page.locator('[data-secret-phase="card"]').waitFor();
  const revision=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).battle.state.revision,key);
  await page.reload();
  await resume();
  assert.equal(await page.locator('.presentation-motion, [data-secret-phase], [data-fx-owned]').count(),0);
  assert.equal(await page.locator('[data-preview-minion="t006-attacker"]').count(),0);
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).battle.state.revision,key),revision);
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).battle.hash,key),PREVIOUS_CARD_HASH);
});

test('an input during the reveal waits for handoff and reaches the engine once',{timeout:60000},async t=>{
  const {page,attack}=await open(t,'noble_sacrifice',true,true);
  await attack();
  await page.locator('[data-secret-phase="card"]').waitFor();
  const rev=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).battle.state.revision,key);
  const accepted=await rev();
  await page.getByRole('button',{name:'턴 종료',exact:true}).tap();
  assert.equal(await rev(),accepted);
  await page.waitForFunction(({key,accepted})=>JSON.parse(localStorage.getItem(key)).battle.state.revision>accepted,{key,accepted});
  assert.ok((await page.evaluate(()=>window.battleBeats)).includes('motion:return'));
});

test('the pistol shows a stationary projectile before changing the displayed hero health',{timeout:40000},async t=>{
  const {page}=await open(t,undefined,true,false,true);
  const hero=page.locator('.self-hero-zone .hero-portrait');
  await hero.press('Enter');
  await page.locator('.enemy-hero-zone .hero-portrait.is-targeted').press('Enter');
  await page.waitForFunction(()=>window.ranged?.during!==undefined);
  await page.getByRole('button',{name:/훈련 교관.*생명력 2/}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.ranged),{during:'4',actorMoved:false});
  assert.equal(await page.locator('.hero-immune').count(),0);
});


test('public card playback accepts two attacks and end turn in order',{timeout:90000},async t=>{
  const {page,attack}=await open(t,undefined,false,true,false,hash,true);
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).battle.state,key);
  await page.locator('[data-action-source="card:queued-summon"]').press('Enter');
  const reveal=page.locator('.summon-reveal [data-preview-card=wisp]');
  await reveal.waitFor();
  const opened=Date.now();
  const accepted=(await saved()).revision;
  await attack();
  await attack('t006-second');
  await page.getByRole('button',{name:'턴 종료',exact:true}).click();
  await page.getByRole('button',{name:'예약 3개 취소'}).waitFor();
  assert.equal((await saved()).revision,accepted);
  await reveal.waitFor({state:'hidden'});
  assert.ok(Date.now()-opened>=3700,'queue does not cut the minimum card hold');
  const after=await page.waitForFunction(({key,accepted})=>{
    const state=JSON.parse(localStorage.getItem(key)).battle.state;
    return state.revision>=accepted+3&&state;
  },{key,accepted});
  const result=await after.jsonValue();
  assert.equal(result.players[1].health,21);
  assert.match(result.history.findLast(event=>event.player===0&&event.message.includes('공격')).message,/공격 \(6\)/);
});


test('the desktop hand stays unfolded at ten cards and enlarges its edge cards within the viewport',{timeout:60000},async t=>{
  const {page}=await open(t,undefined,false,true,false,hash,10);
  const cards=page.locator('.own-hand .battle-hand .battle-card');
  assert.equal(await cards.count(),10);
  assert.equal(await page.locator('.folded-hand').count(),0);
  for(const card of [cards.first(),cards.last()]){
    await page.mouse.move(0,0);
    await card.evaluate(element=>Promise.all(element.getAnimations().map(animation=>animation.finished)).catch(()=>{}));
    const before=await card.boundingBox();
    const exposed=await card.evaluate(element=>{
      const rect=element.getBoundingClientRect();
      for(const fx of [.08,.16,.28,.5,.65,.82,.92]){
        const x=rect.left+rect.width*fx,y=rect.top+rect.height*.45;
        if(element.contains(document.elementFromPoint(x,y)))return {x,y};
      }
    });
    assert.ok(exposed,'the edge card has a reachable area');
    await page.mouse.move(exposed.x,exposed.y);
    await page.waitForFunction(()=>[...document.querySelectorAll('.hand-card-slot:hover > .battle-card')].some(card=>{
      const matrix=new DOMMatrix(getComputedStyle(card).transform);
      return matrix.a>=1.4;
    }));
    const after=await card.boundingBox();
    assert.ok(before&&after&&after.width>=1.4*before.width&&after.height>=1.4*before.height);
    assert.ok(after.x>=0&&after.y>=0&&after.x+after.width<=1280&&after.y+after.height<=800);
  }
  assert.ok(await page.getByRole('button',{name:'턴 종료',exact:true}).isEnabled());
});
