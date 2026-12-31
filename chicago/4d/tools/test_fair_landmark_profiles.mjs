#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Production meshes, measured in metres in the local frame of each bay.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const { createAdministrationBuilding } = await import('../renderers/web/js/administration-building-1893.js');
const { createCustom } = await import('../renderers/web/js/southern-landmarks-1933.js');
const { DOME } = await import('../renderers/web/js/travel-dome-1933.js');
const context = async year => JSON.parse(await readFile(new URL('../data/context/' + year + '.json', import.meta.url)));
const admin = (await context(1893)).fair_landmark;
const travel = (await context(1933)).fair_districts.flatMap(d => d.buildings).find(b => b.id === 'travel_and_transport');
const close = (a, b) => Math.abs(a - b) < .002;

function checkGilt(geometry) {
  const { position, normal } = geometry.attributes;
  const d = admin.dimensions_m;
  // The 36% course survives both detail levels. Its gold fields should curve
  // through the course but break sharply at each octagon corner and rib crest.
  const base = d.lower_stage + d.upper_stage + d.drum_height + 3.63;
  const y = base + .36 * (d.total_height - 2.02 - base);
  const depth = d.dome_diameter * .906 / 2, half = depth * Math.tan(Math.PI / 8);
  const row = [];
  for (let i = 0; i < position.count; i++) if (close(position.getY(i), y)) row.push(i);
  for (let k = 0; k < 8; k++) {
    const s = Math.sin(k * Math.PI / 4), c = Math.cos(k * Math.PI / 4);
    const across = (a, i) => a.getX(i) * c - a.getZ(i) * s;
    const out = (a, i) => a.getX(i) * s + a.getZ(i) * c;
    for (const side of [-1, 1]) {
      const corner = row.filter(i => close(across(position, i), side * half) && close(out(position, i), depth));
      assert.equal(corner.length, 2, 'one shared course vertex for each adjoining field');
      const face = corner.find(i => Math.abs(across(normal, i)) < .001);
      assert.ok(face !== undefined && out(normal, face) > .8 && normal.getY(face) > .1, 'outward field normal');
      const ridge = row.filter(i => close(across(position, i), side * half / 3) && close(out(position, i), depth + .26));
      for (const sign of [-1, 1]) assert.ok(ridge.some(i => sign * across(normal, i) > .1), 'two distinct rib slopes');
    }
  }
}

function checkRails(geometry, light) {
  const { position, normal } = geometry.attributes, plan = travel.parts[5].pts;
  const ridges = [0, 7, 14, 21].flatMap(k => [0, 2, 4].map(j => plan[k + j]));
  const [e, n] = [0, 1].map(j => ridges.reduce((sum, p) => sum + p[j], 0) / ridges.length);
  const axis = Math.atan2(ridges[0][0] - e, ridges[0][1] - n) - DOME.towers[0] * Math.PI / 180;
  for (let k = 0; k < 4; k++) {
    const t = axis + k * Math.PI / 2, s = Math.sin(t), c = Math.cos(t);
    // Collect the front edges of actual triangles, then walk their angular
    // intervals from jamb to jamb. The two shortest arcs end inside the sill.
    const edges = [];
    for (let i = 0; i < position.count; i += 3) {
      if (normal.getX(i) * s - normal.getZ(i) * c < .25) continue;
      const front = [];
      for (let j = i; j < i + 3; j++) {
        const de = position.getX(j) - e, dn = -position.getZ(j) - n;
        if (!close(de * s + dn * c, light ? 25.31 : 25.29)) continue;
        const x = de * c - dn * s, y = position.getY(j) - DOME.fanFoot;
        front.push({ r: Math.hypot(x, y), angle: Math.atan2(x, y) });
      }
      if (front.length >= 2) edges.push(front);
    }
    for (let r = 2.4; r < DOME.fanHead - DOME.fanFoot; r += light ? 2.4 : 1.2) {
      const radius = light ? r : r + .04;
      const limit = radius > DOME.fanHalf ? Math.asin(DOME.fanHalf / radius) : Math.acos(-.7 / radius);
      const spans = edges.map(edge => edge.filter(p => close(p.r, radius)).map(p => p.angle).sort((a, b) => a - b))
        .filter(span => span.length === 2).sort((a, b) => a[0] - b[0]);
      let end = -limit;
      // Both Light bevels meet on the ridge, so every interval occurs twice.
      for (let j = 0; j < spans.length; j += light ? 2 : 1) {
        if (light) assert.deepEqual(spans[j], spans[j + 1], 'joined Light bevels');
        const [a, b] = spans[j];
        assert.ok(close(a, end) && b > a, 'continuous arc in bay ' + k + ' at radius ' + r);
        end = b;
      }
      assert.ok(close(end, limit), 'complete rail in bay ' + k + ' at radius ' + r);
    }
  }
}

for (const tier of ['full', 'light']) {
  const a = createAdministrationBuilding(admin, () => 0, null, tier);
  const b = createCustom(travel, () => 0, null, tier);
  assert.equal(a.length, 1);
  assert.equal(b.length, 1);
  checkGilt(a[0].geometry);
  checkRails(b[0].geometry, tier === 'light');
  console.log(tier, 'eight gilded fields and four fan frames passed');
}
