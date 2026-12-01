import type {PresentationStep} from '../../../packages/battle-presentation.ts';
import type {BattleVisualEvent, PlayerId, Target} from '../../../packages/engine/src/index.ts';
import type {BattleAnimation, RoomView} from '../../../packages/protocol.ts';
import {scaledBattleTiming} from '../../../packages/protocol.ts';
import type {PlaybackCue} from './battle-playback.ts';

type Motion = {kind:'prepare'|'lunge'|'projectile'|'contact'|'return'|'cancel';target?:Target;duration:number};
type Secret = {kind:'icon'|'card'|'effect';side:PlayerId;cardId:string};
export interface PresentationFrame{
  at:number;
  room?:RoomView;
  motion?:Motion;
  secret?:Secret|null;
  fx?:PlaybackCue;
}
export type PresentationPlan={frames:PresentationFrame[];duration:number};

export function makePresentationPlan(before:RoomView,after:RoomView,animation:BattleAnimation,credit:number):PresentationPlan|null{
  const record=animation.presentation;
  if(!record?.complete||record.match!==before.code||record.actionId!==before.code+':'+after.state?.revision||
    record.beforeRevision!==before.state?.revision||record.afterRevision!==after.state?.revision||
    record.steps.length>192||!record.steps.every((step,i)=>step.id===i&&(!step.change||step.change.length===2)&&
      (step.cause===undefined||step.cause<i&&record.steps[step.cause]?.event.kind==='causeOpened')&&
      (step.simultaneous===undefined||step.simultaneous<i&&record.steps[step.simultaneous]?.event.kind==='combat')))return null;
  if(record.steps.some(step=>!['effectSettled','combatResolved','attackCanceled','causeOpened','causeClosed','summoned','prevented',
    'damage','heal','shield','death','deathrattle','draw','fatigue','combat','secretTriggered','discard'].includes(step.event.kind)))return null;
  const attack=animation.kind==='attack'||animation.kind==='heroAttack';
  const combat=record.steps.find(step=>step.event.kind==='combat');
  const canceled=record.steps.some(step=>step.event.kind==='attackCanceled');
  if(attack&&(!!combat===canceled||!!combat!==record.steps.some(step=>step.event.kind==='combatResolved')))return null;
  const speed=after.animationSpeed==='fast'?.55:1;
  const ms=(normal:number)=>Math.round(normal*speed);
  const intended=animation.originalTarget??animation.target;
  let at=0,returnDeadline=0,room=before,visibleSecret:Secret|null=null;
  const frames:PresentationFrame[]=[];
  const frame=(partial:Omit<PresentationFrame,'at'>)=>frames.push({at,...partial});
  const stateRoom=(step:PresentationStep)=>{
    if(!step.change||!room.state)return room;
    const st=room.state,enemy=before.seat===0?1:0;
    const own=step.change[before.seat],opp=step.change[enemy];
    const {board,hero,secretCount,boardReservations}=own;
    return {...room,state:{...st,self:{...st.self,...hero,board:board??st.self.board,
      secretCount:secretCount??st.self.secretCount,boardReservations:boardReservations??st.self.boardReservations,
      secrets:visibleSecret?.side===before.seat&&visibleSecret.kind==='effect'
        ?st.self.secrets.filter(card=>card.cardId!==visibleSecret?.cardId):st.self.secrets},
      opponent:{...st.opponent,...opp.hero,board:opp.board??st.opponent.board,boardReservations:opp.boardReservations??st.opponent.boardReservations,secretCount:opp.secretCount??st.opponent.secretCount}}};
  };
  const actor=animation.actor===before.seat?before.state?.self:before.state?.opponent;
  const power=animation.attackerId?actor?.board.find(card=>card.instanceId===animation.attackerId)?.attack:
    (actor?.heroAttack??0)+(actor?.weapon?.attack??0);
  const strengthFx=(power??0)>=10?1200:(power??0)>=6?900:(power??0)>=3?600:400;
  const visual=(steps:PresentationStep[],strike:boolean,target?:Target)=>{
    const prior=room;
    const events:BattleVisualEvent[]=[];
    const prevention:string[]=[];
    const sourceId=steps[0]?.cause;
    const sourceEvent=sourceId===undefined?undefined:record.steps[sourceId].event;
    const source=sourceEvent?.kind==='causeOpened'?sourceEvent.source:undefined;
    for(const step of steps){
      room=stateRoom(step);
      switch(step.event.kind){
        case 'damage':case 'heal':case 'shield':case 'death':case 'deathrattle':case 'draw':case 'fatigue':case 'discard':
          events.push(step.event);break;
        case 'prevented':
          if(animation.ranged&&step.event.reason==='immune'&&step.event.target.kind==='hero'&&step.event.target.player===animation.actor)break;
          prevention.push(step.event.reason==='immune'?'면역':step.event.reason==='protected'?'생명력 보호':'피해 방지');break;
      }
    }
    const fx=strike||events.length||room!==prior||prevention.length
      ?{animation:{...animation,kind:strike?animation.kind:'choice' as const,cardId:undefined,blocked:false,
        target:target??(events[0]&&'target' in events[0]?events[0].target:undefined),
        events,presentation:undefined},before:prior,after:room,duration:events.some(event=>event.kind==='discard')?(after.animationSpeed==='fast'?1375:2500):ms(strike?strengthFx:450),impact:0,
        residual:true,prevention:prevention.join(' · '),source}:undefined;
    frame({...(room!==prior?{room}:{}),...(fx?{fx}:{})});
    return fx;
  };
  if(attack){
    if(!animation.ranged){
    const duration=Math.max(0,ms(400)-Math.max(0,Math.min(ms(400),credit)));
    frame({motion:{kind:'prepare',target:intended,duration}});
    at+=duration;
    }
  }else{
    const timing=scaledBattleTiming({...animation,events:[]},after.animationSpeed);
    const lead=animation.kind==='summon'?Math.min(ms(2000),timing.impact):timing.impact;
    const landing=animation.kind==='summon'?record.steps.find(step=>step.event.kind==='summoned'):undefined;
    const opening={animation:{...animation,events:[],presentation:undefined},before,after:landing?stateRoom(landing):before,opening:true,duration:Math.max(lead+ms(120),timing.duration),impact:lead,residual:false};
    frame({fx:opening});
    at+=lead;
  }
  const activeSecrets:Secret[]=[];
  const steps=record.steps;
  for(let i=0;i<steps.length;i++){
    const step=steps[i],e=step.event;
    if(e.kind==='secretTriggered'){
      visibleSecret={kind:'icon',side:e.side,cardId:e.cardId};
      frame({secret:visibleSecret});at+=ms(220);
      visibleSecret={...visibleSecret,kind:'card'};
      frame({secret:visibleSecret});at+=ms(720);
      visibleSecret={...visibleSecret,kind:'effect'};
      frame({secret:visibleSecret});
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
      continue;
    }
    if(e.kind==='causeOpened'){
      if(e.source.kind==='secret'&&visibleSecret?.kind==='effect')activeSecrets.push(visibleSecret);
      continue;
    }
    if(e.kind==='causeClosed'){
      const source=step.cause===undefined?undefined:steps[step.cause]?.event;
      if(source?.kind==='causeOpened'&&source.source.kind==='secret'){
        activeSecrets.pop();
        at+=ms(120);
        visibleSecret=activeSecrets.at(-1)??null;
        frame({secret:visibleSecret});
      }
      continue;
    }
    if(e.kind==='combat'){
      const travel=ms(animation.ranged?230:100);
      frame({motion:{kind:animation.ranged?'projectile':'lunge',target:e.target,duration:travel}});at+=travel;
      frame({motion:{kind:'contact',target:e.target,duration:ms(30)}});
      const group=[step];
      while(steps[i+1]?.simultaneous===step.id)group.push(steps[++i]);
      visual(group,true,e.target);
      at+=ms(30);
      continue;
    }
    if(e.kind==='combatResolved'||e.kind==='attackCanceled'){
      const duration=ms(150);
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
      frame(animation.ranged?{motion:undefined}:{motion:{kind:e.kind==='attackCanceled'?'cancel':'return',duration}});
      // Keep the remaining effects in engine order while the ghost hands
      // ownership back. They need not wait for the return animation.
      returnDeadline=at+duration;
      if(e.kind==='attackCanceled')at=returnDeadline;
      continue;
    }
    if(e.kind==='death'){
      const group=[step];
      // The engine removes consecutive deaths in the same wave before deathrattles.
      while(steps[i+1]?.event.kind==='death')group.push(steps[++i]);
      if(visual(group,false))at+=ms(65);
      continue;
    }
    if(e.kind==='discard'){
      if(visual([step],false))at+=after.animationSpeed==='fast'?1375:2500;
      continue;
    }
    if(visual([step],false)&&e.kind!=='summoned')at+=ms(e.kind==='effectSettled'?100:145);
  }
  return {frames:frames.sort((a,b)=>a.at-b.at),duration:Math.max(at,returnDeadline,attack?0:ms(200))};
}
