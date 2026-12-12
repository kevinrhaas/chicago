#!/usr/bin/env node
/**
 * Every 1871 dock and bridge deck is solid seen from below (T-4154).
 *
 * The owner, 2026-12-11, 1871 at the end of LaSalle Street on the north bank: "when walking under
 * past this dock area i could see through it but over it it looks solid, none of the docks or
 * surfaces you can look under like that should behave like that". city_1871_emit.py lays each
 * quay bay, each bridge deck and each bridge tender's floor as ONE face wound to face up (the
 * `1871_plank` material, layers quays / bridges / bridge_tender of bridges.glb). From the bank
 * beside a quay, the working ground under it or a boat under a bridge, the eye stood below the
 * face, the face was culled, and the sky and the town showed through the dock. city-context.js
 * now draws the infrastructure's plank floors from both sides (PLANK_FLOOR_SIDE): no triangle or
 * byte is added, and the boards' underside is lit from below over the framing.
 *
 * This holds:
 *   wired   city-context.js exports PLANK_FLOOR_SIDE = THREE.DoubleSide and its plank-floor
 *           branch (every non-decal, depth-writing `_plank` batch) sets material.side to it;
 *   data    every walk deck in data/context/1871.json (529 quays, 22 bridges) has its floor in
 *           an infrastructure GLB, in a `_plank` material on a layer that is not a street decal
 *           (STREET_DECAL_ORDER), so that branch is the one that draws it;
 *   floors  every up-facing face of the quays / bridges / bridge_tender layers is in a `_plank`
 *           material (a floor laid in another material would come back one-sided).
 * And the Illinois Central's trestle over the lake (the owner, the same afternoon, off Madison
 * Street: "i could not walk out on the rail tracks"; he went down among its caps and piles):
 *   trestle railway-decks.js lays every trestle run as walk decks a tie long across the track at
 *           the ties' tops (each 2 m along every trestle of data/railway/1871.json is on one, at
 *           its bed height or a hand over it), main.js hands them to the walker, and railway.js
 *           draws the ties from both sides (a tie is its top and two faces: from under the
 *           trestle every one was culled).
 * The other years' docks, piers and bridges (1812's fort wharf; 1835's Dearborn drawbridge, the
 * North Branch, slough and raft bridges and both piers) are closed solids in their GLBs, and their
 * scenes were audited in the browser for the ticket: no deck open below.
 *
 *   node tools/test_decks_solid_below.mjs [--self-test]
 *
 * --self-test re-runs the checks with the side line taken out of the branch, the export set to
 * FrontSide, and one quay's floor moved to a timber material, and requires each to fail.
 * Exit 0 pass, 1 fail, 2 drift.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { registerHooks } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SELF_TEST = process.argv.includes('--self-test');
const FLOOR_LAYERS = new Set(['quays', 'bridges', 'bridge_tender']);

function drift(what) {
  console.error(`DRIFT — ${what}; fix this test against the source, do NOT weaken it`);
  process.exit(2);
}

/** A GLB's json and binary chunk. */
function readGlb(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) drift(`${file} is not a GLB`);
  const jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bl = b.readUInt32LE(20 + jl), bin = b.subarray(28 + jl, 28 + jl + bl);
  return { json, bin };
}

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function accessor({ json, bin }, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView];
  if (v.extensions || (json.extensionsUsed ?? []).includes('EXT_meshopt_compression')) drift('the 1871 infrastructure GLBs are compressed now');
  const n = COMPONENTS[a.type], off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType];
  if (!size) drift(`accessor component type ${a.componentType}`);
  const stride = v.byteStride ?? size * n, out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
    const at = off + k * stride + c * size;
    out[k * n + c] = a.componentType === 5126 ? bin.readFloatLE(at) : a.componentType === 5125 ? bin.readUInt32LE(at)
      : a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at);
  }
  return out;
}

/** Up-facing triangles of every primitive: { layer, material, y, cx, cn } (centroid in e/n). */
function floorsOf(file) {
  const glb = readGlb(file), out = [];
  for (const node of glb.json.nodes) {
    if (node.mesh == null) continue;
    if (node.matrix || node.translation || node.rotation || node.scale) drift(`${file}: a node is transformed`);
    const layer = node.extras?.layer ?? 'infrastructure';
    for (const p of glb.json.meshes[node.mesh].primitives) {
      const material = glb.json.materials[p.material]?.name ?? '';
      const P = accessor(glb, p.attributes.POSITION);
      const I = p.indices != null ? accessor(glb, p.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz);
        if (!(L > 1e-9) || ny / L < 0.9) continue;
        out.push({ layer, material, y: (P[a + 1] + P[b + 1] + P[c + 1]) / 3, area: L / 2,
          cx: (P[a] + P[b] + P[c]) / 3, cn: -(P[a + 2] + P[b + 2] + P[c + 2]) / 3 });
      }
    }
  }
  return out;
}

function inside(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
}

function checkWiring(cityContext) {
  const fails = [];
  if (!/export const PLANK_FLOOR_SIDE=THREE\.DoubleSide;/.test(cityContext)) fails.push('wired: city-context.js does not export PLANK_FLOOR_SIDE = THREE.DoubleSide');
  const branch = /if \(!decal && material\.depthWrite!==false && \/_plank\$\/\.test\(material\.name \?\? ''\)\) \{([\s\S]*?)\n {6}\}/.exec(cityContext);
  if (!branch) drift('city-context.js plank-floor branch not found');
  if (!/material\.side=PLANK_FLOOR_SIDE;/.test(branch[1])) fails.push('wired: the plank-floor branch no longer draws the floors from both sides (material.side=PLANK_FLOOR_SIDE)');
  return fails;
}

function checkRailWiring({ main, railway }) {
  const fails = [];
  if (!/if \(railway\.walkDecks\?\.length\) decks\.push\(\.\.\.railway\.walkDecks\);/.test(main)) fails.push('trestle: main.js does not hand the railway\'s walk decks to the walker');
  if (!/out\.walkDecks = decks\.walkDecks;/.test(railway)) fails.push('trestle: railway.js does not publish the decks\' walkDecks');
  if (!/const tieMat = new THREE\.MeshStandardMaterial\(\{[^}]*side: THREE\.DoubleSide[^}]*\}\);/.test(railway)) fails.push('trestle: the ties are no longer drawn from both sides (tieMat side)');
  return fails;
}

/** Each 2 m along every trestle of the 1871 railway lies on a walk deck at the ties' height. */
async function checkTrestles(rail, build) {
  const fails = [];
  const tracks = rail.tracks.filter((t) => (t.deck ?? []).some((d) => d.kind !== 'bridge'));
  if (!tracks.length) drift('no trestle in data/railway/1871.json');
  const paths = tracks.map((t) => {
    const pts = t.centreline_local_m, bed = t.bed_m;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const length = cum.at(-1);
    return { length, at: (s) => {
      s = Math.max(0, Math.min(length, s));
      let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
      const seg = Math.max(cum[i] - cum[i - 1], 1e-9), f = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
      const [a, b] = [pts[i - 1], pts[i]];
      const y = Array.isArray(bed) && bed.length === pts.length ? bed[i - 1] * (1 - f) + bed[i] * f : 3.25;
      return { e: a[0] + (b[0] - a[0]) * f, n: a[1] + (b[1] - a[1]) * f, te: (b[0] - a[0]) / seg, tn: (b[1] - a[1]) / seg, y };
    } };
  });
  const built = build({ tracks, paths, spec: rail, terrain: { surfaceHeight: () => -2 }, maps: new Map() });
  const walk = built.walkDecks ?? [];
  built.dispose?.();
  if (!walk.length) return { fails: ['trestle: railway-decks.js lays no walk decks on the trestles'], checked: 0, pieces: 0 };
  const cells = new Map();
  for (const d of walk) for (const [e, n] of d.pts) {
    const k = `${Math.floor(e / 16)},${Math.floor(n / 16)}`;
    if (!cells.has(k)) cells.set(k, new Set());
    cells.get(k).add(d);
  }
  let checked = 0, missed = 0, first = null;
  tracks.forEach((t, i) => {
    const p = paths[i];
    for (const d of t.deck) {
      if (d.kind === 'bridge') continue;
      for (let s = Math.max(0, d.from_s) + 0.5; s < Math.min(p.length, d.to_s) - 0.5; s += 2) {
        const a = p.at(s); checked++;
        const near = new Set();
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const x of cells.get(`${Math.floor(a.e / 16) + di},${Math.floor(a.n / 16) + dj}`) ?? []) near.add(x);
        const on = [...near].find((w) => inside(a.e, a.n, w.pts));
        const y = on ? (on.heightAt ? on.heightAt(a.e, a.n) : on.y) : null;
        if (!on || !(y >= a.y - 0.01 && y <= a.y + 0.3)) { missed++; first ??= `${t.id} s ${s.toFixed(0)} (${a.e.toFixed(1)}, ${a.n.toFixed(1)}): ${on ? `floor at ${y.toFixed(2)}, bed ${a.y.toFixed(2)}` : 'no walk deck'}`; }
      }
    }
  });
  if (missed) fails.push(`trestle: ${missed} of ${checked} points along the trestles not on a walk deck at the ties' height, first ${first}`);
  return { fails, checked, pieces: walk.length };
}

function checkData(doc, floors, decalLayers) {
  const fails = [];
  const decks = doc.walk_decks ?? [];
  if (decks.length < 500) drift(`only ${decks.length} walk decks in data/context/1871.json`);
  // file the floors by 8 m cells
  const cells = new Map(), key = (i, j) => `${i},${j}`;
  for (const f of floors) {
    const k = key(Math.floor(f.cx / 8), Math.floor(f.cn / 8));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(f);
  }
  let found = 0;
  for (const d of decks) {
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [e, n] of d.pts) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    const mine = [];
    for (let i = Math.floor(e0 / 8); i <= Math.floor(e1 / 8); i++) for (let j = Math.floor(n0 / 8); j <= Math.floor(n1 / 8); j++)
      for (const f of cells.get(key(i, j)) ?? []) if (Math.abs(f.y - d.y) < 0.006 && inside(f.cx, f.cn, d.pts)) mine.push(f);
    if (!mine.length) { fails.push(`data: ${d.id} (${d.kind}) has no floor in the infrastructure GLBs at y ${d.y}`); continue; }
    found++;
    // the deck's floor: the faces in its plane drawn by the plank-floor branch must cover it
    // (other timber in the same plane, a stringer's or a tender's, is not the floor)
    let deckArea = 0;
    for (let i = 0, j = d.pts.length - 1; i < d.pts.length; j = i++) deckArea += (d.pts[j][0] + d.pts[i][0]) * (d.pts[j][1] - d.pts[i][1]) / 2;
    deckArea = Math.abs(deckArea);
    const twoSided = mine.filter((f) => /_plank$/.test(f.material) && !decalLayers.has(f.layer)).reduce((s, f) => s + f.area, 0);
    if (twoSided < 0.9 * deckArea) {
      const other = mine.find((f) => !/_plank$/.test(f.material) || decalLayers.has(f.layer));
      fails.push(`data: ${d.id} (${d.kind}) floor: ${(100 * twoSided / deckArea).toFixed(0)}% of its ${deckArea.toFixed(0)} m² drawn from both sides`
        + (other ? ` (the rest ${other.material} on layer ${other.layer})` : ''));
    }
  }
  for (const f of floors) {
    if (FLOOR_LAYERS.has(f.layer) && !/_plank$/.test(f.material) && Math.abs(f.y - (doc.surface_heights_m?.quay ?? 3.32)) < 0.006) {
      fails.push(`floors: a ${f.layer} floor at (${f.cx.toFixed(1)}, ${f.cn.toFixed(1)}) is laid in ${f.material}, which is drawn one-sided`);
      break;
    }
  }
  return { fails, found, decks: decks.length };
}

const cityContext = readFileSync(join(ROOT, 'renderers/web/js/city-context.js'), 'utf8');
const surfaces = readFileSync(join(ROOT, 'renderers/web/js/street-surfaces-1871.js'), 'utf8');
const decalMatch = /export const STREET_DECAL_ORDER = Object\.freeze\(\{([^}]*)\}\);/.exec(surfaces);
if (!decalMatch) drift('street-surfaces-1871.js STREET_DECAL_ORDER not found');
const decalLayers = new Set([...decalMatch[1].matchAll(/([a-z_]+):/g)].map((m) => m[1]));
const doc = JSON.parse(readFileSync(join(ROOT, 'data/context/1871.json'), 'utf8'));
const glbs = (doc.infrastructure_glbs ?? []).map((p) => join(ROOT, 'data', p));
if (!glbs.length) drift('data/context/1871.json names no infrastructure_glbs');
const floors = glbs.flatMap(floorsOf);
const mainJs = readFileSync(join(ROOT, 'renderers/web/js/main.js'), 'utf8');
const railwayJs = readFileSync(join(ROOT, 'renderers/web/js/railway.js'), 'utf8');
const rail = JSON.parse(readFileSync(join(ROOT, 'data/railway/1871.json'), 'utf8'));
const engine = join(ROOT, 'renderers/web/vendor/three-0.185.1');
registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: pathToFileURL(join(engine, 'three.module.js')).href, shortCircuit: true };
  return next(spec, ctx);
} });
const { buildDecks } = await import(pathToFileURL(join(ROOT, 'renderers/web/js/railway-decks.js')).href);

if (SELF_TEST) {
  const breaks = [
    ['the side line taken out of the plank-floor branch', () => checkWiring(cityContext.replace('material.side=PLANK_FLOOR_SIDE;', ''))],
    ['PLANK_FLOOR_SIDE set to FrontSide', () => checkWiring(cityContext.replace('PLANK_FLOOR_SIDE=THREE.DoubleSide', 'PLANK_FLOOR_SIDE=THREE.FrontSide'))],
    ['one quay floor laid in timber', () => {
      const q = doc.walk_decks.find((d) => d.kind === 'quay');
      const moved = floors.map((f) => (Math.abs(f.y - q.y) < 0.006 && inside(f.cx, f.cn, q.pts) ? { ...f, material: '1871_timber' } : f));
      return checkData(doc, moved, decalLayers).fails;
    }],
    ['the quays made a street decal layer', () => checkData(doc, floors, new Set([...decalLayers, 'quays'])).fails],
    ['the railway\'s walk decks not handed to the walker', () => checkRailWiring({ main: mainJs.replace('decks.push(...railway.walkDecks)', 'void 0'), railway: railwayJs })],
    ['the ties one-sided again', () => checkRailWiring({ main: mainJs, railway: railwayJs.replace(/(const tieMat = new THREE\.MeshStandardMaterial\(\{[^}]*), side: THREE\.DoubleSide/, '$1') })],
    ['no walk decks laid on the trestles', async () => (await checkTrestles(rail, (o) => ({ ...buildDecks(o), walkDecks: [] }))).fails],
    ['the trestle floor laid a metre low', async () => (await checkTrestles(rail, (o) => { const b = buildDecks(o); return { ...b, walkDecks: b.walkDecks.map((w) => ({ ...w, heightAt: (e, n) => w.heightAt(e, n) - 1 })) }; })).fails],
  ];
  let ok = true;
  for (const [what, run] of breaks) {
    const fails = await run();
    if (fails.length) console.log(`  fires: ${what} — ${fails[0]}`);
    else { console.error(`FAIL — self-test: ${what} did not fail the check`); ok = false; }
  }
  if (!ok) process.exit(1);
  console.log('PASS — test_decks_solid_below self-test: every break fires');
  process.exit(0);
}

const fails = [...checkWiring(cityContext), ...checkRailWiring({ main: mainJs, railway: railwayJs })];
const data = checkData(doc, floors, decalLayers);
fails.push(...data.fails);
console.log(`  ${data.found}/${data.decks} walk decks found in ${glbs.length} infrastructure GLBs (${floors.length} up-facing faces)`);
const tr = await checkTrestles(rail, buildDecks);
fails.push(...tr.fails);
console.log(`  trestles: ${tr.checked} points along them, ${tr.pieces} walk-deck pieces`);
if (fails.length) {
  for (const f of fails.slice(0, 12)) console.error(`FAIL — ${f}`);
  if (fails.length > 12) console.error(`  … and ${fails.length - 12} more`);
  process.exit(1);
}
console.log('PASS — test_decks_solid_below: every 1871 dock and bridge deck is drawn from both sides, and the trestles are walked on their ties');
