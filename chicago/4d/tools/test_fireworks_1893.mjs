#!/usr/bin/env node
// T-4428: the fair's fireworks (renderers/web/js/fireworks-1893.js). Shows only on the nights the sources
// give (the named nights; from July, two nights a week), fired from a platform in the lake east of
// Manufactures, each burst laid on a report in the recording heard with it (so flash and bang agree), and
// nothing drawn when motion is reduced.
//   node tools/test_fireworks_1893.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const F = await import('../renderers/web/js/fireworks-1893.js');
const { setMotionChoice } = await import('../renderers/web/js/motion.js');

const data = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', data)));
const doc = JSON.parse(await readFile(new URL('context/1893.json', data)));
const field = await loadHeightfield(scene.terrain_epoch);
const ground = (e, n) => (field.contains(e, n) ? field.sample(e, n) : 0);

// WHEN: the named nights, and Tuesdays and Saturdays from July to the close; never before June's Eulalia
// night, never on an ordinary May or June evening, never by day.
assert.ok(F.fireworksAt('21:15', '1893-06-08'), 'Eulalia night, 8 June (Report p. 220)');
assert.ok(F.fireworksAt('21:00', '1893-07-04') && F.fireworksAt('20:56', '1893-07-04'), 'the Fourth, from just before nine');
assert.ok(F.fireworksAt('19:45', '1893-10-09'), 'Chicago Day, 7.30 p.m. (p. 260)');
assert.ok(F.fireworksAt('21:30', '1893-07-08'), 'Saturday 8 July, the default fair day');
assert.ok(F.fireworksAt('21:30', '1893-07-08T00:00'), 'a date with a time');
assert.ok(F.fireworksAt('21:30', '1893-08-01'), 'a Tuesday');
assert.equal(F.fireworksAt('21:30', '1893-07-09'), null, 'not on a Sunday');
assert.equal(F.fireworksAt('21:30', '1893-07-05'), null, 'not on a Wednesday');
assert.equal(F.fireworksAt('21:30', '1893-06-10'), null, 'a June Saturday: before Millet\'s twice a week (from July, p. 254)');
assert.equal(F.fireworksAt('21:30', '1893-05-13'), null);
assert.equal(F.fireworksAt('22:00', '1893-07-08'), null, 'over at ten');
assert.equal(F.fireworksAt('20:30', '1893-07-08'), null, 'not before nine');
assert.equal(F.fireworksAt('12:00', '1893-07-04'), null, 'not by day');
assert.equal(F.fireworksAt('21:30', '1893-11-04'), null, 'not after the close');
assert.equal(F.fireworksAt('21:30', '1871-10-08'), null, 'only 1893');
let nights = 0;
for (let t = Date.UTC(1893, 4, 1); t <= Date.UTC(1893, 9, 30); t += 864e5) {
  if (F.fireworksAt('21:30', new Date(t).toISOString().slice(0, 10))) nights++;
}
assert.ok(nights >= 34 && nights <= 40, `${nights} show nights in the season (twice a week from July, and the Fourth)`);

// WHERE: in the lake, off the Manufactures Building's east front, out from the shore.
const { e, n } = F.FIREWORKS_1893.platform;
assert.ok(ground(e, n) < -1, `the platform stands in the lake (${ground(e, n).toFixed(2)} m)`);
const man = doc.fair_districts.flatMap((d) => d.buildings).find((b) => b.id === 'manufactures_liberal_arts');
const pts = man.parts[0].pts, mid = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
assert.ok(e > Math.max(...pts.map((p) => p[0])) + 150 && Math.abs(n - mid[1]) < 200, 'east of Manufactures, not in the Basin');
let shore = e; while (shore > e - 600 && ground(shore, n) < 0) shore -= 5;
assert.ok(e - shore > 150 && e - shore < 450, `${e - shore} m out from the shore`);

// The bursts are the recording's reports: in order, inside the loop, the loop as long as the delivery.
const catalog = JSON.parse(await readFile(new URL('../renderers/web/audio/catalog.json', import.meta.url)));
for (const role of ['show', 'finale']) {
  const list = F.FIREWORK_BURSTS[role], id = role === 'show' ? 'fireworks-1893' : 'fireworks-finale-1893';
  const asset = catalog.assets.find((a) => a.id === id);
  assert.ok(asset, id);
  assert.ok(Math.abs(asset.duration_s - F.FIREWORK_BURSTS.loop_s) < .01, `${id}: the loop is the delivery's length`);
  assert.ok(list.every(([t, db], i) => t >= 0 && t < F.FIREWORK_BURSTS.loop_s && db < 0 && (i === 0 || t > list[i - 1][0])), `${role}: onsets in order`);
  // Read again from the delivered MP3 when ffmpeg is at hand: each burst on a report (within 60 ms).
  let pcm = null;
  try {
    pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', new URL(`../renderers/web/audio/${asset.url}`, import.meta.url).pathname,
      '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 64 << 20 });
  } catch { pcm = null; }
  if (pcm) {
    const x = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength >> 2), hop = 480;
    const le = []; for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j++) s += x[j] * x[j]; le.push(10 * Math.log10(s / hop + 1e-12)); }
    for (const [t] of list) {
      const i = Math.round(t * 100);
      const rise = Math.max(...[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((k) => (le[i + k] ?? -120) - (le[i + k - 5] ?? -120)));
      assert.ok(rise > 6, `${role} ${t}: a report in the recording (rise ${rise.toFixed(1)} dB)`);
    }
  }
  console.log(`${role}: ${list.length} bursts in ${F.FIREWORK_BURSTS.loop_s} s${pcm ? ', each on a report in the delivery' : ''}`);
}

// The layer: hidden off show nights; on a show night shells go up and burst on the recording's onsets.
setMotionChoice('full');
const fw = F.createFireworks1893({ ground, detail: 'full' });
const [points] = fw.meshes;
fw.update(.05, '20:30', '1893-07-08');
assert.equal(points.visible, false, 'hidden before the show');
assert.equal(fw.state.on, false);
fw.update(.05, '21:00', '1893-07-08');
assert.ok(points.visible && fw.state.on && fw.state.clock < 1, 'the show begins at nine');
let highest = 0, burstAt = [];
const pos = points.geometry.attributes.position.array, bright = points.geometry.attributes.aBright.array;
let last = fw.state.live;
for (let i = 0; i < 26 * 30; i++) {
  const before = fw.state.clock;
  fw.update(1 / 30, '21:00', '1893-07-08');
  for (let k = 0; k < bright.length; k++) if (bright[k] > 0) highest = Math.max(highest, pos[k * 3 + 1]);
  if (fw.state.live > last + 40) burstAt.push(before);
  last = fw.state.live;
}
assert.ok(highest > 120 && highest < 330, `bursts 120-330 m over the lake (${highest.toFixed(0)} m)`);
assert.ok(fw.state.shells >= F.FIREWORK_BURSTS.show.length, `${fw.state.shells} shells in the first loop`);
const firsts = F.FIREWORK_BURSTS.show.map(([t]) => t);
assert.ok(burstAt.length >= 8 && burstAt.every((t) => firsts.some((o) => Math.abs(o - t) < .1 || Math.abs(o + F.FIREWORK_BURSTS.loop_s - t) < .1)),
  `each burst on a report (${burstAt.map((t) => t.toFixed(2)).join(' ')})`);
// The last minute is the finale.
fw.update(.05, '21:59:10', '1893-07-08');
assert.ok(fw.state.finale, 'the finale in the last minute');
// Over: the stars burn out and the layer hides.
for (let i = 0; i < 200; i++) fw.update(.05, '22:00', '1893-07-08');
assert.equal(fw.state.on, false); assert.equal(points.visible, false, 'hidden once the last stars are out');
// Joined part way: the clock is the minutes since nine.
const late = F.createFireworks1893({ ground, detail: 'light' });
late.update(.05, '21:30', '1893-07-08');
assert.ok(Math.abs(late.state.clock - 1800) < 1, `joined at 21:30, the show 30 minutes in (${late.state.clock})`);
// Reduced motion: nothing drawn.
setMotionChoice('reduce');
const still = F.createFireworks1893({ ground });
for (let i = 0; i < 120; i++) still.update(1 / 30, '21:10', '1893-07-08');
assert.equal(still.state.live, 0, 'reduced motion: no stars');
assert.equal(still.meshes[1].visible, false, 'reduced motion: no set pieces');
setMotionChoice('full');

// T-4431: the set pieces. The Fourth fires the whole programme (Washington in fire, the 1492/1893 arms,
// the balloon and the flag, the wheel, the jerbs); a regular night a shorter one; the buoys burn all show.
const P = F.FIREWORKS_1893.pieces;
const has = (m, d, k) => F.piecesAt(m, d).includes(k);
assert.ok(has(32, '1893-07-04', 'washington') && has(45, '1893-07-04', 'arms') && has(8, '1893-07-04', 'flag'), 'the Fourth: portrait, arms, flag');
assert.ok(has(32, '1893-10-09', 'washington'), 'a named night takes the full programme');
assert.ok(!Object.values(P.regular).length || !F.piecesAt(32, '1893-07-08').includes('washington'), 'no portrait on a regular night');
assert.ok(has(36, '1893-07-08', 'arms') && has(21, '1893-07-08', 'wheel'), 'a regular night: the wheel and the arms');
for (const prog of Object.values(P)) for (const [k, [a, b]] of Object.entries(prog)) assert.ok(a >= 0 && b > a && b <= 59, `${k}: inside the hour, before the finale`);
const { FIRE_PIECES } = await import('../renderers/web/js/fireworks-pieces-1893.js');
for (const [k, min] of [['washington', 1500], ['arms', 800], ['flag', 1000]]) {
  const p = FIRE_PIECES[k];
  assert.ok(p.c.length >= min && p.xy.length === 2 * p.c.length && p.c.every((c) => c <= 4), `${k}: ${p.c.length} lances`);
}
// The flag is the Herald's 100 yards long; the portrait's lances are mostly gold, framed in white.
const span = (p) => { let a = Infinity, b = -Infinity; for (let i = 0; i < p.c.length; i++) { a = Math.min(a, p.xy[2 * i]); b = Math.max(b, p.xy[2 * i]); } return (b - a) / 10; };
assert.ok(Math.abs(span(FIRE_PIECES.flag) - 91.4) < 2, `the flag ${span(FIRE_PIECES.flag).toFixed(1)} m long`);
// The buoys float on the lake, east of the shore, from the Peristyle's end to the North Pier.
const b = F.FIREWORKS_1893.buoys;
for (let k = 0; k < b.count; k += 7) {
  const t = k / (b.count - 1), bow = Math.sin(Math.PI * t) * (b.bow - Math.abs(b.from[0] - b.to[0]));
  const be = b.from[0] + (b.to[0] - b.from[0]) * t + Math.max(0, bow), bn = b.from[1] + (b.to[1] - b.from[1]) * t;
  assert.ok(ground(be, bn) < 0, `buoy ${k} on the water (${be.toFixed(0)}, ${bn.toFixed(0)}: ${ground(be, bn).toFixed(2)} m)`);
}
// Drawn: on the Fourth at 21:27 (32 minutes in) the portrait burns and the shells go on.
const fourth = F.createFireworks1893({ ground, detail: 'full' });
for (let i = 0; i < 30; i++) fourth.update(1 / 30, '21:27', '1893-07-04');
const pieces = fourth.meshes[1], pb = pieces.geometry.attributes.aBright.array;
let lit = 0; for (const v of pb) if (v > 0) lit++;
assert.ok(pieces.visible && fourth.state.pieces.includes('washington') && lit > 1500, `the portrait burning (${lit} lances lit)`);
assert.ok(fourth.state.live > 0, 'the shells go on round it');
// The hour picked again in the middle of the show: the clock follows it, and the arms burn at 21:40.
for (let i = 0; i < 30; i++) fourth.update(1 / 30, '21:40', '1893-07-04');
assert.ok(Math.abs(fourth.state.clock - 45 * 60) < 5 && fourth.state.pieces.includes('arms') && !fourth.state.pieces.includes('washington'), `rejoined at 21:40 (${fourth.state.clock.toFixed(0)} s, ${fourth.state.pieces})`);
console.log(`set pieces OK: Fourth ${Object.keys(P.full).join(', ')}; regular ${Object.keys(P.regular).join(', ')}`);
console.log(`fireworks 1893 OK: ${nights} show nights, platform ${(e - shore).toFixed(0)} m out, bursts to ${highest.toFixed(0)} m`);
