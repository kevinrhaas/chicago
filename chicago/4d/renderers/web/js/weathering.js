// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * weathering.js — wear on the plain-coloured things: the trains, the horse cars, the drays, the
 * goods on the docks, the yard and depot buildings drawn as flat colour.
 *
 * The owner, 2026-12-04: "The trains they look too clean shiny new perfect paint, and same with
 * the equipment machines piles etc near all the trains, there are machines with block wheels and
 * solid colors everywhere and you should be able to find or make a bunch of dirty textures to
 * apply that will be very cheap to render for everyone on all those non textured facades"; "All
 * the trains horse trains included".
 *
 * ONE MADE TEXTURE, SHIPPED AS NO BYTES. `grimeTexture()` makes a 256 px tile of tileable noise
 * here, once per page, from a seed: four lanes, each a different kind of wear (R broad blotches,
 * G fine grain, B rain and soot streaks long in the tile's v, A spots that read as chips). It is
 * one shared texture (256 KB with its mips) for every weathered material, and adds nothing to the
 * published tree.
 *
 * ONE PATCH. `weather(material, preset)` wraps a MeshStandardMaterial's shader: two taps of that
 * tile, projected on the face's dominant axis in the geometry's own frame (so the wear rides with
 * a moving car and does not swim), read the colour the material already has (vertex colour, the
 * road's livery per instance) and wear it by what it looks like it is:
 *
 *   paint      a coloured surface fades and chalks toward its own grey, and chips to dark undercoat
 *   brass      gold-coloured fittings tarnish brown
 *   iron       dark, warm-black parts take rust in blotches (glass, bluish, does not)
 *   all        a film of grime in blotches, streaks run down the upright faces, soot settles on
 *              what faces up, and (rolling stock) road dust rises from the rail to the sills
 *
 * and roughens where it has worn. No lighting is added and nothing is discarded: about forty
 * operations and two filtered taps a fragment on the surfaces it covers, a cost the Intel UHD 630
 * class and phones carry (measured in the PR). The presets differ only in constants, so each
 * preset over a given base shader is one program.
 *
 * `spokedWheelGeometry()` is the wheel the drays, horse cars and car trucks share in place of a
 * solid disc: a tyre with its inner face, the rim's two faces, a hub and spokes, axle along x.
 */
import * as THREE from 'three';

const SIZE = 256;
let tile = null;

/** A tileable value-noise lattice: periods px × py cells over the tile. */
function lattice(px, py, seed) {
  const v = new Float32Array(px * py);
  let s = seed >>> 0;
  for (let i = 0; i < v.length; i++) {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    v[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return (u, w) => {
    const x = u * px, y = w * py;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i0 = ((x0 % px) + px) % px, i1 = (i0 + 1) % px, j0 = ((y0 % py) + py) % py, j1 = (j0 + 1) % py;
    const a = v[j0 * px + i0], b = v[j0 * px + i1], c = v[j1 * px + i0], d = v[j1 * px + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/** Sum of octaves from base periods (px, py), each doubled and halved in weight. */
function fbm(px, py, octaves, seed) {
  const L = Array.from({ length: octaves }, (_, o) => lattice(px << o, py << o, seed + o * 977));
  return (u, w) => { let s = 0, a = 1, n = 0; for (const f of L) { s += a * f(u, w); n += a; a *= 0.5; } return s / n; };
}

/** The four lanes of the wear tile as bytes (RGBA, SIZE²), stretched to fill 0..255. */
export function grimePixels(size = SIZE, seed = 18711008) {
  const lanes = [
    fbm(4, 4, 4, seed),            // R: broad blotches
    fbm(16, 16, 3, seed + 31),     // G: fine grain
    fbm(28, 2, 3, seed + 67),      // B: streaks, long in v
    fbm(40, 40, 2, seed + 101),    // A: spots (chips where it runs high)
  ];
  const raw = lanes.map(() => new Float32Array(size * size));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, w = y / size;
    for (let k = 0; k < 4; k++) raw[k][y * size + x] = lanes[k](u, w);
  }
  const out = new Uint8Array(size * size * 4);
  raw.forEach((r, k) => {
    let lo = Infinity, hi = -Infinity;
    for (const v of r) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = (hi - lo) || 1;
    for (let i = 0; i < r.length; i++) out[i * 4 + k] = Math.round(255 * (r[i] - lo) / span);
  });
  return out;
}

/** The page's one wear tile (made on first use). */
export function grimeTexture() {
  if (tile) return tile;
  tile = new THREE.DataTexture(grimePixels(), SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tile.name = 'weathering-grime';
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.anisotropy = 2;
  tile.colorSpace = THREE.NoColorSpace;
  tile.needsUpdate = true;
  return tile;
}

/**
 * The presets: `big`/`fine` the two taps' scales (tiles per metre); `fade` paint bleaching; `chip`
 * the spot lane's threshold for a chip (higher: fewer); `rust` on iron; `grime` the blotched film;
 * `streak` down upright faces; `soot` on what faces up; `low` [a, b, dust]: road dust from the
 * geometry's y = a (full) to y = b (none), at `dust` strength, for things whose frame stands on
 * the ground (null for geometry laid in world coordinates).
 */
export const PRESETS = Object.freeze({
  // the steam roads' stock: coal and wood smoke, cinders, road dust, a season's sun on the paint
  rolling: { big: 0.3, fine: 1.6, fade: 0.5, chip: 0.8, rust: 0.85, grime: 0.3, streak: 0.3, soot: 0.5, low: [0.35, 1.9, 0.42] },
  // the horse cars and omnibuses: street dust and mud, kept cleaner, no smoke
  street: { big: 0.3, fine: 1.6, fade: 0.32, chip: 0.84, rust: 0.6, grime: 0.18, streak: 0.16, soot: 0.18, low: [0.25, 1.3, 0.38] },
  // goods, drays, derricks and dock timber, laid in world coordinates
  goods: { big: 0.35, fine: 1.8, fade: 0.3, chip: 0.84, rust: 0.7, grime: 0.26, streak: 0.18, soot: 0.22, low: null },
  // coal, lumber and cord-wood heaps
  heap: { big: 0.22, fine: 1.2, fade: 0.12, chip: 2.0, rust: 0.0, grime: 0.2, streak: 0.0, soot: 0.12, low: null },
  // depots, freight houses, elevators, sheds drawn as flat colour, laid in world coordinates
  structure: { big: 0.07, fine: 0.45, fade: 0.3, chip: 0.9, rust: 0.5, grime: 0.22, streak: 0.38, soot: 0.28, low: null },
  // the same in 1871, whose massings wear their own runs one by one (photo-surfaces-1871.js): the
  // owner, 2026-12-25, found the tile's regular streaks on wall after wall what made the city look fake
  structure1871: { big: 0.07, fine: 0.45, fade: 0.25, chip: 0.9, rust: 0.5, grime: 0.16, streak: 0.08, soot: 0.28, low: null },
});

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));

// T-4783. The broad dirt and streaks remain. On structures only, fade the
// small chip pattern into its tile average as the projected detail vanishes.
// Take gradients before the varying branch so mip selection stays defined.
export const STRUCTURE_FADE_M = Object.freeze([48, 84]);
function fragmentWear(p) {
  const structure = p === PRESETS.structure || p === PRESETS.structure1871;
  const fine = structure ? `
    vec2 wxFineUV = wxPlane(vWxP, wn) * ${f(p.fine)};
    vec2 wxDx = dFdx(wxFineUV), wxDy = dFdy(wxFineUV);
    float wxRange = length(vViewPosition);
    vec4 wF = vec4(0.4663, 0.5195, 0.5057, 0.5141);
    if (wxRange < ${f(STRUCTURE_FADE_M[1])}) {
      float keep = 1.0 - smoothstep(${f(STRUCTURE_FADE_M[0])}, ${f(STRUCTURE_FADE_M[1])}, wxRange);
      wF = mix(wF, textureGrad(uWxGrime, wxFineUV, wxDx, wxDy), keep);
    }` : `vec4 wF = wxTap(vWxP, wn, ${f(p.fine)});`;
  const low = p.low
    ? `float wxLow = 1.0 - smoothstep(${f(p.low[0])}, ${f(p.low[1])}, vWxP.y);`
    : 'float wxLow = 0.0;';
  return `
  float wxRough = 0.0;
  {
    vec3 wn = normalize(vWxN);
    vec4 wB = wxTap(vWxP, wn, ${f(p.big)});
    ${fine}
    vec3 c = diffuseColor.rgb;
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float sat = (mx - mn) / max(mx, 1e-4);
    float paint = smoothstep(0.25, 0.5, sat) * smoothstep(0.02, 0.06, mx);
    float brass = step(3.0 * c.b, c.g) * step(c.g, c.r) * smoothstep(0.15, 0.3, c.r) * paint;
    float iron = (1.0 - smoothstep(0.018, 0.05, mx)) * step(c.b, c.r * 1.05);
    float up = smoothstep(0.55, 0.9, wn.y);
    float side = 1.0 - abs(wn.y);
    ${low}
    // the paint fades and chalks toward its own grey where the sun has had it
    c = mix(c, vec3(lum) * vec3(1.08, 1.0, 0.9) + 0.01, ${f(p.fade)} * paint * (1.0 - brass) * (0.4 + 0.6 * wB.r));
    // brass tarnishes brown
    c = mix(c, c * vec3(0.5, 0.47, 0.36) + vec3(0.006, 0.007, 0.003), brass * (0.5 + 0.4 * wB.g));
    // chips through the paint to the dark undercoat
    float chip = clamp(smoothstep(${f(p.chip)}, ${f(p.chip + 0.05)}, wF.a) * paint * (0.4 + wB.g), 0.0, 1.0);
    c = mix(c, vec3(0.045, 0.036, 0.028), chip);
    // rust on the iron
    float rust = smoothstep(0.5, 0.78, wB.r * 0.55 + wF.g * 0.45) * iron * ${f(p.rust)};
    c = mix(c, vec3(0.105, 0.042, 0.018) * (0.7 + 0.6 * wF.g), rust);
    // grime: a blotched film, streaks down the upright faces, road dust from below
    float streak = smoothstep(0.5, 0.88, wB.b) * side;
    float grime = clamp(${f(p.grime)} * (0.35 + 0.65 * wB.r) * (0.6 + 0.4 * wF.g) + ${f(p.streak)} * streak
      + ${p.low ? f(p.low[2]) : '0.0'} * wxLow * (0.7 + 0.3 * wB.r), 0.0, 0.9);
    vec3 dirt = mix(vec3(0.05, 0.042, 0.032), vec3(0.11, 0.092, 0.068), wxLow);
    c = mix(c, dirt * (0.85 + 0.3 * wF.g), grime);
    // soot settles on what faces up
    c = mix(c, vec3(0.022, 0.02, 0.018), ${f(p.soot)} * up * (0.45 + 0.55 * wB.r));
    diffuseColor.rgb = c;
    wxRough = 0.14 * grime + 0.25 * rust + 0.15 * chip;
  }
  #include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + wxRough, 0.0, 1.0);`;
}

const VERT_DECL = '\nvarying vec3 vWxP;\nvarying vec3 vWxN;\n';
/**
 * T-4168 (`seeded`): the wear is tapped in the geometry's own frame, so every instance of one kind
 * wore the same made pattern ("lumber up close still reads as a repeated pattern"). An instanced
 * mesh whose geometry carries a per-instance `aWxSeed` (any number, steady for that car) has its
 * taps moved by it across the tile, so each car wears its own; without the attribute it reads 0.
 * Only across (x, z): road dust keeps to the geometry's height.
 */
const SEED_DECL = '\n#ifdef USE_INSTANCING\nattribute float aWxSeed;\n#endif\n';
const SEED_SHIFT = '\n#ifdef USE_INSTANCING\nvWxP.xz += vec2(fract(aWxSeed * 0.6180340), fract(aWxSeed * 0.7548777 + 0.31)) * 41.0;\n#endif';
const FRAG_DECL = `
uniform sampler2D uWxGrime;
varying vec3 vWxP;
varying vec3 vWxN;
vec2 wxPlane(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return (a.y > a.x && a.y > a.z) ? p.xz : ((a.x > a.z) ? p.zy : p.xy);
}
vec4 wxTap(vec3 p, vec3 n, float k) {
  return texture2D(uWxGrime, wxPlane(p, n) * k);
}
`;

function priorKeyOf(material) {
  if (Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')) return String(material.customProgramCacheKey());
  const hook = material.onBeforeCompile;
  if (typeof hook !== 'function' || hook === THREE.Material.prototype.onBeforeCompile) return '';
  return hook.toString();
}

const patched = new WeakSet();

/**
 * Wear a MeshStandardMaterial by `preset` (a PRESETS name or its object). Chains under any hook the
 * material already has, and keys its program by the preset and that hook. Patch BEFORE a confidence
 * patch, which keys itself over whatever it finds. Returns the material.
 */
export function weather(material, preset = 'goods', { seeded = false } = {}) {
  if (!material || patched.has(material)) return material;
  const p = typeof preset === 'string' ? PRESETS[preset] : preset;
  if (!p) throw Error(`weathering: no preset ${preset}`);
  const name = typeof preset === 'string' ? preset : 'custom';
  patched.add(material);
  const prior = material.onBeforeCompile;
  const priorKey = priorKeyOf(material);
  const uniform = { value: grimeTexture() };
  const hook = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    if (!shader.fragmentShader.includes('#include <roughnessmap_fragment>')) return;
    shader.uniforms.uWxGrime = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + VERT_DECL + (seeded ? SEED_DECL : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxP = transformed;\nvWxN = objectNormal;' + (seeded ? SEED_SHIFT : ''));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + FRAG_DECL)
      .replace('#include <roughnessmap_fragment>', fragmentWear(p));
  };
  material.onBeforeCompile = hook;
  material.customProgramCacheKey = function customProgramCacheKey() {
    return `chicago4d-weather:${name}${seeded ? ':seeded' : ''}${priorKey ? `|over:${priorKey}` : ''}`;
  };
  material.userData.weathering = name;
  material.needsUpdate = true;
  return material;
}

/**
 * A spoked wheel, axle along x, centred at the origin: radius r, tread width w, `spokes` spokes,
 * `seg` sides to the rim, `hubSides` to the hub. Non-indexed, with normals and a blank uv (so it merges with three's primitives): 8 seg + 8 spokes +
 * 4 hubSides triangles.
 */
export function spokedWheelGeometry(r, w, { spokes = 8, seg = 12, rim = 0.13, hub = 0.22, hubSides = 8 } = {}) {
  const pos = [], nrm = [];
  const ri = r * (1 - rim), rh = r * hub, hw = w / 2;
  // wound to face its normal whichever order the corners came in (front faces are counter-clockwise)
  // `vn` (optional): each corner's own normal, so a round face shades round (the 1871 smooth sweep,
  // 2026-12-20: the tread, the rim's inner face and the hub were flat facets that read as a polygon)
  const tri = (a, b, c, n, vn = null) => {
    const g = normalOf(a, b, c);
    let v = vn;
    if (n && g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) { [b, c] = [c, b]; if (v) v = [v[0], v[2], v[1]]; }
    pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) nrm.push(...(v ? v[k] : n ?? g));
  };
  const quad = (a, b, c, d, n, vn = null) => { tri(a, b, c, n, vn && [vn[0], vn[1], vn[2]]); tri(a, c, d, n, vn && [vn[0], vn[2], vn[3]]); };
  const P = (x, rad, t) => [x, Math.cos(t) * rad, Math.sin(t) * rad];
  const R = (t, s = 1) => [0, s * Math.cos(t), s * Math.sin(t)];   // the radial normal at t (s -1: inward)
  for (let k = 0; k < seg; k++) {
    const t0 = (k / seg) * Math.PI * 2, t1 = ((k + 1) / seg) * Math.PI * 2, tm = (t0 + t1) / 2;
    const out = [0, Math.cos(tm), Math.sin(tm)], inn = [0, -Math.cos(tm), -Math.sin(tm)];
    quad(P(-hw, r, t0), P(-hw, r, t1), P(hw, r, t1), P(hw, r, t0), out, [R(t0), R(t1), R(t1), R(t0)]);                  // the tread
    quad(P(-hw, ri, t0), P(hw, ri, t0), P(hw, ri, t1), P(-hw, ri, t1), inn, [R(t0, -1), R(t0, -1), R(t1, -1), R(t1, -1)]);   // the rim's inner face
    quad(P(hw, ri, t0), P(hw, r, t0), P(hw, r, t1), P(hw, ri, t1), [1, 0, 0]);      // the rim's faces
    quad(P(-hw, ri, t0), P(-hw, ri, t1), P(-hw, r, t1), P(-hw, r, t0), [-1, 0, 0]);
  }
  const hs = hubSides, hx = hw * 1.25;
  for (let k = 0; k < hs; k++) {
    const t0 = (k / hs) * Math.PI * 2, t1 = ((k + 1) / hs) * Math.PI * 2, tm = (t0 + t1) / 2;
    quad(P(-hx, rh, t0), P(-hx, rh, t1), P(hx, rh, t1), P(hx, rh, t0), [0, Math.cos(tm), Math.sin(tm)], [R(t0), R(t1), R(t1), R(t0)]);
    tri(P(hx, 0, 0), P(hx, rh, t0), P(hx, rh, t1), [1, 0, 0]);
    tri(P(-hx, 0, 0), P(-hx, rh, t1), P(-hx, rh, t0), [-1, 0, 0]);
  }
  // the spokes: a slim four-sided bar each, from the hub into the rim
  const sw = Math.max(0.012, r * 0.07), sd = Math.min(w * 0.55, Math.max(0.02, r * 0.09));
  for (let k = 0; k < spokes; k++) {
    const t = (k / spokes) * Math.PI * 2 + Math.PI / spokes;
    const ax = [0, Math.cos(t), Math.sin(t)], ac = [0, -Math.sin(t), Math.cos(t)];
    const at = (x, rad, c) => [x, ax[1] * rad + ac[1] * c, ax[2] * rad + ac[2] * c];
    const a = rh * 0.9, b = ri + 0.005;
    quad(at(sd / 2, a, -sw / 2), at(sd / 2, b, -sw / 2), at(sd / 2, b, sw / 2), at(sd / 2, a, sw / 2), [1, 0, 0]);
    quad(at(-sd / 2, a, sw / 2), at(-sd / 2, b, sw / 2), at(-sd / 2, b, -sw / 2), at(-sd / 2, a, -sw / 2), [-1, 0, 0]);
    quad(at(-sd / 2, a, sw / 2), at(sd / 2, a, sw / 2), at(sd / 2, b, sw / 2), at(-sd / 2, b, sw / 2), ac);
    quad(at(sd / 2, a, -sw / 2), at(-sd / 2, a, -sw / 2), at(-sd / 2, b, -sw / 2), at(sd / 2, b, -sw / 2), [0, -ac[1], -ac[2]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));   // merges beside primitives
  return g;
}

function normalOf(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
