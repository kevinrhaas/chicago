// T-4623. The five South Side halls south-halls-1933.js draws: real openings, a finish on every
// wall, and nothing built past the plan the record states.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {createCustom} = await import('../renderers/web/js/south-landmarks-1933.js');
const {isSouthHall} = await import('../renderers/web/js/south-halls-1933.js');
const {fair_districts} = JSON.parse(fs.readFileSync(new URL('../data/context/1933.json', import.meta.url), 'utf8'));
const records = fair_districts.flatMap(d => d.buildings).filter(b => isSouthHall(b.id));
assert.equal(records.length, 5, 'the Coliseum, the armory, the Lakeside Press, the Overton and Bee buildings');
// Finishes each must carry (1 rock, 2 brick, 3 roof, 4 opening, 5 cut stone, 6 carved), its least
// number of openings, and the most triangles it may cost on Light and Full.
const want = {
  chicago_coliseum_1933: {finish: [1, 2, 3, 4, 5, 6], openings: 180, light: 9000, full: 16000},
  eighth_regiment_armory_1933: {finish: [2, 3, 4, 5], openings: 90, light: 4500, full: 7000},
  lakeside_press_1933: {finish: [2, 3, 4, 5, 6], openings: 500, light: 14000, full: 27000},
  chicago_bee_1933: {finish: [2, 3, 4, 5, 6], openings: 50, light: 2200, full: 3200},
  overton_hygienic_1933: {finish: [2, 3, 4, 5, 6], openings: 100, light: 2800, full: 3400},
};
for (const b of records) for (const detail of ['light', 'full']) {
  const pieces = createCustom(b, () => 0, null, detail), w = want[b.id];
  assert.equal(pieces.length, 1, b.id + ': one mesh, one draw');
  const g = pieces[0].geometry, p = g.attributes.position.array, hall = g.attributes.aHall.array, cell = g.attributes.aCell.array;
  assert.ok(p.every(Number.isFinite) && cell.every(Number.isFinite), b.id + ': finite');
  const nn = g.attributes.normal.array;
  for (let i = 0; i < nn.length; i += 3) assert.ok(Math.hypot(nn[i], nn[i + 1], nn[i + 2]) > .99, b.id + ': degenerate face');
  const tris = p.length / 9, kinds = new Set(), {openings} = g.userData;
  for (let i = 0; i < hall.length; i += 4) { kinds.add(hall[i]); if (hall[i] === 4) assert.ok(hall[i + 1] > .2 && hall[i + 2] + hall[i + 3] > .3, b.id + ': an opening has a size'); }
  for (const k of w.finish) assert.ok(kinds.has(k), `${b.id} ${detail}: finish ${k}`);
  assert.ok(openings >= w.openings, `${b.id} ${detail}: ${openings} openings`);
  assert.ok(tris <= w[detail], `${b.id} ${detail}: ${tris} triangles`);
  // Trim, steps and the awning stand out from the wall; nothing stands more than 2.1 m past the plan.
  const es = b.parts.flatMap(q => q.pts.map(x => x[0])), ns = b.parts.flatMap(q => q.pts.map(x => x[1]));
  const [e0, e1, n0, n1] = [Math.min(...es), Math.max(...es), Math.min(...ns), Math.max(...ns)];
  for (let i = 0; i < p.length; i += 3) assert.ok(p[i] > e0 - 2.1 && p[i] < e1 + 2.1 && -p[i + 2] > n0 - 2.1 && -p[i + 2] < n1 + 2.1, `${b.id}: past its plan`);
  console.log(`${b.id} ${detail}: ${tris} triangles, ${openings} openings`);
}
console.log('PASS south halls 1933');
