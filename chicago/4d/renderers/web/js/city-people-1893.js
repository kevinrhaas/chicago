// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-people-1893.js — people on the walks of an 1893 city district on a July day (T-4935).
 *
 * The district's `walkers` (tools/build_district_contexts_1893.py) are lengths of sidewalk in its own
 * frame, each with the number of people about. They wear the fair visitors' clothes, drawn by the
 * crowd. Who they are, how many, and where each one goes are reconstructions
 * (L-1893-districts-fabric-4935); nobody here is a named person.
 */
import { CITY_DRESS } from './fair-people-1893.js';
import { placed } from './city-places-1893.js';

const pick = (i, k) => { const x = Math.sin(i * 91.17 + k * 47.31) * 43758.5453; return x - Math.floor(x); };

export function createCityPeople1893(hour, district) {
  const people = [], { outing, worker, children } = CITY_DRESS, yards = district.id.includes('stock_yards');
  const add = (key, [asset_id, dress], at, more = {}) => people.push({ person: `${district.id}-${key}`, asset_id, role: 'visitor', at, far: true, wholeNear: true,
    ...(dress ? { dress_of: 'pa1904_' + dress } : {}), ...more });
  const dressFor = (i) => (pick(i, 1) < (yards ? 0.6 : 0.22) ? [worker] : outing[Math.floor(pick(i, 2) * outing.length)]);
  let i = 0;
  for (const [w, lane] of (district.walkers ?? []).entries()) {
    const [a, b] = lane.pts, l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    const spot = (s, side) => placed(district, [a[0] + ux * s - uy * side, a[1] + uy * s + ux * side]);
    for (let k = 0; k < lane.n; k++, i++) {
      // Most walk a stretch and back; every fifth stands, some with a companion.
      const s0 = l * (k + 0.15 + 0.5 * pick(i, 3)) / lane.n, side = (pick(i, 4) - 0.5) * 0.9, head = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]) * 180 / Math.PI;
      if (k % 5 === 2) {
        const p = spot(s0, side), h = head(spot(0, 0), spot(1, 0)) + (pick(i, 5) > 0.5 ? 90 : -90) * pick(i, 6);
        add(`stand-${w}-${k}`, dressFor(i), { e: p[0], n: p[1], heading_deg: h });
        if (pick(i, 7) > 0.4) { const q = spot(Math.min(l, s0 + 0.95), side); add(`with-${w}-${k}`, pick(i, 8) < 0.3 && !yards ? children[k % 2] : dressFor(i + 500), { e: q[0], n: q[1], heading_deg: head(q, p) + 20 }); }
        continue;
      }
      const s1 = Math.min(l, Math.max(0, s0 + (pick(i, 9) > 0.5 ? 1 : -1) * Math.min(l * 0.6, 30 + 45 * pick(i, 10)))), p = spot(s0, side), q = spot(s1, side);
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 6) continue;
      add(`walk-${w}-${k}`, dressFor(i), { e: p[0], n: p[1], heading_deg: head(p, q) }, { activity: 'walk', kind: 'stroll', path: [p, q], returnPath: [q, p], pace: 0.95 + 0.4 * pick(i, 11) });
    }
  }
  return {
    people, assetIds: [...new Set(people.map((p) => p.asset_id))],
    outdoors(v, within, limit) {
      const h = hour() ?? 9.25;
      if (h < 6 || h >= 23) return [];
      const share = h < 7.5 || h >= 21 ? 0.35 : 1, found = [];
      for (const [k, p] of people.entries()) {
        if (pick(k, 12) > share) continue;
        let { e, n } = p.at;
        if (p.path) { const [[x0, y0], [x1, y1]] = p.path, dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((v.e - x0) * dx + (v.n - y0) * dy) / (dx * dx + dy * dy))); e = x0 + dx * t; n = y0 + dy * t; }
        const d = Math.hypot(v.e - e, v.n - n);
        if (d <= within) found.push({ ...p, d, minute: h * 60 });
      }
      return found.sort((a, b) => a.d - b.d).slice(0, limit);
    },
  };
}
