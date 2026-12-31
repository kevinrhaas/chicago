#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4616: the 1893 fair's south grounds. The walkthrough audit of 2026-12-24 found the Convent of
// La Rábida as an olive stone box with curtain-wall windows, the Cliff Dwellers as a curved
// ashlar wall, Krupp and the Leather hall as generic boxes, a bare cylinder of blocks where the
// Maya ruin casts stood, the elevated terminal on "one giant flat red plank deck" (the
// Transportation Annex's flat roof) and a blank red square beside La Rábida (a flag board on the
// caravels' sterns). This holds the repairs to their rules:
//   1. each record has its own drawer, and no record's outline or height has changed;
//   2. each is modelled at both detail levels, lighter on a phone, inside its footprint and no
//      taller than its tallest staff;
//   3. La Rábida has tile roofs, pale walls, a cloister court and a bell tower beside the church;
//   4. the Cliff Dwellers is its own rock mesh, read as ground by the photographed surfaces;
//   5. the Annex's roof is gabled sheds sixty-four feet wide whose ridges stay at the record's
//      height, under the elevated railroad's floor;
//   6. the caravels carry no flag board.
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
const { counterClockwise, endFirst, signedArea } = await import('../renderers/web/js/facade-frame-1893.js');
const { RABIDA, rabidaPlan, rabidaRise, drawRabida } = await import('../renderers/web/js/la-rabida-1893.js');
const { KRUPP, drawKrupp } = await import('../renderers/web/js/krupp-1893.js');
const { LEATHER, drawLeather } = await import('../renderers/web/js/leather-1893.js');
const { CLIFF, cliffPlan, drawCliffDwellers } = await import('../renderers/web/js/cliff-dwellers-1893.js');
const { YUCATAN, drawYucatan } = await import('../renderers/web/js/yucatan-ruins-1893.js');
const { ANNEX, annexRoof, drawTransportAnnex } = await import('../renderers/web/js/transport-annex-1893.js');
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

// ---- 0. the frame the drawers share ---------------------------------------------------------
{
  const square = [[0, 0], [0, 2], [6, 2], [6, 0]];
  assert.ok(signedArea(square) < 0 && signedArea(counterClockwise(square)) > 0);
  const ring = endFirst(square, [-5, 1]);
  assert.equal(Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]), 2, 'side 0 is a short end');
  assert.ok((ring[0][0] + ring[1][0]) / 2 < 1, 'and the one nearest the point asked for');
}

// ---- 1. the records stand as they were -------------------------------------------------------
const DRAWN = [
  // id, drawer, [outline points, height] per part
  ['la_rabida_convent', drawRabida, [[26, 9.2], [4, 12.5]]],
  ['krupp_exhibit', drawKrupp, [[4, 15.6], [4, 23.6], [4, 23.6], [4, 23.6], [4, 23.6]]],
  ['leather_exhibit', drawLeather, [[4, 16.1]]],
  ['cliff_dwellers', drawCliffDwellers, [[4, 14], [4, 11]]],
  ['ruins_of_yucatan', drawYucatan, [[16, 7], [4, 4], [4, 4], [4, 4]]],
  ['transportation_annex', drawTransportAnnex, [[7, 11.2], [9, 11.2]]],
];
for (const [id, drawer, parts] of DRAWN) {
  const record = site(id);
  assert.ok(record, `${id} is a fair record`);
  assert.equal(halls.get(id), drawer, `${id} has its own drawer`);
  assert.deepEqual(record.parts.map((p) => [p.pts.length, p.height_m]), parts, `${id}: the recorded outlines and heights stand`);
}

// ---- 2. each is modelled, at both detail levels ---------------------------------------------
// [id, least triangles full, most triangles light as a share, top lo, top hi, reach past the outline]
const BUILT = [
  ['la_rabida_convent', 5000, .7, 18, 19.6, 1],
  ['krupp_exhibit', 8000, .6, 23.6, 28.6, 1],
  ['leather_exhibit', 10000, .4, 16.1, 21.6, 1],
  ['cliff_dwellers', 2000, .45, 14, 21.2, .2],
  ['ruins_of_yucatan', 1500, .5, 4, 9.2, 2.2],
  ['transportation_annex', 4000, .5, 11.19, 11.21, .2],
];
const built = new Map();
for (const [id, least, share, lo, hi, reach] of BUILT) {
  const record = site(id);
  let full;
  for (const detail of ['full', 'light']) {
    const layer = await createFairDistricts([{ year: '1893', buildings: [record] }], ground, null, detail);
    assert.deepEqual(layer.footprints.map((x) => x.pts), record.parts.filter((p) => !p.base_m).map((p) => p.pts).slice(0, layer.footprints.length),
      `${id}: the traced footprints do not move`);
    const meshes = [...layer.pieces.map((p) => p.piece), ...layer.services.flatMap((s) => s.meshes)];
    const box = new THREE.Box3();
    let triangles = 0;
    for (const mesh of meshes) {
      const { position, color } = mesh.geometry.attributes;
      for (const a of [position, color]) assert.ok(a.array.every(Number.isFinite), `${id} ${detail}: finite`);
      assert.equal(position.count % 3, 0);
      triangles += position.count / 3;
      box.union(new THREE.Box3().setFromBufferAttribute(position));
    }
    if (detail === 'full') { full = triangles; assert.ok(triangles >= least, `${id}: modelled, not a box (${triangles} triangles)`); }
    else assert.ok(triangles <= full * share, `${id}: the phone's is lighter (${triangles} of ${full})`);
    const rise = box.max.y - DATUM;
    assert.ok(rise >= lo - .01 && rise <= hi, `${id} ${detail}: rises ${rise.toFixed(2)} m`);
    const es = record.parts.flatMap((p) => p.pts.map((q) => q[0])), ns = record.parts.flatMap((p) => p.pts.map((q) => q[1]));
    assert.ok(box.min.x > Math.min(...es) - reach && box.max.x < Math.max(...es) + reach, `${id} ${detail}: east-west bounds`);
    assert.ok(-box.max.z > Math.min(...ns) - reach && -box.min.z < Math.max(...ns) + reach, `${id} ${detail}: north-south bounds`);
    built.set(`${id}:${detail}`, { layer, meshes });
  }
}
// a count of the vertices a mesh paints in a colour family
const painted = (meshes, test) => {
  let n = 0;
  const c = new THREE.Color();
  for (const mesh of meshes) {
    const { color } = mesh.geometry.attributes;
    // vertex colours are linear; read them back as the paint they were given
    for (let i = 0; i < color.count; i++) { c.fromBufferAttribute(color, i); if (test(c.getHSL({}, THREE.SRGBColorSpace), c)) n++; }
  }
  return n;
};

// ---- 3. La Rábida ----------------------------------------------------------------------------
{
  const record = site('la_rabida_convent'), plan = rabidaPlan(record);
  assert.ok(plan.courts.length >= 1, 'the convent has a cloister court');
  for (const court of plan.courts) {
    const [x0, y0, x1, y1] = court;
    assert.ok(Math.min(x1 - x0, y1 - y0) >= RABIDA.courtMin, 'each court is a court, not a slot');
    assert.ok(rabidaRise(plan, [(x0 + x1) / 2, (y0 + y1) / 2]) <= 0, 'and is open to the sky');
    assert.ok(inside(record.parts[0].pts, plan.toWorld([(x0 + x1) / 2, (y0 + y1) / 2])), 'inside the traced outline');
  }
  assert.ok(RABIDA.tower.top > RABIDA.eave * 2, 'the bell tower stands well over the roofs');
  const { meshes } = built.get('la_rabida_convent:full');
  const tile = painted(meshes, (hsl) => hsl.h < .07 && hsl.s > .35 && hsl.l > .25 && hsl.l < .6);
  const white = painted(meshes, (hsl) => hsl.l > .8 && hsl.s < .4);
  const all = meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  assert.ok(tile > all * .2, `tile roofs (${tile} of ${all} vertices)`);
  assert.ok(white > all * .25, `whitewashed walls (${white} of ${all} vertices)`);
  // no office glazing: little glass, and none of it in tall bands
  let glass = 0;
  for (const mesh of meshes) { const { uv } = mesh.geometry.attributes; for (let i = 0; i < uv.count; i++) if (uv.getX(i) < .4375) glass++; }
  assert.ok(glass < all * .05, `small lights only (${glass} glass vertices of ${all})`);
}

// ---- 4. the Cliff Dwellers -------------------------------------------------------------------
{
  const record = site('cliff_dwellers'), plan = cliffPlan(record);
  assert.ok(signedArea(plan.ring) > 0);
  const { layer } = built.get('cliff_dwellers:full');
  const rock = layer.services.flatMap((s) => s.meshes).filter((m) => m.name === 'context:fair:cliff-dwellers-1893');
  assert.equal(rock.length, 1, 'the rock is its own mesh');
  assert.ok(layer.services.some((s) => s.service === null && s.record === record), 'picked as the Cliff Dwellers');
  assert.match(read('renderers/web/js/fair-photo-1893.js'), /\^context:fair:cliff-dwellers-1893\$/, 'and takes the ground surfaces, not a hall coat');
  assert.ok(!rock[0].name.startsWith('context:fair:district:'), 'so the staff coat passes it by');
  // a mountain, not a wall: the crest wanders by metres and nothing is a single sheer plane
  const { position } = rock[0].geometry.attributes;
  const tops = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = `${Math.round(position.getX(i) / 4)}:${Math.round(position.getZ(i) / 4)}`;
    tops.set(key, Math.max(tops.get(key) ?? -Infinity, position.getY(i) - DATUM));
  }
  const heights = [...tops.values()].filter((h) => h < 15.5);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 6, 'the crest rises and falls');
  assert.ok(CLIFF.cave.to - CLIFF.cave.from > 5 && CLIFF.cave.head > 2.2, 'a cave mouth a visitor can enter');
  const dark = painted(rock, (hsl) => hsl.l < .2);
  assert.ok(dark > 12, 'the cave is dark');
}

// ---- 5. Krupp, the Leather hall and the ruins -------------------------------------------------
{
  assert.ok(KRUPP.tower.top > KRUPP.parapet * 2 && KRUPP.tower.top < 23.6, "Krupp's tower stands over the range, under the recorded height with its roof");
  assert.equal(KRUPP.portals.length, 2, 'two arched portals, as plate 87 shows');
  const krupp = read('renderers/web/js/krupp-1893.js');
  assert.match(krupp, /'KRUPP'/); assert.match(krupp, /'DEUTSCHLAND'/);
  assert.ok(LEATHER.clerestory > LEATHER.lean && LEATHER.lean > LEATHER.eave && LEATHER.clerestory < 16.1, 'the Leather hall steps up: aisle, lean-to, clerestory, ridge');
  assert.ok(LEATHER.head2 > LEATHER.floor && LEATHER.head < LEATHER.floor, 'two storeys of windows');
  assert.ok(YUCATAN.face > YUCATAN.wall && YUCATAN.face < 7, 'the ruins: a mosaic face over a plain wall, under the recorded height');
  const { meshes } = built.get('ruins_of_yucatan:full');
  // the casts are fragments: nothing closes the 12 m circle as a drum
  const record = site('ruins_of_yucatan'), circle = record.parts[0].pts;
  const centre = [0, 1].map((k) => circle.reduce((s, p) => s + p[k], 0) / circle.length);
  const sectors = new Set();
  for (const mesh of meshes) {
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) - DATUM < 2.5) continue;
      const de = position.getX(i) - centre[0], dn = -position.getZ(i) - centre[1];
      if (Math.hypot(de, dn) > 3 && Math.hypot(de, dn) < 8) sectors.add(Math.floor((Math.atan2(dn, de) + Math.PI) / (Math.PI / 8)) % 16);
    }
  }
  assert.ok(sectors.size >= 2 && sectors.size <= 8, `an arch across the mound, not a drum around it (${sectors.size} of 16 sectors)`);
}

// ---- 6. the Transportation Annex's roof -------------------------------------------------------
{
  const record = site('transportation_annex');
  assert.ok(Math.abs(ANNEX.shed - 19.5072) < 1e-9, 'sheds sixty-four feet wide');
  const north = Math.max(...record.parts.flatMap((p) => p.pts.map((q) => q[1])));
  for (const part of record.parts) {
    const { tris, gables } = annexRoof(part.pts, part.height_m, north);
    let area = 0, lo = Infinity, hi = -Infinity;
    for (const [a, b, c] of tris) {
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      assert.ok(cross > -1e-9, 'each roof plane faces up');
      area += cross / 2;
      for (const p of [a, b, c]) {
        lo = Math.min(lo, p[2]); hi = Math.max(hi, p[2]);
        // the eave is at ANNEX.eave on every shed's edge and the ridge at the record's height
        const along = ((north - p[1]) % ANNEX.shed + ANNEX.shed) % ANNEX.shed, half = ANNEX.shed / 2;
        assert.ok(Math.abs(p[2] - (ANNEX.eave + (part.height_m - ANNEX.eave) * (1 - Math.abs(along - half) / half))) < 1e-6);
      }
      const mid = [0, 1].map((k) => (a[k] + b[k] + c[k]) / 3);
      assert.ok(inside(part.pts, mid), 'the roof stays over the outline');
    }
    assert.ok(Math.abs(area - Math.abs(signedArea(part.pts))) < .5, `the sheds cover the whole outline (${area.toFixed(1)} m²)`);
    assert.ok(Math.abs(lo - ANNEX.eave) < 1e-6 && Math.abs(hi - part.height_m) < 1e-6, 'eaves and ridges');
    assert.ok(gables.length >= 8, 'gable ends stand on the walls');
  }
  // the elevated railroad's floor over the roof is unchanged: nothing of the roof rises past the record
  assert.match(read('renderers/web/js/fair-rail-1893.js'), /fp\.id\.startsWith\('transportation_annex:'\)/);
}

// ---- 7. the caravels --------------------------------------------------------------------------
{
  const naval = read('renderers/web/js/naval-1893.js');
  assert.doesNotMatch(naval, /c\.name==='Santa Maria'\?0xc33b2d:0xd9b44a/, 'no flag board on the stern');
  assert.match(naval, /T-4616/);
}

console.log('test_south_4616: ok');
