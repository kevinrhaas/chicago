#!/usr/bin/env node
/**
 * T-4074: dress every room with textiles, wall pieces, small objects and wear
 * (interiors/lib/dress.mjs, the dressing kit interiors/furniture/dressing-kit.json).
 *
 * The ticket's acceptance: no bare room in the slice at the critic anchors; every object
 * carries a grade and passes the anachronism gate.
 *
 *   1. The kit: every room kind of every library (1812, 1835, 1871, 1904) has a family; every
 *      piece has a layer, a place, a grade, a basis that resolves in data/sources and is cited
 *      only inside its years, and a material the materials library holds or one it names as
 *      wanted; no piece shadows a furniture or Places catalog piece; nothing a year uses is on
 *      that year's anachronism list.
 *   2. The slice building (context1871_core_0108_006_n_r03), furnished and dressed: every room
 *      carries all four layers, the rooms every critic anchor sees among them; every fitting
 *      graded, its sources inside their years, past the gate; the routes walked again with the
 *      furniture and the dressing held off as walls are: every room and flight reached as
 *      before, nothing cut off.
 *   3. The same over every 1871 kit (a few buildings a kit), a sample of the 1835 town and the
 *      1812 settlement, and some 1904 houses and carriage houses: no bare room.
 *   4. The same plan is dressed the same way every time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { generateEarlyPlan } from '../interiors/lib/early.mjs';
import { generateMansionPlan } from '../interiors/lib/mansion.mjs';
import { generateCoachPlan } from '../interiors/lib/coach.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { GRADES, PORTALS } from '../interiors/lib/plan.mjs';
import { anachronisms } from '../interiors/lib/anachronism.mjs';
import { furnishPlan, holdFurniture, slotCells } from '../interiors/lib/furnish.mjs';
import { dressPlan, familyOf, holdDressing, LAYERS, PLACES, CURTAIN } from '../interiors/lib/dress.mjs';
import { instancesOf } from '../interiors/lib/models.mjs';
import { asPlaced, sightline } from '../interiors/lib/critic.mjs';
import { bakeWalk, reach } from '../interiors/lib/walk.mjs';
import { onSegment, strictlyInside } from '../interiors/lib/geometry.mjs';
import { wallFaceInset } from '../interiors/lib/assemble.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const YEARS = [1812, 1835, 1871, 1904];
const dk = read('interiors/furniture/dressing-kit.json');
const fk = read('interiors/furniture/period-kit.json');
const catalog = read('places/furniture/catalog.json');
const materials = read('interiors/materials/library.json');
const lib = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/library/rooms-${y}.json`)]));
const banned = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/anachronisms/${y}.json`)]));
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const pieces = new Map(dk.pieces.map((p) => [p.id, p]));
const SLICE = 'context1871_core_0108_006_n_r03';
const anchors = read('interiors/critic/anchors-1871.json');

const kit1871 = read('data/context/1871/kit.json');
const context = read('data/context/1871.json');
// T-4075: the slice as the town places it (its street restyles it to a five-storey commercial_5:
// critic.mjs asPlaced), as the page and the critic plan it.
const buildings = (context.buildings ?? context).map((b) => (b.id === 'context1871_core_0108_006_n_r03'
  ? asPlaced(b, read('data/context/1871/street_walls.json')) : b));
const template = (id) => kit1871.templates.find((t) => t.id === id);
function plan1871(b) {
  const t = template(b.kit);
  const g = shopPlans(t) ? generatePlan(b, t, lib[1871]) : housePlans(t) ? generateHousePlan(b, t, lib[1871])
    : worksPlans(t) ? generateWorksPlan(b, t, lib[1871]) : { ok: false };
  return g.ok ? { plan: g.plan, template: formOf(t, b) } : null;
}

function dress(plan, year, form = null) {
  const f = furnishPlan(plan, { library: lib[year], kit: fk, template: form });
  return dressPlan(f.plan, { kit: dk, library: lib[year], bake: f.bake });
}

/**
 * Everything the acceptance asks of one dressed plan, checked from the outside: the plan is
 * baked and walked again here, the furniture and the dressing held off by holdDressing, not by
 * dressPlan's own bookkeeping. Answers a list of faults.
 */
function faultsOf(plan, d, opts = {}) {
  const F = [], P = d.plan, year = plan.year;
  const tag = (s) => `${plan.building} ${s}`;
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const slots = new Map(P.slots.map((s) => [s.id, s]));
  // no bare room
  for (const r of plan.rooms) if (!P.fittings.some((f) => f.room === r.id)) F.push(tag(`room ${r.id} (${r.kind}) is bare`));
  // every object carries a grade, its sources resolve and speak for the year, and it passes the gate
  for (const f of P.fittings) {
    const p = pieces.get(f.piece);
    if (!p) { F.push(tag(`fitting ${f.id}: piece ${f.piece} is not the kit's`)); continue; }
    if (!GRADES.includes(f.grade)) F.push(tag(`fitting ${f.id}: grade ${f.grade}`));
    if (!LAYERS.includes(f.layer)) F.push(tag(`fitting ${f.id}: layer ${f.layer}`));
    for (const id of f.sources ?? []) if (!sourceIds.has(id)) F.push(tag(`fitting ${f.id}: source ${id} does not resolve`));
    const b = dk.bases[f.basis];
    if (!b) F.push(tag(`fitting ${f.id}: basis ${f.basis} is not the kit's`));
    else if (b.years && (year < b.years[0] || year > b.years[1])) F.push(tag(`fitting ${f.id}: cites ${f.basis} (${b.years.join('-')}) in ${year}`));
    if (year < p.years[0] || year > p.years[1]) F.push(tag(`fitting ${f.id}: ${p.id} is for ${p.years.join('-')}, not ${year}`));
    if (!byId.has(f.room)) F.push(tag(`fitting ${f.id}: room ${f.room} is not the plan's`));
    if (f.on && !slots.has(f.on) && !plan.portals.some((x) => x.id === f.on)) F.push(tag(`fitting ${f.id}: on ${f.on}, which is neither a slot nor a portal`));
    if (f.on && slots.has(f.on) && slots.get(f.on).room !== f.room) F.push(tag(`fitting ${f.id}: on a piece of another room`));
    if (['on', 'cover', 'front', 'beside'].includes(f.place) && !slots.has(f.on)) F.push(tag(`fitting ${f.id}: ${f.place} names no piece it goes with`));
    if (f.place === 'over' && p.layer === 'wear' && !slots.has(f.on)) F.push(tag(`fitting ${f.id}: ${p.id} over no piece`));
  }
  F.push(...anachronisms(P, banned[year]).map(tag));
  // what lies on the floor lies in its room; what stands on a piece lies over its top
  const bake = bakeWalk(plan, { template: opts.template ?? null });
  for (const f of P.fittings) {
    const r = byId.get(f.room);
    if (!r) continue;
    if (['under', 'front', 'door', 'path', 'free', 'beside', 'wall_floor'].includes(f.place)) {
      const L = bake.layers.find((x) => x.key === `${r.part ?? ''}#${r.level}`), k = bake.rooms.indexOf(r.id);
      const cells = slotCells(bake, f);
      if (!cells.length || cells.some((c) => L.room[c] !== k)) F.push(tag(`fitting ${f.id} lies outside its room`));
    }
    if (f.place === 'on' || f.place === 'cover') {
      const s = slots.get(f.on), a = s.facing_deg * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
      const dx = f.at[0] - s.at[0], dz = f.at[1] - s.at[1];
      if (Math.abs(dx * u[0] + dz * u[1]) > s.footprint[0] / 2 + 0.01 || Math.abs(dx * n[0] + dz * n[1]) > s.footprint[1] / 2 + 0.01) F.push(tag(`fitting ${f.id} is not over ${s.id}`));
      if (f.base_m > s.height_m + 1e-6) F.push(tag(`fitting ${f.id} floats over ${s.id}`));
    }
    if (f.place === 'wall' || f.place === 'over') {
      // hung on a wall of its room, across no opening
      const a = f.facing_deg * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
      const back = [f.at[0] - n[0] * (f.footprint[1] / 2 + 0.02), f.at[1] - n[1] * (f.footprint[1] / 2 + 0.02)];
      const ends = [[back[0] - u[0] * f.footprint[0] / 2, back[1] - u[1] * f.footprint[0] / 2], [back[0] + u[0] * f.footprint[0] / 2, back[1] + u[1] * f.footprint[0] / 2]];
      const edge = r.polygon.map((p, i) => [p, r.polygon[(i + 1) % r.polygon.length]]).find(([p, q]) => ends.every((e) => onSegment(e, p, q, 0.06)));
      if (!edge) { F.push(tag(`fitting ${f.id} hangs on no wall of ${r.id}`)); continue; }
      // T-4075: its back stands clear in front of the wall's drawn face (a party wall's is inset),
      // never inside the wall or in its plane, where the two flicker
      const off = (f.at[0] - edge[0][0]) * n[0] + (f.at[1] - edge[0][1]) * n[1] - f.footprint[1] / 2;
      const face = wallFaceInset(plan, r, r.polygon.indexOf(edge[0]));
      if (off < face + 0.002) F.push(tag(`fitting ${f.id} (${f.piece}) sits ${((face - off) * 1000).toFixed(1)} mm into its wall's face`));
      for (const pt of plan.portals) {
        if (pt.kind === 'blind' || !pt.rooms.includes(r.id) || !(onSegment(pt.edge[0], ...edge, 0.02) && onSegment(pt.edge[1], ...edge, 0.02))) continue;
        const t = (p) => (p[0] - edge[0][0]) * u[0] + (p[1] - edge[0][1]) * u[1];
        const [o0, o1] = [t(pt.edge[0]), t(pt.edge[1])].sort((x, y) => x - y), [f0, f1] = ends.map(t).sort((x, y) => x - y);
        if (f0 < o1 && f1 > o0) F.push(tag(`fitting ${f.id} hangs across ${pt.kind} ${pt.id}`));
      }
      if (!strictlyInside(f.at, r.polygon, 1e-4)) F.push(tag(`fitting ${f.id} hangs outside ${r.id}`));
    }
  }
  // the routes, walked again with the furniture and the dressing held off
  const before = reach(bake), was = reach(holdFurniture(bake, P)), held = holdDressing(bake, P), after = reach(held);
  for (const id of before.rooms) if (!after.rooms.has(id)) F.push(tag(`room ${id} is no longer reached from the street`));
  for (const id of before.flights) if (!after.flights.has(id)) F.push(tag(`flight ${id} is no longer climbed`));
  let cut = 0;
  held.layers.forEach((L) => {
    const w = was.seen.get(L.key), is = after.seen.get(L.key);
    for (let c = 0; c < L.kind.length; c++) if (w[c] && L.kind[c] === 1 && !is[c]) cut++;
  });
  if (cut) F.push(tag(`${cut} walkable cells cut off by the dressing`));
  // no standing thing on a flight, in a door, on furniture or on another
  const flightCells = new Map(bake.layers.map((L) => [L.key, new Set()]));
  for (const fl of bake.flights) for (const c of fl.cells) { flightCells.get(fl.from).add(c); flightCells.get(fl.to).add(c); }
  const taken = new Map(bake.layers.map((L) => [L.key, new Map()]));
  for (const s of P.slots) {
    if (!s.blocks) continue;
    const r = byId.get(s.room), key = `${r.part ?? ''}#${r.level}`;
    for (const c of slotCells(bake, s)) taken.get(key).set(c, s.id);
  }
  for (const f of P.fittings) {
    if (!f.blocks) continue;
    const r = byId.get(f.room), key = `${r.part ?? ''}#${r.level}`;
    for (const c of slotCells(bake, f)) {
      if (flightCells.get(key).has(c)) { F.push(tag(`fitting ${f.id} stands on a flight`)); break; }
      const other = taken.get(key).get(c);
      if (other) { F.push(tag(`fitting ${f.id} stands on ${other}`)); break; }
      taken.get(key).set(c, f.id);
    }
    for (const p of plan.portals) {
      if (!PORTALS[p.kind]?.walk || !p.rooms.includes(f.room)) continue;
      const [a, b] = p.edge, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = f.at[0] - mid[0], dz = f.at[1] - mid[1], ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      const along = Math.abs(dx * ux + dz * uz), across = Math.abs(dx * uz - dz * ux);
      if (along < len / 2 && across < 0.6) F.push(tag(`fitting ${f.id} stands in door ${p.id}`));
    }
  }
  return F;
}

test('the kit: every room kind has a family, every piece a layer, a place, a grade, a basis and a material', () => {
  const catalogIds = new Set([...catalog.pieces.map((p) => p.id), ...fk.pieces.map((p) => p.id)]);
  const live = new Set(materials.materials.filter((m) => m.status === 'live').map((m) => m.id));
  assert.equal(dk.dresses, 'interiors/furniture/period-kit.json');
  for (const p of dk.pieces) {
    assert.ok(!catalogIds.has(p.id), `piece ${p.id} shadows a furniture or Places catalog piece`);
    assert.ok(LAYERS.includes(p.layer), `piece ${p.id}: layer ${p.layer}`);
    assert.ok(PLACES.includes(p.place), `piece ${p.id}: place ${p.place}`);
    assert.ok(Array.isArray(p.footprint) && p.footprint.length === 2 && p.footprint.every((x) => x > 0), `piece ${p.id}: footprint`);
    assert.ok(p.height >= 0 && p.height < 2, `piece ${p.id}: height ${p.height}`);
    assert.ok(GRADES.includes(p.grade), `piece ${p.id}: grade ${p.grade}`);
    assert.ok(dk.bases[p.basis], `piece ${p.id}: basis ${p.basis}`);
    assert.ok(p.tags.length >= 1, `piece ${p.id}: no tags`);
    assert.ok(Array.isArray(p.years) && p.years[0] <= p.years[1], `piece ${p.id}: years`);
    assert.ok(p.material || p.wants?.length, `piece ${p.id}: names no material`);
    if (p.material) assert.ok(live.has(p.material), `piece ${p.id}: material ${p.material} is not live in the materials library`);
    for (const m of p.also ?? []) assert.ok(live.has(m), `piece ${p.id}: also ${m}, which is not live in the materials library`);  // T-4115
    for (const w of p.wants ?? []) assert.ok(dk.materials_wanted[w], `piece ${p.id}: wants ${w}, which materials_wanted does not name`);
    for (const w of p.wants ?? []) assert.ok(!live.has(w), `piece ${p.id}: wants ${w}, which the library already holds`);
    if (['on', 'cover', 'front', 'beside'].includes(p.place)) assert.ok(p.hosts?.length, `piece ${p.id}: ${p.place} needs hosts`);
  }
  for (const [id, b] of Object.entries(dk.bases)) {
    for (const s of b.sources) assert.ok(sourceIds.has(s), `basis ${id}: ${s} does not resolve in data/sources`);
    assert.ok(b.text.length > 40, `basis ${id}: say what it rests on`);
    assert.ok(id === 'reconstructed' ? !b.sources.length : b.sources.length && b.years, `basis ${id}`);
  }
  for (const [layer, ids] of Object.entries(dk.fallback)) {
    assert.ok(LAYERS.includes(layer), `fallback ${layer}`);
    for (const id of ids) assert.equal(pieces.get(id)?.layer, layer, `fallback ${layer}: ${id}`);
  }
  // every kind of every library has a family whose pieces are the kit's and on no list of a year that uses them
  const used = new Set(Object.values(dk.fallback).flat());
  for (const y of YEARS) {
    const list = new Map(banned[y].items.flatMap((it) => it.tags.map((t) => [t, it])));
    for (const kind of Object.keys(lib[y].kinds)) {
      const fam = familyOf(dk, y, kind);
      assert.ok(fam?.entries.length, `${y} ${kind}: no dressing family`);
      for (const e of fam.entries) {
        const p = pieces.get(e.piece);
        assert.ok(p, `${y} ${kind} (${fam.name}): piece ${e.piece}`);
        used.add(p.id);
        if (y < p.years[0] || y > p.years[1] || (e.years && (y < e.years[0] || y > e.years[1]))) continue;
        for (const t of p.tags) assert.ok(!list.has(t), `${y} ${kind}: ${p.id} carries "${t}", on the ${y} list`);
      }
    }
  }
  // a trade's dressing (T-4083) dresses a shop's rooms by the business that keeps them
  const byTrade = new Set();
  for (const y of YEARS) {
    const tf = path.join(ROOT, `interiors/library/trades-${y}.json`);
    if (!fs.existsSync(tf)) continue;
    const t = JSON.parse(fs.readFileSync(tf, 'utf8'));
    for (const r of [...Object.values(t.trades).flatMap((x) => Object.values(x.rooms)), ...Object.values(t.above).flatMap((a) => [a.first, a.rest]).filter(Boolean)]) {
      if (!r.dressing) continue;
      assert.ok(dk.families[r.dressing], `${y} trades: no dressing family ${r.dressing}`);
      byTrade.add(r.dressing);
      for (const e of dk.families[r.dressing]) { assert.ok(pieces.get(e.piece), `${r.dressing}: piece ${e.piece}`); used.add(e.piece); }
    }
  }
  assert.deepEqual(dk.pieces.filter((p) => !used.has(p.id)).map((p) => p.id), [], 'pieces no room uses');
  assert.deepEqual(Object.keys(dk.families).filter((f) => !byTrade.has(f) && !Object.values(dk.kinds).includes(f) && !Object.values(dk.by_year).some((m) => Object.values(m).includes(f))), [], 'families no kind uses');
});

test('the slice: every room dressed in all four layers, the rooms the critic anchors see among them', () => {
  const b = buildings.find((x) => x.id === SLICE);
  const { plan, template: form } = plan1871(b);
  const d = dress(plan, 1871, form);
  assert.deepEqual(faultsOf(plan, d, { template: form }), []);
  assert.deepEqual(d.report.bare, []);
  assert.deepEqual(d.report.unmapped, []);
  assert.equal(d.report.full, plan.rooms.length, 'every room of the slice carries textiles, wall pieces, small objects and wear');
  const seen = new Set(anchors.anchors.flatMap((a) => sightline(plan, a.room, a.at, a.yaw_deg).rooms));
  assert.ok(seen.size >= 5, `the anchors see ${seen.size} rooms`);
  for (const id of seen) {
    const layers = new Set(d.plan.fittings.filter((f) => f.room === id).map((f) => f.layer));
    assert.deepEqual(LAYERS.filter((l) => !layers.has(l)), [], `room ${id}, seen from an anchor, lacks a layer`);
  }
  // the sales room: goods on its shelves, a mat at the street door, its boards worn
  const sales = d.plan.fittings.filter((f) => f.room === 'g_sales');
  assert.ok(sales.some((f) => f.piece === 'shelf_goods' && d.plan.slots.find((s) => s.id === f.on)?.piece === 'wall_shelves'), 'goods on the sales room shelves');
  assert.ok(sales.some((f) => f.piece === 'coir_mat'), 'a mat inside the street door');
  assert.ok(sales.some((f) => f.piece === 'path_wear'), 'its boards worn from the door');
  // T-4075: the shelves stocked at more than one height, each thing standing on one of the
  // shelving's own boards (models.mjs instancesOf), not between them
  const onShelves = sales.filter((f) => d.plan.slots.find((s) => s.id === f.on)?.piece === 'wall_shelves');
  assert.ok(onShelves.length >= 10, `${onShelves.length} things on the sales room's shelves`);
  assert.ok(new Set(onShelves.map((f) => f.base_m)).size >= 2, 'stocked at more than one height');
  const mk = read('interiors/furniture/models.json'), inst = instancesOf(d.plan, mk), ws = mk.models.wall_shelves;
  for (const fi of onShelves) {
    const k = d.plan.slots.length + d.plan.fittings.indexOf(fi), y = inst.instances.matrix[k * 16 + 13] - fi.floor_m;
    const host = d.plan.slots.find((s) => s.id === fi.on), sy = host.height_m / ws.size[1], n = ws.params.shelves, foot = ws.params.foot ?? 0.08;
    const tops = Array.from({ length: n }, (_, j) => (foot + j * (ws.size[1] - foot - 0.03) / (n - 1) + 0.022) * sy);
    assert.ok(tops.some((t) => Math.abs(t - y) < 1e-4), `${fi.id} stands at ${y.toFixed(3)} m, on no board`);
    assert.ok(y <= fi.base_m + 0.05, `${fi.id} raised over the height asked`);
  }
  // furniture, lamps and the walk are the furnished plan's: dressing adds only fittings
  const f = furnishPlan(plan, { library: lib[1871], kit: fk, template: form });
  assert.equal(JSON.stringify(d.plan.slots), JSON.stringify(f.plan.slots));
  assert.equal(JSON.stringify(d.plan.lamps), JSON.stringify(f.plan.lamps));
});

test('the same plan is dressed the same way every time', () => {
  const { plan, template: form } = plan1871(buildings.find((x) => x.id === SLICE));
  assert.equal(JSON.stringify(dress(plan, 1871, form).plan.fittings), JSON.stringify(dress(plan, 1871, form).plan.fittings));
});

// T-4632 (the walkthrough audit, 2026-12-24: "a window blind floats clear of the wall"): the kit's
// curtain was one closed sheet across the whole window, under the window's own blind.
test('a window\'s curtains are drawn back: a panel each side of the opening, none across its glass (T-4632)', () => {
  let panels = 0, windows = 0;
  for (const t of kit1871.templates) {
    const g = plan1871(buildings.find((b) => b.kit === t.id && plan1871(b)) ?? {});
    if (!g) continue;
    const d = dress(g.plan, 1871, g.template);
    for (const f of d.plan.fittings.filter((x) => x.piece === 'curtains')) {
      const p = d.plan.portals.find((x) => x.id === f.on), r = d.plan.rooms.find((x) => x.id === f.room);
      assert.equal(p?.kind, 'window', `${f.id} hangs at a window`);
      const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const s = (f.at[0] - a[0]) * u[0] + (f.at[1] - a[1]) * u[1], lo = s - f.footprint[0] / 2, hi = s + f.footprint[0] / 2;
      // over the opening by its lap at most, at one side or the other, and no wider than a panel
      const over = Math.max(0, Math.min(hi, len) - Math.max(lo, 0));
      assert.ok(over <= CURTAIN.lap_m + 2e-3, `${g.plan.building} ${f.id}: ${over.toFixed(3)} m of it across the opening`);
      assert.ok(f.footprint[0] <= CURTAIN.beside_m + CURTAIN.lap_m + 2e-3 && f.footprint[0] >= CURTAIN.least_m - 2e-3, `${f.id} is ${f.footprint[0]} m wide`);
      assert.ok(f.base_m >= (p.sill_m ?? 0), `${f.id} hangs from over the stool`);
      // inside its room's wall, clear of the wall's ends
      const off = (f.at[0] - a[0]) * -u[1] + (f.at[1] - a[1]) * u[0];
      assert.ok(Math.abs(Math.abs(off) - CURTAIN.out_m) < 2e-3, `${f.id} hangs ${Math.abs(off).toFixed(3)} m off its wall`);
      assert.ok(strictlyInside(f.at, r.polygon), `${f.id} hangs inside ${r.id}`);
      panels++;
    }
    windows += new Set(d.plan.fittings.filter((x) => x.piece === 'curtains').map((x) => `${x.room}:${x.on}`)).size;
  }
  assert.ok(panels >= 20 && windows >= 10, `${panels} panels at ${windows} windows`);
  assert.ok(panels <= 2 * windows, 'two panels a window at most');
});

const tally = { plans: 0, rooms: 0, fittings: 0, full: 0, three: 0 };
function count(plan, d) {
  tally.plans++; tally.rooms += plan.rooms.length; tally.fittings += d.plan.fittings.length; tally.full += d.report.full;
  for (const r of plan.rooms) if (new Set(d.plan.fittings.filter((f) => f.room === r.id).map((f) => f.layer)).size >= 3) tally.three++;
}

const PER_KIT = 2;
test(`every 1871 kit, ${PER_KIT} a kit: no bare room, every object graded and past the gate, every route walked as before`, () => {
  const F = [];
  let n = 0;
  for (const t of kit1871.templates) {
    const all = buildings.filter((b) => b.kit === t.id);
    const step = Math.max(1, Math.floor(all.length / (PER_KIT * 2)));
    for (let i = 0, got = 0; i < all.length && got < PER_KIT; i += step) {
      const g = plan1871(all[i]);
      if (!g) continue;
      got++; n++;
      const d = dress(g.plan, 1871, g.template);
      F.push(...faultsOf(g.plan, d, { template: g.template }));
      count(g.plan, d);
    }
  }
  assert.ok(n >= 30, `${n} plans`);
  assert.deepEqual(F, []);
});

test('the 1835 town and the 1812 settlement, sampled: no bare room, every object graded and past the gate', () => {
  const F = [];
  for (const [y, every] of [[1835, 12], [1812, 1]]) {
    const ex = read(`interiors/exteriors/${y}.json`);
    let n = 0;
    for (let i = 0; i < ex.buildings.length; i += every) {
      const r = generateEarlyPlan(ex.buildings[i], lib[y], { year: y, sourceIds });
      if (!r.ok) continue;
      n++;
      const d = dress(r.plan, y);
      F.push(...faultsOf(r.plan, d));
      count(r.plan, d);
    }
    assert.ok(n >= 30, `${y}: ${n} plans`);
  }
  assert.deepEqual(F, []);
});

test('1904, sampled: houses and carriage houses dressed, every object graded and past the gate', () => {
  const shells = read('interiors/shells/1904.json');
  const inside = read('data/humans/inside_1904.json');
  const roster = new Map(read('data/humans/prairie_1904.json').people.map((p) => [p.person, p]));
  const census = (id) => [...inside.people, ...inside.care].filter((p) => p.home === id).map((p) => ({
    person: p.person, role: roster.get(p.person)?.role ?? null, age_1904: roster.get(p.person)?.age_1904 ?? p.age_1904, care_only: !!p.care_only }));
  const F = [];
  let n = 0;
  for (const h of shells.houses.filter((_, i) => i % 13 === 0)) {
    const r = generateMansionPlan(h, lib[1904], census(h.id), { sourceIds });
    if (!r.ok) continue;
    n++;
    const d = dress(r.plan, 1904);
    F.push(...faultsOf(r.plan, d));
    count(r.plan, d);
  }
  for (const o of shells.outbuildings.filter((_, i) => i % 13 === 0)) {
    const r = generateCoachPlan(o, lib[1904], { sourceIds });
    if (!r.ok) continue;
    n++;
    const d = dress(r.plan, 1904);
    F.push(...faultsOf(r.plan, d));
    count(r.plan, d);
  }
  assert.ok(n >= 8, `${n} plans`);
  assert.deepEqual(F, []);
  console.log(`# dressed ${tally.plans} plans, ${tally.rooms} rooms, ${tally.fittings} fittings; ${tally.full} rooms in all four layers, ${tally.three} in three or more`);
  // most rooms carry three layers or more; the bare minimum is the acceptance's, checked above
  assert.ok(tally.three >= tally.rooms * 0.95, `${tally.three} of ${tally.rooms} rooms in three layers or more`);
});

// T-4588: the 1904 round centre table is 0.75 m across in the 1 m slot every centre table shares
// (dressing-kit.json `tops`): it takes no cover (a square cloth hid the whole piece) and what is
// set on it stands inside its round top, not out over the slot's corners.
test('1904: a round centre table stays bare of a cover and holds its things within its own top', () => {
  const shells = read('interiors/shells/1904.json');
  let tables = 0, things = 0;
  for (const h of shells.houses.filter((_, i) => i % 2 === 0)) {
    const r = generateMansionPlan(h, lib[1904], [], { sourceIds });
    if (!r.ok) continue;
    const d = dress(r.plan, 1904);
    for (const s of d.plan.slots.filter((x) => x.piece === 'center_table')) {
      tables++;
      for (const f of d.plan.fittings.filter((x) => x.on === s.id && x.place !== 'under')) {
        assert.notEqual(f.piece, 'table_cover', `${h.id}: a cover on ${s.id}`);
        const reach = Math.hypot(f.at[0] - s.at[0], f.at[1] - s.at[1]) + Math.hypot(f.footprint[0], f.footprint[1]) / 2;
        assert.ok(reach <= 0.375 + 1e-6, `${h.id}: ${f.piece} reaches ${reach.toFixed(3)} m from the middle of ${s.id}`);
        things++;
      }
    }
  }
  assert.ok(tables >= 20 && things >= 20, `${tables} centre tables, ${things} things on them`);
});

test('the checks bite: a listed tag, a stain over nothing and a thing standing in a door are found', () => {
  const { plan, template: form } = plan1871(buildings.find((x) => x.id === SLICE));
  const d = dress(plan, 1871, form);
  const door = plan.portals.find((p) => p.kind === 'doorway' && p.rooms.includes('g_sales')) ?? plan.portals.find((p) => PORTALS[p.kind]?.walk && p.rooms.includes('g_sales'));
  const mid = [(door.edge[0][0] + door.edge[1][0]) / 2, (door.edge[0][1] + door.edge[1][1]) / 2];
  const bad = structuredClone(d);
  const f0 = bad.plan.fittings.find((f) => f.room === 'g_sales' && f.piece === 'spittoon');
  bad.plan.fittings.push({ ...f0, id: 'x_phone', tags: ['telephone'] });
  bad.plan.fittings.push({ ...f0, id: 'x_in_door', at: mid });
  bad.plan.fittings.push({ ...bad.plan.fittings.find((f) => f.piece === 'soot_stain'), id: 'x_soot', on: undefined });
  const F = faultsOf(plan, bad, { template: form }).join('\n');
  assert.match(F, /x_phone.*telephone/);
  assert.match(F, /x_in_door stands in door/);
  assert.match(F, /x_soot: soot_stain over no piece/);
});
