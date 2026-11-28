import {useEffect,useState} from 'react';
import type {CSSProperties} from 'react';
import {baseHomeArtwork,layerArtwork} from './world-themes.ts';
import type {homeTheme} from './world-themes.ts';

export function RunehallBackdrop({world,animated}:{world:ReturnType<typeof homeTheme>;animated:boolean}){
  const [visible,setVisible]=useState(()=>typeof document==='undefined'||!document.hidden);
  const [fallback,setFallback]=useState(false),[painted,setPainted]=useState<string>();
  useEffect(()=>{
    const sync=()=>setVisible(!document.hidden);
    document.addEventListener('visibilitychange',sync);
    return ()=>document.removeEventListener('visibilitychange',sync);
  },[]);
  const picture=fallback?baseHomeArtwork():world.picture;
  return <div className="rh-live-backdrop" aria-hidden="true" data-home-world={world.id}
    data-motion={animated&&visible&&painted&&!fallback?'running':'paused'} style={{'--rh-scene-shade':world.scene.shade} as CSSProperties}>
    <div className="rh-scene" style={animated&&painted&&!fallback&&world.scene.layers.some(layer=>layer.kind==='wheel')?
      {'--scene-picture':`url("${painted}")`} as CSSProperties:undefined}>
      {picture&&<picture>
        <source media="(max-height: 540px) and (max-width: 1100px)" srcSet={picture.mobile}/>
        <img src={picture.desktop} alt="" draggable={false} onLoad={event=>setPainted(event.currentTarget.currentSrc)} onError={()=>{setPainted(undefined);setFallback(true);}}/>
      </picture>}
      {animated&&!fallback&&painted&&world.scene.layers.map((layer,index)=><span className={`rh-scene-layer rh-layer-${layer.kind}`} key={index} style={{
        left:layer.x+'%',top:layer.y+'%',width:layer.width+'%',height:layer.height+'%',
        '--scene-period':layer.seconds+'s','--scene-phase':-layer.phase+'s',
        backgroundImage:layerArtwork(layer.artwork),
        ...(layer.kind==='wheel'?{
          '--wheel-size':`${10000/layer.width}% ${10000/layer.height}%`,
          '--wheel-origin':`${100*(layer.x-layer.width/2)/(100-layer.width)}% ${100*(layer.y-layer.height/2)/(100-layer.height)}%`,
        }:null)
      } as CSSProperties}/>)}
    </div>
  </div>;
}
