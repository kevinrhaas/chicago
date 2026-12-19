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
  launch: Object.freeze({ x: 2.62, y: 0.6, z: 0, heading: 0, scale: 0.92 }),
  gondola: Object.freeze({ x: -3.75, y: 0.42, z: 0.22, heading: 12, scale: 1 }),
});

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
        scale: st.scale, hidden: !!helm.isAway?.(b), dress: dress1933(b.car.id) });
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
      const at = b.k.helm, p = posePoint(b.pose, at.x, at.z);
      // At the visitor's own hand, or left where they left her: her man is not aboard.
      const hidden = (held && held.id === b.id) ? !captained : !!b.away;
      out.push({ key: `crew1893:${b.id}`, kind: b.kind, e: p.e, n: p.n, y: (b.mesh?.position?.y ?? 0) + Math.max(0.2, at.y - EYE_M),
        heading: b.pose.bearing, scale: 1, hidden, dress: dress1893(b.kind) });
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
    const actor = humans.createActor(instance, { variationRecord: { looks: { height_scale: s.scale ?? 1 } },
      identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
    const c = { actor, at: s };
    actor.e = s.e; actor.n = s.n; actor.heading = s.heading; actor.standY = s.y;
    actor.tow = () => ({ e: c.at.e, n: c.at.n, heading: c.at.heading });
    actor.setState?.('standing');
    group.add(actor.root);
    actor.place?.();
    census.built++;
    return c;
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
