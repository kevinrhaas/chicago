// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * group-talk.js — T-4322 (People H37, "make groups respond to one another"): who speaks, to whom,
 * where each one looks and when a listener nods, for the people of one talk (human-days.js
 * `stepTalks`, a knot's company: a household at its meal, the wives sewing, children between
 * their games, soldiers on a break).
 *
 * Before, a talk picked a new speaker at random the moment the last stopped, every listener
 * turned to them on that same frame and stared for the whole turn (in a pair, at the same face
 * for as long as the talk lasted), each listener decided on a nod on that frame too, and every
 * talk in the town began its first turn half a second after the scene came up, together.
 *
 * Now, for each conversation:
 *   - a turn has a speaker and an ADDRESSEE. The speaker looks at the addressee as the turn
 *     opens and comes back to them; the addressee turns to the speaker first and looks longest.
 *   - between turns a short PAUSE (GROUP_TALK.gap_s); the one spoken to usually answers
 *     (addressee_next_p), and the next turn is addressed back to the one who spoke.
 *   - sometimes the addressee CUTS IN (cut_p): the turn ends early, with no pause, and the one
 *     who cut in speaks next, to the one they cut off. Only the addressee cuts in, so the one
 *     seen being spoken to is the one who interrupts. The floor is never held by two at once
 *     (human-days.js's talks have always had one speaker at a time).
 *   - listeners turn to a new speaker each after their own short delay (react_s), not together;
 *     they look at the speaker for a while (gaze_s), glance away (away_s) and look back. A
 *     speaker looks at their listeners less than they are looked at (Argyle and Cook's
 *     observation that listeners look at speakers about twice as much as speakers look at
 *     listeners), moving between listeners in a group of three or four. No one looks at the same
 *     face for longer than max_stare_s at a stretch.
 *   - nods fall inside the turn, one listener at a time (nod_sep_s apart), only while that
 *     listener is looking at the speaker.
 *   - a company of more than FLOOR_MAX splits into conversations of two to four (neighbours in the
 *     order the caller gives, round the ring), each with its own turns: a meal of eleven is not
 *     one speaker and ten listeners.
 *   - each conversation's first turn starts after its own seeded pause (first_s), so the talks of
 *     the town do not begin together.
 *
 * Everything is seeded by the talk's key and the members' keys: a harness sees the same talk on
 * every load (tools/test_group_talk.mjs). This is invented incidental behaviour, reconstructed
 * animation and not recorded conduct (liberty L-human-life-3402); nothing here is said aloud or
 * claims what anyone of the period said, and nothing changes where anyone stands (the ring and
 * spacing stay human-days.js's and human-spacing.js's). Imports nothing.
 */

export const GROUP_TALK = Object.freeze({
  turn_s: [2.6, 6.8],      // a turn (human-days.js TALK.speak_s)
  gap_s: [0.25, 0.9],      // the pause between one turn and the next
  first_s: [0.4, 3.2],     // before a conversation's first turn
  cut_p: 0.14,             // a turn the addressee cuts short
  cut_at: [0.45, 0.8],     // ... at this share of its planned length
  addressee_next_p: 0.7,   // the one spoken to answers (when there is a choice)
  back_p: 0.65,            // an answer is addressed back to the one who spoke (when there is a choice)
  react_s: [0.15, 0.6],    // a listener turns to a new speaker after this; the addressee in 0.6 of it
  gaze_s: [1.6, 3.6],      // a listener looks at the speaker this long at a stretch
  away_s: [0.5, 1.3],      // then glances away this long
  hold_s: [1.2, 2.6],      // a speaker looks at one listener this long at a stretch
  speaker_away_s: [0.9, 2.2], // and away (or to another listener) this long
  nod_p: 0.4,              // a listener's chance of a nod in a turn (human-days.js TALK.nod_p)
  nod_at: [0.35, 0.9],     // where in the turn a nod falls
  nod_sep_s: 0.45,         // no two nods of one conversation nearer than this
  max_stare_s: 4.5,        // no look at the same face longer than this
  floor_max: 4,            // a conversation's most members; a larger company splits
});
export const FLOOR_MAX = GROUP_TALK.floor_max;

/** FNV-1a into mulberry32 (as human-days.js's, kept here so this imports nothing). */
export function seeded(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const span = (r, [lo, hi]) => lo + (hi - lo) * r();
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
const CAP = GROUP_TALK.max_stare_s - 0.3;

/** Splits `ids` (in ring order) into conversations of two to FLOOR_MAX neighbours: sizes as even
 *  as they can be (5 → 3 + 2, 7 → 4 + 3, 9 → 3 + 3 + 3). Fewer than two: one, unsplit. */
export function floorsOf(ids) {
  const n = ids.length;
  if (n <= FLOOR_MAX) return [ids.slice()];
  const k = Math.ceil(n / FLOOR_MAX), base = Math.floor(n / k), extra = n % k, out = [];
  let i = 0;
  for (let f = 0; f < k; f++) { const size = base + (f < extra ? 1 : 0); out.push(ids.slice(i, i + size)); i += size; }
  return out;
}

/** One conversation (a floor) of `ids`. `emit(kind, who, a, b)` receives
 *  ('talk', who, on) · ('look', who, target|null, seconds) · ('nod', who). */
function createFloor(ids, key) {
  const rand = seeded(`floor:${key}:${ids.join('|')}`);
  const members = ids.map((id) => ({ id, gaze: null, left: 0, since: 0, react: null, nodAt: null }));
  const byId = new Map(members.map((m) => [m.id, m]));
  const f = {
    ids, speaker: null, addressee: null, prev: null,
    phase: 'gap', t: span(rand, GROUP_TALK.first_s), turn: 0, planned: 0, cutAt: null, elapsed: 0,
    turns: 0, cuts: 0, clock: 0, lastNod: -Infinity,
  };

  function gazeAt(m, target, seconds, emit) {
    if (target !== null && target === m.gaze) {
      seconds = Math.min(seconds, CAP - m.since);
      if (seconds < 0.4) { gazeAway(m, emit); return; }
    } else m.since = 0;
    m.gaze = target; m.left = seconds;
    emit('look', m.id, target, seconds + 0.15);
  }
  function gazeAway(m, emit, speaking = false) {
    const seconds = span(rand, speaking ? GROUP_TALK.speaker_away_s : GROUP_TALK.away_s);
    // A speaker of three or four may turn to another listener instead of away.
    const others = speaking ? ids.filter((id) => id !== m.id && id !== f.addressee && id !== m.gaze) : [];
    if (others.length && rand() < 0.35) { gazeAt(m, pick(rand, others), seconds, emit); return; }
    m.left = seconds;
    if (m.gaze === null) return;
    m.since = 0; m.gaze = null;
    emit('look', m.id, null, 0);
  }

  function startTurn(speaker, addressee, emit) {
    f.phase = 'turn'; f.speaker = speaker; f.addressee = addressee;
    f.planned = span(rand, GROUP_TALK.turn_s); f.elapsed = 0; f.turns++;
    f.cutAt = addressee !== null && rand() < GROUP_TALK.cut_p ? f.planned * span(rand, GROUP_TALK.cut_at) : null;
    f.turn = f.cutAt ?? f.planned;
    emit('talk', speaker, true);
    const sp = byId.get(speaker);
    sp.react = null;
    gazeAt(sp, addressee, span(rand, GROUP_TALK.hold_s), emit);
    // Nods: each listener's own moment, one at a time, before the turn ends.
    const nods = [];
    for (const m of members) {
      m.nodAt = null;
      if (m.id === speaker) continue;
      const r = span(rand, GROUP_TALK.react_s) * (m.id === addressee ? 0.6 : 1);
      m.react = r;
      if (rand() < GROUP_TALK.nod_p) nods.push({ m, at: f.planned * span(rand, GROUP_TALK.nod_at) });
    }
    nods.sort((x, y) => x.at - y.at);
    let last = -Infinity;
    for (const n of nods) {
      const at = Math.max(n.at, last + GROUP_TALK.nod_sep_s, n.m.react + 0.2);
      if (at >= f.turn - 0.1) continue;
      n.m.nodAt = at; last = at;
    }
  }

  function endTurn(emit, cut) {
    const was = f.speaker, to = f.addressee;
    emit('talk', was, false);
    for (const m of members) { m.react = null; m.nodAt = null; }
    f.prev = was; f.speaker = null;
    if (cut) { f.cuts++; startTurn(to, was, emit); return; }
    f.phase = 'gap'; f.t = span(rand, GROUP_TALK.gap_s);
  }

  function nextTurn(emit) {
    const was = f.prev;
    const others = was === null ? ids : ids.filter((id) => id !== was);
    let speaker;
    if (was !== null && f.addressee !== null && others.includes(f.addressee) && (others.length === 1 || rand() < GROUP_TALK.addressee_next_p)) speaker = f.addressee;
    else speaker = pick(rand, others);
    const listeners = ids.filter((id) => id !== speaker);
    const addressee = was !== null && listeners.includes(was) && (listeners.length === 1 || rand() < GROUP_TALK.back_p) ? was : pick(rand, listeners);
    startTurn(speaker, addressee, emit);
  }

  f.step = (dt, emit) => {
    if (ids.length < 2) return;
    f.clock += dt;
    if (f.phase === 'gap') {
      f.t -= dt;
      if (f.t <= 0) nextTurn(emit);
    } else {
      f.elapsed += dt;
      if (f.elapsed >= f.turn) endTurn(emit, f.cutAt !== null);
    }
    for (const m of members) {
      m.since += dt;
      if (f.phase === 'turn' && m.react !== null) {
        m.react -= dt;
        if (m.react <= 0) {
          m.react = null;
          const g = m.id === f.addressee ? 1.15 : 1;
          gazeAt(m, f.speaker, Math.min(CAP, span(rand, GROUP_TALK.gaze_s) * g), emit);
          continue;
        }
      }
      if (f.phase === 'turn' && m.nodAt !== null && f.elapsed >= m.nodAt) {
        // One nod at a time in a conversation, across a change of turn too.
        const wait = f.lastNod + GROUP_TALK.nod_sep_s - f.clock;
        if (wait > 0) m.nodAt = f.elapsed + wait < f.turn - 0.1 ? f.elapsed + wait : null;
        else {
          m.nodAt = null;
          if (m.gaze === f.speaker) { f.lastNod = f.clock; emit('nod', m.id); }
        }
      }
      m.left -= dt;
      if (m.left > 0) continue;
      // Waiting to turn to a new speaker: a look that has run its time still ends.
      if (m.react !== null) { if (m.gaze !== null) gazeAway(m, emit); continue; }
      const speaking = m.id === f.speaker;
      // Who this one looks back to: a speaker to their addressee, a listener to the speaker; in a
      // pause between turns, to the one who just spoke, or (that one) to whom they spoke.
      const back = f.phase === 'turn' ? (speaking ? f.addressee : f.speaker) : (m.id === f.prev ? f.addressee : f.prev);
      if (m.gaze === null && back !== null && back !== m.id) {
        gazeAt(m, back, speaking ? span(rand, GROUP_TALK.hold_s) : span(rand, GROUP_TALK.gaze_s), emit);
      } else gazeAway(m, emit, speaking);
    }
  };
  f.talking = () => f.speaker;
  return f;
}

/**
 * The talk of one company. `update(dt, ids, emit)` every frame with its members now, in ring
 * order (a change of members re-forms its conversations; one that keeps the same members keeps
 * its turn); `emit` as createFloor's. `talking()` → the ids speaking now.
 */
export function createGroupTalk(key) {
  let sig = null, floors = [];
  const silent = () => {};
  return {
    get floors() { return floors; },
    update(dt, ids, emit = silent) {
      const s = ids.join('\u0001');
      if (s !== sig) {
        sig = s;
        const next = floorsOf(ids).map((g) => floors.find((f) => f.ids.join('\u0001') === g.join('\u0001')) ?? createFloor(g, key));
        // A speaker whose conversation was re-formed stops (the caller stops one who left).
        for (const f of floors) if (!next.includes(f) && f.speaker !== null && ids.includes(f.speaker)) emit('talk', f.speaker, false);
        floors = next;
      }
      for (const f of floors) f.step(dt, emit);
    },
    talking() { return floors.map((f) => f.speaker).filter((id) => id !== null); },
  };
}
