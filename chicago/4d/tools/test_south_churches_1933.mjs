// T-4623. Quinn Chapel and Olivet Baptist: drawn from their photographs, on their recorded plans.
// No browser: the meshes are built in node and measured.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three' ? {url:'${vendor}',shortCircuit:true} : next(s,c);
}`)}`, import.meta.url);
const { createCustom } = await import('../renderers/web/js/south-landmarks-1933.js');
const { fair_districts } = JSON.parse(fs.readFileSync(new URL('../data/context/1933.json', import.meta.url), 'utf8'));
const records = fair_districts.flatMap(d => d.buildings);

// top: the photographs' height; light/full: triangle ceilings.
const WANT = { quinn_chapel_1933: { top: 30.4, light: 9500, full: 15000 }, olivet_baptist_1933: { top: 48.8, light: 13500, full: 22000 } };
for (const [id, want] of Object.entries(WANT)) for (const detail of ['light', 'full']) {
  const record = records.find(r => r.id === id), meshes = createCustom(record, () => 10, null, detail);
  assert.equal(meshes.length, 1, id + ': one mesh, one draw call');
  const g = meshes[0].geometry, p = g.attributes.position.array, s = g.attributes.aSurf.array, n = g.attributes.normal.array, tris = p.length / 9;
  assert(tris <= want[detail], `${id} ${detail}: ${tris} triangles over ${want[detail]}`);
  assert(p.every(Number.isFinite) && n.every(Number.isFinite), id + ': a vertex or normal is not a number');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, pts = record.parts.flatMap(q => q.pts), es = pts.map(q => q[0]), ns = pts.map(q => q[1]);
  // Steps, copings and eaves may overhang the plan; the walls may not leave it.
  assert(min.x > Math.min(...es) - 1.8 && max.x < Math.max(...es) + 1.8 && -max.z > Math.min(...ns) - 1.8 && -min.z < Math.max(...ns) + 1.8, id + ': drawn off its footprint');
  assert(Math.abs(max.y - 10 - want.top) < 1, `${id}: ${(max.y - 10).toFixed(1)} m high, the photographs give ${want.top}`);
  // The owner walked round them: rock or brick, and glazed openings, on all four sides.
  const sides = { W: [0, 0], E: [0, 0], N: [0, 0], S: [0, 0] };
  for (let i = 0; i < p.length; i += 9) {
    const v = i / 3, kind = s[v * 4 + 2], x = n[i], z = n[i + 2];
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, side = x < -.9 ? 'W' : x > .9 ? 'E' : z < -.9 ? 'N' : z > .9 ? 'S' : null;
    if (!side) continue;
    if (kind === 1 || kind === 2) sides[side][0] += area;
    if (kind === 4) sides[side][1] += area;
  }
  for (const [side, [wall, glass]] of Object.entries(sides)) assert(wall > 120 && glass > 12, `${id} ${detail} ${side}: ${wall.toFixed(0)} m2 of stone or brick, ${glass.toFixed(0)} m2 of glass`);
  console.log(`${id} ${detail}: ${tris} triangles, ${(max.y - 10).toFixed(1)} m; ` + Object.entries(sides).map(([k, [a, b]]) => `${k} ${a.toFixed(0)}/${b.toFixed(0)}`).join(' ') + ' m2 wall/glass');
}
