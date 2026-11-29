import {finishDawnBattle,newDawnProgress,startDawnBattle,validateDawnProgress} from '../../../packages/campaign/progress.ts';
import type {DawnMode,DawnOutcome,DawnProgress,DawnSlot,DawnSpeed} from '../../../packages/campaign/progress.ts';

const storeName='journeys';

/** The new journey uses its own store. Legacy matches, decks and growth stay
 * available under the existing slot keys until a player opts into a journey. */
export class DawnSaveStore {
  private readonly databaseName:string;
  constructor(databaseName='runehall-dawn-crossroads-v1'){this.databaseName=databaseName;}

  private open():Promise<IDBDatabase>{
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(this.databaseName,1);
      request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:'slot'});
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async read(slot:DawnSlot):Promise<DawnProgress|null>{
    const db=await this.open();
    try{
      return await new Promise((resolve,reject)=>{
        const request=db.transaction(storeName,'readonly').objectStore(storeName).get(slot);
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
          try{resolve(request.result===undefined?null:validateDawnProgress(request.result,slot));}
          catch(error){reject(error);}
        };
      });
    }finally{db.close();}
  }
  private async update(slot:DawnSlot,apply:(previous:DawnProgress|null)=>DawnProgress):Promise<DawnProgress>{
    const db=await this.open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,'readwrite');
        const store=tx.objectStore(storeName),request=store.get(slot);
        let saved:DawnProgress;
        let updateError:unknown;
        request.onsuccess=()=>{
          try{
            const previous=request.result===undefined?null:validateDawnProgress(request.result,slot);
            saved=validateDawnProgress(apply(previous),slot);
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
    return this.change(slot,progress=>finishDawnBattle(progress,id,outcome,questXp));
  }
  setSpeed(slot:DawnSlot,speed:DawnSpeed){
    return this.change(slot,progress=>({...progress,speed}));
  }
  private change(slot:DawnSlot,apply:(progress:DawnProgress)=>DawnProgress){
    return this.update(slot,previous=>{
      if(!previous)throw new Error('이 슬롯에서 먼저 새 여행을 시작하세요.');
      return apply(previous);
    });
  }
}
