import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../card-store.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {collectionBotDeck} from '../../../packages/collection-bot-deck.ts';
import {activeRewardPath,rewardMilestones,rewardPathXp,rewardProgressXp,rewardXpRemaining} from '../../../packages/reward-road.ts';
import {DEFAULT_REWARD_PATHS} from '../../../packages/reward-path-config.ts';
import {buildGrowth,ownedDeck,syncOwned} from '../../../packages/progression.ts';
import {decodeAccountProfile} from '../../../packages/account-profile.ts';
import {decodeGrowthView} from '../../client/src/account-status.ts';
import type {Card} from '../../../packages/engine/src/index.ts';
import {HERO_CLASSES,validateDeck} from '../../../packages/engine/src/index.ts';
import {LocalAccountStore,newProfile} from '../account-store.ts';
import {loadCatalog} from '../server.ts';

const catalog=loadCatalog(),growth=buildGrowth(catalog);
const partial=buildGrowth(new CardStore().read('v0.26.0.json').catalog);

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
  assert.equal(collectible.filter(card=>!ids.includes(card.id)).length,153);
  assert.equal(growth.rewardPaths?.[1].unlocks.length,153);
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
  ownedDeck(collectionBotDeck(catalog,growth,'mage',conditional),catalog,conditional);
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
  const [original,expansion]=partial.rewardPaths!;
  assert.deepEqual(decodeGrowthView(partial),partial);
  assert.deepEqual([original.cardIds.length,expansion.cardIds.length],[249,153]);
  assert.deepEqual([rewardPathXp(original),rewardPathXp(expansion)],[69600,46000]);
  assert.deepEqual(rewardMilestones(original).slice(-4).map(r=>[r.xp,r.cards.length]),[[48000,9],[55200,9],[62400,9],[69600,9]]);
  assert.deepEqual(rewardMilestones(expansion).slice(-4).map(r=>[r.xp,r.cards.length]),[[32400,9],[37200,6],[42000,6],[46000,5]]);
  assert.equal(expansion.preview!.cards.filter(card=>card.set==='잿빛 성채').length,30);
  assert.equal(expansion.preview!.cards.filter(card=>card.set==='강철 공방').length,123);
  const waiting=syncOwned({...newProfile(),xp:115675},partial);
  assert.equal(waiting.ownedCards.length,382);
  assert.deepEqual(waiting.rewardRoad?.paths[expansion.id],{xp:46000,complete:false});
  assert.equal(waiting.rewardRoad?.reservedXp,75);
  assert.deepEqual(syncOwned(decodeAccountProfile(waiting),partial),waiting);
});

test('the 535-card playable catalog grants every exact boundary, with no early or duplicate bundle payout',()=>{
  const full=growth;
  const [original,expansion]=full.rewardPaths!;
  const firstLegend=original.unlocks.find(c=>c.xp===48000)!.cardId;
  const profile={...newProfile(),ownedCards:[firstLegend,'retired']};
  const milestones=[
    [0,133],[100,134],[9400,227],[9600,228],[25600,308],[26000,309],[40800,346],
    [48000,355],[55200,364],[62400,373],[69600,382],
    [75400,440],[83600,481],[94800,509],[102000,518],[106800,524],[111600,530],[115600,535],
  ];
  for(const [xp,count] of milestones){
    const current=syncOwned({...newProfile(),xp},full);
    assert.equal(current.ownedCards.length,count,`XP ${xp}`);
    assert.equal(activeRewardPath(current,full).path.id,xp<69600?'original':'expansion-1');
  }
  const at=(xp:number)=>syncOwned({...profile,xp},full);
  assert.equal(at(47199).ownedCards.length,348); // Prepaid card plus retired card.
  assert.equal(at(47200).ownedCards.length-at(47199).ownedCards.length,8);
  assert.equal(at(68799).ownedCards.length,374);
  assert.equal(at(68800).rewardRoad?.paths[expansion.id].xp,0);
  assert.equal(at(68900).rewardRoad?.paths[expansion.id].xp,100);
  assert.equal(at(68900).ownedCards.length,384);
  assert.equal(at(114830).rewardRoad?.reservedXp,30);
  const initiallyPending=syncOwned({...newProfile(),xp:115630},partial);
  assert.deepEqual(syncOwned(initiallyPending,full),syncOwned({...newProfile(),xp:115630},full));
});

test('legacy completion is kept, partial independent XP is audited, and prior surplus stays reserved',()=>{
  const full=growth;
  const original=growth.rewardPaths![0], priorPaths={original:{xp:5500,complete:true},'expansion-1':{xp:10,complete:false}};
  const migrated=syncOwned({...newProfile(),xp:5600,ownedCards:[...original.cardIds,'retired'],rank:10,questGames:12,
    rewardRoad:{selectedPathId:'expansion-1',paths:priorPaths}},full);
  assert.equal(migrated.rewardRoad?.prepaid?.original.spentXp,5600);
  assert.deepEqual(migrated.rewardRoad?.paths.original,{xp:5600,complete:true});
  assert.equal(rewardProgressXp(migrated,original),69600);
  assert.deepEqual(migrated.rewardRoad?.migration,{previousPathId:'expansion-1',previousPaths:priorPaths,lifetimeXp:5600});
  assert.equal(activeRewardPath(migrated,full).path.id,'expansion-1');
  assert.equal(migrated.rewardRoad?.paths['expansion-1'].xp,0);
  assert.ok(migrated.ownedCards.includes('retired'));
  assert.deepEqual([migrated.xp,migrated.rank,migrated.questGames],[5600,10,12]);
  assert.deepEqual(syncOwned(decodeAccountProfile(migrated),full),migrated);

  const capped=syncOwned({...newProfile(),xp:115700},full);
  const next={id:'expansion-2',name:'Fixture',cardIds:['new-card'],unlocks:[{cardId:'new-card',power:2,xp:100}],afterCompletion:'accumulate'} as const;
  const future={...full,rewardPaths:[...full.rewardPaths!,{...next,cardIds:[...next.cardIds],unlocks:[...next.unlocks]}]};
  assert.equal(syncOwned(capped,future).rewardRoad?.paths[next.id].xp,0);
  const newXp=syncOwned({...capped,xp:115800},future);
  assert.equal(newXp.rewardRoad?.reservedXp,100);
  assert.ok(newXp.ownedCards.includes('new-card'));
});

test('flat pricing migration preserves the unspent balance on partial legendary bundles and already-complete roads',()=>{
  const [original,expansion]=growth.rewardPaths!;
  const oldOwned=original.unlocks.slice(0,213).map(card=>card.cardId);
  const old={...newProfile(),xp:22199,ownedCards:oldOwned,rewardRoad:{schema:2 as const,selectedPathId:'original',
    paths:{original:{xp:22199,complete:false},'expansion-1':{xp:0,complete:false}},reservedXp:0,legacyCompletionXp:{}}};
  const migrated=syncOwned(decodeAccountProfile(old),growth);
  assert.equal(migrated.xp,22199);
  assert.equal(migrated.rewardRoad?.prepaid?.original.spentXp,21300);
  assert.equal(rewardProgressXp(migrated,original),41699);
  assert.equal(rewardXpRemaining(migrated,original,48000),6301);
  assert.equal(migrated.ownedCards.length,346);
  assert.equal(syncOwned({...migrated,xp:28499},growth).ownedCards.length,346);
  const earned=syncOwned({...migrated,xp:28500},growth);
  assert.equal(earned.ownedCards.length,355);
  assert.deepEqual(syncOwned(decodeAccountProfile(earned),growth),earned);

  const afterOriginal=syncOwned({...old,xp:25050,ownedCards:[...original.cardIds,expansion.unlocks[0].cardId],
    rewardRoad:{...old.rewardRoad,selectedPathId:expansion.id,paths:{original:{xp:24900,complete:true},[expansion.id]:{xp:150,complete:false}}}},growth);
  assert.equal(rewardProgressXp(afterOriginal,original),69600);
  assert.equal(rewardProgressXp(afterOriginal,expansion),150);
  assert.equal(afterOriginal.rewardRoad?.prepaid?.[expansion.id].spentXp,100);
  assert.equal(afterOriginal.ownedCards.length,383);
  assert.equal(syncOwned({...afterOriginal,xp:25100},growth).ownedCards.length,384);

  const finished=syncOwned({...old,xp:40300,ownedCards:[...original.cardIds,...expansion.cardIds],
    rewardRoad:{...old.rewardRoad,selectedPathId:expansion.id,reservedXp:100,
      paths:{original:{xp:24900,complete:true},[expansion.id]:{xp:15300,complete:true}}}},growth);
  assert.equal(finished.rewardRoad?.paths[expansion.id].complete,true);
  assert.equal(rewardProgressXp(finished,expansion),46000);
  assert.equal(finished.rewardRoad?.reservedXp,100);
  assert.deepEqual(syncOwned(decodeAccountProfile(finished),growth),finished);
});

test('a completed independent legacy route stays complete behind an unfinished route',()=>{
  const [original,expansion]=growth.rewardPaths!;
  const old={...newProfile(),xp:15300,ownedCards:expansion.cardIds,rewardRoad:{
    selectedPathId:original.id,paths:{[original.id]:{xp:0,complete:false},[expansion.id]:{xp:15300,complete:true}}}};
  const current=syncOwned(old,growth);
  assert.equal(current.rewardRoad?.paths[expansion.id].complete,true);
  assert.equal(rewardProgressXp(current,expansion),46000);
  assert.equal(rewardProgressXp(current,original),0);
  assert.deepEqual(syncOwned(decodeAccountProfile(current),growth),current);
});

test('a future reward path derives its price from the registered card rarities',()=>{
  const selection=growth.unlocks.filter(card=>[100,200,400,800].includes(card.costXp!));
  const cardIds=[100,200,400,800].map(cost=>selection.find(card=>card.costXp===cost)!.cardId);
  const future=buildGrowth(catalog,{}, {},undefined,[...DEFAULT_REWARD_PATHS,{id:'expansion-future',name:'Future',cardIds,order:{}}]);
  const path=future.rewardPaths!.at(-1)!;
  assert.equal(rewardPathXp(path),1500);
  assert.deepEqual(path.unlocks.map(card=>card.costXp),[100,200,400,800]);
  assert.deepEqual(decodeGrowthView(future),future);
  const malformed=structuredClone(future);
  malformed.rewardPaths!.at(-1)!.unlocks.at(-1)!.costXp=100;
  assert.throws(()=>decodeGrowthView(malformed));
});

test('SQLite settlement crosses the route boundary once and reports newly awarded cards from both routes',async()=>{
  const full=growth,store=new LocalAccountStore(':memory:',full);
  try{
    const account=await store.register('sequential@example.test','test-password');
    let n=0,profile=account.account.profile;
    // Advance close to the 69,600 XP boundary without bypassing the ledger.
    for(;profile.xp<69540;n++){
      const step=await store.recordMatch(account.account.id,{matchId:`reward-${n}`,rank:25,heroClass:'mage',outcome:'win',eligible:true},full);
      profile=step.profile;
    }
    const match={matchId:'crossing',rank:25,heroClass:'mage' as const,outcome:'win' as const,eligible:true};
    const settled=await store.recordMatch(account.account.id,match,full);
    assert.deepEqual(await store.recordMatch(account.account.id,match,full),settled);
    assert.equal(settled.profile.rewardRoad?.paths['expansion-1'].xp,settled.profile.xp-69600);
    assert.ok(settled.profile.recentMatches![0].unlockedCards!.some(id=>id.startsWith('exp1_')));
  }finally{store.close();}
});

test('developer-only expansions freeze ownership and progress while preserving XP and saved decks',()=>{
  const [original,expansion]=growth.rewardPaths!;
  const playerGrowth={...growth,expansionsDeveloperOnly:true as const};
  const fresh=syncOwned({...newProfile(),xp:rewardPathXp(original)+350},playerGrowth);
  assert.equal(fresh.ownedCards.length,382);
  assert.equal(activeRewardPath(fresh,playerGrowth).path.id,'original');
  assert.deepEqual(fresh.rewardRoad?.paths[expansion.id],{xp:0,complete:false});
  assert.equal(syncOwned(fresh,growth).ownedCards.length,385);
  const historic=syncOwned({...newProfile(),xp:rewardPathXp(original)+350},growth);
  const expansionId=expansion.unlocks[0].cardId;
  const deck={heroClass:'warrior' as const,cards:[expansionId,...basicDeck(catalog,'warrior').cards.slice(1)]};
  const saved={...historic,decks:[{name:'Historical',deck}],xp:historic.xp+1000};
  const locked=syncOwned(saved,playerGrowth);
  assert.deepEqual(locked.ownedCards,historic.ownedCards);
  assert.deepEqual(locked.decks,saved.decks);
  assert.deepEqual(locked.rewardRoad?.paths[expansion.id],historic.rewardRoad?.paths[expansion.id]);
  assert.equal(locked.xp,saved.xp);
  assert.deepEqual(syncOwned(decodeAccountProfile(locked),playerGrowth),locked);
  assert.throws(()=>ownedDeck(deck,catalog,locked,true),/개발자 모드/);
  assert.ok(!collectionBotDeck(catalog,playerGrowth,'warrior',locked).cards.some(id=>expansion.cardIds.includes(id)));
  assert.deepEqual(syncOwned(locked,growth).ownedCards,syncOwned(saved,growth).ownedCards);
});
