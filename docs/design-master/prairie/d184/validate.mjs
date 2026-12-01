import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const load=(name)=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const [publicSource,pirateSource]=process.argv.slice(2);
assert.ok(publicSource&&pirateSource,'Provide public and offline pirate source checkouts');
const evidence=load('evidence.json');
const layout=load('../d152-stage-layout.json');
const concepts=load('../prairie-card-concepts-review.json');
const replacements=new Map(load('card-id-reconciliation.json').replacements.map(row=>[row.previousId,row.currentId]));
const file='data/cards/v0.31.0.json';
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
const open=async (root,commit)=>{
  const cwd=resolve(root);
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim(),commit);
  const bytes=readFileSync(resolve(cwd,file));
  assert.equal(sha(bytes),evidence.catalogSha256);
  const entry=path=>import(pathToFileURL(resolve(cwd,path)));
  const engine=await entry('packages/engine/src/index.ts');
  return {base:JSON.parse(bytes),engine,entry};
};
const live=await open(publicSource,evidence.publicCommit);
const pirate=await open(pirateSource,evidence.pirateCommit);
const {PIRATE_CARDS,PIRATE_TOKENS}=await pirate.entry('packages/engine/src/pirate-cards.ts');
const publicCatalog=live.engine.createCatalog(live.base);
const pirateCatalog=pirate.engine.createCatalog([...pirate.base,...PIRATE_CARDS,...PIRATE_TOKENS]);
const nextStages=[1,2,3,4,5].flatMap(i=>load(`chapter-${i}.json`).stages);
const allRewards=new Map(),allExclusive=new Set(),allOpponents=new Set(),allDecks=new Set(),allTemporary=new Set();
const earlyLegendIds=Object.values(concepts.earlyLegendaryOpponentCandidates).flat();
const legendaryAppearances=new Map();
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const expand=counts=>Object.entries(counts).flatMap(([id,count])=>{
  assert.ok(Number.isSafeInteger(count)&&count>=1&&count<=2,id);
  return Array(count).fill(id);
});
const unique=xs=>new Set(xs);
const classRoster=pirate.engine.PLAYABLE_HERO_CLASSES;
let publicDecks=0,pirateDecks=0,cumulative=0,controlledExclusivePlays=0;
const mage=live.engine.strategicDeck(publicCatalog,'mage','practice',184);
const regularResults=new Map(evidence.simulations.map(row=>[row.deckId,row]));
const bossResults=new Map(evidence.bossDeckSmokes.map(row=>[row.bossId,row]));
const recordedRegularCount=regularResults.size,recordedBossCount=bossResults.size;
assert.equal(recordedRegularCount,75);
assert.equal(recordedBossCount,15);

function replay(engine,catalog,deck,enemy,seed,exclusive,featured){
  let state=engine.createGame(catalog,[deck,enemy],{seed,seats:[{exclusiveDeckIds:exclusive},{}]});
  let rng=seed^0x12345678;
  let actionsTaken=0,observedExclusivePlay=false;
  while(state.phase!=='finished'&&actionsTaken<600){
    const actor=state.phase==='mulligan'?(state.players[0].mulliganDone?1:0):state.activePlayer;
    const actions=engine.candidates(state,actor);
    for(let i=actions.length-1;i>0;i--){
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;
      const j=rng%(i+1);
      [actions[i],actions[j]]=[actions[j],actions[i]];
    }
    if(state.phase==='playing')actions.push({type:'endTurn'});
    const previous=state;
    for(const action of actions){
      const played=action.type==='playCard'&&state.players[actor].hand.find(card=>card.instanceId===action.instanceId)?.cardId;
      try{
        state=engine.applyAction(state,actor,action);
      }catch(error){
        if(!(error instanceof engine.RuleError))throw error;
        continue;
      }
      if(featured&&played===featured)observedExclusivePlay=true;
      actionsTaken++;
      break;
    }
    assert.notEqual(state,previous,'No legal replay action');
  }
  assert.equal(state.phase,'finished');
  return {actions:actionsTaken,turn:state.turn,winner:state.winner,reason:state.reason,
    ...(featured?{observedExclusivePlay}:{})};
}

function exerciseExclusive(engine,catalog,heroClass,deck,candidate){
  const card=candidate.definition;
  let game=engine.createGame(catalog,[{heroClass,cards:deck},mage],
    {seed:184,firstPlayer:0,seats:[{exclusiveDeckIds:[card.id]},{}]});
  for(const player of [0,1])game=engine.applyAction(game,player,{type:'mulligan',replace:[]});
  const [owner,enemy]=game.players;
  owner.hand=[{cardId:card.id,instanceId:'exclusive-probe'}];
  owner.mana=10;
  owner.health=20;
  const unit=id=>({instanceId:id,cardId:'recruit',enteredOrder:id==='our-unit'?1:2,attack:1,
    health:8,maxHealth:8,attacksRemaining:0,summonedTurn:0,keywords:[]});
  owner.board=[unit('our-unit')];
  enemy.board=[unit('enemy-unit')];
  game.nextEntryOrder=3;
  const target=card.targetRule?{kind:'minion',instanceId:'enemy-unit'}:undefined;
  game=engine.applyAction(game,0,{type:'playCard',instanceId:'exclusive-probe',target});
  const [after,rival]=game.players;
  assert.equal(after.mana,10-card.cost,card.id);
  if(card.kind==='minion')assert.ok(after.board.some(unit=>unit.cardId===card.id),card.id);
  const effects=card.battlecry??card.effects??[];
  for(const effect of effects)switch(effect.kind){
    case 'armor': assert.equal(after.armor,effect.amount,card.id);break;
    case 'draw': assert.equal(after.hand.length,effect.amount,card.id);break;
    case 'heal': assert.equal(after.health,20+effect.amount,card.id);break;
    case 'buff': assert.equal(after.board[0].attack,1+effect.attack,card.id);break;
    case 'damage': {
      const health=effect.target==='enemyHero'?rival.health:rival.board[0].health;
      assert.equal(health,(effect.target==='enemyHero'?30:8)-effect.amount,card.id);break;
    }
    case 'freeze': assert.ok(rival.board[0].frozenThroughTurn!==undefined,card.id);break;
    default: assert.fail('Unverified effect: '+effect.kind);
  }
  controlledExclusivePlays++;
}
assert.equal(nextStages.length,15);
for(const [i,row] of nextStages.entries()){
  const stage=i+1,official=layout.stages[i];
  assert.equal(row.stage,stage);
  assert.equal(row.chapter,official.chapter);
  assert.equal(row.name,official.name);
  assert.deepEqual(row.temporaryBasicIds,official.temporaryBasicOpponentCardIds);
  assert.deepEqual(row.rewards.neutral,official.neutralRewardCardIds);
  assert.deepEqual(unique(Object.keys(row.rewards.classByHero)),unique(classRoster));
  const classRewards=Object.entries(row.rewards.classByHero);
  for(const [hero,id] of classRewards)assert.equal(pirateCatalog[id].class,hero);
  for(const id of row.rewards.neutral)assert.equal(publicCatalog[id].class,'neutral');
  for(const id of [...classRewards.map(([,id])=>id),...row.rewards.neutral]){
    assert.equal(pirateCatalog[id].rarity,official.rewardRarity,id);
    assert.ok(!allRewards.has(id),`duplicate reward ${id}`);
    allRewards.set(id,stage);
  }
  assert.equal(row.rewards.total,9+row.rewards.neutral.length);
  cumulative+=row.rewards.total;
  assert.equal(row.rewards.cumulative,cumulative);
  assert.equal(row.rewards.firstClearOnly,true);
  assert.equal(row.unlockXp.status,'PROPOSED');
  assert.equal(row.minorBoss.heroPower.runtimeStatus,'NOT_WIRED');
  const declared=new Map(row.exclusiveCards.map(candidate=>[candidate.definition.id,candidate]));
  assert.equal(declared.size,36);
  for(const [id,candidate] of declared){
    assert.ok(!allExclusive.has(id)&&!(id in pirateCatalog),id);
    assert.equal(candidate.definition.collectible,false);
    assert.equal(candidate.status,'PROPOSED');
    allExclusive.add(id);
  }
  const extra=[...declared.values()].map(candidate=>candidate.definition);
  const localPublic=live.engine.createCatalog([...live.base,...extra]);
  const localPirate=pirate.engine.createCatalog([...pirate.base,...PIRATE_CARDS,...PIRATE_TOKENS,...extra]);
  const enemy=live.engine.strategicDeck(publicCatalog,'mage','practice',stage);
  const included=new Set(),localIds=new Set(),legendaryIdentities=new Set();
  const meanCurve=deck=>deck.curve.reduce((total,copies,cost)=>total+copies*cost,0)/30;
  assert.equal(row.regularOpponents.length,9);
  assert.deepEqual(unique(row.regularOpponents.map(opponent=>opponent.heroClass)),unique(classRoster));
  for(const opponent of row.regularOpponents){
    assert.ok(!allOpponents.has(opponent.id));
    allOpponents.add(opponent.id);
    const representative=publicCatalog[opponent.regionalMinionId];
    assert.equal(representative.kind,'minion');
    assert.ok([...row.temporaryBasicIds,...row.rewards.neutral,...row.rewards.earlyAppearanceLegendIds].includes(representative.id));
    if(representative.rarity==='legendary')legendaryIdentities.add(representative.id);
    assert.deepEqual(unique(opponent.decks.map(deck=>deck.style)),unique(['aggro','midrange','control','big']));
    assert.equal(opponent.decks.length,4);
    const aggro=opponent.decks.find(deck=>deck.style==='aggro');
    const big=opponent.decks.find(deck=>deck.style==='big');
    assert.ok(meanCurve(aggro)<meanCurve(big));
    assert.ok(big.curve[6]+big.curve[7]>=5);
    assert.equal(unique(opponent.decks.map(deck=>JSON.stringify(Object.entries(deck.cards)
      .filter(([id])=>id!==deck.exclusiveCardId).sort()))).size,4);
    for(const deck of opponent.decks){
      assert.ok(!allDecks.has(deck.id));
      allDecks.add(deck.id);
      assert.equal(deck.heroClass,opponent.heroClass);
      const ids=expand(deck.cards);
      const card=declared.get(deck.exclusiveCardId);
      assert.deepEqual(card.usage,{stage,heroClass:deck.heroClass,style:deck.style,copies:1,sharedRegularDecks:0,minorBossPool:row.minorBoss.id});
      assert.deepEqual(ids.filter(id=>declared.has(id)),[deck.exclusiveCardId]);
      assert.ok(!localIds.has(deck.exclusiveCardId));
      localIds.add(deck.exclusiveCardId);
      assert.ok(ids.includes(representative.id));
      for(const id of [...deck.opening.cardIds,...deck.finish.cardIds,...deck.keyCardIds])assert.ok(ids.includes(id),id);
      const isPirate=deck.heroClass==='pirate';
      const catalog=isPirate?localPirate:localPublic;
      const engine=isPirate?pirate.engine:live.engine;
      engine.validateDeck({heroClass:deck.heroClass,cards:ids},catalog,new Set([deck.exclusiveCardId]));
      exerciseExclusive(engine,catalog,deck.heroClass,ids,card);
      if(regularResults.has(deck.id)){
        const {deckId,seed,source,...recorded}=regularResults.get(deck.id);
        assert.equal(source,deck.source);
        assert.deepEqual(replay(engine,catalog,{heroClass:deck.heroClass,cards:ids},enemy,seed,
          [deck.exclusiveCardId],deck.exclusiveCardId),recorded,deckId);
        regularResults.delete(deckId);
      }
      assert.deepEqual(deck.curve,Array.from({length:8},(_,b)=>ids.filter(id=>Math.min(7,catalog[id].cost)===b).length));
      if(isPirate){
        pirateDecks++;
        assert.ok(ids.some(id=>PIRATE_CARDS.some(card=>card.id===id)));
      }else publicDecks++;
      ids.forEach(id=>included.add(id));
    }
  }
  assert.equal(localIds.size,36);
  const boss=row.minorBoss,draw=boss.draw;
  const fixed=expand(boss.fixedCards);
  const roles=Object.values(boss.fixedRoles).map(expand);
  assert.deepEqual(roles.map(cards=>cards.length),[8,8,10]);
  assert.deepEqual(roles.flat().sort(),[...fixed].sort());
  assert.ok(!fixed.some(id=>declared.has(id)));
  assert.deepEqual(unique(draw.pool),unique(declared.keys()));
  assert.equal(draw.pool.length,36);
  const price=id=>declared.get(id).definition.cost;
  assert.deepEqual(draw.early,draw.pool.filter(id=>price(id)>=1&&price(id)<=3));
  assert.deepEqual(draw.middle,draw.pool.filter(id=>price(id)>=4&&price(id)<=5));
  const legal=(ids)=>ids.every(id=>declared.has(id))&&unique(ids).size===4&&ids.filter(id=>price(id)>=6).length<=1;
  let choices=0;
  const covered=new Set();
  for(const a of draw.early)for(const b of draw.middle){
    for(const [j,c] of draw.pool.entries())for(const d of draw.pool.slice(j+1)){
      if(!legal([a,b,c,d]))continue;
      choices++;
      [a,b,c,d].forEach(id=>covered.add(id));
    }
  }
  assert.equal(choices,draw.legalOrderedSlotAssignments);
  assert.equal(covered.size,36);
  assert.ok(legal(draw.sample));
  assert.ok(draw.early.includes(draw.sample[0])&&draw.middle.includes(draw.sample[1]));
  assert.deepEqual(expand(boss.sampleCompleteDeck).sort(),[...fixed,...draw.sample].sort());
  // Check every possible exclusive candidate is legal in this seat. Combined
  // samples are all subsets of four distinct neutral cards from this pool.
  for(const id of draw.pool){
    const other=draw.pool.filter(key=>key!==id).slice(0,3);
    const four=[id,...other];
    live.engine.validateDeck({heroClass:boss.heroClass,cards:[...fixed,...four]},localPublic,unique(four));
  }
  const {bossId,power,seed,...recorded}=bossResults.get(boss.id);
  assert.equal(power,'standardClassPowerProxy');
  assert.deepEqual(replay(live.engine,localPublic,{heroClass:boss.heroClass,cards:[...fixed,...draw.sample]},
    enemy,seed,draw.sample),recorded,bossId);
  bossResults.delete(bossId);
  fixed.forEach(id=>{
    included.add(id);
    if(publicCatalog[id].rarity==='legendary')legendaryIdentities.add(id);
  });
  legendaryAppearances.set(stage,legendaryIdentities);
  for(const id of row.temporaryBasicIds){
    assert.equal(publicCatalog[id].class,'neutral');
    assert.equal(publicCatalog[id].rarity,'basic');
    assert.ok(included.has(id)&&!allTemporary.has(id),id);
    allTemporary.add(id);
  }
  for(const [,id] of classRewards)assert.ok(included.has(id),id);
  if(stage<15)for(const id of row.rewards.neutral)assert.ok(included.has(id),id);
}
assert.equal(allOpponents.size,135);
assert.equal(publicDecks,480);
assert.equal(pirateDecks,60);
assert.equal(allExclusive.size,540);
assert.equal(controlledExclusivePlays,540);
assert.equal(allTemporary.size,37);
assert.equal(allRewards.size,249);
assert.equal(cumulative,249);
assert.deepEqual(unique(allRewards.keys()),unique(concepts.cards.filter(row=>row.set==='original')
  .map(row=>replacements.get(row.id)??row.id)));
assert.ok([...allTemporary].every(id=>!allRewards.has(id)));
assert.equal(earlyLegendIds.length,16);
assert.equal(unique(earlyLegendIds).size,16);
for(const stage of [12,13,14]){
  assert.deepEqual(legendaryAppearances.get(stage),unique(concepts.earlyLegendaryOpponentCandidates[stage]));
}
assert.ok(earlyLegendIds.every(id=>allRewards.get(id)===15));
const endLegends=legendaryAppearances.get(15);
assert.equal(endLegends.size,10);
assert.deepEqual(unique([...earlyLegendIds,...endLegends,evidence.deferredFinalBossLegendarySlot]),
  unique(layout.stages[14].neutralRewardCardIds));
assert.equal(sum([publicDecks,pirateDecks]),540);
assert.equal(regularResults.size,0);
assert.equal(bossResults.size,0);
console.log('PASS: 15 stages, 135 opponents, 540 decks and controlled exclusive plays, 15 bosses, 249 rewards, 37 temporary Basic cards, 90 battle replays');
