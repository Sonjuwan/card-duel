import {dawnPlaytestStorageKey} from './solo-slots.ts';
import {useEffect,useRef,useState} from 'react';

const animationKey='runehall-background-motion-v1';
const historyKey='runehallWallpaper';
export function readBackgroundMotion(){
  try{return localStorage.getItem(dawnPlaytestStorageKey(animationKey))!=='off';}catch{return true;}
}
export function saveBackgroundMotion(animated:boolean){
  try{localStorage.setItem(dawnPlaytestStorageKey(animationKey),animated?'on':'off');return true;}catch{return false;}
}

export function useWallpaperMode(){
  const [open,setOpen]=useState(false),[revealed,setRevealed]=useState(true);
  const trigger=useRef<HTMLElement|null>(null),exit=useRef<HTMLButtonElement>(null);
  const timer=useRef<number|undefined>(undefined),pendingBack=useRef(false);
  const reveal=()=>{
    setRevealed(true);
    window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>setRevealed(false),3000);
  };
  const close=()=>{
    setOpen(false);
    window.clearTimeout(timer.current);
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  };
  const leave=()=>{
    if(history.state?.[historyKey]){
      if(!pendingBack.current){pendingBack.current=true;history.back();}
    }else close();
  };
  const enter=(button:HTMLElement)=>{
    trigger.current=button;
    try{history.pushState({...history.state,[historyKey]:true},'');}catch{/* Escape and the return button still work. */}
    setOpen(true);
    reveal();
    requestAnimationFrame(()=>exit.current?.focus({preventScroll:true}));
  };
  useEffect(()=>{
    // A reload always starts in the lobby, including when invoked from a wallpaper entry.
    if(history.state?.[historyKey]){
      const state={...history.state};
      delete state[historyKey];
      history.replaceState(state,'');
    }
  },[]);
  useEffect(()=>{
    if(!open)return;
    const back=()=>{
      pendingBack.current=false;
      if(!history.state?.[historyKey])close();
    };
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();leave();}
      else reveal();
    };
    window.addEventListener('popstate',back);
    window.addEventListener('keydown',keyboard);
    return ()=>{
      window.removeEventListener('popstate',back);
      window.removeEventListener('keydown',keyboard);
      window.clearTimeout(timer.current);
    };
  },[open]);
  return {open,enter,leave,revealed,reveal,exit};
}
