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
  const box = [[0,0],[0,1],[2,0],[2,1]];
  const shifted = d => box.map(([x,y]) => [x+d,y]);
  assert.equal(overlap(box, shifted(2)), 0);
  assert(overlap(box, shifted(3)) < 0);
  assert(overlap(box, [[1,0],[2,1],[2,-1],[3,0]]) > 0);
  console.log('Geometry self-test passed');
} else {
  const report = {
    1871: freight(),
    1893: ['full', 'light'].map(t => benches(1893, t)),
    1933: ['full', 'light'].map(t => benches(1933, t)),
  };
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes('--check')) {
    for (const [year, results] of Object.entries(report)) {
      for (const r of [results].flat()) assert.deepEqual(r.review, [], year + ': inspect flagged geometry');
    }
  }
}
