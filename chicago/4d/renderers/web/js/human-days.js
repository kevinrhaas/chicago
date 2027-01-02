// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-days.js — a person's day: where they are at each hour, indoors or out and at what,
 * on the scene's own date; and asking at a door for someone inside (T-3463..T-3467).
 *
 * The owner, 2026-11-08, of the 1812 town (the Kinzies, Black Partridge, Lalime and
 * "everyone"): *"Follow the same rules for deployment of these people some inside and others
 * active and doing what they would be doing as normal activities per time of day"*, *"If
 * they are inside I can walk to door and ask for any person inside"*, and *"if we set to
 * winter lalime would exist and we will need him for the murder jaunt"*. So a record's
 * `behaviour` may carry:
 *
 *   presence  { from, to }   ISO dates (either may be left out) the person is in the scene
 *                            at all. Off them they are nowhere: not drawn, not met, not asked
 *                            for. Jean Lalime is until 17 June 1812, the day he was killed; so
 *                            the winter scene (Settings › Season, 15 February) and the murder
 *                            jaunt's June stops have him, and 14 August does not.
 *   day       [{ dates?, chance?, spans }]   the first variant whose `dates` hold the
 *                            scene's date (or that has none) is the day played. `dates` is
 *                            {from, to} (ISO) and may add `months` ([1-12]) and `years`
 *                            ({from, to}: a run of years the months recur in). A variant with
 *                            `chance` (0-1) is a day that comes only so often (a Potawatomi
 *                            family in to trade "about one day in five"): on the other dates,
 *                            seeded by the person and the date, they are away. Its spans
 *                            cover 0-24 h, each `{ from, to, indoors, where, at, activity, ... }`:
 *
 *     indoors: true        in `where` (a structure id): not drawn; the building's door
 *                          offers Ask for <them>; with `away`, off the scene altogether
 *     indoors: false       out at `at` ({local_e, local_n, heading_deg}), doing `activity`:
 *       stand              standing there, turned to heading_deg (the life layer looks about)
 *       talk               with whoever else's span names the same `knot` at that hour: one
 *                          speaks, hand moving, the others look at him, nod; the speaker
 *                          changes (as human-duties.js's knot, without the walking apart)
 *       work               at a job there: from `at` to each of `spots` (a few metres about
 *                          it) and back, a while at each, turned to the work (heading_deg)
 *       walk               to and fro between `at` and `to_point` (by way of `via`, a list
 *                          of points, when given), a pause at each end; with `once`, from `at`
 *                          by `via` to `to_point` and there they stand (a path walked once)
 *
 * EVERYONE APART, EVERYONE AT SOMETHING (T-3504). The owner, 2026-11-08, of two figures standing
 * in one place on the 1812 parade: *"two people occupying the same space? Prevent that"*, and
 * *"give everyone a purpose or task so they are all not standing around idly"*. A span as written
 * is played (`plan()`, once per scene date) so that:
 *   - the people of one talk stand in a ring about the knot's place, facing in (RING), unless their
 *     own `at`s already stand them apart: a knot's records all name the knot's one point;
 *   - two or more people standing out at once within GROUP_M of each other are a company and
 *     talk (an implicit knot, in a ring about where they stood): waiting at the factory, an
 *     evening at the yard, a muster;
 *   - one person standing alone is at a job there (`work` about two spots a few metres off,
 *     POTTER), unless the span is a post (a sentry, a watch, a guard: POST_RE), which is stood.
 * Where and when stay the record's; only how the hour is spent is filled in (liberty
 * L-t3504-people-apart). human-spacing.js keeps whoever is left too close a body's width apart.
 *
 * A PURPOSE FOR EVERY PART OF THE DAY (T-3505). The owner, 2026-11-08: *"I do not want to have
 * everyone standing in groups talking, it's fine if there are conversations that come together
 * and break up, but the whole day of theirs should not be spent talking, they should be doing
 * something their duty or other normal activities. Some if not many can be inside"*, and *"the
 * people should look natural that they are doing ordinary things on a loop ... They can take
 * breaks and go in and out of houses and buildings"*. The hour on the scene's clock stands still
 * while the visitor looks about, so a span is played as a round, on the layer's own clock (real
 * seconds), seeded so that a harness sees the same round on every load:
 *   - a talk (written, or a company) is a GATHERING that comes and goes: every GATHER.every_s or
 *     so (the knot's own beat) its people come together for GATHER.for_s, each of them seeded to
 *     come or not that time (join_p, two at least), stand in its ring and talk, and part again;
 *   - between gatherings each of them is at their OWN job, a few metres out from the ring and
 *     turned from it (OWN: a spot and two more about it, worked to and fro), or, a child, at play
 *     (PLAY: running between three places further off); a talk that names no one else is a job;
 *   - out at a job or a talk, someone whose day has them in a building whose door is within
 *     BREAK.reach_m of their place now and then goes in for a while and comes out again (BREAK):
 *     the door offers Ask for them while they are in, as for anyone inside;
 *   - a job's and a play's places are clear of every building and never across a wall
 *     (`clearWayOf`, the footprints the walker keeps out of), else tried at another bearing.
 * A figure the visitor can see but who is beyond NEAR_M keeps their round where it is (no jump
 * from a job to a ring in plain view); within it they walk from one to the next.
 *
 * EVERY YEAR (T-3516): main.js plays 1835's and 1904's people's days too, each by its own
 * data/humans/doors_<year>.json (tools/derive_doors_scene.py); their days are written by
 * docs/RESEARCH/people-days-1835-1904/days.py. A talk whose people stand further apart than
 * GATHER.spread_m (the Glessner court's cook, cook and stable helper) gathers in a ring about the
 * one of them nearest their middle; each keeps a job about their own place between.
 *
 * Between spans a person walks: out of the door of the building they were in, to the next
 * span's place, or from where they are to the door and in. The way is the router's (route.js)
 * when there is one, else straight. Far from the visitor (beyond NEAR_M), no one walks: they
 * are put where the span has them, so a visitor coming up finds each person at the hour's work.
 *
 * DOORS: data/humans/doors_1812.json (tools/derive_doors_1812.py, read off the models). Each
 * door is an Interact thing (interact.js): while anyone is in the building it offers Ask for
 * <name>, for each of them (ASK_PAGE at a time, with Others inside… for the rest). Asked, the
 * person comes to the door after a knock and a wait, out of it, and up to the visitor (MEET_M
 * short), turns to them and touches a hat; their card opens if the visitor presses on them as
 * for anyone. They stay while the visitor is near; once the visitor has walked off (STAY_M,
 * for LEAVE_S) or after STAY_S, they go back to what the hour has them doing, in by the same
 * door if that is indoors. A soldier in quarters (human-duties.js `behaviour.hours`, with
 * `behaviour.quarters` naming the building) is asked for the same way.
 *
 * DOORS THAT OPEN, STAIRS THAT ARE CLIMBED (T-3524). The owner, 2026-11-08, of the Glessner
 * court: *"when people enter the glessner house from the rear they just kind of disappear at the
 * staircase i think the door should work and the stairs and they should come up and down the
 * stairs"*. A door the caller's `passages` knows by its id (house-doors.js § passages: Glessner's
 * court service entrance and its Eighteenth Street side door) is walked through, not vanished
 * at: going in, a person walks to the foot of its way, up every tread to the door, which opens
 * before them (it starts to as they come within OPEN_AHEAD_M; they wait at it till it is open),
 * through it, and only then are they indoors, and it shuts behind them; coming out, it opens,
 * they step out of the dark behind it, it shuts once they are PASSAGE.shut_past_m past it, and
 * they walk down to the ground. A person called to the door comes down it to the visitor and
 * goes back up it. While anyone is on the way they finish it (no new hour, round or call
 * turns them on a stair); the way is used one direction at a time, a follower PASSAGE.follow_s
 * behind whoever went before, so nobody meets anybody on a tread; the door stays open while
 * anyone holds it. Far from the visitor (beyond NEAR_M), as before, they are put in or out.
 *
 * INSIDE ONLY: people carded but not drawn (the gathering's lodges) come in an `inside` list,
 * { people: [{ person, name, home, door?, presence?, ask_order? }] }. On their dates they are in
 * `home` and offered at its doors (at `door` if given, else at one of its doors picked by their
 * id) beside anyone drawn in there. Asked for, the caller's `spawn(entry, door)` builds their
 * figure at the step (or returns null and the knock goes unanswered); once let go they walk
 * back in by the same door and `despawn(actor)` takes the figure away. Nothing of theirs is
 * built until they are asked for.
 *
 * L1 holds (data/humans/contract.json § l1): nothing is said, no event of the day is acted
 * out. Every timing is seeded by the person's id, so a harness sees the same hour on every
 * load. Where and what are reconstructed (each record's provenance and liberty); this layer
 * plays them. Nothing here knows the DOM; tools/test_human_days.mjs drives it with stand-ins.
 */

/** FNV-1a into mulberry32, as human-duties.js's (kept here so this imports nothing). */
function seededRandom(key) {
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

export const DAY_ACTIVITIES = Object.freeze(['stand', 'talk', 'work', 'walk']);
/** Seconds: at each work spot; at each end of a walk; a speaker's turn in a talk. */
export const WORK = Object.freeze({ at_s: [7, 18], first_s: [0, 9] });
/** T-3553: work done sat, kneeling or crouched at one place (human-tasks.js), not moved about. */
const STILL_TASKS = new Set(['sew', 'whittle', 'eat', 'cook', 'scrub', 'wash', 'scrape', 'cut', 'smoke', 'clean_gun', 'harness', 'brush', 'fish', 'play',
  'jacks', 'top', 'skip']);
export const WALK = Object.freeze({ pause_s: [3, 9] });
export const TALK = Object.freeze({ speak_s: [2.6, 6.8], nod_p: 0.4 });
/** Within this of the visitor a person walks between places; beyond it, is put there. */
export const NEAR_M = 90;
/** A door: how near to stand to it; a knock and the wait before the door is answered. */
export const DOOR_REACH_M = 2.4;
export const ANSWER_S = 2.5;
/** Coming to a visitor, they stop this short; no further from the door than COME_M. */
export const MEET_M = 1.3;
export const COME_M = 9;
/** Called out: they stay STAY_S at most, and leave once the visitor is STAY_M off for LEAVE_S. */
export const STAY_S = 150;
export const STAY_M = 12;
export const LEAVE_S = 4;
/** How many Ask for <name> a door offers at once. */
export const ASK_PAGE = 6;
const HEAD_M = 1.6;
/** Milliseconds of new days begun in one frame (Bill's PC, 2026-12-07): the Battle of Fort
 * Dearborn jaunt turns the date, every person's day begins again at once and each one's walk is
 * planned on the route grid inside that frame: 3.2 s of a 6.8 s stand-still on a UHD 630 (its
 * worst frame 6.1 s, 4.4 s with this). Past this budget the rest begin on the frames after, a few
 * frames late, as no one sees. */
const ENTER_BUDGET_MS = 12;
/** T-3554: two in a chat face each other to within this many degrees. */
export const FACE = Object.freeze({ slack_deg: 20 });
/** T-3504: a talk's ring: neighbours GAP_M apart, never nearer the middle than MIN_R_M; a knot
 *  whose people already stand SPREAD_M apart keeps their own places. */
export const RING = Object.freeze({ gap_m: 0.95, min_r_m: 0.6, spread_m: 0.7 });
/** People standing out at the same time this near one another are one company (they talk). */
export const GROUP_M = 6;
/** One person standing alone, not at a post, works about two spots this far off their place. */
export const POTTER = Object.freeze({ off_m: [1.4, 3.0], spots: 2 });
/** T-3553: a job's haul to a named spot further than this (m) is, for the crowd, a walk to and fro. */
export const HAUL_WALK_M = 4;
/** T-4172 (L9): a haul's thing (human-tasks.js `haul`) as crowd.js draws it afar (its LOADS). */
export const HAUL_LOADS = Object.freeze({ crate: 'crate', sack: 'sack', keg: 'keg', boards: 'boards', armful: 'armful', bricks: null, stone: null, pail: null });
/** What a post is: the span's own words say the person keeps a watch there. */
export const POST_RE = /\b(sentry|sentinel|sentries|guard|watch|post|picket|lookout)\b/i;
/** T-3505: a gathering's beat (each knot its own, seconds), how long it lasts, the chance each of
 *  its people comes to it. T-3516: people further apart than spread_m gather in a ring about the
 *  one of them nearest their middle, those within reach_m of that one. */
export const GATHER = Object.freeze({ every_s: [75, 150], for_s: [24, 52], join_p: 0.75, spread_m: 6, reach_m: 30 });
/** T-3505: one's own job between gatherings: out_m from the ring, its two more spots off_m about it. */
export const OWN = Object.freeze({ out_m: [1.8, 3.4], off_m: [1.2, 2.6], spots: 2, tries: 6 });
/** T-3505: a child's play between gatherings: three places this far about where they stood. */
export const PLAY = Object.freeze({ off_m: [2.5, 6], spots: 2 });
/** T-3553 (owner, 2026-12-07: "she can walk around and inspect the house"): someone looking things
 *  over walks the grounds between three places this far about their own, stopping at each a while. */
export const GROUNDS = Object.freeze({ off_m: [3, 7], spots: 3, at_s: [8, 16] });
/** T-3524: a passage (a door drawn people open, up its stair): it starts to open this far ahead
 *  of them; they wait at it at most open_wait_s; it shuts once they are shut_past_m beyond it;
 *  a follower starts up follow_s after the last one; one waits for a way in use at most busy_s;
 *  a passage taking longer than stuck_s is let go. */
export const PASSAGE = Object.freeze({ open_ahead_m: 2.2, open_wait_s: 5, shut_past_m: 1.3, follow_s: 3, busy_s: 25, stuck_s: 60, body_wait_s: 12,
  // T-4321 (H36): one waiting for a busy way stands this far beside its foot, and this far back.
  aside_m: 1.1, aside_back_m: 0.5 });
/** T-3505: a break indoors: a door this near; a beat of every_s, the break for_s, in p of beats. */
export const BREAK = Object.freeze({ reach_m: 45, every_s: [150, 330], for_s: [28, 75], p: 0.55 });
/**
 * T-3573: someone at home asked for by Find or Follow steps out on a walk (`outing`): for_s
 * seconds of it, for_s more each time it runs out while the visitor is following them
 * (followed_s); their own day's walk is taken when it is at least own_min_m long.
 */
export const OUTING = Object.freeze({ for_s: 420, followed_s: 45, own_min_m: 40 });
/** T-3573: the pace (m/s) two of a household on a walk together go at (a child's). */
export const TOGETHER_M_S = 0.65;
/** T-4322 (H37): how far along the leg the second of two walking together comes beside the first. */
const BESIDE_M = 1.6;
/**
 * T-4322 (H37, round 10: the review's 1904 encounter, John and Frances Glessner on their evening
 * walk: the visitor walking up and looking at him ended their talk, she walked off with her back
 * to him and he tipped his hat to the camera). A chat of two (startSocial, not an outing):
 *   - the one waiting turns to the other coming up, within meet_m;
 *   - its two greet each other as they come face to face, one and then the other (greet_s after
 *     they stand together: the first in the first range, the second gap_s after), each looking at
 *     the one greeted for look_s: his hand to the hat, her nod, at that person;
 *   - one of them looked at by the visitor (person-attention.js, `attend(id, { look: true })`)
 *     keeps the chat, turned to the other: a glance of glance_s at the visitor, and the chat goes
 *     on (not ended by its time) until the look has moved on;
 *   - once its time is up, they part one at a time: the first after first_s, the other gap_s
 *     after, each with a last look (look_s) and a nod to the other as they turn away.
 * Invented incidental behaviour (liberty L-human-life-3402); nothing is said.
 */
export const CHAT_MEET = Object.freeze({ greet_s: [0.4, 1.1], gap_s: [0.7, 1.6], look_s: 1.8, glance_s: 1.2, meet_m: 4,
  part: Object.freeze({ first_s: [0.2, 0.8], gap_s: [0.9, 2.4] }) });
/**
 * T-4322 (H37, round 11: the Mac check, 2026-12-27, of Mr. and Mrs. Stanley Field before 1808
 * Prairie: "within half a metre of each other for about 19 of the 60 s, as close as 0.16 m, so
 * their bodies overlap"). The days written for a household's people out of doors lay every walk
 * along its frontage on one line (tools/prairie_people.py): his "walk along the house frontage"
 * and her "taking the air ... along the frontage" ran 2 cm apart, each to and fro through the
 * other, and through the place where the other stood; human-spacing.js's push at MIN_M was all
 * that kept them apart, at the last moment. In 1904 834 of the 1,968 pairs of spans when two of a
 * household are out at once with a walk lie within m of each other. So a walk to and fro is laid
 * on its own LANE: the household's spans out of doors that day that overlap in time are taken in
 * order (by person, then hour), and each walk is moved square across its own line (or, where it
 * crosses another's, along it), by step_m at a time up to max_m, until its line and its ends keep m
 * (centre to centre: two shoulders and an arm's room, as people pass on a walk) from every place
 * another of them stands and every walk laid before it (two lines that cross in their middles are
 * left to cross: those two pass there at a walk, as anyone does, human-spacing.js), where
 * its new line is clear of walls (the day's `clear`) and stairs (`standClear`). Standing places
 * are never moved; one that cannot be cleared keeps the lane that leaves the most room. The crowd
 * draws them afar on the same lanes (`outdoors`). Invented incidental behaviour (liberty
 * L-human-life-3402); where and when stay the record's.
 * Round 12 (the open item after #3391: "the 1835 town has 297 pairs under 0.6 m"): in a templated
 * town (1835's, 1871's) a talk at the door is not stood where its routine says but in a knot about
 * the middle of everyone out talking there (street-knots.js), a ring up to knot_r_m round (six at
 * RING.gap_m); so there a walk keeps its room from that ring, knot_r_m past each talker's place, and
 * may be moved as far as town_max_m to find it (a boarding house's eight children at play beside ten
 * men at a pipe at one door).
 */
export const LANE = Object.freeze({ m: 0.85, step_m: 0.15, max_m: 1.8, town_max_m: 4.5, knot_r_m: 0.95 });
/** Nearest approach of two polylines (a single point is a line of one). */
export function lineGap(P, Q) {
  const A = P.length > 1 ? P : [P[0], P[0]], B = Q.length > 1 ? Q : [Q[0], Q[0]];
  let m = Infinity;
  for (let i = 0; i < A.length - 1; i++) for (const q of B) m = Math.min(m, segDist(q, A[i], A[i + 1]));
  for (let i = 0; i < B.length - 1; i++) for (const q of A) m = Math.min(m, segDist(q, B[i], B[i + 1]));
  return m;
}
/**
 * The lanes of one household's day: `spans` [{ key, from, to, walk, pts: [{e, n}] }] (walk: a walk
 * to and fro whose line may move; else a place stood at or a line kept); returns key -> { de, dn }
 * for each walk moved. `clear(a, b)` says a leg is clear, `blocked(q)` a place is not stood on.
 */
export function walkLanes(spans, { clear = () => true, blocked = () => false, max_m = LANE.max_m } = {}) {
  const out = new Map();
  const overlap = (a, b) => a.from < b.to && b.from < a.to;
  const walks = spans.filter((s) => s.walk && s.pts.length > 1).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const laid = [];
  for (const w of walks) {
    // (A place's `r`: how far past it its stander may stand, a knot's ring at the door.)
    const near = [...spans.filter((s) => !s.walk && s.who !== w.who && overlap(s, w)).map((s) => ({ pts: s.pts, r: s.r ?? 0 })),
      ...laid.filter((l) => l.who !== w.who && overlap(l, w)).map((l) => ({ pts: l.pts, r: 0 }))];
    const shifted = (k) => w.pts.map((q) => ({ e: q.e + k.de, n: q.n + k.dn }));
    // T-4325: each neighbour can only shrink the room. Once a shift
    // cannot clear the lane or improve the fallback, it needs no more
    // neighbours, building checks or searches for a place to stand.
    const room = (pts, fallback = -Infinity) => {
      let m = Infinity;
      for (const q of near) {
        m = Math.min(m, lineGap(pts, q.pts) - q.r);
        if (m < LANE.m && m <= fallback) break;
      }
      return m;
    };
    let best = { de: 0, dn: 0 }, bestRoom = room(w.pts);
    if (bestRoom < LANE.m) {
      const a = w.pts[0], b = w.pts[w.pts.length - 1], L = Math.hypot(b.e - a.e, b.n - a.n) || 1;
      const fe = (b.e - a.e) / L, fn = (b.n - a.n) / L;
      // Square across the line first (to its right, then its left), then along it and between:
      // a walk crossing another's ends its leg on that line wherever it is moved across.
      const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2],
        [-Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2]];
      let found = false;
      for (let d = LANE.step_m; d <= max_m + 1e-9 && !found; d += LANE.step_m) {
        for (const [along, across] of dirs) {
          const k = { de: (fe * along + fn * across) * d, dn: (fn * along - fe * across) * d }, pts = shifted(k);
          const r = room(pts, bestRoom + 0.05);
          if (r < LANE.m && r <= bestRoom + 0.05) continue;
          if (!pts.every((q) => clear(q, q) && !blocked(q)) || !pts.slice(1).every((q, i) => clear(pts[i], q))) continue;
          if (r >= LANE.m) { best = k; bestRoom = r; found = true; break; }
          if (r > bestRoom + 0.05) { best = k; bestRoom = r; }
        }
      }
    }
    if (best.de || best.dn) out.set(w.key, best);
    laid.push({ ...w, pts: shifted(best) });
  }
  return out;
}
/**
 * T-3553 (the owner, 2026-11-16: "make sure there are people present and doing interactive works
 * and daily activities and relevant actions and in scene of jaunt all eras"): at a jaunt stop
 * with no stage or hosts of its own the town's people within r_m of its stand stay out about
 * their day. Where fewer than min_full (min_light at the Light tier) are out, someone at home
 * within door_m of the stand comes out for out_s, one each every_s (one still on their way out
 * for coming_s counts as out), the stop's own building
 * first: to work about their door when it is within by_door_m of the stand, else on an errand
 * up the street to errand_m short of it and back.
 */
/** T-3553: within `m` of the visitor, the crowd's hand-over may build `extra` past `crowdNear`. */
export const CROWD_CLOSE = Object.freeze({ m: 18, extra: 4 });
export const JAUNT_LOCALS = Object.freeze({ r_m: 70, min_full: 3, min_light: 2, door_m: 65, by_door_m: 25, errand_m: 12, out_s: 240, every_s: 2, coming_s: 20 });
// T-3553: how far before a house its household's people count as out at its door, for a talk that
// would call one more of them out (`householdOut`, main.js: 1904's three, as their days take turns).
export const HOUSEHOLD_OUT_M = 18;
/**
 * T-3520: children (the owner, 2026-11-08, of the 1812 fort yard: "the kids should not be all
 * over the place", "occasionally there are kids together playing" but not "such a centerpiece";
 * "when so many kids and no parents they should leave and come out of the door"). A child goes
 * in for a door within reach_m (a household's own house is further off than a man's workplace);
 * spends p of its beats of every_s indoors for for_s; when out on its own plays by its own door,
 * door_m out from the step, rather than about the parade; and a gathering of children only
 * comes together on a slower beat (play_every_s) and for a while (play_for_s).
 */
export const CHILD = Object.freeze({ reach_m: 150, every_s: [130, 260], for_s: [100, 220], p: 0.9,
  play_every_s: [320, 640], play_for_s: [35, 80], door_m: [1.4, 3.6] });
/** What a child is, by the dress drawn. */
export const CHILD_RE = /(^|_)(child|boy|girl|toddler)(_|$)/;
const lerp = ([lo, hi], t) => lo + (hi - lo) * t;

const bearing = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const pt = (p) => ({ e: p.local_e ?? p.e, n: p.local_n ?? p.n });
const dist = (a, b) => Math.hypot(a.e - b.e, a.n - b.n);

/** Whether ISO `date` ('1812-08-14') lies in { from, to } (inclusive; either may be absent). */
export function onDate(date, window) {
  if (!window || !date) return true;
  const d = String(date).slice(0, 10);
  if (window.from && d < window.from) return false;
  if (window.to && d > window.to) return false;
  if (Array.isArray(window.months) && !window.months.includes(Number(d.slice(5, 7)))) return false;
  if (window.years) {
    const y = Number(d.slice(0, 4));
    if ((window.years.from && y < window.years.from) || (window.years.to && y > window.years.to)) return false;
  }
  return true;
}

/** The day of someone whose `chance` day did not come: away, all day. */
export const AWAY_DAY = Object.freeze({ away_day: true, spans: Object.freeze([Object.freeze({ from: 0, to: 24, indoors: true, away: true })]) });

/** Whether a `chance` day comes for `key` on `date` (seeded: the same on every load). */
export function chanceDay(key, date, chance) {
  if (!(chance < 1)) return true;
  return seededRandom(`chance:${key}:${String(date ?? '').slice(0, 10)}`)() < chance;
}

/** Whether `hour` lies in [from, to); `to` may pass midnight. */
export function inSpan(hour, { from, to }) {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** The day `behaviour` plays on `date`: the first variant whose dates hold it (for `key`, a
 *  person's id, a `chance` day may not come: then AWAY_DAY). */
export function dayOn(behaviour, date, key = '') {
  const days = behaviour?.day;
  if (!Array.isArray(days)) return null;
  const v = days.find((x) => onDate(date, x.dates)) ?? null;
  if (v && Number.isFinite(v.chance) && !chanceDay(key, date, v.chance)) return AWAY_DAY;
  return v;
}
/** T-4149: the module's own reading of a day, for createHumanDays to read through its `away`. */
const dayOfBehaviour = dayOn;

/**
 * T-3556 (owner, 2026-11-15: "fill out the 1835 people, include their ability to enter and exit
 * their homes or places of business"): an inside file written as day TEMPLATES
 * (data/humans/inside_1835.json, tools/town_people_1835.py, format chicago4d_inside_only_v2).
 * Each person names a `routine` (`inside.routines`: day variants whose spans say `where`
 * 'home' or 'work' and `at` one of the person's `points`, [local_e, local_n, heading_deg]) and
 * a `shift` in hours that moves every hour of it but midnight. This gives each such entry its
 * own `day` the first time it is read (a getter, kept), so a town of thousands holds only the
 * days of the people the visitor has come near; and the file's shared `provenance` under each
 * entry's own. A file without `routines` is returned as it is.
 */
export function expandInside(inside) {
  if (!inside?.routines) return inside;
  const common = inside.provenance ?? null;
  for (const entry of [...(inside.people ?? []), ...(inside.care ?? [])]) {
    if (common) entry.provenance = { ...common, ...(entry.provenance ?? {}) };
    if (!entry.routine) continue;
    let made = null;
    Object.defineProperty(entry, 'day', { enumerable: true, configurable: true,
      get() { made ??= dayOfTemplate(inside.routines[entry.routine], entry); return made; } });
  }
  return inside;
}
/** T-4023: the pace a walk to work is timed at (m/s), a little under a walker's, so it ends in its span. */
export const WALK_TO_WORK_M_S = 1.1;

/**
 * T-4023 (the coordinator, 2026-12-06: "the walk to work ... draw the walk at the right hours"): a span
 * the routine marks `commute` ('to' work or 'home') is walked along the walks where the town found a
 * short way (`entry.walkTo`, town-1871.js): out of the home's door and along the streets to the
 * workplace's door, or back, at the span's end (to work) or its start (home), the rest of it indoors at
 * home. Without a way it stays the walk off the scene it was (`away`: in at one door, out at the other).
 */
function commuteSpans(out, sp, entry, place, end) {
  const way = entry.walkTo;
  const { commute, ...plain } = out;
  const from = place(sp.commute === 'to' ? 'front' : 'work'), to = end(sp.commute === 'to' ? 'work' : 'front');
  if (!Array.isArray(way) || !from || !to || !entry.points?.work) return [plain];
  const len = Math.max(20, Number(entry.commute_m) || 400);
  const dur = Math.min((out.to - out.from) * 0.9, Math.round((len / WALK_TO_WORK_M_S / 3600 + 0.03) * 100) / 100);
  const legs = way.map((q) => ({ local_e: q[0], local_n: q[1] }));
  const walk = { indoors: false, activity: 'walk', at: from, to_point: to, via: sp.commute === 'to' ? legs : legs.reverse(), once: true,
    doing: sp.doing, commute: sp.commute };
  const home = { indoors: true, where: entry.home, doing: sp.commute === 'to' ? 'at home, ready for work' : 'home from work' };
  const cut = Math.round((sp.commute === 'to' ? out.to - dur : out.from + dur) * 100) / 100;
  return sp.commute === 'to'
    ? [{ ...home, from: out.from, to: cut }, { ...walk, from: cut, to: out.to }]
    : [{ ...walk, from: out.from, to: cut }, { ...home, from: cut, to: out.to }];
}

function dayOfTemplate(variants, entry) {
  if (!Array.isArray(variants)) return null;
  const pts = entry.points ?? {};
  const shift = Number(entry.shift) || 0;
  const t = (h) => (h <= 0 || h >= 24 ? h : Math.round((h + shift) * 100) / 100);
  const place = (key) => { const q = pts[key]; return q ? { local_e: q[0], local_n: q[1], heading_deg: q[2] ?? 0 } : null; };
  const end = (key) => { const q = pts[key]; return q ? { local_e: q[0], local_n: q[1] } : null; };
  return variants.map((v) => ({ ...(v.dates ? { dates: v.dates } : {}), spans: v.spans.flatMap((sp) => {
    const out = { ...sp, from: t(sp.from), to: t(sp.to) };
    if (sp.commute) return commuteSpans(out, sp, entry, place, end);
    if (sp.indoors) {
      if (!sp.away) out.where = sp.where === 'work' ? (entry.work ?? entry.home) : entry.home;
      return out;
    }
    // Out before their place of business, or before their own door when it is their home too.
    const key = sp.at === 'work' && !pts.work ? 'front' : sp.at;
    out.at = place(key) ?? place('front');
    if (sp.to_point) {
      const far = end(key === 'work' ? 'work_end' : sp.to_point);
      if (far) out.to_point = far;
      else { delete out.to_point; if (out.activity === 'walk') out.activity = 'work'; }
    }
    // T-3553: a job's other places named among the person's points (a stevedore's haul from the
    // gangway to the pile on the quay); one they lack is left out.
    if (Array.isArray(sp.spots)) {
      const spots = sp.spots.map((k) => (typeof k === 'string' ? end(k) : k)).filter(Boolean);
      if (spots.length) out.spots = spots; else delete out.spots;
    }
    return out;
  }) }));
}

/**
 * T-3555: the span a templated entry (expandInside) plays at `hour` on `date`, made for that one
 * span and kept nowhere, so a reader of the whole town (the crowd's far figures, crowd.js) never
 * makes and holds a day for each of its thousands. The same span `entry.day` would give.
 */
export function templateSpanAt(variants, entry, date, hour) {
  if (!Array.isArray(variants)) return null;
  const v = variants.find((x) => onDate(date, x.dates));
  if (!v) return null;
  if (Number.isFinite(v.chance) && !chanceDay(entry.person ?? '', date, v.chance)) return AWAY_DAY.spans[0];
  const shift = Number(entry.shift) || 0;
  const t = (h) => (h <= 0 || h >= 24 ? h : Math.round((h + shift) * 100) / 100);
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : null;
  const spans = v.spans ?? [];
  if (!spans.length) return null;
  const sp = h == null ? spans[0] : spans.find((x) => inSpan(h, { from: t(x.from), to: t(x.to) })) ?? spans[spans.length - 1];
  const got = dayOfTemplate([{ spans: [sp] }], entry)[0].spans;
  // T-4023: a walk to work is played as two spans (at home, then the walk): the one at this hour.
  return got.length > 1 && h != null ? (got.find((x) => inSpan(h, x)) ?? got[got.length - 1]) : got[0];
}

/** The span of `day` at `hour` (0-24); the first span when the hour is unknown. */
export function spanAt(day, hour) {
  const spans = day?.spans ?? [];
  if (!spans.length) return null;
  if (!Number.isFinite(hour)) return spans[0];
  return spans.find((s) => inSpan(((hour % 24) + 24) % 24, s)) ?? spans[spans.length - 1];
}

/** A short name for a building: its record's name to the first comma. */
export const shortName = (name) => String(name ?? '').split(/[,;(]/)[0].trim();

/**
 * T-3504: places for `ids` (in that order) in a ring about `centre` ({e, n}), each turned to the
 * middle: [{ e, n, heading_deg }]. Seeded by `key`, so a knot stands the same way on every load.
 */
export function ringAbout(centre, ids, key = '') {
  const k = ids.length;
  if (k < 2) return ids.map(() => ({ e: centre.e, n: centre.n, heading_deg: null }));
  const r = Math.max(RING.min_r_m, RING.gap_m / (2 * Math.sin(Math.PI / k)));
  const base = seededRandom(`ring:${key}`)() * 360;
  return ids.map((_, i) => {
    const b = (base + (360 * i) / k) % 360, rad = (b * Math.PI) / 180;
    return { e: centre.e + r * Math.sin(rad), n: centre.n + r * Math.cos(rad), heading_deg: (b + 180) % 360 };
  });
}

const atOf = (span) => ({ e: span.at.local_e, n: span.at.local_n });
const overlaps = (a, b) => {
  const seg = (s) => (s.from <= s.to ? [[s.from, s.to]] : [[s.from, 24], [0, s.to]]);
  return seg(a).some(([a0, a1]) => seg(b).some(([b0, b1]) => a0 < b1 && b0 < a1));
};

/** Whether segments p0-p1 and a-b cross ({e, n} or [e, n]). */
const xy = (p) => (Array.isArray(p) ? { e: p[0], n: p[1] } : pt(p));
function segCross(p0, p1, a, b) {
  const A = xy(a), B = xy(b);
  const d = (p, q, r) => (q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e);
  const d1 = d(A, B, p0), d2 = d(A, B, p1), d3 = d(p0, p1, A), d4 = d(p0, p1, B);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}
function segDist(p, a, b) {
  const A = xy(a), B = xy(b), de = B.e - A.e, dn = B.n - A.n, L = de * de + dn * dn;
  const t = L < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.e - A.e) * de + (p.n - A.n) * dn) / L));
  return Math.hypot(A.e + t * de - p.e, A.n + t * dn - p.n);
}
function insidePoly(p, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p.n) !== (yj > p.n) && p.e < ((xj - xi) * (p.n - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * T-3505: `clear(a, b)` for walker.js footprints ([{ pts, walls?, ground? }]): whether one may
 * walk from a to b ({e, n}) and stand at b: b neither in a building nor within `margin_m` of
 * one, the way crossing none, nor a wall (an enclosure's, as fort-gates.js gives it). A parade is
 * ground. The footprints are read when asked (a layer may give one walls later).
 * T-3554: `barriers` (house-barriers.js) are what a 1904 house builds outside its walls, its
 * stoop, area walls and railings: the way keeps a skirt's width off them the whole way.
 */
export function clearWayOf(footprints = [], { margin_m = 0.5, barriers = null, fixedPolygons = false } = {}) {
  const box = new WeakMap();
  const boxOf = (fp) => {
    if (!box.has(fp)) {
      let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
      for (const [e, n] of fp.pts ?? []) { e0 = Math.min(e0, e); n0 = Math.min(n0, n); e1 = Math.max(e1, e); n1 = Math.max(n1, n); }
      box.set(fp, { e0, n0, e1, n1 });
    }
    return box.get(fp);
  };
  // In 1835 and 1871 the city checks thousands of short legs while choosing lanes.
  // Its building polygons are fixed before the first walk. Cache a superset
  // per 32 m square, padded by half a square so a short leg crossing the edge
  // still fits. Keep wall lists live and use the full list for longer legs.
  const cells = fixedPolygons ? new Map() : null;
  const candidates = (lo, hi) => {
    if (!cells) return footprints;
    const e = Math.floor(lo.e / 32) * 32, n = Math.floor(lo.n / 32) * 32;
    if (!(hi.e <= e + 48 && hi.n <= n + 48)) return footprints;
    const key = e + ',' + n;
    let near = cells.get(key);
    if (!near) {
      near = footprints.filter(fp => {
        if (Array.isArray(fp.walls) || !Array.isArray(fp.pts)) return true;
        const k = boxOf(fp);
        return !(k.e1 < e || k.e0 > e + 48 || k.n1 < n || k.n0 > n + 48);
      });
      if (cells.size >= 2048) cells.clear();
      cells.set(key, near);
    }
    return near;
  };
  return (a, b) => {
    if (barriers && !barriers.clearLeg(a, b)) return false;
    const lo = { e: Math.min(a.e, b.e) - margin_m, n: Math.min(a.n, b.n) - margin_m };
    const hi = { e: Math.max(a.e, b.e) + margin_m, n: Math.max(a.n, b.n) + margin_m };
    for (const fp of candidates(lo, hi)) {
      if (fp.ground) continue;
      if (Array.isArray(fp.walls)) {
        for (const w of fp.walls) if (segCross(a, b, w.a, w.b) || segDist(b, w.a, w.b) < margin_m) return false;
        continue;
      }
      const pts = fp.pts;
      if (!Array.isArray(pts) || pts.length < 3) continue;
      const k = boxOf(fp);
      if (k.e1 < lo.e || k.e0 > hi.e || k.n1 < lo.n || k.n0 > hi.n) continue;
      if (insidePoly(b, pts)) return false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if (segCross(a, b, pts[j], pts[i]) || segDist(b, pts[j], pts[i]) < margin_m) return false;
      }
    }
    return true;
  };
}

/**
 * T-3553 (the owner, 2026-12-04: people "walking through objects or walls"): where a body
 * standing at {e, n} would be in a building, the nearest place `margin_m` off every footprint
 * (and that `ok` allows), out to `reach_m`, a ring every `step_m`; null where it already stands
 * clear (or nowhere near is). A talk's ring, a share of one job's place or a household stood
 * about its door were laid about a middle with no one asking what was built there: 1835's
 * soldiers stood half inside their barracks. Footprints as clearWayOf takes them.
 */
export function standOutOf(footprints = [], { margin_m = 0.3, reach_m = 5, step_m = 0.2, bearings = 24, ok = () => true, fixedPolygons = false } = {}) {
  const tight = clearWayOf(footprints, { margin_m, fixedPolygons });
  const fn = (q) => {
    if (!q || !Number.isFinite(q.e) || !Number.isFinite(q.n) || tight(q, q)) return null;
    for (let r = step_m; r <= reach_m + 1e-9; r += step_m) {
      for (let i = 0; i < bearings; i++) {
        const b = (i * 2 * Math.PI) / bearings;
        const c = { e: q.e + r * Math.sin(b), n: q.n + r * Math.cos(b) };
        if (tight(c, c) && ok(c)) return c;
      }
    }
    return null;
  };
  /** Whether a body stands clear at {e, n}. */
  fn.clear = (q) => tight(q, q) && ok(q);
  return fn;
}

const toward = (p, deg, r) => ({ e: p.e + r * Math.sin((deg * Math.PI) / 180), n: p.n + r * Math.cos((deg * Math.PI) / 180) });
const local = (p, heading) => (heading === undefined ? { local_e: +p.e.toFixed(3), local_n: +p.n.toFixed(3) }
  : { local_e: +p.e.toFixed(3), local_n: +p.n.toFixed(3), heading_deg: +(((heading % 360) + 360) % 360).toFixed(1) });

/**
 * T-3505: a job about `at` ({e, n}), turned to `face` (degrees): its first place `out` metres off
 * along `face` (or at a turn of it, where that one is not clear), then `n` spots `off` metres
 * about that, each clear of buildings and walls from the first. -> { anchor, face, spots }.
 */
export function jobAbout(at, face, rand, clear = () => true, { out = 0, off = POTTER.off_m, n = POTTER.spots } = {}) {
  let anchor = at;
  if (out > 0) {
    anchor = null;
    for (const t of [0, 35, -35, 70, -70, 110, -110, 180]) {
      const q = toward(at, face + t, out);
      if (clear(at, q)) { anchor = q; face += t; break; }
    }
    anchor ??= at;
  }
  const spots = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, b0 = face + side * (40 + rand() * 80), r = off[0] + (off[1] - off[0]) * rand();
    for (let k = 0; k < OWN.tries; k++) {
      const q = toward(anchor, b0 + side * k * 47, r);
      if (clear(anchor, q) && spots.every((s) => dist(s, q) > 0.8)) { spots.push(q); break; }
    }
  }
  return { anchor, face: ((face % 360) + 360) % 360, spots };
}

/**
 * T-3572: points ({e, n}) by square cell of side `size`: returns `near(p)`, the indices of every
 * point in p's cell and the eight about it, ascending — every point within `size` of p, and some
 * further, in the order the points were given.
 */
function cellIndex(points, size) {
  const cells = new Map();
  points.forEach((q, i) => {
    const key = `${Math.floor(q.e / size)},${Math.floor(q.n / size)}`;
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    list.push(i);
  });
  return (p) => {
    const ce = Math.floor(p.e / size), cn = Math.floor(p.n / size), out = [];
    for (let de = -1; de <= 1; de++) for (let dn = -1; dn <= 1; dn++) {
      const list = cells.get(`${ce + de},${cn + dn}`);
      if (list) for (const i of list) out.push(i);
    }
    return out.sort((x, y) => x - y);
  };
}

/**
 * T-3504: how each out span of each person is played on `date`. `people` is [{ key, b }] (a
 * record's behaviour and its person's key, for `chance` days). Returns a Map span -> played span
 * (a copy: `at` moved onto the person's place in its ring, `activity`/`knot`/`spots` filled in);
 * a span played as written is not in it.
 */
export function planDay(people, date, { clear = () => true, standClear = null } = {}) {
  const out = new Map();
  const outs = [];
  for (const { key, b } of people) {
    const day = dayOn(b, date, key);
    if (!day || day.away_day) continue;
    for (const span of day.spans ?? []) if (!span.indoors && span.at && !span.duty) outs.push({ key, span });
  }
  const play = (span) => { if (!out.has(span)) out.set(span, { ...span, at: { ...span.at } }); return out.get(span); };
  // Lone or in company: everyone standing (not at a post) is grouped with whoever else stands
  // within GROUP_M at an overlapping hour (single linkage).
  const standing = outs.filter((x) => (x.span.activity ?? 'stand') === 'stand' && !x.span.duty && !POST_RE.test(x.span.doing ?? ''));
  // T-3572: each is asked only of those in its own GROUP_M cell and the eight about it (in
  // the order of `standing`, as the whole list was asked before): 1812's town is some 1,100
  // spans, and asking every pair cost a quarter of a second each time the town was re-planned.
  const nearStanding = cellIndex(standing.map((x) => atOf(x.span)), GROUP_M);
  const seen = new Set();
  for (const first of standing) {
    if (seen.has(first)) continue;
    const group = [first];
    seen.add(first);
    for (let i = 0; i < group.length; i++) {
      const a = atOf(group[i].span);
      for (const k of nearStanding(a)) {
        const o = standing[k];
        if (seen.has(o) || o.key === group[i].key) continue;
        const c = atOf(o.span);
        if (Math.hypot(a.e - c.e, a.n - c.n) <= GROUP_M && overlaps(group[i].span, o.span)) { seen.add(o); group.push(o); }
      }
    }
    const keys = new Set(group.map((x) => x.key));
    if (keys.size >= 2) {
      const knot = `company:${group[0].key}:${group[0].span.from}`;
      for (const x of group) Object.assign(play(x.span), { activity: 'talk', knot });
    } else {
      // Alone: at a job about the place, two spots a little off it (clear of buildings).
      const span = first.span, rand = seededRandom(`potter:${first.key}:${span.from}`);
      const job = jobAbout(atOf(span), Number.isFinite(span.at.heading_deg) ? span.at.heading_deg : 0, rand, clear);
      Object.assign(play(span), { activity: 'work', spots: job.spots.map((q) => local(q)), potter: true });
    }
  }
  // Every knot, written or a company: its people in a ring about its place, unless they already
  // stand apart.
  const knots = new Map();
  for (const x of outs) {
    const s = out.get(x.span) ?? x.span;
    if ((s.activity ?? 'stand') !== 'talk' || !s.knot) continue;
    if (!knots.has(s.knot)) knots.set(s.knot, new Map());
    const members = knots.get(s.knot);
    if (!members.has(x.key)) members.set(x.key, []);
    members.get(x.key).push(x.span);
  }
  for (const [knot, members] of knots) {
    const keys = [...members.keys()].sort();
    if (keys.length < 2) continue;
    const ats = keys.map((k) => atOf(members.get(k)[0]));
    let apart = true;
    for (let i = 0; i < ats.length && apart; i++) for (let j = i + 1; j < ats.length; j++) {
      if (Math.hypot(ats[i].e - ats[j].e, ats[i].n - ats[j].n) < RING.spread_m) { apart = false; break; }
    }
    if (apart) continue;
    const centre = { e: ats.reduce((t, p) => t + p.e, 0) / ats.length, n: ats.reduce((t, p) => t + p.n, 0) / ats.length };
    const ring = ringAbout(centre, keys, knot);
    keys.forEach((k, i) => {
      for (const span of members.get(k)) {
        const p = play(span);
        p.at.local_e = +ring[i].e.toFixed(3); p.at.local_n = +ring[i].n.toFixed(3); p.at.heading_deg = +ring[i].heading_deg.toFixed(1);
      }
    });
  }
  // T-3505: places of work that several people's jobs share at once (three of the militia at one
  // spot) are made one place each, in a ring about it, as a talk's are.
  const works = [];
  for (const x of outs) {
    const s = out.get(x.span) ?? x.span;
    if (s.activity !== 'work') continue;
    works.push({ x, s, pts: [s.at, ...(s.spots ?? [])] });
  }
  const SHARE_M = 0.65;
  const taken = new Set();
  // T-3572: the places by SHARE_M cell, so each is asked only of its neighbours (in the order
  // of `works` and of each one's places, as before). A place is moved only once it is taken,
  // and a taken one is never asked again, so the cells hold for the whole pass.
  const placeOf = [];
  works.forEach((w, j) => w.pts.forEach((q, b) => placeOf.push([j, b, pt(q)])));
  const nearPlace = cellIndex(placeOf.map((x) => x[2]), SHARE_M);
  for (let i = 0; i < works.length; i++) {
    for (let a = 0; a < works[i].pts.length; a++) {
      const tag = `${i}:${a}`;
      if (taken.has(tag)) continue;
      const here = pt(works[i].pts[a]);
      const group = [{ w: i, k: a }];
      for (const m of nearPlace(here)) {
        const [j, b] = placeOf[m];
        if (j === i || works[j].x.key === works[i].x.key || !overlaps(works[i].s, works[j].s)) continue;
        if (taken.has(`${j}:${b}`) || dist(pt(works[j].pts[b]), here) >= SHARE_M) continue;
        if (group.some((g) => g.w === j)) continue;
        group.push({ w: j, k: b });
      }
      if (group.length < 2) continue;
      for (const g of group) taken.add(`${g.w}:${g.k}`);
      const ring = ringAbout(here, group.map((g) => works[g.w].x.key), `spot:${here.e.toFixed(1)}:${here.n.toFixed(1)}`);
      group.forEach((g, m) => {
        const w = works[g.w], p = play(w.x.span);
        if (!p.spots || p.spots === w.x.span.spots) p.spots = (w.x.span.spots ?? []).map((q) => ({ ...q }));
        const q = g.k === 0 ? p.at : p.spots[g.k - 1];
        q.local_e = +ring[m].e.toFixed(3); q.local_n = +ring[m].n.toFixed(3);
        w.s = p;
      });
    }
  }
  // T-3505: every talk a gathering that comes and goes, with each one's own job (a child's play)
  // between; a talk with no one else in it, a job.
  const centres = new Map(), hosts = new Map(), hostAt = new Map();
  const middle = (ats) => ({ e: ats.reduce((t, p) => t + p.e, 0) / ats.length, n: ats.reduce((t, p) => t + p.n, 0) / ats.length });
  for (const [knot, members] of knots) {
    if (members.size < 2) continue;
    const ats = [...members.values()].map((spans) => atOf(out.get(spans[0]) ?? spans[0]));
    let far = 0;
    for (let i = 0; i < ats.length; i++) for (let j = i + 1; j < ats.length; j++) far = Math.max(far, dist(ats[i], ats[j]));
    if (far <= GATHER.spread_m) { centres.set(knot, middle(ats)); continue; }
    // T-3516: standing far apart (the Glessner court's cook, maid and stable helper), they come
    // together about the one of them nearest their middle, each to a place of a ring about that
    // one's own; those further than reach_m from it keep to their jobs.
    const keys = [...members.keys()].sort();
    const written = keys.map((k) => atOf(members.get(k)[0]));
    const mid = middle(written);
    let h = 0;
    written.forEach((q, i) => { if (dist(q, mid) < dist(written[h], mid)) h = i; });
    const host = written[h];
    const near = keys.filter((_, i) => dist(written[i], host) <= GATHER.reach_m);
    if (near.length < 2) continue;
    // Turned (seeded) so that none of its places is another's talk place at the same time.
    const others = [];
    for (const x of outs) {
      const q = out.get(x.span) ?? x.span;
      if (q.activity === 'talk' && q.knot !== knot) others.push({ key: x.key, span: x.span, at: atOf(q) });
    }
    for (const [hk, sp] of hostAt) if (hk !== knot) others.push(...sp);
    const clashes = (k, q) => others.some((o) => o.key !== k && dist(o.at, q) < 0.65 && overlaps(o.span, members.get(k)[0]));
    let best = null;
    for (let turn = 0; turn < 8; turn++) {
      const ring = ringAbout(host, near, turn ? `${knot}:${turn}` : knot);
      const spots = new Map();
      near.forEach((k, i) => { if (clear(host, ring[i])) spots.set(k, ring[i]); });
      const clash = [...spots].filter(([k, q]) => clashes(k, q)).length;
      if (!best || clash < best.clash) best = { spots, clash };
      if (!clash) break;
    }
    // Whoever's place is still another's keeps to their job.
    for (const [k, q] of [...best.spots]) if (clashes(k, q)) best.spots.delete(k);
    if (best.spots.size >= 2) {
      hosts.set(knot, best.spots);
      hostAt.set(knot, [...best.spots].map(([k, q]) => ({ key: k, span: members.get(k)[0], at: q })));
    }
  }
  const children = new Set(people.filter((q) => q.child).map((q) => q.key));
  for (const x of outs) {
    const s = out.get(x.span) ?? x.span;
    if (s.activity !== 'talk') continue;
    const rand = seededRandom(`own:${x.key}:${x.span.from}`);
    const at = atOf(s), face0 = Number.isFinite(s.at.heading_deg) ? s.at.heading_deg : rand() * 360;
    const spots = hosts.get(s.knot);
    if (!s.knot || (knots.get(s.knot)?.size ?? 0) < 2 || (!centres.has(s.knot) && !spots?.has(x.key))) {
      const job = jobAbout(at, face0, rand, clear);
      const p = play(x.span);
      p.activity = 'work'; p.spots = job.spots.map((q) => local(q)); p.potter = true; delete p.knot;
      continue;
    }
    if (spots) {
      // T-3516: a job about their own place; to the gathering, a place in the ring about the host.
      const own0 = atOf(x.span), child = children.has(x.key);
      const job = jobAbout(own0, face0, rand, clear, { off: child ? PLAY.off_m : POTTER.off_m, n: child ? PLAY.spots : POTTER.spots });
      const own = { from: s.from, to: s.to, indoors: false, doing: s.doing, at: local(job.anchor, job.face) };
      if (child && job.spots.length) Object.assign(own, { activity: 'walk', to_point: local(job.spots.at(-1)) });
      else Object.assign(own, { activity: 'work', spots: job.spots.map((q) => local(q)), potter: true });
      const p = play(x.span), r = spots.get(x.key);
      p.at = local(r, r.heading_deg);
      p.round = { knot: s.knot, own };
      continue;
    }
    const centre = centres.get(s.knot);
    // Out from the ring, turned from it (at their own place when the knot's people stand apart).
    const away = centre && dist(at, centre) > 0.05 ? bearing(at.e - centre.e, at.n - centre.n) : (face0 + 180) % 360;
    const child = children.has(x.key);
    const job = centre
      ? jobAbout(at, away, rand, clear, { out: lerp(OWN.out_m, rand()), off: child ? PLAY.off_m : OWN.off_m, n: child ? PLAY.spots : OWN.spots })
      : jobAbout(at, away, rand, clear, { off: child ? PLAY.off_m : POTTER.off_m, n: child ? PLAY.spots : POTTER.spots });
    const own = { from: s.from, to: s.to, indoors: false, doing: s.doing, at: local(job.anchor, job.face) };
    if (child && job.spots.length) {
      Object.assign(own, { activity: 'walk', to_point: local(job.spots.at(-1)) });
      if (job.spots.length > 1 && clear(job.spots[0], job.spots[1])) own.via = [local(job.spots[0])];
    } else Object.assign(own, { activity: 'work', spots: job.spots.map((q) => local(q)), potter: true });
    play(x.span).round = { knot: s.knot, own };
  }
  if (standClear) standClearOfStairs(outs, out, play, standClear);
  return out;
}

/**
 * T-3554 (owner, 2026-11-13, of a maid standing half inside the bottom steps of a front stoop:
 * "she cannot stand where there are stairs like that, no one should be able to"): every place a
 * played span stands someone (its place, its job's spots, the end of its walk and the way there,
 * its own job between gatherings) moved to the nearest place `standClear` allows, where it gives
 * one ({e, n}; null where the place already stands clear). A ring's places and a talk's were made
 * about a middle with no one asking what was built there; this asks once, after all of them.
 */
function standClearOfStairs(outs, out, play, standClear) {
  const moved = (q) => {
    if (!q || !Number.isFinite(q.local_e ?? q.e)) return null;
    const r = standClear(pt(q));
    return r ? { ...q, local_e: +r.e.toFixed(3), local_n: +r.n.toFixed(3) } : null;
  };
  const list = (qs) => {
    if (!Array.isArray(qs)) return qs;
    let changed = false;
    const next = qs.map((q) => { const m = moved(q); if (m) changed = true; return m ?? q; });
    return changed ? next : qs;
  };
  const fix = (s) => {
    const got = {};
    const at = moved(s.at); if (at) got.at = at;
    const to = moved(s.to_point); if (to) got.to_point = to;
    const spots = list(s.spots); if (spots !== s.spots) got.spots = spots;
    const via = list(s.via); if (via !== s.via) got.via = via;
    return got;
  };
  for (const x of outs) {
    const s = out.get(x.span) ?? x.span;
    const got = fix(s);
    const own = s.round?.own ? fix(s.round.own) : {};
    if (!Object.keys(got).length && !Object.keys(own).length) continue;
    const p = play(x.span);
    Object.assign(p, got);
    if (Object.keys(own).length) p.round = { ...p.round, own: { ...p.round.own, ...own } };
  }
}

/** Keep ordinary clear chores cheap; warm the route grid only for an obstructed trip. */
export function createDayRouter({ router, clear, buildWhenBlocked = false }) {
  const cold = (current, from, to) => !current || (!current.built && !(buildWhenBlocked && !clear(from, to)));
  return {
    plan(from, to, options) {
      const current = router();
      if (cold(current, from, to)) return null;
      // T-4164: a townsperson's way is found in the window the visitor keeps (never moves it).
      return current.plan(from, to, { ...options, inWindow: true });
    },
    /** T-4164: the same, found off the frame (route.js planLater); null where plan() would be. */
    planLater(from, to, options) {
      const current = router();
      if (cold(current, from, to) || typeof current.planLater !== 'function') return Promise.resolve(null);
      return current.planLater(from, to, { ...options, inWindow: true });
    },
  };
}

/**
 * T-4164 (the owner, 2026-12-12; PR 2227's leftover): when a group sets off together (a round's
 * phase change: about eight people from the Potawatomi camp to the fort), each long way was
 * planned in the same frame, a 0.7-1.0 s hitch about once a minute. A walk further than
 * DAY_LATER_M is now found off the frame: the walker stands where they are until it comes
 * (their move waits as it waits for a planner that is not ready), then sets off on it.
 */
export const DAY_LATER_M = 120;

/**
 * @param {object} o
 * @param {{ actors: object[], shown?: boolean, isHeld?: (a: object) => boolean }} o.humans
 * @param {object} [o.three]                   three.js (for gaze points)
 * @param {() => number | null} [o.hour]        local solar hour, 0-24
 * @param {() => string | null} [o.date]        the scene's ISO date
 * @param {object} [o.doors]                    data/humans/doors_1812.json
 * @param {object} [o.interactions]             interact.js's engine
 * @param {() => {e:number, n:number} | null} [o.visitor]   where the visitor stands, on foot
 * @param {() => object | null} [o.eye]         the camera's world position (a Vector3)
 * @param {object} [o.router]                   route.js's planner ({ plan(from, to, {mode}) })
 * @param {object} [o.hostRouter]               real planner for visible jaunt takeovers/returns
 * @param {string[]} [o.problems]
 * @param {(a: {e:number, n:number}, b: {e:number, n:number}) => boolean} [o.clear]  T-3505: whether a
 *                                              job's way from a to b is clear (clearWayOf)
 * @param {(actor: object) => boolean} [o.followed]  T-3573: whether the visitor is following this
 *                                              figure now (an outing lasts while they are)
 * @param {(p: {e:number, n:number}) => {e:number, n:number} | null} [o.standClear]  T-3554: the
 *                                              nearest place clear of every stair, where p is not
 *                                              (house-barriers.js clearOf); planDay moves to it
 * @param {number} [o.crowdNear]                T-3555: how many people the crowd (crowd.js) may hand
 *                                              over as whole figures at once (`materialize`)
 */
export function createHumanDays({ humans, three = null, hour = () => null, date = () => null, doors = null,
  interactions = null, visitor = () => null, eye = () => null, router = null, hostRouter = null, problems = [],
  inside = null, spawn = null, despawn = null, openCard = () => {}, openResident = () => {}, clear = () => true, held = () => false, passages = null, followed = () => false,
  standClear = null, residentsNear = 3, prefer = null, crowdNear = 8, tasks = null, drawnAt = null, householdOut = Infinity,
  away = null, walkViews = null, groupTalk = null, groupPace = null, streetKnots = null } = {}) {
  // T-4149 (the owner's 1871 walk, 2026-12-11: "during the Great Fire people idle and walk calmly"):
  // `away(person)` true takes that person's everyday day away (AWAY_DAY: not out, not drawn) while
  // it holds. main.js says so in the Great Fire roam for whoever's home or work the fire has reached
  // or is about to: they are the night's fleeing crowd now (fire-crowd.js), not at their Sunday or
  // Monday round in a burning street. Every day this closure reads is read through it.
  const dayOn = typeof away === 'function'
    ? (behaviour, d, key = '') => (key !== '' && key !== null && key !== undefined && away(String(key)) && !builtNow(String(key))
      ? AWAY_DAY : dayOfBehaviour(behaviour, d, key))
    : dayOfBehaviour;
  // One already standing as a whole figure is left to their day: taking it away would put them
  // indoors at once, before the visitor's eyes (people never pop in or out). The crowd draws the rest.
  const builtNow = (key) => spawned.some((p) => p.entry?.person === key || (p.actor?.personId ?? p.id) === key);
  // T-3553: the kinds of work and how a span's words name them (human-tasks.js), handed in by
  // main.js so this module still imports nothing; without them nobody is given a task.
  const TASKS = tasks?.TASKS ?? {};
  const taskFor = tasks?.taskFor ?? (() => null), idleTask = tasks?.idleTask ?? (() => null);
  const taskNow = tasks?.taskNow ?? ((k) => k), taskUnfit = tasks?.taskUnfit ?? (() => null);
  // T-3553: work on hard ground (a broom, a scrubbing brush) is done only where its span says.
  const keepsPlace = tasks?.keepsPlace ?? (() => false);
  // T-3553 (owner, 2026-12-07): weeding and hoeing are done at a bed (human-tasks.js bedFinder, handed
  // in as `bedNear` by main.js from the scene's gardens and yards); with no bed near, a walk about the
  // grounds looking things over. `lookAt(p)`: the bearing to the nearest house wall, or null.
  const needsBed = tasks?.needsBed ?? (() => false), bedNear = tasks?.bedNear ?? null, lookAt = tasks?.lookAt ?? (() => null);
  const BED_REACH = tasks?.BED_REACH_M ?? 14;
  const Vec = three?.Vector3;
  let people = [];
  const workSourcePeople = new Map();
  let seen = -1;
  let clock = 0;
  const talks = new Map();
  const socials = new Set();
  let socialSerial = 0;      // T-3812: a chat's id, for the street talk that voices it
  /** T-3504: how today's spans are played (planDay), made again when the date or the people change. */
  let plan = { date: undefined, map: new Map() };
  const playOf = (span) => {
    const today = date();
    if (plan.date !== today) {
      plan = { date: today, map: planDay(people.filter((q) => !q.entry && !q.soldier && Array.isArray(q.b.day))
        .map((q) => ({ key: q.actor.personId ?? q.id, b: q.b, child: CHILD_RE.test(q.actor.instance?.appearance?.asset_id ?? '') })),
      today, { clear, standClear }) };
    }
    return plan.map.get(span) ?? span;
  };
  const doorThings = [];
  /** Lazy household residents, materialized for a nearby outing or a door call. */
  expandInside(inside);
  const insideOnly = (inside?.people ?? []).filter((x) => x?.person && x.home);
  /**
   * T-4322 (H37, round 11): each household's walks on their own lanes for the day (LANE,
   * walkLanes), worked out the first time one of the household is asked for on a date:
   * home -> Map(`${person}|${from}|${to}` -> { de, dn }).
   */
  let lanes = { date: undefined, homes: new Map() };
  let byHome = null;
  const laneKey = (person, s) => `${person}|${s.from}|${s.to}`;
  const laneWalk = (s) => !!s && !s.indoors && !s.away && s.activity === 'walk' && !!s.at && !!s.to_point && !s.once && !s.via?.length && !s.duty;
  // (A templated town, 1835's and 1871's: its talks at the door are stood in knots, street-knots.js.)
  const town = !!inside?.routines && typeof streetKnots === 'function';
  function laneOf(entry, span) {
    if (!entry?.home || !laneWalk(span)) return null;
    const today = date();
    if (lanes.date !== today) lanes = { date: today, homes: new Map() };
    let got = lanes.homes.get(entry.home);
    if (!got) {
      if (!byHome) {
        byHome = new Map();
        for (const x of insideOnly) { if (!byHome.has(x.home)) byHome.set(x.home, []); byHome.get(x.home).push(x); }
      }
      const spans = [];
      for (const x of byHome.get(entry.home) ?? []) {
        if (!onDate(today, x.presence)) continue;
        for (const s of dayOn(x, today, x.person)?.spans ?? []) {
          if (s.indoors || s.away || !s.at) continue;
          const walk = laneWalk(s);
          const pts = [pt(s.at), ...(s.via ?? []).map(pt), ...(s.to_point ? [pt(s.to_point)] : [])];
          // Round 12: in a templated town a talk at the door is stood in a knot's ring about it.
          const r = town && !walk && s.activity === 'talk' && !s.knot ? LANE.knot_r_m : 0;
          spans.push({ key: laneKey(x.person, s), who: x.person, from: s.from, to: s.to, walk, pts, r });
        }
      }
      got = walkLanes(spans, { clear, blocked: (q) => !!standClear?.(q), max_m: town ? LANE.town_max_m : LANE.max_m });
      lanes.homes.set(entry.home, got);
    }
    return got.get(laneKey(entry.person, span)) ?? null;
  }
  /** A walk span on its lane: its places moved by `k` (the place they stand now kept when `keepAt`). */
  const onLane = (span, k, keepAt = false) => {
    const sh = (q) => q && { ...q, local_e: q.local_e + k.de, local_n: q.local_n + k.dn };
    return { ...span, at: keepAt ? span.at : sh(span.at), to_point: sh(span.to_point), ...(span.walkStart ? { walkStart: sh(span.walkStart) } : {}), lane: k };
  };
  /**
   * T-4322 (H37): in a templated town (inside.routines: 1835's, 1871's), everyone out on a talk at
   * their door that names no knot, with others out on one near them, stands with them in a knot
   * (street-knots.js, handed in by main.js as `streetKnots`), worked out for the whole town once
   * for each date and minute of the scene's clock, the same wherever the visitor stands:
   * person -> { knot, ids, centre, spot, stay_s }, or null (a pair chat or a job, as before).
   */
  let streetPlan = { at: null, map: new Map() };
  const streetWindows = new Map();
  function streetKnotOf(person) {
    if (typeof streetKnots !== 'function' || !inside?.routines) return null;
    const today = date(), now = hour();
    if (!Number.isFinite(now)) return null;
    const at = `${today}|${Math.round(now * 60)}`;
    if (streetPlan.at !== at) {
      const h = ((now % 24) + 24) % 24, rows = [];
      if (streetWindows.date !== today) { streetWindows.clear(); streetWindows.date = today; }
      for (const entry of insideOnly) {
        if (!entry.routine || entry.care_only || !entry.asset_id || !entry.points || !onDate(today, entry.presence) || away?.(String(entry.person))) continue;
        // Only a routine with a talk out of doors at this hour (shifted by the entry's own) is read further.
        let wins = streetWindows.get(entry.routine);
        if (!wins) {
          const v = (inside.routines[entry.routine] ?? []).find((x) => onDate(today, x.dates));
          wins = (v?.spans ?? []).filter((x) => !x.indoors && x.activity === 'talk' && !x.knot);
          streetWindows.set(entry.routine, wins);
        }
        if (!wins.length) continue;
        const shift = Number(entry.shift) || 0, t = (x) => (x <= 0 || x >= 24 ? x : Math.round((x + shift) * 100) / 100);
        if (!wins.some((x) => inSpan(h, { from: t(x.from), to: t(x.to) }))) continue;
        const span = templateSpanAt(inside.routines[entry.routine], entry, today, now);
        if (!span || span.indoors || span.away || !span.at || span.activity !== 'talk' || span.knot) continue;
        rows.push({ person: entry.person, e: span.at.local_e, n: span.at.local_n, heading_deg: span.at.heading_deg ?? 0 });
      }
      let map = new Map();
      try { map = streetKnots(rows, { ring: ringAbout, clear: (a, b) => clear(a, b) && !standClear?.(b) }); }
      catch (err) { problems.push(`human-days: street knots: ${err?.message ?? err}`); }
      streetPlan = { at, map };
    }
    return streetPlan.map.get(String(person)) ?? null;
  }
  /** A talk span of `person` played as their street knot's (its place in the ring), or null. */
  const streetSpan = (person, span) => {
    if (!span || span.indoors || span.away || !span.at || span.activity !== 'talk' || span.knot) return null;
    const k = streetKnotOf(person);
    return k ? { ...span, knot: k.knot, street: k, at: { ...span.at, local_e: k.spot.e, local_n: k.spot.n, heading_deg: k.spot.heading_deg } } : null;
  };
  const householdCare = (inside?.care ?? []).filter(x => x?.person && x.home && x.care_only);
  /**
   * T-3556: the building an inside-only person is in now: their place of business (`work`) while
   * their day has them in there, else their home. A building that is neither is never theirs.
   */
  const placeNow = (x) => {
    if (!x.work) return x.home;
    const span = spanAt(dayOn(x, date(), x.person), hour());
    return span?.indoors && !span.away && span.where === x.work ? x.work : x.home;
  };
  const isTheirs = (x, structure) => (x.home === structure || x.work === structure) && placeNow(x) === structure;
  /**
   * T-3553 (the owner, 2026-11-29, the flowers jaunt at 1801 Prairie: people "disappearing and
   * reappearing ... pixely apparitions and sometimes people just appear. if they are from the
   * house they should walk out the front door or from the rear door and around the house instead
   * of just appearing on scene"): ONE PERSON, DRAWN ONCE. An inside-only person whose hour has
   * them out of doors is the crowd's to draw where their day stands them (crowd.js, by
   * `outdoors`), so they are not at home: nobody calls them out of their door while the crowd
   * shows them in the street (that drew them twice, and took the street one away), and a figure
   * built for them is built where the crowd has them (`summon`).
   */
  const outNow = (x) => {
    const span = spanAt(dayOn(x, date(), x.person), hour());
    return !!span && !span.indoors && !span.away && !!span.at && !restedIn(x.person, span);
  };
  /** T-3553: out of doors by their hour where a crowd draws the town's people out (main.js). */
  const crowdOut = (x) => !!drawnAt && outNow(x);
  /** Whether `person` went in during `span` (goIn): in for the rest of it, not drawn out again. */
  const restedIn = (person, span) => {
    const last = rested.get(person);
    return !!last && last.date === date() && !!last.span && (last.span === span || (last.span.from === span.from && last.span.to === span.to));
  };
  /** T-3495/T-3553: whether a jaunt lets `id` be about at `at` ({e, n}, or a door's step). */
  const allows = (id, at = null) => {
    const q = at ? pt(at) : null;
    return humans.keeps ? humans.keeps(id, q?.e, q?.n) : (humans.crowdKept == null || humans.crowdKept.includes(id));
  };
  const spawned = [];
  const byStructure = new Map();
  for (const s of doors?.structures ?? []) byStructure.set(s.structure, s);

  // T-4299: at the eyes themselves where the body can say (human-life.js eyePoint; a girl's are not
  // at 1.6 m), and kept on them as they move (attend's `of`).
  const headOf = (actor) => {
    if (Vec && actor.root?.getWorldPosition) { const v = actor.root.getWorldPosition(new Vec()); if (actor.life?.eyePoint?.(v)) return v; v.y += HEAD_M; return v; }
    return null;
  };
  const look = (actor, at, seconds) => { const p = headOf(at); if (p) actor.life?.attend?.(p, seconds, at.life); };
  const talk = (actor, on) => actor.actions?.setTalk?.(on);
  // T-3744: a visitor in the air (Fly, a film's camera) has no feet in the town, but their eye
  // still sees it: within NEAR_M of the eye, people walk and turn rather than jump into place.
  const near = (e, n) => {
    let v = visitor();
    if (!v) { const w = eye?.(); v = w ? { e: w.x, n: -w.z } : null; }
    return !!v && Math.hypot(v.e - e, v.n - n) < NEAR_M;
  };

  /** The way from a to b, on foot. */
  function way(a, b) {
    const route = router?.plan?.({ e: a.e, n: a.n }, { e: b.e, n: b.n }, { mode: 'walk' });
    const pts = route?.points?.length ? route.points.map(([e, n]) => ({ e, n })) : [];
    return [{ e: a.e, n: a.n }, ...pts.filter((p) => dist(p, a) > 0.05 && dist(p, b) > 0.05), { e: b.e, n: b.n }];
  }

  const requestedRoute = (p) => !!(p.safeHostTravel || (p.actor.instance?.scene === '1812'
    && (p.visitorReturn || p.called?.visitorRequested || p.social?.visitorRequested || p.override?.visitorRequested)));
  /** Walk `actor` to `to` (or put them there, far off), facing `heading`; then `done`. */
  function go(p, to, heading, done, { from = null, speed = null, direct = false } = {}) {
    const a = p.actor;
    const start = from ?? { e: a.e, n: a.n };
    const requested = requestedRoute(p);
    const safe = requested || (!!p.safeRoutineTravel && (near(start.e, start.n) || near(to.e, to.n)));
    // A routine leaving a door is still hidden until the actor's next render update.
    // That lag must not authorize a jump across the street. Jaunt cuts keep their own rule.
    const hidden = p.cutHandoff || (!p.safeRoutineTravel && a.root?.visible === false);
    p.cutHandoff = false; // the cut grants one handoff only, never a later return
    if (safe && dist(start, to) >= 0.05 && !hidden) {
      let route;
      // Automatic routines must respect the day router's cold-grid policy.
      // The full planner is for actual visitor/jaunt journeys, not every nearby
      // blocked chore. An unavailable routine route waits and retries safely.
      const planner = requested || a.instance?.scene !== '1812' ? (hostRouter ?? router) : router;
      try {
        if ((direct || (!p.safeHostTravel && (p.safeRoutineTravel || requested))) && clear(start, to)) route = { points: [[start.e, start.n], [to.e, to.n]] };
        else if (typeof planner?.planLater === 'function' && dist(start, to) > DAY_LATER_M) {
          // T-4164: a long way is found off the frame; the walk starts when it comes.
          const w = p.wayLater;
          if (w && dist(w.from, start) < 0.5 && dist(w.to, to) < 0.05) {
            if (!w.done) { a.path = null; a.setState?.('standing'); p.pendingHostMove = { to, heading, done, from, speed, direct, token: p.token, retry: clock + 0.25 }; return; }
            p.wayLater = null;
            route = w.route;
          } else {
            const job = { from: { e: start.e, n: start.n }, to: { e: to.e, n: to.n }, done: false, route: null };
            p.wayLater = job;
            planner.planLater(start, to, { mode: 'walk' }).then((r) => { job.route = r; }, () => {}).finally(() => { job.done = true; });
            a.path = null; a.setState?.('standing');
            p.pendingHostMove = { to, heading, done, from, speed, direct, token: p.token, retry: clock + 0.25 };
            return;
          }
        } else route = planner?.plan?.(start, to, { mode: 'walk' });
      } catch { /* retry below */ }
      const pts = Array.isArray(route?.points) && route.points.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)) ? route.points : null;
      if (!pts?.length || Math.hypot(pts.at(-1)[0] - to.e, pts.at(-1)[1] - to.n) > 0.05 || typeof a.walkPath !== 'function') {
        a.path = null; a.setState?.('standing');
        p.pendingHostMove = { to, heading, done, from, speed, direct, token: p.token, retry: clock + 0.5 };
        return; // no chord, visible teleport, or false arrival when the planner is unavailable
      }
      p.pendingHostMove = null;
      const token = (p.token = (p.token ?? 0) + 1);
      const points = [{ e: start.e, n: start.n }, ...pts.map(([e, n]) => ({ e, n })), { e: to.e, n: to.n }]
        .filter((q, i, all) => !i || dist(q, all[i - 1]) > 0.05);
      const ok = a.walkPath(points, { speed, endHeading: Number.isFinite(heading) ? heading : null,
        onArrive: () => { if (p.token === token) done?.(); } });
      if (!ok) p.pendingHostMove = { to, heading, done, from, speed, direct, token, retry: clock + 0.5 };
      return;
    }
    // T-3744: told to face another way where they stand, someone in sight turns round on the
    // spot at the walk's turn rate; set straight to the new heading, they flipped front to back.
    // Not only a drawn figure: one whose body has not come yet is drawn by the crowd, which
    // copies its heading, so it turns too (a turn on the spot is never a jump).
    const seen = near(start.e, start.n) || near(to.e, to.n);
    if (seen && dist(start, to) < 0.05 && Number.isFinite(heading) && typeof a.turnTo === 'function'
      && Math.abs(((heading - (a.heading ?? heading) + 540) % 360) - 180) > 1) {
      a.e = to.e; a.n = to.n; a.standY = null;
      if (a.turnTo(heading) !== false) { done?.(); return; }
    }
    if ((safe && hidden) || (!safe && !near(start.e, start.n) && !near(to.e, to.n)) || typeof a.walkPath !== 'function' || dist(start, to) < 0.05) {
      a.path = null;
      a.e = to.e; a.n = to.n;
      if (Number.isFinite(heading)) a.heading = heading;
      a.standY = null;
      a.place?.();
      done?.();
      return;
    }
    const token = (p.token = (p.token ?? 0) + 1);
    const ok = a.walkPath(direct && clear(start, to) ? [start, to] : way(start, to), { speed, endHeading: Number.isFinite(heading) ? heading : null,
      onArrive: () => { if (p.token === token) done?.(); } });
    if (!ok) done?.();
  }

  const doorsOf = (structure) => byStructure.get(structure)?.doors ?? [];
  /** The door of `structure` nearest (e, n). */
  function doorNear(structure, e, n) {
    let best = null;
    for (const d of doorsOf(structure)) {
      const s = pt(d.step);
      const k = Number.isFinite(e) ? Math.hypot(s.e - e, s.n - n) : 0;
      if (!best || k < best.k) best = { k, d };
    }
    return best?.d ?? null;
  }

  // ── T-3524: passages ──────────────────────────────────────────────────────────────
  /** The passage a door is (house-doors.js), or null for a door that is only stood at. */
  const passageOf = (door) => {
    // T-4321 (H36): a plain door whose leaf its model draws is a doorway that opens (house-doors.js).
    const pass = door?.id ? passages?.passage?.(door.id) ?? passages?.doorway?.(door) ?? null : null;
    // A passage whose way is not laid (its fixtures not built) is only stood at.
    return pass && pass.way()?.length >= 2 ? pass : null;
  };
  /** Who is on each passage's way now: id -> [{ p, dir, at }]. */
  const onWays = new Map();
  /** Things waited on: [{ p, token, until, then, deadline }], looked at once a frame. */
  let waits = [];
  function waitFor(p, until, then, seconds) {
    if (until()) { then(); return; }
    waits.push({ p, token: p.token, until, then, deadline: clock + seconds });
  }
  /**
   * T-4321 (People H36: "no figure ... walks through a closed door"): as waitFor, but one the
   * visitor can see goes on waiting past `seconds` while `until` is false; their wait running out
   * lets them through a shut door, or onto a busy stair, only where nobody is near to see it
   * (`unseen`, if given, is what they do then instead of `then`).
   */
  function waitSeen(p, until, then, seconds, unseen = then) {
    waitFor(p, until, () => {
      if (until()) then();
      else if (near(p.actor.e, p.actor.n)) waitSeen(p, until, then, seconds, unseen);
      else unseen();
    }, seconds);
  }
  function stepWaits() {
    if (!waits.length) return;
    const now = waits;
    waits = [];
    for (const w of now) {
      if (w.p.token !== w.token || w.p.actor.disposed) continue;
      if (w.until() || clock >= w.deadline) w.then();
      else waits.push(w);
    }
  }
  /** Whether `dir` ('in' | 'out') may start on the way now: nobody the other way, the last one
   *  going this way far enough ahead. */
  function wayFree(pass, dir) {
    const on = onWays.get(pass.id) ?? [];
    return on.every((u) => u.dir === dir && clock - u.at >= PASSAGE.follow_s);
  }
  function onWay(p, pass, dir) {
    const on = onWays.get(pass.id) ?? [];
    on.push({ p, dir, at: clock });
    onWays.set(pass.id, on);
    p.passing = { door: pass, dir, since: clock };
  }
  /** Off the way and no longer holding its door (done, or let go). */
  function offWay(p) {
    if (!p.passing) return;
    const pass = p.passing.door;
    pass.release(p);
    const on = (onWays.get(pass.id) ?? []).filter((u) => u.p !== p);
    if (on.length) onWays.set(pass.id, on); else onWays.delete(pass.id);
    p.passing = null;
  }
  /** The way through, outside to in, with the ground filled in where it is open ground. */
  function wayOf(p, pass) {
    const raw = pass.way();
    const a = p.actor;
    const out = raw.map((q) => ({ e: q.e, n: q.n, y: Number.isFinite(q.y) ? q.y : (a.heightAt?.(q.e, q.n) ?? null) }));
    out.door = raw.door;
    out.leaf = raw.leaf;
    return out;
  }
  /** Walk `p` in by `door` and call `inside()` once they are in. */
  function enterBy(p, door, inside) {
    const a = p.actor;
    const pass = passageOf(door);
    if (!pass) {
      const step = pt(door.step), leaf = pt(door.leaf);
      go(p, step, (door.outward_deg + 180) % 360, () => {
        const t = ++p.token;
        if (!a.walkPath?.([step, leaf], { onArrive: () => { if (p.token === t) inside(); } })) inside();
      });
      return;
    }
    const w = wayOf(p, pass);
    const k = w.door;
    go(p, w[0], bearing(w[1].e - w[0].e, w[1].n - w[0].n), () => {
      const up = () => {
        onWay(p, pass, 'in');
        const t = ++p.token;
        const done = () => { offWay(p); inside(); };
        const atDoor = () => {
          if (p.token !== t) return;
          pass.hold(p);
          // T-4321: in sight, never on through a shut door; unseen, in at once.
          waitSeen(p, () => pass.isOpen(), () => {
            const t2 = ++p.token;
            if (!a.walkPath(w.slice(k), { onArrive: () => { if (p.token === t2) done(); } })) done();
          }, PASSAGE.open_wait_s, () => { a.path = null; done(); });
        };
        // From where they waited (aside, below), back to the foot and up.
        const from = dist(a, w[0]) > 0.05 ? [{ e: a.e, n: a.n, y: null }] : [];
        if (!a.walkPath?.([...from, ...w.slice(0, k + 1)], { onArrive: atDoor })) { done(); return; }
        // The door starts to open as they come up to it.
        waitFor(p, () => dist(a, w[k]) < PASSAGE.open_ahead_m, () => pass.hold(p), PASSAGE.stuck_s);
      };
      if (wayFree(pass, 'in')) { up(); return; }
      // T-4321 (H36, blocked entrances): someone is coming down the way. They wait for them aside
      // of its foot, not on it: the one coming out walks off the way's foot, and walked into them.
      const aside = asideOf(w);
      const t0 = ++p.token;
      const wait = () => { if (p.token === t0) waitSeen(p, () => wayFree(pass, 'in'), up, PASSAGE.busy_s); };
      if (!aside || !a.walkPath?.([{ e: a.e, n: a.n }, aside], { onArrive: wait })) wait();
    });
  }
  /** T-4321: where one waits for a busy way: beside its foot and a little back, on clear ground. */
  function asideOf(w) {
    const L = Math.hypot(w[0].e - w[1].e, w[0].n - w[1].n);
    if (!(L > 1e-6)) return null;
    const d = { e: (w[0].e - w[1].e) / L, n: (w[0].n - w[1].n) / L };
    for (const k of [1, -1]) {
      const q = { e: w[0].e + d.e * PASSAGE.aside_back_m + d.n * k * PASSAGE.aside_m, n: w[0].n + d.n * PASSAGE.aside_back_m - d.e * k * PASSAGE.aside_m };
      if (clear(w[0], q)) return q;
    }
    return null;
  }
  /**
   * T-3553 (owner, 2026-11-23: people "do not walk down or up steps sometimes to get into or out
   * of their house. I would follow and the person should walk out ... and down and then you
   * follow them"): a figure built for the door it comes out of (a resident, a jaunt's local, one
   * asked for by Find or Follow) has no body until its model is built, and a walk is walked with
   * or without one; so it came down its stoop unseen and appeared at the foot, or on the walk.
   * Out of sight behind its door, it waits to be drawn (`body`, at most body_wait_s) first.
   */
  // (A figure with no `body` slot at all, a stand-in that draws nothing of its own, is drawn.)
  const drawn = (a) => (a.body !== null && a.body !== false) || a.disposed || humans.shown === false || !a.walkPath;
  /** Bring `p` (indoors) out by `door` and call `out(from)` where they stand outside. */
  function exitBy(p, door, out) {
    const a = p.actor;
    const pass = passageOf(door);
    const step = pt(door.step);
    if (!pass || !near(step.e, step.n)) {
      a.e = step.e; a.n = step.n; a.standY = null; a.heading = door.outward_deg;
      a.setIndoors?.(false);
      a.place?.();
      // Seen from near, they step out once drawn, not walk off unseen from the step.
      if (near(step.e, step.n) && !drawn(a)) { const t = ++p.token; waitFor(p, () => drawn(a), () => { if (p.token === t) out(step); }, PASSAGE.body_wait_s); return; }
      out(step);
      return;
    }
    const w = wayOf(p, pass);
    const back = [...w].reverse();
    waitSeen(p, () => wayFree(pass, 'out'), () => {
      onWay(p, pass, 'out');
      a.path = null;
      a.e = back[0].e; a.n = back[0].n; a.standY = back[0].y;
      a.heading = bearing(back[1].e - back[0].e, back[1].n - back[0].n);
      a.setIndoors?.(false);
      a.place?.();
      ++p.token;
      // Drawn behind the shut door first (see `drawn`), then it opens and they come out.
      waitFor(p, () => drawn(a), () => {
        pass.hold(p);
        ++p.token;
        // T-4321: in sight, they wait behind a door that will not open rather than come through it.
        waitSeen(p, () => pass.isOpen(), () => {
          const t2 = ++p.token;
          const done = () => { offWay(p); out(back.at(-1)); };
          if (!a.walkPath?.(back, { onArrive: () => { if (p.token === t2) done(); } })) { done(); return; }
          // Once they are clear of its swing, it shuts behind them.
          waitFor(p, () => dist(a, w.leaf) > PASSAGE.shut_past_m || !a.path, () => pass.release(p), PASSAGE.stuck_s);
        }, PASSAGE.open_wait_s);
      }, PASSAGE.body_wait_s);
    }, PASSAGE.busy_s);
  }

  /** The people as the town has them now. update() does this each frame; a jaunt started from
   *  Home asks for its first host before the first frame has, and must find them. T-3553 (owner,
   *  2026-11-14, Grades 3–5 Glessner jaunt: "I did not see John show even after he started
   *  speaking"): John was taken as a figure with no day, and his day then put him in the house. */
  function roster() {
    if (humans && humans.actors.length !== seen) { collect(); if (!doorThings.length) makeDoors(); }
  }

  function collect() {
    const actors = humans.actors, active = new Set(actors);
    const previous = new Map(people.map(p => [p.actor, p]));
    // Vehicles and other visitors can change the roster during a household's
    // activity. Keep each existing resident's paths, calls and shared session.
    for (const session of [...socials]) {
      if (session.members.some(p => !active.has(p.actor) || p.b !== p.actor.instance?.behaviour)) endSocial(session);
    }
    people = []; workSourcePeople.clear();
    for (const actor of actors) {
      if (spawned.some((q) => q.actor === actor)) continue;
      // Kevin, 2026-11-17: "john is riding in the carriage with no driver". A coachman on his
      // box (or Mr. Glessner in the cab) is his vehicle's: his day must not send him indoors or
      // walk him off the seat, so the carriage never drives on without him.
      if (humans.external?.(actor.personId) === actor) continue;
      const b = actor.instance?.behaviour;
      if (!b || (!Array.isArray(b.day) && !b.presence && !b.quarters)) continue;
      const prior = previous.get(actor);
      if (prior?.b === b) { people.push(prior); continue; }
      people.push({
        actor, b, id: actor.id, rand: seededRandom(`day:${actor.id}`), span: null, inside: null,
        mode: actor.indoors ? 'in' : 'out', absent: false, called: null, job: null,
        soldier: Array.isArray(b.hours) && !Array.isArray(b.day),
        child: CHILD_RE.test(actor.instance?.appearance?.asset_id ?? ''),
      });
    }
    people.push(...spawned);
    for (const p of people) registerPerson(p);
    seen = humans.actors.length;
    // Lazy residents have local work places and explicit companion sessions.
    // Adding/removing one need not re-plan the whole town's gatherings.
    if (people.some(p => !p.entry && previous.get(p.actor) !== p)
      || [...previous.values()].some(p => !p.entry && !active.has(p.actor))) {
      plan = { date: undefined, map: new Map() };
    }
  }

  /** Which door of its home an inside-only person answers at. */
  function doorOf(entry, doorsHere) {
    for (const id of [entry.door, entry.work_door]) if (id && doorsHere.find((t) => t.door.id === id)) return id;
    if (!doorsHere.length || (entry.door && doorsHere[0].structure === entry.home)) return null;
    return doorsHere[Math.floor(seededRandom(`inside:${entry.person}`)() * doorsHere.length) % doorsHere.length].door.id;
  }
  /** Inside-only people in `structure` at the door `doorId` today, not already out. */
  function ghostsAt(structure, doorId) {
    const today = date();
    const here = doorThings.filter((t) => t.structure === structure);
    const step = here.find((t) => t.door.id === doorId)?.door.step ?? null;
    return [...insideOnly, ...householdCare].filter((x) => isTheirs(x, structure) && onDate(today, x.presence)
      && allows(x.person, step)
      && !spanAt(dayOn(x, today, x.person), hour())?.away && !crowdOut(x)
      && !spawned.some((q) => q.entry === x) && doorOf(x, here) === doorId);
  }
  /** An inside-only person's figure, built at the door they were asked for at. */
  function summon(entry, door) {
    // An offer made before a coach claimed its driver may still be pending.
    if (humans.transferred?.(entry.person)) return null;
    if (entry.care_only) return null; // infants never acquire an independent walking actor
    // T-3553: one the crowd draws out of doors now is built where it draws them, already out,
    // never at their door while the street one is taken away (one person, drawn once).
    const there = door?.structure && outNow(entry) ? drawnAt?.(entry.person) ?? null : null;
    if (there && Number.isFinite(there.e) && Number.isFinite(there.n)) {
      door = { structure: null, id: null, leaf: { local_e: there.e, local_n: there.n }, outward_deg: there.heading_deg ?? 0 };
    }
    let actor = null;
    try { actor = spawn?.(entry, door) ?? null; } catch (err) { problems.push(`human-days: ${entry.person} could not be built: ${err?.message ?? err}`); }
    if (!actor) return null;
    const p = { actor, b: { presence: entry.presence, ask_order: entry.ask_order, day: entry.day }, id: actor.id ?? `inside:${entry.person}`,
      rand: seededRandom(`day:${entry.person}`), span: null, inside: door.structure, mode: 'in', absent: false,
      called: null, job: null, soldier: false, entry,
      child: CHILD_RE.test(entry.asset_id ?? '') };
    actor.instance.behaviour = p.b;
    actor.personId ??= entry.person;
    actor.setIndoors?.(true);
    spawned.push(p);
    people.push(p);
    registerPerson(p);
    if (!door.structure && there) {
      // Out where the crowd drew them, facing as they faced: whoever asked takes them on from here.
      p.fromCrowd = true; p.inside = null; p.mode = 'out';
      actor.e = there.e; actor.n = there.n; actor.heading = there.heading_deg ?? actor.heading; actor.standY = null;
      actor.setIndoors?.(false);
      actor.place?.();
    }
    return p;
  }
  /**
   * T-3553: where a figure let go out of doors last stood ({ e, n, heading_deg, at: clock }), by
   * person, so the crowd draws them on from that very spot (crowd.js `lastOut`), not dissolved
   * in again where their hour stands them.
   */
  const lastOutAt = new Map();
  /** T-3553: figures let go out of doors, taken away on the next frame (`settle`), once the crowd has drawn them. */
  const letGo = [];
  const dropFigure = (p) => {
    try { despawn?.(p.actor); p.actor.dispose?.(); } catch (err) { problems.push(`human-days: ${p.entry.person} could not be taken away: ${err?.message ?? err}`); }
    p.actor.disposed = true;
  };
  /** Back in: the figure goes. */
  function retire(p) {
    offWay(p);
    const k = spawned.indexOf(p);
    if (k >= 0) spawned.splice(k, 1);
    const i = people.indexOf(p);
    if (i >= 0) people.splice(i, 1);
    interactions?.remove?.(`person:${p.id}`);
    const a = p.actor;
    // T-3553: one let go out of doors (handed back to the crowd) is drawn by the crowd from
    // where they stand, and their figure stays one frame more, so for no frame is nobody there.
    if (!a.indoors && !a.disposed && p.entry?.person && Number.isFinite(a.e) && Number.isFinite(a.n)) {
      lastOutAt.set(p.entry.person, { e: a.e, n: a.n, heading_deg: a.heading ?? 0, at: clock });
      letGo.push(p);
      handedBack++;
      return;
    }
    // Let HumanActor.dispose release its body, cached rigs and scene root first.
    // Marking it disposed before remove() makes that cleanup an early return.
    dropFigure(p);
  }

  const homeDoor = (p, structure, e, n) => (p.entry?.door && doorsOf(structure).find(d => d.id === p.entry.door)) || doorNear(structure, e, n);

  function goIn(p, structure, doorId = null) {
    const a = p.actor;
    const previous = p.inside;
    p.inside = structure;
    if (a.instance?.scene === '1812') p.safeRoutineTravel = true;
    if (p.entry) rested.set(p.entry.person, { date: date(), span: spanAt(dayOn(p.b, date(), keyOf(p)), hour()) });
    if (a.indoors && (!previous || previous === structure)) { p.mode = 'in'; p.visitorReturn = false; if (!p.hosted) p.safeHostTravel = false; return; }
    const door = doorsOf(structure).find(d => d.id === doorId) ?? homeDoor(p, structure, a.e, a.n);
    if (!door || (!requestedRoute(p) && !near(a.e, a.n))) { a.path = null; a.setIndoors?.(true); p.mode = 'in'; p.visitorReturn = false; if (!p.hosted) p.safeHostTravel = false; return; }
    const inward = () => {
      p.mode = 'going_in';
      enterBy(p, door, () => { a.setIndoors?.(true); p.mode = 'in'; p.visitorReturn = false; if (!p.hosted) p.safeHostTravel = false; });
    };
    if (a.indoors && previous !== structure) {
      const out = homeDoor(p, previous, a.e, a.n);
      if (out) { p.mode = 'going_out'; exitBy(p, out, inward); return; }
    }
    p.mode = 'going_in';
    inward();
  }

  function comeOut(p, span) {
    const a = p.actor;
    const to = pt(span.at);
    const onward = (from) => {
      p.inside = null;
      p.mode = 'going_out';
      go(p, to, span.at.heading_deg, () => { p.mode = 'out'; startActivity(p, span); }, { from });
    };
    if (a.indoors) {
      const door = p.inside ? homeDoor(p, p.inside, to.e, to.n) : null;
      if (door) { p.mode = 'going_out'; exitBy(p, door, onward); return; }
      a.e = to.e; a.n = to.n; a.standY = null;
      a.heading = span.at.heading_deg ?? a.heading;
      a.setIndoors?.(false);
      a.place?.();
      onward(to);
      return;
    }
    onward(null);
  }

  function startActivity(p, span) {
    const a = p.actor;
    let act = span.activity ?? 'stand';
    if (!p.hosted) p.safeHostTravel = false; // returned to the everyday post
    p.visitorReturn = false;
    p.safeRoutineTravel = false;
    p.job = null;
    // Talking starts only once a real partner has arrived.
    a.setState?.(act === 'work' ? 'working' : 'standing');
    if (span.duty) {
      if (!p.b.duty) a.setState?.(p.b.state ?? 'standing');
      return;
    }
    // T-3553 (owner, 2026-11-29: "they should actually do what they need"): what the span's words
    // name is done (human-tasks.js), and someone standing at a span that names only a place and an
    // hour is at its ordinary work; humans.js plays it while they are `working` at their place.
    let spanTask = taskOf(p, span, act);
    // The hour and the season choose among them: nobody weeds after dark or in January (owner,
    // 2026-11-29); the job keeps the span's kind and syncTasks re-fits it as the light goes.
    // T-3553 (owner, 2026-12-07): weeding or hoeing with no bed near is the span's other work, where
    // its words name one ("milking, the hens and the garden": the milking), else the walk below.
    const atBed = act === 'work' && !!bedNear && needsBed(span.doing, spanTask);
    const bed = atBed ? bedNear(pt(span.at), { reach: BED_REACH, kind: spanTask, clear: (q) => clear(q, q) }) : null;
    if (atBed && !bed) spanTask = tasks?.besideGarden?.(span.doing, p.taskWho) ?? 'inspect';
    const task = spanTask && taskNow(spanTask, { ...p.taskWho, hour: hour() });
    // A haul (a box, the wood, the water) goes between places even where the span only names one
    // (human-tasks.js `haul`, owner 2026-11-29: "carrying it between places").
    if (act === 'stand' && spanTask && TASKS[spanTask]?.haul) { act = 'work'; a.setState?.('working'); }
    if (act === 'stand' && spanTask) {
      a.setState?.('working');
      p.job = { kind: 'work', spots: [pt(span.at)], at: 0, until: Infinity, moving: false, face: span.at.heading_deg, task: spanTask };
      return;
    }
    if (act === 'work' && (spanTask === 'inspect' || bed)) {
      // T-3553 (owner, 2026-12-07, of Frances Glessner weeding the middle of her court's lawn: "if you
      // have people gardening they should garden. she can walk around and inspect the house"): weeding
      // and hoeing are done along the edge of the nearest bed, turned into it (or in it, a plot written
      // on its own ground); anyone looking things over walks about the grounds, stopping to look the
      // house over.
      if (bed) {
        // Straight to the first of them (`at` -1: not yet at any), then along the edge.
        p.job = { kind: 'work', spots: bed.spots, at: -1, until: clock, moving: false,
          face: bed.face ?? span.at.heading_deg, task: spanTask, bed: bed.id };
      } else {
        const at = pt(span.at), face0 = span.at.heading_deg ?? 0;
        const spots = [at, ...jobAbout(at, face0, p.rand, clear, { off: GROUNDS.off_m, n: GROUNDS.spots }).spots];
        const faces = spots.map((q, i) => lookAt(q) ?? (i ? bearing(q.e - at.e, q.n - at.n) : face0));
        p.job = { kind: 'work', spots, faces, round: true, at: 0, until: clock + between(p, WORK.first_s), moving: false,
          face: faces[0], task: 'inspect', pause: GROUNDS.at_s };
      }
      return;
    }
    if (act === 'work') {
      // Work done sitting, kneeling or at a block, a mortar or a kettle stays at the one place.
      const still = !!task && (!!TASKS[task]?.props || STILL_TASKS.has(task));
      // Work on hard ground (sweeping, scrubbing: human-tasks.js TASK_GROUND) keeps to the places
      // its span writes, which the records lay on paving, and never goes to places a day invents
      // about them (planDay's `potter` spots, jobAbout here): those fall on the lawn beside the
      // walk as often as on it (the owner, 2026-12-04: "lots of maids sweeping the lawn").
      const keeps = keepsPlace(spanTask) || keepsPlace(task);
      const own = keeps && span.potter ? null : span.spots;
      const nearby = !own && !still && !keeps
        ? jobAbout(pt(span.at), span.at.heading_deg ?? 0, p.rand, clear).spots : [];
      const spots = [pt(span.at), ...(own && !still ? own.map(pt) : nearby)];
      p.job = { kind: 'work', spots, at: 0, until: clock + between(p, WORK.first_s), moving: false,
        face: span.at.heading_deg, task: spanTask };
    } else if (act === 'walk' && span.to_point) {
      const route = [pt(span.at), ...(span.via ?? []).map(pt), pt(span.to_point)];
      p.job = { kind: 'walk', route, at: 0, dir: 1, once: !!span.once, until: clock + (span.once ? 0 : between(p, WALK.pause_s)),
        moving: false, face: span.at.heading_deg, task: spanTask };
      // A handoff can happen halfway along a walk or at its far end.
      // Keep the two real endpoints, otherwise the return leg shrinks to
      // the takeover position and someone at the far end never moves.
      if (span.walkStart && !spanTask && !p.child && !p.entry?.supervised) {
        const start = pt(span.walkStart), end = route[1];
        const from = standClear?.(start) ?? start;
        if (clear(from, end)) {
          route[0] = from;
          p.job.face = span.walkStart.heading_deg;
          const h = a.heading * Math.PI / 180;
          const returning = (end.e - from.e) * Math.sin(h) + (end.n - from.n) * Math.cos(h) < 0;
          if (dist(a, end) < 0.4 || (dist(a, from) >= 0.4 && returning)) p.job.at = 1;
          if (Math.min(dist(a, from), dist(a, end)) >= 0.4) p.job.until = clock;
        }
      }
      if (task) a.setState?.('working');
    }
  }

  /** T-4742: whose turn it is at each ring, on this layer's clock: { turn() } for one of two or more, else null. */
  const rings = new Map();
  function turnAt(entry) {
    const key = entry?.play_ring?.join(), turn = tasks?.playTurn;
    if (!key || !turn) return null;
    if (!rings.size) for (const x of insideOnly) if (x.play_ring) { const k = x.play_ring.join(); (rings.get(k) ?? rings.set(k, []).get(k)).push(x.person); }
    const at = rings.get(key) ?? [], i = at.indexOf(entry.person);
    return at.length > 1 && i >= 0 ? { turn: () => turn(clock, i, at.length) } : null;
  }

  /** T-3553: each figure is told the work its job is for, and none when it is at anything else
   *  (a talk, a call to the door, a jaunt, a walk home). */
  function syncTasks() {
    const h = hour(), tenth = Number.isFinite(h) ? Math.floor(h * 10) : null;
    for (const p of people) {
      const j = p.job;
      const raw = j?.task && p.mode === 'out' && !p.social && !p.called && !p.hosted && !p.passing && !p.attending
        && !tasks?.skip?.(p.actor.id) ? j.task : null;
      // Re-fitted to the hour every six minutes of the town's clock (taskNow, human-tasks.js).
      if (raw && (p.taskFit?.raw !== raw || p.taskFit.tenth !== tenth)) p.taskFit = { raw, tenth, kind: taskNow(raw, { ...p.taskWho, hour: h }) };
      const want = raw ? p.taskFit.kind : null;
      if ((p.actor.task ?? null) !== want) {
        // T-4742: one of several at a ring of marbles shoots in turn (human-tasks.js playTurn).
        if (want === 'play') p.actor.taskSite = turnAt(p.entry); else if (p.actor.taskSite?.turn) p.actor.taskSite = null;
        p.actor.setTask?.(want);
      }
    }
  }

  /** T-3553: the work a span has this person at (human-tasks.js kind), or null. */
  function taskOf(p, span, act) {
    if (!tasks || span.duty || act === 'talk') return null;
    const asset = String(p.actor.instance?.appearance?.asset_id ?? '');
    const month = Number(String(date() ?? '').slice(5, 7)) || null;
    const who = { child: !!p.child || /child|toddler|_boy_|_girl_/.test(asset), month, scene: p.actor.instance?.scene ?? null, id: keyOf(p),
      female: p.actor.variation?.sex === 'female' || /woman|lady|girl|maid|cook|dress|errand/.test(asset),
      // T-3553 (Kevin 2026-12-11): a youth of working age (a newsboy of fourteen) is at their work, not
      // at marbles; a household's little ones play one game together; a toddler only watches some.
      youth: /(^|_)teen(_|$)/.test(asset), toddler: /toddler/.test(asset), group: p.entry?.home ?? null };
    p.taskWho = who;
    if (act === 'stand') return idleTask(span.doing, who);
    // T-4317 (H32): a work span that names only a place is at that place's ordinary work (workTask).
    if (act === 'work') return (tasks?.workTask ?? taskFor)(span.doing, who);
    return act === 'walk' ? taskFor(span.doing, who) : null;
  }

  const between = (p, [lo, hi]) => lo + (hi - lo) * p.rand();

  // T-4352: the ordinary town walks already rest at their ends. Use those
  // seconds only. A duty, a load, a child's outing or a visitor owns its
  // own timing and attention. A turn must never replace a path in progress.
  // Keep these small variations out of the random stream for the day's work.
  const noticeDelay = p => 12 + 6 * (p.noticeRand ??= seededRandom('notice:' + p.id))();
  let nextNotice = 0;
  function noticeOnWalks() {
    if (!walkViews || !Vec || clock < nextNotice || humans.shown === false) return;
    nextNotice = clock + 0.35;
    const walkers = people.filter(p => {
      const a = p.actor, j = p.job;
      return j?.kind === 'walk' && !j.once && !j.task && !p.child && !p.entry?.supervised
        && !p.round && !p.soldier && !p.span?.duty && !p.span?.local && !p.absent && p.mode === 'out'
        && !a.indoors && !a.disposed && !a.mounted && !a.tow && a.standY == null && a.root?.visible
        && a.distance <= 22 && !a.waitingFor && !p.pendingHostMove && free(p) && !walkViews.engaged(a);
    });
    for (const p of walkers) {
      const a = p.actor, j = p.job;
      if (clock < j.noticeAfter) continue;
      // A passing glance and nod. Neither person has to leave their route.
      const other = walkers.find(q => {
        if (p === q || q.job.noticeAfter > clock || !(j.moving || q.job.moving)) return false;
        const b = q.actor, d = dist(a, b);
        if (d < 1.2 || d > 3.4 || Math.abs(a.root.position.y - b.root.position.y) > 0.65) return false;
        const h = bearing(b.e - a.e, b.n - a.n);
        return Math.cos((a.heading - h) * Math.PI / 180) > -0.1
          && Math.cos((b.heading - h) * Math.PI / 180) < 0.1 && clear(a, b);
      });
      if (other) {
        look(a, other.actor, 1.1);
        look(other.actor, a, 1.3);
        a.life?.nod?.();
        j.noticeAfter = clock + noticeDelay(p);
        other.job.noticeAfter = clock + noticeDelay(other);
        continue;
      }
      if (j.moving || a.path || a.state !== 'standing' || j.until - clock < 1.8 || j.lookedAt === j.until) continue;
      j.lookedAt = j.until;
      const view = walkViews.nearby(a);
      if (!view) continue;
      const h = bearing(view.e - a.e, view.n - a.n);
      const seconds = Math.min(3, j.until - clock - 0.2);
      a.turnTo?.(h);
      a.life?.attend?.(new Vec(view.e, a.root.position.y + view.height, -view.n), seconds);
      j.noticeAfter = clock + noticeDelay(p);
    }
  }

  function stepJob(p) {
    const j = p.job;
    if (!j || j.moving || clock < j.until) return;
    j.moving = true;
    let next, face;
    if (j.kind === 'work') {
      // Back to the first place between each of the others, as a man at a woodpile or a bench goes.
      next = j.at === 0 ? 1 + Math.floor(p.rand() * Math.max(1, j.spots.length - 1)) : 0;
      // T-3553: a walk about the grounds goes round its places in turn; a bed's work along its edge.
      if (j.round) next = (j.at + 1) % j.spots.length;
      else if (j.bed) next = Math.min(j.spots.length - 1, Math.max(0, j.at + (p.rand() < 0.5 ? -1 : 1)));
      if (j.spots.length < 2) next = 0;
      face = j.faces?.[next] ?? j.face;
      const to = j.spots[next];
      go(p, to, face, () => { j.at = next; j.moving = false; j.until = clock + between(p, j.pause ?? WORK.at_s); p.actor.setState?.('working'); });
    } else {
      // Along the route a point at a time; a pause only at its ends. Walked once, they stop at
      // its end, turned the way they came in.
      const last = j.route.length - 1;
      if (j.once && j.at === last) {
        if (!j.task) { p.job = null; p.actor.setState?.('standing'); } else { j.moving = false; j.until = Infinity; }
        return;
      }
      if (j.at === last) j.dir = -1;
      else if (j.at === 0) j.dir = 1;
      next = j.at + j.dir;
      const to = j.route[next], other = j.route[j.at];
      face = bearing(to.e - other.e, to.n - other.n);
      const end = next === 0 || next === last;
      go(p, to, Number.isFinite(j.face) && next === 0 && !j.once ? j.face : face, () => {
        // A haul waits at each end for the thing to be taken up or set down (human-tasks.js).
        const pause = TASKS[j.task]?.haul ? [Math.max(4, WALK.pause_s[0]), WALK.pause_s[1]] : WALK.pause_s;
        j.at = next; j.moving = false; j.until = clock + (end && !j.once ? between(p, pause) : 0);
        // T-3553: at each end of the way, the work the walk is for (sweeping the entrance, a box
        // carried in) is done.
        if (end && j.task) p.actor.setState?.('working');
      });
    }
  }

  /** Move a person to `span` (the hour has turned, or they were let go from a call). */
  function enter(p, written) {
    const asked = written;   // what the hour gave (the loop compares it), whatever is played
    // T-4322 (H37): a talk at the door with neighbours out at theirs is played in their knot.
    if (p.entry && !p.social) written = streetSpan(p.entry.person, written) ?? written;
    if ((p.actor.instance?.scene === '1904' || p.entry) && !written.street && (written.activity === 'talk' || (p.entry?.supervised && !written.indoors && !written.away)) && !p.social) {
      const r = startSocial(p, written);
      if (r.ok) return;
      // No available companion: return to household duties rather than wait alone; except
      // someone the crowd has just handed over (T-3555), who stays where the visitor saw them
      // standing rather than turn in at once as the visitor comes up, and (T-3553) one whose
      // household has as many out before its door as take a turn at once: it is their turn out.
      if (!r.full && (!p.fromCrowd || written.indoors || written.away)) { restAfterTalk(p); return; }
      written = { ...written, activity: 'stand' };
    }
    // T-4322 (H37, round 11): a walk to and fro on its own lane, off the line and places of the
    // others of the household out with them (laneOf). One handed over by the crowd stands where the
    // crowd drew them, on the same lane already (`crowdAt`).
    const lane = p.entry && !written.lane ? laneOf(p.entry, written) : null;
    if (lane) written = onLane(written, lane, !!written.crowdAt);
    const a = p.actor;
    p.span = asked;
    const span = p.play = playOf(written);
    p.job = null;
    p.token = (p.token ?? 0) + 1;
    p.round = null; p.phase = null; p.cur = null;
    if (span.away) { talk(a, false); a.path = null; a.setIndoors?.(true); p.mode = 'in'; p.inside = null; p.visitorReturn = false; return; }
    if (span.indoors) { talk(a, false); goIn(p, span.where, span.door); return; }
    // T-3505: a talk or a job is played as a round: gatherings, one's own job, breaks indoors.
    const act = span.activity ?? 'stand';
    if (!span.duty && (span.round || act === 'work')) {
      p.round = { knot: span.round?.knot ?? null, talk: span, own: span.round?.own ?? span, home: homeOf(p, span) };
      // T-3520: a child out on its own plays by its own door, not about the yard.
      if (p.child && p.round.home) p.round.own = byTheDoor(p, p.round.home, span) ?? p.round.own;
      phaseTo(p, want(p));
      return;
    }
    comeOut(p, span);
  }

  // ── T-3505: rounds ──────────────────────────────────────────────────────────────────
  const keyOf = (p) => p.actor.personId ?? p.id;
  const home = (p) => (dayOn(p.b, date(), keyOf(p))?.spans ?? []).find((s) => s.indoors && !s.away && s.where)?.where ?? p.b.shelter;
  const unavailable = (p) => p.absent || !onDate(date(), p.b.presence) || p.actor.disposed || p.hosted || held(p.actor) || humans.isHeld?.(p.actor);

  function restAfterTalk(p, visitorRequested = false) {
    const original = spanAt(dayOn(p.b, date(), keyOf(p)), hour());
    const where = home(p);
    if (!where) return;
    const span = { indoors: true, where, doing: 'back to household duties' };
    p.override = { span, original, date: date(), until: null, visitorRequested };
    enter(p, span);
  }

  /** T-3553: how many of the household of `where` are out of doors within HOUSEHOLD_OUT_M of
   *  `at`: those built and out, and those whose hour has them out there (drawn by the crowd or
   *  not yet), each once. */
  function householdOutAt(where, at) {
    const out = new Set();
    for (const q of people) {
      if (q.actor.disposed || q.actor.indoors || home(q) !== where) continue;
      if (dist(q.actor, at) <= HOUSEHOLD_OUT_M) out.add(keyOf(q));
    }
    for (const x of insideOnly) {
      if (x.home !== where || out.has(x.person) || !onDate(date(), x.presence)) continue;
      const s = spanAt(dayOn(x, date(), x.person), hour());
      if (s && !s.indoors && !s.away && s.at && dist(pt(s.at), at) <= HOUSEHOLD_OUT_M) out.add(x.person);
    }
    return out.size;
  }

  /** A shared break owns both paths until both arrive, chat, and resume their days. */
  function startSocial(p, span, visitorRequested = false, { walk = null } = {}) {
    const where = home(p);
    const supervised = !!p.entry?.supervised;
    // T-3573: a child stepping out for Find or Follow walks with a grown-up of the household.
    const adult = !!walk && (p.child || supervised);
    const compatible = q => (!supervised || p.entry.caregivers?.includes(keyOf(q)))
      && (!q.entry?.supervised || q.entry.caregivers?.includes(keyOf(p)));
    const currentOf = q => spanAt(dayOn(q.b, date(), keyOf(q)), hour());
    const anchor = p.actor.indoors ? pt(span.at) : { e: p.actor.e, n: p.actor.n };
    // A shared household/camp is not permission to recruit someone across town.
    // Indoors, read the real exit rather than the actor's last outdoor position.
    const exitOf = q => homeDoor(q, q.inside ?? home(q), anchor.e, anchor.n);
    const distanceOf = q => q.actor.indoors
      ? (exitOf(q) ? dist(pt(exitOf(q).step), anchor) : Infinity) : dist(q.actor, anchor);
    // T-3590: a talk's own company first: one of the same household whose span names the same
    // knot at this hour is the one to talk with, wherever on the grounds they stand (the
    // Glessners' evening walk is the two of them, not whoever happens to be nearest).
    const mate = q => !!span.knot && currentOf(q)?.knot === span.knot && currentOf(q)?.activity === 'talk' && home(q) === where;
    // T-3553 (the owner, 2026-12-04, 1912 Prairie: "sometimes it gets excessively crowded"): a talk
    // at its hour calls nobody more of the household out of its door while `householdOut` of it
    // are out before it already (their days take turns: tools/prairie_people.py OUT_AT_ONCE); the
    // talker talks with one out with them, or keeps to their place.
    const full = !visitorRequested && !!where && householdOutAt(where, anchor) >= householdOut;
    const candidates = people.filter((q) => q !== p && where && compatible(q) && (!adult || !q.child)
      && !(full && q.actor.indoors && !mate(q))
      && (mate(q) || (q.actor.indoors ? ((q.inside ?? home(q)) === where
        || (q.actor.instance?.scene === '1812' && distanceOf(q) < 30)) : distanceOf(q) < 18))
      && !unavailable(q) && !q.attending && !q.social && !q.called && !q.passing && !q.override
      && !currentOf(q)?.away
      && !(currentOf(q)?.duty && (q.b.duty?.kind === 'beat' || POST_RE.test(currentOf(q)?.doing ?? ''))));
    candidates.sort((a, b) => Number(mate(b)) - Number(mate(a)) || Number(a.actor.indoors) - Number(b.actor.indoors)
      || (supervised ? p.entry.caregivers.indexOf(keyOf(a)) - p.entry.caregivers.indexOf(keyOf(b)) : 0)
      || distanceOf(a) - distanceOf(b));
    let q = candidates[0];
    if (!q && spawn && !full && (!p.autonomousUntil || spawned.length < 3)) {
      const entry = insideOnly.filter(x => x.person !== keyOf(p) && x.home === where && (!adult || !CHILD_RE.test(x.asset_id ?? ''))
        && (!supervised || p.entry.caregivers?.includes(x.person))
        && (!x.supervised || x.caregivers?.includes(keyOf(p)))
        && !humans.transferred?.(x.person) && allows(x.person, { e: p.actor.e, n: p.actor.n })
        && (!p.entry?.door || x.door === p.entry.door) && onDate(date(), x.presence)
        && !spanAt(dayOn(x, date(), x.person), hour())?.away
        && !spawned.some(m => m.entry === x))
        .sort((a, b) => supervised ? p.entry.caregivers.indexOf(a.person) - p.entry.caregivers.indexOf(b.person) : 0)[0];
      const door = entry && doorThings.find(t => t.door.id === entry.door);
      if (door) q = summon(entry, door.door);
    }
    if (!q) return { ok: false, full, why: supervised ? 'A household adult is not free just now' : 'Nobody is free to chat just now' };
    const at0 = q.actor.indoors ? anchor : { e: q.actor.e, n: q.actor.n };
    // T-3554: neither of the two stands in a stair (house-barriers.js clearOf).
    const at = standClear?.(at0) ?? at0;
    // Use a clear, nearby standing place; never put the partner through a wall.
    const next = [0, 90, 180, 270].map((h) => ({ e: at.e + Math.sin(h * Math.PI / 180) * 1.4,
      n: at.n + Math.cos(h * Math.PI / 180) * 1.4 })).find((to) => clear(at, to) && !standClear?.(to));
    if (!next) return { ok: false, why: 'There is no room to chat here' };
    const session = { id: ++socialSerial, voiced: null, members: [p, q], supervised: supervised || !!q.entry?.supervised, outing: (supervised || walk) && span.activity !== 'talk' ? span : null, walk, date: date(), started: clock, chatting: null, visitorRequested,
      originals: [p, q].map((m) => spanAt(dayOn(m.b, date(), keyOf(m)), hour())) };
    socials.add(session);
    for (const [i, m] of session.members.entries()) {
      if (m.actor.instance?.scene === '1812') m.safeRoutineTravel = true;
      m.social = session; m.called = null; m.override = null; m.job = null; m.round = null;
      m.phase = null; m.cur = null;
      m.token = (m.token ?? 0) + 1;
      m.actor.stopPath?.(); talk(m.actor, false);
      const to = i ? at : next;
      const activity = { ...span, round: undefined, at: local(to), activity: 'talk' };
      m.span = activity; m.play = activity;
      comeOut(m, activity);
    }
    return { ok: true };
  }

  function endSocial(session) {
    socials.delete(session);
    for (const p of session.members) if (!session.left?.has(p)) leaveSocial(session, p);
  }
  /** One of a chat out of it, to the rest of their day (endSocial for each; a parting one at a time). */
  function leaveSocial(session, p) {
    p.social = null; p.span = null; p.play = null;
    p.token = (p.token ?? 0) + 1;
    talk(p.actor, false);
    company(p.actor, false);
    // A jaunt or another interaction now owns its actor and path.
    if (unavailable(p) || !humans.actors.includes(p.actor)) return;
    offWay(p); p.actor.stopPath?.(); p.actor.path = null; talk(p.actor, false);
    const current = spanAt(dayOn(p.b, date(), keyOf(p)), hour());
    if (p.actor.instance?.scene === '1812') p.safeRoutineTravel = true;
    if (p.entry || (current?.activity === 'talk' && !current.duty)) restAfterTalk(p, session.visitorRequested);
    else if (current) {
      if (session.visitorRequested) p.visitorReturn = true;
      enter(p, current);
    }
  }
  /** T-4322 (H37): a chat of two standing together (not an outing's, not a walk), its talk under way. */
  const plainChat = (s) => !s.outing && !s.walk && !s.supervised && s.members.length === 2;
  const togetherNow = (s) => s.members.every((m) => m.mode === 'out' && !m.actor.indoors && !m.passing)
    && dist(s.members[0].actor, s.members[1].actor) <= 2.2;
  /** One of the chat is looked at by the visitor and keeps it (attend's `look`). */
  const heldTalk = (s) => s.members.some((m) => m.attending?.talk);
  /** Who is in a conversation now (setCompany: no hand to the hat for a visitor meanwhile). */
  let companyNow = new Set(), companyWas = new Set();
  function company(actor, on) {
    // (Told again while it holds: a figure built meanwhile has new hands that know nothing of it.)
    if (on) { companyNow.add(actor); if (actor.actions && actor.actions.company !== true) actor.actions.setCompany?.(true); return; }
    companyNow.delete(actor); companyWas.delete(actor);
    if (actor.actions?.company) actor.actions.setCompany?.(false);
  }
  /** Each frame: those no longer in a conversation are told so. */
  function settleCompany() {
    for (const a of companyWas) if (!companyNow.has(a) && a.actions?.company) a.actions.setCompany?.(false);
    companyWas = companyNow; companyNow = new Set();
  }
  /**
   * T-4322 (H37): the two of a plain chat greet each other as they come face to face, one then the
   * other (CHAT_MEET), each looking at the one greeted: his hand to the hat, her nod, at that person.
   */
  function meetGreetings(s) {
    if (!s.greets) {
      const r = seededRandom(`chat-greet:${s.id}:${keyOf(s.members[0])}:${keyOf(s.members[1])}`);
      const first = r() < 0.5 ? 0 : 1, t0 = clock + lerp(CHAT_MEET.greet_s, r()), t1 = t0 + lerp(CHAT_MEET.gap_s, r());
      s.greets = first ? [t1, t0] : [t0, t1];
    }
    for (const [i, m] of s.members.entries()) {
      if (s.greets[i] === null || clock < s.greets[i]) continue;
      const a = m.actor, other = s.members[1 - i].actor;
      // Turned to them first: a greeting is given face to face.
      const off = Math.abs((((bearing(other.e - a.e, other.n - a.n) - (a.heading ?? 0)) % 360) + 540) % 360 - 180);
      if ((a.path && !a.path.arrived) || off > FACE.slack_deg) { if (clock - s.greets[i] < 4) continue; }
      s.greets[i] = null;
      if (off > FACE.slack_deg) continue;   // never came round to them: no greeting to the side
      look(a, other, CHAT_MEET.look_s);
      a.actions?.greet?.();
    }
  }
  /**
   * T-4322 (H37): a plain chat whose time is up parts one at a time (CHAT_MEET.part): each turns
   * away after a last look and a nod to the other; the other stays turned to them until their turn.
   */
  function partSocial(s) {
    if (!s.parting) {
      const r = seededRandom(`chat-part:${s.id}:${keyOf(s.members[0])}:${keyOf(s.members[1])}`);
      const first = r() < 0.5 ? 0 : 1, t0 = clock + lerp(CHAT_MEET.part.first_s, r()), t1 = t0 + lerp(CHAT_MEET.part.gap_s, r());
      s.parting = first ? [t1, t0] : [t0, t1];
      s.left = new Set();
      for (const m of s.members) talk(m.actor, false);
    }
    for (const [i, m] of s.members.entries()) {
      if (s.left.has(m)) continue;
      const other = s.members[1 - i];
      if (clock < s.parting[i]) {
        // Still here: turned to the other (who may be going) and quiet.
        const a = m.actor, want = bearing(other.actor.e - a.e, other.actor.n - a.n);
        const off = Math.abs((((want - (a.heading ?? want)) % 360) + 540) % 360 - 180);
        if (off > FACE.slack_deg && !a.path) a.turnTo?.(want);
        look(a, other.actor, 0.5);
        continue;
      }
      if (!s.left.has(other)) look(m.actor, other.actor, CHAT_MEET.look_s * 0.5);
      m.actor.life?.nod?.();
      s.left.add(m);
      leaveSocial(s, m);
    }
    if (s.left.size === s.members.length) socials.delete(s);
  }

  // Shared short walks use the child's pace and only clear, nearby frontage. A
  // caregiver waits whenever the child's menu/card holds them, and returns with them.
  // Keep these already-clear short legs direct: independent grid snapping sends
  // one partner on a detour and separates them even when their speeds match.
  function stepOuting(s) {
    if (s.walk) { stepWalkTogether(s); return; }
    if (!s.bases) s.bases = s.members.map(m => ({ e: m.actor.e, n: m.actor.n }));
    if (s.moving || clock < (s.nextMove ?? 0) || s.outing.activity === 'greet') return;
    const start = pt(s.outing.at), end = pt(s.outing.to_point ?? s.outing.at);
    const delta = { e: end.e - start.e, n: end.n - start.n };
    const offset = s.leg ? { e: 0, n: 0 } : delta;
    const targets = s.bases.map(b => ({ e: b.e + offset.e, n: b.n + offset.n }));
    if (dist(start, end) < .2 || !targets.every((to, i) => clear(s.members[i].actor, to))) {
      s.nextMove = clock + 4; return;
    }
    s.moving = true; s.arrived = 0;
    for (const [i, m] of s.members.entries()) {
      talk(m.actor, false);
      go(m, targets[i], bearing(targets[i].e - m.actor.e, targets[i].n - m.actor.n), () => {
        if (m.social !== s) return;
        if (++s.arrived === s.members.length) { s.moving = false; s.leg = !s.leg; s.nextMove = clock + 3; }
      }, { speed: TOGETHER_M_S, direct: true });
    }
  }

  /**
   * T-3573: a child and a grown-up of the household on a walk together (an outing's `via`
   * route), side by side as they came together, a point at a time at the child's pace, there
   * and back, until the walk's time is over (more while followed).
   */
  function stepWalkTogether(s) {
    if (s.moving || clock < (s.nextMove ?? 0)) return;
    const route = [pt(s.outing.at), ...(s.outing.via ?? []).map(pt), pt(s.outing.to_point ?? s.outing.at)];
    if (!s.side) {
      const [a, b] = s.members.map((m) => m.actor);
      const d = Math.max(0.1, dist(a, b)), k = Math.min(1, 1.1 / d);
      s.side = { e: (b.e - a.e) * k, n: (b.n - a.n) * k };
    }
    const w = s.walk;
    if (w.k >= route.length - 1) w.dir = -1; else if (w.k <= 0) w.dir = 1;
    const next = w.k + w.dir, to = route[next];
    // T-4322 (H37): with `groupPace`, the second walks beside the first, square to each leg, on the
    // side they stood when they set off (the side kept as a fixed offset had them in single file
    // on a leg along it); and the two keep one pace (paceTogether).
    let side = s.side;
    if (groupPace) {
      const de = to.e - route[w.k].e, dn = to.n - route[w.k].n, L = Math.hypot(de, dn);
      if (L > 0.05) {
        if (!s.beside) {
          const [a, b] = s.members.map((m) => m.actor);
          s.beside = { sign: de * (b.n - a.n) - dn * (b.e - a.e) >= 0 ? 1 : -1, m: Math.min(1.1, Math.max(0.7, dist(a, b))) };
        }
        side = { e: (-dn / L) * s.beside.sign * s.beside.m, n: (de / L) * s.beside.sign * s.beside.m };
      }
    }
    const targets = s.members.map((m, i) => {
      const off = i ? { e: to.e + side.e, n: to.n + side.n } : to;
      return i && !clear(to, off) ? to : off;
    });
    const heading = bearing(to.e - route[w.k].e, to.n - route[w.k].n);
    s.moving = true; s.arrived = 0;
    for (const [i, m] of s.members.entries()) {
      talk(m.actor, false);
      go(m, targets[i], heading, () => {
        if (m.social !== s) return;
        if (++s.arrived === s.members.length) {
          w.k = next; s.moving = false;
          s.nextMove = clock + (next === 0 || next === route.length - 1 ? between(m, WALK.pause_s) : 0.2);
        }
      }, { speed: TOGETHER_M_S });
      if (groupPace && i && side !== s.side) stepBeside(m.actor, route[w.k], to, side, targets[i]);
    }
  }

  /** T-4322 (H37): the second of two walking together, off to one side of the leg's line, steps
   *  out to their place beside the first in the first stride or two of the leg (BESIDE_M), not by
   *  drifting across over the whole leg (walking close behind or into the first meanwhile). Only
   *  on a straight way (two points) whose step aside is clear. */
  function stepBeside(a, from, to, side, target) {
    const path = a.path;
    if (!path || path.arrived || path.leg !== 0 || (path.t ?? 0) > 0.01 || path.pts.length !== 2) return;
    const de = to.e - from.e, dn = to.n - from.n, L = Math.hypot(de, dn);
    if (L < 3 * BESIDE_M) return;
    const u = { e: de / L, n: dn / L }, p0 = path.pts[0];
    const along = (p0.e - from.e) * u.e + (p0.n - from.n) * u.n;
    const lineE = from.e + side.e, lineN = from.n + side.n;
    const off = Math.abs((p0.e - lineE) * -u.n + (p0.n - lineN) * u.e);
    if (off < 0.3 || along + BESIDE_M > L - BESIDE_M) return;
    const mid = { e: lineE + u.e * (along + BESIDE_M), n: lineN + u.n * (along + BESIDE_M) };
    if (!clear(p0, mid) || !clear(mid, target)) return;
    path.pts.splice(1, 0, { e: mid.e, n: mid.n, y: null });
  }

  /** T-3554: the two of a chat turned to face each other (a turn under way is left to finish;
   *  one already within FACE.slack_deg is left alone), and taking turns to talk. */
  function chatFacing(s) {
    for (const [i, m] of s.members.entries()) {
      const a = m.actor, other = s.members[1 - i].actor;
      if (a.path && !a.path.arrived) continue;
      const want = bearing(other.e - a.e, other.n - a.n);
      const off = Math.abs((((want - (a.heading ?? want)) % 360) + 540) % 360 - 180);
      if (off > FACE.slack_deg && !a.path) a.turnTo?.(want);
      // T-3812: while street talk voices this chat, its voice says who is talking.
      if (!s.voiced) {
        const elapsed = clock - (s.chatting ?? clock), turn = Math.floor(elapsed / 4);
        talk(a, turn % 2 === i);
        // A listener acknowledges the speaker just before taking a turn.
        // Recorded dialogue, hosted visits and supervised walks keep their cues.
        if (walkViews && !s.visitorRequested && !s.outing && !s.supervised && turn % 2 !== i
          && elapsed % 4 > 3.1 && clock >= (s.nextNod ?? 0) && off <= FACE.slack_deg
          && a.root?.visible && a.distance <= 22 && !walkViews.engaged(a) && !walkViews.engaged(other)) {
          s.nextNod = clock + noticeDelay(m) * 0.6;
          a.life?.nod?.();
        }
      }
      // (T-4322: a glance at the visitor who looked at them is let finish.)
      if (!(m.glanceUntil > clock)) look(a, other, 1);
    }
  }

  function stepSocials() {
    for (const s of [...socials]) {
      // T-4322 (H37): a chat parting goes on parting, one at a time; a hard end (below) ends it at once.
      const gone = s.date !== date() || s.members.some((m, i) => !s.left?.has(m) && (unavailable(m)
        || spanAt(dayOn(m.b, date(), keyOf(m)), hour()) !== s.originals[i]));
      if (gone) { endSocial(s); continue; }
      if (s.parting) { partSocial(s); continue; }
      if (s.walk && clock > s.walk.until && s.members.some((m) => followed(m.actor))) s.walk.until = clock + OUTING.followed_s;
      // T-4322 (H37): one of a plain chat looked at by the visitor keeps it going (attend's `look`).
      const timeUp = !(s.voiced && clock < s.voiced.until) && !(plainChat(s) && heldTalk(s)) && (s.inPlace || (s.walk ? clock > s.walk.until
        : clock - s.started > (s.outing ? 330 : 150) || (s.chatting !== null && clock - s.chatting >= (s.outing ? (s.visitorRequested ? 150 : 90) : 60))));
      if (timeUp) {
        // T-4322 (H37): two standing talking part one at a time, each turning away in their own moment.
        // (A chat the visitor asked for gives them back to the visitor's request at once, as before.)
        if (plainChat(s) && !s.visitorRequested && s.chatting !== null && togetherNow(s) && !s.members.some((m) => m.attending)) partSocial(s);
        else endSocial(s);
        continue;
      }
      if (s.members.some(m => m.attending && !m.attending.talk)) { for (const m of s.members) talk(m.actor, false); continue; }
      const together = togetherNow(s);
      if (s.outing && s.chatting !== null) {
        stepOuting(s);
        // T-3554 (owner, 2026-11-12: "have a conversation and not face each other"): between
        // the outing's legs they stand turned to each other and talk, not side by side.
        if (!s.moving && together) chatFacing(s);
        continue;
      }
      if (!together) {
        for (const m of s.members) talk(m.actor, false);
        // T-4322 (H37): one waiting turns to the other coming up, the last few metres.
        if (plainChat(s)) for (const [i, m] of s.members.entries()) {
          const a = m.actor, other = s.members[1 - i].actor;
          if (a.path || other.indoors || dist(a, other) > CHAT_MEET.meet_m) continue;
          const want = bearing(other.e - a.e, other.n - a.n);
          if (Math.abs((((want - (a.heading ?? want)) % 360) + 540) % 360 - 180) > FACE.slack_deg) a.turnTo?.(want);
        }
        continue;
      }
      if (s.chatting === null) s.chatting = clock;
      if (s.outing) { stepOuting(s); if (!s.moving) chatFacing(s); continue; }
      chatFacing(s);
      if (plainChat(s)) {
        for (const m of s.members) company(m.actor, true);
        if (!s.visitorRequested) meetGreetings(s);
      }
    }
  }
  /**
   * T-4322 (H37): two walking a leg together (stepOuting, stepWalkTogether) keep one pace
   * (group-pace.js, handed in by main.js as `groupPace`): each one's speed set from how far all of
   * them have still to go, so that one slowed for someone coming slows the other, one behind comes
   * level and nobody sets off before the other's way is found. Without it, each at their own.
   */
  function paceTogether(s, dt) {
    if (!groupPace || !s.moving) { s.paceWait = 0; return; }
    const rows = s.members.map((m) => {
      const path = m.actor.path;
      // One whose way is still being found has not set off; one with no way left is there.
      const going = !m.pendingHostMove;
      return { left: path && !path.arrived ? groupPace.pathLeft(path) : 0, k: m.actor.paceK ?? 1, going };
    });
    s.paceWait = rows.some((r) => !r.going) ? (s.paceWait ?? 0) + dt : 0;
    const speeds = groupPace.groupSpeeds(rows, s.pace ?? TOGETHER_M_S, s.paceWait);
    s.members.forEach((m, i) => {
      const path = m.actor.path;
      if (path && !path.arrived) path.speed = groupPace.pathSpeedFor(speeds[i], m.actor.paceK ?? 1);
    });
  }
  /** The building of today's day whose door is nearest the span's place, within BREAK.reach_m. */
  function homeOf(p, span) {
    const day = dayOn(p.b, date(), keyOf(p));
    const at = pt(span.at);
    let best = null;
    for (const where of new Set((day?.spans ?? []).filter((s) => s.indoors && !s.away && s.where).map((s) => s.where))) {
      const d = doorNear(where, at.e, at.n);
      const k = d ? dist(pt(d.step), at) : Infinity;
      if (k <= (p.child ? CHILD.reach_m : BREAK.reach_m) && (!best || k < best.k)) best = { k, where };
    }
    return best?.where ?? null;
  }
  /** T-3520: a child's play by its own door: out from the step a little way and back. */
  function byTheDoor(p, where, span) {
    const d = homeDoor(p, where, pt(span.at).e, pt(span.at).n);
    if (!d) return null;
    const r = seededRandom(`door-play:${keyOf(p)}:${where}`);
    const s = pt(d.step), out = (Number(d.outward_deg) || 0) + (r() - 0.5) * 70;
    const far = lerp(CHILD.door_m, r()), near0 = Math.min(far - 0.8, 1.1);
    const at = (m, deg) => ({ e: s.e + Math.sin(deg * Math.PI / 180) * m, n: s.n + Math.cos(deg * Math.PI / 180) * m });
    const a = at(near0, out), b = at(far, out + (r() - 0.5) * 60);
    if (!clear(s, a) || !clear(a, b)) return null;
    return { ...span, activity: 'walk', at: local(a, (out + 180) % 360), to_point: local(b), via: [], once: false, round: undefined,
      doing: 'playing by the door' };
  }
  /** The knots' gatherings, worked out once a frame: { on, cycle, joined: Set of people }. */
  const gathers = new Map();
  let frame = 0;
  let byKnot = new Map();
  function gathering(knot) {
    let g = gathers.get(knot);
    const members = byKnot.get(knot) ?? [];
    // (Made again once its people are known: before the first frame it has none.)
    if (!g || (g.kids === null && members.length)) {
      const r = seededRandom(`gather:${knot}`);
      // T-3520: children at play together only now and then.
      const kids = members.length ? members.every((q) => q.child) : null;
      const every = lerp(kids ? CHILD.play_every_s : GATHER.every_s, r());
      g = { every, off: r() * every, cycle: null, on: false, joined: new Set(), order: new Map(), frame: -1, kids };
      gathers.set(knot, g);
    }
    if (g.frame === frame) return g;
    g.frame = frame;
    const t = clock + g.off, c = Math.floor(t / g.every);
    if (c !== g.cycle) { g.cycle = c; g.joined.clear(); g.order.clear(); g.len = lerp(g.kids ? CHILD.play_for_s : GATHER.for_s, seededRandom(`gather:${knot}:${c}`)()); }
    g.on = t - c * g.every < g.len;
    if (!g.on) { g.joined.clear(); return g; }
    const here = (byKnot.get(knot) ?? []).filter((q) => !q.called && !q.absent && !q.hosted && !held(q.actor) && !humans.isHeld?.(q.actor) && q.phase !== 'in');
    for (const q of [...g.joined]) if (!here.includes(q)) g.joined.delete(q);
    const order = (q) => {
      if (!g.order.has(q)) g.order.set(q, seededRandom(`join:${knot}:${c}:${keyOf(q)}`)());
      return g.order.get(q);
    };
    for (const q of here) if (order(q) < GATHER.join_p) g.joined.add(q);
    if (g.joined.size < 2) for (const q of [...here].sort((x, y) => order(x) - order(y))) { if (g.joined.size >= 2) break; g.joined.add(q); }
    if (g.joined.size < 2) g.joined.clear();
    return g;
  }
  /** Whether it is a while indoors for `p` now (their own beat). */
  function breakOn(p) {
    const B = p.child ? CHILD : BREAK;   // T-3520: a child is in more than out
    if (!p.brk) {
      const r = seededRandom(`break:${keyOf(p)}`);
      const every = lerp(B.every_s, r());
      p.brk = { every, off: r() * every };
    }
    const t = clock + p.brk.off, c = Math.floor(t / p.brk.every);
    const r = seededRandom(`break:${keyOf(p)}:${c}`);
    return r() < B.p && t - c * p.brk.every < lerp(B.for_s, r());
  }
  /** What the round has `p` at now: 'talk', 'in' (a break) or 'own'. */
  function want(p) {
    const r = p.round;
    if (r.knot && gathering(r.knot).joined.has(p)) return 'talk';
    // T-3520: one out of sight goes in on their beat too (else everyone the visitor comes upon
    // is out of doors, the children of a whole yard among them); one far off but in sight keeps
    // to what they are at (stepRound).
    if (!p.override?.until && r.home && breakOn(p) && (p.phase === 'in' || near(p.actor.e, p.actor.n) || !p.actor.root?.visible)) return 'in';
    return 'own';
  }
  function phaseTo(p, phase) {
    const a = p.actor, r = p.round;
    p.phase = phase; p.job = null;
    p.token = (p.token ?? 0) + 1;
    talk(a, false);
    if (phase === 'in') { p.cur = null; goIn(p, r.home); return; }
    const span = phase === 'talk' ? r.talk : r.own;
    p.cur = span;
    if (a.indoors) { comeOut(p, span); return; }
    p.inside = null;
    p.mode = 'going_out';
    go(p, pt(span.at), span.at.heading_deg, () => { p.mode = 'out'; startActivity(p, span); });
  }
  function stepRound(p) {
    const w = want(p);
    // Seen from beyond NEAR_M, a figure keeps to what it is at (no jump in plain view).
    if (w !== p.phase && (near(p.actor.e, p.actor.n) || !p.actor.root?.visible)) phaseTo(p, w);
    else if (p.mode === 'out') stepJob(p);
  }

  /** Talks: everyone out whose span names the same knot, arrived, talks together. */
  function stepTalks(dt) {
    const groups = new Map();
    for (const p of people) {
      const s = p.round ? p.cur : (p.play ?? p.span);
      if (p.social || held(p.actor) || humans.isHeld?.(p.actor) || p.mode !== 'out' || p.called || p.hosted || !s || s.activity !== 'talk' || !s.knot) continue;
      if (!groups.has(s.knot)) groups.set(s.knot, []);
      groups.get(s.knot).push(p);
    }
    if (streetKnots) streetLeave(groups);
    // T-4322 (H37): those talking together are in company (no hand to the hat for a visitor meanwhile).
    for (const here of groups.values()) if (here.length > 1) for (const m of here) company(m.actor, true);
    for (const [id, g] of talks) if (!groups.has(id)) {
      if (g.speaker) talk(g.speaker.actor, false);
      for (const sid of g.talk?.talking() ?? []) { const m = g.by.get(sid); if (m) talk(m.actor, false); }
      talks.delete(id);
    }
    if (groupTalk) { stepGroupTalks(dt, groups); return; }
    for (const [id, here] of groups) {
      if (!talks.has(id)) talks.set(id, { rand: seededRandom(`talk:${id}`), speaker: null, t: 0.5 });
      const g = talks.get(id);
      g.t -= dt;
      if (g.speaker && !here.includes(g.speaker)) { talk(g.speaker.actor, false); g.speaker = null; g.t = 0; }
      if (g.t > 0) continue;
      if (g.speaker) talk(g.speaker.actor, false);
      if (here.length < 2) { g.speaker = null; g.t = 1; continue; }
      const others = here.filter((m) => m !== g.speaker);
      const next = others[Math.floor(g.rand() * others.length)];
      const span = TALK.speak_s[0] + (TALK.speak_s[1] - TALK.speak_s[0]) * g.rand();
      g.speaker = next; g.t = span;
      talk(next.actor, true);
      const listeners = here.filter((m) => m !== next);
      look(next.actor, listeners[Math.floor(g.rand() * listeners.length)].actor, span);
      for (const m of listeners) {
        look(m.actor, next.actor, span + 0.4);
        if (g.rand() < TALK.nod_p) m.actor.life?.nod?.();
      }
    }
  }
  /** T-4322 (H37): a street knot (streetKnotOf) thins and breaks up: each of its people goes back
   *  in after their own stay (stay_s, from when they came to it), and one left alone in it, with
   *  none of the others there or on their way, after alone_s. */
  function streetLeave(groups) {
    const mates = new Map();
    for (const p of people) {
      const s = p.play;
      if (!s?.street || p.social || p.called || p.hosted || p.actor.indoors || (p.mode !== 'out' && p.mode !== 'going_out')) continue;
      mates.set(s.knot, (mates.get(s.knot) ?? 0) + 1);
    }
    for (const [id, here] of groups) {
      for (const p of [...here]) {
        const s = p.play;
        if (!s?.street || s.knot !== id) continue;
        if (p.streetAt?.knot !== id) p.streetAt = { knot: id, t: clock, alone: null, left: false };
        const st = p.streetAt;
        if (st.left) continue;
        const alone = (mates.get(id) ?? 0) < 2;
        if (!alone) st.alone = null; else st.alone ??= clock;
        if (clock - st.t < s.street.stay_s && !(alone && clock - st.alone >= s.street.alone_s)) continue;
        st.left = true;
        here.splice(here.indexOf(p), 1);
        mates.set(id, (mates.get(id) ?? 1) - 1);
        talk(p.actor, false);
        restAfterTalk(p);
      }
      if (!here.length) groups.delete(id);
    }
  }
  /** T-4322 (H37): a talk played by group-talk.js (main.js passes its createGroupTalk as
   *  `groupTalk`): an addressee for each turn, pauses and the odd cut-in between turns, listeners
   *  turning each in their own time and glancing away, nods one at a time, a large company split
   *  into conversations of two to four neighbours. Without it, the talk above. */
  function stepGroupTalks(dt, groups) {
    for (const [id, here] of groups) {
      if (!talks.has(id)) talks.set(id, { talk: groupTalk(`talk:${id}`), set: '', order: [], by: new Map(), speaker: null });
      const g = talks.get(id);
      const set = here.map((m) => String(m.id)).sort().join('|');
      if (set !== g.set) {
        // Ring order (the bearing of each from the company's middle), so that a conversation is
        // of neighbours. Taken when the company changes, not every frame.
        const ce = here.reduce((s, m) => s + m.actor.e, 0) / here.length, cn = here.reduce((s, m) => s + m.actor.n, 0) / here.length;
        const ring = here.map((m) => ({ m, b: Math.atan2(m.actor.e - ce, m.actor.n - cn) })).sort((x, y) => x.b - y.b || String(x.m.id).localeCompare(String(y.m.id)));
        for (const sid of g.talk.talking()) if (!here.some((m) => String(m.id) === sid)) { const gone = g.by.get(sid); if (gone) talk(gone.actor, false); }
        g.set = set; g.order = ring.map((r) => String(r.m.id)); g.by = new Map(here.map((m) => [String(m.id), m]));
      }
      g.talk.update(dt, g.order, (kind, who, a, b) => {
        const m = g.by.get(who);
        if (!m) return;
        if (kind === 'talk') talk(m.actor, a);
        else if (kind === 'nod') m.actor.life?.nod?.();
        else if (kind === 'look') {
          const at = a === null ? null : g.by.get(a);
          if (at) look(m.actor, at.actor, b); else if (a === null) m.actor.life?.attend?.(null);
        }
      });
    }
  }

  // ── Asked for at a door ─────────────────────────────────────────────────────────────
  /** Who is in `structure` now and can be asked for: present, in, not already called out. */
  // The 1904 household remains callable even during an off-scene errand or office period.
  function recallHome(p) {
    if (p.actor.instance?.scene !== '1904' || !p.span?.away) return null;
    return (dayOn(p.b, date(), keyOf(p))?.spans ?? []).find((s) => s.indoors && s.where)?.where ?? null;
  }
  function within(structure) {
    return people.filter((p) => !p.absent && !p.social && !p.called && !p.hosted && !held(p.actor) && !humans.isHeld?.(p.actor) && p.actor.indoors
      && (p.soldier ? p.b.quarters === structure : p.mode === 'in' && (p.inside ?? recallHome(p)) === structure))
      .sort((x, y) => (x.b.ask_order ?? 50) - (y.b.ask_order ?? 50) || nameOf(x).localeCompare(nameOf(y)));
  }
  const nameOf = (p) => p.entry?.name ?? p.actor.person?.name ?? p.actor.identity?.person?.name ?? p.actor.instance?.display_name ?? p.actor.personId ?? p.actor.id;

  function callOut(p, door) {
    if (p.entry?.supervised) {
      p.autonomousUntil = null;
      const span = { indoors: false, at: { ...door.step, heading_deg: door.outward_deg }, activity: 'greet', doing: 'at the door with a household adult' };
      const result = startSocial(p, span, true);
      if (!result.ok) restAfterTalk(p, true);
      return result;
    }
    p.autonomousUntil = null;
    p.override = null;
    p.called = { door, since: clock, off: 0, visitorRequested: true };
    p.job = null;
    p.token = (p.token ?? 0) + 1;
    p.mode = 'called';
    // Out of the door (down its stair, T-3524), then up to the visitor.
    exitBy(p, door, (from) => meet(p, from));
    return { ok: true };
  }
  function meet(p, step) {
    const a = p.actor;
    const v = visitor();
    if (!v) return;
    const d = dist(step, v);
    const go_m = Math.max(0, Math.min(COME_M, d - MEET_M));
    const to = d > 1e-6 ? { e: step.e + (v.e - step.e) * go_m / d, n: step.n + (v.n - step.n) * go_m / d } : step;
    const face = bearing(v.e - to.e, v.n - to.n);
    const greet = () => {
      const w = visitor();
      if (w) a.turnTo?.(bearing(w.e - a.e, w.n - a.n));
      const e = eye();
      if (e) a.life?.attend?.(e, 6);
      a.actions?.greet?.();
    };
    if (go_m < 0.2) { a.heading = face; a.place?.(); greet(); return; }
    const t = p.token;
    if (!a.walkPath?.([step, to], { endHeading: face, onArrive: () => { if (p.token === t) greet(); } })) greet();
  }

  function stepCalled(p, dt) {
    const c = p.called;
    if (p.passing) return;       // on the stair to the door: they finish it first
    const v = visitor();
    const off = !v || Math.hypot(v.e - p.actor.e, v.n - p.actor.n) > STAY_M;
    c.off = off ? c.off + dt : 0;
    if (clock - c.since < STAY_S && c.off < LEAVE_S) return;
    // Let go: back in by the door they came out of, or on to the hour's place.
    p.called = null;
    if (c.visitorRequested) p.visitorReturn = true; // retain the visitor's return leg until arrival
    if (p.soldier || p.entry) {
      const back = c.door;
      p.inside = p.entry ? back.structure : p.b.quarters;
      p.mode = 'going_in';
      const inAgain = () => { p.actor.setIndoors?.(true); p.mode = 'in'; p.visitorReturn = false; if (!p.hosted) p.safeHostTravel = false; if (p.entry) retire(p); };
      enterBy(p, back, inAgain);
      return;
    }
    p.inside = c.door.structure;
    p.span = null;
  }

  /** A door's way up its stoop (derive_doors_scene.py stoop_way, in the house's plan) in local
   *  E/N, the walker's clockwise compass turn of the house's placement; [] for a door without one. */
  function wayToDoor(rec, door) {
    const pl = rec?.placement, way = door?.plan?.way;
    if (!pl || !Array.isArray(way)) return [];
    const th = (pl.rotation_deg ?? 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
    return way.map(([u, v]) => [pl.local_e + u * c + v * s, pl.local_n - u * s + v * c]);
  }

  function makeDoors() {
    if (!interactions) return;
    const wanted = new Set();
    for (const p of people) {
      if (p.b.quarters) wanted.add(p.b.quarters);
      if (p.b.shelter) wanted.add(p.b.shelter);
      for (const v of p.b.day ?? []) for (const s of v.spans ?? []) if (s.indoors && s.where) wanted.add(s.where);
    }
    if (spawn) for (const x of [...insideOnly, ...householdCare]) { wanted.add(x.home); if (x.work) wanted.add(x.work); }
    for (const structure of wanted) {
      const rec = byStructure.get(structure);
      if (!rec) { problems.push(`human-days: no door is known for ${structure}; who is in it cannot be asked for`); continue; }
      const label = shortName(rec.name) || structure;
      for (const door of rec.doors) {
        let page = 0;
        const d = { ...door, structure };
        const thing = {
          id: `door:${door.id}`, kind: 'door', name: `${label}, door`, structure, door: d,
          states: ['shut'], state: 'shut',
          get at() { return humans.shown === false ? null : [door.step.local_e, door.step.local_n]; },
          // The owner, 2026-11-14: "walk ups stairs to the door outside a house to interact and see
          // who is home": a door up a stoop is knocked at from its treads and landing as well as
          // from the foot of its steps.
          spots: wayToDoor(rec, door),
          reach: DOOR_REACH_M,
          actions: {
            get shut() {
              const inside = [...within(structure).map((p) => ({ p, name: nameOf(p), order: p.b.ask_order ?? 50 })),
                ...(spawn ? ghostsAt(structure, door.id) : []).map((x) => ({ entry: x, name: x.name ?? x.person, order: x.ask_order ?? 50 }))]
                .sort((x, y) => x.order - y.order || x.name.localeCompare(y.name));
              if (!inside.length) {
                return [{ id: 'knock', label: 'Knock', said: 'No one comes to the door', steps: [{ label: 'Knocking', seconds: ANSWER_S }] }];
              }
              const pages = Math.ceil(inside.length / ASK_PAGE);
              page %= pages;
              const shown = inside.slice(page * ASK_PAGE, page * ASK_PAGE + ASK_PAGE);
              const asks = shown.map(({ p, entry, name }) => {
                let answer = `${name} comes to the door`;
                return (p ? {
                id: `ask:${p.actor.personId ?? p.id}`, label: `Ask for ${name}`, said: () => answer,
                refuse: () => (p.social || p.called || !p.actor.indoors || p.hosted || held(p.actor) || humans.isHeld?.(p.actor) ? `${name} is not available` : null),
                steps: [{ label: 'Knocking', seconds: ANSWER_S, run: (t) => { if (t >= 1) { const result = callOut(p, d); if (!result.ok) answer = result.why; } } }],
              } : entry.care_only ? {
                id: `ask:${entry.person}`, label: `Ask after ${name}`, said: () => careStatus(entry.person)?.text ?? '',
                steps: [{ label: 'Knocking', seconds: ANSWER_S, run: t => { if (t >= 1) openResident(entry.person); } }],
              } : {
                id: `ask:${entry.person}`, label: `Ask for ${name}`, said: () => answer,
                refuse: () => (spawned.some((q) => q.entry === entry) ? `${name} is not in` : null),
                steps: [{ label: 'Knocking', seconds: ANSWER_S, run: (t) => { if (t >= 1) { const q = summon(entry, d); const result = q ? callOut(q, d) : { ok: false, why: `${name} could not come out` }; if (!result.ok) answer = result.why; } } }],
              }); });
              if (pages > 1) asks.push({ id: 'others', label: 'Others inside…', said: '', steps: [{ label: '', seconds: 0, run: (t) => { if (t === 0) page += 1; } }] });
              return asks;
            },
          },
        };
        interactions.add(thing);
        doorThings.push(thing);
      }
    }
  }

  // T-3540: generic 1812 people use their day engine's doors and ownership.
  // Registration follows the roster, including a lodge resident materialized later.
  function registerPerson(p) {
    // T-3556: and 1835's drawn townspeople (Peck, Bardwell, Mary Flynn, Mahoney), as anyone of the town.
    if (!interactions || (!p.entry && !['1812', '1835'].includes(String(p.actor.instance?.scene))) || interactions.get?.(`person:${p.id}`)) return;
    const a = p.actor;
    interactions.add({
      id: `person:${p.id}`, kind: 'person', personId: a.personId, actor: a, name: nameOf(p),
      states: ['out', 'home'], get state() { return a.indoors ? 'home' : 'out'; }, set state(_) {},
      get at() { return a.indoors || unavailable(p) || humans.shown === false ? null : [a.e, a.n]; }, reach: 2.5,
      actions: { get out() { return [
        { id: 'greet', label: 'Greet', icon: '👋', said: '', steps: [{ seconds: 1.4, label: 'Greeting', run(t) {
          if (t === 0) { api.pause(p.id); const v = visitor(); if (v) a.turnTo?.(bearing(v.e - a.e, v.n - a.n)); a.actions?.greet?.(); }
          if (t >= 1) openCard(a);
        } }] },
        // T-3553 (Kevin 2026-12-11: a newsboy offered "Prepare food" and "Outdoor tasks" twice each):
        // each named by the work it is, and one offer of each name (offersOf).
        ...offersOf(api.outdoorActivities(p.id), (activity) => taskOf(p, activity.span, activity.span.activity ?? 'stand'), hour())
          .map(({ activity, offer }) => ({ id: `activity:${activity.id}`, ...offer, said: '', steps: [],
            refuse() { const r = api.request(p.id, activity.id); return r.ok ? null : r.why; } })),
        { id: 'go_inside', label: 'Go inside', detail: 'Enter the nearest available building', said: '', steps: [],
          refuse() { const r = api.request(p.id, null, { inside: 'nearest' }); return r.ok ? null : r.why; } },
        ...(api.residence(p.id) ? [{ id: 'go_home', label: 'Go home', detail: 'Return to their residence', said: '', steps: [],
          refuse() { const r = api.request(p.id, null, { inside: 'home' }); return r.ok ? null : r.why; } }] : []),
        // T-3556: someone of the 1835 town with a place of business of their own goes in at its door.
        ...(p.entry?.work ? [{ id: 'go_work', label: 'Go to work', detail: 'Into their place of business', said: '', steps: [],
          refuse() { const r = api.request(p.id, null, { inside: 'work' }); return r.ok ? null : r.why; } }] : []),
      ]; }, home: [] },
    });
  }

  // Logical days are cheap; only a few additional nearby figures need meshes.
  // After a short outing they return through their own door, then another resident
  // can take a turn. A caller can still ask for any person behind that door.
  const rested = new Map();
  let residentsAt = 0;
  function stepResidents() {
    // T-3553: a jaunt holding the town keeps those about a stop's stand (`crowdArea`), and they
    // step out only while the visitor is there.
    const about = humans.crowdKept != null ? (humans.crowdArea ?? null) : null;
    if (humans.shown === false || (humans.crowdKept != null && !about) || !visitor()) return;
    // T-3553: a plain stop's town is open (`about.open`): its people live on about the visitor
    // wherever they walk; only the call out of doors is the stand's.
    const atStand = !about || dist(visitor(), about) <= about.r;
    if (about && !atStand && !about.open) return;
    if (about && atStand) stepLocals(about);
    if (!spawn || clock < residentsAt) return;
    residentsAt = clock + 5;
    for (const p of spawned) {
      if (p.autonomousUntil && clock >= p.autonomousUntil && !p.called && !p.social && !p.hosted && !p.override && !p.attending) restAfterTalk(p);
      // Out beyond the stop's neighbourhood (where the jaunt holds them), they go home.
      else if (about && !about.open && !p.actor.indoors && !p.hosted && !p.social && !p.called && dist(p.actor, about) > about.r) restAfterTalk(p);
    }
    const residents = spawned.filter((p) => !p.fromCrowd).length;
    if (residents >= residentsNear) return;
    const v = visitor();
    const candidates = insideOnly.filter(entry => {
      if (entry.supervised && residents > residentsNear - 2) return false; // reserve a place for the caregiver
      // A templated town (T-3556) is thousands strong: only those whose places are within reach
      // have their day read at all.
      if (entry.points && !Object.values(entry.points).some((q) => Math.hypot(q[0] - v.e, q[1] - v.n) < 50)) return false;
      if (!entry.day || !onDate(date(), entry.presence) || spawned.some(p => p.entry === entry || p.entry.door === entry.door)) return false;
      const span = spanAt(dayOn(entry, date(), entry.person), hour());
      const last = rested.get(entry.person);
      if (!span || span.indoors || span.away || !span.at || (last?.date === date() && last.span === span)) return false;
      // T-3553: one the crowd draws out here already is the crowd's: it builds them where it
      // draws them as the visitor comes up (`materialize`), never a second of them from the door.
      // T-3553: a coachman on his box is absent from the crowd but still
      // belongs to the coach. Leave this outing slot for another resident.
      if (humans.transferred?.(entry.person) || drawnAt?.(entry.person)) return false;
      return dist(pt(span.at), v) < 45 && (!about || about.open || dist(pt(span.at), about) <= about.r);
    });
    // Stable per-person staggering, rotating among everyone eligible this hour.
    // T-3555: someone the crowd already draws out here (crowd.js `prefer`) first, so the
    // figure built is the one the visitor was walking toward; then the seeded rotation.
    const first = (x) => (prefer ? Number(prefer(x.person)) || 0 : 0);
    candidates.sort((a, b) => first(b) - first(a) || seededRandom(`resident:${date()}:${a.person}`)() - seededRandom(`resident:${date()}:${b.person}`)());
    for (const entry of candidates) {
      // Out of their place of business when the hour has them out before it, else their home.
      const span = spanAt(dayOn(entry, date(), entry.person), hour());
      const from = entry.work && entry.points?.work && Math.hypot(span.at.local_e - entry.points.work[0], span.at.local_n - entry.points.work[1]) < 0.01 ? entry.work : entry.home;
      const here = doorThings.filter(t => t.structure === from);
      const door = here.find(t => t.door.id === doorOf(entry, here));
      if (!door) continue;
      const p = summon(entry, door.door);
      if (p) { p.autonomousUntil = clock + 120; enter(p, spanAt(dayOn(p.b, date(), keyOf(p)), hour())); }
      break; // at most one figure built per five seconds
    }
  }

  // ── T-3553: a jaunt stop's neighbourhood is never empty ───────────────────────────
  let localsAt = 0;
  /** How many of the town are out, drawn and kept, within `about`'s reach. */
  function outAbout(about) {
    let n = 0;
    for (const a of humans.actors ?? []) {
      if (a.disposed || a.indoors || humans.isHeld?.(a) || held(a) || a.jauntStage) continue;
      if (dist(a, about) <= about.r) n++;
    }
    // T-3553: and those the crowd draws out about it (their hour has them out of doors): a
    // stand with the town about it calls nobody out of a door.
    if (drawnAt) n += api.outdoors(about, about.r, 12).filter((o) => drawnAt(o.person)).length;
    return n;
  }
  /** Someone at home near the stand (the stop's own building first): an adult, free, in town. */
  function localAtHome(about) {
    const near = new Map();
    for (const t of doorThings) {
      const d = dist(pt(t.door.step), about);
      if (d > JAUNT_LOCALS.door_m) continue;
      const was = near.get(t.structure);
      if (was == null || d < was) near.set(t.structure, d);
    }
    const order = [...near.keys()].sort((a, b) => Number(b === about.structure) - Number(a === about.structure) || near.get(a) - near.get(b));
    for (const structure of order) {
      const ids = [
        ...people.filter((p) => p.actor.indoors && !CHILD_RE.test(p.actor.instance?.appearance?.asset_id ?? '')
          && (p.inside === structure || home(p) === structure)).map(keyOf),
        ...insideOnly.filter((x) => !x.care_only && !x.supervised && !CHILD_RE.test(x.asset_id ?? '') && placeNow(x) === structure
          && !crowdOut(x) && !spawned.some((q) => q.entry === x)).map((x) => x.person),
      ];
      ids.sort((a, b) => seededRandom(`local:${date()}:${a}`)() - seededRandom(`local:${date()}:${b}`)());
      for (const id of ids) if (!localsTried.has(`${date()}:${id}`) && atHomeOf(id).ok) return { id, structure };
    }
    return null;
  }
  /** Out for a while: work about their own door by its step (clear of its stair) when it is
   *  near the stand, else an errand up the street toward it and back. */
  function aboutTheDoor(structure, about) {
    const doors = doorsOf(structure);
    const door = doors.filter((d) => !/:back$/.test(d.id)).sort((a, b) => dist(pt(a.step), about) - dist(pt(b.step), about))[0] ?? doors[0];
    if (!door?.step) return null;
    const step = pt(door.step), away = dist(step, about);
    const out = Number.isFinite(door.outward_deg) ? door.outward_deg : bearing(about.e - step.e, about.n - step.n);
    const rad = (out * Math.PI) / 180;
    // Out from the door until clear of its stoop (nobody stands on a stair), else the nearest clear.
    const outBy = (d) => ({ e: step.e + Math.sin(rad) * d, n: step.n + Math.cos(rad) * d });
    let at = outBy(2.2);
    for (let d = 2.2; d <= 9; d += 0.5) { const q = outBy(d); if (!standClear || !standClear(q)) { at = q; break; } }
    const clearAt = standClear?.(at);
    if (clearAt && Number.isFinite(clearAt.e)) at = clearAt;
    if (away <= JAUNT_LOCALS.by_door_m) {
      return { from: 0, to: 24, indoors: false, activity: 'work', doing: 'busy about the door', local: true,
        at: { local_e: at.e, local_n: at.n, heading_deg: out } };
    }
    const k = JAUNT_LOCALS.errand_m / away;
    let to = { e: about.e + (step.e - about.e) * k, n: about.n + (step.n - about.n) * k };
    const clearTo = standClear?.(to);
    if (clearTo && Number.isFinite(clearTo.e)) to = clearTo;
    return { from: 0, to: 24, indoors: false, activity: 'walk', doing: 'on an errand along the street', local: true,
      at: { local_e: at.e, local_n: at.n, heading_deg: bearing(to.e - at.e, to.n - at.n) }, via: [], to_point: { local_e: to.e, local_n: to.n }, once: false };
  }
  // What the last call for a quiet stop found (for the harness): { out, id, why }.
  let localsLast = null;
  const localsTried = new Set();
  const localsComing = new Map(); // person id -> clock when called out
  function stepLocals(about) {
    if (clock < localsAt) return;
    localsAt = clock + JAUNT_LOCALS.every_s;
    const min = humans.tier === 'light' ? JAUNT_LOCALS.min_light : JAUNT_LOCALS.min_full;
    for (const [id, at] of localsComing) {
      const a = byId(id)?.actor;
      if (clock - at > JAUNT_LOCALS.coming_s || !a || a.disposed || !a.indoors) localsComing.delete(id);
    }
    const out = outAbout(about) + localsComing.size;
    if (out >= min) { localsLast = { out }; return; }
    const pick = localAtHome(about);
    if (!pick) { localsLast = { out, why: 'nobody at home near' }; return; }
    localsTried.add(`${date()}:${pick.id}`); // one who cannot come out is not asked again on this date
    const span = aboutTheDoor(pick.structure, about);
    const r = span ? stepOut(pick.id, span, JAUNT_LOCALS.out_s) : { ok: false, why: 'no door' };
    if (r?.ok) localsComing.set(pick.id, clock);
    localsLast = { out, id: pick.id, ok: !!r?.ok, why: r?.why ?? null };
  }

  function careStatus(id) {
    const entry = householdCare.find(x => x.person === id);
    if (!entry || !onDate(date(), entry.presence)) return null;
    const doing = spanAt(dayOn(entry, date(), id), hour())?.doing ?? 'in household care';
    const names = entry.caregivers.map(id => insideOnly.find(x => x.person === id)?.name
      ?? people.find(p => keyOf(p) === id)?.actor.person?.name).filter(Boolean);
    return { person: id, doing, caregivers: entry.caregivers, names, home: entry.home,
      text: `${entry.name} is ${doing}. In this reconstruction, care is shared by adults of the household${names.length ? `, including ${names.slice(0, 2).join(' and ')}` : ''}.` };
  }

  // ── T-3573: someone at home steps out ─────────────────────────────────────────────
  /** Who `id` is (a figure's person or instance id, or an inside-only resident's person id). */
  const byId = (id) => people.find((q) => q.id === id || q.actor.personId === id) ?? null;
  /**
   * Whether `id` is in town and at home now, so that Find and Follow can bring them out:
   * { ok, p?, entry?, structure, name } or { ok: false, why, out? } (`out`: they are out now).
   */
  function atHomeOf(id) {
    if (!id || humans.shown === false) return { ok: false, why: 'People are hidden' };
    const kept = (key, at = null) => allows(key, at);
    const p = byId(id);
    if (p) {
      const a = p.actor;
      if (a.disposed || p.absent || !onDate(date(), p.b.presence)) return { ok: false, why: 'not here on this date' };
      if (!a.indoors || p.mode === 'going_out') return { ok: false, why: 'out now', out: true };
      if (p.passing || p.social || p.called || p.hosted || p.attending || held(a) || humans.isHeld?.(a) || !kept(keyOf(p), { e: a.e, n: a.n })) return { ok: false, why: 'Not available just now' };
      const now = spanAt(dayOn(p.b, date(), keyOf(p)), hour());
      if (now?.away && !recallHome(p)) return { ok: false, why: 'not here on this date' };
      const structure = p.soldier ? p.b.quarters : (p.inside ?? recallHome(p) ?? home(p));
      if (!structure || !doorsOf(structure).length) return { ok: false, why: 'no door known' };
      return { ok: true, p, structure, name: nameOf(p) };
    }
    const entry = spawn ? insideOnly.find((x) => x.person === id) : null;
    if (!entry) return { ok: false, why: 'no such person' };
    if (!onDate(date(), entry.presence) || spanAt(dayOn(entry, date(), entry.person), hour())?.away) return { ok: false, why: 'not here on this date' };
    if (entry.care_only) return { ok: false, why: 'Carried, in the household\'s care' };
    const structure = placeNow(entry);
    const here = doorThings.filter((t) => t.structure === structure);
    const door = here.find((t) => t.door.id === doorOf(entry, here));
    if (!kept(entry.person, door?.door.step ?? null)) return { ok: false, why: 'Not available just now' };
    if (!door) return { ok: false, why: 'no door known' };
    return { ok: true, entry, door, structure, name: entry.name ?? entry.person };
  }
  /** Their own day's walk, when it is a real one (OUTING.own_min_m): a walk span, or null. */
  function ownWalkOf(p, entry) {
    const spans = p ? api.outdoorActivities(p.id).map((x) => x.span)
      : (dayOn(entry, date(), entry.person)?.spans ?? []).filter((s) => !s.indoors && !s.away && s.at);
    for (const s of spans) {
      if (s.activity !== 'walk' || !s.to_point) continue;
      const route = [pt(s.at), ...(s.via ?? []).map(pt), pt(s.to_point)];
      let length = 0;
      for (let i = 1; i < route.length; i++) length += dist(route[i], route[i - 1]);
      if (length >= OUTING.own_min_m) return { at: s.at, via: s.via ?? [], to_point: s.to_point, doing: s.doing ?? null };
    }
    return null;
  }
  /** Out on `span` now, for `seconds` (more while followed); { ok, why?, actor? }. */
  function stepOut(id, span, seconds) {
    const found = atHomeOf(id);
    if (!found.ok) return found.out ? { ok: true, already: true, actor: byId(id)?.actor ?? null } : found;
    let p = found.p;
    if (!p) {
      p = summon(found.entry, found.door.door);
      if (!p) return { ok: false, why: `${found.name} could not come out` };
    }
    p.attending = null; p.called = null; p.autonomousUntil = null;
    if (p.soldier) p.inside = p.b.quarters;   // out by his quarters' door
    if (p.child || p.entry?.supervised) {
      // A child comes out with a grown-up of the household, and they walk it together.
      const r = startSocial(p, span, true, { walk: { until: clock + seconds, k: 0, dir: 1 } });
      return r.ok ? { ok: true, actor: p.actor, with: p.social?.members.find((m) => m !== p)?.actor ?? null } : r;
    }
    const original = spanAt(dayOn(p.b, date(), keyOf(p)), hour());
    p.override = { span, original, date: date(), until: clock + seconds, visitorRequested: true, outing: true };
    enter(p, span);
    return { ok: true, actor: p.actor };
  }

  // ── T-3555: the crowd hands a person over as the visitor comes up to them ─────────────────
  /** How far from the visitor a handed-over figure is let go back to the crowd (m): past the
   *  figures' own drawing range, so the crowd's card takes them where humans.js stops drawing. */
  const HAND_BACK_M = 160;
  let handedBack = 0;
  const free = (p) => !p.called && !p.social && !p.hosted && !p.override && !p.attending && !p.passing
    && !held(p.actor) && !humans.isHeld?.(p.actor) && !followed(p.actor);
  const farFrom = (a) => { const v = visitor() ?? eyeAt(); return !!v && Math.hypot(a.e - v.e, a.n - v.n) > HAND_BACK_M; };
  const eyeAt = () => { const w = eye?.(); return w ? { e: w.x, n: -w.z } : null; };

  const api = {
    careStatus,
    /**
     * T-3555 (owner, 2026-11-17: "people in the distance … dissolve like ghosts and i cant get to
     * them"): build the figure of carded person `person`, out of doors now, where the crowd draws
     * them (`at`: {e, n, heading_deg}), on their day's span, so the visitor walking up to someone
     * in the distance reaches a real person: one they can greet, follow and ask. At most
     * `crowdNear` at once; past that, the one furthest off and free is let go first, and if none
     * is, nobody is built (the crowd keeps drawing that person). Returns their actor, or null.
     */
    materialize(person, at) {
      if (!spawn || !at || !Number.isFinite(at.e) || !Number.isFinite(at.n) || humans.shown === false) return null;
      // A jaunt holds the town as it is, but for the people it keeps (a stop's own, and at a
      // plain stop the town's people about its stand, T-3553): those are built as anywhere.
      if (!allows(person, at)) return null;
      const entry = insideOnly.find((x) => x.person === person);
      if (!entry?.asset_id || entry.care_only || spawned.some((p) => p.entry === entry) || humans.transferred?.(person)) return null;
      const today = date();
      if (!onDate(today, entry.presence)) return null;
      const span = spanAt(dayOn(entry, today, entry.person), hour());
      if (!span || span.indoors || span.away || !span.at) return null;
      const handed = spawned.filter((p) => p.fromCrowd);
      if (handed.length >= crowdNear) {
        const v = visitor() ?? eyeAt();
        const off = v ? handed.filter((p) => free(p)).sort((a, b) => dist(b.actor, v) - dist(a.actor, v))[0] : null;
        // T-3553 (owner, 2026-11-23: people "looked terrible relatively close up"): someone this
        // near is never left to the crowd's coarse body for want of a place; a few more are
        // built past the cap rather than that.
        const close = !!v && dist(at, v) < CROWD_CLOSE.m && handed.length < crowdNear + CROWD_CLOSE.extra;
        if (off && v && dist(off.actor, v) >= dist(at, v) + 10) { retire(off); handedBack++; }
        else if (!close) return null;
      }
      const heading = Number.isFinite(at.heading_deg) ? at.heading_deg : (span.at.heading_deg ?? 0);
      const p = summon(entry, { structure: null, id: null, leaf: { local_e: at.e, local_n: at.n }, outward_deg: heading });
      if (!p) return null;
      p.fromCrowd = true;
      p.inside = null;
      // Out where the crowd had them, and on with their hour from there.
      const here = { ...span, at: { ...span.at, local_e: at.e, local_n: at.n, heading_deg: heading }, crowdAt: true };
      if (walkViews && span.activity === 'walk' && !span.once && !span.via?.length && !span.duty) here.walkStart = span.at;
      enter(p, here);
      if (p.span === here) p.span = span;
      return p.actor;
    },
    /** T-3555: how many handed-over figures have gone back to the crowd (it reads again on a change). */
    get handedBack() { return handedBack; },
    /** T-3553: the day's date and hour now (the crowd reads a jump in either as a cut). */
    get when() { return { date: date(), hour: hour() }; },
    /**
     * T-3553: where `person`'s figure stood when it was let go out of doors, within the last
     * `within_s` seconds ({ e, n, heading_deg }), else null: the crowd draws them on from there.
     */
    lastOut(person, within_s = 5) {
      const q = lastOutAt.get(person);
      return q && clock - q.at <= within_s ? { e: q.e, n: q.n, heading_deg: q.heading_deg } : null;
    },
    /**
     * T-3553: the door `person` goes in and comes out by ({ e, n } of its step and of its leaf,
     * and the bearing out of it), the one of their own house (or place of business) nearest
     * `near` ({ e, n }); null for one with no door known. The crowd walks them to it, and through
     * it where `opens` (its passage or doorway, or null) is one (T-4321).
     */
    doorFor(person, near = null) {
      const entry = insideOnly.find((x) => x.person === person);
      if (!entry) return null;
      let best = null;
      for (const structure of [entry.home, entry.work].filter(Boolean)) {
        for (const d of doorsOf(structure)) {
          if (!d.step) continue;
          const step = pt(d.step), k = near ? dist(step, near) + (d.id === entry.door || d.id === entry.work_door ? -2 : 0) : (d.id === entry.door ? -1 : 0);
          if (!best || k < best.k) best = { k, d, step };
        }
      }
      if (!best) return null;
      const leaf = best.d.leaf ? pt(best.d.leaf) : best.step;
      // T-4321 (H36): and the passage or doorway it is (passageOf), which the crowd walks through.
      return { id: best.d.id ?? null, step: best.step, leaf, outward_deg: Number.isFinite(best.d.outward_deg) ? best.d.outward_deg : null,
        opens: passageOf(best.d) };
    },
    /**
     * T-3555: the town's carded people who are out of doors now and not built (no figure of
     * theirs stands): [{ person, asset_id, at: {e, n, heading_deg}, to: {e, n} | null, activity }],
     * nearest `limit` of them whose place lies within `within` m of `v` ({e, n}). This is what the
     * crowd (crowd.js) draws at a distance: a person's day, where it has them, without a figure.
     * A templated town's spans are read one at a time and kept nowhere (templateSpanAt).
     */
    outdoors(v, within = 600, limit = 1500) {
      if (!v || !Number.isFinite(v.e) || !Number.isFinite(v.n) || humans.shown === false) return [];
      const today = date(), now = hour(), out = [];
      const built = new Set(spawned.map((p) => p.entry?.person).filter(Boolean));
      const routines = inside?.routines ?? null;
      for (const entry of insideOnly) {
        if (!entry.asset_id || entry.care_only || built.has(entry.person)) continue;
        // T-3553 (owner, 2026-11-30, 1729 Prairie): a coachman driving (handed to his vehicle) is
        // drawn on its box, not also at his day's place, where he could never be built.
        if (humans.transferred?.(entry.person)) continue;
        if (entry.points) {
          let close = false;
          for (const q of Object.values(entry.points)) if (Math.abs(q[0] - v.e) < within + 40 && Math.abs(q[1] - v.n) < within + 40) { close = true; break; }
          // T-4023: and the corners of their way to work, which the crowd draws them along.
          if (!close && entry.walkTo) for (const q of entry.walkTo) if (Math.abs(q[0] - v.e) < within + 40 && Math.abs(q[1] - v.n) < within + 40) { close = true; break; }
          if (!close) continue;
        }
        if (!onDate(today, entry.presence) || away?.(String(entry.person))) continue;
        let span = entry.routine && routines ? templateSpanAt(routines[entry.routine], entry, today, now)
          : spanAt(dayOn(entry, today, entry.person), now);
        if (!span || span.indoors || span.away || !span.at || restedIn(entry.person, span)) continue;
        // T-4023: one walking a way of several legs (to work along the streets) is drawn afar on the
        // leg of it nearest the visitor, to and fro along that street, never straight across the blocks.
        if (span.via?.length && span.to_point) {
          const way = [span.at, ...span.via, span.to_point];
          let k = 0, best = Infinity;
          for (let i = 0; i < way.length - 1; i += 1) {
            const m = Math.hypot((way[i].local_e + way[i + 1].local_e) / 2 - v.e, (way[i].local_n + way[i + 1].local_n) / 2 - v.n);
            if (m < best) { best = m; k = i; }
          }
          span = { ...span, at: { ...way[k], heading_deg: bearing(way[k + 1].local_e - way[k].local_e, way[k + 1].local_n - way[k].local_n) },
            to_point: way[k + 1], via: [] };
        }
        // T-4322 (H37): out talking at the door with neighbours: at their place in the knot's ring.
        if (span.activity === 'talk' && !span.knot) span = streetSpan(entry.person, span) ?? span;
        // T-4322 (H37, round 11): a walk to and fro on its lane, as their whole figure walks it.
        else { const lane = laneOf(entry, span); if (lane) span = onLane(span, lane); }
        const at = { e: span.at.local_e, n: span.at.local_n, heading_deg: span.at.heading_deg ?? 0 };
        const d = Math.hypot(at.e - v.e, at.n - v.n);
        if (d > within || !allows(entry.person, at)) continue;
        // T-3553: a haul between named places some way apart (goods over a gangway to the pile,
        // trucked up the dock to the warehouse door) is drawn afar as the walk to and fro it is.
        const haul = !span.to_point && span.activity === 'work' && span.spots?.[0];
        const far = haul && Math.hypot(haul.local_e - at.e, haul.local_n - at.n) > HAUL_WALK_M ? haul : null;
        const to = span.to_point ?? far;
        // T-4172 (L9, left by PR 2607: "distant figures walking a haul carry nothing"): what the
        // haul is (human-tasks.js, the same kind their whole figure takes up near), carried afar.
        let load = null;
        if (far) {
          const kind = taskFor(span.doing, { scene: inside?.scene ?? null, id: String(entry.person), month: Number(String(today ?? '').slice(5, 7)) || null });
          load = HAUL_LOADS[TASKS[kind]?.haul] ?? null;
        }
        out.push({ person: entry.person, asset_id: entry.asset_id, at, d, activity: far ? 'walk' : (span.activity ?? 'stand'),
          to: to ? { e: to.local_e, n: to.local_n } : null, ...(load ? { load, laden: 'out' } : {}) });
      }
      out.sort((a, b) => a.d - b.d);
      if (out.length > limit) out.length = limit;
      return out;
    },
    /** T-3553: what the last call for a quiet jaunt stop found: { out, id?, ok?, why? } or null. */
    get locals() { return localsLast; },
    get people() { return people; },
    get doors() { return doorThings; },
    residence(id) {
      const p = people.find(q => q.id === id || q.actor.personId === id);
      return p && ((dayOn(p.b, date(), keyOf(p))?.spans ?? []).find(s => s.indoors && !s.away && s.where)?.where
        ?? p.entry?.home ?? p.b.quarters) || null;
    },
    nearestEntrance(id) {
      const p = people.find(q => q.id === id || q.actor.personId === id);
      if (!p) return null;
      // Only currently present households: an August camp is not an entrance in winter.
      const present = new Set(people.filter(q => !q.absent && onDate(date(), q.b.presence)).flatMap(q => [home(q), q.inside]));
      for (const entry of insideOnly) if (onDate(date(), entry.presence)) { present.add(entry.home); if (entry.work) present.add(entry.work); }
      const candidates = doorThings.filter(t => present.has(t.structure))
        .sort((a, b) => dist(p.actor, pt(a.door.step)) - dist(p.actor, pt(b.door.step)));
      for (const t of candidates) {
        const end = pt(t.door.step);
        if (clear(p.actor, end)) return t;
        try {
          const route = (hostRouter ?? router)?.plan?.({ e: p.actor.e, n: p.actor.n }, end, { mode: 'walk' });
          if (route?.points?.length && Math.hypot(route.points.at(-1)[0] - end.e, route.points.at(-1)[1] - end.n) < .05) return t;
        } catch { /* try the next real entrance */ }
      }
      return null;
    },
    /**
     * Pause a menu's person without discarding the walk or taking over a jaunt. T-4322 (H37):
     * `look` (person-attention.js: only looked at, no card opened) on one of a chat of two keeps
     * the chat: they go on up to the other, or stay turned to them with a glance at the visitor,
     * and the chat is not ended by its time while the look holds. The release's `inTalk()` says
     * so (no turning them to the visitor meanwhile).
     */
    attend(id, { look: looked = false } = {}) {
      const p = people.find(q => q.id === id || q.actor.personId === id);
      if (!p || unavailable(p) || p.attending || p.passing || p.actor.indoors) return null;
      const chat = p.social;
      if (looked && chat && plainChat(chat) && !chat.parting) {
        // (On their way to the other, they go on to them; standing together, a glance at the visitor.)
        const keep = { talk: true, date: date() };
        p.attending = keep;
        const e = chat.chatting !== null && togetherNow(chat) ? eye() : null;
        if (e && p.actor.life?.attend) { p.actor.life.attend(e, CHAT_MEET.glance_s); p.glanceUntil = clock + CHAT_MEET.glance_s; }
        const release = () => { if (p.attending === keep) p.attending = null; };
        release.inTalk = () => p.attending === keep && p.social === chat;
        return release;
      }
      const pair = p.social?.supervised ? p.social : null;
      if (p.social && !pair) endSocial(p.social);
      const companions = pair?.members.filter(m => m !== p).map(m => ({ m, path: m.actor.path, state: m.actor.state, token: m.token })) ?? [];
      for (const { m } of companions) { m.actor.path = null; m.actor.setState?.('standing'); }
      const a = p.actor;
      const hold = { path: a.path, state: a.state, token: p.token, date: date(),
        span: spanAt(dayOn(p.b, date(), keyOf(p)), hour()) };
      const v = visitor(), to = v ? bearing(v.e - a.e, v.n - a.n) : null;
      // T-4314: stopped mid-walk, they pull up along their way and turn, not stop dead.
      hold.paused = to != null && a.state === 'walking' && !!a.pausePath?.(to);
      p.attending = hold; talk(a, false);
      if (!hold.paused) { a.path = null; a.setState?.('standing'); if (v) a.turnTo?.(to); }
      return () => {
        if (p.attending !== hold) return;
        p.attending = null;
        if (hold.paused && a.path === hold.path) a.resumePath?.();
        for (const { m, path, state, token } of companions) if (m.social === pair && m.token === token) { m.actor.path = path; m.actor.setState?.(state); }
        if (unavailable(p) || p.token !== hold.token) return;
        if (date() !== hold.date || spanAt(dayOn(p.b, date(), keyOf(p)), hour()) !== hold.span) { p.span = null; return; }
        a.path = hold.path; a.setState?.(hold.state);
      };
    },
    canAsk(id) {
      return people.some((p) => (p.id === id || p.actor.personId === id) && !p.absent && (!p.span?.away || recallHome(p)) && p.actor.indoors && !p.social && !p.called && !p.hosted && !held(p.actor) && !humans.isHeld?.(p.actor));
    },
    /**
     * T-3553: on a door's way now, going in or out (a passage: the doorway, its vestibule and
     * its stoop, partly inside the house): { id, structure, step: {e, n}, outward_deg, dir } of
     * that door, else null. The owner, 2026-11-13: Find and Follow "should wait until they get
     * outside for us to land": nobody is landed by, or followed through, a doorway.
     */
    doorway(id) {
      const p = people.find((q) => q.id === id || q.actor.personId === id);
      const pass = p?.passing?.door;
      if (!pass || p.actor.disposed) return null;
      const t = doorThings.find((x) => x.door.id === pass.id);
      return { id: pass.id, structure: t?.structure ?? null, step: t ? pt(t.door.step) : null,
        outward_deg: t?.door.outward_deg ?? null, dir: p.passing.dir ?? null };
    },
    /**
     * T-3573: whether `id` is in town and at home now (indoors, present, free), so that Find
     * and Follow can bring them out: { structure, name } or null.
     */
    homeNow(id) {
      const found = atHomeOf(id);
      return found.ok ? { structure: found.structure, name: found.name } : null;
    },
    /**
     * T-3573: someone at home is asked for by Find or Follow. Says how they will come out:
     * { ok, structure, name, doing, door: { id, step: {e, n}, outward_deg }, start() } or
     * { ok: false, why }. `loop(structure, door)` gives the walk round their block
     * (block-walk.js: { at, via, to_point, doing }) when their own day has no walk of its own.
     * `start()` (on the visitor's arrival at the door) brings them out of it on that walk for
     * `seconds`, and for OUTING.followed_s more each time it runs out while they are followed:
     * { ok, why?, actor? }.
     */
    outing(id, { loop = null, seconds = OUTING.for_s } = {}) {
      const found = atHomeOf(id);
      if (!found.ok) return found;
      const { p, entry, structure } = found;
      const doorsHere = doorsOf(structure);
      const faceDoor = entry ? found.door.door : (doorsHere.find((d) => !/:back$/.test(d.id)) ?? doorsHere[0]);
      const shape = ownWalkOf(p, entry) ?? loop?.(structure, faceDoor) ?? null;
      if (!shape?.at || !shape.to_point) return { ok: false, why: 'Nowhere to walk from here' };
      const span = { from: 0, to: 24, indoors: false, activity: 'walk', at: shape.at, via: shape.via ?? [],
        to_point: shape.to_point, doing: shape.doing ?? 'a walk', once: false, outing: true };
      const at = pt(span.at);
      const door = entry ? faceDoor : (homeDoor(p, structure, at.e, at.n) ?? faceDoor);
      return { ok: true, structure, name: found.name, doing: span.doing,
        door: { id: door.id, step: pt(door.step), outward_deg: door.outward_deg ?? null },
        start: () => stepOut(id, span, seconds) };
    },
    pause(id) {
      const p = people.find((q) => q.id === id);
      if (!p || p.hosted || p.passing) return;
      if (p.social?.supervised) {
        const s = p.social;
        for (const m of s.members) { m.actor.stopPath?.(); m.actor.path = null; m.token = (m.token ?? 0) + 1; m.actor.setState?.('standing'); talk(m.actor, false); }
        s.outing = { ...p.span, activity: 'greet' }; s.started = clock; s.chatting = clock; s.visitorRequested = true;
        return;
      }
      if (p.social) endSocial(p.social);
      const where = home(p);
      const door = where && homeDoor(p, where, p.actor.e, p.actor.n);
      if (!door) return;
      p.token = (p.token ?? 0) + 1;
      p.actor.stopPath?.(); talk(p.actor, false); p.job = null; p.round = null;
      p.called = { door, since: clock, off: 0, visitorRequested: true };
    },
    outdoorActivities(id) {
      const p = people.find((q) => q.id === id || q.actor.personId === id);
      if (!p) return [];
      if (unavailable(p) || (spanAt(dayOn(p.b, date(), keyOf(p)), hour())?.away && !recallHome(p))) return [];
      const activities = (dayOn(p.b, date(), keyOf(p))?.spans ?? []).filter((s) => !s.indoors && !s.away && s.at)
        .map((s, i) => {
          // A requested duty belongs to the day engine for its five-minute visit,
          // including a sentry's real beat and a field worker's ordinary task.
          const duty = p.b.duty, route = p.b.route;
          const span = s.duty ? { ...s, duty: false,
            activity: duty?.kind === 'beat' || route?.length ? 'walk' : duty?.kind === 'knot' ? 'talk' : p.b.state === 'working' ? 'work' : 'stand',
            ...(duty?.kind === 'beat' ? { to_point: duty.to } : route?.length ? { via: route.slice(0, -1), to_point: route.at(-1) } : {}),
          } : s;
          return { id: i, label: s.doing, span };
        })
        .filter((s, i, all) => all.findIndex((a) => a.label === s.label) === i)
        // Nothing is offered that the hour or the season rules out: no garden after dark or in
        // winter (owner, 2026-11-29). The kind is read from the span's words as at its start.
        .filter((a) => !tasks || !taskUnfit(taskOf(p, a.span, a.span.activity ?? 'stand'),
          { hour: hour(), month: Number(String(date() ?? '').slice(5, 7)) || null }));
      if ((p.entry || p.actor.instance?.scene === '1812') && !activities.some(a => a.span.activity === 'talk') && activities.length) {
        const span = { ...activities[0].span, activity: 'talk', doing: 'a break with a neighbour' };
        activities.push({ id: 'chat', label: span.doing, span });
      }
      return activities;
    },
    /** A visitor's request lasts five minutes; going inside lasts until the next scheduled span. */
    request(id, activity = null, { inside = null } = {}) {
      const p = people.find((q) => q.id === id || q.actor.personId === id);
      if (!p || unavailable(p) || p.passing || (spanAt(dayOn(p.b, date(), keyOf(p)), hour())?.away && !recallHome(p))) return { ok: false, why: 'Not available just now' };
      p.attending = null;
      const original = spanAt(dayOn(p.b, date(), keyOf(p)), hour());
      const entrance = activity === null && inside === 'nearest' ? api.nearestEntrance(id) : null;
      const where = inside === 'nearest' ? entrance?.structure : inside === 'home' ? api.residence(id)
        : inside === 'work' ? (p.entry?.work ?? null) : home(p);
      const span = activity === null ? (where && { from: 0, to: 24, indoors: true, where, door: entrance?.door.id, doing: 'inside at your request' })
        : api.outdoorActivities(id).find((s) => s.id === activity)?.span;
      if (!span) return { ok: false, why: 'No activity available' };
      const carePair = p.social?.supervised ? p.social : null;
      if (carePair && activity !== null && (p.entry?.supervised || ['talk', 'walk'].includes(span.activity))) {
        for (const m of carePair.members) { m.actor.stopPath?.(); m.actor.path = null; m.token = (m.token ?? 0) + 1; talk(m.actor, false); }
        carePair.outing = span.activity === 'talk' ? null : span; carePair.bases = null; carePair.moving = false; carePair.nextMove = 0; carePair.leg = false;
        carePair.started = clock; carePair.chatting = clock; carePair.visitorRequested = true;
        for (const m of carePair.members) { m.span = span; m.play = span; }
        return { ok: true };
      }
      if (p.social) endSocial(p.social);
      if (carePair && activity === null) for (const m of carePair.members.filter(m => m !== p)) {
        m.override = { span, original: spanAt(dayOn(m.b, date(), keyOf(m)), hour()), date: date(), until: null, visitorRequested: true };
        enter(m, span);
      }
      p.autonomousUntil = null;
      if (span.activity === 'talk' || (p.entry?.supervised && !span.indoors)) return startSocial(p, span, true);
      p.called = null;
      if (p.actor.instance?.scene === '1812' || activity === null) p.safeRoutineTravel = true;
      p.override = { span, original, date: date(), until: activity === null ? null : clock + 300, visitorRequested: true };
      enter(p, span);
      return { ok: true };
    },
    /** One frame, after humans.update and the duties. */
    update(dt) {
      if (!humans || !(dt > 0)) return;
      // T-3553: figures let go out of doors last frame go now: the crowd has drawn them since.
      while (letGo.length) dropFigure(letGo.shift());
      roster();
      dt = Math.min(dt, 0.25);
      clock += dt;
      stepSocials();
      if (groupPace) for (const s of socials) paceTogether(s, dt);
      syncTasks();
      const h = hour();
      const today = date();
      frame++;
      const enterUntil = performance.now() + ENTER_BUDGET_MS;
      let entered = 0;
      byKnot = new Map();
      for (const p of people) {
        const k = p.round?.knot;
        if (!k) continue;
        if (!byKnot.has(k)) byKnot.set(k, []);
        byKnot.get(k).push(p);
      }
      for (const p of [...people]) {
        const a = p.actor;
        if (a.disposed || humans.isHeld?.(a) || held(a)) continue;
        if (p.entry && !p.b.day) {   // legacy inside-only records without a routine
          if (!onDate(today, p.b.presence)) retire(p);
          else if (p.called) stepCalled(p, dt);
          continue;
        }
        // Off their dates, or on a date their days do not cover (15 August is the battle
        // jaunt's), nowhere.
        const present = onDate(today, p.b.presence) && (!Array.isArray(p.b.day) || !!dayOn(p.b, today, p.actor.personId ?? p.id));
        if (!present) {
          if (p.entry) { retire(p); continue; }
          if (!p.absent) { offWay(p); p.absent = true; p.called = null; p.span = null; p.job = null; a.path = null; a.setIndoors?.(true); p.mode = 'in'; p.inside = null; }
          continue;
        }
        if (p.absent) { p.absent = false; if (p.soldier) a.setIndoors?.(false); }
        // T-4322 (H37): a chat kept while looked at is let go with the chat.
        if (p.attending?.talk && (!p.social || p.attending.date !== today)) p.attending = null;
        if (p.attending && !p.attending.talk && (p.attending.date !== today || spanAt(dayOn(p.b, today, keyOf(p)), h) !== p.attending.span)) {
          if (p.attending.paused) a.stopPath?.();
          p.attending = null; a.path = null; p.span = null;
        }
        if (p.attending) continue;
        if (p.pendingHostMove) {
          const move = p.pendingHostMove;
          if (move.token !== p.token) p.pendingHostMove = null;
          else if (clock >= move.retry) { p.pendingHostMove = null; go(p, move.to, move.heading, move.done, { from: move.from, speed: move.speed, direct: move.direct }); }
        }
        if (!p.hosted && a.instance?.scene === '1812' && spanAt(dayOn(p.b, today, keyOf(p)), h)?.away) {
          p.called = null; p.override = null;
        }
        if (p.hosted || p.social) continue;   // A jaunt or paired conversation owns the path.
        // T-3524: on a passage's stair or in its doorway, they finish it before anything else.
        if (p.passing) { if (clock - p.passing.since > PASSAGE.stuck_s) offWay(p); continue; }
        if (p.called) { stepCalled(p, dt); continue; }
        // T-3555: someone the crowd handed over, left far behind and about nothing of the
        // visitor's, goes back to the crowd (crowd.js draws them again from their day).
        if (p.fromCrowd && !a.indoors && free(p) && farFrom(a)) { retire(p); handedBack++; continue; }
        if (p.entry && a.indoors && p.mode === 'in' && (p.inside === p.entry.home || (p.entry.work && p.inside === p.entry.work))) { retire(p); continue; }
        if (p.soldier && !p.override) continue;   // his hours are human-duties.js's
        // T-3573: a soldier out of quarters on a walk goes back in by their door before
        // human-duties.js has him again (it would put him in where he stands).
        if (p.soldier && p.override.returning) { if (a.indoors && p.mode === 'in') p.override = null; continue; }
        if (p.soldier && p.override.until && clock >= p.override.until && !followed(a)) {
          p.override.returning = true; p.span = null; talk(a, false); goIn(p, p.b.quarters); continue;
        }
        let span = spanAt(dayOn(p.b, today, p.actor.personId ?? p.id), h);
        if (p.override) {
          // T-3573: a walk someone stepped out on goes on while the visitor walks with them.
          if (p.override.outing && p.override.date === today && clock >= p.override.until && followed(a)) p.override.until = clock + OUTING.followed_s;
          if (p.override.date !== today || (p.override.until ? clock >= p.override.until : span !== p.override.original)) {
            const visitorRequested = p.override.visitorRequested;
            p.override = null; p.span = null;
            if (visitorRequested) p.visitorReturn = true; // return from the requested activity
            if (p.entry) { restAfterTalk(p, visitorRequested); continue; }
          } else span = p.override.span;
        }
        if (!span) continue;
        if (span !== p.span) {
          if (entered > 0 && performance.now() > enterUntil) continue;   // begins next frame
          enter(p, span); entered++;
        }
        else if (p.round) stepRound(p);
        else if (p.mode === 'out') stepJob(p);
      }
      stepWaits();
      stepTalks(dt);
      settleCompany();
      noticeOnWalks();
      stepResidents();
    },
    /** Ask for someone at their door now, as the door's Ask for does: { ok, why }. */
    ask(personOrInstance) {
      const care = careStatus(personOrInstance);
      if (care) {
        if (humans.crowdKept != null && !humans.crowdArea) return { ok: false, why: 'Not available during this jaunt' };
        openResident(personOrInstance); return { ok: true, householdCare: true, care };
      }
      const p = people.find((x) => x.actor.personId === personOrInstance || x.id === personOrInstance);
      const entry = !p && spawn ? insideOnly.find((x) => x.person === personOrInstance) : null;
      if (entry) {
        if (!onDate(date(), entry.presence) || spanAt(dayOn(entry, date(), entry.person), hour())?.away) return { ok: false, why: 'not here on this date' };
        if (spawned.some((q) => q.entry === entry) || crowdOut(entry)) return { ok: false, why: 'not indoors' };
        const structure = placeNow(entry);
        const here = doorThings.filter((t) => t.structure === structure);
        const id = doorOf(entry, here);
        const door = here.find((t) => t.door.id === id);
        if (!allows(entry.person, door?.door.step ?? null)) return { ok: false, why: 'Not available during this jaunt' };
        if (!door) return { ok: false, why: `no door known for ${structure}` };
        const q = summon(entry, door.door);
        if (!q) return { ok: false, why: 'could not be built' };
        return { ...callOut(q, door.door), door: door.id };
      }
      if (!p) return { ok: false, why: 'no such person' };
      if (p.absent || (p.span?.away && !recallHome(p))) return { ok: false, why: 'not here on this date' };
      if (p.hosted || held(p.actor) || humans.isHeld?.(p.actor)) return { ok: false, why: 'Not available just now' };
      if (p.social || !p.actor.indoors || p.called) return { ok: false, why: 'not indoors' };
      const structure = p.soldier ? p.b.quarters : (p.inside ?? recallHome(p));
      const door = doorThings.find((t) => t.structure === structure);
      if (!door) return { ok: false, why: `no door known for ${structure}` };
      return { ...callOut(p, door.door), door: door.id };
    },
    /**
     * T-3525: a jaunt's host. Take `personOrInstance` out of their day and walk them to
     * `mark` ({ e, n }), out of the house by its door nearest the mark if they are in, and
     * stand there turned to `heading`; `onArrive` once they stand. { ok, why }. They stay
     * until `unhost`, which gives them back to the hour's place (in by a door, or out to it).
     * `safeTravel` requires real routes whenever visible, including handback; `atCut` is
     * granted only after an actual synchronous camera cut, before its first destination frame.
     */
    host(personOrInstance, mark, { heading = null, onArrive = null, safeTravel = false, atCut = false } = {}) {
      roster();
      const p = people.find((x) => x.actor.personId === personOrInstance || x.id === personOrInstance);
      if (!p || p.entry) return { ok: false, why: 'no such person' };
      if (p.absent) return { ok: false, why: 'not here on this date' };
      // An errand owns its path and arrival callback until it finishes. The jaunt
      // retries afterwards; taking it now would strand both activities.
      if (held(p.actor)) return { ok: false, why: 'finishing another activity', retryable: true };
      if (p.social) endSocial(p.social);
      if (p.called) p.called = null;
      const a = p.actor, to = { e: mark.e, n: mark.n };
      p.hosted = { mark: to, heading };
      p.attending = null;
      p.safeHostTravel = safeTravel;
      p.visitorReturn = false;
      p.safeRoutineTravel = false;
      p.cutHandoff = atCut && !a.indoors;
      p.pendingHostMove = null;
      p.job = null; p.round = null; p.phase = null; p.cur = null;
      p.token = (p.token ?? 0) + 1;
      talk(a, false);
      offWay(p);                // off any stair they were on (T-3524), and its door let go
      const arrive = () => { if (p.hosted) onArrive?.(a); };
      const structure = a.indoors ? (p.inside ?? p.span?.where ?? null) : null;
      const door = structure ? doorNear(structure, to.e, to.n) : null;
      p.inside = null;
      p.mode = 'hosted';
      a.setState?.('standing');
      if (door) {
        // Out by that door: up or down its stair, the door opening and shutting (T-3524), then on.
        const t = p.token;
        exitBy(p, door, (from) => { if (p.hosted && p.token >= t) go(p, to, heading, arrive, { from }); });
        return { ok: true };
      }
      if (a.indoors) {
        a.e = to.e; a.n = to.n; a.standY = null;
        if (Number.isFinite(heading)) a.heading = heading;
        a.setIndoors?.(false);
        a.place?.();
      }
      go(p, to, heading, arrive);
      return { ok: true };
    },
    /** T-3525: let a jaunt's host go back to their day. */
    unhost(personOrInstance) {
      const p = people.find((x) => x.actor.personId === personOrInstance || x.id === personOrInstance);
      if (!p?.hosted) return false;
      p.hosted = null;
      p.pendingHostMove = null;
      p.token = (p.token ?? 0) + 1;
      offWay(p);
      p.span = null;            // the next frame enters the hour's span from where they stand
      p.mode = p.actor.indoors ? 'in' : 'out';
      return true;
    },
    /**
     * T-3812 (the owner, 2026-11-28: "they should be conversations not just a one off line"):
     * the two-person chats under way now, standing together and talking (not walking a leg of
     * an outing), for street-talk.js to voice: [{ id, members: [actor, actor], since }].
     */
    chats() {
      const out = [];
      for (const s of socials) {
        if (s.chatting === null || s.moving || s.parting || s.members.length !== 2) continue;
        if (!s.members.every((m) => m.mode === 'out' && !m.actor.indoors && !m.passing && !(m.attending && !m.attending.talk))) continue;
        if (dist(s.members[0].actor, s.members[1].actor) > 2.2) continue;
        // (Still walking the last steps up to the other: not talking yet.)
        if (s.members.some((m) => m.actor.path && !m.actor.path.arrived)) continue;
        out.push({ id: s.id, members: s.members.map((m) => m.actor), since: s.chatting });
      }
      return out;
    },
    /** T-3812: a chat being voiced keeps going until its conversation is over (at most
     *  `seconds` more), and its voice, not the four-second turns, says who talks. Off: null. */
    voiceChat(id, seconds) {
      const s = [...socials].find((x) => x.id === id);
      if (!s) return false;
      s.voiced = Number.isFinite(seconds) && seconds > 0 ? { until: clock + Math.min(seconds, 180) } : null;
      return true;
    },
    /**
     * T-3812 (the owner, 2026-11-28: "make sure that the people who are chatting are standing
     * together and chatting and not walking around aimlessly"): two people out of doors and
     * at rest side by side (a household at its door, two at their work by the same steps) stop
     * where they stand and talk, turned to each other, as a chat of the day's: their work or
     * round waits until the conversation is over (`seconds`, at most 180), then their day goes
     * on. Returns the chat's id (for voiceChat and chats) or null when either is not free.
     */
    pairUp(a, b, seconds) {
      if (!a || !b || a === b || !(Number.isFinite(seconds) && seconds > 0)) return null;
      const pair = [a, b].map((x) => people.find((p) => p.actor === x));
      const today = date(), h = hour();
      if (pair.some((p) => !p || p.absent || unavailable(p) || !free(p) || p.mode !== 'out' || p.actor.indoors
        || p.child || p.entry?.supervised || (p.actor.path && !p.actor.path.arrived) || p.job?.moving || followed(p.actor))) return null;
      if (dist(a, b) > 2.2) return null;
      const originals = pair.map((m) => spanAt(dayOn(m.b, today, keyOf(m)), h));
      if (originals.some((s) => !s || s.indoors || s.away || s.duty)) return null;
      const session = { id: ++socialSerial, voiced: { until: clock + Math.min(seconds, 180) }, members: pair, supervised: false,
        outing: null, walk: null, date: today, started: clock, chatting: clock, visitorRequested: false, inPlace: true, originals };
      socials.add(session);
      for (const [i, m] of pair.entries()) {
        m.social = session; m.job = null; m.round = null; m.phase = null; m.cur = null;
        m.token = (m.token ?? 0) + 1;
        m.actor.stopPath?.(); m.actor.path = null; talk(m.actor, false);
        const here = { ...originals[i], round: undefined, at: local({ e: m.actor.e, n: m.actor.n }), activity: 'talk' };
        m.span = here; m.play = here; m.mode = 'out';
        m.actor.setState?.('standing');
      }
      return session.id;
    },
    /** T-3525: whether a jaunt holds this figure as a host. */
    isHosted: (actor) => !!people.find((p) => p.actor === actor)?.hosted,
    /** Whether a person is held out by a call (human-duties.js leaves them be). */
    isCalled: (actor) => !!people.find(p => p.actor === actor)?.called,
    /** Calls, jaunts and scheduled trips temporarily release the duty engine. */
    isOccupied: (actor) => {
      const p = people.find(q => q.actor === actor);
      return !!p && (!!p.called || !!p.hosted || !!p.social || !!p.override || !!p.passing || !!p.attending
        || (Array.isArray(p.b.day) && (!p.span?.duty || p.mode !== 'out')));
    },
    /** Lazy residents and the number of their currently materialized figures. */
    get insideOnly() { return { listed: insideOnly.length, inCare: householdCare.length, out: spawned.length }; },
    /** The live primary work place AFTER shared spots are separated. This is
     * a source for a generated tool action, not permission to sound a generic job. */
    workSource(id) {
      let p = workSourcePeople.get(id);
      if (!p) { p = people.find(q => q.id === id || q.actor.personId === id); if (p) workSourcePeople.set(id, p); }
      const s = (p?.round ? p.cur : null) ?? p?.play ?? p?.span;
      if (!p || p.absent || p.actor.indoors || p.mode !== 'out' || p.called || p.hosted || p.social
        || p.override || p.passing || p.attending || held(p.actor) || humans.isHeld?.(p.actor)
        || s?.activity !== 'work' || p.job?.kind !== 'work' || p.job.moving || p.job.at !== 0
        || p.actor.state !== 'working' || !p.span?.at || !p.job.spots[0]) return null;
      return { actorId: p.id, epoch: p.token ?? 0, active: true,
        originalAt: { e: p.span.at.local_e, n: p.span.at.local_n },
        at: { ...p.job.spots[0] }, heading: p.job.face ?? p.actor.heading,
        from: p.span.from, to: p.span.to, doing: p.span.doing ?? null };
    },
    /** Who is where, for the harness. */
    snapshot() {
      return people.map((p) => ({
        person: p.actor.personId, instance: p.id, absent: p.absent, mode: p.mode, indoors: !!p.actor.indoors,
        inside: p.actor.indoors ? (p.soldier ? p.b.quarters ?? null : p.inside) : null,
        span: p.span ? { from: p.span.from, to: p.span.to, where: p.span.where ?? null,
          activity: p.span.indoors || p.phase === 'in' ? 'indoors' : ((p.round ? p.cur : null) ?? p.play ?? p.span).activity ?? 'stand' } : null,
        phase: p.phase ?? null, home: p.round?.home ?? null,
        called: !!p.called, chat: p.social?.id ?? null, e: +p.actor.e.toFixed(2), n: +p.actor.n.toFixed(2),
        on_way: p.passing?.door.id ?? null,
      }));
    },
  };
  return api;
}

/**
 * T-3553 (Kevin 2026-12-11): what an offer is called by the work its span has the person at
 * (human-tasks.js kind), for the kinds whose name says the work better than any word of the span:
 * the 1871 city's trades and the children's games. `routineOffer` reads these first.
 */
export const KIND_OFFERS = Object.freeze({
  papers: ['Sell newspapers', '▤'], basket: ['Peddle wares', '⚒'], trowel: ['Lay brick', '⚒'], hod: ['Carry the hod', '⚒'],
  bricks: ['Carry bricks', '⚒'], hammer: ['Nail boards', '⚒'], saw: ['Saw boards', '⚒'], shovel: ['Shovel', '⚒'],
  shovel_sand: ['Shovel sand', '⚒'], shovel_grain: ['Shovel grain', '⚒'], barrel: ['Roll kegs', '⚒'], boards: ['Carry boards', '⚒'],
  sack: ['Carry sacks', '⚒'], beat_rug: ['Beat the rugs', '⌂'], patrol: ['Walk the beat', '↗'],
  play: ['Play marbles', '◌'], jacks: ['Play jacks', '◌'], top: ['Spin a top', '◌'], skip: ['Skip rope', '◌'],
});
/** And these, where a span's words name nothing the rules below know (else "Outdoor tasks"). */
const KIND_FALLBACK = Object.freeze({
  carry: ['Carry goods', '⚒'], scrub: ['Scrub', '⌂'], wash: ['Do the washing', '⌂'], sweep: ['Sweep', '⌂'],
  water: ['Fetch water', '◒'], wood: ['Carry wood', '⚒'], inspect: ['Look things over', '↗'], smoke: ['Take a breather', '◌'],
  sew: ['Mend and repair', '⚒'], cook: ['Prepare food', '♨'],
  // T-4317 (H32)
  hay: ['Rake the hay', '⚒'], quench: ['Cool the iron', '⚒'],
});

/** Short action names, with the full reconstructed description in the detail. `kind`: the work the
 *  span has the person at (human-tasks.js), when it is known. */
export function routineOffer(activity, kind = null) {
  const text = activity.label ?? '';
  // Whole words only: "calling the papers at the corner" is not corn (Kevin 2026-12-11).
  const rules = [
    [/\b(sentry|patrol)|walking.*post/i, 'Walk the post', '↗'], [/\b(guard|watch|orderly)/i, 'Keep watch', '◉'],
    [/\brank\b|fatigue party/i, 'Daily duties', '⚒'], [/\bsmoking\b|\ba pipe\b/i, 'Take a breather', '◌'],
    [/\bplay|younger child|\bchildren\b/i, 'Play nearby', '↗'],
    [/\bgarden|cornfield|\bplants\b/i, 'Tend garden', '❧'],
    [/\bwater/i, 'Fetch water', '◒'], [/\b(wood|fire|kettle)/i, 'Tend the hearth', '♨'],
    [/\b(pony|horse|bridle|stable)/i, 'Tend horses', '♞'], [/\b(canoe|boat|paddle)/i, 'Tend boats', '⚒'],
    [/\bfish/i, 'Fishing tasks', '⚒'], [/(skin|\bsew|\bmend|moccasin|equipment|\bgear)/i, 'Mend and repair', '⚒'],
    [/\b(corn|meal|meat)\b|\bcook|\bbak(e|ing)/i, 'Prepare food', '♨'],
    [/\berrands?\b/i, 'Run errands', '↗'], [/\bmarketing\b|\bparcels\b|\bthe stores\b|in the windows/i, 'Go to the shops', '↗'],
    [/\b(walk|walking|stroll)|taking the air|\brounds\b|\briver\b|\bbank\b/i, 'Take a walk', '↗'],
    [/\bmats?\b|\blodge|\bhouse/i, 'Household tasks', '⌂'], [/\b(order|inspect|office)/i, 'Daily rounds', '↗'],
  ];
  if (activity.span?.activity === 'talk') return { label: 'Chat together', icon: '💬', detail: text };
  const own = kind && KIND_OFFERS[kind];
  if (own) return { label: own[0], icon: own[1], detail: text };
  const rule = rules.find(([pattern]) => pattern.test(text));
  if (rule) return { label: rule[1], icon: rule[2], detail: text };
  const fall = kind && KIND_FALLBACK[kind];
  return { label: fall?.[0] ?? 'Outdoor tasks', icon: fall?.[1] ?? '⚒', detail: text };
}

/**
 * The offers of a person's outdoor `activities` (outdoorActivities), one of each name (Kevin
 * 2026-12-11: a newsboy's corner and his walk along the street in the morning and again in the
 * evening were four offers under two names): of two with one name, the one whose hours hold `hour`,
 * else the next to come, else the first. `kindOf(activity)`: the work it has them at, or null.
 * -> [{ activity, offer }].
 */
export function offersOf(activities = [], kindOf = () => null, hour = null) {
  const byName = new Map();
  const rank = (a) => {
    const { from = 0, to = 24 } = a.span ?? {};
    if (!Number.isFinite(hour)) return 2;
    return hour >= from && hour < to ? 0 : from >= hour ? 1 : 2;
  };
  for (const activity of activities) {
    const offer = routineOffer(activity, kindOf(activity));
    const was = byName.get(offer.label);
    if (!was || rank(activity) < rank(was.activity)) byName.set(offer.label, { activity, offer });
  }
  return activities.map((a) => [...byName.values()].find((x) => x.activity === a)).filter(Boolean);
}
