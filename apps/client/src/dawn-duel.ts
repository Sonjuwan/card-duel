import {canResumeCardVersion,savedBattleCatalog} from './saved-battle-catalog.ts';
import {hasDawnOpponentTuning} from '../../../packages/campaign/opponent-ai.ts';
import {dawnMatchSetup} from '../../../packages/campaign/match.ts';
import type {DawnBattle,DawnProgress} from '../../../packages/campaign/progress.ts';
import type {BotDifficulty,Catalog,Deck} from '../../../packages/engine/src/index.ts';
import type {AnimationSpeed,RoomView} from '../../../packages/protocol.ts';
import {LocalDuel} from './local-duel.ts';
import type {LocalDuelCheckpoint,LocalDuelInput} from './local-duel.ts';

function dawnInput(battle:DawnBattle|undefined,base:Catalog,deck:Deck,catalogHash:string,animationSpeed:AnimationSpeed,projectionUnlocked?:boolean):LocalDuelInput{
  if(!battle)throw new Error('보관 중인 여명의 길목 경기가 없습니다.');
  const {catalog,opponent,seats}=dawnMatchSetup(base,battle,deck,projectionUnlocked);
  return {catalog,deck,catalogHash,animationSpeed,code:battle.id,seed:battle.seed,difficulty:battle.aiLevel as BotDifficulty,
    heroClass:opponent.heroClass,practiceOpponentDeck:opponent,campaignSeats:seats,
    ...((battle.opponentRevision===1||(battle.opponentRevision===2||battle.opponentRevision===3)&&(battle.mode==='adventure'||battle.mode==='adventurePractice')&&hasDawnOpponentTuning(battle.stage))?{dawnOpponentRevision:1 as const}:{})};
}
export function newDawnDuel(progress:DawnProgress,base:Catalog,deck:Deck,hash:string,speed:AnimationSpeed,projectionUnlocked?:boolean){
  return new LocalDuel(dawnInput(progress.battle,base,deck,hash,speed,projectionUnlocked));
}
export function newDawnTrial(battle:DawnBattle,base:Catalog,deck:Deck,speed:AnimationSpeed){
  return new LocalDuel(dawnInput(battle,base,deck,'',speed));
}
export function restoreDawnDuel(progress:DawnProgress,base:Catalog,saved:LocalDuelCheckpoint,hash:string){
  const {catalog,...input}=dawnInput(progress.battle,savedBattleCatalog(base,saved.catalogHash),saved.input.deck,saved.catalogHash,saved.input.animationSpeed??'normal');
  if(!canResumeCardVersion(saved.catalogHash,hash)||saved.summary.code!==input.code||saved.input.seed!==input.seed||
    saved.input.dawnOpponentRevision!==input.dawnOpponentRevision||
    saved.input.difficulty!==input.difficulty||JSON.stringify(saved.input.practiceOpponentDeck)!==JSON.stringify(input.practiceOpponentDeck)){
    throw new Error('이 경기의 카드 데이터나 상대 후보가 변경됐습니다. 원본 저장을 보존했습니다.');
  }
  return LocalDuel.restore({...saved,input:{...saved.input,...input}},catalog,saved.catalogHash);
}
export function canDawnBotMove(room:RoomView){
  return room.status!=='finished'&&(room.state?.phase==='playing'&&room.state.activePlayer===1||
    room.state?.phase==='mulligan'&&room.state.self.mulliganDone&&!room.state.opponent.mulliganDone);
}
