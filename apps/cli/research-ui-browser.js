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
    write('pool',`프로그램 ${status.program} · 승인 카드 ${status.approved.version} · ${status.approved.activeCards}종`);
    write('status',active?'실행 중':status.state);
    byId('start').disabled=active;byId('stop').disabled=!active;
    write('error',status.workerError);
    write('current',p.current?`${p.current} · ${p.caption??''}`:'대기');
    byId('games').max=p.total||1;byId('games').value=p.stored||0;
    write('progress',p.total?`${p.stored} / ${p.total}경기 · 재사용 ${p.reused??0}`:'');
    write('remaining',p.remaining?`남은 시간 ${p.remaining.minutes.toFixed(1)}분 · CPU ${p.remaining.cpuMinutes.toFixed(1)}분`:'');
    write('save',p.reason??(p.nextGame?'다음 경기 키 '+p.nextGame.slice(0,12):''));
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
  try{await send('/start',Object.fromEntries([...new FormData(event.currentTarget)].map(([key,value])=>[key,Number(value)])));}
  catch(error){write('error',error.message);byId('start').disabled=false;}
});
byId('stop').addEventListener('click',()=>send('/stop',{}).catch(error=>write('error',error.message)));
update();setInterval(update,800);
