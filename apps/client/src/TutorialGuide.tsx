import {useEffect,useLayoutEffect,useState} from 'react';
import type {GameState} from '../../../packages/engine/src/index.ts';

interface Step {id:string; text:string; from:string; to?:string; reading?:boolean}
const hand='.folded-hand';
const board='.friendly-board .minion-row';
const foe='.enemy-hero-zone .hero-portrait';
const ownHero='.self-hero-zone .hero-portrait';
const end='.end-turn:not(:disabled)';
const minion=(id:string)=>`[data-preview-minion="${id}"]`;
const visible=(node:Element|null)=>Boolean(node?.getClientRects().length&&getComputedStyle(node).visibility==='visible');

function nextStep(state:GameState,index:number,field:HTMLElement,seen:Set<string>):Step|undefined{
  const [own,enemy]=state.players;
  const card=(id:string)=>{
    const item=own.hand.find(item=>item.cardId===id);
    return item?`[data-action-source="card:${item.instanceId}"]`:hand;
  };
  const playable=(id:string)=>own.hand.some(item=>item.cardId===id&&state.catalog[id].cost<=own.mana);
  const handOpen=Boolean(field.querySelector('.own-hand[data-hand-open=true]'))||!visible(field.querySelector(hand));
  const showCard=(id:string)=>handOpen?card(id):hand;
  if(state.phase!=='playing'||state.activePlayer!==0||
    !field.querySelector('.battle.my-turn')||field.querySelector('.battle.is-playing-fx, .battle.is-dragging, .battle.has-selection'))return;
  const turn=own.maxMana;
  const scout=own.board.find(unit=>unit.cardId==='reef_scout');
  if(index<2&&turn===1){
    if(!scout){
      if(!handOpen)return {id:'open-hand',from:hand,text:'손패를 눌러 카드를 펼쳐 보세요.'};
      return {id:'play-card',from:card('reef_scout'),to:board,text:'멀록 약탈꾼을 전장으로 끌어 놓아 보세요.'};
    }
    const source=minion(scout.instanceId);
    const steps:Step[]=[
      {id:'attack-stat',from:source+' .stat-attack',text:'공격력은 이 하수인이 공격할 때 주는 피해예요.',reading:true},
      {id:'health-stat',from:source+' .stat-health',text:'생명력이 0이 되면 하수인이 쓰러져요.',reading:true},
      {id:'attack-demo',from:source,to:foe,text:'다음 턴에 공격할 수 있어요. 하수인을 대상에게 끌어 놓으세요.',reading:true},
      {id:'end-turn',from:end,text:'할 일을 마쳤다면 턴을 끝내세요.'},
    ];
    return steps.find(step=>!seen.has(step.id));
  }
  if(index===1){
    const berserker=enemy.board.find(unit=>unit.cardId==='arena_berserker');
    if(turn===5&&berserker&&playable('sheep_hex'))return {id:'polymorph',from:showCard('sheep_hex'),to:minion(berserker.instanceId),text:'광전사는 피해를 받고 살아남으면 강해져요. 변이로 1/1 양으로 바꾸세요.'};
    const taunt=enemy.board.find(unit=>unit.cardId==='arena_master');
    if(turn===6&&taunt&&playable('flame_sphere'))return {id:'fireball',from:showCard('flame_sphere'),to:minion(taunt.instanceId),text:'화염구의 피해 6으로 생명력이 6인 도발을 제거하세요.'};
  }
  if((index===0||index===1&&turn>2)&&scout&&field.querySelector(minion(scout.instanceId)+'.is-ready')&&!seen.has('first-attack'))
    return {id:'first-attack',from:minion(scout.instanceId),to:foe,text:'약탈꾼을 상대 영웅에게 끌어 놓아 공격하세요.'};
  if(index===2){
    const threat=enemy.board.find(unit=>unit.cardId==='tutorial_roadblock');
    const charger=own.board.find(unit=>unit.cardId==='swift_horse');
    if(turn===2&&threat){
      if(charger)return {id:'charge-clear',from:minion(charger.instanceId),to:minion(threat.instanceId),text:'돌진은 나온 턴에 공격할 수 있어요. 길목의 방패병을 제거하세요.'};
      if(playable('swift_horse'))return {id:'charge',from:showCard('swift_horse'),to:board,text:'해안의 습격자를 전장에 내세요.'};
      if(playable('__coin'))return {id:'coin',from:showCard('__coin'),text:'동전으로 이번 턴 마나를 3으로 늘리세요.'};
    }
  }
  if(index===3){
    const growth=enemy.board.find(unit=>unit.cardId==='tutorial_growing_guard'||unit.cardId==='knife_juggler');
    if(turn===3&&growth&&playable('ice_shard'))
      return {id:'frostbolt',from:showCard('ice_shard'),to:minion(growth.instanceId),text:'주문은 도발 뒤도 겨눌 수 있어요. 얼음 화살로 뒤의 위협을 제거하세요.'};
    if(!seen.has('two-turns-'+turn)&&[5,6].includes(turn)&&enemy.board.some(unit=>['tutorial_late_giant','tutorial_training_titan'].includes(unit.cardId)))
      return {id:'two-turns-'+turn,from:foe,reading:true,text:turn===5?'거인의 공격은 한 번 버틸 수 있어요. 두 턴에 나눠 적 영웅을 공격하세요.':'이번 턴에 남은 공격을 모아 적 영웅을 마무리하세요.'};
  }
  if(index===4){
    if(turn===1&&!own.board.some(unit=>unit.cardId==='recruit'))
      return {id:'recruit',from:showCard('recruit'),to:board,text:'무기로 보호할 비늘 견습룡을 전장에 내세요.'};
    const target=enemy.board.find(unit=>['river_lizard','wolf','snow_brute'].includes(unit.cardId));
    if(target&&[2,3,5,6].includes(turn)){
      if(own.weapon&&own.heroAttacksRemaining>0)return {id:'weapon-attack',from:ownHero,to:minion(target.instanceId),text:'영웅을 적 하수인에 끌어 놓으세요. 내구도 1을 쓰고 반격 피해를 받아요.'};
      const axe=turn===2?'iron_axe':turn===5?'great_waraxe':undefined;
      if(axe&&playable(axe))return {id:'equip',from:showCard(axe),text:'도끼를 장착해 비늘 견습룡을 위협하는 적을 제거하세요.'};
    }
    const recruit=own.board.find(unit=>unit.cardId==='recruit');
    if(recruit&&(turn===4||turn===7)&&playable('battle_cry'))
      return {id:'buff',from:showCard('battle_cry'),to:minion(recruit.instanceId),text:'돌진 주문으로 견습룡의 공격력을 2 높이세요.'};
  }
}

type Point={x:number;y:number};
type GuideFrame={step:Step;from?:Point;to?:Point;radius:number;waiting?:boolean};
function targetRect(field:HTMLElement,selector:string){
  const node=field.querySelector(selector),rect=node?.getBoundingClientRect();
  return rect?.width&&rect.height&&visible(node)?rect:undefined;
}
const middle=(rect:DOMRect):Point=>({x:rect.left+rect.width/2,y:rect.top+rect.height/2});
function overlaps(a:DOMRect,b:DOMRect){
  return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}

function measureGuide(state:GameState,index:number,field:HTMLElement,shown:Set<string>):GuideFrame|undefined{
  const next=nextStep(state,index,field,shown);
  if(!next)return;
  const covers=(rect:DOMRect)=>[...field.querySelectorAll(
    '.own-hand[data-hand-open=true]:not([data-hand-obscured=true]) .battle-hand .battle-card',
  )].some(card=>visible(card)&&overlaps(card.getBoundingClientRect(),rect));
  const sourceRect=targetRect(field,next.from);
  const mustFold=Boolean(sourceRect&&['first-attack','charge-clear','weapon-attack'].includes(next.id)&&covers(sourceRect));
  const step=mustFold?{...next,from:hand,text:'손패를 접은 뒤 공격하세요.'}
    :next.from===hand?{...next,text:'손패를 눌러 카드를 펼쳐 보세요.'}:next;
  // A folded hand is a tap target. A card's drag destination only makes sense once it is visible.
  const dragTarget=step.from===hand?undefined:step.to;
  const source=mustFold?targetRect(field,hand):sourceRect,target=dragTarget?targetRect(field,dragTarget):source;
  if(!source||!target)return;
  const stat=step.id==='attack-stat'||step.id==='health-stat';
  const compact=window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
  if(index===1&&stat&&compact){
    if(covers(target))
      return {step,radius:0,waiting:true};
  }
  const radius=stat?Math.hypot(target.width,target.height)/2+4:Math.min(34,Math.max(22,Math.min(target.width,target.height)*.45));
  const to=middle(target);
  if(stat){
    const side=step.id==='attack-stat'?-1:1;
    return {step,from:{x:to.x+side*(radius+36),y:to.y-radius-30},to,radius};
  }
  const origin=middle(source);
  const center={x:window.innerWidth/2,y:window.innerHeight*.46};
  const from=dragTarget&&Math.hypot(origin.x-to.x,origin.y-to.y)>radius+30?origin:
    Math.hypot(center.x-to.x,center.y-to.y)>radius+35?center:{x:to.x,y:to.y-65};
  return {step,from,to,radius};
}

export function TutorialGuide({field,state,index,shown,intro,dismissIntro,remember}:{field:HTMLElement;state:GameState;index:number;shown:Set<string>;intro:string;dismissIntro:()=>void;remember:()=>void}){
  const [frame,setFrame]=useState<GuideFrame>();
  useEffect(()=>{
    const update=()=>{
      const frame=measureGuide(state,index,field,shown);
      setFrame(old=>old&&frame&&old.step.id===frame.step.id&&old.step.text===frame.step.text&&
        old.from?.x===frame.from?.x&&old.from?.y===frame.from?.y&&old.to?.x===frame.to?.x&&old.to?.y===frame.to?.y&&old.radius===frame.radius&&old.waiting===frame.waiting?old:frame);
    };
    update();
    const handObserver=new MutationObserver(update);
    handObserver.observe(field,{subtree:true,attributes:true,attributeFilter:['data-hand-open','data-hand-obscured']});
    const timer=setInterval(update,100);
    return()=>{handObserver.disconnect();clearInterval(timer);};
  },[field,state,index,shown]);
  if(intro&&!field.querySelector('.battle-opening'))return <Explanation field={field} id="intro" text={intro} advance={dismissIntro}/>;
  if(index===5&&state.phase==='mulligan')
    return <p role="status" className="adventure-training-hint tutorial-mulligan-hint">바꿀 카드를 누른 뒤 확정을 누르세요. 1마나 카드를 남기면 첫 턴부터 움직일 수 있어요.</p>;
  if(!frame)return null;
  const {step,from,to,radius}=frame;
  if(frame.waiting)return <p role="status" className="adventure-training-hint" data-tutorial-guide-waiting={step.id}>손패를 접으면 수치 설명을 이어 볼 수 있어요.</p>;
  if(!from||!to)return null;
  const length=Math.hypot(to.x-from.x,to.y-from.y);
  const start=length>36?18/length:0;
  const stop=Math.max(start,1-(radius+2)/Math.max(1,length));
  const at=(fraction:number)=>({x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction});
  return <div className="tutorial-guide" data-tutorial-guide={step.id}>
    {step.reading?<Explanation field={field} key={step.id} id={step.id} text={step.text} advance={()=>{
      if(shown.has(step.id))return;
      shown.add(step.id);
      setFrame(measureGuide(state,index,field,shown));
      remember();
    }}/>:<p role="status" className="adventure-training-hint">{step.text}</p>}
    <svg aria-hidden="true">
      <defs><marker id="tutorial-guide-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
        <path d="M0 0 10 5 0 10Z" fill="currentColor"/>
      </marker></defs>
      <circle cx={to.x} cy={to.y} r={radius} fill="none"/>
      <line x1={at(start).x} y1={at(start).y} x2={at(stop).x} y2={at(stop).y} markerEnd="url(#tutorial-guide-arrow)"/>
    </svg>
  </div>;
}

function Explanation({field,id,text,advance}:{field:HTMLElement;id:string;text:string;advance:()=>void}){
  const [clipPath,setClipPath]=useState<string>();
  useLayoutEffect(()=>{
    const toggle=field.querySelector<HTMLButtonElement>(hand);
    if(!toggle||toggle.disabled||!visible(toggle))return;
    const update=()=>{
      const {left,top,right,bottom}=toggle.getBoundingClientRect();
      // Leave the real hand toggle reachable without forwarding the reading gesture.
      setClipPath(`polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0,
        ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px, 0 0)`);
    };
    update();
    const observer=new ResizeObserver(update);
    observer.observe(field);observer.observe(toggle);
    window.addEventListener('resize',update);
    return()=>{observer.disconnect();window.removeEventListener('resize',update);};
  },[field]);

  return <button type="button" autoFocus className="tutorial-explanation" data-tutorial-explanation={id} style={{clipPath}}
    onClick={event=>{event.stopPropagation();advance();}}>
    <span className="adventure-training-hint">{text}<small>눌러서 계속</small></span>
  </button>;
}
