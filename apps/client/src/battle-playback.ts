import { useEffect, useRef, useState } from 'react';
import {flushSync} from 'react-dom';
import { hasPublicFace, MELEE_TIMING, OPPONENT_CARD_TIMING, scaledBattleTiming } from '../../../packages/protocol.ts';
import {isPlayedCard,playAcceptedCard,playTurnTransitionSound} from './battle-sound.ts';
import {stopBattleHaptics} from './battle-haptics.ts';
import {makePresentationPlan} from './battle-presentation-plan.ts';
import type {BattleVisualSource} from '../../../packages/engine/src/index.ts';
import {dialogueReadingMs} from './battle-dialogue.ts';
import type {DialogueLine} from './battle-dialogue.ts';
import type {PresentationFrame} from './battle-presentation-plan.ts';
import type { BattleAnimation, RoomView } from '../../../packages/protocol.ts';

export const discardRevealDuration=(speed:RoomView['animationSpeed'])=>speed==='fast'?743:1350;
export type KeywordGain={instanceId:string;keyword:'taunt'|'charge'};
export type PlaybackCue={windup?:number;contact?:number;returnAt?:number;animation:BattleAnimation;before:RoomView;after:RoomView;duration:number;impact:number;deathAt?:number;residual?:boolean;opening?:boolean;projectileCharge?:boolean;projectileFlight?:boolean;cardDialogue?:DialogueLine;effectCardId?:string;drawArrivalId?:string;drawFlight?:boolean;labelOffset?:number;prevention?:string;keywords?:KeywordGain[];source?:BattleVisualSource};
export function freshAcceptedAnimation(before:RoomView,after:RoomView):BattleAnimation|null{
  if(before.code!==after.code||before.seat!==after.seat||before.state?.phase!=='playing'||!after.state||after.state.revision!==before.state.revision+1||after.animation?.revision!==after.state.revision)return null;
  return after.animation;
}
export function nextPlayback(before:RoomView,after:RoomView):PlaybackCue|null{
  if(after.animationSpeed==='instant')return null;const animation=freshAcceptedAnimation(before,after);if(!animation)return null;
  if(animation.kind==='attack'||animation.kind==='heroAttack'){
    const scale=after.animationSpeed==='fast'?.55:1;
    const beat=(ms:number)=>Math.round(ms*scale);
    const effect=animation.events?.some(event=>event.kind==='death'||event.kind==='deathrattle'||event.kind==='secretTriggered');
    const prepare=animation.ranged?1150:animation.kind==='heroAttack'?MELEE_TIMING.weaponPrepare:MELEE_TIMING.minionPrepare;
    const hit=prepare+(animation.ranged?600:MELEE_TIMING.travel);
    return {animation,before,after,windup:beat(prepare),impact:beat(hit),contact:beat(hit+MELEE_TIMING.contact),returnAt:beat(hit+(animation.ranged?150:MELEE_TIMING.contact+MELEE_TIMING.return)),duration:beat(hit+(animation.ranged?1100:MELEE_TIMING.contact+MELEE_TIMING.return)+(effect?200:0))};
  }
  return {animation,before,after,...scaledBattleTiming(animation,after.animationSpeed)};
}
type PlaybackClock={schedule:(fn:()=>void,ms:number)=>ReturnType<typeof setTimeout>;cancel:(timer:ReturnType<typeof setTimeout>)=>void;now?:()=>number};
const realClock:PlaybackClock={schedule:(fn,ms)=>setTimeout(fn,ms),cancel:timer=>clearTimeout(timer),now:()=>performance.now()};
/** A deterministic, testable timeline. Rendering is driven by the server's
 * accepted revision, not by the local click, and queued cues never overlap. */
export class PlaybackTimeline {
  private current:RoomView;
  private latest:RoomView;
  private pending:RoomView[]=[];
  private running=false;
  private visible=true;
  private timers:ReturnType<typeof setTimeout>[]=[];
  private onView:(view:RoomView)=>void;
  private onCue:(cue:PlaybackCue|null)=>void;
  private clock:PlaybackClock;
  private onFrame:(frame:PresentationFrame|null)=>void;
  private dialogue:(before:RoomView,after:RoomView)=>readonly DialogueLine[];
  private cardReadyAt?:number;
  constructor(initial:RoomView,onView:(view:RoomView)=>void,onCue:(cue:PlaybackCue|null)=>void,clock:PlaybackClock=realClock,onFrame:(frame:PresentationFrame|null)=>void=()=>{},dialogue:(before:RoomView,after:RoomView)=>readonly DialogueLine[]=()=>[]){
    this.current=initial;this.latest=initial;this.onView=onView;this.onCue=onCue;this.clock=clock;this.onFrame=onFrame;this.dialogue=dialogue;
  }
  dispose(){for(const t of this.timers)this.clock.cancel(t);this.timers=[];this.pending=[];this.running=false;this.cardReadyAt=undefined;this.onFrame(null);}
  /** Background tabs may throttle timers. Skip only presentation, not any
   * accepted game state; resuming never replays the skipped animations. */
  setVisible(visible:boolean){
    if(this.visible===visible)return;this.visible=visible;
    if(!visible){this.dispose();this.show(this.latest);this.onCue(null);}
  }
  private show(view:RoomView){
    const frame=view.opponentConnected===this.latest.opponentConnected?view:{...view,opponentConnected:this.latest.opponentConnected};
    this.current=frame;this.onView(frame);
  }
  private process(){
    if(this.running)return;
    const next=this.pending[0];if(!next)return;
    const played=freshAcceptedAnimation(this.current,next);
    const botCard=next.mode==='bot'&&played&&played.actor!==next.seat&&isPlayedCard(played)&&next.animationSpeed!=='instant';
    const now=()=>this.clock.now?.()??performance.now();
    const delay=botCard?Math.ceil((this.cardReadyAt??0)-now()):0;
    if(delay>0){
      this.running=true;
      this.timers=[this.clock.schedule(()=>{this.running=false;this.timers=[];this.process();},delay)];
      return;
    }
    this.pending.shift();
    this.cardReadyAt=undefined;
    const lines=this.dialogue(this.current,next);
    const cardDialogue=played&&hasPublicFace(played)?lines.find(line=>line.kind==='play'&&line.cardId===played.cardId):undefined;
    const dialogue=lines.filter(line=>line!==cardDialogue);
    const finish=()=>{
      this.timers=[];
      const speak=(i:number)=>{
        const line=dialogue[i];
        if(!line){this.onFrame({at:0,dialogue:null});this.running=false;this.timers=[];this.process();return;}
        this.onFrame({at:0,dialogue:line});
        this.onCue(null);
        this.timers=[this.clock.schedule(()=>speak(i+1),dialogueReadingMs(line))];
      };
      if(dialogue.length){
        this.running=true;
        this.onFrame({at:0,dialoguePending:true});
        this.timers=[this.clock.schedule(()=>speak(0),0)];
      }else{
        this.onCue(null);speak(0);
      }
    };
    const playCardSound=()=>{if(played&&isPlayedCard(played))this.onFrame({at:0,cardPlayed:true});};
    let playback:PlaybackCue|null=null;
    try{playback=nextPlayback(this.current,next);}
    catch{this.onFrame(null);}
    if(!playback){playCardSound();this.show(next);finish();return;}
    if(playback.animation.presentation){
      let plan:ReturnType<typeof makePresentationPlan>=null;
      try{plan=makePresentationPlan(this.current,next,playback.animation);}
      catch{/* An incomplete protocol record falls back to the accepted room below. */}
      if(!plan){playCardSound();this.onFrame(null);this.show(next);finish();return;}
      this.running=true;
      const strike=plan.frames.find(frame=>frame.motion?.kind==='contact');
      const firstImpact=plan.frames.find(frame=>frame.fx?.residual&&frame.fx.animation.events?.some(event=>
        event.kind==='damage'||event.kind==='heal'||event.kind==='shield'));
      const death=plan.frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='death'));
      const scale=next.animationSpeed==='fast'?.55:1;
      const duration=Math.max(plan.duration,cardDialogue?dialogueReadingMs(cardDialogue)+Math.round(200*scale):0);
      const cue={...playback,duration,impact:firstImpact?.at??strike?.at??Math.min(playback.impact,plan.duration),
        deathAt:death?.at,cardDialogue};
      const groups=new Map<number,PresentationFrame[]>();
      for(const frame of plan.frames){
        const list=groups.get(frame.at)??[];
        list.push(frame);groups.set(frame.at,list);
      }
      if(botCard){
        const mark=plan.effectsEnd;
        if(!groups.has(mark))groups.set(mark,[]);
      }
      const beats=[...groups].sort(([a],[b])=>a-b);
      const present=(i:number,previous:number)=>{
        const nextBeat=beats[i];
        if(!nextBeat){
          this.timers=[this.clock.schedule(()=>{
            this.show(next);this.onFrame({at:duration,aim:null,secret:null,turn:null,motion:undefined});
            finish();
          },duration-previous)];
          return;
        }
        const [at,frames]=nextBeat;
        const deliver=()=>{
          for(const frame of frames){
            const apply=()=>{
              this.onFrame(frame);
              if(frame.room)this.show(frame.room);
            };
            // Mount the reserved hand slot and flight together, even when the
            // following draw timer is overdue on a busy browser.
            if('aim' in frame||frame.fx?.opening||frame.fx?.drawFlight||frame.fx?.projectileCharge||frame.fx?.projectileFlight)flushSync(apply);
            else apply();
          }
          if(botCard&&at===plan.effectsEnd)this.cardReadyAt=Math.max(this.cardReadyAt??0,now()+Math.round(OPPONENT_CARD_TIMING.effectPause*scale));
          present(i+1,at);
        };
        if(at===0)deliver();
        else this.timers=[this.clock.schedule(deliver,at-previous)];
      };
      // Start the presentation clock after the reveal has been committed.
      // A slow first render must not eat the summoning or charge interval.
      this.timers=[this.clock.schedule(()=>{
        playCardSound();
        flushSync(()=>this.onCue(cue));
        if(botCard)this.cardReadyAt=now()+Math.round(OPPONENT_CARD_TIMING.interval*scale);
        present(0,0);
      },0)];
      return;
    }
    const scale=next.animationSpeed==='fast'?.55:1;
    if(botCard)this.cardReadyAt=now()+Math.max(Math.round(OPPONENT_CARD_TIMING.interval*scale),playback.duration+Math.round(OPPONENT_CARD_TIMING.effectPause*scale));
    if(cardDialogue)playback={...playback,cardDialogue,duration:Math.max(playback.duration,dialogueReadingMs(cardDialogue)+Math.round(200*scale))};
    playCardSound();this.running=true;this.onCue(playback);
    const discardCount=playback.animation.events?.filter(event=>event.kind==='discard').length??0;
    const end=playback.duration;
    this.timers.push(this.clock.schedule(()=>this.show(next),discardCount?end:playback.impact));
    this.timers.push(this.clock.schedule(()=>{
      finish();
    },end));
  }
  receive(incoming:RoomView,connected:boolean){
    const previous=this.latest;
    if(!connected||previous.code!==incoming.code||!incoming.state||!previous.state){
      this.dispose();this.latest=incoming;this.show(incoming);this.onCue(null);return;
    }
    if(incoming.state.revision<previous.state.revision)return;
    if(!this.visible){this.dispose();this.latest=incoming;this.show(incoming);this.onCue(null);return;}
    if(previous.state.revision===incoming.state.revision){
      this.latest=incoming;
      if(previous.opponentConnected!==incoming.opponentConnected||previous.opponentReconnectDeadlineMs!==incoming.opponentReconnectDeadlineMs){this.dispose();this.show(incoming);this.onCue(null);}
      else if(!this.running)this.show(incoming);
      else if(this.current.opponentConnected!==incoming.opponentConnected)this.show(this.current);
      return;
    }
    this.latest=incoming;
    if(incoming.state.revision!==previous.state.revision+1){
      this.dispose();this.show(incoming);this.onCue(null);return;
    }
    this.pending.push(incoming);this.process();
  }
}
/** Preserve authoritative snapshots but display them at their impact beat. */
export function useBattlePlayback(incoming:RoomView,connected:boolean,lines?:(before:RoomView,after:RoomView)=>readonly DialogueLine[]){
  const [shown,setShown]=useState(incoming),[cue,setCue]=useState<PlaybackCue|null>(null);
  const [effects,setEffects]=useState<{id:number;cue:PlaybackCue}[]>([]);
  const [motion,setMotion]=useState<PresentationFrame['motion']>();
  const [aim,setAim]=useState<PresentationFrame['aim']>();
  const [turn,setTurn]=useState<PresentationFrame['turn']>();
  const [dialoguePending,setDialoguePending]=useState(false);
  const [dialogue,setDialogue]=useState<DialogueLine|null>(null);
  const readDialogue=useRef(lines);readDialogue.current=lines;
  const [secret,setSecret]=useState<PresentationFrame['secret']>();
  const timeline=useRef<PlaybackTimeline|null>(null),nextEffect=useRef(0);
  const fxTimers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const present=(frame:PresentationFrame|null)=>{
    if(!frame){
      for(const timer of fxTimers.current.values())clearTimeout(timer);
      fxTimers.current.clear();stopBattleHaptics();setEffects([]);setMotion(undefined);setAim(null);setSecret(null);setTurn(null);setDialogue(null);setDialoguePending(false);
      return;
    }
    if(frame.dialoguePending)setDialoguePending(true);
    if(frame.dialogue){
      // Start the reading timer only after React has mounted the bubble.
      flushSync(()=>{setDialogue(frame.dialogue??null);setDialoguePending(false);});
    }else if('dialogue' in frame){
      setDialogue(null);setDialoguePending(false);
    }
    if(frame.cardPlayed)playAcceptedCard();
    if('aim' in frame)setAim(frame.aim);
    if('motion' in frame){
      // Commit each timed pose independently when the browser has overdue
      // callbacks. React must not batch the 160 ms lunge into contact.
      if(frame.at>0&&frame.motion&&!frame.fx?.drawFlight)flushSync(()=>setMotion(frame.motion));
      else setMotion(frame.motion);
    }
    if('secret' in frame)setSecret(frame.secret);
    if(frame.turnEnded)playTurnTransitionSound('end');
    if('turn' in frame){setTurn(frame.turn);if(frame.turn)playTurnTransitionSound('start');}
    if(frame.fx){
      const effect={id:++nextEffect.current,cue:frame.fx};
      setEffects(current=>[...current.slice(-7),effect]);
      fxTimers.current.set(effect.id,setTimeout(()=>{
        fxTimers.current.delete(effect.id);
        setEffects(current=>current.filter(item=>item.id!==effect.id));
      },frame.fx.duration));
    }
  };
  if(!timeline.current)timeline.current=new PlaybackTimeline(incoming,setShown,setCue,realClock,present,(before,after)=>readDialogue.current?.(before,after)??[]);
  useEffect(()=>{timeline.current!.setVisible(!globalThis.document?.hidden);timeline.current!.receive(incoming,connected);},[incoming,connected]);
  useEffect(()=>{const visibility=()=>timeline.current?.setVisible(!globalThis.document?.hidden);document.addEventListener('visibilitychange',visibility);return()=>{document.removeEventListener('visibilitychange',visibility);timeline.current?.dispose();};},[]);
  return {room:shown,cue,effects,motion,aim,secret,turn,dialogue,playing:dialoguePending||!!dialogue||!!cue||shown.state?.revision!==incoming.state?.revision};
}
