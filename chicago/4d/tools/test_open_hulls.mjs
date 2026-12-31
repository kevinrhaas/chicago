// T-4770. Measure rendered open-boat seams, rails and oars against their supports.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`), import.meta.url);
const { buildVessel, SURF } = await import('../renderers/web/js/vessel-model.js');
const near = (a, b) => Math.abs(a - b) < 0.00001;
const point = (p, q) => near(p.x, q.x) && near(p.y, q.y) && near(p.z, q.z);
const kinds = new Set();
let tested = 0;
for (const year of [1812, 1835]) {
  const doc = JSON.parse(readFileSync(new URL('../data/boats/vessels_' + year + '.json', import.meta.url)));
  for (const rec of doc.vessels) {
    const row = rec.kind === 'rowboat', canoe = rec.kind === 'bark_canoe';
    const trade = rec.kind === 'mackinaw_boat' || rec.kind === 'bateau';
    if (!trade && !row && !canoe) continue;
    kinds.add(rec.kind);
    for (const coarse of trade ? [false, true] : [false]) {
      const model = buildVessel(rec, { coarse });
      const hull = model.group.getObjectByName('hull');
      const { position: pos, aKind: surface, _confidence: grade } = hull.geometry.attributes;
      const pts = Array.from({ length: pos.count }, (_, i) => ({
        x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i), kind: surface.getX(i),
      }));
      const skin = pts.filter(p => p.kind === SURF.hullPlank);
      const timber = pts.filter(p => p.kind === SURF.spar);
      assert.ok(grade.array.every(v => v === 1), rec.id + ' reconstructed grade');
      // All edges of the terminal frames meet their post or share a transom vertex.
      for (const x of [Math.min(...skin.map(p => p.x)), Math.max(...skin.map(p => p.x))]) {
        const end = skin.filter(p => near(x, p.x));
        if (x < 0 && row) {
          const transom = pts.filter(p => p.kind === SURF.paint);
          assert.ok(end.every(p => transom.some(q => point(p, q))), rec.id + ' transom seam');
        } else {
          const post = timber.filter(p => near(Math.abs(p.z), trade ? 0.05 : 0.035) && Math.abs(p.x - x) < 0.06);
          for (const axis of ['x', 'y', 'z']) {
            const lo = Math.min(...post.map(p => p[axis])), hi = Math.max(...post.map(p => p[axis]));
            assert.ok(end.every(p => p[axis] >= lo && p[axis] <= hi), rec.id + ' open seam along ' + axis);
          }
        }
      }
      // Each frame's outer rail face extends both above and below its top plank.
      const frames = new Map();
      for (const p of skin) if (p.y > (frames.get(p.x)?.y ?? -Infinity)) frames.set(p.x, p);
      for (const p of frames.values()) for (const side of [-1, 1]) {
        const rim = timber.filter(q => near(q.x, p.x) && near(q.z * side, Math.abs(p.z) + 0.003));
        assert.ok(rim.some(q => q.y > p.y) && rim.some(q => q.y < p.y), rec.id + ' floating or missing rail');
      }
      if (trade) {
        const shafts = timber.filter(p => near(p.x, 2.4));
        const blades = timber.filter(p => near(p.x, -2.4));
        const count = rec.kind === 'bateau' ? 4 : 6;
        assert.equal(new Set(blades.map(p => p.z)).size, count * 2, rec.id + ' blade edges');
        const seats = pts.filter(p => p.kind === SURF.deckPlank && Math.abs(p.x) < 2);
        const bearing = Math.max(...seats.map(p => p.y));
        const bottoms = x => new Set(timber.filter(p => near(p.x, x) && near(p.y, bearing)).map(p => p.z));
        const tips = bottoms(2.4), roots = bottoms(-1.8);
        assert.equal(tips.size, count, rec.id + ' unsupported shafts');
        const cross = seats.filter(p => near(p.y, bearing));
        for (const z of tips) {
          assert.ok(roots.has(z), rec.id + ' unsupported blade end');
          for (const sign of [-1, 1]) assert.ok(cross.some(p =>
            p.x * sign > 0 && p.x > -1.8 && p.x < 2.4 && Math.abs(p.z) > Math.abs(z)),
          rec.id + ' shaft does not span the thwarts');
        }
      }
      let calls = 0, triangles = 0;
      model.group.traverseVisible(m => {
        if (m.isMesh || m.isLineSegments) calls++;
        if (m.isMesh) triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
      });
      assert.ok(calls <= 4 && triangles < (row ? 1100 : canoe ? 2500 : 1750), rec.id + ' draw budget');
      tested++;
      model.dispose?.();
    }
  }
}
assert.equal(kinds.size, 4);
console.log('T-4770 open hulls: ' + tested + ' builds across ' + kinds.size + ' kinds passed');
