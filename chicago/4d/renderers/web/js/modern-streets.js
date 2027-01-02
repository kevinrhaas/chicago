/**
 * modern-streets.js — today's street and house number under any year (T-2741).
 *
 * The owner, 2026-10-17: "i want the current modern day map overlaid on all of them
 * 1812, 1835 and 1904 so you have the current street name/address you are at". This
 * reads data/modern/streets.json — the City of Chicago's own street centerlines,
 * clipped and projected by tools/build_modern_streets.py — and answers, for a point in
 * the scene's local metres, the street you stand on today, the corner you stand at,
 * or the house number you stand in front of.
 *
 * THE NUMBER IS READ OFF THE CITY'S OWN BLOCK RANGE, never computed from a rule of
 * thumb: Chicago is not 800 numbers a mile near the Loop (Madison to Roosevelt is 1200
 * in about a mile), so a formula off State and Madison would put Glessner House at
 * 1733 S Prairie when its door says 1800. Along a segment the number runs linearly
 * from the range's from-node to its to-node, on the side of the street you are on,
 * with that side's parity.
 *
 * Today's map is a navigation aid. Nothing in a period layer is read off it. Pure: no
 * DOM, no THREE.
 */

/** A centreline within this of you is the street you are on. */
export const ON_M = 14;
/** Within this you are near it, and a house number on it is yours. */
export const NEAR_M = 70;
const CELL = 100;

function project(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const fx = ax + t * dx, fy = ay + t * dy;
  return { t, d: Math.hypot(px - fx, py - fy), cross: dx * (py - ay) - dy * (px - ax) };
}

/** The house number at fraction `t` of a range, on a side of parity `parity`. */
export function houseNumber(from, to, t, parity) {
  if (!from && !to) return null;
  const lo = Math.min(from, to), hi = Math.max(from, to);
  let x = Math.round(from + (to - from) * t);
  const want = parity === 'O' ? 1 : 0;
  if (Math.abs(x % 2) !== want) x += x + 1 <= hi ? 1 : -1;
  return Math.max(lo, Math.min(hi, x));
}

/** "S Prairie Ave" + 1800 -> "1800 S Prairie Ave". */
export function addressText(number, name) {
  return Number.isFinite(number) || (typeof number === 'string' && number) ? `${number} ${name}` : name;
}

export function createModernStreets(doc) {
  const names = doc?.names ?? [];
  const segs = [];
  const cells = new Map();
  const key = (cx, cy) => `${cx},${cy}`;
  for (const raw of doc?.segments ?? []) {
    const [ni, axis, grid, cls, lf, lt, rf, rt, lpar, flat] = raw;
    if (!Array.isArray(flat) || flat.length < 4) continue;
    const pts = new Float32Array(flat);
    let eMin = Infinity, eMax = -Infinity, nMin = Infinity, nMax = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      eMin = Math.min(eMin, pts[i]); eMax = Math.max(eMax, pts[i]);
      nMin = Math.min(nMin, pts[i + 1]); nMax = Math.max(nMax, pts[i + 1]);
    }
    const s = {
      name: names[ni] ?? '', axis, grid, cls, lf, lt, rf, rt, lpar, pts, cum: null, box: [eMin, nMin, eMax, nMax],
    };
    const id = segs.push(s) - 1;
    for (let cx = Math.floor(eMin / CELL); cx <= Math.floor(eMax / CELL); cx++) {
      for (let cy = Math.floor(nMin / CELL); cy <= Math.floor(nMax / CELL); cy++) {
        const k = key(cx, cy);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(id);
      }
    }
  }

  /** A segment's cumulative length, so a point's fraction runs along the whole block; made the first
   *  time someone stands near it (T-4009: 12,000 of them were 2 MB of a phone's page). */
  function cumOf(s) {
    if (s.cum) return s.cum;
    const { pts } = s, cum = new Float32Array(pts.length / 2);
    for (let i = 2; i < pts.length; i += 2) cum[i / 2] = cum[i / 2 - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    return s.cum = cum;
  }

  /** Every segment within `r` metres of (e, n), nearest point first, one per name. */
  function near(e, n, r = NEAR_M) {
    const seen = new Set();
    const best = new Map();
    for (let cx = Math.floor((e - r) / CELL); cx <= Math.floor((e + r) / CELL); cx++) {
      for (let cy = Math.floor((n - r) / CELL); cy <= Math.floor((n + r) / CELL); cy++) {
        for (const id of cells.get(key(cx, cy)) ?? []) {
          if (seen.has(id)) continue;
          seen.add(id);
          const s = segs[id];
          if (e < s.box[0] - r || e > s.box[2] + r || n < s.box[1] - r || n > s.box[3] + r) continue;
          const cum = cumOf(s), length = cum[cum.length - 1];
          let hit = null;
          for (let i = 0; i + 3 < s.pts.length; i += 2) {
            const p = project(e, n, s.pts[i], s.pts[i + 1], s.pts[i + 2], s.pts[i + 3]);
            if (!hit || p.d < hit.d) {
              const along = cum[i / 2] + p.t * (cum[i / 2 + 1] - cum[i / 2]);
              hit = { d: p.d, t: length ? along / length : 0, left: p.cross > 0 };
            }
          }
          if (!hit || hit.d > r) continue;
          const prev = best.get(s.name);
          if (!prev || hit.d < prev.d) best.set(s.name, { ...hit, seg: s });
        }
      }
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }

  function numberOn(hit) {
    const s = hit.seg;
    const leftPar = s.lpar === 'O' ? 'O' : 'E';
    const rightPar = leftPar === 'O' ? 'E' : 'O';
    // Your side's range; a side with no numbers (a park, the river) lends the other's.
    const own = hit.left ? [s.lf, s.lt, leftPar] : [s.rf, s.rt, rightPar];
    const other = hit.left ? [s.rf, s.rt, rightPar] : [s.lf, s.lt, leftPar];
    const [from, to, parity] = (own[0] || own[1]) ? own : other;
    return houseNumber(from, to, hit.t, parity);
  }

  return {
    get segments() { return segs; },
    near,
    /** Whether this map reaches the point: past its edge, silence is not "no street". */
    covers(e, n) {
      const b = doc?.box_local_m;
      return !b || (e >= b[0] && e <= b[2] && n >= b[1] && n <= b[3]);
    },
    /**
     * Where you are today: `{ mode: 'corner'|'on'|'near', street, cross?, number,
     * address, distance_m }`, or null with no street within NEAR_M.
     */
    at(e, n) {
      const hits = near(e, n, NEAR_M);
      if (!hits.length) return null;
      const first = hits[0];
      const number = numberOn(first);
      const out = {
        mode: first.d <= ON_M ? 'on' : 'near',
        street: first.seg.name,
        number,
        address: number == null ? null : addressText(number, first.seg.name),
        distance_m: first.d,
      };
      const second = hits[1];
      // A court or place (class 5) is a street you can stand on, never the corner you name.
      if (out.mode === 'on' && second && second.d <= ON_M && second.seg.axis !== first.seg.axis
        && first.seg.cls !== 5 && second.seg.cls !== 5) {
        out.mode = 'corner';
        out.cross = second.seg.name;
      }
      return out;
    },
  };
}

/** "South Prairie Avenue" and "S Prairie Ave" are one street. */
export function sameStreet(a, b) {
  const key = (s) => String(s ?? '').toLowerCase()
    .replace(/\bnorth\b/g, 'n').replace(/\bsouth\b/g, 's').replace(/\beast\b/g, 'e').replace(/\bwest\b/g, 'w')
    .replace(/\bavenue\b/g, 'ave').replace(/\bstreet\b/g, 'st').replace(/\bboulevard\b/g, 'blvd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  return !!a && !!b && key(a) === key(b);
}

/**
 * Today's reading with the period lot's own number in place of the range interpolation,
 * where the scene knows the lot (where.js `number`) and it stands on the same street
 * today. The district's avenue numbers stood through the 1909 renumbering (where.js),
 * so the lot's number is its number now; interpolating the City's block range is a rule
 * of thumb that the real lots do not follow (16th to 18th on Prairie runs 1600 to 1736
 * on its lots, but 1600 to 1799 in the City's range), and puts the door of 1616 at 1644.
 */
export function withLotNumber(today, era) {
  if (!today || today.mode === 'corner' || !era?.number || !sameStreet(today.street, era.street_2026)) return today;
  return { ...today, number: era.number, address: addressText(era.number, today.street), from_lot: true };
}

/** One line of text for the readout: the corner, the house number, or the street. */
export function todayText(today, covered = true) {
  if (!today) return covered ? 'no street here today' : 'not on our map of today';
  if (today.mode === 'corner') return `${today.street} & ${today.cross}`;
  return today.address ?? today.street;
}

/** Today's streets from the data base, or null (the readout then says so and the scene is unharmed). */
/**
 * Today's centrelines carried onto the scene's ground by a year's registration
 * (today-register.js `toScene`), so today's name and number are read where the scene's
 * own ground is, and today's lines on the map run where the period streets run. Each
 * point moves; the order of a block's points, and so its house numbers, do not.
 */
export function registerSegments(doc, toScene) {
  if (!toScene || !doc?.segments) return doc;
  const segments = doc.segments.map((raw) => {
    const flat = raw[9];
    if (!Array.isArray(flat)) return raw;
    const out = new Array(flat.length);
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const [e, n] = toScene(flat[i], flat[i + 1]);
      out[i] = Math.round(e * 10) / 10; out[i + 1] = Math.round(n * 10) / 10;
    }
    const copy = raw.slice();
    copy[9] = out;
    return copy;
  });
  return { ...doc, segments };
}

/**
 * T-4164 (the low-end PC's 1871 boot): registerSegments with a breath for the page every
 * REGISTER_SLICE_MS (each point's fixed-point shift walks every control: ~0.2 s at once on a
 * fast machine). The same segments, in the same order.
 */
const REGISTER_SLICE_MS = 40;
export async function registerSegmentsAsync(doc, toScene) {
  if (!toScene || !doc?.segments) return doc;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const segments = [];
  let t0 = now();
  for (let i = 0; i < doc.segments.length; i += 8) {
    segments.push(...registerSegments({ segments: doc.segments.slice(i, i + 8) }, toScene).segments);
    if (now() - t0 > REGISTER_SLICE_MS) { await new Promise((r) => setTimeout(r, 0)); t0 = now(); }
  }
  return { ...doc, segments };
}

export async function loadModernStreets(dataBase, { toScene = null } = {}) {
  if (!dataBase) return null;
  try {
    const res = await fetch(new URL('modern/streets.json', dataBase), { cache: 'no-cache' });
    if (!res.ok) return null;
    return createModernStreets(await registerSegmentsAsync(await res.json(), toScene));
  } catch {
    return null;
  }
}
