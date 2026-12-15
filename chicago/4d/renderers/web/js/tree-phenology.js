/** T-3834: a repeatable viewing model, not a record of a historical day's weather.
 * Dates follow a non-leap calendar, so the same month/day looks the same in all
 * four scenes. Species and existing tree variants break bud and shed apart.
 * No timer, cache or extra render resource is needed. */
const DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function treeDay(date) {
  const m = /^\d{4}-(\d{2})-(\d{2})(?:$|T)/.exec(String(date ?? ''));
  if (!m) return null;
  const month = Number(m[1]), day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]) return null;
  return DAYS[month - 1] + Math.min(day, month === 2 ? 28 : day);
}

function timing(spec) {
  const id = `${spec.speciesId ?? ''} ${spec.arch ?? ''}`;
  if (/quercus/.test(id)) return [103, 143, 283, 333];
  if (/salix|populus/.test(id)) return [79, 123, 269, 321];
  if (/acer|tilia/.test(id)) return [91, 133, 264, 315];
  return [87, 131, 267, 319];
}

/** Keep older callers' explicit crown, and each yard plant's own mid-season
 * rule. A dated crown changes continuously around that rule, with stable buds
 * and leaf ranks supplied by tree-model.js. */
export function datedTreeCrown(spec, seed, season = {}) {
  const own = spec.seasonCrown ?? season;
  if (spec.evergreen) return {};
  const day = treeDay(season.date), name = season.name;
  if (day === null || !['spring', 'summer', 'fall', 'winter'].includes(name)) return own;
  if (name === 'summer') return { ...own, leafCover: 1, leafScale: 1 };
  if (name === 'winter') return { ...own, leafCover: 0 };
  const [bud, full, shed, bare] = timing(spec);
  // The variant's seed supplies a bounded +/- five-day difference, rather than
  // re-randomizing every rebuild or shifting the planter's random stream.
  let h = (seed ^ 0x3834) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  const offset = (h / 0xffffffff - 0.5) * 10;
  const at = d => name === 'spring'
    ? { leafCover: smooth(bud + offset, full + offset, d), leafScale: 0.18 + 0.82 * smooth(bud + 5 + offset, full + 7 + offset, d) }
    : { leafCover: 1 - smooth(shed + offset, bare + offset, d), leafScale: 0.9 };
  const crown = at(day);
  if (spec.seasonCrown) {
    const reference = at(name === 'spring' ? 105 : 288);
    for (const k of ['leafCover', 'leafScale']) if (Number.isFinite(own[k]))
      crown[k] = Math.min(1, own[k] * crown[k] / Math.max(0.01, reference[k]));
  }
  return crown;
}

/**
 * T-4140 — A RECORDED DROUGHT DRIES THE GRASS AND TURNS THE LEAVES EARLY. The owner, on his
 * 1871 walk of 2026-12-11: "a lush spring green in a drought October". The weather records
 * (weather.js WEATHER_RECORDS, T-4117) date the dry summer before the fire: 3.55 in. of rain
 * from 7 July to 8 October, measurable rain in September only on the 15th, 16th and 28th, and
 * none from 29 September. A dry spell is dated, so this is a calendar like the leaves': it
 * builds from `from` to `full`, holds to `to`, and is nothing on any other day, so a scene or
 * a season view on a day outside one (every other year, 1871's spring and winter views) looks
 * exactly as it did. What a drought does to the colour (straw-dry, dusty grass, worn bare in
 * patches; leaves turning early) is reconstructed, L-1871-dry-grass-4140.
 */
export const DRY_SPELLS = Object.freeze([
  {
    id: 'drought-1871', from: '1871-07-07', full: '1871-09-29', to: '1871-10-31',
    sources: ['nws_chicago_2021_great_fire_weather'], grade: 'attested',
    says: 'The summer and autumn of 1871 were very dry: 3.55 in. of rain from 7 July to 8 October, and none from 29 September.',
    note: 'How fast the grass dried (fully by 29 September) and that it stayed dry after the rain of 9-10 October, to the end of the month, are reconstructed.',
  },
]);

const dayNumber = (date) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null;
};

/** How dry the ground and the leaves are on `date`, 0..1 (T-4140). */
export function droughtOn(date) {
  const d = dayNumber(date);
  if (d === null) return 0;
  let dry = 0;
  for (const s of DRY_SPELLS) {
    const a = dayNumber(s.from), f = dayNumber(s.full), b = dayNumber(s.to);
    if (d < a || d >= b) continue;
    dry = Math.max(dry, d >= f ? 1 : smooth(a, f, d));
  }
  return dry;
}

/** The shared leaf colour follows the same calendar; legacy season-only calls
 * retain their representative look. Species' own palettes still come first.
 * T-4140: a drought turns the leaves early (up to a quarter of the way further). */
export function datedLeafColour(name, date) {
  const day = treeDay(date);
  if (day === null) return null;
  const dry = name === 'fall' ? droughtOn(date) : 0;
  return { fresh: name === 'spring' ? 1 - smooth(95, 151, day) : 0,
    turn: name === 'fall' ? Math.min(1, smooth(251, 310, day) + 0.25 * dry) : 0 };
}

// Reconstruction curves in non-leap days. The first and last weeks meet
// through New Year. Keep the visual seasons separate from dated evidence.
export function groundCalendar(date) {
  const d = treeDay(date);
  if (d == null) return null;
  const dormant = 1 - smooth(65, 115, d) + smooth(242, 311, d);
  const flush = smooth(67, 108, d) * (1 - smooth(108, 151, d));
  const snow = 1 - smooth(46, 86, d) + smooth(325, 361, d);
  const frost = 1 - smooth(71, 114, d) + smooth(277, 327, d);
  const litter = smooth(253, 298, d) * (1 - smooth(315, 356, d));
  return { snow, frost, litter, brown: .8*dormant, straw: dormant,
    green: [1-.04*flush, 1+.2*flush, 1-.18*flush],
    beds: smooth(99,145,d) * (1 - smooth(273,309,d)),
    bloom: smooth(151, 178, d) * (1 - smooth(229, 279, d)) };
}

// Stagger opening across one plant. These are visual stages of already
// recorded heads. Never add a flower outside its planting's season.
export function flowerStage(shape, date, rank) {
  const d = treeDay(date);
  if (d == null || d < 152 || d > 243) return { open: rank, spent: 0 };
  const onset = shape === 'head' ? 162 : shape === 'umbel' ? 153 : 150;
  const age = d - onset + (rank-.5)*34;
  return { open: .04 + .96*smooth(-6, 22, age),
    spent: smooth(shape === 'head' ? 40 : 54, 85, age) };
}

export function viewingDay(date, target) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date.slice(0,4) !== target?.slice(0,4)) return null;
  const day = new Date(date+'T00:00:00Z');
  return Number.isFinite(day.getTime()) && day.toISOString().startsWith(date) ? date : null;
}

// The 1812 planting is the explicit back-projection of the 1835 grove
// (generate_shore_grove_1812.py). The two on the Eighteenth Street line
// have a separate record. Positions, evidence and height remain per scene.
// Share templates within the stand, never allocate one mesh per tree.
export function shoreCottonwood(record, stem) {
  if (stem.species !== 'populus_deltoides') return null;
  let id;
  if (record === 'shore_cottonwood_grove_1812') id = stem.id.replace(/^grove1812_/, 'grove_');
  else if (record === 'shore_cottonwood_grove_1835') id = stem.id;
  else if (record === 'massacre_cottonwoods_1812') {
    if (stem.id === 'massacre_cottonwood_north') id = 'grove_eighteenth_street_tree';
    if (stem.id === 'massacre_cottonwood_south') id = 'grove_eighteenth_street_fellow';
  }
  if (!id) return null;
  let hash = 2166136261;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const turn = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  return { id, yaw: turn * (Math.PI * 2 / 4294967296), variant: hash & 1 };
}
