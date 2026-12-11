export const defaultBudget=Object.freeze({minutes:120,cpuMinutes:60,experiments:8});

export function validateBudget(b,{resume=false}={}){
  const valid=(value,max)=>Number.isFinite(value)&&value>0&&value<=max&&(resume||Number.isSafeInteger(value));
  if(!b||!(b.minutes===null||valid(b.minutes,1440))||!valid(b.cpuMinutes,1440)
      ||!Number.isSafeInteger(b.experiments)||b.experiments<1||b.experiments>30)
    throw Error('자원 한도를 확인하세요. 무제한 실행에는 분 입력이 필요 없습니다.');
  return {minutes:b.minutes,cpuMinutes:b.cpuMinutes,experiments:b.experiments};
}
export function elapsedBudget(budget,elapsedMs,cpuMicros,completed,stopping){
  const minutes=budget.minutes===null?null:Math.max(0,budget.minutes-elapsedMs/60_000);
  const cpuMinutes=Math.max(0,budget.cpuMinutes-cpuMicros/60_000_000);
  const experiments=Math.max(0,budget.experiments-completed);
  return {minutes,cpuMinutes,experiments,reason:stopping?'사용자 요청':minutes===0?'경과 시간 한도':
    cpuMinutes===0?'CPU 한도':experiments===0?'이번 실행의 실험 한도':null};
}
