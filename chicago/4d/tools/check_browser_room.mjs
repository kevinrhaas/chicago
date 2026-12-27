#!/usr/bin/env node
/**
 * T-4151 — the 32-bit browser room is priced as the test PC measured it, holds what killed
 * Bill's tab, and runs where the owner asked: on every PR and before every promotion.
 *
 * Pure checks in node; the browser half is `measure_browser_room.mjs`, which the gate's
 * `32-bit browser room` job runs (and its `--self-test` proves it can go red).
 *   - wasm_room.mjs reads a module's heap ceiling: the vendored Basis transcoder asks for
 *     2,048 MB, and ktx2.js's capWasmMemory brings it to 256 in the same bytes;
 *   - every WebAssembly module the site ships either asks for at most 256 MB or is named
 *     here with the loader that caps it, so a new decoder is a red until someone says how;
 *   - the pricing matches the test PC's readings (release-check-2026-12-10);
 *   - the ledger's peak: one capped transcoder fits the ceiling, the T-4132 pair does not;
 *   - the ceilings file follows its rule (the 32-bit tab's margin on the test PC was 60-170 MB) and covers every year the promotion loads;
 *   - the workflows: the PR gate requires the job, the promotion runs it before merging.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wasmMemoryLimits, reservedMB, threadReservedMB, MODULE_MAX_MB } from './wasm_room.mjs';
import { judge, reservationPeak, ceilingFor, enterTown, entryFailure } from './measure_browser_room.mjs';
import { warmBeforeDraw } from '../renderers/web/js/program-warm.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
const REPO = path.resolve(ROOT4D, '../..');
const web = path.join(ROOT4D, 'renderers/web');
const read = (p) => fs.readFileSync(p, 'utf8');
const checks = [];
const check = (name, run) => { run(); checks.push(name); };

// ktx2.js imports three, which node cannot resolve here: take capWasmMemory's own source.
const ktx2 = read(path.join(web, 'js/ktx2.js'));
const capSrc = ktx2.match(/export function capWasmMemory\([^]*?\n}\n/)[0].replace('export ', '');
const TRANSCODER_HEAP_MAX_MB = Number(ktx2.match(/export const TRANSCODER_HEAP_MAX_MB = (\d+);/)[1]);
// eslint-disable-next-line no-new-func
const capWasmMemory = new Function('TRANSCODER_HEAP_MAX_MB', `${capSrc}; return capWasmMemory;`)(TRANSCODER_HEAP_MAX_MB);

/** Shipped modules that ask for more than MODULE_MAX_MB, and the loader that caps each. */
const CAPPED_BY = {
  'basis_transcoder.wasm': 'ktx2.js newKTX2Loader → capWasmMemory (T-4132)',
};

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const shipped = walk(path.join(web, 'vendor')).filter((f) => f.endsWith('.wasm'));

check('the Basis transcoder asks for 2,048 MB, and capWasmMemory brings it to 256 in the same bytes', () => {
  const f = shipped.find((x) => x.endsWith('basis_transcoder.wasm'));
  assert.ok(f, 'the vendored transcoder is where ktx2.js loads it from');
  const bytes = fs.readFileSync(f);
  const before = wasmMemoryLimits(bytes);
  assert.equal(before.maxMB, 2048);
  assert.equal(TRANSCODER_HEAP_MAX_MB, MODULE_MAX_MB, 'the gate holds every module to the transcoder\'s own cap');
  const capped = capWasmMemory(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  const after = wasmMemoryLimits(new Uint8Array(capped));
  assert.equal(after.maxMB, MODULE_MAX_MB);
  assert.equal(after.initialMB, before.initialMB);
  assert.equal(capped.byteLength, bytes.length, 'same length: the gate matches a fetched module to its capped copy by size');
  assert.ok(WebAssembly.validate(new Uint8Array(capped)), 'the capped module still validates');
  const narrowMax = Number(ktx2.match(/export const TRANSCODER_HEAP_32_MB = (\d+);/)[1]);
  assert.equal(narrowMax, 96);
  const narrow = capWasmMemory(capped, narrowMax);
  assert.equal(wasmMemoryLimits(new Uint8Array(narrow)).maxMB, narrowMax);
  assert.equal(wasmMemoryLimits(new Uint8Array(narrow)).initialMB, before.initialMB);
  assert.ok(WebAssembly.validate(narrow));
  assert.equal(wasmMemoryLimits(new Uint8Array(capped)).maxMB, MODULE_MAX_MB);
});

check('the 32-bit gate checks the actual Basis heap and job pool, not just the reported texture settings', () => {
  const reading = {
    ready: true, entered: true, errors: [],
    app: { bitness: '32', cls: 'weak', why: '32-bit', lowMemory: true,
      ktx2: { enabled: true, workers: 1, heapMaxMB: 96 }, jobs: { workers: 1 } },
    fetched: [{ url: '/basis_transcoder.wasm?v=1', bytes: 123, maxMB: 2048 }],
    ledger: { modules: [{ where: 'thread', bytes: 123, maxMB: 96 }], memories: [] },
  };
  assert.deepEqual(judge(reading).fails, []);
  reading.ledger.modules[0].maxMB = 256;
  assert.match(judge(reading).fails.join('; '), /Basis.*256 MB/);
  reading.ledger.modules[0].maxMB = 96;
  reading.app.jobs.workers = 2;
  assert.match(judge(reading).fails.join('; '), /2 job threads/);
});

check('every shipped WebAssembly module asks for at most 256 MB, or names the loader that caps it', () => {
  for (const f of shipped) {
    const lim = wasmMemoryLimits(fs.readFileSync(f));
    if (!lim || (lim.maxMB ?? 0) <= MODULE_MAX_MB) continue;
    assert.ok(CAPPED_BY[path.basename(f)], `${path.relative(ROOT4D, f)} asks for a ${lim.maxMB} MB heap, which a 32-bit `
      + 'browser sets aside when it starts (T-4132). Cap it where it is loaded and name the loader in CAPPED_BY.');
  }
});

check('a module with no memory, or not a module at all, reads as no room', () => {
  assert.equal(wasmMemoryLimits(new Uint8Array([1, 2, 3])), null);
  assert.equal(wasmMemoryLimits(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0])), null);
  // An imported memory, (import "env" "memory" (memory 2 64)).
  const imp = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 2, 0x10, 1, 3, 0x65, 0x6e, 0x76, 6, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 2, 1, 2, 64]);
  assert.ok(WebAssembly.validate(imp));
  assert.deepEqual(wasmMemoryLimits(imp), { initialMB: 2 / 16, maxMB: 4, imported: true });
});

check('the pricing matches what the test PC measured in 32-bit Chrome 159 (basis-vm*-experiment.txt)', () => {
  const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: priced ${got} MB, measured ${want}`);
  near(threadReservedMB(null), 11, 2, 'an empty worker');
  near(threadReservedMB({ initialMB: 16.375, maxMB: 2048 }), 1028, 15, 'the first uncapped transcoder thread');
  near(threadReservedMB({ initialMB: 16.375, maxMB: 256 }), 266, 12, 'a capped transcoder thread (257-276)');
  near(threadReservedMB({ initialMB: 16, maxMB: 2048 }), 1029, 15, 'a worker with a 16 MB memory, maximum 2 GB');
  assert.ok(threadReservedMB({ initialMB: 16, maxMB: null }) >= 13, 'a memory with no maximum is never priced below what was measured');
  assert.equal(reservedMB(null), 0);
});

const ceilings = JSON.parse(read(path.join(HERE, 'browser_room_ceilings.json')));
const YEARS = ['1812', '1835', '1871', '1893', '1904', '1933'];

check('one capped transcoder and today\'s helpers fit every year\'s room; the T-4132 pair of uncapped ones does not', () => {
  const thread = (id, born, wasm) => ({ id, born, died: null, wasm });
  const today = { threads: [thread(0, 2, { initialMB: 16.375, maxMB: 256 }), thread(1, 5, null), thread(2, 5, null),
    thread(3, 80, null), thread(4, 80, null)], modules: [], memories: [] };
  const t4132 = { threads: [thread(0, 2, { initialMB: 16.375, maxMB: 2048 }), thread(1, 3, { initialMB: 16.375, maxMB: 2048 }),
    thread(2, 5, null), thread(3, 5, null)], modules: [], memories: [] };
  const a = reservationPeak(today);
  const b = reservationPeak(t4132);
  assert.equal(a.peakThreads, 5);
  for (const y of YEARS) {
    const c = ceilings.years[y];
    assert.ok(a.peakMB <= c.reserved_mb, `${y}: today's threads (${a.peakMB} MB) over its ${c.reserved_mb}`);
    assert.ok(b.peakMB > c.reserved_mb, `${y}: the T-4132 pair (${b.peakMB} MB) would pass its ${c.reserved_mb}`);
  }
  // A thread that ended gives its room back.
  const ended = reservationPeak({ threads: [{ id: 0, born: 0, died: 10, wasm: { initialMB: 16, maxMB: 256 } },
    { id: 1, born: 20, died: null, wasm: { initialMB: 16, maxMB: 256 } }], modules: [], memories: [] });
  assert.equal(ended.peakThreads, 1);
});

check('the ceilings follow their rule (reading + the smaller of 5 % and 100 MiB, up to 25 MiB) and cover every year the promotion loads', () => {
  const step = 25 * 1048576;
  for (const y of YEARS) {
    const c = ceilings.years[y];
    assert.ok(c, `${y} has no ceiling`);
    const r = c.committed_reading_bytes;
    const ruled = Math.ceil((r + Math.min(r * 0.05, 100 * 1048576)) / step) * step;
    assert.ok(c.committed_peak_bytes >= ruled || c.raised_by, `${y}: committed ceiling under its own rule`);
    assert.ok(c.committed_peak_bytes <= ruled || c.raised_by, `${y}: committed ceiling above its rule with no raised_by argued`);
    assert.ok(Number.isInteger(c.threads) && c.threads >= 1);
    assert.ok(c.reserved_mb >= c.reserved_reading_mb);
  }
});

check('every year is held to the fleet line, the highest any year passed the test PC at (owner, 2026-12-20)', () => {
  const f = ceilings.fleet;
  assert.ok(f && f.from && f.committed_peak_bytes > 0, 'browser_room_ceilings.json has a fleet line that names its proof');
  for (const y of YEARS) {
    const c = ceilings.years[y];
    assert.ok(c.committed_peak_bytes <= f.committed_peak_bytes && c.reserved_mb <= f.reserved_mb && c.threads <= f.threads,
      `${y}: its own row is over the fleet line; raise the fleet line for every year, with the reading that proves it`);
    const held = ceilingFor(ceilings, y);
    assert.equal(held.committed_peak_bytes, f.committed_peak_bytes);
    assert.equal(held.reserved_mb, f.reserved_mb);
    assert.equal(held.threads, f.threads);
  }
  assert.equal(ceilingFor({ years: { 1904: { committed_peak_bytes: 1, reserved_mb: 2, threads: 3 } } }, '1904').threads, 3, 'no fleet: the year\'s own row');
});

check('the PR gate requires the 32-bit browser room, and the promotion runs it before merging', () => {
  const gate = read(path.join(REPO, '.github/workflows/chicago-4d-check.yml'));
  assert.match(gate, /\n  browser-room:\n/);
  assert.match(gate, /needs: \[check-part, browser-room\]/);
  assert.match(gate, /ROOM_RESULT: \$\{\{ needs\.browser-room\.result \}\}/);
  assert.match(gate, /measure_browser_room\.mjs --self-test/);
  assert.match(gate, /measure_browser_room\.mjs --gate --year 1904,1871/);
  const promote = read(path.join(REPO, '.github/workflows/chicago-4d-promote-to-prod.yml'));
  assert.match(promote, /\n  browser-room:\n/);
  assert.match(promote, /\n  promote:\n    needs: browser-room\n/);
  assert.match(promote, /year: \['1812', '1835', '1871', '1893', '1904', '1933'\]/);
  // dev for a promotion; main for a hotfix, which publishes main without dev.
  assert.match(promote, /ref: \$\{\{ inputs\.hotfix && 'main' \|\| 'dev' \}\}/);
  assert.match(ktx2, /get\('wasm-cap'\) === '0'/, 'the self-test\'s before switch is still in ktx2.js');
  const doc = read(path.join(ROOT4D, 'docs/RELEASE-CHECK.md'));
  assert.match(doc, /pc_32bit_check\.mjs/);
});

// Into the town (2026-12-27): three slow runners were red with only "never entered the town at
// spawn". Slowness is waited out; a crash, a throw, a reload or a lost context is red, and named.
{
  const visit = async (o = {}) => {
    const w = { state: o.start ?? 'welcome', asked: 0 };
    const app = () => ({
      welcome: { get state() { return w.state; }, enter() { w.asked += 1; if (o.enter) o.enter(w); else w.state = 'world'; } },
      renderer: { info: { render: { frame: w.asked } }, getContext: () => ({ isContextLost: () => !!o.lost?.(w) }) },
    });
    let win = { __chicago4d: app() }, asks = 0;
    const page = { evaluate: async (fn) => {
      asks += 1;
      if (o.dies?.(w, asks)) throw new Error('page.evaluate: Target crashed');
      if (o.hangs?.(w)) return new Promise(() => {});
      if (o.reloads?.(asks)) win = { __chicago4d: app() };
      const names = { window: win, document: { getElementById: () => ({ textContent: o.says ?? '' }) }, requestAnimationFrame: (cb) => setTimeout(cb, 0) };
      const before = Object.fromEntries(Object.keys(names).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
      for (const k of Object.keys(names)) Object.defineProperty(globalThis, k, { value: names[k], configurable: true, writable: true });
      try { return await fn(); } finally { for (const k of Object.keys(names)) { if (before[k]) Object.defineProperty(globalThis, k, before[k]); else delete globalThis[k]; } }
    } };
    const entry = await enterTown(page, { enterMs: o.enterMs ?? 2000, pollMs: 1, answerMs: 60, isCrashed: () => !!o.crashed?.(w) });
    const { fails } = judge({ year: '1871', ready: true, entered: entry.entered, entry, crashed: false, errors: [], fetched: [], app: null });
    return { entry, red: fails.find((f) => f.startsWith('never entered')) ?? null };
  };
  const plain = await visit();
  assert.equal(plain.entry.entered, true);
  assert.equal(plain.red, null);
  assert.deepEqual(plain.entry.states.map((x) => x.state), ['welcome', 'world']);
  const slow = await visit({ start: 'arrival', enter: (w) => { if (w.asked > 5) w.state = 'world'; }, lost: (w) => { if (w.state === 'arrival') w.state = 'welcome'; return false; } });
  assert.equal(slow.entry.entered, true, 'a welcome that is slow to let the visitor in is waited for');
  const refused = await visit({ enter() {}, enterMs: 40, says: 'There is no safe starting place here.' });
  assert.match(refused.red, /still "welcome" after .* no error .*no safe starting place/);
  assert.match((await visit({ start: 'arrival', enterMs: 40 })).red, /still "arrival"/);
  assert.match((await visit({ enter() { throw new Error('boom'); } })).red, /entering threw: Error: boom/);
  assert.match((await visit({ enter() {}, reloads: (n) => n === 3 })).red, /the page reloaded itself/);
  assert.match((await visit({ enter() {}, lost: (w) => w.asked > 1 })).red, /the WebGL context was lost/);
  assert.match((await visit({ enter() {}, dies: (w, n) => n === 3 })).red, /Target crashed/);
  assert.match((await visit({ enter() {}, crashed: (w) => w.asked > 1 })).red, /the renderer crashed/);
  assert.match((await visit({ hangs: () => true })).red, /no answer from the page/);
  assert.match((await visit({ hangs: (w) => w.state === 'world' })).red, /no answer from the page/, 'a town that draws no frame is not entered');
  assert.equal(entryFailure(null), 'never entered the town at spawn');
  checks.push('entering the town: a slow machine is waited for; a crash, a throw, a reload, a lost context or a hang is red and named');
}

// Simulate slow parallel links on Bill's PC. Every stand-in must get the fire
// lights, and all links must settle before the warmup resolves.
{
  const meshes = Array.from({ length: 7 }, () => ({ isMesh: true, material: { clone: () => ({}) } }));
  const scene = { traverse(cb) { meshes.forEach(cb); }, traverseVisible() {} };
  const properties = new Map(), light = { isLight: true };
  let inFlight = 0, peak = 0;
  const renderer = {
    extensions: { has: () => true },
    properties: { get(m) { if (!properties.has(m)) properties.set(m, {}); return properties.get(m); } },
    compile(piece, camera, target) {
      const lights = [], materials = new Set();
      target.traverseVisible(l => lights.push(l));
      piece.traverse(o => {
        if (!lights.includes(light)) return;
        materials.add(o.material);
        peak = Math.max(peak, ++inFlight);
        let polls = 0;
        this.properties.get(o.material).currentProgram = { isReady() {
          if (++polls === 4) inFlight--;
          return polls >= 4;
        } };
      });
      return materials;
    },
  };
  const warm = warmBeforeDraw(renderer, { scene, camera: {} });
  await warm.prewarmLights([light], { width: 2 });
  warm.dispose();
  check('1871 warms the fire on copies, two slow links at a time', () => {
    assert.equal(properties.size, meshes.length);
    assert.ok(meshes.every(o => !properties.has(o.material)));
    assert.equal(peak, 2);
    assert.equal(inFlight, 0);
  });
}

console.log(`browser room: ${checks.length} checks passed`);
for (const c of checks) console.log(`  ok  ${c}`);
