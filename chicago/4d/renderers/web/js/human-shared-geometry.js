// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-shared-geometry.js — T-4326 (People H41): a stream the people's levels carry byte for
 * byte alike is held and uploaded once.
 *
 * Most of the 35 figures are one MakeHuman hm08 body under their clothes, so at one level their
 * skin carries the same triangle list, map coordinates and skin weights, and hair of one kind the
 * same triangle list. Each GLB is its own parse, so before this every source's copy was its own
 * BufferAttribute and its own GPU buffer: tools/human_upload_ledger.mjs, walking ten laps past
 * all 35 figures, found 2,768 identical geometry buffers (15.07 MiB) resident twice at once.
 *
 * `shareSteps(root, owner)` runs once a source is parsed and worked as cloth (humans.js
 * createHumanAssets, before anyone clones it): each geometry's `index`, `uv`, `skinIndex` and
 * `skinWeight` that holds the same bytes, type, item size, normalisation, usage and GPU type as
 * one already held by a live source is replaced by that one. Nothing is computed: the stream a
 * figure draws reads exactly the bytes it read before, so every picture is the same. Positions,
 * normals and morph targets stay each source's own, because the variation, fitting and cloth
 * passes give each person their own.
 *
 * WHO FREES A SHARED STREAM. three.js frees a stream's GPU buffer when ANY geometry it has drawn
 * is disposed while holding it (WebGLGeometries onGeometryDispose), and a geometry still drawing
 * the stream keeps a vertex-array binding to the freed buffer while three uploads a second copy.
 * So `release(owner, geometries)`, called just before a source is disposed:
 *   - while another live source still holds a stream, takes it out of this source's geometries
 *     and of their varied copies (variedCopiesOf, below) before they are disposed, so the
 *     stream stays resident for the others and for anything that borrowed it from them;
 *   - when this source is the stream's last holder, leaves it attached, so this source's own
 *     disposal frees it. If the stream was uploaded but none of the geometries that hold it were
 *     ever drawn (the figure that drew it went first), it is carried out on another geometry of
 *     this source that was drawn, under a name of its own; failing that, on the next drawn
 *     source to be let go (`orphans`). A stream never uploaded needs nothing.
 *
 * The streams are immutable after this point: every later pass that changes one (variation,
 * mouth, hands, photo heads, seats) builds a geometry of its own and borrows the rest, and lets go
 * of what it borrowed before disposing (human-variation.js disposePrivateVariations,
 * human-skin.js releaseSeatedEyes, human-mouth.js joinJaws). tools/test_human_upload_ledger.mjs
 * walks the real store and holds the saving, a clean GPU after everything is let go, and no
 * stream freed while a drawn geometry still holds it.
 */

/** The streams shared: a source's own fitting has already run; nothing after writes them. */
export const SHARED_STREAMS = Object.freeze(['index', 'uv', 'skinIndex', 'skinWeight']);

/**
 * Whether three.js has drawn `geometry`, and so will free the buffers it holds when it is
 * disposed: WebGLGeometries.get adds its own `onGeometryDispose` listener on the first draw
 * (three r185, renderers/web/vendor/three-0.185.1; pinned by tools/test_human_upload_ledger.mjs).
 */
export function rendererHolds(geometry) {
  const list = geometry?._listeners?.dispose;
  return Array.isArray(list) && list.some((f) => f?.name === 'onGeometryDispose');
}

const streamOf = (g, name) => (name === 'index' ? g?.index : g?.attributes?.[name]) ?? null;

function detach(g, name, a) {
  if (name === 'index') { if (g.index === a) g.setIndex(null); }
  else if (g.attributes?.[name] === a) g.deleteAttribute(name);
}

function shareable(a) {
  return a?.isBufferAttribute === true && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute
    && ArrayBuffer.isView(a.array) && a.array.length > 0 && !(a.updateRanges?.length);
}

const shapeOf = (name, a) => [name, a.array.constructor.name, a.itemSize, a.normalized === true, a.array.length,
  a.usage, a.gpuType ?? ''].join('|');

/** The same bytes: word by word where both views allow it. */
export function sameBytes(x, y) {
  if (x === y) return true;
  if (x.byteLength !== y.byteLength) return false;
  const words = x.byteOffset % 4 === 0 && y.byteOffset % 4 === 0 && x.byteLength % 4 === 0;
  const A = words ? new Uint32Array(x.buffer, x.byteOffset, x.byteLength / 4) : new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  const B = words ? new Uint32Array(y.buffer, y.byteOffset, y.byteLength / 4) : new Uint8Array(y.buffer, y.byteOffset, y.byteLength);
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return false;
  return true;
}

function geometriesOf(root) {
  const out = new Set();
  root?.traverse?.((node) => { if (node.geometry) out.add(node.geometry); });
  return out;
}

/**
 * THE VARIED COPIES OF A SOURCE GEOMETRY. human-variation.js applyVariationSteps gives a person
 * their own body and garments by building a geometry that borrows the source's streams (its
 * variantGeometry) and keeps it in its page-long cache until disposeVariants frees it with the
 * source. The share must take its streams out of those copies too before they are disposed, so
 * humans.js notes here, as each figure's variation is fitted, which geometry each of its skinned
 * meshes was given in place of which source (`sourcesOf` before, `noteVariedCopies` after).
 * A private photo head (scene.userData.chiPrivatePhotoGeometries) is not one: it is its actor's,
 * and disposePrivateVariations lets go of what it borrowed itself.
 */
const variedCopies = new WeakMap();   // source geometry -> Set<varied copy>

/** Each skinned mesh of a clone and the geometry it draws now, before its variation is fitted. */
export function sourcesOf(scene) {
  const out = new Map();
  scene?.traverse?.((o) => { if (o.isSkinnedMesh && o.geometry) out.set(o, o.geometry); });
  return out;
}

/** After the variation: each mesh now drawing a geometry of its own in place of its source. */
export function noteVariedCopies(scene, sources) {
  const own = scene?.userData?.chiPrivatePhotoGeometries ?? null;
  for (const [mesh, src] of sources ?? []) {
    const g = mesh.geometry;
    if (!g || g === src || own?.has(g)) continue;
    let set = variedCopies.get(src);
    if (!set) variedCopies.set(src, (set = new Set()));
    set.add(g);
  }
}

/** The varied copies made of a source geometry so far: they borrow its streams and go with it. */
export function variedCopiesOf(g) {
  const set = variedCopies.get(g);
  return set ? [...set] : [];
}

/** After disposeVariants has freed them with their sources. */
export function forgetVariedCopies(geometries) {
  for (const g of geometries ?? []) variedCopies.delete(g);
}

/**
 * One store's shared streams. `borrowersOf(geometry)` lists the copies made of a source geometry
 * that hold its streams and are disposed with it (variedCopiesOf); `holds` is
 * rendererHolds (a test passes the ledger's own).
 */
export function createGeometryShare({ borrowersOf = () => [], holds = rendererHolds } = {}) {
  const shapes = new Map();     // shape -> [entry]
  const owned = new Map();      // owner (the store's entry) -> Set<entry>
  let orphans = [];             // uploaded streams whose holders were never drawn
  let nextFree = 0;
  const stats = { joined: 0, joined_bytes: 0, kept: 0, freed_on_carrier: 0, orphaned: 0 };

  function unpool(entry) {
    const list = shapes.get(entry.shape);
    const k = list ? list.indexOf(entry) : -1;
    if (k >= 0) list.splice(k, 1);
    if (list && !list.length) shapes.delete(entry.shape);
  }
  function watch(entry) {
    const a = entry.attr, before = a.onUploadCallback;
    a.onUploadCallback = function sharedStreamUploaded() { entry.uploaded = true; return before?.call(this); };
  }
  function holding(entry, geometries) {
    const out = [];
    for (const g of geometries) {
      if (streamOf(g, entry.name) === entry.attr) out.push(g);
      for (const v of borrowersOf(g) ?? []) if (v && streamOf(v, entry.name) === entry.attr) out.push(v);
    }
    return out;
  }
  // Carry `streams` out on `carrier`, a drawn geometry about to be disposed: three frees every
  // attribute a drawn geometry holds when it goes.
  function carry(carrier, streams) {
    for (const a of streams) carrier.setAttribute(`_chiSharedFree${nextFree++}`, a);
    stats.freed_on_carrier += streams.length;
  }

  return {
    stats,
    /** How many distinct streams are pooled now, and how many of them more than one source holds. */
    get pooled() {
      let streams = 0, sharedNow = 0;
      for (const list of shapes.values()) for (const e of list) { streams++; if (e.owners.size > 1) sharedNow++; }
      return { streams, shared: sharedNow, orphans: orphans.length };
    },
    /** One stream at a time (humans.js runs it in slices), for a parsed, worked source. */
    *shareSteps(root, owner) {
      for (const g of geometriesOf(root)) for (const name of SHARED_STREAMS) {
        const a = streamOf(g, name);
        if (!shareable(a)) continue;
        const shape = shapeOf(name, a);
        let list = shapes.get(shape);
        if (!list) shapes.set(shape, (list = []));
        let entry = list.find((e) => e.attr === a) ?? list.find((e) => sameBytes(e.attr.array, a.array));
        if (!entry) {
          entry = { attr: a, name, shape, owners: new Map(), uploaded: false };
          watch(entry);
          list.push(entry);
        } else if (entry.attr !== a) {
          if (name === 'index') g.setIndex(entry.attr); else g.setAttribute(name, entry.attr);
          stats.joined++; stats.joined_bytes += a.array.byteLength;
        }
        let mine = entry.owners.get(owner);
        if (!mine) entry.owners.set(owner, (mine = new Set()));
        mine.add(g);
        let set = owned.get(owner);
        if (!set) owned.set(owner, (set = new Set()));
        set.add(entry);
        yield;
      }
    },
    /** Before `owner`'s geometries (all of `geometries`, and their variants) are disposed. */
    release(owner, geometries) {
      const all = [...geometries];
      for (const g of geometries) for (const v of borrowersOf(g) ?? []) if (v) all.push(v);
      const carrier = all.find((g) => holds(g)) ?? null;
      const due = [];
      for (const entry of owned.get(owner) ?? []) {
        const own = holding(entry, entry.owners.get(owner) ?? []);
        entry.owners.delete(owner);
        let survivors = false;
        for (const gs of entry.owners.values()) if (holding(entry, gs).length) { survivors = true; break; }
        if (survivors) {
          for (const g of own) detach(g, entry.name, entry.attr);
          stats.kept++;
          continue;
        }
        unpool(entry);
        for (const [other] of entry.owners) owned.get(other)?.delete(entry);
        entry.owners.clear();
        if (entry.uploaded && !own.some((g) => holds(g))) due.push(entry.attr);
      }
      owned.delete(owner);
      if (carrier) { carry(carrier, [...orphans, ...due]); orphans = []; }
      else if (due.length) { orphans.push(...due); stats.orphaned += due.length; }
    },
  };
}
