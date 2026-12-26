// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * boat-crew.js — the boatmen and pilots aboard the 1933 lagoon boats and the 1893 fair boats (T-4420).
 *
 * Kevin, 2026-12-18 ("Keep going", on T-4420): the 1933 shuttle launches, the excursion launches
 * and the Water Gate gondola, and the 1893 electric launches, gondolas, the Venetian sailing boat
 * and the Japanese boat all ran with nobody aboard. Each now carries her own man at her helm: a
 * launch's pilot standing at the wheel, a gondolier on the stern deck at his oar, the boatman at a
 * tiller or a sweep. They are figures of the shared people layer (humans.js createActor, as
 * vessels.js puts an 1835 schooner's hands aboard and crowd-walkers.js makes a fair visitor whole),
 * dressed by the year's own wardrobe: in 1933 a ride operator's jacket and peaked cap
 * (fair-wardrobe-1933.js studyLook, role `operator`, as the fair's other operators), in 1893 the
 * fair's working dress. No man of any boat's crew is named in any source; they are anonymous.
 *
 * Where the visitor takes the helm, the man at it steps aside: his figure is not drawn while the
 * visitor steers her, nor while she lies where the visitor left her. Ridden with her own man
 * steering (the 1893 Ride, the 1933 Board), he stays at his place.
 *
 * Cost: a whole figure only while the boat is near (CREW_NEAR_M) and never more than CREW_CAP at
 * once, nearest first; no figure, draw or texture otherwise. Their stations, dress and stance are
 * reconstructed (liberty L-1933-boat-crew-4420).
 *
 * T-4425 (Kevin, 2026-12-19, "Keep going"): under way the men work their boats. A launch's pilot
 * has both hands on the top of his wheel, and the wheel goes round under them as she turns (the
 * rim's angle follows her rate of turn, eased); the gondolier has both hands on his oar's loom,
 * the forward hand at the handle and the other below it, and they go where the oar goes through
 * its stroke (read from the oar as lagoon-boats-1933.js draws it, so hands and oar never part).
 * Lying at a landing they let go and stand easy. The hands are the shared people layer's own
 * two-handed hold (humans.js `handsOn`, as jaunt-stage.js puts a fireman's hands on his branch
 * pipe), reached by its arms (human-actions.js). How a 1933 launch was steered and a gondola
 * rowed at the fair is reconstructed (liberty L-1933-boatmen-work-4425).
 *
 * T-4434 (Kevin, 2026-12-19, "Keep going"): the launch's wheel itself now turns on its shaft with
 * her turn (lagoon-boats-1933.js draws its rim apart), drawn or not; the gondolier keeps his feet
 * on the deck and leans from the ankles with his stroke (humans.js `lean`) instead of sliding fore
 * and aft over them; and the 1893 boatmen hold their helms as the 1933 men do: the electric
 * launch's pilot his wheel, the gondolier and the Japanese boat's man their oars, worked through
 * the stroke under way (fair-boats-1893.js GEAR_1893 draws the gear). Reconstructed (liberty
 * L-1893-boatmen-hands-4434).
 */
import { studyLook } from './fair-wardrobe-1933.js';

const DEG = Math.PI / 180;
export const CREW_NEAR_M = Object.freeze({ full: 140, balanced: 120, light: 90 });
export const CREW_CAP = Object.freeze({ full: 8, balanced: 6, light: 4 });
export const LIBERTY = 'L-1933-boat-crew-4420';

function hash(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Where each 1933 lagoon boat's man stands, in her mesh frame (lagoon-boats-1933.js: x ahead from
 * midships, y up from the water, z to starboard). A launch's wheel is at x 3.16 on her centreline
 * and her boards lie at 0.6 (hull height); the pilot stands just abaft it, a little short so his
 * hat clears the covered launch's awning (2.28 above the water at its ridge). The gondolier stands
 * on the stern deck abaft his oar's fork (x -2.81, z 0.71), where the visitor's eye goes at her oar
 * (lagoon-helm-1933.js HELM_EYE).
 */
export const STATIONS_1933 = Object.freeze({
  // T-4425: close enough to the wheel to hold it (its rim a forearm and a hand before him).
  launch: Object.freeze({ x: 2.95, y: 0.6, z: 0, heading: 0, scale: 0.92 }),
  // T-4425: on the stern deck behind his oar's handle, turned a little to port of her bow as a
  // gondolier stands to an oar worked on his right, the loom across before him to the fork.
  gondola: Object.freeze({ x: -3.75, y: 0.42, z: 0.1, heading: -45, scale: 1 }),
});
/** A 1933 launch's wheel (lagoon-boats-1933.js launch(): hub at x 3.16, 1.22 up, on her centreline; rim radius 0.2). */
export const WHEEL_1933 = Object.freeze({ x: 3.16, y: 1.22, z: 0, r: 0.2 });
/** The gondola's oar (lagoon-boats-1933.js): its pivot in the fork, and the shaft's way per unit
 *  of its own measure (blade(t, 0)), the handle at t -0.57 and the blade beyond t 0.86. */
export const OAR_1933 = Object.freeze({ pivot: Object.freeze([-2.81, 0.9, 0.71]), dir: Object.freeze([1.41, -0.9, 1.69]), handle: -0.57 });
/** Where each hand is on the oar's loom (t), and the top of the wheel either side (degrees from the top). */
const OAR_HANDS = Object.freeze({ l: -0.55, r: -0.44 });
const WHEEL_HANDS = Object.freeze({ l: 38, r: -38 });
/** The gondolier's lunge: through the stroke he goes fore and aft over his feet (m, his own ahead)
 *  after the middle of his hands, from where they lie `rest` ahead, at most `max` either way, so the
 *  handle's sweep (some 0.7 m at full way) stays within his arms. */
export const OAR_SWAY = Object.freeze({ rest: 0.3, max: 0.2 });
/** The wheel's turn for her rate of turn: degrees of wheel a degree a second, at most WHEEL_MAX (as far
 *  as his hands go round on it without shifting their hold; hand over hand is not drawn). */
const WHEEL_PER_DEG_S = 7, WHEEL_MAX = 45, WHEEL_EASE_S = 0.7;
/** T-4434: a boat's way read from where she has got to is eased over this long (s); his shoulders'
 *  height over his feet for the lean (m, at scale 1). */
const SPEED_EASE_S = 0.5, SHOULDER_M = 1.42;
/** Below this speed (m/s) a boat is lying still and her man stands easy. */
export const UNDER_WAY_M_S = 0.2;

/** A point of the boat's own frame (x ahead, y up, z to starboard) in the frame of a man standing
 *  at station `st` ([left, up, ahead] from his feet, as humans.js `handsOn` takes it). */
export function toMan(st, [x, y, z]) {
  const t = (st.heading ?? 0) * DEG, c = Math.cos(t), s = Math.sin(t);
  const dx = x - st.x, dz = z - st.z;
  return [dx * s - dz * c, y - st.y, dx * c + dz * s];
}
/** Both hands on the top of the wheel, turned `phi` degrees (to starboard positive), in the man's frame. */
export function wheelGrip(st, phi = 0, wheel = WHEEL_1933) {
  const at = (deg) => {
    const a = (deg - phi) * DEG;   // degrees from the top, positive to his left (port)
    return toMan(st, [wheel.x - 0.02, wheel.y + wheel.r * Math.cos(a), wheel.z - wheel.r * Math.sin(a)]);
  };
  const r = at(WHEEL_HANDS.r), l = at(WHEEL_HANDS.l);
  const a = -phi * DEG;
  return { r, l, axis: [Math.cos(a), Math.sin(a), 0] };
}
/** The oar's loom at measure t as the oar mesh lies now (its rotation x and y), in the boat's frame. */
export function oarPoint(rot, t, oar = OAR_1933) {
  let [x, y, z] = oar.dir.map((d) => d * t);
  const cy = Math.cos(rot.y ?? 0), sy = Math.sin(rot.y ?? 0);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cx = Math.cos(rot.x ?? 0), sx = Math.sin(rot.x ?? 0);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  return [oar.pivot[0] + x, oar.pivot[1] + y, oar.pivot[2] + z];
}
/** Both hands on the oar's loom as it lies now, in the man's frame. */
export function oarGrip(st, rot, hands = OAR_HANDS, sway = OAR_SWAY, oar = OAR_1933) {
  const l = toMan(st, oarPoint(rot, hands.l, oar)), r = toMan(st, oarPoint(rot, hands.r, oar));
  const axis = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
  // His rock over his feet (`step`, m ahead): the hands are where the oar is, from where he now is.
  const step = sway ? Math.max(-sway.max, Math.min(sway.max, (l[2] + r[2]) / 2 - sway.rest)) : 0;
  l[2] -= step; r[2] -= step;
  return { r, l, axis, step };
}

/** A 1933 boatman's dress: the fair's own ride operators' (jacket and peaked cap, fair-people-1933.js). */
export function dress1933(id) {
  const seed = hash(id);
  const look1933 = studyLook({ id, role: 'operator', sex: 'm' }, seed);
  return { asset_id: 'glessner_john_j_1904', look1933 };
}

/** An 1893 boatman's dress: the fair's working man (fair-people-1893.js), a launch pilot in a jacket. */
export function dress1893(kind) {
  return kind === 'launch' ? { asset_id: 'glessner_john_j_1904' } : { asset_id: 'anonymous_working_driver_1904' };
}

/** A point in a three.js mesh's frame (position + rotation about y), as east, north, up and the way +x faces. */
export function meshPoint(mesh, x, y, z) {
  const t = mesh.rotation.y, c = Math.cos(t), s = Math.sin(t);
  const sx = mesh.scale?.x ?? 1;
  const lx = x * sx;
  const wx = mesh.position.x + lx * c + z * s, wz = mesh.position.z - lx * s + z * c;
  return { e: wx, n: -wz, y: mesh.position.y + y, bearing: ((Math.atan2(c * sx, s * sx) / DEG) + 360) % 360 };
}

/** A point in a boat's own frame (x ahead, z to starboard) from her pose (e, n, bearing). */
export function posePoint(pose, x, z) {
  const b = pose.bearing * DEG, sb = Math.sin(b), cb = Math.cos(b);
  return { e: pose.e + x * sb + z * cb, n: pose.n + x * cb - z * sb };
}

/** The 1933 lagoon's crews: one man a boat, at her helm; none on a boat the visitor holds or left. */
export function lagoonStations1933(helm) {
  return () => {
    const out = [];
    for (const b of helm?.boats ?? []) {
      const kind = b.car?.word === 'gondola' ? 'gondola' : 'launch';
      const st = STATIONS_1933[kind];
      const p = meshPoint(b.mesh, st.x, st.y, st.z);
      out.push({ key: `crew1933:${b.car.id}`, kind, e: p.e, n: p.n, y: p.y, heading: (p.bearing + st.heading) % 360,
        scale: st.scale, hidden: !!helm.isAway?.(b), dress: dress1933(b.car.id),
        // T-4425: what his hands work: her way, her heading and (a gondola) her oar as it lies.
        speed: Math.abs(b.car.speed ?? 0), bearing: p.bearing, oar: b.oar ? b.oar.rotation : null, station: st,
        wheel: b.wheel ?? null });
    }
    return out;
  };
}

/** Feet below the eye at a helm (the walker's standing eye height, m). */
const EYE_M = 1.62;
/** The 1893 boats' crews, at the helm fair-boats-helm-1893.js gives the visitor's eye. */
export function fairStations1893(helm, pilot = () => null) {
  return () => {
    const out = [];
    const held = helm?.held ?? null, captained = !!pilot()?.captained;
    for (const b of helm?.boats ?? []) {
      // T-4434: where her gear (fair-boats-1893.js GEAR_1893) puts him, else at the visitor's helm.
      const g = b.gear ?? null, st = g?.spec?.station ?? null, at = b.k.helm;
      const p = st ? posePoint(b.pose, st.x, st.z) : posePoint(b.pose, at.x, at.z);
      // At the visitor's own hand, or left where they left her: her man is not aboard.
      const hidden = (held && held.id === b.id) ? !captained : !!b.away;
      out.push({ key: `crew1893:${b.id}`, kind: b.kind, e: p.e, n: p.n,
        y: (b.mesh?.position?.y ?? 0) + (st ? st.y : Math.max(0.2, at.y - EYE_M)),
        heading: (b.pose.bearing + (st?.heading ?? 0) + 360) % 360, scale: st?.scale ?? 1, hidden, dress: dress1893(b.kind),
        // What his hands hold: her wheel or her oar (its spec and mesh), her heading; her speed is read from her way.
        station: st && (g.spec.wheel || g.spec.oar) ? st : null, bearing: b.pose.bearing, gear: g, hold: true,
        wheel: g?.wheel ?? null, oar: g?.oar ? g.oar.rotation : null });
    }
    return out;
  };
}

/**
 * @param {object} o humans (the people layer, humans.js: createActor) · scene ('1933' | '1893') ·
 *   tier ('full' | 'balanced' | 'light') · stations () → [{ key, e, n, y, heading, scale, hidden, dress }] ·
 *   group (a THREE.Group the figures are added to) · problems (array)
 */
export function createBoatCrew({ humans, scene, tier = 'full', stations, group, problems = [] }) {
  const crew = new Map();   // key → { actor, at }
  const census = { built: 0, shown: 0, refused: 0 };
  let failed = false;
  function make(s) {
    const instance = { id: s.key, contract_version: 1, display: 'shown', scene: String(scene), review_required: false,
      appearance: { ...s.dress },
      placement: { local_e: s.e, local_n: s.n, heading_deg: s.heading, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: (hash(s.key) % 97) / 97 }, lod: { policy: 'auto' },
      interaction: { opens: 'none', selectable: false, radius_m: 0 },
      provenance: { grade: 'reconstructed', basis: 'An anonymous boatman at the helm: no source names any crew; his place and dress are reconstructed.', liberty: LIBERTY } };
    // T-4390: the study is laid over a dress; with none given he kept the body's own suit and derby.
    const plain = s.dress.look1933 ? { dress: { asset: s.dress.asset_id, worn: 'grey coat and trousers' } } : {};
    const actor = humans.createActor(instance, { variationRecord: { looks: { height_scale: s.scale ?? 1 }, ...plain },
      identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
    const c = { actor, at: s };
    actor.e = s.e; actor.n = s.n; actor.heading = s.heading; actor.standY = s.y;
    // T-4425: aboard, the boards are his ground wherever his hands reach, not the water under them.
    actor.heightAt = () => c.at.y;
    // He rides his boat where his station is; T-4434: his feet stay there through the stroke (he leans, `work`).
    actor.tow = () => ({ e: c.at.e, n: c.at.n, heading: c.at.heading });
    actor.setState?.('standing');
    group.add(actor.root);
    actor.place?.();
    census.built++;
    return c;
  }
  /** T-4434: each boat's helm, drawn or not: her rate of turn (degrees a second, to starboard positive),
   *  eased, turns her wheel on its shaft; her way (given, or read from where she has got to) works an
   *  1893 oar through its stroke. Kept by boat, so a wheel turns under the visitor's hands too. */
  const helms = new Map();   // key → { bearing, phi, e, n, speed, ph }
  function steer(s, dt) {
    let g = helms.get(s.key);
    if (!g) helms.set(s.key, (g = { phi: 0, ph: 0, speed: 0 }));
    const t = dt > 0 ? dt : 0;
    let rate = 0;
    if (Number.isFinite(g.bearing) && Number.isFinite(s.bearing) && t > 0) rate = ((((s.bearing - g.bearing) % 360) + 540) % 360 - 180) / t;
    g.bearing = s.bearing;
    if (Number.isFinite(s.speed)) g.speed = s.speed;
    else if (t > 0 && Number.isFinite(g.e)) g.speed += (Math.hypot(s.e - g.e, s.n - g.n) / t - g.speed) * Math.min(1, t / SPEED_EASE_S);
    g.e = s.e; g.n = s.n;
    const want = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, rate * WHEEL_PER_DEG_S));
    g.phi += (want - g.phi) * Math.min(1, t / WHEEL_EASE_S);
    if (!(g.speed > UNDER_WAY_M_S)) g.phi *= 0.9;
    if (s.wheel?.rotation) s.wheel.rotation.x = g.phi * DEG;
    const spec = s.gear?.spec, oar = s.gear?.oar;
    if (oar && spec?.stroke) {
      // As the 1933 gondola's oar is worked (launch-service-1933.js): the stroke's swing and dip by her way.
      const k = Math.min(1, g.speed / (spec.max_speed_m_s ?? 1.4));
      g.ph = (g.ph + t * 2 * Math.PI / 2.6) % (2 * Math.PI);
      oar.rotation.y = k * spec.stroke * Math.sin(g.ph);
      oar.rotation.x = k * (0.015 + 0.068 * Math.cos(g.ph));
    }
    return g;
  }
  /** T-4425: where his hands are this frame (humans.js handsOn), or null standing easy. T-4434: an
   *  oarsman's rock is a lean from his ankles (`c.lean`, degrees forward), his feet kept on the deck. */
  function work(c, s, g) {
    c.lean = 0;
    if (!s.station || !g) return null;
    if (!(g.speed > UNDER_WAY_M_S) && !s.hold) return null;
    const spec = s.gear?.spec;
    if (spec?.oar || s.kind === 'gondola') {
      if (!s.oar) return null;
      const grip = oarGrip(s.station, s.oar, spec?.hands ?? OAR_HANDS, OAR_SWAY, spec?.oar ?? OAR_1933);
      // The lean that brings his shoulders as far ahead as the step would have taken them; his
      // hands go where the oar is, from where his feet are.
      c.lean = Math.atan2(grip.step, SHOULDER_M * (s.scale ?? 1)) / DEG;
      grip.l[2] += grip.step; grip.r[2] += grip.step;
      return grip;
    }
    return wheelGrip(s.station, g.phi, spec?.wheel ?? WHEEL_1933);
  }
  function drop(key) {
    const c = crew.get(key);
    if (!c) return;
    try { c.actor.dispose(); } catch { /* gone */ }
    c.actor.root.removeFromParent();
    crew.delete(key);
  }
  function update(dt, camera) {
    if (failed || !humans?.createActor || !camera) return;
    const ce = camera.position.x, cn = -camera.position.z;
    const near = CREW_NEAR_M[tier] ?? CREW_NEAR_M.full, cap = CREW_CAP[tier] ?? CREW_CAP.full;
    let list;
    try { list = stations(); } catch (err) { problems.push(`boat crew: ${err?.message ?? err}`); failed = true; return; }
    const wanted = list.filter((s) => !s.hidden).map((s) => ({ s, d: Math.hypot(s.e - ce, s.n - cn) }))
      .filter((w) => w.d < near).sort((a, b) => a.d - b.d).slice(0, cap);
    const turned = new Map(list.map((s) => [s.key, steer(s, dt)]));
    const keep = new Set(wanted.map((w) => w.s.key));
    for (const key of [...crew.keys()]) if (!keep.has(key)) drop(key);
    census.shown = 0;
    for (const { s } of wanted) {
      let c = crew.get(s.key);
      if (!c) {
        try { c = make(s); crew.set(s.key, c); } catch (err) {
          census.refused++; problems.push(`boat crew: ${s.key} could not be made (${err?.message ?? err})`); failed = true; return;
        }
      }
      c.at = s;
      c.actor.standY = s.y;
      c.actor.handsOn = work(c, s, turned.get(s.key));
      c.actor.lean = c.lean;
      c.actor.update(dt, camera.position);
      census.shown++;
    }
  }
  return {
    group, census, update,
    get figures() { return [...crew.values()].map((c) => c.actor); },
    dispose() { for (const key of [...crew.keys()]) drop(key); },
  };
}
