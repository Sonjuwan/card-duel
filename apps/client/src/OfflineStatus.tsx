import {useEffect,useLayoutEffect,useRef,useState} from 'react';

export function OfflineStatus(){
  const [status,setStatus]=useState('오프라인 솔로 지원');
  const [buttons,setButtons]=useState<{id:string;text:string}[]>([]);
  useEffect(()=>{
    const banner=document.getElementById('solo-app-banner');
    const message=document.getElementById('solo-app-status');
    if(!banner||!message)return;
    const sync=()=>{
      setStatus(message.textContent?.trim()||'오프라인 솔로 지원');
      setButtons(['solo-app-install','solo-app-install-help','solo-app-check-update'].flatMap(id=>{
        const button=document.getElementById(id);
        return button&&!button.hidden?[{id,text:button.textContent?.trim()??''}]:[];
      }));
    };
    sync();
    const observer=new MutationObserver(sync);
    observer.observe(banner,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    return ()=>observer.disconnect();
  },[]);
  return <div className="offline-settings-status">
    <small role="status">{status}</small>
    <div className="controls">{buttons.map(({id,text})=><button key={id} type="button" className="secondary" onClick={()=>document.getElementById(id)?.click()}>{text}</button>)}</div>
  </div>;
}

export function InlineOfflineNotice({onUrgentChange}:{onUrgentChange?:(urgent:boolean)=>void}={}){
  const slot=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const banner=document.getElementById('solo-app-banner');
    const parent=banner?.parentNode;
    if(!slot.current||!banner||!parent)return;
    const next=banner.nextSibling;
    // Retain the shell's live status, buttons and listeners while a screen displays it inline.
    slot.current.append(banner);
    const sync=()=>onUrgentChange?.(!banner.hidden&&banner.dataset.urgent==='true');
    sync();
    const observer=onUrgentChange?new MutationObserver(sync):null;
    observer?.observe(banner,{attributes:true,attributeFilter:['hidden','data-urgent']});
    return ()=>{
      observer?.disconnect();
      parent.insertBefore(banner,next?.parentNode===parent?next:null);
    };
  },[onUrgentChange]);
  return <div className="inline-offline-notice" ref={slot}/>;
}
