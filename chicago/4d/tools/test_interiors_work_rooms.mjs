// T-4079: the rooms of work, each one sourced and built standalone.
// node --test tools/test_interiors_work_rooms.mjs   (from chicago/4d)
//
// For each room kind of the ticket (stable stalls, carriage floor, harness room, hay loft,
// warehouse hoist floor, factory floor under its line shafting, smithy, boiler room) the first
// few 1871 buildings whose plan holds one are built the way the door builds an interior on its
// own (door.mjs prepareEntry: plan, walk, furnish, dress, models, mesh), with no page and no
// browser. Each must build, draw every piece it places from a model, and stay walkable: every
// room and flight reached before and after the furniture stands. The kind must cite sources the
// repo holds, and its signature pieces must stand in it in at least one of the builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateWorksPlan } from '../interiors/lib/works.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { prepareEntry } from '../interiors/lib/door.mjs';
import { furnishPlan } from '../interiors/lib/furnish.mjs';
import { dressPlan, holdDressing } from '../interiors/lib/dress.mjs';
import { bakeWalk, reach } from '../interiors/lib/walk.mjs';
import { STAND_M } from '../interiors/lib/roof.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const kits = {
  period: read('interiors/furniture/period-kit.json'),
  dressing: read('interiors/furniture/dressing-kit.json'),
  models: read('interiors/furniture/models.json'),
};
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

// the kind, the kits it is drawn in, and the pieces that make it that room
const KINDS = {
  stable_floor: { kits: ['stable'], signs: ['horse_stall', 'manger'] },
  carriage_floor: { kits: ['stable'], signs: ['carriage'] },
  tack_room: { kits: ['stable'], signs: ['saddle_rack', 'harness_pegs'] },
  hay_loft: { kits: ['stable'], signs: ['hay', 'hay_chute'] },
  hoist_floor: { kits: ['warehouse'], signs: ['hoist_crab', 'hoist_tackle'] },
  factory_floor: { kits: ['factory'], signs: ['line_shafting', 'lathe'] },
  forge_floor: { kits: ['stable'], signs: ['forge', 'anvil'] },
  boiler_room: { kits: ['factory'], signs: ['boiler', 'steam_engine'] },
};
const SAMPLES = 3;

/** The first few buildings, in the town's order, whose plan holds a room of this kind. */
function samplesOf(kind, kits_) {
  const out = [];
  for (const b of buildings) {
    if (!kits_.includes(b.kit)) continue;
    const t = template(b.kit), g = generateWorksPlan(b, formOf(t, b), library);
    if (g.ok && g.plan.rooms.some((r) => r.kind === kind)) out.push(b);
    if (out.length === SAMPLES) break;
  }
  return out;
}

for (const [kind, spec] of Object.entries(KINDS)) {
  test(`${kind}: sourced, and built standalone with its pieces and a way through`, () => {
    const k = library.kinds[kind];
    assert.ok(k, `the library has ${kind}`);
    assert.equal(k.grade, 'reconstructed');
    assert.ok(k.sources.length > 0, `${kind} cites a source`);
    for (const s of k.sources) assert.ok(sourceIds.has(s), `${kind} cites ${s}, which data/sources lacks`);
    assert.ok(k.note && k.note.length > 40, `${kind} says what its sources show`);

    const list = samplesOf(kind, spec.kits);
    assert.equal(list.length, SAMPLES, `${SAMPLES} buildings hold a ${kind}`);
    const seen = new Set();
    for (const b of list) {
      const t = template(b.kit);
      const res = prepareEntry({ building: b, template: t, library, kits });
      assert.ok(res.ok, `${b.id} builds: ${res.errors}`);
      assert.deepEqual(res.furniture.missing, [], `${b.id}: every piece has a model`);
      assert.ok(res.mesh, `${b.id} has a mesh`);
      const ri = res.plan.rooms.map((r, i) => (r.kind === kind ? i : -1)).filter((i) => i >= 0);
      const mine = res.furniture.instances.kind.filter((_, i) => ri.includes(res.furniture.instances.room[i]));
      assert.ok(mine.length > 0, `${b.id}: the ${kind} is furnished`);
      for (const p of mine) seen.add(p);

      // walkable with nothing in it, and still with everything in it
      const form = formOf(t, b), plan = res.plan;
      const bake = bakeWalk(plan, { template: form });
      const f = furnishPlan(plan, { library, kit: kits.period, template: form, bake });
      const d = dressPlan(f.plan, { kit: kits.dressing, library, template: form, bake });
      for (const [when, rc] of [['bare', reach(bake)], ['furnished', reach(holdDressing(bake, d.plan))]]) {
        for (const r of plan.rooms) assert.ok(rc.rooms.has(r.id), `${b.id} (${when}): ${r.id} (${r.kind}) is reached`);
        for (const s of plan.stairs) assert.ok(rc.flights.has(s.id), `${b.id} (${when}): flight ${s.id} is reached`);
      }
    }
    for (const p of spec.signs) assert.ok(seen.has(p), `a ${kind} has its ${p} (saw ${[...seen].join(', ')})`);
  });
}

test('every hay loft of the town is stood up in under its ridge and climbed to', () => {
  let lofts = 0;
  for (const b of buildings.filter((x) => x.kit === 'stable')) {
    const g = generateWorksPlan(b, formOf(template('stable'), b), library);
    if (!g.ok) continue;
    for (const r of g.plan.rooms.filter((x) => x.kind === 'hay_loft')) {
      lofts++;
      const L = g.plan.levels[r.level];
      assert.ok(L.roof && r.level === g.plan.levels.length - 1, `${b.id}: the loft is the roof level`);
      assert.ok(L.height_m >= STAND_M, `${b.id}: ${L.height_m} m under the ridge`);
      assert.ok(g.plan.stairs.some((s) => s.to.room === r.id), `${b.id}: a flight climbs to the loft`);
    }
  }
  console.log(`  hay lofts: ${lofts}`);
  assert.ok(lofts > 100);
});
