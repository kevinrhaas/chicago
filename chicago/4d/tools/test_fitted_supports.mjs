#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-4926, T-4927, T-4928. The small things that used to hang in the air now rest on something:
 *  the 1812 and 1835 cordwood ricks on two skids, the 1871 pump's spout and lever, the 1904
 *  clothes post's arm from below, the 1893 gate tents on their posts, and the awnings, counter
 *  fronts and stall backs of the 1933 fair. Reads the geometry the real builders make, no WebGL. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
  export function resolve(s, c, next) {
    if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
    return next(s, c);
  }
  export async function load(url, c, next) {
    const result = await next(url, c);
    if (url.endsWith('/js/yard.js')) result.source += '\\nexport { buildWood, pushRick };';
    if (url.endsWith('/js/lots-1871.js')) result.source += '\\nexport { itemModels, ROUND, K };';
    return result;
  }
`)}`, import.meta.url);
const ctx = new Proxy({}, { get: () => () => ctx });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const THREE = await import('three');
const read = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));
const V = (...p) => new THREE.Vector3(...p);
/** Triangles of a position array as { p: [a, b, c], n }, degenerate ones refused. */
function triangles(pos, what) {
  const out = [];
  for (let i = 0; i < pos.length; i += 9) {
    const p = [0, 3, 6].map((j) => V().fromArray(pos, i + j));
    const n = new THREE.Triangle(...p).getNormal(V());
    assert.ok(n.length() > 0.99, `${what}: a flat triangle`);
    out.push({ p, n });
  }
  return out;
}
/** First face met along a ray, front faces only as the renderer draws them. */
function caster(geometry, side = THREE.FrontSide) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side }));
  return (from, dir, far = Infinity) => new THREE.Raycaster(V(...from), V(...dir).normalize(), 0, far).intersectObject(mesh)[0] ?? null;
}

/* ---- T-4926: the cordwood ricks, both years, on sloping ground ------------------------- */
const { buildWood } = await import('../renderers/web/js/yard.js');
{
  const form = { stoveStick: 0.61 };
  const ground = (e, n) => 180 + 0.02 * e - 0.03 * n + 0.05 * Math.sin(e * 2.1);
  const terrain = { heightAt: ground, surfaceHeight: ground, sample: ground };
  const pick = (docs) => docs.filter((i) => i.kind === 'cordwood');
  const flat = (o, out = []) => {
    if (Array.isArray(o)) o.forEach((v) => flat(v, out));
    else if (o && typeof o === 'object') { if (o.kind) out.push(o); Object.values(o).forEach((v) => flat(v, out)); }
    return out;
  };
  const piles = [
    ['1812', pick(flat(read('../data/yard/1812/yard_goods_1812.json')))],
    ['1835', pick(flat(read('../data/yard/town_woodpiles.json')))],
  ];
  const buffer = () => ({ pos: [], nrm: [], uv: [], uv1: [], col: [], conf: [], blank: [0, 0], tint: [1, 1, 1],
    white: [1, 1, 1], bark: [0.4, 0.3, 0.2], split: [0.8, 0.7, 0.5], wood: null, boxCells: null });
  for (const [year, list] of piles) {
    assert.ok(list.length >= (year === '1812' ? 5 : 400), `${year}: ${list.length} ricks`);
    for (const item of list.slice(0, 60)) {
      const buf = buffer(); const problems = [];
      const L = item.length_m ?? 2; const D = item.depth_m ?? form.stoveStick;
      assert.ok(buildWood(buf, item, form, terrain, 1, problems, 'test'), `${year}: ${problems}`);
      // the last two boxes are the skids: five faces each, an open underside
      const skid = triangles(buf.pos.slice(-2 * 5 * 18), 'skid');
      const all = triangles(buf.pos, 'rick');
      for (const half of [skid.slice(0, 10), skid.slice(10)]) {
        const box = new THREE.Box3().setFromPoints(half.flatMap((t) => t.p));
        const ys = half.flatMap((t) => t.p.map((p) => p.y));
        const mid = box.getCenter(V());
        for (const t of half) assert.ok(t.n.dot(t.p[0].clone().sub(mid)) > 0, 'a skid face looks out');
        // ground all along it, from end to end
        const base = half.flatMap((t) => t.p).filter((p) => p.y === box.min.y);
        for (const p of base) assert.ok(p.y < ground(p.x, -p.z) + 0.006, `${year}: a skid end clear of the ground by ${p.y - ground(p.x, -p.z)}`);
        // and the wood lies on it: the bottom course's ends start at the skid's top
        const wood = all.slice(0, -20).flatMap((t) => t.p.map((p) => p.y));
        assert.ok(wood.some((y) => Math.abs(y - box.max.y) < 1e-6), `${year}: nothing rests on the skid`);
        assert.ok(Math.max(...ys) - Math.min(...ys) > 0.1);
      }
    }
    console.log(year, list.length, 'ricks on skids, 20 triangles each');
  }
}

/* ---- T-4927: the 1871 pump ------------------------------------------------------------- */
{
  const { itemModels, ROUND, K } = await import('../renderers/web/js/lots-1871.js');
  const sizes = {};
  for (const [name, round] of Object.entries(ROUND)) {
    const g = itemModels(round)[K.pump];
    const flat = g.index ? g.toNonIndexed() : g;
    sizes[name] = flat.attributes.position.count / 3;
    for (const key of ['position', 'normal', 'color', 'uv']) assert.ok(flat.attributes[key].array.every(Number.isFinite));
    if (!round.head) continue;
    const look = caster(flat); const both = caster(flat, THREE.DoubleSide);
    // into the mouth, past the lip, to the dark stop: a bore 14 cm deep
    const stop = look([0, 0.95, -0.6], [0, 0, 1]);
    assert.ok(Math.abs(stop.point.z - (-0.305 + 0.14)) < 1e-4, `the bore stops at ${stop.point.z}`);
    const lip = look([0.026, 0.95, -0.6], [0, 0, 1]);
    assert.ok(Math.abs(lip.point.z + 0.305) < 1e-4, 'the lip is at the mouth');
    // the bore's own wall faces inwards, so it is seen from the mouth
    assert.ok(look([0, 0.95, -0.25], [1, 0, 0]).point.x < 0.0221, 'the bore is lined');
    // the spout's outside is solid and starts inside the stock
    assert.ok(Math.abs(look([1, 0.95, -0.2], [-1, 0, 0]).point.x - 0.03) < 0.002, 'the spout is round and closed');
    assert.ok(both([0, 1.2, -0.08], [0, -1, 0], 0.3), 'the spout meets the stock');
    // the lever turns on a pin that runs from the cheek on the stock through the lever
    const pos = flat.attributes.position; const pin = [];
    for (let i = 0; i < pos.count; i += 1) {
      const p = V().fromBufferAttribute(pos, i);
      if (Math.hypot(p.y - 1.32, p.z) < 0.0162) pin.push(p.x);
    }
    assert.ok(Math.min(...pin) < 0.08 && Math.max(...pin) > 0.14, `the pin runs ${Math.min(...pin)}..${Math.max(...pin)}`);
    const cheek = look([0.5, 1.2, 0], [-1, 0, 0]);
    assert.ok(Math.abs(cheek.point.x - 0.11) < 0.002, 'the cheek stands off the stock');
  }
  console.log('1871 pump triangles', sizes);
  assert.ok(sizes.close === undefined || sizes.close < 700);
}

/* ---- T-4927: the 1904 clothes post from below ------------------------------------------ */
{
  const { createBackYards } = await import('../renderers/web/js/back-yards.js');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: false, status: 404, statusText: 'Not Found', json: async () => ({}), url: String(url) });
  const doc = { ...read('./fixtures/back_yards_test.json') };
  const posts = doc.lots.flatMap((l) => l.posts ?? []);
  assert.ok(posts.length >= 2, 'the fixture has clothes posts');
  for (const detail of ['full', 'light']) {
    const yards = await createBackYards({ doc, terrain: { surfaceHeight: () => 0, grid: { cellM: 2.5, originE: 0, originN: 0 } },
      sceneId: 'test', assetBase: new URL('http://test.invalid/'), detail, problems: [], bedOf: () => null, confidence: { patch() {} } });
    const group = yards.group; group.updateMatrixWorld(true);
    const meshes = []; group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const p of posts) {
      const arm = Number(p.arm_m) || 0.9; const h = Number(p.height_m) || 2.3;
      const a = ((p.facing_deg ?? 0) * Math.PI) / 180;
      let met = 0;
      for (const [x, z] of [[Math.cos(a), Math.sin(a)], [Math.sin(a), -Math.cos(a)]]) for (const s of [-1, 1]) {
        const t = s * (arm / 2 - 0.03);
        const ray = new THREE.Raycaster(V(p.e + x * t, h - 0.5, -p.n + z * t), V(0, 1, 0), 0, 0.6);
        const hit = ray.intersectObjects(meshes, false)[0];
        if (hit && Math.abs(hit.point.y - (h - 0.2)) < 1e-4) met += 1;
      }
      assert.equal(met, 2, `${detail}: the arm of the post at ${p.e}, ${p.n} is open below (${met})`);
    }
  }
  globalThis.fetch = realFetch;
  console.log('1904', posts.length, 'clothes post arms closed below, both tiers');
}

/* ---- T-4928: the two tents at the Midway gate, 1893 ------------------------------------ */
{
  const { drawMidwayBooth, midwayGate } = await import('../renderers/web/js/midway-booths-1893.js');
  const { furnishFair } = await import('../renderers/web/js/fair-furnishings.js');
  const { sites } = read('../data/traces/fairgrounds/1893/midway-details.json');
  const tents = sites.filter((s) => s.kind === 'kiosk' && midwayGate(s.e, s.n) === 'cottage');
  assert.equal(tents.length, 2);
  const rows = tents.map((s) => [s.kind, s.e, s.n, s.height, s.yaw, s.color, 0, 0]);
  for (const detail of ['full', 'light']) {
    const canvas = []; const poles = []; const timber = new Set();
    drawMidwayBooth('cottage', 'accent', detail === 'light', { tri() {},
      box(...a) { timber.add(a); },
      pole(u, v, y, h, r, _, top = 1) { poles.push({ u, v, y, h, r: r * Math.max(1, top) }); },
      taper(u, v, y, h, a, b, t) { canvas.push({ y, h, a, b, t }); } });
    const posts = poles.filter((p) => p.y < 0.3);
    assert.equal(posts.length, 4);
    const sides = detail === 'light' ? 10 : 20;
    // the canvas as a polygon of `sides` flats, its first corner on the long axis
    const roof = (u, v) => {
      const { y, h, a, b, t } = canvas[0];
      let k = 0;
      for (let i = 0; i < sides; i += 1) {
        const m = ((i + 0.5) * 2 * Math.PI) / sides;
        k = Math.max(k, ((u / a) * Math.cos(m) + (v / b) * Math.sin(m)) / Math.cos(Math.PI / sides));
      }
      return { inside: k < 1, y: y + h * (1 - k) / (1 - t) };
    };
    for (const p of poles) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = roof(p.u + x * p.r, p.v + z * p.r);
      if (p.y > 0.7) continue;            // the finial stands on the crown
      assert.ok(r.inside, `${detail}: a post outside the canvas`);
      assert.ok(p.y + p.h < r.y + 1e-6, `${detail}: a post through the canvas by ${p.y + p.h - r.y}`);
    }
    for (const p of posts) {
      assert.ok(Math.abs(p.y - 0.25) < 0.016, 'a post stands on the counter');
      assert.ok(Math.abs(p.u) + p.r < 0.5 && Math.abs(p.v) + p.r < 0.34, 'a post is clear of the counter edge');
      const gap = Math.min(...[-1, 1].map((s) => roof(p.u + s * p.r, p.v).y)) - (p.y + p.h);
      assert.ok(gap < 0.03, `${detail}: the canvas floats ${gap} over its post`);
    }
    const built = furnishFair(rows, () => 0, null, detail, '1893').meshes.find((m) => m.name === 'context:fair:furnishing:kiosk');
    assert.equal(built.count, 2);
    console.log('1893', detail, 'tents', built.geometry.attributes.position.count / 3, 'triangles');
  }
}

/* ---- T-4928: the stalls of the 1933 fair ----------------------------------------------- */
{
  const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
  const { gameBays1933 } = await import('../renderers/web/js/game-stations-1933.js');
  const districts = read('../data/context/1933.json').fair_districts;
  const ids = ['ride_booths', 'lincoln_drive_booths', 'midway_games'];
  const buildings = districts.flatMap((d) => d.buildings).filter((b) => ids.includes(b.id));
  assert.equal(buildings.length, 3);
  for (const detail of ['full', 'light']) for (const b of buildings) {
    const { pieces } = await createFairDistricts([{ year: '1933', buildings: [b] }], () => 0, null, detail);
    assert.equal(pieces.length, 1);
    const g = pieces[0].piece.geometry; const p = g.attributes.position;
    triangles(Array.from(p.array), b.id);
    const probe = caster(g); const any = caster(g, THREE.DoubleSide);
    let closed = 0; let stalls = 0;
    for (const part of b.parts) {
      const pts = part.pts; const h = part.height_m;
      if (h > 4.5) continue;
      stalls += 1;
      const c = pts.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
      // From outside at knee height, 12 directions: the first face met must look at the visitor
      // and no ray may cross the whole stall unseen.
      for (let k = 0; k < 12; k += 1) {
        const a = (k * Math.PI) / 6 + 0.07; const d = [Math.cos(a), Math.sin(a)];
        // start clear of the longest row, so the visitor is never inside one
        const from = [c[0] + d[0] * 90, 0.5, -(c[1] + d[1] * 90)];
        const seen = probe(from, [-d[0], 0, d[1]], 180); const met = any(from, [-d[0], 0, d[1]], 180);
        if (!met) continue;
        assert.ok(seen && seen.distance < met.distance + 0.06, `${b.id} ${detail}: see-through below the counter at ${k}`);
        closed += 1;
      }
    }
    // The awning struts, one to a post and one at the end: met from every side, by their own faces,
    // a hair under the awning at the top and against the post at the foot.
    let struts = 0;
    for (const [i, { pts, height_m: h }] of b.parts.entries()) {
      if (b.id !== 'ride_booths' || i === 2) continue;
      const [b0, a0] = pts; const w = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
      const along = [(b0[0] - a0[0]) / w, (b0[1] - a0[1]) / w];
      const mid = pts.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
      let out = [along[1], -along[0]];
      if ((mid[0] - a0[0]) * out[0] + (mid[1] - a0[1]) * out[1] > 0) out = out.map((q) => -q);
      const at = (u, o, y) => [a0[0] + along[0] * u + out[0] * o, y, -(a0[1] + along[1] * u + out[1] * o)];
      const way = (u, o, y) => [along[0] * u + out[0] * o, y, -(along[1] * u + out[1] * o)];
      const n = gameBays1933(w); const head = h - 0.74;
      for (let k = 0; k <= n; k += 1) {
        const x = k === n ? w - 0.0525 : (w * k) / n + 0.0525;
        const y = head - 0.6 + 0.488 * (0.35 / 0.615);
        for (const [from, dir, far] of [
          [at(x - 0.1, 0.4, y - 0.015), way(1, 0, 0), 0.0865], [at(x + 0.1, 0.4, y - 0.015), way(-1, 0, 0), 0.0865],
          [at(x, 0.4, y - 0.3), way(0, 0, 1), 0.3], [at(x, 0.4, y + 0.1), way(0, 0, -1), 0.1001]]) {
          const own = probe(from, dir, far);
          assert.ok(own, `${b.id} ${detail}: no strut at post ${k} from ${dir.map((q) => q.toFixed(1))}`);
        }
        const roof = any(at(x, 0.664, head - 0.113), way(0, 0, 1), 0.01);
        assert.ok(roof, `${b.id} ${detail}: the strut at post ${k} stops short of its awning`);
        struts += 1;
      }
    }
    if (b.id === 'ride_booths') assert.ok(struts >= 6, `${struts} struts`);
    console.log('1933', detail, b.id, p.count / 3, 'triangles,', stalls, 'stalls,', closed, 'knee rays closed');
    assert.ok(closed > stalls * 4);
    g.dispose(); pieces[0].piece.material.dispose();
  }
}
console.log('fitted supports: all held');
