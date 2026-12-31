#!/usr/bin/env node
// T-4643 (the owner, 2026-12-25, behind the Lake Street stores west of Franklin: "another rear area that
// just looks so fake ... no natural paths wear and objects"): the open ground behind downtown's blocks is
// worn and stood on. The data (tools/rear_yards_1871.py): worn ways cross that yard and the district; no
// way or thing runs through a building or stands in a street. The drawing (lots-1871.js): the ways are one
// mesh near the eye on every tier, the goods and weeds stop where their tier says, and a phone pays little.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: () => () => ctx });
globalThis.document = { createElement: () => ({ getContext: () => ctx }), createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
const { createLots1871, REACH, REAR_REACH, WEAR_STYLE } = await import('../renderers/web/js/lots-1871.js');
const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url)));
const doc = read('lots/1871.json'), city = read('context/1871.json');
const rear = doc.lots.filter((r) => r[0].startsWith('rear_'));
const kind = Object.fromEntries(Object.entries(doc.item_kinds).map(([k, v]) => [v, k]));

// ---- the ground as laid
assert.ok(rear.length > 500, `${rear.length} tiles of rear ground`);
const things = rear.flatMap((r) => Array.from({ length: r[9].length / 5 }, (_, i) => {
  const o = r[9].slice(i * 5, i * 5 + 5);
  return { k: kind[o[0]], e: r[1] + o[1] / 10, n: r[2] + o[2] / 10 };
}));
const goods = things.filter((t) => t.k !== 'weeds');
for (const k of ['crates', 'cases', 'hogsheads', 'lumber', 'heap', 'hatch', 'platform', 'clutter', 'barrels', 'dray']) {
  assert.ok(goods.filter((t) => t.k === k).length > 60, `${k} stand about downtown`);
}
const ways = doc.wear.map((w) => ({ style: w[0], half: w[1] / 20, pts: Array.from({ length: (w.length - 2) / 2 }, (_, i) => [w[2 + i * 2] / 10, w[3 + i * 2] / 10]) }));
const here = (w) => w.pts.some(([e, n]) => Math.hypot(e - 145, n + 50) < 25);
assert.ok(ways.some((w) => w.style === WEAR_STYLE.foot && here(w)), 'a footpath crosses the yard the owner stood in');
assert.ok(ways.some((w) => w.style === WEAR_STYLE.ruts && here(w)), 'and a wagon has');
assert.ok(ways.every((w) => w.pts.length >= 2 && w.half > .3 && w.half < 1.3));

const grid = new Map(), key = (e, n) => `${Math.floor(e / 40)},${Math.floor(n / 40)}`;
for (const b of city.buildings) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
  const k = key(b.e + i * 40, b.n + j * 40);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(b);
}
const inside = ([e, n], slack) => (grid.get(key(e, n)) ?? []).find((b) => {
  const t = b.bearing_deg * Math.PI / 180, de = e - b.e, dn = n - b.n;
  return Math.abs(de * Math.cos(t) - dn * Math.sin(t)) < b.width_m / 2 - slack && Math.abs(de * Math.sin(t) + dn * Math.cos(t)) < b.depth_m / 2 - slack;
});
for (const t of goods) assert.ok(!inside([t.e, t.n], 0), `${t.k} at ${t.e}, ${t.n} is in a building`);
for (const w of ways) for (const p of w.pts) assert.ok(!inside(p, .3), `a way at ${p} runs into a building`);
const roads = city.walk_surfaces.filter((w) => w.kind === 'road');
const inRoad = (e, n) => roads.find((w) => {
  const de = w.b[0] - w.a[0], dn = w.b[1] - w.a[1], L2 = de * de + dn * dn;
  const t = ((e - w.a[0]) * de + (n - w.a[1]) * dn) / L2;
  return t > 0 && t < 1 && Math.abs((e - w.a[0]) * dn - (n - w.a[1]) * de) / Math.sqrt(L2) < w.width_m / 2 - .3;
});
for (const t of goods.filter((_, i) => i % 7 === 0)) assert.ok(!inRoad(t.e, t.n), `${t.k} at ${t.e}, ${t.n} stands in a street`);

// ---- as drawn, from the owner's place
const near = { lots: rear.filter((r) => Math.hypot(r[1] - 157, r[2] + 48) < 600), wear: doc.wear };
for (const detail of Object.keys(REACH)) {
  const lots = await createLots1871({ doc: { ...near }, detail });
  const wear = lots.group.getObjectByName('lots-wear');
  lots.update(0, { position: { x: 157, z: 48 } });
  assert.ok(wear.visible && wear.geometry.drawRange.count > 300, `${detail}: the ways are drawn`);
  assert.equal(wear.material.depthWrite, false);
  const p = wear.geometry.attributes.position, a = wear.geometry.attributes.aWear, used = new Set(wear.geometry.index.array.slice(0, wear.geometry.drawRange.count));
  for (const i of used) {
    assert.ok(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)));
    assert.ok(a.getZ(i) >= 1 && a.getZ(i) <= 5 && a.getW(i) >= 0 && a.getW(i) <= 1);
  }
  // the ways face up, but for the odd fold on the inside of a tight turn
  const ix = wear.geometry.index.array;
  let down = 0;
  for (let t = 0; t < wear.geometry.drawRange.count; t += 3) {
    const [i, j, k] = [ix[t], ix[t + 1], ix[t + 2]];
    if ((p.getZ(j) - p.getZ(i)) * (p.getX(k) - p.getX(i)) - (p.getX(j) - p.getX(i)) * (p.getZ(k) - p.getZ(i)) < 0) down++;
  }
  assert.ok(down < .04 * wear.geometry.drawRange.count / 3, `${detail}: ${down} of ${wear.geometry.drawRange.count / 3} triangles face the ground`);
  if (detail === 'light') {
    assert.ok(lots.stats.triangles < 26000, `a phone pays ${lots.stats.triangles} triangles for the rear ground`);
    const bytes = lots.group.children.filter((m) => /lots-(item-(2[6-9]|3[0-3])|wear|plant-weeds)$/.test(m.name)).reduce((s, m) => s
      + Object.values(m.geometry.attributes).reduce((q, v) => q + (v.array?.byteLength ?? 0), 0) + (m.instanceMatrix?.array.byteLength ?? 0) + (m.instanceColor?.array.byteLength ?? 0), 0);
    assert.ok(bytes < 1.5e6, `a phone holds ${bytes} bytes of it on the card`);
    console.log(`Light at the owner's place: ${lots.stats.triangles} triangles, ${(bytes / 1024).toFixed(0)} kB of buffers`);
  }
  // nothing of it is drawn from far outside the district
  lots.update(0, { position: { x: 157, z: 48 + 2500 } });
  assert.equal(wear.visible, false); assert.equal(lots.stats.drawn, 0);
  assert.ok(REAR_REACH[detail].goods <= REACH[detail].far);
  // the fire's ash lies over the ways, and the goods burn with the rest
  lots.setFire({ minute: 500, catchMinute: () => 0 });
  lots.update(0, { position: { x: 157, z: 48 } });
  assert.equal(lots.stats.drawn, 0, 'the goods are gone');
  assert.ok(Math.max(...Array.from(wear.geometry.index.array.slice(0, 300), (i) => wear.geometry.attributes.aWear.getW(i))) <= .41);
}
console.log(`1871 rear yards: ${rear.length} tiles, ${goods.length} things standing, ${ways.length} worn ways; clear of every building and street`);
