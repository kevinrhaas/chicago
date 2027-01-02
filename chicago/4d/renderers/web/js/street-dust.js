// SPDX-License-Identifier: GPL-3.0-or-later
// Dust off a dry earth street, behind the hooves and under the tyres.
//
// Each puff is a flattened ball of dust, thickest at its middle. The shader works
// out how much dust a line of sight passes through before it meets the ground,
// so a puff has no outline and no seam where it touches the road. Many thin ones
// overlap into a low veil. A puff lifts, slows, spreads and goes with the wind
// from its birth alone (the vertex shader's arithmetic), so a frame with nothing
// new costs one uniform. Amounts, sizes and lifetimes are reconstructed.
import * as THREE from 'three';

/** Dry pulverised earth, paler than the road it came off (linear reflectance). */
export const DUST_ALBEDO = Object.freeze([.43, .355, .27]);
/** And off 1871's yellow clay (street-surfaces-1871.js). */
export const CLAY_ALBEDO = Object.freeze([.5, .345, .205]);
export const DUST = Object.freeze({
  full:{ cap:112, reach_m:44, movers:4 }, coarse:{ cap:28, reach_m:16, movers:1 },
  /** metres of road between two puffs from a tyre */
  tyre_m:.55,
  /** dust per metre of a fresh puff at full strength (optical depth) */
  thick:14,
});

/** A hoof's bone or a wheel's hub stands no further than this over the road it is on. */
export const TOUCH_M = 1.1;
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*(3-2*t); };
/** How much a pace raises: a little at a walk, all of it from a good trot. */
export const paceLift = v => .66 + .22*ease(1.2, 3.2, v);
/** Dry enough to rise: none while the ground is wet, snowed on or still drying. */
export const dryness = ({ wet = 0, puddles = 0, snow = 0, rain = 0 }) =>
  rain > 0 || puddles > .001 ? 0 : (1 - ease(.01, .09, wet)) * (1 - ease(.02, .2, snow));

const VERTEX = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aAt, aGo, aHow;
uniform float uNow, uThick;
varying vec3 vWay, vRay, vEye;
varying vec4 vPuff;
void main() {
  float age = uNow - aAt.w, u = aHow.z > 0. ? age / aHow.z : 2.;
  gl_Position = vec4(2., 2., 2., 1.);
  vWay = vRay = vEye = vec3(0.); vPuff = vec4(0.);
  #ifdef USE_FOG
    vFogDepth = 0.;
  #endif
  if (u <= 0. || u >= 1.) return;
  // Thrown, then held back by the air and carried off at the air's own pace.
  float slow = .38 * (1. - exp(-age / .38));
  vec3 at = aAt.xyz;
  at.xz += aGo.xy * slow + aGo.zw * (age - slow);
  float grow = 1. - exp(-2.6 * u), w = mix(.13, aHow.x, grow), h = mix(.07, aHow.y, grow);
  float rise = mix(.25, .8, grow);
  vec3 middle = at + vec3(0., h * rise, 0.), to = middle - cameraPosition;
  float d = length(to);
  vec3 f = to / d, side = normalize(vec3(-f.z, 0., f.x) + vec3(1e-5, 0., 0.)), up = cross(side, f);
  // Stand the drawn square in front of the ball, so the road never cuts it.
  float k = 1. - min(1.7 * w, .6 * d) / d;
  vec2 reach = 2.15 * vec2(w, sqrt(h*h*(1. - f.y*f.y) + w*w*f.y*f.y));
  vec3 shape = vec3(w, h, w);
  vWay = (to + 2. * (side * position.x * reach.x + up * position.y * reach.y)) * k;
  vEye = -to / shape;
  vRay = vWay / shape;
  float amount = floor(aHow.w) / 1000.;
  // Mass thins as it spreads. Ease both ends of its life, and leave the lens clear.
  vPuff = vec4(amount * uThick * .0091 / (w*h) * smoothstep(0., .08, u) * (1. - smoothstep(.3, 1., u)) * smoothstep(.5, 2.2, d),
    fract(aAt.w * 7.13 + aAt.x * 3.7) * 61., -rise, fract(aHow.w));
  vec4 mvPosition = viewMatrix * vec4(middle, 1.);
  #include <fog_vertex>
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + vWay, 1.);
}`;

const FRAGMENT = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform vec3 uSun, uSky, uSunWay;
varying vec3 vWay, vRay, vEye;
varying vec4 vPuff; // thickness per metre, seed, the ground under it, the sun's share
float h21(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main() {
  // exp(-r*r) summed along the sight line, from the eye to the ground it meets.
  float a = dot(vRay, vRay), b = dot(vEye, vRay) / a, c = dot(vEye, vEye) - b*b*a;
  if (c > 4.6) discard;
  float meets = vRay.y < -1e-5 ? (vPuff.z - vEye.y) / vRay.y : 1e3;
  float path = .8862 / sqrt(a) * length(vWay) * (1. + tanh(clamp(1.2 * sqrt(a) * (meets + b), -9., 9.))) * max(0., exp(-c) - .01);
  // Uneven, drawn out flat, and never the same twice.
  vec3 q = vEye - vRay * b;
  float grain = .6*n21(q.xz*1.1 + q.y*vec2(1.3,.7) + vPuff.y) + .4*n21(q.xy*2.6 + q.z + vPuff.y*1.7);
  float alpha = 1. - exp(-vPuff.x * path * mix(.2, 1.8, grain));
  if (alpha < .002) discard;
  // Dust scatters mostly onward, so it is brighter looking toward the sun.
  float mu = dot(normalize(vWay), uSunWay);
  float onward = .45 + .3 * pow(.75 / (1.25 - mu), 1.5);
  gl_FragColor = vec4(uSky + uSun * onward * vPuff.w, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** The one drawn batch: made when the first puff rises, never before. */
function batch(cap) {
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position);
  for (const name of ['aAt', 'aGo', 'aHow'])
    geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(4*cap), 4).setUsage(THREE.DynamicDrawUsage));
  geo.instanceCount = cap;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name:'street-dust', transparent:true, depthWrite:false, fog:true,
    // Alpha in the frame carries Ultra's surface marks; leave it alone.
    blending:THREE.CustomBlending, blendEquation:THREE.AddEquation,
    blendSrc:THREE.SrcAlphaFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
    uniforms:{ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uNow:{ value:0 }, uThick:{ value:DUST.thick },
      uSun:{ value:new THREE.Color() }, uSky:{ value:new THREE.Color() }, uSunWay:{ value:new THREE.Vector3(0,1,0) } },
    vertexShader:VERTEX, fragmentShader:FRAGMENT,
  }));
  mesh.name = 'street-dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 40; // over the roads laid as decals, and the walks and bridges over them
  mesh.visible = false;
  return mesh;
}

/**
 * @param {object} o
 * @param {THREE.Object3D} o.group where the batch goes once there is dust
 * @param {(e:number, n:number) => number} o.heightAt the road's own height
 * @param {(e:number, n:number) => {dust:number}} o.earth street-earth.js
 * @param {(x:number, z:number) => number} [o.sunAt] the sun's share there, 0 in a building's shade
 * @param {(x:number, z:number, out:object) => void} [o.air] the wind over the road (m/s, scene x and z)
 */
export function createStreetDust({ group, heightAt, earth, coarse = false, sunAt = () => 1, air = null, albedo = DUST_ALBEDO }) {
  const size = coarse ? DUST.coarse : DUST.full;
  const ends = new Float64Array(size.cap), rolled = new Map();
  const wind = { x:0, z:0 };
  let mesh = null, now = 0, next = 0, last = 0, dry = 0, seed = 4953, disposed = false, dirty = false;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
  const stats = { raised:0, refused:0, live:0 };

  function raise(x, z, from, vx, vz, { amount, wide, high, life }) {
    const n = -z, loose = earth(x, n).dust;
    const strength = amount * loose * dry;
    if (!(strength > .01)) return false;
    const y = heightAt(x, n);
    if (!(Math.abs(from - y) < TOUCH_M)) return false; // on a bridge over it, or in the tunnel under it
    // A puff still in the air is never cut short for a new one.
    let slot = -1;
    for (let i = 0; i < size.cap; i++) { const k = (next + i) % size.cap; if (ends[k] <= now) { slot = k; break; } }
    if (slot < 0) { stats.refused++; return false; }
    next = (slot + 1) % size.cap;
    if (!mesh) { mesh = batch(size.cap); group.add(mesh); }
    wind.x = wind.z = 0;
    air?.(x, z, wind);
    const { aAt, aGo, aHow } = mesh.geometry.attributes;
    aAt.setXYZW(slot, x, y, z, now);
    aGo.setXYZW(slot, vx, vz, wind.x*(.8+.4*random()), wind.z*(.8+.4*random()));
    aHow.setXYZW(slot, wide, high, life, Math.round(1000*strength) + .98*Math.min(1, Math.max(0, sunAt(x, z))));
    ends[slot] = now + life; last = Math.max(last, ends[slot]);
    stats.raised++; dirty = true;
    return true;
  }
  return {
    stats, reach_m:size.reach_m, movers:size.movers,
    get mesh() { return mesh; },
    get active() { return last > now; },
    /** A hoof has come down. It throws a little dust back and out. */
    hoof(m, x, z, yaw, speed, from) {
      if (!(dry > 0)) return;
      const k = paceLift(speed), back = .25*speed*(.6+.8*random()), out = (random()-.5)*1.1*k, s = Math.sin(yaw), c = Math.cos(yaw);
      raise(x - .06*s, z - .06*c, from, -back*s + out*c, -back*c - out*s,
        { amount:k*(.7+.6*random()), wide:.3+.55*k*(.7+.6*random()), high:.05+.33*k*k*(.6+.8*random()), life:1.3+1.9*k*(.7+.6*random()) });
    },
    /** A tyre has rolled `step` metres: an even thin trail, one puff each tyre_m. */
    wheel(m, x, z, yaw, speed, side, step, from) {
      if (!(dry > 0) || m.rails) return;
      const key = m.id, gone = (rolled.get(key) ?? 0) + step/4;
      if (gone < DUST.tyre_m*(coarse ? 2 : 1)/4) { rolled.set(key, gone); return; }
      rolled.set(key, 0);
      const k = paceLift(speed), s = Math.sin(yaw), c = Math.cos(yaw), drag = .35*speed;
      raise(x - .2*s, z - .2*c, from, drag*s + side*.25*random()*c, drag*c - side*.25*random()*s,
        { amount:.75*k*(.6+.8*random()), wide:.35+.5*k*(.7+.6*random()), high:.05+.32*k*k*(.6+.8*random()), life:1.5+1.9*k });
    },
    /** Once a frame, before the contacts. `state`: the ground's wet, puddles, snow and the rain falling. */
    begin(dt, state) { now += dt; dry = disposed ? 0 : dryness(state); return dry > 0; },
    /** After them. `light`: { light, fill, fillK }: the sun, the sky's fill (world.js skyFill) and its share now. */
    finish(light) {
      if (rolled.size > 64) rolled.clear();
      if (!mesh) return;
      const showing = last > now;
      mesh.visible = showing;
      if (!showing) return;
      const u = mesh.material.uniforms;
      u.uNow.value = now;
      if (dirty) {
        dirty = false;
        for (const name of ['aAt', 'aGo', 'aHow']) mesh.geometry.attributes[name].needsUpdate = true;
      }
      if (light?.light) {
        const { color, intensity } = light.light, fill = light.fill, e = light.fillK ?? 1;
        u.uSunWay.value.copy(light.light.position).sub(light.light.target.position).normalize();
        const [r, g, b] = albedo, k = intensity/Math.PI, sky = e/Math.PI;
        u.uSun.value.r = r*color.r*k; u.uSun.value.g = g*color.g*k; u.uSun.value.b = b*color.b*k;
        u.uSky.value.r = r*(fill?.[0] ?? 1)*sky; u.uSky.value.g = g*(fill?.[1] ?? 1)*sky; u.uSky.value.b = b*(fill?.[2] ?? 1)*sky;
      }
    },
    /** Gone at once: indoors, hidden, a jump in place or time. */
    clear() { ends.fill(0); last = 0; rolled.clear(); if (mesh) { mesh.geometry.attributes.aHow.array.fill(0); dirty = true; mesh.visible = false; } },
    dispose() { disposed = true; if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null; } },
  };
}
