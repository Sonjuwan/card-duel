import type {Card,Keyword,Minion} from '../../../packages/engine/src/index.ts';
import {keywords,keywordHelp} from './data.ts';

const explanations={
  battlecry:['전투의 함성','이 카드를 손에서 내면 발동합니다.'],
  deathrattle:['죽음의 메아리','이 카드가 파괴될 때 발동합니다.'],
  bind:['포박','빙결과 같은 기간 동안 공격할 수 없습니다. 포박은 빙결로 취급하지 않습니다.'],
  freeze:['빙결','대상의 다음 공격 기회를 한 번 막습니다.'],
  silence:['침묵','하수인의 능력과 부여된 효과를 제거합니다.'],
  spellPower:['주문 공격력','피해를 주는 주문의 피해가 증가합니다.'],
  overload:['과부하','다음 내 턴에 표시된 수만큼 마나가 잠깁니다.'],
  combo:['연계','이번 턴에 다른 카드를 먼저 내면 추가 효과가 발동합니다.'],
  choice:['선택','표시된 효과 중 하나를 고릅니다.'],
  secret:['비밀','숨겨진 상태로 설치되고 정해진 조건에서 발동합니다.'],
  immune:['면역','피해를 받지 않으며 적이 대상으로 지정할 수 없습니다.'],
  transform:['변이','대상을 다른 하수인으로 바꿉니다.'],
  delay:['지연','표시된 차례가 될 때 효과를 해결합니다.'],
} as const;

type Term=Keyword|keyof typeof explanations;
const terms=new Set<string>(Object.keys(keywords));
const effectTerms:Readonly<Record<string,Term>>={
  bind:'bind',bindSelected:'freeze',freeze:'freeze',freezeExistingDamage:'freeze',silence:'silence',grantSpellDamage:'spellPower',
  overload:'overload',combo:'combo',transform:'transform',randomTransform:'transform',
  temporaryCharge:'charge',temporaryRush:'rush',temporaryStealth:'stealth',removeStealth:'stealth',
  limitedWindfury:'windfury',immuneThisTurn:'immune',heroImmuneThisTurn:'immune',
  grantDeathrattleSummon:'deathrattle',consumeDivineShields:'divineShield',chosenFrozen:'freeze',
};
function visit(value:unknown,seen:Set<Term>){
  if(Array.isArray(value)){for(const item of value)visit(item,seen);return;}
  if(!value||typeof value!=='object')return;
  const node=value as Record<string,unknown>;
  const kind=typeof node.kind==='string'&&Object.hasOwn(effectTerms,node.kind)?effectTerms[node.kind]:undefined;
  if(kind)seen.add(node.kind==='bind'&&!node.independent?'freeze':kind);
  for(const [key,child] of Object.entries(node)){
    if(['keyword','keywordFilter','excludeKeyword'].includes(key)&&typeof child==='string'&&terms.has(child))
      seen.add(child as Keyword);
    if(typeof child==='object')visit(child,seen);
  }
}

export function cardKeywordTerms(card:Card,minion?:Minion):Term[]{
  const found=new Set<Term>(minion?.keywords??card.keywords??[]);
  if(minion?.silenced)found.add('silence');
  else {
    if('battlecry' in card&&card.battlecry?.length)found.add('battlecry');
    if(card.kind==='minion'){
      if(card.deathrattle?.length)found.add('deathrattle');
      if(card.spellDamage)found.add('spellPower');
      if(card.freezeOnCombatDamage||card.freezeAttackedMinion)found.add('freeze');
      if(card.chargeAuraTribe||card.chargeWithWeapon)found.add('charge');
      if(card.rushAuraTribe)found.add('rush');
      if(card.enrageWindfury)found.add('windfury');
    }
    if(card.kind==='weapon'&&card.windfury)found.add('windfury');
    if('choices' in card&&card.choices?.length)found.add('choice');
    if(card.kind==='secret')found.add('secret');
    if('pirateDelay' in card&&card.pirateDelay)found.add('delay');
    visit(card,found);
  }
  if(minion){
    if(minion.auraCharge||minion.temporaryCharge)found.add('charge');
    if(minion.auraRush)found.add('rush');
    if(minion.auraWindfury||minion.temporaryWindfury?.grant)found.add('windfury');
    if(minion.stealthUntilStartOf!==undefined)found.add('stealth');
    if(minion.boundThroughTurn!==undefined)found.add('bind');
    if(minion.frozenThroughTurn!==undefined)found.add('freeze');
    if(minion.bonusSpellDamage)found.add('spellPower');
    if(minion.immuneThisTurn)found.add('immune');
    if(minion.deathrattleSummons?.length||minion.deathrattleAttackSummons?.length)found.add('deathrattle');
  }
  return [...found];
}

export function CardKeywordHelp({terms}:{terms:readonly Term[]}){
  if(!terms.length)return null;
  return <dl className="card-keyword-help" aria-label="키워드 풀이">{terms.map(term=>{
    const [label,help]=Object.hasOwn(explanations,term)?explanations[term as keyof typeof explanations]:
      [keywords[term as Keyword],keywordHelp[term as Keyword]];
    return <div key={term}><dt>{label}</dt><dd>{help}</dd></div>;
  })}</dl>;
}
