import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DEFAULT_REWARD_PATHS} from '../../../packages/reward-path-config.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {collectionBotDeck} from '../../../packages/collection-bot-deck.ts';
import {activeRewardPath,rewardMilestones,rewardPathXp,rewardProgressXp} from '../../../packages/reward-road.ts';
import {buildGrowth,ownedDeck,syncOwned} from '../../../packages/progression.ts';
import {decodeAccountProfile} from '../../../packages/account-profile.ts';
import {decodeGrowthView} from '../../client/src/account-status.ts';
import type {Card} from '../../../packages/engine/src/index.ts';
import {HERO_CLASSES,validateDeck} from '../../../packages/engine/src/index.ts';
import {LocalAccountStore,newProfile} from '../account-store.ts';
import {loadCatalog} from '../server.ts';

const catalog=loadCatalog(),growth=buildGrowth(catalog);

test('all collectible Basics are granted and rarity rounds use every card exactly once',()=>{
  const collectible=Object.values(catalog).filter((card):card is Exclude<Card,{kind:'coin'}>=>card.kind!=='coin'&&card.collectible!==false);
  assert.deepEqual(growth.starterIds,collectible.filter(card=>card.rarity==='basic').map(card=>card.id).sort());
  assert.equal(growth.starterIds.length,133);
  const cards=new Map(collectible.map(card=>[card.id,card]));
  const groups=Object.groupBy(growth.unlocks,item=>cards.get(item.cardId)!.rarity);
  assert.deepEqual(Object.keys(groups),['common','rare','epic','legendary']);
  for(const [rarity,rounds,neutralCount] of [['common',6,40],['rare',5,36],['epic',3,11],['legendary',1,27]] as const){
    const unlocks=groups[rarity]!;
    assert.equal(unlocks.length,rounds*9+neutralCount);
    let start=0;
    for(let round=0;round<rounds;round++){
      assert.deepEqual(unlocks.slice(start,start+9).map(item=>cards.get(item.cardId)!.class),HERO_CLASSES);
      start+=9;
      const count=Math.floor((round+1)*neutralCount/rounds)-Math.floor(round*neutralCount/rounds);
      assert.ok(unlocks.slice(start,start+count).every(item=>cards.get(item.cardId)!.class==='neutral'));
      start+=count;
    }
  }
  const ids=[...growth.starterIds,...growth.unlocks.map(item=>item.cardId)];
  assert.equal(new Set(ids).size,382);
  assert.equal(ids.length,382);
  assert.equal(collectible.filter(card=>!ids.includes(card.id)).length,25);
  assert.equal(growth.rewardPaths?.[1].unlocks.length,0);
});

test('basic presets are legal independent copies, and a single owned card can improve a bot deck',()=>{
  const initial=syncOwned(newProfile(),growth);
  for(const hero of HERO_CLASSES){
    const deck=basicDeck(catalog,hero);
    validateDeck(deck,catalog);
    ownedDeck(deck,catalog,initial);
    assert.equal(deck.cards.length,30);
    assert.deepEqual(collectionBotDeck(catalog,growth,hero,initial),deck);
    deck.cards.pop();
    assert.equal(basicDeck(catalog,hero).cards.length,30);
  }
  const card='spell_tutor',profile={...initial,ownedCards:[...initial.ownedCards,card]};
  const improved=collectionBotDeck(catalog,growth,'mage',profile);
  ownedDeck(improved,catalog,profile);
  assert.ok(improved.cards.includes(card));
  const conditional={...initial,ownedCards:[...initial.ownedCards,'captains_parrot']};
  assert.deepEqual(collectionBotDeck(catalog,growth,'mage',conditional),basicDeck(catalog,'mage'));
});

test('old owned IDs, saved decks and lifetime XP survive reordering and tighter thresholds',()=>{
  const historic=[...basicDeck(catalog,'mage').cards.slice(0,29),'cairne_bloodhoof'];
  const legacy={...newProfile(),xp:28,rank:9,rankWins:2,questGames:14,ownedCards:['cairne_bloodhoof','retired'],decks:[{name:'legacy',deck:{heroClass:'mage' as const,cards:historic}}]};
  const migrated=syncOwned(legacy,growth);
  assert.equal(activeRewardPath(migrated,growth).xp,28);
  assert.deepEqual(migrated.decks,legacy.decks);
  assert.deepEqual([migrated.xp,migrated.rank,migrated.rankWins,migrated.questGames],[28,9,2,14]);
  const changed=buildGrowth(catalog,{}, {},{base:1000,perPower:1000});
  assert.deepEqual(syncOwned(migrated,changed).ownedCards,migrated.ownedCards);
  assert.ok(migrated.ownedCards.includes('retired'));
});

test('configured expansion previews T1100 IDs and retains XP until the completed catalog is available',()=>{
  const [original,expansion]=growth.rewardPaths!;
  assert.deepEqual(decodeGrowthView(growth),growth);
  assert.deepEqual([original.cardIds.length,expansion.cardIds.length],[249,153]);
  assert.deepEqual([rewardPathXp(original),rewardPathXp(expansion)],[24900,15300]);
  assert.deepEqual(rewardMilestones(original).slice(-4).map(r=>[r.xp,r.cards.length]),[[22200,9],[23100,9],[24000,9],[24900,9]]);
  assert.deepEqual(rewardMilestones(expansion).slice(-4).map(r=>[r.xp,r.cards.length]),[[13600,9],[14200,6],[14800,6],[15300,5]]);
  assert.equal(expansion.preview!.cards.filter(card=>card.set==='잿빛 성채').length,30);
  assert.equal(expansion.preview!.cards.filter(card=>card.set==='강철 공방').length,123);
  const waiting=syncOwned({...newProfile(),xp:40275},growth);
  assert.equal(waiting.ownedCards.length,382);
  assert.deepEqual(waiting.rewardRoad?.paths[expansion.id],{xp:15300,complete:false});
  assert.equal(waiting.rewardRoad?.reservedXp,75);
  assert.deepEqual(syncOwned(decodeAccountProfile(waiting),growth),waiting);
});

function fullFixture(){
  const base=catalog.harvest_golem;
  assert.equal(base.kind,'minion');
  // Test card definitions supply IDs and rarity only. The playable catalog
  // continues to use the release's validated card definitions.
  const entries=DEFAULT_REWARD_PATHS[1].previewCards!.map(card=>[card.id,{...base,...card}]);
  return buildGrowth({...catalog,...Object.fromEntries(entries)});
}

test('535-card fixture grants every exact boundary, with no early or duplicate bundle payout',()=>{
  const full=fullFixture();
  const [original,expansion]=full.rewardPaths!;
  const firstLegend=original.unlocks.find(c=>c.xp===22200)!.cardId;
  const profile={...newProfile(),ownedCards:[firstLegend,'retired']};
  const milestones=[
    [0,133],[9400,227],[17500,308],[21300,346],[22200,355],[23100,364],[24000,373],[24900,382],
    [30700,440],[34800,481],[37600,509],[38500,518],[39100,524],[39700,530],[40200,535],
  ];
  for(const [xp,count] of milestones){
    const current=syncOwned({...newProfile(),xp},full);
    assert.equal(current.ownedCards.length,count,`XP ${xp}`);
    assert.equal(activeRewardPath(current,full).path.id,xp<24900?'original':'expansion-1');
  }
  const at=(xp:number)=>syncOwned({...profile,xp},full);
  assert.equal(at(22199).ownedCards.length,348); // Legacy ownership + retired card.
  assert.equal(at(22200).ownedCards.length-at(22199).ownedCards.length,8);
  assert.equal(at(24899).ownedCards.length,374);
  assert.equal(at(24900).rewardRoad?.paths[expansion.id].xp,0);
  assert.equal(at(25000).rewardRoad?.paths[expansion.id].xp,100);
  assert.equal(at(25000).ownedCards.length,384);
  assert.equal(at(40230).rewardRoad?.reservedXp,30);
  const initiallyPending=syncOwned({...newProfile(),xp:40230},growth);
  assert.deepEqual(syncOwned(initiallyPending,full),syncOwned({...newProfile(),xp:40230},full));
});

test('legacy completion is kept, partial independent XP is audited, and prior surplus stays reserved',()=>{
  const full=fullFixture();
  const original=growth.rewardPaths![0], priorPaths={original:{xp:5500,complete:true},'expansion-1':{xp:10,complete:false}};
  const migrated=syncOwned({...newProfile(),xp:5600,ownedCards:[...original.cardIds,'retired'],rank:10,questGames:12,
    rewardRoad:{selectedPathId:'expansion-1',paths:priorPaths}},full);
  assert.equal(migrated.rewardRoad?.legacyCompletionXp?.original,19300);
  assert.deepEqual(migrated.rewardRoad?.paths.original,{xp:5600,complete:true});
  assert.equal(rewardProgressXp(migrated,original),24900);
  assert.deepEqual(migrated.rewardRoad?.migration,{previousPathId:'expansion-1',previousPaths:priorPaths,lifetimeXp:5600});
  assert.equal(activeRewardPath(migrated,full).path.id,'expansion-1');
  assert.equal(migrated.rewardRoad?.paths['expansion-1'].xp,0);
  assert.ok(migrated.ownedCards.includes('retired'));
  assert.deepEqual([migrated.xp,migrated.rank,migrated.questGames],[5600,10,12]);
  assert.deepEqual(syncOwned(decodeAccountProfile(migrated),full),migrated);

  const capped=syncOwned({...newProfile(),xp:40300},full);
  const next={id:'expansion-2',name:'Fixture',cardIds:['new-card'],unlocks:[{cardId:'new-card',power:2,xp:100}],afterCompletion:'accumulate'} as const;
  const future={...full,rewardPaths:[...full.rewardPaths!,{...next,cardIds:[...next.cardIds],unlocks:[...next.unlocks]}]};
  assert.equal(syncOwned(capped,future).rewardRoad?.paths[next.id].xp,0);
  const newXp=syncOwned({...capped,xp:40400},future);
  assert.equal(newXp.rewardRoad?.reservedXp,100);
  assert.ok(newXp.ownedCards.includes('new-card'));
});

test('SQLite settlement crosses the route boundary once and reports newly awarded cards from both routes',async()=>{
  const full=fullFixture(),store=new LocalAccountStore(':memory:',full);
  try{
    const account=await store.register('sequential@example.test','test-password');
    let n=0,profile=account.account.profile;
    // Advance close to the 24,900 XP boundary without bypassing the ledger.
    for(;profile.xp<24840;n++){
      const step=await store.recordMatch(account.account.id,{matchId:`reward-${n}`,rank:25,heroClass:'mage',outcome:'win',eligible:true},full);
      profile=step.profile;
    }
    const match={matchId:'crossing',rank:25,heroClass:'mage' as const,outcome:'win' as const,eligible:true};
    const settled=await store.recordMatch(account.account.id,match,full);
    assert.deepEqual(await store.recordMatch(account.account.id,match,full),settled);
    assert.equal(settled.profile.rewardRoad?.paths['expansion-1'].xp,settled.profile.xp-24900);
    assert.ok(settled.profile.recentMatches![0].unlockedCards!.some(id=>id.startsWith('exp1_')));
  }finally{store.close();}
});
