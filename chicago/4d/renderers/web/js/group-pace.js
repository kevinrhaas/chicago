// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * group-pace.js — T-4322 (People H37, "make groups respond to one another"): people walking
 * somewhere together keep one pace.
 *
 * human-days.js walks two of a household together (an outing a visitor asked for by Find or
 * Follow: a child and a grown-up of the house, side by side, a point at a time, T-3573). Each was
 * handed the same pace and their own way to their own end of the leg, and then each walked it on
 * their own: whoever human-spacing.js slowed for someone coming (`paceK`, T-4320), or whose way
 * came round a corner, or whose way was found a frame later, fell behind or ran on ahead, and the
 * one in front stood at the end of the leg waiting. Seen walking, they were not together.
 *
 * Here, once a frame while they walk a leg, each one's speed is set from how far all of them have
 * still to go, so that they get there together:
 *   - the group goes at its slowest member's pace: one held up (spacing's `paceK`) holds the
 *     others back with them, down to floor_k of the pace (so a hold that never lets go, or the two
 *     of them slowing for each other, cannot stop the walk for good);
 *   - one behind may go up to catch_k of the pace to come level, and one ahead eases off (to no
 *     less than ease_k of it), so a gap closes from both sides within a few seconds (close_s) and
 *     they walk on level and come to the end of the leg together;
 *   - nobody sets off before the others: one whose way is still being found (human-days.js
 *     `pendingHostMove`) is waited for, up to wait_s, standing.
 *
 * Pure: no three.js, no DOM, imports nothing (human-days.js has it handed in as `groupPace`, as it
 * has group-talk.js). The walk itself stays humans.js's: this only sets the pace each one aims
 * for (their path's `speed`), which they ease up and down to at their own rate. Reconstructed
 * incidental behaviour (liberty L-human-life-3402), not recorded conduct.
 */

export const GROUP_PACE = Object.freeze({
  catch_k: 1.22,   // the most one behind may go over the group's pace to come level
  floor_k: 0.3,    // the least share of its pace the group slows to for one held up
  close_s: 3,      // a gap to the middle of the group is closed over about this long
  ease_k: 0.5,     // the least share of the group's pace one ahead eases off to
  wait_s: 3,       // how long the others stand waiting for one whose way is not yet found
  near_m: 0.05,    // nearer than this to the end of the leg is there
});

/** How far a humans.js path ({ pts: [{e, n}], leg, t, arrived }) has still to go (m). */
export function pathLeft(path) {
  if (!path || path.arrived || !Array.isArray(path.pts) || path.pts.length < 2) return 0;
  const leg = Math.max(0, Math.min(path.pts.length - 1, path.leg | 0));
  if (leg >= path.pts.length - 1) return 0;
  const t = Number.isFinite(path.t) ? Math.max(0, Math.min(1, path.t)) : 0;
  let left = 0;
  for (let i = leg; i < path.pts.length - 1; i++) {
    const a = path.pts[i], b = path.pts[i + 1];
    const len = Math.hypot(b.e - a.e, b.n - a.n);
    left += i === leg ? len * (1 - t) : len;
  }
  return left;
}

/**
 * The speed (m/s over the ground) each of a group walking a leg together should go now.
 * `members`: [{ left (m still to go; 0 once there), k (their own slowing now, spacing's paceK,
 * 0-1; 1 when none), going (false while their way is not yet found) }]. `base`: the walk's pace
 * (m/s). `waited`: how long (s) the group has waited for one not going. Returns an array of
 * speeds, one a member (0 for one there, or for all while they wait).
 */
export function groupSpeeds(members, base, waited = 0, P = GROUP_PACE) {
  const out = members.map(() => 0);
  if (!(base > 0) || !members.length) return out;
  // One whose way is not found yet: the others wait for them, for a while.
  if (members.some((m) => !m.going) && waited < P.wait_s) return out;
  const on = [];
  members.forEach((m, i) => { if (m.going && m.left > P.near_m) on.push(i); });
  if (!on.length) return out;
  const k = (m) => (Number.isFinite(m.k) ? Math.max(0, Math.min(1, m.k)) : 1);
  // The group's pace: its slowest member's (not below floor_k of the walk's).
  const kg = Math.max(P.floor_k, Math.min(...on.map((i) => k(members[i]))));
  const mean = on.reduce((s, i) => s + members[i].left, 0) / on.length;
  // Each one's speed: the group's pace, plus what closes their gap to the middle of the group in
  // close_s (one behind goes faster, up to catch_k of the pace; one ahead eases off, not below
  // ease_k of the group's pace), so a gap closes from both sides within a few seconds and they
  // walk on level, and come to the end of the leg together.
  const vg = base * kg;
  for (const i of on) {
    const v = vg + (members[i].left - mean) / P.close_s;
    out[i] = Math.max(vg * P.ease_k, Math.min(base * P.catch_k, v));
  }
  // The last few centimetres of one's way are walked at the pace (humans.js creeps onto its end).
  members.forEach((m, i) => { if (m.going && m.left > 0 && m.left <= P.near_m) out[i] = base; });
  return out;
}

/**
 * The path `speed` (humans.js multiplies it by the figure's own `paceK`) that has a figure go
 * `speed` m/s over the ground: spacing's slowing is already in the group's pace.
 */
export function pathSpeedFor(speed, paceK, P = GROUP_PACE) {
  const k = Number.isFinite(paceK) ? Math.max(P.floor_k, Math.min(1, paceK)) : 1;
  return speed / k;
}
