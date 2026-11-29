import {createHash} from 'node:crypto';
import {appendFileSync,closeSync,existsSync,openSync,readFileSync,truncateSync,unlinkSync,writeFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import {CardStore} from '../server/card-store.ts';
import {deviceBudget} from '../client/src/device-budget.ts';
import {dawnDeckPool,dawnOpponentDeck,dawnTrainingTickets} from '../../packages/campaign/decks.ts';
import {dawnMatchSetup} from '../../packages/campaign/match.ts';
import {dawnStages} from '../../packages/campaign/design.ts';
import {dawnExclusiveDefinitions} from '../../packages/campaign/exclusive-cards.ts';
import {dawnTokenDefinitions} from '../../packages/campaign/tokens.ts';
import {hasDawnOpponentTuning,rankDawnOpponentActions} from '../../packages/campaign/opponent-ai.ts';
import {DEFAULT_BOT_WEIGHTS,HERO_CLASSES,strategicDeck,isBotDifficulty} from '../../packages/engine/src/index.ts';
import type {BotDifficulty,DeckStyle,PlayerId} from '../../packages/engine/src/index.ts';
import type {CombatEvent} from '../../packages/engine/src/combat-observation.ts';
import {playConfiguredTrainingMatch} from './ai-training-match.ts';

type ResearchOptions={phase?:'holdout';candidateIds?:string[];stage?:number;profile?:'device';playerLevel?:BotDifficulty;aiLevelOffset?:number;playerDecks?:'arena';observe?:true;opponentRevision?:1};
type Row={id:string;game:number;seed:number;firstPlayer:PlayerId;profile:number;opponentStyle:DeckStyle;score:number;moves:number;turns:number;truncated:boolean};
const [file,mode,rawBatch='12',rawNodes='60',rawRepeats='24',optionsFile]=process.argv.slice(2);
const batch=Number(rawBatch),nodes=Number(rawNodes),repeats=Number(rawRepeats);
if(!file||!['adventure','arena','boss'].includes(mode)||![batch,nodes,repeats].every(n=>Number.isSafeInteger(n)&&n>0)){
  throw new Error('Usage: node apps/cli/dawn-research.ts CHECKPOINT adventure|arena|boss [batch] [nodes] [games-per-candidate] [options.json]');
}
const options:ResearchOptions|undefined=optionsFile?JSON.parse(readFileSync(optionsFile,'utf8')):undefined;
if(options&&(options.profile!==undefined&&options.profile!=='device'||options.phase!==undefined&&options.phase!=='holdout'||
  options.observe!==undefined&&options.observe!==true||options.playerDecks!==undefined&&options.playerDecks!=='arena'||
  options.opponentRevision!==undefined&&(options.opponentRevision!==1||mode!=='adventure')||
  options.playerLevel!==undefined&&!isBotDifficulty(options.playerLevel)||
  options.aiLevelOffset!==undefined&&(!Number.isInteger(options.aiLevelOffset)||Math.abs(options.aiLevelOffset)>24||
    options.profile!=='device')||options.candidateIds!==undefined&&(!Array.isArray(options.candidateIds)||options.candidateIds.some(id=>typeof id!=='string')))){
  throw new Error('Invalid research options.');
}
const {catalog,cards}=new CardStore().read();
const allTickets=dawnTrainingTickets();
const tickets=allTickets.filter(ticket=>ticket.mode===mode&&
  (options?.stage===undefined||ticket.stage===options.stage)&&
  (options?.candidateIds===undefined||options.candidateIds.includes(ticket.id)));
if(!tickets.length||options?.candidateIds?.some(id=>!tickets.some(ticket=>ticket.id===id)))throw new Error('No valid research candidates for those options.');
const engineFiles=['effects','engine','bot','playability','hero-powers'].map(name=>readFileSync(new URL(`../../packages/engine/src/${name}.ts`,import.meta.url)));
const fingerprint=createHash('sha256').update(JSON.stringify({cards,tickets,nodes,repeats,
  extras:dawnStages.flatMap(stage=>[...dawnExclusiveDefinitions(stage.id),...dawnTokenDefinitions(stage.id)])}));
for(const contents of engineFiles)fingerprint.update(contents);
if(options){
  fingerprint.update(JSON.stringify(options));
  for(const source of ['../client/src/device-budget.ts','../../packages/engine/src/bot-profile.ts','../../packages/campaign/match.ts','./ai-training-match.ts']){
    fingerprint.update(readFileSync(new URL(source,import.meta.url)));
  }
  if(options.opponentRevision)for(const source of ['intro-decks','opponent-ai','decks']){
    fingerprint.update(readFileSync(new URL(`../../packages/campaign/${source}.ts`,import.meta.url)));
  }
}
const checksum=fingerprint.digest('hex');
const styles:DeckStyle[]=['aggression','practice','control','legendary'];
const arenaPools=Map.groupBy(allTickets.filter(ticket=>ticket.mode==='arena'),ticket=>ticket.playerUnlockIndex);
function observeStrategy(){
  const stats={heroDamage:0,earlyMana:0,earlyMinions:0,enemyMinionKills:0,heroHealing:0,armor:0,largeMinions:0,exclusivePlayed:{} as Record<string,number>};
  return {stats,event(event:CombatEvent,turn:number){
    if(event.owner!==1)return;
    switch(event.kind){
      case 'play':
        if(turn<=4)stats.earlyMana+=event.paid;
        if(event.card.id.startsWith('adv_base_'))stats.exclusivePlayed[event.card.id]=(stats.exclusivePlayed[event.card.id]??0)+1;
        break;
      case 'summon':
        if(turn<=4)stats.earlyMinions++;
        if(event.card.cost>=6)stats.largeMinions++;
        break;
      case 'damage':if(event.target==='hero'&&event.side===0)stats.heroDamage+=event.amount;break;
      case 'death':if(event.side===0)stats.enemyMinionKills++;break;
      case 'heal':stats.heroHealing+=event.amount;break;
      case 'armor':stats.armor+=event.amount;break;
    }
  }};
}
const lock=file+'.lock';
const lease=openSync(lock,'wx');
let stop=false;
const requestStop=()=>{stop=true;};
process.once('SIGINT',requestStop);
process.once('SIGTERM',requestStop);
try{
  writeFileSync(lease,String(process.pid));
  const journal=file+'.games.jsonl';
  const schema=options?3:2;
  if(!existsSync(file))writeFileSync(file,JSON.stringify({schema,checksum,mode,nodes,repeats,candidates:tickets.length,...(options?{options}:{})})+'\n',{flag:'wx'});
  const meta=JSON.parse(readFileSync(file,'utf8'));
  if(meta.schema!==schema||meta.checksum!==checksum||meta.mode!==mode)throw new Error('Research checkpoint belongs to different cards, engine or options.');
  const journalText=existsSync(journal)?readFileSync(journal,'utf8'):'';
  const committedEnd=journalText.lastIndexOf('\n')+1;
  const rows:Row[]=journalText.slice(0,committedEnd).split('\n').filter(Boolean).map(line=>JSON.parse(line));
  for(const [position,row] of rows.entries()){
    if(row.id!==tickets[position%tickets.length].id||row.game!==Math.floor(position/tickets.length)||
      ![0,.5,1].includes(row.score)||typeof row.truncated!=='boolean')throw new Error('Research journal is out of order.');
  }
  if(journalText.length>committedEnd){
    // An interrupted write can leave an unfinished final record. Save the
    // exact bytes before retrying that game with the same seed.
    writeFileSync(`${journal}.${Date.now()}.partial`,journalText.slice(committedEnd),{flag:'wx',flush:true});
    truncateSync(journal,Buffer.byteLength(journalText.slice(0,committedEnd)));
  }
  const end=Math.min(tickets.length*repeats,rows.length+batch);
  for(let cursor=rows.length;cursor<end&&!stop;cursor++){
    // Interleave variants and professions before repeating any candidate.
    const ticket=tickets[cursor%tickets.length],game=Math.floor(cursor/tickets.length);
    const seed=(Math.imul(cursor+1,2654435761)^0x4417aca1^(options?.phase==='holdout'?0x9275ba01:0))>>>0;
    const opponentStyle=styles[Math.floor(game/6)%styles.length],firstPlayer=(game%2) as PlayerId;
    const eligible=new Set(dawnDeckPool(ticket.playerUnlockIndex));
    const isolated=Object.fromEntries(Object.entries(catalog).filter(([id,c])=>c.kind==='coin'||c.collectible===false||eligible.has(id)));
    const style=styles.indexOf(opponentStyle)+1;
    const arenaPool=options?.playerDecks==='arena'?arenaPools.get(ticket.playerUnlockIndex)?.filter(row=>row.deckId.includes('_a'+style+'_')):undefined;
    if(options?.playerDecks==='arena'&&!arenaPool?.length)throw new Error('No legal arena snapshot for the reference deck.');
    const reference=arenaPool?.[seed%arenaPool.length];
    const player=reference?dawnOpponentDeck(reference,catalog).deck:strategicDeck(isolated,HERO_CLASSES[(cursor+game)%9],opponentStyle,seed);
    const revision=hasDawnOpponentTuning(ticket.stage)?options?.opponentRevision:undefined;
    const setup=dawnMatchSetup(catalog,revision?{...ticket,opponentRevision:revision}:ticket,player);
    const playerLevel=options?.playerLevel??ticket.aiLevel as BotDifficulty;
    const candidateLevel=Math.min(25,Math.max(1,ticket.aiLevel+(options?.aiLevelOffset??0))) as BotDifficulty;
    const policy=(level:BotDifficulty)=>{
      const budget=options?.profile==='device'?deviceBudget(level):undefined;
      return {level,nodes:budget?.nodeLimit??nodes,responses:budget?.responseLimit??0};
    };
    const policies=options?.profile||options?.playerLevel?[policy(playerLevel),policy(candidateLevel)] as const:undefined;
    const observer=options?.observe?observeStrategy():undefined;
    const result=playConfiguredTrainingMatch(setup.catalog,[player,setup.opponent],{
      seed,classes:[player.heroClass,setup.opponent.heroClass],styles:[false,false],firstPlayer,candidateSeat:1,
      candidate:DEFAULT_BOT_WEIGHTS,opponent:DEFAULT_BOT_WEIGHTS,nodes,level:ticket.aiLevel as BotDifficulty,
    },setup.seats,policies,observer?.event,revision?rankDawnOpponentActions:undefined);
    const row={id:ticket.id,game,seed,firstPlayer,profile:candidateLevel,opponentStyle,...result,
      ...(observer?{stats:observer.stats,playerClass:player.heroClass,referenceId:reference?.id}: {})};
    rows.push(row);
    appendFileSync(journal,JSON.stringify(row)+'\n',{flush:true});
    await setImmediate();
  }
  console.log(JSON.stringify({mode,candidates:tickets.length,completedGames:rows.length,targetGames:tickets.length*repeats,truncated:rows.filter(row=>row.truncated).length,checkpoint:file}));
}finally{
  process.off('SIGINT',requestStop);
  process.off('SIGTERM',requestStop);
  closeSync(lease);
  unlinkSync(lock);
}
