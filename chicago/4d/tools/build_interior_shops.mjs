#!/usr/bin/env node
// T-4083: the shop blocks' trades for the business placer (interiors/library/shops-<year>.json),
// read from the occupancy layer (data/context/1871/occupancy.json, tools/build_1871_occupancy.py).
// Run it again whenever the occupancy layer or the town's buildings change;
// tools/test_interiors_business.mjs fails while the committed index differs from what this writes.
//
//   node tools/build_interior_shops.mjs            write interiors/library/shops-1871.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shopsIndex } from '../interiors/lib/business.mjs';
import { plans } from '../interiors/lib/generate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export const SHOPS = 'interiors/library/shops-1871.json';
export function buildShops() {
  const kit = read('data/context/1871/kit.json');
  const context = read('data/context/1871.json');
  const shopKits = new Set(kit.templates.filter((t) => plans(t)).map((t) => t.id));
  return shopsIndex({ occupancy: read('data/context/1871/occupancy.json'), buildings: context.buildings ?? context,
    shopKits, year: 1871, source: 'data/context/1871/occupancy.json' });
}
export const text = (index) => JSON.stringify(index, null, 1) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const index = buildShops();
  fs.writeFileSync(path.join(ROOT, SHOPS), text(index));
  console.log(`${SHOPS}: ${index.shops} shop blocks, ${Object.keys(index.trades).length} trades, ${fs.statSync(path.join(ROOT, SHOPS)).size} bytes`);
}
