import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createSoloAppServer} from '../../cli/serve-solo-app.mjs';
import {CardStore} from '../../server/card-store.ts';
import {catalog,loadPublicCatalog} from '../src/data.ts';
import {LocalDuel} from '../src/local-duel.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {prairieAiLevel,prairieOwned,prairieRival,prairieTicket,prairieVersion,setupPrairie} from '../../../packages/campaign/prairie.ts';

const storageKey='card-duel-ui-preview-slot-1:card-duel-prairie-v1';
const {version}=new CardStore().read();
const raw=JSON.parse(await readFile('data/cards/'+version,'utf8'));
const hash=createHash('sha256').update(JSON.stringify(raw)).digest('hex');
loadPublicCatalog(raw,hash,true);
const minion=(instanceId,extras={})=>({cardId:'wolf',instanceId,attack:3,health:8,maxHealth:8,transformedBaseHealth:8,attacksRemaining:0,...extras});
const card=(cardId,i)=>({cardId,instanceId:'scenario-'+i});

function checkpoint(scenario,{speed='normal',enemyTurn=true,difficulty=prairieAiLevel(1)}={}){
  const progress={stage:1,xp:0,cleared:0,attempt:0,seed:0};
  while(prairieRival(prairieTicket(progress)).heroClass!=='mage')progress.seed++;
  const ticket=prairieTicket(progress);
  const owned=new Set(prairieOwned(progress,catalog));
  const deck=basicDeck(Object.fromEntries(Object.entries(catalog).filter(([id])=>owned.has(id))),'pirate');
  const setup=setupPrairie(catalog,progress,deck,ticket);
  const input={catalog:setup.catalog,catalogHash:hash,code:ticket.id,seed:ticket.seed,difficulty,
    deck,heroClass:setup.opponent.heroClass,practiceOpponentDeck:setup.opponent,campaignSeats:setup.seats,animationSpeed:speed};
  const saved=new LocalDuel(input).checkpoint();
  const state=saved.state;
  Object.assign(state,{phase:'playing',turn:3,firstPlayer:1,activePlayer:enemyTurn?1:0,revision:8});
  const [own,enemy]=state.players;
  for(const player of state.players){
    Object.assign(player,{maxMana:2,mana:0,mulliganDone:true,hand:[],board:[],heroPowerUsed:true,heroAttacksRemaining:0});
  }
  scenario(own,enemy,state);
  Object.assign(saved.summary,{phase:state.phase,turn:state.turn,revision:state.revision});
  // A genuine route restores this checkpoint and the production AI makes
  // every subsequent choice. No browser action or engine result is mocked.
  if(enemyTurn)LocalDuel.restore(saved,setup.catalog,hash).planTimedBotActions();
  return {schema:2,version:prairieVersion,revision:4,progress:{...progress,attempt:ticket.attempt},pending:{ticket,checkpoint:saved}};
}

async function startBrowser(t){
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
  return {browser,url};
}
async function openGame(browser,url,mobile,save,mode='all'){
  const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:800},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.addInitScript(({key,save,mode})=>{
    localStorage.setItem(key,JSON.stringify(save));
    localStorage.setItem(key+':arrivals','[1]');
    localStorage.setItem('card-duel-dialogue-captions',mode);
    localStorage.setItem('runehall-tutorial-v3',JSON.stringify({version:3,seen:true,started:false,current:0,completed:[],finished:false,skipped:true}));
    const events=[],seen=new Set(),effectIds=new WeakMap();
    let nextEffect=0;
    window.combatReadability=events;
    let previous='',aimWasVisible=false,side='',storyText='';
    const capture=(type,key,extra={})=>{
      const id=type+':'+key;
      if(!seen.has(id)){seen.add(id);events.push({type,key,at:performance.now(),...extra});}
    };
    const scan=()=>{
      const arena=document.querySelector('.battle.phase-playing .battle-arena');
      if(!arena){requestAnimationFrame(scan);return;}
      const turn=arena.querySelector('.turn-owner')?.textContent==='내 턴'?'own':'enemy';
      if(turn!==side){side=turn;capture('turn',turn);}
      if(arena.querySelector('.wayrune-turn-banner.own'))capture('turnBanner','own');
      const reveal=arena.querySelector('.summon-reveal[data-summon-revision]');
      const face=reveal?.querySelector('[data-preview-card]');
      if(reveal&&face){
        const revision=reveal.dataset.summonRevision;
        if(previous!==revision){
          previous=revision;
          capture('card',revision,{card:face.dataset.previewCard,side:reveal.dataset.summonSide,rect:face.getBoundingClientRect().toJSON(),
            text:face.innerText,art:!!face.querySelector('.card-art>*')});
        }
        const caption=reveal.querySelector('[data-card-dialogue]');
        if(caption)capture('caption',revision,{card:caption.dataset.cardDialogue,text:caption.innerText,rect:caption.getBoundingClientRect().toJSON()});
      }else if(previous){capture('cardClosed',previous);previous='';}
      const story=arena.querySelector('[data-opponent-story]');
      if(story){
        storyText=story.textContent;
        capture('story',storyText,{rect:story.getBoundingClientRect().toJSON()});
      }else if(storyText){capture('storyClosed',storyText);storyText='';}
      if(arena.querySelector('.enemy-hero-zone .line-play'))capture('wrongCaption',1);
      for(const gain of arena.querySelectorAll('[data-coin-gain]'))capture('mana',previous,{gain:Number(gain.dataset.coinGain),text:gain.querySelector('.mana-number').innerText});
      const aim=arena.querySelector('[data-ai-aim]');
      if(aim){
        const line=aim.querySelector('line');
        aimWasVisible=true;
        capture('aim',aim.dataset.aiAim,{source:aim.dataset.aimSource,target:aim.dataset.aimTarget,
          line:['x1','y1','x2','y2'].map(attr=>Number(line.getAttribute(attr)))});
      }else if(aimWasVisible){aimWasVisible=false;capture('aim','removed');}
      const melee=arena.querySelector('[data-motion]'),ranged=arena.querySelector('[data-ranged-motion]');
      if(melee||ranged){
        const actor=melee?.querySelector('.presentation-actor');
        capture('motion',melee?.dataset.motion??ranged.dataset.rangedMotion,{aimed:!!aim,moved:!!actor});
        if(melee?.dataset.motion==='prepare'&&actor){
          const {x,y}=actor.getBoundingClientRect();
          events.push({type:'stance',at:performance.now(),x,y});
        }
      }
      for(const fx of arena.querySelectorAll('[data-fx-phase]')){
        if(!effectIds.has(fx))effectIds.set(fx,++nextEffect);
        capture('fx',String(effectIds.get(fx)),{phase:fx.dataset.fxPhase,kind:fx.dataset.fxKind,revision:fx.dataset.fxRevision,aimed:!!aim});
      }
      const damaged=arena.querySelector('[data-preview-minion="fixture-target"]');
      if(damaged)capture('target',damaged.querySelector('.stat-health').textContent,{health:Number(damaged.querySelector('.stat-health').textContent),frozen:damaged.classList.contains('is-frozen')});
      const hero=arena.querySelector('.self-hero-zone .hero-health');
      if(hero)capture('health',hero.textContent);
      const units=arena.querySelectorAll('.enemy-board [data-preview-minion]');
      capture('board',String(units.length));
      requestAnimationFrame(scan);
    };
    requestAnimationFrame(scan);
  },{key:storageKey,save,mode});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const act=locator=>mobile?locator.tap():locator.click();
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await act(button('플레이'));await act(button('모험'));
  const chapter=button('여명의 길목');
  if(await chapter.isVisible())await act(chapter);
  await act(button('초원길 이어하기'));
  await page.locator('.battle.phase-playing').waitFor();
  return {context,page,button,act,errors,trace:()=>page.evaluate(()=>window.combatReadability)};
}
async function evidence(page,name,trace){
  const directory=process.env.WAYRUNE_EVIDENCE;
  if(!directory)return;
  await mkdir(directory,{recursive:true});
  if(trace)await writeFile(`${directory}/${name}.json`,JSON.stringify(trace,null,2)+'\n');
  else await page.screenshot({path:`${directory}/${name}.jpg`,type:'jpeg',quality:80});
}
function event(trace,type,key){
  const value=trace.find(entry=>entry.type===type&&(typeof key==='function'?key(entry):entry.key===key));
  assert.ok(value,`missing ${type} ${key} in ${JSON.stringify(trace)}`);
  return value;
}
function elapsed(a,b,low,high){
  const ms=b.at-a.at;
  assert.ok(ms>=low&&ms<=high,`${a.type}/${a.key} → ${b.type}/${b.key}: ${ms.toFixed(1)} ms`);
  return Math.round(ms);
}

for(const mobile of [false,true]){
  const layout=mobile?'844x390':'1280x800';
  test(`D382/D385 real AI Frostbolt and both weapon types · ${layout}`,{timeout:85000},async t=>{
    const {browser,url}=await startBrowser(t);
    const cases=[
      ['frost',(own,enemy)=>{own.board=[minion('fixture-target',{keywords:['taunt']})];enemy.mana=2;enemy.hand=[card('ice_shard',0)];},'charge','flight',800,480],
      ['power',(own,enemy)=>{own.board=[minion('fixture-target',{health:1,keywords:['taunt']})];enemy.mana=2;enemy.heroPowerUsed=false;},'charge','flight',800,480],
      ['minion',(_own,enemy)=>{enemy.board=[minion('fixture-attacker',{attacksRemaining:1})];},'prepare','lunge',650,160],
      ['axe',(_own,enemy)=>{enemy.weapon={cardId:'iron_axe',attack:2,durability:2};enemy.heroAttacksRemaining=1;},'prepare','lunge',850,160],
      ['pistol',(_own,enemy)=>{enemy.weapon={cardId:'pirate_trial_deck_pistol',attack:2,durability:2};enemy.heroAttacksRemaining=1;},'prepare','projectile',1150,600],
    ];
    const measurements={};
    for(const [name,scenario,prepare,flight,preparation,travel] of cases){
      const game=await openGame(browser,url,mobile,checkpoint(scenario));
      try{
        await game.page.locator('[data-ai-aim="hold"]').waitFor({timeout:11500});
        await evidence(game.page,`${name}-aim-${layout}`);
        await game.page.waitForFunction(phase=>window.combatReadability.some(entry=>entry.phase===phase||entry.type==='motion'&&entry.key===phase),prepare,{timeout:6000});
        await evidence(game.page,`${name}-prepare-${layout}`);
        await game.page.waitForFunction(phase=>window.combatReadability.some(entry=>entry.phase===phase||entry.type==='motion'&&entry.key===phase),flight,{timeout:6000});
        await game.page.waitForFunction(({name})=>window.combatReadability.some(x=>name==='frost'?x.type==='target'&&x.health===5
          :name==='power'?x.type==='fx'&&x.kind==='choice'&&x.phase==='impact':x.type==='health'&&x.key!=='30'),{name});
        const trace=await game.trace(),draw=event(trace,'aim','draw'),hold=event(trace,'aim','hold'),fade=event(trace,'aim','fade'),removed=event(trace,'aim','removed');
        const stage=(phase)=>phase==='charge'||phase==='flight'?event(trace,'fx',x=>x.phase===phase):event(trace,'motion',phase);
        const launched=stage(flight),charged=stage(prepare);
        const impact=name==='frost'?event(trace,'target','5'):name==='power'?event(trace,'fx',x=>x.kind==='choice'&&x.phase==='impact'):event(trace,'health',x=>x.key!=='30');
        assert.ok(hold.line[0]!==hold.line[2]||hold.line[1]!==hold.line[3]);
        assert.ok(removed.at<charged.at&&!charged.aimed);
        if(name==='pistol')assert.equal(charged.moved,false);
        if(name==='axe'){
          const stance=trace.filter(x=>x.type==='stance');
          const [first]=stance,settled=stance.filter(x=>launched.at-x.at<200);
          assert.ok(first&&settled.length>=2);
          assert.ok(Math.hypot(first.x-settled[0].x,first.y-settled[0].y)>3);
          assert.ok(settled.every(x=>Math.hypot(x.x-settled[0].x,x.y-settled[0].y)<1));
        }
        if(name==='frost'){
          assert.equal(impact.frozen,true);
          assert.equal(hold.target,'fixture-target');
          assert.ok(event(trace,'card',x=>x.card==='ice_shard').at<draw.at);
        }
        measurements[name]={
          hold:elapsed(hold,fade,1170,1490),fade:elapsed(fade,removed,110,360),
          prepare:elapsed(charged,launched,preparation-48,preparation+250),
          flight:elapsed(launched,impact,travel-48,travel+250),target:hold.target,source:hold.source,
        };
        assert.deepEqual(game.errors,[]);
        await evidence(game.page,`${name}-trace-${layout}`,trace);
      }catch(error){
        t.diagnostic(`${name}: ${JSON.stringify(await game.trace())}`);
        throw error;
      }finally{await game.context.close();}
    }
    t.diagnostic(JSON.stringify(measurements));
  });
}

test('D381/D383/D384 real short card sequence, story and coins · public battle', {timeout:100000},async t=>{
  const {browser,url}=await startBrowser(t);
  const summon=(_own,enemy)=>{enemy.mana=3;enemy.maxMana=3;enemy.hand=['wisp','wisp','deckhand'].map(card);};
  const shots={};
  const sequence=await openGame(browser,url,true,checkpoint(summon));
  try{
    await sequence.page.waitForFunction(()=>window.combatReadability.filter(x=>x.type==='card').length===3,null,{timeout:16000});
    await evidence(sequence.page,'left-card-caption-844x390');
    const trace=await sequence.trace(),cards=trace.filter(x=>x.type==='card');
    const gaps=cards.slice(1).map((next,i)=>elapsed(cards[i],next,2150,3300));
    assert.equal(cards.filter(x=>x.card==='wisp').length,2);
    assert.equal(trace.some(e=>e.type==='wrongCaption'||e.type==='story'),false);
    for(const shown of cards){
      const caption=event(trace,'caption',shown.key);
      assert.equal(caption.card,shown.card);
      assert.ok(caption.rect.top>=shown.rect.bottom-3);
      assert.ok(caption.rect.bottom<=390);
    }
    const first=event(trace,'turn','enemy');
    shots.short={gaps,firstCard:Math.round(cards[0].at-first.at)};
    const landing=event(trace,'board','1');
    shots.summon=elapsed(cards[0],landing,1250,1530);
    assert.deepEqual(sequence.errors,[]);
    await evidence(sequence.page,'short-card-trace-844x390',trace);
  }finally{await sequence.context.close();}

  const story=await openGame(browser,url,true,checkpoint((_own,enemy,state)=>{
    state.turn=1;state.firstPlayer=0;
    enemy.maxMana=5;enemy.hand=[card('wisp',0)];
    enemy.deck=[card('molten_giant',1)];
  },{enemyTurn:false,difficulty:3}));
  try{
    await story.act(story.button('턴 종료'));
    await story.page.locator('[data-opponent-story]').waitFor();
    await evidence(story.page,'right-story-caption-844x390');
    await story.page.waitForFunction(()=>window.combatReadability.some(x=>x.type==='card'&&x.card==='wisp'),null,{timeout:16000});
    const trace=await story.trace();
    assert.equal(trace.filter(x=>x.type==='story').length,1);
    assert.equal(await story.page.locator('[data-opponent-story]').count(),0);
    const opening=event(trace,'story',x=>x.rect.left>422);
    const closing=event(trace,'storyClosed',opening.key);
    const next=event(trace,'card',x=>x.card==='wisp');
    assert.ok(next.at>=closing.at,JSON.stringify(trace));
    shots.story={reading:Math.round(closing.at-opening.at),next:next.type};
    assert.deepEqual(story.errors,[]);
    await evidence(story.page,'story-trace-844x390',trace);
  }catch(error){
    t.diagnostic(JSON.stringify(await story.trace()));
    throw error;
  }finally{await story.context.close();}

  t.diagnostic(JSON.stringify(shots));
});

test('D384 both sides reveal the real coin and gain mana before a queued next card',{timeout:60000},async t=>{
  const {browser,url}=await startBrowser(t);
  const shots={};
  for(const enemyTurn of [true,false]){
    const game=await openGame(browser,url,enemyTurn,checkpoint((own,enemy)=>{
      const player=enemyTurn?enemy:own;
      player.mana=0;player.maxMana=1;
      player.hand=['__coin','deckhand'].map(card);
    },{enemyTurn}),'off');
    try{
      if(!enemyTurn){
        await game.page.locator('[data-action-source="card:scenario-0"]').press('Enter');
        await game.page.locator('[data-coin-gain]').waitFor();
        // A card may be reserved during the reveal. Use the existing
        // keyboard hand-to-board path and resolve the chosen landing slot.
        const next=game.page.locator('[data-action-source="card:scenario-1"]');
        await next.press('Enter');
        const place=game.page.locator('.position-slot.chosen');
        if(await place.isVisible())await place.press('Enter');
      }
      await game.page.waitForFunction(()=>window.combatReadability.filter(x=>x.type==='card').length>=2,null,{timeout:10000});
      const trace=await game.trace();
      const coin=event(trace,'card',x=>x.card==='__coin');
      const mana=event(trace,'mana',coin.key);
      const next=event(trace,'card',x=>x.card==='deckhand');
      assert.equal(coin.side,enemyTurn?'enemy':'own');
      assert.ok(coin.art&&coin.text.includes('동전'));
      assert.equal(mana.gain,1);
      assert.ok(coin.at<mana.at&&mana.at<next.at);
      assert.equal(trace.some(e=>e.type==='caption'||e.type==='wrongCaption'),false);
      shots[enemyTurn?'enemyCoin':'ownCoin']={manaAfter:elapsed(coin,mana,345,690),cardAfter:elapsed(coin,next,1900,3100)};
      assert.deepEqual(game.errors,[]);
      await evidence(game.page,enemyTurn?'enemy-coin-trace':'own-coin-trace',trace);
    }finally{await game.context.close();}
  }
  t.diagnostic(JSON.stringify(shots));
});

test('D382 presents actual area, three missiles and the next independent card · 844x390', {timeout:60000},async t=>{
  const {browser,url}=await startBrowser(t);
  for(const spell of ['starlight_barrage','flame_tide']){
    const save=checkpoint((own,enemy)=>{
      own.board=[minion('fixture-target',{health:1}),minion('fixture-other',{health:2})];
      enemy.mana=10;enemy.maxMana=10;
      enemy.hand=[card(spell,0),card('wisp',1)];
    });
    const game=await openGame(browser,url,true,save,'off');
    try{
      await game.page.waitForFunction(spell=>window.combatReadability.some(x=>x.type==='card'&&x.card===spell),spell,{timeout:12000});
      const opening=spell==='starlight_barrage'?'charge':'prepare';
      await game.page.locator(`[data-fx-kind="spell"][data-fx-phase="${opening}"]`).first().waitFor();
      await evidence(game.page,`${spell}-prepare-844x390`);
      await game.page.waitForFunction(()=>window.combatReadability.some(x=>x.type==='card'&&x.card==='wisp'),null,{timeout:12000});
      const trace=await game.trace();
      const started=event(trace,'card',x=>x.card===spell);
      const lead=event(trace,'fx',x=>x.phase===opening&&x.revision===started.key);
      const follow=event(trace,'card',x=>x.card==='wisp');
      const flights=trace.filter(x=>x.type==='fx'&&x.phase==='flight'&&x.revision===started.key);
      const hit=event(trace,'fx',x=>x.kind==='choice'&&x.phase==='impact'&&x.revision===started.key);
      if(spell==='starlight_barrage'){
        assert.equal(flights.length,3);
        assert.equal(trace.some(x=>x.type==='aim'),false);
        elapsed(lead,flights[0],760,1050);
        elapsed(flights[0],hit,465,720);
        elapsed(started,event(trace,'cardClosed',started.key),3950,4600);
        const lastContact=trace.findLast(x=>x.type==='fx'&&x.kind==='choice'&&x.phase==='impact'&&x.revision===started.key);
        elapsed(lastContact,follow,1100,1600);
      }else{
        assert.equal(flights.length,0);
        assert.ok(hit.at>lead.at&&follow.at-hit.at>=1500);
      }
      assert.deepEqual(game.errors,[]);
      await evidence(game.page,`${spell}-trace-844x390`,trace);
    }finally{await game.context.close();}
  }
});

test('D381 real first visible action falls in all five normal-speed ranges',{timeout:90000},async t=>{
  const {browser,url}=await startBrowser(t);
  const measures={};
  const cases=[
    ['pass',()=>{},500,800],
    ['simple',(_own,enemy)=>{enemy.mana=1;enemy.hand=[card('wisp',0)];},1000,2000],
    ['ordinary',(own,enemy)=>{own.board=[minion('fixture-target')];enemy.mana=2;enemy.hand=[card('ice_shard',0),card('wisp',1)];},2000,3000],
    ['complex',(own,enemy)=>{
      own.board=Array.from({length:4},(_,i)=>minion('own-'+i));
      enemy.board=Array.from({length:4},(_,i)=>minion('enemy-'+i,{attacksRemaining:1}));
      enemy.mana=2;enemy.hand=[card('ice_shard',0),card('wisp',1)];
    },3000,5000],
    ['decisive',(own,enemy)=>{own.board=[minion('fixture-target',{attack:9})];enemy.health=5;enemy.mana=2;enemy.hand=[card('ice_shard',0)];},4000,6000],
  ];
  for(const [label,scenario,low,high] of cases){
    const game=await openGame(browser,url,false,checkpoint(scenario),'off');
    try{
      const action=x=>x.type==='card'||x.type==='aim'||x.type==='turnBanner';
      await game.page.waitForFunction(()=>window.combatReadability.some(x=>x.type==='card'||x.type==='aim'||x.type==='turnBanner'),null,{timeout:9000});
      const trace=await game.trace();
      const actionStart=trace.find(action);
      measures[label]=elapsed(event(trace,'turn','enemy'),actionStart,low-90,high+175);
      assert.deepEqual(game.errors,[]);
      await evidence(game.page,`first-action-${label}`,trace);
    }finally{await game.context.close();}
  }
  t.diagnostic(JSON.stringify(measures));
});
