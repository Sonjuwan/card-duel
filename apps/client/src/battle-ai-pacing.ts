import type {BotDecision} from '../../../packages/engine/src/index.ts';

type ThinkingSpeed='normal'|'fast'|'slow'|'instant';
type Situation={phase:string;acted:boolean;boardCount:number;danger:boolean};
export function dawnThinkingMs(s:Situation,decision:BotDecision,endsTurn:boolean,speed:ThinkingSpeed,seed:number,revision:number){
  if(speed==='instant')return 0;
  if(s.phase==='mulligan')return 250;
  const count=decision.legalActions;
  const [low,high]=s.acted?[0,0]
    :count===0||endsTurn?[500,800]:s.danger||decision.lethal?[4000,6000]
    :count>=12||s.boardCount>=8?[3000,5000]:count<=3?[1000,2000]:[2000,3000];
  const value=(Math.imul(seed^0x6eb67175,3266489917)+Math.imul(revision+1,2246822519))>>>0;
  return Math.round((low+(high-low)*(value/4294967296))*(speed==='fast'?.2:speed==='slow'?2:1));
}
