import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applyAction,createGame,getPlayerView,HERO_CLASSES,rankBotActions} from '../../../packages/engine/src/index.ts';
import type {Action,GameState,HeroClass,Minion,PlayerId} from '../../../packages/engine/src/index.ts';
import {approvedEncounters,readPool,researchDeck} from '../../cli/research-pool.ts';
import {researchOptions} from '../../cli/research-match.ts';
import {recoverLock,runSession,selectPool,sessionStatus} from '../../cli/research-session.ts';

const pool=readPool();
const deck=(hero:HeroClass)=>researchDeck(pool,hero,'aggression',942);
const face={kind:'hero',player:1} as const;
function position(hero:HeroClass,hand:string[],mana:number,seed=107){
  let s=createGame(pool.catalog,[deck(hero),deck('warrior')],{seed,firstPlayer:0});
  for(const actor of [0,1] as const)s=applyAction(s,actor,{type:'mulligan',replace:[]});
  Object.assign(s.players[0],{hand:hand.map((cardId,i)=>({cardId,instanceId:'known'+i})),mana,maxMana:mana});
  return s;
}
function board(s:GameState,player:PlayerId,id:string,stats:Partial<Minion>={}){
  const c=s.catalog[id];assert.equal(c.kind,'minion');
  const unit:Minion={instanceId:'fixture'+s.nextId++,cardId:id,originalOwner:player,attack:c.attack,health:c.health,
    maxHealth:c.health,attacksRemaining:1,keywords:c.keywords??[],...stats};
  s.players[player].board.push(unit);return unit;
}
const spell=(i:number,target?:{kind:'hero';player:PlayerId}|{kind:'minion';instanceId:string}):Action=>
  ({type:'playCard',instanceId:'known'+i,...(target?{target}:{})});

test('403 cards generate legal decks and D413 fixes 135 featured hands and IDs',()=>{
  assert.equal(pool.info.activeCards,403);assert.equal(pool.info.definitions,632);
  for(const hero of HERO_CLASSES)for(const style of ['aggression','synergy','control','legendary'] as const)
    assert.equal(researchDeck(pool,hero,style,135).cards.length,30);
  const regional=approvedEncounters(pool);
  assert.equal(regional.hash,'126178b0a1c84a1cf7fa4e68f01f749adde956d95e7f0695e73294a802850664');
  for(const sample of regional.entries){
    const state=createGame(pool.catalog,[deck('hunter'),sample.deck],{seed:599,seats:[{}, {featuredOpeningCard:sample.featuredCardId}]});
    const view=getPlayerView(state,1);
    assert.equal(view.self.hand.find(card=>card.instanceId===view.self.featuredOpeningId)?.cardId,sample.rewardCardId);
    const action=rankBotActions(view,pool.catalog,1,25,researchOptions(view,'B',sample.deck))[0];
    assert.doesNotThrow(()=>applyAction(state,1,action));
  }
});

test('D412 restored windfury, persistent growth, spell power and owner-turn dream',()=>{
  let s=position('mage',['wind_harpy','gruul','malygos','ysera','flame_sphere'],10);
  for(const [i,id,cost,attack,hp] of [[0,'wind_harpy',6,4,6],[1,'gruul',8,7,8],[2,'malygos',9,5,10],[3,'ysera',9,5,10]] as const){
    const c=s.catalog[id];assert.equal(c.kind,'minion');
    assert.deepEqual([c.cost,c.attack,c.health],[cost,attack,hp]);
    s.players[0].mana=10;s=applyAction(s,0,spell(i));
  }
  const hp=s.players[1].health;
  s.players[0].mana=10;s=applyAction(s,0,spell(4,face));
  assert.equal(hp-s.players[1].health,11);
  s=applyAction(s,0,{type:'endTurn'});
  assert.equal(s.players[0].hand.length,1);
  assert.equal(s.players[0].board.find(unit=>unit.cardId==='gruul')?.attack,8);
  s=applyAction(s,1,{type:'endTurn'});
  assert.equal(s.players[0].board.find(unit=>unit.cardId==='gruul')?.health,10);
  assert.equal(s.players[0].board.find(unit=>unit.cardId==='wind_harpy')?.attacksRemaining,2);
});

test('fixed situations exercise direct damage, exact lethal, AoE, ramp and actual follow-ups',()=>{
  for(const seed of [93271,812997]){
    const direct=position('mage',['flame_sphere'],4,seed);
    const defender=board(direct,1,'river_lizard');
    assert.equal(applyAction(direct,0,spell(0,{kind:'minion',instanceId:defender.instanceId})).players[1].board.length,0);
    assert.equal(applyAction(direct,0,spell(0,face)).players[1].health,24);
    const lethal=position('hunter',[],2,seed);
    board(lethal,0,'river_lizard');lethal.players[1].health=1;
    for(const arm of ['A','B','C','D'] as const){
      const view=getPlayerView(lethal,0);
      const action=rankBotActions(view,pool.catalog,0,25,researchOptions(view,arm,deck('hunter')))[0];
      assert.equal(applyAction(lethal,0,action).winner,0);
    }
    const control=position('mage',['flame_tide'],10,seed);
    board(control,1,'river_lizard');board(control,1,'wolf');
    const cleared=applyAction(control,0,spell(0));
    assert.equal(cleared.players[1].board.length,0);
    const ramp=position('druid',['root_bloom','gruul'],3,seed);
    assert.equal(applyAction(ramp,0,spell(0)).players[0].maxMana,4);
    const draw=position('rogue',['needle_cut','preparation'],6,seed);
    const target=board(draw,1,'wisp',{health:1});
    board(draw,0,'auctioneer');
    const source=deck('rogue');
    draw.players[0].deck=source.cards.slice(0,3).map((cardId,i)=>({cardId,instanceId:'draw'+i}));
    const after=applyAction(draw,0,spell(0,{kind:'minion',instanceId:target.instanceId}));
    assert.equal(after.players[1].board.length,0);
    assert.equal(after.players[0].hand.length,3);
    let sampled=0;
    const rank=()=>{
      const view=getPlayerView(draw,0);
      return rankBotActions(view,pool.catalog,0,25,researchOptions(view,'C',source,count=>{sampled+=count;}));
    };
    const earlier=rank();assert.ok(sampled>0);
    draw.rng^=191;draw.players[0].deck.reverse();draw.players[1].hand.reverse();
    assert.deepEqual(rank(),earlier);
    draw.players[0].deck=[];
    const dry=applyAction(draw,0,spell(0,face));
    assert.ok(dry.players[0].fatigue>0);
    const view=getPlayerView(draw,0);
    assert.deepEqual(rankBotActions(view,pool.catalog,0,25,researchOptions(view,'A',source)),rank());
  }
});

test('D421 is isolated to the opted-in policy and rechecks legal attacks',()=>{
  let earlyPasses=0;
  for(let seed=1;seed<=40;seed++){
    const current=position('hunter',[],0,seed);
    current.revision+=seed-1;
    board(current,0,'river_lizard',{attack:3});
    const view=getPlayerView(current,0);
    if(rankBotActions(view,pool.catalog,0,1,researchOptions(view,'A',deck('hunter')))[0]?.type==='endTurn')earlyPasses++;
    const action=rankBotActions(view,pool.catalog,0,1,researchOptions(view,'P',deck('hunter')))[0];
    assert.equal(action?.type,'attack');
    assert.equal(applyAction(current,0,action).players[1].health,27);
  }
  assert(earlyPasses>0);
  const current=position('hunter',[],0);
  const attacker=board(current,0,'river_lizard',{attack:3});
  const guard=board(current,1,'river_lizard',{keywords:['taunt']});
  const rank=()=>{
    const view=getPlayerView(current,0);
    return rankBotActions(view,pool.catalog,0,25,researchOptions(view,'P',deck('hunter')));
  };
  assert(!rank().some(action=>action.type==='attack'&&action.target.kind==='hero'));
  assert.doesNotThrow(()=>applyAction(current,0,{type:'attack',attackerId:attacker.instanceId,target:{kind:'minion',instanceId:guard.instanceId}}));
  attacker.frozenThroughTurn=current.turn;
  assert.equal(rank()[0]?.type,'endTurn');
});

test('temporary mana fallback skips a wasted coin and retains a coin with a playable follow-up',()=>{
  for(const fixture of [
    {seed:1953092399,candidate:researchDeck(pool,'mage','control',51696448),opponent:researchDeck(pool,'priest','aggression',51717625),wanted:false},
    {seed:1122035907,candidate:researchDeck(pool,'priest','aggression',51703815),opponent:researchDeck(pool,'paladin','legendary',51732111),wanted:true},
  ]){
    const decks=[fixture.opponent,fixture.candidate] as const;
    let state=createGame(pool.catalog,[...decks],{seed:fixture.seed,firstPlayer:0});
    while(state.revision<5){
      const actor=(state.phase==='mulligan'?state.revision:state.activePlayer) as PlayerId;
      const view=getPlayerView(state,actor);
      const action=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,actor===1?'P':'A',decks[actor]))[0];
      state=applyAction(state,actor,action);
    }
    const view=getPlayerView(state,1);
    const rank=(arm:'P'|'G')=>rankBotActions(view,pool.catalog,1,25,researchOptions(view,arm,fixture.candidate))[0];
    const earlier=rank('P'),after=rank('G');
    assert.equal(earlier.type,'playCard');
    assert.equal(view.self.hand.find(item=>item.instanceId===earlier.instanceId)?.cardId,'__coin');
    if(fixture.wanted)assert.deepEqual(after,earlier);
    else assert.equal(after.type,'endTurn');
  }
});

test('patch continuity keeps old journal bytes, restores parent, and resumes a saved batch once',async()=>{
  const root=mkdtempSync(join(tmpdir(),'wayrune-patch-'));
  try{
    const source=deck('hunter'), retired=source.cards[0];
    const original=selectPool(root,pool,{decks:{old:source},policies:{seed:'I262'},scenarios:['opening'],hypotheses:['curve']},'I262');
    await runSession(root,1,1);
    const rootFolder=join(root,'environments',original.id,'runs');
    const [{id:run}]=sessionStatus(root).runs;
    const journal=join(rootFolder,run,'baseline.jsonl');
    const bytes=readFileSync(journal);
    writeFileSync(join(root,'stop.flag'),'stop\n');
    await runSession(root,1,1);
    const after=readFileSync(journal);
    assert.deepEqual(after.subarray(0,bytes.length),bytes);
    assert.equal(after.toString().trim().split('\n').length,2);
    const paths={catalog:join(root,'patch.json'),roster:join(root,'roster.json')};
    const next=pool.cards.map(card=>card.id==='gruul'&&card.kind==='minion'?{...card,cost:9,endAnyTurn:[{kind:'buff' as const,target:'self' as const,attack:2,health:1}]}:card.id==='dream'?{...card,cost:1}:card);
    next.push({...pool.cards.find(card=>card.id==='wolf')!,id:'fixture_added'});
    writeFileSync(paths.catalog,JSON.stringify(next));
    writeFileSync(paths.roster,JSON.stringify({...pool.roster,cardIds:pool.roster.cardIds.filter(id=>id!==retired).concat('fixture_added')}));
    const patched=selectPool(root,readPool(paths));
    assert.equal(patched.parent,original.id);
    assert.equal(patched.info.version,original.info.version);
    assert.notEqual(patched.info.catalogHash,original.info.catalogHash);
    assert.notEqual(patched.info.rosterHash,original.info.rosterHash);
    assert.equal(patched.decks.old.state,'rebuild');
    assert.ok(patched.changes.some(row=>row.id==='dream'));
    assert.ok(patched.changes.some(row=>row.id==='fixture_added'&&row.kind==='added'));
    assert.ok(patched.changes.some(row=>row.id===retired&&row.kind==='retired'));
    assert.equal(sessionStatus(root).runs.length,0);
    assert.deepEqual(readFileSync(journal),after);
    selectPool(root,pool);
    assert.equal(sessionStatus(root).active,original.id);
    assert.deepEqual(readFileSync(journal),after);
    const stale=join(root,'research.lock');
    writeFileSync(stale,'2147483647');
    assert.equal(recoverLock(stale),true);
    assert.equal(existsSync(stale),false);
  }finally{rmSync(root,{recursive:true,force:true});}
});
