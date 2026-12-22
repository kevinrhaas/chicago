#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3932. Read real PNG bytes through the package reader, then exercise transactional import,
 * capacity, active leases, current-tier URLs and cleanup. --browser also uses real IndexedDB
 * and the browser's image decoder; no town or GPU is needed for this reader test. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { validatePhotoTemplate, createPhotoTemplateVault, photoImageSize, PHOTO_TEMPLATE_LIMITS } from '../renderers/web/js/photo-template.js';
import { normalChoice, personRecord, personAsset, yearChoice } from '../renderers/web/js/visitor-person.js';

let checks = 0;
const ok = (condition, message) => { assert.ok(condition, message); checks++; };
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const clone = (value) => structuredClone(value);
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ -1) >>> 0;
}
function png(width, height, shade) {
  const chunk = (type, data) => {
    const bytes = Buffer.alloc(data.length + 12), name = Buffer.from(type);
    bytes.writeUInt32BE(data.length); name.copy(bytes, 4); data.copy(bytes, 8);
    bytes.writeUInt32BE(crc32(Buffer.concat([name, data])), bytes.length - 4); return bytes;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const pixels = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = y * (1 + width * 4) + 1 + x * 4;
    pixels[at] = shade; pixels[at + 1] = 127; pixels[at + 2] = 100; pixels[at + 3] = 255;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
function envelope(manifest, files) {
  const text = JSON.stringify(manifest);
  return { format: 'chicago4d_photo_template_v1', manifest: text, sha256: sha(text), files };
}
function fixture(label = 'A photographic reference') {
  const skins = {}, files = {}, images = {};
  for (const [tier, edge] of [['full', 16], ['balanced', 8], ['light', 4]]) {
    const main = `skin-${tier}`, front = `front-${tier}`;
    for (const [key, shade] of [[main, 160], [front, 170]]) {
      const bytes = png(edge, edge, shade);
      files[key] = { mime: 'image/png', size_px: [edge, edge], sha256: sha(bytes) }; images[key] = bytes.toString('base64');
    }
    skins[tier] = { map: main, size_px: [edge, edge], rects: [{ uv: [0, 0, 1, 1], px: [0, 0, edge, edge] }],
      mask: { px: [0, 0], scale: 0.25 }, tint: [1, 0.95, 0.9], gain: 1, lid: 0.1,
      grow: { reach_m: 0.02, from_m: [0, 1.5, 0], normal_px: [0, 0], axis_m: 0.07 },
      front: { map: front, size_px: [edge, edge], colour_px: [0, 0, edge, edge], shown_px: [0, 0, edge / 2, edge / 2],
        kind_px: [0, edge / 2, edge / 2, edge], u: [3, 0, 0, 0.5], v: [0, -3, 0, 5], toward: [0, 0, 1] } };
  }
  const views = ['front', 'left45', 'left', 'right45', 'right', 'back'].map((view) => ({ view, sha256: sha(view), size_px: [2000, 2000],
    crop_px: [0, 0, 2000, 2000], kind: view === 'front' ? 'observed' : 'reconstructed', derived_from: view === 'front' ? [] : [sha('front')] }));
  const manifest = { version: 1, label, sex: 'female', base_body: 'glessner_frances_m_1904', reference_age: 25,
    provenance: { source_id: 'private_self', citation: 'The visitor supplied their own photographs.', url: '', rights: 'own_photos', grade: 'reconstructed', views },
    face: { values: { nose_width: 0.2, mouth_width: -0.1, 'head_shape.option': 2 } }, skins, files,
    quality: { profile_fitted: false, fit_mode: 'new_frontal_fit', limits: ['Unpictured depth remains reconstructed.'] } };
  return envelope(manifest, images);
}
const edit = (source, fn) => { const m = JSON.parse(source.manifest), files = clone(source.files); fn(m, files); return envelope(m, files); };
let decoded = 0, bitmapClosed = 0;
const reader = async (blob) => {
  decoded++;
  const wh = photoImageSize(new Uint8Array(await blob.arrayBuffer()), blob.type);
  return { width: wh[0], height: wh[1], close() { bitmapClosed++; } };
};
const options = { decodeImage: reader };
const valid = fixture();

// The personal likeness can be drawn in every year, but its clothes are that year's existing
// reconstructed wardrobe. The 1871 adapter carries the whole approved dress, not a 1904 outfit.
const project = new URL('../', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(new URL('data/humans/visitor_person.json', project), 'utf8'));
same(catalog.years, ['1812', '1835', '1871', '1893', '1904', '1933'], 'the creator offers all six playable years');
const dresses1871 = JSON.parse(fs.readFileSync(new URL('data/humans/variation/dress_1871_town.json', project), 'utf8')).persons;
for (const sex of ['male', 'female']) {
  const choice = normalChoice({ sex }, catalog);
  for (const year of catalog.years) ok(personAsset(choice, year, catalog) && personRecord(choice, year, catalog).scene === year,
    `${sex}: a real visitor record and body are available in ${year}`);
  const outfit = catalog.outfits['1871'][sex][0], source = outfit.source_record.split('#')[1];
  same(outfit.dress, dresses1871[source], `${sex}: the 1871 outfit keeps its approved colours, hidden pieces, hat, finery and seasonal variants`);
  same(personRecord(choice, '1871', catalog).dress, outfit.dress, `${sex}: the actual 1871 person record carries that period dress`);
  ok(outfit.dress.liberty === 'L-wardrobe-1871' && outfit.dress.grade === 'reconstructed' && outfit.dress.sources.length > 0,
    `${sex}: the 1871 adapter retains its source and reconstruction basis`);
}
const one1871 = yearChoice(normalChoice({ sex: 'male' }, catalog), '1871', catalog);
const three1871 = yearChoice(normalChoice({ sex: 'neutral' }, catalog), '1871', catalog);
ok(one1871.outfit.id !== three1871.outfit.id && one1871.cut.id !== three1871.cut.id, 'Style 3 has its own 1871 dress and hair defaults');

const pkg = await validatePhotoTemplate(JSON.stringify(valid), options);
same(pkg.id, valid.sha256, 'the exact manifest bytes are the identity');
same([pkg.sex, pkg.base_body, pkg.reference_age], ['female', 'glessner_frances_m_1904', 25], 'body calibration and reference age are retained');
same([decoded, bitmapClosed], [6, 6], 'all six derived images are checked sequentially and their bitmaps closed');
ok(Object.isFrozen(pkg.manifest.skins.full) && Object.isFrozen(pkg.manifest.face.values), 'verified fields cannot change between validation and storage');
same(pkg.manifest.provenance.views.filter((v) => v.kind === 'reconstructed').length, 5, 'generated angles keep their lineage');
same(pkg.manifest.face.grade, 'reconstructed', 'an imported face never becomes historical evidence');
const zeroBuild = { weight: 0, muscle: 0, belly: 0, neck_width: 0, double_chin: 0 };
same(pkg.manifest.face.build, zeroBuild, 'absent fitted-head priors become the five explicit zeros used by the offline fitter');
ok(Object.isFrozen(pkg.manifest.face.build), 'normalized head calibration cannot change after validation');
ok(!Object.hasOwn(JSON.parse(valid.manifest).face, 'build') && pkg.id === sha(valid.manifest),
  'calibration projection does not rewrite original manifest bytes or the package identity');
same((await validatePhotoTemplate(edit(valid, (m) => { m.reference_age = 25.5; }), options)).reference_age, 25.5,
  'the reader retains the producer’s finite adult age precision');
const calibrated = edit(valid, (m) => { m.face.build = { weight: 0.25, muscle: 0, neck_width: 0.35 }; });
const calibratedFace = (await validatePhotoTemplate(calibrated, options)).manifest.face;
same(calibratedFace.build, { ...zeroBuild, weight: 0.25, neck_width: 0.35 },
  'a reviewed head retains declared proportions and supplies zero for every absent prior');
same(JSON.parse(calibrated.manifest).face.build, { weight: 0.25, muscle: 0, neck_width: 0.35 },
  'normalizing a partial calibration leaves its original manifest record unchanged');
const detected = edit(valid, (m) => { m.quality.detector_views = [{ view: 'right', method: 'same_view_crop', crop_px: [5, 0, 100, 100], input_size_px: [100, 100] }]; });
same((await validatePhotoTemplate(detected, options)).manifest.quality.detector_views[0].method, 'same_view_crop',
  'a profile detector fallback remains disclosed in the imported review metadata');
same((await validatePhotoTemplate(edit(valid, (m) => { m.quality.front_rms_px = 2.75; }), options)).manifest.quality.front_rms_px, 2.75,
  'the producer’s measured frontal fit error is retained for review');
const blobPkg = await validatePhotoTemplate(new Blob([JSON.stringify(valid)], { type: 'application/json' }), options);
same(blobPkg.id, pkg.id, 'a selected File/Blob uses the same reader');
const reviewed = edit(valid, (m) => { m.provenance.views = m.provenance.views.filter((v) => !['left45', 'right45'].includes(v.view)); m.quality.fit_mode = 'reviewed_export'; });
same((await validatePhotoTemplate(reviewed, options)).manifest.provenance.views.length, 4, 'the older reviewed four-view workflow can be exported without inventing views');

async function refuses(input, pattern, message, code) {
  let error;
  try { await validatePhotoTemplate(input, options); } catch (e) { error = e; }
  ok(error && pattern.test(error.message) && (!code || error.code === code), message);
}
await refuses({ ...valid, format: 'some_raw_image' }, /fitted Chicago face/, 'raw photos get the actionable producer instruction');
await refuses({ ...valid, manifest: valid.manifest + ' ' }, /manifest hash/, 'changed manifest bytes fail before use', 'hash');
await refuses('{bad json', /valid JSON/, 'malformed JSON cannot enter the vault');
await refuses(new Blob(['x'.repeat(PHOTO_TEMPLATE_LIMITS.packageBytes + 1)]), /exceeds 8 MiB/, 'oversized input is rejected before reading');
for (const [fn, pattern, message] of [
  [(m) => { m.provenance.rights = 'check_required'; }, /rights/, 'uncleared source rights refuse derivatives'],
  [(m) => { m.provenance.url = 'javascript:alert(1)'; }, /HTTPS/, 'source links cannot execute code'],
  [(m) => { m.provenance.views[1].derived_from = []; }, /source image hashes/, 'generated views cannot hide their lineage'],
  [(m) => { m.provenance.views[1].crop_px[0] = -1; }, /range|outside/, 'crop coordinates cannot include pixels outside the reference'],
  [(m) => { m.provenance.views[1].view = 'front'; }, /distinct/, 'duplicate view labels are refused'],
  [(m) => { m.base_body = 'glessner_john_j_1904'; }, /body calibration/, 'inconsistent body calibration is refused'],
  [(m) => { m.reference_age = 12; }, /Reference age/, 'adult fitting is not applied to a child'],
  [(m) => { m.face.values.height = 0.7; }, /Unsupported face value/, 'a photo file cannot change stature'],
  [(m) => { m.face.values.nose_width = 1.001; }, /range/, 'morphs stay inside the shared calibrated limit'],
  [(m) => { m.face.values['head_shape.option'] = 7; }, /range/, 'head shape options stay inside the actual seven kit choices'],
  [(m) => { m.face.build = { height: 1 }; }, /Unsupported head calibration/, 'head calibration cannot change stature'],
  [(m) => { m.face.build = { neck_width: 1.1 }; }, /range/, 'head calibration stays within the native morph limit'],
  [(m) => { m.face.build = { rig: 1 }; }, /Unsupported head calibration/, 'head calibration cannot replace the rig'],
  [(m) => { m.skins.full.map = 'https://evil.invalid/face.jpg'; }, /missing/, 'the skin cannot request an external image'],
  [(m) => { m.skins.full.map = 'toString'; }, /missing/, 'inherited object properties are not image entries'],
  [(m) => { m.skins.light.size_px[0] = 257; }, /range/, 'Light cannot load a larger imported image'],
  [(m) => { m.skins.full.rects[0].uv = [0.5, 0, 0.4, 1]; }, /outside/, 'inverted UV rectangles are refused'],
  [(m) => { m.skins.full.mask.scale = 1.5; }, /range/, 'the skin mask is bounded'],
  [(m) => { m.skins.full.grow.reach_m = 1; }, /range/, 'hair cannot project an unbounded distance'],
  [(m) => { m.skins.full.front.toward = [1, 1, 1]; }, /unit vector/, 'front projection uses a valid direction'],
  [(m) => { m.skins.full.gain = -1; }, /range/, 'negative colour gain is refused'],
  [(m) => { m.skins.full.teeth = { grid: [17, 5], bone: 'head', at_m: [], uv: [] }; }, /teeth strip/, 'malformed mouth buffers are refused'],
  [(m) => { m.skins.full.smile = { vertices: [1, 1], delta: [0, 0, 0, 0, 0, 0] }; }, /distinct/, 'a smile cannot apply a vertex twice'],
  [(m) => { m.files['skin-full'].mime = 'image/svg+xml'; }, /JPEG and PNG/, 'an executable image format is not supported'],
  [(m) => { m.quality.limits = []; }, /fit limitations/, 'fit uncertainty stays visible'],
  [(m) => { m.quality.front_rms_px = -1; }, /Frontal fit error/, 'a fitted residual cannot be a negative or unbounded number'],
  [(m) => { m.quality.detector_views = [{ view: 'back', method: 'full_view', crop_px: [0, 0, 1, 1], input_size_px: [1, 1] }]; }, /Unsupported landmark detector/, 'the rear view cannot claim detected facial landmarks'],
]) await refuses(edit(valid, fn), pattern, message);
await refuses(edit(valid, (m, files) => { files['skin-full'] = 'not base64'; }), /encoded image/, 'invalid image encoding is refused');
await refuses(edit(valid, (m, files) => { files['skin-full'] = Buffer.from('not a PNG').toString('base64'); }), /image hash/, 'changed image bytes are refused', 'hash');
await refuses(edit(valid, (m, files) => {
  const bytes = Buffer.from(files['skin-full'], 'base64'); bytes.writeUInt32BE(100000, 16);
  files['skin-full'] = bytes.toString('base64'); m.files['skin-full'].sha256 = sha(bytes);
}), /dimensions do not match/, 'decompression bombs fail from the header before bitmap allocation');
let badDecode;
try { await validatePhotoTemplate(valid, { decodeImage: async () => ({ width: 1, height: 1 }) }); } catch (e) { badDecode = e; }
ok(badDecode?.code === 'decode', 'the actual decoder must agree with bounded header dimensions');

// The same common vault code runs without IndexedDB on an explicitly ephemeral device.
const events = [], blobs = new Map(); let serial = 0, protectedId = null;
const vault = createPhotoTemplateVault({ indexedDB: null, decodeImage: reader,
  protectedIds: () => [protectedId], now: () => '2026-11-30T23:00:00Z',
  url: { createObjectURL(blob) { const url = `blob:photo-test-${++serial}`; blobs.set(url, blob); events.push(`create:${url}`); return url; },
    revokeObjectURL(url) { events.push(`revoke:${url}`); blobs.delete(url); } },
  releaseTextures(urls) { events.push(`textures:${urls.join(',')}`); } });
same(vault.persistent, false, 'a device without IndexedDB is explicitly this-visit-only');
const stored = await vault.import(pkg);
same((await vault.list()).map((p) => p.id), [pkg.id], 'validated import adds one manifest');
same((await vault.get(pkg.id)).id, stored.id, 'a kept package is available by its compact choice ID');
const before = await vault.list();
await assert.rejects(vault.import({ ...valid, sha256: '0'.repeat(64) }), { code: 'hash' }); checks++;
same(await vault.list(), before, 'an invalid import changes no kept package');
const full = await vault.activate(pkg.id, 'full');
same(full.urls.length, 2, 'activation creates only one tier of main/front URLs');
same(full.tier, 'full', 'the activation identifies its detail tier');
same(full.skin.map, full.skin.url, 'the native likeness map and explicit URL agree');
same(full.skin.front.map, full.skin.front.url, 'the native front map and explicit URL agree');
same([full.skin.size_px, full.skin.front.size_px], [[16, 16], [16, 16]], 'Full uses the Full derived image metadata');
same(full.face.values, pkg.manifest.face.values, 'real fitted geometry values reach the actor record');
await assert.rejects(vault.remove(pkg.id), { code: 'in_use' }); checks++;
const light = await vault.activate(pkg.id, 'light');
same(light.skin.size_px, [4, 4], 'Light admits its own small derivative');
same(vault.stats().active_urls, 4, 'two consumers own separate bounded leases');
full.release(); full.release();
same(vault.stats().active_urls, 2, 'idempotent release cannot remove another consumer’s URLs');
const firstTexture = events.findIndex((x) => x.startsWith('textures:'));
const firstRevoke = events.findIndex((x) => x.startsWith('revoke:'));
ok(firstTexture >= 0 && firstTexture < firstRevoke, 'renderer cache cleanup happens before Blob URL revocation');
light.release();
same(blobs.size, 0, 'all image URLs are revoked when their actors have been retired');
protectedId = pkg.id;
await assert.rejects(vault.remove(pkg.id), { code: 'in_use' }); checks++;
protectedId = null;
vault.setProtectedIds(() => [pkg.id]);
await assert.rejects(vault.remove(pkg.id), { code: 'in_use' }); checks++;
vault.setProtectedIds(() => []);
for (const label of ['Second', 'Third', 'Fourth']) await vault.import(fixture(label));
same((await vault.list()).length, 4, 'the local vault accepts four fitted appearances');
await vault.import(valid);
same((await vault.list()).length, 4, 'reimporting the same manifest at capacity does not evict another face');
await assert.rejects(vault.import(fixture('Fifth')), { code: 'quota' }); checks++;
same((await vault.list()).length, 4, 'a full vault fails without silently evicting a current choice');
await vault.remove(pkg.id);
same(await vault.get(pkg.id), null, 'an unused imported face can be removed');
same(await vault.activate(pkg.id, 'light'), null, 'missing bytes return an explicit missing result for re-import UI');
const next = await vault.import(fixture('Fifth'));
await vault.activate(next.id, 'balanced');
await vault.close();
same([vault.stats().active, blobs.size], [0, 0], 'close releases every remaining activation');
await assert.rejects(vault.list(), { code: 'closed' }); checks++;
console.log(`photo template (T-3932): ${checks} checks PASS (reader and local vault)`);

if (!process.argv.includes('--browser')) process.exit(0);

// This browser test reads the SAME file bytes with the default bitmap decoder, persists them
// in real IndexedDB, then reopens the vault and checks transaction/lease behavior after reload.
const root = path.resolve(import.meta.dirname, '..'), modulePath = path.join(root, 'renderers/web/js/photo-template.js');
const server = http.createServer((req, res) => {
  if (req.url === '/photo-template.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(fs.readFileSync(modulePath)); }
  else { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><meta charset="utf-8"><title>Photo reader verification</title>'); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const packagePath = process.argv.find((x) => x.startsWith('--package='))?.slice('--package='.length);
const browserInput = packagePath ? JSON.parse(fs.readFileSync(packagePath, 'utf8')) : valid;
const browserManifest = JSON.parse(browserInput.manifest);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true,
    args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result = await page.evaluate(async (input) => {
    const P = await import('/photo-template.js'), cleaned = [];
    const a = P.createPhotoTemplateVault({ name: 'photo-test-reader', releaseTextures: (urls) => cleaned.push(...urls) });
    const pkg = await a.import(input), list = await a.list();
    let refused = false;
    try { await a.import({ ...input, sha256: '0'.repeat(64) }); } catch (e) { refused = e.code === 'hash'; }
    const lease = await a.activate(pkg.id, 'light'), response = await fetch(lease.skin.url), bitmap = await createImageBitmap(await response.blob());
    const dimensions = [bitmap.width, bitmap.height]; bitmap.close();
    let activeRefused = false;
    try { await a.remove(pkg.id); } catch (e) { activeRefused = e.code === 'in_use'; }
    lease.release(); await a.close();
    const b = P.createPhotoTemplateVault({ name: 'photo-test-reader' }), kept = await b.get(pkg.id);
    const before = await b.list();
    await b.remove(pkg.id); const after = await b.list(); await b.close();
    return { id: pkg.id, persistent: a.persistent, list: list.length, refused, dimensions, activeRefused,
      cleaned: cleaned.length, reopened: kept.id === pkg.id, before: before.length, after: after.length };
  }, browserInput);
  same(result, { id: browserInput.sha256, persistent: true, list: 1, refused: true, dimensions: browserManifest.skins.light.size_px, activeRefused: true,
    cleaned: 2, reopened: true, before: 1, after: 0 }, 'real browser decodes, persists, reopens and removes the fitted package');
  same(errors, [], 'the local reader has no page errors');
  console.log('photo template (T-3932): browser PNG decoder + IndexedDB PASS');
} finally { await browser?.close(); await new Promise((resolve) => server.close(resolve)); }
