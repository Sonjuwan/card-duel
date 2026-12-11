import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createHoverTiming, independentActivation } from './hover-timing.ts';
import { HoverContext } from './hover-context.ts';
import type { CardPreview } from './hover-context.ts';
import { CardFace,cardDetailDescription, factionLabel, cardKindLabel, minionTags } from './battle-pieces.tsx';
import { useCardName } from './card-names.ts';
import { keywords,keywordHelp } from './data.ts';
import { cardSetLabel } from './card-sets.ts';
import {BattleCardComparison,currentBattleCardText} from './battle-card-comparison.tsx';
import type {Catalog, Keyword} from '../../../packages/engine/src/index.ts';

export function CardHoverPanel({preview,example=false,battleCatalog}:{preview:CardPreview;example?:boolean;battleCatalog?:Catalog}){
  const {card,minion,weapon,cost,reason}=preview.item;
  const name=useCardName(card);
  const tags=minion?minionTags(minion):[];
  const rarity=card.kind==='coin'?'basic':card.rarity;
  const powers=new Set<Keyword>(minion?minion.keywords??[]:card.kind==='coin'?[]:card.keywords??[]);
  if(minion?.auraCharge)powers.add('charge');if(minion?.auraRush)powers.add('rush');if(minion?.auraWindfury)powers.add('windfury');if(minion?.stealthUntilStartOf!==undefined)powers.add('stealth');
  if(battleCatalog&&!preview.touch){
    const liveText=currentBattleCardText(preview.item);
    const states=minion?tags.filter(tag=>!liveText.includes(tag)):[];
    return <aside className={`card-hover-panel battle-hover-single hover-${preview.side}`} role="tooltip" aria-label={`${name} 확대 카드`} data-hover-preview>
      <div className={`battle-card hover-large-card faction-${card.kind==='coin'?'coin':card.class} kind-${card.kind} rarity-${rarity}`}>
        <CardFace card={card} name={name} cost={cost} attack={minion?.attack??weapon?.attack} health={minion?.health??weapon?.durability}
          showRegionalName copy={[liveText,...states].filter(Boolean).join('\n')||'효과 없음'}/>
      </div>
    </aside>;
  }
  if(battleCatalog)return <aside className={`card-hover-panel comparison-hover hover-${preview.side}`} role="tooltip" aria-label={`${name} 확대 카드`} data-hover-preview>
    <BattleCardComparison item={preview.item} catalog={battleCatalog} showKeywordHelp/>
  </aside>;
  return <aside className={`card-hover-panel hover-${preview.side}${example?' hover-example':''}`} role="tooltip" aria-label={`${name} 확대 카드`} data-hover-preview>
    <div className={`battle-card hover-large-card faction-${card.kind==='coin'?'coin':card.class} kind-${card.kind} rarity-${rarity}`}>
      <CardFace card={card} name={name} cost={cost} attack={minion?.attack??weapon?.attack} health={minion?.health??weapon?.durability}/>
    </div>
    <div className="hover-details"><span className="hover-caption">카드 상세 · {cardSetLabel(card)}</span><strong>{name}</strong><span className="hover-class">{factionLabel(card)} · {cardKindLabel[card.kind]} · {rarity==='legendary'?'전설':rarity==='epic'?'영웅':rarity==='rare'?'희귀':rarity==='common'?'일반':'기본'}</span>
      <div className="hover-description">{cardDetailDescription(card)}{minion?.silenced&&<small>침묵 (원래 카드 효과 제거)</small>}</div>
      {minion&&<div className="hover-live"><b>전장 능력치</b><span>공격 {minion.attack} · 생명력 {minion.health}/{minion.maxHealth}</span>{card.kind==='minion'&&!minion.silenced&&!!((card.spellDamage??0)+(minion.bonusSpellDamage??0))&&<span>주문 공격력 +{(card.spellDamage??0)+(minion.bonusSpellDamage??0)}</span>}{tags.length>0&&<span>{tags.join(' · ')}</span>}</div>}
      {weapon&&<div className="hover-live"><b>장착 중인 능력치</b><span>공격 {weapon.attack} · 내구도 {weapon.durability}</span></div>}
      {powers.size>0&&<dl className="hover-keywords">{[...powers].map(k=><div key={k}><dt>{keywords[k]}</dt><dd>{keywordHelp[k]}</dd></div>)}</dl>}
      {reason&&<small className="hover-reason">{reason}</small>}<small className="hover-dismiss">다른 곳을 터치하거나 Esc로 닫기 · 마우스는 영역 밖으로 이동</small>
    </div>
  </aside>;
}

export function HoverPreviewProvider({children,resetKey,refreshKey,enabled=true,battleCatalog}:{battleCatalog?:Catalog;children:ReactNode;resetKey:string;refreshKey?:number|string;enabled?:boolean}){
  const [preview,setPreview]=useState<CardPreview|null>(null);
  const controls=useMemo(()=>createHoverTiming<CardPreview>(setPreview),[]);
  // Clean synchronously before the next painted board; no stale battle states.
  useLayoutEffect(()=>{controls.clear();},[controls,resetKey]);
  useLayoutEffect(()=>{controls.refresh();},[controls,refreshKey]);
  useEffect(()=>{
    if(!enabled)return;
    let dismissPointer:number|undefined;
    const close=()=>{dismissPointer=undefined;controls.clear();};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
    const outside=(e:PointerEvent)=>{
      if(!e.isPrimary)return;
      dismissPointer=undefined;
      const pinned=controls.dismissPinned();
      if(!pinned?.fromHand||e.pointerType!=='touch'||(e.target instanceof Element&&e.target.closest('.battle-hand [data-preview-card]')))return;
      // This contact dismisses the hand preview. Its release and compatibility
      // click must not fold the hand, toggle a control or end the turn.
      dismissPointer=e.pointerId;
      e.preventDefault();e.stopPropagation();
    };
    const release=(e:PointerEvent)=>{
      if(e.pointerId!==dismissPointer)return;
      e.preventDefault();e.stopPropagation();
    };
    const click=(e:MouseEvent)=>{
      if(dismissPointer===undefined||independentActivation(e))return;
      dismissPointer=undefined;e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('pointerup',release,true);
    window.addEventListener('click',click,true);
    window.addEventListener('pointerdown',outside,true);window.addEventListener('blur',close);window.addEventListener('keydown',key);window.addEventListener('resize',close);
    window.addEventListener('dragstart',close,true);document.addEventListener('visibilitychange',close);
    return()=>{window.removeEventListener('pointerup',release,true);window.removeEventListener('click',click,true);window.removeEventListener('pointerdown',outside,true);window.removeEventListener('blur',close);window.removeEventListener('keydown',key);window.removeEventListener('resize',close);window.removeEventListener('dragstart',close,true);document.removeEventListener('visibilitychange',close);controls.clear();};
  },[controls,enabled]);
  return <HoverContext.Provider value={enabled?controls:null}>{children}{enabled&&preview&&typeof document!=='undefined'&&createPortal(<CardHoverPanel preview={preview} battleCatalog={battleCatalog}/>,document.body)}</HoverContext.Provider>;
}
