// T-4078: the room library v2, the rooms of a house. Each of the ticket's kinds (the entry and
// stair hall, the front and double parlour, the dining room, the kitchen and its ell, the
// bedrooms, the roof chambers, the servant's room, the water closet and the privy) is a recipe
// in rooms-1871.json with the records registered to cross-check it (`basis`; the room stays
// graded reconstructed: no page of them has been read), and each is rendered standalone: a
// room of that kind alone, with its door and a window, planned, furnished by its own groups,
// dressed, modelled and assembled into the meshes the page draws. Then the house placer: where
// the ell, the servant's room and the water closet stand in the 1871 houses, and that every
// house that has them is still walked from the street with its furniture in.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHousePlan, plans as housePlans, lampFor } from '../interiors/lib/house.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { validatePlan, SCHEMA } from '../interiors/lib/plan.mjs';
import { rect, area } from '../interiors/lib/geometry.mjs';
import { anachronisms } from '../interiors/lib/anachronism.mjs';
import { furnishPlan } from '../interiors/lib/furnish.mjs';
import { dressPlan, familyOf } from '../interiors/lib/dress.mjs';
import { instancesOf } from '../interiors/lib/models.mjs';
import { assembleInterior, finishesOf, TAG } from '../interiors/lib/assemble.mjs';
import { bakeWalk, reach } from '../interiors/lib/walk.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const library = read('interiors/library/rooms-1871.json');
const periodKit = read('interiors/furniture/period-kit.json');
const dressingKit = read('interiors/furniture/dressing-kit.json');
const modelKit = read('interiors/furniture/models.json');
const banned = read('interiors/anachronisms/1871.json');
const kit = read('data/context/1871/kit.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const T = new Map(kit.templates.map((t) => [t.id, t]));
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

/** The ticket's kinds, each with the size a standalone room of it is drawn at. */
export const HOUSE_ROOMS = {
  house_hall: [1.8, 5.0], parlor: [4.2, 5.0], dining_room: [3.8, 4.4], kitchen: [4.2, 3.8],
  kitchen_ell: [2.4, 3.6], chamber: [3.6, 4.0], garret: [3.4, 4.0], attic_chamber: [3.4, 4.0],
  servants_room: [2.4, 3.6], water_closet: [2.2, 3.0], privy: [1.2, 1.8],
};

/**
 * A plan of one room of a kind, alone: entered from a hall 1.6 m deep in front of it (a house's
 * rooms open off its hall, not off the street), a window in its back. The hall itself and the
 * yard privy are entered from outside.
 */
export function standalone(kind, material = 'brick') {
  const k = library.kinds[kind];
  const [w, d] = HOUSE_ROOMS[kind];
  const alone = kind === 'house_hall' || kind === 'privy';
  const D = alone ? d : d + 1.6, z0 = -D / 2, zr = alone ? z0 : z0 + 1.6;   // the footprint is centred
  const level = { index: 0, floor_m: 0, height_m: 3.0 };
  const at = (id, rk, poly) => ({ id, level: 0, kind: rk, polygon: poly, ceiling: { form: 'flat', height_m: 2.7 }, grade: 'reconstructed', sources: [] });
  const rooms = [at('r', kind, rect(-w / 2, zr, w / 2, D / 2))];
  if (!alone) rooms.push(at('h', 'house_hall', rect(-w / 2, z0, w / 2, zr)));
  const dw = Math.min(0.85, w - 0.4);
  const p = (id, pk, a, b, edge, extra = {}) => ({ id, kind: pk, rooms: [a, b], edge, sill_m: 0, head_m: 2.1, state: 'open', grade: 'reconstructed', sources: [], ...extra });
  const portals = [p('p0', 'street_door', alone ? 'r' : 'h', 'outside', [[-dw / 2, z0], [dw / 2, z0]])];
  if (!alone) portals.push(p('p2', 'doorway', 'h', 'r', [[w / 2 - 0.3 - dw, zr], [w / 2 - 0.3, zr]]));
  if (k.windows) portals.push(p('p1', 'window', 'r', 'outside', [[-0.4, D / 2], [0.4, D / 2]], { sill_m: 0.9, state: 'fixed' }));
  const lamps = rooms.flatMap((r) => {
    const recipe = lampFor(library.kinds[r.kind], material);
    return recipe ? [{ id: `${r.id}_lamp1`, room: r.id, kind: recipe.kind, at: [0, 1.8, r.id === 'r' ? (zr + D / 2) / 2 : (z0 + zr) / 2], tags: recipe.tags }] : [];
  });
  return {
    schema: SCHEMA, building: `standalone_${kind}`, year: 1871, kit: 'standalone', library: library.id,
    generator: 'standalone', seed: 0, attached: false, footprint: { width_m: w, depth_m: D, eave_m: 3.0 },
    grade: 'reconstructed', liberty: 'L-interiors-generated-4055', sources: [],
    levels: [level], rooms, portals, stairs: [], slots: [], lamps, fittings: [],
  };
}

test('each kind of a house is a recipe the generators read, with the records that cross-check it', () => {
  for (const kind of Object.keys(HOUSE_ROOMS)) {
    const k = library.kinds[kind];
    assert.ok(k, `the library has no ${kind}`);
    assert.equal(k.grade, 'reconstructed', `${kind}: no page of its records has been read`);
    assert.ok(k.basis?.sources?.length >= 1, `${kind}: names the records registered to cross-check it`);
    for (const s of k.basis.sources) assert.ok(sourceIds.has(s), `${kind}: ${s} resolves in data/sources`);
    assert.match(k.basis.text, /cross-check/, `${kind}: says what its records are to it`);
    for (const g of k.furnishing) assert.ok(periodKit.groups[g], `${kind}: group ${g} is in the period kit`);
    assert.ok(familyOf(dressingKit, 1871, kind), `${kind}: has a dressing family`);
    const [w, d] = HOUSE_ROOMS[kind];
    assert.ok(w >= k.min_width_m && w * d >= k.area_m2[0] && w * d <= k.area_m2[1], `${kind}: drawn standalone inside its own sizes`);
  }
  // the double parlour is the centre-hall plan's sliding doors (Clarke House booklet p. 6)
  assert.ok(library.kinds.parlor.basis.sources.includes('commission_chicago_landmarks_clarke_house'));
});

test('each kind rendered standalone: planned, furnished by its own groups, dressed, modelled and assembled', () => {
  const finishes = finishesOf(library);
  for (const kind of Object.keys(HOUSE_ROOMS)) {
    const plan = standalone(kind);
    const v = validatePlan(plan, { sourceIds });
    assert.ok(v.ok, `${kind}: ${v.errors.join('; ')}`);
    const f = furnishPlan(plan, { library, kit: periodKit });
    assert.deepEqual(f.report.missing, [], `${kind}: groups the kit lacks`);
    assert.ok(!f.report.fallback.includes('r'), `${kind}: took the fallback peg rail, none of its own groups fit`);
    const own = new Set(library.kinds[kind].furnishing);
    const mine = f.plan.slots.filter((s) => s.room === 'r');
    assert.ok(mine.length >= 1 && mine.every((s) => own.has(s.group)), `${kind}: furnished by its own groups`);
    // its first group is the piece that says what the room is (a bed, a stove, a water closet)
    assert.ok(mine.some((s) => s.group === library.kinds[kind].furnishing[0]), `${kind}: has its ${library.kinds[kind].furnishing[0]}`);
    const dressed = dressPlan(f.plan, { kit: dressingKit, library, bake: f.bake });
    assert.deepEqual(dressed.report.unmapped, [], `${kind}: no dressing family`);
    assert.ok(dressed.plan.fittings.length >= 1, `${kind}: dressed`);
    assert.deepEqual(anachronisms(dressed.plan, banned), [], `${kind}: anachronism`);
    const inst = instancesOf(dressed.plan, modelKit);
    assert.deepEqual(inst.missing, [], `${kind}: pieces with no 1871 model`);
    const mesh = assembleInterior({ plan: dressed.plan, finishes, debug: true });
    const tagged = new Set();
    for (const c of mesh.classes) for (const t of c.tags ?? []) tagged.add(t);
    assert.ok(mesh.stats.triangles > 0 && mesh.stats.drawCalls >= 1, `${kind}: assembled (${mesh.stats.triangles} triangles)`);
    for (const t of [TAG.floor, TAG.wall, TAG.ceiling]) assert.ok(tagged.has(t), `${kind}: draws its ${Object.keys(TAG).find((x) => TAG[x] === t)}`);
    // walked in from the street with its furniture in
    assert.ok(reach(bakeWalk(dressed.plan)).rooms.has('r'), `${kind}: walked into from the street`);
  }
});

test('a narrow servant’s room keeps its bed lengthwise against the wall and the aisle open', () => {
  const { plan } = furnishPlan(standalone('servants_room'), { library, kit: periodKit });
  const bed = plan.slots.find((s) => s.room === 'r' && s.piece === 'iron_bedstead');
  assert.ok(bed);
  assert.equal(bed.facing_deg % 180, 90, 'the long dimension runs down the room');
  assert.ok(Math.abs(bed.at[0]) + bed.footprint[0] / 2 < HOUSE_ROOMS.servants_room[0] / 2, 'the side clears the wall');
  assert.ok(reach(bakeWalk(plan)).rooms.has('r'));
});

// every eighth house of the town, as test_interiors_early.mjs samples them
const sample = [];
{
  let i = 0;
  for (const b of buildings) {
    const t = T.get(b.kit ?? b.template);
    if (!t || !housePlans(t) || i++ % 8) continue;
    sample.push({ b, t: formOf(t, b), r: generateHousePlan(b, t, library) });
  }
}

test('the house placer: a kitchen ell off the back range, and over it a servant\'s room or a water closet', () => {
  const count = { houses: 0, ell: 0, servants_room: 0, water_closet: 0 };
  for (const { b, t, r } of sample) {
    assert.ok(r.ok, `${b.id}: ${r.errors?.join('; ')}`);
    count.houses++;
    const p = r.plan, byId = new Map(p.rooms.map((x) => [x.id, x]));
    const ell = byId.get('g_ell');
    for (const x of p.rooms) {
      if (['kitchen_ell', 'servants_room', 'water_closet'].includes(x.kind)) count[x.kind === 'kitchen_ell' ? 'ell' : x.kind]++;
      if (x.kind === 'privy') assert.fail(`${b.id}: a privy in the house; the yard keeps it`);
    }
    if (!ell) { assert.ok(!byId.has('f1_ell'), `${b.id}: a room over an ell that is not there`); continue; }
    assert.equal(ell.kind, 'kitchen_ell');
    // it stands in the back range, beside the kitchen, one bay wide, through a door from it
    const kit = byId.get('g_back');
    assert.equal(kit.kind, 'kitchen');
    const zs = (poly) => poly.map(([, z]) => z);
    assert.deepEqual([Math.min(...zs(ell.polygon)), Math.max(...zs(ell.polygon))], [Math.min(...zs(kit.polygon)), Math.max(...zs(kit.polygon))], `${b.id}: the ell is the back range`);
    assert.ok(p.portals.some((q) => q.kind === 'doorway' && q.rooms.includes('g_ell') && q.rooms.includes('g_back')), `${b.id}: a door from the kitchen`);
    assert.ok(p.portals.some((q) => q.rooms[0] === 'g_back' && q.rooms[1] === 'outside' && q.kind === 'street_door'), `${b.id}: the back door stays the kitchen's`);
    const up = byId.get('f1_ell');
    if (up) {
      assert.equal(up.kind, ['brick', 'stone'].includes(t.material) ? 'water_closet' : 'servants_room', `${b.id}: ${up.kind} in a ${t.material} house`);
      assert.deepEqual(up.polygon.map(([x]) => x).sort(), ell.polygon.map(([x]) => x).sort(), `${b.id}: over the ell`);
      // the chamber over the kitchen keeps a door that is not through the room over the ell
      assert.ok(p.portals.some((q) => ['doorway', 'sliding_doors'].includes(q.kind) && q.rooms.includes('f1_back') && !q.rooms.includes('f1_ell')), `${b.id}: the back chamber is reached only through the ${up.kind}`);
    }
    assert.deepEqual(anachronisms(p, banned), [], `${b.id}: anachronism`);
  }
  // every kind the placer places is placed somewhere, and the ell in a good share of houses
  assert.ok(count.ell > count.houses * 0.25 && count.ell < count.houses * 0.6, `${count.ell} ells in ${count.houses} houses`);
  assert.ok(count.servants_room > 500 && count.water_closet > 50, JSON.stringify(count));
});

test('the houses with an ell, sampled, furnished in their new rooms and walked as before', () => {
  // T-4422 added context1871_sanborn_s9_t0622 (a 7.2 m frame house) to the sample: its garret flight
  // stands beside the stair well in a 2.4 m hall and cuts the back rooms upstairs off (lib/roof.mjs
  // finds no place that keeps the passage, the T-4183 fallback), a leftover listed in the ticket
  const LEFT = new Set(['context1871_sanborn_s9_t0622']);
  const ells = sample.filter(({ b, r }) => !LEFT.has(b.id) && r.plan.rooms.some((x) => x.id === 'f1_ell')).filter((_, i) => i % 20 === 0);
  assert.ok(ells.length >= 10);
  for (const { b, t, r } of ells) {
    const f = furnishPlan(r.plan, { library, kit: periodKit, template: t });
    for (const id of ['g_ell', 'f1_ell']) {
      assert.ok(!f.report.unfurnished.includes(id), `${b.id}: ${id} unfurnished`);
      assert.ok(f.plan.slots.some((s) => s.room === id), `${b.id}: ${id} holds nothing`);
    }
    const before = reach(bakeWalk(r.plan, { template: t }));
    const after = reach(f.bake);
    assert.ok(before.rooms.has('g_ell') && before.rooms.has('f1_ell'), `${b.id}: the ell and the room over it are walked into`);
    assert.deepEqual([...before.rooms].filter((x) => !after.rooms.has(x)), [], `${b.id}: rooms cut off by the furniture`);
    for (const x of r.plan.rooms) assert.ok(area(x.polygon) >= 1.2);
  }
});
