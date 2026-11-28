import {useEffect,useState} from 'react';
import {levelProgress} from '../../../packages/career.ts';
import {rankInfo} from '../../../packages/progression.ts';
import {catalog,catalogHash} from './data.ts';
import {rankTitle} from './RankCrest.tsx';
import type {LocalResponse,LocalSlotOverview} from './local-duel.ts';
import {hasSlotLocalData,SOLO_SLOTS} from './solo-slots.ts';
import type {SoloSlot} from './solo-slots.ts';
import {resetSlot} from './slot-reset.ts';

function inspect(worker:Worker){
  return new Promise<LocalSlotOverview|null>(resolve=>{
    const close=(value:LocalSlotOverview|null)=>{clearTimeout(timer);worker.terminate();resolve(value);};
    const timer=setTimeout(()=>close(null),5000);
    worker.onmessage=({data}:MessageEvent<LocalResponse>)=>{if(data.type==='slotInfo')close(data.overview);else if(data.type==='error')close(null);};
    worker.onerror=()=>close(null);
    worker.postMessage({type:'inspectSlot',catalogHash,catalog});
  });
}

export function SlotManagement({current,makeWorker,canReset}:{current:SoloSlot;makeWorker:(slot:SoloSlot)=>Worker;canReset:()=>boolean}){
  const [open,setOpen]=useState(false),[refresh,setRefresh]=useState(0);
  const [items,setItems]=useState<Partial<Record<SoloSlot,LocalSlotOverview|null>>>({});
  const [target,setTarget]=useState<SoloSlot|null>(null),[confirmed,setConfirmed]=useState(false);
  const [working,setWorking]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{
    if(!open)return;
    let cancelled=false;
    void(async()=>{
      for(const slot of SOLO_SLOTS){
        if(cancelled)break;
        let overview:LocalSlotOverview|null=null;
        try{overview=await inspect(makeWorker(slot));}catch{/* A failed read leaves the slot unavailable. */}
        if(!cancelled)setItems(old=>({...old,[slot]:overview}));
      }
    })();
    return ()=>{cancelled=true;};
  },[open,refresh]);
  const remove=async()=>{
    if(target===null||target===current&&!confirmed||working||!canReset())return;
    setWorking(true);setNotice('');
    try{
      const complete=await resetSlot(target);
      if(target===current){location.reload();return;}
      setItems(old=>({...old,[target]:undefined}));setTarget(null);setConfirmed(false);
      setRefresh(value=>value+1);setNotice(complete?'슬롯을 초기화했습니다.':'슬롯을 초기화했습니다. 남은 파일 정리는 다음 실행에서 재시도합니다.');
    }catch(error){setNotice(error instanceof Error?error.message:'슬롯을 초기화하지 못했습니다.');}
    finally{setWorking(false);}
  };
  return <section className="rh-slot-management" aria-label="저장 슬롯 관리">
    <button type="button" className="secondary" aria-expanded={open} onClick={()=>setOpen(!open)} disabled={working}>저장 슬롯 관리</button>
    {open&&<div className="rh-slot-records">
      {SOLO_SLOTS.map(slot=>{
        const data=items[slot],empty=!!data&&!data.initialized&&!data.save&&!data.otherSaves&&!hasSlotLocalData(slot);
        return <article key={slot}>
          <strong>슬롯 {slot}{slot===current?' · 사용 중':''}</strong>
          {data?<span>{empty?'빈 슬롯':`계정 Lv. ${levelProgress(data.xp,'account').level} · ${rankTitle(rankInfo(data.rank))} · 카드 ${data.ownedCards}장`}</span>
            :<span>{data===null?'저장 정보를 읽을 수 없음':'저장 정보 확인 중'}</span>}
          {data&&!empty&&<small>{data.save?'마지막 대전 저장 '+new Date(data.save.savedAt).toLocaleString('ko-KR'):'대전 저장 기록 없음'}</small>}
          <button type="button" className="secondary" aria-label={`슬롯 ${slot} 삭제`} disabled={working||!data||empty||target!==null||!canReset()} onClick={()=>{setTarget(slot);setNotice('');}}>삭제</button>
        </article>;
      })}
      {target!==null&&<section className="rh-slot-confirm" aria-label={`슬롯 ${target} 삭제 확인`}>
        <strong>슬롯 {target} 삭제</strong>
        <p>이 슬롯의 카드, 덱, 퀘스트, 성장과 대전 기록을 삭제합니다. 삭제한 데이터는 복구할 수 없습니다.</p>
        {target===current&&<label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.currentTarget.checked)} disabled={working}/>현재 사용 중인 슬롯을 초기화합니다.</label>}
        <div><button type="button" className="secondary" autoFocus disabled={working} onClick={()=>{setTarget(null);setConfirmed(false);}}>취소</button>
          <button type="button" className="rh-slot-delete" disabled={working||target===current&&!confirmed} onClick={()=>void remove()}>{working?'처리 중':'최종 삭제'}</button></div>
      </section>}
      {notice&&<p role="status">{notice}</p>}
    </div>}
  </section>;
}
