// SPDX-License-Identifier: GPL-3.0-or-later
// T-4292 (People H06): several nearby faces stay sharp on a capable computer, and a limited
// device keeps exactly its one page. These are cache-level proofs with real asynchronous
// deliveries; whether the faces LOOK sharp on a given GPU is a real-device check, not this.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/three.module.js', root).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
const { PhotoFacePages, PHOTO_FACE_BUDGET, PHOTO_FACE_CACHE, photoPageKey } = await import(new URL('renderers/web/js/photo-face-pages.js', root));

// The real page size: a 1024 px page with its mipmaps, as the pilot library declares it.
const library = JSON.parse(await fs.readFile(new URL('assets/humans/web/photo_faces/pilot/review.json', root)));
const BYTES = library.pages[0].textures.full.gpu_bytes_rgba8_mipmaps;
assert(BYTES > 0 && BYTES <= PHOTO_FACE_BUDGET.pageBytes, 'a library page fits the one-page budget');
assert(PHOTO_FACE_CACHE.pages * BYTES + PHOTO_FACE_CACHE.transitionPages * BYTES <= PHOTO_FACE_CACHE.bytes,
  'four resident pages and one in transition fit the capable cap together');
const page = (i, extra = '') => ({ url: `https://example.org/humans/web/photo_faces/pilot/page_${i}.jpg${extra}`, bytes: BYTES });
const settle = () => new Promise(resolve => setImmediate(resolve));
let passed = 0;
const pass = msg => { passed++; console.log(`  ok  ${msg}`); };

/** A cache whose loads the test delivers by hand; textures are tracked so each is let go exactly once. */
function harness({ capable = false, fail = () => false } = {}) {
  const h = { deliveries: [], live: new Set(), loads: 0, peak: 0, now: 0, revived: 0, byUrl: new Map() };
  h.cache = new PhotoFacePages({ schedule: null, now: () => h.now, capable,
    load: p => { h.loads++; h.byUrl.set(p.url, (h.byUrl.get(p.url) ?? 0) + 1);
      return new Promise((resolve, reject) => h.deliveries.push({ page: p, resolve, reject })); },
    dispose: t => { assert(h.live.delete(t), 'a page is released exactly once'); t.image = null; },
    alive: t => !!t.image, revive: () => { h.revived++; } });
  h.deliver = async () => {
    await Promise.resolve(); await Promise.resolve();
    const d = h.deliveries.shift(); assert(d, 'a load is in flight');
    if (fail(d.page)) d.reject(Error('offline'));
    else { const t = { url: d.page.url, image: {} }; h.live.add(t); h.peak = Math.max(h.peak, h.live.size); d.resolve(t); }
    await settle();
  };
  h.drain = async () => { for (let n = 0; n < 16; n++) { await Promise.resolve(); await Promise.resolve(); if (!h.deliveries.length) break; await h.deliver(); } };
  /** One frame: every visible head asks for its page; the frame's requests flush together. */
  h.frame = heads => { for (const [p, d, o] of heads) h.cache.demand(p, d, o); h.cache.flush(); };
  h.budget = () => { const s = h.cache.stats(); assert(s.residentBytes + s.pendingBytes <= s.byteLimit, 'resident and pending bytes stay under the cap together');
    assert(s.residentPages + s.pendingPages <= s.pageLimit + s.transitionPages); return s; };
  return h;
}

// 1. Four identities from four pages, 1-5 m, twenty nearest-person swaps on a capable computer.
{
  const h = harness({ capable: true });
  const people = [0, 1, 2, 3].map(i => page(i));
  const at = [1, 2.2, 3.4, 4.8];
  // A page holds sixteen faces: a fifth and sixth wearer of page 0 add no request.
  const crowd = swap => [...people.map((p, k) => [p, at[(k + swap) % 4]]), [page(0), 4.9], [page(0), 5]];
  for (let n = 0; n < 6 && h.cache.stats().residentPages < 4; n++) { h.frame(crowd(0)); h.budget(); await h.drain(); }
  let s = h.budget();
  assert.equal(s.residentPages, 4, 'all four pages are resident after warm-up');
  assert.equal(h.loads, 4, 'warm-up loads each page once');
  const warm = { loads: h.loads, uploads: s.uploads };
  let blank = 0, samples = 0;
  for (let swap = 1; swap <= 20; swap++) {
    h.frame(crowd(swap)); await h.drain(); h.budget();
    for (const p of people) { samples++; if (!h.cache.get(p.url)) blank++; }
  }
  s = h.budget();
  assert.equal(blank, 0, 'no face loses its sharp page in any of the twenty swaps');
  assert.equal(h.loads - warm.loads, 0, 'twenty nearest-person swaps fetch nothing again');
  assert.equal(s.uploads - warm.uploads, 0, 'and upload nothing again');
  assert.equal(s.repeatUploads, 0);
  assert.equal(s.evictions, 0);
  assert.equal(s.residentBytes, 4 * BYTES);
  pass(`four identities on four pages: ${samples} sharp samples over 20 swaps, 0 blank, 0 repeat uploads, ${s.residentBytes} of ${s.byteLimit} bytes`);

  // The same swaps on a limited device: still one page resident or loading, at most.
  const l = harness();
  for (let swap = 0; swap <= 20; swap++) { l.frame(crowd(swap)); const t = l.budget(); assert(t.residentPages + t.pendingPages <= 1); await l.drain(); }
  const ls = l.budget();
  assert.equal(ls.pageLimit, 1); assert.equal(ls.byteLimit, PHOTO_FACE_BUDGET.pageBytes);
  assert.equal(l.peak, 1, 'a limited device never holds two pages');
  pass(`a limited device keeps one page through the same swaps (${ls.uploads} uploads, ${ls.repeatUploads} repeats: the baseline H06 removes on capable computers)`);
}

// 2. One request for one page, whichever library or spelling asks.
{
  const h = harness({ capable: true });
  assert.equal(photoPageKey(page(7).url), photoPageKey(page(7, '#pilot').url));
  h.frame([[page(7), 2], [page(7, '#children'), 1], [{ ...page(7), library: 'historical' }, 3]]);
  await h.drain();
  assert.equal(h.loads, 1, 'three libraries asking for one page fetch it once');
  assert(h.cache.get(page(7, '#other').url), 'and every spelling binds the one texture');
  pass('a page asked for by several libraries is one request and one texture');
}

// 3. Speaker priority and the transition reserve.
{
  const h = harness({ capable: true });
  const near = [0, 1, 2, 3].map(i => [page(i), 1 + i]);
  h.frame(near); await h.drain();
  assert.equal(h.cache.stats().residentPages, 4);
  // A fifth person, farther than all four, starts talking: they outrank the farthest silent one.
  const talker = [page(4), 5.5, { speaking: true }];
  h.frame([...near, talker]);
  await Promise.resolve(); await Promise.resolve();
  let s = h.budget();
  assert.equal(s.pendingPages, 1, 'the talker\'s page loads');
  assert.equal(s.residentPages, 4, 'while every page it may replace still draws (the transition reserve)');
  for (const [p] of near) assert(h.cache.get(p.url), 'no face goes blank during the transition');
  assert(s.residentBytes + s.pendingBytes <= PHOTO_FACE_CACHE.bytes);
  await h.deliver();
  s = h.budget();
  assert(h.cache.get(page(4).url), 'the talker is sharp');
  assert.equal(h.cache.get(page(3).url), null, 'the farthest silent person returns to the crowd sheet');
  assert.equal(s.residentPages, 4); assert.equal(s.evictions, 1);
  pass('a talking person 5.5 m away outranks a silent one at 4 m; the replaced page draws until the new one arrives');

  // Silent again at 5.5 m: the 4 m page comes back by its distance.
  const l = harness();
  l.frame([[page(0), 3], [page(1), 4, { speaking: true }]]); await l.drain();
  assert(l.cache.get(page(0).url), 'a limited device keeps its nearest page, talking or not (its behaviour is unchanged)');
}

// 4. Eviction under the byte cap: a walk past twelve pages.
{
  const h = harness({ capable: true });
  for (let i = 0; i < 12; i++) {
    h.frame([[page(i), 1], [page(i - 1), 2], [page(i - 2), 3]].filter(([p]) => !p.url.includes('page_-')));
    h.budget(); await h.drain(); h.budget();
    assert(h.cache.get(page(i).url), `page ${i} is sharp`);
    assert(h.cache.stats().residentPages <= PHOTO_FACE_CACHE.pages);
  }
  const s = h.budget();
  assert(h.peak <= PHOTO_FACE_CACHE.pages + PHOTO_FACE_CACHE.transitionPages, 'live textures never exceed four plus one in transition');
  assert.equal(h.live.size, s.residentPages);
  assert.equal(s.evictions, 12 - s.residentPages, 'every page beyond four was evicted, once');
  assert.equal(s.repeatUploads, 0);
  h.cache.dispose(); assert.equal(h.live.size, 0, 'teardown releases every page');
  pass(`walking past 12 pages keeps at most ${PHOTO_FACE_CACHE.pages} resident (peak live ${h.peak}) and evicts the least wanted`);
}

// 5. A page that fails to load: the others stay, it falls back to the crowd sheet and backs off.
{
  let offline = true;
  const h = harness({ capable: true, fail: p => offline && p.url === page(3).url });
  const four = [0, 1, 2, 3].map(i => [page(i), 1 + i]);
  h.frame(four); await h.drain();
  let s = h.budget();
  assert.equal(s.failures, 1); assert.equal(s.residentPages, 3);
  for (let i = 0; i < 3; i++) assert(h.cache.get(page(i).url), 'the pages that arrived stay sharp');
  assert.equal(h.cache.get(page(3).url), null, 'the failed face keeps its crowd sheet');
  const before = h.loads; h.frame(four); await h.drain();
  assert.equal(h.loads, before, 'a failed page backs off');
  offline = false; h.now = PHOTO_FACE_CACHE.retryMs + 1; h.frame(four); await h.drain();
  s = h.budget();
  assert.equal(s.residentPages, 4); assert(h.cache.get(page(3).url), 'it is asked for again after the back-off');
  pass('a failed page leaves the other three sharp, shows the crowd sheet, backs off and recovers');
}

// 6. Context loss and restore.
{
  const h = harness({ capable: true });
  const four = [0, 1, 2, 3].map(i => [page(i), 1 + i]);
  h.frame(four); await h.drain();
  const kept = [...h.live];
  h.cache.contextLost();
  assert.equal(h.cache.stats().lost, true); assert.equal(h.cache.stats().residentPages, 4, 'a lost context drops no page');
  kept.find(t => t.url === page(2).url).image = null;   // this one's image did not survive
  h.cache.contextRestored();
  let s = h.budget();
  assert.equal(h.revived, 3, 'surviving pages are marked to upload again');
  assert.equal(s.residentPages, 3); assert.equal(h.cache.get(page(2).url), null, 'a page without its image is let go, not drawn blank');
  h.frame(four); await h.drain();
  s = h.budget();
  assert.equal(s.residentPages, 4); assert.equal(s.restores, 1); assert.equal(s.repeatUploads, 0);
  for (const [p] of four) assert(h.cache.get(p.url), 'all four return after the restore');
  pass('after a context restore all four pages return: three re-uploaded from their images, one fetched again');
}

// 7. Falling back to one page: switching the capable cache off frees the extra pages at once.
{
  const h = harness({ capable: true });
  const four = [0, 1, 2, 3].map(i => [page(i), 1 + i]);
  h.frame(four); await h.drain();
  assert.equal(h.cache.stats().residentPages, 4);
  let s = h.cache.setCapacity({ capable: false });
  assert.equal(s.residentPages, 1); assert.equal(s.pageLimit, 1); assert.equal(s.byteLimit, PHOTO_FACE_BUDGET.pageBytes);
  assert.equal(h.live.size, 1, 'three pages are released at once');
  assert(h.cache.get(page(0).url), 'the nearest face keeps its sharp page');
  for (let swap = 0; swap < 8; swap++) { h.frame(four.map(([p], k) => [p, 1 + ((k + swap) % 4)])); assert(h.budget().residentPages + h.cache.stats().pendingPages <= 1); await h.drain(); }
  assert.equal(h.live.size, 1);
  // A page in flight when the cache shrinks is admitted alone.
  h.cache.setCapacity({ capable: true }); h.frame(four); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.cache.stats().pendingPages, 1);
  h.cache.setCapacity({ capable: false }); await h.drain();
  assert.equal(h.cache.stats().residentPages, 1); assert.equal(h.live.size, 1, 'the late page does not leave two behind');
  // Prefetch belongs to the capable cache: a limited device ignores a head 8 m away.
  const before = h.loads; h.frame([[page(9), 8]]); await h.drain(); assert.equal(h.loads, before);
  pass('turning the capable cache off returns to one page immediately and behaves as the single-page path');
}

// 8. Prefetch into spare room, ranked behind every sharp face.
{
  const h = harness({ capable: true });
  h.frame([[page(0), 2], [page(1), 8]]); await h.drain();
  assert(h.cache.get(page(1).url), 'a face 8 m away is prefetched while there is room');
  h.frame([[page(1), 8], ...[2, 3, 4, 5].map(i => [page(i), i])]); await h.drain();
  assert.equal(h.cache.get(page(1).url), null, 'a prefetched page gives way to four sharp faces');
  for (const i of [2, 3, 4, 5]) assert(h.cache.get(page(i).url));
  pass('a page just past the sharp range is prefetched into spare room and gives way first');
}

// 9. The renderer's cache: limited by default, capable only when main.js says so, reached through
// photo-face-pages.js's registry (human-skin.js is a pinned input of the photo-face review libraries).
{
  const pages = await import(new URL('renderers/web/js/photo-face-pages.js', root));
  pages.setPhotoFaceCapacity({ capable: false });
  const skin = await import(new URL('renderers/web/js/human-skin.js', root));
  assert.equal(skin.photoFaceTextureStats().pageLimit, 1, 'the town starts with one page');
  pages.setPhotoFaceCapacity({ capable: true });
  assert.equal(skin.photoFaceTextureStats().pageLimit, PHOTO_FACE_CACHE.pages, 'the wearers\' cache follows main.js');
  pages.setPhotoFaceCapacity({ capable: false });
  assert.equal(skin.photoFaceTextureStats().pageLimit, 1);
  const main = await fs.readFile(new URL('renderers/web/js/main.js', root), 'utf8');
  // T-4291 (H05): the rule moved into the people's budget (device-profile.js resolvePeopleBudget),
  // read from the existing profile and Ultra, unchanged: a computer offered Ultra that is strong or
  // has Ultra on. main.js sets it from that budget at boot and wherever Ultra or the detail changes.
  const { resolvePeopleBudget } = await import(new URL('renderers/web/js/device-profile.js', root));
  const capable = (o) => resolvePeopleBudget(o).portraits.capable;
  assert.equal(capable({ ultraEligible: true, cls: 'strong' }), true, 'a strong computer offered Ultra');
  assert.equal(capable({ ultraEligible: true, cls: 'standard', ultraOn: true }), true, 'a computer with Ultra on');
  assert.equal(capable({ ultraEligible: true, cls: 'standard' }), false);
  assert.equal(capable({ ultraEligible: false, cls: 'strong', ultraOn: true }), false, 'never where Ultra is not offered');
  const apply = /const applyPeopleBudget = \(\) => \{([\s\S]*?)\n  \};/.exec(main)?.[1] ?? '';
  assert(/resolvePeopleBudget\(\{[^}]*ultraOn, ultraEligible: device\.ultraEligible,\s*cls: device\.cls/.test(apply)
    && /setPhotoFaceCapacity\(\{ capable: peopleBudget\.portraits\.capable \}\)/.test(apply),
    'the capable path reads the existing profile and Ultra, never a selector of its own');
  assert(/applyPeopleBudget\(\);\n  renderer\.xr/.test(main) && /if \(!ultraOn\) ultra\.release\(\);\n        applyPeopleBudget\(\);/.test(main),
    'set at boot and again when Ultra is switched');
  assert(/watchPhotoContext\(renderer\.domElement\)/.test(main), 'main.js hands the renderer\'s canvas to the context watcher');
  assert(/import \{[^}]*setPhotoFaceCapacity[^}]*watchPhotoContext[^}]*\} from '\.\/photo-face-pages\.js'/.test(main));
  const ultra = await import(new URL('renderers/web/js/ultra.js', root));
  for (const limited of [{ coarse: true }, { headset: true }, { lowMem: true }, { weak: true }])
    assert.equal(ultra.ultraEligible(limited), false, `a ${Object.keys(limited)[0]} device keeps one page`);
  pass('the renderer starts on one page; phones, headsets, memory-saving and weak computers never leave it');
}

// 10. The seam outside human-skin.js: a cache with no hooks of its own survives a lost context with
// THREE textures, and one canvas event reaches every registered cache.
{
  const THREE = await import(three);
  const { setPhotoFaceCapacity, watchPhotoContext } = await import(new URL('renderers/web/js/photo-face-pages.js', root));
  const deliveries = [];
  const cache = new PhotoFacePages({ schedule: null, capable: true,
    load: p => new Promise(resolve => deliveries.push(() => resolve(Object.assign(new THREE.Texture({ width: 1, height: 1 }), { url: p.url })))),
    dispose: t => { t.dispose(); t.image = null; } });
  const four = [0, 1, 2, 3].map(i => [page(i), 1 + i]);
  for (let n = 0; n < 6; n++) {
    for (const [p, d] of four) cache.demand(p, d); cache.flush();
    for (let k = 0; k < 4; k++) await Promise.resolve();
    const d = deliveries.shift(); if (!d) break; d(); await settle();
  }
  assert.equal(cache.stats().residentPages, 4);
  const textures = four.map(([p]) => cache.get(p.url));
  const versions = textures.map(t => t.version);
  textures[1].image = null;                       // this one's image did not survive
  const listeners = new Map();
  const canvas = { addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]) };
  assert.equal(watchPhotoContext(canvas), true);
  assert.equal(watchPhotoContext(canvas), false, 'a canvas is watched once');
  for (const fn of listeners.get('webglcontextlost')) fn();
  assert.equal(cache.stats().lost, true, 'the canvas event reaches the cache');
  for (const fn of listeners.get('webglcontextrestored')) fn();
  const s = cache.stats();
  assert.equal(s.lost, false); assert.equal(s.restores, 1); assert.equal(s.residentPages, 3);
  assert.equal(cache.get(page(1).url), null, 'a texture without its image is let go by default');
  for (const k of [0, 2, 3]) assert(textures[k].version > versions[k], 'a surviving THREE texture is marked to upload again by default');
  assert.equal(setPhotoFaceCapacity({ capable: false }) >= 1, true);
  assert.equal(cache.stats().pageLimit, 1, 'setPhotoFaceCapacity sizes every registered cache');
  const later = new PhotoFacePages({ schedule: null, load: async () => ({}), dispose() {} });
  assert.equal(later.stats().pageLimit, 1);
  setPhotoFaceCapacity({ capable: true });
  const capableLater = new PhotoFacePages({ schedule: null, load: async () => ({}), dispose() {} });
  assert.equal(capableLater.stats().pageLimit, PHOTO_FACE_CACHE.pages, 'a cache built later starts on main.js\'s choice');
  setPhotoFaceCapacity({ capable: false });
  for (const c of [cache, later, capableLater]) c.dispose();
  pass('default hooks re-upload surviving THREE textures and drop imageless ones; one canvas and one capacity call reach every cache');
}

console.log(`PASS: T-4292 nearby face pages, ${passed} checks — four held through twenty swaps with no repeat upload, speaker priority, transition reserve, eviction, failure, context restore, prefetch and the one-page fallback`);
