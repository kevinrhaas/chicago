#!/usr/bin/env node
// T-4613: the view from the air. The walkthrough audit of 2026-12-24 found, from 140 to 220 m,
// crimson slab roofs across 1871, a slate wall of haze with the clouds gone, a checker pattern on
// the lake, and young trees that read as palms. This holds the four repairs to their rules:
//   1. an 1871 landmark's tin roof wears one of three sooted paints, red the commonest, the same
//      one on every load, and no other building's material is touched;
//   2. a planted tree's coarse crown is closed from above (two level layers of its own leaf), and
//      a tree that does not ask is built exactly as before; nothing at the phone's light detail;
//   3. from the air the haze leans toward the horizon as shown, by day, never on the ground and
//      never in 1933 (read from world.js: it needs a renderer to run);
//   4. the lake's waves are no longer two single-bearing sines (read from terrain.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { TIN_PAINTS_1871, TIN_SHEET_LINEAR, tinDraw, tinPaint1871, tintTinRoof1871 } = await import('../renderers/web/js/tin-roofs-1871.js');
const { buildTreeTemplate, CROWN_CAP_LAYERS, CROWN_CAP_SIDES } = await import('../renderers/web/js/tree-model.js');
const { streetHabit1871, cappedHabit1871, crownCapAt, CROWN_CAP_1871 } = await import('../renderers/web/js/street-trees-1871.js');
const src = (p) => fs.readFileSync(new URL('../renderers/web/js/' + p, import.meta.url), 'utf8');

// ---- 1. tin roofs -------------------------------------------------------------------------
{
  const share = TIN_PAINTS_1871.reduce((a, p) => a + p.share, 0);
  assert.ok(Math.abs(share - 1) < 1e-9, 'the paints share every roof');
  assert.equal(TIN_PAINTS_1871[0].id, 'red-oxide-sooted');
  assert.ok(TIN_PAINTS_1871.every((p, i) => i === 0 || p.share < TIN_PAINTS_1871[0].share), 'red is the commonest paint');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sheet = lum(TIN_SHEET_LINEAR);
  for (const p of TIN_PAINTS_1871) {
    const c = TIN_SHEET_LINEAR.map((v, i) => v * p.k[i]);
    // sooted: no paint stands out brighter than the clean sheet (the green's luminance is its
    // hue's, a tenth over), and none is the sheet's saturated red
    assert.ok(lum(c) <= sheet * 1.15, `${p.id} is no brighter than the clean sheet`);
    assert.ok(c[0] / Math.max(c[1], 1e-6) < TIN_SHEET_LINEAR[0] / TIN_SHEET_LINEAR[1] * 0.55, `${p.id} is duller than the clean red`);
  }
  // dealt building by building, the same on every load, in about the stated shares
  const ids = Array.from({ length: 4000 }, (_, i) => `1871-landmark-${i}`);
  const count = {};
  for (const id of ids) {
    const a = tinPaint1871(id), b = tinPaint1871(id);
    assert.deepEqual(a, b);
    assert.ok(tinDraw(id) >= 0 && tinDraw(id) < 1);
    count[a.id] = (count[a.id] ?? 0) + 1;
    const base = TIN_PAINTS_1871.find((p) => p.id === a.id);
    const tone = a.k[0] / base.k[0];
    assert.ok(tone >= 0.88 - 1e-9 && tone <= 1.1 + 1e-9, 'a roof keeps within its paint');
  }
  for (const p of TIN_PAINTS_1871) assert.ok(Math.abs(count[p.id] / ids.length - p.share) < 0.04, `${p.id} takes about its share`);
  // only an 1871 landmark's `tin`, and once
  const mat = (name) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff }); m.name = name; return m; };
  const landmark = { id: '1871-court-house', sidecar: { archetype: 'landmark_1871' } };
  const tin = mat('tin');
  const first = tintTinRoof1871(tin, landmark);
  assert.ok(first, 'a landmark tin roof is painted');
  const after = tin.color.clone();
  assert.ok(after.r < 1 && !after.equals(new THREE.Color(1, 1, 1)));
  assert.equal(tintTinRoof1871(tin, landmark), first);
  assert.ok(tin.color.equals(after), 'painted once, not once a load');
  for (const [m, r] of [[mat('brick'), landmark], [mat('tin'), { id: 'x', sidecar: { archetype: 'prairie_house' } }], [mat('tin'), null]]) {
    assert.equal(tintTinRoof1871(m, r), null);
    assert.ok(m.color.equals(new THREE.Color(1, 1, 1)), 'no other material is touched');
  }
  assert.match(src('buildings.js'), /tintTinRoof1871\(material, record\)/);
  // the kit's own red-oxide tin is no longer a clean red either
  assert.doesNotMatch(src('city-weather-1871.js'), /vec3\(lum\) \* vec3\(4\.2, 1\.35, 0\.9\)/);
}

// ---- 2. crowns closed from above ----------------------------------------------------------
{
  const elm = { speciesId: 'ulmus_americana', h: [20, 20], dbh: [0.3, 0.4], palette: { dark: 0x2f4a1e, light: 0x7a9a3c } };
  const plain = streetHabit1871(elm, 'summer'), capped = cappedHabit1871(elm, 'summer');
  assert.equal(plain.crownCap, undefined, 'the 1871 habit itself asks for no cap (the 1933 fair keeps it)');
  assert.equal(capped.crownCap, CROWN_CAP_1871);
  assert.ok(CROWN_CAP_1871 > 0.8 && CROWN_CAP_1871 < 1.5);
  // the phone's floor keeps its triangles
  assert.equal(crownCapAt('light'), 0);
  assert.equal(crownCapAt('balanced'), CROWN_CAP_1871);
  assert.deepEqual(cappedHabit1871(elm, 'summer', 'light'), streetHabit1871(elm, 'summer', 'light'));
  assert.equal(cappedHabit1871(elm, 'summer', 'balanced').crownCap, CROWN_CAP_1871);
  const { crownCap: _c, ...rest } = capped;
  assert.deepEqual(rest, plain, 'the cap is the only difference');
  const capTris = CROWN_CAP_LAYERS.length * CROWN_CAP_SIDES;
  const tris = (t) => t.leaves.index.count / 3;
  for (const lod of ['far', 'distant']) {
    const a = buildTreeTemplate(plain, 4613, lod), b = buildTreeTemplate(capped, 4613, lod);
    assert.equal(tris(b) - tris(a), capTris, `${lod}: the cap is ${capTris} triangles and nothing else moves`);
    assert.equal(b.wood.index.count, a.wood.index.count, `${lod}: the wood is as it was`);
    // the cap is the last geometry in the leaves: level, over the crown, inside its spread
    const pos = b.leaves.getAttribute('position'), nor = b.leaves.getAttribute('normal');
    const from = pos.count - CROWN_CAP_LAYERS.length * (CROWN_CAP_SIDES + 1);
    const box = new THREE.Box3().setFromBufferAttribute(a.leaves.getAttribute('position'));
    const spread = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    for (let i = from; i < pos.count; i++) {
      assert.ok(nor.getY(i) > 0.6, 'a cap faces the sky');
      assert.ok(pos.getY(i) > box.min.y && pos.getY(i) < box.max.y + 1, 'a cap lies within the crown\'s height');
      assert.ok(Math.hypot(pos.getX(i), pos.getZ(i)) < spread * 1.6, 'a cap stays within the crown\'s spread');
    }
  }
  for (const lod of ['near', 'mid']) {
    const a = buildTreeTemplate(plain, 4613, lod), b = buildTreeTemplate(capped, 4613, lod);
    assert.equal(tris(b), tris(a), `${lod}: a crown drawn leaf by leaf needs no cap`);
  }
  // a bare crown has none
  assert.equal(tris(buildTreeTemplate(capped, 4613, 'far', { leafCover: 0 })), tris(buildTreeTemplate(plain, 4613, 'far', { leafCover: 0 })));
  const st = src('street-trees.js');
  assert.match(st, /cappedHabit1871\(s, m, d\)/, 'the 1871 streets ask for the cap');
  assert.match(st, /jackson \? \(s, m, d\) => \(s && crownCapAt\(d\) > 0 \? \{ \.\.\.s, crownCap: crownCapAt\(d\) \} : s\)/, 'the 1893 fair asks for the cap');
  assert.doesNotMatch(src('fair-trees-1933.js'), /crownCap|cappedHabit1871/, 'the 1933 fair does not');
}

// ---- 3. the haze from the air --------------------------------------------------------------
{
  const w = src('world.js');
  assert.match(w, /const aloftYear = sceneJson\.id !== '1933';/, 'not in 1933');
  assert.match(w, /const aloftDay = \(\) => \(aloftYear \? Math\.min\(1, Math\.max\(0, \(sun\.elevationDeg \+ 2\) \/ 8\)\) : 0\);/, 'by day only');
  assert.match(w, /const aloftShare = \(\) => \(aloftRing \? hazeAltStep \* aloftDay\(\) : 0\);/, 'nothing on the ground: the share is the altitude step\'s');
  // T-4752: a cube or horizon read must not change the visible sky's program.
  assert.match(w, /const probeSky = new THREE\.Mesh\(sky\.geometry, sky\.material\.clone\(\)\);/);
  assert.match(w, /probeSky\.material\.uniforms = sky\.material\.uniforms;/);
  assert.match(w, /probeSky\.onBeforeRender = sky\.onBeforeRender;/);
  assert.match(w, /envScene\.add\(probeSky\);/);
  assert.match(w, /createSkyClouds\(\{\s*renderer, sky: probeSky,/);
  assert.equal(w.match(/sampleHorizonRing\(renderer, probeSky,/g)?.length, 3);
  assert.match(w, /probeSky\.material\.dispose\(\);/);
  // read with the clouds on (the ground's ring is read withoutClouds), and blended, not swapped
  assert.match(w, /const read = atCalibratedSky\(\(\) => sampleHorizonRing\(renderer, probeSky, \[\], false\)\);/);
  assert.match(w, /scene\.fog\.color\.copy\(ring\[slot\]\)\.multiplyScalar\(skyHold\(\)\);\n\s*\/\/ T-4613[^\n]*\n\s*const aloft = aloftShare\(\);\n\s*if \(aloft > 0\) scene\.fog\.color\.lerp\(/);
  // another hour's sky drops the reading
  assert.match(w, /aloftRing = null; aloftReadAt = -Infinity; aloftReads = 0;/);
  assert.match(w, /get aloftHaze\(\)/);
}

// ---- 4. the lake's waves -------------------------------------------------------------------
{
  const t = src('terrain.js');
  assert.match(t, /vec2 chiSw = vec2\(sin\(/, 'the waves are bent by a slow swell');
  assert.match(t, /float chiGust = /, 'and come and go in gusts');
  // the two single-bearing sines that drew the lattice are gone
  assert.doesNotMatch(t, /vec2 chiWv = [^;]*vec2\(sin\(vChiWorld\.x \* 0\.13 \+ vChiWorld\.z \* 0\.07\), sin\(/);
  const wv = t.slice(t.indexOf('vec2 chiWv ='), t.indexOf(';', t.indexOf('vec2 chiWv =')));
  assert.ok((wv.match(/chiSw\./g) ?? []).length >= 4, 'every wave train is bent');
}

console.log('ok — T-4613: three sooted tin paints on the 1871 landmarks, planted crowns closed from above at the coarse levels only, the haze from the air by day and not in 1933, and no wave lattice on the lake');
