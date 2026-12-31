#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The bodies of 1871's railway cars, horse cars and yard buggies are drawn round, and cost no more.
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it" (the 1871 smooth sweep, round 3, 2026-12-24). A coach's raised roof was
 * three flat boxes with a flat plate for a hood, a horse car's hood three plates with the sky between
 * them, a tender's tank square at its corners, a load of cordwood 72 square tiles. This holds:
 *
 *   - every car the trains draw at every tier (train-stock-1871.js ROUND.car) costs no triangle more
 *     than it did before the round, and the horse car and the yards' buggy the same: Light pays nothing;
 *   - a car's roof is lit as the curve it is: its normals lean with their place across the car;
 *   - a car keeps its size to 3 cm, in both shapes;
 *   - the near shapes (ROUND.near) are drawn only within FINE_CAR_M of the eye, FINE_CAR_CAP of a kind
 *     at most, and never on Light; when the eye has gone the usual shape is back.
 *
 *   node tools/test_bodies_round_1871.mjs [--self-test]
 *
 * --self-test: the check of the roofs must fail on the shapes as they were (`round` unset). Exit 0 pass, 1 fail.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c)),
load: (u, c, next) => { const r = next(u, c); if (u.endsWith('/lots-1871.js')) r.source = `${r.source}\nexport { itemModels, ROUND, K };`; return r; } });
const THREE = await import(vendor + 'three.module.js');
const S = await import('../renderers/web/js/train-stock-1871.js');
const T = await import('../renderers/web/js/trains-1871.js');
const R = await import('../renderers/web/js/horse-railway-1871.js');
const L = await import('../renderers/web/js/lots-1871.js');
const SELF_TEST = process.argv.includes('--self-test');
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const doc = read('data/transport/trains_1871.json'), rail = read('data/transport/horse_railways_1871.json');
const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
const tris = (g) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

const o = { brakeSides: S.BRAKE_WHEEL_SIDES }, { coach, baggage } = doc.stock;
/** Each shape by its `round`, and the triangles it cost before the round (dev 5e158720f). */
const SHAPES = {
  loco_straight: [(round) => S.locoGeometry({ stack: 'straight', round }), 7692], loco_balloon: [(round) => S.locoGeometry({ stack: 'balloon', round }), 7888],
  loco_diamond: [(round) => S.locoGeometry({ stack: 'diamond', round }), 7804],
  tender_wood: [(round) => S.tenderGeometry({ ...o, fuel: 'wood', round }), 3924], tender_coal: [(round) => S.tenderGeometry({ ...o, fuel: 'coal', round }), 3004],
  coach: [(round) => S.coachGeometry({ ...o, length: coach.length_m, round }), 3000], coach_arched: [(round) => S.coachGeometry({ ...o, length: coach.length_m, roof: 'arched', round }), 3076],
  baggage: [(round) => S.coachGeometry({ ...o, length: baggage.length_m, baggage: true, round }), 2280],
  baggage_arched: [(round) => S.coachGeometry({ ...o, length: baggage.length_m, baggage: true, roof: 'arched', round }), 2388],
  box: [(round) => S.boxGeometry({ ...o, round }), 2196], flat: [(round) => S.flatGeometry(null, { round }), 1924],
  flat_lumber: [(round) => S.flatGeometry('lumber', { round }), 2320], flat_cordwood: [(round) => S.flatGeometry('cordwood', { round }), 2800],
};
/** The share of a car's highest upward faces, off its middle, lit as a curve: each corner's normal leaning out to its own side. */
function roofLean(g) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), roof = S.PALETTE.roof.c;
  let lean = 0, all = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    if (Math.abs(c.getX(i) - roof.r) > 1e-5 || n.getY(i) < 0.6 || Math.abs(x) < 0.25 || p.getY(i) < 3.4) continue;
    all++; if (n.getX(i) * Math.sign(x) > 0.01) lean++;
  }
  return lean / all;
}
for (const [k, [make, before]] of Object.entries(SHAPES)) {
  const plain = make(0), car = make(S.ROUND.car), near = make(S.ROUND.near);
  need(tris(car) <= before, `${k}: ${tris(car)} triangles at every tier, ${before} before the round`);
  need(tris(near) > tris(car), `${k}: the near shape is finer (${tris(near)} against ${tris(car)})`);
  for (const [w, g] of [['every tier', car], ['near', near]]) {
    plain.computeBoundingBox(); g.computeBoundingBox();
    const off = Math.max(g.boundingBox.min.distanceTo(plain.boundingBox.min), g.boundingBox.max.distanceTo(plain.boundingBox.max));
    // the arched roofs' ends come down over the platforms and the cordwood's sticks stand a hand proud; no car grows past that
    need(off < 0.035, `${k} (${w}): its size moved ${off.toFixed(3)} m`);
    need(g.userData.axles.join() === plain.userData.axles.join(), `${k} (${w}): its axles are where they were`);
  }
  if (!/^(coach|baggage|box)/.test(k)) continue;
  for (const g of SELF_TEST ? [plain] : [car, near]) need(roofLean(g) > 0.9, `${k}: the roof is lit as a curve (${(100 * roofLean(g)).toFixed(0)}% of it leans)`);
}
if (SELF_TEST) {
  const flat = fails.filter((f) => f.includes('lit as a curve'));
  if (flat.length < 3) { console.error('self-test FAILED: the flat roofs passed', fails); process.exit(1); }
  console.log(`test_bodies_round_1871 self-test: ok, the flat roofs are caught (${flat.length})`);
  process.exit(0);
}

const car = R.carGeometry(rail.car, rail.companies.ccr.livery, rail.gauge_m, { wheels: false });
need(tris(car) <= 2064, `the horse car: ${tris(car)} triangles, 2,064 before`);
const buggy = [L.ROUND.light, L.ROUND.fine].map((r) => tris(L.itemModels(r)[L.K.buggy]));
need(buggy[0] <= 904 && buggy[1] <= 1288, `the buggy: ${buggy} triangles, 904 and 1,288 before`);

// drawn: beside a standing coach, then gone, at each tier
let level = 'full';
const layer = await T.mountTrains1871({ dataBase: new URL('data/', root), doc, hour: () => 11, document: null, detail: () => level });
const stand = doc.standing.find((c) => c.kind === 'coach' && c.road === 'ic');
const cam = new THREE.PerspectiveCamera(62, 1.6, 0.1, 4000);
const fine = (e, n) => {
  cam.position.set(e, 5, -n); cam.updateMatrixWorld(); layer.update(0.016, cam);
  return Object.fromEntries(layer.group.children.filter((m) => /-fine$/.test(m.name) && m.name !== 'trains:wheelsets-fine' && m.count).map((m) => [m.name, m.count]));
};
const seen = {};
for (level of ['full', 'balanced']) {
  seen[level] = fine(stand.e + 3, stand.n);
  need(seen[level]['trains:coach-fine'] >= 1, `${level}: the coach beside the eye is its near shape (${JSON.stringify(seen[level])})`);
  need(Object.values(seen[level]).every((c) => c <= T.FINE_CAR_CAP), `${level}: at most ${T.FINE_CAR_CAP} of a kind`);
  need(!Object.keys(fine(stand.e + 2000, stand.n + 2000)).length, `${level}: none once the eye has gone`);
}
level = 'light';
need(T.FINE_CAR_M.light === 0 && !Object.keys(fine(stand.e + 3, stand.n)).length, 'Light never draws a near shape');
// the most a frame can pay: the densest stand among the yards' cars, in triangles over the usual shapes
const more = Object.fromEntries(Object.entries(SHAPES).map(([k, [make]]) => [k, tris(make(S.ROUND.near)) - tris(make(S.ROUND.car))]));
let worst = 0;
level = 'full';
for (const c of doc.standing) {
  const at = fine(c.e + 2.6, c.n);
  worst = Math.max(worst, Object.entries(at).reduce((a, [k, n]) => a + n * (more[k.slice(7, -5)] ?? 0), 0));
}
need(worst < 24000, `the densest stand pays ${worst} triangles`);
layer.dispose?.();

if (fails.length) { console.error(`test_bodies_round_1871: FAIL\n  ${fails.join('\n  ')}`); process.exit(1); }
console.log(`test_bodies_round_1871: ok; every car at or under its old count, the horse car ${tris(car)}, the buggy ${buggy.join(' / ')};`
  + ` near shapes beside a coach ${JSON.stringify(seen.full)}, the densest yard stand pays ${worst} triangles`);
