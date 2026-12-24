// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-glow.js — T-4323 (People H38): the burning district's glow on a person, built figure
 * and crowd alike, so nobody changes brightness where the crowd hands them to a whole figure.
 *
 * BEFORE. On the 1871 fire night the crowd (crowd.js, T-3816) took an emitted share of the
 * district's glow on its own colours (`uCrowdGlow`, orange, x its wrap toward the fire: T-3816
 * and the 2026-12-05 playtest at the Court House), on its middle bodies, its cards and its loads.
 * The whole figures (humans.js) never did: they took only what every lit material takes (the
 * fire's directional light, city-fire.js glowLight, and the lamps', windows' and burning
 * buildings' map, figure-light.js), and the crowd takes those too. So a walker the crowd hands
 * to a whole figure as they come near (crowd-walkers.js, inside the middle tier's 28 m edge;
 * back to the crowd past BACK_M, 40 m) went darker the moment the figure stood, and lit up again
 * when they were given back: the actor-to-crowd mismatch the 2026-12-15 people audit names
 * (H38: "Match actor and crowd lighting at transitions").
 *
 * AFTER. The glow is one shader chunk and one pair of uniforms, here, shared by both: crowd.js
 * adds it to its bodies, cards and loads as before (the same text, so their frames are the ones
 * drawn before), and humans.js adds it to every piece of a street figure (`glowFigure`, chained
 * after figure-light.js's hook). Whatever draws the person, the glow on their colour is the
 * same number from the same uniform. Black (nothing added) whenever the fire is out, so every
 * other night and every day is unchanged.
 *
 * What it costs: no texture, no buffer, no light. Two shared uniforms and five instructions in
 * the street figures' fragment programs; every street figure's material takes it, so their
 * programs keep their count (the key gains `|fire-glow-v1` for all of them alike). A figure in
 * a room (humans.js roomLight) is left without it: the glow is the sky's, out of doors.
 */
import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';

export const FIRE_GLOW_PATCH = 'fire-glow-v1';
/** The glow's colour at full strength (linear, x the district's 0..1 glow): crowd.js T-3816's. */
export const GLOW_RGB = Object.freeze([1.1, 0.55, 0.22]);
/** With a way to the fire: the far side keeps `back`, the side facing it gains up to `face`. */
export const GLOW_WRAP = Object.freeze({ back: 0.35, face: 1.05 });

/**
 * T-3816: the district's glow (linear colour; black when the fire is out). One object shared by
 * every patched program, so one write relights every person. crowd.js re-exports it.
 */
export const CROWD_GLOW = { value: new THREE.Color(0, 0, 0) };
/**
 * Which way the fire lies (world, level, unit; zero: no way, the light even all round). The
 * 2026-12-05 playtest at the Court House found the people "flat" in the firelight: an even
 * emitted share has no lit side. With a way, the side turned to the fire takes more of it and
 * the far side less (a wrap, never black).
 */
export const CROWD_GLOW_DIR = { value: new THREE.Vector3(0, 0, 0) };

/** Set the glow: `k` 0..1 of the burning district's, `toward` ({ x, z }, world) the way to it or null. */
export function setFireGlow(k = 0, toward = null) {
  const g = Math.max(0, Math.min(1, Number(k) || 0));
  CROWD_GLOW.value.setRGB(GLOW_RGB[0] * g, GLOW_RGB[1] * g, GLOW_RGB[2] * g);
  const L = toward ? Math.hypot(toward.x, toward.z) : 0;
  if (L > 1) CROWD_GLOW_DIR.value.set(toward.x / L, 0, toward.z / L); else CROWD_GLOW_DIR.value.set(0, 0, 0);
  return g;
}

const num = (x) => String(x);
/** The chunk, after <emissivemap_fragment> (diffuseColor and the view-space normal are final). */
export const FIRE_GLOW_GLSL = `{ float chiWrap = 1.0;
  if (dot(uCrowdGlowDir, uCrowdGlowDir) > 0.25) chiWrap = ${num(GLOW_WRAP.back)} + ${num(GLOW_WRAP.face)} * max(dot(normal, normalize((viewMatrix * vec4(uCrowdGlowDir, 0.0)).xyz)), 0.0);
  totalEmissiveRadiance += diffuseColor.rgb * uCrowdGlow * chiWrap; }`;
const DECLARE = 'uniform vec3 uCrowdGlow;\nuniform vec3 uCrowdGlowDir;';
const LIT = /#define (STANDARD|LAMBERT|PHONG|TOON)\b/;

/**
 * The chunk's own arithmetic on the CPU, for one fragment: `albedo` [r, g, b] (diffuseColor),
 * `n` its unit normal and `dir` the way to the fire, both in world space (the shader turns the
 * way into view space beside a view-space normal: the same dot product), `glow` [r, g, b].
 */
export function fireGlowRadiance(albedo, n, glow = CROWD_GLOW.value.toArray(), dir = CROWD_GLOW_DIR.value.toArray()) {
  let wrap = 1;
  const d2 = dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2];
  if (d2 > 0.25) {
    const L = Math.sqrt(d2);
    wrap = GLOW_WRAP.back + GLOW_WRAP.face * Math.max((n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]) / L, 0);
  }
  return [albedo[0] * glow[0] * wrap, albedo[1] * glow[1] * wrap, albedo[2] * glow[2] * wrap];
}

/**
 * Add the glow to a lit material's shader as it is being written (inside an onBeforeCompile).
 * Returns whether it was added: not to an unlit shader, not twice.
 */
export function fireGlowShader(shader) {
  const f = shader.fragmentShader;
  if (!LIT.test(f) || !f.includes('#include <emissivemap_fragment>') || !f.includes('#include <common>') || f.includes('uniform vec3 uCrowdGlow;')) return false;
  shader.uniforms.uCrowdGlow = CROWD_GLOW;
  shader.uniforms.uCrowdGlowDir = CROWD_GLOW_DIR;
  shader.fragmentShader = f
    .replace('#include <common>', `#include <common>\n${DECLARE}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FIRE_GLOW_GLSL}`);
  return true;
}

const glowing = new WeakSet();
const LIT_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial']);

/**
 * Patch one material so it takes the district's glow: chained over whatever hook it has (as
 * figure-light.js lightMaterial is), its program key naming the chain. Unlit, invisible and
 * already-patched materials are left. Marked in a WeakSet, never userData (clone() copies it).
 */
export function glowMaterial(material) {
  if (!material || glowing.has(material) || !LIT_TYPES.has(material.type) || material.visible === false) return material;
  glowing.add(material);
  const batchHooks = captureHooks(material);
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    fireGlowShader(shader);
  };
  material.customProgramCacheKey = () => `${priorKey}|${FIRE_GLOW_PATCH}`;
  registerPatch(material, batchHooks, FIRE_GLOW_PATCH, { patch: FIRE_GLOW_PATCH, priorKey });
  material.needsUpdate = true;
  return material;
}

/** Every lit material under `root` (a street figure). Returns how many were new. */
export function glowFigure(root) {
  let n = 0;
  root?.traverse?.((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    for (const m of [].concat(o.material ?? [])) if (m && !glowing.has(m) && glowMaterial(m) && glowing.has(m)) n++;
  });
  return n;
}
export const isGlowing = (material) => glowing.has(material);
