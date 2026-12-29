/**
 * trek.js — T-4123, treks: jaunts the visitor plays rather than watches.
 *
 * Kevin, 2026-12-09 ("Chicago App Next", testing 1871): guided, game-like missions ("go to the X,
 * find the Y"), short, medium and long (5, 10 and 20 minutes), with directions in the street's own
 * words and arrows, an end at any time ("End trek?", then a Trek ended screen) and a Trek complete
 * screen with a reward. He approved the design 2026-12-10 and asked for the four short walks first.
 *
 * A trek is written like a jaunt (data/treks/<year>.json: a title, a premise, stops with their text
 * and evidence), but nothing carries the visitor between its stops. The visitor walks, and each
 * goal checks them (`sense`, read four times a second by main.js):
 *
 *   reach   on foot within `r` metres of `at` (and, with `below_y`, on ground lower than it: a tunnel)
 *   look    on foot within `r` of `at`, and facing `look_at` within `within_deg`
 *   board   aboard the vehicle the goal names (`vehicle`: a key main.js knows how to read)
 *
 * A goal may carry `limit_s`: reached inside it, the visitor beats the clock; past it the goal still
 * counts but the trek's top star is gone. The trek's own clock gives one, two or three stars against
 * its par time.
 *
 * Pure: no DOM, no THREE. tools/test_treks.mjs runs it in Node, and checks every trek in data/treks.
 */

/** Starts nearer than this (m) begin where the visitor stands; farther, the trek offers the way there. */
export const NEAR_START_M = 300;
/** The 1835 bridge is walkable but its approaches do not join the street
 *  network. A plain search still checks water, decks, collisions and steps. */
export function planTrekWalk(router, from, to, goal) {
  router?.prepare?.(from, to);
  return router?.plan?.(from, to, { mode: goal?.allow_offstreet ? null : 'walk' }) ?? null;
}

/** Two stars up to this share over par, one star past it. */
export const TWO_STAR_OVER = 1.5;

const norm = (deg) => ((deg % 360) + 360) % 360;
/** Compass bearing (0 = north, clockwise) from a to b ([e, n] or { e, n }). */
export function bearingOf(a, b) {
  const [ae, an] = Array.isArray(a) ? a : [a.e, a.n];
  const [be, bn] = Array.isArray(b) ? b : [b.e, b.n];
  return norm(Math.atan2(be - ae, bn - an) * 180 / Math.PI);
}
/** The signed turn from bearing a to bearing b, -180..180 (positive = to the right). */
export const turnOf = (a, b) => ((b - a + 540) % 360) - 180;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const CARDINALS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The eight-point compass word for a bearing. */
export const cardinalWord = (deg) => CARDINALS[Math.round(norm(deg) / 45) % 8];

/** Seconds as the clock on the banner reads them: 4:07, or 1:02:09 past an hour. */
export function clockText(s) {
  const t = Math.max(0, Math.floor(s ?? 0));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const two = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** Stars for a finished trek: three inside par, two inside par × TWO_STAR_OVER, else one; a missed
 *  clock on any goal takes the third star. */
export function starsFor(elapsedS, parS, { missed = 0 } = {}) {
  let stars = !(parS > 0) ? 3 : elapsedS <= parS ? 3 : elapsedS <= parS * TWO_STAR_OVER ? 2 : 1;
  if (missed > 0) stars = Math.min(stars, 2);
  return stars;
}

/**
 * The street a short piece of the way runs along: the named line (`{ name, e0, n0, e1, n1 }`, the
 * context city's centrelines) nearest the piece's middle, within `reach` metres and within `skew`
 * degrees of its direction (either way along it). Null off the named streets.
 */
export function streetAlong(a, b, lines, { reach = 16, skew = 28 } = {}) {
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dir = bearingOf(a, b);
  let best = null;
  for (const l of lines ?? []) {
    const ex = l.e1 - l.e0, nx = l.n1 - l.n0, L2 = ex * ex + nx * nx;
    if (!(L2 > 0)) continue;
    const u = Math.max(0, Math.min(1, ((mid[0] - l.e0) * ex + (mid[1] - l.n0) * nx) / L2));
    const d = Math.hypot(mid[0] - (l.e0 + ex * u), mid[1] - (l.n0 + nx * u));
    if (d > reach) continue;
    const lb = bearingOf([l.e0, l.n0], [l.e1, l.n1]);
    const off = Math.min(Math.abs(turnOf(lb, dir)), Math.abs(turnOf(norm(lb + 180), dir)));
    if (off > skew) continue;
    if (!best || d < best.d) best = { d, name: l.name };
  }
  return best?.name ?? null;
}

/** The way ahead as legs: runs of the line that keep one heading (a bend under `bend` degrees is
 *  the same leg), each { from, to, length, bearing }. Pieces under 1 m are folded in. */
export function legsOf(points, { bend = 35 } = {}) {
  const pts = (points ?? []).filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]));
  const legs = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = dist(a, b);
    if (len < 1) { if (legs.length) { legs[legs.length - 1].to = b; } continue; }
    const br = bearingOf(a, b), last = legs[legs.length - 1];
    if (last && Math.abs(turnOf(last.bearing, br)) < bend) {
      last.to = b; last.length += len;
      last.bearing = bearingOf(last.from, b);
    } else legs.push({ from: a, to: b, length: len, bearing: br });
  }
  return legs;
}

/**
 * The banner's directions for the way ahead (`ahead`: [visitor, …, goal], Guide me's routeAhead):
 *   { head: { cardinal, street }, turn: { side, street, in_m } | null }
 * "Head north up State Street", then "Left onto Lake Street in 120 m". The first leg shorter than
 * `soon` metres with a turn after it is read as the turn itself (you are at the corner); a last
 * leg shorter than `tail` metres is the step to the goal, and no turn is said for it.
 */
export function directions(ahead, lines, { soon = 12, tail = 25 } = {}) {
  const legs = legsOf(ahead);
  // A last leg shorter than `tail` is the step across the corner to the goal, not a turn to make.
  while (legs.length > 1 && legs[legs.length - 1].length < tail) legs.pop();
  if (!legs.length) return null;
  let i = 0;
  if (legs.length > 1 && legs[0].length < soon) i = 1;
  const leg = legs[i];
  const head = { cardinal: cardinalWord(leg.bearing), street: streetAlong(leg.from, leg.to, lines), bearing: leg.bearing };
  const next = legs[i + 1];
  if (!next) return { head, turn: null };
  const t = turnOf(leg.bearing, next.bearing);
  const side = Math.abs(t) > 150 ? 'back' : t > 0 ? 'right' : 'left';
  const inM = legs.slice(0, i + 1).reduce((s, l) => s + l.length, 0);
  return { head, turn: { side, street: streetAlong(next.from, next.to, lines), in_m: inM } };
}

/** How a goal stands for the visitor `p` ({ e, n, bearingDeg, flying, groundY }). */
export function goalMet(goal, p, vehicles = {}) {
  if (!goal || !p) return false;
  if (goal.kind === 'board') return !!vehicles[goal.vehicle];
  if (p.flying) return false;
  const at = goal.at;
  if (!at || Math.hypot(p.e - at[0], p.n - at[1]) > (goal.r ?? 12)) return false;
  // Under something (a tunnel under the river): the ground underfoot below `below_y`.
  if (Number.isFinite(goal.below_y) && !(Number.isFinite(p.groundY) && p.groundY < goal.below_y)) return false;
  if (goal.kind === 'look') {
    const want = bearingOf([p.e, p.n], goal.look_at);
    return Math.abs(turnOf(p.bearingDeg ?? 0, want)) <= (goal.within_deg ?? 30);
  }
  return true;
}

/** Is the visitor within the arrival ring of a look goal but not yet facing it? (The banner says
 *  "Look …" then.) */
export function atLookGoal(goal, p) {
  return goal?.kind === 'look' && !!p && !p.flying && !!goal.at
    && Math.hypot(p.e - goal.at[0], p.n - goal.at[1]) <= (goal.r ?? 12);
}

/**
 * T-4153 — a goal's moment (the owner, 2026-12-11: "some kind of task/achievement/risk/reward/
 * problem/loss/gain/collect/dispense/learn fact/take action scenario at almost if not every stop").
 * A goal may carry `moment`, played on the trek card when it is reached:
 *
 *   learn    a fact, `text`, from the goal's own evidence
 *   collect  `item` goes into the visitor's pack, `text` says how
 *   give     `item` leaves the pack (`text`), or, not carried, `without` is told instead
 *   choose   `prompt` and two or three `choices` [{ id, label, text, item?, gives?, seconds? }]: an
 *            item gained or handed over, and the trek's clock moved by `seconds` (+ costs time,
 *            - saves it), so a choice is a risk taken or a price paid
 *
 * A trek may start the visitor with `pack` (a list of items: the note an errand carries).
 * `momentOf` says what the card shows for a goal now; the run applies it (`settle`).
 */
export const MOMENT_KINDS = Object.freeze(['learn', 'collect', 'give', 'choose']);

/** What the card shows for `goal`'s moment, given the items in `pack`; null when it has none.
 *  { kind, text, item, gained, lost, choices } */
export function momentOf(goal, pack = []) {
  const m = goal?.moment;
  if (!m || !MOMENT_KINDS.includes(m.kind)) return null;
  if (m.kind === 'learn') return { kind: 'learn', text: m.text };
  if (m.kind === 'collect') return { kind: 'collect', text: m.text, item: m.item, gained: m.item };
  if (m.kind === 'give') {
    const has = pack.includes(m.item);
    return has ? { kind: 'give', text: m.text, item: m.item, lost: m.item } : { kind: 'give', text: m.without ?? m.text, item: m.item, lost: null, missing: true };
  }
  return { kind: 'choose', text: m.prompt, choices: (m.choices ?? []).map((c) => ({ ...c,
    // A choice that hands over an item not carried is told, and costs nothing more.
    ...(c.gives && !pack.includes(c.gives) ? { gives: null, text: c.without ?? c.text } : {}) })) };
}

/** A choice's outcome on a pack: { pack, gained, lost, seconds, text }. */
export function choiceOutcome(choice, pack = []) {
  const next = pack.slice();
  let gained = null, lost = null;
  if (choice?.gives && next.includes(choice.gives)) { next.splice(next.indexOf(choice.gives), 1); lost = choice.gives; }
  if (choice?.item && !next.includes(choice.item)) { next.push(choice.item); gained = choice.item; }
  return { pack: next, gained, lost, seconds: Number.isFinite(choice?.seconds) ? choice.seconds : 0, text: choice?.text ?? '' };
}

/**
 * One trek under way. `trek` is a record of data/treks/<year>.json. `now()` is the clock in
 * seconds (the page's own; it runs while the tab shows and the trek is not paused).
 *
 * Phases: 'getting-there' (walking to the start, when it was far) → 'running' → 'complete' | 'ended'.
 */
export function createTrekRun(trek, { now = () => Date.now() / 1000, from = null } = {}) {
  const goals = trek.goals ?? [];
  const start = trek.start?.at ?? goals[0]?.at;
  const far = from && start ? dist([from.e, from.n], start) > (trek.start?.r ?? NEAR_START_M) : false;
  const s = {
    trek, phase: far ? 'getting-there' : 'running', index: 0,
    t0: far ? null : now(), goalT0: far ? null : now(), done: [], missed: 0, elapsed: 0, result: null,
    pack: Array.isArray(trek.pack) ? trek.pack.slice() : [], learned: [], shift: 0, chosen: {},
  };
  const goal = () => (s.phase === 'getting-there'
    ? { id: '_start', kind: 'reach', at: start, r: trek.start?.r ?? 20, allow_offstreet: trek.start?.allow_offstreet, label: trek.start?.label ?? goals[0]?.label }
    : goals[s.index] ?? null);

  function begin() {
    if (s.phase !== 'getting-there') return false;
    s.phase = 'running'; s.t0 = now(); s.goalT0 = s.t0;
    return true;
  }

  /** Read the visitor; returns an event when something changed: { type: 'started' | 'goal' |
   *  'complete', goal, index, beat } or null. */
  function sense(p, vehicles = {}) {
    if (s.phase === 'complete' || s.phase === 'ended') return null;
    const g = goal();
    if (s.phase === 'running') s.elapsed = Math.max(0, now() - s.t0 + s.shift);
    if (!goalMet(g, p, vehicles)) return null;
    if (s.phase === 'getting-there') { begin(); return { type: 'started', goal: goals[0], index: 0 }; }
    const took = now() - s.goalT0;
    const beat = g.limit_s ? took <= g.limit_s : null;
    if (beat === false) s.missed++;
    s.done.push({ id: g.id, took_s: took, beat });
    // The goal's moment: a fact learned, an item collected or handed over. A choice waits for the
    // visitor (`choose`).
    const moment = momentOf(g, s.pack);
    if (moment?.kind === 'learn') s.learned.push(g.id);
    if (moment?.gained && !s.pack.includes(moment.gained)) s.pack.push(moment.gained);
    if (moment?.lost) s.pack.splice(s.pack.indexOf(moment.lost), 1);
    s.index++;
    s.goalT0 = now();
    if (s.index >= goals.length) {
      s.phase = 'complete';
      s.elapsed = Math.max(0, now() - s.t0 + s.shift);
      s.result = { elapsed_s: s.elapsed, stars: starsFor(s.elapsed, trek.par_s, { missed: s.missed }), missed: s.missed, pack: s.pack.slice() };
      return { type: 'complete', goal: g, index: s.index - 1, beat, result: s.result, moment };
    }
    return { type: 'goal', goal: g, index: s.index - 1, beat, next: goals[s.index], moment };
  }

  /** T-4153: the visitor picks `choiceId` at the goal `goalId` reached (once a goal); returns the
   *  outcome ({ pack, gained, lost, seconds, text }) or null. Its seconds move the trek's clock. */
  function choose(goalId, choiceId) {
    if (s.chosen[goalId] || s.phase === 'ended') return null;
    const g = goals.find((x) => x.id === goalId);
    if (!g || !s.done.some((d) => d.id === goalId) || g.moment?.kind !== 'choose') return null;
    const c = momentOf(g, s.pack).choices.find((x) => x.id === choiceId);
    if (!c) return null;
    const out = choiceOutcome(c, s.pack);
    s.pack = out.pack;
    s.chosen[goalId] = choiceId;
    if (s.phase === 'complete') {
      s.elapsed = Math.max(0, s.elapsed + out.seconds);
      s.result.elapsed_s = s.elapsed; s.result.stars = starsFor(s.elapsed, trek.par_s, { missed: s.missed }); s.result.pack = s.pack.slice();
    } else s.shift += out.seconds;
    return out;
  }

  /** The visitor stops: the Trek ended screen's numbers. */
  function end() {
    if (s.phase === 'complete' || s.phase === 'ended') return s.result;
    if (s.phase === 'running') s.elapsed = Math.max(0, now() - s.t0 + s.shift);
    s.phase = 'ended';
    s.result = { elapsed_s: s.elapsed, reached: s.done.length, of: goals.length, ended: true };
    return s.result;
  }

  /** Seconds left on the current goal's clock, or null when it has none. */
  function timeLeft() {
    const g = goal();
    if (s.phase !== 'running' || !g?.limit_s) return null;
    return g.limit_s - (now() - s.goalT0);
  }

  return {
    sense, end, begin, timeLeft, choose,
    /** T-4153: what the visitor carries, the goals whose fact was learned, the choices made. */
    get pack() { return s.pack.slice(); },
    get learned() { return s.learned.slice(); },
    get chosen() { return { ...s.chosen }; },
    get goal() { return goal(); },
    get phase() { return s.phase; },
    get index() { return s.index; },
    get count() { return goals.length; },
    /** T-4153: the goals reached so far, in order: [{ id, took_s, beat }]. */
    get done() { return s.done.slice(); },
    get elapsed() { return s.phase === 'running' ? Math.max(0, now() - s.t0 + s.shift) : s.elapsed; },
    get result() { return s.result; },
    get trek() { return trek; },
    get far() { return far; },
  };
}

/**
 * The visitor's trek records, kept in this browser only: { [trekId]: { best_s, stars, times, last } }.
 * `storage` is localStorage or a stand-in; a refusal leaves the record unsaved and says nothing.
 */
export const RECORD_KEY = 'chicago4d.treks.v1';
export function readRecords(storage) {
  try { const v = JSON.parse(storage?.getItem?.(RECORD_KEY) ?? 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
export function recordFinish(storage, trekId, result, day = new Date().toISOString().slice(0, 10)) {
  const all = readRecords(storage);
  const was = all[trekId] ?? null;
  const best = was?.best_s != null ? Math.min(was.best_s, result.elapsed_s) : result.elapsed_s;
  const stars = Math.max(was?.stars ?? 0, result.stars ?? 0);
  all[trekId] = { best_s: Math.round(best), stars, times: (was?.times ?? 0) + 1, last: day };
  try { storage?.setItem?.(RECORD_KEY, JSON.stringify(all)); } catch { /* not saved */ }
  return { record: all[trekId], newBest: !was || result.elapsed_s < (was.best_s ?? Infinity) };
}
