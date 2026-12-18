#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4398. The 1893 fair day: 8 July by default, any day 1 May to 30 October by choice, and the
// dated changes the calendar draws (Cold Storage after its fire, the Illinois Central express
// trains at the Terminal Station from soon after 1 July).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const cal = await import('../renderers/web/js/fair-calendar-1893.js');
const { fairRail } = await import('../renderers/web/js/fair-rail-1893.js');
const { IC_EXPRESS } = await import('../renderers/web/js/ic-express-1893.js');
const read = async (p) => JSON.parse(await readFile(new URL(`../data/${p}`, import.meta.url), 'utf8'));

// The day: the address first, then the tab's pick, then 8 July; nothing outside the season.
assert.equal(cal.FAIR_1893.visit, '1893-07-08');
assert.equal(new Date(`${cal.FAIR_1893.visit}T12:00:00Z`).getUTCDay(), 6, '8 July 1893 is a Saturday');
assert.equal(cal.fairDayFrom(''), '1893-07-08');
assert.equal(cal.fairDayFrom('?year=1893&day=1893-10-09'), '1893-10-09');
assert.equal(cal.fairDayFrom('?day=1893-10-09', '1893-05-01'), '1893-10-09', 'the address outranks the tab');
assert.equal(cal.fairDayFrom('', '1893-05-01'), '1893-05-01');
for (const bad of ['1893-04-30', '1893-10-31', '1893-02-30', '1894-07-08', 'July 8', '']) {
  assert.equal(cal.fairDayFrom(`?day=${bad}`), '1893-07-08', bad);
  assert.equal(cal.isFairDay(bad), false, bad);
}
assert.equal(cal.stepFairDay('1893-05-01', -1), '1893-05-01');
assert.equal(cal.stepFairDay('1893-10-30', 1), '1893-10-30');
assert.equal(cal.stepFairDay('1893-06-30', 1), '1893-07-01');

// The dated records, and the day the buildings are checked against.
const scene = await read('scenes/1893.json');
assert.equal(scene.target_date, cal.FAIR_1893.checked, 'the evidence day stays 1 July');
assert.ok(cal.onView('cold_storage_house', '1893-07-08') && cal.onView('cold_storage_house', '1893-07-10'));
assert.ok(!cal.onView('cold_storage_house', '1893-07-11'));
assert.ok(!cal.onView('ic_express_terminal', '1893-07-01') && cal.onView('ic_express_terminal', '1893-07-08'));
assert.ok(cal.onView('ferris_wheel', '1893-05-01'), 'an undated record is always drawn');
const context = await read('context/1893.json');
const count = (ds) => ds.flatMap((d) => d.buildings).filter((b) => b.id === 'cold_storage_house').length;
assert.equal(count(cal.districtsOn(context.fair_districts, '1893-07-08')), 1);
assert.equal(count(cal.districtsOn(context.fair_districts, '1893-08-01')), 0);
assert.equal(cal.districtsOn(context.fair_districts, '1893-08-01').flatMap((d) => d.buildings).length,
  context.fair_districts.flatMap((d) => d.buildings).length - 1, 'only Cold Storage goes');

assert.ok(!cal.onView('viking_ship', '1893-07-07') && cal.onView('viking_ship', '1893-07-08') && cal.onView('viking_ship', '1893-10-30'));
assert.ok(cal.dayNotes('1893-07-08').some((l) => /Viking.*liberty/.test(l)), 'the early Viking says it is a liberty');
assert.ok(!cal.dayNotes('1893-07-12').some((l) => /liberty/.test(l)));

// Every entry rests on something, and the report's sources resolve.
const entries = cal.calendarEntries();
for (const e of [...entries.onView, ...entries.happenings]) {
  assert.ok(e.cite, `${e.id ?? e.day}: a citation`);
  if (e.source_id) assert.equal((await read(`sources/${e.source_id}.json`)).id, e.source_id);
}
for (const e of [...entries.special, ...entries.happenings]) assert.ok(cal.isFairDay(e.day), `${e.day} inside the season`);
assert.equal(entries.special.length, 120, "the report's 119 special days and the opening");
assert.deepEqual(cal.specialDays('1893-10-09'), ['Chicago day']);
assert.deepEqual(cal.specialDays('1893-10-09', 'es'), ['Día de Chicago']);
const july8 = cal.dayNotes('1893-07-08');
assert.ok(july8.includes('Cold Storage still stands.'), july8.join(' | '));
assert.ok(!july8.some((l) => /Illinois Central/.test(l)));
assert.ok(cal.dayNotes('1893-07-01').some((l) => /Illinois Central/.test(l)));
assert.ok(cal.dayNotes('1893-08-01').some((l) => /burned/.test(l)));
assert.ok(cal.dayNotes('1893-05-01').some((l) => /Ferris/.test(l)));
for (const d of ['1893-05-01', '1893-07-04', '1893-07-10', '1893-10-09', '1893-10-30']) assert.ok(cal.dayNotes(d).length <= 4);
for (const p of cal.FAIR_PRESETS) assert.ok(cal.isFairDay(p.day) && p.en && p.es);

// The trains stand at the sheds on 8 July and not on 1 July, on the rails, at Full and Light.
const field = await loadHeightfield(context.terrain_epoch);
const ground = (e, n) => field.sample(e, n);
for (const detail of ['full', 'light']) {
  cal.setFairDay('1893-07-01');
  const before = fairRail(context, ground, detail, null);
  assert.equal(before.meshes.filter((m) => /ic-express/.test(m.name)).length, 0, 'no express before its day');
  cal.setFairDay('1893-07-08');
  const r = fairRail(context, ground, detail, null);
  const express = r.meshes.filter((m) => /ic-express/.test(m.name));
  const n = IC_EXPRESS.tracks.length;
  const byKind = Object.fromEntries(express.map((m) => [m.name.split(':').at(-1), m.count]));
  assert.deepEqual(byKind, { engine: n, tender: n, baggage: n, coach: n * IC_EXPRESS.coaches }, detail);
  assert.equal(r.footprints.filter((f) => f.id.startsWith('rail:ic-express:')).length - before.footprints.filter((f) => f.id.startsWith('rail:ic-express:')).length,
    n * (IC_EXPRESS.coaches + 3), 'every car is a wall');
  assert.equal(r.picks.length, express.length);
  assert.ok(r.picks.every((p) => p.site.source_ids.includes('higinbotham_1898_fair_report') && p.site.confidence === 'reconstructed'));
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const lines = Object.fromEntries(context.fair_rail.lines.map((l) => [l.id, l.points]));
  for (const mesh of express) {
    for (const a of mesh.geometry.getAttribute('position').array) assert.ok(Number.isFinite(a), mesh.name);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      const e = p.x, nn = -p.z;
      // On one of the three tracks: within a few cm of its polyline.
      const off = Math.min(...IC_EXPRESS.tracks.map((id) => {
        const pts = lines[id]; let best = Infinity;
        for (let j = 1; j < pts.length; j++) {
          const [ax, ay] = pts[j - 1], [bx, by] = pts[j], dx = bx - ax, dy = by - ay;
          const t = Math.max(0, Math.min(1, ((e - ax) * dx + (nn - ay) * dy) / (dx * dx + dy * dy)));
          best = Math.min(best, Math.hypot(e - ax - t * dx, nn - ay - t * dy));
        }
        return best;
      }));
      assert.ok(off < 0.15, `${mesh.name} ${i} off its track by ${off.toFixed(2)} m`);
      const lift = p.y - ground(e, nn);
      assert.ok(lift > 0.2 && lift < 0.35, `${mesh.name} ${i} stands ${lift.toFixed(2)} m over the ground`);
      if (/engine/.test(mesh.name)) {
        // The engine faces away from the stop blocks, out toward the main line.
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(m));
        const pts = IC_EXPRESS.tracks.map((id) => lines[id]).find((pts) => Math.hypot(pts[0][0] - e, pts[0][1] - nn) < 200);
        const out = new THREE.Vector3(pts[3][0] - pts[0][0], 0, -(pts[3][1] - pts[0][1])).normalize();
        assert.ok(fwd.dot(out) > 0.8, 'engine faces out '+fwd.dot(out).toFixed(3));
      }
    }
  }
}
// The Viking at anchor off the paved shore: drawn on 8 July, not on 1 July, afloat in open water.
const { createLandingPier } = await import('../renderers/web/js/landing-pier-1893.js');
const { VIKING } = await import('../renderers/web/js/viking-1893.js');
for (const detail of ['full', 'light']) {
  cal.setFairDay('1893-07-01');
  assert.ok(!createLandingPier(detail, null).pieces.some((p) => p.site.id === 'viking_ship'));
  cal.setFairDay('1893-07-08');
  const pier = createLandingPier(detail, null);
  const ship = pier.pieces.filter((p) => p.site.id === 'viking_ship');
  assert.equal(ship.length, 1, detail);
  const { mesh, site } = ship[0];
  assert.ok(site.source_ids.includes('official_views_columbian_1893') && /liberty/.test(site.note));
  mesh.updateMatrixWorld(true);
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  assert.ok(box.max.y - box.min.y > 12 && box.max.y - box.min.y < 15, 'mast height');
  // Bow to the north: the box is long north-south.
  assert.ok(box.max.z - box.min.z > 22 && box.max.x - box.min.x < 14, 'lies north-south');
  for (const [e, n] of [[box.min.x, -box.max.z], [box.max.x, -box.min.z], [VIKING.e, VIKING.n]]) {
    assert.ok(field.sample(e, n) < -1.5, `deep water under the ship at ${e.toFixed(0)},${n.toFixed(0)}`);
  }
  pier.update(0.5);
}
cal.setFairDay(cal.FAIR_1893.visit);
console.log('fair day 1893: 8 July by default, season bounds, Cold Storage and the express trains by date — ok');
