import {useRef,useState} from 'react';
import type {ReactNode} from 'react';
import layout from './d152-stage-layout.json' with {type:'json'};
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {catalog} from './data.ts';
import {homeTheme} from './world-themes.ts';

export function PrairieStageMap({animated,deckPicker}:{animated:boolean;deckPicker:ReactNode}){
  const [selected,setSelected]=useState(1);
  const stage=layout.stages[selected-1];
  const [chapter,setChapter]=useState(stage.chapter);
  const rewards=useRef<HTMLDialogElement>(null);
  const decks=useRef<HTMLDialogElement>(null);
  const travel=(direction:number)=>{
    const next=chapter+direction;
    if(next<1||next>layout.chapters.length)return;
    setChapter(next);
    setSelected(layout.stages.find(item=>item.chapter===next)!.stage);
  };
  return <section className="prairie-map" aria-label="모험 · 여명의 길목">
    <header><h2>모험 · 여명의 길목</h2></header>
    <div className="prairie-panels">
      <div className="prairie-map-left">
        <div className="prairie-landscape" aria-hidden="true"><RunehallBackdrop world={homeTheme()} animated={animated}/></div>
        <nav aria-label="챕터 탐색" className="prairie-chapters">
          <button type="button" aria-label="이전 챕터" disabled={chapter===1} onClick={()=>travel(-1)}>‹</button>
          <strong>{chapter}장 · {layout.chapters[chapter-1]}</strong>
          <button type="button" aria-label="다음 챕터" disabled={chapter===layout.chapters.length} onClick={()=>travel(1)}>›</button>
        </nav>
        <nav aria-label="스테이지 탐색" className="prairie-stages">
          {layout.stages.filter(item=>item.chapter===chapter).map(item=><button key={item.stage} type="button"
            aria-label={`${item.stage}번 ${item.name}`} aria-pressed={selected===item.stage}
            onClick={()=>setSelected(item.stage)}>{item.stage}</button>)}
        </nav>
      </div>
      <aside className="prairie-progress">
        <h3>{stage.stage} · {stage.name}</h3>
        <div><span>소보스 개방 XP</span><progress aria-label="소보스 개방 XP 미연결" max={1} value={0}/><small>— / — XP · 전투 연결 대기</small></div>
        <button type="button" onClick={()=>rewards.current?.showModal()}>지역 보상 카드</button>
        <button type="button" onClick={()=>decks.current?.showModal()}>덱 선택</button>
      </aside>
    </div>
    <dialog ref={decks} className="wayrune-campaign-picker" aria-label="덱 선택">
      <form method="dialog"><button autoFocus>뒤로</button></form>
      {deckPicker}
    </dialog>
    <dialog ref={rewards} className="lobby-dialog" aria-label="지역 보상 카드">
      <form method="dialog"><button autoFocus>뒤로</button></form>
      <h3>{stage.stage} · {stage.name}</h3>
      <p>배정된 공용 카드 · 지급 연결 대기</p>
      <ul>{stage.neutralRewardCardIds.map(id=><li key={id}>{catalog[id]?.name??id}</li>)}</ul>
    </dialog>
  </section>;
}
