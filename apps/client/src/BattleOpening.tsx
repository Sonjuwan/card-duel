import {useEffect,useState} from 'react';
import type {Card,PlayerId,PlayerView} from '../../../packages/engine/src/index.ts';
import {LocalCardArt,LocalCardBack,LocalHeroArt} from './local-art.tsx';
import {heroEmote} from './battle-dialogue.ts';
import {dialogueVoicePlaying,speakDialogue,stopDialogueVoice} from './dialogue-voice.ts';

export function BattleOpening({view,seat,portrait,onDone}:{view:PlayerView;seat:PlayerId;portrait?:Card;onDone:()=>void}){
  const [stage,setStage]=useState(0);
  const side=stage===1?seat:seat===0?1:0;
  const player=stage===1?view.self:view.opponent;
  const line=stage?heroEmote(player.heroClass,side,'greet'):undefined;
  const duration=stage===0?720:1350;
  useEffect(()=>{
    if(line){stopDialogueVoice();speakDialogue([line]);}
    let timer:ReturnType<typeof setTimeout>;
    const advance=()=>{
      if(line&&dialogueVoicePlaying()){timer=setTimeout(advance,40);return;}
      if(stage<2)setStage(stage+1);else onDone();
    };
    timer=setTimeout(advance,duration);
    return()=>{clearTimeout(timer);if(line)stopDialogueVoice();};
  },[stage]);
  return <section className="battle-opening" data-opening-stage={['decks','self-dialogue','opponent-dialogue'][stage]} aria-label="전투 시작">
    {[view.self,view.opponent].map((hero,index)=><div key={index} className="battle-opening-seat" data-spotlight={stage===index+1||undefined}>
      <div className="battle-opening-portrait">{index===1&&portrait?<LocalCardArt card={portrait}/>:<LocalHeroArt heroClass={hero.heroClass}/>}</div>
      <div className="battle-opening-deck" aria-hidden="true">{Array.from({length:4},(_,card)=><span key={card}><LocalCardBack/></span>)}</div>
      {stage===index+1&&line&&<p role="status">{line.text}</p>}
    </div>)}
  </section>;
}
