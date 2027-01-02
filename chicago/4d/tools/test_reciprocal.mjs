// SPDX-License-Identifier: GPL-3.0-or-later
// T-4698. Straight, equal-speed approaches in empty space. These are control
// encounters at a notional gate, not a visitor count or a capture of the fair.
import assert from 'node:assert/strict';
import { createHumanSpacing, sharedClearance, BODY_R_M, PASS_M } from '../renderers/web/js/human-spacing.js';

const a = { we:0, wn:1.3 }, b = { we:0, wn:-1.3 };
const ab = sharedClearance(0, 3, a, b), ba = sharedClearance(0, -3, b, a);
assert.ok(ab.ne > 0 && ba.ne < 0 && ab.limit > 0 && ab.limit === ba.limit);
// T-4701. Leave time to respond to a turn, but never ask for more
// than half the head-on clearance over the existing 350 ms floor.
assert.ok(Math.abs(ab.limit - PASS_M / (2 * (ab.t - 0.12))) < 1e-9);
assert.ok(Math.abs(sharedClearance(0, 0.5, a, b).limit - PASS_M / (2 * 0.35)) < 1e-9);
assert.equal(sharedClearance(0, -3, a, b), null, 'parting');
assert.equal(sharedClearance(1.2, 3, a, b), null, 'already clear');
assert.equal(sharedClearance(0, 3, a, a), null, 'same pace');
assert.equal(sharedClearance(0, 6, a, b), null, 'beyond horizon');

function run(enabled, count, fps, phase, party = null, blockedAt = null) {
  const dt = 1 / fps, speed = 1.3;
  const actors = Array.from({ length:count }, (_, i) => {
    const angle = i * Math.PI * 2 / count, distance = 4 + phase * i;
    const fe = Math.sin(angle), fn = Math.cos(angle);
    return { id:String(i), root:{ visible:true }, state:'walking', inRange:true,
      heading:360 * i / count, yields:true, paceK:1, walkSpeed:speed, party,
      e:-fe * distance, n:-fn * distance, fe, fn, sign:0, wait:0 };
  });
  const pass = createHumanSpacing({ humans:{ actors }, reciprocal:enabled == null ? null : () => enabled, blockedAt });
  let closest = Infinity, shares = 0, freezes = 0, flips = 0, frames = 0;
  for (; frames < fps * 12; frames++) {
    for (const w of actors) {
      w.e += speed * dt * w.fe * w.paceK;
      w.n += speed * dt * w.fn * w.paceK;
    }
    pass.update(dt);
    shares += pass.stats.reciprocal ?? 0;
    for (const w of actors) {
      const sign = Math.abs(w.steer) < 5 ? 0 : Math.sign(w.steer);
      if (sign && w.sign && sign !== w.sign) flips++;
      if (sign) w.sign = sign;
      w.wait = w.paceK < 0.1 ? w.wait + 1 : 0;
      if (w.wait === fps) freezes++;
      for (const v of actors) if (w.id < v.id) {
        const p = pass.where(w), q = pass.where(v);
        closest = Math.min(closest, Math.hypot(p.e - q.e, p.n - q.n));
      }
    }
    if (actors.every(w => w.e * w.fe + w.n * w.fn > 3)) break;
  }
  return { closest:+closest.toFixed(3), freezes, flips, shares, seconds:+(frames / fps).toFixed(3) };
}
assert.deepEqual(run(null,3,30,0),run(false,3,30,0));
assert.equal(run(true,2,30,0,'family').shares,0);
// T-4742. On open ground only: between house fronts the original avoidance, step for step.
const front = (e, n) => Math.abs(e) > 1.4 && Math.abs(n) > 1.4;
const byWall = run(true,4,30,0.15,null,front);
assert.equal(byWall.shares,0);
assert.deepEqual(byWall,run(false,4,30,0.15,null,front));
assert.ok(run(true,4,30,0.15,null,(e, n) => e > 30).shares > 0);
let improved = 0, oldFlips = 0, newFlips = 0;
for (const fps of [30,60]) for (const n of [3,4]) for (const phase of [0,0.15]) {
  const before = run(false,n,fps,phase), after = run(true,n,fps,phase);
  assert.ok(after.shares > 0);
  assert.ok(after.closest >= 2*BODY_R_M);
  assert.equal(after.freezes,0);
  assert.ok(after.seconds <= before.seconds + 1/fps);
  // In particular, the staggered four-way at 60 Hz used to lose 36 mm.
  assert.ok(after.closest >= before.closest, JSON.stringify({ fps, n, phase, before, after }));
  if (after.closest > before.closest) improved++;
  oldFlips += before.flips;
  newFlips += after.flips;
  console.log(JSON.stringify({fps,n,phase,before,after}));
}
assert.ok(improved >= 5 && newFlips < oldFlips);
console.log('reciprocal: increased minimum separation in ' + improved + '/8 controls, ' + oldFlips + ' to ' + newFlips + ' steering reversals');

// Sample slower and faster frames separately. Require room for two bodies
// and actual progress. Clearance relative to the original can vary here.
for (const fps of [24,25,120]) for (const n of [3,4]) for (const phase of [0,0.15]) {
  const before = run(false,n,fps,phase), after = run(true,n,fps,phase);
  assert.ok(after.closest >= 2*BODY_R_M);
  assert.equal(after.freezes,0);
  assert.ok(after.seconds < 12);
  if (fps <= 25) assert.deepEqual(after,before);
  else assert.ok(after.shares > 0);
  console.log(JSON.stringify({fps,n,phase,before,after}));
}
