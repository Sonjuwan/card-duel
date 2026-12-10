import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, openSync, readFileSync, writeFileSync, closeSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.umask(0o077);
const [checkoutPath, journalPath, catalogPath, rosterPath] = process.argv.slice(2);
assert(checkoutPath && journalPath, 'Supply the frozen checkout and existing holdout journal.');
assert(Boolean(catalogPath)===Boolean(rosterPath), 'Supply both approved catalog and roster paths.');
const checkout = resolve(checkoutPath);
const journal = resolve(journalPath);
const customPool = catalogPath ? ['--catalog', resolve(catalogPath), '--roster', resolve(rosterPath)] : [];
const workerLock = journal + '.lock';
const dispatchLock = journal + '.hour-slot.lock';
const dispatchLog = journal + '.dispatch.jsonl';
const stopFile = journal + '.' + process.pid + '.hour-slot.stop';
const report = journal + '.' + new Date().toISOString().replaceAll(':', '-') + '.dispatch.json';
const verifyScript = fileURLToPath(new URL('approved-research-checkpoint.mjs', import.meta.url));
const verify = () => JSON.parse(execFileSync(process.execPath, [verifyScript, journal], { encoding: 'utf8' }));
function record(event, details = {}) {
  appendFileSync(dispatchLog, JSON.stringify({ at: new Date().toISOString(), event, pid: process.pid, ...details }) + '\n',
    { flush: true, mode: 0o600 });
}
function requestStop() {
  writeFileSync(stopFile, '', { flush: true, mode: 0o600 });
}
if (existsSync(workerLock) || existsSync(dispatchLock)) {
  console.log(JSON.stringify({ status: 'busy', journal }));
  process.exit(0);
}

let lease;
try {
  lease = openSync(dispatchLock, 'wx', 0o600);
} catch (error) {
  if (error?.code !== 'EEXIST') throw error;
  console.log(JSON.stringify({ status: 'busy', journal }));
  process.exit(0);
}
let timer;
try {
  writeFileSync(lease, String(process.pid), { flush: true });
  const before = verify();
  const { identity } = JSON.parse(readFileSync(journal + '.plan.json', 'utf8'));
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: checkout, encoding: 'utf8' }).trim();
  const trackedEdits = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'],
    { cwd: checkout, encoding: 'utf8' }).trim().length > 0;
  const hour = 60 * 60 * 1000;
  const deadline = (Math.floor(Date.now() / hour) + 1) * hour - 45_000;
  if (before.next === null) {
    record('already-complete', { stored: before.stored, journalSha256: before.journalSha256 });
    console.log(JSON.stringify({ status: 'complete', ...before, newGames: 0 }));
  } else if (deadline - Date.now() < 10_000) {
    record('hour-boundary', { stored: before.stored, journalSha256: before.journalSha256 });
    console.log(JSON.stringify({ status: 'hour-boundary', ...before, newGames: 0 }));
  } else {
    record('dispatch', { revision, trackedEdits, stored: before.stored, planHash: before.planHash,
      runner: identity.runner, rules: identity.pool.rulesHash, policy: identity.pool.policyHash });
    timer = setTimeout(requestStop, deadline - Date.now());
    process.on('SIGINT', requestStop);
    process.on('SIGTERM', requestStop);
    const output = openSync(report, 'wx', 0o600);
    try {
      await new Promise((done, fail) => {
        const worker = spawn(process.execPath, [join(checkout, 'apps/cli/four-policy-pilot.ts'),
          '--mode', identity.mode, '--phase', identity.phase, '--seed', String(identity.seedBase),
          '--repeats', String(identity.repeats), '--checkpoint', journal, '--stop-file', stopFile, ...customPool],
          { cwd: checkout, stdio: ['ignore', output, 'inherit'] });
        worker.once('error', fail);
        worker.once('close', (code, signal) => {
          if (code === 0) done();
          else fail(new Error('Research worker exited ' + (code ?? signal)));
        });
      });
    } finally {
      closeSync(output);
    }
    const after = verify();
    const run = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(run.reused, before.stored);
    assert.equal(run.newGames, after.stored - before.stored);
    assert.equal(after.planHash, before.planHash);
    const status = after.next === null ? 'complete' : 'checkpoint';
    record(status, { stored: after.stored, newGames: run.newGames, journalSha256: after.journalSha256, next: after.next });
    console.log(JSON.stringify({ status, ...after, newGames: run.newGames }));
  }
} catch (error) {
  record('failed', { message: error instanceof Error ? error.message : String(error) });
  throw error;
} finally {
  clearTimeout(timer);
  process.removeListener('SIGINT', requestStop);
  process.removeListener('SIGTERM', requestStop);
  closeSync(lease);
  unlinkSync(dispatchLock);
}
