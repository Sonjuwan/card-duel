import {appendFileSync,closeSync,existsSync,openSync,readFileSync,truncateSync,unlinkSync,writeFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import {aggressionTempoSwap,approvedEncounters,checkResearchDeck,hash,legendaryDeckWithStartClear,readPool,researchDeck} from './research-pool.ts';
import {arms,runResearchMatch,settings} from './research-match.ts';
import type {Arm} from './research-match.ts';
import {hasUnconditionalStartClear} from '../../packages/engine/src/bot-research-use.ts';
import {HERO_CLASSES} from '../../packages/engine/src/index.ts';
import type {Deck,DeckStyle,HeroClass,PlayerId} from '../../packages/engine/src/index.ts';

const styles=['aggression','synergy','control','legendary'] as const satisfies readonly DeckStyle[];
const ownHeroes=['hunter','paladin','warrior','druid'] as const;
const opposingHeroes=['warlock','hunter','priest','mage'] as const;
const miracle:Deck={heroClass:'rogue',cards:[
  'mana_addict','light_warden','battle_watcher','sun_protector','weapon_hone','ambush_dagger','blood_raider','knife_fan',
  'secret_keeper','needle_cut','shadow_rapier','masked_agent','arcane_golem','cold_blade','twin_strike','silent_execution',
  'shadow_duelist','rapid_mission','tide_caller','preparation','doomsayer','shadow_rapier','southsea_captain','smoke_escape',
  'hungry_crab','treachery','stone_warden','precise_stab','blade_burst','auctioneer',
]};
const opt=process.argv.slice(2);
const value=(key:string)=>opt.includes(key)?opt[opt.indexOf(key)+1]:undefined;
const mode=value('--mode')??(opt.includes('--holdout')?'holdout':'development');
if(!['development','holdout','deck','cross','regions','inherited'].includes(mode))throw Error('Unknown research mode.');
const phase=value('--phase')??'all';
if(!['a','ab','ac','ap','d421-all','pw','py','pk','pkn','pkl','kpl','kreach','aggro-tempo-cross','aggro-opening-b','aggro-opening-b-transfer','prc-dev','prc','all'].includes(phase))throw Error('Unknown phase.');
const seedBase=Number(value('--seed')??(mode==='holdout'?931221:120010));
const repeats=Number(value('--repeats')??(mode==='holdout'?4:1));
const lowFloorDepth=phase==='py';
const controlledClear=phase==='pk';
const naturalClear=phase==='pkn';
const pairedClear=phase==='kpl';
const faceReach=phase==='kreach';
const aggroTempoCross=phase==='aggro-tempo-cross';
const rootCoverageHoldout=phase==='prc';
const rootCoverage=phase==='prc-dev'||rootCoverageHoldout;
if(rootCoverageHoldout&&seedBase!==181007521)throw Error('Use the registered independent opening coverage seed.');
const openingTransfer=phase==='aggro-opening-b-transfer';
const aggroOpening=phase==='aggro-opening-b'||openingTransfer;
const legendaryClear=phase==='pkl'||pairedClear;
const visibleClear=controlledClear||naturalClear||legendaryClear;
const nineClasses=rootCoverage||phase==='ap'||phase==='d421-all'||phase==='pw'||lowFloorDepth||visibleClear||faceReach||aggroTempoCross||aggroOpening;
const patchedOpponent=nineClasses&&phase!=='ap';
const expectedRepeats=rootCoverageHoldout?54:openingTransfer?252:aggroOpening?756:aggroTempoCross?432:legendaryClear?108:faceReach?54:lowFloorDepth||naturalClear?36:9;
const expectedMode=phase==='prc-dev'?'development':'holdout';
if(nineClasses&&(mode!==expectedMode||repeats!==expectedRepeats))throw Error(`Use --mode ${expectedMode} --repeats ${expectedRepeats} for this phase.`);
const limit=Number(value('--batch')??Number.MAX_SAFE_INTEGER);
if(![seedBase,repeats,limit].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Invalid seed or budget.');
const card=value('--catalog'),roster=value('--roster');
if(!!card!==!!roster || card&&opt.includes('--legacy'))throw Error('Supply both approved card catalog and roster.');
const pool=readPool(card&&roster?{catalog:card,roster}:opt.includes('--legacy')?{legacy:'v0.35.0'}:undefined);
const sessions=value('--checkpoint'), stopFile=value('--stop-file');
const selectedArms:readonly Arm[]=rootCoverage?['P','RC']:aggroOpening?['P','BM']:phase==='a'?['A']:phase==='ab'?['A','B']:phase==='ac'?['A','C']:phase==='ap'?['A','P']:phase==='pw'?['P','W']:lowFloorDepth?['P','Y']:pairedClear?['K','Pair']:faceReach?['K','Reach']:visibleClear?['P','K']:arms;
const regional=mode==='regions'?approvedEncounters(pool):undefined;
const planPolicy = (hero:HeroClass, style:DeckStyle, seed:number) => researchDeck(pool,hero,style,seed);
const studyStyles=aggroTempoCross||aggroOpening?['aggression'] as const:styles;
const studyOpponents=openingTransfer?['aggression','synergy','control'] as const
  :legendaryClear||aggroTempoCross||aggroOpening?['legendary'] as const:styles;
type Fixture={id:string;seed:number;candidate:Deck;variant?:Deck;opponent:Deck;style:string;opponentStyle:string;region?:string;featured?:string;clearExposure?:true};
const tempoSwap=aggroTempoCross?aggressionTempoSwap(pool):undefined;
function studyDeck(hero:HeroClass,style:DeckStyle,seed:number):Pick<Fixture,'candidate'|'variant'>{
  if(!tempoSwap)return {candidate:planPolicy(hero,style,seed)};
  for(let attempt=0;attempt<64;attempt++){
    const candidate=planPolicy(hero,style,(seed+attempt*104729)>>>0);
    const variant=tempoSwap(candidate);
    if(variant)return {candidate,variant};
  }
  throw Error('Unable to generate an eligible aggression tempo-swap fixture.');
}
const inheritedPath=value('--deck-pair');
if((legendaryClear||faceReach||aggroTempoCross||aggroOpening||rootCoverage)&&inheritedPath)throw Error('Use the frozen matchup matrix for this study.');
if(mode==='inherited'&&!inheritedPath)throw Error('Supply the validated inherited deck pair.');
const inherited=inheritedPath?JSON.parse(readFileSync(inheritedPath,'utf8')) as {candidate:Deck;opponent:Deck}:undefined;
if(inherited){checkResearchDeck(pool,inherited.candidate);checkResearchDeck(pool,inherited.opponent);}
const cases:Fixture[]=inherited
  ? Array.from({length:repeats},(_,index)=>({id:'inherited/'+index,seed:(seedBase+Math.imul(index+1,2654435761))>>>0,
    ...inherited,style:'inherited',opponentStyle:'inherited'}))
  : regional
  ? regional.entries.map(row=>({id:row.id,seed:(seedBase+Math.imul(regional.entries.findIndex(entry=>entry.regionId===row.regionId)+1,2654435761))>>>0,
    candidate:planPolicy('hunter','aggression',212),opponent:row.deck,
    style:'aggression',opponentStyle:row.rarity,region:row.regionId,featured:row.featuredCardId}))
  : studyStyles.flatMap((style,index)=>studyOpponents.flatMap((opponentStyle,studyIndex)=>
    Array.from({length:repeats},(_,repeat)=>{
      const opp=styles.indexOf(opponentStyle);
      const id=style+'/'+opponentStyle+'/'+repeat;
      const ownHero=nineClasses?HERO_CLASSES[repeat%HERO_CLASSES.length]:ownHeroes[index];
      const opponentRotation=aggroTempoCross||aggroOpening?Math.floor(repeat/HERO_CLASSES.length):1+opp;
      const opponentHero=nineClasses?HERO_CLASSES[(repeat+opponentRotation)%HERO_CLASSES.length]:opposingHeroes[opp];
      const ownSeed=seedBase+index*991+(openingTransfer?studyIndex*39707614+repeat*263189
        :aggroOpening?repeat*196613:nineClasses?repeat*9349:0);
      const opponentSeed=seedBase+opp*613+73+(aggroOpening?HERO_CLASSES.indexOf(opponentHero)*12647:nineClasses?repeat*12647:0);
      return {id,seed:(seedBase+Math.imul(index*studyOpponents.length*repeats+studyIndex*repeats+repeat+1,2654435761))>>>0,style,opponentStyle,
        ...studyDeck(ownHero,style,ownSeed),opponent:legendaryClear
          ?legendaryDeckWithStartClear(pool,opponentHero,opponentSeed):planPolicy(opponentHero,opponentStyle,opponentSeed)};
    })));
if(openingTransfer||rootCoverageHoldout){
  const repeatNumber=(fixture:Fixture)=>Number(fixture.id.split('/').at(-1));
  cases.sort((a,b)=>repeatNumber(a)-repeatNumber(b)||a.opponentStyle.localeCompare(b.opponentStyle));
}
if(controlledClear){
  const hazard=pool.cards.find(card=>card.class==='neutral'&&pool.active.has(card.id)&&hasUnconditionalStartClear(card));
  if(!hazard)throw Error('No approved neutral start-of-turn board clear in the supplied pool.');
  const controlledRepeats=18;
  const casesBeforeExposure=cases.length;
  for(const style of styles) for(const [opponentIndex,opponentStyle] of styles.entries()){
    for(let repeat=0;repeat<controlledRepeats;repeat++){
      const offset=cases.length-casesBeforeExposure;
      const candidate=planPolicy(HERO_CLASSES[repeat%HERO_CLASSES.length],style,seedBase+2113457+offset*9349);
      const opponent=planPolicy(HERO_CLASSES[(repeat+opponentIndex+1)%HERO_CLASSES.length],opponentStyle,seedBase+3190261+offset*12647);
      if(!opponent.cards.includes(hazard.id)){
        const removable=opponent.cards.map((id,index)=>({card:pool.catalog[id],index})).filter(({card})=>card.kind==='minion');
        removable.sort((a,b)=>Math.abs(a.card.cost-hazard.cost)-Math.abs(b.card.cost-hazard.cost));
        if(!removable.length)throw Error('Controlled exposure needs a replaceable minion.');
        opponent.cards[removable[0].index]=hazard.id;
      }
      checkResearchDeck(pool,opponent);
      cases.push({id:'clear-exposure/'+style+'/'+opponentStyle+'/'+repeat,clearExposure:true,featured:hazard.id,
        seed:(seedBase+Math.imul(casesBeforeExposure+offset+1,2654435761))>>>0,candidate,opponent,style,opponentStyle});
    }
  }
}
let miracleStatus:string|undefined;
if(!nineClasses && !inherited && !regional && mode!=='deck' && mode!=='cross' && !opt.includes('--legacy')){
  try{checkResearchDeck(pool,miracle);miracleStatus='fixed 30-card research Miracle';}
  catch(error){miracleStatus='rebuild pending: '+(error instanceof Error?error.message:String(error));}
}
if(miracleStatus==='fixed 30-card research Miracle'){
  for(const [index,opponentStyle] of styles.entries())cases.push({id:'miracle/'+opponentStyle,style:'miracle',opponentStyle,
    seed:(seedBase+Math.imul(97+index,2654435761))>>>0,candidate:miracle,opponent:planPolicy(opposingHeroes[index],opponentStyle,seedBase+791)});
}

const jobs=cases.flatMap(scene=>([0,1] as const).flatMap(seat=>{
  if(mode==='regions')return [{scene,seat,cell:'A',arm:'A' as const,deck:scene.candidate}];
  if(scene.variant){
    const crossed=[{cell:'S00',arm:'P' as const,deck:scene.candidate},{cell:'S10',arm:'P' as const,deck:scene.variant},
      {cell:'S01',arm:'B' as const,deck:scene.candidate},{cell:'S11',arm:'B' as const,deck:scene.variant}];
    return crossed.map((_,index)=>({scene,seat,...crossed[(index+seat+scene.seed)%crossed.length]}));
  }
  if(mode==='deck'||mode==='cross'){
    const deck=planPolicy(scene.candidate.heroClass,scene.style as DeckStyle,(scene.seed^0x3b9891)>>>0);
    const crossed: {cell:string;arm:Arm;deck:Deck}[]=[{cell:'S00',arm:'A' as const,deck:scene.candidate},{cell:'S10',arm:'A' as const,deck}];
    if(mode==='cross')crossed.push({cell:'S01',arm:'B',deck:scene.candidate},{cell:'S11',arm:'B',deck});
    return crossed.map(job=>({scene,seat,...job}));
  }
  return selectedArms.map((_,i)=>selectedArms[(i+seat+scene.seed)%selectedArms.length]).map(arm=>({scene,seat,cell:arm,arm,deck:scene.candidate}));
}));
const identity={pool:pool.info,mode,phase,seedBase,repeats,settings,regional:regional?.hash,
  runner:hash(Buffer.concat(['four-policy-pilot.ts','research-match.ts','research-pool.ts'].map(file=>readFileSync(new URL(file,import.meta.url))))),
  fixtures:hash(JSON.stringify(jobs)),miracle:miracleStatus};
const planHash=hash(JSON.stringify(identity));
const keys=jobs.map(({scene,seat,cell})=>hash(JSON.stringify([planHash,scene.id,scene.seed,seat,cell])));
type Row=ReturnType<typeof runResearchMatch>&{id:string;key:string;cell:string;style:string;opponentStyle:string;region?:string};
const rows:Row[]=[];
const lease=sessions?openSync(sessions+'.lock','wx'):undefined;
let stop=false;
const requestStop=()=>{stop=true;};
process.once('SIGINT',requestStop);process.once('SIGTERM',requestStop);
let reused=0;
try {
  if(sessions && lease!==undefined){
    writeFileSync(lease,String(process.pid),{flush:true});
    const header=sessions+'.plan.json';
    if(!existsSync(header))writeFileSync(header,JSON.stringify({planHash,identity,cases,jobs:jobs.length},null,2),{flag:'wx',flush:true});
    if(JSON.parse(readFileSync(header,'utf8')).planHash!==planHash)throw Error('Start a new checkpoint for changed research conditions.');
    if(existsSync(sessions)){
      const journal=readFileSync(sessions,'utf8'), end=journal.lastIndexOf('\n')+1;
      for(const line of journal.slice(0,end).split('\n').filter(Boolean)){
        const row=JSON.parse(line) as Row;
        if(row.key!==keys[rows.length])throw Error('Unexpected or duplicated research game key.');
        rows.push(row);
      }
      if(end<journal.length){
        writeFileSync(sessions+'.partial-'+Date.now(),journal.slice(end),{flag:'wx',flush:true});
        truncateSync(sessions,Buffer.byteLength(journal.slice(0,end)));
      }
    }
  }
  reused=rows.length;
  for(let index=rows.length;index<Math.min(jobs.length,reused+limit)&&!stop&&!(stopFile&&existsSync(stopFile));index++){
    const {scene,seat,arm,deck,cell}=jobs[index];
    const row={...runResearchMatch(pool,scene.seed,deck,scene.opponent,seat,arm,scene.featured,patchedOpponent,visibleClear),
      key:keys[index],id:scene.id,cell,style:scene.style,opponentStyle:scene.opponentStyle,region:scene.region};
    if(sessions)appendFileSync(sessions,JSON.stringify(row)+'\n',{flush:true});
    rows.push(row);
    await setImmediate();
  }
}finally{
  if(sessions&&lease!==undefined){closeSync(lease);unlinkSync(sessions+'.lock');}
  process.off('SIGINT',requestStop);process.off('SIGTERM',requestStop);
}
function summarize(rows:Row[]) {
  const times=rows.flatMap(row=>row.times).sort((a,b)=>a-b), completed=rows.filter(row=>row.score!==null);
  return {games:rows.length,completed:completed.length,capped:rows.length-completed.length,
    score:completed.reduce((sum,row)=>sum+row.score!,0),lowFloor:completed.filter(row=>row.lowFloor).map(row=>row.score),
    cpuMicros:rows.reduce((sum,row)=>sum+row.cpuMicros,0),p95:times[Math.ceil(times.length*.95)-1]??null,
    overBudget:times.filter(ms=>ms>settings.latencyMs).length,decisions:times.length,
    drawCalls:rows.reduce((sum,row)=>sum+row.sampleCalls,0),changed:rows.filter(row=>row.firstDifference).length};
}
const cells=Object.groupBy(rows,row=>row.cell);
const budgets=Object.values(cells).map(cell=>summarize(cell!).cpuMicros);
const commonCpu=Math.min(...budgets);
const commonRows=Object.values(cells).flatMap(cell=>{
  let cost=0;
  return cell!.filter(row=>(cost+=row.cpuMicros)<=commonCpu);
});
function compare(next:string,previous:string,input:Row[],low=false){
  const pairs=[...Map.groupBy(input.filter(row=>(row.cell===next||row.cell===previous)&&(!low||row.style!=='miracle')),row=>row.id).values()];
  const values=pairs.flatMap(group=>{
    if(!low)return group.length===4&&group.every(row=>row.score!==null)
      ?[group.reduce((sum,row)=>sum+(row.cell===next?1:-1)*row.score!,0)/2]:[];
    const seats=[...Map.groupBy(group,row=>row.seat).values()].filter(seat=>seat.length===2&&seat.every(row=>row.score!==null&&row.lowFloor));
    return seats.length?[seats.reduce((sum,seat)=>sum+seat.reduce((points,row)=>points+(row.cell===next?1:-1)*row.score!,0),0)/seats.length]:[];
  });
  const delta=values.length?values.reduce((sum,x)=>sum+x,0)/values.length:null;
  const radius=Math.sqrt(2*Math.log(40)/values.length);
  return {comparison:next+'-'+previous,pairs:values.length,delta,
    interval:delta===null?null:[Math.max(-1,delta-radius),Math.min(1,delta+radius)]};
}
const contrasts=rootCoverage?[['RC','P']]:aggroOpening?[['BM','P']]:aggroTempoCross?[['S10','S00'],['S11','S01'],['S01','S00'],['S11','S10']]:mode==='deck'?[['S10','S00']]:mode==='cross'?[['S01','S00'],['S10','S00'],['S11','S10'],['S11','S01']]
  :phase==='ap'?[['P','A']]:phase==='pw'?[['W','P']]:lowFloorDepth?[['Y','P']]:pairedClear?[['Pair','K']]:faceReach?[['Reach','K']]:visibleClear?[['K','P']]
  :[['B','A'],['C','A'],['D','B'],['D','C']];
const comparisons=contrasts.filter(([a,b])=>cells[a]&&cells[b]).map(([a,b])=>({
  ...compare(a,b,rows),low:compare(a,b,rows,true),cpu:compare(a,b,commonRows),
  matchups:Object.fromEntries([...Map.groupBy(rows,row=>row.style+'/'+row.opponentStyle)].map(([key,subset])=>[key,compare(a,b,subset)])),
}));
const interaction=mode==='cross'||aggroTempoCross?comparisons.find(row=>row.comparison==='S11-S10')?.delta??null:null;
const policyEffect=comparisons.find(row=>row.comparison==='S01-S00')?.delta??null;
console.log(JSON.stringify({planHash,identity,checkpoint:sessions,reused,newGames:rows.length-reused,target:jobs.length,
  arms:Object.fromEntries(Object.entries(cells).map(([arm,values])=>[arm,summarize(values!)])),comparisons,
  commonCpu:Number.isFinite(commonCpu)?commonCpu:null,interaction:interaction!==null&&policyEffect!==null?interaction-policyEffect:null,
  ...(mode==='regions'?{tiers:Object.fromEntries([...Map.groupBy(rows,row=>row.opponentStyle)].map(([key,list])=>[key,summarize(list)]))}:{}),
  promotion:'unreviewed',matches:rows.map(({times,...row})=>row)},null,2));
