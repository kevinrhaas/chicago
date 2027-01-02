#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4615: the 1893 Court of Honor. The walkthrough audit of 2026-12-24 found Music Hall and the
// Casino as boxes of slot windows, rough dark stone on the plaster halls, one pair of door
// leaves stretched over a 5 m opening at Manufactures, lawn between the Terminal's tracks and a
// pipe rail on the Peristyle bridge. This holds the repairs to their rules:
//   1. a staff hall's untagged wall vertices carry the staff tag, the coat still reads them as a
//      plain face, and the photographed surfaces skip a tagged wall;
//   2. Music Hall and the Casino are drawn by their own drawer on their traced footprints, to
//      their recorded heights, with a loggia on the Court end, at both detail levels;
//   3. the Terminal yard's cinders reach from track to track across the fan;
//   4. the Peristyle bridge's approaches carry white posts with two dark pipe rails, as plate 13 and
//      Campbell's view from the gate both show (T-4953; an earlier reading had balusters to the plaza).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { STAFF_HALLS_1893, STAFF_TAG, tagStaffRuns } = await import('../renderers/web/js/staff-halls-1893.js');
const { MUSIC_HALL_LEVELS, MUSIC_HALL_BAYS, MUSIC_HALL_LOGGIA, courtFirst, drawMusicHall } = await import('../renderers/web/js/music-hall-1893.js');
const { halls } = await import('../renderers/web/js/exhibition-halls-1893.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { terminalYardQuads, alongLine, nearestOn, YARD_MARGIN_M } = await import('../renderers/web/js/terminal-yard-1893.js');
const { addCrossings, outerBridge } = await import('../renderers/web/js/water-gate-1893.js');
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const city = JSON.parse(read('data/context/1893.json'));
const sites = city.fair_districts.flatMap((d) => d.buildings);

// ---- 1. staff walls -----------------------------------------------------------------------
{
  for (const id of STAFF_HALLS_1893) assert.ok(sites.some((s) => s.id === id), `${id} is a fair record`);
  for (const id of ['manufactures_liberal_arts', 'mines_mining', 'stock_pavilion', 'exposition_music_hall', 'exposition_casino']) {
    assert.ok(STAFF_HALLS_1893.has(id), `${id} is a staff hall`);
  }
  // no facing is on record for the two annexes: they stay with the colour rules
  assert.ok(!STAFF_HALLS_1893.has('machinery_annex') && !STAFF_HALLS_1893.has('agricultural_implements'));
  assert.equal(STAFF_TAG % 8, 0, "the tag's low bits leave the coat's kind at 0, a plain face");
  assert.ok(STAFF_TAG > 63.5 && STAFF_TAG < 256);
  // runs are in triangles: the second and third triangle of four
  const faces = Uint8Array.from([0, 0, 0, 0, 3, 0, 13, 0, 0, 0, 0, 0]);
  assert.equal(tagStaffRuns(faces, [[1, 3]]), 4);
  const T = STAFF_TAG;
  assert.deepEqual([...faces], [0, 0, 0, T, 3, T, 13, T, T, 0, 0, 0], 'glass, doors and posts keep their kind');
  assert.equal(tagStaffRuns(faces, undefined), 0);
  const coat = read('renderers/web/js/fair-materials-1893.js'), photo = read('renderers/web/js/fair-photo-1893.js');
  assert.match(coat, /tagStaffRuns\(faces,geometry\.userData\.staffRuns1893\)/);
  assert.match(coat, /vFairStaffHall=step\(63\.5,aFairObject\)/);
  assert.match(photo, /vFairStaffHall > 0\.5 && normalize\(vFairWN\)\.y <= 0\.22\)\) fairLayer = -1/, 'a staff wall or soffit takes no photographed surface');
}

// ---- 2. Music Hall and the Casino ---------------------------------------------------------
const ground = () => 180.4;
for (const id of ['exposition_music_hall', 'exposition_casino']) {
  const record = sites.find((s) => s.id === id);
  assert.equal(halls.get(id), drawMusicHall, `${id} has its own drawer`);
  // Plates 12 and 115: each hall's parapet runs level with the Peristyle's, and the Casino's roof rises higher.
  assert.equal(record.parts[0].height_m, 23.6, 'the parapet height read from the plates stands');
  assert.equal(record.parts[1].height_m, id === 'exposition_casino' ? 30.3 : 28.6, 'the lantern height read from the plates stands');
  const ring = courtFirst(record.parts[0].pts);
  const mid = (i) => [0, 1].map((k) => (ring[i][k] + ring[(i + 1) % 4][k]) / 2);
  const side = (i) => Math.hypot(ring[(i + 1) % 4][0] - ring[i][0], ring[(i + 1) % 4][1] - ring[i][1]);
  assert.ok(side(0) < side(1), 'side 0 is a short end');
  assert.ok(mid(0)[0] < mid(2)[0], 'and it is the Court (west) end');
  let full;
  for (const detail of ['full', 'light']) {
    const layer = await createFairDistricts([{ year: '1893', buildings: [record] }], ground, null, detail);
    assert.deepEqual(layer.footprints.map((x) => x.pts), [record.parts[0].pts], 'the traced footprint does not move');
    const pieces = layer.pieces.map((p) => p.piece);
    let count = 0, top = -Infinity, glass = 0, doors = 0, tagged = 0;
    const box = new THREE.Box3();
    for (const piece of pieces) {
      const { position, normal, color, uv } = piece.geometry.attributes;
      for (const a of [position, normal, color, uv]) assert.ok(a.array.every(Number.isFinite), `${id} ${detail}: finite`);
      count += position.count;
      box.union(new THREE.Box3().setFromBufferAttribute(position));
      for (let i = 0; i < position.count; i++) {
        top = Math.max(top, position.getY(i));
        const u = uv.getX(i);
        if (u < .4375) glass++; else if (u < .875) doors++;
      }
      assert.ok(piece.geometry.userData.staffRuns1893?.length, 'the districts mark the hall as staff');
      tagged += piece.geometry.userData.staffRuns1893.reduce((s, [a, b]) => s + (b - a), 0);
    }
    if (detail === 'full') full = count; else assert.ok(count < full * .75, `${id}: the phone's hall is lighter (${count} of ${full})`);
    assert.ok(count > 4000, `${id} ${detail}: modelled, not a box (${count} vertices)`);
    assert.ok(glass > 300 && doors >= 30, `${id} ${detail}: windows and doors (${glass}, ${doors})`);
    assert.equal(tagged * 3, count, 'every triangle of the hall is in a staff run');
    // the lantern and the obelisks over the parapet set the top; nothing higher
    const rise = top - 180.4, roof = record.parts[1].height_m;
    assert.ok(rise > roof - .3 && rise < roof + 1.4, `${id} ${detail}: rises ${rise.toFixed(2)} m`);
    // the cornice, steps and balconies stay within 2.6 m of the traced footprint
    const es = record.parts[0].pts.map((p) => p[0]), ns = record.parts[0].pts.map((p) => p[1]);
    assert.ok(box.min.x > Math.min(...es) - 2.6 && box.max.x < Math.max(...es) + 2.6, `${id}: east-west bounds`);
    assert.ok(-box.max.z > Math.min(...ns) - 2.6 && -box.min.z < Math.max(...ns) + 2.6, `${id}: north-south bounds`);
    // the Court end is a loggia: a ray into the middle of side 0 at 9 m travels past the wall
    // plane into the recess; a ray into a flanking bay stops at the wall
    const a = ring[0], b = ring[1], len = side(0);
    const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out = [t[1], -t[0]];
    const hit = (x, h) => {
      const from = new THREE.Vector3(a[0] + t[0] * x + out[0] * 12, 180.4 + h, -(a[1] + t[1] * x + out[1] * 12));
      const ray = new THREE.Raycaster(from, new THREE.Vector3(-out[0], 0, out[1]));
      const hits = pieces.flatMap((p) => { p.material.side = THREE.DoubleSide; return ray.intersectObject(p); });
      return Math.min(...hits.map((h) => h.distance)) - 12;
    };
    const gap = len * MUSIC_HALL_LOGGIA.share / (MUSIC_HALL_LOGGIA.columns - 1);
    assert.ok(hit(len / 2 + gap * .3, 9.6) > MUSIC_HALL_LOGGIA.depth - .6, `${id} ${detail}: the loggia is open between its columns`);
    assert.ok(Math.abs(hit(len * .1, 3.2)) < .7, `${id} ${detail}: a solid bay beside it`);
  }
}
assert.equal(MUSIC_HALL_LEVELS.cap, 21);
assert.deepEqual({ ...MUSIC_HALL_BAYS }, { pavilion: 3, centre: 9 }, 'nine bays between two three-bay pavilions (the Presto halftone)');
assert.equal(MUSIC_HALL_LOGGIA.columns, 4, 'four columns in the loggia (Official Views, plate 16)');

// ---- 3. the Terminal yard -----------------------------------------------------------------
{
  const lines = JSON.parse(read('data/traces/fairgrounds/1893/rail-yard.json')).lines;
  const tracks = lines.filter((l) => /^terminal_\d+$/.test(l.id)).sort((a, b) => a.id.localeCompare(b.id));
  assert.equal(tracks.length, 35, "the guide's 35 tracks");
  const quads = terminalYardQuads(lines);
  const area = (c) => Math.abs(c.reduce((s, p, i) => s + p[0] * c[(i + 1) % 4][1] - c[(i + 1) % 4][0] * p[1], 0)) / 2;
  const total = quads.reduce((s, c) => s + area(c), 0);
  assert.ok(total > 60000 && total < 110000, `the sheet covers the fan (${Math.round(total)} m2)`);
  for (const c of quads) for (const p of c) assert.ok(p.every(Number.isFinite));
  const inside = (p, c) => {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4], z = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(z) < 1e-9) continue;
      if (sign && Math.sign(z) !== sign) return false;
      sign = Math.sign(z);
    }
    return true;
  };
  const covered = (p) => quads.some((c) => inside(p, c));
  // between every pair of neighbours, 60 m out from the buffers, the ground is cinders
  for (let i = 1; i < tracks.length; i++) {
    const A = alongLine(tracks[i - 1].points), B = alongLine(tracks[i].points);
    const a = A[10], b = nearestOn(B, a).point;
    assert.ok(covered([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), `cinders between ${tracks[i - 1].id} and ${tracks[i].id}`);
  }
  // past the short tracks, between two leads; and outside the outer track, within the margin
  const lead2 = alongLine(tracks[1].points), lead5 = alongLine(tracks[4].points);
  const a = lead2.at(-6), b = nearestOn(lead5, a).point;
  assert.ok(covered([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), 'cinders between two leads past the fan');
  const first = alongLine(tracks[0].points), second = alongLine(tracks[1].points);
  const p = first[10], q = nearestOn(second, p).point, d = Math.hypot(p[0] - q[0], p[1] - q[1]);
  const beyond = (m) => [p[0] + (p[0] - q[0]) * m / d, p[1] + (p[1] - q[1]) * m / d];
  assert.ok(covered(beyond(YARD_MARGIN_M * .6)), 'cinders outside the outer track');
  assert.ok(!covered(beyond(YARD_MARGIN_M * 3)), 'and the park beyond the margin is left alone');
  assert.equal(terminalYardQuads([]).length, 0);
  const rail = read('renderers/web/js/fair-rail-1893.js');
  assert.match(rail, /terminalYardQuads\(doc\.fair_rail\.lines\)/);
  assert.match(rail, /add\(yard,'yard',material\)/);
}

// ---- 4. the Peristyle bridge's approaches -------------------------------------------------
for (const light of [false, true]) {
  const iron = 0x3b352d, white = 0xfff5df, pieces = [];
  addCrossings((geo, x, y, z, tint) => { pieces.push({ x, y, z, tint, n: geo.getAttribute('position').count }); geo.dispose(); }, light);
  const slope = pieces.filter((p) => Math.abs(p.x) > 5.4 && Math.abs(Math.abs(p.z - outerBridge.z) - outerBridge.rail) < .01);
  assert.ok(slope.length >= 72, `the approaches have a rail (${slope.length} pieces, light ${light})`);
  assert.ok(slope.filter((p) => p.tint === iron).length >= 48, 'two pipe rails on each approach');
  assert.ok(slope.filter((p) => p.tint === white).length >= 24, 'between white posts');
  assert.ok(Math.max(...slope.map((p) => Math.abs(p.x))) > outerBridge.halfLength - .5, 'down to the plaza');
}
console.log('court 4615 ok');
