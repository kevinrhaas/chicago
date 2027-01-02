#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4617: the 1893 fair's lagoons and north grounds. The walkthrough audit of 2026-12-24 found
// flat dark green boxes over the walk at the Horticulture and Woman's Building boat landings
// (the tariff board on a gantry, its blank back to the lagoon), the Fine Arts annexes as blank
// boxes, red-brick blocks beside Brazil (the Japanese Tea Garden) and south of the Woman's
// Building (the Puck Building), and flat navy boxes for ticket booths at 57th Street. This holds
// the repairs to their rules:
//   1. the Tea Garden and Puck have their own drawers, and no record's outline or height changed;
//   2. each is modelled at both detail levels, lighter on a phone, about its footprint;
//   3. the Tea Garden is three timber buildings in a fenced garden, none of it brick;
//   4. Puck is tinted plaster with its ornament white, a portico in the outline's bay;
//   5. the Fine Arts annexes carry an order, and stay under the recorded heights;
//   6. the landing's tariff board stands beside the walk, not across it;
//   7. the gate booths are glazed between posts under pale roofs.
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
const { TEA, teaPlan, drawTeaGarden } = await import('../renderers/web/js/japanese-tea-1893.js');
const { PUCK, drawPuck } = await import('../renderers/web/js/puck-1893.js');
const { drawArts } = await import('../renderers/web/js/arts-1893.js');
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

// ---- 1. the records stand as they were -------------------------------------------------------
const DRAWN = [
  ['japanese_tea_house', drawTeaGarden, [[4, 8], [4, 5]]],
  ['puck', drawPuck, [[9, 10]]],
  ['palace_fine_arts', drawArts, [[45, 15], [4, 21.336], [4, 21.336], [20, 38.1], [4, 12], [4, 12], [11, 9], [11, 9], [4, 18], [4, 18], [4, 18], [4, 18]]],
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
  // plate 49: the house's ridge stands about six metres up, the pavilion a second part over the water
  ['japanese_tea_house', 2000, .7, 6, 8, .1],
  ['puck', 5000, .5, 10, 12.2, 1],
  ['palace_fine_arts', 26000, .55, 38.1, 41, 2.5],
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
    for (let i = 0; i < color.count; i++) { c.fromBufferAttribute(color, i); if (test(c.getHSL({}, THREE.SRGBColorSpace), c)) n++; }
  }
  return n;
};
const count = (meshes) => meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);

// ---- 3. the Japanese Tea Garden --------------------------------------------------------------
{
  const record = site('japanese_tea_house'), plan = teaPlan(record), outline = record.parts[0].pts;
  const houses = [TEA.hall, TEA.house];
  for (const h of houses) {
    const [x0, x1, y0, y1] = h.at;
    assert.ok(x1 - x0 >= 5 && y1 - y0 >= 5, 'each is a building, not a kiosk');
    for (const p of plan.ring(h.at)) assert.ok(inside(outline, p), 'and stands inside the recorded rectangle');
    assert.ok(h.eave + h.rise <= record.parts[0].height_m, 'under the recorded height');
    // the eaves stay inside too
    const o = h.over + (h.pent ? .25 : 0);
    for (const p of plan.ring([x0 - o, x1 + o, y0 - o, y1 + o])) assert.ok(inside(outline, p), 'eaves and all');
  }
  // no two of them share ground
  for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) {
    const a = houses[i].at, b = houses[j].at;
    assert.ok(a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2], 'the three stand apart');
  }
  assert.ok(TEA.house.eave > TEA.house.pent + 1.5, 'the house has an upper floor over its pent roof');
  // Plate 49: the open pavilion stands on posts in the lagoon, west of the garden's own ground.
  const over = record.parts[1], pier = over.pts;
  assert.ok(over.base_m > 0 && TEA.water.bed < -2, 'the pavilion is raised over the water on posts');
  assert.ok(Math.max(...pier.map((p) => p[0])) < Math.min(...outline.map((p) => p[0])), 'and stands clear of the bank');
  for (const p of plan.water) assert.ok(inside(pier, p), 'inside its own recorded outline');
  assert.ok(TEA.water.eave + TEA.water.rise <= over.height_m, 'under the recorded height');
  for (const p of [...TEA.lanterns, ...TEA.fence]) assert.ok(inside(outline, plan.W(...p)), 'lanterns and fence inside the rectangle');
  const { meshes } = built.get('japanese_tea_house:full'), all = count(meshes);
  const brick = painted(meshes, (hsl) => hsl.h < .06 && hsl.s > .25 && hsl.s < .5 && hsl.l > .3 && hsl.l < .5);
  assert.ok(brick < all * .12, `no brick block: only the awnings' stripes are red (${brick} of ${all})`);
  let glass = 0;
  for (const mesh of meshes) { const { uv } = mesh.geometry.attributes; for (let i = 0; i < uv.count; i++) if (uv.getX(i) < .4375) glass++; }
  assert.equal(glass, 0, 'paper screens, no window glass');
  const source = read('renderers/web/js/japanese-tea-1893.js');
  assert.match(source, /'JAPANESE TEA HOUSE\.'/, "the pavilion's board is lettered as plate 49 shows it");
  assert.match(source, /plate 49/); assert.match(source, /plate 50/);
}

// ---- 4. the Puck Building ---------------------------------------------------------------------
{
  const record = site('puck');
  assert.ok(PUCK.rail <= record.parts[0].height_m, 'the balustrade tops out under the recorded height');
  assert.ok(PUCK.pedestal > PUCK.floor + 1 && PUCK.capital > PUCK.pedestal + 3, 'tall pedestals under taller columns');
  assert.ok(PUCK.head - PUCK.sill > 2.5, 'tall windows');
  const { meshes } = built.get('puck:full'), all = count(meshes);
  const white = painted(meshes, (hsl) => hsl.l > .8 && hsl.s < .6);
  const lum = (c) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
  const sat = (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / Math.max(c.r, c.g, c.b, 1e-4);
  // smooth staff, by the test the halls' coat uses (fair-photo-1893.js), and still a red
  const tint = painted(meshes, (hsl, c) => lum(c) > .31 && sat(c) < .34 && c.r > c.g * 1.2 && hsl.l < .7);
  assert.ok(white > all * .45, `the ornament is white (${white} of ${all} vertices)`);
  assert.ok(tint > 300 && tint < all * .3, `on a tinted wall (${tint} of ${all})`);
  // the portico: something round stands in the bay north of the body's wall
  const ns = record.parts[0].pts.map((p) => p[1]).sort((a, b) => a - b), north = ns[ns.length - 1];
  let porch = 0;
  for (const mesh of meshes) {
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const h = position.getY(i) - DATUM;
      if (-position.getZ(i) > north - 4 && h > PUCK.pedestal && h < PUCK.capital) porch++;
    }
  }
  assert.ok(porch > 600, `columns in the bay (${porch} vertices)`);
  assert.match(read('renderers/web/js/puck-1893.js'), /Appelbaum/);
  // plaster, not brick or ashlar: no upright face is both coloured and outside the staff test
  const brick = painted(meshes, (hsl, c) => c.r > c.g * 1.45 && c.r > c.b * 1.7 && lum(c) < .3);
  assert.equal(brick, 0, 'no face takes the brick surface');
}

// ---- 5. the Fine Arts annexes -----------------------------------------------------------------
{
  const arts = read('renderers/web/js/arts-1893.js');
  assert.match(arts, /plate 59/, 'drawn from the plate that shows them');
  assert.match(arts, /function order\(/, 'the annexes and links carry an order');
  const record = site('palace_fine_arts');
  const { meshes } = built.get('palace_fine_arts:full');
  // over each annex's outline there is modelling between the ground and its recorded height:
  // pilasters, capitals, the entablature and the attic's fields, not four planes
  for (const k of [4, 5]) {
    const part = record.parts[k], es = part.pts.map((p) => p[0]), nn = part.pts.map((p) => p[1]);
    const levels = new Set();
    let n = 0;
    for (const mesh of meshes) {
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const e = position.getX(i), north = -position.getZ(i), h = position.getY(i) - DATUM;
        if (e < Math.min(...es) - .5 || e > Math.max(...es) + .5 || north < Math.min(...nn) - .5 || north > Math.max(...nn) + .5) continue;
        n++; levels.add(Math.round(h * 2));
      }
    }
    assert.ok(n > 2500, `annex ${k}: modelled (${n} vertices)`);
    assert.ok(levels.size >= 12, `annex ${k}: base, capitals, entablature and attic (${levels.size} levels)`);
  }
}

// ---- 5b. Haiti wears clapboard, not ashlar and brick --------------------------------------------
{
  const record = site('foreign_haiti');
  const layer = await createFairDistricts([{ year: '1893', buildings: [record] }], ground, null, 'full');
  const meshes = [...layer.pieces.map((p) => p.piece), ...layer.services.flatMap((s) => s.meshes)];
  const lum = (c) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
  const sat = (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / Math.max(c.r, c.g, c.b, 1e-4);
  const all = count(meshes);
  // the tests the surfaces use (fair-photo-1893.js): pale takes clapboard
  const boarded = painted(meshes, (hsl, c) => lum(c) > .3 && sat(c) < .35);
  assert.ok(boarded > all * .5, `the house is boarded and pale (${boarded} of ${all} vertices)`);
  const island = read('renderers/web/js/island-pavilions-1893.js');
  assert.match(island, /plinth,?\)|,plinth\)/, 'the pedestals are painted wood');
  assert.match(island, /plate 75/);
}

// ---- 6. the boat landings' tariff boards ------------------------------------------------------
{
  const water = read('renderers/web/js/water-transport-1893.js');
  assert.doesNotMatch(water, /Painted tariff board above the path/, 'no gantry across the walk');
  assert.match(water, /'ELECTRIC BOATS'/);
  assert.match(water, /for\(const turn of \[1,-1\]\)/, 'lettered on both faces');
  assert.match(water, /plates 43 and 45/);
}

// ---- 7. the gate ticket booths ----------------------------------------------------------------
{
  const edges = read('renderers/web/js/edges-1893.js');
  assert.doesNotMatch(edges, /glaze=0x46525a/, 'the booths are not navy boxes');
  const { ticketHouse } = await import('../renderers/web/js/street-admissions-1893.js');
  assert.match(edges, /ticketHouse\(K,bx,by,/);
  // Newberry NBY 8739 shows three bays between four posts, with shared corners.
  for (const light of [false, true]) for (const two of [false, true]) {
    const blocks = [];
    ticketHouse({ block: (...args) => blocks.push(args), hip() {} }, 0, 0, two, light);
    const posts = blocks.filter(([, , z, w, d, h]) => z === 1.11 && h === 1.19 && w < .15 && d < .15);
    assert.equal(posts.length, 12);
    for (const axis of [0, 1]) for (const side of [-1, 1]) {
      const row = posts.filter(p => p[axis] === side * 1.13);
      assert.deepEqual(row.map(p => p[1 - axis]).sort((a, b) => a - b), [-1.13, -.38, .38, 1.13]);
    }
    const hip = blocks.find(([, , z, w, d, , , scale]) => z > 2.5 && w > 2.5 && d > 2.5 && scale < 1);
    assert.ok(hip && new THREE.Color(hip[6]).getHSL({}).l > .5, 'the ticket house has a pale hip roof');
  }
  const roof = Number(/roof=0x([0-9a-f]{6}), wood/.exec(edges)[1].replace(/^/, '0x'));
  const c = new THREE.Color(roof);
  assert.ok(c.getHSL({}).l > .5, 'pale roofs, as the lantern slide shows');
}

console.log('test_north_4617: ok');
