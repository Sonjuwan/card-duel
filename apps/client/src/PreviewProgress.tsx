import {rewardTheme} from './world-themes.ts';
import {nextQuestMidnight} from '../../../packages/quest-calendar.ts';
import {careerOf,totalMatches,winPercentage} from '../../../packages/career.ts';
import {QUEST_SLOTS} from '../../../packages/quest-types.ts';
import {LocalHeroArt} from './local-art.tsx';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {KeyboardEvent,MouseEvent} from 'react';
import {RankCrest,rankTitle} from './RankCrest.tsx';
import {playCinematicSound} from './battle-sound.ts';
import type {AccountProfile,GrowthView,RewardPath} from '../../../packages/account-protocol.ts';
import {activeRewardPath,playerRewardPaths,rewardMilestones,rewardPathXp,rewardPaths,rewardProgressXp} from '../../../packages/reward-road.ts';
import {rankInfo} from '../../../packages/progression.ts';
import {catalog,className} from './data.ts';
import {BattleCard} from './battle-pieces.tsx';
import {displayCardName} from './card-names.ts';
import type {HeroClass} from '../../../packages/engine/src/index.ts';

export function PreviewRank({profile,growth}:{profile?:AccountProfile;growth?:GrowthView}){
  if(!profile||!growth)return <section className="preview-progress">성장 기록을 불러오는 중입니다.</section>;
  const rank=rankInfo(profile.rank,growth.ranks),next=growth.ranks.find(item=>item.rank===profile.rank+1);
  const target=next?.minimumXp??0;
  const stats=careerOf(profile).record;
  const rate=winPercentage(stats);
  return <section className="preview-progress rank-dashboard" aria-label="등급">
    <div className="preview-progress-feature"><RankCrest rank={rank}/><strong className="preview-progress-rank">{rankTitle(rank)}</strong><p>{profile.rank} / 25단계</p>
      <div className="rank-stars" aria-label={`승급 승리 ${profile.rankWins}/${growth.winsPerRank}`}>{Array.from({length:growth.winsPerRank},(_,i)=><span key={i} data-earned={i<profile.rankWins} aria-hidden="true">✦</span>)}</div>
    </div>
    <div className="preview-progress-detail">{next?<><RankCrest rank={next}/><h3>{rankTitle(next)}까지</h3>
      <p>{Math.max(0,growth.winsPerRank-profile.rankWins)}승 · {profile.xp>=target?'XP 조건 충족':`${(target-profile.xp).toLocaleString('ko-KR')} XP 남음`}</p>
      <progress aria-label="승급 XP" max={Math.max(1,target)} value={target?Math.min(profile.xp,target):1}/>
    </>:<h3>최고 등급</h3>}<p>{totalMatches(stats)}전 · {stats.wins}승 {stats.losses}패 {stats.draws}무 · 승률 {rate===null?'—':rate+'%'}</p></div>
  </section>;
}

type RewardPathProps={profile:AccountProfile;growth:GrowthView};
const rarityLabels={basic:'기본',common:'일반',rare:'희귀',epic:'영웅',legendary:'전설'};
const formatXp=(xp:number)=>xp.toLocaleString('ko-KR');

export function PreviewRewards({profile,growth,onCatalog}:{profile?:AccountProfile;growth?:GrowthView;onCatalog?:(id:string)=>void}){
  const [viewed,setViewed]=useState<string>();
  if(!profile||!growth)return <section className="preview-progress">성장 기록을 불러오는 중입니다.</section>;
  const paths=playerRewardPaths(growth),active=activeRewardPath(profile,growth).path;
  const inspected=paths.find(path=>path.id===viewed)??active;
  const owned=new Set(profile.ownedCards);
  const status=(path:RewardPath)=>profile.rewardRoad?.paths[path.id]?.complete?'완료':path.id===active.id&&!path.preview?'진행 중':'잠금';
  return <RewardRoad key={inspected.id} path={inspected} owned={owned} xp={rewardProgressXp(profile,inspected)} status={status(inspected)} lifetimeXp={profile.xp} onCatalog={onCatalog}
    pathNav={<nav className="reward-path-picker" aria-label="보상의 길 열람">{paths.map(path=><button
      key={path.id} type="button" className="secondary" data-active={status(path)==='진행 중'} aria-pressed={inspected.id===path.id}
      onClick={()=>setViewed(path.id===active.id?undefined:path.id)}>
      <span>{path.name}</span><small>{status(path)==='잠금'?'🔒 ':''}{status(path)} · {path.cardIds.filter(id=>owned.has(id)).length}/{path.cardIds.length}</small>
    </button>)}</nav>}
    reservedXp={profile.rewardRoad?.reservedXp??0}/>;
}

export function RewardRoadSection({profile,growth}:RewardPathProps){
  return <details><summary>보상의 길</summary><PreviewRewards profile={profile} growth={growth}/></details>;
}

function rewardCardName(id:string,previewName?:string){
  return previewName??(catalog[id]?displayCardName(catalog[id],false):id);
}

function RewardRoad({path,owned,xp,status,pathNav,reservedXp,lifetimeXp,onCatalog}:{
  path:RewardPath;owned:ReadonlySet<string>;xp:number;status:string;pathNav:React.ReactNode;reservedXp:number;lifetimeXp:number;onCatalog?:(id:string)=>void;
}){
  const rewards=rewardMilestones(path);
  const preview=new Map(path.preview?.cards.map(card=>[card.id,card]));
  const next=rewards.findIndex(item=>item.xp>xp);
  const [position,setPosition]=useState<number>();
  const [bundle,setBundle]=useState<(typeof rewards)[number]>();
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(bundle&&!dialog.current?.open)dialog.current?.showModal();},[bundle]);
  const perPage=5;
  const last=Math.max(0,rewards.length-perPage);
  const start=Math.min(position??Math.max(0,(next<0?rewards.length-1:next)-2),last);
  const touch=useRef<number|null>(null);
  const nextIndex=next<0?rewards.length:next;
  const lower=nextIndex>0?rewards[nextIndex-1].xp:0;
  const upper=rewards[nextIndex]?.xp??xp;
  const fractional=Math.max(0,Math.min(1,(xp-lower)/Math.max(1,upper-lower)));
  const roadPercent=Math.max(0,Math.min(100,(nextIndex-1-start+fractional)/(perPage-1)*100));
  const turn=(direction:number)=>setPosition(Math.max(0,Math.min(last,start+direction*perPage)));
  const nextCard=rewards[next]?.cards[0]?.cardId;
  const playable=nextCard?catalog[nextCard]:undefined;
  const rarity=nextCard?(preview.get(nextCard)?.rarity??(playable?.kind!=='coin'?playable?.rarity:undefined)):undefined;
  const appearance=rewardTheme(path.id);
  return <section className="reward-road" data-reward-theme={appearance.theme} data-reward-crest={appearance.crest} style={appearance.style} aria-label="보상의 길" onTouchStart={e=>{touch.current=e.touches[0]?.clientX??null;}} onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{
    const x=e.changedTouches[0]?.clientX;
    if(touch.current!==null&&x!==undefined&&Math.abs(x-touch.current)>45)turn(x<touch.current?1:-1);
    touch.current=null;
  }}>
    <header>
      {pathNav}
      <h2>{path.name}</h2>
      <p><strong>{formatXp(xp)} / {formatXp(rewardPathXp(path))} XP</strong>{' · '}
        {status==='완료'?'해금 완료':next<0?'목표 XP 충족':`${rarity?rarityLabels[rarity]+' · ':''}다음 보상까지 ${formatXp(rewards[next].xp-xp)} XP · 해금 비용 ${formatXp(rewards[next].cost)} XP`}
        {path.preview?' · 카드 적용 대기':''}{status==='잠금'&&!path.preview?' · 앞선 보상의 길 완료 필요':''}
        {` · 누적 ${formatXp(lifetimeXp)} XP`}
        {reservedXp>0?` · 별도 보관 ${formatXp(reservedXp)} XP`:''}
      </p>
    </header>
    <button className="secondary road-edge previous" type="button" aria-label="이전 보상 구간" disabled={start===0} onClick={()=>turn(-1)}>◀</button>
    <div className="road-cards" style={{'--road-progress':`${roadPercent}%`} as React.CSSProperties}>
      <span className="road-progress" role="progressbar" aria-label="보상의 길 전체 진행률" aria-valuenow={xp} aria-valuemax={rewardPathXp(path)||1}/>
      {rewards.slice(start,start+perPage).map((item,i)=>{
        const {cardId}=item.cards[0],isBundle=item.cards.length>1;
        const acquired=item.cards.every(card=>owned.has(card.cardId));
        const isNext=status==='진행 중'&&start+i===next;
        const known=catalog[cardId];
        return <div key={item.xp} className="road-stop" data-state={acquired?'owned':isNext?'next':'locked'}>
          {isBundle?<button type="button" className="secondary road-bundle" onClick={()=>setBundle(item)}><span>전설 묶음</span><span>{item.cards.length}종</span></button>
            :known?<BattleCard card={known} enabled={acquired&&!!onCatalog} onClick={acquired&&onCatalog?()=>onCatalog(cardId):undefined}/>
            :<span className="road-bundle road-preview-card">{rewardCardName(cardId,preview.get(cardId)?.name)}</span>}
          <span className="road-marker" aria-label={acquired?'획득 완료':isNext?'다음 보상':'잠김'}>{acquired?'✓':isNext?'◆':'·'}</span>
          <small title={`해금 비용 ${formatXp(item.cost)} XP`}>{formatXp(item.xp)} XP</small>
        </div>;
      })}
    </div>
    <button className="secondary road-edge next" type="button" aria-label="다음 보상 구간" disabled={start>=last} onClick={()=>turn(1)}>▶</button>
    {bundle&&<dialog ref={dialog} className="lobby-dialog reward-bundle-dialog" aria-label="전설 묶음 카드" onClose={()=>setBundle(undefined)}>
      <h3>전설 묶음 · {bundle.cards.length}종</h3>
      <p>묶음 해금 비용 {formatXp(bundle.cost)} XP · 누적 {formatXp(bundle.xp)} XP</p>
      <ul>{bundle.cards.map(({cardId})=><li key={cardId}>{rewardCardName(cardId,preview.get(cardId)?.name)}</li>)}</ul>
      <button type="button" className="secondary" onClick={()=>dialog.current?.close()}>닫기</button>
    </dialog>}
  </section>;
}
const REWARD_ANIMATION_MS=680;
const MIN_CONFIRM_INTERVAL_MS=500;

export function RewardReveal({cards,growth,rank,onClose}:{cards:string[];growth:GrowthView;rank?:{before:number;after:number};onClose:()=>void}){
  const rewards=useMemo(()=>{
    const bundles=new Map<string,string[]>();
    for(const path of rewardPaths(growth))for(const item of rewardMilestones(path)){
      if(item.cards.length>1){
        const ids=item.cards.map(card=>card.cardId);
        for(const id of ids)bundles.set(id,ids);
      }
    }
    const granted=new Set(cards),used=new Set<string>();
    return cards.flatMap(id=>{
      if(used.has(id))return [];
      const bundle=bundles.get(id);
      const awarded=(bundle??[id]).filter(cardId=>granted.has(cardId));
      for(const cardId of awarded)used.add(cardId);
      return [{ids:awarded,bundleSize:bundle?.length}];
    });
  },[cards,growth]);
  const [index,setIndex]=useState(0);
  const reward=rewards[index],card=reward?catalog[reward.ids[0]]:undefined;
  const after=rank?rankInfo(rank.after):undefined;
  const before=rank?rankInfo(rank.before):undefined;
  const promote=index===rewards.length&&!!after;
  const [readyIndex,setReadyIndex]=useState(-1);
  const ready=readyIndex===index;
  const committedIndex=useRef(-1),pressedIndex=useRef(-1),lastConfirmed=useRef(-Infinity);
  const dialog=useRef<HTMLDivElement>(null);
  useEffect(()=>{dialog.current?.focus();},[]);
  useEffect(()=>{
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fallback=setTimeout(()=>setReadyIndex(index),motion?0:REWARD_ANIMATION_MS+80);
    if(promote&&after&&before)playCinematicSound(after.league===before.league?'rank':'tier');
    if(card)playCinematicSound('xp');
    const sound=card?setTimeout(()=>playCinematicSound(card.kind!=='coin'&&['rare','epic','legendary'].includes(card.rarity)?'rare':'card'),430):undefined;
    return()=>{clearTimeout(fallback);clearTimeout(sound);};
  },[index,card,promote,after,before]);
  const advance=()=>{
    const now=performance.now();
    if(!ready||committedIndex.current===index||now-lastConfirmed.current<MIN_CONFIRM_INTERVAL_MS)return;
    committedIndex.current=index;lastConfirmed.current=now;
    if(index+1<rewards.length||card&&after)setIndex(index+1);
    else onClose();
  };
  const confirmClick=(event:MouseEvent<HTMLDivElement>)=>{
    const pressed=pressedIndex.current===index;
    pressedIndex.current=-1;
    if(event.detail<=1&&pressed)advance();
  };
  const confirmKey=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(['Tab','Enter',' '].includes(event.key))event.preventDefault();
    if(!event.repeat&&(event.key==='Enter'||event.key===' '))advance();
  };
  const rarity=card&&card.kind!=='coin'?card.rarity:undefined;
  return <div ref={dialog} className="preview-card-reward-overlay" role="dialog" aria-modal="true" tabIndex={-1}
    aria-label={card?'새 카드 획득':after?'승급':'보상'} data-ready={ready}
    onPointerDown={event=>{pressedIndex.current=event.isPrimary&&event.button===0&&ready?index:-1;}}
    onPointerCancel={()=>{pressedIndex.current=-1;}} onClick={confirmClick} onKeyDown={confirmKey}>
    <section className="preview-card-reward-popup reward-reveal" data-rarity={rarity} key={index}>
      <h2>{reward?.bundleSize?'전설 묶음 해금':card?'새로운 카드':promote&&after?rankTitle(after)+' 승급!':'보상 획득 완료'}</h2>
      {reward?.bundleSize?<ul className="reward-bundle-award">{reward.ids.map(id=><li key={id}>{rewardCardName(id)}</li>)}</ul>:card&&<div className="preview-reward-popup-card" onAnimationEnd={event=>{if(event.target===event.currentTarget)setReadyIndex(index);}}>
        <BattleCard card={card} enabled displayOnly/>
      </div>}
      {promote&&after&&before&&<div className="promotion-crest" data-tier-up={before.league!==after.league} data-tier={Math.floor((after.rank-1)/5)}><span className="promotion-sparks" aria-hidden="true"/><span className="promotion-previous" aria-hidden="true"><RankCrest rank={before}/></span><span className="promotion-current"><RankCrest rank={after}/></span></div>}
      <p className="reward-reveal-prompt" aria-live="polite">{ready?'화면을 눌러 계속':''}</p>
    </section>
  </div>;
}
function QuestCountdown({until}:{until:number}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const update=()=>setNow(Date.now());
    update();
    const timer=setInterval(update,15_000);
    return()=>clearInterval(timer);
  },[until]);
  const minutes=Math.max(0,Math.ceil((until-now)/60_000));
  const hours=Math.floor(minutes/60),remainder=minutes%60;
  const label=minutes?(hours?`${hours}시간 ${remainder}분`:`${remainder}분`):'곧 충전';
  return <time dateTime={new Date(until).toISOString()}>{label}</time>;
}

export function PreviewQuests({profile,ready}:{profile?:AccountProfile;ready?:boolean}){
  const calendar=profile?.quests?.calendar;
  const until=useMemo(()=>calendar&&nextQuestMidnight(calendar.lastDay,calendar.zone),[calendar?.lastDay,calendar?.zone]);
  return <section className="preview-quests" aria-labelledby="quest-title">
    <h2 id="quest-title">퀘스트</h2>
    <div className="quest-grid">
      {QUEST_SLOTS.map(slot=>{
        const quest=profile?.quests?.active[slot];
        if(!quest)return <div className="quest-empty" key={slot}>
          {until&&ready!==false?<><strong>빈 퀘스트 슬롯</strong><small>다음 충전 <QuestCountdown until={until}/></small></>:
            ready===false?'성장 기록을 확인할 수 없습니다.':'퀘스트를 불러오는 중입니다.'}
        </div>;
        return <article className={`quest-tile faction-${quest.hero}`} key={quest.id}>
          <div className="quest-portrait" aria-hidden="true"><LocalHeroArt heroClass={quest.hero}/></div>
          <div className="quest-content">
            <span className="quest-hero">{className[quest.hero]}</span>
            <h3>{quest.title}</h3>
            <div className="quest-progress">
              <strong>{quest.progress.toLocaleString('ko-KR')} / {quest.target.toLocaleString('ko-KR')}{quest.unit}</strong>
              <small>+{quest.xp} XP</small>
            </div>
            <progress aria-label={`${className[quest.hero]} ${quest.title} 진행도`} value={quest.progress} max={quest.target}/>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
export function PreviewDeveloper({mode,onMode,children}:{mode:'player'|'developer';onMode:(mode:'player'|'developer')=>void;children?:React.ReactNode}){
  return <section className="preview-developer" aria-label="AI 테스트"><h2>AI 테스트</h2><div className="preview-mode-choices"><button type="button" aria-pressed={mode==='player'} className={mode==='player'?'chosen':'secondary'} onClick={()=>onMode('player')}>유저 모드</button><button type="button" aria-pressed={mode==='developer'} className={mode==='developer'?'chosen':'secondary'} onClick={()=>onMode('developer')}>AI 테스트</button></div><small>AI 테스트에서는 XP, 카드 획득, 등급과 유저 전적이 변경되지 않습니다.</small>{mode==='developer'&&children}</section>;
}
