/**
 * T-4451. Real material grain for 1933's ground, city and vehicles: the
 * asphalt and concrete underfoot, the granite blocks of the car tracks, the
 * crushed stone of the parking fields, the brick of the walk edging, the
 * boards of the back-yard fences, and the enamel, rubber, nickel, glass and
 * cloth of the cars.
 *
 * One procedural texture array, made here at load (no image file): ten
 * layers, 256 px on Full and Balanced, 128 px on Light. R is a gain about the
 * surface's own colour (0.5 = unchanged), G and B the two slopes of its
 * relief, A its roughness. Every layer's mean gain is one, so a far surface
 * keeps the colour its builder gave it and only gains grain close up.
 *
 * Two projections. `ground` maps world east and south in metres onto flat
 * surfaces, with a second rotated sample blended by a slow field so the tile
 * never repeats in lines, a broad change of tone, and on asphalt and concrete
 * repairs and stains, the cement's tooled joints and the asphalt's hairlines. `object` maps a moving body's own metres along
 * its strongest axis, so the grain rides with the car.
 *
 * The aggregate sizes, joint widths and wear are visual estimates of the
 * period's materials, not measurements (docs/LIBERTIES.md, T-4451).
 */
import * as THREE from 'three';

export const ASPHALT = 0, CONCRETE = 1, SETTS = 2, GRAVEL = 3, CLAY = 4,
  RUBBER = 5, ENAMEL = 6, METAL = 7, FABRIC = 8, BOARDS = 9;
/** Not a layer: an `object` surface code for glazing (smooth, no grain). */
export const GLASS = 20;
/** Not a layer: an `object` surface code that leaves the surface as it was. */
export const PLAIN = -1;
// The length of one tile in metres, per layer.
const METRES = [1.25, 1.6, 1.2, 1.5, .9, .32, 1.1, .7, .2, .84];
const LAYERS = METRES.length;

const clamp = (t) => Math.min(1, Math.max(0, t));
const byte = (v) => Math.round(255 * clamp(v));

function makeSurfaces(px) {
  const N = px * px;
  let seed = 19330527;
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  // Periodic smooth value noise in -.5 .. .5, nx by ny cells across the tile.
  function field(nx, ny = nx) {
    const cells = Float32Array.from({ length: nx * ny }, () => rnd() - .5);
    const out = new Float32Array(N);
    for (let y = 0; y < px; y++) {
      const v = y * ny / px, j = Math.floor(v), ty = v - j, sy = ty * ty * (3 - 2 * ty);
      const a = j * nx, b = (j + 1) % ny * nx;
      for (let x = 0; x < px; x++) {
        const u = x * nx / px, i = Math.floor(u), tx = u - i, sx = tx * tx * (3 - 2 * tx), k = (i + 1) % nx;
        const top = cells[a + i] + (cells[a + k] - cells[a + i]) * sx;
        const bot = cells[b + i] + (cells[b + k] - cells[b + i]) * sx;
        out[y * px + x] = top + (bot - top) * sy;
      }
    }
    return out;
  }
  const white = () => Float32Array.from({ length: N }, () => rnd() - .5);
  // Angular stones splatted into a height and a tone map, wrapping at the tile's edges.
  // Sizes in pixels; `p` is the superellipse power (2 round, lower is more angular).
  function stones(count, rmin, rmax, tone, { p = [1.6, 2.6], lift = [.5, 1], into = null } = {}) {
    const H = into?.H ?? new Float32Array(N).fill(-1), T = into?.T ?? new Float32Array(N);
    for (let s = 0; s < count; s++) {
      const cx = rnd() * px, cy = rnd() * px, r1 = rmin + (rmax - rmin) * rnd() ** 1.6;
      const r2 = r1 * (.55 + .45 * rnd()), a = Math.PI * rnd(), c = Math.cos(a), si = Math.sin(a);
      const pw = p[0] + (p[1] - p[0]) * rnd(), top = lift[0] + (lift[1] - lift[0]) * rnd(), t = tone(rnd);
      const R = Math.ceil(r1) + 1;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
        const ux = x + .5 - cx, uy = y + .5 - cy;
        const u = (ux * c + uy * si) / r1, v = (uy * c - ux * si) / r2;
        const d = Math.abs(u) ** pw + Math.abs(v) ** pw;
        if (d >= 1) continue;
        const h = top * Math.sqrt(1 - d);
        const k = ((y % px + px) % px) * px + (x % px + px) % px;
        if (h > H[k]) { H[k] = h; T[k] = t; }
      }
    }
    return { H, T };
  }

  const data = new Uint8Array(N * 4 * LAYERS);
  const relief = new Float32Array(N);
  function paint(layer, slope, finish) {
    let o = layer * N * 4, sum = 0;
    const gain = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const [g, h, r] = finish(i, i % px, Math.floor(i / px));
      gain[i] = g; sum += g; relief[i] = h;
      data[o + 3] = byte(r);
      o += 4;
    }
    // Normalise the mean gain to one: the builder's colour stays the far colour.
    const mean = sum / N;
    o = layer * N * 4;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const i = y * px + x;
      const dx = relief[y * px + (x + px - 1) % px] - relief[y * px + (x + 1) % px];
      const dy = relief[((y + px - 1) % px) * px + x] - relief[((y + 1) % px) * px + x];
      data[o] = byte(gain[i] / mean * .5);
      data[o + 1] = byte(.5 + slope * dx);
      data[o + 2] = byte(.5 + slope * dy);
      o += 4;
    }
  }
  const k = px / 256; // sizes below are written for the 256 px tile
  const cloud = field(3), coarse = field(8), medium = field(24), fine = field(64), grit = white();

  // Asphalt worn to its aggregate: pale limestone and darker trap chips in a
  // black matrix of fines, with open pores. The chips stand proud a little.
  {
    const s = stones(1300 * k * k, .9 * k, 2.9 * k, (r) => r() < .25 ? .62 + .18 * r() : 1.08 + .42 * r(),
      { p: [1.5, 2.4], lift: [.35, .9] });
    stones(260 * k * k, .5 * k, 1.1 * k, () => .38, { p: [2, 2], lift: [-.2, -.05], into: s });
    paint(ASPHALT, .55, (i) => {
      const fines = .8 + .07 * medium[i] + .05 * fine[i] + .07 * grit[i] + .06 * coarse[i];
      const on = s.H[i] > 0 ? 1 : s.H[i] > -1 ? .65 : 0;
      const g = on ? fines + (s.T[i] * (1 + .1 * grit[i]) - fines) * on : fines;
      const h = s.H[i] > -1 ? s.H[i] : .08 * medium[i] + .05 * grit[i];
      return [g, h, s.H[i] > .1 ? .66 + .06 * grit[i] : .9 + .05 * grit[i]];
    });
  }
  // Portland cement: sand grain, a little coarse aggregate showing through,
  // bug holes, and the faint sweep of a broom across the slab.
  {
    const sweep = field(48, 5);
    const s = stones(800 * k * k, .5 * k, 1.6 * k, (r) => r() < .3 ? .8 + .1 * r() : 1.08 + .22 * r(), { p: [1.8, 2.6], lift: [.15, .35] });
    stones(170 * k * k, .5 * k, 1.4 * k, () => .5, { p: [2, 2], lift: [-.6, -.2], into: s });
    paint(CONCRETE, .45, (i) => {
      const base = .97 + .07 * coarse[i] + .07 * medium[i] + .11 * grit[i] + .045 * sweep[i] + .04 * fine[i];
      const g = s.H[i] > -1 ? s.T[i] * (1 + .05 * grit[i]) : base;
      const h = s.H[i] > -1 ? s.H[i] : .05 * grit[i] + .1 * sweep[i] + .04 * fine[i];
      return [g, h, .88 + .05 * grit[i] - (s.H[i] > 0 ? .04 : 0)];
    });
  }
  // Granite block paving between and beside the car rails: 300 by 150 mm
  // blocks in staggered courses on sand, their tops worn round.
  {
    const cols = 4, rows = 8, bw = px / cols, bh = px / rows, joint = 2.6 * k;
    const tones = Float32Array.from({ length: cols * rows * 2 }, () => .7 + .5 * rnd() ** 1.3);
    const shift = Float32Array.from({ length: rows }, () => (rnd() - .5) * .3 * bw);
    const mica = stones(900 * k * k, .4 * k, 1.1 * k, (r) => r() < .5 ? .55 : 1.35, { p: [2, 2], lift: [.02, .05] });
    paint(SETTS, .6, (i, x, y) => {
      const row = Math.floor(y / bh), ox = (row % 2) * bw / 2 + shift[row];
      const xx = ((x - ox) % px + px) % px, col = Math.floor(xx / bw);
      const ex = Math.min(xx - col * bw, (col + 1) * bw - xx), ey = Math.min(y - row * bh, (row + 1) * bh - y);
      const edge = Math.min(ex, ey);
      const inJoint = edge < joint;
      const dome = 1 - Math.max(0, 1 - (edge - joint) / (6 * k)) ** 2;
      const t = tones[row * cols * 2 + col];
      const speck = mica.H[i] > -1 ? mica.T[i] : 1;
      if (inJoint) return [.42 + .08 * grit[i], -.4 + .05 * grit[i], .97];
      return [t * (1 + .16 * grit[i] + .08 * fine[i] + .08 * medium[i]) * speck, .6 * dome + .05 * grit[i] + .05 * fine[i], .74 + .1 * (1 - dome)];
    });
  }
  // Crushed limestone, rolled: dense angular stones in their own dust.
  {
    const s = stones(2600 * k * k, 1 * k, 3.2 * k, (r) => .7 + .65 * r(), { p: [1.3, 2.2], lift: [.4, 1] });
    paint(GRAVEL, .5, (i) => {
      const dust = .9 + .06 * medium[i] + .07 * grit[i] + .05 * coarse[i];
      const on = s.H[i] > -1;
      return [on ? s.T[i] * (1 + .08 * grit[i]) : dust * .82, on ? s.H[i] : -.1 + .05 * grit[i], .94];
    });
  }
  // The face of a paving brick: sanded, with kiln flashing and iron spots.
  {
    const spots = stones(220 * k * k, .5 * k, 1.3 * k, (r) => .55 + .2 * r(), { p: [2, 2], lift: [-.1, .05] });
    paint(CLAY, .28, (i) => {
      const g = (.96 + .09 * cloud[i] + .07 * medium[i] + .07 * grit[i] + .04 * fine[i]) * (spots.H[i] > -1 ? spots.T[i] : 1);
      return [g, .3 * medium[i] + .12 * grit[i] + .2 * fine[i], .86 + .06 * grit[i]];
    });
  }
  // Tyre rubber: a fine, dull grain and the moulding's faint marks.
  paint(RUBBER, .16, (i) => [1 + .05 * fine[i] + .05 * grit[i], .4 * fine[i] + .1 * grit[i], .9 + .05 * grit[i]]);
  // Lacquer and enamel: orange peel in the coat, a little dust, a deep polish.
  {
    const peel = field(40);
    paint(ENAMEL, .11, (i) => [1 + .012 * medium[i] + .01 * grit[i], .6 * peel[i] + .15 * medium[i],
      .2 + .07 * coarse[i] + .04 * cloud[i] + .02 * grit[i]]);
  }
  // Nickel and chrome plate: fine polishing lines, a few duller patches.
  {
    const lines = field(5, 128 * k);
    paint(METAL, .05, (i) => [1 + .05 * lines[i] + .02 * grit[i], .5 * lines[i], .3 + .12 * coarse[i] + .05 * lines[i]]);
  }
  // Woven cloth (upholstery, tops and awnings): a plain weave and its nap.
  paint(FABRIC, .2, (i, x, y) => {
    const w = Math.sin(2 * Math.PI * x / (4 * k)) * Math.sin(2 * Math.PI * y / (4 * k));
    return [1 + .07 * w + .05 * grit[i] + .04 * medium[i], .5 * w + .1 * grit[i], .96];
  });
  // Weathered boards on end, six to the tile: a tone each, the grain running
  // up the board with a knot or two, and a dark gap between boards.
  {
    const along = field(64, 3), streak = field(24, 2), boards = 6, bw = px / boards;
    const tone = Float32Array.from({ length: boards }, () => .82 + .3 * rnd());
    const knots = stones(14 * k * k, 1.5 * k, 3.5 * k, () => .62, { p: [2, 2], lift: [.2, .4] });
    paint(BOARDS, .3, (i, x) => {
      const b = Math.floor(x / bw), e = Math.min(x - b * bw, (b + 1) * bw - x);
      if (e < 1.2 * k) return [.42, -.5, .96];
      const g = tone[b] * (1 + .16 * along[i] + .08 * streak[i] + .05 * grit[i]) * (knots.H[i] > -1 ? knots.T[i] : 1);
      return [g, .5 * along[i] + .1 * grit[i] - (e < 2.5 * k ? .15 : 0), .9];
    });
  }
  return data;
}

let shared = null;
function surfaces(light) {
  const px = light ? 128 : 256;
  if (shared?.px === px) return shared.uniform;
  if (shared) return shared.uniform; // one size per session: the first tier asked wins
  const texture = new THREE.DataArrayTexture(makeSurfaces(px), px, px, LAYERS);
  texture.name = '1933 ground and vehicle surfaces';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = light ? 2 : 8;
  texture.needsUpdate = true;
  shared = { px, uniform: { value: texture } };
  return shared.uniform;
}
/** Bytes of GPU memory the shared texture takes, mips included (for the report). */
export function surfaceBytes1933(light) {
  const px = light ? 128 : 256;
  return Math.round(px * px * 4 * LAYERS * 4 / 3);
}

/**
 * Per-vertex surface codes for an `object` finish from the builder's own
 * vertex colours: `table` maps an sRGB hex to a layer (or GLASS / PLAIN);
 * every other colour takes `fallback`. Stored as code + 2 so the attribute's
 * zero means "not given" and the material's own layer applies.
 */
export function surfaceCodes(geometry, table, fallback = ENAMEL) {
  const color = geometry.getAttribute('color');
  const n = geometry.getAttribute('position').count;
  const codes = new Float32Array(n).fill(fallback + 2);
  if (color) {
    const c = new THREE.Color();
    const keys = [...table].map(([hex, code]) => { c.setHex(hex); return [c.r, c.g, c.b, code]; });
    const a = color.array, size = color.itemSize;
    for (let i = 0; i < n; i++) {
      const r = a[i * size], g = a[i * size + 1], b = a[i * size + 2];
      for (const [kr, kg, kb, code] of keys) {
        if (Math.abs(r - kr) + Math.abs(g - kg) + Math.abs(b - kb) < 2e-3) { codes[i] = code + 2; break; }
      }
    }
  }
  geometry.setAttribute('aSurface33', new THREE.BufferAttribute(codes, 1));
  return geometry;
}

const glsl = String.raw;
const vertexHead = glsl`
varying vec2 vS33P;
varying float vS33L;
varying vec3 vS33T;
varying vec3 vS33B;
#ifdef S33_CODES
  attribute float aSurface33;
#endif
`;
const vertexBody = glsl`
  vS33L = float(S33_LAYER);
  #ifdef S33_CODES
    if (aSurface33 > .5) vS33L = aSurface33 - 2.;
  #endif
  #if defined(S33_UV)
    vS33P = uv;
    vS33T = vS33B = vec3(0.);
  #elif defined(S33_GROUND)
    vec4 s33World = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      s33World = instanceMatrix * s33World;
    #endif
    s33World = modelMatrix * s33World;
    vS33P = s33World.xz;
    vS33T = normalize((viewMatrix * vec4(1., 0., 0., 0.)).xyz);
    vS33B = normalize((viewMatrix * vec4(0., 0., 1., 0.)).xyz);
  #else
    vec3 s33Pos = position;
    mat3 s33Frame = mat3(1.);
    #ifdef USE_INSTANCING
      s33Frame = mat3(instanceMatrix);
      s33Pos *= vec3(length(s33Frame[0]), length(s33Frame[1]), length(s33Frame[2]));
    #endif
    vec3 s33N = abs(normal);
    vec3 s33T = vec3(1., 0., 0.), s33B = vec3(0., 0., 1.);
    if (s33N.y >= max(s33N.x, s33N.z)) vS33P = s33Pos.xz;
    else if (s33N.x >= s33N.z) { vS33P = s33Pos.zy; s33T = vec3(0., 0., 1.); s33B = vec3(0., 1., 0.); }
    else { vS33P = s33Pos.xy; s33B = vec3(0., 1., 0.); }
    vS33T = normalize(normalMatrix * (s33Frame * s33T));
    vS33B = normalize(normalMatrix * (s33Frame * s33B));
  #endif
`;
const fragmentHead = glsl`
precision highp sampler2DArray;
uniform sampler2DArray uS33;
varying vec2 vS33P;
varying float vS33L;
varying vec3 vS33T;
varying vec3 vS33B;
const float s33Metres[${LAYERS}] = float[${LAYERS}](${METRES.map((m) => m.toFixed(3)).join(',')});
float s33Hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float s33Noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(s33Hash(i), s33Hash(i + vec2(1., 0.)), f.x),
             mix(s33Hash(i + vec2(0., 1.)), s33Hash(i + 1.), f.x), f.y);
}
`;
// Sample the layer and lay the wear over it. Sets s33Tex (gain, slopes,
// roughness) and s33Tone, used by the normal and roughness steps below.
const fragmentColour = glsl`
  vec4 s33Tex = vec4(.5, .5, .5, -1.);
  float s33Tone = 1., s33Layer = floor(vS33L + .5), s33Oil = 0.;
  bool s33On = s33Layer >= 0. && s33Layer < ${LAYERS}.;
  if (s33On) {
    vec2 s33Uv = vS33P / s33Metres[int(s33Layer)];
    s33Tex = texture(uS33, vec3(s33Uv, s33Layer));
    #if (defined(S33_GROUND) || defined(S33_UV)) && !defined(S33_LIGHT)
      // A second, rotated and smaller sample, blended in by a slow field,
      // so the tile never lines up across a street or a plaza. Not on the
      // coursed blocks, whose joints must stay straight.
      if (abs(s33Layer - ${SETTS}.) > .5) {
      vec4 s33Two = texture(uS33, vec3(mat2(.8, .6, -.6, .8) * s33Uv * 1.37 + vec2(.31, .67), s33Layer));
      s33Two.gb = .5 + mat2(.8, -.6, .6, .8) * (s33Two.gb - .5);
      s33Tex = mix(s33Tex, s33Two, smoothstep(.2, .8, s33Noise(vS33P * .29)));
      }
    #endif
    #if defined(S33_GROUND) || defined(S33_UV)
      vec2 s33W = vS33P;
      // A broad change of tone over tens of metres, and a closer one.
      s33Tone = 1. + S33_BROAD * (s33Noise(s33W * .043) - .5) + .6 * S33_BROAD * (s33Noise(s33W * .21 + 7.) - .5);
      #ifdef S33_WEAR
        // Repairs: a cut-in patch in about one cell in six, a fresher or
        // older mix, its edge sealed with a darker line. Not in cement
        // (T-4571): its flags carry the change of tone.
        vec2 s33Cell = floor(s33W / 8.5), s33In = s33W - s33Cell * 8.5;
        float s33Pick = s33Hash(s33Cell + 17.);
        if (s33Pick > .83 && abs(s33Layer - ${CONCRETE}.) > .5) {
          vec2 lo = .6 + 3. * vec2(s33Hash(s33Cell + 3.1), s33Hash(s33Cell + 5.7));
          vec2 hi = lo + 1.4 + 3.2 * vec2(s33Hash(s33Cell + 7.3), s33Hash(s33Cell + 9.9));
          vec2 e2 = min(s33In - lo, hi - s33In);
          float e = min(e2.x, e2.y), aa = max(fwidth(e), .004);
          float inside = smoothstep(-aa, aa, e);
          float seam = 1. - smoothstep(.012, .012 + 2. * aa, abs(e));
          s33Tone *= mix(1., s33Pick > .92 ? .8 : 1.13, inside) * (1. - S33_SEAM * seam);
        }
        // T-4571. Cement is laid in flags and asphalt in sheets; neither
        // carries long wandering lines. Cement: a tooled joint every 2 m one
        // way and 4 m the other (the module of the walks' own relief map),
        // each flag a slightly different pour, on every tier. Asphalt: in
        // some stretches only, the short straight hairlines of block
        // cracking, gone in the distance before they could shimmer.
        float s33Px = max(length(fwidth(s33W)), 1e-4);
        if (abs(s33Layer - ${CONCRETE}.) < .5) {
          // T-4851. The walks already carry their own bond, including
          // their change of tone at the same joints (fair-walks.js).
          #ifndef FAIR_TOOLED_CEMENT
          vec2 s33Flag = vec2(s33W.x * .5, -s33W.y * .25);
          vec2 s33Edge = (.5 - abs(fract(s33Flag) - .5)) * vec2(2., 4.);
          vec2 s33Cut = 1. - smoothstep(vec2(.006), vec2(.006 + s33Px), s33Edge);
          s33Tone *= (1. + .07 * (s33Hash(floor(s33Flag) + 41.) - .5))
            * (1. - S33_CRACK * max(s33Cut.x, s33Cut.y) * min(1., .022 / s33Px));
          #endif
        }
        #ifndef S33_LIGHT
        else {
          float s33Stretch = smoothstep(.56, .76, s33Noise(s33W * .061 + 11.)) * (1. - smoothstep(.05, .14, s33Px));
          if (s33Stretch > 0.) {
            vec2 s33G = s33W / 3.4, s33Gi = floor(s33G), s33Gf = fract(s33G);
            float s33F1 = 9., s33F2 = 9.;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 o = vec2(float(i), float(j)), c = s33Gi + o;
              vec2 r = o + .5 + .76 * (vec2(s33Hash(c + 3.7), s33Hash(c + 9.2)) - .5) - s33Gf;
              float d = dot(r, r);
              if (d < s33F1) { s33F2 = s33F1; s33F1 = d; } else if (d < s33F2) s33F2 = d;
            }
            float s33Gap = (sqrt(s33F2) - sqrt(s33F1)) * 3.4;
            float s33Crack = (1. - smoothstep(.007, .007 + 1.5 * s33Px, s33Gap)) * min(1., .02 / s33Px);
            // Only part of each block's edge has opened.
            s33Crack *= smoothstep(.4, .6, s33Noise(s33W * .9 + 23.));
            s33Tone *= 1. - .8 * S33_CRACK * s33Crack * s33Stretch;
          }
        }
        #endif
        // Drips and damp: darker, smoother blots.
        s33Oil = smoothstep(.6, .84, s33Noise(s33W * .55 + 9.)) * smoothstep(.45, .7, s33Noise(s33W * .11 + 2.));
        s33Tone *= 1. - S33_OIL * s33Oil;
      #endif
    #endif
    diffuseColor.rgb *= mix(1., 2. * s33Tex.r, S33_STRENGTH) * s33Tone;
  }
  #ifdef S33_CODES
    // Glazing: a touch darker and cooler, so the sky's reflection reads in it.
    if (abs(s33Layer - ${GLASS}.) < .5) diffuseColor.rgb *= vec3(.8, .86, .9);
  #endif
`;
const fragmentNormal = glsl`
  #ifndef S33_LIGHT
    if (s33On) {
      vec2 s33Slope = (s33Tex.gb * 2. - 1.) * S33_RELIEF;
      vec3 s33Ta = vS33T, s33Ba = vS33B;
      #ifdef S33_UV
        // The surface's own frame from screen derivatives of its metres.
        vec3 s33D1 = dFdx(-vViewPosition), s33D2 = dFdy(-vViewPosition);
        vec2 s33U1 = dFdx(vS33P), s33U2 = dFdy(vS33P);
        vec3 s33P2 = cross(s33D2, normal), s33P1 = cross(normal, s33D1);
        s33Ta = s33P2 * s33U1.x + s33P1 * s33U2.x;
        s33Ba = s33P2 * s33U1.y + s33P1 * s33U2.y;
        float s33Inv = inversesqrt(max(max(dot(s33Ta, s33Ta), dot(s33Ba, s33Ba)), 1e-12));
        s33Ta *= s33Inv; s33Ba *= s33Inv;
      #endif
      normal = normalize(normal + s33Ta * s33Slope.x + s33Ba * s33Slope.y);
    }
  #endif
`;
const fragmentRough = glsl`
  if (s33On) roughnessFactor = clamp(mix(roughnessFactor, s33Tex.a, S33_ROUGH) - .25 * s33Oil, .04, 1.);
  #ifdef S33_CODES
    if (abs(s33Layer - ${METAL}.) < .5) roughnessFactor = s33Tex.a;
    if (abs(s33Layer - ${ENAMEL}.) < .5) roughnessFactor = s33Tex.a;
    if (abs(s33Layer - ${GLASS}.) < .5) roughnessFactor = .12;
  #endif
`;
const fragmentMetal = glsl`
  #ifdef S33_CODES
    if (abs(s33Layer - ${METAL}.) < .5) {
      // Rail heads lie flat under the sky: scuffed bright steel rather than a mirror.
      #if defined(S33_GROUND) || defined(S33_UV)
        metalnessFactor = .45;
      #else
        metalnessFactor = .8;
      #endif
    }
    else if (s33On || abs(s33Layer - ${GLASS}.) < .5) metalnessFactor = 0.;
  #endif
`;

const patched = new WeakSet();
/**
 * Give a material the 1933 surface grain. Call after confidence.patch (it
 * chains whatever onBeforeCompile and program key the material has).
 * @param {THREE.Material} material a MeshStandardMaterial
 * @param {object} o
 * @param {number} [o.layer] the layer (ASPHALT … FABRIC) where no code is given
 * @param {'ground'|'object'|'uv'} [o.project] world plan, the body's own frame, or the geometry's uv in metres
 * @param {boolean} [o.codes] read `aSurface33` (surfaceCodes) per vertex
 * @param {boolean} [o.light] the Light tier: one sample, no relief or hairlines (the cement's joints stay)
 * @param {boolean} [o.wear] repairs, joints or hairlines, and stains (asphalt and concrete)
 * @param {number} [o.strength] how much of the gain to apply, 0..1
 * @param {number} [o.relief] slope scale for the normal
 * @param {number} [o.rough] how far roughness moves to the layer's own, 0..1
 * @param {number} [o.broad] broad change of tone, as a fraction
 * @param {number} [o.crack] [o.oil] [o.seam] how dark the joints or hairlines, stains and patch seams are
 */
export function applySurface1933(material, o = {}) {
  if (!material || patched.has(material)) return material;
  patched.add(material);
  const { layer = ASPHALT, project = 'ground', codes = false, light = false, wear = false,
    strength = 1, relief = 1, rough = .7, broad = .14, crack = .5, oil = .22, seam = .35 } = o;
  const texture = surfaces(light);
  const f = (v) => Number(v).toFixed(4);
  const defines = [
    `#define S33_LAYER ${layer}`, project === 'ground' ? '#define S33_GROUND' : project === 'uv' ? '#define S33_UV' : '',
    codes ? '#define S33_CODES' : '', light ? '#define S33_LIGHT' : '', wear ? '#define S33_WEAR' : '',
    `#define S33_STRENGTH ${f(strength)}`, `#define S33_RELIEF ${f(relief)}`, `#define S33_ROUGH ${f(rough)}`,
    `#define S33_BROAD ${f(broad)}`, `#define S33_CRACK ${f(crack)}`, `#define S33_OIL ${f(oil)}`,
    `#define S33_SEAM ${f(seam)}`, ''].join('\n');
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => priorKey + '|surface-1933-2:' + defines.replace(/#define S33_|\n/g, ' ');
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.uniforms.uS33 = texture;
    shader.vertexShader = defines + vertexHead + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + vertexBody);
    shader.fragmentShader = defines + fragmentHead + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>' + fragmentColour)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + fragmentRough)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + fragmentMetal)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + fragmentNormal);
  };
  material.needsUpdate = true;
  return material;
}

/** The car palettes' trim colours, by surface (approaches-1933 parkedCar, edges, city traffic). */
export const CAR_TRIM = new Map([
  // tyres
  [0x232322, RUBBER], [0x151515, RUBBER],
  // nickel, chrome and the painted wheel discs' hub caps
  [0xbdb8ad, METAL], [0xb9b6ad, METAL],
  // glass
  [0x3a4b55, GLASS], [0x27323a, GLASS],
  // lamps, lenses and the tail lamp's red keep their own finish
  [0xe6e2d2, PLAIN], [0x8e2b22, PLAIN], [0xf2e4bd, PLAIN],
  // T-4572's interiors: mohair seats and headlining, a plain dash and wheel
  [0x5c4a3a, FABRIC], [0x4a3426, PLAIN],
]);
