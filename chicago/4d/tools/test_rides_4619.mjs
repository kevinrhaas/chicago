#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4619: the Midway's rides, after the walkthrough audit of 2026-12-24.
//   93-66  a Ferris Wheel car has its forty chairs, riders and a conductor, and the visitor
//          stands at a window with no post across the view
//   93-65  the Ice Railway's trough is a sheet of ice of its own, not a stone-coursed face
//   93-72  the balloon park's restaurant has its tables, benches and diners
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root).href;
const vendor = web + 'vendor/three-0.185.1/';
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { CABIN, cabinChairs, cabinTaker, cabinFolk } = await import(web + 'js/ferris-cabin-1893.js');
const { createCustom } = await import(web + 'js/ferris-wheel-1893.js');
const { iceRailway, captiveBalloon, restaurantTables, restaurantDiners } = await import(web + 'js/midway-rides-1893.js');
const { familyOf, FAMILY } = await import(web + 'js/fair-photo-1893.js');

// ---- the Ferris Wheel car ------------------------------------------------------------------
{
  const chairs = cabinChairs();
  assert.equal(chairs.length, 40, 'the Tribune\'s forty chairs');
  for (const c of chairs) {
    assert.ok(Math.abs(c.x) + CABIN.chair / 2 < CABIN.width / 2 - 0.1, 'a chair stands inside the side wall');
    assert.ok(Math.abs(c.z) + CABIN.chair / 2 < CABIN.length / 2 - 0.2, 'a chair stands inside the end wall');
    assert.ok(Math.abs(c.x) - CABIN.chair / 2 > 0.45, 'the aisle from door to door is clear');
    // the set is its own image under a half turn (the car is turned end for end at the south door)
    assert.ok(chairs.some((o) => Math.abs(o.x + c.x) < 1e-9 && Math.abs(o.z + c.z) < 1e-9), 'half-turn symmetry');
  }
  for (let i = 0; i < chairs.length; i++) for (let j = i + 1; j < chairs.length; j++)
    assert.ok(Math.hypot(chairs[i].x - chairs[j].x, chairs[i].z - chairs[j].z) > CABIN.chair + 0.15, 'room to turn each chair');
  // The window posts stand at these places along the wall (ferris-wheel-1893.js carriage()).
  const posts = Array.from({ length: 6 }, (_, j) => (j / 5 - 0.5) * (CABIN.length - 0.12));
  const { x, z } = CABIN.stand;
  assert.ok(x < CABIN.width / 2 - 0.2 && x > 1.5, 'the visitor stands at the sill, inside the wall');
  // the first look, and 20 degrees either side of it, leaves the car through glass, not a post
  for (const off of [-20, 0, 20]) {
    const b = (CABIN.face_deg + off) * Math.PI / 180, east = Math.sin(b), south = -Math.cos(b);
    assert.ok(east > 0.3, 'the look is out of the east side');
    const hit = z + south * (CABIN.width / 2 - x) / east;
    assert.ok(posts.every((p) => Math.abs(hit - p) > 0.12), `no post in the look at ${CABIN.face_deg + off} degrees (${hit.toFixed(2)})`);
    assert.ok(Math.abs(hit) < CABIN.length / 2 - 0.1);
  }
  for (const light of [false, true]) {
    const taken = chairs.filter((c) => cabinTaker(c, light) >= 0);
    assert.ok(taken.length >= (light ? 6 : 14) && taken.length <= (light ? 18 : 30), `fellow riders (${taken.length})`);
    for (const c of taken) {
      assert.ok(!c.mine, 'the visitor\'s own chair and its neighbours stay empty');
      assert.ok(Math.hypot(c.x - x, c.z - z) > 0.75, 'no rider at the visitor\'s elbow');
    }
  }
  assert.ok(chairs.filter((c) => c.mine && c.x > 0).some((c) => Math.hypot(c.x - x, c.z - z) < 0.7), 'a chair of the visitor\'s own behind them');

  // the people: none while nobody rides; then seated on the chairs and a conductor on the floor
  let floor = null;
  const folk = await cabinFolk({ cabinFloor: () => floor }, 'full');
  assert.deepEqual([folk.riders().length, folk.crews().length], [0, 0], 'an empty wheel carries no drawn riders');
  floor = { e: 3210, n: -11110, y: 40 };
  const riders = folk.riders(), crew = folk.crews();
  assert.equal(riders.length, folk.seats);
  assert.equal(crew.length, 1, 'the conductor');
  assert.equal(crew[0].kind, 'standing');
  const at = (f) => { const e = f.m.elements; return { x: e[12] - floor.e, y: e[13] - floor.y, z: e[14] + floor.n }; };
  const man = at(crew[0]);
  assert.ok(Math.abs(man.y) < 1e-6 && Math.abs(man.x) > 0.6 && Math.abs(man.z) < CABIN.length / 2 - 0.2, 'beside the door, off the way in');
  for (const c of chairs) assert.ok(Math.hypot(c.x - man.x, c.z - man.z) > CABIN.chair / 2 + 0.2, 'clear of the chairs');
  for (const r of riders) {
    assert.equal(r.kind, 'seated');
    const p = at(r);
    assert.ok(Math.abs(p.y - CABIN.seat) < 1e-6, 'on the seat');
    assert.ok(chairs.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < CABIN.chair / 2 + 0.01), 'on a chair');
  }
  floor = null;
  assert.equal(folk.riders().length, 0, 'and none again once the visitor is off');
  assert.ok((await cabinFolk({ cabinFloor: () => ({ e: 0, n: 0, y: 0 }) }, 'light')).seats < folk.seats, 'fewer on the light tier');

  // the car itself: its chairs are in the passenger cabin's mesh, and the wheel reports its floor
  const feet = [[3196, -11104], [3209, -11104], [3209, -11117], [3196, -11117]];
  for (const detail of ['full', 'light']) {
    const [station, , cars] = createCustom({ id: 'ferris', parts: [{ pts: feet.slice(0, 2) }, { pts: feet.slice(2) }] }, () => 1.7, null, detail);
    const cabin = cars.getObjectByName('context:fair:ferris-wheel-1893:cabin');
    assert.ok(cabin, 'the passenger cabin');
    const wheel = station.userData.ferris;
    assert.equal(wheel.cabinFloor(), null, 'no car is occupied before boarding');
    // dark wire below the sill and inside the walls: the chairs' posts and backs
    const pos = cabin.geometry.getAttribute('position'), col = cabin.geometry.getAttribute('color');
    cabin.geometry.computeBoundingBox();
    const y0 = cabin.geometry.boundingBox.min.y;
    let wire = 0;
    for (let i = 0; i < pos.count; i++) {
      const lum = 0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i);
      if (lum < 0.035 && pos.getY(i) - y0 < 1.1 && pos.getY(i) - y0 > 0.25 && Math.abs(pos.getX(i)) < 1.6 && Math.abs(pos.getZ(i)) < 3.7) wire++;
    }
    assert.ok(wire > 40 * 16, `${detail}: forty wire chairs in the car (${wire})`);
    assert.equal(familyOf(cabin.name), FAMILY.signpaint, 'painted joinery, not clapboard or coursed stone');
  }
}

// ---- the Ice Railway and the balloon park --------------------------------------------------
function build(fn, id, light) {
  const v = []; let ride;
  const api = { light, decks: [], ground: () => 0, draw: () => {},
    vertex: (p, y, tint) => v.push([p[0], p[1], y, tint]),
    strip: (a, b, y0, y1, tint, c = b, d = a) => { v.push([a[0], a[1], y0, tint], [b[0], b[1], y0, tint], [c[0], c[1], y1, tint], [d[0], d[1], y1, tint]); },
    addService: (service, meshes) => { ride = { service, meshes }; } };
  fn({ id, parts: [] }, 0, api);
  return { v, ride };
}
{
  const photo = readFileSync(new URL('renderers/web/js/fair-photo-1893.js', root), 'utf8');
  const skip = new RegExp(photo.match(/const SKIP = \/(.+)\/i;/)[1], 'i');
  for (const light of [false, true]) {
    const { v, ride } = build(iceRailway, 'midway_35', light);
    const ice = ride.meshes.find((m) => m.name === 'context:fair:ice-railway:ice-floor');
    assert.ok(ice, 'the ice is a mesh of its own');
    assert.ok(skip.test(ice.name), 'which takes no building surface');
    assert.ok(!skip.test('context:fair:ice-railway-sleds'), 'while the sleds keep theirs');
    assert.ok(ice.material.roughness < 0.3, 'and shines');
    const pos = ice.geometry.getAttribute('position');
    assert.ok(pos.count > 200 * (light ? 1 : 2));
    const box = new THREE.Box3().setFromBufferAttribute(pos);
    assert.ok(box.min.x > 3115 && box.max.x < 3243.5 && -box.max.z > -11187 && -box.min.z < -11157, 'inside the tract');
    assert.ok(box.max.y - box.min.y > 5, 'from the foot of the climb to the top');
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    for (const [, , , tint] of v) {
      const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(tint.slice(i, i + 2), 16) / 255));
      assert.ok(!(b > r && 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6), `no ice left in the timber batch (${tint})`);
    }
    const snow = ride.meshes.find((m) => m.name === 'context:fair:ice-railway:ice-floor:snow');
    assert.equal(!!snow, !light, 'snow on the boards at full detail');
    if (snow) assert.ok(skip.test(snow.name) && snow.material.roughness > 0.9);
  }
}
{
  const BOX = [2893, 2952, -11034, -11014];
  const tables = restaurantTables(), diners = restaurantDiners();
  assert.equal(tables.length, 32);
  assert.ok(restaurantTables(true).length < tables.length && restaurantDiners(true).length < diners.length, 'less on the light tier');
  const posts = [];
  for (let i = 0; i <= 8; i++) for (const n of [BOX[2], (BOX[2] + BOX[3]) / 2, BOX[3]]) posts.push([BOX[0] + (BOX[1] - BOX[0]) * i / 8, n]);
  for (const [e, n] of tables) {
    assert.ok(e - 0.8 > BOX[0] && e + 0.8 < BOX[1] && n - 2.6 > BOX[2] && n + 2.6 < BOX[3], 'a table stands under the roof');
    for (const [pe, pn] of posts) assert.ok(Math.abs(pe - e) > 1 || Math.abs(pn - n) > 2.9, 'and clear of the posts');
  }
  for (let i = 0; i < tables.length; i++) for (let j = i + 1; j < tables.length; j++)
    assert.ok(Math.abs(tables[i][0] - tables[j][0]) > 2.4 || Math.abs(tables[i][1] - tables[j][1]) > 6, 'a way between the tables');
  assert.ok(diners.length > 40 && diners.length < 120, `some of the benches are taken (${diners.length})`);
  for (const d of diners) {
    const t = tables.find(([e, n]) => Math.abs(d.e - e) < 0.9 && Math.abs(d.n - n) < 2.5);
    assert.ok(t, 'a diner sits at a table');
    // a figure looks along +z (south); turned by `face` it must look toward its table
    assert.ok(Math.sign(Math.sin(d.face)) === Math.sign(t[0] - d.e), 'and faces it');
  }
  for (let i = 0; i < diners.length; i++) for (let j = i + 1; j < diners.length; j++)
    assert.ok(Math.hypot(diners[i].e - diners[j].e, diners[i].n - diners[j].n) > 0.6, 'no two on one place');
  // the furniture is in the park's batch, as boards; the diners come with the balloon's riders
  const { v, ride } = build(captiveBalloon, 'midway_8', false);
  const tops = v.filter(([e, n, y, tint]) => tint === '#9a8260' && Math.abs(y - 0.81) < 1e-6 && e > BOX[0] && e < BOX[1] && n > BOX[2] && n < BOX[3]);
  assert.ok(tops.length >= 32 * 6, `table tops under the hall (${tops.length})`);
  const seated = ride.service.riders(null, 0).filter((r) => r.kind === 'seated');
  assert.equal(seated.length, diners.length);
  for (const s of seated) assert.ok(Math.abs(s.m.elements[13] - (0.05 + 0.45)) < 1e-6, 'on the bench');
  assert.equal(ride.service.riders({ e: 4200, n: -11100 }, 60).length, 0, 'none drawn from far off');
}
console.log('1893 rides (T-4619): the Ferris car\'s chairs, riders and conductor; the Ice Railway\'s ice; the balloon park restaurant');
