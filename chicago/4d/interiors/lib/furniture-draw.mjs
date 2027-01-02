// T-4116: an installed interior's furniture and dressing on the page, drawn from the shared
// model kit (models.mjs, interiors/furniture/models.json).
//
// The kit's models are built once a page, a model at a time as a building first needs it, into
// shared BufferGeometries (one a model and class, every role's colour in its vertex colours) that
// no building owns: a building's release leaves them (userData.sharedKit). A building draws each
// (model, class) its rooms hold as ONE THREE.InstancedMesh: true GPU instancing, a draw on any
// GL, whatever the count. Its instances carry their matrices (the plan's frame: the building's
// group is that frame) and their kind's tint (instanceColor). Each view (cells.mjs visibleRooms)
// the instances of the rooms in view are packed to the front and the rest left undrawn
// (`count`), and a draw with none in view is hidden; past the draws the rooms leave under the
// interior's ceiling (models.mjs DRAWS_INSIDE, T-4056's phone), the draws that look smallest from
// the eye are left out first (models.mjs drawsInView).
//
// three is handed in, as batched.mjs takes it. The materials are the rooms' own classes by name
// (the page's materialFor), copied once a class with vertex colours on, so a texture bound to a
// class is the furniture's too.

import { loadLandmarkDetail, makeLandmarkGeometry } from './landmark-detail.mjs';
import { furnitureDetail } from './furniture-view.mjs';
export { fitLandmarkView } from './furniture-view.mjs';
import { CLOTH_KEY, CLOTH_NAMES, PRINT_NAMES, clothBytes, clothPatch } from './cloth-patterns.mjs';
import { PRINT_BASE, PRINT_MAX, printLayout } from './prints.mjs';
import { buildModel, drawsInView, DRAWS_INSIDE, DRAWS_INSIDE_BY_TIER, drawsInsideFor, CONTACT, CONTACT_MASK, CONTACT_SHAPE, WEAR, classesOf, tintOf, FIT_ACROSS, FIT_OUT, RUN_MIN } from './models.mjs';

export { DRAWS_INSIDE, DRAWS_INSIDE_BY_TIER, drawsInsideFor };
/** The printed papers' words and setting, for the page that paints them (interior-prints.js). */
export * as PRINTS from './prints.mjs';

/**
 * The page's model kit: shared geometry, built on demand.
 *
 * A generated piece (models.json model `glb`: { file, source }, the period-furniture collection,
 * 2026-12-18) is drawn from its GLB where the page hands in `generated` ({ base: the URL its
 * files are under, hosted: true to fetch them from the media host instead (glb.media), load(url) -> Promise of a glTF (GLTFLoader's answer), on() -> whether this
 * device draws them }). preload(ids) fetches the GLBs of the models a building holds before it is
 * installed, so furnitureOf stays synchronous; a model whose GLB is not there (not loaded, failed,
 * a phone) keeps its procedural model, which is always built, so nothing is ever missing.
 */
/** A generated piece's region tint: its instance colour on the texels whose base-colour alpha is under 0.75. */
/** How far a generated piece drawn at its own size may pass the plan's footprint: across (its
 * neighbours sit beside it) a little, out from the wall (the room is in front of it) more. */
export { FIT_ACROSS, FIT_OUT, RUN_MIN };
/** The fit of a generated piece that knows its own size (models.json glb.size), else null. */
export function fitOf(spec) {
  const g = spec?.glb?.size;
  if (!g) return null;
  const fit = { nw: spec.size[0], nd: spec.size[2], W: g[0], D: g[2], run: runOf(spec) };
  // A museum chair can stand in for a smaller seat in a fitted row. The matrix's
  // Y scale is the slot height divided by the procedural model's nominal height.
  if (spec.glb.fit_height) fit.heightRatio = spec.size[1] / g[1];
  if (spec.glb.bay) Object.assign(fit, { bay: true, overlap: spec.glb.bay.overlap ?? 0, H: g[1] });   // T-4587: one bay repeated along the slot (fitBays)
  return fit;
}
/**
 * A long piece's run (models.json glb.run {ends_m}, T-4580): a pew, bench, table or bench of
 * desks stands in a slot from 2.4 to 7.2 m long, and one scale would leave it short in a long
 * slot or shrink it whole in a short one. Its ends (ends_m of its own length at each end: a pew's
 * end panels, a table's legs) are drawn at their own size, and only its plain middle (seat, back,
 * top, stretcher) is drawn to the slot's length. { half: half its own length, end } in metres, or null.
 */
export function runOf(spec) {
  const r = spec?.glb?.run, W = spec?.glb?.size?.[0];
  return r && W ? { half: W / 2, end: Math.min(r.ends_m, 0.45 * W) } : null;
}
/**
 * A generated piece's instance matrix from the plan's (models.mjs instancesOf: columns x across
 * scaled to the footprint's width over the model's, y up scaled to its height, z out to its
 * depth, then the place): the same place and facing, one scale for all three axes, 1 (its own
 * size) unless that passes the footprint by more than FIT_ACROSS across or FIT_OUT out from the
 * wall, so a piece is never squashed and never much larger than the slot cleared for it. A
 * piece hung flat on a wall (footprint under 0.1 m deep) is fitted across only.
 */
export function fitGenerated(src, so, out, oo, fit) {
  const ax = Math.hypot(src[so], src[so + 2]), az = Math.hypot(src[so + 8], src[so + 10]);
  const w = ax * fit.nw, d = az * fit.nd;
  let s = Math.min(1, fit.nd < 0.1 ? Infinity : FIT_OUT * d / fit.D), k = 1;
  if (fit.heightRatio) s = Math.min(s, src[so + 5] * fit.heightRatio);
  // a run (runOf) fills its slot's length: its x column carries the stretch k, which the
  // vertex shader (runPatch) spends on the middle alone; too short a slot scales it whole
  const r = fit.run;
  if (r && r.half * w / (s * fit.W) - r.end >= RUN_MIN * (r.half - r.end)) k = w / (s * fit.W);
  else s = Math.min(s, FIT_ACROSS * w / fit.W);
  const ux = ax ? src[so] / ax : 1, uz = ax ? src[so + 2] / ax : 0, nx = az ? src[so + 8] / az : 0, nz = az ? src[so + 10] / az : 1;
  out[oo] = ux * s * k; out[oo + 1] = 0; out[oo + 2] = uz * s * k; out[oo + 3] = 0;
  out[oo + 4] = 0; out[oo + 5] = s; out[oo + 6] = 0; out[oo + 7] = 0;
  out[oo + 8] = nx * s; out[oo + 9] = 0; out[oo + 10] = nz * s; out[oo + 11] = 0;
  out[oo + 12] = src[so + 12]; out[oo + 13] = src[so + 13]; out[oo + 14] = src[so + 14]; out[oo + 15] = 1;
}
/** T-4587: how many whole bays of a generated piece drawn as one bay (models.json glb.bay: a
 * counter's, back bar's or shelving's four-to-six-foot section) fill a slot `w` metres long: the
 * nearest whole number, at least one, so each bay is stretched or shrunk along the run by under
 * half a bay. Bays overlap by `overlap` of their width (glb.bay.overlap: the top's overhang past
 * the body at both ends, so the bodies abut and the tops lap). */
export function baysIn(w, W, overlap = 0) {
  return Math.max(1, Math.round((w - W * overlap) / (W * (1 - overlap))));
}
/** The bays of every instance of a draw (its instance capacity). */
export function bayCount(matrix, instances, fit) {
  let n = 0;
  for (const i of instances) n += baysIn(Math.hypot(matrix[i * 16], matrix[i * 16 + 2]) * fit.nw, fit.W, fit.overlap ?? 0);
  return n;
}
/** How much higher every other bay stands (m), so two lapped tops never share a plane and flicker. */
export const BAY_LIFT_M = 0.003;
/**
 * T-4587: a long run (a shop counter, a bar, a back bar, shelving: 1.5 to 7 m in the plan) drawn
 * from a generated piece made as ONE bay: the bay repeated end to end along the slot, never one
 * piece stretched. baysIn bays, the bodies abutting and the tops lapped by glb.bay.overlap, all
 * scaled along the run alike so the run ends where the plan's does, and up and out from the wall
 * as fitGenerated scales a piece (its own size, unless that passes the footprint's depth by more
 * than FIT_OUT); every other bay a hair taller (BAY_LIFT_M). Writes the bays' matrices from
 * `out[oo]` and answers how many.
 */
export function fitBays(src, so, out, oo, fit) {
  const ax = Math.hypot(src[so], src[so + 2]), az = Math.hypot(src[so + 8], src[so + 10]);
  const f = fit.overlap ?? 0, w = ax * fit.nw, d = az * fit.nd, n = baysIn(w, fit.W, f);
  const sx = w / (fit.W * (n * (1 - f) + f)), pitch = fit.W * (1 - f) * sx, bw = fit.W * sx;
  const s = Math.min(1, fit.nd < 0.1 ? 1 : FIT_OUT * d / fit.D);
  const ux = ax ? src[so] / ax : 1, uz = ax ? src[so + 2] / ax : 0, nx = az ? src[so + 8] / az : 0, nz = az ? src[so + 10] / az : 1;
  for (let j = 0; j < n; j++) {
    const o = oo + j * 16, along = -w / 2 + bw / 2 + j * pitch, sy = j % 2 && fit.H ? s * (1 + BAY_LIFT_M / (fit.H * s)) : s;
    out[o] = ux * sx; out[o + 1] = 0; out[o + 2] = uz * sx; out[o + 3] = 0;
    out[o + 4] = 0; out[o + 5] = sy; out[o + 6] = 0; out[o + 7] = 0;
    out[o + 8] = nx * s; out[o + 9] = 0; out[o + 10] = nz * s; out[o + 11] = 0;
    out[o + 12] = src[so + 12] + ux * along; out[o + 13] = src[so + 13]; out[o + 14] = src[so + 14] + uz * along; out[o + 15] = 1;
  }
  return n;
}
export function regionPatch(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
#if defined( USE_MAP ) && ( defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) )
	diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, 1.0 - smoothstep( 0.65, 0.85, sampledDiffuseColor.a ) );
#else
	#include <color_fragment>
#endif
	diffuseColor.a = opacity;`);
}

/**
 * A run's vertex patch (T-4580): the instance matrix's x column is k times its y column (the
 * stretch fitGenerated set); a vertex in an end keeps its own distance from that end, one in the
 * middle is spread over the length left between the ends, and both are divided by k, which the
 * matrix then multiplies back. Normals are bent to match. `run` is runOf's, in the model's metres.
 */
export function runPatch(run) {
  return (shader) => {
    shader.uniforms.genRun = { value: [run.half, run.end] };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec2 genRun;
vec2 genRunK() {
#ifdef USE_INSTANCING
	float k = length( instanceMatrix[ 0 ].xyz ) / max( length( instanceMatrix[ 1 ].xyz ), 1e-6 );
#else
	float k = 1.0;
#endif
	return vec2( k, ( genRun.x * k - genRun.y ) / max( genRun.x - genRun.y, 1e-4 ) );
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
	{ vec2 gr = genRunK(); objectNormal.x *= abs( position.x ) <= genRun.x - genRun.y ? gr.x / gr.y : gr.x; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	{ vec2 gr = genRunK(); float gh = genRun.x - genRun.y, ga = abs( transformed.x );
	  transformed.x = sign( transformed.x ) * ( ga <= gh ? ga * gr.y : gh * gr.y + ga - gh ) / gr.x; }`);
  };
}

/** How far past its procedural model's footprint a generated piece may reach, scaled to its height. */
export const FIT_SPILL = 1.15;

export function createModelKit(THREE, kit, generated = null, { finishes = false, year = null, paintPrints = null, releasePrints = null } = {}) {
  const geos = new Map();   // model id -> Map cls -> BufferGeometry
  const glbs = new Map();   // model id -> Promise, then { geometry, material, triangles, bytes } or null
  let bytes = 0, triangles = 0, glbBytes = 0, glbTriangles = 0;
  let cloth = null;   // T-4581: { texture, bytes } once the patterns are drawn (setCloth)
  // the year's printed papers (prints.mjs): one 8-bit picture, painted (`paintPrints(year)`, the
  // page's) when a building that hangs one is first furnished; blank paper until it is
  let prints = null, printsBytes = 0, printsAsked = null, disposed = false;
  const printUniforms = () => {
    if (prints) return prints;
    const texture = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    texture.name = 'interior_prints';
    prints = { uPrint: { value: texture }, uPrintTexels: { value: new THREE.Vector2(1, 1) },
      uPrintCell: { value: Array.from({ length: PRINT_MAX }, () => new THREE.Vector4(0, 0, 1, 1)) },
      uPrintInk: { value: Array.from({ length: PRINT_MAX }, () => new THREE.Vector2(0, CLOTH_NAMES.length)) } };
    const laid = printLayout(year);
    laid.cells.forEach((c, i) => {
      prints.uPrintCell.value[i].set(c.x / laid.w, c.y / laid.h, c.w / laid.w, c.h / laid.h);
      prints.uPrintInk.value[i].y = CLOTH_NAMES.length + PRINT_NAMES.indexOf(c.print.kind);
    });
    return prints;
  };
  function setPrints(p) {
    if (!p?.data || disposed) return;
    const u = printUniforms(), t = u.uPrint.value;
    t.dispose();   // another size: the one texel's storage goes
    t.image = { data: p.data, width: p.w, height: p.h };
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    releasePrints?.(t);
    t.needsUpdate = true;
    u.uPrintTexels.value.set(p.w, p.h);
    p.heads.forEach((h, i) => { u.uPrintInk.value[i].x = h; });
    printsBytes = Math.round(p.w * p.h * 4 / 3);
  }
  const drawsGenerated = () => !!generated && (typeof generated.on !== 'function' || generated.on());
  /** Where a piece's GLB is fetched (2026-12-20): the published page takes it from the media host
   * (generated.hosted: models.json hosting.public_base + glb.media, content-addressed and immutable, so the
   * collection stays out of the site's size budget); a local tool from the repo's own files under base. */
  const glbUrl = (spec) => (generated.hosted && kit.hosting?.public_base && spec.glb.media
    ? new URL(spec.glb.media, kit.hosting.public_base) : new URL(spec.glb.file, generated.base)).href;
  // one geometry and one material out of the GLB's scene, normalised to the model's size box
  // (x across, y up from 0, z from back to the front at +z), so the plan's matrices place it as
  // they place the procedural model; its own proportions kept
  function fromGltf(gltf, spec) {
    const meshes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (meshes.length !== 1) throw new Error(`a generated piece holds ${meshes.length} meshes, not one`);
    const m = meshes[0], geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (spec.glb.turn) geometry.rotateY(spec.glb.turn * Math.PI / 180);   // made lying across its slot
    geometry.computeBoundingBox();
    const b = geometry.boundingBox, ext = new THREE.Vector3().subVectors(b.max, b.min);
    const [nw, nh, nd] = spec.size;
    geometry.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    // one scale, never squashed: the model's height, unless that would take it more than FIT_SPILL
    // past the model's footprint (the plan clears that footprint for it)
    // a piece that knows its own size (glb.size, metres: its museum height) is drawn at it, and
    // each instance fits it to the slot (fitGenerated); else one scale into the model's box
    const k = spec.glb.size ? spec.glb.size[1] / ext.y : Math.min(nh / ext.y, FIT_SPILL * nw / ext.x, FIT_SPILL * nd / ext.z);
    geometry.scale(k, k, k);
    geometry.deleteAttribute('color');
    geometry.computeBoundingSphere();
    geometry.name = `interior_generated:${spec.glb.file}`;
    geometry.userData.sharedKit = true;
    const material = m.material.clone();
    material.name = `interior_generated:${spec.glb.file}`;
    material.vertexColors = false;
    // its colour region (polish_regions.py: the base colour's alpha, the frame 1): the instance
    // colour tints only the region, so a room may re-colour a sofa's cloth and keep its wood.
    // Set as an interiorSurface so lit.mjs's lit copy runs it first, as it runs a surfaced class's.
    // the run's half length as drawn (the GLB's own width at its height), not as recorded
    const run = runOf(spec) && { half: k * ext.x / 2, end: Math.min(runOf(spec).end, 0.45 * k * ext.x) }, patches = [];
    if (spec.glb.regions?.length) patches.push(['region', regionPatch]);
    if (run) patches.push(['run', runPatch(run)]);
    if (patches.length) {
      const key = 'generated-' + patches.map(([k]) => k).join('+');
      const patch = (shader) => { for (const [, p] of patches) p(shader); };
      material.interiorSurface = { key, patch };
      material.onBeforeCompile = patch;
      material.customProgramCacheKey = () => key;
    }
    let tb = 0;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const t = material[k];
      if (t?.image?.width) tb += t.image.width * t.image.height * 4 * 4 / 3;   // RGBA8 with its mips
    }
    const ab = Object.values(geometry.attributes).reduce((a, x) => a + x.array.byteLength, 0) + (geometry.index?.array.byteLength ?? 0);
    const tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
    return { geometry, material, triangles: tris, bytes: ab + tb, top: k * ext.y, companions: new Map() };
  }
  function geometryOf(id, cls) {
    if (!geos.has(id)) {
      // A4 (finish.mjs): where the page asks (1871), a role's finish rides a byte a vertex
      const m = buildModel(kit, id, { finish: finishes }), out = new Map();
      for (const p of m.parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
        g.setAttribute('color', new THREE.BufferAttribute(p.color, 3));
        if (p.finish) g.setAttribute('ipFinish', new THREE.BufferAttribute(p.finish, 1));
        g.setIndex(new THREE.BufferAttribute(p.index, 1));
        g.computeBoundingSphere();
        g.name = `interior_model:${id}:${p.cls}`;
        g.userData.sharedKit = true;
        out.set(p.cls, g);
      }
      bytes += m.bytes; triangles += m.triangles;
      geos.set(id, out);
    }
    return geos.get(id).get(cls) ?? null;
  }
  // T-4912: reductions belong to the shared model, never to a single room.
  // Expand a level only if it actually comes into view.
  let reductions = null;
  function detailOf(id) {
    const g = generatedOf(id);
    if (!g || !reductions) return [];
    return g.levels ??= reductions(kit.models[id], g.geometry).map(indices => ({
      triangles: indices.length / 3,
      get geometry() {
        if (!this.buffer) {
          this.buffer = makeLandmarkGeometry(THREE, g.geometry, indices);
          for (const a of Object.values(this.buffer.attributes)) glbBytes += a.array.byteLength;
        }
        return this.buffer;
      },
    }));
  }
  /** Fetch the GLBs of these model ids (those that have one), once each; never rejects. */
  function preload(ids, landmark = false) {
    if (disposed || !drawsGenerated()) return Promise.resolve();
    const wait = [];
    if (landmark && !reductions) wait.push(loadLandmarkDetail().then(fn => { reductions = fn; }));
    for (const id of ids ?? []) {
      const spec = kit.models[id];
      if (!spec?.glb?.file) continue;
      if (!glbs.has(id)) {
        const url = glbUrl(spec);
        glbs.set(id, Promise.resolve().then(() => generated.load(url)).then((gltf) => {
          if (disposed) return null;
          const g = fromGltf(gltf, spec);
          glbBytes += g.bytes; glbTriangles += g.triangles;
          glbs.set(id, g);
          return g;
        }).catch((error) => {
          if (disposed) return null;
          generated.problems?.push(`interior generated piece ${id}: ${error?.message ?? error}`);
          glbs.set(id, null);
          return null;
        }));
      }
      const v = glbs.get(id);
      if (v && typeof v.then === 'function') wait.push(v);
    }
    return Promise.all(wait).then(() => undefined);
  }
  /** The loaded GLB of a model ({ geometry, material }), or null: drawn procedurally. */
  function generatedOf(id) {
    const v = glbs.get(id);
    return v && typeof v.then !== 'function' && drawsGenerated() ? v : null;
  }
  /** T-4581: take the cloth's pattern array (cloth-patterns.mjs clothPatterns' answer) as one texture array. */
  function setCloth(p) {
    if (cloth || !p?.data) return;
    const texture = new THREE.DataArrayTexture(p.data, p.size, p.size, p.depth);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;   // a rug seen low across the floor
    texture.needsUpdate = true;
    texture.name = 'interior_cloth_patterns';
    cloth = { texture, bytes: clothBytes(p.size) };
  }
  return {
    kit, geometryOf, preload, generatedOf, detailOf, setCloth, printUniforms,
    /** Have the year's printed papers painted, once; the promise settles when they are drawn or cannot be. */
    wantPrints() {
      return (printsAsked ??= paintPrints ? Promise.resolve().then(() => paintPrints(year)).then(setPrints)
        .catch((error) => { generated?.problems?.push(`interiors: printed papers: ${error?.message ?? error}`); }) : Promise.resolve());
    },
    /** The printed papers under way or painted: a promise, or null while no building has hung one. */
    get printsAsked() { return printsAsked; },
    /** T-4581: the cloth patterns' texture array, or null until they are drawn. */
    get cloth() { return cloth?.texture ?? null; },
    /** What the models built so far hold (CPU; the GPU holds as much again once drawn). */
    get bytes() { return bytes + (cloth?.bytes ?? 0) + printsBytes; },
    get models() { return geos.size; },
    get triangles() { return triangles; },
    /** What the generated pieces loaded so far hold: { models, bytes (GPU, textures with mips), triangles }. */
    get generated() { return { models: [...glbs.values()].filter((v) => v && typeof v.then !== 'function').length, bytes: glbBytes, triangles: glbTriangles }; },
    dispose() {
      for (const m of geos.values()) for (const g of m.values()) g.dispose();
      for (const v of glbs.values()) if (v && typeof v.then !== 'function') {
        v.geometry.dispose(); v.material.dispose();
        for (const level of v.levels ?? []) level.buffer?.dispose();
        for (const g of v.companions.values()) g?.dispose();
      }
      cloth?.texture.dispose(); cloth = null;
      prints?.uPrint.value.dispose(); prints = null; printsBytes = 0; disposed = true;
      geos.clear(); glbs.clear(); bytes = 0; triangles = 0; glbBytes = 0; glbTriangles = 0;
    },
  };
}

/**
 * A building's furniture: one InstancedMesh a draw of `inst` (models.mjs instancesOf, the job's
 * `furniture`), every instance packed and drawn until the first show(). `materialFor(cls)` is the
 * page's material for a class. Answers { meshes, contact, show(rooms, eye, allowance) -> draws made,
 * dropped (the draws left out at the last show), dispose() }.
 */
export function furnitureOf(THREE, modelKit, inst, materialFor, renderOrder = 0, landmark = false) {
  const own = new Map();
  const materialOf = (cls) => {
    if (!own.has(cls)) {
      const base = materialFor(cls), m = base.clone();
      // T-4075: clone() keeps neither the library's patch nor its program key (surfaces.mjs apply
      // sets the class's colour white and draws its albedo in that patch): without them a surfaced
      // class's furniture drew white, and lit.mjs, which chains `interiorSurface`, saw none
      if (base.interiorSurface) {
        m.interiorSurface = base.interiorSurface;
        m.onBeforeCompile = base.onBeforeCompile;
        m.customProgramCacheKey = base.customProgramCacheKey;
      }
      m.vertexColors = true;
      m.name = `${m.name || cls}_furniture`;
      own.set(cls, m);
    }
    return own.get(cls);
  };
  // T-4581: a patterned draw's material (one a model: its cloth box and plane are uniforms of it),
  // the class's material with the pattern dyeing its diffuse colour after the scan; and its own
  // geometry, sharing the kit's attributes, with the instances' [layer, scheme] (aCloth)
  const clothMats = new Map(), clothGeos = [];
  const clothMaterialOf = (cls, model) => {
    const key = `${cls}|${model}`;
    if (!clothMats.has(key)) {
      const base = materialOf(cls), m = base.clone(), scan = base.interiorSurface ?? null;
      const g = modelKit.geometryOf(model, cls);
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox, fam = modelKit.kit.models[model]?.family;
      const params = { texture: modelKit.cloth, min: b.min.clone(), ext: new THREE.Vector3().subVectors(b.max, b.min),
        plane: fam === 'flat' || fam === 'drape' ? 0 : 1, prints: modelKit.printUniforms() };
      const patch = (shader, renderer) => { scan ? scan.patch(shader, renderer) : base.onBeforeCompile?.(shader, renderer); clothPatch(shader, params); };
      const surfaceKey = (scan?.key ?? '') + '+' + CLOTH_KEY;
      m.interiorSurface = { ...(scan ?? {}), key: surfaceKey, patch };
      m.onBeforeCompile = patch;
      m.customProgramCacheKey = () => surfaceKey;
      m.vertexColors = true;
      m.name = `${base.name}_cloth`;
      clothMats.set(key, m);
    }
    return clothMats.get(key);
  };
  const clothGeometry = (base, n) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    g.setIndex(base.index);
    g.boundingSphere = base.boundingSphere;
    g.setAttribute('aCloth', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.name = `${base.name}:cloth`;
    clothGeos.push(g);
    return g;
  };
  const colour = new THREE.Color();
  // a generated piece is one draw (its first class's), its own geometry and textured material,
  // untinted unless its kit entry asks (`glb.tint`); its model's other class draws are not made
  const firstOf = new Map();
  inst.draws.forEach((d, k) => { if (!firstOf.has(d.model)) firstOf.set(d.model, k); });
  const genOf = (d, k) => (modelKit.generatedOf ? modelKit.generatedOf(d.model) : null) && firstOf.get(d.model) === k ? modelKit.generatedOf(d.model) : null;
  const meshes = inst.draws.map((d, k) => {
    const gen = genOf(d, k), off = !gen && !!modelKit.generatedOf?.(d.model);
    const n = d.instances.length;
    const fit = gen ? fitOf(modelKit.kit.models[d.model]) : null;
    const cap = fit?.bay ? bayCount(inst.instances.matrix, d.instances, fit) : n;
    const patterned = !gen && !!d.cloth && !!modelKit.cloth;
    const geo = gen ? gen.geometry : patterned ? clothGeometry(modelKit.geometryOf(d.model, d.cls), cap) : modelKit.geometryOf(d.model, d.cls);
    if (patterned) d = { ...d, tints: d.ctints };
    if (patterned && d.cloth.some((v, i) => i % 2 === 0 && v >= PRINT_BASE)) modelKit.wantPrints();
    const mesh = new THREE.InstancedMesh(geo, gen ? gen.material : patterned ? clothMaterialOf(d.cls, d.model) : materialOf(d.cls), cap);
    mesh.name = `interior_furniture:${d.model}:${d.cls}`;
    mesh.renderOrder = renderOrder;
    mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.frustumCulled = false;   // the rooms' portals cull it (cells.mjs); its bounds move as the view packs it
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // a generated piece takes its own region tints (models.mjs regionTintOf), or none
    const tints = gen ? (d.gtints ?? null) : d.tints, tinted = !!tints;
    if (gen) d = { ...d, tints: tints ?? d.tints, fit };
    for (let j = 0; j < cap; j++) {
      const t = d.tints.subarray((j % n) * 3, (j % n) * 3 + 3);
      mesh.setColorAt(j, tinted ? colour.setRGB(t[0], t[1], t[2]) : colour.setRGB(1, 1, 1));
    }
    mesh.userData.furniture = { draw: k, model: d.model, cls: d.cls, shown: null, generated: !!gen, off, tinted, d, cloth: patterned };
    pack(mesh, d, null);
    return mesh;
  });
  // a generated piece's procedural companions (models.json glb.with: a stove's pipe and hearth
  // plate), drawn on its instances with their own classes' tints from the kit
  inst.draws.forEach((d, k) => {
    const gen = genOf(d, k), withId = gen ? modelKit.kit.models[d.model]?.glb?.with : null;
    if (!withId) return;
    for (const [cls] of classesOf(modelKit.kit, withId)) {
      // the companion as built for the procedural model's height, set down (or up) to the GLB's own top
      if (!gen.companions.has(cls)) {
        const base = modelKit.geometryOf(withId, cls);
        const g = base?.clone().translate(0, gen.top - modelKit.kit.models[withId].size[1], 0) ?? null;
        if (g) { g.userData.sharedKit = true; g.name = `${base.name}:on_generated`; }
        gen.companions.set(cls, g);
      }
      const geo = gen.companions.get(cls);
      if (!geo) continue;
      const n = d.fit?.bay ? bayCount(inst.instances.matrix, d.instances, d.fit) : d.instances.length, mesh = new THREE.InstancedMesh(geo, materialOf(cls), n);
      mesh.name = `interior_furniture:${withId}:${cls}`;
      mesh.renderOrder = renderOrder;
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const t = tintOf(modelKit.kit, withId, cls, classesOf(modelKit.kit, withId).get(cls), null);
      for (let j = 0; j < n; j++) mesh.setColorAt(j, colour.setRGB(t[0], t[1], t[2]));
      mesh.userData.furniture = { draw: k, model: withId, cls, shown: null, generated: false, off: false, tinted: false, companion: true, d };
      pack(mesh, d, null);
      meshes.push(mesh);
    }
  });
  // the instances of the rooms in `rooms` (null: all) to the front, matrix and tint alike
  function pack(mesh, d, rooms) {
    const im = mesh.instanceMatrix.array, ic = mesh.instanceColor?.array;
    const ac = mesh.userData.furniture?.cloth ? mesh.geometry.attributes.aCloth : null;
    let n = 0;
    for (let j = 0; j < d.instances.length; j++) {
      const i = d.instances[j];
      if (rooms && !rooms.has(inst.instances.room[i])) continue;
      // T-4587: a bay piece writes its bays, all with the instance's tint
      const k = d.fit?.bay ? fitBays(inst.instances.matrix, i * 16, im, n * 16, d.fit) : 1;
      if (d.fit && !d.fit.bay) fitGenerated(inst.instances.matrix, i * 16, im, n * 16, d.fit);
      else if (!d.fit) im.set(inst.instances.matrix.subarray(i * 16, i * 16 + 16), n * 16);
      if (d.fit && inst.instances.drawn) for (let b = 0; b < k; b++) {   // T-4529: off the wall it would stand through
        im[(n + b) * 16 + 12] += inst.instances.drawn[i * 2]; im[(n + b) * 16 + 14] += inst.instances.drawn[i * 2 + 1];
      }
      if (ic && mesh.userData.furniture?.tinted !== false) for (let b = 0; b < k; b++) ic.set(d.tints.subarray(j * 3, j * 3 + 3), (n + b) * 3);
      if (ac) for (let b = 0; b < k; b++) ac.array.set(d.cloth.subarray(j * 2, j * 2 + 2), (n + b) * 2);
      n += k;
    }
    if (ac) ac.needsUpdate = true;
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return n;
  }
  // T-4075: the soft patches under what stands on the floor (models.mjs CONTACT): one draw of a
  // flat square whose darkness falls off to its rim, laid over the boards and any rug
  const contact = contactOf(THREE, inst.contact, renderOrder);
  const detail = landmark ? furnitureDetail(THREE, meshes, modelKit) : null;
  let lastRooms = null, dropped = [], lastSelection = null, hasPatches = false;
  return {
    meshes, detail,
    /** T-4075: the patches' one InstancedMesh (null with nothing on the floor), drawn with the rest. */
    contact: contact?.mesh ?? null,
    get dropped() { return dropped; },
    /** Draw the rooms in `rooms` (a Set of plan.rooms indices) seen from `eye` ([x, y, z], plan frame) within `allowance` draws. */
    show(rooms, eye = null, allowance = Infinity, focus = null) {
      const key = [...rooms].sort((a, b) => a - b).join(',');
      // With a single draw left, keep the furniture ahead of its shadows.
      if (key !== lastRooms) hasPatches = contact && inst.contact.room.some(r => rooms.has(r));
      const reserve = hasPatches && allowance > 1;
      const pick = drawsInView(inst, rooms, eye, allowance - (reserve ? 1 : 0), focus);
      const on = new Set(pick.show);
      dropped = pick.dropped;
      for (const mesh of meshes) {
        const u = mesh.userData.furniture;
        if (key !== lastRooms) u.shown = pack(mesh, u.d ?? inst.draws[u.draw], rooms);
        mesh.visible = !u.off && on.has(u.draw) && u.shown > 0;
      }
      if (contact) {
        // A turn of the head can change which pieces fit without changing rooms.
        const selection = inst.contact.owner ? pick.show.join(',') : '';
        if (reserve && (key !== lastRooms || selection !== lastSelection)) {
          let shown = null;
          if (inst.contact.owner) {
            shown = new Uint8Array(inst.instances.room.length);
            for (const mesh of meshes) if (mesh.visible) {
              for (const i of mesh.userData.furniture.d.instances) shown[i] = 1;
            }
          }
          contact.pack(rooms, shown);
        }
        lastSelection = reserve ? selection : null;
        contact.mesh.visible = !!reserve && contact.mesh.count > 0;
      }
      detail?.update(key !== lastRooms);
      lastRooms = key;
      return on.size + (contact?.mesh.visible ? 1 : 0);
    },
    dispose() {
      detail?.dispose();
      for (const mesh of meshes) mesh.dispose();   // its instance buffers; the geometry (and a generated piece's material) is the kit's
      for (const m of own.values()) m.dispose();
      own.clear();
      for (const m of clothMats.values()) m.dispose();
      clothMats.clear();
      // a cloth geometry shares the kit's attributes: let go only its own (the renderer would
      // otherwise free the kit's buffers with it)
      for (const g of clothGeos) {
        for (const k of Object.keys(g.attributes)) if (k !== 'aCloth') g.deleteAttribute(k);
        g.setIndex(null);
        g.dispose();
      }
      clothGeos.length = 0;
      contact?.dispose();
    },
  };
}

/** T-4075: the side of CONTACT's darkness map, in texels. */
export const CONTACT_MAP = 32;
/** A patch's darkness at (s, t) across its square, 0..1 each way: CONTACT.strength over the
 *  piece's own footprint, falling smoothly to nothing at the rim. */
export function contactAlpha(s, t) {
  const fx = CONTACT.grow_m, r = Math.max(Math.abs(2 * s - 1), Math.abs(2 * t - 1));
  const k = Math.min(1, Math.max(0, (1 - r) / (2 * fx)));   // 0 at the rim, 1 a reach in
  return CONTACT.strength * k * k * (3 - 2 * k);
}
/**
 * T-4529: a room's three masks (models.mjs CONTACT_MASK) at (s, t) across a patch: under a piece
 * (contactAlpha); a worn or stained floor, soft at its rim and uneven, as feet and slops leave it;
 * and soot, thickest low over the stove and thinning up the wall.
 */
export function maskAlpha(s, t, mask) {
  if (mask === CONTACT_MASK.solid) return contactAlpha(s, t);
  const x = 2 * s - 1, z = 2 * t - 1, ease = (v) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
  if (mask === CONTACT_MASK.soot) return WEAR.soot * ease(1.15 * (1 - Math.hypot(x, z < -0.5 ? 2 * z + 1 : (z + 0.5) / 1.5)));
  const a = Math.atan2(z, x), rim = 0.9 + 0.06 * Math.sin(3 * a + 1.1) + 0.04 * Math.sin(5 * a + 0.4);
  const r = Math.pow(Math.pow(Math.abs(x), 2.6) + Math.pow(Math.abs(z), 2.6), 1 / 2.6);
  return WEAR.strength * ease(1.6 * (rim - r)) * (1 + 0.14 * Math.sin(5.1 * x + 1.3) * Math.sin(4.3 * z + 0.6));
}
// Hotel masks in plane UVs. Open frames have a faint pool under the seat
// or top, with stronger occlusion at the approximate four foot positions.
export function hotelContactAlpha(s, t, shape) {
  const x = Math.abs(2 * s - 1), z = Math.abs(2 * t - 1);
  const fade = r => {
    const a = Math.max(0, 1 - r);
    return a * a * (3 - 2 * a);
  };
  if (shape === CONTACT_SHAPE.stair) {
    // A short penumbra before the first riser, fading as the soffit rises.
    return 0.48 * fade(x ** 6) * fade((1 - t) ** 0.65) * fade(t ** 30);
  }
  // A serving foot keeps the solid mask's falloff on each axis, at all angles.
  if (shape === CONTACT_SHAPE.vessel) return 0.36 * fade(x * x + z * z);
  const pool = fade(Math.hypot(x * x, z * z));
  if (shape === CONTACT_SHAPE.solid) return 0.36 * pool;
  const chair = shape === CONTACT_SHAPE.chair;
  const foot = chair ? Math.hypot((x - 0.56) / 0.38, (z - 0.52) / 0.38)
    : Math.hypot((x - 0.77) / 0.22, (z - 0.67) / 0.3);
  return 0.13 * pool + 0.33 * fade(foot);
}

// Three normally samples only green. Select a channel per instance without
// another texture, shader variant per shape, or transparent draw.
function contactShader(shader) {
  shader.vertexShader = 'attribute vec4 ipContact; varying vec4 vContact;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvContact = ipContact;');
  shader.fragmentShader = 'varying vec4 vContact;\n' + shader.fragmentShader
    .replace('#include <alphamap_fragment>', `
      float ipAlpha = dot(texture2D(alphaMap, vAlphaMapUv), vContact);
      if (all(equal(vContact, vec4(0.0)))) {
        vec2 d = 2.0 * vAlphaMapUv - 1.0;
        ipAlpha = 0.36 * (1.0 - smoothstep(0.0, 1.0, dot(d, d)));
      }
      diffuseColor.a *= ipAlpha;`);
}

function contactOf(THREE, c, renderOrder) {
  const n = c ? c.room.length : 0;
  if (!n) return null;
  const size = CONTACT_MAP, data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const o = (j * size + i) * 4;
    if (c.shape) {
      // Sample the endpoints so clamping never extends a dark texel to the rim.
      const s = i / (size - 1), t = j / (size - 1);
      for (let k = 0; k < 4; k++) data[o + k] = Math.round(255 * hotelContactAlpha(s, t, k));
    } else {
      for (let k = 0; k < 3; k++) data[o + k] = Math.round(255 * maskAlpha((i + 0.5) / size, (j + 0.5) / size, k));
      data[o + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: map, transparent: true, depthWrite: false });
  material.name = 'interior_contact';
  const pick = c.shape ?? c.mask, channel = pick && new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true);
  if (channel) {
    geo.setAttribute('ipContact', channel.setUsage(THREE.DynamicDrawUsage));
    material.onBeforeCompile = contactShader;
  }
  const mesh = new THREE.InstancedMesh(geo, material, n);
  mesh.name = 'interior_contact';
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function pack(rooms, shown = null) {
    const im = mesh.instanceMatrix.array;
    if (channel) channel.array.fill(0);
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (rooms && !rooms.has(c.room[i])) continue;
      if (shown && c.owner[i] >= 0 && !shown[c.owner[i]]) continue;
      // Only a served vessel leaves its selector zero. Ordinary rooms use c.mask.
      if (channel && c.shape?.[i] !== CONTACT_SHAPE.vessel) channel.array[k * 4 + pick[i]] = 255;
      im.set(c.matrix.subarray(i * 16, i * 16 + 16), k * 16);
      k++;
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    if (channel) channel.needsUpdate = true;
    return k;
  }
  pack(null);
  return { mesh, pack, dispose() { mesh.dispose(); geo.dispose(); material.dispose(); map.dispose(); } };
}
