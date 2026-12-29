#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** Short fair routes use the walking grid, including the fair's own obstacles.
 * A view across a lagoon is not a request to walk into it. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { createContext } = await import('../renderers/web/js/context.js');
const { WALK, HEADROOM_MARGIN_M } = await import('../renderers/web/js/walker.js');
const { createRouter } = await import('../renderers/web/js/route.js');
const dataBase = new URL('../data/', import.meta.url);
const read = path => JSON.parse(fs.readFileSync(new URL(path, dataBase)));

for (const [sceneId, id, anchors, limit] of [
  ['1893', 'midway-meeting', ['jaunt_ferris_wheel_site', 'midway_at_woodlawn', 'jaunt_ferris_wheel_site'], 400],
  ['1893_downtown', 'congress-to-state', ['congress_alley_elevated_approach', 'state_cable', 'congress_alley_elevated_approach'], 1250],
  ['1933', 'flags-to-the-lagoon', ['start_north_entrance', 'start_avenue_of_flags', 'mainland_lagoon_bank', 'start_north_entrance'], 620],
]) {
  const scene = read('scenes/' + sceneId + '.json');
  const story = read('sidecars/' + sceneId + '/jaunts/' + id + '.json');
  assert.equal(story.default_mode, 'walk');
  assert.deepEqual(story.stops.map(s => s.destination), anchors.map(id => ({ kind: 'anchor', id })));
  assert.equal(story.audience, 'adults');
  assert.equal(story.grade_band, '6-8');
  assert.equal(story.version_of, undefined);
  const points = anchors.map(key => {
    const a = scene.anchors.find(a => a.id === key);
    return { e: a.local_e, n: a.local_n };
  });
  const field = await loadHeightfield(scene.terrain_epoch);
  const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
  const bounds = axis => [Math.floor(Math.min(...points.map(p => p[axis]))) - 100,
    Math.ceil(Math.max(...points.map(p => p[axis]))) + 100];
  const [e0, e1] = bounds('e'), [n0, n1] = bounds('n');
  const terrain = {
    heightfield: { loaded: true, originE: e0, originN: n0, widthM: e1 - e0, depthM: n1 - n0 },
    surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n),
  };
  for (const detail of ['light', 'full']) {
    let city;
    const original = globalThis.fetch;
    try {
      globalThis.fetch = async url => new Response(fs.readFileSync(url), { headers: { 'content-type': 'application/json' } });
      city = await createContext({ sceneId, dataBase, terrain, detail });
    } finally {
      globalThis.fetch = original;
    }
    // Include every flat deck intersecting the route's test area. Faraway bridges
    // would otherwise expand this street-scale grid to cover the entire city.
    const decks = (city.decks ?? []).filter(d => !d.heightAt && d.pts?.length &&
      d.pts.some(([e]) => e >= e0) && d.pts.some(([e]) => e <= e1) &&
      d.pts.some(([, n]) => n >= n0) && d.pts.some(([, n]) => n <= n1));
    const router = createRouter({ terrain, extra: box => city.routeFeatures(box),
      decks, radius: WALK.radius, stepUp: WALK.stepUp,
      passageNeed: WALK.eyeHeight + HEADROOM_MARGIN_M, cell: 1, inflate: 0.1 });
    let metres = 0;
    for (let i = 1; i < points.length; i++) {
      const from = points[i-1], to = points[i];
      router.prepare(from, to);
      assert.ok(dry(to.e, to.n) && !router.blockedAt(to.e, to.n), anchors[i]);
      const path = router.plan(from, to, { mode: 'walk' });
      assert.ok(path?.points?.length, anchors[i]);
      for (let k = 1; k < path.points.length; k++)
        assert.ok(router.clearSegment(...path.points[k-1], ...path.points[k]), anchors[i]);
      metres += path.length_m;
    }
    assert.ok(metres > 0 && metres < limit, id + ' took ' + metres + ' m');
    console.log(id, detail, Math.round(metres) + ' m on foot');
  }
}
