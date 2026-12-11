import {maxCardCopies} from '../../packages/engine/src/rules.ts';
import {cardRoles} from '../../packages/engine/src/deck-strategies.ts';
import type {Deck,HeroClass} from '../../packages/engine/src/index.ts';
import {checkResearchDeck,hash,researchDeck} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';

export const standardStyles=['aggression','midrange','control','big'] as const;
export type StandardStyle=typeof standardStyles[number];
export const comboKinds=['miracle','health-burst'] as const;
export type ComboKind=typeof comboKinds[number];
export const deckGoals={
  aggression:'싼 하수인으로 먼저 전개하고 영웅을 압박',
  midrange:'중간 비용 하수인과 제압으로 전장을 유지',
  control:'제압·광역기와 생존 자원으로 상대를 소모',
  big:'저비용 방어·가속으로 버티고 고비용 위협을 전개',
  miracle:'저비용 주문으로 드로우·강화 연계를 이어감',
  'health-burst':'생명력 버프·배증 후 공격 전환, 압박 시 제압과 수비',
};

function build(pool:ResearchPool,hero:HeroClass,seed:number,required:string[],curve:readonly number[],mode:StandardStyle|ComboKind):Deck {
  const cards=required.slice();
  const weights=pool.cards.filter(card=>pool.active.has(card.id)&&(mode!=='midrange'||card.cost<=7)&&(mode!=='health-burst'||card.cost<=7)&&(card.class===hero||card.class==='neutral'))
    .map(card=>({card,roles:cardRoles(card,pool.catalog),tie:parseInt(hash(seed+'/'+card.id).slice(0,8),16)/0x100000000}));
  const count=new Map([...Map.groupBy(cards,id=>id)].map(([id,ids])=>[id,ids.length]));
  const numbers=Array.from({length:curve.length},(_,bucket)=>cards.filter(id=>Math.min(curve.length-1,pool.catalog[id].cost)===bucket).length);
  while(cards.length<30){
    const candidates=weights.flatMap(({card,roles:r,tie})=>{
      const bucket=Math.min(curve.length-1,card.cost),copies=count.get(card.id)??0;
      if(copies>=maxCardCopies(card)||numbers[bucket]>=curve[bucket])return [];
      // Curves are hard constraints; only the ranking within each band varies.
      const utility=mode==='big'?(bucket>=6?r.value+r.tempo*.6:r.removal*1.5+r.sustain+r.draw*.5
        +Number(card.kind==='spell'&&card.effects?.some(e=>e.kind==='gainCrystal')===true)*4)
        :mode==='midrange'?r.tempo+r.removal*.7+r.value*.35+r.draw*.25
        :r.draw+r.removal*.8+r.sustain*.6+r.tempo*.65+r.synergy*.35;
      return [{card,bucket,score:utility+tie*.75-copies*.35}];
    }).sort((a,b)=>b.score-a.score||a.card.id.localeCompare(b.card.id));
    if(!candidates.length)throw Error('승인 카드풀에서 30장 편성을 완성할 수 없습니다.');
    const {card,bucket}=candidates[0];
    cards.push(card.id);numbers[bucket]++;count.set(card.id,(count.get(card.id)??0)+1);
  }
  const result={heroClass:hero,cards};
  checkResearchDeck(pool,result);
  return result;
}
export function standardDeck(pool:ResearchPool,hero:HeroClass,style:StandardStyle,seed:number):Deck {
  if(style==='midrange')return build(pool,hero,seed,[],[0,3,6,7,7,5,2],style);
  if(style==='big')return build(pool,hero,seed,hero==='druid'?['root_bloom','root_bloom','wild_growth']:[],[1,3,5,4,4,3,10],style);
  return researchDeck(pool,hero,style,seed);
}
export function comboDeck(pool:ResearchPool,kind:ComboKind,seed:number):Deck {
  const miracle=kind==='miracle';
  const cards=miracle
    ?['auctioneer','auctioneer','mana_addict','mana_addict','quest_adventurer','preparation','preparation','needle_cut','needle_cut','knife_fan','shadow_step','twin_strike']
    :['spirit_doubling','spirit_doubling','inner_light','inner_light','life_barrier','life_barrier','radiant_wave','temple_guardian','light_entity','silver_squire','silver_squire','river_lizard','river_lizard','stone_warden','oasis_turtle'];
  for(const id of cards)if(!pool.active.has(id))throw Error('콤보덱의 지정 카드가 현재 승인 목록에 없습니다. '+id);
  return build(pool,miracle?'rogue':'priest',seed,cards,miracle?[4,5,9,6,3,1,2]:[1,7,8,4,4,4,2],kind);
}
