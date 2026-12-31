#!/usr/bin/env node
/**
 * The top of the 1871 lake front's crib wall (renderers/web/js/railway-decks.js buildCribs).
 *
 * The owner, 2026-12-25, on the outer pier at the river's mouth: "not sure what those x shapes are".
 * They were the folds where the top's pieces cross at the pier's corners, the only pieces wound
 * toward the eye; every other piece of that pier's top was culled (T-4630 turned them over). The top
 * was then one 4 m photograph repeated over the whole pier, round a bare patch of the yard's fill.
 * This builds the real wall (data/railway/1871.json) and holds:
 *
 *   - sampled along every run, halfway from the wall to the yard, a piece of the top that faces up
 *     covers the point: no pier is open from above;
 *   - every piece of the made land's top is in the yard's own fill (`earth`: its material, colour and
 *     photograph layer), and only a breakwater keeps the photograph of stone;
 *   - the fill's colour in landmarks.js is the grounds' own (data/landmarks/1871.json).
 *
 *   node tools/test_crib_earth_1871.mjs [--self-test]
 *
 * --self-test: the same checks must fail on tops wound the other way and on a wall built with no
 * `earth` (exit 0 when both do). Exit 0 pass, 1 fail.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true } : next(s, c)) });
const D = await import('../renderers/web/js/railway-decks.js');
const THREE = await import('three');
const json = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const edge = json('data/railway/1871.json').crib_edge;
const EARTH = { material: new THREE.MeshStandardMaterial(), color: [66, 51, 33, 255], layer: 9 };

/** Every fault of one built wall's tops. `turn`: read each triangle wound the other way. */
function faults(earth, turn = false) {
  const out = [];
  const { meshes } = D.buildCribs({ edge, maps: new Map(), earth });
  const tops = meshes.filter((m) => /^railway-crib-(top|earth):/.test(m.name));
  // the triangles facing up, binned by 20 m cell: [e, n] corners
  const bins = new Map(); const key = (e, n) => `${Math.floor(e / 20)},${Math.floor(n / 20)}`;
  for (const m of tops) {
    const p = m.geometry.attributes.position;
    for (let k = 0; k < p.count; k += 3) {
      const t = [0, 1, 2].map((c) => [p.getX(k + c), -p.getZ(k + c)]);
      const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
      if ((turn ? -area : area) <= 0) continue;
      const es = t.map((q) => q[0]); const ns = t.map((q) => q[1]);
      for (let i = Math.floor(Math.min(...es) / 20); i <= Math.floor(Math.max(...es) / 20); i++) {
        for (let j = Math.floor(Math.min(...ns) / 20); j <= Math.floor(Math.max(...ns) / 20); j++) {
          const b = `${i},${j}`; if (!bins.has(b)) bins.set(b, []); bins.get(b).push(t);
        }
      }
    }
    if (m.name.startsWith('railway-crib-earth:')) {
      const c = m.geometry.attributes.color; const l = m.geometry.attributes.aPhoto;
      if (m.material !== EARTH.material) out.push(`${m.name} is not in the yard's material`);
      if (!c || !l || l.count !== p.count || c.count !== p.count) out.push(`${m.name} lacks the ground's colour or layer`);
      else if (l.getX(0) !== EARTH.layer || c.array[0] !== EARTH.color[0]) out.push(`${m.name} does not carry the fill's colour and layer`);
    }
  }
  const side = (a, b, q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  const covered = (q) => (bins.get(key(...q)) ?? []).some(([a, b, c]) => side(a, b, q) >= -1e-6 && side(b, c, q) >= -1e-6 && side(c, a, q) >= -1e-6);
  let open = 0; let asked = 0; const where = [];
  for (const r of edge.runs) {
    for (let i = 0; i + 1 < r.face.length; i++) {
      const at = (f) => [0, 1].map((k) => ((r.face[i][k] + r.face[i + 1][k]) * (1 - f) + (r.inner[i][k] + r.inner[i + 1][k]) * f) / 2);
      asked++; if (!covered(at(0.5))) { open++; where.push(at(0.5).map((x) => x.toFixed(1)).join(", ")); }
    }
  }
  if (open) out.push(`${open} of ${asked} stations of the wall's top are open from above: ${where.slice(0, 5).join("; ")}`);
  // the photograph of stone is the breakwater's alone
  const wants = edge.runs.filter((r) => r.kind === 'breakwater').reduce((s, r) => s + (r.face.length - 1) * 6, 0);
  const has = tops.filter((m) => m.name.startsWith('railway-crib-top:')).reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  if (has > wants) out.push(`${(has - wants) / 6} pieces of the made land's top wear the repeated photograph`);
  if (!edge.runs.some((r) => r.kind !== 'breakwater')) out.push('no made land in the wall: nothing was checked');
  return { out, asked };
}

if (process.argv.includes('--self-test')) {
  const turned = faults(EARTH, true).out.some((f) => /open from above/.test(f));
  const plain = faults(null).out.some((f) => /repeated photograph/.test(f));
  console.log(turned && plain ? 'self-test OK: turned tops and photograph tops are both caught' : `self-test FAIL: turned ${turned}, photograph ${plain}`);
  process.exit(turned && plain ? 0 : 1);
}
const { out, asked } = faults(EARTH);
const hex = /CRIB_EARTH_HEX = '(#[0-9a-f]{6})'/.exec(readFileSync(new URL('renderers/web/js/landmarks.js', root), 'utf8'))?.[1];
const fill = json('data/landmarks/1871.json').ground_kinds.fill.hex;
if (hex !== fill) out.push(`landmarks.js CRIB_EARTH_HEX ${hex} is not the fill's ${fill}`);
for (const f of out) console.log('FAIL', f);
if (out.length) process.exit(1);
console.log(`crib tops OK: ${asked} stations covered from above, the made land in the yard's fill`);
