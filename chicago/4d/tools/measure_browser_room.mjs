#!/usr/bin/env node
/**
 * T-4151 — BILL'S BROWSER IN THE CLOUD: a year loaded as the 32-bit edition of Chrome loads it.
 *
 *   node tools/measure_browser_room.mjs [--year 1904,1871] [--json out.json] [--root site/4d]
 *   node tools/measure_browser_room.mjs --gate [--year …] [--json out.json]
 *   node tools/measure_browser_room.mjs --self-test [--json out.json]
 *
 * Bill Tyre's PC (Dell Inspiron 3880, Intel UHD 630, 12 GB) runs the 32-bit edition of
 * Chrome on 64-bit Windows, and 1904 died "Out of Memory" there five times on 2026-12-10
 * while every cloud gate was green (T-4132). The owner's test PC, given the same edition,
 * died the same way, and showed why: a 32-bit tab has about 3.5 GB of addresses in all, and
 * three's Basis transcoder declares a 2 GB heap, which a 32-bit browser sets aside in full
 * for each transcoder thread (about 1 GB, then 0.5 GB more for the second) the moment it
 * starts. A 64-bit browser sets the same room aside for nothing, so no reading of memory
 * IN USE could see it. The owner, 2026-12-11: put the 32-bit testing into the release check,
 * and better, catch it while building, so the release check is easy to pass.
 *
 * There is no 32-bit Chrome for Linux, so the browser here is EMULATED, as
 * chromebook_emulation.mjs emulates a Chromebook: the page is told what Bill's Chrome tells
 * it, and the town makes its own choices from that.
 *   - its Client Hints say `bitness: "64"`, `architecture: "x86"`, `wow64: true` (what the
 *     32-bit edition says on 64-bit Windows; browser-room.js reads wow64),
 *   - its script allowance is REALLY capped, near Bill's 1,120 MB (`--max-old-space-size`;
 *     V8 rounds, so the nearest step at or under it, 1,078 MB, is used),
 *   - the user agent, 12 threads, 8 GB and the UHD 630's renderer string are Bill's.
 *
 * WHAT IS HELD (each red names itself):
 *   1. ROUTED. The page reads a 32-bit browser and boots as one: class `weak`, its reason
 *      naming 32-bit, the memory diet on, one transcoder thread (ktx2.js).
 *   2. NO MODULE ASKS FOR ROOM. Every WebAssembly module the page starts, or hands to a
 *      thread, declares a heap of at most 256 MB (wasm_room.mjs MODULE_MAX_MB): the shape of
 *      the bug that killed Bill's tab. A module the page fetched that asks for more must be
 *      seen capped before it is used. The ledger wraps Worker, postMessage and WebAssembly
 *      in the page before its first script, so a new thread or decoder is seen wherever it
 *      comes from.
 *   3. ROOM SET ASIDE. The address space every live thread and module would take in a
 *      32-bit tab, priced from the test PC (wasm_room.mjs), at its peak during the load,
 *      under the year's ceiling (browser_room_ceilings.json).
 *   4. THE LOAD'S PEAK. The renderer's committed memory (`VmData`, what `prlimit --data`
 *      caps: writable memory, not room merely set aside) at its highest from the first byte
 *      until the town has been entered and settled, under the year's ceiling. This is the
 *      half that grows when a change makes the load hold more at once, which is what eats
 *      the last few hundred MB of a 32-bit tab (T-4132's first fix, PR 2826).
 *   5. IT LOADED. Ready inside the clock, entered at spawn, no crashed renderer, no page error.
 *
 * Ceilings follow memory_ceilings.json's rule, tighter, because the test PC's margin is thin
 * (32-bit virtual peak 3.28-3.44 GB on dev 2026-12-11; tabs died at 3.42-3.61): each reading
 * plus the smaller of 5 % and 100 MiB, rounded up to 25 MiB. A change that needs more argues
 * its number there.
 *
 * `--self-test` boots 1904 with `?wasm-cap=0`, the transcoder as it was before T-4132, and
 * must go red on rule 2 and rule 3 as soon as that thread starts (about a minute): the gate
 * shown able to catch the very crash it exists for.
 *
 * The pixels are SwiftShader's, so nothing here is a timing, and the committed figure is a
 * 64-bit Linux renderer's, not Windows': it is held as a ceiling against itself, and the real
 * 32-bit Chrome on the test PC stays the release check's last word (docs/RELEASE-CHECK.md).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spoofDevice } from './chromebook_emulation.mjs';
import { wasmMemoryLimits, reservedMB, threadReservedMB, MODULE_MAX_MB, THREAD_MB, RESERVE_CAP_MB } from './wasm_room.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
const CEILINGS_PATH = path.join(HERE, 'browser_room_ceilings.json');
const argAt = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
const has = (name) => process.argv.includes(name);
const MiB = 1048576;

const GATE = has('--gate');
const SELF_TEST = has('--self-test');
const jsonOut = argAt('--json');
const YEARS = (argAt('--year') || (SELF_TEST ? '1904' : '1904,1871')).split(',').map((s) => s.trim()).filter(Boolean);
const READY_MS = Number(argAt('--ready-s') || 900) * 1000;
/** How long the welcome may take to reach the town after ready. It was 120 s, and on 2026-12-27
 * three slow runners (1871 ready at 233-252 s against 142-208 s) ran past it with no crash and no
 * error, while a passing one needed about 177 s. */
const ENTER_MS = Number(argAt('--enter-s') || 300) * 1000;
/** The longest one question to the page may go unanswered while it draws. */
const ANSWER_MS = 180_000;

/** The script allowance flag: V8's nearest step at or under Bill's 1,120 MB reads 1,078. */
export const HEAP_FLAG_MB = 960;

/** Bill Tyre's PC and browser, as a page sees them (T-4132 crash reports, 2026-12-10). */
export const BILL = Object.freeze({
  id: 'bill-32bit',
  label: "Bill's PC: 32-bit Chrome on 64-bit Windows, Intel UHD 630, 1920x1080",
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/158.0.0.0 Safari/537.36',
  platform: 'Windows',
  memoryGB: 8,
  cores: 12,
  vendor: 'Google Inc. (Intel)',
  renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC5) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  hints: { bitness: '64', architecture: 'x86', wow64: true, platform: 'Windows', platformVersion: '15.0.0' },
  width: 1920,
  height: 1080,
  dsf: 1,
});

/** In the page, before its scripts: the Client Hints the 32-bit edition gives. */
function spoofHints(hints) {
  const UAD = globalThis.NavigatorUAData;
  if (!UAD) return;
  const orig = UAD.prototype.getHighEntropyValues;
  UAD.prototype.getHighEntropyValues = function getHighEntropyValues(keys) {
    return Promise.resolve(orig ? orig.call(this, keys) : {}).catch(() => ({}))
      .then((v) => {
        const out = { ...v };
        for (const k of keys || []) if (k in hints) out[k] = hints[k];
        return out;
      });
  };
}

/**
 * THE LEDGER, in the page before its scripts: every thread started (and ended), every
 * WebAssembly module a thread was handed or the page compiled, and every memory made.
 * `limitsSrc` is wasm_room.mjs's parser, carried in as source.
 */
function ledgerScript() {
  return `(() => {
  const wasmMemoryLimits = ${wasmMemoryLimits.toString()};
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  const L = { threads: [], modules: [], memories: [] };
  Object.defineProperty(window, '__room32', { value: L, enumerable: false });
  const looks = (v) => v && (v instanceof ArrayBuffer || ArrayBuffer.isView(v));
  const scan = (msg, depth = 0, out = []) => {
    if (!msg || depth > 3 || out.length > 8) return out;
    if (looks(msg)) { const l = wasmMemoryLimits(msg); if (l) out.push({ ...l, bytes: msg.byteLength }); return out; }
    if (typeof msg !== 'object') return out;
    for (const v of Array.isArray(msg) ? msg : Object.values(msg)) scan(v, depth + 1, out);
    return out;
  };
  const Orig = window.Worker;
  if (Orig) {
    let n = 0;
    class Worker extends Orig {
      constructor(url, opts) {
        super(url, opts);
        const u = String(url);
        this.__room = { id: n++, url: u.startsWith('blob:') ? 'blob:' : u.replace(location.origin, '').slice(0, 120),
          name: (opts && opts.name) || '', born: now(), died: null, wasm: null };
        L.threads.push(this.__room);
      }
      postMessage(msg, ...rest) {
        try {
          for (const lim of scan(msg)) {
            const r = this.__room;
            L.modules.push({ where: 'thread', thread: r.id, label: r.name || r.url, at: now(), ...lim });
            if (!r.wasm || (lim.maxMB ?? lim.initialMB) > (r.wasm.maxMB ?? r.wasm.initialMB)) r.wasm = lim;
          }
        } catch (e) { /* never break the page */ }
        return super.postMessage(msg, ...rest);
      }
      terminate() { if (this.__room && this.__room.died == null) this.__room.died = now(); return super.terminate(); }
    }
    window.Worker = Worker;
  }
  const W = window.WebAssembly;
  if (W) {
    const seen = new WeakMap();
    const note = (bytes, how) => {
      try { const l = wasmMemoryLimits(bytes); if (l) { L.modules.push({ where: 'page', how, at: now(), bytes: bytes.byteLength, ...l }); return l; } } catch (e) { /* not a module */ }
      return null;
    };
    const compile = W.compile;
    W.compile = function (bytes, ...r) { const l = note(bytes, 'compile'); return compile.call(this, bytes, ...r).then((m) => { if (l) seen.set(m, l); return m; }); };
    const inst = W.instantiate;
    W.instantiate = function (src, ...r) { if (!(src instanceof W.Module)) note(src, 'instantiate'); return inst.call(this, src, ...r); };
    for (const k of ['instantiateStreaming', 'compileStreaming']) {
      const f = W[k];
      if (!f) continue;
      W[k] = function (src, ...r) {
        Promise.resolve(src).then((res) => res.clone().arrayBuffer()).then((b) => note(b, k)).catch(() => {});
        return f.call(this, src, ...r);
      };
    }
    const M = W.Module;
    W.Module = new Proxy(M, { construct(t, args) { note(args[0], 'Module'); return Reflect.construct(t, args); } });
    const Mem = W.Memory;
    W.Memory = new Proxy(Mem, { construct(t, args) {
      const d = args[0] || {};
      L.memories.push({ at: now(), initialMB: (d.initial || 0) / 16, maxMB: d.maximum == null ? null : d.maximum / 16, shared: !!d.shared });
      return Reflect.construct(t, args);
    } });
  }
})();`;
}

// ---------------------------------------------------------------- the renderer's memory

/** Every process under `root`, with its parent, from /proc (Linux). */
function descendants(root) {
  const kids = new Map();
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const stat = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
      if (!kids.has(ppid)) kids.set(ppid, []);
      kids.get(ppid).push(Number(d));
    } catch { /* gone */ }
  }
  const out = [];
  const walk = (p) => { for (const c of kids.get(p) || []) { out.push(c); walk(c); } };
  walk(root);
  return out;
}

/** The browser process whose command line carries `marker` (not a child of it). */
function findBrowser(marker) {
  const hits = [];
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8');
      if (cmd.includes(marker) && !cmd.includes('--type=')) hits.push(Number(d));
    } catch { /* gone */ }
  }
  return hits.sort((a, b) => a - b)[0] ?? null;
}

function rendererPids(browserPid) {
  return descendants(browserPid).filter((pid) => {
    try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer'); } catch { return false; }
  });
}

function statusMB(pid) {
  try {
    const s = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const kb = (k) => Number((s.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm')) || [])[1] || 0) / 1024;
    return { vmData: kb('VmData'), rssAnon: kb('RssAnon'), vmSwap: kb('VmSwap') };
  } catch { return null; }
}

// ---------------------------------------------------------------- the site

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const r = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(pathToFileURL(path.join(r, 'playwright', 'index.js')).href);
  }
  return ns.chromium ? ns : ns.default;
}

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.md': 'text/markdown', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2',
};

function serve(root) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(root, url);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

// ---------------------------------------------------------------- one load

/** The reservation a 32-bit tab would hold at each instant of the ledger, at its peak. */
export function reservationPeak(ledger) {
  const events = [];
  for (const t of ledger.threads) {
    events.push([t.born, threadReservedMB(t.wasm), t]);
    if (t.died != null) events.push([t.died, -threadReservedMB(t.wasm), t]);
  }
  // A thread's module is known only once it is handed over; price the thread at its final
  // module from birth, which is when a 32-bit browser would have to find the room.
  const page = ledger.modules.filter((m) => m.where === 'page' && !m.imported);
  const pageMB = page.reduce((s, m) => s + reservedMB(m), 0)
    + ledger.memories.reduce((s, m) => s + reservedMB(m), 0);
  events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let live = 0; let peak = 0; let at = 0; let threads = 0; let peakThreads = 0;
  for (const [t, d] of events) {
    live += d; threads += d > 0 ? 1 : -1;
    if (live > peak) { peak = live; at = t; }
    peakThreads = Math.max(peakThreads, threads);
  }
  return { peakMB: Math.round(peak + pageMB), threadsMB: Math.round(peak), pageMB: Math.round(pageMB), at, peakThreads };
}

/**
 * Into the town at spawn, asked for from here a step at a time, so a page that stops says how.
 * The reading keeps every state the welcome passed through and when, the frames drawn, and what
 * went wrong: `stopped` is a crash, a throw, a page that reloaded itself (what the app does when
 * the browser takes its graphics away) or a lost WebGL context, and ends the wait at once;
 * without one, the machine ran out of ENTER_MS.
 */
export async function enterTown(page, { isCrashed = () => false, enterMs = ENTER_MS, pollMs = 250, answerMs = ANSWER_MS } = {}) {
  const t0 = Date.now();
  const s = () => Math.round((Date.now() - t0) / 100) / 10;
  const entry = { entered: false, state: null, states: [], asked: 0, message: null, frames: 0, stopped: null, seconds: 0 };
  const ask = async (fn) => {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer from the page in ${answerMs / 1000} s`)), answerMs); });
    try { return await Promise.race([page.evaluate(fn), late]); } finally { clearTimeout(timer); }
  };
  let first = null;
  try {
    for (;;) {
      const st = await ask(() => {
        const a = window.__chicago4d;
        // A reloaded page has lost this mark.
        const again = window.__room32Entering === true;
        window.__room32Entering = true;
        const read = () => ({
          again, state: a?.welcome ? a.welcome.state : 'no welcome', frame: a?.renderer?.info?.render?.frame ?? 0,
          lost: a?.renderer?.getContext?.()?.isContextLost?.() === true,
        });
        const before = read();
        if (before.lost || before.state !== 'welcome') return before;
        try { a.welcome.enter('spawn'); } catch (e) { return { ...before, threw: String(e?.stack || e).slice(0, 400) }; }
        return { ...read(), from: 'welcome', message: document.getElementById('welcome-message')?.textContent || null };
      });
      if (isCrashed()) { entry.stopped = 'the renderer crashed'; break; }
      if (first && !st.again) { entry.stopped = 'the page reloaded itself'; break; }
      first ??= st;
      entry.frames = st.frame - first.frame;
      if (st.from) entry.asked += 1;
      if (st.message) entry.message = st.message;
      for (const state of [st.from, st.state]) {
        if (state && state !== entry.state) { entry.state = state; entry.states.push({ state, atS: s() }); }
      }
      if (st.threw) { entry.stopped = `entering threw: ${st.threw}`; break; }
      if (st.lost) { entry.stopped = 'the WebGL context was lost'; break; }
      // A build with no welcome screen opens in the town.
      if (st.state === 'world' || st.state === 'no welcome') { entry.entered = true; break; }
      if (Date.now() - t0 > enterMs) break;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    // Three frames of the town, each its own question: a slow machine takes most of a minute over one.
    if (entry.entered) for (let i = 0; i < 3; i += 1) await ask(() => new Promise((r) => requestAnimationFrame(() => r())));
  } catch (e) {
    // The page did not answer: a crash, a navigation, or a hang. Never a pass.
    entry.entered = false;
    entry.stopped = isCrashed() ? 'the renderer crashed' : String(e?.message || e).split('\n')[0].slice(0, 300);
  }
  entry.seconds = s();
  return entry;
}

/** Why the visitor is not in the town, for the red line. */
export function entryFailure(entry) {
  if (!entry) return 'never entered the town at spawn';
  const seen = entry.states.map((x) => `${x.state} at ${x.atS} s`).join(', ') || 'no state read';
  return `never entered the town at spawn: ${entry.stopped ?? `still "${entry.state}" after ${entry.seconds} s, with no error (a slow machine, or a stuck welcome)`}`
    + ` [${seen}; asked ${entry.asked} times; ${entry.frames} frames${entry.message ? `; it says "${entry.message}"` : ''}]`;
}

async function loadYear(browser, port, year, { query = '', stopEarly = null } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: BILL.width, height: BILL.height }, deviceScaleFactor: BILL.dsf,
    isMobile: false, hasTouch: false, userAgent: BILL.userAgent,
  });
  await ctx.addInitScript(spoofDevice, BILL);
  await ctx.addInitScript(spoofHints, BILL.hints);
  await ctx.addInitScript({ content: ledgerScript() });
  const fetched = [];
  ctx.on('response', async (res) => {
    const u = res.url();
    if (!/\.wasm(\?|$)/.test(u)) return;
    try {
      const b = await res.body();
      const l = wasmMemoryLimits(new Uint8Array(b));
      fetched.push({ url: u.replace(/^https?:\/\/[^/]+/, ''), bytes: b.length, ...(l || {}) });
    } catch { /* body gone */ }
  });
  const page = await ctx.newPage();
  const errors = [];
  let crashed = false;
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('crash', () => { crashed = true; });

  const browserPid = browser.__pid;
  const samples = [];
  const t0 = Date.now();
  const peaks = new Map();
  const timer = setInterval(() => {
    for (const pid of rendererPids(browserPid)) {
      const s = statusMB(pid);
      if (!s) continue;
      const committed = s.vmData;
      const p = peaks.get(pid) || { pid, vmData: 0, rssAnon: 0, at: 0 };
      if (committed > p.vmData) { p.vmData = committed; p.at = (Date.now() - t0) / 1000; }
      p.rssAnon = Math.max(p.rssAnon, s.rssAnon + s.vmSwap);
      peaks.set(pid, p);
      samples.push({ t: Math.round((Date.now() - t0) / 100) / 10, pid, vmData: Math.round(s.vmData), rssAnon: Math.round(s.rssAnon) });
    }
  }, 250);

  const out = { year, query, ready: false, entered: false, crashed: false, errors, fetched };
  try {
    await page.goto(`http://127.0.0.1:${port}/${year}/${query ? `?${query}` : ''}`, { waitUntil: 'load', timeout: 120_000 });
    const until = Date.now() + READY_MS;
    for (;;) {
      if (crashed) break;
      const st = await page.evaluate(() => ({ ready: window.__chicago4d?.ready === true, room: window.__room32 })).catch(() => null);
      if (st && stopEarly && stopEarly(st.room)) { out.stoppedEarly = true; break; }
      if (st?.ready) { out.ready = true; break; }
      if (Date.now() > until) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    out.readyS = Math.round((Date.now() - t0) / 1000);
    if (out.ready && !crashed) {
      // Into the town at spawn, as a visitor goes in, then let it settle: the test PC's
      // highest readings came after ready, while the town settled.
      out.entry = await enterTown(page, { isCrashed: () => crashed });
      out.entered = out.entry.entered;
      await new Promise((r) => setTimeout(r, 15_000));
      out.app = await page.evaluate(() => {
        const a = window.__chicago4d;
        return {
          cls: a.device?.cls ?? null, why: a.device?.why ?? null,
          bitness: a.device?.signals?.bitness ?? null, heapLimitMB: a.device?.signals?.heapLimitMB ?? null,
          lowMemory: a.lowMemory ?? null, detail: a.detail ?? null,
          ktx2: a.ktx2 ? { enabled: a.ktx2.enabled, workers: a.ktx2.workers, heapMaxMB: a.ktx2.transcoderHeapMaxMB ?? null } : null,
          jobs: a.jobs ? { mode: a.jobs.mode, workers: a.jobs.workers } : null,
        };
      }).catch((e) => ({ error: String(e) }));
    }
    out.ledger = await page.evaluate(() => window.__room32).catch(() => null);
  } finally {
    clearInterval(timer);
    out.crashed = crashed;
    out.elapsedS = Math.round((Date.now() - t0) / 1000);
    // The page's own renderer is the one that held the most.
    const top = [...peaks.values()].sort((a, b) => b.vmData - a.vmData)[0] || null;
    out.committed = top ? { peakMB: Math.round(top.vmData), atS: top.at, rssAnonPeakMB: Math.round(top.rssAnon) } : null;
    out.samples = top ? samples.filter((s) => s.pid === top.pid).map(({ t, vmData, rssAnon }) => ({ t, vmData, rssAnon })) : [];
    await ctx.close().catch(() => {});
  }
  if (out.ledger) out.reserved = reservationPeak(out.ledger);
  return out;
}

// ---------------------------------------------------------------- the rules

/** The ceiling a year is held to (owner, 2026-12-20): the fleet line, the highest any year
 * passed the test PC at, or the year's own row where that is higher. */
export function ceilingFor(ceilings, year) {
  const fleet = ceilings?.fleet;
  const own = ceilings?.years?.[year];
  if (!fleet) return own || null;
  if (!own) return { ...fleet };
  return {
    committed_peak_bytes: Math.max(fleet.committed_peak_bytes, own.committed_peak_bytes),
    reserved_mb: Math.max(fleet.reserved_mb, own.reserved_mb),
    threads: Math.max(fleet.threads, own.threads),
  };
}

export function judge(r, ceiling) {
  const fails = [];
  const notes = [];
  if (r.crashed) fails.push('the renderer crashed during the load');
  if (!r.ready) fails.push(`not ready inside ${READY_MS / 1000} s`);
  else if (!r.entered) fails.push(entryFailure(r.entry));
  if (r.errors.length) fails.push(`${r.errors.length} page error(s): ${r.errors[0]}`);
  const a = r.app || {};
  if (r.ready) {
    if (a.bitness !== '32') fails.push(`routing: the page read bitness ${JSON.stringify(a.bitness)}, not "32" (browser-room.js wordSize)`);
    if (a.cls !== 'weak') fails.push(`routing: booted as ${a.cls}, not weak (device-profile.js)`);
    if (!/32-bit/.test(a.why || '')) fails.push(`routing: the reason does not name a 32-bit browser: ${a.why}`);
    if (a.lowMemory !== true) fails.push('routing: the memory diet is off');
    if (a.ktx2?.enabled && a.ktx2.workers !== 1) fails.push(`routing: ${a.ktx2.workers} transcoder threads, not 1 (ktx2.js initKTX2)`);
    if (a.ktx2?.heapMaxMB != null && a.ktx2.heapMaxMB > 96) fails.push(`routing: ${a.ktx2.heapMaxMB} MB transcoder heap exceeds the 32-bit limit of 96 MB`);
    if (a.jobs?.workers > 1) fails.push(`routing: ${a.jobs.workers} job threads, expected at most 1`);
  }
  const L = r.ledger || { threads: [], modules: [], memories: [] };
  const big = [...L.modules.filter((m) => !m.imported || m.where === 'thread'), ...L.memories]
    .filter((m) => (m.maxMB ?? 0) > MODULE_MAX_MB);
  for (const m of big) {
    fails.push(`room: a WebAssembly ${m.where === 'thread' ? `module handed to thread "${m.label}"` : m.where === 'page' ? `module (${m.how})` : 'memory'}`
      + ` declares a ${m.maxMB} MB heap; a 32-bit tab sets that aside (up to ${RESERVE_CAP_MB} MB) when it starts. Cap it at ${MODULE_MAX_MB} (ktx2.js capWasmMemory).`);
  }
  for (const f of r.fetched.filter((x) => (x.maxMB ?? 0) > MODULE_MAX_MB)) {
    const capped = L.modules.filter((m) => m.bytes === f.bytes && m.maxMB != null && m.maxMB <= MODULE_MAX_MB);
    if (!capped.length && !big.some((m) => m.bytes === f.bytes)) {
      fails.push(`room: ${f.url} declares a ${f.maxMB} MB heap and was never seen capped before use (a thread fetching its own module?)`);
    } else if (capped.length) {
      const maximum = Math.max(...capped.map((module) => module.maxMB));
      if (/basis_transcoder\.wasm(?:[?#]|$)/.test(f.url) && maximum > 96) fails.push(`room: the Basis transcoder actually started with a ${maximum} MB heap, over 96 MB`);
      notes.push(`${f.url} ships a ${f.maxMB} MB heap and is capped to ${maximum} MB before use`);
    }
  }
  if (ceiling && r.reserved) {
    if (r.reserved.peakMB > ceiling.reserved_mb) {
      fails.push(`room: ${r.reserved.peakMB} MB set aside at the peak (${r.reserved.peakThreads} threads), over the ${ceiling.reserved_mb} MB ceiling`);
    }
    if (r.reserved.peakThreads > ceiling.threads) {
      fails.push(`room: ${r.reserved.peakThreads} threads live at once, over ${ceiling.threads}; each costs a 32-bit tab at least ${THREAD_MB} MB, and one with a heap costs its heap`);
    }
  }
  if (ceiling && r.committed && r.ready) {
    const cap = Math.round(ceiling.committed_peak_bytes / MiB);
    if (r.committed.peakMB > cap) {
      fails.push(`load peak: the renderer committed ${r.committed.peakMB} MB at ${r.committed.atS} s, over the ${cap} MB ceiling`
        + ' (browser_room_ceilings.json); the 32-bit tab has a few hundred MB of margin at most');
    }
  }
  if (!ceiling) notes.push(`no ceiling for ${r.year} in browser_room_ceilings.json`);
  return { fails, notes };
}

function print(r, verdict) {
  const a = r.app || {};
  console.log(`\n${r.year}${r.query ? ` ?${r.query}` : ''} — ${BILL.label}`);
  console.log(`  ready ${r.ready ? `at ${r.readyS} s` : 'NO'} · entered ${r.entered}${r.entry ? ` (${r.entry.seconds} s, ${r.entry.frames} frames)` : ''} · crashed ${r.crashed} · page errors ${r.errors.length}`);
  if (r.app) console.log(`  routed: ${a.cls} (${a.why}) · bitness ${a.bitness} · script allowance ${a.heapLimitMB} MB · memory diet ${a.lowMemory} · ${a.detail}`
    + ` · transcoder threads ${a.ktx2?.workers ?? '-'} · job threads ${a.jobs?.workers ?? '-'}`);
  if (r.committed) console.log(`  load peak: ${r.committed.peakMB} MB committed (VmData) at ${r.committed.atS} s · ${r.committed.rssAnonPeakMB} MB resident`);
  if (r.reserved) console.log(`  room set aside (32-bit pricing): ${r.reserved.peakMB} MB at the peak — ${r.reserved.threadsMB} threads (${r.reserved.peakThreads} live) + ${r.reserved.pageMB} page`);
  for (const t of r.ledger?.threads || []) {
    console.log(`    thread ${t.id} ${t.name || t.url} ${t.born}-${t.died ?? 'end'} ms · heap ${t.wasm ? `${t.wasm.initialMB}/${t.wasm.maxMB ?? 'none'} MB` : 'none'} · ${threadReservedMB(t.wasm)} MB`);
  }
  for (const m of (r.ledger?.modules || []).filter((x) => x.where === 'page')) console.log(`    page module (${m.how}) ${m.initialMB}/${m.maxMB ?? 'none'} MB`);
  for (const n of verdict.notes) console.log(`  note: ${n}`);
  for (const f of verdict.fails) console.log(`  FAIL ${f}`);
  if (!verdict.fails.length) console.log('  PASS');
}

// ---------------------------------------------------------------- main

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = argAt('--root') ? path.resolve(argAt('--root')) : path.resolve(ROOT4D, '../../site/4d');
  if (!fs.existsSync(path.join(root, '1904', 'index.html'))) {
    console.error(`no published mirror at ${root} — run tools/publish.sh first`);
    process.exit(2);
  }
  let build = 'unknown';
  try { const b = JSON.parse(fs.readFileSync(path.join(root, 'build.json'), 'utf8')); build = b.sha || b.version || b.commit || 'unknown'; } catch { /* none */ }
  const ceilings = fs.existsSync(CEILINGS_PATH) ? JSON.parse(fs.readFileSync(CEILINGS_PATH, 'utf8')) : { years: {} };
  const { chromium } = await loadPlaywright();
  const server = await serve(root);
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXECUTABLE || undefined,
    // The marker is a switch Chromium ignores: it names this run's browser process in /proc.
    args: [`--js-flags=--max-old-space-size=${HEAP_FLAG_MB}`, `--browser-room-run=${process.pid}`],
  });
  browser.__pid = findBrowser(`--browser-room-run=${process.pid}`);
  if (!browser.__pid) { console.error('cannot see the browser process (needs chromium.launch on Linux)'); process.exit(2); }
  const rows = [];
  let red = false;
  const started = Date.now();
  if (SELF_TEST) {
    const r = await loadYear(browser, server.address().port, '1904', {
      query: 'wasm-cap=0',
      stopEarly: (room) => room?.threads?.some((t) => (t.wasm?.maxMB ?? 0) > MODULE_MAX_MB),
    });
    const v = judge({ ...r, ready: true, entered: true, app: null }, ceilingFor(ceilings, '1904'));
    const room = v.fails.filter((f) => f.startsWith('room:'));
    console.log(`\nself-test: 1904 with ?wasm-cap=0 (the transcoder as before T-4132), stopped ${r.stoppedEarly ? `at ${r.readyS} s, once the uncapped thread started` : 'at the end of the load'}`);
    for (const f of room) console.log(`  self-test | ${f}`);
    if (room.length >= 2) console.log('SELF-TEST PASS — the gate goes red on the crash it exists for (a module asking for room, and the room over the ceiling)');
    else { console.log(`SELF-TEST FAIL — expected the module rule and the room ceiling to go red, saw ${room.length}`); red = true; }
    rows.push({ selfTest: true, ...r, verdict: room });
  } else {
    for (const year of YEARS) {
      const r = await loadYear(browser, server.address().port, year);
      const v = judge(r, ceilingFor(ceilings, year));
      print(r, v);
      if (GATE && (v.fails.length || !ceilingFor(ceilings, year))) red = true;
      rows.push({ ...r, verdict: v });
    }
  }
  await browser.close();
  server.close();
  const reading = {
    ticket: 'T-4151', on: new Date().toISOString(), build, device: BILL.label,
    heapFlagMB: HEAP_FLAG_MB, seconds: Math.round((Date.now() - started) / 1000), rows,
  };
  if (jsonOut) fs.writeFileSync(jsonOut, `${JSON.stringify(reading, null, 1)}\n`);
  if (GATE || SELF_TEST) console.log(red ? '\nBROWSER ROOM: FAIL' : '\nBROWSER ROOM: PASS');
  process.exit(red ? 1 : 0);
}
