import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

const checkpoints=process.argv.slice(2);
assert(checkpoints.length===1||checkpoints.length===4,'Supply one completed study journal or all four confirmation panels.');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=checkpoint=>{
  assert(!existsSync(checkpoint+'.lock'),'Supply completed journals.');
  const plan=JSON.parse(readFileSync(checkpoint+'.plan.json','utf8'));
  assert.equal(plan.planHash,hash(JSON.stringify(plan.identity)));
  const bytes=readFileSync(checkpoint);
  assert.equal(bytes.at(-1),10);
  const rows=bytes.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
  assert.equal(rows.length,plan.jobs);
  return {plan,rows,journalSha256:hash(bytes)};
};
const runs=checkpoints.map(read);
const {pool,phase,seedBase,mode,repeats,settings}=runs[0].plan.identity;
assert.equal(pool.version,'v0.38.0');
assert.equal(pool.activeCards,403);
assert.equal(mode,'holdout');
const studies={
  ap:{seed:51629023,repeats:9,arms:['A','P'],contrasts:[['P','A']]},
  'd421-all':{seed:53740691,repeats:9,arms:['A','B','C','D'],contrasts:[['B','A'],['C','A'],['D','A'],['D','B'],['D','C']]},
  acf:{seed:56281037,repeats:4,arms:['A','C','F'],contrasts:[['C','A'],['F','C'],['F','A']]},
  acfh:{seed:69321031,repeats:4,arms:['A','C','F','H'],contrasts:[['C','A'],['F','C'],['H','F'],['H','A']]},
  pg:{seed:58740613,repeats:9,arms:['G','P'],contrasts:[['G','P']]},
  'turn-draw-cross':{seed:71502071,repeats:9,arms:['A','C','P','Z'],contrasts:[['C','A'],['Z','P'],['P','A'],['Z','C']]},
  pw:{seed:73610763,repeats:9,arms:['P','W'],contrasts:[['W','P']]},
  py:{seed:75920891,repeats:36,arms:['P','Y'],contrasts:[['Y','P']]},
  pk:{seed:78110933,repeats:9,arms:['K','P'],contrasts:[['K','P']]},
  pkn:{repeats:36,arms:['K','P'],contrasts:[['K','P']]},
  pkl:{seed:98104631,repeats:108,arms:['K','P'],contrasts:[['K','P']]},
  pkw:{seed:100503709,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  pkd:{seed:114307051,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  pkb:{seed:203107717,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  pkc:{seed:207207247,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  pkk:{seed:219909097,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  pkv:{seed:232609391,repeats:27,arms:['K','P'],contrasts:[['K','P']]},
  peod:{seed:236801419,repeats:108,arms:['EOD','K'],contrasts:[['EOD','K']]},
  peon:{seed:256806613,repeats:54,arms:['EOD','K'],contrasts:[['EOD','K']]},
  prsd:{seed:261107113,repeats:36,arms:['K','RS'],contrasts:[['RS','K']]},
  ptd:{seed:279502163,repeats:36,arms:['K','TD'],contrasts:[['TD','K']]},
  ptdc:{seed:297104419,repeats:36,arms:['K','TD'],contrasts:[['TD','K']]},
  ptdf:{seed:310905119,repeats:36,arms:['TD','TF'],contrasts:[['TF','TD']]},
  ptdfc:{seed:321309817,repeats:36,arms:['TD','TF'],contrasts:[['TF','TD']]},
  ptdfl:{seed:339807113,repeats:36,arms:['TD','TF'],contrasts:[['TF','TD']]},
  ptdfln:{seed:364907123,repeats:36,arms:['TD','TF'],contrasts:[['TF','TD']]},
  ptdflw:{seed:355013873,repeats:36,arms:['TD','TF'],contrasts:[['TF','TD']]},
  ptdfx:{seed:326606609,repeats:27,arms:['K','KF','TD','TF'],
    contrasts:[['TF','K'],['KF','K'],['TD','K'],['TF','TD'],['TF','KF']]},
  ptdx:{seed:306108377,repeats:27,arms:['K','P','TD','TO'],
    contrasts:[['TD','P'],['K','P'],['TO','P'],['TD','K'],['TD','TO']]},
  ptr:{seed:292505491,repeats:36,arms:['K','TR'],contrasts:[['TR','K']]},
  ptrc:{seed:316204763,repeats:36,arms:['K','TR'],contrasts:[['TR','K']]},
  psbx:{seed:345607889,repeats:36,arms:['K','P','SB'],contrasts:[['SB','P'],['SB','K'],['K','P']]},
  kn:{seed:93704051,repeats:54,arms:['K','N'],contrasts:[['N','K']]},
  kt:{seed:95804333,repeats:54,arms:['K','T'],contrasts:[['T','K']]},
  ktr:{seed:103904021,repeats:27,arms:['K','Trade'],contrasts:[['Trade','K']]},
  kpl:{seed:106104329,repeats:108,arms:['K','Pair'],contrasts:[['Pair','K']]},
  kreach:{seed:118604357,repeats:54,arms:['K','Reach'],contrasts:[['Reach','K']]},
  'aggro-tempo-cross':{seed:125308127,repeats:432,arms:['S00','S01','S10','S11'],
    contrasts:[['S10','S00'],['S11','S01'],['S01','S00'],['S11','S10']]},
  'aggro-opening-b':{seed:146708423,repeats:756,arms:['BM','P'],contrasts:[['BM','P']]},
  'aggro-opening-b-transfer':{seed:157006631,repeats:252,arms:['BM','P'],contrasts:[['BM','P']]},
  'opening-shaman-b':{seed:167208973,repeats:288,arms:['BM','P'],contrasts:[['BM','P']]},
  prc:{seed:181007521,repeats:54,arms:['P','RC'],contrasts:[['RC','P']]},
  pj:{seed:80640139,repeats:27,arms:['J','P'],contrasts:[['J','P']]},
  px:{seed:91603169,repeats:27,arms:['P','X'],contrasts:[['X','P']]},
};
const study=studies[phase];
assert(study);
assert.equal(repeats,study.repeats);
assert.equal(settings.nodes,36);
const {arms,contrasts}=study;
const hasMiracle=phase==='acf'||phase==='acfh';
const hasClearExposure=phase==='pk';
const naturalClear=phase==='pkn';
const pairedClear=phase==='kpl';
const crossedDeck=phase==='aggro-tempo-cross';
const openingTransfer=phase==='aggro-opening-b-transfer';
const shamanOpening=phase==='opening-shaman-b';
const aggroOpening=phase==='aggro-opening-b'||openingTransfer||shamanOpening;
const rootCoverage=phase==='prc';
const ownEndNatural=phase==='peon', ownEndDamage=phase==='peod'||ownEndNatural;
const randomStartHoldout=phase==='prsd';
const timedRemovalAgainstDrawPolicy=phase==='ptdc';
const timedRemovalCross=phase==='ptdx';
const timedFallbackCross=phase==='ptdfx';
const timedFallbackLowSearchOpponent=phase==='ptdflw';
const timedFallbackNativeDecks=phase==='ptdfln';
const timedFallbackLowOpening=phase==='ptdfl'||timedFallbackLowSearchOpponent||timedFallbackNativeDecks;
const timedFallbackAgainstDrawPolicy=phase==='ptdfc'||timedFallbackCross||phase==='ptdfl'||timedFallbackNativeDecks;
const timedFallbackHoldout=phase==='ptdf'||timedFallbackAgainstDrawPolicy||timedFallbackLowSearchOpponent;
const timedRemovalHoldout=phase==='ptd'||timedRemovalAgainstDrawPolicy||timedRemovalCross||timedFallbackHoldout;
const temporaryReturnAgainstDrawPolicy=phase==='ptrc';
const temporaryReturnHoldout=phase==='ptr'||temporaryReturnAgainstDrawPolicy;
const naturalSpellHoldout=phase==='psbx';
const legendaryClear=phase==='pkl'||pairedClear;
const registeredOpponent={pkb:'B',pkc:'C',pkk:'K',pkv:'C'}[phase];
const opponentTransfer=phase==='pkw'||phase==='pkd'||Boolean(registeredOpponent);
const incrementalClear=phase==='kn'||phase==='kt'||pairedClear;
const naturalExposure=naturalClear||legendaryClear||opponentTransfer||incrementalClear;
const exposureRepeats=hasClearExposure?18:0;
const confirmation=runs.length===4;
const seedBases=runs.map(run=>run.plan.identity.seedBase);
if(naturalClear){
  assert(confirmation,'Supply all four natural-clear panels.');
  assert.deepEqual([...seedBases].sort((a,b)=>a-b),[83403011,85503001,87602303,89502311]);
}else if(confirmation){
  assert.equal(phase,'acf');
  assert.deepEqual([...seedBases].sort((a,b)=>a-b),[59403251,61488209,63610967,66411743]);
}else assert.equal(seedBase,study.seed);
const conditions=({seedBase,fixtures,...identity})=>identity;
const standardMatchups=openingTransfer?3:crossedDeck||aggroOpening?1:legendaryClear||phase==='peod'?4:16;
const groupCount=hasMiracle?128:standardMatchups*repeats+16*exposureRepeats;
for(const {plan} of runs){
  assert.deepEqual(conditions(plan.identity),conditions(runs[0].plan.identity));
  assert.equal(plan.jobs,groupCount*2*arms.length);
  assert.equal(plan.cases.length,groupCount);
}
const fixtures=runs.flatMap(({plan})=>plan.cases.map(fixture=>({...fixture,planHash:plan.planHash})));
if(legendaryClear){
  assert(fixtures.every(fixture=>fixture.opponentStyle==='legendary'&&!fixture.featured&&!fixture.clearExposure
    &&fixture.opponent.cards.filter(id=>id==='doomsayer').length===2));
}
if(opponentTransfer)assert(fixtures.every(fixture=>!fixture.featured&&!fixture.clearExposure));
const rows=runs[0].rows.flatMap((_,index)=>runs.map(run=>run.rows[index])).map(row=>{
  if(!crossedDeck)return row;
  assert.equal(row.arm,row.cell.endsWith('1')?'B':'P');
  return {...row,arm:row.cell};
});
if(registeredOpponent){
  const {fixedOpponent,deckSeedBase}=runs[0].plan.identity;
  assert.equal(fixedOpponent,registeredOpponent);
  assert.equal(deckSeedBase,202103941);
  if(phase==='pkv')assert.equal(runs[0].plan.identity.minionSubstitutionsPerDeck,3);
  assert(rows.every(row=>row.opponentPolicy===fixedOpponent&&typeof row.opponentMulliganChanged==='boolean'));
  if(fixedOpponent!=='C')assert(rows.every(row=>row.sampleCalls===0&&row.sampleOutcomes===0));
  if(fixedOpponent!=='B')assert(rows.every(row=>!row.opponentMulliganChanged));
  if(fixedOpponent==='K')assert(rows.every(row=>Number.isSafeInteger(row.opponentClearTurns)&&row.opponentClearTurns>=0));
}
assert.equal(new Set(rows.map(row=>row.key)).size,rows.length);
const bySeed=Map.groupBy(rows,row=>row.seed);
assert.equal(bySeed.size,groupCount*runs.length);
assert.equal(new Set(fixtures.map(fixture=>fixture.seed)).size,bySeed.size);
if(crossedDeck){
  assert(fixtures.every(fixture=>fixture.style==='aggression'&&fixture.opponentStyle==='legendary'
    &&fixture.variant.heroClass===fixture.candidate.heroClass
    &&fixture.variant.cards.filter((id,index)=>id!==fixture.candidate.cards[index]).length===1));
  for(const side of ['candidate','opponent'])assert.deepEqual(
    [...Map.groupBy(fixtures,fixture=>fixture[side].heroClass).values()].map(hero=>hero.length),Array(9).fill(48));
}
if(aggroOpening){
  assert(fixtures.every(fixture=>fixture.style==='aggression'&&!fixture.variant&&!fixture.featured));
  const byStyle=Map.groupBy(fixtures,fixture=>fixture.opponentStyle);
  assert.deepEqual([...byStyle.keys()].sort(),openingTransfer?['aggression','control','synergy']:['legendary']);
  if(shamanOpening)assert(fixtures.every(fixture=>fixture.candidate.heroClass==='shaman'));
  for(const matchup of byStyle.values())for(const side of shamanOpening?['opponent']:['candidate','opponent'])assert.deepEqual(
    [...Map.groupBy(matchup,fixture=>fixture[side].heroClass).values()].map(hero=>hero.length),Array(9).fill(repeats/9));
}
if(ownEndDamage){
  assert(fixtures.every(fixture=>fixture.candidate.cards.includes('baron_geddon')
    &&(ownEndNatural?!fixture.ownFeatured&&!fixture.featured:fixture.ownFeatured==='baron_geddon')));
  assert(rows.every(row=>(ownEndNatural||row.startingHand.includes('baron_geddon'))&&row.sampleCalls===0));
}
if(randomStartHoldout){
  assert(fixtures.every(fixture=>fixture.featured==='demolisher'&&fixture.opponent.cards.includes(fixture.featured)&&!fixture.ownFeatured));
  assert(rows.every(row=>row.sampleCalls===0&&Number.isSafeInteger(row.randomStartTurns)));
}
if(timedRemovalHoldout){
  assert(fixtures.every(fixture=>fixture.candidate.heroClass==='warlock'&&(timedFallbackNativeDecks||fixture.candidate.cards.includes('overpower'))
    &&!fixture.ownFeatured&&!fixture.featured));
  assert(rows.every(row=>Number.isSafeInteger(row.timedRemovalTurns)));
  if(!timedRemovalAgainstDrawPolicy&&!timedFallbackAgainstDrawPolicy)assert(rows.every(row=>row.sampleCalls===0));
}
if(temporaryReturnHoldout){
  assert(fixtures.every(fixture=>fixture.candidate.heroClass==='priest'&&fixture.candidate.cards.includes('shadow_lease')
    &&!fixture.ownFeatured&&!fixture.featured));
  assert(rows.every(row=>Number.isSafeInteger(row.temporaryReturnTurns)));
  if(!temporaryReturnAgainstDrawPolicy)assert(rows.every(row=>row.sampleCalls===0));
}
const fixedDrawForOwnEffect=timedRemovalAgainstDrawPolicy||temporaryReturnAgainstDrawPolicy||timedFallbackAgainstDrawPolicy;
if(fixedDrawForOwnEffect){
  assert.equal(runs[0].plan.identity.fixedOpponent,'C');
  assert.equal(runs[0].plan.identity.deckSeedBase,seedBase);
  assert(rows.every(row=>row.opponentPolicy==='C'&&!row.opponentMulliganChanged));
  assert(arms.every(arm=>rows.some(row=>row.arm===arm&&row.sampleCalls>0&&row.sampleOutcomes>0)));
}
if(naturalSpellHoldout){
  assert.equal(runs[0].plan.identity.fixedOpponent,'D');
  assert.equal(runs[0].plan.identity.deckSeedBase,seedBase);
  assert(fixtures.every(fixture=>!fixture.featured&&!fixture.ownFeatured
    &&['warlock','priest'].includes(fixture.candidate.heroClass)));
  assert(rows.every(row=>row.opponentPolicy==='D'&&Number.isSafeInteger(row.timedRemovalTurns)
    &&Number.isSafeInteger(row.temporaryReturnTurns)));
  assert(arms.every(arm=>rows.some(row=>row.arm===arm&&row.sampleCalls>0&&row.sampleOutcomes>0)));
  assert(arms.every(arm=>rows.some(row=>row.arm===arm&&row.opponentMulliganChanged)));
}
if(timedFallbackLowSearchOpponent){
  assert.equal(runs[0].plan.identity.fixedOpponent,'W');
  assert.equal(runs[0].plan.identity.deckSeedBase,seedBase);
  assert(rows.every(row=>row.opponentPolicy==='W'&&Number.isSafeInteger(row.opponentOpeningSearches)
    &&row.opponentOpeningSearches>=0&&row.sampleCalls===0));
  assert(arms.every(arm=>rows.some(row=>row.arm===arm&&row.opponentOpeningSearches>0)));
}
const nativeDeckEvidence=timedFallbackNativeDecks?Object.fromEntries([...Map.groupBy(fixtures,fixture=>fixture.style)]
  .map(([style,cohort])=>[style,{groups:cohort.length,groupsWithSource:cohort.filter(fixture=>fixture.candidate.cards.includes('overpower')).length}])):undefined;
if(nativeDeckEvidence){
  assert.equal(runs[0].plan.identity.unmodifiedGeneratedDecks,true);
  assert(Object.values(nativeDeckEvidence).some(row=>row.groupsWithSource>0));
  assert(Object.values(nativeDeckEvidence).some(row=>row.groupsWithSource<row.groups));
}
const groups=fixtures.map(fixture=>{
  const games=bySeed.get(fixture.seed);
  assert.equal(games?.length,arms.length*2);
  const seats=[0,1].map(seat=>{
    const matched=games.filter(row=>row.seat===seat).sort((a,b)=>a.arm.localeCompare(b.arm));
    assert.deepEqual(matched.map(row=>row.arm),arms);
    for(const row of matched){
      const reference=crossedDeck&&row.arm.startsWith('S1')?matched[2]:matched[0];
      assert.equal(row.id,fixture.id);
      assert.equal(row.style,fixture.style);
      assert.equal(row.opponentStyle,fixture.opponentStyle);
      assert.equal(row.key,hash(JSON.stringify([fixture.planHash,row.id,row.seed,row.seat,row.arm])));
      assert.deepEqual(row.startingHand,reference.startingHand);
      assert.equal(row.lowFloor,reference.lowFloor);
      if(phase==='py'&&!row.lowFloor){
        assert.equal(row.firstDifference,undefined);
        assert.equal(row.score,matched[0].score);
      }
    }
    if(aggroOpening){
      assert.equal(matched[1].firstDifference,undefined);
      if(matched[0].firstDifference)assert.equal(matched[0].firstDifference.reason,'opening roles');
      else assert.equal(matched[0].score,matched[1].score);
    }
    if(rootCoverage){
      const [baseline,candidate]=matched;
      assert.equal(baseline.firstDifference,undefined);
      assert(matched.every(row=>row.sampleCalls===0));
      if(candidate.firstDifference){
        assert.equal(candidate.firstDifference.reason,'opening continuation order');
        assert(candidate.firstDifference.turn>=3&&candidate.firstDifference.turn<=12);
      }else assert.equal(candidate.score,baseline.score);
    }
    if(ownEndDamage){
      const [candidate,baseline]=matched;
      assert.equal(baseline.firstDifference,undefined);
      if(candidate.firstDifference){
        assert.equal(candidate.firstDifference.reason,'visible own end-turn damage');
        assert(candidate.firstDifference.turn>=3&&candidate.firstDifference.turn<=14);
      }else assert.equal(candidate.score,baseline.score);
    }
    if(randomStartHoldout){
      const [baseline,candidate]=matched;
      assert.equal(baseline.firstDifference,undefined);
      if(candidate.firstDifference){
        assert.equal(candidate.firstDifference.reason,'visible random start-turn damage');
        assert(candidate.firstDifference.turn>=3&&candidate.firstDifference.turn<=14);
      }else assert.equal(candidate.score,baseline.score);
    }
    if(timedRemovalHoldout){
      const reference=label=>matched.find(row=>row.arm===label);
      const timerPairs=timedRemovalCross?[['K','TD'],['P','TO']]
        :timedFallbackCross?[['K','KF'],['K','TD'],['TD','TF']]
        :timedFallbackHoldout?[['TD','TF']]:[['K','TD']];
      assert.equal(reference(timedRemovalCross?'P':timerPairs[0][0]).firstDifference,undefined);
      for(const [baselineArm,candidateArm] of timerPairs){
        const baseline=reference(baselineArm),candidate=reference(candidateArm);
        if(candidate.firstDifference){
          assert.equal(candidate.firstDifference.reason,['KF','TF'].includes(candidateArm)?'timed removal fallback':'visible own timed removal');
          assert(candidate.firstDifference.turn>=1&&candidate.firstDifference.turn<=14);
        }else assert.equal(candidate.score,baseline.score);
      }
    }
    if(naturalSpellHoldout){
      const [k,p,sb]=matched;
      assert.equal(k.firstDifference,undefined);
      assert.equal(p.firstDifference,undefined);
      if(sb.firstDifference){
        assert.equal(sb.firstDifference.reason,'visible spell boundary');
        assert(sb.firstDifference.turn>=1&&sb.firstDifference.turn<=14);
      }else assert.equal(sb.score,k.score);
    }
    if(temporaryReturnHoldout){
      const [baseline,candidate]=matched;
      assert.equal(baseline.firstDifference,undefined);
      if(candidate.firstDifference){
        assert.equal(candidate.firstDifference.reason,'visible temporary control return');
        assert(candidate.firstDifference.turn>=1&&candidate.firstDifference.turn<=14);
      }else assert.equal(candidate.score,baseline.score);
    }
    const exposed=matched[0].visibleClearTurns>0;
    if(naturalExposure){
      assert(matched.every(row=>Number.isSafeInteger(row.visibleClearTurns)&&row.visibleClearTurns>=0));
      assert(matched.every(row=>(row.visibleClearTurns>0)===exposed));
      if(!exposed){
        assert((incrementalClear?matched.filter(row=>row.arm===arms[1]):matched).every(row=>!row.firstDifference));
        assert.equal(matched[0].score,matched[1].score);
      }
    }
    return {low:matched[0].lowFloor,exposed,score:Object.fromEntries(matched.map(row=>[row.arm,row.score]))};
  });
  return {clearExposure:fixture.clearExposure===true,style:fixture.style+'/'+fixture.opponentStyle,deckStyle:fixture.style,hero:fixture.candidate.heroClass,
    opponent:fixture.opponent.heroClass,seats};
});
const standard=groups.filter(group=>group.deckStyle!=='miracle'&&!group.clearExposure);
if(timedFallbackLowOpening){
  assert.equal(runs[0].plan.identity.selectLowOpening,true);
  assert(standard.every(group=>group.seats.some(seat=>seat.low)));
}
const clearExposure=groups.filter(group=>group.clearExposure);
const miracle=groups.filter(group=>group.deckStyle==='miracle');
assert.equal(standard.length,hasMiracle?64*runs.length:standardMatchups*repeats*runs.length);
assert.equal(clearExposure.length,16*exposureRepeats);
assert.equal(miracle.length,hasMiracle?64*runs.length:0);
const matchups=Map.groupBy(standard,group=>phase==='peod'?group.style.split('/')[1]:group.style);
assert.equal(matchups.size,standardMatchups);
for(const matchup of matchups.values()){
  assert.equal(matchup.length,repeats*runs.length);
  if(!hasMiracle){
    assert.equal(new Set(matchup.map(group=>group.hero)).size,naturalSpellHoldout?2:shamanOpening||timedRemovalHoldout||temporaryReturnHoldout?1:9);
    assert.equal(new Set(matchup.map(group=>group.opponent)).size,9);
  }
}
if(hasClearExposure){
  const exposureMatrix=Map.groupBy(clearExposure,group=>group.style);
  assert.equal(exposureMatrix.size,16);
  assert.equal(new Set(fixtures.filter(fixture=>fixture.clearExposure).map(fixture=>fixture.featured)).size,1);
  for(const matchup of exposureMatrix.values()){
    assert.equal(matchup.length,exposureRepeats);
    for(const side of ['hero','opponent'])assert.deepEqual(
      [...Map.groupBy(matchup,group=>group[side]).values()].map(heroes=>heroes.length),Array(9).fill(2));
  }
}
if(hasMiracle)assert.deepEqual([...Map.groupBy(miracle,group=>group.style).values()].map(group=>group.length),Array(4).fill(16*runs.length));
const sum=values=>values.reduce((total,value)=>total+value,0);
const mean=values=>values.length?sum(values)/values.length:null;
function grouped(groups,labels,calculate,selection=false,limit=1){
  const values=groups.flatMap(({seats})=>{
    const scored=seats.filter(seat=>(selection==='visible'?seat.exposed:!selection||seat.low)&&labels.every(label=>seat.score[label]!==null));
    return scored.length>=(selection?1:2)?[mean(scored.map(seat=>calculate(seat.score)))]:[];
  });
  const count=values.length,delta=mean(values);
  const radius=count>1?1.96*Math.sqrt(sum(values.map(value=>(value-delta)**2))/(count*(count-1))):null;
  return {groups:count,delta,interval:radius===null?null:[Math.max(-limit,delta-radius),Math.min(limit,delta+radius)],
    improved:values.filter(value=>value>0).length,worsened:values.filter(value=>value<0).length};
}
const paired=(groups,[a,b],selection=false)=>grouped(groups,[a,b],score=>score[a]-score[b],selection);
function exactSignP({improved,worsened}){
  const different=improved+worsened;
  let term=2**-different,tail=term;
  for(let wins=1;wins<=Math.min(improved,worsened);wins++){
    term*= (different-wins+1)/wins;
    tail+=term;
  }
  return Math.min(1,2*tail);
}
function metrics(input){
  return Object.fromEntries(arms.map(arm=>{
  const matches=input.filter(row=>row.arm===arm);
  const times=matches.flatMap(row=>row.times).sort((a,b)=>a-b);
  const finished=matches.filter(row=>row.score!==null);
  return [arm,{games:matches.length,completed:finished.length,points:sum(finished.map(row=>row.score)),
    cpuSeconds:sum(matches.map(row=>row.cpuMicros))/1e6,
    p95Ms:times[Math.ceil(.95*times.length)-1],
    firstDifferences:matches.filter(row=>row.firstDifference).length,drawSamples:sum(matches.map(row=>row.sampleCalls)),
    ...(ownEndDamage?{ownEndExposedMatches:matches.filter(row=>row.ownEndTurns>0).length,
      startingSourceMatches:matches.filter(row=>row.startingHand.includes('baron_geddon')).length}:{}),
    ...(randomStartHoldout?{randomStartExposedMatches:matches.filter(row=>row.randomStartTurns>0).length}:{}),
    ...(timedRemovalHoldout?{timedRemovalExposedMatches:matches.filter(row=>row.timedRemovalTurns>0).length,
      timedRemovalStartingSource:matches.filter(row=>row.startingHand.includes('overpower')).length}:{}),
    ...(temporaryReturnHoldout?{temporaryReturnExposedMatches:matches.filter(row=>row.temporaryReturnTurns>0).length}:{}),
    ...(hasClearExposure||naturalExposure?{exposedMatches:matches.filter(row=>row.visibleClearTurns>0).length,
      visibleClearTurns:sum(matches.map(row=>row.visibleClearTurns))}: {})}];
  }));
}
const timing=metrics(rows);
const exposureRows=rows.filter(row=>row.id.startsWith('clear-exposure/'));
const standardRows=rows.filter(row=>row.style!=='miracle'&&!row.id.startsWith('clear-exposure/'));
const miracleRows=rows.filter(row=>row.style==='miracle');
function cpuMatched(input,selectGroup){
  const limit=Math.min(...arms.map(arm=>sum(input.filter(row=>row.arm===arm).map(row=>row.cpuMicros))));
  const spent=new Map(arms.map(arm=>[arm,0]));
  const within=new Set();
  for(const row of input){
    const cost=spent.get(row.arm)+row.cpuMicros;
    spent.set(row.arm,cost);
    if(cost<=limit)within.add([row.seed,row.seat,row.arm].join('/'));
  }
  const fixed=groups.map((group,index)=>({...group,seats:group.seats.map((seat,side)=>({
    ...seat,score:Object.fromEntries(arms.map(arm=>[arm,within.has([fixtures[index].seed,side,arm].join('/'))?seat.score[arm]:null])),
  }))}));
  return {seconds:limit/1e6,groups:fixed.filter(selectGroup)};
}
const standardCpu=cpuMatched(standardRows,group=>group.deckStyle!=='miracle'&&!group.clearExposure);
const miracleCpu=hasMiracle?cpuMatched(miracleRows,group=>group.deckStyle==='miracle'):null;
const exposureCpu=hasClearExposure?cpuMatched(exposureRows,group=>group.clearExposure):null;
const comparisons=Object.fromEntries(contrasts.map(contrast=>[contrast.join('-'),{
  standard:paired(standard,contrast),low:paired(standard,contrast,true),equalCpu:paired(standardCpu.groups,contrast),
  ...(timedFallbackLowOpening?{lowEqualCpu:paired(standardCpu.groups,contrast,true)}:{}),
  matchups:Object.fromEntries([...matchups].map(([name,groups])=>[name,paired(groups,contrast)])),
  ...(hasMiracle?{miracle:paired(miracle,contrast),miracleEqualCpu:paired(miracleCpu.groups,contrast)}:{}),
  ...(naturalExposure?{naturalClear:paired(standard,contrast,'visible'),
    naturalClearEqualCpu:paired(standardCpu.groups,contrast,'visible')}:{}),
  ...(hasClearExposure?{clearExposure:paired(clearExposure,contrast),
    clearExposureEqualCpu:paired(exposureCpu.groups,contrast),
    clearExposureMatchups:Object.fromEntries([...Map.groupBy(clearExposure,group=>group.style)]
      .map(([name,selection])=>[name,paired(selection,contrast)]))}:{}),
}]));
const crossed=phase==='turn-draw-cross';
const difference=timedFallbackCross?score=>(score.TF-score.TD)-(score.KF-score.K)
  :timedRemovalCross?score=>(score.TD-score.K)-(score.TO-score.P)
  :crossedDeck?score=>(score.S11-score.S01)-(score.S10-score.S00):score=>(score.Z-score.P)-(score.C-score.A);
const interaction=crossed||crossedDeck||timedRemovalCross||timedFallbackCross?{standard:grouped(standard,arms,difference,false,2),low:grouped(standard,arms,difference,true,2),
  equalCpu:grouped(standardCpu.groups,arms,difference,false,2)}:undefined;
const pairedEndTurn=comparisons['P-A']?.standard, draw=comparisons['F-C'], mana=comparisons['G-P']?.standard;
const continuation=comparisons['H-F'], continuationBaseline=comparisons['H-A'], depth=comparisons['W-P']?.standard;
const lowDepth=comparisons['Y-P'];
const lowFloorGate=lowDepth?{exactP:exactSignP(lowDepth.low),minGroups:180,minGain:.05,maxExactP:.05,
  minOverall:-.02,maxCpuRatio:1.07,maxP95Ms:50,equalCpuLow:paired(standardCpu.groups,['Y','P'],true)}:undefined;
const clear=comparisons['K-P'];
const clearGate=hasClearExposure?{exactP:exactSignP(clear.clearExposure),minGroups:260,minGain:.03,maxExactP:.05,
  minStandard:-.02,maxCpuRatio:1.15,maxP95Ms:50}:undefined;
const expiringAttack=comparisons['J-P']?.standard;
const expiringAttackGate=expiringAttack?{exactP:exactSignP(expiringAttack),minGroups:410,minGain:.025,maxExactP:.05,
  maxCpuRatio:1.05,maxP95Ms:50}:undefined;
const naturalClearGate=naturalClear||legendaryClear&&!pairedClear||opponentTransfer?{
  minGroups:opponentTransfer?140:legendaryClear?240:750,
  minGain:opponentTransfer ? .06 : legendaryClear ? .05 : .03,
  minStandardGroups:legendaryClear||opponentTransfer?420:2200,minStandard:-.01,
  maxCpuRatio:1.10,maxP95Ms:50,
}:undefined;
const clearIncrement=incrementalClear?comparisons[arms[1]+'-K']:undefined;
const clearIncrementGate=incrementalClear?{minGroups:pairedClear?240:300,minGain:.03,
  minStandardGroups:pairedClear?420:840,minStandard:-.01,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const visibleReply=comparisons['X-P']?.standard;
const visibleReplyGate=visibleReply?{exactP:exactSignP(visibleReply),minGroups:410,minGain:.015,maxExactP:.05,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const protectiveTrade=comparisons['Trade-K']?.standard;
const protectiveTradeGate=protectiveTrade?{exactP:exactSignP(protectiveTrade),minGroups:410,minGain:.015,maxExactP:.05,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const faceReach=comparisons['Reach-K']?.standard;
const faceReachGate=faceReach?{exactP:exactSignP(faceReach),minGroups:840,minGain:.01,maxExactP:.05,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const deckEffect=comparisons['S10-S00']?.standard;
const aggroTempoGate=deckEffect?{minGroups:420,minGain:.03,minInterval:0,maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const openingEffect=comparisons['BM-P']?.standard;
const aggroOpeningGate=openingEffect?{minGroups:shamanOpening ? 280 : 735,minGain:shamanOpening ? .04 : .02,minInterval:0,maxCpuRatio:1.10,maxP95Ms:50,
  ...(openingTransfer?{minGroupsPerStyle:245,allowedStyleDrop:-.05}:{})}:undefined;
const openingStyleGate=!openingTransfer||Object.values(comparisons['BM-P'].matchups).every(
  result=>result.groups>=aggroOpeningGate.minGroupsPerStyle&&result.delta>=aggroOpeningGate.allowedStyleDrop);
const opponentEvidence=registeredOpponent||fixedDrawForOwnEffect?{
  fixedOpponent:runs[0].plan.identity.fixedOpponent,
  mulliganDifferences:rows.filter(row=>row.opponentMulliganChanged).length,
  gamesWithDrawSamples:rows.filter(row=>row.sampleCalls>0).length,
  sampleCalls:sum(rows.map(row=>row.sampleCalls)),
  ...(registeredOpponent==='K'?{gamesWithOpponentClear:rows.filter(row=>row.opponentClearTurns>0).length}:{}),
}:timedFallbackLowSearchOpponent?{
  fixedOpponent:'W',gamesWithOpeningSearch:rows.filter(row=>row.opponentOpeningSearches>0).length,
  openingSearches:sum(rows.map(row=>row.opponentOpeningSearches)),
}:undefined;
const evidenceArm=opponentEvidence?.fixedOpponent;
const opponentActivated=!opponentEvidence||(evidenceArm==='B'?opponentEvidence.mulliganDifferences
  :evidenceArm==='C'?opponentEvidence.gamesWithDrawSamples
  :evidenceArm==='W'?opponentEvidence.gamesWithOpeningSearch:opponentEvidence.gamesWithOpponentClear)>0;
const rootComparison=comparisons['RC-P']?.standard;
const rootCoverageGate=rootCoverage?{minGroups:848,minGain:.015,minGroupsPerOpponent:208,allowedOpponentDrop:-.05,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const rootCoverageOpponents=rootCoverage?Object.fromEntries([...Map.groupBy(standard,group=>group.style.split('/')[1])]
  .map(([name,groups])=>[name,paired(groups,['RC','P'])])):undefined;
const ownEndDamageComparison=comparisons['EOD-K'];
const ownEndDamageGate=ownEndDamage?{minGroups:ownEndNatural?848:420,minGain:ownEndNatural ? .015 : .03,
  minEqualCpuGroups:ownEndNatural?780:380,minEqualCpuGain:ownEndNatural ? .0075 : .015,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const randomStartComparison=comparisons['RS-K'];
const randomStartGate=randomStartHoldout?{minGroups:560,minGain:.015,minEqualCpuGroups:500,minEqualCpuGain:.0075,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const timedRemovalComparison=comparisons['TD-K'];
const timedRemovalGate=timedRemovalHoldout&&!timedRemovalCross&&!timedFallbackHoldout?{minGroups:560,minGain:.02,minEqualCpuGroups:500,minEqualCpuGain:.01,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const temporaryReturnComparison=comparisons['TR-K'];
const temporaryReturnGate=temporaryReturnHoldout?{minGroups:560,minGain:.015,minEqualCpuGroups:500,minEqualCpuGain:.0075,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const timedCrossGate=timedRemovalCross?{minGroups:420,minGain:.03,minEqualCpuGroups:380,
  minEqualCpuGain:.015,maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const timedCrossComparison=comparisons['TD-P'];
const timedFallbackGate=timedFallbackHoldout?{minGroups:timedFallbackCross?420:560,minGain:.04,minInterval:.02,minEqualCpuGroups:timedFallbackCross?380:500,
  minEqualCpuGain:.02,maxCpuRatio:1.10,maxP95Ms:50,...(timedFallbackLowOpening?{minOverall:-.01}:{})}:undefined;
const timedFallbackComparison=comparisons[timedFallbackCross?'TF-K':'TF-TD'];
const timedFallbackPrimary=timedFallbackLowOpening?timedFallbackComparison.low:timedFallbackComparison?.standard;
const timedFallbackEqualCpu=timedFallbackLowOpening?timedFallbackComparison.lowEqualCpu:timedFallbackComparison?.equalCpu;
const naturalSpellGate=naturalSpellHoldout?{minGroups:560,minGain:.03,minEqualCpuGroups:500,minEqualCpuGain:.015,
  maxCpuRatio:1.10,maxP95Ms:50}:undefined;
const naturalSpellComparison=comparisons['SB-P'];
const naturalSpellEvidence=naturalSpellHoldout?{
  fixedOpponent:'D',
  gamesWithDrawSamples:rows.filter(row=>row.sampleCalls>0).length,
  sampleCalls:sum(rows.map(row=>row.sampleCalls)),
  opponentMulliganDifferences:rows.filter(row=>row.opponentMulliganChanged).length,
  sourceDecks:Object.fromEntries(['warlock','priest'].map(hero=>{
    const own=fixtures.filter(f=>f.candidate.heroClass===hero);
    return [hero,{total:own.length,present:own.filter(f=>f.candidate.cards.includes(hero==='warlock'?'overpower':'shadow_lease')).length}];
  })),
}:undefined;
const meetsStudyThreshold=naturalSpellGate
  ?naturalSpellComparison.standard.groups>=naturalSpellGate.minGroups
    &&naturalSpellComparison.standard.delta>=naturalSpellGate.minGain
    &&naturalSpellComparison.standard.interval[0]>0
    &&naturalSpellComparison.equalCpu.groups>=naturalSpellGate.minEqualCpuGroups
    &&naturalSpellComparison.equalCpu.delta>=naturalSpellGate.minEqualCpuGain
    &&timing.SB.cpuSeconds<=naturalSpellGate.maxCpuRatio*timing.P.cpuSeconds&&timing.SB.p95Ms<=naturalSpellGate.maxP95Ms
  :timedFallbackGate
  ?timedFallbackPrimary.groups>=timedFallbackGate.minGroups
    &&timedFallbackPrimary.delta>=timedFallbackGate.minGain
    &&timedFallbackPrimary.interval[0]>timedFallbackGate.minInterval
    &&timedFallbackEqualCpu.groups>=timedFallbackGate.minEqualCpuGroups
    &&timedFallbackEqualCpu.delta>=timedFallbackGate.minEqualCpuGain
    &&(!timedFallbackLowOpening||timedFallbackComparison.standard.delta>=timedFallbackGate.minOverall)
    &&timing.TF.cpuSeconds<=timedFallbackGate.maxCpuRatio*timing[timedFallbackCross?'K':'TD'].cpuSeconds&&timing.TF.p95Ms<=timedFallbackGate.maxP95Ms
    &&opponentActivated
  :timedCrossGate
  ?timedCrossComparison.standard.groups>=timedCrossGate.minGroups
    &&timedCrossComparison.standard.delta>=timedCrossGate.minGain&&timedCrossComparison.standard.interval[0]>0
    &&timedCrossComparison.equalCpu.groups>=timedCrossGate.minEqualCpuGroups
    &&timedCrossComparison.equalCpu.delta>=timedCrossGate.minEqualCpuGain
    &&timing.TD.cpuSeconds<=timedCrossGate.maxCpuRatio*timing.P.cpuSeconds&&timing.TD.p95Ms<=timedCrossGate.maxP95Ms
  :temporaryReturnGate
  ?temporaryReturnComparison.standard.groups>=temporaryReturnGate.minGroups
    &&temporaryReturnComparison.standard.delta>=temporaryReturnGate.minGain&&temporaryReturnComparison.standard.interval[0]>0
    &&temporaryReturnComparison.equalCpu.groups>=temporaryReturnGate.minEqualCpuGroups
    &&temporaryReturnComparison.equalCpu.delta>=temporaryReturnGate.minEqualCpuGain
    &&timing.TR.cpuSeconds<=temporaryReturnGate.maxCpuRatio*timing.K.cpuSeconds&&timing.TR.p95Ms<=temporaryReturnGate.maxP95Ms
    &&opponentActivated
  :timedRemovalGate
  ?timedRemovalComparison.standard.groups>=timedRemovalGate.minGroups
    &&timedRemovalComparison.standard.delta>=timedRemovalGate.minGain&&timedRemovalComparison.standard.interval[0]>0
    &&timedRemovalComparison.equalCpu.groups>=timedRemovalGate.minEqualCpuGroups
    &&timedRemovalComparison.equalCpu.delta>=timedRemovalGate.minEqualCpuGain
    &&timing.TD.cpuSeconds<=timedRemovalGate.maxCpuRatio*timing.K.cpuSeconds&&timing.TD.p95Ms<=timedRemovalGate.maxP95Ms
    &&opponentActivated
  :randomStartGate
  ?randomStartComparison.standard.groups>=randomStartGate.minGroups
    &&randomStartComparison.standard.delta>=randomStartGate.minGain&&randomStartComparison.standard.interval[0]>0
    &&randomStartComparison.equalCpu.groups>=randomStartGate.minEqualCpuGroups
    &&randomStartComparison.equalCpu.delta>=randomStartGate.minEqualCpuGain
    &&timing.RS.cpuSeconds<=randomStartGate.maxCpuRatio*timing.K.cpuSeconds&&timing.RS.p95Ms<=randomStartGate.maxP95Ms
  :ownEndDamageGate
  ?ownEndDamageComparison.standard.groups>=ownEndDamageGate.minGroups
    &&ownEndDamageComparison.standard.delta>=ownEndDamageGate.minGain&&ownEndDamageComparison.standard.interval[0]>0
    &&ownEndDamageComparison.equalCpu.groups>=ownEndDamageGate.minEqualCpuGroups
    &&ownEndDamageComparison.equalCpu.delta>=ownEndDamageGate.minEqualCpuGain
    &&timing.EOD.cpuSeconds<=ownEndDamageGate.maxCpuRatio*timing.K.cpuSeconds&&timing.EOD.p95Ms<=ownEndDamageGate.maxP95Ms
  :rootCoverageGate
  ?rootComparison.groups>=rootCoverageGate.minGroups&&rootComparison.delta>=rootCoverageGate.minGain
    &&rootComparison.interval[0]>0&&timing.RC.cpuSeconds<=rootCoverageGate.maxCpuRatio*timing.P.cpuSeconds
    &&timing.RC.p95Ms<=rootCoverageGate.maxP95Ms&&Object.values(rootCoverageOpponents).every(
      result=>result.groups>=rootCoverageGate.minGroupsPerOpponent&&result.delta>=rootCoverageGate.allowedOpponentDrop)
  :aggroOpeningGate
  ?openingStyleGate&&openingEffect.groups>=aggroOpeningGate.minGroups&&openingEffect.delta>=aggroOpeningGate.minGain
    &&openingEffect.interval[0]>aggroOpeningGate.minInterval&&timing.BM.cpuSeconds<=aggroOpeningGate.maxCpuRatio*timing.P.cpuSeconds
    &&timing.BM.p95Ms<=aggroOpeningGate.maxP95Ms
  :aggroTempoGate
  ?deckEffect.groups>=aggroTempoGate.minGroups&&deckEffect.delta>=aggroTempoGate.minGain
    &&deckEffect.interval[0]>aggroTempoGate.minInterval&&timing.S10.cpuSeconds<=aggroTempoGate.maxCpuRatio*timing.S00.cpuSeconds
    &&timing.S10.p95Ms<=aggroTempoGate.maxP95Ms
  :naturalClearGate
  ?clear.naturalClear.groups>=naturalClearGate.minGroups&&clear.naturalClear.delta>=naturalClearGate.minGain
    &&clear.naturalClear.interval[0]>0&&clear.standard.groups>=naturalClearGate.minStandardGroups
    &&clear.standard.delta>=naturalClearGate.minStandard&&timing.K.cpuSeconds<=naturalClearGate.maxCpuRatio*timing.P.cpuSeconds
    &&timing.K.p95Ms<=naturalClearGate.maxP95Ms
    &&opponentActivated
  :clearIncrementGate
  ?clearIncrement.naturalClear.groups>=clearIncrementGate.minGroups&&clearIncrement.naturalClear.delta>=clearIncrementGate.minGain
    &&clearIncrement.naturalClear.interval[0]>0&&clearIncrement.standard.groups>=clearIncrementGate.minStandardGroups
    &&clearIncrement.standard.delta>=clearIncrementGate.minStandard
    &&timing[arms[1]].cpuSeconds<=clearIncrementGate.maxCpuRatio*timing.K.cpuSeconds
    &&timing[arms[1]].p95Ms<=clearIncrementGate.maxP95Ms
  :faceReachGate
  ?faceReach.groups>=faceReachGate.minGroups&&faceReach.delta>=faceReachGate.minGain
    &&faceReachGate.exactP<faceReachGate.maxExactP
    &&timing.Reach.cpuSeconds<=faceReachGate.maxCpuRatio*timing.K.cpuSeconds
    &&timing.Reach.p95Ms<=faceReachGate.maxP95Ms
  :protectiveTradeGate
  ?protectiveTrade.groups>=protectiveTradeGate.minGroups&&protectiveTrade.delta>=protectiveTradeGate.minGain
    &&protectiveTradeGate.exactP<protectiveTradeGate.maxExactP
    &&timing.Trade.cpuSeconds<=protectiveTradeGate.maxCpuRatio*timing.K.cpuSeconds
    &&timing.Trade.p95Ms<=protectiveTradeGate.maxP95Ms
  :confirmation
  ?draw.miracle.groups>=250&&draw.miracle.delta>=.05&&draw.miracle.interval[0]>.02
    &&draw.miracleEqualCpu.groups>=230&&draw.miracleEqualCpu.delta>.02
    &&comparisons['F-A'].miracle.delta!==null&&comparisons['F-A'].miracle.delta>=0
    &&comparisons['F-A'].standard.delta!==null&&comparisons['F-A'].standard.delta>=-.05
  :phase==='ap'
  ?pairedEndTurn.groups>=140&&pairedEndTurn.delta>=.02&&pairedEndTurn.interval[0]>0
  :phase==='acfh'?continuation.miracle.groups>=60&&continuation.miracle.delta>=.05&&continuation.miracle.interval[0]>0
    &&continuationBaseline.standard.delta!==null&&continuationBaseline.standard.delta>=-.05
  :phase==='acf'?draw.miracle.groups>=60&&draw.miracle.delta>=.05&&draw.miracle.interval[0]>0
    &&draw.standard.delta!==null&&draw.standard.delta>=-.05
    :phase==='pg'?mana.groups>=140&&mana.delta>=.015&&mana.interval[0]>0&&timing.G.cpuSeconds<=1.25*timing.P.cpuSeconds
    :phase==='pw'?depth.groups>=140&&depth.delta>=.02&&depth.interval[0]>0
    :lowFloorGate?lowDepth.low.groups>=lowFloorGate.minGroups&&lowDepth.low.delta>=lowFloorGate.minGain
    &&lowFloorGate.exactP<lowFloorGate.maxExactP&&lowDepth.standard.delta!==null&&lowDepth.standard.delta>=lowFloorGate.minOverall
    &&timing.Y.cpuSeconds<=lowFloorGate.maxCpuRatio*timing.P.cpuSeconds&&timing.Y.p95Ms<=lowFloorGate.maxP95Ms
    :clearGate?clear.clearExposure.groups>=clearGate.minGroups&&clear.clearExposure.delta>=clearGate.minGain
    &&clearGate.exactP<clearGate.maxExactP&&clear.standard.delta!==null&&clear.standard.delta>=clearGate.minStandard
    &&timing.K.cpuSeconds<=clearGate.maxCpuRatio*timing.P.cpuSeconds&&timing.K.p95Ms<=clearGate.maxP95Ms
    :expiringAttackGate?expiringAttack.groups>=expiringAttackGate.minGroups&&expiringAttack.delta>=expiringAttackGate.minGain
    &&expiringAttackGate.exactP<expiringAttackGate.maxExactP
    &&timing.J.cpuSeconds<=expiringAttackGate.maxCpuRatio*timing.P.cpuSeconds&&timing.J.p95Ms<=expiringAttackGate.maxP95Ms
    :visibleReplyGate?visibleReply.groups>=visibleReplyGate.minGroups&&visibleReply.delta>=visibleReplyGate.minGain
    &&visibleReplyGate.exactP<visibleReplyGate.maxExactP
    &&timing.X.cpuSeconds<=visibleReplyGate.maxCpuRatio*timing.P.cpuSeconds&&timing.X.p95Ms<=visibleReplyGate.maxP95Ms
    :crossed&&interaction.standard.groups>=140&&Math.abs(interaction.standard.delta)>=.02
      &&(interaction.standard.interval[0]>0||interaction.standard.interval[1]<0);
const panels=runs.map(({plan,journalSha256})=>({seedBase:plan.identity.seedBase,planHash:plan.planHash,journalSha256}));
console.log(JSON.stringify({pool,phase,...(confirmation?{seedBases,panels}:panels[0]),
  comparisons,interaction,lowFloorGate,clearGate,naturalClearGate,...(phase==='kn'?{clearFallbackGate:clearIncrementGate}:phase==='kt'?{clearSetupGate:clearIncrementGate}:pairedClear?{pairedClearGate:clearIncrementGate}:{}),expiringAttackGate,visibleReplyGate,protectiveTradeGate,faceReachGate,aggroTempoGate,aggroOpeningGate,timing,standardTiming:metrics(standardRows),equalCpuSeconds:standardCpu.seconds,
  ...(rootCoverage?{rootCoverageGate,rootCoverageOpponents}:{}),...(ownEndDamage?{ownEndDamageGate}:{}),
  ...(randomStartHoldout?{randomStartGate}:{}),
  ...(timedRemovalGate?{timedRemovalGate}:{}),...(timedCrossGate?{timedCrossGate}:{}),...(timedFallbackGate?{timedFallbackGate}:{}),
  ...(temporaryReturnHoldout?{temporaryReturnGate}:{}),
  ...(opponentEvidence?{opponentEvidence}:{}),
  ...(nativeDeckEvidence?{nativeDeckEvidence}:{}),
  ...(naturalSpellEvidence?{naturalSpellEvidence,naturalSpellGate}:{}),
  ...(hasMiracle?{miracleTiming:metrics(miracleRows),miracleEqualCpuSeconds:miracleCpu.seconds}:{}),
  ...(hasClearExposure?{clearExposureTiming:metrics(exposureRows),clearExposureEqualCpuSeconds:exposureCpu.seconds}:{}),meetsStudyThreshold},null,2));
