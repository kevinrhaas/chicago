#!/usr/bin/env node
/**
 * fair_lists.mjs: what the web works out for a fair and writes in no record, from the web's own files, without
 * a browser. tile_sources_fairs.py holds the tiles to it.   node fair_lists.mjs <chicago/4d> <scene>
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const [SOURCE, SCENE] = process.argv.slice(2), web = (p) => pathToFileURL(path.join(path.resolve(SOURCE), 'renderers/web', p)).href;
// streetGeometry and HOUSE_LOT_M are context.js's own and it hands them to nobody: they are asked for here as the file is read, and the file stays as it is.
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: web('vendor/three-0.185.1/three.module.js'), shortCircuit: true } : s.startsWith('three/addons/') ? { url: web(`vendor/three-0.185.1/addons/${s.slice(13)}`), shortCircuit: true } : next(s, c)),
  load: (url, c, next) => { const got = next(url, c); return url === web('js/context.js') ? { ...got, source: `${got.source}\nexport { streetGeometry, HOUSE_LOT_M };\n` } : got; } });
const doc = JSON.parse(readFileSync(path.join(SOURCE, `data/context/${SCENE}.json`))), flat = () => 0, lists = {};
if (SCENE === '1893_downtown') {
  // The elms of Prairie Avenue and the trees of the south side's walks: context.js hands both to street-trees.js.
  const { addPrairieWalks } = await import(web('js/prairie-walks-1893.js')), { createSouthWalks } = await import(web('js/south-walks-1893.js'));
  const out = { doc, census: {}, group: { add() {} } }; addPrairieWalks(out, flat, null, [], 'full');
  lists.trees = [...out.treeStems(), ...createSouthWalks(doc, flat, null, 'full').treeStems].map((t) => [t.e, t.n]);
}
const measured = async (epoch) => {
  const { Heightfield } = await import(web('js/terrain.js')), file = path.join(SOURCE, `data/terrain/epochs/${epoch}/heightfield`), raw = readFileSync(`${file}.bin`), h = new Heightfield();
  h.adopt(JSON.parse(readFileSync(`${file}.json`)), raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); return (e, n) => h.sample(e, n);
};
const at = (meshes, name) => meshes.filter((m) => m.name === name).flatMap((m) => Array.from({ length: m.instanceMatrix.count }, (_, i) => [m.instanceMatrix.array[16 * i + 12], -m.instanceMatrix.array[16 * i + 14]]));
if (SCENE === '1933') {
  // The width a row of houses is cut into, by which a stand-in's front is painted.
  lists.lot_m = (await import(web('js/context.js'))).HOUSE_LOT_M;
  // A border is laid in lengths of about 2.4 m and a hedge round a court in arcs, so neither has a piece at its record's middle.
  const { createHedges } = await import(web('js/hedges-1933.js')), { meshes } = createHedges(doc.fair_furnishings, flat, null, 'full'), part = 'context:fair:furnishing:';
  lists.furnishings = { border: at(meshes, `${part}border:distant`), hedge: [...at(meshes, `${part}hedge`), ...at(meshes, `${part}hedge:court`)], shrub: at(meshes, `${part}shrub`) };
  // Three streets climb to a crossing: their flat rows are left out and ramps stand there (south-access-1933.js).
  const { gradeStreet, southAccess } = await import(web('js/south-access-1933.js')), keys = Object.fromEntries((doc.fields ?? []).map((k, i) => [k, i]));
  lists.graded = doc.batches.find((b) => b.id === 'streets').rows.flatMap((row, i) => (gradeStreet(row, keys) ? [] : [i]));
  lists.ramps = southAccess(await measured('e1933_burnham_park'), null, 'full').decks.filter((d) => d.kind === 'bridge').map(({ id, pts, y }) => [id, pts, y ?? null]);
}
if (SCENE === '1893') {
  // The Grand Basin's balustrades stand on the quay wall's line, not on their records' (basin-quay-1893.js); a gondola
  // goes round and is held where the page had her, somewhere on her own route.
  const { basinQuay1893 } = await import(web('js/basin-quay-1893.js')), { GONDOLA_LOOPS_1893 } = await import(web('js/gondola-loops-1893-route.js'));
  const rows = doc.fair_furnishings, { rows: moved } = basinQuay1893(rows, await measured('e1893_jackson_park'), doc.fair_basin, null, 'full');
  lists.furnishings = { balustrade: moved.filter(([kind]) => kind === 'balustrade').map(([, e, n]) => [e, n]) };
  lists.moved = moved.filter((r, i) => r !== rows[i]).length;
  // A fence is set up in bays, so its record's middle need not have one.
  const { woodlawnFences } = await import(web('js/woodlawn-fences-1893.js')), { meshes } = woodlawnFences(doc.neighborhood.fences, flat, false, [], null);
  lists.fences = meshes.flatMap((m) => at([m], m.name));
  lists.routes = Object.fromEntries(GONDOLA_LOOPS_1893.map((g) => [g.id, g.route]));
}
if (SCENE !== '1893_downtown') {
  // Every building as the web's own code draws it: fair-districts.js says of each face whose it is. What is asked of a page
  // (a canvas, a flag's mast) is answered with nothing, for only the shape is wanted. {id: its distinct corners, whole cm, base64}
  const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(64) : nothing), apply: () => nothing, set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => nothing }) };
  const { createFairDistricts } = await import(web('js/fair-districts.js')), { Vector3 } = await import('three'), v = new Vector3(), own = new Map();
  const field = await measured(SCENE === '1933' ? 'e1933_burnham_park' : 'e1893_jackson_park'), packed = (c) => Buffer.from(Int32Array.from([...c].flatMap((k) => k.split(',').map(Number))).buffer).toString('base64');
  const raised = [], { pieces, services } = await createFairDistricts(doc.fair_districts, field, null, 'full', nothing, raised);
  for (const { piece, pick } of [...pieces, ...services.flatMap(({ meshes, record, service }) => (service ? [] : meshes.map((piece) => ({ piece, pick: () => record }))))]) {
    piece.updateMatrixWorld(true);
    piece.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || !m.visible) return;   // hidden: the wheel's spare cabin, until a visitor rides
      const at = m.geometry.getAttribute('position'), ix = m.geometry.index, n = (ix ?? at).count;
      for (let i = 0; i < n; i++) {
        const id = pick(Math.floor(i / 3))?.id; if (!id) continue;
        v.fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
        if (!own.has(id)) own.set(id, new Set());
        own.get(id).add([v.x, v.y, v.z].map((x) => Math.round(100 * x)).join());
      }
    });
  }
  if (SCENE === '1933') {
    // The gardens' pieces in their close shapes: stand beside each, as the page does. {name of the shape: [[e, n], ...]}
    const { createFairFlowers } = await import(web('js/fair-flowers-1933.js')), { meshes, update } = createFairFlowers(doc.fair_furnishings, field, null, 'full', raised);
    const FAR = new Set(['planter', 'planter:pedestal', 'urn:pedestal', 'vine', 'flowerbed', 'plants:middle']), part = 'context:fair:furnishing:', close = new Map(), known = new Map();
    const look = () => { for (const m of meshes) for (let i = 0; i < m.count; i++) { const p = [...m.instanceMatrix.array.subarray(16 * i, 16 * i + 16)], name = m.name.slice(part.length), k = p.map((x) => x.toFixed(3)).join(); if (FAR.has(name)) known.set(k, p); else close.set(k, [name, p[12], -p[14], ...m.instanceColor.array.subarray(3 * i, 3 * i + 3)]); } };
    look(); for (let before = -1; before !== close.size;) { before = close.size; for (const [k, p] of [...known]) if (!close.has(k)) { update(0, { position: new Vector3(p[12] + 5000, p[13], p[14]) }); update(0, { position: new Vector3(p[12], p[13] + 1.7, p[14]) }); look(); } }
    const room = meshes.filter((m) => FAR.has(m.name.slice(part.length))).reduce((n, m) => n + m.instanceMatrix.count, 0);   // each piece has its place kept in its far shape's list
    if (close.size !== room) throw new Error(`${room} garden pieces, ${close.size} met close by`);
    lists.garden = {}; for (const [name, ...at] of close.values()) (lists.garden[name] ??= []).push(at);
    // How much of its own colour each triangle of a shape takes: {shape: {share: triangles}}. The shader reads it off the first of the corner's `garden`.
    lists.masks = Object.fromEntries(meshes.filter((m) => lists.garden[m.name.slice(part.length)]).map((m) => { const g = m.geometry.attributes.garden, by = {}; for (let i = 0; i < g.count; i += 3) { const v = g.getX(i).toFixed(3); by[v] = (by[v] ?? 0) + 1; } return [m.name.slice(part.length), by]; }));
  }
  lists.buildings = Object.fromEntries([...own].map(([id, c]) => [id, packed(c)]));
  // The streets as the web lays them, which is what the points where the ground shows over the paving are held to.
  const { streetGeometry } = await import(web('js/context.js')), keys = Object.fromEntries(doc.fields.map((k, i) => [k, i])), laid = new Set();
  for (const b of doc.batches.filter((x) => x.map_street)) {
    const rows = b.rows.filter((_, i) => !(b.id === 'streets' && lists.graded?.includes(i)));
    const at = streetGeometry(rows, keys, b.width_m, field, { pieceM: 12.5, liftM: b.lift_m, curbs: b.curbs_cm }).getAttribute('position').array;
    for (let i = 0; i < at.length; i += 3) laid.add([at[i], at[i + 1], at[i + 2]].map((x) => Math.round(100 * x)).join());
  }
  lists.streets = packed(laid);
}
console.log(JSON.stringify(lists));
