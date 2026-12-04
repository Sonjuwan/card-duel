import {InstructorArt} from './InstructorArt.tsx';
import {dawnPlaytestStorageKey} from './solo-slots.ts';
import {memo,useRef,useState,type ReactNode} from 'react';
import type {Card,Catalog,HeroClass,PlayerId} from '../../../packages/engine/src/index.ts';
import {heroEmote,HERO_DIALOGUE,EMOTE_LABELS} from './battle-dialogue.ts';
import type {DialogueLine,Emote} from './battle-dialogue.ts';
import {battleDialogueVoicePaused,dialogueVoiceEnabled,setDialogueVoiceEnabled,previewDialogue} from './dialogue-voice.ts';
import {AudioMixer} from './AudioMixer.tsx';
import {LocalCardArt,LocalHeroArt} from './local-art.tsx';
import {className} from './data.ts';
import {battleHapticsEnabled,setBattleHaptics,hapticSupported,previewBattleHaptics} from './battle-haptics.ts';
import {battleFxQuality,normalizeFxQuality,setBattleFxQuality} from './battle-fx-quality.ts';

type Caption=DialogueLine&{key:number;expires:number};
export type CaptionMode='all'|'emotes'|'off';
export function captionMode(raw:unknown):CaptionMode{return raw==='off'||raw==='emotes'?raw:'all';}
export function readCaptionMode():CaptionMode{try{return captionMode(globalThis.localStorage?.getItem(dawnPlaytestStorageKey('card-duel-dialogue-captions')));}catch{return 'all';}}
export function writeCaptionMode(value:CaptionMode){try{localStorage.setItem(dawnPlaytestStorageKey('card-duel-dialogue-captions'),value);}catch{}}
export function filterCaptions<T extends Pick<DialogueLine,'kind'|'side'>>(captions:readonly T[],side:PlayerId,mode:CaptionMode){return mode==='off'?[]:captions.filter(c=>c.side===side&&(mode==='all'||c.kind==='emote'));}
export function unexpiredCaptions<T extends {expires:number}>(captions:readonly T[],now:number):T[]{return captions.filter(c=>c.expires>now);}
/** A single timer tracks the earliest caption expiry, independent of hit count. */
export function nextCaptionDelay(captions:readonly {expires:number}[],now:number):number|null{
  if(!Number.isFinite(now)||!captions.length)return null;
  const earliest=Math.min(...captions.map(c=>c.expires));return Number.isFinite(earliest)?Math.max(1,earliest-now):null;
}
export const DialogueCaptions=memo(function DialogueCaptions({captions,side,catalog,hero,heroForm,instructor,mode='all'}:{captions:readonly Caption[];side:PlayerId;catalog:Catalog;hero:HeroClass;heroForm?:'jaraxxus';instructor?:boolean;mode?:CaptionMode}){
  const lines=filterCaptions(captions,side,mode),story=lines.findLast(line=>line.story);
  const visible=story?[story]:lines.slice(-3);
  return <div className="battle-dialogue-captions" aria-live="polite" aria-relevant="additions" aria-atomic="false" data-story-caption={story?true:undefined}>{visible.map(c=>{const card=c.cardId?catalog[c.cardId]:undefined,isHero=!c.cardId&&c.speaker===className[hero];return <div key={c.key} className={`battle-dialogue-line line-${c.kind}`} data-opponent-bubble data-opponent-story={c.story}><span className="dialogue-portrait" aria-hidden="true">{card?<LocalCardArt card={card}/>:isHero&&instructor?<InstructorArt/>:isHero?<LocalHeroArt heroClass={hero} heroForm={heroForm}/>:<span className="dialogue-portrait-placeholder">{c.speaker==='비밀'?'?':'✦'}</span>}</span><span className="dialogue-copy"><small>{isHero&&instructor?'훈련 교관':c.speaker}</small><span>{c.text}</span></span></div>;})}{!story&&lines.length>3&&<small className="dialogue-overflow">외 {lines.length-3}개 대사</small>}</div>;
});
export function DialogueSettings({hero,mode,onMode,disabled,displayControls,management}:{hero:HeroClass;mode:CaptionMode;onMode:(mode:CaptionMode)=>void;disabled:boolean;displayControls?:ReactNode;management?:ReactNode}){
  const [voice,setVoice]=useState(dialogueVoiceEnabled);
  const [message,setMessage]=useState('');
  const [haptics,setHaptics]=useState(battleHapticsEnabled),[hapticMessage,setHapticMessage]=useState('');const canHaptics=hapticSupported();
  const [quality,setQuality]=useState(battleFxQuality);
  const preview=()=>{
    const status=previewDialogue(heroEmote(hero,0,'greet'));
    setMessage({requested:'기기 음성 재생 요청됨',muted:'대사 음성 및 볼륨을 켜 주세요.',unavailable:'사용할 수 있는 한국어 음성이 없습니다.',failed:'음성 재생 요청에 실패했습니다.'}[status]);
  };
  return <div className="battle-settings-columns">
    <div className="battle-settings-audio"><section className="battle-setting-group" aria-label="오디오"><h3>오디오</h3>
      <AudioMixer includeEffects/>
      <div className="battle-setting-buttons">
        <button type="button" className="secondary dialogue-voice-toggle" aria-pressed={voice} disabled={battleDialogueVoicePaused}
          onClick={()=>{setDialogueVoiceEnabled(!voice);setVoice(!voice);}}>대사 음성 {battleDialogueVoicePaused?'일시 중지':voice?'켜짐':'꺼짐'}</button>
        <button type="button" className="secondary" disabled={disabled||battleDialogueVoicePaused} onClick={preview}>내 영웅 음성 미리듣기</button>
      </div>
      {message&&<small className="voice-preview-status" role="status">{message}</small>}
    </section>{displayControls}</div>
    <div className="battle-settings-actions"><section className="battle-setting-group" aria-label="전투 연출"><h3>전투 연출</h3>
      <label className="battle-setting-select">전투 연출 품질<select aria-label="전투 연출 품질" value={quality}
        onChange={e=>{const next=normalizeFxQuality(e.target.value);setBattleFxQuality(next);setQuality(next);}}>
        <option value="auto">자동 · 기기 맞춤</option><option value="economy">절전 · 가벼운 효과</option><option value="rich">풍부 · 화려한 효과</option>
      </select></label>
      <label className="battle-setting-select">자막 표시<select aria-label="대사 자막 표시" value={mode} onChange={e=>onMode(captionMode(e.target.value))}>
        <option value="all">모든 대사</option><option value="emotes">감정표현만</option><option value="off">표시 안 함</option>
      </select></label>
      <div className="battle-setting-buttons">
        <button type="button" className="secondary" disabled={!canHaptics} aria-pressed={haptics&&canHaptics}
          onClick={()=>{setBattleHaptics(!haptics);setHaptics(!haptics);setHapticMessage('');}}>전투 진동 {haptics&&canHaptics?'켜짐':'꺼짐'}</button>
        <button type="button" className="secondary" disabled={!canHaptics||!haptics||disabled}
          onClick={()=>setHapticMessage(previewBattleHaptics()?'진동 요청됨':'이 환경에서 진동을 시작할 수 없습니다.')}>진동 미리 체험</button>
      </div>
      {(!canHaptics||hapticMessage)&&<small role="status">{hapticMessage||'이 기기는 진동을 지원하지 않습니다.'}</small>}
    </section>{management}</div>
  </div>;
}
export function EmoteMenu({hero,onEmote,cooldown}:{hero:HeroClass;onEmote:(emote:Emote)=>void;cooldown:boolean}){
  const details=useRef<HTMLDetailsElement>(null);
  const close=()=>{const menu=details.current;if(!menu)return;menu.open=false;menu.querySelector<HTMLElement>('summary')?.focus();};
  return <details className="battle-emote-menu" ref={details} onKeyDown={e=>{if(e.key==='Escape'&&e.currentTarget.open){e.preventDefault();e.stopPropagation();close();}}}><summary>감정표현</summary><div className="battle-emote-options" role="group" aria-label="직업 고유 감정표현"><button type="button" className="battle-emote-close" onClick={close}>감정표현 닫기</button>{(Object.keys(EMOTE_LABELS) as Emote[]).map(key=><button key={key} type="button" disabled={cooldown} title={HERO_DIALOGUE[hero].emotes[key]} onClick={()=>{onEmote(key);close();}}><b>{EMOTE_LABELS[key]}</b><span>{HERO_DIALOGUE[hero].emotes[key]}</span></button>)}<small>{cooldown?'잠시 후 다시 사용할 수 있습니다.':'AI가 직업별 대사로 답합니다.'}</small></div></details>;
}
