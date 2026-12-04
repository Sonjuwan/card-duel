import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {startTutorialBattle} from '../src/tutorial-adventure.ts';
import {catalog as offlineCatalog,loadPublicCatalog} from '../src/data.ts';
import {LocalDuel} from '../src/local-duel.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {prairieOwned,prairieTicket,prairieVersion,setupPrairie} from '../../../packages/campaign/prairie.ts';
import {runner,hero} from '../../../test/tutorial-paths.mjs';

const {catalog,cards}=new CardStore().read();
const hash=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
const key='runehall-tutorial-v3';
const blank={version:3,seen:true,started:true,current:0,completed:[],finished:false,skipped:false};
const isBaseline=process.env.WAYRUNE_COMPARE_BASELINE==='1';
const evidence=process.env.WAYRUNE_EVIDENCE;
const actionId=id=>`[data-action-source="card:${id}"]`;
const unit=id=>`.arena-field [data-preview-minion="${id}"]`;
const instructor='.enemy-hero-zone .hero-portrait';
const handToggle='.folded-hand';

function saved(index,state,shown=[]){
  const {catalog:_,...snapshot}=state;
  return {...blank,current:index,completed:Array.from({length:index},(_,i)=>i),battle:{
    hash,index,state:snapshot,shown,lessonPack:2,firstLessonRevision:1,secondLessonRevision:1,thirdLessonRevision:1,fourthLessonRevision:1,
  }};
}
const held=(cardId,instanceId,costDiscount)=>({cardId,instanceId,costDiscount});
const minion=(cardId,instanceId,attack,health,keywords=[],attacksRemaining=0)=>({cardId,instanceId,attack,health,maxHealth:health,keywords,attacksRemaining});
async function browser(t,width=1280,height=800,prepare=blank){
  const mobile=height<=400;
  let {WAYRUNE_VERIFY_URL:url}=process.env;
  if(!url){
    const server=createSoloAppServer();
    server.prependListener('request',req=>{req.url=req.url.replace(/^\/ui-preview(?=\/)/,'');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.closeAllConnections();server.close();});
    url='http://127.0.0.1:'+server.address().port+'/ui-preview/';
  }
  const instance=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--ignore-certificate-errors']});
  t.after(()=>instance.close());
  const page=await instance.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  if(prepare)await page.addInitScript(({key,prepare})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(prepare));
  },{key,prepare});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('meta[name=card-duel-build]').getAttribute('content'),isBaseline?'0.389.0':'0.390.0');
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const activate=locator=>mobile?locator.tap():locator.click();
  const map=async()=>{
    await activate(button('플레이'));await activate(button('모험'));
    const tutorial=button('튜토리얼');
    if(await tutorial.isVisible())await activate(tutorial);
    await page.getByRole('region',{name:'튜토리얼 모험 지도'}).waitFor();
  };
  const lesson=async(index=prepare.current)=>{
    await map();
    await activate(page.locator('.adventure-training-stops li').nth(index).getByRole('button').first());
    await page.locator('.battle').first().waitFor();
  };
  const openHand=async()=>{
    const button=page.locator(handToggle+'[aria-expanded=false]');
    if(await button.isVisible()){
      await activate(button);
      await page.locator('.own-hand[data-hand-open=true] .battle-hand:not([inert])').waitFor();
    }
  };
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const capture=async name=>{
    if(!evidence)return;
    await mkdir(evidence,{recursive:true});
    await page.screenshot({path:`${evidence}/${name}.jpg`,type:'jpeg',quality:82,timeout:6000});
  };
  const idle=()=>page.locator('.battle.phase-playing:not(.is-playing-fx)').waitFor();
  const useCard=async(id,target)=>{
    await openHand();
    await page.locator(actionId(id)).press('Enter');
    if(target)await page.locator(target+'.is-targeted').press('Enter');
  };
  return {page,button,activate,map,lesson,openHand,read,capture,idle,useCard,close:()=>instance.close()};
}

test('D328 compares the same PC hand and board cards with live values',{timeout:50000},async t=>{
  const state=startTutorialBattle(3,catalog);
  state.activePlayer=0;state.phase='playing';state.turn=9;
  state.players[0].mana=6;state.players[0].maxMana=6;
  state.players[0].hand=[held('light_well','priest',1),held('wolf','neutral'),held('silencing_rune','silence')];
  state.players[0].board=[minion('light_well','live',4,5),minion('wolf','neutral-board',6,4)];
  state.players[0].board[0].silenced=true;
  const {page,lesson,capture}=await browser(t,1280,800,saved(3,state));
  await lesson();
  const measure=async(selector,name)=>{
    await page.locator(selector).hover();
    const panel=page.locator('[data-hover-preview]');
    await panel.waitFor();
    await page.waitForTimeout(150);
    assert.equal(await panel.locator('.comparison-printed').count(),isBaseline?1:0);
    const metrics=await panel.locator('.hover-large-card').evaluate(el=>{
      const a=el.querySelector('.card-art').getBoundingClientRect(),c=el.getBoundingClientRect();
      return {card:[c.width,c.height],art:[a.width,a.height],share:a.width*a.height/(c.width*c.height),
        within:c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight,
        mana:el.querySelector('.card-mana').textContent,copy:el.querySelector('.card-copy').textContent,
        stats:[...el.querySelectorAll('.stat')].map(e=>e.textContent)};
    });
    assert.ok(metrics.within);
    t.diagnostic(JSON.stringify({name,metrics}));
    await capture((isBaseline?'before-':'after-')+name);
    await page.mouse.move(600,16);
    await panel.waitFor({state:'hidden'});
    return metrics;
  };
  const hand=await measure(actionId('priest'),'pc-hand-priest');
  assert.equal(hand.mana,'1');
  const board=await measure(unit('live'),'pc-board-priest');
  assert.deepEqual(board.stats,['4','5']);assert.match(board.copy,/침묵/);
  await measure(unit('neutral-board'),'pc-board-neutral');
});

if(!isBaseline){
test('D325 sees all six instructors and preserves a historical second match',{timeout:95000},async t=>{
  for(let index=0;index<6;index++){
    const state=startTutorialBattle(index,catalog);
    if(index===1){
      state.turn=11;state.activePlayer=0;
      state.players[1].health=5;state.players[1].maxHealth=16;delete state.players[1].heroPowerDisabled;
    }
    const {page,lesson,read,capture,close}=await browser(t,1280,800,saved(index,state));
    await lesson(index);
    const enemy=page.locator(instructor+', .mulligan-opponent .hero-portrait');
    assert.match(await enemy.getAttribute('aria-label'),/^훈련 교관/);
    assert.equal(await enemy.locator('img.training-instructor-art').evaluate(img=>img.complete&&img.naturalWidth>0),true);
    assert.equal(await page.locator('.enemy-hero-zone .hero-power, .mulligan-opponent .hero-power').count(),0);
    const data=(await read()).battle.state;
    assert.equal(data.players[1].heroPowerDisabled,true);
    if(index===1){
      assert.equal(data.players[1].health,8);assert.equal(data.turn,state.turn);
      assert.deepEqual(data.players.map(p=>[p.hand,p.deck,p.board]),saved(index,state).battle.state.players.map(p=>[p.hand,p.deck,p.board]));
      await capture('instructor-old-turn-six');
    }
    await close();
  }
});

test('D325 reaches the second fireball after Flamestrike and the giant',{timeout:90000},async t=>{
  const battle=runner(catalog,1);
  assert.equal(battle.state.players[1].health,19);
  battle.opponent().play('reef_scout').advance().play('mana_burst').attack('reef_scout',hero(1)).advance();
  battle.attack('reef_scout',hero(1)).power(hero(1)).advance();
  battle.play('river_lizard').attack('reef_scout',hero(1)).power(hero(1)).advance();
  battle.play('sheep_hex',battle.enemy('arena_berserker')).attack('river_lizard',battle.enemy('forest_sheep')).attack('reef_scout',hero(1)).advance();
  assert.ok(battle.state.players[1].health>=8);
  const {page,button,lesson,useCard,read,idle,capture}=await browser(t,1280,800,saved(1,battle.state,['first-attack']));
  await lesson();
  await capture('lesson-two-turn-six');
  const state=()=>read().then(data=>data.battle.state);
  const target=battle.state.players[1].board.find(card=>card.cardId==='arena_master');
  await useCard(battle.state.players[0].hand.find(card=>card.cardId==='flame_sphere').instanceId,unit(target.instanceId));
  await page.locator(unit(target.instanceId)).waitFor({state:'hidden'});
  for(const cardId of ['reef_scout','river_lizard']){
    await idle();
    await page.locator(unit(battle.state.players[0].board.find(card=>card.cardId===cardId).instanceId)).press('Enter');
    await page.locator(instructor+'.is-targeted').press('Enter');
  }
  await idle();
  await page.locator('.self-hero-zone .hero-power').press('Enter');await page.locator(instructor+'.is-targeted').press('Enter');
  await idle();
  await button('턴 종료').click();
  await page.waitForFunction(key=>{
    const {state}=JSON.parse(localStorage.getItem(key)).battle;
    return state.activePlayer===0&&state.players[0].maxMana===7;
  },key);
  await idle();
  const turnSeven=await state();
  assert.equal(turnSeven.players[0].board.length,0);
  assert.ok(turnSeven.players[1].board.some(card=>card.cardId==='molten_giant'&&card.health===8));
  assert.ok(turnSeven.history.some(event=>event.message===catalog.flame_tide.name+' 사용'));
  await useCard(turnSeven.players[0].hand.find(card=>card.cardId==='flame_sphere').instanceId,instructor);
  await button('튜토리얼 결과로 이동').waitFor();
  assert.equal((await state()).winner,0);
  await capture('lesson-two-fireball-win');
});

test('D327 consumes one held Space and preserves explicit controls and rewards',{timeout:95000},async t=>{
  const state=startTutorialBattle(0,catalog);
  state.activePlayer=0;state.phase='playing';state.turn=2;
  state.players[0].mana=1;state.players[0].maxMana=1;
  state.players[0].board=[minion('reef_scout','sk-reading',2,1)];
  const {page,lesson,read,capture,close}=await browser(t,1280,800,saved(0,state));
  await lesson();
  const guide=page.locator('.tutorial-explanation');
  await guide.getByText('스페이스바로 계속').waitFor();
  await capture('keyboard-guide');
  await guide.click();
  await page.locator('[data-tutorial-explanation=health-stat]').waitFor();
  await page.evaluate(()=>document.activeElement.blur());
  await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.up('Space');
  await page.locator('[data-tutorial-explanation=attack-demo]').waitFor();
  assert.deepEqual((await read()).battle.shown,['attack-stat','health-stat']);
  await page.keyboard.press('Space');await guide.waitFor({state:'hidden'});
  const before=(await read()).battle.state.revision;
  await page.keyboard.press('Space');
  assert.equal((await read()).battle.state.revision,before);
  await close();
  const won=startTutorialBattle(0,catalog);
  won.phase='finished';won.winner=0;won.reason='health';
  const victory=saved(0,won);victory.completed=[0];
  const result=await browser(t,1280,800,victory);
  await result.map();await result.page.locator('.adventure-training-stops li').nth(0).getByRole('button').first().click();
  await result.button('다음 경기').waitFor();
  await result.page.keyboard.down('Space');await result.page.keyboard.down('Space');await result.page.keyboard.up('Space');
  await result.page.locator('[data-tutorial-explanation=intro]').waitFor();
  assert.equal((await result.read()).current,1);
  assert.deepEqual((await result.read()).completed,[0]);
  await result.close();
  const win=startTutorialBattle(5,catalog);
  win.phase='finished';win.winner=0;win.reason='health';
  const final={...saved(5,win),completed:[0,1,2,3,4,5],finished:true};
  const completed=await browser(t,1280,800,final);
  await completed.map();await completed.page.locator('.adventure-training-stops li').nth(5).getByRole('button').first().click();
  await completed.button('초원길로 가기').waitFor();
  await completed.page.keyboard.press('Space');
  await completed.page.getByRole('region',{name:'모험 · 여명의 길목'}).waitFor();
  assert.deepEqual((await completed.read()).completed,final.completed);
  assert.equal((await completed.read()).battle,undefined);
});

for(const [width,height] of [[640,300],[768,355],[844,390]]){
  test(`D326 and mobile tap comparison at ${width}×${height}`,{timeout:50000},async t=>{
    const state=startTutorialBattle(2,catalog);
    state.activePlayer=0;state.phase='playing';state.turn=5;
    state.players[0].mana=2;state.players[0].maxMana=4;
    state.players[1].mana=1;state.players[1].maxMana=3;
    state.players[0].hand=[held('light_well','priest'),held('wolf','neutral')];
    const {page,lesson,openHand,capture}=await browser(t,width,height,saved(2,state));
    await lesson();
    const digits=page.locator('.battle-mana .mana-number');
    await digits.first().waitFor();
    const visible=()=>digits.evaluateAll(elements=>elements.map(el=>[el.innerText.replace(/\s/g,''),getComputedStyle(el).fontSize]));
    const folded=await visible();
    assert.deepEqual(folded.map(row=>row[0]),['1','2']);
    assert.ok(folded.every(row=>parseFloat(row[1])>=20));
    await capture('mana-folded-'+width);
    await openHand();
    assert.deepEqual((await visible()).map(row=>row[0]),['1/3','2/4']);
    const card=page.locator(actionId('priest'));
    await card.tap({force:true});
    const panel=page.locator('[data-hover-preview]');
    await panel.locator('.comparison-printed').waitFor();
    await capture('mobile-comparison-'+width);
    await page.keyboard.press('Escape');
    await page.locator(handToggle+'[aria-expanded=true]').tap();
    assert.deepEqual(await visible(),folded);
  });
}

test('D329 both effect draws reveal only burned fronts in sequence',{timeout:55000},async t=>{
  const state=startTutorialBattle(3,catalog);
  state.activePlayer=0;state.turn=9;
  state.players[0].mana=10;state.players[0].maxMana=10;
  state.players[0].hand=[held('cold_oracle','draw'),...Array.from({length:9},(_,i)=>held('wisp','hand-'+i))];
  state.players[0].deck=[held('wolf','kept'),held('ogre','burned')];
  state.players[1].hand=Array.from({length:10},(_,i)=>held('wisp','their-hand-'+i));
  state.players[1].deck=[held('archer','their-one'),held('recruit','their-two')];
  const {page,lesson,useCard,idle,read,capture}=await browser(t,1280,800,saved(3,state));
  await lesson();
  await page.evaluate(()=>{
    const seen=new WeakSet();window.deckTransfers=[];
    new MutationObserver(()=>{
      for(const node of document.querySelectorAll('.fx-deck-transfer')){
        if(seen.has(node))continue;
        seen.add(node);window.deckTransfers.push([node.dataset.recipient,node.dataset.burnCard??null]);
      }
    }).observe(document.querySelector('.battle-arena'),{childList:true,subtree:true});
  });
  await useCard('draw');
  const burning=page.locator('.fx-deck-transfer[data-burn-card=ogre]');
  await burning.locator('.card-art').waitFor();
  await page.waitForTimeout(280);
  await capture('overdraw-own');
  assert.match(await burning.locator('.card-name').textContent(),/거인|오우거/);
  await idle();
  assert.deepEqual(await page.evaluate(()=>window.deckTransfers),[['own',null],['own','ogre'],['enemy','archer'],['enemy','recruit']]);
  const player=(await read()).battle.state.players[0];
  assert.equal(player.deck.length,0);
  assert.equal(player.hand.length,10);
  assert.ok(player.hand.some(card=>card.instanceId==='kept'));
  assert.ok(!player.hand.some(card=>card.instanceId==='burned'));
  const opponent=(await read()).battle.state.players[1];
  assert.equal(opponent.deck.length,0);assert.equal(opponent.hand.length,10);
});

test('D329 folded mobile keeps normal enemy draw hidden and reveals a full-hand draw',{timeout:50000},async t=>{
  for(const full of [false,true]){
    const state=startTutorialBattle(3,catalog);
    state.activePlayer=0;state.turn=9;
    state.players[0].mana=4;state.players[0].maxMana=4;
    state.players[1].skipDrawRounds=[];
    state.players[1].hand=Array.from({length:full?10:9},(_,i)=>held('wisp','enemy-'+i));
    state.players[1].deck=[held('wolf','wolf-from-enemy-deck')];
    if(full){
      state.players[0].skipDrawRounds=[];
      state.players[0].hand=Array.from({length:10},(_,i)=>held('wisp','own-hand-'+i));
      state.players[0].deck=[held('ogre','ogre-from-own-deck')];
    }
    const {page,lesson,button,capture,read,close}=await browser(t,768,355,saved(3,state));
    await lesson();
    await button('턴 종료').tap();
    const transfer=page.locator('.fx-deck-transfer[data-recipient=enemy]');
    await transfer.waitFor({state:'attached'});
    assert.equal(await transfer.getAttribute('data-burned'),String(full));
    assert.equal(await transfer.locator('.card-name').count(),full?1:0);
    if(full){
      assert.equal(await transfer.getAttribute('data-burn-card'),'wolf');
      await page.waitForTimeout(280);
      await capture('overdraw-opponent-mobile');
    }
    const opponent=(await read()).battle.state.players[1];
    assert.equal(opponent.deck.length,0);assert.equal(opponent.hand.length,10);
    assert.equal(await page.locator(handToggle).getAttribute('aria-expanded'),'false');
    if(full){
      await page.locator('.fx-deck-transfer[data-recipient=own][data-burn-card=ogre] .card-art').waitFor();
      assert.equal((await read()).battle.state.players[0].hand.length,10);
      assert.equal((await read()).battle.state.players[0].deck.length,0);
    }
    await close();
  }
});

test('D330 both gold shells, absorb one attack, silence loses its shell without damage',{timeout:55000},async t=>{
  const state=startTutorialBattle(3,catalog);
  state.activePlayer=0;state.turn=9;
  state.players[0].mana=6;state.players[0].maxMana=6;
  state.players[0].hand=[held('silencing_rune','silence'),held('light_well','priest'),held('wolf','neutral')];
  state.players[0].board=[minion('wolf','attacker',2,8,['divineShield','taunt','windfury'],2),minion('wolf','silence-target',3,2,['divineShield'])];
  state.players[1].board=[minion('ogre','defender',1,7,['divineShield','taunt'])];
  const {page,lesson,useCard,idle,capture,read}=await browser(t,1280,800,saved(3,state));
  await lesson();
  const defender=page.locator(unit('defender'));
  const attacker=page.locator(unit('attacker'));
  await attacker.locator('.shield-ring').waitFor();
  for(const node of [defender,attacker]){
    const bounds=await node.evaluate(async el=>{
      const shield=el.querySelector('.shield-ring');
      await Promise.all(shield.getAnimations().map(animation=>animation.finished));
      const rect=shield.getBoundingClientRect(),card=el.querySelector('.minion-medallion').getBoundingClientRect();
      return [rect.width>card.width,rect.height>card.height,getComputedStyle(shield).pointerEvents,!!el.querySelector('.minion-taunt-frame')];
    });
    assert.deepEqual(bounds,[true,true,'none',true]);
  }
  assert.match(await attacker.getAttribute('class'),/is-ready/);
  await capture('shield-taunt-ready');
  const attack=async(expectedHealth)=>{
    const revision=(await read()).battle.state.revision;
    await attacker.press('Enter');
    await page.locator(unit('defender')+'.is-targeted').press('Enter');
    await page.waitForFunction(({key,revision})=>JSON.parse(localStorage.getItem(key)).battle.state.revision>revision,{key,revision});
    await page.waitForFunction(({selector,expectedHealth})=>{
      const minion=document.querySelector(selector);
      return minion?.querySelector('.stat-health').textContent===expectedHealth&&!minion.querySelector('.shield-ring');
    },{selector:unit('defender'),expectedHealth});
    await idle();
  };
  await attack('7');
  assert.equal(await attacker.locator('.stat-health').innerText(),'8');
  await attack('5');
  await useCard('silence',unit('silence-target'));
  await page.locator(unit('silence-target')+' .shield-ring').waitFor({state:'detached'});
  await idle();
  const silenced=(await read()).battle.state.players[0].board.find(card=>card.instanceId==='silence-target');
  assert.equal(silenced.silenced,true);assert.equal(silenced.health,2);
  assert.equal(await page.locator(unit('silence-target')+' .shield-ring').count(),0);
});
test('D330–D331 compare a dark Prairie board with its real HUD and hand frames',{timeout:60000},async t=>{
  const {page,button,activate,openHand,capture}=await browser(t,768,355,{...blank,skipped:true});
  const origin={stage:14,xp:0,cleared:13,attempt:0,seed:81};
  const ticket=prairieTicket(origin);
  loadPublicCatalog(cards,hash,true);
  const ownable=Object.fromEntries(prairieOwned(origin).map(id=>[id,offlineCatalog[id]]));
  const deck=basicDeck(ownable,'priest');
  const setup=setupPrairie(offlineCatalog,origin,deck,ticket);
  const duel=new LocalDuel({catalog:setup.catalog,catalogHash:hash,deck,seed:ticket.seed,firstPlayer:0,code:ticket.id,
    heroClass:setup.opponent.heroClass,difficulty:1,practiceOpponentDeck:setup.opponent,campaignSeats:setup.seats});
  const checkpoint=duel.checkpoint();
  checkpoint.state.phase='playing';checkpoint.summary.phase='playing';
  checkpoint.state.turn=9;checkpoint.summary.turn=9;
  const [self,enemy]=checkpoint.state.players;
  self.mana=6;self.maxMana=6;self.mulliganDone=true;enemy.mulliganDone=true;
  self.cardsPlayedThisTurn=1;
  self.hand=[held('light_well','dark-priest'),held('wolf','dark-neutral'),held('shadow_duelist','dark-conditional')];
  self.board=[minion('wolf','dark-ready',3,2,['taunt','divineShield'],1)];
  enemy.board=[minion('ogre','dark-enemy',6,7,['taunt','divineShield'])];
  await page.evaluate(save=>localStorage.setItem('card-duel-ui-preview-slot-1:card-duel-prairie-v1',JSON.stringify(save)),
    {schema:1,version:prairieVersion,revision:1,progress:{...origin,attempt:ticket.attempt},pending:{ticket,checkpoint}});
  await activate(button('플레이'));await activate(button('모험'));
  if(await button('여명의 길목').isVisible())await activate(button('여명의 길목'));
  await activate(button('초원길 이어하기'));
  await page.locator('.battle.phase-playing[data-prairie-board="14"]').waitFor();
  await page.locator(unit('dark-ready')+' .shield-ring').waitFor();
  await page.locator(unit('dark-enemy')+' .shield-ring').waitFor();
  await capture('dark-folded-shield-frame');
  await openHand();
  const priest=page.locator(actionId('dark-priest')),neutral=page.locator(actionId('dark-neutral'));
  const read=loc=>loc.evaluate(el=>({w:el.offsetWidth,h:el.offsetHeight,name:el.querySelector('.card-name').innerText,
    rarity:el.querySelector('.card-name').dataset.rarity,frame:getComputedStyle(el,'::before').backgroundImage}));
  const [left,right]=await Promise.all([read(priest),read(neutral)]);
  assert.deepEqual([left.w,left.h],[right.w,right.h]);
  assert.equal(left.rarity,'rare');assert.equal(right.rarity,'basic');
  assert.ok(left.name&&right.name);
  assert.match(left.frame,/linear-gradient/);assert.notEqual(left.frame,right.frame);
  assert.match(await priest.getAttribute('class'),/is-ready/);
  const conditional=page.locator(actionId('dark-conditional'));
  assert.notEqual(await conditional.locator('..').getAttribute('data-conditional-bonus'),null);
  await capture('dark-open-shield-frame');
  for(const [card,id] of [[priest,'priest'],[neutral,'neutral']]){
    await activate(card);
    await page.locator('[data-hover-preview] .comparison-printed').waitFor();
    await capture('dark-card-'+id);
    await page.keyboard.press('Escape');
  }
});
}
