import { randomBytes, randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { atomicJson, casesPerGeneration, defaults, Research, settingsFrom } from './research.ts';
import { loadBundledCards, loadCards, professions } from './cards.ts';
import { folderSnapshot, History } from './history.ts';
import { SyncQueue } from './sync.ts';
import { promisify } from 'node:util';
import type { Settings } from './research.ts';

const directory = resolve(process.env.WAYRUNE_LAB_DATA ?? 'wayrune-t032-sync-data');
mkdirSync(directory,{recursive:true});
const lock=join(directory,'running.pid');
if(existsSync(lock)) {
  const pid=Number(readFileSync(lock,'utf8'));
  let alive=false;
  if(Number.isSafeInteger(pid) && pid>0) {
    try { process.kill(pid,0); alive=true; }
    catch(error) { if((error as NodeJS.ErrnoException).code!=='ESRCH') throw error; }
  }
  if(alive) throw Error('같은 저장 폴더를 사용하는 연구실이 실행 중입니다.');
  rmSync(lock);
}
writeFileSync(lock,String(process.pid),{flag:'wx'});
process.on('exit',()=>rmSync(lock,{force:true}));
const history=new History(directory);
const sync=new SyncQueue(directory);
const selection = join(directory, 'selected.t032-v2.json');
const token = randomBytes(24).toString('hex');
let notice = '시작을 누르면 첫 대진을 준비합니다.';
let settings: Settings = defaults;
let selected = loadBundledCards();
if (existsSync(selection)) {
  try {
    const previous = JSON.parse(readFileSync(selection, 'utf8'));
    if(!/^[a-f0-9]{64}$/.test(previous.hash)) throw Error('카드 선택 해시 불일치');
    selected = loadCards(readFileSync(join(directory, previous.hash + '.t032-v2.cards.json'), 'utf8'), previous.filename);
    notice = '이전 연구를 재개할 수 있습니다.';
  } catch (error) {
    notice = '이전 카드 선택을 읽지 못해 기본 파일을 열었습니다. ' + String(error);
  }
}
let research = new Research(selected, settings, directory);
let previousPlayed=0;
let previousReused=0;
function startSession() {
  research.inheritedLookup=key=>history.getGame(key);
  previousPlayed=research.ledger.played;
  previousReused=research.ledger.reused;
  research.session={id:randomUUID(),origin:history.origin,startedAt:new Date().toISOString(),
    playedBefore:previousPlayed,reusedBefore:previousReused};
}
startSession();
let maintenance=false;

function attach(hash:string) {
  if(hash!==selected.hash) {
    const entry=readFileSync(join(directory,hash+'.t032-v2.cards.json'),'utf8');
    const next=loadCards(entry,'복원 카드');
    if(next.hash!==hash) throw Error('복원 카드 해시 불일치');
    atomicJson(selection,{filename:next.filename,hash});
    selected=next;
  }
  research=new Research(selected,settings,directory);
  startSession();
}

function enqueue(force=false) {
  if(!existsSync(research.path)) return;
  try {
    sync.enqueue(selected.hash,research.ledger.played,()=>JSON.stringify(history.snapshot(selected,research.path,research.ledger)),force);
  } catch(error) {
    syncFailure=error instanceof Error?error.message:'대기열 저장 실패';
    return;
  }
  syncFailure=null;
}
let syncFailure:string|null=null;

let running = false;
let loop: Promise<void> | undefined;
let closing = false;
const page = readFileSync(new URL('./dashboard.html', import.meta.url), 'utf8').replace('TOKEN_PLACEHOLDER', token);
const script = readFileSync(new URL('./dashboard.js', import.meta.url), 'utf8');

function start() {
  if (loop) return;
  running = true;
  notice = '연구 중';
  loop = (async () => {
    try {
      while (running) {
        const start = performance.now();
        await research.step();
        enqueue();
        const elapsed = performance.now() - start;
        if (running) {
          notice = research.ledger.settings.cpu < 100 ? '설정한 CPU 비율에 맞춰 대기 후 계속합니다.' : '연구 중';
          await delay(Math.max(1, elapsed * (100 / research.ledger.settings.cpu - 1)));
          if (running) notice = '연구 중';
        }
      }
    } catch (error) {
      notice = '연구 오류 · ' + String(error);
    } finally {
      running = false;
      loop = undefined;
    }
  })();
}

async function pause(save = true) {
  running = false;
  await loop;
  if (save) research.save();
}
async function stop() {
  if (closing) return;
  closing = true;
  try {
    await pause();
    enqueue(true);
  } finally {
    clearInterval(retryTimer);
    await sync.stop();
    server.close();
  }
  server.closeIdleConnections();
}

const server = createServer(async (request, response) => {
  const address = server.address();
  if (!address || typeof address === 'string' || request.headers.host !== '127.0.0.1:' + address.port) {
    response.writeHead(403).end();
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  const send = (data: unknown, status = 200) => response.writeHead(status, {'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
  if (request.method === 'GET' && request.url === '/') {
    response.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(page);
    return;
  }
  if (request.method === 'GET' && request.url === '/dashboard.js') {
    response.writeHead(200, {'Content-Type':'application/javascript; charset=utf-8'}).end(script);
    return;
  }
  if (request.headers['x-wayrune-token'] !== token) {
    send({error:'인증되지 않은 로컬 요청입니다.'}, 403);
    return;
  }
  try {
    if (request.method === 'GET' && request.url === '/status') {
      const {catalog, ...cards} = selected;
      const {cache, inheritedGames, cells, results, active, sessions, ...ledger} = research.ledger;
      const phase = active && {ownHero: active.ownHero, opponentHero: active.opponentHero, own: active.own, opponent: active.opponent, arm: active.arm, stage: active.stage,
        samples: active.entries.map(entry => entry.groups.length), independent: active.review.length};
      const counts=history.totals(selected.hash,previousPlayed,cache);
      send({history:{...counts,newGames:ledger.played-previousPlayed,reused:ledger.reused-previousReused,entries:history.entries.slice(-40)},
        sync:{...sync.state(),queueFailure:syncFailure},windows:process.platform==='win32',cards, professions, casesPerGeneration, ledger, phase, notice, running, modelCount: Object.values(cells).reduce((sum, cell) => sum + cell.models.length, 0),
        names: Object.fromEntries(Object.values(catalog).map(card => [card.id, card.name])),
        recent: results.slice(-32), checkpoints: results.map(row => ({generation:row.generation, ownHero:row.ownHero, opponentHero:row.opponentHero, own:row.own,
          opponent:row.opponent, arm:row.arm, played:row.played, cpuMicros:row.cpuMicros,
          delta:row.delta, valid:row.valid, verdict:row.verdict}))});
      return;
    }
    if (request.method==='GET' && request.url?.startsWith('/history/')) {
      const id=request.url.slice('/history/'.length);
      response.setHeader('Content-Disposition','attachment; filename="wayrune-history-'+id.replace(/[^a-f0-9]/g,'')+'.json"');
      const raw=history.archiveFile(id);
      response.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(raw);
      return;
    }
    if (request.method !== 'POST') { send({error:'요청 주소를 확인하세요.'},404); return; }
    if (closing || maintenance) { send({error:'저장 후 종료 중입니다.'},409); return; }
    if (request.url === '/sync/retry') {enqueue(true);sync.retry();send({ok:true});return;}
    if (request.url === '/sync/disable') {sync.disable();send({ok:true});return;}
    if (request.url === '/start') { start(); send({ok:true}); return; }
    if (request.url === '/pause') {
      notice = '현재 묶음을 저장하는 중';
      await pause();
      enqueue();
      notice = '일시정지 · 저장됨';
      send({ok:true});
      return;
    }
    if (request.url === '/shutdown') { send({ok:true}); await stop(); return; }
    if (running || loop) { send({error:'먼저 연구를 일시정지하세요.'},409); return; }
    if (request.url==='/history/choose') {
      if(process.platform!=='win32') throw Error('연구 폴더의 경로를 입력하세요.');
      maintenance=true;
      try {
        const command="[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; "
          + "$dialog=New-Object Windows.Forms.FolderBrowserDialog; $dialog.ShowNewFolderButton=$false; "
          + "if ($dialog.ShowDialog() -eq 'OK') { [Console]::Write($dialog.SelectedPath) }";
        const {stdout}=await promisify(execFile)('powershell.exe',
          ['-NoProfile','-STA','-Command',command],{windowsHide:true,timeout:180_000});
        send({folder:stdout});
      } finally {maintenance=false;}
      return;
    }
    if (!['/settings','/cards','/history/import','/history/resume','/sync/configure','/sync/restore'].includes(request.url ?? '')) {send({error:'요청 주소를 확인하세요.'},404); return;}
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > 8 * 1024 * 1024) throw Error('8 MB 이하의 JSON을 선택하세요.');
      chunks.push(bytes);
    }
    if (running || loop || closing || maintenance) throw Error('먼저 연구를 일시정지하세요.');
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (request.url==='/history/import' || request.url==='/history/resume') {
      const result=request.url==='/history/import'
        ? history.import(JSON.stringify(folderSnapshot(value.folder,directory))) : history.resume(value.id);
      if(result.resumed.length) attach(result.resumed.includes(selected.hash)?selected.hash:result.resumed[0]);
      notice=result.resumed.length?'호환 체크포인트를 불러왔습니다. 재개할 수 있습니다.'
        : result.held.length?'기존 체크포인트를 유지하고 충돌 사본을 이력에 보존했습니다.':'이력을 가져왔습니다.';
      send({ok:true,...result});
      return;
    }
    if (request.url==='/sync/configure' || request.url==='/sync/restore') {
      maintenance=true;
      try {
        if(request.url==='/sync/configure') {
          await sync.configure(value.slug,value.interval);
          enqueue(true);
          sync.retry();
        } else {
          const result=history.restore(await sync.restore(value.slug),value.id || undefined);
          if(result.resumed.length) attach(result.resumed.includes(selected.hash)?selected.hash:result.resumed[0]);
          notice='multiple' in result ? '복수 PC 체크포인트를 보존했습니다. 이력에서 재개할 ID를 선택하세요.'
            : result.resumed.length?'복원을 완료했습니다. 재개할 수 있습니다.':'기존 연구를 유지하고 백업을 이력에 보존했습니다.';
        }
      } finally {maintenance=false;}
      send({ok:true});
      return;
    }
    if (request.url === '/settings') {
      const next = settingsFrom(value);
      const previous = research.ledger.settings;
      const protocolChanged = (['seed','candidates','groups','independent','nodes'] as const)
        .some(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]));
      if (protocolChanged && (research.ledger.played > 0 || research.ledger.active || research.ledger.results.length)) {
        throw Error('진행 중인 연구의 비교 조건은 고정됩니다. 작업자 수와 CPU는 바꿀 수 있습니다.');
      }
      research.ledger.settings = next;
      settings = next;
      research.save();
      notice = '연구 설정을 저장했습니다.';
    } else {
      const next = loadCards(value.raw, value.filename);
      const environment = new Research(next, settings, directory);
      writeFileSync(join(directory, next.hash + '.t032-v2.cards.json'), value.raw);
      atomicJson(selection, {filename:next.filename, hash:next.hash});
      selected = next;
      research = environment;
      startSession();
      notice = '카드 검사 통과 · 시작할 수 있습니다.';
    }
    send({ok:true});
  } catch (error) {
    send({error:String(error)},400);
  }
});

const retryTimer=setInterval(()=>{if(!maintenance&&!closing) sync.retry();},30_000);
retryTimer.unref();
enqueue(true);
sync.retry();

server.listen(Number(process.env.WAYRUNE_LAB_PORT ?? 0), '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') return;
  const url = 'http://127.0.0.1:' + address.port;
  console.log(url);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {stdio:'ignore',windowsHide:true});
    browser.on('error', () => console.log('브라우저에서 위 주소를 여세요.'));
    browser.unref();
  }
});
process.on('SIGINT', () => {void stop();});
process.on('SIGTERM', () => {void stop();});
