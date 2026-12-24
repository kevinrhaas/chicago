// SPDX-License-Identifier: GPL-3.0-or-later
// Run with node tools/test_human_fabric_solver.mjs. Physical invariants on
// small swatches isolate the solver from the body meshes and contact model.
import assert from 'node:assert/strict';
import { createFabricSolver } from '../renderers/web/js/human-fabric-solver.js';

function sheet(width, height) {
  const n = width * height;
  const rest = new Float32Array(n * 3), weights = new Float32Array(n);
  const limits = new Float32Array(n).fill(0.09), edges = [], bends = [];
  for (let i = 0; i < n; i++) {
    const x = i % width, y = Math.floor(i / width);
    rest[i * 3] = x * 0.04;
    rest[i * 3 + 1] = 1 - y * 0.04;
    weights[i] = y === 0 ? 0 : 1;
    if (x) edges.push(i, i - 1);
    if (y) edges.push(i, i - width);
    if (x && y) edges.push(i, i - width - 1);
    if (x < width - 1 && y) edges.push(i, i - width + 1);
    if (x > 1) bends.push(i, i - 2);
    if (y > 1) bends.push(i, i - 2 * width);
  }
  return { rest, weights, limits, edges: new Uint32Array(edges), bends: new Uint32Array(bends) };
}
const distance = (p, a, b) => Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);

// The top row is sewn on. Move it out and back, decelerating into a stop.
// The hem follows through before settling. The two diagonals resist shear.
function sweep(hz, material = 'linen') {
  const data = sheet(8, 12), { rest, edges } = data;
  const target = rest.slice(), fabric = createFabricSolver({ ...data, material });
  const p = fabric.positions;
  let stretch = 0;
  for (let f = 1; f <= hz; f++) {
    const travel = 0.16 * (1 - Math.cos(2 * Math.PI * f / hz));
    for (let j = 2; j < target.length; j += 3) target[j] = travel;
    assert.equal(fabric.step(1 / hz, target), p);
    assert.deepEqual(p.subarray(0, 24), target.subarray(0, 24), 'the waistband stays sewn on');
    for (let k = 0; k < edges.length; k += 2) {
      const a = 3 * edges[k], b = 3 * edges[k + 1];
      stretch = Math.max(stretch, distance(p, a, b) / distance(rest, a, b));
    }
  }
  const follow = p.at(-1);
  assert(follow < -0.004 && follow > -0.04, material + ' follows through at ' + hz + ' Hz');
  assert(stretch < 1.09, material + ' holds the weave and diagonals at ' + hz + ' Hz');
  for (let i = 0; i < 2 * hz; i++) fabric.step(1 / hz, target);
  assert(Math.abs(p.at(-1)) < 0.0001, 'the hem settles');
  assert(p.at(-2) < rest.at(-2) && p.at(-2) > rest.at(-2) - 0.02, 'gravity gives the hanging panel weight');
  assert.deepEqual(rest, sheet(8, 12).rest, 'the body shared between figures is not modified');
  return follow;
}
// Recentre while in flight. Gravity and momentum must continue unchanged.
{
  const data = sheet(4, 6);
  const a = createFabricSolver(data), b = createFabricSolver(data);
  for (let i = 0; i < 3; i++) { a.step(1 / 60, data.rest); b.step(1 / 60, data.rest); }
  b.translate(20, 0, -3);
  const moved = data.rest.map((x, j) => x + [20, 0, -3][j % 3]);
  a.step(1 / 60, data.rest);
  b.step(1 / 60, moved);
  b.translate(-20, 0, 3);
  assert(b.positions.every((x, i) => Math.abs(x - a.positions[i]) < 1e-5));
}
// Opposing folds approaching each other should keep their layer order.
{
  const rest = Float32Array.of(0, 0, 0, 0, 0, .2), pose = rest.slice();
  const data = { rest, weights: Float32Array.of(1, 1), limits: Float32Array.of(.06, .06) };
  const folded = createFabricSolver({ ...data, thickness: .016 });
  const independent = createFabricSolver(data);
  pose[5] = .020;
  for (const sheet of [folded, independent]) {
    sheet.reset(pose);
    sheet.positions[2] = .018;
    sheet.positions[5] = .002;
    sheet.step(1 / 120, pose);
  }
  assert(folded.positions[5] - folded.positions[2] >= .01599);
  assert(independent.positions[5] < independent.positions[2]);
}
const reference = sweep(60);
for (const hz of [30, 90, 120, 144]) assert(Math.abs(sweep(hz) - reference) < 0.002, 'hem position within 2 mm of 60 Hz');
assert.equal(sweep(60), reference, 'repeatable');
assert.equal(sweep(60, 'unclassified'), sweep(60, 'cotton'), 'unrecognised cloth falls back to cotton');
assert.notEqual(sweep(60, 'silk'), sweep(60, 'wool'));
assert(Math.abs(sweep(60, 'leather')) < Math.abs(reference), 'structured leather travels less than linen');

// Isolate the compliance of one link by suspending a weight from a seam.
// A bending link should give more than a structural link under the same load.
const pair = sheet(1, 2);
function extension(weight, asBend) {
  const fabric = createFabricSolver({
    ...pair, weights: Float32Array.of(0, weight),
    edges: asBend ? [] : pair.edges, bends: asBend ? pair.edges : [],
  });
  return pair.rest[4] - fabric.step(1 / 60, pair.rest)[4];
}
assert(extension(1, true) > extension(1, false));
assert(extension(1, false) > extension(2, false), 'more mass stretches a compliant link further');
{
  // The elbow pose doubles the distance between adjacent points. The solver
  // should not fight the skeleton and pull the second point through the arm.
  const target = pair.rest.slice(); target[4] -= 0.04;
  const fabric = createFabricSolver(pair);
  fabric.reset(target);
  for (let i = 0; i < 60; i++) fabric.step(1 / 60, target);
  assert(Math.abs(fabric.positions[4] - target[4]) < 0.005);
}
{
  // A moving contact pushes the panel clear. A misplaced contact on a pinned
  // seam or reaching outside the garment's allowance must never detach it.
  const { rest } = pair, target = rest.slice();
  target[0] = target[3] = 0.025;
  const fabric = createFabricSolver(pair);
  const fractions = [];
  const p = fabric.step(1 / 30, target, (points, fraction) => {
    points[0] = -1;
    points[5] = Math.max(points[5], fraction * 0.02);
    fractions.push(fraction);
  });
  assert.deepEqual(fractions, [0.25, 0.25, 0.5, 0.5, 0.75, 0.75, 1, 1]);
  assert.equal(p[0], target[0]);
  assert(p[5] >= 0.01999, 'last contact clears the body');
  fabric.step(1 / 60, target, points => { points[5] = 10; });
  assert(Math.hypot(p[3] - target[3], p[4] - target[4], p[5] - target[5]) <= pair.limits[1] + 1e-6);
  const held = p.slice();
  fabric.step(0, target);
  assert.deepEqual(p, held, 'pausing does not drop the cloth');
  assert.deepEqual(fabric.step(Number.MIN_VALUE, target), held, 'sub-microsecond frames act as a pause');
  target[0] += 0.001;
  assert.deepEqual(fabric.step(0, target), target, 'a manually advanced pose updates while paused');
  target[0] = target[3] = -10;
  fabric.step(1 / 60, target);
  assert.deepEqual(p, target, 'a teleport discards the old velocity');
  const copy = createFabricSolver(pair);
  copy.reset(target);
  assert.deepEqual(fabric.step(1 / 60, target), copy.step(1 / 60, target));
  assert.deepEqual(fabric.step(0.8, target), target, 'a long stall resets at the current pose');
}
{
  const rest = new Float32Array(6);
  const fabric = createFabricSolver({ ...pair, rest, limits: Float32Array.of(0, 0) });
  assert.deepEqual(fabric.step(1 / 60, rest), rest);
  const movable = createFabricSolver({ ...pair, rest, weights: Float32Array.of(1, 1) });
  assert(movable.step(1 / 60, rest).every(Number.isFinite), 'coincident neighbours remain finite');
}
assert.throws(() => createFabricSolver({ ...pair, edges: Uint32Array.of(1, 2) }), RangeError);
assert.throws(() => createFabricSolver({ ...pair, edges: [-1, 1] }), RangeError);
assert.throws(() => createFabricSolver(pair).reset(new Float32Array(3)), RangeError);
assert.throws(() => createFabricSolver({ ...pair, bends: Uint32Array.of(0) }), RangeError);
console.log('Fabric: moving seams, stretch, shear, bend, drape, inertia, contact and resets at 30–144 Hz passed.');
