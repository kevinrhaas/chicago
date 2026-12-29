#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4780. Check every vertex of the actual rotating street span, including
// the railings. The smallest pivot-to-edge distance is safe at every angle.
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const {bridgeObstacles, buildSpanGeometry, swingBridgeRows} =
  await import('../renderers/web/js/swing-bridges-1871.js');
const rows = swingBridgeRows(JSON.parse(readFileSync(new URL('../data/context/1871.json',import.meta.url))));
assert(rows.some(r => r.id === 'polk_street_bridge'));
let least = Infinity;
for (const r of rows) {
  const geo = buildSpanGeometry(r);
  const p = geo.attributes.position;
  let reach = 0;
  for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)));
  geo.dispose();
  assert(reach > 0);
  assert.equal(bridgeObstacles(r)[0].pts,r.pts);
  assert(bridgeObstacles({...r,angle:90}).some(o => o.kind === 'pier'));
  for (const [angle,target] of [[0,90],[45,90],[60,0]]) {
    const {pts} = bridgeObstacles({...r,angle,target}).find(o => o.kind === 'swing_bridge_moving');
    assert(pts.length >= 3);
    for (let j = 0; j < pts.length; j++) {
      const [x,y] = pts[j], [a,b] = pts[(j+1)%pts.length];
      const dist = ((a-x)*(r.c[1]-y) - (b-y)*(r.c[0]-x)) / Math.hypot(a-x,b-y);
      least = Math.min(least, dist-reach);
      assert(dist >= reach, r.id+' leaves the vessel exclusion by '+(reach-dist)+' m');
    }
  }
}
console.log(rows.length+' turning street spans, minimum modeled clearance '+least.toFixed(3)+' m');
