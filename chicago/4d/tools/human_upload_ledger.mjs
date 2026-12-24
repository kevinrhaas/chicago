#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326 (People H41): count what the people's levels upload to the GPU along a walked
// route, loop after loop, and which of those uploads are the same bytes twice.
//
//   node tools/human_upload_ledger.mjs [--loops 10] [--assets a,b,...] [--json FILE|-]
//
// What runs for real, unedited: humans.js's own asset store (createHumanAssets, sliced
// from the file as the other human tests do), its LOD choice (chooseHumanLod) and park
// time (PARK_S), three.js r185's GLTFLoader with the Meshopt decoder on the committed
// GLBs in assets/humans/web, the page's shared-picture cache (shared-images.js) and
// scene-loader.js's disposeLoadedAsset. Each figure is drawn as a SkeletonUtils clone of
// its level, the way HumanActor clones it, and keeps the levels it has drawn parked for
// PARK_S, letting all of them go out of range, as HumanActor.setLod/prune do.
//
// What is modelled rather than run: the GPU. The ledger keys an upload the way
// WebGLRenderer does (a BufferAttribute object per vertex stream and index, a geometry's
// morph targets, and a texture `source` with its sampler cache key) and frees it on
// geometry or texture `dispose`, as three's WebGLGeometries / WebGLTextures do. It hashes
// every upload's bytes, so it can say when the GPU holds identical immutable bytes twice
// at once (duplicate resident) or uploads bytes again that it held before (re-upload).
// Like three, it registers a geometry on its first draw, under a listener of three's own
// name (human-shared-geometry.js rendererHolds reads it), and a geometry drawn again whose
// stream was freed under it is a stale binding (three keeps drawing the freed buffer through
// the geometry's vertex-array object and uploads a second copy): counted, and held at zero.
// After the last lap every figure is let go, and the GPU must hold nothing.
//
// Not run here (stated in every report): the cloth and tailoring passes (human-drape.js
// and its siblings), the person's own variation (human-variation.js), strand hair, hats,
// shadows and skeleton bone textures. They run on the page after the parse, so the
// geometry the page uploads for a close figure is not byte-for-byte the GLB's; what is
// counted here is the store and loader layer every level goes through first.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { imageSize, gpuBytes } from './human_lod_cost.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(APP, 'renderers/web/vendor/three-0.185.1');
const JS = path.join(APP, 'renderers/web/js');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

let hooked = false;
export async function runtime() {
  if (!hooked) {
    registerHooks({ resolve(spec, ctx, next) {
      if (spec === 'three') return { url: pathToFileURL(path.join(ENGINE, 'three.module.js')).href, shortCircuit: true };
      if (spec.startsWith('three/addons/')) return { url: pathToFileURL(path.join(ENGINE, spec.slice(6))).href, shortCircuit: true };
      return next(spec, ctx);
    } });
    hooked = true;
  }
  globalThis.self ??= globalThis;
  // The page decodes pictures with createImageBitmap; here a "bitmap" is the picture's
  // size and digest, read from its own bytes, which is all the ledger needs of it.
  globalThis.createImageBitmap ??= async (blob) => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    const size = imageSize(bytes);
    if (!size) throw new Error('unreadable picture');
    return { ...size, sha256: sha(bytes), closed: false, close() { this.closed = true; } };
  };
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const shared = await import(pathToFileURL(path.join(JS, 'shared-images.js')).href);
  const geometryShare = await import(pathToFileURL(path.join(JS, 'human-shared-geometry.js')).href);
  const { variantsOf } = await import(pathToFileURL(path.join(JS, 'human-variation.js')).href);
  await MeshoptDecoder.ready;
  return { THREE, GLTFLoader, MeshoptDecoder, clone, shared, geometryShare, variantsOf };
}

/** A named piece of a source file, from `begin` to just before `end`, with its exports unexported. */
function slice(source, begin, end, label) {
  const a = source.indexOf(begin), b = source.indexOf(end, a + begin.length);
  if (a < 0 || b < 0) throw new Error(`${label}: cannot find ${JSON.stringify(begin)} .. ${JSON.stringify(end)}; the seam moved`);
  return source.slice(a, b).replace(/^export /gm, '');
}

/** humans.js's asset store, LOD choice and park time, and scene-loader.js's disposal, as they are. */
export async function pageSeams(rt) {
  const humans = fs.readFileSync(path.join(JS, 'humans.js'), 'utf8');
  const loaderSrc = fs.readFileSync(path.join(JS, 'scene-loader.js'), 'utf8');
  const lod = new Function('THREE', `${slice(humans, 'export const HUMAN_TIERS', '\n/**\n * The LOD to draw', 'humans.js constants')}
${slice(humans, 'export function chooseHumanLod(', '\n/** § 2', 'humans.js chooseHumanLod')}
return { chooseHumanLod, PARK_S, DRAW_M };`)(rt.THREE);
  const disposeLoadedAsset = new Function('releaseSharedImage',
    `${slice(loaderSrc, 'export function disposeLoadedAsset(', '\nasync function getJSON', 'scene-loader.js disposeLoadedAsset')}\nreturn disposeLoadedAsset;`)(rt.shared.releaseSharedImage);
  const noop = () => {};
  const steps = function* () {};
  const deps = {
    THREE: rt.THREE, GLTFLoader: rt.GLTFLoader, registerKTX2: (l) => l,
    // The page's own flag that skips the cloth passes; the fittings below are stand-ins too.
    globalThis: { CHICAGO_NO_DRAPE: true },
    shareImageSources: rt.shared.shareImageSources,
    createCheckpoint: () => () => null,
    loadMeshoptDecoder: async () => rt.MeshoptDecoder,
    disposeLoadedAsset, disposeVariants: noop,
    createGeometryShare: rt.geometryShare.createGeometryShare, variantsOf: rt.variantsOf,
    readPersonTable: noop, loadVariationKit: async () => null, SCENE_PERSONS: [],
    dressCollars: noop, easeSeats: noop, fitCoats: noop, fitSleeves: noop, tailor1835: noop, easeCloth: noop,
    fitRegulars: noop, markTies: noop, fitFrockCoat: noop, fitGown: noop, fitWaist: noop, hemSkirts: noop,
    engraveSilver: noop, splitLapelSilk: noop, cutSackSkirts: noop,
    drapeGarmentsSteps: steps, fairOuterSteps: steps, refineTrimsSteps: steps, settleOnBodySteps: steps,
    layOverSteps: steps, tuckPitsSteps: steps, bindLayersSteps: steps, cullHiddenSteps: steps, coverGlovedHandsSteps: steps,
  };
  const createHumanAssets = new Function(...Object.keys(deps),
    `${slice(humans, 'export function createHumanAssets(', '/** Hit proxy:', 'humans.js createHumanAssets')}\nreturn createHumanAssets;`)(...Object.values(deps));
  return { ...lod, createHumanAssets, disposeLoadedAsset };
}

const TEXTURE_SLOTS = (m) => Object.values(m).filter((v) => v?.isTexture);
const cacheKey = (t) => [t.wrapS, t.wrapT, t.wrapR || 0, t.magFilter, t.minFilter, t.anisotropy, t.internalFormat, t.format,
  t.type, t.generateMipmaps, t.premultiplyAlpha, t.flipY, t.unpackAlignment, t.colorSpace].join();
const arrayBytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);

/**
 * The GPU as three.js keys it. `draw(root)` uploads what a frame of `root` would need and
 * is not resident; `dispose` events free it. Every upload is hashed, by kind.
 */
export class UploadLedger {
  constructor() {
    this.resident = new Map();      // key object -> { kind, bytes, hash }
    this.byHash = new Map();        // hash -> resident count
    this.everHashes = new Set();
    this.textureUsers = new Map();  // `${sourceId}|${cacheKey}` -> { users:Set<Texture>, entry }
    this.sourceIds = new WeakMap(); this.nextSource = 1;
    this.registered = new Set();    // geometries drawn and not yet disposed (three's WebGLGeometries)
    this.bound = new WeakMap();     // geometry -> keys its vertex-array binding holds
    this.counts = this.fresh();
  }
  fresh() { return { uploads: 0, upload_bytes: 0, reuploads: 0, reupload_bytes: 0, duplicate_resident: 0, duplicate_resident_bytes: 0,
    geometry_uploads: 0, texture_uploads: 0, morph_uploads: 0, stale_bindings: 0, stale_binding_bytes: 0, reupload_by_stream: {} }; }
  take() { const c = this.counts; this.counts = this.fresh(); return c; }
  get residentBytes() { let n = 0; for (const e of this.resident.values()) n += e.bytes; return n; }
  get residentByKind() { const o = { geometry: 0, morph: 0, texture: 0 }; for (const e of this.resident.values()) o[e.kind] += e.bytes; return o; }
  /** Identical bytes held twice at this moment, by kind: [copies beyond the first, their bytes]. */
  duplicatesNow() {
    const groups = new Map();
    for (const e of this.resident.values()) { const g = groups.get(e.hash) ?? { n: 0, bytes: e.bytes, kind: e.kind }; g.n++; groups.set(e.hash, g); }
    const out = { geometry: [0, 0], morph: [0, 0], texture: [0, 0] };
    for (const g of groups.values()) if (g.n > 1) { out[g.kind][0] += g.n - 1; out[g.kind][1] += (g.n - 1) * g.bytes; }
    return out;
  }
  upload(key, kind, bytes, hash, label = kind) {
    const c = this.counts;
    c.uploads++; c.upload_bytes += bytes; c[`${kind}_uploads`]++;
    if ((this.byHash.get(hash) ?? 0) > 0) { c.duplicate_resident++; c.duplicate_resident_bytes += bytes; }
    else if (this.everHashes.has(hash)) {
      c.reuploads++; c.reupload_bytes += bytes;
      const stream = kind === 'texture' ? 'texture' : label.slice(label.lastIndexOf(':') + 1);
      c.reupload_by_stream[stream] = (c.reupload_by_stream[stream] ?? 0) + bytes;
    }
    this.everHashes.add(hash);
    this.byHash.set(hash, (this.byHash.get(hash) ?? 0) + 1);
    this.resident.set(key, { kind, bytes, hash, label });
  }
  /** Identical geometry bytes held more than once now, by stream (index, uv, normal, ...): [extra copies, their bytes]. */
  duplicateStreams() {
    const groups = new Map();
    for (const e of this.resident.values()) {
      if (e.kind !== 'geometry') continue;
      const g = groups.get(e.hash) ?? { n: 0, bytes: e.bytes, stream: e.label.slice(e.label.lastIndexOf(':') + 1) };
      g.n++; groups.set(e.hash, g);
    }
    const out = {};
    for (const g of groups.values()) if (g.n > 1) { const o = (out[g.stream] ??= [0, 0]); o[0] += g.n - 1; o[1] += (g.n - 1) * g.bytes; }
    return out;
  }
  /** The largest groups of identical bytes resident more than once now, by what holds them. */
  topDuplicates(n = 8) {
    const groups = new Map();
    for (const e of this.resident.values()) {
      const g = groups.get(e.hash) ?? { kind: e.kind, bytes: e.bytes, copies: 0, labels: new Set() };
      g.copies++; g.labels.add(e.label); groups.set(e.hash, g);
    }
    // Fold groups by what holds them (material and stream), the thing a fix would share.
    const byLabel = new Map();
    for (const g of groups.values()) {
      if (g.copies < 2) continue;
      const label = [...g.labels].sort().join(' | ');
      const row = byLabel.get(label) ?? { label, kind: g.kind, groups: 0, extra_copies: 0, extra_bytes: 0 };
      row.groups++; row.extra_copies += g.copies - 1; row.extra_bytes += (g.copies - 1) * g.bytes;
      byLabel.set(label, row);
    }
    return [...byLabel.values()].sort((a, b) => b.extra_bytes - a.extra_bytes || a.label.localeCompare(b.label)).slice(0, n);
  }
  free(key) {
    const e = this.resident.get(key);
    if (!e) return;
    this.resident.delete(key);
    this.byHash.set(e.hash, this.byHash.get(e.hash) - 1);
  }
  geometry(g, holder = 'mesh') {
    const attrs = [['index', g.index], ...Object.entries(g.attributes)].filter(([, a]) => a);
    const bound = this.bound.get(g) ?? new Set();
    this.bound.set(g, bound);
    const known = this.registered.has(g);
    for (const [name, a] of attrs) {
      const key = a.isInterleavedBufferAttribute ? a.data : a;
      if (this.resident.has(key)) { bound.add(key); continue; }
      if (known && bound.has(key)) { this.counts.stale_bindings++; this.counts.stale_binding_bytes += key.array.byteLength; }
      bound.add(key);
      this.upload(key, 'geometry', key.array.byteLength, sha(arrayBytes(key.array)), `${holder}:${name}`);
      key.onUploadCallback?.();   // as WebGLAttributes createBuffer does
    }
    const morphs = Object.values(g.morphAttributes ?? {}).flat();
    if (morphs.length && !this.resident.has(g.morphAttributes)) {
      const h = createHash('sha256'); let bytes = 0;
      for (const a of morphs) { h.update(arrayBytes(a.array)); bytes += a.array.byteLength; }
      this.upload(g.morphAttributes, 'morph', bytes, h.digest('hex'), `${holder}:morph`);
    }
    if (!known) {
      // three.js r185 WebGLGeometries: registered on the first draw, and on dispose every stream
      // the geometry holds THEN is freed, whoever else holds it.
      const ledger = this;
      this.registered.add(g);
      g.addEventListener('dispose', function onGeometryDispose() {
        for (const a of [g.index, ...Object.values(g.attributes)].filter(Boolean)) ledger.free(a.isInterleavedBufferAttribute ? a.data : a);
        ledger.free(g.morphAttributes);
        g.removeEventListener('dispose', onGeometryDispose);
        ledger.registered.delete(g);
        ledger.bound.delete(g);
      });
    }
  }
  texture(t) {
    if (!t.source?.data) return;
    let id = this.sourceIds.get(t.source);
    if (!id) { id = this.nextSource++; this.sourceIds.set(t.source, id); }
    const key = `${id}|${cacheKey(t)}`;
    let slot = this.textureUsers.get(key);
    if (!slot) {
      const img = t.source.data;
      slot = { users: new Set(), token: {} };
      this.textureUsers.set(key, slot);
      this.upload(slot.token, 'texture', gpuBytes(img.width, img.height), img.sha256 ?? `source:${id}`, `texture ${img.width}x${img.height}`);
    }
    if (slot.users.has(t)) return;
    slot.users.add(t);
    t.addEventListener('dispose', () => {
      slot.users.delete(t);
      if (!slot.users.size) { this.free(slot.token); this.textureUsers.delete(key); }
    });
  }
  draw(root) {
    root.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      this.geometry(o.geometry, [].concat(o.material)[0]?.name || 'unnamed');
      for (const m of [].concat(o.material)) if (m) for (const t of TEXTURE_SLOTS(m)) this.texture(t);
    });
  }
}

/**
 * Figures stood about a block, the visitor walking a ring round it at a walking pace.
 * Deterministic: figure k of n stands at angle 2πk/n, off the ring by OFFSETS_M[k mod 6]
 * (inside where negative), so between them every level band (12, 30, 60 m on the full
 * tier) and the 140 m draw edge is crossed both ways on every lap.
 */
export const OFFSETS_M = Object.freeze([-4, 6, -18, 25, -45, 70]);
export function routePlan({ assets, ringM = 60, speed = 1.4, stepS = 0.5 }) {
  const figures = assets.map((asset, k) => {
    const a = (2 * Math.PI * k) / assets.length, r = ringM + OFFSETS_M[k % OFFSETS_M.length];
    return { asset, x: r * Math.cos(a), z: r * Math.sin(a) };
  });
  const loopS = (2 * Math.PI * ringM) / speed;
  const steps = Math.round(loopS / stepS);
  return { figures, loopS, stepS, steps, at: (i) => { const a = (2 * Math.PI * (i % steps)) / steps; return { x: ringM * Math.cos(a), z: ringM * Math.sin(a) }; } };
}

/**
 * Whether GPU memory levels off: after the first lap (the warm-up, when every source is
 * first met), the resident bytes at each lap's end and each lap's peak stay within
 * `limit` of the second lap's.
 */
export function plateau(laps, limit = 0.05) {
  const after = laps.slice(1);
  const spread = (k) => {
    if (!after.length) return 0;
    const base = after[0][k];
    return Math.max(...after.map((l) => Math.abs(l[k] - base))) / Math.max(1, base);
  };
  const resident = spread('resident_bytes'), peak = spread('peak_bytes');
  return { warmup_laps: 1, limit, resident_spread: resident, peak_spread: peak, within_5_percent: after.length > 0 && resident <= limit && peak <= limit };
}

/** Walk `loops` laps; after each lap, what is resident and what was uploaded during it. */
export async function walk({ loops = 10, assets, tier = 'full', ringM = 60 } = {}) {
  const rt = await runtime();
  const page = await pageSeams(rt);
  const loader = new rt.GLTFLoader();
  const store = page.createHumanAssets({
    assetBase: pathToFileURL(path.join(APP, 'assets') + path.sep), loader,
    fetchImpl: async (href) => {
      const bytes = fs.readFileSync(fileURLToPath(href));
      return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
    },
  });
  const ledger = new UploadLedger();
  const plan = routePlan({ assets, ringM });
  let clock = 0, parses = 0;
  const parsed = new Set();
  const actors = plan.figures.map((f) => ({ ...f, lod: -1, body: null, parked: new Map() }));
  const teardown = (actor, body) => { body.scene.removeFromParent(); store.release(actor.asset, body.lod); };
  async function level(actor, lod) {
    const gltf = await store.acquire(actor.asset, lod);
    if (!parsed.has(gltf)) { parsed.add(gltf); parses++; }
    return { lod, scene: rt.clone(gltf.scene) };
  }
  const laps = [];
  for (let lap = 1; lap <= loops; lap++) {
    let peak = 0;
    for (let s = 0; s < plan.steps; s++, clock += plan.stepS) {
      const eye = plan.at(s);
      const pending = [];
      for (const actor of actors) {
        const d = Math.hypot(actor.x - eye.x, actor.z - eye.z);
        const want = page.chooseHumanLod(d, tier, actor.lod);
        if (want < 0) {
          // Out of range: HumanActor lets every level go (prune(true)), the drawn one too.
          if (actor.body) teardown(actor, actor.body);
          for (const body of actor.parked.values()) teardown(actor, body);
          actor.parked.clear(); actor.body = null; actor.lod = -1;
          continue;
        }
        if (want !== actor.lod) {
          const from = actor.body;
          actor.lod = want;
          const parked = actor.parked.get(want);
          if (parked) { actor.parked.delete(want); actor.body = parked; }
          else pending.push(level(actor, want).then((body) => { actor.body = body; }));
          if (from) { from.parkedAt = clock; actor.parked.set(from.lod, from); }
        }
        // HumanActor.prune: a parked level unused for PARK_S is let go.
        for (const [lod, body] of actor.parked) if (clock - body.parkedAt > page.PARK_S) { actor.parked.delete(lod); teardown(actor, body); }
      }
      if (pending.length) await Promise.all(pending);
      for (const actor of actors) if (actor.body) ledger.draw(actor.body.scene);
      peak = Math.max(peak, ledger.residentBytes);
    }
    const dup = ledger.duplicatesNow();
    laps.push({ lap, ...ledger.take(), resident_bytes: ledger.residentBytes, resident_by_kind: ledger.residentByKind, peak_bytes: peak,
      duplicate_resident_now: dup, sources_loaded: store.loaded.length });
    if (lap === loops) Object.assign(laps[laps.length - 1], { largest_duplicates: ledger.topDuplicates(), duplicate_streams_now: ledger.duplicateStreams() });
  }
  const shared_geometry = store.sharedGeometry ?? null;
  // Everyone goes out of range at once: every level, drawn and parked, is let go.
  for (const actor of actors) {
    if (actor.body) teardown(actor, actor.body);
    for (const body of actor.parked.values()) teardown(actor, body);
    actor.parked.clear(); actor.body = null; actor.lod = -1;
  }
  await new Promise((resolve) => setImmediate(resolve));
  const end = ledger.take();
  const after_release = { resident_bytes: ledger.residentBytes, resident_by_kind: ledger.residentByKind, sources_loaded: store.loaded.length,
    stale_bindings: end.stale_bindings, shared_geometry: store.sharedGeometry ?? null };
  return {
    schema: 'human_upload_ledger_v1',
    route: { loops, tier, ring_m: ringM, figures: plan.figures.length, lap_s: Math.round(plan.loopS), step_s: plan.stepS, park_s: page.PARK_S },
    parses, laps, shared_geometry, after_release,
    plateau: plateau(laps),
    modelled: 'GPU uploads keyed as three.js r185 WebGLRenderer keys them; cloth/tailoring passes, person variation, strand hair, hats and bone textures not run',
  };
}

function nonFixtureAssets() {
  const dir = path.join(APP, 'assets/humans/web');
  return [...new Set(fs.readdirSync(dir).map((f) => /^([a-z0-9_]+)\.lod[0-3]\.glb$/.exec(f)?.[1]).filter((a) => a && a !== 'c4d_fixture'))].sort();
}

const MiB = (n) => (n / 1048576).toFixed(2);
async function main(argv) {
  const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
  const assets = opt('--assets') ? opt('--assets').split(',') : nonFixtureAssets();
  const report = await walk({ loops: Number(opt('--loops', 10)), assets, tier: opt('--tier', 'full') });
  const out = opt('--json');
  if (out) { const text = JSON.stringify(report, null, 1) + '\n'; if (out === '-') process.stdout.write(text); else fs.writeFileSync(out, text); }
  if (out === '-') return 0;
  const r = report.route;
  console.log(`${r.figures} figures, ${r.loops} laps of ${r.lap_s} s at a walk (ring ${r.ring_m} m, tier ${r.tier}, PARK_S ${r.park_s} s); ${report.parses} parses`);
  for (const l of report.laps) {
    console.log(`lap ${String(l.lap).padStart(2)}: ${l.uploads} uploads ${MiB(l.upload_bytes)} MiB; re-uploads ${l.reuploads} (${MiB(l.reupload_bytes)} MiB); stale bindings ${l.stale_bindings}; `
      + `duplicate-resident uploads ${l.duplicate_resident} (${MiB(l.duplicate_resident_bytes)} MiB); resident ${MiB(l.resident_bytes)} MiB, peak ${MiB(l.peak_bytes)} MiB; `
      + `identical bytes held twice now: geometry ${l.duplicate_resident_now.geometry[0]} (${MiB(l.duplicate_resident_now.geometry[1])} MiB), textures ${l.duplicate_resident_now.texture[0]}`);
  }
  for (const d of report.laps.at(-1).largest_duplicates ?? []) {
    console.log(`  held twice after the last lap: ${d.label} — ${d.extra_copies} extra copies in ${d.groups} groups, ${MiB(d.extra_bytes)} MiB`);
  }
  const sg = report.shared_geometry;
  if (sg) console.log(`shared streams (human-shared-geometry.js): ${sg.joined} joined (${MiB(sg.joined_bytes)} MiB of parsed copies dropped for the one already held), ${sg.kept} kept for another source at a release, ${sg.freed_on_carrier} freed on a carrier, ${sg.orphaned} orphaned; ${sg.streams} pooled now, ${sg.shared} held by more than one source`);
  const ar = report.after_release;
  console.log(`after everyone is let go: ${MiB(ar.resident_bytes)} MiB resident (${ar.sources_loaded} sources loaded, ${ar.stale_bindings} stale bindings)`);
  const p = report.plateau;
  console.log(`plateau after ${p.warmup_laps} warm-up lap: resident within ${(p.resident_spread * 100).toFixed(2)}%, peak within ${(p.peak_spread * 100).toFixed(2)}% -> ${p.within_5_percent ? 'within 5%' : 'NOT within 5%'}`);
  console.log(`modelled: ${report.modelled}`);
  const stale = report.laps.reduce((n, l) => n + l.stale_bindings, 0) + ar.stale_bindings;
  return p.within_5_percent && ar.resident_bytes === 0 && stale === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
