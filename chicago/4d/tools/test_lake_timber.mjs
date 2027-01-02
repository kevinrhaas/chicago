#!/usr/bin/env node
// T-4916. Measure perpendicular timber widths on the actual railway shorelines,
// including the short return at the 1871 basin and the 64 mm station in 1904.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
registerHooks({ resolve(s, c, next) {
  if (s === 'three') return { url: vendor + 'three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: vendor + 'addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
} });
const THREE = await import('three');
const { buildCribs } = await import('../renderers/web/js/railway-decks.js');
const { buildLakeCap, capPileSpots } = await import('../renderers/web/js/railway.js');
const read = id => JSON.parse(readFileSync(new URL('data/railway/' + id + '.json', root)));
const point = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
const close = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} differs from ${b}`);

// At each station the first top triangle shares its outside edge with the wall.
// Measure the distance of both inside corners to that line, regardless of winding.
function width(p, i, a, b, nominal) {
  const de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
  const across = j => ((p.getX(j) - a[0]) * dn + (p.getZ(j) + a[1]) * de) / len;
  close(p.getX(i), a[0]); close(-p.getZ(i), a[1]);
  const inside = [i+1, i+2, i+4, i+5].filter(j => Math.abs(across(j)) > .001);
  assert.equal(inside.length, 3);
  const sign = Math.sign(across(inside[0]));
  for (const j of inside) close(sign * across(j), nominal);
  return sign;
}

function checkFaces(g, seal) {
  const { position: p, normal } = g.attributes;
  const edges = new Map();
  for (let i = 0; i < p.count; i += 3) {
    const a = point(p, i), b = point(p, i+1), c = point(p, i+2);
    if (seal) {
      const tri = [a, b, c].map(v => v.toArray().join(','));
      for (let k = 0; k < 3; k++) {
        const key = [tri[k], tri[(k+1)%3]].sort().join('|');
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    assert.ok(b.sub(a).cross(c.sub(a)).dot(point(normal, i)) > 0, 'face must wind toward its normal');
  }
  for (const count of edges.values()) assert.equal(count, 2, 'open or doubled timber face');
}

const edge = read('1871').crib_edge;
const library = { along: 3, across: .3, map: new THREE.Texture() };
const cribs = buildCribs({edge, maps: new Map([['cap_timber', library]])});
// The 1871 yard turns back over the timbers at the head of the basin.
// At an oblique view a stronger bias pulls it through the raised cap.
const depthBias = m => [m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits];
const yard = cribs.meshes.find(m => m.name.startsWith('railway-crib-top:')).material;
const spans = new Map();
const key = (x,z) => Math.round(100*x) + ',' + Math.round(100*z);
for (const run of edge.runs) for (let i = 0; i+1 < run.face.length; i++) {
  const a = run.face[i];
  const u = run.outward[i], v = run.outward[i+1];
  spans.set(key(...a), { a, b: run.face[i+1], out: [u[0] + v[0], u[1] + v[1]] });
}
let courses = 0;
for (const mesh of cribs.meshes) {
  if (mesh.name.startsWith('railway-crib-timber:')) {
    assert.deepEqual(depthBias(mesh.material), depthBias(yard), 'yard must not mask a timber at a return');
    checkFaces(mesh.geometry, false);
    const { position: p, normal } = mesh.geometry.attributes;
    for (let i = 6; i < p.count; i += 12) {
      const { a, b, out } = spans.get(key(p.getX(i), -p.getZ(i)));
      const face = point(normal, i - 6);
      assert.ok(face.x * out[0] - face.z * out[1] > 0, 'crib must look towards water');
      close(face.length(), 1);
      width(p, i, a, b, .36);
      courses++;
    }
  } else if (mesh.name.startsWith('railway-crib-piles:')) {
    assert.equal(mesh.material.map, library.map);
    const { color, uv } = mesh.geometry.attributes;
    const foot = mesh.geometry.parameters.radialSegments + 1;
    assert.ok(color.getX(0) > color.getX(foot) && uv.getX(0) > uv.getX(foot), 'upright grain and darker foot');
  }
}
assert.equal(cribs.census.piles, 1772);
assert.equal(courses, 11578);
console.log('1871:', courses, 'crib timbers,', cribs.census.piles, 'fenders');
cribs.dispose(); library.map.dispose();

for (const id of ['1904', '1904_context']) {
  const {lake_edge: { crest, face }, edge: {cap, piles}} = read(id);
  const terrain = { surfaceHeight: (e, n) => 3 + .08 * Math.sin(n / 8) };
  const {mesh, pts} = buildLakeCap(crest, face, cap, terrain, null, null);
  const {position} = mesh.geometry.attributes;
  assert.equal(position.count, 24 * (crest.length - 1) + 12);
  checkFaces(mesh.geometry, true);
  const spots = capPileSpots(pts, cap, piles);
  assert.equal(spots.length, id === '1904' ? 307 : 2493);
  let k = 0, run = 0;
  for (let i = 0; i+1 < crest.length; i++) {
    const a = crest[i], b = crest[i+1];
    assert.equal(width(position, 24*i + (i ? 6 : 0), a, b, cap.width_m), 1);
    const de = b[0]-a[0], dn = b[1]-a[1], len = Math.hypot(de, dn);
    while (k < spots.length && (k+.5)*piles.spacing_m <= run + len) {
      const { e, n, top } = spots[k];
      const f = ((k+.5)*piles.spacing_m - run) / len;
      close(((e-a[0])*dn - (n-a[1])*de) / len, cap.width_m / 2);
      close(top, pts[i].y + (pts[i+1].y - pts[i].y) * f - cap.depth_m);
      k++;
    }
    run += len;
  }
  assert.equal(k, spots.length);
  console.log(id, crest.length-1, 'closed cap spans,', spots.length, 'centred piles');
  mesh.geometry.dispose(); mesh.material.dispose();
}
