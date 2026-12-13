#!/usr/bin/env node
/**
 * T-4076, T-4077: the rooms behind the 1871 town's windows.
 *
 *   T-4076: "Render each room kind once, lit by day and by lamp, into a compressed cubemap atlas."
 *           Acceptance: "The atlas is built by command at publish and fits the I02 budget."
 *   T-4077: "A fake-room shader on every window of every context and named building samples the
 *           room kind its plan puts there; lamps at night." Acceptance: "No draw-call increase.
 *           The same room kind is seen outside and inside the slice."
 *
 *   1. The bake (tools/bake_fake_rooms.mjs, run by tools/publish.sh): every kind of the 1871
 *      library has its cell, day in RGB and lamplight in A; the atlas and the GPU's tables fit
 *      the interiors budget (docs/INTERIORS.md I02) many times over; every kit form has its table.
 *   2. The slice, as the town places it: every window's room in its plan (door.mjs planFor, the
 *      planner the page walks) is the kind its form's table answers where the window stands, read
 *      both as the lib reads it and as the shader does (the GPU tables, the form's own frame).
 *      Over the town, the share of windows whose plan agrees with their form's table is printed.
 *   3. The renderer reads the bake as the bake wrote it (constants, table layout, a detail
 *      front's pane colour), and the glass shader carries the rooms with no new mesh.
 *
 *   node --test tools/test_interiors_fake_rooms.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const L = await import('../interiors/lib/fake-rooms.mjs');
const { planFor } = await import('../interiors/lib/door.mjs');
const { formOf, exteriorOpenings, levels } = await import('../interiors/lib/exterior.mjs');
const { asPlaced } = await import('../interiors/lib/critic.mjs');

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const MiB = 1048576;
const SLICE = 'context1871_core_0108_006_n_r03';

const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const lamps = read('interiors/light/lamps.json');
const context = read('data/context/1871.json');
const walls = read('data/context/1871/street_walls.json');
const town = L.townBuildings(context, walls);

let baked = null;
function bake() {
  if (baked) return baked;
  const table = L.roomTable(kit, library, town);
  const atlas = L.paintAtlas(library, lamps);
  const png = L.encodePng(atlas.width, atlas.height, atlas.rgba, (b) => zlib.deflateSync(b, { level: 9 }));
  const doc = L.tableDoc(table, atlas, 1871);
  baked = { table, atlas, png, doc };
  return baked;
}

// --- 1. the bake ------------------------------------------------------------------------------

test('the atlas: every room kind once, by day and by lamp, within the interiors budget (T-4076)', () => {
  const { atlas, png, doc } = bake();
  const kinds = Object.keys(library.kinds);
  assert.deepEqual(doc.kinds, kinds, 'one cell a library kind, in the library\'s order');
  assert.ok(doc.atlas.cols * doc.atlas.rows >= kinds.length);
  assert.equal(atlas.width, doc.atlas.cols * doc.atlas.cell);
  assert.equal(atlas.height, doc.atlas.rows * doc.atlas.cell);
  assert.equal(Buffer.from(png.subarray(1, 4)).toString('latin1'), 'PNG');
  // every cell drawn: a room by day, and lamplight somewhere in it
  for (let k = 0; k < kinds.length; k++) {
    const cx = (k % doc.atlas.cols) * doc.atlas.cell, cy = Math.floor(k / doc.atlas.cols) * doc.atlas.cell;
    let day = 0, lamp = 0;
    for (let y = 0; y < doc.atlas.cell; y++) for (let x = 0; x < doc.atlas.cell; x++) {
      const o = ((cy + y) * atlas.width + cx + x) * 4;
      day += atlas.rgba[o] + atlas.rgba[o + 1] + atlas.rgba[o + 2];
      lamp = Math.max(lamp, atlas.rgba[o + 3]);
    }
    assert.ok(day > 0, `${kinds[k]}: its room is drawn`);
    assert.ok(lamp > 0, `${kinds[k]}: its lamp lights it`);
  }
  // I02 (docs/INTERIORS.md): the phone's interiors kit is 40 MiB; the town's rooms take a sliver of it
  const gpu = L.atlasGpuBytes(atlas.width, atlas.height);
  const tables = 4 * 4 * 4 * doc.forms.length + doc.max.bays * doc.max.sides * doc.max.floors * doc.forms.length;
  assert.ok(gpu + tables <= 1 * MiB, `the rooms on the GPU: ${gpu + tables} bytes`);
  assert.ok(png.length + JSON.stringify(doc).length <= 256 * 1024, `the published files: ${png.length} + ${JSON.stringify(doc).length} bytes`);
  console.log(`  # ${kinds.length} kinds, ${atlas.width} x ${atlas.height} px: ${png.length} bytes PNG, ${gpu} bytes on the GPU with mips, tables ${tables} bytes`);
});

test('every kit form has its table of rooms (T-4077)', () => {
  const { doc } = bake();
  const keys = L.formsOf(kit).map((e) => e.key);
  assert.deepEqual(doc.forms.map((f) => f.key), keys);
  for (const f of doc.forms) {
    assert.ok(f.sampled > 0, `${f.key}: planned`);
    assert.ok(Object.keys(f.table).length > 0, `${f.key}: a room behind some window`);
    assert.equal(f.levels.length, f.storeys + 1, `${f.key}: its storeys' levels`);
    for (const [cell, row] of Object.entries(f.table)) {
      const [side] = cell.split(',').map(Number);
      assert.equal(row.length, f.bays[side < 2 ? 0 : 1], `${f.key} ${cell}: a kind a bay`);
      for (const k of row) assert.ok(k === L.NO_KIND || (k >= 0 && k < doc.kinds.length));
    }
  }
});

// --- 2. the slice, and the town ---------------------------------------------------------------

/** The shader's frNearKind (city-weather-1871.js, fake-rooms-1871.js FR_FRAG_NEAR), on the GPU's tables. */
function nearKind(T, f, q, n) {
  const at = (x, y) => T.forms.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4);
  const dm = at(0, f), la = at(1, f), lb = at(2, f), bz = at(3, f);
  let side, along;
  if (Math.abs(n[2]) >= Math.abs(n[0])) { side = n[2] < 0 ? 0 : 1; along = n[2] < 0 ? (q[0] + 0.5 * dm[0]) / dm[0] : (0.5 * dm[0] - q[0]) / dm[0]; }
  else { side = n[0] < 0 ? 2 : 3; along = n[0] < 0 ? (0.5 * dm[1] - q[2]) / dm[1] : (q[2] + 0.5 * dm[1]) / dm[1]; }
  const y = q[1] + 1e-3;
  let fl = [...la, ...lb].filter((v) => v <= y).length;
  fl = Math.min(fl, dm[3]);
  const bays = side < 2 ? bz[0] : bz[1];
  const bay = Math.max(0, Math.min(bays - 1, Math.floor(along * bays)));
  const v = T.kinds[((f * 4 + side) * 8 + fl) * T.width + bay];
  return v === 255 ? -1 : v;
}
const NORMAL = [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];

test('the slice: the room inside each window is the room the street sees through it (T-4077)', async () => {
  const { doc } = bake();
  const R = await import('../renderers/web/js/fake-rooms-1871.js');
  const T = R.tablesOf(doc);
  const b = asPlaced((context.buildings ?? context).find((x) => x.id === SLICE), walls);
  const t = kit.templates.find((x) => x.id === b.kit);
  const form = formOf(t, b);
  const key = form === t ? t.id : `${t.id}.${form.variant}`;
  const fi = doc.forms.findIndex((f) => f.key === key);
  const entry = doc.forms[fi];
  assert.ok(entry, `the slice's form ${key} has a table`);
  const g = planFor(b, t, library);
  assert.ok(g.ok, `the slice is planned: ${g.errors ?? ''}`);
  const kindOf = new Map(g.plan.rooms.map((r) => [r.id, r.kind]));
  // where the town draws each window, in the form's own frame (exterior.mjs, at the form's size)
  const lv = levels(form, form.eave_m);
  const drawn = new Map(exteriorOpenings(form).openings.map((o) => [`${o.side},${o.floor},${o.bay}`, o]));
  let n = 0;
  for (const p of g.plan.portals) {
    if (p.kind !== 'window' || !p.exterior) continue;
    const inside = library.kinds[kindOf.get(p.rooms.find((r) => r !== 'outside'))] ? kindOf.get(p.rooms.find((r) => r !== 'outside')) : null;
    if (!inside) continue;
    const { side, floor, bay } = p.exterior;
    const o = drawn.get(`${side},${floor},${bay}`);
    assert.ok(o, `window at side ${side}, storey ${floor}, bay ${bay} is drawn outside`);
    const mid = [(o.edge[0][0] + o.edge[1][0]) / 2, lv[floor] + (o.sill_m + o.head_m) / 2, (o.edge[0][1] + o.edge[1][1]) / 2];
    const bays = entry.bays[side < 2 ? 0 : 1];
    const along = side === 0 ? (mid[0] + form.width_m / 2) / form.width_m : side === 1 ? (form.width_m / 2 - mid[0]) / form.width_m
      : side === 2 ? (form.depth_m / 2 - mid[2]) / form.depth_m : (mid[2] + form.depth_m / 2) / form.depth_m;
    assert.equal(Math.floor(along * bays), bay, 'the window stands in its bay');
    const want = doc.kinds.indexOf(inside);
    assert.equal(doc.kinds[L.kindAt(entry, side, along, mid[1])], inside, `side ${side}, storey ${floor}, bay ${bay}: the table (lib)`);
    assert.equal(doc.kinds[R.kindAtForm(entry, side, along, mid[1])], inside, `side ${side}, storey ${floor}, bay ${bay}: the table (page)`);
    assert.equal(nearKind(T, fi, mid, NORMAL[side]), want, `side ${side}, storey ${floor}, bay ${bay}: the shader's tables`);
    n++;
  }
  assert.ok(n >= 10, `${n} windows of the slice checked`);
  console.log(`  # the slice (${key}): ${n} windows, each the room its plan puts there`);
});

test('the town: the share of windows whose plan agrees with their form\'s table', () => {
  const { table, doc } = bake();
  const windows = table.forms.reduce((s, f) => s + f.windows, 0);
  const agree = table.forms.reduce((s, f) => s + (f.agree ?? 0) * f.windows, 0) / windows;
  const low = table.forms.filter((f) => f.agree != null && f.agree < 0.75).map((f) => `${f.key} ${(100 * f.agree).toFixed(0)} %`);
  console.log(`  # ${windows} windows of ${table.forms.reduce((s, f) => s + f.sampled, 0)} plans: ${(100 * agree).toFixed(1)} % behind the kind their form's table gives`
    + `${low.length ? `; least: ${low.join(', ')}` : ''}`);
  assert.ok(agree >= 0.85, `${(100 * agree).toFixed(1)} % agree`);
  // the GPU's tables answer as the lib does at every bay of every storey of every form
  return import('../renderers/web/js/fake-rooms-1871.js').then((R) => {
    const T = R.tablesOf(doc);
    doc.forms.forEach((f, fi) => {
      for (let side = 0; side < 4; side++) for (let floor = 0; floor <= f.storeys; floor++) {
        const bays = f.bays[side < 2 ? 0 : 1];
        const y = floor < f.storeys ? (f.levels[floor] + f.levels[floor + 1]) / 2 : f.levels[f.storeys] + 0.5;
        for (let bay = 0; bay < bays; bay++) {
          const along = (bay + 0.5) / bays;
          const q = side === 0 ? [along * f.width_m - f.width_m / 2, y, -f.depth_m / 2] : side === 1 ? [f.width_m / 2 - along * f.width_m, y, f.depth_m / 2]
            : side === 2 ? [-f.width_m / 2, y, f.depth_m / 2 - along * f.depth_m] : [f.width_m / 2, y, along * f.depth_m - f.depth_m / 2];
          const lib = L.kindAt(f, side, along, y);
          assert.equal(nearKind(T, fi, q, NORMAL[side]), lib === L.NO_KIND ? -1 : lib, `${f.key} side ${side} storey ${floor} bay ${bay}`);
        }
      }
    });
  });
});

// --- 3. the renderer --------------------------------------------------------------------------

test('the page reads the bake as it was written, and draws nothing new for it (T-4077)', async () => {
  const R = await import('../renderers/web/js/fake-rooms-1871.js');
  const W = await import('../renderers/web/js/city-weather-1871.js');
  const T3 = await import('three');
  // the atlas's layout, depth and lamp range
  assert.deepEqual(R.FR.uFrGrid.value.toArray(), [L.ATLAS_COLS, Math.ceil(Object.keys(library.kinds).length / L.ATLAS_COLS), L.CELL_PX, L.PROJ_BACK]);
  assert.equal(R.FR.uFrDepth.value, L.ROOM_DEPTH_M);
  assert.match(R.FR_FRAG_DECL, new RegExp(`lamp = a\\.a \\* ${L.LAMP_RANGE}\\.0;`));
  assert.match(R.FR_FRAG_DECL, /1\.0 \/ uFrGrid\.w - 1\.0/, 'the one-point projection the atlas was drawn in');
  // a detail front's pane carries its kind in its blue, through 8-bit colour
  for (let k = -1; k < R.PANE_NONE; k++) {
    const b = Math.round(R.paneBlue(k) * 255) / 255;
    const back = Math.floor(Math.min(1, Math.max(0, (b - 0.5) * 2)) * R.PANE_KINDS);
    assert.equal(back, k < 0 ? R.PANE_NONE : k, `kind ${k}`);
  }
  assert.ok(Object.keys(library.kinds).length < R.PANE_NONE);
  // the glass shader: the near forms read their form per instance; panes, fronts and far forms take the rooms' uniforms
  for (const [opts, near] of [[{}, true], [{ atlas: false, parts: true }, false]]) {
    const m = W.weatherCity(new T3.MeshStandardMaterial(), opts);
    const shader = { uniforms: {}, vertexShader: T3.ShaderLib.standard.vertexShader, fragmentShader: T3.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader, null);
    assert.equal(shader.uniforms.uFrOn, R.FR.uFrOn, 'one switch for every material');
    assert.match(shader.fragmentShader, /frRoom\(/);
    assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= frEmit;/, 'lamplight at night');
    assert.equal(/attribute float aFrForm;/.test(shader.vertexShader), near);
    assert.match(m.customProgramCacheKey(), new RegExp(R.FAKE_ROOMS_PATCH));
  }
  // no draw: the rooms add no mesh, only an instance attribute on the near forms' own meshes
  const src = fs.readFileSync(new URL('../renderers/web/js/fake-rooms-1871.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /new THREE\.(?:Mesh|InstancedMesh|Points|Line|Sprite)\b/);
  const ctx = fs.readFileSync(new URL('../renderers/web/js/city-context.js', import.meta.url), 'utf8');
  assert.match(ctx, /geometry\.setAttribute\('aFrForm',new THREE\.InstancedBufferAttribute\(/);
  assert.match(ctx, /fronts=await buildFrontsAsync\(\{[^}]*rooms\}/);
  // published by command
  const publish = fs.readFileSync(new URL('publish.sh', import.meta.url), 'utf8');
  assert.match(publish, /node tools\/bake_fake_rooms\.mjs --out "\$SITE\/interiors\/fake-rooms"/);
  assert.ok(fs.existsSync(`${ROOT}tools/bake_fake_rooms.mjs`));
});
