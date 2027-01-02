// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * riding.js — ride a horse (T-3560).
 *
 * The owner, 2026-11-17: "definite prioritize the horse riding". A saddle horse stands near
 * where the visitor arrives in each year (data/transport/riding/saddle_horses.json `rows`):
 * the driven teams' photographic horse (current26, with its mid and far levels, coat, walk and
 * trot: horse-rig.js), saddled and bridled for its year (saddlery.js), with a period figure in
 * the saddle while the visitor rides (rider-pose.js). Interact (R, or the key) on the horse:
 * Mount. Then the movement keys are the reins:
 *
 *   W / stick up        walk on (held); let go and it pulls up
 *   Shift with W, or    urge it on (Kevin, 2026-11-17: "gallop, run"): a trot at once, then a
 *     the stick pushed  canter, then a gallop, a pace for each second held (or each fresh
 *     right out         press); let go of Shift (ease the stick) and it keeps the pace it has
 *   S / stick down      stop; held from a stand, back a few steps
 *   A D / sideways      turn (a horse turns on the spot too, slowly)
 *   V, or Interact      the view: from behind the horse (the default), from the saddle, or from
 *     (the bar's view    straight above (T-4118, drive-view.js: the same three views, key, bar key
 *     key, a pad's Y)    and controller button as every other ride; each mount starts from behind)
 *   Get down            the travel bar's key, Interact's list, or flying (F)
 *
 * The horse goes only where a visitor could stand: every point round its body (the footprint
 * in `ride.footprint_m`) must be standable ground (not water, not inside a building's walls)
 * and not too steep; what stops it is said once ("Held: a wall"). Getting down puts the
 * visitor on standable ground on the near side, else the off side, else behind, else the
 * nearest found. Reduced motion: the eye does not rise and fall with the horse's back.
 *
 * The horse and its rider are loaded only when the visitor comes within LOAD_M of one, and
 * let go past DROP_M; phones load the capped near maps and the far level, as the teams do.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadMeshoptDecoder } from './scene-loader.js';
import { enuToWorld } from './terrain.js';
import { bearingToYaw } from './angles.js';
import { acquireDraftHorse, draftHorseTextureCap } from './draft-horse-assets.js';
import { loadHorseRecipe, applyHorseAppearance } from './horse-appearance.js';
import { attachHorseLods, createHorseGait, loadGaitClip } from './horse-rig.js';
import { fitTack } from './saddlery.js';
import { createRiderPose, saddleTargets } from './rider-pose.js';
import { letGo, REIN_LET_GO } from './rein-grip.js';
import { createMountMove, MOUNT_S, MOUNT_STAND } from './rider-mount.js';
import { drapeRider, pressZone } from './rider-drape.js';
import { garmentKind } from './human-skirt.js';
import { routeFor } from './transport-loop.js';
import { footprintAt, overlaps } from './transport-crossings.js';
import { footprintOfPose } from './team-drive.js';
import { visitorActor } from './visitor-person.js';
import { createDriveView } from './drive-view.js';
import { createBoardWay, saddleKeys, toFrame, eyeTo, eyeOf, bearingTo } from './board-way.js';
import { TOP_SCALE, brakes } from './drive-speed.js';
import { nearestStand } from './nearest-stand.js';

const DEG = Math.PI / 180;
export const LOAD_M = 90, DROP_M = 140;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => ((b - a + 540) % 360) - 180;

/**
 * The town's riders (Kevin, 2026-11-17: "some appropriate number of people seasonally and by
 * time of day looping around town in a horse"): `config.riders`, written by
 * tools/lay_town_riders.mjs. Each goes round its round at its own pace while its hours and
 * seasons hold, built only near the visitor (REACH by detail, at most CAP at once) and kept as a
 * place on its round otherwise. A rider gives way: it pulls up rather than walk into the visitor,
 * another rider ahead of it, or a team it would meet in the next few seconds.
 */
/** A town rider asked to go faster: trot, canter, gallop (m/s; gear 0 is his round's walk). */
export const RIDER_GEARS_M_S = Object.freeze([null, 2.8, 5, 7.5]);
const ASK = ['a trot', 'a canter', 'a gallop'];
export const RIDER_REACH = { full: 75, balanced: 60, light: 45 }, RIDER_CAP = { full: 4, balanced: 3, light: 2 };
// Kevin, 2026-11-17: "there would be horses at the native camps": a camp's picket line holds up to
// ten, so more stand drawn at once than the four the stables needed (far ones at the far level).
export const SADDLE_CAP = { full: 7, balanced: 5, light: 3 };
const RIDER_ENVELOPE = [-.5, -1.2, .5, 1.75];   // horse and rider, left +x, ahead +z, plus a little
const AHEAD_S = [0, 1.5, 3];
const riderPrintRow = { envelope_local_xz_m: RIDER_ENVELOPE, root_ahead_of_rear_axle_m: 0 };
// Kevin, 2026-11-17: "i also just saw a carriage on its route drive through a horse". A rider
// with a team about to meet him (ahead or catching him up) pulls aside, right if the ground
// lets him, else left, and back to his line once it has gone by; the team waits for him.
// GIVE_WAY_M clears the widest team (1.95 m half width, loops.json) by its OBSTACLE_M .6 m.
export const GIVE_WAY_M = 3.4, GIVE_WAY_M_S = .9, GIVE_WAY_LOOK_M = 1.2, GIVE_WAY_BACK_S = 2;
/**
 * T-4737: the town's riders get down now and then, where a visitor may see it. About every
 * STOP_EVERY_M of his round (each his own places, `stopAhead`), if the road is clear, a walking
 * rider pulls to the side, stands his horse, gets down, sees to it for STOP_S and gets up again.
 * With the visitor further off than STOP_NEAR_M he rides on.
 */
export const STOP_EVERY_M = 240, STOP_NEAR_M = 42, STOP_S = [7, 14], STOP_LOOK_M = 1.5;
/** How far into the getting up a rider stands by his horse: the reins in his hand on its neck. */
const STAND_T = .12;
/** A rider and his horse with the rider on the ground at its near side. */
const DOWN_ENVELOPE = [-.5, -1.2, 1.1, 1.75];
/** How far on to the rider's next stopping place from `distance` on his round (`seed` 0..1 his own). */
export const stopAhead = (distance, seed, every = STOP_EVERY_M) => { const d = (seed * every - distance) % every; return d < 0 ? d + every : d; };
/** A footprint moved by (de, dn). */
export const shiftPrint = (p, de, dn) => (!de && !dn ? p : { corners: p.corners.map(([e, n]) => [e + de, n + dn]),
  w: p.w + de, e: p.e + de, s: p.s + dn, n: p.n + dn });
/** ENU of `aside` metres to the right of a route point going (forwardE, forwardN). */
export const asideOf = (p, aside) => [(p.forwardN ?? -Math.cos(p.yaw)) * aside, -(p.forwardE ?? Math.sin(p.yaw)) * aside];

/**
 * T-3644: the saddle's fit for one body: `fit` with the body's own lines over it (`fit.bodies`).
 * The women's bodies are wider at the hip than the men's the fit was made on, and sit a little
 * deeper with the thigh rolled in (rider-pose.js `thighRoll`); nothing else changes.
 */
export function fitFor(fit, asset, seat = 'astride') {
  if (seat === 'side' && fit?.side) {
    const { bodies, basis, ...side } = fit.side;
    return { ...fit, ...side, ...(bodies?.[asset] ?? {}), seat: 'side' };
  }
  const own = fit?.bodies?.[asset];
  return own ? { ...fit, ...own } : fit;
}
/** rider-pose.js `apply`'s knee and thigh for a fit (each leg its own on a side saddle). */
export function bodyPose(fit) {
  if (fit.seat === 'side' && fit.legs) return { legs: fit.legs };
  return { knee: { forward: fit.knee_forward ?? .6, out: fit.knee_out ?? 1.2 }, thighRoll: fit.thigh_roll_rad ?? 0 };
}
/**
 * T-3644 (Kevin, 2026-11-17, on a card: "Astride in 1812, sidesaddle later"): the tack variant
 * the visitor's person rides on in `scene`, a side saddle for a woman where the year has one
 * (`config.side_saddle`), else null (the horse's own saddle, astride).
 */
export function sideSaddleFor(config, scene, record) {
  const S = config?.side_saddle;
  if (!S || !record?.sex || !(S.sexes ?? []).includes(record.sex)) return null;
  const key = S.tack?.[scene] ?? null;
  return key && config.tack_variants?.[key] ? key : null;
}

/** T-3497's rule: outside [from, to) local hours (`to` may pass midnight); no hour, never. */
export function offHours(hours, hour) {
  if (!Array.isArray(hours) || hours.length !== 2 || !hours.every(Number.isFinite) || !Number.isFinite(hour)) return false;
  const [from, to] = hours;
  return from <= to ? !(hour >= from && hour < to) : !(hour >= from || hour < to);
}

/**
 * Whether a dated row (a camp's horse: `dates: {from, to}`, 'YYYY-MM-DD', the camp's own days,
 * T-3527) is away on `date` (the date the Season or a jaunt sets). No dates or no date: never.
 */
export function offDate(row, date) {
  const d = date ? String(date).slice(0, 10) : '';
  if (!row?.dates || !/^\d{4}-\d\d-\d\d$/.test(d)) return false;
  return (!!row.dates.from && d < row.dates.from) || (!!row.dates.to && d > row.dates.to);
}

/**
 * A row's tack: the year's (`config.tack[scene]`), or a variant of it (`row.tack` names one of
 * `config.tack_variants`: its own `pattern`, `stirrup`, colours and saddle and bridle changes laid
 * over the year's). Kevin, 2026-11-17: the Potawatomi ride on their own pad saddles.
 */
export function tackFor(config, scene, row = null) {
  const base = config.tack?.[scene];
  const v = row?.tack ? config.tack_variants?.[row.tack] : null;
  if (!base || !v) return base;
  return { ...base, ...v.set, saddle: { ...base.saddle, ...v.saddle, cloth: { ...base.saddle.cloth, ...v.saddle?.cloth },
    flap: { ...base.saddle.flap, ...v.saddle?.flap } }, bridle: { ...base.bridle, ...v.bridle } };
}

/** Whether a rider row is out at `hour` in `season`. */
export const riderOut = (row, hour, season) => !offHours(row.hours, hour) && (!Array.isArray(row.seasons) || row.seasons.includes(season ?? 'summer'));

/** A rider's footprint at a distance on its round. */
export const riderPrint = (route, distance, margin = 0) => footprintAt(route, riderPrintRow, distance, margin);

/**
 * Why a rider at `distance` on `route` (going at `pace`) must pull up now, or null. `teams` are
 * lists of footprints at AHEAD_S; `others` the other riders ({ prints, at, ahead }); `visitor` a
 * footprint or null. It stops for what it would walk into within three seconds, never for what it
 * already touches (it walks clear of that), save the visitor, whom it never walks into. `aside`
 * is how far right of his round he rides (pulled aside for a team, GIVE_WAY_M).
 */
export function riderHeld({ route, distance, pace, teams = [], others = [], visitor = null, index = 0, aside = 0 }) {
  const mine = AHEAD_S.map(t => {
    const d = distance + pace * t, [de, dn] = asideOf(route.at(d), aside);
    return shiftPrint(riderPrint(route, d, .15), de, dn);
  });
  if (visitor && mine.some(p => overlaps(p, visitor))) return 'someone in the way';
  const meets = theirs => {
    if (overlaps(mine[0], theirs[0])) return false;
    for (let i = 1; i < AHEAD_S.length; i++) if (overlaps(mine[i], theirs[i])) return true;
    return false;
  };
  for (const prints of teams) if (meets(prints)) return 'a team';
  const here = route.at(distance), fwd = [here.forwardE ?? Math.sin(here.yaw), here.forwardN ?? -Math.cos(here.yaw)];
  for (const o of others) {
    if (!meets(o.prints)) continue;
    // The one behind gives way; head on, the lower index goes first.
    const ahead = (o.at[0] - here.e) * fwd[0] + (o.at[1] - here.n) * fwd[1] > 0;
    const meAhead = o.fwd ? (here.e - o.at[0]) * o.fwd[0] + (here.n - o.at[1]) * o.fwd[1] > 0 : false;
    if (ahead && !(meAhead && index < o.index)) return 'a rider';
  }
  return null;
}

/** The horse root's yaw for a compass bearing: its +z (ahead) to that bearing in the world. */
export const horseYaw = bearing => Math.PI - bearing * DEG;

/**
 * Whether a team is about to meet a rider on his own line (`look` metres wider than his
 * footprint): ahead of him, or coming up behind him. `teams` are footprint lists at AHEAD_S.
 */
export function teamMeets({ route, distance, pace, teams = [], look = GIVE_WAY_LOOK_M }) {
  const mine = AHEAD_S.map(t => riderPrint(route, distance + pace * t, look));
  return teams.some(prints => prints.some((p, i) => overlaps(mine[i] ?? mine[mine.length - 1], p)));
}

/** ENU of a point `x` to the horse's left (near side) and `z` ahead of (e, n) facing `bearing`. */
export function horseLocal(e, n, bearing, x, z) {
  const b = bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  return { e: e + fe * z - fn * x, n: n + fn * z + fe * x };
}

// T-4847: in 1904 the road cuts into the field. The pedestrian floor omits the
// carriageway, so read the teams' drawn road first, including under a mounted visitor.
export function saddleGround(sceneId, streetGrid, figureGround) {
  if (String(sceneId) !== '1904') return figureGround;
  return (e, n) => streetGrid.carriagewayHeight(e, n) ?? figureGround(e, n);
}

/**
 * T-4739 (People H26 follow-up: "the 1904 ridden horse floats above the road"): a ridden or
 * saddled horse stands on its own hooves, in every year. It was set at the middle of the
 * lowest and highest of three heights read down its spine, not under its hooves: where those
 * differ (a gutter, a crown, a street's cross-fall, a kerb) its hooves on the low side stood
 * clear of the ground and those on the high side went into it, and a trot's lifted pair was
 * read as standing (tools/test_saddle_hoof_ground.mjs).
 *
 * Now the ground is read under each hoof's tread as the gait has posed it. The horse pitches to
 * its fore and hind pairs' ground, read under the hooves each has down (both sides, so a slope
 * across the street is not read as one along it); each hoof keeps the lift its gait gives it
 * over its rest height, so a trot's moment of suspension stays in the air. On ground that is not
 * one plane under the hooves it has down a rigid horse cannot stand on every one: those are set
 * as near their ground as they can all be, the highest as far in as the lowest stands clear. A
 * hoof in the air never goes into the ground.
 *
 * The hoof points are each hoof's own vertices (those skinned wholly to it) in its bone's frame,
 * from the skin's bind pose, so a frame reads four bone chains and their points (about 150 a
 * hoof), not the skinned mesh. A hoof is down while it is within STANCE_M of its rest height.
 */
const SOLE_WEIGHT = .99, SOLE_PATCH_M = .004, STANCE_M = .004;
const soleCache = new WeakMap();
const _sole = new THREE.Vector3(), _chain = new THREE.Matrix4(), _bind = new THREE.Matrix4();

/** The horse's four hooves: each its bone, whether a forefoot, and its points (bone frame); null without four. */
export function hoofSoles(root) {
  if (soleCache.has(root)) return soleCache.get(root);
  const byBone = new Map();
  root.traverse(m => {
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    if (!position?.array || !skinIndex?.array || !skinWeight?.array) return;
    for (const [j, bone] of m.skeleton.bones.entries()) {
      // Its own bones, read off the first (near) mesh that skins them: the levels of detail,
      // bound to the same bones after it (horse-rig.js attachHorseLods), add nothing.
      if (!bone.name.endsWith('_hoof') || byBone.get(bone)?.length) continue;
      for (let x = bone; x !== root; x = x.parent) if (!x) return;
      const list = [];
      _bind.multiplyMatrices(m.skeleton.boneInverses[j], m.bindMatrix);
      _chain.identity();
      for (let x = m; x !== root; x = x.parent) { if (!x) return; x.updateMatrix(); _chain.premultiply(x.matrix); }
      let rest = Infinity;
      for (let i = 0; i < position.count; i++) for (let c = 0; c < 4; c++) {
        if (skinIndex.getComponent(i, c) !== j || skinWeight.getComponent(i, c) < SOLE_WEIGHT) continue;
        list.push(_sole.fromBufferAttribute(position, i).applyMatrix4(_bind).clone());
        rest = Math.min(rest, _sole.fromBufferAttribute(position, i).applyMatrix4(_chain).y);
        break;
      }
      list.rest = rest;
      byBone.set(bone, list);
    }
  });
  const soles = [...byBone].filter(([, list]) => list.length).map(([bone, points]) => ({ bone, front: /^fore|front/.test(bone.name), points, rest: points.rest }));
  const out = soles.length === 4 && soles.filter(s => s.front).length === 2 ? soles : null;
  soleCache.set(root, out);
  return out;
}

/**
 * Each hoof's sole as the gait has posed it, in the horse root's own frame: its lowest point's
 * height `h`, and where its tread is (`x`, `z` its middle, `toe`/`heel` its ends along the body):
 * the points within SOLE_PATCH_M of the lowest, the patch a flat-footed hoof stands on.
 */
function posedSoles(root, soles) {
  return soles.map(s => {
    _chain.identity();
    for (let x = s.bone; x !== root; x = x.parent) { x.updateMatrix(); _chain.premultiply(x.matrix); }
    const pts = s.posed ??= s.points.map(() => new THREE.Vector3());
    let h = Infinity;
    for (const [k, q] of s.points.entries()) { pts[k].copy(q).applyMatrix4(_chain); h = Math.min(h, pts[k].y); }
    let n = 0, x = 0, z = 0, toe = -Infinity, heel = Infinity, tx = 0, hx = 0;
    for (const p of pts) {
      if (p.y > h + SOLE_PATCH_M) continue;
      n++; x += p.x; z += p.z;
      if (p.z > toe) { toe = p.z; tx = p.x; }
      if (p.z < heel) { heel = p.z; hx = p.x; }
    }
    return { h, x: x / n, z: z / n, toe: [tx, toe], heel: [hx, heel], front: s.front, rest: s.rest };
  });
}

/** Fit the horse to the ground under its four hooves (T-4739), or, with none found, under its forefeet, hind feet and centre. */
export function placeSaddleHorse(root, p, footprint, ground) {
  const soles = hoofSoles(root);
  if (soles && standOnHooves(root, p, posedSoles(root, soles), ground)) return;
  const ahead = footprint.ahead * .6, behind = footprint.behind * .7;
  const front = horseLocal(p.e, p.n, p.bearing, 0, ahead), back = horseLocal(p.e, p.n, p.bearing, 0, -behind);
  const hf = ground(front.e, front.n), hb = ground(back.e, back.n), hc = ground(p.e, p.n);
  const y = [hf, hb, hc].filter(Number.isFinite);
  p.y = y.length ? (Math.min(...y) + Math.max(...y)) * .5 : (p.y ?? 0);
  const pitch = Number.isFinite(hf) && Number.isFinite(hb) ? Math.atan2(hf - hb, ahead + behind) : 0;
  root.position.copy(enuToWorld(p.e, p.n, p.y));
  root.rotation.set(-clamp(pitch, -.35, .35), horseYaw(p.bearing), 0, 'YXZ');
  root.updateMatrixWorld(true);
}

/** T-4739: the placement on the posed hooves (`feet`, root frame); false where no hoof has ground under it. */
function standOnHooves(root, p, feet, ground) {
  // The ground a hoof stands on: the highest under its tread's middle and ends.
  const g = feet.map(f => {
    let top = -Infinity;
    for (const [x, z] of [[f.x, f.z], f.toe, f.heel]) {
      const w = horseLocal(p.e, p.n, p.bearing, x, z), y = ground(w.e, w.n);
      if (Number.isFinite(y)) top = Math.max(top, y);
    }
    return top;
  });
  const has = feet.map((f, i) => Number.isFinite(g[i]));
  if (!has.some(Boolean)) return false;
  // Each pair is stood on the ground under the hooves it has down (both sides, so that a slope
  // across the street is not read as one along it), or, with both in the air, under its lower
  // hoof, keeping whatever lift the gait gives it over its rest height (the fore soles stand
  // 5 mm over the hind ones): a trot's pair in the air stays in the air.
  const isDown = (f, i) => has[i] && f.h - f.rest < STANCE_M;
  const pair = front => {
    let k = feet.map((f, i) => i).filter(i => feet[i].front === front && isDown(feet[i], i));
    if (!k.length) {
      let low = -1;
      for (const [i, f] of feet.entries()) if (has[i] && f.front === front && (low < 0 || f.h < feet[low].h)) low = i;
      if (low < 0) return null;
      k = [low];
    }
    const mean = v => k.reduce((sum, i) => sum + v(i), 0) / k.length;
    return { g: mean(i => g[i]), z: mean(i => feet[i].z), h: mean(i => Math.min(feet[i].h, feet[i].rest)) };
  };
  const F = pair(true), B = pair(false);
  let pitch = 0, c = 1, s = 0, y;
  if (F && B && F.z - B.z > .3) {
    for (let k = 0; k < 2; k++) {
      pitch = clamp(Math.asin(clamp((F.g - F.h * c - B.g + B.h * c) / (F.z - B.z), -1, 1)), -.35, .35);
      c = Math.cos(pitch); s = Math.sin(pitch);
    }
    y = (F.g - F.h * c - F.z * s + B.g - B.h * c - B.z * s) / 2;
  } else { const P = F ?? B; y = P.g - P.h; }
  // On ground that is not one plane under the hooves it has down (a rut, a crown, a kerb's lip)
  // a rigid horse cannot stand on every one: those it stands on are set as near their ground as
  // they can all be, the highest as far into it as the lowest stands clear. A hoof in the air
  // never goes into the ground.
  const touch = feet.map((f, i) => has[i] ? g[i] - (f.h * c + f.z * s) : NaN);
  const down = touch.filter((t, i) => isDown(feet[i], i));
  if (down.length) y = (Math.min(...down) + Math.max(...down)) / 2;
  for (const [i, f] of feet.entries()) if (has[i] && !isDown(f, i)) y = Math.max(y, touch[i]);
  p.y = y;
  root.position.copy(enuToWorld(p.e, p.n, y));
  root.rotation.set(-pitch, horseYaw(p.bearing), 0, 'YXZ');
  root.updateMatrixWorld(true);
  return true;
}

/** The points round the horse's body that must stand on open ground. */
export function footprintPoints(e, n, bearing, fp) {
  const pts = [];
  for (const z of [-fp.behind, 0, fp.ahead * .5, fp.ahead]) for (const x of [-fp.half_width, fp.half_width]) pts.push(horseLocal(e, n, bearing, x, z));
  return pts;
}

/**
 * Why a horse cannot stand at (e, n, bearing), or null. `standable(e, n)` (main.js's, the
 * walker's own: not water, not inside walls), `ground(e, n)` the height a hoof stands on.
 */
export function blockedAt(e, n, bearing, { standable, ground, footprint, max_step_m = .45 }) {
  const pts = footprintPoints(e, n, bearing, footprint);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) {
    if (!standable(p.e, p.n)) return 'in the way';
    const h = ground(p.e, p.n);
    if (!Number.isFinite(h)) return 'no ground';
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return hi - lo > max_step_m ? 'too steep' : null;
}

/** The nearest spot to (e, n) where a horse facing `bearing` can stand, searching outward. */
export function findStand(e, n, bearing, ask, { reach = 40, step = 1.5 } = {}) {
  if (!blockedAt(e, n, bearing, ask)) return { e, n, bearing };
  for (let r = step; r <= reach; r += step) {
    const k = Math.max(8, Math.round(2 * Math.PI * r / step));
    for (let i = 0; i < k; i++) {
      const a = i / k * 2 * Math.PI, pe = e + Math.sin(a) * r, pn = n + Math.cos(a) * r;
      for (const b of [bearing, bearing + 90, bearing - 90, bearing + 180]) if (!blockedAt(pe, pn, b, ask)) return { e: pe, n: pn, bearing: (b + 360) % 360 };
    }
  }
  return null;
}

/** Where the rider gets down: the near side, the off side, behind, ahead; else the nearest. */
/**
 * T-4118: the saddle's views in V's order, the first the one each mount starts with (drive-view.js
 * names: 'chase' the view from behind the horse, 'helm' the saddle's own eye, 'overhead'), and the
 * words said for each.
 */
export const SADDLE_VIEWS = Object.freeze(['chase', 'helm', 'overhead']);
export const SADDLE_VIEW_WORDS = Object.freeze({ chase: 'From behind', helm: 'From the saddle', overhead: 'From above' });

/**
 * The eye behind a ridden horse at pose `p` ({ e, n, y, bearing }), looking the way `bearing`
 * (the visitor's look, which turns with the horse): `camera` ({ behind_m, above_m, look_at_m })
 * back and up, pulled in toward the horse while the spot behind is not `standable` (inside a
 * wall), and never under the `ground` there. Returns { e, n, y, pitch }, the pitch it first looks
 * down at.
 */
export function behindEye(p, bearing, { camera, standable = () => true, ground = () => NaN }) {
  const bb = bearing * DEG, back = camera.behind_m;
  let k = back;
  for (; k > 1.2; k -= .4) if (standable(p.e - Math.sin(bb) * k, p.n - Math.cos(bb) * k)) break;
  const e = p.e - Math.sin(bb) * k, n = p.n - Math.cos(bb) * k;
  const g = ground(e, n);
  const y = Math.max(p.y + camera.look_at_m + camera.above_m * (k / back), (Number.isFinite(g) ? g : p.y) + .6);
  return { e, n, y, pitch: -Math.atan2(camera.above_m + .3, back) };
}

export function dismountSpot(pose, standable, { side_m = 1.6 } = {}) {
  for (const [x, z] of [[side_m, -.2], [-side_m, -.2], [0, -2.4], [side_m, 1.2], [-side_m, 1.2], [0, 2.8]]) {
    const p = horseLocal(pose.e, pose.n, pose.bearing, x, z);
    if (standable(p.e, p.n)) return p;
  }
  for (let r = 2; r <= 30; r += 1) for (let i = 0; i < 24; i++) {
    const a = i / 24 * 2 * Math.PI, e = pose.e + Math.sin(a) * r, n = pose.n + Math.cos(a) * r;
    if (standable(e, n)) return { e, n };
  }
  // Kevin, 2026-12-25: "you should always be able to exit": the nearest ground there is, however far
  const near = nearestStand(pose.e, pose.n, standable, { from: 30 });
  return near ? { e: near.e, n: near.n } : null;
}

/** The four paces (m/s) a ridden horse is urged to: walk, trot, canter, gallop. */
export const pacesOf = R => [R.walk_m_s, R.trot_m_s, R.canter_m_s ?? R.trot_m_s, R.gallop_m_s ?? R.canter_m_s ?? R.trot_m_s];
export const PACE_NAMES = Object.freeze(['Walk', 'Trot', 'Canter', 'Gallop', 'Flat out']);
/** Kevin, 2026-12-25: the pace past the gallop, five times it, the visitor's own horse is urged to (drive-speed.js). */
export const flatOut = R => pacesOf(R)[3] * TOP_SCALE;

/**
 * The reins: speed and bearing for one step. `cmd` = { forward: -1..1, turn: -1..1, gear: 0..4 }
 * from the keys or stick (gear: walk, trot, canter, gallop, flat out; the older `trot: bool` is gear 1).
 * Returns the new { speed, bearing } (no ground checks here).
 */
export function rein(state, cmd, dt, R) {
  const paces = [...pacesOf(R), flatOut(R)], gear = clamp(Math.round(cmd.gear ?? (cmd.trot ? 1 : 0)), 0, 4);
  let want = 0;
  if (cmd.forward > .15) want = paces[gear];
  else if (cmd.forward < -.15) want = state.speed > .2 ? 0 : -R.back_m_s;
  // Faster paces take longer to reach; pulling up from a gallop is quicker than getting there.
  const a = want > state.speed ? R.accel_m_s2 * (state.speed > R.trot_m_s ? R.accel_fast_share ?? 1 : 1) : brakes(R.brake_m_s2, paces[3]).at(state.speed);
  let speed = state.speed + clamp(want - state.speed, -a * dt, a * dt);
  if (Math.abs(speed) < .01 && want === 0) speed = 0;
  // The faster it goes, the wider it turns.
  const rate = (speed > paces[2] - .4 ? (speed > paces[3] - .6 ? R.turn_gallop_deg_s ?? R.turn_trot_deg_s : R.turn_canter_deg_s ?? R.turn_trot_deg_s)
    : speed > R.walk_m_s + .2 ? R.turn_trot_deg_s : R.turn_deg_s) * (Math.abs(speed) < .1 ? .6 : 1) * Math.sqrt(Math.min(1, paces[3] / Math.max(speed, 1e-6)));
  const bearing = (state.bearing + clamp(cmd.turn, -1, 1) * rate * dt * (speed < -.05 ? -1 : 1) + 360) % 360;
  return { speed, bearing };
}

/**
 * The urging: which pace the reins ask for now. `u` = { gear, urging, since } (kept by the
 * caller); `input` = { forward, urge, now } (urge: Shift held, or the stick pushed right out).
 * Urging steps up a pace at once (walk to trot), then another each R.urge_s it is held, and a
 * fresh press steps up at once; let go of it and the horse keeps the pace it has. Let go of the
 * reins (or pull up) and it stops, and goes on again at a walk.
 */
export function urgeStep(u, { forward = 0, urge = false, now = 0 }, R) {
  const every = R.urge_s ?? 1;
  let { gear = 0, urging = false, since = 0 } = u;
  if (forward > .15 && urge) {
    if (!urging || now - since >= every - 1e-9) { gear = Math.min(PACE_NAMES.length - 1, gear + 1); since = now; }
    urging = true;
  } else urging = false;
  if (!(forward > .15)) gear = 0;
  return { gear, urging, since };
}

/** How far the rider leans forward at a gait level (0 walk .. 3 gallop): `fit.lean_*_rad`. */
/**
 * How a rider moves with his horse this frame. Kevin, 2026-11-17: "the person looks pretty stiff
 * riding a horse i would think they would have some movement in their arms and body and i
 * suppose look around". At the walk his back rolls side to side with the stride and his hands
 * go with the horse's nodding head twice a stride; at the trot he rises out of the saddle once
 * a stride (the rising trot); at the canter and gallop his back rocks with the bound and his
 * hands give and take; standing, he breathes. Now and then he looks about (less at speed) and
 * back ahead. `life` is his own state (where he looks, when he looks again), moved on by `dt`
 * seconds at time `now`; `rand` a 0..1 source. `level`, `moving`, `phase`: horse-rig.js's gait.
 * Returns { lean, sway, rise, give, look, nod } for saddleTargets and rider-pose.js `apply`.
 */
export function riderLife(life, { level = 0, moving = 1, phase = 0, dt = 0, now = 0, rand = Math.random } = {}) {
  const w = i => Math.max(0, 1 - Math.abs(level - i)) * moving;
  const T = 2 * Math.PI, one = Math.sin(T * phase), two = Math.sin(2 * T * phase);
  const walk = w(0), trot = w(1), canter = w(2), gallop = w(3), still = 1 - moving;
  const breathe = Math.sin(now * T / 4.2);
  if (!(life.next > -Infinity)) life.next = now + 1 + rand() * 4;
  if (now >= life.next) {
    const away = rand() < .6;
    life.want = away ? (rand() * 2 - 1) * LOOK_MAX_RAD : 0;
    life.wantNod = away ? rand() * .2 - .08 : 0;
    life.next = now + (away ? 1.5 + rand() * 3 : 3 + rand() * 5);
  }
  // At a canter or a gallop he keeps his eyes mostly on the way ahead.
  const free = 1 - Math.min(1, canter + gallop) * .7, k = Math.min(1, Math.max(0, dt) * 2.2);
  life.look = (life.look ?? 0) + ((life.want ?? 0) * free - (life.look ?? 0)) * k;
  life.nod = (life.nod ?? 0) + ((life.wantNod ?? 0) - (life.nod ?? 0)) * k;
  return {
    lean: walk * .025 * two + canter * .08 * one + gallop * .05 * one + still * .012 * breathe,
    sway: walk * .045 * one + trot * .015 * one + canter * .02 * one + still * .01 * Math.sin(now * T / 7.3),
    rise: trot * RISE_M * (.5 - .5 * Math.cos(T * phase)),
    give: walk * .03 * two + canter * .05 * one + gallop * .06 * one + still * .008 * breathe,
    look: life.look, nod: life.nod,
  };
}
export const LOOK_MAX_RAD = .75, RISE_M = .035;
/** A small repeatable 0..1 source for one rider (his looks about). */
export const riderRand = seed => { let x = (seed >>> 0) || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); };
const hashOf = str => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// T-4860: the four clips move the trunk but leave the tail rigid under it.
// The dock follows the walk, the free end trails it. A short, occasional swish
// starts at the dock, lifting it back clear of the hind legs. Both parts of
// the swish start and finish at rest. Timing and angles are illustrative.
export function saddleTail(root, id) {
  const dock = root.getObjectByName('horse_tail_base'), tip = root.getObjectByName('horse_tail_tip');
  if (!dock?.isBone || !tip?.isBone) return null;
  const base = dock.quaternion.clone(), end = tip.quaternion.clone(), q = new THREE.Quaternion();
  const side = new THREE.Vector3(0, 0, 1), lift = new THREE.Vector3(1, 0, 0);
  // Keep a separate sequence so tail motion never changes where the rider looks.
  const rand = riderRand(hashOf(id));
  let t = -(.8 + 4 * rand()), sign = rand() < .5 ? -1 : 1;
  const turn = u => u > 0 && u < 1 ? sign * 1.54 * Math.sin(u * 2 * Math.PI) * Math.sin(u * Math.PI) ** 2 : 0;
  const reset = () => { dock.quaternion.copy(base); tip.quaternion.copy(end); };
  return {
    reset,
    advance(gait, dt) {
      if (!(dt > 0)) return;
      t += Math.min(dt, .1);
      if (t >= 1.22) { t -= 1.22 + 4 + 6 * rand(); sign = rand() < .5 ? -1 : 1; }
      const a = gait.walkAction, phase = a.time * 2 * Math.PI / a.getClip().duration;
      const w = a.getEffectiveWeight(), swish = turn(t);
      dock.quaternion.copy(base).multiply(q.setFromAxisAngle(lift, .07 * swish * swish))
        .multiply(q.setFromAxisAngle(side, .048 * w * Math.sin(phase) + .17 * swish));
      tip.quaternion.copy(end).multiply(q.setFromAxisAngle(side, .036 * w * Math.sin(phase - .85) + .24 * turn(t - .12)));
    },
  };
}

/** T-4737: nearer the figure's head than this the eye is in it: the visitor's figure is not drawn. */
const HIDE_HEAD_M = .85;
/** T-4307: how long a seated rider's hands take to close on the reins (seconds). */
export const REIN_PICKUP_S = 0.35;
const CARRY_SIDE = new THREE.Vector3();

export function leanAt(fit, level) {
  const at = [fit.lean_walk_rad, fit.lean_trot_rad, fit.lean_canter_rad ?? fit.lean_trot_rad, fit.lean_gallop_rad ?? fit.lean_canter_rad ?? fit.lean_trot_rad];
  const i = clamp(Math.floor(level), 0, 2), f = clamp(level - i, 0, 1);
  return at[i] + (at[i + 1] - at[i]) * f;
}

/**
 * Mount the riding layer for a scene. Returns null where the scene has no saddle horse.
 * @param {object} o
 *   sceneId · dataBase (the data/ base URL) · moduleBase (renderers/web/) · interactions ·
 *   standable (e, n) · ground (e, n) · visitor () => walker.state · humans () => the people layer
 *   (createActor) · say (text) · reducedMotion () · coarse (a memory-saving device) ·
 *   onMount (on) · problems [] · hour () the scene's local hour · season () · detail () the
 *   scene-detail tier · hidden () riders put away (reconstructed things hidden, vehicles off) ·
 *   teams () the town's teams as footprint lists at AHEAD_S (town-transport.js footprintsAhead)
 */
export async function mountRiding({ sceneId, dataBase, moduleBase = new URL('../', import.meta.url), interactions = null,
  standable, ground, visitor, humans = () => null, say = () => {}, reducedMotion = () => false, coarse = false,
  onMount = () => {}, problems = [], hour = () => null, season = () => 'summer', detail = () => 'full',
  hidden = () => false, teams = () => [], date = () => null, self = () => null }) {
  sceneId = String(sceneId);
  const json = async file => { const r = await fetch(new URL(file, dataBase)); if (!r.ok) throw Error(`riding ${file}: HTTP${r.status}`); return r.json(); };
  const config = await json('transport/riding/saddle_horses.json');
  const rows = (config.rows ?? []).filter(r => r.scene === sceneId);
  const riderRows = (config.riders ?? []).filter(r => r.scene === sceneId);
  // T-3816: a year with neither still mounts for its scenes' riders (saddle_horses.json stage_scenes).
  const stageOnly = (config.stage_scenes ?? []).includes(sceneId);
  if ((!rows.length && !riderRows.length && !stageOnly) || !config.tack?.[sceneId]) return null;
  const loops = await json('transport/driven/loops.json');
  const spec = loops.horse_models?.[config.horse_model];
  if (!spec?.walk_clip_file) throw Error('riding: the saddle horse model is not in the driven horses');
  const R = config.ride, fit = config.fit;
  const group = new THREE.Group(); group.name = 'riding';
  const assetURL = file => new URL(file, moduleBase).href;
  const ask = { standable, ground, footprint: R.footprint_m };
  let loader = null, recipe = null, clips = null;
  const tools = async () => {
    if (!loader) {
      loader = new GLTFLoader();
      loader.setMeshoptDecoder(await loadMeshoptDecoder());
    }
    recipe ??= await loadHorseRecipe(dataBase, loops.horse_appearance.recipe_file);
    // The walk, trot, canter and gallop (tools/horse_walk_v2.mjs), each bound by its bytes.
    const gaitClip = g => spec[`${g}_clip_file`] ? loadGaitClip(assetURL(spec[`${g}_clip_file`]), { sha256: spec[`${g}_clip_sha256`],
      name: spec[`${g}_clip`], modelSha256: spec.sha256, cycle_m: spec[`${g}_stride_m`] }) : null;
    clips ??= await Promise.all([
      loadGaitClip(assetURL(spec.walk_clip_file), { sha256: spec.walk_clip_sha256, name: spec.walk_clip, modelSha256: spec.sha256, cycle_m: spec.stride_m }),
      gaitClip('trot'), gaitClip('canter'), gaitClip('gallop'),
    ]).catch(error => { clips = null; throw error; });
    return { loader, recipe, clips };
  };

  // Each saddle horse: its row, where it stands now, and (when near) what draws it.
  const horses = rows.map(row => {
    const at = findStand(row.at[0], row.at[1], row.bearing_deg, ask) ?? { e: row.at[0], n: row.at[1], bearing: row.bearing_deg };
    return { row, pose: { ...at, y: 0 }, speed: 0, built: null, building: null, thing: null };
  });

  async function build(h) {
    const { loader: L, recipe: coats, clips: [walk, trot, canter, gallop] } = await tools();
    const levels = Object.keys(spec.lods ?? {}).filter(level => level === 'far' || !draftHorseTextureCap());
    const leases = await Promise.all([spec, ...levels.map(l => spec.lods[l])].map(s => acquireDraftHorse({ url: assetURL(s.file), sha256: s.sha256,
      materialVariant: spec.material_variant, loader: L })));
    const out = { leases, root: null, lods: null, coat: null, gait: null, tack: null, rider: null, pose: null, targets: null };
    try {
      const root = out.root = cloneSkinned(leases[0].asset.scene);
      root.name = `saddle-horse:${h.row.id}`;
      root.traverse(n => { if (n.isMesh) { n.frustumCulled = false; n.castShadow = true; } });
      out.lods = attachHorseLods(root, Object.fromEntries(levels.map((l, i) => [l, leases[i + 1].asset])), { sourceSha256: spec.sha256 });
      out.coat = applyHorseAppearance(root, { recipe: coats, sourceSha: spec.sha256, scene: sceneId, row: h.row.coat_row ?? h.row.id, individual: 'left' });
      out.tack = fitTack(root, tackFor(config, sceneId, h.row)); out.tackKey = h.row.tack ?? null;
      out.gait = createHorseGait(root, { walk, walkCycle_m: spec.stride_m, trot, trotCycle_m: spec.trot_stride_m,
        canter: trot && canter, canterCycle_m: spec.canter_stride_m, gallop: trot && canter && gallop, gallopCycle_m: spec.gallop_stride_m, rest: true });
      group.add(root);
      return out;
    } catch (error) { release(out); throw error; }
  }

  function release(b) {
    if (!b) return;
    b.climb = null;
    b.rider?.drape?.dispose(); b.rider?.actor?.dispose(); b.rider?.actor?.root.removeFromParent();
    b.tack?.dispose(); b.coat?.dispose?.(); b.lods?.dispose(); b.gait?.dispose();
    if (b.root) { const skeletons = new Set(); b.root.traverse(n => { if (n.isSkinnedMesh) skeletons.add(n.skeleton); });
      for (const s of skeletons) s.dispose(); b.root.removeFromParent(); }
    for (const lease of b.leases ?? []) lease.release();
  }

  /**
   * T-3644: the horse re-saddled (`key` a tack variant, or null for the year's own): a woman of
   * 1835 or 1904 is put up on a side saddle. The tack is fitted to the horse's rest pose, so the
   * horse is stood square for the fit and given its gait back after.
   */
  function resaddle(h, key) {
    const b = h.built;
    if (!b || b.tackKey === key) return;
    const g = b.gait;
    for (const a of [g.walkAction, g.trotAction, g.canterAction, g.gallopAction]) a?.setEffectiveWeight(0);
    g.mixer.update(0);
    b.tail?.reset();
    const next = fitTack(b.root, tackFor(config, sceneId, { tack: key }));
    b.tack.dispose();
    b.tack = next; b.tackKey = key;
    g.advance(0, h.speed ?? 0, 0);
    b.tack.update(null);
  }

  /** The year's period figure in the saddle (an anonymous stand-in), posed by rider-pose.js. */
  /**
   * A horse seen `d` metres from the eye: its level of detail, and its rider's place in the town's
   * hair budget (human-hair-dynamics.js HairBudget), which admits the nearest heads in range. A
   * rider made here is not one of the people layer's walkers, whose own frame says how near they
   * are and that they are drawn; without this its strand hair (the cut's strands, whiskers) was
   * grown switched off and never admitted (Kevin, 2026-12-07: the visitor's moustache not seen).
   * A borrowed rider (a stage's own figure) is the layer's, and its own frame says it.
   */
  function seen(b, d) {
    b.lods.update(d);
    const a = b.rider && !b.rider.borrowed ? b.rider.actor : null;
    if (a) { a.distance = d; a.inRange = true; }
  }

  async function seatRider(h, { asset = config.rider.assets[sceneId], id = `rider:${h.row.id}`, why = config.rider.why, own = false } = {}) {
    const layer = humans();
    const b = h.built;
    if (!layer?.createActor || !b || b.rider) return b?.rider ?? null;
    // T-3644: the visitor rides as their own person (visitor-person.js), chosen in Settings.
    const me = own ? self() : null;
    if (me?.asset(sceneId)) asset = me.asset(sceneId);
    // A woman of 1835 or 1904 rides on a side saddle; anyone else on the horse's own.
    const seat = own && sideSaddleFor(config, sceneId, me?.record?.(sceneId)) ? 'side' : 'astride';
    if (own) resaddle(h, seat === 'side' ? sideSaddleFor(config, sceneId, me.record(sceneId)) : h.row.tack ?? null);
    const instance = { id, contract_version: 1, display: 'shown', scene: sceneId, appearance: { asset_id: asset },
      placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' }, behaviour: { state: 'seated' },
      animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'fixed', fixed: coarse ? 2 : config.rider.lod },
      interaction: { opens: 'none', selectable: false },
      provenance: { grade: 'reconstructed', basis: why, liberty: config.liberty } };
    const actor = me?.asset(sceneId) ? await visitorActor(layer, me, sceneId, { id, state: 'seated', lod: coarse ? 2 : config.rider.lod, why, liberty: config.liberty })
      : layer.createActor(instance, { identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null } });
    if (h.built !== b || b.rider) { actor?.dispose(); return b.rider ?? null; }
    try {
      await actor.setLod(coarse ? 2 : config.rider.lod);
      if (!actor.body || h.built !== b) throw Error('riding: the rider did not load');
      actor.play('idle', { fade: 0, time: 0 }); actor.body.mixer.update(0);
      actor.root.position.set(0, 0, 0); actor.root.rotation.set(0, 0, 0);
      b.root.add(actor.root);
      actor.root.updateMatrixWorld(true);
      const pose = createRiderPose(actor.body.scene, actor.root);
      if (!pose) throw Error('riding: the rider is not the contract skeleton');
      for (const m of actor.body.meshes ?? []) m.frustumCulled = false;
      // Kevin, 2026-11-17: "People in long coats or blankets should be able to ride horses":
      // their hanging cloth lies on the horse (rider-drape.js), never through it.
      const meshes = []; actor.body.scene.traverse(n => { if (n.isSkinnedMesh) meshes.push(n); });
      const drape = drapeRider({ meshes, kindOf: m => garmentKind(m, asset).kind, tack: b.tack,
        seatHalfDeg: b.tack.spec.saddle.seat_half_angle_deg, press: pressZone(b.tack.spec.saddle),
        // Aside, her skirt is laid over both legs and down the near side (the habit).
        // Astride (1812), a woman's skirt over both (T-4737).
        habit: seat === 'side' || (own && me?.record?.(sceneId)?.sex === 'female') ? { bones: pose.bones, astride: seat !== 'side' } : null });
      b.rider = { actor, pose, drape, fit: fitFor(config.fit, asset, seat), seat };
      return b.rider;
    } catch (error) { actor.dispose(); actor.root.removeFromParent(); throw error; }
  }

  // ---- the town's riders (config.riders): a place on their rounds, built near the visitor
  const wrapOn = (route, d) => ((d % route.length) + route.length) % route.length;
  const riders = riderRows.map((row, index) => {
    const route = routeFor(row.route);
    return { row, index, route, distance: wrapOn(route, row.initial_distance_m ?? 0), speed: 0, gear: 0, held: null, out: true,
      pose: { e: 0, n: 0, bearing: 0, y: 0 }, built: null, building: null, cancel: false, failed: false,
      aside: 0, asideWant: 0, clearFor: 0, crab: 0, seed: riderRand(hashOf(`${row.id}:stop`))(), stop: null };
  });
  // His place on his round, `aside` metres right of it, turned a little toward a sidestep (`crab`).
  const onRound = r => {
    const p = r.route.at(r.distance), [de, dn] = asideOf(p, r.aside);
    r.pose.e = p.e + de; r.pose.n = p.n + dn;
    r.pose.bearing = ((Math.atan2(p.forwardE, p.forwardN) + r.crab) / DEG + 360) % 360;
    r.fwd = [p.forwardE, p.forwardN];
    return p;
  };
  // Which way he can pull aside here: right first, then left (further out where the near
  // ground is taken), or 0 where none has ground.
  const asideRoom = r => {
    for (const side of [GIVE_WAY_M, -GIVE_WAY_M, GIVE_WAY_M * 1.5, -GIVE_WAY_M * 1.5]) {
      let ok = true;
      for (const ahead of [0, 3]) {
        const p = r.route.at(wrapOn(r.route, r.distance + ahead)), [de, dn] = asideOf(p, side);
        const bearing = (Math.atan2(p.forwardE, p.forwardN) / DEG + 360) % 360;
        let why = 'in the way';
        try { why = blockedAt(p.e + de, p.n + dn, bearing, ask); } catch { why = 'in the way'; }
        if (why) { ok = false; break; }
      }
      if (ok) return side;
    }
    return 0;
  };
  for (const r of riders) onRound(r);
  // Kevin, 2026-11-17: "They would normally walk I think but you could direct them to gallop".
  // A town rider goes at his round's walk; asked (his Interact), he trots, canters or gallops
  // on, until asked for a walk again or he rides out of the visitor's reach.
  const paceOf = r => (r.gear > 0 ? RIDER_GEARS_M_S[r.gear] : r.row.speed_m_s);
  function startRider(r) {
    r.cancel = false;
    r.building = build(r).then(async b => {
      if (r.cancel) { release(b); return; }
      // The horse is not seen until its rider is up: no saddled horse walks its round alone.
      r.built = b; r.speed = paceOf(r); onRound(r); place(r); b.root.visible = false;
      // A rider sent away while he was being seated (the visitor went off) is not a failure.
      try { await seatRider(r, { asset: r.row.asset, id: `rider:${r.row.id}`, why: r.row.basis }); } catch (error) { if (!r.cancel && r.built === b) { problems.push(`riding: ${r.row.id}: ${error.message}`); r.failed = true; } }
      if (r.cancel || r.failed || !r.built?.rider) { release(r.built); r.built = null; return; }
      poseRider(r); b.root.visible = true;
    }).catch(error => { if (!r.cancel) { problems.push(`riding: ${r.row.id}: ${error.message}`); r.failed = true; } })
      .finally(() => { r.building = null; });
  }
  function stopRider(r) {
    r.gear = 0;
    if (r.stop) { r.stop = null; r.asideWant = 0; }
    if (r.building) r.cancel = true;
    if (r.built) { release(r.built); r.built = null; }
  }
  /**
   * T-4737: one frame of a rider's stop on his round (STOP_EVERY_M): `stop.leg` 'aside' he pulls to
   * the side and halts, 'down' he gets down, 'by' he stands at his horse, a hand on its neck, 'up' he
   * gets up; then back to his line. A visitor who asks him for a gait, or a team close by, has him up
   * at once. Returns true while he is to stand.
   */
  function stopping(r, { near, clear }, dt) {
    const b = r.built, S = r.stop;
    if (!S) {
      if (stopAhead(r.distance, r.seed) > STOP_LOOK_M) { r.tried = false; return false; }
      if (r.tried || !near || !clear || r.gear > 0 || r.held || r.asideWant || reducedMotion?.()) return false;
      r.tried = true; // once a place, whatever comes of it
      const side = asideRoom(r);
      if (!side) return false;
      r.asideWant = side; r.stop = { leg: 'aside', for: 0 };
      return false;
    }
    S.for += dt;
    if (S.leg === 'aside') {
      if (Math.abs(r.asideWant - r.aside) > .02 && S.for < 12) return false;
      r.asideWant = r.aside;
      if (r.speed > .02) return true;
      if (r.gear > 0 || !nearSide(r.pose) || !startClimb(r, 'off')) { r.stop = null; r.asideWant = 0; return false; }
      S.leg = 'down';
    } else if (S.leg === 'down') {
      if (b.climb.t <= 0) { S.leg = 'by'; S.for = 0; b.climb.hold = true; S.stay = STOP_S[0] + (STOP_S[1] - STOP_S[0]) * r.lifeRand(); }
    } else if (S.leg === 'by') {
      // A moment standing, then the hand to the horse's neck, and now and then a pat of it.
      const at = clamp((S.for - .8) / 1.6, 0, 1), pat = Math.max(0, Math.sin((S.for - 2.4) * 1.3)) * Math.sin((S.for - 2.4) * 7) ** 2;
      b.climb.t = STAND_T * (at - (at >= 1 ? .16 * pat : 0));
      if (S.for > S.stay || r.gear > 0 || (!clear && S.for > 2.4)) { S.leg = 'up'; startClimb(r, 'on'); }
    } else if (!b.climb) { r.stop = null; r.asideWant = 0; r.clearFor = 0; return false; }
    if (b.climb) { b.climb.rate = r.gear > 0 ? 1.5 : 1; climbStep(r, dt); }
    return true;
  }
  const square = (e, n, h) => ({ corners: [[e - h, n - h], [e + h, n - h], [e + h, n + h], [e - h, n + h]], w: e - h, e: e + h, s: n - h, n: n + h });
  const nearPrint = (p, e, n, r = 24) => p.w - r < e && e < p.e + r && p.s - r < n && n < p.n + r;

  // ---- the ride
  let riding = null;              // the horse being ridden
  const staged = new Set();       // the jaunt stage's horses (stageHorse)
  let held = false;               // the frame is held: start no new fetch
  // T-4118: from behind the horse, from the saddle, from above (drive-view.js); V steps through them.
  const cam = createDriveView({ views: SADDLE_VIEWS, reducedMotion: () => !!reducedMotion?.(), land: true });
  let cmd = { forward: 0, turn: 0, gear: 0 }, urged = { gear: 0 };
  const clock = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
  let blocked = null, lastBearing = null, landing = null, eyeSmooth = null;
  // T-3553 (Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just
  // flash jump"): mounting, the eye walks to the horse's near side, puts a foot in the iron and swings
  // up over its back into the saddle; getting down, the same the other way (board-way.js).
  const boardWay = createBoardWay({ reducedMotion: () => !!reducedMotion?.() });
  let stepOn = false, stepping = null, seatEyeUp = null;
  // T-4737: the visitor's own figure getting up (`boarding`: { h, leg: 'to' the eye walks to the near
  // side, 'back' it draws out behind the horse while the figure gets up }) and getting down (`alighting`:
  // { h, eye, to, leg: 'watch' | 'in' }, the eye held behind, then in to where the figure stands).
  let boarding = null, alighting = null, hurry = false;
  const EYE_OUT = { walk_m_s: 3, climb_m_s: 2, min_s: .8, max_s: 2, bob_m: 0, stride_m: 1, look_down_deg: 0, turn_deg_s: 200 };
  const eyeWay = createBoardWay({ reducedMotion: () => !!reducedMotion?.(), pace: EYE_OUT });
  /** The spot at the near side where a rider stands to get up or down, or null where nobody can. */
  function nearSide(p) {
    const at = horseLocal(p.e, p.n, p.bearing, MOUNT_STAND.out + .05, .15);
    try { return standable(at.e, at.n) ? at : null; } catch { return null; }
  }
  /** The eye on its way round the horse keeps the horse (and the rider on it) in view: `q`'s bearing turned to it by `w` (0..1). */
  function watch(q, p, w = 1) {
    if (q && Number.isFinite(q.bearing)) q.bearing = (q.bearing + turn(q.bearing, bearingTo(q.e, q.n, p.e, p.n)) * clamp(w, 0, 1) + 360) % 360;
    return q;
  }
  /** The visitor's figure, down, is taken away (or whatever cut the way down short). */
  function endAlight() {
    const a = alighting;
    if (!a) return;
    alighting = null; eyeWay.cancel();
    const b = a.h.built, r = b?.rider;
    endClimb(a.h);
    if (r) { r.pose.release(); r.drape?.dispose(); r.actor.dispose(); r.actor.root.removeFromParent(); b.rider = null; }
    b?.tail?.reset(); b?.tack.update(null);
  }

  function place(h, dt = 0) {
    const b = h.built;
    if (!b) return;
    if (b.rider && !held && dt > 0) {
      if (reducedMotion?.()) b.tail?.reset();
      else (b.tail ??= saddleTail(b.root, h.row.id))?.advance(b.gait, dt);
    }
    placeSaddleHorse(b.root, h.pose, R.footprint_m, ground);
  }

  // ---- T-4737: up into the saddle and down from it (rider-mount.js), the horse standing still
  /** Start rider `h.built.rider` getting `dir` 'on' or 'off' his horse. `hold`: wait at the start (the eye on its way). False: no move (reduced motion). */
  function startClimb(h, dir, { hold = false, s = MOUNT_S[dir] } = {}) {
    const b = h.built, r = b?.rider;
    if (!r || reducedMotion?.()) return false;
    if (b.climb) { b.climb.dir = dir; b.climb.hold = hold; b.climb.s = s; return true; }
    // Seated once first: where each foot bears on its iron is read there (rider-pose.js rootFrame).
    const t = saddleTargets(b.tack, r.fit ?? fit);
    r.actor.root.rotation.set(0, 0, 0);
    r.pose.apply({ ...t.world(b.root), ...bodyPose(r.fit ?? fit), reins: 1 }); t.rootFrame(b.root, r.pose);
    b.climb = { dir, t: dir === 'on' ? 0 : 1, s, hold, rate: 1, move: createMountMove({ pose: r.pose, tack: b.tack, root: b.root, actorRoot: r.actor.root, aside: r.seat === 'side' }) };
    return true;
  }
  /** One frame of it; true once it is done (up: he rides; down: he stands by the horse, still drawn). */
  function climbStep(h, dt) {
    const c = h.built?.climb;
    if (!c) return true;
    if (!c.hold) c.t = clamp(c.t + (c.dir === 'on' ? 1 : -1) * dt * c.rate / c.s, 0, 1);
    if (c.dir === 'on' && c.t >= 1) { endClimb(h); return true; }
    return c.dir === 'off' && c.t <= 0;
  }
  function endClimb(h) {
    const b = h.built, r = b?.rider;
    if (!b?.climb) return;
    b.climb = null;
    if (r) { r.actor.root.rotation.set(0, 0, 0); r.reins = 1; r.letGo = 0; }
  }

  function poseRider(h) {
    const b = h.built, r = b?.rider;
    if (!r) return;
    // He moves with his horse and looks about (riderLife), on his own clock.
    const g = b.gait, now = clock(), dt = h.lifeAt != null ? clamp(now - h.lifeAt, 0, .25) : 0;
    h.lifeAt = now; h.life ??= {}; h.lifeRand ??= riderRand(hashOf(h.row.id));
    const level = g.level ?? g.trot ?? 0;
    const L = reducedMotion?.() ? null : riderLife(h.life, { level, moving: g.moving ?? 1, phase: g.phase ?? 0, dt, now, rand: h.lifeRand });
    const f = r.fit ?? fit;
    const t = saddleTargets(b.tack, f, { lean: leanAt(f, level) + (L?.lean ?? 0), rise: L?.rise ?? 0, give: L?.give ?? 0 });
    const targets = t.world(b.root);
    // Carry both reins in the left hand before the salute reaches full height.
    // T-4633: or all the while, when the right hand carries something (a lance): that hand out
    // to the right of the withers, a little up and back.
    const carry = h.carry ?? 0, transfer = Math.min(1, Math.max((h.salute ?? 0) * 5, carry));
    if (carry) {
      targets.hands.r.addScaledVector(CARRY_SIDE.crossVectors(targets.forward, targets.up), .2 * carry)
        .addScaledVector(targets.up, .05 * carry).addScaledVector(targets.forward, -.08 * carry);
    }
    if (h.salute) {
      targets.hands.r.addScaledVector(targets.up, .66 * h.salute)
        .addScaledVector(targets.forward, -.24 * h.salute);
    }
    if (b.climb) {
      const c = b.climb, did = c.move.place(c.t, { ...targets, look: L?.look ?? 0, sway: L?.sway ?? 0, nod: L?.nod ?? 0, ...bodyPose(f) });
      b.tack.update(c.move.tackFrame(c.t, t.rootFrame(b.root, r.pose, did.transfer)));
      dressRider(h, dt, c.move.laid(c.t), c.move.cloth(c.t));
      return;
    }
    r.reins = reducedMotion?.() ? 1 : Math.min(1, (r.reins ?? 0) + dt / REIN_PICKUP_S);
    // T-4307: asked to get down (unseat), the hands first open and the reins go onto the neck
    // (rein-grip.js letGo); not asked again, they take them up again.
    r.letGo = clamp((r.letGo ?? 0) + (r.letting ? 1 : -1) * dt / REIN_LET_GO.s, 0, 1); r.letting = false;
    const lg = letGo(r.letGo);
    r.pose.apply({ ...targets, look: L?.look ?? 0, sway: L?.sway ?? 0, nod: L?.nod ?? 0, ...bodyPose(f), reins: r.reins * lg.hold, transfer, drop: lg.drop, lift: lg.lift });
    b.tack.update(t.rootFrame(b.root, r.pose, transfer));
    dressRider(h, dt);
  }
  /** His cloth, once he is posed: its own motion, then laid on the horse. */
  function dressRider(h, dt, laid = 1, climb = null) {
    const r = h.built.rider;
    // The saddle envelope is applied in the shader after cloth and skinning.
    if (!reducedMotion?.()) r.actor.moveGarments?.(dt, h === riding ? 0 : h.clothDistance ?? Infinity, true);
    else r.actor.releaseGarments?.();
    if (r.drape) { r.actor.root.updateMatrixWorld(true); r.drape.update(laid, climb); }
  }

  const ride = {
    group, horses, config,
    get active() { return !!riding; },
    get horse() { return riding; },
    get speed() { return riding?.speed ?? 0; },
    get blocked() { return blocked; },

    /**
     * Every horse a moving team must not drive through, as { id, word, print } (footprints in
     * local ENU, team-drive.js footprintOfPose): the standing saddle and camp horses (not those
     * off their dates), the town riders drawn now (where they ride, pulled aside or not), the
     * jaunt stage's horses, and the visitor's own horse ('someone in the way').
     */
    obstacles() {
      const out = [];
      const print = (e, n, bearing, down = false) => footprintOfPose({ e, n, yaw: horseYaw(bearing) }, down ? DOWN_ENVELOPE : RIDER_ENVELOPE, 0);
      for (const h of horses) {
        if (h.away) continue;
        if (h === riding) { out.push({ id: `saddle-horse:${h.row.id}`, word: 'someone in the way', print: print(h.pose.e, h.pose.n, h.pose.bearing) }); continue; }
        // A standing horse's print is kept until it is moved (ridden off and left elsewhere).
        const key = `${h.pose.e},${h.pose.n},${h.pose.bearing}`;
        if (h.printKey !== key) { h.print = print(h.pose.e, h.pose.n, h.pose.bearing); h.printKey = key; }
        out.push({ id: `saddle-horse:${h.row.id}`, word: 'a horse', print: h.print });
      }
      for (const r of riders) if (r.built) out.push({ id: `rider:${r.row.id}`, word: 'a rider', print: print(r.pose.e, r.pose.n, r.pose.bearing, !!r.built.climb) });
      for (const h of staged) if (h.placed && h.built?.root?.visible !== false) out.push({ id: h.row.id, word: 'a horse', print: print(h.pose.e, h.pose.n, h.pose.bearing) });
      return out;
    },
    /** T-4109: the saddle horses, riders and stage horses as bodies for the people on foot to keep out of (team-bodies.js). */
    bodies() {
      const out = [];
      const body = (id, p, down = false) => ({ id, e: p.e, n: p.n, yaw: horseYaw(p.bearing), env: down ? DOWN_ENVELOPE : RIDER_ENVELOPE });
      for (const h of horses) if (!h.away) out.push(body(`saddle-horse:${h.row.id}`, h.pose));
      for (const r of riders) if (r.built) out.push(body(`rider:${r.row.id}`, r.pose, !!r.built.climb));
      for (const h of staged) if (h.placed && h.built?.root?.visible !== false) out.push(body(`stage-horse:${h.row.id}`, h.pose));
      return out;
    },
    /** T-4118: 'chase' (behind the horse), 'helm' (the saddle) or 'overhead'. */
    get view() { return cam.view; },
    get gait() { const g = riding?.built?.gait; return !riding ? null : !g?.moving ? 'standing' : g.name ?? (g.trot > .5 ? 'trot' : 'walk'); },
    /** The pace the reins ask for: 0 walk .. 3 gallop, 4 flat out. */
    get gear() { return riding ? cmd.gear : null; },
    /** Saddle horses and riders still being fetched (a smoke waits for none before a capture). */
    get pending() { return horses.filter(h => h.building).length + riders.filter(r => r.building).length; },
    riders,
    /** The saddle and camp horses (rows, poses, built or not), read by the QA pictures. */
    horses,
    /** The town's riders now: who is out, where, built or not, and what holds them. */
    ridersNow() {
      return riders.map(r => ({ id: r.row.id, out: r.out, built: !!r.built, e: +r.pose.e.toFixed(2), n: +r.pose.n.toFixed(2),
        bearing: +r.pose.bearing.toFixed(1), speed: +r.speed.toFixed(2), held: r.held, failed: r.failed, aside: +r.aside.toFixed(2),
        gait: !r.built ? null : !r.built.gait.moving ? 'standing' : r.built.gait.name }));
    },
    /** What would hold a ridden horse standing at (e, n) facing `bearing` (a word), else null. */
    blockedAt(e, n, bearing) { return blockedAt(e, n, bearing, ask); },
    /** Every rider's round walked on the scene's ground, as a ridden horse is held (blockedAt). */
    auditRounds({ step = .5 } = {}) {
      return riders.map(r => {
        const bad = [];
        for (let s = 0; s < r.route.length; s += step) {
          const p = r.route.at(s), why = blockedAt(p.e, p.n, (Math.atan2(p.forwardE, p.forwardN) / DEG + 360) % 360, ask);
          if (why) bad.push({ s: +s.toFixed(1), e: +p.e.toFixed(1), n: +p.n.toFixed(1), why });
        }
        return { id: r.row.id, length_m: +r.route.length.toFixed(1), bad: bad.length, first: bad.slice(0, 12) };
      });
    },
    /** Every saddle horse's stand on the scene's ground: where it would be put, and how far that is from its row. */
    auditStands() {
      return horses.map(h => ({ id: h.row.id, at: h.row.at, stand: [+h.pose.e.toFixed(2), +h.pose.n.toFixed(2)],
        moved_m: +Math.hypot(h.pose.e - h.row.at[0], h.pose.n - h.row.at[1]).toFixed(2), blocked: blockedAt(h.row.at[0], h.row.at[1], h.row.bearing_deg, ask) }));
    },

    /** Up into the saddle. False if already riding, or the horse is not drawn yet. */
    async mount(h) {
      if (riding || !h?.built) return false;
      endAlight();
      riding = h; h.speed = 0; blocked = null; lastBearing = null; eyeSmooth = null;
      cmd = { forward: 0, turn: 0, gear: 0 }; urged = { gear: 0 };
      cam.reset();
      stepOn = boardWay.moves; stepping = null; landing = null; boardWay.cancel();
      // T-4737: seen from behind, the visitor's own figure gets up (`hold`), where there is room at the horse's near side.
      boarding = stepOn && cam.view === 'chase' && humans()?.createActor && nearSide(h.pose) ? { h, leg: 'to', at: clock() } : null;
      onMount(h, true);
      try { await seatRider(h, { own: true }); } catch (error) { problems.push(`riding: ${error.message}`); if (boarding?.h === h) boarding.failed = true; }
      if (riding === h && boarding?.h === h && !boarding.failed) startClimb(h, 'on', { hold: boarding.leg === 'to' });
      if (riding === h) poseRider(h);
      return true;
    },

    /** T-3644: the visitor changed their person in Settings: the figure in the saddle is re-made. */
    async reseat() {
      const h = riding, r = h?.built?.rider;
      if (!h || !r) return false;
      endClimb(h); boarding = null;
      r.pose.release(); r.drape?.dispose(); r.actor.dispose(); r.actor.root.removeFromParent(); h.built.rider = null;
      try { await seatRider(h, { own: true }); } catch (error) { problems.push(`riding: ${error.message}`); }
      if (riding === h) poseRider(h);
      return true;
    },

    /** A capture's: straight up into the saddle, the way up skipped. */
    skipMove() { if (!riding) return; stepOn = false; boarding = null; boardWay.cancel(); eyeWay.cancel(); endClimb(riding); poseRider(riding); },

    /** T-4118: the next view (V, the bar's view key, a pad's Y); null unless riding. */
    cycleView() { return riding && !boardWay.active ? cam.cycle() : null; },
    /** T-3553: true while the eye swings up into the saddle or gets down. */
    get stepping() { return !!(stepOn || stepping || boardWay.active || alighting || riding?.built?.climb); },
    /** The next view, said (Interact's Change the view). */
    toggleView() { if (ride.cycleView()) say(SADDLE_VIEW_WORDS[cam.view]); return cam.view; },

    /** Before the walk: the movement keys are the reins while mounted. */
    drive(intent) {
      if (alighting && intent) {
        // A key pressed while getting down hurries it; the feet are the visitor's own once down.
        hurry = Math.abs(intent.forward ?? 0) + Math.abs(intent.strafe ?? 0) > .15;
        intent.forward = 0; intent.strafe = 0; intent.sprint = false;
        return true;
      }
      if (!riding || !intent) return false;
      hurry = Math.abs(intent.forward ?? 0) + Math.abs(intent.strafe ?? 0) > .15;
      const f = clamp(intent.forward ?? 0, -1, 1), s = clamp(intent.strafe ?? 0, -1, 1);
      const was = urged.gear;
      // Shift, or the stick pushed out past three quarters (controls/touch.js), urges. A key's
      // forward is a whole 1, so a full push is not itself an urge.
      urged = urgeStep(urged, { forward: f, urge: !!intent.sprint, now: clock() }, R);
      if (urged.gear !== was && f > .15) say(PACE_NAMES[urged.gear]);
      cmd = { forward: f, turn: s, gear: urged.gear };
      intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false;
      return true;
    },

    /** One frame for every saddle horse and rider: load near ones, let far ones go, move them. */
    update(dt, cameraPosition = null, { paused = false } = {}) {
      // Held (the animation hold, the gate, a hidden page): nothing new is fetched, the way
      // the driven teams wait, so a held frame is the frame it was.
      held = !!paused;
      dt = Math.min(Math.max(dt, 0), .1);
      const v = visitor?.(), tier = coarse ? 'light' : (RIDER_REACH[detail?.()] ? detail() : 'full');
      // The saddle horses: the nearest few within reach are drawn.
      const cap = SADDLE_CAP[tier];
      let day = null; try { day = date?.() ?? null; } catch { /* undated */ }
      for (const h of horses) h.away = h !== riding && offDate(h.row, day);
      const order = horses.map(h => [h, h === riding ? -1 : v ? Math.hypot(v.e - h.pose.e, v.n - h.pose.n) : Infinity]).sort((a, b) => a[1] - b[1]);
      let drawn = 0;
      for (const [h, d] of order) {
        // A camp's horse is there only on its camp's days (the camp itself is drawn only then).
        const want = h === riding || h === alighting?.h || (!h.away && d < LOAD_M && drawn < cap);
        if (want) drawn++;
        if (want && !h.built && !h.building && !held) {
          h.building = build(h).then(b => { h.built = b; place(h); b.tack.update(null); }).catch(error => { problems.push(`riding: ${error.message}`); })
            .finally(() => { h.building = null; });
        } else if (!want && h.built && h !== riding && (h.away || d > DROP_M || drawn >= cap)) { release(h.built); h.built = null; }
        if (h.thing) {
          h.thing.state = h === riding ? 'riding' : 'here';
          h.thing.at = h.away ? null : h === riding && v ? [v.e, v.n] : [h.pose.e, h.pose.n];
        }
      }
      for (const h of horses) {
        const b = h.built;
        if (!b) continue;
        // T-4737: on the way up or down the horse stands; a key pressed hurries the rider.
        if (b.climb) {
          b.climb.rate = hurry ? 3 : 1;
          h.speed = 0; b.gait.advance(0, 0, dt); place(h, dt); climbStep(h, dt); poseRider(h);
        } else if (h === riding) {
          const next = rein({ speed: h.speed, bearing: h.pose.bearing }, cmd, dt, R);
          const step = next.speed * dt;
          // half a metre at a time past a gallop, so nothing is ridden through; and brushing a wall or the
          // water's edge at more than a trot it is turned along it, a little slowed, not stopped dead
          const along = b => {
            const k = Math.max(1, Math.ceil(Math.abs(step) / .5));
            for (let i = 1; i <= k; i++) {
              const held = blockedAt(h.pose.e + Math.sin(b * DEG) * step * i / k, h.pose.n + Math.cos(b * DEG) * step * i / k, b, ask);
              if (held) return held;
            }
            return null;
          };
          let b2 = next.bearing, why = step || b2 !== h.pose.bearing ? along(b2) : null;
          if (why && next.speed > R.trot_m_s) for (const off of [4, -4, 10, -10, 20, -20, 32, -32]) if (!along(next.bearing + off)) {
            b2 = (next.bearing + off + 360) % 360; next.speed *= .97; why = null; break;
          }
          const ne = h.pose.e + Math.sin(b2 * DEG) * step, nn = h.pose.n + Math.cos(b2 * DEG) * step;
          if (!why) { h.pose.e = ne; h.pose.n = nn; h.pose.bearing = b2; h.speed = next.speed; blocked = null; }
          else {
            // Stopped by what is ahead; a turn where it stands is still allowed if that is clear.
            if (b2 !== h.pose.bearing && !blockedAt(h.pose.e, h.pose.n, b2, ask)) h.pose.bearing = b2;
            if (why !== blocked) say(`Held: ${why}`);
            blocked = why; h.speed = 0;
          }
          b.gait.advance(why ? 0 : step, why ? 0 : h.speed, dt);
          place(h, dt);
          poseRider(h);
        } else if (b.gait.moving > 0) { b.gait.advance(0, 0, dt); }
        if (cameraPosition) {
          const at = b.root.getWorldPosition(new THREE.Vector3());
          seen(b, h === riding ? 0 : at.distanceTo(cameraPosition));
        }
      }
      ride.updateRiders(dt, cameraPosition, v, tier);
    },

    /** The town's riders: out by their hours and seasons, built near, going round, giving way. */
    updateRiders(dt, cameraPosition, v, tier) {
      if (!riders.length) return;
      let hr = null, sn = 'summer', away = false;
      try { hr = hour?.() ?? null; sn = season?.() ?? 'summer'; away = !!hidden?.(); } catch { /* the defaults */ }
      for (const r of riders) {
        r.out = !away && riderOut(r.row, hr, sn);
        if (!r.out) { stopRider(r); r.held = null; continue; }
        if (!r.built && !r.building) { r.distance = wrapOn(r.route, r.distance + paceOf(r) * dt); onRound(r); }
      }
      const at = v ? (riding ? riding.pose : v) : null;
      const visitorPrint = !at ? null : riding ? footprintOfPose({ e: at.e, n: at.n, yaw: horseYaw(riding.pose.bearing) }, RIDER_ENVELOPE, .1) : square(at.e, at.n, .45);
      let teamPrints = [];
      try { teamPrints = (riders.some(r => r.built || r.building) ? teams?.() : null) ?? []; } catch { teamPrints = []; }
      // The nearest few are built; one is not built where it would stand on a team or the visitor.
      const reach = RIDER_REACH[tier], cap = RIDER_CAP[tier];
      const near = riders.filter(r => r.out && !r.failed).map(r => [r, at ? Math.hypot(at.e - r.pose.e, at.n - r.pose.n) : Infinity]).sort((a, b) => a[1] - b[1]);
      let k = 0;
      for (const [r, d] of near) {
        if (r.built || r.building) { if (d < reach + 25 && k < cap) k++; else stopRider(r); continue; }
        if (d < reach && k < cap) {
          k++;
          if (held) continue;
          const here = riderPrint(r.route, r.distance, .3);
          if ((visitorPrint && overlaps(here, visitorPrint)) || teamPrints.some(p => overlaps(here, p[0]))) continue;
          startRider(r);
        }
      }
      const built = riders.filter(r => r.built);
      const others = built.map(r => ({ index: r.index, at: [r.pose.e, r.pose.n], fwd: r.fwd,
        prints: AHEAD_S.map(t => riderPrint(r.route, r.distance + (r.speed > .05 ? paceOf(r) * t : 0), .15)) }));
      for (const r of built) {
        const b = r.built;
        r.held = riderHeld({ route: r.route, distance: r.distance, pace: paceOf(r), index: r.index,
          teams: teamPrints.filter(p => nearPrint(p[0], r.pose.e, r.pose.n)),
          others: others.filter(o => o.index !== r.index && Math.hypot(o.at[0] - r.pose.e, o.at[1] - r.pose.n) < 20),
          visitor: visitorPrint && nearPrint(visitorPrint, r.pose.e, r.pose.n, 8) ? visitorPrint : null, aside: r.aside });
        // A team about to meet him on his line: he pulls aside (and stays there till it has gone by).
        const nearTeams = teamPrints.filter(p => nearPrint(p[0], r.pose.e, r.pose.n));
        if (nearTeams.length && teamMeets({ route: r.route, distance: r.distance, pace: paceOf(r), teams: nearTeams })) {
          r.clearFor = 0;
          if (!r.asideWant) r.asideWant = asideRoom(r);
        } else if (r.asideWant && !r.stop && (r.clearFor += dt) > GIVE_WAY_BACK_S) r.asideWant = 0;
        // T-4737: and now and then he gets down.
        const stands = stopping(r, { near: at && Math.hypot(at.e - r.pose.e, at.n - r.pose.n) < STOP_NEAR_M, clear: !nearTeams.length }, dt);
        const lateral = clamp(r.asideWant - r.aside, -GIVE_WAY_M_S * dt, GIVE_WAY_M_S * dt);
        // While he steps aside for a team he keeps a slow walk on (barely on, the team close in
        // front of him), unless the visitor or a rider holds him.
        const stepping = Math.abs(lateral) > 1e-4;
        const want = stands ? 0 : r.held && !(stepping && r.held === 'a team') ? 0
          : stepping ? Math.min(paceOf(r), r.held ? .3 : GIVE_WAY_M_S) : paceOf(r);
        const a = want > r.speed ? R.accel_m_s2 : R.brake_m_s2 * 1.5;
        r.speed = Math.max(0, r.speed + clamp(want - r.speed, -a * dt, a * dt));
        if (r.speed < .02 && (r.held || stands) && !stepping) r.speed = 0;
        const step = r.speed * dt;
        r.distance = wrapOn(r.route, r.distance + step);
        r.aside += lateral;
        r.crab = dt > 0 ? clamp(Math.atan2(lateral / dt, Math.max(r.speed, .6)), -.6, .6) : 0;
        onRound(r);
        b.gait.advance(Math.hypot(step, lateral), Math.max(r.speed, Math.abs(lateral) / Math.max(dt, 1e-3)), dt);
        place(r, dt);
        r.clothDistance = at ? Math.hypot(at.e - r.pose.e, at.n - r.pose.n) : Infinity;
        poseRider(r);
        if (cameraPosition) seen(b, b.root.getWorldPosition(new THREE.Vector3()).distanceTo(cameraPosition));
      }
    },

    /** After the walk: the eye behind the horse, in the saddle or above it. The view turns with the horse. */
    hold(walker, WALK) {
      const s = walker?.state;
      if (!s) return false;
      const eyeH = WALK?.eyeHeight ?? 1.6;
      const floorAt = (e, n) => walker.surfaceAt?.(e, n) ?? ground(e, n);
      if (alighting && !riding) {
        // T-4737: the eye stays behind the horse while the figure gets down, then goes in to it.
        const a = alighting, b = a.h.built, c = b?.climb, put = a.put;
        // Flown or sent somewhere else meanwhile: nothing holds them here.
        if (!c || !b.rider || s.flying || Math.hypot(s.e - put.e, s.n - put.n) > 1) { endAlight(); landing = null; return false; }
        if (a.leg === 'watch' && c.t * c.s / c.rate < .7) {
          a.leg = 'in';
          const g = floorAt(a.to.e, a.to.n);
          eyeWay.begin({ dir: 'off', from: eyeOf(walker), follow: false, eyeH, ground: floorAt,
            nodes: [{ e: a.to.e, n: a.to.n, y: (Number.isFinite(g) ? g : a.h.pose.y) + eyeH, bearing: bearingTo(a.to.e, a.to.n, a.h.pose.e, a.h.pose.n) }] });
        }
        const q = a.leg === 'in' ? watch(eyeWay.place(null, null), a.h.pose) : put;
        if (a.leg === 'in' && (!q || q.done)) { if (q) eyeTo(walker, q, eyeH); endAlight(); }
        else {
          eyeTo(walker, q, eyeH); a.put = q;
          const head = b.rider.pose.bones.head.getWorldPosition(new THREE.Vector3());
          b.rider.actor.root.visible = Math.hypot(head.x - q.e, head.y - q.y, head.z + q.n) > HIDE_HEAD_M;
          return true;
        }
      }
      if (stepping && !riding) {
        // T-3553: down from the saddle: over the back, a foot in the iron, down beside the horse.
        const st = stepping;
        if (!st.begun) {
          st.begun = true;
          const fr = { e: st.pose.e, n: st.pose.n, y: st.pose.y ?? ground(st.pose.e, st.pose.n), bearing: st.pose.bearing };
          const r = toFrame(fr, st.to.e, st.to.n).r, g = floorAt(st.to.e, st.to.n);
          boardWay.begin({ dir: 'off', from: eyeOf(walker), frame: fr, follow: false, eyeH, ground: floorAt,
            nodes: [...saddleKeys({ side: Math.abs(r) < .3 ? -1 : Math.sign(r), seatEye: st.seatEye }).reverse(),
              { e: st.to.e, n: st.to.n, y: (Number.isFinite(g) ? g : fr.y) + eyeH, bearing: bearingTo(st.to.e, st.to.n, fr.e, fr.n) }] });
        }
        const q = boardWay.place(null, null);
        if (q) { eyeTo(walker, q, eyeH); if (!q.done) return true; }
        stepping = null;
      }
      if (landing && !riding) {
        const l = landing; landing = null;
        walker.teleport({ local_e: l.e, local_n: l.n, yaw_deg: l.bearing, pitch_deg: 0 });
        return false;
      }
      if (!riding) return false;
      if (s.flying) { ride.leave({ land: false }); return false; }
      const h = riding, b = h.built, p = h.pose;
      if (!b) return false;
      const first = lastBearing === null;
      const bearing = first ? p.bearing : (walker.bearingDeg + turn(lastBearing, p.bearing) + 360) % 360;
      lastBearing = p.bearing;
      const still = reducedMotion();
      const seat = b.root.localToWorld(b.tack.seat());
      // The saddle's eye where the rider's is; with reduced motion, level over the ground, not the back.
      const raw = seat.y + R.eye_above_seat_m;
      const steady = p.y + (b.tack.spec.saddle.axis_y_m ?? 1.05) + .45 + R.eye_above_seat_m;
      eyeSmooth = still ? steady : raw;
      seatEyeUp = eyeSmooth - p.y;
      // T-3553: mounting, the eye walks to the near side and swings up into the saddle first; the
      // view the ride starts with (from behind) glides on from the saddle once the eye is there.
      if (boarding?.h === h && !boarding.failed) {
        // T-4737: to the horse's near side on foot; then, as the figure gets up, out behind the horse.
        const fr = { e: p.e, n: p.n, y: p.y, bearing: p.bearing };
        if (stepOn) {
          stepOn = false;
          const from = eyeOf(walker);
          if (from) boardWay.begin({ dir: 'on', from, frame: fr, endBearing: p.bearing + 75, eyeH, ground: floorAt,
            nodes: [{ r: -MOUNT_STAND.out, f: b.tack.seat().z + MOUNT_STAND.ahead, ground: true }] });
        }
        const to = behindEye(p, p.bearing, { camera: R.camera, standable, ground });
        if (boarding.leg === 'to') {
          const q = boardWay.place(fr, null);
          if (q) { eyeTo(walker, q, eyeH); boarding.put = q; }
          if (b.rider) b.rider.actor.root.visible = false;
          if (q && !q.done) return true;
          // (the figure still on its way: wait a little for it, then ride on without the move)
          if (!b.climb && clock() - boarding.at < 4) { if (boarding.put) eyeTo(walker, boarding.put, eyeH); return true; }
          boarding.leg = 'back'; boarding.at = clock();
          eyeWay.begin({ dir: 'on', from: eyeOf(walker), frame: fr, endBearing: p.bearing, endPitch: to.pitch, eyeH, ground: floorAt,
            nodes: [{ r: -1.5, f: -1.6, eye: eyeH + .15 }, { ...toFrame(fr, to.e, to.n), eye: to.y - p.y }] });
        }
        // (the figure's foot goes up to the iron as the eye comes round to see it)
        const since = clock() - boarding.at, q = watch(eyeWay.place(fr, null), p, since / .5);
        if (b.climb && since > .8) b.climb.hold = false;
        if (q) {
          eyeTo(walker, q, eyeH);
          if (b.rider) { const head = b.rider.pose.bones.head.getWorldPosition(new THREE.Vector3()); b.rider.actor.root.visible = Math.hypot(head.x - q.e, head.y - q.y, head.z + q.n) > HIDE_HEAD_M; }
          if (q.done) { boarding = null; cam.arrive({ e: q.e, n: q.n, y: q.y }); lastBearing = p.bearing; s.pitch = to.pitch; }
          return true;
        }
        if (b.climb) b.climb.hold = false;
        boarding = null;
      }
      if (stepOn) {
        stepOn = false;
        const from = eyeOf(walker), fr = { e: p.e, n: p.n, y: p.y, bearing: p.bearing };
        if (from) boardWay.begin({ dir: 'on', from, frame: fr, seatEye: { e: seat.x, n: -seat.z, y: eyeSmooth }, endBearing: p.bearing,
          eyeH, ground: floorAt, nodes: [...saddleKeys({ side: -1, seatEye: seatEyeUp }), 'seat'] });
      }
      if (boardWay.active) {
        const q = boardWay.place({ e: p.e, n: p.n, y: p.y, bearing: p.bearing }, { e: seat.x, n: -seat.z, y: eyeSmooth });
        if (q) {
          if (b.rider) b.rider.actor.root.visible = false;
          eyeTo(walker, q, eyeH);
          if (q.done) { cam.arrive({ e: q.e, n: q.n, y: q.y }); lastBearing = p.bearing; }
          return true;
        }
      }
      // T-4118: the view picked (drive-view.js): behind the horse, the saddle, or above; a change glides.
      const behind = cam.view === 'chase' ? behindEye(p, bearing, { camera: R.camera, standable, ground }) : null;
      const placed = cam.place({ e: seat.x, n: -seat.z, y: eyeSmooth },
        { e: p.e, n: p.n, y: p.y, bearing: p.bearing, length: R.footprint_m.ahead + R.footprint_m.behind },
        { floor: ground, pitch: s.pitch, chase: behind });
      const { e, n, y } = placed;
      // The rider's figure is seen from anywhere but his own eye (nor while the view glides out of his head).
      if (b.rider) b.rider.actor.root.visible = cam.view !== 'helm' && Math.hypot(e - seat.x, n + seat.z, y - eyeSmooth) > 1.1;
      if (first && cam.view === 'chase') s.pitch = behind.pitch;
      if (placed.pitch !== null) s.pitch = placed.pitch;
      s.e = e; s.n = n; s.eyeY = y;
      s.groundY = y - (WALK?.eyeHeight ?? 1.6);
      // The near plane as before behind the horse; above it (or on the way), as a flight's height sets it.
      s.altitude = cam.view === 'overhead' || placed.pitch !== null ? placed.above : 0; s.stepEase = 0; s.bob = 0;
      s.yaw = bearingToYaw(bearing);
      walker.apply();
      return true;
    },

    /** Get down on the near side (or the nearest standable ground). Returns the words said. */
    leave({ land = true } = {}) {
      if (!riding) return null;
      const h = riding, near = land && boardWay.moves && cam.view !== 'helm' && !boarding && h.built?.rider && lastBearing !== null ? nearSide(h.pose) : null;
      if (near) {
        // T-4737: seen from behind or above, the visitor's own figure gets down at the near side.
        endAlight();
        alighting = { h, to: near, leg: 'watch', put: null };
        landing = { ...near, bearing: bearingTo(near.e, near.n, h.pose.e, h.pose.n) };
      } else if (land) {
        const to = dismountSpot(h.pose, standable) ?? { e: h.pose.e, n: h.pose.n };
        const far = Math.hypot(to.e - h.pose.e, to.n - h.pose.n) > 12;
        // (none in all the town: where the horse itself stands)
        // beside the horse, facing the way it faces (T-3553: facing the horse, after the way down)
        landing = { ...to, bearing: boardWay.moves ? bearingTo(to.e, to.n, h.pose.e, h.pose.n) : h.pose.bearing };
        // T-3553: and first the eye gets down from the saddle to it (hold).
        if (boardWay.moves && !far) stepping = { pose: { ...h.pose }, to, seatEye: seatEyeUp ?? 2, begun: false };
      }
      stepOn = false; boardWay.cancel();
      riding = null; h.speed = 0; blocked = null; lastBearing = null; cmd = { forward: 0, turn: 0, gear: 0 }; urged = { gear: 0 };
      boarding = null; eyeWay.cancel();
      const eye = alighting ? visitor?.() : null;
      if (eye && startClimb(h, 'off')) {
        alighting.put = { e: eye.e, n: eye.n, y: eye.eyeY, bearing: (360 - eye.yaw / DEG % 360) % 360, pitch: eye.pitch ?? 0 };
        cam.reset(); onMount(h, false);
        say('Down from the saddle');
        return 'Down from the saddle';
      }
      alighting = null; endClimb(h);
      cam.reset();
      const r = h.built?.rider;
      if (r) { r.pose.release(); r.drape?.dispose(); r.actor.dispose(); r.actor.root.removeFromParent(); h.built.rider = null; }
      h.built?.tail?.reset();
      h.built?.tack.update(null);
      onMount(h, false);
      if (land) say('Down from the saddle');
      return 'Down from the saddle';
    },

    /**
     * A horse for a jaunt's stage (Kevin, 2026-11-17: "maybe during the battle of fort Dearborn
     * they would have had horses"): a castmate who `mount`s rides it (jaunt-stage.js). Not one
     * of the scene's saddle horses: it is nobody's to mount, goes where the stage moves it, and
     * carries the stage's own figure (the person's face and dress), seated and draped as a town
     * rider is. `id` names it, `coat_row` picks its coat, `tack` a tack variant. Resolves to
     * { root, move({e, n, bearing, speed, eye}, dt), seat(actor, {asset, lod}), unseat(parent), seated,
     * visible, dispose() }; dispose() never disposes the castmate.
     */
    async stageHorse({ id, coat_row = id, tack = null } = {}) {
      const h = { row: { id: `stage:${id}`, coat_row, tack, name: 'A horse' }, pose: { e: 0, n: 0, bearing: 0, y: 0 }, speed: 0, built: null, placed: false };
      const b = h.built = await build(h);
      b.tack.update(null);
      staged.add(h);
      let gone = false, placed = false;
      const handle = {
        root: b.root,
        get seated() { return !!b.rider; },
        observe(eye) {
          if (!gone && eye) seen(b, b.root.getWorldPosition(new THREE.Vector3()).distanceTo(eye));
        },
        set visible(v) { b.root.visible = !!v; },
        /** Stand the horse at (e, n) facing `bearing`, going at `speed` (its gait from that). */
        move({ e, n, bearing, speed = 0, eye = null, salute = 0, carry = 0 }, dt = 0) {
          if (gone) return;
          h.salute = clamp(salute, 0, 1);
          h.carry = clamp(carry, 0, 1);
          const step = placed ? Math.hypot(e - h.pose.e, n - h.pose.n) : 0;
          h.pose.e = e; h.pose.n = n; h.pose.bearing = bearing; h.speed = speed; placed = h.placed = true;
          b.gait.advance(step, speed, dt);
          place(h, dt);
          poseRider(h);
          handle.observe(eye);
        },
        /** Up into the saddle: the stage's own figure, at its level (loaded if it is not yet). */
        async seat(actor, { asset = null, lod = coarse ? 2 : config.rider.lod } = {}) {
          if (gone || b.rider || !actor) return false;
          if (!actor.body || actor.lod !== lod) await actor.setLod?.(lod);
          if (gone || b.rider || !actor.body) return false;
          actor.play?.('idle', { fade: 0, time: 0 }); actor.body.mixer?.update(0);
          actor.root.position.set(0, 0, 0); actor.root.rotation.set(0, 0, 0);
          b.root.add(actor.root);
          actor.root.updateMatrixWorld(true);
          const pose = createRiderPose(actor.body.scene, actor.root);
          if (!pose) { actor.root.removeFromParent(); return false; }
          for (const m of actor.body.meshes ?? []) m.frustumCulled = false;
          const meshes = []; actor.body.scene.traverse(n => { if (n.isSkinnedMesh) meshes.push(n); });
          const drape = drapeRider({ meshes, kindOf: m => garmentKind(m, asset ?? actor.instance?.appearance?.asset_id).kind, tack: b.tack,
            seatHalfDeg: b.tack.spec.saddle.seat_half_angle_deg, press: pressZone(b.tack.spec.saddle) });
          b.rider = { actor, pose, drape, borrowed: true, fit: fitFor(fit, asset ?? actor.instance?.appearance?.asset_id) };
          // T-4109: in the saddle, the spacing pass never moves them (human-spacing.js fixed).
          actor.mounted = true;
          poseRider(h);
          return true;
        },
        /**
         * Down: the figure stood back in `parent` as it was, the horse's irons left hanging. T-4307:
         * first the rider lets the reins go onto the neck (REIN_LET_GO.s, the horse moved as usual
         * meanwhile): until then this returns false and the figure stays up; asked every frame, it
         * gets down once they are let go. `now` gets down at once (reduced motion, a disposal).
         */
        unseat(parent = null, { now = false } = {}) {
          const r = b.rider;
          if (!r) return;
          if (!now && !reducedMotion?.() && r.reins > 0 && (r.letGo ?? 0) < 1) { r.letting = true; return false; }
          b.rider = null;
          b.tail?.reset();
          r.actor.mounted = false;
          r.pose.release(); r.drape?.dispose();
          r.actor.root.removeFromParent();
          parent?.add?.(r.actor.root);
          r.actor.root.rotation.set(0, 0, 0);
          b.tack.update(null);
        },
        dispose() {
          if (gone) return;
          handle.unseat(null, { now: true });
          gone = true; staged.delete(h); release(b); h.built = null;
        },
      };
      return handle;
    },

    dispose() {
      if (riding) ride.leave({ land: false });
      endAlight();
      for (const h of horses) { release(h.built); h.built = null; }
      for (const r of riders) stopRider(r);
      group.removeFromParent();
    },
  };

  // One Interact thing a horse: Mount, and while riding the view and Get down.
  for (const h of horses) {
    h.thing = {
      id: `saddle-horse:${h.row.id}`, name: h.row.name, kind: 'horse', states: ['here', 'riding'], state: 'here',
      at: [h.pose.e, h.pose.n], reach: R.mount_reach_m, rideName: h.row.short_name ?? h.row.name,
      outline: () => h.built?.root ?? null, // T-4034: the use-outline draws the saddled horse
      actions: {
        here: [{
          id: 'mount', label: 'Mount', said: () => `Riding ${h.row.short_name ?? h.row.name}`,
          refuse: () => {
            if (riding) return 'Already riding';
            if (!h.built) return 'The horse is coming';
            return null;
          },
          // T-3553: the step lasts while the eye swings up into the saddle (at once under reduced motion)
          steps: [{ label: 'Foot in the stirrup', run: t => { if (t === 0) void ride.mount(h); }, until: () => !ride.stepping, timeout: 10 }],
        }],
        riding: [
          { id: 'view', label: 'Change the view', said: () => SADDLE_VIEW_WORDS[cam.view],
            refuse: () => (riding === h ? null : 'Not riding'), steps: [{ label: 'View', seconds: 0, run: t => { if (t >= 1) ride.toggleView(); } }] },
          { id: 'dismount', label: 'Get down', said: '',
            refuse: () => (riding === h ? null : 'Not riding'), steps: [{ label: 'Getting down', run: t => { if (t === 0) ride.leave(); }, until: () => !ride.stepping, timeout: 10 }] },
        ],
      },
    };
    interactions?.add(h.thing);
  }
  // One Interact thing a town rider (while drawn): ask him on to a trot, a canter, a gallop, or
  // back to a walk. Kevin, 2026-11-17: "you could direct them to gallop etc".
  const GEAR_STATES = ['walk', 'trot', 'canter', 'gallop'];
  for (const r of riders) {
    const faster = { id: 'faster', get label() { return `Ask for ${ASK[Math.min(r.gear, 2)]}`; },
      refuse: () => (!r.built?.rider ? 'Too far' : r.gear >= 3 ? 'At a gallop already' : null),
      said: () => `${r.row.short_name ?? 'The rider'}: ${['walking', 'trotting on', 'cantering on', 'galloping off'][r.gear]}`,
      steps: [{ label: 'Asking', seconds: 0, run: t => { if (t >= 1 && r.built) r.gear = Math.min(3, r.gear + 1); } }] };
    const walkOn = { id: 'walk-on', label: 'Ask for a walk', refuse: () => (r.gear === 0 ? 'Walking already' : null),
      said: () => `${r.row.short_name ?? 'The rider'}: back to a walk`,
      steps: [{ label: 'Asking', seconds: 0, run: t => { if (t >= 1) r.gear = 0; } }] };
    r.thing = {
      id: `rider:${r.row.id}`, name: r.row.name, kind: 'rider', states: GEAR_STATES, reach: 6,
      get state() { return GEAR_STATES[r.gear]; }, set state(v) { /* the rider's own */ },
      get at() { return r.built?.rider ? [r.pose.e, r.pose.n] : null; },
      actions: { walk: [faster], trot: [faster, walkOn], canter: [faster, walkOn], gallop: [walkOn] },
    };
    interactions?.add(r.thing);
  }
  return ride;
}
