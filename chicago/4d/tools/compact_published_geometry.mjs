#!/usr/bin/env node
/** Strip only the JSON whitespace inside selected published geometry values. */
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FIELDS = new Map([
  // T-4472. The new stonework travels in both church models. Recover
  // space in the mirror without changing the sources or any JSON value.
  ['data/context/1871/block_names.json', ['blocks', 'faces']],
  ['data/context/1871/kit.json', ['templates', 'citations', 'fronts', 'vegetation']],
  ['data/context/1871/parks_1871.json', ['parks']],
  ['data/context/1871/parks_1871_trees.json', ['parks']],
  ['data/context/1871/street_names_1871.json', ['rules']],
  ['data/context/1871/streets_1870_readings.json', ['labels', 'overrides']],
  ['data/fire/1871.json', ['structures', 'controls', 'zones', 'goods']],
  ['data/fire/1871_scenes.json', ['scenes']],
  ['data/transport/parked/placements.json', ['scenes', 'models']],
  ['data/treks/1871.json', ['treks']],
  ['data/treks/1893.json', ['treks']],
  ['data/treks/1933.json', ['treks']],
  ['data/timestream/1812.json', ['pool']],
  ['data/timestream/1835.json', ['pool']],
  ['data/timestream/1871.json', ['pool']],
  ['data/timestream/1904.json', ['pool']],
  // T-4353. Leave room for the new blocks by compacting street and transport
  // geometry in the mirror. Keep the source files and number spellings intact.
  ['data/context/1871/streets_1870_west.json', ['segments']],
  ['data/context/1871/streets_1870_south.json', ['segments']],
  ['data/context/1904.json', ['buildings', 'streets', 'trees']],
  ['data/street_furniture/1871.signs.json', ['rows']],
  ['data/transport/parked/horse-sevket-sidecar.json', ['contacts']],
  ['data/transport/driven/loops.json', ['rows']],
  ['data/transport/riding/saddle_horses.json', ['rows']],
  ['data/boats/vessels_1835.json', ['vessels', 'routes']],
  ['data/context/1871/plan.json', ['map_control', 'streets', 'bridges']],
  ['data/transport/horse_railways_1871.json', ['services', 'rails']],
  ['data/boats/vessels_1871.json', ['routes', 'vessels']],
  ['data/terrain/epochs/e1830_natural/shoreline.geojson', ['features']],
  ['data/terrain/epochs/e1834_harbor_cut/shoreline.geojson', ['features']],
  ['data/terrain/epochs/e1871_postfire/shoreline.geojson', ['features']],
  ['data/terrain/epochs/e1893_jackson_park/water_mask.geojson', ['features']],
  ['data/terrain/epochs/e1893_downtown/water_mask.geojson', ['features']],
  ['data/frontage/town_street_edge.json', ['walks', 'fences', 'posts', 'fittings']],
  ['data/front_yards/1904.json', ['lots']],
  ['data/railway/1904.json', ['tracks', 'right_of_way', 'lake_edge', 'edge']],
  ['data/railway/1904_context.json', ['tracks', 'right_of_way', 'lake_edge']],
  ['data/enclosures/1812/potawatomi_camp_1812_ground.json', ['ground']],
  ['data/enclosures/1812/worn_trails_1812.json', ['ground']],
  ['data/yard/town_kept_ground.json', ['lots']],
  ['data/yard/town_yard_outbuildings.json', ['outbuildings']],
  ['data/yard/town_trade_yards.json', ['lots']],
]);
export const COMPACT_GEOMETRY_PATHS = [...FIELDS.keys()];
export const COMPACT_GEOMETRY_FILES = new RegExp(`^(?:${COMPACT_GEOMETRY_PATHS.map(file => file.replaceAll('.', '\\.')).join('|')})$`);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function compactGeometry(source, relative) {
  const fields = FIELDS.get(relative);
  if (!fields) throw new Error(`${relative}: no declared geometry compaction`);
  const value = JSON.parse(source);
  for (const field of fields) {
    if (!value[field] || typeof value[field] !== 'object') {
      throw new Error(`${relative}: geometry value ${field} is missing or scalar`);
    }
  }

  // Quoted strings are matched whole, so quotes and braces inside a value
  // cannot look like JSON structure. Keys are considered only at depth one.
  const tokens = /"(?:[^"\\]|\\.)*"|[\[\]{}]/g;
  const whitespace = /"(?:[^"\\]|\\.)*"|[ \t\r\n]+/g;
  const seen = new Set();
  let depth = 0;
  let field = null;
  let start = -1;
  let end = 0;
  let result = '';
  for (const match of source.matchAll(tokens)) {
    const token = match[0];
    if (token === '[' || token === '{') {
      if (depth === 1 && fields.includes(field)) {
        start = match.index;
      }
      depth++;
    } else if (token === ']' || token === '}') {
      depth--;
      if (depth === 1 && start >= 0) {
        const next = match.index + 1;
        result += source.slice(end, start) + source.slice(start, next)
          .replace(whitespace, part => part.startsWith('"') ? part : '');
        end = next;
        start = -1;
      }
    } else if (depth === 1 && /^[ \t\r\n]*:/.test(source.slice(match.index + token.length))) {
      field = JSON.parse(token);
      if (fields.includes(field)) {
        if (seen.has(field)) throw new Error(`${relative}: repeated geometry field ${field}`);
        seen.add(field);
      }
    }
  }
  if (seen.size !== fields.length) throw new Error(`${relative}: did not find every declared geometry span`);
  return result + source.slice(end);
}

export function verifyCompactedGeometry(sourceRoot, siteRoot, relative) {
  const source = utf8.decode(readFileSync(path.join(sourceRoot, relative)));
  const published = readFileSync(path.join(siteRoot, relative));
  if (!isDeepStrictEqual(JSON.parse(utf8.decode(published)), JSON.parse(source))) {
    return `${relative}: published geometry changes a source JSON value`;
  }
  if (!published.equals(Buffer.from(compactGeometry(source, relative)))) {
    return `${relative}: published bytes differ outside the prescribed geometry whitespace change`;
  }
  return null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/compact_published_geometry.mjs SITE');
  const site = realpathSync(process.argv[2]);
  const root = realpathSync(ROOT);
  if (site === root || site.startsWith(root + path.sep)) {
    throw new Error('Geometry compaction requires a separate published mirror');
  }
  const outputs = COMPACT_GEOMETRY_PATHS.map(relative => {
    const target = path.join(site, relative);
    const stat = lstatSync(target);
    if (!stat.isFile() || stat.nlink !== 1 || target !== realpathSync(target)) {
      throw new Error(`${relative}: expected a private regular file in the mirror`);
    }
    const bytes = readFileSync(path.join(root, relative));
    if (!readFileSync(target).equals(bytes)) throw new Error(`${relative}: canonical copy differs before compaction`);
    const source = utf8.decode(bytes);
    return { relative, target, source, compact: compactGeometry(source, relative) };
  });
  for (const { relative, target, source, compact } of outputs) {
    writeFileSync(target, compact);
    console.log(`${relative}: ${Buffer.byteLength(source) - Buffer.byteLength(compact)} geometry whitespace bytes removed`);
  }
}
