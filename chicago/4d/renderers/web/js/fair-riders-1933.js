// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-riders-1933.js: the people seated in the 1933 fair's moving vehicles (T-4390): the Sky
 * Ride's passengers on both decks (sky-passengers-1933.js) and the Greyhound auto-liners' drivers
 * (fair-buses-1933.js), who were drawn as shapes in the vehicles' own geometry.
 *
 * They are figures of the shared people layer. Near the visitor each is a whole one (humans.js
 * createActor, as boat-crew.js puts a pilot aboard his launch): the shared face, a dress and hat of
 * 1933, seated in the `bench` pose, breathing and looking about, and carried where the seat goes. A
 * driver has both fists on the rim of the wheel, which goes round under them as the coach turns.
 * Farther off the same person, in the same dress, is posed once and drawn instanced
 * (fair-figures-1893.js bakeFigure, as the city's drivers are), until the whole figure has loaded
 * and again once it is let go, so nobody leaves a seat as the visitor comes and goes.
 *
 * `seats()` each frame: [{ key, kind: 'driver' | 'rider', sex, look, e, n, y (the cushion's top),
 * heading, steer (radians the wheel is turned, to the right positive), hidden }].
 *
 * Nobody is named. Who rides, where they sit and what they wear is reconstructed (liberty
 * L-1933-vehicle-people-4390).
 */
import * as THREE from 'three';
import { visitorDress1933 } from './fair-people-1933.js';
import { studyLook } from './fair-wardrobe-1933.js';
import { BUS_WHEEL, busRim } from './bus-wheel-1933.js';

export const LIBERTY = 'L-1933-vehicle-people-4390';
/** Whole figures: how near, and how many at once; the posed ones: how far, and how many. */
export const RIDER_NEAR_M = Object.freeze({ full: 45, balanced: 36, light: 24 });
export const RIDER_CAP = Object.freeze({ full: 6, balanced: 5, light: 4 });
export const RIDER_REACH_M = Object.freeze({ full: 320, balanced: 240, light: 160 });
export const RIDER_FAR_CAP = Object.freeze({ full: 44, balanced: 30, light: 16 });
/** A seated one keeps the whole figure over this much of a drift (m), so nobody flickers at the edge. */
const KEEP_M = 6;
const DEG = Math.PI / 180;
/** The `bench` pose's spot under the cushion's top (fair-sitters-1933.js HIP_OVER_SEAT). */
export const SPOT_UNDER_SEAT = 0.03;
/** From a posed figure's own origin (the back of its seat) forward to its hips (m). */
const BACK_TO_HIP = 0.14;

const rider = (id, sex, complexion) => ({ id, ...visitorDress1933(id, sex), complexion });
/** Everyone who rides: three men and three women, and two drivers in the operators' uniform. */
export const RIDER_LOOKS = Object.freeze({
  m: Object.freeze([rider('sky-rider-a', 'm', 'light'), rider('sky-rider-b', 'm', 'deep_brown'), rider('sky-rider-c', 'm', 'ruddy')]),
  f: Object.freeze([rider('sky-rider-d', 'f', 'light'), rider('sky-rider-m', 'f', 'brown'), rider('sky-rider-h', 'f', 'fair')]),
  driver: Object.freeze(['light', 'ruddy'].map((complexion, i) => ({ id: `greyhound-driver-${i}`, asset_id: 'glessner_john_j_1904',
    look1933: studyLook({ id: `greyhound-driver-${i}`, role: 'operator', sex: 'm' }, 4390 + i * 7), complexion }))),
});
/** The dress the fair's clothing study is laid over, for a body whose look names nobody's dress. */
const plainDress = (look) => (look.dress_of ? null : { asset: look.asset_id, worn: 'grey coat and trousers' });
/** Whose look a seat has. */
export function lookOf(seat) {
  const set = RIDER_LOOKS[seat.kind === 'driver' ? 'driver' : seat.sex];
  return set[Math.abs(seat.look | 0) % set.length];
}
/**
 * Both fists on the coach's wheel, turned `steer` (radians), from a driver's own hips: each hand's
 * place [left, up, ahead], the way along the rim its thumb lies and the way its palm faces.
 * `up` is over the spot the `bench` pose stands him on.
 */
export function driverGrip(steer = 0) {
  const [hx, hy, hz] = BUS_WHEEL.hub, seat = BUS_WHEEL.seat;
  const man = ([x, y, z]) => [y - seat[1], z - (seat[2] - SPOT_UNDER_SEAT), x - seat[0]], way = ([x, y, z]) => [y, z, x];
  const hand = (deg) => {
    const a = deg * DEG + steer, p = busRim(a);
    const inward = [hx - p[0], hy - p[1], hz - p[2]].map((v) => v / BUS_WHEEL.r);
    const top = deg < 90 ? 1 : -1, b = busRim(a + 0.01 * top), along = b.map((v, i) => (v - p[i]) / (0.01 * BUS_WHEEL.r));
    // The palm on the rim from outside and from his side of it: inward, and away from him down the column.
    const palm = inward.map((v, i) => v + 0.35 * BUS_WHEEL.axis[i]);
    return { at: man(p), axis: way(along), palm: way(palm) };
  };
  return { l: hand(BUS_WHEEL.hands[0]), r: hand(BUS_WHEEL.hands[1]) };
}

function hash(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * @param {object} o humans (humans.js: createActor, assets) · tier () → 'full' | 'balanced' | 'light' ·
 *   seats () → the seats above · group (a THREE.Group) · problems (array)
 */
export function createFairRiders({ humans, tier = () => 'full', seats, group, problems = [] }) {
  const whole = new Map();   // seat key → { actor, at }
  const posed = new Map();   // look id → InstancedMesh
  const census = { whole: 0, posed: 0, built: 0, error: null };
  const held = [];
  let failed = false, gone = false, loading = false;
  const m4 = new THREE.Matrix4();
  function make(s) {
    const look = lookOf(s);
    const instance = { id: `rider:${s.key}`, contract_version: 1, display: 'shown', scene: '1933', review_required: false,
      appearance: { asset_id: look.asset_id, ...(look.dress_of ? { dress_of: look.dress_of } : {}), dress_key: look.id, look1933: look.look1933 },
      placement: { local_e: s.e, local_n: s.n, heading_deg: s.heading, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: (hash(s.key) % 89) / 89 }, lod: { policy: 'auto' },
      interaction: { opens: 'none', selectable: false, radius_m: 0 },
      provenance: { grade: 'reconstructed', basis: 'An anonymous rider or driver: no source names who rode or drove; the seat and the dress are reconstructed.', liberty: LIBERTY } };
    const actor = humans.createActor(instance, { variationRecord: { looks: { complexion: { drawn: look.complexion } }, dress: plainDress(look) },
      identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
    const c = { actor, at: s };
    actor.e = s.e; actor.n = s.n; actor.heading = s.heading; actor.standY = s.y - SPOT_UNDER_SEAT;
    actor.heightAt = () => c.at.y - SPOT_UNDER_SEAT;   // aboard: the seat, not the ground or water under it
    actor.tow = () => ({ e: c.at.e, n: c.at.n, heading: c.at.heading });
    actor.setState?.('standing');
    actor.setPosture?.('bench', { seconds: 0 });
    actor.animateM = RIDER_NEAR_M.full + KEEP_M;
    group.add(actor.root);
    actor.place?.();
    census.built++;
    return c;
  }
  function drop(key) {
    const c = whole.get(key);
    if (!c) return;
    try { c.actor.dispose(); } catch { /* gone */ }
    c.actor.root.removeFromParent();
    whole.delete(key);
  }
  /** Every look posed once at its lowest detail, seated, a driver's hands on his wheel. */
  async function load() {
    const [{ bakeFigure }, { wornDress }, { dressCloth, dressLooks, dressInSeason }, { wearCut }, { dressHat }] = await Promise.all([
      import('./fair-figures-1893.js'), import('./human-wear.js'), import('./human-looks.js'), import('./human-menswear.js'), import('./human-hats.js')]);
    const store = humans.assets, from = await store.acquire('anonymous_working_driver_1904', 3, () => 0);
    held.push('anonymous_working_driver_1904');
    const clip = from?.animations?.find((c) => c.name === 'sit_drive_look_v2');
    if (!clip) return;
    const persons = (await store.variation?.().catch(() => null))?.persons ?? {};
    const grip = driverGrip(0), toSeat = ([x, y, z]) => [x, y - SPOT_UNDER_SEAT, z + BACK_TO_HIP];
    const hands = { l: { at: toSeat(grip.l.at), palm: grip.l.palm, knuckles: grip.l.axis }, r: { at: toSeat(grip.r.at), palm: grip.r.palm, knuckles: grip.r.axis }, curl: 60 };
    for (const [kind, looks] of Object.entries(RIDER_LOOKS)) for (const look of looks) {
      if (gone) return;
      const gltf = await store.acquire(look.asset_id, 3, () => 0); held.push(look.asset_id);
      if (gone) return;
      const dress = (root) => {
        const actor = { id: look.id, personId: null, instance: { scene: '1933', appearance: { asset_id: look.asset_id, dress_of: look.dress_of, dress_key: look.id, look1933: look.look1933 } } };
        let worn = wornDress(plainDress(look) ?? persons[look.dress_of]?.dress ?? null, actor);
        worn = dressInSeason(worn, 'summer') ?? worn;
        dressCloth(root, worn); wearCut(root, worn);
        if (worn?.hat) dressHat(root, worn.hat, { lod: 3 });
        dressLooks(root, { complexion: { drawn: look.complexion } });
      };
      let baked;
      try { baked = bakeFigure(gltf, clip, true, { dress, calf: 74, ...(kind === 'driver' ? { grip: hands } : {}) }); } catch (err) { problems.push(`fair riders: ${look.id} (${err?.message ?? err})`); continue; }
      const mesh = new THREE.InstancedMesh(baked.geometry, baked.materials, RIDER_FAR_CAP.full);
      mesh.name = `fair-riders:${look.id}`;
      mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.raycast = () => {};
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh); posed.set(look.id, mesh);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  function update(dt, camera) {
    if (failed || !humans?.createActor || !camera) return;
    if (!loading && humans.assets?.acquire) { loading = true; load().catch((err) => problems.push(`fair riders: ${err?.message ?? err}`)); }
    const t = tier(), near = RIDER_NEAR_M[t] ?? RIDER_NEAR_M.full, reach = RIDER_REACH_M[t] ?? RIDER_REACH_M.full;
    let list;
    try { list = seats(); } catch (err) { census.error = String(err?.message ?? err); problems.push(`fair riders: ${census.error}`); failed = true; return; }
    const eye = camera.position, live = [];
    for (const s of list) {
      if (s.hidden) continue;
      const d = Math.hypot(s.e - eye.x, s.y + 0.6 - eye.y, s.n + eye.z);
      if (d < reach) live.push({ s, d, rank: d - (whole.has(s.key) ? KEEP_M : 0) });
    }
    live.sort((a, b) => a.rank - b.rank);
    const wanted = live.filter((w) => w.rank < near).slice(0, RIDER_CAP[t] ?? RIDER_CAP.full), keep = new Set(wanted.map((w) => w.s.key));
    for (const key of [...whole.keys()]) if (!keep.has(key)) drop(key);
    for (const { s } of wanted) {
      let c = whole.get(s.key);
      if (!c) {
        try { c = make(s); whole.set(s.key, c); } catch (err) { census.error = String(err?.message ?? err); problems.push(`fair riders: ${s.key} (${census.error})`); failed = true; break; }
      }
      c.at = s;
      c.actor.standY = s.y - SPOT_UNDER_SEAT;
      if (s.kind === 'driver') {
        const g = driverGrip(s.steer ?? 0);
        c.actor.handsOn = { l: g.l.at, r: g.r.at, grips: g };
      }
      c.actor.update(dt, eye);
    }
    for (const mesh of posed.values()) mesh.count = 0;
    let far = 0;
    for (const { s } of live) {
      const c = whole.get(s.key);
      if (c?.actor.body && c.actor.root.visible) continue;   // the whole figure is in the seat
      if (far >= (RIDER_FAR_CAP[t] ?? RIDER_FAR_CAP.full)) break;
      const mesh = posed.get(lookOf(s).id);
      if (!mesh) continue;
      const h = s.heading * DEG, back = BACK_TO_HIP;
      m4.makeRotationY(Math.PI - h).setPosition(s.e - Math.sin(h) * back, s.y, -(s.n - Math.cos(h) * back));
      mesh.setMatrixAt(mesh.count++, m4); far++;
    }
    for (const mesh of posed.values()) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    census.whole = whole.size; census.posed = far;
  }
  return {
    group, census, update,
    get figures() { return [...whole.values()].map((c) => c.actor); },
    get posed() { return [...posed.values()]; },
    dispose() {
      gone = true;
      for (const key of [...whole.keys()]) drop(key);
      for (const mesh of posed.values()) { mesh.removeFromParent(); mesh.geometry.dispose(); for (const m of mesh.material) m.dispose(); }
      posed.clear();
      for (const id of held.splice(0)) humans.assets?.release?.(id, 3);
    },
  };
}
