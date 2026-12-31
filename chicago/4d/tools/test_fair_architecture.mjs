#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4776..T-4779, T-4782, T-4783. Exercise the shared elevations at both fairs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { finishFairSurfaces } = await import('../renderers/web/js/fair-materials-1893.js');
const { Vector3, Color } = await import('three');

for (const year of ['1893', '1933']) {
  const old = year === '1893';
  const doc = JSON.parse(readFileSync(new URL('../data/context/' + year + '.json', import.meta.url)));
  const all = doc.fair_districts.flatMap(d => d.buildings);
  const building = all.find(b => b.id === (old ? 'van_houten_pavilion' : 'sky_ride_office'));
  // The post office enlarges the 1893 atlas, though it does not change the opening strip.
  const buildings = old ? [building, all.find(b => b.id === 'us_government')] : [building];
  for (const tier of ['full', 'light']) {
    const full = tier === 'full';
    const city = await createFairDistricts([{ year, buildings }], () => 1.72, null, tier);
    if (old) finishFairSurfaces(city.pieces.map(p => p.piece));
    const { piece, pick } = city.pieces.find(p => p.pick(0) === building);
    const { position, normal, color, uv, _confidence } = piece.geometry.attributes;
    const { map } = piece.material;
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <color_fragment>' };
    piece.material.onBeforeCompile(shader);
    if (old) {
      assert.equal(map.image.width, 768);
      assert.equal(map.image.height, 512);
      assert.match(shader.fragmentShader, /vMapUv\s*\*\s*vec2\(textureSize\(map,0\)\)/);
    } else {
      // Each leaf has six lights, counted at their centres, with solid stiles
      // and two panels below the lock rail. Check the underlying paint too.
      const paint = (u, y) => map.image.data[(y * map.image.width + 112 + u) * 4];
      for (const left of [4, 58]) {
        for (const y of [141, 180, 219]) {
          assert.equal(paint(left + 25, y), 196);
          for (const col of [16, 34]) assert.ok(paint(left + col, y) < 120);
        }
        assert.equal(paint(left + 25, 110), 206);
        assert.equal(paint(left + 25, 60), 206);
        assert.equal(paint(left + 16, 60), 188);
      }
      assert.match(shader.fragmentShader, /at.y-122\./);
      assert.match(shader.fragmentShader, /vec2\(18\.,116\.\/3\.\)/);
      assert.match(shader.fragmentShader, /nearView==0\./);
    }
    for (const a of [normal, color, uv, _confidence]) assert.equal(a.count, position.count);
    const v = i => new Vector3().fromBufferAttribute(position, i);
    let faces = 0, grips = 0, lips = 0;
    const bronze = new Color(old ? '#b38442' : '#8a6b3f');
    for (let i = 0; i < position.count && pick(i / 3) === building; i += 3) {
      const a = v(i), b = v(i + 1), c = v(i + 2);
      const span = Math.max(a.y,b.y,c.y) - Math.min(a.y,b.y,c.y);
      const vertices = [a, b, c];
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 1e-13, 'collapsed triangle');
      const paint = new Color().fromBufferAttribute(color, i);
      const isBronze = ['r','g','b'].every(k => Math.abs(paint[k] - bronze[k]) < 1e-5);
      // Each grip spans 210 or 410 mm between its ends. The ends
      // return to the wood, the middle spans an open finger gap.
      if (isBronze && vertices.every(v => v.y > 2.6 && v.y < 3.1)) {
        if (span > .11) {
          grips++;
          assert.ok(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) < .44);
        }
      }
      if (Math.abs(span - (old ? .052 : .025)) < .0001 && a.distanceTo(c) > 1) lips++;
      faces++;
    }
    assert.ok(faces > 100 && faces <= (full ? (old ? 880 : 550) : (old ? 160 : 138)), 'face budget '+faces);
    assert.equal(grips > 0, full);
    assert.equal(lips > 0, full);
    assert.deepEqual(city.footprints[0].pts, building.parts[0].pts);
    console.log(year, tier, building.id, faces, 'faces', grips, 'grip faces', lips, 'sill faces');
    for (const { piece } of city.pieces) piece.geometry.dispose();
    piece.material.dispose();
  }
}
