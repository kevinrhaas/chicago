// SPDX-License-Identifier: GPL-3.0-or-later
// T-4302 (People H16): hairlines and sideburns around a full turn. On the published bodies
// (assets/humans/web) the near hair is grown as the renderer grows it (human-hair.js), the cap's
// own picture deciding where cards may root (capMask, here given the cap's decoded PNG alpha
// through a 2D-canvas stand-in that box-filters it to 128 px, as the browser's canvas scales it),
// and each head is drawn, without light, from 12 sides at eye level and 12 from 30 degrees above,
// as an orthographic 1 mm depth raster of skin, cap (alpha-tested at its own threshold) and cards.
// Per view it reads:
//   - scalp gaps: where the cap's picture is hair (its 128 px mask >= .5), skin that shows with
//     cap and cards both drawn (cards counted opaque, so this is the least gap there can be);
//   - density: card layers over that hair (front and back faces counted, halved), per view, and
//     its spread over the turn;
//   - the cap's edge: of the hair pixels beside skin (the hairline) and beside nothing (the
//     silhouette a backlight draws), the share where the cap, not a card, is in front;
//   - sideburns: over the skin a whisker piece's region covers, the share with no whisker card.
// Gated: no view has more than 0.5 % gaps; every view has >= 1.2 layers and the thinnest view
// >= 0.4 of the thickest; side views' whisker skin <= 10 % bare. The cap-edge shares are the open
// "hard cap edge" item, measured, and held only against getting worse (ceilings above today's).
// A geometric proxy in Node: strands are not shaded, nothing is lit, and the backlit edge, fibre
// highlights and crawl in motion still need a GPU capture and a person's review (see the ticket).
import fs from 'node:fs/promises';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { surfaceFor } = await import(new URL('renderers/web/js/human-skin.js', here));
const { dressHair, metricSurface, headFrame } = await import(new URL('renderers/web/js/human-hair.js', here));
const { FACIAL_HAIR } = await import(new URL('renderers/web/js/human-hair-styles.js', here));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

// ---- the cap's picture: PNG (8 bits, not interlaced) decoded, and a 2D canvas that scales it ----
function decodePNG(buf) {
  let pos = 8, hdr = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') hdr = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], interlace: body[12] };
    else if (type === 'IDAT') idat.push(Buffer.from(body));
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  assert(hdr && hdr.depth === 8 && hdr.interlace === 0, 'an 8-bit, non-interlaced PNG');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[hdr.color], raw = zlib.inflateSync(Buffer.concat(idat)), { width: W, height: H } = hdr, stride = W * ch;
  const out = new Uint8ClampedArray(W * H * 4);
  let prev = new Uint8Array(stride), line = new Uint8Array(stride), p = 0;
  for (let y = 0; y < H; y++) {
    const f = raw[p++];
    for (let i = 0; i < stride; i++) {
      const x = raw[p + i], a = i >= ch ? line[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = x;
      if (f === 1) v = x + a; else if (f === 2) v = x + b; else if (f === 3) v = x + ((a + b) >> 1);
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      line[i] = v & 255;
    }
    p += stride;
    for (let x = 0; x < W; x++) {
      const o = 4 * (y * W + x), s = x * ch;
      if (ch === 4) out.set(line.subarray(s, s + 4), o);
      else if (ch === 3) out.set([line[s], line[s + 1], line[s + 2], 255], o);
      else out.set([line[s], line[s], line[s], ch === 2 ? line[s + 1] : 255], o);
    }
    [prev, line] = [line, prev];
  }
  return { width: W, height: H, data: out };
}
globalThis.OffscreenCanvas = class {
  constructor(w, h) { this.width = w; this.height = h; }
  getContext() {
    const canvas = this;
    return {
      drawImage(img, x0, y0, W, H) {
        const d = new Uint8ClampedArray(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const acc = [0, 0, 0, 0];
          let n = 0;
          for (let sy = Math.floor(y * img.height / H); sy < Math.floor((y + 1) * img.height / H); sy++) for (let sx = Math.floor(x * img.width / W); sx < Math.floor((x + 1) * img.width / W); sx++) {
            for (let k = 0; k < 4; k++) acc[k] += img.data[4 * (sy * img.width + sx) + k];
            n++;
          }
          for (let k = 0; k < 4; k++) d[4 * (y * W + x) + k] = acc[k] / Math.max(1, n);
        }
        canvas.pixels = d;
      },
      getImageData() { return { data: canvas.pixels }; },
    };
  }
};

function bare(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const a = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([a, Buffer.alloc(-a.length & 3, 32)]), bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
/** The picture a material of the GLB takes for its base colour (it must be a PNG). */
function capPicture(bytes, material) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n)), bin = bytes.subarray(28 + n);
  const m = doc.materials.find(x => material.test(x.name)), img = doc.images[doc.textures[m.pbrMetallicRoughness.baseColorTexture.index].source], bv = doc.bufferViews[img.bufferView];
  assert.equal(img.mimeType, 'image/png');
  return decodePNG(Buffer.from(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)));
}

const PX = .001, HALF = 150, W = 2 * HALF;
const CASES = [
  // Ronan George's look (data/humans/variation/looks/ronan_george.json): the 1812 soldier's crop.
  { asset: 'officer_first_infantry_1812', person: 'ronan_george', style: { cut: 'cropped_1812', facial: [], colour: 'dark_brown' }, label: '1812 cropped (officer)', ceiling: { hairline: .78, silhouette: .28 } },
  { asset: 'settler_1812', person: 'kinzie_john', style: { cut: 'clubbed_behind_1812', facial: [], colour: 'dark_brown' }, label: '1812 clubbed behind (settler)', ceiling: { hairline: .9, silhouette: .48 } },
  { asset: 'bardwell_otis_1835', person: 'rc_bardwell_otis', style: { cut: 'brushed_forward_1835', facial: ['side_whiskers'], colour: 'dark_brown' }, label: '1835 brushed forward with side whiskers (Otis Bardwell)', ceiling: { hairline: .35, silhouette: .2 } },
];

for (const K of CASES) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${K.asset}.lod0.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bare(bytes), '');
  const root = gltf.scene; root.updateMatrixWorld(true);
  let hair = null, skin = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/^hair($|__)/.test(o.material?.name ?? '') && (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count)) hair = o;
    if (!skin && surfaceFor(o.material) === 'skin') skin = o;
  });
  const img = capPicture(bytes, /^hair/), map = new THREE.Texture(img);
  map.flipY = false; hair.material.map = map;
  const dressed = dressHair(root, { lod: 0, person: K.person, style: K.style });
  assert(dressed?.grown.scalp > 0, `${K.label}: scalp cards grown`);
  const f = headFrame(hair, root), capS = metricSurface(hair, root), skinS = metricSurface(skin, root), uv = hair.geometry.attributes.uv, alphaTest = hair.material.alphaTest;
  const whiskers = (dressed.style.facial ?? []).filter(n => /whisker/.test(n)).map(n => FACIAL_HAIR[n].region_cm);
  const alphaAt = (u, v) => img.data[4 * (Math.min(img.height - 1, Math.max(0, Math.floor(v * img.height))) * img.width + Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width)))) + 3] / 255;
  const mask = (() => {
    const S = 128, a = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0, n = 0;
      for (let sy = Math.floor(y * img.height / S); sy < Math.floor((y + 1) * img.height / S); sy++) for (let sx = Math.floor(x * img.width / S); sx < Math.floor((x + 1) * img.width / S); sx++) { s += img.data[4 * (sy * img.width + sx) + 3]; n++; }
      a[y * S + x] = s / n / 255;
    }
    return (u, v) => a[Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)))];
  })();
  // Skin triangles of the head, and which of them a whisker piece's region holds.
  const head = [], inWhisker = new Set(), l = new THREE.Vector3();
  for (let t = 0; t < skinS.index.length; t += 3) {
    l.set(0, 0, 0);
    for (let k = 0; k < 3; k++) l.add(new THREE.Vector3().fromArray(skinS.P, 3 * skinS.index[t + k]));
    l.divideScalar(3).sub(f.o);
    if (l.length() > .2) continue;
    head.push(t);
    const x = Math.abs(l.dot(f.x)) * 100, y = l.dot(f.y) * 100, z = l.dot(f.z) * 100;
    if (whiskers.some(r => x >= r.x[0] && x <= r.x[1] && y >= r.y[0] && y <= r.y[1] && z >= r.z_min && z <= (r.z_max ?? Infinity))) inWhisker.add(t);
  }
  const cardGeometries = [dressed.mesh?.geometry, dressed.face?.geometry].filter(Boolean), faceG = dressed.face?.geometry;
  const view = (az, el) => {
    const side = f.z.clone().applyAxisAngle(f.y, az), dir = side.clone().applyAxisAngle(new THREE.Vector3().crossVectors(f.y, side).normalize(), -el).normalize();
    const right = new THREE.Vector3().crossVectors(f.y, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
    const N = W * W, depth = new Float32Array(N).fill(-Infinity), kind = new Uint8Array(N), skinD = new Float32Array(N).fill(-Infinity), capD = new Float32Array(N).fill(-Infinity);
    const meant = new Uint8Array(N), region = new Uint8Array(N), layers = new Uint8Array(N), whiskerLayers = new Uint8Array(N);
    const at = (P, i) => { const x = P[3 * i] - f.o.x, y = P[3 * i + 1] - f.o.y, z = P[3 * i + 2] - f.o.z; return [(x * right.x + y * right.y + z * right.z) / PX + HALF, (x * up.x + y * up.y + z * up.z) / PX + HALF, x * dir.x + y * dir.y + z * dir.z]; };
    const fill = (a, b, c, fn) => {
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(W - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(den) < 1e-9) return;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + .5, py = y + .5, w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den, w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den, w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) fn(y * W + x, w0, w1, w2, w0 * a[2] + w1 * b[2] + w2 * c[2]);
      }
    };
    const I = skinS.index;
    for (const t of head) {
      const r = inWhisker.has(t) ? 1 : 0;
      fill(at(skinS.P, I[t]), at(skinS.P, I[t + 1]), at(skinS.P, I[t + 2]), (p, w0, w1, w2, z) => {
        if (z > skinD[p]) { skinD[p] = z; region[p] = r; }
        if (z > depth[p]) { depth[p] = z; kind[p] = 1; }
      });
    }
    const J = capS.index;
    for (let t = 0; t < J.length; t += 3) {
      const i = J[t], j = J[t + 1], k = J[t + 2];
      fill(at(capS.P, i), at(capS.P, j), at(capS.P, k), (p, w0, w1, w2, z) => {
        const u = uv.getX(i) * w0 + uv.getX(j) * w1 + uv.getX(k) * w2, v = uv.getY(i) * w0 + uv.getY(j) * w1 + uv.getY(k) * w2;
        if (z > capD[p]) { capD[p] = z; meant[p] = mask(u, v) >= .5 ? 1 : 0; }
        if (alphaAt(u, v) >= alphaTest && z > depth[p]) { depth[p] = z; kind[p] = 2; }
      });
    }
    for (const g of cardGeometries) {
      const P = g.attributes.position.array, X = g.index.array, own = g === faceG;
      for (let t = 0; t < X.length; t += 3) fill(at(P, X[t]), at(P, X[t + 1]), at(P, X[t + 2]), (p, w0, w1, w2, z) => {
        if (layers[p] < 255) layers[p]++;
        if (own && whiskerLayers[p] < 255) whiskerLayers[p]++;
        if (z > depth[p]) { depth[p] = z; kind[p] = 3; }
      });
    }
    const r = { hair: 0, gaps: 0, layers: 0, edge: 0, edgeCap: 0, sil: 0, silCap: 0, whisker: 0, whiskerBare: 0 };
    for (let p = 0; p < N; p++) {
      if (meant[p] && capD[p] >= skinD[p] - .0005) { r.hair++; r.layers += layers[p] / 2; if (kind[p] === 1) r.gaps++; }
      if (region[p] && skinD[p] >= capD[p] - .0005) { r.whisker++; if (!whiskerLayers[p]) r.whiskerBare++; }
      if (kind[p] !== 2 && kind[p] !== 3) continue;
      let bySkin = false, bySky = false;
      for (const q of [p - 1, p + 1, p - W, p + W]) { if (q < 0 || q >= N) continue; if (kind[q] === 1) bySkin = true; if (kind[q] === 0) bySky = true; }
      if (bySkin) { r.edge++; if (kind[p] === 2) r.edgeCap++; }
      if (bySky) { r.sil++; if (kind[p] === 2) r.silCap++; }
    }
    r.layers /= Math.max(1, r.hair);
    return r;
  };
  const rows = [];
  for (const el of [0, 30]) for (let az = 0; az < 360; az += 30) rows.push({ el, az, ...view(az * Math.PI / 180, el * Math.PI / 180) });
  console.log(`T-4302 ${K.label}: ${dressed.grown.scalp} scalp cards${whiskers.length ? `, ${Object.values(dressed.grown.facial).reduce((a, b) => a + b, 0)} whisker cards` : ''}, cap alpha test ${alphaTest}`);
  console.log('   el  az   hair px  gaps    layers  hairline cap  silhouette cap' + (whiskers.length ? '  whisker bare' : ''));
  for (const r of rows) console.log(`  ${String(r.el).padStart(3)} ${String(r.az).padStart(3)}  ${String(r.hair).padStart(7)}  ${(100 * r.gaps / r.hair).toFixed(2).padStart(5)}%  ${r.layers.toFixed(2).padStart(5)}  ${(100 * r.edgeCap / Math.max(1, r.edge)).toFixed(1).padStart(10)}%  ${(100 * r.silCap / Math.max(1, r.sil)).toFixed(1).padStart(12)}%` + (r.whisker ? `  ${(100 * r.whiskerBare / r.whisker).toFixed(1).padStart(10)}%` : ''));
  for (const r of rows) {
    assert(r.hair > 4000, `${K.label} el ${r.el} az ${r.az}: the head is in view`);
    assert(r.gaps / r.hair <= .005, `${K.label} el ${r.el} az ${r.az}: ${(100 * r.gaps / r.hair).toFixed(2)} % of the hair shows skin`);
    assert(r.layers >= 1.2, `${K.label} el ${r.el} az ${r.az}: ${r.layers.toFixed(2)} card layers`);
    assert(r.edgeCap / Math.max(1, r.edge) <= K.ceiling.hairline, `${K.label} el ${r.el} az ${r.az}: the cap's edge shows on more of the hairline than before`);
    assert(r.silCap / Math.max(1, r.sil) <= K.ceiling.silhouette, `${K.label} el ${r.el} az ${r.az}: the cap's edge shows on more of the silhouette than before`);
    if (whiskers.length && r.el === 0 && (r.az === 60 || r.az === 90 || r.az === 120 || r.az === 240 || r.az === 270 || r.az === 300)) {
      assert(r.whisker > 300, `${K.label} az ${r.az}: the whiskers' skin is in view`);
      assert(r.whiskerBare / r.whisker <= .1, `${K.label} az ${r.az}: ${(100 * r.whiskerBare / r.whisker).toFixed(1)} % of the whiskers' skin bare`);
    }
  }
  const thin = Math.min(...rows.map(r => r.layers)), thick = Math.max(...rows.map(r => r.layers));
  assert(thin / thick >= .4, `${K.label}: density over the turn from ${thin.toFixed(2)} to ${thick.toFixed(2)} layers`);
  const worstGap = Math.max(...rows.map(r => r.gaps / r.hair)), edgeMax = Math.max(...rows.map(r => r.edgeCap / Math.max(1, r.edge))), silMax = Math.max(...rows.map(r => r.silCap / Math.max(1, r.sil)));
  console.log(`T-4302 ${K.label}: gaps at most ${(100 * worstGap).toFixed(2)} %; ${thin.toFixed(2)}..${thick.toFixed(2)} layers over the turn; cap edge in front on up to ${(100 * edgeMax).toFixed(0)} % of the hairline and ${(100 * silMax).toFixed(0)} % of the silhouette (held, open): PASS`);
  dressed.dispose();
}
console.log('human-hair-rotation: no scalp gaps and steady density over a full turn, sideburns covered, the open cap-edge share held: PASS');
