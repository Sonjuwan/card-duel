import {regionalCardOrigin} from '../../../packages/campaign/regional-adventure.ts';
import {CardKeywordHelp,cardKeywordTerms} from './card-keyword-help.tsx';
import {canAttackMinion} from '../../../packages/engine/src/index.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import {CardFace,cardDetailDescription,cardKindLabel,factionLabel,minionTags} from './battle-pieces.tsx';
import type {Inspectable} from './battle-pieces.tsx';
import {useCardName} from './card-names.ts';
import {keywords,tribes} from './data.ts';

export function currentBattleCardText({card,minion,spellPower}:Inspectable){
  let liveText=cardDetailDescription(card);
  if(minion?.silenced)liveText='침묵 · 카드 효과 제거';
  else if(minion&&card.kind==='minion'&&card.keywords?.length){
    for(const keyword of card.keywords){
      if(!minion.keywords?.includes(keyword)){
        const label=keywords[keyword];
        liveText=liveText===label?'':liveText.replace(label+'.','').trim();
      }
    }
  }
  if(spellPower?.effective!==undefined){
    const boosted=liveText.replace(/(피해(?:를)?\s*)\d+/,(_,prefix)=>prefix+spellPower.effective);
    liveText=boosted===liveText?liveText+' · 적용 피해 '+spellPower.effective:boosted;
  }
  return liveText;
}

export function BattleCardComparison({item,catalog,showKeywordHelp=false}:{item:Inspectable;catalog:Catalog;showKeywordHelp?:boolean}){
  const {card,minion,weapon,spellPower,cost,reason}=item;
  const printed=catalog[card.id]??card;
  const name=useCardName(printed);
  const origin=regionalCardOrigin(printed.id);
  const text=cardDetailDescription(printed);
  const rarity=printed.kind==='coin'?'기본':({basic:'기본',common:'일반',rare:'희귀',epic:'영웅',legendary:'전설'})[printed.rarity];
  const liveTags=minion?minionTags(minion):card.kind==='minion'?(card.keywords??[]).map(k=>keywords[k]):[];
  const liveText=currentBattleCardText(item);
  const lostShield=minion&&printed.kind==='minion'&&printed.keywords?.includes('divineShield')&&!minion.keywords?.includes('divineShield')&&!minion.silenced;
  return <div className="battle-card-comparison">
    <section className="comparison-now" aria-label="현재 상태">
      <strong>현재 상태</strong>
      <div className={`battle-card hover-large-card kind-${card.kind} faction-${card.kind==='coin'?'coin':card.class}`}>
        <CardFace card={card} name={name} cost={cost} attack={minion?.attack??weapon?.attack} health={minion?.health??weapon?.durability} copy={liveText||'효과 없음'}/>
      </div>
      {minion&&<span>생명력 {minion.health}/{minion.maxHealth}</span>}
      {liveTags.length>0&&<span>{liveTags.join(' · ')}</span>}
      {minion&&canAttackMinion(minion,catalog)&&<span>남은 공격 {minion.attacksRemaining}회</span>}
      {minion&&!minion.silenced&&card.kind==='minion'&&!!card.spellDamage&&<span>주문 공격력 +{card.spellDamage+(minion.bonusSpellDamage??0)}</span>}
      {lostShield&&<span>천상의 보호막 소모</span>}
      {spellPower&&<span>주문 공격력 +{spellPower.bonus}</span>}
      {reason&&<small>{reason}</small>}
    </section>
    <section className="comparison-printed" aria-label="원본 설명">
      <strong>원본 설명</strong><b>{name}</b>
      <small>{factionLabel(printed)} · {cardKindLabel[printed.kind]} · {rarity}{printed.kind==='minion'&&printed.tribe!=='none'&&' · '+tribes[printed.tribe]}</small>
      <span>마나 {printed.cost}{printed.kind==='minion'&&` · 공격 ${printed.attack} · 체력 ${printed.health}`}{printed.kind==='weapon'&&` · 공격 ${printed.attack} · 내구도 ${printed.durability}`}</span>
      {origin&&<small className="card-origin-detail">출신 지역 · {origin.name}</small>}
      <p className="hover-description">{text}</p>
      {showKeywordHelp&&<CardKeywordHelp terms={[...new Set([...cardKeywordTerms(printed),...cardKeywordTerms(card,minion)])]}/>}
    </section>
  </div>;
}
