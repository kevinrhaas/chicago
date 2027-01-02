// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553: every man his own suit. The owner, 2026-11-29: "everyone looks so the same, you should
// for the men vary the tie patterns, the shirt color or pattern if you can and the same with the
// jackets ... maybe even some cut differences". It must:
//  1. deal every Prairie Avenue gentleman of 1904 his own cut (sack or frock coat), cloth, shade,
//     waistcoat, trousers, shirt, tie and hat, none alike, the same every time, in figures the
//     cloth shader draws; a servant in black with a white shirt and a black tie;
//  2. keep what a record says: an 1871 man's coat stays in its colour family, his waistcoat,
//     trousers, cut and hat as recorded; a dress chosen by name (`wear`, `look`) or a portrait's
//     is worn as it is;
//  3. write every season whole (a straw boater only in summer);
//  4. say on a Prairie card the suit he is drawn in;
//  5. give the lapels' silk its own mesh, so a tie can be coloured, and cut a sack coat's skirts
//     level at the hip, the hem on one line.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const M = await import(new URL('renderers/web/js/human-menswear.js', here));
const { finerySpec } = await import(new URL('renderers/web/js/human-finery.js', here));
const { dressInSeason } = await import(new URL('renderers/web/js/human-looks.js', here));
const { wornDress } = await import(new URL('renderers/web/js/human-wear.js', here));
const read = async (p) => JSON.parse(await fs.readFile(new URL(p, here), 'utf8'));
const B = M.BODIES.glessner_john_j_1904;
let checks = 0;
const ok = (c, m) => { assert(c, m); checks++; };

// 1. Prairie Avenue, 1904.
const persons = (await read('assets/humans/web/hm08_variation_persons.json')).persons;
const men = Object.entries(persons).filter(([, v]) => v.scene === '1904' && M.bodyOf(null, v.dress ?? {}) === 'glessner_john_j_1904');
ok(men.length > 100, `${men.length} gentlemen of 1904`);
const seen = new Set();
let sack = 0, gentry = 0, boaters = 0, silk = 0, figuredTies = 0, ownVests = 0;
for (const [id, v] of men) {
  const actor = { personId: id, instance: { scene: '1904', appearance: { asset_id: 'glessner_john_j_1904' } } };
  const a = wornDress(v.dress, actor), b = wornDress(v.dress, actor);
  ok(JSON.stringify(a) === JSON.stringify(b), `${id}: the same suit every time`);
  if (/portrait/.test(v.dress.worn ?? '')) { ok(!a.seasons || !Object.keys(a.seasons).length || a.seasons.summer.colours[B.tie] === undefined, `${id}: a portrait's dress as it is`); continue; }
  for (const s of M.SEASONS) {
    const d = dressInSeason(a, s);
    ok(d.colours?.[B.tie] && d.colours?.[M.FACING] && d.colours?.[B.coat] && d.colours?.[B.trousers] && d.colours?.[B.shirt], `${id} ${s}: his tie, lapels, coat, trousers and shirt are his own`);
    for (const [k, f] of Object.entries(d.finery ?? {})) ok(finerySpec(f), `${id} ${s}: ${k}'s figure is one the shader draws`);
    if (s !== 'summer') ok(d.hat?.kind !== 'straw', `${id}: no straw hat in ${s}`);
  }
  const d = dressInSeason(a, 'summer');
  const servant = /_c1900_/.test(id);
  if (servant) {
    ok(d.colours[B.coat].every((x) => x < 0.03) && d.colours[B.shirt].every((x) => x > 0.7) && !d.finery?.[B.tie] && !d.finery?.[B.coat], `${id}: a servant in black, white shirt, plain black tie`);
    continue;
  }
  gentry++;
  if (d.hide.includes(B.skirts)) sack++;
  if (d.hat?.kind === 'straw') boaters++;
  if (d.hat?.stuff === 'plush') silk++;
  if (d.finery?.[B.tie]) figuredTies++;
  if (d.pieces?.[B.waistcoat]) ownVests++;
  ok(d.hide.includes(B.skirts) || d.colours[M.FACING].every((x) => x < 0.02), `${id}: a frock coat's lapels in black silk`);
  seen.add(JSON.stringify([d.colours[B.coat], d.finery?.[B.coat]?.pattern?.kind, d.colours[B.tie], d.finery?.[B.tie]?.pattern?.kind, d.pieces?.[B.waistcoat], d.colours[B.trousers], d.colours[B.shirt], d.hat?.kind, d.hide.includes(B.skirts)]));
}
ok(seen.size === gentry, `no two gentlemen alike (${seen.size} of ${gentry})`);
ok(sack / gentry > 0.4 && sack / gentry < 0.75, `most in sack coats, some in frock coats (${sack} of ${gentry})`);
ok(boaters > 3 && silk > 3 && figuredTies / gentry > 0.4 && ownVests > 10, `boaters ${boaters}, silk hats ${silk}, figured ties ${figuredTies}, own waistcoats ${ownVests}`);

// 2. What a record says is kept.
const p71 = (await read('assets/humans/web/hm08_variation_persons_1871.json')).persons;
let kept = 0;
for (const [id, v] of Object.entries(p71)) {
  if (M.bodyOf(null, v.dress ?? {}) !== 'glessner_john_j_1904' || kept >= 200) continue;
  const actor = { personId: id, instance: { scene: '1871', appearance: { asset_id: 'glessner_john_j_1904' } } };
  const t = wornDress(v.dress, actor);
  for (const s of M.SEASONS) {
    const own = dressInSeason(v.dress, s), d = dressInSeason(t, s);
    const c0 = own.colours[B.coat], c1 = d.colours[B.coat];
    ok(c0.every((x, i) => c1[i] >= x * 0.7 - 0.002 && c1[i] <= x * 1.35 + 0.002), `${id} ${s}: the coat in its recorded colour's shade`);
    ok(JSON.stringify(d.colours[B.trousers]) === JSON.stringify(own.colours[B.trousers]), `${id} ${s}: trousers as recorded`);
    ok((own.hide ?? []).every((h) => d.hide.includes(h)) && d.hide.includes(B.skirts) === (own.hide ?? []).includes(B.skirts), `${id} ${s}: the cut as recorded`);
    ok(JSON.stringify(d.hat ?? null) === JSON.stringify(own.hat ?? null) || !own.hat, `${id} ${s}: the hat as recorded`);
    if (own.pieces?.[B.waistcoat]) ok(JSON.stringify(d.pieces[B.waistcoat]) === JSON.stringify(own.pieces[B.waistcoat]), `${id}: the waistcoat as recorded`);
  }
  kept++;
}
ok(kept > 100, `${kept} men of 1871 checked`);
const chosen = wornDress({ wear: 'working_coat_1904', look: 'brown' }, { personId: 'visitor', instance: { scene: '1904', appearance: { asset_id: 'glessner_john_j_1904' } } });
ok(!chosen.finery && !chosen.colours[B.tie] && JSON.stringify(chosen.colours[M.FACING]) === JSON.stringify(chosen.colours[B.coat]), 'a chosen working coat as chosen, its lapels of its own cloth');
const labour = M.tailorDress({ colours: { garment_upper__shirt_unbleached_1835: [0.6, 0.56, 0.47] }, worn: 'a red check shirt, a green waistcoat' }, { key: 'x', asset: 'mahoney_patrick_1835', year: 1835 });
ok(!labour.finery?.garment_upper__shirt_unbleached_1835, 'a shirt whose words name its figure is not given another');

// 4. The card.
const [gid, gv] = men.find(([id, v]) => !/_c1900_/.test(id) && /coat and trousers$/.test(v.dress.worn));
const words = M.suitWords(gv.dress, { key: gid, asset: 'glessner_john_j_1904', year: 1904, season: 'summer' });
ok(/(sack|frock) coat/.test(words) && /tie/.test(words) && !/coat and trousers$/.test(words), `a Prairie card names his suit: "${words}"`);

// 5. The lapels' silk, and a sack coat's hem.
const skinned = (geo, name) => {
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const m = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name: 'accessory__silk_tie_black' }));
  m.name = name; m.bind(new THREE.Skeleton([new THREE.Bone()]));
  return m;
};
const tieGeo = new THREE.PlaneGeometry(0.05, 0.4, 2, 8);
const root = new THREE.Group(), tie = skinned(tieGeo, 'g_four_in_hand_tie_lod0'); root.add(tie);
M.markTies(root);
const facing = new THREE.PlaneGeometry(0.06, 0.2, 2, 6).translate(0.1, 0, 0), n0 = tieGeo.attributes.position.count;
const merged = new THREE.BufferGeometry();
for (const k of ['position', 'normal', 'uv']) {
  const a = tieGeo.attributes[k], b = facing.attributes[k];
  merged.setAttribute(k, new THREE.Float32BufferAttribute([...a.array, ...b.array], a.itemSize));
}
merged.setIndex([...tieGeo.index.array, ...[...facing.index.array].map((i) => i + n0)]);
tie.geometry = merged;
const mergedSkin = skinned(merged, 'x');   // weights for the grown geometry
tie.geometry = mergedSkin.geometry;
const tris = merged.index.count / 3;
ok(JSON.stringify(M.splitLapelSilk(root)) === JSON.stringify(['g_lapel_silk_lod0']), 'the lapels\' silk split off');
const silkMesh = root.children.find((o) => o.name === 'g_lapel_silk_lod0');
ok(silkMesh.material.name === M.FACING && silkMesh.material !== tie.material && silkMesh.geometry.attributes.position === tie.geometry.attributes.position, 'its own material, the tie\'s points');
ok(tie.geometry.index.count / 3 === tieGeo.index.count / 3 && silkMesh.geometry.index.count / 3 === tris - tieGeo.index.count / 3, 'the tie keeps its own triangles, the silk the rest');
ok([...tie.geometry.index.array].every((i) => i < n0), 'the tie draws only its own points');
// A knot added to the tie as a piece of its own before the lapels were laid (PR 2516) stays the tie's.
{
  const t0 = new THREE.PlaneGeometry(0.05, 0.4, 2, 8), knot = new THREE.BoxGeometry(0.02, 0.026, 0.013).translate(0, 0.21, 0.01);
  const lap = new THREE.PlaneGeometry(0.06, 0.2, 2, 6).translate(0.1, 0, 0);
  const g = new THREE.BufferGeometry(), parts = [t0, knot, lap], offs = [];
  let at = 0; for (const q of parts) { offs.push(at); at += q.attributes.position.count; }
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, new THREE.Float32BufferAttribute(parts.flatMap((q) => [...q.attributes[k].array]), parts[0].attributes[k].itemSize));
  g.setIndex(parts.flatMap((q, j) => [...q.index.array].map((i) => i + offs[j])));
  g.userData.chicagoLaidFrom = offs[2];
  const r3 = new THREE.Group(), t3 = skinned(t0.clone(), 'k_four_in_hand_tie_lod0'); r3.add(t3);
  M.markTies(r3);
  t3.geometry = skinned(g, 'y').geometry; t3.geometry.userData.chicagoLaidFrom = offs[2];
  ok(JSON.stringify(M.splitLapelSilk(r3)) === JSON.stringify(['k_lapel_silk_lod0']), 'a knotted tie\'s lapels split off');
  const s3 = r3.children.find((o) => o.name === 'k_lapel_silk_lod0');
  ok([...t3.geometry.index.array].every((i) => i < offs[2]) && [...s3.geometry.index.array].every((i) => i >= offs[2]), 'the knot stays with the tie, only the laid silk goes');
  ok(t3.geometry.index.count === t0.index.count + knot.index.count, 'the tie keeps its own and its knot\'s triangles');
  // T-4390: a coat's hip buttons are sewn into the tie's mesh before its knot. They go with the coat's
  // silk, or a dark tie shows as two black dots on the back of a waiter's white coat.
  const r4 = new THREE.Group(), t4 = skinned(t0.clone(), 'k_four_in_hand_tie_lod0'); r4.add(t4);
  M.markTies(r4);
  const button = new THREE.SphereGeometry(0.008, 6, 4).translate(0.045, 0, -0.2), b = new THREE.BufferGeometry(), four = [t0, button, knot, lap], at4 = [];
  let k4 = 0; for (const q of four) { at4.push(k4); k4 += q.attributes.position.count; }
  for (const k of ['position', 'normal', 'uv']) b.setAttribute(k, new THREE.Float32BufferAttribute(four.flatMap((q) => [...q.attributes[k].array]), four[0].attributes[k].itemSize));
  b.setIndex(four.flatMap((q, j) => [...q.index.array].map((i) => i + at4[j])));
  t4.geometry = skinned(b, 'z').geometry; t4.geometry.userData.chicagoLaidFrom = at4[3]; t4.userData.chicagoCoatButtons = [[0.045, 0, -0.2, 0.027]];
  M.splitLapelSilk(r4);
  const s4 = r4.children.find((o) => o.name === 'k_lapel_silk_lod0');
  ok(s4.geometry.index.count === button.index.count + lap.index.count && t4.geometry.index.count === t0.index.count + knot.index.count, 'the hip buttons go with the coat\'s silk, the knot stays with the tie');
}
const skirtsGeo = new THREE.CylinderGeometry(0.2, 0.26, 0.6, 24, 7, true);
const skirts = skinned(skirtsGeo, 'g_frock_coat_skirts_lod0'); skirts.material.name = 'garment_outer__frock_coat_black';
const r2 = new THREE.Group(); r2.add(skirts);
ok(JSON.stringify(M.cutSackSkirts(r2)) === JSON.stringify(['g_sack_skirts_lod0']), 'a sack coat\'s skirts made');
const sk = r2.children.find((o) => o.name === 'g_sack_skirts_lod0'), P = sk.geometry.attributes.position;
const hem = 0.3 - M.SACK.length * 0.6;
let low = Infinity, onLine = 0;
for (const i of sk.geometry.index.array) { const y = P.getY(i); low = Math.min(low, y); if (Math.abs(y - hem) < 1e-5) onLine++; }
ok(Math.abs(low - hem) < 1e-5 && onLine >= 24, `its hem level on one line (${onLine} points on it)`);
ok(sk.visible === false && sk.material === skirts.material, 'hidden until worn, in the coat\'s own cloth');
M.wearCut(r2, { hide: [B.skirts] });
ok(sk.visible === true, 'worn when the frock skirts are set aside');
M.wearCut(r2, { hide: [] });
ok(sk.visible === false, 'not with a frock coat');
{ // T-4740: no leg skin under the suit's long trousers on the far levels (coverLegs).
  const names = ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'spine_01'];
  const man = (lod, trousers) => {
    // A standing tube, one bone a band: foot to 0.1 m, calf to 0.5, thigh to 0.9, hips to 1.1, back above.
    const geo = new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8, 30, true).translate(0, 0.75, 0), p = geo.attributes.position, at = [], w = [];
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); at.push(y < 0.1 ? 3 : y < 0.5 ? 2 : y < 0.9 ? 1 : y < 1.1 ? 0 : 4, 0, 0, 0); w.push(1, 0, 0, 0); }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(at, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
    const bones = names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }), root = new THREE.Group(), skel = new THREE.Skeleton(bones);
    for (const name of [`m_body_0_lod${lod}`, ...(trousers ? [`m_straight_trousers_lod${lod}`] : [])]) { const m = new THREE.SkinnedMesh(name.includes('body') ? geo : geo.clone(), new THREE.MeshStandardMaterial()); m.name = name; m.bind(skel); root.add(m); }
    return { root, geo, n: geo.index.count, v: p.count };
  };
  const far = man(3, true); M.cutSackSkirts(far.root);
  const left = [...far.geo.index.array].map((i) => far.geo.attributes.position.getY(i));
  ok(far.geo.index.count < far.n && !left.some((y) => y > 0.2 && y < 1.0), 'no leg skin is drawn under far trousers');
  ok(left.some((y) => y < 0.1) && left.some((y) => y > 1.3) && far.geo.attributes.position.count === far.v, 'the foot, the back and every vertex stay');
  for (const [lod, trousers, why] of [[0, true, 'the near level keeps its legs'], [3, false, 'bare legs are never cut']]) { const o = man(lod, trousers); M.cutSackSkirts(o.root); ok(o.geo.index.count === o.n, why); }
}

console.log(`menswear: ${gentry} gentlemen of 1904 each his own (${sack} sack coats, ${figuredTies} figured ties, ${ownVests} waistcoats of their own, ${boaters} boaters, ${silk} silk hats), ${kept} men of 1871 as recorded, the lapels' silk its own, a sack coat's hem level: ${checks} checks PASS`);
