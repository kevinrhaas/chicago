/**
 * fire-lights.js — the Great Fire's four lights, dark until something burns (1871).
 *
 * three builds a material's program for the number of lights of each kind in the scene, so the
 * fire's lights coming in ask every lit material for a second program, and it keeps the first.
 * A computer builds that second set ahead, eight seconds after the welcome (program-warm.js
 * prewarmLights). On Kevin's iPhone (four logs, 2026-12-25 to 27) the drawing context was lost
 * 45 to 50 s after 1871 was ready: a phone made to say it links in parallel, as an iPhone does,
 * went from 210 programs to 375 in that half minute, and iOS holds every one in the process it
 * ends when a page's graphics outgrow it. So a phone has these lights in the scene from the
 * boot, at no strength: one set of programs is built, the fire finds its own lights already
 * there, and nothing is relinked when it comes. No strength adds nothing to a pixel.
 *
 * city-fire.js moves them and gives them their strength.
 */
import * as THREE from 'three';

/** The lit smoke's light from the whole sky, and from the street's own red below (T-4631). */
export const FILL_SKY = 0xffa866, FILL_GROUND = 0x55260e;

/** @returns {{ rig: THREE.Group, points: THREE.PointLight[], glow: THREE.DirectionalLight, fill: THREE.HemisphereLight }} */
export function createFireLights() {
  const rig = new THREE.Group(); rig.name = 'city-fire:lights';
  // Upload passes must keep the light count identical to the world draw.
  // This group carries only lights and the directional light's target.
  rig.userData.uploadLightRig = true;
  const glow = new THREE.DirectionalLight(0xff7e3a, 0);
  glow.name = 'city-fire:glow'; glow.castShadow = false;
  const fill = new THREE.HemisphereLight(FILL_SKY, FILL_GROUND, 0);
  fill.name = 'city-fire:fill';
  const points = [0, 1].map((i) => {
    const l = new THREE.PointLight(0xff8a3a, 0, 420, 2);
    l.name = `city-fire:light:${i}`; l.castShadow = false;
    return l;
  });
  rig.add(glow, glow.target, fill, ...points);
  return { rig, points, glow, fill };
}
