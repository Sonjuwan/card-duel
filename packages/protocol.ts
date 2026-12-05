import type { Deck, HeroClass, PlayerId, PlayerView, Action, BotDifficulty, Target, BattleVisualEvent, BotWeights, DeckStyle } from './engine/src/index.ts';
import type {BattlePresentation} from './battle-presentation.ts';
import type {RankedRewardSummary} from './account-protocol.ts';
/** Only accepted, public actions are shared. Secret identities, hand instance IDs and deck choices never appear here. */
export type BattleAnimationKind='summon'|'spell'|'weapon'|'secret'|'coin'|'attack'|'heroAttack'|'power'|'turn'|'choice';
export interface BattleAnimation {
  revision:number; actor:PlayerId; kind:BattleAnimationKind;
  cardId?:string; attackerId?:string; target?:Target; heavy?:boolean; choice?:number;
  blocked?:boolean; ranged?:boolean; area?:boolean; events?:BattleVisualEvent[];
  originalTarget?:Target; spellMotion?:string; presentation?:BattlePresentation;
}
export const REVEAL_EDGE_MS=200,REVEAL_HOLD_MS=1600, SECRET_REVEAL_HOLD_MS=3800;
export const MISSILE_TIMING={prepare:800,flight:500,read:450,finish:350} as const;
export const MELEE_TIMING={minionPrepare:650,weaponPrepare:850,travel:160,contact:30,return:150} as const;
export const AIM_TIMING={draw:180,hold:1200,fade:140} as const;
export const CAST_TIMING={summon:1300,charge:800,flight:480} as const;
export const OPPONENT_CARD_TIMING={interval:2600,effectPause:400} as const;
export const DRAW_TIMING={readable:540,accelerated:280} as const;
export function hasPublicFace(animation:BattleAnimation){
  return !!animation.cardId&&['summon','spell','weapon','coin'].includes(animation.kind);
}
export function presentationWithReveal(animation:BattleAnimation,main:number,scale=1){
  return hasPublicFace(animation)?Math.max(main,Math.round((2*REVEAL_EDGE_MS+REVEAL_HOLD_MS)*scale)):main;
}
/** Read time belongs to presentation only; game turns and RNG are unchanged. */
export function battleAnimationTiming(animation:BattleAnimation):{duration:number;impact:number}{
  const events=animation.events??[];
  const secrets=events.filter(event=>event.kind==='secretTriggered').length;
  const discards=events.filter(event=>event.kind==='discard').length;
  let impact:number,main:number;
  switch(animation.kind){
    case 'attack':case 'heroAttack':
      impact=animation.ranged?1150+600:(animation.kind==='heroAttack'?MELEE_TIMING.weaponPrepare:MELEE_TIMING.minionPrepare)+MELEE_TIMING.travel;
      main=impact+(animation.ranged?1100:MELEE_TIMING.contact+MELEE_TIMING.return);break;
    case 'spell':{
      const {prepare,flight,read,finish}=MISSILE_TIMING;
      const projectiles=events.filter(event=>['damage','shield','prevented'].includes(event.kind)).length;
      impact=animation.cardId==='starlight_barrage'?prepare+flight:animation.area?1700:(animation.heavy?1150:900)+600;
      main=animation.cardId==='starlight_barrage'?prepare+projectiles*(flight+read)+finish:impact+(animation.area?1200:240);
      break;
    }
    case 'summon':impact=CAST_TIMING.summon;main=impact;break;
    case 'weapon':case 'power':impact=900;main=1900;break;
    case 'secret':case 'coin':impact=400;main=1000;break;
    case 'turn':impact=180;main=1000;break;
    case 'choice':impact=240;main=1000;break;
  }
  const recovery=secrets*(350+SECRET_REVEAL_HOLD_MS+2*REVEAL_EDGE_MS)+discards*1350;
  const draws=events.filter(event=>event.kind==='draw').length;
  return {duration:presentationWithReveal(animation,Math.max(main,impact+draws*DRAW_TIMING.readable))+recovery,impact};
}
export const ANIMATION_SPEEDS=['normal','fast','instant'] as const;
export type AnimationSpeed=typeof ANIMATION_SPEEDS[number];
export function scaledBattleTiming(animation:BattleAnimation,speed:AnimationSpeed='normal'){
  const timing=battleAnimationTiming(animation),scale=speed==='instant'?0:speed==='fast'?.55:1;
  return {duration:Math.round(timing.duration*scale),impact:Math.round(timing.impact*scale)};
}
export interface RoomView { code:string; restored?:boolean; seat:PlayerId; mode:'human'|'bot'; botDifficulty?:BotDifficulty; botTrainingGeneration?:number; botEngine?:'server'|'device'; botDeckStyle?:DeckStyle; animationSpeed?:AnimationSpeed; status:'waiting'|'playing'|'finished'; opponentConnected:boolean; state:PlayerView|null; animation?:BattleAnimation; turnDeadlineMs?:number; opponentReconnectDeadlineMs?:number; ranked?:{rank:number;deckPower:number;intelligence:number;reward:'pending'|'saved'|'notEligible';rewardDetails?:RankedRewardSummary}; developerFree?:true; developerTest?:{rank:number;deckPower:number;intelligence:number;experiment?:'mixture-v1'};ownedPvp?:boolean;pvpReward?:'pending'|'saved' }
export interface PublicAiProfile{catalogHash:string;weights:BotWeights;generation:number;}
export type FailureCode='sessionInvalid'|'roomExpired'|'staleRevision'|'rateLimit'|'opponentDisconnected'|'serverError'|'ticketExpired'|'accountChanged';
export type Result<T>={ok:true;data:T}|{ok:false;error:string;code?:FailureCode};
export interface Session {code:string;token:string;seat:PlayerId}
export interface JoinTicket {ticket:string}
export interface ClientEvents {
  'account:watch':(reply:(result:Result<null>)=>void)=>void;
  'room:create':(deck:Deck|({deck:Deck}&JoinTicket),reply:(result:Result<Session>)=>void)=>void;
  'room:bot':(input:{deck:Deck;heroClass:HeroClass;difficulty?:BotDifficulty;style?:DeckStyle;firstPlayer?:PlayerId;deckSeed?:number;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:ranked':(input:{deck:Deck;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:developer-test':(input:{deck:Deck;rank:number;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:owned-create':(input:{deck:Deck;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:owned-join':(input:{code:string;deck:Deck;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:owned-match':(input:{deck:Deck;ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:account-resume':(input:{ticket?:string;expectedAccountId?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:account-pause':(reply:(result:Result<null>)=>void)=>void;
  'room:join':(input:{code:string;deck:Deck;ticket?:string},reply:(result:Result<Session>)=>void)=>void;
  'room:recover':(input:JoinTicket,reply:(result:Result<Session>)=>void)=>void;
  'room:resume':(input:{code:string;token:string},reply:(result:Result<Session>)=>void)=>void;
  'room:action':(input:{revision:number;action:Action},reply:(result:Result<RoomView>)=>void)=>void;
  'room:sync':(reply:(result:Result<RoomView>)=>void)=>void;
  'room:leave':(reply:(result:Result<null>)=>void)=>void;
}
export interface ServerEvents { 'server:catalog':(hash:string)=>void; 'server:version':(version:string)=>void; 'server:maintenance':(enabled:boolean)=>void; 'account:changed':()=>void; 'account:room-changed':()=>void; 'room:view':(view:RoomView)=>void; 'room:error':(message:string)=>void; 'room:expired':(event:{code:string;reason:string})=>void }
