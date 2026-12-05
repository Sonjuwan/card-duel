import {dawnCrossroads,dawnRank,dawnStages,dawnRewardIds} from './design.ts';
import {adventureAiLevel,arenaAiLevel} from './difficulty.ts';
import {adventureOpponent,arenaOpponent} from './opponents.ts';
import {hasDawnOpponentTuning} from './opponent-ai.ts';

export type DawnSlot=1|2|3;
export type DawnMode='adventure'|'arena'|'boss'|'adventurePractice'|'arenaPractice';
const modes:DawnMode[]=['adventure','arena','boss','adventurePractice','arenaPractice'];
export const isDawnPractice=(mode:DawnMode)=>mode==='adventurePractice'||mode==='arenaPractice';
export const isDawnArena=(mode:DawnMode)=>mode==='arena'||mode==='arenaPractice';
export type DawnOutcome='win'|'loss'|'draw';
export type DawnSpeed='fast'|'normal'|'slow';
export interface DawnBattle {
  id:string;
  mode:DawnMode;
  stage:number;
  deckId:string;
  playerUnlockIndex:number;
  aiLevel:number;
  seed:number;
  opponentRevision?:1|2|3;
}
export interface DawnProgress {
  schema:1;
  slot:DawnSlot;
  seed:number;
  stage:number;
  conquered:number[];
  stageXp:number;
  carryXp:number;
  rewardedWins:number;
  activityXp:number;
  regularWins:number;
  regularAttempts:number;
  arenaAttempts:number;
  rankPoints:number;
  nextBattle:number;
  speed:DawnSpeed;
  battle?:DawnBattle;
}
const stageAt=(stage:number)=>dawnStages[stage-1];
const stageFloor=(stage:number)=>stageAt(stage-1)?.arena_cumulative_points_required??0;
const full=()=>dawnStages.length;
const whole=(n:unknown,min:number,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;

export function newDawnProgress(slot:DawnSlot,seed:number):DawnProgress{
  if(![1,2,3].includes(slot)||!whole(seed,0,0xffffffff))throw new Error('잘못된 모험 슬롯 또는 시드');
  return {schema:1,slot,seed,stage:1,conquered:[],stageXp:0,carryXp:0,rewardedWins:0,activityXp:0,regularWins:0,regularAttempts:0,arenaAttempts:0,rankPoints:0,nextBattle:1,speed:'normal'};
}
export function dawnUnlockIndex(state:DawnProgress):number{
  return stageAt(state.stage).start_owned_count-dawnCrossroads.initial_cards.length+Math.floor(state.stageXp/dawnCrossroads.reward_xp_per_card);
}
export function dawnOwnedCards(state:DawnProgress):string[]{
  return [...dawnCrossroads.initial_cards,...dawnRewardIds.slice(0,dawnUnlockIndex(state))];
}
export function dawnProgressView(state:DawnProgress){
  const stage=stageAt(state.stage),complete=state.conquered.length===full();
  const rankLocked=state.rankPoints===stage.arena_cumulative_points_required;
  const missing=[
    ...(state.regularWins<stage.general_required_wins?['adventure' as const]:[]),
    ...(state.stageXp<stage.xp_required?['cards' as const]:[]),
    ...(!rankLocked?['arena' as const]:[]),
  ];
  return {stage,complete,rank:dawnRank(state.rankPoints),rankLocked,missing,bossReady:!complete&&!missing.length,
    subarea:stage.subareas[Math.min(stage.subareas.length-1,Math.floor(state.regularWins/9))]};
}
function battleFor(state:DawnProgress,mode:DawnMode,serial:number,requestedStage=state.stage):DawnBattle{
  const view=dawnProgressView(state);
  const practice=isDawnPractice(mode);
  const stage=practice?requestedStage:state.stage;
  if(!whole(stage,1,state.stage)||!practice&&requestedStage!==state.stage)throw new Error('잠긴 모험 지역입니다.');
  if(!practice&&(view.complete||mode==='adventure'&&state.regularWins===view.stage.general_required_wins||
    mode==='arena'&&view.rankLocked||mode==='boss'&&!view.bossReady))throw new Error('현재 진행 상태에서는 이 전투를 시작할 수 없습니다.');
  const s=String(stage).padStart(2,'0'),playerUnlockIndex=dawnUnlockIndex(state);
  const arena=isDawnArena(mode);
  const aiLevel=arena?arenaAiLevel(view.rank.index):adventureAiLevel(stage,dawnStages.length);
  let deckId:string;
  if(mode==='adventure'||mode==='adventurePractice'){
    const ai=adventureOpponent(state.seed,stage,practice?serial%36:state.regularWins,practice?0:state.regularAttempts);
    deckId=`adv_s${s}_${ai.slot}`;
  }else if(arena){
    deckId=arenaOpponent(state.seed,practice?serial:state.arenaAttempts).slot;
  }else{
    deckId=view.stage.boss.deck_id;
  }
  return {id:`${state.slot}:${state.seed}:${serial}`,mode,stage,deckId,playerUnlockIndex,aiLevel,
    seed:(Math.imul(state.seed^0x9747b28c,1664525)+Math.imul(serial,1013904223))>>>0,
    ...(arena?{}:{opponentRevision:2 as const})};
}
export function startDawnBattle(state:DawnProgress,mode:DawnMode,stage?:number,pirate=false):DawnProgress{
  if(!modes.includes(mode))throw new Error('잘못된 모험 전투 모드');
  if(state.battle)throw new Error('진행 중인 모험 전투가 있습니다.');
  const battle=battleFor(state,mode,state.nextBattle,stage);
  if(pirate&&/(?:^|_)c3_a/.test(battle.deckId))battle.opponentRevision=3;
  return {...state,battle,nextBattle:state.nextBattle+1};
}
export function finishDawnBattle(state:DawnProgress,id:string,outcome:DawnOutcome,questXp=0):DawnProgress{
  if(state.battle?.id!==id)return state;
  if(!['win','loss','draw'].includes(outcome)||!whole(questXp,0,1000000))throw new Error('잘못된 전투 결과');
  const {battle,...next}=state;
  if(isDawnPractice(battle.mode))return next;
  const stage=stageAt(next.stage);
  if(battle.mode==='arena'){
    const points=outcome==='win'?dawnCrossroads.rules.arena_win_points:outcome==='loss'?dawnCrossroads.rules.arena_loss_points:0;
    next.arenaAttempts++;
    next.rankPoints=Math.min(stage.arena_cumulative_points_required,Math.max(stageFloor(next.stage),next.rankPoints+points));
  }
  if(battle.mode==='adventure'){
    if(outcome==='win'){next.regularWins++;next.regularAttempts=0;}
    else next.regularAttempts++;
  }
  if(battle.mode==='boss'){
    if(outcome==='win'){
      next.conquered=[...next.conquered,next.stage];
      next.activityXp+=100;
      if(next.stage<full()){
        next.stage++;
        next.stageXp=Math.min(next.carryXp,stageAt(next.stage).xp_required);
        next.carryXp-=next.stageXp;
        next.regularWins=next.regularAttempts=next.rewardedWins=0;
      }
    }
    return next;
  }
  if(outcome==='win'){
    next.activityXp+=50;
    if(next.stageXp<stage.xp_required){
      const k=++next.rewardedWins;
      const quota=(wins:number)=>Math.floor(wins*stage.xp_schedule_numerator/stage.xp_schedule_denominator);
      const earned=quota(k)-quota(k-1);
      next.carryXp+=Math.max(0,next.stageXp+earned-stage.xp_required);
      next.stageXp=Math.min(stage.xp_required,next.stageXp+earned);
    }
  }
  const appliedQuest=Math.min(questXp,stage.xp_required-next.stageXp);
  next.stageXp+=appliedQuest;
  next.activityXp+=questXp-appliedQuest;
  return next;
}

export function validateDawnProgress(raw:unknown,slot:DawnSlot):DawnProgress{
  const v=raw as DawnProgress|undefined;
  const invalid=()=>new Error('모험 저장 데이터에 불일치가 있습니다. 원본을 보존했습니다.');
  if(!v||v.schema!==1||v.slot!==slot||!whole(v.stage,1,full())||!whole(v.seed,0,0xffffffff))throw invalid();
  const stage=stageAt(v.stage);
  if(!Array.isArray(v.conquered)||![v.stage-1,full()].includes(v.conquered.length)||v.conquered.some((s,i)=>s!==i+1)||
    (v.conquered.length===full()&&v.stage!==full())||
    !whole(v.stageXp,0,stage.xp_required)||!whole(v.rankPoints,stageFloor(v.stage),stage.arena_cumulative_points_required)||
    !whole(v.regularWins,0,36)||!whole(v.rewardedWins,0,stage.xp_schedule_denominator)||
    ![v.carryXp,v.activityXp,v.regularAttempts,v.arenaAttempts].every(n=>whole(n,0))||
    !whole(v.nextBattle,1)||!['fast','normal','slow'].includes(v.speed))throw invalid();
  const view=dawnProgressView(v);
  if(view.complete&&view.missing.length)throw invalid();
  if(v.battle){
    try{
      if(!modes.includes(v.battle.mode)||v.nextBattle<2)throw invalid();
      const expected=battleFor(v,v.battle.mode,v.nextBattle-1,v.battle.stage);
      const revision=v.battle.opponentRevision;
      const legacyTuning=revision===1&&(expected.mode==='adventure'||expected.mode==='adventurePractice')&&hasDawnOpponentTuning(expected.stage);
      const pirateRevision=revision===3&&/(?:^|_)c3_a/.test(expected.deckId);
      if(revision!==undefined&&revision!==expected.opponentRevision&&!legacyTuning&&!pirateRevision)throw invalid();
      const legacyLevel=isDawnArena(expected.mode)?view.rank.ai_profile_level:
        expected.mode==='boss'?stage.boss_ai_level:stageAt(expected.stage).ai_level;
      for(const key of Object.keys(expected) as (keyof DawnBattle)[]){
        if(key==='opponentRevision'||key==='aiLevel'&&v.battle.aiLevel===legacyLevel)continue;
        if(v.battle[key]!==expected[key])throw invalid();
      }
    }catch{throw invalid();}
  }
  return v;
}
