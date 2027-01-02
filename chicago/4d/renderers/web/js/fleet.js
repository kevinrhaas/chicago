/**
 * fleet.js — the port of Chicago's vessels on 8 October 1871 (T-3877).
 *
 * Kevin, 2026-11-29: vessels in the 1871 river and harbour, "schooners, propellers and tugs at
 * the quays and in the harbour, as the Ruger 1868 view shows them crowded".
 *
 * data/boats/vessels_1871.json (tools/lay_fleet_1871.py) lays every hull: moored at the quays of
 * the main river and the branches, at anchor in the outer basin and the offing, and under way
 * (tugs on their round out between the piers, one with a schooner on her line; schooners
 * reaching across the wind in the offing). vessels.js hands a doc of kind 'fleet' here.
 *
 * COST. Each kind and canvas state is ONE template (fleet-model.js), drawn as instances: one
 * draw per template at two levels of detail. The nearest few take the full template; the rest the
 * coarse one. Every instance matrix is written each frame (a few hundred numbers); nothing is
 * rebuilt as the visitor moves.
 *
 * NOTHING POPS (T-3553; Kevin, 2026-12-04: "the ships masts and ropes when walking up they pop on
 * screen ... at all resolution levels"). A hull passes between the two details over a band, the
 * two meshes sharing her pixels in a complementary screen-door dither (aFleet.z), and the band's
 * edge is the cap-th nearest hull's distance, which moves smoothly as the visitor walks, so no
 * hull drops out of the near set at once. Every drawn hull carries her rigging and a line down
 * every spar, each line drawn as much of a pixel as the rope or spar covers at its distance
 * (fleet-model.js Rigging), so a mast too thin for its mesh to cover a pixel stays a faint line
 * and a shroud fades with distance rather than appearing; the small stuff (ratlines, running
 * gear) fades out inside the near band. Balanced and Light let the far hulls go in a dither too.
 *
 * THE DAY AND THE YEAR. By day the tugs steam and the schooners sail; at night they lie still,
 * canvas furled. In winter the harbour is shut (Andreas II p. 73: closed at least three months),
 * so nothing is at anchor or under way, and the river's hulls lie up under snow.
 *
 * THE FIRE (fleet-fire.js). On the fire clock (api.fire), the nine vessels Andreas II p. 77 lists
 * as destroyed burn where they lie, with their own flames, smoke and light (city-fire.js setHulls),
 * their masts burning down, and are left black hulks burnt to the deck (Colbert and Chamberlin
 * p. 280: "black hulks of vessels"); every other hull on a quay the fire reached is gone before it
 * comes ("escaped by being towed up the North Branch"). A hull out with the visitor is in neither.
 */
import * as THREE from 'three';
import { prepareStaticTemplate } from './upload-release.js';
import { vesselMaterial, vesselLight } from './vessel-model.js';
import { FLEET_KINDS, buildFleetTemplate } from './fleet-model.js';
import { createFleetHelm, easeHeel } from './fleet-helm.js';
import { patchRiverWater } from './river-water-1871.js';
import { createWakes } from './wakes-1871.js';
import { FIRE_FROM, RAIN_FROM, TOWED_AHEAD_MIN, WHOLE_M, catchPlaces, hullBurn, hullCatch, hullHeights, hullRecord, poseHullRecord } from './fleet-fire.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** The full template and its rigging this near (by detail), and at most this many at once. */
const NEAR_M = { full: 320, balanced: 240, light: 150 };
const NEAR_CAP = { full: 22, balanced: 14, light: 8 };
/** The near template comes in over this share of the near reach (and never wider than a third of it). */
const NEAR_BAND = 0.3;
/** Past this a hull is a speck in the haze: Balanced and Light let her go (Full draws every one) over the last FAR_BAND of it. */
const FAR_M = { full: Infinity, balanced: 4200, light: 2800 };
const FAR_BAND = 0.15;
/** T-4187: a Detail change eases the hulls between their old and new detail over this long (s). */
const RETIER_S = 1.2;
/** Lines read a little heavier than their bare width (a photograph's halation round a dark line on the sky). */
const ROPE_GAIN = 1.6;
/** The small stuff (ratlines, running gear) is gone this far inside the near band's edge (a hull's half length). */
const FINE_INSET_M = 30;
/** A hull towed clear of the fire fades from the water over this long (s), never at a stroke. */
const TOWED_FADE_S = 5;
/** Her masts burn down in this many steps of her lines (each step rewrites the still hulls' rigging). */
const RIG_STEP_M = 3;
const SET_STATES = new Set(['schooner', 'schooner3']);

const GRADE = { attested: 'attested', inferred: 'inferred', reconstructed: 'reconstructed' };

/** Value noise over a hull, for her ragged burnt edge and the coals in her. */
const CHAR_GLSL = `float fleetHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float fleetNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fleetHash(i), fleetHash(i + vec2(1.0, 0.0)), f.x), mix(fleetHash(i + vec2(0.0, 1.0)), fleetHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
/** The vessel material, taught the instance's topside paint its char (aFleet.x), burn line (aFleet.y) and heat (aFleet.w). */
function fleetMaterial(confidence) {
  const mat = vesselMaterial({ seed: 1871, confidence, weathered: true });
  mat.name = 'fleet-1871';
  // Each hull's wear seed rides with her (aVesselSeed, vessel-model.js), not where she lies now.
  mat.defines = { ...(mat.defines ?? {}), VESSEL_SEED_ATTR: '' };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.vertexShader = 'attribute vec4 aFleet;\nvarying vec4 vFleet;\nvarying vec3 vFleetAt;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
  #ifdef USE_INSTANCING_COLOR
  vColor.xyz = mix(vColor.xyz, color.xyz, step(0.5, aKind));   // only the planking takes the paint
  #endif
  vFleet = aFleet;
  vFleetAt = position;`);
    shader.fragmentShader = `varying vec4 vFleet;
varying vec3 vFleetAt;
${CHAR_GLSL}` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
  // Between the two details (and fading out far off), a complementary screen-door: z > 0 keeps
  // the pixels under z, z < 0 the rest; 1 keeps all.
  if (vFleet.z < 0.999) {
    float hz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vFleet.z >= 0.0 ? hz >= vFleet.z : hz < -vFleet.z) discard;
  }
  if (vFleet.x > 0.001) {
    // What stands over the burn line has burnt away, its edge ragged; the line comes down her
    // masts to her rail (fleet-fire.js hullBurn).
    float fRag = fleetNoise(vFleetAt.xz * 1.7) * 0.9 + fleetNoise(vFleetAt.xz * 6.1) * 0.35;
    float fOver = vFleet.y - fRag * 0.8 - vFleetAt.y;
    if (fOver < 0.0) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.027), smoothstep(0.0, 1.0, vFleet.x));
  }
  #include <emissivemap_fragment>
  if (vFleet.w > 0.003) {
    // Alight: coals along what is burning away and in the seams of her planking, the rest of her
    // black against her own flames. Dimmer by night, as the night's exposure brightens them.
    float fUp = vFleet.y - vFleetAt.y;
    float fSeam = fleetNoise(vec2(vFleetAt.x * 0.55 + vFleetAt.z, vFleetAt.y * 5.0)) * 0.6 + fleetNoise(vFleetAt.xz * 3.1 + 7.0) * 0.5;
    float fEdge = 1.0 - smoothstep(0.05, 0.55, fUp);
    float fCoals = 0.55 * smoothstep(0.74, 1.0, fSeam) * (1.0 - smoothstep(0.4, 5.0, fUp)) + 0.5 * fEdge * smoothstep(0.35, 0.8, fSeam);
    totalEmissiveRadiance += vec3(1.0, 0.17, 0.02) * vFleet.w * fCoals * mix(0.3, 1.0, uVesselLight) * step(0.15, vFleetAt.y);
  }`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${key.call(mat)}|fleet-1871-v4`;
  return mat;
}

/**
 * The near hulls' shadow (T-4172 L19, left by PR 2673): the shadow pass draws them through the
 * same screen-door as the colour pass, so over the crossfade band a hull's shadow thins with her
 * near mesh instead of standing whole until the band's outer edge and going at a stroke (the far
 * mesh casts none). A dithered shadow map under the soft shadow filter reads as a lighter shadow.
 */
function fleetDepthMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.name = 'fleet-1871-depth';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec4 aFleet;\nvarying float vFleetZ;\nvarying float vFleetUp;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFleetZ = aFleet.z;\n  vFleetUp = aFleet.y - position.y;');
    shader.fragmentShader = 'varying float vFleetZ;\nvarying float vFleetUp;\n' + shader.fragmentShader.replace('void main() {', `void main() {
  if (vFleetUp < 0.0) discard;   // her masts burnt away
  if (vFleetZ < 0.999) {
    float hz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vFleetZ >= 0.0 ? hz >= vFleetZ : hz < -vFleetZ) discard;
  }`);
  };
  mat.customProgramCacheKey = () => 'fleet-1871-depth-v2';
  return mat;
}

/**
 * The lines' material: each vertex as much of a pixel as its rope or spar covers where it is
 * (aRope.x metres thick, uRopePx pixels per unit of thickness over distance), the small stuff
 * (aRope.y) gone outside uRopeFine, everything gone past uRopeFar; a spar's line (aRope.z) takes
 * the daylight, a rope stays tarred dark. Fog as any line.
 */
function fleetRopeMaterial() {
  const mat = new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false });
  mat.name = 'fleet-1871-rigging';
  const uniforms = {
    uRopePx: { value: 600 }, uRopeFine: { value: new THREE.Vector2(0, 1) },
    uRopeFar: { value: new THREE.Vector2(1e9, 2e9) }, uVesselLight: vesselLight,
  };
  mat.userData.ropeUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute vec3 aRope;
uniform float uRopePx;
uniform vec2 uRopeFine;
uniform vec2 uRopeFar;
uniform float uVesselLight;
varying float vRopeA;
` + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  float ropeD = max(-mvPosition.z, 0.05);
  float ropeA = clamp(aRope.x * ${ROPE_GAIN.toFixed(2)} * uRopePx / ropeD, 0.0, 1.0);
  ropeA *= mix(1.0, 1.0 - smoothstep(uRopeFine.x, uRopeFine.y, ropeD), aRope.y);
  ropeA *= 1.0 - smoothstep(uRopeFar.x, uRopeFar.y, ropeD);
  vRopeA = ropeA;
  #ifdef USE_COLOR
  vColor.rgb *= mix(1.0, mix(0.12, 0.72, uVesselLight), aRope.z);
  #endif`);
    shader.fragmentShader = 'varying float vRopeA;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.a *= vRopeA;
  if (diffuseColor.a < 0.003) discard;`);
  };
  mat.customProgramCacheKey = () => 'fleet-1871-rigging-v1';
  return mat;
}

/**
 * A hull's wear seed (vessel-model.js vVesselSeed), 0..1, from her home: her berth, or the start
 * of her round. The shader once read it from where her instance lay, the same number for a hull
 * that never moves, but one under way (on her round, or at the visitor's helm) got a new one
 * every frame, and her paint and grime swam over her (Kevin, 2026-12-06).
 */
function wearSeed(rec, routes) {
  const start = rec.route ? routes?.[rec.route]?.points?.[0] : null;
  // (a round's hulls share its start: each is told apart by how far round it she starts)
  const e = Number.isFinite(rec.e) ? rec.e : (start?.[0] ?? 0) + (rec.s0 ?? 0) * 0.731;
  const n = Number.isFinite(rec.n) ? rec.n : start?.[1] ?? 0;
  const h = Math.sin(e * 0.1271 + -n * 0.3117) * 43758.5453;
  return h - Math.floor(h);
}

/** Local (x forward, z starboard) of a pose → ENU. */
function toEnu(p, x, z) {
  const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  return [p.e + fe * x + fn * z, p.n + fn * x - fe * z];
}

export function createFleet({
  doc, terrain = null, confidence = null, problems = [], detail = 'full', coarse = false, lowMem = false,
  hour = () => null, season = () => 'summer', fire = () => null,
  city = () => null, people = () => null, pilot = () => null, rail = () => null, horse = () => null,
} = {}, out) {
  const group = out.group;
  group.name = 'fleet-1871';
  let tier = coarse ? 'light' : (detail === 'light' ? 'light' : detail === 'balanced' ? 'balanced' : 'full');
  // T-4145: the river and the harbour the port lies in, as water and not a mirror (river-water-1871.js).
  const river = patchRiverWater(terrain?.water?.material, { windFrom: doc.wind?.from_bearing ?? 225, clouds: tier !== 'light', daylight: vesselLight, city, confidence });
  // T-4187 (Kevin 2026-12-13: "Changing Detail still needs a reload before ships pick it up"): a
  // Detail change takes the new reach, cap and far edge at once, but eases the hulls' share of each
  // detail over RETIER_S, so no hull leaves the near set, or the far draw, at a stroke.
  let retier = 0;
  out.setDetail = level => {
    const was = tier;
    if (!coarse && Object.hasOwn(NEAR_M, level)) tier = level;
    river?.setClouds(tier !== 'light');
    wakes.setDetail(tier);
    if (tier !== was) retier = RETIER_S;
  };
  // Kevin, 2026-12-25: "the boats are missing their wakes" (wakes-1871.js). routeAt is hoisted, below.
  const wakes = createWakes({ light: vesselLight, routeAt: (route, s) => routeAt(route, s), detail: tier });
  group.add(wakes.mesh);
  const mat = fleetMaterial(confidence);
  const depthMat = fleetDepthMaterial();
  const rope = fleetRopeMaterial();
  const ropeU = rope.userData.ropeUniforms;
  const sources = doc.sources ?? {};
  const routes = {};
  for (const [id, r] of Object.entries(doc.routes ?? {})) routes[id] = { ...r, n: r.points.length };
  const windFrom = doc.wind?.from_bearing ?? 225;
  const sailFrom = doc.sailing_hours?.from ?? 6, sailTo = doc.sailing_hours?.to ?? 19;

  /* ---------------------------------------------------------------- the hulls */
  const vessels = [];
  const byId = new Map();
  for (const rec of doc.vessels ?? []) {
    const k = FLEET_KINDS[rec.kind];
    if (!k) { problems.push(`fleet: ${rec.id} refused — no kind '${rec.kind}'`); out.census.refused++; continue; }
    const v = {
      rec, id: rec.id, kind: rec.kind, L: k.hull.L, B: k.hull.B + 2 * (k.guard ?? 0),
      pose: { e: rec.e ?? 0, n: rec.n ?? 0, bearing: rec.bearing ?? 0 },
      s: rec.s0 ?? 0, phase: (vessels.length * 0.6180339) % 1,
      paint: new THREE.Color().setRGB(rec.paint[0] / 255, rec.paint[1] / 255, rec.paint[2] / 255, THREE.SRGBColorSpace),
      present: true, char: 0, burn: null, there: 1, catchMin: undefined, quayMin: null, key: null, near: false, heel: 0,
      seed: wearSeed(rec, doc.routes),
    };
    vessels.push(v);
    byId.set(v.id, v);
  }
  out.vessels = vessels;
  out.census.vessels = vessels.length;
  /* ---------------------------------------------------------------- the helm (fleet-helm.js) */
  // routeAt is a hoisted function below.
  const helm = createFleetHelm({ vessels, byId, routeAt: (route, s) => routeAt(route, s), terrain, city, people, rail, horse,
    confidence, problems, season,
    // T-4413 boats: riding with her master: her round's points, the hour and the sailing hours
    routePoints: (id) => routes[id]?.points ?? null, hour, sailing: [sailFrom, sailTo] });
  helm.setPilot(pilot);
  group.add(helm.group);
  out.things.push(helm.thing);
  out.census.schooners = vessels.filter((v) => v.kind === 'schooner' || v.kind === 'schooner3').length;

  /* ---------------------------------------------------------------- templates, as needed */
  const meshes = new Map();   // `${key}|near` / `${key}|far` → { mesh, cap, aFleet, dims }
  const lineTemplates = new Map();
  const capFor = (key) => vessels.filter((v) => v.kind === key.split(':')[0]).length;
  function slot(key, near) {
    const id = `${key}|${near ? 'near' : 'far'}`;
    let m = meshes.get(id);
    if (m !== undefined) return m;
    try {
      const t = buildFleetTemplate(key, { coarse: !near });
      // A pick tests the hull's box. The fire writes aFleet, and the rigging has its own buffers.
      if (lowMem) prepareStaticTemplate(t.geometry);
      const cap = Math.max(1, near ? Math.min(capFor(key), coarse ? NEAR_CAP.light : NEAR_CAP.full) : capFor(key));
      const aFleet = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      aFleet.setUsage(THREE.DynamicDrawUsage);
      t.geometry.setAttribute('aFleet', aFleet);
      const aSeed = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      aSeed.setUsage(THREE.DynamicDrawUsage);
      t.geometry.setAttribute('aVesselSeed', aSeed);
      const mesh = new THREE.InstancedMesh(t.geometry, mat, cap);
      mesh.name = `fleet-${id}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = near;
      if (near) mesh.customDepthMaterial = depthMat;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.visible = false;
      mesh.userData.fleet = true;
      group.add(mesh);
      if (t.lines && !lineTemplates.has(key)) {
        lineTemplates.set(key, { pos: t.lines.getAttribute('position').array, col: t.lines.getAttribute('color').array, rope: t.lines.getAttribute('aRope').array });
        t.lines.dispose();
      }
      m = { mesh, cap, aFleet, aSeed, dims: t.dims, used: 0 };
    } catch (err) {
      problems.push(`fleet: template ${id} refused — ${err.message}`);
      m = null;
    }
    meshes.set(id, m);
    return m;
  }
  // The lines of every drawn hull, in three sets: the still hulls' rigging and spars (rewritten
  // when who is drawn changes), their small stuff (when the near set changes), and the hulls
  // under way with their tow lines (rewritten as they move).
  const pxSize = new THREE.Vector2();
  function lineSet(name) {
    const geo = new THREE.BufferGeometry();
    const obj = new THREE.LineSegments(geo, rope);
    obj.name = name;
    obj.frustumCulled = false;
    obj.visible = false;
    obj.onBeforeRender = (renderer, scene, cam) => {
      const rt = renderer.getRenderTarget?.();
      const hpx = rt ? rt.height : renderer.getDrawingBufferSize(pxSize).y;
      ropeU.uRopePx.value = hpx * (cam.projectionMatrix?.elements?.[5] ?? 1.6) / 2;
    };
    group.add(obj);
    return { geo, obj, cap: 0, key: '' };
  }
  const still = lineSet('fleet-rigging'), fine = lineSet('fleet-rigging-fine'), moving = lineSet('fleet-rigging-moving');

  /* ---------------------------------------------------------------- routes */
  function routeAt(route, s) {
    const r = routes[route];
    const L = r.length_m, pts = r.points, n = r.n;
    const u = ((((s % L) + L) % L) / L) * n;
    const i = Math.floor(u) % n, f = u - Math.floor(u);
    const a = pts[i], b = pts[(i + 1) % n];
    const turn = ((b[2] - a[2] + 540) % 360) - 180;
    return { e: a[0] + (b[0] - a[0]) * f, n: a[1] + (b[1] - a[1]) * f, bearing: (a[2] + turn * f + 360) % 360 };
  }

  /* ---------------------------------------------------------------- the fire */
  let fireIso = null, fireMin = null, fireWant = 0, snap = true;
  const minutesOf = (iso) => {
    if (!iso) return null;
    const t = Date.parse(`${iso}:00Z`);
    return Number.isFinite(t) ? t / 60000 : null;
  };
  async function learnCatchTimes(api) {
    const want = ++fireWant, from = minutesOf(FIRE_FROM);
    let learned = false;
    for (const v of vessels) {
      if (v.catchMin !== undefined) continue;
      if (v.rec.fate !== 'burned' && v.rec.fate !== 'towed') { v.catchMin = null; continue; }
      const { own, upwind } = catchPlaces({ ...v.rec, e: v.rec.e ?? v.pose.e, n: v.rec.n ?? v.pose.n }, windFrom);
      try {
        const at = minutesOf(await api.catchAt(...own));
        const across = at === null ? [] : await Promise.all(upwind.map(async (p) => minutesOf(await api.catchAt(...p))));
        if (want !== fireWant) return;
        const c = hullCatch({ own: at, upwind: across, from });
        v.catchMin = c?.at ?? null; v.quayMin = c?.quay ?? null;
        learned = true;
      } catch { v.catchMin = null; }
    }
    if (learned) api.setHulls?.(burningHulls);
  }
  /** The hulls alight or still glowing now, as city-fire.js takes a building (fleet-fire.js hullRecord). */
  function burningHulls(iso) {
    const now = minutesOf(iso), list = [];
    if (now === null) return list;
    for (const v of vessels) {
      if (v.rec.fate !== 'burned' || v.catchMin == null || helm.isAway(v)) continue;
      const burn = burnOf(v, now);
      if (burn.heat > 0.02 || burn.embers > 0.04 || burn.smoke > 0.05) list.push(poseHullRecord(v.fireRec ??= hullRecord(v), burn));
    }
    return list;
  }
  const rainMin = minutesOf(RAIN_FROM);
  function burnOf(v, now) {
    const { top, deck } = v.heights ??= hullHeights(v.kind);
    return hullBurn(now - v.catchMin, { quayAfter: v.quayMin - v.catchMin, top, deck, rainAfter: rainMin === null ? null : now - rainMin });
  }
  let unsub = null;
  function watchFire() {
    const api = fire();
    if (!api?.onFire || unsub) return;
    unsub = api.onFire((iso) => {
      const was = fireMin;
      fireIso = iso ?? null;
      fireMin = minutesOf(fireIso);
      // A new hour, or the fire put out: who has gone is gone already. Run on, they fade as they go.
      if (fireMin === null || was === null || Math.abs(fireMin - was) > 2) snap = true;
      if (fireIso) void learnCatchTimes(api);
    });
  }

  /* ---------------------------------------------------------------- each frame */
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // T-4001 (the owner's phone, 2026-12-04): the far hulls are one unculled mesh a kind, so at
  // `light` every hull within FAR_M was drawn whichever way the eye looked (about 200,000
  // triangles downtown). There a far hull outside the view is left out of its mesh (her lines
  // stay as they were); a far hull casts no shadow, so nothing on screen changes. `full` and
  // `balanced` are as they were.
  const frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4(), hullSphere = new THREE.Sphere();
  let clock = 0, lineIn = 0;
  const eased = { edge: null, reach: null, far: null };
  out.update = (dt, camera) => {
    river?.update(dt);
    if (!camera) return;
    watchFire();
    dt = clamp(dt, 0, 0.25);
    clock += dt;
    const sea = season() ?? 'summer';
    const h = hour();
    const day = h == null || (h >= sailFrom && h < sailTo);
    vesselLight.value = h == null ? 1 : clamp(Math.min(h - 4.5, 20.5 - h) / 1.5, 0, 1);
    const winter = sea === 'winter';
    const ce = camera.position.x, cn = -camera.position.z;
    // Who is where, and in what state.
    for (const v of vessels) {
      const r = v.rec;
      v.present = !(winter && r.state !== 'moored');
      v.char = 0; v.burn = null;
      let clear = false;
      if (fireMin !== null && v.catchMin != null && !helm.isAway(v)) {
        clear = r.fate === 'towed' && fireMin > v.catchMin - TOWED_AHEAD_MIN;
        if (r.fate === 'burned') { v.burn = burnOf(v, fireMin); v.char = v.burn.char; }
      }
      v.there = snap ? (clear ? 0 : 1) : clamp(v.there + (clear ? -dt : dt) / TOWED_FADE_S, 0, 1);
      if (v.there <= 0) v.present = false;
      // Kevin, 2026-12-04: any of them can be taken out (fleet-helm.js); one taken, or left, lies where the visitor put her.
      if (v.present && helm.steers(v, { windFrom, dt })) {
        v.key ??= defaultKey(v.kind);
      } else if (r.route) {
        const moving = day && !winter && fireMin === null;
        if (moving) v.s += (r.speed_m_s ?? 3) * dt;
        let p = routeAt(r.route, v.s);
        if (r.tow_of) {
          const tug = byId.get(r.tow_of);
          if (tug) { v.s = tug.s - ((tug.rec.s0 ?? 0) - (r.s0 ?? 0)); p = routeAt(r.route, v.s); }
        }
        v.pose.e = p.e; v.pose.n = p.n; v.pose.bearing = p.bearing;
        // Canvas: set to the wind by day under way, furled at night or under tow.
        if (SET_STATES.has(v.kind) && moving && !r.tow_of) {
          const rel = (((windFrom - p.bearing) % 360) + 360) % 360;
          v.key = `${v.kind}:${rel > 180 ? 'set_s' : 'set_p'}`;
          easeHeel(v, (rel > 180 ? 1 : -1) * 4 * DEG, dt);
        } else {
          v.key = defaultKey(v.kind);
          easeHeel(v, 0, dt);
        }
      } else {
        v.key = defaultKey(v.kind);
      }
      v.d = Math.hypot(v.pose.e - ce, v.pose.n - cn);
    }
    if (fireMin === null || !vessels.some((v) => v.catchMin === undefined)) snap = false;   // (the hours are learned a moment after the clock is set)
    helm.update(dt, camera, { pilotNow: pilot()?.craft ?? null });
    const sailingNow = day && !winter && fireMin === null;
    wakes.update(dt, camera, vessels, (v) => !!v.rec.route && sailingNow && !helm.isAway(v), helm.isAway);
    // The nearest take the full template, coming in over a band whose outer edge is the near
    // reach or, where more hulls than the cap lie inside it, the cap-th nearest's distance (which
    // moves smoothly as the visitor walks, so no hull leaves the near set at a stroke).
    const cap = NEAR_CAP[tier];
    let reach = NEAR_M[tier];
    const inReach = vessels.filter((v) => v.present && v.d < reach).sort((a, b) => a.d - b.d);
    let edge = inReach.length >= cap ? inReach[cap - 1].d : reach;
    let farM = FAR_M[tier];
    // T-4187: after a Detail change the near edge and the far edge travel to the new level's
    // (Full's "none" as just past the farthest hull), and the hulls they pass cross over on the
    // usual bands.
    let farNone = 1;
    for (const v of vessels) if (v.d > farNone) farNone = v.d;
    farNone = farNone / (1 - FAR_BAND) + 1;
    if (retier > 0 && eased.edge != null) {
      const k = Math.min(1, dt / retier);
      retier = Math.max(0, retier - dt);
      eased.edge += (edge - eased.edge) * k;
      eased.reach += (reach - eased.reach) * k;
      eased.far += ((farM === Infinity ? farNone : farM) - eased.far) * k;
      if (retier > 0) {
        edge = eased.edge; reach = eased.reach;
        farM = eased.far;
      }
    } else retier = 0;
    eased.edge = edge; eased.reach = reach;
    eased.far = farM === Infinity ? farNone : farM;
    out.census.retier = retier;
    const band = Math.max(1, Math.min(reach * NEAR_BAND, edge / 3));
    const farIn = farM * (1 - FAR_BAND);
    for (const m of meshes.values()) if (m) m.used = 0;
    let drawn = 0, sailing = 0, nearN = 0, culled = 0;
    const cullFar = tier === 'light';
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const put = (s, v, z) => {
      if (!s || s.used >= s.cap) return false;
      const i = s.used++;
      s.mesh.setMatrixAt(i, m4);
      s.mesh.setColorAt(i, v.paint);
      s.aFleet.setXYZW(i, v.char, v.burn?.cut ?? WHOLE_M, z, v.burn ? Math.max(v.burn.heat, v.burn.embers * 0.45) : 0);
      s.aSeed.setX(i, v.seed);
      return true;
    };
    for (const v of vessels) {
      v.nearF = v.present && v.d < edge ? smooth((edge - v.d) / band) : 0;
      v.farF = farM === Infinity ? 1 : 1 - smooth((v.d - farIn) / (farM - farIn));
      v.near = v.nearF > 0;
      v.drawn = v.present && v.farF > 0;
      if (!v.drawn) continue;
      // A breath of the water under her: a few centimetres of heave and a little roll.
      const w = clock * 0.9 + v.phase * 6.28;
      const heave = 0.03 * Math.sin(w) + (v.rec.state === 'underway' || v.speed ? 0.05 * Math.sin(w * 1.7) : 0);
      v.heave = heave;
      // At the helm the eye rides her deck (boat-pilot.js reads pose.y), so it rises and falls with her.
      if (v.helm) v.pose.y = heave;
      const roll = v.heel + 0.006 * Math.sin(w * 0.8 + 1.3);
      pos.set(v.pose.e, heave, -v.pose.n);
      e3.set(roll, (90 - v.pose.bearing) * DEG, 0.003 * Math.sin(w * 0.7), 'YZX');
      q.setFromEuler(e3);
      m4.compose(pos, q, one);
      v.matrix = v.matrix ?? new THREE.Matrix4();
      v.matrix.copy(m4);
      // her length and her masts (a three-master's are about her length high) in one sphere
      if (cullFar && !v.near && !frustum.intersectsSphere(hullSphere.set(pos, v.L + 10))) { culled++; drawn++; continue; }
      // Both details over the band, sharing her pixels; the far one alone fading out far off.
      let nearDrawn = false;
      // Going (towed clear of the fire): the one detail she mostly wears, fading out.
      if (v.there < 1) {
        const near = v.nearF > 0.5;
        if (!put(slot(v.key, near), v, Math.min(v.there, near ? 1 : v.farF)) && near) put(slot(v.key, false), v, v.there);
        drawn++;
        continue;
      }
      if (v.near) nearDrawn = put(slot(v.key, true), v, v.nearF >= 0.999 ? 1 : v.nearF);
      if (nearDrawn) nearN++;
      if (!nearDrawn || v.nearF < 0.999) put(slot(v.key, false), v, nearDrawn ? -v.nearF : Math.min(1, v.farF));
      drawn++;
      if (v.key.includes(':set')) sailing++;
    }
    // Her hands aboard stand on her deck as it now lies (heave, heel), placed after she is.
    helm.placeAll(dt, camera);
    for (const m of meshes.values()) {
      if (!m) continue;
      m.mesh.count = m.used;
      m.mesh.visible = m.used > 0;
      if (m.used) { m.mesh.instanceMatrix.needsUpdate = true; m.mesh.instanceColor.needsUpdate = true; m.aFleet.needsUpdate = true; m.aSeed.needsUpdate = true; }
    }
    out.census.drawn = drawn;
    out.census.sailing = sailing;
    out.census.near = nearN;
    out.census.culled = culled;
    // The lines: still hulls' rigging when who is drawn changes, their small stuff when the near
    // set does, the hulls under way as they move.
    ropeU.uRopeFine.value.set(Math.max(0, edge - FINE_INSET_M - band), Math.max(0.5, edge - FINE_INSET_M));
    if (farM === Infinity) ropeU.uRopeFar.value.set(1e9, 2e9); else ropeU.uRopeFar.value.set(farIn, farM);
    const rigCut = (v) => (v.burn && v.burn.cut < WHOLE_M ? Math.ceil(v.burn.cut / RIG_STEP_M) * RIG_STEP_M : WHOLE_M);
    const lit = (v) => v.drawn && v.there > 0.5 && v.matrix && rigCut(v) > (v.heights?.deck ?? 0) + RIG_STEP_M;
    // A hull at the visitor's helm, or left by them, moves with the movers (fleet-helm.js).
    const stillNow = vessels.filter((v) => !v.rec.route && !helm.isAway(v) && lit(v));
    const sig = (list) => list.map((v) => `${v.id}:${v.key}:${v.rigCut = rigCut(v)}`).join(',');
    const sk = sig(stillNow);
    if (sk !== still.key) { still.key = sk; writeLines(still, stillNow, false); }
    else rockLines(still);
    const fineNow = stillNow.filter((v) => v.near);
    const fk = sig(fineNow);
    if (fk !== fine.key) { fine.key = fk; writeLines(fine, fineNow, true); }
    else rockLines(fine);
    const movers = vessels.filter((v) => (v.rec.route || helm.isAway(v)) && lit(v));
    lineIn -= dt;
    const mk = sig(movers) + movers.map((v) => (v.near ? 1 : 0)).join('');
    // At the helm, every frame: twenty times a second, her spars and rigging trailed her hull.
    if (mk !== moving.key || (movers.length && (lineIn <= 0 || helm.held))) {
      moving.key = mk;
      lineIn = 0.05;
      writeLines(moving, movers, null);
    }
    out.census.lines = (still.obj.visible ? still.geo.drawRange.count : 0) + (fine.obj.visible ? fine.geo.drawRange.count : 0)
      + (moving.obj.visible ? moving.geo.drawRange.count : 0);
  };

  function defaultKey(kind) {
    if (kind === 'propeller' || kind === 'tug' || kind === 'sidewheeler') return `${kind}:steam`;
    if (kind === 'canal_boat') return 'canal_boat:moored';
    return `${kind}:furled`;
  }

  const tmp = new THREE.Vector3();
  // T-4941. A moored hull still rolls and heaves. Retain the packed
  // segments' offsets in the local template so only their positions need
  // updating between changes of membership, sail or fire cut.
  function rockLines(set) {
    if (!set.obj.visible) return;
    const attr = set.geo.attributes.position;
    attr.clearUpdateRanges();
    for (const { v, t, start, end } of set.spans) {
      if (!frustum.intersectsSphere(hullSphere.set(pos.setFromMatrixPosition(v.matrix), v.L + 10))) continue;
      for (let o = start; o < end; o += 6) {
        const src = set.offsets[o / 6];
        tmp.fromArray(t.pos, src).applyMatrix4(v.matrix).toArray(attr.array, o);
        tmp.fromArray(t.pos, src + 3).applyMatrix4(v.matrix).toArray(attr.array, o + 3);
      }
      attr.addUpdateRange(start, end - start);
    }
    if (attr.updateRanges.length) attr.needsUpdate = true;
  }
  const TOW_RGB = [0.055, 0.045, 0.035];
  /**
   * Write `list`'s lines into `set`: `wantFine` true = only the small stuff, false = all but it,
   * null = everything for the near ones and all but it for the rest (the movers), with tow lines.
   */
  function writeLines(set, list, wantFine) {
    const keepLine = (v, fineFlag) => (wantFine === true ? fineFlag > 0.5 : wantFine === false ? fineFlag < 0.5 : (fineFlag < 0.5 || v.near));
    let count = 0;
    const parts = [];
    for (const v of list) {
      const t = lineTemplates.get(v.key);
      if (!t) continue;
      parts.push([v, t]);
      count += t.pos.length;
    }
    const tows = wantFine === null ? list.filter((v) => v.rec.tow_of && byId.get(v.rec.tow_of)?.drawn) : [];
    count += tows.length * 6;
    if (count > set.cap) {
      set.cap = Math.ceil(count * 1.3 / 6) * 6;
      if (set !== moving) set.offsets = new Uint32Array(set.cap / 6);
      for (const name of ['position', 'color', 'aRope']) {
        set.geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(set.cap), 3).setUsage(THREE.DynamicDrawUsage));
      }
    }
    const P = set.geo.getAttribute('position')?.array;
    if (!P) { set.obj.visible = false; return; }
    const Cc = set.geo.getAttribute('color').array, R = set.geo.getAttribute('aRope').array;
    set.geo.attributes.position.clearUpdateRanges();
    if (set.offsets) set.spans = [];
    let o = 0;
    for (const [v, t] of parts) {
      const start = o;
      for (let i = 0; i < t.pos.length; i += 6) {
        if (!keepLine(v, t.rope[i + 1])) continue;
        if (Math.max(t.pos[i + 1], t.pos[i + 4]) > (v.rigCut ?? WHOLE_M)) continue;   // burnt away with her masts
        if (set.offsets) set.offsets[o / 6] = i;
        for (let j = i; j < i + 6; j += 3) {
          tmp.set(t.pos[j], t.pos[j + 1], t.pos[j + 2]).applyMatrix4(v.matrix);
          P[o] = tmp.x; P[o + 1] = tmp.y; P[o + 2] = tmp.z;
          Cc[o] = t.col[j]; Cc[o + 1] = t.col[j + 1]; Cc[o + 2] = t.col[j + 2];
          R[o] = t.rope[j]; R[o + 1] = t.rope[j + 1]; R[o + 2] = t.rope[j + 2];
          o += 3;
        }
      }
      if (set.offsets && o > start) set.spans.push({ v, t, start, end: o });
    }
    // The tow line, tug's bitts to the schooner's bow.
    for (const v of tows) {
      const tug = byId.get(v.rec.tow_of);
      const [ae, an] = toEnu(tug.pose, -tug.L * 0.32, 0);
      const [be, bn] = toEnu(v.pose, v.L * 0.5 + 0.5, 0);
      P.set([ae, 1.6, -an, be, 2.2, -bn], o);
      Cc.set([...TOW_RGB, ...TOW_RGB], o);
      R.set([0.05, 0, 0, 0.05, 0, 0], o);
      o += 6;
    }
    set.geo.setDrawRange(0, o / 3);
    for (const name of ['position', 'color', 'aRope']) set.geo.getAttribute(name).needsUpdate = true;
    set.obj.visible = o > 0;
  }

  /* ---------------------------------------------------------------- picking */
  const ray = new THREE.Ray(), raycaster = new THREE.Raycaster(), inv = new THREE.Matrix4(), box = new THREE.Box3(), hit = new THREE.Vector3();
  out.pickAt = (ndc, camera) => {
    if (!camera) return null;
    raycaster.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
    let best = null;
    for (const v of vessels) {
      if (!v.present || !v.matrix || v.d > 1200) continue;
      inv.copy(v.matrix).invert();
      ray.copy(raycaster.ray).applyMatrix4(inv);
      const k = FLEET_KINDS[v.kind].hull;
      const air = v.burn && v.burn.cut < WHOLE_M ? Math.max(k.F + 1, v.burn.cut) : (v.kind === 'canal_boat' ? 3 : v.kind === 'tug' ? 11 : v.kind === 'propeller' ? 15 : v.kind === 'sidewheeler' ? 22 : 34);
      for (const [x0, x1, z, y1] of [[-k.L / 2, k.L / 2, k.B / 2 + (FLEET_KINDS[v.kind].guard ?? 0), k.F + 3], [-k.L * 0.3, k.L * 0.3, 0.6, air]]) {
        box.min.set(x0, -0.5, -z); box.max.set(x1, y1, z);
        if (ray.intersectBox(box, hit)) {
          hit.applyMatrix4(v.matrix);
          const d = hit.distanceTo(raycaster.ray.origin);
          if (!best || d < best.distance) best = { v, distance: d, point: hit.clone() };
        }
      }
    }
    if (!best) return null;
    return { id: best.v.id, record: cardFor(best.v), point: best.point, distance: best.distance };
  };

  function cardFor(v) {
    const r = v.rec, k = FLEET_KINDS[r.kind];
    const ids = [...new Set((r.sources ?? []).map((s) => sources[s]?.source).filter(Boolean))];
    const says = (r.sources ?? []).map((s) => sources[s]?.locator).filter(Boolean).join(' ');
    const doing = v.burn?.heat > 0.05 ? 'Burning where she lies.'
      : v.char > 0.5 ? 'A black hulk, burnt to her deck where she lay.'
      : r.state === 'moored' ? (season() === 'winter' ? `Laid up ${r.slip ? 'in the Illinois Central\'s slip' : 'at a quay'} for the winter.`
        : r.slip ? 'Moored along the wall of the Illinois Central\'s slip, by the Central elevators.' : 'Moored at a quay of the river.')
        : r.state === 'anchored' ? (r.reach === 'outer_basin' ? 'At anchor in the outer basin, inside the breakwater.' : 'At anchor in the offing, head to the wind.')
          : r.state === 'towed' ? 'On a tug\'s line, through the harbour.'
            : r.kind === 'tug' ? 'Steaming her round of the harbour, out between the piers and in again.'
              : 'Under sail in the offing, reaching across the wind.';
    const a = (value, confidence, srcs, note) => ({ value, confidence, sources: srcs, note });
    const attributes = {
      kind: a(r.kind.replace('_', ' ').replace('schooner3', 'three-masted schooner'), 'reconstructed', ids, k.words),
      presence: a(r.presence === 'attested' ? 'recorded in the river' : r.presence === 'inferred' ? 'inferred' : 'reconstructed', GRADE[r.presence] ?? 'reconstructed', ids,
        r.note ?? `No record names the hulls that lay in the river on 8 October 1871. The port's own counts bound how many there were and of what kinds: ${says}`),
      length_m: a(k.hull.L, 'reconstructed', [], 'Within the run of her kind on the lakes in the 1860s (L-fleet-1871-3877).'),
      beam_m: a(k.hull.B, 'reconstructed', [], 'Within the run of her kind.'),
      paint: a('her topsides', 'reconstructed', [], 'The lakes\' general practice: white, black or green topsides, white deckhouses, black stacks. Not a record of this hull.'),
    };
    if (r.fate === 'burned') attributes.fire = a('Destroyed in the fire of 8-9 October 1871', 'attested', ['andreas_1885_v2'], sources.andreas_77?.locator ?? '');
    else if (r.fate === 'towed') attributes.fire = a('Towed away before the fire reached her quay', 'reconstructed', ['andreas_1885_v2'], 'Andreas II p. 77: "A number of vessels in the Chicago River, at the time of the fire, escaped by being towed up the North Branch". Which did is not recorded.');
    return {
      id: `fleet:1871:${r.id}`,
      libertyIds: [doc.liberty, r.fate === 'burned' || r.fate === 'towed' ? 'L-1871-river-fire-4644' : null].filter(Boolean),
      sidecar: {
        name: r.title ?? `A ${attributes.kind.value}`,
        phase: null,
        placement: {
          local_e: v.pose.e, local_n: v.pose.n, symbolic_location: doing,
          position_confidence: 'reconstructed', position_sources: [],
          position_note: 'Where she lies or works is laid by tools/lay_fleet_1871.py on the scene\'s water, inside what the sources bound: no record puts a hull at a quay.',
          vertical_anchor: 'water',
        },
        attributes,
        citations: [],
        research_note: `${k.words} The port of Chicago entered 12,330 vessels in 1871 and owned 84 steam vessels, 333 sail and 233 canal boats (Andreas II p. 73); in 1870 over fifty arrived a day (Colbert and Chamberlin pp. 130-131). The Ruger view of 1868 draws the river thick with masts. Her build, paint and berth are reconstructed: ${doc.liberty}.`,
      },
    };
  }

  /* ---------------------------------------------------------------- the rest of the layer's face */
  out.hulls = () => helm.hulls();
  out.bed = (e, n) => helm.bed(e, n);
  out.craftOf = (id) => { const v = byId.get(id); return v ? helm.craftOf(v) : null; };
  Object.defineProperty(out, 'nav', { get: () => helm.nav, configurable: true });
  out.helm = helm;
  out.fleet = { routeAt, vessels, meshes, wakes, census: out.census };
  out.dispose = () => {
    unsub?.();
    fire()?.setHulls?.(null);
    for (const m of meshes.values()) if (m) { m.mesh.geometry.dispose(); m.mesh.dispose?.(); }
    for (const set of [still, fine, moving]) set.geo.dispose();
    mat.dispose(); rope.dispose(); wakes.dispose();
    helm.dispose();
  };
  group.userData.census = out.census;
  return out;
}
