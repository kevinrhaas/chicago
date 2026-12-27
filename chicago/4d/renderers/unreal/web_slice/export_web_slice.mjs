#!/usr/bin/env node
/**
 * export_web_slice.mjs — export what the web renderer actually draws, inside a
 * square slice of one year's town, as glTF binaries an engine can import.
 *
 *   node export_web_slice.mjs --url <renderer url> --year 1835 \
 *        --center-e 107 --center-n -103 --half 220 --out <dir> \
 *        [--pose e,n,alt,yaw,pitch] [--layers a,b] [--skip a,b] [--settle 25]
 *        [--tree-near 150]   the near elm for every street tree this close, not only within 10 m
 *
 * It opens the renderer in Playwright Chromium, enters the town the way a
 * visitor does, waits for the town to settle, then walks the live THREE scene:
 * every visible mesh, instanced mesh and skinned figure is baked to world space,
 * cropped to the slice by triangle centroid, grouped by top-level layer and by
 * material, and written as one GLB per layer (`<out>/<layer>.glb`). A web still
 * from the same pose is written beside them (`web.jpg`), with `export.json`
 * (stamp: source version, year, slice, pose, per-layer counts, and what glTF
 * could not carry). This follows docs/GLB-CONTRACT.md § "Layers drawn at load":
 * the code that draws a layer is the code that exports it.
 *
 * What it cannot carry, named rather than approximated: shader patches
 * (onBeforeCompile wear, wind, plank grain), animation (figures are baked at the
 * pose they hold at export), points, lines, sprites and cards.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => {
  if (v.startsWith('--')) a.push([v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return a;
}, []));
const require = createRequire(import.meta.url);
const { chromium } = require(args.playwright || 'playwright');

const URL_BASE = args.url || 'https://dev.chicago.polecat.live/4d/dev/';
const YEAR = args.year || '1835';
// The slice centre: given, or wherever the visitor stands once in the town.
let CE = args['center-e'] != null ? Number(args['center-e']) : null, CN = args['center-n'] != null ? Number(args['center-n']) : null;
const HALF = Number(args.half ?? 200);
const OUT = path.resolve(args.out || `web-slice-${YEAR}`);
const SETTLE_S = Number(args.settle ?? 25);
const POSE = (args.pose || '').split(',').filter(Boolean).map(Number);
const LAYERS = args.layers ? args.layers.split(',') : null;
const FIGURES = args.figures !== 'false';   // T-3909: the near figures as skinned, animated GLBs
const SKIP = new Set((args.skip || 'sky,night-lights,name-cards,traffic-cards').split(','));
if (FIGURES) SKIP.add('humans');
const EXPORTER = args.exporter || 'https://cdn.jsdelivr.net/npm/three@0.185.1/examples/jsm/exporters/GLTFExporter.js';
const VERSION = 'web-slice/1';

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
const files = new Map();
await page.exposeFunction('__sliceChunk', (name, b64) => {
  if (!files.has(name)) files.set(name, []);
  files.get(name).push(Buffer.from(b64, 'base64'));
});

const u = new URL(URL_BASE);
u.searchParams.set('year', YEAR);
u.searchParams.set('keep-geometry', '1'); // upload-release.js keeps CPU arrays for the harness
u.searchParams.set('residency', '0');
// The page leaves a mesh out of a draw while its program is built for a new kind of target
// (program-warm.js `switching`, since f2935ccff4baf0). A bake draws the ground once into a float
// target, so with that on the picture of the ground comes out empty.
u.searchParams.set('warm', '0');
// The page draws a street tree at its near detail only within 10 m of the visitor, whom a slice
// does not follow: elsewhere in it a visitor would stand under the coarse tree. Widen the page's
// own ring; the trees are still the ones its code grows.
const TREE_NEAR = Number(args['tree-near'] ?? 0);
let widened = 0;
if (TREE_NEAR > 0) {
  await page.route(/\/street-trees\.js(\?|$)/, async (route) => {
    const got = await route.fetch(), text = await got.text();
    const body = text.replace(/(const (?:STREET|WINTER)_LEVELS = \{\s*full: \{ near: )[\d.]+(, mid: )[\d.]+/g, (_, a, b) => { widened++; return a + TREE_NEAR + b + TREE_NEAR; });
    await route.fulfill({ response: got, body });
  });
}
console.log('open', u.href);
await page.goto(u.href);
await page.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900_000 });
if (TREE_NEAR > 0 && widened !== 2) throw new Error(`--tree-near: ${widened} of 2 tree rings found in the page's street-trees.js`);
await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
await page.evaluate(() => {
  const a = window.__chicago4d;
  if (a.welcome?.state !== 'welcome') a.welcome.show?.();
  a.welcome.enter('spawn');
});
if (POSE.length >= 2) {
  await page.evaluate(([e, n, alt, yaw, pitch]) => {
    const a = window.__chicago4d;
    const p = { local_e: e, local_n: n, yaw_deg: yaw ?? 0, pitch_deg: pitch ?? 0 };
    if (alt != null && !Number.isNaN(alt)) p.altitude_m = alt;
    a.walker.teleport(p);
  }, POSE);
}
console.log(`settling ${SETTLE_S}s`);
await page.waitForTimeout(SETTLE_S * 1000);
// The still a visitor would see from this pose, with the page's chrome hidden.
await page.evaluate(() => {
  const a = window.__chicago4d;
  for (const v of Object.values(a)) {
    const o = v?.isObject3D ? v : v?.group?.isObject3D ? v.group : null;
    if (!o) continue; let r = o; while (r.parent) r = r.parent;
    if (r.isScene) { for (const c of r.children) if (['name-cards', 'traffic-cards'].includes(c.name)) c.visible = false; break; }
  }
});
await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden !important} canvas#view{visibility:visible !important}' });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, 'web.jpg'), quality: 90 });
const pose = await page.evaluate(() => {
  const a = window.__chicago4d, c = a.camera;
  const d = c.getWorldDirection(new c.position.constructor());
  return { position: c.position.toArray(), direction: d.toArray(), fov: c.fov, aspect: c.aspect,
    hfovDeg: 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) * 180 / Math.PI,
    walker: a.walker?.state ? { e: a.walker.state.e, n: a.walker.state.n } : null,
    version: a.version, three: a.three, sun: a.world?.direction?.toArray?.() ?? null,
    sunElevationDeg: a.world?.sun?.elevationDeg ?? null };
});
console.log('pose', JSON.stringify(pose));
if (CE == null) CE = pose.position[0];
if (CN == null) CN = -pose.position[2];

// The structures in the slice, as the web places them (buildings.js matrixOf), so
// an engine can stand the committed full-detail masters where the web stands its
// lighter copies.
const structures = await page.evaluate(({ CE, CN, HALF }) => {
  const a = window.__chicago4d, out = [];
  for (const [id, rec] of a.registry) {
    const m = a.buildings?.matrixOf?.(id);
    const asset = rec.sidecar?.asset;
    if (!m || !asset || rec.drawnBy) continue;
    const x = m.elements[12], z = m.elements[14];
    if (Math.abs(x - CE) > HALF + 40 || Math.abs(-z - CN) > HALF + 40) continue;
    out.push({ id, asset, web_asset_url: rec.assetUrl ?? null, matrix: Array.from(m.elements) });
  }
  return out;
}, { CE, CN, HALF });
fs.writeFileSync(path.join(OUT, 'structures.json'), JSON.stringify({ frame: 'renderer world, column-major THREE.Matrix4', structures }, null, 1));
console.log('structures in slice', structures.length);

const report = await page.evaluate(async ({ CE, CN, HALF, LAYERS, SKIP, EXPORTER, DEBUG_LAYER, FIGURES }) => {
  const THREE = await import('three');
  const { GLTFExporter } = await import(EXPORTER);
  const a = window.__chicago4d;
  let scene = null;
  for (const v of Object.values(a)) {
    const o = v?.isObject3D ? v : v?.group?.isObject3D ? v.group : null;
    if (!o) continue;
    let r = o; while (r.parent) r = r.parent;
    if (r.isScene) { scene = r; break; }
  }
  if (!scene) throw new Error('no THREE scene reachable from __chicago4d');
  scene.updateMatrixWorld(true);
  // World: x = east, y = up, z = -north (renderer north is -Z).
  const x0 = CE - HALF, x1 = CE + HALF, z0 = -CN - HALF, z1 = -CN + HALF;
  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const sliceBox = new THREE.Box3(new THREE.Vector3(x0, -1e4, z0), new THREE.Vector3(x1, 1e4, z1));

  const visibleUp = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const matCache = new Map();
  const notes = { shaderPatched: new Set(), skippedTypes: {}, skinnedBaked: 0, instancesBaked: 0, lodLevelsDropped: 0 };
  const bump = (k) => { notes.skippedTypes[k] = (notes.skippedTypes[k] || 0) + 1; };

  // The page's own renderer: a compressed texture is read back from the GPU copy it
  // already uploaded (its CPU mip data may be gone, and a fresh context cannot
  // decode every compressed format).
  const pageRenderer = (() => {
    // WebGLRenderer's methods are per-instance, so it is found by reference: a
    // breadth-first walk of the harness handle for the renderer drawing #view.
    const view = document.getElementById('view');
    const seen = new Set(); let frontier = [a];
    for (let depth = 0; depth < 5 && frontier.length; depth++) {
      const next = [];
      for (const o of frontier) {
        if (!o || typeof o !== 'object' || seen.has(o)) continue; seen.add(o);
        if (o.isWebGLRenderer && o.domElement === view) return o;
        if (o.isObject3D || o.isBufferGeometry || ArrayBuffer.isView(o) || o instanceof Node) continue;
        let vals; try { vals = o instanceof Map ? [...o.values()] : Object.values(o); } catch { continue; }
        for (const v of vals.slice(0, 400)) if (v && typeof v === 'object') next.push(v);
      }
      frontier = next;
    }
    return null;
  })();
  notes.pageRenderer = !!pageRenderer;
  const readQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, srgb: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float srgb; varying vec2 vUv;
      vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){ vec4 c = textureLod(map, vUv, 0.0); gl_FragColor = vec4(srgb > 0.5 ? enc(c.rgb) : c.rgb, c.a); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  readQuad.frustumCulled = false;
  const readScene = new THREE.Scene(); readScene.add(readQuad);
  const readCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function gpuRead(t) {
    if (!pageRenderer) return null;
    const w0 = t.image?.width || t.source?.data?.width, h0 = t.image?.height || t.source?.data?.height;
    if (!w0 || !h0) return null;
    // Power-of-two sides (at most 2048), so Unreal builds mips and streams it: an NPOT
    // texture imports uncompressed with no mips (the 1365x2048 leaf atlas did).
    const pot = (v) => Math.min(2048, 2 ** Math.round(Math.log2(Math.max(1, v))));
    const w = pot(w0), h = pot(h0);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
    readQuad.material.uniforms.map.value = t;
    readQuad.material.uniforms.srgb.value = t.colorSpace === THREE.SRGBColorSpace ? 1 : 0;
    const prev = pageRenderer.getRenderTarget(), prevXr = pageRenderer.xr.enabled;
    pageRenderer.setRenderTarget(rt); pageRenderer.render(readScene, readCam); pageRenderer.setRenderTarget(prev);
    const px = new Uint8Array(w * h * 4); pageRenderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); const id = ctx.createImageData(w, h); id.data.set(px); ctx.putImageData(id, 0, 0);
    const out = new THREE.CanvasTexture(cv);
    for (const k2 of ['wrapS', 'wrapT', 'colorSpace', 'channel', 'magFilter', 'minFilter']) out[k2] = t[k2];
    out.flipY = false; out.repeat.copy(t.repeat); out.offset.copy(t.offset); out.rotation = t.rotation; out.center.copy(t.center);
    out.name = t.name; out.userData = { mimeType: 'image/png' };
    notes.gpuRead = (notes.gpuRead || 0) + 1;
    return out;
  }
  const texCache = new Map();
  /** GLTFExporter reads images, canvases, bitmaps and compressed textures; a
   *  DataTexture's bytes are drawn into a canvas first. Others are dropped, noted. */
  function portTexture(t) {
    if (texCache.has(t.uuid)) return texCache.get(t.uuid);
    let out = null; const img = t.image;
    const ok = (i) => (typeof HTMLImageElement !== 'undefined' && i instanceof HTMLImageElement) || (typeof HTMLCanvasElement !== 'undefined' && i instanceof HTMLCanvasElement)
      || (typeof ImageBitmap !== 'undefined' && i instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && i instanceof OffscreenCanvas);
    if (t.isDataArrayTexture || t.isData3DTexture || t.isCubeTexture) { bump('texture:' + t.constructor.name); }
    // Read every 2-D texture back as the GPU samples it: compressed, closed or
    // released images all come out as the pixels a visitor sees.
    else if ((out = gpuRead(t))) { /* read back */ }
    else if (t.isCompressedTexture) out = t;
    else if (ok(img) && !(typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap && img.width === 0)) {
      out = t;
      // Unreal's glTF reader refuses EXT_texture_webp: write anything not PNG/JPEG as PNG.
      const mime = t.userData?.mimeType;
      if (mime && !/png|jpe?g/.test(mime)) { out = t.clone(); out.userData = { ...t.userData, mimeType: 'image/png' }; notes.reencoded = (notes.reencoded || 0) + 1; }
    }
    else if (img && img.data && img.width && img.height) {
      const { width: w, height: h, data } = img; const px = w * h; const ch = Math.round(data.length / px);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d'); const id = ctx.createImageData(w, h);
      const scale = (data instanceof Float32Array || data instanceof Float64Array) ? 255 : (data instanceof Uint16Array ? 255 / 65535 : 1);
      for (let i = 0; i < px; i++) {
        for (let c = 0; c < 3; c++) id.data[i * 4 + c] = Math.max(0, Math.min(255, data[i * ch + Math.min(c, ch - 1)] * scale));
        id.data[i * 4 + 3] = ch === 4 ? Math.max(0, Math.min(255, data[i * 4 + 3] * scale)) : 255;
      }
      ctx.putImageData(id, 0, 0);
      out = new THREE.CanvasTexture(cv);
      for (const k of ['wrapS', 'wrapT', 'flipY', 'colorSpace', 'channel', 'magFilter', 'minFilter']) out[k] = t[k];
      out.repeat.copy(t.repeat); out.offset.copy(t.offset); out.rotation = t.rotation; out.center.copy(t.center);
      out.name = t.name;
      notes.dataTextures = (notes.dataTextures || 0) + 1;
    } else bump('texture:' + (img?.constructor?.name ?? 'none'));
    texCache.set(t.uuid, out);
    return out;
  }
  function portMaterial(m, vertexColors) {
    const key = m.uuid + (vertexColors ? ':vc' : '');
    if (matCache.has(key)) return matCache.get(key);
    if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) notes.shaderPatched.add(m.name || m.type);
    const s = new THREE.MeshStandardMaterial({ name: m.name || `${m.type}_${matCache.size}` });
    s.userData.srcUuid = m.uuid;
    for (const k of ['color', 'emissive']) if (m[k]?.isColor) s[k].copy(m[k]);
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) {
      const t = m[k] && portTexture(m[k]);
      if (t) s[k] = t;
    }
    if (m.normalScale) s.normalScale.copy(m.normalScale);
    s.roughness = m.roughness ?? (m.type === 'MeshBasicMaterial' ? 1 : 0.9);
    s.metalness = m.metalness ?? 0;
    if (m.emissiveIntensity != null) s.emissiveIntensity = m.emissiveIntensity;
    if (m.type === 'MeshBasicMaterial') { s.emissive.copy(m.color ?? new THREE.Color(1, 1, 1)); s.emissiveIntensity = 0.0; }
    // The web flags many solid surfaces `transparent` only so they can fade in; a
    // surface at full opacity with no transmission is exported solid.
    const reallySeeThrough = m.transparent && ((m.opacity ?? 1) < 0.99 || (m.transmission ?? 0) > 0 || !!m.alphaMap);
    s.transparent = reallySeeThrough; s.opacity = m.opacity ?? 1; s.alphaTest = m.alphaTest ?? 0;
    if (m.transparent && !reallySeeThrough) notes.solidified = (notes.solidified || 0) + 1;
    s.side = m.side ?? THREE.FrontSide;
    s.vertexColors = !!(vertexColors || m.vertexColors);
    matCache.set(key, s);
    return s;
  }

  const ATTRS = ['position', 'normal', 'uv', 'uv1', 'color'];
  /** Bake one draw into world space, keep only triangles whose centroid is in the
   *  slice, and return { geometry, material } chunks (one per material group). */
  /** Positions packed in per-piece boxes (compact-streams.js packPositionBoxes, the
   *  plank walks and yard goods): Int16 xyz relative to a box, w naming the box. The
   *  web decodes them in its vertex shader; an export decodes them here. */
  const decodedCache = new WeakMap();
  function positionsOf(g) {
    const pos = g.attributes.position, pb = g.userData?.positionBoxes;
    if (!pb || pos.itemSize !== 4) return pos;
    if (decodedCache.has(g)) return decodedCache.get(g);
    const n = pos.count, f = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = Math.round(pos.getW(i) * 32767) - pb.first - 1;
      const b = pb.boxes, ok = p >= 0 && p * 4 + 3 < b.length;
      const h = ok ? b[p * 4 + 3] : 1;
      f[i * 3] = pos.getX(i) * h + (ok ? b[p * 4] : 0);
      f[i * 3 + 1] = pos.getY(i) * h + (ok ? b[p * 4 + 1] : 0);
      f[i * 3 + 2] = pos.getZ(i) * h + (ok ? b[p * 4 + 2] : 0);
    }
    const out = new THREE.BufferAttribute(f, 3);
    decodedCache.set(g, out); notes.boxDecoded = (notes.boxDecoded || 0) + 1;
    return out;
  }

  function bake(mesh, worldOf, materials, colorOf, range = null) {
    const g = mesh.geometry;
    const pos = positionsOf(g);
    if (!pos) return [];
    const idx = g.index ? g.index.array : null;
    // A BatchedMesh instance reads one geometry's vertex and index range of the
    // shared buffers (its indices are already absolute).
    const v0 = range ? range.vertexStart : 0, v1 = range ? range.vertexStart + range.vertexCount : pos.count;
    const n = v1 - v0;
    const P = new Float32Array(n * 3), N = g.attributes.normal ? new Float32Array(n * 3) : null;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    const M = worldOf; nm.getNormalMatrix(M);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, v0 + i);
      if (mesh.isSkinnedMesh) mesh.applyBoneTransform(v0 + i, v);
      v.applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      if (N) { v.fromBufferAttribute(g.attributes.normal, v0 + i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z; }
    }
    const total = idx ? g.index.count : pos.count;
    let groups, drawStart, drawEnd;
    if (range) { groups = [{ start: idx ? range.indexStart : range.vertexStart, count: idx ? range.indexCount : range.vertexCount, materialIndex: 0 }]; drawStart = 0; drawEnd = total; }
    else { groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }]; drawStart = g.drawRange.start; drawEnd = Math.min(g.drawRange.start + g.drawRange.count, total); }
    const out = [];
    for (const grp of groups) {
      const mat = Array.isArray(materials) ? materials[grp.materialIndex] : materials;
      if (!mat || mat.visible === false) continue;
      if (!(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial || mat.isMeshBasicMaterial || mat.isMeshToonMaterial)) { bump('material:' + mat.type); continue; }
      const s = Math.max(grp.start, drawStart), e = Math.min(grp.start + grp.count, drawEnd);
      const remap = new Int32Array(n).fill(-1); const keep = []; let used = 0;
      for (let t = s; t + 2 < e; t += 3) {
        const a0 = (idx ? idx[t] : t) - v0, a1 = (idx ? idx[t + 1] : t + 1) - v0, a2 = (idx ? idx[t + 2] : t + 2) - v0;
        if (a0 < 0 || a1 < 0 || a2 < 0 || a0 >= n || a1 >= n || a2 >= n) continue;
        const cx = (P[a0 * 3] + P[a1 * 3] + P[a2 * 3]) / 3, cz = (P[a0 * 3 + 2] + P[a1 * 3 + 2] + P[a2 * 3 + 2]) / 3;
        if (!inside(cx, cz)) {
          // A big triangle (water, the thin ground strip) can reach into the slice with
          // its centre outside it: keep any triangle whose box overlaps the slice.
          const tx0 = Math.min(P[a0 * 3], P[a1 * 3], P[a2 * 3]), tx1 = Math.max(P[a0 * 3], P[a1 * 3], P[a2 * 3]);
          const tz0 = Math.min(P[a0 * 3 + 2], P[a1 * 3 + 2], P[a2 * 3 + 2]), tz1 = Math.max(P[a0 * 3 + 2], P[a1 * 3 + 2], P[a2 * 3 + 2]);
          if (tx1 - tx0 < 20 && tz1 - tz0 < 20) continue;
          if (tx1 < x0 || tx0 > x1 || tz1 < z0 || tz0 > z1) continue;
        }
        for (const q of [a0, a1, a2]) { if (remap[q] < 0) remap[q] = used++; keep.push(remap[q]); }
      }
      if (!keep.length) continue;
      const ng = new THREE.BufferGeometry();
      const pick = (src, size, local) => {
        const arr = new Float32Array(used * size);
        for (let q = 0; q < n; q++) { const r = remap[q]; if (r < 0) continue; for (let c = 0; c < size; c++) arr[r * size + c] = local ? local[q * size + c] : src.getComponent(v0 + q, c); }
        return new THREE.BufferAttribute(arr, size);
      };
      ng.setAttribute('position', pick(null, 3, P));
      if (N) ng.setAttribute('normal', pick(null, 3, N));
      for (const k of ['uv', 'uv1']) if (g.attributes[k]) ng.setAttribute(k, pick(g.attributes[k], 2));
      let vc = false;
      if (g.attributes.color && mat.vertexColors) { const c = g.attributes.color; ng.setAttribute('color', pick(c, 3)); vc = true; }
      if (colorOf) {
        const arr = new Float32Array(used * 3);
        const base = ng.attributes.color;
        for (let r = 0; r < used; r++) for (let c = 0; c < 3; c++) arr[r * 3 + c] = (base ? base.getComponent(r, c) : 1) * colorOf[c];
        ng.setAttribute('color', new THREE.BufferAttribute(arr, 3)); vc = true;
      }
      ng.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
      if (!N) ng.computeVertexNormals();
      out.push({ geometry: ng, material: portMaterial(mat, vc) });
    }
    return out;
  }

  const layers = new Map();
  const add = (layer, chunks, name) => {
    if (!chunks.length) return;
    if (!layers.has(layer)) layers.set(layer, { chunks: [], tris: 0, draws: 0, names: new Set() });
    const L = layers.get(layer);
    for (const c of chunks) { L.chunks.push({ ...c, name }); L.tris += c.geometry.index.count / 3; }
    L.draws++;
  };
  const box = new THREE.Box3();
  for (const top of scene.children) {
    const layer = top.name || top.type;
    if (SKIP.includes(layer) || (LAYERS && !LAYERS.includes(layer))) continue;
    top.traverse((o) => {
      if (o.isLOD) { notes.lodLevelsDropped += Math.max(0, o.levels.length - 1); for (const l of o.levels.slice(1)) l.object.visible = false; }
    });
    top.traverse((o) => {
      if (o.isPoints || o.isLine || o.isSprite) { bump(o.type); return; }
      if (o.isBatchedMesh) {
        if (!visibleUp(o)) return;
        const info = o._instanceInfo; const count = info ? info.length : (o.instanceCount ?? 0);
        const m = new THREE.Matrix4(), w = new THREE.Matrix4(), c = new THREE.Color(), c4 = new THREE.Vector4(), rng = {};
        const sph = new THREE.Sphere();
        for (let i = 0; i < count; i++) {
          if (info && !info[i].active) continue;
          if (o.getVisibleAt && !o.getVisibleAt(i)) continue;
          const gid = o.getGeometryIdAt(i);
          if (gid == null || gid < 0) continue;
          o.getMatrixAt(i, m); w.multiplyMatrices(o.matrixWorld, m);
          if (o.getBoundingSphereAt && o.getBoundingSphereAt(gid, sph)) {
            sph.applyMatrix4(w);
            if (sph.center.x < x0 - sph.radius || sph.center.x > x1 + sph.radius || sph.center.z < z0 - sph.radius || sph.center.z > z1 + sph.radius) continue;
          }
          const r = o.getGeometryRangeAt(gid, rng);
          let col = null;
          if (o._colorsTexture) {
            // The batch colour's alpha is a per-instance fade (tree-instances.js patchFade:
            // two detail levels of one tree cross-fade by it). Keep the level that is
            // mostly drawn from this camera, so a tree is exported once, whole.
            o.getColorAt(i, c4);
            if (Math.abs(c4.w) < 0.5) { notes.fadedOut = (notes.fadedOut || 0) + 1; continue; }
            col = [c4.x, c4.y, c4.z];
          }
          add(layer, bake(o, w, o.material, col, r), (o.name || layer) + `#${i}`);
          notes.batchedBaked = (notes.batchedBaked || 0) + 1;
        }
        return;
      }
      if (!o.isMesh || !visibleUp(o)) return;
      if (o.isInstancedMesh) {
        const m = new THREE.Matrix4(), w = new THREE.Matrix4(), c = new THREE.Color();
        o.geometry.computeBoundingSphere();
        const r = o.geometry.boundingSphere.radius;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m); w.multiplyMatrices(o.matrixWorld, m);
          const px = w.elements[12], pz = w.elements[14];
          if (px < x0 - r || px > x1 + r || pz < z0 - r || pz > z1 + r) continue;
          let col = null; if (o.instanceColor) { o.getColorAt(i, c); col = [c.r, c.g, c.b]; }
          add(layer, bake(o, w, o.material, col), (o.name || layer) + `#${i}`);
          notes.instancesBaked++;
        }
        return;
      }
      if (!o.geometry?.attributes?.position) return;
      // Always recompute: a chunk filled after its box was first taken (the 1835 plank
      // walks) keeps a stale, empty box and would be skipped as out of the slice.
      o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (o.geometry.userData?.positionBoxes) box.setFromBufferAttribute(positionsOf(o.geometry)).applyMatrix4(o.matrixWorld);
      if (!o.isSkinnedMesh && !box.intersectsBox(sliceBox)) return;
      if (o.isSkinnedMesh) { o.skeleton?.update(); notes.skinnedBaked++; }
      const baked = bake(o, o.matrixWorld, o.material, null);
      if ((DEBUG_LAYER === layer || (DEBUG_LAYER === 'ALL' && !baked.length)) && box.intersectsBox(sliceBox)) (notes.debug = notes.debug || []).push({ layer, ...({ name: o.name, verts: o.geometry.attributes.position.count, chunks: baked.length, tris: baked.reduce((s, c) => s + c.geometry.index.count / 3, 0), mats: [].concat(o.material).map((m) => m.type + ':' + (m.visible !== false)).join(','), posType: o.geometry.attributes.position.array?.constructor?.name, itemSize: o.geometry.attributes.position.itemSize, boxes: !!o.geometry.userData?.positionBoxes }) });
      add(layer, baked, o.name || layer);
    });
  }

  // The ground is coloured in its shader (world-space prairie, sward, street cut-outs),
  // which glTF cannot carry. Bake what that shader draws, seen from straight above,
  // into one texture over the slice: colour divided by the light a flat white
  // surface receives (so the sun is not baked in), alpha 0 where the shader
  // discards (the 1904 roadway sits below the ground it cuts away).
  let groundLight = null, groundColor = null;
  /** Render the meshes of `top` whose source material is in `srcs` (all, if null)
   *  from straight above, divide by the light, and return a material whose map is
   *  that picture over the slice, with planar UVs set on `chunks`. */
  async function bakeSet(layerName, top, chunks, srcs, N, label) {
    const span = 2 * HALF;
    const hidden = [];
    for (const c of scene.children) if (c !== top && c.visible && !c.isLight) { hidden.push(c); c.visible = false; }
    if (srcs) top.traverse((o) => { if (o.isMesh && o.visible && [].concat(o.material).every((m) => !srcs.has(m.uuid))) { hidden.push(o); o.visible = false; } });
    const fog = scene.fog, bg = scene.background; scene.fog = null; scene.background = null;
    // Low over the ground: the web's ground shader fades its near substrate (1835's
    // trodden sand) into a far sward by distance from the camera, so a camera 2 km up
    // bakes the far look everywhere. 40 m up reads every pixel as near ground.
    const cam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.5, 400);
    cam.position.set(CE, 40, -CN); cam.up.set(0, 0, -1); cam.lookAt(CE, 0, -CN); cam.updateMatrixWorld(true);
    const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType });
    const read = () => { const px = new Float32Array(N * N * 4); pageRenderer.readRenderTargetPixels(rt, 0, 0, N, N, px); return px; };
    const prevRT = pageRenderer.getRenderTarget(), prevClear = pageRenderer.getClearColor(new THREE.Color()), prevAlpha = pageRenderer.getClearAlpha();
    pageRenderer.setClearColor(0x000000, 0);
    pageRenderer.setRenderTarget(rt); pageRenderer.clear(); pageRenderer.render(scene, cam);
    const color = read();
    // The light a white, fully rough ground receives under the same sky: the ground's
    // own meshes (known to the page's culling) with a plain material swapped in. The
    // page warms a new program before drawing with it, so render until it lands. A
    // layer over the ground (streets, yard ground) reuses the ground's light.
    let light = (groundLight && groundLight.length === N * N * 4) ? groundLight : null;
    if (!light) {
      const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
      const swapped = [];
      top.traverse((o) => { if (o.isMesh) { swapped.push([o, o.material, o.visible]); o.material = white; o.visible = true; } });
      for (let tries = 0; tries < 40 && !light; tries++) {
        pageRenderer.setRenderTarget(rt); pageRenderer.clear(); pageRenderer.render(scene, cam);
        const got = read();
        let sum = 0; for (let i = 0; i < N * N; i += 997) sum += got[i * 4 + 1];
        if (sum > 0) light = got; else await new Promise((r) => setTimeout(r, 250));
      }
      for (const [o, m, v] of swapped) { o.material = m; o.visible = v; }
      white.dispose();
      if (layerName === 'terrain') groundLight = light;
    }
    pageRenderer.setRenderTarget(prevRT); pageRenderer.setClearColor(prevClear, prevAlpha); rt.dispose();
    top.visible = true; for (const c of hidden) c.visible = true; scene.fog = fog; scene.background = bg;
    { let cs = 0, ls = 0, as = 0; for (let i = 0; i < N * N; i += 97) { cs += color[i * 4 + 1]; ls += light[i * 4 + 1]; as += color[i * 4 + 3]; }
      const m = N * N / 97; notes.bakeStats = notes.bakeStats || {}; notes.bakeStats[label] = { colorG: cs / m, lightG: ls / m, alpha: as / m };
      // Only the coarse base may be cut away everywhere (the near tiles stand on it). Anything else
      // empty was not drawn, and a layer over the ground that shows the ground itself was not either.
      if (label !== 'terrain_base' && !(as > 0 && cs > 0)) throw new Error(`the picture of ${label} came out empty`);
      if (label === 'terrain') groundColor = { color, N };
      else if (label !== 'terrain_base' && groundColor) {
        // One pixel here covers k x k of the ground's finer picture: compare with their mean.
        const G = groundColor.color, W = groundColor.N, k = Math.max(1, Math.round(W / N)); let drawn = 0, same = 0;
        for (let y = 0; y < N; y += 3) for (let x = 0; x < N; x += 3) {
          const i = (y * N + x) * 4;
          if (color[i + 3] <= 0.5) continue;
          drawn++;
          const g = [0, 0, 0];
          for (let v = 0; v < k; v++) for (let w = 0; w < k; w++) for (let c = 0; c < 3; c++) g[c] += G[((y * k + v) * W + x * k + w) * 4 + c] / (k * k);
          if (g.every((q, c) => Math.abs(q - color[i + c]) <= 0.002 + 0.05 * q)) same++;
        }
        notes.bakeStats[label].same_as_ground = drawn ? same / drawn : null;
        if (drawn && same > 0.95 * drawn) throw new Error(`the picture of ${label} is the bare ground's`);
      } }
    const enc = (v) => 255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'); const id = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      for (let k = 0; k < 3; k++) id.data[i * 4 + k] = enc(Math.max(0, color[i * 4 + k]) / Math.max(1e-4, light[i * 4 + k]));
      id.data[i * 4 + 3] = color[i * 4 + 3] > 0.5 ? 255 : 0;
    }
    ctx.putImageData(id, 0, 0);
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.userData = { mimeType: 'image/png' };
    // Draped layers are wound for the web's own side settings; a bake is seen from above, so both sides.
    const mat = new THREE.MeshStandardMaterial({ name: `${label}_baked_from_above`, map: tex, roughness: 1, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
    // Render-target row 0 is the slice's south edge (+z); it becomes the image's top row.
    const x0s = CE - HALF, z1s = -CN + HALF;
    for (const c of chunks) {
      const p = c.geometry.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - x0s) / span; uv[i * 2 + 1] = (z1s - p.getZ(i)) / span; }
      c.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (c.geometry.attributes.color) c.geometry.deleteAttribute('color');
      c.material = mat;
    }
    (notes.bakedFromAbove = notes.bakedFromAbove || []).push(label);
  }

  // Draped layers lie ON the ground and the web lifts them with a polygon offset in
  // the depth test; geometry carries no such thing, so lift them a few centimetres.
  for (const name of ['streets', 'yard-ground']) {
    for (const c of layers.get(name)?.chunks ?? []) {
      const p = c.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.04);
    }
  }
  async function bakeFromAbove(layerName) {
    const L = layers.get(layerName);
    const top = scene.children.find((c) => c.name === layerName);
    if (!L || !top) return;
    if (layerName !== 'terrain') return bakeSet(layerName, top, L.chunks, null, 2048, layerName);
    // The ground is two overlapping sets: fine near tiles (the town's own substrate,
    // with the 1904 roadway cut out of it) and a coarse base under and beyond them,
    // holed by its shader where the tiles stand. Keep both, each with its own bake,
    // and drop the base wherever a near tile covers it so the two never overlap.
    // Water rides in the terrain group but is not ground: it keeps its own material.
    const water = L.chunks.filter((c) => /water/i.test(c.name || ''));
    for (const c of water) c.material.name = 'water_surface';
    L.chunks = L.chunks.filter((c) => !water.includes(c));
    const tri = new THREE.Triangle(), byMat = new Map();
    for (const c of L.chunks) {
      const g = c.geometry, p = g.attributes.position, ix = g.index.array, n = ix.length / 3, step = Math.max(1, Math.floor(n / 2000));
      const e = byMat.get(c.material.uuid) || { area: 0, samples: 0, src: c.material.userData.srcUuid };
      for (let t = 0; t < n; t += step) {
        tri.a.fromBufferAttribute(p, ix[t * 3]); tri.b.fromBufferAttribute(p, ix[t * 3 + 1]); tri.c.fromBufferAttribute(p, ix[t * 3 + 2]);
        e.area += tri.getArea(); e.samples++;
      }
      byMat.set(c.material.uuid, e);
    }
    const ranked = [...byMat.entries()].sort((p, q) => p[1].area / p[1].samples - q[1].area / q[1].samples);
    const fineKey = ranked[0][0];
    const fine = L.chunks.filter((c) => c.material.uuid === fineKey);
    const base = L.chunks.filter((c) => c.material.uuid !== fineKey);
    const CELL = 4, cells = new Set(), key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    for (const c of fine) {
      const p = c.geometry.attributes.position, ix = c.geometry.index.array;
      for (let t = 0; t < ix.length; t += 3) cells.add(key((p.getX(ix[t]) + p.getX(ix[t + 1]) + p.getX(ix[t + 2])) / 3, (p.getZ(ix[t]) + p.getZ(ix[t + 1]) + p.getZ(ix[t + 2])) / 3));
    }
    let dropped = 0;
    for (const c of base) {
      const p = c.geometry.attributes.position, ix = c.geometry.index.array, keep = [];
      for (let t = 0; t < ix.length; t += 3) {
        const k = key((p.getX(ix[t]) + p.getX(ix[t + 1]) + p.getX(ix[t + 2])) / 3, (p.getZ(ix[t]) + p.getZ(ix[t + 1]) + p.getZ(ix[t + 2])) / 3);
        if (cells.has(k)) { dropped++; continue; }
        keep.push(ix[t], ix[t + 1], ix[t + 2]);
      }
      c.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
    }
    notes.terrainBaseTrianglesDropped = dropped;
    await bakeSet('terrain', top, fine, new Set([byMat.get(fineKey).src]), 4096, 'terrain');
    // The ground's colour tile (11 m, terrain.js PRAIRIE_FRAGMENT: vChiWorld.xz * 0.0909)
    // carries the grain a 10 cm bake cannot; an engine lays it over the bake as detail.
    let srcMat = null;
    top.traverse((o) => { if (!srcMat && o.isMesh) for (const m of [].concat(o.material)) if (m.uuid === byMat.get(fineKey).src && m.userData?.groundTex) srcMat = m; });
    const detail = srcMat && gpuRead(srcMat.userData.groundTex);
    if (detail) {
      const cv = detail.image, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const mean = [0, 0, 0]; let k = 0;
      for (let i = 0; i < d.length; i += 4 * 7) { for (let c = 0; c < 3; c++) mean[c] += lin(d[i + c]); k++; }
      notes.groundDetail = { file: 'ground_detail.png', tile_m: 11.0, mean_linear: mean.map((v) => v / k), size: [cv.width, cv.height] };
      const url = cv.toDataURL('image/png');
      await window.__sliceChunk('ground_detail.png', url.slice(url.indexOf(',') + 1));
    }
    const baseKept = base.filter((c) => c.geometry.index.count > 0);
    if (baseKept.length) await bakeSet('terrain', top, baseKept, new Set(ranked.slice(1).map(([, e]) => e.src)), 2048, 'terrain_base');
    L.chunks = [...fine, ...baseKept, ...water];
  }
  if (pageRenderer) {
    // Ground-hugging layers whose colour is shader work: the ground, the earth
    // streets of the early years, the trodden yard ground.
    await bakeFromAbove('terrain');
    for (const name of ['streets', 'yard-ground']) await bakeFromAbove(name);
  }

  // One GLB per layer; one node per material (geometry merged per material so an
  // engine import makes a handful of static meshes, not thousands).
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  const exporter = new GLTFExporter();
  exporter.setTextureUtils(await import(EXPORTER.replace('exporters/GLTFExporter.js', 'utils/WebGLTextureUtils.js')));
  const summary = [];
  for (const [layer, L] of layers) {
    const byMat = new Map();
    for (const c of L.chunks) { const k = c.material.uuid; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(c); }
    const root = new THREE.Group(); root.name = layer;
    let part = 0;
    for (const list of byMat.values()) {
      // Normalise attribute sets so the chunks merge.
      const want = ATTRS.filter((k) => list.every((c) => c.geometry.attributes[k]));
      const geoms = list.map((c) => { const g = c.geometry; for (const k of Object.keys(g.attributes)) if (!want.includes(k)) g.deleteAttribute(k); if (g.index.array instanceof Uint16Array) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1)); return g; });
      // Keep each merged mesh under ~1.5M vertices.
      let batch = [], verts = 0;
      const flush = () => {
        if (!batch.length) return;
        const merged = batch.length === 1 ? batch[0] : mergeGeometries(batch, false);
        const mesh = new THREE.Mesh(merged, list[0].material);
        mesh.name = `${layer}__${(list[0].material.name || 'mat').replace(/[^A-Za-z0-9_]/g, '_')}__${part++}`;
        root.add(mesh); batch = []; verts = 0;
      };
      for (const g of geoms) { if (verts + g.attributes.position.count > 1_500_000) flush(); batch.push(g); verts += g.attributes.position.count; }
      flush();
    }
    root.userData = { layer, slice: { center_e: CE, center_n: CN, half_m: HALF }, source_version: a.version, year: a.year, exporter: 'web-slice/1' };
    const glb = await exporter.parseAsync(root, { binary: true, maxTextureSize: 2048 });
    const bytes = new Uint8Array(glb);
    const CH = 8 * 1024 * 1024;
    for (let i = 0; i < bytes.length; i += CH) {
      let s = ''; const sub = bytes.subarray(i, i + CH);
      for (let j = 0; j < sub.length; j += 0x8000) s += String.fromCharCode.apply(null, sub.subarray(j, j + 0x8000));
      await window.__sliceChunk(layer + '.glb', btoa(s));
    }
    summary.push({ layer, triangles: L.tris, draws: L.draws, meshes: root.children.length, materials: byMat.size, bytes: bytes.length });
  }
  // T-3909: THE FIGURES MOVE. Each near figure (humans.js actors with a body) is written
  // as its own skinned GLB carrying its clips (idle, walk), with its world placement,
  // current clip and phase in figures.json. Materials are ported as for the layers;
  // the web's cloth and hair dynamics are shader and worker work and do not travel.
  const figures = [];
  // The web layers procedural hands, arms and gait on top of its clips (human-gait.js,
  // human-hands.js...), so the clips alone stand a figure stiffly. Record what the web
  // actually does: every bone of every near figure, sampled each frame for a few
  // seconds of the live town, becomes one more clip, `recorded`, played in place.
  const RECORD_S = 4;
  const recordings = new Map();
  if (FIGURES && a.humans?.actors) {
    const list = [...((typeof a.humans.actors === 'function' ? a.humans.actors() : a.humans.actors) ?? [])].filter((f) => f.body?.scene);
    const bonesOf = (f) => { const set = new Set(); f.body.scene.traverse((o) => { if (o.isBone) set.add(o); }); return [...set]; };
    for (const f of list) recordings.set(f, { bones: bonesOf(f), times: [], pos: [], quat: [], scl: [] });
    const t0 = performance.now();
    while (performance.now() - t0 < RECORD_S * 1000) {
      await new Promise((r) => requestAnimationFrame(() => r()));
      const t = (performance.now() - t0) / 1000;
      for (const [, rec] of recordings) {
        rec.times.push(t);
        rec.pos.push(rec.bones.map((b) => b.position.toArray()));
        rec.quat.push(rec.bones.map((b) => b.quaternion.toArray()));
        rec.scl.push(rec.bones.map((b) => b.scale.toArray()));
      }
    }
  }
  const recordedClip = (rec) => {
    const tracks = [];
    rec.bones.forEach((b, i) => {
      const times = rec.times.map((t) => t - rec.times[0]);
      tracks.push(new THREE.VectorKeyframeTrack(`${b.name}.position`, times, rec.pos.flatMap((fr) => fr[i])));
      tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, rec.quat.flatMap((fr) => fr[i])));
      tracks.push(new THREE.VectorKeyframeTrack(`${b.name}.scale`, times, rec.scl.flatMap((fr) => fr[i])));
    });
    return new THREE.AnimationClip('recorded', -1, tracks);
  };
  if (FIGURES && a.humans?.actors) {
    const actors = typeof a.humans.actors === 'function' ? a.humans.actors() : a.humans.actors;
    for (const f of [...(actors ?? [])]) {
      const b = f.body; if (!b?.scene) continue;
      // A figure the web is not drawing (indoors, hidden at the eye) has nothing to show.
      let shown = 0; b.scene.traverse((o) => { if (o.isSkinnedMesh && visibleUp(o)) shown++; });
      if (!shown) continue;
      const wp = b.scene.getWorldPosition(new THREE.Vector3());
      if (!inside(wp.x, wp.z)) continue;
      const swapped = [];
      b.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (!visibleUp(o)) { swapped.push([o, o.material, o.visible]); o.visible = false; return; }
        const mats = [].concat(o.material).map((m) => (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial || m.isMeshPhongMaterial) ? portMaterial(m, !!m.vertexColors) : m);
        swapped.push([o, o.material, o.visible]); o.material = Array.isArray(o.material) ? mats : mats[0];
      });
      const holder = new THREE.Group(); holder.name = `figure_${f.id}`;
      const parent = b.scene.parent, local = b.scene.matrix.clone();
      const world = b.scene.matrixWorld.clone();
      holder.add(b.scene); b.scene.position.set(0, 0, 0); b.scene.quaternion.identity(); b.scene.scale.set(1, 1, 1); b.scene.updateMatrixWorld(true);
      const clips = [...b.clips.values()].filter((c) => ['idle', 'walk'].some((w) => c.name.toLowerCase().includes(w)));
      const rec = recordings.get(f);
      if (rec && rec.times.length > 10) clips.unshift(recordedClip(rec));
      // One bind pose for the whole figure. The web binds each garment in its own
      // space (the hair cards sit ~0.9 m off the body's bind), and Unreal stands every
      // garment on one skeleton whose reference pose is the first garment's bind, so
      // hair floated and sleeves flailed. Rebind every skinned part at the pose the
      // figure holds now: its vertices skinned to that pose, its bone inverses from it.
      const rebound = [];
      const bm = new THREE.Matrix4(), acc = new THREE.Matrix4(), tmp = new THREE.Matrix4(), nm = new THREE.Matrix3();
      const v = new THREE.Vector3(), n = new THREE.Vector3();
      b.scene.traverse((o) => {
        if (!o.isSkinnedMesh || !o.visible || !o.skeleton) return;
        const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        if (!si || !sw || !g.attributes.position) return;
        o.skeleton.update();
        const bones = o.skeleton.bones, inv = o.skeleton.boneInverses;
        const ng = g.clone(); ng.morphAttributes = {}; ng.deleteAttribute('tangent');
        // Float attributes: the web's may be quantized (normalized Int16), which would
        // clamp the posed positions to [-1, 1].
        const P = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
        const N = g.attributes.normal ? new THREE.BufferAttribute(new Float32Array(g.attributes.normal.count * 3), 3) : null;
        ng.setAttribute('position', P); if (N) ng.setAttribute('normal', N);
        for (let i = 0; i < P.count; i++) {
          acc.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k); if (!w) continue;
            const j = si.getComponent(i, k); if (!bones[j]) continue;
            tmp.multiplyMatrices(bones[j].matrixWorld, inv[j]);
            for (let e = 0; e < 16; e++) acc.elements[e] += tmp.elements[e] * w;
          }
          bm.multiplyMatrices(o.bindMatrixInverse, acc).multiply(o.bindMatrix);
          o.getVertexPosition(i, v); P.setXYZ(i, v.x, v.y, v.z);
          if (N) { n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm.setFromMatrix4(bm)).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
        }
        P.needsUpdate = true; ng.computeBoundingBox(); ng.computeBoundingSphere();
        rebound.push([o, o.geometry, o.skeleton, o.bindMatrix.clone()]);
        o.geometry = ng;   // no morph attributes: the exporter writes no targets
        o.bind(new THREE.Skeleton(bones), o.matrixWorld);   // inverses from the bones as they stand
      });
      let glb = null;
      try { glb = await exporter.parseAsync(holder, { binary: true, animations: clips, maxTextureSize: 2048, onlyVisible: true }); }
      catch (e) { notes.figureErrors = (notes.figureErrors || 0) + 1; }
      for (const [o, g, sk, bmx] of rebound) { o.geometry.dispose(); o.geometry = g; o.bind(sk, bmx); }
      notes.figureRebound = (notes.figureRebound || 0) + rebound.length;
      local.decompose(b.scene.position, b.scene.quaternion, b.scene.scale);
      parent?.add(b.scene); b.scene.updateMatrixWorld(true);
      for (const [o, m, v] of swapped) { o.material = m; o.visible = v; }
      if (!glb) continue;
      const bytes = new Uint8Array(glb), CH = 8 * 1024 * 1024, file = `figures/figure_${String(f.id).replace(/[^A-Za-z0-9_-]/g, '_')}.glb`;
      for (let i = 0; i < bytes.length; i += CH) {
        let str = ''; const sub = bytes.subarray(i, i + CH);
        for (let j = 0; j < sub.length; j += 0x8000) str += String.fromCharCode.apply(null, sub.subarray(j, j + 0x8000));
        await window.__sliceChunk(file, btoa(str));
      }
      figures.push({ id: f.id, person: f.personId ?? null, file, matrix: Array.from(world.elements), state: f.state, clip: (rec && rec.times.length > 10) ? 'recorded' : f.clipName, web_clip: f.clipName,
        phase: f.phase ?? 0, clips: clips.map((c) => ({ name: c.name, duration: c.duration })), bytes: bytes.length });
    }
  }
  return { summary, figures, notes: { ...notes, shaderPatched: [...notes.shaderPatched] } };
}, { CE, CN, HALF, LAYERS, SKIP: [...SKIP], EXPORTER, DEBUG_LAYER: args['debug-layer'] || null, FIGURES });

for (const [name, parts] of files) { fs.mkdirSync(path.dirname(path.join(OUT, name)), { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.concat(parts)); }
fs.writeFileSync(path.join(OUT, 'figures.json'), JSON.stringify({ frame: 'renderer world, column-major THREE.Matrix4', figures: report.figures ?? [] }, null, 1));
const stamp = {
  schema: 'chicago4d-web-slice/1', exporter_version: VERSION, url: u.href, year: YEAR,
  slice: { center_e: CE, center_n: CN, half_m: HALF, frame: 'renderer world: x=east, y=up, z=-north, metres' },
  pose, layers: report.summary,
  ground_detail: report.notes.groundDetail ?? null,
  debug: report.notes.debug ?? undefined,
  unsupported: {
    shader_patches_not_carried: report.notes.shaderPatched,
    skipped: report.notes.skippedTypes,
    animation: 'figures and instances baked at the pose they held at export',
  },
  tree_near_m: TREE_NEAR || null, bake_stats: report.notes.bakeStats ?? null, figures: (report.figures ?? []).length, baked: { figure_errors: report.notes.figureErrors ?? 0, figure_parts_rebound: report.notes.figureRebound ?? 0, box_decoded_meshes: report.notes.boxDecoded ?? 0, solidified_materials: report.notes.solidified ?? 0, faded_out_instances: report.notes.fadedOut ?? 0, baked_from_above: report.notes.bakedFromAbove ?? [], terrain_base_triangles_dropped: report.notes.terrainBaseTrianglesDropped ?? 0, page_renderer_found: !!report.notes.pageRenderer, gpu_read_textures: report.notes.gpuRead ?? 0, batched_instances: report.notes.batchedBaked ?? 0, data_textures: report.notes.dataTextures ?? 0, skinned_meshes: report.notes.skinnedBaked, instances: report.notes.instancesBaked, lod_levels_dropped: report.notes.lodLevelsDropped },
  exported_at: new Date().toISOString(),
};
fs.writeFileSync(path.join(OUT, 'export.json'), JSON.stringify(stamp, null, 2));
console.log(JSON.stringify(stamp.layers, null, 1));
console.log('unsupported', JSON.stringify(stamp.unsupported));
await browser.close();
