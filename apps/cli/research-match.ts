import {comboOpening,comboPressure,comboRoles,comboUse} from '../../packages/engine/src/bot-research-combo.ts';
import type {ComboPlan,ComboTuning} from '../../packages/engine/src/bot-research-combo.ts';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../../packages/engine/src/index.ts';
import type {Card,Deck,GameState,PlayerId,PlayerView} from '../../packages/engine/src/index.ts';
import type {BotOptions} from '../../packages/engine/src/bot-profile.ts';
import {checkResearchDeck} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';

export const arms=['A','B','C','D'] as const;
export type Arm=typeof arms[number]|'P';
export const settings={nodes:36,turnCap:54,actionCap:650,profile:2,latencyMs:50} as const;
function comboLowOpening(cards:readonly Card[],combo:ComboPlan){
  const {early,connected}=comboOpening(cards,combo);
  return !early&&!connected;
}
export function hasComboLowOpening(pool:ResearchPool,seed:number,candidate:Deck,opponent:Deck,combo:ComboPlan){
  return ([0,1] as const).some(seat=>{
    const state=createGame(pool.catalog,seat===0?[candidate,opponent]:[opponent,candidate],{seed,firstPlayer:0});
    const {hand}=state.players[seat];
    return comboLowOpening(hand.map(card=>pool.catalog[card.cardId]),combo);
  });
}
export function researchOptions(view:PlayerView,arm:Arm,original:Deck,observeDraw?:(n:number)=>void,endTurnD421=false,combo?:ComboPlan,tuning?:ComboTuning):BotOptions {
  const common={nodeLimit:settings.nodes,responseLimit:0,policyVersion:settings.profile,...(endTurnD421||arm==='P'?{endTurnD421:true}:{})} as const;
  if(arm==='A'||arm==='P')return common;
  const remaining=view.self.deckRemaining;
  const known=remaining?.every(([id,n])=>original.cards.filter(card=>card===id).length>=n);
  return {...common,research:{cardUse:arm==='B'||arm==='D',openingDeck:original.cards,...(arm==='B'||arm==='D'?{combo,comboTuning:tuning}:{}),
    ...((arm==='C'||arm==='D')&&known&&remaining?{knownDrawPool:remaining.flatMap(([id,count])=>Array<string>(count).fill(id)),observeDraw}:{})}};
}
export function runResearchMatch(pool:ResearchPool, seed:number, candidate:Deck, opponent:Deck, seat:PlayerId, arm:Arm, featuredCardId?:string,endTurnD421=false,combo?:ComboPlan,tuning?:ComboTuning,reference?:ComboTuning) {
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
  const floor=combo?'combo-opening':curve.filter(early).length>=6?'early-body':'first-three-turn-card';
  const lowFloor=combo?comboLowOpening(starts,combo):floor==='early-body'?!starts.some(early):!starts.some(card=>card.cost<=3);
  const times:number[]=[];
  let spentWithoutPurpose=0,answeredDanger=0,passedWithSurvival=0,dangerPassTurn=-1;
  let diagnosticCpu=0,sampleCalls=0,sampleOutcomes=0,opportunities=0,actionCount=0;
  let firstDifference:{turn:number;revision:number;from:unknown;to:unknown;fromCard?:string;toCard?:string;reason:string}|undefined;
  const observeDraw=(n:number)=>{sampleCalls++;sampleOutcomes+=n;};
  function turn(actor:PlayerId) {
    const view=getPlayerView(state,actor);
    const start=performance.now();
    const before=sampleCalls;
    const mode=actor===seat?arm:'A',options=researchOptions(view,mode,decks[actor],observeDraw,endTurnD421,actor===seat?combo:undefined,actor===seat?tuning:undefined);
    const decisions=rankBotActions(view,pool.catalog,actor,25,options);
    if(actor===seat){
      times.push(performance.now()-start);opportunities++;
      if(arm!=='A'&&!firstDifference){
        const diagnosticStart=process.threadCpuUsage();
        const base=rankBotActions(view,pool.catalog,actor,25,researchOptions(view,reference?'B':'A',decks[actor],undefined,endTurnD421,reference?combo:undefined,reference))[0];
        const cost=process.threadCpuUsage(diagnosticStart);diagnosticCpu+=cost.user+cost.system;
        const cardName=(action:typeof base)=>{
          const id=action?.type==='playCard'?action.instanceId:action?.type==='attack'?action.attackerId:undefined;
          const card=[...view.self.hand,...view.self.board].find(item=>item.instanceId===id);
          return card?pool.catalog[card.cardId]?.name:undefined;
        };
        if(JSON.stringify(base)!==JSON.stringify(decisions[0]))firstDifference={turn:state.turn,revision:state.revision,from:base,to:decisions[0],
          fromCard:cardName(base),toCard:cardName(decisions[0]),reason:view.phase==='mulligan'?'opening roles':arm==='P'?'D421 end-turn':sampleCalls>before?'draw sampled; other enabled factors may contribute':tuning?'combo-role tuning':'card-use adjustment'};
      }
    }
    for(const decision of decisions){
      try{
        const next=applyAction(state,actor,decision);
        if(combo&&actor===seat&&state.phase==='playing'){
          const observation=comboUse(state,next,actor,decision,combo);
          spentWithoutPurpose+=Number(observation.spentWithoutPurpose);
          answeredDanger+=Number(observation.answeredDanger);
          if(decision.type==='endTurn'&&comboPressure(state.players[actor],state.players[1-actor])>=0){
            const possible=decisions.some(option=>{
              if(option.type!=='playCard')return false;
              const card=state.players[actor].hand.find(item=>item.instanceId===option.instanceId);
              if(!card||!comboRoles(state.catalog[card.cardId],combo).defense)return false;
              try{return comboUse(state,applyAction(state,actor,option),actor,option,combo).answeredDanger;}
              catch(error){if(!(error instanceof Error)||error.name!=='RuleError')throw error;return false;}
            });
            if(possible){passedWithSurvival++;dangerPassTurn=state.turn;}
          }
        }
        return next;
      }
      catch(error){if(!(error instanceof Error)||error.name!=='RuleError')throw error;}
    }
    return applyAction(state,actor,{type:'endTurn'});
  }
  for(const actor of [0,1] as const) state=turn(actor);
  for(;actionCount<settings.actionCap&&state.phase!=='finished'&&state.turn<=settings.turnCap;actionCount++)state=turn(state.activePlayer);
  const {user,system}=process.threadCpuUsage(cpuStart);
  return {seed,seat,arm,startingHand,floor,lowFloor,score:state.phase!=='finished'?null:state.winner===null?.5:state.winner===seat?1:0,
    end:state.phase==='finished'?state.reason:actionCount===settings.actionCap?'action cap':'turn cap',turn:state.turn,opportunities,
    sampleCalls,sampleOutcomes,firstDifference,times,...(combo?{combo:{spentWithoutPurpose,answeredDanger,passedWithSurvival,
      diedAfterHolding:Number(state.winner===(1-seat)&&dangerPassTurn>=0&&state.turn<=dangerPassTurn+1)}}:{}),cpuMicros:user+system-diagnosticCpu};
}
