/**
 * plants_export.mjs: the ground plants of a year, packed beside a finished export and joined to it (T-4699).
 *
 *   node export_tiles.mjs --year 1835 --out <dir>                 the year itself, as always
 *   node export_tiles.mjs --year 1835 --out <dir> --plants 5      its plants: five minutes' worth
 *
 * A year of plants takes the page most of an hour, so each run packs tiles for so many minutes, says how
 * many are left (exit 3), and the next one goes on from there. What is packed waits in <dir>.plants. The
 * run that finishes joins it to the export: plants/<tile>.bin, the shared shapes as prototypes, their
 * materials, and in the manifest what the web dealt in each tile, kind by kind. The packed files belong to
 * one state of the web's own files; when that or the packing changes, they are packed again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const CODE = ['plants_year.js', 'plants_pack.js', 'flora_corridor.js'];
/** What plants_year.js takes from tile_capture.js. Only these are in the stamp, or any change to the exporter would cost an hour of packing. */
const SHARED = ['writeGlb', 'materialPort', 'encodePng', 'swatches', 'materialFile'];
function sharedCode(here) {
  const text = fs.readFileSync(path.join(here, 'tile_capture.js'), 'utf8');
  return SHARED.map((name) => { const at = text.search(new RegExp(`^(export )?(async )?function ${name}\\(`, 'm')), end = text.indexOf('\n}\n', at); if (at < 0 || end < 0) throw new Error(`tile_capture.js has no ${name}`); return text.slice(at, end); }).join('\n');
}
const folder = (out) => `${out}.plants`;
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const writeWhole = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.part`, data); fs.renameSync(`${f}.part`, f); };

/** What the plants are made from: every file of the web the export read, and the code that packs. */
export function stampOf(here, manifest) {
  const code = [...CODE.map((f) => ({ path: f, sha256: sha256(fs.readFileSync(path.join(here, f))) })), { path: `tile_capture.js (${SHARED.join(', ')})`, sha256: sha256(sharedCode(here)) }];
  return { web: manifest.source.inputs_digest, code, digest: sha256([manifest.source.inputs_digest, ...code.map((c) => `${c.sha256}  ${c.path}`)].join('\n')) };
}

/** One run: the shapes first, then tile after tile until the time is up. `take(name, bytes)` keeps a file the page hands over. */
export function packer({ here, out, manifest, minutes, only = null }) {
  const dir = folder(out), stamp = stampOf(here, manifest), was = readJson(path.join(dir, 'stamp.json'));
  if (was?.digest !== stamp.digest) { fs.rmSync(dir, { recursive: true, force: true }); writeWhole(path.join(dir, 'stamp.json'), JSON.stringify(stamp)); }
  const { i0, i1, j0, j1 } = manifest.grid, tiles = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!only || only.has(`e${i}_n${j}`)) tiles.push([i, j]);
  const told = (i, j) => path.join(dir, 'tiles', `e${i}_n${j}.json`), left = () => tiles.filter(([i, j]) => !fs.existsSync(told(i, j)));
  return {
    left, take: (name, bytes) => writeWhole(path.join(dir, name), bytes),
    async run(page, say) {
      const until = Date.now() + minutes * 60_000, shapesFile = path.join(dir, 'shapes.json'); let shapes = readJson(shapesFile);
      await page.evaluate(async (held) => { window.__plants = await (await import('/__tiles/plants_year.js')).open(window.__chicago4d, held); }, shapes);
      const keep = async () => { const now = await page.evaluate(() => window.__plants.told()); if (now.shapes.length !== shapes?.shapes.length) writeWhole(shapesFile, JSON.stringify(shapes = now)); };
      // Shapes from a quarter of the tiles, spread over the year; a plant of a kind they never met gets shapes when its tile is packed.
      if (!shapes) { const some = tiles.length < 9 ? tiles : tiles.filter(([i, j]) => (((i + 2 * j) % 4) + 4) % 4 === 0), t = Date.now(), got = await page.evaluate((s) => window.__plants.sample(s), some); await keep(); say(`${shapes.shapes.length} shared shapes from ${some.length} tiles, ${got.proved} plants held against the page's own drawing (${got.at_an_edge} differ at an edge of the ground, ${got.drawn_otherwise} elsewhere), ${Math.round((Date.now() - t) / 1000)} s`); }
      if (!fs.existsSync(path.join(dir, 'sward.json'))) writeWhole(path.join(dir, 'sward.json'), JSON.stringify(await page.evaluate(() => window.__plants.sward())));
      for (const [i, j] of left()) {
        if (Date.now() > until) break;
        const t = Date.now(), r = await page.evaluate(([x, y]) => window.__plants.pack(x, y), [i, j]); await keep();
        writeWhole(told(i, j), JSON.stringify(r)); if (r.plants) say(`e${i}_n${j}: ${Object.values(r.plants).reduce((x, y) => x + y, 0)} plants, ${r.bytes} bytes, ${Math.round((Date.now() - t) / 100) / 10} s`);
      }
      return left().length;
    },
  };
}

/** Puts finished plants into an export's manifest, and their files beside its own. Returns what it did, or why nothing. */
export function join(here, out, payloadDigest) {
  const dir = folder(out), file = path.join(out, 'MANIFEST.json'), m = readJson(file), stamp = m && stampOf(here, m);
  if (!fs.existsSync(dir)) return null;
  if (readJson(path.join(dir, 'stamp.json'))?.digest !== stamp.digest) return { joined: false, why: 'the web or the packing has changed since they were packed: run --plants again' };
  const { shapes, materials } = readJson(path.join(dir, 'shapes.json')) ?? { shapes: [] }, tiles = {}, count = {}, sizes = {}, { i0, i1, j0, j1 } = m.grid; let missing = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = `e${i}_n${j}`, t = readJson(path.join(dir, 'tiles', `${key}.json`)); if (!t) { if (!m.partial || m.tiles[key]) missing++; } else if (t.plants) { const { standing, sizes: own, ...rest } = t; tiles[key] = rest; for (const [k, n] of Object.entries(standing)) { count[k] = (count[k] ?? 0) + n; sizes[k] = own[k].map((x, c) => x + (sizes[k]?.[c] ?? 0)); } } }
  if (missing) return { joined: false, why: `${missing} tiles are not packed yet` };
  const sum = (k) => Object.values(tiles).reduce((n, t) => n + t[k], 0), proved = sum('proved'), odd = sum('drawn_otherwise'), edge = sum('at_an_edge');
  if (odd > Math.max(5, 0.01 * proved)) return { joined: false, why: `the page draws ${odd} of the ${proved} plants compared otherwise than it deals them` };
  const sward = readJson(path.join(dir, 'sward.json')), used = shapes.filter((s) => count[s.id]), mats = new Set(used.flatMap((s) => s.materials)), names = [...Object.keys(tiles).map((k) => `plants/${k}.bin`), ...used.map((s) => `prototypes/${s.id}.glb`), ...[...mats].map((x) => `materials/${x}.glb`), ...(sward ? [sward.file] : [])];
  const files = new Map(m.files.filter((f) => !m.plants || !m.plants.files.includes(f.path)).map((f) => [f.path, f])), own = []; let wrote = 0;
  for (const name of names) {
    if (files.has(name)) continue;   // a material the year already has
    const b = fs.readFileSync(path.join(dir, name)), e = { path: name, bytes: b.length, sha256: sha256(b) }, to = path.join(out, name); files.set(name, e); own.push(name);
    if (!fs.existsSync(to) || fs.statSync(to).size !== e.bytes || sha256(fs.readFileSync(to)) !== e.sha256) { writeWhole(to, b); wrote++; }
  }
  for (const f of m.plants?.files ?? []) if (!files.has(f)) fs.rmSync(path.join(out, f), { force: true });
  for (const id of m.plants?.shapes.map((s) => s.id) ?? []) delete m.prototypes[id]; for (const id of m.plants?.materials ?? []) delete m.materials[id];
  const mine = [...mats].filter((x) => own.includes(`materials/${x}.glb`)).sort(); for (const x of mine) m.materials[x] = materials[x];
  for (const s of used) m.prototypes[s.id] = { kind: s.kind, instances: count[s.id], gone_beyond_m: s.gone_m, casts_shadow: false, materials: s.materials, levels: s.levels };
  m.files = [...files.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)); m.payload_digest = payloadDigest(m.files);
  Object.assign(m.totals, { prototypes: Object.keys(m.prototypes).length, materials: Object.keys(m.materials).length, bytes: m.files.reduce((n, f) => n + f.bytes, 0) });
  // What a corner's full alpha says of the light it sends on: flora_corridor.js `glows`, read from the file the stamp names.
  const glow_most = Number(/^export const GLOW_MOST = ([\d.]+);/m.exec(fs.readFileSync(path.join(here, 'flora_corridor.js'), 'utf8'))[1]);
  m.plants = { stamp, glow_most, sward, files: own.sort(), materials: mine, shapes: used.map((s) => ({ id: s.id, set: s.set, kin: s.kin, gone_m: s.gone_m, clear_m: s.clear_m, fades_m: s.fades_m, ends_m: s.ends_m, size: sizes[s.id].map((x) => Math.round(x / count[s.id] * 1000) / 1000) })).sort((a, b) => (a.id < b.id ? -1 : 1)), tiles };
  writeWhole(file, JSON.stringify(m, null, 1) + '\n');
  return { joined: true, tiles: Object.keys(tiles).length, plants: Object.values(count).reduce((x, y) => x + y, 0), shapes: used.length, compared: proved, drawn_otherwise: odd, at_an_edge: edge, bytes: Object.values(tiles).reduce((n, t) => n + t.bytes, 0), wrote, payload_digest: m.payload_digest };
}
