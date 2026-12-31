// T-4579: the 1835 town's buildings opened to walk into from the street (interiors/lib/early-entry.mjs).
// Holds: (1) a building's record is placed by the matrix buildings.js draws its model with, the plan's
// front facing the GLB's -z and its centre on footprint.centre_uv, under any turn; (2) every plan point
// of a building lands inside its sidecar footprint where buildings.js stands the model (the front door
// on the sidecar's front edge); (3) every walkable 1835 building (a sample of every 6th, and every one of
// several parts) prepares through door.mjs prepareEntry's `early` payload, furnished, with a street
// door the walk opens; (4) the 1812 file carries the same frame, for its own stream.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { earlyRecord, walkable, planToGlb, centreOf, EARLY_YEARS } from '../interiors/lib/early-entry.mjs';
import { prepareEntry, contextFrame, toWorld } from '../interiors/lib/door.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(ROOT + p, 'utf8'));
const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
  models: read('interiors/furniture/models.json') };

/** buildings.js's placement matrix (column-major), for a sidecar placement: a turn about the vertical, then (e, y, -n). */
function placement(e, n, y, rotationDeg) {
  // angles.js bearingToYaw: three's yaw = -bearing
  const th = (-rotationDeg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, e, y, -n, 1];
}
/** Where a GLB point (u east, v north before the turn) stands in the world, east and north. */
function glbToWorld(m, u, v) {
  const x = u, z = -v;
  return [m[0] * x + m[8] * z + m[12], -(m[2] * x + m[10] * z + m[14])];
}

test('the record stands the plan on the model under every turn', () => {
  const ex = read('interiors/exteriors/1835.json').buildings.find((b) => b.id === 'recon_1835_blk_washington_dearborn_h2_05');
  assert.ok(ex && centreOf(ex), 'the house and its centre');
  for (const rot of [0, 37, 90, 180, 251.5, -45]) {
    const m = placement(120.5, -44.25, 1.5, rot), rec = earlyRecord(ex, m);
    assert.ok(rec, `record at ${rot}`);
    assert.equal(rec.base_m, 1.5);
    const f = contextFrame(rec);
    for (const [x, z] of [[0, 0], [1.2, -3], [-ex.footprint.width_m / 2, -ex.footprint.depth_m / 2], [2, 4.5]]) {
      const [e, n] = toWorld(f, x, z), [u, v] = planToGlb(ex, x, z), [we, wn] = glbToWorld(m, u, v);
      assert.ok(Math.hypot(e - we, n - wn) < 1e-6, `plan (${x}, ${z}) at turn ${rot}: ${e},${n} vs ${we},${wn}`);
    }
  }
  // a mirrored or tipped matrix places nothing
  const mirror = placement(0, 0, 0, 0); mirror[0] = -1;
  assert.equal(earlyRecord(ex, mirror), null);
});

test('every plan point lands on the sidecar footprint; the front door on its front (north) edge', () => {
  for (const year of EARLY_YEARS) {
    const doc = read(`interiors/exteriors/${year}.json`);
    let n = 0;
    for (const ex of doc.buildings) {
      if (!walkable(ex)) continue;
      const sc = read(`data/sidecars/${year}/${ex.id}.json`), poly = sc.footprint?.polygon;
      if (!Array.isArray(poly)) continue;
      const us = poly.map((p) => p[0]), vs = poly.map((p) => p[1]);
      const box = [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
      for (const [x, z] of ex.footprint.polygon) {
        const [u, v] = planToGlb(ex, x, z);
        assert.ok(u >= box[0] - 0.05 && u <= box[2] + 0.05 && v >= box[1] - 0.05 && v <= box[3] + 0.05, `${ex.id}: corner (${x}, ${z}) -> (${u}, ${v}) off ${box}`);
      }
      const front = ex.openings.find((o) => o.portal === 'street_door' && o.side === 'front' && !o.part);
      if (front && !ex.footprint.drawn) {
        const [, v] = planToGlb(ex, ...front.edge[0]);
        assert.ok(Math.abs(v - box[3]) < 0.05, `${ex.id}: front door at v ${v}, the front edge at ${box[3]}`);
      }
      n++;
    }
    assert.ok(n > (year === '1835' ? 700 : 25), `${year}: ${n} buildings read`);
  }
});

test('the 1835 buildings prepare to walk into, furnished', () => {
  const doc = read('interiors/exteriors/1835.json'), library = read('interiors/library/rooms-1835.json');
  const I = placement(0, 0, 0, 0);
  const sample = doc.buildings.filter((ex, i) => walkable(ex) && (i % 6 === 0 || Array.isArray(ex.parts)));
  assert.ok(sample.length > 120, `sample of ${sample.length}`);
  const failed = [];
  for (const ex of sample) {
    const res = prepareEntry({ building: earlyRecord(ex, I), template: null, library, kits, early: { ex } });
    if (!res.ok) { failed.push(`${ex.id}: ${res.errors?.[0]}`); continue; }
    assert.equal(res.plan.building, ex.id);
    assert.ok(res.bake.doors.length >= 1, `${ex.id}: a street door to walk through`);
    assert.ok(res.furniture?.draws?.length > 0, `${ex.id}: furnished`);
    if (Array.isArray(ex.parts)) assert.equal(res.plan.parts?.length, ex.parts.length, `${ex.id}: every part planned`);
  }
  assert.deepEqual(failed, []);
});
