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

/**
 * PARTIES OF THE STREET CROWD (T-4322, the open item after #3171: "the 1871 crowd parties walking
 * together (only outings of two keep a shared pace)"). town-crowd-1871.js now sends some of its
 * passers-by out as a party of two to four (a family to church, friends out for the Sunday walk),
 * all on one stretch of street between the same two doors. Here is how they stand to one another
 * and how fast each goes, for crowd.js to walk them by:
 *
 *   - FORMATION (`partyFormation`): as many abreast as the walk has room for (`room`: the width
 *     their middles may use, the walk less a body's half-width each side), across_m apart, never
 *     more than most_abreast; the rest in ranks rank_m behind, the ranks as even as they can be
 *     (four on a narrow walk two and two, not three and one). Each one has their place across the
 *     walk (`across`, m to the right of the way, as a lane's side is), the ranks before them
 *     (`behind`, m) and their place in single file (`file`, m behind the first).
 *   - FILE AT THE DOORS (`formationWeight`): out of a door and in at one they go one at a time,
 *     file_m apart, opening out on the walk and closing up again within ease_m of its ends, so
 *     nobody comes through a doorway inside another.
 *   - ONE PACE (`partySpeeds`): `groupSpeeds` again, on how far along each is (their stretch's
 *     laps and ground) less the gap they are to keep: the party goes at its slowest member's pace,
 *     one held up holds the rest (down to floor_k), and a gap opened or closed by spacing is made
 *     good from both sides within close_s.
 *
 * Reconstructed incidental behaviour (liberty L-human-life-3402), not recorded conduct: who
 * walked with whom on an 1871 street is a seeded draw (L-1871-street-crowd-4141).
 */
export const PARTY = Object.freeze({
  across_m: 0.78,     // centre to centre, abreast (human-spacing.js MIN_M 0.62, PASS_M 0.74, and a little)
  apart_m: 0.72,      // the nearest two abreast come, stepping aside for someone (a skirt's and a sleeve's width)
  rank_m: 1.15,       // one rank behind the next, centre to centre
  file_m: 0.85,       // apart in single file, through a doorway
  most_abreast: 3,    // more than three abreast fill a city walk
  ease_m: 6,          // within this of the walk's ends (m) they fall into file, and open out after
});

/**
 * Where each of a party of `n` walks: [{ across, behind, file, rank }], the first the one who
 * leads, and `abreast`, how many walk side by side. `room`: the width (m) across the walk their
 * middles may use. Pure.
 */
export function partyFormation(n, room, P = PARTY) {
  n = Math.max(1, Math.floor(n) || 1);
  const most = Math.max(1, Math.min(n, P.most_abreast, 1 + Math.floor(Math.max(0, room) / P.across_m + 1e-9)));
  const ranks = Math.ceil(n / most);
  const base = Math.floor(n / ranks), extra = n % ranks, abreast = base + (extra ? 1 : 0);
  const slots = [];
  for (let r = 0; r < ranks; r++) {
    const size = base + (r < extra ? 1 : 0);
    for (let j = 0; j < size; j++) slots.push({ across: (j - (size - 1) / 2) * P.across_m, behind: r * P.rank_m, file: slots.length * P.file_m, rank: r });
  }
  return { abreast, ranks, slots, width: (abreast - 1) * P.across_m };
}

/**
 * How far into its formation a party is (0: single file, 1: abreast in ranks), `from` m past the
 * start of the walk and `to` m short of its end (either negative: still in, or past, the doorway). Pure.
 */
export function formationWeight(from, to, P = PARTY) {
  const d = Math.min(from, to) / P.ease_m;
  if (!(d > 0)) return 0;
  if (d >= 1) return 1;
  return d * d * (3 - 2 * d);
}

/** The gap one is to keep behind the first of their party (m), `w` into its formation (formationWeight). Pure. */
export function partyGap(slot, w) {
  const k = Math.max(0, Math.min(1, Number.isFinite(w) ? w : 1));
  return (slot?.file ?? 0) * (1 - k) + (slot?.behind ?? 0) * k;
}

/**
 * The speed (m/s over the ground) each of a walking party should go now. `members`: [{ along (m:
 * how far each has come, laps included), gap (m they are to keep behind the first), k (spacing's
 * paceK, 0-1) }]; `base`: the party's pace (m/s). One whose place is ahead of where they should be
 * eases off, one behind catches up, and all go at the slowest one's pace (groupSpeeds). Pure.
 */
export function partySpeeds(members, base, P = GROUP_PACE, out = []) {
  // All members are already walking. Use distance along the route directly
  // instead of allocating a fictitious destination and a second group per
  // party per frame. A positive correction closes the gap from behind.
  out.length = members.length;
  if (!members.length || !(base > 0)) return out.fill(0);
  let mean = 0, slow = 1;
  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    out[i] = (m.along ?? 0) + (m.gap ?? 0);
    mean += out[i];
    if (Number.isFinite(m.k)) slow = Math.min(slow, m.k);
  }
  mean /= members.length;
  const pace = base * Math.max(P.floor_k, slow);
  for (let i = 0; i < members.length; i++) {
    const v = pace + (mean - out[i]) / P.close_s;
    out[i] = Math.max(pace * P.ease_k, Math.min(base * P.catch_k, v));
  }
  return out;
}
