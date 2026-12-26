/**
 * T-4147 (the owner's 1871 walk, 2026-12-11, from over Lake Park: "the lagoon is a mirror with a
 * ruled edge"). The Lake Park lagoon's own water: the still, shallow, silted basin between
 * Michigan Avenue's made ground and the Illinois Central's trestle, not the open lake.
 *
 * The town's one water sheet (terrain.js `waterMaterial`) draws every river, slip and the lake
 * alike. Inside the lagoon this module adds, on the same material (its `onBeforeCompile` chained,
 * as river-water-1871.js chains the river's), three things:
 *
 *  - murk: the water's own colour is the silt-brown of a shallow basin the city's fill was being
 *    tipped into (Colbert and Chamberlin, p. 140), and it gives back less of the sky than the lake;
 *  - a wind ripple: short, moving cat's-paws over the reflection, calmed by distance as the
 *    sheet's own waves are, so the sky breaks up instead of lying in it as a mirror;
 *  - a natural shore: along the made ground's foot the water shoals over a silty shelf, lighter
 *    the shallower it is, and its edge wanders by a metre or two either way of the bank's straight
 *    cut, laying bare the stones and mud of the bank's toe where it draws back.
 *
 * The lagoon is the plan's `lake_park_lagoon` (data/context/1871/plan.json, Mitchell's 1870 map);
 * its west waterline is found here, where the terrain's bank actually meets the water, as knots
 * every few metres north to south. Everything the module draws is reconstructed
 * (L-1871-lagoon-water-4147): no period source describes the lagoon's colour or its shore's
 * line closer than the plan.
 *
 * Shared ground rules with river-water-1871.js (T-4145), so the two compose on one material:
 * the injected block goes before `#include <opaque_fragment>`; the sheet's `vChiWorld` varying is
 * reused, not redeclared; names here are uLagoon* / chiLag*; and the program cache key is chained
 * (`|lagoon-1871`).
 */

/** Knots of the west waterline and the east edge, north to south. Two to a vec4 uniform. */
export const LAGOON_STEP_M = 25;
const MAX_KNOTS = 72;

/** Where a horizontal line at north `n` crosses a ring: its westmost and eastmost crossings. */
export function ringSpan(ring, n) {
  let lo = Infinity; let hi = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [e1, n1] = ring[i]; const [e2, n2] = ring[(i + 1) % ring.length];
    if ((n1 > n) === (n2 > n)) continue;
    const e = e1 + ((n - n1) / (n2 - n1)) * (e2 - e1);
    lo = Math.min(lo, e); hi = Math.max(hi, e);
  }
  return Number.isFinite(lo) ? [lo, hi] : null;
}

/**
 * The lagoon's knots: at each north, where the bank's surface first goes under the water walking
 * east from the plan's west edge, and the plan's east edge. Pure (no three.js): `heightAt(e, n)`
 * is the terrain's surface. A north with no water is [0, 0]; north of `filledNorthOf` the ring is
 * made land, and the knots begin at the first north there that holds water (the basin's head).
 * @returns {{ n0: number, step: number, knots: [number, number][] }}
 */
export function lagoonKnots(ring, heightAt, waterY = 0, { step = LAGOON_STEP_M, filledNorthOf = null } = {}) {
  const ns = ring.map((p) => p[1]);
  const bottom = Math.min(...ns);
  // the west waterline and the plan's east edge at north n, or null where the ring holds no water
  const edges = (n) => {
    const span = ringSpan(ring, n);
    if (!span) return null;
    for (let e = span[0] - 30; e < span[1] - 1; e += 0.25) {
      if (heightAt(e, n) < waterY) return [+e.toFixed(2), +span[1].toFixed(2)];
    }
    return null;
  };
  // T-4630 (the owner's walk, 2026-12-24, the basin from the air): the plan's ring north of its fill
  // line is made land, all but the basin's rounded head, which is the same enclosed water. The knots
  // stopped at the fill line, so the lagoon's murk ended there in a ruled line across the basin with
  // the lake's blue north of it. They start now where the water does, at the head's own top.
  let top = Math.min(Math.max(...ns), filledNorthOf ?? Infinity);
  for (let n = Math.max(...ns); n > top; n -= 1) if (edges(n)) { top = n; break; }
  const count = Math.min(MAX_KNOTS, Math.floor((top - bottom) / step) + 1);
  const n0 = top;
  const knots = [];
  for (let k = 0; k < count; k++) knots.push(edges(n0 - k * step) ?? [0, 0]);
  return { n0, step, knots };
}

const GLSL = (count) => /* glsl */`
uniform vec4 uLagoonKnots[${Math.ceil(count / 2)}];
uniform float uLagoonN0;
uniform float uLagoonStep;
uniform float uLagoonTime;
uniform vec3 uLagoonMurk;
uniform vec3 uLagoonSilt;
float chiLagHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float chiLagNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(chiLagHash(i), chiLagHash(i + vec2(1.0, 0.0)), u.x), mix(chiLagHash(i + vec2(0.0, 1.0)), chiLagHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// wind-ruffled water's height: two octaves of noise drifting down the wind
float chiLagWave(vec2 p, float t) {
  return chiLagNoise(p * 0.85 + vec2(t * 0.35, t * 0.12)) * 0.6 + chiLagNoise(mat2(0.8, -0.6, 0.6, 0.8) * p * 2.3 + vec2(-t * 0.5, t * 0.6)) * 0.4;
}
vec2 chiLagKnot(int k) { vec4 q = uLagoonKnots[k / 2]; return (k - (k / 2) * 2) == 0 ? q.xy : q.zw; }
// the west waterline and the east edge at north n; (0, 0) where there is no lagoon
vec2 chiLagEdges(float n) {
  float t = (uLagoonN0 - n) / uLagoonStep;
  if (t < 0.0 || t > float(${count - 1})) return vec2(0.0);
  int a = int(floor(t)); int b = min(a + 1, ${count - 1});
  vec2 ka = chiLagKnot(a); vec2 kb = chiLagKnot(b);
  if (ka.y == 0.0 || kb.y == 0.0) return vec2(0.0);
  return mix(ka, kb, fract(t));
}
`;

const BLOCK = /* glsl */`
  {
    vec2 chiLagP = vec2(vChiWorld.x, -vChiWorld.z);
    vec2 chiLagE = chiLagEdges(chiLagP.y);
    if (chiLagE.y > 0.0 && chiLagP.x > chiLagE.x - 4.0 && chiLagP.x < chiLagE.y + 16.0) {
      // in the lagoon: full strength from the shore to the trestle, fading out under it
      float chiLagIn = 1.0 - smoothstep(chiLagE.y, chiLagE.y + 16.0, chiLagP.x);
      // the shore: how far into the water from the bank's own waterline, and the shelf's wandering edge
      float chiLagD = chiLagP.x - chiLagE.x;
      float chiLagWob = chiLagNoise(vec2(chiLagP.y * 0.04, 3.1)) * 0.6 + chiLagNoise(vec2(chiLagP.y * 0.23, 7.7)) * 0.25
        + chiLagNoise(vec2(chiLagP.y * 0.9, chiLagP.x * 0.6)) * 0.15;
      // the bank's toe laid bare where the water draws back: a spit of mud here, a bight there
      float chiLagBare = 0.3 + 5.5 * chiLagWob * chiLagWob;
      float chiLagShelf = 1.0 - smoothstep(chiLagBare, chiLagBare + 4.0 + 7.0 * chiLagNoise(vec2(chiLagP.y * 0.07, 9.0)), chiLagD);
      vec3 chiLagV = normalize(cameraPosition - vChiWorld);
      float chiLagPx = length(fwidth(vChiWorld.xz));
      float chiLagDist = length(cameraPosition - vChiWorld);
      // the light the sheet's own colour stands in: its diffuse over its albedo
      vec3 chiLagIrr = totalDiffuse / max(diffuseColor.rgb, vec3(0.004));
      vec3 chiLagCol = chiLagIrr * mix(uLagoonMurk, uLagoonSilt, 0.75 * chiLagShelf) + totalSpecular * 0.3;
      // a wind's cat's-paws: short ripples that move, calmed where a pixel spans them
      float chiLagT = uLagoonTime;
      float chiLagCalm = (1.0 - smoothstep(0.6, 2.5, chiLagPx)) * (1.0 - smoothstep(80.0, 400.0, chiLagDist));
      float chiLagH0 = chiLagWave(chiLagP, chiLagT);
      vec2 chiLagW = vec2(chiLagWave(chiLagP + vec2(0.12, 0.0), chiLagT) - chiLagH0, chiLagWave(chiLagP + vec2(0.0, 0.12), chiLagT) - chiLagH0) * (1.0 / 0.12);
      float chiLagGust = 0.35 + 0.65 * chiLagNoise(chiLagP * 0.045 + vec2(chiLagT * 0.05, 0.0));
      chiLagW *= 0.09 * chiLagCalm * chiLagGust * (1.0 - 0.6 * chiLagShelf);
      chiLagW += (0.025 * (1.0 - smoothstep(4.0, 12.0, chiLagPx))) * vec2(sin(chiLagP.x * 0.21 + chiLagP.y * 0.13), sin(chiLagP.y * 0.19 - chiLagP.x * 0.11));
      vec3 chiLagN = normalize(vec3(chiLagW.x, 1.0, -chiLagW.y));
      vec3 chiLagRd = reflect(-chiLagV, chiLagN);
      chiLagRd.y = max(chiLagRd.y, 0.004);
      vec4 chiLagCl = chiCloudRefl(normalize(chiLagRd));
      vec3 chiLagSky = uSky * (0.86 + 0.18 * chiLagNoise(chiLagP * 0.6 + chiLagW * 40.0));
      chiLagSky = mix(chiLagSky, chiLagSky * chiLagCl.a + chiLagCl.rgb * (uCloudGain * 0.6), clamp(0.45 * uCloudReflK, 0.0, 1.0));
      chiLagSky += chiMoonRefl(chiLagRd) * chiLagCl.a;
      // a murky basin gives back less of the sky than the lake, and its shallows less still
      float chiLagF = pow(1.0 - clamp(dot(chiLagV, chiLagN), 0.0, 1.0), 4.0);
      chiLagCol = mix(chiLagCol, chiLagSky, clamp(chiLagF, 0.0, 0.42) * (1.0 - 0.55 * chiLagShelf));
      // at the water's very edge it is the wet mud of the bank's toe seen through a few centimetres
      chiLagCol = mix(chiLagCol, chiLagIrr * vec3(0.045, 0.036, 0.024), (1.0 - smoothstep(0.0, 1.2, chiLagD - chiLagBare)) * 0.7);
      // and where the water has drawn back, the bank's toe: wet silt and mud, the sheet drawn as it
      vec3 chiLagMud = uLagoonSilt * (0.62 + 0.3 * chiLagNoise(chiLagP * 1.7) + 0.18 * chiLagNoise(chiLagP * 0.31));
      vec3 chiLagFlat = chiLagIrr * mix(chiLagMud, chiLagMud * 0.55, smoothstep(-1.2, 0.0, chiLagD - chiLagBare)) + totalSpecular * 0.12;
      chiLagCol = mix(chiLagFlat, chiLagCol, smoothstep(-0.12, 0.12, chiLagD - chiLagBare));
      outgoingLight = mix(outgoingLight, chiLagCol, chiLagIn);
    }
  }
`;

/**
 * Chain the lagoon onto the town's water sheet. `water` is terrain.water (its material is
 * terrain.js `waterMaterial()`); `ring` the plan's lagoon polygon; `heightAt` the terrain surface.
 * @returns {{ update(dt: number): void, knots: object } | null}
 */
export function createLagoon1871({ water, ring, heightAt, waterY = 0, filledNorthOf = null, three }) {
  const mat = water?.material;
  if (!mat || !ring?.length) return null;
  const { n0, step, knots } = lagoonKnots(ring, heightAt, waterY, { filledNorthOf });
  if (!knots.some((k) => k[1] > 0)) return null;
  const packed = [];
  for (let k = 0; k < knots.length; k += 2) {
    const a = knots[k]; const b = knots[k + 1] ?? [0, 0];
    packed.push(new three.Vector4(a[0], a[1], b[0], b[1]));
  }
  const time = { value: 0 };
  const uniforms = {
    uLagoonKnots: { value: packed },
    uLagoonN0: { value: n0 },
    uLagoonStep: { value: step },
    uLagoonTime: time,
    // linear; sRGB (78, 72, 48) and the shelf's (126, 108, 74)
    uLagoonMurk: { value: new three.Color(0x4e4830) },
    uLagoonSilt: { value: new three.Color(0x7e6c4a) },
  };
  const prior = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = GLSL(knots.length) + shader.fragmentShader.replace('#include <opaque_fragment>', `${BLOCK}\n#include <opaque_fragment>`);
  };
  const priorKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `${priorKey ? priorKey() : ''}|lagoon-1871`;
  mat.needsUpdate = true;
  return {
    knots: { n0, step, knots },
    update(dt) { time.value = (time.value + (Number.isFinite(dt) ? dt : 0)) % 3600; },
  };
}
