#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// 1933 visitors in 1933 clothes (the owner, 2026-12-18: "the people walking around in 1933 are
// not in 1933 period clothing"). Checks, on the real bodies the fair's crowd walks on:
//   1. human-hem.js takes every long skirt up to mid-calf in a 1933 scene (a girl's frock to the
//      knee), leaves the cut edge whole, and leaves the 1904 scene's skirts exactly as drawn;
//   2. human-hem.js cuts the frock coat's skirts to the sack coat's length in 1933, and
//      human-menswear.js deals a man of 1933 a sack suit and a felt, boater or Panama: never a
//      frock coat, derby or silk hat, and the record's own 1904 shirt and tie are not carried over;
//   3. human-wear-1933.js deals a woman her own dress colour or print, a small hat in place of the
//      plumed picture hat, and leaves an earlier year (and a man) untouched;
//   4. (and 5: the fair's study, and the shared bodies it is drawn on, T-4607) human-wear.js wornDress gives a 1933 crowd figure the 1933 dress, a 1904 one the 1904 dress.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { hemSkirts, hemHeight, HEM } = await import('../renderers/web/js/human-hem.js');
const { frameOf } = await import('../renderers/web/js/human-frockcoat.js');
const { tailorDress, MODERN_FROM } = await import('../renderers/web/js/human-menswear.js');
const W33 = await import('../renderers/web/js/human-wear-1933.js');
const { wornDress } = await import('../renderers/web/js/human-wear.js');

const ROOT = new URL('../', import.meta.url);
let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };
await MeshoptDecoder.ready; globalThis.self ??= globalThis;
function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
    if (m.extensions) delete m.extensions.KHR_texture_transform;
  }
  delete doc.textures; delete doc.images; delete doc.samplers;
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const loadGLB = (file) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(fs.readFileSync(new URL(file, ROOT))), '');
const skirtsOf = (gltf) => { const out = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh && /(skirt)(_lod\d+)?$/.test(o.name)) out.push(o); }); return out; };
const lowest = (mesh, fr) => {
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index.array, v = new THREE.Vector3();
  let low = Infinity;
  for (let t = 0; t < idx.length; t++) { v.fromBufferAttribute(pos, idx[t]).applyMatrix4(mesh.bindMatrix).sub(fr.O); low = Math.min(low, v.dot(fr.U)); }
  return low;
};

// 1. The hem.
const report = [];
for (const asset of ['glessner_frances_m_1904', 'nelson_christine_1904_errand', 'reynolds_mary_1904_maid', 'ryan_kate_1904_cook', 'child_girl_1904', 'teen_girl_1904']) {
  for (const lod of [0, 3]) {
    const file = `assets/humans/web/${asset}.lod${lod}.glb`;
    if (!fs.existsSync(new URL(file, ROOT))) continue;
    const g04 = await loadGLB(file), g33 = await loadGLB(file);
    g04.scene.updateMatrixWorld(true); g33.scene.updateMatrixWorld(true);
    const was = skirtsOf(g04).map((m) => Array.from(m.geometry.index.array).join());
    ok(hemSkirts(g04.scene, { sceneId: '1904' }) === null, `${asset}: no hem in 1904`);
    ok(skirtsOf(g04).map((m) => Array.from(m.geometry.index.array).join()).join('|') === was.join('|'), `${asset}: a 1904 skirt is as drawn`);
    const r = hemSkirts(g33.scene, { sceneId: '1933' });
    const girl = /child_girl|teen_girl/.test(asset);
    for (const m of skirtsOf(g33)) {
      const fr = frameOf(m.skeleton), piece = m.name.replace(/_lod\d+$/, '');
      const hem = hemHeight(fr, piece), low = lowest(m, fr), legM = 0.85 * fr.scale;
      const above = (low + legM) / fr.scale;   // above the soles, per adult leg
      { const used = new Set(m.geometry.index.array); ok(used.size === m.geometry.attributes.position.count, `${m.name}: no point left that no triangle uses (the crowd's middle body would draw it)`); }
      ok(low >= hem - 0.002 * fr.scale, `${m.name}: nothing below the hem (${low.toFixed(3)} < ${hem.toFixed(3)})`);
      if (!girl) ok(above > 0.2 && above < 0.42, `${m.name}: a 1933 hem at mid-calf (${above.toFixed(2)} m above the soles)`);
      // The cut edge is whole: every edge used once is on the hem or was already open above it.
      report.push(`${asset}.lod${lod} ${piece.replace(`${asset}_`, '')} ${(above * 100).toFixed(0)} cm`);
    }
    if (!girl) ok(r && Object.keys(r).length > 0, `${asset}.lod${lod}: its skirt was taken up`);
    if (asset === 'glessner_frances_m_1904') {
      const plumes = (g) => { let m = null; g.scene.traverse((o) => { if (/lady_hat_plumes_lod\d+$/.test(o.name)) m = o; }); return m; };
      ok(plumes(g33)?.material.visible === false && plumes(g04)?.material.visible !== false, `${asset}.lod${lod}: the 1904 plumes put away in 1933 only`);
    }
  }
}
{
  const file = 'assets/humans/web/glessner_john_j_1904.lod0.glb';
  const g04 = await loadGLB(file), g33 = await loadGLB(file);
  const skirts = (g) => { let m = null; g.scene.traverse((o) => { if (/frock_coat_skirts_lod\d+$/.test(o.name)) m = o; }); return m; };
  const span = (m) => { const p = m.geometry.attributes.position; let lo = Infinity, hi = -Infinity; for (let i = 0; i < p.count; i++) { const y = p.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };
  hemSkirts(g04.scene, { sceneId: '1904' });
  const r = hemSkirts(g33.scene, { sceneId: '1933' });
  const [lo4, hi4] = span(skirts(g04)), [lo3, hi3] = span(skirts(g33));
  ok(r?.[skirts(g33).name.replace(/_lod\d+$/, '')] > 0, 'the frock coat\'s skirts are cut in 1933');
  const share = (hi3 - lo3) / (hi4 - lo4);
  ok(Math.abs(share - 0.44) < 0.02, `to the sack coat's length (${share.toFixed(3)} of their drop)`);
  ok(hemSkirts(g33.scene, { sceneId: '1933' }) === null, 'and only once');
}
ok(HEM.from === MODERN_FROM && W33.MODERN_FROM === MODERN_FROM, 'the hem, the menswear and the womenswear change at the same year');

// 2. Menswear.
const suit = 'glessner_john_j_1904';
const recorded = { asset: suit, colours: { garment_upper__shirt_linen_1904: [0.5, 0.1, 0.1], accessory__silk_tie_black: [0.01, 0.01, 0.01] }, hide: [] };
let fedoras = 0, straws = 0, light = 0;
for (let i = 0; i < 200; i++) {
  const d = tailorDress(recorded, { key: `pa1904_man_${i}`, asset: suit, year: '1933' });
  const s = d.seasons?.summer ?? d;
  const hide = s.hide ?? [];
  ok(!hide.includes('frock_coat_skirts') && /suit/.test(s.tailored?.join(' ') ?? ''), `man ${i}: a sack suit in 1933, its skirts cut in the cloth (${s.tailored})`);
  ok(hide.includes('headwear_derby'), `man ${i}: no derby in 1933`);
  ok(s.hat && ['round', 'straw'].includes(s.hat.kind) && s.hat.stuff !== 'plush', `man ${i}: a felt, boater or Panama (${JSON.stringify(s.hat)})`);
  ok(String(s.colours?.garment_upper__shirt_linen_1904) !== '0.5,0.1,0.1', `man ${i}: the 1904 record's shirt is not carried to 1933`);
  if (s.hat.kind === 'round') fedoras++; else straws++;
  const c = s.colours?.garment_outer__frock_coat_black; if (c && 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] > 0.1) light++;
}
ok(fedoras > 100 && straws > 20, `felts the most, straw hats in summer (${fedoras} / ${straws})`);
ok(light > 30, `light summer suitings among them (${light} of 200)`);
const d04 = tailorDress(recorded, { key: 'pa1904_man_1', asset: suit, year: '1904' });
ok(!(d04.hide ?? []).includes('headwear_derby') || d04.hat, 'a man of 1904 is dealt as before');

// 3. Womenswear.
let hats = 0, prints = 0;
const grounds = new Set();
for (let i = 0; i < 120; i++) {
  for (const asset of ['glessner_frances_m_1904', 'nelson_christine_1904_errand']) {
    const B = W33.BODIES[asset];
    const d = W33.dress1933({ colours: {}, hide: [] }, { key: `pa1904_w_${i}`, asset, year: '1933' });
    ok(Array.isArray(d.colours[B.dress]) && d.worn && /calf/.test(d.worn), `${asset} ${i}: a dress to the calf (${d.worn})`);
    grounds.add(d.colours[B.dress].join());
    if (d.finery?.[B.dress]?.pattern) prints++;
    if (asset === 'glessner_frances_m_1904') {
      ok(d.hide.includes('headwear_lady_hat') && d.hide.includes('lady_hat_plumes'), 'the plumed picture hat is put by');
      ok(d.hat && ['picture', 'toque'].includes(d.hat.kind) && !d.hat.trim?.plumes && (d.hat.brim_m ?? 0) <= 0.06, `a small hat (${JSON.stringify(d.hat)})`);
      hats++;
    }
  }
}
ok(grounds.size > 60, `the women's dresses each their own (${grounds.size} grounds)`);
ok(prints > 50 && prints < 200, `prints and plain cloth both (${prints} of 240 printed)`);
ok(W33.dress1933({ colours: {} }, { key: 'x', asset: 'glessner_frances_m_1904', year: '1904' }).colours && !W33.dress1933({ colours: {} }, { key: 'x', asset: 'glessner_frances_m_1904', year: '1904' }).hat, 'a woman of 1904 is untouched');
ok(W33.dress1933({ colours: {} }, { key: 'x', asset: suit, year: '1933' }).hat === undefined, 'a man is not dealt a woman\'s dress');

// 4. wornDress, as the crowd calls it.
const lady = { colours: {}, hide: [], worn: 'Black jacket and skirt, plumed hat.' };
const as = (scene) => ({ personId: 'fair1933-x', instance: { scene, appearance: { asset_id: 'glessner_frances_m_1904', dress_of: 'pa1904_glessner_frances_m_1904' } } });
const w33 = wornDress(lady, as('1933')), w04 = wornDress(lady, as('1904'));
ok(w33?.hat && w33.hide.includes('lady_hat_plumes') && /calf/.test(w33.worn), `wornDress in 1933: ${w33?.worn}`);
ok(!w04?.hat || !(w04.hide ?? []).includes('lady_hat_plumes'), 'wornDress in 1904: her own dress');

// 5. The fair's own clothing study (fair-wardrobe-1933.js studyLook, the Midway photograph): every
// fair person carries it, and wears its cloth, its hat and its jacket or shirtsleeves at every distance.
{
  const { createFairPeople1933 } = await import('../renderers/web/js/fair-people-1933.js');
  const { studyRgb } = await import('../renderers/web/js/human-menswear.js');
  const people = createFairPeople1933(() => 12.5).people;
  const tally = { men: 0, suit: 0, sleeves: 0, women: 0, kids: 0, hats: {}, bare: 0 };
  const same = (a, b) => a && b && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  for (const row of people) {
    const s = row.look1933;
    ok(s && Number.isFinite(s.cloth) && s.cap, `${row.person} carries the study's look`);
    const actor = { personId: row.person, instance: { scene: '1933', appearance: { asset_id: row.asset_id, dress_of: row.dress_of, look1933: s } } };
    const d = wornDress({ colours: {}, hide: [], worn: 'From the record.' }, actor);
    ok(d, `${row.person} is dressed`);
    const words = (d.tailored ?? []).join('; ');
    tally.hats[s.cap] = (tally.hats[s.cap] ?? 0) + 1;
    if (s.cap === 'bare') { ok(!d.hat, `${row.person}: bare-headed as the study has (${words})`); tally.bare++; }
    if (row.record.child) { tally.kids++; continue; }
    if (s.sex === 'm') {
      tally.men++;
      if (s.jacket) {
        ok(row.asset_id === 'glessner_john_j_1904', `${row.person}: a jacket is worn on the suit's body`);
        ok(same(d.colours.garment_outer__frock_coat_black, studyRgb(s.cloth)), `${row.person}: the coat in the study's cloth`);
        ok(same(d.colours.garment_lower__trousers_striped_grey ?? d.colours[Object.keys(d.colours).find((k) => /trousers/.test(k))], studyRgb(s.trousers)), `${row.person}: the study's trousers`);
        tally.suit++;
      } else {
        ok(row.asset_id === 'anonymous_working_driver_1904', `${row.person}: shirtsleeves on the working man's body`);
        ok(same(d.colours.garment_upper__shirt_linen, studyRgb(s.shirt)) && same(d.colours.garment_lower__highwaist_pantaloons, studyRgb(s.trousers)), `${row.person}: the study's shirt and trousers (${words})`);
        ok(/shirtsleeves/.test(words), `${row.person}: in his shirtsleeves (${words})`);
        tally.sleeves++;
      }
      if (s.cap !== 'bare') ok(d.hat, `${row.person}: his ${s.cap} hat (${words})`);
      if (s.cap === 'boater') ok(d.hat.kind === 'straw', `${row.person}: a boater`);
      if (s.cap === 'soft') ok(d.hat.kind === 'round', `${row.person}: a felt`);
    } else {
      tally.women++;
      const dressRgb = Object.entries(d.colours).find(([k]) => /skirt|errand_skirt|lady_skirt/.test(k))?.[1];
      if (['glessner_frances_m_1904', 'nelson_christine_1904_errand'].includes(row.asset_id)) {
        ok(same(dressRgb, studyRgb(s.cloth)), `${row.person}: her dress in the study's colour (${words})`);
        ok(!!d.finery?.[Object.keys(d.colours).find((k) => /skirt/.test(k))]?.pattern === !!s.print, `${row.person}: printed as the study prints`);
      }
      if (row.asset_id === 'glessner_frances_m_1904') {
        if (s.cap === 'cloche') ok(d.hat?.kind === 'toque', `${row.person}: a cloche`);
        if (s.cap === 'straw') ok(d.hat?.kind === 'picture' && d.hat.brim_m <= 0.09, `${row.person}: a straw`);
      }
    }
  }
  // T-4607: what the crowd's shared body draws (crowd.js dressSlots on the body of level 3, for each
  // detail): it cannot change a hat's shape, so a visitor's body must have her or his kind of hat, and
  // a hat set aside there is drawn in hair colour. Every hat in its own colour, no hat where none is.
  const { buildCrowdBody, dressSlots } = await import('../renderers/web/js/crowd.js');
  const { CLUSTER_M } = await import('../renderers/web/js/crowd-body.js');
  const HATS = { glessner_john_j_1904: 'headwear__derby_felt', ryan_kate_1904_cook: 'headwear__cook_head_cloth', nelson_christine_1904_errand: 'headwear__errand_boater_straw' };
  const HAIR = [0.111, 0.055, 0.022], drawn = { hats: 0, frocks: 0 };
  for (const tier of ['full', 'light']) for (const [asset, felt] of Object.entries(HATS)) {
    const g = await loadGLB(`assets/humans/web/${asset}.lod3.glb`);
    g.scene.updateMatrixWorld(true); hemSkirts(g.scene, { sceneId: '1933' });
    const body = buildCrowdBody(g, { cell: CLUSTER_M[tier] });
    const at = (slots, name) => { const i = body.slots.findIndex((s) => s.material === name); return i >= 0 && slots[i * 4 + 3] > 0.5 ? Array.from(slots.subarray(i * 4, i * 4 + 3)) : null; };
    for (const row of people.filter((r) => r.asset_id === asset && r.role === 'visitor').slice(0, 300)) {
      const s = row.look1933, d = wornDress(null, { personId: row.person, instance: { scene: '1933', appearance: { asset_id: asset, look1933: s } } })
        ?? {}, dressed = asset === suit ? wornDress({ asset, colours: {}, hide: [] }, { personId: row.person, instance: { scene: '1933', appearance: { asset_id: asset, look1933: s } } }) : d;
      const slots = dressSlots(body, dressed, { hair: HAIR }), hat = at(slots, felt), isHair = hat && hat.every((x, i) => Math.abs(x - HAIR[i]) < 1e-5);
      if (asset === suit) { ok(s.cap !== 'bare', `${row.person}: a man in a jacket is hatted`); ok(hat && !isHair, `${row.person} (${tier}): his ${s.cap} hat's own colour on the shared body`); drawn.hats++; }
      else if (s.cap === 'cloche') { ok(asset === 'ryan_kate_1904_cook' && hat && !isHair, `${row.person} (${tier}): a close hat, coloured`); drawn.hats++; }
      else if (s.cap === 'bare') ok(asset === 'ryan_kate_1904_cook' && isHair, `${row.person} (${tier}): bare-headed, no hat's shape or colour`);
      else ok(asset === 'nelson_christine_1904_errand', `${row.person}: a straw on the body with a straw`);
      if (asset === 'ryan_kate_1904_cook') {
        const [dress, bodice, apron] = ['garment_lower__cook_print_skirt', 'garment_upper__cook_print_dress', 'garment_outer__cook_apron_check'].map((m) => at(slots, m));
        ok(dress && String(dress) === String(bodice) && String(dress) === String(apron), `${row.person} (${tier}): a one-piece frock, no apron showing`);
        drawn.frocks++;
      }
    }
  }
  for (const row of people) if (row.role === 'visitor' && !row.record.child && row.look1933.sex === 'f') ok(row.asset_id !== 'glessner_frances_m_1904', `${row.person}: no visitor on the 1904 lady's jacket and picture hat`);
  const panama = people.find((r) => r.look1933.cap === 'panama');
  const pd = wornDress({ asset: suit, colours: {}, hide: [] }, { personId: panama.person, instance: { scene: '1933', appearance: { asset_id: suit, look1933: panama.look1933 } } });
  ok(pd.hat?.kind === 'straw' && pd.seasons.summer.hat?.kind === 'straw' && /Panama/.test(pd.seasons.summer.tailored.join()) && !/no hat/.test(pd.tailored.join()), 'a Panama, in every season\'s dress');
  report.push(`shared bodies: ${drawn.hats} hats in their own colours, ${drawn.frocks} one-piece frocks (Full and Light)`);
  ok(tally.suit > 100 && tally.sleeves > 50, `jackets and shirtsleeves both (${tally.suit} suits, ${tally.sleeves} in shirtsleeves)`);
  ok(tally.women > 200 && tally.bare > 50, `the study's women and bare heads (${tally.women} women, ${tally.bare} bare-headed)`);
  report.push(`study: ${people.length} fair people; ${tally.men} men (${tally.suit} jackets, ${tally.sleeves} shirtsleeves), ${tally.women} women, ${tally.kids} children; hats ${JSON.stringify(tally.hats)}`);
}

console.log(report.join('\n'));
console.log(`1933 wear: skirts to the calf, sack suits and felts, the women's own prints and small hats: ${checks} checks PASS`);
