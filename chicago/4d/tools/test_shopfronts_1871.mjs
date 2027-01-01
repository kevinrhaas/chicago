#!/usr/bin/env node
/**
 * T-4180: the 1871 State Street fronts vary (paint, cornice, a blocking course over it), carry
 * more signs on the phones' tier, and their shop windows show goods by their trade
 * (shop-windows-1871.js, city-fronts.js frontLooks, city-signs-1871.js planSigns,
 * city-weather-1871.js cwPaneContent).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const W = await import('../renderers/web/js/shop-windows-1871.js');
const F = await import('../renderers/web/js/city-fronts.js');
const S = await import('../renderers/web/js/city-signs-1871.js');
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('a shop window is dressed for the trade its boards letter', () => {
  const kind = (t) => W.SHOW_KINDS[W.showOfTrade(t)];
  for (const [trade, want] of [
    ['DRY GOODS', 'dry_goods'], ["GENTS' FURNISHING GOODS", 'dry_goods'], ['CARPETS & OIL CLOTHS', 'dry_goods'],
    ['HATS, CAPS & FURS', 'hats'], ['MILLINERY', 'hats'], ['BOOTS & SHOES', 'boots'], ['SADDLERY & HARNESS', 'boots'],
    ['HARDWARE & TOOLS', 'hardware'], ['STOVES & TINWARE', 'hardware'], ['HOUSE FURNISHING GOODS', 'hardware'],
    ['BOOKS & STATIONERY', 'books'], ['LAW BOOKS', 'books'], ['PHOTOGRAPHS', 'books'],
    ['CROCKERY & GLASSWARE', 'crockery'], ['FANCY GOODS & CHINA', 'crockery'], ['WATCHES & JEWELRY', 'crockery'],
    ['DRUG STORE', 'bottles'], ['SAMPLE ROOM', 'bottles'], ['WINES, LIQUORS & CIGARS', 'bottles'],
    ['FAMILY GROCERIES', 'groceries'], ['TEAS & GROCERIES', 'groceries'], ['CONFECTIONERY & FRUIT', 'groceries'],
    ['BANKING HOUSE', 'none'], ['RESTAURANT', 'none'], ['REAL ESTATE', 'none'], ['BASE BALL GOODS', 'general'],
  ]) assert.equal(kind(trade), want, trade);
  // no trade: a shop still shows goods, chosen by its id, never the office's blind
  assert.equal(W.showOfTrade(''), -1);
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const k = W.showOf(null, `row_${i}`); assert.ok(k >= 1 && k < W.SHOW_KINDS.length); seen.add(k); }
  assert.equal(seen.size, W.SHOW_KINDS.length - 1, 'every goods kind turns up');
});

test("Booksellers' Row puts goods behind the glass, leaving the middle pair of each shop and all upper lights clear", async () => {
  const { dressBookshop } = await import('../renderers/web/js/buildings.js');
  const T = await import('three');
  const row = read('data/sidecars/1871/booksellers_row_1871.json');
  const block = row.attributes.composition.value.blocks[0], shop = block.faces.W.storeys[0];
  const geo = new T.BufferGeometry(), mat = new T.MeshStandardMaterial();
  // Both GLBs have a rectangular backing which extends 35 cm behind each jamb.
  const vertices = [];
  for (const bay of shop.bays.at) {
    for (const y of [shop.sill, shop.sill + shop.h + 0.35]) {
      for (const side of [-1, 1]) vertices.push(0.7, y, bay - block.box[3] + side * (shop.w / 2 + 0.35));
    }
  }
  vertices.push(0.7, block.storeys[0] + 0.8, -1.3);
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  dressBookshop(mat, geo, row);
  const coords = geo.getAttribute('_bookWindow');
  const seen = new Set();
  for (let i = 0; i < coords.count; i++) {
    const bay = Math.round(coords.getZ(i) * 255);
    if (bay) {
      assert.equal(coords.getX(i), i % 2);
      seen.add(bay);
    }
  }
  assert.deepEqual([...seen], [1, 2, 5, 6, 7, 8, 11, 12, 13, 14, 17, 18]);
  assert.equal(coords.getZ(coords.count - 1), 0);
  const shader = { ...T.ShaderLib.standard };
  mat.onBeforeCompile(shader, null);
  assert.match(shader.vertexShader, /vBookWindow = _bookWindow.xyz/);
  assert.match(shader.fragmentShader, /diffuseColor.rgb = swBookWindow/);
  assert.doesNotMatch(W.BOOK_WINDOW_GLSL, /sampler|texture\(|uTime|uFrame/);
  mat.dispose(); geo.dispose();
});

test("a front's glass carries its show in its green, as the shader reads it back", () => {
  assert.ok(W.SHOW_KINDS.length <= W.SHOW_BINS);
  for (let k = 0; k < W.SHOW_KINDS.length; k++) for (const u of [0, 0.37, 1]) {
    const g = W.showGreen(k, u);
    assert.equal(W.showOfGreen(g), k, `kind ${k} at ${u}`);
    // through 8-bit colour too, and a pane charred to 0.6 by the fire (city-fire.js scales all three)
    assert.equal(W.showOfGreen(Math.round(g * 255) / 255), k);
    assert.equal(W.showOfGreen(Math.round(g * 0.6 * 255) / 255 / (Math.round(0.6 * 255) / 255)), k);
  }
  const src = fs.readFileSync(new URL('../renderers/web/js/city-fronts.js', import.meta.url), 'utf8');
  assert.match(src, /name === 'shop_glass' && show >= 0 \? showGreen\(show,/);
  assert.match(src, /show = showOf\(plan\?\.trade/);
});

test('the glass shader draws the goods: one function, no texture, every city-weather material', async () => {
  const T3 = await import('three');
  const C = await import('../renderers/web/js/city-weather-1871.js');
  assert.doesNotMatch(W.SW_FRAG, /texture2D|texture\(|sampler/, 'the goods are drawn, not sampled');
  for (const opts of [{}, { atlas: false, parts: true }, { atlas: false, family: 'brick' }]) {
    const m = C.weatherCity(new T3.MeshStandardMaterial(), opts);
    const shader = { uniforms: {}, vertexShader: T3.ShaderLib.standard.vertexShader, fragmentShader: T3.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader, null);
    const fs0 = shader.fragmentShader;
    const def = fs0.indexOf('vec3 swShow('), use = fs0.indexOf('swShow(l, '), on = fs0.indexOf('uniform float uFrOn;');
    assert.ok(on >= 0 && def > on && use > def, 'declared after the rooms switch, before cwPaneContent calls it');
    assert.match(fs0, new RegExp(`floor\\(clamp\\(s1, 0\\.0, 0\\.999\\) \\* ${W.SHOW_BINS}\\.0\\)`));
    assert.doesNotMatch(fs0, /shop > 0\.5 && s1 < 0\.4/, 'no shop is left with the old half-empty show');
    // the GLSL's braces balance (no browser here to compile it)
    const body = W.SW_FRAG;
    assert.equal((body.match(/\{/g) ?? []).length, (body.match(/\}/g) ?? []).length);
    assert.equal((body.match(/\(/g) ?? []).length, (body.match(/\)/g) ?? []).length);
  }
});

/** A block face of identical twins on the phones' tier: the same kit, tone, width and facade. */
function twins(n = 12) {
  const t = { id: 'commercial_4', shop: true, material: 'brick', storeys: 4, front_bays: 3, width_m: 9, eave_m: 14 };
  const rows = [];
  for (let i = 0; i < n; i++) rows.push({ id: `twin_${i}`, row: { row: 'attached', facade: 'brick', tone: 3 }, t, e: 0, n: -i * 9.2, w: 9, d: 14, h: 14, base: 3.2, cos: 0, sin: -1 });
  return rows;
}
const rings = { radius_m: { full: 200, balanced: 150, light: 100 }, rings: [{ id: 'x', points: [[0, 0], [0, -120]] }] };
const value = (row, key, fb) => row?.[key] ?? fb;

test('on the phones too, no twin front stands beside its twin in the same paint or roofline', () => {
  for (const detail of ['light', 'full']) {
    const rows = twins();
    const looks = F.frontLooks({ rows, rings, detail, value });
    assert.equal(looks.size, rows.length);
    const ls = rows.map((r) => looks.get(r.id));
    for (let i = 1; i < ls.length; i++) {
      assert.notEqual(ls[i].key, ls[i - 1].key, `${detail}: ${rows[i].id} repeats its neighbour's template`);
      assert.notEqual(ls[i].trimIx, ls[i - 1].trimIx, `${detail}: ${rows[i].id} is painted as its neighbour`);
      if (ls[i].block > 0) assert.notEqual(ls[i].block, ls[i - 1].block, `${detail}: ${rows[i].id} has its neighbour's blocking course`);
    }
    assert.ok(new Set(ls.map((l) => l.trimIx)).size >= 4, `${detail}: paints`);
    assert.ok(new Set(ls.map((l) => l.block)).size >= 3, `${detail}: rooflines`);
    if (detail === 'light') assert.ok(ls.every((l) => !l.top), 'the phones draw no round-headed top storey (its arches cost triangles)');
  }
});

test('a pictured building keeps its own front, and a street profile its cornice', () => {
  const rows = twins(3);
  rows[1].wall = { building: { rows: [rows[1].id] } };
  rows[2].wall = { cornice: 'parapet' };
  const looks = F.frontLooks({ rows, rings, detail: 'light', value });
  assert.equal(looks.has(rows[1].id), false);
  assert.equal(looks.get(rows[2].id).cornice, 'parapet');
  assert.equal(looks.get(rows[2].id).block, 0, 'no blocking course over a parapet the profile drew');
});

test('the phones hang a board over the walk on the nearest fronts, and only there', () => {
  assert.ok(S.LIGHT_HANGING_M > 0 && S.LIGHT_HANGING_M <= 60);
  const directory = { firms: [], faces: [], street_trades: {}, fallback_trade_weights: { 'Dry Goods': 1, Grocers: 1, Hardware: 1 } };
  const frames = [];
  for (let i = 0; i < 90; i++) frames.push({ r: { id: `f_${i}`, t: { material: 'brick' } }, w: 9, h: 14, gf: 4.2, storeys: 4, bays: 3, bw: 3,
    awning: true, out: [1, 0], centre: [0, -i * 9], focus: true, near: i % 2 ? 20 : 80, bandH: 0.8, upperH: 0.6, cell: '0,0', tradeOnly: 'DRY GOODS' });
  const { plans } = S.planSigns(directory, frames, 'light', { matched: true });
  let nearHung = 0;
  for (const fr of frames) {
    const hung = plans.get(fr.r.id)?.signs.some((s) => s.kind === 'hanging');
    if (fr.near >= S.LIGHT_HANGING_M) assert.ok(!hung, `${fr.r.id} at ${fr.near} m`);
    else if (hung) nearHung++;
  }
  assert.ok(nearHung >= 8 && nearHung <= 25, `about one in three of the near fronts (${nearHung} of 45)`);
});

test('the directory\'s trades dress every kind of window, few of them generic', () => {
  const directory = read('data/context/1871/directory_fronts.json');
  const trades = directory.firms.map((f) => f.trade).filter(Boolean);
  assert.ok(trades.length > 100);
  const kinds = new Map();
  for (const t of trades) { const k = W.SHOW_KINDS[W.showOfTrade(S.tradeWords(t))]; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  for (const k of W.SHOW_KINDS) assert.ok(kinds.get(k) > 0, `the directory's trades dress a window as ${k}`);
  assert.ok((kinds.get('general') ?? 0) < trades.length * 0.25, `most trades have their own show (${kinds.get('general')} of ${trades.length} general)`);
});

test('a corner front far from a stop still turns windows to its side street (T-4626)', async () => {
  const THREE = await import('three');
  const { templates, fronts } = read('data/context/1871/kit.json');
  const materials = new Map(Object.keys(fronts.materials).map((k) => [k, new THREE.MeshStandardMaterial()]));
  const b = read('data/context/1871.json').buildings.find((x) => x.kit === 'commercial_5' && x.row === 'attached' && x.district === 'central_business');
  const t = templates.find((x) => x.id === b.kit);
  const build = (e) => {
    const r = { id: b.id, t, row: b, e, n: 0, base: 0, w: b.width_m, d: b.depth_m, h: b.eave_m, cos: 1, sin: 0 };
    const { meshes, census } = F.buildFronts({ rows: [r], rings: { radius_m: { full: 200 }, rings: [{ points: [[0, 0]] }] },
      fronts, materials, detail: 'full', value: (row, key, fallback) => row[key] ?? fallback });
    // sash quads that face along the front (a side wall's windows), read off the parts buffer
    const g = meshes.find((m) => m.userData.part === 'parts').geometry.attributes;
    const [col, rowOf] = fronts.cells.sash;
    let sideSash = 0;
    for (let i = 0; i < g.uv.count; i++) {
      if (Math.floor(g.uv.getX(i) * 4) === col && Math.floor(g.uv.getY(i) * 4) === rowOf && Math.abs(g.normal.getX(i)) > 0.9) sideSash++;
    }
    return { census, sideWindows: sideSash / 4 };
  };
  const near = build(20), far = build(F.SIDE_RECESS_M + 50);
  // standing alone, both of its sides are open
  assert.equal(near.census.cornerSides, 2);
  assert.equal(near.census.flatSides, 0, 'near a stop the side windows are recessed openings');
  assert.equal(far.census.cornerSides, 2);
  assert.equal(far.census.flatSides, 2, 'past the recess distance both open sides carry windows on the face');
  assert.ok(far.sideWindows >= 2 * (t.storeys ?? 4), `windows on every storey of both sides (${far.sideWindows})`);
  assert.ok(far.census.triangles < near.census.triangles * 0.6, `and far cheaper than the recessed openings (${far.census.triangles} against ${near.census.triangles})`);
  assert.ok(far.census.triangles < 2600, `a far corner front stays light (${far.census.triangles} triangles)`);
});
