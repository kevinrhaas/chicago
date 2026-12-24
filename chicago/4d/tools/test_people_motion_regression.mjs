// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44). The motion classifier proves itself on fixtures: one synthetic defect
// of each class injected into an otherwise clean walking trace must be caught, as the right
// class and severity, at the frame it was put in, with that frame's neighbours saved; the
// art-review cases (a low swing in H04's 8 mm band, a two-frame brush, a tier handoff, a
// jerk a real joint could make) must stay review and never become errors; and three clean
// repeats must agree with each other and find nothing, at 30, 60 and 120 Hz. Contact covers
// carried things as well as bodies: a leg through the stick in the hand (`prop`), the stick
// out of the fist for three frames and a one-frame jump out of it (`grip`), with a two-frame
// graze and two frames of slack in the fist kept for review.
//
//   node tools/test_people_motion_regression.mjs
import assert from 'node:assert/strict';
import { classifyTrace, CLASSES, TH, overBaseline, quatAngleDeg } from './people_motion_classify.mjs';
import { cleanTrace, INJECT, STICK } from './people_motion_fixtures.mjs';

const ERRORS = ['slip', 'contact', 'contactProp', 'contactGrip', 'contactGripPop', 'poseSpike', 'poseStep', 'churn', 'substitution', 'timingClock', 'timingPhase'];
const REVIEWS = ['bandSwing', 'brush', 'propBrush', 'gripSlack', 'poseJerk', 'tierHandoff'];
// Which contact kind each contact injector must be caught as.
const KIND = { contact: 'body', contactProp: 'prop', contactGrip: 'grip', contactGripPop: 'grip', brush: 'body', propBrush: 'prop', gripSlack: 'grip' };
assert.deepEqual([...ERRORS, ...REVIEWS].sort(), Object.keys(INJECT).sort(), 'every injector is exercised');
// Every class has at least one injected error.
assert.deepEqual(CLASSES.filter((c) => !ERRORS.some((k) => k.startsWith(c))), [], 'a class with no injected defect');

assert.equal(Math.round(quatAngleDeg([0, 0, 0, 1], [Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8)])), 45);

for (const hz of [30, 60, 120]) {
  // The clean walk measures the carried stick every frame (so its clean result is not empty by default).
  for (const fr of cleanTrace({ seed: 7, hz }).frames) {
    for (const kind of ['prop', 'grip']) assert.equal(fr.contacts.filter((c) => c.kind === kind && c.b === STICK).length, 1, `${hz} Hz f${fr.f}: no ${kind} contact for the stick`);
  }
  // Three clean repeats agree, byte for byte, and find nothing.
  const clean = [1, 2, 3].map(() => classifyTrace(cleanTrace({ seed: 7, hz })));
  for (const r of clean) {
    assert.equal(r.errors.length, 0, `${hz} Hz clean: ${r.errors.map((x) => x.rule).join('; ')}`);
    assert.equal(r.review.length, 0, `${hz} Hz clean review: ${r.review.map((x) => x.rule).join('; ')}`);
  }
  assert.equal(new Set(clean.map((r) => JSON.stringify(r))).size, 1, `${hz} Hz: three clean repeats disagree`);
  // Other walkers (other seeds) are clean too: no false positive tied to one seed.
  for (const seed of [11, 12, 13]) assert.equal(classifyTrace(cleanTrace({ seed, hz })).errors.length, 0, `${hz} Hz seed ${seed} clean`);

  for (const name of ERRORS) {
    const { trace, expect } = INJECT[name]({ seed: 7, hz });
    const r = classifyTrace(trace);
    assert.equal(r.errors.length, 1, `${hz} Hz ${name}: ${r.errors.length} errors (${r.errors.map((x) => `${x.class} f${x.f} ${x.rule}`).join('; ')})`);
    const [e] = r.errors;
    assert.equal(e.class, expect.class, `${hz} Hz ${name}: class`);
    assert.equal(e.severity, 'error');
    assert.equal(e.id, expect.id, `${hz} Hz ${name}: who`);
    assert.equal(e.f, expect.f, `${hz} Hz ${name}: frame`);
    if (expect.bone) assert.equal(e.bone, expect.bone, `${hz} Hz ${name}: bone`);
    if (KIND[name]) assert.equal(e.kind, KIND[name], `${hz} Hz ${name}: contact kind`);
    assert.equal(r.review.length, 0, `${hz} Hz ${name}: no review items besides (${r.review.map((x) => x.rule).join('; ')})`);
    // The failing frame and its neighbours, with what it was judged on.
    assert.deepEqual(e.frames.map((x) => x.f), Array.from({ length: 2 * TH.NEIGHBOURS + 1 }, (_, k) => e.f - TH.NEIGHBOURS + k), `${hz} Hz ${name}: neighbours`);
    assert.equal(e.frames.filter((x) => x.failing).length, 1);
    assert.equal(e.frames[TH.NEIGHBOURS].failing, true);
    // The ratchet sees it.
    assert.deepEqual(overBaseline(r.counts.errors, classifyTrace(cleanTrace({ seed: 7, hz })).counts.errors), [`${expect.class}: 1 errors, baseline 0`]);
    if (hz === 30) console.log(`injected ${name}: caught as ${e.class} ${e.severity}, ${e.id} at frame ${e.f} (${e.rule})`);
  }
  for (const name of REVIEWS) {
    const { trace, expect } = INJECT[name]({ seed: 7, hz });
    const r = classifyTrace(trace);
    assert.equal(r.errors.length, 0, `${hz} Hz ${name} must stay review: ${r.errors.map((x) => x.rule).join('; ')}`);
    const hit = r.review.filter((x) => x.class === expect.review && x.id === expect.id);
    assert(hit.length >= 1, `${hz} Hz ${name}: not shown for review`);
    assert(hit.every((x) => x.frames.some((y) => y.failing)));
    if (KIND[name]) assert(hit.every((x) => x.kind === KIND[name]), `${hz} Hz ${name}: contact kind`);
    if (hz === 30) console.log(`art review ${name}: shown as ${expect.review} review (${hit[0].rule}), no error`);
  }
}

// A slip in the loaded stance is found through H04's phases: the same drift on a shoe
// classified as swinging would be review, and in an unclassified blend never an error.
{
  const { trace } = INJECT.slip({ seed: 7, hz: 30 });
  for (const fr of trace.frames) for (const p of fr.people) for (const s of ['l', 'r']) if (p.feet[s].interval === 'loaded') p.feet[s].interval = 'unclassified';
  const r = classifyTrace(trace);
  assert.equal(r.counts.errors.slip, 0, 'travel outside a classified stance is never an error');
}
console.log('T-4329 motion classes: one injected defect of each class (and of each contact kind: body, prop through body, prop out of the hand) caught at its frame with neighbours; art review kept separate; three clean repeats agree at 30, 60, 120 Hz: PASS');
