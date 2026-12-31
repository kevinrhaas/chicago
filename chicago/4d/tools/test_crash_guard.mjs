#!/usr/bin/env node
// T-2547: the crash guard's policy, without a browser. The smoke (part 6, 390x780)
// drives the same module in the real app: a stale marker, and two lost contexts.
import assert from 'node:assert/strict';
import {
  createCrashGuard, markVisitTransfer, releaseOnDeparture, retireSceneBuffers, stepDown, MARKER_KEY, STEPDOWN_KEY, RELOADS_KEY, BEAT_STALE_MS, BOOT_RESTORE_MS, NOTICE,
} from '../renderers/web/js/crash-guard.js';
import { readFileSync, readdirSync } from 'node:fs';
import { releaseShadersOnDelete } from '../renderers/web/js/shader-release.js';
import { useFirstVertex } from '../renderers/web/js/provoking-vertex.js';

// An abandoned loading page and a finished visit share this lifecycle.
// Simulate capture before the app's normal loss and recovery handlers.
for (const state of ['live', 'lost', 'unsupported']) {
  const win = new EventTarget(), calls = [];
  const canvas = new EventTarget();
  const gl = {
    isContextLost: () => state === 'lost',
    getExtension: name => name === 'WEBGL_lose_context' && state !== 'unsupported' && {
      loseContext() { calls.push('release'); canvas.dispatchEvent(new Event('webglcontextlost')); },
    },
  };
  releaseOnDeparture(win, { domElement: canvas, getContext: () => gl,
    setAnimationLoop: v => calls.push(v), dispose: () => calls.push('dispose') });
  canvas.addEventListener('webglcontextlost', () => calls.push('recover'));
  win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  assert.deepEqual(calls, [], 'Back can resume a cached walk');
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(calls, state === 'live' ? [null, 'dispose', 'release'] : [null, 'dispose']);
}

// T-4808. A cached return after a completed jump needs a fresh renderer.
// Simply hiding the app, or restoring a different tab, must not retire it.
{
  const win = new EventTarget(), canvas = new EventTarget(), calls = [];
  win.location = { reload: () => calls.push('back') };
  const gl = { isContextLost: () => false, getExtension: () => ({
    loseContext() { calls.push('release'); canvas.dispatchEvent(new Event('webglcontextlost')); },
  }) };
  releaseOnDeparture(win, { domElement: canvas, getContext: () => gl,
    setAnimationLoop: v => calls.push(v), dispose: () => calls.push('dispose') }, () => calls.push('retire'));
  canvas.addEventListener('webglcontextlost', () => calls.push('recover'));
  const cached = type => win.dispatchEvent(Object.assign(new Event(type), { persisted: true }));
  markVisitTransfer(new EventTarget());
  cached('pagehide');
  cached('pageshow');
  markVisitTransfer(win);
  win.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(calls, []);
  cached('pagehide');
  assert.deepEqual(calls, [null, 'dispose', 'release', 'retire']);
  cached('pageshow');
  cached('pageshow');
  assert.deepEqual(calls, [null, 'dispose', 'release', 'retire', 'back']);
}

// A normal (uncached) departure also retires the confirmed source, once,
// even when there is no working GL context left. A plain exit does not.
for (const confirmed of [false, true]) {
  const win = new EventTarget(), retired = [];
  releaseOnDeparture(win, { domElement: new EventTarget(), setAnimationLoop() {},
    dispose() {}, getContext: () => ({ isContextLost: () => true }) }, () => retired.push(1));
  if (confirmed) markVisitTransfer(win);
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('pagehide'));
  assert.equal(retired.length, Number(confirmed));
}

{
  const [position, index, interleaved, instance, image, mip] =
    Array.from({ length: 6 }, () => new Uint8Array(8192));
  const small = new Uint8Array(16);
  const pinned = new Uint8Array(new WebAssembly.Memory({ initial: 1 }).buffer);
  const material = { map: { isTexture: true, image: { data: image }, mipmaps: [{ data: mip }] } };
  const mesh = { geometry: { index: { array: index }, attributes: {
    position: { array: position }, shared: { array: position.subarray(8) },
    colour: { isInterleavedBufferAttribute: true, data: { array: interleaved } },
    small: { array: small }, pinned: { array: pinned } } },
    instanceMatrix: { array: instance }, material: [material, material] };
  retireSceneBuffers(undefined);
  retireSceneBuffers({ traverse(visit) { visit({}); visit(mesh); visit(mesh); } });
  for (const view of [position, index, interleaved, instance, image, mip]) {
    assert.equal(view.byteLength, ArrayBuffer.prototype.transfer ? 0 : 8192);
  }
  assert.equal(small.byteLength, 16);
  assert.equal(pinned.byteLength, 65536);
}

const ORDER = ['full', 'balanced', 'light'];
const store = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m };
};
const tab = (local = store()) => ({ session: store(), local, win: new EventTarget() });
let clock = 1_000_000;
const guard = (t, extra = {}) => createCrashGuard({ year: '1835', order: ORDER, ...t, now: () => clock, doc: null, ...extra });
const hide = t => t.win.dispatchEvent(new Event('pagehide'));

// The ladder: one tier down, Sharpness Low, never below light.
assert.deepEqual(stepDown({ detail: 'full', quality: 1.5 }, ORDER), { detail: 'balanced', quality: 1, lowered: true });
assert.deepEqual(stepDown({ detail: 'balanced', quality: 2 }, ORDER), { detail: 'light', quality: 1, lowered: true });
assert.deepEqual(stepDown({ detail: 'light', quality: 1.5 }, ORDER), { detail: 'light', quality: 1, lowered: true });
assert.deepEqual(stepDown({ detail: 'light', quality: 1 }, ORDER), { detail: 'light', quality: 1, lowered: false });

// A clean boot: no marker found, nothing lowered, no notice; a clean pagehide clears it.
{
  const t = tab();
  const g = guard(t);
  const b = g.boot({ detail: 'full', quality: 1.5 });
  assert.deepEqual([b.detail, b.quality, b.lowered.detail, b.lowered.quality], ['full', 1.5, false, false]);
  assert.equal(g.state.found, null);
  assert.equal(g.state.notice, null);
  assert.ok(t.session.getItem(MARKER_KEY) && t.local.getItem(MARKER_KEY), 'the marker is written at boot');
  hide(t);
  assert.equal(t.session.getItem(MARKER_KEY), null);
  assert.equal(t.local.getItem(MARKER_KEY), null);
  const again = guard(t).boot({ detail: 'full', quality: 1.5 });
  assert.equal(again.detail, 'full', 'a session that ended cleanly does not step the next one down');
  hide(t);
}

// A session that died: the next boot is one tier lower at Low, says so, and stays
// there at later boots until the visitor chooses in Settings.
{
  const t = tab();
  guard(t).boot({ detail: 'full', quality: 2 });   // ...and the tab is killed: no pagehide
  const g = guard(t);
  const b = g.boot({ detail: 'full', quality: 2 });
  assert.deepEqual([b.detail, b.quality, b.lowered.detail, b.lowered.quality], ['balanced', 1, true, true]);
  assert.equal(g.state.found.detail, 'full');
  assert.deepEqual(g.state.lowered, { why: 'memory', from: { detail: 'full', quality: 2 }, to: { detail: 'balanced', quality: 1 } });
  assert.equal(g.state.notice, NOTICE.memory);
  hide(t);
  const later = guard(t);
  assert.equal(later.boot({ detail: 'full', quality: 2 }).detail, 'balanced', 'the step-down holds after a clean session');
  assert.equal(later.state.notice, null, 'and is said once, not at every boot');
  later.chosen('detail');
  assert.deepEqual(JSON.parse(t.local.getItem(STEPDOWN_KEY)).detail, undefined, 'a detail chosen after it wins');
  later.chosen('quality');
  assert.equal(t.local.getItem(STEPDOWN_KEY), null, 'and with both chosen the record is gone');
  hide(t);
  assert.equal(guard(t).boot({ detail: 'full', quality: 2 }).detail, 'full');
  hide(t);
}

// Two crashes walk the ladder down, and the floor is light.
{
  const t = tab();
  guard(t).boot({ detail: 'balanced', quality: 1.5 });
  assert.equal(guard(t).boot({ detail: 'balanced', quality: 1.5 }).detail, 'light');
  const g = guard(t);
  const b = g.boot({ detail: 'balanced', quality: 1.5 });
  assert.equal(b.detail, 'light');
  assert.equal(g.state.lowered, null, 'nothing below light, so nothing lowered');
  assert.equal(g.state.notice, null, 'and nothing said');
  hide(t);
}

// The local mirror alone (iOS lost session storage) is believed only once its
// heartbeat has gone stale — a second live tab is not a dead one.
{
  const local = store();
  const first = tab(local);
  guard(first).boot({ detail: 'full', quality: 1.5 });
  const second = tab(local);
  assert.equal(guard(second).boot({ detail: 'full', quality: 1.5 }).detail, 'full', 'a live sibling tab');
  hide(second);
  // ...and then iOS discards the first tab: its marker stays and its heartbeat stops.
  const discarded = tab(local);
  clock += BEAT_STALE_MS + 1;
  assert.equal(guard(discarded).boot({ detail: 'full', quality: 1.5 }).detail, 'balanced', 'a tab iOS discarded');
  hide(discarded);
}

// The context: lost twice in a session reloads ONCE, then lowers and leaves the
// reload to the visitor. A loss that needs no reload does not reload.
{
  const t = tab();
  let reloads = 0;
  const lose = c => { const e = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(e); return e.defaultPrevented; };
  const restore = c => c.dispatchEvent(new Event('webglcontextrestored'));

  const g1 = guard(t, { reload: () => { reloads += 1; hide(t); } });
  g1.boot({ detail: 'full', quality: 1.5 });
  const c1 = new EventTarget();
  g1.watchContext(c1, { needsReload: () => true });
  assert.equal(lose(c1), true, 'the loss is preventDefaulted so the context may come back');
  assert.equal(g1.state.notice, NOTICE.contextReset);
  restore(c1);
  assert.equal(reloads, 1);
  assert.equal(t.session.getItem(RELOADS_KEY), '1');

  const g2 = guard(t, { reload: () => { reloads += 1; } });
  const b2 = g2.boot({ detail: 'full', quality: 1.5 });
  assert.equal(b2.detail, 'balanced', 'an automatic reload uses one lighter tier');
  assert.equal(b2.quality, 1, 'an automatic reload uses Low sharpness');
  assert.equal(g2.state.found, null, 'our own reload is not a second crash');
  const c2 = new EventTarget();
  g2.watchContext(c2, { needsReload: () => true });
  lose(c2);
  restore(c2);
  assert.equal(reloads, 1, 'a second loss in the session does not reload by itself');
  assert.deepEqual(g2.state.lowered, { why: 'context', from: { detail: 'balanced', quality: 1 }, to: { detail: 'light', quality: 1 } });
  assert.equal(g2.state.notice, NOTICE.contextLowered('Light'));
  lose(c2); restore(c2);
  assert.equal(reloads, 1, 'nor a third');
  assert.equal(g2.state.lowered.to.detail, 'light', 'each further loss lowers the next boot one more tier');
  hide(t);
  assert.equal(guard(t).boot({ detail: 'full', quality: 1.5 }).detail, 'light', 'the next boot is the lowered tier');
  hide(t);

  const fresh = tab();
  let r = 0;
  const g3 = guard(fresh, { reload: () => { r += 1; } });
  g3.boot({ detail: 'light', quality: 1 });
  const c3 = new EventTarget();
  g3.watchContext(c3, { needsReload: () => false });
  lose(c3); restore(c3);
  assert.equal(r, 0, 'nothing was let go, so three restores on its own');
  assert.equal(g3.state.notice, null, 'and the card goes');
  lose(c3);
  assert.equal(g3.state.notice, NOTICE.contextFloor, 'at the floor there is nothing to lower; the card offers Reload');
  hide(fresh);
}

// The initial device guess can differ from the actual boot tier and the live tier.
{
  const t = tab();
  let reloads = 0;
  const g = guard(t, { reload: () => { reloads += 1; } });
  g.boot({ detail: 'full', quality: 1.5 });
  g.resolveGraphics({ detail: 'balanced', quality: 1 });
  assert.equal(JSON.parse(t.session.getItem(MARKER_KEY)).detail, 'balanced');
  const canvas = new EventTarget();
  g.watchContext(canvas, {
    needsReload: () => true,
    graphics: () => ({ detail: 'light', quality: 1 }),
    onReload: (tier) => assert.deepEqual(tier, { detail: 'light', quality: 1 }),
  });
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(reloads, 1);
  assert.equal(guard(t).boot({ detail: 'full', quality: 1.5 }).detail, 'light',
    'recovery never raises the detail above the current tier');
  hide(t);
}

// A GPU process can die without ever delivering a restore event. Drive the
// browser clock explicitly, including a late restore racing the timeout.
for (const outcome of ['timeout', 'restore', 'second loss', 'pagehide', 'live', 'no storage']) {
  const t = tab(), canvas = new EventTarget();
  let deadline = null, reloads = 0;
  t.win.setTimeout = (fn, ms) => {
    assert.equal(ms, BOOT_RESTORE_MS);
    deadline = fn;
    return 1;
  };
  t.win.clearTimeout = () => { deadline = null; };
  if (outcome === 'no storage') t.session = null;
  const g = guard(t, { reload: () => { reloads++; } });
  g.boot({ detail: 'balanced', quality: 1 });
  g.watchContext(canvas, { needsReload: () => false });
  const loss = () => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(deadline, null, 'a slow boot alone has no deadline');
  if (outcome === 'live') g.live();
  loss();
  if (outcome === 'live') {
    assert.equal(deadline, null, 'a running walk still waits for restoration');
  } else {
    assert.equal(typeof deadline, 'function');
    if (outcome === 'restore') restore();
    else if (outcome === 'second loss') loss();
    else if (outcome === 'pagehide') hide(t);
    else deadline();
    assert.equal(deadline, null, outcome);
  }
  restore();
  assert.equal(reloads, outcome === 'timeout' ? 1 : 0, outcome);
  if (outcome === 'timeout') {
    assert.equal(t.session.getItem(RELOADS_KEY), '1');
    assert.equal(t.session.getItem(MARKER_KEY), null);
    assert.equal(g.state.lowered.to.detail, 'light');
    loss();
    assert.equal(deadline, null);
    restore();
    assert.equal(reloads, 1);
  }
  if (outcome === 'no storage') assert.equal(g.state.reloads, 0);
  hide(t);
}

// Storage that refuses every call never throws out of the boot.
{
  const deny = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); }, removeItem() { throw Error('denied'); } };
  const t = { session: deny, local: deny, win: new EventTarget() };
  assert.equal(guard(t).boot({ detail: 'full', quality: 1.5 }).detail, 'full');
  hide(t);
}

// T-4820: a display interruption in a live trek can outlast the walk.
// The visitor can restart, or wait for a restore without losing the page.
for (const chooseReload of [false, true]) {
  const t = tab(), canvas = new EventTarget(), parts = new Map();
  const card = { setAttribute() {}, querySelector(key) {
    if (!parts.has(key)) parts.set(key, Object.assign(new EventTarget(), { dataset: {} }));
    return parts.get(key);
  } };
  let reloads = 0;
  const g = guard(t, { doc: { body: { append() {} }, createElement: () => card }, reload: () => reloads++ });
  g.boot({ detail: 'light', quality: 1 });
  g.watchContext(canvas, { needsReload: () => chooseReload });
  g.live();
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  const button = card.querySelector('.crash-notice-reload');
  assert.equal(button.hidden, false);
  assert.equal(g.state.notice, NOTICE.contextWaiting);
  assert.equal(reloads, 0, 'let the visitor decide while a walk is waiting');
  if (chooseReload) {
    button.dispatchEvent(new Event('click'));
    button.dispatchEvent(new Event('click'));
  }
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(reloads, chooseReload ? 1 : 0, 'a late restore cannot restart twice');
  if (!chooseReload) assert.equal(card.hidden, true);
  hide(t);
}

// T-4009: `flat` varyings are read from a triangle's first corner, where the context can be asked,
// so an iPhone does not rewrite the index list of every such draw (WebKit bug 268071).
{
  const asked = [];
  const ext = { FIRST_VERTEX_CONVENTION_WEBGL: 0x8E4D, provokingVertexWEBGL: (mode) => asked.push(mode) };
  assert.equal(useFirstVertex({ getExtension: (name) => (name === 'WEBGL_provoking_vertex' ? ext : null) }), 'first');
  assert.deepEqual(asked, [0x8E4D]);
  assert.equal(useFirstVertex({ getExtension: () => null }), 'last');
  const js = new URL('../renderers/web/js/', import.meta.url);
  const main = readFileSync(new URL('main.js', js), 'utf8');
  assert.equal((main.match(/useFirstVertex\(renderer\.getContext\(\)\)/g) ?? []).length, 2, 'asked at boot and after a restore');
  // The files whose `flat` values are known to be the same at all three corners. A new one is added
  // here only once its value is an instance's or a whole draw's, never a vertex's.
  const known = ['brick-bond.js', 'context.js', 'crowd.js', 'flora-gpu-carry.js', 'flora-gpu-far.js', 'flora-gpu-farshrub.js',
    'flora-gpu-forb.js', 'flora-gpu-mid.js', 'flora-gpu-near.js', 'gpu-pick.js', 'masonry-surfaces.js', 'night-lights.js', 'tree-cards.js'];
  const found = readdirSync(js).filter((f) => f.endsWith('.js')
    && /\bflat (?:varying|out|in) (?:(?:high|medium|low)p )?(?:u|i)?(?:vec[234]|int|float)\b/.test(readFileSync(new URL(f, js), 'utf8'))).sort();
  assert.deepEqual(found, known, 'files with a flat varying');
}

// T-4009: a phone's 1871 builds one set of drawing programs. The fire's lights stand in its scene,
// dark, from before the first compile, and the second set a computer links ahead is never asked for.
{
  const js = new URL('../renderers/web/js/', import.meta.url);
  const main = readFileSync(new URL('main.js', js), 'utf8'), fire = readFileSync(new URL('city-fire.js', js), 'utf8');
  const add = main.indexOf('scene3d.add(restingFireLights.rig)');
  assert.ok(add > 0 && add < main.indexOf('await compileInTurn('), 'in the scene before the boot compiles');
  assert.match(main, /if \(YEAR === '1871' && lowMem && params\.get\('firelights'\) !== '0'\) \{\n\s+restingFireLights = /, 'one rig on phones and low-memory desktops in 1871');
  assert.match(main, /if \(YEAR === '1871' && api\.programWarm\.active && !lowMem\) \{/, 'no second set on a phone');
  assert.match(main, /resting: restingFireLights \}\)/, 'the fire is handed the same lights');
  assert.doesNotMatch(fire, /new THREE\.(?:Point|Directional|Hemisphere)Light/, 'and makes none of its own beside them');
}

// T-4807: the phone's prelink overlaps building work, never the next
// layer's links. Only the later upload can read the walker's real position.
{
  const main = readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
  const order = [
    "roughSurfaceLighting.set(detailLevel === 'light')",
    'createConfidenceView({ prepareMaterial: roughSurfaceLighting.prepare })',
    'linkLayer(terrain.group)', 'await createBuildings(', 'await terrainLinks',
    'await settleOnGpu(buildings.group)', 'await settleOnGpu(terrain.group, terrainLinks)',
  ].map(x => main.indexOf(x));
  assert.ok(order.every((n, i) => n >= 0 && (!i || n > order[i - 1])), 'tier, link, batch, join, upload');
  assert.match(main, /terrainLinks = coarse && linkWidth > 0 && renderer.extensions.has\('KHR_parallel_shader_compile'\)/);
  assert.ok(main.includes('await (linked ?? linkLayer(layer))'), 'reuse the earlier links');
}

// T-4009: a phone's program lets go of its two shaders' source at the point three deletes them, and
// only then: emptied, detached, deleted, in that order. A shader never attached is only deleted.
{
  const calls = [];
  class GL { attachShader(p, s) { calls.push(['attach', p.id, s.id]); } deleteShader(s) { calls.push(['delete', s?.id]); }
    shaderSource(s, t) { calls.push(['source', s.id, t]); } detachShader(p, s) { calls.push(['detach', p.id, s.id]); } }
  const gl = new GL(), census = releaseShadersOnDelete(gl);
  const program = { id: 'p' }, v = { id: 'v' }, f = { id: 'f' }, loose = { id: 'loose' };
  gl.attachShader(program, v); gl.attachShader(program, f);
  assert.deepEqual(calls.splice(0), [['attach', 'p', 'v'], ['attach', 'p', 'f']]);
  gl.deleteShader(v); gl.deleteShader(f); gl.deleteShader(loose); gl.deleteShader(null);
  assert.deepEqual(calls, [['source', 'v', ''], ['detach', 'p', 'v'], ['delete', 'v'], ['source', 'f', ''], ['detach', 'p', 'f'],
    ['delete', 'f'], ['delete', 'loose'], ['delete', undefined]]);
  assert.equal(census.shaders, 2);
}

// T-4009: on a phone an idle worker is ended and the next job starts it again; one with a job in
// hand, or holding ground, is kept. Three pools: the jobs', the doors', the pictures'.
{
  const made = [];
  globalThis.Worker = class { constructor(url, o) { this.name = o?.name; this.live = true; made.push(this); }
    postMessage(m) { this.sent = m; } terminate() { this.live = false; }
    answer() { this.onmessage({ data: { id: this.sent.id, result: { ok: this.name } } }); } };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const live = () => made.filter((w) => w.live).length;
  const pool = await import('../renderers/web/js/jobs/pool.js');
  pool.limitJobWorkers(2); pool.restJobWorkers(20);
  const a = pool.runJob('any', {}), b = pool.runJob('any', {});
  assert.equal(live(), 2);
  made[0].answer(); await a; await wait(60);
  assert.deepEqual(made.map((w) => w.live), [false, true], 'the idle one ends, the busy one stays');
  made[1].answer(); await b; await wait(60);
  assert.equal(live(), 0); assert.equal(pool.jobsState.rested, 2);
  const c = pool.runJob('any', {}); assert.equal(live(), 1, 'one job starts one worker again');
  made.at(-1).answer(); assert.ok((await c).ok);
  const at = pool.holdOnWorker('holdGround', { key: 'g' }); made.at(-1).answer(); await wait(60);
  assert.equal(live(), 1, 'the one holding ground is kept');
  const d = pool.runJob('dropGround', { key: 'g' }, { worker: at }); made.at(-1).answer(); await d; await wait(60);
  assert.equal(live(), 0, 'until its ground is dropped');

  const doors = await import('../interiors/lib/entry-job.mjs');
  doors.restEntryWorker(20);
  const e = doors.prepareOffThread({}); made.at(-1).answer(); await e; await wait(60);
  assert.equal(live(), 0); assert.equal(doors.entryJobState.rested, 1);
  const f = doors.prepareOffThread({}); assert.equal(live(), 1); made.at(-1).answer(); await f; await wait(60);
  assert.equal(live(), 0);
  const last = pool.holdOnWorker('holdGround', { key: 'leaving' });
  made.at(-1).answer(); await wait(60);
  assert.ok(last != null && live() > 0);
  pool.retireJobWorkers();
  assert.equal(live(), 0, 'departure also stops a worker holding ground');
  delete globalThis.Worker;

  const js = new URL('../renderers/web/js/', import.meta.url);
  const main = readFileSync(new URL('main.js', js), 'utf8');
  assert.match(main, /const workerRest = lowMemWorkers && params\.get\('rest'\) !== '0' \? WORKER_REST_MS : null;/, 'phones only');
  assert.match(main, /restJobWorkers\(workerRest\)/); assert.match(main, /restAfter: workerRest/);
  assert.match(main, /restEntryWorker\?\.\(workerRest\);\s+api\.interiorEntry = /);
}

console.log('crash guard: marker, step-down, floor, sibling tab, context reloads once — ok');
