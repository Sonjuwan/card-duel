import {dawnDeckPool} from '../../../packages/campaign/decks.ts';
import {dawnUnlockIndex,isDawnPractice,finishDawnBattle,newDawnProgress,startDawnBattle,validateDawnProgress} from '../../../packages/campaign/progress.ts';
import type {DawnMode,DawnOutcome,DawnProgress,DawnSlot,DawnSpeed} from '../../../packages/campaign/progress.ts';

import {advanceQuests,fillQuests,initialQuests,validQuestProgress} from '../../../packages/quests.ts';
import type {QuestProgress} from '../../../packages/quest-types.ts';
import type {Catalog} from '../../../packages/engine/src/index.ts';
import type {LocalDuelCheckpoint} from './local-duel.ts';

export interface DawnJourneyRecord extends DawnProgress {
  checkpoint?:LocalDuelCheckpoint;
  quests?:QuestProgress;
  matchQuestSerial?:number;
}
function validateRecord(raw:unknown,slot:DawnSlot):DawnJourneyRecord{
  const record=validateDawnProgress(raw,slot) as DawnJourneyRecord;
  if(record.quests&&!validQuestProgress(record.quests))throw new Error('모험 퀘스트 저장이 손상되었습니다.');
  if(record.checkpoint&&(!record.battle||record.checkpoint.summary?.code!==record.battle.id||record.checkpoint.state?.phase==='finished'||
    record.checkpoint.summary.revision!==record.checkpoint.state?.revision||
    !Number.isSafeInteger(record.matchQuestSerial)||record.matchQuestSerial!<0||record.matchQuestSerial!>(record.quests?.serial??0)))throw new Error('모험 전투 저장이 손상되었습니다.');
  return record;
}
const storeName='journeys';
export const DAWN_DATABASE_NAME='runehall-dawn-crossroads-v1';

/** The new journey uses its own store. Legacy matches, decks and growth stay
 * available under the existing slot keys until a player opts into a journey. */
export class DawnSaveStore {
  private readonly databaseName:string;
  constructor(databaseName=DAWN_DATABASE_NAME){this.databaseName=databaseName;}

  private open():Promise<IDBDatabase>{
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(this.databaseName,1);
      request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:'slot'});
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async read(slot:DawnSlot):Promise<DawnJourneyRecord|null>{
    const db=await this.open();
    try{
      return await new Promise((resolve,reject)=>{
        const request=db.transaction(storeName,'readonly').objectStore(storeName).get(slot);
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
          try{resolve(request.result===undefined?null:validateRecord(request.result,slot));}
          catch(error){reject(error);}
        };
      });
    }finally{db.close();}
  }
  private async update(slot:DawnSlot,apply:(previous:DawnJourneyRecord|null)=>DawnJourneyRecord):Promise<DawnJourneyRecord>{
    const db=await this.open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,'readwrite');
        const store=tx.objectStore(storeName),request=store.get(slot);
        let saved:DawnJourneyRecord;
        let updateError:unknown;
        request.onsuccess=()=>{
          try{
            const previous=request.result===undefined?null:validateRecord(request.result,slot);
            saved=validateRecord(apply(previous),slot);
            if(saved!==previous)store.put(saved);
          }catch(error){updateError=error;tx.abort();}
        };
        tx.oncomplete=()=>resolve(saved);
        tx.onabort=()=>reject(updateError??tx.error??new Error('모험 저장 작업이 취소됐습니다.'));
      });
    }finally{db.close();}
  }
  startJourney(slot:DawnSlot,seed:number){
    return this.update(slot,previous=>previous??newDawnProgress(slot,seed));
  }
  startBattle(slot:DawnSlot,mode:DawnMode){
    return this.change(slot,progress=>startDawnBattle(progress,mode));
  }
  finishBattle(slot:DawnSlot,id:string,outcome:DawnOutcome,questXp=0){
    return this.change(slot,progress=>{
      if(progress.checkpoint)throw new Error('저장된 경기의 실제 종료 결과가 필요합니다.');
      return finishDawnBattle(progress,id,outcome,questXp);
    });
  }
  setSpeed(slot:DawnSlot,speed:DawnSpeed){
    return this.change(slot,progress=>({...progress,speed}));
  }
  openMatch(slot:DawnSlot,mode:DawnMode,catalog:Catalog,create:(progress:DawnProgress)=>LocalDuelCheckpoint,stage?:number,journeySeed?:number){
    return this.update(slot,previous=>{
      const progress:DawnJourneyRecord|null=previous??(journeySeed===undefined?null:newDawnProgress(slot,journeySeed));
      if(!progress)throw new Error('이 슬롯에서 먼저 새 여행을 시작하세요.');
      const next=startDawnBattle(progress,mode,stage,!!catalog.pirate_trial_boarding_crew);
      const quests=fillQuests(progress.quests??initialQuests(0,10),catalog,dawnDeckPool(dawnUnlockIndex(next),catalog),
        progress.quests?{}:{starterOffset:next.seed%97});
      return {...next,quests,matchQuestSerial:quests.serial,checkpoint:create(next)};
    });
  }
  saveTurn(slot:DawnSlot,expectedRevision:number,current:LocalDuelCheckpoint,expired=false){
    return this.change(slot,progress=>{
      const previous=progress.checkpoint;
      if(!previous||progress.battle?.id!==current.summary.code||previous.summary.revision!==expectedRevision||
        (current.state.revision!==expectedRevision+1&&(!expired||current.state.revision!==expectedRevision+2))||current.catalogHash!==previous.catalogHash)throw new Error('다른 창에서 경기 상태가 변경되었습니다.');
      if(current.state.phase!=='finished')return {...progress,checkpoint:current};
      const winner=current.state.winner,achieved=winner===0?'win':winner===1?'loss':'draw';
      const {checkpoint:_,matchQuestSerial,...journey}=progress;
      const questEligible=progress.battle.mode!=='boss'&&!isDawnPractice(progress.battle.mode)&&(current.state.reason!=='concede'||current.state.turn>=6);
      const quests=questEligible&&journey.quests?advanceQuests(journey.quests,current.summary.heroClass,current.questCounters??{},matchQuestSerial):undefined;
      return {...finishDawnBattle(journey,current.summary.code,achieved,quests?.xp??0),quests:quests?.state??journey.quests};
    });
  }
  private change(slot:DawnSlot,apply:(progress:DawnJourneyRecord)=>DawnJourneyRecord){
    return this.update(slot,previous=>{
      if(!previous)throw new Error('이 슬롯에서 먼저 새 여행을 시작하세요.');
      return apply(previous);
    });
  }
}
