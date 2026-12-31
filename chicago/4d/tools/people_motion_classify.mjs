#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44). A phase-aware classifier for people's motion traces. It reads a
// trace frame by frame and sorts what it finds into six classes, each either a
// DETERMINISTIC ERROR (a rule a real person cannot break, ratcheted in CI) or an item for
// HUMAN ART REVIEW (it may be fine; only a person watching the motion can say):
//
//   slip          a shoe moving while it carries load. Phases are H04's (T-4290,
//                 tools/human_walk_contacts.mjs shoeProbe): `loaded` is the planted
//                 stance; `impact` and `push_off` are touchdown and toe-off. Travel in
//                 the 8 mm proximity band at a contact boundary (`near_swing`,
//                 `transition`, `unclassified`) is review only, never an error: a low
//                 swinging shoe may move there before support begins (PEOPLE-REALISM.md).
//   contact       a body through a body or a prop (a signed gap below zero) for
//                 CONTACT_FRAMES frames running; a shorter brush, or a pair marked
//                 `allowed` (seated together, a held hand), is review. Three kinds:
//                 `body` (two people), `prop` (a carried thing through its carrier's
//                 body or clothing: the gap is the thing's deepest point, signed) and
//                 `grip` (a carried thing leaving the hand that holds it: `off_m` is how
//                 far the fist's grip point lies from the thing, and the gap is
//                 GRIP_TOL_M less that). A grip off by more than GRIP_POP_M past the
//                 tolerance is an error in a single frame: the thing has visibly jumped
//                 out of the hand, however soon it comes back. T-4329 (round 9), a
//                 handle and the hand round it: `palm` (the handle through the hand:
//                 `in_m` is how deep its surface lies inside the hand's skin, palm and
//                 fingers, and the gap is PALM_IN_M less that) and `open` (an open hand
//                 laid on the handle: `wrap_deg` is how far round the handle the
//                 fingers' last bones have come from the palm's side, the middle one of
//                 index, middle and ring, and the gap is that less OPEN_WRAP_DEG, as a
//                 thousandth per degree so it reads in the same units).
//   pose          a bone that snaps: one frame's rotation step far above its neighbours'
//                 (a step that holds), or a frame far off the path between its neighbours,
//                 judged against the steps just outside them (a spike that returns). An
//                 error is also faster than T-4379's walking-joint limit; a sudden step a
//                 real joint could make is review.
//   churn         a face page dropped and made resident again within CHURN_WINDOW_S
//                 (an upload thrown away and paid twice); more than CHURN_REVIEW_CHANGES
//                 page changes in one window is review.
//   substitution  a person's look (asset or identity key) changes while they are drawn
//                 and near: error. A tier change (whole figure, crowd body, card, LOD)
//                 while drawn is a handoff by design: review.
//   timing        the trace's clock going backwards or skipping (dt off 1/hz), or a
//                 walking gait's phase running backwards or skipping PHASE_MAX_CYCLE of a
//                 cycle in one frame.
//
// Every finding keeps the failing frame and NEIGHBOURS frames either side, with the row(s)
// it was judged on, so a reviewer can replay it without re-running the capture.
//
// Trace format (what tools/qa_people_motion_cpu.mjs, tools/people_motion_fixtures.mjs and
// the browser recorder in tools/qa_people_motion_t3553.mjs write):
//   { hz, source, frames: [ { f, t, cut?, page?, contacts?: [{ a, b, gap_m | off_m | in_m | wrap_deg, kind, part?, allowed? }],
//       people: [ { id, on, d?, w?, e?, n?, tier?, look?, gait?: { mode, phase, weight },
//                   feet?: { l: { interval, travel_m, min_m }, r: {…} },
//                   pose?: { <bone>: [x, y, z, w] } } ] } ] }
//
//   node tools/people_motion_classify.mjs <trace.json> [--json]
//
// The thresholds below are the repo's own, cited where they come from; the rest are
// proposed targets (PEOPLE-REALISM.md: "proposed acceptance targets, not measured").

export const CLASSES = Object.freeze(['slip', 'contact', 'pose', 'churn', 'substitution', 'timing']);

export const TH = Object.freeze({
  NEIGHBOURS: 2,               // frames kept either side of a finding
  SLIP_LOADED_M: 0.004,        // test_human_gait.mjs: the flat foot slides < 4 mm (T-3472)
  SLIP_ROLL_M: 0.012,          // test_human_gait.mjs: the ball < 12 mm as the heel rises (impact, push-off)
  SLIP_BAND_REVIEW_M: 0.010,   // human_walk_contacts.mjs REVIEW: band travel over 10 mm is looked at
  CONTACT_FRAMES: 3,           // qa_people_motion_t3553.mjs: an overlap is 3 frames running
  GRIP_TOL_M: 0.02,            // proposed: the fist's grip point within 2 cm of the held thing (a
                               // finger's thickness): more is daylight between the hand and the handle
  GRIP_POP_M: 0.03,            // proposed: 3 cm past that in one frame is the thing jumping out of the hand
  PALM_IN_M: 0.011,            // T-4329: a palm's pad gives 8 mm under a handle and a finger's 3 mm
                               // (human-actions.js GRIP_FIT pad, press), with a vertex's 3 mm: deeper
                               // is the handle through the hand
  OPEN_WRAP_DEG: 160,          // proposed (T-4329): how far round a handle the fingers' last bones sit
                               // (their skin's middle, from the handle's palm side; 90 is its side, 180
                               // its far side). Mary's broom on dev 9cd753abe, an open hand laid on it,
                               // read 127-137 at most; closed round it, 169-203
  POSE_FLOOR_DEG: 5,           // proposed: no bone step under 5 deg a frame is shown at all
  POSE_ERROR_DEG_S: 840,       // test_human_gait.mjs T-4379: a walking knee steps < 7 deg at 120 Hz
                               // (840 deg/s; 14 deg running, so twice this at a full run)
  POSE_RATIO: 4,               // proposed: an error is also 4x its neighbours' steps
  POSE_REVIEW_RATIO: 2.5,      // proposed: 2.5x over POSE_FLOOR_DEG is shown for review
  POSE_EPS_DEG: 0.5,           // a still neighbour counts as 0.5 deg, so a ratio stays finite
  CHURN_WINDOW_S: 1,           // proposed: a page back within a second of being dropped
  CHURN_REVIEW_CHANGES: 2,     // proposed: more than two page changes in that window
  SUB_NEAR_M: 90,              // qa_people_motion_t3553.mjs POP_NEAR_M
  DRAWN_W: 0.8,                // qa_people_motion_t3553.mjs: seen weight >= 0.8 is drawn
  TIMING_TOL: 0.01,            // dt within 1 % of 1/hz
  PHASE_MAX_CYCLE: 0.25,       // proposed: a quarter cycle a frame is 7.5 strides/s at 30 Hz
});

const BOUNDARY = new Set(['near_swing', 'transition', 'unclassified']);
const mod1 = (x) => ((x % 1) + 1) % 1;
const round = (x, k = 6) => (Number.isFinite(x) ? +x.toFixed(k) : x);
const DEG = 180 / Math.PI;

/** The angle between two unit quaternions, degrees. */
export function quatAngleDeg(a, b) {
  const dot = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
  return 2 * Math.acos(dot) * DEG;
}
/** Normalised linear blend (enough between neighbouring frames). */
function nlerp(a, b, u) {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = [0, 1, 2, 3].map((k) => a[k] * (1 - u) + s * b[k] * u);
  const n = Math.hypot(...q) || 1;
  return q.map((v) => v / n);
}

const drawn = (r) => !!r && r.on !== false && (r.w ?? 1) >= TH.DRAWN_W;

/** A person's row cut down for the report: everything but the full pose. */
function brief(row, bone) {
  if (!row) return null;
  const { pose, ...rest } = row;
  if (pose && bone && pose[bone]) rest.pose = { [bone]: pose[bone].map((v) => round(v)) };
  return rest;
}

/** Classify a trace. Pure and deterministic: the same trace gives the same result. */
export function classifyTrace(trace, opts = {}) {
  const th = { ...TH, ...(opts.thresholds ?? {}) };
  const frames = trace.frames ?? [];
  const hz = trace.hz ?? null;
  // Per person: an array over frame index of their row (or undefined).
  const rows = new Map();
  frames.forEach((fr, i) => {
    for (const r of fr.people ?? []) {
      let a = rows.get(r.id);
      if (!a) rows.set(r.id, (a = []));
      a[i] = r;
    }
  });
  const ids = [...rows.keys()].sort();
  const findings = [];
  const window = (i, pick) => {
    const out = [];
    for (let k = Math.max(0, i - th.NEIGHBOURS); k <= Math.min(frames.length - 1, i + th.NEIGHBOURS); k++) {
      out.push({ f: frames[k].f ?? k, t: round(frames[k].t), ...(k === i ? { failing: true } : {}), ...pick(k) });
    }
    return out;
  };
  const add = (cls, severity, i, id, rule, detail, pick) => findings.push({
    class: cls, severity, id, f: frames[i].f ?? i, t: round(frames[i].t), rule, ...detail,
    frames: window(i, pick),
  });
  const cutAt = (i) => !!frames[i]?.cut;

  // ── slip: H04's intervals, segment by segment (summarizeContacts' segmentation) ──────
  for (const id of ids) {
    const a = rows.get(id);
    for (const side of ['l', 'r']) {
      let seg = null;
      for (let i = 0; i < frames.length; i++) {
        const foot = a[i]?.feet?.[side];
        if (!foot || !drawn(a[i]) || cutAt(i) || foot.travel_m == null) { seg = null; continue; }
        const iv = foot.interval;
        if (!seg || iv !== seg.interval || iv === 'transition') seg = { interval: iv, from: i, total: 0, flagged: false };
        const before = seg.total;
        seg.total += foot.travel_m;
        const error = iv === 'loaded' ? th.SLIP_LOADED_M : (iv === 'impact' || iv === 'push_off') ? th.SLIP_ROLL_M : null;
        const limit = error ?? (BOUNDARY.has(iv) ? th.SLIP_BAND_REVIEW_M : null);
        if (limit != null && !seg.flagged && before <= limit && seg.total > limit) {
          seg.flagged = true;
          add('slip', error != null ? 'error' : 'review', i, id,
            error != null ? `shoe travel in ${iv} over ${limit * 1000} mm` : `shoe travel in the contact band (${iv}) over ${limit * 1000} mm`,
            { side, interval: iv, total_mm: round(seg.total * 1000, 3), from_f: frames[seg.from].f ?? seg.from },
            (k) => ({ row: brief(a[k]) }));
        }
      }
    }
  }

  // ── contact: a signed gap below zero, pair by pair ───────────────────────────────────
  const runs = new Map();
  const closeRun = (key, r) => {
    if (r.n < th.CONTACT_FRAMES && !r.allowed && !r.flagged) {
      const pair = key.slice(key.indexOf(':') + 1), [ia, ib] = pair.split('|');
      add('contact', 'review', r.deep, pair, `${r.kind} gap below zero for ${r.n} frame${r.n > 1 ? 's' : ''}`,
        { kind: r.kind, frames_in: r.n, gap_mm: round(r.gap * 1000, 1), ...(r.part ? { part: r.part } : {}) },
        (k) => ({ a: brief(rows.get(ia)?.[k]), b: brief(rows.get(ib)?.[k]), gap_m: gapOf(k, key) }));
    }
  };
  // A grip's gap is the tolerance less how far the thing is from the fist; the others are signed.
  const gapIn = (c) => (c.kind === 'grip' ? th.GRIP_TOL_M - c.off_m
    : c.kind === 'palm' ? th.PALM_IN_M - c.in_m
    : c.kind === 'open' ? (c.wrap_deg - th.OPEN_WRAP_DEG) / 1000 : c.gap_m);
  const gapOf = (k, key) => {
    const c = (frames[k].contacts ?? []).find((x) => pairKey(x) === key);
    return c ? round(gapIn(c)) : null;
  };
  const pairKey = (c) => `${c.kind ?? 'body'}:${c.a < c.b ? `${c.a}|${c.b}` : `${c.b}|${c.a}`}`;
  for (let i = 0; i < frames.length; i++) {
    const open = new Set();
    for (const c of frames[i].contacts ?? []) {
      const gap = gapIn(c);
      if (!(gap < 0)) continue;
      const key = pairKey(c);
      open.add(key);
      let r = runs.get(key);
      if (!r) runs.set(key, (r = { n: 0, gap: 0, deep: i, kind: c.kind ?? 'body', part: c.part ?? null, allowed: !!c.allowed, flagged: false }));
      r.n++;
      if (gap < r.gap) { r.gap = gap; r.deep = i; r.part = c.part ?? r.part; }
      const pop = r.kind === 'grip' && gap < -th.GRIP_POP_M;
      if ((r.n === th.CONTACT_FRAMES || pop) && !r.flagged) {
        r.flagged = true;
        const pair = key.slice(key.indexOf(':') + 1), [ia, ib] = pair.split('|');
        add('contact', r.allowed ? 'review' : 'error', i, pair,
          pop && r.n < th.CONTACT_FRAMES ? `grip: the held thing ${((th.GRIP_TOL_M - gap) * 100).toFixed(1)} cm out of the hand`
            : r.kind === 'palm' ? `palm: the handle ${((th.PALM_IN_M - r.gap) * 1000).toFixed(1)} mm into the hand (more than ${th.PALM_IN_M * 1000}) for ${th.CONTACT_FRAMES} frames`
            : r.kind === 'open' ? `open: the fingers ${(th.OPEN_WRAP_DEG + r.gap * 1000).toFixed(0)} deg round the handle (under ${th.OPEN_WRAP_DEG}) for ${th.CONTACT_FRAMES} frames`
            : `${r.kind} gap below zero for ${th.CONTACT_FRAMES} frames`,
          { kind: r.kind, allowed: r.allowed, gap_mm: round(r.gap * 1000, 1), ...(r.part ? { part: r.part } : {}) },
          (k) => ({ a: brief(rows.get(ia)?.[k]), b: brief(rows.get(ib)?.[k]), gap_m: gapOf(k, key) }));
      }
    }
    for (const [key, r] of runs) if (!open.has(key)) { closeRun(key, r); runs.delete(key); }
  }
  for (const [key, r] of runs) closeRun(key, r);

  // ── pose: steps and spikes, bone by bone ─────────────────────────────────────────────
  for (const id of ids) {
    const a = rows.get(id);
    const ok = (i) => i >= 0 && i < frames.length && drawn(a[i]) && a[i].pose && !cutAt(i);
    // Each frame's worst bone first; then only a frame whose snap is larger (in degrees)
    // than both its neighbours' is reported, so a step (which also leaves the frame before
    // it half the step off the path) is one finding, at the frame it happened.
    const cand = [];
    for (let i = 1; i < frames.length - 1; i++) {
      if (!ok(i - 1) || !ok(i) || !ok(i + 1)) continue;
      let worst = null;
      for (const bone of Object.keys(a[i].pose).sort()) {
        const q0 = a[i - 1].pose[bone], q1 = a[i].pose[bone], q2 = a[i + 1].pose[bone];
        if (!q0 || !q1 || !q2) continue;
        const s = quatAngleDeg(q0, q1), sNext = quatAngleDeg(q1, q2);
        const sPrev = ok(i - 2) && a[i - 2].pose[bone] ? quatAngleDeg(a[i - 2].pose[bone], q0) : null;
        const stepRatio = s / Math.max(th.POSE_EPS_DEG, sNext, sPrev ?? 0);
        // A path passes through the midpoint of its neighbours unless it turns: a joint that
        // reverses between samples (a knee at heel strike, sampled at 30 Hz) leaves the frame
        // off the midpoint by at most about half a step. So the frame's distance off that
        // midpoint is compared with the steps just outside it (i-2 to i-1, i+1 to i+2), which
        // a one-frame defect at i does not touch: a pop on a still or slow joint is many times
        // those; a sampled corner is not.
        const off = quatAngleDeg(q1, nlerp(q0, q2, 0.5));
        const sOut = ok(i + 2) && a[i + 2].pose[bone] ? quatAngleDeg(q2, a[i + 2].pose[bone]) : null;
        const spikeRatio = sPrev == null && sOut == null ? 0 : off / Math.max(th.POSE_EPS_DEG, sPrev ?? 0, sOut ?? 0);
        for (const [kind, size, ratio] of [['step', s, stepRatio], ['spike', off, spikeRatio]]) {
          if (!(size > th.POSE_FLOOR_DEG) || !(ratio >= th.POSE_REVIEW_RATIO)) continue;
          if (!worst || size > worst.deg) worst = { bone, kind, deg: size, ratio };
        }
      }
      cand[i] = worst;
    }
    for (let i = 1; i < frames.length - 1; i++) {
      const worst = cand[i];
      if (!worst || (cand[i - 1]?.deg ?? 0) > worst.deg || (cand[i + 1]?.deg ?? 0) >= worst.deg) continue;
      // An error is sudden (POSE_RATIO) AND faster than T-4379 lets a walking joint move in a
      // frame; a sudden step that a real joint could make (a knee loading at heel strike,
      // sampled at 30 Hz) is shown for review instead.
      const limit = (th.POSE_ERROR_DEG_S * (1 + Math.max(0, Math.min(1, a[i].gait?.run ?? 0)))) / (hz || 30);
      add('pose', worst.ratio >= th.POSE_RATIO && worst.deg > limit ? 'error' : 'review', i, id, `${worst.bone} ${worst.kind} of ${worst.deg.toFixed(1)} deg, ${worst.ratio.toFixed(1)}x its neighbours`,
        { bone: worst.bone, kind: worst.kind, deg: round(worst.deg, 2), ratio: round(worst.ratio, 2) },
        (k) => ({ row: brief(a[k], worst.bone) }));
    }
  }

  // ── churn: a dropped page made resident again within the window ──────────────────────
  if (frames.some((fr) => 'page' in fr)) {
    const dropped = new Map();
    const changes = [];
    let last = frames[0]?.page ?? null;
    for (let i = 1; i < frames.length; i++) {
      const now = frames[i].page ?? null, t = frames[i].t;
      if (now === last) continue;
      if (last != null) dropped.set(last, t);
      changes.push(t);
      while (changes.length && t - changes[0] > th.CHURN_WINDOW_S) changes.shift();
      const back = now != null && dropped.has(now) ? t - dropped.get(now) : null;
      const pick = (k) => ({ page: frames[k].page ?? null });
      if (back != null && back < th.CHURN_WINDOW_S) {
        add('churn', 'error', i, 'page', `page made resident again ${back.toFixed(2)} s after it was dropped`, { page: now, after_s: round(back, 3) }, pick);
      } else if (changes.length > th.CHURN_REVIEW_CHANGES) {
        add('churn', 'review', i, 'page', `${changes.length} page changes within ${th.CHURN_WINDOW_S} s`, { page: now, changes: changes.length }, pick);
        changes.length = 0;
      }
      last = now;
    }
  }

  // ── substitution: a look changing while drawn and near; a tier change is review ──────
  for (const id of ids) {
    const a = rows.get(id);
    for (let i = 1; i < frames.length; i++) {
      const p = a[i - 1], s = a[i];
      if (!drawn(p) || !drawn(s) || cutAt(i)) continue;
      if (Math.min(p.d ?? 0, s.d ?? 0) >= th.SUB_NEAR_M) continue;
      const pick = (k) => ({ row: brief(a[k]) });
      if (p.look != null && s.look != null && p.look !== s.look) {
        add('substitution', 'error', i, id, `look changed while drawn: ${p.look} > ${s.look}`, { from: p.look, to: s.look, d: round(s.d ?? null, 1) }, pick);
      } else if (p.tier != null && s.tier != null && p.tier !== s.tier) {
        add('substitution', 'review', i, id, `tier handoff while drawn: ${p.tier} > ${s.tier}`, { from: p.tier, to: s.tier, d: round(s.d ?? null, 1) }, pick);
      }
    }
  }

  // ── timing: the trace's clock, then each walking gait's phase ────────────────────────
  for (let i = 1; i < frames.length; i++) {
    const dt = frames[i].t - frames[i - 1].t;
    const bad = !(dt > 0) || (hz && Math.abs(dt * hz - 1) > th.TIMING_TOL);
    if (bad) add('timing', 'error', i, 'clock', !(dt > 0) ? 'the clock stood still or ran back' : `frame took ${(dt * 1000).toFixed(2)} ms, not ${(1000 / hz).toFixed(2)}`,
      { dt_s: round(dt) }, () => ({}));
  }
  for (const id of ids) {
    const a = rows.get(id);
    for (let i = 1; i < frames.length; i++) {
      const p = a[i - 1]?.gait, s = a[i]?.gait;
      if (!p || !s || !drawn(a[i]) || cutAt(i) || p.mode !== 'walk' || s.mode !== 'walk' || !(p.weight >= 0.999) || !(s.weight >= 0.999)) continue;
      if (!Number.isFinite(p.phase) || !Number.isFinite(s.phase)) continue;
      const adv = mod1(s.phase - p.phase);
      const back = adv > 0.5;
      if (back || adv > th.PHASE_MAX_CYCLE) {
        add('timing', 'error', i, id, back ? `gait phase ran back ${((1 - adv) * 100).toFixed(1)} % of a cycle` : `gait phase skipped ${(adv * 100).toFixed(1)} % of a cycle in a frame`,
          { advance: round(back ? adv - 1 : adv, 4) }, (k) => ({ gait: a[k]?.gait ?? null }));
      }
    }
  }

  findings.sort((x, y) => (x.f - y.f) || x.class.localeCompare(y.class) || String(x.id).localeCompare(String(y.id)));
  const errors = findings.filter((x) => x.severity === 'error'), review = findings.filter((x) => x.severity === 'review');
  const count = (list) => Object.fromEntries(CLASSES.map((c) => [c, list.filter((x) => x.class === c).length]));
  const result = { source: trace.source ?? null, hz, frames: frames.length, people: ids.length, thresholds: th,
    counts: { errors: count(errors), review: count(review) }, errors, review };
  result.digest = digest(JSON.stringify({ counts: result.counts, errors, review }));
  return result;
}

/** FNV-1a, 32-bit, hex: a stable fingerprint of a result (Node and browser alike). */
export function digest(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** The ratchet: every error class at or under its baseline count. Returns the lines that broke it. */
export function overBaseline(counts, baseline) {
  const over = [];
  for (const c of CLASSES) {
    const now = counts[c] ?? 0, was = baseline?.[c] ?? 0;
    if (now > was) over.push(`${c}: ${now} errors, baseline ${was}`);
  }
  return over;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.error('usage: people_motion_classify.mjs <trace.json> [--json]'); process.exit(2); }
  const fs = await import('node:fs');
  const result = classifyTrace(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (flag === '--json') console.log(JSON.stringify(result, null, 1));
  else {
    console.log(`${result.frames} frames, ${result.people} people, digest ${result.digest}`);
    for (const c of CLASSES) console.log(`  ${c.padEnd(13)} errors ${result.counts.errors[c]}  review ${result.counts.review[c]}`);
    for (const x of result.errors.slice(0, 20)) console.log(`  ERROR ${x.class} ${x.id} f${x.f}: ${x.rule}`);
  }
}
