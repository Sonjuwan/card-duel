import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { atomicJson, casesPerGeneration, defaults, Research, settingsFrom } from './research.ts';
import { loadBundledCards, loadCards, professions } from './cards.ts';
import type { Settings } from './research.ts';

const directory = resolve(process.env.WAYRUNE_LAB_DATA ?? 'wayrune-t032-data');
const selection = join(directory, 'selected.t032-v2.json');
const token = randomBytes(24).toString('hex');
let notice = '시작을 누르면 첫 대진을 준비합니다.';
let settings: Settings = defaults;
let selected = loadBundledCards();
if (existsSync(selection)) {
  try {
    const previous = JSON.parse(readFileSync(selection, 'utf8'));
    selected = loadCards(readFileSync(join(directory, previous.hash + '.t032-v2.cards.json'), 'utf8'), previous.filename);
    notice = '이전 연구를 재개할 수 있습니다.';
  } catch (error) {
    notice = '이전 카드 선택을 읽지 못해 기본 파일을 열었습니다. ' + String(error);
  }
}
let research = new Research(selected, settings, directory);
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
  await pause();
  server.close();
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
      const {cache, cells, results, active, ...ledger} = research.ledger;
      const phase = active && {ownHero: active.ownHero, opponentHero: active.opponentHero, own: active.own, opponent: active.opponent, arm: active.arm, stage: active.stage,
        samples: active.entries.map(entry => entry.groups.length), independent: active.review.length};
      send({cards, professions, casesPerGeneration, ledger, phase, notice, running, modelCount: Object.values(cells).reduce((sum, cell) => sum + cell.models.length, 0),
        names: Object.fromEntries(Object.values(catalog).map(card => [card.id, card.name])),
        recent: results.slice(-32), checkpoints: results.map(row => ({generation:row.generation, ownHero:row.ownHero, opponentHero:row.opponentHero, own:row.own,
          opponent:row.opponent, arm:row.arm, played:row.played, cpuMicros:row.cpuMicros,
          delta:row.delta, valid:row.valid, verdict:row.verdict}))});
      return;
    }
    if (request.method !== 'POST') { send({error:'요청 주소를 확인하세요.'},404); return; }
    if (closing) { send({error:'저장 후 종료 중입니다.'},409); return; }
    if (request.url === '/start') { start(); send({ok:true}); return; }
    if (request.url === '/pause') {
      notice = '현재 묶음을 저장하는 중';
      await pause();
      notice = '일시정지 · 저장됨';
      send({ok:true});
      return;
    }
    if (request.url === '/shutdown') { send({ok:true}); await stop(); return; }
    if (running || loop) { send({error:'먼저 연구를 일시정지하세요.'},409); return; }
    if (!['/settings','/cards'].includes(request.url ?? '')) {send({error:'요청 주소를 확인하세요.'},404); return;}
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > 8 * 1024 * 1024) throw Error('8 MB 이하의 JSON을 선택하세요.');
      chunks.push(bytes);
    }
    if (running || loop || closing) throw Error('먼저 연구를 일시정지하세요.');
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (request.url === '/settings') {
      const next = settingsFrom(value);
      const previous = research.ledger.settings;
      const protocolChanged = (['seed','candidates','groups','independent','nodes'] as const)
        .some(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]));
      if (protocolChanged && research.ledger.played > 0) {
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
      notice = '카드 검사 통과 · 시작할 수 있습니다.';
    }
    send({ok:true});
  } catch (error) {
    send({error:String(error)},400);
  }
});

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
