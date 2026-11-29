import {useEffect,useMemo,useRef,useState} from 'react';
import {Battle} from './Battle.tsx';
import {catalog} from './data.ts';
import {LocalDuel} from './local-duel.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {scaledBattleTiming} from '../../../packages/protocol.ts';
import type {Action,GameState,PlayerId} from '../../../packages/engine/src/index.ts';
import type {RoomView} from '../../../packages/protocol.ts';
import {advanceImpactHistory} from './battle-impact-history-model.ts';
import type {ImpactHistoryEntry} from './battle-impact-history-model.ts';
import {acceptedExerciseAction,exercises,planAction,tutorialMove,tutorialRoom,tutorialState} from './tutorial-scenarios.ts';
import {LandscapeExperience} from './LandscapeExperience.tsx';
import {lessons} from './tutorial-lessons.ts';

const emptyHistory:readonly ImpactHistoryEntry[]=[];
const ownHero='.self-hero-zone .hero-portrait',enemyHero='.enemy-hero-zone .hero-portrait';
const handCard=(id:string)=>`.mulligan-cards [data-preview-card="${id}"], .battle-hand [data-preview-card="${id}"]`;
const compactHand=()=>window.matchMedia('(orientation:landscape) and (max-height:540px)').matches;
export type BattleGuide={instruction?:string;target?:string;destination?:string;notice?:string;done?:boolean};

function seedHistory(code:string){
  let state=tutorialState(catalog,{mana:10,hand:['river_lizard','reef_scout','wolf','ice_shard','wisp','ogre']});
  let room=tutorialRoom(state,code),history:ImpactHistoryEntry[]=[];
  for(const card of ['river_lizard','reef_scout','wolf','ice_shard','wisp','heroPower']){
    const action=card==='heroPower'?planAction(state,0,{kind:'power',target:1})
      :planAction(state,0,{kind:'play',id:card,...(card==='ice_shard'?{target:1 as const}:{})});
    const next=tutorialMove(state,0,action,code);
    history=advanceImpactHistory(room,next.room,history,catalog,card=>card.name);
    state=next.state;room=next.room;
  }
  return {state,history};
}

export function TutorialBattle({id,code,initial,observe,complete,leave,paused}:{
  id:string;code:string;initial?:GameState;observe:(guide:BattleGuide)=>void;complete:(state?:GameState)=>void;leave:()=>void;paused:boolean;
}){
  const exercise=exercises[id];
  const study=id.startsWith('2-');
  const practice=id==='5-1';
  const seed=useMemo(()=>exercise?.history?seedHistory(code):undefined,[code,exercise]);
  const [duel]=useState(()=>practice?new LocalDuel({catalog,deck:basicDeck(catalog,'mage'),practiceOpponentDeck:basicDeck(catalog,'warrior'),
    heroClass:'warrior',difficulty:1,seed:Date.now()>>>0,code,animationSpeed:'normal'}):undefined);
  const [state,setState]=useState(()=>initial??seed?.state??tutorialState(catalog,exercise?.setup??{mana:2,hand:['river_lizard'],own:['river_lizard']}));
  const [room,setRoom]=useState(()=>duel?.view()??tutorialRoom(state,code));
  const [settingsSlot,setSettingsSlot]=useState<HTMLDivElement|null>(null);
  const [opponentIndex,setOpponentIndex]=useState(0);
  const [ui,setUi]=useState(0);
  const [done,setDone]=useState(false);
  const [notice,setNotice]=useState('');
  const hints=useRef(new Set<string>()),lastPowerTurn=useRef(0);
  const [activity,setActivity]=useState(0);
  const dragAway=useRef(false);
  const lastInstruction=useRef<BattleGuide|null>(null);
  const commit=(action:Action,actor:PlayerId=0)=>{
    const next=tutorialMove(state,actor,action,code);
    setState(next.state);setRoom(next.room);
    return next.state;
  };
  const practiceHint=(key:string,message:string)=>{
    const turn=room.state?.turn??0,id=turn+':'+key;
    if(hints.current.has(id))return;
    hints.current.add(id);setNotice(message);
  };
  const send=(action:Action)=>{
    if(paused)return;
    setActivity(value=>value+1);
    if(duel){
      const view=room.state!;
      if(action.type==='endTurn'){
        if(view.self.board.some(unit=>unit.attacksRemaining>0))practiceHint('end','아직 공격할 수 있는 하수인이 있습니다.');
        else if(view.self.mana>0)practiceHint('end','남은 마나를 활용할 수 있는지 확인해 보세요.');
      }else if(action.type==='heroPower')lastPowerTurn.current=view.turn;
      try{setRoom(duel.act(view.revision,action));}catch(e){practiceHint('error',(e as Error).message);}
      return;
    }
    if(!exercise||done||id==='3-2'||id==='3-10')return;
    if(id==='3-3'&&ui===0){setNotice('아직 소환하지 말고 카드를 손패로 되돌려 보세요.');return;}
    if(!acceptedExerciseAction(state,exercise,action)){
      setNotice(id==='4-3a'?'도발 하수인을 먼저 공격해야 합니다.':id==='3-1'?'동굴 거인만 선택한 뒤 교체를 확정하세요.':'강조된 카드나 대상에 현재 지시의 행동을 시도하세요.');
      return;
    }
    try{setNotice('');const next=commit(action);if(exercise.done(next))setDone(true);}
    catch(e){setNotice((e as Error).message);}
  };

  useEffect(()=>{
    if(paused||!duel||!duel.botReady())return;
    const timer=setTimeout(()=>{if(duel.botStep())setRoom(duel.view());},duel.botDelay());
    return()=>clearTimeout(timer);
  },[room,duel,paused]);
  useEffect(()=>{
    if(paused||!exercise?.opponent||done||state.phase!=='playing'||state.activePlayer!==1)return;
    const plan=exercise.opponent[opponentIndex];
    if(!plan)return;
    const timer=setTimeout(()=>{
      try{const next=commit(planAction(state,1,plan),1);setOpponentIndex(opponentIndex+1);if(exercise.done(next))setDone(true);}
      catch(e){setNotice((e as Error).message);}
    },room.animation?scaledBattleTiming(room.animation,'normal').duration+190:400);
    return()=>clearTimeout(timer);
  },[exercise,state,done,opponentIndex,paused]);
  useEffect(()=>{
    if(!duel||room.state?.activePlayer!==0||room.state.phase!=='playing')return;
    const timer=setTimeout(()=>{
      if(document.querySelector('.own-hand .is-ready,.folded-hand[data-playable=true]'))practiceHint('idle','초록빛이 나는 카드를 사용할 수 있습니다.');
    },15000);
    if(room.state.turn-lastPowerTurn.current>=7&&room.state.self.mana>=2)practiceHint('power','영웅 능력도 좋은 마나 활용 수단입니다.');
    const enemy=room.state.opponent;
    const direct=room.state.self.board.reduce((sum,m)=>sum+m.attack*m.attacksRemaining,0);
    if(!enemy.board.some(minion=>minion.keywords?.includes('taunt'))&&direct>=enemy.health+enemy.armor)practiceHint('lethal','상대 영웅에게 줄 수 있는 피해량을 계산해 보세요.');
    return()=>clearTimeout(timer);
  },[duel,room,activity]);
  useEffect(()=>{
    if(id!=='3-3'||ui!==0)return;
    const move=(event:PointerEvent|DragEvent)=>{
      const rect=document.querySelector('.arena-board.friendly-board')?.getBoundingClientRect();
      if(rect&&event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom&&document.querySelector('.is-dragging'))dragAway.current=true;
    };
    const release=(event:PointerEvent|DragEvent)=>{
      const hand=document.querySelector('.own-hand')?.getBoundingClientRect();
      const inHand=hand&&event.clientX>=hand.left&&event.clientX<=hand.right&&event.clientY>=hand.top&&event.clientY<=hand.bottom;
      if(dragAway.current&&inHand){setNotice('마나와 카드가 그대로입니다. 이제 하수인을 소환하세요.');setUi(1);}
      dragAway.current=false;
    };
    document.addEventListener('pointermove',move,true);document.addEventListener('dragover',move,true);
    document.addEventListener('pointerup',release,true);document.addEventListener('dragend',release,true);
    return()=>{document.removeEventListener('pointermove',move,true);document.removeEventListener('dragover',move,true);
      document.removeEventListener('pointerup',release,true);document.removeEventListener('dragend',release,true);};
  },[id,ui]);
  useEffect(()=>{
    if(paused||id!=='3-2'&&id!=='3-10')return;
    const inspect=()=>{
      const visible=Boolean(document.querySelector('[data-hover-preview]:has([data-card-art-id=river_lizard]), .own-hand .hand-card-slot:hover [data-preview-card=river_lizard]:not([data-compact-hand])'));
      if(id==='3-2'){
        if(ui===0&&visible)setUi(1);
        if(ui===1&&!visible){setUi(2);setDone(true);}
      }else{
        const log=document.querySelector('.impact-rail');
        const panel=document.querySelector('.impact-preview');
        const settings=document.querySelector<HTMLDialogElement>('.battle-settings-dialog');
        const openHand=document.querySelector('.own-hand[data-hand-open=true]');
        if(ui===0&&panel)setUi(1);
        else if(ui===1&&log&&(log.scrollTop>2||log.scrollHeight<=log.clientHeight+2))setUi(2);
        else if(ui===2&&settings?.open)setUi(3);
        else if(ui===4&&!settings?.open){if(compactHand())setUi(5);else setDone(true);}
        else if(ui===5&&openHand)setUi(6);
        else if(ui===6&&!openHand)setUi(7);
        else if(ui===7&&openHand)setUi(8);
      }
    };
    const timer=setInterval(inspect,60);
    return()=>clearInterval(timer);
  },[id,ui,paused]);
  useEffect(()=>{
    if(!duel&&id!=='4-3a'&&id!=='4-6b')return;
    const explain=(event:PointerEvent)=>{
      if(!document.querySelector('.aim-overlay:is(.attack-aim)')||!event.target||!(event.target instanceof Element))return;
      const unit=event.target.closest('.enemy-hero-zone .hero-portrait,.enemy-board .battle-minion');
      if(!unit||unit.classList.contains('is-targeted'))return;
      if(id==='4-6b')setNotice('속공은 소환한 턴에 상대 하수인만 공격할 수 있습니다.');
      else if(id==='4-3a'||room.state?.opponent.board.some(card=>card.keywords?.includes('taunt')))
        practiceHint('taunt','도발 하수인을 먼저 공격해야 합니다.');
    };
    document.addEventListener('pointerup',explain,true);
    return()=>document.removeEventListener('pointerup',explain,true);
  },[duel,id,room.state]);
  useEffect(()=>{
    if(id!=='3-10'||ui!==3)return;
    const click=(event:MouseEvent)=>{if(event.target instanceof Element&&event.target.closest('.battle-settings-display button'))setUi(4);};
    document.addEventListener('click',click,true);return()=>document.removeEventListener('click',click,true);
  },[id,ui]);

  useEffect(()=>{
    if(done&&!paused){
      const delay=room.animation?scaledBattleTiming(room.animation,'normal').duration+100:180;
      const timer=setTimeout(()=>complete(state),delay);
      return()=>clearTimeout(timer);
    }
  },[done,state,room.animation,paused]);
  const guide:BattleGuide={notice};
  if(id==='3-2'){
    guide.target=ui===0&&compactHand()&&document.querySelector('.own-hand[data-hand-open=false]')?'.folded-hand':handCard('river_lizard');
    if(ui===1){
      if(document.querySelector('[data-hover-preview]'))guide.target='[data-hover-preview]';
      guide.instruction='카드 이름과 효과를 확인한 뒤 마우스를 옮기거나 다른 곳을 터치해 닫으세요.';
    }
  }else if(id==='3-10'){
    guide.target=['.impact-icon','.impact-rail','.compact-settings-trigger','.battle-settings-display button','.battle-settings-header button','.folded-hand','.folded-hand','.folded-hand','.own-mana'][ui];
    guide.instruction=['행동 기록을 마우스로 가리키거나 한 번 터치하여 상세 정보를 엽니다.','행동 기록을 스크롤해 이전 행동을 확인하세요.','인게임 설정을 여세요.','전체화면 버튼을 눌러 보세요. 브라우저가 지원하지 않아도 계속할 수 있습니다.','설정을 닫으세요.','손패를 펼치세요.','손패를 접으세요.','손패를 다시 펼치세요.','오른쪽의 확대 마나 수정을 확인하세요.'][ui];
    if(ui===8)guide.done=true;
  }else if(exercise&&!done&&state.activePlayer===0){
    const action=planAction(state,0,exercise.plans(state)[0]);
    if(id==='3-3'&&ui===1)guide.instruction='이제 강의 도마뱀을 내 전장에 놓아 소환하세요.';
    if(action.type==='mulligan')guide.target=document.querySelector('.mulligan-replace-cross')?'.mulligan-confirm':handCard('ogre');
    if(action.type==='endTurn')guide.target='.end-turn';
    if(action.type==='heroPower')guide.target='.self-hero-zone .hero-power';
    if(action.type==='heroAttack')guide.target=ownHero;
    if(action.type==='playCard')guide.target=compactHand()&&!document.querySelector('.own-hand[data-hand-open=true]')?'.folded-hand':handCard(state.players[0].hand.find(c=>c.instanceId===action.instanceId)!.cardId);
    if(action.type==='attack')guide.target=`[data-preview-minion="${action.attackerId}"]`;
    if('target' in action&&action.target)guide.destination=action.target.kind==='hero'?enemyHero:`[data-preview-minion="${action.target.instanceId}"]`;
    else if(action.type==='playCard'&&catalog[state.players[0].hand.find(c=>c.instanceId===action.instanceId)!.cardId].kind==='minion')guide.destination='.friendly-board';
  }else if(study)guide.target=lessons.find(item=>item.id===id)?.target;
  if(practice&&room.state?.phase==='finished')guide.done=true;
  useEffect(()=>{
    // The interaction callbacks below update folded-hand/mulligan hints
    // without creating a separate control path for the training match.
    const refresh=()=>{requestAnimationFrame(()=>setActivity(value=>value+1));};
    document.addEventListener('click',refresh);document.addEventListener('pointerup',refresh);
    return()=>{document.removeEventListener('click',refresh);document.removeEventListener('pointerup',refresh);};
  },[]);
  useEffect(()=>{
    if(JSON.stringify(lastInstruction.current)!==JSON.stringify(guide)){
      lastInstruction.current=guide;observe(guide);
    }
  });
  return <main className="game-main tutorial-field" data-game-viewport="landscape">
    <LandscapeExperience battleMenu={settingsSlot}/>
    <div className="screen-content"><Battle room={room} send={send} leave={()=>practice&&room.status==='finished'?complete():leave()} connected busy={false} compactUi fullscreenMenu={setSettingsSlot} tutorialHistory={seed?.history??emptyHistory}/></div>
  </main>;
}
