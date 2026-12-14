// T-4083: the business placer. A shop block's rooms are furnished and dressed for the trade its
// card gives it, and the floors over a small shop are its keeper's home (or a hotel's or a
// boarding house's chambers), from the trades table (interiors/library/trades-<year>.json).
//
//   businessOf(facts, trades)     the trade a building keeps, from what the page knows of it:
//                                 facts { firm (its sign's firm's directory trade), sign (the
//                                 trade its sign letters), listed / estimated (an occupancy
//                                 trade key), upstairs (firms listed upstairs, a count) }, read in
//                                 the order its building card reads them. Answers { trade,
//                                 source: 'firm' | 'listed' | 'sign' | 'estimated', upstairs }
//                                 or null.
//   placeBusiness(plan, business, trades, { kit })
//                                 a copy of the plan whose rooms carry `use`: { trade, furnishing,
//                                 dressing, above? } where the table gives one, and `business` on
//                                 the plan. The rooms keep their kinds (their walls, ceilings and
//                                 finishes); furnish.mjs and dress.mjs read `use` before the kind.
//   tradeOfWords(text, trades)    a sign's words (as its board letters them) read into a trade.
//   shopTrade(shops, id)          a shop block's trade in the compact index tools/
//                                 build_interior_shops.mjs writes from the occupancy layer.
//
// Pure: no three.js, no file access, so it runs in node, a worker or the page.

export const BUSINESS = 'business/1';

const compiled = new WeakMap();
function wordsOf(trades) {
  if (!compiled.has(trades)) compiled.set(trades, (trades.words ?? []).map(([t, re]) => [t, new RegExp(re)]));
  return compiled.get(trades);
}

/** A sign's trade words read into a trade of the table, or null. */
export function tradeOfWords(text, trades) {
  const t = String(text ?? '').toUpperCase().replace(/&/g, ' AND ');
  if (!t.trim()) return null;
  for (const [trade, re] of wordsOf(trades)) if (re.test(t) && trades.trades[trade]) return trade;
  return null;
}

/**
 * The trade a building keeps, read as its card reads it (city-context.js): a sign's firm first,
 * then the directory's listing at the building, then the sign's own trade, then the estimate.
 */
export function businessOf(facts, trades) {
  if (!facts || !trades?.trades) return null;
  const upstairs = facts.upstairs ?? 0;
  const firm = tradeOfWords(facts.firm, trades);
  if (firm) return { trade: firm, source: 'firm', upstairs };
  if (facts.listed && trades.trades[facts.listed]) return { trade: facts.listed, source: 'listed', upstairs };
  const sign = tradeOfWords(facts.sign, trades);
  if (sign) return { trade: sign, source: 'sign', upstairs };
  if (facts.estimated && trades.trades[facts.estimated]) return { trade: facts.estimated, source: 'estimated', upstairs };
  return null;
}

/**
 * The plan with its rooms put to the business's use. The street floor's rooms take the trade's
 * recipe for their kind; over a small shop with no firm listed upstairs, the trade's `above`
 * (home, lodging) furnishes the upper rooms of the kinds it names: the first (the largest of
 * the first floor up) as the family's sitting room, the rest as chambers. A room the table says
 * nothing of keeps its kind's own furnishing.
 */
export function placeBusiness(plan, business, trades, { kit = null } = {}) {
  const spec = business && trades?.trades?.[business.trade];
  if (!plan || !spec) return plan;
  const rooms = (plan.rooms ?? []).map((r) => ({ ...r }));
  for (const r of rooms) {
    if (r.level !== 0) continue;
    const recipe = spec.rooms?.[r.kind];
    if (recipe) r.use = { trade: business.trade, furnishing: [...recipe.furnishing], dressing: recipe.dressing ?? null };
  }
  const above = spec.above ? trades.above?.[spec.above] : null;
  const fits = above && !(business.upstairs > 0)
    && (!above.kits || (kit && above.kits.includes(kit)));
  if (fits) {
    const kinds = new Set(above.kinds ?? []);
    const upper = rooms.filter((r) => r.level > 0 && kinds.has(r.kind) && !r.part);
    const area = (r) => {
      let s = 0;
      const p = r.polygon;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
      return Math.abs(s) / 2;
    };
    const lowest = Math.min(...upper.map((r) => r.level));
    const first = above.first ? upper.filter((r) => r.level === lowest).sort((a, b) => area(b) - area(a) || (a.id < b.id ? -1 : 1))[0] : null;
    for (const r of upper) {
      const recipe = r === first ? above.first : above.rest;
      r.use = { trade: business.trade, above: spec.above, furnishing: [...recipe.furnishing], dressing: recipe.dressing ?? null };
    }
  }
  return { ...plan, rooms, business: { by: BUSINESS, trade: business.trade, source: business.source ?? null, above: fits ? spec.above : null } };
}

/**
 * The business a plan records (plan.business, as placeBusiness wrote it) as placeBusiness takes it
 * again, so a plan made elsewhere (the critic's, the sign-off run's) can be put to the same use as
 * the page's: `above` is recorded, so a trade that keeps rooms above and has none had a firm upstairs.
 */
export function asRecorded(recorded, trades) {
  if (!recorded?.trade) return null;
  const spec = trades?.trades?.[recorded.trade];
  return { trade: recorded.trade, source: recorded.source ?? null, upstairs: spec?.above && !recorded.above ? 1 : 0 };
}

/**
 * A shop block's occupancy in the compact index (interiors/library/shops-<year>.json): its trade
 * key, whether the directory lists it there (`listed`) and how many firms it lists upstairs.
 * Null for a building the index does not hold.
 */
export function shopTrade(shops, id) {
  if (!shops?.trades || !id) return null;
  const pre = shops.id_prefix ?? '';
  if (!id.startsWith(pre)) return null;
  const key = ` ${id.slice(pre.length)} `;
  for (const [trade, ids] of Object.entries(shops.trades)) {
    if (!ids.includes(key)) continue;
    return { trade, listed: (shops.listed ?? '').includes(key), upstairs: shops.upstairs?.[id.slice(pre.length)] ?? 0 };
  }
  return null;
}

/**
 * The compact shop index (interiors/library/shops-<year>.json) from the occupancy layer: every shop
 * block (a kit the shop planner plans) the layer gives a use, its id (less the common prefix)
 * listed under its trade, in a space-separated string per trade so the page holds a few hundred
 * kilobytes of text and no map of ten thousand rows. `listed` the ones the directory lists there;
 * `upstairs` how many firms it lists upstairs. tools/build_interior_shops.mjs writes it.
 */
export function shopsIndex({ occupancy, buildings, shopKits, year, source }) {
  const keys = Object.keys(occupancy.trades ?? {});
  const kitOf = new Map(buildings.map((b) => [b.id, b.kit]));
  const rows = occupancy.fillers.filter((r) => shopKits.has(kitOf.get(r[0]))).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let pre = rows[0]?.[0] ?? '';
  for (const r of rows) while (!r[0].startsWith(pre)) pre = pre.slice(0, -1);
  const trades = {}, upstairs = {};
  let listed = ' ';
  for (const [id, t, kind, , up] of rows) {
    const k = id.slice(pre.length);
    trades[keys[t]] = (trades[keys[t]] ?? ' ') + k + ' ';
    if (kind === 'L') listed += k + ' ';
    if (up?.length) upstairs[k] = up.length;
  }
  return { schema: 'interior-shops/1', year, ticket: 'T-4083', source,
    note: 'Generated by tools/build_interior_shops.mjs from the occupancy layer: each shop block\'s trade (business.mjs shopTrade). Do not edit.',
    id_prefix: pre, shops: rows.length, trades: Object.fromEntries(Object.entries(trades).sort()), listed, upstairs };
}

/** What the page knows of a building, as businessOf reads it: its sign plan and its occupancy. */
export function factsOf({ sign = null, shop = null } = {}) {
  return {
    firm: sign?.firm ? (sign.firm.trade ?? sign.firm.heading ?? null) : null,
    sign: sign?.trade ?? null,
    listed: shop?.listed ? shop.trade : null,
    estimated: shop && !shop.listed ? shop.trade : null,
    upstairs: (shop?.upstairs ?? 0) || (sign?.upper ? 1 : 0),
  };
}
