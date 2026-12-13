// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4035 — rain and snow falling round the eye: one draw each, animated on the GPU.
 *
 * Each is a box of drops (rain) or flakes (snow) that rides with the camera. Every drop
 * has a fixed seed; its place is the seed's place in the box, carried along by one offset
 * the CPU integrates from the fall and the wind, and wrapped into the box round the eye
 * in the vertex shader. So a drop stays put in the world as the visitor walks (no
 * swimming), and the frame uploads nothing but a few uniforms. The count is set by the
 * draw range (instanceCount for the rain), never by a buffer write.
 *
 * Rain is a thin streak along its own velocity (the length a drop falls in a fraction of
 * a second, as an eye or a camera sees it), never thinner than about a pixel; where it
 * would be, it is drawn a pixel wide and fainter for it, so it does not shimmer.
 * Snow is a soft round flake drifting with the wind and swaying as it falls.
 *
 * The idea (a GPU-animated box of points and lines) is the one Purdue's After Rain
 * shows; this is our own code. Liberty L-weather-auto-4035 records the look.
 */
import * as THREE from 'three';

/** Most drops and flakes in the box, by Scene detail (Light is the phones' and weak PCs'). */
export const PRECIP_COUNTS = Object.freeze({
  full: { rain: 16000, snow: 9000 },
  balanced: { rain: 10000, snow: 6000 },
  light: { rain: 5000, snow: 3500 },
});
/** T-4161: splash slots round the eye by Scene detail at a downpour (each shows a fraction of the time). */
export const SPLASH_COUNTS = Object.freeze({ full: 900, balanced: 600, light: 300 });
const SPLASH_RADIUS = 12;     // m: past this a splash is under a pixel
const SPLASH_SIZE = 0.09;     // m: a crown of a heavy drop
const SPLASH_UP_M = 25;       // eye this far over the ground: no splash is seen
/** The box round the eye, metres (x, up, z). Snow is seen farther, so its box is wider. */
const RAIN_BOX = [26, 16, 26];
const SNOW_BOX = [36, 20, 36];
// The fall's speeds are five steps, 0.8 to 1.2 of the kind's own, so one offset wrapped at
// ten boxes carries every drop a whole number of boxes: no drop ever jumps at the wrap.
const WRAP_BOXES = 10;
// Snow's sway: whole cycles in a 60 s clock, so its wrap has no seam either.
const SWAY_PERIOD = 60;
const RAIN_FALL = 7.5;   // m/s, a drop of a millimetre or two
const SNOW_FALL = 1.1;   // m/s, an aggregate flake

const COMMON_VS = /* glsl */`
  attribute vec4 aSeed;
  uniform vec3 uCam;
  uniform vec3 uBox;
  uniform vec3 uOffset;
  float chiSpeed() { return 0.8 + 0.1 * floor(aSeed.w * 4.999); }
  // The drop's place relative to the eye, wrapped into the box centred on it.
  vec3 chiRel(vec3 extra) {
    vec3 p = aSeed.xyz * uBox + uOffset * chiSpeed() + extra;
    return mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
  }
  // Soft at the box's walls and right at the eye, so neither is ever seen.
  float chiFade(vec3 rel, float viewZ) {
    vec3 e = abs(rel) / (0.5 * uBox);
    float wall = 1.0 - smoothstep(0.7, 1.0, max(max(e.x, e.z), e.y));
    return wall * smoothstep(0.25, 1.5, -viewZ);
  }`;

const RAIN_VS = /* glsl */`
  attribute vec2 aCorner;       // x across the streak (-1, 1), y along it (0 head, 1 tail)
  uniform vec3 uVel;
  uniform float uLen;           // seconds of fall a streak shows
  uniform float uWidth;         // a drop's own width, m
  uniform float uPixK;          // metres a pixel spans, per metre of distance
  varying vec2 vCorner;
  varying float vAlpha;
  ${COMMON_VS}
  void main() {
    vec3 rel = chiRel(vec3(0.0));
    vec3 head = uCam + rel;
    vec3 tail = head - uVel * chiSpeed() * uLen;
    vec4 vh = viewMatrix * vec4(head, 1.0);
    vec4 vt = viewMatrix * vec4(tail, 1.0);
    vec4 v = mix(vh, vt, aCorner.y);
    vec3 axis = vt.xyz - vh.xyz;
    vec3 side = cross(axis, v.xyz);
    float sl = length(side);
    side = sl > 1e-6 ? side / sl : vec3(1.0, 0.0, 0.0);
    // Never thinner than a pixel; fainter by the width it was widened by.
    float px = uPixK * max(-v.z, 0.01);
    float w = max(uWidth, px);
    v.xyz += side * (aCorner.x * 0.5 * w);
    vAlpha = chiFade(rel, vh.z) * sqrt(uWidth / w);
    vCorner = aCorner;
    gl_Position = projectionMatrix * v;
    if (vh.z > -0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // behind the eye: nothing
  }`;

const RAIN_FS = /* glsl */`
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vCorner;
  varying float vAlpha;
  void main() {
    // Brightest at the head, fading along the streak; soft across it.
    float a = uAlpha * vAlpha * (1.0 - 0.7 * vCorner.y) * (1.0 - vCorner.x * vCorner.x * 0.6);
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const SNOW_VS = /* glsl */`
  uniform float uTime;          // wraps at the sway period
  uniform float uSize;          // a flake's size, m
  uniform float uScreenH;       // drawing-buffer height, px
  varying float vAlpha;
  ${COMMON_VS}
  void main() {
    float k = 12.0 + floor(fract(aSeed.w * 7.31) * 18.0);            // 12..29 sways a minute
    float ph = aSeed.x * 37.1 + aSeed.z * 11.3;
    float w = 6.2831853 * k / ${SWAY_PERIOD.toFixed(1)};
    vec3 sway = vec3(sin(uTime * w + ph), 0.0, cos(uTime * w * 0.7 + ph * 1.3)) * 0.18;
    vec3 rel = chiRel(sway);
    vec4 v = viewMatrix * vec4(uCam + rel, 1.0);
    gl_Position = projectionMatrix * v;
    float size = uSize * (0.6 + 0.8 * fract(aSeed.y * 13.7));
    float px = size * projectionMatrix[1][1] * 0.5 * uScreenH / max(-v.z, 0.05);
    gl_PointSize = clamp(px, 1.5, 28.0);
    vAlpha = chiFade(rel, v.z) * min(1.0, px / 1.5);
  }`;

const SNOW_FS = /* glsl */`
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = dot(c, c);
    float a = uAlpha * vAlpha * (1.0 - smoothstep(0.35, 1.0, r));
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// T-4161: where each drop lands on the ground round the eye, a small crown that rises and is
// gone in a sixth of a second. Each slot lands again and again, somewhere new each time, so the
// frame uploads nothing: the slot's seed and the clock decide where and when.
const SPLASH_VS = /* glsl */`
  attribute vec4 aSeed;
  attribute vec2 aCorner;       // x across (-1, 1), y up (0, 1)
  uniform vec3 uCam;
  uniform float uGround;
  uniform float uTime;
  uniform float uRadius;
  uniform float uSize;
  varying vec2 vCorner;
  varying float vAlpha;
  float chiH(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float rate = 1.6 + 1.4 * aSeed.w;
    float ph = uTime * rate + aSeed.z * 7.0;
    float cyc = floor(ph);
    float k = fract(ph) / (0.16 * rate);
    float a = 6.2831853 * chiH(cyc * 12.9898 + aSeed.x * 78.233);
    float r = uRadius * sqrt(chiH(cyc * 39.346 + aSeed.y * 11.135));
    vec3 base = vec3(uCam.x + cos(a) * r, uGround, uCam.z + sin(a) * r);
    vec3 to = uCam - base;
    vec3 side = normalize(vec3(-to.z, 0.0, to.x) + vec3(1e-5, 0.0, 0.0));
    float kk = min(k, 1.0);
    float w = uSize * (0.55 + 0.9 * kk);
    float h = uSize * (0.35 + 0.75 * sin(kk * 3.14159));
    vec3 p = base + side * (aCorner.x * 0.5 * w) + vec3(0.0, aCorner.y * h, 0.0);
    vec4 v = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * v;
    vAlpha = k < 1.0 ? (1.0 - k) * (1.0 - smoothstep(0.6 * uRadius, uRadius, r)) * smoothstep(0.4, 1.2, -v.z) : 0.0;
    if (vAlpha <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vCorner = aCorner;
  }`;

const SPLASH_FS = /* glsl */`
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vCorner;
  varying float vAlpha;
  void main() {
    // A crown: thin jets fanned up from the point the drop struck, brightest low.
    float r = length(vec2(vCorner.x, vCorner.y * 1.5));
    float jets = 0.5 + 0.5 * cos(atan(vCorner.x, vCorner.y + 0.08) * 9.0);
    float a = uAlpha * vAlpha * (1.0 - smoothstep(0.55, 1.0, r)) * mix(0.3, 1.0, jets) * (1.0 - 0.5 * vCorner.y);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** A fixed seed per drop: a stratified scatter so no clump or hole repeats in the box. */
function seeds(n, salt) {
  const a = new Float32Array(n * 4);
  let s = salt >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < n * 4; i++) a[i] = rnd();
  return a;
}

/**
 * @param {object} o
 * @param {THREE.Object3D} o.parent  where the two meshes hang (the scene)
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {string} [o.tier] 'full' | 'balanced' | 'light'
 */
export function createPrecipitation({ parent, renderer, tier = 'full' } = {}) {
  let level = PRECIP_COUNTS[tier] ? tier : 'full';
  const made = { rain: null, snow: null };
  let splash = null;
  let splashClock = 0;
  let splashOn = true;     // measure_frame_costs' `splash` switch: off draws none
  const state = { kind: 'none', intensity: 0, wind: new THREE.Vector3(), clock: 0 };
  const offsets = { rain: new THREE.Vector3(), snow: new THREE.Vector3() };
  const stats = { drawn: 0, kind: 'none', count: 0 };
  const _size = new THREE.Vector2();

  function make(kind) {
    if (made[kind]) return made[kind];
    const max = PRECIP_COUNTS.full[kind];
    const box = kind === 'rain' ? RAIN_BOX : SNOW_BOX;
    const uniforms = {
      uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
      uOffset: { value: offsets[kind] }, uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0.5 },
    };
    let obj;
    if (kind === 'rain') {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
      g.setAttribute('aCorner', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(max, 0x9e3779b9), 4));
      g.instanceCount = 0;
      Object.assign(uniforms, { uVel: { value: new THREE.Vector3(0, -RAIN_FALL, 0) }, uLen: { value: 0.06 },
        uWidth: { value: 0.006 }, uPixK: { value: 0.002 } });
      const m = new THREE.ShaderMaterial({ name: 'weather_rain', uniforms, vertexShader: RAIN_VS, fragmentShader: RAIN_FS,
        transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
      obj = new THREE.Mesh(g, m);
    } else {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds(max, 0x85ebca6b), 4));
      g.setDrawRange(0, 0);
      Object.assign(uniforms, { uTime: { value: 0 }, uSize: { value: 0.03 }, uScreenH: { value: 800 } });
      const m = new THREE.ShaderMaterial({ name: 'weather_snow', uniforms, vertexShader: SNOW_VS, fragmentShader: SNOW_FS,
        transparent: true, depthWrite: false, fog: false });
      obj = new THREE.Points(g, m);
    }
    obj.name = `weather:${kind}`;
    obj.frustumCulled = false;
    obj.castShadow = obj.receiveShadow = false;
    obj.renderOrder = 5;          // after the town's own transparent layers
    obj.visible = false;
    parent.add(obj);
    made[kind] = { obj, uniforms, box };
    return made[kind];
  }

  function makeSplash() {
    if (splash) return splash;
    const max = SPLASH_COUNTS.full;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('aCorner', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(max, 0x27d4eb2f), 4));
    g.instanceCount = 0;
    const uniforms = {
      uCam: { value: new THREE.Vector3() }, uGround: { value: 0 }, uTime: { value: 0 },
      uRadius: { value: SPLASH_RADIUS }, uSize: { value: SPLASH_SIZE },
      uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0.55 },
    };
    const m = new THREE.ShaderMaterial({ name: 'weather_splash', uniforms, vertexShader: SPLASH_VS, fragmentShader: SPLASH_FS,
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const obj = new THREE.Mesh(g, m);
    obj.name = 'weather:splash';
    obj.frustumCulled = false;
    obj.castShadow = obj.receiveShadow = false;
    obj.renderOrder = 5;
    obj.visible = false;
    parent.add(obj);
    splash = { obj, uniforms };
    return splash;
  }

  function count(kind) {
    return Math.round(PRECIP_COUNTS[level][kind] * Math.min(1, Math.max(0, state.intensity)));
  }

  function apply() {
    for (const kind of ['rain', 'snow']) {
      const on = state.kind === kind && state.intensity > 0;
      if (!on && !made[kind]) continue;
      const m = make(kind);
      const n = on ? count(kind) : 0;
      if (kind === 'rain') m.obj.geometry.instanceCount = n; else m.obj.geometry.setDrawRange(0, n);
      m.obj.visible = n > 0;
      if (on) { stats.count = n; stats.kind = kind; }
    }
    if (state.kind === 'none' || state.intensity <= 0) { stats.count = 0; stats.kind = 'none'; }
    // T-4161: rain lands in splashes round the eye; snow settles without a sound or a splash.
    const n = state.kind === 'rain' ? Math.round(SPLASH_COUNTS[level] * Math.min(1, Math.max(0, state.intensity))) : 0;
    if (n > 0 || splash) {
      const sp = makeSplash();
      sp.obj.geometry.instanceCount = n;
      sp.obj.visible = n > 0;
    }
    stats.splashes = n;
  }

  return {
    stats,
    get splashes() { return splashOn; },
    set splashes(v) { splashOn = !!v; },
    get kind() { return state.kind; },
    /** What falls ('none' | 'rain' | 'snow'), how hard (0..1), and the wind it drifts in. */
    set({ kind = 'none', intensity = 0, windMps = 0, windFromDeg = 225 } = {}) {
      state.kind = kind === 'rain' || kind === 'snow' ? kind : 'none';
      state.intensity = state.kind === 'none' ? 0 : intensity;
      const to = ((Number(windFromDeg) || 0) + 180) * Math.PI / 180;
      // East is +x and north is -z.
      state.wind.set(Math.sin(to) * windMps, 0, -Math.cos(to) * windMps);
      apply();
    },
    setTier(t) { if (PRECIP_COUNTS[t] && t !== level) { level = t; apply(); } },
    get tier() { return level; },
    /**
     * Once a frame, before the draw.
     * @param {THREE.Camera} camera
     * @param {number} dt seconds (0 while the town's clock is held: the drops hold too)
     * @param {object} [o]
     * @param {THREE.Color} [o.light] the haze colour the eye is looking into (lit by the hour)
     * @param {number} [o.gust] the gust's strength where the eye stands (wind-gust.js), 0.35..1
     */
    update(camera, dt = 0, { light = null, gust = 1, ground = null, indoor = 0 } = {}) {
      stats.drawn = 0;
      if (state.kind === 'none' || state.intensity <= 0) return;
      // T-4161: indoors (world.js indoor, 0 street .. 1 room) the rain is outside the windows, not in the room.
      const out = 1 - Math.min(1, Math.max(0, Number(indoor) || 0));
      const m = made[state.kind];
      if (!m || !m.obj.visible) return;
      const step = Math.max(0, Math.min(Number(dt) || 0, 0.25));
      const u = m.uniforms;
      camera.getWorldPosition(u.uCam.value);
      const rain = state.kind === 'rain';
      // Rain takes most of the wind; snow all of it, and the gust swings both.
      const k = (rain ? 0.85 : 1) * (0.55 + 0.6 * gust);
      const vx = state.wind.x * k, vz = state.wind.z * k, vy = -(rain ? RAIN_FALL : SNOW_FALL);
      const off = offsets[state.kind];
      off.x += vx * step; off.y += vy * step; off.z += vz * step;
      const wrap = (v, b) => { const p = b * WRAP_BOXES; return ((v % p) + p) % p; };
      off.set(wrap(off.x, m.box[0]), wrap(off.y, m.box[1]), wrap(off.z, m.box[2]));
      renderer.getDrawingBufferSize(_size);
      const tanHalf = Math.tan(((camera.fov ?? 60) * Math.PI) / 360);
      const lum = light ? 0.2126 * light.r + 0.7152 * light.g + 0.0722 * light.b : 0.6;
      if (rain) {
        u.uVel.value.set(vx, vy, vz);
        u.uPixK.value = (2 * tanHalf) / Math.max(1, _size.y);
        // A drop shows the sky behind it, a little lighter: the haze the eye looks into.
        if (light) u.uColor.value.copy(light).multiplyScalar(1.35).lerp(new THREE.Color(lum, lum, lum), 0.4);
        u.uAlpha.value = (0.4 + 0.25 * state.intensity) * out;
        // T-4161: and where the drops land, the splashes (none seen from high up, or indoors).
        if (splash?.obj && splash.obj.geometry.instanceCount > 0) {
          const su = splash.uniforms;
          const g = Number.isFinite(ground) ? ground : null;
          const show = splashOn && g != null && u.uCam.value.y - g < SPLASH_UP_M && out > 0.05;
          splash.obj.visible = show;
          if (show) {
            splashClock = (splashClock + step) % 600;
            su.uCam.value.copy(u.uCam.value);
            su.uGround.value = g + 0.01;
            su.uTime.value = splashClock;
            su.uColor.value.copy(u.uColor.value).multiplyScalar(1.15);
            su.uAlpha.value = (0.45 + 0.25 * state.intensity) * out;
          }
        }
      } else {
        state.clock = (state.clock + step) % SWAY_PERIOD;
        u.uTime.value = state.clock;
        u.uScreenH.value = _size.y;
        // A flake is white in the light there is: the haze's brightness, a touch blue.
        const b = Math.min(1.6, lum * 1.9 + 0.02);
        u.uColor.value.setRGB(b * 0.97, b * 0.98, b);
        u.uAlpha.value = 0.85 * out;
      }
      stats.drawn = 1;
    },
    dispose() {
      for (const kind of ['rain', 'snow']) {
        const m = made[kind];
        if (!m) continue;
        m.obj.removeFromParent(); m.obj.geometry.dispose(); m.obj.material.dispose();
        made[kind] = null;
      }
      if (splash) { splash.obj.removeFromParent(); splash.obj.geometry.dispose(); splash.obj.material.dispose(); splash = null; }
    },
  };
}
