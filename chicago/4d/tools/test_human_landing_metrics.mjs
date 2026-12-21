// SPDX-License-Identifier: GPL-3.0-or-later
// T-4313 (People H28). tools/human_landing_metrics.mjs on built shoe rows: a clean step, a
// landing that skims in, a stance that drifts, a toe lifting steeply through the band, a low
// swing that never lands, and the penetration percentiles. Each must be measured, judged
// against LIMITS and, for the old 8 mm window's flags, sorted into confirmed or false positive.
import assert from 'node:assert/strict';
import { summarizeContacts } from './human_walk_contacts.mjs';
import { landingReport, stepsOf, penetration, LIMITS, SKIM } from './human_landing_metrics.mjs';

const HZ = 60, dt = 1 / HZ;
const mm = (x) => x / 1000;
const interval = (prev, phase) => (prev && prev !== phase ? 'transition' : phase);

/** Rows for the right foot from [phase, min height mm, travel mm or null] frames; the left foot stands. */
function rows(frames) {
  let prev = null;
  return frames.map(([phase, min, travel], i) => {
    const r = { phase, interval: interval(prev, phase), min_m: mm(min), travel_m: travel === null ? null : mm(travel) };
    prev = phase;
    return { t: (i + 1) * dt, r, l: { phase: 'loaded', interval: 'loaded', min_m: -0.001, travel_m: 0 } };
  });
}
const air = (n, h = 40) => Array.from({ length: n }, () => ['air', h, null]);
const stance = (n, travel = 0) => [
  ...Array.from({ length: 3 }, () => ['impact', 0.5, travel]),
  ...Array.from({ length: n }, () => ['loaded', -1, travel]),
  ...Array.from({ length: 4 }, () => ['push_off', -0.5, travel]),
];

// 1. Clean: the heel comes down steeply (7 -> 3 -> 0.5 mm over 2 and 1 mm), plants, holds, and
//    the toe lifts steeply away (0.5 -> 6 mm over 3 mm). No sweep anywhere, though the band saw travel.
{
  const R = rows([...air(5), ['near_swing', 7, null], ['near_swing', 3, 2], ...stance(20), ['near_swing', 6, 3], ...air(5)]);
  const [step] = stepsOf(R, 'r');
  assert.ok(step.landed && step.released, 'a whole step');
  assert.equal(step.landing_m, 0, 'a steep landing does not sweep');
  assert.ok(Math.abs(step.landing_band_m - mm(2)) < 1e-12, 'its in-band travel is kept');
  assert.equal(step.release_m, 0, 'a steep release does not sweep');
  assert.ok(Math.abs(step.release_band_m - mm(3)) < 1e-12);
  assert.equal(step.drift_m, 0);
  const rep = landingReport(R, summarizeContacts(R).review);
  assert.deepEqual(rep.failures, [], 'clean step passes');
}

// 2. The H04 case: the heel skims in a few millimetres up at walking pace (6.8, 5.5, 1.7 mm,
//    travelling 86, 48 and 45 mm), then stops dead. A confirmed landing sweep, and the old
//    window's flag over it is confirmed, not a false positive.
{
  const R = rows([...air(5), ['near_swing', 6.8, null], ['near_swing', 5.5, 86], ['near_swing', 1.7, 48], ...stance(20), ...air(5)]);
  const [step] = stepsOf(R, 'r');
  assert.ok(Math.abs(step.landing_m - mm(86 + 48)) < 1e-9, `skim ${step.landing_m}`);
  assert.ok(step.landing_peak_m_s > 5, 'peak speed in the band');
  const rep = landingReport(R, summarizeContacts(R).review);
  assert.ok(rep.failures.includes('landing sweep'));
  assert.ok(rep.flags.total >= 1 && rep.flags.list.every((f) => f.verdict === 'confirmed' && f.cause === 'landing_sweep'), JSON.stringify(rep.flags.by_cause));
}

// 3. A planted foot creeping 0.6 mm a frame through a 20-frame stance: 15+ mm, over the 10 mm line.
{
  const R = rows([...air(5), ['near_swing', 5, null], ['near_swing', 1, 1], ...stance(20, 0.6), ...air(5)]);
  const [step] = stepsOf(R, 'r');
  assert.ok(step.drift_m > LIMITS.stance_drift_m, `drift ${step.drift_m}`);
  assert.ok(step.loaded_drift_m > 0 && step.loaded_drift_m < step.drift_m, 'loaded part separate');
  const rep = landingReport(R, summarizeContacts(R).review);
  assert.ok(rep.failures.includes('stance drift'));
  assert.ok(rep.flags.list.some((f) => f.cause === 'stance_drift' && f.verdict === 'confirmed'));
}

// 4. A low swing passing through the band mid-swing, never landing: the old window flags it, it
//    is a false positive (a swing pass), and nothing fails.
{
  const R = rows([...stance(10), ...air(4), ['near_swing', 6, null], ['near_swing', 5, 8], ['near_swing', 6, 9], ...air(10), ['near_swing', 5, null], ['near_swing', 1, 1], ...stance(10)]);
  const rep = landingReport(R, summarizeContacts(R).review);
  assert.deepEqual(rep.failures, []);
  assert.equal(rep.flags.total, 1, JSON.stringify(rep.flags.list));
  assert.equal(rep.flags.list[0].verdict, 'false_positive');
  assert.equal(rep.flags.list[0].cause, 'swing_pass');
}

// 5. A toe dragged along the ground after toe-off (0.5 -> 1 -> 1.5 mm while moving 6 mm a frame): a release sweep.
{
  const R = rows([...air(3), ['near_swing', 4, null], ['near_swing', 1, 1], ...stance(10), ['near_swing', 1, 6], ['near_swing', 1.5, 6], ['near_swing', 2, 6], ...air(4)]);
  const [step] = stepsOf(R, 'r');
  assert.ok(Math.abs(step.release_m - mm(18)) < 1e-9, `release ${step.release_m}`);
  assert.ok(landingReport(R, summarizeContacts(R).review).failures.includes('release sweep'));
}

// 6. Penetration: nearest-rank p95 over frames within the band only; swing frames are not counted.
{
  const frames = [...air(10, 50)];
  for (let i = 0; i < 100; i++) frames.push(['loaded', -(i < 95 ? 1 : 7), 0]);
  const p = penetration(rows(frames), 'r');
  assert.equal(p.frames, 100);
  assert.ok(Math.abs(p.p95_m - mm(1)) < 1e-12 && Math.abs(p.max_m - mm(7)) < 1e-12, JSON.stringify(p));
  frames.push(...Array.from({ length: 10 }, () => ['loaded', -7, 0]));
  assert.ok(landingReport(rows(frames)).failures.includes('p95 penetration'));
}

// 7. Edges: a stance already under way when the record starts has no landing to judge; the skim
//    rule is a third of the travel.
{
  const R = rows([...stance(5), ...air(3)]);
  const [step] = stepsOf(R, 'r');
  assert.equal(step.landed, false);
  assert.ok(SKIM > 0.3 && SKIM < 0.34);
  assert.equal(landingReport(R).worst.landing_m, 0);
}
console.log('T-4313 landing metrics: steep and skimming landings, stance drift, swing passes, dragged and lifted toes, penetration percentiles: PASS');
