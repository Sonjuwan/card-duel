import type {PresentationStep} from '../../../packages/battle-presentation.ts';
import type {BattleVisualEvent, PlayerId, Target} from '../../../packages/engine/src/index.ts';
import type {BattleAnimation, RoomView} from '../../../packages/protocol.ts';
import {AIM_TIMING,CAST_TIMING,DRAW_TIMING,MELEE_TIMING,MISSILE_TIMING,presentationWithReveal,REVEAL_EDGE_MS,SECRET_REVEAL_HOLD_MS,scaledBattleTiming} from '../../../packages/protocol.ts';
import type {DialogueLine} from './battle-dialogue.ts';
import type {KeywordGain,PlaybackCue} from './battle-playback.ts';

type Motion = {kind:'prepare'|'lunge'|'projectile'|'contact'|'return'|'cancel';target?:Target;duration:number};
type Aim = {phase:'draw'|'hold'|'fade';target:Target;duration:number};
type Secret = {kind:'icon'|'card'|'effect';side:PlayerId;cardId:string;revealMs?:number;edgeMs?:number};
export interface PresentationFrame{
  at:number;
  room?:RoomView;
  dialogue?:DialogueLine|null;
  dialoguePending?:true;
  cardPlayed?:true;
  aim?:Aim|null;
  motion?:Motion;
  secret?:Secret|null;
  fx?:PlaybackCue;
  turnEnded?:true;
  turn?:{side:PlayerId;duration:number}|null;
}
export type PresentationPlan={frames:PresentationFrame[];duration:number;effectsEnd:number};

export function makePresentationPlan(before:RoomView,after:RoomView,animation:BattleAnimation):PresentationPlan|null{
  const record=animation.presentation;
  if(!record?.complete||record.match!==before.code||record.actionId!==before.code+':'+after.state?.revision||
    record.beforeRevision!==before.state?.revision||record.afterRevision!==after.state?.revision||
    record.steps.length>192||!record.steps.every((step,i)=>step.id===i&&(!step.change||step.change.length===2)&&
      (step.cause===undefined||step.cause<i&&record.steps[step.cause]?.event.kind==='causeOpened')&&
      (step.simultaneous===undefined||step.simultaneous<i&&record.steps[step.simultaneous]?.event.kind==='combat')))return null;
  if(record.steps.some(step=>!['effectSettled','combatResolved','attackCanceled','causeOpened','causeClosed','summoned','prevented',
    'turnOpened','powerUsed','damage','heal','shield','death','deathrattle','draw','fatigue','combat','secretTriggered','discard'].includes(step.event.kind)))return null;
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
    const deckRemaining=record.ownDeckRemaining?.[step.id];
    if(!room.state||!step.change&&!deckRemaining)return room;
    const st=room.state,enemy=before.seat===0?1:0;
    const own=step.change?.[before.seat]??{},opp=step.change?.[enemy]??{};
    const {board,hero,secretCount,boardReservations}=own;
    return {...room,state:{...st,self:{...st.self,...hero,board:board??st.self.board,
      ...(deckRemaining?{deckRemaining,deckCount:deckRemaining.reduce((sum,[,n])=>sum+n,0)}:{}),
      secretCount:secretCount??st.self.secretCount,boardReservations:boardReservations??st.self.boardReservations,
      secrets:visibleSecret?.side===before.seat&&visibleSecret.kind==='effect'
        ?st.self.secrets.filter(card=>card.cardId!==visibleSecret?.cardId):st.self.secrets},
      opponent:{...st.opponent,...opp.hero,board:opp.board??st.opponent.board,boardReservations:opp.boardReservations??st.opponent.boardReservations,secretCount:opp.secretCount??st.opponent.secretCount}}};
  };
  const visual=(steps:PresentationStep[],strike:boolean,target?:Target,labelOffset=0)=>{
    const prior=room;
    const events:BattleVisualEvent[]=[];
    const prevention:string[]=[];
    const sourceId=steps[0]?.cause;
    const sourceEvent=sourceId===undefined?undefined:record.steps[sourceId].event;
    const source=sourceEvent?.kind==='causeOpened'?sourceEvent.source:undefined;
    for(const step of steps){
      room=stateRoom(step);
      const event=step.event;
      if(event.kind==='damage'&&event.target.kind==='hero'&&event.lethalHealth!==undefined&&room.state){
        const hero=event.side===before.seat?'self':'opponent';
        room={...room,state:{...room.state,[hero]:{...room.state[hero],health:event.lethalHealth}}};
      }
      switch(step.event.kind){
        case 'damage':case 'heal':case 'shield':case 'death':case 'deathrattle':case 'draw':case 'fatigue':case 'discard':
          events.push(step.event);break;
        case 'prevented':
          if(animation.ranged&&step.event.reason==='immune'&&step.event.target.kind==='hero'&&step.event.target.player===animation.actor)break;
          prevention.push(step.event.reason==='immune'?'면역':step.event.reason==='protected'?'생명력 보호':'피해 방지');break;
      }
    }
    const keywords:KeywordGain[]=[];
    if(room!==prior&&room.state&&prior.state){
      const beforeBoard=new Map([...prior.state.self.board,...prior.state.opponent.board].map(unit=>[unit.instanceId,unit]));
      for(const unit of [...room.state.self.board,...room.state.opponent.board]){
        for(const keyword of ['taunt','charge'] as const){
          if(unit.keywords?.includes(keyword)&&!beforeBoard.get(unit.instanceId)?.keywords?.includes(keyword))
            keywords.push({instanceId:unit.instanceId,keyword});
        }
      }
    }
    const fx=strike||events.length||room!==prior||prevention.length
      ?{animation:{...animation,kind:strike?animation.kind:'choice' as const,cardId:undefined,blocked:false,
        target:target??(events[0]&&'target' in events[0]?events[0].target:undefined),
        events,presentation:undefined},before:prior,after:room,duration:events.some(event=>event.kind==='discard')?(ms(1350)):ms(strike?1100:keywords.length?900:450),impact:0,
        residual:true,effectCardId:animation.kind==='spell'&&sourceId===undefined?animation.cardId:undefined,labelOffset,keywords,prevention:prevention.join(' · '),source}:undefined;
    frame({...(room!==prior?{room}:{}),...(fx?{fx}:{})});
    return fx;
  };
  const attackerDies=record.steps.some(({event})=>event.kind==='death'&&event.target.kind==='minion'&&event.target.instanceId===animation.attackerId);
  const shotCounts=new Map<string,number>();
  const missiles=animation.cardId==='starlight_barrage'&&animation.kind==='spell';
  const spellProjectile=animation.kind==='spell'&&animation.spellMotion==='projectile';
  const frostbolt=animation.cardId==='ice_shard'&&spellProjectile;
  const actor=animation.actor===before.seat?before.state?.self:before.state?.opponent;
  const powerProjectile=animation.kind==='power'&&actor?.heroForm!=='jaraxxus'&&
    (actor?.heroClass==='mage'||actor?.heroClass==='hunter'||actor?.heroClass==='pirate'||!!actor?.shadowformLevel);
  const aimTarget=before.mode==='bot'&&animation.actor!==before.seat&&
    (attack||animation.kind==='spell'||animation.kind==='power')?intended:undefined;
  if(aimTarget){
    if(animation.kind==='spell')at+=ms(REVEAL_EDGE_MS);
    for(const phase of ['draw','hold','fade'] as const){
      const duration=ms(AIM_TIMING[phase]);
      frame({aim:{phase,target:aimTarget,duration}});
      at+=duration;
    }
    frame({aim:null});
    // Commit an arrow-free frame before an actor or charge is mounted.
    at+=ms(32);
  }
  if(attack){
    const duration=ms(animation.ranged?1150:animation.kind==='heroAttack'?MELEE_TIMING.weaponPrepare:MELEE_TIMING.minionPrepare);
    frame({motion:{kind:'prepare',target:intended,duration}});
    at+=duration;
  }else if(missiles||spellProjectile||powerProjectile){
    const prepare=ms(missiles?MISSILE_TIMING.prepare:CAST_TIMING.charge);
    const launch=animation.kind==='power'?record.steps.find(step=>step.event.kind==='powerUsed'):undefined;
    if(launch){room=stateRoom(launch);frame({room});}
    frame({fx:{animation:{...animation,events:[],presentation:undefined},before,after:before,
      projectileCharge:true,residual:true,duration:prepare,impact:prepare}});
    at+=prepare;
  }else if(animation.kind!=='turn'){
    const timing=scaledBattleTiming({...animation,events:[]},after.animationSpeed);
    const lead=timing.impact;
    const landing=animation.kind==='summon'?record.steps.find(step=>step.event.kind==='summoned')
      :animation.kind==='power'&&!powerProjectile?record.steps.find(step=>step.event.kind==='summoned'||step.event.kind==='heal'||step.event.kind==='effectSettled'&&step.change):undefined;
    const launch=animation.kind==='power'?record.steps.find(step=>step.event.kind==='powerUsed'):undefined;
    if(launch){room=stateRoom(launch);frame({room});}
    const opening={animation:{...animation,events:[],presentation:undefined},before,after:landing?stateRoom(landing):before,opening:true,duration:lead,impact:lead,residual:false};
    frame({fx:opening});
    at+=lead;
  }
  const activeSecrets:Secret[]=[];
  const steps=record.steps;
  let drawBatch=-1,drawIndex=0;
  for(let i=0;i<steps.length;i++){
    const step=steps[i],e=step.event;
    if(e.kind==='turnOpened'){
      room=stateRoom(step);
      if(animation.kind!=='turn')continue;
      const duration=ms(1000);
      frame({room,turnEnded:true});
      at+=ms(80);
      frame({turn:{side:e.side,duration}});
      at+=duration;
      frame({turn:null});
      continue;
    }
    if(e.kind==='powerUsed')continue;
    if(e.kind==='draw'){
      const beforeDraw=room;
      const own=e.side===before.seat;
      const hand=own?record.ownDrawHands?.[step.id]:undefined;
      const arriving=hand&&!e.burned?hand.at(-1):undefined;
      const counts=step.draw;
      if(!counts||counts.batch!==drawBatch){drawBatch=counts?.batch??-1;drawIndex=0;}
      const firstThree=++drawIndex<=3;
      const duration=ms(e.burnedCardId?(firstThree?1260:980):firstThree?DRAW_TIMING.readable:DRAW_TIMING.accelerated);
      room=stateRoom(step);
      if(room.state&&counts){
        const state=room.state;
        const publicCounts={deckCount:counts.deckCount,handCount:counts.handCount};
        room={...room,state:{...state,
          self:own?{...state.self,...publicCounts,hand:hand??state.self.hand}:state.self,
          opponent:own?state.opponent:{...state.opponent,...publicCounts},
        }};
      }
      frame({room,fx:{animation:{...animation,kind:'choice',cardId:undefined,presentation:undefined,events:[e]},
        before:beforeDraw,after:room,duration,impact:duration,residual:true,drawFlight:true,drawArrivalId:arriving?.instanceId}});
      at+=duration;
      continue;
    }
    if(e.kind==='secretTriggered'){
      visibleSecret={kind:'icon',side:e.side,cardId:e.cardId};
      frame({secret:visibleSecret});at+=ms(350);
      visibleSecret={...visibleSecret,kind:'card',revealMs:ms(SECRET_REVEAL_HOLD_MS+2*REVEAL_EDGE_MS),edgeMs:ms(REVEAL_EDGE_MS)};
      frame({secret:visibleSecret});at+=ms(SECRET_REVEAL_HOLD_MS+2*REVEAL_EDGE_MS);
      visibleSecret={...visibleSecret,kind:'effect'};
      frame({secret:visibleSecret});
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
      at+=ms(150);
      continue;
    }
    if(e.kind==='causeOpened'){
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
      if(e.source.kind==='secret'&&visibleSecret?.kind==='effect')activeSecrets.push(visibleSecret);
      continue;
    }
    if(e.kind==='causeClosed'){
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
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
      const travel=ms(animation.ranged?600:MELEE_TIMING.travel);
      frame({motion:{kind:animation.ranged?'projectile':'lunge',target:e.target,duration:travel}});at+=travel;
      frame({motion:{kind:'contact',target:e.target,duration:ms(MELEE_TIMING.contact)}});
      const group=[step];
      while(steps[i+1]?.simultaneous===step.id)group.push(steps[++i]);
      visual(group,true,e.target);
      at+=ms(animation.ranged?1100:MELEE_TIMING.contact);
      if(attackerDies)frame({motion:undefined});
      else if(!animation.ranged){
        const duration=ms(MELEE_TIMING.return);
        frame({motion:{kind:'return',duration}});
        returnDeadline=at+duration;
      }
      continue;
    }
    if(e.kind==='combatResolved'||e.kind==='attackCanceled'){
      const duration=ms(MELEE_TIMING.return);
      const next=stateRoom(step);
      if(next!==room){room=next;frame({room});}
      if(animation.ranged)frame({motion:undefined});
      else if(e.kind==='attackCanceled')frame({motion:attackerDies?undefined:{kind:'cancel',duration}});
      // Keep the remaining effects in engine order while the ghost hands
      // ownership back. They need not wait for the return animation.
      if(e.kind==='attackCanceled')returnDeadline=at+duration;
      if(e.kind==='attackCanceled')at=returnDeadline;
      continue;
    }
    const opened=step.cause===undefined?undefined:steps[step.cause]?.event;
    const source=opened?.kind==='causeOpened'?opened.source:undefined;
    if(source?.kind==='minion'&&(e.kind==='damage'||e.kind==='shield'||e.kind==='prevented')&&
      (e.target.kind!=='minion'||e.target.instanceId!==source.instanceId)&&
      room.state&&[...room.state.self.board,...room.state.opponent.board].some(unit=>unit.instanceId===source.instanceId)&&
      steps.filter(item=>item.cause===step.cause&&['damage','shield','prevented'].includes(item.event.kind)).length===1){
      const flight=ms(390);
      frame({fx:{animation:{...animation,actor:source.side,kind:'spell',cardId:undefined,spellMotion:'projectile',
        target:e.target,area:false,events:[],presentation:undefined},before:room,after:room,source,
        projectileFlight:true,residual:true,duration:flight,impact:flight}});
      at+=flight;
      visual([step],false,e.target);
      at+=ms(180);
      continue;
    }
    if((spellProjectile||powerProjectile)&&(e.kind==='damage'||e.kind==='shield'||e.kind==='prevented')&&step.cause===undefined){
      const flight=ms(CAST_TIMING.flight);
      frame({fx:{animation:{...animation,target:e.target,events:[],presentation:undefined},before:room,after:room,
        projectileFlight:true,residual:true,duration:flight,impact:flight}});
      at+=flight;
      const impact=[step];
      // Frostbolt's following freeze belongs to the same contact, including
      // when the engine recorded a shield absorb instead of health damage.
      if(frostbolt&&steps[i+1]?.event.kind==='effectSettled'&&steps[i+1].cause===step.cause)impact.push(steps[++i]);
      visual(impact,false,e.target);
      if(!frostbolt)at+=ms(240);
      continue;
    }
    if(missiles&&(e.kind==='damage'||e.kind==='shield'||e.kind==='prevented')){
      const flight=ms(MISSILE_TIMING.flight);
      frame({fx:{animation:{...animation,target:e.target,events:[],presentation:undefined},before:room,after:room,
        projectileFlight:true,residual:true,duration:flight,impact:flight}});
      at+=flight;
      const key=e.target.kind==='hero'?String(e.target.player):e.target.instanceId;
      const sequence=shotCounts.get(key)??0;
      shotCounts.set(key,sequence+1);
      visual([step],false,e.target,sequence===0?0:(sequence%2?1:-1)*Math.ceil(sequence/2)*10);
      at+=ms(MISSILE_TIMING.read);
      continue;
    }
    if(animation.area&&(e.kind==='damage'||e.kind==='shield'||e.kind==='prevented')){
      const group=[step];
      while(['damage','shield','prevented'].includes(steps[i+1]?.event.kind??''))group.push(steps[++i]);
      if(visual(group,false))at+=ms(1200);
      continue;
    }
    if(e.kind==='death'){
      const group=[step];
      // The engine removes consecutive deaths in the same wave before deathrattles.
      while(steps[i+1]?.event.kind==='death')group.push(steps[++i]);
      const departure=visual(group,false);
      if(departure){
        if(group.some(({event})=>event.kind==='death'&&event.target.kind==='minion'&&event.target.instanceId===animation.attackerId))
          returnDeadline=Math.max(returnDeadline,at+departure.duration);
        at+=ms(65);
      }
      continue;
    }
    if(e.kind==='discard'){
      if(visual([step],false))at+=ms(1350);
      continue;
    }
    const effect=visual([step],false);
    if(effect&&!missiles){
      if(e.kind==='heal'||e.kind==='shield'||e.kind==='prevented')at+=ms(1000);
      else if(e.kind==='damage')at+=ms(240);
      else if(e.kind==='summoned'&&animation.kind!=='summon')at+=ms(1000);
      else if(effect.keywords.length)at+=ms(900);
    }
  }
  if(missiles)at+=ms(MISSILE_TIMING.finish);
  if(animation.kind==='turn')at=Math.max(at,ms(1000));
  const effectsEnd=Math.max(at,returnDeadline,ms(200));
  return {frames:frames.sort((a,b)=>a.at-b.at),effectsEnd,duration:presentationWithReveal(animation,effectsEnd,speed)};
}
