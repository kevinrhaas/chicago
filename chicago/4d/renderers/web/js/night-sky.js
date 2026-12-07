/**
 * T-4032 — THE MOON AND THE NAKED-EYE STARS over the town, for the date and hour in force.
 *
 * Two draws at night and none by day: the stars as one point cloud, the Moon as one
 * small quad that draws its lit sphere, its maria and the haze's glow round it. Both
 * sit just inside the camera's far plane, round the eye, so every roof, tree and
 * hill in front of them hides them by the depth test, and both look the clouds up in
 * the same sky picture the sky shader does (sky-clouds.js), so a cloud that hides
 * the sky hides them too.
 *
 * Where they are comes from sky-ephemeris.js (computed for Wolf Point, the datum's
 * origin; the town is too small for the place to matter). What is chosen, not
 * computed — the stars' drawn sizes and the eye's limiting magnitude, the maria's soft
 * outlines, the glow, the smallest the Moon is drawn on a coarse screen — is liberty
 * L-moon-stars-4032 (docs/LIBERTIES.md).
 */

import * as THREE from 'three';
import { SKY_UNIFORMS_GLSL, cloudSkyUniforms } from './sky-clouds.js';
import {
  julianDay, moonAt, starOfDate, horizontal, gmstDeg, obliquityDeg, eclipticToEquatorial,
  skyDirection, moonShare, limitingMagnitude, airmass, EXTINCTION_K,
} from './sky-ephemeris.js';

const DEG = Math.PI / 180;
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The Moon's lit surface in the sky's linear units, before the eye's exposure: about
 *  white through the night grade's exposure, as a photograph of the night shows it. */
const MOON_RADIANCE = 0.95;
/** The Moon is never drawn under this many device pixels across, so its phase can be
 *  read on a coarse screen (it is 0.5° wide: about 7 px of a 780 px phone at 62°). */
const MOON_MIN_PX = 11;
/** The quad reaches this many disc radii, for the glow round the Moon. */
const HALO_R = 7;
/** A star of magnitude 0 in the sky's linear units, and how sizes grow with brightness. */
const STAR_ZERO = 1.8;

/**
 * The maria, as soft discs at their IAU gazetteer centres and sizes (latitude, east
 * longitude, diameter km): what makes a drawn Moon read as the Moon. Procellarum and
 * Frigoris are not round and are drawn as a few discs along them. Tycho and Copernicus
 * are the two bright young craters a naked eye picks out.
 */
const MARIA = [
  [32.8, -15.6, 1146], [27.3, 18.4, 674], [8.4, 30.8, 873], [16.2, 59.1, 556],
  [-7.8, 51.3, 909], [-15.2, 35.5, 333], [-21.3, -16.6, 715], [-24.4, -38.6, 389],
  [13.3, 3.6, 245], [7.5, -30.9, 513], [-10.0, -23.1, 376],
  [28, -55, 1100], [8, -58, 1000], [-4, -45, 560], [40, -40, 500],
  [56, -25, 420], [57, 5, 420], [55, 30, 360],
];
const BRIGHT = [[-43.3, -11.2, 220], [9.6, -20.1, 160]];

/** A selenographic place: x toward the lunar east limb (IAU), y north, z toward the
 *  Earth; w the feature's angular radius on the sphere. */
function selenoVec([lat, lon, d]) {
  return new THREE.Vector4(Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG),
    Math.cos(lat * DEG) * Math.cos(lon * DEG), (d / 2) / 1737.4);
}

const CLOUD_CLEAR_GLSL = /* glsl */`
  ${SKY_UNIFORMS_GLSL}
  // What is left of the sky behind the clouds toward d: 1 clear, 0 hidden (the sky
  // shader's own composite, sky-clouds.js SKY_COMPOSITE_GLSL, read for its alpha).
  float chiCloudClear(vec3 d) {
    if (uCloudOn <= 0.0) return 1.0;
    vec4 c = chiCloudAt(uCloudA, uCloudEyeA, uCloudShiftA, d);
    if (uCloudMix > 0.0) c = mix(c, chiCloudAt(uCloudB, uCloudEyeB, uCloudShiftB, d), uCloudMix);
    float t = chiShell(cameraPosition, d, uCloudMid);
    if (uCloudDetail > 0.0 && t > 0.0) {
      vec3 x = cameraPosition + d * t;
      vec4 e = texture(uCloudNoise, vec3(x.x + uCloudField.x, x.y, x.z + uCloudField.y) / 430.0);
      float det = e.g * 0.45 + e.b * 0.35 + e.a * 0.2;
      float k = uCloudDetail * det * (1.0 - smoothstep(12000.0, 50000.0, t));
      float o = 1.0 - c.a;
      c.a = 1.0 - clamp((o - k) / max(1.0 - k, 1e-3), 0.0, 1.0);
    }
    return mix(1.0, c.a, uCloudOn);
  }`;

const STAR_VS = /* glsl */`
  attribute float aLum;
  attribute float aSize;
  uniform float uRadius;
  uniform float uPx;
  varying vec3 vColor;
  varying vec3 vDir;
  void main() {
    vColor = color * aLum;
    vDir = position;
    vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * uRadius, 1.0);
    gl_Position = aLum > 0.0 ? p : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = aLum > 0.0 ? aSize * uPx : 0.0;
  }`;

const STAR_FS = /* glsl */`
  varying vec3 vColor;
  varying vec3 vDir;
  uniform float uFade;
  ${CLOUD_CLEAR_GLSL}
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(q, q);
    if (r2 > 1.0) discard;
    // A soft point: the eye's blur of a star, its energy kept as the size changes.
    float f = exp(-r2 * 3.2);
    gl_FragColor = vec4(vColor * f * uFade * chiCloudClear(normalize(vDir)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const MOON_VS = /* glsl */`
  uniform vec3 uDir;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform float uRadius;
  uniform float uSize;   // tan of the disc's drawn angular radius
  varying vec2 vP;
  varying vec3 vWorldDir;
  void main() {
    vP = position.xy * ${HALO_R.toFixed(1)};
    vec3 d = normalize(uDir + (uRight * vP.x + uUp * vP.y) * uSize);
    vWorldDir = d;
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + d * uRadius, 1.0);
  }`;

const MOON_FS = /* glsl */`
  uniform vec3 uSunL;      // the sun's direction in the disc's frame (x east limb, y north, z to us)
  uniform vec3 uColor;     // the lit surface, through the air's extinction
  uniform float uEarthshine;
  uniform float uHalo;
  uniform float uAA;       // the disc's edge, in disc radii (about a pixel)
  uniform float uFade;
  uniform vec4 uMaria[${MARIA.length}];
  uniform vec4 uBright[${BRIGHT.length}];
  varying vec2 vP;
  varying vec3 vWorldDir;
  ${CLOUD_CLEAR_GLSL}
  void main() {
    float r = length(vP);
    vec3 col = vec3(0.0);
    float disc = 1.0 - smoothstep(1.0 - uAA, 1.0 + uAA, r);
    if (disc > 0.0) {
      vec2 p = vP / max(r, 1.0);
      vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
      float alb = 1.0;
      for (int i = 0; i < ${MARIA.length}; i++) {
        float a = acos(clamp(dot(n, uMaria[i].xyz), -1.0, 1.0));
        alb = min(alb, mix(0.58, 1.0, smoothstep(uMaria[i].w * 0.5, uMaria[i].w * 1.25, a)));
      }
      for (int i = 0; i < ${BRIGHT.length}; i++) {
        float a = acos(clamp(dot(n, uBright[i].xyz), -1.0, 1.0));
        alb += 0.25 * (1.0 - smoothstep(0.0, uBright[i].w, a));
      }
      // Lommel-Seeliger: the full Moon is flat to its limb, a quarter darkens to its line.
      float mu0 = dot(n, uSunL);
      float mu = max(n.z, 0.02);
      float lit = mu0 > 0.0 ? 2.0 * mu0 / (mu0 + mu) : 0.0;
      lit *= smoothstep(-0.015, 0.03, mu0);
      col = uColor * alb * (lit + uEarthshine) * disc;
    }
    // The haze's glow round a bright Moon, falling off over a few of its widths.
    if (r > 0.9) {
      float h = uHalo * exp(-(r - 1.0) * 0.9) * (1.0 - smoothstep(${(HALO_R * 0.55).toFixed(2)}, ${HALO_R.toFixed(1)}, r));
      col += uColor * h * (1.0 - disc);
    }
    gl_FragColor = vec4(col * uFade * chiCloudClear(normalize(vWorldDir)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** B-V colour index -> a linear RGB tint (Ballesteros' temperature, a blackbody's hue). */
function starTint(bv) {
  const b = Math.max(-0.4, Math.min(2.0, bv ?? 0.6));
  const t = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  const c = new THREE.Color();
  // A blackbody's hue, coarse: warm under 6500 K, cool above, kept pale as the eye sees stars.
  const k = Math.max(-1, Math.min(1, (t - 6500) / 6000));
  if (k < 0) c.setRGB(1, 1 + 0.32 * k, 1 + 0.62 * k);
  else c.setRGB(1 - 0.22 * k, 1 - 0.1 * k, 1);
  return c;
}

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Scene} o.scene
 * @param {number} o.lat
 * @param {number} o.lon
 * @param {string|null} [o.dataBase]   where data/sky/bright_stars.json is published
 * @param {string[]} [o.problems]
 */
export function createNightSky({ renderer, scene, lat, lon, dataBase = null, problems = [] }) {
  const clouds = cloudSkyUniforms();
  const shared = {
    uRadius: { value: 2500 },
    uPx: { value: 1 },
  };

  // ---- the stars ----
  const starGeo = new THREE.BufferGeometry();
  const starMat = new THREE.ShaderMaterial({
    uniforms: { ...clouds, uRadius: shared.uRadius, uPx: shared.uPx, uFade: { value: 1 } },
    vertexShader: STAR_VS,
    fragmentShader: STAR_FS,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'night-stars';
  stars.frustumCulled = false;
  stars.visible = false;
  stars.renderOrder = -1;
  let catalogue = null;   // { ra, dec, pmra, pmdec, mag, tint }
  let epochJd = null;
  let ofDate = null;      // Float32Array of ra, dec of date (degrees)

  // ---- the Moon ----
  const moonGeo = new THREE.PlaneGeometry(2, 2);
  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      ...clouds,
      uRadius: shared.uRadius,
      uDir: { value: new THREE.Vector3(0, 1, 0) },
      uRight: { value: new THREE.Vector3(1, 0, 0) },
      uUp: { value: new THREE.Vector3(0, 0, -1) },
      uSize: { value: 0.0045 },
      uSunL: { value: new THREE.Vector3(0, 0, 1) },
      uColor: { value: new THREE.Color(1, 1, 1) },
      uEarthshine: { value: 0 },
      uHalo: { value: 0 },
      uAA: { value: 0.15 },
      uFade: { value: 1 },
      uMaria: { value: MARIA.map(selenoVec) },
      uBright: { value: BRIGHT.map(selenoVec) },
    },
    vertexShader: MOON_VS,
    fragmentShader: MOON_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.name = 'night-moon';
  moonMesh.frustumCulled = false;
  moonMesh.visible = false;
  moonMesh.renderOrder = -1;
  scene.add(stars, moonMesh);

  const state = {
    date: null, time: null, moon: null, share: 0, up: 0, limitingMag: -2, starsShown: 0,
    moonSemidiameterDeg: 0.26, stars: 0,
  };
  let lastArgs = null;
  const _v = new THREE.Vector3();

  async function load() {
    if (!dataBase) return;
    try {
      const res = await fetch(`${dataBase}/sky/bright_stars.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const doc = await res.json();
      const n = doc.stars.length;
      catalogue = {
        n,
        ra: new Float64Array(n), dec: new Float64Array(n),
        pmra: new Float64Array(n), pmdec: new Float64Array(n),
        mag: new Float32Array(n),
      };
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      doc.stars.forEach((s, i) => {
        catalogue.ra[i] = s[1] / 1000; catalogue.dec[i] = s[2] / 1000;
        catalogue.mag[i] = s[3] / 100;
        catalogue.pmra[i] = s[5]; catalogue.pmdec[i] = s[6];
        const t = starTint(s[4] === null ? null : s[4] / 100);
        col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b;
      });
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      starGeo.setAttribute('aLum', new THREE.BufferAttribute(new Float32Array(n), 1));
      starGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
      state.stars = n;
      epochJd = null;
      if (lastArgs) setTime(lastArgs);
    } catch (err) {
      problems.push(`night-sky: the stars could not be read (${err?.message ?? err}); the night has no stars`);
    }
  }
  const loaded = load();

  /** The stars' places for the date: proper motion and precession, once per date. */
  function placeStars(jd) {
    if (!catalogue) return;
    if (epochJd !== null && Math.abs(jd - epochJd) < 30) return;
    epochJd = jd;
    ofDate = ofDate ?? new Float64Array(catalogue.n * 2);
    for (let i = 0; i < catalogue.n; i++) {
      const s = starOfDate(catalogue.ra[i], catalogue.dec[i], catalogue.pmra[i], catalogue.pmdec[i], jd);
      ofDate[i * 2] = s.raDeg; ofDate[i * 2 + 1] = s.decDeg;
    }
  }

  function setStars(jd, sunEl, share) {
    if (!catalogue) { stars.visible = false; return; }
    placeStars(jd);
    const lim = limitingMagnitude(sunEl, share);
    state.limitingMag = lim;
    const lst = gmstDeg(jd) + lon;
    const pos = starGeo.getAttribute('position');
    const lum = starGeo.getAttribute('aLum');
    const size = starGeo.getAttribute('aSize');
    const d = [0, 0, 0];
    let shown = 0;
    for (let i = 0; i < catalogue.n; i++) {
      const mag = catalogue.mag[i];
      // The catalogue is sorted brightest first: past the limit, none is seen.
      if (mag > lim + 0.4) { lum.array[i] = 0; continue; }
      const hz = horizontal(lst - ofDate[i * 2], ofDate[i * 2 + 1], lat);
      if (hz.elevationDeg < -0.5) { lum.array[i] = 0; continue; }
      skyDirection(hz.azimuthDeg, hz.elevationDeg, d);
      pos.array[i * 3] = d[0]; pos.array[i * 3 + 1] = d[1]; pos.array[i * 3 + 2] = d[2];
      const seen = mag + EXTINCTION_K * (airmass(hz.elevationDeg) - 1);
      const fade = smoothstep(lim + 0.4, lim - 0.8, seen);
      if (fade <= 0) { lum.array[i] = 0; continue; }
      // Flux, compressed a little (the eye's and a photograph's response), and a point a
      // touch larger for a bright star, as glare makes it.
      lum.array[i] = STAR_ZERO * 10 ** (-0.4 * 0.75 * seen) * fade;
      size.array[i] = 2.2 + 1.1 * Math.max(0, 2.5 - seen) ** 0.8;
      shown++;
    }
    pos.needsUpdate = true; lum.needsUpdate = true; size.needsUpdate = true;
    state.starsShown = shown;
    stars.visible = shown > 0;
  }

  function setMoon(moon, sunDir, sunEl, jd) {
    const fade = 1 - smoothstep(-4, 2, sunEl);
    moonMesh.visible = fade > 0 && moon.elevationDeg > -1.5;
    if (!moonMesh.visible) return;
    const u = moonMat.uniforms;
    const dir = new THREE.Vector3(...skyDirection(moon.azimuthDeg, moon.elevationDeg));
    u.uDir.value.copy(dir);
    // Lunar north: the Moon's axis stands within 1.5° of the ecliptic's pole (Cassini),
    // so the pole of the ecliptic, carried to this sky, sets the maria's turn.
    const pole = eclipticToEquatorial(0, 90, obliquityDeg(jd));
    const lst = gmstDeg(jd) + lon;
    const ph = horizontal(lst - pole.raDeg, pole.decDeg, lat);
    const poleDir = new THREE.Vector3(...skyDirection(ph.azimuthDeg, ph.elevationDeg));
    const up = poleDir.addScaledVector(dir, -poleDir.dot(dir)).normalize();
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();
    u.uUp.value.copy(up); u.uRight.value.copy(right);
    // The sun in the disc's frame, at the computed phase angle exactly; its side from the
    // sun's own direction on the sky.
    const s = sunDir.clone();
    const sx = s.dot(right); const sy = s.dot(up);
    const sl = Math.hypot(sx, sy) || 1;
    const i = moon.phaseAngleDeg * DEG;
    u.uSunL.value.set((sx / sl) * Math.sin(i), (sy / sl) * Math.sin(i), Math.cos(i));
    // Through the air: dimmer and redder low down (V-band extinction, steeper in blue).
    const X = airmass(Math.max(moon.elevationDeg, -0.5));
    u.uColor.value.setRGB(
      MOON_RADIANCE * 1.0 * 10 ** (-0.4 * 0.14 * (X - 1)),
      MOON_RADIANCE * 0.97 * 10 ** (-0.4 * EXTINCTION_K * (X - 1)),
      MOON_RADIANCE * 0.9 * 10 ** (-0.4 * 0.42 * (X - 1)),
    );
    // Earthshine: the Earth's lit share as the Moon sees it, faint on the dark limb.
    u.uEarthshine.value = 0.004 * (1 - moon.illuminated) ** 2;
    u.uHalo.value = 0.035 * 10 ** (-0.4 * (moon.magnitude + 12.73));
    u.uFade.value = fade;
    state.moonSemidiameterDeg = moon.semidiameterDeg;
  }

  /**
   * The date and hour moved (world.js applyGrade). Returns the Moon's share of the night
   * and where its light comes from.
   */
  function setTime({ date, time, sunAzimuthDeg, sunElevationDeg }) {
    lastArgs = { date, time, sunAzimuthDeg, sunElevationDeg };
    const jd = julianDay(date, time, lon);
    const moon = moonAt(jd, lat, lon);
    const { share, up } = moonShare(moon);
    state.date = date; state.time = time; state.moon = moon; state.share = share; state.up = up;
    const sunDir = new THREE.Vector3(...skyDirection(sunAzimuthDeg, sunElevationDeg));
    setMoon(moon, sunDir, sunElevationDeg, jd);
    setStars(jd, sunElevationDeg, share);
    starMat.uniforms.uFade.value = 1;
    return { moon, share, up };
  }

  /** Once a frame: the sphere they sit on, and the Moon's smallest drawn size. */
  function update(camera) {
    if (!stars.visible && !moonMesh.visible) return;
    shared.uRadius.value = camera.far * 0.94;
    shared.uPx.value = renderer.getPixelRatio();
    if (moonMesh.visible) {
      const h = renderer.getDrawingBufferSize(_v).y || 800;
      const pxAngle = (camera.fov * DEG) / h;
      const rad = Math.max(state.moonSemidiameterDeg * DEG, (MOON_MIN_PX / 2) * pxAngle);
      moonMat.uniforms.uSize.value = Math.tan(rad);
      moonMat.uniforms.uAA.value = Math.min(0.5, (1.2 * pxAngle) / rad);
    }
  }

  return {
    setTime,
    update,
    stars,
    moon: moonMesh,
    loaded,
    /** Harness: what is drawn, and why. */
    get state() { return { ...state, moonVisible: moonMesh.visible, starsVisible: stars.visible }; },
    dispose() {
      scene.remove(stars, moonMesh);
      starGeo.dispose(); starMat.dispose(); moonGeo.dispose(); moonMat.dispose();
    },
  };
}
