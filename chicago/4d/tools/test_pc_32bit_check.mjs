// Run anywhere with node --test tools/test_pc_32bit_check.mjs. No Windows processes.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { closeChrome, launchChrome, readArrival } from './pc_32bit_check.mjs';

test('the page probe works before the app exists and while the world loads', () => {
  const page = {
    window: {},
    document: { readyState: 'interactive', visibilityState: 'visible',
      getElementById: id => id === 'arrival-headline' ? { textContent: ' Setting the time dial ' } : null },
  };
  const probe = () => runInNewContext(`(${readArrival})()`, page);
  assert.equal(probe().ready, false);
  assert.equal(probe().phase, 'Setting the time dial');
  page.window.__chicago4d = { ready: true, welcome: { state: 'welcome' }, device: { signals: { bitness: '32' } } };
  assert.equal(probe().ready, true);
  assert.equal(probe().bitness, '32');
  assert.equal(probe().state, 'welcome');
  page.window.__chicago4d.boot = { phases: [{ id: 'interaction', startedAt: 100, endedAt: null }] };
  assert.equal(probe().phases[0].id, 'interaction');
  assert.equal(probe().phases[0].endedAt, null);
});

function fixture({ readyAt = 0, browserPid = 42, busy = false, connectError } = {}) {
  const record = { elapsed: 0, starts: 0, kills: 0, commands: [] };
  const child = Object.assign(new EventEmitter(), {
    pid: 42, exitCode: null, signalCode: null, kill() { record.kills++; },
  });
  const session = {
    async send(command) {
      record.commands.push(command);
      return { processInfo: [{ type: 'browser', id: browserPid }] };
    },
  };
  const chromium = {
    async connectOverCDP() {
      if (connectError) throw connectError;
      return { newBrowserCDPSession: async () => session, close: async () => {} };
    },
  };
  const deps = {
    start() { record.starts++; return child; },
    now: () => record.elapsed,
    wait: async ms => { record.elapsed += ms; },
    probe: async () => busy || (record.starts && record.elapsed >= readyAt) ? { Browser: 'Chrome/159' } : null,
  };
  return { child, record, launch: () => launchChrome(chromium, deps) };
}

test('cold Chrome becomes ready after the old 30 s cutoff', async () => {
  const { record, launch } = fixture({ readyAt: 45_000 });
  assert.equal((await launch()).version.Browser, 'Chrome/159');
  assert.equal(record.elapsed, 45_000);
  assert.equal(record.kills, 0);
  assert.deepEqual(record.commands, ['SystemInfo.getProcessInfo']);
});

test('timeout stops the spawned child', async () => {
  const { record, launch } = fixture({ readyAt: Infinity });
  await assert.rejects(launch, /within 120 s/);
  assert.equal(record.elapsed, 120_000);
  assert.equal(record.kills, 1);
});

test('acknowledging Browser.close without exiting still releases the owned process', async () => {
  const { record, launch } = fixture();
  await closeChrome(await launch(), 5);
  assert.deepEqual(record.commands, ['SystemInfo.getProcessInfo', 'Browser.close']);
  assert.equal(record.kills, 1);
});

test('normal browser exit needs no forced cleanup', async () => {
  const { child, record, launch } = fixture();
  const closing = closeChrome(await launch());
  child.exitCode = 0;
  child.emit('exit', 0);
  await closing;
  assert.equal(record.kills, 0);
});

test('connection failure stops the spawned child', async () => {
  const { record, launch } = fixture({ connectError: new Error('connection refused') });
  await assert.rejects(launch, /connection refused/);
  assert.equal(record.kills, 1);
});

test('an occupied port prevents launch', async () => {
  const { record, launch } = fixture({ busy: true });
  await assert.rejects(launch, /already has a browser/);
  assert.equal(record.starts, 0);
  assert.equal(record.kills, 0);
});

test('a different browser winning the port race receives no close command', async () => {
  const { record, launch } = fixture({ browserPid: 93 });
  await assert.rejects(launch, /different browser/);
  assert.deepEqual(record.commands, ['SystemInfo.getProcessInfo']);
  assert.equal(record.kills, 1);
});

test('early exit fails immediately without killing a stale PID', async () => {
  const { child, record, launch } = fixture({ readyAt: Infinity });
  child.exitCode = 1;
  await assert.rejects(launch, /exited before/);
  assert.equal(record.elapsed, 0);
  assert.equal(record.kills, 0);
});
