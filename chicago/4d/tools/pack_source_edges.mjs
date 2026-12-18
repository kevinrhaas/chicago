/** Publish source uses as positional rows. Optional locator text and scene
 * lists create several layouts, so keep the exact keys for each layout.
 * A missing property and an explicit null must remain distinct. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function packSourceEdges(doc) {
  if (!Array.isArray(doc.edges)) throw Error('Expected source edges');
  const headers = [], layouts = new Map();
  const rows = doc.edges.map(edge => {
    if (!doc.source?.source_id || edge.source_id !== doc.source.source_id) {
      throw Error('Source edge belongs to a different source');
    }
    const keys = Object.keys(edge), signature = JSON.stringify(keys);
    if (!layouts.has(signature)) layouts.set(signature, headers.push(keys) - 1);
    const row = [layouts.get(signature)];
    for (const key of keys) if (key !== 'source_id') row.push(edge[key]);
    return row;
  });
  const packed = { headers, rows };
  return JSON.stringify(packed).length < JSON.stringify(doc.edges).length
    ? { ...doc, edges: packed } : doc;
}

// Only publish.sh runs this on the fresh mirror. Leave the catalogue and
// every authored or compiled file in the source tree untouched.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('../../../site/4d/data/sidecars/1835/sources/', import.meta.url);
  for (const file of readdirSync(dir)) {
    if (file === 'index.json' || !file.endsWith('.json')) continue;
    const path = new URL(file, dir);
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    const packed = packSourceEdges(doc);
    if (packed !== doc) writeFileSync(path, JSON.stringify(packed) + '\n');
  }
}
