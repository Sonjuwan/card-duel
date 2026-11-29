import {HERO_CLASSES} from '../engine/src/index.ts';
import {dawnCrossroads} from './design.ts';

const types=[0,1,2,3];
const professions=HERO_CLASSES.map((_,index)=>index);
const variants=[1,2,3,4,5];
function randomStream(...keys:number[]){
  let state=2166136261;
  for(const key of keys)state=Math.imul(state^key,16777619)>>>0;
  return ()=>{
    state=(state+0x6d2b79f5)>>>0;
    let n=Math.imul(state^(state>>>15),state|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
}
function shuffled<T>(items:readonly T[],random:()=>number):T[]{
  const bag=[...items];
  for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [bag[i],bag[j]]=[bag[j],bag[i]];
  }
  return bag;
}

export interface DawnCombo {classIndex:number;typeIndex:number}
export function adventureOrder(seed:number,stage:number):DawnCombo[]{
  const random=randomStream(seed,stage,1);
  const classOrder=shuffled(professions,random);
  const typeOrder=shuffled(types,random);
  const order:DawnCombo[]=[];
  for(const round of types){
    const remaining=shuffled(classOrder.map((classIndex,offset)=>({classIndex,typeIndex:typeOrder[(offset+round)%4]})),random);
    while(remaining.length){
      const last=order.at(-1),previous=order.at(-2);
      const index=remaining.findIndex(combo=>combo.classIndex!==last?.classIndex&&
        (combo.typeIndex!==last?.typeIndex||combo.typeIndex!==previous?.typeIndex));
      const alternative=remaining.findIndex(combo=>combo.classIndex!==last?.classIndex);
      const [combo]=remaining.splice(index>=0?index:Math.max(0,alternative),1);
      order.push(combo);
    }
  }
  return order;
}
function variantAt(seed:number,mode:number,stage:number,position:number,attempt:number){
  const cycle=Math.floor(attempt/variants.length);
  const bag=shuffled(variants,randomStream(seed,mode,stage,position,cycle));
  if(cycle>0&&bag[0]===shuffled(variants,randomStream(seed,mode,stage,position,cycle-1)).at(-1)){
    [bag[0],bag[1]]=[bag[1],bag[0]];
  }
  return bag[attempt%variants.length];
}
export function adventureOpponent(seed:number,stage:number,position:number,attempt:number){
  const combo=adventureOrder(seed,stage)[position];
  return describe(combo,variantAt(seed,3,stage,position,attempt));
}
const arenaCombos=professions.flatMap(classIndex=>types.map(typeIndex=>({classIndex,typeIndex})));
export function arenaOpponent(seed:number,attempt:number){
  const cycle=Math.floor(attempt/arenaCombos.length);
  const random=randomStream(seed,2,cycle);
  const remaining=shuffled(arenaCombos,random);
  const previous=cycle>0?arenaOrder(seed,cycle-1).at(-1):undefined;
  const order:DawnCombo[]=[];
  while(remaining.length){
    const last=order.at(-1)??previous;
    const index=remaining.findIndex(combo=>combo.classIndex!==last?.classIndex);
    order.push(remaining.splice(Math.max(0,index),1)[0]);
  }
  const combo=order[attempt%arenaCombos.length];
  return describe(combo,variantAt(seed,4,0,combo.classIndex*4+combo.typeIndex,cycle));
}
function arenaOrder(seed:number,cycle:number):DawnCombo[]{
  return shuffled(arenaCombos,randomStream(seed,2,cycle));
}
function describe(combo:DawnCombo,variant:number){
  const {classIndex,typeIndex}=combo;
  return {classIndex,typeIndex,variant,heroClass:HERO_CLASSES[classIndex],archetype:dawnCrossroads.archetypes[typeIndex],slot:`c${classIndex+1}_a${typeIndex+1}_v${variant}`};
}
