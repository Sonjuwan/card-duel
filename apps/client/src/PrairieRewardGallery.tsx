import {useEffect,useRef,useState} from 'react';
import type {Card,Catalog} from '../../../packages/engine/src/index.ts';
import {BattleCard} from './battle-pieces.tsx';
import {CollectionBook,CollectionDetailDialog,showCollectionDetail} from './collection-book.tsx';

const compactLandscape='(orientation:landscape) and (max-height:540px)';
const filters={all:'전체',hero:'직업',neutral:'공용'} as const;
type Filter=keyof typeof filters;

export function PrairieRewardGallery({stage,name,rewardIds,cleared,catalog,label='지역 보상 카드'}:{
  stage:number;name:string;rewardIds:readonly string[];cleared:boolean;catalog:Catalog;label?:string;
}){
  const gallery=useRef<HTMLDialogElement>(null);
  const detail=useRef<HTMLDialogElement>(null);
  const [filter,setFilter]=useState<Filter>('all');
  const [page,setPage]=useState(0);
  const [inspected,setInspected]=useState<Card>();
  const [size,setSize]=useState(()=>window.matchMedia(compactLandscape).matches?4:8);
  useEffect(()=>{
    const query=window.matchMedia(compactLandscape);
    const change=()=>setSize(query.matches?4:8);
    query.addEventListener('change',change);
    return ()=>query.removeEventListener('change',change);
  },[]);
  const cards=rewardIds.map(id=>catalog[id]).filter((card):card is Exclude<Card,{kind:'coin'}>=>!!card&&card.kind!=='coin');
  const neutralCount=cards.filter(card=>card.class==='neutral').length;
  const filtered=cards.filter(card=>filter==='all'||(card.class==='neutral')===(filter==='neutral'));
  const pages=Math.max(1,Math.ceil(filtered.length/size));
  const current=Math.min(page,pages-1);
  return <>
    <button type="button" className="secondary" onClick={()=>gallery.current?.showModal()}>{label}</button>
    <dialog ref={gallery} className="lobby-dialog prairie-reward-gallery" aria-label="지역 보상 카드">
      <header className="prairie-reward-heading">
        <form method="dialog"><button autoFocus>뒤로</button></form>
        <h3>{stage} · {name}</h3>
        <p>소보스 첫 격파 보상 총 {cards.length}장 · 직업 {cards.length-neutralCount}장 · 공용 {neutralCount}장
          {cleared&&' · 보상 획득 완료'}</p>
      </header>
      <div className="prairie-reward-filters" role="group" aria-label="보상 카드 분류">
        {(Object.keys(filters) as Filter[]).map(key=><button key={key} type="button" aria-pressed={filter===key}
          onClick={()=>{setFilter(key);setPage(0);}}>{filters[key]}</button>)}
      </div>
      <CollectionBook cards={filtered.slice(current*size,(current+1)*size)} size={size}
        paging={{page:current,pages,label:`${current+1} / ${pages}`,onPage:setPage}}
        renderCard={card=><div className="collection-item" key={card.id} data-reward-card={card.id}>
          <BattleCard card={card} enabled onClick={()=>{setInspected(card);showCollectionDetail(detail.current,null);}}/>
        </div>}/>
    </dialog>
    <CollectionDetailDialog dialogRef={detail} item={inspected?{card:inspected}:null} catalog={catalog}
      onClosed={()=>setInspected(undefined)}/>
  </>;
}
