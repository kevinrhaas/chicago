// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * street-knots.js — T-4322 (People H37, "make groups respond to one another"): in the templated
 * towns (1835's and 1871's, data/humans/inside_<year>.json `routines`), people out talking at
 * their doors at the same hour stand together in a knot and talk as one company.
 *
 * Before, a span of those towns' days that says "a word with the neighbours at the door", "a pipe
 * at the door with the neighbours", "talking with customers at the door" or "noon, with the other
 * boys on the walk" names no knot (the routines are shared by thousands; a knot is a place and a
 * company). human-days.js played each such talk as a pair chat with one more of the person's own
 * household (startSocial), or, with nobody free, sent them back indoors; the planned knots that
 * stand a company in a ring and play its turns (group-talk.js) were written only for 1812's and
 * 1904's named people. So no standing talk of three or more ever formed in 1835 or 1871, though
 * at an evening hour hundreds of their people are out at their doors within a few metres of each
 * other.
 *
 * Now, for the hour on the scene's clock, everyone out on such a talk is put with whoever else is
 * out on one within reach_m (single linkage, as human-days.js planDay puts a company together);
 * a crowd of fewer than min_n is left to the pair chat as before; a larger one is cut, along its
 * length, into knots of min_n to max_n neighbours (sizes as even as they can be), each standing in
 * a ring about its middle (the caller's `ring`: human-days.js ringAbout, the 1812 knots' ring),
 * their middles apart_m apart at least, every place clear (the caller's `clear`: nobody's ring
 * place is in a building or over a wall; a turned ring is tried, and one whose place is still
 * blocked is left out). Each member stays stay_s (seeded, their own) and then goes back in, one
 * by one, so a knot thins and breaks up rather than standing the whole hour; one left alone goes
 * in after alone_s. Their talk is group-talk.js's (turns, an addressee, nods one at a time).
 *
 * Everything is seeded by the members' ids: the same hour gives the same knots on every load,
 * wherever the visitor stands (tools/test_group_pace_knots.mjs). Pure: imports nothing (handed
 * to human-days.js by main.js as `streetKnots`). This is invented incidental behaviour (liberty
 * L-human-life-3402): who stood with whom at a door is not recorded; where and when each person
 * is out, and that they talk there, stays their routine's.
 */

export const STREET_KNOT = Object.freeze({
  reach_m: 6,          // out talking this near another (human-days.js GROUP_M) is one crowd
  min_n: 3,            // a knot's fewest (two are the pair chat human-days.js already plays)
  max_n: 6,            // and most (group-talk.js splits it into conversations of two to four)
  apart_m: 3.2,        // two knots cut from one crowd stand their middles this far apart at least
  turns: 8,            // a ring turned this many ways looking for every place clear
  stay_s: [55, 150],   // how long each one stays in the knot before going in
  alone_s: 6,          // one left alone in their knot goes in after this
  spot_min_m: 0.62,    // two places of different knots never nearer (human-spacing.js MIN_M)
});

/** FNV-1a into mulberry32 (as group-talk.js's). */
function seeded(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashOf = (s) => Math.floor(seeded(s)() * 0xffffffff).toString(36);

/** Sizes of `n` cut into parts of min..max, as even as they can be (7 -> 4 + 3, 13 -> 5 + 4 + 4). */
export function partSizes(n, { min_n = STREET_KNOT.min_n, max_n = STREET_KNOT.max_n } = {}) {
  if (n < min_n) return [];
  const k = Math.ceil(n / max_n), base = Math.floor(n / k), extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

/** The crowds of `rows` ([{ e, n }]): lists of indexes, each within reach_m of another (single linkage). */
function crowdsOf(rows, reach) {
  const cells = new Map(), key = (e, n) => `${Math.floor(e / reach)},${Math.floor(n / reach)}`;
  rows.forEach((r, i) => { const k = key(r.e, r.n); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  const seen = new Uint8Array(rows.length), out = [];
  for (let s = 0; s < rows.length; s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    const group = [s];
    for (let g = 0; g < group.length; g++) {
      const a = rows[group[g]], ce = Math.floor(a.e / reach), cn = Math.floor(a.n / reach);
      for (let de = -1; de <= 1; de++) for (let dn = -1; dn <= 1; dn++) {
        for (const j of cells.get(`${ce + de},${cn + dn}`) ?? []) {
          if (seen[j] || Math.hypot(rows[j].e - a.e, rows[j].n - a.n) > reach) continue;
          seen[j] = 1; group.push(j);
        }
      }
    }
    out.push(group.sort((x, y) => x - y));
  }
  return out;
}

/** The long axis of a crowd ({e, n} unit): its spread's; for one standing on a point, along their
 *  doors (square to the way they face at them). */
function axisOf(members) {
  const me = members.reduce((s, r) => s + r.e, 0) / members.length, mn = members.reduce((s, r) => s + r.n, 0) / members.length;
  let see = 0, snn = 0, sen = 0;
  for (const r of members) { const de = r.e - me, dn = r.n - mn; see += de * de; snn += dn * dn; sen += de * dn; }
  if (see + snn > 0.25 * members.length) {
    const th = 0.5 * Math.atan2(2 * sen, see - snn);
    return { e: Math.cos(th), n: Math.sin(th) };
  }
  let se = 0, sn = 0;
  for (const r of members) { const h = ((Number(r.heading_deg) || 0) * Math.PI) / 180; se += Math.sin(h); sn += Math.cos(h); }
  const h = Math.atan2(se, sn) + Math.PI / 2;
  return { e: Math.sin(h), n: Math.cos(h) };
}

/**
 * The knots of the people out talking now. `rows`: [{ person, e, n, heading_deg }] (each out on a
 * talk span with no knot of its own). `ring(centre, ids, key)` → [{ e, n, heading_deg }] places
 * about `centre`, one an id; `clear(a, b)` → whether one may stand at b, walked to from a.
 * Returns a Map person → { knot, ids, centre: {e, n}, spot: {e, n, heading_deg}, stay_s }.
 */
export function streetKnots(rows, { ring, clear = () => true, P = STREET_KNOT } = {}) {
  const out = new Map();
  if (typeof ring !== 'function' || !Array.isArray(rows)) return out;
  const list = rows.filter((r) => r && r.person != null && Number.isFinite(r.e) && Number.isFinite(r.n))
    .map((r) => ({ ...r, person: String(r.person) }))
    .sort((a, b) => (a.person < b.person ? -1 : a.person > b.person ? 1 : 0));
  // Every place given, by 1 m cell, so no two knots' places meet.
  const taken = new Map(), cell = (e, n) => `${Math.floor(e)},${Math.floor(n)}`;
  const near = (q) => {
    const ce = Math.floor(q.e), cn = Math.floor(q.n);
    for (let de = -1; de <= 1; de++) for (let dn = -1; dn <= 1; dn++) {
      for (const o of taken.get(`${ce + de},${cn + dn}`) ?? []) if (Math.hypot(o.e - q.e, o.n - q.n) < P.spot_min_m) return true;
    }
    return false;
  };
  for (const crowd of crowdsOf(list, P.reach_m)) {
    if (crowd.length < P.min_n) continue;
    const members = crowd.map((i) => list[i]);
    const ax = axisOf(members);
    const me = members.reduce((s, r) => s + r.e, 0) / members.length, mn = members.reduce((s, r) => s + r.n, 0) / members.length;
    const along = (r) => (r.e - me) * ax.e + (r.n - mn) * ax.n;
    members.sort((a, b) => along(a) - along(b) || (a.person < b.person ? -1 : a.person > b.person ? 1 : 0));
    const parts = [];
    let i = 0;
    for (const size of partSizes(members.length, P)) { parts.push(members.slice(i, i + size)); i += size; }
    // Each knot about its own people's middle; cut from one crowd, their middles apart_m apart
    // along its length at least (a household of eight out at one door is two knots before it).
    let centres = parts.map((p) => ({ e: p.reduce((s, r) => s + r.e, 0) / p.length, n: p.reduce((s, r) => s + r.n, 0) / p.length }));
    const tight = centres.some((c, j) => j && Math.hypot(c.e - centres[j - 1].e, c.n - centres[j - 1].n) < P.apart_m);
    if (tight) centres = parts.map((_, j) => { const s = (j - (parts.length - 1) / 2) * P.apart_m; return { e: me + ax.e * s, n: mn + ax.n * s }; });
    parts.forEach((part, j) => {
      const centre = centres[j];
      const middle = { e: me, n: mn };
      if (parts.length > 1 && !clear(middle, centre)) return;
      const ids = part.map((r) => r.person).sort();
      const knot = `street:${hashOf(ids.join('|'))}:${ids.length}`;
      let best = null;
      for (let turn = 0; turn < P.turns; turn++) {
        const spots = ring(centre, ids, turn ? `${knot}:${turn}` : knot);
        const ok = ids.map((_, k) => !!spots[k] && Number.isFinite(spots[k].e) && clear(centre, spots[k])
          && !near(spots[k]));
        const n = ok.filter(Boolean).length;
        if (!best || n > best.n) best = { spots, ok, n };
        if (n === ids.length) break;
      }
      const kept = ids.filter((_, k) => best.ok[k]);
      if (kept.length < 2) return;
      const has = ids.length === kept.length ? ids : kept;
      ids.forEach((id, k) => {
        if (!best.ok[k]) return;
        const s = best.spots[k];
        const c = cell(s.e, s.n);
        if (!taken.has(c)) taken.set(c, []);
        taken.get(c).push(s);
        const r = seeded(`stay:${knot}:${id}`);
        out.set(id, { knot, ids: has, centre: { e: centre.e, n: centre.n },
          spot: { e: s.e, n: s.n, heading_deg: Number.isFinite(s.heading_deg) ? s.heading_deg : 0 },
          stay_s: P.stay_s[0] + (P.stay_s[1] - P.stay_s[0]) * r(), alone_s: P.alone_s });
      });
    });
  }
  return out;
}
