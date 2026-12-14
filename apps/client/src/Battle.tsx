import {isPirateRangedWeapon,publicBoardSize,publicBoardSlots} from '../../../packages/engine/src/pirate-trial.ts';
import {dawnLandscape,prairieBoardArt} from './world-themes.ts';
import {BattleOpening} from './BattleOpening.tsx';
import {useBoardReflow,useHandReflow} from './board-reflow.ts';
import {DiscardReveal} from './discard-reveal.tsx';
import {heroShatterMs,lethalPortraits,mulliganSlots} from './battle-cinematics.ts';
import {LocalCardArt} from './local-art.tsx';
import type {BattleIntent} from './battle-intents.ts';
import {BattleIntentQueue,isBattleIntent,projectBattleIntents,validateBattleIntent} from './battle-intents.ts';
import {useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent,PointerEvent,MouseEvent,KeyboardEvent as ReactKeyboardEvent } from 'react';
import { BOT_DIFFICULTY_NAMES, cardChoiceReason, heroPowerReason, publicCardCost, publicCardReason, sameTarget, spellAllowsSingleTarget } from '../../../packages/engine/src/index.ts';
import type { Action, Card, CardInstance, Catalog, PlayerId, Target } from '../../../packages/engine/src/index.ts';
import type { RoomView } from '../../../packages/protocol.ts';
import { catalog as defaultCatalog,className } from './data.ts';
import { hasRemainingBattleAction, planAttack, planCard, planDrag, planPower, selectionCard, repositionSelection, toggleActionSelection, keyboardTargetIndex, keyboardActionSource,keyboardReturnIndex,modalTabIndex,targetPickerRows, targetIntent, targetsFor } from './battle-actions.ts';
import type { DragIntent, DragState, Intent, Selection } from './battle-actions.ts';
import { CompactHandThumbnail,BattleCard, BattleMinion, DeckPile, HeroPortrait, HeroPower, HiddenHand, ManaDisplay, ReservationMarker, Secrets, Sigil, targetRowText, WeaponSlot } from './battle-pieces.tsx';
import type { Inspectable } from './battle-pieces.tsx';
import { ClassicNamesContext, displayCardName } from './card-names.ts';
import { fanSlot, deriveTableMotion } from './table-visuals.ts';
import type { TableMotion } from './table-visuals.ts';
import { TableDecor } from './table-decor.tsx';
import type { PlayerView } from '../../../packages/engine/src/index.ts';
import {BattleCardComparison} from './battle-card-comparison.tsx';
import { HoverPreviewProvider } from './hover-preview.tsx';
import { useBattlePlayback,freshAcceptedAnimation } from './battle-playback.ts';
import type { PlaybackCue } from './battle-playback.ts';
import type {PresentationFrame} from './battle-presentation-plan.ts';
import {BattleAim,KeywordGains,RangedProjectile,PresentationAttack,PresentationSecret} from './battle-presentation-view.tsx';
import { BattleEffects } from './battle-fx.tsx';
import {hasActiveHandBonus} from './hand-conditional-cues.ts';
import {OpponentPowerReveal} from './summon-reveal.tsx';
import {activeSpellPower,spellPowerCue} from './spell-power-cues.ts';
import { SummonReveal } from './summon-reveal.tsx';
import { resultSoundTransition,playBattleResultSound,playBattleSound,playBattleDepartureSound,stopBattleSound,playCinematicSound,playTurnReadySound } from './battle-sound.ts';
import type {ResultSoundState} from './battle-sound.ts';
import {animationTheme,impactChanges,impactFeedback,departureSoundKind} from './battle-fx-model.ts';
import {rankInfo} from '../../../packages/progression.ts';
import {intentFromSource,advanceGesture,finishGesture,interruptTouch,isCaptureHandoff,canPanBoard,boardEdgePanDelta,nearestVisibleBoardSlot,nearestTouchTarget,pointerDrop,dropFeedbackText} from './touch-gesture.ts';
import type {TouchGesture,TouchHit,DropFeedback} from './touch-gesture.ts';
import {DialogueCaptions,DialogueSettings,readCaptionMode,writeCaptionMode} from './battle-dialogue-ui.tsx';
import type {CaptionMode} from './battle-dialogue-ui.tsx';
import {stopDialogueVoice} from './dialogue-voice.ts';
import {playBattleHaptic,stopBattleHaptics} from './battle-haptics.ts';
import type {ImpactHistoryEntry} from './battle-impact-history-model.ts';
import {ImpactRail,useImpactHistory} from './battle-impact-history.tsx';
import {independentActivation} from './hover-timing.ts';
import {secondsUntilDeadline,watchDeadlineSeconds} from './battle-clock.ts';
import {chapterOpponentLine} from './chapter-one-story.ts';
import {opponentActionDialogue} from './battle-dialogue.ts';
import type {DialogueLine} from './battle-dialogue.ts';
import {TurnCountdown} from './battle-countdown.tsx';


type BattleProps={preMulligan?:React.ReactNode;chapterOpponentId?:string;onPresentationBusy?:(value:boolean)=>void;battleCatalog?:Catalog;opponentName?:string;opponentPortraitId?:string;dawnRegion?:string;regionalScenery?:{id:string;board:string;landscape:string};arenaBattle?:boolean;prairieStageId?:number;resultReturnLabel?:string;resultPrimaryAction?:{label:string;onClick:()=>void};resultDetails?:React.ReactNode;tutorialHistory?:readonly ImpactHistoryEntry[];tutorialControls?:boolean;tutorialToolbar?:React.ReactNode;room:RoomView;send:(action:Action)=>void;leave:()=>void;connected:boolean;busy:boolean;intentEpoch?:number;onRematch?:()=>void;onPause?:()=>void;onRetrySave?:()=>void;autoSaved?:boolean;saveRetryable?:boolean;savePending?:boolean;compactUi?:boolean;mastery?:number;fullscreenMenu?:(node:HTMLDivElement|null)=>void};
function handCardFace(card:Card,instance:CardInstance):Card {
  if(card.kind!=='minion'||!(instance.copyBaseStats||instance.handAttack||instance.handHealth||instance.handKeywords?.length))return card;
  return {...card,attack:(instance.copyBaseStats??card.attack)+(instance.handAttack??0),health:(instance.copyBaseStats??card.health)+(instance.handHealth??0),
    keywords:[...new Set([...(card.keywords??[]),...(instance.handKeywords??[])])]};
}

export function Battle(props:BattleProps){
  const catalog=props.battleCatalog??defaultCatalog;
  const classicNames=useContext(ClassicNamesContext);
  const [openingSeen,setOpeningSeen]=useState<string>();
  const showOpening=!props.regionalScenery&&props.connected&&props.room.opponentConnected&&props.room.state?.phase==='mulligan'&&
    !props.room.state.self.mulliganDone&&!props.room.restored&&openingSeen!==props.room.code;
  const playback=useBattlePlayback(props.room,props.connected,(before,after)=>{
    const old=before.state,now=after.state;
    if(!old||!now||now.activePlayer===after.seat||now.phase!=='playing')return [];
    const day=Math.ceil(now.turn/2);
    if(props.chapterOpponentId&&(old.phase!=='playing'||old.turn!==now.turn)){
      const line=chapterOpponentLine(props.chapterOpponentId,day);
      if(line)return [{...line,side:now.activePlayer,kind:'emote',story:true as const,pitch:1,rate:1,cardId:props.opponentPortraitId}];
    }
    const mode=readCaptionMode();
    return mode==='all'?opponentActionDialogue(before,after,catalog,card=>displayCardName(card,classicNames)):[];
  });
  useLayoutEffect(()=>{props.onPresentationBusy?.(playback.playing);},[playback.playing,props.onPresentationBusy]);
  const queue=useRef(new BattleIntentQueue()).current;
  const [pending,setPending]=useState(0),[intentNotice,setIntentNotice]=useState('');
  const current=props.room.state;
  const context=`${props.room.code}:${props.room.seat}:${current?.turn}:${props.intentEpoch??0}:${Boolean(props.saveRetryable)}`;
  const queueContext=useRef(context);
  const eligible=props.connected&&props.room.opponentConnected&&current?.phase==='playing'&&current.activePlayer===props.room.seat&&!current.choicePending&&!props.saveRetryable;
  const visible=playback.room.state;
  const sentRevision=useRef<number|undefined>(undefined);
  const reservations=[...(queue.inFlight&&sentRevision.current===current?.revision?[queue.inFlight]:[]),...queue.pending];
  const projected=current?projectBattleIntents(current,props.room.seat,catalog,reservations):undefined;
  const inputBlocked=!eligible||queue.full||queue.ending||props.busy&&!queue.inFlight;
  const cancelPending=()=>{
    queue.cancelPending();
    setPending(0);
    setIntentNotice('예약을 취소했습니다.');
  };
  useEffect(()=>{
    if(!eligible||queueContext.current!==context){
      queueContext.current=context;
      if(queue.pending.length)setIntentNotice('경기 상태가 바뀌어 남은 예약을 취소했습니다.');
      queue.clear();
      setPending(0);
      return;
    }
    if(props.busy)return;
    queue.acknowledge();
    if(playback.playing&&props.room.turnDeadlineMs===undefined)return;
    for(let action=queue.take();action;action=queue.take()){
      setPending(queue.pending.length);
      const reason=validateBattleIntent(current,props.room.seat,catalog,action);
      if(!reason){
        sentRevision.current=current?.revision;
        props.send(action);return;
      }
      queue.acknowledge();
      setIntentNotice(`예약 취소 · ${reason}`);
    }
  },[context,current,eligible,pending,props.room.turnDeadlineMs,playback.playing,props.busy,props.send,props.room.seat,queue]);
  const submit=(action:Action)=>{
    if(!isBattleIntent(action)){
      if(props.busy||playback.playing)return;
      if(queue.pending.length)cancelPending();
      props.send(action);
      return;
    }
    // Recompute on submission so consecutive inputs share the newest reservations.
    const latest=current?projectBattleIntents(current,props.room.seat,catalog,[...(queue.inFlight&&sentRevision.current===current.revision?[queue.inFlight]:[]),...queue.pending]):undefined;
    if(inputBlocked||!latest||validateBattleIntent(latest,props.room.seat,catalog,action))return;
    if(!queue.offer(action,true)){setIntentNotice('이미 예약했거나 예약 한도에 도달했습니다.');return;}
    setPending(queue.pending.length);
    setIntentNotice('');
  };
  if(showOpening&&props.room.state)return <BattleOpening key={props.room.code} view={props.room.state}
    instructor={props.tutorialControls} portrait={props.opponentPortraitId?catalog[props.opponentPortraitId]:undefined} onDone={()=>setOpeningSeen(props.room.code)}/>;
  return <HoverPreviewProvider battleCatalog={catalog} resetKey={`${props.room.code}:${props.room.state?.phase}:${props.connected}`} refreshKey={visible?.revision}>
    <BattleView {...props} send={submit} room={playback.room} busy={props.busy||playback.playing||pending>0} inputBlocked={inputBlocked} pending={pending} reservations={reservations} projected={projected} acceptedRoom={props.room} deadline={props.room.turnDeadlineMs} intentNotice={intentNotice} cancelPending={cancelPending} cue={playback.cue} playing={playback.playing} effects={playback.effects} attackMotion={playback.motion} playbackAim={playback.aim} secretPhase={playback.secret} turnBanner={playback.turn} dialogueLine={playback.dialogue}/>
  </HoverPreviewProvider>;
}
function BattleView({preMulligan,battleCatalog,opponentName,opponentPortraitId,dawnRegion,regionalScenery,arenaBattle,prairieStageId,resultReturnLabel,resultPrimaryAction,resultDetails,tutorialHistory,tutorialControls,tutorialToolbar,room,send,leave,onRematch,onPause,onRetrySave,autoSaved,saveRetryable,savePending,compactUi=false,mastery,fullscreenMenu,connected,busy,inputBlocked,pending,reservations,projected,acceptedRoom,deadline,intentNotice,cancelPending,cue,playing,effects,attackMotion,playbackAim,secretPhase,turnBanner,dialogueLine}:BattleProps&{dialogueLine:DialogueLine|null;effects:readonly {id:number;cue:PlaybackCue}[];attackMotion?:PresentationFrame['motion'];playbackAim?:PresentationFrame['aim'];secretPhase?:PresentationFrame['secret'];turnBanner?:PresentationFrame['turn'];cue:PlaybackCue|null;playing:boolean;inputBlocked:boolean;pending:number;reservations:BattleIntent[];projected?:PlayerView;acceptedRoom:RoomView;deadline?:number;intentNotice:string;cancelPending:()=>void}){
  const catalog=battleCatalog??defaultCatalog;
  const classicNames=useContext(ClassicNamesContext);
  const [selected,setSelected]=useState<Selection|null>(null);
  const [captionMode,setCaptionMode]=useState(readCaptionMode);
  const changeCaptionMode=(mode:CaptionMode)=>{writeCaptionMode(mode);setCaptionMode(mode);};
  const [replace,setReplace]=useState<string[]>([]);
  const [mulliganInspectId,setMulliganInspectId]=useState<string|null>(null);
  const settingsRef=useRef<HTMLDialogElement>(null);
  const continueSettingsRef=useRef<HTMLButtonElement>(null);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const openSettings=()=>{
    const dialog=settingsRef.current;
    if(!dialog||dialog.open)return;
    dialog.showModal();setSettingsOpen(true);
    requestAnimationFrame(()=>{if(dialog.open)continueSettingsRef.current?.focus({preventScroll:true});});
  };
  const closeSettings=()=>{settingsRef.current?.close();setSettingsOpen(false);};
  const [position,setPosition]=useState<number|null>(null);
  // A non-actionable board minion still needs a tap-to-read path on a tiny
  // landscape field. Never convert an available attack/target tap to inspect.
  const [inspectedOverlay,setInspectedOverlay]=useState<Inspectable|null>(null);
  const inspectCloseRef=useRef<HTMLButtonElement>(null),inspectReturn=useRef<HTMLElement|null>(null);
  const inspectBoardMinion=(item:Inspectable)=>{
    // Inspection is read-only on any layout. Valid attack and target actions always take priority.
    inspectReturn.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setInspectedOverlay(item);
  };
  const closeBoardInspector=()=>{
    const returnTo=inspectReturn.current;
    inspectReturn.current=null;
    setInspectedOverlay(null);
    // React clears inert on the underlying field after the overlay unmounts.
    // Returning focus synchronously would target an inert card on mobile.
    requestAnimationFrame(()=>{if(returnTo?.isConnected)returnTo.focus();});
  };

  const aimPress=useRef<number|null>(null);
  const stagedPress=useRef<{id:number;x:number;y:number;target:Target;selection:Selection}|null>(null);
  const effectPress=useRef<{id:number;choice:number;x:number;y:number}|null>(null);
  const [drag,setDrag]=useState<DragState|null>(null),dragRef=useRef<DragState|null>(null);
  const dragGrip=useRef<{x:number;y:number}|null>(null);
  const tutorialPress=useRef<{button:HTMLButtonElement;pointer:number;x:number;y:number}|null>(null);
  const touchBattleControl=(activate:()=>void,handoff=false,enabled=tutorialControls)=>enabled?{
    onPointerDown:(event:PointerEvent<HTMLButtonElement>)=>{
      if(event.isPrimary&&event.pointerType==='touch')
        tutorialPress.current={button:event.currentTarget,pointer:event.pointerId,x:event.clientX,y:event.clientY};
    },
    onPointerCancel:()=>{tutorialPress.current=null;},
    onPointerUp:(event:PointerEvent<HTMLButtonElement>)=>{
      const press=tutorialPress.current;
      tutorialPress.current=null;
      if(!press||press.button!==event.currentTarget||press.pointer!==event.pointerId||
        Math.hypot(event.clientX-press.x,event.clientY-press.y)>12)return;
      // A separate touch may receive no click immediately after a battle drag.
      suppressClick.current=Date.now()+250;
      event.preventDefault();
      if(handoff){
        // The result screen can mount before this touch's compatibility click
        // arrives. Consume that click but leave the next physical press alone.
        const cleanup=()=>{
          document.removeEventListener('click',ignoreRelease,true);
          document.removeEventListener('pointerdown',cleanup,true);
          clearTimeout(timeout);
        };
        const ignoreRelease=(click:globalThis.MouseEvent)=>{
          if(click.detail===0)return;
          click.preventDefault();
          click.stopImmediatePropagation();
          cleanup();
        };
        const timeout=window.setTimeout(cleanup,400);
        document.addEventListener('click',ignoreRelease,true);
        document.addEventListener('pointerdown',cleanup,true);
      }
      activate();
    },
  }:undefined;
  const touchRef=useRef<TouchGesture|null>(null),cancelledPointer=useRef<number|null>(null),suppressClick=useRef(0);
  const [foldedHandOpen,setHandOpen]=useState(false);
  const handRef=useRef<HTMLDivElement|null>(null);
  const [compactHand,setCompactHand]=useState(false);
  const [wideHand,setWideHand]=useState(false);
  useLayoutEffect(()=>{
    const landscape=window.matchMedia('(orientation:landscape)');
    const small=window.matchMedia('(max-height:540px)');
    const sync=()=>{setCompactHand(compactUi&&landscape.matches&&small.matches);setWideHand(landscape.matches&&!small.matches);};
    sync();
    landscape.addEventListener('change',sync);
    small.addEventListener('change',sync);
    return()=>{landscape.removeEventListener('change',sync);small.removeEventListener('change',sync);};
  },[compactUi]);
  const handOpen=wideHand||foldedHandOpen;
  const spellPower=activeSpellPower(room.state?.self.board??[],catalog);
  const [collapsedChoice,setCollapsedChoice]=useState<number>();
  const expandChoiceRef=useRef<HTMLButtonElement>(null);
  const previousSpellPower=useRef(0);
  const [spellPowerFlash,setSpellPowerFlash]=useState(0);
  useEffect(()=>{
    const gained=spellPower.bonus>previousSpellPower.current;
    previousSpellPower.current=spellPower.bonus;
    if(!gained){setSpellPowerFlash(0);return;}
    setSpellPowerFlash(Date.now());
    const timer=setTimeout(()=>setSpellPowerFlash(0),1000);
    return()=>clearTimeout(timer);
  },[spellPower.bonus]);
  const handPress=useRef<{id:number;x:number;y:number}|null>(null);
  const toggleHand=()=>{
    if(handOpen){setSelected(null);}
    setHandOpen(open=>!open);
  };
  const [casting,setCasting]=useState(false);
  const castRef=useRef(false);
  const pointerPoint=useRef<{x:number;y:number}|null>(null);
  const castPoint=useRef<{x:number;y:number}|null>(null);
  const dragGhostRef=useRef<HTMLDivElement|null>(null),castAnchorRef=useRef<HTMLDivElement|null>(null);
  const applyDragPosition=(node:HTMLDivElement|null,point:{x:number;y:number}|null,xName:string,yName:string)=>{
    if(!node||!point)return;
    node.style.setProperty(xName,`${point.x}px`);node.style.setProperty(yName,`${point.y}px`);
  };
  // Set initial coordinates on mount, before paint; subsequent moves touch only
  // the two overlay elements instead of inherited properties on the entire arena.
  const attachDragGhost=useCallback((node:HTMLDivElement|null)=>{dragGhostRef.current=node;applyDragPosition(node,pointerPoint.current,'--touch-x','--touch-y');},[]);
  const attachCastAnchor=useCallback((node:HTMLDivElement|null)=>{castAnchorRef.current=node;applyDragPosition(node,castPoint.current,'--cast-x','--cast-top');},[]);
  const [touchGhost,setTouchGhost]=useState<string|null>(null);
  const [touchSlot,setTouchSlot]=useState<number|undefined>(undefined);
  const [dropTarget,setDropTarget]=useState<Target|undefined>(undefined);
  const edgePanRef=useRef<{frame:number;row:HTMLElement;drag:DragState;x:number;y:number;direction:number;started:number;last:number;refresh:()=>void}|null>(null);
  const [dropFeedback,setDropFeedback]=useState<DropFeedback|null>(null),[dropNotice,setDropNotice]=useState('');
  useEffect(()=>{if(!dropNotice)return;const timer=setTimeout(()=>setDropNotice(''),2200);return()=>clearTimeout(timer);},[dropNotice]);
  const [roomCopied,setRoomCopied]=useState(false);
  const arenaRef=useRef<HTMLDivElement>(null),messageRef=useRef<HTMLDivElement>(null),aimRef=useRef<SVGLineElement>(null);
  const focusRequest=useRef<'card'|'cardChoice'|null>(null);
  const choiceRef=useRef<HTMLDivElement>(null),choiceReturn=useRef<string|null>(null);
  const resultRef=useRef<HTMLDivElement>(null);
  const actionFocus=useRef<{source:string|undefined;trigger:Element|null;code:string;revision:number}|null>(null);
  const levelUps=room.ranked?.rewardDetails?.levelUps;
  const s=room.state,seat=room.seat,enemy:PlayerId=seat===0?1:0;
  const acceptedTurn=acceptedRoom.state?.turn,acceptedPhase=acceptedRoom.state?.phase;
  const exchangeArena=useRef<HTMLDivElement>(null);
  const [exchange,setExchange]=useState<{before:PlayerView;marked:string[]}|null>(null);
  const exchangeAccepted=!!exchange&&!!s?.self.mulliganDone;
  useBoardReflow(arenaRef,s?.opponent.board,s?.self.board,!exchange&&s?.phase!=='mulligan'&&room.animationSpeed!=='instant');
  const [exchangeRevealed,setExchangeRevealed]=useState(false);
  useEffect(()=>{if(!exchange)return;const t=setTimeout(()=>setExchangeRevealed(true),860);return()=>{clearTimeout(t);setExchangeRevealed(false);};},[exchange]);
  const showExchangeFaces=exchangeAccepted&&exchangeRevealed;
  useLayoutEffect(()=>{
    const arena=exchangeArena.current;
    const stack=arena?.querySelector('.deck-stack')?.getBoundingClientRect();
    if(!exchange||!stack||!arena)return;
    for(const frame of arena.querySelectorAll<HTMLElement>('.mulligan-card-frame[data-replaced]')){
      const card=frame.getBoundingClientRect();
      frame.style.setProperty('--exchange-x',`${stack.left+(stack.width-card.width)/2-card.left}px`);
      frame.style.setProperty('--exchange-y',`${stack.top+(stack.height-card.height)/2-card.top}px`);
    }
  },[exchange,showExchangeFaces]);
  useEffect(()=>{
    if(!exchange)return;
    if(!exchangeAccepted){
      if((!busy&&exchangeRevealed)||!connected)setExchange(null);
      return;
    }
    if(!exchangeRevealed)return;
    const delay=1700+exchange.marked.length*130;
    const timer=setTimeout(()=>setExchange(null),delay);
    return()=>clearTimeout(timer);
  },[exchange,exchangeAccepted,exchangeRevealed,busy,connected]);
  const previousCinematic=useRef<PlayerView|undefined>(undefined);
  const [shattered,setShattered]=useState({own:false,enemy:false});
  const [shattering,setShattering]=useState(false);
  useLayoutEffect(()=>{
    if(playing)return;
    const old=previousCinematic.current;
    previousCinematic.current=s??undefined;
    const defeated=lethalPortraits(old,s??undefined);
    if(!defeated.own&&!defeated.enemy)return;
    setShattered(defeated);
    if(room.animationSpeed==='instant'||window.matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden)return;
    setShattering(true);
    playCinematicSound('shatter');
    const timer=setTimeout(()=>setShattering(false),heroShatterMs);
    return()=>clearTimeout(timer);
  },[s?.phase,playing,room.animationSpeed]);
  const presentingResult=s?.phase==='finished'&&!playing&&!shattering;
  useEffect(()=>setInspectedOverlay(null),[room.code,s?.revision]);
  useEffect(()=>{if(inspectedOverlay)inspectCloseRef.current?.focus();},[inspectedOverlay]);
  const enemyCaption=dialogueLine?[{...dialogueLine,key:0,expires:0}]:[];
  const acceptedImpactHistory=useImpactHistory(acceptedRoom,connected,catalog,card=>displayCardName(card,classicNames),tutorialHistory);
  const impactHistory=useMemo(()=>acceptedImpactHistory.filter(entry=>entry.revision<=(s?.revision??0)),[acceptedImpactHistory,s?.revision]);
  const previousResult=useRef<ResultSoundState|null>(null);
  useEffect(()=>{if(!connected||!s){previousResult.current=null;return;}if(!presentingResult&&s.phase==='finished')return;const current={code:room.code,seat,phase:s.phase,winner:s.winner},result=resultSoundTransition(previousResult.current,current);previousResult.current=current;if(result)playBattleResultSound(result);},[room.code,seat,s?.phase,s?.winner,presentingResult,connected]);
  const previousSoundRoom=useRef<RoomView|null>(null);
  useEffect(()=>{if(!connected||!s){previousSoundRoom.current=null;return;}const before=previousSoundRoom.current;previousSoundRoom.current=room;if(!before||before.code!==room.code){return;}if(room.animationSpeed!=='instant'||!before.state)return;const a=freshAcceptedAnimation(before,room);if(!a)return;const impacts=impactChanges(before.state,s,seat,a.events),feedback=impactFeedback(a,impacts);const actor=a.actor===seat?before.state.self:before.state.opponent;if(a.kind==='attack'||a.kind==='heroAttack')feedback.attackPower=a.kind==='heroAttack'?actor.heroAttack+(actor.weapon?.attack??0):actor.board.find(m=>m.instanceId===a.attackerId)?.attack;playBattleHaptic(a,feedback,seat);const theme=animationTheme(a,a.cardId?catalog[a.cardId]:undefined,a.actor===seat?before.state.self.heroClass:before.state.opponent.heroClass);playBattleSound(a,theme,'impact',feedback);playBattleDepartureSound(departureSoundKind(impacts));},[room.code,seat,s?.revision,room.animationSpeed,connected]);
  useEffect(()=>()=>{stopBattleHaptics();stopBattleSound();stopDialogueVoice();},[room.code]);
  const [reconnectLeft,setReconnectLeft]=useState<number|null>(()=>room.opponentReconnectDeadlineMs===undefined?null:secondsUntilDeadline(room.opponentReconnectDeadlineMs,Date.now()));
  useEffect(()=>watchDeadlineSeconds(room.opponentReconnectDeadlineMs,setReconnectLeft,1000),[room.opponentReconnectDeadlineMs]);
  const opponentReady=room.mode==='bot'||room.opponentConnected;
  const previousView=useRef<PlayerView|undefined>(undefined);
  const [motion,setMotion]=useState<TableMotion|null>(null);
  useEffect(()=>{if(!connected||!s){previousView.current=undefined;setMotion(null);return;}const next=deriveTableMotion(previousView.current,s,seat);previousView.current=s;if(document.hidden){setMotion(null);return;}setMotion(next);const timer=setTimeout(()=>setMotion(null),2000);return()=>clearTimeout(timer);},[s?.revision,connected,seat]);
  const visual=room.animationSpeed!=='instant'&&motion?.revision===s?.revision&&(!room.animation||cue?.animation.revision===motion?.revision)?motion:null;
  useEffect(()=>{setHandOpen(false);},[acceptedPhase,room.code]);
  const active=!!s&&s.phase==='playing'&&!s.choicePending&&s.activePlayer===seat&&connected&&opponentReady&&!inputBlocked&&!saveRetryable;
  const choiceKind=s?.self.choiceKind;
  const deckChoice=!!s?.self.pendingChoice?.length&&!s.self.handChoice&&choiceKind!=='recover';
  const choiceHelp=choiceKind==='scry'?'내 덱 맨 위 카드입니다. 어디에 둘까요?':choiceKind==='peek'?'상대 덱 맨 위 카드입니다. 카드를 눌러 확인을 마칩니다.':choiceKind==='scout'?'선택한 카드의 비용을 줄이고 후보 중 덱 위에 가장 가까웠던 자리로 옮깁니다.'
    :choiceKind==='copy'?'손패는 그대로 두고 선택한 하수인의 3/3 복사본을 소환합니다.'
    :choiceKind==='recover'?'서로 다른 주문을 한 장씩 골라 0코스트 복사본을 가져옵니다.':undefined;
  const choiceCollapsed=deckChoice&&s?.revision===collapsedChoice;
  const ownChoiceOpen=!!s&&s.phase==='playing'&&((!playing&&!choiceCollapsed&&!!s.choicePending&&!!s.self.pendingChoice?.length&&connected&&opponentReady)||selected?.kind==='cardChoice');
  useEffect(()=>{if(choiceCollapsed)expandChoiceRef.current?.focus();},[choiceCollapsed]);
  useEffect(()=>{setCollapsedChoice(undefined);},[room.code]);
  // End-of-match results are a genuine modal. The next/new game controls
  // receive focus when playback ends; Tab must not navigate the hidden arena.
  useEffect(()=>{
    if(!presentingResult)return;
    const dialog=resultRef.current;
    if(!dialog)return;
    (dialog.querySelector<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])')??dialog).focus();
  },[presentingResult]);
  const resultKeys=(e:ReactKeyboardEvent<HTMLDivElement>)=>{
    if(e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
    const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([aria-disabled="true"])')];
    const next=modalTabIndex(buttons.indexOf(document.activeElement as HTMLButtonElement),buttons.length,e.shiftKey);
    e.preventDefault();e.stopPropagation();(buttons[next]??e.currentTarget).focus();
  };
  const choiceControls=()=>[...choiceRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])')??[]];
  useEffect(()=>{
    if(ownChoiceOpen){const dialog=choiceRef.current;if(!dialog)return;const controls=choiceControls();if(!controls.includes(document.activeElement as HTMLElement))(controls[0]??dialog).focus();return;}
    const returnId=choiceReturn.current;choiceReturn.current=null;if(returnId)[...arenaRef.current?.querySelectorAll<HTMLElement>('[data-action-source]')??[]].find(el=>el.dataset.actionSource===`card:${returnId}`)?.focus();
  },[ownChoiceOpen,busy]);
  const choiceKeys=(e:ReactKeyboardEvent<HTMLDivElement>)=>{
    // The effect-choice dialog is outside the arena's keyboard capture zone.
    // Escape must use the normal cancellation path so its original hand card
    // regains focus; the window-level emergency reset cannot do that.
    if(e.key==='Escape'&&selected?.kind==='cardChoice'){e.preventDefault();e.stopPropagation();cancelCardChoice();return;}
    if(e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
    const controls=choiceControls(),next=modalTabIndex(controls.indexOf(document.activeElement as HTMLElement),controls.length,e.shiftKey);
    e.preventDefault();e.stopPropagation();(controls[next]??choiceRef.current)?.focus();
  };
  // Mark a genuinely scrollable row before pointerdown. The browser can
  // then perform native horizontal panning while vertical attack drags work.
  useEffect(()=>{
    const rows=[...arenaRef.current?.querySelectorAll<HTMLElement>('.minion-row')??[]];if(!rows.length)return;
    const measure=()=>{for(const row of rows)row.dataset.scrollable=String(canPanBoard(getComputedStyle(row).overflowX,row.clientWidth,row.scrollWidth));};measure();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;for(const row of rows){observer?.observe(row);for(const segment of row.children)observer?.observe(segment);}
    window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[room.code,s?.revision,s?.phase]);
  useEffect(()=>{
    const request=focusRequest.current;if(!request)return;focusRequest.current=null;
    if(!active||selected?.kind!==request)return;
    const selector=request==='card'?'.is-targeted[aria-disabled="false"]':'.effect-choices button:not(:disabled)';
    arenaRef.current?.querySelector<HTMLElement>(selector)?.focus();
  },[active,selected]);
  useEffect(()=>{
    const pending=actionFocus.current;if(!pending)return;
    if(!s||s.phase==='finished'||pending.code!==room.code){actionFocus.current=null;return;}
    if(!active||s.revision<pending.revision)return;
    actionFocus.current=null;const focused=document.activeElement;
    // Do not steal focus from a user who navigated elsewhere during playback.
    if(focused&&focused!==document.body&&focused!==pending.trigger&&focused.isConnected)return;
    const available=[...arenaRef.current?.querySelectorAll<HTMLElement>('[data-action-source][aria-disabled="false"]')??[]],index=keyboardReturnIndex(pending.source,available.map(el=>el.dataset.actionSource??''));
    (available[index]??arenaRef.current?.querySelector<HTMLElement>('.end-turn:not(:disabled)'))?.focus();
  },[active,s?.revision,s?.phase,room.code]);
  useEffect(()=>{const cancel=()=>{actionFocus.current=null;};const tab=(e:KeyboardEvent)=>{if(e.key==='Tab')cancel();};window.addEventListener('pointerdown',cancel,true);window.addEventListener('keydown',tab,true);return()=>{window.removeEventListener('pointerdown',cancel,true);window.removeEventListener('keydown',tab,true);};},[]);
  const stopEdgePan=()=>{if(edgePanRef.current)cancelAnimationFrame(edgePanRef.current.frame);edgePanRef.current=null;};
  useEffect(()=>()=>stopEdgePan(),[]);
  const clearDrag=()=>{
    stagedPress.current=null;aimPress.current=null;effectPress.current=null;dragGrip.current=null;
    stopEdgePan();dragRef.current=null;touchRef.current=null;setDrag(null);setTouchGhost(null);
    castRef.current=false;setCasting(false);pointerPoint.current=null;castPoint.current=null;
    setTouchSlot(undefined);setDropTarget(undefined);setDropFeedback(null);aimRef.current?.setAttribute('visibility','hidden');
  };
  const cancelActiveTouch=()=>{
    const interrupted=touchRef.current,aim=aimPress.current;
    const guard=interruptTouch(interrupted,cancelledPointer.current,suppressClick.current,Date.now());
    cancelledPointer.current=guard.cancelledPointer;suppressClick.current=guard.suppressUntil;
    clearDrag();
    const arena=arenaRef.current;
    for(const id of [interrupted?.pointerId,aim]){
      if(id!=null&&arena?.hasPointerCapture(id)){try{arena.releasePointerCapture(id);}catch{}}
    }
  };
  const cancelCardChoice=()=>{if(selected?.kind==='cardChoice')choiceReturn.current=selected.id;setSelected(null);cancelActiveTouch();};
  useEffect(()=>{
    const interrupt=()=>{actionFocus.current=null;cancelActiveTouch();setSelected(null);setDropNotice('');};
    const hide=()=>{interrupt();stopBattleSound();stopDialogueVoice();stopBattleHaptics();setMotion(null);};
    const changed=()=>{if(document.hidden)hide();};
    document.addEventListener('visibilitychange',changed);window.addEventListener('blur',interrupt);window.addEventListener('pagehide',hide);
    const layouts=[matchMedia('(orientation:landscape)'),matchMedia('(max-height:540px)')];
    for(const layout of layouts)layout.addEventListener('change',interrupt);
    document.addEventListener('fullscreenchange',interrupt);
    screen.orientation?.addEventListener?.('change',interrupt);
    return()=>{
      document.removeEventListener('visibilitychange',changed);window.removeEventListener('blur',interrupt);window.removeEventListener('pagehide',hide);
      for(const layout of layouts)layout.removeEventListener('change',interrupt);
      document.removeEventListener('fullscreenchange',interrupt);
      screen.orientation?.removeEventListener?.('change',interrupt);
    };
  },[]);
  useEffect(()=>{setSelected(null);setPosition(null);cancelActiveTouch();setDropNotice('');},[room.code,acceptedTurn,acceptedPhase,connected,opponentReady]);
  const rulesView=projected??s;
  const hand=s&&rulesView?s.self.hand.filter(card=>rulesView.self.hand.some(real=>real.instanceId===card.instanceId)):[];
  useHandReflow(handRef,hand.map(card=>card.instanceId).join(' '),
    compactHand&&handOpen&&s?.phase==='playing'&&room.animationSpeed!=='instant');
  const readyToEnd=!!rulesView&&active&&!selected&&!drag&&!casting&&!busy&&!reservations.length&&!hasRemainingBattleAction(rulesView,seat,catalog);
  const lastReady=useRef('');
  useEffect(()=>{const key=room.code+':'+rulesView?.turn;if(readyToEnd&&lastReady.current!==key){playTurnReadySound();lastReady.current=key;}else if(rulesView&&active&&hasRemainingBattleAction(rulesView,seat,catalog))lastReady.current='';},[readyToEnd,room.code,rulesView,active,seat]);
  useLayoutEffect(()=>{
    const gesture=touchRef.current,held=dragRef.current??gesture?.drag;
    if(!held||!rulesView)return;
    if(!connected||!opponentReady||!planDrag(rulesView,seat,catalog,held.intent)){cancelActiveTouch();return;}
    held.revision=rulesView.revision;
  },[rulesView,connected,opponentReady,seat]);
  // Busy/playback may change without a new revision. Do not leave a ghost,
  // pointer capture or queued board edge-pan alive across input locking.

  useEffect(()=>{const listener=(e:KeyboardEvent)=>{if(e.key==='Escape'){setSelected(null);cancelActiveTouch();}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);},[]);
  const perform=(action:Action,keyboard=false)=>{actionFocus.current=keyboard&&s?{source:keyboardActionSource(action),trigger:document.activeElement,code:room.code,revision:s.revision}:null;setSelected(null);if(action.type==='endTurn')setHandOpen(false);clearDrag();send(action);};
  const copyRoom=async()=>{try{await navigator.clipboard.writeText(room.code);setRoomCopied(true);}catch{window.prompt('방 코드 복사',room.code);}};
  useLayoutEffect(()=>{
    if(!dragRef.current||!pointerPoint.current)return;
    const frame=requestAnimationFrame(()=>{const point=pointerPoint.current;if(point)pointAim(point.x,point.y);});
    return ()=>cancelAnimationFrame(frame);
  },[casting,drag,rulesView]);
  if(!s)return <section className="panel waiting waiting-arena"><span className="waiting-sigil"><Sigil kind="deck"/></span><p className="eyebrow">{room.ownedPvp?'ACCOUNT PVP':'PRIVATE MATCH'}</p><h2>{room.ownedPvp?'다른 유저를 기다리는 중':'친구를 기다리는 중'}</h2><strong className="room-code">{room.code}</strong><p>{room.ownedPvp?'상대가 참가하면 보유 카드 대전이 시작됩니다. 친구에게 계정 대전 코드를 공유할 수도 있습니다.':'친구에게 방 코드를 알려주세요. 참가하면 자동으로 대전이 시작됩니다.'}</p><div className="waiting-actions"><button onClick={copyRoom}>{roomCopied?'코드 복사됨':'방 코드 복사'}</button><button className="secondary" onClick={leave}>방 나가기</button></div></section>;
  const rules=rulesView??s;
  const applyIntent=(intent:Intent|null,keyboard=false)=>{if(!active||!intent)return;if(intent.action)perform(intent.action,keyboard);else{if(keyboard&&(intent.selection.kind==='card'||intent.selection.kind==='cardChoice'))focusRequest.current=intent.selection.kind;setSelected(old=>toggleActionSelection(old,intent.selection));}};
  const pendingPosition=selected?.kind==='card'||selected?.kind==='cardChoice'?selected.position:undefined;
  const boardPosition=Math.min(pendingPosition??position??publicBoardSize(rules.self),publicBoardSize(rules.self));
  const choosePosition=(i:number)=>{
    if(!active||pendingPosition!==undefined||!Number.isInteger(i)||i<0||i>publicBoardSize(s.self)||publicBoardSize(s.self)>=7)return;
    setPosition(i);setSelected(old=>repositionSelection(s,catalog,old,i));
    const row=arenaRef.current?.querySelector<HTMLElement>('.friendly-minions'),slot=row?.querySelector<HTMLElement>(`[data-drop-position="${i}"]`);
    if(row&&slot&&row.dataset.scrollable==='true'){
      const visible=row.getBoundingClientRect(),gap=slot.getBoundingClientRect();
      if(gap.left<visible.left+6)row.scrollLeft-=visible.left+6-gap.left;
      else if(gap.right>visible.right-6)row.scrollLeft+=gap.right-visible.right+6;
    }
  };
  const currentDrag=drag?.intent??null;
  const draggedCard=currentDrag?.kind==='card'?rules.self.hand.find(c=>c.instanceId===currentDrag.id):undefined;
  const dragManaCost=draggedCard?publicCardCost(rules,seat,catalog[draggedCard.cardId],catalog,draggedCard.costDiscount,draggedCard.zeroCostCopy):undefined;
  const draggedMinion=currentDrag?.kind==='card'&&catalog[s.self.hand.find(c=>c.instanceId===currentDrag.id)?.cardId??'']?.kind==='minion';
  const dragPlan=currentDrag?planDrag(rules,seat,catalog,currentDrag,boardPosition):null;
  const highlight=currentDrag?dragPlan?.selection??null:selected;
  const selectedCard=selectionCard(s,catalog,highlight);
  const legalTargets=active?targetsFor(rules,seat,catalog,highlight).filter(target=>target.kind==='hero'||!target.instanceId.startsWith('reservation:')):[];
  const targetKeys=(e:ReactKeyboardEvent<HTMLElement>)=>{
    if(!active||currentDrag||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!(e.target instanceof HTMLElement)||e.target.matches('input,select,textarea,[contenteditable="true"]'))return;
    // Nested emote/settings disclosures handle their own Escape. The arena's
    // capture handler runs before their bubble handlers: do not silently
    // cancel an unrelated selected card underneath an open settings panel.
    if(e.key==='Escape'&&e.target.closest('.battle-emote-menu[open],.dialogue-settings[open]'))return;
    if(selected&&e.key==='Escape'){
      if(selected.kind==='cardChoice'){e.preventDefault();e.stopPropagation();cancelCardChoice();return;}
      const key=selected.kind==='attack'?`minion:${selected.id}`:selected.kind==='heroAttack'?'hero':selected.kind==='power'?'power':`card:${selected.id}`;
      const source=[...arenaRef.current?.querySelectorAll<HTMLElement>('[data-action-source]')??[]].find(el=>el.dataset.actionSource===key);
      e.preventDefault();e.stopPropagation();setSelected(null);cancelActiveTouch();
      if(source)requestAnimationFrame(()=>{if(source.isConnected)source.focus();});
      return;
    }
    let controls:HTMLElement[]=[];
    if(selected&&legalTargets.length&&e.target.closest('.battle-card,.battle-minion,.hero-portrait,.hero-power'))controls=[...arenaRef.current?.querySelectorAll<HTMLElement>('.is-targeted[aria-disabled="false"]')??[]];
    else if(!selected&&e.target.matches('.battle-card,.battle-minion')){
      const row=e.target.closest('.battle-hand,.minion-row');if(!row)return;
      // Include disabled cards for inspection; navigation never activates them.
      controls=[...row.querySelectorAll<HTMLElement>('.battle-card,.battle-minion')];
    }
    const next=keyboardTargetIndex(e.key,controls.indexOf(e.target),controls.length);if(next===null)return;
    e.preventDefault();e.stopPropagation();controls[next].focus();
  };
  const stagedCard=!currentDrag&&selected?.kind==='card'&&selected.position!==undefined
    ?selectionCard(rules,catalog,selected):undefined;
  const stagedMinion=stagedCard?.kind==='minion'?stagedCard:undefined;
  const stagedSpell=!currentDrag&&selected?.kind==='card'&&(selected.choice!==undefined||selected.firstTarget!==undefined)&&selectedCard?.kind==='spell';
  const singleTargetSpell=selected?.kind==='card'&&selected.firstTarget&&selectedCard&&spellAllowsSingleTarget(selectedCard,selected.choice)?selected:undefined;
  const multiSelection=selected?.kind==='card'&&selected.selectedTargets?selected:undefined;
  const multiTargets=multiSelection?.selectedTargets??[];
  const multiLimit=selectedCard?.kind==='minion'?selectedCard.maxBattlecryTargets:undefined;
  const swapsAllies=selectedCard?.kind==='minion'&&selectedCard.multiBattlecryTargetRule==='friendlyMinion';
  const multiReady=!swapsAllies||multiTargets.length===(legalTargets.length>=2?2:0);
  const freezesMinions=selectedCard?.kind==='minion'&&selectedCard.multiBattlecryTargetRule==='enemyMinion';
  const finishMultiSelection=(keyboard=false)=>{
    if(multiSelection&&multiReady)perform({type:'playCard',instanceId:multiSelection.id,position:multiSelection.position,targets:multiTargets},keyboard);
  };
  const chosenForBattlecry=(target:Target)=>multiTargets.some(chosen=>sameTarget(chosen,target))||!!singleTargetSpell?.firstTarget&&sameTarget(singleTargetSpell.firstTarget,target);
  const stagedAim=!!stagedMinion||stagedSpell;
  const cardTargeting=selected?.kind==='card'||selected?.kind==='cardChoice';
  const handObscured=currentDrag?.kind==='card'||cardTargeting||(ownChoiceOpen&&choiceKind==='scry');
  const attackTargeting=highlight?.kind==='attack'||highlight?.kind==='heroAttack';
  const tauntBlocking=attackTargeting&&rules.opponent.board.some(unit=>unit.keywords?.includes('taunt')&&legalTargets.some(target=>target.kind==='minion'&&target.instanceId===unit.instanceId));
  const aimSource=highlight?.kind==='attack'?`minion:${highlight.id}`:highlight?.kind==='card'?(stagedMinion?'battlecry':stagedSpell?'chosen-spell':`card:${highlight.id}`):highlight?.kind==='heroAttack'?'hero':highlight?.kind==='power'?'power':null;
  const targetSpellDrag=currentDrag?.kind==='card'&&dragPlan?.selection?.kind==='card'&&selectionCard(rules,catalog,dragPlan.selection)?.kind==='spell';
  const stagedTargetAt=(x:number,y:number)=>{
    const hit=document.elementFromPoint(x,y);
    if(!hit?.closest('.arena-field')||hit.closest('.own-hand,.hidden-hand,.battlecry-anchor,.chosen-spell-anchor'))return;
    const exact=hit.closest<HTMLElement>('.battle-minion,.hero-portrait');
    if(exact){
      const target:Target=exact.dataset.previewMinion?{kind:'minion',instanceId:exact.dataset.previewMinion}
        :{kind:'hero',player:exact.closest('.enemy-hero-zone')?enemy:seat};
      return canTarget(target)?target:undefined;
    }
    const units=arenaRef.current?.querySelectorAll<HTMLElement>('.arena-field .battle-minion,.arena-field .hero-portrait');
    return nearestTouchTarget(x,y,[...units??[]].map(unit=>{
      const target:Target=unit.dataset.previewMinion
        ?{kind:'minion',instanceId:unit.dataset.previewMinion}
        :{kind:'hero',player:unit.closest('.enemy-hero-zone')?enemy:seat};
      const {left,right,top,bottom}=unit.getBoundingClientRect();
      return {target,legal:canTarget(target),left,right,top,bottom};
    }));
  };
  const coinGain=(side:PlayerId)=>{
    if(cue?.animation.kind!=='coin'||cue.animation.actor!==side)return 0;
    const key=side===seat?'self':'opponent';
    return s[key].mana-(cue.before.state?.[key].mana??s[key].mana);
  };
  const ownCoin=coinGain(seat),enemyCoin=coinGain(enemy);
  const aimVisible=!!aimSource&&legalTargets.length>0&&(!targetSpellDrag||casting);
  const hideAim=()=>aimRef.current?.setAttribute('visibility','hidden');
  const pointAim=(x:number,y:number)=>{
    const arena=arenaRef.current,line=aimRef.current;if(!arena||!line||!aimVisible)return;
    const source=castRef.current?arena.querySelector('.self-hero-zone .hero-portrait'):aimSource==='hero'&&isPirateRangedWeapon(rules.self.weapon?.cardId)?arena.querySelector('.self-hero-zone .weapon-slot'):[...arena.querySelectorAll<HTMLElement>('[data-action-source]')].find(el=>el.dataset.actionSource===aimSource);if(!source){hideAim();return;}
    const bounds=arena.getBoundingClientRect(),from=source.getBoundingClientRect();
    if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom){hideAim();return;}
    line.setAttribute('x1',String(from.left+from.width/2-bounds.left));line.setAttribute('y1',String(from.top+(castRef.current?0:from.height/2)-bounds.top));line.setAttribute('x2',String(x-bounds.left));line.setAttribute('y2',String(y-bounds.top));line.setAttribute('visibility','visible');
  };
  const dragPointer=(x:number,y:number,d:DragState)=>{
    pointerPoint.current={x,y};
    const arena=arenaRef.current;
    applyDragPosition(dragGhostRef.current,pointerPoint.current,'--touch-x','--touch-y');
    const card=d.intent.kind==='card'?selectionCard(rules,catalog,{kind:'held',id:d.intent.id}):undefined;
    const boundary=arena?.querySelector('.friendly-board')?.getBoundingClientRect().bottom;
    const anchor=arena?.querySelector('.self-hero-zone .hero-portrait')?.getBoundingClientRect();
    if(arena&&anchor){
      const parent=arena.getBoundingClientRect();
      castPoint.current={x:anchor.left+anchor.width/2-parent.left,y:anchor.top-parent.top};
      applyDragPosition(castAnchorRef.current,castPoint.current,'--cast-x','--cast-top');
    }
    if(card?.kind==='spell'&&planDrag(rules,seat,catalog,d.intent)?.selection?.kind==='card'&&boundary!==undefined){
      const next=castRef.current?y<Math.max(boundary+12,(anchor?.bottom??0)+4):y<boundary-12;
      if(next!==castRef.current){castRef.current=next;setCasting(next);}
    }
    pointAim(x,y);
  };
  const reservationBadge=(type:'playCard'|'attack',id:string)=>{
    const index=reservations.findIndex(action=>type==='playCard'?action.type==='playCard'&&action.instanceId===id:action.type==='attack'&&action.attackerId===id);
    return index<0?null:<span className="intent-badge" aria-label={`예약 ${index+1}번`}>{index+1}</span>;
  };
  const canTarget=(target:Target)=>legalTargets.some(t=>sameTarget(t,target));
  const canAttack=(id?:string)=>active&&!!planAttack(rules,seat,catalog,id);
  const power=active?planPower(rules,seat,catalog):null;
  const powerReason=heroPowerReason(rules.self)??(active&&!power?'선택할 수 있는 대상이 없습니다.':undefined);
  const choiceCard=selected?.kind==='cardChoice'?selectionCard(s,catalog,selected):undefined;
  const enemyLabel=opponentName??(room.mode==='bot'?'AI':'상대');
  const handReady=(id:string)=>active&&!!planCard(rules,seat,catalog,id,boardPosition);
  const choose=(target:Target,keyboard=false)=>applyIntent(targetIntent(rules,seat,catalog,selected,target),keyboard);
  const beginDrag=(event:DragEvent<HTMLButtonElement>,intent:DragIntent)=>{
    if(stagedAim||!active||!planDrag(rules,seat,catalog,intent,boardPosition)){event.preventDefault();return;}
    event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain','card-duel-action');
    const next={intent,revision:rules.revision};dragRef.current=next;setDrag(next);setSelected(null);setDropNotice('');
    if(intent.kind==='card'){
      const image=document.createElement('canvas');image.width=image.height=1;
      event.dataTransfer.setDragImage(image,0,0);
      dragGrip.current={x:event.clientX,y:event.clientY};
      setTouchGhost(intent.id);
      dragPointer(event.clientX,event.clientY,next);
    }
  };
  const touchDown=(e:PointerEvent<HTMLDivElement>)=>{
    if(stagedAim&&e.isPrimary&&e.button===0&&e.target instanceof Element&&e.target.closest('.battlecry-anchor,.chosen-spell-anchor')){
      aimPress.current=e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointAim(e.clientX,e.clientY);
      e.preventDefault();
      return;
    }
    // A physical new press is independent from the previous drag/scroll's
    // synthetic click. Do not make the user wait 250 ms to tap again.
    if(e.isPrimary){suppressClick.current=0;cancelledPointer.current=null;setDropNotice('');}
    if(e.isPrimary)stagedPress.current=null;
    if(stagedAim&&active&&selected&&e.isPrimary&&e.pointerType==='touch'&&e.target instanceof Element&&e.target.closest('.battle-minion,.hero-portrait')){
      const target=stagedTargetAt(e.clientX,e.clientY);
      if(target)stagedPress.current={id:e.pointerId,x:e.clientX,y:e.clientY,target,selection:selected};
      return;
    }
    if(stagedAim||!active||e.pointerType==='mouse'||!e.isPrimary||!(e.target instanceof Element))return;
    const source=e.target.closest<HTMLElement>('[data-action-source]'),intent=intentFromSource(source?.dataset.actionSource);
    if(!intent||!planDrag(rules,seat,catalog,intent,boardPosition))return;
    const handToggle=intent.kind==='card'?source?.closest('.own-hand')?.querySelector('.folded-hand'):null;
    const allowHandPan=!handToggle||getComputedStyle(handToggle).display==='none';
    touchRef.current={pointerId:e.pointerId,originX:e.clientX,originY:e.clientY,drag:{intent,revision:rules.revision},phase:'pending',allowHandPan,canPanBoard:intent.kind==='attack'&&source?.closest<HTMLElement>('.friendly-minions')?.dataset.scrollable==='true'};
  };
  const pointerSlotAt=(hit:Element|null,x:number,intent:DragIntent):number|undefined=>{
    if(intent.kind!=='card'||catalog[s.self.hand.find(c=>c.instanceId===intent.id)?.cardId??'']?.kind!=='minion')return undefined;
    if(!hit?.closest('.friendly-board,.enemy-board,.battle-divider'))return undefined;
    const board=arenaRef.current?.querySelector('.friendly-board');if(!board)return undefined;
    const row=board.querySelector('.friendly-minions');if(!row)return undefined;
    const bounds=row.getBoundingClientRect(),outer=board.getBoundingClientRect();
    const visible={left:Math.max(0,bounds.left,outer.left),right:Math.min(document.documentElement.clientWidth,bounds.right,outer.right)};
    const nearest=nearestVisibleBoardSlot(x,visible,[...row.querySelectorAll<HTMLElement>('[data-drop-position]:not(:disabled)')].map(el=>{
      const rect=el.getBoundingClientRect();return {position:Number(el.dataset.dropPosition),left:rect.left,right:rect.right};
    }));
    if(nearest===undefined)return undefined;
    const right=publicBoardSlots(s.self)[nearest];
    const projectedIndex=right?publicBoardSlots(rules.self).findIndex(unit=>'slot' in right?'slot' in unit&&unit.id===right.id:'instanceId' in unit&&unit.instanceId===right.instanceId):-1;
    return projectedIndex>=0?projectedIndex:Math.min(nearest,publicBoardSize(rules.self));
  };
  const pointerDescription=(hit:Element|null,x:number,intent:DragIntent,plan:Intent|null,touchY?:number):TouchHit=>{
    const minionId=hit?.closest<HTMLElement>('[data-preview-minion]')?.dataset.previewMinion,hero=hit?.closest('.hero-portrait')?(hit.closest('.enemy-hero-zone')?'enemy':'self'):undefined,slot=pointerSlotAt(hit,x,intent);
    const description:TouchHit={minionId,hero,slot,ownBoard:!!hit?.closest('.friendly-board'),enemyBoard:!!hit?.closest('.enemy-board,.battle-divider'),field:!!hit?.closest('.arena-field'),hand:!!hit?.closest('.own-hand,.hidden-hand'),control:!!hit?.closest('button,input,select,textarea,summary,[role="button"]')&&!minionId&&!hero&&slot===undefined};
    // Only physical touch drags of attacks/targeted spells get a small
    // tolerance. Native mouse drops, exact targets, controls and minion
    // insertion retain their original semantics.
    const card=intent.kind==='card'?catalog[s.self.hand.find(c=>c.instanceId===intent.id)?.cardId??'']:undefined;
    if(touchY===undefined||!description.field||description.hand||description.control||minionId||hero||slot!==undefined||intent.kind==='card'&&card?.kind!=='spell')return description;
    const legal=targetsFor(rules,seat,catalog,plan?.selection??null),field=hit?.closest('.arena-field');
    if(!legal.length||!field)return description;
    const fieldRect=field.getBoundingClientRect(),target=nearestTouchTarget(x,touchY,[...field.querySelectorAll<HTMLElement>('.battle-minion,.hero-portrait')].flatMap(el=>{
      const id=el.dataset.previewMinion,zone=el.closest('.minion-row,.hero-zone');if(!zone)return [];
      const target:Target=id?{kind:'minion',instanceId:id}:{kind:'hero',player:el.closest('.enemy-hero-zone')?enemy:seat};
      const rect=el.getBoundingClientRect(),clip=zone.getBoundingClientRect();
      return [{target,legal:legal.some(t=>sameTarget(t,target)),left:Math.max(0,rect.left,clip.left,fieldRect.left),right:Math.min(document.documentElement.clientWidth,rect.right,clip.right,fieldRect.right),top:Math.max(0,rect.top,clip.top,fieldRect.top),bottom:Math.min(document.documentElement.clientHeight,rect.bottom,clip.bottom,fieldRect.bottom)}];
    }));
    return target?.kind==='minion'?{...description,minionId:target.instanceId}:target?.kind==='hero'?{...description,hero:target.player===seat?'self':'enemy'}:description;
  };
  const pointerPlan=(hit:Element|null,x:number,y:number,d:DragState,touch=false)=>{
    const plan=planDrag(rules,seat,catalog,d.intent,boardPosition);
    const description=pointerDescription(hit,x,d.intent,plan,touch?y:undefined);
    const grip=dragGrip.current;
    // Once the overlay hides, the original grip may be above a legal board
    // location. Returning to that grip still cancels the play.
    if(compactHand&&grip){
      if(Math.hypot(x-grip.x,y-grip.y)<=14)description.hand=true;
      else if(!description.hero&&hit?.closest('.self-hero-zone')){
        const panel=handRef.current?.getBoundingClientRect();
        if(panel&&x>=panel.left&&x<=panel.right)description.hand=true;
      }
    }
    const spell=plan?.selection?.kind==='card'&&selectionCard(rules,catalog,plan.selection)?.kind==='spell';
    const result=spell&&!castRef.current
      ?{intent:null,feedback:'cancel' as const}
      :pointerDrop(rules,seat,catalog,d,description,boardPosition);
    const action=result.intent?.action,selection=result.intent?.selection;
    const target=action&&'target' in action?action.target:selection?.kind==='card'?selection.firstTarget:undefined;
    return {...result,target,slot:result.intent?description.slot:undefined};
  };
  const updatePointerFeedback=(hit:Element|null,x:number,y:number,d:DragState,touch=false)=>{const plan=pointerPlan(hit,x,y,d,touch);setTouchSlot(plan.slot);setDropTarget(old=>old&&plan.target&&sameTarget(old,plan.target)?old:plan.target);setDropFeedback(plan.feedback);return plan;};
  const edgeDelta=(row:HTMLElement,x:number,y:number,elapsed=16)=>{
    if(row.dataset.scrollable!=='true')return 0;
    const rect=row.getBoundingClientRect();if(y<Math.max(0,rect.top)||y>Math.min(document.documentElement.clientHeight,rect.bottom))return 0;
    return boardEdgePanDelta(x,Math.max(0,rect.left),Math.min(document.documentElement.clientWidth,rect.right),row.scrollLeft,row.scrollWidth-row.clientWidth,elapsed);
  };
  const queueEdgePan=(x:number,y:number,d:DragState,hit:Element|null)=>{
    const intent=d.intent,card=intent.kind==='card'?catalog[s.self.hand.find(c=>c.instanceId===intent.id)?.cardId??'']:undefined;
    const row=card?.kind==='minion'?hit?.closest<HTMLElement>('.friendly-minions'):undefined;
    const direction=row?Math.sign(edgeDelta(row,x,y)):0;if(!row||!direction){stopEdgePan();return;}
    const live=edgePanRef.current;
    if(live&&live.row===row&&live.drag===d&&live.direction===direction){live.x=x;live.y=y;live.refresh=()=>updatePointerFeedback(document.elementFromPoint(live.x,live.y),live.x,live.y,d,true);return;}
    stopEdgePan();const now=performance.now(),session={frame:0,row,drag:d,x,y,direction,started:now,last:now,refresh:()=>{}};
    session.refresh=()=>updatePointerFeedback(document.elementFromPoint(session.x,session.y),session.x,session.y,d,true);
    const tick=(time:number)=>{
      if(edgePanRef.current!==session)return;
      if(dragRef.current!==d||document.hidden||!row.isConnected){stopEdgePan();return;}
      const step=edgeDelta(row,session.x,session.y,Math.max(1,time-session.last));session.last=time;
      if(!step||Math.sign(step)!==session.direction){stopEdgePan();return;}
      if(time-session.started>=140){const before=row.scrollLeft;row.scrollLeft+=step;if(row.scrollLeft===before){stopEdgePan();return;}session.refresh();}
      session.frame=requestAnimationFrame(tick);
    };
    edgePanRef.current=session;session.frame=requestAnimationFrame(tick);
  };
  const nativeDragOver=(e:DragEvent<HTMLDivElement>)=>{const d=dragRef.current;if(!d||!active)return;dragPointer(e.clientX,e.clientY,d);const plan=updatePointerFeedback(document.elementFromPoint(e.clientX,e.clientY),e.clientX,e.clientY,d);if(plan.intent){e.preventDefault();e.dataTransfer.dropEffect='move';}else e.dataTransfer.dropEffect='none';};
  const nativeDrop=(e:DragEvent<HTMLDivElement>)=>{const d=dragRef.current;if(!d||!active)return;e.preventDefault();e.stopPropagation();const plan=pointerPlan(document.elementFromPoint(e.clientX,e.clientY),e.clientX,e.clientY,d);clearDrag();if(plan.intent)applyIntent(plan.intent);else setDropNotice(dropFeedbackText(plan.feedback));};
  const nativeDragEnd=()=>{const unfinished=!!dragRef.current;clearDrag();if(unfinished&&active)setDropNotice('드래그 취소 · 카드와 마나는 그대로 유지됩니다.');};
  const touchMove=(e:PointerEvent<HTMLDivElement>)=>{
    pointAim(e.clientX,e.clientY);
    if(stagedPress.current?.id===e.pointerId&&Math.hypot(e.clientX-stagedPress.current.x,e.clientY-stagedPress.current.y)>12){stagedPress.current=null;suppressClick.current=Date.now()+250;}
    if(aimPress.current===e.pointerId){setDropTarget(stagedTargetAt(e.clientX,e.clientY));return;}
    const g=touchRef.current;if(!g||g.pointerId!==e.pointerId)return;
    const next=advanceGesture(g,e.clientX,e.clientY,rules.revision);if(!next||!planDrag(rules,seat,catalog,g.drag.intent)){cancelActiveTouch();return;}touchRef.current=next;
    if(next.phase!=='dragging')return;
    if(g.phase!=='dragging'){
      try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
      setSelected(null);setDrag(next.drag);dragRef.current=next.drag;
      if(next.drag.intent.kind==='card'){
        dragGrip.current={x:g.originX,y:g.originY};
        setTouchGhost(next.drag.intent.id);
      }
    }
    dragPointer(e.clientX,e.clientY,next.drag);
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    updatePointerFeedback(hit,e.clientX,e.clientY,next.drag,true);
    queueEdgePan(e.clientX,e.clientY,next.drag,hit);
    e.preventDefault();
  };
  const returnTouchCard=(arena:HTMLDivElement,intent:DragIntent)=>{
    if(compactHand||intent.kind!=='card'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const ghost=arena.querySelector('.touch-drag-ghost')?.getBoundingClientRect();
    const card=arena.querySelector<HTMLElement>(`[data-action-source="card:${CSS.escape(intent.id)}"]`);
    if(!ghost||!card)return;
    requestAnimationFrame(()=>{
      if(!card.isConnected||dragRef.current)return;
      const home=card.getBoundingClientRect();
      const x=ghost.left+ghost.width/2-home.left-home.width/2,y=ghost.top+ghost.height/2-home.top-home.height/2;
      card.animate([{translate:`${x}px ${y}px`},{translate:'0 0'}],{duration:160,easing:'ease-out'});
    });
  };
  const touchUp=(e:PointerEvent<HTMLDivElement>)=>{
    const press=stagedPress.current;
    if(press?.id===e.pointerId){
      stagedPress.current=null;
      const target=stagedTargetAt(e.clientX,e.clientY);
      if(stagedAim&&active&&selected===press.selection&&target&&sameTarget(target,press.target)&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<=12){
        suppressClick.current=Date.now()+300;choose(target);e.preventDefault();return;
      }
      suppressClick.current=Date.now()+300;e.preventDefault();return;
    }
    if(aimPress.current===e.pointerId){
      aimPress.current=null;
      const target=stagedTargetAt(e.clientX,e.clientY);
      setDropTarget(undefined);
      if(target)choose(target);
      else {setSelected(null);hideAim();}
      suppressClick.current=Date.now()+250;
      e.preventDefault();
      return;
    }
    if(cancelledPointer.current===e.pointerId){cancelledPointer.current=null;suppressClick.current=Date.now()+250;return;}
    const g=touchRef.current;if(!g||g.pointerId!==e.pointerId)return;
    const outcome=finishGesture(g,rules.revision,active);touchRef.current=null;
    if(outcome==='tap')return;
    suppressClick.current=Date.now()+250;
    if(outcome==='cancel'){clearDrag();return;}
    try{e.currentTarget.releasePointerCapture(e.pointerId);}catch{}
    const plan=pointerPlan(document.elementFromPoint(e.clientX,e.clientY),e.clientX,e.clientY,g.drag,true);
    if(!plan.intent)returnTouchCard(e.currentTarget,g.drag.intent);
    clearDrag();if(plan.intent)applyIntent(plan.intent);else setDropNotice(dropFeedbackText(plan.feedback));e.preventDefault();
  };
  const stopTouch=(e:PointerEvent<HTMLDivElement>)=>{if(stagedPress.current?.id===e.pointerId){stagedPress.current=null;suppressClick.current=Date.now()+300;}if(aimPress.current===e.pointerId){aimPress.current=null;setDropTarget(undefined);setSelected(null);hideAim();return;}if(isCaptureHandoff(e.type,e.target!==e.currentTarget,e.currentTarget.hasPointerCapture(e.pointerId)))return;if(cancelledPointer.current===e.pointerId||touchRef.current?.pointerId===e.pointerId){cancelledPointer.current=e.type==='lostpointercapture'?e.pointerId:null;suppressClick.current=Date.now()+250;clearDrag();}};
  const guardClick=(e:MouseEvent<HTMLDivElement>)=>{
    if(Date.now()<suppressClick.current&&!independentActivation(e.nativeEvent)){e.preventDefault();e.stopPropagation();return;}
    if(!(e.target instanceof Element))return;
    if((stagedAim||compactHand&&cardTargeting)&&!e.target.closest('.battle-minion,.hero-portrait,.battlecry-anchor,.chosen-spell-anchor,.choice-window,.multi-battlecry-controls')){
      setSelected(null);
      return;
    }
    if(handOpen&&!stagedAim&&e.target.closest('.arena-field')&&!e.target.closest('button,.own-hand,.hero-zone')){
      setSelected(null);setHandOpen(false);
    }
  };
  const label=s.phase==='finished'?(s.winner===null?'무승부':s.winner===seat?'승리!':'패배'):s.phase==='mulligan'?'시작 카드 선택':s.activePlayer===seat?'내 턴':room.mode==='bot'?'AI 턴':'상대 턴';
  const dropRow=currentDrag&&dropTarget?targetPickerRows(s,seat,[dropTarget])[0]:undefined;
  const dropLabel=dropRow?targetRowText(dropRow,catalog,classicNames).compact:undefined;
  const turnLabel=s.phase==='finished'?'대전 종료':label;
  const handHint=active?'드래그하여 사용':s.phase==='finished'?'대전 종료':!connected||!opponentReady?'연결 대기':playing?'연출 재생 중':busy?'행동 처리 중':s.choicePending?(s.self.pendingChoice?'카드 선택 중':`${turnLabel} · 카드 선택 중`):turnLabel;
  const result=s.winner===null?'무승부':s.winner===seat?'대전 승리':'대전 패배';
  const resultReason=s.reason==='fatigue'?'탈진':s.reason==='turnLimit'?'최대 턴 도달':s.reason==='concede'?'항복':'영웅 체력 소진';
  const pauseMessage=`상대 재접속 대기${reconnectLeft===null?'':` · ${Math.floor(reconnectLeft/60)}분 ${reconnectLeft%60}초`}`;
  const firstTarget=selected?.kind==='card'?selected.firstTarget:undefined;
  const finishSingleTargetSpell=(keyboard=false)=>{
    if(singleTargetSpell)perform({type:'playCard',instanceId:singleTargetSpell.id,target:singleTargetSpell.firstTarget,choice:singleTargetSpell.choice},keyboard);
  };
  const cancelSingleTargetSpell=()=>setSelected(null);
  const targetStatus=multiSelection?(swapsAllies?'능력치를 교환할 아군 하수인 둘을 선택하세요.':freezesMinions?'빙결시킬 서로 다른 적 하수인을 최대 둘까지 선택하세요.':'포박할 적 캐릭터를 최대 셋까지 선택하세요.'):singleTargetSpell?'다른 적 하수인을 선택하거나 한 대상에게 발사하세요.':firstTarget&&legalTargets.length===0
    ? '두 번째 대상을 선택할 수 없습니다. 카드를 다시 선택하세요.'
    : firstTarget?'두 번째 적 하수인을 선택하세요.':'';
  const status=s.phase==='finished'?'대전 종료':!connected?'서버 재연결 대기':!opponentReady?'상대 재접속 대기 중':playing?'전투 연출 재생 중':busy?'행동 처리 중':s.choicePending?(s.self.pendingChoice?'덱 카드 선택 중':`${turnLabel} · 덱 카드 선택 중`):currentDrag&&dropFeedback?(tauntBlocking&&dropFeedback==='invalid'?'도발 하수인을 먼저 공격해야 합니다.':dropFeedbackText(dropFeedback,touchSlot,dropLabel)):dropNotice?dropNotice:choiceCard?'카드 효과를 선택하세요.'+(pendingPosition===undefined?'':` · 배치 ${boardPosition+1}번`):currentDrag?.kind==='card'&&highlight?.kind==='cardChoice'?'전장에 놓은 뒤 카드 효과를 선택하세요.':stagedMinion&&!multiSelection?'소환할 하수인에서 효과 대상으로 화살표를 끌어 놓으세요.':highlight?.kind==='attack'||highlight?.kind==='heroAttack'?`공격 대상 ${legalTargets.length}개 · 강조된 대상 선택`:targetStatus?targetStatus:highlight?`선택할 대상 ${legalTargets.length}개${pendingPosition===undefined?'':` · 배치 ${boardPosition+1}번`} · 강조된 대상 선택`:currentDrag?.kind==='card'?'내 전장 또는 유효한 대상에 카드를 놓으세요.':active?'초록색으로 빛나는 카드와 하수인을 사용할 수 있습니다.':'상대방의 행동을 기다리는 중';
  const confirmConcede=()=>{
    if(!window.confirm('항복하시겠습니까?'))return;
    closeSettings();
    perform({type:'concede'});
  };
  const ownHeroTarget:Target={kind:'hero',player:seat},enemyHeroTarget:Target={kind:'hero',player:enemy};
  const mulliganInspectable=s.self.hand.find(c=>c.instanceId===mulliganInspectId)??s.self.hand[0];
  const tier=room.ranked??room.developerTest;
  const homeControl=compactUi&&presentingResult&&!settingsOpen&&!ownChoiceOpen&&!inspectedOverlay
    ? <button className="compact-home-trigger secondary" type="button" aria-label="홈으로 돌아가기" disabled={busy||shattering} onClick={leave}>⌂</button>
    : null;
  const title=<>
    <div className={`duel-title${compactUi?' compact-title':''}`} inert={ownChoiceOpen||!!inspectedOverlay}>
      <button className="compact-settings-trigger secondary" type="button" aria-label="전투 설정"
        aria-haspopup="dialog" aria-expanded={settingsOpen} {...touchBattleControl(openSettings,false,true)} onClick={openSettings}>⚙</button>
      {tutorialToolbar}
      <div className="duel-summary">
        <p className="eyebrow">{tier?`${room.developerTest?.experiment?'실험 AI · ':room.developerTest?'AI 테스트 · ':''}${rankInfo(tier.rank).name} · 랭크 AI ${tier.intelligence}단계`:room.mode==='bot'?`${room.developerFree?'AI 테스트 자유 대전':'AI 대전'} · ${room.botDifficulty??3}단계 ${BOT_DIFFICULTY_NAMES[room.botDifficulty??3]}`:room.ownedPvp?'계정 PvP':`ROOM ${room.code}`} · TURN {s.turn}</p>
        <h2>{label}</h2>
      </div>
    </div>
    <dialog className="battle-settings-dialog" ref={settingsRef} aria-labelledby="battle-settings-title" onClose={()=>setSettingsOpen(false)}>
      <header className="battle-settings-header">
        <h2 id="battle-settings-title">설정</h2>
        {autoSaved!==undefined&&<small role="status" aria-atomic="true" className={`save-indicator ${savePending?'warn':autoSaved?'good':'warn'}`}>
          {savePending?'저장 확인 중…':autoSaved?'자동 저장됨':saveRetryable?'저장 오류 · 재시도 가능':'자동 저장 사용 불가'}
        </small>}
        <button type="button" className="settings-primary" ref={continueSettingsRef} autoFocus onClick={closeSettings}>게임 계속하기</button>
      </header>
      <DialogueSettings hero={s.self.heroClass} mode={captionMode} onMode={changeCaptionMode} disabled={playing}
        displayControls={fullscreenMenu&&settingsOpen&&<div className="battle-settings-display" ref={fullscreenMenu}/>}
        management={<section className="battle-setting-group battle-settings-management" aria-label="게임 관리">
        <h3>게임 관리</h3>
        <div>
          {onRetrySave&&saveRetryable&&<button type="button" className="secondary retry-save" disabled={busy} onClick={onRetrySave}>저장 다시 시도</button>}
          {onPause&&(s.phase!=='finished'||saveRetryable)&&<button type="button" className="settings-primary pause-save" disabled={busy} onClick={onPause}>
            {saveRetryable?'저장 재시도 후 나가기':'저장 후 나가기'}
          </button>}
          {!onPause&&<button type="button" className="secondary" disabled={busy} onClick={leave}>나가기</button>}
          {s.phase!=='finished'&&<button className="secondary danger" type="button" disabled={!connected||busy} onClick={confirmConcede}>항복하기</button>}
        </div>
      </section>}/>
    </dialog>
  </>;
  const inspectDialog=inspectedOverlay&&!ownChoiceOpen&&<div className="board-inspect-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget)closeBoardInspector();}}>
      <section className="board-inspect-dialog" role="dialog" aria-modal="true" aria-label="카드 상세" onKeyDownCapture={e=>{
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeBoardInspector();}
        else if(e.key==='Tab'){e.preventDefault();inspectCloseRef.current?.focus();}
      }}>
        <button type="button" className="board-inspect-close secondary" ref={inspectCloseRef} onClick={closeBoardInspector}>카드 설명 닫기 <kbd>Esc</kbd></button>
        <BattleCardComparison item={inspectedOverlay} catalog={catalog} showKeywordHelp/>
      </section>
    </div>;
  const boardArt=prairieStageId ? prairieBoardArt(prairieStageId) : undefined;
  const prairieSurface={
    'data-prairie-board':boardArt ? prairieStageId : undefined,
    'data-regional-board':regionalScenery?.id,
    style:boardArt ? {
      '--prairie-board-image': `url("${boardArt}")`,
      '--prairie-landscape': `url("${dawnLandscape(prairieStageId).picture?.desktop??''}")`,
    } as React.CSSProperties : regionalScenery ? {'--regional-landscape':`url("${regionalScenery.landscape}")`,'--regional-board':`url("${regionalScenery.board}")`} as React.CSSProperties : undefined,
  };
  const tableDecor=regionalScenery ? <div className="regional-battle-scenery" aria-hidden="true"/> : boardArt ? <div className="prairie-battle-scenery" aria-hidden="true"/> : tutorialControls ? <div className="training-yard-scenery" aria-hidden="true"/> : arenaBattle ? <div className="tournament-scenery" aria-hidden="true"/> : <TableDecor/>;
  if(s.phase==='mulligan'&&preMulligan)return <section {...prairieSurface} className="battle duel-screen phase-mulligan preview-compact regional-intro-board">
    {title}{homeControl}<div className="mulligan-arena classic-mulligan">{tableDecor}{preMulligan}</div>
  </section>;
  if(s.phase==='mulligan'||exchange)return <section {...prairieSurface} className={`battle duel-screen phase-mulligan${compactUi?' preview-compact':''}`} data-dawn-region={dawnRegion} data-tournament={arenaBattle||undefined}>{title}{homeControl}<div className="mulligan-arena classic-mulligan" ref={exchangeArena} inert={!!inspectedOverlay}>{tableDecor}<div className="mulligan-deck"><DeckPile player={s.self} label="내"/></div><div className="mulligan-opponent"><HiddenHand count={s.opponent.handCount} traces={s.opponent.handDrawTraces}/><HeroPortrait suppressImmune={cue?.animation.ranged&&cue.animation.actor===enemy} player={s.opponent} instructor={tutorialControls} portrait={opponentPortraitId?catalog[opponentPortraitId]:undefined} label={enemyLabel}/></div><div className="mulligan-heading"><span className="mulligan-order">{s.firstPlayer===seat?'선공':'후공'}</span><h3>첫 손패를 선택하세요</h3><p>{!opponentReady?pauseMessage:s.self.mulliganDone?'상대의 선택을 기다리는 중입니다.':'바꾸고 싶은 카드를 클릭한 후 확정하세요.'}</p>{!compactUi&&mulliganInspectable&&<div className="mulligan-inspection-controls"><label>설명할 카드<select aria-label="설명을 확인할 첫 손패 카드" value={mulliganInspectable.instanceId} onChange={e=>setMulliganInspectId(e.target.value)}>{s.self.hand.map(c=><option key={c.instanceId} value={c.instanceId}>{displayCardName(catalog[c.cardId],classicNames)}</option>)}</select></label><button type="button" className="secondary mulligan-inspection-open" onClick={()=>inspectBoardMinion({card:catalog[mulliganInspectable.cardId],cost:publicCardCost(s,seat,catalog[mulliganInspectable.cardId],catalog,mulliganInspectable.costDiscount,mulliganInspectable.zeroCostCopy)})}>카드 설명 확대</button></div>}</div><div className="mulligan-cards" data-exchange={exchange?(showExchangeFaces?'reveal':'return'):undefined}>
    {(exchange?mulliganSlots(exchange.before.self.hand,showExchangeFaces?s.self.hand:exchange.before.self.hand,exchange.marked):s.self.hand.map(card=>({key:card.instanceId,card,swapping:false}))).map(({key,card:c,swapping},index)=><div key={key} className="mulligan-card-frame" data-replaced={swapping||undefined} style={{'--exchange-delay':`${index*130}ms`} as React.CSSProperties}>
      <BattleCard card={catalog[c.cardId]} mulligan selected={!exchange&&replace.includes(c.instanceId)} enabled={!exchange&&!s.self.mulliganDone&&connected&&opponentReady&&!busy} onClick={()=>{setMulliganInspectId(c.instanceId);setReplace(old=>old.includes(c.instanceId)?old.filter(x=>x!==c.instanceId):[...old,c.instanceId]);}}/>
      {swapping&&showExchangeFaces&&<span className="mulligan-card-back" aria-hidden="true"><Sigil kind="deck"/></span>}
    </div>)}
    </div><button className="mulligan-confirm" disabled={!!exchange||s.self.mulliganDone||busy||!connected||!opponentReady} onClick={e=>{
      if(exchange||busy||s.self.mulliganDone)return;
      if(replace.length&&room.animationSpeed!=='instant'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)setExchange({before:s,marked:replace});
      perform({type:'mulligan',replace},e.detail===0);
    }}>확정 ({replace.length}장 교체)</button><div className="mulligan-self"><HeroPortrait player={s.self} label="나" mastery={mastery}/></div></div>{inspectDialog}</section>;
  return <section {...prairieSurface}
    data-dragging={!!currentDrag||undefined} data-casting={casting||undefined} data-card-drop={!!draggedMinion||!!currentDrag&&currentDrag.kind==='card'&&!!dragPlan?.action||undefined} data-animation-speed={room.animationSpeed??"normal"} data-dawn-region={dawnRegion} data-tournament={arenaBattle||undefined} className={`battle duel-screen phase-${s.phase}${compactUi?' preview-compact':''}${active?' my-turn':''}${currentDrag?' is-dragging':''}${highlight?' has-selection':''}${playing?' is-playing-fx':''}${room.animation?.revision===s.revision?' has-fx-revision':''}`}>
    {title}{homeControl}
    <div className="arena-message" inert={ownChoiceOpen||!!inspectedOverlay} ref={messageRef} onKeyDownCapture={targetKeys} data-drop-feedback={currentDrag?dropFeedback??undefined:dropNotice?'notice':undefined}><span className={`turn-lamp${active?' live':''}`}/><span role="status" aria-live={currentDrag?"off":"polite"}>{status}{intentNotice&&<small> · {intentNotice}</small>}{selected&&!currentDrag&&legalTargets.length>0&&<small className="target-key-hint"> · 방향키/Enter</small>}</span>{pending>0&&<button className="secondary" type="button" onClick={cancelPending} aria-label={`예약 ${pending}개 취소`}>예약 {pending} · 취소</button>}{connected&&!opponentReady&&reconnectLeft!==null&&<small className="reconnect-countdown" aria-live="off"> · 남은 재접속 시간 {Math.floor(reconnectLeft/60)}분 {reconnectLeft%60}초</small>}</div>
    <div className="battle-arena classic-table" inert={!!inspectedOverlay} ref={arenaRef} onKeyDownCapture={targetKeys} onPointerDown={touchDown} onPointerMove={touchMove} onPointerUp={touchUp} onPointerCancel={stopTouch} onLostPointerCapture={stopTouch} onClickCapture={guardClick} onPointerLeave={hideAim} onDragOverCapture={nativeDragOver} onDropCapture={nativeDrop} onDragLeave={e=>{if(!e.relatedTarget||!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget)){setDropFeedback(null);setTouchSlot(undefined);setDropTarget(undefined);hideAim();}}} onContextMenu={e=>{if(selected||currentDrag){e.preventDefault();if(selected?.kind==='cardChoice')cancelCardChoice();else{setSelected(null);clearDrag();}}}}>
      {(casting||touchGhost)&&<div className="battle-drag-layer">
      {casting&&<div className="spell-cast-anchor" ref={attachCastAnchor} data-frost={selectedCard?.id==='ice_shard'||undefined} data-tone={selectedCard?.kind==='spell'?selectedCard.class:undefined} aria-hidden="true"/>}
      {touchGhost&&!casting&&<div className="touch-drag-ghost" ref={attachDragGhost} aria-hidden="true"><BattleCard card={catalog[s.self.hand.find(h=>h.instanceId===touchGhost)?.cardId??'']??catalog.__coin}/></div>}
      </div>}
      {tableDecor}
      <BattleEffects cue={cue?.animation.presentation?null:cue} arenaRef={arenaRef} catalog={catalog}/>
      {effects.map(fx=>fx.cue.animation.events?.some(event=>event.kind==='discard')
        ?<DiscardReveal key={fx.id} cue={fx.cue} catalog={catalog} seat={seat} arena={arenaRef}/>
        :<BattleEffects key={fx.id} cue={fx.cue} arenaRef={arenaRef} catalog={catalog}/>)}
      {effects.filter(fx=>fx.cue.keywords?.length).map(fx=><KeywordGains key={'keywords-'+fx.id} cue={fx.cue} arena={arenaRef}/>)}
      {cue?.animation.presentation&&attackMotion&&(cue.animation.ranged
        ?<RangedProjectile cue={cue} motion={attackMotion} arena={arenaRef}/>
        :<PresentationAttack key={cue.animation.revision} cue={cue} motion={attackMotion} arena={arenaRef}/>)}
      {cue&&playbackAim&&<BattleAim aim={playbackAim} animation={cue.animation} arena={arenaRef} seat={seat}/>}
      <OpponentPowerReveal cue={cue} arena={arenaRef} seat={seat}/>
      <SummonReveal key={room.code} cue={cue} catalog={catalog} seat={seat} arena={arenaRef} enabled={connected&&room.animationSpeed!=='instant'}/>
      {secretPhase&&<PresentationSecret secret={secretPhase} arena={arenaRef} catalog={catalog} seat={seat}/>}
      {!cue?.animation.presentation&&cue?.animation.events?.some(event=>event.kind==='discard')&&<DiscardReveal key={cue.animation.revision} cue={cue} catalog={catalog} seat={seat} arena={arenaRef}/>}{turnBanner?<div className={`turn-flash wayrune-turn-banner ${turnBanner.side===seat?'own':'enemy'}`} style={{animationDuration:turnBanner.duration+'ms'}} role="status">{turnBanner.side===seat?'내 턴':'상대 턴'}</div>:visual?.turn&&!room.animation?.presentation&&<div className={`turn-flash ${visual.turn}`} role="status">{visual.turn==='own'?'내 턴':'상대 턴'}</div>}
      {aimVisible&&!playbackAim&&<svg className={`aim-overlay${highlight?.kind==='attack'||highlight?.kind==='heroAttack'?' attack-aim':''}${casting&&selectedCard?.id==='ice_shard'?' frost-aim':''}`} key={aimSource} aria-hidden="true"><defs><marker id="duel-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="currentColor"/></marker></defs><line ref={aimRef} visibility="hidden" markerEnd={highlight?.kind==='heroAttack'&&isPirateRangedWeapon(rules.self.weapon?.cardId)?undefined:'url(#duel-arrow)'} stroke="currentColor" strokeWidth="7" strokeLinecap="round"/></svg>}
      <aside className="arena-left" inert={ownChoiceOpen} aria-label="전투 기록">
        <ImpactRail entries={impactHistory} catalog={catalog}/>
      </aside>
      <div className="arena-field" inert={ownChoiceOpen}>
        <HiddenHand count={s.opponent.handCount} traces={s.opponent.handDrawTraces}/>
        <div className="hero-zone enemy-hero-zone"><DialogueCaptions captions={enemyCaption} side={enemy} mode="all" catalog={catalog} instructor={tutorialControls} hero={s.opponent.heroClass} heroForm={s.opponent.heroForm}/>
          <WeaponSlot player={s.opponent} catalog={catalog}/><div className="hero-center"><Secrets hero={s.opponent.heroClass} count={s.opponent.secretCount} reacting={secretPhase?.kind==='icon'&&secretPhase.side!==seat}/><HeroPortrait shatter={shattered.enemy} delta={visual?.enemyHeroDelta} suppressImmune={cue?.animation.ranged&&cue.animation.actor===enemy} player={s.opponent} instructor={tutorialControls} portrait={opponentPortraitId?catalog[opponentPortraitId]:undefined} label={enemyLabel} targeted={canTarget(enemyHeroTarget)} dropTarget={chosenForBattlecry(enemyHeroTarget)||!!(currentDrag||stagedMinion)&&!!dropTarget&&sameTarget(dropTarget,enemyHeroTarget)} blocked={!!tauntBlocking&&!canTarget(enemyHeroTarget)} enabled={canTarget(enemyHeroTarget)} onClick={keyboard=>choose(enemyHeroTarget,keyboard)}/></div>{!tutorialControls&&<HeroPower player={s.opponent}/>}
        </div>
        <div className="arena-board enemy-board" aria-label={`상대 전장 ${publicBoardSize(s.opponent)}/7`}><span className="zone-caption">상대 전장 <b>{publicBoardSize(s.opponent)}/7</b></span><div className="minion-row" data-board-count={publicBoardSize(s.opponent)}>{publicBoardSlots(s.opponent).map(m=>{if('slot' in m)return <ReservationMarker key={m.id} marker={m} card={catalog[m.cardId]}/>;const target:Target={kind:'minion',instanceId:m.instanceId};return <BattleMinion turn={s.turn} entering={visual?.summoned.has(m.instanceId)} delta={visual?.minionDelta.get(m.instanceId)} key={m.instanceId} card={catalog[m.cardId]} minion={m} catalog={catalog} blocked={!!tauntBlocking&&!canTarget(target)} priorityTaunt={!!tauntBlocking&&canTarget(target)} attackChanged={visual?.attackChanged.has(m.instanceId)} ownTurn={s.activePlayer===enemy} enabled={canTarget(target)} targeted={canTarget(target)} dropTarget={chosenForBattlecry(target)||!!(currentDrag||stagedMinion)&&!!dropTarget&&sameTarget(dropTarget,target)} onClick={keyboard=>{choose(target,keyboard);}}/>;})}{!publicBoardSize(s.opponent)&&<div className="empty-board">상대 하수인 없음</div>}</div></div>
        <div className="battle-divider"><span/><span className="divider-emblem"><Sigil kind="neutral"/></span><span/></div>
        <div className={`arena-board friendly-board${currentDrag?.kind==='card'?' drop-ready':''}`} aria-label={`내 전장 ${publicBoardSize(s.self)}/7`}><span className="zone-caption">내 전장 <b>{publicBoardSize(s.self)}/7</b></span><div className="minion-row friendly-minions" data-board-count={publicBoardSize(s.self)}>
          {[...publicBoardSlots(s.self),undefined].map((entry,i)=>{const marker=entry&&'slot' in entry?entry:undefined;const m=entry&&'instanceId' in entry?entry:undefined;const target:Target|undefined=m?{kind:'minion',instanceId:m.instanceId}:undefined;const attackReady=!!m&&canAttack(m.instanceId);const targetReady=!!target&&canTarget(target);const isSource=!!m&&highlight?.kind==='attack'&&highlight.id===m.instanceId;return <div className="board-segment" data-board-end={!entry||undefined} key={marker?.id??m?.instanceId??'last-gap'}><button type="button" className={`position-slot${boardPosition===i?' chosen':''}${draggedMinion?' dropping':''}${draggedMinion&&touchSlot===i?' touch-drop-hover':''}`} data-drop-position={i} disabled={!active||publicBoardSize(s.self)>=7} aria-label={`하수인 배치 위치 ${i+1}`} aria-pressed={boardPosition===i} title={`하수인을 ${i+1}번 위치에 배치`} onClick={e=>{if(e.detail===0)choosePosition(i);}}><span>+</span></button>{stagedMinion&&i===boardPosition&&<button type="button" className="battlecry-anchor" data-action-source="battlecry" aria-label="전투의 함성 대상 지정"><LocalCardArt card={stagedMinion}/><span aria-hidden="true">➜</span></button>}{marker&&<ReservationMarker marker={marker} card={catalog[marker.cardId]}/>} {m&&target&&<BattleMinion turn={s.turn} entering={visual?.summoned.has(m.instanceId)} delta={visual?.minionDelta.get(m.instanceId)} sourceId={`minion:${m.instanceId}`} card={catalog[m.cardId]} minion={m} catalog={catalog} attackChanged={visual?.attackChanged.has(m.instanceId)}
            reserved={reservations.some(action=>action.type==='attack'&&action.attackerId===m.instanceId)}
            remainingAttacks={rules.self.board.find(unit=>unit.instanceId===m.instanceId)?.attacksRemaining} ownTurn={s.activePlayer===seat} enabled={targetReady||attackReady&&(!highlight||highlight.kind==='attack'||highlight.kind==='heroAttack')} ready={attackReady} selected={isSource} targeted={targetReady} dropTarget={!!(currentDrag||stagedMinion)&&!!dropTarget&&sameTarget(dropTarget,target)} onClick={keyboard=>{if(targetReady)choose(target,keyboard);else if(keyboard&&attackReady&&!stagedMinion)setSelected(old=>toggleActionSelection(old,planAttack(rules,seat,catalog,m.instanceId)));}} onDragStart={attackReady?e=>beginDrag(e,{kind:'attack',id:m.instanceId}):undefined} onDragEnd={nativeDragEnd}/>} {m&&reservationBadge('attack',m.instanceId)}</div>;})}{!publicBoardSize(s.self)&&<div className="empty-board own-empty">{currentDrag?.kind==='card'?'여기에 카드를 놓으세요':'손패에서 하수인을 내보세요'}</div>}</div>
        </div>
        <div className="hero-zone self-hero-zone">{stagedSpell&&<button type="button" data-action-source="chosen-spell" className="chosen-spell-anchor" aria-label="주문 대상 지정">✦</button>}<WeaponSlot player={s.self} catalog={catalog}/><div className="hero-center"><Secrets hero={s.self.heroClass} count={s.self.secretCount} reacting={secretPhase?.kind==='icon'&&secretPhase.side===seat} names={s.self.secrets.map(c=>displayCardName(catalog[c.cardId],classicNames))} cards={s.self.secrets.map(c=>catalog[c.cardId])}/><HeroPortrait mastery={mastery} shatter={shattered.own} delta={visual?.ownHeroDelta} sourceId="hero" suppressImmune={cue?.animation.ranged&&cue.animation.actor===seat} player={s.self} label="나"  enabled={canTarget(ownHeroTarget)||canAttack()&&(!highlight||highlight.kind==='heroAttack')} ready={canAttack()} selected={highlight?.kind==='heroAttack'} targeted={canTarget(ownHeroTarget)} dropTarget={!!(currentDrag||stagedMinion)&&!!dropTarget&&sameTarget(dropTarget,ownHeroTarget)} onClick={keyboard=>{if(canTarget(ownHeroTarget))choose(ownHeroTarget,keyboard);else if(canAttack())setSelected(old=>toggleActionSelection(old,planAttack(rules,seat,catalog)));}} onDragStart={canAttack()?e=>beginDrag(e,{kind:'heroAttack'}):undefined} onDragEnd={nativeDragEnd}/></div><HeroPower sourceId="power" player={s.self} enabled={!!power} ready={!!power&&!highlight&&!currentDrag} selected={highlight?.kind==='power'} reason={powerReason} onClick={keyboard=>applyIntent(power,keyboard)} onDragStart={power?e=>beginDrag(e,{kind:'power'}):undefined} onDragEnd={nativeDragEnd}/></div>
        <div className="own-hand" data-wide-hand={wideHand||undefined} data-spell-power-gain={spellPowerFlash||undefined} data-hand-open={handOpen&&hand.length>0} data-hand-targeting={stagedAim||undefined} data-hand-obscured={compactHand&&handObscured||undefined}>
          {!wideHand&&<button type="button" className="folded-hand" aria-expanded={handOpen&&hand.length>0} disabled={hand.length===0} aria-label={`내 손패 ${hand.length}장 ${handOpen&&hand.length>0?'접기':'펼치기'}`}
            data-playable={hand.some(c=>handReady(c.instanceId))} data-drawn={Boolean(visual?.drawn.size)&&!cue?.animation.presentation&&!room.animation?.presentation}
            onPointerDown={event=>{
              if(event.isPrimary&&event.pointerType==='touch')handPress.current={id:event.pointerId,x:event.clientX,y:event.clientY};
            }}
            onPointerCancel={()=>{handPress.current=null;}}
            onPointerUp={event=>{
              const press=handPress.current;
              if(!press||press.id!==event.pointerId)return;
              handPress.current=null;
              if(Math.hypot(event.clientX-press.x,event.clientY-press.y)>12)return;
              // A rapid tap after dropping a card may receive no synthesized click.
              suppressClick.current=Date.now()+250;
              toggleHand();
            }}
            onClick={toggleHand}>
            <span className="folded-cards" aria-hidden="true">{hand.slice(0,3).map(({instanceId,cardId,costDiscount,zeroCostCopy})=><i key={instanceId} data-ready={handReady(instanceId)||undefined}>{compactUi?<CompactHandThumbnail card={catalog[cardId]} cost={publicCardCost(rules,seat,catalog[cardId],catalog,costDiscount,zeroCostCopy)}/>:<LocalCardArt card={catalog[cardId]}/>}</i>)}</span>
            <b>{hand.length}</b>
          </button>}<div className="hand-heading"><span>내 손패 <b>{hand.length}/10</b></span><span>{handHint}{active&&<small className="target-key-hint"> · 방향키 이동</small>}</span></div><div className="battle-hand" ref={handRef} inert={compactHand&&(!handOpen||handObscured)} data-count={hand.length} style={{'--hand-count':Math.max(1,hand.length)} as React.CSSProperties}>{hand.map((c,i)=>{const reason=active?publicCardReason(rules,seat,c,catalog):undefined;const ready=handReady(c.instanceId);const boost=spellPowerCue(catalog[c.cardId],spellPower.bonus,spellPower.multiplier);const bonus=s.activePlayer===seat&&hasActiveHandBonus(catalog[c.cardId],c,s,catalog);return <div className={`hand-card-slot ${fanSlot(i,hand.length)}${visual?.drawn.has(c.instanceId)&&!cue?.animation.presentation&&!room.animation?.presentation?' card-drawn':''}`} key={c.instanceId} data-draw-in-flight={effects.some(fx=>fx.cue.drawArrivalId===c.instanceId)||undefined} data-hand-reflow-id={c.instanceId} data-spell-powered={boost?true:undefined} data-conditional-bonus={bonus||undefined} data-drag-origin={currentDrag?.kind==='card'&&currentDrag.id===c.instanceId||undefined}><BattleCard spellPower={boost} compactFace={compactHand} sourceId={`card:${c.instanceId}`} card={handCardFace(catalog[c.cardId],c)} cost={publicCardCost(rules,seat,catalog[c.cardId],catalog,c.costDiscount,c.zeroCostCopy)} reason={reason} enabled={ready} ready={ready&&!highlight&&!currentDrag} onClick={keyboard=>{if(keyboard)applyIntent(planCard(rules,seat,catalog,c.instanceId,boardPosition),true);}} onDragStart={e=>beginDrag(e,{kind:'card',id:c.instanceId})} onDragEnd={nativeDragEnd}/>{reservationBadge('playCard',c.instanceId)}</div>;})}{!hand.length&&<div className="empty-hand">손패가 비어 있습니다.</div>}</div></div>
      </div>
      <div className="battle-mana enemy-mana" data-coin-gain={enemyCoin>0?enemyCoin:undefined}><ManaDisplay player={s.opponent} charging={visual?.turn==='enemy'}/>{enemyCoin>0&&<span className="coin-mana-gain" aria-hidden="true">+{enemyCoin}</span>}</div>
      <div className="battle-mana own-mana own-resources" data-coin-gain={ownCoin>0?ownCoin:undefined}><ManaDisplay player={s.self} charging={visual?.turn==='own'} previewCost={dragManaCost}/>{ownCoin>0&&<span className="coin-mana-gain" aria-hidden="true">+{ownCoin}</span>}</div>
      {active&&singleTargetSpell&&<div className="multi-battlecry-controls" aria-label="주문 대상 선택">
        <button type="button" {...touchBattleControl(()=>finishSingleTargetSpell(),false,true)} onClick={e=>finishSingleTargetSpell(e.detail===0)}>한 대상에게 발사</button>
        <button type="button" className="secondary" {...touchBattleControl(cancelSingleTargetSpell,false,true)} onClick={cancelSingleTargetSpell}>취소</button>
      </div>}
      {active&&multiSelection&&<div className="multi-battlecry-controls" aria-label={freezesMinions?'빙결 대상 선택':'포박 대상 선택'}>
        <button type="button" {...touchBattleControl(()=>finishMultiSelection(),!multiReady,true)} onClick={e=>finishMultiSelection(e.detail===0)}>{swapsAllies?'교환 확정':freezesMinions?'빙결 확정':'포박 확정'} ({multiTargets.length}/{multiLimit})</button>
        <button type="button" className="secondary" onClick={()=>setSelected(null)}>취소</button>
      </div>}
      {s.self.deckRemaining&&<section className="own-deck-remaining" aria-label="내 덱 카드별 잔량" inert={ownChoiceOpen||!!inspectedOverlay}>
        <h3>내 덱 <b>{s.self.deckCount}장</b></h3>
        {s.self.deckRemaining.length>0?<ul tabIndex={0}>{s.self.deckRemaining.map(([id,count])=>{
          const name=catalog[id]?displayCardName(catalog[id],classicNames):id;
          return <li key={id} data-card-id={id}><span title={name}>{name}</span><strong>{count}</strong></li>;
        })}</ul>:<p>0장</p>}
      </section>}
      <aside className="arena-right" inert={ownChoiceOpen||!!inspectedOverlay} aria-label="마나, 덱, 턴 종료">
        <div className="resource-block opponent-resources"><span className="rail-heading">상대 자원</span><DeckPile player={s.opponent} label="상대"/></div>
        <div className="turn-control"><small>TURN {s.turn}</small>{deadline!==undefined&&<TurnCountdown deadline={deadline}/>}<button type="button" className={`end-turn${active?' your-turn':''}${readyToEnd?' all-actions-done':''}`} disabled={!active} {...touchBattleControl(()=>perform({type:'endTurn'}))} onClick={e=>perform({type:'endTurn'},e.detail===0)}>턴 종료</button><span className="turn-owner">{turnLabel}</span></div>
        <div className="resource-block own-resources"><DeckPile player={s.self} label="내"/>{s.self.nextSecretFree&&<small className="resource-buff">다음 비밀 무료</small>}{s.self.protectMinionsThisTurn&&<small className="resource-buff">하수인 피해 보호</small>}</div>

      </aside>
      {s.choicePending&&!playing&&(choiceCollapsed
        ?<button type="button" ref={expandChoiceRef} className="secondary deck-choice-expand" aria-expanded={false} onClick={()=>{closeBoardInspector();setCollapsedChoice(undefined);}}>카드 선택 펼치기</button>
        :<div className={`battle-overlay choice-overlay${deckChoice?' deck-choice-overlay':''}`}>
          <div className={`choice-window${deckChoice?' deck-choice-window':''}`} role={ownChoiceOpen?'dialog':'status'} aria-modal={ownChoiceOpen||undefined} tabIndex={ownChoiceOpen?-1:undefined} ref={ownChoiceOpen?choiceRef:undefined} onKeyDownCapture={ownChoiceOpen?choiceKeys:undefined} aria-label={choiceKind==='peek'?'상대 덱 맨 위 카드 확인':choiceKind==='recover'?'주문 복사본 선택':s.self.handChoice?'손패 카드 선택':'덱 카드 선택'}>
            {(!deckChoice||!opponentReady)&&<h3>{!opponentReady?pauseMessage:s.self.pendingChoice?(choiceKind==='copy'?'복사할 하수인을 선택하세요':choiceKind==='recover'?'되찾을 주문을 선택하세요':'비용을 낮출 대형 하수인을 선택하세요'):'상대가 카드를 선택하는 중입니다'}</h3>}
            {s.self.pendingChoice&&<>
              <p>{choiceHelp??(s.self.handChoice?'선택한 손패 카드의 비용이 줄어듭니다.':s.self.bottomChoiceOthers?'한 장을 손패에 넣고 나머지는 덱 맨 아래에 둡니다.':'한 장을 손패에 넣고 나머지는 버립니다.')}</p>
              <div className="choice-cards">{choiceKind==='scry'?<>
                <BattleCard card={catalog[s.self.pendingChoice[0].cardId]} displayOnly/>
                <div className="scry-actions">{s.self.pendingChoice.map((c,i)=>
                  <button type="button" key={c.instanceId} disabled={!connected||!opponentReady||busy}
                    onClick={event=>perform({type:'chooseDeckCard',instanceId:c.instanceId},event.detail===0)}>
                    {i===0?'맨 위에 두기':'맨 아래로 보내기'}
                  </button>)}</div>
              </>:s.self.pendingChoice.map(c=><BattleCard key={c.instanceId} card={catalog[c.cardId]} enabled={connected&&opponentReady&&!busy} onClick={keyboard=>perform({type:'chooseDeckCard',instanceId:c.instanceId},keyboard)}/>)}</div>
              {deckChoice?<button type="button" className="secondary" aria-expanded={true} onClick={()=>setCollapsedChoice(s.revision)}>카드 선택 접기</button>:<>
                {ownChoiceOpen&&onPause&&<button type="button" className="secondary" disabled={busy} onClick={onPause}>{saveRetryable?'저장 재시도 후 나가기':'저장 후 나가기'}</button>}
                {ownChoiceOpen&&<button type="button" className="secondary" disabled={busy} onClick={leave}>나가기</button>}
              </>}
            </>}
          </div>
        </div>)}
      {active&&choiceCard&&(choiceCard.kind==='spell'||choiceCard.kind==='minion')&&selected?.kind==='cardChoice'&&<div className="battle-overlay choice-overlay"><div className="choice-window" role="dialog" aria-modal="true" tabIndex={-1} ref={choiceRef} onKeyDownCapture={choiceKeys} aria-label="카드 효과 선택"><h3>{displayCardName(choiceCard,classicNames)} · 효과 선택</h3><div className="effect-choices">{choiceCard.choices?.map((option,i)=>{
        const reason=cardChoiceReason(rules,seat,choiceCard,catalog,i);
        const activate=(keyboard:boolean)=>applyIntent(planCard(rules,seat,catalog,selected.id,selected.position,i),keyboard);
        return <button type="button" key={i} disabled={!active||!!reason} title={reason}
          onPointerDown={event=>{
            if(event.isPrimary&&event.pointerType==='touch')effectPress.current={id:event.pointerId,choice:i,x:event.clientX,y:event.clientY};
          }}
          onPointerCancel={()=>{effectPress.current=null;}}
          onPointerUp={event=>{
            const press=effectPress.current;
            if(!press||press.id!==event.pointerId||press.choice!==i)return;
            effectPress.current=null;
            if(Math.hypot(event.clientX-press.x,event.clientY-press.y)>12)return;
            suppressClick.current=Date.now()+250;
            activate(false);
          }}
          onClick={event=>activate(event.detail===0)}>{option.label}{reason&&<small>{reason}</small>}</button>;
      })}</div><button className="secondary" onClick={cancelCardChoice}>취소</button></div></div>}
      {presentingResult&&<div className="battle-overlay result-overlay"><div className={`result-window ${s.winner===seat?'victory':s.winner===null?'draw':'defeat'}`} role="dialog" aria-modal="true" aria-label="대전 결과" tabIndex={-1} ref={resultRef} onKeyDownCapture={resultKeys}><Sigil kind={s.winner===seat?'paladin':s.winner===null?'neutral':'shield'}/><h3>{result}</h3><p>{resultReason} · {s.turn}턴</p>{resultDetails}{room.developerTest&&<p>AI 테스트 완료 · {room.botEngine==='device'?'로컬':'계정'} 성장 및 전적 변경 없음</p>}{room.ranked&&<p>{room.ranked.reward==='saved'?room.botEngine==='device'?'기기 XP·퀘스트 기록 저장 완료':'계정 XP·퀘스트 기록 저장 완료':room.ranked.reward==='notEligible'?'조기 항복은 XP 보상에 포함되지 않습니다.':room.botEngine==='device'?(autoSaved?'기기에서 랭크 대전 결과 저장 중…':'성장 기록 저장에 실패했습니다. 저장 경기를 다시 열어 확인하세요.'):'서버에서 랭크 대전 결과 저장 중…'}</p>}{room.ranked?.reward==='saved'&&room.ranked.rewardDetails&&<section className="ranked-reward" aria-label="대전 보상"><strong>+{room.ranked.rewardDetails.xp.toLocaleString('ko-KR')} XP</strong>{(levelUps?.account||levelUps?.hero)&&<p className="result-levels" aria-label="레벨 상승">{levelUps.account&&<span>계정 Lv. {levelUps.account.before} → {levelUps.account.after}</span>}{levelUps.hero&&<span>{className[levelUps.hero.hero]} Lv. {levelUps.hero.before} → {levelUps.hero.after}</span>}</p>}{room.ranked.rewardDetails.completedQuests?.length?<ul className="quest-completions" aria-label="완료한 퀘스트">{room.ranked.rewardDetails.completedQuests.map(quest=><li key={quest.id}><span>✓ {quest.title} ({quest.target}/{quest.target})</span><b>+{quest.xp} XP</b></li>)}</ul>:room.ranked.rewardDetails.questAdvanced&&<p>{room.ranked.rewardDetails.completedQuests?'퀘스트 진행도 반영':room.ranked.rewardDetails.questCompleted?`직업 퀘스트 완료 · 보너스 +${room.ranked.rewardDetails.questBonusXp??0} XP 포함`:'직업 퀘스트 +1판'}</p>}{(room.ranked.rewardDetails.rankAfter??0)>room.ranked.rank&&<p>승급! {rankInfo(room.ranked.rewardDetails.rankAfter!).name}</p>}{!!room.ranked.rewardDetails.unlockedCards?.length&&<p>새 카드 {room.ranked.rewardDetails.unlockedCards.length}종 해금: {room.ranked.rewardDetails.unlockedCards.slice(0,4).map(id=>catalog[id]?.name??id).join(', ')}{room.ranked.rewardDetails.unlockedCards.length>4&&' 외'}</p>}</section>}{room.pvpReward&&<p>{room.pvpReward==='saved'?'계정 PvP 전적 저장 완료':'서버에서 유저 대전 결과 저장 중…'}</p>}{resultPrimaryAction&&<button type="button" disabled={busy} {...touchBattleControl(resultPrimaryAction.onClick,true,true)} onClick={resultPrimaryAction.onClick}>{resultPrimaryAction.label}</button>}{onRematch&&<button onClick={onRematch}>{room.developerFree?'같은 설정으로 재대전':'같은 상대와 재대전'}</button>}<button className="secondary" disabled={!!resultPrimaryAction&&busy} data-tutorial-continue={tutorialControls&&s.winner===seat||undefined} {...touchBattleControl(()=>requestAnimationFrame(leave),true)} onClick={leave}>{resultReturnLabel??(room.mode==='bot'?'대전 준비로 돌아가기':'덱 편집으로 돌아가기')}</button></div></div>}
    </div>

  </section>;
}
