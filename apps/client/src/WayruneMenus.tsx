import type {ReactNode} from 'react';
import {MusicCredits} from './MusicCredits.tsx';

export type WayruneMenuDestination='playMenu'|'decks'|'catalog'|'quests'|'more'|'slots'|'rank'|'growth'|'developer'|'dawn'|'dawnArena';

export function WayruneMenus({view,open,fullscreen,update,wallpaper,prairieAcceleration,togglePrairieAcceleration}:{
  view:'home'|'playMenu'|'more';
  open:(next:WayruneMenuDestination)=>void;
  fullscreen:(node:HTMLElement|null)=>void;
  update:ReactNode;
  wallpaper:ReactNode;
  prairieAcceleration?:boolean;
  togglePrairieAcceleration?:()=>void;
}){
  const entries=(items:readonly (readonly [WayruneMenuDestination,string])[])=>items.map(([id,label])=>
    <button key={id} type="button" data-lobby-tab={id} onClick={()=>open(id)}>{label}</button>);
  if(view==='home')return <nav className="wayrune-menu wayrune-home" aria-label="게임 메뉴">
    <h1>WAYRUNE</h1>
    {entries([['playMenu','플레이']])}
    <div className="wayrune-menu-grid">{entries([['catalog','카드 도감'],['decks','덱 편집'],['quests','퀘스트'],['more','기타']])}</div>
  </nav>;
  if(view==='playMenu')return <section className="wayrune-menu wayrune-play-menu" aria-label="플레이">
    <h2>플레이</h2><div className="wayrune-menu-grid">{entries([['dawn','모험'],['dawnArena','투기장']])}</div>
  </section>;
  return <section className="wayrune-menu" aria-label="기타">
    <h2>기타</h2>
    <div className="wayrune-menu-grid">{entries([['slots','슬롯 선택'],['rank','전적·등급'],['growth','직업별 성장'],['developer','개발자 모드']])}
      {togglePrairieAcceleration&&<button type="button" aria-pressed={prairieAcceleration} onClick={togglePrairieAcceleration}>스토리 XP 획득 10배 · {prairieAcceleration?'켜짐':'꺼짐'}</button>}
      <div className="rh-fullscreen" ref={fullscreen}/>{wallpaper}{update}<MusicCredits/>
    </div>
  </section>;
}

export function AdventureChapterChoices({select}:{select:(chapter:'tutorial'|'dawn')=>void}){
  return <div className="wayrune-chapter-choices">
    <button type="button" onClick={()=>select('tutorial')}>튜토리얼</button>
    <button type="button" onClick={()=>select('dawn')}>여명의 길목</button>
    <button type="button" disabled>미정 확장팩 · 잠김</button>
  </div>;
}
