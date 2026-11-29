import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {Deck,GameState} from '../../../packages/engine/src/index.ts';
import {validateDeck} from '../../../packages/engine/src/index.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import type {AccountProfile} from '../../../packages/account-protocol.ts';
import {catalog} from './data.ts';
import {BattleCard} from './battle-pieces.tsx';
import {RunehallHome} from './RunehallHome.tsx';
import {RunehallBackdrop} from './RunehallBackdrop.tsx';
import {homeTheme} from './world-themes.ts';
import {LandscapeExperience} from './LandscapeExperience.tsx';
import {LobbyDialog} from './lobby-dialog.tsx';
import {TutorialOverlay} from './tutorial-overlay.tsx';
import {TutorialBattle} from './tutorial-battle.tsx';
import type {BattleGuide} from './tutorial-battle.tsx';
import {chapterOf,chapterStart,chapters,lessons} from './tutorial-lessons.ts';
import {chapterStatus} from './tutorial-progress.ts';
import type {TutorialProgress} from './tutorial-progress.ts';
import type {SlotStorage} from './solo-slots.ts';

const practiceProfile:AccountProfile={revision:0,decks:[],xp:0,rank:1,rankWins:0,questGames:0,ownedCards:[]};
const deckCard='[data-deck-card=river_lizard]';
const noMenu=()=>{};
type DeckWorkspaceComponent=typeof import('./App.tsx').DeckWorkspace;

export function TutorialWelcome({start,skip}:{start:()=>void;skip:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog className="tutorial-welcome" ref={dialog} aria-labelledby="tutorial-welcome-title" onCancel={event=>{event.preventDefault();skip();}}>
    <h2 id="tutorial-welcome-title">룬홀에 오신 것을 환영합니다.</h2>
    <p>카드를 모으고, 덱을 구성하고, 전략을 펼쳐 승리를 쟁취하세요.</p>
    <div className="tutorial-actions"><button type="button" onClick={start}>튜토리얼 시작</button><button type="button" className="secondary" onClick={skip}>건너뛰기</button></div>
    <small>튜토리얼은 나중에 설정에서 다시 진행할 수 있습니다.</small>
  </dialog>;
}
export function TutorialSettings({progress,start}:{progress:TutorialProgress;start:(index:number)=>void}){
  return <div className="tutorial-settings">
    <LobbyDialog label="튜토리얼 다시 하기" showTitle>
      <div className="tutorial-settings-actions">
        <button type="button" onClick={()=>start(0)}>처음부터 시작</button>
        <button type="button" className="secondary" disabled={!progress.started||progress.finished} onClick={()=>start(progress.current)}>이어서 진행</button>
      </div>
      <ol aria-label="장별 선택">{chapters.map((name,index)=><li key={name}>
        <button type="button" className="secondary" onClick={()=>start(chapterStart(index+1))}>{name}</button>
        <small>{chapterStatus(progress,index+1)}</small>
      </li>)}</ol>
    </LobbyDialog>
  </div>;
}

function practiceStorage():SlotStorage{
  const values=new Map<string,string>();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>void values.set(key,value),get length(){return values.size;},key:index=>[...values.keys()][index]??null};
}
function rarityExamples(){
  const cards=Object.values(catalog).filter(card=>card.kind!=='coin'&&card.collectible!==false&&!card.id.startsWith('exp1_'));
  return ['basic','common','rare','epic','legendary'].map(rarity=>cards.find(card=>card.kind!=='coin'&&card.rarity===rarity)!);
}

function DeckExercise({Workspace,onGuide,onComplete}:{Workspace:DeckWorkspaceComponent;onGuide:(guide:BattleGuide)=>void;onComplete:()=>void}){
  const [deck,setDeck]=useState<Deck>({heroClass:'mage',cards:[]});
  const [phase,setPhase]=useState(0),[storage]=useState(practiceStorage);
  const update=(next:Deck)=>{
    const count=next.cards.filter(id=>id==='river_lizard').length;
    if(phase===1&&next.heroClass==='mage'&&next.cards.join()===basicDeck(catalog,'mage').cards.join()){setPhase(2);setDeck(next);}
    if(phase===2&&next.cards.length===29&&count===1){setPhase(3);setDeck(next);}
    if(phase===3&&next.cards.length===30&&count===2){setPhase(4);setDeck(next);}
  };
  useEffect(()=>{
    let previous='';
    const observe=()=>{
      const basic=document.querySelector('[data-deck-screen=basic]');
      const chosen=document.querySelector('.preview-deck-shortcuts button[aria-pressed=true]');
      const sheet=document.querySelector('dialog.collection-detail-dialog[open]');
      const face='[data-preview-card="river_lizard"]';
      if(phase===4&&sheet?.querySelector(face)){setPhase(5);return;}
      const guide:BattleGuide=phase===0?{instruction:'대전 메뉴를 눌러 덱 선택 화면을 여세요.',target:'[data-lobby-tab=play]'}
        :phase===1?basic?{instruction:'마법사 기본 덱을 선택하세요.',target:'.preview-hero-tile.faction-mage'}
          :chosen?{instruction:'마법사 기본 덱의 편집을 여세요. 이번 변경은 연습용 덱에만 적용됩니다.',target:'.preview-deck-shortcuts button:nth-of-type(3)'}
          :{instruction:'기본 덱을 누른 뒤 마법사를 선택하세요.',target:'.preview-deck-shortcuts button:first-child'}
        :phase===2?{instruction:'오른쪽 덱 목록에서 강의 도마뱀 한 장을 제거하세요.',target:deckCard+' .deck-remove'}
        :phase===3||phase===4?{instruction:phase===3?'강의 도마뱀을 다시 넣으세요. 목록에서 카드를 누르면 해당 페이지를 열 수 있습니다.':'2/2 체크가 표시된 강의 도마뱀을 눌러 상세 정보를 확인하세요.',target:document.querySelector(face)?face:deckCard+' .deck-inspect-row'}
        :{instruction:'상세 정보를 닫고 덱 저장을 누르세요. 연습용 덱의 30장 구성과 편입 제한을 검사합니다.',target:sheet?'dialog[open] .collection-detail-header button':'.deck-save-primary'};
      const signature=JSON.stringify(guide);
      if(previous!==signature){previous=signature;onGuide(guide);}
    };
    observe();const timer=setInterval(observe,100);return()=>clearInterval(timer);
  },[phase,onGuide]);
  if(!phase)return <TrainingHome open={()=>setPhase(1)}/>;
  return <main className="lobby-main preview-lobby" data-game-viewport="landscape"><div className="screen-content">
    <Workspace preview editBasicForTutorial deck={deck} setDeck={update} storage={storage} onSaved={entry=>{
      if(phase!==5)return;
      validateDeck(entry.deck,catalog);onComplete();
    }}/>
  </div></main>;
}
function TrainingHome({open=noMenu}:{open?:()=>void}){
  const [menu,setMenu]=useState<HTMLElement|null>(null);
  return <main className="lobby-main preview-lobby" data-game-viewport="landscape" data-home-backdrop="true">
    <RunehallBackdrop world={homeTheme(practiceProfile)} animated={false}/><LandscapeExperience menu={menu}/>
    <div className="screen-content">
    <div className="lobby-settings-entry"><LobbyDialog label="설정" icon="⚙"><p>전체화면, 사운드와 애니메이션은 메인 화면의 설정에서 변경할 수 있습니다.</p></LobbyDialog></div>
    <RunehallHome profile={practiceProfile} slot={1} developer={false} onOpen={view=>{if(view==='play')open();}} fullscreenMenu={setMenu} update={null}/>
  </div></main>;
}

type TutorialProps={
  index:number;progress:TutorialProgress;finished:boolean;workspace:DeckWorkspaceComponent;
  advance:(mode:'complete'|'skip'|'chapter')=>void;leave:()=>void;replay:(index:number)=>void;
};
export function Tutorial(props:TutorialProps){
  const carried=useRef<GameState|undefined>(undefined);
  return <TutorialLesson key={props.index} {...props} carried={carried}/>;
}
function TutorialLesson({index,progress,finished,workspace,advance,leave,replay,carried}:TutorialProps&{
  carried:React.RefObject<GameState|undefined>;
}){
  const [attempt,setAttempt]=useState(0),[guide,setGuide]=useState<BattleGuide>({});
  const [hint,setHint]=useState(0),[confirmation,setConfirmation]=useState(false);
  const [completion,setCompletion]=useState<string>();
  const [code]=useState(()=>`TRAIN-${Date.now()}-${index}`);
  const lesson=lessons[index],chapter=chapterOf(index),step=lesson.id;
  const standaloneCard=lesson.card||step==='2-9';
  const interactive=step==='1-10'||chapter>=3;
  const passed=()=>advance('complete');
  const finish=(state?:GameState)=>{
    if(step==='3-3')carried.current=state;
    if(lesson.complete)setCompletion(lesson.complete);
    else advance('complete');
  };
  useEffect(()=>{
    if(!interactive||completion||finished){setHint(0);return;}
    setHint(0);
    const first=setTimeout(()=>{if(!document.querySelector('[data-hover-preview],.impact-preview,dialog[open]'))setHint(value=>Math.max(value,1));},10000);
    const second=setTimeout(()=>{if(!document.querySelector('[data-hover-preview],.impact-preview,dialog[open]'))setHint(2);},20000);
    return()=>{clearTimeout(first);clearTimeout(second);};
  },[index,attempt,interactive,completion,finished,guide.target,guide.instruction]);
  if(finished)return <main className="tutorial-finish" data-game-viewport="landscape"><section>
    <h1>튜토리얼 완료</h1><p>이제 룬홀의 전장에 도전할 준비가 되었습니다.</p>
    <ul>{chapters.map((name,i)=><li key={name}>{name} <strong>{chapterStatus(progress,i+1)}</strong></li>)}</ul>
    <div className="tutorial-actions"><button type="button" onClick={leave}>메인 화면으로</button><button type="button" className="secondary" onClick={()=>replay(chapterStart(5))}>다시 연습하기</button></div>
  </section></main>;
  const next=completion?passed:!interactive?passed:guide.done?()=>finish():undefined;
  const instructions=completion??guide.instruction??lesson.instruction;
  const start=chapterStart(chapter),end=chapterStart(chapter+1);
  return <div className="tutorial-stage">
    {step==='1-10'?<DeckExercise key={attempt} Workspace={workspace} onGuide={setGuide} onComplete={finish}/>
      :chapter===1?<TrainingHome/>
      :standaloneCard?<main className="tutorial-card-study" data-game-viewport="landscape"><LandscapeExperience/>{step==='2-9'?<div className="tutorial-rarity">
        {rarityExamples().map((card,i)=><div className="tutorial-face" key={card.id}><BattleCard card={card} displayOnly/><strong>{['기본','일반','희귀','영웅','전설'][i]}</strong></div>)}
      </div>:<div className="tutorial-face"><BattleCard card={catalog[lesson.card!]} displayOnly/></div>}</main>
      :<TutorialBattle key={attempt} id={step} code={code+'-'+attempt} initial={step==='3-4'&&attempt===0?carried.current:undefined} observe={setGuide} complete={finish} leave={leave}/>}
    <TutorialOverlay heading={`${chapter}장 · ${chapters[chapter-1]} · ${index-start+1}/${(end<0?lessons.length:end)-start}`}
      title={lesson.title} instruction={instructions} target={!completion?guide.target??lesson.target:undefined} destination={guide.destination} showArrow={hint>=2&&!completion}
      detail={guide.notice||(hint===1?'강조된 위치와 안내 문구를 확인하세요.':hint>=2?'화살표가 표시되면 출발점에서 대상까지 드래그하세요. 버튼은 직접 눌러 진행하세요.':undefined)}
      next={next} controls={<>
        <button type="button" className="secondary" onClick={()=>setHint(value=>value===0?1:2)}>힌트</button>
        <button type="button" className="secondary" onClick={()=>{setCompletion(undefined);setGuide({});setAttempt(value=>value+1);setHint(0);}}>현재 실습 다시 시작</button>
        <button type="button" className="secondary" onClick={()=>advance('skip')}>현재 실습 건너뛰기</button>
        <button type="button" className="secondary" onClick={()=>advance('chapter')}>현재 장 건너뛰기</button>
        <button type="button" className="secondary" onClick={()=>setConfirmation(value=>!value)}>튜토리얼 종료</button>
        {confirmation&&<button type="button" onClick={leave}>종료하고 메인으로</button>}
      </>}/>
  </div>;
}
