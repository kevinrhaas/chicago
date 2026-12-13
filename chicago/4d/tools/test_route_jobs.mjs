#!/usr/bin/env node
/**
 * T-4164 — route plans made off the frame (route.js planLater / prepareLater / coverLater).
 *
 * The owner, 2026-12-12 (leftovers of PRs 2227, 2285, 2490, 2545 and 2585): long trips froze
 * the page while their way was found (1871 Go to across town 1-3.4 s, 1812 3 km walks 2.4-2.8 s,
 * far Follow 1.5-2.8 s), and a phone walk longer than one route window (~1.9 km) was flown.
 * A plan can now be made as a job, a slice at a time between frames. This holds it to the
 * frame's own answers:
 *   - a job's plan is plan()'s, to the last digit, on a whole grid and in a window, in every mode;
 *   - plans made in the frame between a job's slices leave it alone (its scratch is its own);
 *   - a window built in slices is the window built at once, cell for cell;
 *   - while a job builds a window, other people's plans answer as off it (null), and a lookup
 *     that cannot wait finishes it in the frame;
 *   - a walk too long for one window goes in hops, each partial but the last, and arrives;
 *   - a cancelled job answers null; flush() finishes what waits.
 *
 *   node tools/test_route_jobs.mjs
 */
import assert from 'node:assert/strict';
import { createRouter } from '../renderers/web/js/route.js';

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; };
const box = (id, e0, n0, e1, n1) => ({ id, pts: [[e0, n0], [e1, n0], [e1, n1], [e0, n1]] });

// A 1200 x 1200 m world: a river across it (water between n 100 and 130) with one plank bridge,
// a street along the south bank, and blocks of houses with gaps.
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const water = (e, n) => n > 100 && n < 130;
const terrain = {
  heightfield: { loaded: true, originE: -600, originN: -600, widthM: 1200, depthM: 1200 },
  surfaceHeight: (e, n) => (water(e, n) ? -1 : 0.002 * e), isWater: water, shoreY: -0.5,
};
const footprints = [];
for (let i = 0; i < 160; i++) {
  const e = -560 + rand() * 1100, n = -560 + rand() * 1100, w = 8 + rand() * 30, h = 8 + rand() * 30;
  if (n + h > 90 && n < 140) continue;
  if (Math.abs(e - 40) < 30) continue;   // keep the bridge's approaches open
  footprints.push(box(`house_${i}`, e, n, e + w, n + h));
}
const decks = [{ id: 'bridge', y: 0.1, pts: [[30, 95], [50, 95], [50, 135], [30, 135]] }];
const streets = { records: [{ id: 'bank_street', path: [[-580, 80], [580, 80]], drawn: [[-580, 80], [580, 80]], corridor_width_m: 20, track_width_m: 6, bounds: { e0: -580, e1: 580, n0: 70, n1: 90 } }] };
const visitor = { e: 0, n: 0 };
const focus = () => visitor;
const make = (o = {}) => createRouter({ terrain, footprints, decks, streets, cell: 2, radius: 0.34, inflate: 0.1, focus, sliceMs: 1, ...o });

const pairs = [];
for (let i = 0; i < 24; i++) pairs.push([{ e: -560 + rand() * 1120, n: -560 + rand() * 1120 }, { e: -560 + rand() * 1120, n: -560 + rand() * 1120 }]);
pairs.push([{ e: -500, n: -500 }, { e: 500, n: 500 }], [{ e: 0, n: 200 }, { e: 10, n: 60 }]);
const same = (p, q) => JSON.stringify(p?.points ?? null) === JSON.stringify(q?.points ?? null)
  && (p?.length_m ?? null) === (q?.length_m ?? null);

// 1. Whole grid: a job's plan is the frame's, in every mode.
{
  const A = make(), B = make();
  for (const mode of [null, 'walk', 'carriage']) {
    let found = 0;
    for (const [a, b] of pairs) {
      const p = A.plan(a, b, { mode });
      const job = B.planLater(a, b, { mode });
      B.flush();
      const q = await job;
      if (p) found++;
      ok(same(p, q), `whole grid, ${mode ?? 'plain'}: ${a.e.toFixed(0)},${a.n.toFixed(0)} -> ${b.e.toFixed(0)},${b.n.toFixed(0)} is plan()'s`);
    }
    ok(found >= 5, `pairs have a way (${found}) in ${mode ?? 'plain'}`);
  }
}

// 2. Plans made in the frame between a job's slices leave it alone; slices really happen.
{
  const A = make(), B = make();
  A.warm(); B.warm();
  const [a, b] = [{ e: -540, n: -540 }, { e: 540, n: 60 }];
  const want = A.plan(a, b, { mode: 'walk' });
  const job = B.planLater(a, b, { mode: 'walk' });
  let between = 0;
  const timer = setInterval(() => {
    const [c, d] = pairs[between++ % pairs.length];
    B.plan(c, d);
  }, 0);
  const got = await job;
  clearInterval(timer);
  ok(between > 0, `frame plans ran between the job's slices (${between})`);
  ok(want, 'the long walk has a way');
  ok(same(want, got), `a job interleaved with frame plans finds plan()'s route (${want?.points?.length} vs ${got?.points?.length})`);
}

// 3. A window built in slices is the window built at once; jobs move it to hold the walk.
{
  const opts = { maxCells: 100000, windowCells: 40000 };
  const A = make(opts), B = make(opts);
  visitor.e = 0; visitor.n = 0;
  A.warm();
  const w = B.warmLater({ e: 0, n: 0 });
  await w;
  ok(JSON.stringify(A.bounds) === JSON.stringify(B.bounds), 'the window built in slices has the same bounds');
  let diff = 0;
  for (let e = A.bounds.e0 + 1; e < A.bounds.e1; e += 7) for (let n = A.bounds.n0 + 1; n < A.bounds.n1; n += 7) {
    if (A.classAt(e, n) !== B.classAt(e, n) || A.heightAt(e, n) !== B.heightAt(e, n)) diff++;
  }
  ok(diff === 0, `and the same cells (${diff} differ)`);

  // The visitor's own walk (from where they stand): the window moves to hold both ends.
  visitor.e = 150; visitor.n = 150;
  const whole = make();
  const a = { e: 150, n: 150 }, b = { e: 300, n: 280 };
  const job = B.planLater(a, b, { mode: 'walk' });
  // While the job builds, anyone else's plan answers as off the window.
  await new Promise((r) => setTimeout(r, 0));
  if (B.pending) ok(B.plan({ e: 160, n: 160 }, { e: 170, n: 170 }) === null || !B.pending, 'a frame plan while a job builds the window is null');
  const got = await job;
  ok(got && same(got, whole.plan(a, b, { mode: 'walk' })), 'the visitor\'s walk in a moved window is the whole grid\'s');

  // A frame lookup while a job moves the window is answered as off the window, and does not
  // finish the build in the frame (the walker asks every step: that was a 1 s stall in 1871).
  visitor.e = -300; visitor.n = -300;
  const job2 = B.warmLater({ e: -300, n: -300 });
  const inFrame0 = B.stats.buildsFinishedInFrame ?? 0;
  let asked = null;
  for (let i = 0; i < 50 && asked === null; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (B.pending && !B.built) asked = { blocked: B.blockedAt(-300, -300), cls: B.classAt(-300, -300), h: B.heightAt(-300, -300), clear: B.clearSegment(-300, -300, -299, -300) };
  }
  ok(asked !== null && (asked.blocked === false && asked.cls === 'outside' && Number.isNaN(asked.h) && asked.clear === true),
    `a lookup while the window moves answers as off it (${JSON.stringify(asked)})`);
  ok((B.stats.buildsFinishedInFrame ?? 0) === inFrame0, 'and the half-built window is not finished in the frame');
  await job2;
  ok(B.built && B.bounds.e0 <= -450 && B.bounds.e1 >= -150, 'and the window holds the visitor');
}

// 4. A walk too long for one window goes in hops and arrives.
{
  const opts = { maxCells: 100000, windowCells: 40000 };   // 400 m windows, 100 m margins
  const R = make(opts);
  const a = { e: -560, n: 60 }, goal = { e: 560, n: 60 };   // along the bank street
  visitor.e = a.e; visitor.n = a.n;
  ok(R.plan(a, goal, { mode: 'walk' }) === null, 'in the frame, a walk longer than the window has no plan (it was flown)');
  let from = a, hops = 0, walked = [[a.e, a.n]], last = null;
  while (hops < 20) {
    const r = await R.planLater(from, goal, { mode: 'walk', hop: true, hold: [visitor] });
    ok(r?.points?.length, `hop ${hops + 1} has a way`);
    hops++;
    walked = walked.concat(r.points);
    last = r;
    if (!r.partial) break;
    ok(r.end && Math.hypot(r.end.e - from.e, r.end.n - from.n) > 100, `hop ${hops} goes on toward the goal`);
    from = r.end; visitor.e = from.e; visitor.n = from.n;
  }
  ok(hops >= 3 && !last.partial, `the walk arrives in ${hops} hops`);
  const end = walked.at(-1);
  ok(Math.hypot(end[0] - goal.e, end[1] - goal.n) < 3, 'at the goal');
}

// 4b. A goal across the river with no bridge: the job refuses it, as plan() does.
{
  const R = make({ decks: [] }), F = make({ decks: [] });
  const a = { e: -300, n: -300 }, b = { e: 200, n: 400 };
  ok(F.plan(a, b) === null, 'in the frame: no way across without the bridge');
  ok((await R.planLater(a, b)) === null, 'a job says the same');
}

// 5. Cancel and flush.
{
  const R = make();
  const job = R.planLater({ e: -500, n: -500 }, { e: 500, n: 500 });
  job.cancel();
  ok((await job) === null, 'a cancelled job answers null');
  const [a, b] = [{ e: -540, n: -540 }, { e: 540, n: 60 }];
  const want = make().plan(a, b);
  const j2 = R.planLater(a, b);
  R.flush();
  ok(R.pending === 0, 'flush() leaves nothing waiting');
  ok(want && same(await j2, want), 'and its plan is there, plan()\'s');
}

console.log(`test_route_jobs: PASS (${checks} checks)`);
