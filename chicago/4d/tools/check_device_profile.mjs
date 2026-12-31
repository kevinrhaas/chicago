#!/usr/bin/env node
/**
 * T-2559 — the device profile chooses per device, and the visitor keeps the last word.
 *
 * Holds device-profile.js to its table: a forced `?device=` class, a software
 * rasteriser kept at the platform default, the resource floors, the benchmark
 * bounds, the crash step-down, the cache keyed by renderer and build, and the
 * Settings sentence. Holds main.js and hud.js to the wiring: a stored Scene
 * detail or Image sharpness is read FIRST, so the profile is only ever a
 * default. The browser half (the benchmark's real cost, the boot) is the
 * smoke's — see smoke_renderer.mjs § T-2559.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const dp = await import(pathToFileURL(path.join(web, 'js/device-profile.js')).href);
const { resolveSharpness, SHARPNESS_STOPS } = await import(pathToFileURL(path.join(web, 'js/sharpness.js')).href);
const main = await readFile(path.join(web, 'js/main.js'), 'utf8');
const hud = await readFile(path.join(web, 'js/hud.js'), 'utf8');
const html = await readFile(path.join(web, 'index.html'), 'utf8');
const meter = await readFile(path.join(web, 'portal/device-meter.js'), 'utf8');

const checks = [];
function check(name, run) { run(); checks.push(name); }
async function checkAsync(name, run) { await run(); checks.push(name); }

const GPU = { webgl2: true, renderer: 'ANGLE (Apple, Apple M3, OpenGL 4.1)', cores: 8, memoryGB: 8, maxTexture: 16384 };
const DETAILS = ['full', 'balanced', 'light'];

check('a standard device boots exactly the T-2110 defaults on both platforms', () => {
  assert.deepEqual(dp.decide('standard', { touch: true }).detail, 'light');
  assert.equal(dp.decide('standard', { touch: true }).sharpness, 1);
  assert.equal(dp.decide('standard', { touch: false }).detail, 'full');
  assert.equal(dp.decide('standard', { touch: false }).sharpness, 1.5);
  assert.equal(dp.decide('nonsense', { touch: false }).detail, 'full', 'an unknown class reads as standard');
});
check('weak and strong move detail and Sharpness the documented way, inside the ladders', () => {
  assert.equal(dp.decide('weak', { touch: false }).detail, 'balanced', 'T-3537: never Light, which drops horses and carriages');
  assert.equal(dp.decide('weak', { touch: false }).sharpness, 1);
  assert.equal(dp.decide('strong', { touch: false }).sharpness, 2);
  assert.equal(dp.decide('strong', { touch: true }).detail, 'balanced', 'T-3542: a strong phone earns Balanced; weaker ones keep Light');
  assert.equal(dp.decide('standard', { touch: true }).detail, 'light');
  assert.equal(dp.decide('strong', { touch: true }).lowMemory, true, 'every phone keeps the memory diet');
  assert.equal(dp.decide('strong', { touch: true }).sharpness, 1.5);
  for (const cls of dp.DEVICE_CLASSES) for (const touch of [true, false]) {
    const c = dp.decide(cls, { touch, cores: 8 });
    assert.ok(DETAILS.includes(c.detail), `${cls}/${touch}: ${c.detail} is not on the detail ladder`);
    assert.ok(SHARPNESS_STOPS.includes(c.sharpness), `${cls}/${touch}: ${c.sharpness} is not a Sharpness stop`);
    assert.ok(['light', 'full'].includes(c.textures));
    assert.ok(c.workers >= 1 && c.workers <= 6);
  }
  assert.equal(dp.decide('weak', { cores: 16 }).workers, 1);
  assert.equal(dp.decide('standard', { cores: 2 }).workers, 1);
  assert.equal(dp.decide('strong', { cores: 16 }).workers, 6);
});
check('?device= forces a class, and only the three classes', () => {
  for (const c of dp.DEVICE_CLASSES) {
    assert.equal(dp.forcedClass(`?year=1835&device=${c}`), c);
    assert.equal(dp.classify(GPU, null, { forced: c }).cls, c);
  }
  assert.equal(dp.forcedClass('?device=fast'), null);
  assert.equal(dp.forcedClass(''), null);
});
check('a software rasteriser keeps the platform default and is not benchmarked', () => {
  const sw = { ...GPU, renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)' };
  assert.ok(dp.isSoftwareRenderer(sw.renderer));
  assert.ok(dp.isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'));
  assert.ok(!dp.isSoftwareRenderer(GPU.renderer));
  const r = dp.classify(sw, { fill: 0.01, verts: 0.001 });
  assert.equal(r.cls, 'standard');
  assert.match(r.why, /software/);
});
check('T-3552: a visitor drawing in software boots as a modest computer; the harness keeps the default', () => {
  const warp = { ...GPU, renderer: 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)' };
  assert.ok(dp.isSoftwareRenderer(warp.renderer));
  const visitor = dp.classify({ ...warp, automated: false }, null);
  assert.equal(visitor.cls, 'weak');
  assert.match(visitor.why, /software rasteriser: no graphics driver/);
  const choice = dp.decide(visitor.cls);
  assert.deepEqual([choice.detail, choice.sharpness, choice.lowMemory], ['balanced', 1, true]);
  // The harness (navigator.webdriver) and an unknown reader keep the platform default.
  assert.equal(dp.classify({ ...warp, automated: true }, null).cls, 'standard');
  assert.equal(dp.classify(warp, null).cls, 'standard');
  // The owner's Inspiron 3880 as Chrome on Windows names it: shared memory, weak, Balanced.
  const uhd = { ...GPU, cores: 12, memoryGB: 8, automated: false,
    renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC8) Direct3D11 vs_5_0 ps_5_0, D3D11)' };
  assert.equal(dp.classify(uhd, { fill: 2, verts: 0.2 }).cls, 'weak');
});
check('the resource floors, then the benchmark bounds, decide a real GPU', () => {
  assert.equal(dp.classify({ ...GPU, cores: 2 }, { fill: 9, verts: 9 }).cls, 'weak');
  assert.equal(dp.classify({ ...GPU, memoryGB: 2 }, { fill: 9, verts: 9 }).cls, 'weak');
  assert.equal(dp.classify({ ...GPU, maxTexture: 2048 }, { fill: 9, verts: 9 }).cls, 'weak');
  assert.equal(dp.classify({ webgl2: false }, null).cls, 'weak');
  const { fill, verts } = dp.THRESHOLDS;
  assert.equal(dp.classify(GPU, { fill: fill.weak / 2, verts: verts.strong }).cls, 'weak');
  assert.equal(dp.classify(GPU, { fill: fill.strong, verts: verts.weak / 2 }).cls, 'weak');
  assert.equal(dp.classify(GPU, { fill: (fill.weak + fill.strong) / 2, verts: verts.strong }).cls, 'standard');
  assert.equal(dp.classify(GPU, { fill: fill.strong, verts: verts.strong }).cls, 'strong');
  assert.equal(dp.classify({ ...GPU, cores: 4 }, { fill: fill.strong, verts: verts.strong }).cls, 'standard',
    'strong needs the cores as well as the GPU');
  assert.equal(dp.classify(GPU, { fill: NaN, verts: NaN }).cls, 'standard', 'no reading is not a verdict');
});
check("T-2547's crash marker steps a class down, never below weak", () => {
  const up = { fill: 99, verts: 99 };
  assert.equal(dp.classify(GPU, up, { stepDown: 1 }).cls, 'standard');
  assert.equal(dp.classify(GPU, up, { stepDown: 5 }).cls, 'weak');
  assert.match(dp.classify(GPU, up, { stepDown: 1 }).why, /crash/);
});
// T-3537: the owner's Inspiron 3880 (Intel UHD 630, 12 GB) passed the benchmark as
// standard, booted 1904 Full and its tab died. An integrated GPU is a weak computer.
const IGPUS = [
  'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC8) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (Intel, Intel(R) HD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'Mesa Intel(R) UHD Graphics 620 (KBL GT2)',
  'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU, D3D11)',
  'Intel Iris Pro OpenGL Engine',
];
const DISCRETE = [
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (AMD, AMD Radeon Pro 5500M OpenGL Engine, OpenGL 4.1)',
  GPU.renderer,
  'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)',
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
  '',
];
check('1871 on the UHD 630 uses Light only as the automatic desktop choice', () => {
  const choice = Object.freeze(dp.decide('weak'));
  const pc = { signals: { renderer: IGPUS[0] }, choice };
  assert.deepEqual(dp.arrivalChoice(pc, '1871', true), { ...choice, detail: 'light' });
  for (const year of ['1812', '1835', '1893', '1904', '1933']) {
    assert.equal(dp.arrivalChoice(pc, year, true), choice);
  }
  for (const renderer of [...IGPUS.slice(1), '', IGPUS[0].replace('630', '6300'), 'Mesa Intel UHD Graphics 630']) {
    assert.equal(dp.arrivalChoice({ ...pc, signals: { renderer } }, '1871', true), choice);
  }
  assert.equal(dp.arrivalChoice(pc, '1871', false), choice);
  assert.equal(dp.arrivalChoice({ ...pc, forced: 'weak' }, '1871', true), choice);
  const full = dp.decide('strong');
  assert.equal(dp.arrivalChoice({ ...pc, choice: full }, '1871', true), full);
  assert.equal(choice.detail, 'balanced', 'the cached profile stays unchanged');
  const visit = main.indexOf('device.choice = arrivalChoice(device, YEAR, weakDesktop);');
  assert.ok(visit > 0 && visit < main.indexOf('readDetailPreference() || device.choice.detail'),
    'saved choices override the visit default');
});

check('T-3537: an integrated GPU on a computer is weak whatever its benchmark; a phone is not moved', () => {
  for (const r of IGPUS) assert.ok(dp.sharesSystemMemory(r), `integrated: ${r}`);
  for (const r of DISCRETE) assert.ok(!dp.sharesSystemMemory(r), `not integrated: ${r}`);
  const uhd = { ...GPU, renderer: IGPUS[0], cores: 12, memoryGB: 8 };
  const fast = { fill: 3, verts: 0.3 }; // between the bounds: what the benchmark alone called standard
  const pc = dp.classify(uhd, fast);
  assert.equal(pc.cls, 'weak');
  assert.match(pc.why, /integrated graphics sharing the system's memory \(Intel\(R\) UHD Graphics 630\)/);
  assert.equal(dp.classify(uhd, fast, { touch: true }).cls, 'standard', 'a phone keeps Light whatever its class');
  assert.equal(dp.classify(uhd, fast, { forced: 'strong' }).cls, 'strong', '?device= still forces');
  const { score, grade } = dp.scoreProfile({ cls: pc.cls, signals: uhd, bench: fast });
  assert.ok(score < 40 && ['poor', 'low'].includes(grade.id), `the meter no longer promises Good: ${score} ${grade.id}`);
  assert.equal(dp.shortGpu(IGPUS[0]), 'Intel(R) UHD Graphics 630');
});
check("T-4132: a computer whose browser gives a page little room is weak whatever its graphics; a phone is not moved", () => {
  const room = { ...GPU, renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)', cores: 12, memoryGB: 8 };
  const fast = { fill: 9, verts: 0.9 }; // above the ceiling: strong on the benchmark alone
  assert.equal(dp.classify({ ...room, heapLimitMB: 4192, bitness: '64' }, fast).cls, 'strong');
  // Bill Tyre's Chrome, 2026-12-10: 1,120 MB for scripts.
  const bill = dp.classify({ ...room, heapLimitMB: 1120 }, fast);
  assert.equal(bill.cls, 'weak');
  assert.match(bill.why, /gives a page's scripts 1120 MB/);
  const bits32 = dp.classify({ ...room, heapLimitMB: 1120, bitness: '32' }, fast);
  assert.equal(bits32.cls, 'weak');
  assert.match(bits32.why, /a 32-bit browser/);
  assert.equal(dp.classify({ ...room, heapLimitMB: 1120 }, fast, { touch: true }).cls, 'strong', 'a phone is judged as a phone');
  assert.equal(dp.classify({ ...room, heapLimitMB: 1120 }, fast, { forced: 'standard' }).cls, 'standard', '?device= still forces');
  assert.equal(dp.classify({ ...room, heapLimitMB: null, bitness: '' }, fast).cls, 'strong', 'a browser that says nothing is not moved');
  assert.equal(dp.decide('weak').lowMemory, true, 'and so takes the memory diet');
});

await checkAsync('T-4132: the 32-bit edition of Chrome on 64-bit Windows is told by wow64, not bitness', async () => {
  const room = await import(pathToFileURL(path.join(web, 'js/browser-room.js')).href);
  // The owner's test PC, Chrome 159 32-bit, 2026-12-11: the system's bitness, the browser's wow64.
  assert.equal(room.wordSize({ bitness: '64', architecture: 'x86', wow64: true }), '32');
  assert.equal(room.wordSize({ bitness: '64', architecture: 'x86', wow64: false }), '64');
  assert.equal(room.wordSize({}), '');
});

await checkAsync('T-4132: a transcoder thread may grow its heap to 256 MB, not the 2 GB its module declares', async () => {
  const src = await readFile(path.join(web, 'js/ktx2.js'), 'utf8');
  const start = src.indexOf('export function capWasmMemory');
  const end = src.indexOf('\n}\n', start) + 3;
  const capWasmMemory = new Function(`${src.slice(start, end).replace('export ', '')}; return capWasmMemory;`)();
  const file = await readFile(path.join(web, 'vendor/three-0.185.1/addons/libs/basis/basis_transcoder.wasm'));
  const bin = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const capped = capWasmMemory(bin, 256);
  assert.notEqual(capped, bin, 'the vendored transcoder still declares a larger ceiling');
  assert.equal(capped.byteLength, bin.byteLength, 'rewritten in place');
  const mod = await WebAssembly.compile(capped);
  const imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ??= {})[i.name] = () => 0;
  const { exports } = await WebAssembly.instantiate(mod, imports);
  const mem = Object.values(exports).find((e) => e instanceof WebAssembly.Memory);
  mem.grow(256 * 16 - mem.buffer.byteLength / 65536);
  assert.throws(() => mem.grow(1), RangeError, 'past 256 MB is refused');
  assert.equal(capWasmMemory(bin, 4096), bin, 'a ceiling above the declared one leaves the module alone');
  assert.equal(capWasmMemory(new ArrayBuffer(4), 256).byteLength, 4, 'not a module: unchanged');
});

check('T-3537: a weak computer boots Balanced, blurrier, with the phone memory diet; a standard one keeps Full without it', () => {
  const weak = dp.decide('weak', { touch: false, cores: 12 });
  assert.equal(weak.detail, 'balanced', 'people, horses and carriages stay (owner, 2026-11-10)');
  assert.equal(weak.sharpness, 1);
  assert.equal(weak.textures, 'light');
  assert.equal(weak.lowMemory, true);
  assert.equal(dp.decide('standard', { touch: false }).lowMemory, false);
  assert.equal(dp.decide('strong', { touch: false }).lowMemory, false);
  for (const cls of dp.DEVICE_CLASSES) assert.equal(dp.decide(cls, { touch: true }).lowMemory, true);
  assert.match(main, /const lowMem = coarse \|\| !!device\.choice\?\.lowMemory \|\| !!crashGuard\.state\.stepdown;/);
  assert.ok(!/lowSpec: coarse/.test(main), 'every layer builds lowSpec from lowMem, not the touch screen');
  assert.ok(!/if \(coarse\) releaseAfterUpload/.test(main), 'upload-release follows lowMem');
  assert.match(main, /encodedImagesAsBlobs: lowMem,/);
  assert.match(meter, /sharesSystemMemory\(s\.renderer\) \? 'shared memory'/);
});
check('the cache is keyed by renderer and build, and a stale key is a miss', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const key = dp.cacheKey(GPU.renderer, 'v900');
  storage.setItem(dp.PROFILE_KEY, JSON.stringify({ key, cls: 'strong', choice: {} }));
  assert.equal(dp.readCached(storage, key)?.cls, 'strong');
  assert.equal(dp.readCached(storage, dp.cacheKey(GPU.renderer, 'v901')), null);
  assert.equal(dp.readCached(storage, dp.cacheKey('another GPU', 'v900')), null);
  assert.equal(dp.readCached(storage, null)?.cls, 'strong', 'the forecast peeks without a key');
  storage.setItem(dp.PROFILE_KEY, '{not json');
  assert.equal(dp.readCached(storage, key), null);
});
await checkAsync('T-4821: a returned context alone cannot pass the picker check', async () => {
  let lost = true, released = 0;
  const gl = {
    getShaderPrecisionFormat: () => lost ? null : { precision: 23 },
    isContextLost: () => false,
    getExtension: name => name === 'WEBGL_lose_context' ? { loseContext: () => released++ } : null,
    getSupportedExtensions: () => [], RENDERER: 1, getParameter: k => k === 1 ? 'SwiftShader' : null,
  };
  const opts = { verifyDrawing: true, doc: { createElement: () => ({ getContext: () => gl }) },
    nav: { hardwareConcurrency: 4 }, win: {}, storage: null };
  const failed = await dp.profileDevice(opts);
  assert.equal(failed.signals.precision, false);
  assert.equal(failed.signals.webgl2, false);
  assert.equal(failed.bench, null);
  lost = false;
  const recovered = await dp.profileDevice(opts);
  assert.equal(recovered.signals.webgl2, true);
  assert.equal(recovered.cached, false);
  assert.equal(released, 2);
});
await checkAsync('only a repeat in the same document and build can skip opening a WebGL context', async () => {
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let probes = 0;
  const documentFor = renderer => ({ createElement() {
    probes++;
    return { getContext: () => ({ getExtension: () => null, getSupportedExtensions: () => [],
      RENDERER: 1, getParameter: k => k === 1 ? renderer : null }) };
  } });
  const opts = { build: 'first', doc: documentFor('SwiftShader'), storage, nav: {}, win: {} };
  await dp.profileDevice(opts);
  assert.equal((await dp.profileDevice(opts)).cached, true);
  assert.equal(probes, 1);
  assert.equal((await dp.profileDevice({ ...opts, doc: documentFor('SwiftShader 2') })).cached, false);
  assert.equal(probes, 2);
  opts.build = 'second';
  await dp.profileDevice(opts);
  assert.equal(probes, 3);
  store.clear();
  assert.equal((await dp.profileDevice(opts)).cached, false);
  assert.equal(probes, 4);
  assert.equal((await dp.profileDevice({ ...opts, search: '?device=strong' })).forced, 'strong');
  assert.equal(probes, 5);
});
await checkAsync('with no WebGL2 at all the profile says so, is weak, and never throws', async () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const doc = { createElement: () => ({ getContext: () => null }) };
  const p = await dp.profileDevice({ touch: false, build: 'b', storage, doc, nav: { hardwareConcurrency: 8 }, win: {} });
  assert.equal(p.cls, 'weak');
  assert.equal(p.choice.detail, 'balanced');
  assert.equal(p.cached, false);
  const again = await dp.profileDevice({ touch: false, build: 'b', storage, doc, nav: { hardwareConcurrency: 8 }, win: {} });
  assert.equal(again.cached, true, 'a repeat visit reads the cache');
  const forced = await dp.profileDevice({ touch: false, build: 'b', storage: null, doc, nav: {}, win: {}, search: '?device=strong' });
  assert.equal(forced.cls, 'strong');
  assert.equal(forced.forced, 'strong');
  const broken = await dp.profileDevice({ doc: { createElement: () => { throw new Error('no canvas'); } }, nav: {}, win: {} });
  assert.ok(dp.DEVICE_CLASSES.includes(broken.cls));
});
check('Settings says the class and what it chose', () => {
  const p = { cls: 'strong', touch: false, choice: dp.decide('strong', { touch: false }) };
  assert.equal(dp.describeProfile(p), 'Your device: strong computer, chosen Full detail at High sharpness.');
  const q = { cls: 'weak', touch: true, choice: dp.decide('weak', { touch: true }) };
  assert.equal(dp.describeProfile(q), 'Your device: modest phone or tablet, chosen Light detail at Low sharpness.');
  assert.match(html, /<p class="legend-note" id="device-line" hidden><\/p>/);
  assert.match(hud, /describeProfile\(device\)/);
});
check('a stored choice is read before the profile, so the visitor keeps the last word', () => {
  assert.match(main, /let detailLevel = crashBoot\.lowered\.detail \? crashBoot\.detail : \(readDetailPreference\(\) \|\| device\.choice\.detail\);/,
    "T-2547's step-down, then the stored choice, then the profile");
  assert.match(main, /resolveSharpness\(readQualityPreference\(\), coarse, qualityGuess\)/);
  assert.match(main, /crashGuard\.boot\(\{\s*detail: readDetailPreference\(\) \|\| bootGuess\?\.detail/,
    'the crash guard steps down from the cached profile, not the platform default');
  assert.match(main, /const qualityGuess = device\.choice\.sharpness;/);
  assert.match(main, /resolveSharpness\(hud\.settings\.quality, coarse, qualityGuess\)/);
  for (const q of SHARPNESS_STOPS) assert.equal(resolveSharpness(q, false, 2), q);
  assert.equal(resolveSharpness('', false, 2), 2);
  assert.equal(resolveSharpness('', true), 1);
  // The profile is read before the scene: the first await of boot() that fetches.
  assert.ok(main.indexOf('await profileDevice(') < main.indexOf('await loadScene('), 'profile before the scene fetch');
});

// T-2901: the front door's device meter scores the same profile, inside its class's band.
// T-3798: the meter lives on the classic console (/4d/console/); the launch page has its own check.
const portalHtml = await readFile(path.join(web, 'portal/console.html'), 'utf8');
const launchJs = await readFile(path.join(web, 'portal/launch.js'), 'utf8');
check('the meter score stays inside the band of the class the town boots on', () => {
  const band = { weak: [8, 39], standard: [40, 79], strong: [76, 99] };
  for (const cls of dp.DEVICE_CLASSES) {
    for (const fill of [0.05, 0.6, 2, 4, 40]) {
      for (const verts of [0.005, 0.05, 0.2, 0.4, 4]) {
        for (const signals of [GPU, { ...GPU, cores: 2, memoryGB: 2 }, { webgl2: true }]) {
          const { score, grade } = dp.scoreProfile({ cls, signals, bench: { fill, verts } });
          assert.ok(score >= band[cls][0] && score <= band[cls][1], `${cls} ${fill}/${verts} scored ${score}`);
          assert.equal(grade, dp.gradeOf(score));
        }
      }
    }
  }
});
check('a strong desktop reads near peak, a weak phone low, a software rasteriser on its resources', () => {
  const strong = dp.scoreProfile({ cls: 'strong', signals: { ...GPU, cores: 12 }, bench: { fill: 20, verts: 2 } });
  assert.ok(strong.score >= 95 && strong.grade.id === 'peak' && strong.basis === 'measured', JSON.stringify(strong));
  const weak = dp.scoreProfile({ cls: 'weak', signals: { webgl2: true, cores: 4, memoryGB: 2 }, bench: { fill: 0.4, verts: 0.03 } });
  assert.ok(weak.score >= 20 && weak.score < 40 && weak.grade.id === 'low', JSON.stringify(weak));
  const soft = dp.scoreProfile({ cls: 'standard', signals: { renderer: 'SwiftShader', cores: 4 }, bench: null });
  assert.equal(soft.basis, 'resources');
  assert.equal(dp.scoreProfile({ cls: 'weak', signals: {}, bench: null }).score, 24, 'no reading at all: the middle of its band');
  assert.deepEqual(dp.GRADES.map(g => g.id), ['poor', 'low', 'fair', 'good', 'peak']);
  assert.equal(dp.gradeOf(79.9).id, 'good'); assert.equal(dp.gradeOf(80).id, 'peak'); assert.equal(dp.gradeOf(0).id, 'poor');
});
check('the front door measures with the town\'s profile and never writes the town\'s cache', () => {
  assert.match(meter, /import \{[^}]*profileDevice[^}]*scoreProfile[^}]*\} from '\.\.\/js\/device-profile\.js'/);
  assert.match(meter, /profileDevice\(\{ touch, storage: null,/);
  assert.match(portalHtml, /<script type="module" src="\.\.\/walk\/portal\/device-meter\.js"><\/script>/);
  // T-3798: the launch page's System check reads the same profile and never writes the cache either.
  assert.match(launchJs, /import\('\.\.\/js\/device-profile\.js'\)/);
  assert.match(launchJs, /profileDevice\(\{ touch, storage: null,/);
  assert.match(launchJs, /scoreProfile\(profile\)/);
  assert.equal((portalHtml.match(/<i style="--i:\d+"><\/i>/g) || []).length, 20, 'twenty segments, four per grade');
});

// T-3539: the loading screen carries the meter, with why it reads so and what is drawn.
const ad = await import(pathToFileURL(path.join(web, 'js/arrival-device.js')).href);
check('T-3539: the loading screen\'s panel names the shared memory and what a weak computer draws', () => {
  const inspiron = { cls: 'weak', touch: false, why: 'integrated graphics sharing the system\'s memory (Intel(R) UHD Graphics 630)',
    signals: { webgl2: true, renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC5) Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, memoryGB: 8 },
    bench: { fill: 6, verts: 0.6 }, choice: dp.decide('weak', { touch: false }) };
  const st = ad.arrivalDeviceStatus({ profile: inspiron, detail: 'balanced', sharpness: 1, lowMemory: true });
  assert.ok(st.score < 40 && st.score === dp.scoreProfile(inspiron).score, 'the Observatory\'s own number, in the weak band');
  assert.deepEqual(st.assess, ['Intel UHD Graphics 630', 'shared memory', '8+ GB', '12 cores']);
  assert.deepEqual(st.setup, ['Balanced detail', 'every street, building, person and carriage', 'resolution low',
    'plants thinned', 'textures softer', 'memory saver on']);
  const strong = { cls: 'strong', touch: false, signals: { ...GPU, cores: 12 }, bench: { fill: 20, verts: 2 }, choice: dp.decide('strong', { touch: false }) };
  assert.deepEqual(ad.arrivalDeviceStatus({ profile: strong, detail: 'full', sharpness: 2 }).setup,
    ['Full detail', 'every street, building, person and carriage', 'resolution high']);
  const phone = { cls: 'standard', touch: true, signals: { renderer: 'Apple GPU', cores: 6 }, bench: null, choice: dp.decide('standard', { touch: true }) };
  const ph = ad.arrivalDeviceStatus({ profile: phone, detail: 'light', sharpness: 1, lowMemory: true });
  assert.ok(!ph.assess.includes('shared memory'), 'a phone is not flagged');
  assert.ok(ph.setup.includes('every street, building, person and carriage'), 'T-3542: Light keeps people, horses and carriages');
  assert.ok(ph.setup.includes('plants thinned further, carriages drawn nearer'), 'Light says what it eases, by name');
  assert.ok(ad.arrivalDeviceStatus({ profile: strong, detail: 'full', sharpness: 1.5, chosen: true }).setup.includes('your settings'));
  assert.ok(ad.arrivalDeviceStatus({ profile: strong, detail: 'balanced', sharpness: 1, steppedDown: true, chosen: true })
    .setup.at(-1).startsWith('eased after'), 'the step-down outranks "your settings"');
  assert.equal(ad.arrivalDeviceStatus({ profile: strong, detail: 'balanced', sharpness: 2, chosen: true, keptAfter: 'full' }).setup.at(-1),
    'stepped down: Full detail did not load last time', 'T-3542: a level kept after a failed switch is said, not passed off as a choice');
  for (const words of [st, ph].flatMap(x => [...x.assess, ...x.setup])) assert.doesNotMatch(words, /fail|poor|cannot|crash|error/i, 'never negative');
});
check('T-3539: every year\'s loading screen mounts the panel, painted from the boot\'s settings in force', () => {
  assert.match(html, /<div id="arrival-device" class="arrival-device" data-state="reading"/);
  assert.equal((html.match(/<span class="arrival-device-bar">((?:<i><\/i>)+)<\/span>/)?.[1].match(/<i>/g) || []).length, 20, 'twenty segments, as the Observatory');
  assert.match(main, /paintArrivalDevice\(document\.getElementById\('arrival-device'\), \{\s*profile: device, detail: detailLevel, sharpness: bootQuality, lowMemory: lowMem,/);
});

check('T-3545: the season re-grow a Scene detail switch chains on is always a promise', () => {
  // 1904's woods are the empty layer (no setSeason), so a sync seasonPlants returned undefined
  // and `.then` threw halfway through the switch's commit outside summer: a frozen town.
  assert.match(main, /let seasonPlants = async \(\) => null;/);
  assert.match(main, /\n  seasonPlants = async \(s, checkpoint = townCheckpoint\) => \{/);
});

console.log(`check_device_profile: ${checks.length} checks passed`);
for (const c of checks) console.log(`  ok  ${c}`);
