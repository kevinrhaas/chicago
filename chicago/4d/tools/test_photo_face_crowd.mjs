// SPDX-License-Identifier: GPL-3.0-or-later
// T-4292 (People H06), Mac check 2026-12-24: on the 1871 fire route api.photoFaces() counted 112
// face-page uploads in about three minutes, 91 of them pages the cache had already held, while
// Prairie Avenue and the Fort uploaded 4 with no repeat. This walks the capable cache
// (photo-face-pages.js) through dense crowds, frame by frame, with real asynchronous deliveries:
//
//   1. four short cases, one per cause: prefetch flicker at 6-9 m, two people trading fourth and
//      fifth place, a wearer stepping across the 6 m edge, a head missed for one frame;
//   2. three modelled three-minute walks: the fire route (walking with a fleeing crowd, a little
//      look-around, 3 % of heads missed a frame at the edge of the view), standing in a crowd
//      looking about, and walking against a crowd. Each frame asks for every head in a 75° view
//      within 9 m, as human-skin.js's onBeforeRender does; a page arrives six frames after it
//      is asked for.
//
// It gates repeat uploads AND the share of faces within 3 m drawn from a sharp page, so holding
// on to pages cannot pass by leaving near faces on the crowd sheet. Every frame it also checks
// the byte cap (resident + pending <= 28,000,000), four pages plus one in transition, and that
// each texture is released exactly once. The crowds are modelled, not read from the town: a
// matching Mac run of api.photoFaces() on the fire route is the real-device check.
//
// `C4D_PHOTO_FACE_PAGES=<path to a photo-face-pages.js>` measures another version (for example
// dev's, for a before/after) and prints its numbers without gating them.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const root = new URL('../', import.meta.url);
const other = process.env.C4D_PHOTO_FACE_PAGES;
const { PhotoFacePages, PHOTO_FACE_CACHE, PHOTO_FACE_BUDGET, faceBlend, PHOTO_FACE_BLEND, photoFaceStill } = await import(other
  ? pathToFileURL(other).href : new URL('renderers/web/js/photo-face-pages.js', root).href);
const gate = !other;

// The real pages: the pilot (adult) and children libraries' page counts and declared GPU bytes.
const libs = await Promise.all(['pilot', 'children'].map(async name =>
  ({ name, ...JSON.parse(await fs.readFile(new URL(`assets/humans/web/photo_faces/${name}/runtime.json`, root))) })));
const BYTES = libs[0].pages[0].textures.full.gpu_bytes_rgba8_mipmaps;
assert(BYTES > 0 && BYTES <= PHOTO_FACE_BUDGET.pageBytes);
const PAGES = libs.flatMap(l => l.pages.map((_, i) => ({ url: `https://example.org/humans/web/photo_faces/${l.name}/page_${i}.jpg`, bytes: BYTES, child: l.name === 'children' })));
const adults = PAGES.filter(p => !p.child), children = PAGES.filter(p => p.child);
assert(adults.length >= 16 && children.length >= 2, 'the libraries keep their pages');
let passed = 0;
const pass = msg => { passed++; console.log(`  ok  ${msg}`); };
const FPS = 60, LATENCY = 6;

/** A capable cache whose loads arrive LATENCY frames after they are asked for, on a frame clock. */
function harness() {
  const h = { frame: 0, now: 0, queue: [], live: new Set(), peak: 0 };
  h.cache = new PhotoFacePages({ schedule: null, now: () => h.now, capable: true,
    load: page => new Promise(resolve => h.queue.push({ at: h.frame + LATENCY, page, resolve })),
    dispose: t => { assert(h.live.delete(t), 'a page is released exactly once'); t.image = null; } });
  /** One frame: every head drawn this frame asks for its page, the requests flush together. */
  h.step = async heads => {
    h.now = h.frame * 1000 / FPS;
    for (const [page, d, opts] of heads) h.cache.demand(page, d, opts);
    h.cache.flush();
    while (h.queue.length && h.queue[0].at <= h.frame) {
      const { page, resolve } = h.queue.shift();
      const t = { url: page.url, image: {} }; h.live.add(t); h.peak = Math.max(h.peak, h.live.size); resolve(t);
    }
    for (let k = 0; k < 4; k++) await Promise.resolve();
    const s = h.cache.stats();
    assert(s.residentBytes + s.pendingBytes <= PHOTO_FACE_CACHE.bytes, 'resident and pending bytes stay under the 28 MB cap together');
    assert(s.residentPages + s.pendingPages <= PHOTO_FACE_CACHE.pages + PHOTO_FACE_CACHE.transitionPages, 'four pages and one in transition');
    assert(h.live.size <= PHOTO_FACE_CACHE.pages + PHOTO_FACE_CACHE.transitionPages);
    h.frame++;
    return s;
  };
  h.run = async (seconds, heads) => { for (let n = 0; n < seconds * FPS; n++) await h.step(heads(h.frame / FPS)); return h.cache.stats(); };
  return h;
}
const report = (label, s, extra = '') => console.log(`      ${label}: ${s.uploads} uploads, ${s.repeatUploads} repeats, ${s.evictions} evictions${extra}`);

// ---- 1. One cause at a time --------------------------------------------------------------------
{
  // Prefetch flicker: three pages drawn sharp, and a new page at 6-9 m every half second. A
  // prefetch fills the free slot once; it never displaces a page that is here.
  const h = harness();
  const near = [0, 1, 2].map(i => [adults[i], 1.5 + i]);
  const s = await h.run(60, t => [...near, [adults[3 + (Math.floor(t * 2) % 12)], 7.5]]);
  report('prefetch flicker, 60 s', s);
  if (gate) {
    assert.equal(s.repeatUploads, 0, 'prefetch flicker re-uploads nothing');
    assert(s.uploads <= 4, 'three sharp pages and one prefetch into the free slot');
    for (const [p] of near) assert(h.cache.get(p.url), 'the three near faces stay sharp');
  }
  pass(`prefetch beyond 6 m fills free room once and never displaces a held page (${s.uploads} uploads, ${s.repeatUploads} repeats in 60 s)`);
}
{
  // Two people trade fourth and fifth place every second (3 m and 4 m), three nearer pages stay.
  const h = harness();
  const s = await h.run(60, t => {
    const odd = Math.floor(t) % 2;
    return [[adults[0], 1.2], [adults[1], 1.8], [adults[2], 2.4], [adults[3], odd ? 4 : 3], [adults[4], odd ? 3 : 4]];
  });
  report('fourth and fifth trading places, 60 s', s);
  if (gate) {
    assert.equal(s.repeatUploads, 0, 'no page comes back that was let go');
    assert.equal(s.uploads, 4, 'the first four pages stay');
  }
  pass(`two people trading fourth and fifth place every second keep the same four pages (${s.uploads} uploads, ${s.repeatUploads} repeats)`);
}
{
  // A wearer stepping back and forth across the sharp range (5.8 m / 6.3 m), and each time they
  // are out past it someone else's page is asked for at 5.2 m: the page keeps its rank.
  const h = harness();
  const s = await h.run(60, t => {
    const out = Math.floor(t * 2) % 2;
    return [[adults[0], 1.5], [adults[1], 2.5], [adults[2], 3.5], [adults[3], out ? 6.3 : 5.8], ...(out ? [[adults[4], 5.2]] : [])];
  });
  report('a wearer across the 6 m edge, 60 s', s);
  if (gate) { assert.equal(s.repeatUploads, 0); assert.equal(s.uploads, 4); }
  pass(`a wearer stepping across the 6 m edge keeps their page against a newcomer at 5.2 m (${s.uploads} uploads, ${s.repeatUploads} repeats)`);
}
{
  // A head out of the view for a sixth of a second (the edge of the view; looking a little away
  // and back) while a newcomer asks at 4.6 m: the page stays.
  const h = harness();
  const four = [0, 1, 2, 3].map(i => [adults[i], 1 + i]);
  await h.run(2, () => four);
  let s = h.cache.stats(); const warm = s.uploads;
  for (let n = 0; n < 30 * FPS; n++) {
    const missed = n % 40 < 10 ? Math.floor(n / 40) % 4 : -1;   // each of the four in turn, 10 frames in 40
    await h.step([...four.filter((_, k) => k !== missed), [adults[4 + Math.floor(n / 40) % 8], 4.6]]);
  }
  s = h.cache.stats();
  report('a head out of view for 10 frames, 30 s', s, ` (after ${warm} at warm-up)`);
  if (gate) { assert.equal(s.uploads, warm, 'a head missed for a few frames lets no page go'); for (const [p] of four) assert(h.cache.get(p.url)); }
  pass(`a head out of view for a sixth of a second keeps its page while newcomers at 4.6 m ask (${s.uploads - warm} uploads after warm-up)`);
}
{
  // Walking on still brings the next faces in at once: a page nobody has drawn sharp for longer
  // than the grace is given up to a newcomer at 2 m without waiting.
  const h = harness();
  await h.run(2, () => [0, 1, 2, 3].map(i => [adults[i], 2 + i]));
  for (let n = 0; n < Math.ceil(PHOTO_FACE_CACHE.graceMs * FPS / 1000) + 1; n++) await h.step([[adults[0], 2], [adults[1], 3], [adults[2], 4]]);
  let frames = 0;
  while (!h.cache.get(adults[9].url) && frames < 60) { await h.step([[adults[0], 2], [adults[1], 3], [adults[2], 4], [adults[9], 2]]); frames++; }
  if (gate) assert(frames <= LATENCY + 2, `a newcomer at 2 m is sharp within one load (${frames} frames)`);
  pass(`a newcomer at 2 m takes the slot of a page gone from view in ${frames} frames (a load is ${LATENCY})`);
}

// ---- 2. Three-minute crowds -----------------------------------------------------------------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/**
 * A street 12 m wide with 220 people in the 80 m about the camera (0.23 a square metre); people
 * leaving one end come back at the other. One in five wears a children's page.
 */
async function walk({ seed, seconds = 180, camSpeed, speed, look, missed, speaker = null }) {
  const r = rng(seed), h = harness();
  const people = Array.from({ length: 220 }, () => {
    const child = r() < .2, pool = child ? children : adults;
    return { x: (r() - .5) * 80, y: (r() - .5) * 12, v: speed(r), w: r() * 6.28, page: pool[Math.floor(r() * pool.length)] };
  });
  const cam = { x: 0, yaw: 0, aim: 0 }, half = 75 / 2 * Math.PI / 180 + .15;
  const near = { all: 0, sharp: 0 }, heard = { all: 0, sharp: 0 };
  // A companion talking aloud as they walk beside the camera (street talk), on a page of their own.
  const talker = speaker && { page: adults[adults.length - 1], d: speaker.d };
  if (talker) for (const p of people) if (p.page === talker.page) p.page = adults[0];
  for (let n = 0; n < seconds * FPS; n++) {
    const dt = 1 / FPS;
    cam.x += camSpeed * dt;
    if (r() < dt / 4) cam.aim = (r() - .5) * 2 * look;      // a new look-around every 4 s or so
    cam.yaw += (cam.aim - cam.yaw) * Math.min(1, dt * 2);
    const heads = [], drawn = [];
    for (const p of people) {
      p.w += (r() - .5) * dt * 2;
      p.x += p.v * dt + (p.v === 0 ? Math.cos(p.w) * .5 * dt : 0);
      p.y = Math.max(-6, Math.min(6, p.y + Math.sin(p.w) * .45 * dt));
      if (p.x - cam.x > 40) p.x -= 80; else if (p.x - cam.x < -40) p.x += 80;
      const dx = p.x - cam.x, dy = p.y, d = Math.hypot(dx, dy, .1);
      if (d > PHOTO_FACE_CACHE.prefetchM) continue;
      const a = Math.atan2(Math.sin(Math.atan2(dy, dx) - cam.yaw), Math.cos(Math.atan2(dy, dx) - cam.yaw));
      if (Math.abs(a) > half || r() < missed) continue;
      heads.push([p.page, d]); if (d <= 3) drawn.push(p.page);
    }
    if (talker) heads.push([talker.page, talker.d, { speaking: speaker.speaking }]);
    await h.step(heads);
    if (talker && n >= FPS) { heard.all++; if (h.cache.get(talker.page.url)) heard.sharp++; }
    for (const page of drawn) { near.all++; if (h.cache.get(page.url)) near.sharp++; }
  }
  const s = h.cache.stats();
  h.cache.dispose(); assert.equal(h.live.size, 0, 'teardown releases every page');
  assert(h.peak <= PHOTO_FACE_CACHE.pages + PHOTO_FACE_CACHE.transitionPages);
  return { ...s, nearSharp: near.sharp / Math.max(1, near.all), heardSharp: heard.sharp / Math.max(1, heard.all) };
}
const crowds = [
  { label: 'the fire route: walking with a fleeing crowd, looking about a little', seeds: [1, 2, 3],
    camSpeed: 1.4, speed: r => .9 + r() * .9, look: .3, missed: .03, repeats: 10, nearSharp: .93 },
  { label: 'standing in a crowd, looking about', seeds: [1, 2],
    camSpeed: .25, speed: () => 0, look: 1.2, missed: .03, repeats: 25, nearSharp: .95 },
  { label: 'walking against a crowd', seeds: [1],
    camSpeed: 1.4, speed: r => (r() < .5 ? -1 : 1) * (.8 + r() * .8), look: .6, missed: .03, repeats: 80, nearSharp: .93 },
];
for (const c of crowds) {
  for (const seed of c.seeds) {
    const s = await walk({ seed, ...c });
    report(`${c.label}, seed ${seed}, 3 min`, s, `, ${(100 * s.nearSharp).toFixed(1)} % of faces within 3 m sharp, ${s.residentPages} pages (${s.residentBytes} bytes) at the end`);
    if (!gate) continue;
    assert(s.repeatUploads <= c.repeats, `${c.label} (seed ${seed}): ${s.repeatUploads} repeat uploads, at most ${c.repeats}`);
    assert(s.nearSharp >= c.nearSharp, `${c.label} (seed ${seed}): ${(100 * s.nearSharp).toFixed(1)} % of faces within 3 m sharp, at least ${100 * c.nearSharp} %`);
    assert(s.residentPages <= PHOTO_FACE_CACHE.pages && s.residentBytes <= PHOTO_FACE_CACHE.bytes);
  }
  pass(`${c.label}: at most ${c.repeats} repeat uploads in three minutes, ${100 * c.nearSharp} % or more of faces within 3 m sharp, under the cap`);
}

{
  // Speaker priority (human-skin.js passes `speaking` for a figure humans.js marks as voiced): a
  // companion talking aloud at 4.5 m on the fire route, with nearer silent faces all about, stays
  // sharp after the first second; the same companion silent loses the slot to nearer faces.
  const fire = crowds[0];
  const quiet = await walk({ ...fire, seed: 1, speaker: { d: 4.5, speaking: false } });
  const voiced = await walk({ ...fire, seed: 1, speaker: { d: 4.5, speaking: true } });
  report('fire route with a companion talking at 4.5 m, silent', quiet, `, companion sharp ${(100 * quiet.heardSharp).toFixed(1)} %`);
  report('fire route with a companion talking at 4.5 m, voiced', voiced, `, companion sharp ${(100 * voiced.heardSharp).toFixed(1)} %, ${(100 * voiced.nearSharp).toFixed(1)} % of faces within 3 m sharp`);
  if (gate) {
    assert(voiced.heardSharp >= .999, `a voiced companion stays sharp (${(100 * voiced.heardSharp).toFixed(1)} %)`);
    assert(quiet.heardSharp < voiced.heardSharp, 'the voice is what keeps them');
    assert(voiced.repeatUploads <= fire.repeats + 5 && voiced.nearSharp >= fire.nearSharp - .03, 'and the crowd about them barely changes');
  }
  pass(`a companion talking aloud at 4.5 m in the fire-route crowd stays sharp ${(100 * voiced.heardSharp).toFixed(1)} % of frames (silent: ${(100 * quiet.heardSharp).toFixed(1)} %)`);
}
{
  // The wiring the model stands for: humans.js marks a figure whose mouth has a voice, and
  // human-skin.js's head asks for its page as a speaker's.
  const read = f => fs.readFile(new URL(`renderers/web/js/${f}`, root), 'utf8');
  const [skin, humans] = await Promise.all([read('human-skin.js'), read('humans.js')]);
  assert.match(skin, /photoPages\.demand\(lib\.detail, distance, \{ speaking: root\.userData\.chiSpeaking === true \}\)/, 'human-skin.js asks for a voiced head\'s page as a speaker\'s');
  assert.match(humans, /b\.scene\.userData\.chiSpeaking = this\.distance < EXPRESSION_M && \(f\.mouth\?\.state\?\.\(\)\.said \?\? null\) !== null;/, 'humans.js marks a figure whose mouth has a voice');
  pass('human-skin.js passes the speaker mark humans.js sets from the mouth\'s voice');
}

{
  // A face changing pictures fades (faceBlend, drawn by human-skin.js where CHI_FACE_BLEND is
  // compiled in: the capable cache only).
  if (faceBlend) {
    const ms = PHOTO_FACE_BLEND.seconds * 1000, crowd = { image: {} }, sharp = { image: {} }, other = { image: {} };
    const A = [0, 0, 1, 1], B = [.5, .5, 1, 1], C = [.25, .25, 1, 1];
    const st = {};
    let f = faceBlend(st, crowd, A, 1, 0);
    assert.equal(f.picture, crowd); assert.equal(f.from, null); assert.equal(f.mix, 1, 'the first picture shows at once');
    f = faceBlend(st, sharp, B, 2, 1000);
    assert.equal(f.picture, sharp); assert.equal(f.from, crowd); assert.equal(f.fromAt, A); assert.equal(f.mix, 0, 'the sharp page starts under the crowd sheet');
    f = faceBlend(st, crowd, A, 2, 1000);
    assert.equal(f.picture, sharp, 'a later draw of the material in the same frame takes the frame\'s choice');
    f = faceBlend(st, sharp, B, 3, 1000 + ms / 2);
    assert(Math.abs(f.mix - .5) < 1e-9, 'half way at half the time');
    f = faceBlend(st, sharp, B, 4, 1000 + ms);
    assert.equal(f.mix, 1); assert.equal(f.from, null, 'the fade ends and lets go of the old picture');
    // Turned back mid-fade: it runs back from where it was, with no jump.
    faceBlend(st, crowd, A, 5, 3000); f = faceBlend(st, crowd, A, 6, 3000 + ms * .3);
    const before = f.mix;   // 0.3 of the way to the crowd sheet
    f = faceBlend(st, sharp, B, 7, 3000 + ms * .3);
    assert.equal(f.picture, sharp); assert.equal(f.from, crowd);
    assert(Math.abs(f.mix - (1 - before)) < 1e-9, `turning back keeps what shows (${f.mix.toFixed(2)} sharp, was ${(1 - before).toFixed(2)})`);
    // A third picture mid-fade fades in over whichever shows more.
    f = faceBlend(st, other, C, 8, 3000 + ms * .35);
    assert.equal(f.from, sharp, 'the picture that showed more is the one faded from'); assert.equal(f.mix, 0);
    // A page let go mid-fade is never bound again.
    sharp.image = null;
    f = faceBlend(st, other, C, 9, 3000 + ms * .4);
    assert.equal(f.from, null); assert.equal(f.mix, 1, 'a released page ends the fade at once');
    // A picture still arriving (no image) shows alone, as before.
    const coming = {}; f = faceBlend(st, coming, A, 10, 9000);
    assert.equal(f.from, null); assert.equal(f.mix, 1);
    // A still (person-portrait.js) shows the picture outright, mid-fade or not.
    const sq = {}; faceBlend(sq, crowd, A, 1, 0);
    const still = await photoFaceStill(async () => { await Promise.resolve(); return { ...faceBlend(sq, other, C, 2, 10) }; });
    assert.equal(still.picture, other); assert.equal(still.from, null); assert.equal(still.mix, 1, 'a still never shows a fade');
    assert.equal(faceBlend({}, crowd, A, 1, 0).mix, 1);
    const portrait = await fs.readFile(new URL('renderers/web/js/person-portrait.js', root), 'utf8');
    assert.equal((portrait.match(/photoFaceStill\(\(\) => paint\(canvas, current\)\)/g) ?? []).length, 2, 'both of the portrait\'s paints are stills');
    // The wiring: human-skin.js compiles the second picture in on the capable cache only and binds faceBlend's result.
    const skin = await fs.readFile(new URL('renderers/web/js/human-skin.js', root), 'utf8');
    assert.match(skin, /if \(look\.lib\?\.detail && photoPages\.limits\.capable\) material\.defines = \{ \.\.\.\(material\.defines \?\? \{\}\), CHI_FACE_BLEND: '' \};/);
    assert.match(skin, /#ifdef CHI_FACE_BLEND\n\s*if \( chiFaceLibMix < 1\.0 \) fc = mix\( texture2D\( chiFaceLibFrom,/);
    assert.match(skin, /faceBlend\(fade, sharp \?\? crowd, sharp \? lib\.detail\.at : lib\.at, renderer\.info\.render\.frame, performance\.now\(\)\)/);
    pass(`a face changing pictures fades over ${PHOTO_FACE_BLEND.seconds} s: frame's first draw decides, turns back without a jump, never binds a released page, a still shows no fade; compiled in on the capable cache only`);
  }
}

console.log(gate
  ? `PASS: T-4292 dense-crowd face pages, ${passed} checks — no prefetch or rank churn, a missed frame or the 6 m edge lets no page go, a voiced companion stays sharp, a change of picture fades, and three modelled crowds keep repeat uploads low with near faces sharp under the 28 MB cap`
  : `MEASURED (not gated): ${other}`);
