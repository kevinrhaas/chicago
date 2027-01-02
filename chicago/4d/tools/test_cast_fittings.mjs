#!/usr/bin/env node
// T-4762. Measure actual vertices from both years' street furniture, in metres.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const T = await import('three');
const { crateGeometry, hitchGeometry, hydrantGeometry, lampGeometry } = await import('../renderers/web/js/street-furniture.js');
const kinds = year => JSON.parse(readFileSync(new URL(`../data/street_furniture/${year}.json`, import.meta.url))).kinds;

function vertices(g, maxTriangles) {
  const { position: p, normal: n } = g.attributes;
  assert.ok(p.count > 0 && p.count <= maxTriangles * 3 && p.count === n.count);
  assert.ok(p.array.every(Number.isFinite) && n.array.every(Number.isFinite));
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.min.y) < 1e-6, 'foot touches grade');
  return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]);
}

// T-4947. On each side of each post-to-rail joint, one visible face even
// at an angle. Overlapping pine and dark pine triangles fight for depth.
const crate = new T.Mesh(crateGeometry());
assert.equal(vertices(crate.geometry, 204).length, 204 * 3);
const bounds = crate.geometry.boundingBox;
assert.ok(bounds.min.distanceTo(new T.Vector3(-.36,0,-.25)) < 1e-6);
assert.ok(bounds.max.distanceTo(new T.Vector3(.36,.5,.25)) < 1e-6);
for (const side of [-1,1]) for (const edge of [-1,1]) {
  for (const inset of [.043,.052]) for (const y of [.009,.081,.247,.431]) {
    for (const [x,z,dx,dz] of [[side*.36,edge*(.25-inset),-side,0], [edge*(.36-inset),side*.25,0,-side]]) {
      for (const angle of [0,.45]) {
        const direction = new T.Vector3(dx + angle*dz,0,dz - angle*dx).normalize();
        const origin = new T.Vector3(x,y,z).addScaledVector(direction,-1);
        const ray = new T.Raycaster(origin,direction,1 - 1e-6,1 + 1e-6);
        assert.equal(ray.intersectObject(crate).length,1,'one crate face at ' + [x,y,z]);
      }
    }
  }
}

const post = kinds(1871).hitching_post.model_m;
const fixed = hitchGeometry(post);
vertices(fixed.far, 20);
for (const [level, budget] of [['close', 872], ['near', 340]]) {
  const v = vertices(fixed[level], budget);
  const r = post.r_m, top = post.height_m - .2;
  // Look for two distinct embedded ends either side of the ring's top wire,
  // one passing through the opening. The fixing must also reach out beyond
  // the wire. The unmounted torus fails both the roots and crown probes.
  const eye = v.filter(([x, y, z]) => Math.abs(x) < .008 && Math.abs(y - top) < .045 && z > r - .008);
  for (const side of [-1, 1]) {
    assert.ok(eye.some(([, y, z]) => side * (y - top) > .017 && z < r - .002),
      `${level}: staple must enter the shaft on both sides of the wire`);
  }
  assert.ok(eye.some(([, y, z]) => Math.abs(y - top) < .018 && z > r + .025),
    `${level}: staple must wrap around the wire`);
  for (const side of [-1, 1]) {
    assert.ok(v.some(([x, y, z]) => side * x >= post.ring_r_m &&
      Math.abs(y - top + post.ring_r_m) < .025 && z > r), `${level}: missing ring`);
  }
}

for (const year of [1871, 1904]) {
  const { fire_hydrant, gas_lamp } = kinds(year);
  const lamp = gas_lamp.model_m;
  const postLevels = lampGeometry(lamp);
  const foot = lamp.lantern_m.foot;
  const shaft = lamp.shaft_r_m[1];
  const farIron = vertices(postLevels.far.iron, 60);
  assert.ok(farIron.some(([x, y, z]) => Math.abs(y - foot) < 1e-6 &&
    Math.abs(Math.hypot(x, z) - shaft) < 1e-6), `${year}: distant lantern floats above shaft`);
  // Inspect each open tube end at the bend's start. No rim vertex may
  // escape the stem, even at the middle of a facet of its 16-sided shaft.
  const nearIron = vertices(postLevels.near.iron, 1720);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ends = nearIron.filter(([x, y, z]) => sx * x > 0 && sz * z > 0 &&
      Math.abs(y - (foot - .15)) < .009 && Math.hypot(x, z) < .05);
    assert.ok(ends.length >= 4 && ends.every(([x, , z]) => Math.hypot(x, z) < shaft * .7 * Math.cos(Math.PI / 16)),
      `${year}: detached lantern support at ${sx},${sz}`);
  }

  const m = fire_hydrant.model_m;
  const { near, far } = hydrantGeometry(m);
  const distant = vertices(far, 18);
  assert.equal(distant.length, 54, 'six quads and six bonnet triangles');
  for (const [y, radius] of [[0, .45 * m.foot_d_m], [m.band_at_m + .05, m.barrel_d_m / 2], [m.height_m, 0]]) {
    const ring = distant.filter(v => Math.abs(v[1] - y) < 1e-6);
    assert.ok(ring.length && ring.every(([x, , z]) => Math.abs(Math.hypot(x, z) - radius) < 1e-6),
      year + ': distant hydrant profile');
  }
  const v = vertices(near, 896), r = m.barrel_d_m / 2;
  const nozzle = v.filter(([, y]) => Math.abs(y - m.nozzles_at_m) < .055);
  for (const side of [-1, 1]) {
    const outlet = nozzle.filter(([x]) => side * x > 0);
    const root = Math.min(...outlet.map(([x]) => Math.abs(x)));
    const rim = outlet.filter(([x]) => Math.abs(Math.abs(x) - root) < 1e-6);
    assert.ok(rim.some(([, , z]) => Math.abs(z) > .044), 'full neck width at barrel');
    // Even the widest part must start inside the barrel's 20-sided incircle.
    assert.ok(rim.every(([x, , z]) => Math.hypot(x, z) < r * Math.cos(Math.PI / 20)),
      `${year}: exposed nozzle root`);
    assert.ok(outlet.some(([x]) => Math.abs(side * x - r - .1) < 1e-6), 'retain cap reach');
  }
}
console.log('OK cast fittings: hitching ring, lantern supports and both hydrant nozzles, 1871 and 1904');
