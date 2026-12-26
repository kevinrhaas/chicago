#!/usr/bin/env node
/**
 * T-4583: the 1904 landmarks a visitor can walk into, and their authored plans.
 *
 *   node tools/build_landmark_interiors_1904.mjs [--check]     (from chicago/4d)
 *
 * Writes interiors/landmarks/1904.json (the register) and one plan file a landmark. The
 * Prairie Avenue houses are planned from their shells (interiors/shells/1904.json) and are not
 * here; the Glessner House is authored (interiors/lib/glessner-1904.mjs).
 * --check writes nothing and fails where a written file differs from what this would write.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { glessnerPlan, GLESSNER_ROW } from '../interiors/lib/glessner-1904.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'interiors', 'landmarks');
const CHECK = process.argv.includes('--check');
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data', 'sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

const built = [{ row: GLESSNER_ROW, plan: glessnerPlan() }];
const register = {
  schema: 'interior-landmarks/1', year: 1904,
  note: 'The 1904 landmarks a visitor can walk into, as interiors/landmarks/1871.json: each its structure id, the side its plan fronts (S, N, E or W of its footprint), how far inside the exterior its rooms stand, the rectangle of its footprint they fill (box, [u0, v0, u1, v1] in its own metres), how far past its rooms the shell is cut round a visitor inside (cut_m, to the outer face of the exterior), and its plan (interiors/landmarks/<file>). The Prairie Avenue houses are planned from interiors/shells/1904.json instead. Written by tools/build_landmark_interiors_1904.mjs.',
  landmarks: built.map(({ row }) => row),
};
let bad = 0;
const files = [[path.join(OUT, '1904.json'), register]];
for (const { row, plan } of built) {
  const v = validatePlan(plan, { sourceIds });
  if (!v.ok) { bad++; console.error(`${row.id}: ${v.errors.length} faults\n  ${v.errors.join('\n  ')}`); }
  files.push([path.join(OUT, row.plan), plan]);
}
if (bad) process.exit(1);
for (const [f, doc] of files) {
  const text = `${JSON.stringify(doc, null, 1)}\n`;
  if (CHECK) {
    const was = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (was !== text) { console.error(`${path.relative(ROOT, f)} is not what the builder writes`); bad++; }
  } else fs.writeFileSync(f, text);
}
if (bad) process.exit(1);
for (const { row, plan } of built) console.log(`${row.id}: ${plan.rooms.length} rooms, ${plan.portals.length} portals, ${plan.stairs.length} flights, ${plan.seats.length} pieces placed, ${plan.lamps.length} lamps`);
