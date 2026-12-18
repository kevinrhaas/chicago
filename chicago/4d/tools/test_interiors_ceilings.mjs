#!/usr/bin/env node
/**
 * T-4056: the memory, draw-call and triangle ceilings for one walkable interior
 * (tools/memory_ceilings.json `interiors`, docs/RENDERING.md "Interior ceilings").
 *
 * The ticket: "Ceilings for the shared interior kit, one building's pack, draw calls and triangles
 * inside, at each device tier, argued in numbers before any interior ships." Its acceptance:
 * numbers argued in memory_ceilings.json and RENDERING.md; a measured empty-interior reading at
 * 390 x 780 and 1280 x 800 (tools/measure_interior_memory.mjs, in a browser, on CI); the phone
 * walk under its ceiling first (T-4009).
 *
 *   1. The ceilings are whole: a tier for each 1871 device row the memory gate holds, each with a
 *      building, a kit, a draw and a triangle ceiling, the number held (interior-entry.js HELD), and
 *      the fit written out: the street's reading, what the interiors add and what the inside gives
 *      back, under the device's own 1871 ceiling, which this ticket does not move.
 *   2. The assembler's budget (assemble.mjs BUDGET) is the priced one, not the starting proposal.
 *   3. MODELLED IN NODE: every enterable 1871 kit's largest building, and the slice, installed
 *      by the page's own module (interior-entry.js, the light libraries, three) and stepped until
 *      lit; what each holds (its typed arrays, each buffer once; three's arrays; the GPU bytes of
 *      its batched meshes and data textures; its light's textures) is under the building ceiling of
 *      every tier, two of the largest under the number held, and its triangles, every room drawn,
 *      under the triangle ceiling.
 *   4. The shared kit as it stands (T-4063's six materials and trim sheet, KTX2 arrays) is priced
 *      at each tier's texture path under the kit ceiling; the image (RGBA8) fallback at Light too.
 *   5. The measured reading (docs/measurements/T-4056-interior-*.json, when committed) agrees:
 *      the slice building's bytes, draws and triangles under each tier's ceiling.
 *   6. T-4114: what one interior adds on the phone over the same stand without it (docs/measurements/
 *      T-4114-interior-mobile.json) is under held x building + kit, as memory_ceilings.json records it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const D = await import('../interiors/lib/door.mjs');
const L = await import('../interiors/lib/light.mjs');
const LT = await import('../interiors/lib/lit.mjs');
const DL = await import('../interiors/lib/daylight.mjs');
const C = await import('../interiors/lib/cells.mjs');
const job = await import('../interiors/lib/entry-job.mjs');
const batched = await import('../interiors/lib/batched.mjs');
const { BUDGET } = await import('../interiors/lib/assemble.mjs');
const { createInteriorEntry, HELD } = await import('../renderers/web/js/interior-entry.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const ceilings = read('tools/memory_ceilings.json');
const I = ceilings.interiors;
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const lamps = read('interiors/light/lamps.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const anchorsDoc = read('interiors/critic/anchors-1871.json');
const materials = read('interiors/materials/library.json');
const manifest = read('assets/textures/interiors_cc0/manifest.json');
const MiB = 1048576;
const TIERS = ['mobile', 'chromebook', 'shared', 'desktop'];

// --- 1. the ceilings are whole --------------------------------------------------------------------

test('the interiors\' ceilings are whole, one tier for each 1871 device the memory gate holds', () => {
  assert.ok(I, 'memory_ceilings.json has an interiors block');
  assert.equal(I.ticket, 'T-4056');
  assert.equal(I.held, HELD, 'one live interior and one prefetched: interior-entry.js HELD');
  for (const t of TIERS) {
    const c = I.tiers[t];
    assert.ok(c, `a ceiling for ${t}`);
    for (const k of ['building_bytes', 'kit_bytes', 'draws_inside', 'triangles_inside']) {
      assert.ok(Number.isInteger(c[k]) && c[k] > 0, `${t}.${k}`);
    }
    assert.ok(c.building_bytes % (256 * 1024) === 0 && c.kit_bytes % (256 * 1024) === 0, `${t}: whole quarter-MiB ceilings`);
    const device = ceilings.ceilings['1871'][t];
    assert.ok(device, `the memory gate holds 1871 ${t}`);
    const f = c.fit;
    assert.ok(f, `${t}: the fit is written out`);
    assert.equal(f.device_ceiling_bytes, device.total_bytes, `${t}: the fit is against the device's own 1871 ceiling, unmoved`);
    // outside (40 m out, nothing let go) and inside (the street's pictures let go, T-4070)
    const outside = f.street_reading_bytes + I.held * c.building_bytes + (c.kit_prefetched ? c.kit_bytes : 0);
    assert.equal(f.outside_bytes, outside, `${t}: outside = street + held x building${c.kit_prefetched ? ' + kit' : ''}`);
    const inside = f.street_reading_bytes - f.released_inside_bytes + I.held * c.building_bytes + c.kit_bytes;
    assert.equal(f.inside_bytes, inside, `${t}: inside = street - released + held x building + kit`);
    assert.equal(f.fits, outside <= device.total_bytes && inside <= device.total_bytes, `${t}: fits says what the sums say`);
  }
  // the phone's ceilings are the tightest, the desktop's the loosest
  for (const k of ['building_bytes', 'kit_bytes', 'draws_inside', 'triangles_inside']) {
    assert.ok(I.tiers.mobile[k] <= I.tiers.chromebook[k] && I.tiers.chromebook[k] <= I.tiers.desktop[k], `${k} rises with the device`);
  }
});

// --- 2. the assembler's budget is the priced one --------------------------------------------------

test('assemble.mjs holds a building to the priced ceilings, not the starting proposal', () => {
  assert.equal(BUDGET.priced, true, 'T-4056 has priced the budget');
  assert.equal(BUDGET.drawCalls, I.tiers.mobile.draws_inside, 'draws inside: the phone\'s ceiling, the tightest');
  assert.equal(BUDGET.bytes, I.tiers.mobile.building_bytes, 'one building: the phone\'s ceiling, the tightest');
  assert.equal(BUDGET.triangles, I.tiers.mobile.triangles_inside, 'triangles inside: the phone\'s ceiling');
});

test('the page reads the draws inside by detail tier, the phone\'s 60 at Light (Kevin 2026-12-17)', async () => {
  const M = await import('../interiors/lib/models.mjs');
  for (const t of Object.values(I.tiers)) {
    assert.ok(M.drawsInsideFor(t.tier) <= Math.max(...Object.values(I.tiers).filter((x) => x.tier === t.tier).map((x) => x.draws_inside)),
      `${t.tier}: the page's ${M.drawsInsideFor(t.tier)} draws inside are within the priced ceiling`);
  }
  assert.equal(M.drawsInsideFor('light'), I.tiers.mobile.draws_inside);
  assert.equal(M.drawsInsideFor('nonsense'), M.DRAWS_INSIDE);
});

// --- 3. modelled in node: what the page holds for a building ----------------------------------------

/** Each enterable kit's largest building (by floor area x storeys), and the slice. */
function sample() {
  const best = new Map();
  for (const b of buildings) {
    const t = kit.templates.find((x) => x.id === b.kit);
    if (!D.enterable(t)) continue;
    const size = b.width_m * b.depth_m * b.eave_m;
    if (!best.has(b.kit) || size > best.get(b.kit).size) best.set(b.kit, { b, size });
  }
  const out = [...best.values()].map((x) => x.b);
  const slice = buildings.find((b) => b.id === anchorsDoc.building);
  if (!out.includes(slice)) out.unshift(slice);
  return out;
}

/** What a building holds once the page has it installed and lit, counted as the browser probe counts. */
export function inventory(x) {
  const bufs = new Set(), seen = new WeakSet();
  let cpu = 0;
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 12) return;
    if (ArrayBuffer.isView(o)) { if (!bufs.has(o.buffer)) { bufs.add(o.buffer); cpu += o.buffer.byteLength; } return; }
    if (o instanceof ArrayBuffer) { if (!bufs.has(o)) { bufs.add(o); cpu += o.byteLength; } return; }
    if (seen.has(o) || o.isObject3D || o.isMaterial || o.isTexture || o.isBufferGeometry) return;
    seen.add(o);
    for (const k of Object.keys(o)) walk(o[k], depth + 1);
  };
  walk(x.res?.bake, 0);
  const walkGrid = cpu;
  walk(x.res, 0);
  walk(x.walk, 0);
  const beforeLight = cpu;
  walk(x.light?.bake, 0);
  walk(x.light?.value, 0);
  const lightCpu = cpu - beforeLight;
  const planJson = JSON.stringify(x.res?.plan ?? null).length;
  let gpuGeometry = 0, gpuData = 0, triangles = 0, threeCpu = 0;
  const texSeen = new Set(), geoSeen = new Set();
  x.group.traverse((o) => {
    if (!o.geometry || geoSeen.has(o.geometry)) return;
    geoSeen.add(o.geometry);
    const g = o.geometry;
    for (const a of Object.values(g.attributes ?? {})) {
      gpuGeometry += a.array?.byteLength ?? 0;
      if (a.array && !bufs.has(a.array.buffer)) { bufs.add(a.array.buffer); threeCpu += a.array.buffer.byteLength; }
    }
    if (g.index?.array) {
      gpuGeometry += g.index.array.byteLength;
      if (!bufs.has(g.index.array.buffer)) { bufs.add(g.index.array.buffer); threeCpu += g.index.array.buffer.byteLength; }
      triangles += g.index.count / 3;
    } else if (g.attributes?.position) triangles += g.attributes.position.count / 3;
    for (const v of Object.values(o)) {
      if (v?.isDataTexture && !texSeen.has(v)) { texSeen.add(v); gpuData += v.image?.data?.byteLength ?? 0; }
    }
  });
  const lightGpu = x.light?.draw?.bytes ?? 0;
  return { cpu: cpu + threeCpu + planJson, gpu: gpuGeometry + gpuData + lightGpu, gpuGeometry, gpuData, lightGpu, walkGrid, lightCpu,
    triangles: Math.round(triangles), total: cpu + threeCpu + planJson + gpuGeometry + gpuData + lightGpu };
}

/** The building installed by the page's own module on a scene of its own, stepped until lit. */
async function install(b) {
  const frame = D.contextFrame(b);
  const r = { id: b.id, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, bearing: b.bearing_deg, base: b.base_m, row: b.row };
  const [fe, fn] = D.toWorld(frame, 0, -b.depth_m / 2 - 6);
  const scene = new THREE.Scene();
  const state = { e: fe, n: fn, groundY: frame.y, eyeY: frame.y + 1.6, flying: false };
  const walker = { state, setSubsurface() {}, setContextFootprints() {} };
  const world = {
    setIndoor() {}, setIndoorStops() {},
    interiorDaylight: () => ({ key: [3, 3, 3], keyDir: [0.4, 0.6, -0.7], fillUp: [0.8, 0.9, 1.1], ground: [0.3, 0.28, 0.25], exposure: 1, sunK: 1, nightK: 0 }),
  };
  const libs = { door: D, job, batched, kit, library, cells: C, light: L, lit: LT, daylight: DL, lamps };
  const entry = createInteriorEntry({ THREE, scene, walker, contextCity: { footprintsNear: () => [r] }, world, libs,
    prepare: (p) => D.prepareEntry(p) });
  entry.scan();
  await entry.pending;
  await new Promise((res) => setTimeout(res, 0));
  const x = entry.entries.get(b.id);
  let frames = 0;
  while (x?.light && (!x.light.draw.lit || x.light.job) && frames < 2000) { entry.update(1 / 60); frames++; }
  return { entry, x, frames };
}

const priced = [];
test('MODELLED: every kit\'s largest building, installed and lit by the page\'s module, under every tier\'s building and triangle ceilings', async () => {
  for (const b of sample()) {
    const { entry, x, frames } = await install(b);
    assert.ok(x, `${b.id} (${b.kit}) is installed`);
    assert.ok(x.light?.draw?.lit, `${b.id}: lit in ${frames} frames`);
    const inv = inventory(x);
    priced.push({ id: b.id, kit: b.kit, levels: x.res.plan.levels.length, rooms: x.res.plan.rooms.length, ...inv });
    entry.dispose();
  }
  for (const p of priced) {
    for (const t of TIERS) {
      assert.ok(p.total <= I.tiers[t].building_bytes, `${p.id} (${p.kit}) holds ${(p.total / MiB).toFixed(2)} MiB, over ${t}'s building ceiling`);
      assert.ok(p.triangles <= I.tiers[t].triangles_inside, `${p.id} (${p.kit}): ${p.triangles} triangles with every room drawn, over ${t}'s ceiling`);
    }
  }
  const worst = [...priced].sort((a, b) => b.total - a.total);
  assert.ok(worst[0].total + worst[1].total <= I.held * I.tiers.mobile.building_bytes, 'the two largest held at once fit the phone');
  const m = I.modelled;
  assert.ok(m, 'memory_ceilings.json interiors records the modelled figures');
  const big = worst[0], slice = priced.find((p) => p.id === anchorsDoc.building);
  // the recorded figures are this test's, within 10 % (the generators may move a room or two)
  const near = (a, b) => Math.abs(a - b) <= Math.max(0.1 * b, 16 * 1024);
  const light2 = worst[0].lightCpu + worst[0].lightGpu + worst[1].lightCpu + worst[1].lightGpu;
  console.log(`# recorded: slice ${slice.total} B (walk grid ${slice.walkGrid}), largest ${big.id} ${big.total} B (walk grid ${big.walkGrid}), light of two ${light2} B`);
  assert.ok(near(big.total, m.largest.bytes), `the largest building now holds ${big.total} B; memory_ceilings.json says ${m.largest.bytes}`);
  assert.ok(near(slice.total, m.slice.bytes), `the slice now holds ${slice.total} B; memory_ceilings.json says ${m.slice.bytes}`);
  assert.ok(near(light2, m.light_two_held_bytes), `the light of the two largest: ${light2} B`);
  assert.ok(near(big.walkGrid, m.largest.walk_grid_bytes) && near(slice.walkGrid, m.slice.walk_grid_bytes), 'the walk grids are as recorded');
  for (const p of priced) {
    console.log(`# ${p.kit.padEnd(16)} ${p.id.padEnd(36)} ${String(p.levels).padStart(2)} levels ${String(p.rooms).padStart(3)} rooms  `
      + `CPU ${(p.cpu / 1024).toFixed(0).padStart(5)} KiB (walk grid ${(p.walkGrid / 1024).toFixed(0)})  GPU ${(p.gpu / 1024).toFixed(0).padStart(5)} KiB (geometry ${(p.gpuGeometry / 1024).toFixed(0)}, data ${(p.gpuData / 1024).toFixed(0)}, light ${(p.lightGpu / 1024).toFixed(0)})  `
      + `${(p.total / MiB).toFixed(2)} MiB  ${p.triangles} triangles`);
  }
});

// --- 4. the shared kit as it stands, at each tier's texture path -----------------------------------

/** T-4063's KTX2 arrays: texels with a full mip chain, per map, from the library and its manifest. */
export function kitTexels() {
  const layers = manifest.layers.length;
  const mips = (px) => Math.round(px * px * 4 / 3);
  const a = materials.array, s = materials.trim_sheet;
  return {
    basecolor: layers * mips(a.basecolor_px), normal: layers * mips(a.normal_gl_px), roughness: layers * mips(a.roughness_px),
    trim: mips(s.px) + mips(s.normal_px) + mips(s.roughness_px),
  };
}

test('the shared kit as it stands (T-4063\'s materials) is under every tier\'s kit ceiling, the image fallback at Light included', () => {
  const tx = kitTexels();
  const all = tx.basecolor + tx.normal + tx.roughness + tx.trim;
  // a block-compressed texel is one byte at most (ASTC 4x4, BC7, ETC2 RGBA); an uncompressed one four
  // (RGBA8: the GL meter's own rule for an image texture); a phone at Light drops the top mip (ktx2.js)
  const compressed = all, rgba8 = all * 4;
  const topDropped = (b) => Math.round(b / 4);
  const at = { mobile: { compressed: topDropped(compressed), rgba8: topDropped(rgba8) },
    chromebook: { compressed, rgba8 }, shared: { compressed, rgba8 }, desktop: { compressed, rgba8 } };
  // The gate is the path every 1871 device takes: ktx2.js transcodes to a block format whenever the
  // GPU exposes one (ASTC/ETC2 on a phone, BC7/BC1 on a desktop or a Chromebook). The image fallback
  // (a GPU with no block format, or ?ktx2=0) is RGBA8: it is reported, and memory_ceilings.json
  // records which tiers it would overrun at Full; the Light tier's quarter fits all of them.
  for (const t of TIERS) {
    assert.ok(at[t].compressed <= I.tiers[t].kit_bytes, `${t}: the kit's textures, ${(at[t].compressed / MiB).toFixed(1)} MiB compressed, over its ceiling`);
    assert.ok(topDropped(rgba8) <= I.tiers[t].kit_bytes, `${t}: even the image fallback at Light, ${(topDropped(rgba8) / MiB).toFixed(1)} MiB, is over its ceiling`);
  }
  const over = TIERS.filter((t) => at[t].rgba8 > I.tiers[t].kit_bytes);
  assert.deepEqual(over, I.modelled.kit_textures.image_fallback_over_at_full, 'the tiers the image fallback overruns at Full are as recorded');
  const m = I.modelled.kit_textures;
  assert.equal(m.texels, all, 'memory_ceilings.json records the kit\'s texels as the library gives them');
  console.log(`# kit textures: ${(all / 1048576).toFixed(2)} M texels; phone ${(at.mobile.compressed / MiB).toFixed(1)} MiB compressed, `
    + `${(at.mobile.rgba8 / MiB).toFixed(1)} uncompressed; elsewhere ${(compressed / MiB).toFixed(1)} and ${(rgba8 / MiB).toFixed(1)}`);
});

// --- 5. the measured reading agrees ---------------------------------------------------------------

test('MEASURED: the browser\'s empty-interior reading at 390 x 780 and 1280 x 800 is under its ceilings', (t) => {
  const files = { mobile: 'docs/measurements/T-4056-interior-mobile.json', desktop: 'docs/measurements/T-4056-interior-desktop.json' };
  let n = 0;
  for (const [vp, rel] of Object.entries(files)) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const reading = read(rel);
    const row = reading.rows.find((r) => r.viewport === vp);
    assert.ok(row && !row.failure, `${rel}: a whole reading (${row?.failure ?? 'no row'})`);
    const s = row.summary, c = I.tiers[vp];
    assert.ok(s.buildingBytes <= c.building_bytes, `${vp}: the slice measured ${s.buildingBytes} B`);
    assert.ok(s.insideDrawsMax <= c.draws_inside, `${vp}: ${s.insideDrawsMax} draws inside`);
    assert.ok(s.insideTrianglesMax <= c.triangles_inside, `${vp}: ${s.insideTrianglesMax} triangles inside`);
    const m = I.measured?.[vp];
    assert.ok(m, `memory_ceilings.json interiors records the ${vp} reading`);
    assert.equal(m.reading, rel);
    n++;
  }
  if (!n) t.skip('no measured reading committed yet');
});

// --- T-4114: what one interior adds at the same stand ----------------------------------------------

test('MEASURED (T-4114): what one interior adds on the phone at the same stand is under held x building + kit', (t) => {
  const rel = 'docs/measurements/T-4114-interior-mobile.json';
  if (!fs.existsSync(path.join(ROOT, rel))) { t.skip('no same-stand reading committed yet'); return; }
  const reading = read(rel), s = reading.after.summary, c = I.tiers.mobile, rec = I.same_stand;
  assert.ok(rec && rec.reading === rel, 'memory_ceilings.json interiors records the same-stand reading');
  const allowance = (I.held * c.building_bytes + c.kit_bytes) / MiB;
  assert.equal(rec.allowance_mb.held_x_building_plus_kit, allowance);
  const most = Math.max(s.added_street_mb, s.added_inside_max_mb, s.added_out_again_mb, s.held_out_again_let_go_mb);
  assert.ok(most <= allowance, `the interiors add ${most} MiB at the same stand, over ${allowance}`);
  for (const [k, v] of Object.entries({ added_street: s.added_street_mb, added_inside_max: s.added_inside_max_mb,
    added_out_again: s.added_out_again_mb, held_let_go_out_again: s.held_out_again_let_go_mb })) {
    assert.equal(rec.after_mb[k], v, `memory_ceilings.json same_stand.after_mb.${k} is the reading's`);
  }
  // the town's own overage is named, not hidden by the interior figures
  assert.equal(rec.street_alone_mb.most_over_the_visit, s.without_max_mb, 'the street alone, over the same visit, as read');
  assert.equal(rec.inside_most_mb, s.with_inside_max_mb, 'inside with the interior, as read');
});
