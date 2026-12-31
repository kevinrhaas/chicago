#!/usr/bin/env node
/**
 * The generic 1871 fronts' curves at their three levels (renderers/web/js/city-fronts.js).
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it" (the third smooth sweep). Window and arcade arches, cornice brackets,
 * the awnings' scallops and rolls are drawn with every joint near the eye, every other joint past
 * that, and without the hoods' 12 cm returns further off, by the mesh's draw range alone. Held here:
 *
 *   - each level's range draws whole triangles of its own parts: near then plain, plain then far
 *     (then mid), all of the index used by one level or another;
 *   - near, a round head has 12 pieces (8 on light) and a segmental one 8 (4), and the plain part is
 *     the same at every level; past it nothing is drawn that the fronts did not draw before;
 *   - only the cap's nearest cells are near, a cell is not swapped back and forth at its edge, and a
 *     far cell put near and back draws what it drew;
 *   - the real downtown: at every tier the far form of all the fronts costs less than the figure
 *     measured on the fronts before this sweep, and so does the dearest view of seven street corners.
 *
 *   node tools/test_front_levels_1871.mjs [--self-test]
 *
 * --self-test: the checks must fire on fronts all left near and on an uncapped near level.
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s, c, next) {
  return s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c);
}`), import.meta.url);
const F = await import('../renderers/web/js/city-fronts.js');
const THREE = await import('three');
const { formOf } = await import('../interiors/lib/exterior.mjs');
const SELF_TEST = process.argv.includes('--self-test');
const read = (p) => JSON.parse(readFileSync(new URL(`../data/context/${p}.json`, import.meta.url)));
const kit = read('1871/kit'), rings = read('1871/detail-rings'), walls = read('1871/street_walls'), city = read('1871');
const value = (row, key, fallback) => row[key] ?? fallback;
const materials = new Map(Object.keys(kit.fronts.materials).map((name) => [name, {}]));
const forms = new Map(kit.templates.map((t) => [t.id, t]));
const named = new Map(walls.buildings.map((b) => [b.id, b]));
const wallOf = (style, owner) => ({ ...style, profile: walls.profiles[owner] ? owner : null, building: named.get(owner) ?? null });
// the rows as city-context.js lays them: the city's own, restyled to their street, and the added fronts
const placed = [
  ...city.buildings.map((row) => {
    const over = walls.rows[row.id];
    if (!over) return row;
    const [kitName, eave_m, facade, tone, style, owner] = over;
    return { ...row, kit: kitName, eave_m, facade, tone, row: 'attached', wall: wallOf(style, owner) };
  }),
  ...walls.fill.map(([id, e, n, width_m, depth_m, eave_m, bearing_deg, kitName, tone, facade, style, owner, base_m]) => (
    { id, e, n, width_m, depth_m, eave_m, bearing_deg, kit: kitName, tone, facade, base_m, row: 'attached', wall: wallOf(style, owner) })),
];
const rows = placed.map((row) => {
  const a = -(row.bearing_deg ?? 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const { e, n, width_m: w, depth_m: d, eave_m: h } = row;
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [e + cos * x * w / 2 + sin * z * d / 2, n + sin * x * w / 2 - cos * z * d / 2]);
  return { row, id: row.id, e, n, w, d, h, bearing: row.bearing_deg ?? 0, t: formOf(forms.get(row.kit), row), base: row.base_m ?? 3.2, cos, sin, wall: row.wall ?? null, pts };
});
// Measured 2026-12-24 on the fronts as they stood before this sweep (5e158720f), with these rows, no
// signs and no blockers: every front's triangles, and the dearest of twelve views at each corner.
const BEFORE = { full: { all: 2005664, view: 477000 }, balanced: { all: 1627865, view: 368000 }, light: { all: 826756, view: 135000 } };
const CORNERS = [[862, -240], [858, -540], [700, -545], [560, -110], [571, -268], [858, -400], [860, -640]];

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
const tris = (cell) => cell.meshes.reduce((sum, m) => sum + m.userData.triangles, 0);

// one stone front with round heads, one brick front with segmental ones: the pieces of a head
const t = forms.get('commercial_4');
const one = (heads, facade, detail) => F.buildFronts({ value, detail, materials, fronts: kit.fronts, rings: { rings: [{ points: [[0, 0]] }] },
  rows: [{ id: 'parcel-3', t, row: { facade }, wall: { heads, awning: false, building: {} }, e: 0, n: 0, w: t.width_m, h: t.eave_m, d: t.depth_m, base: 0, cos: 1, sin: 0 }] });
let openings = null;
for (const [detail, round, segmental] of [['full', 12, 8], ['balanced', 12, 8], ['light', 8, 4]]) {
  for (const [heads, facade, want] of [['round', 'stone', round], ['segmental', 'brick', segmental]]) {
    const f = one(heads, facade, detail), wall = f.meshes.find((m) => m.userData.part === facade), { near, far, mid } = wall.userData.lod;
    const windows = near / 3 / want; // the wall's only curved part is one spandrel triangle a piece
    openings ??= windows; // the front's and its two open sides'
    need(windows === openings && windows > t.front_bays * (t.storeys - 1), `${detail} ${heads}: ${near / 3} spandrels near for ${openings} ${want}-piece heads`);
    need(far * 2 === near && mid === 0, `${detail} ${heads}: ${far / 3} spandrels far for ${near / 3} near`);
  }
}

// T-4831: two cells with interleaved storefronts. Sign lookups happen as each shop
// draws. Material lookups mean a cell is turning its scratch arrays into meshes.
// A city-wide accumulation would visit all four shops before the first mesh.
{
  const shops = [20, 120, 50, 150].map((e, i) => ({ id: 'parcel-' + i, t, row: { facade: 'stone' },
    wall: { heads: 'round', awning: false, building: {} }, e, n: 0, w: t.width_m, h: t.eave_m, d: t.depth_m, base: 0, cos: 1, sin: 0 }));
  const board = { kind: 'fascia', page: 0, uv: [.05, .1, .3, .2], wM: 2, hM: .5 };
  let drawn = 0, checkpoint = 0;
  const materialAt = new Set();
  const result = await F.buildFrontsAsync({ rows: shops, rings: { rings: [{ points: [[80, 0]] }] }, value, fronts: kit.fronts,
    signs: { plans: { get() { drawn++; return { signs: [board] }; } } },
    materials: { get(name) { materialAt.add(drawn); return name === 'sign0' ? {} : materials.get(name); } }
  }, () => { if (drawn === 2 && materialAt.has(2)) checkpoint++; });
  need(String([...materialAt]) === '2,4', 'each cell must finish its meshes before the next cell draws');
  need(checkpoint > 0, 'no paint opportunity between finished cells');
  need(result.census.buildings === 4 && result.cells.length === 2, 'missing shop or cell');
  need(String([...result.renderedKinds.keys()]) === String(shops.map(r => r.id)), 'sign inventory left placement order');
  for (const [i, cell] of result.cells.entries()) {
    const mesh = cell.meshes.find(m => m.userData.part === 'sign0');
    const expected = [shops[i], shops[i + 2]];
    need(cell.e === 50 + 100 * i && !cell.buffers && !cell.fronts, 'cell order changed or scratch buffers retained');
    for (const key of ['ranges', 'signRanges']) {
      const ranges = mesh?.userData[key];
      need(ranges?.length === 2 && ranges.every(({ row, v0, v1 }, j) => row === expected[j] && v0 === j * 4 && v1 === j * 4 + 3),
        `cell ${i}: ${key} no longer matches the two shop signs`);
    }
  }
}

for (const detail of ['full', 'balanced', 'light']) {
  const f = F.buildFronts({ rows, rings, value, detail, fronts: kit.fronts, materials, kerb: F.kerbFinder(city.streets), signs: { plans: new Map() } });
  const camera = new THREE.PerspectiveCamera(62, detail === 'light' ? 390 / 780 : 1280 / 800, 0.1, 4000);
  const cap = F.FRONT_LEVELS[detail].cap;
  const start = f.cells.map(tris);
  let levelled = 0;
  for (const mesh of f.meshes) {
    const { lod } = mesh.userData, count = mesh.geometry.index.count;
    if (!lod) { need(mesh.userData.triangles === count / 3, `${mesh.name}: a mesh with no curve draws its index`); continue; }
    levelled++;
    need(lod.near + lod.plain + lod.far + lod.mid === count, `${mesh.name}: index parts do not sum`);
    need([lod.near, lod.plain, lod.far, lod.mid].every((x) => x % 3 === 0), `${mesh.name}: a level splits a triangle`);
    const range = (level) => { F.setFrontLevel(mesh, level); const { start: s, count: c } = mesh.geometry.drawRange; return [s, s + c]; };
    need(String(range(0)) === String([0, lod.near + lod.plain]), `${mesh.name}: near range`);
    need(String(range(1)) === String([lod.near, count]), `${mesh.name}: mid range`);
    need(String(range(2)) === String([lod.near, count - lod.mid]), `${mesh.name}: far range`);
  }
  need(levelled > 100, `${detail}: only ${levelled} meshes with levels`);
  const all = f.cells.reduce((sum, cell) => sum + tris(cell), 0);
  need(all === f.census.triangles, `${detail}: census ${f.census.triangles}, drawn ${all}`);
  let worst = 0, mostNear = 0;
  for (const [e, n] of CORNERS) {
    camera.position.set(e, 4.8, -n);
    if (SELF_TEST) for (const cell of f.cells) { for (const m of cell.meshes) F.setFrontLevel(m, 0); cell.level = 0; }
    else F.levelFronts(f.cells, camera, detail);
    mostNear = Math.max(mostNear, f.cells.filter((c) => c.level === 0).length);
    for (let yaw = 0; yaw < 360; yaw += 30) {
      camera.rotation.set(0, -yaw * Math.PI / 180, 0); camera.updateMatrixWorld();
      const eye = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let seen = 0;
      for (const cell of f.cells) if (Math.hypot(cell.e - e, cell.n - n) < f.showM) for (const m of cell.meshes) if (eye.intersectsObject(m)) seen += m.userData.triangles;
      worst = Math.max(worst, seen);
    }
  }
  need(mostNear > 0 && mostNear <= cap, `${detail}: ${mostNear} cells near for a cap of ${cap}`);
  need(all < BEFORE[detail].all, `${detail}: ${all} triangles far, ${BEFORE[detail].all} before`);
  need(worst < BEFORE[detail].view, `${detail}: the dearest view draws ${worst}, ${BEFORE[detail].view} before`);
  // slack at the edge, and a full return to the far form
  if (!SELF_TEST) {
    const cell = f.cells[0], { near } = F.FRONT_LEVELS[detail];
    const at = (d) => { camera.position.set(cell.box[2] + d, 4.8, (cell.box[1] + cell.box[3]) / 2); F.levelFronts([cell], camera, detail); return cell.level; };
    need(at(near + 2) === 1 && at(near - 1) === 0 && at(near + 2) === 0 && at(near + 6) === 1, `${detail}: a cell swaps back and forth at its edge`);
    camera.position.set(9000, 4.8, 9000); F.levelFronts(f.cells, camera, detail);
    need(f.cells.every((c, i) => tris(c) === start[i]), `${detail}: a cell did not return to its far form`);
  }
  if (!SELF_TEST) console.log(`${detail}: ${all} triangles far (${BEFORE[detail].all} before), ${f.census.nearTriangles} were every cell near; dearest view ${worst} (${BEFORE[detail].view} before); at most ${mostNear} cells near`);
}
if (SELF_TEST) {
  const capped = fails.find((x) => /cells near for a cap/.test(x)), dear = fails.find((x) => /dearest view/.test(x));
  if (capped) console.log(`  fires: no cap: ${capped}`);
  if (dear) console.log(`  fires: all near: ${dear}`);
  if (!capped || !dear) console.error('FAIL: self-test: fronts all left near were not caught both ways');
  process.exit(capped && dear ? 0 : 1);
}
if (fails.length) { for (const x of fails.slice(0, 20)) console.error('FAIL ' + x); console.error(`front levels 1871: FAIL (${fails.length})`); process.exit(1); }
console.log('front levels 1871: PASS');
