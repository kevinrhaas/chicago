// T-4098: 1871's interiors opened district by district. Interiors are on in 1871 by default
// (Kevin 2026-12-11); this is each district's census of enterable buildings and planner failures,
// in the order the ticket opens them: central business, river industry, north, south, west,
// the mixed neighbourhoods and the outer settlement (data/context/1871.json `district`).
//
//   node --test tools/test_interiors_districts.mjs          every central-business and river-industry
//                                                           building, every 8th elsewhere (the gate)
//   CENSUS_ALL=1 node --test tools/test_interiors_districts.mjs   every building of every district (~3 min)
//
// A building is enterable when its kit has a planner (door.mjs enterable); every enterable building
// must plan, as the page plans it (the town's row and a Sanborn sheet's storeys carried).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planFor, enterable } from '../interiors/lib/door.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const templates = new Map(kit.templates.map((t) => [t.id, t]));
const ORDER = ['central_business', 'river_industry', 'north_residential', 'south_residential', 'west_residential',
  'mixed_neighborhood', 'outer_settlement'];
const WHOLE = new Set(['central_business', 'river_industry']);
const ALL = process.env.CENSUS_ALL === '1';
const record = (b) => ({ id: b.id, kit: b.kit, e: b.e ?? 0, n: b.n ?? 0, width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m,
  bearing_deg: b.bearing_deg, base_m: b.base_m, row: b.row, ...(b.sheet_storeys != null ? { sheet_storeys: b.sheet_storeys } : {}) });

test('every 1871 district: its buildings enterable and planned, none failing (T-4098)', () => {
  const by = new Map(ORDER.map((d) => [d, []]));
  for (const b of buildings) {
    assert.ok(by.has(b.district), `${b.id}: district ${b.district} is not one the interiors open`);
    by.get(b.district).push(b);
  }
  const lines = [];
  for (const [d, bs] of by) {
    assert.ok(bs.length > 0, `${d}: no buildings`);
    let enter = 0, planned = 0, tried = 0;
    const failed = [];
    bs.forEach((b, i) => {
      const t = templates.get(b.kit);
      if (!enterable(t)) return;
      enter++;
      if (!ALL && !WHOLE.has(d) && i % 8) return;
      tried++;
      const g = planFor(record(b), t, library);
      if (g.ok) planned++; else failed.push(`${b.id} (${b.kit}): ${g.errors?.[0]}`);
    });
    lines.push(`${d}: ${bs.length} buildings, ${enter} enterable; ${planned} of ${tried} planned${tried < enter ? ' (every 8th)' : ''}`);
    assert.equal(enter, bs.length, `${d}: ${bs.length - enter} buildings have no planner`);
    assert.deepEqual(failed.slice(0, 5), [], `${d}: ${failed.length} failed to plan`);
  }
  console.log(`# 1871 interiors by district:\n#   ${lines.join('\n#   ')}`);
});
