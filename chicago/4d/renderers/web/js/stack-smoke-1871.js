// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * stack-smoke-1871.js — the smoke standing over the 1871 city's works (T-4629).
 *
 * The owner's walkthrough audit of 1871, 2026-12-24, on the McCormick reaper works and the North
 * Chicago Rolling Mill: "plain two-storey brick sheds with one or two stacks"; the ticket asks for
 * "the two works with their yards, stacks and smoke". The city's air was already smoky
 * (coal-smoke-1871.js, the haze round the eye) and the engines already smoked (trains-1871.js),
 * but no chimney did.
 *
 * WHAT IS DRAWN. Each stack a structure's record marks as smoking (its tower's `smoke`, listed by
 * tools/build_landmarks.py as `smoke_stacks` in data/landmarks/1871.json: where the stack's top
 * is, how wide its mouth, and how hard it smokes, 0..1) lets go a column of soft coal smoke:
 * camera-facing billboards in one instanced draw, dark at the stack's mouth, paler, wider and
 * thinner as they rise and drift down the wind. The scene's day is Sunday, 8 October 1871: a
 * works' fires are banked and its chimney smokes thinly, while a blast furnace is never let go
 * out and smokes as on any day; the record's rate says which.
 *
 * NO STATE. A puff's place is a function of the clock alone (its own phase in the column's
 * cycle), so nothing is simulated or stored, a paused clock holds the column still, and the
 * column is whole the moment it is first seen. The wind is the dry south-west wind of that
 * week (Colbert and Chamberlin; the scene's weather), steady, bent a little by each puff's own
 * wander.
 *
 * COST. One draw, no shadow, no depth write; stacks beyond RANGE_M of the eye draw nothing and
 * the puffs a stack keeps fall with the tier (PUFFS). Never during the fire or after it: the
 * works burn or stand cold then, and the fire's own smoke is the fire layers'.
 *
 * Everything here is a reconstruction (docs/LIBERTIES.md L-1871-landmarks-4629): that the works
 * smoked is certain, how much on that Sunday is not recorded.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js';

/** How far from the eye (m) a stack's smoke is drawn, by tier. */
export const RANGE_M = Object.freeze({ full: 1600, balanced: 1000, light: 520 });
/** Puffs in the column of a stack smoking at rate 1, by tier; a stack at rate r keeps at least MIN_PUFFS. */
export const PUFFS = Object.freeze({ full: 44, balanced: 26, light: 12 });
export const MIN_PUFFS = 5;
/** Seconds a puff lives at rate 1 (a thin smoke is gone sooner), and its rise and drift. */
export const LIFE_S = 22;
export const RISE_MPS = 2.6;
export const WIND_MPS = 2.2;
/** The wind's heading, degrees clockwise from north, that the smoke goes toward: north-east. */
export const WIND_TO_DEG = 42;
/** Most instances the one draw holds. */
export const CAP = 720;

const frac = (x) => x - Math.floor(x);
/** A fixed number in 0..1 for a puff (stack i, puff j, channel c). */
export const jitter = (i, j, c) => frac(Math.sin(i * 127.1 + j * 311.7 + c * 74.7) * 43758.5453);

/** How many puffs a stack of this rate keeps on this tier. */
export const puffsOf = (rate, tier) => Math.max(MIN_PUFFS, Math.round((PUFFS[tier] ?? PUFFS.full) * Math.min(1, Math.max(0, rate))));

/**
 * Where puff j of stack `s` (index i) is at clock t: { x, y, z, size, alpha, shade } in the scene's
 * frame (x east, y up, z south), over the stack's top at height `top` (m, world). `f` is its age 0..1.
 */
export function puffAt(s, i, j, n, t, top, windTo = WIND_TO_DEG) {
  const rate = Math.min(1, Math.max(0.05, s.rate ?? 0.5));
  const life = LIFE_S * (0.55 + 0.45 * rate);
  const f = frac(t / life + (j + jitter(i, j, 0)) / n);
  const age = f * life;
  const w = THREE.MathUtils.degToRad(windTo + (jitter(i, j, 1) - 0.5) * 16);
  // the smoke leaves the mouth going up and is bent over by the wind as it slows
  const rise = RISE_MPS * (0.7 + 0.5 * rate) * life * (1 - Math.pow(1 - f, 1.8)) / 1.8;
  const drift = WIND_MPS * age * (0.35 + 0.65 * f);
  const wander = (jitter(i, j, 2) - 0.5) * (0.6 + 5 * f);
  const mouth = Math.max(0.6, s.w_m ?? 1);
  return {
    x: s.e + Math.sin(w) * drift + Math.cos(w) * wander,
    y: top + 0.3 + rise + (jitter(i, j, 3) - 0.5) * 1.2 * f,
    z: -(s.n + Math.cos(w) * drift - Math.sin(w) * wander),
    size: mouth * 1.5 + (3 + 9 * rate) * Math.pow(f, 0.8) * (0.8 + 0.4 * jitter(i, j, 4)),
    // soft-coal smoke: near black and thick at the mouth, thinning as it spreads
    alpha: (0.5 + 0.4 * rate) * Math.min(1, f / 0.04) * Math.pow(1 - f, 1.3),
    shade: f,
  };
}

/**
 * The layer. `stacks()` returns the scene's smoking stacks ({ id, e, n, top_m, w_m, rate }, as
 * data/landmarks/1871.json lists them); `groundAt(e, n)` the ground's height under one.
 */
export function createStackSmoke1871({ stacks = () => [], groundAt = () => 0, detail = () => 'full', hidden = () => false,
  dark = null, pale = null, windTo = WIND_TO_DEG, document: dom = globalThis.document } = {}) {
  const group = new THREE.Group(); group.name = 'stack-smoke-1871';
  const texture = (() => {
    if (!dom) return null;
    const cv = dom.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const t = paintedOnce(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  alpha.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAlpha', alpha);
  const material = new THREE.MeshBasicMaterial({ name: '1871_stack_smoke', map: texture, transparent: true, depthWrite: false, color: 0xffffff });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  material.customProgramCacheKey = () => 'stack-smoke-1871';
  const mesh = new THREE.InstancedMesh(geometry, material, CAP);
  mesh.name = 'stack-smoke:puffs'; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 2;
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  const DARK = new THREE.Color(...(dark ?? [0.075, 0.07, 0.065])), PALE = new THREE.Color(...(pale ?? [0.25, 0.235, 0.215])), colour = new THREE.Color();
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const tops = new Map();        // stack id -> the world height of its top (its ground is read once)
  let clock = 0, drawn = 0, near = 0;

  return {
    group,
    /** Move the clock on by dt (s) unless paused, and lay this frame's puffs for the stacks near the eye. */
    update(dt, camera, { paused = false } = {}) {
      if (!paused) clock += Math.max(0, Math.min(dt, 0.25));
      const list = hidden() ? [] : stacks();
      const tier = PUFFS[detail()] ? detail() : 'full';
      const range = RANGE_M[tier], range2 = range ** 2, eye = camera.position;
      let k = 0; near = 0;
      list.forEach((s, i) => {
        const dx = s.e - eye.x, dz = -s.n - eye.z;
        const distance2 = dx * dx + dz * dz;
        if (distance2 > range2) return;
        // T-4888: let the whole column thin over the last tenth of the range before it drops out.
        const visibility = 1 - THREE.MathUtils.smoothstep(Math.sqrt(distance2), 0.9 * range, range);
        near += 1;
        let top = tops.get(s.id);
        if (top === undefined) { top = (groundAt(s.e, s.n) ?? 0) + s.top_m; tops.set(s.id, top); }
        const n = puffsOf(s.rate ?? 0.5, tier);
        for (let j = 0; j < n && k < CAP; j += 1) {
          const q = puffAt(s, i, j, n, clock, top, windTo);
          P.set(q.x, q.y, q.z); S.set(q.size, q.size, q.size);
          // T-4913. Light can leave several metres between puffs. Let the youngest
          // billow at the mouth until its successor starts to show, then ease it
          // into the wind. The preceding phase slot wraps next, at most 2/n later.
          if (tier === 'light' && q.shade < 2 / n + 0.10) {
            const next = (1 + jitter(i, j, 0) - jitter(i, (j + n - 1) % n, 0)) / n;
            const hold = 1 - THREE.MathUtils.smoothstep(q.shade, next + 0.01, next + 0.10);
            // Round off the expansion below twice the width even at narrow stacks.
            const rise = q.y - top;
            const height = q.size * (1 + Math.tanh(rise / q.size));
            const reach = 0.35 * height;
            P.x += (s.e - q.x) * 0.88 * hold;
            P.z += (-s.n - q.z) * 0.88 * hold;
            P.y += (reach * Math.tanh(rise / reach) - rise) * hold;
            S.y += (height - q.size) * hold;
          }
          M.compose(P, camera.quaternion, S);
          mesh.setMatrixAt(k, M);
          mesh.setColorAt(k, colour.copy(DARK).lerp(PALE, q.shade));
          alpha.setX(k, q.alpha * visibility);
          k += 1;
        }
      });
      mesh.count = drawn = k;
      mesh.visible = k > 0;
      if (k) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; alpha.needsUpdate = true; }
    },
    /** For the console and the tests: the stacks listed, those near the eye, and the puffs drawn. */
    census: () => ({ stacks: stacks().length, near, puffs: drawn, clock }),
    /** A stack's ground is read again (the terrain or the detail changed). */
    reset() { tops.clear(); },
    dispose() { geometry.dispose(); material.dispose(); texture?.dispose(); },
  };
}
