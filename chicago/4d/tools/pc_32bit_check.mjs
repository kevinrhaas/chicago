#!/usr/bin/env node
/**
 * T-4151 — THE RELEASE CHECK'S 32-BIT PASS, ON A REAL 32-BIT CHROME (the owner's test PC).
 *
 *   node tools/pc_32bit_check.mjs [--base https://dev.chicago.polecat.live/4d/dev/]
 *        [--runs 1904x3,1871x2] [--chrome <chrome.exe>] [--port 9223] [--out <dir>]
 *
 * Windows only. The cloud check (tools/measure_browser_room.mjs) emulates Bill Tyre's
 * browser on every PR; this is the browser itself, the last word before a promotion
 * (docs/RELEASE-CHECK.md). It is what the T-4132 release check did by hand on 2026-12-11:
 * the 32-bit edition of Chrome installed per user beside the 64-bit browsers, a cold load of
 * each year from the dev preview, the renderer's VIRTUAL size sampled (the 32-bit tab's
 * whole address space is what runs out: tabs died at 3.42-3.61 GB, dev passed at 3.31-3.44).
 *
 * Each run: cache and storage cleared, the year opened plain (no `?device`), ready waited
 * for (10 minutes), the town entered at spawn, 30 s settled. A run FAILS on a crashed or
 * unresponsive tab, a lost world context (even if recovered), no ready, a page error,
 * or a page that did not read a 32-bit browser;
 * it is marked THIN when the renderer's virtual peak passes 3,450 MB (the lowest reading
 * any crashed tab gave on a 2 s sample was 3,417). Writes <out>/pc-32bit-<stamp>.json and
 * prints one line per run. Exit 1 if any run failed.
 *
 * It requires an unused --port and starts the per-user 32-bit Chrome at
 * %LOCALAPPDATA%\Google\Chrome\Application\chrome.exe (Google's installer with
 * ap=stable-arch_x86), its own profile under %LOCALAPPDATA%\chicago-32bit-profile, and it
 * refuses a chrome.exe whose PE header is not i386.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const argAt = (name, dflt) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : dflt; };
const BASE = argAt('--base', 'https://dev.chicago.polecat.live/4d/dev/').replace(/\/?$/, '/');
const PORT = Number(argAt('--port', '9223'));
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const CHROME = argAt('--chrome', path.join(LOCAL, 'Google', 'Chrome', 'Application', 'chrome.exe'));
const PROFILE = path.join(LOCAL, 'chicago-32bit-profile');
const OUT = argAt('--out', path.join(os.homedir(), 'Documents', `release-check-${new Date().toISOString().slice(0, 10)}`));
const RUNS = argAt('--runs', '1904x3,1871x2').split(',').flatMap((s) => {
  const [y, n = '1'] = s.trim().split('x');
  return Array.from({ length: Number(n) }, () => y);
});
const THIN_MB = 3450;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** i386 (0x14c) or not, from the PE header of an .exe. */
function peMachine(file) {
  const b = fs.readFileSync(file);
  const pe = b.readUInt32LE(0x3c);
  return b.readUInt16LE(pe + 4);
}

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const r = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(`file:///${path.join(r, 'playwright', 'index.js').replace(/\\/g, '/')}`);
  }
  return ns.chromium ? ns : ns.default;
}

async function answering() {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(2000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// A first launch on the test PC can take over 40 s. Keep this wait separate
// from the scene timer, and retain the child handle until CDP proves ownership.
export async function launchChrome(chromium, { start = spawn, probe = answering, now = Date.now, wait = sleep } = {}) {
  if (await probe()) throw new Error(`port ${PORT} already has a browser; use a free --port`);
  const child = start(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--no-first-run',
    '--enable-automation', '--no-default-browser-check', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });
  let launchError;
  child.once('error', e => { launchError = e; });
  try {
    const deadline = now() + 120_000;
    while (now() < deadline) {
      const version = await probe();
      if (launchError) throw launchError;
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('Chrome exited before CDP was ready');
      if (version) {
        const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 30_000 });
        const session = await browser.newBrowserCDPSession();
        const { processInfo } = await session.send('SystemInfo.getProcessInfo');
        if (!processInfo.some(p => p.type === 'browser' && p.id === child.pid)) {
          throw new Error(`port ${PORT} belongs to a different browser`);
        }
        return { browser, version, session, child };
      }
      await wait(1000);
    }
    throw new Error(`Chrome did not answer on port ${PORT} within 120 s`);
  } catch (error) {
    // Never send Browser.close to a port that another process may have taken.
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill();
    throw error;
  }
}

// A CDP close acknowledgement can precede the OS process exiting by minutes
// on a stalled tab. Never leave a test renderer occupying the next run's port.
export async function closeChrome({ browser, session, child }, timeoutMs = 15_000) {
  let timer;
  const exited = new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once('exit', resolve);
  });
  try {
    await Promise.race([
      Promise.all([session.send('Browser.close').catch(() => {}), exited]),
      new Promise(resolve => { timer = setTimeout(resolve, timeoutMs); }),
    ]);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await browser.close().catch(() => {});
  }
}

/** The renderers of the browser on PORT, sampled every 2 s by one long PowerShell. */
function startSampler(profileMatch) {
  const ps = `
$map=@{}; $last=[datetime]::MinValue
while ($true) {
  if (((Get-Date)-$last).TotalSeconds -ge 6) {
    $map=@{}
    Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${profileMatch.replace(/'/g, "''")}') -and $_.CommandLine -match '--type=renderer' } | ForEach-Object { $map[[int]$_.ProcessId]=1 }
    $last=Get-Date
  }
  $best=$null
  foreach ($id in @($map.Keys)) { $p=Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p -and (-not $best -or $p.VirtualMemorySize64 -gt $best.VirtualMemorySize64)) { $best=$p } }
  if ($best) { Write-Output ('{"vm":' + [math]::Round($best.VirtualMemorySize64/1MB) + ',"priv":' + [math]::Round($best.PrivateMemorySize64/1MB) + ',"pid":' + $best.Id + '}') }
  Start-Sleep -Milliseconds 2000
}`;
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const samples = [];
  let failure;
  child.on('error', error => { failure = error; });
  child.on('exit', code => { failure = new Error(`renderer sampler exited (${code})`); });
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      try { samples.push({ at: Date.now(), ...JSON.parse(line) }); } catch { /* not a sample */ }
    }
  });
  return {
    samples, stop: () => child.kill(),
    async waitForFirstSample() {
      const until = Date.now() + 120_000;
      while (!samples.length) {
        if (failure) throw failure;
        if (Date.now() >= until) throw new Error('no renderer sample in 120 s on the blank test page');
        await sleep(250);
      }
    },
  };
}

// The preview can deploy between cold loads. Read the visited HTML as soon
// as parsing finishes, even if the application never answers a ready probe.
export function watchPreviewBuild() {
  if (window !== window.top) return;
  const report = () => {
    for (const id of ['__dev', 'gate-build']) {
      const build = document.getElementById(id)?.textContent?.match(/\bdev@[0-9a-f]{7,40}\b/i)?.[0];
      if (build) {
        console.info('pc_32bit_check:build=' + build);
        return;
      }
    }
  };
  if (document.readyState === 'loading') document.addEventListener('readystatechange', report, { once: true });
  else report();
}

export function observedBuilds(results) {
  return [...new Set(results.map(r => r.build).filter(Boolean))];
}

// A missed probe is distinct from a renderer crash. Keep the last response
// even if the next one never arrives, without polling the DOM for layout.
export function readArrival() {
  const app = window.__chicago4d;
  return {
    ready: !!app?.ready, document: document.readyState, visibility: document.visibilityState,
    state: app?.welcome?.state, bitness: app?.device?.signals?.bitness,
    phase: document.getElementById('arrival-headline')?.textContent?.trim().slice(0, 100),
    phases: app?.boot?.phases?.map(({ id, startedAt, endedAt }) => ({ id, startedAt, endedAt })),
    priming: !!app?.programWarm, releasedShaders: app?.shaderRelease?.shaders,
  };
}

// T-4833: distinguish a stalled renderer from a rejected CDP evaluation.
// Keep the same 20 s cutoff even when the visit entered successfully.
export async function postEntryReading(read, timeoutMs = 20_000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(read).then(app => ({ app })),
      new Promise(resolve => {
        timer = setTimeout(() => resolve({ app: null, postEntryFailure: 'timeout' }), timeoutMs);
      }),
    ]);
  } catch (error) {
    return { app: null, postEntryFailure: 'evaluation failed', postEntryError: String(error).slice(0, 300) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  if (process.platform !== 'win32') { console.error('pc_32bit_check.mjs runs on Windows, against the 32-bit edition of Chrome'); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(CHROME)) { console.error(`no Chrome at ${CHROME}; install the 32-bit edition (docs/RELEASE-CHECK.md)`); process.exit(2); }
  const machine = peMachine(CHROME);
  if (machine !== 0x14c) { console.error(`${CHROME} is not the 32-bit edition (PE machine 0x${machine.toString(16)})`); process.exit(2); }
  const { chromium } = await loadPlaywright();
  const launched = await launchChrome(chromium).catch(error => {
    console.error(error.message);
    process.exit(2);
  });
  const { browser, version } = launched;
  const results = [];
  const file = path.join(OUT, `pc-32bit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  let sampler;
  try {
    const ctx = browser.contexts()[0];
    sampler = startSampler(`--remote-debugging-port=${PORT}`);
    for (const [k, year] of RUNS.entries()) {
      const page = await ctx.newPage();
      if (!await page.evaluate(() => navigator.webdriver)) throw new Error('Chrome did not start in automation mode');
      // PowerShell's first CIM query can take longer than a failed visit.
      // Its warm-up reading must never count against the scene.
      if (!k) await sampler.waitForFirstSample();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.clearBrowserCache');
      await cdp.send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'all' });
      const errors = [];
      const r = { run: k + 1, year, build: null, ready: false, readyS: null, crashed: false, errors };
      // A context loss can reload the town at lower detail. Its replacement
      // reports a healthy context. Keep the first document's loss in Node.
      page.on('console', message => {
        if (message.text() === 'pc_32bit_check:view-lost') errors.push('WebGL context lost during the visit');
        const match = /^pc_32bit_check:build=(dev@[0-9a-f]{7,40})$/i.exec(message.text());
        if (match) r.build = match[1];
      });
      await page.addInitScript(watchPreviewBuild);
      await page.addInitScript(() => {
        window.addEventListener('webglcontextlost', event => {
          if (event.target?.id === 'view') console.warn('pc_32bit_check:view-lost');
        }, true);
      });
      let crashed = false;
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
      page.on('crash', () => { crashed = true; });
      const t0 = Date.now();
      const route = year === '1893_downtown' ? '1893/?year=1893_downtown' : `${year}/`;
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 120_000 }).catch((e) => errors.push(`goto: ${e}`));
      let stuck = 0;
      while (!crashed && Date.now() - t0 < 600_000) {
        await sleep(2000);
        const s = await Promise.race([page.evaluate(readArrival).catch(() => null), sleep(20_000).then(() => 'timeout')]);
        if (s === 'timeout') { if (++stuck >= 2) { r.unresponsive = true; break; } continue; }
        stuck = 0;
        if (s) r.lastResponse = { atS: Math.round((Date.now() - t0) / 1000), ...s };
        if (s?.ready) { r.ready = true; r.readyS = Math.round((Date.now() - t0) / 1000); break; }
      }
      if (r.ready && !crashed) {
        r.entered = await page.waitForFunction(() => {
          const welcome = window.__chicago4d?.welcome;
          if (welcome?.state === 'welcome') welcome.enter('spawn');
          return welcome?.state === 'world';
        }, null, { timeout: 120_000, polling: 200 }).then(() => true, () => false);
        if (r.entered) await sleep(30_000);
        Object.assign(r, await postEntryReading(() => page.evaluate(() => {
          const a = window.__chicago4d;
          return { scene: a.scene?.id, state: a.welcome?.state, contextLost: a.renderer?.getContext().isContextLost(),
            jobThreads: a.jobs?.workers, lowMemory: a.lowMemory,
            cls: a.device?.cls, why: a.device?.why, bitness: a.device?.signals?.bitness, heapLimitMB: a.device?.signals?.heapLimitMB,
            transcoderThreads: a.ktx2?.workers, transcoderHeapMaxMB: a.ktx2?.transcoderHeapMaxMB ?? null };
        })));
      }
      r.crashed = crashed;
      const mine = sampler.samples.filter((s) => s.at >= t0);
      r.sampleCount = mine.length;
      r.vmPeakMB = mine.reduce((m, s) => Math.max(m, s.vm), 0) || null;
      r.privPeakMB = mine.reduce((m, s) => Math.max(m, s.priv), 0) || null;
      const fails = [];
      if (crashed) fails.push('tab crashed');
      else if (r.unresponsive) fails.push('tab unresponsive');
      else if (!r.ready) fails.push('not ready in 10 min');
      if (r.ready && !crashed && !r.entered) fails.push('did not enter the world');
      if (r.entered && !r.app) fails.push(`no post-entry reading (${r.postEntryFailure ?? 'empty response'})`);
      if (r.app && (r.app.state !== 'world' || String(r.app.scene) !== year)) fails.push(`expected ${year} world, got ${r.app.scene} ${r.app.state}`);
      if (r.app && r.app.contextLost !== false) fails.push('WebGL context lost or absent');
      if (!r.vmPeakMB) fails.push('no renderer memory samples');
      if (errors.length) fails.push(`${errors.length} page error(s)`);
      if (r.app && r.app.bitness !== '32') fails.push(`page read bitness ${r.app.bitness}, not 32`);
      r.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : (r.vmPeakMB > THIN_MB ? `PASS, THIN (virtual ${r.vmPeakMB} MB > ${THIN_MB})` : 'PASS');
      results.push(r);
      const builds = observedBuilds(results);
      fs.writeFileSync(file, `${JSON.stringify({ ticket: 'T-4151', base: BASE, chrome: version.Browser, machine: os.hostname(), planned: RUNS.length, builds, results }, null, 1)}\n`);
      console.log(`${year} run ${k + 1}: ${r.verdict} · ready ${r.readyS ?? '-'} s · renderer virtual peak ${r.vmPeakMB} MB, private ${r.privPeakMB} MB`
        + (r.app ? ` · ${r.app.cls} (${r.app.why}) · transcoder threads ${r.app.transcoderThreads}` : '')
        + ` · ${r.build ?? 'build unknown'}`);
      if (builds.length > 1) console.warn(`Multiple preview builds in this batch: ${builds.join(', ')}`);
      await page.close().catch(() => {});
    }
  } finally {
    sampler?.stop();
    await closeChrome(launched);
  }
  const failed = results.filter((r) => r.verdict.startsWith('FAIL')).length;
  console.log(`\n${version.Browser} (32-bit): ${results.length - failed}/${results.length} passed · ${file}`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
