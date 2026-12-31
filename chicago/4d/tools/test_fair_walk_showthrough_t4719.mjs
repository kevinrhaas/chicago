#!/usr/bin/env node
// T-4719 (the owner, on an iPad, 1933 dev, 2026-12-27: walking Leif Eriksen Drive by Chrysler Motors
// and by the Burlington locomotive at the Travel and Transport Building, "a second walk surface shows
// through the paving as we walk").
//
// Two flat layers a centimetre apart are drawn in height order near the eye, where a centimetre is
// many steps of the depth buffer. Further off a centimetre is less than one step and the layers'
// polygon offsets decide instead: a layer pulled forward harder than the one laid over it wins from
// about Δh / (Δfactor × pixel angle) on, some 8 m for 1 cm and a factor of 2 on an iPad. So a layer
// laid ON another must be pulled forward at least as hard as it; where it is not, the upper layer is
// drawn only in a band at the walker's feet, cut by the triangle edges of the lower one, and that band
// moves as they walk.
//
// The real Light and Full 1933 cities are built (context.js, as main.js builds them; CPU, about 40 s).
// Every opaque upward face within 40 cm of the ground across the fair is gathered, and on a 1 m grid
// each pair of layers stacked under 3 cm apart is put to the depth sums of an eye 1.6 m up (near
// plane 0.1 m, 62 degrees over 1668 pixels, a 24-bit depth buffer). A pair whose lower layer wins
// inside the far plane is a show-through; its plan area is counted. Node evidence, not a picture.
//
//   the Greyhound lanes laid on Leif Eriksen Drive (the first picture)          must be 0 m²
//   the Burlington apron laid over the walk to the locomotive (the second)      must be 0 m²
//   every other layer showing through or under a fair walk                       must not grow
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const web = new URL('../renderers/web/', import.meta.url), vendor = new URL('vendor/three-0.185.1/', web).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { WALK_LIFT, WALK_DEPTH_OFFSET } = await import('../renderers/web/js/fair-walks.js');

const data = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', data)));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };

// The depth sums at walking height. A ground plane seen from h has a depth slope of near × pixel / h
// per pixel at every distance; two planes Δh apart differ by near × Δh / (d × h) at distance d.
// The second picture's place: the Burlington apron's approach between No. 35's pilot and the stairs.
const APRON = [2522, -5826];
const EYE = 1.6, NEAR = .1, FAR = 3000, PIXEL = 2 * Math.tan(31 * Math.PI / 180) / 1668, STEP = 2 ** -24;
const SLOPE = NEAR * PIXEL / EYE;
/** Metres from the eye beyond which the lower layer is drawn over the upper, or Infinity. */
function showsFrom(upper, lower, gap) {
  const pull = (upper.factor - lower.factor) * SLOPE + (upper.units - lower.units) * STEP;
  return pull > 0 ? NEAR * Math.max(gap, 1e-4) / (EYE * pull) : Infinity;
}

async function measure(detail) {
  const fetched = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(await readFile(url));
  const city = await createContext({ sceneId: '1933', dataBase: data, terrain, detail });
  globalThis.fetch = fetched;
  city.group.updateMatrixWorld(true);

  // Opaque upward faces near the ground, in a 4 m grid.
  const layers = [], CELL = 4, grid = new Map(), v = [0, 1, 2].map(() => new THREE.Vector3());
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), up = new THREE.Vector3(), one = new THREE.Matrix4(), world = new THREE.Matrix4();
  const shown = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
  city.group.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !shown(o)) return;
    const m = [o.material].flat()[0];
    if (m.transparent || m.depthWrite === false || m.depthTest === false) return;
    const p = o.geometry.attributes.position, index = o.geometry.index, count = index ? index.count : p.count;
    const layer = { mesh: o, name: o.name, factor: m.polygonOffset ? m.polygonOffsetFactor : 0, units: m.polygonOffset ? m.polygonOffsetUnits : 0, tris: [] };
    for (let r = 0; r < (o.isInstancedMesh ? o.count : 1); r++) {
      world.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(r, one); world.multiply(one); }
      for (let t = 0; t + 2 < count; t += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).applyMatrix4(world);
        up.crossVectors(ab.subVectors(v[1], v[0]), ac.subVectors(v[2], v[0]));
        const length = up.length();
        if (length < 1e-9 || up.y / length < .9) continue;
        const e = (v[0].x + v[1].x + v[2].x) / 3, n = -(v[0].z + v[1].z + v[2].z) / 3;
        if (!field.contains(e, n) || Math.abs(v[0].y - field.sample(e, n)) > .4) continue;
        layer.tris.push(v[0].x, -v[0].z, v[0].y, v[1].x, -v[1].z, v[1].y, v[2].x, -v[2].z, v[2].y);
      }
    }
    if (!layer.tris.length) return;
    const li = layers.push(layer) - 1, t = layer.tris;
    for (let i = 0; i < t.length; i += 9) {
      const x0 = Math.floor(Math.min(t[i], t[i + 3], t[i + 6]) / CELL), x1 = Math.floor(Math.max(t[i], t[i + 3], t[i + 6]) / CELL);
      const y0 = Math.floor(Math.min(t[i + 1], t[i + 4], t[i + 7]) / CELL), y1 = Math.floor(Math.max(t[i + 1], t[i + 4], t[i + 7]) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = x * 100003 + y;
        let list = grid.get(key);
        if (!list) grid.set(key, list = []);
        list.push(li, i);
      }
    }
  });
  const tops = (e, n) => {
    const out = new Map(), list = grid.get(Math.floor(e / CELL) * 100003 + Math.floor(n / CELL)) ?? [];
    for (let j = 0; j < list.length; j += 2) {
      const li = list[j], i = list[j + 1], t = layers[li].tris;
      const [x1, y1, x2, y2, x3, y3] = [t[i], t[i + 1], t[i + 3], t[i + 4], t[i + 6], t[i + 7]];
      const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(d) < 1e-12) continue;
      const a = ((y2 - y3) * (e - x3) + (x3 - x2) * (n - y3)) / d, b = ((y3 - y1) * (e - x3) + (x1 - x3) * (n - y3)) / d, c = 1 - a - b;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      const h = a * t[i + 2] + b * t[i + 5] + c * t[i + 8];
      if (!(out.get(li) >= h)) out.set(li, h);
    }
    return [...out].sort((p, q) => q[1] - p[1]);
  };

  // A 1 m grid over the fair and its edges.
  const pairs = new Map(), cam = new THREE.PerspectiveCamera(30, 1, .05, 100);
  const owner = (layer, e, n) => {
    if (!/:district:/.test(layer.name)) return layer.name;
    cam.position.set(e, field.sample(e, n) + 1.5, -n); cam.rotation.set(-Math.PI / 2, 0, 0); cam.updateMatrixWorld();
    return `${layer.name} (${city.pickAt({ x: 0, y: 0 }, cam)?.id ?? '?'})`;
  };
  for (let e = 1300; e <= 3400; e++) for (let n = -7200; n <= -1000; n++) {
    const list = tops(e + .5, n + .5);
    for (let i = 0; i + 1 < list.length; i++) {
      const [ui, uh] = list[i], [li, lh] = list[i + 1], gap = uh - lh;
      if (gap > .03) continue;
      const from = showsFrom(layers[ui], layers[li], gap);
      if (!(from < FAR)) continue;
      const key = `${owner(layers[ui], e + .5, n + .5)} over ${owner(layers[li], e + .5, n + .5)}`;
      const row = pairs.get(key) ?? { m2: 0, from: Infinity, at: null };
      row.m2++; row.from = Math.min(row.from, from); row.at ??= [e + .5, n + .5];
      if (Math.hypot(e + .5 - APRON[0], n + .5 - APRON[1]) < 25) row.apron = (row.apron ?? 0) + 1;
      pairs.set(key, row);
    }
  }
  return pairs;
}

const sum = (pairs, test, at = 'm2') => [...pairs].filter(([key]) => test(key)).reduce((s, [, r]) => s + (r[at] ?? 0), 0);
const walk = (key) => /context:fair:walk:/.test(key);
const results = {};
for (const detail of ['light', 'full']) {
  const pairs = await measure(detail);
  const lanes = sum(pairs, (k) => /auto-liner-lanes over context:fair:leif_eriksen/.test(k));
  const apron = sum(pairs, (k) => /travel_rail_exhibit_1933/.test(k) && walk(k), 'apron');
  const walks = sum(pairs, walk), all = sum(pairs, () => true);
  results[detail] = { lanes, apron, walks, all };
  console.log(`${detail}: lanes on Leif Eriksen Drive ${lanes} m², Burlington apron over the walk ${apron} m², `
    + `a fair walk in the pair ${walks} m², every pair ${all} m²`);
  for (const [key, r] of [...pairs].sort((p, q) => q[1].m2 - p[1].m2).slice(0, 14)) {
    console.log(`  ${String(r.m2).padStart(7)} m²  ${key}  (lower drawn from ${r.from.toFixed(1)} m, at ${r.at.join(', ')})`);
  }
  assert.equal(lanes, 0, `${detail}: the Greyhound lanes show through and under Leif Eriksen Drive's band`);
  assert.equal(apron, 0, `${detail}: the Burlington apron shows over the walk to the locomotive only at the walker's feet`);
  // T-4720. Count the remaining narrow contacts at threshold slabs,
  // and the lap under the stage railway separately
  // from the extensive overlaps at the bridge feet, beds and yards.
  assert.equal(all - walks, 0, `${detail}: a yard, street or other ground layer flips`);
  const limit = detail === 'light' ? 51 : 52; // Full also draws the Lincoln cabins.
  assert.ok(walks <= limit, `${detail}: ${walks} m² of layers flip with distance on or under a fair walk (at most ${limit})`);
  for (const [key, {m2}] of pairs) {
    assert.match(key, /\((sears_roebuck|streets_paris|florida_tropical_house|pageant_stage|italian_pavilion|general_exhibits|lincoln_group_cabins)\)|:cyclone |:lagoon_landing_venetian /,
      `${detail}: new ground overlap (${m2} m²) at ${key}`);
  }
}

// The rule, at its source: the lanes are pulled toward the eye harder than the bands they are laid on
// and less than the inner drive and walks laid over them, and the apron lies under the walk's top.
const { LANE_DEPTH_OFFSET } = await import('../renderers/web/js/fair-buses-1933.js');
assert.ok(LANE_DEPTH_OFFSET.factor < -1 && LANE_DEPTH_OFFSET.factor > WALK_DEPTH_OFFSET.factor,
  'the lanes are pulled between Leif Eriksen Drive\'s band (1) and the inner drive and walks (2)');
const rail = await readFile(new URL('js/rail-display-1933.js', web), 'utf8');
assert.match(rail, /const z=WALK_LIFT-\.01, top=datum\+z/, "rail-display-1933.js lays the Burlington apron under the walks' top");
console.log('ok', JSON.stringify(results));
