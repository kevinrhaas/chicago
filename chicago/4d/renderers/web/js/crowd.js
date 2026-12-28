// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * crowd.js — the town at a distance: middle-distance people instanced on one shared body per
 * dress, and far people as impostor cards from one shared atlas (T-3555).
 *
 * The owner, 2026-11-10: every device keeps the living town; people, horses, carriages and
 * wagons are core and are never dropped at lower settings, a phone's included: lower
 * resolution or blur instead. And 2026-11-12, consolidating the crowd and traffic work into
 * T-3555: "a living town at a phone's cost". Until this, a person was either a whole skinned,
 * dressed, haired figure (humans.js), out to DRAW_M, or nothing: a street seen from a block
 * away was empty, and the town's carded thousands (1835's 2,830, 1812's 520, 1904's 397 in
 * data/humans/inside_<scene>.json) were drawn only the handful at a time human-days.js builds
 * near the visitor. So a town of people going about their day was a few figures and a void.
 *
 * THREE TIERS, ONE PERSON. Who is out and where is still the day's (human-days.js; this file
 * only reads it, by `days.outdoors`) and the figure's (humans.js actors, by their logical
 * place). This file draws the people nobody else draws:
 *
 *   near     the whole figure, humans.js: anyone built (a record, a resident out near the
 *            visitor), to DRAW_M. Untouched here.
 *   middle   people out of doors and not built, MID[tier] metres off: each dress (asset) is ONE
 *            shared body, its LOD3 figure merged and clustered (CLUSTER_M), drawn as one
 *            InstancedMesh, animated on the GPU from a vertex-animation texture baked from the
 *            asset's walk with the near gait (WALK_FRAMES frames) and its idle. Per person: place,
 *            heading, height, skin (their looks' complexion), hair (their looks' colour) and a
 *            small shade of the cloth, so a street is not one man repeated.
 *   far      beyond MID's far edge to FAR[tier]: a card, a quad turned to the eye, its picture
 *            from one atlas baked here from the same shared bodies (CARD_YAWS headings x
 *            idle and two strides; on Full idle, the walk's eight frames and 1871's run, T-4319),
 *            so the card and the middle body are the same picture, on the same footfall.
 *            And every built figure past its drawing range (humans.js hides it at DRAW_M) is a
 *            card too, so a figure walking away never vanishes.
 *
 * NO POP. Each tier boundary is a dithered cross-fade, in time (FADE_S, CROSS_S): the middle body dissolves
 * in as the card dissolves out, by complementary screen-door patterns, so at no distance is a
 * person drawn twice or not at all. The near edge of the middle tier is a HAND-OVER, not a fade
 * (owner, 2026-11-17: people in the distance "dissolve like ghosts and i cant get to them"):
 * someone the visitor comes up to is built there as their whole figure (human-days.js
 * `materialize`), where this layer had them, and drawn here only until that figure stands; so
 * everyone seen down the street can be walked up to, greeted and followed.
 *
 * WHAT IT COSTS (docs/measurements/T-3555-crowd.json is the measured row): per scene one atlas
 * (CARD_CELL[tier] pixels a picture), and per dress a few hundred KB (its clustered body and
 * its animation texture); one draw per dress in use for the middle tier, one draw for every
 * card; no skinning on the CPU, no shadow, no picking. Caps (CAPS[tier]) bound the counts.
 *
 * Reconstructed, all of it, as the people's days are: where a far person stands or walks is
 * their day's; the shade of their cloth is a small seeded variation on their dress's own
 * colours (liberty L-crowd-3555), never a colour the dress does not have.
 */
import * as THREE from 'three';
import { crowdBodySteps, restoreCrowdBody, buildCrowdBody, CROWD_SLOTS, CARD_SLOTS, WALK_FRAMES, CLUSTER_M, MERGE_M, LAYER_LIFT_M, PACE_M_S, STRIDE_M, RUN_FRAMES, RUN_M_S, SEAT_HIP_M } from './crowd-body.js';
import { POSTURES } from './human-life.js';
import { enuToWorld } from './terrain.js';
import { COMPLEXION_TINT, dressInSeason } from './human-looks.js';
import { wornDress } from './human-wear.js';
import { HAIR_COLOURS } from './human-hair-styles.js';
import { figureLightShader } from './figure-light-shader.js';
import { CROWD_GLOW, CROWD_GLOW_DIR, fireGlowShader, setFireGlow } from './figure-glow.js';
import { shadeCrowdMesh } from './figure-shade.js';
import { layContact } from './figure-contact.js';
import { partySpeeds, partyGap, formationWeight, pathSpeedFor } from './group-pace.js';
import { createCrowdWalkers, BACK_M as WALKER_BACK_M, END_KEEP_M as WALKER_END_M, DOOR_KEEP_M as WALKER_DOOR_M, SWAP_M as WALKER_SWAP_M } from './crowd-walkers.js';
// T-4328 (People H43): a far person's clothes take the same weather as their whole figure's.
import { personWeather, crowdSlotColours, jobOf } from './garment-weather.js';

export { buildCrowdBody, CROWD_SLOTS, CARD_SLOTS, WALK_FRAMES, CLUSTER_M, MERGE_M, LAYER_LIFT_M, PACE_M_S, STRIDE_M, RUN_FRAMES, RUN_M_S };

/** Middle tier, metres from the eye: [near edge, far edge], by scene detail. */
export const MID = Object.freeze({ full: Object.freeze([28, 110]), balanced: Object.freeze([28, 90]), light: Object.freeze([28, 70]) });
/** Far tier's far edge (cards), metres. */
export const FAR = Object.freeze({ full: 600, balanced: 450, light: 320 });
/**
 * Source limits stay fixed. A trial with 160 mid slots and view priority on
 * Lake Street still sent walkers as close as 33 m to cards. Full can now keep
 * 208 shared bodies and overlap another 16 while they change places.
 */
export const CAPS = Object.freeze({
  full: Object.freeze({ mid: 224, overlap: 16, far: 1400, total: 1560 }),
  balanced: Object.freeze({ mid: 110, overlap: 0, far: 900, total: 1010 }),
  light: Object.freeze({ mid: 60, overlap: 0, far: 500, total: 560 }),
});
// Grow only the already-loaded 3D tiers. The population and the atlas stay put.
// A step buys 32 shared bodies and two rigged walkers. Reserve room in the
// actual scene budget for a rig arriving and casting a shadow on the next turn.
const EXTRA_MID = 32, EXTRA_RIGS = 2, NEAR_STEP_M = 2, MID_STEP_M = 8;
const FULL_STEPS = 2, ULTRA_STEPS = 4;
const MAX_MID = CAPS.full.mid + ULTRA_STEPS * EXTRA_MID;
// T-4327 (H42): with a detail stager (detail-stager.js), every step is written to it, and a step
// up waits while the frame governor's change settles or after a step up that failed (a backoff
// that doubles); a step down is never held. Without one, as before.
export function crowdHeadroom(stager = null) {
  let level = 0, good = 0, seconds = 0, frames = 0, tight = 0, spare = 0;
  const clear = () => { seconds = frames = tight = spare = 0; };
  const told = (from, why) => { if (stager && level !== from) stager.shifted('crowd', from, level, why); };
  return {
    get level() { return level; },
    reset() { const was = level; level = good = 0; clear(); told(was, 'reset'); },
    observe(dt, triangles, calls, budget, native, ultra) {
      if (!(dt > 0) || dt > 2) { clear(); good = 0; return; }
      const limit = ultra ? ULTRA_STEPS : FULL_STEPS;
      seconds += Math.min(dt, 0.5); frames++;
      if (!native || triangles > budget.triangles * 0.97 || calls > budget.drawCalls * 0.95) tight++;
      if (native && triangles > 0 && triangles + 350000 < budget.triangles && calls + 160 < budget.drawCalls) spare++;
      if (seconds < 1) return;
      // Two good seconds to add a step, one slow second to give one back.
      // A single stutter or an occasional expensive shadow pass is harmless.
      const ms = seconds * 1000 / frames;
      if (level > limit || tight * 4 >= frames || ms > (ultra ? 40 : 33)) {
        const was = level;
        level = Math.max(0, level - 1); good = 0;
        told(was, 'adaptive');
      } else if (level < limit && spare >= frames * 0.9 && ms < (ultra ? 30 : 24)) {
        if (++good >= 2 && (!stager || stager.mayRaise('crowd'))) { level++; good = 0; told(level - 1, 'adaptive'); }
      } else good = 0;
      clear();
    },
  };
}

/**
 * Seconds a person takes to dissolve in or out (`FADE_S`) and to cross from the middle body
 * to the card (`CROSS_S`). A fade is in TIME, not across a band of distance, so nobody stands
 * half-dissolved for as long as the visitor stands still; and HYST_M keeps someone on a
 * boundary from flickering across it.
 */
export const FADE_S = 0.6;
/**
 * T-4614: the fair's thinning ring (T-4562), metres past its near edge: someone nearer than the
 * first is not drawn as a shared body, someone past the second is, and between them they stay as
 * they were. `was` is 0 or 1 (null: never weighed, so by which side of the ring's middle).
 */
export const COARSE_RING_M = Object.freeze([0, 3]);
export function coarseGoal(past, was = null) {
  if (past < COARSE_RING_M[0]) return 0;
  if (past > COARSE_RING_M[1]) return 1;
  return was ?? (past < (COARSE_RING_M[0] + COARSE_RING_M[1]) / 2 ? 0 : 1);
}
export const CROSS_S = 0.5;
export const HYST_M = 3;
/** A hand-over refused (too many built, a jaunt holding the town) is asked again after (s). */
export const HAND_RETRY_S = 2;
/** T-4614: with nobody else to make whole, one alike to a whole figure is made this far from them or further (m). */
export const ALIKE_APART_M = 8;
/** T-3553: how many hand-overs are asked for a sort (SORT_S), nearest first. */
export const HAND_PER_SORT = 2;
/** T-3553: flying, the hand-over is asked only for those within this of the eye (height counted). */
export const FLY_HAND_M = 20;
/**
 * T-3553 (owner, 2026-11-29, cloud play: May Hogan "looked like a blob for several seconds
 * before she became a person"): the dress of anyone drawn within HOLD_M[0] m keeps its coarsest
 * level loaded (worked as cloth) until no one in it is nearer than HOLD_M[1] m, so a figure
 * handed over there is drawn at once at that level (humans.js `interimFor`), not left to this
 * layer's shared body while its own level is prepared. Past it the level is let go once the
 * shared body is made from it, as before, for the memory.
 */
export const HOLD_M = Object.freeze([40, 60]);
/** T-4328: seconds a person's clothes are kept in the weather after this layer last drew them. */
export const GW_KEEP_S = 5;
/** The card picture's size, pixels (w x h, one person standing in a 1 m x 2 m frame). */
export const CARD_CELL = Object.freeze({ full: Object.freeze([32, 64]), balanced: Object.freeze([32, 64]), light: Object.freeze([24, 48]) });
/** Headings a card is baked from, and the poses: idle, then two strides of the walk. */
export const CARD_YAWS = 8;
export const CARD_POSES = 3;
/**
 * T-4319 (H34, the people audit's 16 December review: "crowd.js still bakes idle and two walking
 * poses for cards", so a far walker strobed at the half-cycle and slid frozen between). A card's
 * poses by detail: `walk` phases read from the shared walk at even shares of its cycle (Full: the
 * eight the middle body interpolates, PR #2974), and `run` phases where the crowd runs (1871's).
 * Light and Balanced, the phones' details (device-profile.js), keep the two strides they had and
 * the atlas bytes they had; a phone or a weak computer on the memory diet keeps them at any detail
 * (`compact`). Every detail now blends between neighbouring poses and headings as it draws (the
 * card shader), so even two strides dissolve into each other instead of snapping.
 */
export const CARD_WALK = Object.freeze({ full: 8, balanced: 2, light: 2 });
/** Full bakes no run phases (owner, 2026-12-20): 1871's run added 5.4 MiB on desktops already over
 *  their memory line, so a far runner reads the walk's eight phases at a quicker rate instead. */
export const CARD_RUN = Object.freeze({ full: 0, balanced: 0, light: 0 });
/**
 * T-4319 (H34, round 6): a seated person's pose (crowd-body.js SEAT_POSTURE, a whole figure on a bench)
 * as one more picture a dress. The seated picture is baked SEAT_CARD_DROP_M lower in its cell (the legs
 * hang below the seat's reference the body is placed at), and its card stood that much lower, so the feet
 * before the seat show.
 * Round 7 (2026-12-24, the ticket's "on Light and Balanced a seated far person is still a standing body
 * sunk to the hip"): every detail. Round 6 kept Light and Balanced off it as "the phones' details", but a
 * phone never draws this atlas at its full size: every touch device and every weak computer is on the
 * memory diet (device-profile.js lowMemory -> main.js lowMem -> `compact`), which keeps the three poses
 * and the standing body set to the hip at any detail. Light or Balanced off the diet is a standard or
 * strong desktop turned down in Settings, which has the room (one more pose: Light 0.06 MiB, Balanced
 * 0.10 MiB of atlas a dress, and the body's one seated frame).
 */
export const CARD_SEAT = Object.freeze({ full: 1, balanced: 1, light: 1 });
export const SEAT_CARD_DROP_M = 0.55;
/** T-4319: seconds a card takes to settle from its stride into standing, and back. */
export const CARD_STOP_S = 0.3;
/** T-4319: a row's pictures are baked at most this many at a frame: a walking row whole, as before
 *  (Full's nine poses and, since round 6, its seated picture: ten), and a baked run in a second frame,
 *  so no one frame bakes a whole wide row. */
export const CARD_BAKE_CELLS = 80;
/** T-4319: a turn within this of half a turn keeps the way it was turning (no flip back and forth). */
export const REVERSE_DEG = 12;

/**
 * T-4319: the card atlas's layout for a detail. `frames` is the shared body's frame each pose is
 * baked at (idle first, then the walk's, then the run's); `cols` the cells in a row.
 */
export function cardLayout(tier = 'full', { run = false, compact = false, maxTexture = Infinity } = {}) {
  const cell = CARD_CELL[tier] ?? CARD_CELL.full;
  let walk = compact ? 2 : (CARD_WALK[tier] ?? 2), runs = run && !compact ? (CARD_RUN[tier] ?? 0) : 0;
  let seats = compact ? 0 : (CARD_SEAT[tier] ?? 0);
  if ((1 + walk + runs + seats) * CARD_YAWS * cell[0] > maxTexture) { walk = 2; runs = 0; seats = 0; }
  // Two strides are read where they always were (frames 1 and 5), so the phones' pictures are unchanged.
  const origin = walk === 2 ? 1 : 0;
  const frames = [WALK_FRAMES];
  for (let k = 0; k < walk; k++) frames.push((origin + (k * WALK_FRAMES) / walk) % WALK_FRAMES);
  for (let k = 0; k < runs; k++) frames.push(WALK_FRAMES + 1 + (k * RUN_FRAMES) / runs);
  // T-4319: the seated picture, after the rest (`seat` its pose; 0: none). Its body frame is each
  // body's own (crowd-body.js seatFrame), so it is not among `frames`.
  const seat = seats ? frames.length : 0, poses = frames.length + (seat ? 1 : 0);
  return Object.freeze({ tier, walk, run: runs, origin, frames: Object.freeze(frames), seat, poses, cols: poses * CARD_YAWS, cell });
}

/** T-4319: the bytes of a layout's two atlases (the picture and its half-size slot mask), with their mips. */
export function cardAtlasBytes(layout, rows) {
  const [w, h] = layout.cell;
  return Math.round((layout.cols * w * rows * h * 4 + layout.cols * (w >> 1) * rows * (h >> 1) * 4) * 4 / 3);
}

/**
 * T-4319: where a card is among its poses. The span (`start`, `count`) is the walk's or the run's;
 * `u` is the place along it in poses (its fraction the blend to the next), read from the very frame
 * the middle body draws (`frame`, fa + ft), so the card and the body are on the same footfall at
 * their hand-over; `rate` is poses a second, which the shader spends on frames the cards are not
 * written (HALF_RATE_FROM).
 */
export function cardPose(layout, { walking = false, running = false, seated = false, frame = 0, cycle = 0, cyclesPerS = 0 } = {}) {
  const wrap = (x, n) => ((x % n) + n) % n;
  // T-4319: seated, the seated picture alone (where the layout has one).
  if (seated && layout.seat) return { start: layout.seat, count: 1, u: 0, rate: 0 };
  if (running && layout.run) return { start: 1 + layout.walk, count: layout.run, u: wrap(cycle, 1) * layout.run, rate: cyclesPerS * layout.run };
  if (running) return { start: 1, count: layout.walk, u: wrap(cycle, 1) * layout.walk, rate: cyclesPerS * layout.walk };
  if (!walking) return { start: 1, count: layout.walk, u: 0, rate: 0 };
  const u = (wrap(frame - layout.origin, WALK_FRAMES) * layout.walk) / WALK_FRAMES;
  return { start: 1, count: layout.walk, u, rate: cyclesPerS * layout.walk };
}

/**
 * T-4319 (H34): where a person sits, if they do: the height of the seat's reference a body sat up on a
 * seat is placed at (crowd-body.js: its hip joint SEAT_HIP_M over it), or null. A source's seated row
 * gives it (`seat`, its whole figure's standY); a built figure in a held sitting posture (human-life.js
 * POSTURES) sits where its whole figure does: on its seat (`planted: 'seat'`, the ground or its standY,
 * `ground`) or, sat with its feet planted (`bench_feet`), its hip where the posture holds it (the
 * figure's own hip and drop, `life`), so the far body's hip is the whole figure's at the hand-over.
 */
export function seatedAt(p, ground) {
  if (Number.isFinite(p.seatY)) return p.seatY;
  const a = p.actor ?? p.handing, q = a?.posture;
  if (!q || q.motion || q.frame || !(q.w >= 0.5)) return null;
  const def = POSTURES[q.kind];
  if (!def || def.root || !def.planted || def.planted === 'knees') return null;
  if (def.planted === 'seat') return Number.isFinite(ground) ? ground : null;
  if (q.kind !== 'bench_feet' || !Number.isFinite(ground)) return null;
  const hip = a.life?.dims?.hipY, sink = a.life?.sink;
  return ground + (Number.isFinite(hip) && sink > 0 ? hip - sink : 0.52) - SEAT_HIP_M;
}

/**
 * T-4319: the two poses a card shows and the share of the second (as the card shader resolves
 * them, `age` seconds after they were written). `still` (0..1) is how far it has settled into
 * standing: then the nearest stride and the idle.
 */
export function cardPoses(pose, still = 0, age = 0) {
  const n = Math.max(1, pose.count), u = pose.u + pose.rate * age;
  const wrap = (x) => ((x % n) + n) % n;
  if (still > 0) return { a: pose.start + wrap(Math.floor(u + 0.5)), b: 0, t: still };
  const f = Math.floor(u);
  return { a: pose.start + wrap(f), b: pose.start + wrap(f + 1), t: u - f };
}

/**
 * T-4319: a card's heading is crisp facing its baked views and dissolves to the next only within
 * CARD_YAW_BAND of half way between them (a share of a heading's step either side), so a card seen
 * from a steady angle is one picture, and one turning or passed is never a 45° snap.
 */
export const CARD_YAW_BAND = 0.2;
/** T-4319: the two headings a card blends between for an eye at (lx, lz) in its own frame, as the
 *  shader: `t` the place between them, `share` the second's share of pixels. */
export function cardYaws(lx, lz, yaws = CARD_YAWS) {
  const k = Math.atan2(lx, lz) / ((Math.PI * 2) / yaws), k0 = Math.floor(k), t = k - k0;
  const x = Math.max(0, Math.min(1, (t - 0.5 + CARD_YAW_BAND) / (2 * CARD_YAW_BAND)));
  return { a: ((k0 % yaws) + yaws) % yaws, b: (((k0 + 1) % yaws) + yaws) % yaws, t, share: x * x * (3 - 2 * x) };
}

/**
 * T-4319: a turn from `hd` toward `want` (degrees, any range), at most `most` this frame. A turn
 * of about half a circle keeps the way it was already turning (`dir`, -1, 0 or 1), so a way that
 * reverses, with its heading jittering either side of the opposite, never swings the figure one
 * way and back again (the heading flip at the 180° wrap).
 */
export function turnToward(hd, want, most, dir = 0) {
  let d = ((((want - hd) % 360) + 540) % 360) - 180;
  if (dir && Math.abs(d) > 180 - REVERSE_DEG && Math.sign(d) !== dir) d += dir * 360;
  const s = Math.max(-most, Math.min(most, d));
  return { hd: (((hd + s) % 360) + 360) % 360, dir: Math.abs(d) <= most ? 0 : Math.sign(d) };
}
export const RUN_FROM_M_S = 2.4;
/** T-3816: a walker on a one-way loop (a path walked and begun again) dissolves out and in over this, at each end (s). */
export const LOOP_FADE_S = 1.2;
/** T-4322: one of a party further than this (m) from where the rest have their place walks alone. */
export const PARTY_JOIN_M = 12;
/**
 * T-4322 (People H37, round 13: the review saw a pack of walkers on 1871 State Street, two parties
 * of four laid on one stretch of the walk walking through each other as one bunch of eight). One
 * walking alone or a party that comes up behind strangers going the same way on the walk keeps
 * behind them (`keepBehind`): within `lane_m` across of one of them and `ahead_m` before, it walks at
 * their pace, `follow_m` back (less, slower: `slow` of their pace inside it). One laid inside
 * another party at a cut (the first read, a jump, a new hour) steps back there before it is drawn
 * walking. Read to `reach_m` from the eye (the middle tier's far edge); nearer whole figures step round
 * one another as well (human-spacing.js).
 */
export const KEEP_BEHIND = Object.freeze({ lane_m: 0.7, ahead_m: 2.6, follow_m: 1.3, slow: 0.45, same_way: 0.6, reach_m: 110, cell_m: 2.4, settle_s: 0.6 });
/** T-3553: seconds a walker to and fro takes to turn round at an end, at the end of its pause there. */
export const TURN_S = 0.9;
/**
 * T-3553 (the owner, 2026-12-04: "people 30 to 60 m away can still turn sharply in one frame"):
 * a walker drawn here turns at a walk's rate (degrees a second, as humans.js PATH_TURN_DEG_S)
 * and never more than TURN_FRAME_DEG in one frame, where its way bends at a corner or the
 * figure it stands in for turns on a long frame. A person newly drawn, or after a gap, faces
 * their way at once.
 */
export const TURN_DEG_S = 220;
export const TURN_FRAME_DEG = 14;
/** T-3553: a drawn walker's height follows a kerb at most KERB_RISE metres a metre walked (and
 *  KERB_CREEP_M a frame standing); a move of KERB_SNAP_M or more at once is not walked. */
export const KERB_RISE = 1.5;
export const KERB_CREEP_M = 0.01;
export const KERB_SNAP_M = 2;

// The ground cache can span a whole tread. Only on a newly sampled
// drop, locate the lip behind the walker, within half a shoe. A slope
// or an old sample well behind both feet gives no support.
function upperTread(p, h, heightAt) {
  const drop = p.y - h;
  if (!(drop > 0.05 && drop <= 0.25 && p.walk && p.wm > 0)) return null;
  const de = p.ye - p.e, dn = p.yn - p.n, distance = Math.hypot(de, dn);
  if (!(distance > 0 && distance < KERB_SNAP_M)) return null;
  let lo = 0, hi = Math.min(0.55, distance);
  for (let i = 0; i < 4; i++) {
    const m = i ? (lo + hi) / 2 : hi;
    const y = heightAt(p.e + de * m / distance, p.n + dn * m / distance);
    if (Math.abs(y - p.y) < 0.02) hi = m;
    else if (i && Math.abs(y - h) < 0.02) lo = m;
    else return null;
  }
  return { y: p.y, back: (hi + lo) / 2 };
}

function heelLift(heels, f, mix, side, back, rise) {
  const a = heels[f * 2 + side], b = heels[((f + 1) % WALK_FRAMES) * 2 + side];
  if (!Number.isFinite(a + b)) return 0;
  const z = a + (b - a) * mix;
  // Let go over the heel roll, not in a single frame at the edge.
  const t = Math.min(1, Math.max(0, (z + back - 0.025) / 0.15));
  return rise * (1 - t * t * (3 - 2 * t));
}
/**
 * T-3553 (the owner, 2026-11-29, the Great Fire: "mid distance people materializing out of thin
 * air"; at the fire's edge: "watch people materialize and fade in and out in front of me ... they
 * should not disappear or fade in and out to nothing"). A walker on a loop keeps the lap they are
 * on: a new stretch the source gives them (the fire moved on) is taken at its end; one the source
 * no longer lists walks their lap out and is gone at its end; one newly listed starts at its start.
 * A source whose stretches end in a building's face (`ends_m`: the length of each end inside it)
 * has them dissolve in and out there, in the building, never in the open street. Only at a cut, or
 * a jump of the source's clock (`minute`) of more than ROUTE_CUT_MIN, is everyone simply placed.
 */
export const ROUTE_CUT_MIN = 5;
/** T-3553: a clock running fast (time-nav.js's 900 to the second is 15 min) is no jump: this many minutes a second (min/s). */
export const ROUTE_RUN_MIN_S = 16;
/** T-4109: a body's half-width kept off a team; how fast (m/s) and how far (m) one steps out of a
 *  moving team's way, and how fast the step is let go again once it has passed. */
const ASIDE_BODY_M = 0.3, ASIDE_M_S = 1.8, ASIDE_MAX_M = 3.5, ASIDE_RELAX_M_S = 0.4;
/** T-4141: how far ahead of a far walker (m) a step is looked at for a train going by (setSolid). */
export const SOLID_AHEAD_M = 0.6;
/**
 * T-3816: what a far person carries, drawn as one instanced piece a kind (one draw each, for
 * everyone carrying it), placed on them from their place and heading: a bundle on the right
 * shoulder, a feather bed rolled across the back, a trunk dragged on its cord behind. Sizes are
 * metres ([width across, height, depth along]); `at` is [right, up, ahead] from their feet, the
 * height a share of theirs. Drawn out to LOAD_FAR_M, and on past it while they still show (loadReach).
 */
export const LOADS = Object.freeze({
  // T-3553: colours are sRGB (as a picture's); a bundle is the calico the same walker carries as
  // a whole figure near (stage-props.js GOODS.bundle), never the near-white a linear reading made it.
  bundle: Object.freeze({ size: Object.freeze([0.48, 0.34, 0.42]), at: Object.freeze([0.2, 0.86, -0.02]), colours: Object.freeze([[0.541, 0.353, 0.282]]) }),
  bed: Object.freeze({ size: Object.freeze([0.95, 0.36, 0.36]), at: Object.freeze([0, 0.83, -0.24]), colours: Object.freeze([[0.78, 0.74, 0.66], [0.6, 0.52, 0.44], [0.66, 0.56, 0.5]]) }),
  trunk: Object.freeze({ size: Object.freeze([0.5, 0.42, 0.8]), at: Object.freeze([0.15, 0, -1.3]), colours: Object.freeze([[0.3, 0.2, 0.13], [0.22, 0.16, 0.12], [0.42, 0.3, 0.18]]) }),
  // T-4172 (L9): the river front's and the drays' hauls, as the hand carries them near (human-tasks.js
  // haul): a sack on the right shoulder, a keg hugged before the chest, a case carried before them,
  // a load of boards on the shoulder along the way they go, an armful of wood before them.
  sack: Object.freeze({ size: Object.freeze([0.36, 0.3, 0.62]), at: Object.freeze([0.16, 0.84, 0]), colours: Object.freeze([[0.72, 0.64, 0.5], [0.66, 0.58, 0.44], [0.78, 0.72, 0.6]]) }),
  keg: Object.freeze({ size: Object.freeze([0.4, 0.52, 0.4]), at: Object.freeze([0, 0.5, 0.3]), colours: Object.freeze([[0.45, 0.32, 0.19], [0.52, 0.38, 0.22], [0.4, 0.29, 0.18]]) }),
  crate: Object.freeze({ size: Object.freeze([0.5, 0.36, 0.38]), at: Object.freeze([0, 0.5, 0.3]), colours: Object.freeze([[0.6, 0.5, 0.36], [0.55, 0.45, 0.32], [0.66, 0.56, 0.4]]) }),
  boards: Object.freeze({ size: Object.freeze([0.24, 0.1, 3.6]), at: Object.freeze([0.16, 0.86, 0.3]), colours: Object.freeze([[0.7, 0.58, 0.42], [0.64, 0.52, 0.36]]) }),
  armful: Object.freeze({ size: Object.freeze([0.46, 0.26, 0.3]), at: Object.freeze([0, 0.54, 0.28]), colours: Object.freeze([[0.46, 0.36, 0.26], [0.4, 0.32, 0.24]]) }),
});
export const LOAD_FAR_M = 260;
/**
 * T-4319 (H34, round 7: "loads drawn only to 260 m", while the cards they ride on go out to FAR): a
 * load is drawn past LOAD_FAR_M for as long as its longest side still covers LOAD_MIN_PX of the
 * screen, out to the far tier's edge, so a far walker's bundle, bed or boards never drop off them at
 * a fixed distance while they are plainly there. `pxPerM` is a metre's height in pixels one metre from
 * the eye (the drawing buffer's height over 2 tan(fov/2)). A load under a pixel and a half is a speck
 * no eye follows, so dropping it there is no pop.
 */
export const LOAD_MIN_PX = 1.5;
export function loadReach(kind, pxPerM, tier = 'full') {
  const spec = LOADS[kind];
  if (!spec) return 0;
  const longest = Math.max(...spec.size), seen = Number.isFinite(pxPerM) && pxPerM > 0 ? (longest * pxPerM) / LOAD_MIN_PX : 0;
  return Math.min(FAR[tier] ?? FAR.full, Math.max(LOAD_FAR_M, seen));
}
/** Within this (m), at Full and Balanced, a load is drawn by its kind's finer piece (loadGeometry 'fine'). */
export const LOAD_NEAR_M = 40;
/** A keg's bellied staves, `w` across the belly, `h` high, foot at the origin. The near one has its
 *  two heads (the far one is open, as it always was: its top is not seen from 40 m and more). */
function kegGeometry(w, h, fine) {
  const staves = new THREE.LatheGeometry([[0.16, 0], [0.19, 0.08], [0.2, 0.26], [0.19, 0.44], [0.16, 0.52]].map(([r, y]) => new THREE.Vector2(r * w / 0.4, y * h / 0.52)), fine ? 16 : 8);
  if (!fine) return staves;
  // 16 sides each, so the heads' rims meet the staves' corners exactly (a quarter turn is 4 sides).
  const head = (y, up) => new THREE.CircleGeometry(0.16 * w / 0.4, 16).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0);
  const parts = [staves, head(0, false), head(h, true)].map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const all = new Float32Array(parts.reduce((n, g) => n + g.getAttribute(name).array.length, 0));
    let o = 0;
    for (const g of parts) { all.set(g.getAttribute(name).array, o); o += g.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  return out;
}
/**
 * One load's shape (LOADS[kind].size), its foot at the origin: `detail` 'coarse' the far crowd's
 * (and Light's), 'fine' the near one's. The 1871 smooth sweep (2026-12-20, the owner: "anything
 * that's supposed to be rounded and is faceted blocky"): the same shapes, with more sides where a
 * close eye sees the outline: the rolled bed 7 -> 16, the keg 8 -> 16 (and its heads, which the
 * eye looks down onto near), the sack's round 6 -> 12 (its
 * ends 2 -> 4 rings), the bundle's ball divided three times, not once (its bounds unchanged: the
 * whole figure's ball, stage-props.js, is the same), the trunk's lid 8 -> 16. Normals smooth.
 */
export function loadGeometry(kind, detail = 'coarse') {
  const spec = LOADS[kind];
  if (!spec) return null;
  const fine = detail === 'fine';
  const [w, h, d] = spec.size;
  // T-3553 (the owner, 2026-12-05: "a plain white square floating behind his head"): a bundle is
  // a tied cloth, round, not a box; a box stays the trunk's.
  return kind === 'bed'
    ? new THREE.CylinderGeometry(h / 2, h / 2, w, fine ? 16 : 7, 1).rotateZ(Math.PI / 2).translate(0, h / 2, 0)
    // a keg is a barrel stood up, bellied (never a box: the owner's "cube cargo", 2026-12-06)
    : kind === 'keg' ? kegGeometry(w, h, fine)
    // a sack: a stuffed cloth, round-ended, lying along the shoulder
    : kind === 'sack' ? new THREE.CapsuleGeometry(w / 2, d - w, fine ? 4 : 2, fine ? 12 : 6).rotateX(Math.PI / 2).scale(1, h / w, 1).translate(0, h / 2, 0)
    // The close bundle's calico ball, measured from the shoulder (stage-props.js GOODS.bundle).
    : kind === 'bundle' ? new THREE.IcosahedronGeometry(0.5, fine ? 3 : 1).scale(w, h, d).translate(0, 0.12, -0.16)
      : kind === 'trunk' ? trunkGeometry(w, h, d, fine ? 16 : 8)
        : new THREE.BoxGeometry(w, h, d, 1, 1, 1).translate(0, h / 2, 0);
}
/** How often the people out of doors are read again (s), and how far the eye may move first. */
export const READ_S = 2.5;
export const READ_MOVE_M = 25;
/** How often who is in which tier is sorted again (s), and how far the eye may move first (m). */
export const SORT_S = 0.4;
/** T-3816: from this many people in the tiers, cards and loads are written every other frame. */
export const HALF_RATE_FROM = 600;
export const SORT_MOVE_M = 4;
/** How far a person may go before their ground is read again (m): a middle body, a card. */
export const GROUND_MID_M = 0.6;
export const GROUND_CARD_M = 3;
/** T-4315 (People H30): a rise read ahead smaller than this is level ground (m), as humans.js STEP_FLAT_M. */
export const GROUND_AHEAD_FLAT_M = 0.03;
/**
 * T-4315 (People H30; T-3553 P4, PR 2670's leftover: "a walker at a plank walk's edge can sink its
 * feet into the edge for a frame or two before rising"). The ground a walker read every `span`
 * metres stands on: here, or where the walk is going `span` on, if that is higher. Read only
 * here, the eased height (KERB_RISE) began to rise only once the walker was past the edge; read
 * ahead too, it is up by the edge, as humans.js stepGround takes a kerb, and never below it.
 * (fromE, fromN) is where the last reading was: the walk's direction since.
 */
export function groundReadAhead(heightAt, e, n, fromE, fromN, span) {
  const h = heightAt(e, n);
  if (!Number.isFinite(h) || !Number.isFinite(fromE) || !Number.isFinite(fromN)) return h;
  const de = e - fromE, dn = n - fromN, m = Math.hypot(de, dn);
  if (!(m > 1e-3)) return h;
  const ahead = heightAt(e + (de / m) * span, n + (dn / m) * span);
  return Number.isFinite(ahead) && ahead - h > GROUND_AHEAD_FLAT_M ? ahead : h;
}
/**
 * T-3553 (the owner, 2026-11-29, the flowers jaunt at 1801 Prairie: people "disappearing and
 * reappearing ... pixely apparitions and sometimes people just appear. if they are from the
 * house they should walk out the front door or from the rear door and around the house instead
 * of just appearing on scene"). IN AND OUT BY THE DOOR. Someone whose hour takes them out of
 * doors while the visitor looks on is drawn from their own door (`days.doorFor`), down its step
 * and on to where their hour stands them (`lead`); one whose hour takes them in walks to it and
 * is gone in its doorway (`going`). A figure let go out of doors is drawn on from where it stood
 * (`days.lastOut`), at once. Only at a cut (the first read, a jump of more than CUT_M, a new hour
 * or date) is everyone simply where their hour has them; and within EDGE_M of the far edge, or
 * with their door more than DOOR_WALK_M off, they come and go there by the far fade, as before.
 */
export const CUT_M = 40;
/**
 * T-4321 (People H36: "no figure disappears while unobscured ... walks through a closed door"):
 * where their door opens (`days.doorFor(...).opens`: a plain door's or a bare wall's doorway, or a
 * hung leaf on level ground, house-doors.js; doorWayOf), one going in walks through it and is gone behind it, and one coming out
 * is drawn behind it and walks out once it stands open: never dissolved on the doorstep. The door
 * is held from DOOR_OPEN_AHEAD_M before the stop in front of it (going in) and let go
 * DOOR_SHUT_PAST_M past its leaf (coming out), as human-days.js PASSAGE has a figure's.
 */
export const DOOR_OPEN_AHEAD_M = 2.2;
export const DOOR_SHUT_PAST_M = 1.3;
/** T-4321: a hung door's way within this of the ground is level (m); one up its steps is walked
 *  too since #3214's leftover, at the way's own heights (doorWayFor). */
export const DOOR_LEVEL_M = 0.15;
/**
 * T-4321: a door's way for the crowd to walk through ({ opens, pts, stop, leafAt }: outside to in,
 * each point's height as the way gives it (null on open ground: `heightAt`'s), the stop before its
 * leaf and the leaf's own point), where `pass` (days.doorFor(...).opens) is a doorway (a plain door's
 * or a bare wall's) or a hung door: on level ground (1812's) or up its steps (1904's stoops and
 * stairs, #3214's leftover: they were dissolved on the landing, at the ground's height). Up steps,
 * one walking it stands where the way stands them (`along`), as HumanActor's standY does: between two
 * points with heights at the height eased between them, else on the ground. Null for a door with no
 * such way.
 */
export function doorWayFor(pass) {
  if (!pass || typeof pass.way !== 'function' || typeof pass.hold !== 'function' || typeof pass.isOpen !== 'function') return null;
  const w = pass.way();
  if (!w || w.length < 3 || !Number.isInteger(w.door) || w.door + 1 >= w.length) return null;
  const pts = w.map((q) => ({ e: q.e, n: q.n, y: Number.isFinite(q.y) ? q.y : null }));
  if (!pts.every((q) => Number.isFinite(q.e) && Number.isFinite(q.n))) return null;
  return { opens: pass, pts, stop: w.door, leafAt: w.door + 1 };
}
/** T-3553: a change of the hour of more than this between reads is a cut too (h): a clock set, not one running. */
export const CUT_H = 0.25;
export const EDGE_M = 30;
/** T-3553: this much room about one is still in the visitor's sight (their shadow, a step, a small turn; m). */
export const SIGHT_PAD_M = 3;
export const DOOR_WALK_M = 90;

const DEFAULT_SKIN = [1, 1, 1];
const DEFAULT_HAIR = HAIR_COLOURS.mid_brown ?? [0.062, 0.036, 0.02];

/** FNV-1a into a 0-1 number: the same shade for the same person on every load. */
export function hash01(key) {
  let h = 2166136261 >>> 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Where a person `d` metres off is headed: `v` 1 drawn by this layer at all, 0 not; `t` 0 the
 * middle body, 1 the card. `was` is what they were headed for last time ({v, t}), held across a
 * boundary by HYST_M. `built`: a figure humans.js draws itself out to `drawM`; it is a card only
 * past that. Pure, so tools/test_crowd.mjs walks every boundary.
 */
export function tierTargets(d, tier = 'full', { built = false, drawM = 140, was = null, held = false, reach = 0 } = {}) {
  const [m0, m1] = MID[tier] ?? MID.full, f1 = FAR[tier] ?? FAR.full;
  if (!(d >= 0)) return { v: 0, t: was?.t ?? 0 };
  if (built) return { v: d > drawM && d < f1 ? 1 : 0, t: 1 };
  // T-3553 (owner, 2026-11-23, on a jaunt: people "looked terrible relatively close up"): one a
  // jaunt holds out of the scene (T-3495) is held out of it here too, inside the near edge,
  // as their whole figure is; the coarse middle body is never drawn up close in its place.
  // Not built: drawn however near, never dissolved for the visitor coming up to them. Inside
  // the middle tier's near edge (m0) they are handed over to a whole figure (`handOver`) and
  // drawn here only until that figure stands.
  const shownNow = was?.v > 0, farNow = was?.t > 0;
  const v = d < (shownNow ? f1 + HYST_M : f1) && !(held && d < (shownNow ? m0 - HYST_M : m0)) ? 1 : 0;
  const t = d > m1 + reach + (farNow ? -HYST_M : HYST_M) ? 1 : 0;
  return { v, t };
}

/** The weights the shaders draw at, from the eased `v` and `t`: complementary, never both whole. */
/** T-3553: a built figure humans.js is drawing now (in its range, its body made). */
export const figureDrawn = (a) => !!a?.inRange && !!a.body;

export function tierWeights(v, t) { return { mid: v * (1 - t), far: v * t }; }

/**
 * The dither threshold shared by both tiers' shaders (complementary fades: whatever the function,
 * the body is drawn where it is under the weight and the card where it is over it).
 * T-4614 (the owner's walkthrough audit, 2026-12-24: "people fade in as checkerboard ghost figures
 * at mid-distance"): this was a 4x4 ordered matrix, which at half weight IS a checkerboard, two
 * pixels to the square, and read as one on a figure a hundred pixels tall. Interleaved gradient
 * noise was tried in its place and is no better here: its neighbours across alternate high and
 * low, so at half weight it is a one-pixel check again. It is a plain hash of the pixel now
 * (Hoskins, "Hash without Sine", 2014, MIT), which has no cell and no line in it, and it is dealt
 * afresh every frame the crowd moves (`uCrowdGrain`, CROWD_GRAIN), so over a fade's half second
 * the eye sums the frames to a figure seen through, not a figure made of dots. Held still (the
 * clock stopped) the grain stays as it is, so a paused picture does not shimmer.
 * `crowdGrainAt` is the same law in JS, for the tests.
 */
export const CROWD_GRAIN = { value: 0 };
export const CROWD_GRAIN_STEPS = 64;
/** The distant teams' cards fade by distance, not in time: their grain stays as it is. */
const STILL_GRAIN = { value: 0 };
export const DITHER_GLSL = /* glsl */`
uniform float uCrowdGrain;
float crowdDither(vec2 p) {
  vec3 q = fract(vec3(floor(p).xyx + uCrowdGrain * vec3(47.0, 17.0, 47.0)) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}`;
/** DITHER_GLSL's threshold for pixel (x, y) at grain `g`, in [0, 1). */
export function crowdGrainAt(x, y, g = 0) {
  const fr = (v) => v - Math.floor(v);
  let qx = fr((Math.floor(x) + g * 47) * 0.1031), qy = fr((Math.floor(y) + g * 17) * 0.1031), qz = qx;
  const d = qx * (qy + 33.33) + qy * (qz + 33.33) + qz * (qx + 33.33);
  qx += d; qy += d; qz += d;
  return fr((qx + qy) * qz);
}

/**
 * The bound target's first `width` pixels into a pack buffer, and a fence after them. Not three's
 * readRenderTargetPixelsAsync: that keeps its pack buffer bound while it waits, and a tap's pick
 * (gpu-pick.js) reading into page memory in that time reads nothing, so an aimed Space found no
 * building. The buffer is unbound before this returns, as gpu-pick's own later read does.
 * @returns {Promise<boolean>} whether `px` was filled
 */
function readLater(gl, width, px) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, px.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const since = performance.now();
  return new Promise((resolve) => {
    const done = (ok) => { gl.deleteSync(fence); gl.deleteBuffer(buffer); resolve(ok); };
    const probe = () => {
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED && performance.now() - since < 30000) { setTimeout(probe, 8); return; }
      if (state !== gl.ALREADY_SIGNALED && state !== gl.CONDITION_SATISFIED) { done(false); return; }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      done(true);
    };
    setTimeout(probe, 8);
  });
}

/**
 * Average linear colour of each textured material's picture, on the GPU (a compressed picture
 * cannot be read back otherwise): one pixel each, sampled over a grid at a coarse mip, weighted
 * by alpha. Returns Map(texture -> [r, g, b]).
 */
async function measureTextures(renderer, textures) {
  const out = new Map();
  if (!renderer || !textures.size) return out;
  const list = [...textures];
  // One pixel a texture, in one row, read back without waiting on the frame (a fence:
  // readLater, above), so a dress joining the crowd never stalls the frame.
  const rt = new THREE.WebGLRenderTarget(list.length, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
  const { material, scene, cam } = measuringStage(renderer);
  const px = new Uint8Array(4 * list.length);
  try {
    const t0 = performance.now();
    const prev = renderer.getRenderTarget();
    rt.scissorTest = true;
    list.forEach((tex, i) => {
      material.uniforms.map.value = tex;
      rt.viewport.set(i, 0, 1, 1); rt.scissor.set(i, 0, 1, 1);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    });
    material.uniforms.map.value = null;
    const gl = renderer.getContext?.();
    const later = gl && typeof gl.fenceSync === 'function' ? readLater(gl, list.length, px) : null;
    if (!later) renderer.readRenderTargetPixels(rt, 0, 0, list.length, 1, px);
    renderer.setRenderTarget(prev);
    out.ms = performance.now() - t0;
    if (!later || await later) list.forEach((tex, i) => out.set(tex, [0, 1, 2].map((k) => (px[i * 4 + k] / 255) ** 2)));
  } catch { /* unmeasured: the material's colour alone */ }
  rt.dispose();
  return out;
}

/**
 * The measuring pass's material, quad and camera, made once per renderer and kept (T-3643).
 * Made and disposed per dress, as it was, three released its program with the material and
 * the next dress compiled the same shader again: a blocking compile each time a dress joined
 * the crowd. Kept, the program is compiled once; what it draws is unchanged.
 */
const MEASURING = new WeakMap();
function measuringStage(renderer) {
  let stage = MEASURING.get(renderer);
  if (stage) return stage;
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      void main() {
        vec3 sum = vec3(0.0); float w = 0.0;
        for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) {
          vec4 c = textureLod(map, (vec2(x, y) + 0.5) / 16.0, 3.0);
          sum += c.rgb * c.a; w += c.a;
        }
        vec3 avg = w > 0.0 ? sum / w : vec3(0.0);
        gl_FragColor = vec4(sqrt(clamp(avg, 0.0, 1.0)), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  stage = { material, scene, cam };
  MEASURING.set(renderer, stage);
  return stage;
}

// Warm the sampler on its actual target type while the town is loading.
// A first draw can synchronously query program diagnostics even after a
// successful compileAsync. Never read this dummy pixel back to the page.
function warmMeasurement(renderer) {
  if (!renderer?.isWebGLRenderer || MEASURING.has(renderer)) return;
  const { material, scene, cam } = measuringStage(renderer);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace?.(), mip = renderer.getActiveMipmapLevel?.();
  try {
    tex.needsUpdate = true;
    material.uniforms.map.value = tex;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
  } catch { /* An unavailable sampler can still be tried on the first real texture. */ }
  finally {
    material.uniforms.map.value = null;
    renderer.setRenderTarget(previous, face, mip);
    target.dispose();
    tex.dispose();
  }
}

/** fabric.js's mean cover of each pattern (its far fade), so a crowd figure is the cloth's mean. */
const PATTERN_MEAN = Object.freeze({ stripe: 0.5, check: 0.5, dot: 0.13, sprig: 0.16, damask: 0.3, plaid: 0.45, pinstripe: 0.12, herringbone: 0.5, windowpane: 0.28 });
const rgbOk = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);

/**
 * T-3553: THE SAME CLOTHES AT EVERY DISTANCE. The owner, 2026-11-19, walking toward people in
 * 1904: "it seems like they change their clothing, like womens dresses from far away are black
 * and when close they change to dresses in different color". The shared body is the asset as
 * drawn (the 1904 lady's suit and the maid's dress are black cloth), and a person's own dress
 * (their record's `colours` or a finery `ground`, by material name, for the season, with a
 * pattern's mean cover as fabric.js fades it far off) was laid on only by the whole figure
 * (human-looks.js dressCloth). This is that same record read for the shared body's slots, so
 * the middle body and the card wear what the figure will: a slot's own colour (rgb, flag 1), or
 * the body's (flag 0). A piece not worn today
 * (`hide`) is drawn as what it covers (the layer folded under it most: another garment, or skin
 * by their complexion, or their hair), or, for a hat put by for one of their own (`hat`), that
 * hat's colour. T-4317: a thing carried in the hand and set down today (a `carried` slot hidden:
 * the market basket) covers nothing, so it is not drawn at all (flag 2: the middle body leaves
 * its points out, as the whole figure hides its mesh). Pure: tools/test_crowd.mjs reads it.
 * @returns {Float32Array|null} CROWD_SLOTS x [r, g, b, flag], linear; null where nothing is theirs
 */
export function dressSlots(body, record, { season = 'summer', skin = DEFAULT_SKIN, hair = DEFAULT_HAIR } = {}) {
  const slots = body?.slots;
  if (!slots?.length || !record || typeof record !== 'object') return null;
  const dress = dressInSeason(record, season) ?? record;
  const colours = dress.colours ?? {}, finery = dress.finery ?? {};
  const hide = (dress.hide ?? []).map((h) => String(h).replace(/[^a-z0-9_]/gi, '')).filter(Boolean);
  const hidden = hide.length ? new RegExp(`(^|_)(${hide.join('|')})(_lod\\d+)?$`) : null;
  const hat = rgbOk(dress.hat?.rgb) ? dress.hat.rgb : null;
  const byName = new Map(slots.map((sl, i) => [sl.material, i]));
  const out = new Float32Array(CROWD_SLOTS * 4);
  let any = false;
  // The cloth's colour as the whole figure draws it from afar: its ground (or colour) with its
  // figure's mean cover (fabric.js fades a pattern to that mean before it can alias).
  const own = (sl) => {
    const fin = finery[sl.material];
    const rgb = rgbOk(fin?.ground) ? fin.ground : rgbOk(colours[sl.material]) ? colours[sl.material] : null;
    const pat = fin?.pattern;
    const m = PATTERN_MEAN[pat?.kind];
    if (!rgb || !m || !rgbOk(pat.rgb)) return rgb;
    const k = m * (Number.isFinite(pat.contrast) ? Math.min(1, Math.max(0, pat.contrast)) : 1);
    return rgb.map((x, i) => x + (pat.rgb[i] - x) * k);
  };
  const resolve = (i, depth) => {
    const sl = slots[i];
    const off = hidden && sl.meshes.length > 0 && sl.meshes.every((m) => hidden.test(m));
    if (!off) return own(sl);
    if (hat && /hat/.test(sl.material)) return hat;
    if (depth > 3 || !sl.under) return null;
    if (sl.under === '#skin') return (body.skinBase ?? [1, 1, 1]).map((x, k) => x * (skin[k] ?? 1));
    if (sl.under === '#hair') return hair;
    const j = byName.get(sl.under);
    if (j == null) return null;
    return resolve(j, depth + 1) ?? slots[j].base;
  };
  slots.forEach((sl, i) => {
    if (i >= CROWD_SLOTS) return;
    if (sl.carried && hidden && sl.meshes.length > 0 && sl.meshes.every((m) => hidden.test(m))) {
      const b = sl.base ?? [0, 0, 0];
      out.set([b[0], b[1], b[2], 2], i * 4);
      any = true;
      return;
    }
    const rgb = resolve(i, 0);
    if (!rgb) return;
    out.set([rgb[0], rgb[1], rgb[2], 1], i * 4);
    any = true;
  });
  return any ? out : null;
}

/** The vertex half of the animation texture, for any lit or unlit material. */
function vatVertex(shader, body, { instanced = true } = {}) {
  shader.uniforms.uVat = { value: body.vat };
  shader.uniforms.uVatW = { value: body.vat.image.width };
  shader.uniforms.uReps = { value: body.reps };
  shader.uniforms.uFrame = shader.uniforms.uFrame ?? { value: WALK_FRAMES };
  // T-4319: the body's seated frame (after the run), held as the idle is; none: never reached.
  shader.uniforms.uSeatF = { value: body.seatFrame >= 0 ? body.seatFrame : 1e4 };
  if (!instanced) shader.uniforms.uGone = shader.uniforms.uGone ?? { value: new THREE.Vector4(-1, -1, -1, -1) };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
uniform highp sampler2D uVat; uniform float uVatW; uniform float uReps; uniform float uFrame; uniform float uSeatF;
attribute float aRegion; attribute float aLift;
${instanced ? 'attribute vec4 iA; attribute vec4 iSkin; attribute vec3 iHair; attribute vec2 iStep; uniform highp sampler2D uDress; varying float vCrowdGone; varying float vCrowdCloth;'
    : 'attribute vec4 aMask; varying vec4 vCrowdMask; uniform vec4 uGone; varying float vCrowdGone;'}
varying float vCrowdFade;
vec3 crowdVat(float f) {
  float k = f * uReps + float(gl_VertexID);
  return texelFetch(uVat, ivec2(int(mod(k, uVatW)), int(floor(k / uVatW))), 0).xyz;
}`)
    .replace('#include <begin_vertex>', instanced
      // iA: the walk's frame, the instance's row (its own dress), the blend to the next frame,
      // the fade. The next frame is the one after, round the walk; the idle (WALK_FRAMES) holds;
      // a run's (T-3816, after the idle) is the one after round the run.
      ? `float crowdNext = iA.x > uSeatF - 0.5 ? iA.x : iA.x < ${WALK_FRAMES - 0.5} ? mod(iA.x + 1.0, ${WALK_FRAMES}.0)
  : (iA.x < ${WALK_FRAMES + 0.5} ? iA.x : ${WALK_FRAMES + 1}.0 + mod(iA.x - ${WALK_FRAMES}.0, ${RUN_FRAMES}.0));
vec3 transformed = mix(crowdVat(iA.x), crowdVat(crowdNext), iA.z) + normal * aLift;
// Keep each shoe together. Blend the knee into the original pose below the hip.
float shoeLift = mix(iStep.x, iStep.y, smoothstep(-0.015, 0.015, position.x));
transformed.y += shoeLift * (1.0 - smoothstep(0.18, 0.72, position.y));
vCrowdFade = iA.w;`
      : 'vec3 transformed = crowdVat(uFrame) + normal * aLift; vCrowdFade = 1.0; vCrowdMask = aMask;')
    .replace('#include <color_vertex>', `#include <color_vertex>
float crowdRegion = mod(aRegion, 4.0), crowdSlot = floor(aRegion / 4.0 + 0.01) - 1.0;
${instanced ? `vColor.rgb = crowdRegion > 1.5 ? iHair : (crowdRegion > 0.5 ? vColor.rgb * iSkin.rgb : vColor.rgb * iSkin.w);
vCrowdGone = 0.0;
vCrowdCloth = 0.0;
if (crowdSlot > -0.5) { vec4 own = texelFetch(uDress, ivec2(int(crowdSlot + 0.5), int(iA.y + 0.5)), 0); if (own.a > 0.5) vColor.rgb = own.rgb; if (own.a > 1.5) vCrowdGone = 1.0;
  if (crowdRegion < 0.5 && own.a > 1.1 && own.a < 1.5) vCrowdCloth = 1.0; }`
    : `if (crowdRegion > 1.5) vColor.rgb = vec3(${DEFAULT_HAIR.map((x) => x.toFixed(4)).join(', ')});
vec4 crowdOff = abs(uGone - vec4(crowdSlot));
vCrowdGone = crowdSlot > -0.5 && min(min(crowdOff.x, crowdOff.y), min(crowdOff.z, crowdOff.w)) < 0.5 ? 1.0 : 0.0;`}`);
}

/**
 * T-3816: THE FIRE'S LIGHT ON THE CROWD. On the fire night the streets are lit by the burning
 * district (the sky's glow over it, city-fire.js), not by the lamps alone: each tier's people
 * and what they carry take that light on their own colours (an emitted share of the diffuse
 * colour, `uCrowdGlow`), so they read as a lit crowd against the dark streets. Black (nothing
 * added) whenever the fire is out. Shared by every crowd material and the distant teams' cards.
 * The 2026-12-05 playtest at the Court House found the people "flat" in the firelight, so it
 * has a way (`CROWD_GLOW_DIR`): the side turned to the fire takes more of it, the far side less.
 *
 * T-4323 (People H38): the uniforms and the chunk live in figure-glow.js, which humans.js adds
 * to every street figure too, so a walker handed to a whole figure (crowd-walkers.js) keeps the
 * same glow. Re-exported here as before.
 */
export { CROWD_GLOW, CROWD_GLOW_DIR };
function glowFragment(shader) {
  fireGlowShader(shader);
  // T-4030: and the lamps', the lit windows' and the burning buildings' own light where each
  // person stands, from the side it comes from (figure-light.js; nothing by day).
  figureLightShader(shader);
}

function crowdFragment(shader, mode) {
  shader.uniforms.uCrowdGrain = CROWD_GRAIN;
  // mode 'mid': keep where the dither is below the fade; 'card': where it is at or above 1 - fade.
  // T-4317: the middle body leaves out a piece set down today (vCrowdGone, dressSlots flag 2).
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vCrowdFade;${mode === 'card' ? '' : '\nvarying float vCrowdGone;'}\n${DITHER_GLSL}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
${mode === 'card' ? 'if (crowdDither(gl_FragCoord.xy) < 1.0 - vCrowdFade) discard;' : 'if (vCrowdGone > 0.5 || crowdDither(gl_FragCoord.xy) >= vCrowdFade) discard;'}`);
}

/**
 * A dragged trunk as a trunk (the 2026-12-05 playtest at the Court House: "plain glowing orange
 * boxes"): its body, a domed lid and two darker straps round it, `w` across, `h` high to the lid's
 * crown, `d` long, its foot at the origin. Vertex colours are shares of the instance's colour.
 * One geometry for every trunk carried, the same one draw.
 */
function trunkGeometry(w, h, d, lidSides = 8) {
  const bodyH = h * 0.72, lidH = h - bodyH, r = w / 2;
  const coloured = (g, k) => {
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3).fill(k);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const parts = [
    coloured(new THREE.BoxGeometry(w, bodyH, d).translate(0, bodyH / 2, 0), 1),
    coloured(new THREE.CylinderGeometry(r, r, d, lidSides, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, lidH / r, 1).translate(0, bodyH, 0), 1.08),
    ...[-0.3, 0.3].map((z) => coloured(new THREE.BoxGeometry(w + 0.02, bodyH + 0.01, 0.05).translate(0, (bodyH + 0.01) / 2, z * d), 0.42)),
  ];
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = parts.map((g) => g.getAttribute(name).array), size = parts[0].getAttribute(name).itemSize;
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let o = 0;
    for (const a of arrays) { all.set(a, o); o += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  for (const g of parts) g.dispose();
  return out;
}

/**
 * T-4328 (People H43): a person's cloth in the middle tier is coloured by their own weather (its
 * slot colours, garment-weather.js crowdSlotColours), as their whole figure's garments are, so the
 * town's one wet (rain-wet.js) is not laid over it a second time: it still wets their skin, their
 * hair and any cloth past the body's slots, as it wets the whole figure's.
 */
function midWet(shader) {
  // A slot the person's weather coloured is flagged 1.25 in its row (crowdSlotColours); only those.
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vCrowdCloth;')
    .replace('#include <chi_wet_fragment>', 'if ( vCrowdCloth < 0.5 ) {\n#include <chi_wet_fragment>\n}');
}

/** The middle tier's material for one shared body. */
function midMaterial(body, dress) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  m.name = 'crowd_mid';
  m.onBeforeCompile = (shader) => { shader.uniforms.uDress = { value: dress }; vatVertex(shader, body); crowdFragment(shader, 'mid'); midWet(shader); glowFragment(shader); };
  m.customProgramCacheKey = () => 'crowd-mid-v7|figure-light-v1';
  return m;
}

/**
 * The bake's unlit material: the body as its colours, posed at uFrame. T-4317: the slots in
 * `uGone` (a carried piece a dress sets down: dressSlots flag 2) are left out of the picture and
 * its mask, for the card row of the people who leave them out (crowd.js `cutRow`).
 */
function bakeMaterial(body) {
  const uFrame = { value: WALK_FRAMES }, uMaskPass = { value: 0 };
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFrame = uFrame; shader.uniforms.uMaskPass = uMaskPass;
    vatVertex(shader, body, { instanced: false });
    // The mask pass (T-3553): which of the card's slots each pixel is, one channel a slot.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMaskPass; varying vec4 vCrowdMask; varying float vCrowdGone;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCrowdGone > 0.5) discard;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uMaskPass > 0.5) gl_FragColor = vCrowdMask;');
  };
  m.customProgramCacheKey = () => 'crowd-bake-v4';
  m.userData.uFrame = uFrame;
  m.userData.uMaskPass = uMaskPass;
  return m;
}

/**
 * The far tier's card material: a billboard turned about the vertical, its picture the one of
 * `yaws` baked headings the eye sees it from. Instanced by `iPos` (x, y, z, yaw) and `iCell`
 * (scale, first cell, fade, shade). Shared with the distant teams (traffic-cards.js).
 */
export function cardMaterial(atlas, cols, rows, yaws = CARD_YAWS, { mask = null, poses = false, grain = STILL_GRAIN } = {}) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide });
  m.name = 'crowd_card';
  // T-4319: seconds since the cards were last written (a half-rate frame draws them where they got to).
  const uAge = { value: 0 };
  m.userData.uAge = uAge;
  // T-4319 (`poses`): instanced also by `iPose` (place along the span in poses, the span's first pose
  // and its count, the settle into standing) and `iMove` (east and north metres a second in the
  // world's x and z, poses a second). Each pixel takes one of the two nearest headings and one of
  // the two poses by its share, so a card dissolves between neighbours instead of snapping.
  const Y = `${yaws}.0`;
  const posed = poses ? `
  float yk = atan(lx, lz) / (6.2831853 / ${Y});
  float y0 = floor(yk);
  float k0 = mod(y0 + ${Y}, ${Y}), k1 = mod(y0 + 1.0 + ${Y}, ${Y});
  float pu = iPose.x + iMove.z * uAge, pn = max(iPose.z, 1.0), pa, pb, tp;
  if (iPose.w > 0.0) { pa = iPose.y + mod(floor(pu + 0.5), pn); pb = 0.0; tp = iPose.w; }
  else { float pf = floor(pu); pa = iPose.y + mod(pf, pn); pb = iPose.y + mod(pf + 1.0, pn); tp = pu - pf; }
  vec4 cells = iCell.y + vec4(pa * ${Y} + k0, pa * ${Y} + k1, pb * ${Y} + k0, pb * ${Y} + k1);
  vCrowdCells = cells; vCrowdT = vec2(tp, smoothstep(${(0.5 - CARD_YAW_BAND).toFixed(3)}, ${(0.5 + CARD_YAW_BAND).toFixed(3)}, yk - y0)); vCrowdLocal = uv;
  float cell = cells.x;` : `
  float k = mod(floor(atan(lx, lz) / (6.2831853 / ${Y}) + 0.5) + ${Y}, ${Y});
  float cell = iCell.y + k;`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGrid = { value: new THREE.Vector2(cols, rows) };
    if (mask) shader.uniforms.uMask = { value: mask };
    if (poses) shader.uniforms.uAge = uAge;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec2 uGrid;
attribute vec4 iPos; attribute vec4 iCell;
${poses ? 'attribute vec4 iPose; attribute vec4 iMove; uniform float uAge; flat varying vec4 vCrowdCells; flat varying vec2 vCrowdT; varying vec2 vCrowdLocal;' : ''}
${mask ? 'attribute vec3 iC0; attribute vec3 iC1; attribute vec3 iC2; attribute vec3 iC3; varying vec3 vC0; varying vec3 vC1; varying vec3 vC2; varying vec3 vC3;' : ''}
varying float vCrowdFade; varying float vCrowdShade;
vec2 crowdToCam() { vec3 t = cameraPosition - iPos.xyz; return normalize(t.xz + vec2(1e-4, 0.0)); }`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
{
  vec2 tc = crowdToCam();
  float cy = cos(iPos.w), sy = sin(iPos.w);
  float lx = tc.x * cy - tc.y * sy, lz = tc.x * sy + tc.y * cy;${posed}
  vec2 cr = vec2(mod(cell, uGrid.x), floor((cell + 0.5) / uGrid.x));
  vMapUv = (cr + uv) / uGrid;
  vCrowdFade = iCell.z; vCrowdShade = iCell.w;
  ${mask ? 'vC0 = iC0; vC1 = iC1; vC2 = iC2; vC3 = iC3;' : ''}
}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
{ vec2 tn = crowdToCam(); transformedNormal = normalize(mat3(viewMatrix) * normalize(vec3(tn.x, 0.8, tn.y))); }`)
      .replace('#include <project_vertex>', `
vec2 tq = crowdToCam();
vec3 right = vec3(tq.y, 0.0, -tq.x);
vec3 crowdWorld = iPos.xyz${poses ? ' + vec3(iMove.x, 0.0, iMove.y) * uAge' : ''} + right * position.x * iCell.x + vec3(0.0, position.y * iCell.x, 0.0);
vec4 mvPosition = viewMatrix * vec4(crowdWorld, 1.0);
gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(crowdWorld, 1.0);');
    // T-4319: the cell each pixel reads, chosen by a noise unlike the fades' ordered dither (so a
    // card fading in does not also pick its pose by the same pattern), read with the derivatives
    // of the quad's own picture coordinates (a cell chosen per pixel must not pick the mip).
    const pick = poses ? `
float crowdPb = crowdIgn(gl_FragCoord.xy) < vCrowdT.x ? 1.0 : 0.0;
float crowdYb = crowdIgn(gl_FragCoord.yx + vec2(17.0, 43.0)) < vCrowdT.y ? 1.0 : 0.0;
float crowdCell = floor(mix(mix(vCrowdCells.x, vCrowdCells.y, crowdYb), mix(vCrowdCells.z, vCrowdCells.w, crowdYb), crowdPb) + 0.5);
float crowdRow = floor((crowdCell + 0.5) / uGrid.x);
vec2 crowdUv = (vec2(crowdCell - crowdRow * uGrid.x, crowdRow) + vCrowdLocal) / uGrid;
vec2 crowdDx = dFdx(vCrowdLocal) / uGrid, crowdDy = dFdy(vCrowdLocal) / uGrid;
diffuseColor *= textureGrad(map, crowdUv, crowdDx, crowdDy);` : '#include <map_fragment>';
    const maskRead = poses ? 'textureGrad(uMask, crowdUv, crowdDx, crowdDy)' : 'texture2D(uMask, vMapUv)';
    shader.uniforms.uCrowdGrain = grain;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCrowdFade; varying float vCrowdShade;\n${DITHER_GLSL}
${poses || mask ? 'uniform vec2 uGrid;' : ''}
${poses ? 'flat varying vec4 vCrowdCells; flat varying vec2 vCrowdT; varying vec2 vCrowdLocal;\nfloat crowdIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }' : ''}
${mask ? 'uniform sampler2D uMask; varying vec3 vC0; varying vec3 vC1; varying vec3 vC2; varying vec3 vC3;' : ''}`)
      // T-3553: a person's own colours over the dress's picture, slot by slot (a delta from the
      // body's colour, by the mask's weight, so the picture's edges and mips stay its own).
      .replace('#include <map_fragment>', mask ? `${pick}
{ vec4 mk = ${maskRead}; diffuseColor.rgb = max(diffuseColor.rgb + mk.r * vC0 + mk.g * vC1 + mk.b * vC2 + mk.a * vC3, vec3(0.0)); }` : pick)
      // Under eight pixels high, mip filtering averages even the torso with
      // transparent space. Ease the cutout threshold for those tiny silhouettes.
      .replace('#include <alphatest_fragment>', `${mask ? `
float crowdFootprint = fwidth(vMapUv.y) * uGrid.y;
if (diffuseColor.a < mix(alphaTest, 0.24, smoothstep(0.125, 0.33, crowdFootprint))) discard;` : '#include <alphatest_fragment>'}
if (crowdDither(gl_FragCoord.xy) < 1.0 - vCrowdFade) discard;
diffuseColor.rgb *= vCrowdShade;`);
    glowFragment(shader);
  };
  m.customProgramCacheKey = () => `crowd-card-v4-${yaws}${mask ? '-dress' : ''}${poses ? '-posed' : ''}|figure-light-v1`;
  return m;
}

/**
 * T-3643's off-frame compile, and what may be disposed while it runs. `warm(object, target)`
 * hands the object's programs to `renderer.compileAsync` for the target it will draw into and
 * settles once they have linked (or failed). A material three is still warming must not be
 * disposed: compileAsync polls each one's program on a timer, and a disposed material has
 * none, so the poll throws outside any promise (a page error, "reading 'isReady'") and the
 * warm never settles. `release(material)` disposes one at once when it is not warming, else
 * as soon as its warm has settled.
 * @param {{compileAsync?: Function, getRenderTarget: Function, setRenderTarget: Function}|null} renderer
 * @param {object} camera
 * @param {() => object|null} sceneOf the scene whose lights the programs are keyed to
 */
export function createWarmer(renderer, camera, sceneOf = () => null) {
  const canWarm = typeof renderer?.compileAsync === 'function';
  const warming = new Map();        // material -> the warm it is in
  function release(material) {
    if (!material) return;
    const pending = warming.get(material);
    if (pending) pending.then(() => material.dispose());
    else material.dispose();
  }
  function warm(object, target = null) {
    if (!canWarm) return Promise.resolve();
    const prev = renderer.getRenderTarget();
    try {
      // The program's key reads the target it is compiled for (a render target is linear
      // and untoned), so compile for the one it will draw into.
      renderer.setRenderTarget(target);
      const done = renderer.compileAsync(object, camera, target ? null : sceneOf()).catch(() => {});
      const mats = new Set();
      object.traverse?.((o) => { for (const m of [o.material].flat()) if (m) mats.add(m); });
      const settled = done.then(() => { for (const m of mats) if (warming.get(m) === settled) warming.delete(m); });
      for (const m of mats) warming.set(m, settled);
      return settled;
    } catch { return Promise.resolve(); } finally { renderer.setRenderTarget(prev); }
  }
  return { warm, release, get warming() { return warming.size; } };
}

/**
 * THE LAYER. `humans` is humans.js's layer (its built figures, its asset store, Show › People
 * and a jaunt's hold); `days` is human-days.js's (`outdoors`, the people out and not built).
 * `renderer` bakes the bodies' pictures into the atlas; without one (a test), nothing is baked
 * and the far tier stays empty, the middle drawn all the same.
 */
export function createCrowd({ humans, days = null, renderer = null, tier = 'full', heightAt = () => 0,
  drawM = 140, problems = [], assetIds = [], run = false, standable = null, scene = null, engaged = null, compact = false, stager = null } = {}) {
  warmMeasurement(renderer);
  const group = new THREE.Group();
  group.name = 'crowd';
  // T-3553 (the owner, 2026-12-05, 1871 after the fire: "TONS of blurry people walking around in
  // all of the free roam"): a source's walker (the fire night's, the days after's) who comes
  // inside the near edge is a whole figure walking their stretch (crowd-walkers.js), as a
  // carded person is handed over; drawn here only until it stands, and from where it got to.
  const walkerGroup = new THREE.Group();
  walkerGroup.name = 'crowd-walkers';
  group.add(walkerGroup);
  const headroom = crowdHeadroom(stager);
  const walkers = typeof humans?.createActor === 'function'
    ? createCrowdWalkers({ humans, parent: walkerGroup, scene, tier: () => tier, extra: () => EXTRA_RIGS * headroom.level, groundAt: heightAt, problems, engaged }) : null;
  // Carry a step aside through either change of detail without changing route progress.
  function spacingBody(p, source = null) {
    return { id: `walker:${p.key}`, root: walkerGroup, crowdShown: true, e: p.e, n: p.n,
      spaceE: source?.spaceE ?? 0, spaceN: source?.spaceN ?? 0,
      // T-4320: slowed and turned by those it looks ahead at (human-spacing.js anticipate).
      yields: true, paceK: 1, strideK: 1, steer: 0,
      // T-4322: one of a party: their companions are not strangers to step round (human-spacing.js).
      party: p.party?.id ?? null };
  }
  /**
   * T-4322: walker `p` is where their whole figure has walked to. Left where the figure was made,
   * they were let go out of the visitor's sight (`inSight`), kept apart from their double (`alike`)
   * and measured (`sample`) by a spot they had since walked away from. One standing has not moved,
   * and is given back by how far from their place this is (`at`), so theirs is left alone.
   */
  function atFigure(p) {
    const a = p.walker.actor;
    if (p.walker.standing || !a) return;
    p.e = a.e + (a.spaceE ?? 0); p.n = a.n + (a.spaceN ?? 0);
  }
  /** T-3553: give walker `p`'s figure back: drawn here again at once, from where it got to. */
  function giveBack(p, walkedUntil = clock) {
    const w = p.walker;
    if (!w) return;
    p.walker = null;
    if (walkers.shown(w)) p.reveal = null;
    // T-4185: one standing is drawn here again where they stand (the figure never moved).
    if (w.standing) { p.snap = true; walkers.give(w); return; }
    if (!w.gone && w.actor && !w.actor.disposed && p.route) {
      const len = p.cum[p.cum.length - 1];
      p.s = walkers.arrived(w) ? Math.max(0, len - (p.returnPath || p.open?.[1] ? 0.05 : p.housed ? WALKER_DOOR_M : WALKER_END_M)) : Math.min(len, walkers.progress(w));
      // During sorting the actor still holds the previous tick's position.
      // Let placeRoute spend this tick exactly once, even at the rig cap.
      p.sAt = walkedUntil; p.leg = 0;
      p.e = w.actor.e; p.n = w.actor.n; p.heading = w.actor.heading ?? p.heading;
      const gait = w.actor.gait;
      if (gait?.bound && Number.isFinite(gait.phase) && gait.mode === 'walk') {
        // A distant rig can be between pose ticks when it leaves.
        const pending = (w.actor.animMoved || 0) + (w.actor.animTurned || 0);
        p.cycle = (gait.phase + pending / gait.strideNow) % 1;
      }
      if (w.actor.spaceE || w.actor.spaceN) p.spacing = spacingBody(p, w.actor);
      p.snap = true; p.v = null;
    }
    walkers.give(w);
  }
  const store = humans?.assets ?? null;
  const bodies = new Map();         // assetId -> { status, body, mesh, attrs, row }
  // T-3553: metres to the nearest person drawn in each dress, as last sorted: the rank its
  // shared body waits by to be worked as cloth (humans.js `acquire`), beside the figures'.
  const nearestOf = new Map();
  // T-3553: the dresses whose coarsest level is kept loaded for the near figures (HOLD_M).
  const held = new Set();
  const rows = new Map();           // assetId -> atlas row
  for (const id of assetIds) if (id && !rows.has(id)) rows.set(id, rows.size);
  let shown = true, disposed = false;
  let kit = null;
  void store?.variation?.().then((v) => { kit = v; }, () => {});
  const stats = { mid: 0, far: 0, outdoors: 0, built: 0, bodies: 0, baked: 0, midTriangles: 0, bytes: 0, reads: 0, ms: 0, readMs: 0, bakeMs: 0, buildMs: 0, groundMs: 0, handed: 0 };
  const people = new Map();         // key -> presence
  // T-4322 (People H37): a source's parties walking together (town-crowd-1871.js `party`): id -> members.
  const parties = new Map();
  // T-3816: other sources of people out of doors beside the day (the fire night's crowd,
  // fire-crowd.js): each `outdoors(v, within, limit)` in the day's shape, plus `path` (a walk
  // along it, begun again at its start: a one-way loop), `pace` (m/s), `far` (drawn only past
  // the near edge, never handed over: nobody's whole figure) and `load` (LOADS).
  const sources = new Set();
  let solid = null;                 // T-4141: (e, n) => whether a train going by is there (setSolid)
  let readAt = 0, readFrom = null, clock = 0, handedBack = 0, readWhen = null, routeMinute = null, routeAt = 0;

  // T-3643: COMPILED OFF THE FRAME. The crowd's three programs (the middle body, the card,
  // the bake) were each compiled by the first draw that used them, a blocking compile in the
  // middle of a walk. Each is now handed to the browser's parallel compile first
  // (renderer.compileAsync, as humans.js `prepare` does for a figure's levels) and drawn once
  // it has linked. What is drawn is the same; a dress joins a frame or two later.
  const warmCam = new THREE.PerspectiveCamera();
  const canWarm = typeof renderer?.compileAsync === 'function';
  const { warm, release } = createWarmer(renderer, warmCam, () => group.parent ?? null);
  let cardWarm = !canWarm, cardWarming = null, bakeWarm = !canWarm, bakeWarming = false;
  /** The cards are compiled when they are first wanted, against the scene as it is then. */
  function cardsReady() {
    if (cardWarm || cardWarming === cardMesh) return cardWarm;
    const mine = cardWarming = cardMesh;
    warm(mine).then(() => { if (cardMesh === mine) cardWarm = true; });
    return false;
  }
  function bakeReady(body) {
    if (bakeWarm || bakeWarming) return bakeWarm;
    bakeWarming = true;
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(body.geometry, bakeMaterialFor(body));
    mesh.frustumCulled = false;
    scene.add(mesh);
    warm(scene, atlas).then(() => { bakeWarm = true; });
    bakeUniforms.uVat.value = null;
    return false;
  }

  // ── the atlas: one row per dress, CARD_YAWS x the layout's poses pictures a row ──────────
  // T-4319: the poses a row holds are the detail's (cardLayout): Full's walk in eight phases and
  // 1871's run, the phones' details the three pictures they always had.
  let atlas = null, maskAtlas = null, cardMesh = null, cardAttrs = null, atlasCell = null, atlasRows = 0;
  let layout = null, cardCols = 0, nSeated = 0;
  const layoutFor = (t) => cardLayout(t, { run, compact, maxTexture: renderer?.capabilities?.maxTextureSize ?? Infinity });
  // T-4319: the shared bodies carry a seated frame where the cards carry a seated picture (every detail
  // off the memory diet, round 7); on the diet a seated person is a standing body set into the seat to
  // the hip, as before.
  const seatOn = !compact && (CARD_SEAT[tier] ?? 0) > 0;
  function ensureAtlas() {
    const want = CARD_CELL[tier] ?? CARD_CELL.full;
    const need = Math.max(1, rows.size);
    const lay = layoutFor(tier);
    if (atlas && atlasCell[0] === want[0] && atlasRows >= need && layout?.cols === lay.cols) return true;
    if (!renderer) return false;
    disposeAtlas();
    atlasCell = want; atlasRows = need; layout = lay; cardCols = lay.cols;
    atlas = new THREE.WebGLRenderTarget(cardCols * want[0], need * want[1], {
      type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    atlas.texture.colorSpace = THREE.SRGBColorSpace;
    atlas.texture.name = 'crowd_atlas';
    // T-3553: which of a dress's CARD_SLOTS each pixel is, at half the picture's size (a weight a
    // channel; filtered and mipped as the picture is, so a far card's edges blend alike).
    maskAtlas = new THREE.WebGLRenderTarget(cardCols * (want[0] >> 1), need * (want[1] >> 1), {
      type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    maskAtlas.texture.name = 'crowd_atlas_mask';
    const cap = (CAPS[tier] ?? CAPS.full).far;
    const quad = new THREE.PlaneGeometry(1, 2).translate(0, 1, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('normal', quad.attributes.normal);
    geometry.setAttribute('uv', quad.attributes.uv);
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    cardAttrs = { pos: attr(), cell: attr(), pose: attr(), move: attr(), cap,
      dress: [0, 1, 2, 3].map(() => new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)) };
    for (const a of [cardAttrs.pos, cardAttrs.cell, cardAttrs.pose, cardAttrs.move]) a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('iPos', cardAttrs.pos);
    geometry.setAttribute('iCell', cardAttrs.cell);
    geometry.setAttribute('iPose', cardAttrs.pose);
    geometry.setAttribute('iMove', cardAttrs.move);
    cardAttrs.dress.forEach((a, k) => { a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(`iC${k}`, a); });
    geometry.instanceCount = 0;
    cardMesh = new THREE.Mesh(geometry, cardMaterial(atlas.texture, cardCols, need, CARD_YAWS, { mask: maskAtlas.texture, poses: true, grain: CROWD_GRAIN }));
    cardMesh.name = 'crowd_cards';
    cardMesh.frustumCulled = false;
    // Never picked: a far figure or team is a picture, not a thing to aim at or walk into.
    cardMesh.raycast = () => {};
    shadeCrowdMesh(cardMesh, 'card');  // T-4323: takes the sun's shade, casts none
    group.add(cardMesh);
    for (const b of bodies.values()) { b.baked = false; b.bakeAt = 0; for (const c of b.cut?.values() ?? []) { c.baked = false; c.bakeAt = 0; } }
    return true;
  }
  function disposeAtlas() {
    if (cardMesh) { group.remove(cardMesh); cardMesh.geometry.dispose(); release(cardMesh.material); cardMesh = null; cardWarm = !canWarm; cardWarming = null; }
    atlas?.dispose(); atlas = null; maskAtlas?.dispose(); maskAtlas = null; cardAttrs = null;
  }

  // T-3643: ONE bake material for the layer, its uniforms pointed at the dress being baked.
  // A material made and disposed per dress took three's program with it, so every dress
  // compiled the same shader again, a blocking compile mid-walk for each one that joined the
  // crowd. The GLSL does not depend on the dress (vatVertex's are all uniforms), so the
  // pictures are the same.
  const bakeUniforms = { uVat: { value: null }, uVatW: { value: 1 }, uReps: { value: 1 }, uFrame: { value: WALK_FRAMES }, uMaskPass: { value: 0 },
    uGone: { value: new THREE.Vector4(-1, -1, -1, -1) } };
  let bakeKept = null;
  function bakeMaterialFor(body) {
    if (!bakeKept) {
      // Made from a stand-in, so the kept material holds no dress of its own: every value
      // vatVertex reads from the body is a uniform, pointed at the dress below.
      bakeKept = bakeMaterial({ vat: { image: { width: 1 } }, reps: 1 });
      const compile = bakeKept.onBeforeCompile;
      bakeKept.onBeforeCompile = (shader, r) => { compile(shader, r); Object.assign(shader.uniforms, bakeUniforms); };
      bakeKept.userData.uFrame = bakeUniforms.uFrame;
      bakeKept.userData.uMaskPass = bakeUniforms.uMaskPass;
    }
    bakeUniforms.uVat.value = body.vat;
    bakeUniforms.uVatW.value = body.vat.image.width;
    bakeUniforms.uReps.value = body.reps;
    return bakeKept;
  }

  /**
   * Bake one dress's pictures into its atlas row: unlit, its own colours. T-4319: a row of Full's
   * many poses is baked CARD_BAKE_CELLS pictures a frame (`b.bakeAt`, where it got to), and is
   * drawn only once whole: returns true then, false before.
   */
  function bake(id, body, b = null) {
    if (!ensureAtlas()) return false;
    const row = rows.get(id);
    if (row == null || row >= atlasRows) return false;
    const total = layout.poses * CARD_YAWS, from = b?.bakeAt ?? 0, to = b ? Math.min(total, from + CARD_BAKE_CELLS) : total;
    const material = bakeMaterialFor(body);
    const mesh = new THREE.Mesh(body.geometry, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene(); scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, -1, 0.1, 20);
    const prevTarget = renderer.getRenderTarget();
    const prevFace = renderer.getActiveCubeFace?.(), prevMip = renderer.getActiveMipmapLevel?.();
    const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.autoClear;
    const [cw, ch] = atlasCell;
    // A run pose on a body made with no run (a dress that only walks) is never drawn: its walk's.
    const frames = layout.frames.map((f) => (f > WALK_FRAMES && !(body.runFrames > 0) ? layout.frames[1] : f));
    // T-4319: the seated picture, from the body's own seated frame (the idle where it has none),
    // baked SEAT_CARD_DROP_M lower in its cell.
    if (layout.seat) frames[layout.seat] = body.seatFrame >= 0 ? body.seatFrame : WALK_FRAMES;
    // Three allocates the mip chain on the first bind, then regenerates the
    // entire target after every render. Keep the allocation and finish each
    // chain on its last cell, before the row can be used by a card.
    function drawCell(target, last) {
      renderer.setRenderTarget(target);
      const texture = target.texture, generate = texture.generateMipmaps;
      texture.generateMipmaps = last && generate;
      try { renderer.render(scene, cam); }
      finally { texture.generateMipmaps = generate; }
    }
    try {
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      for (let c = from; c < to; c++) {
        const p = Math.floor(c / CARD_YAWS), k = c % CARD_YAWS;
        material.userData.uFrame.value = frames[p];
        {
          const a = (k * Math.PI * 2) / CARD_YAWS, lower = p === layout.seat && p > 0 ? SEAT_CARD_DROP_M : 0;
          cam.position.set(Math.sin(a) * 6, 1 - lower, Math.cos(a) * 6);
          cam.lookAt(0, 1 - lower, 0);
          cam.updateMatrixWorld();
          const x = (p * CARD_YAWS + k) * cw, y = row * ch;
          atlas.viewport.set(x, y, cw, ch);
          atlas.scissor.set(x, y, cw, ch);
          atlas.scissorTest = true;
          material.userData.uMaskPass.value = 0;
          const last = c === total - 1;
          drawCell(atlas, last);
          if (maskAtlas) {
            const mw = cw >> 1, mh = ch >> 1, mx = (p * CARD_YAWS + k) * mw, my = row * mh;
            maskAtlas.viewport.set(mx, my, mw, mh);
            maskAtlas.scissor.set(mx, my, mw, mh);
            maskAtlas.scissorTest = true;
            material.userData.uMaskPass.value = 1;
            drawCell(maskAtlas, last);
          }
        }
      }
    } catch (err) {
      problems.push(`crowd: ${id} could not be baked (${err?.message ?? err})`);
      if (b) b.bakeAt = 0;
      return false; // A partial row must not be drawn. Retry on a later frame, from its start.
    } finally {
      material.userData.uMaskPass.value = 0;
      bakeUniforms.uVat.value = null;
      for (const target of [atlas, maskAtlas]) if (target) {
        target.scissorTest = false;
        target.viewport.set(0, 0, target.width, target.height);
        target.scissor.set(0, 0, target.width, target.height);
      }
      renderer.setRenderTarget(prevTarget, prevFace, prevMip);
      renderer.setClearColor(prevClear, prevAlpha);
      renderer.autoClear = prevAuto;
    }
    if (b) b.bakeAt = to >= total ? 0 : to;
    if (to < total) return false;
    stats.baked++;
    return true;
  }

  /**
   * T-4317 (H32, "the far card still shows the basket"): a card is one picture a body, so every
   * errand figure past the middle tier's far edge carried the market basket, set down or not. A
   * dress that leaves slots out (`look.gone`: dressSlots flag 2) takes a row of its own, the same
   * body baked with those slots discarded (bake material `uGone`), baked after the body's own row
   * and drawn only once whole. Returns { id, state } (the row's id, its { baked, bakeAt }); null
   * for a dress that leaves nothing out.
   */
  function cutRow(dressId, b, gone) {
    if (!gone) return null;
    const key = gone.join(','), id = `${dressId}#cut:${key}`;
    if (!rows.has(id)) rows.set(id, rows.size);
    b.cut ??= new Map();
    let state = b.cut.get(key);
    if (!state) b.cut.set(key, state = { baked: false, bakeAt: 0 });
    return { id, state, gone };
  }
  function bakeCut(row, body) {
    const g = bakeUniforms.uGone.value;
    g.set(row.gone[0] ?? -1, row.gone[1] ?? -1, row.gone[2] ?? -1, row.gone[3] ?? -1);
    try { row.state.baked = bake(row.id, body, row.state); } finally { g.set(-1, -1, -1, -1); }
  }

  /** Load, merge and animate one dress's shared body, once; then its InstancedMesh. */
  function bodyFor(id) {
    let b = bodies.get(id);
    if (b) return b;
    if (!rows.has(id)) rows.set(id, rows.size);
    b = { status: 'loading', body: null, mesh: null, attrs: null, baked: false };
    bodies.set(id, b);
    if (!store) { b.status = 'failed'; return b; }
    // T-4359. A cloth worker already has the source, the rig and the fitted
    // garments. Ask it for the shared body on the same pass, only on Full.
    const bake = tier === 'full' ? { run: !!run, seat: seatOn } : null;
    store.acquire(id, 3, () => rankOf(id), bake).then(async (gltf) => {
      if (disposed || bodies.get(id) !== b) return;
      const textures = new Set();
      gltf.scene.traverse((o) => { const m = o.material; for (const x of Array.isArray(m) ? m : [m]) if (x?.map) textures.add(x.map); });
      const measured = await measureTextures(renderer, textures);
      stats.measureMs = measured.ms ?? 0;
      // Dropped while it loaded (the detail changed): the new detail's own body takes its place.
      if (disposed || bodies.get(id) !== b) return;
      const k0 = performance.now();
      try {
        const options = { cell: CLUSTER_M[tier] ?? CLUSTER_M.full, measured, run, seat: seatOn, heads: scene === '1933' ? 0.045 : 0 };
        const live = () => !disposed && bodies.get(id) === b;
        let activeMs = 0, longest = 0;
        function* build() {
          if (live() && bake?.packet) {
            const restoreAt = performance.now();
            const body = restoreCrowdBody(gltf, measured, bake.packet);
            bake.packet = null;
            if (body) {
              stats.workerBodies = (stats.workerBodies ?? 0) + 1;
              stats.workerBuildMs = bake.ms;
              activeMs = longest = performance.now() - restoreAt;
              return body;
            }
          }
          const work = crowdBodySteps(gltf, options);
          while (live()) {
            const start = performance.now();
            const step = work.next();
            const elapsed = performance.now() - start;
            activeMs += elapsed;
            longest = Math.max(longest, elapsed);
            if (step.done) return step.value;
            yield;
          }
          work.return();
          return null;
        }
        const body = humans.scheduleCrowdBody
          ? await humans.scheduleCrowdBody(() => rankOf(id), build)
          : buildCrowdBody(gltf, options);
        if (!live()) { body?.geometry.dispose(); body?.vat.dispose(); return; }
        if (!body) throw Error('no body');
        b.body = body;
        mountMid(b);
        stats.bodies++;
        stats.buildWallMs = performance.now() - k0;
        stats.buildMs = humans.scheduleCrowdBody ? activeMs : stats.buildWallMs;
        stats.buildStepMs = humans.scheduleCrowdBody ? longest : stats.buildMs;
        b.status = 'warming';
        await warm(b.mesh);
        if (disposed || bodies.get(id) !== b) return;
        b.status = 'ready';
      } catch (err) { b.status = 'failed'; problems.push(`crowd: ${id} could not be merged (${err?.message ?? err})`); }
    }, (err) => { b.status = 'failed'; problems.push(`crowd: ${id} did not load (${err?.message ?? err})`); })
      .finally(() => store.release(id, 3));
    return b;
  }

  // T-4435: a body already made for someone whose own is not: the same sex and the same side of
  // childhood (the variation kit's assets table), or none. Read once a frame per dress.
  // T-4442: a grown visitor drawn only as a far card (past the middle tier, a few pixels tall)
  // whose sex has no body yet is drawn on the other sex's, so a phone's first seconds at the fair
  // are not a half-empty promenade. Nearer, and every child, still waits for their own. A source
  // may say each dress's sex and age itself (`bands`), so this works before the kit has come.
  const standInCache = new Map(), bandHint = new Map();
  const young = (a) => (a.base_age_years ?? 35) < 16;
  function bandOf(id) {
    if (bandHint.has(id)) return bandHint.get(id);
    const m = kit?.kit?.header?.assets?.[id];
    return m?.sex ? m.sex + (young(m) ? ':young' : '') : null;
  }
  const grown = (band) => !band.endsWith(':young');
  function standInFor(id, far = false) {
    const key = far ? id + '|far' : id;
    if (standInCache.has(key)) return standInCache.get(key);
    const own = bandOf(id);
    let found = null, other = null;
    if (own) for (const [them, b] of bodies) {
      if (them === id || b.status !== 'ready' || !rows.has(them)) continue;
      const band = bandOf(them);
      if (band === own) { found = [them, b]; break; }
      if (band && grown(band) === grown(own)) other ??= [them, b];
    }
    if (!found && far && own && grown(own)) found = other;
    standInCache.set(key, found);
    return found;
  }
  // T-4442: the nearest dress of each sex and age whose band has no body yet waits ahead of the
  // rest (four at most), so the stand-ins above cover the whole crowd soonest.
  const BAND_FIRST_M = 1e5;
  function rankOf(id) {
    const d = nearestOf.get(id) ?? Infinity, band = bandOf(id);
    if (!(d < Infinity) || !band) return d;
    for (const [them, b] of bodies) {
      if (them === id || b.status === 'failed' || bandOf(them) !== band) continue;
      if (b.status !== 'loading' || (nearestOf.get(them) ?? Infinity) < d) return d;
    }
    return d - BAND_FIRST_M;
  }

  function mountMid(b) {
    // Reserve instance rows once. Changing quality must not rebuild the mesh
    // or take a dress out of the scene while its replacement warms up.
    const cap = tier === 'full' ? MAX_MID : (CAPS[tier] ?? CAPS.full).mid;
    const geometry = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(b.body.geometry.attributes)) if (k !== 'aMask') geometry.setAttribute(k, a);
    geometry.index = b.body.geometry.index;
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    // iSkin.w is the cloth's shade; iA.y the instance's row in its dress table (no gl_InstanceID).
    b.attrs = { a: mk(4), skin: mk(4), hair: mk(3), step: mk(2), m: mk(16), cap };
    geometry.setAttribute('iA', b.attrs.a);
    geometry.setAttribute('iSkin', b.attrs.skin);
    geometry.setAttribute('iHair', b.attrs.hair);
    geometry.setAttribute('iStep', b.attrs.step);
    geometry.instanceCount = 0;
    // T-3553: each instance's own colours for the body's slots, one row an instance.
    const dress = new THREE.DataTexture(new Float32Array(CROWD_SLOTS * cap * 4), CROWD_SLOTS, cap, THREE.RGBAFormat, THREE.FloatType);
    dress.minFilter = dress.magFilter = THREE.NearestFilter;
    dress.generateMipmaps = false;
    dress.needsUpdate = true;
    b.dress = dress;
    const mesh = new THREE.InstancedMesh(geometry, midMaterial(b.body, dress), cap);
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = 'crowd_mid';
    mesh.frustumCulled = false;
    // Never picked: a far figure or team is a picture, not a thing to aim at or walk into.
    mesh.raycast = () => {};
    shadeCrowdMesh(mesh, 'mid');  // T-4323: takes the sun's shade, casts none
    b.mesh = mesh;
  }

  // Route extras are anonymous when drawn up close. Use the same stature
  // on both sides even when a rig arrives before the shared body.
  function stature(key) {
    const h = kit?.persons?.[key]?.looks?.height_scale;
    return Number.isFinite(h) ? Math.min(1.08, Math.max(0.92, h)) : 0.97 + hash01(`h:${key}`) * 0.06;
  }

  /**
   * A person's own tints: skin by their complexion, hair by its colour, a shade of cloth; and
   * (T-3553) their own dress for the season, as the body's slots (`dressSlots`) and as the
   * card's deltas from the body's colours. `dressOf` is whose dress they wear (a staged
   * figure's `dress_of`); `actor` their figure (or as much of one as the day lists), for the
   * plain clothes of their body as humans.js puts them on (human-wear.js wornDress).
   */
  function looksOf(key, body, dressOf = key, actor = null, own = null) {
    const looks = own ?? kit?.persons?.[key]?.looks ?? null;
    const skin = COMPLEXION_TINT[looks?.complexion?.drawn] ?? DEFAULT_SKIN;
    const hair = HAIR_COLOURS[looks?.hair?.drawn] ?? DEFAULT_HAIR;
    const scale = stature(key);
    const season = humans?.season ?? 'summer';
    const slots = body ? dressSlots(body, wornDress(kit?.persons?.[dressOf]?.dress ?? null, actor), { season, skin, hair }) : null;
    let card = null, gone = null;
    if (slots) {
      // T-4317: the slots this dress leaves out (a carried piece set down), up to four: the card
      // row baked without them (`cutRow`), the body's one picture being every other wearer's.
      for (let k = 0; k < CROWD_SLOTS; k++) if (slots[k * 4 + 3] > 1.5) (gone ??= []).push(k);
      if (gone?.length > 4) gone.length = 4;
      card = new Float32Array(CARD_SLOTS * 3);
      body.slots.slice(0, CARD_SLOTS).forEach((sl, k) => {
        if (slots[k * 4 + 3] > 0.5 && slots[k * 4 + 3] < 1.5) for (let c = 0; c < 3; c++) card[k * 3 + c] = slots[k * 4 + c] - sl.base[c];
      });
    }
    // T-4318: the complexion and hair colour tinted here, for the whole figure (crowd-walkers.js).
    const drawn = looks?.complexion?.drawn || looks?.hair?.drawn ? { ...(looks.complexion?.drawn ? { complexion: { drawn: looks.complexion.drawn } } : {}),
      ...(looks.hair?.drawn ? { hair: { drawn: looks.hair.drawn } } : {}) } : null;
    // Someone in their own dress wears it as the figure does: no shade over it.
    return { skin, hair, cloth: 0.86 + hash01(`c:${key}`) * 0.26, scale, looked: !!kit, slots, card, gone, season, body, drawn,
      shade: slots ? 1 : 0.92 + hash01(`c:${key}`) * 0.26 * 0.3 };
  }

  /**
   * T-4328 (People H43): a person's clothes in the weather, the same state their whole figure
   * keeps (garment-weather.js personWeather, by their key), held while this layer draws them, as
   * the middle body's slot colours and the card's deltas. Null for a body with no slots.
   */
  function weatherOf(p, body) {
    if (!body?.slots?.length || !p.look) return null;
    if (!p.gw || p.gwKey !== p.key || !(clock - (p.gwSeen ?? -Infinity) < GW_KEEP_S)) {
      p.gwKey = p.key; p.gwCache = {};
      p.gw = personWeather(p.key, { token: p, alive: () => !disposed && clock - (p.gwSeen ?? -Infinity) < GW_KEEP_S,
        where: () => ({ indoors: false, moving: p.walk ? 1 : p.task ? undefined : 0.25 }),
        job: jobOf({ task: p.task ?? null, occupation: kit?.persons?.[p.key]?.occupation ?? null, asset: p.assetId ?? null }) });
    }
    p.gwSeen = clock;
    // A person dressed from their record wears its plain pieces as their whole figure does (no
    // shade over them); one with no record keeps the shade that tells a street's people apart.
    return crowdSlotColours(p.gw, body.slots, p.look.slots, { cloth: p.look.slots ? 1 : p.look.cloth, cardSlots: CARD_SLOTS, width: CROWD_SLOTS, cache: p.gwCache });
  }

  /** Read who is out: the day's people not built, and built figures past their range. */
  function read(v) {
    // T-3553: a cut (the first read, a jump, a new hour or date) puts everyone where their hour
    // has them; between cuts people come and go by their doors.
    const when = days?.when ?? null;
    const cut = !readFrom || Math.hypot(v.e - readFrom.e, v.n - readFrom.n) > CUT_M || (when?.date ?? null) !== (readWhen?.date ?? null)
      || (Number.isFinite(when?.hour) && Number.isFinite(readWhen?.hour) && Math.abs(when.hour - readWhen.hour) > CUT_H);
    readWhen = when;
    readAt = clock; readFrom = { e: v.e, n: v.n }; stats.reads++;
    if (cut) stats.cuts = (stats.cuts ?? 0) + 1;
    const far = FAR[tier] ?? FAR.full;
    const seen = new Set();
    const keep = (key, make) => {
      seen.add(key);
      let p = people.get(key);
      if (!p) { p = make(); people.set(key, p); }
      return p;
    };
    const cap = (CAPS[tier] ?? CAPS.full).total;
    let outdoors = [];
    try { outdoors = days?.outdoors?.(v, far, cap) ?? []; } catch (err) { problems.push(`crowd: ${err?.message ?? err}`); }
    let extra = [];
    for (const src of sources) {
      try { extra = extra.concat(src.outdoors?.(v, far, cap) ?? []); } catch (err) { problems.push(`crowd: ${err?.message ?? err}`); }
    }
    if (extra.length) {
      const all = outdoors.concat(extra).sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
      if (all.length > cap) all.length = cap;
      outdoors = all.filter((o) => !o.path);
      extra = all.filter((o) => o.path);
      // T-3553: the source's clock jumped (a fire time set, not one running): a cut for its walkers.
      const m = extra.find((o) => Number.isFinite(o.minute))?.minute ?? null;
      const routeCut = cut || m === null || routeMinute === null || Math.abs(m - routeMinute) > Math.max(ROUTE_CUT_MIN, ROUTE_RUN_MIN_S * Math.min(clock - routeAt, READ_S * 2));
      if (m !== null) { routeMinute = m; routeAt = clock; }
      for (const o of extra) {
        // A party walking together keeps its source's shared phase (the 1933 fair's outings).
        // T-4322 (People H37, round 12: the review saw a party of 1871 State Street "advance in
        // step"): that phase is where along the way they are, and their stride's place began from it
        // too, so two abreast (the same phase) put the same foot down together for the whole walk.
        // Their stride now starts at its own place for each (`cycle`): a party's a third of a stride
        // apart by their order in it (two in a rank never with the same foot down), a little each
        // their own; anyone else's at a place of their own.
        const stride = !Number.isFinite(o.phase) ? null : o.party?.id != null
          ? (hash01(`stride:${o.party.id}`) + (o.party.order ?? 0) / 3 + 0.1 * (hash01(`stride:${o.person}`) - 0.5) + 1) % 1
          : hash01(`stride:${o.person}`);
        const p = keep(`d:${o.person}`, () => ({ key: o.person, assetId: o.asset_id, built: false, e: o.path[0][0], n: o.path[0][1],
          heading: o.at?.heading_deg ?? 0, y: null, phase: Number.isFinite(o.phase) ? o.phase : hash01(`p:${o.person}`), walk: 1,
          ...(stride != null ? { cycle: stride } : {}) }));
        p.assetId = o.asset_id;
        p.dressOf = o.dress_of ?? o.person;
        p.lookKey = o.dress_of ?? null;
        p.look1933 = o.look1933 ?? null;
        // T-4415: a wear named by the source (the 1893 fair's Columbian Guards) is worn as chosen.
        p.wear = o.wear ?? null;
        // T-4404: a source's anonymous person may carry their own looks (complexion, hair).
        p.ownLooks = o.looks ?? null;
        p.wholeNear = !!walkers && o.wholeNear;
        // T-4614: what a glance takes in of them (the source's word), or null.
        p.alike = o.alike ?? null;
        p.farOnly = o.far !== false;
        p.load = LOADS[o.load] ? o.load : null;
        p.kind = o.kind ?? null;
        // T-4322: one of a party walking together: their place in it (paceParties keeps them to it).
        p.party = o.party?.id != null ? o.party : null;
        p.sightAt = o.sightAt ?? null;
        // Keep sightseeing independent of where a fair visitor starts on the lane.
        if ((scene === '1893' || scene === '1933') && p.sightAt) p.interest ??= hash01(`interest:${o.person}`);
        p.pace = Number.isFinite(o.pace) && o.pace > 0 ? o.pace : PACE_M_S;
        p.ends = Number.isFinite(o.ends_m) && o.ends_m > 0 ? o.ends_m : 0;
        // T-3553: listed again while walking their last lap out: on with their laps.
        if (p.ending && p.gone && (p.returnPath || p.open?.[1])) { p.unseen = true; if (!p.returnPath) p.s = 0; }
        p.ending = false; p.gone = false;
        const way = { path: o.path, returnPath: o.returnPath ?? null, housed: !!o.housed, open: o.open ?? null, drawnFar: !!o.drawnFar };
        if (!p.route) {
          // An open walk starts along its lane. Doorways start at the door between cuts (T-4322: a
          // party's one after another, their place in single file behind the first, still inside).
          takeWay(p, way, routeCut, routeCut ? 0 : -(p.party?.file ?? 0));
        } else if (p.route !== o.path && p.route !== o.returnPath) {
          // A new stretch for one drawn: taken at the end of the lap they are on.
          // T-3553: one walking as their figure takes it at the end of the lap, as one drawn here does.
          if (routeCut && p.walker) giveBack(p);
          if (routeCut || !(p.v > 0 || p.walker)) takeWay(p, way, routeCut);
          else p.next = way;
        } else {
          // T-4370: a two-point promenade can be on either leg when read again.
          p.returnPath = o.returnPath ? (p.route === o.returnPath ? o.path : o.returnPath) : null;
          p.housed = way.housed; p.open = way.open; p.next = null;
        }
      }
    }
    stats.outdoors = outdoors.length + extra.length;
    // T-3553: how far the listing reaches: the far edge, or nearer where the cap cut it short, so
    // one crossing that edge as the visitor walks comes and goes there, never by a door.
    const reach = outdoors.length >= cap ? Math.min(far, outdoors[outdoors.length - 1]?.d ?? far) : far;
    routeReach = outdoors.length + extra.length >= cap ? Math.min(far, Math.max(outdoors[outdoors.length - 1]?.d ?? 0, extra[extra.length - 1]?.d ?? 0)) : far;
    stats.paths = extra.length;
    // A household out at its door together shares one point (their day's `front`): stood in a
    // ring about it, turned in, as human-days.js stands a talk's company (ringAbout), not in
    // one another.
    const atPoint = new Map();
    for (const o of outdoors) {
      const k = `${Math.round(o.at.e * 4)},${Math.round(o.at.n * 4)}`;
      let list = atPoint.get(k);
      if (!list) atPoint.set(k, list = []);
      list.push(o);
    }
    for (const list of atPoint.values()) {
      const k = list.length;
      const spots = k < 2 ? null : standAbout(list[0].at, k, list[0].person);
      list.forEach((o, i) => {
        const de = spots ? spots[i].de : 0, dn = spots ? spots[i].dn : 0;
        const from = { e: o.at.e + de, n: o.at.n + dn };
        const heading = k < 2 ? o.at.heading_deg : spots[i].heading;
        let fresh = false;
        const p = keep(`d:${o.person}`, () => { fresh = true; return { key: o.person, assetId: o.asset_id, built: false, e: from.e, n: from.n,
          heading, y: null, phase: hash01(`p:${o.person}`), walk: 0 }; });
        p.assetId = o.asset_id;
        p.dressOf = o.dress_of ?? o.person;
        p.look1933 = o.look1933 ?? null;
        p.wear = o.wear ?? null;
        p.ownLooks = o.looks ?? null;   // T-4404, as above
        // T-4149: a source's standing people (the fire's refugees, fire-refuges.js) may be drawn only
        // here (`far`), never handed over, and hold what they carried (`load`); the day's never do.
        p.wholeNear = !!walkers && o.wholeNear;
        // T-4614: what a glance takes in of them (the source's word), or null.
        p.alike = o.alike ?? null;
        p.farOnly = o.far === true;
        // T-4175: a source's standing people may jump up at a moment of its own (`bounce(key)`, metres
        // over where they stand: the ball grounds' crowd at a home hit), drawn here only.
        p.bounce = typeof o.bounce === 'function' ? o.bounce : null;
        // T-4425: a source's person at a height of its own (one seated, fair-sitters-1933.js).
        p.fixedY = Number.isFinite(o.y) ? o.y : null;
        // T-4319 (H34): and the seat's reference they sit at (their whole figure's standY), so a body
        // with a seated frame sits on it (seatedAt); `y` stays theirs where it has none.
        p.seatY = Number.isFinite(o.seat) ? o.seat : null;
        p.task = o.task ?? null;
        p.taskSite = o.taskSite ?? null;   // T-4390: the counter or window they work at
        // T-4390: the height of the boards under one standing on a stage the ground's reading leaves out.
        p.floorY = Number.isFinite(o.floor) ? o.floor : null;
        p.outfitPin = o.outfitPin;
        p.load = LOADS[o.load] ? o.load : null;
        // T-4172 (L9): a haul to and fro is carried one way (from its place to the pile) and walked back empty.
        p.ladenOut = o.laden === 'out';
        // T-3553: listed again while dissolving out (held, then let back): back in where they are.
        if (p.fading) { p.fading = false; p.gone = false; }
        if (p.going) {
          // T-3553: on their way in, their hour has them out again: back out from where they are
          // (T-4321: back through their doorway if they are at it or past it).
          const through = !cut && backOut(p);
          const down = !cut && !through ? backDown(p) : null;
          p.going = null; p.gone = false;
          if (!cut && !through) setLead(p, down ?? [{ e: p.e, n: p.n }]);
        }
        // A new place (the hour moved them): there at once if far off or at a cut; else they
        // walk there from where they are (T-3553).
        if (!p.from || p.from.e !== from.e || p.from.n !== from.n) {
          const was = p.from ? { e: p.e, n: p.n } : null;
          p.from = from; p.e = from.e; p.n = from.n; p.heading = heading; p.rest = heading; p.y = null; p.yWay = null; p.len = null; p.leadCum = null;
          // (T-4321: one coming back out through their doorway keeps that way, and walks on from it.)
          if (was && !cut && p.v > 0 && !p.leadDoor && Math.hypot(was.e - v.e, was.n - v.n) < reach - EDGE_M) setLead(p, [was]);
        }
        if (fresh) arrive(p, o, v, reach, cut);
        const to = o.activity === 'walk' && o.to ? { e: o.to.e + de, n: o.to.n + dn } : null;
        if ((to?.e ?? null) !== (p.to?.e ?? null) || (to?.n ?? null) !== (p.to?.n ?? null)) {
          p.to = to; p.len = null;
          if (!to) { p.e = p.from.e; p.n = p.from.n; p.heading = p.rest; }
        }
      });
    }
    let built = 0;
    // T-3553 (2026-11-29): figures in range are listed too, drawn here only while they wait for
    // a body (one come out of a door near the visitor stands at once), and so one going out of
    // range is drawn here on the frame it goes, not after the next read. One being handed over
    // is drawn by their day's entry until their figure stands, not twice.
    const handing = new Set();
    for (const p of people.values()) if (p.handing) handing.add(p.handing);
    for (const a of humans?.actors ?? []) {
      if (!a || a.disposed || a.indoors || handing.has(a) || humans.isHeld?.(a) || !a.instance?.appearance?.asset_id) continue;
      if (a.inRange && humans.external?.(a.personId) === a) continue;     // a driver on his seat
      if (Math.hypot(a.e - v.e, a.n - v.n) > far) continue;
      if (!a.inRange) built++;
      const p = keep(`a:${a.id}`, () => {
        // T-3553: a figure just built where this layer drew them (`summon` at the crowd's place)
        // takes over the drawing as it stood: no dissolve in after the street one is gone.
        // (Not one the day lists out again this read: that figure is being let go, and the
        // street one is theirs from here.)
        const dk = `d:${a.personId ?? a.id}`, was = seen.has(dk) ? null : people.get(dk);
        const inherit = was && !was.handing && was.v > 0 ? { v: was.v, t: was.t, snap: true } : {};
        if (was && !was.handing) people.delete(dk);
        return { key: a.personId ?? a.id, dressOf: a.instance.appearance.dress_of ?? a.personId ?? a.id,
          assetId: a.instance.appearance.asset_id, built: true, actor: a, phase: hash01(`p:${a.id}`), y: null, yAt: null, ...inherit };
      });
      p.actor = a;
    }
    stats.built = built;
    // Someone being handed over is no longer the day's to list (they are built): kept here until
    // their figure stands.
    const builtNow = new Set();
    for (const a of humans?.actors ?? []) if (a && !a.disposed && a.personId) builtNow.add(a.personId);
    for (const [k, p] of [...people]) {
      if (seen.has(k) || (p.handing && !p.handing.disposed)) continue;
      // T-3553: one drawn whose hour takes them in (or a jaunt's hold out) walks to their door
      // and is gone in its doorway, not taken away where they stand. One now built is their
      // figure's (it stands where they were); one gone at the far edge, or at a cut, just goes.
      if (!p.built && !p.route && !cut && !builtNow.has(p.key) && (p.going || leave(p, v, reach))) {
        if (p.gone && !(p.v > 0)) people.delete(k);
        continue;
      }
      // T-3553: a walker on a loop no longer listed walks the lap they are on out, and is gone at
      // its end (in the building their stretch ends in), not taken away where they are.
      if (p.route && !cut && (p.ending || p.v > 0 || p.walker) && !(p.gone && !(p.v > 0) && !p.walker) && !(p.d >= far - EDGE_M)) {
        p.ending = true;
        continue;
      }
      // T-3553 (the owner, 2026-12-04: "people disappearing"): one drawn and no longer listed with
      // no door to walk in at (a jaunt holding the town back from its stop, an hour taking them
      // off), and not at a cut, dissolves out where they stand over FADE_S, as anyone leaving the
      // tiers does, and is let go once gone: never taken from the street in one frame.
      if (!p.built && !p.route && !cut && !builtNow.has(p.key) && !(p.d >= far - EDGE_M) && (p.fading || p.v > 0)) {
        if (p.fading && !(p.v > 0)) { people.delete(k); continue; }
        p.fading = true; p.gone = true; p.lead = null; p.to = null; p.walk = 0;
        continue;
      }
      if (p.walker) giveBack(p);
      people.delete(k);
    }
    parties.clear();
    for (const p of people.values()) {
      p.partyV = null;
      if (!p.party || !p.route) continue;
      let g = parties.get(p.party.id);
      if (!g) parties.set(p.party.id, g = []);
      g.push(p);
    }
    for (const [id, g] of parties) if (g.length < 2) parties.delete(id);
  }

  /**
   * T-4322 (People H37, "make groups respond to one another"): a party walks together. Once a
   * frame, before anyone is moved, each party's members are given one pace (group-pace.js
   * `partySpeeds`): how far along each has come (laps and ground, as a share of their own way, so
   * lanes a little longer or shorter across the walk keep level), less the gap their place in the
   * party keeps behind the first (`partyGap`: in single file within PARTY.ease_m of the doors,
   * abreast and in ranks on the walk between), with the slowing spacing gives each (`paceK`). The
   * party goes at its slowest one's pace; one behind catches up and one ahead eases off. A figure
   * walking for one of them (crowd-walkers.js) is given the same pace (its path's `speed`). One
   * further than PARTY_JOIN_M from the rest of their party (listed late, at the edge of a read) walks
   * alone rather than holding the others back.
   */
  /**
   * T-4322 (round 13): who walks behind whom (KEEP_BEHIND). Each walker on a way (alone, or a
   * party as one) that has strangers going its way just before it on the walk is given their pace
   * (`followV`, less inside `follow_m`); one just laid at a cut inside another party (`settle`)
   * is put back along its way out of them instead. Once a frame, before anyone is moved.
   */
  function keepBehind() {
    const K = KEEP_BEHIND, units = new Map(), grid = new Map();
    const cellOf = (e, n) => `${Math.floor(e / K.cell_m)},${Math.floor(n / K.cell_m)}`;
    for (const p of people.values()) {
      p.followV = null; p.followK = 1;
      if (!p.route || p.gone || p.unseen || p.pivot > 0 || p.sAt == null || !(p.d < K.reach_m) || !Number.isFinite(p.e) || !Number.isFinite(p.heading)) continue;
      const id = p.party?.id && parties.has(p.party.id) ? p.party.id : `1:${p.key}`;
      let u = units.get(id);
      if (!u) units.set(id, u = { id, ms: [], e: 0, n: 0, whole: false, settle: false });
      const r = (p.heading * Math.PI) / 180;
      p.kbE = Math.sin(r); p.kbN = Math.cos(r);
      u.ms.push(p); u.e += p.e; u.n += p.n;
      if (p.walker) u.whole = true;
      // (Laid at a cut: open to being put back for its first moments, till its party has formed.)
      // (A frame or two on, once its party stands in its places.)
      if (p.settle) { p.settleAt ??= clock; if (clock - p.settleAt > K.settle_s) p.settle = false; else { u.settle = true; u.settled = clock - p.settleAt >= 0.1; } }
      const c = cellOf(p.e, p.n);
      (grid.get(c) ?? grid.set(c, []).get(c)).push(p);
    }
    for (const u of units.values()) { u.e /= u.ms.length; u.n /= u.ms.length; u.v = u.ms[0].pace ?? PACE_M_S; }
    // Strangers on one another's lane, going the same way: for each unit, each other unit near it,
    // how far before it (the least, `gap`) and behind it (the most, `last`) any of them is.
    const meets = new Map();
    for (const u of units.values()) {
      for (const p of u.ms) {
        const i0 = Math.floor(p.e / K.cell_m), j0 = Math.floor(p.n / K.cell_m);
        for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of grid.get(`${i},${j}`) ?? []) {
          const qid = q.party?.id && parties.has(q.party.id) ? q.party.id : `1:${q.key}`;
          if (qid === u.id || p.kbE * q.kbE + p.kbN * q.kbN < K.same_way) continue;
          const de = q.e - p.e, dn = q.n - p.n, along = de * p.kbE + dn * p.kbN, across = Math.abs(de * p.kbN - dn * p.kbE);
          if (across >= K.lane_m || along >= K.ahead_m || along <= -K.ahead_m) continue;
          const o = units.get(qid);
          if (!o) continue;
          let m = meets.get(u.id);
          if (!m) meets.set(u.id, m = new Map());
          const was = m.get(qid);
          if (!was) m.set(qid, { o, gap: along, last: along, dir: [p.kbE, p.kbN] });
          else { was.gap = Math.min(was.gap, along); was.last = Math.max(was.last, along); }
        }
      }
    }
    // Of two, the one further on leads; where they are in among each other (each has one of the
    // other before and behind it), the fewer give way (one alone steps back out of a party).
    const before = new Map();
    for (const [uid, m] of meets) {
      const u = units.get(uid);
      for (const { o, gap, last, dir } of m.values()) {
        const ahead = (o.e - u.e) * dir[0] + (o.n - u.n) * dir[1] > 0;
        const among = gap < 0 && last > 0;
        const follows = among && o.ms.length !== u.ms.length ? u.ms.length < o.ms.length : ahead;
        if (!follows) continue;
        const was = before.get(uid);
        if (!was || gap < was.gap) before.set(uid, { o, gap });
      }
    }
    // Their paces, the one in front first (a file of three keeps the first's).
    const done = new Set();
    const paceOf = (u, depth = 0) => {
      if (done.has(u.id) || depth > 6) return u.v;
      done.add(u.id);
      const b = before.get(u.id);
      if (!b) return u.v;
      const lead = paceOf(b.o, depth + 1);
      const k = b.gap <= 0 ? K.slow : b.gap < K.follow_m ? K.slow + (1 - K.slow) * (b.gap / K.follow_m) : 1;
      u.cap = Math.min(u.v, lead * k);
      if (u.cap < u.v - 1e-6) u.v = u.cap; else u.cap = null;
      return u.v;
    };
    for (const u of units.values()) paceOf(u);
    for (const u of units.values()) {
      const b = before.get(u.id);
      // Laid inside them at a cut, before anyone saw it walk: back along its way, out of them.
      if (b && u.settle && u.settled && !u.whole && b.gap < K.follow_m) {
        const back = K.follow_m - b.gap;
        if (u.ms.every((p) => p.s >= back)) { for (const p of u.ms) { p.s -= back; p.leg = 0; p.settle = false; } u.cap = null; }
      }
      for (const p of u.ms) {
        if (u.cap == null) continue;
        p.followV = u.cap;
        p.followK = Math.min(1, u.cap / Math.max(1e-3, p.pace ?? PACE_M_S));
      }
    }
  }

  function paceParties() {
    for (const g of parties.values()) {
      let ref = 0, n = 0, w = 1;
      const rows = [];
      for (const p of g) {
        if (!p.route || p.gone || p.unseen || !(p.cum?.length > 1)) { p.partyV = null; continue; }
        const len = p.cum[p.cum.length - 1];
        if (!(len > 1)) { p.partyV = null; continue; }
        const s = p.walker && !p.walker.standing && p.walker.actor && !p.walker.gone ? walkers.progress(p.walker) : p.s;
        const lf = p.returnPath ? -Infinity : p.cum[Math.min(2, p.cum.length - 1)], lt = p.returnPath ? Infinity : p.cum[Math.max(0, p.cum.length - 3)];
        w = Math.min(w, formationWeight(s - lf, lt - s));
        ref += len; n++;
        rows.push({ p, share: (p.laps ?? 0) + s / len });
      }
      if (n < 2) { for (const r of rows) r.p.partyV = null; continue; }
      ref /= n;
      for (const r of rows) {
        const k = r.p.walker?.actor ? r.p.walker.actor.paceK ?? 1 : r.p.spacing?.paceK ?? 1;
        Object.assign(r, { along: r.share * ref, gap: partyGap(r.p.party, w), k });
      }
      const at = rows.map((r) => r.along + r.gap).sort((a, b) => a - b), mid = at[at.length >> 1];
      const close = rows.filter((r) => Math.abs(r.along + r.gap - mid) <= PARTY_JOIN_M);
      for (const r of rows) r.p.partyV = null;
      if (close.length < 2) continue;
      // (T-4322 round 13: behind strangers on the walk, at their pace: keepBehind.)
      const v = partySpeeds(close, Math.min(close[0].p.pace ?? PACE_M_S, close[0].p.followV ?? Infinity));
      close.forEach((r, i) => {
        r.p.partyV = v[i];
        const path = r.p.walker?.actor?.path;
        if (path && !path.arrived) path.speed = pathSpeedFor(v[i], r.p.walker.actor.paceK ?? 1);
      });
    }
  }

  /** T-3553: walk `p` along `points` (then on to `p.from`) from now, at a walker's pace. */
  function setLead(p, points) {
    p.leadDoor = null;
    p.lead = points.filter((q) => q && Number.isFinite(q.e) && Number.isFinite(q.n));
    p.leadT0 = clock; p.leadCum = null;
    if (!p.lead.length) p.lead = null;
  }
  /**
   * T-3553: someone new to the layer. Let go by their figure just now: drawn on from where it
   * stood, at once. Else, between cuts and well inside the far edge, out of their own door: from
   * its leaf, down its step, on to their place, dissolving in on the doorstep.
   */
  function arrive(p, o, v, far, cut) {
    const last = days?.lastOut?.(o.person) ?? null;
    if (last && Number.isFinite(last.e) && Number.isFinite(last.n)) {
      p.e = last.e; p.n = last.n; p.heading = last.heading_deg ?? p.heading; p.snap = true;
      if (Math.hypot(last.e - p.from.e, last.n - p.from.n) > 0.3) setLead(p, [{ e: last.e, n: last.n }]);
      return;
    }
    if (cut || Math.hypot(p.from.e - v.e, p.from.n - v.n) >= far - EDGE_M) return;
    const door = days?.doorFor?.(o.person, p.from) ?? null;
    if (!door || Math.hypot(door.step.e - p.from.e, door.step.n - p.from.n) > DOOR_WALK_M) return;
    p.door = door;
    // T-4321: drawn whole behind a doorway that opens, out once it stands open.
    const way = doorWayOf(door);
    if (way) {
      const back = [...way.pts].reverse();
      p.e = back[0].e; p.n = back[0].n; p.snap = true;
      setLead(p, back);
      p.leadDoor = { opens: way.opens, stop: 0, leafAt: back.length - 1 - way.leafAt, held: false, seen: clock, out: true };
      return;
    }
    p.e = door.leaf.e; p.n = door.leaf.n;
    setLead(p, [door.leaf, door.step]);
  }
  /** T-4321: a door's way to walk through (doorWayFor), with this layer's ground. */
  const doorWayOf = (door) => doorWayFor(door?.opens);
  /** T-4321: who holds which doorway: person -> pass (let go by `sweepDoors`). */
  const doorHolds = new Map();
  /**
   * T-4321: one frame of one on a doorway's way, walking `points` from `t0` (their door `d`): it is
   * held as they come within DOOR_OPEN_AHEAD_M of the stop, they stand at the stop till it is open
   * (the t0 to walk from is returned), and coming out it is let go DOOR_SHUT_PAST_M past the leaf.
   */
  function atDoorway(p, points, t0, cumKey, d) {
    const cum = cumOf(p, points, cumKey);
    const stop = cum[Math.min(d.stop, cum.length - 1)], s = (clock - t0) * PACE_M_S;
    d.seen = clock;
    if (d.done) return t0;
    if (!d.held && s >= stop - DOOR_OPEN_AHEAD_M) { d.opens.hold(p); d.held = true; doorHolds.set(p, d.opens); }
    if (s > stop && !d.opens.isOpen()) return clock - stop / PACE_M_S;
    if (d.out && s > cum[Math.min(d.leafAt, cum.length - 1)] + DOOR_SHUT_PAST_M) { d.done = true; letDoor(p); }
    return t0;
  }
  function letDoor(p) {
    const pass = doorHolds.get(p);
    if (pass) { pass.release(p); doorHolds.delete(p); }
  }
  /** T-4321: each frame, a door held by one no longer on its way (gone, listed again elsewhere, let
   *  go, or not placed for a second) is let go, so no doorway stands open with nobody in it. */
  function sweepDoors() {
    for (const [p, pass] of doorHolds) {
      const d = p.going?.door ?? p.leadDoor;
      if (people.get(`d:${p.key}`) !== p || !d || d.opens !== pass || d.done || clock - d.seen > 1) {
        pass.release(p); doorHolds.delete(p);
        if (d && d.opens === pass) d.held = false;
      }
    }
  }
  /**
   * T-4321: one on their way in through a doorway whose hour takes them out again: back out the way
   * they came, through it (held till open) if they are at or past the stop before it.
   */
  function backOut(p) {
    const g = p.going, d = g?.door;
    if (!d) return false;
    const cum = cumOf(p, g.points, 'goingCum');
    const s = Math.min((clock - g.t0) * PACE_M_S, cum[cum.length - 1]);
    if (s < cum[d.stop]) return false;
    let i = 1;
    while (i < cum.length - 1 && cum[i] <= s) i++;
    // (Back down the whole way, its steps at their heights, not straight to their place from its stop.)
    const back = [{ e: p.e, n: p.n, y: p.yWay ?? null }, ...g.points.slice(1, i).reverse()];
    const leafAt = d.leafAt < i ? i - d.leafAt : 0;
    setLead(p, back);
    p.leadDoor = { opens: d.opens, stop: 0, leafAt, held: false, seen: clock, out: true };
    return true;
  }
  /**
   * T-4321: one on their way in, short of the stop, whose hour takes them out again: back down the
   * way they came (its steps at their heights), not straight to their place from halfway up.
   */
  function backDown(p) {
    const g = p.going;
    if (!g?.door) return null;
    const cum = cumOf(p, g.points, 'goingCum');
    const s = Math.min((clock - g.t0) * PACE_M_S, cum[cum.length - 1]);
    let i = 1;
    while (i < cum.length - 1 && cum[i] <= s) i++;
    return [{ e: p.e, n: p.n, y: p.yWay ?? null }, ...g.points.slice(1, i).reverse()];
  }
  /** T-3553: one no longer listed walks to their door and in, if it is near and in sight: true if so. */
  function leave(p, v, far) {
    if (!(p.v > 0) || Math.hypot(p.e - v.e, p.n - v.n) >= far - EDGE_M) return false;
    const door = p.door ?? days?.doorFor?.(p.key, { e: p.e, n: p.n }) ?? null;
    if (!door || Math.hypot(door.step.e - p.e, door.step.n - p.n) > DOOR_WALK_M) return false;
    p.door = door; p.lead = null; p.leadDoor = null; p.gone = false;
    // T-4321: through a doorway that opens and in behind it, not dissolved on its doorstep.
    const way = doorWayOf(door);
    p.going = way ? { points: [{ e: p.e, n: p.n }, ...way.pts], t0: clock, door: { opens: way.opens, stop: 1 + way.stop, leafAt: 1 + way.leafAt, held: false, seen: clock } }
      : { points: [{ e: p.e, n: p.n }, door.step, door.leaf], t0: clock };
    p.goingCum = null;
    return true;
  }
  /** T-3553: the distance walked to each of `points`, kept on `p[cumKey]`. */
  function cumOf(p, points, cumKey) {
    let cum = p[cumKey];
    if (!cum) {
      cum = [0];
      for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].e - points[i - 1].e, points[i].n - points[i - 1].n));
      p[cumKey] = cum;
    }
    return cum;
  }
  /**
   * T-4321: the height a door's way stands `p` at now (`y`, null off its heights: the ground's).
   * Kept as `yWay` (drawn as standY is) and as their logical height; stepped off the heights onto
   * open ground, their height is read from the ground again, not left at the last tread's.
   */
  function onWayAt(p, y) {
    if (y != null) { p.y = y; p.ye = p.e; p.yn = p.n; } else if (p.yWay != null) p.y = null;
    p.yWay = y;
  }
  /** T-3553: where along `points` one walking from `t0` at PACE_M_S is: false once at the end. */
  function along(p, points, t0, cumKey) {
    const cum = cumOf(p, points, cumKey);
    const s = (clock - t0) * PACE_M_S, len = cum[cum.length - 1];
    if (s >= len) { const q = points[points.length - 1]; p.e = q.e; p.n = q.n; onWayAt(p, q.y ?? null); return false; }
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const a = points[i - 1], b = points[i], seg = cum[i] - cum[i - 1];
    const k = seg > 0 ? (s - cum[i - 1]) / seg : 1;
    p.e = a.e + (b.e - a.e) * k; p.n = a.n + (b.n - a.n) * k;
    // T-4321: on a door's way up its steps, at the way's height there (HumanActor's standY).
    onWayAt(p, a.y != null && b.y != null ? a.y + (b.y - a.y) * k : null);
    if (seg > 0.05) p.heading = ((Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI + 360) % 360;
    p.walk = 1;
    return true;
  }

  /**
   * Where a far walker is at `t` (s): PACE_M_S along from -> to and back, a pause at each end,
   * a function of the clock and their own phase, so only those drawn are ever placed.
   */
  function placeWalker(p, t) {
    // T-4109: where their walk has them, without last frame's step out of a team's way (asideOfTeams).
    if (p.ae || p.an) { p.e -= p.ae ?? 0; p.n -= p.an ?? 0; }
    if (p.route) { placeRoute(p, t); return; }
    // T-3553: on the way in at their door; then gone in its doorway (`gone`: dissolved out there).
    if (p.going) {
      const g = p.going;
      if (g.door) g.t0 = atDoorway(p, g.points, g.t0, 'goingCum', g.door);
      if (!along(p, g.points, g.t0, 'goingCum')) { p.walk = 0; p.gone = true; if (g.door) { g.door.done = true; letDoor(p); } }
      return;
    }
    // T-3553: on the way to their place (out of their door, or on from where they were).
    if (p.lead && p.from) {
      const pts = [...p.lead, p.from];
      if (p.leadDoor) p.leadT0 = atDoorway(p, pts, p.leadT0, 'leadCum', p.leadDoor);
      if (along(p, pts, p.leadT0, 'leadCum')) return;
      if (p.leadDoor) { p.leadDoor.done = true; letDoor(p); p.leadDoor = null; }
      p.lead = null; p.leadCum = null;
      // Their walk to and fro takes up from its start here, not from where the clock had it.
      if (p.to) {
        const len = p.len ?? (p.len = Math.hypot(p.to.e - p.from.e, p.to.n - p.from.n));
        const period = 2 * (len / PACE_M_S + 3 + p.phase * 5);
        p.shift = ((-(t + p.phase * period)) % period + period) % period;
      }
    }
    if (!p.to || !p.from) { p.walk = 0; if (p.rest != null) p.heading = p.rest; return; }
    const len = p.len ?? (p.len = Math.hypot(p.to.e - p.from.e, p.to.n - p.from.n));
    if (len < 0.5) { p.walk = 0; return; }
    const go = len / PACE_M_S, rest = 3 + p.phase * 5, period = 2 * (go + rest);
    let x = (t + (p.shift ?? 0) + p.phase * period) % period;
    let a = p.from, b = p.to;
    if (x >= go + rest) { x -= go + rest; a = p.to; b = p.from; }
    p.laden = a === p.from;
    if (x >= go) {
      // T-3553 (the owner, 2026-12-04: "odd turns"): at the end, they turn round to go back over
      // the last TURN_S of the pause, not in the frame they set off (a half turn in one frame).
      p.e = b.e; p.n = b.n; p.walk = 0;
      const into = (Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI;
      const u = Math.min(1, Math.max(0, (x - go - (rest - TURN_S)) / TURN_S)), w = u * u * (3 - 2 * u);
      p.heading = ((into + (p.phase < 0.5 ? 180 : -180) * w) % 360 + 360) % 360;
      return;
    }
    const k = x / go;
    const pe = p.e, pn = p.n, pt = p.tSolid;
    p.e = a.e + (b.e - a.e) * k; p.n = a.n + (b.n - a.n) * k;
    p.heading = ((Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI + 360) % 360;
    p.walk = 1;
    p.tSolid = t;
    // T-4141: about to walk into a train going by, they wait where they were (their clock held back).
    if (solid && Number.isFinite(pt) && t > pt && Number.isFinite(pe) && intoSolid(p, pe, pn, b.e - a.e, b.n - a.n)) {
      p.shift = (p.shift ?? 0) - (t - pt); p.e = pe; p.n = pn; p.walk = 0;
    }
  }
  /**
   * T-4109 (the owner, 2026-12-08: "a person walks through a horse"): one of this layer's people in
   * a moving team's way (`solid.clearOf`, team-bodies.js) steps out of it, square across its heading
   * (the side they are walking to first), a step at a time, and lets the step go again once it has
   * gone by. Kept as an offset (`ae`, `an`) over where their walk puts them.
   */
  function asideOfTeams(p, dt) {
    let ae = p.ae ?? 0, an = p.an ?? 0;
    if (!solid?.clearOf && !ae && !an) return;
    const to = solid?.clearOf?.(p.e + ae, p.n + an, ASIDE_BODY_M) ?? null;
    if (to) {
      let q = to[0];
      if (p.walk && to.length > 1 && Number.isFinite(p.heading)) {
        const h = p.heading * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h);
        const time = (c) => { const de = c.e - (p.e + ae), dn = c.n - (p.n + an), L = Math.hypot(de, dn) || 1e-6;
          return L / Math.max(0.2, ASIDE_M_S + (p.pace ?? PACE_M_S) * (de * fe + dn * fn) / L); };
        q = time(to[1]) < time(to[0]) ? to[1] : to[0];
      }
      let de = q.e - (p.e + ae), dn = q.n - (p.n + an);
      const L = Math.hypot(de, dn), most = (ASIDE_M_S + (p.walk ? (p.pace ?? PACE_M_S) : 0)) * dt;
      if (L > most) { de *= most / L; dn *= most / L; }
      if (Math.hypot(ae + de, an + dn) <= ASIDE_MAX_M) { ae += de; an += dn; }
    } else if (ae || an) {
      const L = Math.hypot(ae, an), k = Math.max(0, L - ASIDE_RELAX_M_S * dt) / L;
      const re = ae * k, rn = an * k;
      if (!solid?.blocks?.(p.e + re, p.n + rn, ASIDE_BODY_M)) { ae = Math.abs(re) < 1e-4 ? 0 : re; an = Math.abs(rn) < 1e-4 ? 0 : rn; }
    }
    p.ae = ae; p.an = an;
    p.e += ae; p.n += an;
  }
  /** T-4141: whether a step on from (pe, pn) along (de, dn) goes into what the people keep off (and they are not in it). */
  function intoSolid(p, pe, pn, de, dn) {
    const L = Math.hypot(de, dn);
    if (!(L > 0)) return false;
    const e = p.e + (de / L) * SOLID_AHEAD_M, n = p.n + (dn / L) * SOLID_AHEAD_M;
    // T-4109: a function carrying `step` says itself whether the step is refused (a horse team's way).
    try { return solid.step ? !!solid.step(e, n, pe, pn) : !!solid(e, n) && !solid(pe, pn); } catch { return false; }
  }

  /** T-3816: a path to walk one way, again and again: its points and the ground covered to each. */
  function setRoute(p, path) {
    p.route = path; p.spacing = null; p.pivot = 0;
    const cum = new Float32Array(path.length);
    for (let i = 1; i < path.length; i++) cum[i] = cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    p.cum = cum; p.leg = 0; p.from = null; p.to = null; p.y = null; p.s = 0; p.sAt = null;
  }
  /**
   * T-3553 (Kevin, 2026-12-25, South Water Street of 1871: "people in my view generate spawn in
   * front of my eyes like fade in from nowhere"): a walker put on a source's `way`
   * ({ path, returnPath, housed, open }). One whose way has ends begins it at its start, or, `along` (a
   * cut, a source first read), wherever in it they are. One who walks to and fro, or round, on open
   * ground (`returnPath`) has no door to come out of, so is somewhere along it already, and between
   * cuts is not drawn until that is out of the visitor's sight or at the far edge (`unseen`). So is
   * one whose way begins on open ground (`open` [start, end]), who waits at its beginning. One another layer
   * has been drawing further off (`drawnFar`, the 1893 fair's throng) is taken up where they are.
   */
  function takeWay(p, way, along, at = 0) {
    setRoute(p, way.path);
    p.returnPath = way.returnPath; p.housed = way.housed; p.open = way.open; p.next = null;
    p.s = along || p.returnPath ? p.phase * p.cum[p.cum.length - 1] : at;
    // T-4322 (round 13): laid along their way at a cut: put back out of a party there (keepBehind).
    p.settle = !!along; p.settleAt = null;
    if (along) p.unseen = false;
    else if ((p.returnPath && !way.drawnFar) || p.open?.[0]) hide(p);
  }
  /** T-3553: not drawn until the visitor is not looking at where they are to be (`inSight`). */
  function hide(p) { p.unseen = true; p.v = p.tv = 0; }
  /** T-3553: whether one coming or going at (p.e, p.n) would be seen to: before the eye, short of the listing's edge. */
  function inSight(p) {
    if (!seeing || Math.hypot(p.e - eye.x, p.n + eye.z) >= routeReach - EDGE_M) return false;
    sightBall.center.set(p.e, Number.isFinite(p.y) ? p.y + 1 : eye.y, -p.n);
    // (Their height not read yet: taken anywhere near the eye's own, so a wide ball.)
    sightBall.radius = Number.isFinite(p.y) ? SIGHT_PAD_M : SIGHT_PAD_M * 4;
    return sight.intersectsSphere(sightBall);
  }
  /**
   * Where a walker on a one-way loop is at `t`: on along their path at their pace from where they
   * were (`s`, the ground covered this lap), begun again at the start once at its end (on a new
   * stretch, if one waits: `next`), or gone there on their last lap (`ending`). Dissolved out
   * and in at the ends (`loopFade`): over the stretch's ends inside a building (`ends`), else
   * over LOOP_FADE_S; so nobody turns about and nobody pops. T-3553. One to and fro on open ground
   * (`returnPath`) walks on with a new way waiting, or no longer listed, until the visitor is not
   * looking (`inSight`, read with the tiers).
   */
  function placeRoute(p, t) {
    let len = p.cum[p.cum.length - 1];
    if (!(len > 1)) { p.walk = 0; p.loopFade = 1; return; }
    // (One waiting to come in on open ground waits at the beginning of their way.)
    const step = p.sAt == null || (p.unseen && !p.returnPath) ? 0 : Math.max(0, t - p.sAt);
    p.sAt = t;
    const was = solid && step > 0 && Number.isFinite(p.e) ? { s: p.s, e: p.e, n: p.n, leg: p.leg } : null;
    // The feet keep stepping through a half turn. Hold the root at the
    // endpoint until the same angular limits as the drawn body allow it away.
    if (p.pivot > 0) p.pivot = Math.max(0, p.pivot - Math.min(TURN_DEG_S * step, TURN_FRAME_DEG));
    // T-4322: one of a party goes at the party's pace (paceParties: spacing's slowing is in it).
    // T-4322 (round 13): one alone behind strangers on the walk goes at their pace (keepBehind).
    else p.s = (Number.isFinite(p.s) ? p.s : 0) + step * (p.partyV ?? Math.min(p.pace * (p.spacing?.paceK ?? 1), p.followV ?? Infinity));
    if (p.s >= len) {
      if (p.returnPath === p.route) {
        // Round, up one walk and down the other: on past the join, no turn.
        p.s %= len; p.leg = 0; p.laps = (p.laps ?? 0) + 1;
      } else if (p.returnPath) {
        // T-4370: the reverse of a single segment has the same cumulative
        // length. Keep the person, gait phase, height and spacing intact.
        [p.route, p.returnPath] = [p.returnPath, p.route];
        p.s = 0; p.leg = 0; p.pivot = 180; p.laps = (p.laps ?? 0) + 1;
      } else if (p.open?.[1] && p.v > 0 && inSight(p)) {
        // T-3553: no door here to go in at: they stand until the visitor looks away.
        p.s = len;
      } else if (p.ending) { p.s = len; p.gone = true; }
      else {
        p.s -= len; p.spacing = null; p.laps = (p.laps ?? 0) + 1;
        if (p.open?.[0] && !p.next) { p.s = 0; hide(p); }
        if (p.next) { takeWay(p, p.next, false, p.s); p.sAt = t; len = p.cum[p.cum.length - 1]; }
        if (!(len > 1)) { p.walk = 0; p.loopFade = 0; return; }
        p.s %= len;
      }
    }
    const path = p.route, cum = p.cum, s = p.s;
    // The leg they are on, from the last frame's (forward a frame, or round to the start); its
    // heading worked out once a leg, not a frame.
    let i = p.leg > 0 && cum[p.leg - 1] <= s ? p.leg : 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const a = path[i - 1], b = path[i], seg = cum[i] - cum[i - 1];
    // (T-4322: one of a party still inside, waiting their turn through the door, stands at its start.)
    const k = seg > 0 ? Math.max(0, (s - cum[i - 1]) / seg) : 0;
    p.e = a[0] + (b[0] - a[0]) * k; p.n = a[1] + (b[1] - a[1]) * k;
    // T-3887: a path under the street (the river tunnels) carries its own floor as a third
    // coordinate, which the ground under the same e, n (the street over it) is not.
    p.yPath = a.length > 2 && b.length > 2 ? a[2] + (b[2] - a[2]) * k : null;
    if (i !== p.leg) { p.leg = i; p.heading = ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360; }
    p.walk = p.gone || (p.s >= len && p.open?.[1]) ? 0 : 1;
    // T-4141: a step into a train going by is not taken: they wait for it where they stand.
    if (was && !p.gone && was.s < s && intoSolid(p, was.e, was.n, b[0] - a[0], b[1] - a[1])) {
      p.s = was.s; p.e = was.e; p.n = was.n; p.leg = was.leg; p.walk = 0;
    }
    p.loopFade = endFade(p, p.s, len);
  }
  /** How much of one `s` along their way is drawn, for its ends (`loopFade`). */
  function endFade(p, s, len = p.cum[p.cum.length - 1]) {
    if (p.returnPath) return 1;
    const edge = Math.min(p.open?.[0] ? Infinity : s, p.open?.[1] && !p.gone ? Infinity : len - s);
    return Math.max(0, Math.min(1, p.ends > 0 ? edge / p.ends : edge / (p.pace * LOOP_FADE_S)));
  }

  // T-3816: the loads, one instanced piece a kind, made when first wanted. The 1871 smooth sweep:
  // a kind carried within LOAD_NEAR_M at Full or Balanced is drawn by a second, finer piece (its own
  // draw, `crowd_load_<kind>_near`), so the few near enough to show their facets are round and the
  // many far off cost what they did.
  const loads = new Map();          // kind (or kind:near) -> { mesh, count }
  const loadFar = {};               // T-4319: kind -> metres drawn (loadReach), for the lens below
  let loadPx = 0;
  function loadMesh(kind, near = false) {
    const key = near ? `${kind}:near` : kind;
    let l = loads.get(key);
    if (l) return l;
    const spec = LOADS[kind], caps = CAPS[tier] ?? CAPS.full, cap = near ? caps.mid : caps.mid + Math.round(caps.far / 3);
    const geometry = loadGeometry(kind, near ? 'fine' : 'coarse');
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: kind === 'trunk' });
    material.name = `crowd_load_${kind}`;
    material.onBeforeCompile = glowFragment;
    material.customProgramCacheKey = () => 'crowd-load-v1|figure-light-v1';
    const mesh = new THREE.InstancedMesh(geometry, material, cap);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.count = 0; mesh.name = near ? `crowd_load_${kind}_near` : `crowd_load_${kind}`; mesh.frustumCulled = false;
    mesh.raycast = () => {}; shadeCrowdMesh(mesh, 'load');  // T-4323: takes the sun's shade, casts none
    group.add(mesh);
    l = { mesh, cap, spec };
    loads.set(key, l);
    return l;
  }
  const loadQ = new THREE.Quaternion(), loadP = new THREE.Vector3(), loadS = new THREE.Vector3(1, 1, 1), loadC = new THREE.Color();

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), w3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const eye = new THREE.Vector3(), sortEye = new THREE.Vector3();
  const order = [], ranked = [];
  const forward = new THREE.Vector3(), facing = new THREE.Vector3();
  // T-3553: what the eye has before it, as of the last sort (inSight), and how far the sources list.
  const sight = new THREE.Frustum(), sightOf = new THREE.Matrix4(), sightBall = new THREE.Sphere();
  let routeReach = Infinity, seeing = false;
  const frustum = new THREE.Frustum(), bounds = new THREE.Sphere(new THREE.Vector3(), 2);
  function inView(p) {
    bounds.center.set(p.e, p.yd + 1, -p.n);
    return frustum.intersectsSphere(bounds);
  }
  // Give people ahead the best models when the street fills. Keep a margin around the
  // view for turns, full priority within arm's reach, and distance order for sound, assets
  // and far cards. Looking straight down (or a camera without a bearing) is radial.
  let viewEdge = 0, directional = false;
  function rank(e, n, d, p) {
    // Keep a ticket or counter attendant in the detailed set when a
    // party walks between the visitor and the window.
    if (p.wholeNear && p.outfitPin && d <= 6) return d - 6;
    if (!directional || d <= 6) return d;
    const dot = ((e - eye.x) * forward.x - (n + eye.z) * forward.z) / d;
    // Within the view, break close contests in favour of whoever the visitor
    // is facing. Keep a person at arm's length ahead of every distant one.
    const centre = Math.max(0, (dot - viewEdge) / (1 - viewEdge));
    return d + (d - 6) * (Math.min(1, Math.max(0, (viewEdge - dot) * 2)) - 0.15 * centre);
  }

  // Distance hysteresis (tt) and a shortage of shared bodies are separate. A body
  // being retired keeps its slot through the dissolve. A newcomer stays on its card
  // until a slot is free. Within a few metres of a tie keep the current occupant.
  function allotBodies({ mid, overlap }, still) {
    const target = mid - overlap + EXTRA_MID * headroom.level;
    let free = target + overlap;
    // A reduced limit still leaves rows for people finishing a visible fade.
    // A card far behind the eye can take over immediately. A visible retiree
    // keeps its slot for the whole dissolve, including the padded screen edge.
    const wanted = Math.min(target, ranked.length);
    for (let i = wanted; i < ranked.length; i++) {
      const p = ranked[i];
      if (p.slot && directional && p.body?.baked && cardsReady()
        && (p.e - eye.x) * forward.x - (p.n + eye.z) * forward.z < -3) p.slot = false;
    }
    for (const p of order) {
      if (!still && p.slot && p.t < 1 && p.v > 0) free--;
      else p.slot = false;
      p.card = 1;
    }
    for (let i = 0; i < wanted; i++) {
      const p = ranked[i];
      if (!p.slot && free <= 0) continue;
      if (!p.slot) free--;
      p.slot = true;
      p.card = 0;
    }
    for (const p of order) if (!p.slot) p.t = 1;
  }
  // Route walkers live outside humans.actors. Include the near ones even when
  // the detail budget leaves them drawn by the crowd instead of a whole figure.
  const spacing = [];
  let sortAt = -Infinity;
  // A held frame (no time passing: the scene paused, a menu open) changes nothing at all, once
  // the layer has drawn: no reading, no loading or baking, no new mesh, no write. A paused
  // scene is still (the smoke's restore captures wait for one); the town resumes with it.
  let wrote = false;
  let frameNo = 0, lastFar = 0, drawNo = 0, cardNo = 0;
  // T-4178, HARNESS ONLY (setHeld): a held frame still reads and draws the people a visitor
  // standing here would see, settled where the held clock puts them (no fade, no hand-over to
  // whole figures, no time passing), so a critic's frozen frame is not an empty street.
  let heldDraw = false;

  /**
   * Where `k` people out at one point (a household at its door, a company at its muster) stand:
   * offsets { de, dn, heading } in a ring about it, turned in. T-3553 (the owner, 2026-12-04:
   * people "walking through objects or walls"): never inside a building (`standable`): rings
   * that cross a wall stand back from it on the open side, or else fill those further out
   * there, as a crowd at a door stands.
   * Kept per point and number, so a read lays them out once.
   */
  const standCache = new Map();
  function standAbout(at, k, seed) {
    const key = `${at.e.toFixed(2)},${at.n.toFixed(2)},${k}`;
    if (standCache.has(key)) return standCache.get(key);
    const r0 = Math.max(0.6, 0.75 / (2 * Math.sin(Math.PI / k)));
    const base = hash01(`ring:${seed}`) * Math.PI * 2;
    const ring = (r, m, b0) => Array.from({ length: m }, (_, i) => { const b = b0 + (Math.PI * 2 * i) / m; return { de: r * Math.sin(b), dn: r * Math.cos(b), heading: ((b * 180) / Math.PI + 180) % 360 }; });
    let out = ring(r0, k, base);
    const ok = (q) => !standable || standable(at.e + q.de, at.n + q.dn);
    if (standable && !out.every(ok)) {
      // The whole ring stood back from the wall, on the open side, when it fits there.
      let ae = 0, an = 0;
      for (const q of out) if (!ok(q)) { ae += q.de; an += q.dn; }
      const len = Math.hypot(ae, an);
      if (len > 1e-6) {
        for (let d = 0.5; d <= r0 + 1.5; d += 0.5) {
          const se = (-ae / len) * d, sn = (-an / len) * d;
          const moved = out.map((q) => ({ de: q.de + se, dn: q.dn + sn, heading: q.heading }));
          if (moved.every(ok)) { standCache.set(key, moved); return moved; }
        }
      }
    }
    if (standable && !out.every(ok)) {
      const got = [];
      for (let r = 0.6, j = 0; got.length < k && r < 12; r += 0.75, j++) {
        for (const q of ring(r, Math.max(3, Math.floor((2 * Math.PI * r) / 0.75)), base + j * 0.37)) if (got.length < k && ok(q)) got.push(q);
      }
      if (got.length === k) out = got;
    }
    if (standCache.size > 4000) standCache.clear();
    standCache.set(key, out);
    return out;
  }

  const layer = {
    group,
    stats,
    get tier() { return tier; },
    get shown() { return shown; },
    setShown(on) { shown = on !== false; group.visible = shown; return shown; },
    /** T-3816: the fire's light on the crowd (0..1 of the burning district's glow; 0 when out). */
    setGlow(k = 0, toward = null) {
      // `toward` ({ x, z }, world): the way the fire lies from the eye, or null (the light even).
      // T-4323: the one glow every street figure takes too (figure-glow.js).
      return setFireGlow(k, toward);
    },
    setTier(next) {
      if (!CAPS[next] || next === tier) return false;
      for (const p of people.values()) if (p.walker) giveBack(p);
      tier = next; headroom.reset();
      // Bodies are clustered per detail: made again at the new one's cell.
      for (const b of bodies.values()) dropBody(b);
      bodies.clear();
      for (const p of people.values()) { p.body = null; p.slot = false; }
      disposeAtlas();
      // T-3816: the loads' caps are the tier's.
      for (const l of loads.values()) { group.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.material.dispose(); l.mesh.dispose?.(); }
      loads.clear();
      readAt = -Infinity;
      return true;
    },
    spacingActors() { return shown && group.visible && !disposed ? spacing : null; },
    /** T-4141: what the people keep off, `(e, n) => boolean` (a train going by), or null. */
    setSolid(fn) { solid = typeof fn === 'function' ? fn : null; },
    /** T-3816: another source of people out (`{ outdoors(v, within, limit) }`); returns its remover. */
    addSource(src) {
      if (!src) return () => {};
      sources.add(src); readAt = -Infinity;
      for (const [id, band] of Object.entries(src.bands ?? {})) if (band && !bandHint.has(id)) bandHint.set(id, band);
      return () => { if (sources.delete(src)) readAt = -Infinity; };
    },
    /** T-4425: a source's list changed (one of its people now drawn whole elsewhere): read again next frame. */
    refresh() { readAt = -Infinity; },
    /**
     * T-4178, HARNESS ONLY: draw on held frames (the clock stopped) as on a running one, every
     * fade settled at once and nobody handed to a whole figure, so a held frame shows the
     * street as a visitor stopped there sees it, the same every time. `census().waiting`
     * counts those drawn but not yet on screen (a body or a card still loading); a harness
     * waits for 0. Never set by the application.
     */
    setHeld(on) { heldDraw = !!on; sortAt = -Infinity; return heldDraw; },
    /** Whether person `id` (a carded person not built) is drawn by this layer now. */
    draws(id) { const p = people.get(`d:${id}`); return !!p && p.v > 0 && p.coarseWeight !== 0; },
    /**
     * T-3553: where this layer draws person `id` now ({ e, n, heading_deg }), or null when it
     * does not (not drawn, or on their way in at their door): a figure built for them stands here.
     */
    placeOf(id) {
      const p = people.get(`d:${id}`);
      return p && p.v > 0 && p.coarseWeight !== 0 && !p.going && !p.leadDoor && !p.route ? { e: p.e, n: p.n, heading_deg: p.heading ?? 0 } : null;
    },
    /** T-4109: everyone drawn now within `r` m of (e, n), where they are drawn, for the harness. */
    near(e, n, r = 30) {
      const out = [];
      for (const p of people.values()) if (p.v > 0 && p.coarseWeight !== 0 && !p.gone && Math.abs(p.e - e) < r && Math.abs(p.n - n) < r) out.push({ key: p.key, e: p.e, n: p.n, walk: p.walk ?? 0, fade: p.loopFade ?? 1 });
      return out;
    },
    /** T-3816: the nearest `n` drawn now (where, how far, the weights), for the harness. */
    sample(n = 5, { exact = false } = {}) {
      // (T-4321: `exact`, for a harness measuring feet on a stair: e, n and yd as they are, not rounded.)
      const r = (x, k) => (exact ? x : +x.toFixed(k));
      return order.slice(0, n).map((p) => ({ key: p.key, e: r(p.e, 1), n: r(p.n, 1), y: p.y == null ? null : r(p.y, 2), yd: p.yd == null ? null : r(p.yd, 2), d: +(p.d ?? -1).toFixed(1),
        wm: +(p.wm ?? 0).toFixed(2), wf: +(p.wf ?? 0).toFixed(2), body: p.body?.status ?? null, baked: !!p.body?.baked, fade: p.loopFade ?? null,
        built: !!p.built, seat: p.seatNow ?? null, walker: p.walker ? (walkers.shown(p.walker) ? 'shown' : 'waiting') : null, actor: p.actor?.id ?? null, handing: p.handing?.id ?? null, refused: p.refused ?? null, going: !!p.going, gone: !!p.gone,
        door: !!(p.going?.door || p.leadDoor),
        // T-4322 (round 12): where in their stride they are (0-1; null before it is first set).
        cycle: Number.isFinite(p.cycle) ? r(p.cycle, 3) : null,
        // T-4322 (round 13): the pace of strangers before them they keep to (keepBehind; null: their own).
        follow: p.followV == null ? null : r(p.followV, 2) }));
    },
    /** T-3865: the people this layer draws within `radius` m of the eye, each counted 1 - d/radius
     *  (`people`), and of those the ones running (`runners`), for the crowd's sound (city-audio.js). */
    heard(radius = 40) {
      let people = 0, runners = 0;
      for (const p of order) {
        if (!(p.d < radius)) break;
        if (!(p.v > 0)) continue;
        const w = 1 - p.d / radius;
        people += w; if (p.kind === 'run') runners += w;
      }
      return { people, runners };
    },
    // Observe the town pass before any full-screen effects replace its counters.
    observeFrame(dt, triangles, calls, budget, native, ultra) {
      if (tier !== 'full' || !group.visible || heldDraw) return;
      if (!headroom.level && order.length < CAPS.full.mid) return;
      headroom.observe(dt, triangles, calls, budget, native, ultra);
    },
    /** What the crowd holds now, for the smoke and the measurements. */
    census() {
      let tris = 0, bytes = 0;
      for (const b of bodies.values()) if (b.body) { tris += b.body.triangles * (b.mesh?.count ?? 0); bytes += b.body.vatBytes + b.body.reps * 60 + b.body.triangles * 6 + (b.dress?.image.data.byteLength ?? 0); }
      if (atlas) bytes += Math.round(atlas.width * atlas.height * 4 * 4 / 3);
      if (maskAtlas) bytes += Math.round(maskAtlas.width * maskAtlas.height * 4 * 4 / 3);
      return { ...stats, detailStep: headroom.level, walkersNow: walkers?.count ?? 0, midTriangles: tris, bytes, bodiesReady: [...bodies.values()].filter((b) => b.status === 'ready').length,
        problemsLast: problems.filter((x) => /^crowd/.test(x)).slice(-2), bodyStates: [...bodies.values()].reduce((o, b) => { o[b.status] = (o[b.status] ?? 0) + 1; return o; }, {}),
        atlas: atlas ? [atlas.width, atlas.height] : null, cardPoses: layout ? { walk: layout.walk, run: layout.run, seat: layout.seat, poses: layout.poses } : null, seated: nSeated, tier };
    },
    update(dt, camera, visitor = null) {
      if (disposed) return;
      const t0 = performance.now();
      const previousClock = clock;
      clock += Math.max(0, dt || 0);
      if (doorHolds.size) sweepDoors();
      const showPeople = shown && humans?.shown !== false;
      group.visible = showPeople;
      // T-3553: the walkers' figures go with the crowd: given back while it is not drawn.
      const showWalkers = showPeople && !!camera;
      if (!showWalkers && walkers?.count) for (const p of people.values()) if (p.walker) giveBack(p);
      if (!showPeople || !camera) { spacing.length = 0; return; }
      const still = heldDraw && !(dt > 0);
      // T-4614: the fades' grain is dealt afresh each frame the crowd moves (DITHER_GLSL).
      if (dt > 0) CROWD_GRAIN.value = (CROWD_GRAIN.value + 1) % CROWD_GRAIN_STEPS;
      if (!(dt > 0) && wrote && !still) return;
      camera.getWorldPosition ? camera.getWorldPosition(eye) : eye.copy(camera.position);
      const v = visitor && Number.isFinite(visitor.e) ? { e: visitor.e, n: visitor.n } : { e: eye.x, n: -eye.z };
      // A figure let go back to the crowd is drawn again at once, from its day.
      if ((days?.handedBack ?? 0) !== handedBack) { handedBack = days.handedBack; readAt = -Infinity; }
      // T-3553 (the owner, 2026-12-04: "people disappearing"): a clock set (a jaunt stop's hour, a
      // date chosen) is read on the frame it lands, with the light: the town stood on in the old
      // hour for up to READ_S after the sky had changed, then was re-placed all at once.
      const now = days?.when ?? null;
      const clockSet = !!now && !!readWhen && ((now.date ?? null) !== (readWhen.date ?? null)
        || (Number.isFinite(now.hour) && Number.isFinite(readWhen.hour) && Math.abs(now.hour - readWhen.hour) > CUT_H));
      if (clockSet || clock - readAt > READ_S || !readFrom || Math.hypot(v.e - readFrom.e, v.n - readFrom.n) > READ_MOVE_M) {
        const r0 = performance.now();
        read(v); sortAt = -Infinity;
        stats.readMs = performance.now() - r0;
      }
      const f0 = performance.now();
      const caps = CAPS[tier] ?? CAPS.full;
      const midFar = (MID[tier] ?? MID.full)[1];
      // Who is in a tier, nearest first, read again every SORT_S (or once the eye has moved
      // SORT_MOVE_M); the fades themselves run every frame, in time.
      // A turn can expose a whole new street without moving a metre. Start
      // its hand-off now, with a throttle for continuous mouse movement.
      facing.set(0, 0, 0);
      camera.getWorldDirection?.(facing);
      facing.y = 0;
      const aimed = facing.lengthSq() > 0.1 && !visitor?.flying;
      facing.normalize();
      const turned = aimed && directional && facing.dot(forward) < 0.96 && clock - sortAt >= 0.12;
      const sorted = still || turned || clock - sortAt > SORT_S || Math.abs(eye.x - sortEye.x) + Math.abs(eye.z - sortEye.z) > SORT_MOVE_M;
      if (sorted) {
        sortAt = clock; sortEye.copy(eye);
        order.length = 0; ranked.length = 0;
        directional = aimed;
        forward.copy(facing);
        const halfFov = Math.atan(Math.tan((camera.fov ?? 60) * Math.PI / 360) * (camera.aspect ?? 1));
        viewEdge = Math.cos(halfFov + 0.2);
        const keeping = humans?.crowdKept != null && typeof humans.keeps === 'function';
        camera.updateMatrixWorld?.();
        seeing = !!(camera.projectionMatrix && camera.matrixWorld);
        if (seeing) sight.setFromProjectionMatrix(sightOf.multiplyMatrices(camera.projectionMatrix, sightOf.copy(camera.matrixWorld).invert()));
        for (const p of people.values()) {
          let waiting = false;
          if (p.walker && walkers.shown(p.walker)) atFigure(p);
          // T-3553: one with no door at the end of their way who is wanted here no longer, or on a
          // new one, goes when the visitor is not looking, not at the end of a lap.
          if ((p.returnPath || p.open?.[1]) && (p.ending || p.next) && !p.gone && (p.unseen || !inSight(p))) {
            if (p.walker) giveBack(p, previousClock);
            if (p.ending) { p.gone = true; p.v = 0; } else { takeWay(p, p.next, false); placeRoute(p, clock); }
          }
          // T-3553: one walking as their whole figure: drawn by it once it stands; given back past
          // WALKER_BACK_M, at their stretch's end (to come and go there as before), or on a new one.
          if (p.walker) {
            const w = p.walker, a = w.actor;
            const dw = a && !a.disposed ? Math.hypot(a.e - eye.x, a.n + eye.z) : Infinity;
            const len = p.route ? p.cum[p.cum.length - 1] : 0;
            // A fair promenade doubles back on open pavement. Keep the same
            // actor through the turn instead of reverting to a coarse body
            // for the last three metres and then building a new actor.
            const shuttle = !!p.returnPath && (p.wholeNear || p.returnPath === p.route);
            if (shuttle && a && !a.disposed && walkers.arrived(w) && !w.pause && dw <= WALKER_BACK_M
                && a.walkPath(p.returnPath.map(([e, n]) => ({ e, n })), { speed: p.pace })) {
              [p.route, p.returnPath] = [p.returnPath, p.route];
              w.route = p.route; w.along = 0;
              p.s = 0;
            }
            const left = a && p.route && !walkers.arrived(w) ? len - walkers.progress(w) : 0;
            // T-4185: one standing is given back as they leave their place (walked in, out, or on).
            const moved = w.standing && (p.route || p.lead || p.to || p.going || p.gone || p.fading
              || Math.hypot(p.e - w.at.e, p.n - w.at.n) > 0.5);
            if (w.standing ? (moved || w.gone || !a || a.disposed || dw > WALKER_BACK_M || !showWalkers)
              : (!p.route || w.gone || !a || a.disposed || dw > WALKER_BACK_M || (!shuttle && left < (p.housed ? WALKER_DOOR_M : WALKER_END_M) && !(p.open?.[1] && inSight(p))) || !showWalkers)) giveBack(p, previousClock);
            else if (walkers.shown(w)) { p.d = dw; p.viewRank = rank(a.e, a.n, dw, p); p.slot = false; p.tv = 0; p.v = 0; p.wm = 0; p.wf = 0; continue; }
            else waiting = true;
          }
          if (p.built) {
            const a = p.actor;
            if (!a || a.disposed || a.indoors || humans.isHeld?.(a) || figureDrawn(a)) { p.tv = 0; p.v = 0; p.byFigure = !!a && figureDrawn(a); continue; }
            // T-3553 (owner, 2026-11-23, flying: a maid "appears and disappears on her route"):
            // in range with no body yet, they are drawn here as anyone not built is, until it stands.
            // T-3553 (the owner, 2026-12-04: "people disappearing"): and one inside its drawing
            // range whose figure has not yet looked again (humans.js reads an out-of-range figure
            // only every RECHECK_S) is drawn here too: drawn by neither, they blinked out for up
            // to half a second and dissolved back in. Whoever the figure does not draw, this does.
            waiting = true;
            // T-3553 (owner, 2026-11-29, 1729 Prairie: a blob drawn on Miss R. S. Robinson, the
            // stand-in of Henry Windish, whose day stands him on her very spot): with the room
            // the others make the figure (spaceE/N), as the figure itself will stand.
            p.e = a.e + (a.spaceE ?? 0); p.n = a.n + (a.spaceN ?? 0);
          }
          const d = Math.hypot(p.e - eye.x, p.n + eye.z);
          p.d = d; p.viewRank = rank(p.e, p.n, d, p);
          // T-3553: one a jaunt holds out of the scene (humans.keeps), inside the near edge.
          // T-3816: one of a crowd source's (nobody's whole figure) is drawn only past the near edge.
          // T-3553: one already drawn walking in at their door is not taken out of sight for it.
          // T-3553 (the owner, 2026-11-29, at the fire's edge: people "fade in and out in front of
          // me"): a walker on a source's loop (the fire night's crowd) is never held: drawn however
          // near, coming and going only at their stretch's ends.
          const held = !p.built && !p.route && keeping && !p.going && !humans.keeps(p.key, p.e, p.n);
          const goal = tierTargets(d, tier, { built: p.built && !waiting, drawM, was: { v: p.tv ?? 0, t: p.tt ?? 0 }, held, reach: headroom.level * MID_STEP_M });
          // T-3553: gone in at their door: dissolved out in its doorway.
          if (p.gone) goal.v = 0;
          // T-3553: one with no door to come out of (`takeWay`) waits for the visitor to look away.
          if (p.unseen) {
            if (inSight(p)) { goal.v = 0; p.v = 0; }
            else { p.unseen = false; p.v = goal.v; p.t = goal.t; }
          }
          // T-3553: drawn on from a figure let go (or taken over from the street one): at once.
          if (p.snap) { p.snap = false; p.v = goal.v; p.t = goal.t; }
          // T-3553: the figure just let go (out of its range) is the same person, in place: the
          // card is there at once, not dissolved in after a gap.
          if (p.byFigure) { p.byFigure = false; p.reveal = null; p.v = goal.v; p.t = goal.t; }
          // Someone new to the layer is already where they belong: no cross-fade from the middle.
          if (p.v == null) { p.v = 0; p.t = goal.t; }
          p.tv = goal.v; p.tt = goal.t;
          if (p.tv > 0 || p.v > 0) order.push(p);
          if (p.tv > 0 && !p.tt) ranked.push(p);
        }
        if (still || walkers) ranked.sort((a, b) => a.viewRank - b.viewRank);
        order.sort((a, b) => a.d - b.d);
        nearestOf.clear();
        for (const p of order) if (p.tv > 0 && !nearestOf.has(p.assetId)) nearestOf.set(p.assetId, p.d);
        if (store) {
          // Keep the same lead on an incoming figure as its handoff moves
          // farther out. This includes approaches just outside the view.
          const lead = NEAR_STEP_M * headroom.level;
          for (const [id, d] of nearestOf) if (d < HOLD_M[0] + lead && !held.has(id)) {
            held.add(id);
            store.acquire(id, 3, () => nearestOf.get(id) ?? Infinity).catch(() => held.delete(id));
          }
          for (const id of held) if (!((nearestOf.get(id) ?? Infinity) < HOLD_M[1] + lead)) { held.delete(id); store.release(id, 3); }
        }
        // The hand-over: the nearest not built inside the near edge, HAND_PER_SORT a sort, are
        // built where they stand (not from high in the air: a visitor flying over the town walks
        // up to no one; FLY_HAND_M). T-3553: more than one a sort, so a street come to at once (a jaunt's arrival,
        // a jump) is not left to the coarse bodies for seconds, one person at a time.
        const m0 = (MID[tier] ?? MID.full)[0];
        // T-3553: and a source's walker there (nobody's carded figure) is made a whole figure
        // walking on along their stretch (crowd-walkers.js), nearest first, within its cap.
        if (walkers && !still) {
          let asked = 0;
          const returned = [];
          const releaseWorst = (candidate) => {
            let far = null;
            for (const q of people.values()) if (q.walker && (!far || q.viewRank > far.viewRank)
              && !(candidate && q.walker.pause && q.d < 12)
              && !engaged?.(q.walker.actor)) far = q;
            if (!far || (candidate && !(far.viewRank > candidate.viewRank + WALKER_SWAP_M))) return false;
            const drawn = walkers.shown(far.walker), visibility = far.v;
            giveBack(far, previousClock);
            far.snap = false;
            // A drawn walker was skipped above. Restore the shared body this frame.
            if (drawn) { far.tv = far.v = 1; far.tt = far.t = 0; returned.push(far); }
            else far.v = visibility;
            return true;
          };
          // Retire only one extra rig at a time when frames get expensive.
          if (walkers.count > walkers.cap) releaseWorst(null);
          // T-4614 (the owner's walkthrough audit, 2026-12-24: "crowd clones stand side by side:
          // identical men in bowlers, near-identical women in white blouses and boaters"): of
          // those a source says are alike at a glance (`alike`), one is a whole figure at a
          // time. Whoever is alike to a figure already standing waits as those past the cap wait,
          // and the next nearest is made instead, so the two dozen about the visitor are two
          // dozen different people wherever their walks take them. Where nobody else is to be
          // made (a quiet walk, rigs to spare), one alike is made after all, ALIKE_APART_M from
          // their double or more.
          const worn = new Map();
          for (const q of people.values()) if (q.walker && q.alike && !q.gone) (worn.get(q.alike) ?? worn.set(q.alike, []).get(q.alike)).push(q);
          const double = (p, apart = Infinity) => !!p.alike && !!worn.get(p.alike)?.some((q) => q !== p && q.walker && Math.hypot(q.e - p.e, q.n - p.n) < apart);
          // A spectator at our elbow has the same claim as someone walking by.
          for (const pass of [0, 1]) for (const p of ranked) {
            if (walkers.count > walkers.cap || asked >= HAND_PER_SORT) break;
            if (pass) { if (asked > 0) break; if (!double(p) || double(p, ALIKE_APART_M)) continue; }
            else if (double(p)) continue;
            // T-4425: one seated (a height of their own) is never made a standing whole figure.
            if (p.d >= m0 + NEAR_STEP_M * headroom.level || !p.farOnly || p.fixedY != null || p.walker || p.gone || clock < (p.refused ?? -Infinity) + HAND_RETRY_S) continue;
            let y = p.y;
            if (p.route) {
              if (p.pivot > 0 || p.yPath != null || p.unseen
                // (Out of a door, from the first: their whole figure comes out of it, not a coarse one.)
                || !((p.loopFade ?? 0) >= 1 || (p.housed && p.loopFade > 0))
                || !(p.cum[p.cum.length - 1] - p.s > (p.returnPath && (p.wholeNear || p.returnPath === p.route) ? 0.1 : WALKER_END_M + 4))) continue;
            } else {
              if (p.built || p.going || p.fading || p.lead || p.to || !(p.v >= 1)) continue;
              if (!Number.isFinite(y)) y = p.floorY ?? heightAt(p.e, p.n);
              if (!Number.isFinite(y)) continue;
            }
            if (visitor?.flying && !(Number.isFinite(y) && Math.hypot(p.d, eye.y - y) < FLY_HAND_M)) continue;
            if (walkers.count >= walkers.cap && !releaseWorst(p)) break;
            asked++;
            const w = p.route ? walkers.take(p, p.look?.scale ?? stature(p.lookKey ?? p.key)) : walkers.stand(p, y, p.look?.scale ?? stature(p.lookKey ?? p.key));
            if (w) {
              if (p.spacing) { w.actor.spaceE = p.spacing.spaceE; w.actor.spaceN = p.spacing.spaceN; p.spacing = null; }
              // T-4614: not drawn here until now (the fair's people wait unseen for a figure): nobody
              // has seen where they stand, so beside the visitor they stand clear (human-spacing.js).
              w.actor.cameUnseen = !(p.wm > 0 || p.wf > 0);
              // T-4322: one of a party walks as one of it (human-spacing.js `together`).
              w.actor.party = p.party?.id ?? null;
              p.walker = w;
              if (p.alike) (worn.get(p.alike) ?? worn.set(p.alike, []).get(p.alike)).push(p);
              if (p.route) stats.walkers = (stats.walkers ?? 0) + 1;
              else stats.standers = (stats.standers ?? 0) + 1;
            } else p.refused = clock;
          }
          if (returned.length) {
            order.push(...returned); ranked.push(...returned);
            order.sort((a, b) => a.d - b.d);
          }
        }
        if (!still) {
          for (const p of ranked) p.priority = p.viewRank - (p.slot ? HYST_M : 0);
          ranked.sort((a, b) => a.priority - b.priority);
        }
        allotBodies(caps, still);
        if (days?.materialize && !still) {
          let asked = 0;
          for (const p of order) {
            if (p.d >= m0 || asked >= HAND_PER_SORT) break;
            if (p.built || p.handing || p.farOnly || p.going || p.tv <= 0 || clock < (p.refused ?? -Infinity) + HAND_RETRY_S) continue;
            // T-3553 (owner, 2026-11-23, flying 12 ft up on a MacBook: "the people near look very
            // bad"): flying low over a street, those near the eye are built as on foot.
            if (visitor?.flying && !(Number.isFinite(p.y) && Math.hypot(p.d, eye.y - p.y) < FLY_HAND_M)) continue;
            let actor = null;
            asked++;
            try { actor = days.materialize(p.key, { e: p.e, n: p.n, heading_deg: p.heading }); } catch (err) { problems.push(`crowd: ${p.key} could not be handed over (${err?.message ?? err})`); }
            if (actor) { p.handing = actor; p.handAt = clock; stats.handed = (stats.handed ?? 0) + 1; } else p.refused = clock;
          }
        }
      }
      wrote = true;
      if (walkers?.count) walkers.update(Math.max(0, dt || 0), eye);
      spacing.length = 0;
      walkers?.addToSpacing(spacing);
      // A body made since the last frame joins the scene here, on a frame that runs.
      for (const b of bodies.values()) if (b.mesh) { if (!b.mesh.parent) group.add(b.mesh); b.mesh.count = 0; }
      // T-3816: a crowd the size of the fire night's (HALF_RATE_FROM people or more) has its
      // cards, and what everyone carries, written every other frame: on the frames between,
      // those who are only a card are left where they were drawn (a few centimetres, hundreds
      // of metres off) and the middle tier alone is written. The town's own crowd is never so many.
      const half = !sorted && order.length >= HALF_RATE_FROM && (++frameNo & 1) === 1 && lastFar > 0;
      if (!half) for (const l of loads.values()) l.mesh.count = 0;
      // T-4319: how far each kind of load is drawn this frame (loadReach), from the eye's lens and the
      // drawing buffer's height (a stand-in renderer with none: a 1080-high screen).
      const bufferH = renderer?.domElement?.height > 0 ? renderer.domElement.height : 1080;
      const pxPerM = camera.isPerspectiveCamera ? bufferH / (2 * Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1)) : 0;
      if (pxPerM !== loadPx) { loadPx = pxPerM; for (const k in loadFar) delete loadFar[k]; }
      // Keep simulating, loading and cross-fading in every direction. Only skip
      // the expensive instance write/draw outside this frame's view, with room
      // for stride and headwear. XR renders from two different eyes.
      const cull = camera.isPerspectiveCamera && !camera.isArrayCamera && !renderer?.xr?.isPresenting;
      if (cull) frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        camera.coordinateSystem, camera.reversedDepth);
      let nMid = 0, nFar = half ? lastFar : 0;
      nSeated = 0;
      const haveAtlas = ensureAtlas();
      let baked = 0, bakeMs = 0, groundMs = 0, waiting = 0;
      const waitingWhy = { bodies: 0, cards: 0, atlas: 0 };
      const step = Math.max(0, dt || 0);
      drawNo++;
      let standIns = 0;
      standInCache.clear();
      if (!still) keepBehind();
      if (parties.size && !still) paceParties();
      for (const p of order) {
        if (half && p.route && p.t >= 1 && p.card >= 1 && p.v === p.tv && !p.handing && !p.walker && p.reveal == null) { p.lag = (p.lag ?? 0) + step; continue; }
        if (p.walker) {
          // T-3553: their figure is made and walking, its body not yet stood: drawn here on it.
          const a = p.walker.actor;
          if (walkers.shown(p.walker)) {
            atFigure(p);
            p.tv = 0; p.v = 0; p.wm = 0; p.wf = 0; continue;
          }
          p.e = a.e + (a.spaceE ?? 0); p.n = a.n + (a.spaceN ?? 0); p.heading = a.heading ?? p.heading; p.steer = a.steer ?? 0; p.walk = p.walker.standing ? 0 : 1; p.ae = 0; p.an = 0;
          // (Drawn here until their figure stands: whole as they come out of the doorway.)
          if (p.route) p.loopFade = endFade(p, walkers.progress(p.walker));
        } else if (p.built) {
          const a = p.actor;
          if (!a || a.disposed || a.indoors || figureDrawn(a)) { if (a) a.crowdShown = false; continue; }
          // T-3553: seen here, so whatever moves the figure moves it as someone seen (human-spacing.js).
          a.crowdShown = p.v > 0;
          p.e = a.e + (a.spaceE ?? 0); p.n = a.n + (a.spaceN ?? 0); p.heading = a.heading; p.steer = a.steer ?? 0; p.walk = a.state === 'walking' || (a.path && a.path.pauseHeading == null) || a.route ? 1 : 0; p.ae = 0; p.an = 0;
        } else if (p.handing) {
          // Handed over: drawn here until their figure stands; then the figure is theirs and
          // this layer lets them go (no fade: the same person, in place).
          const a = p.handing;
          if (a.disposed) p.handing = null;
          // T-3553: let go once the figure is drawn (its body made and shown, which humans.js
          // does on the frame after the body lands), so for no frame is neither there.
          else if ((a.body && (a.root?.visible !== false || clock - (p.handAt ?? clock) > 2)) || a.indoors) { a.crowdShown = false; p.tv = 0; p.v = 0; people.delete(`d:${p.key}`); continue; }
          else {
            a.crowdShown = p.v > 0;
            // T-3553 (owner, 2026-11-23, 1729 Prairie: the coachman's stand-in stood inside Emma
            // Scott): drawn where the figure is, with the room the others make it (spaceE/N,
            // human-spacing.js), not left on the spot it was handed over at.
            p.walk = a.state === 'walking' || (a.path && a.path.pauseHeading == null) || a.route ? 1 : 0;
            if (Number.isFinite(a.e) && Number.isFinite(a.n)) { p.e = a.e + (a.spaceE ?? 0); p.n = a.n + (a.spaceN ?? 0); } p.ae = 0; p.an = 0;
            if (Number.isFinite(a.heading)) p.heading = a.heading;
            p.steer = a.steer ?? 0;
          }
        } else {
          // placeRoute needs the unshifted position if the next stride is refused.
          if (p.spacing) { p.e = p.spacing.e; p.n = p.spacing.n; }
          placeWalker(p, clock); asideOfTeams(p, step);
          if (p.route && p.d < WALKER_BACK_M && (!p.wholeNear || p.coarseWeight > 0) && p.yPath == null && p.tv > 0 && p.loopFade > 0 && !p.gone) {
            const a = p.spacing ??= spacingBody(p);
            a.e = p.e; a.n = p.n; a.heading = p.heading; a.state = p.walk ? 'walking' : 'standing';
            spacing.push(a);
            p.e += a.spaceE; p.n += a.spaceN;
          } else p.spacing = null;
          p.steer = p.spacing?.steer ?? 0;
        }
        // The fades, in time: in or out over FADE_S, the middle to the card over CROSS_S.
        // T-4178: a held frame drawn for a harness (setHeld) has them where they are going.
        if (still) { p.v = p.tv; p.t = p.card; }
        p.v = p.tv > p.v ? Math.min(p.tv, p.v + step / FADE_S) : Math.max(p.tv, p.v - step / FADE_S);
        // Do not dissolve a body into an unbaked card. On a half-rate card frame
        // keep both halves of the transition at the previous frame's weights.
        if (!still && !half) {
          const cross = (step + (p.crossLag ?? 0)) / CROSS_S;
          p.crossLag = 0;
          if (p.card < p.t) p.t = Math.max(0, p.t - cross);
          else if (p.card > p.t && (!renderer || (p.body?.baked && cardsReady()))) p.t = Math.min(1, p.t + cross);
        } else if (half && p.card !== p.t) p.crossLag = step;
        p.wm = p.v * (1 - p.t); p.wf = p.v * p.t;
        if (p.route) { p.wm *= p.loopFade ?? 1; p.wf *= p.loopFade ?? 1; }
        // T-4562: the fair can put hundreds of people inside the rig
        // budget's reach. Thin only the shared meshes and cards. Keep the
        // logical route and visibility alive so a free slot can still take
        // this walker. Use the actual position after this step, not the
        // last sort's distance. Stagger the fade by party to avoid a ring.
        // T-4614 (the owner's walkthrough audit, 2026-12-24: "people fade in as checkerboard ghost
        // figures at mid-distance, in every 1893 crowd"): the thinning was a weight across three
        // metres of distance, so whoever stood in that ring stood half-dissolved for as long as
        // the visitor stood still, a ring of dotted figures 14 to 26 m out. It is in TIME now, as
        // every other fade here is (FADE_S): whole beyond the ring, gone inside it, and between
        // the two as they last were (COARSE_RING_M), so nobody flickers on its edge.
        if (p.wholeNear && p.wm + p.wf > 0) {
          const dy = visitor?.flying ? eye.y - (p.y ?? heightAt(p.e, p.n) ?? eye.y) : 0;
          const distance = Math.sqrt((p.e - eye.x) ** 2 + (p.n + eye.z) ** 2 + dy ** 2);
          const near = (tier === 'full' ? 14 : tier === 'balanced' ? 16 : 18) + 9 * p.phase;
          const to = coarseGoal(distance - near, p.coarseTo);
          // Not weighed last frame (new here, or back from a whole figure): as they are to be.
          const fresh = p.coarseWeight == null || still || !(clock - (p.coarseAt ?? -Infinity) < 0.5);
          p.coarseTo = to; p.coarseAt = clock;
          p.coarseWeight = fresh ? to : to ? Math.min(1, p.coarseWeight + step / FADE_S) : Math.max(0, p.coarseWeight - step / FADE_S);
          p.wm *= p.coarseWeight;
          p.wf *= p.coarseWeight;
        }
        if (p.wm <= 0 && p.wf <= 0) continue;
        let b = p.body ?? bodyFor(p.assetId), dressId = p.assetId;
        if (b.status !== 'ready') {
          // T-4435: until their own dress's body is made, one of the same sex and age is drawn
          // on a body already made (`standInFor`), never nobody. On a phone that took up to a
          // minute from arriving at the fair, and they were missing all that while.
          const stand = standInFor(p.assetId, p.wm <= 0 && p.t >= 1);
          p.body = b.status === 'loading' ? null : b;
          if (!stand) {
            if (renderer) { p.reveal = 0; p.wm = p.wf = 0; }
            if (b.status === 'loading' || b.status === 'warming') { waiting++; waitingWhy.bodies++; }
            continue;
          }
          [dressId, b] = stand;
          standIns++;
        } else p.body = b;
        if (!p.look || (!p.look.looked && kit) || p.look.body !== b.body || p.look.season !== (humans?.season ?? 'summer')) p.look = looksOf(p.lookKey ?? p.key, b.body, p.dressOf ?? p.key,
          p.actor ?? { personId: p.key, instance: { scene, appearance: { asset_id: dressId, ...(scene === '1893' || scene === '1933' ? { dress_of:p.dressOf } : {}), ...(p.look1933 ? { look1933: p.look1933 } : {}), ...(p.wear ? { wear: p.wear } : {}) } } }, p.ownLooks);
        // T-4317: the card row a dress that leaves pieces out is drawn from (null: the body's own).
        const cut = cutRow(dressId, b, p.look.gone);
        // At most one dress's pictures baked a frame (CARD_BAKE_CELLS pictures, and their masks).
        if (haveAtlas && !b.baked && baked < 1 && bakeReady(b.body)) {
          const k0 = performance.now();
          b.baked = bake(dressId, b.body, b); baked++;
          bakeMs += performance.now() - k0;
        } else if (haveAtlas && b.baked && cut && !cut.state.baked && baked < 1 && bakeReady(b.body)) {
          const k0 = performance.now();
          bakeCut(cut, b.body); baked++;
          bakeMs += performance.now() - k0;
        }
        const rowBaked = b.baked && (!cut || cut.state.baked);
        // Logical visibility also drives routes and hand-offs. If loading took longer
        // than its fade, start the visual fade when the GPU can actually draw them.
        if (renderer && !still && p.wf > 0 && !(rowBaked && cardsReady())) {
          if (p.wm === 0) {
            p.reveal = 0; p.wf = 0;
            if (!half && nFar < caps.far) { waiting++; waitingWhy.cards++; }
            continue;
          }
          p.wm += p.wf; p.wf = 0;
        }
        if (p.reveal != null) {
          p.reveal = still ? 1 : Math.min(1, p.reveal + step / FADE_S);
          const gain = Math.min(1, p.reveal / p.v);
          p.wm *= gain; p.wf *= gain;
          if (p.reveal >= 1) p.reveal = null;
        }
        // Height on the ground: read again only once they have moved a little (a card's
        // further: GROUND_CARD_M is under a pixel of it at the middle tier's far edge).
        // Kevin, 2026-11-29 (people bob on stairs): one walking a way up a stoop stands at the
        // height the way gives (humans.js standY, eased across each riser), not at whichever
        // tread the ground under them is read from, a jump of a riser at a time.
        const standY = (p.actor ?? p.handing)?.standY ?? p.fixedY;
        if (Number.isFinite(standY)) { p.y = standY; p.ye = p.e; p.yn = p.n; }
        // T-4321: on a door's way up its steps (doorWayFor), at the way's own height, as standY.
        else if (p.yWay != null) { p.y = p.yWay; p.ye = p.e; p.yn = p.n; }
        else if (p.route && p.yPath != null) p.y = p.yPath;
        else if (p.y == null || Math.abs(p.ye - p.e) + Math.abs(p.yn - p.n) > (p.t > 0.5 ? GROUND_CARD_M : GROUND_MID_M)) {
          const g0 = performance.now();
          const span = p.t > 0.5 ? GROUND_CARD_M : GROUND_MID_M;
          const h = p.walk && p.y != null ? groundReadAhead(heightAt, p.e, p.n, p.ye, p.yn, span) : p.floorY ?? heightAt(p.e, p.n);
          p.tread = upperTread(p, h, heightAt);
          groundMs += performance.now() - g0;
          p.y = Number.isFinite(h) ? h : 0; p.ye = p.e; p.yn = p.n;
        }
        // T-4319 (H34): one sitting (seatedAt) sits on their seat: with the body's seated frame, placed at
        // the seat's reference, as their whole figure is; with none (the memory diet), a standing
        // body set into the seat to the hip (a source's own `y` where it gives one), never one standing
        // on the seat at full height.
        // (`p.y` stays the ground or standY it was read as: the height drawn is `p.yd`, set below.)
        const sitAt = seatedAt(p, p.y);
        const seatFrame = sitAt != null && b.body.seatFrame >= 0 ? b.body.seatFrame : -1;
        const sitY = sitAt == null ? null : seatFrame >= 0 ? sitAt
          : Number.isFinite(p.fixedY) ? p.fixedY : sitAt + (SEAT_HIP_M - (b.body.hipY ?? 0.93)) * (p.look?.scale ?? 1);
        if (sitAt != null) { p.tread = null; nSeated++; }
        p.seatNow = sitAt == null ? null : seatFrame >= 0 ? 'seat' : 'sunk';
        // T-3553 (the owner, 2026-12-04: people "pop up or down 0.5 m at the edge of a raised plank
        // walk"): drawn, a walker's height follows the ground at a step's pace, KERB_RISE a metre
        // walked, as humans.js stepGround does; on a way's own heights (standY), new, after a gap
        // or moved further than a walk at once, it is where the ground is.
        {
          const moved = p.yd == null ? Infinity : Math.hypot(p.e - p.yde, p.n - p.ydn);
          if (Number.isFinite(standY) || p.yWay != null || sitAt != null || !(moved < KERB_SNAP_M) || drawNo - (p.ydAt ?? -9) > 3) p.yd = p.y;
          else { const most = Math.max(moved * KERB_RISE, KERB_CREEP_M), d = p.y - p.yd; p.yd += Math.abs(d) <= most ? d : Math.sign(d) * most; }
          if (p.tread) {
            if (!p.walk || p.wm <= 0 || Number.isFinite(standY) || p.yWay != null || p.yPath != null || drawNo - p.ydAt > 3 || moved >= KERB_SNAP_M) p.tread = null;
            else if (p.e !== p.ye || p.n !== p.yn) {
              p.tread.back += moved;
              if (p.tread.back > 0.65) p.tread = null;
            }
          }
          p.ydAt = drawNo; p.yde = p.e; p.ydn = p.n;
          if (sitY != null) p.yd = sitY;
        }
        // T-4323: the ground under them (figure-contact.js): a contact shade at the feet and, as no
        // crowd figure casts into the sun's shadow map, a shadow of their own on sunlit ground. At
        // the ground they stand or sit over (not the seat), as much there as they are drawn.
        // Past the middle tier the patch has faded out (contactFade), so a card there lays none.
        if (!(p.d > midFar + 2 * HYST_M)) layContact(p.e, sitAt != null ? p.y : p.yd, -p.n, p.look?.scale ?? 1, p.wm + p.wf, false);
        const want = (p.heading ?? 0) + (p.steer ?? 0);
        if (p.hd == null || drawNo - (p.hdAt ?? -9) > 3) { p.hd = ((want % 360) + 360) % 360; p.turn = 0; }
        else ({ hd: p.hd, dir: p.turn } = turnToward(p.hd, want, Math.min(TURN_DEG_S * step, TURN_FRAME_DEG), p.turn ?? 0));
        p.hdAt = drawNo;
        const yaw = Math.PI - (p.hd * Math.PI) / 180;
        // The pose texture has a fixed travel per walk cycle. Scaling the body
        // scales that travel. A faster walk advances phase faster, without
        // changing the distance assumed for the same planted foot.
        const pace = p.pace ?? PACE_M_S;
        const running = pace >= RUN_FROM_M_S && b.body.runFrames > 0;
        const stride = running ? b.body.runStride * p.look.scale * Math.sqrt(pace / RUN_M_S) : b.body.walkStride * p.look.scale;
        p.cycle = ((p.cycle ?? p.phase) + (p.walk ? (pace * (p.spacing?.strideK ?? 1) * (p.followK ?? 1) * (step + (p.lag ?? 0))) / stride : 0)) % 1;
        p.lag = 0;
        // Keep the incoming clip on this footfall while its model streams in.
        if (p.walker && !p.walker.standing) p.walker.actor.phase = p.cycle;
        // The bundle follows the same pose across the mesh-to-card fade.
        const shoulder = p.load === 'bundle' ? b.body.shoulderFrames : null;
        let fa = WALK_FRAMES, ft = 0;
        // T-4319: the card reads the same frame as the middle body, so both are worked out for either.
        if (seatFrame >= 0) fa = seatFrame;
        else if (p.walk) {
          if (running) { const f = p.cycle * RUN_FRAMES; fa = WALK_FRAMES + 1 + (Math.floor(f) % RUN_FRAMES); ft = f - Math.floor(f); }
          else {
            // Keep the actual heel-strike phase on the person. Only the
            // sampled texture starts a little after the left heel strike.
            const f = ((p.cycle + 1 - b.body.walkOrigin) % 1) * WALK_FRAMES;
            fa = Math.floor(f) % WALK_FRAMES; ft = f - Math.floor(f);
          }
        }
        // T-4328: their clothes in the weather, for whichever of the two draws them.
        const ws = p.wm > 0 || p.wf > 0 ? weatherOf(p, b.body) : null;
        // T-3553: past the middle tier's cap, one who would be a middle body is a card, not nobody.
        let wf = p.wf;
        if (p.wm > 0 && !(b.mesh && b.mesh.count < b.attrs.cap)) wf += p.wm;
        else if (p.wm > 0 && (!cull || inView(p))) {
          const i = b.mesh.count++;
          w3.set(p.e, p.yd, -p.n);
          if (p.bounce) w3.y += p.bounce(p.key) || 0;
          q.setFromAxisAngle(up, yaw); s3.setScalar(p.look.scale);
          m4.compose(w3, q, s3);
          b.mesh.setMatrixAt(i, m4);
          b.attrs.a.setXYZW(i, fa, i, ft, p.wm);
          const sk = p.look.skin, hr = p.look.hair;
          b.attrs.skin.setXYZW(i, sk[0], sk[1], sk[2], p.look.cloth);
          b.attrs.hair.setXYZ(i, hr[0], hr[1], hr[2]);
          if (p.tread && fa < WALK_FRAMES) {
            const back = p.tread.back / p.look.scale, rise = Math.max(0, p.tread.y - p.yd) / p.look.scale;
            b.attrs.step.setXY(i, heelLift(b.body.heels, fa, ft, 0, back, rise), heelLift(b.body.heels, fa, ft, 1, back, rise));
          } else b.attrs.step.setXY(i, 0, 0);
          const row = b.dress.image.data, o = i * CROWD_SLOTS * 4;
          if (ws) row.set(ws.slots, o); else if (p.look.slots) row.set(p.look.slots, o); else row.fill(0, o, o + CROWD_SLOTS * 4);
          nMid++;
        }
        if (!half && wf > 0 && !(haveAtlas && rowBaked) && nFar < caps.far) { waiting++; waitingWhy.cards++; }
        if (!half && wf > 0 && haveAtlas && rowBaked && cardAttrs && nFar < Math.min(caps.far, cardAttrs.cap)) {
          const i = nFar++;
          cardAttrs.pos.setXYZW(i, p.e, p.yd, -p.n, yaw);
          if (p.bounce) cardAttrs.pos.setY(i, p.yd + (p.bounce(p.key) || 0));
          // T-4319: the seated picture hangs SEAT_CARD_DROP_M below the seat's reference; with no seated
          // picture (a GPU too narrow for the row), the standing one set into the seat to the hip.
          if (seatFrame >= 0) cardAttrs.pos.setY(i, p.yd - (layout.seat ? SEAT_CARD_DROP_M : (b.body.hipY ?? 0.93) - SEAT_HIP_M) * p.look.scale);
          cardAttrs.cell.setXYZW(i, p.look.scale, rows.get(cut ? cut.id : dressId) * cardCols, Math.min(1, wf), p.look.shade);
          // T-4319: the pose along the walk (or run) the middle body is on, with its rate, and the
          // settle into standing eased over CARD_STOP_S; the way they are going, metres a second,
          // for the frames the cards are not written. A gap, or a jump, starts them afresh.
          const since = clock - (p.cwAt ?? -Infinity), fresh = !(since > 0 && since < 0.5) || cardNo - (p.cwNo ?? -9) > 3;
          const moved = fresh ? Infinity : Math.hypot(p.e - p.cwE, p.n - p.cwN);
          const settle = p.walk || (seatFrame >= 0 && layout.seat) ? 0 : 1;
          p.cs = fresh || p.cs == null ? settle : settle > p.cs ? Math.min(settle, p.cs + since / CARD_STOP_S) : Math.max(settle, p.cs - since / CARD_STOP_S);
          const pose = cardPose(layout, { walking: !!p.walk, running, seated: seatFrame >= 0, frame: fa + ft, cycle: p.cycle, cyclesPerS: p.walk ? pace / stride : 0 });
          cardAttrs.pose.setXYZW(i, pose.u, pose.start, pose.count, p.cs);
          if (moved < 3) cardAttrs.move.setXYZW(i, (p.e - p.cwE) / since, -(p.n - p.cwN) / since, p.cs > 0 ? 0 : pose.rate, 0);
          else if (p.route && p.walk && !(p.pivot > 0)) {
            // New to the cards: a walker on their way goes on along it at their pace.
            const h = (p.heading * Math.PI) / 180;
            cardAttrs.move.setXYZW(i, pace * Math.sin(h), -pace * Math.cos(h), p.cs > 0 ? 0 : pose.rate, 0);
          } else cardAttrs.move.setXYZW(i, 0, 0, p.cs > 0 ? 0 : pose.rate, 0);
          p.cwAt = clock; p.cwNo = cardNo; p.cwE = p.e; p.cwN = p.n;
          const dc = ws ? ws.card : p.look.card;
          for (let k = 0; k < CARD_SLOTS; k++) {
            if (dc) cardAttrs.dress[k].setXYZ(i, dc[k * 3], dc[k * 3 + 1], dc[k * 3 + 2]);
            else cardAttrs.dress[k].setXYZ(i, 0, 0, 0);
          }
        }
        // T-3816: what they carry, on them; drawn while they are more there than not.
        if (!half && p.load && p.d < (loadFar[p.load] ??= loadReach(p.load, pxPerM, tier)) && p.wm + p.wf > 0.5 && (!p.ladenOut || p.laden !== false)) {
          const l = loadMesh(p.load, tier !== 'light' && p.d < LOAD_NEAR_M);
          if (l.mesh.count < l.cap) {
            const j = l.mesh.count++, sp = l.spec, sc = p.look.scale, hgt = (b.body.height || 1.7) * sc;
            loadQ.setFromAxisAngle(up, yaw);
            if (shoulder) {
              // Match the pose blend in vatVertex. The close walker puts
              // the tie 5 cm above the scaled joint, in world metres.
              const next = !p.walk ? fa : running ? WALK_FRAMES + 1 + (fa - WALK_FRAMES) % RUN_FRAMES : (fa + 1) % WALK_FRAMES;
              loadP.fromArray(shoulder, 3 * fa).lerp(w3.fromArray(shoulder, 3 * next), ft).multiplyScalar(sc).applyQuaternion(loadQ);
              loadP.x += p.e; loadP.y += p.yd + 0.05; loadP.z -= p.n;
            } else {
              const hr = (p.hd * Math.PI) / 180, fe = Math.sin(hr), fn = Math.cos(hr);
              const right = sp.at[0], ahead = sp.at[2];
              const bob = p.load === 'trunk' ? 0 : 0.025 * Math.sin(p.cycle * Math.PI * 4);
              const le = p.e + fe * ahead + fn * right, ln = p.n + fn * ahead - fe * right;
              loadP.set(le, p.yd + sp.at[1] * hgt + bob, -ln);
            }
            l.mesh.setMatrixAt(j, m4.compose(loadP, loadQ, loadS));
            const cs = sp.colours[p.loadHue ??= Math.floor(hash01(`load:${p.key}`) * sp.colours.length)];
            loadC.setRGB(cs[0], cs[1], cs[2], THREE.SRGBColorSpace);
            l.mesh.setColorAt(j, loadC);
          }
        }
      }
      if (!half) for (const l of loads.values()) {
        l.mesh.instanceMatrix.needsUpdate = true;
        if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
        l.mesh.visible = l.mesh.count > 0;
      }
      stats.loads = [...loads.values()].reduce((n, l) => n + l.mesh.count, 0);
      let tris = 0;
      for (const b of bodies.values()) if (b.mesh) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.mesh.instanceMatrix.clearUpdateRanges?.(); b.mesh.instanceMatrix.addUpdateRange?.(0, b.mesh.count * 16);
        for (const a of [b.attrs.a, b.attrs.skin, b.attrs.hair, b.attrs.step]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, b.mesh.count * a.itemSize); }
        b.mesh.visible = b.mesh.count > 0;
        if (b.mesh.count > 0) b.dress.needsUpdate = true;
        tris += b.body.triangles * b.mesh.count;
      }
      lastFar = nFar;
      // T-4319: a half-rate frame draws the cards where they got to, and on through their poses.
      if (cardMesh) cardMesh.material.userData.uAge.value = half ? Math.min(0.1, cardMesh.material.userData.uAge.value + step) : 0;
      if (!half) cardNo++;
      if (cardMesh && !half) {
        const shown = nFar > 0 && cardsReady();
        if (nFar > 0 && !shown) { waiting++; waitingWhy.atlas++; }
        cardMesh.geometry.instanceCount = shown ? nFar : 0;
        cardMesh.visible = shown;
        for (const a of [cardAttrs.pos, cardAttrs.cell, cardAttrs.pose, cardAttrs.move, ...cardAttrs.dress]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, nFar * a.itemSize); }
      }
      stats.mid = nMid; stats.far = nFar; stats.midTriangles = tris; stats.waiting = waiting; stats.waitingWhy = waitingWhy; stats.standIns = standIns;
      // The frame's own cost; a dress's one-off bake is kept apart (`bakeMs`, the last one).
      stats.ms = stats.ms * 0.9 + (performance.now() - f0 - bakeMs) * 0.1;
      if (bakeMs) stats.bakeMs = bakeMs;
      stats.groundMs = stats.groundMs * 0.9 + groundMs * 0.1;
      void t0;
    },
    dispose() {
      disposed = true;
      for (const [p, pass] of doorHolds) pass.release(p);
      doorHolds.clear();
      for (const p of people.values()) if (p.walker) giveBack(p);
      walkers?.clear();
      for (const id of held) store?.release(id, 3);
      held.clear();
      for (const b of bodies.values()) dropBody(b);
      bodies.clear();
      disposeAtlas();
      for (const l of loads.values()) { group.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.material.dispose(); l.mesh.dispose?.(); }
      loads.clear();
      release(bakeKept); bakeKept = null;
      group.removeFromParent();
    },
  };
  function dropBody(b) {
    if (b.mesh) { group.remove(b.mesh); b.mesh.geometry.dispose(); release(b.mesh.material); b.mesh.dispose?.(); }
    if (b.body) { b.body.geometry.dispose(); b.body.vat.dispose(); }
    b.dress?.dispose(); b.dress = null;
    b.mesh = null; b.body = null; b.status = 'dropped';
  }
  return layer;
}
