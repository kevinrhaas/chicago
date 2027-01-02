/**
 * flora_corridor.js: the web's sward along one walk, as shared plants (T-1474).
 *
 * The sward (flora.js) is dealt round the visitor and bent into shape in its vertex shader,
 * so there is no mesh to copy. This walks an eye along the corridor, asks flora.js for its
 * own deal at each step, keeps the plants the web draws whole there, and runs THE WEB'S OWN
 * COMPILED VERTEX SHADER over them with transform feedback, wind at rest. No plant is placed,
 * chosen or shaped here.
 *
 * Every plant is a little different, so plants of nearly one shape share a prototype: the
 * shapes farthest from each other are kept and each plant stands as its nearest, with the turn,
 * height and spread that bring that shape closest to its own. How far its leaves still move is
 * measured and written down (`notes.flora.shape_error_m`: each plant's mean and worst corner).
 */
import * as THREE from 'three';
import { DEAL_STRIDE } from '/renderers/web/js/flora-gpu-deal.js';

/** What the shader tells of a corner, and how many numbers that is. */
const OUT = [['vChiPW', 3], ['vChiNW', 3], ['vColor', 3], ['vChiBotany', 3], ['vChiFamily', 1], ['vChiDither', 1], ['vChiLit', 1]];
export const STRIDE = OUT.reduce((n, [, s]) => n + s, 0);
/** What the web draws close by, and the cheaper mesh it draws the same plant with farther off. */
export const SETS = [{ set: 'flora-near', far: 'flora-near-carry', card: 'flora-mid-carry', shapes: 24 }, { set: 'flora-forb', shapes: 10 }, { set: 'flora-rosette', shapes: 8 }, { set: 'flora-shrub', far: 'flora-shrub-far', shapes: 8 },
  ...['spike', 'spire', 'panicle', 'ray', 'raydroop', 'pompom', 'dome', 'corymb', 'compound'].map((h) => ({ set: `flora-head-${h}`, shapes: 4 }))];

/** The web's vertex shader for `mesh`, linked again so that its results can be read back. */
export function bender(a, mesh) {
  const renderer = a.renderer, gl = renderer.getContext(); while (gl.getError());   // what came before is not ours
  const ok = (what) => { const e = gl.getError(); if (e) throw new Error(`${mesh.name}: GL error ${e} at ${what}`); };
  if (!renderer.properties.get(mesh.material).currentProgram) renderer.compile(mesh, a.camera, a.scene3d);   // not drawn yet
  const own = renderer.properties.get(mesh.material), web = own.currentProgram?.program;
  /** The material's own value; the program's last one belongs to whatever drew with it last. */
  const said = (name) => { const v = own.uniforms?.[name]?.value; return v == null || v.isTexture ? null : typeof v === 'boolean' ? Number(v) : typeof v === 'number' ? v : v.elements ?? v.toArray?.() ?? (ArrayBuffer.isView(v) ? v : null); };
  if (!web) throw new Error(`${mesh.name}: its shader was never compiled`);
  const src = gl.getAttachedShaders(web).map((s) => [gl.getShaderParameter(s, gl.SHADER_TYPE), gl.getShaderSource(s)]).find(([t]) => t === gl.VERTEX_SHADER)[1];
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, src)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 o; void main(){ o = vec4(0.0); }'));
  gl.transformFeedbackVaryings(p, OUT.map(([n]) => n), gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${mesh.name}: ${gl.getProgramInfoLog(p)}`);
  // As wide as this build of three.js has made them: vColor carries an alpha in some.
  const WIDE = { [gl.FLOAT]: 1, [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4 }, wide = OUT.map((_, i) => WIDE[gl.getTransformFeedbackVarying(p, i).type]), row = wide.reduce((x, y) => x + y, 0);
  if (wide.some((w, i) => !(w >= OUT[i][1]))) throw new Error(`${mesh.name}: its shader gives ${wide} numbers, not ${OUT.map(([, w]) => w)}`);
  gl.useProgram(p);
  const still = { uChiWind: [0, 0], uChiTime: 0, uGustClock: 0, uTownWind: null, cameraPosition: [1e6, 0, 1e6] };
  const F = { [gl.FLOAT]: '1fv', [gl.FLOAT_VEC2]: '2fv', [gl.FLOAT_VEC3]: '3fv', [gl.FLOAT_VEC4]: '4fv', [gl.INT]: '1iv', [gl.BOOL]: '1iv', [gl.UNSIGNED_INT]: '1uiv' };
  const Mx = { [gl.FLOAT_MAT3]: 'uniformMatrix3fv', [gl.FLOAT_MAT4]: 'uniformMatrix4fv' };
  // Each sampler gets a unit of its own and the material's own texture: two kinds on one unit is an error.
  const KIND = { [gl.SAMPLER_2D]: gl.TEXTURE_2D, [gl.SAMPLER_2D_SHADOW]: gl.TEXTURE_2D, [gl.SAMPLER_3D]: gl.TEXTURE_3D, [gl.SAMPLER_2D_ARRAY]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_2D_ARRAY_SHADOW]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP, [gl.SAMPLER_CUBE_SHADOW]: gl.TEXTURE_CUBE_MAP }, textures = [];
  ok('linking');
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(p, i), base = u.name.replace(/\[0\]$/, '');
    if (u.type in KIND) {
      const at = gl.getUniformLocation(p, u.name), units = Array.from({ length: u.size }, (_, k) => textures.length + k), v = own.uniforms?.[base]?.value;
      units.forEach((_, k) => { const t = Array.isArray(v) ? v[k] : v; textures.push([KIND[u.type], (t && renderer.properties.get(t.isWebGLRenderTarget ? t.texture : t).__webglTexture) || null, base]); });
      gl.uniform1iv(at, units); ok(`sampler ${u.name}`); continue;
    }
    for (let k = 0; k < u.size; k++) {
      const name = u.size > 1 ? `${base}[${k}]` : u.name, at = gl.getUniformLocation(p, name), from = gl.getUniformLocation(web, name); if (!at) continue;
      let v = u.size > 1 ? null : said(base); v ??= from ? gl.getUniform(web, from) : null; if (base in still && still[base] !== null) v = still[base];
      if (base === 'uTownWind' && v != null) v = typeof v === 'number' ? 0 : [...v].map(() => 0);
      if (v == null) continue;
      if (Mx[u.type]) gl[Mx[u.type]](at, false, base === 'modelMatrix' ? mesh.matrixWorld.elements : v); else if (F[u.type]) gl[`uniform${F[u.type]}`](at, v.length === undefined ? [Number(v)] : v);
      ok(`uniform ${name}`);
    }
  }
  /** plants: [{ matrix, flora, colour, family, rise }]. Returns Float32Array, STRIDE a vertex. */
  return (geometry, plants) => {
    const idx = geometry.index?.array, n = idx ? geometry.index.count : geometry.attributes.position.count, bufs = [], vao = gl.createVertexArray();
    gl.useProgram(p); gl.bindVertexArray(vao);
    const feed = (name, data, size, div, off = 0, stride = 0, buf = null) => { const at = gl.getAttribLocation(p, name); if (at < 0) return buf; if (!buf) { buf = gl.createBuffer(); bufs.push(buf); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); } gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(at, div); return buf; };
    for (const name of ['position', 'normal', 'color', 'aDir', 'aSide', 'aBotany', 'uv']) {
      const a = geometry.attributes[name]; if (!a) continue; const d = new Float32Array(n * a.itemSize);
      for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) d[i * a.itemSize + c] = a.getComponent(idx ? idx[i] : i, c);
      feed(name, d, a.itemSize, 0);
    }
    const m = new Float32Array(plants.length * 16); plants.forEach((q, i) => m.set(q.matrix.elements, i * 16));
    const mat = gl.getAttribLocation(p, 'instanceMatrix'), mb = gl.createBuffer(); bufs.push(mb); gl.bindBuffer(gl.ARRAY_BUFFER, mb); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STATIC_DRAW);
    for (let c = 0; c < 4; c++) { gl.enableVertexAttribArray(mat + c); gl.vertexAttribPointer(mat + c, 4, gl.FLOAT, false, 64, c * 16); gl.vertexAttribDivisor(mat + c, 1); }
    const per = (name, size, f) => { const d = new Float32Array(plants.length * size); plants.forEach((q, i) => d.set(f(q), i * size)); feed(name, d, size, 1); };
    per('instanceColor', 3, (q) => q.colour); per('aFlora', 4, (q) => q.flora); per('aChiFamily', 1, (q) => [q.family]); per('aChiRise', 1, (q) => [q.rise]);
    per('aChiRing', 4, () => [1e9, 1e-4, 0, 0]); per('_confidence', 1, (q) => [q.confidence]);
    const out = gl.createBuffer(), bytes = n * plants.length * row * 4; gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const tf = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, bytes, gl.STREAM_READ);
    textures.forEach(([kind, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(kind, t); }); ok('setting up the draw');
    gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.TRIANGLES); gl.drawArraysInstanced(gl.TRIANGLES, 0, n, plants.length); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); ok(`the draw of ${plants.length} plants of ${n} corners with ${textures.map((t) => `${t[2]}${t[1] ? '' : ' (no texture)'}`).join(', ') || 'no textures'}`);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null); gl.bindBuffer(gl.COPY_READ_BUFFER, out);   // a buffer still held for feedback cannot be read
    const d = new Float32Array(bytes / 4); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, d); ok('reading the shapes back'); gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    gl.bindVertexArray(null); gl.deleteTransformFeedback(tf); gl.deleteVertexArray(vao); gl.deleteBuffer(out); bufs.forEach((b) => gl.deleteBuffer(b)); renderer.resetState();
    if (row === STRIDE) return { data: d, verts: n };
    const only = new Float32Array(n * plants.length * STRIDE); let to = 0; for (let v = 0, at = 0; v < n * plants.length; v++) wide.forEach((w, i) => { for (let c = 0; c < OUT[i][1]; c++) only[to++] = d[at + c]; at += w; });
    return { data: only, verts: n };
  };
}

/* ---- the surfaces: what the web's fragment shader cuts and tints a leaf with ---- */
export async function surfaces(port, uniforms, sha) {
  const mk = async (name, img, cut, bent) => { const json = { pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9, ...(img ? { baseColorTexture: { index: 0 } } : {}) }, ...(bent ? { normalTexture: { index: 1, scale: 1 } } : {}), ...(cut ? { alphaMode: 'MASK', alphaCutoff: cut } : {}), doubleSided: true };
    const id = `${name}_${(await sha(JSON.stringify(json), (img ? img.hash : '') + (bent ? bent.hash : ''))).slice(0, 12)}`; return { id, json: { name: id, ...json }, textures: [img, bent].filter(Boolean).map((t) => ({ ...t, wrapS: 33071, wrapT: 33071 })), vertexColours: true, channels: new Set([0]) }; };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const leaf = await port.read(uniforms.uChiFoliage.value), sward = await port.read(uniforms.uChiSward.value);
  const srgb = (lin) => Math.round(255 * Math.min(1, lin <= 0.0031308 ? lin * 12.92 : 1.055 * lin ** (1 / 2.4) - 0.055)), linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  // flora.js's leaf branch: the thin of a blade lets more light through than its ribs. Kept under one by LEAF_GAIN, which the corners give back.
  const blade = new Uint8Array(leaf.px); for (let i = 0; i < blade.length; i += 4) { const thin = sm(0.095, 0.71, linear(leaf.px[i + 1])); [[0.81, 1.19], [0.9, 1.07], [0.84, 1]].forEach(([a, b], k) => { blade[i + k] = srgb(linear(leaf.px[i + k]) * (a + (b - a) * thin) / LEAF_GAIN); }); }
  // flora.js's sward branch, as colour: tone, litter and the shade at the foot of a tuft.
  const px = new Uint8Array(sward.px.length);
  // Its blue says how far each stem of a tuft's sheet turns to the side: carried as a normal picture, whose red is that blue (import_plants.py, `ROLL`).
  const turns = new Uint8Array(sward.px.length); for (let i = 0; i < turns.length; i += 4) { turns[i] = sward.px[i + 2]; turns[i + 1] = 128; turns[i + 2] = turns[i + 3] = 255; }
  for (let y = 0; y < sward.h; y++) for (let x = 0; x < sward.w; x++) {
    const i = (y * sward.w + x) * 4, r = sward.px[i] / 255, g = sward.px[i + 1] / 255, v = (y / sward.h * 2) % 1, litter = g * (1 - 0.56 * v);
    const base = (0.4 + r) * (0.77 + 0.24 * sm(0.04, 0.72, v)) * (0.68 + 0.32 * sm(0.01, 0.25, v));
    [1.43, 1.06, 0.81].forEach((c, k) => { const lin = Math.min(1, base * (1 + litter * (c - 1)) / 1.4); px[i + k] = Math.round(255 * (lin <= 0.0031308 ? lin * 12.92 : 1.055 * lin ** (1 / 2.4) - 0.055)); }); px[i + 3] = sward.px[i + 3];
  }
  // The two shapes the shader draws with arithmetic: a tuft of three blades, and a round floret.
  const N = 256, mask = new Uint8Array(N * 2 * N * 4).fill(255);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N; let e = 1; const bx = 0.5 + (u - 0.5) / Math.max(0.001, 1 - v);
    for (let j = 0; j < 3; j++) { const turn = (0.5 * 3.71 + j * 0.38) % 1, top = j === 1 ? 1 : 0.71 + 0.23 * turn, t = v / top; if (t > 1) continue; const c = (j + 0.5) / 3 + 0.11 * Math.sin(t * 3.14159 + j * 2.1 + turn * 2) * t * t; e = Math.min(e, Math.abs(bx - c) - Math.max(0.13 * Math.max(0, 1 - t) ** 0.55 * sm(0, 0.08, t), 1 / N)); }
    const at = (y * N * 2 + x) * 4, shade = srgb((0.84 + 0.16 * sm(0, 0.08, -e)) / FLORET_GAIN); mask[at] = mask[at + 1] = mask[at + 2] = shade; mask[at + 3] = e > 0 ? 0 : 255;
    const p = u * 2 - 1, q = v * 2 - 1, rim = 0.975 + 0.025 * Math.sin(Math.atan2(q, p) * 13); mask[(y * N * 2 + N + x) * 4 + 3] = p * p + q * q > rim * rim ? 0 : 255;
    floret(u, v).forEach((c, k) => { mask[(y * N * 2 + N + x) * 4 + k] = srgb(c / FLORET_GAIN); });
  }
  const img = async (w, h, p) => ({ w, h, px: p, opaque: false, hash: await sha(`${w}x${h}`, p) });
  return { leaf: await mk('flora_leaf', await img(leaf.w, leaf.h, blade), 0.35), sward: await mk('flora_sward', await img(sward.w, sward.h, px), 0.46, await img(sward.w, sward.h, turns)), mask: await mk('flora_mask', await img(N * 2, N, mask), 0.5), solid: await mk('flora_solid', null, null) };
}
/** The most by which the web's shader lifts a leaf and a floret over the plant's own colour. */
const LEAF_GAIN = 1.19, FLORET_GAIN = 1.25;
/** flora.js's florets: small heads in offset rows, each pale with a yellow eye and a dark gap round it, as seen from near by. */
function floret(u, v) {
  const fy = v * 13, row = Math.floor(fy), fx = u * 13 + (row % 2) * 0.5, x = fx - Math.floor(fx) - 0.5, y = fy - row - 0.5, sm = (a, b, q) => { const t = Math.min(1, Math.max(0, (q - a) / (b - a))); return t * t * (3 - 2 * t); };
  const r = Math.hypot(x, y), grain = Math.max(0, 1 - r * r * 3.3), petals = Math.cos(5 * Math.atan2(y, x) + row), eye = 1 - sm(0.09, 0.21, r), gap = sm(0.33, 0.49, r - 0.075 * petals), c = 0.83 + 0.33 * grain + 0.08 * petals - 0.27 * gap;
  return [1.25, 0.86, 0.45].map((e) => Math.max(0, c + (e - c) * eye));
}
/** Which surface a triangle wears, where on it a vertex lies and by how much its colour is lifted there, as the fragment shader decides. `bloom` is the season's: 0 is a head gone brown. */
function wears(z, fam, dither, bloom = 1) {
  const spent = [0.83, 0.61, 0.34].map((c) => c + (1 - c) * bloom);
  if (z > 0.5 && z < 2.5) { const col = z >= 1.5 ? 1 : 0, row = 7 - Math.min(7, Math.max(0, Math.round(fam))); return ['leaf', (u, v) => [(Math.min(0.999, Math.max(0.001, u)) + col) / 2, (Math.min(0.999, Math.max(0.001, v)) + row) / 8], [LEAF_GAIN, LEAF_GAIN, LEAF_GAIN]]; }
  if (z > 3.05 && z < 3.5) { let t = Math.floor((z - 3.125) * 16 + 0.5); t = fam < -0.5 ? 3 - fam : fam > 5.5 ? fam : (t + Math.floor(dither * 4)) % 4; return ['sward', (u, v) => [((t % 4) + 0.01 + 0.98 * u) / 4, (Math.floor(t / 4) + 0.01 + 0.98 * v) / 2], (fam < -0.5 ? [0.77, 0.84, 0.86] : fam > 6.5 ? [0.91, 0.89, 0.75] : fam > 5.5 ? [1.28, 0.88, 0.68] : [1, 1, 1]).map((x) => x * 1.4)]; }
  if (z > 3.5 && z < 4.5) return ['mask', (u, v) => [u / 2, v], [FLORET_GAIN, FLORET_GAIN, FLORET_GAIN]];
  if (z > 4.5 && z < 5.5) return ['mask', (u, v) => [0.5 + u / 2, v], spent.map((c) => c * FLORET_GAIN)];
  if (z > 5.5 && z < 7.5) return ['solid', () => [0, 0], spent.map((c) => c * 0.96)];   // too small for its florets to show: the shader's own mean
  // A long blade: its ribs, keel and rolled edge are drawn in Unreal (import_plants.py, `ROLL`) from the place across it, and told from the other
  // plain surfaces by a second coordinate of 1 or more. Here their mean over its breadth, and the straw of its tip.
  if (z > 2.5 && z < 3.05) return ['solid', (u, v) => [u, 1 + Math.min(1, Math.max(0, v))], (u, v) => { const t = Math.min(1, Math.max(0, (v - 0.73) / 0.27)), tip = t * t * (3 - 2 * t) * 0.54; return [1.28, 0.92, 0.59].map((c) => 0.922 * (1 + (c - 1) * tip)); }];
  return ['solid', () => [0, 0]];
}

const V = new THREE.Vector3(), inv = new THREE.Matrix4(), turn = new THREE.Matrix4();
/** One plant's own shape out of a batch: unturned, and height and spread taken out. */
export function unit(d, i, n, q) { const P = new Float32Array(n * 3); inv.copy(q.matrix).invert(); turn.makeRotationY(-q.flora[3]); for (let v = 0; v < n; v++) { const k = (i * n + v) * STRIDE; V.set(d[k], d[k + 1], d[k + 2]).applyMatrix4(inv).applyMatrix4(turn); P[v * 3] = V.x / q.flora[1]; P[v * 3 + 1] = V.y / q.flora[0]; P[v * 3 + 2] = V.z / q.flora[1]; } return P; }
/** Does the web draw anything of this plant, and with which surfaces? Its shader folds some to a point or a line. Square metres, and the surfaces as text. */
export function drawnAs(p, data, k, verts, q) {
  const [h, w] = q.flora; let area = 0, s = ''; for (let v = 0; v < p.length; v += 9) { const [ax, ay, az] = [(p[v + 3] - p[v]) * w, (p[v + 4] - p[v + 1]) * h, (p[v + 5] - p[v + 2]) * w], [bx, by, bz] = [(p[v + 6] - p[v]) * w, (p[v + 7] - p[v + 1]) * h, (p[v + 8] - p[v + 2]) * w]; area += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2; }
  for (let v = 0; v < verts; v += 3) { const at = (k * verts + v) * STRIDE, y = wears(data[at + 11], data[at + 12], data[at + 13]); s += y[0][0] + (y[0] === 'solid' ? '' : y[1](0, 0).map((x) => x.toFixed(2)).join('')); }
  return [area, s];
}
/** Shape `p` made to stand for the plant whose own shape is `q`: the turn, height and spread of least squares, and what is left over. */
export function fitted(q, p, [hi, wi]) {
  let yy = 0, y2 = 0, dot = 0, cross = 0, r2 = 0;
  for (let v = 0; v < p.length; v += 3) { yy += p[v + 1] * q[v + 1]; y2 += p[v + 1] ** 2; dot += q[v] * p[v] + q[v + 2] * p[v + 2]; cross += q[v] * p[v + 2] - q[v + 2] * p[v]; r2 += p[v] ** 2 + p[v + 2] ** 2; }
  const h = y2 > 1e-12 && yy > 0 ? yy / y2 : 1, w = r2 > 1e-12 ? Math.hypot(dot, cross) / r2 : 1, a2 = Math.atan2(cross, dot), c = Math.cos(a2), s2 = Math.sin(a2); let sum2 = 0, worst = 0;
  for (let v = 0; v < p.length; v += 3) { const d = Math.hypot((q[v] - w * (p[v] * c + p[v + 2] * s2)) * wi, (q[v + 1] - h * p[v + 1]) * hi, (q[v + 2] - w * (p[v + 2] * c - p[v] * s2)) * wi); sum2 += d; worst = Math.max(worst, d); }
  return { mean: sum2 / (p.length / 3), worst, h, w, turn: a2 };
}
/**
 * How much of flora.js's own light through a blade (`chiExtra`) a corner sends on: the sky it sees, squared, and what each kind of
 * surface keeps of that. import_plants.py reads it from the corner's alpha, as the root of its share of GLOW_MOST. Woody parts send none on.
 * Left out: the brighter rim of a wild petal, and the small bounce of the sky between blades.
 */
export const GLOW_MOST = 8;
/** A card stands for many blades, lit ones and shaded ones, so the web gives it this share of one blade's light (flora.js, `cardMat`). */
export const CARD_MEMBRANE = 0.3;
function glows(z, sees, lift) {
  if (z < -0.5) return 0;
  if (z > 3.5 && z < 4.5) return Math.min(2.3, Math.max(0, sees)) ** 2 * CARD_MEMBRANE * Math.max(...lift);
  const open = Math.min(2.3, Math.max(0, sees)) ** 2 * (z > 3.05 && z < 3.5 ? 0.68 : 1) * (z >= 0.5 && z < 2.5 ? 0.68 : 1) * (z >= 4.5 ? 0.12 : 1);
  return open * Math.max(...lift);
}
/** A plant as shared shape: its triangles by the surface they wear. */
export function partsOf(d, n, i, q, wear, bloom) {
  const parts = new Map(), P = unit(d, i, n, q); turn.makeRotationY(-q.flora[3]); inv.copy(q.matrix).invert();
  for (let v = 0; v < n; v += 3) {
    const at = (w) => (i * n + w) * STRIDE, z = d[at(v) + 11]; const [ax, ay, az] = [0, 1, 2].map((c2) => P.slice((v + c2) * 3, (v + c2) * 3 + 3));
    const area = new THREE.Vector3().crossVectors(new THREE.Vector3(...ay).sub(new THREE.Vector3(...ax)), new THREE.Vector3(...az).sub(new THREE.Vector3(...ax))).length(); if (!(area > 1e-9)) continue;   // folded away by the season
    const [w, uv, gain = [1, 1, 1]] = wears(z, d[at(v) + 12], d[at(v) + 13], bloom); if (!parts.has(w)) parts.set(w, { P: [], N: [], UV: [], C: [], I: [] }); const t = parts.get(w);
    for (let c2 = 0; c2 < 3; c2++) { const k = at(v + c2); t.I.push(t.P.length / 3); t.P.push(...P.slice((v + c2) * 3, (v + c2) * 3 + 3)); V.set(d[k + 3], d[k + 4], d[k + 5]).transformDirection(inv).transformDirection(turn); t.N.push(V.x, V.y, V.z); t.UV.push(...uv(d[k + 9], d[k + 10]));
      const stem = (z < -1.5 ? [0.105, 0.16, 0.048] : z < -0.5 ? [0.19, 0.135, 0.075] : null)?.map((c) => c * (0.48 + d[k + 14])), lift = typeof gain === 'function' ? gain(d[k + 9], d[k + 10]) : gain; for (let c3 = 0; c3 < 3; c3++) t.C.push(Math.round(65535 * Math.min(1, Math.max(0, (stem ? stem[c3] : d[k + 6 + c3]) / Math.max(1e-3, q.colour[c3]) * lift[c3] / 1.6)))); t.C.push(Math.round(65535 * Math.sqrt(Math.min(1, glows(z, d[k + 14], lift) / GLOW_MOST)))); }
  }
  return [...parts].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([w, t]) => ({ mat: wear[w], d: { P: new Float32Array(t.P), N: new Float32Array(t.N), UV: new Float32Array(t.UV), UV1: null, C: new Uint16Array(t.C), I: new Uint32Array(t.I) } }));
}

/** How many plants go through the shader at once, and of how many of one build the shared shapes are chosen. */
export const BATCH = 1500, SAMPLE = 4500;
/** Beyond the web's near tufts (31 m) the same plants go on as its three-triangle card, to this distance. */
export const GRASS_M = 62;

export async function captureFlora({ a, corridors, port, sha, prototype, place, keyAt, notes, slug }) {
  const F = a.flora, strips = corridors.map((C) => { const len = Math.hypot(C.to[0] - C.from[0], C.to[1] - C.from[1]); return { C, len, dir: [(C.to[0] - C.from[0]) / len, (C.to[1] - C.from[1]) / len], half: C.width_m / 2 }; });
  const inside = (e, n) => strips.some(({ C, len, dir, half }) => { const x = e - C.from[0], y = n - C.from[1], s = x * dir[0] + y * dir[1], t = x * -dir[1] + y * dir[0]; return s >= 0 && s <= len && Math.abs(t) <= half; });
  const cam = a.camera.clone(), meshes = new Map(); F.group.traverse((o) => { if (o.isInstancedMesh) meshes.set(o.name, o); });
  F.dealOnCpu(true);
  const plants = new Map(SETS.map((s) => [s.set, new Map()])), M = new THREE.Matrix4(), STEP = 2; let refused = 0; const bare = {};
  // The deal's own answer at each near slot, by where it stands: the drawn set does not keep the species, and
  // flora.js tells it to whoever asks for the slots again (`nearField.deal`). Forbs, rosettes and shrubs have no such answer.
  const dealt = new Map(), species = [], spot = (e, n) => `${Math.fround(e).toFixed(3)},${Math.fround(n).toFixed(3)}`, rowOf = (_, sp) => { const i = species.indexOf(sp.id); return i < 0 ? species.push(sp.id) - 1 : i; };
  // A wide corridor is walked in lanes: the web draws its nearest plants whole for a few metres only.
  for (const { C, len, dir, half } of strips) { const LANES = Math.ceil(C.width_m / 8), LANE = half / LANES, REACH = Math.hypot(LANE, STEP) + 0.05;
  for (let lane = 0; lane < LANES; lane++) for (let s = 0; s <= len + 1e-6; s += STEP) {
    const t = (2 * lane + 1) * LANE - half, e = C.from[0] + dir[0] * s - dir[1] * t, n = C.from[1] + dir[1] * s + dir[0] * t; cam.position.set(e, a.terrain.groundHeight(e, n) + 1.7, -n); cam.updateMatrixWorld(true); F.update(0, cam); await F.settle();
    const deal = F.nearField.deal(e, n, rowOf); for (let i = 0; i < deal.length; i += DEAL_STRIDE) if (deal[i + 4] >= 0 && Number.isFinite(deal[i + 5])) dealt.set(spot(deal[i], deal[i + 1]), species[deal[i + 4]]);
    for (const { set } of SETS) {
      const o = meshes.get(set), g = o.geometry.attributes, seen = plants.get(set);
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M); const x = M.elements[12], z = M.elements[14], d = Math.hypot(x - e, z + n); if (d > REACH || !inside(x, -z)) continue;
        const r = [0, 1, 2, 3].map((c) => g.aChiRing.getComponent(i, c)); let fade = Math.min(1, Math.max(0, (r[0] - d) / Math.max(r[1], 1e-6))); if (r[3] > 0) fade *= Math.min(1, Math.max(0, (d - r[2]) / r[3]));
        if (fade < 0.999) { refused++; continue; }   // a farther ring's stand-in, or not yet whole
        const flora = [0, 1, 2, 3].map((c) => g.aFlora.getComponent(i, c)); if (!(flora[0] > 0 && flora[1] > 0)) { (bare[set] ??= new Set()).add(`${x.toFixed(3)},${z.toFixed(3)}`); continue; }   // dealt, but with no height: nothing is drawn
        const key = [x, M.elements[13], z, flora[3]].map((v) => v.toFixed(3)).join();
        if (!seen.has(key)) seen.set(key, { key, matrix: M.clone(), flora, colour: [0, 1, 2].map((c) => o.instanceColor.getComponent(i, c)), family: g.aChiFamily.getX(i), rise: g.aChiRise.getX(i), confidence: g._confidence.getX(i), reach: r[0] });
      }
    }
  } }
  const leafy = meshes.get('flora-near').material; if (!a.renderer.properties.get(leafy).uniforms) a.renderer.compile(meshes.get('flora-near'), a.camera, a.scene3d);
  const uniforms = a.renderer.properties.get(leafy).uniforms, wear = await surfaces(port, uniforms, sha);
  const sum = { corridors, plants: {}, prototypes: {}, zones: {}, refused_as_stand_ins: refused, dealt_with_no_height: Object.fromEntries(Object.entries(bare).map(([k, v]) => [k, v.size])), shape_error_m: {}, root_over_ground_m: [Infinity, -Infinity], standing_in_water: { plants: 0, deepest_m: 0, surface_m: [] } }, about = new Map();
  const q4 = (v) => +v.toFixed(4), scale = new THREE.Matrix4();
  for (const { set, far, card, shapes } of SETS) {
    const list = [...plants.get(set).values()].sort((p, q) => (p.key < q.key ? -1 : 1)); if (!list.length) continue;
    const o = meshes.get(set), bend = bender(a, o), shape = [], drawn = [], kind = [], named = new Map();
    /** Runs plants of the list through the web's shader, a batch at a time: a prairie's are too many to hold at once. */
    const batches = (which, f) => { for (let at = 0; at < which.length; at += BATCH) { const some = which.slice(at, at + BATCH), { data, verts } = bend(o.geometry, some.map((i) => list[i])); some.forEach((i, k) => f(i, unit(data, k, verts, list[i]), data, k, verts)); } };
    batches(list.map((_, i) => i), (i, p, data, k, verts) => { const q = list[i]; if (!p.every(Number.isFinite)) throw new Error(`${set}: the shader gives no shape for the plant at ${q.key} (height ${q.flora[0]}, spread ${q.flora[1]}, family ${q.family})`);
      const [area, s] = drawnAs(p, data, k, verts, q);
      if (!named.has(s)) named.set(s, s); drawn[i] = area; kind[i] = named.get(s); });
    const fit = (i, j, q = shape[i]) => fitted(q, shape[j], list[i].flora);
    const groups = new Map(); kind.forEach((k, i) => {
      if (!(drawn[i] > 1e-5)) { const f = (sum.folded_away ??= {})[set] ??= { plants: 0, examples: [] }; f.plants++; if (f.examples.length < 4) f.examples.push({ family: q4(list[i].family), height_m: q4(list[i].flora[0]), spread_m: q4(list[i].flora[1]), area_m2: drawn[i] }); return; }
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    (sum.leaf_m2 ??= {})[set] = q4(drawn.reduce((x, y) => x + y, 0)); (sum.kinds ??= {})[set] = groups.size;
    const errors = [], [bendFar, bendCard] = [far, card].map((m) => (m ? bender(a, meshes.get(m)) : null));
    for (const [, members] of [...groups].sort((p, q) => (p[0] < q[0] ? -1 : 1))) {
      const sample = members.length <= SAMPLE ? members : Array.from({ length: SAMPLE }, (_, k) => members[Math.floor(k * members.length / SAMPLE)]), near = new Map(sample.map((i) => [i, [Infinity, -1, null]])), chosen = []; let next = members[0];
      batches(sample, (i, p) => { shape[i] = p; });
      for (let k = 0; k < Math.min(shapes, sample.length); k++) { const now = next; chosen.push(now); let worst = -1; for (const i of sample) { const g = fit(i, now); if (g.mean < near.get(i)[0]) near.set(i, [g.mean, now, g]); if (near.get(i)[0] > worst) { worst = near.get(i)[0]; next = i; } } if (worst < 0.003) break; }
      batches(members.filter((i) => !near.has(i)), (i, p) => { let best = [Infinity, -1, null]; for (const c of chosen) { const g = fit(i, c, p); if (g.mean < best[0]) best = [g.mean, c, g]; } near.set(i, best); });
      for (const i of sample) if (!chosen.includes(i)) delete shape[i];
      const ids = new Map();
      for (const c of chosen) {
        const q = list[c];
        const mesh = (d, n, i) => partsOf(d, n, i, q, wear, uniforms.uBladeFlowers?.value ?? 1);
        const own = bend(o.geometry, [q]), levels = [{ distance_m: 0, parts: mesh(own.data, own.verts, 0) }]; let gone = q.reach;
        if (bendFar) { const g = meshes.get(far).geometry, r = bendFar(g, [q]), parts = mesh(r.data, r.verts, 0); if (parts.length) { levels.push({ distance_m: far === 'flora-near-carry' ? 6.7 : 20.9, parts }); gone = far === 'flora-near-carry' ? 31 : 131.7; } }
        if (bendCard) { const r = bendCard(meshes.get(card).geometry, [q]), parts = mesh(r.data, r.verts, 0); if (parts.length) { levels.push({ distance_m: 31, parts }); gone = GRASS_M; } }
        if (!levels[0].parts.length) continue; ids.set(c, await prototype(`flora ${slug(set.replace('flora-', ''))}`, levels, Math.round(gone * 10) / 10));
      }
      members.forEach((i) => {
        const q = list[i], [, stands, f] = near.get(i), id = ids.get(stands); if (!id) throw new Error(`${set}: the plant at ${q.key} is drawn, and its shared shape is empty`); errors.push(f);
        const T = q.matrix.clone().multiply(turn.makeRotationY(q.flora[3] + f.turn)).multiply(scale.makeScale(q.flora[1] * f.w, q.flora[0] * f.h, q.flora[1] * f.w));
        const e = q.matrix.elements[12], n = -q.matrix.elements[14], zone = F.zoneAt?.(e, n) ?? null, kin = /near|head/.test(set) ? dealt.get(spot(e, n)) ?? null : null; place('flora', id, T, q.colour.map((c) => c * 1.6));
        const k = keyAt(e, -n); if (!about.has(k)) about.set(k, []); about.get(k).push({ set, prototype: id, e: +e.toFixed(3), n: +n.toFixed(3), height_m: +q.flora[0].toFixed(3), spread_m: +q.flora[1].toFixed(3), yaw: +q.flora[3].toFixed(4), leaf_family: +q.family.toFixed(2), root_m: +q.matrix.elements[13].toFixed(3), confidence: +q.confidence.toFixed(3), zone, species: kin }); ((sum.species ??= {})[set] ??= {})[kin ?? 'not told'] = (sum.species[set][kin ?? 'not told'] || 0) + 1;
        sum.plants[set] = (sum.plants[set] || 0) + 1; sum.zones[zone] = (sum.zones[zone] || 0) + 1; if (q.rise < 0.01 && !/head/.test(set)) { const ground = a.terrain.groundHeight(e, n), y = q.matrix.elements[13], wet = y - ground > 0.01;   // a marsh plant stands at the water's surface (flora.js: y = wet ? waterY : ground)
          if (wet) { sum.standing_in_water.plants++; sum.standing_in_water.deepest_m = Math.max(sum.standing_in_water.deepest_m, +(y - ground).toFixed(3)); if (!sum.standing_in_water.surface_m.includes(+y.toFixed(3))) sum.standing_in_water.surface_m.push(+y.toFixed(3)); }
          else sum.root_over_ground_m = [Math.min(sum.root_over_ground_m[0], y - ground), Math.max(sum.root_over_ground_m[1], y - ground)]; }
      });
      sum.prototypes[set] = (sum.prototypes[set] || 0) + ids.size;
    }
    const spread = (k) => { const v = errors.map((x) => x[k]).sort((x, y) => x - y); return { median: +v[v.length >> 1].toFixed(4), p95: +v[Math.floor(v.length * 0.95)].toFixed(4), max: +v.at(-1).toFixed(4) }; };
    if (errors.length) sum.shape_error_m[set] = { mean_corner: spread('mean'), worst_corner: spread('worst') };
  }
  sum.root_over_ground_m = sum.root_over_ground_m.map((v) => +v.toFixed(4)); F.dealOnCpu(false); notes.flora = sum;
  return about;
}
