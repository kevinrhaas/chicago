#!/usr/bin/env node
// The 1871 town's animals (T-3553 P11): the O'Learys' five cows and their calf come first and
// stand in their yard; every cow is at a cow shed, every pig in a pen, every hen at a coop; no
// animal stands in a building or a named structure; each kind is a shaped, rigged body (never a
// box) of a bounded size; the worst case at each detail is within its budget; the hours, the fire
// and the near/far cross-fade behave; and the rig's shader patches.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };

const THREE = await import('three');
const M = await import('../renderers/web/js/town-animals-1871.js');
const { SPECIES, KINDS, SHAPES, CAPS, REACH, MODE, animalGeometry, triangles, rigOf, expandAnimals, inRoom, bodiesClash,
  stepAnimal, outAt, budget, createTownAnimals1871, eyeGap, EYE_CLEAR_M } = M;

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const doc = read('data/lots/1871.animals.json');
const lots = read('data/lots/1871.json');
const context = read('data/context/1871.json');

// ---- the data -----------------------------------------------------------------------------------
assert.equal(doc.liberty, 'L-1871-town-animals-3553');
assert.deepEqual(doc.species, Object.fromEntries(Object.entries(SPECIES)), 'the data and the renderer share the species codes');
for (const id of Object.keys(doc.sources)) readFileSync(new URL(`data/sources/${id}.json`, root));
for (const kind of KINDS) {
  assert.ok(SHAPES[kind].picture in doc.sources, `${kind}: its picture is a source of the data`);
  assert.equal(read(`data/sources/${SHAPES[kind].picture}.json`).id, SHAPES[kind].picture);
}
for (const [sp, [L, W]] of Object.entries(doc.footprint_m)) {
  const body = sp === 'calf' ? 'cow' : sp;
  // the shape fits its footprint: nose to tail within 12 % of the laid length
  const g = animalGeometry(body, 'near');
  g.computeBoundingBox();
  const len = (g.boundingBox.max.z - g.boundingBox.min.z) * (sp === 'calf' ? .6 : 1);
  const wid = (g.boundingBox.max.x - g.boundingBox.min.x) * (sp === 'calf' ? .6 : 1);
  assert.ok(Math.abs(len - L) / L < .12, `${sp}: drawn ${len.toFixed(2)} m long, laid ${L}`);
  assert.ok(wid <= W * 1.02, `${sp}: drawn ${wid.toFixed(2)} m wide, laid ${W}`);
}

const animals = expandAnimals(doc);
const by = (sp) => animals.filter((A) => A.species === sp);
const counts = Object.fromEntries(Object.keys(SPECIES).map((k) => [k, by(k).length]));
for (const k of Object.keys(SPECIES)) assert.equal(counts[k], doc.statistics[k], `${k}: ${counts[k]} drawn, ${doc.statistics[k]} laid`);
assert.ok(counts.cow >= 300 && counts.pig >= 250 && counts.hen >= 5000 && counts.dog >= 1000 && counts.cat >= 1000, JSON.stringify(counts));

// the O'Learys' five cows and their calf come first, in the yard between the cottage and the barn
const [herdRow, calfRow] = doc.rows;
assert.equal(herdRow[0], SPECIES.cow); assert.equal(herdRow[8], 5, 'five cows');
assert.equal(calfRow[0], SPECIES.calf); assert.equal(calfRow[8], 1, 'and a calf');
const herd = animals.filter((A) => A.group <= 1);
const CELL_SLACK_M = 10;   // the far body's reach past REACH.far, rounded up
assert.equal(herd.length, 6);
const barn = read('data/sidecars/1871/oleary_barn_1871.json').placement;
for (const A of herd) {
  assert.ok(inRoom(A), "the herd's bodies are in their yard");
  // south of the barn's south wall, within its width and a cottage's of it
  assert.ok(A.n < barn.local_n - .3 && A.n > barn.local_n - 14, `${A.species} at n ${A.n.toFixed(1)}`);
  assert.ok(Math.abs(A.e - (barn.local_e + 2.4)) < 4, `${A.species} at e ${A.e.toFixed(1)}`);
  for (const B of herd) if (B !== A) assert.ok(!bodiesClash(A, B, 0), 'the herd stands apart');
}
assert.ok(Math.hypot(doc.oleary.centre[0] - herd[0].box.e, doc.oleary.centre[1] - herd[0].box.n) < .1);

// every tethered cow by a cow shed, every pig by a pen, every hen by a coop (the lots' own items)
const items = { 5: [], 6: [], 7: [] };
for (const lot of lots.lots) {
  const [, e, n, bearing] = lot, b = bearing * Math.PI / 180;
  const fe = Math.sin(b), fn = Math.cos(b), se = fn, sn = -fe;
  const il = lot[9];
  for (let k = 0; k + 4 < il.length; k += 5) {
    if (!items[il[k]]) continue;
    const x = il[k + 1] / 10, y = il[k + 2] / 10;
    items[il[k]].push([e + se * x + fe * y, n + sn * x + fn * y]);
  }
}
assert.equal(items[6].length, doc.statistics.cow - 5 + doc.statistics.cow_in_shed, 'a cow for every shed: out at its door or in it');
const grid = (pts) => {
  const m = new Map();
  for (const p of pts) { const k = `${Math.floor(p[0] / 20)},${Math.floor(p[1] / 20)}`; (m.get(k) ?? m.set(k, []).get(k)).push(p); }
  return (e, n) => {
    let best = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of m.get(`${Math.floor(e / 20) + i},${Math.floor(n / 20) + j}`) ?? []) best = Math.min(best, Math.hypot(p[0] - e, p[1] - n));
    return best;
  };
};
const nearShed = grid(items[6]), nearPen = grid(items[7]), nearCoop = grid(items[5]);
for (const A of by('cow').filter((A) => A.group > 1)) assert.ok(nearShed(A.e, A.n) < 3.6, `a cow ${nearShed(A.e, A.n).toFixed(1)} m from a shed`);
for (const A of by('pig')) assert.ok(nearPen(A.e, A.n) < 1.4, `a pig ${nearPen(A.e, A.n).toFixed(2)} m from its pen`);
let farHens = 0;
for (const A of by('hen')) if (nearCoop(A.e, A.n) > 9) farHens++;
assert.ok(farHens < counts.hen * .02, `${farHens} hens far from any coop`);

// no animal's centre, nor its roaming room's, is in a building of the context city or a named structure
const footprints = [];
for (const b of context.buildings) footprints.push([b.e, b.n, b.width_m / 2, b.depth_m / 2, b.bearing_deg * Math.PI / 180]);
for (const f of readdirSync(new URL('data/sidecars/1871/', root))) {
  if (!f.endsWith('.json')) continue;
  const s = JSON.parse(readFileSync(new URL(`data/sidecars/1871/${f}`, root), 'utf8'));
  const p = s.placement, poly = s.footprint?.polygon;
  if (!p || !Array.isArray(poly) || poly.length < 3 || !Number.isFinite(p.local_e)) continue;
  const th = (p.rotation_deg ?? 0) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
  const w = poly.map(([u, v]) => [p.local_e + u * c + v * sn, p.local_n - u * sn + v * c]);
  footprints.push({ poly: w });
}
const inPoly = (poly, x, y) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const fgrid = new Map();
for (const f of footprints) {
  const [e, n] = Array.isArray(f) ? f : f.poly[0];
  const k = `${Math.floor(e / 50)},${Math.floor(n / 50)}`;
  (fgrid.get(k) ?? fgrid.set(k, []).get(k)).push(f);
}
const inside = (e, n) => {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const f of fgrid.get(`${Math.floor(e / 50) + i},${Math.floor(n / 50) + j}`) ?? []) {
    if (Array.isArray(f)) {
      const [fe, fn, hw, hd, b] = f, dx = e - fe, dn = n - fn;
      // the context kit's footprint: width across the bearing, depth along it
      const u = dx * Math.cos(b) - dn * Math.sin(b), v = dx * Math.sin(b) + dn * Math.cos(b);
      if (Math.abs(u) < hw - .05 && Math.abs(v) < hd - .05) return true;
    } else if (inPoly(f.poly, e, n)) return true;
  }
  return false;
};
let indoors = 0;
for (const A of animals) if (inside(A.e, A.n)) indoors++;
assert.equal(indoors, 0, `${indoors} animals stand inside a building`);

// ---- the bodies ---------------------------------------------------------------------------------
const tris = {};
for (const kind of KINDS) {
  tris[kind] = {};
  for (const level of ['near', 'far']) {
    const g = animalGeometry(kind, level);
    const t = triangles(g);
    tris[kind][level] = t;
    const parts = new Set();
    const rig = g.attributes.aRig;
    for (let i = 0; i < rig.count; i++) parts.add(rig.getX(i));
    const legs = kind === 'hen' ? [5, 6] : [3, 4, 5, 6];
    for (const p of [0, 1, 7, ...legs]) assert.ok(parts.has(p), `${kind} ${level}: part ${p} (body, head, tail, legs) is rigged`);
    // a shaped body: many rings, not a box (a box is 12 triangles; a box-built animal a few dozen)
    assert.ok(t > (level === 'near' ? 400 : 250), `${kind} ${level}: ${t} triangles is too few for a shaped body`);
    // the cow is a modelled animal (T-4628): her sculpted surface near, the same surface clustered far
    const most = SHAPES[kind].model ? (level === 'near' ? 5200 : 1100) : (level === 'near' ? 1200 : 700);
    assert.ok(t < most, `${kind} ${level}: ${t} triangles is too many`);
    if (SHAPES[kind].model && level === 'near') assert.ok(t > 4000, `${kind}: ${t} triangles is too few for a modelled animal`);
    assert.ok(g.attributes.normal && g.attributes.aTone, `${kind} ${level}: normals and tones`);
    // its feet are on the ground and nothing is below it
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y) < .03, `${kind}: stands on the ground (${g.boundingBox.min.y.toFixed(3)})`);
    g.dispose();
  }
  assert.ok(tris[kind].far < tris[kind].near * .7, `${kind}: the far body is the cheaper`);
  const R = rigOf(kind);
  assert.equal(R.hips.length, 4);
  if (SHAPES[kind].sit) assert.ok(R.sitPitch > .2 && R.sitPitch < 1.2 && R.sitDrop > 0, `${kind}: sits (${R.sitPitch.toFixed(2)} rad)`);
}

// ---- the budget ---------------------------------------------------------------------------------
const budgets = {};
for (const d of ['full', 'balanced', 'light']) budgets[d] = budget(d);
// The worst case: every kind at its cap at both levels at once (never, in a real view).
const DECLARED = { full: 200000, balanced: 110000, light: 25000 };
for (const d of Object.keys(DECLARED)) {
  assert.ok(budgets[d].triangles <= DECLARED[d], `${d}: worst case ${budgets[d].triangles} triangles > ${DECLARED[d]}`);
  assert.equal(budgets[d].drawCalls, 11);
}
assert.ok(budgets.light.triangles < budgets.balanced.triangles && budgets.balanced.triangles < budgets.full.triangles);
for (const lv of ['near', 'far']) for (const k of KINDS) assert.ok(CAPS.light[lv][k] <= CAPS.balanced[lv][k] && CAPS.balanced[lv][k] <= CAPS.full[lv][k]);
for (const k of ['near', 'far', 'henNear', 'henFar']) assert.ok(REACH.light[k] < REACH.balanced[k] && REACH.balanced[k] < REACH.full[k]);

// ---- the behaviour ------------------------------------------------------------------------------
assert.equal(outAt('cow', 12 * 60, doc.hours), 1);
assert.equal(outAt('cow', 21 * 60, doc.hours), 0, 'the cows are in the barn at the fire');
assert.equal(outAt('hen', 3 * 60, doc.hours), 0);
assert.equal(outAt('dog', 3 * 60, doc.hours), 1, 'dogs and cats are about all night');
// twenty minutes of the herd and a hen flock: they move, stay in their room and never overlap
const sim = expandAnimals({ species: doc.species, rows: [doc.rows[0], doc.rows[1], doc.rows.find((r) => r[0] === SPECIES.hen && r[8] >= 3),
  doc.rows.find((r) => r[0] === SPECIES.dog && r[5] === 2), doc.rows.find((r) => r[0] === SPECIES.pig)] });
const groups = new Map();
for (const A of sim) (groups.get(A.group) ?? groups.set(A.group, []).get(A.group)).push(A);
const start = sim.map((A) => [A.e, A.n]);
let gaitMoved = 0;
for (let t = 0; t < 1200; t += .05) {
  for (const A of sim) stepAnimal(A, .05, groups.get(A.group), false);
  for (const g of groups.values()) for (const A of g) {
    assert.ok(inRoom(A), `${A.species} left its room`);
    for (const B of g) if (B !== A && A.box) assert.ok(!bodiesClash(A, B, 0), `${A.species}s walked into one another`);
  }
}
for (const [i, A] of sim.entries()) if (Math.hypot(A.e - start[i][0], A.n - start[i][1]) > .1 || A.gait) gaitMoved++;
assert.ok(gaitMoved >= sim.length - 1, `${gaitMoved} of ${sim.length} moved`);
const pig = sim.find((A) => A.species === 'pig');
assert.ok(Math.abs(pig.h - doc.rows.find((r) => r[0] === SPECIES.pig)[3] * Math.PI / 180) < 1e-9, 'a pig in its pen never turns');
const walker = sim.find((A) => A.line && A.species === 'dog');
const off = Math.abs((walker.e - walker.line.e) * Math.cos(walker.line.h) - (walker.n - walker.line.n) * Math.sin(walker.line.h));
assert.ok(off < .02, 'a dog on the walk keeps to its line');

// ---- the eye (T-4628: a cow in the O'Learys' yard "walked through the camera") -----------------
// A visitor stands twenty minutes at the walk's own camera in the yard, and another walks onto the
// spot where a cow stands: no body ever steps nearer the eye inside its clearance, none that was
// clear of it comes inside, and the cow walked up to (she has the room) moves off.
for (const walkedInto of [false, true]) {
  const herdRows = expandAnimals({ species: doc.species, rows: [doc.rows[0], doc.rows[1]] });
  const byGroup = new Map();
  for (const A of herdRows) (byGroup.get(A.group) ?? byGroup.set(A.group, []).get(A.group)).push(A);
  const stand = (eye, seconds) => {
    let nearest = Infinity;
    // where each stood when it last stood still: on a walk it comes no nearer than that, or the clearance
    const floor = herdRows.map((A) => Math.min(eyeGap(A, eye), EYE_CLEAR_M));
    for (let t = 0; t < seconds; t += .05) {
      for (const [i, A] of herdRows.entries()) {
        if (!A.moving) floor[i] = Math.min(eyeGap(A, eye), EYE_CLEAR_M);
        stepAnimal(A, .05, byGroup.get(A.group), false, eye);
        const g = eyeGap(A, eye);
        assert.ok(g >= floor[i] - .035, `a ${A.species} stepped toward the eye (${floor[i].toFixed(2)} to ${g.toFixed(2)} m)`);
        assert.ok(inRoom(A), `${A.species} left its room to get out of the way`);
        for (const B of byGroup.get(A.group)) if (B !== A) assert.ok(!bodiesClash(A, B, 0), `${A.species}s walked into one another making way`);
        nearest = Math.min(nearest, g);
      }
    }
    return { nearest, gaps: herdRows.map((A) => eyeGap(A, eye)) };
  };
  if (!walkedInto) {
    const from = herdRows.map((A) => [A.e, A.n]);
    // the walk's camera stood half a metre from a cow hemmed in by two others: she sidles off
    const { gaps } = stand({ e: -319, n: -1937 }, 30);
    assert.ok(Math.min(...gaps) >= EYE_CLEAR_M * .8, `a cow still stands ${Math.min(...gaps).toFixed(2)} m from the eye after half a minute`);
    stand({ e: -319, n: -1937 }, 1170);
    assert.ok(herdRows.some((A, i) => Math.hypot(A.e - from[i][0], A.n - from[i][1]) > 1), 'the herd still goes about its yard with a visitor in it');
  } else {
    const cow = herdRows.find((A) => A.species === 'cow');
    const onHer = { e: cow.e, n: cow.n };
    assert.ok(eyeGap(cow, onHer) < 0);
    stand(onHer, 60);
    assert.ok(eyeGap(cow, onHer) >= EYE_CLEAR_M, `the cow a visitor walked into is still ${eyeGap(cow, onHer).toFixed(2)} m from the eye`);
  }
}

// ---- the layer ----------------------------------------------------------------------------------
const compile = (mesh) => {
  const shader = { uniforms: {}, vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>\n',
    fragmentShader: '#define STANDARD\n#include <clipping_planes_fragment>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <lights_fragment_end>\n' };
  mesh.material.onBeforeCompile(shader, {});
  return shader;
};
const layer = await createTownAnimals1871({ doc: JSON.parse(JSON.stringify(doc)), detail: 'full', floorAt: () => 3.2 });
const names = layer.group.children.map((m) => m.name).sort();
assert.equal(names.length, 11);
for (const kind of KINDS) for (const lv of ['near', 'far']) {
  const mesh = layer.group.getObjectByName(`town-animals-${kind}-${lv}`);
  assert.ok(mesh instanceof THREE.InstancedMesh && !mesh.castShadow, `${kind} ${lv}: instanced, casting no shadow map`);
  const s = compile(mesh);
  assert.match(s.vertexShader, /attribute vec3 aRig/);
  assert.match(s.vertexShader, /vec3 transformed = taP;/);
  assert.match(s.vertexShader, /vec3 objectNormal = taN;/);
  assert.match(s.fragmentShader, /taDither\(gl_FragCoord\.xy\)/, `${kind} ${lv}: dithered fade`);
  assert.match(s.fragmentShader, /diffuseColor\.rgb = mix\(coat/, `${kind} ${lv}: painted coat`);
  assert.ok(s.uniforms.uTaTime && s.uniforms.uHip.value.length === 4);
}
const yard = { position: new THREE.Vector3(herd[0].box.e + 8, 6, -(herd[0].box.n - 6)) };
layer.setHour('11:00');
layer.update(.016, yard);
const cows = layer.group.getObjectByName('town-animals-cow-near');
assert.ok(cows.count >= 6, `the herd is drawn near by day (${cows.count})`);
assert.ok(layer.stats.triangles <= budgets.full.triangles && layer.stats.drawCalls <= 11);
layer.setHour('21:00');
layer.update(.016, yard);
assert.equal(layer.group.getObjectByName('town-animals-cow-near').count, 0, 'no cow out at the fire');
layer.setHour('11:00');
// the fire: an animal is gone from a lot the fire has reached
layer.setFire({ minute: 100, catchMinute: () => 0 });
layer.update(.016, yard);
assert.equal(layer.stats.drawn, 0, 'nothing is drawn where the fire has passed');
layer.setFire(null);
layer.update(.016, yard);
assert.ok(layer.stats.drawn > 0);
// a sweep out of reach: the far body takes over, then nothing; never a step from drawn to gone.
// T-4183: the sweep runs the way no other cow stands within reach of its far end (the town
// drawn to the 1868-9 Sanborn sheets put a cow shed east of the O'Leary yard).
const others = animals.filter((A) => !herd.includes(A) && (A.species === 'cow' || A.species === 'calf'));
const sweep = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([ue, un]) => others.every((A) => {
  for (let d = REACH.full.far + 5; d < 200; d += 5) if (Math.hypot(A.e - (herd[0].e + ue * d), A.n - (herd[0].n + un * d)) < REACH.full.far + CELL_SLACK_M) return false;
  return true;
}));
assert.ok(sweep, 'a way out of the yard with no other cow in reach');
let last = null;
for (let d = 0; d < 200; d += 1) {
  layer.update(.016, { position: new THREE.Vector3(herd[0].e + sweep[0] * d, 6, -(herd[0].n + sweep[1] * d)) });
  const near = layer.group.getObjectByName('town-animals-cow-near').userData.attrs.anim;
  const nm = layer.group.getObjectByName('town-animals-cow-near').count, fm = layer.group.getObjectByName('town-animals-cow-far').count;
  if (d > REACH.full.far + 5) assert.equal(nm + fm, 0);
  void near; last = [nm, fm];
}
assert.deepEqual(last, [0, 0]);
// only the cells near the eye are expanded (all 17k at once held ~12 MB of a phone's heap); a cell
// left far behind is dropped and comes back as the data lays it
assert.equal(layer.stats.animals, animals.length);
assert.ok(layer.stats.expanded > 0 && layer.stats.expanded < animals.length / 10, `expanded ${layer.stats.expanded} of ${animals.length}`);
layer.update(.016, { position: new THREE.Vector3(herd[0].e + 3000, 6, -herd[0].n) });
layer.update(.016, yard);
assert.ok(layer.group.getObjectByName('town-animals-cow-near').count >= 6, 'the herd is back when the eye comes back');
assert.ok(layer.stats.expanded < animals.length / 10);
// light draws less
layer.setDetail('light');
layer.update(.016, yard);
const lightDrawn = layer.stats.drawn;
layer.setDetail('full');
layer.update(.016, yard);
assert.ok(lightDrawn <= layer.stats.drawn);
layer.dispose();
// T-4948: complementary dither partitions one silhouette. On Light the cow
// has no near mesh, so its far mesh alone must carry both shares.
const solo = await createTownAnimals1871({ doc: { ...doc, rows: [[1, 0, 0, 0, 0, 0, 0, 0, 1]] }, floorAt: () => 0 });
solo.setHour('11:00');
for (const detail of ['light', 'balanced', 'full']) {
  solo.setDetail(detail);
  const { near, far } = REACH[detail];
  const coverage = (distance, expected) => {
    solo.update(0, { position: new THREE.Vector3(distance, 1.6, 0) });
    const weight = level => {
      const mesh = solo.group.getObjectByName('town-animals-cow-' + level);
      return mesh.count ? mesh.userData.attrs.anim.getW(0) : 0;
    };
    if (detail === 'light') assert.equal(weight('near'), 0);
    assert.ok(Math.abs(weight('near') + weight('far') - expected) < 1e-6, `${detail} body at ${distance} m`);
    const shadow = solo.group.getObjectByName('town-animals-shadow');
    assert.equal(shadow.count, 1);
    assert.ok(Math.abs(shadow.geometry.attributes.aFade.getX(0) - expected) < 1e-6, `${detail} shadow at ${distance} m`);
  };
  for (let offset = -M.BAND_M / 2; offset <= M.BAND_M / 2; offset++) coverage(near + offset, 1);
  coverage(far - M.OUTER_M / 2, .5);
  solo.setFire({ minute: 90, catchMinute: () => 100 });
  coverage(near, .5);
  solo.setFire(null);
}
solo.dispose();

console.log(`town animals 1871: ${animals.length} animals (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}); `
  + `bodies near/far ${KINDS.map((k) => `${k} ${tris[k].near}/${tris[k].far}`).join(', ')}; `
  + `worst case ${Object.entries(budgets).map(([d, b]) => `${d} ${b.triangles}`).join(', ')} triangles; ok`);
