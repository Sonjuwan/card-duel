import {getHeroPower} from '../../../packages/engine/src/hero-powers.ts';
import type {Card,Catalog,HeroClass,PlayerId,Target} from '../../../packages/engine/src/index.ts';
import type {BattleAnimationKind,RoomView} from '../../../packages/protocol.ts';
import {freshAcceptedAnimation} from './battle-playback.ts';
import {impactChanges,defenseImpactLabel} from './battle-fx-model.ts';

export type ImpactPortrait={label:string;cardId?:string;hero?:HeroClass;heroForm?:'jaraxxus';health?:number;armor?:number;targetKey?:string;power?:boolean;shadowformLevel?:1|2;outcome?:string};
export type ImpactHistoryEntry={revision:number;turn:number;actor:string;kind:BattleAnimationKind;mark?:'heal'|'death'|'draw';source?:ImpactPortrait;target?:ImpactPortrait;effects:ImpactPortrait[];lines:string[];notes?:string[]};
/** Display only consecutive, accepted public results. No hidden cards, no
 * guessed kills, and no replay of an old saved or reconnected animation. */
export function advanceImpactHistory(before:RoomView|null,after:RoomView,previous:ImpactHistoryEntry[],catalog:Catalog,name:(card:Card)=>string):ImpactHistoryEntry[]{
  if(!before?.state||!after.state||before.code!==after.code||before.seat!==after.seat)return [];
  if(before.state.revision===after.state.revision)return previous;
  if(after.state.revision!==before.state.revision+1||before.state.phase!=='playing')return previous;
  const a=freshAcceptedAnimation(before,after);if(!a)return previous;
  const seat=after.seat,enemy=after.mode==='bot'?'AI':'상대',actor=a.actor===seat?'나':enemy;
  const player=(side:PlayerId,frame=before.state!)=>side===seat?frame.self:frame.opponent;
  const portrait=(target:Target,side?:PlayerId):ImpactPortrait|undefined=>{
    if(target.kind==='hero'&&target.player!==undefined){
      const p=player(target.player,after.state!);
      return {targetKey:'hero:'+target.player,label:target.player===seat?'내 영웅':`${enemy} 영웅`,hero:p.heroClass,heroForm:p.heroForm,health:p.health,armor:p.armor};
    }
    if(target.kind!=='minion')return;
    for(const owner of side===undefined?[seat,seat===0?1:0] as const:[side]){
      const next=player(owner,after.state!).board.find(m=>m.instanceId===target.instanceId);
      const prior=player(owner).board.find(m=>m.instanceId===target.instanceId);
      const card=catalog[prior?.cardId??next?.cardId??''];
      if(card)return {targetKey:'minion:'+target.instanceId,label:name(card),cardId:card.id,health:next?.health};
    }
  };
  // A planted secret remains anonymous even if a malformed trace contains a card ID.
  const played=a.kind==='summon'||a.kind==='spell'||a.kind==='weapon'||a.kind==='coin'?catalog[a.cardId??'']:undefined;
  const performer=player(a.actor);
  const power:ImpactPortrait|undefined=a.kind==='power'?{label:getHeroPower(performer).name,hero:performer.heroClass,
    heroForm:performer.heroForm,shadowformLevel:performer.shadowformLevel,power:true}:undefined;
  const source=power??(played?{label:name(played),cardId:played.id}:a.kind==='attack'&&a.attackerId?portrait({kind:'minion',instanceId:a.attackerId},a.actor):a.kind==='heroAttack'?portrait({kind:'hero',player:a.actor}):undefined);
  const target=a.target?portrait(a.target):undefined;
  const groups=new Map<string,{label:string;displayLabel:string;items:string[];departure?:string;hits:number;portrait?:ImpactPortrait}>();
  for(const impact of impactChanges(before.state,after.state,seat,a.events)){
    const t=impact.target,id=t.kind==='hero'?`hero:${t.player}`:`minion:${t.instanceId}`;
    const owner=impact.side===seat?'내':enemy;
    const priorBoard=impact.side===seat?before.state.self.board:before.state.opponent.board,nextBoard=impact.side===seat?after.state.self.board:after.state.opponent.board;
    const priorIndex=t.kind==='minion'?priorBoard.findIndex(m=>m.instanceId===t.instanceId):-1,nextIndex=t.kind==='minion'?nextBoard.findIndex(m=>m.instanceId===t.instanceId):-1;
    const prior=priorBoard[priorIndex],next=nextBoard[nextIndex],card=catalog[prior?.cardId??next?.cardId??''];
    // Keep pre-action positions for existing units, even if a removal shifts
    // the rest. Newly summoned units use only their public post-action slot.
    const position=priorIndex>=0?` (행동 전 ${priorIndex+1}번)`:nextIndex>=0?` (행동 후 ${nextIndex+1}번)`:'';
    const label=t.kind==='hero'?`${owner} 영웅`:`${owner} ${card?name(card):'하수인'}${position}`;
    const compareBoard=priorIndex>=0?priorBoard:nextBoard;
    const duplicates=card&&compareBoard.filter(unit=>unit.cardId===card.id).length>1;
    const displayLabel=t.kind==='hero'?label:`${owner} ${card?name(card):'하수인'}${duplicates?position:''}`;
    const changes=prior&&next?[...(prior.attack!==next.attack?[`공격 ${prior.attack}→${next.attack}`]:[]),...(prior.maxHealth!==next.maxHealth?[`최대 체력 ${prior.maxHealth}→${next.maxHealth}`]:[])]:[];
    const transformed=next?catalog[next.cardId]:undefined;
    const item=defenseImpactLabel(impact)??(impact.kind==='damage'?`체력 피해 ${impact.amount}`:impact.kind==='heal'?`회복 ${impact.amount}`:impact.kind==='leave'?(impact.death===true?'사망':'전장 이탈'):impact.kind==='summon'?'소환':impact.kind==='freeze'?'빙결':impact.kind==='transform'?(transformed?`변신 → ${name(transformed)}`:'변신'):impact.kind==='buff'?(changes.length?`능력치 변화 (${changes.join(', ')})`:'능력치 변화'):null);
    if(!item)continue;
    const group=groups.get(id)??{label,displayLabel,items:[],hits:0,portrait:portrait(t,impact.side)};if(impact.kind==='leave')group.departure=item;else group.items.push(item);group.hits=Math.max(group.hits,impact.hitCount??0);groups.set(id,group);
  }
  for(const group of groups.values())if(group.departure)group.items.push(group.departure);
  const notes:string[]=[];
  const lines=[...groups.values()].map(g=>`${g.label} · ${g.hits>1?`${g.hits}연타 · `:''}${g.items.join(' · ')}`);
  if(a.events?.some(e=>e.kind==='secretTriggered'))notes.push('비밀 발동');
  if(a.blocked)notes.push('공격 차단');
  if(a.events?.some(event=>event.kind==='deathrattle'))notes.push('죽음의 메아리 발동');
  lines.unshift(...notes);
  const mark=a.kind==='attack'||a.kind==='heroAttack'||a.kind==='summon'?undefined
    :a.events?.some(event=>event.kind==='heal')?'heal':a.events?.some(event=>event.kind==='death')?'death'
    :a.events?.some(event=>event.kind==='draw')?'draw':undefined;
  const effects:ImpactPortrait[]=[...groups.values()].flatMap(group=>group.portrait?[{...group.portrait,label:group.displayLabel,outcome:[...(group.hits>1?[`${group.hits}연타`]:[]),...group.items].join(' · ')}]:[]);
  const revealed=a.events?.find(event=>event.kind==='secretTriggered');
  if(revealed&&'cardId' in revealed&&catalog[revealed.cardId]){
    const card=catalog[revealed.cardId];
    effects.unshift({cardId:card.id,label:`${name(card)} · 비밀 발동`});
  }
  for(const event of a.events??[]){
    if(event.kind!=='discard')continue;
    const card=catalog[event.cardId];
    if(!card)continue;
    const label=`${event.side===seat?'나':enemy} · ${name(card)} 버림`;
    lines.push(label);effects.push({cardId:card.id,label});
  }
  if(!lines.length)lines.push(source?.label??(a.kind==='secret'?'비밀 설치':a.kind==='turn'?'턴 변경':'행동 완료'));
  return [{revision:a.revision,turn:after.state.turn,actor,kind:a.kind,mark,source,target,effects,lines,notes},...previous];
}
