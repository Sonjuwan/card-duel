const $ = id => document.getElementById(id);
const labels = {aggro:'어그로', midrange:'미드레인지', control:'수비', big:'빅덱'};
const token = document.querySelector('meta[name="lab-token"]').content;
let current;
let settingsKey;
let closed = false;
let pending = false;
let archiveKey;
let syncKey;
const pp = delta => delta === null ? '비교 자료 없음' : (100 * delta).toFixed(2) + '%p';
const heroes = {warrior:'전사',shaman:'주술사',pirate:'해적',paladin:'성기사',hunter:'사냥꾼',druid:'드루이드',warlock:'흑마법사',mage:'마법사',priest:'사제'};
const matchup = row => `${heroes[row.ownHero]} ${labels[row.own]} 대 ${heroes[row.opponentHero]} ${labels[row.opponent]}`;
const seconds = micros => (micros / 1e6).toFixed(2) + '초';

async function call(path, payload) {
  const response = await fetch(path, {method:payload === undefined ? 'GET' : 'POST',
    headers:{'x-wayrune-token':token, 'Content-Type':'application/json'},
    body:payload === undefined ? undefined : JSON.stringify(payload)});
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

function showResult(kind, row, names) {
  if (!row) {
    $(kind).textContent = '비교 자료 없음 · 첫 후보의 독립 대진을 기다리는 중';
    $(kind + 'Detail').textContent = '';
    return;
  }
  $(kind).textContent = matchup(row) + ' · ' + row.verdict + ' · ' + pp(row.delta);
  const lines = [
    `세대 ${row.generation} · 독립 유효 묶음 ${row.valid}/${row.expected}`,
    '승점 차이 구간 ' + (row.interval?.map(pp).join(' ~ ') ?? '표본 부족'),
    '이 심사 α = ' + row.alpha.toPrecision(3),
    '계획 묶음 추정 ' + (row.minimumGroups ?? '추정에 필요한 표본 부족'),
  ];
  if (kind === 'ai') {
    lines.push('즉시 승리 전술 ' + (row.tactics ? '통과' : '실패'));
    lines.push(row.change ? '같은 공개 상태에서 처음 달라진 선택\n' + JSON.stringify(row.change,null,2)
      : '개발 대진에서 기록한 선택 차이 없음');
  } else {
    const before = row.baseline.deck.cards;
    const after = row.winner.deck.cards;
    const counts = list => Object.fromEntries([...new Set(list)].map(id => [id,list.filter(x => x === id).length]));
    const a = counts(before), b = counts(after);
    const name = id => names[id] ?? id;
    for (const id of new Set([...before,...after])) {
      const diff = (b[id] ?? 0) - (a[id] ?? 0);
      if (diff) lines.push(`${diff > 0 ? '추가' : '제거'} ${name(id)} ×${Math.abs(diff)}`);
    }
    lines.push('전 30장\n' + before.map(name).join(', '), '후 30장\n' + after.map(name).join(', '));
  }
  $(kind + 'Detail').textContent = lines.join('\n\n');
}

function renderHistory() {
  if (!current) return;
  const kind = $('budgetKind').value;
  const amount = Number($('budget').value);
  const limit = $('budget').value === '' ? Infinity : amount * (kind === 'cpuMicros' ? 1e6 : 1);
  const byMatchup = new Map();
  for (const row of current.checkpoints) {
    if (row[kind] <= limit) byMatchup.set(row.arm + ':' + row.ownHero + ':' + row.own + ':' + row.opponentHero + ':' + row.opponent, row);
  }
  $('history').textContent = [...byMatchup.values()].map(row =>
    `${row.arm === 'ai' ? 'AI' : '덱'} · ${matchup(row)} · ${pp(row.delta)} · 유효 ${row.valid}묶음 · 신규 ${row.played}경기 · ${seconds(row.cpuMicros)} · ${row.verdict}`
  ).join('\n') || '선택한 예산 안에 완료된 심사가 없습니다.';
}

async function refresh() {
  if (closed) return;
  try {
    current = await call('/status');
    if (closed) return;
    const {history, sync, windows, cards, professions, casesPerGeneration, ledger, phase, notice, running, modelCount, names, recent} = current;
    $('cardSummary').textContent = `${cards.filename} · ${cards.version} · ${cards.count}종 수집 · 생성 ${cards.tokens}종 · 검증 통과`;
    $('professions').textContent = `${professions.map(hero => heroes[hero]).join(' · ')} | ${professions.length * 4}개 직업·덱 유형`;
    $('cardHash').textContent = 'SHA-256 ' + cards.hash;
    $('status').textContent = notice + ' · 세대 ' + ledger.generation + ' · 상성별 평가 ' + ledger.cursor + '/' + casesPerGeneration + (phase
      ? ` · ${matchup(phase)} · ${phase.arm === 'ai' ? 'AI' : '덱'} · ${phase.stage === 3 ? '독립 심사 ' + phase.independent : '개발 단계 ' + (phase.stage + 1) + ' · 후보 ' + phase.samples.join('/')}` : '');
    $('counts').textContent = `신규 ${ledger.played}경기 · 재사용 ${ledger.reused}건 · CPU ${seconds(ledger.cpuMicros)} · 보존 모델 ${modelCount}개 · 마지막 저장 ${ledger.savedAt ? new Date(ledger.savedAt).toLocaleString() : '기록 없음'}`;
    const key = JSON.stringify(ledger.settings);
    if (settingsKey !== key) {
      settingsKey = key;
      for (const [key, value] of Object.entries(ledger.settings)) $('settings').elements[key].value = value;
    }
    $('start').disabled = running || pending;
    $('pause').disabled = !running || pending;
    $('cards').disabled = running || pending;
    $('historyCounts').textContent = `이전 누적 ${history.previous}경기 · 이번 신규 ${history.newGames}경기 · 이번 재사용 ${history.reused}건 · 충돌 ${history.conflicts}경기`;
    const archiveIds=history.entries.map(entry=>entry.id).join(',');
    if(archiveKey!==archiveIds) {
      archiveKey=archiveIds;
      $('historyList').replaceChildren(...history.entries.map(entry=>{
        const item=document.createElement('li');
        item.textContent=entry.id+' · 출처 '+entry.origin+' · '+entry.files.map(file=>
          (file.played??'미확인')+'경기 · '+(file.compatible?'재개 호환':'조회용')).join(', ')+' ';
        const exportFile=document.createElement('button');
        exportFile.textContent='기록 JSON 받기';
        exportFile.onclick=()=>perform(async()=>{
          const response=await fetch('/history/'+entry.id,{headers:{'x-wayrune-token':token}});
          if(!response.ok) throw Error('이력을 내려받지 못했습니다.');
          const url=URL.createObjectURL(await response.blob());
          const a=document.createElement('a');
          a.href=url;
          a.download='wayrune-history-'+entry.id+'.json';
          a.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        });
        item.append(exportFile);
        return item;
      }));
    }
    const remoteKey=sync.slug+':'+sync.interval;
    if(syncKey!==remoteKey) {
      syncKey=remoteKey;
      if(sync.slug) $('syncRepo').value=$('restoreRepo').value=sync.slug;
      $('syncInterval').value=sync.interval;
    }
    $('syncState').textContent = [
      sync.enabled ? '자동 등록 · '+sync.slug : '로컬 모드',
      '미전송 '+sync.pending+'건',
      sync.otherPending ? '이전 대상 대기 '+sync.otherPending+'건' : '',
      sync.lastSuccess ? '마지막 성공 '+new Date(sync.lastSuccess).toLocaleString() : '전송 성공 기록 없음',
      sync.active ? '전송 중' : '', sync.failure, sync.queueFailure,
    ].filter(Boolean).join(' · ');
    $('chooseFolder').hidden=!windows;
    for(const id of ['importHistory','resumeHistory','syncConfig','restoreSync']) {
      for(const child of $(id).elements) child.disabled=running||pending;
    }
    $('retrySync').disabled=!sync.enabled||sync.active||pending;
    $('disableSync').disabled=!sync.enabled||pending;
    showResult('ai', recent.findLast(row => row.arm === 'ai'), names);
    showResult('deck', recent.findLast(row => row.arm === 'deck'), names);
    renderHistory();
  } catch (error) { if (!closed) $('error').textContent = String(error); }
}

async function perform(action) {
  if (pending || closed) return;
  pending = true;
  $('error').textContent = '';
  try { await action(); }
  catch (error) { $('error').textContent = String(error); }
  finally { pending = false; await refresh(); }
}
$('start').onclick = () => perform(() => call('/start', {}));
$('pause').onclick = () => perform(() => call('/pause', {}));
$('shutdown').onclick = () => perform(async () => {
  await call('/shutdown', {});
  closed = true;
  $('status').textContent = '현재 묶음을 저장한 뒤 연구실을 종료합니다.';
  for (const input of document.querySelectorAll('input,button,select')) input.disabled = true;
});
$('cards').onchange = () => perform(async () => {
  const file = $('cards').files[0];
  if (file) await call('/cards', {filename:file.name,raw:await file.text()});
  $('cards').value = '';
});
$('settings').onsubmit = event => {
  event.preventDefault();
  perform(() => call('/settings', Object.fromEntries([...new FormData(event.target)].map(([key,value]) =>
    [key, ['groups','candidates'].includes(key) ? value.split(',').map(Number) : Number(value)]))));
};
$('chooseFolder').onclick=()=>perform(async()=>{
  const result=await call('/history/choose',{});
  if(result.folder) $('historyFolder').value=result.folder;
});
$('importHistory').onsubmit=event=>{
  event.preventDefault();
  perform(()=>call('/history/import',{folder:$('historyFolder').value}));
};
$('resumeHistory').onsubmit=event=>{
  event.preventDefault();
  perform(()=>call('/history/resume',{id:$('resumeId').value.trim()}));
};
$('syncConfig').onsubmit=event=>{
  event.preventDefault();
  perform(()=>call('/sync/configure',{slug:$('syncRepo').value.trim(),interval:Number($('syncInterval').value)}));
};
$('restoreSync').onsubmit=event=>{
  event.preventDefault();
  perform(()=>call('/sync/restore',{slug:$('restoreRepo').value.trim(),id:$('restoreId').value.trim()}));
};
$('retrySync').onclick=()=>perform(()=>call('/sync/retry',{}));
$('disableSync').onclick=()=>perform(()=>call('/sync/disable',{}));
$('budget').oninput = $('budgetKind').onchange = renderHistory;
refresh();
setInterval(refresh, 1200);
