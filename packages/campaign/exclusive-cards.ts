import source from '../../data/designs/dawn-crossroads/02-ai-exclusive-cards.json' with {type:'json'};
import type {Aura,Card,Effect,EffectCondition,Keyword,Selector,TargetRule,Tribe,Trigger} from '../engine/src/index.ts';
import {dawnTribes} from './tokens.ts';

type Mechanics={keywords?:Keyword[];targetRule?:TargetRule;battlecry?:Effect[];deathrattle?:Effect[];endTurn?:Effect[];
  effects?:Effect[];spellDamage?:number;auras?:Aura[];triggers?:Trigger[];afterAttack?:Effect[];afterMinionAttack?:Effect[];afterMinionKill?:Effect[]};
const plain:Mechanics={};
const keywords=(...values:Keyword[]):Mechanics=>({keywords:values});
const charge=keywords('charge'),rush=keywords('rush'),taunt=keywords('taunt'),shield=keywords('divineShield');
const stealth=keywords('stealth'),windfury=keywords('windfury'),guard=keywords('taunt','divineShield');
const spell=(...effects:Effect[]):Mechanics=>({effects});
const aimed=(targetRule:TargetRule,...effects:Effect[]):Mechanics=>({targetRule,effects});
const battlecry=(...battlecry:Effect[]):Mechanics=>({battlecry});
const targetedCry=(targetRule:TargetRule,...effects:Effect[]):Mechanics=>({targetRule,battlecry:effects});
const deathrattle=(...deathrattle:Effect[]):Mechanics=>({deathrattle});
const trigger=(event:Trigger['event'],effect:Effect,survived=false):Mechanics=>({triggers:[{event,effects:[effect],...(survived?{survived}: {})}]});
const aura=(attack:number,health=0,tribe?:Tribe):Mechanics=>({auras:[{target:'otherFriendlyMinions',attack,health,...(tribe?{tribe}:{})}]});
const deal=(target:Selector,amount:number,bonus?:{condition:EffectCondition;amount:number}):Effect=>({kind:'damage',target,amount,...(bonus?{bonusIf:bonus}:{})});
const enemy=(amount:number):Mechanics=>aimed('enemyCharacter',deal('chosen',amount));
const removal=(amount:number):Mechanics=>aimed('enemyMinion',deal('chosen',amount));
const enemyCry=(amount:number):Mechanics=>targetedCry('enemyMinion',deal('chosen',amount));
const heroCry=(amount:number):Mechanics=>battlecry(deal('enemyHero',amount));
const area=(amount:number):Effect=>deal('enemyMinions',amount);
const heal=(amount:number,target:Selector='friendlyHero'):Effect=>({kind:'heal',target,amount});
const armor=(amount:number):Extract<Effect,{kind:'armor'}>=>({kind:'armor',amount});
const draw=(amount:number):Effect=>({kind:'draw',amount});
const buff=(target:Selector,attack:number,health:number,tribe?:Tribe):Effect=>({kind:'buff',target,attack,health,...(tribe?{tribe}:{})});
const temporaryAttack=(target:Selector,amount:number):Effect=>({kind:'temporaryAttack',target,amount});
const recruit=(stage:number,token:number,count=1):Effect=>({kind:'summon',cardId:`adv_base_s${String(stage).padStart(2,'0')}_t${token}`,count});
const search=(discount?:number):Effect=>({kind:'searchDeck',cardKind:'minion',minCost:6,count:1,...(discount?{discount}:{})});
const deploy=(tribe?:Tribe,boost=false):Effect=>({kind:'deployFromZone',zone:'deck',minCost:6,count:1,...(tribe?{tribe}:{}),...(boost?{buff:{attack:2,health:2}}:{})});
const hand=(mode:'all'|'random'|'choose',discount:number,shield=false):Effect=>({kind:'modifyLargeHand',mode,discount,...(shield?{shield}:{})});
const shroud=(keyword:Keyword):Effect=>({kind:'giveKeyword',target:'chosen',keyword});
const destroy:Effect={kind:'destroy',target:'chosen'};
const resonance:EffectCondition={kind:'resonance'};
const dragon:EffectCondition={kind:'dragonHand'};
const drawCry=battlecry(draw(1));
const drawTwo=spell(draw(2));
const summonTwo=(stage:number,token=2)=>spell(recruit(stage,token,2));
const buffSpell=(attack:number,health:number,keyword?:Keyword)=>aimed('friendlyMinion',buff('chosen',attack,health),...(keyword?[shroud(keyword)]:[]));

const mechanics:readonly (readonly Mechanics[])[]=[
  [ // 초원의 갈림길
    charge,enemy(3),heroCry(1),targetedCry('friendlyMinion',buff('chosen',1,1)),rush,summonTwo(1),
    battlecry(heal(4)),taunt,aimed('enemyMinion',deal('chosen',3),armor(1)),plain,
    deathrattle(draw(2)),spell(hand('choose',2)),plain,drawCry,spell(temporaryAttack('friendlyMinions',2)),plain,
    spell({kind:'summon',cardId:'adv_base_s01_t2',count:2,temporaryCharge:true}),enemyCry(2),
  ],
  [ // 은빛 늑대의 숲
    charge,aimed('enemyCharacter',deal('chosen',3),recruit(2,1)),targetedCry('friendlyMinion',temporaryAttack('chosen',2)),
    aura(2,0,'beast'),battlecry(recruit(2,2)),rush,battlecry(heal(3,'friendlyCharacters')),spell(area(2)),taunt,
    {...rush,...trigger('selfMinionKill',recruit(2,2),true)},
    spell(search(),{...armor(2),condition:{kind:'lastSearch',min:1}}),battlecry(hand('random',2)),
    spell({kind:'drawTribe',tribe:'beast',count:2}),drawCry,plain,spell(recruit(2,1,3)),
    spell(buff('friendlyMinions',2,2),buff('friendlyMinions',1,1,'beast')),battlecry(recruit(2,2,2)),
  ],
  [ // 산호빛 강가
    charge,enemy(4),battlecry(recruit(3,1)),battlecry(recruit(3,1,2)),aura(1,1,'murloc'),rush,
    targetedCry('anyCharacter',heal(5,'chosen')),
    aimed('enemyMinion',{kind:'damageSplash',target:'chosen',scope:'chosenAndAdjacent',amount:3,splash:3}),taunt,enemyCry(3),
    battlecry(search(1)),spell(hand('all',1)),taunt,{afterAttack:[recruit(3,1)]},drawTwo,summonTwo(3),
    spell(recruit(3,1,7)),aura(2,0,'murloc'),
  ],
  [ // 속삭이는 숲
    battlecry(recruit(4,1)),enemy(4),spell(temporaryAttack('friendlyCharacters',2)),
    targetedCry('friendlyMinion',buff('chosen',1,2)),deathrattle(recruit(4,2,2)),rush,
    spell(heal(7),draw(1)),spell(area(3)),{...taunt,...trigger('selfDamaged',recruit(4,1),true)},plain,
    spell({kind:'gainCrystal',amount:1},draw(1)),spell(hand('random',3)),drawCry,buffSpell(2,3),
    spell(recruit(4,1,3)),taunt,spell(deploy(undefined,true)),battlecry(heal(5),recruit(4,2)),
  ],
  [ // 변경 요새
    plain,aimed('friendlyMinion',temporaryAttack('chosen',3),{kind:'temporaryCharge',target:'chosen'}),plain,
    shield,rush,aura(1),battlecry(heal(5)),
    spell(deal('enemyMinions',3,{condition:{kind:'boardCount',target:'friendlyMinions',keyword:'taunt',minCount:1},amount:2})),
    taunt,rush,battlecry(search(2)),spell(hand('all',1)),drawCry,summonTwo(5),buffSpell(2,2,'taunt'),taunt,
    {afterMinionAttack:[armor(2)]},{...rush,...battlecry(recruit(5,2))},
  ],
  [ // 왕립 투기장
    heroCry(1),enemy(4),charge,trigger('selfDamaged',buff('self',2,2),true),targetedCry('friendlyMinion',buff('chosen',2,2)),
    windfury,spell(armor(8),draw(1)),spell({kind:'damage',target:'enemyMinions',amount:3,damagedBonus:2}),taunt,
    {...rush,...trigger('selfMinionKill',buff('self',2,2),true)},spell(search(2)),battlecry(hand('all',1)),
    spell(temporaryAttack('friendlyMinions',2),draw(1)),drawCry,plain,summonTwo(6),
    aimed('enemyCharacter',deal('chosen',5),{kind:'heroAttack',amount:3}),{...rush,...trigger('selfDamaged',buff('self',2,0),true)},
  ],
  [ // 왕도의 길드
    stealth,enemy(4),charge,{...stealth,...enemyCry(2)},enemyCry(3),deathrattle(recruit(7,2,2)),spell(heal(6),draw(1)),
    aimed('enemyMinion',{kind:'bounce',target:'chosen',discount:-2},draw(1)),taunt,rush,battlecry(search(2)),
    spell(hand('random',3)),drawTwo,plain,summonTwo(7),taunt,aimed('enemyMinion',destroy,recruit(7,2)),{...stealth,...heroCry(3)},
  ],
  [ // 왕립 마법학교
    trigger('friendlySpellCast',buff('self',1,0)),enemy(4),heroCry(2),{spellDamage:1},rush,
    spell({kind:'summon',cardId:'adv_base_s08_t2',count:1,per:'spellsPlayed'}),spell(area(3)),spell(armor(7),draw(1)),taunt,enemyCry(4),
    spell(search(3)),battlecry(hand('all',1)),drawTwo,drawCry,removal(4),buffSpell(2,2,'divineShield'),spell(area(5)),
    {spellDamage:2,...trigger('friendlySpellCast',draw(1))},
  ],
  [ // 황금 왕궁
    shield,enemy(4),charge,{...shield,...targetedCry('friendlyMinion',shroud('divineShield'))},aura(2),
    spell(recruit(9,2,3)),trigger('friendlyCharacterHealed',draw(1)),
    spell({kind:'damage',target:'enemyMinions',amount:2,shieldCountBonus:true}),guard,keywords('divineShield','rush'),
    spell(search(3)),battlecry(hand('all',1,true)),drawTwo,aimed('anyCharacter',heal(6,'chosen')),buffSpell(2,2,'divineShield'),
    plain,shield,spell(buff('friendlyMinions',2,2)),
  ],
  [ // 금지된 유적
    battlecry(deal('friendlyHero',1)),enemy(4),battlecry(deal('friendlyHero',2)),
    aimed('friendlyMinion',destroy,{kind:'summon',cardId:'adv_base_s10_t6',count:1,condition:{kind:'chosenDied'}}),
    {endTurn:[recruit(10,1)]},deathrattle(recruit(10,2,2)),aimed('enemyMinion',deal('chosen',4),heal(4)),
    aimed('friendlyMinion',{kind:'sacrificeBlast',target:'chosen',bonus:2}),taunt,rush,spell(search(3)),battlecry(hand('all',1)),
    drawTwo,taunt,summonTwo(10),buffSpell(3,2),spell(deploy(),deal('friendlyHero',2)),deathrattle(recruit(10,6)),
  ],
  [ // 원소의 성소
    heroCry(1),enemy(4),windfury,trigger('friendlyOverloadCardPlayed',buff('self',2,2)),
    enemyCry(3),spell(recruit(11,2,3)),spell(heal(4,'friendlyCharacters'),draw(1)),
    spell(deal('enemyMinions',3,{condition:resonance,amount:2})),taunt,rush,spell(search(3)),battlecry(hand('all',2)),
    drawTwo,plain,buffSpell(2,3,'taunt'),drawCry,spell(area(4),recruit(11,2,2)),targetedCry('enemyMinion',heal(6),deal('chosen',5)),
  ],
  [ // 고룡의 성역
    heroCry(2),enemy(5),charge,targetedCry('friendlyMinion',buff('chosen',1,2)),rush,spell(recruit(12,2,3)),
    spell(heal(9),draw(1)),spell(deal('enemyMinions',3,{condition:dragon,amount:2})),guard,rush,spell(search(3)),
    battlecry(hand('all',2)),spell({kind:'draw',amount:2,condition:{kind:'not',condition:dragon}},{kind:'draw',amount:3,condition:dragon}),
    plain,buffSpell(3,3),drawCry,spell(deploy('dragon',true)),targetedCry('enemyMinion',deal('chosen',6),heal(5)),
  ],
  [ // 세계의 관문
    charge,enemy(5),charge,enemyCry(2),deathrattle(recruit(13,2,2)),spell(recruit(13,2,3)),spell(heal(9),draw(1)),
    spell({kind:'damage',target:'enemyMinions',amount:4,summonOnKill:'adv_base_s13_t1'}),guard,rush,spell(search(3)),battlecry(hand('all',2)),
    spell(draw(2),armor(2)),{afterMinionKill:[heal(2)]},buffSpell(3,3),drawCry,deathrattle(recruit(13,6)),spell(area(4),recruit(13,4)),
  ],
];

export function dawnExclusiveDefinitions(stage:number):Exclude<Card,{kind:'coin'}>[]{
  return source.cards.filter(card=>card.stage_id===stage).map(card=>{
    const base={id:card.id,name:card.name,cost:card.cost,description:card.display_text,
      detailDescription:card.effect,rarity:'common' as const,class:'neutral' as const,collectible:false as const};
    const rules=mechanics[stage-1]?.[Number(card.id.slice(-2))-1];
    if(!rules)throw new Error(`모험 카드 판정이 없습니다: ${card.id}`);
    if(card.kind==='minion'&&card.attack!=null&&card.health!=null&&card.tribe&&dawnTribes[card.tribe]){
      return {...base,kind:'minion',attack:card.attack,health:card.health,tribe:dawnTribes[card.tribe],...rules};
    }
    if(card.kind==='weapon'&&card.attack!=null&&card.durability!=null)return {...base,kind:'weapon',attack:card.attack,durability:card.durability,...rules};
    if(card.kind==='spell'&&rules.effects)return {...base,kind:'spell',...rules};
    throw new Error(`모험 효과에 대응하는 카드 형태가 없습니다: ${card.id}`);
  });
}
