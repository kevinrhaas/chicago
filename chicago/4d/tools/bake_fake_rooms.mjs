#!/usr/bin/env node
/**
 * T-4076, T-4077: bake the fake rooms the town's windows show (interiors/lib/fake-rooms.mjs).
 *
 *   node tools/bake_fake_rooms.mjs --out <dir> [--year 1871]
 *
 * writes <dir>/<year>.png (every room kind of the year's library, lit by day in RGB and by its
 * lamp in A, one cell a kind) and <dir>/<year>.json (the atlas's layout and, for every kit form,
 * the room kind its buildings' plans put behind each window). tools/publish.sh runs it into the
 * site's interiors/fake-rooms/, where renderers/web/js/fake-rooms-1871.js finds it; nothing it
 * writes is kept in the repository, so it is always the planners' and the library's of the day.
 * Without --out it prints what it would write.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { roomTable, paintAtlas, encodePng, tableDoc, atlasGpuBytes, townBuildings } from '../interiors/lib/fake-rooms.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const arg = (name, fallback = null) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

const year = arg('--year', '1871');
const out = arg('--out');
if (year !== '1871') throw Error(`fake rooms: only the 1871 town has kit forms to read (asked for ${year})`);

const t0 = Date.now();
const kit = read('data/context/1871/kit.json');
const library = read(`interiors/library/rooms-${year}.json`);
const lamps = read('interiors/light/lamps.json');
const context = read(`data/context/${year}.json`);
const walls = fs.existsSync(path.join(ROOT, `data/context/${year}/street_walls.json`)) ? read(`data/context/${year}/street_walls.json`) : null;
const table = roomTable(kit, library, townBuildings(context, walls));
const atlas = paintAtlas(library, lamps);
const png = encodePng(atlas.width, atlas.height, atlas.rgba, (b) => zlib.deflateSync(b, { level: 9 }));
const doc = tableDoc(table, atlas, Number(year));
const json = `${JSON.stringify(doc)}\n`;

const windows = table.forms.reduce((s, f) => s + f.windows, 0);
const agreeing = table.forms.reduce((s, f) => s + (f.agree ?? 0) * f.windows, 0);
console.log(`fake rooms ${year}: ${atlas.kinds.length} kinds in a ${atlas.width} x ${atlas.height} atlas (${png.length} bytes PNG, `
  + `${atlasGpuBytes(atlas.width, atlas.height)} bytes on the GPU with mips); ${table.forms.length} forms, `
  + `${windows} windows of ${table.forms.reduce((s, f) => s + f.sampled, 0)} plans, ${(100 * agreeing / Math.max(1, windows)).toFixed(1)} % behind the kind the form's table gives; `
  + `table ${json.length} bytes; ${Date.now() - t0} ms`);
if (out) {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${year}.png`), png);
  fs.writeFileSync(path.join(out, `${year}.json`), json);
  console.log(`wrote ${path.join(out, `${year}.png`)} and ${year}.json`);
}
