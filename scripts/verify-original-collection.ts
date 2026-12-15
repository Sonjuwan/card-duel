import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basicDeck} from '../packages/basic-decks.ts';
import {createCatalog} from '../packages/engine/src/index.ts';
import type {HeroClass} from '../packages/engine/src/index.ts';
import {
  beginRegionalSearch, candidateCards, candidateOwnedDeck, collectionRegions, newRegionalProgress,
  regionalActiveQuest, regionalClassUnlockOrder, regionalDistribution, regionalOpponents,
  regionalQuestBonusXp, regionalWinsPerQuest, regionalXpPerUnlock, regionalXpPerWin, settleRegionalBattle
} from '../packages/campaign/regional-adventure.ts';
import type {RegionalProgress} from '../packages/campaign/regional-adventure.ts';
import roster from '../data/designs/dec10-base/roster.json' with {type:'json'};

const catalog=createCatalog(JSON.parse(readFileSync(new URL('../data/cards/'+roster.version+'.json',import.meta.url),'utf8')));
const heroes:HeroClass[]=['warrior','shaman','rogue','paladin','hunter','druid','warlock','mage','priest'];
const cards=candidateCards(catalog);
const active=new Set(cards.map(c=>c.id));
assert.equal(active.size,roster.cardIds.length,'missing or duplicate active ID');
const basic=cards.filter(c=>c.rarity==='basic').map(c=>c.id);
const quests=heroes.flatMap(hero=>regionalClassUnlockOrder(catalog,hero,[]).map(c=>c.id));
const regional=regionalOpponents.map(e=>e.rewardCardId);
const obtainable=[...basic,...quests,...regional];
assert.equal(obtainable.length,active.size);
assert.deepEqual(new Set(obtainable),active,'every card must have exactly one acquisition route');

const distances:string[]=[];
const tiers=['basic','common','rare','epic','legendary'];
for(const hero of ['neutral',...heroes]){
  const expected=hero==='neutral'?[67,63,54,45,36]:[13,8,7,4,2];
  tiers.forEach((tier,i)=>{
    const n=cards.filter(c=>c.class===hero&&c.rarity===tier).length;
    if(n!==expected[i])distances.push(hero+' '+tier+' '+n+'/'+expected[i]);
  });
}

// Exercise the real deck, search, saved ticket and settlement paths. Combat outcomes are fixed.
function collect(strategy:'quest'|'mage'){
  let progress=newRegionalProgress();
  for(const region of collectionRegions){
    const ids=Object.values(region.slots).flat();
    for(const id of ids){
      const hero=strategy==='mage'?'mage':regionalActiveQuest(progress).hero;
      const deck=basicDeck(catalog,hero);
      candidateOwnedDeck(catalog,progress,deck);
      const code='check-'+region.id+'-'+id;
      const open=beginRegionalSearch(progress,region.id,deck,catalog,{
        id:code,seed:1,now:progress.nextSearchAt,draw:()=>0,
      });
      const restored:RegionalProgress=JSON.parse(JSON.stringify(open));
      const ticket=restored.active!;
      assert.ok(ids.includes(ticket.rewardCardId));
      assert.equal(ticket.featuredCardId,ticket.rewardCardId);
      assert.ok(ticket.opponentDeck.cards.includes(ticket.rewardCardId));
      const win={phase:'finished',winner:0,reason:'health'} as const;
      const settled=settleRegionalBattle(restored,code,win,catalog);
      assert.equal(settled.commonCard,ticket.rewardCardId);
      assert.equal(settleRegionalBattle(settled.progress,code,win,catalog).xp,0);
      progress=settled.progress;
    }
    assert.equal(regionalDistribution(progress,region.id).complete,progress.collected.length<regional.length);
  }
  assert.deepEqual(new Set(progress.collected),new Set(regional));
  const beforeReplay=progress.classCards.length;
  const wins=structuredClone(progress.regionWins);
  const all=progress.collected.slice();
  const regionId=collectionRegions[0].id;
  const distribution=regionalDistribution(progress,regionId);
  assert.equal(distribution.replay,true);
  const start=(i:number,hero:HeroClass,now=progress.nextSearchAt)=>beginRegionalSearch(progress,regionId,
    basicDeck(catalog,hero),catalog,{id:'rematch-'+i,now,seed:i,draw:n=>{assert.equal(n,regional.length);return i%n;}});
  assert.throws(()=>start(0,'mage',progress.nextSearchAt-1),/대기/);
  for(const [i,e] of regionalOpponents.entries()){
    const ticket=start(i,'mage').active!;
    assert.equal(ticket.encounterId,e.id);
    assert.equal(ticket.regionId,e.regionId);
  }
  let replays=0;
  while(progress.classCards.length<quests.length&&replays<500){
    const open=start(replays,regionalActiveQuest(progress).hero);
    const result=settleRegionalBattle(JSON.parse(JSON.stringify(open)),open.active!.id,
      {phase:'finished',winner:0,reason:'health'},catalog);
    assert.equal(result.commonCard,undefined);
    assert.ok(result.xp>0);
    progress=result.progress;
    replays++;
  }
  assert.deepEqual(progress.regionWins,wins);
  assert.deepEqual(progress.collected,all);
  assert.deepEqual(new Set(progress.classCards),new Set(quests));
  assert.equal(progress.classCards.length,quests.length);
  return {strategy,regional:progress.collected.length,beforeReplay,replays,unlocked:progress.classCards.length,
    finalUnique:new Set([...basic,...all,...progress.classCards]).size};
}

// Optimistic lower bound: every fifth win is eligible for the active quest bonus.
function minimumWins(count:number){
  let n=0;
  while(n*regionalXpPerWin+Math.floor(n/regionalWinsPerQuest)*regionalQuestBonusXp<count*regionalXpPerUnlock)n++;
  return n;
}
const targetMinimum=heroes.length*minimumWins(21);
const report={catalog:roster.version,active:active.size,basic:basic.length,regional:regional.length,quests:quests.length,
  missingToTarget:distances,minimumWinsFor189:targetMinimum,scenarios:[collect('quest'),collect('mage')]};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--require-complete')){
  assert.equal(distances.length,0,'D500 card distribution incomplete');
  for(const run of report.scenarios)assert.equal(run.finalUnique,571);
}
