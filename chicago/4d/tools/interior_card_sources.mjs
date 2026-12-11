#!/usr/bin/env node
// T-4096: interiors/furniture/sources.json, the records an inspected piece, fitting or lamp cites,
// copied from data/sources so the page's card can name them without the whole source index.
// `node tools/interior_card_sources.mjs` writes it; tools/test_interiors_inspect.mjs holds it to
// data/sources and to the kits (cardSources() is the one way it is made).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
export const OUT = 'interiors/furniture/sources.json';
const KEEP = ['type', 'citation', 'author', 'date', 'tier', 'url', 'locator', 'rights_status', 'note'];

/** Every id the period kit's, the dressing kit's and the lamp kit's bases cite. */
export function citedIds() {
  const ids = new Set();
  for (const rel of ['interiors/furniture/period-kit.json', 'interiors/furniture/dressing-kit.json', 'interiors/light/lamps.json']) {
    for (const b of Object.values(read(rel).bases ?? {})) for (const id of b.sources ?? []) ids.add(id);
  }
  return [...ids].sort();
}

export function cardSources() {
  const sources = {};
  for (const id of citedIds()) {
    const s = read(`data/sources/${id}.json`);
    sources[id] = Object.fromEntries(KEEP.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
  }
  return {
    schema: 'chicago4d.interior_card_sources.v1',
    note: 'Made by tools/interior_card_sources.mjs from data/sources (T-4096): the records the furniture, dressing and lamp kits cite, for the inspect card.',
    sources,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(ROOT, OUT), `${JSON.stringify(cardSources(), null, 2)}\n`);
  console.log(`${OUT}: ${citedIds().length} records`);
}
