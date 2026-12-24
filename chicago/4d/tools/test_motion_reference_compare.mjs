#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4312 (People H27): the motion comparison harness measures what it says it measures.
//
//   node tools/test_motion_reference_compare.mjs
//
// The pure pieces on made-up series whose answers are known: contact states and their
// transitions, pairing declared markers with measured ones to the frame (and refusing a
// two-frame miss), the phase curve, a loop's closure (a clip whose last key differs is
// caught; acos noise on identical keys is not), the cycle-wrap continuity rule, and the
// committed-file comparison's tolerances. Then the drop-in path end to end: a reference
// clip entry pointing at a GLB on the shared rig is measured on its own body, the solver is
// driven on that same body beside it, and a reference whose markers are moved two frames is
// reported as out of alignment.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  contactStates, transitions, alignEvents, phaseCurve, rms, quatAngleDeg, wrapContinuity, diff,
  clipClosure, loadModules, buildComparison, FRAME_S,
} from './motion_reference_compare.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Contacts: low AND still. A low swing (fast) and a still foot in the air (high) are not contact.
{
  const rows = [{ h: 0.02, v: 2 }, { h: 0.004, v: 1.0 }, { h: 0.003, v: 0.01 }, { h: 0, v: 0 }, { h: 0.005, v: 0.05 }, { h: 0.03, v: 0.01 }, { h: 0.01, v: 3 }];
  assert.deepEqual(contactStates(rows), [false, false, true, true, true, false, false]);
  assert.deepEqual(transitions(contactStates(rows)), { strike: [2], off: [5] });
  console.log('contact states and transitions: PASS');
}

// Markers: within one frame passes; two frames is reported as two; a missing partner is unmatched.
{
  assert.deepEqual(alignEvents([10, 50], [11, 50]), { worst_frames: 1, paired: 2, unmatched: 0 });
  assert.deepEqual(alignEvents([10, 50], [12, 49]), { worst_frames: 2, paired: 2, unmatched: 0 });
  assert.deepEqual(alignEvents([10, 90], [10]), { worst_frames: null, paired: 1, unmatched: 1 });
  console.log('marker alignment to the frame: PASS');
}

// Phase curve: a known periodic signal comes back in 21 bins, closed.
{
  const samples = [];
  for (let k = 0; k < 20; k++) for (const d of [-0.02, -0.01, 0, 0.01, 0.02]) samples.push({ c: (k / 20 + d + 1) % 1, y: k });
  const curve = phaseCurve(samples);
  assert.equal(curve.length, 21);
  assert.equal(curve[0], curve[20]);
  for (let k = 1; k < 20; k++) assert.ok(Math.abs(curve[k] - k) < 1e-9, `bin ${k}: ${curve[k]}`);
  assert.equal(rms([1, 2, 3], [1, 2, 3]), 0);
  assert.ok(Math.abs(rms([0, 0], [3, 4]) - Math.sqrt(12.5)) < 1e-12);
  console.log('phase curve and rms: PASS');
}

// Quaternion angle: identical keys read zero (acos on a float32 dot read 0.03 deg); 10 deg reads 10.
{
  const q = new Float32Array([0.1234567, -0.3456789, 0.2345678, 0.9]);
  const n = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= n;
  assert.equal(quatAngleDeg([...q], [...q]), 0);
  const h = 5 * Math.PI / 180;
  assert.ok(Math.abs(quatAngleDeg([0, 0, 0, 1], [Math.sin(h), 0, 0, Math.cos(h)]) - 10) < 1e-9);
  assert.ok(Math.abs(quatAngleDeg([0, 0, 0, 1], [0, 0, 0, -1])) < 1e-9, 'q and -q are one rotation');
  console.log('quaternion angle in doubles: PASS');
}

// Clip closure, on real three tracks: a closed loop passes, a last key 2 degrees off is caught.
{
  const { THREE } = await loadModules();
  const h = 1 * Math.PI / 180;
  const closed = new THREE.AnimationClip('loop', 1, [new THREE.QuaternionKeyframeTrack('b.quaternion', [0, 0.5, 1],
    [0, 0, 0, 1, Math.sin(h), 0, 0, Math.cos(h), 0, 0, 0, 1])]);
  const open = new THREE.AnimationClip('loop', 1, [new THREE.QuaternionKeyframeTrack('b.quaternion', [0, 0.5, 1],
    [0, 0, 0, 1, Math.sin(h), 0, 0, Math.cos(h), Math.sin(h), 0, 0, Math.cos(h)])]);
  assert.equal(clipClosure(THREE, closed).first_last_rotation_deg, 0);
  assert.ok(Math.abs(clipClosure(THREE, open).first_last_rotation_deg - 2) < 1e-4);
  console.log('loop closure: PASS');
}

// Wrap continuity: a cycle whose wrap frame jumps more than anything else in it fails.
{
  const smooth = [], jumpy = [];
  for (let i = 0; i < 240; i++) {
    const c = (i % 60) / 60;
    smooth.push({ c, jump: 2 + Math.sin(c * 2 * Math.PI) });
    jumpy.push({ c, jump: c === 0 ? 9 : 2 + Math.sin(c * 2 * Math.PI) });
  }
  assert.equal(wrapContinuity(smooth).pass, true);
  const bad = wrapContinuity(jumpy);
  assert.equal(bad.pass, false);
  assert.ok(bad.hitch_deg > 6, `hitch ${bad.hitch_deg}`);
  console.log('wrap continuity and hitches: PASS');
}

// The committed-file comparison: inside a metric's tolerance is equal, past it is a difference.
{
  assert.deepEqual(diff({ speed_m_s: 1.203 }, { speed_m_s: 1.2 }), []);
  assert.equal(diff({ speed_m_s: 1.21 }, { speed_m_s: 1.2 }).length, 1);
  assert.equal(diff({ markers: { within_one_frame: false } }, { markers: { within_one_frame: true } }).length, 1);
  assert.equal(diff({ a: 1 }, { a: 1, b: 2 }).length, 1, 'a field gone is a difference');
  console.log('committed-file tolerances: PASS');
}

// The drop-in path: a reference clip on the shared rig in its own GLB.
{
  const manifest = JSON.parse(fs.readFileSync(path.join(APP, 'data/humans/motion_library/manifest.json'), 'utf8'));
  const walk = manifest.clips.find((c) => c.id === 'embedded_walk');
  const file = 'assets/humans/web/bardwell_otis_1835.lod0.glb';
  const reference = (id, shift) => ({
    ...walk, id, kind: 'reference', status: 'candidate', clip_name: 'walk', embedded: undefined,
    source: { type: 'licensed_dataset', citation: 'test stand-in (the project walk in its own file)', file },
    solver_profile: { sex: 'male', age: 30 },
    contacts: { basis: 'test', markers: {
      l: { touchdown_s: (walk.contacts.markers.l.touchdown_s + shift) % 1.2, toe_off_s: (walk.contacts.markers.l.toe_off_s + shift) % 1.2 },
      r: { touchdown_s: (walk.contacts.markers.r.touchdown_s + shift) % 1.2, toe_off_s: (walk.contacts.markers.r.toe_off_s + shift) % 1.2 } } },
  });
  const profile = manifest.profiles.find((p) => p.id === 'walk_slow');
  const m = { ...manifest, profiles: [{ ...profile, comparison: { ...profile.comparison, bodies: profile.comparison.bodies.slice(0, 1),
    clips: ['ref_asis', 'ref_late'] } }], clips: [reference('ref_asis', 0), reference('ref_late', 6 * FRAME_S)] };
  const rep = await buildComparison(m);
  const [asis, late] = rep.profiles[0].reference_clips;
  assert.equal(asis.clip_id, 'ref_asis');
  assert.ok(asis.closure.pass, 'the stand-in loop closes');
  assert.ok(asis.markers.paired >= 6, `paired ${asis.markers.paired}`);
  assert.ok(asis.procedural_same_body?.markers, 'the solver ran on the reference body');
  assert.ok(Math.abs(asis.procedural_same_body.speed_m_s - walk.speed_m_s) < 0.01, 'at the reference clip speed');
  assert.ok(asis.solver_wins.length >= 3 && asis.solver_vs_reference.knee_curve_rms_deg > 0);
  assert.ok(late.markers.worst_frames >= asis.markers.worst_frames + 4, `moved markers read ${late.markers.worst_frames} frames off`);
  assert.equal(late.markers.within_one_frame, false);
  console.log(`reference drop-in: measured on its own body (markers ${asis.markers.worst_frames} frame(s), moved ones ${late.markers.worst_frames}), solver beside it: PASS`);
}
console.log('motion reference comparison: PASS');
