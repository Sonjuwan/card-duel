const byId=id=>document.getElementById(id);
const write=(id,value)=>{byId(id).textContent=value??'';};
const title={baseline:'A/B/C/D 공통 대진',replay:'장면 재생 및 노출 대진',extend:'짝표본 보강',deck:'덱 변경 단독',
  cross:'덱·판단 교차',transfer:'새 덱 전이',independent:'독립 심사'};
const percent=x=>x==null?'—':(100*x).toFixed(2)+'%p';
const estimate=e=>e?.delta==null?'표본 부족':`${percent(e.delta)} (${e.pairs}묶음, ${e.interval.map(percent).join(' ~ ')})`;
function table(name,items){
  byId(name).replaceChildren(...items.map(values=>{
    const tr=document.createElement('tr');
    for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td);}
    return tr;
  }));
}
async function update(){
  try{
    const status=await fetch('/status').then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error);return data;});
    const p=status.progress??{},active=status.running||status.launching;
    if(status.upgrade.url){location.assign(status.upgrade.url);return;}
    if(status.upgrade.state!=='준비')write('update-state',status.upgrade.error??status.upgrade.state);
    byId('update').disabled=status.updating;
    write('pool',`프로그램 ${status.program} · 승인 카드 ${status.approved.version} · ${status.approved.activeCards}종`);
    write('status',active?'실행 중':status.state);
    byId('start').disabled=active||status.updating;byId('stop').disabled=!active;
    write('error',status.workerError);
    write('current',p.current?`${p.current} · ${p.caption??''}`:'대기');
    byId('games').max=p.total||1;byId('games').value=p.stored||0;
    write('progress',p.total?`${p.stored} / ${p.total}경기 · 재사용 ${p.reused??0}`:'');
    write('remaining',p.remaining?`남은 시간 ${p.remaining.minutes===null?'무제한':p.remaining.minutes.toFixed(1)+'분'} · CPU ${p.remaining.cpuMinutes.toFixed(1)}분`:'');
    write('save',status.notice||p.reason||(p.nextGame?'다음 경기 키 '+p.nextGame.slice(0,12):status.previousLedger?'이전 버전의 실험은 원래 원장에 보관되어 있습니다.':''));
    write('matchups',status.standardStyles?.length?'표준 16상성 · '+status.standardStyles.map(key=>({aggression:'어그로',midrange:'미드레인지',control:'수비',big:'빅덱'})[key]).join(' / '):'');
    write('location',status.session);
    const next=status.next;
    write('next',next?`${title[next.kind]} · ${next.candidate}`:'대기');
    write('reason',next?.reason);
    byId('alternatives').replaceChildren(...(next?.alternatives??[]).map(item=>{
      const li=document.createElement('li');li.textContent=`${title[item.kind]} — ${item.reason}`;return li;
    }));
    const result=status.latest;
    write('result',result?`${result.id} · ${result.verdict} · CPU ${(result.cpuMicros/1e6).toFixed(1)}초`:'완료된 실험이 없습니다.');
    const scene=result?.firstChange;
    write('scene',scene?`${scene.turn}턴 첫 선택 ${scene.from.type} → ${scene.to.type} · ${scene.reason}`:'');
    const combo=Object.entries(result?.cohorts??{}).map(([id,data])=>{
      const name=id==='miracle'?'도적 미라클':'사제 생명력 연계';
      return name+' '+data.fixtures+'묶음 · '+data.evidence.map(e=>e.candidate+' '+estimate(e.low)).join(' / ');
    });
    write('combo',combo.join(' | '));
    table('evidence',(result?.evidence??[]).map(row=>[row.candidate,estimate(row.overall),estimate(row.low),
      `${row.changed}/${row.observedGames}경기`,row.proposedP95.toFixed(1)+'ms']));
    table('history',status.history.toReversed().map(r=>[`${r.id} · ${title[r.kind]}`,r.parentId??'—',`${r.newGames} · ${r.reused}`,r.verdict]));
  }catch(error){write('error',error.message);}
}
async function send(route,body){
  const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json',
    'X-Wayrune-Token':document.querySelector('meta[name="wayrune-token"]').content},body:JSON.stringify(body)});
  if(!response.ok)throw Error((await response.json()).error);
  await update();
}
document.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault();byId('start').disabled=true;
  try{
    const form=new FormData(event.currentTarget);
    await send('/start',{minutes:form.get('duration')==='unlimited'?null:Number(form.get('minutes')),
      cpuMinutes:Number(form.get('cpuMinutes')),experiments:Number(form.get('experiments'))});
  }
  catch(error){write('error',error.message);byId('start').disabled=false;}
});
byId('stop').addEventListener('click',()=>send('/stop',{}).catch(error=>write('error',error.message)));
const selectedDuration=()=>{const field=document.querySelector('[name=minutes]');
  field.disabled=document.querySelector('[name=duration]:checked').value==='unlimited';};
for(const radio of document.querySelectorAll('[name=duration]'))radio.addEventListener('change',selectedDuration);
async function checkUpdate(){
  write('update-state','공식 채널 확인 중');
  try{
    const response=await fetch('/updates'),info=await response.json();
    if(!response.ok)throw Error(info.error);
    write('update-version',info.current+(info.available?' → '+info.latest:''));
    write('update-state',info.available?'새 버전을 받을 수 있습니다.':'최신 버전입니다.');
    byId('update').hidden=!info.available;
    byId('update-changes').replaceChildren(...(info.available?info.changes:[]).map(text=>{
      const li=document.createElement('li');li.textContent=text;return li;
    }));
  }catch(error){write('update-state',error.message);}
}
byId('check-update').addEventListener('click',checkUpdate);
byId('update').addEventListener('click',async()=>{
  byId('update').disabled=true;
  try{await send('/update',{});}catch(error){write('update-state',error.message);byId('update').disabled=false;}
});
selectedDuration();update();checkUpdate();setInterval(update,800);
