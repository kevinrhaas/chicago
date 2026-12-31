/**
 * T-4174 — ULTRA: THE LIGHT A STRONG COMPUTER CAN AFFORD.
 *
 * Kevin, 2026-12-12, after asking whether the app ray-traces to look hyper-real: "Yes let's
 * do it" to an opt-in Ultra setting for strong computers. The app is WebGL2 on three.js and the
 * browser offers it no hardware ray tracing, so Ultra buys the three screen-space effects real-time
 * engines use to stand in for it, on top of Full and only where a visitor picks it:
 *
 *   - AMBIENT OCCLUSION. The corners, the eaves, the feet of walls and fences and the ground
 *     under a person or a horse take the shade the open sky cannot reach. Read from the frame's
 *     own depth (no second drawing of the town): normals rebuilt from depth, sixteen taps on a
 *     spiral at half size, a depth-aware blur, after the Alchemy/SAO estimator (McGuire et al.,
 *     "The Alchemy Screen-Space Ambient Obscurance Algorithm", HPG 2011). The shade is tinted by
 *     the surface's own colour with the multi-bounce fit of Jimenez et al., "Practical Real-Time
 *     Strategies for Accurate Indirect Occlusion" (2016), so a red brick corner darkens red, as
 *     light bounced off brick does, and not grey.
 *   - REFLECTIONS ON WATER. The banks, hulls, piers and bridges lie in the lake and the river
 *     where the water's own shader can only give back the sky (terrain.js waterMaterial: there is
 *     no reflection probe in this scene). The water marks itself in the frame's alpha (terrain.js
 *     `ULTRA_WATER`, a uniform that is 0 everywhere but here, so no other tier draws a different
 *     pixel), and a ray marched through the depth from each water pixel finds what stands above
 *     it. The ripples break the picture into streaks, and the 1871 river, which Kevin had made
 *     "not a mirror" (T-4145), marks itself at a third of the lake's weight.
 *   - CRISPER SUN SHADOWS. main.js asks world.js for a sun shadow map half as large again at the
 *     same reach (a texel of 7.8 cm in place of 11.7 at Full), so the eave line, the fence picket
 *     and the person's shadow on the walk come out finer.
 *
 * HOW IT IS DRAWN. The town is drawn as it always is, but into a target of the canvas's size
 * (multisampled when the canvas is) that keeps the depth, and the target is flagged as three's
 * XR targets are, so every material is tone mapped and sRGB-encoded into it exactly as onto the
 * canvas: the very programs Full compiled, no second set. Then the occlusion at half size, its
 * blur both ways, and one full-size pass writes the frame to the canvas with the shade and the
 * reflections in it. The sharpen (sharpen.js), a capture and a photo all read the canvas after.
 *
 * NEVER BY ITSELF. Auto never picks Ultra, and it is not offered on a phone, a tablet, a headset,
 * a weak or integrated-graphics computer (the UHD 630 class) or a memory-saving device (`ultraEligible`). It acts only at Full detail, so a crash guard's
 * step down to Balanced (crash-guard.js) takes it off with it, and never in a headset session.
 * It moves no person, horse, carriage or wagon, and no record: it is a way of drawing the town.
 */
import * as THREE from 'three';

/** The numbers, in metres, pixels and fractions of a frame. */
export const ULTRA = Object.freeze({
  /** Occlusion: reach of a tap (m), strength, taps, the bias against self-shade, its fade-out (m). */
  aoRadiusM: 1.4, aoIntensity: 3.2, aoSamples: 16, aoBias: 0.04, aoFadeM: Object.freeze([110, 240]),
  /** How much of the shade reaches the frame (1 = all of it). */
  aoStrength: 0.9,
  /** Reflections: march steps, the farthest a ray looks (m), how strongly the lake gives back. */
  ssrSteps: 72, ssrMaxM: 320, ssrStrength: 0.85,
  /** The weight the 1871 river marks itself with, against the lake's 1 (T-4145: not a mirror). */
  riverWeight: 0.35,
  /** The sun's shadow map at Ultra, against Full's at the same reach. */
  shadowMapScale: 1.5,
});

/** The uniform terrain.js's water material writes its mark with: 1 while Ultra draws, else 0. */
export const ULTRA_WATER = { value: 0 };

/** Whether this device is offered Ultra at all: a computer that is not saving memory. */
export function ultraEligible({ coarse = false, headset = false, lowMem = false, weak = false } = {}) {
  return !coarse && !headset && !lowMem && !weak;
}

/** Ultra in force: `?ultra=1|0` first, then the visitor's stored choice; never by default. */
export function resolveUltra(stored, query = null, eligible = true) {
  if (query === '1') return true;
  if (query === '0') return false;
  return !!eligible && stored === true;
}

/** Whether the frame about to be drawn takes the Ultra passes. */
export function ultraWanted({ on, detail, xr = false }) {
  return !!on && detail === 'full' && !xr;
}

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Shared: a view-space position from the frame's depth, and sRGB in and out.
const COMMON = /* glsl */ `
precision highp float;
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform vec2 uFull;
vec3 viewAt(vec2 uv) {
  float d = texture(tDepth, uv).r;
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
vec3 viewAtPx(ivec2 p) {
  ivec2 hi = ivec2(uFull) - 1;
  p = clamp(p, ivec2(0), hi);
  float d = texelFetch(tDepth, p, 0).r;
  vec2 uv = (vec2(p) + 0.5) / uFull;
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
// The face's normal from depth: of the two neighbours each way, the nearer in depth, so a
// silhouette's edge takes its own face's slope and not the gap behind it.
vec3 normalAtPx(ivec2 p, vec3 c) {
  vec3 l = viewAtPx(p - ivec2(1, 0)), r = viewAtPx(p + ivec2(1, 0));
  vec3 b = viewAtPx(p - ivec2(0, 1)), t = viewAtPx(p + ivec2(0, 1));
  vec3 dx = abs(r.z - c.z) < abs(c.z - l.z) ? r - c : c - l;
  vec3 dy = abs(t.z - c.z) < abs(c.z - b.z) ? t - c : c - b;
  return normalize(cross(dx, dy));
}
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 toSRGB(vec3 c) { c = max(c, vec3(0.0)); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
`;

// Occlusion at half size: R = how much of the sky the point sees (1 = all of it).
const AO_FRAGMENT = /* glsl */ `${COMMON}
uniform vec2 uHalf;
uniform vec3 uSunView;
uniform float uContact;
uniform mat4 uProjection;
// T-4678. Eight short tests toward the sun, as in Filament's directional
// contact shadows. Fade near the edge where the occluder can leave the frame.
// Use the spare green channel of both existing half-size occlusion targets.
float contactVisibility(vec3 P, vec3 n) {
  float lit = max(0.0, dot(n, uSunView));
  float k = uContact * smoothstep(0.08, 0.4, lit) * (1.0 - smoothstep(6.0, 14.0, -P.z));
  if (k <= 0.0) return 1.0;
  for (int i = 1; i <= 8; i++) {
    float t = 0.035 * float(i);
    vec3 q = P + n * 0.012 + uSunView * t;
    vec4 clip = uProjection * vec4(q, 1.0);
    if (clip.w <= 0.0) break;
    vec2 uv = 0.5 + 0.5 * clip.xy / clip.w;
    vec2 edge = min(uv, 1.0 - uv);
    float margin = min(edge.x, edge.y);
    if (margin <= 0.0) break;
    vec3 hit = viewAt(uv);
    float gap = hit.z - q.z;
    if (gap > 0.008 && gap < 0.09 && dot(hit - P, n) > 0.009) {
      return 1.0 - 0.38 * k * smoothstep(0.0, 0.04, margin) * (1.0 - smoothstep(0.12, 0.29, t));
    }
  }
  return 1.0;
}
uniform float uRadius, uIntensity, uBias, uProjScale, uFadeNear, uFadeFar;
out vec4 outColor;
#define SAMPLES ${ULTRA.aoSamples}
void main() {
  ivec2 hp = ivec2(gl_FragCoord.xy);
  ivec2 p = min(hp * 2, ivec2(uFull) - 1);
  float d = texelFetch(tDepth, p, 0).r;
  if (d >= 1.0) { outColor = vec4(1.0); return; }
  vec3 P = viewAtPx(p);
  vec3 n = normalAtPx(p, P);
  float depth = -P.z;
  float rPx = uRadius * uProjScale / max(depth, 1e-3);
  if (rPx < 1.5 || depth > uFadeFar) { outColor = vec4(1.0); return; }
  rPx = min(rPx, uFull.y * 0.12);
  // Interleaved gradient noise (Jimenez 2014): a different turn of the spiral each pixel.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float r2 = uRadius * uRadius;
  float sum = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float a = (float(i) + 0.5) / float(SAMPLES);
    float ang = a * 43.98229715 + noise * 6.2831853; // seven turns
    vec2 off = vec2(cos(ang), sin(ang)) * (a * rPx);
    vec3 Q = viewAt((vec2(p) + 0.5 + off) / uFull);
    vec3 v = Q - P;
    float vv = dot(v, v);
    float vn = dot(v, n);
    float f = max(r2 - vv, 0.0) / r2;
    sum += f * max(vn * inversesqrt(vv + 1e-4) - uBias, 0.0);
  }
  float ao = 1.0 - clamp(sum * uIntensity / float(SAMPLES), 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(uFadeNear, uFadeFar, depth));
  outColor = vec4(ao, contactVisibility(P, n), ao, 1.0);
}
`;

// The blur, one way at a time, at half size: taps across a depth step count for little.
const BLUR_FRAGMENT = /* glsl */ `${COMMON}
uniform sampler2D tAO;
uniform vec2 uHalf;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uHalf;
  float zc = -viewAt(uv).z;
  vec2 sum = vec2(0.0);
  float wsum = 0.0;
  for (int i = -4; i <= 4; i++) {
    vec2 suv = uv + uDir * float(i) / uHalf;
    float z = -viewAt(suv).z;
    float w = exp(-float(i * i) / 8.0) * exp(-abs(z - zc) * 12.0 / max(zc, 0.5));
    sum += texture(tAO, suv).rg * w;
    wsum += w;
  }
  vec2 visible = sum / max(wsum, 1e-4);
  outColor = vec4(visible, visible.r, 1.0);
}
`;

// The frame to the canvas: the shade, the reflections on water, and back to sRGB.
const COMPOSITE_FRAGMENT = /* glsl */ `${COMMON}
uniform sampler2D tFrame;
uniform sampler2D tAO;
uniform bool uIndirect, uCinema, uWet;
uniform float uGlass, uAO, uSSR, uMaxDist, uTime, uShow, uRipple, uJit;
uniform mat4 uProj, uViewInv;
out vec4 outColor;
#define STEPS ${ULTRA.ssrSteps}
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec2 toUv(vec3 v) { vec4 c = uProj * vec4(v, 1.0); return c.xy / c.w * 0.5 + 0.5; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 src = texelFetch(tFrame, p, 0);
  // T-4797. Read only marked level puddles. The old water and pane tags
  // keep their own ranges. Reject mixed samples on vertical silhouettes.
  float wetByte = floor(src.a * 255.0 + 0.5);
  bool puddle = uWet && wetByte >= 153.0 && wetByte <= 215.0;
  if (puddle) {
    vec3 up = mat3(uViewInv) * normalAtPx(p, viewAtPx(p));
    puddle = up.y > 0.86;
    if (puddle) src.a = 1.0; // retain opaque contact shade and street lighting
  }
  vec3 lin = toLinear(src.rgb);
  vec2 uv = gl_FragCoord.xy / uFull;
  if (uShow > 1.5 && uShow < 2.5) { outColor = vec4(src.a < 0.3 ? vec3(1.0, 0.0, 0.0) : src.rgb * 0.5, 1.0); return; }
  if (uShow > 0.5 && uShow < 1.5) { float s = texture(tAO, uv).r; outColor = vec4(s, s, s, 1.0); return; }
  vec2 visibility = texture(tAO, uv).rg;
  if (src.a > 0.95) lin *= visibility.g;
  if (uAO > 0.0) {
    float ao = visibility.r;
    // Multi-bounce (Jimenez 2016): the shade tinted by the colour it falls on.
    vec3 alb = clamp(lin, 0.0, 1.0);
    vec3 A = 2.0404 * alb - 0.3324, B = -4.7951 * alb + 0.6417, C = 2.7552 * alb + 0.6903;
    vec3 aoc = max(vec3(ao), ((ao * A + B) * ao + C) * ao);
    // T-4677. Only sky fill gets contact darkening on marked architecture.
    // Tags below .95 include water, windows and antialiased silhouettes.
    float share = 1.0;
    if (uIndirect) {
      if (abs(src.a - 0.5) < 0.003) share = 0.0;
      else if (src.a > 0.95) share = clamp((src.a * 255.0 - 245.0) * 0.1, 0.0, 1.0);
    }
    lin *= mix(vec3(1.0), aoc, uAO * share);
  }
  // T-4507. Tagged opaque panes write 0.5. Reflect only
  // geometry actually visible in the frame. Misses, borders and distant
  // panes keep their existing sky reflection, blinds and night lighting.
  if (uGlass > 0.0 && abs(src.a - 0.5) < 0.003) {
    vec3 P = viewAtPx(p);
    if (-P.z < 45.0) {
      vec3 N = normalAtPx(p, P);
      vec3 I = normalize(P);
      vec3 R = reflect(I, N);
      float fresnel = 0.045 + 0.955 * pow(1.0 - clamp(dot(-I, N), 0.0, 1.0), 5.0);
      float t = 0.12;
      for (int i = 0; i < 36; ++i) {
        float stride = 0.055 + 0.14 * t;
        t += stride;
        vec3 Q = P + R * t;
        if (Q.z > -0.1) break;
        vec2 q = toUv(Q);
        vec2 edge = min(q, 1.0 - q);
        float margin = min(edge.x, edge.y);
        if (margin < 0.0) break;
        float gap = viewAt(q).z - Q.z;
        if (gap <= 0.0) continue;
        // Stop at silhouettes and other panes instead of leaking colour
        // from a surface beyond the first intersection.
        if (gap > min(0.5, stride + 0.05)) break;
        vec4 hit = texture(tFrame, q);
        if (hit.a > 0.95) {
          float fade = smoothstep(0.0, 0.07, margin) * (1.0 - smoothstep(25.0, 45.0, -P.z));
          lin = mix(lin, toLinear(hit.rgb), min(0.38, fresnel) * fade * uGlass);
        }
        break;
      }
    }
  }
  // The water marked itself: alpha 0.25 times its weight (terrain.js; the river less).
  if (uSSR > 0.0 && (src.a < 0.3 || puddle) && texelFetch(tDepth, p, 0).r < 1.0) {
    float wgt = clamp(src.a / 0.25, 0.0, 1.0);
    vec3 P = viewAtPx(p);
    vec2 sl;
    if (puddle) {
      // Use the material's instantaneous ripple, including a held clock.
      // No extra colour or depth pass and no wave drift once the rain stops.
      float code = wetByte - 144.0;
      wgt = floor(code / 9.0) / 7.0;
      vec2 toward = -(mat3(uViewInv) * normalize(P)).xz;
      sl = toward * ((mod(code, 9.0) - 4.0) * 0.007 * uRipple);
    } else {
      vec3 world = (uViewInv * vec4(P, 1.0)).xyz;
      // The ripples: a slope from two drifting noises, stronger near, so a reflection breaks up.
      vec2 q = world.xz;
      sl = vec2(vnoise(q * 0.9 + uTime * 0.35) - 0.5, vnoise(q.yx * 0.9 - uTime * 0.3 + 11.0) - 0.5)
        + 0.5 * vec2(vnoise(q * 3.1 - uTime * 0.6) - 0.5, vnoise(q.yx * 3.1 + uTime * 0.5 + 5.0) - 0.5);
      sl *= mix(0.05, 0.012, smoothstep(10.0, 150.0, -P.z)) * mix(1.0, 2.2, 1.0 - wgt) * uRipple;
    }
    vec3 nW = normalize(vec3(sl.x, 1.0, sl.y));
    vec3 n = normalize(mat3(transpose(mat3(uViewInv))) * nW);
    vec3 V = normalize(P);
    vec3 R = reflect(V, n);
    float cosT = clamp(dot(-V, n), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
    if (R.z < 0.2 && F > 0.01) {
      float jit = mix(0.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), uJit);
      // Shorter, deterministic marches on smooth puddles keep the
      // reflected frame of a passing figure coherent under camera motion.
      if (puddle) jit = 0.5;
      vec3 prev = P;
      vec2 hitUv = vec2(-1.0);
      float hitT = 0.0;
      // Steps that grow with the distance from the eye, so each spans about the same few pixels.
      float t = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float stepL = max(0.05, (puddle ? 0.042 : 0.022) * -prev.z) * (i == 0 ? 0.5 + jit : 1.0);
        t += stepL;
        if (t > uMaxDist || (puddle && (i >= 40 || t > 18.0))) break;
        vec3 Q = P + R * t;
        if (Q.z > -0.05) break;
        vec2 quv = toUv(Q);
        if (quv.x < 0.0 || quv.x > 1.0 || quv.y < 0.0 || quv.y > 1.0) break;
        float sz = viewAt(quv).z;
        float thick = 2.0 * stepL + 0.1;
        // The water never stops its own reflection: a ray passing under the surface of the
        // water about it (its own pixel first of all) marches on.
        if (sz > Q.z && sz - Q.z < thick && texture(tFrame, quv).a >= 0.3) {
          // A few halvings between the last miss and this hit.
          vec3 a = prev, b = Q;
          for (int k = 0; k < 5; k++) {
            vec3 m = 0.5 * (a + b);
            vec2 muv = toUv(m);
            if (viewAt(muv).z > m.z && texture(tFrame, muv).a >= 0.3) b = m; else a = m;
          }
          hitUv = toUv(b);
          hitT = t;
          break;
        }
        prev = Q;
      }
      if (hitUv.x >= 0.0) {
        vec4 hit = texture(tFrame, hitUv);
        // Never the water in the water, and never the sky (the shader already gives it back).
        float ok = step(0.3, hit.a) * step(texture(tDepth, hitUv).r, 0.99999);
        vec2 e = smoothstep(vec2(0.0), vec2(0.08), hitUv) * (1.0 - smoothstep(vec2(0.92), vec2(1.0), hitUv));
        float fade = e.x * e.y * (1.0 - smoothstep(0.55, 1.0, hitT / uMaxDist)) * (1.0 - smoothstep(-0.1, 0.2, R.z));
        float k = clamp(F * 1.6, 0.0, 0.75) * wgt * uSSR * fade * ok;
        if (puddle) {
          // Fade before the short march ends and suppress contact with
          // the paving itself. A miss retains the material's sky lighting.
          float reach = min(18.0, -P.z * 3.25);
          k *= smoothstep(0.02, 0.12, (mat3(uViewInv) * R).y * hitT)
             * (1.0 - smoothstep(0.7 * reach, reach, hitT));
        }
        lin = mix(lin, toLinear(hit.rgb) * 0.92, k);
        if (uShow > 2.5) { outColor = vec4(0.0, k, ok, 1.0); return; }
      } else if (uShow > 2.5) { outColor = vec4(1.0, F, 0.0, 1.0); return; }
    }
  }
  vec3 display = toSRGB(lin);
  // T-4682: a reversible display grade for captures. A shallow S-curve,
  // slightly cooler shadows and warmer highlights. Black and white stay put.
  if (uCinema && uShow == 0.0) {
    vec3 c = clamp(display, 0.0, 1.0);
    float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 tint = mix(vec3(-0.05, 0.01, 0.12), vec3(0.14, 0.04, -0.10), smoothstep(0.16, 0.78, y));
    display = mix(c, smoothstep(vec3(0.0), vec3(1.0), c), 0.23) + c * (1.0 - c) * tint;
  }
  outColor = vec4(display, 1.0);
}
`;

/**
 * Make the Ultra passes for `renderer`. Nothing is allocated until the first `begin`, and
 * `release` lets every target go (Ultra switched off, or the detail stepped down).
 */
export function createUltra(renderer, { multisample = true, prairieLight = false, optics = null } = {}) {
  const draw = renderer.render.bind(renderer);
  const size = new THREE.Vector2();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const eye = new THREE.Camera();
  const common = { tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uFull: { value: new THREE.Vector2() } };
  const half = { value: new THREE.Vector2() };
  const pass = (name, fragmentShader, uniforms) => {
    const material = new THREE.RawShaderMaterial({
      name, glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader,
      uniforms: { ...common, ...uniforms },
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const stage = new THREE.Scene();
    stage.add(mesh);
    return { material, stage };
  };
  const ao = pass('ultra-ao', AO_FRAGMENT, {
    uSunView: { value: new THREE.Vector3() }, uContact: { value: 0 },
    uProjection: { value: new THREE.Matrix4() },
    uHalf: half, uRadius: { value: ULTRA.aoRadiusM }, uIntensity: { value: ULTRA.aoIntensity },
    uBias: { value: ULTRA.aoBias }, uProjScale: { value: 1 },
    uFadeNear: { value: ULTRA.aoFadeM[0] }, uFadeFar: { value: ULTRA.aoFadeM[1] },
  });
  const blurDir = { value: new THREE.Vector2(1, 0) };
  const blurAO = { value: null };
  const blur = pass('ultra-ao-blur', BLUR_FRAGMENT, { uHalf: half, uDir: blurDir, tAO: blurAO });
  const composite = pass('ultra-composite', optics ? optics.shader(COMPOSITE_FRAGMENT) : COMPOSITE_FRAGMENT, {
    ...optics?.uniforms,
    tFrame: { value: null }, tAO: { value: null },
    uIndirect: { value: false }, uCinema: { value: false }, uWet: { value: false },
    uGlass: { value: prairieLight ? 1 : 0 },
    uAO: { value: ULTRA.aoStrength }, uSSR: { value: ULTRA.ssrStrength }, uMaxDist: { value: ULTRA.ssrMaxM },
    uTime: { value: 0 }, uShow: { value: 0 }, uRipple: { value: 1 }, uJit: { value: 1 }, uProj: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
  });

  let frame = null;      // the town, tone mapped as on the canvas, with its depth
  let aoA = null, aoB = null;
  let saved = null;
  const stats = { frames: 0, w: 0, h: 0, bytes: 0, on: false };

  // Read the shared holder installed by rain-wet.js. A scene without
  // weather (including the isolated Ultra studies) has no such uniform.
  function wetFrame(active) {
    const { chiWetFrame, chiWetP } = THREE.ShaderLib.standard.uniforms;
    if (!chiWetFrame) return;
    const visit = globalThis.__chicago4d;
    const on = active && visit?.streetRealism?.wetReflections && !visit.confidence?.enabled
      && chiWetP.value.x > 0.001 && chiWetP.value.y > 0.001;
    chiWetFrame.value.x = on ? 1 : 0;
    if (active) composite.material.uniforms.uWet.value = !!on;
  }

  function release() {
    for (const t of [frame, aoA, aoB]) t?.dispose();
    frame?.depthTexture?.dispose();
    optics?.release();
    frame = aoA = aoB = null;
    ULTRA_WATER.value = 0;
    wetFrame(false);
    stats.w = stats.h = stats.bytes = 0;
    stats.on = false;
  }

  function allocate(w, h) {
    release();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    frame = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace,
      samples: multisample ? 4 : 0, depthBuffer: true, stencilBuffer: false, depthTexture,
      generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    // Tone mapped and sRGB-encoded into it exactly as onto the canvas, by the same programs: three
    // treats an XR target as the screen (WebGLPrograms / WebGLRenderer `isXRRenderTarget`). And the
    // bytes are kept as written, as the canvas keeps them: no sRGB storage format to encode twice.
    frame.isXRRenderTarget = true;
    frame.texture.internalFormat = 'RGBA8';
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    const aoOpts = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
      generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    aoA = new THREE.WebGLRenderTarget(hw, hh, aoOpts);
    aoB = new THREE.WebGLRenderTarget(hw, hh, aoOpts);
    common.tDepth.value = depthTexture;
    common.uFull.value.set(w, h);
    half.value.set(hw, hh);
    stats.w = w; stats.h = h;
    stats.bytes = w * h * (4 + 4) * (multisample ? 5 : 1) + hw * hh * 8 + (optics?.bytes ?? 0);
  }

  /** Before the town is drawn: draw it into Ultra's frame. Returns whether it did. */
  function begin() {
    renderer.getDrawingBufferSize(size);
    const w = Math.floor(size.x), h = Math.floor(size.y);
    if (w < 2 || h < 2) return false;
    if (!frame || frame.width !== w || frame.height !== h) allocate(w, h);
    saved = renderer.getRenderTarget();
    renderer.setRenderTarget(frame);
    ULTRA_WATER.value = 1;
    wetFrame(true);
    stats.on = true;
    return true;
  }

  /** After it: the shade, the reflections, and the frame onto the canvas. */
  function end(camera, seconds = performance.now() / 1000, look = null) {
    if (!frame) return false;
    ULTRA_WATER.value = 0;
    wetFrame(false);
    const contact = ao.material.uniforms;
    contact.uContact.value = look?.sun ? THREE.MathUtils.clamp(look.daylight ?? 0, 0, 1) : 0;
    if (contact.uContact.value > 0) {
      contact.uSunView.value.copy(look.sun.position).sub(look.sun.target.position).transformDirection(camera.matrixWorldInverse);
      contact.uProjection.value.copy(camera.projectionMatrix);
    }
    common.uProjInv.value.copy(camera.projectionMatrixInverse);
    composite.material.uniforms.uProj.value.copy(camera.projectionMatrix);
    composite.material.uniforms.uViewInv.value.copy(camera.matrixWorld);
    composite.material.uniforms.uCinema.value = !!look?.cinema;
    composite.material.uniforms.uIndirect.value = !!look?.indirect;
    optics?.update(camera, look);
    composite.material.uniforms.uTime.value = seconds % 1000;
    // Pixels a metre spans at a metre's distance: the projection's vertical scale times half the height.
    ao.material.uniforms.uProjScale.value = camera.projectionMatrix.elements[5] * frame.height * 0.5;
    const { autoClear } = renderer;
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    const { autoReset } = renderer.info;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.info.autoReset = false;
    try {
      renderer.setRenderTarget(aoA);
      draw(ao.stage, eye);
      blurAO.value = aoA.texture; blurDir.value.set(1, 0);
      renderer.setRenderTarget(aoB);
      draw(blur.stage, eye);
      blurAO.value = aoB.texture; blurDir.value.set(0, 1);
      renderer.setRenderTarget(aoA);
      draw(blur.stage, eye);
      composite.material.uniforms.tFrame.value = frame.texture;
      composite.material.uniforms.tAO.value = aoA.texture;
      renderer.setRenderTarget(saved);
      draw(composite.stage, eye);
    } finally {
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
      renderer.info.autoReset = autoReset;
      renderer.setRenderTarget(saved);
      saved = null;
    }
    stats.frames += 1;
    return true;
  }

  return {
    begin,
    end,
    release,
    /** Harness: each effect's strength (0 turns it off), to show one at a time. */
    set({ ao: a, ssr, glass, show, intensity, radius, bias, ripple, jit } = {}) {
      const u = ao.material.uniforms;
      if (Number.isFinite(glass) && prairieLight) composite.material.uniforms.uGlass.value = THREE.MathUtils.clamp(glass, 0, 1);
      if (Number.isFinite(ripple)) composite.material.uniforms.uRipple.value = ripple;
      if (Number.isFinite(jit)) composite.material.uniforms.uJit.value = jit;
      if (Number.isFinite(intensity)) u.uIntensity.value = intensity;
      if (Number.isFinite(radius)) u.uRadius.value = radius;
      if (Number.isFinite(bias)) u.uBias.value = bias;
      if (show !== undefined) composite.material.uniforms.uShow.value = Number(show) || 0;
      if (Number.isFinite(a)) composite.material.uniforms.uAO.value = a;
      if (Number.isFinite(ssr)) composite.material.uniforms.uSSR.value = ssr;
      return { ao: composite.material.uniforms.uAO.value, ssr: composite.material.uniforms.uSSR.value };
    },
    get stats() { return { ...stats }; },
    get target() { return frame; },
  };
}
