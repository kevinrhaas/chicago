/**
 * logbook.js — the visitor's Log book: what they have done in each year, kept on this device
 * (T-4118, Kevin's testing notes, 2026-12-09: "Add log book and pack as main menu items and
 * then you can review the log book and also collect things in your pack and use them").
 *
 * SCOPE OF THE FIRST VERSION. The Log book is a reader over records the town already keeps,
 * plus a few of its own:
 *   - read from elsewhere (nothing copied): people met and places found (met-found.js), the
 *     Jaunt daybook's keepsakes for each finished jaunt (jaunt-journal.js), today's photo hunt
 *     (photo-hunt.js) and the field log's overall counts (field-log.js);
 *   - kept here, per year: places arrived at by Go to, buildings opened in Inspect or on their
 *     card, people who told you a story, documents read, rides taken (horse car, omnibus,
 *     train), and Recognitions: rewards another part of the town posts, by `award()` or the
 *     `chicago4d:logbook` event, for the treks still being designed.
 * Left for later: a trek's own steps and progress, sharing a log book with a teacher, and any
 * total or score (met-found.js's rule holds: no streaks, no leaderboards).
 *
 * LOCAL ONLY, as the field log is by the owner's ruling of 2026-10-16: this module imports
 * nothing and calls nothing but the storage it is handed. No fetch, no beacon, no request.
 * tools/test_logbook.mjs reads this file for every network door. Storage refused, the record
 * lasts this visit; a stored copy that cannot be read is left as it was, and the view says so.
 *
 * The API for the treks (and anything else that awards):
 *   api.logbook.award({ id, title, year, at })      // idempotent by id; returns { ok, added }
 *   dispatchEvent(new CustomEvent('chicago4d:logbook', { detail: { award: { id, title, year, at } } }))
 * `id` is a short stable key ('trek:river-1835'), `title` the words the visitor reads
 * ('Walked the river trek'), `year` the scene ('1835'), `at` when (an ISO date or time;
 * today when left out).
 */
export const LOGBOOK_KEY = 'chicago4d.logbook.v1';
export const LOGBOOK_EVENT = 'chicago4d:logbook';
/** What the Log book keeps itself, per year. */
export const LOG_KINDS = Object.freeze(['arrived', 'inspected', 'story', 'read', 'ride']);
export const LOG_LIMITS = Object.freeze({ perKind: 2000, years: 12, awards: 500, idChars: 160, titleChars: 160, chars: 900000 });
/** The scenes a Log book looks for records of (data/scenes/). */
export const LOG_YEARS = Object.freeze(['1812', '1835', '1871', '1893', '1904', '1933']);

// The 1893 districts share one year in the visitor's summary.
const logYear = value => /^1893_[a-z_]+$/.test(String(value)) ? '1893' : String(value ?? '');
const YEAR_RE = /^\d{4}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= LOG_LIMITS.idChars;
const clip = (s, n = LOG_LIMITS.titleChars) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const empty = () => ({ version: 1, years: {}, awards: {} });
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/** Today in the visitor's calendar, YYYY-MM-DD. */
export function logDay(now = new Date()) {
  const two = (x) => String(x).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The stored shape, checked whole; anything else is a damaged copy, left alone. */
export function parseLogbook(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || data.version !== 1 || !data.years || typeof data.years !== 'object' || Array.isArray(data.years)) return null;
  const awards = data.awards ?? {};
  if (typeof awards !== 'object' || Array.isArray(awards) || Object.keys(awards).length > LOG_LIMITS.awards) return null;
  for (const [id, a] of Object.entries(awards)) {
    if (!validId(id) || !a || a.id !== id || typeof a.title !== 'string' || !YEAR_RE.test(String(a.year)) || typeof a.at !== 'string') return null;
  }
  const years = Object.keys(data.years);
  if (years.length > LOG_LIMITS.years) return null;
  for (const y of years) {
    const row = data.years[y];
    if (!YEAR_RE.test(y) || !row || typeof row !== 'object' || Array.isArray(row)) return null;
    for (const k of Object.keys(row)) {
      if (!LOG_KINDS.includes(k)) return null;
      const list = row[k];
      if (!list || typeof list !== 'object' || Array.isArray(list) || Object.keys(list).length > LOG_LIMITS.perKind) return null;
      for (const [id, e] of Object.entries(list)) {
        if (!validId(id) || !e || !DAY_RE.test(e.d) || typeof e.t !== 'string' || !(Number.isInteger(e.n) && e.n >= 1)) return null;
      }
    }
  }
  return { version: 1, years: data.years, awards };
}

const local = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** One award as stored, or null when it is not one. */
export function normalAward(a, today = logDay) {
  if (!a || typeof a !== 'object' || !validId(a.id)) return null;
  const year = logYear(a.year);
  const title = clip(a.title);
  if (!YEAR_RE.test(year) || !title) return null;
  const at = clip(a.at ?? '', 40) || (typeof today === 'function' ? today() : String(today));
  return { id: a.id, title, year, at };
}

/**
 * The store. `error` is null (saved in this browser), 'storage' (not saving: this visit only)
 * or 'damaged' (the saved copy could not be read and is left as it was).
 */
export function createLogbook({ storage = local, today = () => logDay() } = {}) {
  const listeners = new Set();
  const store = () => { try { return typeof storage === 'function' ? storage() : storage; } catch { return null; } };
  let memory = null, problem = null;

  function load() {
    if (memory) return { data: memory, error: problem };
    try {
      const s = store();
      if (!s) { memory = empty(); problem = 'storage'; return { data: memory, error: problem }; }
      const raw = s.getItem(LOGBOOK_KEY);
      if (raw == null) return { data: empty(), error: null };
      const data = String(raw).length <= LOG_LIMITS.chars ? parseLogbook(raw) : null;
      if (!data) { memory = empty(); problem = 'damaged'; return { data: memory, error: problem }; }
      return { data, error: null };
    } catch {
      memory = empty(); problem = 'storage';
      return { data: memory, error: problem };
    }
  }
  function tell() { for (const fn of [...listeners]) { try { fn(); } catch { /* a view's fault is its own */ } } }
  function save(data) {
    if (memory) { memory = data; tell(); return { ok: true, saved: false }; }
    const raw = JSON.stringify(data);
    if (raw.length > LOG_LIMITS.chars) return { ok: false, reason: 'full' };
    try {
      const s = store();
      if (!s) throw new Error('no storage');
      s.setItem(LOGBOOK_KEY, raw);
    } catch { memory = data; problem = 'storage'; tell(); return { ok: true, saved: false }; }
    tell();
    return { ok: true, saved: true };
  }

  /**
   * Note one thing done in `year`: kind (LOG_KINDS), id, and the words to show for it. A second
   * note of the same id keeps the first day and counts it (`n`), and takes the latest title.
   */
  function note(year, kind, id, title = '') {
    const y = String(year ?? '').slice(0, 4);
    if (!YEAR_RE.test(y) || !LOG_KINDS.includes(kind) || !validId(id)) return { ok: false, reason: 'invalid' };
    const { data } = load();
    const row = data.years[y];
    const list = row?.[kind] ?? {};
    const was = own(list, id) ? list[id] : null;
    if (!was && !row && Object.keys(data.years).length >= LOG_LIMITS.years) return { ok: false, reason: 'full' };
    if (!was && Object.keys(list).length >= LOG_LIMITS.perKind) return { ok: false, reason: 'full' };
    const entry = { d: was?.d ?? today(), t: clip(title) || was?.t || '', n: (was?.n ?? 0) + 1 };
    const next = { ...data, years: { ...data.years, [y]: { ...(row ?? {}), [kind]: { ...list, [id]: entry } } } };
    const r = save(next);
    return r.ok ? { ok: true, added: !was } : r;
  }

  /** Post a Recognition (a trek finished, say). Idempotent by id. */
  function award(a) {
    const one = normalAward(a, today);
    if (!one) return { ok: false, reason: 'invalid' };
    const { data } = load();
    if (own(data.awards, one.id)) return { ok: true, added: false, award: { ...data.awards[one.id] } };
    if (Object.keys(data.awards).length >= LOG_LIMITS.awards) return { ok: false, reason: 'full' };
    const r = save({ ...data, awards: { ...data.awards, [one.id]: one } });
    return r.ok ? { ok: true, added: true, award: { ...one } } : r;
  }

  return {
    note, award,
    /** One year's own records: { arrived, inspected, story, read, ride }, each id → { d, t, n } (copies). */
    year(year) {
      const row = load().data.years[logYear(year)] ?? {};
      return Object.fromEntries(LOG_KINDS.map((k) => [k, Object.fromEntries(Object.entries(row[k] ?? {}).map(([id, e]) => [id, { ...e }]))]));
    },
    /** The years it holds records for. */
    years() { return Object.keys(load().data.years).sort(); },
    /** Every Recognition, oldest first. */
    awards() { return Object.values(load().data.awards).map((a) => ({ ...a })).sort((a, b) => String(a.at).localeCompare(String(b.at))); },
    /** Forget one year (its Recognitions stay). */
    clearYear(year) {
      const { data } = load();
      const years = { ...data.years };
      delete years[String(year)];
      return save({ ...data, years });
    },
    /** Replace a damaged saved copy with an empty one: only when the visitor asks. */
    reset() { memory = null; problem = null; return save(empty()); },
    get error() { return load().error; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Take awards posted as `chicago4d:logbook` events on `target`; returns the way to stop. */
    listen(target = globalThis) {
      const on = (e) => { const d = e?.detail; if (d?.award) award(d.award); };
      target?.addEventListener?.(LOGBOOK_EVENT, on);
      return () => target?.removeEventListener?.(LOGBOOK_EVENT, on);
    },
  };
}

/** The page's one Log book. */
export const logbook = createLogbook();

// ---- reading the records other modules keep ------------------------------------------ //
// Each reader takes the storage and a year, and answers null where there is nothing to read
// (or it cannot be read). They read only: the Log book never writes another module's key.

const getRaw = (storage, key) => { try { return storage?.getItem?.(key) ?? null; } catch { return null; } };
const parse = (raw) => { try { return JSON.parse(raw); } catch { return null; } };

/** The Jaunt daybook's key for a scene (jaunt-journal.js createJournal). */
export const daybookKey = (year) => (String(year) === '1835' ? 'c4d.daybook.v1' : `c4d.daybook.v1.${year}`);

/** Keepsakes of finished jaunts in `year`: [{ jaunt, title, text, family }]. */
export function readDaybook(storage, year) {
  const saved = parse(getRaw(storage, daybookKey(year)));
  if (!saved || saved.schema_version !== 1 || !Array.isArray(saved.keepsakes)) return [];
  return saved.keepsakes.filter((e) => e && typeof e.jaunt === 'string' && typeof e.title === 'string')
    .map((e) => ({ jaunt: e.jaunt, title: clip(e.title), text: clip(e.text, 400), family: String(e.family ?? '') }));
}

/** The photo hunt's record for `year`, as photo-hunt.js keeps it: { day, placed, skipped } or null. */
export function readHunt(storage, year, set) {
  if (!set?.storageKey) return null;
  const saved = parse(getRaw(storage, set.storageKey));
  if (!saved || !Array.isArray(saved.answers) || typeof saved.day !== 'string') return null;
  const placed = saved.answers.filter((a) => a && a.skipped === false).length;
  const skipped = saved.answers.filter((a) => a && a.skipped === true).length;
  return { day: saved.day, placed, skipped, total: Object.keys(set.pictures ?? {}).length };
}

/**
 * One year as the Log book shows it. `metFound` is met-found.js's store; `huntSet` the year's
 * photo hunt set (or null). Places and people are the union of what each record holds, each
 * once, with the earliest day and every way it was reached.
 */
export function gatherYear(year, { log = logbook, metFound = null, storage = local(), huntSet = null } = {}) {
  const y = logYear(year);
  const mine = log.year(y);
  const mf = metFound?.year?.(y) ?? { met: {}, found: {} };
  const earlier = (a, b) => (!a ? b : !b ? a : a < b ? a : b);
  const places = new Map();
  const place = (id, how, day, title = '') => {
    const p = places.get(id) ?? { id, day: null, title: '', how: [] };
    p.day = earlier(p.day, day); if (title && !p.title) p.title = title;
    if (!p.how.includes(how)) p.how.push(how);
    places.set(id, p);
  };
  for (const [id, day] of Object.entries(mf.found ?? {})) place(id, 'found', day);
  for (const [id, e] of Object.entries(mine.arrived)) place(id, 'arrived', e.d, e.t);
  for (const [id, e] of Object.entries(mine.inspected)) place(id, 'inspected', e.d, e.t);
  const people = new Map();
  const person = (id, how, day, title = '') => {
    const p = people.get(id) ?? { id, day: null, title: '', how: [] };
    p.day = earlier(p.day, day); if (title && !p.title) p.title = title;
    if (!p.how.includes(how)) p.how.push(how);
    people.set(id, p);
  };
  for (const [id, day] of Object.entries(mf.met ?? {})) person(id, 'met', day);
  for (const [id, e] of Object.entries(mine.story)) person(id, 'story', e.d, e.t);
  const byDay = (a, b) => String(a.day).localeCompare(String(b.day)) || String(a.title || a.id).localeCompare(String(b.title || b.id));
  const list = (o) => Object.entries(o).map(([id, e]) => ({ id, day: e.d, title: e.t, n: e.n })).sort(byDay);
  return {
    year: y,
    places: [...places.values()].sort(byDay),
    people: [...people.values()].sort(byDay),
    jaunts: readDaybook(storage, y),
    hunt: readHunt(storage, y, huntSet),
    read: list(mine.read),
    rides: list(mine.ride),
    awards: log.awards().filter((a) => a.year === y),
  };
}

/** True when a gathered year holds anything at all. */
export const yearHasAny = (g) => !!(g.places.length || g.people.length || g.jaunts.length || g.read.length
  || g.rides.length || g.awards.length || (g.hunt && (g.hunt.placed || g.hunt.skipped)));

/** The years with anything in them, plus `current` (always first in the list it answers). */
export function yearsWithRecords({ log = logbook, metFound = null, storage = local(), current = null, huntSetOf = () => null } = {}) {
  const out = new Set(current ? [logYear(current)] : []);
  for (const y of LOG_YEARS) {
    const g = gatherYear(y, { log, metFound, storage, huntSet: huntSetOf(y) });
    if (yearHasAny(g)) out.add(y);
  }
  for (const y of log.years()) out.add(y);
  return [...out].sort((a, b) => (a === logYear(current) ? -1 : b === logYear(current) ? 1 : a.localeCompare(b)));
}
