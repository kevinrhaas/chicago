#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4576. The round skins under the Peristyle's statues, the Quadriga and the
// Administration groups: closed, outward-facing, finite, and inside a triangle ceiling.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { skin, limb, addFigure } = await import('../renderers/web/js/peristyle-figures-1893.js');
const { addQuadriga } = await import('../renderers/web/js/quadriga-1893.js');

// Every face has area, agrees with its vertex normals, and every edge is shared by two faces.
function sound(geo, label, closed = true) {
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), ix = geo.index.array;
  for (const v of [...p.array, ...n.array]) assert.ok(Number.isFinite(v), label + ': finite');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(5)).join();
  const edges = new Map();
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]);
    const face = b.sub(a).cross(c.sub(a));
    assert.ok(face.length() > 1e-9, label + ': collapsed face ' + i / 3);
    m.set(0, 0, 0);
    for (const j of [ix[i], ix[i + 1], ix[i + 2]]) m.add(a.fromBufferAttribute(n, j));
    assert.ok(face.dot(m) > 0, label + ': face ' + i / 3 + ' wound against its normals');
    for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) {
      const e = [key(ix[i + u]), key(ix[i + v])].sort().join('|');
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  if (closed) for (const [e, count] of edges) assert.equal(count, 2, label + ': open edge ' + e);
  return ix.length / 3;
}

// A domed, splined member is a closed solid whose normals leave its centre line.
const arm = limb([[0, 0, 0], [.3, 1, .1], [.2, 2, .6]], [.2, .15, .1], 10, { sub: 3, dome: .8 });
assert.equal(sound(arm, 'limb'), 10 * 2 * (6 + 4) + 2 * 10);   // six splined bands, two cap bands and a fan each end
const gown = skin([[[0, 0, 0], [.5, 0, 0], [0, 0, .4]], [[0, 1, 0], [.4, 0, 0], [0, 0, .3]], [[0, 2, 0], [.3, 0, 0], [0, 0, .25]]],
  24, { sub: 2, dome: .1, poles: 1, folds: 8, depth: .1 });
sound(gown, 'gown');
const pos = gown.getAttribute('position'), nor = gown.getAttribute('normal');
let pleats = 0;
for (let i = 24 * 3; i < 24 * 4; i++) {   // the ring at mid height: radius rises and falls eight times
  const r = Math.hypot(pos.getX(i) / .4, pos.getZ(i) / .3), next = (i + 1 - 72) % 24 + 72;
  const s = Math.hypot(pos.getX(next) / .4, pos.getZ(next) / .3);
  if (r > 1 && s <= 1) pleats++;
  assert.ok(nor.getX(i) * pos.getX(i) + nor.getZ(i) * pos.getZ(i) > 0, 'gown normal leaves the axis');
}
assert.equal(pleats, 8);

function collect(build) {
  const pieces = [];
  build((geo, x, y, z) => { geo.translate(x, y, z); pieces.push(geo); });
  return pieces;
}
for (const light of [false, true]) {
  const tier = light ? 'light' : 'full';
  for (let variant = 0; variant < 8; variant++) {
    const pieces = collect(add => addFigure(add, 0, 0, 0, variant, light));
    let count = 0, top = -Infinity;
    for (const g of pieces) {
      if (!g.index) g.setIndex([...Array(g.getAttribute('position').count).keys()]);
      count += sound(g, `${tier} figure ${variant}`);
      g.computeBoundingBox();
      top = Math.max(top, g.boundingBox.max.y);
    }
    // 14 ft over the 0.24 m plinth (Rand McNally), as before the skins.
    assert.ok(Math.abs(top - 4.5072) < .03, `${tier} figure ${variant} stands ${top}`);
    assert.ok(count <= (light ? 130 : 1650), `${tier} figure ${variant}: ${count} triangles`);
  }
  const group = collect(add => addQuadriga(add, 0, light));
  let count = 0, top = -Infinity;
  for (const g of group) {
    if (!g.index) g.setIndex([...Array(g.getAttribute('position').count).keys()]);
    count += g.index.count / 3;
    g.computeBoundingBox();
    top = Math.max(top, g.boundingBox.max.y);
    for (const v of g.getAttribute('position').array) assert.ok(Number.isFinite(v));
  }
  // The standard tips fix the 150 ft summit (Flinn p. 166; test_court_walk_1893.mjs).
  assert.ok(Math.abs(top - 8.844) < .03, `${tier} Quadriga tips at ${top}`);
  assert.ok(count <= (light ? 3200 : 48000), `${tier} Quadriga: ${count} triangles`);
  console.log(`1893 ${tier}: Quadriga ${count} triangles, summit ${top.toFixed(3)} m over the pedestal`);
}
console.log('1893 sculpture skins: closed, outward and finite on eight statue variants and the Quadriga');
