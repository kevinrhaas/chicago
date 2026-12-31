#!/usr/bin/env node
/** The 1871 rails, park drives, walks and pond banks are drawn as bends (curve-line-1871.js).
 *
 * The records give each as points; the renderer drew the straight lines between them, so rails had
 * an elbow every few metres and a drive was a row of oblong slabs. Held here, on the real records:
 * no recorded point is moved (the drawn line passes within a hand of each), no elbow is left on a
 * rail, the ribbons of a horse track meet corner to corner, a railway rail's pieces keep to the
 * track and cost fewer triangles than a piece every 5 m did, no drive runs over a tree or further
 * over a pond than it was recorded, and no other year's ground is touched.
 *
 *   node tools/test_curve_lines_1871.mjs [--self-test]
 *
 * --self-test: the checks must fail on the lines as recorded and on ribbons left unmitred.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const C = await import('../renderers/web/js/curve-line-1871.js');
const H = await import('../renderers/web/js/horse-railway-1871.js');
const SELF = process.argv.includes('--self-test');
const json = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url)));
const deg = (a, b, c) => Math.abs(C.turnAt(a, b, c)) * 180 / Math.PI;
const toSeg = (p, a, b) => {
  const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0;
  return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t);
};
/* (Jefferson Park's one hairpin notch, a scan's slip, is the 1.1 m) */
const inside = (pts, [e, n]) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** The farthest any of `pts` lies from the line `drawn`. */
const strays = (pts, drawn) => Math.max(...pts.map((p) => {
  let d = Infinity;
  for (let i = 1; i < drawn.length; i++) d = Math.min(d, toSeg(p, drawn[i - 1], drawn[i]));
  return d;
}));

const horse = json('transport/horse_railways_1871.json');
/** Each rail's drawn line, rebuilt from the pieces the renderer lays. */
const linesOf = (pieces) => {
  const by = new Map();
  for (const pc of pieces) { const r = +pc.key.split(':')[0]; if (!by.has(r)) by.set(r, [pc.p]); by.get(r).push(pc.q); }
  return by;
};
function checkHorse(pieces) {
  let worst = 0, stray = 0;
  for (const [r, line] of linesOf(pieces)) {
    for (let i = 1; i < line.length - 1; i++) worst = Math.max(worst, deg(line[i - 1], line[i], line[i + 1]));
    stray = Math.max(stray, strays(horse.rails[r].pts, line));
  }
  assert.ok(worst < 6, `an elbow of ${worst.toFixed(1)} degrees in a horse railway's rail`);
  assert.ok(stray < 0.12, `a horse railway's recorded point ${stray.toFixed(3)} m off its rail`);
  return { worst, stray };
}
/** Neighbouring pieces of a rail share both corners of their ends. */
function checkMitred(pieces) {
  let gap = 0;
  const right = (pc) => { const x = pc.q[0] - pc.p[0], y = pc.q[1] - pc.p[1], l = Math.hypot(x, y); return [y / l, -x / l]; };
  for (let i = 1; i < pieces.length; i++) {
    const a = pieces[i - 1], b = pieces[i];
    if (a.key.split(':')[0] !== b.key.split(':')[0]) continue;
    const m = a.qm ?? right(a), k = b.pm ?? right(b);
    gap = Math.max(gap, Math.hypot(m[0] - k[0], m[1] - k[1]) * 0.75);
  }
  assert.ok(gap < 0.002, `a wedge of ${(gap * 1000).toFixed(0)} mm between two lengths of rail`);
}

/* the steam railways: the path as railway.js makes it (level bed), its pieces by railStations */
const rail = json('railway/1871.json');
function pathAt(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = cum[cum.length - 1];
  const locate = (s) => {
    s = Math.max(0, Math.min(length, s)); let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const f = (s - cum[lo]) / Math.max(cum[hi] - cum[lo], 1e-9);
    return [line[lo][0] + (line[hi][0] - line[lo][0]) * f, line[lo][1] + (line[hi][1] - line[lo][1]) * f];
  };
  return { length, at: (s) => {
    const p = locate(s), a = locate(s - 2.5), b = locate(s + 2.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { e: p[0], n: p[1], te: (b[0] - a[0]) / l, tn: (b[1] - a[1]) / l, y: 0 };
  } };
}
function checkRail(round) {
  let stray = 0, elbow = 0, pieces = 0, fives = 0, where = '';
  for (const t of rail.tracks) {
    const line = round(t.centreline_local_m), p = pathAt(line);
    for (let k = 0; k < t.centreline_local_m.length; k++) {   // near its own place along the track
      const v = t.centreline_local_m[k]; let d = Infinity;
      for (let i = 1; i < line.length && d > 1e-6; i++) if (Math.abs(line[i][0] - v[0]) < 12 && Math.abs(line[i][1] - v[1]) < 12) d = Math.min(d, toSeg(v, line[i - 1], line[i]));
      if (d > stray) { stray = d; where = `${t.id} ${v}`; }
    }
    for (let i = 1; i < line.length - 1; i++) elbow = Math.max(elbow, deg(line[i - 1], line[i], line[i + 1]));
    const st = C.railStations(p.at, 0, p.length, { off: 0.008, turn: 2 });
    pieces += st.length - 1; fives += Math.ceil(p.length / 5);
  }
  assert.ok(elbow < 2.5, `an elbow of ${elbow.toFixed(1)} degrees in a railway's rail`);
  assert.ok(stray < 0.13, `a railway's recorded point ${stray.toFixed(3)} m off its rail (${where})`);
  assert.ok(pieces < fives, `${pieces} pieces of rail for ${fives}`);
  return { stray, pieces, fives };
}

/* the parks */
const doc = json('landmarks/1871.json');
const trees = json('context/1871/parks_1871_trees.json').parks.flatMap((p) => p.trees ?? []);
const WAY = /^(drive|park_path|walk)$/;
function checkParks(drawn) {
  let changed = 0;
  for (let i = 0; i < doc.grounds.length; i++) {
    const a = doc.grounds[i], b = drawn.grounds[i];
    if (a === b) continue;
    changed++;
    for (const t of trees) assert.ok(!b.polys.some((p) => WAY.test(p.kind) && inside(p.pts, t)) || a.polys.some((p) => WAY.test(p.kind) && inside(p.pts, t)), `${a.id}: a tree stands in a drive`);
    for (const [k, p] of a.polys.entries()) {
      if (p.kind !== 'pond') continue;
      const q = b.polys.filter((x) => x.kind === 'pond')[a.polys.slice(0, k).filter((x) => x.kind === 'pond').length];
      const ring = [...q.pts, q.pts[0]];
      let turn = 0;
      for (let j = 1; j < ring.length - 1; j++) if (p.pts.length > 9) turn += deg(ring[j - 1], ring[j], ring[j + 1]) > 50 ? 1 : 0;
      assert.ok(turn <= 6, `${a.id}: ${turn} square corners on a pond's bank`);
      assert.ok(strays(p.pts, ring) < 1.1, `${a.id}: a recorded bank point ${strays(p.pts, ring).toFixed(2)} m off its bank`);
    }
    const cover = (g) => { let c = 0; for (const p of g.polys.filter((x) => x.kind === 'pond')) {
      const xs = p.pts.map((x) => x[0]), ys = p.pts.map((x) => x[1]), ways = g.polys.filter((x) => WAY.test(x.kind)), decks = g.polys.filter((x) => x.kind === 'bridge');
      for (let e = Math.min(...xs); e < Math.max(...xs); e++) for (let n = Math.min(...ys); n < Math.max(...ys); n++) if (inside(p.pts, [e, n]) && !decks.some((w) => inside(w.pts, [e, n])) && ways.some((w) => inside(w.pts, [e, n]))) c++;
    } return c; };
    assert.ok(cover(b) <= cover(a) + 6, `${a.id}: ways over open water, ${cover(b)} m2 for ${cover(a)}`);
  }
  assert.equal(changed, 6, 'the six traced grounds, and no other');
  // Groveland's loop is one ring: each length begins on the corners the last ended on
  const loop = drawn.grounds.find((g) => g.id === 'groveland_park_ground_1871').polys.filter((p) => p.kind === 'drive');
  loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length];
    assert.ok(Math.hypot(p.pts[1][0] - q.pts[0][0], p.pts[1][1] - q.pts[0][1]) < 1e-6 && Math.hypot(p.pts[2][0] - q.pts[3][0], p.pts[2][1] - q.pts[3][1]) < 1e-6, 'Groveland Park: a notch in the carriage loop'); });
}

const pieces = H.trackPieces(horse);
const railRound = (l) => C.roundBends(l, { step: 1, least: 1 });
if (SELF) {
  const plain = horse.rails.flatMap((r, i) => r.pts.slice(1).map((q, k) => ({ key: `${i}:${k}:0`, p: r.pts[k], q })));
  assert.throws(() => checkHorse(plain), /elbow/);
  assert.throws(() => checkMitred(pieces.map((p) => ({ ...p, pm: null, qm: null }))), /wedge/);
  assert.throws(() => checkRail((l) => l), /elbow/);
  assert.throws(() => checkParks(doc), /six traced grounds/);
  assert.throws(() => checkParks({ ...doc, grounds: doc.grounds.map((g) => (g.id === 'jefferson_park_ground_1871' ? { ...g } : g)) }), /square corners/);
  console.log('curve lines | self-test PASS: recorded lines, unmitred ribbons and untouched parks are all caught');
} else {
  const h = checkHorse(pieces); checkMitred(pieces);
  const r = checkRail(railRound);
  checkParks(C.curveGrounds(doc));
  const other = { ...doc, scene: '1904' };
  assert.equal(C.curveGrounds(other), other, 'another year keeps its ground');
  console.log(`curve lines | PASS: horse rails turn at most ${h.worst.toFixed(1)} degrees a joint, ${(h.stray * 100).toFixed(1)} cm off a recorded point at most; railway rails ${(r.stray * 100).toFixed(1)} cm, in ${r.pieces} pieces for ${r.fives}`);
}
