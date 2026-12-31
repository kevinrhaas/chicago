// SPDX-License-Identifier: GPL-3.0-or-later
// T-4841. A narrow tyre throws water sideways and back. An iron shoe
// displaces the film on a wet street, leaving a short-lived dark print.
// Sizes, speeds and lifetimes are estimates (L-weather-auto-4035).
import * as THREE from 'three';
import { createHoofContactEvents } from './hoof-contact-events.js';
import { WALK_TOP_M_S } from './horse-rig.js';
import { WET_UNIFORMS } from './rain-wet.js';
import { onDaylight } from './time-of-day.js';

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
export function wheelInPool(x, z, water) {
  return water > .001 && .62 * noise(x*.26, z*.26) + .38 * noise(x*.77 + 7.3, z*.77 + 7.3)
    > .945 - .27 * water;
}

const WHEELS = ['rear_left', 'rear_right', 'front_left', 'front_right'];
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
  mesh.name = 'wet-carriage-1904';
  mesh.frustumCulled = false;
  return mesh;
}

export function createWetCarriage({group, heightAt, coarse = false}) {
  const wet = WET_UNIFORMS.chiWetP.value;
  const contacts = createHoofContactEvents(), hub = new THREE.Vector3();
  const tracks = new Map(), radius = coarse ? 11 : 18;
  const drops = coarse ? 48 : 112, prints = coarse ? 22 : 44;
  const slots = Array.from({length:drops + prints}, () => ({end:0}));
  let time = 0, nextDrop = 0, nextPrint = 0, mesh, unsubscribe, active = false, disposed = false;
  let seed = 4840;
  function random() { seed = (Math.imul(1664525,seed)+1013904223) >>> 0; return seed / 4294967296; }
  function reset() {
    active = false; tracks.clear(); contacts.reset();
    for (const p of slots) p.end = 0;
    if (mesh) { mesh.visible = false; mesh.geometry.instanceCount = 0; }
  }
  function splash(h, angle, speed, side) {
    if (!wheelInPool(h.x,h.z,wet.y)) return;
    const y = heightAt(h.x, -h.z);
    if (!Number.isFinite(y)) return;
    const c = Math.cos(angle), s = Math.sin(angle), pace = Math.min(1.75,speed);
    for (let i = 0; i < (coarse ? 3 : 5); i++) {
      const across = side * (.24 + random() * .63) * pace, back = random() * pace * .57;
      const rise = (.47 + .68 * random()) * pace;
      const p = slots[nextDrop++ % drops];
      p.t = time; p.end = time + 2*rise/gravity; p.r = .013 + .027*random();
      p.x = h.x; p.z = h.z; p.y = y + .012;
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
      centre.setXYZW(n,x,y,z,fade * (mark ? -.79*wet.x : .85*wet.y));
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
    update(dt, camera, actors, options = {}) {
      if (disposed) return;
      if (wet.x <= .01 || options.hidden || options.reducedMotion || !actors.length) {
        if (active) reset();
        return;
      }
      if (options.paused || options.motionFrame === false || !(dt > 0)) return;
      if (dt > .125) { reset(); return; }
      active = true; time += dt;
      const moving = [];
      for (const actor of actors) {
        const root = actor.assembly?.root;
        if (!actor.visible || !root?.visible || root.position.distanceTo(camera) > radius+5) continue;
        const state = actor.audioState;
        if (!state?.moving) continue;
        const team = state.anchors?.hoof;
        if (!team?.horses?.length) continue;
        let track = tracks.get(actor);
        if (!track || track.epoch !== team.epoch) {
          const hubs = WHEELS.map(key => root.getObjectByName('vehicle_wheel_'+key));
          if (hubs.some(w => !w)) continue;
          track = { epoch:team.epoch, hubs, prior:hubs.map(w => w.getWorldPosition(new THREE.Vector3())) };
          tracks.set(actor, track);
        }
        track.seen = time;
        // The measured contact phases apply only to the forward walk.
        if (!actor.reversing && state.speed <= WALK_TOP_M_S)
          moving.push({id:actor.id, eligible:true, ...team, yaw:root.rotation.y});
        for (let i = 0; i < 4; i++) {
          track.hubs[i].getWorldPosition(hub);
          const d = track.prior[i].distanceTo(hub);
          if (d < .085) continue;
          track.prior[i].copy(hub);
          if (d < .55) {
            const sign = actor.reversing ? -1 : 1;
            splash(hub, root.rotation.y + (actor.reversing ? Math.PI : 0), state.speed, sign * (i%2 ? -1 : 1));
          }
        }
      }
      for (const [actor,track] of tracks) if (track.seen !== time) tracks.delete(actor);
      // Use the same clip-bound crossing phases and world-space hoof bones as
      // the recorded steps, even if the visitor has muted their sound.
      for (const event of contacts.sync({enabled:true,scope:'1904',nowMs:time*1000,actors:moving})) {
        const {x,z} = event.position, y = heightAt(x,-z);
        if (!Number.isFinite(y)) continue;
        const yaw = moving.find(m => m.id === event.actor).yaw;
        const p = slots[drops + nextPrint++ % prints];
        p.t = time; p.end = time + 2.1; p.x = x; p.z = z; p.y = y + .006;
        p.c = Math.cos(yaw); p.s = Math.sin(yaw);
      }
      draw(camera);
    },
    dispose() {
      disposed = true; reset(); unsubscribe?.(); contacts.dispose();
      if (mesh) { mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose(); }
    },
  };
}
