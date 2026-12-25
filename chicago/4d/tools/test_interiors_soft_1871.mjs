#!/usr/bin/env node
/** Soft and hollow things indoors shade as curves (the 1871 smooth sweep, round 3).
 *
 * Mattresses, pillows, covers, coats, curtains and stuffed seats were flat facets lit one shade
 * each; plaster coves were flat slopes; Crosby's great curtain was stripes of two flat reds. Held here:
 *  - B.soft's surfaces have one normal where their faces meet (a mattress, a coat, a cover), every
 *    normal is unit and none points behind its own face;
 *  - a coat costs the 112 triangles it always did, a parlour chair (Crosby's draws 350) 100;
 *  - a curtain leans one way at a ridge and the other in a fall;
 *  - a storey's cove faces the room at its foot and down at its head;
 *
 *   node tools/test_interiors_soft_1871.mjs [--self-test]
 *
 * --self-test: the same checks must fail on flat shading (every face given its own normal).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildKit, HUNG_CLOTH } from '../interiors/lib/models.mjs';
import { assembleInterior, finishesOf, TAG } from '../interiors/lib/assemble.mjs';

const SELF = process.argv.includes('--self-test');
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const kit = buildKit(read('interiors/furniture/models.json'));
const V = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Each triangle's corners and its own normal (null when it has no area). */
function faces({ position, index }) {
  const out = [];
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]], [a, b, c] = t.map((k) => V(position, k));
    const n = cross(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k]));
    out.push({ t, n: Math.hypot(...n) < 1e-10 ? null : unit(n) });
  }
  return out;
}
/** An assembled class's index counted over the whole class (each part's own counts from its first vertex). */
function whole(c) {
  const index = Uint32Array.from(c.index);
  for (let k = 0; k < c.parts.length; k += 5) for (let i = c.parts[k + 3]; i < c.parts[k + 3] + c.parts[k + 4]; i++) index[i] += c.parts[k + 1];
  return { position: c.position, normal: c.normal, index };
}
/** The part as it was: every face lit by its own normal. */
function flat(p) {
  const normal = p.normal.slice();
  for (const { t, n } of faces(p)) if (n) for (const k of t) normal.set(n, k * 3);
  return { ...p, normal };
}
const partOf = (id, k = 0) => { const p = kit.get(id).parts[k]; return SELF ? flat(p) : p; };
const largest = (id) => { const ps = kit.get(id).parts; return ps.indexOf(ps.reduce((a, b) => (b.index.length > a.index.length ? b : a))); };

const checks = {
  'one normal where soft faces meet': () => {
    for (const id of ['straw_tick', 'iron_bedstead_giron_bedstead_drawn_mattress', 'drape', 'hanging_cloth']) {
      const p = partOf(id, largest(id)), at = new Map();
      for (let i = 0; i < p.position.length / 3; i++) {
        const k = V(p.position, i).map((v) => Math.round(v * 1e4)).join(), n = V(p.normal, i);
        assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4, `${id}: normal ${i} is not unit`);
        if (at.has(k)) at.get(k).push(n); else at.set(k, [n]);
      }
      let met = 0, split = 0;
      for (const ns of at.values()) { met++; if (ns.some((n) => dot(n, ns[0]) < 0.99)) split++; }
      assert.ok(split / met < 0.3, `${id}: ${split} of ${met} corners show an edge`);
      for (const { t, n } of faces(p)) if (n) for (const k of t) assert.ok(dot(n, V(p.normal, k)) > 0, `${id}: a corner lit from behind its face`);
    }
  },
  'a coat and a parlour chair cost what they did': () => {
    assert.equal(kit.get('hanging_cloth').triangles, 112);
    assert.ok(kit.get('parlor_chair').triangles <= 100 && kit.get('settee').triangles <= 104, 'Crosby\'s 350 chairs and 147 settees');
    assert.equal(HUNG_CLOTH.folds, 3);
    // the soft folds stand off the wall and never pass the piece's own depth
    for (const p of kit.get('hanging_cloth').parts) for (let i = 2; i < p.position.length; i += 3) assert.ok(Math.abs(p.position[i]) <= 0.05 + 1e-6);
  },
  'a curtain leans two ways': () => {
    const p = partOf('curtains'), ridge = [], fall = [];
    for (let i = 0; i < p.position.length / 3; i++) {
      const z = p.position[i * 3 + 2], n = V(p.normal, i);
      if (n[2] > 0) (z > 0 ? ridge : fall).push(n[0]);
    }
    assert.ok(ridge.length > 8 && fall.length > 8);
    assert.ok(Math.abs(ridge[0]) > 0.3 && Math.abs(ridge[0] + fall[0]) < 1e-5, 'ridge and fall lean apart');
    assert.ok(ridge.every((x) => Math.abs(x - ridge[0]) < 1e-5) && fall.every((x) => Math.abs(x - fall[0]) < 1e-5), 'one lean a line of the cloth');
  },
  'a window\'s curtain leans two ways': () => {
    const put = [];
    const mesh = assembleInterior({ plan: structuredClone(read('interiors/landmarks/tremont_house_1871.plan.json')), template: null, finishes: finishesOf(read('interiors/library/rooms-1871.json')), debug: true });
    for (const c of mesh.classes.filter((q) => q.material === 'textile')) {
      const w = whole(c), P = SELF ? flat(w) : w;
      faces(w).forEach(({ t, n }, i) => { if (n && c.tags[i] === TAG.dressing && Math.abs(n[1]) < 1e-4) put.push(t.map((k) => dot(n, V(P.normal, k)))); });
    }
    // a pleat's two edges stand off its flat face by different angles; flat cloth's do not
    const soft = put.filter((d) => Math.max(...d) - Math.min(...d) > 0.1);
    assert.ok(put.length && put.every((d) => Math.min(...d) > 0), 'no corner lit from behind');
    assert.ok(soft.length > 100, `${soft.length} of ${put.length} faces are soft`);
  },
  'a plaster cove is hollow': () => {
    const plan = structuredClone(read('interiors/landmarks/tremont_house_1871.plan.json'));
    const mesh = assembleInterior({ plan, template: null, finishes: finishesOf(read('interiors/library/rooms-1871.json'))});
    const c = whole(mesh.classes.find((q) => q.material === 'lime_plaster')), P = SELF ? flat(c) : c;
    let foot = 0, head = 0;
    for (const { t, n } of faces(c)) for (const k of t) {
      if (!n || Math.abs(n[1] + Math.SQRT1_2) > 1e-3) continue;
      const v = V(P.normal, k); if (v[1] > -0.01) foot++; if (v[1] < -0.99) head++;
    }
    assert.ok(foot > 20 && head > 20, `${foot} corners face the room, ${head} face down`);
  },
};
let bad = 0, fired = 0;
// the counts are no question of shading: the self-test leaves them out
const asked = Object.entries(checks).filter(([name]) => !SELF || !/cost/.test(name));
for (const [name, run] of asked) {
  try { run(); console.log(`ok   ${name}`); } catch (e) { fired++; if (!SELF) bad++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (SELF) { if (fired !== asked.length) { console.error('a check let flat shading through'); process.exit(1); } console.log('every check fires on flat shading'); process.exit(0); }
process.exit(bad ? 1 : 0);
