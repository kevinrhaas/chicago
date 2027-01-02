/**
 * tile_capture.js: the page half of export_tiles.mjs (T-3910, T-1474).
 *
 * Imported INTO the running web renderer (export_tiles.mjs serves it beside the page), it
 * holds the page's frame loop, then reads the town the renderer built and hands it out as
 * 200 m tiles. The rule of docs/GLB-CONTRACT.md § "Layers drawn at load" holds: the code
 * that draws a layer is the code that exports it. Nothing is placed, grown or dealt here.
 *
 * What makes two captures of the same data the same bytes:
 *  - the frame loop is held before anything is read, so nothing moves between two reads;
 *  - what the renderer picks by where the visitor stands is asked for by rule instead: every
 *    chunk and never a far merge, every ground tile, every stem with all its detail levels;
 *  - vessels are read at their recorded berth or resting place, on an even keel;
 *  - meshes are merged in the order of their own content hashes, not of loading.
 *
 * Files go back over POST /__tiles/put/<name>; the node side decides what to write.
 */
import * as THREE from 'three';
import { stepOf, nearNought, oneCorner, strayed, toHorizon, colourUnderCut } from '/__tiles/texture_positions.js';
import { triangleCounter, buildingsDrawn, notDrawnBecause, modelTriangles, whyLess, whyHidden, burntBlocks, boxesLayer, stepsLayer, walkLayer, levelsLayer, coloursLayer, edgesLayer, housesLayer } from '/__tiles/web_drawing.js';
import { ruinsLayer, chars, cutBox, charBaker, evenLight, boatFloor } from '/__tiles/still_layers.js';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (...parts) => {
  const bufs = parts.map((p) => (typeof p === 'string' ? enc.encode(p) : new Uint8Array(p.buffer, p.byteOffset, p.byteLength)));
  const all = new Uint8Array(bufs.reduce((n, b) => n + b.length, 0));
  let at = 0; for (const b of bufs) { all.set(b, at); at += b.length; }
  return hex(await crypto.subtle.digest('SHA-256', all));
};
/** How far each axis of a material's pictures moves without a change to be seen (texture_positions.js); null: it may not. */
const stepsOf = (mat) => {
  const j = mat.json ?? {}, p = j.pbrMetallicRoughness ?? {}, laid = [p.baseColorTexture, p.metallicRoughnessTexture, j.normalTexture, j.occlusionTexture].filter((e) => e && !e.texCoord);
  if (!laid.length) return null;
  const on = [0, 1].map((c) => laid.map((e) => ({ scale: e.extensions?.KHR_texture_transform.scale[c] ?? 1, wrap: mat.textures[e.index][c ? 'wrapT' : 'wrapS'] })));
  return { move: on.map(stepOf), judge: on.map((p) => { const r = p.filter((q) => q.wrap !== 33071).map((q) => Math.abs(q.scale)); return r.length ? { scale: Math.max(...r) } : null; }) };
};
const slug = (s) => String(s || 'mat').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'mat';
/** Hand a file over in parts: Playwright hears of each request as one text, and a text ends at 512 MB. */
const PART = 1 << 24, put = async (name, bytes) => {
  for (let at = 0; ; at += PART) {
    const last = at + PART >= bytes.length, r = await fetch('/__tiles/put/' + name, { method: 'POST', headers: { 'x-last': last ? '1' : '0' }, body: bytes.slice(at, at + PART) });
    if (!r.ok) throw new Error(`put ${name}: ${r.status}`); if (last) return;
  }
};

/* ---------------------------------------------------------------- the page */

/** Hold the page's frame loop. Resolves after the frame already asked for has been drawn. */
export async function hold() {
  if (window.__tileRaf) return;
  const raf = window.requestAnimationFrame.bind(window);
  window.__tileRaf = raf;
  const held = [];
  window.requestAnimationFrame = (cb) => { held.push(cb); return -held.length; };
  window.cancelAnimationFrame = () => {};
  await new Promise((r) => raf(() => r()));
  await new Promise((r) => setTimeout(r, 250));
}

/** Layers with nothing for a tile: light, sky, people (their own export), cards and cursors. */
const NOT_TILED = new Set(['sun', 'Object3D', 'sky', 'night-stars', 'night-moon', 'night-milky-way', 'night-lights',
  'figure_contact', 'humans', 'crowd', 'riding', 'town-transport', 'traffic-cards', 'name-cards', 'use-outline',
  'plant-visitors', 'house-doors', 'flora', 'DirectionalLight', 'HemisphereLight', 'AmbientLight',
  // Moved by the clock, or dealt round a visitor from their own records: named in `unsupported`.
  'Grandstand audiences', 'stack-smoke-1871', 'town-animals-1871', 'fleet-1871', 'trek_goal_light']);
/** Rooms are the visitor's, one at a time. */
const NOT_TILED_LIKE = /^interior:/;
/** Layers that move, but for the part that lies still. */
const STILL_PART = { 'horse-railways-1871': /^horse-railway:track/, 'trains-1871': /country-track/ };
/** Meshes the renderer keeps beside the real ones: far merges, contact shade, the painted horizon. */
const STAND_IN = /^railway-(rails|ties)-far-|far-merge|far-walk-tops|^horizon-|-cards$/;
/** Soil, roots and fallen leaves at the foot of the plants within 15 m of the eye (plant-ground.js): one mesh of 64 patches that follows the visitor, drawn wholly in its shader. Not carried: web_shaders.json says so, and the manifest. */
const AT_THE_FOOT = /root-shade$/;
/** Why a mesh is left out by its name alone, or null. */
export const leftByName = (name) => (AT_THE_FOOT.test(name) ? 'bare earth, roots and fallen leaves at the foot of near plants' : STAND_IN.test(name) ? `${name.replace(/\d+/g, '#')} (a far stand-in)` : null);
/** Layers whose chunks the renderer hides by distance or behind a far merge: read them all. */
const EVERY_CHUNK = new Set(['enclosures', 'yard', 'frontage', 'signage', 'wharves', 'terrain']);
/** How far the railways' small pieces are drawn, metres: ties and weeds as in the web. It drops the stones along the
 *  lake at 110 m, where one is still four pixels wide; here they stay until one is a single pixel, on purpose. The
 *  distance is part of the shape's name: it is set where the shape is placed, so another distance has to change the tile. */
const RAILWAY_GONE_M = [[/^railway-ties-z/, 650], [/^railway-tufts-z/, 240], [/^railway-rocks-z/, 330]];
/** Layers draped on the ground whose colour is shader work, baked from above with the ground. */
const DRAPED = new Set(['streets', 'yard-ground', 'working_bank']);
const ON_THE_YARDS = new Set(['garden-beds:town']);
const DRAPE_LIFT_M = 0.04;   // the web's polygon offset, as geometry

/* -------------------------------------------------------------- GLB writer */

/** A glTF binary with fixed key order and no clock: same input, same bytes. */
export function writeGlb({ meshes = [], materials = [], textures = [], extras = null }) {
  const chunks = []; let length = 0;
  const views = [], accessors = [];
  const push = (bytes, target) => {
    const pad = (4 - (length % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    chunks.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)); length += bytes.byteLength;
    return views.length - 1;
  };
  const accessor = (arr, size, type, comp, target, extra = {}) => {
    accessors.push({ bufferView: push(arr, target), componentType: comp, count: arr.length / size, type, ...extra });
    return accessors.length - 1;
  };
  const json = { asset: { version: '2.0', generator: 'chicago4d export_tiles' }, scene: 0,
    scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: [], meshes: [] };
  const used = new Set();
  for (const m of meshes) {
    json.nodes.push({ name: m.name, mesh: json.meshes.length });
    json.meshes.push({ name: m.name, primitives: m.primitives.map((p) => {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.P.length; i += 3) for (let c = 0; c < 3; c++) { const v = p.P[i + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
      const attributes = { POSITION: accessor(p.P, 3, 'VEC3', 5126, 34962, { min: lo, max: hi }) };
      if (p.N) attributes.NORMAL = accessor(p.N, 3, 'VEC3', 5126, 34962);
      if (p.UV) attributes.TEXCOORD_0 = accessor(p.UV, 2, 'VEC2', 5126, 34962);
      if (p.UV1) attributes.TEXCOORD_1 = accessor(p.UV1, 2, 'VEC2', 5126, 34962);
      if (p.UV2) { attributes.TEXCOORD_2 = accessor(p.UV2, 2, 'VEC2', 5126, 34962); attributes.TEXCOORD_3 = accessor(p.UV3, 2, 'VEC2', 5126, 34962); }
      if (p.C) attributes.COLOR_0 = accessor(p.C, 4, 'VEC4', 5123, 34962, { normalized: true });
      used.add(p.material);
      return { attributes, indices: accessor(p.I, 1, 'SCALAR', 5125, 34963), material: p.material };
    }) });
  }
  json.materials = materials;
  if (textures.length) {
    json.samplers = textures.map((t) => ({ magFilter: 9729, minFilter: 9987, wrapS: t.wrapS, wrapT: t.wrapT }));
    json.images = textures.map((t) => ({ name: t.name, mimeType: 'image/png', bufferView: push(t.png) }));
    json.textures = textures.map((_, i) => ({ sampler: i, source: i }));
  }
  if (JSON.stringify(materials).includes('KHR_texture_transform')) json.extensionsUsed = ['KHR_texture_transform'];
  if (extras) json.scenes[0].extras = extras;
  json.accessors = accessors; json.bufferViews = views;
  const tail = (4 - (length % 4)) % 4; if (tail) { chunks.push(new Uint8Array(tail)); length += tail; }
  json.buffers = [{ byteLength: length }];
  let head = enc.encode(JSON.stringify(json));
  const hp = (4 - (head.length % 4)) % 4; if (hp) { const h2 = new Uint8Array(head.length + hp).fill(32); h2.set(head); head = h2; }
  const out = new Uint8Array(12 + 8 + head.length + 8 + length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, head.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(head, 20);
  let at = 20 + head.length; dv.setUint32(at, length, true); dv.setUint32(at + 4, 0x004e4942, true); at += 8;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/* --------------------------------------------------------------- materials */

function materialPort(renderer, notes) {
  const readQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, srgb: { value: 0 }, lod: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float srgb, lod; varying vec2 vUv;
      vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){ vec4 c = textureLod(map, vUv, lod); gl_FragColor = vec4(srgb > 0.5 ? enc(c.rgb) : c.rgb, c.a); }`,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }));
  readQuad.frustumCulled = false;
  const readScene = new THREE.Scene(); readScene.add(readQuad);
  const readCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pixels = new Map(), byUuid = new Map(), byId = new Map();

  /** The pixels a visitor's GPU samples, power-of-two (Unreal streams only those), at most 2048. */
  async function read(t, colour = false) {
    // glTF holds a base colour as sRGB. The web keeps some as linear light: those are encoded here as well.
    const linear = colour && t.colorSpace !== THREE.SRGBColorSpace, held = t.uuid + (linear ? ':colour' : '');
    if (pixels.has(held)) return pixels.get(held);
    const w0 = t.image?.width || t.source?.data?.width, h0 = t.image?.height || t.source?.data?.height;
    let out = null;
    if (w0 && h0 && !t.isDataArrayTexture && !t.isData3DTexture && !t.isCubeTexture && !t.isCompressedArrayTexture) {
      const pot = (v) => Math.min(2048, 2 ** Math.round(Math.log2(Math.max(1, v))));
      const w = pot(w0), h = pot(h0);
      readQuad.material.uniforms.map.value = t; readQuad.material.uniforms.srgb.value = linear || t.colorSpace === THREE.SRGBColorSpace ? 1 : 0;
      const at = (lod, w, h) => {
        const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false }), prev = renderer.getRenderTarget(); readQuad.material.uniforms.lod.value = lod;
        renderer.setRenderTarget(rt); renderer.render(readScene, readCam); renderer.setRenderTarget(prev);
        const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose(); return px;
      };
      let px = at(0, w, h);
      // Its maker's own smaller copies, each read at its own size, where the picture has parts that do not show.
      if (t.mipmaps?.length > 1 && px.some((v, i) => i % 4 === 3 && v === 0)) {
        const mips = []; for (let k = 1; k < t.mipmaps.length; k++) { const mw = Math.max(1, w0 >> k), mh = Math.max(1, h0 >> k); mips.push({ w: mw, h: mh, px: at(k, mw, mh) }); }
        const was = px; px = colourUnderCut(px, w, h, mips); if (px !== was) (notes.colourUnderCut ??= new Set()).add(t.name || `${w0}x${h0}`);
      }
      let opaque = true; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { opaque = false; break; }
      out = { w, h, px, opaque, hash: await sha(`${w}x${h}`, px) };
    } else notes.texturesDropped = (notes.texturesDropped || 0) + 1;
    pixels.set(held, out);
    return out;
  }
  const wrapOf = (w) => (w === THREE.RepeatWrapping ? 10497 : w === THREE.MirroredRepeatWrapping ? 33648 : 33071);
  const r6 = (v) => Math.round(v * 1e6) / 1e6;

  /** A web material as glTF: { id, json, textures }. The id is its content, so a changed
   *  material is a new one and an unchanged one is never written or imported again. */
  async function port(m, vertexColours, forceName = null, fades = false) {
    const key = m.uuid + (vertexColours ? ':vc' : '') + (forceName ?? '') + (fades ? ':fades' : '');
    if (byUuid.has(key)) return byUuid.get(key);
    const patchedBy = m.patchedBy ?? [];      // which of the web's files change its shader (web_shaders.mjs)
    if (Object.hasOwn(m, 'onBeforeCompile')) notes.shaderPatched.add(m.name || m.type);
    const textures = [];
    const slot = async (t, colour = false) => {
      const p = t && await read(t, colour); if (!p) return null;
      const e = { index: textures.length, ...(t.channel ? { texCoord: t.channel } : {}) };
      // The river's ripple scrolls with the clock (terrain.js): read it where it starts.
      const [ox, oy] = forceName === 'water_surface' ? [0, 0] : [t.offset.x, t.offset.y];
      if (t.repeat.x !== 1 || t.repeat.y !== 1 || ox || oy) e.extensions = { KHR_texture_transform: { offset: [r6(ox), r6(oy)], scale: [r6(t.repeat.x), r6(t.repeat.y)] } };
      textures.push({ ...p, wrapS: wrapOf(t.wrapS), wrapT: wrapOf(t.wrapT) });
      return e;
    };
    // The web flags many solid surfaces `transparent` only so they can fade in.
    const seeThrough = m.transparent && ((m.opacity ?? 1) < 0.99 || (m.transmission ?? 0) > 0 || !!m.alphaMap || !!m.userData.seeThroughPicture);   // the last: tile_capture_fairs.js softShade
    const c = m.color ?? new THREE.Color(1, 1, 1);
    const json = { pbrMetallicRoughness: { baseColorFactor: [r6(c.r), r6(c.g), r6(c.b), seeThrough ? r6(m.opacity ?? 1) : 1],
      metallicFactor: r6(m.metalness ?? 0), roughnessFactor: r6(m.roughness ?? (m.type === 'MeshBasicMaterial' ? 1 : 0.9)) } };
    const map = await slot(m.map, true); if (map) json.pbrMetallicRoughness.baseColorTexture = map;
    const rough = await slot(m.roughnessMap); if (rough) json.pbrMetallicRoughness.metallicRoughnessTexture = rough;
    const nrm = await slot(m.normalMap); if (nrm) json.normalTexture = { ...nrm, scale: r6(m.normalScale?.x ?? 1) };
    const ao = await slot(m.aoMap); if (ao) json.occlusionTexture = ao;
    if (m.emissive && (m.emissiveIntensity ?? 0) > 0 && m.emissive.getHex()) json.emissiveFactor = m.emissive.toArray().map((v) => r6(Math.min(1, v * m.emissiveIntensity)));
    if (seeThrough) json.alphaMode = 'BLEND';
    else if (m.alphaTest > 0) { json.alphaMode = 'MASK'; json.alphaCutoff = r6(m.alphaTest); }
    if (fades) { json.alphaMode = 'MASK'; json.alphaCutoff = 0.5; }   // tile_materials.py gives it the dithered edge
    if (m.side !== THREE.FrontSide) json.doubleSided = true;
    const label = slug(forceName ?? m.name ?? m.type) + (fades ? '_softedge' : '');
    if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) (notes.linearColours ??= new Set()).add(label);
    const photo = photoOf(m), second = secondOf(m), over = vertexColours ? overOf(m) : null;
    const id = `${label}_${(await sha(JSON.stringify([label, json, !!vertexColours, ...(photo ? [photo] : []), ...(second ? [second] : []), ...(over ? [over] : [])]), ...textures.map((t) => `${t.hash}${t.wrapS}${t.wrapT}`))).slice(0, 12)}`;
    const out = byId.get(id) ?? { id, json: { name: id, ...json }, textures, vertexColours: !!vertexColours, fades, photo, second, over,
      channels: new Set([m.map, m.roughnessMap, m.normalMap, m.aoMap].filter(Boolean).map((t) => t.channel ?? 0)) };
    for (const f of patchedBy) (out.patched ??= new Set()).add(f);
    byId.set(id, out); byUuid.set(key, out);
    return out;
  }
  return { port, read, byId };
}

/** What the day did to the leaves, 0 to 1 each: the numbers that leaf-soft.js reads from season.js and rain-wet.js. 1871 is dated 8 October, after weeks without rain. */
const LEAVES = { turn: 'uChiTurn', wilt: 'uChiWilt', fresh: 'uChiFresh', dry: 'uChiDry', snow: 'uChiBranchSnow', ice: 'uChiGlaze', dew: 'uChiDew', frost: 'uChiFrost' };
export async function leavesNow(web = '/renderers/web/js/') {
  const [{ seasonUniforms }, { WET_UNIFORMS }] = await Promise.all([import(`${web}season.js`), import(`${web}rain-wet.js`)]), out = {};
  for (const [k, v] of [...Object.entries(LEAVES).map(([k, u]) => [k, seasonUniforms[u]?.value]), ['rain', WET_UNIFORMS.chiWetP?.value?.x]]) { if (!Number.isFinite(v)) throw new Error(`the leaves' day: season.js or rain-wet.js no longer says ${k}`); out[k] = Math.round(v * 1e4) / 1e4; }
  return out;
}
/** The leaves of a wood whose far trees are pictures (tree-cards.js): a surface of its own, which says from how many metres on. The timber of 1812 wears the same leaves and is drawn as it is at every distance. */
export async function cardedLeaves(mat, cards) {
  const from = cards?.userData?.shapes?.[0]?.fromM; if (!cards) return mat; if (!(from > 0)) throw new Error(`${cards.name}: it no longer says from where its trees are pictures`);
  const id = `${mat.id.slice(0, -12)}${(await sha(`${mat.id} a picture from ${from}`)).slice(0, 12)}`; return { ...mat, id, json: { ...mat.json, name: id }, of: mat.id, cardFrom: from };
}

/** The sheet of street names on the corner lamps: how many columns and rows it has. They stand in the program's key only (street-furniture.js), and confidence.js writes its own words before that. */
export function sheetOfNames(m) {
  const k = String(m.customProgramCacheKey()), got = /(?:^|[|:])street-names\|(\d+(?:\.\d+)?)\|(\d+(?:\.\d+)?)(?=\||$)/.exec(k), sheet = got ? [Number(got[1]), Number(got[2])] : [];
  if (!got || !sheet.every((v) => v > 0)) throw new Error(`the sheet of street names: its key reads ${k.slice(0, 120)}`); return sheet;
}
/** How many names are not drawn because the lamp's glass broke in Saturday's fire (street-furniture.js, brokenPane). `lamps`: those the file gives a name; `met`: [e, n] of each name the web drew. Any other name that is missing stops the export. */
export function namesBurnt(layer, lamps, met, wanted, burnt) {
  const at = (e, n) => `${Math.round(e * 20)},${Math.round(n * 20)}`, have = new Set(met.map(([e, n]) => at(e, n))), lost = lamps.filter((it) => !have.has(at(it.e, it.n))), took = lost.filter((it) => burnt(it.e, it.n)).length;
  if (met.length + took !== wanted || took !== lost.length) throw new Error(`${layer}: ${met.length} of ${wanted} street names were met, and ${took} were on lamps that stood where Saturday's fire was (${lost.filter((it) => !burnt(it.e, it.n)).slice(0, 3).map((it) => it.id).join(' ')})`);
  return took;
}

/** The working yards and lanes: their shader frays them where a corner's fourth number falls under 1, though the web does not call them see-through (landmarks.js, groundMaterial). */
const FRAYS = /^context-ground/;
/** What a photographed surface (photo-surfaces-1871.js) was given: the size of its photographs, their relief and the soot. It says so in its
 *  program's key only. Which photograph a corner wears is `aPhoto`, -1 for none. Null for any other material. */
export function photoOf(m) {
  if (!Object.hasOwn(m, 'customProgramCacheKey')) return null;
  const k = String(m.customProgramCacheKey()), at = k.indexOf('chicago4d-photo-3951'); if (at < 0) return null;
  const got = /^[^:|]*:([\d.]+):([01]):([01])(?=\||$)/.exec(k.slice(at)); if (!got) throw new Error(`${m.name || m.type}: the photographs' key reads ${k.slice(at, at + 60)}`);
  const edge = /:edges-([\d.]+)/.exec(k);      // a strip blended over two grounds, and how strongly (landmarks.js)
  return { scale: Number(got[1]), bump: got[2] === '1', soot: got[3] === '1', ...(edge ? { edge: Number(edge[1]) } : {}) };
}
/** Another number, or two, that a surface's shader reads at a corner and that has no name in a glTF: the program's key, the attribute, and its
 *  unit. A heap's kind and how far its spill has run out (heap-surfaces-1871.js); where a place lies across a roadway (street-grid.js, in millimetres); how near the rim of trodden ground it is, 0 on it and 1 within (fair-walks.js); how deep a pond is (ponds-1871.js). */
const SECONDS = [[/fair-worn-1893/, 'fairEdge', 1], [/chicago4d-heap-4136/, 'aHeap', 1], [/chicago4d-street-grid-\w+-wear/, 'roadMM', 0.001], [/pond-1871/, 'aPhoto', 1]];
export function secondOf(m) {
  if (!Object.hasOwn(m, 'customProgramCacheKey') || photoOf(m)) return null;      // a photographed landmark says its heaps in the photograph's number
  const k = String(m.customProgramCacheKey()), s = SECONDS.find(([word]) => word.test(k)); return s ? { of: s[1], times: s[2] } : null;
}

/** A wall of 1871's shop fronts is laid on with its house's tint times its family's match, up to 2.6 (city-fronts.js), and its shader divides the match
 *  back out: the tint's bytes are the seed of the house's age, paint and runs (city-weather-1871.js, cwSeed). A glTF's corner colour ends at 1, and Unreal
 *  keeps 8 bits of it. So the tint itself is written, a byte a channel as the web rounds it, and what a pale house has above 1 in steps of `lift` in the
 *  fourth number, which such a wall does not use: red's steps + 6 green's + 36 blue's. The record says so and tile_patches.py puts it together again. */
const FRONTS = /^fronts_(brick|stone|clapboard|painted)$/, LIFT = 1 / 45, matches = new WeakMap();
export function overOf(m) {
  if (!FRONTS.test(m?.name || '')) return null;
  if (!matches.has(m)) {      // the match stands nowhere on the material but in what it hands its shader
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
    m.onBeforeCompile(shader, null); const v = shader.uniforms.uCwMatch?.value; if (!v?.toArray) throw new Error(`${m.name}: its shader no longer says the match of its bricks (uCwMatch, city-weather-1871.js)`);
    matches.set(m, { match: v.toArray(), lift: LIFT });
  }
  return matches.get(m);
}
/** A corner's colour as such a wall has it: [red, green, blue, steps] in 255ths, and whether it was brighter than that can say. */
export function tintOf([r, g, b], { match, lift }) {
  const t = [r / match[0], g / match[1], b / match[2]], up = t.map((v) => Math.round(Math.max(0, v - 1) / lift));
  return { bytes: [...t.map((v) => Math.floor(Math.min(1, Math.max(0, v)) * 255 + 0.5)), up.reduce((s, k, i) => s + Math.min(5, k) * 6 ** i, 0)], lost: Math.max(...up) > 5 };
}

/** Any other corner colour above 1: the bark of a shade tree (to 2.1), a pale front of a fair (to 1.56). A shape that has one is read at a fraction of its colours, `times` under them.
 *  Where it is filed, its faces that need it go to a surface of their own, the same but for how many times its corner colour counts; the rest have their colours back and keep the surface, so the dark ones lose nothing of their 8 bits.
 *  A twentieth too much is let go: the trunks of most trees have no more, and nobody sees it. */
const TIMES = [1.25, 2, 4], SEEN = 1.05;
export const timesOf = (top) => (top <= SEEN ? 1 : TIMES.find((k) => top <= k * 1.0001) ?? TIMES.at(-1));
const many = new Map();
export function brightOnes(mat, d) {
  if (!d?.times || !d.C) return [{ mat, d }];
  const { times, ...rest } = d, bright = [], dim = []; for (let t = 0; t < d.I.length / 3; t++) ([0, 1, 2].some((c) => [0, 1, 2].some((k) => d.C[d.I[t * 3 + c] * 4 + k] * times > 65535 * SEEN)) ? bright : dim).push(t);
  const out = []; if (dim.length) { const q = { ...subset(rest, dim), ...(d.coded ? { coded: true } : {}) }; for (let i = 0; i < q.C.length; i++) if (i % 4 < 3) q.C[i] = Math.min(65535, Math.round(q.C[i] * times)); out.push({ mat, d: q }); }
  if (bright.length) {      // the last three of a name's twelve letters say how many eighths
    const id = mat.id.slice(0, -3) + (times * 8).toString(16).padStart(3, '0'); if (!many.has(id)) many.set(id, { ...mat, id, json: { ...mat.json, name: id }, of: mat.id, times });
    out.push({ mat: many.get(id), d: bright.length === d.I.length / 3 ? rest : { ...subset(rest, bright), ...(d.coded ? { coded: true } : {}) } });
  }
  return out;
}

/** How far two readings of an unchanged picture may be apart, in 255ths a channel. The graphics card
 *  does not repeat its last bit: in three exports of the same 1835, up to 3,334 of a picture's
 *  1,048,576 pixels were off by one and none by two (docs/unreal/TILES.md). */
export const ROUNDING = 1;
/** The picture an earlier export stored, if `img` is the same picture but for that rounding.
 *  It is held against the stored one each time, so small steps cannot add up unseen. */
export async function sameButRounded(img, url, name) {
  const res = await fetch(url); if (!res.ok) return null;
  const b = await res.arrayBuffer(), dv = new DataView(b), n = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n)));
  const im = json.images?.find((i) => i.name === name); if (!im) return null; const v = json.bufferViews[im.bufferView];
  const bmp = await createImageBitmap(new Blob([new Uint8Array(b, 28 + n + (v.byteOffset || 0), v.byteLength)], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (bmp.width !== img.w || bmp.height !== img.h) return null;
  const ctx = new OffscreenCanvas(img.w, img.h).getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0); const old = new Uint8Array(ctx.getImageData(0, 0, img.w, img.h).data.buffer);
  let off = 0; for (let i = 0; i < old.length; i += 4) { if (old[i + 3] !== img.px[i + 3]) return null; let d = 0; for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(old[i + c] - img.px[i + c])); if (d > ROUNDING) return null; if (d) off++; }
  return { px: old, off };
}
/** Does a canvas lose colour of this picture? It keeps a colour times its alpha, so a pixel nearly clear comes back black, red or yellow. The pavings of 1893 keep their wear in alpha and are not see-through at all. */
export function losesColour(px) {
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a !== 255 && (a || px[i] || px[i + 1] || px[i + 2])) return true; }
  return false;
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
/** A PNG of exactly these bytes: 8 bits, four channels, each row as its difference from the one above it or from the pixel before, whichever is smaller. */
async function exactPng({ w, h, px }) {
  const n = w * 4, raw = new Uint8Array((n + 1) * h);
  for (let y = 0; y < h; y++) {
    const at = y * n, to = y * (n + 1) + 1; let up = 0, left = 0;
    for (let i = 0; i < n; i++) { const u = (px[at + i] - (y ? px[at + i - n] : 0)) & 255, l = (px[at + i] - (i > 3 ? px[at + i - 4] : 0)) & 255; up += Math.min(u, 256 - u); left += Math.min(l, 256 - l); }
    const way = up < left ? 2 : 1; raw[to - 1] = way; for (let i = 0; i < n; i++) raw[to + i] = px[at + i] - (way === 2 ? (y ? px[at + i - n] : 0) : i > 3 ? px[at + i - 4] : 0);
  }
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new Uint8Array(13), dv = new DataView(head.buffer); dv.setUint32(0, w); dv.setUint32(4, h); head.set([8, 6, 0, 0, 0], 8);
  const parts = [[...'IHDR'], [...'IDAT'], [...'IEND']].map((name, i) => { const body = [head, packed, new Uint8Array(0)][i], o = new Uint8Array(12 + body.length), v = new DataView(o.buffer); v.setUint32(0, body.length); o.set(name.map((c) => c.charCodeAt(0)), 4); o.set(body, 8);
    let c = 0xffffffff; for (let q = 4; q < 8 + body.length; q++) c = CRC[(c ^ o[q]) & 255] ^ (c >>> 8); v.setUint32(8 + body.length, (c ^ 0xffffffff) >>> 0); return o; });
  return new Uint8Array(await new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ...parts]).arrayBuffer());
}
export async function encodePng({ w, h, px, opaque }) {
  if (!opaque && losesColour(px)) return exactPng({ w, h, px });
  const cv = new OffscreenCanvas(w, h), ctx = cv.getContext('2d', { alpha: !opaque, willReadFrequently: true });
  const id = ctx.createImageData(w, h); id.data.set(px); ctx.putImageData(id, 0, 0);
  return new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer());
}

/* ---------------------------------------------------------------- geometry */

/** Positions packed in per-piece boxes (compact-streams.js): decoded as the web's shader does. */
const decoded = new WeakMap();
function positionsOf(g) {
  const pos = g.attributes.position, pb = g.userData?.positionBoxes;
  if (!pb || pos.itemSize !== 4) return pos;
  if (decoded.has(g)) return decoded.get(g);
  const n = pos.count, f = new Float32Array(n * 3), b = pb.boxes;
  for (let i = 0; i < n; i++) {
    const p = Math.round(pos.getW(i) * 32767) - pb.first - 1, ok = p >= 0 && p * 4 + 3 < b.length, h = ok ? b[p * 4 + 3] : 1;
    f[i * 3] = pos.getX(i) * h + (ok ? b[p * 4] : 0); f[i * 3 + 1] = pos.getY(i) * h + (ok ? b[p * 4 + 1] : 0); f[i * 3 + 2] = pos.getZ(i) * h + (ok ? b[p * 4 + 2] : 0);
  }
  const out = new THREE.BufferAttribute(f, 3); decoded.set(g, out);
  return out;
}

const u16 = (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)));
/** The area of a draw's triangles, square metres. */
export function sizeOf({ P, I }) {
  let s = 0; const n = I ? I.length : P.length / 3, at = (t) => (I ? I[t] : t) * 3;
  for (let t = 0; t + 2 < n; t += 3) { const [a, b, c] = [at(t), at(t + 1), at(t + 2)], [ux, uy, uz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [vx, vy, vz] = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
  return s;
}
/** One draw's triangles, moved by `M`: { P, N, UV, UV1, C, I } (compact, indexed), and UV2 and UV3 where a coded surface has four numbers more. */
export function readDraw(mesh, M, material, { range = null, group = null, tint = null, uv1 = false, notes = null, front = false } = {}) {
  const g = mesh.geometry, pos = positionsOf(g); if (!pos) return null;
  const idx = g.index?.array ?? null, total = idx ? g.index.count : pos.count;
  let s = 0, e = total;
  if (range) { s = idx ? range.indexStart : range.vertexStart; e = s + (idx ? range.indexCount : range.vertexCount); }
  else { s = Math.max(g.drawRange.start, group?.start ?? 0); e = Math.min(total, g.drawRange.start + g.drawRange.count, group ? group.start + group.count : Infinity); }
  e = s + Math.floor((e - s) / 3) * 3; if (e <= s) return null;
  const map = new Map(), I = new Uint32Array(e - s), order = [];
  for (let t = s; t < e; t++) { const v = idx ? idx[t] : t; let r = map.get(v); if (r === undefined) { r = order.length; map.set(v, r); order.push(v); } I[t - s] = r; }
  const n = order.length, P = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M);
  const na = g.attributes.normal, rn = g.attributes.aRoundNormal, N = new Float32Array(n * 3);   // rn: the normal a round piece of 1893 is lit by (round-normals-1893.js)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, order[i]).applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    if (na) { (rn && rn.getX(order[i]) ** 2 + rn.getY(order[i]) ** 2 + rn.getZ(order[i]) ** 2 > 0.25 ? v.fromBufferAttribute(rn, order[i]) : v.fromBufferAttribute(na, order[i])).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z; }
  }
  // A mirrored placement turns its triangles inside out: turn them back.
  if (M.determinant() < 0) for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  if (!na) {
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
  let photo = null; const pair = (a) => { if (!a) return null; const o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { o[i * 2] = a.getX(order[i]); o[i * 2 + 1] = a.getY(order[i]); } return o; };
  // A photographed surface: which photograph a corner wears. A file cannot have a second set without a first (the engine counts the sets and takes
  // them from the first on), so that is nought where there is none; a coded ground of 1933 too.
  if (uv1 === 'photo') { const f = g.attributes.aPhoto; uv1 = false; photo = new Float32Array(n * 2); for (let i = 0; i < n; i++) photo[i * 2] = f ? f.getX(order[i]) : -1; }
  if (uv1?.of) { const f = g.attributes[uv1.of], k = uv1.times; uv1 = false; photo = new Float32Array(n * 2); if (f) for (let i = 0; i < n; i++) { photo[i * 2] = f.getX(order[i]) * k; if (f.itemSize > 1) photo[i * 2 + 1] = f.getY(order[i]) * k; } }
  // The fourth number of a corner's colour is how much of a see-through surface is there: the soft edge of a strip on the ground.
  const ca = material.vertexColors ? g.attributes.color : null, alpha = ca?.itemSize === 4 && (material.transparent || FRAYS.test(material.name || ''));
  let C = null, times = 1; const over = ca ? overOf(material) : null;
  const face = g.attributes.aFairFamily;   // the World's Fair's kind of surface, a byte a vertex (tile_capture_fairs.js)
  if (ca || tint || face) {
    C = new Uint16Array(n * 4);
    if (ca && !over) { const top = [0, 0, 0]; for (let i = 0; i < n; i++) { const v = order[i]; top[0] = Math.max(top[0], ca.getX(v)); top[1] = Math.max(top[1], ca.getY(v)); top[2] = Math.max(top[2], ca.getZ(v)); } times = timesOf(Math.max(...top.map((v, k) => v * (tint?.[k] ?? 1)))); }
    for (let i = 0; i < n; i++) {
      const r = (ca ? ca.getX(order[i]) : 1) * (tint?.[0] ?? 1), gg = (ca ? ca.getY(order[i]) : 1) * (tint?.[1] ?? 1), b = (ca ? ca.getZ(order[i]) : 1) * (tint?.[2] ?? 1);
      if (over) { const { bytes, lost } = tintOf([r, gg, b], over); if (notes && lost) notes.coloursClamped = (notes.coloursClamped || 0) + 1; bytes.forEach((v, k) => { C[i * 4 + k] = v * 257; }); continue; }
      const top = Math.max(r, gg, b); if (notes && top > 1.0001) { const e = (notes.coloursAbove ??= {})[material.name || material.type] ??= { corners: 0, most: 0 }; e.corners++; e.most = Math.max(e.most, Math.round(top * 1000) / 1000); if (top > times * SEEN) notes.coloursClamped = (notes.coloursClamped || 0) + 1; }
      C[i * 4] = u16(r / times); C[i * 4 + 1] = u16(gg / times); C[i * 4 + 2] = u16(b / times); C[i * 4 + 3] = face ? face.getX(order[i]) * 257 : alpha ? u16(ca.getW(order[i])) : 65535;
    }
  }
  if (front) {   // a stand-in house's painted wall (paintedFronts): the numbers its shader reads at a corner, as they are before the house is sized
    const at = new Float32Array(n * 2), wall = new Float32Array(n * 2), f = g.attributes.aFacade;
    order.forEach((q, i) => { const x = Math.abs(na.getX(q)) > 0.5; at.set([x ? pos.getZ(q) : pos.getX(q), pos.getY(q)], i * 2); wall.set([x ? 1 : 0, f.getX(q)], i * 2); });
    return { P, N, UV: at, UV1: wall, C, I, ...(times > 1 ? { times } : {}) };
  }
  const d = { P, N, UV: pair(g.attributes.uv) ?? (photo || (uv1 && g.attributes.uv1) ? new Float32Array(n * 2) : null), UV1: photo ?? (uv1 ? pair(g.attributes.uv1) : null), C, I, web: { attributes: g.attributes, order }, ...(times > 1 ? { times } : {}), ...(face ? { coded: true } : {}), ...(face && g.attributes.uv2 ? { UV2: pair(g.attributes.uv2), UV3: pair(g.attributes.uv3) } : {}) };
  return g.userData?.corners ? g.userData.corners(g, d, order, M, !mesh.isMesh) : d;   // tile_capture_1893.js
}

/**
 * Lay a sheet on the grounds it was drawn over. Its corners stand a few millimetres above the ground, but
 * a long triangle between them can pass under it (1904's lanes: 21 mm), which the web hides by drawing the
 * sheet last. Each triangle is cut along the ground's own edges, so that every piece lies over one flat
 * piece of ground, at the height its corners had over theirs and no less than `least` metres. Where the
 * ground does not cover a triangle, or covers it twice, it is raised whole by what it lacks. A triangle
 * `near_by` does not name (1904's lanes out in the far city) stays as it is.
 */
export function laidOn(d, grounds, near_by = () => true, { least = 0.002, near = 0.1, cell = 8 } = {}) {
  const grid = new Map(), corner = (q, t, k) => { const v = q.I[t + k] * 3; return [q.P[v], q.P[v + 1], q.P[v + 2]]; };
  const cells = (T) => [0, 2].flatMap((k) => { const v = T.map((p) => p[k]); return [Math.floor(Math.min(...v) / cell), Math.floor(Math.max(...v) / cell)]; });
  const flat = (T, x, z) => { const [a, b, c] = T, D = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]), u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / D, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / D; return [1 - u - v, u, v]; };
  const mix = (w, l) => w[0] * l[0] + w[1] * l[1] + w[2] * l[2], ys = (T) => T.map((p) => p[1]);
  const wide = (T) => (T[1][0] - T[0][0]) * (T[2][2] - T[0][2]) - (T[2][0] - T[0][0]) * (T[1][2] - T[0][2]);
  for (let t = 0; t < d.I.length; t += 3) { const T = [0, 1, 2].map((k) => corner(d, t, k)); if (!near_by(T)) continue; const [i0, i1, j0, j1] = cells(T); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) grid.set(`${i},${j}`, []); }
  for (const g of grounds) for (let t = 0; t < g.I.length; t += 3) {
    const T = [0, 1, 2].map((k) => corner(g, t, k)); if (Math.abs(wide(T)) < 1e-9) continue;
    const [i0, i1, j0, j1] = cells(T);
    // A ground's triangle can be kilometres wide: go over the sheet's cells then, not the triangle's.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > grid.size) { for (const [k, l] of grid) { const [i, j] = k.split(',').map(Number); if (i >= i0 && i <= i1 && j >= j0 && j <= j1) l.push(T); } } else for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) grid.get(`${i},${j}`)?.push(T);
  }
  const top = (x, z, y) => { let h = null; for (const T of grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? []) { const w = flat(T, x, z); if (Math.min(...w) < -1e-6) continue; const q = mix(w, ys(T)); if (Math.abs(q - y) < near && (h === null || q > h)) h = q; } return h; };
  const keys = ['N', 'UV', 'UV1', 'UV2', 'UV3', 'C'].filter((k) => d[k]), size = Object.fromEntries(keys.map((k) => [k, d[k].length / (d.P.length / 3)]));
  const out = { P: [], I: [], ...Object.fromEntries(keys.map((k) => [k, []])) }, seen = new Map(), stats = { cut: 0, raised: 0 };
  const put = (x, y, z, w, t) => {
    const own = keys.map((k) => { const s = size[k], v = Array.from({ length: s }, (_, i) => mix(w, [0, 1, 2].map((c) => d[k][d.I[t + c] * s + i]))); return k === 'N' ? v.map((q) => q / (Math.hypot(...v) || 1)) : k === 'C' ? v.map(Math.round) : v; });
    const id = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}|${own.map((v) => v.map((q) => q.toFixed(3))).join('|')}`;
    if (!seen.has(id)) { seen.set(id, out.P.length / 3); out.P.push(x, y, z); keys.forEach((k, i) => out[k].push(...own[i])); }
    return seen.get(id);
  };
  for (let t = 0; t < d.I.length; t += 3) {
    const T = [0, 1, 2].map((k) => corner(d, t, k)); if (!near_by(T)) { out.I.push(...[0, 1, 2].map((k) => put(...T[k], [+(k === 0), +(k === 1), +(k === 2)], t))); continue; }
    const A = wide(T), up = T.map((p) => { const h = top(p[0], p[2], p[1]); return h === null ? null : Math.max(least, p[1] - h); });
    let pieces = [], area = 0;
    if (Math.abs(A) > 1e-9 && !up.includes(null)) {
      const [i0, i1, j0, j1] = cells(T), under = new Set(); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const G of grid.get(`${i},${j}`)) under.add(G);
      for (const G of under) {
        let poly = T.map((p) => [p[0], p[2]]); const turn = Math.sign(wide(G));
        for (let e = 0; e < 3 && poly.length; e++) {
          const p = G[e], q = G[(e + 1) % 3], side = (v) => turn * ((q[0] - p[0]) * (v[1] - p[2]) - (v[0] - p[0]) * (q[2] - p[2])), next = [];
          poly.forEach((v, i) => { const w = poly[(i + 1) % poly.length], a = side(v), b = side(w); if (a >= 0) next.push(v); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const f = a / (a - b); next.push([v[0] + (w[0] - v[0]) * f, v[1] + (w[1] - v[1]) * f]); } });
          poly = next;
        }
        if (poly.length < 3) continue;
        const size2 = poly.reduce((s, v, i) => { const w = poly[(i + 1) % poly.length]; return s + v[0] * w[1] - w[0] * v[1]; }, 0); if (Math.abs(size2) < 1e-6) continue;
        const m = [0, 1].map((k) => poly.reduce((s, v) => s + v[k], 0) / poly.length), y = mix(flat(T, ...m), ys(T)), h = mix(flat(G, ...m), ys(G));
        if (Math.abs(h - y) >= near || top(m[0], m[1], y) > h + 1e-5) continue;
        area += Math.abs(size2); pieces.push([G, poly]);
      }
    }
    if (pieces.length && Math.abs(area / Math.abs(A) - 1) < 1e-3) {
      stats.cut += pieces.length > 1;
      for (const [G, poly] of pieces) { const v = poly.map(([x, z]) => { const w = flat(T, x, z); return put(x, mix(flat(G, x, z), ys(G)) + mix(w, up), z, w, t); }); for (let i = 2; i < v.length; i++) if (v[0] !== v[i - 1] && v[i - 1] !== v[i] && v[0] !== v[i]) out.I.push(v[0], v[i - 1], v[i]); }
    } else {
      let lack = 0; const n = 24; for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const w = [1 - (i + j) / n, i / n, j / n], [x, y, z] = [0, 1, 2].map((k) => mix(w, T.map((p) => p[k]))), h = top(x, z, y); if (h !== null) lack = Math.max(lack, h + least - y); }
      stats.raised++; out.I.push(...[0, 1, 2].map((k) => put(T[k][0], T[k][1] + lack, T[k][2], [+(k === 0), +(k === 1), +(k === 2)], t)));
    }
  }
  const made = { UV: null, UV1: null, C: null, I: Uint32Array.from(out.I), P: Float32Array.from(out.P), stats, ...(d.times ? { times: d.times } : {}) }; for (const k of keys) made[k] = new d[k].constructor(out[k]);
  return made;
}

/** Faces of one-sided shapes that look down with nothing over them, as corner lists by part: the slopes of a roof wound inside out. The web does not draw them from above; one sees through the near slope
 *  to the underside of the far one, which the web's even light from below makes look like a roof and which in Unreal is black. In a shape that is closed above, every face that looks down has one over it that looks up.
 *  `parts`: [{ d, both, ground }], `both` a surface drawn from both sides. What lies on the ground is left: the ground itself closes it. A face that lies level with a found one beside it goes with it. */
export function insideOut(parts, { least = 0.05, over = 0.02, off = 0.5, cell = 4 } = {}) {
  const found = parts.map(() => []), asked = [], grid = new Map(), at = (d, t) => [0, 1, 2].map((c) => { const v = d.I[t + c] * 3; return [d.P[v], d.P[v + 1], d.P[v + 2]]; });
  const look = ([a, b, c]) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 0 ? { n: n.map((v) => v / l), m2: l / 2 } : null; };
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  parts.forEach(({ d, both, ground }, i) => { if (!both && !ground) for (let t = 0; t < d.I.length; t += 3) { const T = at(d, t), f = look(T); if (f && f.m2 > least && f.n[1] < -0.3) asked.push({ i, t, T, n: f.n }); } });
  if (!asked.length) return found;
  for (const q of asked) { const mid = [0, 1, 2].map((c) => (q.T[0][c] + q.T[1][c] + q.T[2][c]) / 3); q.spots = [mid, ...q.T.map((p) => p.map((v, c) => (v + mid[c]) / 2))]; for (const [x, , z] of q.spots) grid.set(key(x, z), []); }
  parts.forEach(({ d, both, ground }) => {
    for (let t = 0; t < d.I.length; t += 3) {
      const T = at(d, t), f = look(T); if (!f || (!both && !ground && f.n[1] <= 0)) continue;      // what itself looks down closes nothing
      const [x0, x1, z0, z1] = [0, 2].flatMap((c) => { const v = T.map((p) => Math.floor(p[c] / cell)); return [Math.min(...v), Math.max(...v)]; }), D = (T[1][0] - T[0][0]) * (T[2][2] - T[0][2]) - (T[2][0] - T[0][0]) * (T[1][2] - T[0][2]);
      if (Math.abs(D) < 1e-9) continue; const put = (l) => l.push({ T, D, ground });
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > grid.size) { for (const [k, l] of grid) { const [x, z] = k.split(',').map(Number); if (x >= x0 && x <= x1 && z >= z0 && z <= z1) put(l); } } else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const l = grid.get(`${x},${z}`); if (l) put(l); }
    }
  });
  const closed = ([x, y, z]) => grid.get(key(x, z)).some(({ T: [a, b, c], D, ground }) => {
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / D, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / D;
    return u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6 && a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]) > y + (ground ? -off : over);
  });
  const open = asked.filter((q) => q.spots.filter((p) => !closed(p)).length >= 2), beside = new Map(), corner = (p) => p.map((v) => Math.round(v * 1000)).join(',');
  for (const q of asked) q.T.forEach((p, c) => { const e = [corner(p), corner(q.T[(c + 1) % 3])].sort().join('|'); if (!beside.has(e)) beside.set(e, []); beside.get(e).push(q); (q.edges ??= []).push(e); });
  const have = new Set(open); for (const q of open) for (const e of q.edges) for (const r of beside.get(e)) if (!have.has(r) && r.i === q.i && r.n.reduce((s, v, c) => s + v * q.n[c], 0) > 0.999) { have.add(r); open.push(r); }
  for (const { i, t } of open) found[i].push(t); for (const l of found) l.sort((p, q) => p - q);
  return found;
}
/** By how many degrees a shape's normals lie wrong, over its faces and placements, when they are turned with the placement and its stretch is left out. three.js divides by the stretch; Unreal does not,
 *  and a gable of one by one by one drawn out to a low roof keeps the steep one's light. `stretches`: [x, y, z] of its placements. */
export function leanOf(parts, stretches) {
  let sum = 0, all = 0; const odd = stretches.map((s) => s.map(Math.abs)).filter((s) => Math.min(...s) > 0);
  for (const s of odd) { const even = Math.max(...s) < Math.min(...s) * 1.02;
    for (const { P, N, I } of parts) for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((q) => P[I[t + k] * 3 + q] * s[q])), u = b.map((v, q) => v - a[q]), w = c.map((v, q) => v - a[q]), m2 = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; all += m2; if (even) continue;
      const n = [0, 1, 2].map((q) => N[I[t] * 3 + q]), r = n.map((v, q) => v / s[q]), l = Math.hypot(...n) * Math.hypot(...r); if (l > 0) sum += m2 * Math.acos(Math.min(1, n.reduce((v, x, q) => v + x * r[q], 0) / l)) * 180 / Math.PI;
    } }
  return all ? sum / all : 0;
}
const LEANS = 10;
/** Is a shape set down so drawn out that its light has to be set right (`stretched` in the manifest, web_fair33.STRETCHED)? */
export const leans = (parts, stretches) => leanOf(parts, stretches) >= LEANS;
/** `d` with the faces that begin at `list` once more, turned to the other side: the closed rest of the shape stays one-sided. */
export function withTurned(d, list) {
  if (!list.length) return d;
  const more = subset(d, list.map((t) => t / 3)); for (let i = 0; i < more.N.length; i++) more.N[i] = -more.N[i];
  for (let t = 0; t < more.I.length; t += 3) { const k = more.I[t + 1]; more.I[t + 1] = more.I[t + 2]; more.I[t + 2] = k; }
  return joinParts([d, more]);
}

/** The draws of a tile with their inside-out roofs turned, in place; `note(draw, kept, faces, m2)` hears of each. Not where a corner also carries its face's own way to look (1893): that is counted only. */
export function roofsTurned(draws, isGround, note) {
  const all = draws.flatMap((g) => g.parts.map((d, i) => ({ g, i, d, both: !!g.mat.json?.doubleSided || g.mat.id === 'drape', ground: isGround(g) })));
  insideOut(all).forEach((list, q) => { if (!list.length) return; const { g, i, d } = all[q];
    note(g, d.UV2 ? 'left_as_the_web_has_them' : 'turned', list.length, sizeOf({ P: d.P, I: list.flatMap((c) => [d.I[c], d.I[c + 1], d.I[c + 2]]) })); if (!d.UV2) g.parts[i] = withTurned(d, list); });
}

/** Which faces of a draw run out over their corners, by the fourth number of the corner's colour, and which are whole. None where that number is something else: a fair's kind of surface
 *  (`coded`), what a shop front of 1871 has above 1 (`over`), the fraying of a photographed yard; nor on a surface that is see-through as a whole. */
export function runsOut(src, mat, d) {
  const thin = [], full = []; if (!d.C || d.coded || mat.over || mat.json?.alphaMode === 'BLEND' || (mat.photo && FRAYS.test(src.name || ''))) return { thin, full };
  for (let t = 0; t < d.I.length / 3; t++) ([0, 1, 2].some((c) => d.C[d.I[t * 3 + c] * 4 + 3] < 65200) ? thin : full).push(t);
  return { thin, full };
}

/** What the web lays in one surface and tells apart by the order it draws in, an engine tells
 *  apart by depth. In metres, by that order (street-surfaces-1871.js, landmarks.js): a working
 *  ground, its worn edges, the lanes over it (laidOn); 1871's setts, wood block, crossings and walks.
 *  Each is less than the gap to what the web lays above it: Lake Street's paving is 4 mm over the wood
 *  block, 1871's streets 9 mm over the lanes.
 *  A level of road (1904's crossings) is 5 mm. */
const LAID = [[0.2, 0.0015], [0.5, 0.003], [1, 0.0015], [10.01, 0.00125], [10.02, 0.0025], [10.2, 0.0015], [10.3, 0.0015]];
/** A pavement of a fair that ends in the open ground at the ground's own height, to the millimetre: the terrace behind the Grand Basin's wall (basin-quay-1893.js). The web draws it over the lawn; two sheets in one place are drawn in teeth by an engine. */
const LEVEL = [[/^context:fair:basin:quay$/, 0.003]];
export const laidOver = (o, src) => 0.005 * (o.userData.roadLevel || 0) + (/^(1871_|context-ground)/.test(src?.name || '') ? LAID.find(([order]) => Math.abs(order - o.renderOrder) < 1e-6)?.[1] ?? 0 : 0) + (LEVEL.find(([name]) => name.test(o.name || ''))?.[1] ?? 0);

/** Keep the triangles `keep(t)` names, compacted. */
function subset(d, tris) {
  const map = new Int32Array(d.P.length / 3).fill(-1); let used = 0; const I = new Uint32Array(tris.length * 3);
  for (let k = 0; k < tris.length; k++) for (let c = 0; c < 3; c++) { const q = d.I[tris[k] * 3 + c]; if (map[q] < 0) map[q] = used++; I[k * 3 + c] = map[q]; }
  const take = (a, s, T) => { if (!a) return null; const o = new T(used * s); for (let q = 0; q < map.length; q++) if (map[q] >= 0) for (let c = 0; c < s; c++) o[map[q] * s + c] = a[q * s + c]; return o; };
  return { P: take(d.P, 3, Float32Array), N: take(d.N, 3, Float32Array), UV: take(d.UV, 2, Float32Array), UV1: take(d.UV1, 2, Float32Array), C: take(d.C, 4, Uint16Array), I, ...(d.times ? { times: d.times } : {}), ...(d.UV2 ? { UV2: take(d.UV2, 2, Float32Array), UV3: take(d.UV3, 2, Float32Array) } : {}) };
}

/** Cut a triangle soup's big triangles along the tile lines, so a lake is not one tile's. */
function cutToGrid(d, T, minSpan) {
  const n = d.I.length / 3, big = [], small = [];
  for (let t = 0; t < n; t++) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let c = 0; c < 3; c++) { const q = d.I[t * 3 + c] * 3; x0 = Math.min(x0, d.P[q]); x1 = Math.max(x1, d.P[q]); z0 = Math.min(z0, d.P[q + 2]); z1 = Math.max(z1, d.P[q + 2]); }
    const crosses = Math.floor(x0 / T) !== Math.floor(x1 / T) || Math.floor(z0 / T) !== Math.floor(z1 / T);
    (crosses && Math.max(x1 - x0, z1 - z0) > minSpan ? big : small).push(t);
  }
  return { big, small };
}

/* ----------------------------------------------------------------- capture */

export async function capture({ tile: T, tiles: only = null, bounds, bakePx = 1024, structuresFromMasters = true, layers: ONLY_LAYERS = null, corridors = null, sabotage = null, fixture = null, stored = [], spawn, fair = null }) {
  await hold();
  const a = window.__chicago4d, scene = a.scene3d, renderer = a.renderer;
  const t0 = performance.now(), marks = {}, mark = (k) => { marks[k] = Math.round(performance.now() - t0); };
  const again = new Set(stored), rounded = {};
  // The fairs are read by their own rules (tile_capture_fairs.js), which no other year loads.
  const fairs = fair ? await import('/__tiles/tile_capture_fairs.js') : null;
  const notes = { shaderPatched: new Set(), omitted: {}, layersSkipped: [], baked: [] };
  // The web's files that change what is carried, by material, and how much of it there is (web_shaders.mjs).
  let models = false; const covered = {}, modelAt = new THREE.Matrix4(), cover = (id, files, m2) => { if (!files) return; const e = covered[id] ??= { files: [], m2: 0 }; for (const f of files) if (!e.files.includes(f)) e.files.push(f); e.files.sort(); e.m2 += m2; };
  // A ground seen from above keeps what its shader paints there; what it draws only at a flat angle or far off is not in the picture. The table speaks of it by this name.
  const fromAbove = (layer, src, d) => { if (d) cover(`baked from above: ${layer}`, src.patchedBy, sizeOf(d)); };
  const omit = (k, n = 1) => { notes.omitted[k] = (notes.omitted[k] || 0) + n; };
  const materialsOf = materialPort(renderer, notes), { port, byId } = materialsOf;
  scene.updateMatrixWorld(true);

  // Tile (i, j): e in [i*T, (i+1)*T), n in [j*T, (j+1)*T). World x = e, z = -n.
  const inWorld = (i, j) => i >= bounds.i0 && i <= bounds.i1 && j >= bounds.j0 && j <= bounds.j1;
  const wanted = (k) => !only || only.has(k);
  const keyAt = (x, z) => { const i = Math.floor(x / T), j = Math.floor(-z / T); return inWorld(i, j) ? `e${i}_n${j}` : 'outer'; };
  const originOf = (k) => { if (k === 'outer') return [0, 0]; const [, i, j] = k.match(/^e(-?\d+)_n(-?\d+)$/); return [(+i + 0.5) * T, -(+j + 0.5) * T]; };
  const tiles = new Map();
  const tileOf = (k) => { if (!tiles.has(k)) tiles.set(k, { draws: new Map(), instances: new Map(), structures: [], layerCounts: {} }); return tiles.get(k); };
  const census = {};
  const count = (layer, f, n) => { census[layer] ??= { triangles: 0, instances: 0, instance_triangles: 0 }; census[layer][f] += n; };
  /** Triangles by layer: what the web draws, by three.js's own count; the named reasons why this carries fewer (or more); what it carries. */
  const drawn = triangleCounter(renderer), tally = {}, unlike = new Map(), readOf = (layer) => (census[layer] ? census[layer].triangles + census[layer].instance_triangles : 0);
  const rowOf = (layer) => (tally[layer] ??= { web: 0, not_carried: {}, added: {} });
  const tell = {
    web: (layer, n) => { rowOf(layer).web += n; },
    less: (layer, why, n) => { if (n) rowOf(layer).not_carried[why] = (rowOf(layer).not_carried[why] || 0) + n; },
    more: (layer, why, n) => { if (n) rowOf(layer).added[why] = (rowOf(layer).added[why] || 0) + n; },
    owed: (layer) => { const r = rowOf(layer), sum = (o) => Object.values(o).reduce((p, q) => p + q, 0); return r.web - sum(r.not_carried) + sum(r.added); },
    /** Hold one part of a layer to what the web draws of it, so that a difference has a name. */
    part: async (layer, name, work) => { const b = tell.owed(layer) - readOf(layer); await work(); const d = b - tell.owed(layer) + readOf(layer); if (Math.abs(d) > 0.01) { const k = `${layer}: ${(name || 'mesh').replace(/[-\d,.]+/g, '#')}`; unlike.set(k, (unlike.get(k) || 0) + d); } },
  };

  /**
   * The stand-in houses (context.js) keep their cornice folded into the wall head, and the vertex shader steps it out by
   * each house's own height, in metres. What moves is opened house by house and filed under its tile; the walls stay one
   * shared, solid shape. Returns that shape.
   */
  /* The web paints windows, doors and storeys on those walls in the shader (context.js FACADE_FRAGMENT), from four numbers
   * a house (aStyle: its kind, frame and flat top, a seed, the width of a lot) and its size in metres. Each placement
   * carries them after its tint, as the web holds them and unrounded: the seed goes through a hash. The corners of the
   * shared wall carry the rest (readDraw), and the material a name of its own. A kind above 4.5 is painted with nothing. */
  function paintedFronts(o) {
    const { aStyle: st, aFacade: f, normal } = o.geometry.attributes; if (!st?.isInstancedBufferAttribute || !f || f.isInstancedBufferAttribute || !normal) return null;
    let wall = false, kind = false; for (let i = 0; i < f.count && !wall; i++) wall = f.getX(i) > 0; for (let i = 0; i < o.count && !kind; i++) kind = st.getX(i) < 4.5;
    if (!wall || !kind || sabotage === 'blank') return null;
    const own = new THREE.Matrix4(), v = new THREE.Vector3(); (notes.paintedFronts ??= {})[o.name || 'mesh'] = o.count;
    return (i) => { o.getMatrixAt(i, own); return [st.getX(i), st.getY(i), st.getZ(i), st.getW(i), ...[0, 1, 2].map((c) => Math.fround(v.setFromMatrixColumn(own, c).length()))]; };
  }
  async function openCornices(layer, o, src, mat, opt, plain) {
    const { standInHouses } = await import('/__tiles/tile_capture_fairs.js'), whole = standInHouses(o, a.renderer), g = o.geometry, at = g.index?.array, moves = [], stays = [];
    for (const k of ['aFairFamily', 'uv', 'uv1']) whole.geometry.deleteAttribute(k);   // the painted walls' numbers: no surface reads them yet
    const per = plain.I.length / 3; for (let t = 0; t < per; t++) ([0, 1, 2].some((c) => { const v = at ? at[t * 3 + c] : t * 3 + c; return g.attributes.aCorn.getZ(v) || g.attributes.aCorn.getW(v); }) ? moves : stays).push(t);
    if (!moves.length) return plain;
    const d = readDraw(whole, whole.matrixWorld, src, { ...opt, group: null, front: false }); if (d.I.length / 3 !== per * o.count) throw new Error(`${layer} ${o.name}: ${d.I.length / 3} triangles opened of ${per * o.count}`);
    const cornices = subset(d, Array.from({ length: o.count }, (_, i) => moves.map((t) => i * per + t)).flat()); lookFolded(`${layer} ${o.name}`, [cornices]);
    file(layer, mat, cornices); (notes.openedByShader ??= {})[`${layer}: ${o.name}`] = { houses: o.count, triangles: moves.length * o.count }; whole.geometry.dispose();
    return stays.length ? subset(plain, stays) : null;
  }
  /** File one draw's triangles under their tiles, by centroid; big ones are cut to the grid. */
  /**
   * A draw as its parts: { mat, d } each. The web lets a strip on the ground run out over its last corners
   * (1904's cinders, verges and beds over 0.25 to 1.2 m). Only the triangles that do so get a surface that
   * reads it; the middle of the strip stays an ordinary solid one.
   */
  async function partsOf(layer, src, mat, d) {
    if (!d) return []; const { thin, full } = runsOut(src, mat, d); if (!thin.length) return [{ mat, d }];
    if (mat.json?.alphaMode === 'MASK') { for (let i = 3; i < d.C.length; i += 4) d.C[i] = 65535; return [{ mat, d }]; }   // cut out by its picture
    const k = `${layer}: ${slug(src.name || src.type)}`; (notes.softEdges ??= {})[k] = (notes.softEdges[k] || 0) + thin.length;
    return [...(full.length ? [{ mat, d: subset(d, full) }] : []), { mat: await port(src, true, null, true), d: subset(d, thin) }];
  }
  function file(layer, mat, d) {
    if (!d) return; if (d.times && d.C) { for (const q of brightOnes(mat, d)) file(layer, q.mat, q.d); return; }
    count(layer, 'triangles', d.I.length / 3); let given = 0;
    const give = (k, part) => {
      given += part.I.length / 3;
      if (!wanted(k)) return;
      const [ox, oz] = originOf(k), t = tileOf(k), mk = `${layer}|${mat.id}|${d.UV ? 'u' : ''}${d.UV1 ? 'v' : ''}${d.UV2 ? 'w' : ''}${d.C ? 'c' : ''}`;
      const P = part.P === d.P ? new Float32Array(part.P) : part.P;
      for (let i = 0; i < P.length; i += 3) { P[i] -= ox; P[i + 2] -= oz; }
      if (!t.draws.has(mk)) t.draws.set(mk, { layer, mat, parts: [] });
      t.draws.get(mk).parts.push({ ...part, P });
    };
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < d.P.length; i += 3) { const x = d.P[i], z = d.P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (keyAt(x0, z0) === keyAt(x1, z1) && keyAt(x0, z0) !== 'outer') { give(keyAt(x0, z0), d); return; }
    const { big, small } = cutToGrid(d, T, T / 4), by = new Map();
    for (const t of small) {
      const [p, q, r] = [d.I[t * 3] * 3, d.I[t * 3 + 1] * 3, d.I[t * 3 + 2] * 3];
      const k = keyAt((d.P[p] + d.P[q] + d.P[r]) / 3, (d.P[p + 2] + d.P[q + 2] + d.P[r + 2]) / 3);
      if (!by.has(k)) by.set(k, []); by.get(k).push(t);
    }
    for (const [k, list] of by) give(k, subset(d, list));
    if (big.length) for (const [k, part] of clipBig(d, big)) give(k, part);
    if (!only) rowOf(layer).cut_at_tile_lines = (rowOf(layer).cut_at_tile_lines || 0) + given - d.I.length / 3;
  }
  function clipBig(d, list) {
    const S = 3 + 3 + 2 + 2 + 4 + 4, out = new Map();
    const vert = (q) => { const v = new Float64Array(S); for (let c = 0; c < 3; c++) { v[c] = d.P[q * 3 + c]; v[3 + c] = d.N[q * 3 + c]; } for (let c = 0; c < 2; c++) { if (d.UV) v[6 + c] = d.UV[q * 2 + c]; if (d.UV1) v[8 + c] = d.UV1[q * 2 + c]; if (d.UV2) { v[14 + c] = d.UV2[q * 2 + c]; v[16 + c] = d.UV3[q * 2 + c]; } } if (d.C) for (let c = 0; c < 4; c++) v[10 + c] = d.C[q * 4 + c]; return v; };
    const cut = (poly, axis, at, above) => { const r = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], dp = above ? p[axis] - at : at - p[axis], dq = above ? q[axis] - at : at - q[axis]; if (dp >= 0) r.push(p); if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const f = dp / (dp - dq); const v = new Float64Array(S); for (let c = 0; c < S; c++) v[c] = p[c] + (q[c] - p[c]) * f; v[axis] = at; r.push(v); } } return r; };
    const emit = (k, poly) => { if (poly.length < 3 || !wanted(k)) return; if (!out.has(k)) out.set(k, { v: [], n: 0, I: [] }); const o = out.get(k), b = o.n; for (const p of poly) { o.v.push(p); o.n++; } for (let i = 1; i + 1 < poly.length; i++) o.I.push(b, b + i, b + i + 1); };
    const X0 = bounds.i0 * T, X1 = (bounds.i1 + 1) * T, Z0 = -(bounds.j1 + 1) * T, Z1 = -bounds.j0 * T;
    for (const t of list) {
      let poly = [0, 1, 2].map((c) => vert(d.I[t * 3 + c]));
      // Outside the world box: up to four slabs go to the outer tile.
      for (const [axis, at, above] of [[0, X0, true], [0, X1, false], [2, Z0, true], [2, Z1, false]]) { emit('outer', cut(poly, axis, at, !above)); poly = cut(poly, axis, at, above); if (poly.length < 3) break; }
      if (poly.length < 3) continue;
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[2]);
      for (let i = Math.max(bounds.i0, Math.floor(Math.min(...xs) / T)); i <= Math.min(bounds.i1, Math.floor(Math.max(...xs) / T)); i++) {
        const col = cut(cut(poly, 0, i * T, true), 0, (i + 1) * T, false); if (col.length < 3) continue;
        for (let j = Math.max(bounds.j0, Math.floor(-Math.max(...zs) / T)); j <= Math.min(bounds.j1, Math.floor(-Math.min(...zs) / T)); j++) emit(`e${i}_n${j}`, cut(cut(col, 2, -(j + 1) * T, true), 2, -j * T, false));
      }
    }
    return [...out].map(([k, o]) => {
      const n = o.n, r = { P: new Float32Array(n * 3), N: new Float32Array(n * 3), UV: d.UV ? new Float32Array(n * 2) : null, UV1: d.UV1 ? new Float32Array(n * 2) : null, C: d.C ? new Uint16Array(n * 4) : null, I: Uint32Array.from(o.I), ...(d.UV2 ? { UV2: new Float32Array(n * 2), UV3: new Float32Array(n * 2) } : {}) };
      o.v.forEach((v, i) => { for (let c = 0; c < 3; c++) { r.P[i * 3 + c] = v[c]; r.N[i * 3 + c] = v[3 + c]; } for (let c = 0; c < 2; c++) { if (r.UV) r.UV[i * 2 + c] = v[6 + c]; if (r.UV1) r.UV1[i * 2 + c] = v[8 + c]; if (r.UV2) { r.UV2[i * 2 + c] = v[14 + c]; r.UV3[i * 2 + c] = v[16 + c]; } } if (r.C) for (let c = 0; c < 4; c++) r.C[i * 4 + c] = Math.round(v[10 + c]); });
      return [k, r];
    });
  }

  /* -- prototypes and their placements -- */
  const prototypes = new Map(), hidden = [];
  /** A mesh as it is written: its pictures' positions near nought, or a refusal. */
  const settled = (what, mat, d) => {
    const steps = d.UV && stepsOf(mat); if (!steps) return d;
    const out = sabotage === 'positions' ? d : nearNought(d, steps.move), bad = strayed(out, steps.judge); if (out !== d) notes.texturePositions = (notes.texturePositions || 0) + d.I.length / 3;
    if (bad) unsettled.set(`${what} (${mat.id})`, (unsettled.get(`${what} (${mat.id})`) || 0) + bad); return out;
  }, unsettled = new Map();
  const ident = new THREE.Matrix4();
  /** levels: [{ distance_m, parts: [{ mat, d }] }]: one mesh per detail level, one slot per material. */
  /** Triangle counts agree when a shader opens a shape that the page holds folded flat, and an engine then draws none of it. A triangle no shader can
   *  open (oneCorner) says nothing of that and is left out of the count; told only where the web's own corners are at hand. Returns how many those are. */
  const folded = new Map();
  function lookFolded(name, parts) {
    let all = 0, flat = 0, closed = 0;
    for (const { I, P: p, web } of parts) for (let t = 0; t < I.length; t += 3) {
      all++; const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const l = Math.max(Math.hypot(...u), Math.hypot(...v)) ** 2; if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) <= 1e-7 * l) {
        flat++; if (web && [[0, 1], [1, 2], [2, 0]].some(([i, j]) => oneCorner(web.attributes, web.order[I[t + i]], web.order[I[t + j]]))) closed++;
      }
    }
    if ((flat - closed) * 2 > all - closed || (all && closed === all)) folded.set(name.trim(), `${flat} of ${all}`);
    return closed;
  }
  async function prototype(kind, levels, gone = null, solid = false) {
    levels = levels.map((l) => ({ ...l, closed: lookFolded(kind, l.parts.map((p) => p.d)), parts: l.parts.flatMap((p) => brightOnes(p.mat, p.d).map((q) => ({ ...p, mat: q.mat, d: settled(kind, q.mat, q.d) }))) }));
    const bits = [];
    for (const l of levels) for (const p of l.parts) bits.push(p.mat.id, p.d.P, p.d.N, p.d.UV ?? '', p.d.C ?? '', p.d.I);
    const id = `${slug(kind)}_${(await sha(JSON.stringify([levels.map((l) => l.distance_m), gone, ...(solid ? ['solid'] : [])]), ...bits)).slice(0, 12)}`;
    if (!prototypes.has(id)) prototypes.set(id, { id, kind, levels, gone, solid, count: 0 });
    return id;
  }
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const r5 = (v) => Math.round(v * 1e5) / 1e5 || 0, r7 = (v) => Math.round(v * 1e7) / 1e7 || 0;
  function place(layer, id, M, tint = null, own = null) {
    M.decompose(_p, _q, _s);
    const k = keyAt(_p.x, _p.z); const pr = prototypes.get(id);
    count(layer, 'instances', 1); count(layer, 'instance_triangles', pr.levels[0].parts.reduce((n, p) => n + p.d.I.length / 3, 0));
    if (!wanted(k)) return;
    const [ox, oz] = originOf(k), t = tileOf(k), sign = _q.w < 0 ? -1 : 1;
    const row = [r5(_p.x - ox), r5(_p.y), r5(_p.z - oz), r7(_q.x * sign), r7(_q.y * sign), r7(_q.z * sign), r7(_q.w * sign), r7(_s.x), r7(_s.y), r7(_s.z)];
    if (tint || own) row.push(...(tint ?? [1, 1, 1]).map(r5)); if (own) row.push(...own);
    const ik = `${layer}|${id}`; if (!t.instances.has(ik)) t.instances.set(ik, { layer, prototype: id, rows: [] });
    t.instances.get(ik).rows.push(row); pr.count++;
  }

  /* -- grown woods (tree-instances.js): every stem once, each variant with all its levels -- */
  const LEVELS_M = { near: 42, mid: 170, distant: 620 };
  /** A camera to stand anywhere with: the web's own updates ask it only where it is. */
  const walker = a.camera.clone(); walker.near = 0.1; walker.far = 1e5;
  const standAt = (e, y, n) => { walker.position.set(e, y, -n); walker.updateMatrixWorld(true); return walker; };
  /**
   * Street trees whose file holds more than the page ever stands at once (1871's outer streets and yards,
   * street-canopy.js): beyond the grown ones each tree is a card, and the nearest few borrow a pool of
   * grown stems. The eye is stood at every tree of the file in turn and the stem the web grows there is
   * read, with the walk boxes round it. A tree or box of the file that is never met stops the export.
   */
  /** Ground a fire has already been over on the scene's day (1871: Saturday night's): its trees are bare, its boxes, poles and wooden goods gone. */
  let burntZone; const burntAt = async () => {
    if (burntZone === undefined) { const r = a.saturdayFire?.stats ? await fetch('/data/fire/1871_saturday.json') : null; burntZone = r?.ok ? (await r.json()).zone.local : null; }
    const z = burntZone; return (e, n) => { let into = false; if (z) for (let i = 0, j = z.length - 1; i < z.length; j = i++) if ((z[i][1] > n) !== (z[j][1] > n) && e < (z[j][0] - z[i][0]) * (n - z[i][1]) / (z[j][1] - z[i][1]) + z[i][0]) into = !into; return into; };
  };
  async function treesLayer(layer, top) {
    const file = await fetch(`/data/street_trees/${document.location.search.match(/year=([^&]+)/)[1]}.json`); if (!file.ok) return meshLayer(layer, top);
    const doc = await file.json(), { decodeOuter } = await import('/renderers/web/js/street-canopy.js');
    const outer = decodeOuter(doc.outer_trees), boxes = top.getObjectByName('street-tree-boxes'), rest = []; if (!outer.length && !boxes) return meshLayer(layer, top);
    const grown = top.children.find((o) => o.children.some((c) => /-shade-wood$/.test(c.name || ''))), sw = grown.children.find((c) => /-shade-wood$/.test(c.name || ''));
    top.traverse((o) => { for (let p = o; p; p = p.parent) if (p === grown) return; if (/^street-canopy/.test(o.name || '')) { if (o.isMesh) omit(`${layer}: the cards of far crowns (every tree stands here with its own far shapes)`); } else if (o !== boxes) rest.push(o); });
    const cm = (x, z) => `${Math.round(x * 100)},${Math.round(-z * 100)}`, eyeY = 5;
    const trees = new Map(outer.map((r) => [cm(r.e, -r.n), null])), walk = new Map(); if (trees.size !== outer.length) throw new Error('two outer trees of the file share one spot');
    if (boxes) { for (const t of doc.trees) if (Number.isFinite(t.y_m)) walk.set(cm(t.e, -t.n), null); for (const r of outer) if (!r.yard) walk.set(cm(r.e, -r.n), null); }
    const mats = () => sw._matricesTexture.image.data, active = sw._instanceInfo.filter((i) => i.active).length, step = sw._instanceInfo.length > 1 && sw._instanceInfo[1].active && [0, 5, 12, 13, 14].every((k) => mats()[k] === mats()[16 + k]) ? 2 : 1;
    const X = new Float32Array(active), Z = new Float32Array(active), pooled = new Set();
    const look = (first) => { const m = mats(); for (let i = 0; i < active; i += step) { const x = m[i * 16 + 12], z = m[i * 16 + 14]; if (x > 9e4) pooled.add(i); else if (!first && (x !== X[i] || z !== Z[i])) pooled.add(i); X[i] = x; Z[i] = z; } };
    look(true);
    let deals = 0; const last = [Infinity, Infinity];
    const go = (e, n) => { a.streetTrees.update(0, standAt(e, eyeY, n)); last[0] = e; last[1] = n; deals++; };
    const meet = (e, n) => {
      if (Math.hypot(e - last[0], n - last[1]) < 10) go(e + 5e4, n); go(e, n); look(false);
      for (const i of pooled) { const k = cm(X[i], Z[i]); if (trees.get(k) === null) trees.set(k, { gid: sw.getGeometryIdAt(i), M: Array.from(mats().subarray(i * 16, i * 16 + 16)) }); }
      if (boxes) for (let i = 0; i < boxes.count; i++) { const m = boxes.instanceMatrix.array, k = cm(m[i * 16 + 12], m[i * 16 + 14]); if (walk.get(k) === null) walk.set(k, Array.from(m.subarray(i * 16, i * 16 + 16))); }
    };
    go(5e4, 5e4); look(false);
    for (const r of outer) if (trees.get(cm(r.e, -r.n)) === null) meet(r.e, r.n);
    for (const [k, v] of walk) if (v === null) { const [e, n] = k.split(',').map((v) => v / 100); meet(e, n); }
    const burnt = await burntAt(), bareNow = a.streetTrees.stats.burnt || 0, f0 = bareNow ? a.streetTrees.records.filter((t) => burnt(t.e, t.n)).length : 0; for (const [k, v] of walk) if (!v) { const [e, n] = k.split(',').map((q) => q / 100); if (bareNow && burnt(e, n)) { walk.delete(k); omit(`${layer}: a box burnt in Saturday night's fire`); } }
    if (bareNow !== f0) throw new Error(`${layer}: the web has ${bareNow} bare trees and the fire's ground holds ${f0}`);
    const lost = [...trees.values()].filter((v) => !v).length, noBox = [...walk.values()].filter((v) => !v).length;
    if (lost || noBox) throw new Error(`${layer}: ${lost} of ${trees.size} outer trees and ${noBox} of ${walk.size} boxes of the file were never met (${[...trees, ...walk].filter(([, v]) => !v).slice(0, 4).map(([k]) => k).join(' ')}; ${pooled.size} pool stems, ${deals} deals)`);
    await wood(layer, grown, pooled, [...trees.values()], bareNow ? burnt : null);
    if (boxes) { const M = new THREE.Matrix4(), mat = await port(boxes.material, true), id = await prototype(`${layer} box`, [{ distance_m: 0, parts: [{ mat, d: readDraw(boxes, ident, boxes.material, { notes }) }] }], 90); tell.web(layer, walk.size * drawn(boxes, { one: true })); for (const m of walk.values()) place(layer, id, M.fromArray(m)); }
    notes.outerTrees = { trees: trees.size, boxes: walk.size, stems_of_the_pool: pooled.size, places_stood_at: deals };
    a.streetTrees.update(0, a.camera); await meshLayer(layer, top, rest);
  }
  /**
   * Lamps, posts, hydrants, poles and the goods on the walks (street-furniture.js), dealt round the
   * visitor out to 520 m in a close, a near and a far shape: the eye is stood by every item of the file
   * and each part read once, then placed with all its shapes at the web's own distances.
   */
  async function furnitureLayer(layer, top) {
    const f = a.streetFurniture, items = f.records ?? [], mine = top.children.filter((o) => o.isInstancedMesh && o.userData.part), sign = top.getObjectByName('street-furniture-street-names');
    if (!mine.length) return meshLayer(layer, top); if (f.stats.detail !== 'full') throw new Error(`the street furniture is at ${f.stats.detail}, not full detail`);
    const parts = new Map(), signs = new Map(), key = (m, i) => [12, 13, 14].map((c) => Math.round(m[i * 16 + c] * 100)).join(',');
    for (const o of mine) { const n = o.userData.part.name; if (!parts.has(n)) parts.set(n, { part: o.userData.part, got: new Map(), shapes: {} }); parts.get(n).shapes[o.userData.level] = o; }
    const stood = []; let deals = 0;
    const deal = (e, n) => {
      f.update(0, standAt(e + 5e4, 5, n)); f.update(0, standAt(e, 5, n)); stood.push([e, n]); deals++;
      for (const { got, shapes } of parts.values()) {
        const here = new Map();
        for (const lv of ['close', 'near']) { const o = shapes[lv]; if (!o) continue; const m = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const k = key(m, i); if (!here.has(k)) here.set(k, []); here.get(k).push({ M: Array.from(m.subarray(i * 16, i * 16 + 16)), tint: o.instanceColor ? Array.from(o.instanceColor.array.subarray(i * 3, i * 3 + 3)) : null }); } }
        for (const [k, list] of here) if (list.length > (got.get(k)?.length ?? 0)) got.set(k, list);
      }
      if (sign) for (let i = 0; i < sign.count; i++) signs.set(key(sign.instanceMatrix.array, i), { M: Array.from(sign.instanceMatrix.array.subarray(i * 16, i * 16 + 16)), cells: Array.from(sign.geometry.attributes.aCells.array.subarray(i * 2, i * 2 + 2)) });
    };
    const grid = new Map(), cell = (e, n) => [Math.floor(e / 50), Math.floor(n / 50)];
    for (const it of items) { const [i, j] = cell(it.e, it.n); let near = false; for (let x = i - 1; x <= i + 1 && !near; x++) for (let y = j - 1; y <= j + 1 && !near; y++) near = (grid.get(`${x},${y}`) ?? []).some(([e, n]) => Math.hypot(e - it.e, n - it.n) < 45); if (near) continue; deal(it.e, it.n); const k = `${i},${j}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([it.e, it.n]); }
    const M = new THREE.Matrix4(), tally = {}, burnt = await burntAt();
    for (const [name, { part, got, shapes }] of parts) {
      const list = [...got.values()].flat(), all = part.burnt ? [] : items.filter((it) => part.on(it)), want = all.length, met = new Set(list.map(({ M: m }) => `${Math.round(m[12] * 20)},${Math.round(-m[14] * 20)}`));
      const lost = all.filter((it) => !met.has(`${Math.round(it.e * 20)},${Math.round(it.n * 20)}`)), took = lost.filter((it) => burnt(it.e, it.n)).length;
      if (!part.burnt && list.length + took !== want) throw new Error(`${layer}: ${list.length} of the file's ${want} ${name} were met, and ${took} stood where Saturday's fire was (${lost.slice(0, 3).map((it) => it.id).join(' ')})`);
      if (took) omit(`${layer}: ${name} burnt in Saturday night's fire`, took); if (!list.length) continue; tally[name] = list.length;
      const nearM = part.nearM?.full ?? 70, farM = part.far?.full ?? 520, mat = await port(part.mat, part.mat.vertexColors), levels = [];
      for (const [lv, d] of [['close', 0], ['near', shapes.close ? 12 : 0], ['far', nearM]]) if (shapes[lv] && !(lv === 'far' && part.nearM)) levels.push({ distance_m: d, parts: [{ mat, d: readDraw(shapes[lv], ident, part.mat, { notes }) }] });
      tell.web(layer, list.length * drawn(shapes.close ?? shapes.near ?? shapes.far, { one: true }));
      const id = await prototype(`${layer} ${name}`, levels, part.nearM ? nearM : farM); for (const { M: m, tint } of list) place(layer, id, M.fromArray(m), tint);
    }
    if (sign) {
      // Each board shows two cells of one sheet of names, picked in the shader: written out in its UVs.
      const took = namesBurnt(layer, items.filter((it) => sign.userData.cells.has(it.id)), [...signs.values()].map(({ M: m }) => [m[12], -m[14]]), sign.userData.max, burnt);
      if (took) omit(`${layer}: street names on lamps whose glass broke in Saturday night's fire`, took);
      const [cols, rows] = sheetOfNames(sign.material), mat = await port(sign.material, false), axis = sign.geometry.attributes.aAxis;
      for (const { M: m, cells } of signs.values()) { const d = readDraw(sign, M.fromArray(m), sign.material, { notes }); for (let i = 0; i < d.UV.length / 2; i++) { const c = cells[axis.getX(i) > 0.5 ? 1 : 0], col = c % cols, row = Math.floor(c / cols + 0.001); d.UV[i * 2] = (col + d.UV[i * 2]) / cols; d.UV[i * 2 + 1] = 1 - (row + 1 - d.UV[i * 2 + 1]) / rows; } file(layer, mat, d); }
      tell.web(layer, signs.size * drawn(sign, { one: true })); tally['street-names'] = signs.size;
    }
    notes.streetFurniture = { items: items.length, parts: tally, places_stood_at: deals };
    f.update(0, standAt(a.camera.position.x + 5e4, 5, -a.camera.position.z)); f.update(0, a.camera);
    await meshLayer(layer, top, top.children.flatMap((o) => { if (mine.includes(o) || o === sign) return []; const l = []; o.traverse((q) => l.push(q)); return l; }));
  }
  /**
   * Parked wagons and carriages (parked-transport.js), fetched only when the visitor is near: the eye is
   * stood by each row of the file and its vehicle waited for. A standing team is moved by the clock, so
   * its horses and harness are left out by name. Where a vehicle takes the place of a plain wagon of the
   * yard layer, that one is noted so that both are not drawn.
   */
  const yardStandIns = new Set(), revealed = new Set();
  async function parkedVehicles() {
    const pt = a.parkedTransport; if (!pt?.records?.length) return;
    const yardAt = () => { const l = []; scene.getObjectByName('yard')?.traverse((o) => { if (o.isMesh && o.visible) l.push(o); }); return l; }, met = [];
    for (const row of pt.records) {
      const [e, n] = row.at_local_enu_m; pt.update(standAt(e + 5e4, 5, n)); const before = yardAt(); standAt(e, a.terrain.groundHeight(e, n) + 1.7, n); pt.update(walker); await pt.ready(); pt.update(walker);
      const it = pt.instances.find((q) => q.row.id === row.id); if (!it) { omit(`parked-transport: ${row.id} (the web cannot stand it there: ${String((a.problems ?? []).find((q) => String(q).includes(row.id)) ?? 'no reason given').split(': ').slice(1).join(': ')})`); continue; }
      for (const o of before) if (!o.visible) yardStandIns.add(o);
      if (row.load?.kind === 'load_hay') for (let i = 0; i < 100; i++) { let ok = true; it.load?.traverse((o) => { if (o.isMesh && !o.material.map) ok = false; }); if (ok) break; await new Promise((r) => setTimeout(r, 100)); }
      if (it.team) { for (const h of it.team.horses) { h.mixer.setTime(0); omit("parked-transport: a standing team's horse"); } it.team.update(0); it.team.dispose(); it.team = null; it.teamAttempted = it.teamRevision; omit("parked-transport: a standing team's harness"); }
      it.group.updateMatrixWorld(true); const seen = []; it.group.traverse((o) => { if (!o.isMesh) return; for (let p = o; p !== it.group; p = p.parent) if (!p.visible) return; if (o.isSkinnedMesh) omit('parked-transport: skinned figure'); else seen.push(o); });
      met.push({ it, seen });
    }
    pt.update(a.camera); notes.parkedVehicles = { rows: pt.records.length, stood: met.length, in_place_of_yard_wagons: yardStandIns.size };
    return met;
  }
  async function vehiclesLayer(layer, met) {
    const inv = new THREE.Matrix4(), L = new THREE.Matrix4();
    for (const { it, seen } of met) {
      inv.copy(it.group.matrixWorld).invert(); const parts = [];
      for (const o of seen) { const mat = await port(o.material, o.material.vertexColors), d = readDraw(o, L.multiplyMatrices(inv, o.matrixWorld), o.material, { uv1: mat.channels.has(1), notes }); tell.web(layer, drawn(o)); if (d) parts.push({ mat, d }); }
      place(layer, await prototype(`${layer} ${it.row.model}`, [{ distance_m: 0, parts }], null, true), it.group.matrixWorld.clone());
    }
  }
  async function wood(layer, group, pooled = null, extra = [], bare = null) {
    const named = (s) => group.children.find((c) => c.name?.endsWith(s));
    const sw = named('-shade-wood'), sl = named('-shade-leaves'), fw = named('-far-wood'), fl = named('-far-leaves');
    const foot = named('-root-shade'); if (foot) { cover(`foot of the plants: ${layer}`, foot.material.patchedBy, 0); omit(`${layer}: ${leftByName(foot.name)}`); }
    const active = sw._instanceInfo.filter((i) => i.active).length, A = new THREE.Matrix4(), B = new THREE.Matrix4();
    // A fading wood holds a ghost beside every stem (T-2948): the same matrix twice.
    let ghosts = active > 1 && active % 2 === 0;
    for (let i = 0; ghosts && i < active; i += 2) { sw.getMatrixAt(i, A); sw.getMatrixAt(i + 1, B); if (!A.equals(B)) ghosts = false; }
    const variants = new Map(), shadeG = sw._geometryInfo.length;
    // `close, near, mid` in the shade set at full detail; `mid, far[, distant]` in the far one.
    const perShade = 3, nv = shadeG / perShade; if (!Number.isInteger(nv)) throw new Error(`${group.name}: ${shadeG} shade templates is not three a variant; export at full detail`);
    const perFar = fw ? fw._geometryInfo.length / nv : 0;
    const woodMat = await port(sw.material, true), leafMat = await cardedLeaves(await port(sl.material, true), named('-cards'));
    const part = (b, gid, mat) => { const r = b.getGeometryRangeAt(gid); return { mat, d: readDraw(b, ident, b.material, { range: { indexStart: r.indexStart, indexCount: r.indexCount, vertexStart: r.vertexStart, vertexCount: r.vertexCount }, notes }) }; };
    const stand = async (v, noLeaves = false) => {
      const key = noLeaves ? `${v} bare` : v; if (variants.has(key)) return variants.get(key);
      const lv = (set, i, d) => ({ distance_m: d, parts: [part(set[0], v * (set[0] === sw ? perShade : perFar) + i, woodMat), part(set[1], v * (set[0] === sw ? perShade : perFar) + i, leafMat)].slice(0, noLeaves ? 1 : 2).filter((p) => p.d) });
      const levels = [lv([sw, sl], 0, 0), lv([sw, sl], 1, 14), lv([sw, sl], 2, LEVELS_M.near)];
      if (perFar >= 2) levels.push(lv([fw, fl], 1, LEVELS_M.mid)); if (perFar >= 3) levels.push(lv([fw, fl], 2, LEVELS_M.distant));
      const id = await prototype(group.name.replace(/s-grown$/, ''), levels); variants.set(key, id); return id;
    };
    // Each stem owes its near wood and leaves, as three.js draws those two shapes alone.
    const shapes = new Map(), near = (b, gid) => { const k = `${b === sw}${gid}`; if (!shapes.has(k)) { const g = b.geometry, r = b.getGeometryRangeAt(gid), q = [g.drawRange.start, g.drawRange.count]; g.setDrawRange(r.start, r.count); shapes.set(k, r.count ? drawn(new THREE.Mesh(g, b.material)) : 0); g.setDrawRange(...q); } return shapes.get(k); };
    const owes = (v, noLeaves) => tell.web(layer, near(sw, v * perShade) + (noLeaves ? 0 : near(sl, v * perShade)));
    let stems = 0;
    for (let i = 0; i < active; i += ghosts ? 2 : 1) {
      if (pooled?.has(i)) continue;
      sw.getMatrixAt(i, A); A.premultiply(sw.matrixWorld);
      const v = Math.floor(sw.getGeometryIdAt(i) / perShade), burnt = !!bare?.(A.elements[12], -A.elements[14]), id = await stand(v, burnt); owes(v, burnt);
      place(layer, id, A); stems++;
    }
    for (const { gid, M } of extra) { A.fromArray(M).premultiply(sw.matrixWorld); const v = Math.floor(gid / perShade), burnt = !!bare?.(M[12], -M[14]); owes(v, burnt); place(layer, await stand(v, burnt), A); stems++; }
    notes[`stems:${group.name}`] = stems;
  }

  /* -- plants whose level follows the eye (gardens.js, back-yards.js): stand by each -- */
  async function planted(layer, api, batches) {
    if (!api?.settle) return new Map();
    const eye = { position: new THREE.Vector3(), updateMatrixWorld() {}, projectionMatrix: ident, matrixWorldInverse: ident };
    const at = (x, y, z) => { eye.position.set(x, y, z); api.settle(eye); };
    const M = new THREE.Matrix4(), near = new Map();
    for (const b of batches) {
      const n = b._instanceInfo.length, pos = new Float32Array(n * 3), gid = new Int32Array(n).fill(-1);
      for (let i = 0; i < n; i++) if (b._instanceInfo[i].active) { b.getMatrixAt(i, M); pos.set([M.elements[12], M.elements[13], M.elements[14]], i * 3); }
      near.set(b, { pos, gid });
    }
    const cells = new Map();
    for (const [, r] of near) for (let i = 0; i < r.gid.length; i++) { const k = `${Math.round(r.pos[i * 3] / 2)},${Math.round(r.pos[i * 3 + 2] / 2)}`; if (!cells.has(k)) cells.set(k, [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]]); }
    const grid = new Map();
    for (const [b, r] of near) for (let i = 0; i < r.gid.length; i++) { const k = `${Math.round(r.pos[i * 3] / 2)},${Math.round(r.pos[i * 3 + 2] / 2)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([b, r, i]); }
    for (const [k, p] of cells) { at(...p); for (const [b, r, i] of grid.get(k)) if (b._instanceInfo[i].active && b.getVisibleAt(i)) r.gid[i] = b.getGeometryIdAt(i); }
    // Walk away from one plant of each kind to read its coarser levels and where they change.
    const levels = new Map();
    for (const [b, r] of near) for (let i = 0; i < r.gid.length; i++) {
      const g = r.gid[i]; if (g < 0 || levels.has(b.name + g)) continue;
      const chain = [{ distance_m: 0, gid: g }];
      for (let d = 2; d <= 160; d += 2) { at(r.pos[i * 3] + d, r.pos[i * 3 + 1], r.pos[i * 3 + 2]); if (!b.getVisibleAt(i)) { chain.gone_m = d; break; } const h = b.getGeometryIdAt(i); if (h !== chain.at(-1).gid) chain.push({ distance_m: d, gid: h }); }
      levels.set(b.name + g, chain);
    }
    return new Map([...near].map(([b, r]) => [b, { gid: r.gid, levels }]));
  }

  /* -- one top-level layer -- */
  const uvNeeds = (mat) => { if ((mat.photo || mat.second) && mat.channels.has(1)) throw new Error(`${mat.id} has a second set of picture positions: its ${mat.photo ? "photographs' number" : mat.second.of} has no place`); return mat.photo ? 'photo' : mat.second ? mat.second : mat.channels.has(1); };
  /**
   * Layers that choose each part by the visitor's distance, and make some only when he comes near:
   * the eye is stood beside every part in turn and the web's own update asked what it draws there.
   */
  const CELL = 50, REACH = 60, byDistance = (top) => {
    if (a.contextCity?.group === top && a.contextCity.update) return (eye) => a.contextCity.update(0, eye);
    if (a.railway?.group === top) return (eye) => a.railway.update(eye);
    if (a.horseRailway?.group === top) return (eye) => a.horseRailway.update(0, eye.position, { paused: true });
    if (top.userData.steps) return top.userData.steps;   // the contract test's own (--fixture steps)
    return null;
  };
  async function besideLayer(layer, top, update) {
    a.contextCity?.group === top && a.contextCity.makeNearGroups?.();
    top.updateMatrixWorld(true);
    // Everything is in this eye's view; only its distance decides.
    const eye = new THREE.OrthographicCamera(-4e4, 4e4, 4e4, -4e4, -4e4, 4e4), boxes = new Map(), read = new Set(), spots = new Map(), all = new THREE.Box3(), glimpsed = new Map(), met = new Set();
    const keyOf = (o, b) => `${o.name || 'mesh'}|${Math.round(b.min.x + b.max.x)},${Math.round(b.min.z + b.max.z)}`;
    const boxOf = (o) => { if (boxes.has(o)) return boxes.get(o); const b = new THREE.Box3(); if (o.isInstancedMesh || o.isBatchedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); } return b.applyMatrix4(o.matrixWorld); };
    const spot = (x, z) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!spots.has(k)) spots.set(k, [x, z]); };
    const c = new THREE.Vector3(); top.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return; const b = boxOf(o); if (b.isEmpty() || !Number.isFinite(b.min.x + b.max.x)) return; if (a.contextCity?.group === top) boxes.set(o, b); all.union(b); b.getCenter(c); spot(c.x, c.z); });
    // A railway zone has nothing to measure until it is made, so its whole ground is walked.
    if ((a.railway?.group === top || top.userData.steps) && !all.isEmpty()) for (let x = all.min.x; x <= all.max.x; x += 2 * CELL) for (let z = all.min.z; z <= all.max.z; z += 2 * CELL) spot(x, z);
    const shown = (o) => { for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) return false; return true; };
    // Finer goods, boards and neighbours' fronts are dealt round the walker himself, some in place of
    // what is here: from above, the whole of the coarser drawing stands. The fronts want him close.
    // A piece in a near and a far shape (three's LOD): the near one is carried, at whatever height the eye stands.
    const lods = [], farShape = new Set(); if (sabotage !== 'levels') top.traverse((o) => { if (o.isLOD && o.levels.length > 1) { lods.push(o); o.levels.slice(1).forEach((l) => l.object.traverse((q) => farShape.add(q))); } });
    const look = () => { eye.updateMatrixWorld(true); update(eye); for (const l of lods) l.levels.forEach((v, i) => { v.object.visible = i === 0; }); };
    const dealt = (o) => o.userData.contextTier === 'neighbourhood' || o.userData.nearLevel || o.userData.closeups || /sign-closeups/.test(o.name || '');
    const front = (o) => /:fronts:/.test(o.name || ''), passes = a.contextCity?.group === top ? [[120, (o) => !front(o)], [1.7, front]] : [[top.userData.up ?? 1.7, () => true]];
    for (const [up, take] of passes) for (const [, [x, z]] of [...spots].sort((p, q) => (p[0] < q[0] ? -1 : 1))) {
      const part = [];
      if (up < 100 && passes.length > 1 && ![...boxes].some(([o, b]) => take(o) && Math.floor((b.min.x + b.max.x) / 2 / CELL) === Math.floor(x / CELL) && Math.floor((b.min.z + b.max.z) / 2 / CELL) === Math.floor(z / CELL))) continue;
      eye.position.set(x, a.terrain.groundHeight(x, -z) + up, z); look();
      top.traverse((o) => {
        if (!o.isMesh || read.has(o) || !take(o) || dealt(o) || !shown(o)) return; if (!boxes.has(o)) boxes.set(o, boxOf(o)); const b = boxes.get(o), key = keyOf(o, b); b.getCenter(c); glimpsed.set(key, { o, b, up });
        const here = Math.floor(c.x / CELL) === Math.floor(x / CELL) && Math.floor(c.z / CELL) === Math.floor(z / CELL);
        if (!(here || Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z)) < REACH && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 4 * CELL)) return;
        o.selectHouses?.({ intersectsSphere: () => true }, eye.position, Infinity); o.selectBridges?.(null, eye.position); read.add(o); met.add(key); part.push(o);
      });
      if (part.length) { top.updateMatrixWorld(true); await meshLayer(layer, top, part); }
    }
    // The walk goes in steps, and a short piece can lie between two of them (1904: the ties of 35 stretches of
    // track); some are made as the walker comes and dropped behind him. So each piece not met yet has the eye
    // stood in its middle and at its four sides. Only then may it be called undrawn, and the record says
    // where the eye stood and what was drawn there in its place.
    const undrawn = {}; let late = 0, never = 0;
    // What moves is left out by name. A layer may make a piece only when the eye comes near, so the search goes on until it finds nothing new.
    const moves = (o) => STILL_PART[layer] && !STILL_PART[layer].test(o.name || ''), search = () => { const n = glimpsed.size; top.traverse((o) => { if (!o.isMesh || read.has(o) || farShape.has(o) || dealt(o) || moves(o) || !o.geometry.attributes.position) return; const b = boxes.get(o) ?? boxOf(o), up = passes.find(([, take]) => take(o))?.[0]; if (!glimpsed.has(keyOf(o, b))) glimpsed.set(keyOf(o, b), { o, b, up }); }); return glimpsed.size > n; }; search();
    const leave = (o, why, n, more) => { never++; omit(`${layer}: ${why}`); tell.web(layer, n); tell.less(layer, why, n); const k = undrawn[why] ??= { pieces: 0, triangles: 0, list: [] }; k.pieces++; k.triangles += n; k.list.push({ piece: o.name || 'mesh', triangles: n, ...more }); };
    const plain = (o) => (o.name || 'mesh').replace(/[-\d,.]+/g, '#'), near2 = (v) => Math.round(v * 100) / 100;
    if (sabotage !== 'steps') do for (const [key, { o: was, b, up }] of glimpsed) {
      if (met.has(key) || read.has(was) || moves(was)) continue; let o = was; const stood = [], there = new Set(); b.getCenter(c);
      const where = b.isEmpty() || !Number.isFinite(b.min.x + b.max.x) || up == null ? [] : [[c.x, c.z], [c.x, b.min.z], [c.x, b.max.z], [b.min.x, c.z], [b.max.x, c.z]];
      if (!where.length) continue;
      // An eye high above may be too far from a piece that a walker sees: he is asked too, and what only he sees stops the export.
      let walker = false;
      for (const [x, z, h] of [...where.map((w) => [...w, up]), ...(up > 100 ? where.map((w) => [...w, 1.7]) : [])]) {
        eye.position.set(x, a.terrain.groundHeight(x, -z) + h, z); look(); stood.push([near2(x), near2(-z), h]);
        const shape = new THREE.Box3(); top.traverse((q) => { if (!q.isMesh || !shown(q) || !q.geometry.attributes.position || (q.isInstancedMesh && !q.count)) return; if (!boxes.has(q)) boxes.set(q, boxOf(q)); shape.copy(boxes.get(q)); if (q !== was && keyOf(q, shape) === key) o = q; else if (shape.intersectsBox(b)) there.add(plain(q)); });
        if (!shown(o) || (o.isInstancedMesh && !o.count)) continue;
        if (h !== up) { walker = true; break; }
        o.selectHouses?.({ intersectsSphere: () => true }, eye.position, Infinity); o.selectBridges?.(null, eye.position); read.add(o); met.add(key); late++; top.updateMatrixWorld(true); await meshLayer(layer, top, [o]); break;
      }
      if (walker) { read.add(was); met.add(key); tell.web(layer, drawn(was)); const k = `${layer}: ${plain(was)}, drawn beside a walker and not from above`; unlike.set(k, (unlike.get(k) || 0) - drawn(was)); }
      else if (!met.has(key)) { read.add(was); met.add(key); leave(was, `${plain(was)} (not drawn with the eye beside it)`, drawn(was), { stood, drawn_there: [...there].sort().slice(0, 12) }); }
    } while (search());
    top.traverse((o) => {
      if (o.isMesh && !read.has(o) && o.geometry.attributes.position && !met.has(keyOf(o, boxes.get(o) ?? boxOf(o)))) { if (moves(o)) { omit(`${layer}: what moves`); tell.web(layer, drawn(o)); tell.less(layer, 'what moves', drawn(o)); } else if (farShape.has(o)) { omit(`${layer}: the far shape of what is carried in its near one`); tell.web(layer, drawn(o)); tell.less(layer, 'the far shape of what is carried in its near one', drawn(o)); } else if (dealt(o)) leave(o, `${plain(o)} (dealt round the walker)`, drawn(o)); else if (!drawn(o)) omit(`${layer}: ${plain(o)} (empty)`); else { tell.web(layer, drawn(o)); unlike.set(`${layer}: ${plain(o)}, left out and nobody stood beside it`, (unlike.get(`${layer}: ${plain(o)}, left out and nobody stood beside it`) || 0) - drawn(o)); } }
      else if (o.isPoints || o.isLine || o.isSprite) omit(`${layer}: ${o.type}`);
    });
    (notes.readBeside ??= {})[layer] = { places: spots.size, meshes: read.size - never, met_only_when_stood_in: late, never_drawn_there: never, undrawn };
  }
  /**
   * The house lots of 1871 (lots-1871.js): fences, sheds, yards and gardens, dealt round the visitor from
   * one record of the whole city. Its reach is opened, so that one deal holds every lot, each thing in the
   * shape it has within 75 m; then it is put back. A picture repeats along a fence by a number each
   * instance carries, which no glTF instance can: a shape with one or two such numbers is placed, and
   * the rest (fences, grounds, rows of crops) are written out with the repeats in their UVs.
   */
  async function lotsLayer(layer, top) {
    const lots = a.lots1871, m = await import('/renderers/web/js/lots-1871.js'); if (lots.level !== 'full') throw new Error(`the lots are at ${lots.level}, not full detail`);
    const was = [{ ...m.REACH.full }, { ...m.REAR_REACH.full }, m.CLOSE_M.full], here = a.camera.position, all = 1e7;
    const deal = (d) => lots.update(0, { position: { x: here.x + d, z: here.z } });
    Object.assign(m.REACH.full, { near: all, far: all, plants: all }); m.REAR_REACH.full.goods = all; m.CLOSE_M.full = 0; deal(1000);
    top.updateMatrixWorld(true);
    const M = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color(), got = {};
    for (const o of top.children) {
      if (o.name === 'lots-wear') { omit(`${layer}: the worn paths, ruts and ash behind the business blocks (drawn wholly in their shader)`); continue; }
      if (!o.isInstancedMesh) { omit(`${layer}: ${o.name || o.type}`); continue; }
      if (!o.count) continue; if (!o.visible) { omit(`${layer}: ${o.name} (hidden)`); continue; }
      const rep = o.userData.rep, reps = new Map(); for (let i = 0; i < o.count; i++) { const k = `${rep.getX(i)},${rep.getY(i)}`; reps.set(k, [rep.getX(i), rep.getY(i)]); }
      const bake = reps.size > 2; tell.web(layer, drawn(o)); const mat = await port(o.material, bake || o.material.vertexColors), plain = readDraw(o, ident, o.material, { notes }), n = plain.P.length / 3; got[o.name] = o.count;
      const repeated = ([ru, rv]) => plain.UV.map((x, i) => x * (i % 2 ? rv : ru));
      if (!bake) {
        const ids = new Map(); for (const [k, r] of reps) ids.set(k, await prototype(`${layer} ${o.name.replace(/^lots-/, '')}`, [{ distance_m: 0, parts: [{ mat, d: { ...plain, UV: repeated(r) } }] }], /flowers|weeds/.test(o.name) ? was[0].plants : was[0].far));
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); o.getColorAt(i, c); place(layer, ids.get(`${rep.getX(i)},${rep.getY(i)}`), M, [c.r, c.g, c.b]); }
        continue;
      }
      const at = new Map(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const k = keyAt(M.elements[12], M.elements[14]); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
      for (const list of at.values()) {
        const d = { P: new Float32Array(list.length * n * 3), N: new Float32Array(list.length * n * 3), UV: new Float32Array(list.length * n * 2), UV1: null, C: new Uint16Array(list.length * n * 4), I: new Uint32Array(list.length * plain.I.length) };
        const most = [0, 1, 2].map((k) => { let v = plain.C ? 0 : 1; if (plain.C) for (let j = k; j < plain.C.length; j += 4) v = Math.max(v, plain.C[j] / 65535 * (plain.times ?? 1)); return v; }), times = timesOf(Math.max(...list.map((i) => { o.getColorAt(i, c); return Math.max(c.r * most[0], c.g * most[1], c.b * most[2]); }))); if (times > 1) d.times = times;
        list.forEach((i, q) => {
          o.getMatrixAt(i, M); nm.getNormalMatrix(M); o.getColorAt(i, c); const b = q * n, tint = [c.r, c.g, c.b], ru = rep.getX(i), rv = rep.getY(i);
          for (let j = 0; j < n; j++) {
            v.fromArray(plain.P, j * 3).applyMatrix4(M).toArray(d.P, (b + j) * 3); v.fromArray(plain.N, j * 3).applyMatrix3(nm).normalize().toArray(d.N, (b + j) * 3);
            d.UV[(b + j) * 2] = plain.UV[j * 2] * ru; d.UV[(b + j) * 2 + 1] = plain.UV[j * 2 + 1] * rv;
            for (let k = 0; k < 3; k++) d.C[(b + j) * 4 + k] = u16(tint[k] * (plain.C ? plain.C[j * 4 + k] / 65535 * (plain.times ?? 1) : 1) / times); d.C[(b + j) * 4 + 3] = 65535;
          }
          for (let j = 0; j < plain.I.length; j++) d.I[q * plain.I.length + j] = plain.I[j] + b;
        });
        file(layer, mat, d);
      }
    }
    Object.assign(m.REACH.full, was[0]); Object.assign(m.REAR_REACH.full, was[1]); m.CLOSE_M.full = was[2]; deal(0); top.updateMatrixWorld(true);
    notes.lots = { lots: lots.stats.lots, fences: lots.stats.fences, items: lots.stats.items, grounds: lots.stats.grounds, dealt: got };
  }
  /** The surrounding city's facades: a building wears another row of its picture (city-context.js aFacade). */
  const facadeOf = (o) => { const f = o.geometry.attributes.aFacade; return f?.isInstancedBufferAttribute ? (i) => { const from = f.getX(i), to = f.getY(i); return from === to ? null : [from, to]; } : null; };
  const refaced = (d, row) => { if (!d?.UV || !row) return d; const UV = new Float32Array(d.UV); for (let i = 1; i < UV.length; i += 2) if (Math.floor(d.UV[i] * 8) === row[0]) UV[i] += (row[1] - row[0]) / 8; return { ...d, UV }; };
  const workingGrounds = () => { const out = [], M = new THREE.Matrix4(); scene.traverse((q) => { if (!q.isMesh || q.material?.name !== 'context-grounds') return; M.copy(q.matrixWorld); M.elements[13] += laidOver(q, q.material); const d = readDraw(q, M, q.material); if (d) out.push(d); }); if (!out.length) throw new Error('lanes, and no working ground under them'); return out; };
  /** The ground of the yards as it is filed, for what the web draws after it and nearer by a depth offset
   *  (the beds of the town's kitchen gardens, gardens.js): an engine needs those to lie on it. */
  let yardSheets = null;
  const yardGrounds = () => {
    if (yardSheets) return yardSheets;
    yardSheets = []; const at = new THREE.Matrix4(), take = (o, range = null) => { const d = bareDrape(readDraw(o, at, { vertexColors: false }, { range }), true); if (d) yardSheets.push(d); };
    scene.children.find((c) => c.name === 'yard-ground')?.traverse((o) => {
      if (!o.isMesh) return; if (o.isInstancedMesh) throw new Error("the yards' ground is drawn in another way than it was");
      if (!o.isBatchedMesh) { at.copy(o.matrixWorld); take(o); return; }
      for (let i = 0; i < o._instanceInfo.length; i++) if (o._instanceInfo[i].active && o.getVisibleAt(i)) { o.getMatrixAt(i, at); at.premultiply(o.matrixWorld); take(o, o.getGeometryRangeAt(o.getGeometryIdAt(i))); }
    });
    if (!yardSheets.length) throw new Error("the yards' ground was not found");
    return yardSheets;
  };
  // What the web's files change on a building that stands as its own model: no material of it passes through `port`.
  function modelled(o, i) {
    const g = o.getGeometryIdAt(i); if (g < 0 || !o.material.patchedBy?.length) return; o.getMatrixAt(i, modelAt);
    const d = readDraw(o, modelAt.premultiply(o.matrixWorld), o.material, { range: o.getGeometryRangeAt(g) }); if (!d) return;
    models = true; cover(`building models (${[...o.material.patchedBy].sort().join(', ')})`, o.material.patchedBy, sizeOf(d));
  }
  async function meshLayer(layer, top, part = null) {
    const woods = []; if (!part) top.traverse((o) => { if (o.children.some((c) => /-shade-wood$/.test(c.name || ''))) woods.push(o); });
    for (const w of woods) await wood(layer, w);
    const inWood = (o) => woods.some((w) => { for (let p = o; p; p = p.parent) if (p === w) return true; return false; });
    const list = part ?? []; if (!part) top.traverse((o) => { if (!inWood(o)) list.push(o); });
    const eyeApi = { gardens: a.gardens, 'back-yards': a.backYards }[layer];
    const batches = list.filter((o) => o.isBatchedMesh);
    const byEye = eyeApi ? await planted(layer, eyeApi, batches) : new Map();
    const shown = (o) => { for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) return false; return true; };
    const stand = structuresFromMasters && layer === 'structures' ? new Set(structures.map((s) => s.id)) : null;
    const M = new THREE.Matrix4(), col = new THREE.Vector4();
    for (const o of list) await tell.part(layer, o.name, async () => {
      if (o.isPoints || o.isLine || o.isSprite) { omit(`${layer}: ${o.type}`); return; }
      if (!o.isMesh) return;
      const leave = (why) => { omit(`${layer}: ${why}`); const n = drawn(o); tell.web(layer, n); tell.less(layer, why, n); };
      if (STILL_PART[layer] && !STILL_PART[layer].test(o.name || '')) { leave('what moves'); return; }
      const left = leftByName(o.name || ''); if (left) { if (AT_THE_FOOT.test(o.name)) cover(`foot of the plants: ${layer}`, o.material.patchedBy, 0); leave(left); return; }
      if (yardStandIns.has(o)) { leave('a plain wagon whose better drawing is in parked-transport'); return; }
      if (!EVERY_CHUNK.has(layer) && !shown(o)) { omit(`${layer}: hidden: ${(o.name || o.parent?.name || 'mesh').replace(/[-\d,.]+/g, '#')}`); hidden.push([layer, top, o]); return; }
      if (o.isSkinnedMesh) { leave('skinned figure'); return; }
      if (layer === 'street-grid' && o.geometry.attributes.seam) { leave('the worn fade between two pavings (its transparency is worked out in the shader)'); return; }
      const drape = DRAPED.has(layer), terrain = layer === 'terrain', water = terrain && /water/i.test(o.name);
      const mats = [].concat(o.material);
      if (mats.every((m) => m.colorWrite === false)) {   // it hides what is behind it and is never seen: in Unreal it would be a white board
        const boat = /water-lid$/.test(o.name || ''); leave(boat ? 'the unseen lid that keeps the river out of a boat' : 'an unseen mask'); if (!boat) return;
        const lid = readDraw(o, o.matrixWorld, { vertexColors: false }), at = new Float32Array(lid.I.length * 3); lid.I.forEach((v, i) => at.set(lid.P.subarray(v * 3, v * 3 + 3), i * 3));
        const hulls = []; o.parent.traverse((h) => { if (h.isMesh && h !== o && !h.isSkinnedMesh && !h.isInstancedMesh && !h.isBatchedMesh && shown(h) && h.material.colorWrite !== false) { const d = readDraw(h, h.matrixWorld, h.material); if (d) hulls.push({ P: d.P, I: d.I, C: h.material.map ? null : d.C }); } });
        const floor = boatFloor(at, hulls, riverY()); notes.boats = { ...(notes.boats ?? {}), lids: (notes.boats?.lids ?? 0) + 1, floors: (notes.boats?.floors ?? 0) + (floor ? 1 : 0) };
        if (floor) { tell.more(layer, 'the floor of a boat that lies in the water', floor.I.length / 3); file(layer, await port(boatWood ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { name: 'boat-floor' }), true), floor); }
        return;
      }
      if (o.isBatchedMesh) {
        const info = o._instanceInfo, uses = new Map(), eye = byEye.get(o);
        const gidOf = (i) => (eye ? eye.gid[i] : o.getGeometryIdAt(i));
        const live = [];
        for (let i = 0; i < info.length; i++) {
          if (!info[i].active) continue;
          if (stand?.has(o.userData.batchIndex?.[i])) { modelled(o, i); continue; }
          if (!eye && !terrain && !o.getVisibleAt(i)) { omit(`${layer}: twin or cut piece`); continue; }
          const g = gidOf(i); if (g < 0) { omit(`${layer}: no near level`); continue; }
          live.push(i); uses.set(g, (uses.get(g) || 0) + 1);
        }
        const base = terrain && /base/.test(o.name);
        const mat = drape || terrain ? { id: drape ? 'drape' : base ? 'ground_base' : 'ground', channels: new Set() } : await port(o.material, true);
        {
          // The batch as this takes it: each piece in its near shape, all of the ground, and no building that stands as its model.
          const as = []; for (let i = 0; i < info.length; i++) if (info[i].active) { const at = [i, o.getVisibleAt(i), o.getGeometryIdAt(i)], g = gidOf(i), model = !!stand?.has(o.userData.batchIndex?.[i]); as.push(at); o.setVisibleAt(i, !model && g >= 0 && (terrain || !!eye || at[1])); if (g >= 0 && g !== at[2]) o.setGeometryIdAt(i, g); }
          tell.web(layer, drawn(o)); for (const [i, v, g] of as) { if (o.getGeometryIdAt(i) !== g) o.setGeometryIdAt(i, g); o.setVisibleAt(i, v); }
        }
        const ids = new Map();
        for (const i of live) {
          const g = gidOf(i); o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); if (!drape && !terrain) M.elements[13] += laidOver(o, o.material);
          let tint = null; if (o._colorsTexture) { const c = o._colorsTexture.image.data; col.fromArray(c, i * 4); if (col.x !== 1 || col.y !== 1 || col.z !== 1) tint = [col.x, col.y, col.z]; }
          const read = (gid, m, t) => readDraw(o, m, drape || terrain ? { vertexColors: false } : o.material, { range: o.getGeometryRangeAt(gid), tint: t, uv1: uvNeeds(mat), notes });
          if (uses.get(g) > 1 && !drape && !terrain) {
            if (!ids.has(g)) {
              const chain = eye?.levels.get(o.name + g) ?? [{ distance_m: 0, gid: g }];
              const levels = []; for (const l of chain) { const parts = await partsOf(layer, o.material, mat, read(l.gid, ident, null)); if (parts.length) levels.push({ distance_m: l.distance_m, parts }); }
              ids.set(g, await prototype(`${layer} ${(o.name || '').split(':').pop()}`, levels, chain.gone_m ?? null));
            }
            place(layer, ids.get(g), M, tint);
          } else {
            let d = bareDrape(read(g, M, tint), drape);
            if (d && ON_THE_YARDS.has(o.material.name)) { const n = d.I.length / 3; d = laidOn(d, yardGrounds()); tell.more(layer, 'garden beds cut to lie on the yards', d.I.length / 3 - n); }
            if (base) d = underField(layer, d);
            if (drape || terrain) fromAbove(layer, o.material, d);
            for (const p of await partsOf(layer, o.material, mat, d)) file(layer, p.mat, p.d);
          }
        }
        return;
      }
      // Groups count only for a list of materials: with a single one, three.js draws the whole shape.
      const groups = (Array.isArray(o.material) || sabotage === 'sides') && o.geometry.groups.length ? o.geometry.groups : [null];
      if (o.isInstancedMesh && !o.count) return;
      const whole = drawn(o); tell.web(layer, whole);
      if (Object.hasOwn(o, 'onBeforeRender') && !/^(function)?\s*\(?\)?\s*(=>)?\s*\{\s*\}$/.test(String(o.onBeforeRender))) { const k = `${layer}: ${(o.name || 'mesh').replace(/[-\d,.]+/g, '#')}`; (notes.changedAsItIsDrawn ??= {})[k] = (notes.changedAsItIsDrawn[k] || 0) + 1; }
      // One alone is merged with its tile, unless it has a tint or a face of its own to keep.
      const many = o.isInstancedMesh && (o.count > 1 || !!o.instanceColor || !!o.geometry.attributes.aFacade);
      for (let gi = 0; gi < groups.length; gi++) {
        const src = mats[groups[gi]?.materialIndex ?? 0]; if (!src || src.visible === false) continue;
        if (!/^Mesh(Standard|Physical|Lambert|Phong|Basic|Toon)Material$/.test(src.type)) { omit(`${layer}: ${src.type}`); tell.less(layer, `drawn wholly in its shader (${src.type})`, (groups[gi]?.count / 3 || whole / (o.count ?? 1)) * (o.count ?? 1)); continue; }
        const front = many && !drape && !terrain ? paintedFronts(o) : null, mat = drape ? { id: 'drape', channels: new Set() } : terrain && !water ? { id: /base/.test(o.name) ? 'ground_base' : 'ground', channels: new Set() } : await port(src, src.vertexColors, water ? 'water_surface' : null);
        const opt = { group: groups[gi], uv1: uvNeeds(mat), notes, front: !!front }, wall = front ? await port(src, src.vertexColors, 'context_facade') : mat;
        if (many) {
          const face = facadeOf(o), ids = new Map(), c = new THREE.Color(), shape = readDraw(o, ident, src, opt), plain = o.geometry.attributes.aCorn && sabotage !== 'folded' ? await openCornices(layer, o, src, mat, opt, shape) : shape, reach = RAILWAY_GONE_M.find(([name]) => name.test(o.name || ''))?.[1] ?? null;
          const idFor = async (row) => { const k = `${row}`; if (!ids.has(k)) ids.set(k, await prototype(`${layer} ${(o.name || 'item').replace(/^context:/, '').replace(/:near$/, '').replace(/^(railway-[a-z]+)-z\d+/, '$1')}${reach ? ` to ${reach} m` : ''}`, [{ distance_m: 0, parts: await partsOf(layer, src, wall, refaced(plain, row)) }], reach, o.userData.buildingCount > 0)); return ids.get(k); };
          for (let i = 0; i < o.count; i++) { const id = await idFor(face?.(i) ?? null); o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); if (o.instanceColor) o.getColorAt(i, c); place(layer, id, M, o.instanceColor ? [c.r, c.g, c.b] : null, front?.(i)); }
        } else {
          if (o.isInstancedMesh) { o.getMatrixAt(0, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
          if (!drape && !terrain) M.elements[13] += laidOver(o, src);
          let d = bareDrape(readDraw(o, M, drape || (terrain && !water) ? { vertexColors: false } : src, opt), drape);
          const n0 = d ? d.I.length / 3 : 0; if (src.name === 'context-ground-ways') { d = d && laidOn(d, workingGrounds(), (T) => T.some((p) => keyAt(p[0], p[2]) !== 'outer')); tell.more(layer, 'lanes cut to follow the ground', d ? d.I.length / 3 - n0 : 0); }
          if (mat.id === 'ground_base') d = underField(layer, d);
          if (terrain && !water && d) { const n1 = d.I.length / 3; d = noRidge(d); if (d.I.length / 3 < n1) tell.less(layer, 'a ridge a few metres wide that ran 2.5 km out into the lake', n1 - d.I.length / 3); }
          if (d && charBox && mat.id !== 'drape' && !terrain && chars(src)) {
            const n1 = d.I.length / 3, { inside, outside } = cutBox(d, charBox);
            if (inside) { fromAbove('burnt', src, inside); tell.more(layer, "cut round Saturday's fire", inside.I.length / 3 + (outside?.I.length ?? 0) / 3 - n1); inside.UV = inside.UV1 = inside.C = null; charred.add(o); file(layer, { id: 'burnt', channels: new Set() }, inside); d = outside; }
          }
          if (drape || (terrain && !water)) fromAbove(layer, src, d);
          if (d) lookFolded(`${layer} ${o.name || src.name || ''}`, [d]);
          for (const p of await partsOf(layer, src, mat, d)) file(layer, p.mat, p.d);
        }
      }
    });
  }
  /** The coarse 15 m base stands in for the ground past the measured field: keep it only there. */
  /** Where the measured field ends on a shore cell, the coarse base draws that cell out to its own rim: a thin wall
   *  of ground standing in the open lake (1835, n -2,160). The web's haze hides it; from a height it is a dark line here. */
  function noRidge(d) {
    const I = [], P = d.P, len = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    for (let t = 0; t < d.I.length; t += 3) {
      const [a, b, c] = d.I.subarray(t, t + 3), l = Math.max(len(a, b), len(b, c), len(c, a)), h = [a, b, c].map((v) => P[v * 3 + 1]);
      if (l > 800 && Math.max(...h) > 0 && Math.min(...h) < 0 && Math.min(P[a * 3], P[b * 3], P[c * 3]) >= 1500) {
        const s = (len(a, b) + len(b, c) + len(c, a)) / 2, high = 2 * Math.sqrt(Math.max(0, s * (s - len(a, b)) * (s - len(b, c)) * (s - len(c, a)))) / l;
        if (high < 30) continue;
      }
      I.push(a, b, c);
    }
    return I.length === d.I.length ? d : { ...d, I: Uint32Array.from(I) };
  }
  /** The web cuts its coarse base away wherever it draws the measured ground (terrain.js, NEAR_HOLE_MARGIN_M), in its shader.
   *  Here all the measured ground is drawn, so none of the base under it is: its 15 m triangles stand metres above a bank.
   *  The web hands the base over as one mesh, or cut into a batch: both come through here. */
  function underField(layer, d) {
    if (!d || sabotage === 'base') return d;
    const n = d.I.length / 3, left = pastField(d); tell.less(layer, 'the coarse base under the measured ground', n - (left ? left.I.length / 3 : 0)); return left;
  }
  /** One ground: on a 5 m grid of the tile (its shapes are filed from its middle), places where the ground is drawn at two heights, or higher than the web's height field says.
   *  Whatever the web lays on its ground (roads, yards, the stone face at the lake) is drowned by a second sheet over it. */
  function groundSheets(parts, k) {
    const G = 5, N = Math.floor(T / G), [ox, oz] = originOf(k), at = (i) => (i + 0.53) * G - T / 2, lo = new Float64Array(N * N).fill(Infinity), hi = new Float64Array(N * N).fill(-Infinity);
    for (const { P, I } of parts) for (let t = 0; t < I.length; t += 3) {
      const [p, q, r] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], xs = [P[p], P[q], P[r]], zs = [P[p + 2], P[q + 2], P[r + 2]], det = (zs[1] - zs[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (zs[0] - zs[2]);
      if (Math.abs(det) < 1e-9) continue;
      const from = (v) => Math.max(0, Math.ceil((Math.min(...v) + T / 2) / G - 0.53)), to = (v) => Math.min(N - 1, Math.floor((Math.max(...v) + T / 2) / G - 0.53));
      for (let i = from(xs); i <= to(xs); i++) for (let j = from(zs); j <= to(zs); j++) {
        const x = at(i), z = at(j), u = ((zs[1] - zs[2]) * (x - xs[2]) + (xs[2] - xs[1]) * (z - zs[2])) / det, v = ((zs[2] - zs[0]) * (x - xs[2]) + (xs[0] - xs[2]) * (z - zs[2])) / det;
        if (Math.min(u, v, 1 - u - v) < 0) continue;
        const y = u * P[p + 1] + v * P[q + 1] + (1 - u - v) * P[r + 1], c = i * N + j; lo[c] = Math.min(lo[c], y); hi[c] = Math.max(hi[c], y);
      }
    }
    const out = { points: 0, twice: 0, widest_m: 0, over_field_m: 0, at: null }, box = a.terrain.heightfield?.meta?.box_local_enu_m;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const c = i * N + j, e = ox + at(i), n = -(oz + at(j)); if (hi[c] === -Infinity) continue;
      out.points++; const wide = hi[c] - lo[c]; if (wide > 0.01) out.twice++; if (wide > out.widest_m) { out.widest_m = wide; out.at = [Math.round(e), Math.round(n)]; }
      if (box && e > box.e[0] && e < box.e[1] && n > box.n[0] && n < box.n[1]) out.over_field_m = Math.max(out.over_field_m, hi[c] - a.terrain.groundHeight(e, n));
    }
    return out;
  }
  function pastField(d) {
    const box = a.terrain.heightfield?.meta?.box_local_enu_m; if (!d || !box) return d;
    const keep = [];
    for (let t = 0; t < d.I.length / 3; t++) {
      let x = 0, z = 0; for (let c = 0; c < 3; c++) { x += d.P[d.I[t * 3 + c] * 3] / 3; z += d.P[d.I[t * 3 + c] * 3 + 2] / 3; }
      if (x > box.e[0] && x < box.e[1] && -z > box.n[0] && -z < box.n[1]) omit('terrain: base triangles under the measured ground'); else keep.push(t);
    }
    return keep.length ? subset(d, keep) : null;
  }
  const flatArea = (d) => { let s = 0; for (let t = 0; t < d.I.length; t += 3) { const [p, q, r] = [d.I[t] * 3, d.I[t + 1] * 3, d.I[t + 2] * 3]; s += Math.abs((d.P[q] - d.P[p]) * (d.P[r + 2] - d.P[p + 2]) - (d.P[r] - d.P[p]) * (d.P[q + 2] - d.P[p + 2])) / 2; } return s; };
  const bareDrape = (d, drape) => { if (d && drape) { d.UV = d.UV1 = d.C = null; for (let i = 1; i < d.P.length; i += 3) d.P[i] += DRAPE_LIFT_M; } return d; };

  /** The height of the year's water, and the wood of the floors laid in its boats (boatFloor). */
  let boatWood = null; const riverY = () => { let y = null; scene.traverse((o) => { if (y === null && /^water__/.test(o.name || '')) y = o.getWorldPosition(new THREE.Vector3()).y; }); if (y === null) throw new Error('a boat has its lid, and no water has a height (terrain.js, water__)'); return y; };

  /* -- vessels stand at their berths -- */
  function vesselsAtRest() {
    const route = a.vessels?.doc?.routes?.harbour_loop; let n = 0;
    for (const v of a.vessels?.vessels ?? []) {
      const g = v.model?.group; if (!g) continue;
      let p = { e: v.rec.berth?.e, n: v.rec.berth?.n, bearing: v.rec.berth?.bearing };
      if (v.rec.mode === 'beached') continue;   // hauled out: its pose never moves
      if (v.rec.mode === 'circuit' && route) { const [e, nn, b] = route.points[v.rec.circuit.rest_index % route.points.length]; p = { e, n: nn, bearing: b }; }
      if (p.e == null) continue;
      g.position.set(p.e, 0, -p.n); g.rotation.set(0, (90 - p.bearing) * Math.PI / 180, 0, 'YZX');
      try { v.model.setSails?.('furled'); } catch { /* a hull with no canvas */ }
      g.updateMatrixWorld(true); n++;
    }
    return n;
  }

  /* -- structures: the committed masters stand where the web stands them -- */
  // One that the web hides at the scene's day and hour is left out for a reason with a name, or the export stops.
  /** Streets charred by Saturday's fire (1871) wear a picture of their own, drawn from above: the box round its zone, a little wider than the web's soft edge. */
  let charBox = null; const charred = new Set();
  const burntNow = await burntBlocks({ a, standAt }), shownNow = buildingsDrawn(a.buildings), structures = [], hiddenNow = [], unexplained = [];
  if (burntNow) { await burntAt(); const e = burntZone.map((p) => p[0]), n = burntZone.map((p) => p[1]); charBox = [Math.min(...e) - 12, -Math.max(...n) - 12, Math.max(...e) + 12, -Math.min(...n) + 12]; }
  for (const [id, rec] of a.registry) {
    const m = a.buildings?.matrixOf?.(id), asset = rec.sidecar?.asset; if (!m || !asset || rec.drawnBy) { if (!rec.drawnBy) unexplained.push(`${id} has no ${asset ? 'place' : 'model'}`); continue; }
    if (!shownNow.has(id)) { const why = whyHidden(id, rec, { day: a.world.sunDate, ruined: burntNow?.structures?.ruined ?? [] }); if (why) hiddenNow.push({ id, why }); else unexplained.push(`${id} is not drawn by the web (${notDrawnBecause(a.buildings, id)})`); continue; }
    structures.push({ id, asset, matrix: Array.from(m.elements), grade: rec.sidecar.grade ?? null, review_required: !!rec.sidecar.review_required });
  }
  const doors = [], fromWeb = [];
  for (const s of [...structures]) {
    const model = await modelTriangles(s.asset), web = shownNow.get(s.id); if (model === web) continue;
    const less = web < model ? whyLess(a.registry.get(s.id)) : null; if (!less) { unexplained.push(`${s.id} has ${model} triangles and the web draws ${web}`); continue; }
    if (less.web) { structures.splice(structures.indexOf(s), 1); fromWeb.push({ id: s.id, why: less.why, model, web }); } else doors.push(s.id);
  }
  structures.sort((p, q) => (p.id < q.id ? -1 : 1));
  for (const id of shownNow.keys()) if (!a.registry.has(id)) unexplained.push(`${id} is drawn by the web and is not in its register`);
  if (unexplained.length) throw new Error(`named buildings differ from what the web draws, with no reason: ${unexplained.join('; ')}`);
  notes.namedBuildings = { registered: a.registry.size, drawn_by_the_web: shownNow.size, stood_as_models: structures.length, from_the_webs_drawing: fromWeb, hidden: hiddenNow, doors_shut_that_open_in_the_web: doors.sort(), drawn_by_another_layer: [...a.registry].filter(([, r]) => r.drawnBy).map(([id]) => id).sort() };
  if (structuresFromMasters && (!ONLY_LAYERS || ONLY_LAYERS.includes('structures'))) for (const s of structures) {
    const k = keyAt(s.matrix[12], s.matrix[14]); count('structures', 'instances', 1); if (!wanted(k)) continue;
    const [ox, oz] = originOf(k), m = s.matrix.map(r7); m[12] = r5(s.matrix[12] - ox); m[13] = r5(s.matrix[13]); m[14] = r5(s.matrix[14] - oz);
    tileOf(k).structures.push({ ...s, matrix: m });
  }

  notes.vesselsAtRest = vesselsAtRest();
  const vehicles = await parkedVehicles();
  // Boats at their landings and the cages of the tunnel shafts are hidden by distance alone.
  a.crossings?.group?.traverse((o) => { if (o.name === 'crossings-rest') o.visible = true; });
  if (a.tunnels1871?.group) { const hid = [], c = new THREE.Vector3(); a.tunnels1871.group.traverse((o) => { if (o.isMesh && o.visible) { let p = o; while (p && p !== a.tunnels1871.group && p.visible) p = p.parent; if (p && !p.visible && !hid.includes(p)) hid.push(p); } }); for (const g of hid) { g.getWorldPosition(c); a.tunnels1871.update(0, standAt(c.x, 5, -c.z)); if (g.visible) revealed.add(g); } for (const g of revealed) g.visible = true; }
  a.terrain.setDetailReach?.(1e9);
  mark('ready');
  const seen = new Set(), draws = (top) => { let n = 0; top.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) n++; }); return n; };
  notes.layersEmpty = [...new Set(scene.children.filter((c) => !c.isLight && !draws(c)).map((c) => c.name || c.type))].sort();
  notes.layersDrawn = [...new Set(scene.children.filter(draws).map((c) => c.name || c.type))].sort();
  const still = { meshLayer, omit, notes };
  if (fixture) { scene.add({ boxes: boxesLayer, steps: stepsLayer, walk: walkLayer, levels: levelsLayer, colours: coloursLayer, edges: edgesLayer, houses: housesLayer }[fixture](spawn, a.terrain.groundHeight(spawn.local_e, spawn.local_n))); scene.updateMatrixWorld(true); }
  for (const top of [...scene.children]) {
    const layer = top.name || top.type;
    if (NOT_TILED.has(layer) || fairs?.PEOPLE_LAYERS.has(layer) || NOT_TILED_LIKE.test(layer) || top.isLight || (ONLY_LAYERS && !ONLY_LAYERS.includes(layer))) { if (draws(top)) notes.layersSkipped.push(layer); continue; }
    if (layer === 'saturday-fire') { if (burntNow) { seen.add(layer); await ruinsLayer(layer, top, { ...still, burnt: burntNow }); } else notes.layersSkipped.push(`${layer} (hidden)`); continue; }
    if (!top.visible) { notes.layersSkipped.push(`${layer} (hidden)`); continue; }
    seen.add(layer); const update = byDistance(top); if (fairs && a.contextCity?.group === top) await fairs.fairLayer(layer, top, { a, scene, port, prototype, place, readDraw, omit, notes, meshLayer, uvNeeds, keyAt, tell, drawn, ...fair }); else if (update) await besideLayer(layer, top, update); else if (a.lots1871?.group === top) await lotsLayer(layer, top); else if (a.streetTrees?.group === top) await treesLayer(layer, top); else if (a.streetFurniture?.group === top) await furnitureLayer(layer, top); else if (a.parkedTransport?.group === top) await vehiclesLayer(layer, vehicles ?? []); else await meshLayer(layer, top); mark(layer);
  }

  if (seen.has('structures') && structuresFromMasters && structures.length && !models) throw new Error(`${structures.length} buildings stand as their models, and none was asked which of the web's files change it`);
  // What was hidden when its layer was read: is it drawn with the eye beside it? Boats lie at their berths here, so a boat is stood at where she is.
  for (const [layer, top, o] of hidden) {
    const own = Object.values(a).find((v) => v?.group === top && typeof v.update === 'function'), b = new THREE.Box3().setFromObject(o), at = b.getCenter(new THREE.Vector3()), n = drawn(o); if (!own || b.isEmpty()) { (notes.hidden ??= []).push({ layer, piece: o.name || 'mesh', triangles: n, stood: null }); continue; }
    own.update(0, standAt(at.x, a.terrain.groundHeight(at.x, -at.z) + 1.7, -at.z)); let on = true; for (let p = o; p && p !== scene; p = p.parent) on &&= p.visible;
    (notes.hidden ??= []).push({ layer, piece: o.name || o.parent?.name || 'mesh', triangles: n, stood: [r5(at.x), r5(-at.z), 1.7] });
    if (on) { tell.web(layer, n); const k = `${layer}: ${(o.name || o.parent?.name || 'mesh').replace(/[-\d,.]+/g, '#')}, hidden when read, but drawn with the eye beside it`; unlike.set(k, (unlike.get(k) || 0) - n); }
  }
  // Every layer carries the triangles the web draws, or says why not; a difference with no reason stops the export.
  for (const layer of new Set([...Object.keys(tally), ...Object.keys(census)])) { const d = readOf(layer) - tell.owed(layer); rowOf(layer).carried = readOf(layer); if (Math.abs(d) > 0.5 && ![...unlike.keys()].some((k) => k.startsWith(`${layer}: `))) unlike.set(`${layer}: as a whole`, d); }
  notes.triangles = Object.fromEntries(Object.entries(tally).filter(([, r]) => r.web || r.carried).sort());
  if (unlike.size) throw new Error(`triangles differ from what the web draws, with no reason: ${[...unlike].map(([k, d]) => `${k} (${d > 0 ? '+' : ''}${Math.round(d)})`).sort().join('; ')}`);

  /* -- the sward, along one walk only: it is dealt round a visitor, never over a town -- */
  let plants = new Map();
  if (corridors) { const { captureFlora } = await import('/__tiles/flora_corridor.js'); plants = await captureFlora({ a, corridors, port: materialsOf, sha, prototype, place, keyAt, notes, slug }); seen.add('flora'); mark('flora'); }

  /* -- the ground from above -- */
  const bake = groundBaker({ a, scene, renderer, N: bakePx, sabotage }), bakeChar = charred.size ? charBaker({ scene, renderer, sha, meshes: charred, margin: MARGIN }) : null;
  /** Has the web itself cut the ground away here, for a layer that draws its own surface (terrain.js applyCut, applyPassCut)? */
  const cutBy = []; a.terrain.group.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m.userData?.cut && !cutBy.includes(m.userData)) cutBy.push(m.userData); });
  const cutAway = (x, z) => cutBy.some(({ cut, passCut }) => {
    const img = cut.on.value > 0.5 && cut.tex.value?.image, b = cut.box.value;
    if (img?.data) { const u = (x - b.x) * b.z, v = (z - b.y) * b.w; if (u > 0 && v > 0 && u < 1 && v < 1 && img.data[(Math.floor(v * img.height) * img.width + Math.floor(u * img.width)) * (img.data.length / (img.width * img.height))] > 127) return true; }
    for (let i = 0; i < (passCut?.count.value ?? 0); i++) { const [p, q] = [passCut.quads.value[2 * i], passCut.quads.value[2 * i + 1]], c = [[p.x, p.y], [p.z, p.w], [q.x, q.y], [q.z, q.w]].map(([ax, az], j, all) => { const [bx, bz] = all[(j + 1) % 4]; return (bx - ax) * (z - az) - (bz - az) * (x - ax); }); if (c.every((w) => w >= 0) || c.every((w) => w <= 0)) return true; }
    return false;
  });
  /** Is the picture there under the triangles that wear it, and did every layer reach it? */
  notes.badBakes = []; notes.bakes = {};
  function judge(k, role, img, groups, rect) {
    const s = rect.span * (1 + 2 * MARGIN), x0 = rect.x - s / 2, z1 = rect.z + s / 2, [ox, oz] = originOf(k); let n = 0, there = 0, cut = 0; const sum = [0, 0, 0];
    for (const g of groups) for (const { P, I } of g.parts) for (let t = 0, step = 3 * Math.max(1, Math.floor(I.length / 3 / 400)); t < I.length; t += step) {
      const mid = (c) => (P[I[t] * 3 + c] + P[I[t + 1] * 3 + c] + P[I[t + 2] * 3 + c]) / 3; if (role === 'ground' && cutAway(mid(0) + ox, mid(2) + oz)) { cut++; continue; }
      const x = Math.floor((mid(0) + ox - x0) / s * img.w), y = Math.floor((z1 - mid(2) - oz) / s * img.h);
      if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue; const i = (y * img.w + x) * 4; n++;
      if (img.px[i + 3]) { there++; for (let c = 0; c < 3; c++) sum[c] += img.px[i + c]; }
    }
    const changed = img.changes[role], rec = { points: n, ...(cut ? { cut_by_the_web: cut } : {}), drawn: n ? Math.round(there / n * 1e3) / 1e3 : null, mean: there ? sum.map((v) => Math.round(v / there)) : null, ...(changed != null ? { pixels_it_changes: changed } : {}) };
    (notes.bakes[k] ??= {})[role] = rec;
    // A sliver of a layer may lie wholly under another; twenty triangles of one do not.
    if (n >= 20 && (rec.drawn < (k === 'outer' ? 0.5 : 0.9) || Math.max(...rec.mean ?? [0]) < 8 || changed === 0)) notes.badBakes.push(`${k} ${role} ${JSON.stringify(rec)}`);
  }
  const materials = new Map(), sized = new Map(), stretches = new Map(), stretched = new Set(), out = { tiles: {}, prototypes: {}, materials: {}, census, notes, shaders: covered };
  for (const k of [...tiles.keys()].sort()) {
    const t = tiles.get(k), [ox, oz] = originOf(k), meshes = [], own = [], ownTex = [];
    const groundish = [...t.draws.values()].filter((g) => ['ground', 'ground_base', 'drape'].includes(g.mat.id));
    let rect = { x: ox, z: oz, span: T };
    if (k === 'outer' && groundish.length) {
      let r = [Infinity, -Infinity, Infinity, -Infinity];
      for (const g of groundish) for (const p of g.parts) for (let i = 0; i < p.P.length; i += 3) r = [Math.min(r[0], p.P[i]), Math.max(r[1], p.P[i]), Math.min(r[2], p.P[i + 2]), Math.max(r[3], p.P[i + 2])];
      rect = { x: (r[0] + r[1]) / 2, z: (r[2] + r[3]) / 2, span: Math.max(r[1] - r[0], r[3] - r[2]) };
    }
    // One picture for the ground and what is laid on it: the ground's own triangles stand a few
    // centimetres above a road's in places (1835: 11% of it), and must not show there. The web hides
    // them with a depth offset, which geometry has no form of.
    if (k !== 'outer') { const g = groundSheets(groundish.filter((q) => q.mat.id !== 'drape').flatMap((q) => q.parts), k), all = (notes.ground ??= { points: 0, twice: 0, widest_m: 0, over_field_m: 0, at: null, tiles: 0 });
      all.points += g.points; all.twice += g.twice; if (g.twice) all.tiles++; if (g.widest_m > all.widest_m) { all.widest_m = r5(g.widest_m); all.at = g.at; } all.over_field_m = Math.max(all.over_field_m, r5(g.over_field_m)); }
    const drapes = [...new Set(groundish.filter((q) => q.mat.id === 'drape').map((q) => q.layer))].sort(), laid = drapes.length ? 'drape' : 'ground';
    for (const g of [...groundish, ...[...t.draws.values()].filter((q) => q.mat.id === 'burnt')]) {
      const burnt = g.mat.id === 'burnt', role = burnt ? 'burnt' : laid; let i = own.findIndex((m) => m.role === role);
      if (i < 0) {
        const img = burnt ? await bakeChar(rect) : await bake(rect, drapes.length ? drapes : null), bare = groundish.filter((q) => q.mat.id !== 'drape');
        if (burnt) judge(k, 'burnt', img, [g], rect); else for (const layer of drapes) judge(k, layer, img, groundish.filter((q) => q.layer === layer), rect);
        if (!burnt && bare.length) judge(k, 'ground', img, bare, rect);
        i = own.push({ role, name: `${role}_${k.replace(/-/g, 'm')}_baked_from_above`, hash: img.hash }) - 1;
        const old = again.has(k) && await sameButRounded(img, `/__tiles/stored/tiles/${k}/ground.glb`, `${own[i].name}_t0`);
        if (old) { img.px = old.px; if (old.off) rounded[`${k} ${role}`] = old.off; }
        // Not the material's own name: Unreal keeps one name for one asset and would rename it.
        own[i].t = ownTex.push({ name: `${own[i].name}_t0`, png: await encodePng(img), wrapS: 33071, wrapT: 33071 }) - 1;
        if (img.share && again.has(k)) { const old = await sameButRounded(img.share, `/__tiles/stored/tiles/${k}/ground.glb`, `${own[i].name}_far`); if (old) { img.share.px = old.px; if (old.off) rounded[`${k} ${role} far`] = old.off; } }
        if (img.share) own[i].far = ownTex.push({ name: `${own[i].name}_far`, png: await encodePng(img.share), wrapS: 33071, wrapT: 33071 }) - 1;
      }
      g.own = i;
      const s = rect.span * (1 + 2 * MARGIN), x0 = rect.x - ox - s / 2, z1 = rect.z - oz + s / 2;
      for (const p of g.parts) { p.UV = new Float32Array(p.P.length / 3 * 2); for (let i2 = 0, q = 0; i2 < p.P.length; i2 += 3, q += 2) { p.UV[q] = (p.P[i2] - x0) / s; p.UV[q + 1] = (z1 - p.P[i2 + 2]) / s; } }
    }
    // A roof wound inside out is drawn from above too.
    if (k !== 'outer') roofsTurned([...t.draws.values()], (g) => groundish.includes(g), (g, kept, faces, m2) => { const e = ((notes.insideOut ??= {})[kept] ??= {})[`${g.layer}: ${g.mat.id}`] ??= { faces: 0, m2: 0 }; e.faces += faces; e.m2 = r5(e.m2 + m2); });
    // One mesh per layer and material, parts in the order of their own hashes.
    const names = new Map(), rows = [];
    for (const g of [...t.draws.values()].sort((p, q) => (p.layer + p.mat.id < q.layer + q.mat.id ? -1 : 1))) {
      if (g.own == null) g.parts = g.parts.map((p) => settled(g.layer, g.mat, p));
      const parts = []; for (const p of g.parts) parts.push([await sha(p.P, p.N, p.UV ?? '', p.UV1 ?? '', p.C ?? '', p.I, ...(p.UV2 ? [p.UV2, p.UV3] : [])), p]);
      parts.sort((p, q) => (p[0] < q[0] ? -1 : 1));
      const mid = g.own != null ? own[g.own].name : g.mat.id; let list = [], verts = 0, tris = 0;
      const flush = () => { if (!list.length) return; const m = joinParts(list); let name = `${slug(g.layer)}__${mid}`; const n = names.get(name) || 0; names.set(name, n + 1); if (n) name += `__${n}`; meshes.push({ name, primitives: [{ ...m, material: mid }] }); rows.push({ name, layer: g.layer, material: mid, vertices: m.P.length / 3, triangles: m.I.length / 3 }); list = []; verts = 0; };
      for (const [, p] of parts) { if (verts + p.P.length / 3 > 1_000_000) flush(); list.push(p); verts += p.P.length / 3; tris += p.I.length / 3; }
      flush();
      if (k === 'outer' && g.layer === 'terrain' && (g.own != null || g.mat.id.startsWith('water_surface'))) {   // out to the horizon
        const far = toHorizon(joinParts(g.parts)), name = `horizon__${mid}`; meshes.push({ name, primitives: [{ ...far, material: mid }] });
        rows.push({ name, layer: 'horizon', material: mid, vertices: far.P.length / 3, triangles: far.I.length / 3 }); t.layerCounts.horizon = (t.layerCounts.horizon || 0) + far.I.length / 3;
      }
      if (g.own == null) { materials.set(g.mat.id, g.mat); cover(g.mat.id, g.mat.patched, g.parts.reduce((m, p) => m + sizeOf(p), 0)); }
      t.layerCounts[g.layer] = (t.layerCounts[g.layer] || 0) + tris;
    }
    const rec = { origin: [ox, 0, oz], meshes: rows, layers: Object.fromEntries(Object.entries(t.layerCounts).sort()), instances: {}, structures: t.structures.length,
      ground_m2: Math.round([...t.draws.values()].filter((g) => g.mat.id === 'ground').reduce((n, g) => n + g.parts.reduce((m, p) => m + flatArea(p), 0), 0)) };
    if (k !== 'outer') rec.ground_probe = [[0, 0], [-50, -50], [50, -50], [-50, 50], [50, 50]].map(([dx, dz]) => { const e = ox + dx, n = -(oz + dz); return [e, n, r5(a.terrain.groundHeight(e, n))]; });
    if (meshes.length) {
      const matNames = [...new Set(meshes.map((m) => m.primitives[0].material))].sort();
      for (const m of meshes) m.primitives[0].material = matNames.indexOf(m.primitives[0].material);
      // Shared materials are named here and defined once in materials/<id>.glb.
      await put(`tiles/${k}/tile.glb`, writeGlb({ meshes, materials: matNames.map((name) => ({ name })) }));
    }
    if (own.length) await put(`tiles/${k}/ground.glb`, writeGlb({ meshes: [], ...swatches(own.map((m) => ({ name: m.name, pbrMetallicRoughness: { baseColorTexture: { index: m.t }, metallicFactor: 0, roughnessFactor: 1 }, ...(m.far == null ? {} : { occlusionTexture: { index: m.far, strength: 0 } }), alphaMode: 'MASK', alphaCutoff: 0.5, doubleSided: true }))), textures: ownTex }));
    if (t.instances.size || t.structures.length) {
      const inst = [...t.instances.values()].sort((p, q) => (p.layer + p.prototype < q.layer + q.prototype ? -1 : 1));
      for (const i of inst) { i.rows.sort((p, q) => { for (let c = 0; c < p.length; c++) if (p[c] !== q[c]) return p[c] - q[c]; return 0; }); rec.instances[i.layer] = (rec.instances[i.layer] || 0) + i.rows.length; const some = stretches.get(i.prototype) ?? []; for (const r of i.rows) if (some.length < 200) some.push([r[7], r[8], r[9]]); stretches.set(i.prototype, some); sized.set(i.prototype, (sized.get(i.prototype) ?? 0) + i.rows.reduce((m, r) => m + Math.abs(r[7] * r[8] * r[9]) ** (2 / 3), 0)); }
      await put(`tiles/${k}/instances.json`, enc.encode(JSON.stringify({ frame: 'renderer world minus origin: x east, y up, z south, metres; [x,y,z, qx,qy,qz,qw, sx,sy,sz(, r,g,b)]', origin: [ox, 0, oz], instances: inst, structures: t.structures })));
    }
    if (plants.has(k)) await put(`tiles/${k}/flora.json`, enc.encode(JSON.stringify({ note: 'one row a plant: what the web dealt, and the shared shape it stands as here', scene_date_layer: 'flora.js, 1 July noon', plants: plants.get(k).sort((p, q) => p.e - q.e || p.n - q.n || (p.set < q.set ? -1 : 1)) })));
    if (notes.fair?.liberties[k]) rec.liberties = notes.fair.liberties[k];
    out.tiles[k] = rec; tiles.delete(k);
  }
  if (bake.far?.tint) { const { px, record } = await farRecord(materialsOf.read, bake.far); await put(record.file, px); out.far_layer = record; }
  else if (bake.far?.covers) throw new Error('the web lays its far prairie here, and no tile shows the colour of the ground it is laid by');
  mark('tiles');
  for (const p of [...prototypes.values()].filter((q) => q.count).sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const mats = [...new Set(p.levels.flatMap((l) => l.parts.map((q) => q.mat.id)))].sort(); for (const l of p.levels) for (const q of l.parts) { materials.set(q.mat.id, q.mat); cover(q.mat.id, q.mat.patched, l === p.levels[0] ? (sized.get(p.id) ?? 0) * sizeOf(q.d) : 0); }
    if (leans(p.levels[0].parts.map((q) => q.d), stretches.get(p.id) ?? [])) for (const l of p.levels) for (const q of l.parts) stretched.add(q.mat.id);
    await put(`prototypes/${p.id}.glb`, writeGlb({ meshes: p.levels.map((l, i) => ({ name: `${p.id}_L${i}`, primitives: l.parts.map((q) => ({ ...q.d, material: mats.indexOf(q.mat.id) })) })), materials: mats.map((name) => ({ name })) }));
    out.prototypes[p.id] = { kind: p.kind, instances: p.count, gone_beyond_m: p.gone, ...(/^flora |railway-tufts/.test(p.kind) ? { casts_shadow: false } : {}), ...(p.solid ? { solid: true } : {}), materials: mats, levels: p.levels.map((l) => ({ distance_m: l.distance_m, triangles: l.parts.reduce((n, q) => n + q.d.I.length / 3, 0), ...(l.closed ? { closed: l.closed } : {}) })) };
  }
  for (const [id, m] of [...materials].sort((p, q) => (p[0] < q[0] ? -1 : 1))) {
    await put(`materials/${id}.glb`, await materialFile(m));
    out.materials[id] = { vertex_colours: m.vertexColours, textures: m.textures.length, ...(m.fades ? { soft_edges: true } : {}), ...(m.over ? { over: m.over } : {}), ...(m.times ? { corner_times: m.times } : {}), ...(m.cardFrom ? { card_from_m: m.cardFrom } : {}), ...(stretched.has(id) ? { stretched: true } : {}), ...(m.photo ? { photo: m.photo, numbers: "TEXCOORD_1.x the photograph's layer, -1 for none" } : {}), ...(m.second ? { second: m.second.of, numbers: `TEXCOORD_1 ${m.second.of}, times ${m.second.times}` } : {}), ...notes.fair?.recipes[m.of ?? id] };
  }
  if (notes.ground && !notes.ground.points && (!ONLY_LAYERS || ONLY_LAYERS.includes('terrain'))) throw new Error('the check of the ground found no ground in any tile');
  if (notes.ground?.twice) throw new Error(`the ground is drawn at two heights at ${notes.ground.twice} of ${notes.ground.points} places in ${notes.ground.tiles} tiles, up to ${notes.ground.widest_m} m apart at e ${notes.ground.at[0]}, n ${notes.ground.at[1]}: it would stand above what the web lays on it`);
  if (folded.size) throw new Error(`more than half of the triangles have no area, so only the web's shader opens the shape, and nothing here says how: ${[...folded].map(([k, n]) => `${k}, ${n}`).sort().join('; ')}`);
  if (unsettled.size) throw new Error(`a picture's positions lie too far from nought for Unreal's 16 bits, and it does not repeat by a whole number: ${[...unsettled].map(([k, n]) => `${k}: ${n} triangles`).sort().join('; ')}`);
  mark('library');
  const crowns = await import('/renderers/web/js/tree-instances.js').then((x) => x.liveCrowns?.().length).catch(() => null);
  notes.liveCrowns = crowns; notes.shaderPatched = [...notes.shaderPatched].sort(); notes.linearColours = [...(notes.linearColours ?? [])].sort(); if (notes.colourUnderCut) notes.colourUnderCut = [...notes.colourUnderCut].sort(); notes.layersSkipped.sort(); notes.baked = bake.count; notes.ms = marks; notes.rounded = rounded;
  out.layers = [...seen].sort();
  // Toward the sun, and named places with the height the web stands a visitor at.
  out.sun = a.world?.direction?.toArray?.().map(r5) ?? null;
  const height = (e, n) => r5((a.terrain.surfaceHeight ?? a.terrain.groundHeight)(e, n));
  out.places = [{ name: 'spawn', e: spawn.local_e, n: spawn.local_n }, ...structures.filter((s) => /bridge/.test(s.id)).map((s) => ({ name: s.id, e: s.matrix[12], n: -s.matrix[14] }))].map((p) => ({ ...p, height: height(p.e, p.n) }));
  return out;
}

const MARGIN = 4 / 1024;
/** One shared material as its own file. */
async function materialFile(m) {
  const tex = []; for (let i = 0; i < m.textures.length; i++) tex.push({ name: `${m.id}_t${i}`, png: await encodePng(m.textures[i]), wrapS: m.textures[i].wrapS, wrapT: m.textures[i].wrapT });
  return writeGlb({ ...swatches([m.json]), textures: tex });
}
export { materialPort, materialFile, put, sha, slug };   // for plants_year.js
/** Interchange imports a material only where a mesh wears it: a 1 cm swatch for each. */
function swatches(materials) {
  return { materials, meshes: materials.map((m, i) => ({ name: `swatch_${m.name}`, primitives: [{ material: i,
    P: new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0, 0.01]), N: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), UV: new Float32Array([0, 0, 1, 0, 0, 1]), I: new Uint32Array([0, 2, 1]) }] })) };
}
function joinParts(list) {
  if (list.length === 1) return list[0];
  const nv = list.reduce((n, p) => n + p.P.length / 3, 0), ni = list.reduce((n, p) => n + p.I.length, 0), f = list[0];
  const out = { P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), UV: f.UV && new Float32Array(nv * 2), UV1: f.UV1 && new Float32Array(nv * 2), C: f.C && new Uint16Array(nv * 4), I: new Uint32Array(ni), ...(f.UV2 ? { UV2: new Float32Array(nv * 2), UV3: new Float32Array(nv * 2) } : {}) };
  let v = 0, i = 0;
  for (const p of list) { out.P.set(p.P, v * 3); out.N.set(p.N, v * 3); if (out.UV) out.UV.set(p.UV, v * 2); if (out.UV1) out.UV1.set(p.UV1, v * 2); if (out.UV2) { out.UV2.set(p.UV2, v * 2); out.UV3.set(p.UV3, v * 2); } if (out.C) out.C.set(p.C, v * 4); for (let k = 0; k < p.I.length; k++) out.I[i + k] = p.I[k] + v; v += p.P.length / 3; i += p.I.length; }
  return out;
}

/** The web's layer of the far prairie: its uniforms, which all its grounds share, or null in a year that lays none (flora.js, handFarSwardToGround). */
function farLayer(terrain, renderer) {
  const held = new Set(); terrain.traverse((o) => { for (const m of [].concat(o.material ?? [])) { const u = m && renderer.properties.get(m).uniforms; if (u?.uFarSwRamp) held.add(u); } });
  if (!held.size) throw new Error('terrain.js: no ground carries uFarSwRamp, so the far prairie cannot be told from the ground');
  const [u, ...rest] = held; if (rest.some((v) => v.uFarSwRamp.value !== u.uFarSwRamp.value || v.uFarSwGain.value !== u.uFarSwGain.value)) throw new Error('terrain.js: its grounds no longer share one far prairie');
  return u.uFarSwRamp.value.x < 1e6 ? { u } : null;
}
/** What the importer lays it by: the web's map, as the graphics card holds it, and the web's numbers. */
async function farRecord(read, { u, tint }) {
  const { w, h, px } = await read(u.uFarSwMap.value), b = u.uFarSwBox.value, r = u.uFarSwRamp.value;
  return { px, record: { file: 'sward/ground.bin', w, h, box: [b.x, b.y, 1 / b.z, 1 / b.w], start_m: r.x, full_m: r.y, streak: r.z, grain_m: r.w, gain: u.uFarSwGain.value.toArray(), tint } };
}

/** What the ground's shader draws, seen from straight above, over the light a white ground
 *  receives, so the sun is not baked in (export_web_slice.mjs has the long account). */
function groundBaker({ a, scene, renderer, N, sabotage }) {
  const terrain = a.terrain.group, white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType });
  const enc8 = (v) => 255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  /** drapes: the draped layers to draw over the ground, or null for the ground alone. */
  const fn = async (rect, drapes) => {
    const show = new Set([terrain]); if (drapes) for (const c of scene.children) if (DRAPED.has(c.name)) show.add(c);
    const hidden = []; const hide = (o) => { if (o.visible) { hidden.push(o); o.visible = false; } };
    for (const c of scene.children) if (!show.has(c) && !c.isLight) hide(c);
    a.terrain.updateGroundReach({ x: rect.x, y: 40, z: rect.z });
    // Nor the base: the white picture has no shader to cut it away, and the eye here stands over the measured ground.
    terrain.traverse((o) => { if (/water|base/i.test(o.name || '')) hide(o); });
    const fog = scene.fog, bg = scene.background, relight = evenLight(scene); scene.fog = null; scene.background = null;
    const s = rect.span * (1 + 2 * MARGIN), cam = new THREE.OrthographicCamera(-s / 2, s / 2, s / 2, -s / 2, 0.5, 400);
    cam.position.set(rect.x, 40, rect.z); cam.up.set(0, 0, -1); cam.lookAt(rect.x, 0, rect.z); cam.updateMatrixWorld(true);
    const read = () => { const px = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); return px; };
    const prev = renderer.getRenderTarget(), pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha();
    const draw = () => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); return read(); };
    // The test's own fault: a layer that never reaches the picture.
    for (const c of scene.children) if (sabotage && c.name === sabotage) hide(c);
    // The far prairie (terrain.js, FAR_SWARD_FRAGMENT) comes over the ground with the distance from the visitor, and this eye stands 40 m up: the
    // picture is taken without it, and how much of each spot it would cover at its fullest is a picture of its own. Drawn black, it leaves 1 - share.
    if (fn.far === undefined) { draw(); fn.far = farLayer(terrain, renderer); }
    const ramp = fn.far?.u.uFarSwRamp.value, gain = fn.far?.u.uFarSwGain.value, was = fn.far && [ramp.clone(), gain.clone()];
    const laid = (on, k) => { ramp.set(on ? -2 : 1e6, on ? -1 : 2e6, was[0].z, was[0].w); gain.setScalar(k); }; if (fn.far) laid(false, 1);
    const colour = draw(), changes = {};
    let share = null, tint = null;
    if (fn.far) {
      laid(true, 0); const black = draw(), n = N >> 1, px = new Uint8Array(n * n * 4).fill(255); let some = false;
      const of = (i) => { const a = colour[i * 4] + colour[i * 4 + 1] + colour[i * 4 + 2], b = black[i * 4] + black[i * 4 + 1] + black[i * 4 + 2]; return a > 1e-5 ? Math.min(1, Math.max(0, 1 - b / a)) : 0; };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = 2 * (y * N + x), v = Math.round(255 * (of(2 * y * N + 2 * x) + of(2 * y * N + 2 * x + 1) + of((2 * y + 1) * N + 2 * x) + of((2 * y + 1) * N + 2 * x + 1)) / 4), o = (y * n + x) * 4; px[o] = px[o + 1] = px[o + 2] = v; some ||= v > 0; }
      if (some) fn.far.covers = true;
      if (some && !fn.far.tint) {   // the colour is the ground's, however little of this tile the layer covers: for these draws it lies everywhere, with no town's turf and no street over it
        const map = fn.far.u.uFarSwMap, its = map.value, turf = fn.far.u.uTurfBox?.value, box = turf?.clone(), over = scene.children.filter((c) => c !== terrain && c.visible && !c.isLight), full = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
        full.needsUpdate = true; map.value = full; turf?.set(0, 0, 0, 0); for (const c of over) c.visible = false;
        laid(false, 1); tint = { bare: draw() }; laid(true, 0); tint.black = draw(); laid(true, 1e6); tint.white = draw();
        map.value = its; turf?.copy(box); for (const c of over) c.visible = true; full.dispose();
      }
      share = some ? { w: n, h: n, px, opaque: true } : null; ramp.copy(was[0]); gain.copy(was[1]); laid(false, 1);
    }
    // Is each layer really in the picture? Draw it again without that layer: something must change.
    for (const layer of drapes ?? []) {
      const out = scene.children.filter((c) => c.name === layer && c.visible); for (const c of out) c.visible = false;
      const less = draw(); for (const c of out) c.visible = true;
      let n = 0; for (let i = 0; i < N * N; i++) if (less[i * 4] !== colour[i * 4] || less[i * 4 + 1] !== colour[i * 4 + 1] || less[i * 4 + 2] !== colour[i * 4 + 2]) n++; changes[layer] = n;
    }
    const swapped = [];
    for (const c of scene.children) if (show.has(c)) { if (c !== terrain) hide(c); else c.traverse((o) => { if (o.isMesh && !/water/i.test(o.name || '')) { swapped.push([o, o.material]); o.material = white; } }); }
    const light = draw();
    for (const [o, m] of swapped) o.material = m;
    if (fn.far) { ramp.copy(was[0]); gain.copy(was[1]); }
    if (tint) {   // the ground's own colour, which the web multiplies the layer by: one for the whole year, or this cannot be laid by one material
      const all = [[], [], []]; for (let i = 0; i < N * N; i += 7) { const a = tint.bare[i * 4] + tint.bare[i * 4 + 1] + tint.bare[i * 4 + 2], b = tint.black[i * 4] + tint.black[i * 4 + 1] + tint.black[i * 4 + 2], w = a > 1e-5 ? 1 - b / a : 0; if (w > 0.3) for (let k = 0; k < 3; k++) all[k].push((tint.white[i * 4 + k] - tint.black[i * 4 + k]) / w / Math.max(1e-4, light[i * 4 + k])); }
      if (all[0].length > 500) { for (const v of all) v.sort((p, q) => p - q); const at = (v, q) => v[Math.floor(q * (v.length - 1))]; if (all.some((v) => at(v, 0.95) - at(v, 0.05) > 0.04)) throw new Error(`the ground under the far prairie has no one colour: ${all.map((v) => [at(v, 0.05), at(v, 0.95)].map((x) => x.toFixed(3)).join(' to '))}`); fn.far.tint = all.map((v) => Math.round(at(v, 0.5) * 1000) / 1000); }
    }
    relight();
    renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa); for (const o of hidden) o.visible = true; scene.fog = fog; scene.background = bg;
    const px = new Uint8Array(N * N * 4); let opaque = true;
    for (let i = 0; i < N * N; i++) {
      for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.round(enc8(Math.max(0, colour[i * 4 + k]) / Math.max(1e-4, light[i * 4 + k])));
      px[i * 4 + 3] = colour[i * 4 + 3] > 0.5 ? 255 : 0; if (!px[i * 4 + 3]) { opaque = false; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0; }
    }
    fn.count++;
    return { w: N, h: N, px, opaque, hash: await sha(px), changes, share };
  };
  fn.count = 0;
  return fn;
}
