import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

type Box={left:number;top:number;width:number;height:number};
type Layout={box?:Box;end?:Box;bottom:boolean;left:boolean;host?:HTMLDialogElement};
function bounds(selector?:string):Box|undefined{
  if(!selector)return;
  for(const item of document.querySelectorAll<HTMLElement>(selector)){
    const {left,top,right,bottom,width,height}=item.getBoundingClientRect();
    if(width&&height&&getComputedStyle(item).visibility!=='hidden'&&left<innerWidth&&top<innerHeight&&right>0&&bottom>0){
      return {left:Math.max(0,left),top:Math.max(0,top),width:Math.min(right,innerWidth)-Math.max(0,left),height:Math.min(bottom,innerHeight)-Math.max(0,top)};
    }
  }
}
function center(box:Box){return {x:box.left+box.width/2,y:box.top+box.height/2};}
function ring(box:Box){
  const {x,y}=center(box);
  const rx=Math.min(110,Math.max(19,box.width*.57));
  const ry=Math.min(100,Math.max(19,box.height*.59));
  const fit=(value:number,radius:number,limit:number)=>Math.max(radius,Math.min(value,limit-radius));
  return <ellipse className="tutorial-ring" cx={fit(x,rx,innerWidth)} cy={fit(y,ry,innerHeight)} rx={rx} ry={ry}/>;
}
function boldInstruction(text:string){
  const sentences=text.match(/[^.!?。]+[.!?。]*\s*|[.!?。]+/g)??[text];
  return sentences.map((sentence,index)=>index===sentences.length-1?<strong key={index}>{sentence}</strong>:sentence);
}

export function TutorialOverlay({heading,title,instruction,target,destination,detail,practice,continueReading,confirming,onConfirmChange,leave}:{
  heading:string;title:string;instruction:string;target?:string;destination?:string;detail?:string;practice:boolean;
  continueReading?:()=>void;confirming:boolean;onConfirmChange:(value:boolean)=>void;leave:()=>void;
}){
  const [layout,setLayout]=useState<Layout>({bottom:false,left:false});
  const panelRef=useRef<HTMLElement>(null);
  const confirmRef=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    if(confirming)confirmRef.current?.showModal();
  },[confirming]);
  useLayoutEffect(()=>{
    const adjust=()=>{
      const box=bounds(target),end=bounds(destination);
      const host=document.querySelector<HTMLDialogElement>('.tutorial-stage dialog[open]:not(.tutorial-confirm)')??undefined;
      const protectedAreas=practice?['.enemy-hero-zone .hero-portrait','.self-hero-zone .hero-portrait',
        '.enemy-hero-zone .hero-power','.self-hero-zone .hero-power','.own-mana','.end-turn','.folded-hand']
        .map(selector=>bounds(selector)):[];
      const panel=panelRef.current?.getBoundingClientRect();
      const width=panel?.width??Math.min(innerWidth*.43,435),height=panel?.height??130;
      const overlap=(left:boolean,bottom:boolean)=>{
        const x=left?8:innerWidth-width-8,y=bottom?innerHeight-height-8:56;
        return [box,end,...protectedAreas].reduce((area,item,index)=>item?area+(index<2?12:1)*
          Math.max(0,Math.min(x+width,item.left+item.width+8)-Math.max(x,item.left-8))*
          Math.max(0,Math.min(y+height,item.top+item.height+8)-Math.max(y,item.top-8)):area,0);
      };
      setLayout(old=>{
        const corners=[[old.left,old.bottom],[false,false],[true,false],[false,true],[true,true]];
        const [left,bottom]=corners.reduce((best,option)=>overlap(option[0],option[1])+32<overlap(best[0],best[1])?option:best);
        const next={box,end,left,bottom,host};
        return old.host===host&&JSON.stringify({...old,host:undefined})===JSON.stringify({...next,host:undefined})?old:next;
      });
    };
    adjust();
    const tick=setInterval(adjust,80);
    addEventListener('resize',adjust);
    document.addEventListener('fullscreenchange',adjust);
    return()=>{clearInterval(tick);removeEventListener('resize',adjust);document.removeEventListener('fullscreenchange',adjust);};
  },[target,destination,practice]);
  const {box,end,host}=layout;
  const points=box&&end?[center(box),center(end)]:undefined;
  const overlay=<>
    {continueReading&&<button type="button" className="tutorial-reading-surface" aria-label="화면을 터치하여 계속" onClick={event=>{
      event.stopPropagation();
      if(event.detail<=1)continueReading();
    }}/>}
    {box&&<svg className="tutorial-arrow" aria-hidden="true">
      {!host&&<><defs><mask id="tutorial-spot-mask"><rect width="100%" height="100%" fill="white"/>{[box,end].map((item,index)=>item&&<rect key={index} x={item.left} y={item.top} width={item.width} height={item.height} rx="8" fill="black"/>)}</mask></defs>
        <rect width="100%" height="100%" fill="#05081391" mask="url(#tutorial-spot-mask)"/></>}
      {practice&&ring(box)}{practice&&end&&ring(end)}
      {points&&<><defs><marker id="tutorial-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10Z" fill="#eac177"/></marker></defs>
        <line x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y} markerEnd="url(#tutorial-tip)"/></>}
    </svg>}
    <section ref={panelRef} className="tutorial-guide" data-reading={!!continueReading} data-bottom={layout.bottom} data-left={layout.left} aria-label="튜토리얼 안내"
      onClick={continueReading?event=>{event.stopPropagation();if(event.detail<=1)continueReading();}:undefined}>
      <small>{heading}</small><h2>{title}</h2><p>{boldInstruction(instruction)}</p>
      {detail&&<p className="tutorial-hint" role="status">{detail}</p>}
      {continueReading&&<small className="tutorial-continue">화면을 터치하여 계속</small>}
    </section>
    <button type="button" className="tutorial-skip secondary" onClick={()=>onConfirmChange(true)}>튜토리얼 건너뛰기</button>
  </>;
  return <>
    {host?createPortal(overlay,host):overlay}
    {confirming&&<dialog ref={confirmRef} className="tutorial-confirm" aria-labelledby="tutorial-confirm-title"
      onCancel={event=>{event.preventDefault();onConfirmChange(false);}}>
      <h2 id="tutorial-confirm-title">튜토리얼을 건너뛸까요?</h2>
      <p>진행한 실습은 설정에서 이어서 할 수 있습니다.</p>
      <div className="tutorial-actions">
        <button type="button" className="secondary" autoFocus onClick={()=>onConfirmChange(false)}>취소</button>
        <button type="button" onClick={leave}>건너뛰고 메인으로</button>
      </div>
    </dialog>}
  </>;
}
