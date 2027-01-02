// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-water-1893.js — the 1893 fair's water mirrors the palaces round it, and a craft with way
 * on leaves a wake (T-4612).
 *
 * The walkthrough audit of 2026-12-24 (finding 93-01): the Grand Basin, the lagoons and the canals
 * were "a flat blue-grey sheet" that "shows clouds only: no reflection of the white buildings, no
 * ripples, no wake behind the launches. From the air the same water turns dark green."
 *
 *  - THE PALACES IN THE WATER. The terrain's water already mirrors the sky and its clouds along a
 *    waved surface (terrain.js) and the small boats (fair-hull-reflections.js). This adds the
 *    buildings: the mirrored ray is met with each nearby hall as a box on its surveyed footprint,
 *    at its recorded height, in its recorded wall colour, lit by the frame's own sun. No second
 *    render of the fair: a dozen ray and box tests on the water's own pixels.
 *    The surface ruffles the image near the eye, so the water reads as moving.
 *  - A WAKE. A craft under way throws a bow wave that opens astern, the water closing behind her
 *    in a pale trail. It is drawn on the water itself from her place, heading and speed, and it
 *    replaces the dashes that stood for a wake (marine-landing-1893.js waterGlints).
 *  - THE SHALLOWS. The lawn met the water in one hard line (finding 93-02). The terrain's own bed
 *    shelves from every earth bank; where less than two feet of water lies over it the bed now
 *    shows through, muddy, and the water laps along its edge. The bed's depth is read once from
 *    the terrain into one small texture. The Grand Basin, walled in masonry (basin-quay-1893.js),
 *    has no shallows.
 *  - FROM THE AIR. Looking straight down, the water kept only its silt colour and read dark green
 *    beside the same water seen blue from the bank. A share of the sky now stays in it at any
 *    angle, so one stretch of water keeps one colour family from the bank and from above.
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-water-mirror-4612): how strongly the water mirrors, the
 * ruffle, the arcade drawn in a mirrored wall, the wake's shape and length, and the share of sky
 * kept from above. The footprints, heights and colours are the scene's own records. Ultra's
 * screen-space reflections stay in charge where they run (uChiUltraWater).
 */
import { TEA, teaPlan } from './japanese-tea-1893.js';
import { Color, DataTexture, LinearFilter, RedFormat, UnsignedByteType, Vector4 } from 'three';

const LIMIT = 12;      // halls met per pixel
const WAKES = 4;       // craft whose wake is drawn at once
const SHORE_M = 40, SHORE_STEP_M = 10;
const SHOAL_DEEP_M = 1.275;   // the bed is recorded to this depth, 5 mm a step
const installed = new WeakMap();
const hook = 'outgoingLight = mix(outgoingLight, chiSky, clamp(chiF, 0.0, 0.70));';

/** The court's paving above the datum (docs/RESEARCH/worlds-fairs/1893/GRAND-BASIN.md, ground checks). */
const PAVING_M = 1.718;
/** Sky kept in the water seen from straight above, as a share of the mirror. */
export const SKY_FROM_ABOVE = 0.3;

const mirror = /* glsl */`
    chiF = max(chiF, uPalFloor);
    if (uPalCount > 0 && uChiUltraWater < 1.0) {
      // A ruffled surface draws a mirrored wall out along the line of sight and shakes it
      // sideways. Calmed where a pixel spans the ripple, as the waves above are.
      float palCalm = 1.0 - smoothstep(0.7, 3.0, chiPx);
      vec2 palW = vChiWorld.xz * 2.9 + vec2(1.1, -0.8) * uPalTime;
      float palN = sin(palW.x + 1.7 * sin(palW.y * 0.61)) * sin(palW.y * 0.83 - 0.4 * uPalTime);
      vec3 palR = chiRd;
      palR.y *= 1.0 + 0.2 * palCalm * palN;
      // T-4840. Short crossing wavelets break the image of the cornice
      // into bands. Tilt the ray across the line of sight, so both banks
      // show the effect. Filter these finer waves first as the eye recedes.
      float palFine = 1.0 - smoothstep(0.12, 0.64, chiPx);
      float palChop = sin(dot(palW, vec2(1.14, 2.23)) + 2.2 * palN);
      palR.xz += vec2(-chiRd.z, chiRd.x) * (0.011 * palCalm * palN + 0.024 * palFine * palChop);
      palR.y *= 1.0 + 0.095 * palFine * palChop;
      float palT = 1.0e9;
      vec3 palWall = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
      vec3 palSun = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      vec3 palKey = directionalLights[0].color;
#else
      vec3 palSun = vec3(0.0, 1.0, 0.0);
      vec3 palKey = vec3(0.0);
#endif
      // What a wall takes from the sky and the ground, as a share of the key: a wall in
      // shade under a clear sky sits near a fifth of the same wall in sun.
      vec3 palFill = 0.075 * dot(palKey, vec3(0.3333)) * vec3(0.88, 0.96, 1.12);
      for (int i = 0; i < ${LIMIT}; i++) {
        if (i >= uPalCount) break;
        vec4 a = uPalA[i], b = uPalB[i];
        vec2 dl = vChiWorld.xz - a.xy;
        vec2 p = vec2(a.z * dl.x + a.w * dl.y, a.z * dl.y - a.w * dl.x);
        vec2 d = vec2(a.z * palR.x + a.w * palR.z, a.z * palR.z - a.w * palR.x);
        d = sign(d) * max(abs(d), vec2(1.0e-5));
        d += step(abs(d), vec2(0.0)) * 1.0e-5;
        vec2 t1 = (-b.xy - p) / d, t2 = (b.xy - p) / d;
        vec2 tn = min(t1, t2), tf = max(t1, t2);
        float ty = (b.z - vChiWorld.y) / palR.y;
        float tNear = max(max(tn.x, tn.y), ty);
        float tFar = min(min(tf.x, tf.y), (b.w - vChiWorld.y) / palR.y);
        if (tFar > tNear && tNear > 0.0 && tNear < palT) {
          palT = tNear;
          bool onX = tn.x > tn.y;
          vec2 nrm = onX ? -sign(d.x) * vec2(a.z, a.w) : -sign(d.y) * vec2(-a.w, a.z);
          // Met from below, a part stands on the hall under it: its soffit is not drawn, its wall is.
          float lit = ty >= max(tn.x, tn.y) ? 0.3 : max(dot(nrm, palSun.xz), 0.0);
          vec3 wall = uPalC[i].rgb * (palKey * (lit * 0.3183) + palFill);
          if (uPalC[i].a > 0.5) {
            // The arcade every palace wore: dark bays between pale piers.
            float u = onX ? p.y + tNear * d.y : p.x + tNear * d.x;
            float f = (vChiWorld.y + tNear * palR.y - b.z) / max(b.w - b.z, 1.0);
            float bay = abs(fract(u / 7.3) - 0.5);
            float open = (1.0 - smoothstep(0.27, 0.33, bay)) * smoothstep(0.10, 0.14, f) * (1.0 - smoothstep(0.56, 0.62, f));
            // Seen along the wall the bays close up to less than a pixel: they go before they shimmer.
            float inc = abs(onX ? d.x : d.y) / max(length(d), 1.0e-4);
            wall *= 1.0 - 0.34 * open * smoothstep(0.16, 0.42, inc) * (1.0 - smoothstep(140.0, 380.0, chiDist + tNear)) * (1.0 - smoothstep(0.5, 1.6, chiPx));
          }
          palWall = wall;
        }
      }
      if (palT < 1.0e8) {
        // Haze takes a far wall as it takes the far shore.
        palWall = mix(palWall, chiSky, smoothstep(500.0, 1500.0, chiDist + palT));
        chiSky = mix(chiSky, palWall, 0.9 * (1.0 - uChiUltraWater));
      }
    }
`;

const shoal = /* glsl */`
    if (uShoalBox.z > 0.0) {
      vec2 shoalUv = (vChiWorld.xz - uShoalBox.xy) * uShoalBox.zw;
      if (shoalUv.x > 0.0 && shoalUv.x < 1.0 && shoalUv.y > 0.0 && shoalUv.y < 1.0) {
        float shoalDepth = texture2D(uShoalBed, shoalUv).r * ${SHOAL_DEEP_M.toFixed(3)};
        // The bed shows through the first hand of water and is lost by knee depth.
        float shoalSeen = 1.0 - smoothstep(0.03, 0.52, shoalDepth);
        if (shoalSeen > 0.0) {
#if NUM_DIR_LIGHTS > 0
          vec3 shoalKey = directionalLights[0].color * (0.3183 * max(inverseTransformDirection(directionalLights[0].direction, viewMatrix).y, 0.0));
#else
          vec3 shoalKey = vec3(0.0);
#endif
          vec3 shoalBed = vec3(0.30, 0.285, 0.20) * (shoalKey + 0.3 * chiSky);
          outgoingLight = mix(outgoingLight, shoalBed, 0.8 * shoalSeen * shoalSeen);
          // The water's edge comes and goes a hand's breadth up the bank.
          float shoalLap = 1.0 - smoothstep(0.0, 0.05, shoalDepth - 0.02 - 0.018 * sin(uPalTime * 0.9 + vChiWorld.x * 0.31 + vChiWorld.z * 0.27));
          outgoingLight = mix(outgoingLight, chiSky * 1.1 + 0.01, 0.3 * shoalLap * (1.0 - smoothstep(0.6, 2.0, chiPx)));
        }
      }
    }
`;

const wake = /* glsl */`
    if (uWakeCount > 0 && chiDist < 400.0) {
      float wakeSeen = 1.0 - smoothstep(0.6, 2.5, chiPx);
      for (int i = 0; i < ${WAKES}; i++) {
        if (i >= uWakeCount) break;
        vec4 a = uWakeA[i], b = uWakeB[i];
        vec2 dl = vChiWorld.xz - a.xy;
        float s = b.x - dot(dl, a.zw);                 // metres astern of the stem
        float q = abs(dot(dl, vec2(-a.w, a.z)));       // metres off her line
        if (s < 0.0 || s > 90.0 || q > 34.0) continue;
        // The blade leaves a ring behind in the water, not on the hull.
        // Work only within the metre or so that the last stroke can reach.
        vec4 dip = uOarDip[i];
        if (dip.w > 0.0 && chiPx < 0.22) {
          vec2 off = vChiWorld.xz - dip.xy;
          if (dot(off, off) < 2.56) {
            float r = length(off) - 0.49 * dip.z;
            float band = 0.043 + min(0.10, chiPx);
            float lip = exp(-r * r / (band * band));
            float inner = (r + 0.135) / band;
            float strength = dip.w * (1.0 - smoothstep(0.05, 0.22, chiPx));
            outgoingLight *= 1.0 - 0.52 * strength * exp(-inner * inner);
            outgoingLight = mix(outgoingLight, chiSky * 1.42 + 0.06, 0.67 * strength * lip);
          }
        }
        float astern = max(s - 2.0 * b.x, 0.0);        // metres astern of the sternpost
        // The bow wave opens at the angle a ship's wake keeps (about nineteen degrees a side).
        float arm = 0.34 * s;
        float w = 0.16 + 0.03 * s;
        float broken = 0.86 + 0.14 * sin(s * 1.3 + b.w);
        float crest = exp(-pow((q - arm) / w, 2.0)) * broken * exp(-s / 26.0) * step(b.y * 0.8, q);
        float trough = exp(-pow((q - arm + 1.7 * w) / (1.3 * w), 2.0)) * exp(-s / 20.0) * step(b.y * 0.8, q);
        // Astern the water closes over her track: a pale, streaked trail, and the slow
        // waves that follow a hull across the V.
        float trail = exp(-pow(q / (0.75 * b.y + 0.02 * astern), 2.0)) * exp(-astern / 16.0) * step(0.001, astern)
          * (0.7 + 0.3 * sin(astern * 2.6 + q * 5.0 + b.w));
        float follow = (0.5 + 0.5 * sin(astern * 2.05)) * (1.0 - smoothstep(0.55 * arm, arm, q)) * exp(-astern / 12.0) * step(0.001, astern);
        float k = b.z * wakeSeen * (1.0 - uChiUltraWater * 0.5);
        outgoingLight *= 1.0 - 0.30 * k * trough;
        outgoingLight = mix(outgoingLight, chiSky * 1.18 + 0.02, clamp(k * (0.62 * crest + 0.34 * trail + 0.10 * follow), 0.0, 0.8));
      }
    }
`;

function uniforms(water) {
  if (installed.has(water)) return installed.get(water);
  const vectors = (n) => ({ value: Array.from({ length: n }, () => new Vector4()) });
  const data = {
    uPalA: vectors(LIMIT), uPalB: vectors(LIMIT), uPalC: vectors(LIMIT), uPalCount: { value: 0 },
    uPalTime: { value: 0 }, uPalFloor: { value: 0 },
    uOarDip: vectors(WAKES), uWakeA: vectors(WAKES), uWakeB: vectors(WAKES), uWakeCount: { value: 0 },
    uShoalBed: { value: null }, uShoalBox: { value: new Vector4(0, 0, 0, 0) },
  };
  const prior = water.onBeforeCompile, key = water.customProgramCacheKey();
  water.customProgramCacheKey = () => key + '|fair-water-1893';
  water.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer);
    Object.assign(shader.uniforms, data);
    shader.fragmentShader = `
uniform int uPalCount, uWakeCount;
uniform float uPalTime, uPalFloor;
uniform vec4 uPalA[${LIMIT}], uPalB[${LIMIT}], uPalC[${LIMIT}];
uniform vec4 uWakeA[${WAKES}], uWakeB[${WAKES}], uOarDip[${WAKES}];
uniform sampler2D uShoalBed;
uniform vec4 uShoalBox;
` + shader.fragmentShader.replace(hook, mirror + hook + shoal + wake);
  };
  installed.set(water, data);
  water.needsUpdate = true;
  return data;
}

/**
 * One part of a building as a box: its centre, the unit vector along its longest side, its half
 * sizes along and across that side, and its foot and top above the datum.
 */
export function partBox(part, ground = PAVING_M) {
  const pts = part.pts;
  if (!Array.isArray(pts) || pts.length < 3 || !(part.height_m > 0)) return null;
  let ax = 1, az = 0, longest = 0;
  for (let i = 0; i < pts.length; i++) {
    const [e0, n0] = pts[i], [e1, n1] = pts[(i + 1) % pts.length];
    const dx = e1 - e0, dz = -(n1 - n0), len = Math.hypot(dx, dz);
    if (len > longest) { longest = len; ax = dx / len; az = dz / len; }
  }
  let lo = Infinity, hi = -Infinity, lo2 = Infinity, hi2 = -Infinity;
  for (const [e, n] of pts) {
    const u = e * ax - n * az, v = -n * ax - e * az;
    lo = Math.min(lo, u); hi = Math.max(hi, u); lo2 = Math.min(lo2, v); hi2 = Math.max(hi2, v);
  }
  const u = (lo + hi) / 2, v = (lo2 + hi2) / 2;
  return {
    x: u * ax - v * az, z: u * az + v * ax, ax, az,
    hx: (hi - lo) / 2, hz: (hi2 - lo2) / 2,
    // A hall's foot is taken down to the water, so its bank is mirrored with it and no strip of
    // sky lies between the far shore and the wall's image.
    base: part.base_m ? ground + part.base_m : 0, top: ground + part.height_m,
  };
}

/** Every box the water may mirror: the fair's halls, the Administration Building, the Republic. */
export function mirroredBoxes(doc) {
  const boxes = [];
  const add = (part, fallback) => {
    const box = partBox(part);
    if (!box || box.top - box.base < 4 || box.hx * box.hz < 12) return;
    const glass = part.style === 'glass';
    box.color = new Color(glass ? (part.roof ?? '#869a94') : (part.wall ?? fallback ?? '#f3e9ce'));
    box.arcade = !glass && !part.base_m && box.top - box.base > 11 && box.hx > 20 ? 1 : 0;
    box.reach = Math.hypot(box.hx, box.hz);
    box.size = (box.top - box.base) * Math.max(box.hx, box.hz);
    boxes.push(box);
  };
  for (const district of doc.fair_districts ?? []) for (const b of district.buildings ?? []) {
    // The tea garden's record is a whole plot. Its water would show that plot as one brown wall
    // (plate 49), so the hall and the house stand in for it.
    if (b.id === 'japanese_tea_house') {
      const { ring } = teaPlan(b);
      for (const t of [TEA.hall, TEA.house]) add({ pts: ring(t.at), height_m: t.eave + t.rise * .6, wall: '#8f8468' });
      for (const part of b.parts.slice(1)) add(part);
    } else for (const part of b.parts ?? []) add(part);
  }
  for (const part of doc.fair_landmark?.footprints ?? []) add(part, doc.fair_landmark.wall);
  const republic = doc.fair_basin?.sites?.find((s) => s.model === 'republic');
  if (republic) {
    // French's figure and her pier: gilt above, stone below (GRAND-BASIN.md: hem about 11 m,
    // cap about 38 m above the water, on a footing about 11 m square).
    const water = doc.fair_basin.water_m ?? 0.193;
    const at = { x: republic.e, z: -republic.n, ax: 1, az: 0, arcade: 0 };
    boxes.push({ ...at, hx: 5.5, hz: 5.5, base: water, top: water + 11.25, color: new Color('#e9dfc6'), reach: 7.8, size: 62 * 4 });
    boxes.push({ ...at, hx: 3.2, hz: 2.4, base: water + 11.25, top: water + 36, color: new Color('#c9a032'), reach: 4, size: 80 * 4 });
  }
  return boxes;
}

/**
 * How deep the water lies over the terrain's bed, round the fair's inland waters: one byte a
 * cell, 0 at the waterline (and on land) to 255 at SHOAL_DEEP_M and deeper. The Grand Basin is
 * written deep throughout: its banks are masonry walls, not shelving earth.
 */
export function shoalBed(ground, level, doc, cell = 2.5) {
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const district of doc.fair_districts ?? []) for (const b of district.buildings ?? []) for (const part of b.parts ?? []) {
    for (const [e, n] of part.pts ?? []) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
  }
  if (!ground || !(e1 > e0) || !(n1 > n0)) return null;
  e0 -= 60; e1 += 60; n0 -= 60; n1 += 60;
  const w = Math.min(1024, Math.ceil((e1 - e0) / cell)), h = Math.min(1024, Math.ceil((n1 - n0) / cell));
  const ce = (e1 - e0) / w, cn = (n1 - n0) / h;
  const columbia = doc.fair_basin?.sites?.find((s) => s.model === 'columbia');
  const republic = doc.fair_basin?.sites?.find((s) => s.model === 'republic');
  const len = columbia && republic ? Math.hypot(republic.e - columbia.e, republic.n - columbia.n) : 0;
  const ae = len ? (republic.e - columbia.e) / len : 0, an = len ? (republic.n - columbia.n) / len : 0;
  const data = new Uint8Array(w * h);
  // Row 0 is the box's north edge: world z = -n runs with the texture's v.
  for (let j = 0; j < h; j++) {
    const n = n1 - (j + 0.5) * cn;
    for (let i = 0; i < w; i++) {
      const e = e0 + (i + 0.5) * ce;
      let depth = level - ground(e, n);
      if (len && depth > 0) {
        const along = (e - columbia.e) * ae + (n - columbia.n) * an, across = (n - columbia.n) * ae - (e - columbia.e) * an;
        if (along > -40 && along < len + 90 && Math.abs(across) < 105) depth = SHOAL_DEEP_M;
      }
      data[j * w + i] = Math.max(0, Math.min(255, Math.round(depth / SHOAL_DEEP_M * 255)));
    }
  }
  return { data, w, h, x0: e0, z0: -n1, sx: e1 - e0, sz: n1 - n0 };
}

/**
 * Does a wooded shore stand between the eye and a hall? Walking the line from one to the other,
 * water, then forty metres or more of land, then water again is the Wooded Island or a point of
 * the shore, and its trees hide the hall's foot and its image (the Transportation Building from
 * the Lagoon's east bank). A walk or a bridge between two waters is narrower and hides nothing.
 */
export function shoreBetween(ground, level, x0, z0, box) {
  if (!ground) return false;
  const dx = box.x - x0, dz = box.z - z0, whole = Math.hypot(dx, dz) || 1;
  const far = whole - Math.min(box.hx, box.hz);
  let wet = false, land = 0;
  for (let d = 0; d < far; d += SHORE_STEP_M) {
    const water = ground(x0 + dx * d / whole, -(z0 + dz * d / whole)) <= level + 0.03;
    if (water) { if (wet && land >= SHORE_M) return true; wet = true; land = 0; } else if (wet) land += SHORE_STEP_M;
  }
  return false;
}

/**
 * Patch the water once and return the per-frame update. `pieces` are the inland craft
 * (water-transport-1893.js): each mesh's place and turn are read where it lies. `ground` is the
 * terrain's height at (e, n), for telling water from land.
 */
export function fairWater1893(water, doc, pieces, group, detail, ground = null) {
  const u = uniforms(water);
  const boxes = mirroredBoxes(doc);
  const level = doc.fair_basin?.water_m ?? 0.193;
  if (!u.uShoalBed.value) {
    const bed = shoalBed(ground, level, doc, detail === 'light' ? 5 : 2.5);
    if (bed) {
      const texture = new DataTexture(bed.data, bed.w, bed.h, RedFormat, UnsignedByteType);
      texture.magFilter = texture.minFilter = LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      u.uShoalBed.value = texture;
      u.uShoalBox.value.set(bed.x0, bed.z0, 1 / bed.sx, 1 / bed.sz);
      water.addEventListener?.('dispose', () => texture.dispose());
    }
  }
  const count = detail === 'light' ? 5 : LIMIT;
  const craft = (pieces ?? []).filter((p) => p.site && p.mesh).map((p) => {
    // The shader's wake stands in for the dashes; the mesh's own `visible` stays the service's
    // word on whether she has way on.
    if (p.wake?.mesh?.material) p.wake.mesh.material.visible = false;
    return { mesh: p.mesh, rowed: p.site.kind === 'gondola', stroke: 0, age: 3, dipX: 0, dipZ: 0,
      half: p.site.length_m / 2, beam: p.site.width_m / 2, launch: p.site.kind === 'launch',
      x: p.mesh.position.x, z: p.mesh.position.z, dx: 0, dz: -1, speed: 0, phase: boxes.length + p.site.e % 6.283 };
  });
  let clock = 0, sinceSort = 1e9, sortX = Infinity, sortZ = Infinity;
  const near = [];
  u.uPalFloor.value = SKY_FROM_ABOVE;
  return (dt, camera, transitDt = dt) => {
    u.uPalCount.value = 0; u.uWakeCount.value = 0;
    if (!camera?.position || !group.visible) { u.uPalFloor.value = 0; return; }
    u.uPalFloor.value = SKY_FROM_ABOVE;
    const waveStep = dt > 0 ? Math.min(dt, 0.25) : 0;
    clock += waveStep; u.uPalTime.value = clock % 3600;
    const eye = camera.position;
    sinceSort += waveStep;
    if (sinceSort > 0.4 || (eye.x - sortX) ** 2 + (eye.z - sortZ) ** 2 > 400) {
      sinceSort = 0; sortX = eye.x; sortZ = eye.z;
      for (const b of boxes) {
        const gap = Math.max(Math.hypot(eye.x - b.x, eye.z - b.z) - b.reach, 30);
        b.weight = gap > 1600 ? 0 : b.size / (gap * gap);
      }
      boxes.sort((p, q) => q.weight - p.weight);
      // Only the leading boxes are asked about the shore: a hidden one gives its place to the next.
      let kept = 0;
      for (const b of boxes) {
        if (!(b.weight > 0) || kept >= count) { b.hidden = true; continue; }
        b.hidden = shoreBetween(ground, level, eye.x, eye.z, b);
        if (!b.hidden) kept++;
      }
    }
    let used = 0;
    for (const b of boxes) {
      if (used >= count || !(b.weight > 0)) break;
      if (b.hidden) continue;
      u.uPalA.value[used].set(b.x, b.z, b.ax, b.az);
      u.uPalB.value[used].set(b.hx, b.hz, b.base, b.top);
      u.uPalC.value[used].set(b.color.r, b.color.g, b.color.b, b.arcade);
      used++;
    }
    u.uPalCount.value = used;

    // Fair transit advances the boats by up to one visible second.
    // Use that interval for measured speed and oar age on slow frames.
    const step = transitDt > 0 && Number.isFinite(transitDt) ? Math.min(transitDt, 1) : 0;
    near.length = 0;
    for (const c of craft) {
      const { mesh } = c;
      const mx = mesh.position.x, mz = mesh.position.z;
      if (step > 0) {
        const vx = (mx - c.x) / step, vz = (mz - c.z) / step, v = Math.hypot(vx, vz);
        // A craft set down somewhere new (a ride begun, a launch sent home) has not sailed there.
        const sailed = v < 12 ? v : 0;
        if (v >= 12 || !mesh.visible) { c.speed = 0; c.age = 3; c.stroke = 0; }
        c.speed += (sailed - c.speed) * Math.min(1, step * 2.5);
        if (c.rowed) {
          c.age += step;
          // The after oar in marine-landing-1893 reaches out on the right.
          // A stroke every 2.6 m at rowing pace is an estimate. A berth,
          // reset or teleport must not start a new stroke.
          if (sailed <= 0.15 || !mesh.visible) c.stroke = 0;
          else if ((c.stroke -= sailed * step) <= 0) {
            c.stroke += 2.6;
            const yaw = mesh.rotation.y, cos = Math.cos(yaw), sin = Math.sin(yaw);
            const aft = c.half * 0.58 + 1.94, side = c.beam * 0.71 + 1.56;
            c.dipX = mx + cos * side + sin * aft;
            c.dipZ = mz - sin * side + cos * aft;
            c.age = 0;
          }
        }
        if (sailed > 0.15) { c.dx = vx / v; c.dz = vz / v; }
      }
      c.x = mx; c.z = mz;
      if (!mesh.visible || c.speed < 0.12) continue;
      c.range2 = (eye.x - mx) ** 2 + (eye.z - mz) ** 2;
      if (c.range2 < 420 ** 2) near.push(c);
    }
    if (near.length > WAKES) near.sort((p, q) => p.range2 - q.range2);
    const wakes = Math.min(near.length, WAKES);
    for (let i = 0; i < wakes; i++) {
      const c = near[i];
      const fade = Math.min(1, c.age * 6) * Math.max(0, 1 - c.age / 2.35);
      u.uOarDip.value[i].set(c.dipX, c.dipZ, c.age, fade * Math.min(1, c.speed / 0.75));
      u.uWakeA.value[i].set(c.x, c.z, c.dx, c.dz);
      // A launch at her five miles an hour throws the full wake; a gondola under one oar, less.
      u.uWakeB.value[i].set(c.half, c.beam, Math.min(1, c.speed / 2.2) * (c.launch ? 1 : 0.7), c.phase);
    }
    u.uWakeCount.value = wakes;
  };
}
