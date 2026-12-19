// SPDX-License-Identifier: GPL-3.0-or-later
// T-4428: the fair's fireworks over the lake, on the nights the sources give.
//
// WHERE: "fireworks were launched only from Lake Michigan, and not in the Grand Basin", from a platform
//   built in the lake east of the Manufactures and Liberal Arts Building; the crowds lined the beach east
//   of that building and the Peristyle end of the shore (Chicago Herald and Cameron on 4 July 1893, as
//   gathered in "Fourth at the Fair, Part 17", worldsfairchicago1893.com). The platform's distance out is
//   ours (L-1893-fireworks-4428).
// WHO: James Pain & Sons, under contract for the season (same).
// WHEN: "Mr. Millet arranged for fireworks in the evenings, at least twice a week, during the remainder
//   of the season" (Report of the President, 1898, p. 254: Millet became director of functions in July).
//   Named nights: Eulalia day, 8 June ("a pyrotechnic display in the evening", p. 220); the Fourth of
//   July, begun just before nine and "went on for an hour" (Herald, Scientific American); Chicago Day,
//   9 October, "7.30 P.M. Special fireworks on Lake Front and in Court of Honor" (p. 260 programme).
//   WHICH two nights a week is not in our sources: Tuesday and Saturday are ours, at the Fourth's hour.
// WHAT: rockets, shells and bombs bursting in coloured stars, and a finale of massed rockets (the Fourth's
//   "Columbian Bouquet" of about 2,500 rockets). The set pieces (fire portraits, the 1492/1893 devices,
//   the fire buoys) are not drawn. Colours are the period's: red, green, gold, white and a little violet.
//
// The bursts follow the recording heard with them (fireworks-1893 / fireworks-finale-1893, Freesound
// 136594, CC0): FIREWORK_BURSTS are the excerpts' onsets, so each flash is answered by its own report, late
// by the sound's travel from the platform.
import * as THREE from 'three';
import { reducedMotion } from './motion.js';

export const FIREWORKS_1893 = Object.freeze({
  regular: Object.freeze({ from: '1893-07-01', to: '1893-10-30', weekdays: Object.freeze([2, 6]), start: '21:00', end: '22:00' }),
  named: Object.freeze({
    '1893-06-08': Object.freeze(['21:00', '21:30']),
    '1893-07-04': Object.freeze(['20:55', '22:00']),
    '1893-10-09': Object.freeze(['19:30', '20:30']),
  }),
  // In the lake off the Manufactures Building's east front (which crosses n -11,570 at about e 5,030),
  // some 270 m out from the shore (the lake begins about e 5,180 here).
  platform: Object.freeze({ e: 5450, n: -11570 }),
  finale_s: 56,
});

// The reports in the delivered recordings, read off their loudness (tools/test_fireworks_1893.mjs reads
// them again from the MP3s): [seconds into the 26 s loop, peak dBFS]. Each excerpt is 28 s of the
// recording made a 26 s loop by its 2 s crossfade seam, so second t is the recording's t + 2.
export const FIREWORK_BURSTS = Object.freeze({
  loop_s: 26,
  show: Object.freeze([[0.85, -27.1], [2.16, -16.1], [3.99, -27.1], [4.98, -13.8], [6.33, -23.2], [6.75, -16.5], [7.49, -13.9], [8.75, -20.7], [10.01, -22.6], [10.38, -16.9], [11.25, -13.2], [12.84, -15.8], [13.53, -20.2], [13.9, -12.9], [15.02, -24.6], [18.96, -12.9], [22.23, -18.3], [23.41, -12.3], [23.77, -20.5], [24.18, -37.0]].map(Object.freeze)),
  finale: Object.freeze([[0.42, -15.9], [0.8, -17.6], [3.07, -12.7], [3.59, -16.2], [3.95, -18.0], [6.32, -23.4], [6.74, -18.8], [7.22, -22.7], [7.58, -26.2], [8.45, -34.1], [9.53, -37.1], [10.18, -16.6], [10.58, -17.6], [10.97, -21.3], [12.02, -22.8], [12.48, -23.3], [12.91, -23.0], [13.55, -24.0], [14.01, -24.8], [14.71, -11.4], [15.11, -30.2], [15.52, -14.0], [15.96, -12.9], [16.33, -16.5], [17.36, -21.1], [17.88, -19.4], [18.52, -19.5], [18.93, -15.9], [19.67, -13.6], [20.4, -20.5], [20.91, -22.1], [22.62, -21.2], [22.99, -29.4], [23.37, -22.0], [23.78, -22.3], [24.65, -28.1], [25.11, -28.1], [25.57, -33.0], [25.95, -21.2]].map(Object.freeze)),
});

const minutes = (hhmm) => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(hhmm ?? '')); return m ? +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0) : null; };

/** The show in force at `hhmm` on `date` ('YYYY-MM-DD'): { start, end, minute } in minutes, or null. */
export function fireworksAt(hhmm, date) {
  const t = minutes(hhmm), d = String(date ?? '').slice(0, 10);
  if (t == null || !/^1893-\d\d-\d\d$/.test(d)) return null;
  const named = FIREWORKS_1893.named[d];
  let window = named;
  if (!window) {
    const r = FIREWORKS_1893.regular, wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (d >= r.from && d <= r.to && r.weekdays.includes(wd)) window = [r.start, r.end];
  }
  if (!window) return null;
  const start = minutes(window[0]), end = minutes(window[1]);
  return t >= start && t < end ? { start, end, minute: t } : null;
}

// Star colours of the 1890s: strontium red, barium green, charcoal gold, magnesium white, a weak violet.
const COLOURS = [[1, .25, .16], [.35, 1, .35], [1, .72, .28], [1, .96, .88], [.78, .42, 1], [1, .45, .2]];

/** Build the layer. Returns { meshes, update(dt, hhmm, date), state }. */
export function createFireworks1893({ ground = () => 0, detail = 'full', confidence = null } = {}) {
  const light = detail === 'light';
  const N = light ? 2400 : 8000;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const life = new Float32Array(N), age = new Float32Array(N), size = new Float32Array(N), kind = new Uint8Array(N);
  const bright = new Float32Array(N);
  const free = []; for (let i = N - 1; i >= 0; i--) free.push(i);
  const live = new Set();
  const { e, n } = FIREWORKS_1893.platform;
  const g = ground(e, n);
  const base = new THREE.Vector3(e, (Number.isFinite(g) ? Math.max(g, 0) : 0) + 2, -n);

  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  const aBright = new THREE.BufferAttribute(bright, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aColor', aCol); geo.setAttribute('aSize', aSize); geo.setAttribute('aBright', aBright);
  geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(N).fill(1), 1));
  const scale = { value: 600 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: scale },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aBright;
      uniform float uScale;
      varying vec3 vColor;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        float px = aSize * uScale / max(1., -mv.z);
        // A star never shrinks below a bright point, however far.
        gl_PointSize = clamp(px * 2.6, 2., 64.);
        vA = aBright * clamp(px / 1.2, .35, 1.);
        vColor = aColor;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vA;
      void main() {
        #include <clipping_planes_fragment>
        if (vA <= 0.) discard;
        vec2 p = gl_PointCoord * 2. - 1.;
        float r = dot(p, p);
        if (r > 1.) discard;
        float a = .35 * exp(-3.5 * r) + 1.3 * exp(-22. * r);
        gl_FragColor = vec4(mix(vColor, vec3(1.), .5 * exp(-28. * r)) * a * vA, 1.);
      }`,
  });
  confidence?.patch(mat);
  const points = new THREE.Points(geo, mat);
  points.name = 'context:fair:fireworks';
  points.frustumCulled = false;
  points.visible = false;
  points.onBeforeRender = (renderer, _scene, camera) => {
    const h = renderer.getDrawingBufferSize?.(new THREE.Vector2())?.y ?? 800;
    scale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 60) / 2)));
  };

  let seed = 1893;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function spawn(k, x, y, z, vx, vy, vz, c, l, s) {
    const i = free.pop(); if (i === undefined) return -1;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    life[i] = l; age[i] = 0; size[i] = s; kind[i] = k; bright[i] = 1;
    live.add(i); return i;
  }
  // A shell: a rocket that rises for `rise` seconds and bursts at the onset.
  const pending = [];
  function shell(at, finale, db) {
    const rise = 1.6 + rand() * 1.1, h = (finale ? 120 : 150) + rand() * 90;
    const spreadE = (rand() - .5) * (finale ? 160 : 90), spreadN = (rand() - .5) * 60;
    pending.push({ launch: at - rise, burst: at, rise, h, x: base.x + spreadE, z: base.z + spreadN, finale, db, rocket: -1 });
  }
  function burst(p) {
    // A loud report is a big shell; the quiet ones are small or far.
    const big = p.db > -17 || rand() < .08;
    const c = COLOURS[Math.floor(rand() * COLOURS.length)], c2 = rand() < .3 ? COLOURS[Math.floor(rand() * COLOURS.length)] : c;
    const count = Math.round((big ? 150 : 90) * (light ? .45 : 1) * (p.finale ? .75 : 1));
    // A shell's stars leave at about 100-150 m/s and drag stops them some 45-65 m out: a burst 90-130 m
    // across, the size of the 6- to 10-inch shells of the period's displays.
    const speed = big ? 145 : 100, y = base.y + p.h;
    // The flash: one large, short star at the heart.
    spawn(2, p.x, y, p.z, 0, 0, 0, [1, .92, .8], .2, big ? 40 : 26);
    for (let j = 0; j < count; j++) {
      // Evenly over the sphere, a little ragged.
      const u = rand() * 2 - 1, t = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (.82 + .18 * rand());
      spawn(1, p.x, y, p.z, r * Math.cos(t) * s, u * s, r * Math.sin(t) * s, j % 2 ? c : c2, 1.9 + rand() * .9, big ? 3.2 : 2.4);
    }
  }
  const G = 9.8;
  function step(dt) {
    for (const i of live) {
      age[i] += dt;
      if (age[i] >= life[i]) { live.delete(i); free.push(i); bright[i] = 0; size[i] = 0; continue; }
      const k = kind[i], o = i * 3;
      if (k === 1) {
        // Stars: drag pulls them to their fall; they droop, twinkle and burn out.
        const drag = Math.exp(-2.2 * dt);
        vel[o] *= drag; vel[o + 1] = vel[o + 1] * drag - G * dt * .55; vel[o + 2] *= drag;
        const f = age[i] / life[i];
        bright[i] = (1 - f * f) * (f > .7 ? .55 + .45 * Math.sin(age[i] * 60 + i) : 1);
      } else if (k === 2) {
        bright[i] = 1 - age[i] / life[i];
      } else if (k === 3) {
        // A rocket's spark trail: a short gold flicker.
        bright[i] = .7 * (1 - age[i] / life[i]);
        vel[o + 1] -= G * dt;
      }
      pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt;
    }
  }
  let clock = 0, show = null, on = false, shells = 0;
  const LEAD = 3; // rockets go up before their burst: shells are laid 3 s ahead of the clock
  function schedule(from, to, finale) {
    // Shells bursting in (from + LEAD, to + LEAD] of the show clock, read off the recording's reports.
    const list = finale ? FIREWORK_BURSTS.finale : FIREWORK_BURSTS.show, L = FIREWORK_BURSTS.loop_s;
    for (let k = Math.floor((from + LEAD) / L); k <= Math.floor((to + LEAD) / L); k++) {
      for (const [o, db] of list) {
        const at = k * L + o;
        if (at > from + LEAD && at <= to + LEAD) { shell(at, finale, db); shells++; }
      }
    }
  }
  function update(dt, hhmm, date) {
    dt = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0, .1);
    const now = fireworksAt(hhmm, date);
    if (now && !on) {
      on = true; points.visible = true; pending.length = 0;
      // Joined part way through: the show clock is the minutes since it began.
      clock = Math.max(0, (now.minute - now.start) * 60);
      // The shells already in the air when we arrive.
      schedule(clock - LEAD, clock, (now.end - now.minute) * 60 <= FIREWORKS_1893.finale_s);
    }
    if (!now && pending.length) {
      // The show is over: the shells not yet fired are not fired; what has burst burns out.
      for (const p of pending) if (p.rocket >= 0) life[p.rocket] = 0;
      pending.length = 0;
    }
    if (!now && on && !live.size) { on = false; points.visible = false; }
    show = now;
    if (reducedMotion()) { if (on) { for (const i of live) { bright[i] = 0; free.push(i); } live.clear(); pending.length = 0; } return; }
    if (now) {
      const finale = (now.end - now.minute) * 60 <= FIREWORKS_1893.finale_s;
      const before = clock;
      clock += dt;
      schedule(before, clock, finale);
    }
    // Rockets: launched on time, climbing on a falling arc with a spark trail; burst at the onset.
    const t = clock;
    for (let j = pending.length - 1; j >= 0; j--) {
      const p = pending[j];
      if (t >= p.burst) { if (p.rocket >= 0) life[p.rocket] = 0; burst(p); pending.splice(j, 1); continue; }
      if (t >= p.launch) {
        const f = (t - p.launch) / p.rise, y = base.y + p.h * (1 - (1 - f) * (1 - f));
        if (p.rocket < 0) p.rocket = spawn(0, p.x, base.y, p.z, 0, 0, 0, [1, .78, .45], p.rise + .2, 1.0);
        if (p.rocket >= 0) { const o = p.rocket * 3; pos[o] = p.x; pos[o + 1] = y; pos[o + 2] = p.z; bright[p.rocket] = .9; }
        if (rand() < .7) spawn(3, p.x + (rand() - .5) * .6, y - 1, p.z + (rand() - .5) * .6, (rand() - .5) * 2, -2 - rand() * 3, (rand() - .5) * 2, [1, .7, .35], .35 + rand() * .3, .55);
      }
    }
    step(dt);
    if (live.size || on) { aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = aBright.needsUpdate = true; }
  }
  return {
    meshes: [points], update,
    /** For the sound: whether a show is on, its clock (s), the finale, and where the platform is. */
    get state() {
      const finale = !!show && (show.end - show.minute) * 60 <= FIREWORKS_1893.finale_s;
      return { on: !!show, clock, finale, live: live.size, shells, at: { x: base.x, y: base.y + 180, z: base.z } };
    },
  };
}
