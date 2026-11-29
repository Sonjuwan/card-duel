import source from '../../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import type {Card,Effect,Keyword,TargetRule,Tribe} from '../engine/src/index.ts';

type Mechanics={keywords?:Keyword[];tribe?:Tribe;targetRule?:TargetRule;battlecry?:Effect[];deathrattle?:Effect[];effects?:Effect[]};
const firstStage:Record<string,Mechanics>={
  '01':{keywords:['charge']},
  '02':{targetRule:'enemyCharacter',effects:[{kind:'damage',target:'chosen',amount:3}]},
  '03':{battlecry:[{kind:'damage',target:'enemyHero',amount:1}]},
  '04':{targetRule:'friendlyMinion',battlecry:[{kind:'buff',target:'chosen',attack:1,health:1}]},
  '05':{keywords:['rush']},
  '06':{effects:[{kind:'summon',cardId:'adv_base_s01_t2',count:2}]},
  '07':{battlecry:[{kind:'heal',target:'friendlyHero',amount:4}]},
  '08':{keywords:['taunt']},
  '09':{targetRule:'enemyMinion',effects:[{kind:'damage',target:'chosen',amount:3},{kind:'armor',amount:1}]},
  '10':{tribe:'beast'},
  '11':{tribe:'mech',deathrattle:[{kind:'draw',amount:2}]},
  '13':{},
  '14':{battlecry:[{kind:'draw',amount:1}]},
  '15':{effects:[{kind:'temporaryAttack',target:'friendlyMinions',amount:2}]},
  '16':{},
  '18':{targetRule:'enemyMinion',battlecry:[{kind:'damage',target:'chosen',amount:2}]},
};
export const firstStagePendingCards=source.cards.filter(card=>card.stage_id===1&&!firstStage[card.id.slice(-2)]).map(card=>card.id);

/** This validator-backed subset is not a complete encounter catalogue. */
export function dawnFirstStageDefinitions():Exclude<Card,{kind:'coin'}>[]{
  return source.cards.filter(card=>card.stage_id===1&&firstStage[card.id.slice(-2)]).map(card=>{
    const base={id:card.id,name:card.name,cost:card.cost,description:card.display_text,
      detailDescription:card.effect,rarity:'common' as const,class:'neutral' as const,collectible:false as const};
    const {keywords,tribe='none',targetRule,battlecry,deathrattle,effects}=firstStage[card.id.slice(-2)];
    if(card.kind==='minion'&&card.attack!=null&&card.health!=null)return {...base,kind:'minion',attack:card.attack,health:card.health,tribe,keywords,targetRule,battlecry,deathrattle};
    if(card.kind==='weapon'&&card.attack!=null&&card.durability!=null)return {...base,kind:'weapon',attack:card.attack,durability:card.durability};
    if(card.kind==='spell'&&effects)return {...base,kind:'spell',targetRule,effects};
    throw new Error(`모험 효과에 대응하는 카드 형태가 없습니다: ${card.id}`);
  });
}
