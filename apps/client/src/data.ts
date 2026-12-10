import { createCatalog,HERO_TOKENS,HERO_CLASSES,PLAYABLE_HERO_CLASSES } from '../../../packages/engine/src/index.ts';
import type { Catalog,HeroClass,Keyword,Tribe } from '../../../packages/engine/src/index.ts';
import {PIRATE_CARDS,PIRATE_TOKENS,T112_PIRATE_CATALOG} from '../../../packages/engine/src/pirate-cards.ts';
export let catalog:Catalog={};
export const selectableHeroes=()=>catalog.pirate_trial_boarding_crew?PLAYABLE_HERO_CLASSES:HERO_CLASSES;
export let catalogHash='';
export function loadPublicCatalog(raw:unknown,hash:string,pirate=false){if(!/^[a-f0-9]{64}$/.test(hash))throw new Error('카탈로그 버전 확인 실패');catalog={...createCatalog(pirate&&Array.isArray(raw)?[...raw,...(raw.some(card=>card?.id==='requiem_soul')?T112_PIRATE_CATALOG:[...PIRATE_CARDS,...PIRATE_TOKENS])]:raw),...Object.fromEntries(HERO_TOKENS.map(c=>[c.id,c]))};catalogHash=hash;}
export const className:Record<HeroClass,string>={pirate:'해적',warrior:'전사',shaman:'주술사',rogue:'도적',paladin:'성기사',hunter:'사냥꾼',druid:'드루이드',warlock:'흑마법사',mage:'마법사',priest:'사제'};
export const keywords:Record<Keyword,string>={taunt:'도발',charge:'돌진',rush:'속공',divineShield:'천상의 보호막',windfury:'질풍',stealth:'은신',poisonous:'독성',lifesteal:'생명력 흡수'};
export const tribes:Record<Tribe,string>={beast:'야수',demon:'악마',dragon:'용족',murloc:'멀록',pirate:'선원',totem:'토템',mech:'기계',undead:'언데드',elemental:'정령',none:''};
export const heroPowerDescription:Record<HeroClass,string>={pirate:'무작위 적 하나에게 즉시 피해를 2 줍니다.',warrior:'방어도를 2 얻습니다.',shaman:'아직 내 전장에 없는 기본 토템 중 하나를 무작위 소환합니다.',rogue:'1/2 단검을 장착합니다.',paladin:'1/1 은빛 보병을 소환합니다.',hunter:'적 영웅에게 피해 2를 줍니다.',druid:'이번 턴 공격력 1과 방어도 1을 얻습니다.',warlock:'카드 한 장을 뽑고 내 영웅에게 피해 2를 줍니다.',mage:'캐릭터 하나에게 피해 1을 줍니다.',priest:'캐릭터 하나의 생명력을 2 회복합니다.'};

export const keywordHelp:Record<Keyword,string>={lifesteal:'이 카드가 피해를 주면 그만큼 내 영웅의 생명력을 회복합니다.',taunt:'적은 도발 하수인부터 공격해야 합니다.',charge:'소환한 턴에도 바로 공격할 수 있습니다.',rush:'등장한 턴에도 적 하수인을 공격할 수 있습니다.',divineShield:'처음 받는 피해를 한 번 막습니다.',windfury:'한 턴에 두 번 공격할 수 있습니다.',stealth:'공격하거나 피해를 주기 전까지 상대가 이 하수인을 지정하거나 공격할 수 없습니다.',poisonous:'피해를 입힌 상대 하수인을 파괴합니다.'};
