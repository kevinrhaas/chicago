#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// A city module's DECKS and RAILS, turned with the building: the real walker climbs the Van Buren
// Street viaduct, comes down to the pier, passes beneath, and is stopped by a rail.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createCityPlaces, placed, unplaced, walkway } = await import('../renderers/web/js/city-places-1893.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { bearingToYaw } = await import('../renderers/web/js/terrain.js');
const record = async (id) => JSON.parse(await readFile(new URL(`../data/city_places_1893/${id}.json`, import.meta.url), 'utf8'));
const viaduct = await record('van_buren_viaduct_1893');
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };

for (const deg of [0, 30, 200]) {
  const place = { ...viaduct, deg }, base = place.grade_m;
  assert.ok(Math.hypot(...unplaced(place, placed(place, [7, -3])).map((x, i) => x - [7, -3][i])) < 1e-9);
  const city = await createCityPlaces([place], () => base, () => {}, 'light');
  // Level park ground, and the lake bed beneath the pier.
  const height = (e, n) => unplaced(place, [e, n])[0] < 162 ? base : base - 4;
  const terrain = { surfaceHeight: height, walkHeight: height, isWater: () => false };
  const walker = createWalker({ camera: new THREE.PerspectiveCamera(), terrain, decks: city.decks, spawn: { local_e: place.e, local_n: place.n, yaw_deg: 0 } });
  walker.setContextFootprints(() => city.footprints);
  const here = () => unplaced(place, [walker.state.e, walker.state.n]);
  /** Walk the route in the building's own frame; returns where the walker stood when it ended. */
  const walk = (route, { stopped = false } = {}) => {
    const heading = (a, b) => { const [p, q] = [placed(place, a), placed(place, b)]; return Math.atan2(q[0] - p[0], q[1] - p[1]) * 180 / Math.PI; };
    for (let i = 1; i < route.length; i++) {
      const from = i === 1 ? route[0] : here(), to = route[i], [e, n] = placed(place, from);
      if (i === 1) walker.teleport({ local_e: e, local_n: n, yaw_deg: heading(from, to) });
      for (let k = 0; k < 4000; k++) {
        const [u, v] = here(), was = walker.state.groundY, left = Math.hypot(to[0] - u, to[1] - v);
        if (left < 0.25) break;
        walker.state.yaw = bearingToYaw(heading([u, v], to));
        walker.update(0.05, move);
        const [x, y] = here();
        if (Math.hypot(x - u, y - v) < 0.01) { assert.ok(stopped, `deg ${deg}: blocked at u ${u.toFixed(1)}, v ${v.toFixed(1)}`); return { at: [x, y], up: walker.state.groundY - base }; }
        assert.ok(Math.abs(walker.state.groundY - was) < 0.45, `deg ${deg}: a drop at u ${x.toFixed(1)}, v ${y.toFixed(1)}`);
      }
    }
    return { at: here(), up: walker.state.groundY - base };
  };
  const near = (got, want, what) => assert.ok(Math.abs(got - want) < 0.1, `deg ${deg}: ${what}: ${got.toFixed(2)}, not ${want}`);
  near(walk([[2, 0], [36, 0], [126, -1], [150, -1]]).up, 6.2, 'on the span');
  near(walk([[2, 0], [36, 0], [126, -1], [187, -1], [186.7, -6], [186.7, -22], [198, -22], [198.6, -12.7], [206, -12.7], [240, -16.5], [312, -16.5], [314, -19.7], [378, -19.7]]).up, -2, 'the end of the pier');
  near(walk([[152, -60], [152, 40]]).up, 0, 'under the span, along the tracks');
  const rail = walk([[2, 0], [36, 0], [90, 0], [90, -12]], { stopped: true });
  // The rail stands 0.4 m in from the deck's edge: short of it, not at the edge.
  assert.ok(rail.at[1] > -6.5 && rail.up > 3, `deg ${deg}: the ramp's rail stops a walker, at v ${rail.at[1].toFixed(2)}`);
  assert.ok(city.decks.every((d) => d.id.startsWith(`${place.id}:`) && d.pts.length >= 4 && d.y > 0));
}

// A module that exports none gets none, and only the walls its record lists.
const rookery = { ...await record('rookery_1893'), e: 0, n: 0, deg: 12 };
const plain = await createCityPlaces([rookery], () => 2, () => {}, 'light');
assert.equal(plain.decks.length, 0);
assert.equal(plain.buildings, 1);
assert.deepEqual(plain.footprints, rookery.parts.filter((p) => p.solid !== false)
  .map((p) => ({ id: rookery.id, pts: p.ring.map((q) => placed(rookery, q)), top: 2 + p.top })));
// Decks and rails may be functions of the place; a rail that guards nothing is an error.
const made = walkway({ id: 'x', e: 10, n: 5, deg: 90 }, 1, {
  DECKS: (p) => [{ id: 'a', ring: [[0, 0], [1, 0], [1, 1]], top: p.e / 10, heightAt: (u) => u }], RAILS: [{ ring: [[0, 0]], top: 2, deck: 'a' }] });
assert.equal(made.decks[0].y, 2);
assert.ok(Math.abs(made.decks[0].heightAt(10, 7) - 3) < 1e-9);
assert.equal(made.rails[0].guardDeck, made.decks[0]);
assert.throws(() => walkway({ id: 'x', e: 0, n: 0 }, 0, { RAILS: [{ ring: [], top: 1, deck: 'no' }] }), /no such deck/);
console.log('city places 1893: decks and rails turn with their building and carry a walker');
