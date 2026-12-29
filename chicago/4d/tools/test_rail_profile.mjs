#!/usr/bin/env node
/** T-4767. Exercise both near rail sections through the production station builder.
 * Run with node tools/test_rail_profile.mjs. No browser, renderer or GPU required. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { railStations } from '../renderers/web/js/curve-line-1871.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('renderers/web/js/railway.js').replaceAll('\r\n', '\n');
const producer = source.slice(source.indexOf('function railProfile('), source.indexOf('const TIE_MATRIX_LANES'));
const metal = { r: 1, g: 1, b: 1 };
const { railProfile, laySection } = Function('GROUND', 'STEEL', 'HEAD_SIDE', 'RUST', 'wx', 'wz', 'railStations',
  producer + 'return { railProfile, laySection };')({ bed: { lift: 0.024 } }, metal, metal, metal, e => e, n => -n, railStations);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b);

for (const scene of ['1871', '1904_context']) {
  const spec = JSON.parse(read('data/railway/' + scene + '.json'));
  const r = spec.rail;
  const profile = railProfile(r, true);
  const hw = r.head_width_m / 2;
  const b = r.base_m / 2;
  assert.deepEqual(railProfile(r, false), [
    [-b, 0, 'rust'], [-hw, r.height_m, 'top'], [hw, r.height_m, 'top'], [b, 0, 'rust'],
  ]);
  const head = profile.filter(([, y]) => y >= r.height_m - r.head_depth_m);
  const crown = head.filter(([, y]) => y === r.height_m);
  assert.equal(crown.length, 1);
  close(crown[0][0], 0);
  assert.ok(head.filter(([x, , nx, ny]) => x < 0 && nx < 0 && ny > 0).length >= 2, 'rolled shoulder');
  for (const sign of [-1, 1]) {
    close(Math.max(...head.map(([x]) => x * sign)), hw);
    close(Math.max(...profile.filter(([, y]) => !y).map(([x]) => x * sign)), b);
  }

  // Use oblique axes to catch sign errors in the ENU -> Three transform.
  const te = 0.6, tn = 0.8;
  const path = { bends: scene === '1871', at: s => ({ e: te * s, n: tn * s, te, tn, y: 3 }) };
  const out = { pos: [], nrm: [], col: [], idx: [] };
  laySection(path, 0, 40, profile, spec, out);
  const stations = out.pos.length / (6 * profile.length);
  assert.ok(Number.isInteger(stations) && stations >= 2);
  assert.ok(out.pos.length / 3 < 2 * 52 * (stations - 1), 'fewer vertices than 13 separate quads per rail');
  assert.equal(out.idx.length / 3, 2 * 32 * (stations - 1));
  assert.equal(out.col.length, out.pos.length);
  assert.ok(out.col.every(v => v > 0 && Number.isFinite(v)));
  const gauge = [];
  for (let i = 0; i < out.pos.length; i += 3) {
    const [x, y, z] = out.pos.slice(i, i + 3);
    const [nx, ny, nz] = out.nrm.slice(i, i + 3);
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 0.005);
    const elev = y - (3 + 0.024 + spec.ties.exposed_m);
    assert.ok(elev >= -1e-8 && elev <= r.height_m + 1e-8);
    if (elev > r.height_m - r.head_depth_m) gauge.push(Math.abs(tn * x + te * z));
  }
  close(Math.min(...gauge) * 2, spec.gauge_m);
  for (let i = 0; i < out.idx.length; i += 3) {
    const ids = out.idx.slice(i, i + 3).map(k => k * 3);
    const [u, v] = ids.slice(1).map(k => [0, 1, 2].map(j => out.pos[k + j] - out.pos[ids[0] + j]));
    const cross = [0, 1, 2].map(k => u[(k + 1) % 3] * v[(k + 2) % 3] - u[(k + 2) % 3] * v[(k + 1) % 3]);
    for (const id of ids) {
      assert.ok(cross.reduce((dot, x, j) => dot + x * out.nrm[id + j], 0) > 0, 'nondegenerate outward triangle');
    }
  }
  console.log('PASS', scene, r.section, { stations, vertices: out.pos.length / 3 });
}
