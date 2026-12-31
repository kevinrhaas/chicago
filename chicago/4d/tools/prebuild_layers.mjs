#!/usr/bin/env node
/**
 * prebuild_layers.mjs — T-2676, the first piece of T-2560 ("ship the town
 * prebuilt"). Runs the page's OWN layer builder in Node, against the same data
 * and terrain.js's own Heightfield, and writes the finished buffers with a hash
 * of every input they were built from, so a phone can one day upload the town
 * instead of building it at every boot.
 *
 *   node tools/prebuild_layers.mjs [--out DIR] [--build ID] [--gzip] [--json]
 *       Build every scene that draws frontage (1835 today) into
 *       DIR/<year>/frontage.{bin,json}. DIR defaults to a temp dir.
 *       `tools/publish.sh` runs it into site/4d/data/prebuilt/ with --build set
 *       to the stamp it writes into the page, and the page uploads the buffers
 *       instead of building them when that stamp and the records it read match
 *       (T-2677; frontage.js § THE TOWN'S TIMBER, PREBUILT).
 *   node tools/prebuild_layers.mjs --check DIR
 *       Refuse a stale prebuild: re-hash the inputs DIR's index names and the
 *       inputs the builder reads now, and exit 1 if either moved.
 *   node tools/prebuild_layers.mjs --self-test
 *       The check.sh gate: two builds are byte-identical, the page's own
 *       createFrontage REPLAYING the prebuild yields the build's meshes, census,
 *       walks, decks, keep-outs and pick spans, a replay over other records is
 *       refused, --check accepts the fresh build, and --check refuses one whose
 *       inputs hash no longer matches.
 *   node tools/prebuild_layers.mjs --parity [--root DIR] [--json]
 *       The acceptance: boot the live page in Chromium (source tree by default,
 *       or a published root), read every frontage buffer it built and compare
 *       its sha256 with the Node build's, attribute by attribute.
 *   … --layer ground (or --layer frontage,ground) — T-2692, piece 1 of T-2678
 *       The same four modes for the GROUND: the epoch's ground GLB loaded,
 *       conformed, tiled and cut into spatial-batch pieces by terrain.js's and
 *       spatial-batch.js's own functions, into DIR/<year>/ground.{bin,json}. The
 *       self-test batches the file's pieces and holds every tile to the page's
 *       own spatialBatch of it; --parity reads the live page's ground tiles.
 *       Default is frontage alone; publish.sh asks for both since T-2693, when
 *       the page began uploading the ground in its GLB's place (terrain.js §
 *       THE GROUND, PREBUILT), and check_published.mjs holds both current.
 *   … --layer base,streets — T-2703, the first piece of T-2694
 *       The same four modes for the DISTANT BASE (terrain.js's protected grid
 *       over frontage's own crossing footprints) and the STREETS' surfaces at
 *       both ridge layouts, each cut into spatial-batch pieces, into
 *       DIR/<year>/{base,streets}.{bin,json}; --parity reads the live page at
 *       `light` and at `full`. The base is uploaded since T-2709 (terrain.js §
 *       THE DISTANT BASE, PREBUILT; publish.sh asks for it), and the streets since
 *       T-2710, with ONE BUFFER PER LAYOUT (streets.{light,full}.bin) so a visitor
 *       fetches only the one their detail draws (streets.js § THE STREETS, PREBUILT).
 *   … --layer yards — T-2704, piece 2 of T-2694
 *       The same four modes for the YARDS: the enclosure records laid by
 *       enclosures.js's and yards.js's own createEnclosures and
 *       createFencedGround, and each of the five surfaces' pieces as
 *       spatial-batch.js cut them, into DIR/<year>/yards.{bin,json}. The
 *       self-test batches the file's pieces and holds every surface to the
 *       layer's own batch of it; --parity reads the live page's yard surfaces.
 *       publish.sh asks for them since T-2711, when the page began uploading
 *       them in place of laying them (yards.js § THE YARDS, PREBUILT), and
 *       check_published.mjs holds them current.
 *
 * WHAT IS AND IS NOT IN THE FILE. Every mesh the layer builds from its records:
 * the town's timber and each chunk (a block face's walk, crossing and fence).
 * Two meshes stay with the page, because neither is the expensive part and
 * neither can be made here: the far walk tops (`createFarWalkTops`, a copy of
 * the upward faces above, re-indexed as the visitor moves) and the lettering,
 * whose texture is drawn on a canvas. Materials and the relief grain are the
 * page's too; this file carries geometry and the census.
 *
 * THE TERRAIN. `createFrontage` asks its terrain three things: `surfaceHeight`,
 * `isWater` and `protectGroundUnder`. In the page those are one-liners over the
 * scene's Heightfield (terrain.js), and here they are the same one-liners over
 * the same class adopting the same heightfield. A scene with an apron field or
 * 1904's context coast is refused, not approximated: no scene that draws
 * frontage has one, and the parity read is what would catch the day that moves.
 */
import { COMPACT_GEOMETRY_FILES, compactGeometry } from './compact_published_geometry.mjs';
import { register } from 'node:module';
import { MessageChannel } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const WEB = path.join(ROOT, 'renderers/web');
const THREE_DIR = path.join(WEB, 'vendor/three-0.185.1');
/** 2 since T-2677: the tape, pick spans, walk-top ranges, spheres and build.
 *  3 since T-2687: each mesh's position, uniform scale and quantization.
 *  4 since T-2689: the colour lane's confidence. 5 since T-2700: a boxed
 *  mesh's pieces. The page's PREBUILT_FORMAT (frontage.js) is the same number. */
const FORMAT = 5;
/** Built by the page for itself, never carried in the file (see the header). */
const PAGE_ONLY = new Set(['frontage-far-walk-tops', 'frontage-lettering']);

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const flag = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

/* -------------------------------------------------------------------------- */
/* the page's modules, loaded in Node                                          */
/* -------------------------------------------------------------------------- */

// The import map's two entries, as a resolve hook; the load hook reports every
// module file the build touched, so the input hash covers the code as well as
// the data.
const HOOKS = `
let port, three, addons;
export function initialize(data) { port = data.port; three = data.three; addons = data.addons; }
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: three, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: addons + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.startsWith('file:')) port.postMessage(url);
  return next(url, ctx);
}`;
const modulesRead = new Set();
const dataRead = new Set();
let loaded = null;

async function pageModules() {
  if (loaded) return loaded;
  const { port1, port2 } = new MessageChannel();
  port1.on('message', (url) => modulesRead.add(fileURLToPath(url)));
  port1.unref();
  register('data:text/javascript,' + encodeURIComponent(HOOKS), {
    data: { port: port2, three: pathToFileURL(path.join(THREE_DIR, 'three.module.js')).href,
      addons: pathToFileURL(THREE_DIR).href + '/addons/' },
    transferList: [port2],
  });
  // What the page's modules reach for while building: the document's location
  // (scene-loader.js resolveBases), a canvas that answers no context (the
  // lettering declines to draw, as it does on a page with no 2D context) and
  // fetch over file: URLs, which Node's own fetch refuses.
  globalThis.window ??= { location: new URL(pathToFileURL(path.join(WEB, 'index.html')).href) };
  globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
  const netFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url));
    if (u.protocol !== 'file:') return netFetch(url, init);
    const file = fileURLToPath(u);
    if (!fs.existsSync(file)) return new Response(null, { status: 404, statusText: 'Not Found' });
    dataRead.add(file);
    return new Response(fs.readFileSync(file), { status: 200 });
  };
  const { Heightfield, loadGlbMesh, conformGroundToField, splitGroundForDepth, tileGround, groundTileGrid, groundTiling,
    distantBaseGeometry, footprintsKey, prebuiltPieceSpans } = await import(pathToFileURL(path.join(WEB, 'js/terrain.js')).href);
  const { streetSurfaces, streetLayoutOf } = await import(pathToFileURL(path.join(WEB, 'js/streets.js')).href);
  const { createFrontage } = await import(pathToFileURL(path.join(WEB, 'js/frontage.js')).href);
  const { spatialPieces, spatialBatch, batchPieces } =
    await import(pathToFileURL(path.join(WEB, 'js/spatial-batch.js')).href);
  loaded = { Heightfield, createFrontage, loadGlbMesh, conformGroundToField, splitGroundForDepth, tileGround, groundTileGrid,
    groundTiling, distantBaseGeometry, footprintsKey, prebuiltPieceSpans, streetSurfaces, streetLayoutOf, spatialPieces, spatialBatch, batchPieces };
  return loaded;
}

/** A tick for the loader thread's last module reports to arrive. */
const drain = () => new Promise((resolve) => setTimeout(resolve, 50));

/* -------------------------------------------------------------------------- */
/* building                                                                    */
/* -------------------------------------------------------------------------- */

export function frontageScenes() {
  const dir = path.join(ROOT, 'data/scenes');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((s) => Array.isArray(s.layers) && s.layers.includes('frontage'));
}

const sceneYear = (scene) => String(scene.scene_id ?? scene.id ?? scene.year);

async function sceneTerrain(scene, Heightfield, fieldOnly = false) {
  if (scene.terrain_apron) {
    throw new Error(`scene ${sceneYear(scene)} carries an apron field, which this harness does not lay`);
  }
  if (sceneYear(scene) === '1904') throw new Error('1904 samples a context coast this harness does not lay');
  const metaFile = path.join(ROOT, 'data/terrain/epochs', scene.terrain_epoch, 'heightfield.json');
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  const binFile = path.join(path.dirname(metaFile), meta.bin);
  const bin = fs.readFileSync(binFile);
  dataRead.add(metaFile);
  dataRead.add(binFile);
  const hf = new Heightfield().adopt(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  const footprints = [];
  if (fieldOnly) return { hf, meta };
  // terrain.js createTerrain's own three answers, over the same field.
  const SHORE_Y = Number(fs.readFileSync(path.join(WEB, 'js/terrain.js'), 'utf8')
    .match(/^const SHORE_Y = (-?[\d.]+);/m)[1]);
  return {
    footprints,
    terrain: {
      surfaceHeight: (e, n) => hf.sample(e, n),
      isWater: (e, n) => hf.sample(e, n) < SHORE_Y,
      protectGroundUnder: (pts) => { footprints.push(...pts); },
      // What createStreets asks besides (T-2703): terrain.js's own two answers.
      inBounds: (e, n) => hf.contains(e, n),
      grid: { cellM: hf.cellM, originE: hf.originE, originN: hf.originN },
    },
  };
}

/** The hash a prebuild is current against: every file the build read, by path. */
function inputsOf(files, publishedGeometry = false) {
  let compacted = false;
  const list = [...files].map((f) => path.resolve(f)).filter((f) => f.startsWith(ROOT + path.sep))
    .sort().map((f) => {
      const input = rel(f);
      const bytes = fs.readFileSync(f);
      if (!publishedGeometry || !COMPACT_GEOMETRY_FILES.test(input)) return { path: input, sha256: sha(bytes) };
      compacted = true;
      return { path: input, sha256: sha(compactGeometry(bytes.toString('utf8'), input)) };
    });
  return { sha256: sha(list.map((f) => `${f.path} ${f.sha256}\n`).join('')), files: list,
    ...(compacted ? { published_geometry: true } : {}) };
}

/** A geometry's arrays, as the page holds them: name, typed-array kind, bytes. */
function geometryBuffers(g) {
  const attributes = Object.entries(g.attributes).map(([name, a]) => ({
    name, type: a.array.constructor.name, itemSize: a.itemSize, normalized: !!a.normalized,
    bytes: new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength),
  }));
  const index = g.index ? { type: g.index.array.constructor.name,
    bytes: new Uint8Array(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength) } : null;
  return { attributes, index };
}

/** Each mesh's arrays, as the page holds them: name, typed-array kind, bytes. */
export function meshBuffers(group) {
  const meshes = [];
  for (const mesh of group.children) {
    if (!mesh.isMesh || PAGE_ONLY.has(mesh.name)) continue;
    const g = mesh.geometry;
    const { attributes, index } = geometryBuffers(g);
    const s = g.boundingSphere;
    // A quantized mesh's positions mean nothing without its box (T-2687): the
    // centre is the mesh's position and the half-extent its uniform scale.
    meshes.push({ name: mesh.name, userData: { ...mesh.userData }, castShadow: mesh.castShadow,
      receiveShadow: mesh.receiveShadow, renderOrder: mesh.renderOrder, attributes, index,
      bounding_sphere: s ? { center: s.center.toArray(), radius: s.radius } : null,
      position: mesh.position.toArray(), scale: mesh.scale.x,
      position_quantized: g.userData.positionQuantized ?? null,
      // A boxed mesh's pieces (T-2700): each vertex's lane names a row of these.
      position_boxes: g.userData.positionBoxes ?? null,
      // The colour's fourth lane is the confidence (T-2689, compact-streams.js).
      confidence_lane: g.userData.confidenceLane ?? null });
  }
  return meshes;
}

export async function buildFrontage(scene, prebuilt = null) {
  const { Heightfield, createFrontage } = await pageModules();
  dataRead.clear();
  const { terrain, footprints } = await sceneTerrain(scene, Heightfield);
  const problems = [];
  const started = performance.now();
  const layer = await createFrontage({ dataBase: pathToFileURL(path.join(ROOT, 'data') + '/'),
    terrain, problems, record: !prebuilt, prebuilt });
  const ms = performance.now() - started;
  await drain();
  // The relief grain is a material's maps and loads from images; a Node build
  // has neither, and the geometry does not depend on it.
  const kept = problems.filter((p) => !/^frontage: .*(map|relief|grain|ktx2|Image)/i.test(p));
  if (kept.length) throw new Error(`frontage ${sceneYear(scene)}: ${kept.join('; ')}`);
  const meshes = meshBuffers(layer.group);
  if (layer.prebuild) {
    const { tape, spans, walkTopRanges } = layer.prebuild;
    // The tape travels as JSON, so it must come back exactly as it went.
    assert.deepStrictEqual(JSON.parse(JSON.stringify(tape)), tape, 'the tape does not survive JSON');
    assert.equal(walkTopRanges.length, meshes.length, 'one walk-top range list per mesh');
    meshes.forEach((m, i) => { m.walk_top_ranges = walkTopRanges[i]; });
    return { meshes, census: { ...layer.census }, footprints, ms, tape, spans, layer };
  }
  return { meshes, census: { ...layer.census }, footprints, ms, layer };
}

/** One buffer laid array by array, each 4-byte aligned: `place` says where. */
function layout() {
  const parts = [];
  let offset = 0;
  return {
    place(bytes) {
      const pad = (4 - (offset % 4)) % 4;
      if (pad) { parts.push(new Uint8Array(pad)); offset += pad; }
      parts.push(bytes);
      const at = offset;
      offset += bytes.byteLength;
      return { offset: at, byteLength: bytes.byteLength, sha256: sha(bytes) };
    },
    bin: () => Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))),
  };
}

/** Lay the meshes into one buffer, each array 4-byte aligned, and its index. */
function pack(year, built, inputs, buildId, gzip = false) {
  const { place, bin: concat } = layout();
  const meshes = built.meshes.map((m) => ({
    name: m.name, userData: m.userData, castShadow: m.castShadow, receiveShadow: m.receiveShadow,
    renderOrder: m.renderOrder,
    attributes: m.attributes.map(({ bytes, ...a }) => ({ ...a, ...place(bytes) })),
    index: m.index ? { type: m.index.type, ...place(m.index.bytes) } : null,
    bounding_sphere: m.bounding_sphere, walk_top_ranges: m.walk_top_ranges,
    position: m.position, scale: m.scale, position_quantized: m.position_quantized, confidence_lane: m.confidence_lane,
    position_boxes: m.position_boxes,
  }));
  const bin = concat();
  const index = {
    layer: 'frontage', year, format: FORMAT, ticket: 'T-2677', build: buildId,
    bin: gzip ? 'frontage.bin.gz' : 'frontage.bin', encoding: gzip ? 'gzip' : null, passes: gzip ? GZIP_PASSES : 0,
    bytes: bin.length, sha256: sha(bin),
    inputs, census: built.census, protect_ground_under: built.footprints.length,
    spans: built.spans, tape: built.tape, meshes,
  };
  return { bin, index };
}

/**
 * `gzip` is how publish.sh writes it: 74.5 MiB raw would take the published tree
 * past validate.py's 320 MiB (it measured 373.7), and both the live site and the
 * dev preview share GitHub Pages' 1 GiB. Gzipped TWICE it is 6.93 MB — one pass
 * is 10.76 MB, because deflate's 32 KB window is far shorter than the runs the
 * timber repeats over — and a server that would have gzipped it again gains
 * nothing more. The page inflates both passes on a pool worker.
 */
const GZIP_PASSES = 2;
const gzipped = (bin) => { let b = bin; for (let i = 0; i < GZIP_PASSES; i += 1) b = zlib.gzipSync(b, { level: 9 }); return b; };

/* -------------------------------------------------------------------------- */
/* the ground (T-2692)                                                         */
/* -------------------------------------------------------------------------- */

/**
 * THE GROUND'S TILES, PARTITIONED — T-2692, the first piece of T-2678. The 1835
 * ground is 222 of the page's 231 spatial-batch calls (587k vertices), and at the
 * phone profile loading, conforming, tiling and partitioning it costs 3.0 s of
 * terrain's 8.8 s (measured 2026-10-16). createTerrain loads the epoch's ground
 * GLB, conforms it to the heightfield, cuts it into ~240 m tiles and hands every
 * tile but the thin remainder to spatialBatchAsync, which cuts it again into 40 m
 * pieces and batches them. Here the same functions — terrain.js's loadGlbMesh,
 * conformGroundToField, tileGround and groundTileGrid, and spatial-batch.js's
 * spatialPieces, the kernel the pool runs — read the same files, and the file
 * carries each tile's PIECES: exactly what the page's BatchedMesh is made of, so
 * a page reading them has only to batch them (`batchPieces`) and upload (T-2693).
 * The thin remainder travels as itself. Materials, shadows and the confidence
 * patch are the page's, as they are for frontage.
 */
const GROUND_FORMAT = 1;
// T-2710: format 2 splits the streets into one buffer per layout (packStreets).
const STREETS_FORMAT = 2;
const LAYERS = { frontage: { format: FORMAT }, ground: { format: GROUND_FORMAT },
  base: { format: 2 }, streets: { format: STREETS_FORMAT } };
const ARRAYS = { Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array };
const THREE_URL = () => pathToFileURL(path.join(THREE_DIR, 'three.module.js')).href;

export async function buildGround(scene) {
  const m = await pageModules();
  dataRead.clear();
  const year = sceneYear(scene);
  const { hf, meta } = await sceneTerrain(scene, m.Heightfield, true);
  const groundPath = meta.glb?.ground;
  if (!groundPath) throw new Error(`ground ${year}: the epoch names no ground GLB, so the page grids the field itself`);
  const started = performance.now();
  // scene-loader.js's source-tree asset base; publish.sh mirrors the same files.
  const ground = await m.loadGlbMesh(new URL(groundPath, pathToFileURL(path.join(ROOT, 'assets') + '/')));
  // The page's confidence.ensureAttribute ADDS a zero attribute to a ground that has
  // none. That is not copied here: such a ground is refused, and no epoch is one.
  if (!ground.geometry.getAttribute('_confidence')) throw new Error(`ground ${year}: ${groundPath} has no _CONFIDENCE`);
  // The page's own cut of the long ground triangles (terrain.js splitGroundForDepth), first.
  ground.geometry = m.splitGroundForDepth(ground.geometry, hf, meta.water_surface_m ?? 0);
  const fit = m.conformGroundToField(ground.geometry, hf);
  if (fit && fit.residual_max_m > 1e-5) throw new Error(`ground ${year}: ${fit.residual_max_m} m off the field after conforming`);
  const source = m.tileGround(ground, m.groundTileGrid);
  if (!source) throw new Error(`ground ${year}: too coarse to tile, so the page draws it whole`);
  const tiles = source.map((tile) => (tile.name.endsWith('__tthin')
    ? { name: tile.name, thin: true, ...geometryBuffers(tile.geometry) }
    : { name: tile.name, pieces: m.spatialPieces(tile.geometry).map(geometryBuffers) }));
  const ms = performance.now() - started;
  await drain();
  return { tiles, source, ms, fit, tiling: { ...m.groundTiling() } };
}

function packGround(year, built, inputs, buildId, gzip = false) {
  const { place, bin: concat } = layout();
  // 9,405 pieces. Written out in full — a name, type and sha256 per array — the
  // index came to 9.5 MB, so a tile states its attributes ONCE and each piece is
  // only where its arrays lie: [[offset, byteLength] per attribute, index]. The
  // buffer's own sha256 covers every array in it.
  const tiles = packTiles(built.tiles, place, { byAttribute: true });
  const bin = concat();
  const index = {
    layer: 'ground', year, format: GROUND_FORMAT, ticket: 'T-2692', build: buildId,
    bin: gzip ? 'ground.bin.gz' : 'ground.bin', encoding: gzip ? 'gzip' : null, passes: gzip ? GZIP_PASSES : 0,
    bytes: bin.length, sha256: sha(bin), inputs, tiling: built.tiling, conform: built.fit, tiles,
  };
  return { bin, index };
}

/** Each tile's pieces laid into the buffer: the attributes once, then where each piece's arrays lie.
 *  `counts` (T-2709): write a tile's pieces as their counts and let the reader
 *  derive where they lie (terrain.js prebuiltPieceSpans), held here to the spans. */
function packTiles(builtTiles, place, { counts = false, byAttribute = false } = {}) {
  assert(!(counts && byAttribute), 'a counts-only layout requires consecutive arrays per piece');
  const at = (bytes) => { const { offset, byteLength } = place(bytes); return [offset, byteLength]; };
  return builtTiles.map((t) => {
    const pieces = t.thin ? [t] : t.pieces;
    const schema = ({ attributes }) => attributes.map(({ name, type, itemSize, normalized }) => ({ name, type, itemSize, normalized }));
    const attributes = schema(pieces[0]);
    for (const p of pieces) assert.deepStrictEqual(schema(p), attributes, `${t.name}: its pieces disagree on their attributes`);
    // The ground stores explicit offsets. Group like arrays within each tile so
    // gzip can find repeated normals and indices within its 32 KiB window.
    // Keep the same piece and attribute order in the index the page reads.
    const indexSpan = (p) => p.index ? [p.index.type, ...at(p.index.bytes)] : null;
    let spans;
    if (byAttribute) {
      spans = pieces.map((p) => [[], indexSpan(p)]);
      for (let i = 0; i < attributes.length; i++) {
        pieces.forEach((p, j) => spans[j][0].push(at(p.attributes[i].bytes)));
      }
    } else {
      spans = pieces.map((p) => [p.attributes.map((x) => at(x.bytes)), indexSpan(p)]);
    }
    const head = { name: t.name, ...(t.thin ? { thin: true } : {}), ...('ridged' in t ? { ridged: t.ridged } : {}), attributes };
    if (!counts) return { ...head, pieces: spans };
    const compact = { ...head, at: spans[0][0][0][0], counts: pieces.flatMap((p) => [
      p.attributes[0].bytes.byteLength / (p.attributes[0].itemSize * ARRAYS[p.attributes[0].type].BYTES_PER_ELEMENT),
      p.index ? p.index.bytes.byteLength / ARRAYS[p.index.type].BYTES_PER_ELEMENT : -1]) };
    assert.deepStrictEqual(loaded.prebuiltPieceSpans(compact), spans, `${t.name}: its counts do not reproduce where its pieces lie`);
    return compact;
  });
}

/** A prebuilt ground (or base, or streets) read back the way a page would: each tile's pieces batched. */
export async function replayGround(index, bin) {
  const { batchPieces, prebuiltPieceSpans } = await pageModules();
  const THREE = await import(THREE_URL());
  const view = (a) => new ARRAYS[a.type](bin.buffer.slice(bin.byteOffset + a.offset,
    bin.byteOffset + a.offset + a.byteLength));
  const geometry = (g) => {
    const geo = new THREE.BufferGeometry();
    for (const a of g.attributes) geo.setAttribute(a.name, new THREE.BufferAttribute(view(a), a.itemSize, a.normalized));
    if (g.index) geo.setIndex(new THREE.BufferAttribute(view(g.index), 1));
    return geo;
  };
  return index.tiles.map((t) => {
    const pieces = prebuiltPieceSpans(t).map(([arrays, ix]) => ({
      attributes: t.attributes.map((a, i) => ({ ...a, offset: arrays[i][0], byteLength: arrays[i][1] })),
      index: ix && { type: ix[0], offset: ix[1], byteLength: ix[2] } }));
    const mesh = t.thin ? new THREE.Mesh(geometry(pieces[0])) : batchPieces(pieces.map(geometry));
    mesh.name = t.name;
    if ('ridged' in t) mesh.userData.ridged = t.ridged;
    return mesh;
  });
}

/** What a drawn ground tile is, by hash: the page's parity read is the same shape. */
export function tileHashes(mesh) {
  const hex = (a) => sha(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  const g = mesh.geometry;
  return { name: mesh.name, ...('ridged' in mesh.userData ? { ridged: mesh.userData.ridged } : {}),
    batched: !!mesh.isBatchedMesh, pieces: mesh.userData.spatialBatch?.pieces ?? null,
    attributes: Object.entries(g.attributes).map(([name, a]) => [name, a.array.constructor.name, hex(a.array)]),
    index: g.index ? hex(g.index.array) : null };
}

/** The page's own path over the Node build's source tiles: spatialBatch, or the thin tile as it is. */
async function pageGround(built) {
  const { spatialBatch } = await pageModules();
  return built.source.map((tile) => {
    if (tile.name.endsWith('__tthin')) return tile;
    const batch = spatialBatch(tile.geometry);
    batch.name = tile.name;
    if ('ridged' in tile) batch.userData.ridged = tile.ridged;
    return batch;
  });
}

/* -------------------------------------------------------------------------- */
/* the distant base and the streets (T-2703)                                   */
/* -------------------------------------------------------------------------- */

/**
 * THE TOWN'S OTHER SPATIAL BATCHES, CUT IN NODE — T-2703, the first piece of
 * T-2694. After the ground's 222 tiles the page makes nine more spatial-batch
 * calls on 1835: the yards' five surfaces (T-2704), the streets' three and the
 * distant base. Read at the phone profile on the source tree (2026-10-17), the
 * streets layer took 1.4 s of boot and the base's batch 0.8 s, of which its
 * partition was 645 ms and its batch 179 ms on the main thread.
 *
 * THE BASE is the field gridded every GROUND_BASE_STEP metres with frontage's
 * crossing footprints cut finer (protectGroundUnder), which batchDistantGround
 * then partitions. Here terrain.js's own distantBaseGeometry lays it over the
 * footprints the Node frontage build hands its terrain, so the input hash
 * covers the frontage records as well as the field.
 *
 * THE STREETS are laid two ways: `light` keeps the panels' refined grids and
 * every other detail lays them on the ridge (streets.js ridgeAt), and a change
 * of detail re-lays them. So the file carries each surface at both layouts,
 * flagged `ridged`, from streets.js's own streetSurfaces over the scene's
 * records — exactly the geometry createStreets hands spatialBatchAsync.
 */
export async function buildBase(scene) {
  const m = await pageModules();
  // Clears what was read, then reads the frontage records the footprints come from.
  const { footprints } = await buildFrontage(scene);
  const { hf } = await sceneTerrain(scene, m.Heightfield, true);
  const started = performance.now();
  const name = `terrain_base__${scene.terrain_epoch ?? 'field'}`;
  const geometry = m.distantBaseGeometry(hf, footprints);
  const tiles = [{ name, pieces: m.spatialPieces(geometry).map(geometryBuffers) }];
  const ms = performance.now() - started;
  await drain();
  // T-2709: what the page holds the footprints frontage publishes to, and what
  // its protectGroundUnder returns when they match (terrain.js footprintsKey).
  return { tiles, source: [{ name, geometry }], ms, footprints: footprints.length,
    footprintsKey: m.footprintsKey(footprints), adaptive: geometry.userData.adaptiveGround ?? null };
}

export async function buildStreets(scene) {
  const m = await pageModules();
  dataRead.clear();
  const year = sceneYear(scene);
  const { terrain } = await sceneTerrain(scene, m.Heightfield);
  // The page's records: the scene's sidecar index (scene-loader.js), when the scene draws streets.
  const indexFile = path.join(ROOT, 'data/sidecars', year, 'index.json');
  dataRead.add(indexFile);
  const records = scene.layers.includes('streets') ? (JSON.parse(fs.readFileSync(indexFile, 'utf8')).streets ?? []) : [];
  const started = performance.now();
  const tiles = [];
  const source = [];
  // T-2710: each layout's counters, which the page reports as `streets.stats`.
  const stats = {};
  for (const [detail, ridged] of [['light', false], ['full', true]]) {
    const { surfaces, counts } = m.streetLayoutOf({ terrain, records, detail });
    stats[detail] = counts;
    for (const { surface, geometry } of surfaces) {
      const name = `streets-${surface}`;
      tiles.push({ name, ridged, pieces: m.spatialPieces(geometry).map(geometryBuffers) });
      source.push({ name, ridged, geometry });
    }
  }
  const ms = performance.now() - started;
  await drain();
  // The page holds the prebuild to the records it draws by this (streets.js prebuiltStreetsRefusal).
  return { tiles, source, ms, records: records.length, recordsSha256: sha(JSON.stringify(records)), stats };
}

/**
 * T-2710. The streets with ONE BUFFER PER LAYOUT: light's surfaces in
 * streets.light.bin, the ridged ones in streets.full.bin, each tile's pieces
 * placed in its own layout's buffer, so a page fetches only the layout it lays.
 */
const STREET_LAYOUTS = Object.freeze(['light', 'full']);

function packStreets(year, built, inputs, buildId, gzip = false) {
  const tiles = [];
  const bins = {};
  const buffers = {};
  for (const name of STREET_LAYOUTS) {
    const { place, bin: concat } = layout();
    tiles.push(...packTiles(built.tiles.filter((t) => t.ridged === (name === 'full')), place));
    buffers[name] = concat();
    bins[name] = { bin: `streets.${name}.bin${gzip ? '.gz' : ''}`, bytes: buffers[name].length, sha256: sha(buffers[name]) };
  }
  const index = {
    layer: 'streets', year, format: STREETS_FORMAT, ticket: 'T-2710', build: buildId,
    encoding: gzip ? 'gzip' : null, passes: gzip ? GZIP_PASSES : 0,
    bytes: STREET_LAYOUTS.reduce((n, l) => n + bins[l].bytes, 0),
    sha256: sha(STREET_LAYOUTS.map((l) => bins[l].sha256).join('')), bins, inputs,
    records: built.records, recordsSha256: built.recordsSha256, stats: built.stats, tiles,
  };
  return { buffers, index };
}

/** A pieces layer's file read back as a page would, every layout's buffer in turn (raw on disk). */
async function replayLayer(dir, index) {
  if (!index.bins) return replayGround(index, fs.readFileSync(path.join(dir, index.bin)));
  const meshes = [];
  for (const name of STREET_LAYOUTS) {
    meshes.push(...await replayGround({ ...index, tiles: index.tiles.filter((t) => t.ridged === (name === 'full')) },
      fs.readFileSync(path.join(dir, index.bins[name].bin))));
  }
  return meshes;
}

const PIECES_TICKET = { base: 'T-2703', streets: 'T-2703' };

function packPieces(layer, year, built, inputs, buildId, gzip = false) {
  const { place, bin: concat } = layout();
  // T-2709: the base's 7,503 pieces go as counts, a fifth of the index on the wire.
  const tiles = packTiles(built.tiles, place, { counts: layer === 'base' });
  const bin = concat();
  const index = {
    layer, year, format: LAYERS[layer].format, ticket: PIECES_TICKET[layer], build: buildId,
    bin: gzip ? `${layer}.bin.gz` : `${layer}.bin`, encoding: gzip ? 'gzip' : null, passes: gzip ? GZIP_PASSES : 0,
    bytes: bin.length, sha256: sha(bin), inputs,
    ...(layer === 'base' ? { footprints: built.footprints, footprints_key: built.footprintsKey, adaptive: built.adaptive }
      : { records: built.records }), tiles,
  };
  return { bin, index };
}

export async function build(outDir, buildId = null, { gzip = false, layers = ['frontage'], publishedGeometry = false } = {}) {
  const results = [];
  for (const scene of frontageScenes()) {
    const year = sceneYear(scene);
    const dir = path.join(outDir, year);
    fs.mkdirSync(dir, { recursive: true });
    if (layers.includes('ground')) {
      const built = await buildGround(scene);
      const inputs = inputsOf([...dataRead, ...modulesRead], publishedGeometry);
      const { bin, index } = packGround(year, built, inputs, buildId, gzip);
      fs.writeFileSync(path.join(dir, index.bin), gzip ? gzipped(bin) : bin);
      fs.writeFileSync(path.join(dir, 'ground.json'), JSON.stringify(index) + '\n');
      results.push({ layer: 'ground', year, dir, ms: Math.round(built.ms), bytes: bin.length, sha256: index.sha256,
        meshes: index.tiles.length, pieces: index.tiles.reduce((n, t) => n + t.pieces.length, 0),
        inputs: inputs.files.length, index, built });
    }
    for (const layer of ['base', 'streets']) {
      if (!layers.includes(layer)) continue;
      const built = await (layer === 'base' ? buildBase : buildStreets)(scene);
      const inputs = inputsOf([...dataRead, ...modulesRead], publishedGeometry);
      if (layer === 'streets') {
        const { buffers, index } = packStreets(year, built, inputs, buildId, gzip);
        for (const name of STREET_LAYOUTS) {
          fs.writeFileSync(path.join(dir, index.bins[name].bin), gzip ? gzipped(buffers[name]) : buffers[name]);
        }
        fs.writeFileSync(path.join(dir, 'streets.json'), JSON.stringify(index) + '\n');
        results.push({ layer, year, dir, ms: Math.round(built.ms), bytes: index.bytes, sha256: index.sha256,
          meshes: index.tiles.length, pieces: index.tiles.reduce((n, t) => n + t.pieces.length, 0),
          inputs: inputs.files.length, index, built });
        continue;
      }
      const { bin, index } = packPieces(layer, year, built, inputs, buildId, gzip);
      fs.writeFileSync(path.join(dir, index.bin), gzip ? gzipped(bin) : bin);
      fs.writeFileSync(path.join(dir, `${layer}.json`), JSON.stringify(index) + '\n');
      results.push({ layer, year, dir, ms: Math.round(built.ms), bytes: bin.length, sha256: index.sha256,
        meshes: index.tiles.length, pieces: index.tiles.reduce((n, t) => n + (t.counts ? t.counts.length / 2 : t.pieces.length), 0),
        inputs: inputs.files.length, index, built });
    }
    if (layers.includes('yards')) results.push(await buildYardsInto(dir, scene, year, buildId, gzip, publishedGeometry));
    if (!layers.includes('frontage')) continue;
    const built = await buildFrontage(scene);
    const inputs = inputsOf([...dataRead, ...modulesRead], publishedGeometry);
    const { bin, index } = pack(year, built, inputs, buildId, gzip);
    fs.writeFileSync(path.join(dir, index.bin), gzip ? gzipped(bin) : bin);
    fs.writeFileSync(path.join(dir, 'frontage.json'), JSON.stringify(index, null, 1) + '\n');
    results.push({ layer: 'frontage', year, dir, ms: Math.round(built.ms), bytes: bin.length, sha256: index.sha256,
      meshes: index.meshes.length, inputs: inputs.files.length, index });
  }
  // What was written, so the page asks for nothing else (js/prebuilt-index.js): a
  // request for a year or layer not built here was a 404 on every /1904/ boot.
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(listing(results, buildId)) + '\n');
  return results;
}

/** `data/prebuilt/index.json`: every year and layer this build wrote. */
export function listing(results, buildId = null) {
  const layers = {};
  for (const r of results) (layers[r.year] ??= []).includes(r.layer) || layers[r.year].push(r.layer);
  return { format: 1, build: buildId, layers };
}

/* -------------------------------------------------------------------------- */
/* staleness                                                                   */
/* -------------------------------------------------------------------------- */

/** Why DIR's prebuild of `layer` may not ship, or [] when every index is current. */
export const PREBUILT_LAYERS = Object.freeze(['frontage', 'ground', 'base', 'streets', 'yards']);

export function stale(outDir, layer = 'frontage', { publishedGeometry } = {}) {
  if (!LAYERS[layer]) return [`no layer ${layer}`];
  const why = [];
  const years = frontageScenes().map(sceneYear);
  const format = LAYERS[layer].format;
  for (const year of years) {
    const file = path.join(outDir, year, `${layer}.json`);
    if (!fs.existsSync(file)) { why.push(`${year}: no ${layer}.json`); continue; }
    const index = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (index.format !== format) { why.push(`${year}: format ${index.format}, this tool writes ${format}`); continue; }
    const raw = (file) => {
      let b = fs.readFileSync(file);
      for (let i = 0; index.encoding === 'gzip' && i < (index.passes ?? 1); i += 1) b = zlib.gunzipSync(b);
      return b;
    };
    // T-2710: the streets carry one buffer per layout, each hashed in `bins`.
    for (const want of index.bins ? Object.values(index.bins) : [{ bin: index.bin, sha256: index.sha256 }]) {
      const bin = path.join(outDir, year, want.bin);
      if (!fs.existsSync(bin) || sha(raw(bin)) !== want.sha256) {
        why.push(`${year}: ${want.bin} is not the buffer its index hashed`);
      }
    }
    const missing = index.inputs.files.filter((f) => !fs.existsSync(path.join(ROOT, f.path)));
    for (const f of missing) why.push(`${year}: input ${f.path} is gone`);
    if (missing.length) continue;
    const now = inputsOf(index.inputs.files.map((f) => path.join(ROOT, f.path)),
      publishedGeometry ?? (index.inputs.published_geometry === true));
    if (now.sha256 !== index.inputs.sha256 || now.published_geometry !== index.inputs.published_geometry) {
      const moved = now.files.filter((f, i) => f.sha256 !== index.inputs.files[i]?.sha256).map((f) => f.path);
      why.push(`${year}: built from inputs that have since changed${moved.length
        ? ` (${moved.slice(0, 5).join(', ')}${moved.length > 5 ? ', …' : ''})` : ' (the index was edited)'}`);
    }
  }
  return why;
}

/* -------------------------------------------------------------------------- */
/* parity with the live page                                                   */
/* -------------------------------------------------------------------------- */

async function parity(results, root) {
  const { environment } = await import('./measure_boot_phases.mjs');
  const env = await environment(root);
  const url = root === ROOT ? env.url.replace('/walk/', '/renderers/web/') : env.url;
  try {
    const page = await env.browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 300000 });
    const live = await page.evaluate(async (pageOnly) => {
      const hex = async (a) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',
        new Uint8Array(a.buffer, a.byteOffset, a.byteLength)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const api = window.__chicago4d;
      const out = [];
      for (const mesh of api.frontage.group.children) {
        if (!mesh.isMesh || pageOnly.includes(mesh.name)) continue;
        const g = mesh.geometry;
        const attributes = [];
        for (const [name, a] of Object.entries(g.attributes)) {
          attributes.push({ name, type: a.array?.constructor.name ?? null,
            sha256: a.array ? await hex(a.array) : null });
        }
        out.push({ name: mesh.name, attributes,
          index: g.index ? await hex(g.index.array) : null });
      }
      return { meshes: out, missing: [...(api.buildings?.missing ?? [])] };
    }, [...PAGE_ONLY]);
    const r = results.find((x) => x.year === '1835' && x.layer === 'frontage');
    const node = r.index.meshes;
    const diffs = [];
    if (live.missing.length) diffs.push(`the page lost buildings ${live.missing.join(', ')}, so its posts differ by design`);
    if (live.meshes.length !== node.length) diffs.push(`meshes: page ${live.meshes.length}, node ${node.length}`);
    let attributes = 0;
    let matched = 0;
    live.meshes.forEach((m, i) => {
      const n = node[i];
      if (!n || n.name !== m.name) { diffs.push(`mesh ${i}: page ${m.name}, node ${n?.name}`); return; }
      for (const a of m.attributes) {
        attributes += 1;
        const b = n.attributes.find((x) => x.name === a.name);
        if (b && b.type === a.type && b.sha256 === a.sha256) matched += 1;
        else diffs.push(`mesh ${i} (${m.name}) ${a.name}: page ${a.type}/${a.sha256?.slice(0, 12)}, node ${b?.type}/${b?.sha256.slice(0, 12)}`);
      }
      if (m.attributes.length !== n.attributes.length) diffs.push(`mesh ${i}: attribute count differs`);
      if ((m.index ?? null) !== (n.index?.sha256 ?? null)) diffs.push(`mesh ${i}: index differs`);
    });
    return { year: '1835', url: url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''), meshes: live.meshes.length,
      attributes, matched, bytes: r.bytes, pageerrors: errors, diffs };
  } finally {
    await env.close();
  }
}

/** The ground's acceptance: the live page's tiles, by hash, against the file batched in Node. */
async function parityGround(results, root) {
  const r = results.find((x) => x.year === '1835' && x.layer === 'ground');
  const bin = fs.readFileSync(path.join(r.dir, r.index.bin));
  const node = (await replayGround(r.index, bin)).map(tileHashes);
  const { environment } = await import('./measure_boot_phases.mjs');
  const env = await environment(root);
  const url = root === ROOT ? env.url.replace('/walk/', '/renderers/web/') : env.url;
  try {
    const page = await env.browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 300000 });
    const live = await page.evaluate(async () => {
      const hex = async (a) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',
        new Uint8Array(a.buffer, a.byteOffset, a.byteLength)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const out = [];
      for (const mesh of window.__chicago4d.scene3d.getObjectByName('terrain').children) {
        if (!/__t(\d+|thin)$/.test(mesh.name)) continue;
        const g = mesh.geometry;
        const attributes = [];
        for (const [name, a] of Object.entries(g.attributes)) {
          attributes.push([name, a.array?.constructor.name ?? null, a.array ? await hex(a.array) : null]);
        }
        out.push({ name: mesh.name, batched: !!mesh.isBatchedMesh, pieces: mesh.userData.spatialBatch?.pieces ?? null,
          attributes, index: g.index?.array ? await hex(g.index.array) : null });
      }
      return out;
    });
    const diffs = [];
    if (live.length !== node.length) diffs.push(`tiles: page ${live.length}, node ${node.length}`);
    let attributes = 0;
    let matched = 0;
    live.forEach((m, i) => {
      const n = node[i];
      if (!n || n.name !== m.name || n.batched !== m.batched || n.pieces !== m.pieces) {
        diffs.push(`tile ${i}: page ${m.name}/${m.pieces} pieces, node ${n?.name}/${n?.pieces} pieces`);
        return;
      }
      for (const [name, type, hash] of m.attributes) {
        attributes += 1;
        const b = n.attributes.find((x) => x[0] === name);
        if (b && b[1] === type && b[2] === hash) matched += 1;
        else diffs.push(`tile ${i} (${m.name}) ${name}: page ${type}/${hash?.slice(0, 12)}, node ${b?.[1]}/${b?.[2].slice(0, 12)}`);
      }
      if (m.attributes.length !== n.attributes.length) diffs.push(`tile ${i}: attribute count differs`);
      if (m.index !== n.index) diffs.push(`tile ${i}: index differs`);
    });
    return { layer: 'ground', year: '1835', url: url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''), meshes: live.length,
      pieces: live.reduce((s, m) => s + (m.pieces ?? 1), 0), attributes, matched, bytes: r.bytes, pageerrors: errors, diffs };
  } finally {
    await env.close();
  }
}

/* -------------------------------------------------------------------------- */

async function selfTestFrontage(a, b, ok) {
  const first = await build(a);
  const second = await build(b);
  ok(first.length > 0, `${first.length} scene(s) draw frontage and were built`);
  for (const [i, r] of first.entries()) {
    ok(r.sha256 === second[i].sha256, `${r.year}: two builds are byte-identical (${r.bytes} bytes, ${r.meshes} meshes)`);
  }
  ok(stale(a).length === 0, 'a fresh build is current');
  for (const r of first) {
    const scene = frontageScenes().find((x) => sceneYear(x) === r.year);
    const fresh = await buildFrontage(scene);
    const bin = fs.readFileSync(path.join(r.dir, 'frontage.bin'));
    const offered = { index: r.index, bin: bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length) };
    const replayed = await buildFrontage(scene, offered);
    ok(replayed.layer.prebuilt.used, `${r.year}: the page's createFrontage takes the prebuild (${replayed.layer.prebuilt.why ?? 'used'})`);
    const same = (x, y) => { try { assert.deepStrictEqual(x, y); return true; } catch { return false; } };
    const bytes = (ms) => ms.map((m) => [m.name, m.userData, m.castShadow, m.receiveShadow, m.renderOrder,
      m.position, m.scale, m.position_quantized, m.position_boxes, m.confidence_lane, m.attributes.map((x) => [x.name, x.type, x.itemSize, x.normalized, sha(x.bytes)])]);
    ok(same(bytes(replayed.meshes), bytes(fresh.meshes)), `${r.year}: replayed meshes equal the build's, attribute for attribute (${fresh.meshes.length})`);
    const { relief: _a, ...cr } = replayed.census;
    const { relief: _b, ...cf } = fresh.census;
    ok(same(cr, cf), `${r.year}: replayed census equals the build's`);
    const plain = (l) => JSON.parse(JSON.stringify({ records: l.records.length, walks: l.walks.map((w) => w.id),
      posts: l.posts.map((x) => x.id), fittings: l.fittings.map((x) => x.id), fences: l.fences.map((x) => x.id),
      keepOut: l.keepOut, decks: l.walkableDecks, lettering: l.lettering ?? null,
      farTops: l.farWalkTops?.vertices ?? null, footprints: replayed === l ? replayed.footprints : fresh.footprints }));
    ok(same(plain(replayed.layer), plain(fresh.layer)), `${r.year}: replayed walks, posts, fittings, fences, keep-outs, decks and far tops equal the build's`);
    ok(same(r.index.spans, fresh.spans), `${r.year}: the index carries the build's pick spans (${fresh.spans.length})`);
    const moved = JSON.parse(JSON.stringify(r.index));
    moved.inputs.files.find((f) => f.path.startsWith('data/frontage/')).sha256 = '0'.repeat(64);
    const refused = await buildFrontage(scene, { index: moved, bin: offered.bin });
    ok(!refused.layer.prebuilt.used && /other frontage data/.test(refused.layer.prebuilt.why ?? ''),
      `${r.year}: a prebuild from other records is not replayed: ${refused.layer.prebuilt.why}`);
    ok(same(bytes(refused.meshes), bytes(fresh.meshes)), `${r.year}: …and the page builds its own instead`);
  }
  refusals(a, first[0], ok);
}

/** The two refusals --check makes, shown on DIR's first build of `r.layer`. */
function refusals(dir, r, ok) {
  const file = path.join(dir, r.year, `${r.layer}.json`);
  const index = JSON.parse(fs.readFileSync(file, 'utf8'));
  index.inputs.files[0].sha256 = '0'.repeat(64);
  index.inputs.sha256 = sha('edited');
  fs.writeFileSync(file, JSON.stringify(index));
  const refused = stale(dir, r.layer);
  ok(refused.length === 1 && /changed/.test(refused[0]), `${r.layer}: an index built from other inputs is refused: ${refused[0] ?? 'NOT refused'}`);
  fs.writeFileSync(path.join(dir, r.year, index.bins ? Object.values(index.bins)[0].bin : `${r.layer}.bin`), Buffer.from('not the build'));
  ok(stale(dir, r.layer).some((w) => /not the buffer/.test(w)), `${r.layer}: a buffer its index did not hash is refused`);
}

async function selfTestGround(a, b, ok) {
  const first = await build(a, null, { layers: ['ground'] });
  const second = await build(b, null, { layers: ['ground'] });
  ok(first.length > 0, `${first.length} scene(s) built their ground`);
  const same = (x, y) => { try { assert.deepStrictEqual(x, y); return true; } catch { return false; } };
  for (const [i, r] of first.entries()) {
    ok(r.sha256 === second[i].sha256, `${r.year}: two ground builds are byte-identical (${r.bytes} bytes, ${r.meshes} tiles, ${r.pieces} pieces)`);
    const bin = fs.readFileSync(path.join(r.dir, 'ground.bin'));
    const replayed = (await replayGround(r.index, bin)).map(tileHashes);
    const page = (await pageGround(r.built)).map(tileHashes);
    ok(same(replayed, page), `${r.year}: every tile batched from the file equals the page's own spatialBatch of it, attribute for attribute (${page.length} tiles)`);
    const inputs = r.index.inputs.files.map((f) => f.path);
    ok(['js/terrain.js', 'js/spatial-batch.js', 'js/jobs/spatial-kernel.js', 'heightfield.json', '.glb']
      .every((tail) => inputs.some((f) => f.endsWith(tail))), `${r.year}: the input hash covers the GLB, the field and the code that cut it`);
  }
  ok(stale(a, 'ground').length === 0, 'ground: a fresh build is current');
  const { PREBUILT_GROUND_FORMAT } = await import(pathToFileURL(path.join(WEB, 'js/terrain.js')).href);
  ok(PREBUILT_GROUND_FORMAT === GROUND_FORMAT, `ground: the page reads the format this tool writes (${PREBUILT_GROUND_FORMAT} = ${GROUND_FORMAT})`);
  refusals(a, first[0], ok);
}

/** What each pieces layer's input hash must cover: its code, the kernel and its data. */
const PIECES_INPUTS = {
  base: [/js\/terrain\.js$/, /js\/frontage\.js$/, /js\/spatial-batch\.js$/, /js\/jobs\/spatial-kernel\.js$/,
    /heightfield\.json$/, /^data\/frontage\//],
  streets: [/js\/streets\.js$/, /js\/spatial-batch\.js$/, /js\/jobs\/spatial-kernel\.js$/, /heightfield\.json$/,
    /^data\/sidecars\/\d+\/index\.json$/],
};

async function selfTestPieces(layer, a, b, ok) {
  const first = await build(a, null, { layers: [layer] });
  const second = await build(b, null, { layers: [layer] });
  ok(first.length > 0, `${layer}: ${first.length} scene(s) built`);
  const same = (x, y) => { try { assert.deepStrictEqual(x, y); return true; } catch { return false; } };
  for (const [i, r] of first.entries()) {
    ok(r.sha256 === second[i].sha256, `${r.year}: two ${layer} builds are byte-identical (${r.bytes} bytes, ${r.meshes} meshes, ${r.pieces} pieces)`);
    const replayed = (await replayLayer(r.dir, r.index)).map(tileHashes);
    const page = (await pageGround(r.built)).map(tileHashes);
    ok(same(replayed, page), `${r.year}: every ${layer} mesh batched from the file equals the page's own spatialBatch of it, attribute for attribute (${page.length})`);
    const inputs = r.index.inputs.files.map((f) => f.path);
    ok(PIECES_INPUTS[layer].every((re) => inputs.some((f) => re.test(f))), `${r.year}: the ${layer} input hash covers its code, the kernel and its data`);
    if (layer === 'base') {
      ok(r.index.footprints > 0, `${r.year}: the base is laid over frontage's crossing footprints (${r.index.footprints})`);
      // T-2709: the page uploads the base only over the footprints it was laid over.
      const m = await pageModules();
      const { footprints } = await buildFrontage(frontageScenes().find((sc) => sceneYear(sc) === r.year));
      ok(r.index.footprints_key === m.footprintsKey(footprints) && /^[0-9a-f]{8}:\d+$/.test(r.index.footprints_key),
        `${r.year}: the index carries the key of the footprints frontage publishes (${r.index.footprints_key})`);
      ok(m.footprintsKey(footprints.slice(1)) !== r.index.footprints_key, `${r.year}: a footprint fewer is another key`);
      const { PREBUILT_BASE_FORMAT } = await import(pathToFileURL(path.join(WEB, 'js/terrain.js')).href);
      ok(PREBUILT_BASE_FORMAT === LAYERS.base.format, `base: the page reads the format this tool writes (${PREBUILT_BASE_FORMAT} = ${LAYERS.base.format})`);
    }
    if (layer === 'streets') {
      // Node's own Math is not the page's (portable-math.js), so the build is only the
      // page's while the road turns through portable-math.js: held here, beside the
      // kernels' own agreement with Math, which a mistyped coefficient would break.
      const streetsSrc = fs.readFileSync(path.join(WEB, 'js/streets.js'), 'utf8');
      ok(!/Math\.(sin|cos|tan|asin|acos|atan2?|exp|expm1|log|log2|log10|log1p|pow|cbrt|sinh|cosh|tanh)\(/.test(
        streetsSrc.slice(0, streetsSrc.indexOf('export async function createStreets('))),
        `${r.year}: streets.js lays its surfaces with no engine-dependent Math function`);
      const pm = await import(pathToFileURL(path.join(WEB, 'js/portable-math.js')).href);
      let worst = 0;
      for (let i = 0; i < 20000; i += 1) {
        const x = (i / 20000) * 2 - 1;
        const ulp = (v) => 2 ** (pm.exponentOf(Math.max(Math.abs(v), 2 ** -1000)) - 52);
        for (const [f, g, a] of [[pm.sin, Math.sin, [x * 20]], [pm.cos, Math.cos, [x * 20]],
          [pm.atan2, Math.atan2, [x, 1 - Math.abs(x) * 1.9]], [pm.acos, Math.acos, [x]]]) {
          worst = Math.max(worst, Math.abs(f(...a) - g(...a)) / ulp(g(...a)));
        }
      }
      ok(worst <= 2, `portable-math.js is within ${worst} ulp of Math's sin, cos, atan2 and acos`);
      const at = (ridged) => r.index.tiles.filter((t) => t.ridged === ridged);
      ok(at(false).length > 0 && at(false).length === at(true).length,
        `${r.year}: the streets carry both layouts (${at(false).length} surfaces each)`);
      ok(!same(replayed.filter((t) => t.ridged), replayed.filter((t) => !t.ridged)), `${r.year}: the ridge layout is not the light one`);
      // T-2710: what the page reads off the file in place of laying the road.
      ok(STREET_LAYOUTS.every((l) => r.index.bins[l].bytes > 0 && r.index.stats[l]?.panels > 0),
        `${r.year}: each layout has its own buffer and its counters (${STREET_LAYOUTS.map((l) => `${l} ${r.index.bins[l].bytes} B, ${r.index.stats[l].panels} panels`).join('; ')})`);
      ok(r.index.stats.light.ridgePanels === 0 && r.index.stats.full.ridgePanels > 0, `${r.year}: only the full layout is laid on the ridge`);
      const { PREBUILT_STREETS_FORMAT } = await import(pathToFileURL(path.join(WEB, 'js/streets.js')).href);
      ok(PREBUILT_STREETS_FORMAT === STREETS_FORMAT, `streets: the page reads the format this tool writes (${PREBUILT_STREETS_FORMAT} = ${STREETS_FORMAT})`);
    }
  }
  ok(stale(a, layer).length === 0, `${layer}: a fresh build is current`);
  refusals(a, first[0], ok);
}

/** Hash-compare live tiles against Node's, in order. */
function compareTiles(live, node, diffs, label = 'tile') {
  let attributes = 0;
  let matched = 0;
  if (live.length !== node.length) diffs.push(`${label}s: page ${live.length}, node ${node.length}`);
  live.forEach((m, i) => {
    const n = node[i];
    if (!n || n.name !== m.name || n.batched !== m.batched || n.pieces !== m.pieces) {
      diffs.push(`${label} ${i}: page ${m.name}/${m.pieces} pieces, node ${n?.name}/${n?.pieces} pieces`);
      return;
    }
    for (const [name, type, hash] of m.attributes) {
      attributes += 1;
      const b = n.attributes.find((x) => x[0] === name);
      if (b && b[1] === type && b[2] === hash) matched += 1;
      else diffs.push(`${label} ${i} (${m.name}) ${name}: page ${type}/${hash?.slice(0, 12)}, node ${b?.[1]}/${b?.[2].slice(0, 12)}`);
    }
    if (m.attributes.length !== n.attributes.length) diffs.push(`${label} ${i}: attribute count differs`);
    if (m.index !== n.index) diffs.push(`${label} ${i}: index differs`);
  });
  return { attributes, matched };
}

/**
 * The base's and the streets' acceptance: boot the live page at `light` and at
 * `full` (the two street layouts), read its distant base and its street surfaces
 * by hash, and hold them to the Node build's pieces batched with batchPieces.
 */
async function parityPieces(results, root, layers) {
  const node = {};
  for (const layer of layers) {
    const r = results.find((x) => x.year === '1835' && x.layer === layer);
    node[layer] = { r, tiles: (await replayLayer(r.dir, r.index)).map(tileHashes) };
  }
  const { environment } = await import('./measure_boot_phases.mjs');
  const env = await environment(root);
  const url = root === ROOT ? env.url.replace('/walk/', '/renderers/web/') : env.url;
  const out = Object.fromEntries(layers.map((l) => [l, { layer: l, year: '1835', url: url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''),
    details: [], meshes: 0, pieces: 0, attributes: 0, matched: 0, bytes: node[l].r.bytes, pageerrors: [], diffs: [] }]));
  try {
    for (const detail of ['light', 'full']) {
      const ctx = await env.browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addInitScript((d) => localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: d })), detail);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url);
      await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 300000 });
      const live = await page.evaluate(async () => {
        const hex = async (a) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',
          new Uint8Array(a.buffer, a.byteOffset, a.byteLength)))].map((b) => b.toString(16).padStart(2, '0')).join('');
        const read = async (mesh) => {
          const g = mesh.geometry;
          const attributes = [];
          for (const [name, a] of Object.entries(g.attributes)) {
            attributes.push([name, a.array?.constructor.name ?? null, a.array ? await hex(a.array) : null]);
          }
          return { name: mesh.name, batched: !!mesh.isBatchedMesh, pieces: mesh.userData.spatialBatch?.pieces ?? null,
            attributes, index: g.index?.array ? await hex(g.index.array) : null };
        };
        const scene = window.__chicago4d.scene3d;
        const base = scene.getObjectByName('terrain').children.filter((m) => /^terrain_base__/.test(m.name));
        const streets = (scene.getObjectByName('streets')?.children ?? []).filter((m) => m.isMesh && /^streets-/.test(m.name));
        const sp = window.__chicago4d.streetsPrebuilt;
        return { base: await Promise.all(base.map(read)), streets: await Promise.all(streets.map(read)),
          detail: window.__chicago4d.detail ?? null,
          // T-2709: on a published tree the base is the file's, and the page says so.
          prebuiltBase: window.__chicago4d.terrainPrebuiltBase ?? null,
          // T-2710: whether the road read here was batched from the published file.
          streetsPrebuilt: sp ? { used: sp.used, why: sp.why, layout: sp.layout ?? null } : null };
      });
      await ctx.close();
      for (const layer of layers) {
        const o = out[layer];
        const want = layer === 'streets'
          ? node.streets.tiles.filter((t) => t.ridged === (detail !== 'light')).map(({ ridged: _r, ...t }) => t)
          : node.base.tiles;
        const got = live[layer];
        const { attributes, matched } = compareTiles(got, want, o.diffs, `${detail} ${layer}`);
        o.details.push({ detail, meshes: got.length, pieces: got.reduce((n, m) => n + (m.pieces ?? 1), 0), attributes, matched,
          ...(layer === 'base' ? { prebuilt: live.prebuiltBase } : layer === 'streets' ? { prebuilt: live.streetsPrebuilt } : {}) });
        o.meshes += got.length;
        o.pieces += got.reduce((n, m) => n + (m.pieces ?? 1), 0);
        o.attributes += attributes;
        o.matched += matched;
        o.pageerrors.push(...errors);
      }
    }
  } finally {
    await env.close();
  }
  return layers.map((l) => out[l]);
}

/* -------------------------------------------------------------------------- */
/* the yards (T-2704)                                                          */
/* -------------------------------------------------------------------------- */

/**
 * THE YARDS' FIVE SURFACES, PARTITIONED — T-2704, piece 2 of T-2694. After the
 * ground's 222, the yards are five more of the page's spatial-batch calls: each
 * fenced interior's treatment (sward, worn earth, garden bed, path, …) laid as one
 * draped surface per treatment and cut into 40 m pieces by spatialBatchAsync.
 * Here the page's own createEnclosures reads the enclosure records and the
 * page's own createFencedGround lays them over terrain.js's Heightfield, exactly
 * as main.js mounts them. The cut is not done a second time: in Node the job pool
 * runs every kernel in place (no Worker), so `tapPartitions` reads each
 * `partitionTriangles` answer createFencedGround's own spatialPiecesAsync asked
 * for, in the order it asked, and the file carries those pieces. The meshes the
 * layer batched from them are the self-test's reference. Materials, the bed's
 * canvas and the confidence patch are the page's; this carries geometry.
 */
const YARDS_FORMAT = 1;
LAYERS.yards = { format: YARDS_FORMAT };

let yardsLoaded = null;
async function yardModules() {
  if (yardsLoaded) return yardsLoaded;
  const m = await pageModules();
  const { createEnclosures } = await import(pathToFileURL(path.join(WEB, 'js/enclosures.js')).href);
  const { createFencedGround } = await import(pathToFileURL(path.join(WEB, 'js/yards.js')).href);
  const { KERNELS } = await import(pathToFileURL(path.join(WEB, 'js/jobs/kernels.js')).href);
  yardsLoaded = { ...m, createEnclosures, createFencedGround, KERNELS };
  return yardsLoaded;
}

/**
 * The yards draw two shared tiles on a canvas before they lay a surface
 * (streets.js roadGrit, the bed's drills) and, unlike the lettering, do not
 * decline a canvas that answers no context. The tiles are materials, never
 * geometry, so for the length of the yards build a canvas answers a 2D context
 * that paints nothing; the page-wide stub stays as frontage needs it.
 */
async function withPaintedCanvas(fn) {
  const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const context = new Proxy({}, { get: (_, key) => (key === 'createImageData' || key === 'getImageData'
    ? (...a) => (typeof a[0] === 'object' ? image(a[0].width, a[0].height) : image(a[a.length - 2], a[a.length - 1]))
    : () => {}), set: () => true });
  const createElement = document.createElement;
  const hadImageData = 'ImageData' in globalThis;
  const ImageDataWas = globalThis.ImageData;
  document.createElement = () => ({ width: 0, height: 0, getContext: () => context });
  globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
  try {
    return await fn();
  } finally {
    document.createElement = createElement;
    if (hadImageData) globalThis.ImageData = ImageDataWas; else delete globalThis.ImageData;
  }
}

/**
 * Run `fn` with every partition answer recorded, in the order asked. spatialBatchAsync asks for
 * the packed partition (T-4163 follow-up); it is recorded as the pieces it packs
 * (spatial-kernel.js piecesOfPacked), which is what the file has always carried.
 */
async function tapPartitions(KERNELS, fn) {
  const kernel = KERNELS.partitionTriangles;
  const packedKernel = KERNELS.partitionTrianglesPacked;
  const { piecesOfPacked } = await import(pathToFileURL(path.join(WEB, 'js/jobs/spatial-kernel.js')).href);
  const asked = [];
  KERNELS.partitionTriangles = (job) => {
    const answer = kernel(job);
    asked.push({ job, answer });
    return answer;
  };
  KERNELS.partitionTrianglesPacked = (job) => {
    const answer = packedKernel(job);
    asked.push({ job, answer: piecesOfPacked(answer, job.attributes.map((a) => a.itemSize)) });
    return answer;
  };
  try {
    return { value: await fn(), asked };
  } finally {
    KERNELS.partitionTriangles = kernel;
    KERNELS.partitionTrianglesPacked = packedKernel;
  }
}

export async function buildYards(scene) {
  const m = await yardModules();
  dataRead.clear();
  const year = sceneYear(scene);
  const { terrain } = await sceneTerrain(scene, m.Heightfield);
  const dataBase = pathToFileURL(path.join(ROOT, 'data') + '/');
  const problems = [];
  const started = performance.now();
  // main.js: the fences first, and the yards over the records they read.
  const enclosures = await m.createEnclosures({ dataBase, terrain, problems });
  const { value: layer, asked } = await withPaintedCanvas(() => tapPartitions(m.KERNELS,
    () => m.createFencedGround({ records: enclosures.records, terrain, problems })));
  const ms = performance.now() - started;
  await drain();
  const meshes = layer.group.children.filter((c) => c.isMesh);
  if (!meshes.length) throw new Error(`yards ${year}: no surface was laid (${problems.join('; ')})`);
  if (asked.length !== meshes.length) {
    throw new Error(`yards ${year}: ${asked.length} partitions asked for ${meshes.length} surfaces`);
  }
  const surfaces = meshes.map((mesh, i) => {
    const { job, answer } = asked[i];
    const triangles = answer.pieces.reduce((n, p) => n + (p.index ? p.index.length : p.arrays[job.positionAt].length / 3), 0) / 3;
    if (!mesh.isBatchedMesh || mesh.userData.spatialBatch?.triangles !== triangles) {
      throw new Error(`yards ${year}: ${mesh.name} is not the batch of partition ${i}`);
    }
    // normalized is not in the job; it is the batch's own attribute's, which
    // spatialPieces copied from the surface.
    const kind = Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([n, a]) => [n, a.normalized]));
    return { name: mesh.name, pieces: answer.pieces.map((p) => ({
      attributes: job.attributes.map((a, j) => ({ name: a.name, type: p.arrays[j].constructor.name,
        itemSize: a.itemSize, normalized: !!kind[a.name],
        bytes: new Uint8Array(p.arrays[j].buffer, p.arrays[j].byteOffset, p.arrays[j].byteLength) })),
      index: p.index ? { type: p.index.constructor.name,
        bytes: new Uint8Array(p.index.buffer, p.index.byteOffset, p.index.byteLength) } : null })) };
  });
  return { surfaces, meshes, census: { ...layer.census }, records: enclosures.records.length,
    problems: problems.filter((p) => p.startsWith('yards:')), ms };
}

function packYards(year, built, inputs, buildId, gzip = false) {
  const { place, bin: concat } = layout();
  // The ground's shape: a surface states its attributes once, a piece only where
  // its arrays lie.
  const at = (bytes) => { const { offset, byteLength } = place(bytes); return [offset, byteLength]; };
  const schema = ({ attributes }) => attributes.map(({ name, type, itemSize, normalized }) => ({ name, type, itemSize, normalized }));
  const surfaces = built.surfaces.map((s) => {
    const attributes = schema(s.pieces[0]);
    for (const p of s.pieces) assert.deepStrictEqual(schema(p), attributes, `${s.name}: its pieces disagree on their attributes`);
    return { name: s.name, attributes,
      pieces: s.pieces.map((p) => [p.attributes.map((x) => at(x.bytes)), p.index ? [p.index.type, ...at(p.index.bytes)] : null]) };
  });
  const bin = concat();
  const index = {
    layer: 'yards', year, format: YARDS_FORMAT, ticket: 'T-2704', build: buildId,
    bin: gzip ? 'yards.bin.gz' : 'yards.bin', encoding: gzip ? 'gzip' : null, passes: gzip ? GZIP_PASSES : 0,
    bytes: bin.length, sha256: sha(bin), inputs, records: built.records, census: built.census,
    problems: built.problems, surfaces,
  };
  return { bin, index };
}

/** A prebuilt yards file read back the way a page would: each surface's pieces batched. */
export async function replayYards(index, bin) {
  return replayGround({ tiles: index.surfaces }, bin);
}

async function buildYardsInto(dir, scene, year, buildId, gzip, publishedGeometry) {
  const built = await buildYards(scene);
  const inputs = inputsOf([...dataRead, ...modulesRead], publishedGeometry);
  const { bin, index } = packYards(year, built, inputs, buildId, gzip);
  fs.writeFileSync(path.join(dir, index.bin), gzip ? gzipped(bin) : bin);
  fs.writeFileSync(path.join(dir, 'yards.json'), JSON.stringify(index) + '\n');
  return { layer: 'yards', year, dir, ms: Math.round(built.ms), bytes: bin.length, sha256: index.sha256,
    meshes: index.surfaces.length, pieces: index.surfaces.reduce((n, s) => n + s.pieces.length, 0),
    inputs: inputs.files.length, index, built };
}

/** The yards' acceptance: the live page's surfaces, by hash, against the file batched in Node. */
async function parityYards(results, root) {
  const r = results.find((x) => x.year === '1835' && x.layer === 'yards');
  const bin = fs.readFileSync(path.join(r.dir, r.index.bin));
  const node = (await replayYards(r.index, bin)).map(tileHashes);
  const { environment } = await import('./measure_boot_phases.mjs');
  const env = await environment(root);
  const url = root === ROOT ? env.url.replace('/walk/', '/renderers/web/') : env.url;
  try {
    const page = await env.browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 300000 });
    const live = await page.evaluate(async () => {
      const hex = async (a) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',
        new Uint8Array(a.buffer, a.byteOffset, a.byteLength)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const out = [];
      for (const mesh of window.__chicago4d.yards.group.children) {
        if (!mesh.isMesh) continue;
        const g = mesh.geometry;
        const attributes = [];
        for (const [name, a] of Object.entries(g.attributes)) {
          attributes.push([name, a.array?.constructor.name ?? null, a.array ? await hex(a.array) : null]);
        }
        out.push({ name: mesh.name, batched: !!mesh.isBatchedMesh, pieces: mesh.userData.spatialBatch?.pieces ?? null,
          attributes, index: g.index?.array ? await hex(g.index.array) : null });
      }
      return out;
    });
    const diffs = [];
    if (live.length !== node.length) diffs.push(`surfaces: page ${live.length}, node ${node.length}`);
    let attributes = 0;
    let matched = 0;
    live.forEach((m, i) => {
      const n = node[i];
      if (!n || n.name !== m.name || n.batched !== m.batched || n.pieces !== m.pieces) {
        diffs.push(`surface ${i}: page ${m.name}/${m.pieces} pieces, node ${n?.name}/${n?.pieces} pieces`);
        return;
      }
      for (const [name, type, hash] of m.attributes) {
        attributes += 1;
        const b = n.attributes.find((x) => x[0] === name);
        if (b && b[1] === type && b[2] === hash) matched += 1;
        else diffs.push(`surface ${i} (${m.name}) ${name}: page ${type}/${hash?.slice(0, 12)}, node ${b?.[1]}/${b?.[2].slice(0, 12)}`);
      }
      if (m.attributes.length !== n.attributes.length) diffs.push(`surface ${i}: attribute count differs`);
      if (m.index !== n.index) diffs.push(`surface ${i}: index differs`);
    });
    return { layer: 'yards', year: '1835', url: url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''), meshes: live.length,
      pieces: live.reduce((s, m) => s + (m.pieces ?? 1), 0), attributes, matched, bytes: r.bytes, pageerrors: errors, diffs };
  } finally {
    await env.close();
  }
}

async function selfTestYards(a, b, ok) {
  const first = await build(a, null, { layers: ['yards'] });
  const second = await build(b, null, { layers: ['yards'] });
  ok(first.length > 0, `${first.length} scene(s) built their yards`);
  const same = (x, y) => { try { assert.deepStrictEqual(x, y); return true; } catch { return false; } };
  for (const [i, r] of first.entries()) {
    ok(r.sha256 === second[i].sha256, `${r.year}: two yards builds are byte-identical (${r.bytes} bytes, ${r.meshes} surfaces, ${r.pieces} pieces)`);
    const bin = fs.readFileSync(path.join(r.dir, 'yards.bin'));
    const replayed = (await replayYards(r.index, bin)).map(tileHashes);
    const page = r.built.meshes.map(tileHashes);
    ok(same(replayed, page), `${r.year}: every surface batched from the file equals createFencedGround's own batch of it, attribute for attribute (${page.length} surfaces)`);
    const inputs = r.index.inputs.files.map((f) => f.path);
    ok(['js/yards.js', 'js/enclosures.js', 'js/spatial-batch.js', 'js/jobs/spatial-kernel.js', 'heightfield.json', 'enclosures/index.json']
      .every((tail) => inputs.some((f) => f.endsWith(tail))), `${r.year}: the input hash covers the records, the field and the code that laid and cut them`);
  }
  ok(stale(a, 'yards').length === 0, 'yards: a fresh build is current');
  const { PREBUILT_YARDS_FORMAT } = await import(pathToFileURL(path.join(WEB, 'js/yards.js')).href);
  ok(PREBUILT_YARDS_FORMAT === YARDS_FORMAT, `yards: the page reads the format this tool writes (${PREBUILT_YARDS_FORMAT} = ${YARDS_FORMAT})`);
  refusals(a, first[0], ok);
}

async function main() {
  const layers = (flag('--layer') ?? 'frontage').split(',');
  for (const l of layers) if (!LAYERS[l]) { console.error(`prebuild_layers: no layer ${l} (${Object.keys(LAYERS).join(', ')})`); process.exit(2); }
  if (has('--check')) {
    const why = layers.flatMap((l) => stale(path.resolve(flag('--check')), l));
    for (const w of why) console.error(`stale: ${w}`);
    if (!why.length) console.log('prebuild_layers: current');
    process.exit(why.length ? 1 : 0);
  }
  if (has('--self-test')) {
    const a = fs.mkdtempSync(path.join(os.tmpdir(), 'prebuild-a-'));
    const b = fs.mkdtempSync(path.join(os.tmpdir(), 'prebuild-b-'));
    let fail = 0;
    const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) fail += 1; };
    try {
      if (layers.includes('frontage')) await selfTestFrontage(a, b, ok);
      if (layers.includes('ground')) await selfTestGround(a, b, ok);
      for (const layer of ['base', 'streets']) if (layers.includes(layer)) await selfTestPieces(layer, a, b, ok);
      if (layers.includes('yards')) await selfTestYards(a, b, ok);
    } finally {
      fs.rmSync(a, { recursive: true, force: true });
      fs.rmSync(b, { recursive: true, force: true });
    }
    process.exit(fail ? 1 : 0);
  }
  const out = path.resolve(flag('--out') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'prebuild-')));
  const results = await build(out, flag('--build'), { gzip: has('--gzip'), layers, publishedGeometry: has('--published-geometry') });
  const report = { out, scenes: results.map(({ index, dir, built, ...r }) => ({ ...r,
    ...(r.layer === 'frontage' || r.layer === 'yards' ? { census: index.census } : r.layer === 'ground' ? { tiling: index.tiling, conform: index.conform }
      : r.layer === 'base' ? { footprints: index.footprints } : { records: index.records }) })) };
  if (has('--parity')) {
    const root = path.resolve(flag('--root') ?? ROOT);
    if (layers.includes('frontage')) report.parity = await parity(results, root);
    if (layers.includes('ground')) report.ground_parity = await parityGround(results, root);
    const pieces = ['base', 'streets'].filter((l) => layers.includes(l));
    if (pieces.length) report.pieces_parity = await parityPieces(results, root, pieces);
    if (layers.includes('yards')) report.yards_parity = await parityYards(results, root);
  }
  if (has('--json')) console.log(JSON.stringify(report, null, 1));
  else {
    for (const r of report.scenes) {
      console.log(`${r.year}: ${r.layer} built in ${r.ms} ms — ${r.meshes} ${r.layer === 'frontage' ? 'meshes' : `${r.layer === 'ground' ? 'tiles' : r.layer === 'yards' ? 'surfaces' : 'meshes'}, ${r.pieces} pieces`}, `
        + `${r.bytes} bytes, ${r.inputs} inputs → ${path.join(out, r.year)}`);
    }
    for (const p of [report.parity, report.ground_parity, report.yards_parity, ...(report.pieces_parity ?? [])].filter(Boolean)) {
      console.log(`parity ${p.layer ?? 'frontage'} ${p.year}: ${p.matched}/${p.attributes} attributes of ${p.meshes} meshes byte-equal `
        + `to the page; ${p.pageerrors.length} page errors`);
      for (const d of p.details ?? []) if (d.prebuilt) console.log(`  ${d.detail}: ${d.prebuilt.used ? `batched from the prebuilt ${d.prebuilt.layout ? `${d.prebuilt.layout} ` : ''}buffer` : `laid by the page (${d.prebuilt.why})`}`);
      for (const d of p.diffs) console.log(`  differs: ${d}`);
    }
  }
  const bad = (p) => p && (p.diffs.length || p.pageerrors.length || p.matched !== p.attributes);
  if (bad(report.parity) || bad(report.ground_parity) || bad(report.yards_parity) || (report.pieces_parity ?? []).some(bad)) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
