/**
 * pack-items.js — the Pack: things the visitor picks up in town and can use (T-4118, Kevin's
 * testing notes, 2026-12-09: "collect things in your pack and use them").
 *
 * SCOPE OF THE FIRST VERSION. A small set per year, each a real kind of thing the year had and
 * each tied to a record the project already holds, picked up from something in the scene
 * through the Nearby menu (a "Take …" row), or handed over on arrival where no seller is placed:
 *   1835  a copy of The Chicago American (27 June) or The Chicago Democrat (1 July), at each
 *         paper's own office, where its posted sheet is (data/readables/1835.json); Use: read
 *         the lines the project holds of it. A plan of the town (Thompson's 1830 plat), handed
 *         over on arrival; Use: open the Map.
 *   1871  a newspaper from the news depot Edwards' 1871 directory lists (McNally & Co., 81
 *         Dearborn); the project holds none of that issue's words, so it says so, and offers
 *         the one Tribune item posted in town. Edwards' 1871 directory, at a bookseller's or
 *         stationer's the directory lists; Use: Go to › Businesses. A city map (Mitchell's 1870
 *         plan), handed over on arrival or at Rufus Blanchard's, map publisher; Use: the Map.
 *   1893  five cents for the Moving Sidewalk (T-4407), handed over on arrival: "Fare, five cents"
 *         (Flinn's Official Guide, pp. 171-172; the pier's own FARE 5 CENTS board). Paid once a
 *         boarding, never again for crossing between its platforms. Use: Go to › Stops.
 *   1904  a city map (Talbot's 1904 map), handed over on arrival; Use: the Map.
 *   1812  nothing yet: no seller or record of a thing to carry is placed in that town.
 *         Five cents for the horse cars (T-4170), handed over on arrival: the fare the city's
 *         1858 horse-railway ordinance set as the most a ride could cost "for any distance" (Sec. 6,
 *         printed in Blair v. Chicago, 201 U.S. 400), still the bound under the 1865 act. Use: find
 *         a car stop (Go to › Stops). The conductor takes it when the visitor boards a horse car
 *         (main.js, on boarding), and the next arrival hands over another. It is a fare, not a
 *         ticket: no record read shows what ticket, if any, a rider was given in 1871. An omnibus
 *         ride is not paid from it (Parmelee's fare is in no record read).
 * Rides themselves go in the Log book.
 * Left for later: giving or trading items, items that change what a person says, more items
 * as more sellers are placed.
 *
 * Which shop a thing came from, and that it could be had there that week, is ours: a seller of
 * that trade at that address is listed in the year's directory, and nothing more is claimed.
 * Kept in this browser only, per year; nothing is sent anywhere.
 */
import { t } from './strings/index.js';
import './strings/pack.js';

export const PACK_KEY = 'chicago4d.pack.v1';
/** How near a posted paper must be to take a copy (metres): the readables' own reading reach. */
export const PAPER_M = 6;
/** How near a listed shop's front must be (metres): across its sidewalk. */
export const SHOP_M = 12;

const BOOKS = /^(booksellers?|stationers?)(\s+and\s+stationers)?$/i;

/**
 * The items. `given: 'arrival'` is handed over when the visitor lands; `readable` is taken
 * beside that posted sheet; `trade` at a listed shop of that trade; `uses` what it does:
 *   map         opens the Map app
 *   businesses  opens Go to on its Businesses filter
 *   read        opens the readable's reader card
 *   reading     shows the item's own reading in the Pack, and the year's posted newspaper
 *   stops       opens Go to on its Stops filter (T-4170)
 * `spent`: what uses the item up ('horse-car', 'moving-sidewalk': boarding one, main.js).
 */
export const ITEMS = Object.freeze({
  'paper-american-1835': { year: '1835', readable: 'american_1835_06_27', uses: ['read'] },
  'paper-democrat-1835': { year: '1835', readable: 'democrat_1835_07_01', uses: ['read'] },
  'plat-1830': { year: '1835', given: 'arrival', uses: ['map'], source: 'thompson_plat_1830' },
  'paper-1871': { year: '1871', trade: /^news depots?$/i, uses: ['reading'] },
  'directory-1871': { year: '1871', trade: BOOKS, uses: ['businesses'], source: 'edwards_chicago_directory_1871' },
  'map-1871': { year: '1871', given: 'arrival', trade: /^map publishers?$/i, uses: ['map'], source: 'mitchell_1870_chicago_map' },
  'fare-1871': { year: '1871', given: 'arrival', uses: ['stops'], spent: 'horse-car', source: 'blair_v_chicago_1906_horse_railway_fares' },
  'fare-1893': { year: '1893', given: 'arrival', uses: ['stops'], spent: 'moving-sidewalk', source: 'flinn_1893_official_guide' },
  'map-1904': { year: '1904', given: 'arrival', uses: ['map'], source: 'talbot_1904_railroad_map' },
});
/** Match the complete scene ID. The Moving Sidewalk is on the fair pier, never downtown. */
export const itemsOf = (year) => Object.keys(ITEMS).filter((id) => ITEMS[id].year === String(year));
/** An item's words: { title, about, take }. */
export function itemWords(id) {
  const k = `pack.item.${id.replace(/-/g, '')}`;
  return { title: t(`${k}.title`), about: t(`${k}.about`), take: t(`${k}.take`), reading: t(`${k}.reading`) };
}

const YEAR_RE = /^\d{4}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const local = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const today = () => { const d = new Date(); const two = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/** The stored shape: { version: 1, years: { '1871': { 'map-1871': { d, from } } } }; else null. */
export function parsePack(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || data.version !== 1 || !data.years || typeof data.years !== 'object' || Array.isArray(data.years)) return null;
  for (const [y, row] of Object.entries(data.years)) {
    if (!YEAR_RE.test(y) || !row || typeof row !== 'object' || Array.isArray(row)) return null;
    for (const [id, e] of Object.entries(row)) {
      if (!Object.hasOwn(ITEMS, id) || ITEMS[id].year !== y || !e || !DAY_RE.test(e.d) || typeof e.from !== 'string') return null;
    }
  }
  return data;
}

/** The pack store. `error`: null, 'storage' (this visit only) or 'damaged' (left as it was). */
export function createPack({ storage = local, day = today } = {}) {
  const listeners = new Set();
  const store = () => { try { return typeof storage === 'function' ? storage() : storage; } catch { return null; } };
  let memory = null, problem = null;
  function load() {
    if (memory) return { data: memory, error: problem };
    try {
      const s = store();
      if (!s) { memory = { version: 1, years: {} }; problem = 'storage'; return { data: memory, error: problem }; }
      const raw = s.getItem(PACK_KEY);
      if (raw == null) return { data: { version: 1, years: {} }, error: null };
      const data = String(raw).length < 100000 ? parsePack(raw) : null;
      if (!data) { memory = { version: 1, years: {} }; problem = 'damaged'; return { data: memory, error: problem }; }
      return { data, error: null };
    } catch { memory = { version: 1, years: {} }; problem = 'storage'; return { data: memory, error: problem }; }
  }
  function save(data) {
    if (memory) memory = data;
    else {
      try { const s = store(); if (!s) throw new Error('no storage'); s.setItem(PACK_KEY, JSON.stringify(data)); }
      catch { memory = data; problem = 'storage'; }
    }
    for (const fn of [...listeners]) { try { fn(); } catch { /* a view's fault is its own */ } }
  }
  const api = {
    /** The items held in `year`: [{ id, d, from }] in the catalogue's order. */
    held(year) {
      const row = load().data.years[String(year)] ?? {};
      return itemsOf(year).filter((id) => Object.hasOwn(row, id)).map((id) => ({ id, ...row[id] }));
    },
    has(id) { const it = ITEMS[id]; return !!it && Object.hasOwn(load().data.years[it.year] ?? {}, id); },
    /** Put an item in the pack; `from` says where it came from. Answers whether it was added. */
    add(id, from = '') {
      const it = ITEMS[id];
      if (!it || api.has(id)) return false;
      const { data } = load();
      save({ version: 1, years: { ...data.years, [it.year]: { ...(data.years[it.year] ?? {}), [id]: { d: day(), from: String(from).slice(0, 160) } } } });
      return true;
    },
    /** Leave an item behind. */
    drop(id) {
      const it = ITEMS[id];
      if (!it || !api.has(id)) return false;
      const { data } = load();
      const row = { ...(data.years[it.year] ?? {}) };
      delete row[id];
      save({ version: 1, years: { ...data.years, [it.year]: row } });
      return true;
    },
    /** Arrival hands over the year's `given: 'arrival'` items not yet held: the ids added. */
    arrive(year) {
      return itemsOf(year).filter((id) => ITEMS[id].given === 'arrival' && api.add(id, t('pack.from.arrival')));
    },
    reset() { memory = null; problem = null; save({ version: 1, years: {} }); },
    get error() { return load().error; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}

export const pack = createPack();

const near = (e, n, at, reach) => Array.isArray(at) && Number.isFinite(at[0]) && Number.isFinite(at[1])
  && Math.hypot(at[0] - e, at[1] - n) <= reach;

/**
 * What can be taken where the visitor stands: [{ item, title, detail, from, d }], nearest first,
 * one offer per item and none for an item already held.
 * @param {object} o
 * @param {string} o.year
 * @param {number} o.e  @param {number} o.n
 * @param {Array} [o.readables]   data/readables/<year>.json's rows (with `at_enu`)
 * @param {Array} [o.businesses]  Go to's directory rows (directory-businesses-1871.js)
 * @param {(id: string) => boolean} [o.has]
 */
export function offersAt({ year, e, n, readables = [], businesses = [], has = () => false }) {
  if (!Number.isFinite(e) || !Number.isFinite(n)) return [];
  const out = [];
  for (const id of itemsOf(year)) {
    if (has(id)) continue;
    const it = ITEMS[id];
    const words = itemWords(id);
    let best = null;
    if (it.readable) {
      const r = readables.find((x) => x?.id === it.readable);
      if (r && near(e, n, r.at_enu, PAPER_M)) best = { d: Math.hypot(r.at_enu[0] - e, r.at_enu[1] - n), from: t(`pack.item.${id.replace(/-/g, '')}.from`) };
    }
    if (it.trade) {
      for (const b of businesses) {
        const trade = String(b?.directory?.trade ?? '').trim();
        if (!it.trade.test(trade)) continue;
        const at = [b.e ?? b.mapE, b.n ?? b.mapN];
        if (!near(e, n, at, SHOP_M)) continue;
        const d = Math.hypot(at[0] - e, at[1] - n);
        if (!best || d < best.d) best = { d, from: [b.label, b.directory?.address].filter(Boolean).join(', ') };
      }
    }
    if (best) out.push({ item: id, title: words.take, detail: best.from, from: best.from, d: best.d });
  }
  return out.sort((a, b) => a.d - b.d);
}
