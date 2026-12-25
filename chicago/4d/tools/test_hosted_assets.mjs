#!/usr/bin/env node
/**
 * T-4640: a model the media host serves. The page's order of asks and what it holds the
 * answers to (renderers/web/js/published-assets.js), which model the scene falls back to
 * (scene-loader.js), and the year packs of a tree with and without the file
 * (write_year_packs.mjs). No browser and no network: `fetch` is a table here.
 * tools/test_hosted_assets_browser.mjs asks a real browser, and with --live the real host.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fetchPublishedAssetBytes, hostedAssetAddress, hostedAssets, validateHostedAssets } from '../renderers/web/js/published-assets.js';
import { buildCatalogue, catalogueText, stripHosted, CATALOGUE } from './hosted_assets.mjs';
import { writeYearPacks, checkYearPacks } from './write_year_packs.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const full = Buffer.from('glTF the full model, as published');
const light = Buffer.from('glTF light');
const hash = sha256(full);
const BASE = 'https://media.example/';
const SITE = 'https://chicago.polecat.live';
const LOGICAL = `${SITE}/4d/data/gltf/house.glb`;
const HOSTED = `${BASE}media/${hash}.glb`;
const catalogue = { schema: 1, public_base: BASE, origins: [SITE, 'https://dev.chicago.polecat.live'],
  assets: { 'data/gltf/house.glb': { media: `media/${hash}.glb`, sha256: hash, bytes: full.length, sheets: [] } } };

/** A fetch answering from a table of url -> Buffer | status | Error; `asked` records the order. */
function table(rows, root = `${SITE}/4d/`) {
  const asked = [];
  const fetchImpl = async (input) => {
    const url = String(input).split('?')[0];
    asked.push(url);
    const row = url === `${root}data/hosted-assets.json` ? Buffer.from(JSON.stringify(rows.catalogue ?? catalogue)) : rows[url];
    if (row instanceof Error) throw row;
    if (typeof row === 'number' || row === undefined) return new Response(null, { status: row ?? 404 });
    return new Response(row, { status: 200 });
  };
  return { asked, fetchImpl };
}
const ask = (rows, { origin = SITE, logical = LOGICAL, root } = {}) => {
  const t = table(rows, root);
  // Each case reads its own catalogue: the module keeps one per data root.
  const environment = { fetchImpl: t.fetchImpl, origin };
  return { ...t, bytes: fetchPublishedAssetBytes(logical, { cache: 'no-cache' }, environment) };
};
const roots = (n) => ({ root: `${SITE}/case${n}/`, logical: `${SITE}/case${n}/data/gltf/house.glb` });

// 1. A deployed page: the media host answers, the bytes are held to the catalogue.
{
  const r = roots(1);
  const { asked, bytes } = ask({ [HOSTED]: full }, r);
  assert.equal(Buffer.from(await bytes).toString(), full.toString());
  assert.deepEqual(asked, [`${r.root}data/hosted-assets.json`, HOSTED], 'the site copy is not asked for when the host answers');
}
// 2. The host refuses (a rate limit): the site's own address answers (a kept year's pack, a whole mirror).
{
  const r = roots(2);
  const before = hostedAssets.site;
  const { asked, bytes } = ask({ [HOSTED]: 429, [r.logical]: full }, r);
  assert.equal(Buffer.from(await bytes).length, full.length);
  assert.deepEqual(asked.slice(1), [HOSTED, r.logical]);
  assert.equal(hostedAssets.site, before + 1);
}
// 3. The host is unreachable and the deployed tree has no copy: a named failure, both reasons.
{
  const r = roots(3);
  const { bytes } = ask({ [HOSTED]: new TypeError('Failed to fetch') }, r);
  await assert.rejects(bytes, /media host did not serve it \(Failed to fetch\) and this site holds no copy \(404/);
  assert.ok(hostedAssets.failed.some((line) => line.startsWith('data/gltf/house.glb: Failed to fetch')));
}
// 4. The host answers other bytes (an error page, a truncated body): never handed to the parser.
{
  const r = roots(4);
  const { asked, bytes } = ask({ [HOSTED]: Buffer.from('<html>rate limited</html>'), [r.logical]: full }, r);
  assert.equal(Buffer.from(await bytes).toString(), full.toString());
  assert.deepEqual(asked.slice(1), [HOSTED, r.logical], 'wrong bytes from the host fall back to the site');
}
// 5. An origin the host does not allow (localhost, a harness): the host is never asked.
{
  const r = { root: 'http://127.0.0.1:8123/4d/', logical: 'http://127.0.0.1:8123/4d/data/gltf/house.glb' };
  const { asked, bytes } = ask({ [r.logical]: full }, { ...r, origin: 'http://127.0.0.1:8123' });
  assert.equal(Buffer.from(await bytes).length, full.length);
  assert.deepEqual(asked, [`${r.root}data/hosted-assets.json`, r.logical]);
}
// 6. A model the catalogue does not list, a mirror with no catalogue, and the source tree's layout.
{
  const r = roots(6);
  const other = `${r.root}data/gltf/other.glb`;
  const { asked, bytes } = ask({ [other]: light }, { ...r, logical: other });
  assert.equal(Buffer.from(await bytes).toString(), light.toString());
  assert.deepEqual(asked, [`${r.root}data/hosted-assets.json`, other]);
  const none = roots('6b');
  const second = ask({ catalogue: { schema: 1, assets: {} }, [none.logical]: full }, none);
  assert.equal(Buffer.from(await second.bytes).length, full.length);
  const source = ask({}, { root: `${SITE}/x/`, logical: `${SITE}/assets/gltf/house.glb` });
  await assert.rejects(source.bytes, /404/);
  assert.deepEqual(source.asked, [`${SITE}/assets/gltf/house.glb`], 'the source layout reads no catalogue at all');
  assert.equal(await hostedAssetAddress('not a url'), null);
}
// 7. The catalogue's own rules.
{
  assert.equal(validateHostedAssets({ schema: 1, assets: {} }).base, null);
  const bad = (change) => { const c = structuredClone(catalogue); change(c); assert.throws(() => validateHostedAssets(c)); };
  bad((c) => { c.public_base = 'http://media.example/'; });
  bad((c) => { c.public_base = 'https://media.example/x'; });
  bad((c) => { c.origins = []; });
  bad((c) => { c.origins = ['https://chicago.polecat.live/4d/']; });
  bad((c) => { c.assets['data/gltf/house.glb'].media = 'media/other.glb'; });
  bad((c) => { c.assets['data/gltf/house.glb'].bytes = 0; });
  bad((c) => { c.assets['walk/js/main.js'] = c.assets['data/gltf/house.glb']; });
  bad((c) => { c.assets['data/gltf/../x.glb'] = c.assets['data/gltf/house.glb']; });
}
// 8. Which model stands in: the record's lighter one, and only for a record that has one.
{
  // scene-loader.js imports three; its pure helpers are read out of it, as test_published_assets.mjs does.
  const native = readFileSync(new URL('../renderers/web/js/scene-loader.js', import.meta.url), 'utf8');
  const scope = vm.createContext({ URL });
  vm.runInContext(native.slice(native.indexOf('export function hasInspectionLod'), native.indexOf('/** A serial'))
    .replaceAll('export function ', 'function '), scope);
  const bases = { sourceAssetLayout: false, assetBase: new URL(`${SITE}/4d/data/`) };
  const glessner = { id: 'glessner_house', sidecar: { asset: 'gltf/glessner_house__as_built_1887.glb',
    asset_lods: { light: 'gltf/glessner_house__as_built_1887.light.glb' } } };
  assert.equal(String(scope.lighterAssetUrl(glessner, 'full', bases)), `${SITE}/4d/data/gltf/glessner_house__as_built_1887.light.glb`);
  assert.equal(scope.lighterAssetUrl(glessner, 'balanced', bases), null, 'the lighter model has nothing lighter');
  assert.equal(scope.lighterAssetUrl({ id: 'other', sidecar: { asset: 'gltf/other.glb' } }, 'full', bases), null);
  assert.match(native, /lighterBecause = error\.message;/, 'loadDetailAsset takes the lighter model when the full one does not arrive');
}
// 9. The year packs: the same list from the whole mirror and from a deployed tree.
{
  const tmp = mkdtempSync(path.join(tmpdir(), 'c4d-hosted-packs-'));
  try {
    const site = path.join(tmp, 'mirror');
    const put = (rel, body) => { mkdirSync(path.dirname(path.join(site, rel)), { recursive: true }); writeFileSync(path.join(site, rel), body); };
    put('walk/index.html', '<!doctype html>');
    put('1904/index.html', '<!doctype html>');
    put('1835/index.html', '<!doctype html>');
    put('build.json', '{}');
    put('data/scenes/1904.json', '{}');
    put('data/scenes/1835.json', '{}');
    put('data/sidecars/1904/house.json', '{"asset":"gltf/house.glb","asset_lods":{"light":"gltf/house.light.glb"}}');
    put('data/gltf/house.glb', full);
    put('data/gltf/house.light.glb', light);
    const config = { schema: 1, origins: catalogue.origins,
      assets: { 'data/gltf/house.glb': { media: `media/${hash}.glb`, sha256: hash, bytes: full.length, falls_back_to: 'data/gltf/house.light.glb' } } };
    const built = buildCatalogue(site, config, BASE);
    assert.deepEqual(built.problems, []);
    put(CATALOGUE, catalogueText(built.catalogue));
    writeYearPacks(site);
    assert.deepEqual(checkYearPacks(site), []);
    const whole = JSON.parse(readFileSync(path.join(site, 'packs/1904.json'), 'utf8'));
    assert.deepEqual(whole.hosted.assets['data/gltf/house.glb'], { media: `media/${hash}.glb`, sha256: hash, bytes: full.length });
    assert.ok(whole.files.some(([rel, h, bytes]) => rel === 'data/gltf/house.glb' && h === hash.slice(0, 16) && bytes === full.length));
    const other = JSON.parse(readFileSync(path.join(site, 'packs/1835.json'), 'utf8'));
    assert.ok(!other.hosted && !other.files.some(([rel]) => rel === 'data/gltf/house.glb'), 'a year that does not draw the model neither lists nor downloads it');
    // A deploy: the file leaves, the packs are listed again, and they are the same list.
    const deployed = path.join(tmp, 'deployed');
    cpSync(site, deployed, { recursive: true });
    assert.equal(stripHosted(deployed).removed.length, 1);
    assert.ok(!existsSync(path.join(deployed, 'data/gltf/house.glb')));
    assert.deepEqual(checkYearPacks(deployed), [], 'the packs the mirror wrote still describe the deployed tree');
    writeYearPacks(deployed);
    assert.deepEqual(checkYearPacks(deployed), []);
    const again = JSON.parse(readFileSync(path.join(deployed, 'packs/1904.json'), 'utf8'));
    assert.equal(again.id, whole.id, 'listing a deployed tree gives the pack the mirror gave');
    assert.deepEqual(again.hosted, whole.hosted);
    // A pack entry that is not the hosted model's is caught on a deployed tree too.
    const lied = structuredClone(again);
    lied.files = lied.files.map((row) => row[0] === 'data/gltf/house.glb' ? [row[0], row[1], row[2] + 1] : row);
    writeFileSync(path.join(deployed, 'packs/1904.json'), `${JSON.stringify(lied)}\n`);
    assert.ok(checkYearPacks(deployed).some((p) => /not the hosted model/.test(p)));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
console.log('test_hosted_assets: ok (the order of asks, the held bytes, the fallbacks, the catalogue, the packs of a deployed tree)');
