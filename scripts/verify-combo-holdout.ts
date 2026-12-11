import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {comboDeck,comboKinds,deckGoals,standardDeck,standardStyles} from '../apps/cli/research-decks.ts';
import {analyze} from '../apps/cli/research-evidence.ts';
import type {Batch,Match} from '../apps/cli/research-evidence.ts';
import {hash,readPool} from '../apps/cli/research-pool.ts';
import {arms,runResearchMatch,settings} from '../apps/cli/research-match.ts';
import {candidates,gate,judge} from '../apps/cli/research-planner.ts';
import {createGame} from '../packages/engine/src/index.ts';
import type {Deck} from '../packages/engine/src/index.ts';
import {comboOpening} from '../packages/engine/src/bot-research-combo.ts';

const [parentDir,resultDirectory,mode,selection,priorHoldout]=process.argv.slice(2);
const lowOnly=selection==='low-only';
assert(parentDir&&resultDirectory&&mode!==undefined);
const id=JSON.parse(readFileSync(join(parentDir,'active-pool.json'),'utf8')).id;
const parentPath=join(parentDir,'environments',id,'autonomous-v2','study-0001','plan.json');
const prior=JSON.parse(readFileSync(parentPath,'utf8'));
const pool=readPool();
const folder=resolve(resultDirectory);
mkdirSync(folder,{recursive:true});
const code=(deck:Deck)=>hash(JSON.stringify([deck.heroClass,[...deck.cards].sort()]));
const exclude=new Set(prior.fixture.flatMap((f:{deck:Deck;opponent:Deck})=>[code(f.deck),code(f.opponent)]));
const oldSeeds=new Set(prior.fixture.map((f:{seed:number})=>f.seed));
if(lowOnly){
  assert(priorHoldout);
  for(const f of JSON.parse(readFileSync(priorHoldout,'utf8')).fixtures){
    oldSeeds.add(f.seed);exclude.add(code(f.candidate));exclude.add(code(f.opponent));
  }
}
const legalDifferent=(factory:(seed:number)=>Deck,seed:number)=>{
  for(let i=0;i<256;i++){
    const deck=factory(seed+i*17471);
    if(!exclude.has(code(deck)))return deck;
  }
  throw Error('Independent deck unavailable.');
};
const ownHeroes=['paladin','shaman','warrior','druid'] as const;
const awayHeroes=['hunter','priest','mage','druid'] as const;
const seedRoot=lowOnly?523719171:519410729;
const standard=standardStyles.flatMap((style,i)=>standardStyles.map((enemy,j)=>({
  cohort:'standard',style:style+'/'+enemy,intent:deckGoals[style],
  candidate:legalDifferent(seed=>standardDeck(pool,ownHeroes[i],style,seed),seedRoot+971*i),
  opponent:legalDifferent(seed=>standardDeck(pool,awayHeroes[j],enemy,seed),seedRoot+97+751*j),
  combo:undefined,
})));
const combo=comboKinds.flatMap((kind,i)=>standardStyles.map((style,j)=>({
  cohort:kind,style:kind+'/'+style,intent:deckGoals[kind],
  candidate:legalDifferent(seed=>comboDeck(pool,kind,seed),seedRoot+3971*i+6001),
  opponent:legalDifferent(seed=>standardDeck(pool,awayHeroes[j],style,seed),seedRoot+751*j+97),
  combo:i===0?'spell-chain' as const:'health-conversion' as const,
})));
const fixtures=(lowOnly?combo:[...standard,...combo]).flatMap((fixture,i)=>Array.from({length:lowOnly?4:3},(_,n)=>{
  const index=i*(lowOnly?4:3)+n;
  let seed=(seedRoot+Math.imul(index+1,2654435761))>>>0;
  if(lowOnly){
    assert(fixture.combo);
    const first=Array.from({length:1024},(_,attempt)=>(seedRoot+Math.imul(index*1024+attempt+1,2654435761))>>>0)
      .find(candidate=>!oldSeeds.has(candidate)&&([0,1] as const).some(seat=>{
        const decks:[Deck,Deck]=seat===0?[fixture.candidate,fixture.opponent]:[fixture.opponent,fixture.candidate];
        const s=createGame(pool.catalog,decks,{seed:candidate,firstPlayer:0});
        const opening=comboOpening(s.players[seat].hand.map(card=>pool.catalog[card.cardId]),fixture.combo!);
        return !opening.early&&!opening.connected;
      }));
    assert.notEqual(first,undefined,'No pre-mulligan low hand in the reserved seed block.');
    seed=first!;
  }
  return {...fixture,seed};
}));
assert.equal(new Set(fixtures.map(row=>row.seed)).size,lowOnly?32:72);
assert(fixtures.every(row=>!oldSeeds.has(row.seed)&&!exclude.has(code(row.candidate))&&!exclude.has(code(row.opponent))));
const plan={development:prior.hash,seedSelection:lowOnly?'at least one low pre-mulligan seat':'natural',seedRoot,pool:pool.info,settings,gate,fixtures};
const planHash=hash(JSON.stringify(plan));
if(mode==='plan'){
  writeFileSync(join(folder,'plan.json'),JSON.stringify({planHash,...plan},null,2),{flag:'wx'});
}else{
  assert.equal(JSON.parse(readFileSync(join(folder,'plan.json'),'utf8')).planHash,planHash);
  if(mode==='summary'){
    const all=Array.from({length:4},(_,i)=>JSON.parse(readFileSync(join(folder,'part-'+i+'.json'),'utf8')) as (Batch&{cohort:string})[]).flat();
    const rows=all.flatMap(batch=>batch.matches);
    assert.equal(all.length,fixtures.length);
    assert.equal(new Set(rows.map(row=>row.key)).size,fixtures.length*8);
    const cohorts=Object.fromEntries([...Map.groupBy(all,b=>b.cohort)].map(([name,batches])=>[name,{
      fixtures:batches.length,newGames:batches.length*8,reused:0,representative:batches.flatMap(b=>b.matches).filter(m=>m.firstDifference).slice(0,3)
        .map(m=>({seed:m.seed,seat:m.seat,arm:m.arm,score:m.score,...m.firstDifference})),
      evidence:candidates.map(candidate=>{
        const data=analyze(batches,candidate,candidate,'A',true);
        const matches=batches.flatMap(item=>item.matches.filter(m=>m.arm===candidate));
        return {...data,cpuSeconds:matches.reduce((sum,m)=>sum+m.cpuSpent,0)/1e6,
          combo:{spentWithoutPurpose:matches.reduce((sum,m)=>sum+(m.combo?.spentWithoutPurpose??0),0),
            passedWithSurvival:matches.reduce((sum,m)=>sum+(m.combo?.passedWithSurvival??0),0),
            diedAfterHolding:matches.reduce((sum,m)=>sum+(m.combo?.diedAfterHolding??0),0)},
          verdict:name==='standard'?judge(data):'미판정'};
      }),
    }]));
    console.log(JSON.stringify({planHash,seedSelection:plan.seedSelection,seedRoot,developmentPlan:prior.hash,newGames:rows.length,reused:0,cohorts,
      deckLists:fixtures.filter((_,i)=>i%(lowOnly?4:3)===0).map(({style,candidate,opponent,intent})=>({style,candidate,opponent,intent})),
      journalHash:hash(JSON.stringify(rows)),promotion:'A retained'},null,2));
  }else{
    const part=Number(mode);assert(Number.isInteger(part)&&part>=0&&part<4);
    const batches=fixtures.filter((_,i)=>i%4===part).map(fixture=>{
      const matches:Match[]=[];
      for(const seat of [0,1] as const)for(let i=0;i<4;i++){
        const arm=arms[(i+seat+fixture.seed)%4],start=process.threadCpuUsage(),time=performance.now();
        const record=runResearchMatch(pool,fixture.seed,fixture.candidate,fixture.opponent,seat,arm,undefined,true,fixture.combo);
        const used=process.threadCpuUsage(start);
        matches.push({...record,key:hash(JSON.stringify([planHash,fixture.seed,seat,arm])),cell:arm,
          cpuSpent:used.user+used.system,elapsedMs:performance.now()-time});
      }
      return {seed:fixture.seed,style:fixture.style,cohort:fixture.cohort,matches};
    });
    writeFileSync(join(folder,'part-'+part+'.json'),JSON.stringify(batches),{flag:'wx',flush:true});
  }
}
