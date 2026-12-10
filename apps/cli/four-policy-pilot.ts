import {createHash} from 'node:crypto';
import {CardStore} from '../server/card-store.ts';
import {basicDeck} from '../../packages/basic-decks.ts';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../../packages/engine/src/index.ts';
import type {Deck,GameState,PlayerId,PlayerView} from '../../packages/engine/src/index.ts';
import type {BotOptions} from '../../packages/engine/src/bot-profile.ts';

const {catalog,cards,version}=new CardStore().read('v0.35.0.json');
const arms=['A','B','C','D'] as const;
type Arm=typeof arms[number];
const budget=36;
const policyVersion=2;
const limit=36;
const scenario=[
  {id:'early-pressure',candidate:'hunter',opponent:'warrior',seed:39923},
  {id:'slow-control',candidate:'mage',opponent:'priest',seed:7811},
  {id:'board-to-damage',candidate:'rogue',opponent:'paladin',seed:5483},
] as const;
function research(view:PlayerView,arm:Arm,original:Deck):BotOptions['research']{
  const remaining=view.self.deckRemaining??[];
  // Use only the player's own unordered, UI-visible counts in these fixtures.
  // Cards that cannot be attributed to the starting deck disable sampling.
  const known=remaining.every(([id,n])=>original.cards.filter(card=>card===id).length>=n);
  return {cardUse:arm==='B'||arm==='D',
    ...((arm==='C'||arm==='D')&&known?{knownDrawPool:remaining.flatMap(([id,count])=>Array<string>(count).fill(id))}:{})};
}
function pick(state:GameState,actor:PlayerId,arm:Arm,deck:Deck){
  const view=getPlayerView(state,actor),tuning={nodeLimit:budget,responseLimit:0,policyVersion} as const;
  return rankBotActions(view,catalog,actor,25,{...tuning,...(arm!=='A'?{research:research(view,arm,deck)}:{})});
}
function match(seed:number,candidate:Deck,opponent:Deck,seat:PlayerId,arm:Arm){
  const decks:[Deck,Deck]=seat===0?[candidate,opponent]:[opponent,candidate];
  let state=createGame(catalog,decks,{seed,firstPlayer:0});
  const samples:number[]=[];
  for(const actor of [0,1] as const)state=applyAction(state,actor,pick(state,actor,actor===seat?arm:'A',decks[actor])[0]);
  for(let action=0;action<500&&state.phase!=='finished'&&state.turn<=limit;action++){
    const actor=state.activePlayer,start=performance.now();
    const next=pick(state,actor,actor===seat?arm:'A',decks[actor])[0];
    if(actor===seat)samples.push(performance.now()-start);
    state=applyAction(state,actor,next);
  }
  return {score:state.phase!=='finished'?null:state.winner===null?.5:state.winner===seat?1:0,turn:state.turn,samples};
}
const rows:(ReturnType<typeof match>&{scenario:string;seed:number;seat:PlayerId;arm:Arm})[]=[];
for(const [index,scene] of scenario.entries())for(const seat of [0,1] as const){
  const candidate=basicDeck(catalog,scene.candidate),opponent=basicDeck(catalog,scene.opponent);
  for(let i=0;i<arms.length;i++){
    const arm=arms[(i+index+seat)%arms.length];
    rows.push({scenario:scene.id,seed:scene.seed,seat,arm,...match(scene.seed,candidate,opponent,seat,arm)});
  }
}
const percentile=(values:number[],fraction:number)=>values.toSorted((a,b)=>a-b)[Math.ceil(values.length*fraction)-1];
console.log(JSON.stringify({kind:'development smoke, not independent review',catalog:version,
  catalogHash:createHash('sha256').update(JSON.stringify(cards)).digest('hex'),nodeLimit:budget,policyVersion,turnCap:limit,
  arms:arms.map(arm=>{
    const cases=rows.filter(row=>row.arm===arm),times=cases.flatMap(c=>c.samples);
    const completed=cases.filter(c=>c.score!==null);
    return {arm,completed:completed.length,capped:cases.length-completed.length,score:completed.reduce((total,r)=>total+r.score!,0),
      medianMs:percentile(times,.5),p95Ms:percentile(times,.95)};
  }),matches:rows.map(({samples,...row})=>({...row,decisions:samples.length}))},null,2));
