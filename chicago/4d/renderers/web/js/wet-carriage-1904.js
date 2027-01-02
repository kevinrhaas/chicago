// SPDX-License-Identifier: GPL-3.0-or-later
// T-4841. A narrow tyre throws water sideways and back. An iron shoe
// displaces the film on a wet street, leaving a short-lived dark print.
// T-4957: first drawn for the 1904 carriage, now for every team, rider and car,
// wherever its year draws puddles. street-contacts.js says where they touch.
// Sizes, speeds and lifetimes are estimates (L-weather-auto-4035).
import * as THREE from 'three';
import { WET_UNIFORMS } from './rain-wet.js';
import { onDaylight } from './time-of-day.js';
import { TOUCH_M } from './street-dust.js';

// Match the two broad hollows of rain-wet.js. Sample only inside the pool
// (the fine bank noise can shift the edge by at most .0495). Round as in
// highp GLSL before taking the fractional part of the hash.
const f = Math.fround, fract = n => n - Math.floor(n);
function hash(i, j) {
  const a = fract(f(i * f(.1031))), b = fract(f(j * f(.1030)));
  const d = f(f(a * f(b + f(33.33))) + f(b * f(a + f(33.33))));
  const x = f(a + d), y = f(b + d);
  return fract(f(f(x + y) * x));
}
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = THREE.MathUtils.smoothstep(x - i, 0, 1), v = THREE.MathUtils.smoothstep(z - j, 0, 1);
  const lerp = THREE.MathUtils.lerp;
  return lerp(lerp(hash(i,j), hash(i+1,j), u), lerp(hash(i,j+1), hash(i+1,j+1), u), v);
}
export function wheelInPool(x, z, water, level = .945) {
  return water > .001 && .62 * noise(x*.26, z*.26) + .38 * noise(x*.77 + 7.3, z*.77 + 7.3)
    > level - .27 * water;
}
// Any water at all, the pool's shallow edge included (rain-wet.js starts it here).
const SHALLOW = .86;

const gravity = 9.81;
function batch(capacity) {
  // One draw shared by all nearby teams. The droplet quads face the eye.
  // The horseshoes lie flat and keep the team's heading at contact.
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  geo.instanceCount = 0;
  for (const key of ['centre','shape']) geo.setAttribute(key,
    new THREE.InstancedBufferAttribute(new Float32Array(4 * capacity),4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    polygonOffset:true, polygonOffsetFactor:-10, polygonOffsetUnits:-40, // over the roads' own (streets.js)
    uniforms:{ light:{value:1} },
    vertexShader:`
      attribute vec4 centre, shape;
      varying vec2 vLocal;
      varying float vAlpha;
      void main(){
        vLocal = position.xy * 2.;
        vAlpha = centre.w;
        vec2 offset = position.xy * shape.xy;
        vec4 p = modelViewMatrix * vec4(centre.xyz, 1.);
        if (vAlpha < 0.) {
          vec2 step = mat2(shape.z, -shape.w, shape.w, shape.z) * offset;
          p += modelViewMatrix * vec4(step.x, 0., step.y, 0.);
        } else p.xy += offset;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader:`
      uniform float light;
      varying vec2 vLocal;
      varying float vAlpha;
      void main(){
        float d = length(vLocal);
        float mask = 1. - smoothstep(.65, 1., d);
        vec3 ink = vec3(.61,.74,.83);
        if (vAlpha < 0.) {
          float shoe = smoothstep(.38,.61,d) * smoothstep(-.65,-.39,vLocal.y);
          mask *= .32 + .68 * shoe;
          ink = vec3(.027,.020,.015);
        }
        gl_FragColor = vec4(ink * light, mask * abs(vAlpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'wet-carriage';
  mesh.frustumCulled = false;
  mesh.renderOrder = 41; // over the roads laid as decals (1871), and the dust
  return mesh;
}

/**
 * @param {object} o
 * @param {(e:number, n:number) => {pool:boolean, film:boolean}} [o.earth] street-earth.js:
 *   whether puddles are drawn there, and whether a wet shoe marks it
 * @param {boolean} [o.hoofSpray] a hoof in a pool throws water, and leaves no mark on it
 */
const EVERYWHERE = Object.freeze({ pool:true, film:true });
export function createWetCarriage({group, heightAt, earth = () => EVERYWHERE, hoofSpray = true, coarse = false}) {
  const wet = WET_UNIFORMS.chiWetP.value;
  const radius = coarse ? 11 : 18;
  const drops = coarse ? 48 : 112, prints = coarse ? 22 : 44;
  const slots = Array.from({length:drops + prints}, () => ({end:0}));
  let time = 0, nextDrop = 0, nextPrint = 0, mesh, unsubscribe, active = false, disposed = false;
  let seed = 4840;
  function random() { seed = (Math.imul(1664525,seed)+1013904223) >>> 0; return seed / 4294967296; }
  function reset() {
    active = false;
    for (const p of slots) p.end = 0;
    if (mesh) { mesh.visible = false; mesh.geometry.instanceCount = 0; }
  }
  function splash(m, x0, z0, from, angle, speed, side, count, top = 1.75, fine = 1) {
    // The 1933 cars keep to carriageways that all hold water, and know their height.
    if (!wheelInPool(x0,z0,wet.y) || !(m.car || earth(x0,-z0).pool)) return;
    const y = m.y ?? heightAt(x0, -z0);
    if (!(Math.abs(from - y) < TOUCH_M)) return;
    const c = Math.cos(angle), s = Math.sin(angle), pace = Math.min(top,speed);
    for (let i = 0; i < count; i++) {
      const across = (side || (i%2 ? -1 : 1)) * (.24 + random() * .63) * pace, back = random() * pace * .57;
      const rise = (.47 + .68 * random()) * pace;
      const p = slots[nextDrop++ % drops];
      p.t = time; p.end = time + 2*rise/gravity; p.r = (.013 + .027*random()) * fine;
      p.x = x0; p.z = z0; p.y = y + .012;
      p.dx = across*c - back*s; p.dz = -across*s - back*c; p.dy = rise;
    }
  }
  function draw(camera) {
    let n = 0;
    for (const p of slots) {
      if (time >= p.end) continue;
      const t = time - p.t, mark = !p.r;
      if (!mark && wet.y <= .001) { p.end = 0; continue; }
      const x = mark ? p.x : p.x + t*p.dx, z = mark ? p.z : p.z + t*p.dz;
      const y = mark ? p.y : p.y + t*(p.dy - .5*gravity*t);
      const distance = Math.hypot(x-camera.x, y-camera.y, z-camera.z);
      if (distance >= radius) continue;
      if (!mesh) {
        mesh = batch(slots.length); group.add(mesh);
        unsubscribe = onDaylight(({display = 1}) => { mesh.material.uniforms.light.value = display; });
      }
      const fade = (1-THREE.MathUtils.smoothstep(distance,radius*.7,radius))
        * THREE.MathUtils.smoothstep(p.end-time,0,mark ? 1.1 : .060);
      const {centre,shape} = mesh.geometry.attributes;
      centre.setXYZW(n,x,y,z,fade * (mark ? -p.ink*wet.x : .85*wet.y));
      if (mark) shape.setXYZW(n,.155,.18,p.c,p.s);
      else shape.setXYZW(n,p.r,p.r*(1+.57*Math.abs(p.dy-gravity*t)),0,0);
      n++;
    }
    if (!mesh) return;
    mesh.geometry.instanceCount = n; mesh.visible = n > 0;
    if (n) {
      mesh.geometry.attributes.centre.needsUpdate = true;
      mesh.geometry.attributes.shape.needsUpdate = true;
    }
  }
  return {
    reach_m: radius + 5,
    /** Once a frame, before the contacts. False while nothing could splash or mark. */
    begin(dt, options = {}) {
      if (disposed) return false;
      if (wet.x <= .01 || options.hidden || options.reducedMotion) {
        if (active) reset();
        return false;
      }
      if (options.paused || !(dt > 0)) return false;
      if (dt > .125) { reset(); return false; }
      active = true; time += dt;
      return true;
    },
    wheel(m, x, z, yaw, speed, side, step, from) {
      // A rubber tyre at a car's pace throws a higher, wider sheet.
      if (!m.rails) splash(m, x, z, from, yaw, speed, side, coarse ? 3 : 5, m.car ? 2.6 : 1.75);
    },
    hoof(m, x, z, yaw, speed, from) {
      const at = earth(x,-z);
      if (!at.film) return;
      const y = heightAt(x,-z);
      if (!(Math.abs(from - y) < TOUCH_M)) return;
      // A hoof leaves its mark on the wet road, and throws water where it stands.
      if (hoofSpray && at.pool && wheelInPool(x,z,wet.y,SHALLOW)) { splash(m, x, z, from, yaw, .7 + .3*speed, 0, coarse ? 4 : 9, 1.75, .7); return; }
      const p = slots[drops + nextPrint++ % prints];
      p.t = time; p.end = time + 2.1; p.x = x; p.z = z; p.y = y + .006; p.r = 0;
      p.c = Math.cos(yaw); p.s = Math.sin(yaw);
      p.ink = at.pool && hoofSpray ? .42 : .79; // earth is already dark when wet
    },
    finish(camera) { if (active && !disposed) draw(camera); },
    dispose() {
      disposed = true; reset(); unsubscribe?.();
      if (mesh) { mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose(); }
    },
  };
}
