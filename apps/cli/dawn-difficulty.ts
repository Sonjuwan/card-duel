import {createHash} from 'node:crypto';
import {CardStore} from '../server/card-store.ts';
import {deviceBudget} from '../client/src/device-budget.ts';
import {dawnOpponentDeck,dawnTrainingTickets} from '../../packages/campaign/decks.ts';
import {dawnMatchSetup} from '../../packages/campaign/match.ts';
import {hasDawnOpponentTuning,rankDawnAdaptiveActions,rankDawnOpponentActions} from '../../packages/campaign/opponent-ai.ts';
import {DEFAULT_BOT_WEIGHTS} from '../../packages/engine/src/index.ts';
import type {BotDifficulty} from '../../packages/engine/src/index.ts';
import {playConfiguredTrainingMatch} from './ai-training-match.ts';

const [variant='combined',first='1',last='13',pairCount='12',seedOffset='0',collection='starter',mode='adventure']=process.argv.slice(2);
const [start,end,pairs,offset]=[first,last,pairCount,seedOffset].map(Number);
if(!['baseline','deck','ai','combined','adaptive'].includes(variant)||!['starter','owned'].includes(collection)||!['adventure','boss'].includes(mode)||
  ![start,end,pairs,offset].every(Number.isSafeInteger)||start<1||end>13||start>end||pairs<1||offset<0||offset>0xffffffff-pairs){
  throw new Error('Usage: dawn-difficulty.ts baseline|deck|ai|combined|adaptive FIRST_STAGE LAST_STAGE [PAIRS] [SEED_OFFSET] [starter|owned] [adventure|boss]');
}
const {catalog,cards}=new CardStore().read();
const tickets=dawnTrainingTickets(),byId=new Map(tickets.map(ticket=>[ticket.id,ticket]));
const arenaDecks=Map.groupBy(tickets.filter(ticket=>ticket.mode==='arena'),ticket=>ticket.playerUnlockIndex);
const playerLevel=5;
const policy=(level:BotDifficulty)=>{
  const budget=deviceBudget(level);
  return {level,nodes:budget.nodeLimit,responses:budget.responseLimit};
};
const playerPolicy=policy(playerLevel);
console.log(JSON.stringify({variant,collection,mode,playerLevel,start,end,pairs,offset,cardHash:createHash('sha256').update(JSON.stringify(cards)).digest('hex')}));
for(let stage=start;stage<=end;stage++){
  const tunedRegion=mode==='adventure'&&hasDawnOpponentTuning(stage);
  const prefix=`adv_s${String(stage).padStart(2,'0')}`;
  let wins=0,losses=0,draws=0,truncated=0,turns=0;
  const referenceIds=new Set<string>();
  for(let pair=0;pair<pairs;pair++){
    const fixture=pair+offset;
    const hero=fixture%9+1,style=(hero-1+Math.floor(fixture/9))%4+1,version=(fixture*7+1)%5+1;
    const ticket=byId.get(mode==='boss'?prefix+'_boss':`${prefix}_c${hero}_a${style}_v${version}`);
    if(!ticket)throw Error('Missing campaign fixture');
    const referenceUnlock=collection==='starter'?0:ticket.playerUnlockIndex;
    const referenceSlot=`c${(fixture+4)%9+1}_a${(style+1)%4+1}_v${version}`;
    const reference=arenaDecks.get(referenceUnlock)?.find(row=>row.deckId===referenceSlot);
    if(!reference)throw Error('Missing legal reference deck');
    const player=dawnOpponentDeck(reference,catalog).deck;
    const deckRevision=tunedRegion&&['deck','combined'].includes(variant)?1 as const:undefined;
    const setup=dawnMatchSetup(catalog,{...ticket,opponentRevision:deckRevision},player);
    const rank=variant==='adaptive'?rankDawnAdaptiveActions:tunedRegion&&['ai','combined'].includes(variant)?rankDawnOpponentActions:undefined;
    const opponentPolicy=policy(ticket.aiLevel as BotDifficulty);
    const seed=(Math.imul(fixture+1,2654435761)^0xc0eb567a)>>>0;
    referenceIds.add(reference.id);
    for(const firstPlayer of [0,1] as const){
      const result=playConfiguredTrainingMatch(setup.catalog,[player,setup.opponent],{
        seed,classes:[player.heroClass,setup.opponent.heroClass],styles:[false,false],firstPlayer,candidateSeat:1,
        candidate:DEFAULT_BOT_WEIGHTS,opponent:DEFAULT_BOT_WEIGHTS,nodes:opponentPolicy.nodes,level:opponentPolicy.level,
      },setup.seats,[playerPolicy,opponentPolicy],undefined,rank);
      if(result.truncated)truncated++;
      else if(result.score===0)wins++;
      else if(result.score===1)losses++;
      else draws++;
      turns+=result.turns;
      console.log(JSON.stringify({stage,pair,seed,firstPlayer,opponent:ticket.id,reference:reference.id,...result}));
    }
  }
  console.log(JSON.stringify({stage,wins,losses,draws,truncated,turns,referenceDecks:referenceIds.size}));
}
