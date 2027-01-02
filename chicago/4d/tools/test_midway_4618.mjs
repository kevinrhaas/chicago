#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4618: the 1893 Midway's buildings. The walkthrough audit of 2026-12-24 found the railway
// bridge over the Midway a bare dark slab, Venice and Murano a red-brick factory box, blank navy
// panels round the model Eiffel Tower (the Persian Palace's side lights, wound to face inward),
// lawn down the Street in Cairo with flat black doorways, a blank back to the Persian Palace,
// the Vienna Café's timber end walls coursed like stone, and a blank back to the Ice Railway's
// board. This holds the repairs to their rules:
//   1. Venice and Murano has its own drawer on the unchanged record: pale plaster, not brick;
//   2. the Persian Palace is glazed toward the west, the east and the rear;
//   3. the Vienna Café's end and rear walls are painted a timber brown, not the tan of ashlar;
//   4. the Street in Cairo has its ground, clear of its four buildings;
//   5. the railway's bridge over the Midway has girders and a row of posts before each wall;
//   6. the Ice Railway's board is lettered on both faces.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { halls } = await import('../renderers/web/js/exhibition-halls-1893.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { VENICE, drawVeniceMurano } = await import('../renderers/web/js/venice-murano-1893.js');
const { CAIRO_STREET, addCairoStreet } = await import('../renderers/web/js/cairo-street-1893.js');
const { fairRail } = await import('../renderers/web/js/fair-rail-1893.js');
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const city = JSON.parse(read('data/context/1893.json'));
const sites = city.fair_districts.flatMap((d) => d.buildings);
const site = (id) => sites.find((s) => s.id === id);
const DATUM = 180.4, ground = () => DATUM;
const inside = (pts, [e, n]) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ei, ni] = pts[i], [ej, nj] = pts[j];
    if (ni > n !== nj > n && e < (ej - ei) * (n - ni) / (nj - ni) + ei) hit = !hit;
  }
  return hit;
};
// The surface the fair lays on a painted colour (fair-photo-1893.js): brick, boards, pale
// (smooth staff or clapboard), or coursed stone.
const surface = (c) => {
  const { r, g, b } = c, lum = .2126 * r + .7152 * g + .0722 * b, max = Math.max(r, g, b);
  if (r > g * 1.45 && r > b * 1.7 && lum < .3) return 'brick';
  if (r > g * 1.08 && g >= b * .95 && lum < .26) return 'boards';
  if (lum > .3 && (max - Math.min(r, g, b)) / max < .35) return 'pale';
  return 'other';
};
const build = async (id, detail) => {
  const layer = await createFairDistricts([{ year: '1893', buildings: [site(id)] }], ground, null, detail);
  return { layer, meshes: [...layer.pieces.map((p) => p.piece), ...layer.services.flatMap((s) => s.meshes)] };
};
// every triangle of the meshes: its colour and its outward normal
const triangles = (meshes) => {
  const out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const mesh of meshes) {
    const { position, color } = mesh.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite), 'finite');
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      const area = n.length() / 2;
      out.push({ tint: new THREE.Color().fromBufferAttribute(color, i), n: area ? n.normalize() : n, area, y: (a.y + b.y + c.y) / 3 });
    }
  }
  return out;
};
const near = (c, hex) => { const d = new THREE.Color(hex); return Math.abs(c.r - d.r) + Math.abs(c.g - d.g) + Math.abs(c.b - d.b) < .01; };

// ---- 1. Venice and Murano ---------------------------------------------------------------------
{
  const record = site('midway_28');
  assert.equal(halls.get('midway_28'), drawVeniceMurano, 'Venice and Murano has its own drawer');
  assert.deepEqual(record.parts.map((p) => [p.pts.length, p.height_m]), [[4, 9]], 'the recorded outline and height stand');
  let full;
  for (const detail of ['full', 'light']) {
    const { layer, meshes } = await build('midway_28', detail);
    assert.deepEqual(layer.footprints.map((x) => x.pts), record.parts.map((p) => p.pts), 'the traced footprint does not move');
    const tris = triangles(meshes);
    if (detail === 'full') { full = tris.length; assert.ok(full >= 3500, `modelled, not a box (${full} triangles)`); }
    else assert.ok(tris.length <= full * .8, `the phone's is lighter (${tris.length} of ${full})`);
    const area = (kind) => tris.filter((t) => Math.abs(t.n.y) < .3 && surface(t.tint) === kind).reduce((s, t) => s + t.area, 0);
    const walls = tris.filter((t) => Math.abs(t.n.y) < .3).reduce((s, t) => s + t.area, 0);
    assert.ok(area('pale') > walls * .6, `${detail}: the walls are pale plaster (${(area('pale') / walls).toFixed(2)})`);
    assert.ok(area('brick') < walls * .03, `${detail}: brick is no more than the enamel's red (${(area('brick') / walls).toFixed(3)})`);
    const box = new THREE.Box3();
    for (const m of meshes) box.union(new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position));
    const rise = box.max.y - DATUM;
    assert.ok(rise > VENICE.gable && rise < VENICE.gable + 2, `${detail}: the lion stands over the gable (${rise.toFixed(2)} m)`);
    const es = record.parts[0].pts.map((q) => q[0]), ns = record.parts[0].pts.map((q) => q[1]);
    assert.ok(box.min.x > Math.min(...es) - .7 && box.max.x < Math.max(...es) + .7 && -box.max.z > Math.min(...ns) - .7 && -box.min.z < Math.max(...ns) + .7,
      `${detail}: about its footprint`);
    // the gabled centre and its name face the Midway, to the north
    assert.ok(tris.some((t) => near(t.tint, '#2a2420') && t.n.z < -.9 && t.y - DATUM > VENICE.frieze && t.y - DATUM < VENICE.top), `${detail}: the name faces the Midway`);
  }
}

// ---- 2. the Persian Palace's side and rear lights ---------------------------------------------
for (const detail of ['full', 'light']) {
  const { meshes } = await build('midway_39', detail);
  const glass = triangles(meshes).filter((t) => near(t.tint, '#334148') && t.area > .5);
  const facing = (test) => glass.filter((t) => test(t.n)).length;
  // 14 lights a side in two tiers, 18 at the rear: two triangles each
  assert.ok(facing((n) => n.x < -.9) >= 28, `${detail}: glazed toward the model Eiffel Tower (${facing((n) => n.x < -.9)})`);
  assert.ok(facing((n) => n.x > .9) >= 28, `${detail}: glazed toward the east (${facing((n) => n.x > .9)})`);
  assert.ok(facing((n) => n.z < -.9) >= 36, `${detail}: glazed at the rear, toward Cairo (${facing((n) => n.z < -.9)})`);
}

// ---- 3. the Vienna Café's timber walls --------------------------------------------------------
{
  const record = site('midway_41');
  const { meshes } = await build('midway_41', 'full');
  const tris = triangles(meshes);
  assert.ok(!tris.some((t) => near(t.tint, record.parts[0].wall)), 'the recorded tan, which coursed as ashlar, paints no wall');
  const boards = tris.filter((t) => near(t.tint, '#9a8260'));
  assert.ok(boards.reduce((s, t) => s + t.area, 0) > 300, 'the end and rear walls are painted');
  assert.equal(surface(boards[0].tint), 'boards', 'in a brown the fair lays boards on');
}

// ---- 4. the Street in Cairo's ground ----------------------------------------------------------
{
  const record = site('midway_18');
  for (const detail of ['full', 'light']) {
    const out = { pieces: [] };
    addCairoStreet(out, ground, null, detail);
    // T-4953: the ground, and the striped CAIRO STREET marquee of plate 103 as a piece of its own
    assert.equal(out.pieces.length, 2);
    const { piece, pick } = out.pieces[0];
    assert.match(piece.name, /^context:fair:.*:grade$/, 'it wears the ground of the walks');
    assert.equal(pick().confidence, 'reconstructed');
    const { position } = piece.geometry.attributes;
    let area = 0, margin = 0;
    for (let i = 0; i < position.count; i += 3) {
      const p = [0, 1, 2].map((k) => [position.getX(i + k), -position.getZ(i + k)]);
      const rise = position.getY(i) - DATUM, step = Math.abs(rise - CAIRO_STREET.margins[0].lift) < 1e-4;
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(position.getY(i + k) - DATUM - (step ? rise : CAIRO_STREET.lift)) < 1e-4, 'it lies on the ground');
      // T-4953: the paving runs on over each row's own low step (0.12 m), up to the shop fronts
      if (step) {
        for (const q of p) assert.ok(record.parts.some((part) => inside(part.pts, q)), `${detail}: the paved margin stays on the row's step`);
        margin += Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
        continue;
      }
      const mid = [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3];
      for (const part of record.parts) {
        const c = part.pts.reduce((s, q) => [s[0] + q[0] / part.pts.length, s[1] + q[1] / part.pts.length], [0, 0]);
        // 0.3 m of grace at the walls: the registered corners are surveyed to the decimetre
        const shrunk = part.pts.map((q) => [c[0] + (q[0] - c[0]) * (1 - .6 / Math.hypot(q[0] - c[0], q[1] - c[1])), c[1] + (q[1] - c[1]) * (1 - .6 / Math.hypot(q[0] - c[0], q[1] - c[1]))]);
        assert.ok(!inside(shrunk, mid), `${detail}: no ground under a registered building`);
      }
      area += Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
    }
    assert.ok(margin > 150 && margin < 320, `${detail}: the margins before the shops (${margin.toFixed(0)} m²)`);
    assert.ok(area > 1200 && area < 1700, `${detail}: the lane and the court (${area.toFixed(0)} m²)`);
  }
  const cairo = read('renderers/web/js/cairo-1893.js');
  assert.match(cairo, /T-4618: a doorway this size stood as one flat dark shape/);
}

// ---- 5. the railway's bridge over the Midway --------------------------------------------------
{
  const spine = city.batches.find((b) => b.id === 'midway').rows.filter((r) => r[4] === 'midway_spine');
  for (const [detail, posts] of [['full', 14], ['light', 8]]) {
    const rail = fairRail(city, ground, detail, null);
    const feet = rail.footprints.filter((f) => /midway-post/.test(f.id));
    assert.equal(feet.length, posts, `${detail}: two rows of posts`);
    for (const f of feet) {
      assert.ok(f.top - DATUM > 3 && f.top - DATUM < 4, 'the posts carry the girders, clear of a walker\'s head');
      const [e, n] = f.pts[0];
      // the spine's own line at this easting
      const row = spine.find((r) => Math.min(r[0], r[2]) <= e && e <= Math.max(r[0], r[2])) ?? spine.at(-1);
      const axis = row[1] + (row[3] - row[1]) * (e - row[0]) / (row[2] - row[0]);
      assert.ok(Math.abs(n - axis) > 11, `${detail}: a post stands ${Math.abs(n - axis).toFixed(1)} m from the Midway's axis, clear of the walks`);
    }
  }
  assert.match(read('renderers/web/js/fair-rail-1893.js'), /L-1893-ic-midway-4618/);
}

// ---- 6. the Ice Railway's board ---------------------------------------------------------------
{
  const rides = read('renderers/web/js/midway-rides-1893.js');
  assert.equal(rides.match(/nameBoard\(k,'ICE RAILWAY',3211,nFront\+8\.2,y0\+3\.5,4\.7,\.4,-?1,TRIM\)/g)?.length, 2, 'lettered on both faces');
}

console.log('ok — T-4618: Venice and Murano in plaster with its lion, the Persian Palace glazed on three more sides, the Vienna Café in timber, the Street in Cairo paved to its fronts, the Midway bridge on girders and posts, the Ice Railway board lettered both ways');
