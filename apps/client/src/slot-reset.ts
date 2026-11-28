import {currentSoloNamespace,readSlotReset,slotPrefix,slotResetKey,soloSlotDatabase,SOLO_SLOTS} from './solo-slots.ts';
import type {SoloSlot,SoloNamespace} from './solo-slots.ts';

const legacySlotKey=/^(?:developer:)?card-duel-(?:saved-decks|last-draft|draft-.+|developer-draft-.+|solo-settings-v1|solo-history-v1|last-reward-reveal-v1|new-cards-v1|free-match-v1)$/;
const resetLock=(namespace:SoloNamespace,slot:SoloSlot)=>slotResetKey(slot,namespace);
function removeDatabase(name:string){
  return new Promise<void>((resolve,reject)=>{
    const request=indexedDB.deleteDatabase(name);
    const timer=setTimeout(()=>reject(Error('다른 탭의 저장소가 닫히면 삭제를 마칩니다.')),3500);
    request.onsuccess=()=>{clearTimeout(timer);resolve();};
    request.onerror=()=>{clearTimeout(timer);reject(request.error);};
  });
}

async function finishSlotReset(slot:SoloSlot,namespace:SoloNamespace){
  const key=slotResetKey(slot,namespace),record=readSlotReset(slot,namespace);
  for(const old of [...record.pending]){
    await Promise.all([false,true].map(developer=>removeDatabase(soloSlotDatabase(slot,namespace,developer,old))));
    const prefix=slotPrefix(slot,namespace,old);
    const keys=Array.from({length:localStorage.length},(_,index)=>localStorage.key(index));
    for(const stored of keys){
      if(stored&&(prefix?stored.startsWith(prefix):legacySlotKey.test(stored)))localStorage.removeItem(stored);
    }
    record.pending=record.pending.filter(value=>value!==old);
    localStorage.setItem(key,JSON.stringify(record));
  }
}

export async function resetSlot(slot:SoloSlot,namespace=currentSoloNamespace()){
  if(!navigator.locks||!globalThis.indexedDB)throw Error('이 브라우저에서 안전한 슬롯 초기화를 사용할 수 없습니다.');
  return navigator.locks.request(resetLock(namespace,slot),{ifAvailable:true},async lock=>{
    if(!lock)throw Error('다른 탭에서 이 저장 슬롯을 사용하고 있습니다.');
    const record=readSlotReset(slot,namespace),generation=crypto.randomUUID().replaceAll('-','');
    const pending=[...record.pending,record.generation];
    // One durable write changes both stores' addresses. Older sessions can
    // only hold the old address, and cleanup can resume after an interruption.
    localStorage.setItem(slotResetKey(slot,namespace),JSON.stringify({generation,pending}));
    try{await finishSlotReset(slot,namespace);return true;}catch{return false;}
  });
}

export function retrySlotCleanup(namespace=currentSoloNamespace()){
  if(!navigator.locks)return;
  for(const slot of SOLO_SLOTS){
    if(!readSlotReset(slot,namespace).pending.length)continue;
    void navigator.locks.request(resetLock(namespace,slot),{ifAvailable:true},async lock=>{
      if(lock)await finishSlotReset(slot,namespace);
    }).catch(()=>{});
  }
}

export function holdSlotWhilePlaying(slot:SoloSlot,namespace=currentSoloNamespace()){
  const controller=new AbortController();
  let unlock:()=>void=()=>{};
  if(navigator.locks)void navigator.locks.request(resetLock(namespace,slot),{mode:'shared',signal:controller.signal},()=>{
    return new Promise<void>(resolve=>{unlock=resolve;});
  }).catch(()=>{});
  return ()=>{controller.abort();unlock();};
}
