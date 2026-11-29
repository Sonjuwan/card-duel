import {useLayoutEffect,useState} from 'react';
import {createPortal} from 'react-dom';

type Box={left:number;top:number;width:number;height:number};
type Layout={box?:Box;end?:Box;bottom:boolean;left:boolean;host?:HTMLDialogElement};
function bounds(selector?:string):Box|undefined{
  if(!selector)return;
  for(const item of document.querySelectorAll<HTMLElement>(selector)){
    const {left,top,width,height}=item.getBoundingClientRect();
    if(width&&height&&getComputedStyle(item).visibility!=='hidden'&&left<innerWidth&&top<innerHeight&&left+width>0&&top+height>0)
      return {left:Math.max(0,left),top:Math.max(0,top),width:Math.min(width,innerWidth-Math.max(0,left)),height:Math.min(height,innerHeight-Math.max(0,top))};
  }
}
export function TutorialOverlay({heading,title,instruction,target,destination,showArrow,detail,controls,next}:{
  heading:string;title:string;instruction:string;target?:string;destination?:string;showArrow:boolean;detail?:string;
  controls:React.ReactNode;next?:()=>void;
}){
  const [layout,setLayout]=useState<Layout>({bottom:false,left:false});
  useLayoutEffect(()=>{
    const adjust=()=>{
      const box=bounds(target),end=showArrow?bounds(destination):undefined;
      const open=document.querySelector<HTMLDialogElement>('.tutorial-stage dialog[open]');
      const bottom=Boolean(box&&box.top+box.height/2<innerHeight*.43);
      const left=Boolean(box&&box.left+box.width/2>innerWidth*.54);
      setLayout(old=>{
        const next={box,end,bottom,left,host:open??undefined};
        return old.host===next.host&&JSON.stringify({...old,host:undefined})===JSON.stringify({...next,host:undefined})?old:next;
      });
    };
    adjust();
    const tick=setInterval(adjust,100);
    addEventListener('resize',adjust);
    return()=>{clearInterval(tick);removeEventListener('resize',adjust);};
  },[target,destination,showArrow]);
  const {box,end,host}=layout;
  const panel=<section className="tutorial-guide" data-bottom={layout.bottom} data-left={layout.left} aria-label="튜토리얼 안내">
    <small>{heading}</small><h2>{title}</h2><p>{instruction}</p>
    {detail&&<p className="tutorial-hint" role="status">{detail}</p>}
    {next&&<button type="button" onClick={next}>다음</button>}
    <div className="tutorial-actions">{controls}</div>
  </section>;
  return <>
    {box&&!host&&<div className="tutorial-spot" aria-hidden="true" style={box}/>}
    {box&&end&&!host&&<svg className="tutorial-arrow" aria-hidden="true"><defs><marker id="tutorial-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10Z" fill="#f8d38c"/></marker></defs>
      <line x1={box.left+box.width/2} y1={box.top+box.height/2} x2={end.left+end.width/2} y2={end.top+end.height/2} markerEnd="url(#tutorial-tip)"/></svg>}
    {host?createPortal(panel,host):panel}
  </>;
}
