const byId=id=>document.getElementById(id);
const write=(id,value)=>{byId(id).textContent=value??'';};
const title={tune:'새 판단 후보 개발',confirm:'새 판단 후보 독립 심사',baseline:'A/B/C/D 공통 대진',replay:'장면 재생 및 노출 대진',extend:'짝표본 보강',deck:'덱 변경 단독',
  cross:'덱·판단 교차',transfer:'새 덱 전이',independent:'독립 심사',diagnose:'콤보 불리한 시작 패 진단'};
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
    byId('update').disabled=status.updating||status.cardSyncing;
    showOfficialCards(status);
    write('pool',`프로그램 ${status.program} · 승인 카드 ${status.approved.version} · ${status.approved.activeCards}종`);
    write('status',active?'실행 중':status.state);
    byId('start').disabled=active||status.updating||status.cardSyncing||status.requiresCardSync;byId('stop').disabled=!active;
    write('error',status.workerError);
    write('run-outcome',active||status.workerError?'':p.reason);
    write('current',p.current?`${p.current} · ${p.caption??''}${p.source?.generation?' · 세대 '+p.source.generation+' · 출발 '+(p.parent??'기준 B'):''}`:
      active?'다음 실험 검토 중':p.latest?p.latest+'까지 저장됨':'대기');
    byId('games').max=p.total||1;byId('games').value=p.stored||0;
    write('progress',p.total?`${p.stored} / ${p.total}경기 · 재사용 ${p.reused??0}`:'');
    write('remaining',p.remaining?`남은 시간 ${p.remaining.minutes===null?'무제한':p.remaining.minutes.toFixed(1)+'분'} · CPU ${p.remaining.cpuMinutes.toFixed(1)}분 · 실험 ${p.remaining.experiments}개`:'');
    write('save',status.notice||(status.requiresCardSync?'전투 규칙이 바뀌었습니다. 최신 정식 카드풀을 동기화하세요.':null)||(p.nextGame?'다음 경기 키 '+p.nextGame.slice(0,12):status.previousLedger?'이전 버전의 실험은 원래 원장에 보관되어 있습니다.':''));
    write('matchups',status.standardStyles?.length?'표준 16상성 · '+status.standardStyles.map(key=>({aggression:'어그로',midrange:'미드레인지',control:'수비',big:'빅덱'})[key]).join(' / '):'');
    write('location',status.session);
    showGitHub(status.sync);
    const next=status.next;
    write('next',next?`${title[next.kind]} · ${next.candidateHash?'세대 '+next.generation+' · '+next.candidateHash.slice(0,10):next.candidate}`:
      active?'검토 중':status.state==='완료'?'현재 근거로 추가 실험 없음':'대기');
    write('reason',next?[next.reason,next.parent?.id?'부모 '+next.parent.id:'',next.expected].filter(Boolean).join(' · '):'');
    byId('alternatives').replaceChildren(...(next?.alternatives??[]).map(item=>{
      const li=document.createElement('li');li.textContent=`${title[item.kind]} — ${item.reason}`;return li;
    }));
    const result=status.latest;
    write('result',result?`${result.id} · ${result.verdict} · CPU ${(result.cpuMicros/1e6).toFixed(1)}초`:'완료된 실험이 없습니다.');
    const scene=result?.parentChange??result?.firstChange;
    write('scene',scene?`${scene.turn}턴 첫 선택 ${scene.from?.type??'—'} → ${scene.to?.type??'—'} · ${scene.reason}`:'');
    const combo=Object.entries(result?.cohorts??{}).map(([id,data])=>{
      const name=id==='miracle'?'도적 미라클':'사제 생명력 연계';
      return name+' '+data.fixtures+'묶음 · '+(result.kind==='diagnose'
        ?'부모 대비 불리한 시작 패 '+estimate(data.parentLow):data.evidence.map(e=>e.candidate+' '+estimate(e.low)).join(' / '));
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
document.querySelector('form.controls').addEventListener('submit',async event=>{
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
let officialCardStatus={};
const officialCardMessages={
  current:'최신 정식 카드풀을 사용 중입니다.',available:'새 카드풀이 있습니다. 연구가 실행 중이면 완료한 경기까지 저장한 뒤 전환합니다.',
  pending:'최신 정식 배포용 연구 카드풀이 게시되면 동기화할 수 있습니다.',
  incompatible:'이 카드풀은 새 연구기 버전이 필요합니다. [업데이트]에서 확인하세요.',
  older:'현재 연구 카드 버전이 더 높습니다.',
  checking:'정식 배포와 카드 파일을 확인 중입니다.',saving:'진행 중인 연구를 저장하는 중입니다.',
};
function showOfficialCards(status){
  const result=status.cardSync?.state==='idle'?officialCardStatus:(status.cardSync??officialCardStatus);
  const source=result.gameVersion?' · 정식 게임 '+result.gameVersion+(result.cardVersion?' / 카드 '+result.cardVersion:''):'';
  write('official-card-versions','연구 카드 '+status.approved.version+source);
  const message=result.changed?'새 카드풀을 적용했습니다. [연구 시작]으로 새 기준선을 측정하세요.':
    result.error??officialCardMessages[result.state]??'공식 카드풀을 확인하는 중입니다.';
  write('official-card-state',message);
  byId('official-card-sync').disabled=status.cardSyncing||status.updating;
}
async function checkOfficialCards(){
  try{
    const response=await fetch('/official-cards'),info=await response.json();
    if(!response.ok)throw Error(info.error);
    officialCardStatus=info;
  }catch(error){officialCardStatus={state:'error',error:error.message};}
  await update();
}
byId('official-card-sync').addEventListener('click',async()=>{
  byId('official-card-sync').disabled=true;
  try{await send('/official-cards/sync',{});}
  catch(error){write('official-card-state',error.message);byId('official-card-sync').disabled=false;}
});
let connectionError='';
function showGitHub(sync){
  if(!sync)return;
  const last=sync.lastSuccess?new Date(sync.lastSuccess).toLocaleString():'—';
  write('github-state',`${sync.repository??'연결 안 됨'} · 완료 ${sync.completed} · 대기 ${sync.pending} · 마지막 성공 ${last}`);
  write('github-error',connectionError||sync.error);
  byId('github-retry').hidden=!sync.repository;
  byId('github-retry').disabled=sync.busy;
  byId('github-connect').textContent=sync.repository?'GitHub 다시 연결':'GitHub 연결';
  byId('github-links').replaceChildren(...sync.links.map(({url,study,experimentId})=>{
    const li=document.createElement('li'),link=document.createElement('a');
    if(!url.startsWith('https://github.com/'))return li;
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=(study??'실험')+' · '+experimentId.slice(0,12);
    li.append(link);return li;
  }));
}
byId('github-connect').addEventListener('click',()=>{
  byId('github-form').hidden=!byId('github-form').hidden;
  if(!byId('github-form').hidden)byId('github-repository').focus();
});
byId('github-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget, credentials=new FormData(form);
  byId('github-save').disabled=true;connectionError='';
  try{
    await send('/github/connect',Object.fromEntries(credentials));
    form.hidden=true;
  }catch(error){connectionError=error.message;write('github-error',connectionError);}
  finally{form.elements.credential.value='';byId('github-save').disabled=false;}
});
byId('github-retry').addEventListener('click',()=>send('/github/retry',{}).catch(error=>write('github-error',error.message)));
selectedDuration();update();checkUpdate();checkOfficialCards();setInterval(update,800);
