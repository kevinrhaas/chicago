// What may not stand in a room on its scene date (T-4057). A list per scene year lives in
// interiors/anachronisms/<year>.json; each entry names tags, the year the thing first
// existed for a Chicago room, a reason and its sources. Anything a plan puts in a room
// (a furnishing slot, a lamp, a fitting) carries tags, and a tag on the list for the plan's
// year is refused. The gate reads tags, never names, so a new piece of furniture is held
// to the list by saying what it is.

const ITEM_KEYS = ['slots', 'lamps', 'fittings'];

export function checkList(list) {
  const errors = [];
  if (!Number.isInteger(list?.year)) errors.push('list: year must be an integer');
  const ids = new Set();
  for (const it of list?.items ?? []) {
    const L = `item ${it.id ?? '(no id)'}`;
    if (!it.id || ids.has(it.id)) errors.push(`${L}: id missing or not unique`);
    ids.add(it.id);
    if (!Array.isArray(it.tags) || !it.tags.length) errors.push(`${L}: tags are required`);
    if (!Number.isInteger(it.not_before) || it.not_before <= list.year) errors.push(`${L}: not_before must be a year after ${list.year}`);
    if (!['attested', 'inferred'].includes(it.grade)) errors.push(`${L}: grade must be attested or inferred (an anachronism is a claim, not a reconstruction)`);
    if (!Array.isArray(it.sources) || !it.sources.length) errors.push(`${L}: names no source`);
    if (typeof it.reason !== 'string' || it.reason.length < 20) errors.push(`${L}: reason must say why, in a sentence`);
  }
  return errors;
}

/** Every element of the plan that carries a tag on the year's list. */
export function anachronisms(plan, list) {
  if (!list || list.year !== plan.year) throw new Error(`anachronism list for ${list?.year} applied to a ${plan.year} plan`);
  const byTag = new Map();
  for (const it of list.items) for (const t of it.tags) byTag.set(t, it);
  const found = [];
  for (const key of ITEM_KEYS) {
    for (const el of plan[key] ?? []) {
      for (const t of el.tags ?? []) {
        const it = byTag.get(t);
        if (it) found.push(`${key.slice(0, -1)} ${el.id ?? el.item ?? '(no id)'} in room ${el.room}: "${t}" — ${it.id}, not before ${it.not_before}`);
      }
    }
  }
  return found;
}
