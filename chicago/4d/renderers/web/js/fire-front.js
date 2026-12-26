// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-front.js — T-4148: the Great Fire's smoke as columns, and the ground it leaves burnt.
 *
 * The 1871 walkthrough of 2026-12-11 (T-4148): "the smoke is round, soft-edged discs", and "at 02:30,
 * over the Court House, the South Side shows scattered small flames, not the solid sheet of fire
 * the accounts describe". His acceptance: smoke "a continuous dense column that leans with the
 * south-west wind, not discs"; from the air "the burning district reads as a continuous fire
 * front with burnt ground behind it". The wind is the fire night's gale "from a southwesterly
 * direction" (Andreas vol. 2 p. 727; data/fire/1871.json wind), so every column leans to the
 * north-east down it.
 *
 *   createSmokeColumns(parent)  a column of smoke over each fire: one continuous ribbon turned to
 *                               the eye and bent down the wind, its billows (value noise) rising
 *                               through it and growing as they go, dark brown-black off the
 *                               flames and lit orange from below, greyer and thinner as it climbs.
 *                               Lit by the town's own lights (a standard material, as the puffs
 *                               are), so it is a night column under the moon and a day one by
 *                               day. Each column fades in and out by its key, never pops.
 *   createBurntGround(parent)   the burnt lots: a ragged black of soot and charcoal over each
 *                               burnt or burning building's lot and a little past it, its embers
 *                               glowing in it while they last, so the ground behind the front
 *                               reads black and smouldering (fire-ruins.js draws the ground of
 *                               the days after). Where a lot still burns it is a bed of fire,
 *                               bright from the air and faded out near the eye, so the burning
 *                               blocks join up into one front seen from above.
 *
 * How tall, how wide and how far they lean is reconstructed (L-1871-fire-look-4148).
 * World metres throughout: x east, y up, z = -north.
 */
import * as THREE from 'three';
import { NOISE_GLSL } from './fort-fire.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** How much each detail tier draws. A phone keeps fewer, plainer columns and fewer lots. */
export function frontBudget(tier = 'full') {
  return tier === 'light'
    ? { columns: 16, layers: 1, segments: 14, octaves: 3, lots: 320, lotR: 520 }
    : tier === 'balanced'
      ? { columns: 34, layers: 2, segments: 20, octaves: 3, lots: 900, lotR: 950 }
      : { columns: 56, layers: 2, segments: 24, octaves: 4, lots: 1600, lotR: 1500 };
}

// ── the columns ─────────────────────────────────────────────────────────────────────────────────
const COLUMN_COMMON_V = /* glsl */`
  attribute float aT;
  attribute float aSide;
  attribute float aLayer;
  attribute vec3 iBase;     // its foot (world)
  attribute vec4 iDim;      // height, width at the foot, width at the top, lean (drift over height)
  attribute vec4 iLook;     // dark 0..1, glow 0..1, seed, density 0..1
  uniform vec3 uWind;
  uniform float uTime;
  varying vec4 vCol;
  varying float vAxial;        // across -1..1, up 0..1, metres up, width here
  varying vec4 vLook;
  vec3 colSpine(float t) {
    float H = iDim.x, sd = iLook.z;
    // Straight up off the fire, then over and away down the gale.
    vec3 p = iBase + vec3(0.0, H * t, 0.0) + uWind * (H * iDim.w * pow(t, 1.55));
    float sw = H * 0.03 * t;
    p.x += sw * sin(uTime * 0.13 + sd * 5.1 + t * 4.0);
    p.z += sw * cos(uTime * 0.11 + sd * 3.7 + t * 3.3);
    return p;
  }
`;
const COLUMN_NORMAL_V = /* glsl */`
  float cT = aT;
  vec3 cP = colSpine(cT);
  vec3 cTan = normalize(colSpine(min(cT + 0.02, 1.0)) - colSpine(max(cT - 0.02, 0.0)));
  vec3 cDir = normalize(cameraPosition - cP);
  // Seen along its own line (from under a column leaning over the eye) a ribbon turns on its edge:
  // its side is then the eye's own horizontal, and it thins away (vAxial).
  float cAx = abs(dot(cTan, cDir));
  vec3 cSide = normalize(mix(cross(cTan, cDir), cross(vec3(0.0, 1.0, 0.0), cDir), smoothstep(0.6, 0.95, cAx)) + vec3(0.0, 1e-5, 0.0));
  vAxial = cAx;
  vec3 cFace = normalize(cross(cSide, cTan));
  float cW = mix(iDim.y, iDim.z, pow(cT, 0.8)) * (aLayer > 0.5 ? 0.78 : 1.0);
  // The second sheet a little nearer the eye and narrower: the column has a body, not a face.
  cP += cSide * (aSide * cW * 0.5 + (aLayer > 0.5 ? 0.12 * cW : 0.0)) + cFace * (aLayer > 0.5 ? 0.2 : -0.1) * cW;
  // Lit as a round column is: the sun and the fire pick out one side.
  vec3 objectNormal = normalize(cSide * aSide * 0.8 + cFace * 0.6);
  // T-4631 ("smoke is thin leaning ribbons, and from the air it reads as flat streaks"): how many
  // billows up the column this point is. A billow is about half the column wide and the column
  // widens as it climbs, so the count is the height over the width summed up the column (for a
  // width growing evenly, a logarithm), not the height here over the width here: that ran the
  // noise slow where the column is widest and drew its upper half out in streaks.
  float cW0 = max(iDim.y, 1.0), cW1 = max(iDim.z, cW0 + 1.0), cWt = mix(cW0, cW1, pow(cT, 0.8));
  float cBill = iDim.x / (0.55 * (cW1 - cW0)) * log(cWt / cW0);
  vCol = vec4(aSide, cT, cBill, cW);
  vLook = vec4(iLook.xy, iLook.z + aLayer * 3.7, iLook.w);
`;
const COLUMN_FRAG = /* glsl */`
  {
    float u = vCol.x, t = vCol.y, W = max(vCol.w, 1.0);
    // A billow is about half the column wide, and swells as the column widens; the noise is
    // scrolled up through it in billows a second (never metres over a width that changes along
    // the column: that shears the billows into streaks), so they rise faster as they grow.
    float sd = fract(vLook.z * 0.137) * 19.0;
    vec3 q = vec3(u * 1.15 + sd, vCol.z - mod(uTime, 300.0) * 0.16, sd * 0.7 + uTime * 0.02);
    float n = ffbm(q);
    float n2 = fnoise(q * 2.6 + vec3(3.1, 0.0, 1.7));
    // Its edge worn by the billows, never a line; its foot rising out of the fire, its top
    // thinning away into the smoke pall.
    float body = smoothstep(0.0, 0.55, 1.0 - u * u + (n - 0.5) * 1.2 - 0.1);
    float foot = smoothstep(0.0, 0.05, t);
    float top = 1.0 - smoothstep(0.4 + 0.3 * n, 1.0, t);
    float dens = body * foot * top * (0.5 + 0.7 * n);
    // Thinned where the eye is in it or close (a column is not a wall in front of the face), and
    // where it is seen end on.
    float eyeD = length(vViewPosition);
    float a = clamp(dens * vLook.w * mix(1.0, 0.6, t), 0.0, 0.88) * smoothstep(0.35 * W, 1.6 * W, eyeD) * (1.0 - smoothstep(0.75, 0.97, vAxial));
    float dk = vLook.x;
    float shade = 0.4 * mix(mix(0.05, 0.13, 1.0 - dk), mix(0.15, 0.32, 1.0 - dk), smoothstep(0.0, 0.7, t));
    shade *= 0.7 + 0.6 * n2;
    diffuseColor.rgb *= vec3(shade * 1.05, shade, shade * 0.94);
    diffuseColor.a *= a;
    colGlow = vLook.y * exp(-t * 4.5) * (0.55 + 0.9 * n2) * a;
  }
`;

/**
 * Columns of smoke under `parent`. Each frame: `begin()`, `column(key, x, y, z, opts)` for every
 * fire that sends one up (opts: height, w0, w1, lean, dark, glow, density, score), then
 * `update(dt, camera)`. Keys carry a column from frame to frame (its fade, its eased size).
 */
export function createSmokeColumns(parent, { tier = 'full', budget: given = null, wind = new THREE.Vector3(0.7, 0, -0.7) } = {}) {
  const budget = given ?? frontBudget(tier);
  const cap = budget.columns, L = budget.layers, S = budget.segments;
  const group = new THREE.Group(); group.name = 'fire-front:columns'; parent?.add?.(group);
  const geo = new THREE.InstancedBufferGeometry();
  const at = [], side = [], layer = [], pos = [], idx = [];
  for (let l = 0; l < L; l++) {
    const o = l * (S + 1) * 2;
    for (let s = 0; s <= S; s++) {
      for (const sd of [-1, 1]) { at.push(s / S); side.push(sd); layer.push(l); pos.push(0, 0, 0); }
      if (s < S) { const a = o + s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map(() => 0), 3));
  geo.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  const iBase = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const iDim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iLook = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iBase', iBase); geo.setAttribute('iDim', iDim); geo.setAttribute('iLook', iLook);
  geo.instanceCount = 0;
  const uniforms = { uWind: { value: wind.clone().setY(0).normalize() }, uTime: { value: 0 }, uGain: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.name = 'fire_front_column';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = uniforms.uWind; shader.uniforms.uTime = uniforms.uTime; shader.uniforms.uGain = uniforms.uGain;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${COLUMN_COMMON_V}`)
      .replace('#include <beginnormal_vertex>', COLUMN_NORMAL_V)
      .replace('#include <begin_vertex>', 'vec3 transformed = cP;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uGain;\nvarying vec4 vCol;\nvarying vec4 vLook;\nvarying float vAxial;\n#define FIRE_OCTAVES ${budget.octaves}\n${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat colGlow = 0.0;\n${COLUMN_FRAG}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.33, 0.07) * colGlow * 0.8 * uGain;');
  };
  mat.customProgramCacheKey = () => `fire_front_column_v2_${budget.octaves}`;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.castShadow = false; mesh.receiveShadow = false; mesh.name = 'fire-front:columns';
  group.add(mesh);

  const live = new Map();   // key -> { k, want, x, y, z, height, w0, w1, lean, dark, glow, density, score, seed }
  let asked = [];
  let time = 0;
  const cam = new THREE.Vector3();
  const FIELDS = ['x', 'y', 'z', 'height', 'w0', 'w1', 'lean', 'dark', 'glow', 'density'];
  const api = {
    group, budget,
    begin() { asked = []; },
    column(key, x, y, z, { height = 80, w0 = 8, w1 = 40, lean = 1.2, dark = 0.8, glow = 0.5, density = 0.8, score = 1 } = {}) {
      if (!(height > 1) || !(density > 0.01)) return;
      asked.push({ key, x, y, z, height, w0, w1, lean, dark, glow, density, score });
    },
    update(dt, camera) {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      time += step;
      uniforms.uTime.value = time % 600;
      // The strongest asked for are wanted; the rest, and those no longer asked for, fade out.
      asked.sort((a, b) => b.score - a.score);
      for (const c of live.values()) c.want = false;
      const ease = 1 - Math.exp(-step / 1.2), fade = 1 - Math.exp(-step / 0.9);
      for (let i = 0; i < asked.length && i < cap; i++) {
        const a = asked[i];
        let c = live.get(a.key);
        if (!c) { c = { ...a, k: 0, seed: (Math.abs(Math.sin(a.x * 12.9898 + a.z * 78.233)) * 43758.5453) % 1 * 50 }; live.set(a.key, c); }
        else for (const f of FIELDS) c[f] += (a[f] - c[f]) * ease;
        c.want = true; c.score = a.score;
      }
      for (const [key, c] of live) {
        c.k += ((c.want ? 1 : 0) - c.k) * fade;
        if (!c.want && c.k < 0.01) live.delete(key);
      }
      // Far to near, as transparent things are drawn; only as many as the budget holds.
      if (camera) camera.getWorldPosition(cam);
      const list = [...live.values()].sort((a, b) => (b.want - a.want) || (b.k - a.k)).slice(0, cap);
      list.sort((a, b) => ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));
      list.forEach((c, i) => {
        iBase.setXYZ(i, c.x, c.y, c.z);
        iDim.setXYZW(i, c.height, c.w0, c.w1, c.lean);
        iLook.setXYZW(i, c.dark, c.glow, c.seed, clamp(c.density * c.k, 0, 1));
      });
      geo.instanceCount = list.length;
      if (list.length) { iBase.needsUpdate = true; iDim.needsUpdate = true; iLook.needsUpdate = true; }
      mesh.visible = list.length > 0;
    },
    /** The fire's light in the smoke, as city-fire.js gains its flames (a night's exposure wants less). */
    setGain(g) { uniforms.uGain.value = Number.isFinite(g) ? Math.max(0, g) : 1; },
    get count() { return geo.instanceCount; },
    clear() { live.clear(); asked = []; geo.instanceCount = 0; mesh.visible = false; },
    dispose() { group.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
  return api;
}

// ── the burnt ground ────────────────────────────────────────────────────────────────────────────
const GROUND_V = /* glsl */`
  attribute vec4 iLot;      // char 0..1, embers 0..1, ash 0..1, seed
  attribute float iBed;     // the fire still burning on the lot, 0..1
  varying vec4 vLot;
  varying float vBed;
  varying vec2 vLocal;
  varying vec2 vGW;
`;
const GROUND_F = /* glsl */`
  {
    // Square at its middle, ragged past the lot's edge; soot black, grey ash drifted in it.
    float r = max(abs(vLocal.x), abs(vLocal.y)) * 2.0;
    float n = ffbm(vec3(vGW * 0.09, vLot.w));
    float edge = 1.0 - smoothstep(0.5, 1.0, r + (n - 0.5) * 0.7);
    float ashy = smoothstep(0.55, 0.8, n) * 0.6 + vLot.z * 0.4;
    diffuseColor.rgb = mix(vec3(0.022, 0.02, 0.018), vec3(0.12, 0.115, 0.108), ashy);
    diffuseColor.a = edge * vLot.x * 0.94;
    float e = fnoise(vec3(vGW * 0.8, uTime * 0.25 + vLot.w)) * 0.6 + n * 0.55;
    float fl = 0.75 + 0.25 * fnoise(vec3(vGW * 2.3, uTime * 1.4));
    lotEmber = vLot.y * smoothstep(0.55, 0.95, e) * edge * fl;
    // Where it still burns, the lot and the yards and lanes round it are a bed of fire: from the
    // air the burning blocks join up into one front, the roofs between them black against it.
    // Near the eye the flames themselves stand there instead, and the street is not a lit floor.
    // T-4171 (PR 2846's leftover: "from the air the front still reads as clumps of flame at 120 m"):
    // the eye's height brings the fade in (uBedNear), so from over the roofs the blocks below are
    // one sheet too, not only those past 150 m.
    lotBed = vBed * edge * (0.3 + 0.7 * smoothstep(0.3, 0.8, e)) * fl * smoothstep(uBedNear.x, uBedNear.y, length(vViewPosition));
    diffuseColor.a = max(diffuseColor.a, lotBed * 0.85);
  }
`;

/** T-4171: where the bed of fire fades in, [from, to] metres from the eye, for an eye `alt` metres
 *  up: in the street (under 25 m) from 150 to 420 m, as T-4148 left it, the flames standing
 *  nearer; over the roofs (90 m and up) from 15 to 70 m, so the burning blocks under it join. */
export function bedFade(alt) {
  const t = clamp(((Number.isFinite(alt) ? alt : 0) - 25) / 65, 0, 1), k = t * t * (3 - 2 * t);
  return [150 + (15 - 150) * k, 420 + (70 - 420) * k];
}

/**
 * The burnt lots under `parent`, one instanced draw. Each frame (or when the fire moves):
 * `begin()`, `lot(x, y, z, sx, sz, yaw, char, embers, ash, seed, bed)` for each, then `commit()`,
 * and `update(dt)` every frame.
 */
export function createBurntGround(parent, { tier = 'full', budget: given = null } = {}) {
  const budget = given ?? frontBudget(tier);
  const cap = budget.lots;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const iLot = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iLot', iLot);
  const iBed = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iBed', iBed);
  const uTime = { value: 0 }, uGain = { value: 1 }, uBedNear = { value: new THREE.Vector2(...bedFade(0)) };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.name = 'fire_front_ground';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime; shader.uniforms.uGain = uGain; shader.uniforms.uBedNear = uBedNear;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GROUND_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLot = iLot; vBed = iBed; vLocal = position.xz;
        #ifdef USE_INSTANCING
          vGW = (instanceMatrix * vec4(position, 1.0)).xz;
        #else
          vGW = position.xz;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uGain;\nuniform vec2 uBedNear;\nvarying vec4 vLot;\nvarying float vBed;\nvarying vec2 vLocal;\nvarying vec2 vGW;\n#define FIRE_OCTAVES 3\n${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat lotEmber = 0.0;\nfloat lotBed = 0.0;\n${GROUND_F}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.25, 0.04) * lotEmber * lotEmber * 2.4 + vec3(1.0, 0.3, 0.05) * lotBed * 1.1 * min(uGain, 1.3);');
  };
  mat.customProgramCacheKey = () => 'fire_front_ground_v3';
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.name = 'fire-front:ground';
  parent?.add?.(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0, time = 0;
  return {
    mesh, budget,
    begin() { n = 0; },
    lot(x, y, z, sx, sz, yaw, char, embers, ash, seed, bed = 0) {
      if (n >= cap || !(char > 0.02 || bed > 0.02)) return false;
      m4.compose(p.set(x, y + 0.07, z), q.setFromAxisAngle(up, yaw), s.set(sx, 1, sz));
      mesh.setMatrixAt(n, m4);
      iLot.setXYZW(n, clamp(char, 0, 1), clamp(embers, 0, 1), clamp(ash, 0, 1), seed % 50);
      iBed.setX(n, clamp(bed, 0, 1));
      n++;
      return true;
    },
    /** Close a frame's list of lots (call after the lots, only when they were listed again). */
    commit() {
      mesh.count = n; mesh.visible = n > 0;
      if (n) { mesh.instanceMatrix.needsUpdate = true; iLot.needsUpdate = true; iBed.needsUpdate = true; }
    },
    update(dt) { if (Number.isFinite(dt) && dt > 0) time += Math.min(dt, 0.25); uTime.value = time % 600; },
    setGain(g) { uGain.value = Number.isFinite(g) ? Math.max(0, g) : 1; },
    /** T-4171: the eye's height over the ground, metres (bedFade). */
    setEye(alt) { uBedNear.value.set(...bedFade(alt)); },
    get count() { return mesh.count; },
    clear() { n = 0; mesh.count = 0; mesh.visible = false; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}
