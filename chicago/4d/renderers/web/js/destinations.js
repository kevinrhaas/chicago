/** One inventory for in-world search and the future arrival picker (T-1277).
 * Unknown addresses stay unknown. The public business index, when present,
 * owns firm identity and scene-date location; fallback rows are explicitly derived.
 */
import { directorySearchTerms } from './directory-businesses-1871.js';
import { displayName, searchTerms } from './display-name.js';
import { KINDS, placeKind, structureGrade } from './place-kinds.js';
import { spotTarget, yearLabel, captionOf, creditOf, comparisonNote } from './photos-tab.js';

export const normal = value => String(value ?? '').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = value => String(value ?? '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const idOf = field => (field && typeof field === 'object' ? field.value : field) || null;
const positioned = p => Number.isFinite(p?.e) && Number.isFinite(p?.n);
const CARDINALS = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
export const DESTINATION_GROUPS = [...KINDS.slice(0, 3), { id: 'businesses', label: 'Businesses' }, ...KINDS.slice(3),
  { id: 'landmarks', label: 'Landmarks' }, { id: 'photos', label: 'Photos' }];
const labels = Object.fromEntries(DESTINATION_GROUPS.map(k => [k.id, k.label]));
const order = Object.fromEntries(DESTINATION_GROUPS.map((k, i) => [k.id, i]));
const tradeFunction = /(?:^|_)(?:store|shop|warehouse|manufactory|tannery|brickyard)(?:_|$)|tavern_inn|auction_room|printing_office|boarding_house|hotel_stable/;

// Search words only. Welcome and Go to keep the authored names, and visitors
// can choose either the view inside Lake Park or the grounds' own card.
const ballTerms = 'baseball base-ball ballpark ballfield games';
const depotTerms = 'train station railroad station railway station';
const terms1871 = new Map([
  ['start_ball_grounds', ballTerms],
  ['white_stockings_ball_grounds_1871', ballTerms],
  ['start_great_central', depotTerms],
  ['great_central_depot_1871', depotTerms],
  ['start_river_mouth', 'harbor harbour docks'],
  ['start_clark_bridge', 'swing bridge'],
]);

/**
 * T-2740: the orders Go to offers. The owner, 2026-10-17: "order those by address number,
 * name of building, owner of building and also distance closest furthest". Each order puts
 * the rows that have nothing to sort on (a viewpoint has no address, an empty roof no owner)
 * after the ones that do, in name order, so the list never hides a row.
 */
export const SORTS = [
  { id: 'near', label: 'Nearest' }, { id: 'far', label: 'Furthest' },
  { id: 'address', label: 'Address' }, { id: 'name', label: 'Name' }, { id: 'owner', label: 'Owner' },
];
/** `1616-1620 S. Prairie Avenue` → { number: 1616, street: 'prairie avenue', text }. A record's
 *  own address line (aka, symbolic location, title); 1835 has lots and blocks, not numbers. */
const ADDRESS = /(?:^|—\s*)(\d{1,5})(?:\s*[-–]\s*\d{1,5})?\s+(?:[NSEW]\.?\s+)?((?:[A-Z][A-Za-z'’.]*\s+){0,2}?(?:Avenue|Street|Ave\.?|St\.|Place|Court|Road|Boulevard|Drive))\b/;
export function addressOf(...lines) {
  for (const line of lines.flat()) {
    const m = ADDRESS.exec(String(line ?? ''));
    if (m) return { number: Number(m[1]), street: normal(m[2]).replace(/\bave\.?$/, 'avenue').replace(/\bst\.$/, 'street'), text: m[0].replace(/^—\s*/, '').trim() };
  }
  return null;
}
/** A title's name without its article or its leading address: what "by name" reads. A title
 *  that only describes the building ("the alley building of…", "A vacant log dwelling") has
 *  no name to sort on, so it follows the named ones, in title order. */
export function nameKey(t) {
  const label = String(t?.label ?? '').trim();
  if (!label || label === t?.id) return null;
  // "[?] G. Abbot", "[Mrs.] Herman": the directory's doubt is not part of the name; a title
  // that is all doubt ("[tin, sheet iron and stove manufactory, …]") has none.
  const rest = label.replace(/^\[[^\]]*\]\s*/, '').replace(/^\d[\d\s–-]*(?:\([^)]*\)\s*)?(?:[NSEW]\.\s+)?\S+\s+(?:Avenue|Street)\s*[—:-]\s*/, '');
  // 1904's unnamed drafts carry their construction family from the district register instead.
  if (/^(?:[Aa]n?\s|[Tt]he\s+[a-z]|[a-z]|(?:Brick masonry|Frame dwelling|Stone-front masonry)\b)/.test(rest)) return null;
  return normal(rest.replace(/^the\s+/i, '')) || null;
}
/** "John J. Glessner" → "glessner john j. glessner": surname first, so the list reads A to Z by family. */
export function ownerKey(name) {
  const first = String(name ?? '').split(/\s*(?:\/|&|\band\b|,)\s*|(?<=[a-z])-(?=[A-Z])/)[0];
  const words = first.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(w => w && !/^(?:jr|sr|ii|iii)\.?$/i.test(w));
  return words.length ? normal(`${words.at(-1)} ${name}`) : null;
}
/** A name the way the town would write it: "Rufus Brown", "Pierce & French", "W. H. Stow". */
const NAMEISH = /^(?!(?:The|A|An|No|Nobody|Anonymous|To)\b)[A-Z][\w.'’&-]*(?:\s+(?:[A-Z&(][\w.'’()&-]*|and|de|du|la|le|van|von)){0,5}$/;
/** The household or person a resident line names: "The Vieaux household — …" → "Vieaux". */
function whoOf(value) {
  const text = String(value ?? '').trim();
  const family = /^The\s+(.+?)\s+(?:brothers['’]\s+)?(?:household|family)\b/.exec(text)?.[1];
  // "The Brown boarding-house household" is the Browns'; "The brickyard household" is nobody's by name.
  if (family) return /^[A-Z]/.test(family) ? family.replace(/(?:\s+[a-z][\w-]*)+$/, '') : null;
  const [head, tail] = text.split(/\s+—\s+/);
  const pick = /household$/i.test(head ?? '') && tail ? tail : head;
  return NAMEISH.test(pick ?? '') ? pick : null;
}
/** Whose building the record says it is, from what it already carries; null when it says nobody. */
function ownerOf(s, id, { title, vacant }, titleOf) {
  // Who kept or lived in it, then who worked there: boarders, lodgers and a shared roof are not.
  const households = (Array.isArray(s?.residents) ? s.residents : []).filter(h => /\b(?:lived|kept|keeps|worked)\b/.test(String(h?.relation)));
  const home = h => (/\b(?:lived|kept|keeps)\b/.test(String(h.relation)) ? 0 : 1);
  for (const h of [...households].sort((x, y) => home(x) - home(y))) {
    const name = whoOf(h?.name);
    if (name) return name;
  }
  // "Rufus Brown's Boarding House", "Clark's house at the forks", "The Burns house".
  const own = /^(?:The\s+)?([A-Z][\w.'’-]*(?:\s+(?:[A-Z][\w.'’-]*|&|and|de|du|la|le))*)(?:'s|’s|')\s/.exec(title)
    ?? /^The\s+([A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)*?)(?:\s+family['’]s)?\s+house\b/.exec(title);
  if (own && !/\b(?:House|Hotel|Store|Factor|Tavern|Office)$/.test(own[1])) return own[1];
  // A title that says the roof stood empty or to let outranks an occupant line under it.
  const occ = vacant ? null : whoOf(String(s?.attributes?.occupants?.value ?? '').split(/,\s/)[0]);
  if (occ) return occ;
  // 1904's Prairie drafts are filed under the family the district study names them for —
  // `sherman_house_2100_prairie`, its coach house `sherman_house_2100_prairie_coach_house` —
  // and their titles carry it ("2100 Prairie Avenue — Sherman Victorian Gothic"). A name
  // is taken only where the house's own title spells it, so `stone_house_2035` (limestone)
  // is nobody's.
  const slug = /^([a-z_]+?)_house(_\d{3,5}_[a-z]+)/.exec(id);
  if (slug) {
    const main = titleOf(`${slug[1]}_house${slug[2]}`) ?? title;
    const at = slug[1].split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .map(w => new RegExp(`(?<![A-Za-z])${w}(?![a-z])`).exec(main)).filter(Boolean);
    if (at.length) {
      const span = main.slice(Math.min(...at.map(m => m.index)), Math.max(...at.map(m => m.index + m[0].length)));
      return span.includes('(') && !span.includes(')') ? `${span})` : span;
    }
  }
  return null;
}
const lastIfMissing = (a, b, key, dir = 1) => {
  const x = key(a), y = key(b);
  if (x == null || y == null) return (x == null) - (y == null);
  return dir * (typeof x === 'number' ? x - y : x.localeCompare(y));
};
/** Rows in the chosen order (T-2740), as one list: a sorted list has no kind headings to split it. */
export function sortRows(rows, sort = 'near', visitor = null) {
  const dist = t => positioned(visitor) && positioned(t) ? Math.hypot(t.e - visitor.e, t.n - visitor.n) : null;
  // A row with nowhere to stand (its card opens instead) follows every row you can go to.
  const placed = (a, b) => positioned(b) - positioned(a);
  const byName = (a, b) => lastIfMissing(a, b, nameKey) || a.label.localeCompare(b.label);
  const order = {
    near: (a, b) => lastIfMissing(a, b, dist) || byName(a, b),
    far: (a, b) => lastIfMissing(a, b, dist, -1) || byName(a, b),
    address: (a, b) => lastIfMissing(a, b, t => t.address?.street ?? null) || lastIfMissing(a, b, t => t.address?.number ?? null) || byName(a, b),
    name: byName,
    owner: (a, b) => lastIfMissing(a, b, t => ownerKey(t.owner)) || byName(a, b),
  }[sort] ?? byName;
  return [...rows].sort((a, b) => placed(a, b) || order(a, b));
}

/** T-3436: a building's short name from its title, for a picture row the place-names file
 *  does not name: "2029-2035 Indiana Avenue — First Presbyterian Church (…)" → "First
 *  Presbyterian Church"; a title with no name after its address keeps the address. */
export function shortTitle(title) {
  const t = String(title ?? '').trim();
  const [head, ...rest] = t.split(/\s+—\s+/);
  const named = rest.join(' — ').replace(/\s*\(.*$/, '').replace(/^the\s+/i, '').trim();
  const pick = named && named.length <= 40 && /^[A-Z0-9]/.test(named) ? named : head;
  return pick.replace(/\s*\(.*$/, '').trim() || t;
}
/** A photographer or holder, short enough for a row: "Glessner House Museum (reproduced on
 *  its blog …)" → "Glessner House Museum". The viewer keeps the full credit. */
export function shortCredit(credit) {
  const c = String(credit ?? '').replace(/\s*[(\[].*$/, '').split(/\s*[;—]\s*|,\s+(?=[a-z])/)[0].trim();
  const up = c.charAt(0).toUpperCase() + c.slice(1);
  return up.length > 40 ? `${up.slice(0, 39).replace(/\s+\S*$/, '')}…` : up;
}
/** How surely a picture shared by several buildings is this one's: its title names the
 *  building (2), or its street number (1), or neither (0). */
function ownsPicture(p, sid, name) {
  const title = normal(`${p.title ?? ''} ${p.id ?? ''}`);
  const word = normal(name).replace(/\s*house$/, '').split(/[\s-]+/).filter((w) => w.length > 3);
  if (word.length && word.some((w) => title.includes(w))) return 2;
  const num = /_(\d{3,4})_/.exec(sid)?.[1] ?? (sid === 'glessner_house' ? '1800' : null);
  return num && title.includes(num) ? 1 : 0;
}

/** T-4118: Go to's Stops — a transit stop from data/goto (`stop:` rows: the horse cars' stops
 *  and line ends, the omnibus stands) or a railway station. */
export const isStop = (p) => /^stop:/.test(String(p?.id ?? '')) || /^Railway station\b/.test(String(p?.sub ?? ''));

export function createDestinations({ scene, index, registry, people, positionOf, businesses = null,
  directoryRows = [], standFor = null, router = null, terrain = null, places = null, exhibitRecord = null } = {}) {
  const targets = [];
  const aliases = scene?.id === '1871' ? terms1871 : null;
  const titleOf = id => registry?.has?.(id) ? displayName(registry.get(id)?.sidecar ?? {}, id).title : null;
  const position = id => {
    const p = positionOf?.(id);
    if (positioned(p)) return p;
    const placement = registry?.get(id)?.sidecar?.placement;
    return Number.isFinite(placement?.local_e) && Number.isFinite(placement?.local_n)
      ? { e: placement.local_e, n: placement.local_n } : null;
  };
  for (const a of scene?.anchors ?? []) {
    const facing = Number.isFinite(a.yaw_deg) ? `Viewpoint · looking ${CARDINALS[Math.round(((a.yaw_deg % 360 + 360) % 360) / 22.5) % 16]}` : 'Viewpoint';
    // T-3436: a viewpoint is listed by its short name ("Pullman House"); its full line stays
    // searchable and is the row's tooltip.
    targets.push({ ...a, kind: 'anchor', group: 'viewpoints', label: a.short || a.label || a.id, title: a.label || null, sub: facing,
      glyph: a.glyph || null, e: a.local_e, n: a.local_n, search: normal([a.id, a.short, a.label, 'viewpoint', aliases?.get(a.id)].filter(Boolean).join(' ')) });
  }
  /**
   * T-3993 (Kevin 2026-12-04: "all of the notable stops in the go to list, like the [tunnel]
   * entrances, and other general ones like the docks north of the River, the train station"):
   * the places the town draws as layers rather than structure records — the river tunnels'
   * entrances, the Lake Tunnel shaft and the crib, the depots, the swing bridges, the docks, the
   * parks, the skyline's churches and works. data/goto/<scene>.json (tools/build_goto_places.mjs)
   * gives each its stand, clear of every wall and out of the water, and the way to face. Listed
   * under Places and in All.
   */
  for (const p of places?.places ?? []) {
    if (!positioned(p)) continue;
    // T-4118: a transit stop (a horse car line's stop or end, an omnibus stand) or a railway
    // station is also one of Go to's Stops.
    const stop = isStop(p);
    targets.push({ ...p, kind: 'place', group: 'landmarks', local_e: p.e, local_n: p.n, presence: null, ...(stop ? { stop } : {}),
      search: normal([p.id.replace(/[_:]/g, ' '), p.label, p.title, p.sub, p.keywords, 'place landmark', stop && 'stop transit'].filter(Boolean).join(' ')) });
  }
  for (const i of index?.intersections ?? []) {
    targets.push({ ...i, kind: 'intersection', group: 'corners', label: i.label || i.id,
      sub: 'Corner · verified junction', e: i.local_e, n: i.local_n,
      search: normal([i.id, i.label, 'corner', ...(i.search_terms ?? [])].filter(Boolean).join(' ')) });
  }
  for (const [id, record] of registry?.entries?.() ?? []) {
    const s = record?.sidecar ?? {}, name = displayName(s, id), group = placeKind(s, id, name), pos = position(id);
    const fn = words(s.attributes?.function?.value).split(';')[0].trim().replace(/^tavern inn$/, 'tavern & inn');
    const stop = /^railway station\b/.test(fn) || undefined;
    targets.push({ kind: 'structure', group, id, label: name.title, sub: fn || labels[group], stop,
      address: addressOf(name.title, s.placement?.symbolic_location, s.aka ?? []), owner: ownerOf(s, id, name, titleOf), vacant: name.vacant || undefined,
      presence: structureGrade(s), position: s.placement?.position_confidence || 'reconstructed',
      e: pos?.e, n: pos?.n, limit: pos ? null : 'No known address',
      search: normal([searchTerms(s, id), fn, labels[group], aliases?.get(id)].filter(Boolean).join(' ')) });
  }
  const structures = new Map(targets.filter(t => t.kind === 'structure').map(t => [t.id, t]));
  const structureAt = id => structures.get(id) ?? null;
  const peopleRows = people?.people ?? people?.persons ?? [];
  for (const p of Array.isArray(peopleRows) ? peopleRows : []) {
    const lives = idOf(p.lives_at), works = idOf(p.works_at);
    const livesOk = !!(registry?.has(lives) && position(lives)), worksOk = !!(registry?.has(works) && position(works));
    const at = livesOk ? lives : worksOk ? works : null, pos = at ? position(at) : null;
    const building = at ? displayName(registry.get(at)?.sidecar ?? {}, at).title : null;
    const occupation = words(idOf(p.occupation)), occ = occupation !== 'none recorded' ? occupation : '';
    const limit = at ? null : 'No known address';
    targets.push({ kind: 'person', group: 'people', id: p.id, label: p.name || p.id,
      sub: ['Person', occ, at ? `${livesOk ? 'lived at' : 'worked at'} ${building}` : `${limit} · open card`].filter(Boolean).join(' · '),
      lives_at: livesOk ? lives : null, works_at: worksOk ? works : null, at, limit,
      address: at ? structureAt(at)?.address ?? null : null, owner: p.name || null,
      grade: p.grade ?? null, e: pos?.e, n: pos?.n,
      search: normal([p.name, occ, p.household_name, building, 'person'].filter(Boolean).join(' ')) });
  }
  // A house with no household on its record is still the household's that lived there.
  // The head of the household that lived there: John J. Glessner's house, not his wife's
  // or a lodger's.
  for (const p of Array.isArray(peopleRows) ? peopleRows : []) {
    const home = p?.name && p.relationship === 'head' ? structureAt(idOf(p.lives_at)) : null;
    if (home && !home.owner && !home.vacant) home.owner = p.name;
  }
  const rows = businesses?.businesses ?? (Array.isArray(businesses) ? businesses : null);
  for (const row of directoryRows) {
    const premises = structureAt(row.directory?.research?.modeled_structure_id);
    const location = positioned(premises) ? {
      at: premises.id, e: premises.e, n: premises.n, mapE: premises.e, mapN: premises.n, limit: null
    } : {};
    targets.push({ ...row, ...location, search: normal(row.search) });
  }
  if (rows) {
    for (const b of rows) {
      const w = b.where ?? {};
      // Nearby anchors are NOT premises. The compiled scene-date decision is authoritative.
      const at = w.kind === 'premises' && b.present_at_scene_date !== false && registry?.has(w.structure_id) ? w.structure_id : null;
      const pos = at ? position(at) : null;
      const building = pos ? displayName(registry.get(at)?.sidecar ?? {}, at).title : null;
      const limit = pos ? null : b.present_at_scene_date === false ? 'Not present at this scene date' : w.limit_reason || 'No known address';
      targets.push({ kind: 'business', group: 'businesses', id: b.id, label: b.name || b.id, at: pos ? at : null,
        sub: ['Business', b.trade || words(b.occupation), building || w.street, limit && `${limit} · open card`].filter(Boolean).join(' · '),
        limit, grade: b.grade, presence: b.grade, e: pos?.e, n: pos?.n, location_from: w.from, location_to: w.to,
        address: pos ? structureAt(at)?.address ?? null : null, owner: b.people?.[0]?.name ?? null,
        search: normal([b.name, b.trade, b.occupation, building, w.street, ...(b.goods ?? []), ...(b.firm_styles ?? []), ...(b.people ?? []).map(p => p.name)].filter(Boolean).join(' ')) });
    }
  } else if (!directoryRows.length) {
    for (const t of targets.filter(t => t.kind === 'structure')) {
      const fn = registry.get(t.id)?.sidecar?.attributes?.function?.value ?? '';
      if (tradeFunction.test(fn.split(';')[0])) targets.push({ ...t, kind: 'business', group: 'businesses', at: t.id,
        derived_from: 'structure', sub: `Business · ${t.sub} · ${t.label}${t.limit ? ` · ${t.limit} · open card` : ''}`, search: normal(`${t.search} business`) });
    }
  }
  const keyed = new Map(targets.map(t => [`${t.kind}:${t.id}`, t]));
  const byId = (kind, id) => keyed.get(`${kind}:${id}`) ?? null;
  /**
   * T-3436: Go to's Photos — every picture a solved camera stands in the town (the Photos
   * tab's From this spot, photos-tab.js), one row each, at the camera's spot and facing its
   * way, so Go to walks, rides or flies there like any place. Read from the scene's pictures
   * file the first time Go to wants it (`pictures`, compiled at publish); a picture that two
   * buildings share is listed once, under the building its own title names. Not in All.
   */
  let photosAdded = false;
  function addPhotos(doc) {
    if (photosAdded || !doc?.by_structure) return 0;
    photosAdded = true;
    const base = doc.image_store?.base_url;
    const thumb = (file) => { try { return base && file ? new URL(file, base).href : null; } catch { return null; } };
    const found = new Map();
    for (const [sid, list] of Object.entries(doc.by_structure)) {
      const exhibit = exhibitRecord?.(sid)?.sidecar;
      const place = structureAt(sid) ?? (exhibit ? { label: exhibit.name } : null);
      const placement = registry?.get(sid)?.sidecar?.placement ?? exhibit?.placement;
      // 1933 fair buildings live in the context mesh. Their fitted cameras
      // are already in scene coordinates, independent of a house placement.
      const fair = doc.scene === '1933' && !!doc.names?.[sid];
      if ((!place || !placement) && !fair) continue;
      const name = doc.names?.[sid] || shortTitle(place.label);
      for (const p of Array.isArray(list) ? list : []) {
        if (!p?.held || !creditOf(p)) continue;
        if (p.spot?.frame === 'scene' && !fair) continue;
        const spot = spotTarget(p, placement);
        if (!spot) continue;
        const own = ownsPicture(p, sid, name);
        const was = found.get(p.id);
        if (was && (was.own >= own)) continue;
        found.set(p.id, { p, sid, place, name, spot, own });
      }
    }
    // The Places rows take the same short names: "W. W. Kimball House", its address under it.
    for (const t of structures.values()) {
      const name = doc.names?.[t.id];
      if (!name || name === t.label) continue;
      t.title = t.label;
      t.label = name;
      t.sub = [t.address?.text, t.sub].filter(Boolean).join(' · ');
      t.search += ` ${normal(name)}`;
    }
    let n = 0;
    for (const { p, sid, place, name, spot } of found.values()) {
      const year = yearLabel(p), caption = captionOf(p).replace(/\.$/, '');
      const row = { kind: 'photo', group: 'photos', id: p.id, of: sid, label: `${name} · ${year}`,
        sub: [comparisonNote(p), caption].filter(Boolean).join(' · '), credit: shortCredit(creditOf(p)), thumb: thumb(p.held.t), picture: p,
        address: place?.address, owner: place?.owner, presence: null,
        e: spot.e, n: spot.n, local_e: spot.e, local_n: spot.n, yaw_deg: spot.yaw, pitch_deg: spot.pitch,
        search: normal([name, place?.label, year, caption, creditOf(p), p.title, 'photo view'].filter(Boolean).join(' ')) };
      targets.push(row); keyed.set(`photo:${p.id}`, row); n++;
    }
    return n;
  }
  // `sort` (T-2740) is one of SORTS: the rows come back as one list in that order. Without
  // it, the grouped order the in-town panel's kind headings read.
  function search(q = '', { kind = 'all', includeReconstructed = false, visitor = null, sort = null } = {}) {
    const query = normal(q).trim();
    const terms = query.split(/\s+/).filter(Boolean);
    const businessTerms = directorySearchTerms(query);
    const distance = t => positioned(visitor) && positioned(t) ? Math.hypot(t.e - visitor.e, t.n - visitor.n) : Infinity;
    const found = targets.filter(t => (includeReconstructed || !['structure', 'business'].includes(t.kind) || t.presence !== 'reconstructed')
      && (kind === 'all' ? t.kind !== 'photo' : (t.group === kind || t.kind === kind || (kind === 'structure' && t.kind === 'place') || (kind === 'stop' && t.stop)))
      && (t.directory ? t.search.includes(query) || businessTerms.every(w => t.search.includes(w)) : terms.every(w => t.search.includes(w))));
    if (sort) return sortRows(found, sort, visitor);
    return found.sort((a, b) => order[a.group] - order[b.group] || (terms.length ? 0 : distance(a) - distance(b)) || a.label.localeCompare(b.label));
  }
  function resolve(target, { card = true } = {}) {
    const t = target && byId(target.kind, target.id);
    if (!positioned(t)) return null;
    // T-3993: a place's stand was measured clear of every wall when the file was built; a
    // drawn thing since (a parked wagon, a fence) moves it to the nearest open spot.
    if (t.directory && t.at) {
      if (!router?.blockedAt || !(standFor || router.standOff)) return null;
      const building = resolve(structureAt(t.at), { card });
      if (!building || terrain?.isWater?.(building.standOff.e, building.standOff.n)) return null;
      return { ...t, local_e: building.standOff.e, local_n: building.standOff.n,
        standOff: building.standOff, structureId: building.id, limit: null };
    }
    if (t.kind === 'place' || t.directory) {
      if (t.directory && !router?.blockedAt) return null;
      if (/^transit:(1893|1933)$/.test(t.from ?? '') && Number.isFinite(t.platformY)) {
        return { ...t, standOff:{e:t.e,n:t.n,y:t.platformY}, structureId:null, limit:null };
      }
      const open = openNear(t.e, t.n, !!t.directory || t.from?.startsWith('fair:'));
      if (!open) return null;
      const y = terrain?.surfaceHeight(open.e, open.n);
      return { ...t, e: open.e, n: open.n, local_e: open.e, local_n: open.n,
        standOff: { ...open, ...(Number.isFinite(y) ? { y } : {}) }, structureId: null, limit: null };
    }
    const structureId = t.kind === 'structure' ? t.id : t.at;
    const standOff = structureId ? (standFor?.(structureId, { card }) ?? router?.standOff?.(structureId, { e: t.e, n: t.n })) : { e: t.e, n: t.n };
    if (!positioned(standOff) || (structureId && router?.blockedAt(standOff.e, standOff.n))) return null;
    const y = terrain?.surfaceHeight(standOff.e, standOff.n);
    return { ...t, standOff: { ...standOff, ...(Number.isFinite(y) ? { y } : {}) }, structureId: structureId || null, limit: t.limit ?? null };
  }
  function openNear(e, n, dry = false) {
    const clear = (x, z) => !router?.blockedAt?.(x, z) && (!dry || !terrain?.isWater?.(x, z));
    if (clear(e, n)) return { e, n };
    for (let r = 1; r <= 12; r += 1) {
      for (let k = 0; k < 16; k += 1) {
        const a = (k / 16) * Math.PI * 2, q = { e: e + Math.sin(a) * r, n: n + Math.cos(a) * r };
        if (clear(q.e, q.n)) return q;
      }
    }
    return null;
  }
  // An order the scene has nothing to sort on is not offered: 1835 had no house numbers yet.
  const sorts = SORTS.filter(s => (s.id !== 'address' || targets.some(t => t.address)) && (s.id !== 'owner' || targets.some(t => t.owner)));
  return { sorts, targets, kinds: ['anchor', 'place', 'intersection', 'structure', 'business', 'person'], groups: DESTINATION_GROUPS,
    search, byId, resolve, addPhotos, get photosAdded() { return photosAdded; },
    get count() { return targets.length; }, peopleAvailable: people !== null && people !== undefined };
}
