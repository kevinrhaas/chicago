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
 * draw per template at two levels of detail. The nearest few take the full template and their
 * rigging (one merged line set); the rest the coarse one. Every instance matrix is written each
 * frame (a few hundred numbers); nothing is rebuilt as the visitor moves.
 *
 * THE DAY AND THE YEAR. By day the tugs steam and the schooners sail; at night they lie still,
 * canvas furled. In winter the harbour is shut (Andreas II p. 73: closed at least three months),
 * so nothing is at anchor or under way, and the river's hulls lie up under snow.
 *
 * THE FIRE. On the fire clock (api.fire), the nine vessels Andreas II p. 77 lists as destroyed
 * burn where they lie when the fire reaches their quay, and are left black hulks burnt to the
 * deck (Colbert and Chamberlin p. 280: "black hulks of vessels"); every other hull on a quay the
 * fire reached is gone before it comes ("escaped by being towed up the North Branch").
 */
import * as THREE from 'three';
import { vesselMaterial, vesselLight, ropeMaterial } from './vessel-model.js';
import { FLEET_KINDS, buildFleetTemplate } from './fleet-model.js';
import { createFleetHelm } from './fleet-helm.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** The full template and its rigging this near (by detail), and at most this many at once. */
const NEAR_M = { full: 320, balanced: 240, light: 150 };
const NEAR_CAP = { full: 22, balanced: 14, light: 8 };
/** Past this a hull is a speck in the haze: Balanced and Light leave her out (Full draws every one). */
const FAR_M = { full: Infinity, balanced: 4200, light: 2800 };
/** A hull on a quay the fire reached is towed away this many minutes before it gets there. */
const TOWED_AHEAD_MIN = 45;
const SET_STATES = new Set(['schooner', 'schooner3']);

const GRADE = { attested: 'attested', inferred: 'inferred', reconstructed: 'reconstructed' };

/** The vessel material, taught the instance's topside paint and its char (aFleet.x) and burn line (aFleet.y). */
function fleetMaterial(confidence) {
  const mat = vesselMaterial({ seed: 1871, confidence, weathered: true });
  mat.name = 'fleet-1871';
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.vertexShader = 'attribute vec2 aFleet;\nvarying vec2 vFleet;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
  #ifdef USE_INSTANCING_COLOR
  vColor.xyz = mix(vColor.xyz, color.xyz, step(0.5, aKind));   // only the planking takes the paint
  #endif
  vFleet = aFleet;`);
    shader.fragmentShader = 'varying vec2 vFleet;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
  if (vFleet.x > 0.001) {
    if (vFleet.x > 0.5 && vVesselY > vFleet.y) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.027), smoothstep(0.0, 1.0, vFleet.x));
  }
  #include <emissivemap_fragment>`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${key.call(mat)}|fleet-1871-v1`;
  return mat;
}

/** Local (x forward, z starboard) of a pose → ENU. */
function toEnu(p, x, z) {
  const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  return [p.e + fe * x + fn * z, p.n + fn * x - fe * z];
}

export function createFleet({
  doc, terrain = null, confidence = null, problems = [], detail = 'full', coarse = false,
  hour = () => null, season = () => 'summer', fire = () => null,
  city = () => null, people = () => null, pilot = () => null,
} = {}, out) {
  const group = out.group;
  group.name = 'fleet-1871';
  const tier = coarse ? 'light' : (detail === 'light' ? 'light' : detail === 'balanced' ? 'balanced' : 'full');
  const mat = fleetMaterial(confidence);
  const rope = ropeMaterial();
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
      rec, id: rec.id, kind: rec.kind, L: k.hull.L, B: k.hull.B,
      pose: { e: rec.e ?? 0, n: rec.n ?? 0, bearing: rec.bearing ?? 0 },
      s: rec.s0 ?? 0, phase: (vessels.length * 0.6180339) % 1,
      paint: new THREE.Color().setRGB(rec.paint[0] / 255, rec.paint[1] / 255, rec.paint[2] / 255, THREE.SRGBColorSpace),
      present: true, char: 0, catchMin: undefined, key: null, near: false, heel: 0,
    };
    vessels.push(v);
    byId.set(v.id, v);
  }
  out.vessels = vessels;
  out.census.vessels = vessels.length;
  /* ---------------------------------------------------------------- the helm (fleet-helm.js) */
  // routeAt is a hoisted function below.
  const helm = createFleetHelm({ vessels, byId, routeAt: (route, s) => routeAt(route, s), terrain, city, people,
    confidence, problems, season });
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
      const cap = Math.max(1, near ? Math.min(capFor(key), NEAR_CAP[tier]) : capFor(key));
      const aFleet = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
      aFleet.setUsage(THREE.DynamicDrawUsage);
      t.geometry.setAttribute('aFleet', aFleet);
      const mesh = new THREE.InstancedMesh(t.geometry, mat, cap);
      mesh.name = `fleet-${id}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = near;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.visible = false;
      mesh.userData.fleet = true;
      group.add(mesh);
      if (near && t.lines) lineTemplates.set(key, t.lines.getAttribute('position').array);
      m = { mesh, cap, aFleet, dims: t.dims, used: 0 };
    } catch (err) {
      problems.push(`fleet: template ${id} refused — ${err.message}`);
      m = null;
    }
    meshes.set(id, m);
    return m;
  }
  // The rigging of the near hulls, one line set rewritten when they move or change.
  const lineGeo = new THREE.BufferGeometry();
  let lineCap = 0;
  const lines = new THREE.LineSegments(lineGeo, rope);
  lines.name = 'fleet-rigging';
  lines.frustumCulled = false;
  group.add(lines);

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
  let fireIso = null, fireMin = null, fireWant = 0;
  const minutesOf = (iso) => {
    if (!iso) return null;
    const t = Date.parse(`${iso}:00Z`);
    return Number.isFinite(t) ? t / 60000 : null;
  };
  async function learnCatchTimes(api) {
    const want = ++fireWant;
    for (const v of vessels) {
      if (v.catchMin !== undefined) continue;
      if (v.rec.fate !== 'burned' && v.rec.fate !== 'towed') { v.catchMin = null; continue; }
      const [e, n] = v.rec.bank ?? [v.pose.e, v.pose.n];
      try {
        const iso = await api.catchAt(e, n);
        if (want !== fireWant) return;
        v.catchMin = minutesOf(iso);
      } catch { v.catchMin = null; }
    }
  }
  let unsub = null;
  function watchFire() {
    const api = fire();
    if (!api?.onFire || unsub) return;
    unsub = api.onFire((iso) => {
      fireIso = iso ?? null;
      fireMin = minutesOf(fireIso);
      if (fireIso) void learnCatchTimes(api);
    });
  }

  /* ---------------------------------------------------------------- each frame */
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let clock = 0, lineIn = 0, lastNearKey = '';
  out.update = (dt, camera) => {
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
      v.char = 0;
      if (fireMin !== null && v.catchMin != null) {
        if (r.fate === 'towed' && fireMin > v.catchMin - TOWED_AHEAD_MIN) v.present = false;
        if (r.fate === 'burned') v.char = smooth((fireMin - v.catchMin - 4) / 22);
      }
      // Kevin, 2026-12-04: any of them can be taken out (fleet-helm.js); one taken, or left, lies where the visitor put her.
      if (v.present && helm.steers(v, { windFrom })) {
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
          v.heel = (rel > 180 ? 1 : -1) * 4 * DEG;
        } else {
          v.key = defaultKey(v.kind);
          v.heel = 0;
        }
      } else {
        v.key = defaultKey(v.kind);
      }
      v.d = Math.hypot(v.pose.e - ce, v.pose.n - cn);
    }
    helm.update(dt, camera, { pilotNow: pilot()?.craft ?? null });
    // The nearest take the full template.
    const cap = NEAR_CAP[tier], reach = NEAR_M[tier];
    const near = vessels.filter((v) => v.present && v.d < reach).sort((a, b) => a.d - b.d).slice(0, cap);
    const nearSet = new Set(near);
    for (const m of meshes.values()) if (m) m.used = 0;
    let drawn = 0, sailing = 0;
    for (const v of vessels) {
      v.near = nearSet.has(v);
      if (!v.present || v.d > FAR_M[tier]) continue;
      const s = slot(v.key, v.near) ?? slot(v.key, false);
      if (!s || s.used >= s.cap) continue;
      const i = s.used++;
      // A breath of the water under her: a few centimetres of heave and a little roll.
      const w = clock * 0.9 + v.phase * 6.28;
      const heave = 0.03 * Math.sin(w) + (v.rec.state === 'underway' || v.speed ? 0.05 * Math.sin(w * 1.7) : 0);
      v.heave = heave;
      const roll = v.heel + 0.006 * Math.sin(w * 0.8 + 1.3);
      pos.set(v.pose.e, heave, -v.pose.n);
      e3.set(roll, (90 - v.pose.bearing) * DEG, 0.003 * Math.sin(w * 0.7), 'YZX');
      q.setFromEuler(e3);
      m4.compose(pos, q, one);
      s.mesh.setMatrixAt(i, m4);
      s.mesh.setColorAt(i, v.paint);
      s.aFleet.setXY(i, v.char, (s.dims.deckY ?? 2) + 0.5);
      v.matrix = v.matrix ?? new THREE.Matrix4();
      v.matrix.copy(m4);
      drawn++;
      if (v.key.includes(':set')) sailing++;
    }
    for (const m of meshes.values()) {
      if (!m) continue;
      m.mesh.count = m.used;
      m.mesh.visible = m.used > 0;
      if (m.used) { m.mesh.instanceMatrix.needsUpdate = true; m.mesh.instanceColor.needsUpdate = true; m.aFleet.needsUpdate = true; }
    }
    out.census.drawn = drawn;
    out.census.sailing = sailing;
    out.census.near = near.length;
    // The rigging of the near hulls: rewritten when the set or a mover among them changes.
    const nearKey = near.map((v) => `${v.id}:${v.key}:${v.char > 0.5 ? 1 : 0}`).join(',');
    const moving = near.some((v) => v.rec.route || helm.isAway(v));
    lineIn -= dt;
    if (nearKey !== lastNearKey || (moving && lineIn <= 0)) {
      writeLines(near);
      lineIn = 0.05;
      lastNearKey = nearKey;
    }
  };

  function defaultKey(kind) {
    if (kind === 'propeller' || kind === 'tug') return `${kind}:steam`;
    if (kind === 'canal_boat') return 'canal_boat:moored';
    return `${kind}:furled`;
  }

  const tmp = new THREE.Vector3();
  function writeLines(near) {
    let count = 0;
    const parts = [];
    for (const v of near) {
      if (v.char > 0.5 || !v.matrix) continue;
      const t = lineTemplates.get(v.key);
      if (!t) continue;
      parts.push([v, t]);
      count += t.length;
    }
    // The tow line, tug's bitts to the schooner's bow.
    const tows = near.filter((v) => v.rec.tow_of && byId.get(v.rec.tow_of)?.present);
    count += tows.length * 6;
    if (count > lineCap) {
      lineCap = Math.ceil(count * 1.3 / 6) * 6;
      lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lineCap), 3).setUsage(THREE.DynamicDrawUsage));
    }
    const arr = lineGeo.getAttribute('position')?.array;
    if (!arr) { lines.visible = false; return; }
    let o = 0;
    for (const [v, t] of parts) {
      for (let i = 0; i < t.length; i += 3) {
        tmp.set(t[i], t[i + 1], t[i + 2]).applyMatrix4(v.matrix);
        arr[o++] = tmp.x; arr[o++] = tmp.y; arr[o++] = tmp.z;
      }
    }
    for (const v of tows) {
      const tug = byId.get(v.rec.tow_of);
      const [ae, an] = toEnu(tug.pose, -tug.L * 0.32, 0);
      const [be, bn] = toEnu(v.pose, v.L * 0.5 + 0.5, 0);
      arr.set([ae, 1.6, -an, be, 2.2, -bn], o); o += 6;
    }
    lineGeo.setDrawRange(0, o / 3);
    lineGeo.getAttribute('position').needsUpdate = true;
    lines.visible = o > 0;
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
      const air = v.char > 0.5 ? k.F + 1 : (v.kind === 'canal_boat' ? 3 : v.kind === 'tug' ? 11 : v.kind === 'propeller' ? 15 : 34);
      for (const [x0, x1, z, y1] of [[-k.L / 2, k.L / 2, k.B / 2, k.F + 3], [-k.L * 0.3, k.L * 0.3, 0.6, air]]) {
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
    const fireNow = fireMin !== null && v.catchMin != null && r.fate === 'burned' && v.char > 0.05;
    const doing = fireNow ? 'Burning where she lies, and left a black hulk.'
      : r.state === 'moored' ? (season() === 'winter' ? 'Laid up at a quay for the winter.' : 'Moored at a quay of the river.')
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
      libertyIds: doc.liberty ? [doc.liberty] : [],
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
  out.fleet = { routeAt, vessels, meshes, census: out.census };
  out.dispose = () => {
    unsub?.();
    for (const m of meshes.values()) if (m) { m.mesh.geometry.dispose(); m.mesh.dispose?.(); }
    lineGeo.dispose(); mat.dispose(); rope.dispose();
    helm.dispose();
  };
  group.userData.census = out.census;
  return out;
}
