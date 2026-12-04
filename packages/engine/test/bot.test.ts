import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyAction, createCatalog, createGame, getPlayerView, HERO_CLASSES, rankBotActions, RuleError, starterDeck, BOT_DIFFICULTIES } from '../src/index.ts';
import { applyProjectedAction } from '../src/engine.ts';
import type { GameState, Minion, PlayerId } from '../src/index.ts';
const catalog=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.8.0.json',import.meta.url),'utf8')));
function ready():GameState{
  let s=createGame(catalog,[starterDeck(catalog,'warrior'),starterDeck(catalog,'mage')],{seed:42,firstPlayer:1});
  s=applyAction(s,0,{type:'mulligan',replace:[]});s=applyAction(s,1,{type:'mulligan',replace:[]});
  s.players[1].hand=[];s.players[1].mana=0;return s;
}
function minion(id:string,attack:number,health:number):Minion{return{instanceId:id,cardId:'recruit',attack,health,maxHealth:health,attacksRemaining:1,originalOwner:1};}
test('AI chooses immediate lethal, does not mutate its input',()=>{
  const s=ready();s.players[0].health=3;s.players[1].board=[minion('lethal',4,4)];
  const view=getPlayerView(s,1),before=structuredClone(view),ranked=rankBotActions(view,s.catalog,1);
  assert.deepEqual(view,before);assert.equal(ranked[0].type,'attack');
  assert.equal(applyAction(s,1,ranked[0]).winner,1);
});
test('AI timing observations use evaluated legal moves and the same public-view strategy',()=>{
  const s=ready();
  const decision={legalActions:18,lethal:true};
  rankBotActions(getPlayerView(s,1),s.catalog,1,6,{decision});
  assert.deepEqual(decision,{legalActions:0,lethal:false});
  s.players[0].health=5;
  s.players[1].board=[minion('big',5,6),minion('small',3,4)];
  s.players[0].board=[{...minion('guard',1,3),originalOwner:0,keywords:['taunt']}];
  const view=getPlayerView(s,1);
  const ordinary=rankBotActions(view,s.catalog,1,6);
  assert.deepEqual(rankBotActions(view,s.catalog,1,6,{decision}),ordinary);
  assert.deepEqual(decision,{legalActions:2,lethal:true});
});
test('AI chooses a favorable trade and does not attack through taunt',()=>{
  const s=ready();s.players[1].board=[minion('attacker',5,7)];s.players[0].board=[{...minion('guard',2,3),originalOwner:0,keywords:['taunt']}];
  const [action]=rankBotActions(getPlayerView(s,1),s.catalog,1);
  assert.deepEqual(action,{type:'attack',attackerId:'attacker',target:{kind:'minion',instanceId:'guard'}});
  const next=applyAction(s,1,action);assert.equal(next.players[0].board.length,0);assert.equal(next.players[1].board[0].health,5);
});
test('AI ignores hidden enemy hand, deck order and server RNG; ends an empty turn',()=>{
  const s=ready(),other=structuredClone(s);other.players[0].hand.reverse();other.players[0].deck.reverse();other.rng=999;
  assert.deepEqual(getPlayerView(s,1),getPlayerView(other,1));
  for(const difficulty of BOT_DIFFICULTIES)assert.deepEqual(rankBotActions(getPlayerView(s,1),s.catalog,1,difficulty),rankBotActions(getPlayerView(other,1),other.catalog,1,difficulty));
  assert.deepEqual(rankBotActions(getPlayerView(s,1),s.catalog,1),[{type:'endTurn'}]);
  assert.deepEqual(rankBotActions(getPlayerView(s,0),s.catalog,0),[]);
});
test('opening reply opt-in compares visible attacks without reading the opponent hand', () => {
  const state = ready();
  state.players[1].board = [minion('a', 2, 2), minion('b', 2, 2)];
  state.players[0].board = [{...minion('enemy', 2, 2), originalOwner: 0, keywords: ['stealth']}];
  const hidden = structuredClone(state);
  hidden.players[0].hand.reverse();
  hidden.players[0].deck.reverse();
  hidden.rng = 999;

  const compare = (position: GameState, distinctBoard: boolean) => {
    const observations: Array<[boolean, number]> = [];
    const ranked = rankBotActions(getPlayerView(position, 1), position.catalog, 1, 6, {
      nodeLimit: 16,
      openingReply: {margin: .75, nodesPerMove: 2, closeRootsOnly: true, distinctBoard,
        observe: (changed, gain) => observations.push([changed, gain])},
    });
    return {ranked, observations};
  };
  const ordinaryReply = compare(state, false);
  assert.deepEqual(ordinaryReply.observations, [[false, 0]]);
  assert.deepEqual(compare(state, true).observations, []);
  for (const distinctBoard of [false, true]) {
    assert.deepEqual(compare(state, distinctBoard), compare(hidden, distinctBoard));
  }

  state.players[0].health = 2;
  const lethal = compare(state, true);
  assert.equal(applyAction(state, 1, lethal.ranked[0]).winner, 1);
  assert.deepEqual(lethal.observations, []);
});
test('deeper early search finds a four-action lethal within its configured horizon', () => {
  const state = ready();
  state.players[0].health = 8;
  state.players[1].board = ['a','b','c','d'].map(id => minion(id, 2, 2));
  const decision = {legalActions: 0, lethal: false};
  const opts = {nodeLimit: 6, openingSearch: {nodes: 64, depth: 4}, openingHorizon: 12, decision};
  rankBotActions(getPlayerView(state,1),state.catalog,1,6,{nodeLimit:6,decision});
  assert.equal(decision.lethal,false);
  const [choice] = rankBotActions(getPlayerView(state,1),state.catalog,1,6,opts);
  assert.equal(decision.lethal,true);
  assert.equal(applyAction(state,1,choice).players[0].health,6);
  state.turn=13;
  rankBotActions(getPlayerView(state,1),state.catalog,1,6,opts);
  assert.equal(decision.lethal,false);
});
test('opening tactical search verifies a five-attack lethal in the transition turns', () => {
  let state = ready();
  state.turn = 23;
  state.players[0].health = 10;
  state.players[1].board = ['a','b','c','d','e'].map(id => minion(id, 2, 2));
  const decision = {legalActions:0, lethal:false};
  const opts = {nodeLimit:6, openingHorizon:20, decision,
    openingSearch:{nodes:96,depth:4,exactLethalThrough:30}};
  const concealed = getPlayerView(state,1);
  concealed.opponent.secretCount = 1;
  rankBotActions(concealed,state.catalog,1,6,opts);
  assert.equal(decision.lethal,false);
  for (let attacks = 0; attacks < 5; attacks++) {
    const [action] = rankBotActions(getPlayerView(state,1), state.catalog, 1, 6, opts);
    assert.equal(decision.lethal,true);
    assert.equal(action.type,'attack');
    state = applyAction(state,1,action);
  }
  assert.equal(state.winner,1);
});
test('opening lethal verification distinguishes a projected cannon hit from an exact attack', () => {
  const state = ready();
  state.turn = 16;
  state.revision = 49;
  state.players[1].heroClass = 'pirate';
  state.players[1].mana = 2;
  state.players[0].health = 2;
  state.players[0].board = ['enemy-a', 'enemy-b'].map(id => ({...minion(id, 2, 4), originalOwner:0}));
  const rank = (verify: boolean, secretCount = 0) => {
    const view = getPlayerView(state, 1);
    view.opponent.secretCount = secretCount;
    const decision = {legalActions:0, lethal:false};
    const [first] = rankBotActions(view, state.catalog, 1, 6, {openingHorizon:20, decision,
      openingSearch:{nodes:96, depth:4, positionCopy:'plain', confirmProjectedLethal:verify}});
    return {first, lethal:decision.lethal};
  };

  const projected = rank(false);
  assert.equal(projected.first.type, 'heroPower');
  assert.equal(projected.lethal, true);
  assert.equal(rank(true).lethal, false);

  state.players[1].board = [minion('ready', 2, 4)];
  const exact = rank(true);
  assert.equal(exact.lethal, true);
  assert.equal(applyAction(state, 1, exact.first).winner, 1);
  assert.equal(rank(true, 1).lethal, false);
});
test('opening counterlethal research option prefers a safe trade over a losing face attack', () => {
  const state = ready();
  state.turn = 11;
  state.players[0].heroClass = 'hunter';
  state.players[0].health = 15;
  state.players[0].maxMana = 5;
  state.players[0].board = [minion('enemy-a',3,6), minion('enemy-b',1,8), minion('enemy-c',1,2),
    minion('enemy-d',3,4)].map(card => ({...card, originalOwner:0}));
  state.players[1].health = 8;
  state.players[1].board = [minion('own-a',6,1), minion('own-b',4,3), minion('own-c',2,5)];
  const view = getPlayerView(state,1);
  const search = {nodes:96, depth:4, positionCopy:'plain', visibleReply:true} as const;
  const settings = {openingHorizon:20, openingBalancedBeam:true, openingPruneRoots:true, openingPruneOptions:true};
  assert.deepEqual(rankBotActions(view,state.catalog,1,6,{...settings, openingSearch:search})[0],
    {type:'attack',attackerId:'own-a',target:{kind:'hero',player:0}});
  assert.deepEqual(rankBotActions(view,state.catalog,1,6,{...settings,
    openingSearch:{...search, visibleCounterLethal:true}})[0],
    {type:'attack',attackerId:'own-b',target:{kind:'minion',instanceId:'enemy-d'}});
});
test('opening weapon lethal confirms a complete deterministic sequence after equipping', () => {
  let state = ready();
  const ironAxe = catalog.iron_axe;
  assert(ironAxe.kind === 'weapon');
  state.catalog = createCatalog([...Object.values(catalog).filter(card => card.kind !== 'coin'), {
    ...ironAxe, id:'research_windfury_test', attack:2, windfury:true,
  }]);
  state.turn = 18;
  state.players[0].health = 12;
  state.players[1].mana = 9;
  state.players[1].hand = [{instanceId:'weapon',cardId:'research_windfury_test'}];
  state.players[1].board = [minion('a',3,4), minion('b',5,5)];
  const search = {nodes:12, depth:2, positionCopy:'plain'} as const;
  const decision = {legalActions:0,lethal:false};
  const initialView = getPlayerView(state,1);
  rankBotActions(initialView,state.catalog,1,6,{openingHorizon:20,decision,openingSearch:search});
  assert.equal(decision.lethal,false);
  const settings = {openingHorizon:20,decision,openingSearch:{...search,knownWeaponLethal:true}};
  const secretView = {...initialView,opponent:{...initialView.opponent,secretCount:1}};
  rankBotActions(secretView,state.catalog,1,6,settings);
  assert.equal(decision.lethal,false);
  const drawsOnEquip = createCatalog([...Object.values(catalog).filter(card => card.kind !== 'coin'), {
    ...ironAxe, id:'research_windfury_test', attack:2, windfury:true, battlecry:[{kind:'draw',amount:1}],
  }]);
  rankBotActions(initialView,drawsOnEquip,1,6,settings);
  assert.equal(decision.lethal,false);
  const actions: string[] = [];
  for (let index = 0; index < 5; index++) {
    const [action] = rankBotActions(getPlayerView(state,1),state.catalog,1,6,settings);
    assert.equal(decision.lethal,true);
    actions.push(action.type);
    state = applyAction(state,1,action);
  }
  assert.deepEqual(actions,['playCard','attack','attack','heroAttack','heroAttack']);
  assert.equal(state.winner,1);
});
test('opening clear forecast avoids scheduling the loss of a stronger friendly board', () => {
  const state = ready();
  state.catalog = createCatalog([...Object.values(catalog).filter(card => card.kind !== 'coin'), {
    id:'future_clear', kind:'minion', name:'Future Clear', class:'neutral', rarity:'basic', cost:2,
    attack:0, health:6, tribe:'none', startTurn:[{kind:'destroy', target:'allMinions'}], description:'',
  }]);
  state.players[1].board = [{...minion('ahead',4,5), attacksRemaining:0}];
  state.players[1].hand = [{instanceId:'clear', cardId:'future_clear'}];
  state.players[1].mana = 2;
  const view = getPlayerView(state,1);
  const search = {nodes:96, depth:4, positionCopy:'plain'} as const;
  const reference = rankBotActions(view,state.catalog,1,6,{openingSearch:search})[0];
  assert.equal(reference.type,'playCard');
  assert.equal(reference.instanceId,'clear');
  const improved = rankBotActions(view,state.catalog,1,6,{openingSearch:{...search,forecastStartOfTurnClears:true}})[0];
  assert.equal(improved.type,'heroPower');
});
test('leftover-mana secret forecast sees a visible attack into a funded trap', () => {
  const active=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.23.0.json',import.meta.url),'utf8')));
  let state=createGame(active,[starterDeck(active,'warrior'),starterDeck(active,'hunter')],{seed:42,firstPlayer:1});
  state=applyAction(state,0,{type:'mulligan',replace:[]});
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  state.turn=9;state.players[0].maxMana=4;
  state.players[0].board=['enemy-a','enemy-b'].map(id=>({...minion(id,2,2),attacksRemaining:0,originalOwner:0}));
  state.players[1].board=[];state.players[1].health=6;
  state.players[1].hand=[{instanceId:'trap',cardId:'fire_trap'}];
  state.players[1].mana=state.players[1].maxMana=2;state.players[1].heroPowerUsed=true;
  const view=getPlayerView(state,1);
  const search={nodes:96,depth:4,positionCopy:'plain',visibleReply:true} as const;
  const settings={openingHorizon:20,openingBalancedBeam:true,openingPruneRoots:true,openingPruneOptions:true};
  const [ordinary]=rankBotActions(view,active,1,6,{...settings,openingSearch:search});
  assert.deepEqual(ordinary,{type:'endTurn'});
  const [candidate]=rankBotActions(view,active,1,6,{...settings,openingSearch:{...search,forecastPassSecret:true}});
  assert.equal(candidate.type,'playCard');
  const armed=applyAction(applyAction(state,1,candidate),1,{type:'endTurn'});
  const result=applyAction(armed,0,{type:'attack',attackerId:'enemy-a',target:{kind:'hero',player:1}});
  assert.equal(result.players[0].board.length,0);
  assert.equal(result.players[1].health,6);
});

test('plain bot position copies preserve legal results and early action rankings', () => {
  const state = ready();
  state.players[0].board = [{...minion('guard',2,4), originalOwner:0, keywords:['taunt']}];
  state.players[1].board = ['a','b','c'].map(id => minion(id,2,3));
  state.players[1].hand = [{instanceId:'buffed', cardId:'recruit', handKeywords:['taunt']}];
  state.players[1].mana = 4;
  const opts = {nodeLimit:6, openingSearch:{nodes:96,depth:4}, openingHorizon:20,
    openingPruneRoots:true, openingPruneOptions:true, openingBalancedBeam:true};
  const view = getPlayerView(state,1);
  const ranked = rankBotActions(view,state.catalog,1,6,opts);
  assert.deepEqual(rankBotActions(view,state.catalog,1,6,{...opts,
    openingSearch:{...opts.openingSearch,positionCopy:'plain'}}),ranked);
  assert.deepEqual(applyProjectedAction(state,1,ranked[0]),applyAction(state,1,ranked[0]));
  const snapshot = getPlayerView(state,1);
  const illegal = {type:'attack',attackerId:'a',target:{kind:'hero',player:0}};
  assert.throws(() => applyProjectedAction(state,1,illegal), RuleError);
  assert.deepEqual(getPlayerView(state,1),snapshot);
});
test('early research separates expiring attack from durable board value', () => {
  const state=ready();
  const testCard={id:'t032_test_attack',name:'공격력 실험',kind:'spell',class:'mage',rarity:'common',cost:1,
    description:'이번 턴에만 공격력 증가.',targetRule:'friendlyMinion',effects:[{kind:'temporaryAttack',target:'chosen',amount:4}]};
  state.catalog=createCatalog([...Object.values(catalog).filter(card=>card.kind!=='coin'),testCard]);
  state.players[1].mana=1;
  state.players[1].hand=[{instanceId:'buff',cardId:testCard.id}];
  state.players[1].board=[{...minion('unit',1,3),attacksRemaining:0}];
  const openingSearch={nodes:96,depth:4,positionCopy:'plain'} as const;
  const current=getPlayerView(state,1);
  assert.equal(rankBotActions(current,state.catalog,1,6,{openingSearch})[0].type,'playCard');
  const options={openingSearch:{...openingSearch,separateExpiringAttack:true}};
  assert.equal(rankBotActions(current,state.catalog,1,6,options)[0].type,'endTurn');

  state.players[1].board[0].attacksRemaining=1;
  state.players[0].health=4;
  const [buff]=rankBotActions(getPlayerView(state,1),state.catalog,1,6,options);
  assert.equal(buff.type,'playCard');
  const buffed=applyAction(state,1,buff);
  const [attack]=rankBotActions(getPlayerView(buffed,1),buffed.catalog,1,6,options);
  assert.equal(applyAction(buffed,1,attack).winner,1);
});

test('early root filter preserves lethal through an immune taunt', () => {
  const state = ready();
  state.players[1].board = [minion('attacker', 4, 4)];
  state.players[0].health = 3;
  state.players[0].board = [{...minion('guard', 2, 2), originalOwner: 0,
    keywords: ['taunt'], immuneThisTurn: true}];
  const [action] = rankBotActions(getPlayerView(state, 1), state.catalog, 1, 6, {
    nodeLimit: 16, openingBalancedBeam: true, openingPruneOptions: true, openingPruneRoots: true,
  });
  assert.equal(applyAction(state, 1, action).winner, 1);
});
test('early root filter preserves two copies with different hand buffs', () => {
  const state = ready();
  state.players[1].mana = 10;
  state.players[1].hand = [
    {instanceId: 'ordinary', cardId: 'recruit'},
    {instanceId: 'buffed', cardId: 'recruit', handAttack: 3},
  ];
  const plays = rankBotActions(getPlayerView(state, 1), state.catalog, 1, 6, {
    nodeLimit: 16, openingBalancedBeam: true, openingPruneRoots: true,
  }).flatMap(action => action.type === 'playCard' ? [action.instanceId] : []);
  assert.deepEqual([...new Set(plays)].sort(), ['buffed', 'ordinary']);
});
test('beginner sometimes misses lethal; normal and expert always take visible immediate lethal',()=>{
  const s=ready();s.players[0].health=3;s.players[1].board=[minion('lethal',4,4)];
  let passed=0;
  for(let i=0;i<40;i++){
    s.revision=i;
    const view=getPlayerView(s,1);
    if(rankBotActions(view,s.catalog,1,1)[0].type==='endTurn')passed++;
    for(const difficulty of [3,4,5] as const)assert.equal(applyAction(s,1,rankBotActions(view,s.catalog,1,difficulty)[0]).winner,1);
  }
  assert.ok(passed>0&&passed<40);
});
test('easy varies among beneficial actions while normal selects the best immediate one',()=>{
  const s=ready();s.players[1].board=[minion('big',5,6),minion('small',2,4)];
  let pickedSmall=0;
  for(let i=0;i<40;i++){
    s.revision=i;const view=getPlayerView(s,1),easy=rankBotActions(view,s.catalog,1,2)[0],normal=rankBotActions(view,s.catalog,1,3)[0];
    assert.ok(easy.type==='attack');assert.equal(normal.type==='attack'?normal.attackerId:'','big');
    if(easy.attackerId==='small')pickedSmall++;
  }
  assert.ok(pickedSmall>0&&pickedSmall<40);
});
test('hard examines alternative placements for adjacency effects',()=>{
  const s=ready();s.players[1].mana=3;s.players[1].hand=[{instanceId:'captain',cardId:'banner_captain'}];
  s.players[1].board=[minion('a',1,2),minion('b',1,2),minion('c',1,2)].map(m=>({...m,attacksRemaining:0}));
  const view=getPlayerView(s,1),normal=rankBotActions(view,s.catalog,1,3),hard=rankBotActions(view,s.catalog,1,4);
  assert.equal(normal.filter(a=>a.type==='playCard').length,1);
  const placements=hard.filter(a=>a.type==='playCard');
  assert.equal(placements.length,4);assert.ok(placements[0].position===1||placements[0].position===2);
  const after=applyAction(s,1,placements[0]);assert.equal(after.players[1].board.filter(m=>m.cardId==='recruit'&&m.attack===2).length,2);
});
test('expert searches two moves to clear a guard and preserve lethal damage',()=>{
  const s=ready();s.players[0].health=5;
  s.players[1].board=[minion('big',5,6),minion('small',3,4)];
  s.players[0].board=[{...minion('guard',1,3),originalOwner:0,keywords:['taunt']}];
  const view=getPlayerView(s,1);
  assert.deepEqual(rankBotActions(view,s.catalog,1,4)[0],{type:'attack',attackerId:'big',target:{kind:'minion',instanceId:'guard'}});
  const first=rankBotActions(view,s.catalog,1,5)[0];
  assert.deepEqual(first,{type:'attack',attackerId:'small',target:{kind:'minion',instanceId:'guard'}});
  const after=applyAction(s,1,first);
  assert.equal(applyAction(after,1,rankBotActions(getPlayerView(after,1),s.catalog,1,5)[0]).winner,1);
});
test('level 25 finds three-attack lethal through taunt',()=>{
  const s=ready();s.players[0].health=5;
  s.players[0].board=[{...minion('guard',1,4),originalOwner:0,keywords:['taunt']}];
  s.players[1].board=[minion('big',5,6),minion('a',2,3),minion('b',2,3)];
  let current=s;
  for(let i=0;i<3;i++)current=applyAction(current,1,rankBotActions(getPlayerView(current,1),current.catalog,1,25)[0]);
  assert.equal(current.winner,1);
});
test('adaptive policy sees secret count but never the actual enemy secret or server RNG',()=>{
  const active=createCatalog(JSON.parse(readFileSync(new URL('../../../data/cards/v0.23.0.json',import.meta.url),'utf8')));
  let s=createGame(active,[starterDeck(active,'mage'),starterDeck(active,'mage')],{seed:926,firstPlayer:1});s=applyAction(s,0,{type:'mulligan',replace:[]});s=applyAction(s,1,{type:'mulligan',replace:[]});
  s.players[0].secrets=[{cardId:'ice_block',instanceId:'private-a'}];s.players[0].health=5;
  s.players[1].hand=[{cardId:'flame_sphere',instanceId:'spell'}];s.players[1].mana=6;s.players[1].board=[minion('ready',5,6)];
  const other=structuredClone(s);other.players[0].secrets=[{cardId:'mirror_entity',instanceId:'private-b'}];other.rng=123456;
  const a=getPlayerView(s,1),b=getPlayerView(other,1);assert.deepEqual(a,b);
  const results=rankBotActions(a,s.catalog,1,25,{policyVersion:2});assert.deepEqual(results,rankBotActions(b,other.catalog,1,25,{policyVersion:2}));assert.deepEqual(rankBotActions(a,s.catalog,1,25),results);assert.ok(results.length);
  assert.ok(results.some(x=>x.type!=='endTurn'));
  const experimental=rankBotActions(a,s.catalog,1,25,{policyVersion:3});assert.deepEqual(experimental,rankBotActions(b,other.catalog,1,25,{policyVersion:3}));assert.ok(experimental.length);
  assert.ok(experimental.some(action=>{try{applyAction(s,1,action);return true;}catch{return false;}}));
});
test('every difficulty finishes a full match using legal actions',{timeout:120000},()=>{
  for(const difficulty of BOT_DIFFICULTIES){
    let s=createGame(catalog,[starterDeck(catalog,'mage'),starterDeck(catalog,'hunter')],{seed:2014+difficulty});
    for(let step=0;step<600&&s.phase!=='finished';step++){
      const actor:PlayerId=s.phase==='mulligan'?(s.players[0].mulliganDone?1:0):s.activePlayer;
      const actions=rankBotActions(getPlayerView(s,actor),s.catalog,actor,actor===0?difficulty:3,{nodeLimit:36,responseLimit:0});
      let after:GameState|undefined;
      for(const action of actions){try{after=applyAction(s,actor,action);break;}catch(e){if(!(e instanceof RuleError))throw e;}}
      assert.ok(after);s=after;
      for(const p of s.players)assert.ok(p.board.length<=7&&p.hand.length<=10&&p.mana>=0&&p.mana<=10&&p.health>=0&&p.health<=30);
    }
    assert.equal(s.phase,'finished',`difficulty ${difficulty}`);
  }
});
test('nine full AI versus AI games finish, exercising all hero classes',{timeout:120000},()=>{
  let attacks=0,plays=0,powers=0;
  for(let i=0;i<HERO_CLASSES.length;i++){
    let s=createGame(catalog,[starterDeck(catalog,HERO_CLASSES[i]),starterDeck(catalog,HERO_CLASSES[(i+4)%9])],{seed:2014+i});
    for(let step=0;step<600&&s.phase!=='finished';step++){
      const actor:PlayerId=s.phase==='mulligan'?(s.players[0].mulliganDone?1:0):s.activePlayer;
      const actions=rankBotActions(getPlayerView(s,actor),s.catalog,actor);let next:GameState|undefined;
      for(const action of actions){try{next=applyAction(s,actor,action);if(action.type==='attack'||action.type==='heroAttack')attacks++;if(action.type==='playCard')plays++;if(action.type==='heroPower')powers++;break;}catch(e){if(!(e instanceof RuleError))throw e;}}
      assert.ok(next,'AI must make progress');s=next;
      for(const p of s.players){assert.ok(p.board.length<=7&&p.hand.length<=10&&p.mana<=10&&p.mana>=0);assert.ok(p.health>=0&&p.health<=30);}
    }
    assert.equal(s.phase,'finished',HERO_CLASSES[i]);
  }
  assert.ok(plays>30&&attacks>30&&powers>5);
});


test('opponent sampling cache preserves fixed-node ranking and never shares mutable catalog definitions',()=>{
  const s=ready();
  s.players[0].board=[{...minion('guard',2,4),originalOwner:0,keywords:['taunt']}];
  s.players[1].board=[minion('attacker',3,5),minion('other',2,2)];
  s.players[1].mana=5;
  s.players[1].hand=[{instanceId:'known',cardId:'recruit'}];
  const view=getPlayerView(s,1),original=structuredClone(view);
  for(const policyVersion of [1,2,3] as const){
    const settings={policyVersion,nodeLimit:100,responseLimit:3};
    const cold=rankBotActions(view,structuredClone(s.catalog),1,25,settings);
    const first=rankBotActions(view,s.catalog,1,25,settings);
    const warm=rankBotActions(view,s.catalog,1,25,settings);
    assert.deepEqual(warm,first);
    assert.deepEqual(first,cold);
    assert.ok(first.length);
  }
  assert.deepEqual(view,original);
});
