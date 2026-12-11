import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publishPackedHeightfields, verifyPackedHeightfields } from './pack_heightfields.mjs';
import { HEIGHTFIELD_RUNS, unpackHeightfield } from '../renderers/web/js/heightfield-storage.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const { Heightfield } = await import('../renderers/web/js/terrain.js');
const scratch = mkdtempSync(path.join(tmpdir(), 'c4d-heightfield-runs-'));
const app = path.join(scratch, 'chicago/4d');
const site = path.join(scratch, 'site/4d');
const metadata = (epoch, cols, rows) => ({ epoch, cols, rows, encoding: 'int16', bin: 'heightfield.bin',
  cell_m: 2.5, origin_e: 450, origin_n: -960, scale: 0.005, offset: 0.192, bounded_walk: true,
  water_surface_m: 0.192, controls: [{ id: 'control', local_e: 452.5, local_n: -960 }] });
const directory = (tree, epoch) => path.join(tree, 'data/terrain/epochs', epoch);
const toArray = (buffer) => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
const signed = (values) => {
  const bytes = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => bytes.writeInt16LE(v, i * 2));
  return bytes;
};
const run = (count, value = 10) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt16LE(count);
  bytes.writeInt16LE(value, 2);
  return toArray(bytes);
};

function seed(meta, bytes) {
  for (const tree of [app, site]) {
    const dir = directory(tree, meta.epoch);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'heightfield.json'), JSON.stringify(meta) + '\n');
    writeFileSync(path.join(dir, meta.bin), bytes);
  }
}

function gate(errorPattern) {
  const report = spawnSync(process.execPath, [path.join(app, 'tools/check_published.mjs')], { encoding: 'utf8' });
  assert.ifError(report.error);
  if (errorPattern) {
    assert.notEqual(report.status, 0);
    assert.match(report.stderr, errorPattern);
  } else {
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, /4x transformed.*bounded fair heightfields/);
  }
}

try {
  // One run exceeds uint16 and ends off-row. Include the two signed extremes.
  const fair = metadata('e1893_jackson_park', 257, 256);
  const fairRaw = signed(Array.from({ length: fair.cols * fair.rows }, (_, i) => (i < 65536 ? -32768 : 32767)));
  const later = metadata('e1933_burnham_park', 14, 5);
  const laterRaw = signed(Array.from({ length: later.cols * later.rows }, (_, i) => (i < 17 ? -201 : 383)));
  const legacy = { ...metadata('e1834_harbor_cut', 2, 2), bounded_walk: false };
  const legacyRaw = signed([5, -2, 99, 12]);
  seed(fair, fairRaw);
  seed(later, laterRaw);
  seed(legacy, legacyRaw);
  for (const f of ['tools/check_published.mjs', 'tools/pack_heightfields.mjs', 'tools/share_glb_sheets.mjs',
    'tools/audio_hosting.mjs', 'renderers/web/js/heightfield-storage.js']) {
    const to = path.join(app, f);
    mkdirSync(path.dirname(to), { recursive: true });
    copyFileSync(path.join(root, f), to);
  }
  publishPackedHeightfields(app, site);
  assert.deepEqual(verifyPackedHeightfields(app, site), []);
  gate();

  const fairDir = directory(site, fair.epoch);
  const bin = path.join(fairDir, fair.bin);
  const json = path.join(fairDir, 'heightfield.json');
  const packed = readFileSync(bin);
  const publishedMeta = readFileSync(json);
  assert.equal(packed.readUInt16LE(0), 65535);
  assert.equal(packed.readUInt16LE(4), 1);
  assert.equal(packed.readInt16LE(10), 32767);
  assert.deepEqual(readFileSync(path.join(directory(app, fair.epoch), fair.bin)), fairRaw);
  assert.deepEqual(readFileSync(path.join(directory(app, later.epoch), later.bin)), laterRaw);
  for (const f of [legacy.bin, 'heightfield.json']) {
    assert.deepEqual(readFileSync(path.join(directory(app, legacy.epoch), f)), readFileSync(path.join(directory(site, legacy.epoch), f)));
  }

  // Exercise normal URL load and compare the full Float32 sampler to raw adopt.
  const fetched = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    fetched.push(fileURLToPath(url));
    return new Response(readFileSync(url));
  };
  try {
    for (const [meta, raw] of [[fair, fairRaw], [later, laterRaw], [legacy, legacyRaw]]) {
      const rawField = new Heightfield().adopt(meta, toArray(raw));
      const url = pathToFileURL(path.join(directory(site, meta.epoch), 'heightfield.json'));
      const publishedField = await new Heightfield().load(url);
      assert.deepEqual(fetched.slice(-2), [fileURLToPath(url), path.join(directory(site, meta.epoch), meta.bin)]);
      assert.deepEqual(publishedField.data, rawField.data);
      assert.equal(publishedField.sample(meta.origin_e + 1.25, meta.origin_n + 1.25),
        rawField.sample(meta.origin_e + 1.25, meta.origin_n + 1.25));
    }
  } finally {
    globalThis.fetch = oldFetch;
  }
  const float = new Float32Array([2, -1, 6, 3]);
  assert.deepEqual(new Heightfield().adopt({ cols: 2, rows: 2 }, float.buffer).data, float);

  const tagged = { ...metadata(fair.epoch, 2, 2), bin_storage: HEIGHTFIELD_RUNS };
  assert.throws(() => unpackHeightfield(tagged, run(3)), /do not fill/);
  assert.throws(() => unpackHeightfield(tagged, run(5)), /exceeds/);
  assert.throws(() => unpackHeightfield(tagged, run(0)), /empty/);
  assert.throws(() => unpackHeightfield(tagged, new ArrayBuffer(5)), /stream length/);
  assert.throws(() => unpackHeightfield({ ...tagged, cols: 3_000_000 }, run(4)), /invalid dimensions/);
  assert.throws(() => new Heightfield().adopt({ ...tagged, bin_storage: 'unknown' }, run(4)), /unknown binary storage/);
  assert.throws(() => unpackHeightfield({ ...tagged, bounded_walk: false }, run(4)), /bounded int16/);

  // The production checker rejects a changed valid run, changed metadata and either omission.
  const changed = Buffer.from(packed);
  changed.writeInt16LE(-32767, 2);
  writeFileSync(bin, changed);
  gate(/decodes to different source samples/);
  writeFileSync(bin, packed);
  writeFileSync(json, JSON.stringify({ ...JSON.parse(publishedMeta), scale: 0.01 }));
  gate(/metadata differs from its source/);
  writeFileSync(json, JSON.stringify({ ...JSON.parse(publishedMeta), bin_storage: 'unknown' }));
  gate(/storage marker/);
  writeFileSync(json, publishedMeta);
  for (const [file, bytes] of [[bin, packed], [json, publishedMeta]]) {
    unlinkSync(file);
    gate(/published heightfield\.json and packed heightfield\.bin must both ship/);
    writeFileSync(file, bytes);
  }
  unlinkSync(json);
  unlinkSync(bin);
  gate(/published heightfield\.json and packed heightfield\.bin must both ship/);
  writeFileSync(json, publishedMeta);
  writeFileSync(bin, packed);
  gate();
  console.log('packed heightfields: exact legacy and fair sampling, bounded runs, publish scope and missing-pair checks passed');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
