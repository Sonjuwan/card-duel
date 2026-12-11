import {applyAction,createGame,getPlayerView,rankBotActions} from '../../packages/engine/src/index.ts';
import type {Deck,GameState,PlayerId,PlayerView} from '../../packages/engine/src/index.ts';
import type {BotOptions} from '../../packages/engine/src/bot-profile.ts';
import {canMarkOwnEndRemoval,hasKnownOwnEndBoardEffect,hasUnconditionalStartClear} from '../../packages/engine/src/bot-research-use.ts';
import {checkResearchDeck} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';

export const arms=['A','B','C','D'] as const;
export type Arm=typeof arms[number]|'P'|'W'|'Y'|'K'|'EO'|'EOD'|'TD'|'TR'|'SB';
export const settings={nodes:36,turnCap:54,actionCap:650,profile:2,latencyMs:50} as const;
export function researchOptions(view:PlayerView,arm:Arm,original:Deck,observeDraw?:(n:number)=>void,endTurnD421=false):BotOptions {
  const deeperOpening=arm==='W'&&view.phase==='playing'&&view.turn<=14;
  const common={nodeLimit:deeperOpening?72:settings.nodes,responseLimit:0,policyVersion:settings.profile,
    ...(endTurnD421||arm==='P'||arm==='W'||arm==='K'||arm==='EO'||arm==='EOD'||arm==='TD'||arm==='TR'||arm==='SB'?{endTurnD421:true}:{})} as const;
  if(arm==='A'||arm==='P'||arm==='W')return common;
  if(arm==='K')return {...common,research:{visibleOpponentStartClear:true}};
  if(arm==='EO'||arm==='EOD')return {...common,research:{visibleOpponentStartClear:true,visibleOwnEndBoard:arm==='EOD'?'damage':'all'}};
  if(arm==='TD')return {...common,research:{visibleOpponentStartClear:true,visibleOwnEndBoard:'timed'}};
  if(arm==='TR')return {...common,research:{visibleOpponentStartClear:true,visibleOwnEndBoard:'return'}};
  if(arm==='SB')return {...common,research:{visibleOpponentStartClear:true,visibleOwnEndBoard:'spell-boundary',timedRemovalFallback:true}};
  const remaining=view.self.deckRemaining;
  const known=remaining?.every(([id,n])=>original.cards.filter(card=>card===id).length>=n);
  return {...common,research:{cardUse:arm==='B'||arm==='D',openingDeck:original.cards,
    ...((arm==='C'||arm==='D')&&known&&remaining?{knownDrawPool:remaining.flatMap(([id,count])=>Array<string>(count).fill(id)),observeDraw}:{})}};
}
export function runResearchMatch(pool:ResearchPool, seed:number, candidate:Deck, opponent:Deck, seat:PlayerId, arm:Arm, featuredCardId?:string,endTurnD421=false,trackClearExposure=false,opponentPolicy:'A'|'B'|'C'|'D'|'K'|'W'='A', ownFeatured?:string,trackOwnEndDamage=false,trackTimedRemoval=false,trackTemporaryReturn=false) {
  checkResearchDeck(pool,candidate);checkResearchDeck(pool,opponent);
  const cpuStart=process.threadCpuUsage();
  const decks:[Deck,Deck]=seat===0?[candidate,opponent]:[opponent,candidate];
  const mine=ownFeatured?{featuredOpeningCard:ownFeatured}:{}, theirs=featuredCardId?{featuredOpeningCard:featuredCardId}:{};
  let state=createGame(pool.catalog,decks,{seed,firstPlayer:0,...(featuredCardId||ownFeatured?{
    seats:seat===0?[mine,theirs]:[theirs,mine],
  }:{})});
  const startingHand=state.players[seat].hand.map(card=>card.cardId);
  const starts=startingHand.map(id=>pool.catalog[id]);
  const curve=candidate.cards.map(id=>pool.catalog[id]);
  const early=(card:typeof starts[number])=>card.kind==='minion'&&card.cost<=2;
  const floor=curve.filter(early).length>=6?'early-body':'first-three-turn-card';
  const lowFloor=floor==='early-body'?!starts.some(early):!starts.some(card=>card.cost<=3);
  const times:number[]=[];
  const clearTurns=new Set<number>();
  const ownEndTurns=ownFeatured||trackOwnEndDamage?new Set<number>():undefined;
  const timedRemovalTurns=trackTimedRemoval||(ownFeatured&&canMarkOwnEndRemoval(pool.catalog[ownFeatured]))?new Set<number>():undefined;
  const temporaryReturnTurns=trackTemporaryReturn?new Set<number>():undefined;
  const opponentClearTurns=opponentPolicy==='K'?new Set<number>():undefined;
  let diagnosticCpu=0,sampleCalls=0,sampleOutcomes=0,opportunities=0,actionCount=0;
  let opponentMulliganChanged=false;
  let firstDifference:{turn:number;revision:number;from:unknown;to:unknown;reason:string}|undefined;
  const observeDraw=(n:number)=>{sampleCalls++;sampleOutcomes+=n;};
  function turn(actor:PlayerId) {
    const view=getPlayerView(state,actor);
    const start=performance.now();
    const before=sampleCalls;
    const candidatePolicy=arm==='Y'?(lowFloor?'W':'P'):arm;
    const mode=actor===seat?candidatePolicy:opponentPolicy,options=researchOptions(view,mode,decks[actor],observeDraw,endTurnD421);
    const decisions=rankBotActions(view,pool.catalog,actor,25,options);
    const elapsed=performance.now()-start;
    if(actor!==seat&&view.phase==='mulligan'&&(opponentPolicy==='B'||opponentPolicy==='C'||opponentPolicy==='D')){
      const diagnosticStart=process.threadCpuUsage();
      const baseline=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,'A',decks[actor],undefined,endTurnD421))[0];
      const cost=process.threadCpuUsage(diagnosticStart);diagnosticCpu+=cost.user+cost.system;
      opponentMulliganChanged=JSON.stringify(baseline)!==JSON.stringify(decisions[0]);
    }
    if((actor===seat?trackClearExposure:opponentClearTurns)&&view.phase==='playing'&&view.turn<=14&&!view.choicePending&&view.opponent.secretCount===0
        &&view.opponent.board.some(unit=>!unit.silenced&&hasUnconditionalStartClear(pool.catalog[unit.cardId]))){
      (actor===seat?clearTurns:opponentClearTurns)?.add(view.turn);
    }
    if(actor===seat){
      times.push(elapsed);opportunities++;
      if(timedRemovalTurns&&view.phase==='playing'&&view.turn<=14
          &&view.self.board.some(unit=>unit.destroyAtEndOf?.includes(actor)))timedRemovalTurns.add(view.turn);
      if(temporaryReturnTurns&&view.phase==='playing'&&view.turn<=14
          &&view.self.board.some(unit=>unit.returnController===1-actor))temporaryReturnTurns.add(view.turn);
      if(ownEndTurns&&view.phase==='playing'&&view.turn<=14&&!view.choicePending&&view.opponent.secretCount===0
          &&view.self.board.some(unit=>!unit.silenced&&hasKnownOwnEndBoardEffect(pool.catalog[unit.cardId],trackOwnEndDamage?'damage':'all')))ownEndTurns.add(view.turn);
      if(arm!=='A'&&!firstDifference){
        const diagnosticStart=process.threadCpuUsage();
        const base=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,arm==='P'&&trackTimedRemoval&&trackTemporaryReturn?'P':ownFeatured||trackOwnEndDamage||trackTimedRemoval||trackTemporaryReturn?'K':'A',decks[actor],undefined,endTurnD421))[0];
        const cost=process.threadCpuUsage(diagnosticStart);diagnosticCpu+=cost.user+cost.system;
        if(JSON.stringify(base)!==JSON.stringify(decisions[0]))firstDifference={turn:state.turn,revision:state.revision,from:base,to:decisions[0],
          reason:view.phase==='mulligan'?'opening roles':arm==='P'?'D421 end-turn':mode==='W'?'opening node budget':mode==='K'?'visible opponent start-turn clear':mode==='EO'?'visible own end-turn effects':mode==='EOD'?'visible own end-turn damage':mode==='TD'?'visible own timed removal':mode==='TR'?'visible temporary control return':mode==='SB'?'visible spell boundary':sampleCalls>before?'draw sampled; other enabled factors may contribute':'card-use adjustment'};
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
    ...(opponentPolicy==='B'||opponentPolicy==='C'||opponentPolicy==='D'||opponentPolicy==='K'?{opponentPolicy,opponentMulliganChanged}:{}),
    ...(opponentClearTurns?{opponentClearTurns:opponentClearTurns.size}:{}),
    ...(ownEndTurns?{ownEndTurns:ownEndTurns.size}:{}),
    ...(timedRemovalTurns?{timedRemovalTurns:timedRemovalTurns.size}:{}),
    ...(temporaryReturnTurns?{temporaryReturnTurns:temporaryReturnTurns.size}:{}),
    sampleCalls,sampleOutcomes,firstDifference,times,...(trackClearExposure?{visibleClearTurns:clearTurns.size}:{}),cpuMicros:user+system-diagnosticCpu};
}
