import {appendFileSync,closeSync,existsSync,openSync,readFileSync,truncateSync,unlinkSync,writeFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import {approvedEncounters,checkResearchDeck,hash,readPool,researchDeck} from './research-pool.ts';
import {arms,researchOpeningFloor,runResearchMatch,settings} from './research-match.ts';
import type {Arm} from './research-match.ts';
import {canMarkOwnEndRemoval,hasKnownOwnEndBoardEffect,hasUnconditionalStartClear} from '../../packages/engine/src/bot-research-use.ts';
import {createGame,HERO_CLASSES} from '../../packages/engine/src/index.ts';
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
if(!['a','ab','ac','ap','d421-all','pw','py','pk','pkn','pkw','pkd','pkb','pkc','pkk','peo-dev','peod','peon','ptd-dev','ptn-dev','ptd','ptdf-dev','ptdf','ptdfc','ptdfl','ptdflw','ptdfln','all'].includes(phase))throw Error('Unknown phase.');
const seedBase=Number(value('--seed')??(mode==='holdout'?931221:120010));
const repeats=Number(value('--repeats')??(mode==='holdout'?4:1));
const lowFloorDepth=phase==='py';
const controlledClear=phase==='pk';
const naturalClear=phase==='pkn';
const roleDrawOpponent=phase==='pkd';
const deeperOpponent=phase==='pkw';
const registeredOpponents={pkb:{arm:'B',seed:203107717},pkc:{arm:'C',seed:207207247},pkk:{arm:'K',seed:219909097}} as const;
const registered=registeredOpponents[phase as keyof typeof registeredOpponents];
if(registered&&seedBase!==registered.seed)throw Error('Use the registered game seed for this opponent.');
const timedFallbackLowSearchOpponent=phase==='ptdflw';
const timedFallbackNativeDecks=phase==='ptdfln';
const timedFallbackLowOpening=phase==='ptdfl'||timedFallbackLowSearchOpponent||timedFallbackNativeDecks;
const timedFallbackAgainstDrawPolicy=phase==='ptdfc'||timedFallbackLowOpening;
const fixedOpponent=timedFallbackLowSearchOpponent?'W':timedFallbackAgainstDrawPolicy?'C':deeperOpponent?'W':roleDrawOpponent?'D':registered?.arm??'A';
const ownEndDevelopment=phase==='peo-dev';
if(ownEndDevelopment&&(mode!=='development'||repeats!==9||seedBase!==228104279))throw Error('Use the registered own-end development plan.');
const ownEndForcedDamage=phase==='peod',ownEndNatural=phase==='peon';
const ownEndDamage=ownEndForcedDamage||ownEndNatural;
if(ownEndForcedDamage&&(mode!=='holdout'||repeats!==108||seedBase!==236801419))throw Error('Use the registered own-end damage holdout.');
if(ownEndNatural&&(mode!=='holdout'||repeats!==54||seedBase!==256806613))throw Error('Use the registered non-forced own-end trial.');
const ownEndStudy=ownEndDevelopment||ownEndDamage;
const timedFallbackDevelopment=phase==='ptdf-dev';
const timedFallbackHoldout=phase==='ptdf'||timedFallbackAgainstDrawPolicy;
const timedFallbackStudy=timedFallbackDevelopment||timedFallbackHoldout;
const timedRemovalNatural=phase==='ptn-dev';
const timedRemovalHoldout=phase==='ptd';
const timedRemoval=phase==='ptd-dev'||timedRemovalNatural||timedRemovalHoldout||timedFallbackStudy;
if(timedFallbackDevelopment&&(mode!=='development'||repeats!==18||seedBase!==301707499))
  throw Error('Use the registered timed removal fallback development plan.');
if(timedFallbackHoldout&&(mode!=='holdout'||repeats!==36||seedBase!==(timedFallbackNativeDecks?364907123:timedFallbackLowSearchOpponent?355013873:timedFallbackLowOpening?339807113:timedFallbackAgainstDrawPolicy?321309817:310905119)))
  throw Error('Use the registered timed removal fallback holdout.');
if(timedRemoval&&!timedRemovalHoldout&&!timedFallbackStudy&&(mode!=='development'||repeats!==9||seedBase!==(timedRemovalNatural?271703819:268603721)))
  throw Error('Use the registered own timed removal plan.');
if(timedRemovalHoldout&&(mode!=='holdout'||repeats!==36||seedBase!==279502163))
  throw Error('Use the registered ordinary-deal timed removal holdout.');
const deckSeedBase=registered?202103941:seedBase;
const visibleClear=controlledClear||naturalClear||deeperOpponent||roleDrawOpponent||Boolean(registered);
const nineClasses=phase==='ap'||phase==='d421-all'||phase==='pw'||lowFloorDepth||visibleClear;
const patchedOpponent=(nineClasses&&phase!=='ap')||ownEndStudy||timedRemoval;
const expectedRepeats=deeperOpponent||roleDrawOpponent||registered?27:lowFloorDepth||naturalClear?36:9;
if(nineClasses&&(mode!=='holdout'||repeats!==expectedRepeats))throw Error(`Use --mode holdout --repeats ${expectedRepeats} for this phase.`);
const limit=Number(value('--batch')??Number.MAX_SAFE_INTEGER);
if(![seedBase,repeats,limit].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Invalid seed or budget.');
const card=value('--catalog'),roster=value('--roster');
if(!!card!==!!roster || card&&opt.includes('--legacy'))throw Error('Supply both approved card catalog and roster.');
const pool=readPool(card&&roster?{catalog:card,roster}:opt.includes('--legacy')?{legacy:'v0.35.0'}:undefined);
const sessions=value('--checkpoint'), stopFile=value('--stop-file');
const selectedArms:readonly Arm[]=timedFallbackStudy?['TD','TF']:timedRemoval?['K','TD']:ownEndDamage?['K','EOD']:ownEndDevelopment?['K','EO']:phase==='a'?['A']:phase==='ab'?['A','B']:phase==='ac'?['A','C']:phase==='ap'?['A','P']:phase==='pw'?['P','W']:lowFloorDepth?['P','Y']:visibleClear?['P','K']:arms;
const regional=mode==='regions'?approvedEncounters(pool):undefined;
const planPolicy = (hero:HeroClass, style:DeckStyle, seed:number) => researchDeck(pool,hero,style,seed);
type Fixture={id:string;seed:number;candidate:Deck;opponent:Deck;style:string;opponentStyle:string;region?:string;featured?:string;ownFeatured?:string;clearExposure?:true};
function includeOwnEndSource(generated:Deck,id:string,kind:'all'|'damage'):Deck {
  const source=pool.catalog[id];
  if(!pool.active.has(id)||source?.kind!=='minion'||source.class!=='neutral'||!hasKnownOwnEndBoardEffect(source,kind))throw Error('The own-end fixture needs an approved effect source.');
  if(generated.cards.includes(id))return generated;
  const cards=generated.cards.slice();
  const slot=cards.map((cardId,index)=>({card:pool.catalog[cardId],index}))
    .filter(row=>row.card.kind==='minion'&&row.card.rarity!=='legendary')
    .sort((a,b)=>Math.abs(a.card.cost-source.cost)-Math.abs(b.card.cost-source.cost))[0];
  if(!slot)throw Error('The own-end fixture needs a replaceable minion.');
  cards[slot.index]=id;
  const deck={...generated,cards};
  checkResearchDeck(pool,deck);
  return deck;
}
const inheritedPath=value('--deck-pair');
if((deeperOpponent||roleDrawOpponent||registered||ownEndStudy||timedRemoval)&&inheritedPath)throw Error('Use the frozen matchup matrix for this study.');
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
  : ownEndStudy&&!ownEndNatural
  ? (ownEndDamage?['baron_geddon']:['imp_master','hogger','baron_geddon']).flatMap((id,index)=>styles.flatMap((opponentStyle,opp)=>Array.from({length:repeats},(_,repeat)=>{
      const hero=HERO_CLASSES[repeat%HERO_CLASSES.length];
      const offset=index*4*repeats+opp*repeats+repeat,style=styles[(index+opp+repeat)%styles.length];
      const candidate=includeOwnEndSource(planPolicy(hero,style,seedBase+offset*9349),id,ownEndDamage?'damage':'all');
      return { id:id+'/'+opponentStyle+'/'+hero+(ownEndDamage?'/'+Math.floor(repeat/HERO_CLASSES.length):''),seed:(seedBase+Math.imul(offset+1,2654435761))>>>0,style,opponentStyle,candidate,
        opponent:planPolicy(HERO_CLASSES[(repeat+opp+1)%9],opponentStyle,seedBase+offset*12647),ownFeatured:id };
    })))
  : styles.flatMap((style,index)=>styles.flatMap((opponentStyle,opp)=>
    Array.from({length:repeats},(_,repeat)=>{
      const id=style+'/'+opponentStyle+'/'+repeat;
      const allHeroes=nineClasses||ownEndNatural||timedRemoval;
      const ownHero=timedRemoval?'warlock':allHeroes?HERO_CLASSES[repeat%HERO_CLASSES.length]:ownHeroes[index];
      const opponentHero=allHeroes?HERO_CLASSES[(repeat+1+opp)%HERO_CLASSES.length]:opposingHeroes[opp];
      const ownSeed=deckSeedBase+index*991+(allHeroes?repeat*9349:0);
      const opponentSeed=deckSeedBase+opp*613+73+(allHeroes?repeat*12647:0);
      const generated=planPolicy(ownHero,style,ownSeed);
      return {id,seed:(seedBase+Math.imul(index*4*repeats+opp*repeats+repeat+1,2654435761))>>>0,style,opponentStyle,
        candidate:ownEndNatural?includeOwnEndSource(generated,'baron_geddon','damage'):generated,opponent:planPolicy(opponentHero,opponentStyle,opponentSeed)};
    })));
if(timedRemoval){
  const source=pool.cards.find(card=>pool.active.has(card.id)&&card.class==='warlock'&&canMarkOwnEndRemoval(card));
  if(!source)throw Error('The timed removal study needs an approved Warlock spell.');
  for(const [index,scene] of cases.entries()){
    if(!timedFallbackNativeDecks&&!scene.candidate.cards.includes(source.id)){
      const slot=scene.candidate.cards.map((id,index)=>({index,card:pool.catalog[id]}))
        .filter(({card})=>card.kind==='spell'&&card.rarity!=='legendary')
        .sort((a,b)=>Math.abs(a.card.cost-source.cost)-Math.abs(b.card.cost-source.cost))[0];
      if(!slot)throw Error('The timed removal study needs a replaceable spell.');
      scene.candidate.cards[slot.index]=source.id;
    }
    checkResearchDeck(pool,scene.candidate);
    if(timedFallbackLowOpening){
      // Freeze a pre-mulligan low opening before any policy runs.
      const dealSeeds=Array.from({length:256},(_,attempt)=>(seedBase+Math.imul(1+index*256+attempt,2654435761))>>>0);
      const eligible=dealSeeds.find(seed=>([0,1] as const).some(seat=>{
        const decks:[Deck,Deck]=seat===0?[scene.candidate,scene.opponent]:[scene.opponent,scene.candidate];
        const hand=createGame(pool.catalog,decks,{seed,firstPlayer:0}).players[seat].hand.map(card=>card.cardId);
        return researchOpeningFloor(pool.catalog,scene.candidate,hand).lowFloor;
      }));
      if(eligible===undefined)throw Error('No low opening in the registered seed block.');
      scene.seed=eligible;
    }
    if(timedRemovalHoldout||timedFallbackStudy)continue;
    if(!timedRemovalNatural){
      scene.ownFeatured=source.id;
      continue;
    }
    // Select on the deal alone. The subsequent bot chooses the mulligan and all plays normally.
    const dealSeeds=Array.from({length:256},(_,offset)=>(seedBase+Math.imul(1+index*256+offset,2654435761))>>>0);
    const eligibleSeed=dealSeeds.find(seed=>[0,1].some(seat=>{
      const decks:[Deck,Deck]=seat===0?[scene.candidate,scene.opponent]:[scene.opponent,scene.candidate];
      return createGame(pool.catalog,decks,{seed,firstPlayer:0}).players[seat].hand.some(card=>card.cardId===source.id);
    }));
    if(eligibleSeed===undefined)throw Error('No naturally dealt effect card in the registered seed block.');
    scene.seed=eligibleSeed;
  }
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
if(!nineClasses && !ownEndStudy && !timedRemoval && !inherited && !regional && mode!=='deck' && mode!=='cross' && !opt.includes('--legacy')){
  try{checkResearchDeck(pool,miracle);miracleStatus='fixed 30-card research Miracle';}
  catch(error){miracleStatus='rebuild pending: '+(error instanceof Error?error.message:String(error));}
}
if(miracleStatus==='fixed 30-card research Miracle'){
  for(const [index,opponentStyle] of styles.entries())cases.push({id:'miracle/'+opponentStyle,style:'miracle',opponentStyle,
    seed:(seedBase+Math.imul(97+index,2654435761))>>>0,candidate:miracle,opponent:planPolicy(opposingHeroes[index],opponentStyle,seedBase+791)});
}

const jobs=cases.flatMap(scene=>([0,1] as const).flatMap(seat=>{
  if(mode==='regions')return [{scene,seat,cell:'A',arm:'A' as const,deck:scene.candidate}];
  if(mode==='deck'||mode==='cross'){
    const deck=planPolicy(scene.candidate.heroClass,scene.style as DeckStyle,(scene.seed^0x3b9891)>>>0);
    const crossed: {cell:string;arm:Arm;deck:Deck}[]=[{cell:'S00',arm:'A' as const,deck:scene.candidate},{cell:'S10',arm:'A' as const,deck}];
    if(mode==='cross')crossed.push({cell:'S01',arm:'B',deck:scene.candidate},{cell:'S11',arm:'B',deck});
    return crossed.map(job=>({scene,seat,...job}));
  }
  return selectedArms.map((_,i)=>selectedArms[(i+seat+scene.seed)%selectedArms.length]).map(arm=>({scene,seat,cell:arm,arm,deck:scene.candidate}));
}));
const identity={pool:pool.info,mode,phase,seedBase,repeats,settings,regional:regional?.hash,
  ...(registered||timedFallbackAgainstDrawPolicy?{fixedOpponent,deckSeedBase}:{}),
  ...(timedFallbackLowOpening?{selectLowOpening:true}:{}),
  ...(timedFallbackNativeDecks?{unmodifiedGeneratedDecks:true}:{}),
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
    const row={...runResearchMatch(pool,scene.seed,deck,scene.opponent,seat,arm,scene.featured,patchedOpponent,visibleClear,fixedOpponent,scene.ownFeatured,ownEndNatural,timedRemovalNatural||timedRemovalHoldout||timedFallbackStudy,timedFallbackStudy),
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
const contrasts=mode==='deck'?[['S10','S00']]:mode==='cross'?[['S01','S00'],['S10','S00'],['S11','S10'],['S11','S01']]
  :timedFallbackStudy?[['TF','TD']]:timedRemoval?[['TD','K']]:ownEndDamage?[['EOD','K']]:ownEndDevelopment?[['EO','K']]:phase==='ap'?[['P','A']]:phase==='pw'?[['W','P']]:lowFloorDepth?[['Y','P']]:visibleClear?[['K','P']]
  :[['B','A'],['C','A'],['D','B'],['D','C']];
const comparisons=contrasts.filter(([a,b])=>cells[a]&&cells[b]).map(([a,b])=>({
  ...compare(a,b,rows),low:compare(a,b,rows,true),cpu:compare(a,b,commonRows),
  matchups:Object.fromEntries([...Map.groupBy(rows,row=>row.style+'/'+row.opponentStyle)].map(([key,subset])=>[key,compare(a,b,subset)])),
}));
const interaction=mode==='cross'?comparisons.find(row=>row.comparison==='S11-S10')?.delta??null:null;
const policyEffect=comparisons.find(row=>row.comparison==='S01-S00')?.delta??null;
console.log(JSON.stringify({planHash,identity,checkpoint:sessions,reused,newGames:rows.length-reused,target:jobs.length,
  arms:Object.fromEntries(Object.entries(cells).map(([arm,values])=>[arm,summarize(values!)])),comparisons,
  commonCpu:Number.isFinite(commonCpu)?commonCpu:null,interaction:interaction!==null&&policyEffect!==null?interaction-policyEffect:null,
  ...(mode==='regions'?{tiers:Object.fromEntries([...Map.groupBy(rows,row=>row.opponentStyle)].map(([key,list])=>[key,summarize(list)]))}:{}),
  promotion:'unreviewed',matches:rows.map(({times,...row})=>row)},null,2));
