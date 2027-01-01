#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** The horse-car rails over the 1871 street bridges, and the planks where each street meets its bridge.
 *
 * Kevin, 2026-12-25, on the Clark Street bridge: "the railway fades as you walk over it here". A rail
 * was laid as one straight ribbon between recorded points, and where the point at the deck's edge fell a
 * hair short of the deck, four centimetres higher, the ribbon began at the street's height and ran under
 * the planks to the next point. And a strip of the lawn below showed across the street at the
 * deck's edge. Held here, on the real records: no rail or horse path lies under the street, the apron
 * or the deck it crosses, on any bridge that carries one; every street bridge has an apron at both ends
 * that meets its deck and its street; the light tier's rails cover what is under them.
 *
 *   node tools/test_bridge_rails_1871.mjs [--self-test]
 *
 * --self-test: the check must fail on the rails as they were laid (no apron, a straight ribbon a piece)
 * and on straight ribbons laid over the aprons, which would hang over the paving. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url), js = new URL('renderers/web/js/', here).href;
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const R = await import(js + 'horse-railway-1871.js');
const A = await import(js + 'bridge-aprons-1871.js');
const { buildRailSpanGeometry, railSwingRows } = await import(js + 'swing-bridges-1871.js');
const { loadHeightfield } = await import('./measure_anchors.mjs');
const { roadHeightOf } = await import(js + 'town-1871.js');
const { surfaceIndex } = await import(js + 'surface-index-1871.js');
const read = p => JSON.parse(fs.readFileSync(new URL(p, here), 'utf8'));
const city = read('data/context/1871.json'), doc = read('data/transport/horse_railways_1871.json');
const SELF = process.argv.includes('--self-test');

const decks = city.walk_decks.filter(d => d.kind === 'bridge'), aprons = A.bridgeAprons(city);
const within = (e, n, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
// as main.js roadHeight1871 reads it
const road = roadHeightOf(city.walk_surfaces);
const bare = (e, n) => decks.find(d => within(e, n, d.pts))?.y ?? road(e, n) ?? 3.23;   // until 2026-12-25
const ground = (e, n) => decks.find(d => within(e, n, d.pts))?.y ?? A.apronHeight(aprons, e, n) ?? road(e, n) ?? 3.23;

// every street bridge has its two aprons, from its deck's height to the street's
assert.equal(aprons.length, decks.length * 2, 'an apron at each end of every bridge');
const floors = surfaceIndex(aprons, 64);
for (const a of aprons) {
  const d = decks.find(x => a.id.startsWith(`${x.id}:`));
  assert.equal(a.y, d.y, `${a.id}: meets its deck`);
  assert.ok(a.y1 > city.surface_heights_m.road && a.y1 < city.surface_heights_m.road + 0.01, `${a.id}: comes down to the street`);
  const m = [(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2];
  assert.ok(!within(...m, d.pts), `${a.id}: runs out from the deck, not over it`);
  assert.ok(Math.abs(floors.heightAt(...m) - A.apronHeight(aprons, ...m)) < 1e-6, `${a.id}: a walker and a team stand at one height`);
}
const like = new THREE.PlaneGeometry(1, 1);
like.setAttribute('_confidence', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
for (const part of [like, like.toNonIndexed()]) {
  const g = A.apronGeometry(THREE, aprons, part), p = g.getAttribute('position');
  assert.deepEqual(Object.keys(g.attributes).sort(), Object.keys(part.attributes).sort(), 'the crossings\' own attributes');
  const ix = g.index ? [...g.index.array] : [...Array(p.count).keys()];
  assert.equal(ix.length, aprons.length * 6, 'two triangles an apron');
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, ix[t + k]));
    assert.ok(b.sub(a).cross(c.sub(a)).y > 0, 'an apron faces the sky');
  }
}

// how far (m of track, over each bridge and the street before it) a ribbon lies under the ground it crosses, or hangs over it
function astray(pieces, ground) {
  const by = new Map(decks.map(d => [d.id, { track: 0, under: 0, over: 0 }]));
  for (const pc of pieces) {
    const L = Math.hypot(pc.q[0] - pc.p[0], pc.q[1] - pc.p[1]), ya = ground(...pc.p), yb = ground(...pc.q);
    const mid = [(pc.p[0] + pc.q[0]) / 2, (pc.p[1] + pc.q[1]) / 2];
    const far = d => Math.min(...d.pts.map(p => Math.hypot(p[0] - mid[0], p[1] - mid[1])));
    const near = decks.filter(d => far(d) < 200).sort((x, y) => far(x) - far(y));
    if (!near.length) continue;
    const n = Math.max(2, Math.ceil(L / 0.05));
    for (let k = 0; k < n; k++) {
      const f = (k + .5) / n, e = pc.p[0] + (pc.q[0] - pc.p[0]) * f, m = pc.p[1] + (pc.q[1] - pc.p[1]) * f;
      const deck = near.find(x => within(e, m, x.pts)), row = by.get((deck ?? near[0]).id), off = ya + (yb - ya) * f - ground(e, m);
      if (deck) row.track += L / n;
      if (off < -0.0035) row.under += L / n;   // the horse path is laid 4 mm over the ground
      if (off > 0.0035) row.over += L / n;
    }
  }
  return new Map([...by].filter(([, r]) => r.track > 1));
}
const BRIDGES = ['clark_street_bridge', 'madison_street_bridge', 'randolph_street_bridge'];
const laid = R.trackPieces(doc), pieces = R.piecesOnGround(laid, ground);
if (SELF) {
  const was = astray(laid, bare), hung = astray(laid, ground);
  for (const id of BRIDGES) {
    assert.ok(was.get(id)?.under > 5, `${id}: refuses the rails as they were laid`);
    assert.ok(hung.get(id)?.over > 5, `${id}: refuses straight ribbons up to the aprons`);
  }
  console.log(`test_bridge_rails_1871 | self-test: refuses the rails as they were laid (${BRIDGES.map(id => `${id} ${was.get(id).under.toFixed(1)} m under`).join(', ')}) and uncut ribbons over the aprons`);
  process.exit(0);
}
const over = astray(pieces, ground);
assert.deepEqual([...over.keys()].sort(), BRIDGES, 'the bridges the horse cars cross');
for (const [id, r] of over) assert.ok(r.under < 0.1 && r.over < 0.1, `${id}: ${r.under.toFixed(2)} m of rail under the ground, ${r.over.toFixed(2)} m hung over it`);
// only the pieces that meet a bridge are cut, and the cut ones still run end to end
const kept = new Set(pieces), length = p => Math.hypot(p.q[0] - p.p[0], p.q[1] - p.p[1]);
assert.ok(laid.filter(p => !kept.has(p)).length < 40, 'the rest of the city\'s pieces are laid as they were');
const run = list => list.reduce((s, p) => s + length(p), 0);
assert.ok(Math.abs(run(pieces) - run(laid)) < 1e-3, 'no track is lost');
for (const p of pieces) assert.ok(length(p) > 0.0195, `${p.key}: long enough to draw`);

// T-4944. Each handrail post on a railway swing span stands on a tie.
// Probe the underside at both outside corners of every post on both sides.
const field = await loadHeightfield('e1871_prefire');
const spans = railSwingRows(read('data/railway/1871.json'), (e, n) => field.contains(e, n) ? field.sample(e, n) : 0);
assert.ok(spans.some(r => r.rail.tracks.includes('cnw_wells_a')), 'Kinzie swing span');
for (const r of spans) {
  const g = buildRailSpanGeometry(r), p = g.attributes.position, mesh = new THREE.Mesh(g);
  for (const side of [-1, 1]) {
    const outer = side * (Math.max(...r.rail.offsets) + r.rail.gauge / 2 + 0.9 + 0.035);
    const heads = new Set(), feet = new Set();
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getZ(i) - outer) > 0.001) continue;
      const y = p.getY(i) - r.y;
      if (Math.abs(y - 1.05) < 0.001) heads.add(p.getX(i));
      if (Math.abs(y - 0.12) < 0.001) feet.add(p.getX(i));
    }
    assert.equal(heads.size, 2 * (1 + Math.round((r.span - 0.2) / 2.5)), `${r.id}: retains every post`);
    assert.deepEqual(feet, heads, `${r.id}: posts end at tie height`);
    for (const x of feet) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, r.y - 0.05, outer), new THREE.Vector3(0, 1, 0), 0, 0.06);
      assert.ok(ray.intersectObject(mesh, false).length, `${r.id}: tie under the foot at ${x}, ${outer}`);
    }
  }
  g.dispose();
  mesh.material.dispose();
}

// the light tier's section: the rails whole, the path a film that ends in nothing
const map = R.trackSection(doc, { rails: true }), px = map.image.data, n = map.image.width;
const alphas = [...Array(n).keys()].map(i => px[i * 4 + 3]);
assert.ok(alphas[0] < 6 && alphas[n - 1] < 6, 'the path thins to nothing at its edges');
assert.ok(alphas.filter(a => a === 255).length / n > 0.1, 'the rails cover what lies under them');
assert.ok(alphas[n / 2] > 100 && alphas[n / 2] < 200, 'the paving shows through the horse path');
console.log(`test_bridge_rails_1871 | ok: ${[...over].map(([id, r]) => `${id} ${r.track.toFixed(0)} m`).join(', ')} of track on the planks, ${aprons.length} aprons`);
