#!/usr/bin/env node
/**
 * T-4070: the street through openings, and releasing exterior textures while inside
 * (interiors/lib/outlook.mjs; renderers/web/js/street-through.js; texture-residency.js setOutlook;
 * interior-entry.js; city-context.js markGlbPictures).
 *
 * The ticket: "Draw the street only through windows and open doors; release distant exterior
 * textures while inside." Acceptance: "Memory inside at or under the street's at the same stand."
 *
 *   1. Nothing seen is culled: from eyes on the floors of two buildings of every 1871 kit and the
 *      slice building, every sightline that reaches a window, hoist door or open street door
 *      without meeting a wall carries on into the street, and every point along it out to 300 m
 *      is drawn.
 *   2. What is culled: of the street round each eye (spheres to 300 m), the share no opening
 *      shows, by kit; rooms with no opening in view draw no street.
 *   3. The page's cull hides only what no opening shows, keeps the interiors, the sky, a mesh with
 *      children and (with shadows on) the casters, and shows everything again after the frame.
 *   4. Memory: the 1871 town round the slice building, modelled from the context kit's own pictures
 *      at a phone's (Light) and a desktop's sizes; at each critic anchor and room of the slice the
 *      textures on the GPU (counted as resident-estimate.js counts them) and the encoded pictures
 *      kept, inside, are at or under the street's at the same stand, and the test prints what is
 *      let go and what bringing it back costs. The landmarks'
 *      pictures (texture residency) go distant inside where no opening shows them.
 *   5. The page: through interior-entry.js, walking in from the street and out again, the cull and
 *      the release follow the visitor, the street is whole again outside, every picture is back,
 *      and the work in a frame is far under the frame governor's budget at the phone's throttle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { asPlaced } from '../interiors/lib/critic.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { GOVERNOR } = await import('../renderers/web/js/frame-governor.js');
const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
const ST = await import('../renderers/web/js/street-through.js');
const D = await import('../interiors/lib/door.mjs');
const job = await import('../interiors/lib/entry-job.mjs');
const batched = await import('../interiors/lib/batched.mjs');
const C = await import('../interiors/lib/cells.mjs');
const O = await import('../interiors/lib/outlook.mjs');
const { assembleInterior, finishesOf } = await import('../interiors/lib/assemble.mjs');
const { bakeWalk } = await import('../interiors/lib/walk.mjs');
const { formOf } = await import('../interiors/lib/exterior.mjs');
const { facadeOf } = await import('../renderers/web/js/city-fronts.js');
const WALL_OF = { brick: 'brick', stone: 'stone', painted: 'painted', frame: 'clapboard' };   // city-fronts.js

const root = new URL('../', import.meta.url);
const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, root), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
// T-4075: the slice as the town places it (its street restyles it to a five-storey commercial_5:
// critic.mjs asPlaced), as the page and the critic plan it.
const buildings = (context.buildings ?? context).map((b) => (b.id === 'context1871_core_0108_006_n_r03'
  ? asPlaced(b, read('data/context/1871/street_walls.json')) : b));
const finishes = finishesOf(library);
const template = (id) => kit.templates.find((t) => t.id === id);

const SLICE = 'context1871_core_0108_006_n_r03';
const EYE_M = 1.68;           // travel-settings.js WALK.eyeHeight
const THROTTLE = 4;           // tools/measure_walk_frames.mjs: the phone stand-in's CPU throttle
const DT = 1 / 60;
const MiB = 1048576;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const cache = new Map();
function prepared(b) {
  if (cache.has(b.id)) return cache.get(b.id);
  const t = template(b.kit), g = D.planFor(b, t, library);
  let out = null;
  if (g?.ok) {
    const form = formOf(t, b);
    const mesh = assembleInterior({ plan: g.plan, template: form, finishes, cells: true });
    out = { b, plan: g.plan, form, mesh, bake: bakeWalk(g.plan, { template: form }), graph: C.cellGraph(g.plan) };
  }
  cache.set(b.id, out);
  return out;
}
function sampleKit(id, n) {
  const all = buildings.filter((b) => b.kit === id);
  const step = Math.max(1, Math.floor(all.length / (n * 2)));
  const out = [];
  for (let i = 0; i < all.length && out.length < n; i += step) {
    const p = prepared(all[i]);
    if (p) out.push(p);
  }
  return out;
}
function sample() {
  const out = [prepared(buildings.find((b) => b.id === SLICE))];
  for (const t of kit.templates) out.push(...sampleKit(t.id, 2));
  return out.filter(Boolean);
}
function eyes(bake, stride) {
  const out = [];
  for (const L of bake.layers) for (let j = 0; j < bake.rows; j += stride) for (let i = 0; i < bake.columns; i += stride) {
    const c = j * bake.columns + i;
    if (L.kind[c] !== 1) continue;
    out.push([bake.x0 + (i + 0.5) * bake.cell, L.h[c] + EYE_M, bake.z0 + (j + 0.5) * bake.cell]);
  }
  return out;
}
/** Every opaque triangle of the assembled rooms (glass is seen through). */
function surfaces(mesh) {
  const parts = [];
  for (const c of mesh.classes) {
    if (c.material === 'glass') continue;
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const tri = new Float64Array(ic * 3);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let q = 0; q < ic; q++) {
        const v = (vs + c.index[is + q]) * 3;
        for (let a = 0; a < 3; a++) { const x = c.position[v + a]; tri[q * 3 + a] = x; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); }
      }
      parts.push({ tri, lo, hi });
    }
  }
  return parts;
}
function boxHit(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < lo[a] - 1e-6 || o[a] > hi[a] + 1e-6) return Infinity; continue; }
    let ta = (lo[a] - 1e-6 - o[a]) / d[a], tb = (hi[a] + 1e-6 - o[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
/** The first opaque surface facing a ray (the renderer culls back faces), as a multiple of d. */
function firstHit(parts, o, d) {
  let best = Infinity;
  for (const p of parts) {
    if (boxHit(o, d, p.lo, p.hi) >= best) continue;
    const t = p.tri;
    for (let q = 0; q < t.length; q += 9) {
      const e1 = [t[q + 3] - t[q], t[q + 4] - t[q + 1], t[q + 5] - t[q + 2]];
      const e2 = [t[q + 6] - t[q], t[q + 7] - t[q + 1], t[q + 8] - t[q + 2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (det < 1e-12) continue;
      const f = 1 / det, s = [o[0] - t[q], o[1] - t[q + 1], o[2] - t[q + 2]];
      const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
      if (u < 0 || u > 1) continue;
      const qq = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = f * (d[0] * qq[0] + d[1] * qq[1] + d[2] * qq[2]);
      if (v < 0 || u + v > 1) continue;
      const tt = f * (e2[0] * qq[0] + e2[1] * qq[1] + e2[2] * qq[2]);
      if (tt > 1e-4 && tt < best) best = tt;
    }
  }
  return best;
}

// --- 1 ------------------------------------------------------------------------------------------

test('nothing seen is culled: every sightline out through an opening is drawn to 300 m', () => {
  let rays = 0, points = 0, eyesTried = 0, built = 0, openings = 0;
  for (const p of sample()) {
    const parts = surfaces(p.mesh);
    const all = eyes(p.bake, 2).filter(([x, y, z]) => C.roomsAt(p.graph, x, y, z).length), r = rng(0x4070 + built);
    const picked = Array.from({ length: Math.min(10, all.length) }, () => all[Math.floor(r() * all.length)]);
    openings += p.graph.outside.length;
    for (const [x, y, z] of picked) {
      const look = O.outlook(p.graph, { x, y, z });           // every street door open (no leaf drawn here)
      assert.notEqual(look.street, 'all', `${p.b.id}: an eye on the floor is in a room`);
      for (const l of p.graph.outside) {
        const [a, b] = l.edge, [h0, h1] = l.heights;
        for (const u of [0.1, 0.5, 0.9]) for (const w of [0.1, 0.5, 0.9]) {
          const t = [a[0] + u * (b[0] - a[0]), h0 + w * (Math.min(h1, h0 + 4) - h0), a[1] + u * (b[1] - a[1])];
          const d = [t[0] - x, t[1] - y, t[2] - z];
          if (firstHit(parts, [x, y, z], d) < 1 - 1e-3) continue;   // a wall first: not seen
          rays++;
          const L = Math.hypot(...d), k = d.map((c) => c / L);
          for (const beyond of [0.3, 3, 15, 60, 300]) {
            const q = [t[0] + k[0] * beyond, t[1] + k[1] * beyond, t[2] + k[2] * beyond];
            points++;
            assert.ok(O.seesSphere(look, q[0], q[1], q[2], 0),
              `${p.b.id}: from (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) through ${l.portal}, ${beyond} m out is culled`);
          }
        }
      }
      eyesTried++;
    }
    built++;
  }
  assert.ok(rays > 1000, `enough sightlines (${rays})`);
  console.log(`nothing seen culled: ${rays} sightlines out through ${openings} openings from ${eyesTried} eyes in ${built} buildings, ${points} points out to 300 m`);
});

// --- 2 ------------------------------------------------------------------------------------------

test('what no opening shows is culled; a room with none in view draws no street', () => {
  const byKit = new Map();
  let none = 0, eyesTried = 0;
  for (const p of sample()) {
    const all = eyes(p.bake, 3).filter(([x, y, z]) => C.roomsAt(p.graph, x, y, z).length), r = rng(0x7040 + eyesTried);
    const picked = Array.from({ length: Math.min(12, all.length) }, () => all[Math.floor(r() * all.length)]);
    for (const [x, y, z] of picked) {
      const look = O.outlook(p.graph, { x, y, z }, { shut: (id) => p.graph.doors.some((l) => l.portal === id) });
      if (look.street === 'none') none++;
      let culled = 0, n = 0;
      for (let k = 0; k < 400; k++) {
        const a = r() * 2 * Math.PI, d = 8 + r() * 292, h = r() * 20 - y, rad = 2 + r() * 6;
        n++;
        if (!O.seesSphere(look, x + d * Math.cos(a), h, z + d * Math.sin(a), rad)) culled++;
      }
      const k = byKit.get(p.b.kit) ?? { culled: 0, n: 0 };
      k.culled += culled; k.n += n; byKit.set(p.b.kit, k);
      eyesTried++;
    }
  }
  const shares = [...byKit].map(([id, k]) => [id, k.culled / k.n]);
  for (const [id, s] of shares) assert.ok(s > 0.3, `${id}: inside, most of the street is out of view (${(s * 100).toFixed(0)} % culled)`);
  const mean = shares.reduce((a, [, s]) => a + s, 0) / shares.length;
  console.log(`culled from ${eyesTried} eyes, street doors shut: a mean ${(mean * 100).toFixed(0)} % of the street round the eye to 300 m`
    + ` (${shares.map(([id, s]) => `${id} ${(s * 100).toFixed(0)}`).join(', ')}); ${none} eyes see no street at all`);
});

// --- 3 ------------------------------------------------------------------------------------------

test('the page cull hides only what no opening shows and shows it all again after the frame', () => {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(4, 4, 4);
  const mat = new THREE.MeshBasicMaterial();
  const at = (x, z, name) => { const m = new THREE.Mesh(box, mat); m.position.set(x, 2, z); m.name = name; scene.add(m); m.updateMatrixWorld(true); return m; };
  const ahead = at(0, -30, 'ahead'), behind = at(0, 30, 'behind'), aside = at(30, 0, 'aside');
  const caster = at(-30, 0, 'caster'); caster.castShadow = true;
  const sky = at(0, 300, 'sky'); sky.frustumCulled = false;
  const parent = at(30, 30, 'parent'); parent.add(new THREE.Mesh(box, mat));
  const interior = new THREE.Group(); interior.userData.streetKeep = true; interior.add(new THREE.Mesh(box, mat)); interior.children[0].position.set(0, 0, 40); scene.add(interior);
  scene.updateMatrixWorld(true);
  let shadows = false;
  const cull = ST.createStreetCull({ scene, keep: (o) => !!o.userData.streetKeep, shadows: () => shadows });
  const sees = (o, x, y, z, r) => z - r < 0;          // only what lies toward -z is seen
  const before = new Map(); scene.traverse((o) => before.set(o, o.visible));
  cull.hide(sees);
  assert.equal(ahead.visible, true, 'seen: drawn');
  assert.equal(behind.visible, false, 'not seen: hidden');
  assert.equal(aside.visible, true, 'a sphere reaching into the view is drawn');
  assert.equal(caster.visible, true, 'reaches the view');
  assert.equal(sky.visible, true, 'frustumCulled false: left');
  assert.equal(parent.visible, true, 'a mesh with children: left');
  assert.equal(interior.children[0].visible, true, 'the interiors: left');
  cull.restore();
  for (const [o, v] of before) assert.equal(o.visible, v, `${o.name || o.type}: shown again after the frame`);
  // with shadows drawn, a caster out of view still casts on the street in view
  caster.position.set(0, 2, 60); caster.updateMatrixWorld(true);
  shadows = true; cull.hide(sees);
  assert.equal(caster.visible, true, 'with shadows on, a caster is kept');
  cull.restore(); shadows = false; cull.hide(sees);
  assert.equal(caster.visible, false, 'with shadows off, it is hidden');
  cull.restore();
  // nothing seen at all: everything of the street hidden
  cull.hide(() => false);
  assert.ok(!ahead.visible && !behind.visible && interior.children[0].visible && sky.visible);
  cull.restore();
  for (const [o, v] of before) if (o !== caster) assert.equal(o.visible, v);
});

// --- 4: the town round the slice, as the test models it -----------------------------------------

/** The context kit's pictures, read from kit.glb: { name, w, h } in image order. */
function kitPictures() {
  const buf = fs.readFileSync(new URL('data/context/1871/kit.glb', root));
  const L = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + L).toString());
  const bin = 20 + L + 8;
  return { buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), images: json.images.map((im, i) => {
    const v = json.bufferViews[im.bufferView], by = buf.subarray(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + v.byteLength);
    let w = 0, h = 0;
    for (let k = 2; k < by.length;) {
      if (by[k] !== 0xff) { k++; continue; }
      const m = by[k + 1];
      if (m >= 0xc0 && m <= 0xc3) { h = by.readUInt16BE(k + 5); w = by.readUInt16BE(k + 7); break; }
      k += 2 + by.readUInt16BE(k + 2);
    }
    return { name: im.name, index: i, w, h };
  }) };
}

/** A JPEG's size from its frame header, capped as city-context.js draws it: what decoding gives. */
function jpegSize(bytes, cap) {
  const by = Buffer.from(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength);
  for (let k = 2; k < by.length;) {
    if (by[k] !== 0xff) { k++; continue; }
    const m = by[k + 1];
    if (m >= 0xc0 && m <= 0xc3) {
      const h = by.readUInt16BE(k + 5), w = by.readUInt16BE(k + 7);
      const s = cap && Math.max(w, h) > cap ? cap / Math.max(w, h) : 1;
      return { width: Math.round(w * s), height: Math.round(h * s) };
    }
    k += 2 + by.readUInt16BE(k + 2);
  }
  throw Error('no JPEG frame header');
}

/** A renderer that keeps three's bookkeeping of what is on the GPU (resident-estimate.js reads it). */
function fakeRenderer() {
  const props = new WeakMap();
  const get = (t) => { let p = props.get(t); if (!p) { p = {}; props.set(t, p); } return p; };
  const census = { uploads: 0, uploadBytes: 0 };
  return {
    census, shadowMap: { enabled: false }, properties: { get },
    initTexture(t) {
      const p = get(t);
      if (p.__webglTexture !== undefined && p.__version === t.version) return;
      if (!p.listening) { p.listening = true; t.addEventListener('dispose', () => { delete get(t).__webglTexture; }); }
      p.__webglTexture = {}; p.__version = t.version;
      census.uploads++; census.uploadBytes += ST.textureBytes(t);
    },
  };
}
/** Draw a frame as three would upload it: every texture of every mesh drawn. */
function draw(scene, renderer) {
  scene.traverseVisible((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v?.isTexture) renderer.initTexture(v);
  });
}

/**
 * The 1871 town round a building, as city-context.js lays it at a tier: near forms in 75 m cells
 * by kit template within the near reach (Light) with the kit's atlas, far forms by 500 m tile
 * beyond, and the detail fronts in 100 m cells within the ring radius of each jaunt stop, by
 * facade family, with their parts sheet. Each picture is the kit's own at the tier's size (Light
 * draws every sheet over 1024 px at 1024); on a phone the page holds none of them once uploaded
 * (upload-release.js freeUploadedPictures), on a desktop it keeps them.
 */
function town(centre, { phone }) {
  const { buffer, images } = kitPictures();
  const cap = phone ? 1024 : null;
  const stub = { width: 1, height: 1 };
  const tex = new Map();
  const picture = (name) => {
    if (tex.has(name)) return tex.get(name);
    const im = images.find((i) => i.name === name);
    const k = cap && Math.max(im.w, im.h) > cap ? cap / Math.max(im.w, im.h) : 1;
    const t = new THREE.Texture(phone ? stub : { width: Math.round(im.w * k), height: Math.round(im.h * k) });
    t.userData.size = [Math.round(im.w * k), Math.round(im.h * k)];
    if (phone) t.source.data = { width: t.userData.size[0], height: t.userData.size[1] };   // as uploaded; freed below
    t.name = name; t.userData.glbPicture = { url: 'kit.glb', image: im.index, cap, size: t.userData.size };
    tex.set(name, t);
    return t;
  };
  const atlas = new THREE.MeshStandardMaterial({ name: 'city_context_1871_atlas', map: picture('facade_basecolor'),
    normalMap: picture('facade_normal'), roughnessMap: picture('facade_orm'), metalnessMap: picture('facade_orm') });
  const fronts = Object.fromEntries(['brick', 'stone', 'clapboard', 'painted'].map((f) => [f, new THREE.MeshStandardMaterial({
    name: `fronts_${f}`, map: picture(`fronts_${f}_basecolor`), normalMap: picture(`fronts_${f}_normal`) })]));
  const parts = new THREE.MeshStandardMaterial({ name: 'fronts_parts', map: picture('fronts_parts_basecolor') });
  const group = new THREE.Group(); group.name = 'context:1871';
  const boxOf = (rows, material, name, lift = 0) => {
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity, h = 0;
    for (const r of rows) {
      const R = Math.hypot(r.width_m, r.depth_m) / 2;
      e0 = Math.min(e0, r.e - R); e1 = Math.max(e1, r.e + R); n0 = Math.min(n0, r.n - R); n1 = Math.max(n1, r.n + R); h = Math.max(h, r.eave_m);
    }
    const g = new THREE.BoxGeometry(e1 - e0, h + lift, n1 - n0);
    const m = new THREE.Mesh(g, material);
    m.position.set((e0 + e1) / 2, (h + lift) / 2 + 3.2, -(n0 + n1) / 2); m.name = name;
    group.add(m);
    return m;
  };
  const NEAR = phone ? 260 + 175 : 850;          // city-context.js nearReach
  const cells = new Map(), tiles = new Map();
  for (const b of buildings) {
    const d = Math.hypot(b.e - centre.e, b.n - centre.n);
    if (d > 2000) continue;
    const key = d < NEAR ? `near:${b.kit}:${Math.floor(b.e / 75)},${Math.floor(b.n / 75)}` : `far:${Math.floor(b.e / 500)},${Math.floor(b.n / 500)}`;
    const map = d < NEAR ? cells : tiles;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(b);
  }
  for (const [k, rows] of [...cells, ...tiles]) boxOf(rows, atlas, k);
  // the detail fronts: city-context.js buildFronts, within the ring radius (Light 60 m) of each stop
  const rings = read('data/context/1871/detail-rings.json');
  const radius = phone ? 60 : rings.radius_m.full, show = phone ? rings.show_m.light : rings.show_m.full;
  const frontCells = new Map();
  for (const b of buildings) {
    if (Math.hypot(b.e - centre.e, b.n - centre.n) > show + 100) continue;
    if (!rings.rings.some((g) => g.points.some((p) => Math.hypot(p[0] - b.e, p[1] - b.n) <= radius))) continue;
    const key = `${Math.floor(b.e / 100)},${Math.floor(b.n / 100)}`;
    if (!frontCells.has(key)) frontCells.set(key, []);
    frontCells.get(key).push(b);
  }
  for (const [k, rows] of frontCells) {
    const ce = (Math.floor(rows[0].e / 100) + 0.5) * 100, cn = (Math.floor(rows[0].n / 100) + 0.5) * 100;
    if (Math.hypot(ce - centre.e, cn - centre.n) > show) continue;           // the cells shown (fronts.showM)
    for (const f of Object.keys(fronts)) {
      const mine = rows.filter((b) => WALL_OF[facadeOf(b.facade, template(b.kit)?.material)] === f);
      if (mine.length) boxOf(mine, fronts[f], `fronts:${f}:${k}`, 0.5);
    }
    boxOf(rows, parts, `fronts:parts:${k}`, 0.6);
  }
  group.updateMatrixWorld(true);
  return { group, buffer, textures: [...tex.values()], stub };
}

/**
 * The texture bytes on the GPU, as resident-estimate.js counts them (each uploaded source once,
 * at its texels), except that a phone's picture swapped for one texel once uploaded counts at the
 * size it went up at (street-through.js textureBytes), as the GPU still holds it.
 */
function texBytes(scene, renderer) {
  const seen = new Set();
  let sum = 0;
  scene.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) for (const v of Object.values(m)) {
      if (!v?.isTexture || seen.has(v.source) || renderer.properties.get(v).__webglTexture === undefined) continue;
      seen.add(v.source); sum += ST.textureBytes(v);
    }
  });
  return sum;
}

/** Stands: the slice's critic anchors and the middle of each of its rooms, at the eye. */
function stands(p) {
  const anchors = read('interiors/critic/anchors-1871.json').anchors;
  const out = anchors.map((a) => ({ id: a.id, x: a.at[0], z: a.at[1], y: p.plan.levels[a.level].floor_m + EYE_M }));
  for (const r of p.plan.rooms) {
    const xs = r.polygon.map((q) => q[0]), zs = r.polygon.map((q) => q[1]);
    const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
    if (!C.roomsAt(p.graph, c.x, p.plan.levels[r.level].floor_m + EYE_M, c.z).length) continue;
    out.push({ id: r.id, ...c, y: p.plan.levels[r.level].floor_m + EYE_M });
  }
  return out;
}

test('memory inside is at or under the street\'s at the same stand; what is let go, and what bringing it back costs', async () => {
  const p = prepared(buildings.find((b) => b.id === SLICE));
  const frame = D.contextFrame(p.b);
  const report = [];
  for (const phone of [true, false]) {
    const ids = [];
    let streetMiB = 0, savedMax = 0, savedMin = Infinity, fetchedMax = 0, encodedMax = 0, framesMax = 0, uploadMax = 0, released = new Set();
    for (const s of stands(p)) {
      const scene = new THREE.Scene();
      const t = town({ e: p.b.e, n: p.b.n }, { phone });
      scene.add(t.group);
      const renderer = fakeRenderer();
      draw(scene, renderer);                       // the street: every picture up
      if (phone) for (const tx of t.textures) tx.source.data = t.stub;   // and the page's copy let go
      const street = texBytes(scene, renderer);
      streetMiB = street / MiB;
      const release = ST.createExteriorRelease({ THREE, renderer, roots: () => [t.group], uploadBytesPerFrame: (phone ? 4 : 16) * MiB,
        fetchBytes: async () => t.buffer,
        decode: async (bytes, mime, cap) => {
          assert.ok(bytes.byteLength > 1000 && /jpeg/.test(mime), 'the picture\'s own encoded bytes');
          return jpegSize(bytes, cap);
        } });
      const look = O.nearOutlook(p.graph, { x: s.x, y: s.y, z: s.z });
      const keep = O.worldTest(look, frame);
      const seen = (m) => { const q = ST.worldSphere(m); return !q || keep(q[0], q[1], q[2], q[3]); };
      const drawTest = O.worldTest(O.outlook(p.graph, { x: s.x, y: s.y, z: s.z }), frame);
      const cull = ST.createStreetCull({ scene });
      // inside: frames until the release settles (HOLD_S, then the fetch)
      let worst = 0;
      for (let k = 0; k < 150; k++) {
        release.update(DT, seen);
        await new Promise((r) => setImmediate(r));
        cull.hide((o, x, y, z, r) => !release.pending(o) && drawTest(x, y, z, r));
        draw(scene, renderer);
        cull.restore();
        worst = Math.max(worst, texBytes(scene, renderer) + release.census.encodedBytes);
      }
      const inside = texBytes(scene, renderer) + release.census.encodedBytes;
      assert.ok(worst <= street, `${phone ? 'phone' : 'desktop'} ${s.id}: inside ${(worst / MiB).toFixed(1)} MiB, over the street's ${(street / MiB).toFixed(1)}`);
      // nothing drawn is drawn with a picture let go
      scene.traverseVisible((o) => { if (o.isMesh && drawTest(...ST.worldSphere(o))) assert.ok(!release.pending(o), `${s.id}: ${o.name} drawn while its picture is away`); });
      const saved = street - inside;
      savedMax = Math.max(savedMax, saved); savedMin = Math.min(savedMin, saved);
      for (const e of release.entries.values()) if (e.state !== 'resident') released.add([...e.textures.keys()][0].name);
      fetchedMax = Math.max(fetchedMax, release.census.fetchedBytes); encodedMax = Math.max(encodedMax, release.census.peakEncodedBytes);
      // out again: everything back, paced
      const before = renderer.census.uploadBytes;
      let frames = 0;
      for (; frames < 600 && (release.census.released > 0 || frames === 0); frames++) {
        release.update(DT, null);
        await new Promise((r) => setImmediate(r));
        draw(scene, renderer);
      }
      assert.equal(release.census.released, 0, `${s.id}: every picture back on the street`);
      assert.equal(texBytes(scene, renderer), street, `${s.id}: the street's memory as it was`);
      for (const tx of t.textures) for (const m of release.entries.get(tx.source)?.textures.get(tx)?.owners ?? []) assert.equal(m[0][m[1]], tx, 'every slot has its own picture again');
      framesMax = Math.max(framesMax, frames); uploadMax = Math.max(uploadMax, renderer.census.uploadBytes - before);
      ids.push(`${s.id} ${(saved / MiB).toFixed(1)}`);
    }
    report.push(`${phone ? 'phone (Light)' : 'desktop (Full)'}: of the town's ${streetMiB.toFixed(1)} MiB of pictures, let go ${(savedMin / MiB).toFixed(1)}-${(savedMax / MiB).toFixed(1)} MiB by stand`
      + ` (${[...released].sort().join(', ') || 'nothing'}); back on the way out: ${(uploadMax / MiB).toFixed(1)} MiB uploaded in ${framesMax} frames,`
      + ` ${(fetchedMax / MiB).toFixed(1)} MiB read from the cached kit.glb, ${(encodedMax / 1024).toFixed(0)} KiB of encoded pictures held while inside`);
    report.push(`  by stand (MiB let go): ${ids.join(', ')}`);
  }
  console.log(report.join('\n'));
});

test('the landmarks\' pictures go distant inside where no opening shows them, and come back outside', async () => {
  // texture-residency.js, with its GLB record stubbed (no GLTFLoader here): every source is a
  // picture whose page copy is kept (a desktop), with KTX2-style levels for its stand-in
  const src = fs.readFileSync(new URL('renderers/web/js/texture-residency.js', root), 'utf8')
    .replace("from './shared-images.js'", `from 'data:text/javascript,${encodeURIComponent('export const glbImageSource=()=>({encoded:null});export const retireSharedImage=()=>{};export const sourceTextureSlots=()=>new Map();')}'`)
    .replace("import { noteReleasedLevels } from './upload-release.js';", 'const noteReleasedLevels = () => {};');
  const { createTextureResidency } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  const p = prepared(buildings.find((b) => b.id === SLICE));
  const frame = D.contextFrame(p.b);
  const group = new THREE.Group();
  const sidecars = fs.readdirSync(new URL('data/sidecars/1871/', root)).filter((f) => f.endsWith('.json'))
    .map((f) => read(`data/sidecars/1871/${f}`)).filter((j) => j.placement && Math.hypot(j.placement.local_e - p.b.e, j.placement.local_n - p.b.n) < 200);
  const meshes = sidecars.map((j) => {
    const levels = Array.from({ length: 9 }, (_, i) => ({ width: 256 >> i, height: 256 >> i, data: new Uint8Array(Math.max(1, (256 >> i) ** 2)) }));
    const t = new THREE.CompressedTexture(levels, 256, 256, THREE.RGBA_ASTC_4x4_Format);
    const m = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshStandardMaterial({ map: t }));
    m.position.set(j.placement.local_e, 13.2, -j.placement.local_n); m.name = j.id;
    group.add(m);
    return m;
  });
  group.updateMatrixWorld(true);
  const renderer = fakeRenderer();
  const residency = createTextureResidency({ group, renderer, tier: 'full' });
  const eyeAt = (s) => { const [e, n] = D.toWorld(frame, s.x, s.z); return new THREE.Vector3(e, frame.y + s.y, -n); };
  const st = stands(p);
  residency.prime(eyeAt(st[0]));
  const street = residency.state.resident;
  assert.ok(street > 0, 'on the street, the landmarks within the desktop reach are resident');
  let heldMax = 0;
  for (const s of st) {
    const look = O.nearOutlook(p.graph, { x: s.x, y: s.y, z: s.z });
    residency.setOutlook(O.worldTest(look, frame));
    for (let k = 0; k < 3; k++) residency.tick(eyeAt(s));
    assert.ok(residency.state.resident <= street, `${s.id}: no more pictures than the street keeps`);
    heldMax = Math.max(heldMax, residency.state.outlookHeld);
  }
  residency.setOutlook(null);
  for (let k = 0; k < 60; k++) residency.tick(eyeAt(st[0]));
  // back on the street: every landmark within the reach a visitor walking up finds (enterM) is
  // up again with its own picture; one inside leaveM only, let go indoors, waits until the visitor
  // comes within enterM of it, as it would walking up from afar (no more than the street held)
  const eye = eyeAt(st[0]);
  const near = meshes.filter((m) => { const q = ST.worldSphere(m); return eye.distanceTo(new THREE.Vector3(q[0], q[1], q[2])) - q[3] < residency.state.enterM; });
  assert.ok(near.length > 0);
  assert.equal(residency.state.resident, near.length, 'outside, the street\'s reach is up again');
  assert.ok(residency.state.resident <= street);
  assert.ok(residency.state.resident > 0);
  console.log(`landmarks: of ${meshes.length} within 200 m of the slice, ${street} resident on the street (desktop reach 160 m);`
    + ` inside, up to ${heldMax} of those go distant where no opening shows them (on a phone's 70 m reach none of them is resident here)`);
});

// --- 5 ------------------------------------------------------------------------------------------

test('the page: walking in, the street is drawn through the openings and the pictures follow; walking out, all is back', async () => {
  const b = buildings.find((q) => q.id === SLICE);
  const frame = D.contextFrame(b);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const probe = D.prepareEntry({ building: b, template: template(b.kit), library });
  const d = probe.bake.doors.find((x) => probe.plan.portals.find((q) => q.id === x.portal).exterior?.side === 0) ?? probe.bake.doors[0];
  const [se, sn] = D.toWorld(frame, d.out[0] + 6 * d.normal[0], d.out[1] + 6 * d.normal[1]);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: se, local_n: sn } });
  const interactions = createInteractions();
  const t0 = template(b.kit), form = formOf(t0, b), rad = -b.bearing_deg * Math.PI / 180;
  const row = { id: b.id, row: b, t: form, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m, bearing: b.bearing_deg,
    cos: Math.cos(rad), sin: Math.sin(rad), radius: Math.hypot(b.width_m, b.depth_m) / 2 };
  const t = town({ e: b.e, n: b.n }, { phone: true });
  scene.add(t.group);
  const renderer = fakeRenderer();
  draw(scene, renderer);
  for (const tx of t.textures) tx.source.data = t.stub;
  const street0 = texBytes(scene, renderer);
  const streetMeshes = [];
  t.group.traverse((o) => { if (o.isMesh) streetMeshes.push(o); });
  let residencyCalls = 0;
  const street = {
    cull: ST.createStreetCull({ scene, keep: (o) => !!o.userData?.streetKeep }),
    release: ST.createExteriorRelease({ THREE, renderer, roots: () => [t.group], fetchBytes: async () => t.buffer,
      decode: async (bytes, mime, cap) => jpegSize(bytes, cap) }),
    sphere: ST.worldSphere,
    residency: () => ({ setOutlook: () => { residencyCalls++; } }),
  };
  const entry = createInteriorEntry({ THREE, scene, walker, contextCity: { footprintsNear: () => [row] }, interactions,
    libs: { door: D, job, batched, kit, library, cells: C, outlook: O }, prepare: (payload) => D.prepareEntry(payload), street });
  walker.teleport({ local_e: se, local_n: sn });
  entry.scan();
  await entry.pending;
  await new Promise((r) => setImmediate(r));
  const frameOf = async () => {
    const t1 = performance.now();
    interactions.update(DT); entry.update(DT);
    const n = entry.beforeRender();
    const ms = performance.now() - t1;
    draw(scene, renderer);
    entry.afterRender();
    await new Promise((r) => setImmediate(r));
    return { n, ms };
  };
  // on the street: nothing hidden
  let f = await frameOf();
  assert.equal(f.n, 0, 'on the street the town is drawn whole');
  assert.equal(entry.outlook, null);
  const door = entry.doors().find((q) => q.portal === d.portal);
  assert.ok(interactions.act(door.id).ok);
  for (let k = 0; k < 120; k++) await frameOf();
  // in: a metre and a half into the sales room
  const [ie, inn] = D.toWorld(frame, d.in[0] - 1.5 * d.normal[0], d.in[1] - 1.5 * d.normal[1]);
  walker.teleport({ local_e: ie, local_n: inn });
  let hiddenMax = 0;
  for (let k = 0; k < 120; k++) { f = await frameOf(); hiddenMax = Math.max(hiddenMax, f.n); }
  assert.ok(entry.outlook && entry.outlook.street === 'some', 'inside the sales room the street is seen through its front');
  assert.ok(hiddenMax > 0, 'inside, the town out of view is hidden');
  assert.ok(streetMeshes.every((m) => m.visible), 'and shown again after each frame');
  assert.ok(residencyCalls > 0, 'the landmarks\' residency is told what is seen');
  // deeper in: the back store, then up to the second floor's back room, out of sight of the door
  const backRoom = probe.plan.rooms.find((r) => r.id === 'f2_room1') ?? probe.plan.rooms[probe.plan.rooms.length - 1];
  const xs = backRoom.polygon.map((q) => q[0]), zs = backRoom.polygon.map((q) => q[1]);
  const [be, bn] = D.toWorld(frame, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2);
  const standAt = (e, n) => {
    walker.teleport({ local_e: e, local_n: n });
    walker.state.groundY = frame.y + probe.plan.levels[backRoom.level].floor_m; walker.state.eyeY = walker.state.groundY + EYE_M;
  };
  standAt(be, bn);
  for (let k = 0; k < 150; k++) { f = await frameOf(); hiddenMax = Math.max(hiddenMax, f.n); }
  const inside = texBytes(scene, renderer) + street.release.census.encodedBytes;
  assert.ok(inside <= street0, `inside ${(inside / MiB).toFixed(1)} MiB, the street ${(street0 / MiB).toFixed(1)}`);
  // the work in a frame, warm, the least of five tries each: standing (the outlook kept, each mesh's
  // answer remembered) and a step on (the outlook and the near outlook worked out again)
  const still = [], step = [];
  for (let k = 0; k < 5; k++) {
    standAt(be + (k % 2 ? 0.3 : 0), bn);
    step.push((await frameOf()).ms);
    still.push((await frameOf()).ms);
  }
  const stillMs = Math.min(...still) * THROTTLE, stepMs = Math.min(...step) * THROTTLE;
  assert.ok(stillMs < GOVERNOR.budget60 / 8, `standing, the street's work in a frame ${stillMs.toFixed(2)} ms at 4x against ${GOVERNOR.budget60} ms`);
  assert.ok(stepMs < GOVERNOR.budget60 / 3, `a step on, ${stepMs.toFixed(2)} ms at 4x against ${GOVERNOR.budget60} ms`);
  // out again
  walker.teleport({ local_e: se, local_n: sn });
  for (let k = 0; k < 240 && street.release.census.released > 0; k++) await frameOf();
  f = await frameOf();
  assert.equal(entry.outlook, null);
  assert.equal(street.release.census.released, 0, 'every picture back on the street');
  assert.equal(texBytes(scene, renderer), street0, 'the street\'s memory as it was');
  assert.ok(streetMeshes.every((m) => m.visible), 'the town whole');
  console.log(`the page: inside, up to ${hiddenMax} of the town's ${streetMeshes.length} meshes hidden a frame; ${((street0 - inside) / MiB).toFixed(1)} MiB of pictures let go`
    + ` in the back room; the outlook, the release and the cull ${stillMs.toFixed(2)} ms a frame standing and ${stepMs.toFixed(2)} ms a step on, at 4x,`
    + ` against the governor's ${GOVERNOR.budget60} ms`);
  entry.dispose();
});
