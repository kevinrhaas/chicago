// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * crowd-walkers.js — the street crowd's walkers near the visitor as whole people (T-3553).
 *
 * The owner, 2026-12-05, at the Court House on the Wednesday after the fire: "in 1871 we have
 * TONS of blurry people walking around in all of the free roam". The crowds of the 1871 roams
 * (the fire night's, fire-crowd.js, and the sightseers and errands after it, after-fire.js) are
 * walkers on a stretch of street, each drawn by crowd.js as the shared coarse body of their
 * dress, however near (`far`: nobody's whole figure, so never handed over as a carded person
 * is, human-days.js `materialize`). So a man a few metres off was a smear of a body with a white
 * box for the bundle on his shoulder.
 *
 * Here one of those walkers who comes near the visitor (crowd.js asks, nearest first, inside the
 * middle tier's near edge) is made a whole figure, as a jaunt stage makes its unnamed people
 * (humans.createActor, the dress they wear and the looks of the person it is cut for, the
 * layer's own levels, ground and tier), walking on along the rest of their stretch at their own
 * pace and carrying what they carry (stage-props.js, the jaunt stages' own goods, in the hand or
 * on the shoulder). The crowd draws them only until the figure stands, and takes them back where
 * the figure has got to (`progress`) once they are past BACK_M, or near the end of their stretch,
 * where they come and go as before. The same walker, the same place: never two of them, never
 * none. Nobody is named: they open no card. T-4185: a source's standing people near the visitor
 * are made whole figures standing where they are (`stand`), on the same terms.
 *
 * What it costs: CAP[tier] whole figures plus any Full headroom, nearest first, as human-days.js's `crowdNear`
 * is for the carded town's people; a phone keeps the fewest, never none. Only the walkers of a
 * crowd source are made so (the 1871 fire night and the days after); no other year has any.
 */

/**
 * How many of the crowd's walkers are whole figures at once, by detail. The burnt district's
 * streets after the fire hold about 0.22 people a metre (after-fire.js), so a street corner has
 * twenty or more inside the near edge: a computer at Full draws two dozen whole, Balanced (an
 * integrated GPU) twelve, a phone six, the nearest (SWAP_M); the rest are the crowd's bodies.
 */

import * as THREE from 'three';
import { streetLife } from './street-life.js';
import { extraId } from './stand-ins.js';
import { layFigure } from './figure-contact.js';
export const CAP = Object.freeze({ full: 24, balanced: 12, light: 6 });
/** At the cap, the furthest figure is given back for a walker this much nearer (m). */
export const SWAP_M = 8;
/** Further than this from the eye, a walker's figure is given back to the crowd (m). */
export const BACK_M = 40;
/** A walker this near the end of their stretch (past its dissolve) is left to the crowd (m). */
export const END_KEEP_M = 3;
/** Where the stretch ends inside a building (`housed`), it is walked whole to its wall and in: this near its end (m). */
export const DOOR_KEEP_M = 0.8;
/** How far behind where they last were, and ahead, a figure is looked for on its stretch (m). */
const LOOK_M = Object.freeze([-4, 30]);
/** What the crowd's loads are carried as (stage-props.js GOODS kinds). */
export const CARRY = Object.freeze({ bundle: 'bundle', bed: 'featherbed', trunk: 'trunk' });

/**
 * How far along `route` ([[e, n], ...], ground to each in `cum`) the point (e, n) lies: the
 * nearest point on it, its ground covered. Given `last`, where they were, only that part of it a
 * little behind and ahead is read (LOOK_M): a way out and back passes the same place twice. Pure.
 */
export function routeProgress(route, cum, e, n, last = null) {
  let best = Infinity, s = 0;
  for (let i = 1; i < route.length; i++) {
    if (last != null && (cum[i] < last + LOOK_M[0] || cum[i - 1] > last + LOOK_M[1])) continue;
    const [ae, an] = route[i - 1], [be, bn] = route[i];
    const de = be - ae, dn = bn - an, L2 = de * de + dn * dn;
    const k = L2 > 0 ? Math.max(0, Math.min(1, ((e - ae) * de + (n - an) * dn) / L2)) : 0;
    const pe = ae + de * k, pn = an + dn * k, d = (pe - e) ** 2 + (pn - n) ** 2;
    if (d < best) { best = d; s = cum[i - 1] + Math.sqrt(L2) * k; }
  }
  return s;
}

/** The rest of `route` from `s` along it: [{ e, n }, ...] (at least two points, or null). Pure. */
export function routeRest(route, cum, s) {
  const len = cum[cum.length - 1];
  if (!(len > 0) || !(s < len)) return null;
  let i = 1;
  while (i < cum.length - 1 && cum[i] <= s) i++;
  const a = route[i - 1], b = route[i], seg = cum[i] - cum[i - 1];
  const k = seg > 0 ? (s - cum[i - 1]) / seg : 0;
  const out = [{ e: a[0] + (b[0] - a[0]) * k, n: a[1] + (b[1] - a[1]) * k }];
  for (let j = i; j < route.length; j++) out.push({ e: route[j][0], n: route[j][1] });
  return out.length >= 2 ? out : null;
}

// The rest pose cannot bound moving limbs. Give each cloned skin the same generous
// walking envelope in actor metres, converted once per level to mesh coordinates
// (some assets are quantised). Three tests it independently for the eye and each
// shadow camera. Keep the actor walking and carrying goods even behind the eye.
function boundWalker(actor) {
  const { root, body } = actor;
  if (!body?.meshes?.length) return;
  root.updateWorldMatrix(true, true);
  const local = new THREE.Matrix4();
  for (const mesh of body.meshes) {
    if (!mesh.isSkinnedMesh || mesh.frustumCulled) continue;
    local.copy(mesh.matrixWorld).invert().multiply(root.matrixWorld);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2).applyMatrix4(local);
    mesh.frustumCulled = true;
  }
}

/**
 * T-4318 (People H33): the whole figure's appearance for crowd presence `p`, so it wears what the
 * shared body and the card drew (crowd.js looksOf): the dress of whom they are dressed as
 * (`dress_of`, also their own key's where the kit has one), dealt by the crowd's own key for them
 * (`dress_key`, human-wear.js wornDress), and the source's wear and 1933 look. Pure.
 */
export function figureAppearance(p) {
  return { asset_id: p.assetId, ...(p.dressOf ? { dress_of: p.dressOf } : {}), dress_key: p.key,
    ...(p.look1933 ? { look1933: p.look1933 } : {}), ...(p.wear ? { wear: p.wear } : {}) };
}

/**
 * T-4318: the figure's looks record: a source person's own looks (T-4404), or else the complexion
 * and hair colour the crowd tinted them by (crowd.js looksOf `drawn`), and the stature it drew
 * them at. Null when there is nothing of theirs. Pure.
 */
export function figureRecord(p, heightScale = p?.look?.scale) {
  const own = p?.ownLooks ?? p?.look?.drawn ?? null;
  return Number.isFinite(heightScale) || own
    ? { looks: { ...(own ?? {}), ...(Number.isFinite(heightScale) ? { height_scale: heightScale } : {}) } } : null;
}

/** T-4742: one standing walks to a place no further than this that is theirs now (m), a step or two at STEP_UP_M_S, further at STEP_OFF_M_S. */
const STEP_ON_M = 8, STEP_UP_M_S = 0.8, STEP_OFF_M_S = 1.15;
/**
 * @param {object} o
 * @param {object} o.humans        the people layer (createActor)
 * @param {object} o.parent        the group the figures are drawn in
 * @param {string} [o.scene]       the scene id the dresses are of
 * @param {() => number} [o.extra]  additional rig slots allowed by measured headroom
 * @param {() => string} [o.tier]  the scene detail now
 * @param {(e: number, n: number) => number} [o.groundAt]  a dragged trunk's ground
 */
export function createCrowdWalkers({ humans, parent, scene = '', tier = () => 'full', extra = () => 0, groundAt = null, problems = null, engaged = null } = {}) {
  const held = new Map();          // crowd key -> walker
  let beat = 0;   // T-4390: the one clock two at one sale keep (humans.js `taskBeat`)
  const street = streetLife(held, engaged);
  let props = null, propsAsked = false;
  const wantProps = () => {
    if (propsAsked) return;
    propsAsked = true;
    import('./stage-props.js').then((m) => { props = m; }, () => {});
  };

  function give(w) {
    if (!w || w.gone) return;
    street.release(w);
    w.gone = true;
    w.unpin?.();
    held.delete(w.key);
    humans?.unguest?.(w.actor);
    try { w.actor?.dispose(); } catch { /* gone already */ }
    w.goods?.removeFromParent();
    w.cord?.removeFromParent();
  }

  /** The goods `w` carries, once stage-props.js is here, placed where their hand or shoulder is. */
  function goodsFrame(w) {
    const a = w.actor;
    if (!w.load) return;
    if (!w.spec) {
      if (!props) { wantProps(); return; }
      w.spec = props.GOODS?.[w.load] ?? null;
      if (!w.spec) { w.load = null; return; }
      try { w.goods = props.createGoods(w.load, { light: tier() === 'light' }); } catch { w.goods = null; }
      if (w.goods) { w.goods.visible = false; parent?.add?.(w.goods); }
      if (w.goods && w.spec.mode === 'drag' && props.createCord) { w.cord = props.createCord(); w.cord.visible = false; parent?.add?.(w.cord); }
    }
    const want = w.spec.hold ?? null;
    if (a.actions?.setCarry && w.carrying !== want) { a.actions.setCarry(want); w.carrying = want; }
    // T-4316: the trunk balances what is carried, on the back too (human-life.js loadPosture).
    if (a.life?.carry && w.lifeLoad !== w.spec) { a.life.carry({ kind: w.load, mode: w.spec.mode, hold: w.spec.hold ?? null }); w.lifeLoad = w.spec; }
    const g = w.goods;
    if (!g) return;
    const on = a.root.visible && !a.indoors && !!a.body;
    g.visible = on;
    if (w.cord) w.cord.visible = false;
    if (!on) return;
    const h = ((a.heading ?? 0) * Math.PI) / 180, yaw = Math.PI - h, side = w.spec.hold?.side ?? 'r', mode = w.spec.mode;
    if (mode === 'hand') {
      const f = a.actions?.gripFrame?.(side);
      if (!f) { g.visible = false; return; }
      g.position.copy(f.pos); g.rotation.set(0, yaw, 0);
    } else if (mode === 'shoulder' || mode === 'back') {
      if (w.bonesOf !== a.body) { w.bonesOf = a.body; w.bone = a.body?.scene?.getObjectByName?.(mode === 'back' ? 'spine_03' : `upperarm_${side}`) ?? null; }
      if (!w.bone) { g.visible = false; return; }
      w.bone.getWorldPosition(g.position);
      g.rotation.set(0, yaw, 0);
      if (mode === 'shoulder') g.position.y += 0.05;
    } else if (mode === 'drag') {
      // On its cord behind them, on the ground, its front to the hand.
      const f = a.actions?.gripFrame?.(side);
      if (!f) { g.visible = false; return; }
      const he = f.pos.x, hn = -f.pos.z, CORD_M = 1.1;
      if (!w.dragAt) w.dragAt = { e: a.e - Math.sin(h) * CORD_M, n: a.n - Math.cos(h) * CORD_M, heading: a.heading };
      const d = w.dragAt, de = he - d.e, dn = hn - d.n, L = Math.hypot(de, dn);
      if (L > CORD_M) { d.e = he - (de / L) * CORD_M; d.n = hn - (dn / L) * CORD_M; d.heading = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360; }
      const ground = Number.isFinite(groundAt?.(d.e, d.n)) ? groundAt(d.e, d.n) : (a.root.position.y ?? 0);
      const th = (d.heading * Math.PI) / 180;
      g.position.set(d.e, ground, -d.n); g.rotation.set(0, Math.PI - th, 0);
      if (w.cord) {
        const hx = d.e, hy = ground + 0.32, hz = -d.n, dx = f.pos.x - hx, dy = f.pos.y - hy, dz = f.pos.z - hz, len = Math.hypot(dx, dy, dz);
        if (len > 0.05) {
          w.cord.visible = true;
          w.cord.position.set((f.pos.x + hx) / 2, (f.pos.y + hy) / 2, (f.pos.z + hz) / 2);
          w.cord.scale.y = len;
          w.cord.quaternion.setFromUnitVectors(w.cord.up.clone().set(0, 1, 0), w.cord.position.clone().set(dx / len, dy / len, dz / len));
        }
      }
    }
  }

  const api = {
    /** How many may be whole figures now. */
    get cap() { return (CAP[tier()] ?? CAP.light) + extra(); },
    get count() { return held.size; },
    addToSpacing(list) { for (const w of held.values()) if (!w.gone) list.push(w.actor); },
    /** The walker of crowd key `key`, if one is a figure now. */
    of(key) { return held.get(key) ?? null; },
    /**
     * Make crowd walker `p` (crowd.js presence: key, assetId, dressOf, e, n, heading, route, cum,
     * s, pace, load) a whole figure where they are, walking on along the rest of their stretch.
     * Null when the cap is reached or they cannot be made.
     */
    take(p, heightScale = p.look?.scale) {
      if (!humans?.createActor || held.size >= api.cap || held.has(p.key) || !p.assetId || !p.route) return null;
      const rest = routeRest(p.route, p.cum, p.s);
      if (!rest) return null;
      const id = `walker:${p.key}`;
      const instance = { id, contract_version: 1, display: 'shown', scene: String(scene ?? ''),
        appearance: figureAppearance(p),
        placement: { local_e: rest[0].e, local_n: rest[0].n, heading_deg: p.heading ?? 0, anchor: 'terrain' },
        behaviour: { state: 'walking' }, animation: { clip: 'walk', loop: true, phase: p.cycle ?? p.phase ?? 0 }, lod: { policy: 'auto' },
        interaction: { opens: 'none', selectable: false, radius_m: 0 }, review_required: false, provenance: null };
      let actor;
      try {
        actor = humans.createActor(instance, { variationRecord: figureRecord(p, heightScale), identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
      } catch (err) { problems?.push?.(`crowd walkers: ${p.key} could not be made (${err?.message ?? err})`); return null; }
      actor.routeWalker = true;
      actor.e = rest[0].e; actor.n = rest[0].n; actor.heading = p.heading ?? 0; actor.standY = null;
      actor.crowdShown = true;
      // Kevin 2026-12-09: someone you can still greet, hear a story from and ask (stand-ins.js).
      actor.extraId = extraId(p.key, p.assetId);
      parent?.add?.(actor.root);
      actor.place?.();
      if (!actor.walkPath(rest, { speed: p.pace })) { try { actor.dispose(); } catch { /* */ } return null; }
      // T-4293 (the 1871 Mac check): built in the order of who the camera is about to meet, and
      // prepared ahead, as the people layer's own figures are (humans.js guest).
      humans.guest?.(actor);
      const w = { key: p.key, actor, source: p, route: p.route, cum: p.cum, along: p.s, load: CARRY[p.load] ?? null, spec: null, goods: null, cord: null, gone: false, since: 0 };
      if (w.load) wantProps();
      held.set(p.key, w);
      return w;
    },
    /**
     * T-4185 (Kevin 2026-12-13: "Crowd extras still can't tell stories"): one of a source's
     * standing people (the ball grounds' crowd on its stands, the fire's refugees with what they
     * saved, the depots' waiting passengers: crowd.js presence key, assetId, dressOf, e, n, y,
     * heading, load) made a whole figure where they stand, as a walker is, so they too can be
     * greeted, tell a story, answer and tell their own. They stand on the ground the crowd gave
     * them (`y`: a stand's row is ground). Null when the cap is reached or they cannot be made.
     */
    stand(p, y = p.y, heightScale = p.look?.scale) {
      if (!humans?.createActor || held.size >= api.cap || held.has(p.key) || !p.assetId) return null;
      const id = `stander:${p.key}`;
      const instance = { id, contract_version: 1, display: 'shown', scene: String(scene ?? ''),
        appearance: figureAppearance(p),
        placement: { local_e: p.e, local_n: p.n, heading_deg: p.heading ?? 0, anchor: 'terrain' },
        behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: ((p.phase ?? 0) * 0.97) % 1 }, lod: { policy: 'auto' },
        interaction: { opens: 'none', selectable: false, radius_m: 0 }, review_required: false, provenance: null };
      let actor;
      try {
        actor = humans.createActor(instance, { variationRecord: figureRecord(p, heightScale),
          identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
      } catch (err) { problems?.push?.(`crowd walkers: ${p.key} could not be stood (${err?.message ?? err})`); return null; }
      actor.e = p.e; actor.n = p.n; actor.heading = p.heading ?? 0;
      actor.standY = Number.isFinite(y) ? y : null;
      actor.crowdShown = true;
      actor.extraId = extraId(p.key, p.assetId);
      parent?.add?.(actor.root);
      actor.place?.();
      if (p.task) {
        actor.setState('working');
        actor.taskSite = p.taskSite ?? null;   // T-4390: the counter or window they work at
        actor.setTask(p.task);
      }
      humans.guest?.(actor);
      const w = { key: p.key, actor, route: null, cum: null, load: CARRY[p.load] ?? null, spec: null, goods: null, cord: null, gone: false, since: 0,
        standing: true, outfitPin:p.outfitPin, at: { e: p.e, n: p.n } };
      if (w.load) wantProps();
      held.set(p.key, w);
      return w;
    },
    /**
     * T-4742: one standing whose place has moved a few steps (up the line at the 1933 gate, away from its
     * window once served) walks there on their own feet, and stands turned as it stands. False where they
     * cannot: further than STEP_ON_M, at a task, or gone.
     */
    stepOn(w, to, heading) {
      const a = w?.actor;
      if (!w?.standing || w.gone || !a || a.disposed || a.task) return false;
      const d = Math.hypot(to.e - a.e, to.n - a.n);
      if (d > STEP_ON_M) return false;
      if (d < 0.05) a.turnTo?.(heading);
      else if (!a.walkPath([{ e: a.e, n: a.n }, { e: to.e, n: to.n }], { endHeading: heading, speed: d < 1.6 ? STEP_UP_M_S : STEP_OFF_M_S })) return false;
      w.at = { e: to.e, n: to.n };
      return true;
    },
    /** Their figure drawn now (its body made and shown). */
    shown(w) { return !!w && !w.gone && !!w.actor?.body && w.actor.root?.visible !== false; },
    /** How far along their stretch the figure has got (m). */
    progress(w) { return w.route ? (w.along = routeProgress(w.route, w.cum, w.actor.e, w.actor.n, w.along ?? null)) : 0; },
    /** Their walk done (at the end of what they were given; one standing has none). */
    arrived(w) { return !!w.standing || !w.actor.path || !!w.actor.path.arrived; },
    give,
    /** One frame: every figure walked, levelled for the eye and carrying what it carries. */
    update(dt, eyeAt) {
      street.update(dt);
      beat += dt;
      for (const w of held.values()) {
        if (w.actor.disposed) { give(w); continue; }
        w.since += dt;
        if (w.actor.taskSite?.pair) w.actor.taskBeat = beat;
        if (w.route && !w.boundBody && w.actor.body) w.actor.gait?.resumeAt(w.actor.phase);
        w.actor.update(dt, eyeAt, dt);
        layFigure(w.actor);  // T-4323: the ground under them (figure-contact.js)
        if (w.boundBody !== w.actor.body) {
          w.unpin?.();
          w.unpin = w.outfitPin?.(w.actor.body);
          boundWalker(w.actor);
          w.boundBody = w.actor.body;
        }
        goodsFrame(w);
      }
    },
    /** Every figure given back (a tier change, the crowd let go). */
    clear() { for (const w of [...held.values()]) give(w); },
  };
  return api;
}
