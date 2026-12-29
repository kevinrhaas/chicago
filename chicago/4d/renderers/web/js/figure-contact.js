// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-contact.js — T-4323 (People H38): every person drawn stands on the ground they are on,
 * at every distance and indoors: a soft contact shade at their feet, and, past the distance
 * their body stops casting into the sun's shadow map, a shadow of their own on sunlit ground.
 *
 * BEFORE. Only a whole figure within humans.js humanShadowM (30 m) cast a shadow, and that was
 * the only thing that tied a person to the ground. In shade, in lamplight, at night or indoors
 * the cast shadow has nothing to show, so every figure there stood on the floor or the pavement
 * with no darkening under the shoes at all; and from 30 m out (the rest of the whole figures, to
 * DRAW_M 140) and for the whole crowd (crowd.js middle bodies and cards, which never cast) a
 * person in full sun had no shadow, while the lamp post beside them had one. The 2026-12-15
 * audit's H38 acceptance names both: "a grounded shoe" and "no detached shadow ... or abrupt
 * shadow cutoff".
 *
 * AFTER. One InstancedMesh, ONE draw, lying on the ground under every person drawn within
 * FADE_M. Its material is three's ShadowMaterial (black, alpha), so its alpha is how much of the
 * ground's light the person takes away, and three's own fog lands on it exactly as on the
 * ground under it. Per person:
 *
 *   contact  an ambient-occlusion shade round the feet (CONTACT.ao): a dark core the size of a
 *            pair of shoes and a soft halo the width of the person. It does not depend on the
 *            light: under a person the ground sees less of the sky, the walls and the lamps
 *            whatever lights it, which is why it is the cue that survives shade, night and
 *            the indoor floors (the shoe on the Palmer House stair landing, in the H38 review).
 *   shadow   the sun's (or the Moon's) shadow of a standing body, a soft profile laid away from
 *            the key light, as long as the body's height over the tangent of the key's
 *            elevation (lobeLength) and as dark as the ground's share of light that is direct
 *            (keyShare), multiplied by the shadow map at each of its pixels: on ground already
 *            in a building's, an awning's or a tree's shade it reads the map's shade and draws
 *            nothing, under a roof it draws nothing, in a patch of sun through a window it
 *            draws. Only for a person whose body is not casting (a whole figure past
 *            humanShadowM, every crowd figure); one that casts has its own, real shadow.
 *
 * WHAT IT COSTS. One draw in the colour pass, none in the shadow pass (it casts nothing), one
 * program, a 4-vertex quad and CAP x 5 floats of instance data (20 KB at 1,024). Every pixel it
 * covers reads the sun's shadow map once. Each person's quad is cut to their own patch (the
 * contact square, and the shadow's length only when they have one), so a near figure's quad is a
 * metre or so across, not the 6 m of the longest shadow. No texture, no new uniform in anybody
 * else's material: nothing about the figures themselves changes.
 *
 * Reconstructed, all of it, as a rendering liberty (docs/LIBERTIES.md L-figure-contact-4323):
 * the sizes and darkness of the contact shade, the approximate standing profile, the
 * share of it kept against the soft edge a far shadow has.
 */
import * as THREE from 'three';

export const CONTACT = Object.freeze({
  /** The contact shade (alpha, radius m, for a 1.7 m person): core under the shoes, halo round them. */
  ao: Object.freeze({ core: 0.55, coreR: 0.13, halo: 0.3, haloR: 0.55 }),
  /** Half the side of the contact square (m, for a 1.7 m person): the halo is gone by here. */
  reachM: 1.1,
  /** A standing body's height (m) at scale 1, and the half-width of its shadow (m). */
  bodyM: 1.7,
  shadowHalfWidthM: 0.21,
  /** The longest shadow drawn (m) and the key's elevations (degrees) it fades out between, below. */
  maxShadowM: 6,
  lowSunDeg: Object.freeze([4, 12]),
  /** The share of a hard shadow's darkness a person's soft far shadow keeps. */
  shadowK: 0.85,
  /** Metres from the eye the whole patch fades out between at Full: to the crowd's middle tier's
   *  far edge (crowd.js MID.full); contactFade gives every detail's. */
  fadeM: Object.freeze([85, 110]),
  /** Height over the feet (m) and draw order: after the road decals (streets.js ROAD_RENDER_ORDER 10 + levels). */
  liftM: 0.03,
  renderOrder: 12,
  /** Depth offset (factor, units): the ground a person stands on sits on depth offsets of its own
   *  (streets.js roads and yards.js walks -8/-32, gardens.js beds -9/-36), and a shade laid at the
   *  feet must win over it, or a 1904 front walk swallows it whole (seen in the town, not on bare
   *  ground). One step past the deepest. */
  depthOffset: Object.freeze([-10, -40]),
  /** People one frame can lay patches under. */
  cap: 1024,
});

/** The fade for a crowd middle tier ending at `midFar` metres (crowd.js MID[tier][1]): its last 25 m. */
export function contactFade(midFar) {
  const to = Number(midFar) > 30 ? Number(midFar) : CONTACT.fadeM[1];
  return [Math.max(0, to - 25), to];
}

/** Metres a standing body of `scale` (1 = CONTACT.bodyM) throws a shadow with the key `elevDeg` up, clamped. */
export function lobeLength(elevDeg, scale = 1) {
  if (!(elevDeg > 0)) return 0;
  const l = (CONTACT.bodyM * (scale > 0 ? scale : 1)) / Math.tan((Math.min(elevDeg, 89.9) * Math.PI) / 180);
  return Math.min(CONTACT.maxShadowM, l);
}

/**
 * How dark a person's own shadow is on open ground (0..1): the share of a level surface's light
 * that comes straight from the key (`intensity` at `elevDeg`), against the sky's fill (the scene's
 * published chiSkyFill irradiance, its luminance), times the shadow map's own strength
 * (light.shadow.intensity: the 1871 coal smoke weakens it) and CONTACT.shadowK; faded out when the
 * key is so low its true shadow is longer than CONTACT.maxShadowM.
 */
export function keyShare(intensity, elevDeg, fill, shadowIntensity = 1) {
  const key = Math.max(0, Number(intensity) || 0) * Math.max(0, Math.sin(((Number(elevDeg) || 0) * Math.PI) / 180));
  const f = Array.isArray(fill) && fill.length === 3 ? 0.2126 * fill[0] + 0.7152 * fill[1] + 0.0722 * fill[2] : 0.75;
  if (!(key > 0)) return 0;
  const [lo, hi] = CONTACT.lowSunDeg;
  const t = Math.min(1, Math.max(0, (elevDeg - lo) / (hi - lo)));
  const low = t * t * (3 - 2 * t);
  return (key / (key + Math.max(0, f))) * Math.min(1, Math.max(0, shadowIntensity)) * CONTACT.shadowK * low;
}

/** The contact shade's darkness at `r` metres from the feet of a person of `scale`. */
export function contactAlpha(r, scale = 1) {
  const s = scale > 0 ? scale : 1, { core, coreR, halo, haloR } = CONTACT.ao;
  const a = (r / (coreR * s)) ** 2, b = (r / (haloR * s)) ** 2;
  return 1 - (1 - core * Math.exp(-a)) * (1 - halo * Math.exp(-b));
}

const VERTEX_HEAD = /* glsl */`
attribute vec3 aContact;          // contact weight, shadow weight, scale
uniform vec4 uContactSun;          // away-from-key direction (x, z), shadow length at scale 1, on
uniform vec4 uContactShape;        // reach, half-width, fade from, fade to
varying vec3 vContact;             // along the shadow, across it, scale (metres)
varying vec3 vContactW;            // contact weight, shadow weight, shadow length
`;
const VERTEX_BODY = /* glsl */`
  float cScale = aContact.z;
  float cLen = uContactSun.z * cScale * step(0.001, aContact.y * uContactSun.w);
  float cReach = uContactShape.x * cScale;
  float cHalf = max(cReach, uContactShape.y * cScale * 1.6);
  float cAlong = position.x < 0.0 ? -cReach : max(cReach, cLen + uContactShape.y * cScale);
  float cAcross = position.z * (cLen > 0.0 ? cHalf : cReach);
  vec2 cDir = uContactSun.xy;
  vec2 cOff = cDir * cAlong + vec2(-cDir.y, cDir.x) * cAcross;
  vec3 transformed = vec3(cOff.x, 0.0, cOff.y);
  vContact = vec3(cAlong, cAcross, cScale);
  #ifdef USE_INSTANCING
    vec3 cAt = instanceMatrix[3].xyz;
  #else
    vec3 cAt = vec3(0.0);
  #endif
  float cD = distance((modelMatrix * vec4(cAt, 1.0)).xyz, cameraPosition);
  float cFade = 1.0 - smoothstep(uContactShape.z, uContactShape.w, cD);
  vContactW = vec3(aContact.x * cFade, aContact.y * uContactSun.w * cFade, cLen);
`;
const FRAGMENT_HEAD = /* glsl */`
uniform vec4 uContactAo;           // core, core radius, halo, halo radius (scale 1)
uniform vec2 uContactLobe;         // half-width (scale 1), unused
varying vec3 vContact;
varying vec3 vContactW;
`;
const FRAGMENT_BODY = /* glsl */`
  float cS = vContact.z;
  float cR = length(vContact.xy);
  float cA = (cR / (uContactAo.y * cS)); cA *= cA;
  float cB = (cR / (uContactAo.w * cS)); cB *= cB;
  float cAo = 1.0 - (1.0 - uContactAo.x * exp(-cA)) * (1.0 - uContactAo.z * exp(-cB));
  cAo *= vContactW.x;
  float cL = vContactW.z, cShadow = 0.0;
  // T-4769. Derivatives belong outside the conditional. Ease back to the original
  // oval if a high sun or a grazing view compresses the person to a few pixels.
  float cPixel = fwidth(vContact.x);
  if (cL > 0.0 && vContactW.y > 0.0) {
    float cHw = uContactLobe.x * cS;
    float t = clamp(vContact.x / max(cL, 0.001), 0.0, 1.0);
    vec2 q = vec2((vContact.x - 0.5 * cL) / (0.5 * cL + cHw * 0.5), vContact.y / cHw);
    float oval = 1.0 - smoothstep(0.55, 1.0, length(q));
    // A single continuous silhouette. The waist rises to broader shoulders,
    // narrowing again at the neck. Blur the outline farther from the shoes.
    float width = 0.53 + 0.33 * smoothstep(0.14, 0.53, t)
                       + 0.23 * smoothstep(0.54, 0.73, t)
                       - 0.71 * smoothstep(0.77, 0.86, t);
    float cap = max(-vContact.x, vContact.x - 0.91 * cL) / cHw;
    float edge = max(abs(q.y) - width, cap);
    // Union the rounded head with the neck, keeping the crown at the projected tip.
    vec2 head = vec2(q.y, (vContact.x / cL - 0.925) * 7.2);
    edge = min(edge, length(head) - 0.54);
    float blur = 0.24 + 0.15 * t;
    float profile = 1.0 - smoothstep(-blur, blur, edge);
    // Suggest the gap between legs without splitting the contact under the shoes.
    profile *= 1.0 - 0.44 * (1.0 - smoothstep(0.0, 0.33, abs(q.y)))
                          * (1.0 - smoothstep(0.12, 0.42, t));
    float detail = smoothstep(2.0 * cHw, 5.0 * cHw, cL)
                 * smoothstep(6.0 * cPixel, 18.0 * cPixel + 0.001, cL);
    float e = mix(oval, profile, detail);
    cShadow = e * mix(1.0, 0.6, t) * vContactW.y * getShadowMask();
  }
  float cAlpha = 1.0 - (1.0 - cAo) * (1.0 - cShadow);
  if (cAlpha < 0.002) discard;
  gl_FragColor = vec4( color, opacity * cAlpha );
`;

/**
 * The patch's material: three's ShadowMaterial with its vertex and fragment main lines replaced.
 * Exported for the gate (tools/test_figure_contact_h38.mjs), which checks each replacement finds
 * its target in the vendored three's shaders.
 */
export const CONTACT_PATCH = Object.freeze({
  vertex: Object.freeze([['#include <common>', `#include <common>\n${VERTEX_HEAD}`], ['#include <begin_vertex>', VERTEX_BODY]]),
  fragment: Object.freeze([['#include <common>', `#include <common>\n${FRAGMENT_HEAD}`],
    ['gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', FRAGMENT_BODY]]),
});

export function contactMaterial() {
  const material = new THREE.ShadowMaterial({ color: 0x000000, opacity: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.name = 'figure_contact';
  // A transparent double-sided material draws in two passes unless told not to: one is enough.
  material.forceSinglePass = true;
  material.polygonOffset = true; [material.polygonOffsetFactor, material.polygonOffsetUnits] = CONTACT.depthOffset;
  const { ao } = CONTACT;
  const uniforms = {
    uContactSun: { value: new THREE.Vector4(1, 0, 0, 0) },
    uContactShape: { value: new THREE.Vector4(CONTACT.reachM, CONTACT.shadowHalfWidthM, CONTACT.fadeM[0], CONTACT.fadeM[1]) },
    uContactAo: { value: new THREE.Vector4(ao.core, ao.coreR, ao.halo, ao.haloR) },
    uContactLobe: { value: new THREE.Vector2(CONTACT.shadowHalfWidthM, 0) },
  };
  material.userData.contact = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    for (const [from, to] of CONTACT_PATCH.vertex) shader.vertexShader = shader.vertexShader.replace(from, to);
    for (const [from, to] of CONTACT_PATCH.fragment) shader.fragmentShader = shader.fragmentShader.replace(from, to);
  };
  material.customProgramCacheKey = () => 'figure_contact_4769';
  return material;
}

/**
 * The layer. Each frame: `begin()`, then every layer that draws people `add`s each one it drew
 * (humans.js whole figures, crowd.js middle bodies and cards), then `end()` uploads them and
 * `setLight(...)` reads the key light. Nothing drawn when nobody was added.
 */
export function createFigureContact({ cap = CONTACT.cap, fadeM = CONTACT.fadeM } = {}) {
  const geometry = new THREE.BufferGeometry();
  // Four corners (x: -1 behind the feet, +1 at the shadow's end; z: either side), two triangles.
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  // Up, at each corner: three's shadow lookup pushes along the normal (normalBias), and with no
  // normal attribute WebGL reads zeros and the lookup is NaN.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  const data = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  data.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aContact', data);
  const material = contactMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, cap);
  mesh.name = 'figure_contact';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;   // the shadow map is read, never written
  mesh.renderOrder = CONTACT.renderOrder;
  mesh.raycast = () => {};
  mesh.visible = false;
  const m = mesh.instanceMatrix.array, d = data.array, u = material.userData.contact;
  u.uContactShape.value.z = fadeM[0]; u.uContactShape.value.w = fadeM[1];
  let n = 0, frame = 0, holding = false;
  const stats = { drawn: 0, shadows: 0, over: 0, share: 0, lengthM: 0 };
  const api = {
    mesh, stats,
    get count() { return n; },
    /** Start a frame's list (once a frame, before the layers add). */
    begin() { n = 0; stats.shadows = 0; stats.over = 0; frame++; holding = false; },
    /**
     * A held frame (main.js: the animation held, nothing moved): the last frame's patches stay as
     * they were uploaded and nothing added is kept, because a layer that skips a held frame
     * (crowd.js writes nothing when no time passed) would otherwise leave its people bare.
     */
    hold() { holding = true; },
    get holding() { return holding; },
    /**
     * One person standing at world (x, y, z), `scale` their height over CONTACT.bodyM, drawn with
     * weight `w` (their fade, 0..1), `casts` true when their body is in the sun's shadow map.
     */
    add(x, y, z, scale = 1, w = 1, casts = false) {
      if (holding || !(w > 0) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
      if (n >= cap) { stats.over++; return false; }
      const o = n * 16, k = n * 3, ww = Math.min(1, w);
      m[o] = 1; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = y + CONTACT.liftM; m[o + 14] = z; m[o + 15] = 1;
      d[k] = ww; d[k + 1] = casts ? 0 : ww; d[k + 2] = scale > 0 && Number.isFinite(scale) ? scale : 1;
      if (!casts) stats.shadows++;
      n++;
      return true;
    },
    /** Off (a matched before/after frame, a harness), nothing is drawn; the list is still kept. */
    enabled: true,
    /** Upload the frame's list (a held frame keeps the last one; `enabled` still applies). */
    end() {
      if (holding) { mesh.visible = mesh.count > 0 && api.enabled !== false; return mesh.count; }
      mesh.count = n;
      mesh.visible = n > 0 && api.enabled !== false;
      stats.drawn = n;
      if (n > 0) {
        mesh.instanceMatrix.clearUpdateRanges?.(); mesh.instanceMatrix.addUpdateRange?.(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
        data.clearUpdateRanges?.(); data.addUpdateRange?.(0, n * 3);
        data.needsUpdate = true;
      }
      return n;
    },
    /**
     * The key light (world.js `light`: a DirectionalLight whose position is its direction times a
     * distance), the scene's sky fill (scene.userData.chiSkyFill) and whether its shadow map is on
     * (renderer.shadowMap.enabled && light.castShadow): a person's own shadow needs the map to know
     * where the ground is already shaded, so with none only the contact shade is drawn.
     */
    setLight(light, fill = null, mapOn = true) {
      const p = light?.position, t = light?.target?.position;
      let dx = 0, dy = 1, dz = 0;
      if (p) { dx = p.x - (t?.x ?? 0); dy = p.y - (t?.y ?? 0); dz = p.z - (t?.z ?? 0); }
      const len = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz);
      const elev = (Math.asin(Math.min(1, Math.max(-1, dy / len))) * 180) / Math.PI;
      const share = mapOn && light?.castShadow !== false ? keyShare(light?.intensity ?? 0, elev, fill, light?.shadow?.intensity ?? 1) : 0;
      if (flat > 1e-6) u.uContactSun.value.set(-dx / flat, -dz / flat, lobeLength(elev, 1), share);
      else u.uContactSun.value.set(1, 0, 0, 0);
      stats.share = +share.toFixed(3); stats.lengthM = +u.uContactSun.value.z.toFixed(2);
      return share;
    },
    /**
     * Where the patches fade out (m from the eye): to the crowd's middle tier's far edge at the
     * scene detail in force (crowd.js MID), past which a person is a card. A card fully a card is
     * written only every other frame on a half-rate frame, so a patch under it would blink.
     */
    setFade(from, to) {
      if (!(to > from) || !(from >= 0)) return false;
      u.uContactShape.value.z = from; u.uContactShape.value.w = to;
      return true;
    },
    get fade() { return [u.uContactShape.value.z, u.uContactShape.value.w]; },
    get frame() { return frame; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); mesh.dispose?.(); },
  };
  return api;
}

/**
 * The layer the people's layers lay their patches into (main.js sets it; null, as in a test or a
 * page with no people, lays nothing). humans.js and crowd.js call layContact for each person they
 * draw, so neither carries the other's list or this module's mesh.
 */
let sink = null;
export function setContactSink(layer) { sink = layer && typeof layer.add === 'function' ? layer : null; return !!sink; }
/** One person drawn this frame (createFigureContact().add's arguments); false when no layer is set. */
export function layContact(x, y, z, scale = 1, w = 1, casts = false) {
  return sink ? sink.add(x, y, z, scale, w, casts) : false;
}

const footAt = new THREE.Vector3();
/**
 * One whole figure (a humans.js HumanActor) drawn this frame: its feet where place() last stood
 * them (`foot`, in its root's parent's frame: an interior's room group, say, is carried to the
 * world), its height (the body's scale), and whether its body is casting into the shadow map
 * (`casting`, applyCosts). Not drawn (hidden, out of range, no body yet, never placed): nothing.
 * Callers lay only figures standing on something: a rider's or a passenger's seat is not ground.
 * One in the saddle (riding.js sets `mounted` and carries the root on the horse) lays nothing: their
 * `foot` is where they last stood, which the horse has left.
 */
export function layFigure(a) {
  if (!sink || !a || a.disposed || a.mounted || !a.root?.visible || !a.inRange || !a.body || !a.foot) return false;
  footAt.copy(a.foot);
  const parent = a.root.parent;
  if (parent && parent.matrixWorld && !isIdentity(parent.matrixWorld)) footAt.applyMatrix4(parent.matrixWorld);
  return sink.add(footAt.x, footAt.y, footAt.z, a.body.scene?.scale?.y || 1, 1, !!a.casting);
}
function isIdentity(m) {
  const e = m.elements;
  return e[0] === 1 && e[5] === 1 && e[10] === 1 && e[15] === 1 && e[12] === 0 && e[13] === 0 && e[14] === 0
    && e[1] === 0 && e[2] === 0 && e[4] === 0 && e[6] === 0 && e[8] === 0 && e[9] === 0;
}
