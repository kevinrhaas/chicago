/**
 * GPU-compressed textures: one KTX2 loader for the whole renderer (T-2551, piece T-2582).
 *
 * A WebP, PNG or JPEG sheet is decoded on the CPU and uploaded as uncompressed RGBA8:
 * four bytes a texel, a third again for its mips. A Basis Universal `.ktx2` is
 * transcoded in a worker to the block format this GPU samples natively (ASTC or ETC2 on
 * a phone, BC7 or BC1 on a desktop) at half a byte to a byte a texel, and it stays that
 * size in GPU memory. `tools/ktx2_sheets.py` writes the files beside their sources.
 *
 * **One loader, one detection.** `initKTX2(renderer)` runs `detectSupport` once, at
 * boot, before any layer loads. Every GLTFLoader is handed the same instance through
 * `registerKTX2` so a `KHR_texture_basisu` GLB decodes on the same worker pool, and the
 * sheet loaders call `loadSheet`. The transcoder (`vendor/…/libs/basis/`, about 0.5 MB)
 * is fetched the first time a `.ktx2` is asked for, never at boot.
 *
 * **It degrades to the image path, never to a broken material.** `loadSheet` returns the
 * WebP/PNG/JPEG texture whenever the KTX2 path cannot serve: `initKTX2` was never called
 * (a tool harness importing one module), `?ktx2=0` (the kill switch, and the way to read
 * the before), a GPU that exposes no block format the transcoder targets, or a `.ktx2`
 * that did not arrive or would not transcode. The fallback is the exact texture this
 * module replaced, so the worst case is today's memory, not a missing roof.
 *
 * **One file, two residencies.** On the `light` texture tier (a phone, or a weak
 * desktop: device-profile.js `decide`) the top mip is dropped before upload, so a 1024²
 * sheet goes up as 512² and its chain — a quarter of the bytes from the same file, with
 * no second asset to ship or keep in step.
 * The shared GLB adapter applies this same device texture policy before delivery,
 * including residency re-decodes. Full retains every mip regardless of scene detail.
 */
import { publishedAssetAddress, fetchPublishedAssetBytes, hasPublishedAssetPointer } from './published-assets.js';
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

let loader = null;
let dropTopMip = false;

/**
 * T-4132: the most memory a transcoder thread's WebAssembly heap may grow to, in MB.
 *
 * three's Basis transcoder declares a 2 GB ceiling for its heap, and a browser sets aside
 * address space for that ceiling when the thread starts, though the thread itself holds
 * about 20 MB. On a 64-bit browser that costs nothing; on the 32-bit edition of Chrome
 * (Bill Tyre's PC, 2026-12-10), whose whole tab has about 3.5 GB of addresses, two threads
 * set aside about 1.5 GB between them and the tab died "Out of Memory" while 1904 loaded,
 * on the owner's test PC too once it ran that edition. The largest texture the town ships
 * is a 2048x3072 sheet, about 33 MB as RGBA with its mips, so 256 MB is ample room.
 */
export const TRANSCODER_HEAP_MAX_MB = 256;
export const TRANSCODER_HEAP_32_MB = 96;
let heapMaxMB = TRANSCODER_HEAP_MAX_MB;

/**
 * A copy of a WebAssembly module whose own memory may grow to at most `maxMB`, or the
 * module unchanged when it declares no such memory or already asks for less. Rewrites the
 * memory section's maximum in place, in as many bytes as it had, so nothing else moves.
 */
export function capWasmMemory(binary, maxMB = TRANSCODER_HEAP_MAX_MB) {
  const bytes = new Uint8Array(binary);
  if (bytes.length < 8 || bytes[0] !== 0 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) return binary;
  const leb = (at) => {
    let value = 0; let shift = 0; let i = at;
    for (;;) {
      if (i >= bytes.length || shift > 35) return null;
      const b = bytes[i++];
      value += (b & 0x7f) * 2 ** shift;
      shift += 7;
      if (!(b & 0x80)) return { value, end: i };
    }
  };
  let at = 8;
  while (at < bytes.length) {
    const id = bytes[at];
    const size = leb(at + 1);
    if (!size) return binary;
    if (id === 5) {
      const count = leb(size.end);
      if (!count || count.value !== 1) return binary;
      if (bytes[count.end] !== 1) return binary;            // no maximum, or shared/64-bit memory
      const initial = leb(count.end + 1);
      const max = initial && leb(initial.end);
      if (!max) return binary;
      const pages = Math.max(initial.value, Math.floor(maxMB * 16));   // 64 KB pages
      const width = max.end - initial.end;
      if (pages >= max.value || pages >= 2 ** (7 * width)) return binary;
      const out = bytes.slice();
      let v = pages;
      for (let i = initial.end; i < max.end; i++) {
        out[i] = (v & 0x7f) | (i < max.end - 1 ? 0x80 : 0);
        v = Math.floor(v / 128);
      }
      return out.buffer;
    }
    at = size.end + size.value;
  }
  return binary;
}

/**
 * T-4151: `?wasm-cap=0` starts the transcoder uncapped, as before T-4132: the before that
 * tools/measure_browser_room.mjs --self-test boots to prove the 32-bit gate can go red.
 */
const WASM_CAP_OFF = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('wasm-cap') === '0';

/** A KTX2Loader whose transcoder threads start under `capWasmMemory`'s ceiling. */
function newKTX2Loader() {
  const l = new KTX2Loader();
  if (typeof l.init !== 'function' || WASM_CAP_OFF) return l;
  const init = l.init.bind(l);
  let capped = false;
  l.init = function initCapped() {
    return init().then((r) => {
      if (!capped && this.transcoderBinary) {
        this.transcoderBinary = capWasmMemory(this.transcoderBinary, heapMaxMB);
        capped = true;
        ktx2State.transcoderHeapMaxMB = heapMaxMB;
      }
      return r;
    });
  };
  return l;
}
/**
 * T-4009: how long the transcoder threads are kept with no picture to read (null: for the visit),
 * set by main.js on a memory-saving device. Each is a script engine and a WebAssembly heap that
 * keep the size of the largest picture they read. Ended when idle, started again by the next one.
 */
let restAfterMs = null;
function restWhenIdle(pool) {
  if (!restAfterMs || pool.restWatch) return;
  pool.restWatch = setInterval(() => {
    if (pool.workerStatus || pool.queue.length) { pool.idleSince = 0; return; }
    const now = performance.now();
    pool.idleSince ||= now;
    if (now - pool.idleSince < restAfterMs) return;
    clearInterval(pool.restWatch);
    pool.restWatch = 0;
    pool.idleSince = 0;
    if (pool.workers.length) ktx2State.rested++;
    pool.dispose();
  }, 1000);
}
/** Watch a loader's pool from each picture it is handed. */
function restingPool(l) {
  if (!restAfterMs || !l.workerPool) return l;
  const send = l.workerPool.postMessage.bind(l.workerPool);
  l.workerPool.postMessage = (msg, transfer) => {
    l.workerPool.idleSince = 0;
    restWhenIdle(l.workerPool);
    return send(msg, transfer);
  };
  return l;
}
let rendererRef = null;
let glbLoader = null;

// T-4808. A cached page can suspend the idle timer. Return both sets of
// transcoder heaps before the next year asks for its own.
export function retireTextureWorkers() {
  for (const l of [loader, glbLoader]) {
    if (!l) continue;
    clearInterval(l.workerPool.restWatch);
    l.dispose();
  }
}

/** T-4132: transcoder threads asked for by initKTX2 (null = three's own default, 4). */
let workerLimit = null;
const lightGlbVariants = new WeakMap();
const pendingAliasTextures = new WeakMap();
/** What the boot found, for `__chicago4d.ktx2` and the memory meter's report. */
export const ktx2State = { enabled: false, reason: 'not initialised', dropTopMip: false, glb: 'shared',
  formats: null, rested: 0, sheets: { ktx2: 0, fallback: 0, gpuBytes: 0, failed: [] } };

/**
 * What a sheet holds on the GPU: a KTX2's transcoded blocks, every level it keeps; an
 * image's RGBA8 texels and a third again for the mips three generates. The memory
 * meter reads the sum (tools/measure_memory.mjs), so a before and after is one flag.
 */
export function sheetGpuBytes(tex) {
  if (tex.isCompressedTexture) return (tex.mipmaps ?? []).reduce((s, m) => s + (m.data?.byteLength ?? 0), 0);
  const img = tex.image;
  return Math.round((img?.width ?? 0) * (img?.height ?? 0) * (img?.depth ?? 1) * 4 * 4 / 3);   // T-4115: an array's layers
}

/** Does this GPU expose any block format the Basis transcoder can target? */
function anyTarget(cfg) {
  return !!cfg && ['astcSupported', 'etc2Supported', 'etc1Supported', 'bptcSupported',
    'dxtSupported', 'pvrtcSupported'].some((k) => cfg[k]);
}

/**
 * Called once from main.js with the live renderer. `textures` is the device profile's
 * texture tier; `disabled` is the `?ktx2=0` kill switch.
 */
export function initKTX2(renderer, { textures = 'full', disabled = false, workers = null, browser32 = false, restAfter = null } = {}) {
  heapMaxMB = browser32 ? TRANSCODER_HEAP_32_MB : TRANSCODER_HEAP_MAX_MB;
  dropTopMip = textures === 'light';
  // T-4132: transcoder threads, each a script engine and a WebAssembly heap of its own in
  // the tab. three's default is 4; a memory-saving device (main.js `lowMem`) asks for fewer.
  workerLimit = Number.isFinite(workers) && workers >= 1 ? Math.floor(workers) : null;
  ktx2State.workers = workerLimit ?? 4;
  ktx2State.dropTopMip = dropTopMip;
  restAfterMs = restAfter > 0 ? restAfter : null;
  rendererRef = renderer;
  if (disabled) { ktx2State.reason = 'off (?ktx2=0)'; return null; }
  try {
    const l = restingPool(newKTX2Loader());
    if (workerLimit) l.setWorkerLimit(workerLimit);
    l.detectSupport(renderer);
    const cfg = l.workerConfig;
    ktx2State.formats = Object.keys(cfg || {}).filter((k) => cfg[k]).map((k) => k.replace('Supported', ''));
    if (!anyTarget(cfg)) {
      // Transcoding to RGBA8 would cost what the image path costs, after a 0.5 MB
      // transcoder download and a worker. Not worth it; keep the image path.
      ktx2State.reason = 'no compressed format on this GPU';
      l.dispose();
      return null;
    }
    loader = l;
    ktx2State.enabled = true;
    ktx2State.reason = 'on';
  } catch (err) {
    ktx2State.reason = `detectSupport failed — ${err.message}`;
  }
  return loader;
}

/**
 * Hand a KTX2 loader to a GLTFLoader, so a KHR_texture_basisu GLB decodes.
 *
 * Since T-2595 a textured web GLB REQUIRES the extension: it carries no PNG or JPEG to
 * fall back to, so a GLTFLoader with no KTX2 loader cannot open it at all. A sheet has
 * its image path; a GLB does not. So where the shared loader is off — `?ktx2=0`, or a
 * GPU with no block format — the GLB loader gets one of its own that transcodes every
 * texture to RGBA8, so the kill switch reads uncompressed storage rather than a
 * missing house. The same device texture policy applies there: Light drops mip 0
 * for both block-compressed and RGBA GLB textures; full texture profiles keep it.
 */
export function registerKTX2(gltfLoader) {
  const l = loader || rgbaGlbLoader();
  if (l) gltfLoader.setKTX2Loader(glbTextureLoader(l, dropTopMip));
  return gltfLoader;
}

/** Isolate delivered mip descriptors from the transcoder cache on every profile.
 * Light also drops mip0, matching library sheets; Full keeps every byte and size.
 * Clone before trimming or release: the cached full texture must stay full.
 * The encoded-image record keeps this adapter, so a residency refill gets the same
 * mip layout as the original decode, never a full chain in half-sized slots.
 */
function glbTextureLoader(source, reduce) {
  return {
    load(url, onLoad, onProgress, onError) {
      const deliver = (texture) => {
        let variant = texture;
        if (reduce) {
          let light = lightGlbVariants.get(texture);
          if (!light) {
            light = texture.clone();
            light.source = new THREE.Source(texture.source.data);
            // Three clones the mip array, not its descriptors. Residency releases
            // descriptor.data after upload; isolate that mutation from the full cache.
            light.mipmaps = texture.mipmaps.map((level) => ({ ...level }));
            dropTop(light);
            light.needsUpdate = true;
            lightGlbVariants.set(texture, light);
          }
          variant = light;
        }
        // Share the selected source for Three's GPU cache, while isolating each
        // delivery's descriptors from the retained variant and other deliveries.
        const delivered = variant.clone();
        delivered.mipmaps = variant.mipmaps.map((level) => ({ ...level }));
        forgetSettledTranscodes(source);
        onLoad(delivered);
      };
      // GLTFLoader retains the logical GLB directory. Only exact catalogue sheets
      // move, with bytes verified before the native transcoder sees its buffer.
      if (!hasPublishedAssetPointer()) return source.load(url, deliver, onProgress, onError);
      publishedAssetAddress(url).then(async ({ alias }) => {
        if (!alias) return source.load(url, deliver, onProgress, onError);
        const { source: address } = await publishedAssetAddress(url);
        let pending = pendingAliasTextures.get(source);
        if (!pending) { pending = new Map(); pendingAliasTextures.set(source, pending); }
        const key = address.href;
        let decoded = pending.get(key);
        if (!decoded) {
          // Native FileLoader coalesces concurrent URL reads; retain that same
          // buffer/transcode/Source sharing at the verified-byte boundary.
          decoded = fetchPublishedAssetBytes(url).then((bytes) => new Promise((resolve, reject) => {
            source.parse(bytes, resolve, reject);
          }));
          pending.set(key, decoded);
          const clear = () => { if (pending.get(key) === decoded) pending.delete(key); };
          decoded.then(clear, clear);
        }
        return decoded.then(deliver);
      }).catch((error) => { if (onError) onError(error); else console.error(error); });
    },
  };
}

function rgbaGlbLoader() {
  if (glbLoader || !rendererRef) return glbLoader;
  try {
    const l = restingPool(newKTX2Loader());
    if (workerLimit) l.setWorkerLimit(workerLimit);
    l.detectSupport(rendererRef);
    // No block format: the transcoder falls through to RGBA32 for every texture.
    for (const k of Object.keys(l.workerConfig || {})) l.workerConfig[k] = false;
    glbLoader = l;
    ktx2State.glb = 'rgba8';
  } catch (err) {
    ktx2State.glb = `unavailable — ${err.message}`;
  }
  return glbLoader;
}

/**
 * T-2743: three's WorkerPool keeps the resolver of each worker's LAST task until
 * that worker takes another, and the resolver holds the worker's reply: every
 * transcoded level of that sheet, the top one `dropTop` let go included. So the
 * last sheet through each worker stayed in memory twice over (7.5 MB on the 1904
 * phone when the leaf atlas came last). An idle worker's resolver has already
 * run; dropping it changes nothing but what the page keeps.
 */
function forgetSettledTranscodes(l) {
  const pool = l?.workerPool;
  if (!pool?.workersResolve) return;
  for (let i = 0; i < pool.workersResolve.length; i++) {
    if (!(pool.workerStatus & (1 << i))) pool.workersResolve[i] = null;
  }
}

/** The light tier's residency: upload from mip 1, a quarter of the bytes. */
function dropTop(tex) {
  if (!dropTopMip || tex.userData?.ktx2DroppedMip0 || !(tex.mipmaps?.length > 1)) return tex;
  tex.mipmaps = tex.mipmaps.slice(1);
  const { width, height } = tex.mipmaps[0];
  // T-4115: an array texture (the interiors' material layers) keeps its layers
  tex.image = { width, height, depth: tex.image?.depth ?? 1 };
  tex.userData.ktx2DroppedMip0 = true;
  return tex;
}

/**
 * One library sheet: the `.ktx2` where this GPU can take it, else the image at
 * `fallbackUrl` through `imageLoader` (a THREE.TextureLoader). `srgb` tags colour;
 * every data map (normal, ORM) stays linear. The caller sets wrap and anisotropy on
 * whichever comes back — both are plain `THREE.Texture`s to a material.
 */
export async function loadSheet(ktx2Url, fallbackUrl, imageLoader, { srgb = false } = {}) {
  const tex = await loadCompressed(ktx2Url, { srgb });
  if (tex) {
    countSheet(tex);
    return tex;
  }
  return loadFallback(fallbackUrl, imageLoader, { srgb });
}

/**
 * The `.ktx2` alone, or null wherever `loadSheet` would fall back — for a sheet whose
 * fallback is not an image but a map the page derives (the wall relief's `orl`,
 * T-2588), so the caller decides what to do instead. Uncounted: the caller counts
 * what it keeps with `countSheet`, so a pair abandoned half-loaded is not billed.
 */
export async function loadCompressed(ktx2Url, { srgb = false } = {}) {
  if (!loader || !ktx2Url) return null;
  try {
    const tex = await loader.loadAsync(ktx2Url);
    // The file records its own transfer function, and KTX2Loader reads it; this
    // only asserts what the caller expects, so a mislabelled file reads as itself.
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.userData.ktx2 = true;
    dropTop(tex);
    forgetSettledTranscodes(loader);
    return tex;
  } catch (err) {
    ktx2State.sheets.failed.push(`${ktx2Url.split('/').pop()}: ${err.message}`);
    return null;
  }
}

/** Bill a sheet the page keeps to the boot's report: `ktx2` or `fallback`, and its GPU bytes. */
export function countSheet(tex) {
  if (tex.userData?.ktx2) ktx2State.sheets.ktx2 += 1;
  else ktx2State.sheets.fallback += 1;
  ktx2State.sheets.gpuBytes += sheetGpuBytes(tex);
}

async function loadFallback(fallbackUrl, imageLoader, { srgb }) {
  ktx2State.sheets.fallback += 1;
  const tex = await imageLoader.loadAsync(fallbackUrl);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  ktx2State.sheets.gpuBytes += sheetGpuBytes(tex);
  return tex;
}

/** `foo_orm.webp` → `foo_orm.ktx2`, `foo_orm_web.jpg` → `foo_orm.ktx2`: the converter's names. */
export function ktx2Beside(url) {
  return String(url).replace(/(_web)?\.(webp|png|jpe?g)$/i, '.ktx2');
}
