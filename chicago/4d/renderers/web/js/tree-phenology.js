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

/** The shared leaf colour follows the same calendar; legacy season-only calls
 * retain their representative look. Species' own palettes still come first. */
export function datedLeafColour(name, date) {
  const day = treeDay(date);
  if (day === null) return null;
  return { fresh: name === 'spring' ? 1 - smooth(95, 151, day) : 0,
    turn: name === 'fall' ? smooth(251, 310, day) : 0 };
}
