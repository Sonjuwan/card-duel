/// <reference types="vite/client" />
import type {CSSProperties} from 'react';
import landscapes from './dawn-landscapes.json' with {type:'json'};
import definitions from '../../../data/progression/reward-road-themes.json';
import {activeRewardPath,ORIGINAL_REWARD_PATH} from '../../../packages/reward-road.ts';
import type {AccountProfile,GrowthView} from '../../../packages/account-protocol.ts';

type Artwork={desktop:string;mobile?:string};
type SceneLayer={kind:string;x:number;y:number;width:number;height:number;seconds:number;phase:number;artwork?:string};
type HomeScene=Artwork&{shade:string;layers:SceneLayer[]};
type RoadScene=Artwork&{crest:string;crestImage?:string;light:string;metal:string;depth:string;accent:string};
type Theme={set:string;name:string;theme:string;home?:HomeScene;road?:RoadScene};
type HomeWorld={id:string;theme:string;name:string;scene:HomeScene;picture?:Artwork};

const assets=import.meta.glob<string>('./assets/worlds/*.{webp,png}',{eager:true,import:'default',query:'?inline'});
const source=(name?:string)=>name?assets['./assets/worlds/'+name]:undefined;
const themes:Readonly<Partial<Record<string,Theme>>>=definitions;
const base=definitions.original;
const getTheme=(id:string)=>Object.hasOwn(themes,id)?themes[id]:undefined;
function art(files:Artwork){
  const desktop=source(files.desktop);
  return desktop?{desktop,mobile:source(files.mobile)??desktop}:undefined;
}

const image=(url?:string)=>url?`url("${url}")`:'none';
export function homeTheme(profile?:AccountProfile,growth?:GrowthView):HomeWorld{
  const id=(profile&&growth?activeRewardPath(profile,growth).path.id:profile?.rewardRoad?.selectedPathId)??ORIGINAL_REWARD_PATH;
  const theme=getTheme(id),picture=theme?.home&&art(theme.home);
  if(picture&&theme?.home)return {id,theme:theme.theme,name:theme.name,scene:theme.home,picture};
  return {id:ORIGINAL_REWARD_PATH,theme:base.theme,name:base.name,scene:base.home,picture:art(base.home)};
}

const prairieBoards=import.meta.glob<string>('./assets/prairie-boards/*.webp',{eager:true,import:'default',query:'?inline'});

export function prairieBoardArt(stage:number):string|undefined {
  return prairieBoards[`./assets/prairie-boards/stage-${String(stage).padStart(2,'0')}.webp`];
}

const dawnLandscapes=import.meta.glob<string>('./assets/dawn-landscapes/*.{webp,png}',{eager:true,import:'default',query:'?inline'});
const dawnLayerKinds:Record<string,string>={mist:'mist',smoke:'mist',grass:'ash',cloth:'ash',lights:'torch',embers:'kiln',water:'reflection'};
export function dawnLandscape(stage=0):HomeWorld{
  const entry=landscapes.scenes.find(scene=>scene.stage===stage);
  if(!entry)return homeTheme();
  const desktop=dawnLandscapes['./assets/dawn-landscapes/'+entry.image.split('/').at(-1)];
  if(!desktop)return homeTheme();
  return {id:entry.id,theme:base.theme,name:entry.name,picture:{desktop,mobile:desktop},scene:{
    desktop,shade:base.home.shade,layers:entry.layers.map(({type,x,y,rx,ry},index)=>({
      kind:dawnLayerKinds[type],x:x*100,y:y*100,width:rx*200,height:ry*200,
      seconds:landscapes.loopMs/1000,phase:index*.7,
    })),
  }};
}

export function baseHomeArtwork(){return art(base.home);}
export function layerArtwork(name?:string){const url=source(name);return url?image(url):undefined;}

export function rewardTheme(id:string){
  const theme=getTheme(id),scene=theme?.road;
  const selected:RoadScene=scene&&art(scene)?scene:base.road;
  const picture=art(selected);
  const crest=layerArtwork(selected.crestImage);
  return {theme:selected===scene?theme?.theme:base.theme,crest:crest?'image':selected.crest,style:{
    '--road-desktop':image(picture?.desktop),'--road-mobile':image(picture?.mobile),
    '--road-crest-art':crest,
    '--road-light':selected.light,'--road-metal':selected.metal,'--road-depth':selected.depth,'--road-active':selected.accent,
  } as CSSProperties};
}
