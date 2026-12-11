import {useId,useLayoutEffect,useRef} from 'react';
import type {RefObject} from 'react';
import type {Catalog,PlayerId,Target} from '../../../packages/engine/src/index.ts';
import type {PlaybackCue} from './battle-playback.ts';
import type {PresentationFrame} from './battle-presentation-plan.ts';
import type {BattleAnimation} from '../../../packages/protocol.ts';
import {BattleCard} from './battle-pieces.tsx';
import {elementFor} from './battle-fx.tsx';
import {prepareFxGhost} from './battle-fx-ghost.ts';
import {playBattleSound,playKeywordSound} from './battle-sound.ts';
import {animationTheme} from './battle-fx-model.ts';
import {useLeftRevealPosition} from './summon-reveal.tsx';

type Arena=RefObject<HTMLDivElement|null>;
type Point={x:number;y:number;scale:number};
const distance=(a:number,b:number,p:number)=>a+(b-a)*p;
function center(element:HTMLElement,arena:DOMRect):Point{
  const box=element.getBoundingClientRect();
  return {x:box.left+box.width/2-arena.left,y:box.top+box.height/2-arena.top,scale:1};
}

export function BattleAim({aim,animation,arena,seat}:{aim:NonNullable<PresentationFrame['aim']>;animation:BattleAnimation;arena:Arena;seat:PlayerId}){
  const line=useRef<SVGLineElement>(null),marker=useId();
  const attack=animation.kind==='attack'||animation.kind==='heroAttack';
  useLayoutEffect(()=>{
    const field=arena.current,node=line.current;
    if(!field||!node)return;
    const side=animation.actor===seat?'self':'enemy';
    const source=animation.attackerId?elementFor(field,{kind:'minion',instanceId:animation.attackerId},seat)
      :animation.kind==='power'?field.querySelector<HTMLElement>(`.${side}-hero-zone .hero-power`)
      :animation.ranged?field.querySelector<HTMLElement>(`.${side}-hero-zone .weapon-slot.equipped`)
      :elementFor(field,{kind:'hero',player:animation.actor},seat);
    const target=elementFor(field,aim.target,seat);
    if(!source||!target)return;
    const start=performance.now(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf=0;
    const paint=(now:number)=>{
      const rect=field.getBoundingClientRect(),from=center(source,rect),to=center(target,rect);
      const progress=Math.max(0,Math.min(1,(now-start)/aim.duration));
      const growth=aim.phase==='draw'&&!reduced?progress:1;
      node.setAttribute('x1',String(from.x));node.setAttribute('y1',String(from.y));
      node.setAttribute('x2',String(distance(from.x,to.x,growth)));node.setAttribute('y2',String(distance(from.y,to.y,growth)));
      node.style.opacity=String(aim.phase==='fade'?1-progress:1);
      raf=requestAnimationFrame(paint);
    };
    paint(start);
    return()=>cancelAnimationFrame(raf);
  },[aim,animation,arena,seat]);
  return <svg className={`aim-overlay playback-aim${attack?' attack-aim':''}${animation.cardId==='ice_shard'?' frost-aim':''}`}
    data-ai-aim={aim.phase} data-aim-source={animation.attackerId??(animation.ranged?'weapon':animation.kind)}
    data-aim-target={aim.target.kind==='hero'?`hero:${aim.target.player}`:aim.target.instanceId} aria-hidden="true">
    <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
      <path d="M0 0 10 5 0 10Z" fill="currentColor"/>
    </marker></defs>
    <line ref={line} markerEnd={animation.ranged?undefined:`url(#${marker})`} stroke="currentColor" strokeWidth={animation.ranged?4:7} strokeLinecap="round"/>
  </svg>;
}

export function KeywordGains({cue,arena}:{cue:PlaybackCue;arena:Arena}){
  useLayoutEffect(()=>{
    const field=arena.current;
    if(!field)return;
    const animations:Animation[]=[];
    const sounds:ReturnType<typeof setTimeout>[]=[];
    for(const {instanceId,keyword} of cue.keywords??[]){
      const unit=elementFor(field,{kind:'minion',instanceId},cue.after.seat);
      if(!unit)continue;
      if(keyword==='taunt')sounds.push(setTimeout(()=>playKeywordSound(keyword),Math.max(0,cue.duration-20)));
      else playKeywordSound(keyword);
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
      const shield=keyword==='taunt'?unit.querySelector<HTMLElement|SVGElement>('.minion-taunt-frame'):null;
      if(shield)animations.push(shield.animate([
        {clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}
      ],{duration:Math.max(1,cue.duration-20),easing:'ease-out',fill:'backwards'}));
      const glow=keyword==='taunt'?'#fbdf99':'#c2f6ff';
      animations.push(unit.animate([
        {outline:`1px solid ${glow}`,outlineOffset:'5px',filter:'brightness(1)'},
        {outline:`3px solid ${glow}`,outlineOffset:keyword==='taunt'?'0px':'-3px',filter:'brightness(1.45)',offset:.25},
        {outline:'1px solid transparent',outlineOffset:'0px',filter:'brightness(1)'}
      ],{duration:cue.duration}));
    }
    return()=>{for(const animation of animations)animation.cancel();for(const sound of sounds)clearTimeout(sound);};
  },[cue,arena]);
  return null;
}

export function RangedProjectile({cue,motion,arena}:{cue:PlaybackCue;motion:NonNullable<PresentationFrame['motion']>;arena:Arena}){
  const shot=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const node=shot.current,field=arena.current;
    if(!node||!field||!motion.target)return;
    const side=cue.animation.actor===cue.before.seat?'self':'enemy';
    const source=field.querySelector<HTMLElement>(`.${side}-hero-zone .weapon-slot.equipped`)??elementFor(field,{kind:'hero',player:cue.animation.actor},cue.before.seat);
    const target=elementFor(field,motion.target,cue.before.seat);
    if(!source||!target)return;
    const bounds=field.getBoundingClientRect(),a=center(source,bounds),b=center(target,bounds);
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    if(motion.kind==='prepare'){
      const aim=node.animate([
        {transform:`translate(${a.x}px,${a.y}px) rotate(${angle}rad) scale(.5)`,opacity:.15},
        {transform:`translate(${a.x}px,${a.y}px) rotate(${angle}rad) scale(1.2)`,opacity:.9}
      ],{duration:motion.duration,fill:'both'});
      return()=>aim.cancel();
    }
    const travel=node.animate([
      {transform:`translate(${a.x}px,${a.y}px) rotate(${angle}rad)`,opacity:1},
      {transform:`translate(${b.x}px,${b.y}px) rotate(${angle}rad)`,opacity:1}
    ],{duration:motion.duration,fill:'both'});
    return()=>travel.cancel();
  },[cue,motion,arena]);
  if(motion.kind!=='projectile'&&motion.kind!=='prepare')return null;
  return <div className="battle-fx-layer" data-ranged-motion={motion.kind}>
    <div ref={shot} className={motion.kind==='prepare'?'battle-ranged-charge':'battle-ranged-projectile'} aria-hidden="true"/>
  </div>;
}

/** One clone owns the attacking visual until the live board card takes it back. */
export function PresentationAttack({cue,motion,arena}:{
  cue:PlaybackCue;motion:NonNullable<PresentationFrame['motion']>;arena:Arena;
}){
  const layer=useRef<HTMLDivElement>(null);
  const phase=useRef({motion,started:performance.now()});
  useLayoutEffect(()=>{phase.current={motion,started:performance.now()};},[motion]);
  useLayoutEffect(()=>{
    const board=arena.current,overlay=layer.current;
    if(!board||!overlay)return;
    const a=cue.animation,seat=cue.before.seat;
    const actor:Target=a.attackerId?{kind:'minion',instanceId:a.attackerId}:{kind:'hero',player:a.actor};
    const source=elementFor(board,actor,seat);
    if(!source)return;
    const box=source.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const ghost=source.cloneNode(true) as HTMLElement;
    prepareFxGhost(ghost);
    for(const attr of ['data-preview-minion','data-preview-card','data-action-source'])ghost.removeAttribute(attr);
    ghost.classList.add('fx-actor','presentation-actor');
    ghost.classList.remove('is-ready','is-targeted','is-selected','is-hit','is-entering');
    ghost.style.width=box.width+'px';ghost.style.height=box.height+'px';ghost.style.boxSizing='border-box';
    const appearance=getComputedStyle(source);
    ghost.style.borderRadius=appearance.borderRadius;
    ghost.style.borderWidth=appearance.borderWidth;
    for(const selector of ['.hero-emblem','.minion-medallion','.minion-outline','.minion-statline','.hero-health','.hero-armor','.hero-attack']){
      const original=source.querySelector<HTMLElement>(selector),copy=ghost.querySelector<HTMLElement>(selector);
      if(!original||!copy)continue;
      const measured=original.getBoundingClientRect();
      Object.assign(copy.style,{position:'absolute',inset:'auto',left:`${measured.left-box.left}px`,top:`${measured.top-box.top}px`,
        width:`${measured.width}px`,height:`${measured.height}px`,maxWidth:'none',maxHeight:'none',margin:'0',transform:'none',scale:'1'});
      const oldArt=original.querySelector<HTMLElement>('.painted-art'),newArt=copy.querySelector<HTMLElement>('.painted-art');
      if(oldArt&&newArt){const style=getComputedStyle(oldArt);newArt.style.backgroundSize=style.backgroundSize;newArt.style.backgroundPosition=style.backgroundPosition;}
    }
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let actual:HTMLElement|undefined;
    let pos=center(source,board.getBoundingClientRect()),lastHome=pos;
    let start=performance.now(),from=pos,current:typeof motion|undefined,raf=0,done=false;
    const handoff=()=>{
      actual?.removeAttribute('data-fx-owned');
      ghost.remove();
      done=true;
    };
    const paint=(now:number)=>{
      const {motion:state,started}=phase.current,rect=board.getBoundingClientRect();
      const live=elementFor(board,actor,seat);
      if(live!==actual){
        actual?.removeAttribute('data-fx-owned');
        actual=live;
        if(!reduced)actual?.setAttribute('data-fx-owned','');
      }
      if(live)lastHome=center(live,rect);
      if(current!==state){
        current=state;start=started;from=pos;
        if(state.kind==='lunge'){
          const owner=a.actor===seat?cue.before.state?.self:cue.before.state?.opponent;
          playBattleSound(a,animationTheme(a,undefined,owner?.heroClass),'lunge');
        }
      }
      const target=state.target&&elementFor(board,state.target,seat);
      const aim=target?center(target,rect):pos;
      const progress=state.duration>0?Math.min(1,Math.max(0,(now-start)/state.duration)):1;
      const returning=state.kind==='return'||state.kind==='cancel';
      let dest=lastHome,amount=progress;
      if(state.kind==='prepare'){
        dest={x:distance(lastHome.x,aim.x,a.attackerId?-.095:.12),y:distance(lastHome.y,aim.y,a.attackerId?-.095:.12),scale:1};
        const advance=Math.min(1,progress/.38);
        amount=advance*(2-advance);
      }else if(state.kind==='lunge'||state.kind==='contact'){
        dest={x:distance(lastHome.x,aim.x,.96),y:distance(lastHome.y,aim.y,.96),scale:1};
        amount=state.kind==='contact'?1:progress*progress;
      }else amount=1-(1-progress)*(1-progress);
      pos={x:distance(from.x,dest.x,amount),y:distance(from.y,dest.y,amount),scale:distance(from.scale,dest.scale,amount)};
      if(!reduced){
        ghost.style.transform='translate('+ (pos.x-box.width/2)+'px,'+(pos.y-box.height/2)+'px) scale('+pos.scale+')';
        ghost.style.opacity=!live&&returning?String(1-progress):'1';
      }
      if(returning&&progress>=1){handoff();return;}
      raf=requestAnimationFrame(paint);
    };
    if(!reduced)overlay.append(ghost);
    paint(performance.now());
    return()=>{cancelAnimationFrame(raf);if(!done)handoff();};
  },[cue,arena]);
  return <div ref={layer} className="battle-fx-layer presentation-motion" data-motion={motion.kind}
    data-motion-ms={motion.duration} data-motion-target={motion.target?.kind==='minion'?motion.target.instanceId:motion.target?.player}
    inert aria-hidden="true"/>;
}

export function PresentationSecret({secret,arena,catalog,seat}:{
  secret:NonNullable<PresentationFrame['secret']>;arena:Arena;catalog:Catalog;seat:PlayerId;
}){
  const card=secret.kind==='icon'?undefined:catalog[secret.cardId];
  const overlay=useRef<HTMLDivElement>(null);
  useLeftRevealPosition(arena,overlay,secret);
  // The live secret icon handles the first beat; no card face appears there.
  if(secret.kind==='icon')return null;
  return <div ref={overlay} className="summon-reveal triggered-secret-card"
    style={{'--summon-reveal-time':`${secret.revealMs??4200}ms`,'--summon-reveal-edge':`${secret.edgeMs??200}ms`} as React.CSSProperties}
    data-secret-phase={secret.kind} data-secret-side={secret.side===seat?'own':'enemy'} inert aria-hidden="true">
    {card?.kind==='secret'?<BattleCard card={card} displayOnly/>:<strong>비밀 발동</strong>}
  </div>;
}
