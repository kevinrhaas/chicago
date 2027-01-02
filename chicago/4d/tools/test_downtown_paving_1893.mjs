#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The downtown paving: every street in the document is laid from curb to wall, once, with no grass
// between a front and its street, and the residential and southern streets are left alone.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { layDowntown, subtract } = await import('../renderers/web/js/downtown-paving-1893.js');
const { walkAxes } = await import('../renderers/web/js/downtown-transit-1893.js');
const doc = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json', import.meta.url)));
const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
const size = (p) => Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0) / 2);
const cut = subtract(square, [{ pts: [[4, 4], [6, 4], [6, 6], [4, 6]], box: [4, 4, 6, 6] }]);
assert.ok(Math.abs(cut.reduce((a, p) => a + size(p), 0) - 96) < 1e-9);

for (const detail of ['full', 'light']) {
  const laid = layDowntown(doc, () => 4, null, detail);
  assert.ok([...laid.batches].every(id => /^downtown_/.test(id)) && laid.batches.size >= 2, 'only the downtown rows are paved');
  const top = (mesh) => {
    const { position: p, normal: n } = mesh.geometry.attributes, i = mesh.geometry.index.array, out = [];
    for (let j = 0; j < i.length; j += 3) if (n.getY(i[j]) > .5) out.push([0, 1, 2].map(k => [p.getX(i[j + k]), -p.getZ(i[j + k])]));
    assert.ok(p.array.every(Number.isFinite));
    return out;
  };
  const [road, walk, yard] = laid.meshes.slice(0, 3).map(top);
  const grid = (list) => { const m = new Map(); for (const t of list) { const x = t.map(q => q[0]), y = t.map(q => q[1]);
    for (let a = Math.floor(Math.min(...x) / 20); a <= Math.max(...x) / 20; a++) for (let b = Math.floor(Math.min(...y) / 20); b <= Math.max(...y) / 20; b++) { const k = a + ',' + b; m.has(k) ? m.get(k).push(t) : m.set(k, [t]); } } return m; };
  const count = (m, [x, y]) => (m.get(Math.floor(x / 20) + ',' + Math.floor(y / 20)) ?? []).filter(t => { const s = t.map((p, k) => { const q = t[(k + 1) % 3]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); }); return s.every(v => v > 0) || s.every(v => v < 0); }).length;
  const [roads, walks, yards] = [road, walk, yard].map(grid);
  const lines = doc.downtown_transit.filter(s => s.kind === 'cable').flatMap(s => walkAxes(s, doc.downtown_transit));
  const onLine = ([x, y]) => lines.some(({ a, b, width, inset = 6.5 }) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l, d = Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l; return s > inset && s < l - inset && d > 6 && d < width; });
  const indoors = ([x, y]) => [...doc.downtown_fronts, ...doc.south_fronts].some(({ pts }) => pts.every((a, k) => { const b = pts[(k + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; }));
  let paved = 0, twice = 0, tried = 0;
  for (const batch of doc.batches.filter(b => laid.batches.has(b.id))) for (const [e, n, u, v] of batch.rows) {
    const l = Math.hypot(u - e, v - n), t = [(u - e) / l, (v - n) / l];
    for (let s = 14.3; s < l - 14; s += 6.1373) for (const d of [-9.17, -7.31, -6.77, -3.13, 2.71, 6.83, 7.57, 9.03]) {
      const p = [e + s * t[0] + d * t[1], n + s * t[1] - d * t[0]], street = count(roads, p), stone = count(walks, p) + onLine(p);
      tried++; if (street + stone || indoors(p)) paved++; else if (process.env.SHOW) console.log(batch.id, p.map(Math.round), d); if (street + stone > 1) twice++;
      assert.ok(Math.abs(d) > 6 ? !street : street, 'the curb stands six metres out at ' + p);
    }
  }
  assert.equal(paved, tried); assert.ok(twice / tried < .002, 'laid twice at ' + twice);
  // The ground a pace before the middle of each street front is stone, and beside it there is no lawn.
  // A face on the edge of the district looks at no mapped street; the map ends there.
  const rows = doc.batches.filter(b => laid.batches.has(b.id)).flatMap(b => b.rows);
  const faces = (p, [x, y]) => rows.some(([e, n, u, v]) => {
    const l = Math.hypot(u - e, v - n), t = [(u - e) / l, (v - n) / l], den = x * t[1] - y * t[0]; if (Math.abs(den) < .5) return false;
    const far = ((e - p[0]) * t[1] - (n - p[1]) * t[0]) / den, along = (p[0] + x * far - e) * t[0] + (p[1] + y * far - n) * t[1];
    return far > 0 && far < 16 && along > -46 && along < l + 46;
  });
  let seen = 0;
  for (const f of doc.downtown_fronts) for (const k of f.faces ?? []) {
    const a = f.pts[k], b = f.pts[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = [(a[0] + b[0]) / 2 + (b[1] - a[1]) / l * .5, (a[1] + b[1]) / 2 - (b[0] - a[0]) / l * .5];
    if (!faces(p, [(b[1] - a[1]) / l, -(b[0] - a[0]) / l])) continue;
    seen++;
    assert.ok(count(walks, p) || count(yards, p) || onLine(p) || count(roads, p), 'grass before ' + f.id);
  }
  assert.ok(seen > 150, 'street fronts checked: ' + seen);
  for (const p of laid.lamps) assert.equal(count(roads, p), 0, 'a lamp stands in the road');
  assert.ok(laid.triangles < (detail === 'full' ? 60000 : 20000));
  console.log('Downtown paving', detail, Math.round(laid.triangles), 'triangles,', laid.decks.length, 'walks,', laid.lamps.length, 'lamps');
}
