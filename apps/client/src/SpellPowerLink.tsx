import {useLayoutEffect,useState} from 'react';
import type {RefObject} from 'react';
import type {Catalog,Minion} from '../../../packages/engine/src/index.ts';
import {activeSpellPower} from './spell-power-cues.ts';

type Point={x:number;y:number};
export function SpellPowerLink({arena,board,catalog}:{arena:RefObject<HTMLDivElement|null>;board:readonly Minion[];catalog:Catalog}){
  const [geometry,setGeometry]=useState<{sources:Point[];targets:Point[]}>();
  useLayoutEffect(()=>{
    const root=arena.current;
    if(!root)return;
    const bounds=root.getBoundingClientRect();
    const center=(node:Element)=>{
      const box=node.getBoundingClientRect();
      return {x:box.left+box.width/2-bounds.left,y:box.top+box.height/2-bounds.top};
    };
    const sources=board.filter(unit=>activeSpellPower([unit],catalog).bonus>0).flatMap(unit=>{
      const icon=root.querySelector(`[data-preview-minion="${CSS.escape(unit.instanceId)}"] .minion-medallion`);
      return icon?[center(icon)]:[];
    });
    const targets=[...root.querySelectorAll('.own-hand [data-spell-powered] .hand-spell-power')]
      .filter(node=>node.getClientRects().length).map(center);
    setGeometry({sources,targets});
  },[arena,board,catalog]);
  if(!geometry)return null;
  return <svg aria-hidden="true" className="spell-power-link">
    {geometry.sources.map(({x,y},i)=><g key={i}><circle cx={x} cy={y} r="15"/>
      {geometry.targets.map((target,j)=><path key={j} d={`M ${x} ${y} Q ${x} ${target.y} ${target.x} ${target.y}`}/>)}
    </g>)}
  </svg>;
}
