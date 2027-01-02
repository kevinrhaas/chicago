#!/usr/bin/env node
/**
 * T-4116: models for the furniture and dressing pieces (interiors/lib/models.mjs, the model kit
 * interiors/furniture/models.json), drawn instanced from the shared kit
 * (interiors/lib/furniture-draw.mjs).
 *
 * The ticket's acceptance: every furniture and dressing piece kind T-4073 and T-4074 place has a
 * model, made in the repo and dated to the scene years it serves; the pieces draw instanced from
 * the shared kit inside T-4056's kit and draw allowances; each model checked against a period
 * reference recorded with it.
 *
 *   1. Every kind the period and dressing kits place, in every year the room libraries place it
 *      (1812, 1835, 1871, 1904), has a model whose years take that year; every kind of both kits
 *      has an entry.
 *   2. Every model builds from its family: low-poly (MAX_TRIANGLES), every vertex finite, every
 *      part in a class of the material library or the stand-in, a wanted material listed with
 *      its colour; a kind's entry re-tints a part, never moves it to another class, and tints a
 *      class's roles alike; a dressing piece's model is of the material the dressing kit names.
 *   3. Every model names a period reference, recorded in the kit; a reference that names a source
 *      record names one data/sources holds.
 *   4. The kit inside T-4056's phone allowance: every model on the CPU and the GPU, with the
 *      material library's textures at their RGBA8 worst (14.0 MiB), under 40 MiB.
 *   5. The slice building (context1871_core_0108_006_n_r03), prepared as the page prepares it
 *      (door.mjs prepareEntry with the kits): nothing without a model; at every critic anchor the
 *      rooms' draws and the furniture's together within 60 with no piece left out, the triangles
 *      within 150,000; from every 0.15 m of its walk, the draws made within 60 (drawsInView
 *      leaving the smallest-looking out first) and the triangles within 150,000.
 *   6. The page's module, with the vendored three.js: one InstancedMesh a draw, the kit's
 *      geometry shared by every building and kept when one is released, the instances of the
 *      rooms in view packed and drawn, no more draws than allowed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as M from '../interiors/lib/models.mjs';
import { createModelKit, furnitureOf, fitGenerated, fitOf, runPatch, RUN_MIN, fitBays, baysIn } from '../interiors/lib/furniture-draw.mjs';
import { groupOf } from '../interiors/lib/furnish.mjs';
import { familyOf } from '../interiors/lib/dress.mjs';
import { prepareEntry, drawnFittings } from '../interiors/lib/door.mjs';
import { cellGraph, visibleRooms, drawnOf } from '../interiors/lib/cells.mjs';
import { asPlaced } from '../interiors/lib/critic.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const YEARS = [1812, 1835, 1871, 1904];
const mk = read('interiors/furniture/models.json');
const fk = read('interiors/furniture/period-kit.json');
const dk = read('interiors/furniture/dressing-kit.json');
const library = read('interiors/materials/library.json');
const libraries = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/library/rooms-${y}.json`)]));
const trades = { 1871: read('interiors/library/trades-1871.json') };   // T-4083: the business placer's recipes
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const CLASSES = new Set([...library.materials.map((m) => m.id), M.STAND_IN]);
const MiB = 1048576;

// T-4056 (PR 2794, tools/memory_ceilings.json interiors.tiers.mobile): the phone's allowances
const KIT_BYTES = 40 * MiB;
const TEXTURE_BYTES = 14.0 * MiB;     // T-4063's materials and trim sheet as RGBA8, the worst a phone falls back to
const TRIANGLES_INSIDE = 150000;
const MAX_TRIANGLES = 1000;           // a model, for the phone: the street dress's barrel is 192
const SLICE = 'context1871_core_0108_006_n_r03';
const EYE_M = 1.68;                   // travel-settings.js WALK.eyeHeight

const built = M.buildKit(mk);

test('every kind the kits place has a model in every year it is placed', () => {
  const placed = M.kindsPlaced({ periodKit: fk, dressingKit: dk, libraries, groupOf, familyOf, trades });
  const all = [...fk.pieces, ...dk.pieces].map((p) => p.id);
  assert.deepEqual(all.filter((k) => !mk.kinds[k]), [], 'kinds with no entry in the model kit');
  // T-4091: a kind only an authored landmark plan places (its seats) is listed in authored_kinds, and placed by one
  const authored = new Set(Object.keys(mk.authored_kinds ?? {}));
  assert.deepEqual(Object.keys(mk.kinds).filter((k) => !all.includes(k) && !authored.has(k)), [], 'entries for kinds the kits do not hold');
  const seated = new Set(fs.readdirSync(path.join(ROOT, 'interiors/landmarks')).filter((f) => f.endsWith('.plan.json'))
    // T-4599: and the fittings a drawn piece stands in for (a plan's church.drawn)
    .flatMap((f) => { const p = read(`interiors/landmarks/${f}`); return [...(p.seats ?? []), ...(p.church?.drawn ?? [])].map((s) => s.piece); }));
  assert.deepEqual([...authored].filter((k) => !mk.kinds[k] || all.includes(k) || !seated.has(k)), [], 'authored kinds with no model, held by a kit, or seated by no landmark plan');
  const undated = [];
  for (const [kind, years] of placed) for (const y of years) if (!M.modelFor(mk, kind, y)) undated.push(`${kind} ${y}`);
  assert.deepEqual(undated, [], 'placed in a year no model of theirs takes');
  assert.ok(placed.size >= 200, `${placed.size} kinds placed`);
  for (const [kind, entries] of Object.entries(mk.kinds)) {
    const spans = entries.map((e) => e.years).sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < spans.length; k++) {
      assert.ok(spans[k][0] <= spans[k][1], `${kind}: years ${spans[k]}`);
      if (k) assert.ok(spans[k][0] > spans[k - 1][1], `${kind}: two models for one year`);
    }
    for (const e of entries) assert.ok(mk.models[e.model], `${kind} names model ${e.model}`);
  }
});

test('every model builds low-poly, in the library\'s classes, its materials by name', () => {
  for (const [id, spec] of Object.entries(mk.models)) {
    const m = built.get(id);
    assert.ok(m.triangles > 0 && m.triangles <= MAX_TRIANGLES, `${id}: ${m.triangles} triangles`);
    assert.equal(spec.size.length, 3, `${id}: size`);
    for (const p of m.parts) {
      assert.ok(CLASSES.has(p.cls), `${id}: class ${p.cls}`);
      for (const a of [p.position, p.normal, p.uv, p.color]) assert.ok(a.every(Number.isFinite), `${id} ${p.cls}: a vertex not finite`);
      assert.ok(Math.max(...p.index) < p.position.length / 3, `${id} ${p.cls}: an index past its vertices`);
    }
    for (const [role, s] of Object.entries(spec.materials)) {
      if (s.material) assert.ok(CLASSES.has(s.material), `${id}.${role}: ${s.material} is not in the material library`);
      else assert.ok(mk.materials_wanted[s.wants]?.colour, `${id}.${role}: wanted ${s.wants} has no colour`);
    }
  }
  // the count of kinds, not a fixed number: a kind's hotel variant (T-4089) adds a model and a kind's worth of use;
  // a generated piece (`glb`) copies its procedural model's spec as its fallback, and its companion (glb.with): not counted
  assert.ok(Object.entries(mk.models).filter(([id, m]) => !m.glb && !Object.values(mk.models).some((g) => g.glb?.with === id)).length < Object.keys(mk.kinds).length, 'fewer models than kinds: the families are shared');
});

// 1871 smooth sweep, round 2 (2026-12-24; the owner: "anything that's supposed to be rounded and is
// faceted blocky"). A turned part (a stove, a pipe, a barrel, a leg) was a prism lit one flat shade a
// side: `lathe` now gives the two sides that meet on an edge one normal there, and a wide turned part
// takes its sides from its radius (`turned`), so its outline is not a decagon's.
test('a turned part shades round, and a wide one takes its sides from its radius', () => {
  // where two walls of a stove, a barrel or a pipe meet, their corners carry one normal
  for (const id of ['parlor_stove', 'barrel', 'tub', 'keg', 'kettle', 'laundry_stove', 'center_table']) {
    const m = built.get(id);
    let walls = 0, shared = 0;
    for (const p of m.parts) {
      const seen = new Map();
      for (let i = 0; i < p.position.length; i += 3) {
        const n = [p.normal[i], p.normal[i + 1], p.normal[i + 2]];
        assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4, `${id}: a normal not unit`);
        if (Math.abs(n[1]) > 0.999) continue;   // a lid or a foot: flat
        walls++;
        const key = [p.position[i], p.position[i + 1], p.position[i + 2]].map((v) => v.toFixed(4)).join(',');
        const at = seen.get(key) ?? [];
        if (at.some((o) => o[0] * n[0] + o[1] * n[1] + o[2] * n[2] > 0.9999)) shared++;
        at.push(n); seen.set(key, at);
      }
    }
    assert.ok(walls > 0 && shared >= walls * 0.2, `${id}: ${shared} of ${walls} wall corners share a normal with their neighbour (a prism shares none)`);
  }
  // the sides: at least what the family asked, more as the radius grows, even, never past SIDES_MAX
  assert.equal(M.turned(0.03, 8), 8, 'a stovepipe keeps its 8');
  assert.ok(M.turned(0.3, 8) >= 14 && M.turned(0.6, 12) >= 20, 'a tub and a round table read round');
  for (const r of [0.01, 0.05, 0.1, 0.2, 0.4, 0.8, 2]) for (const seg of [5, 8, 12, 30]) {
    const n = M.turned(r, seg);
    assert.ok(n >= seg && n <= Math.max(seg, M.SIDES_MAX) && (n === seg || n % 2 === 0), `turned(${r}, ${seg}) = ${n}`);
    assert.ok(n === seg || r * (1 - Math.cos(Math.PI / n)) <= M.SAG_M + 1e-9 || n === M.SIDES_MAX, `turned(${r}, ${seg}): the corners stand off the circle`);
  }
});

test('a kind re-tints a part, never moves it, and a dressing piece is of the material its kit names', () => {
  for (const [kind, entries] of Object.entries(mk.kinds)) for (const e of entries.flatMap(e => [e, e.hotel, e.theatre].filter(Boolean))) {
    const classes = M.classesOf(mk, e.model);
    for (const [cls, roles] of classes) {
      const tints = new Set();
      for (const role of roles) {
        const own = M.partMaterial(mk, e.model, role), as = M.partMaterial(mk, e.model, role, e);
        assert.equal(as.cls, own.cls, `${kind}: ${role} moved from ${own.cls} to ${as.cls}`);
        if (e.materials?.[role]) tints.add(M.multiplierOf(mk, as).map((v, k) => (v / M.multiplierOf(mk, own)[k]).toFixed(4)).join());
        else if (e.materials) tints.add('1.0000,1.0000,1.0000');
      }
      assert.ok(tints.size <= 1, `${kind}: the roles of ${cls} tinted unalike`);
    }
  }
  for (const p of dk.pieces) for (const e of mk.kinds[p.id].flatMap(e => e.hotel ? [e, e.hotel] : [e])) {
    const roles = Object.keys(mk.models[e.model].materials);
    const body = M.partMaterial(mk, e.model, roles.includes('body') ? 'body' : roles[0], e);
    // T-4115 names the dressing's materials in the library (its dressing arrays), which the page does not
    // bind yet: until it does, a piece drawn in the stand-in wants the very material its kit names.
    if (p.material) assert.equal(body.cls === M.STAND_IN ? body.wants : body.cls, p.material, `${p.id}: the kit names ${p.material}`);
    else assert.ok(p.wants.includes(body.wants), `${p.id}: the kit wants ${p.wants}, its model ${body.wants ?? body.cls}`);
  }
});

test('the 1933 electric refrigerator keeps its silhouette and scale without the detailed asset', async () => {
  const id = M.modelFor(mk, 'ice_box', 1933).id;
  const spec = mk.models[id];
  assert.equal(spec.family, 'refrigerator');
  assert.equal(mk.models[M.modelFor(mk, 'ice_box', 1904).id].family, 'carcase');
  assert.deepEqual(spec.size, spec.glb.size);
  const THREE = await import(pathToFileURL(path.join(ROOT, 'renderers/web/vendor/three-0.185.1/three.module.js')).href);
  for (const failure of [null, 'HTTP 404', 'timeout']) {
    const problems = [];
    const kit = createModelKit(THREE, mk, failure && {
      hosted: true, problems, load: async () => { throw new Error(failure); },
    });
    await kit.preload([id]);
    assert.equal(kit.generatedOf(id), null);
    if (failure) assert.ok(problems[0]?.includes(failure));
    const box = new THREE.Box3(), feet = new Set();
    let latch = false, compressor = false;
    for (const cls of M.classesOf(mk, id).keys()) {
      assert.ok(!M.GRAIN_CLASSES.has(cls), 'no wooden panels');
      const pos = kit.geometryOf(id, cls).getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(pos, i);
        const { x, y, z } = point;
        box.expandByPoint(point);
        if (y < 0.001) feet.add([Math.sign(x), Math.sign(z)].join(','));
        if (z > 0.38 && x < -0.16 && y > 0.8 && y < 0.95) latch = true;
        if (y > 1.5 && Math.abs(x) > 0.1 && Math.abs(x) < 0.2) compressor = true;
      }
    }
    assert.ok(feet.size === 4 && latch && compressor, 'legs, left-hand latch and top compressor');
    const size = box.getSize(new THREE.Vector3()).toArray();
    assert.ok(size.every((v, i) => Math.abs(v - spec.glb.size[i]) < 0.001), 'width, height and depth within 1 mm');
    assert.ok(Math.abs(box.min.y) < 0.001, 'feet at floor level');
    kit.dispose();
  }
});

test('every generated piece has its GLB, its source and credit, and a procedural fallback that builds', () => {
  assert.equal(mk.hosting?.public_base, JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/audio-hosting.json'), 'utf8')).public_base,
    'models.json hosting is the media host the audio uses: run python3 tools/stamp_furniture_media.py');
  const gen = Object.entries(mk.models).filter(([, m]) => m.glb);
  for (const [id, m] of gen) {
    assert.ok(Array.isArray(m.glb.size) && m.glb.size.length === 3 && m.glb.size.every(v => Number.isFinite(v) && v > 0),
      `${id}: record the detailed width, height and depth in metres`);
    const file = path.join(ROOT, 'interiors/furniture/generated', m.glb.file);
    assert.ok(fs.existsSync(file), `${id}: ${m.glb.file} is missing`);
    const bytes = fs.statSync(file).size;
    assert.ok(bytes <= 1.5 * MiB, `${id}: ${bytes} bytes, over the 1.5 MiB a piece`);
    assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), 'glTF', `${id}: not a GLB`);
    // the page fetches it from the media host by its content (tools/stamp_furniture_media.py)
    const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    assert.equal(m.glb.media, `media/${sha}.glb`, `${id}: glb.media is stale: run python3 tools/stamp_furniture_media.py`);
    assert.equal(m.glb.bytes, bytes, `${id}: glb.bytes is stale: run python3 tools/stamp_furniture_media.py`);
    assert.match(m.glb.source, /^(aic|met|si|reconstructed):/, `${id}: its source`);
    assert.ok(m.glb.credit?.length > 10, `${id}: its credit`);
    assert.ok(built.get(id)?.triangles > 0, `${id}: its procedural fallback`);
    // a lamp's drawn body (T-4569) is drawn by the lamp kind lamp_bodies names it for
    assert.ok(Object.values(mk.kinds).some((es) => es.some((e) => e.model === id))
      || Object.entries(mk.lamp_bodies ?? {}).some(([k, bs]) => k !== 'note' && bs.some((b) => b.model === id)), `${id}: no kind draws it`);
  }
});

/** A GLB's vertex positions (every primitive's POSITION accessor, float32). */
function glbPositions(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12), gltf = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(20 + jl + 8), out = [];
  for (const mesh of gltf.meshes) for (const prim of mesh.primitives) {
    const a = gltf.accessors[prim.attributes.POSITION], bv = gltf.bufferViews[a.bufferView];
    const off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = bv.byteStride ?? 12;
    for (let i = 0; i < a.count; i++) out.push([0, 1, 2].map((c) => bin.readFloatLE(off + i * stride + c * 4)));
  }
  return out;
}

// Kevin 2026-12-20: the 1904 dining chairs faced sideways, their backs through the table. A seat's back
// stands at -z in every procedural model (the room is at +z); a generated seat, once turned (glb.turn,
// as furniture-draw.mjs rotates it), must hold its tall back there too.
test('every generated seat faces the room: its back (the top 15%) stands at -z once turned', () => {
  const SEATS = /(^|_)(chair|sofa|loveseat|settee|settle|rocker|rocking|pew)(_|$)/;   // benches have no back to face by
  let seen = 0;
  for (const [id, m] of Object.entries(mk.models)) {
    if (!m.glb || !SEATS.test(id)) continue;
    const t = (m.glb.turn ?? 0) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    let P = glbPositions(path.join(ROOT, 'interiors/furniture/generated', m.glb.file)).map(([x, y, z]) => [x * c + z * s, y, -x * s + z * c]);
    // a run's ends (a Gothic pew's pointed end panels) may stand above its back: judge its middle (T-4580)
    if (m.glb.run) {
      const xs = P.map((q) => q[0]), xc = (Math.min(...xs) + Math.max(...xs)) / 2, hw = (Math.max(...xs) - Math.min(...xs)) / 2;
      const zs0 = P.map((q) => q[2]), z0 = Math.min(...zs0), z1 = Math.max(...zs0);
      P = P.filter((q) => Math.abs(q[0] - xc) < 0.5 * hw).concat([[xc, 0, z0], [xc, 0, z1]]);   // the whole depth kept
    }
    const ys = P.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const zs = P.map((q) => q[2]), zc = (Math.min(...zs) + Math.max(...zs)) / 2, depth = Math.max(...zs) - Math.min(...zs);
    const top = P.filter((q) => q[1] > y0 + 0.85 * (y1 - y0));   // above a high chair's tray
    const back = top.reduce((a, q) => a + q[2], 0) / top.length - zc;
    assert.ok(back < -0.15 * depth, `${id}: its back stands at ${back.toFixed(3)} m from the middle (depth ${depth.toFixed(3)}), not at -z: set glb.turn`);
    seen++;
  }
  assert.ok(seen >= 15, `only ${seen} generated seats checked`);
});

test("Crosby's 350 parquet chairs fit their rows without distorting the Meeks model", () => {
  const plan = read('interiors/landmarks/crosbys_opera_house_1871.plan.json');
  const slots = plan.seats.filter(s => s.room === 'parquet');
  assert.equal(slots.length, 350);
  const { models, instances } = M.instancesOf({ ...plan, slots }, mk);
  const spec = mk.models.parlor_chair_g1871, fit = fitOf(spec), out = new Float32Array(16);
  assert.equal(instances.model.length, slots.length);
  for (const [i, seat] of slots.entries()) {
    assert.equal(models[instances.model[i]], 'parlor_chair_g1871');
    fitGenerated(instances.matrix, i * 16, out, 0, fit);
    const across = Math.hypot(out[0], out[2]), deep = Math.hypot(out[8], out[10]);
    assert.ok(Math.abs(out[5] * spec.glb.size[1] - seat.height_m) < 1e-5, seat.id);
    assert.ok(across * fit.W <= seat.footprint[0], seat.id + ' fits between adjacent seats');
    assert.ok(Math.abs(across - out[5]) < 1e-5 && Math.abs(deep - out[5]) < 1e-5, seat.id);
  }
});

// T-4580: a pew, bench or long table stands in a run 2.4 to 7.2 m long. A generated piece with
// glb.run keeps its ends at their own size and draws its plain middle to the slot's length.
test('a generated run fills its slot: ends at their own size, the middle stretched, too short a slot scaled whole', () => {
  const spec = { size: [2.4, 0.9, 0.5], glb: { size: [3.0, 0.95, 0.6], run: { ends_m: 0.1 } } };
  const fit = fitOf(spec);
  assert.deepEqual(fit.run, { half: 1.5, end: 0.1 });
  // the plan's matrix: x scaled to the slot over the model's width, facing turned 90 degrees
  const place = (slot, depth = 0.62) => {
    const sx = slot / 2.4, sz = depth / 0.5, src = new Float32Array([0, 0, -sx, 0, 0, 0.9, 0, 0, sz, 0, 0, 0, 4, 0, 7, 1]);
    const out = new Float32Array(16);
    fitGenerated(src, 0, out, 0, fit);
    const ax = Math.hypot(out[0], out[2]), ay = out[5], az = Math.hypot(out[8], out[10]);
    return { k: ax / ay, s: ay, ax, az, dir: [out[0] / ax, out[2] / ax], at: [out[12], out[14]] };
  };
  // the shader's map of a vertex's x, then the matrix's x scale: its drawn distance from the middle
  const drawn = (x, f) => {
    const gk = f.k, gm = (1.5 * gk - 0.1) / (1.5 - 0.1), h = 1.4, a = Math.abs(x);
    return Math.sign(x) * (a <= h ? a * gm : h * gm + a - h) / gk * f.ax;
  };
  for (const slot of [2.8, 4.4, 6.48, 7.22]) {
    const f = place(slot);
    assert.equal(f.s, 1, `${slot} m: drawn at its own height`);
    assert.ok(Math.abs(f.k * 3.0 - slot) < 1e-5, `${slot} m: the run is the slot's length`);
    assert.ok(Math.abs(drawn(1.5, f) - slot / 2) < 1e-5 && Math.abs(drawn(-1.5, f) + slot / 2) < 1e-5, `${slot} m: its ends reach the slot's ends`);
    assert.ok(Math.abs((drawn(1.5, f) - drawn(1.42, f)) - 0.08) < 1e-5, `${slot} m: an end keeps its own size`);
    assert.deepEqual([...f.dir].map((v) => Math.round(v)), [0, -1], 'its facing');
    assert.deepEqual(f.at, [4, 7]);
  }
  // a slot so short its middle would shrink below RUN_MIN: the old fit, one scale, never stretched
  const short = place(0.7);
  assert.ok(Math.abs(short.k - 1) < 1e-6 && short.s < 1, 'scaled whole');
  // a piece with no run keeps the one-scale fit
  const plain = fitOf({ size: [2.4, 0.9, 0.5], glb: { size: [3.0, 0.95, 0.6] } });
  assert.equal(plain.run, null);
  // the patch compiles into three's chunks: the end and middle split, the normal bent
  const shader = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}' };
  runPatch(fit.run)(shader);
  assert.deepEqual(shader.uniforms.genRun.value, [1.5, 0.1]);
  for (const t of ['uniform vec2 genRun;', 'objectNormal.x *=', 'transformed.x = sign( transformed.x )']) assert.ok(shader.vertexShader.includes(t), t);
});

test('1871 hotels share shaped suites without changing placements or ordinary rooms', () => {
  const kinds = ['parlor_chair', 'sofa', 'settee', 'easy_chair', 'leather_chair'];
  const slots = kinds.map((piece, i) => {
    const [w, h, d] = mk.models[piece].size;
    return { piece, room: 'r', at: [i * 3, 0], footprint: [w, d], height_m: h };
  });
  const place = (year, kind) => M.instancesOf({ year, slots, levels: [{ floor_m: 0 }], rooms: [{ id: 'r', kind, level: 0 }] }, mk);
  const ids = ({ instances, models }) => Array.from(instances.model, i => models[i]);
  const suite = place(1871, 'hotel_parlor');
  assert.deepEqual(suite.instances.kind, kinds);
  assert.deepEqual(ids(suite), ['hotel_side_chair', 'hotel_sofa', 'hotel_sofa', 'hotel_armchair', 'hotel_armchair']);
  // ordinary rooms keep the period kit's own models for 1871 (some of them generated pieces, 2026-12-18)
  const standard = kinds.map((k) => M.modelFor(mk, k, 1871).id);
  assert.deepEqual(ids(place(1871, 'auditorium')), standard);
  assert.deepEqual(ids(place(1871, 'parlor')), standard);
  assert.deepEqual(ids(place(1904, 'hotel_parlor')), kinds.map((k) => M.modelFor(mk, k, 1904).id));
  for (const id of suite.models) {
    const { size: [w, h, d], parts, triangles } = built.get(id);
    assert.ok(triangles <= 400, id);
    assert.equal(parts.length, 2, 'frame and fabric');
    const fabric = parts.find(p => p.cls === M.STAND_IN);
    assert.ok(fabric.roles.includes('cover') && fabric.roles.includes('welt'));
    assert.ok(fabric.normal.some(n => Math.abs(n) > 0.1 && Math.abs(n) < 0.9), 'shaped upholstery');
    for (const { position } of parts) for (let j = 0; j < position.length; j += 3) {
      assert.ok(Math.abs(position[j]) <= w / 2 && Math.abs(position[j + 2]) <= d / 2, id + ' footprint');
      assert.ok(position[j + 1] >= 0 && position[j + 1] <= h, id + ' height');
    }
  }
  for (const draw of suite.draws.filter(d => d.stand_in && d.instances.length === 2)) {
    assert.notDeepEqual(draw.tints.slice(0, 3), draw.tints.slice(3), draw.model + ' variants');
  }
});

test('hotel reading room books sit on exposed boards and dining crockery uses the serving profile', () => {
  const { models, instances } = M.instancesOf({
    year: 1871, levels: [{ floor_m: 0 }],
    rooms: [{ id: 'r', kind: 'hotel_parlor', level: 0 }, { id: 'd', kind: 'hotel_dining', level: 0 }],
    slots: [{ id: 'case', room: 'r', piece: 'bookcase', footprint: [2, 0.4], at: [0, 0], height_m: 2 }],
    fittings: [
      { room: 'r', piece: 'books', layer: 'small', footprint: [0.4, 0.2], at: [0, 0], on: 'case', base_m: 0.8, height_m: 0.25 },
      { room: 'd', piece: 'crockery', layer: 'small', footprint: [0.5, 0.25], at: [5, 0], base_m: 0.78, height_m: 0.2 },
    ],
  }, mk);
  assert.deepEqual(Array.from(instances.model, i => models[i]), ['wall_shelves', 'books', 'hotel_dishes']);
  const boardY = instances.matrix[16 + 13] / instances.matrix[5];
  assert.ok(built.get('wall_shelves').parts[0].position.some((y, i) => i % 3 === 1 && Math.abs(y - boardY) < 1e-5));
  assert.equal(mk.models.hotel_dishes.params.profile, 'compote');
  assert.ok(built.get('hotel_dishes').triangles < built.get('crockery').triangles);
});

test('each serving foot meets its own shadow on the linen at either hotel table size', () => {
  const table = { id: 'meal', room: 'd', piece: 'dining_table', footprint: [1.8, 1.1], at: [5, 2], height_m: 0.75 };
  const service = { room: 'd', piece: 'crockery', footprint: [0.5, 0.25], at: [5, 2.42], height_m: 0.2 };
  const raised = { ...service, id: 'meal_dishes', footprint: [0.4, 0.22], height_m: 0.16, at: [4.58, 2], floor_m: 6.762, facing_deg: 90 };
  const shelf = { ...raised, id: 'oyster_ware', at: [0, 3], floor_m: 7.02 };
  for (const authored of [false, true]) {
    const { instances, contact } = M.instancesOf({
      year: 1871, levels: [{ floor_m: 6 }],
      rooms: [{ id: 'l', kind: 'hotel_lobby', level: 0 }, { id: 'd', kind: 'hotel_dining', level: 0 }],
      slots: [{ ...table, facing_deg: authored ? 90 : 0 }, shelf, ...(authored ? [raised] : [])],
      fittings: authored ? [] : [{ ...service, on: 'meal', layer: 'small', place: 'on', base_m: 0.75 }],
    }, mk);
    // The shelf keeps its ordinary patch and the table its four-legged mask.
    assert.deepEqual([...contact.owner], [0, 1, 2, 2, 2, 2]);
    const { table: legs, solid, vessel } = M.CONTACT_SHAPE;
    assert.deepEqual([...contact.shape], [legs, solid, vessel, vessel, vessel, vessel]);
    const m = instances.matrix.subarray(32);
    assert.ok(Math.abs(m[13] - 6.762) < 1e-5);
    const feet = [2, 3, 4, 5].map(i => contact.matrix.subarray(16 * i, 16 * (i + 1)));
    const seen = new Set();
    for (const { position: p } of built.get('hotel_dishes').parts) for (let j = 0; j < p.length; j += 3) {
      if (p[j + 1] !== 0) continue;
      const x = m[12] + m[0] * p[j] + m[8] * p[j + 2], z = m[14] + m[2] * p[j] + m[10] * p[j + 2];
      const foot = feet.find(f => Math.hypot(x - f[12], z - f[14]) < 0.06);
      assert.ok(foot && foot[13] > m[13] && foot[13] - m[13] < 0.002);
      const u = (x - foot[12]) / Math.hypot(foot[0], foot[8]), v = (z - foot[14]) / Math.hypot(foot[2], foot[10]);
      assert.ok(Math.abs(3.2 * Math.hypot(u, v) - 1) < 0.001, 'shadow follows the actual foot rim');
      seen.add(foot);
    }
    assert.equal(seen.size, 4);
  }
});

test('the serving bowls have round rims and smooth wells with no gaps at a change of ring size', () => {
  const m = M.buildModel(mk, 'hotel_dishes', { finish: true });
  assert.equal(m.parts.length, 1, 'glazed dishes and goblets share one draw');
  assert.ok(m.triangles <= 208, 'the Sherman lays the service on every table');
  const [p] = m.parts, [w, h] = m.size;
  assert.deepEqual(p.position, built.get(m.id).parts[0].position);
  const points = [], rim = new Set(), wells = new Set();
  for (let i = 0; i < p.position.length; i += 3) {
    const [x, y, z] = p.position.subarray(i, i + 3);
    points.push([x, y, z].join(','));
    if (Math.abs(y - h) < 1e-6) rim.add(points.at(-1));
    if (Math.abs(Math.abs(x) - w / 4) < 1e-6 && z === 0) {
      wells.add(Math.sign(x));
      assert.ok(p.normal[i + 1] > 0.999, 'the hollow ends level at the axis');
    }
  }
  assert.ok(rim.size >= 24, 'at least twelve sides on each lip');
  assert.equal(wells.size, 2);

  // Each edge above the cloth has a neighbour that traverses it in reverse.
  const edges = new Set();
  for (let i = 0; i < p.index.length; i++) {
    const a = p.index[i], b = p.index[i % 3 === 2 ? i - 2 : i + 1];
    if (p.position[a * 3 + 1] === 0 && p.position[b * 3 + 1] === 0) continue;
    if (!edges.delete(points[b] + '/' + points[a])) edges.add(points[a] + '/' + points[b]);
  }
  assert.equal(edges.size, 0, 'the stem, bowl and lip close');
});

test('every model is checked against a period reference recorded with it', () => {
  for (const [id, spec] of Object.entries(mk.models)) {
    const ref = mk.references[spec.reference];
    assert.ok(ref, `${id}: reference ${spec.reference}`);
    assert.ok(ref.title && ref.date && ref.kind && ref.what, `${id}: reference ${spec.reference} incomplete`);
    if (ref.source) assert.ok(sourceIds.has(ref.source), `${spec.reference}: source ${ref.source} not in data/sources`);
  }
  const used = new Set(Object.values(mk.models).map((m) => m.reference));
  assert.deepEqual(Object.keys(mk.references).filter((r) => !used.has(r)), [], 'references no model names');
});

test('the whole kit, with the materials\' textures, inside the phone\'s 40 MiB', () => {
  let bytes = 0, triangles = 0;
  for (const m of built.values()) { bytes += m.bytes; triangles += m.triangles; }
  // the CPU's copy and the GPU's
  const kit = 2 * bytes + TEXTURE_BYTES;
  assert.ok(kit <= KIT_BYTES, `kit ${(kit / MiB).toFixed(1)} MiB`);
  console.log(`  # ${built.size} models, ${triangles} triangles, ${(bytes / MiB).toFixed(2)} MiB a copy; with textures ${(kit / MiB).toFixed(1)} of ${KIT_BYTES / MiB} MiB`);
});

// --- the slice, as the page prepares it ----------------------------------------------------
const kit1871 = read('data/context/1871/kit.json');
const context = read('data/context/1871.json');
// T-4075: the slice as the town places it (its street restyles it to a five-storey commercial_5:
// critic.mjs asPlaced), as the page and the critic plan it.
const buildings = (context.buildings ?? context).map((b) => (b.id === 'context1871_core_0108_006_n_r03'
  ? asPlaced(b, read('data/context/1871/street_walls.json')) : b));
const kits = { period: fk, dressing: dk, models: mk };
let slice = null;
function prepared() {
  if (slice) return slice;
  const b = buildings.find((x) => x.id === SLICE);
  const res = prepareEntry({ building: b, template: kit1871.templates.find((t) => t.id === b.kit), library: libraries[1871], kits });
  assert.ok(res.ok, `the slice: ${res.errors}`);
  slice = { res, graph: cellGraph(res.plan) };
  return slice;
}
function view(x, y, z) {
  const { res, graph } = prepared();
  const v = visibleRooms(graph, { x, y, z });
  const rooms = drawnOf(res.mesh, v.rooms);
  const pick = M.drawsInView(res.furniture, v.rooms, [x, y, z], M.DRAWS_INSIDE - rooms.entries);
  const f = M.costOf(res.furniture, built, v.rooms, pick.show);
  return { draws: rooms.entries + f.draws, triangles: rooms.triangles + f.triangles, dropped: pick.dropped.length, furniture: f, rooms: v.rooms };
}

test('the slice: every piece has a model, and its commercial rooms are drawn', () => {
  const { res } = prepared();
  assert.deepEqual(res.furniture.missing, [], 'pieces with no model');
  const rooms = new Set(res.furniture.instances.room);
  const bare = res.plan.rooms.map((r, i) => (rooms.has(i) ? null : r.id)).filter(Boolean);
  assert.deepEqual(bare, [], 'rooms with nothing drawn');
  assert.ok(res.furniture.instances.model.length >= 150, `${res.furniture.instances.model.length} pieces`);
  const b = buildings.find((x) => x.id === SLICE);
  assert.equal(prepareEntry({ building: b, template: kit1871.templates.find((t) => t.id === b.kit), library: libraries[1871] }).furniture, null, 'without kits, no furniture');
});

test('the slice at every critic anchor: rooms and furniture within 60 draws, nothing left out, and 150,000 triangles', () => {
  const { res } = prepared();
  const anchors = read('interiors/critic/anchors-1871.json').anchors;
  for (const a of anchors) {
    const v = view(a.at[0], res.plan.levels[a.level].floor_m + EYE_M, a.at[1]);
    assert.ok(v.draws <= M.DRAWS_INSIDE, `${a.id}: ${v.draws} draws`);
    assert.equal(v.dropped, 0, `${a.id}: ${v.dropped} furniture draws left out`);
    assert.ok(v.triangles <= TRIANGLES_INSIDE, `${a.id}: ${v.triangles} triangles`);
    assert.ok(v.furniture.instances > 0, `${a.id}: no furniture in view`);
  }
});

test('the slice from every 0.15 m of its walk: within 60 draws and 150,000 triangles', () => {
  const { res } = prepared();
  const bake = res.bake, stride = 3;
  let n = 0, dropped = 0, worst = 0, most = 0;
  for (const L of bake.layers) for (let j = 0; j < bake.rows; j += stride) for (let i = 0; i < bake.columns; i += stride) {
    const c = j * bake.columns + i;
    if (L.kind[c] !== 1) continue;
    const v = view(bake.x0 + (i + 0.5) * bake.cell, L.h[c] + EYE_M, bake.z0 + (j + 0.5) * bake.cell);
    n++;
    assert.ok(v.draws <= M.DRAWS_INSIDE, `${v.draws} draws`);
    assert.ok(v.triangles <= TRIANGLES_INSIDE, `${v.triangles} triangles`);
    if (v.dropped) dropped++;
    worst = Math.max(worst, v.dropped); most = Math.max(most, v.triangles);
  }
  assert.ok(n > 1000, `${n} stands`);
  // the far goods left out where a stair sees eleven rooms; most of the walk keeps every draw
  assert.ok(dropped / n < 0.1, `${dropped} of ${n} stands leave draws out`);
  console.log(`  # ${n} stands; ${dropped} leave furniture draws out (at most ${worst}); at most ${most} triangles`);
});

// T-4587: a shop counter, bar, back bar or shelving 1.5 to 7 m long is drawn from a generated piece
// made as one bay: whole bays repeated end to end that fill the plan's run exactly, bodies abutting.
test('a generated bay piece fills a long run with whole bays, end to end, each its own height', () => {
  for (const overlap of [0, 0.07]) {
    const fit = fitOf({ size: [3.0, 0.95, 0.75], glb: { size: [1.25, 0.95, 0.7], bay: overlap ? { overlap } : true } });
    assert.ok(fit.bay);
    assert.equal(baysIn(0.9, 1.25, overlap), 1);
    assert.equal(baysIn(5.0, 1.25), 4);
    for (const [w, yaw] of [[1.5, 0], [3.0, 0.7], [5.4, Math.PI / 2], [7.0, -2.1]]) {
      // the plan's matrix (models.mjs instancesOf): x across scaled to the run over the model's width
      const c = Math.cos(yaw), s = Math.sin(yaw), kx = w / 3.0;
      const src = new Float32Array([c * kx, 0, -s * kx, 0, 0, 1, 0, 0, s, 0, c, 0, 10, 0.2, -4, 1]);
      const out = new Float32Array(16 * 8), n = fitBays(src, 0, out, 0, fit);
      assert.equal(n, baysIn(w, 1.25, overlap));
      const bays = [];
      for (let j = 0; j < n; j++) {
        const o = j * 16, sx = Math.hypot(out[o], out[o + 2]);
        assert.ok(Math.abs(out[o + 5] - 1) < 0.01, 'each bay at its own height');
        assert.ok(sx > 0.66 && sx < 1.5, `bay ${j} of a ${w} m run stretched ${sx.toFixed(2)}`);
        bays.push([(out[o + 12] - 10) * c - (out[o + 14] + 4) * s, sx * 1.25, out[o + 5]]);
        assert.ok(Math.abs(out[o + 13] - 0.2) < 1e-6);
      }
      // the first and last end where the run does; neighbours' bodies abut (their tops lap by the overlap)
      assert.ok(Math.abs(bays[0][0] - bays[0][1] / 2 + w / 2) < 1e-4, 'the run starts at its end');
      assert.ok(Math.abs(bays[n - 1][0] + bays[n - 1][1] / 2 - w / 2) < 1e-4, 'the run ends at its end');
      for (let j = 1; j < n; j++) {
        assert.ok(Math.abs(bays[j][0] - bays[j - 1][0] - bays[j][1] * (1 - overlap)) < 1e-4, 'bays end to end');
        assert.notEqual(bays[j][2], bays[j - 1][2], 'lapped tops never in one plane');
      }
    }
  }
});

test('the page\'s module: an instanced draw a (model, class), the kit shared and kept, the view packed', async () => {
  const THREE = await import(pathToFileURL(path.join(ROOT, 'renderers/web/vendor/three-0.185.1/three.module.js')).href);
  const { res } = prepared();
  const modelKit = createModelKit(THREE, mk);
  const materials = new Map();
  const materialFor = (id) => { if (!materials.has(id)) materials.set(id, new THREE.MeshStandardMaterial({ name: `interior_${id}` })); return materials.get(id); };
  const a = furnitureOf(THREE, modelKit, res.furniture, materialFor);
  const b = furnitureOf(THREE, modelKit, res.furniture, materialFor);
  assert.equal(a.meshes.length, res.furniture.draws.length);
  assert.ok(a.meshes.every((m) => m.isInstancedMesh && m.material.vertexColors && m.geometry.userData.sharedKit));
  assert.ok(a.meshes.every((m, k) => m.geometry === b.meshes[k].geometry), 'two buildings share the kit\'s geometry');
  // T-4529: a worn floor and a stove's soot are patches (furniture-draw.mjs maskAlpha), never a model's draw
  const drawn = new Set(res.furniture.draws.map((d) => d.model));
  assert.ok(res.furniture.models.includes('flat_wear') && !drawn.has('flat_wear') && !drawn.has('soot_stain'));
  assert.equal(modelKit.models, drawn.size);
  // one room in view: its instances packed, every other draw hidden
  const room = new Set([res.furniture.instances.room[0]]);
  const made = a.show(room, [0, 1.7, 0]);
  let count = 0;
  for (const m of a.meshes) if (m.visible) count += m.count;
  const want = res.furniture.draws.reduce((n, d) => n + [...d.instances].filter((i) => room.has(res.furniture.instances.room[i])).length, 0);
  assert.equal(count, want, 'the room\'s pieces drawn');
  assert.equal(a.meshes.filter((m) => m.visible).length + (a.contact?.visible ? 1 : 0), made);
  // T-4075: what stands on the room's floor has its soft patch under it, drawn as one more draw
  const patched = [...res.furniture.contact.room].filter((r) => room.has(r)).length;
  assert.ok(res.furniture.contact.room.length > 0, 'the slice has pieces standing on its floors');
  assert.equal(a.contact.count, patched);
  assert.equal(a.contact.visible, patched > 0);
  assert.ok(!a.contact.material.depthWrite && a.contact.material.transparent);
  assert.ok(a.show(new Set(res.plan.rooms.map((_, i) => i)), [0, 1.7, 0], 5) <= 5, 'within the allowance');
  // the patch is darkest over the piece and gone at its rim
  const { contactAlpha } = await import(pathToFileURL(path.join(ROOT, 'interiors/lib/furniture-draw.mjs')).href);
  const { CONTACT } = await import(pathToFileURL(path.join(ROOT, 'interiors/lib/models.mjs')).href);
  assert.ok(Math.abs(contactAlpha(0.5, 0.5) - CONTACT.strength) < 1e-9);
  assert.equal(contactAlpha(0, 0.5), 0);
  assert.ok(contactAlpha(0.1, 0.5) > 0 && contactAlpha(0.1, 0.5) < CONTACT.strength);
  const { maskAlpha } = await import(pathToFileURL(path.join(ROOT, 'interiors/lib/furniture-draw.mjs')).href);
  const { CONTACT_MASK, WEAR } = await import(pathToFileURL(path.join(ROOT, 'interiors/lib/models.mjs')).href);
  for (const [mask, most] of [[CONTACT_MASK.wear, WEAR.strength * 1.15], [CONTACT_MASK.soot, WEAR.soot]]) {
    for (let k = 0; k <= 32; k++) for (const [s, t] of [[0, k / 32], [1, k / 32], [k / 32, 1]]) assert.ok(maskAlpha(s, t, mask) < 0.01, 'a patch has no ruled edge');
    assert.ok(maskAlpha(0.5, 0.4, mask) > 0.08 && maskAlpha(0.5, 0.4, mask) <= most);
  }
  // a piece hung on a wall, or set on a shelf or table, has no patch
  const floorOnly = res.furniture.contact.matrix.length / 16;
  assert.ok(floorOnly < res.furniture.instances.room.length, 'not every piece stands on the floor');
  let disposed = 0;
  for (const m of a.meshes) m.geometry.addEventListener('dispose', () => disposed++);
  a.dispose();
  assert.equal(disposed, 0, 'a building let go leaves the kit\'s geometry');
  b.dispose();
  // T-4075: a class the materials library surfaces (white, its albedo drawn by the patch) keeps the
  // patch on its furniture, so the furniture is the class's texture and not white
  const patch = () => {};
  const surfaced = (id) => {
    const m = materialFor(id);
    if (!m.interiorSurface) { m.interiorSurface = { cls: id, key: `k-${id}`, patch }; m.onBeforeCompile = patch; m.customProgramCacheKey = () => `k-${id}`; }
    return m;
  };
  const c = furnitureOf(THREE, modelKit, res.furniture, surfaced);
  for (const m of c.meshes) {
    assert.equal(m.material.interiorSurface?.cls, m.userData.furniture.cls, `${m.name} keeps its class's surface`);
    assert.equal(m.material.onBeforeCompile, patch);
    assert.equal(m.material.customProgramCacheKey(), `k-${m.userData.furniture.cls}`);
  }
  c.dispose(); modelKit.dispose();
});

// T-4599: the churches' fittings (church-decor.mjs's blocks) as drawn pieces of the collection
test('a church fitting takes its drawn piece on a visit that draws the collection, and its blocks on any other', () => {
  const tris = (res) => res.mesh.stats.triangles;
  for (const [id, want, dropped] of [
    ['st_michaels_church_1871', ['high_altar', 'side_altars', 'pulpit', 'font', 'altar_rail'], 10],
    ['second_presbyterian_church_1871', ['organ_towers'], 0],
  ]) {
    const plan = read(`interiors/landmarks/${id}.plan.json`);
    const fittings = plan.church.drawn;
    assert.ok(fittings.length >= want.length, `${id}: fittings`);
    for (const f of fittings) {
      // a fitting blocks only where its blocks had no seat of their own to hold the visitor off (the organ)
      assert.equal(f.blocks, f.piece === 'organ_case', f.id);
      assert.ok(plan.rooms.some((r) => r.id === f.room), `${f.id}: room ${f.room}`);
      // its piece is a generated one in 1871, at the size of the blocks it replaces (within the fit's reach)
      const spec = mk.models[M.modelFor(mk, f.piece, 1871)?.id];
      assert.ok(spec?.glb?.size, `${f.piece}: no drawn piece in 1871`);
      assert.match(spec.glb.source, /^reconstructed:/, `${f.piece}: an AI-drawn reference is reconstructed`);
      const [W, H, D] = spec.glb.size, [w, d] = f.footprint;
      assert.ok(W <= w * 1.16 && W >= w * 0.6, `${f.id}: ${W} m across a ${w} m place`);
      assert.ok(D <= d * 1.51, `${f.id}: ${D} m deep in a ${d} m place`);
      assert.ok(H <= f.height_m * 1.15 && H >= f.height_m * 0.6, `${f.id}: ${H} m tall for ${f.height_m} m`);
    }
    // off (a phone, ?generated=0): the plan as it was, every block drawn, no fitting seated
    const off = prepareEntry({ building: { id }, authored: plan, library: libraries[1871], kits });
    assert.equal(off.plan.church.drawing, undefined);
    // on: the decor named, the fittings seated, what stood on the blocks gone, fewer triangles in the rooms
    const on = prepareEntry({ building: { id }, authored: plan, library: libraries[1871], kits, drawn: true });
    assert.deepEqual(on.plan.church.drawing, want);
    assert.deepEqual(on.furniture.missing, []);
    assert.ok(tris(on) < tris(off), `${id}: the blocks are left out`);
    const f = drawnFittings(plan, mk);
    assert.equal(f.seats.length, plan.seats.length + fittings.length - dropped);
    for (const s of f.seats) assert.ok(!('replaces' in s) && !('drops' in s), s.id);
    const models = new Set(fittings.map((x) => M.modelFor(mk, x.piece, 1871).id));
    for (const m of models) {
      assert.ok(on.furniture.models.includes(m), `${m} drawn`);
      assert.ok(!off.furniture.models.includes(m), `${m} not drawn off`);
    }
    // a kit with no such piece changes nothing
    const bare = structuredClone(mk);
    for (const m of models) delete bare.models[m].glb;
    assert.equal(drawnFittings(plan, bare).plan, plan);
  }
});

// --- T-4581: the cloth's period patterns and the houses' carpet and paper (cloth-patterns.mjs) ---
const C = await import('../interiors/lib/cloth-patterns.mjs');
const P = await import('../interiors/lib/prints.mjs');

test('T-4581: every pattern a model names is drawn, with four schemes of four colours', () => {
  const named = new Set();
  for (const [kind, k] of Object.entries(mk.kinds)) {
    for (const e of Array.isArray(k) ? k : [k]) {
      const p = e?.pattern;
      for (const n of Array.isArray(p) ? p : p ? [p] : []) named.add(`${kind}:${n}`);
    }
  }
  assert.ok(named.size >= 25, `${named.size} patterned kinds`);
  assert.deepEqual([...named].filter((x) => !C.CLOTH[x.split(':')[1]]), [], 'patterns with no drawing');
  for (const [name, p] of Object.entries(C.CLOTH)) {
    assert.equal(p.schemes.length, C.SCHEMES, `${name} schemes`);
    for (const s of p.schemes) assert.equal(s.length, 4, `${name}: ground and three inks`);
    if (p.border) assert.ok(C.CLOTH[p.border], `${name}: border ${p.border}`);
    if (p.print) continue;   // set in type, not drawn in the array (prints.mjs)
    const d = p.draw(0.37, 0.61);
    assert.ok(d.length === 4 && d.every(Number.isFinite), `${name}: four finite masks`);
  }
});

test('T-4581: the cloth layers are small, made in code, and every patterned instance has its layer', () => {
  const p = C.clothPatterns(32);
  assert.equal(p.size, 32);
  assert.equal(p.depth, C.CLOTH_NAMES.length + 1, 'a layer a pattern, and the palette');
  assert.equal(p.data.length, 32 * 32 * p.depth * 4);
  assert.ok(C.clothBytes(256) < 12 * MiB, `${(C.clothBytes(256) / MiB).toFixed(1)} MiB at 256`);
  const { res } = prepared();
  let patterned = 0;
  for (const d of res.furniture.draws) {
    if (!d.cloth) continue;
    assert.ok(d.stand_in, `${d.model}: only the cloth class is patterned`);
    assert.equal(d.cloth.length, d.instances.length * 2, `${d.model}: [layer, scheme] an instance`);
    assert.equal(d.ctints.length, d.tints.length, `${d.model}: a patterned tint an instance`);
    for (let j = 0; j < d.instances.length; j++) {
      const l = d.cloth[j * 2];
      if (l < 0) continue;
      patterned++;
      const printed = l >= P.PRINT_BASE && l < P.PRINT_BASE + P.printLayout(1871).cells.length;
      assert.ok((l < C.PALETTE_LAYER || printed) && d.cloth[j * 2 + 1] < C.SCHEMES, `${d.model}: layer ${l}`);
    }
  }
  assert.ok(patterned > 0, 'the slice has patterned cloth');
});

test('T-4581: a house\'s parlour takes its fitted carpet and its rooms their paper, in one draw a class', () => {
  const b = buildings.find((x) => x.id === 'context1871_core_0000_000_n_06');
  const res = prepareEntry({ building: b, template: kit1871.templates.find((t) => t.id === b.kit), library: libraries[1871], kits });
  assert.ok(res.ok, `the villa: ${res.errors}`);
  const { patterns, classes } = res.mesh;
  assert.ok(patterns, 'the house has a pattern array');
  assert.equal(patterns.depth, Object.keys(C.DWELLING_PATTERN).length);
  assert.equal(new Set(classes.map((c) => c.material)).size, classes.length, 'one batch a class');
  const pat = (cls) => classes.find((c) => c.material === cls)?.pattern;
  const has = (cls, idx) => { const p = pat(cls); return !!p && p.some((v) => v === idx); };
  assert.ok(has('textile', C.DWELLING_PATTERN.carpet), 'the parlour floor is carpeted');
  assert.ok(has('wallpaper_ground', C.DWELLING_PATTERN.paper_parlor), 'the parlour is papered');
  assert.ok(has('wallpaper_ground', C.DWELLING_PATTERN.paper_chamber), 'the chambers are papered');
  // a multiplier over the scan: never brighter than it, and the plain layer is the scan itself
  const plain = patterns.data.subarray(0, patterns.size * patterns.size * 4);
  assert.ok(plain.every((v) => v === 255), 'the plain layer');
  assert.equal(C.dwellingPatterns(b.id).data.length, patterns.data.length);
  assert.equal(C.dwellingFinish({ kind: 'kitchen' }, { kitchen: { floor: 'pine_boards', walls: 'lime_plaster' } }), null, 'a kitchen keeps its boards and plaster');
  // round 2: the windows' muslin with its coloured hem, and the parlour paper's border under the cornice
  assert.ok(has('textile', C.DWELLING_PATTERN.muslin), 'the window curtains are muslin');
  assert.ok(has('textile', C.DWELLING_PATTERN.hem), 'with a coloured hem');
  assert.ok(has('wallpaper_ground', C.DWELLING_PATTERN.border), 'the parlour paper has its border');
  const paper = classes.find((c) => c.material === 'wallpaper_ground');
  let lo = Infinity, hi = -Infinity;
  for (let v = 0; v < paper.pattern.length; v++) {
    if (paper.pattern[v] !== C.DWELLING_PATTERN.border) continue;
    lo = Math.min(lo, paper.uv[v * 2 + 1]); hi = Math.max(hi, paper.uv[v * 2 + 1]);
  }
  assert.ok(lo > -1e-6 && hi < C.BORDER_M + 1e-6 && hi - lo > C.BORDER_M / 2, `the border's own height ${lo}..${hi}`);
  const f = C.dwellingFinish({ kind: 'parlor' }, { parlor: { floor: 'carpet_on_pine', walls: 'wallpaper', windows: { curtains: true } } });
  assert.deepEqual(f.curtain, { cloth: C.DWELLING_PATTERN.muslin, hem: C.DWELLING_PATTERN.hem, hem_m: C.HEM_M });
  assert.equal(C.dwellingFinish({ kind: 'chamber' }, { chamber: { walls: 'wallpaper', windows: { blind: [0.2, 0.6] } } }).curtain, undefined, 'no curtains, no muslin');
  assert.equal(C.dwellingFinish({ kind: 'chamber' }, { chamber: { walls: 'wallpaper' } }).border, undefined, 'only the parlour paper is bordered');
});

// --- the printed papers' words (prints.mjs): Kevin, 2026-12-25, "it looks like alien language" ---

test('printed papers: every year hangs real words from a source the project holds', () => {
  for (const year of [1812, 1835, 1871, 1904]) {
    const all = P.printsOf(year);
    assert.ok(all.some((p) => p.kind === 'notice') && all.some((p) => p.kind === 'almanac'), `${year}: a notice and an almanac`);
    for (const p of all.filter((x) => x.kind === 'notice')) {
      assert.ok(fs.existsSync(new URL(`../data/sources/${p.source}.json`, import.meta.url)), `${year} ${p.id}: source ${p.source}`);
      const words = [p.over, ...p.head, ...p.body, p.foot].join(' ');
      assert.match(words, /^[A-Za-z0-9 .,;:’-]+$/, `${year} ${p.id}: plain letters the faces carry`);
      assert.ok(p.body.join(' ').split(' ').length >= 20, `${year} ${p.id}: a rule, not a label`);
    }
  }
  for (const kind of ['notice', 'almanac', 'text']) assert.ok(C.CLOTH[kind].print && !C.CLOTH[kind].draw, `${kind} is set in type`);
});

test('printed papers: the year\'s sheets lie side by side in one small picture', () => {
  for (const year of [1812, 1835, 1871, 1904]) {
    const { w, h, cells } = P.printLayout(year);
    assert.ok(cells.length <= P.PRINT_MAX, `${year}: ${cells.length} sheets`);
    assert.ok(P.printBytes(year) < 1.4 * MiB, `${year}: ${P.printBytes(year)} bytes`);
    cells.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h, `${year}: sheet ${i} inside`);
      for (const b of cells.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${year}: sheets apart`);
    });
  }
  assert.deepEqual(P.printLayout(1893).cells, []);
});

test('printed papers: a building\'s notices take turns, so one room never hangs the same rule twice', () => {
  const of = (nth) => C.clothOf('notice', { building: 'b1', room: 'g_sales', at: [nth, 0], year: 1871, nth }).layer;
  assert.equal(new Set([0, 1, 2, 3].map(of)).size, 4);
  assert.equal(of(4), of(0));
  assert.equal(C.clothOf('text', { building: 'b1', year: 1904 }), null, 'a year with no such sheet hangs it plain');
});

test('printed papers: the almanac is its year\'s true calendar', () => {
  assert.deepEqual(P.monthOf(1871, 9), { days: 31, first: 0 });   // 8 October 1871, the fire, was a Sunday
  assert.deepEqual(P.monthOf(1812, 7), { days: 31, first: 6 });   // 15 August 1812 was a Saturday
  assert.equal(P.monthOf(1904, 1).days, 29);
  assert.equal(P.yearLine(1871), 'Being the third after Leap Year');
});

test('printed papers: a sheet\'s words stay on the sheet, and every word is set', () => {
  // a stand-in context: a letter is half its size wide
  const ctx = () => { const set = []; let px = 10; return { set, get font() { return ''; }, set font(f) { px = Number(/([\d.]+)px/.exec(f)[1]); },
    textAlign: 'left', measureText: (t) => ({ width: t.length * px * 0.5 }), fillRect() {},
    fillText(t, x, y) { const wide = t.length * px * 0.5; set.push([t, this.textAlign === 'center' ? x - wide / 2 : x, y, wide]); } }; };
  for (const year of [1812, 1835, 1871, 1904]) for (const c of P.printLayout(year).cells) {
    const x = ctx(), head = P.paintPrint(x, c.print, year, c.w, c.h);
    assert.ok(head >= 0 && head < 0.5, `${year} ${c.print.id}: heading to ${head}`);
    for (const [t, left, y, wide] of x.set) assert.ok(left >= -0.5 && left + wide <= c.w + 0.5 && y > 0 && y <= c.h, `${year} ${c.print.id}: "${t}" on the sheet`);
    const got = x.set.map((q) => q[0]).join(' ').toLowerCase();
    for (const word of (c.print.body ?? []).join(' ').toLowerCase().split(' ')) assert.ok(got.includes(word), `${year} ${c.print.id}: "${word}" is set`);
  }
});

// T-4586: a plan sets what stands on a piece at the piece's overall height; the drawn top is lower on a
// washstand (its splash) and on collection pieces of their own size, and lamps, jugs and clocks hung 3 to
// 25 cm over it. restOf's height is held to the drawn geometry itself: the procedural model's, and the GLB's.
/** The triangles of a GLB, in its own metres with its foot on 0 and its middle on 0, its glb.turn applied. */
function trianglesOfGlb(spec) {
  const b = fs.readFileSync(path.join(ROOT, 'interiors/furniture/generated', spec.glb.file));
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), bin = 20 + jl + 8;
  const read1 = (ix, n) => {
    const a = j.accessors[ix], v = j.bufferViews[a.bufferView], T = { 5126: [4, 'readFloatLE'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5122: [2, 'readInt16LE'], 5121: [1, 'readUInt8'] }[a.componentType];
    const at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? T[0] * n;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, k) => b[T[1]](at + i * step + k * T[0])));
  };
  const p = j.meshes[0].primitives[0], t = (spec.glb.turn ?? 0) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const V = read1(p.attributes.POSITION, 3).map(([x, y, z]) => [x * c + z * s, y, z * c - x * s]);
  const lo = [0, 1, 2].map((k) => V.reduce((m, q) => Math.min(m, q[k]), Infinity)), hi = [0, 1, 2].map((k) => V.reduce((m, q) => Math.max(m, q[k]), -Infinity));
  const k = spec.glb.size[1] / (hi[1] - lo[1]), P = V.map((q) => [(q[0] - (lo[0] + hi[0]) / 2) * k, (q[1] - lo[1]) * k, (q[2] - (lo[2] + hi[2]) / 2) * k]);
  const I = p.indices === undefined ? P.map((_, i) => i) : read1(p.indices, 1).map((q) => q[0]);
  return Array.from({ length: I.length / 3 }, (_, i) => [P[I[3 * i]], P[I[3 * i + 1]], P[I[3 * i + 2]]]);
}
/** The heights of the surfaces over (x, z), highest first. */
function heightsAt(tris, x, z) {
  const out = [];
  for (const [a, b, c] of tris) {
    const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(den) < 1e-10) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) out.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return out.sort((p, q) => q - p);
}
test('what stands on a piece stands on its drawn top, not at its overall height (T-4586)', () => {
  const kit = read('interiors/furniture/models.json'), used = [];
  for (const [kind, entries] of Object.entries(kit.kinds)) for (const e of entries) {
    const spec = kit.models[e.model], year = e.years[0], host = { piece: kind, height_m: spec.size[1], footprint: [spec.size[0], spec.size[2]] };
    if (M.modelFor(kit, kind, year)?.id !== e.model) continue;
    if (spec.family === 'carcase' && spec.params?.splash > 0) {
      const tris = M.buildModel(kit, e.model).parts.flatMap((q) => Array.from({ length: q.index.length / 3 }, (_, i) => [0, 1, 2].map((k) => Array.from(q.position.subarray(q.index[3 * i + k] * 3, q.index[3 * i + k] * 3 + 3)))));
      const top = heightsAt(tris, 0, 0)[0], r = M.restOf(kit, host, year, null, false);
      assert.ok(Math.abs(top - r.y) < 0.006, `${e.model}: stands at ${r.y}, its top is drawn at ${top}`);
      used.push(e.model);
    }
    if (spec.glb?.rest_m > 0) {
      const tris = trianglesOfGlb(spec), z = spec.glb.rest_out_m ?? -(spec.glb.rest_back_m ?? 0), at = heightsAt(tris, 0, z);
      assert.ok(at.some((y) => Math.abs(y - spec.glb.rest_m) < 0.01), `${e.model}: rest_m ${spec.glb.rest_m}, but its surfaces there are at ${at.slice(0, 4).map((y) => y.toFixed(3))}`);
      used.push(e.model);
    }
  }
  assert.ok(used.includes('washstand_1871') && used.some((m) => m.startsWith('sideboard_1871_g')) && used.length >= 7, used.join(', '));
  const slot = (id, piece, h, w, d) => ({ id, piece, room: 'r', at: [2, 3], facing_deg: 90, height_m: h, footprint: [w, d], floor_m: 0, tags: ['surface'] });
  const plan = { year: 1871, rooms: [{ id: 'r', kind: 'chamber', level: 0 }], levels: [{ floor_m: 0 }],
    slots: [slot('w', 'washstand', 0.8, 0.8, 0.45), slot('b', 'bureau', 1.1, 1, 0.5), slot('k', 'cook_stove', 0.85, 1.1, 0.7)],
    lamps: [{ id: 'a', room: 'r', on: 'w', at: [2, 0.8, 3] }, { id: 'c', room: 'r', on: 'b', at: [2, 1.1, 3] }, { id: 'h', room: 'r', at: [0, 2, 0] }],
    fittings: [{ id: 'j', piece: 'pitcher_basin', place: 'on', on: 'w', base_m: 0.8, at: [2, 3] }, { id: 't', piece: 'kettle', place: 'on', on: 'k', base_m: 0.85, at: [2, 2.9] }, { id: 'g', piece: 'looking_glass', place: 'over', on: 'w', base_m: 1.2, at: [2, 2.7] }] };
  const got = M.settleOn(plan, kit, { drawn: true });
  assert.deepEqual(got.lamps.map((l) => l.at), [[2, 0.62, 3], [2, 1.1, 3], [0, 2, 0]], 'the washstand lamp comes down to the marble; the bureau\'s and the hanging lamp stay');
  assert.deepEqual(got.fittings.map((f) => f.base_m), [0.62, 0.424, 1.2], 'the jug and the kettle come down; the glass on the wall stays');
  assert.deepEqual(got.fittings[1].at, [2, 3.13], 'the kettle stands on the front hob, clear of the stove\'s pots');
  assert.deepEqual(M.settleOn(plan, kit).fittings[1].at, [2, 2.9], 'a phone draws the procedural stove, whose top is its height');
});

test('T-4912: a turn in place, a different eye and a room repack preserve fitted colours and positions', async () => {
  const THREE = await import('../renderers/web/vendor/three-0.185.1/three.module.js');
  const { furnitureDetail, fitLandmarkView } = await import('../interiors/lib/furniture-view.mjs');
  const group = new THREE.Group(), geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
  group.position.set(25, 1, -9);
  group.rotation.y = Math.PI / 2;
  const source = new THREE.InstancedMesh(geometry, material, 3);
  source.userData.furniture = { generated: true, model: 'chair' };
  group.add(source);
  const values = [[-12, 0x112233], [8, 0x009944], [-2, 0xff0077]];
  for (const [i, [z, colour]] of values.entries()) {
    source.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    source.setColorAt(i, new THREE.Color(colour));
  }
  const far = new THREE.PlaneGeometry();
  const kit = { detailOf: () => [{ geometry: far, triangles: 2 }] };
  const detail = furnitureDetail(THREE, [source], kit);
  const camera = new THREE.PerspectiveCamera(65, 1.6, 0.05, 40);
  camera.position.copy(group.position);
  camera.rotation.copy(group.rotation);
  const entries = [{ group, furniture: { detail } }];
  const draw = (eye = camera, spare = 1) => fitLandmarkView(THREE, eye, entries, spare, 14);
  const seen = () => group.children.filter(m => m.visible).flatMap(m => Array.from({ length: m.count }, (_, i) => {
    const colour = new THREE.Color(), matrix = new THREE.Matrix4();
    m.getColorAt(i, colour);
    m.getMatrixAt(i, matrix);
    return [matrix.elements[14], colour.getHex(), m.geometry === geometry];
  })).sort((a, b) => a[0] - b[0]);
  assert.equal(draw(), 1);
  assert.deepEqual(seen(), [[...values[0], false], [...values[2], true]]);
  const versions = group.children.map(m => m.instanceMatrix.version);
  assert.equal(draw(), 1);
  assert.deepEqual(group.children.map(m => m.instanceMatrix.version), versions);
  // A held building's visible shell must spend the same frame allowance.
  const next = new THREE.Group(), shell = new THREE.Mesh(far, material);
  next.add(shell);
  entries.push({ group: next });
  assert.equal(draw(), 0);
  assert.deepEqual(seen(), [[...values[0], false], [...values[2], false]]);
  next.visible = false;
  assert.equal(draw(), 1);
  assert.equal(draw(camera, 0), 0);
  assert.deepEqual(seen(), [[...values[0], false], [...values[2], false]]);
  // A second camera may face the opposite direction from the walker.
  const reverse = camera.clone();
  reverse.rotateY(Math.PI);
  assert.equal(draw(reverse), 0);
  assert.deepEqual(seen(), [[...values[1], true]]);
  draw(null);
  assert.ok(source.visible);
  assert.equal(seen().length, 3);
  source.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -7));
  source.setColorAt(0, new THREE.Color(0x771100));
  detail.update(true);
  draw();
  assert.deepEqual(seen(), [[-7, 0x771100, false], [...values[2], true]]);
  source.visible = false;
  detail.update(false);
  draw();
  assert.deepEqual(seen(), []);
  detail.dispose();
  assert.deepEqual(group.children, [source]);
  // A missing sidecar never drops a visible piece to make the ceiling.
  source.visible = true;
  const original = furnitureDetail(THREE, [source], { detailOf: () => [] });
  entries[0].furniture.detail = original;
  assert.equal(draw(), 0);
  assert.deepEqual(seen(), [[-7, 0x771100, true], [...values[2], true]]);
  original.dispose();
  source.dispose(); geometry.dispose(); far.dispose(); material.dispose();
});

test('T-4912: the sidecar rejects truncated data and stale geometry without changing the original', async () => {
  const { parseLandmarkDetail } = await import('../interiors/lib/landmark-detail.mjs');
  const bytes = fs.readFileSync(path.join(ROOT, 'interiors/furniture/landmark-detail.bin'));
  assert.throws(() => parseLandmarkDetail(bytes.subarray(0, -1)), /Invalid landmark detail/);
  const lookup = parseLandmarkDetail(bytes);
  const geometry = { attributes: { position: { count: 3 }, uv: { count: 3 } }, index: { count: 3 } };
  assert.deepEqual(lookup({ glb: { media: 'missing' } }, geometry), []);
  assert.deepEqual(lookup(mk.models.chair_windsor_gchair_aic154050, geometry), []);
});
