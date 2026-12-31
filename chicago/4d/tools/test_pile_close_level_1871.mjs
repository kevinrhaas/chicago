#!/usr/bin/env node
/**
 * The 1871 lake front's piles wear a finer pile near the eye (renderers/web/js/railway-decks.js
 * closePiles), and only there.
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it". The trestles' piles are seven-sided and the crib wall's fender piles
 * eight, thousands of them; where one meets the water, or its sawn head stands at the walk's edge,
 * the corners show. This builds the real trestles and crib wall (data/railway/1871.json) and holds:
 *
 *   - on Full and Balanced the cells of piles within PILE_CLOSE_M of the eye draw the pile of
 *     PILE_FINE_SIDES, never more than PILE_CLOSE_CAP cells, and the nearest ones when more are in
 *     reach; every other cell, and every cell again once the eye has gone, draws the plain pile;
 *   - on Light no cell ever changes (the phones draw the triangles they drew);
 *   - the finer pile is the same log (same height, same radii, graded) with more sides;
 *   - the most the close level can add to a frame is printed, and is under CLOSE_MAX_TRIANGLES.
 *
 *   node tools/test_pile_close_level_1871.mjs [--self-test]
 *
 * --self-test: the cap must bind (the eye can have as many cells in reach as the cap allows) and a
 * cell left fine must be put back on Light (exit 0 when both hold). Exit 0 pass, 1 fail.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true } : next(s, c)) });
const D = await import('../renderers/web/js/railway-decks.js');
const SELF_TEST = process.argv.includes('--self-test');
const CLOSE_MAX_TRIANGLES = 12000;
const rail = JSON.parse(readFileSync(new URL('data/railway/1871.json', root), 'utf8'));

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

// the trestles, on the tracks' own lines (as tools/test_decks_solid_below.mjs lays them)
const tracks = rail.tracks.filter((t) => (t.deck ?? []).some((d) => d.kind !== 'bridge'));
const paths = tracks.map((t) => {
  const pts = t.centreline_local_m; const bed = t.bed_m; const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = cum.at(-1);
  return { length, at: (s) => {
    s = Math.max(0, Math.min(length, s));
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const seg = Math.max(cum[i] - cum[i - 1], 1e-9); const f = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
    const [a, b] = [pts[i - 1], pts[i]];
    const y = Array.isArray(bed) && bed.length === pts.length ? bed[i - 1] * (1 - f) + bed[i] * f : 3.25;
    return { e: a[0] + (b[0] - a[0]) * f, n: a[1] + (b[1] - a[1]) * f, te: (b[0] - a[0]) / seg, tn: (b[1] - a[1]) / seg, y };
  } };
});
const decks = D.buildDecks({ tracks, paths, spec: rail, terrain: { surfaceHeight: () => -2 }, maps: new Map() });
const cribs = D.buildCribs({ edge: rail.crib_edge, maps: new Map() });
// T-4325. Both layers keep their transforms as the pile geometry changes.
// A moving parent or explicit local edit must still reach the rendered mesh.
for (const {group,meshes} of [decks,cribs]) {
  const pile = meshes.find(m => m.userData.fineGeometry);
  need(meshes.every(m=>!m.matrixAutoUpdate), group.name + ' has unfixed cells');
  group.updateMatrixWorld(true);
  group.position.x = 50;
  group.updateMatrixWorld(true);
  need(pile.matrixWorld.elements[12] === 50, group.name + ' missed parent movement');
  pile.position.x = 3;
  pile.updateMatrix();
  group.updateMatrixWorld(false);
  need(pile.matrixWorld.elements[12] === 53, group.name + ' missed a local change');
  pile.position.x = group.position.x = 0;
  pile.updateMatrix();
  group.updateMatrixWorld(true);
}
const sidesOf = (g) => {
  // a cylinder's wall: its corners at its foot, the seam's doubled one and a lid's centre apart
  const p = g.attributes.position; let low = Infinity; for (let k = 0; k < p.count; k++) low = Math.min(low, p.getY(k));
  const seen = new Set();
  for (let k = 0; k < p.count; k++) if (Math.abs(p.getY(k) - low) < 1e-6) seen.add(`${Math.round(p.getX(k) * 1e4)},${Math.round(p.getZ(k) * 1e4)}`.replace(/-0\b/g, '0'));
  seen.delete('0,0');
  return seen.size;
};
const tri = (g) => g.index.count / 3;
const report = [];
const worst = {};
for (const [what, layer, plainSides] of [['trestle piles', decks, 7], ['crib fender piles', cribs, 8]]) {
  const cells = layer.meshes.filter((m) => m.userData.fineGeometry);
  need(cells.length > 0, `${what}: no cell carries a finer pile`);
  if (!cells.length) continue;
  const { plainGeometry: plain, fineGeometry: fine } = cells[0].userData;
  need(sidesOf(plain) === plainSides, `${what}: the plain pile has ${sidesOf(plain)} sides, ${plainSides} expected`);
  need(sidesOf(fine) === D.PILE_FINE_SIDES, `${what}: the finer pile has ${sidesOf(fine)} sides`);
  need(!!fine.attributes._confidence && fine.attributes._confidence.count === fine.attributes.position.count, `${what}: the finer pile is not graded`);
  plain.computeBoundingBox(); fine.computeBoundingBox();
  for (const k of ['min', 'max']) need(Math.abs(plain.boundingBox[k].y - fine.boundingBox[k].y) < 1e-6, `${what}: the finer pile is not the plain one's height`);
  need(Math.abs(plain.boundingBox.max.x - fine.boundingBox.max.x) < 0.02, `${what}: the finer pile is not the plain one's girth`);
  const per = tri(fine) - tri(plain);
  const eyeAt = (m, off = 0) => { const [x0, z0, x1, z1] = m.userData.cellBox; return { position: { x: (x0 + x1) / 2, y: 4.9, z: z0 - off } }; };
  const fineCells = () => cells.filter((m) => m.geometry === m.userData.fineGeometry);
  let piles = 0; let most = 0;
  for (const m of cells) { piles += m.count; most = Math.max(most, m.count); }
  for (const tier of ['full', 'balanced', 'light']) {
    const close = D.PILE_CLOSE_M[tier];
    let maxFine = 0; let maxAdded = 0;
    for (const m of cells) {
      layer.update(eyeAt(m), tier);
      const f = fineCells();
      if (tier === 'light') { need(f.length === 0, `${what} light: ${f.length} cells drew the finer pile`); continue; }
      need(f.includes(m), `${what} ${tier}: the cell the eye stands in (${m.name}) keeps the plain pile`);
      need(f.length <= D.PILE_CLOSE_CAP, `${what} ${tier}: ${f.length} cells drew the finer pile, over the cap of ${D.PILE_CLOSE_CAP}`);
      const eye = eyeAt(m).position;
      for (const c of f) {
        const [x0, z0, x1, z1] = c.userData.cellBox;
        const d = Math.hypot(Math.max(x0 - eye.x, 0, eye.x - x1), Math.max(z0 - eye.z, 0, eye.z - z1));
        need(d < close, `${what} ${tier}: ${c.name} draws the finer pile ${d.toFixed(1)} m from the eye`);
      }
      maxFine = Math.max(maxFine, f.length);
      maxAdded = Math.max(maxAdded, f.reduce((s, c) => s + c.count * per, 0));
      // and from past the reach, on this cell's far side, it is plain again
      layer.update(eyeAt(m, close + 1), tier);
      need(m.geometry === m.userData.plainGeometry || eyeAt(m, close + 1).position.z > m.userData.cellBox[1] - close, `${what} ${tier}: ${m.name} keeps the finer pile past its reach`);
    }
    // the eye gone: every cell plain
    layer.update({ position: { x: 1e6, y: 4.9, z: 1e6 } }, tier);
    need(fineCells().length === 0, `${what} ${tier}: ${fineCells().length} cells keep the finer pile with the eye gone`);
    if (tier !== 'light') {
      // the bound: the cap's worth of the fullest cells, whatever stand finds them together
      const bound = cells.map((m) => m.count).sort((x, y) => y - x).slice(0, D.PILE_CLOSE_CAP).reduce((s0, n) => s0 + n * per, 0);
      report.push(`${what} ${tier}: within ${close} m, ${maxFine} cells at once and +${maxAdded} triangles at the stands tried; never over +${bound}`);
      worst[tier] = (worst[tier] ?? 0) + bound;
    }
  }
  report.push(`${what}: ${piles} piles in ${cells.length} cells (the fullest ${most}); ${tri(plain)} triangles a pile, ${tri(fine)} near the eye (+${per})`);
}
if (SELF_TEST) {
  // the loop above ran with the cap's own assertion left to this one: a cap of one cell less than
  // the eye can have in reach must be reported, as must a cell kept fine on Light
  const cells = decks.meshes.filter((m) => m.userData.fineGeometry);
  let most = 0;
  for (const m of cells) {
    const [x0, z0, x1, z1] = m.userData.cellBox;
    decks.update({ position: { x: (x0 + x1) / 2, y: 4.9, z: z0 } }, 'full');
    most = Math.max(most, cells.filter((c) => c.geometry === c.userData.fineGeometry).length);
  }
  const capFires = most > D.PILE_CLOSE_CAP - 1;            // a cap one lower would be broken by the build as it is
  cells[0].geometry = cells[0].userData.fineGeometry;        // a cell left fine by hand
  decks.update({ position: { x: 1e6, y: 4.9, z: 1e6 } }, 'light');
  const restored = cells[0].geometry === cells[0].userData.plainGeometry;
  if (capFires) console.log(`  fires: a cap of ${D.PILE_CLOSE_CAP - 1}: the eye has ${most} cells in reach at once`);
  if (restored) console.log('  fires: a cell left fine is put back to the plain pile on Light');
  if (!capFires || !restored) console.error('FAIL: self-test: the cap or the restore is not exercised');
  process.exit(capFires && restored ? 0 : 1);
}
for (const tier of ['full', 'balanced']) {
  const t = worst[tier] ?? 0;
  need(t <= CLOSE_MAX_TRIANGLES, `${tier}: the close level can add ${t} triangles, over ${CLOSE_MAX_TRIANGLES}`);
  report.push(`${tier}: the close level adds at most ${t} triangles to a frame (trestle piles and fenders together)`);
}
for (const line of report) console.log(line);
decks.dispose(); cribs.dispose();
if (fails.length) { for (const f of fails.slice(0, 20)) console.error('FAIL ' + f); console.error(`pile close level 1871: FAIL (${fails.length})`); process.exit(1); }
console.log('pile close level 1871: PASS');
