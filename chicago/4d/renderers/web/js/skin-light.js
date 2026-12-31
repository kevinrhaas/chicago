// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Light into skin and the skin's pores (T-3553; Kevin, 2026-12-24:
 * "take a look at [Humanoit] and see what we can incorporate to make people photographic
 * perfect", and his pick of its skin pass).
 *
 * Two pieces ported from Humanoit (github.com/azakhary/humanoit, MIT License, Copyright (c)
 * 2026 Avetis Zakharyan and Humanoit contributors; notice in assets/LICENSES.md, liberty
 * L-skin-pass-3553 in docs/LIBERTIES.md):
 *
 *  - DIFFUSION (its src/skin/diffusion.js): light that goes into skin comes out a little way
 *    off, reddest farthest. Integrated once over d'Eon and Luebke's six-Gaussian skin profile
 *    (GPU Gems 3, ch. 14) for each angle to the light and each curvature of the surface, it is a
 *    small table (129 x 65, half floats, 67 KB) that the skin's direct light reads: a nose or an
 *    ear, tightly curved, glows red at the shadow's edge; a cheek barely does. It takes the
 *    place of human-skin.js's old single warm wrap.
 *  - PORES (its scripts/skin/micro.mjs, ported as tools/skin_pores.mjs): one seamless tile of
 *    skin micro-relief, 25.6 mm square at 50 micrometres a texel, laid three ways in the bind
 *    pose. Its mip levels fade the pores out with distance; it is fetched once, half a megabyte,
 *    and no fetch is made for a fragment too far off to show it.
 *  Its third skin piece, a melanin and haemoglobin law for complexion (src/skin/spectrum.js), was
 *  tried on 2026-12-24 and left out: its chroma compression turned the deeper complexions
 *  khaki, further from the Monk Skin Tone Scale's hues than the tints human-looks.js already
 *  draws.
 *
 * Both are reconstructed rendering choices: no likeness of anyone's skin is claimed.
 */
import * as THREE from 'three';

/** Diffusion: d'Eon et al., six radial Gaussians (sigma mm; red, green, blue weights). */
export const DIFFUSION = Object.freeze({
  profile: Object.freeze([[0.080, 0.233, 0.455, 0.649], [0.220, 0.100, 0.336, 0.344], [0.432, 0.118, 0.198, 0],
    [0.753, 0.113, 0.007, 0.007], [1.411, 0.358, 0.004, 0], [2.722, 0.078, 0, 0]]),
  width: 129, height: 65, max_curvature: 1.5,
  // How much of each channel's direct light takes the diffused response (Humanoit's 0.78 scatter
  // times its 1.4/0.83/0.62 channel bound), and the spread per channel. Humanoit's default is 1;
  // ours is 3 (a liberty, L-skin-pass-3553) because our people's meshes are coarser than a scan
  // and their normals smoothed, so the curvature they bake reads a face flatter than it is and
  // the warm band at the shadow's edge went thin (2026-12-24 close-ups, spreads 1, 3 and 6).
  blend: Object.freeze([0.78, 0.6474, 0.4836]), spread: Object.freeze([3, 3, 3]),
});

/**
 * H11 (T-4297) calibration: how skin's surface and its thin parts answer the scenes' lights.
 *
 *  - SURFACE. Skin's specular is one dielectric lobe of index about 1.4, so F0 = 0.028 (the
 *    Fresnel GPU Gems 3 ch. 14 uses), not three's 0.04 for every standard material; and its
 *    sky reflection is the sky's own (gain 1), while human-skin.js's SKIN.environment (T-3762)
 *    keeps filling the DIFFUSE under hats. Before H11 the skin mirrored the sky 2.1 times over
 *    and its oiliest blotches went to roughness 0.41: a waxy sheen at grazing angles.
 *    `roughness` is the band any skin (not a lip, tooth or paint) may take: the same chapter's
 *    Beckmann m of about 0.3 is a GGX alpha of 0.3, roughness 0.55, the base; oil may take it
 *    down to the floor and pores up to the ceiling.
 *  - BOUNDED (the diffusion table): the profile is integrated around a circle of the given
 *    curvature, which spreads light evenly in ANGLE; over the hemisphere (cosine-weighted
 *    solid angle) that ADDED energy, up to 13% in red where a surface curves tightly, so ears
 *    and noses glowed. Each row is now scaled so that a surface under light from every side
 *    returns exactly what Lambert would: the light moves past the terminator, no more of it.
 *  - TRANSMISSION: light through thin skin lit from behind (an ear's rim, a nostril's wing, a
 *    finger's edge), after Jimenez et al. 2010 ("Real-Time Realistic Skin Translucency"):
 *    T(s) = sum of w exp(-s^2 / v) over the same six Gaussians (v = sigma^2, mm^2), so it is
 *    red, as the diffusion is. Its thickness s is not a map (no texture, no new attribute):
 *    a surface curving at k per mm is read as `radius_mm / k` thick (a cylinder's radius), k
 *    the same spread curvature the diffusion reads. A cheek or a jaw (k under 0.1) passes
 *    nothing; an ear's rim does. It rides the light's shadowed colour, so it never shines
 *    through a head the shadow map darkens. `wrap` is Jimenez's 0.3 past the terminator.
 *  All three extend liberty L-skin-pass-3553: reconstructed rendering choices, no likeness claimed.
 */
export const SURFACE = Object.freeze({ f0: 0.028, sky_gloss: 1, roughness: Object.freeze([0.45, 0.55, 0.7]) });
export const TRANSMISSION = Object.freeze({ radius_mm: 1, wrap: 0.3, max_mm: 100 });

/** Light through `s` mm of skin, per channel (Jimenez et al. 2010 over DIFFUSION.profile). */
export function transmittance(s) {
  const out = [0, 0, 0];
  for (const [sigma, ...w] of DIFFUSION.profile) for (let c = 0; c < 3; c++) out[c] += w[c] * Math.exp(-(s * s) / (sigma * sigma));
  return out;
}
/** The thickness a surface curving at `k` per mm (unspread, as the shader's chiSkinK) is read as, per channel. */
export function thicknessAt(k) {
  return DIFFUSION.spread.map(spread => Math.min(TRANSMISSION.max_mm, TRANSMISSION.radius_mm / Math.max(k * spread, 1e-6)));
}

/** The tile tools/skin_pores.mjs writes (its PORES), and where the shader fades it. */
export const PORE_TILE = Object.freeze({ file: 'humans/web/skin/pores.bin', texels: 512, tile_m: 0.0256, um_per_byte: 0.5, zero: 168,
  fade_m: Object.freeze([0.0005, 0.0016]), furrow_um: 20, });

let table = null;
/**
 * The integrated profile, as signed change from Lambert, RGBA half floats (row = curvature).
 * `bounded` (the default, H11): each row and channel scaled so that its response summed over
 * the sphere of light directions (cosine-weighted, which is uniform in the table's cosine
 * axis) equals Lambert's; `bounded: false` is the table as it was before, for comparison.
 */
export function integrateDiffusion({ bounded = true } = {}) {
  const { width, height, profile, max_curvature } = DIFFUSION;
  const data = new Uint16Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    const curvature = max_curvature * (j / (height - 1)) ** 2;
    const samples = [];
    for (const [sigma, r, g, b] of profile) {
      for (let i = -32; i <= 32; i++) {
        const t = i / 8, angle = curvature * sigma * t;
        if (Math.abs(angle) > Math.PI) continue;
        samples.push([Math.cos(angle), Math.sin(angle), Math.exp(-0.5 * t * t), r, g, b]);
      }
    }
    const row = new Float64Array(width * 3);
    for (let i = 0; i < width; i++) {
      const cosine = i * 2 / (width - 1) - 1, sine = Math.sqrt(1 - cosine * cosine);
      let r = 0, g = 0, b = 0, rw = 0, gw = 0, bw = 0;
      for (const [x, y, w, a, c, d] of samples) {
        const irradiance = w * (Math.max(0, x * cosine + y * sine) - Math.max(0, cosine));
        r += irradiance * a; g += irradiance * c; b += irradiance * d;
        rw += w * a; gw += w * c; bw += w * d;
      }
      row[i * 3] = r / rw; row[i * 3 + 1] = g / gw; row[i * 3 + 2] = b / bw;
    }
    for (let c = 0; c < 3; c++) {
      // Trapezoid sums over the cosine axis: the filtered response (as the shader clamps it) and Lambert's.
      let filtered = 0, lambert = 0;
      for (let i = 0; i < width; i++) {
        const cosine = i * 2 / (width - 1) - 1, end = i === 0 || i === width - 1 ? 0.5 : 1;
        filtered += end * Math.max(0, Math.max(0, cosine) + row[i * 3 + c]);
        lambert += end * Math.max(0, cosine);
      }
      const scale = bounded && filtered > 0 ? lambert / filtered : 1;
      for (let i = 0; i < width; i++) {
        const cosine = Math.max(0, i * 2 / (width - 1) - 1);
        data[(j * width + i) * 4 + c] = THREE.DataUtils.toHalfFloat(bounded ? scale * Math.max(0, cosine + row[i * 3 + c]) - cosine : row[i * 3 + c]);
      }
    }
    for (let i = 0; i < width; i++) data[(j * width + i) * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  return data;
}
function diffusionTable() {
  if (table) return table;
  table = new THREE.DataTexture(integrateDiffusion(), DIFFUSION.width, DIFFUSION.height, THREE.RGBAFormat, THREE.HalfFloatType);
  table.magFilter = table.minFilter = THREE.LinearFilter;
  table.wrapS = table.wrapT = THREE.ClampToEdgeWrapping;
  table.generateMipmaps = false;
  table.name = 'skin diffusion (angle x curvature)';
  table.needsUpdate = true;
  return table;
}

// The pores' tile: a flat stand-in (the mean surface, no cavity) until it is fetched.
function flatPores() {
  const t = new THREE.DataTexture(new Uint8Array([PORE_TILE.zero, 0]), 1, 1, THREE.RGFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
}
/** Shared uniform objects: every skin material holds these same two, so one fetch reaches all. */
const lutUniform = { value: null }, poreUniform = { value: null };
/** Take the two textures off the GPU (a human layer let go); the next skin drawn uploads them again. */
export function releaseSkinLight() {
  lutUniform.value?.dispose();
  poreUniform.value?.dispose();
}
// T-4706. Geometry is shared across detail changes. Allocate only on eligible
// Full boots and gate live comparisons, evidence views and headset sessions.
const foldParams = new URLSearchParams(globalThis.location?.search);
const foldsOff = (foldParams.get('skinFolds') ?? foldParams.get('realism')) === '0';
function useFolds(api) {
  return !foldsOff && api?.bootDetail === 'full' && api.device?.ultraEligible && !api.device.touch;
}
const foldUniform = {
  get value() {
    const api = globalThis.__chicago4d;
    return useFolds(api) && (api.detail ?? api.bootDetail) === 'full' &&
      !api.confidence?.enabled && !api.renderer?.xr?.isPresenting ? 1 : 0;
  },
};
export function skinLightUniforms() {
  lutUniform.value ??= diffusionTable();
  poreUniform.value ??= flatPores();
  return { chiSkinLut: lutUniform, chiSkinPores: poreUniform, chiFoldOn: foldUniform };
}

let poreLoad = null;
/** Fetch the pores' tile once, from `assetBase` (the folder `humans/` sits in). Never throws. */
export function loadSkinPores(assetBase, fetchImpl = globalThis.fetch) {
  if (poreLoad || !assetBase || typeof fetchImpl !== 'function') return poreLoad ?? Promise.resolve(false);
  poreLoad = (async () => {
    try {
      const response = await fetchImpl(new URL(PORE_TILE.file, assetBase));
      if (!response.ok) return false;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const n = PORE_TILE.texels;
      if (bytes.length !== n * n * 2) return false;
      const tex = new THREE.DataTexture(bytes, n, n, THREE.RGFormat, THREE.UnsignedByteType);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.name = 'skin pores (height, cavity)';
      tex.needsUpdate = true;
      const old = poreUniform.value;
      poreUniform.value = tex;
      old?.dispose?.();
      return true;
    } catch { return false; }
  })();
  return poreLoad;
}

const g = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
/** Declarations the skin's fragment shader takes (after three's own uniforms). */
export const SKIN_LIGHT_DECLARE = `
uniform sampler2D chiSkinLut;   // light into skin by angle and curvature (skin-light.js)
uniform sampler2D chiSkinPores; // the pores' tile: height, cavity (tools/skin_pores.mjs)
uniform float chiFoldOn;
varying float vChiFold;
varying float vChiCurv;         // the body's own curvature at its vertices, per mm (skinCurvature)
float chiSkinK = 0.0;           // how tightly the surface curves here, per millimetre
vec3 chiSkinProfile( float cosine, vec3 k ) {
  vec3 v = ( sqrt( clamp( k / ${g(DIFFUSION.max_curvature)}, 0.0, 1.0 ) ) * ${g(DIFFUSION.height - 1)} + 0.5 ) / ${g(DIFFUSION.height)};
  float x = ( clamp( cosine, -1.0, 1.0 ) * ${g((DIFFUSION.width - 1) / 2)} + ${g((DIFFUSION.width - 1) / 2 + 0.5)} ) / ${g(DIFFUSION.width)};
  return vec3( texture2D( chiSkinLut, vec2( x, v.r ) ).r, texture2D( chiSkinLut, vec2( x, v.g ) ).g, texture2D( chiSkinLut, vec2( x, v.b ) ).b );
}
// The pores' tile, three ways in the bind pose (p, metres), blended by which way the surface
// faces: its height (metres from the mean surface) and cavity (0..1). Explicit gradients, so it
// may be read inside a branch.
vec2 chiSkinPoreTile( vec3 p, vec3 dx, vec3 dy ) {
  vec3 w = abs( cross( dx, dy ) );
  w /= max( 1e-16, max( w.x, max( w.y, w.z ) ) );
  w *= w; w *= w;
  w /= max( 1e-6, w.x + w.y + w.z );
  float f = 1.0 / ${g(PORE_TILE.tile_m)};
  vec3 u = p * f; dx *= f; dy *= f;
  vec2 a = textureGrad( chiSkinPores, u.zy + 0.321, dx.zy, dy.zy ).rg;
  vec2 b = textureGrad( chiSkinPores, u.xz - 0.084, dx.xz, dy.xz ).rg;
  vec2 c = textureGrad( chiSkinPores, u.xy, dx.xy, dy.xy ).rg;
  vec2 r = a * w.x + b * w.y + c * w.z;
  return vec2( ( r.x * 255.0 - ${g(PORE_TILE.zero)} ) * ${g(PORE_TILE.um_per_byte)} * 1e-6, r.y );
}
`;

/** H11: light through thin skin for a curvature k (per mm, unspread): TRANSMISSION, per channel. */
export const SKIN_TRANSMIT_DECLARE = `
vec3 chiSkinThrough( float k ) {
  vec3 s = min( vec3( ${g(TRANSMISSION.max_mm)} ), ${g(TRANSMISSION.radius_mm)} / max( k * vec3( ${DIFFUSION.spread.map(g).join(', ')} ), vec3( 1e-6 ) ) );
  vec3 s2 = s * s, t = vec3( 0.0 );
${DIFFUSION.profile.map(([sigma, r, gr, b]) => `  t += vec3( ${g(r)}, ${g(gr)}, ${g(b)} ) * exp( - s2 / ${g(+(sigma * sigma).toFixed(6))} );`).join('\n')}
  return t;
}
`;

/** The surface's curvature (per mm), from the body's own (smooth between vertices). */
export const SKIN_CURVATURE = `
  chiSkinK = clamp( vChiCurv, 0.0, ${g(DIFFUSION.max_curvature)} );
  // Leave photographic sheets, face paint, hair and the mouth interior alone.
  // Scale diffuse reflectance only near an actual head. No color shift.
  if ( chiFoldOn > 0.5 && chiLikeMask.w < 0.5 && chiFaceLibGain.w < 1.5 ) {
    vec3 chiQ = ( chiFace * vec4( vChiSkinP, 1.0 ) ).xyz;
    float face = chiFaceLook.z * ( 1.0 - smoothstep( 12.0, 16.0, length( chiQ ) ) );
    float chiNear = 1.0 - smoothstep( 1.2, 3.5, vViewPosition.z );
    float fold = vChiFold * face * chiNear * ( 1.0 - chiSkinPaint ) * ( 1.0 - chiSkinIn ) * ( 1.0 - chiLikeHair );
    diffuseColor.rgb *= 1.0 - fold * 0.54;
    roughnessFactor = min( 1.0, roughnessFactor + fold * 0.09 );
  }`;
/** The vertex shader's part: the attribute skinCurvature writes, handed on. */
export const CURVATURE_VERTEX_DECLARE = 'attribute float chiFold;\nvarying float vChiFold;\nattribute float chiCurv;\nvarying float vChiCurv;\n';
export const CURVATURE_VERTEX = '\n  vChiFold = chiFold;\n  vChiCurv = chiCurv;';

const curvatures = new WeakMap(), hollows = new WeakMap();
/**
 * Each vertex's curvature, per millimetre, in the bind pose (`rest` takes a position to metres,
 * human-skin.js restMatrix): the mean over its edges of the turn of the normal per length, then
 * evened once with its neighbours. Read where the shader can't (screen-space derivatives of a
 * normal are one flat value a triangle). Written once a geometry as `chiCurv`; geometries that
 * share an index (one export's variants) share the numbers.
 */
export function skinCurvature(geometry, rest) {
  if (!geometry?.attributes?.position || !geometry.attributes.normal || geometry.attributes.chiCurv) return geometry?.attributes?.chiCurv ?? null;
  const pos = geometry.attributes.position, nor = geometry.attributes.normal, n = pos.count;
  const key = geometry.index?.array ?? pos.array;
  let k = curvatures.get(key), folds = hollows.get(key);
  const active = useFolds(globalThis.__chicago4d);
  if (!k || k.length !== n || (active && folds?.length !== n)) {
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = new THREE.Vector3();
    const toMetres = new THREE.Matrix3().setFromMatrix4(rest);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(rest); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      v.fromBufferAttribute(nor, i).applyMatrix3(toMetres).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
    }
    const sum = new Float32Array(n), count = new Uint16Array(n);
    // Measured from the actual bind mesh. How much of the immediate sky
    // hemisphere is hidden by the neighbouring edges? Positive only where
    // the adjoining surface rises above the local tangent plane.
    const rise = active ? new Float32Array(n) : null;
    const edge = (a, b) => {
      const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
      // T-4325: both streams above are Float32. The squared differences
      // fit in a JS double even for the largest and smallest finite
      // floats, so neither edge length needs hypot's dynamic rescaling.
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-5) return;   // a seam's twin
      const nx = N[a * 3] - N[b * 3], ny = N[a * 3 + 1] - N[b * 3 + 1], nz = N[a * 3 + 2] - N[b * 3 + 2];
      const turn = Math.sqrt(nx * nx + ny * ny + nz * nz) / (len * 1000);
      if (rise) {
        const a3 = a * 3, b3 = b * 3;
        rise[a] += Math.max(0, -(dx * N[a3] + dy * N[a3 + 1] + dz * N[a3 + 2]) / len - 0.012);
        rise[b] += Math.max(0, (dx * N[b3] + dy * N[b3 + 1] + dz * N[b3 + 2]) / len - 0.012);
      }
      sum[a] += turn; sum[b] += turn; count[a]++; count[b]++;
    };
    const index = geometry.index?.array;
    const tri = index ? index.length / 3 : n / 3;
    for (let t = 0; t < tri; t++) {
      const a = index ? index[t * 3] : t * 3, b = index ? index[t * 3 + 1] : t * 3 + 1, c = index ? index[t * 3 + 2] : t * 3 + 2;
      edge(a, b); edge(b, c); edge(c, a);
    }
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) raw[i] = count[i] ? sum[i] / count[i] : 0;
    // Ignore very shallow slopes and saturate sharp folds. Reuse the
    // first pass's scratch array for the sum over immediate neighbours.
    if (rise) {
      for (let i = 0; i < n; i++) rise[i] = count[i] ? Math.min(1, rise[i] * 6 / count[i]) : 0;
      sum.fill(0);
    }
    // Even once: half its own, half its neighbours' mean.
    const nb = new Float32Array(n), nc = new Uint16Array(n);
    for (let t = 0; t < tri; t++) {
      const a = index ? index[t * 3] : t * 3, b = index ? index[t * 3 + 1] : t * 3 + 1, c = index ? index[t * 3 + 2] : t * 3 + 2;
      nb[a] += raw[b] + raw[c]; nb[b] += raw[a] + raw[c]; nb[c] += raw[a] + raw[b]; nc[a] += 2; nc[b] += 2; nc[c] += 2;
      if (rise) {
        sum[a] += rise[b] + rise[c];
        sum[b] += rise[a] + rise[c];
        sum[c] += rise[a] + rise[b];
      }
    }
    k = new Float32Array(n);
    for (let i = 0; i < n; i++) k[i] = Math.min(DIFFUSION.max_curvature, nc[i] ? 0.5 * raw[i] + 0.5 * nb[i] / nc[i] : raw[i]);
    if (rise) {
      folds = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        if (nc[i]) folds[i] = Math.round(255 * (0.4 * rise[i] + 0.6 * sum[i] / nc[i]));
      }
      hollows.set(key, folds);
    }
    curvatures.set(key, k);
  }
  const attribute = new THREE.BufferAttribute(k, 1);
  geometry.setAttribute('chiCurv', attribute);
  if (active) geometry.setAttribute('chiFold', new THREE.BufferAttribute(folds, 1, true));
  return attribute;
}

/** The diffused response for the skin's direct light: mixed from Lambert on the bumped normal. */
export function diffusedLight(weight) {
  const s = DIFFUSION.spread.map(g).join(', '), b = DIFFUSION.blend.map(g).join(', ');
  return `vec3 filtered = max( vec3( 0.0 ), vec3( max( nS, 0.0 ) ) + chiSkinProfile( nS, chiSkinK * vec3( ${s} ) ) );
  vec3 lit = mix( vec3( saturate( nB ) ), filtered, vec3( ${b} ) * ${weight} );`;
}
