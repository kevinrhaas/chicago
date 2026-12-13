#!/usr/bin/env node
/**
 * The census of people indoors (T-4094): for a sample of every 1871 kit's buildings, who the
 * plan's rooms hold (interiors/lib/occupants.mjs castOf), the stands placed for them on the
 * dressed plan's held walk (placesOf, as door.mjs prepareEntry places them on the entry job), the
 * placements that failed, and every stand that comes nearer a wall, a standing piece, a flight or
 * another person than a body's width (standProblems): the ticket's "nobody stands in a wall or
 * furniture". And who is in, abed and out at a few hours of a working day and of the Sunday.
 *
 *   node tools/census_interior_people.mjs            every kit, two buildings each
 *   node tools/census_interior_people.mjs 1          one each
 *   node tools/census_interior_people.mjs <id> ...   those buildings
 *
 * Writes nothing. tools/test_interiors_people.mjs runs it and holds the numbers.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (rel) => new URL(`../${rel}`, import.meta.url);
const read = (rel) => JSON.parse(fs.readFileSync(at(rel), 'utf8'));
const D = await import('../interiors/lib/door.mjs');
const { furnishPlan } = await import('../interiors/lib/furnish.mjs');
const { dressPlan, holdDressing } = await import('../interiors/lib/dress.mjs');
const { formOf } = await import('../interiors/lib/exterior.mjs');
const { bakeWalk } = await import('../interiors/lib/walk.mjs');
const O = await import('../interiors/lib/occupants.mjs');

export const kit = read('data/context/1871/kit.json');
export const library = read('interiors/library/rooms-1871.json');
export const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
  models: read('interiors/furniture/models.json') };
export const inside = read('data/humans/inside_1871.json');
const context = read('data/context/1871.json');
export const buildings = context.buildings ?? context;

/** The hours the census reads: a Tuesday's morning, evening and small hours, the Sunday's dinner and afternoon. */
export const HOURS = Object.freeze({
  tue_1030: ['1871-10-03', 10.5], tue_1900: ['1871-10-03', 19], tue_0300: ['1871-10-03', 3],
  sun_1300: ['1871-10-08', 13], sun_1600: ['1871-10-08', 16],
});

/** `n` buildings of each enterable kit, spread through the town (every 97th of the kit's). */
export function sampleOf(n = 2) {
  const out = [];
  for (const t of kit.templates) {
    if (!D.enterable(t)) continue;
    out.push(...buildings.filter((b) => b.kit === t.id).filter((b, i) => i % 97 === 0).slice(0, n));
  }
  return out;
}

/** One building's census (occupants.mjs censusOf, against the dressed plan and the held walk), with its time. */
export function censusBuilding(b, hours = HOURS) {
  const t = kit.templates.find((x) => x.id === b.kit);
  const g = D.planFor(b, t, library);
  if (!g?.ok) return { building: b.id, kit: b.kit, error: (g?.errors ?? ['no plan']).join('; ') };
  const form = formOf(t, b);
  const bake = bakeWalk(g.plan, { template: form });
  const f = furnishPlan(g.plan, { library, kit: kits.period, template: form, bake });
  const d = dressPlan(f.plan, { kit: kits.dressing, library, template: form, bake });
  const held = holdDressing(bake, d.plan);
  const t0 = Date.now();
  const people = O.placesOf(d.plan, held);
  const ms = Date.now() - t0;
  return { kit: b.kit, ms, bytes: JSON.stringify(people).length, ...O.censusOf(d.plan, held, people, inside.routines, hours) };
}

/** The census of a list of buildings, and its totals by kit. */
export function census(list = sampleOf(2)) {
  const rows = list.map((b) => censusBuilding(b));
  const kits = {};
  for (const r of rows) {
    const k = (kits[r.kit] ??= { buildings: 0, cast: 0, stands: 0, doors: 0, failures: 0, misses: 0, problems: 0, msMax: 0, errors: 0 });
    k.buildings++;
    if (r.error) { k.errors++; continue; }
    k.cast += r.cast; k.stands += r.stands; k.doors += r.doors;
    k.failures += r.failures.length; k.misses += r.misses.length; k.problems += r.problems.length;
    k.msMax = Math.max(k.msMax, r.ms);
  }
  const sum = (f) => Object.values(kits).reduce((s, k) => s + k[f], 0);
  return { rows, kits, totals: { buildings: rows.length, cast: sum('cast'), stands: sum('stands'), doors: sum('doors'),
    failures: sum('failures'), misses: sum('misses'), problems: sum('problems'), errors: sum('errors') } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const args = process.argv.slice(2);
  const list = args.length && !/^\d+$/.test(args[0]) ? args.map((id) => buildings.find((b) => b.id === id)).filter(Boolean)
    : sampleOf(args.length ? Number(args[0]) : 2);
  const c = census(list);
  for (const r of c.rows) {
    if (r.error) { console.log(`${r.kit.padEnd(16)} ${r.building}  no plan: ${r.error}`); continue; }
    const hrs = Object.entries(r.hours).map(([h, v]) => `${h} ${v.in}in/${v.abed}abed/${v.out}out`).join('  ');
    console.log(`${r.kit.padEnd(16)} ${r.building.padEnd(36)} ${String(r.cast).padStart(3)} people ${String(r.stands).padStart(3)} stands`
      + ` ${r.doors} doors  failures ${r.failures.length} misses ${r.misses.length} problems ${r.problems.length}  ${r.ms} ms ${r.bytes} B  ${hrs}`);
    for (const p of r.problems) console.log(`   PROBLEM ${p.person} in ${p.room}: ${p.what}`);
    for (const m of r.misses) console.log(`   miss ${JSON.stringify(m)}`);
  }
  console.log('\nby kit:');
  for (const [k, v] of Object.entries(c.kits)) {
    console.log(`  ${k.padEnd(16)} ${v.buildings} buildings ${String(v.cast).padStart(4)} people ${String(v.stands).padStart(4)} stands`
      + `  failures ${v.failures} misses ${v.misses} problems ${v.problems}  slowest ${v.msMax} ms`);
  }
  const T = c.totals;
  console.log(`\n${T.buildings} buildings, ${T.cast} people, ${T.stands} stands, ${T.doors} street doors; failures ${T.failures},`
    + ` rooms with no stand for someone ${T.misses}, people in a wall, a piece, a flight or another ${T.problems}`);
  process.exitCode = T.problems || T.errors ? 1 : 0;
}
