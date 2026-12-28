// SPDX-License-Identifier: GPL-3.0-or-later
// T-4696, T-4697. Loaded only for an explicit desktop study. All distances in metres.
// A street-level analogue of prefiltered visibility in Precomputed Light Field Probes.
// The town's rectangular building records supply the blockers, even outside the view.
// Do not treat these reconstructed material responses as measured historic reflectance.
const SIZE = 32, STEP = 2, PAD = 16, SIDE = SIZE + 2 * PAD;
const directions = [[1,0], [1,1], [0,1], [-1,1], [-1,0], [-1,-1], [0,-1], [1,-1]];

// T-4703. Trace backwards from the first occupied sample to the face the ray
// entered. Compare travel times to the two entry planes in placement-local
// coordinates by cross multiplication, including rays parallel to a wall.
// North in the plan is -Z in the renderer.
function wallLight(b, e, n, dx, dy, sun) {
  const { cos, sin } = b;
  const de = e - b.e, dn = n - b.n;
  const vx = cos * dx + sin * dy, vz = sin * dx - cos * dy;
  const tx = b.w / 2 + Math.sign(vx) * (cos * de + sin * dn);
  const tz = b.d / 2 + Math.sign(vz) * (sin * de - cos * dn);
  return tx * Math.abs(vz) < tz * Math.abs(vx)
    ? -Math.sign(vx) * (cos * sun.x - sin * sun.z)
    : -Math.sign(vz) * (sin * sun.x + cos * sun.z);
}

export function probeField(city, e0, n0, sun, data = new Uint8Array(SIZE * SIZE * 4)) {
  // Grid axes are east, north. Query the 64 m collision index at most nine times.
  const west = e0 - SIDE, south = n0 - SIDE;
  const buildings = new Set();
  for (let e = west; e <= west + SIDE * STEP; e += 64)
    for (let n = south; n <= south + SIDE * STEP; n += 64)
      for (const b of city.footprintsNear(e, n)) buildings.add(b);
  const cells = new Array(SIDE * SIDE);
  for (const b of buildings) {
    if (b.isTree || !(b.h > 0)) continue;
    const face = city.rowValue?.(b.row, 'facade') || b.t?.material;
    const red = face === 'brick' && b.t?.material !== 'timber';
    const wall = { b, red };
    const x0 = Math.max(0, Math.floor((b.e - b.radius - west) / STEP));
    const y0 = Math.max(0, Math.floor((b.n - b.radius - south) / STEP));
    const x1 = Math.min(SIDE, Math.ceil((b.e + b.radius - west) / STEP));
    const y1 = Math.min(SIDE, Math.ceil((b.n + b.radius - south) / STEP));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const de = west + STEP * (x + 0.5) - b.e, dn = south + STEP * (y + 0.5) - b.n;
      if (Math.abs(b.cos * de + b.sin * dn) >= b.w / 2 ||
          Math.abs(b.sin * de - b.cos * dn) >= b.d / 2) continue;
      const i = y * SIDE + x;
      if (!cells[i] || b.h > cells[i].b.h) cells[i] = wall;
    }
  }
  // At the first visible wall along each ray, estimate the portion facing the sun.
  // Differential brick tint and neutral fill occupy separate channels for comparison.
  data.fill(0);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const offset = (y * SIZE + x) * 4, i = (y + PAD) * SIDE + x + PAD;
    if (cells[i]) continue;
    const e = west + STEP * (x + PAD + 0.5), n = south + STEP * (y + PAD + 0.5);
    let warm = 0, total = 0;
    for (const [dx, dy] of directions) {
      const len = dx && dy ? Math.SQRT2 : 1;
      const direct = (dy * sun.z - dx * sun.x) / len;
      if (direct <= 0) continue;
      for (let k = 1; k * len <= PAD; k++) {
        const wall = cells[i + k * (dx + dy * SIDE)];
        if (!wall) continue;
        // Cap the directional lobe by actual facade incidence. Even a
        // backlit facade blocks farther sources along the same ray.
        const light = wallLight(wall.b, e + k * STEP * dx, n + k * STEP * dy, dx, dy, sun);
        if (light <= 0) break;
        const d = k * len * STEP;
        const weight = Math.min(direct, light) * Math.min(1, wall.b.h / d) * (1 - d / 36);
        total += weight;
        if (wall.red) warm += weight;
        break;
      }
    }
    data[offset] = Math.min(255, Math.round(105 * warm));
    data[offset + 1] = Math.min(255, Math.round(105 * total));
  }
  return data;
}

// Both studies modify the existing Ultra composite, after reflections but before
// the display grade. lin is display-linear, already tone mapped.
const BOUNCE = /* glsl */ `
  // The clamped outer texels have no two-sided depth derivative. A zero
  // tangent there can produce a NaN normal and sample an unrelated wall.
  if (uProbeOn && src.a > 0.95 && distM < 24.0 &&
      all(greaterThan(p, ivec2(0))) && all(lessThan(p, ivec2(uFull) - 1))) {
    vec3 here = (uViewInv * vec4(pointView, 1.0)).xyz;
    vec3 normalWorld = mat3(uViewInv) * normalAtPx(p, pointView);
    vec3 outside = here + normalWorld * 1.25;
    vec2 st = (vec2(outside.x, -outside.z) - uProbeCenter) / 64.0 + 0.5;
    vec2 lightRG = texture(uProbes, st).rg;
    float shade = 1.0 - smoothstep(0.0, 0.55, dot(normalWorld, uStreetSun));
    float nearWeight = 1.0 - smoothstep(15.0, 24.0, distM);
    float street = 1.0 - smoothstep(5.0, 12.0, abs(here.y - uViewInv[3].y));
    vec3 shift = lightRG.g * vec3(0.19) + lightRG.r * vec3(0.60, -0.10, -0.18);
    lin += lin * (1.0 - clamp(lin, 0.0, 1.0)) * shift * shade * nearWeight * street * uDay;
  }`;

// T-4697. Mie-like forward scattering with g=0.65. Fade out as the EXISTING
// FogExp2 closes so neither the clear sky nor the horizon seam changes.
const HAZE = /* glsl */ `
  if (uAirDensity > 0.0 && distM > 45.0) {
    vec3 sight = mat3(uViewInv) * (pointView / distM);
    float mu = clamp(dot(sight, uStreetSun), -1.0, 1.0);
    float phase = pow(0.1225 / (1.4225 - 1.3 * mu), 1.5);
    float depthM = -pointView.z * uAirDensity;
    float trans = exp(-depthM * depthM);
    float path = smoothstep(45.0, 340.0, distM) * trans;
    float low = 1.0 - smoothstep(0.05, 0.45, uStreetSun.y);
    vec3 skyLight = mix(uAirColour, vec3(1.0, 0.91, 0.79), 0.26 + low * 0.34);
    lin = mix(lin, skyLight, uDay * path * (0.025 + 0.30 * phase));
  }`;

export function createStreetOptics(T, { brickBounce, sunHaze }) {
  const sun = new T.Vector3(), center = new T.Vector2(), lastSun = new T.Vector3();
  const uniforms = { uDay: { value: 0 }, uStreetSun: { value: sun } };
  let probes, lastCity;
  if (brickBounce) {
    probes = new T.DataTexture(new Uint8Array(SIZE * SIZE * 4), SIZE, SIZE);
    probes.magFilter = probes.minFilter = T.LinearFilter;
    Object.assign(uniforms, { uProbes: { value: probes }, uProbeCenter: { value: center }, uProbeOn: { value: false } });
  }
  if (sunHaze) Object.assign(uniforms, { uAirDensity: { value: 0 }, uAirColour: { value: new T.Color() } });

  return {
    uniforms,
    bytes: probes?.image.data.byteLength ?? 0,
    shader(source) {
      return source.replace('uniform sampler2D tFrame;', `uniform sampler2D tFrame;
        uniform float uDay;
        uniform vec3 uStreetSun;
        ${brickBounce ? 'uniform sampler2D uProbes; uniform vec2 uProbeCenter; uniform bool uProbeOn;' : ''}
        ${sunHaze ? 'uniform float uAirDensity; uniform vec3 uAirColour;' : ''}`)
        .replace('vec3 display = toSRGB(lin);', `
          if (uDay > 0.0 && uShow == 0.0 && texelFetch(tDepth, p, 0).r < 1.0) {
            vec3 pointView = viewAtPx(p);
            float distM = length(pointView);
            ${brickBounce ? BOUNCE : ''}
            ${sunHaze ? HAZE : ''}
          }
          vec3 display = toSRGB(lin);`);
    },
    update(camera, look) {
      uniforms.uDay.value = 0;
      if (!look?.streetSun || !(look.daylight > 0)) return;
      sun.copy(look.streetSun.position).sub(look.streetSun.target.position).normalize();
      if (!(sun.y > 0)) return;
      uniforms.uDay.value = Math.min(1, look.daylight);
      if (sunHaze) {
        uniforms.uAirDensity.value = look.air?.density ?? 0;
        if (look.air) uniforms.uAirColour.value.copy(look.air.color);
      }
      if (!probes) return;
      const city = look.block;
      uniforms.uProbeOn.value = !!city?.footprintsNear;
      if (!uniforms.uProbeOn.value) return;
      // Snapped origin, overlapping probes on exactly the same world coordinates.
      const pos = camera.matrixWorld.elements;
      const e = Math.round(pos[12] / 8) * 8, n = Math.round(-pos[14] / 8) * 8;
      if (lastCity === city && center.x === e && center.y === n && lastSun.distanceToSquared(sun) < 0.0001) return;
      probeField(city, e, n, sun, probes.image.data);
      center.set(e, n);
      lastSun.copy(sun);
      lastCity = city;
      probes.needsUpdate = true;
    },
    release() {
      probes?.dispose();
      lastCity = null;
    },
  };
}
