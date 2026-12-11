import {applyAction,createGame,getPlayerView,rankBotActions} from '../../packages/engine/src/index.ts';
import type {Deck,GameState,PlayerId,PlayerView} from '../../packages/engine/src/index.ts';
import type {BotOptions} from '../../packages/engine/src/bot-profile.ts';
import {hasUnconditionalStartClear} from '../../packages/engine/src/bot-research-use.ts';
import {checkResearchDeck} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';

export const arms=['A','B','C','D'] as const;
export type Arm=typeof arms[number]|'P'|'W'|'Y'|'K'|'Pair'|'Reach'|'BM'|'RC'|'LR';
export const settings={nodes:36,turnCap:54,actionCap:650,profile:2,latencyMs:50} as const;
export function researchOptions(view:PlayerView,arm:Arm,original:Deck,observeDraw?:(n:number)=>void,endTurnD421=false):BotOptions {
  const deeperOpening=arm==='W'&&view.phase==='playing'&&view.turn<=14;
  const common={nodeLimit:deeperOpening?72:settings.nodes,responseLimit:0,policyVersion:settings.profile,
    ...(endTurnD421||arm==='P'||arm==='W'||arm==='K'||arm==='Pair'||arm==='Reach'||arm==='BM'||arm==='RC'||arm==='LR'?{endTurnD421:true}:{})} as const;
  if(arm==='A'||arm==='P'||arm==='W')return common;
  if(arm==='RC')return {...common,research:{openingRoundRobin:true}};
  if(arm==='LR')return {...common,research:{retryIllegalOpening:true}};
  if(arm==='BM')return view.phase==='mulligan'
    ? {...common,research:{cardUse:true,openingDeck:original.cards}}:common;
  if(arm==='K'||arm==='Pair'||arm==='Reach')return {...common,research:{visibleOpponentStartClear:true,
    ...(arm==='Pair'?{pairedClearAttacks:true}:arm==='Reach'?{confirmedFaceReach:true}:{})}};
  const remaining=view.self.deckRemaining;
  const known=remaining?.every(([id,n])=>original.cards.filter(card=>card===id).length>=n);
  return {...common,research:{cardUse:arm==='B'||arm==='D',openingDeck:original.cards,
    ...((arm==='C'||arm==='D')&&known&&remaining?{knownDrawPool:remaining.flatMap(([id,count])=>Array<string>(count).fill(id)),observeDraw}:{})}};
}
export function runResearchMatch(pool:ResearchPool, seed:number, candidate:Deck, opponent:Deck, seat:PlayerId, arm:Arm, featuredCardId?:string,endTurnD421=false,trackClearExposure=false) {
  checkResearchDeck(pool,candidate);checkResearchDeck(pool,opponent);
  const cpuStart=process.threadCpuUsage();
  const decks:[Deck,Deck]=seat===0?[candidate,opponent]:[opponent,candidate];
  let state=createGame(pool.catalog,decks,{seed,firstPlayer:0,...(featuredCardId?{
    seats:seat===0?[{}, {featuredOpeningCard:featuredCardId}]:[{featuredOpeningCard:featuredCardId},{}],
  }:{})});
  const startingHand=state.players[seat].hand.map(card=>card.cardId);
  const starts=startingHand.map(id=>pool.catalog[id]);
  const curve=candidate.cards.map(id=>pool.catalog[id]);
  const early=(card:typeof starts[number])=>card.kind==='minion'&&card.cost<=2;
  const floor=curve.filter(early).length>=6?'early-body':'first-three-turn-card';
  const lowFloor=floor==='early-body'?!starts.some(early):!starts.some(card=>card.cost<=3);
  const times:number[]=[];
  const clearTurns=new Set<number>();
  let diagnosticCpu=0,sampleCalls=0,sampleOutcomes=0,opportunities=0,actionCount=0;
  let firstDifference:{turn:number;revision:number;from:unknown;to:unknown;reason:string}|undefined;
  const observeDraw=(n:number)=>{sampleCalls++;sampleOutcomes+=n;};
  function turn(actor:PlayerId) {
    const view=getPlayerView(state,actor);
    const start=performance.now();
    const before=sampleCalls;
    const candidatePolicy=arm==='Y'?(lowFloor?'W':'P'):arm;
    const mode=actor===seat?candidatePolicy:'A',options=researchOptions(view,mode,decks[actor],observeDraw,endTurnD421);
    const decisions=rankBotActions(view,pool.catalog,actor,25,options);
    if(actor===seat){
      times.push(performance.now()-start);opportunities++;
      if(trackClearExposure&&view.phase==='playing'&&view.turn<=14&&!view.choicePending&&view.opponent.secretCount===0
          &&view.opponent.board.some(unit=>!unit.silenced&&hasUnconditionalStartClear(pool.catalog[unit.cardId])))clearTurns.add(view.turn);
      if(arm!=='A'&&!firstDifference){
        const diagnosticStart=process.threadCpuUsage();
        const base=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,arm==='Pair'||arm==='Reach'?'K':'A',decks[actor],undefined,endTurnD421))[0];
        const cost=process.threadCpuUsage(diagnosticStart);diagnosticCpu+=cost.user+cost.system;
        if(JSON.stringify(base)!==JSON.stringify(decisions[0]))firstDifference={turn:state.turn,revision:state.revision,from:base,to:decisions[0],
          reason:view.phase==='mulligan'?'opening roles':arm==='P'?'D421 end-turn':mode==='W'?'opening node budget':mode==='K'?'visible opponent start-turn clear':mode==='Pair'?'two attacks against a visible start-turn clear':mode==='Reach'?'confirmed same-turn face attacks':mode==='RC'?'opening continuation order':mode==='LR'?'rejected opening search transition':sampleCalls>before?'draw sampled; other enabled factors may contribute':'card-use adjustment'};
      }
    }
    for(const decision of decisions){
      try{return applyAction(state,actor,decision);}
      catch(error){if(!(error instanceof Error)||error.name!=='RuleError')throw error;}
    }
    return applyAction(state,actor,{type:'endTurn'});
  }
  for(const actor of [0,1] as const) state=turn(actor);
  for(;actionCount<settings.actionCap&&state.phase!=='finished'&&state.turn<=settings.turnCap;actionCount++)state=turn(state.activePlayer);
  const {user,system}=process.threadCpuUsage(cpuStart);
  return {seed,seat,arm,startingHand,floor,lowFloor,score:state.phase!=='finished'?null:state.winner===null?.5:state.winner===seat?1:0,
    end:state.phase==='finished'?state.reason:actionCount===settings.actionCap?'action cap':'turn cap',turn:state.turn,opportunities,
    sampleCalls,sampleOutcomes,firstDifference,times,...(trackClearExposure?{visibleClearTurns:clearTurns.size}:{}),cpuMicros:user+system-diagnosticCpu};
}
