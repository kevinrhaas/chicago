#!/usr/bin/env node
// T-2826: the black box's record, without a browser — what a page leaves, which
// records the next page shows, and the line it shows.
import assert from 'node:assert/strict';
import { createBlackbox, wasCut, summary, report, BLACKBOX_KEY, SAMPLE_MS, STALE_MS } from '../renderers/web/js/blackbox.js';
import { residentEstimate, createResidentWalk } from '../renderers/web/js/resident-estimate.js';

const store = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m };
};
let clock = 5_000_000;
const now = () => clock;
const sample = () => ({ calls: 236, tris: 907703, geo: 410, tex: 61, w: 390, h: 844, ratio: 1, at: '1352,-3236' });

// Every step is written as it lands, and the record keeps only the last `max`.
{
  const ls = store();
  const box = createBlackbox({ year: '1904', store: ls, now, max: 5, sample });
  assert.equal(box.previous, null, 'a first page finds no record');
  for (let i = 0; i < 8; i += 1) { clock += 10; box.log('pick', { meshes: i, batches: 1 }); }
  const kept = JSON.parse(ls.getItem(BLACKBOX_KEY));
  assert.equal(kept.entries.length, 5);
  assert.equal(kept.entries.at(-1).meshes, 7, 'the newest step is on disk at once');
}

// The renderer is read at most every SAMPLE_MS, and only the latest reading is kept.
{
  const ls = store();
  let reads = 0;
  const box = createBlackbox({ year: '1904', store: ls, now, sample: () => { reads += 1; return sample(); } });
  box.tick(); box.tick(); clock += SAMPLE_MS - 1; box.tick();
  assert.equal(reads, 1);
  clock += 1; box.tick();
  assert.equal(reads, 2);
  assert.equal(JSON.parse(ls.getItem(BLACKBOX_KEY)).last.tris, 907703);
}

// A page that left cleanly is not shown; one cut off, or one that lost its context, is.
{
  const ls = store();
  const a = createBlackbox({ year: '1904', store: ls, now, sample });
  a.log('ready'); a.end('left');
  assert.equal(wasCut(createBlackbox({ year: '1904', store: ls, now, sample }).previous, clock), false,
    'a clean exit says nothing');

  const ls2 = store();
  const b = createBlackbox({ year: '1904', store: ls2, now, sample });
  clock += 1000; b.log('ready'); clock += 3000; b.tick(); clock += 500; b.log('tap', { to: 'point' });
  clock += 40; b.log('pick', { meshes: 2, batches: 6 });
  // …and the page dies here, mid-pick: no end, no pagehide.
  const prev = createBlackbox({ year: '1904', store: ls2, now, sample }).previous;
  assert.equal(wasCut(prev, clock), true, 'a page that stopped mid-step is shown');
  const line = summary(prev);
  assert.match(line, /^Page stopped/);
  assert.match(line, /pick meshes=2 batches=6 \(0 ms before\)/);
  assert.match(line, /tap to=point \(40 ms before\)/);
  assert.match(line, /236 draws, 908k triangles, 61 textures, 410 geometries, 390×844 at 1×/);
  assert.equal(JSON.parse(report(prev)).entries.length, prev.entries.length, 'Copy carries the whole record');

  const ls3 = store();
  const c = createBlackbox({ year: '1904', store: ls3, now, sample });
  c.log('ready'); clock += 200; c.log('nav', { level: 1, app: 'home' }); clock += 900; c.log('lost'); c.end('left');
  const lostPrev = createBlackbox({ year: '1904', store: ls3, now, sample }).previous;
  assert.equal(wasCut(lostPrev, clock), true, 'a lost context is shown even though the page then reloaded cleanly');
  assert.match(summary(lostPrev), /^Display reset .*nav app=home level=1 \(900 ms before\)/);

  assert.equal(wasCut(lostPrev, clock + STALE_MS + 60_000), false, 'an old record is not shown');
}

// T-4808: a logger timestamp is a lower bound, independent of the wall
// clock since the previous page's Depart. A later sample can be the last record.
{
  const boot = { entries: [{ t: 659, k: 'flat', to: 'first' }] };
  assert.match(summary(boot), /^Page stopped\. Last record 659 ms into the visit/);
  const ride = { entries: [{ t: 46648, k: 'ready' }, { t: 768865, k: 'nav', level: 1, app: 'inspect' }],
    last: { t: 766486 } };
  assert.match(summary(ride), /Last record 768.9 s .*nav app=inspect level=1 \(0 ms before\)/);
  const stopped = { ...ride, build: 'DEV PREVIEW · dev@12568634c · Dec 29, 2026, 5:12 PM CT' };
  const oldPage = createBlackbox({ year: '1933', build: 'dev@abcdef123',
    store: { getItem: () => JSON.stringify(stopped), setItem() {} } }).previous;
  assert.match(summary(oldPage), /Build dev@12568634c\./);
  assert.doesNotMatch(summary(oldPage), /dev@abcdef123/);
  const panel = { entries: [{ t: 851900, k: 'nav', app: 'confidence', level: 1 }] };
  assert.match(summary(panel), /Last record 851.9 s .*nav app=confidence level=1/);
  assert.doesNotMatch(summary(panel), /xray|confidence-request/i);
  ride.last.t = 769365;
  assert.match(summary(ride), /Last record 769.4 s .*nav app=inspect level=1 \(500 ms before\)/);
}

// A page put in the background and discarded later was not cut off doing anything.
{
  const ls = store();
  const box = createBlackbox({ year: '1904', store: ls, now, sample });
  box.log('ready'); box.log('hidden');
  assert.equal(wasCut(createBlackbox({ year: '1904', store: ls, now, sample }).previous, clock), false);
}

// A store that refuses writes never throws into the page.
{
  const refusing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  const box = createBlackbox({ year: '1904', store: refusing, now, sample });
  box.log('tap'); box.tick(); box.end();
  assert.equal(box.previous, null);
}

// T-2828: the last read carries the bytes behind its counts, and an older record without them still reads.
{
  const withBytes = { entries: [{ t: 0, k: 'boot' }, { t: 10, k: 'pick', meshes: 0, batches: 183 }], last: {
    calls: 103, tris: 549763, geo: 291, tex: 741, texMB: 98, geoMB: 101, w: 375, h: 636, ratio: 1 } };
  assert.match(summary(withBytes), /741 textures \(98 MB\), 291 geometries \(101 MB\), 375×636 at 1×/);
  assert.match(summary({ ...withBytes, last: { ...withBytes.last, progs: 210 } }), /210 programs/);
  assert.doesNotMatch(summary(withBytes), /programs/);
  assert.doesNotMatch(summary({ ...withBytes, last: { ...withBytes.last, texMB: undefined, geoMB: undefined } }), /MB/);

  // The estimate it is read from: once per source and per array, uploaded textures only,
  // a released array at the bytes it recorded, a released KTX2 at the bytes residency kept.
  const uploaded = new Set();
  const renderer = { properties: { get: (t) => (uploaded.has(t) ? { __webglTexture: {} } : {}) } };
  const src = {};
  const img = { isTexture: true, source: src, image: { width: 256, height: 256 }, generateMipmaps: true };
  const clone = { ...img };
  const ktx = { isTexture: true, isCompressedTexture: true, source: {}, mipmaps: [{ data: new Uint8Array(0) }],
    userData: { releasedBytes: 1398096 } };
  const never = { isTexture: true, source: {}, image: { width: 4096, height: 4096 } };
  uploaded.add(img); uploaded.add(clone); uploaded.add(ktx);
  const pos = { array: new Float32Array(300) };
  const gone = { array: null, userData: { uploadBytes: 1200 } };
  const objects = [
    { geometry: { attributes: { position: pos, normal: gone }, index: null }, material: { map: img, normalMap: ktx } },
    { geometry: { attributes: { position: pos }, index: null }, material: [{ map: clone }, { map: never }] },
  ];
  const est = residentEstimate({ traverse: (fn) => objects.forEach(fn) }, renderer);
  assert.equal(est.geometry, 1200 + 1200, 'a shared array once, a released one at its recorded bytes');
  assert.equal(est.textures, Math.round(256 * 256 * 4 * 4 / 3) + 1398096, 'a shared source once; never uploaded, nothing');

  // T-3639: walked a slice at a time, the same bytes; between walks, nothing is visited.
  const tree = { children: objects.map((o) => ({ ...o, children: [] })) };
  for (let i = 0; i < 200; i++) tree.children.push({ children: [{ children: [] }] });
  tree.traverse = (fn) => { const go = (o) => { fn(o); for (const c of o.children) go(c); }; go(tree); };
  const whole = residentEstimate(tree, renderer);
  let t = 0, visited = 0;
  const counting = { ...renderer };
  const walk = createResidentWalk(tree, counting, { budgetMs: 1, everyMs: 3000, now: () => { visited++; return (t += 0.25); } });
  let steps = 0;
  while (walk.walks === 0 && steps < 100) { walk.step(); steps++; }
  assert.ok(steps > 1, `a walk is spread over frames (${steps} steps for ${tree.children.length * 2 + 1} objects)`);
  assert.deepEqual(walk.last, whole, 'the sliced walk counts what the whole walk counts');
  const reads = visited; walk.step();
  assert.equal(visited - reads, 1, 'between walks a frame reads the clock once and visits nothing');
  t += 3000; walk.step();
  assert.equal(walk.walks, 1, 'the next walk starts after everyMs and is again spread');
  while (walk.walks === 1) walk.step();
  assert.deepEqual(walk.last, whole);
}

console.log('ok  the black box keeps the page\'s last steps, shows a cut-off page\'s, and never throws (T-2826), with its bytes (T-2828)');
