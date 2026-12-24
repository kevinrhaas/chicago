#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4576: the state buildings' turned profiles. A dome keeps every section its builder
// gave it, bends only the runs between them, never swells past them and closes level.
import assert from 'node:assert/strict';
const { turned, sidesFor } = await import('../renderers/web/js/state-turned-1893.js');

// The Arkansas dome and the Montana glass dome, as their builders give them.
const domes = [
  [4.2, [[1, 10.36], [.85, 11.19, 'a'], [.51, 11.82, 'b'], [0, 12.04, 'c']]],
  [3.35, [[1.03, 9.09, 'w'], [.86, 10.35, 'a'], [.52, 11.2, 'b'], [0, 11.58, 'c']]],
  [7.8, [[1, 11.06], [.93, 11.53, 'a'], [.68, 12.18, 'b'], [0, 12.73, 'c']]],
];
for (const [r, sections] of domes) {
  assert.equal(turned(r, 1, sections), sections, 'one step is the builder\'s own loft');
  for (const steps of [2, 3, 4]) {
    const out = turned(r, steps, sections);
    assert.equal(out.length, (sections.length - 1) * steps + 1);
    sections.forEach((s, i) => assert.equal(out[i * steps], s, 'section kept'));
    for (let i = 1; i < out.length; i++) {
      const [k, y, c] = out[i], run = sections[Math.ceil(i / steps)];
      assert.equal(c, run[2], 'a piece wears its run\'s finish');
      assert.ok(Number.isFinite(k) && Number.isFinite(y));
      assert.ok(y > out[i - 1][1], 'levels rise');
      assert.ok(k <= out[i - 1][0] + .012, 'a dome never swells past the section below');
      if (i < out.length - 1) assert.ok(k > 0, 'only the last section is on the axis');
    }
    // Convex: each piece leans further in than the one below, so no ring is a kink outward.
    const lean = out.slice(1).map(([k, y], i) => Math.atan2(y - out[i][1], r * (out[i][0] - k)));
    for (let i = 1; i < lean.length; i++) assert.ok(lean[i] < lean[i - 1] + .09, 'no outward kink at ' + i);
    // It closes level: the crown piece is flatter than the straight run it replaced.
    const [a, b] = sections.slice(-2);
    assert.ok(lean.at(-1) < Math.atan2(b[1] - a[1], r * a[0]) * .75, 'level crown');
  }
}
// A finial keeps its point.
const spike = [[.5, 0], [1, .2, 'a'], [.6, .35, 'b'], [0, .6, 'c']];
const tip = turned(.2, 3, spike, true), ball = turned(.2, 3, spike);
const slope = (o) => (o.at(-1)[1] - o.at(-2)[1]) / (.2 * o.at(-2)[0]);
assert.ok(slope(tip) > 1.5 * slope(ball), 'tip stays pointed');
// A two-section loft has no curve to find.
assert.equal(turned(1, 4, spike.slice(0, 2)).length, 2);

for (const r of [.2, .4, 1, 3.35, 9]) {
  assert.equal(sidesFor(true, 6, r), 6, 'Light keeps the cheap count');
  const n = sidesFor(false, 6, r);
  assert.ok(n >= 12 && n <= 36 && n % 2 === 0, 'sides ' + n);
  assert.ok(n === 36 || 2 * Math.PI * r / n <= .36, 'facet under 36 cm');
}
assert.equal(sidesFor(false, 6, .3, 14), 14);
console.log('state turned profiles ok');
