import type {ReactNode} from 'react';
import {MusicCredits} from './MusicCredits.tsx';

export type WayruneMenuDestination='playMenu'|'decks'|'catalog'|'quests'|'more'|'slots'|'rank'|'growth'|'developer'|'dawn'|'dawnArena'|'regionalAdventure';

export function WayruneMenus({view,open,fullscreen,update,wallpaper,onTutorial,regionalAdventure=false}:{
  view:'home'|'playMenu'|'more';
  open:(next:WayruneMenuDestination)=>void;
  fullscreen:(node:HTMLElement|null)=>void;
  update:ReactNode;
  wallpaper:ReactNode;
  regionalAdventure?:boolean;
  onTutorial?:()=>void;
}){
  const entries=(items:readonly (readonly [WayruneMenuDestination,string])[])=>items.map(([id,label])=>
    <button key={id} type="button" data-lobby-tab={id} onClick={()=>open(id)}>{label}</button>);
  if(view==='home')return <nav className="wayrune-menu wayrune-home" aria-label="게임 메뉴">
    <h1>WAYRUNE</h1>
    {entries(regionalAdventure?[['regionalAdventure','모험']]:[['playMenu','플레이']])}
    <div className="wayrune-menu-grid">{entries([['catalog','카드 도감'],['decks','덱 편집'],['quests','퀘스트'],['more','기타']])}{wallpaper}{regionalAdventure&&onTutorial&&<button type="button" onClick={onTutorial}>튜토리얼</button>}</div>
  </nav>;
  if(view==='playMenu')return <section className="wayrune-menu wayrune-play-menu" aria-label="플레이">
    <h2>플레이</h2><div className="wayrune-menu-grid">{entries(regionalAdventure?[['regionalAdventure','모험']]:[['dawn','모험'],['dawnArena','투기장']])}</div>
  </section>;
  return <section className="wayrune-menu" aria-label="기타">
    <h2>기타</h2>
    <div className="wayrune-menu-grid">{entries([['slots','슬롯 선택'],['rank','전적·등급'],['growth','직업별 성장'],['developer','AI 테스트']])}
      <div className="rh-fullscreen" ref={fullscreen}/>{update}<MusicCredits/>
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
