#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4759, T-4760 — node tools/audit_geometry.mjs [--self-test]
 * Six small geometry probes. Report ambiguous contacts for inspection, never
 * infer a historical correction or set a citywide pass from a sample.
 * All distances are metres until the JSON report. No renderer or DOM needed.
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const { Matrix4, Vector3 } = await import('three');
const { DOOR_OPEN_DEG, leafPose, leavesOf, passagePlan } = await import('../renderers/web/js/house-doors.js');
const { packingCaseGeometry, crateGeometry } = await import('../renderers/web/js/street-furniture.js');
const { furnishFair } = await import('../renderers/web/js/fair-furnishings.js');
const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const radians = d => d * Math.PI / 180;
const mm = m => Math.round(m * 1000);
const dot = ([x, y], [a, b]) => x * a + y * b;

// Clearance of a fixed point from the rotating rectangle in the door's
// (depth, along) plane. Include thickness, both leaves and both endpoints.
// The arc travelled by the furthest corner in HALF a sample bounds any missed
// dip. A positive lower bound guarantees clearance of this point only.
function sweep(plan, point) {
  const a = Math.abs(radians(plan.openDeg ?? DOOR_OPEN_DEG));
  const depth = plan.leaf.front - plan.leaf.back;
  const count = Math.max(1, Math.ceil(a / radians(0.25)));
  const leaves = leavesOf(plan);
  let min = Infinity, bound = Infinity;
  for (const k of leaves.keys()) {
    for (let i = 0; i <= count; i++) {
      const { hinge, dir, face, width } = leafPose(plan, i / count, k);
      const rel = [point[0] - hinge[0], point[1] - hinge[1]];
      const x = dot(rel, dir), y = dot(rel, face);
      const gap = Math.hypot(Math.max(0, -x, x - width), Math.max(0, -y, y - depth));
      min = Math.min(min, gap);
      bound = Math.min(bound, gap - Math.hypot(width, depth) * a / (2 * count));
    }
  }
  assert(Number.isFinite(bound) && depth >= 0, 'invalid leaf geometry');
  return { min, bound };
}

// human-days.js waits at way[way.door]. The generic "step" is a map
// reference that may sit inside a swing, not where the actor waits.
function waitPoint(plan) {
  const way = passagePlan(plan);
  const { u, v } = way[way.door];
  const xy = [u - plan.origin[0], v - plan.origin[1]];
  return [dot(xy, plan.outward), dot(xy, plan.along)];
}

function doors(year) {
  const result = { approaches: 0, plans: 0, planar: 0, leaves: 0, review: [] };
  let closest = Infinity;
  for (const { doors } of read('humans/doors_' + year + '.json').structures) {
    for (const { id, leaf, step, outward_deg, plan } of doors) {
      const a = radians(outward_deg);
      const d = dot([step.local_e - leaf.local_e, step.local_n - leaf.local_n], [Math.sin(a), Math.cos(a)]);
      assert(Number.isFinite(d) && d > 0, id + ': step must be outside the door');
      result.approaches++;
      if (!plan || plan.leafless) continue; // In particular, 1835 supplies approach points only.
      result.plans++;
      if (plan.leaf.front === plan.leaf.back) result.planar++;
      result.leaves += leavesOf(plan).length;
      const { min, bound } = sweep(plan, waitPoint(plan));
      if (bound <= 0) result.review.push({ id, reason: min === 0 ? 'waiting point inside sweep' : 'unresolved gap' });
      if (bound < closest) {
        closest = bound;
        result.nearestWait = { id, sampledGapMm: mm(min), lowerBoundMm: Math.max(0, Math.floor(bound * 1000)) };
      }
    }
  }
  assert(result.approaches && (year === 1835 || result.plans), year + ': no approaches or plans');
  return result;
}

// The renderer adds lift_m to a common walk grade. Test vertically stacked
// boxes at the same centre, including the projecting battens. Bounding boxes
// can overlap without solid penetration. Do not call this a collision.
function freight(items = read('street_furniture/1871.json').items) {
  const bounds = {};
  for (const [kind, geo] of [['crate', crateGeometry()], ['packing_case', packingCaseGeometry()]]) {
    geo.computeBoundingBox();
    bounds[kind] = geo.boundingBox;
    geo.dispose();
  }
  const rows = items.filter(x => Object.hasOwn(bounds, x.kind));
  const result = { boxes: rows.length, stacked: 0, envelopeGapMm: {}, review: [] };
  for (const x of rows.filter(x => x.lift_m > 0)) {
    result.stacked++;
    const base = rows.find(b => !b.lift_m && b.e === x.e && b.n === x.n);
    if (!base) { result.review.push({ id: x.id, reason: 'no centred base' }); continue; }
    const gap = mm(x.lift_m + bounds[x.kind].min.y - bounds[base.kind].max.y);
    assert(Number.isFinite(gap), x.id + ': invalid height');
    result.envelopeGapMm[gap] = (result.envelopeGapMm[gap] ?? 0) + 1;
    if (gap !== 0) result.review.push({ id: x.id, base: base.id, gapMm: gap });
  }
  assert(result.stacked, 'no elevated freight');
  return result;
}

// Penetration along the least-overlapping separating axis. The four vertices
// are a transformed model box, NOT a world-axis-aligned screen rectangle.
function overlap(a, b) {
  let depth = Infinity;
  for (const p of [a, b]) for (const i of [1, 2]) {
    const edge = [p[i][0] - p[0][0], p[i][1] - p[0][1]];
    const length = Math.hypot(...edge);
    assert(length > 0);
    const axis = edge.map(x => x / length);
    const u = a.map(x => dot(x, axis)), v = b.map(x => dot(x, axis));
    depth = Math.min(depth, Math.max(...u) - Math.min(...v), Math.max(...v) - Math.min(...u));
  }
  return depth;
}

function benches(year, tier) {
  const rows = read('context/' + year + '.json').fair_furnishings.filter(r => r[0] === 'bench');
  const { meshes } = furnishFair(rows, () => 0, null, tier, String(year));
  const boxes = [], review = [];
  for (const mesh of meshes) {
    if (mesh.name !== 'context:fair:furnishing:bench') continue;
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    for (let i = 0; i < mesh.count; i++) {
      const transform = new Matrix4();
      mesh.getMatrixAt(i, transform);
      const pts = [min.x, max.x].flatMap(x => [min.z, max.z].map(z => {
        const v = new Vector3(x, 0, z).applyMatrix4(transform);
        return [v.x, -v.z];
      }));
      const { x, z } = new Vector3().setFromMatrixPosition(transform);
      const centre = [x, -z].map(x => mm(x) / 1000);
      const radius = Math.max(...pts.map(([e,n]) => Math.hypot(e-x,n+z)));
      assert(Number.isFinite(radius) && radius > 0, year + ': invalid bench');
      for (const b of boxes) {
        // Centres are rounded to mm in the report. Use unrounded positions here.
        if (Math.hypot(x - b.x, z - b.z) > b.radius + radius) continue;
        const depth = overlap(pts, b.pts);
        if (depth > 0.001) review.push({ centre, other: b.centre, envelopeOverlapMm: mm(depth) });
      }
      boxes.push({ pts, centre, x, z, radius });
    }
  }
  assert(rows.length && rows.length === boxes.length, year + ': missing bench instances');
  return { tier, benches: boxes.length, review };
}

if (process.argv.includes('--self-test')) {
  const base = { id: 'support', kind: 'crate', e: 0, n: 0 };
  const top = { ...base, id: 'upper', lift_m: .54 };
  assert.deepEqual(freight([base, top]).review, [{ id: 'upper', base: 'support', gapMm: 40 }]);
  assert.equal(freight([top]).review[0].reason, 'no centred base');
  const plan = { leaf: { s: [-1, 1], back: 0, front: 0.05 }, hinge: 'left' };
  assert(sweep(plan, [0.3, 0]).bound > 0);
  assert.equal(sweep({ ...plan, openDeg: 0 }, [0.04, 0]).min, 0); // thickness, not a line
  assert.deepEqual(waitPoint({ ...plan, way: [[4,7], [3,7]], origin: [2,7],
    jambs: [-1,1], outward: [1,0], along: [0,1] }), [1,0]);
  assert.equal(sweep(plan, [-1, 0]).min, 0); // mid-swing, clear at both endpoints
  assert.equal(sweep({ ...plan, openDeg: -95 }, [1, 0]).min, 0);
  assert.equal(sweep({ ...plan, pair: true }, [-0.5, 0.75]).min, 0);
  const box = [[0,0],[0,1],[2,0],[2,1]];
  const shifted = d => box.map(([x,y]) => [x+d,y]);
  assert.equal(overlap(box, shifted(2)), 0);
  assert(overlap(box, shifted(3)) < 0);
  assert(overlap(box, [[1,0],[2,1],[2,-1],[3,0]]) > 0);
  console.log('Geometry self-test passed');
} else {
  const report = {
    1812: doors(1812), 1835: doors(1835), 1871: freight(),
    1893: ['full', 'light'].map(t => benches(1893, t)), 1904: doors(1904),
    1933: ['full', 'light'].map(t => benches(1933, t)),
  };
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes('--check')) {
    for (const [year, results] of Object.entries(report)) {
      for (const r of [results].flat()) assert.deepEqual(r.review, [], year + ': inspect flagged geometry');
    }
  }
}
