// T-4061: indoor critic anchors and the period interior reference set.
// node --test tools/test_interiors_critic.mjs   (from chicago/4d)
//
// The G0 critic harness scores fixed camera anchors on eight axes against a reference set
// (docs/RENDERING.md § 0 and § G0). This holds the interior half of it to:
//   - the reference set: every picture named by a source record that resolves in data/sources/
//     and in the compiled index with a rights status; only pictures whose rights allow it are
//     put before the critic, and one with unresolved rights is kept out with its question;
//   - the anchors: each stands in the empty slice interior where a visitor could stand (in its
//     room, clear of the walls, off the flights, under the ceiling) and looks at least 2 m into
//     it; together they stand on every storey and in daylight; each carries into the town's
//     frame inside the building's footprint, as the town places the building;
//   - the score sheet: laid out for the empty slice with all eight axes at every anchor; a sheet
//     is refused unless an independent critic scored every axis 1-10 with a justification, a
//     fix under 8 and the frame scored, within the protocol's four iterations.
// The anchors' readings are printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { generatePlan } from '../interiors/lib/generate.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { finishesOf } from '../interiors/lib/assemble.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { strictlyInside } from '../interiors/lib/geometry.mjs';
import {
  AXES, AXIS_IDS, PROTOCOL, checkAnchors, checkReferences, anchorPose, sightline, blankScoresheet,
  checkScoresheet, verdict, windowViews,
} from '../interiors/lib/critic.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const anchorsDoc = read('interiors/critic/anchors-1871.json');
const references = read('interiors/critic/references-1871.json');

const building = buildings.find((b) => b.id === anchorsDoc.building);
const generated = building && generatePlan(building, kit.templates.find((t) => t.id === building.kit), library);
const plan = generated?.plan;
const planDigest = plan && crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex');

const rights = read('data/source.schema.json').properties.rights_status.enum;
const indexed = new Set(read('data/sidecars/1835/sources/index.json').sources.map((s) => s.source_id));
const sources = new Map();
for (const r of references.references) {
  const rel = `data/sources/${r.source_id}.json`;
  if (fs.existsSync(path.join(ROOT, rel))) sources.set(r.source_id, read(rel));
}
const clone = (x) => JSON.parse(JSON.stringify(x));

test('the slice building plans, and its interior is empty: no furnishing yet', () => {
  assert.ok(building, `${anchorsDoc.building} is not in data/context/1871.json`);
  assert.ok(generated.ok, `the slice building does not plan: ${generated.errors?.join('; ')}`);
  assert.equal(plan.kit, anchorsDoc.kit);
  assert.deepEqual(validatePlan(plan).errors, []);
  assert.equal((plan.slots ?? []).length, 0, 'the slice is furnished now (T-4073): the empty-interior pass is the baseline before it');
});

test('the eight axes are the eight RENDERING.md names', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/RENDERING.md'), 'utf8').replace(/\s+/g, ' ');
  const m = doc.match(/eight axes \(([^)]*)\)/);
  assert.ok(m, 'RENDERING.md § 0 no longer lists the eight axes');
  assert.deepEqual(AXES.map((a) => a.label), m[1].split(',').map((s) => s.trim()));
  assert.equal(new Set(AXIS_IDS).size, 8);
  for (const a of AXES) assert.ok(a.indoors.length > 20, `${a.id}: says what it asks of a room`);
});

test('every reference picture carries a source record with its rights status', () => {
  const r = checkReferences(references, { sources, indexed, rights });
  assert.deepEqual(r.errors, []);
  for (const ref of references.references) {
    const s = sources.get(ref.source_id);
    assert.ok(s, `${ref.id}: ${ref.source_id} has no record`);
    if (ref.in_set) assert.ok(['public_domain', 'no_known_restrictions', 'cleared'].includes(s.rights_status), `${ref.id}`);
  }
  // T-4058's interior evidence is where the set is drawn from; nothing is committed here.
  assert.ok(references.references.every((x) => !x.file), 'a reference picture is viewed where its record says, not committed');
});

test('a picture with unresolved rights is kept out of the set and its question recorded', () => {
  const clarke = references.references.find((x) => x.id === 'clarke_house_restored_rooms');
  assert.equal(sources.get(clarke.source_id).rights_status, 'check_required');
  assert.equal(clarke.in_set, false);
  assert.match(clarke.open_question, /owner/i);
  const bad = clone(references);
  bad.references.find((x) => x.id === clarke.id).in_set = true;
  assert.match(checkReferences(bad, { sources, indexed, rights }).errors.join('\n'), /cited in words but not put before the critic/);
  const unindexed = clone(references);
  unindexed.references[0].source_id = 'no_such_source_t4061';
  assert.match(checkReferences(unindexed, { sources, indexed, rights }).errors.join('\n'), /has no record/);
  const noAxis = clone(references);
  noAxis.references[0].judges = ['sharpness'];
  assert.match(checkReferences(noAxis, { sources, indexed, rights }).errors.join('\n'), /judges must name axes/);
});

test('every indoor anchor stands in the empty slice interior and looks into it', () => {
  const c = checkAnchors(plan, anchorsDoc, references);
  assert.deepEqual(c.errors, []);
  assert.equal(c.anchors.length, anchorsDoc.anchors.length);
  console.log('\nanchor                       room          kind         sight m  ends          rooms  windows  lamps');
  for (const { id, readings: r } of c.anchors) {
    assert.ok(r.sight.depth_m >= 2);
    console.log(`${id.padEnd(28)} ${r.room.padEnd(13)} ${r.kind.padEnd(12)} ${String(r.sight.depth_m).padStart(7)}  `
      + `${r.sight.ends.padEnd(13)} ${String(r.sight.rooms.length).padStart(5)}  ${String(r.windows.count).padStart(7)}  ${String(r.lamps).padStart(5)}`);
  }
  // Seeing from one room into the next (T-4069's acceptance) is among the views judged.
  assert.ok(c.anchors.some((a) => a.readings.sight.rooms.length > 1), 'no anchor looks through a portal into another room');
  assert.ok(c.anchors.some((a) => a.readings.sight.ends === 'window'), 'no anchor looks at a window');
});

test('every window of the slice is seen from an anchor and reads alike from the street and the room (T-4071)', () => {
  const template = formOf(kit.templates.find((t) => t.id === building.kit), building);
  const views = windowViews(plan, template, finishesOf(library));
  assert.equal(views.length, plan.portals.filter((p) => p.kind === 'window' && p.rooms.includes('outside')).length);
  const c = checkAnchors(plan, anchorsDoc, references, { views });
  assert.deepEqual(c.errors, []);
  console.log('\nwindow  room          street cell      head       lights  inside: panes  dressing   seen from');
  for (const v of views) {
    assert.ok(v.agree, `${v.portal}: ${v.differs.join('; ')}`);
    const from = c.anchors.filter((a) => a.readings.seen_windows.some((w) => w.portal === v.portal)).map((a) => a.id);
    console.log(`${v.portal.padEnd(7)} ${v.room.padEnd(13)} ${v.street.cell.padEnd(16)} ${v.street.head.padEnd(10)} ${v.street.lights.join('x').padEnd(7)} `
      + `${String(v.inside.panes).padStart(13)}  ${(v.inside.dressed.join(',') || '-').padEnd(10)} ${from.join(', ')}`);
  }
  // a window no anchor sees, or one that reads otherwise inside than out, is refused
  const fewer = clone(anchorsDoc);
  fewer.anchors = fewer.anchors.filter((a) => a.id !== 'loft_second');
  assert.match(checkAnchors(plan, fewer, references, { views }).errors.join('\n'), /window p28 \(f2_back\) is seen from no anchor/);
  const off = clone(views);
  off[0].inside.lights = [1, 1]; off[0].agree = false; off[0].differs = ['its lights are 2,1 outside, 1,1 inside'];
  assert.match(checkAnchors(plan, anchorsDoc, references, { views: off }).errors.join('\n'), /window p13 \(g_sales\) reads differently/);
});

test('an anchor that cannot stand or sees nothing is refused, with a sentence naming it', () => {
  const cases = [
    [(a) => { a.at = [3.9, -13.6]; }, /from a wall/],
    [(a) => { a.at = [9, 0]; }, /is not inside room/],
    [(a) => { a.room = 'g_sales'; a.at = [-3.5, 6]; }, /stands on flight s0/],
    [(a) => { a.at = [0, -14.0]; a.yaw_deg = 0; }, /looks at a wall 0\.86 m off/],
    [(a) => { a.kind = 'counting_room'; }, /place the anchor again/],
    [(a) => { a.references = ['no_such_reference']; }, /not in the reference set/],
    [(a) => { a.pitch_deg = 60; }, /within 30 degrees/],
  ];
  for (const [edit, want] of cases) {
    const doc = clone(anchorsDoc);
    edit(doc.anchors[0]);
    assert.match(checkAnchors(plan, doc, references).errors.join('\n'), want);
  }
  const lowEye = clone(anchorsDoc);
  lowEye.anchors = lowEye.anchors.filter((a) => a.level !== 2);
  assert.match(checkAnchors(plan, lowEye, references).errors.join('\n'), /no anchor stands on level 2/);
  const tall = clone(anchorsDoc);
  tall.eye_m = 2.6;
  assert.match(checkAnchors(plan, tall, references).errors.join('\n'), /standing eye height/);
});

test('a closed door stops the view; an open one and sliding doors let it through', () => {
  // f1_room2 looks toward the back through p6, which the plan shuts.
  const shut = sightline(plan, 'f1_room2', [0.93, 5], 180);
  assert.equal(shut.ends, 'closed_door');
  assert.deepEqual(shut.rooms, ['f1_room2']);
  const through = sightline(plan, 'f2_room2', [0.93, 3], 0);
  assert.deepEqual(through.rooms, ['f2_room2', 'f2_room1']);
});

test('each anchor carries into the town inside the building, as the town places it', () => {
  // city-context.js: radians = -bearing; a plan point [x, z] stands at
  // (e + cos*x + sin*z, n + sin*x - cos*z), and the front (z = -depth/2) faces the bearing.
  const r = (-building.bearing_deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const w = building.width_m, d = building.depth_m;
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
    .map(([x, z]) => [building.e + c * x + s * z, building.n + s * x - c * z]);
  for (const a of anchorsDoc.anchors) {
    const p = anchorPose(building, plan, a, anchorsDoc.eye_m);
    assert.ok(strictlyInside([p.local_e, p.local_n], corners), `${a.id} lands outside the building`);
    const room = plan.rooms.find((q) => q.id === a.room);
    const level = plan.levels.find((l) => l.index === room.level);
    assert.ok(Math.abs(p.eye_m_above_base - (level.floor_m + anchorsDoc.eye_m)) < 1e-6);
  }
  // Facing the front wall is facing the street the building fronts.
  const front = anchorsDoc.anchors.find((a) => a.id === 'sales_to_front');
  assert.ok(Math.abs(anchorPose(building, plan, front, 1.6).yaw_deg - building.bearing_deg) < 1e-6);
});

test('the harness lays out the empty slice interior scored on all eight axes at every anchor', () => {
  const { anchors: readings } = checkAnchors(plan, anchorsDoc, references);
  const sheet = blankScoresheet({ plan, building, anchorsDoc, references, readings, planDigest });
  assert.equal(sheet.furnished, false);
  assert.equal(sheet.anchors.length, anchorsDoc.anchors.length);
  for (const a of sheet.anchors) {
    assert.deepEqual(Object.keys(a.scores), AXIS_IDS);
    assert.ok(a.readings, `${a.id} carries its readings`);
    assert.ok(a.references.length, `${a.id} is judged against a picture in the set`);
    assert.ok(a.references.every((id) => references.references.find((x) => x.id === id).in_set));
  }
  // A blank sheet is not a score: nobody has looked at a frame.
  const blank = checkScoresheet(sheet, anchorsDoc).errors.join('\n');
  assert.match(blank, /no critic is named/);
  assert.match(blank, /names no frame/);
  assert.match(blank, /score must be 1-10/);

  // A specimen filled the way a critic fills it (the numbers are the specimen's, not a score
  // of this building), so the checker and the verdict are exercised end to end.
  const filled = clone(sheet);
  filled.critic = 'critic-specimen';
  filled.authors = ['author-specimen'];
  filled.anchors.forEach((a, i) => {
    a.frame = { png: `desktop/${a.id}.png`, sha256: 'a'.repeat(64) };
    AXIS_IDS.forEach((ax, j) => {
      const score = 7 + ((i + j) % 3);
      a.scores[ax] = { score, justification: `specimen reading for ${ax}`, fix: score < 8 ? `specimen fix for ${ax}` : '' };
    });
  });
  assert.deepEqual(checkScoresheet(filled, anchorsDoc).errors, []);
  const v = verdict(filled);
  assert.deepEqual(Object.keys(v.axis_means), AXIS_IDS);
  assert.equal(v.pass, v.mean >= PROTOCOL.pass_mean && Math.min(...Object.values(v.axis_means)) >= PROTOCOL.axis_floor);

  const breaks = [
    [(s) => { delete s.anchors[0].scores.atmosphere; }, /atmosphere: not scored/],
    [(s) => { s.anchors[0].scores.composition = { score: 6, justification: 'flat', fix: '' }; }, /under 8, with no specific fix/],
    [(s) => { s.anchors[1].scores.lighting_shadow.justification = ' '; }, /no written justification/],
    [(s) => { s.anchors[0].scores.post_processing.score = 11; }, /score must be 1-10/],
    [(s) => { s.authors.push(s.critic); }, /independent critic/],
    [(s) => { s.iteration = PROTOCOL.max_iterations + 1; }, /hard cap/],
    [(s) => { s.anchors.pop(); }, /is not scored/],
    [(s) => { s.anchors[0].frame = null; }, /names no frame/],
  ];
  for (const [edit, want] of breaks) {
    const s = clone(filled);
    edit(s);
    assert.match(checkScoresheet(s, anchorsDoc).errors.join('\n'), want);
  }
  const low = clone(filled);
  for (const a of low.anchors) a.scores.texture_detail_tiling = { score: 3, justification: 'repeat', fix: 'break the repeat' };
  assert.equal(verdict(low).pass, false);
  assert.equal(verdict(low).lowest_axis, 'texture_detail_tiling');
});
