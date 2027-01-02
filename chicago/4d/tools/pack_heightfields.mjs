#!/usr/bin/env node
/** Copy-side storage transform for the bounded fair and downtown heightfields. */
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { HEIGHTFIELD_RUNS, heightfieldRunSampleCount, unpackHeightfield } from '../renderers/web/js/heightfield-storage.js';

const FAIR_EPOCHS = ['e1893_jackson_park', 'e1893_downtown', 'e1893_englewood', 'e1893_ashland', 'e1893_stock_yards', 'e1893_north_side', 'e1933_burnham_park'];
const EPOCH_ROOT = 'data/terrain/epochs';
export const PACKED_HEIGHTFIELD_FILES = new RegExp(`^${EPOCH_ROOT}/(?:${FAIR_EPOCHS.join('|')})/heightfield\\.(?:json|bin)$`);

const filesOf = (root, epoch) => {
  const dir = path.join(root, EPOCH_ROOT, epoch);
  return { metaFile: path.join(dir, 'heightfield.json'), binFile: path.join(dir, 'heightfield.bin') };
};
const readMeta = (file) => JSON.parse(readFileSync(file, 'utf8'));
const somePresent = ({ metaFile, binFile }) => existsSync(metaFile) || existsSync(binFile);
const allPresent = ({ metaFile, binFile }) => existsSync(metaFile) && existsSync(binFile);

function readCanonical(files, epoch) {
  if (!allPresent(files)) throw new Error('the canonical heightfield metadata and samples must both exist');
  const { metaFile, binFile } = files;
  const meta = readMeta(metaFile);
  if (meta.epoch !== epoch || meta.bin !== 'heightfield.bin' || meta.encoding !== 'int16'
      || meta.bounded_walk !== true || meta.bin_storage !== undefined) {
    throw new Error('expected a canonical bounded int16 terrain epoch');
  }
  const raw = readFileSync(binFile);
  if (raw.length !== heightfieldRunSampleCount(meta) * 2) {
    throw new Error('canonical binary length differs from the sample grid');
  }
  return { meta, raw };
}

function runsOf(raw) {
  const runs = Buffer.allocUnsafe(raw.length * 2);
  let size = 0;
  for (let at = 0; at < raw.length;) {
    const value = raw.readInt16LE(at);
    let length = 1;
    while (length < 0xffff && at + length * 2 < raw.length && raw.readInt16LE(at + length * 2) === value) {
      length++;
    }
    runs.writeUInt16LE(length, size);
    runs.writeInt16LE(value, size + 2);
    size += 4;
    at += length * 2;
  }
  return runs.subarray(0, size);
}

export function publishPackedHeightfields(source, site) {
  const sourceRoot = realpathSync(source);
  const siteRoot = realpathSync(site);
  if (siteRoot === sourceRoot || siteRoot.startsWith(sourceRoot + path.sep)) {
    throw new Error('heightfield storage expects a separate published mirror');
  }
  const output = [];
  for (const epoch of FAIR_EPOCHS) {
    const input = filesOf(sourceRoot, epoch);
    if (!somePresent(input)) continue;
    const { meta, raw } = readCanonical(input, epoch);
    const packed = runsOf(raw);
    if (packed.length >= raw.length) throw new Error(`${epoch}: run storage would grow the heightfield`);
    const { metaFile, binFile } = filesOf(siteRoot, epoch);
    for (const file of [metaFile, binFile]) {
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.nlink !== 1 || realpathSync(file) !== file) {
        throw new Error(`${file}: expected a private file copied into the mirror`);
      }
    }
    output.push({ epoch, meta, raw, packed, metaFile, binFile });
  }
  for (const { epoch, meta, raw, packed, metaFile, binFile } of output) {
    writeFileSync(binFile, packed);
    writeFileSync(metaFile, JSON.stringify({ ...meta, bin_storage: HEIGHTFIELD_RUNS }, null, 2) + '\n');
    console.log(`${epoch} heightfield: ${raw.length} -> ${packed.length} published bytes`);
  }
}

export function verifyPackedHeightfields(source, site) {
  const problems = [];
  for (const epoch of FAIR_EPOCHS) {
    const input = filesOf(source, epoch);
    const output = filesOf(site, epoch);
    if (!somePresent(input) && !somePresent(output)) continue;
    try {
      const { meta, raw } = readCanonical(input, epoch);
      if (!allPresent(output)) throw new Error('published heightfield.json and packed heightfield.bin must both ship');
      const shipMeta = readMeta(output.metaFile);
      if (!isDeepStrictEqual(shipMeta, { ...meta, bin_storage: HEIGHTFIELD_RUNS })) {
        throw new Error('published heightfield metadata differs from its source or its storage marker is missing');
      }
      const packed = readFileSync(output.binFile);
      if (packed.length >= raw.length) throw new Error('published run stream is not smaller than the source');
      const data = packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength);
      if (!raw.equals(Buffer.from(unpackHeightfield(shipMeta, data)))) {
        throw new Error('published run stream decodes to different source samples');
      }
    } catch (error) {
      problems.push(`${EPOCH_ROOT}/${epoch}: ${error.message}`);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/pack_heightfields.mjs SITE');
  publishPackedHeightfields(fileURLToPath(new URL('../', import.meta.url)), process.argv[2]);
}
