// T-4085: the 1868-9 Sanborn sheets lift generated interiors from reconstructed to inferred.
//
// T-4183: data/traces/sanborn_1868_9/tracings.json holds every outline the 26 registered sheets
// draw (T-4182), each with the storeys, construction and printed use the sheet gives, projected
// into the 1871 scene's metres (tools/register_sanborn_1868_9.py). The town draws each building to
// the outline it was fitted to (generators/city_1871_emit.py, lay_sanborn) and names it in the
// building's `sanborn`, so a building's reading is the outline its own record names. (T-4085's
// readings.json, the main blocks read on sheets 9, 10 and 14 round existing buildings, is still
// read the old way, by the outline the centre falls in.) A plan is lifted to `inferred`, naming
// the atlas, only where the reading agrees with the building as the town draws it: the same
// whole number of storeys, the same construction (brick or stone against the sheet's brick,
// timber against its frame) and a use the plan's program draws. The interior must fit the
// outside the town draws, so a reading that disagrees lifts nothing and is counted instead. A
// form with a half storey under its gable counts as drawing it (T-4113). The rooms stay
// `reconstructed`: the sheet draws no partitions.
//
// The sheets were surveyed in 1868-9, two to three years before the 1871 scene, so a
// reading is never certain for 1871: the plan records the survey's date beside the scene's
// in its `evidence`, and is never lifted to attested.

export const SANBORN_1868_9 = 'sanborn_1868_9_chicago_insurance_map';

const MASONRY = new Set(['brick', 'stone']);
const TIMBER = new Set(['timber', 'weathered']);

/** The uses the sheet letters that each generator's program draws (a null use is unlettered). */
const USES = {
  shop: new Set(['bakery', 'billiard_hall']),
  works: new Set(['stable', 'marble_works', 'pork_packing', 'carpenter_shop', 'cabinet_shop']),
  house: new Set(),
};

/** Which program draws a kit: a shop block, a stable or works, or a house. */
function programOf(t) {
  if (t.shop) return 'shop';
  if (t.warehouse || t.factory) return 'works';
  return 'house';
}

function inside([e, n], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ae, an] = ring[i], [be, bn] = ring[j];
    if ((an > n) !== (bn > n) && e < ae + (n - an) * (be - ae) / (bn - an)) hit = !hit;
  }
  return hit;
}

function area(ring) {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(s) / 2;
}

/** The interiors' name for a use the sheet prints (generators/sanborn_draw_1871.py use_slug). */
export function useSlug(label) {
  const u = String(label ?? '').trim().toLowerCase().replace(/['.]/g, '');
  if (!u) return null;
  for (const [words, slug] of [[['stable', 'livery', 'barn'], 'stable'], [['bakery'], 'bakery'], [['billiard'], 'billiard_hall'],
    [['marble'], 'marble_works'], [['pork', 'packing'], 'pork_packing'], [['carp'], 'carpenter_shop'], [['cabinet'], 'cabinet_shop']]) {
    if (words.some((w) => u.includes(w))) return slug;
  }
  return u.replace(/ /g, '_');
}

/** A traced outline as a reading. */
function tracingReading(t) {
  return { id: t.id, sheet: t.sheet, storeys: t.storeys, construction: t.construction, use: useSlug(t.use_label),
    describes: t.describes, grade: t.grade, sources: t.sources };
}

/**
 * The reading of each generated building: a Map from building id to reading. Over the tracings
 * (T-4183) it is the outline the building's own `sanborn` names; over T-4085's readings, the
 * outline its centre falls in (of two, the smaller, the tighter reading).
 */
export function sanbornIndex(readings, buildings) {
  const index = new Map();
  if (Array.isArray(readings?.buildings)) {
    const byId = new Map(readings.buildings.map((t) => [t.id, t]));
    for (const b of buildings) {
      const t = b.sanborn != null ? byId.get(b.sanborn) : null;
      if (t) index.set(b.id, tracingReading(t));
    }
    return index;
  }
  const feet = (readings?.footprints ?? []).map((r) => {
    const ring = r.polygon_local_en_m;
    const es = ring.map((p) => p[0]), ns = ring.map((p) => p[1]);
    return { r, ring, a: area(ring), box: [Math.min(...es), Math.max(...es), Math.min(...ns), Math.max(...ns)] };
  });
  if (!feet.length) return index;
  const lo = [Math.min(...feet.map((f) => f.box[0])), Math.min(...feet.map((f) => f.box[2]))];
  const hi = [Math.max(...feet.map((f) => f.box[1])), Math.max(...feet.map((f) => f.box[3]))];
  for (const b of buildings) {
    if (b.e < lo[0] || b.e > hi[0] || b.n < lo[1] || b.n > hi[1]) continue;
    let best = null;
    for (const f of feet) {
      if (b.e < f.box[0] || b.e > f.box[1] || b.n < f.box[2] || b.n > f.box[3]) continue;
      if (inside([b.e, b.n], f.ring) && (!best || f.a < best.a)) best = f;
    }
    if (best) index.set(b.id, best.r);
  }
  return index;
}

/**
 * Whether a reading agrees with the building the town draws from kit template t (its size
 * variant, as formOf gives it). Returns { agrees, why }, why naming the first disagreement.
 */
export function sanbornAgreement(reading, t) {
  if (reading.storeys == null) return { agrees: false, why: 'no storeys legible on the sheet' };
  if (reading.construction == null) return { agrees: false, why: 'no construction legible on the sheet' };
  const masonry = reading.construction === 'brick' || reading.construction === 'stone';
  if (masonry ? !MASONRY.has(t.material) : !TIMBER.has(t.material)) {
    return { agrees: false, why: masonry ? 'brick on the sheet, timber drawn' : 'frame on the sheet, masonry drawn' };
  }
  // T-4113: a form drawn for a sheet's half storey (kit `half_storey`: a gable over its storeys,
  // lit by a window in the gable) draws that half storey
  const drawn = t.storeys + (t.half_storey ? 0.5 : 0);
  if (!Number.isInteger(reading.storeys) && !t.half_storey) return { agrees: false, why: 'a half storey on the sheet' };
  if (reading.storeys !== drawn) {
    return { agrees: false, why: reading.storeys > drawn ? 'more storeys on the sheet' : 'fewer storeys on the sheet' };
  }
  if (reading.use && !USES[programOf(t)].has(reading.use)) return { agrees: false, why: 'a use the program does not draw' };
  return { agrees: true, why: null };
}

/**
 * The plan lifted by the reading of its building, or the plan unchanged where there is none
 * or it disagrees. Only the plan as a whole is lifted; its rooms, portals and stairs keep
 * their own grades.
 */
export function sanbornLift(plan, building, t, index) {
  const reading = index?.get(building.id);
  if (!reading || !sanbornAgreement(reading, t).agrees) return plan;
  return {
    ...plan,
    grade: 'inferred',
    sources: [...new Set([...plan.sources, SANBORN_1868_9])],
    evidence: {
      source: SANBORN_1868_9,
      reading: reading.id,
      sheet: reading.sheet,
      describes: reading.describes,
      scene: String(plan.year),
      storeys: reading.storeys,
      construction: reading.construction,
      use: reading.use,
      note: `The sheet's survey (${reading.describes}) agrees with the storeys, construction and use the town draws; `
        + 'it is older than the scene, so the plan is inferred, never attested, and its rooms stay reconstructed.',
    },
  };
}
