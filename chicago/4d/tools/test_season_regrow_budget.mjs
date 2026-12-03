#!/usr/bin/env node
/**
 * T-3867 — a Season chosen in town re-grows its trees on the in-town budget.
 *
 * The woods (trees.js setSeason), the parkway trees (street-trees.js setMode) and the
 * front-yard plantings (front-yards.js setSeason) are re-grown off scene while the town
 * keeps drawing, yielding on a checkpoint as they go. They yielded on the one they were
 * BUILT with, the boot's 12 ms, so on a ~70 ms integrated-GPU frame a Season from
 * Settings, a jaunt or a spot link took minutes to reach the trees. Each now takes a
 * `checkpoint` per call (falling back to its own), and main.js hands an in-town Season
 * the 40 ms one the Scene detail switch already builds on.
 *
 * The two layers that build in Node are built for real (the 1871 parkway fixture, the
 * 1904 front yards from data/) with the grown batch's `build` stood in, so this reads
 * which checkpoint each re-grow yielded on, not what it grew. The woods need the
 * browser's atlas, so trees.js and main.js's wiring are held by their source.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const vendor = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/').href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { TreeInstances } = await import(pathToFileURL(path.join(web, 'js/tree-instances.js')).href);
const { createStreetTrees } = await import(pathToFileURL(path.join(web, 'js/street-trees.js')).href);
const { createFrontYards } = await import(pathToFileURL(path.join(web, 'js/front-yards.js')).href);
const main = (await readFile(path.join(web, 'js/main.js'), 'utf8')).replaceAll('\r\n', '\n');
const treesSrc = await readFile(path.join(web, 'js/trees.js'), 'utf8');

const checks = [];
async function check(name, run) { await run(); checks.push(name); }

/** A named checkpoint that counts its calls and never pauses. */
const named = (name) => { const f = () => { f.calls++; return null; }; f.calls = 0; f.label = name; return f; };
/** Which checkpoint each grown batch was built on, in order. */
const builtOn = [];
const originals = { build: TreeInstances.prototype.build, fetch: globalThis.fetch, window: globalThis.window,
  bitmap: globalThis.createImageBitmap };
TreeInstances.prototype.build = async function (options) {
  builtOn.push(options.checkpoint?.label ?? 'none');
  options.checkpoint?.();
  const group = new THREE.Group();
  return { group, stats: { drawCalls: 0, variants: 0, stems: this.stems.length, triangles: 0, bare: 0 },
    update() {}, settle() {}, dispose() {}, setBare() { return 0; } };
};

try {
  globalThis.window = { location: new URL('https://fixture.invalid/1871/') };
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });

  await check('the parkway trees re-grow on the checkpoint a Season hands them, and on their own without one', async () => {
    globalThis.fetch = async (url) => String(url).endsWith('/street_trees/1871.json')
      ? new Response(JSON.stringify({ scene: '1871', trees: [], placement: { variants: 1 } }),
        { headers: { 'content-type': 'application/json' } })
      : new Response(new Uint8Array([1]));
    const boot = named('boot'); const town = named('town');
    const stem = { id: 'context:1871:fixture', e: 10, n: 20, y: 2, h: 12, crownW: 8, card: () => ({}) };
    const trees = await createStreetTrees({ dataBase: new URL('https://fixture.invalid/'), sceneId: '1871',
      terrain: { surfaceHeight: () => 0 }, problems: [], detail: 'full', contextTrees: () => [stem], checkpoint: boot });
    try {
      assert.deepEqual(builtOn.splice(0), ['boot'], 'the boot builds on the boot checkpoint');
      await trees.setMode('winter', { checkpoint: town });
      assert.deepEqual(builtOn.splice(0), ['town'], 'an in-town Season grows on the checkpoint it hands in');
      assert.ok(town.calls >= 2, 'the pause before the batch and the batch both yield on it');
      const bootCalls = boot.calls;
      await trees.setMode('fall', { checkpoint: town });
      assert.equal(boot.calls, bootCalls, 'not one yield of an in-town re-grow is the boot\'s');
      await trees.setMode('spring');
      assert.deepEqual(builtOn.splice(0), ['town', 'boot'], 'without one, the layer keeps the checkpoint it was built with');
      await trees.setDetail('light');
      assert.deepEqual(builtOn.splice(0), ['boot'], 'a detail change is untouched');
    } finally { trees.dispose(); }
  });

  await check('the front yards re-grow on the checkpoint a Season hands them, and on their own without one', async () => {
    globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url), 'utf8')) });
    const mats = Object.fromEntries(['woodMat', 'leafMat', 'woodDepth', 'leafDepth', 'woodDistance', 'leafDistance']
      .map((key) => [key, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })]));
    const boot = named('boot'); const town = named('town');
    const problems = [];
    const yards = await createFrontYards({ dataBase: pathToFileURL(path.join(root, 'data') + '/'), sceneId: '1904',
      terrain: { surfaceHeight: () => 1.31 }, detail: 'light', grownMaterials: mats, problems, checkpoint: boot });
    try {
      assert.deepEqual(problems, []);
      assert.ok(yards.stats.lots > 0, 'the real 1904 front yards are planted');
      assert.deepEqual(builtOn.splice(0), ['boot'], 'the boot builds on the boot checkpoint');
      const bootCalls = boot.calls;
      await yards.setSeason('winter', { checkpoint: town });
      assert.deepEqual(builtOn.splice(0), ['town'], 'an in-town Season grows on the checkpoint it hands in');
      assert.equal(boot.calls, bootCalls, 'not one yield of an in-town re-grow is the boot\'s');
      await yards.setSeason('fall');
      assert.deepEqual(builtOn.splice(0), ['boot'], 'without one, the layer keeps the checkpoint it was built with');
    } finally { yards.dispose?.(); }
  });
} finally {
  TreeInstances.prototype.build = originals.build;
  globalThis.fetch = originals.fetch; globalThis.window = originals.window; globalThis.createImageBitmap = originals.bitmap;
}

await check('the woods re-grow a Season on the checkpoint handed in, else the one they were built with', () => {
  assert.match(treesSrc, /async setSeason\(crown = \{\}, \{ foliage = null, checkpoint: grow = checkpoint \} = \{\}\)/);
  const body = treesSrc.slice(treesSrc.indexOf('async setSeason('), treesSrc.indexOf('dispose() {', treesSrc.indexOf('async setSeason(')));
  assert.match(body, /grown\.build\(\{ \.\.\.grownMats, checkpoint: grow, season: \{ \.\.\.crown \} \}\)/);
  assert.doesNotMatch(body, /checkpoint\(\)|checkpoint,/, 'no yield in the re-grow is taken on the built-with checkpoint');
});

await check('main.js hands every in-town Season the 40 ms checkpoint, and the boot its own', () => {
  assert.match(main, /\nconst townCheckpoint = createCheckpoint\(\{ budgetMs: 40 \}\);/);
  assert.match(main, /const switchCheckpoint = createCheckpoint\(\{ budgetMs: 40 \}\);/,
    'the in-town budget is the Scene detail switch\'s; change them together');
  assert.match(main, /const applySeason = async \(season, date = null, \{ checkpoint = townCheckpoint \} = \{\}\) => \{/);
  assert.match(main, /\n  seasonPlants = async \(s, checkpoint = townCheckpoint\) => \{/);
  const apply = main.slice(main.indexOf('const applySeason = async'), main.indexOf('api.season = {'));
  assert.match(apply, /await seasonPlants\(s, checkpoint\);/);
  assert.match(apply, /frontYards\.setSeason\?\.\([^;]*\{ date: day, checkpoint \}\);/);
  assert.match(apply, /streetTrees\.setMode\([^;]*\{ date: day, checkpoint \}\);/);
  const plants = main.slice(main.indexOf('\n  seasonPlants = async (s,'), main.indexOf('await flora.prepare?.('));
  assert.match(plants, /trees\.setSeason\?\.\([\s\S]*checkpoint \}\);/, 'the woods are handed it');
  // The boot's two Seasons, and only they, keep the boot's 12 ms.
  const bootPaths = [...main.matchAll(/(applySeason|seasonPlants)\([^)\n]*bootCheckpoint/g)].map((m) => m[1]);
  assert.deepEqual(bootPaths.sort(), ['applySeason', 'seasonPlants'], 'the boot\'s Season and its woods keep the boot checkpoint');
  assert.match(main, /await applySeason\(seasonPref\.season, null, \{ checkpoint: bootCheckpoint \}\);/);
  assert.match(main, /await seasonPlants\(seasonState\.season, bootCheckpoint\);\n  await flora\.prepare/);
  // Settings' parkway-tree toggle re-grows in town as well.
  assert.match(main, /streetTrees\.setMode\(streetTreeMode\(seasonState\.season, seasonState\.treesShown\), \{ checkpoint: townCheckpoint \}\)/);
  for (const m of main.matchAll(/streetTrees\.setMode\(|frontYards\.setSeason\?\.\(|trees\.setSeason\?\.\(/g)) {
    const call = main.slice(m.index, main.indexOf(';', m.index));
    assert.match(call, /checkpoint/, `every re-grow names its checkpoint: ${call.slice(0, 80)}`);
  }
});

console.log(`test_season_regrow_budget: ${checks.length} checks passed`);
for (const c of checks) console.log(`  ok  ${c}`);
