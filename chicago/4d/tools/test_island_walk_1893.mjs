#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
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
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const { insideDeck, deckHeightAt } = await import('../renderers/web/js/deck-surface.js');
const { islandCrossings } = await import('../renderers/web/js/island-crossings-1893.js');
const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);

// One unbroken visit. Walk back from the café, the Japanese verandah
// and the two west-bank excursions without resetting the visitor's feet.
const walks = JSON.parse(await readFile(new URL('traces/fairgrounds/1893/north-walks.json', dataBase))).features;
const path = name => walks.find(f => f.name === name).line;
const link = Object.fromEntries(islandCrossings.map(s => [s.id.slice('island_'.length), s]));
const {illinois, marine_cafe, fisheries, ho_o_den, rose_garden, camp_north, camp_south,
  federal_west, federal_east} = link;
const route = [
  ...path('Illinois east walk'), illinois.a, illinois.b,
  ...path('Tea house walk').slice(0,-1), [4516,-11025], [4510,-11027.6],
  marine_cafe.b, marine_cafe.a, [4465,-11009.3], marine_cafe.a, marine_cafe.b,
  [4518.4,-11029.3], [4522.86,-11027.5], [4518.4,-11029.3], [4517.4,-11033.92],
  ...path('West Fisheries approach').slice(2,9),
  ...path('Fisheries inland walk').slice(1,15), fisheries.b,
  [4563,-11105], [4569,-11112], [4585,-11114], [4602,-11106], [4608,-11095], [4609,-11092],
  federal_west.a, federal_west.b, [4625,-11170], [4629,-11169], [4635,-11156], [4659,-11156],
  [4682,-11146], [4693,-11140], federal_east.b, federal_east.a,
  [4666,-11065], [4626,-11080], [4611,-11091], [4609,-11092], [4608,-11095], [4602,-11106], [4585,-11114],
  [4569,-11112], [4563,-11105], fisheries.b, fisheries.a,
  ...path('Ho-o-den east path').filter(([,n]) => n > -11174),
  ...path('Ho-o-den east stair'), [4486.96,-11176.31], [4496.31,-11174.12],
  ...path('Ho-o-den east path').filter(([,n]) => n < -11180 && n > -11240),
  ...path('Wooded Island west landing').slice(1).reverse(), ho_o_den.b, ho_o_den.a,
  [4389.56,-11220.89], ho_o_den.a, ho_o_den.b,
  ...path('Island west garden walk').filter(([e]) => e > 4455),
  rose_garden.b, rose_garden.a, [4390.95,-11542.27], rose_garden.a, rose_garden.b,
  [4470.79,-11550.58], [4497.61,-11553.95], [4470.79,-11550.58],
  ...path('Island south landing path').filter(([,n]) => n <= -11551 && n > -11632),
  camp_north.a, camp_north.b, ...path('Hunters’ Camp cabin'), [4561.4,-11685.2],
  camp_south.a, camp_south.b, [4589,-11763],
];
for (const detail of ['full','light']) {
  let city;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId:'1893', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const walker = createWalker({camera, terrain, decks: city.decks});
  // Each lookup covers 32 metres around the sample. Reuse it only while
  // the visitor stays within four metres of the original query.
  let nearby, lastE, lastN;
  walker.setContextFootprints((e,n) => {
    if (!nearby || Math.hypot(e-lastE,n-lastN)>4) {
      nearby=city.footprintsNear(e,n);
      lastE=e;
      lastN=n;
    }
    return nearby;
  });
  const foot = walker.state;
  walker.teleport({local_e:route[0][0],local_n:route[0][1]});
  let metres=0;
  const spans=islandCrossings.map(s => city.decks.find(d => d.id===s.id));
  assert.ok(spans.every(Boolean));
  const wetCrossings=new Set();
  for (const [e,n] of route.slice(1)) {
    const distance=()=>Math.hypot(e-foot.e,n-foot.n);
    walker.teleport({yaw_deg:Math.atan2(e-foot.e,n-foot.n)*180/Math.PI});
    while (distance()>.15) {
      const before=distance(), prior=foot.groundY;
      walker.update(.035,move);
      const msg = ' near '+foot.e+', '+foot.n+' heading to '+e+', '+n;
      assert.ok(before-distance()>.01 && !foot.flying,'blocked'+msg);
      assert.ok(Math.abs(foot.groundY-prior)<.27,'abrupt change'+msg);
      if (!dry(foot.e,foot.n)) {
        const nearest=spans.find(d => insideDeck(foot.e,foot.n,d.pts));
        assert.ok(nearest && foot.groundY>1.8,'left deck'+msg);
        assert.ok(Math.abs(deckHeightAt(nearest,foot.e,foot.n)-foot.groundY)<.01,'deck mismatch'+msg);
        wetCrossings.add(nearest.id);
      }
      metres+=before-distance();
    }
    if (e===4486.96 || e===4522.86) assert.ok(foot.groundY>(e===4486.96 ? 2.55 : 2.1),'missed stair at '+foot.e+', Y '+foot.groundY);
  }
  assert.equal(wetCrossings.size,9);
  city.dispose();
  console.log('1893 '+detail+' walked '+metres.toFixed(1)+' m across nine island crossings and two entrance stairs');
}
