import type {BotDifficulty} from '../engine/src/index.ts';

const adventureLevels=[15,15,15,16,16,16,17,17,17,18,18,19,19,20,20] as const;
const arenaLevels=[21,22,23,24,25] as const;

export function adventureAiLevel(stage:number,stageCount:number=adventureLevels.length):BotDifficulty{
  if(!Number.isInteger(stage)||stage<1||stage>stageCount)throw new Error('잘못된 모험 스테이지');
  // Match the endpoints for both the 15-stage Prairie and the older 13-stage route.
  const index=Math.round((stage-1)*(adventureLevels.length-1)/(stageCount-1));
  return adventureLevels[index];
}

export function arenaAiLevel(rankIndex:number):BotDifficulty{
  const level=arenaLevels[Math.floor(rankIndex/5)];
  if(level===undefined)throw new Error('잘못된 투기장 명예 등급');
  return level;
}
