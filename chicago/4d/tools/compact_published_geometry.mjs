#!/usr/bin/env node
/** Strip only the JSON whitespace inside selected published geometry values. */
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FIELDS = new Map([
  ['data/yard/town_kept_ground.json', ['lots']],
]);
export const COMPACT_GEOMETRY_PATHS = [...FIELDS.keys()];
export const COMPACT_GEOMETRY_FILES = new RegExp(`^(?:${COMPACT_GEOMETRY_PATHS.map(file => file.replaceAll('.', '\\.')).join('|')})$`);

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
        if (seen.has(field)) throw new Error(`${relative}: repeated geometry field ${field}`);
        seen.add(field);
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
    }
  }
  if (seen.size !== fields.length) throw new Error(`${relative}: did not find every declared geometry span`);
  return result + source.slice(end);
}

export function verifyCompactedGeometry(sourceRoot, siteRoot, relative) {
  const source = readFileSync(path.join(sourceRoot, relative), 'utf8');
  const published = readFileSync(path.join(siteRoot, relative), 'utf8');
  if (!isDeepStrictEqual(JSON.parse(published), JSON.parse(source))) {
    return `${relative}: published geometry changes a source JSON value`;
  }
  if (published !== compactGeometry(source, relative)) {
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
    const source = readFileSync(path.join(root, relative), 'utf8');
    if (readFileSync(target, 'utf8') !== source) throw new Error(`${relative}: canonical copy differs before compaction`);
    return { relative, target, source, compact: compactGeometry(source, relative) };
  });
  for (const { relative, target, source, compact } of outputs) {
    writeFileSync(target, compact);
    console.log(`${relative}: ${Buffer.byteLength(source) - Buffer.byteLength(compact)} geometry whitespace bytes removed`);
  }
}
