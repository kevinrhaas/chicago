#!/usr/bin/env node
/**
 * The round walls of the context cities' landmarks (stacks, water tanks, gas holders, round houses:
 * renderers/web/js/landmarks.js, the `cylinder` part).
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it". Every cylinder was twelve, ten or eight flat walls whatever its
 * size, each lit as a flat wall. This builds the real 1871 and 1904 landmarks at every tier and
 * holds:
 *
 *   - 1871's cylinders are turned by their radius (cylinderSides), and the build's triangles rise
 *     by exactly what that costs; on Light (phones) the stacks keep their eight sides and the tanks
 *     and great drums cost under LIGHT_MAX_TRIANGLES over the whole city;
 *   - 1904 draws the triangles it drew at every tier and none of its corners turns (the sweep was
 *     1871's);
 *   - every corner of a round wall carries its own normal's turn (roundTurnByte) within a step of
 *     the true one, in the padding byte of the cell's compact normal, under a second name for the
 *     same buffer (no byte more); a corner of any other face carries 0;
 *   - the byte is never 0 for a round wall and never the +-127 an unbound attribute reads as.
 *
 *   node tools/test_landmark_round_walls.mjs [--self-test]
 *
 * --self-test requires the check to fire on a build whose turns are wiped (exit 0 when it does).
 * Exit 0 pass, 1 fail.
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const { createLandmarks, cylinderSides, roundTurnByte } = await import('../renderers/web/js/landmarks.js');
const SELF_TEST = process.argv.includes('--self-test');
const read = (path) => JSON.parse(fs.readFileSync(new URL(`data/${path}.json`, here), 'utf8'));
const OLD = { full: 12, balanced: 10, light: 8 };
const LIGHT_MAX_TRIANGLES = 800;

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

// the table and the byte
need(cylinderSides('full', 0.31) === 12 && cylinderSides('full', 1.1) === 16 && cylinderSides('full', 3.5) === 24 && cylinderSides('full', 15) === 48, 'full: sides by radius');
need(cylinderSides('balanced', 0.31) === 10 && cylinderSides('balanced', 1.1) === 12 && cylinderSides('balanced', 3.5) === 20 && cylinderSides('balanced', 15) === 32, 'balanced: sides by radius');
need(cylinderSides('light', 0.31) === 8 && cylinderSides('light', 1.1) === 8 && cylinderSides('light', 3.5) === 12 && cylinderSides('light', 15) === 16, 'light: stacks keep eight sides, tanks twelve, the great drums sixteen');
for (let d = -180; d <= 180; d += 0.5) {
  const a = (d * Math.PI) / 180; const b = roundTurnByte(Math.cos(a), Math.sin(a));
  need(b !== 0 && Math.abs(b) <= 126, `turn byte ${b} at ${d} degrees`);
  let off = Math.abs((b / 127) * 180 - d); if (off > 180) off = 360 - off;
  need(off <= 1.5, `turn at ${d} degrees reads ${((b / 127) * 180).toFixed(2)}`);
}

const report = [];
for (const year of ['1871', '1904']) {
  const doc = { ...read(`landmarks/${year}`), grounds: [] };
  const cyl = doc.landmarks.flatMap((L) => (L.parts ?? []).filter((p) => p[0] === 'cylinder'));
  for (const detail of ['full', 'balanced', 'light']) {
    const marks = createLandmarks({ doc, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail });
    const cells = []; marks.group.traverse((o) => { if (o.isMesh && o.material?.name === 'context-landmarks') cells.push(o); });
    const isMass = (o) => !/^landmark-openings/.test(o.name);
    need(cells.length > 0, `${year} ${detail}: no landmark cells`);
    let walls = 0; let upright = 0; let tris = 0;
    for (const m of cells) {
      const g = m.geometry; const n = g.attributes.normal; const t = g.attributes.aRoundTurn;
      if (isMass(m)) tris += g.index.count / 3;
      need(t === n, `${year} ${detail} ${m.name}: the turn is not a second name for the normals' buffer`);
      need(n.itemSize === 4 && n.array instanceof Int8Array, `${year} ${detail} ${m.name}: the normals are not compact`);
      const a = n.array;
      if (SELF_TEST) for (let k = 3; k < a.length; k += 4) a[k] = 0;
      for (let k = 0; k < a.length; k += 4) {
        const b = a[k + 3];
        if (!b) continue;
        walls++;
        need(Math.abs(b) <= 126, `${year} ${detail} ${m.name}: a turn byte of ${b}`);
        // an upright wall, or (the smooth sweep's round 3, 2026-12-24) a water tank's low conical roof
        if (a[k + 1] === 0) upright++; else need(a[k + 1] > 90 && a[k + 1] < 127, `${year} ${detail} ${m.name}: a turn on a face neither upright nor a tank roof's slope`);
        // the corner's own normal is within half a side (and a step) of its face's
        const face = (Math.atan2(a[k + 2], a[k]) * 180) / Math.PI; let off = Math.abs((b / 127) * 180 - face); if (off > 180) off = 360 - off;
        need(off <= 180 / 8 + 2.5, `${year} ${detail} ${m.name}: a corner turned ${off.toFixed(1)} degrees from its face`);
      }
    }
    // what the cylinders cost: a wall of two triangles and a lid's one a side (3 x sides - 2 each)
    const sidesOf = (p) => (year === '1871' ? cylinderSides(detail, Math.max(p[4], p[6]) / 2) : OLD[detail]);
    const wantWalls = year === '1871' ? cyl.reduce((s, p) => s + 4 * sidesOf(p), 0) : 0;   // another year's walls are lit as they were
    // the yards' small goods (barrels) are cylinders too, laid by the build and not in the record:
    // each keeps the tier's old sides, so what is over the record's own is a whole number of them
    const goods = upright - wantWalls;
    // the four water tanks' roofs are cones in the sides of the ring under them, three corners a side
    need(walls - upright === (year === '1871' ? 4 * 3 * cylinderSides(detail, 3.65) : 0), `${year} ${detail}: ${walls - upright} corners of conical roofs`);
    need(goods >= 0 && goods % (4 * OLD[detail]) === 0 && (year === '1871' ? walls > 0 : walls === 0), `${year} ${detail}: ${walls} round-wall corners, ${wantWalls} expected of ${cyl.length} cylinders`);
    const delta = cyl.reduce((s, p) => s + 3 * (sidesOf(p) - OLD[detail]), 0);
    if (year !== '1871') need(delta === 0, `${year} ${detail}: the cylinders' triangles moved by ${delta}`);
    // the phones' tier: a few hundred triangles over the whole city, and less than its arch heads give back
    if (year === '1871' && detail === 'light') need(delta > 0 && delta <= LIGHT_MAX_TRIANGLES, `1871 light: the cylinders cost ${delta} triangles, over ${LIGHT_MAX_TRIANGLES}`);
    // the same record built as a year without the rule: the triangles differ by the sides' cost alone
    const plain = createLandmarks({ doc: { ...doc, scene: 'plain' }, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail });
    let was = 0; plain.group.traverse((o) => { if (o.isMesh && o.material?.name === 'context-landmarks' && isMass(o)) was += o.geometry.index.count / 3; });
    plain.dispose();
    // (2026-12-24, round 3: 1871 also leaves off its unseen faces and rounds the tanks' roofs and the
    // coal heaps; tools/test_landmark_hidden_faces_1871.mjs holds those and the sum)
    need(year === '1871' || tris - was === delta, `${year} ${detail}: ${tris} triangles against ${was} without the rule, ${delta} expected`);
    report.push(`${year} ${detail}: ${cyl.length} cylinders, ${walls} round-wall corners, ${tris} triangles of masses (${delta >= 0 ? '+' : ''}${delta} for the sides)`);
    marks.dispose();
  }
}

// The arch heads of 1871's openings (landmark-openings.js ARCH_FINE): the outward face alone, in
// finer chords, for no triangle more than the two faces took.
{
  const { openingParts, archOutline, ARCH_PLAIN, ARCH_FINE } = await import('../renderers/web/js/landmark-openings.js');
  for (const shape of ['arch', 'parch']) {
    const was = 2 * (archOutline(shape, 1.2, 0.6, ARCH_PLAIN).length - 2); const now = archOutline(shape, 1.2, 0.6, ARCH_FINE).length - 2;
    need(now <= was, `${shape}: one fine face is ${now} triangles, its two plain faces were ${was}`);
    need(archOutline(shape, 1.2, 0.6, ARCH_FINE).length > archOutline(shape, 1.2, 0.6, ARCH_PLAIN).length, `${shape}: the fine outline has no more corners than the plain one`);
    // the fine outline is the same arch: same springing points, same crown, every corner on the plain curve's own line
    const fine = archOutline(shape, 1.2, 0.6, ARCH_FINE); const plain = archOutline(shape, 1.2, 0.6, ARCH_PLAIN);
    need(Math.abs(fine[0][0] - plain[0][0]) < 1e-9 && Math.abs(fine.at(-1)[0] - plain.at(-1)[0]) < 1e-9, `${shape}: the springing points moved`);
    const top = (o) => Math.max(...o.map((q) => q[1]));   // a round head on an odd count of chords has no corner at its crown: the finer one stands nearer it
    need(top(fine) <= 0.6 + 1e-9 && top(fine) >= top(plain) - 1e-9, `${shape}: the crown moved (${top(fine)} against ${top(plain)})`);
    if (shape === 'arch') for (const [s0, t0] of fine) need(Math.abs((s0 / 0.6) ** 2 + (t0 / 0.6) ** 2 - 1) < 1e-9, 'arch: a corner off the half circle');
  }
  const doc = read('landmarks/1871'); let heads = 0; let signed = 0;
  for (const L of doc.landmarks) { if (L.dress) continue; for (const q of openingParts(L)) if (q[0] !== 'box') { heads++; if (q[8] === 1 || q[8] === -1) signed++; } }
  need(heads > 1000 && signed === heads, `1871: ${signed} of ${heads} arch heads say the way out of their wall`);
  // the way out IS out: a hand's breadth behind a head is its landmark's wall, and before it open air
  let backed = 0; let fronted = 0;
  const within = (L, x, y, z) => (L.parts ?? []).some((q) => q[0] === 'box' && Math.abs(x - q[1]) < q[4] / 2 && Math.abs(z - q[2]) < q[6] / 2 && y > q[3] && y < q[3] + q[5]);
  for (const L of doc.landmarks) {
    if (L.dress) continue;
    for (const q of openingParts(L)) {
      if (q[0] === 'box') continue;
      const [, x, z, y, w, , d, , way] = q; const alongX = w <= d;
      const at = (off) => within(L, x + (alongX ? way * off : 0), y + 0.05, z + (alongX ? 0 : way * off));
      if (at(-0.3)) backed++;
      if (!at(0.3)) fronted++;
    }
  }
  need(backed >= heads * 0.999, `1871: ${backed} of ${heads} arch heads have their wall behind them`);
  need(fronted >= heads * 0.98, `1871: ${fronted} of ${heads} arch heads look out into the open`);
  report.push(`1871: ${backed} of ${heads} arch heads stand on a wall behind them, ${fronted} look into the open`);
  report.push(`1871: ${heads} arch heads, each its outward face alone: a round head on ${ARCH_FINE.round} chords (${ARCH_PLAIN.round} before), a pointed one on ${ARCH_FINE.pointed} a side (${ARCH_PLAIN.pointed} before)`);
  // and they face out: a head's one face looks away from its landmark's wall (its normal's side of the wall plane holds no wall)
  const marks = createLandmarks({ doc: { ...doc, grounds: [] }, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail: 'full' });
  const plain = createLandmarks({ doc: { ...doc, scene: 'plain', grounds: [] }, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail: 'full' });
  const tri = (m) => { let t = 0; m.group.traverse((o) => { if (o.isMesh && /^landmark-openings/.test(o.name)) t += o.geometry.index.count / 3; }); return t; };
  need(tri(marks) <= tri(plain) && tri(marks) > 0, `1871 full: the openings draw ${tri(marks)} triangles, ${tri(plain)} with two-faced heads`);
  report.push(`1871 full: the openings draw ${tri(marks)} triangles (${tri(plain)} with two-faced heads)`);
  marks.dispose(); plain.dispose();
  // and on the phones' tier the heads give back more than the cylinders take
  const lm = createLandmarks({ doc: { ...doc, grounds: [] }, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail: 'light' });
  const lp = createLandmarks({ doc: { ...doc, scene: 'plain', grounds: [] }, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail: 'light' });
  const all = (m) => { let t = 0; m.group.traverse((o) => { if (o.isMesh && o.material?.name === 'context-landmarks') t += o.geometry.index.count / 3; }); return t; };
  need(all(lm) <= all(lp), `1871 light: the landmarks draw ${all(lm)} triangles, ${all(lp)} before the sweep`);
  report.push(`1871 light: the landmarks and their openings draw ${all(lm)} triangles (${all(lp)} before the sweep)`);
  lm.dispose(); lp.dispose();
}

if (SELF_TEST) {
  const fired = fails.some((f) => /round-wall corners/.test(f));
  console.log(fired ? `  fires: a build with its turns wiped: ${fails.find((f) => /round-wall corners/.test(f))}` : 'FAIL: self-test: the wiped turns were not caught');
  process.exit(fired ? 0 : 1);
}
for (const line of report) console.log(line);
if (fails.length) { for (const f of fails.slice(0, 20)) console.error('FAIL ' + f); console.error(`landmark round walls: FAIL (${fails.length})`); process.exit(1); }
console.log('landmark round walls: PASS');
