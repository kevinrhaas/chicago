// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * saturday-fire-1871.js — T-4625: the ground the Saturday night fire of 7 October 1871 burned.
 *
 * The owner's walk audit, 2026-12-24 (finding 71-01): "the blocks west of the river near Jackson
 * and Canal Streets are flat grey slabs ... from the air they read as water". Those four blocks,
 * Clinton Street to the river and Adams Street to a quarter of a block north of Van Buren, are
 * where the fire of Saturday night, 7 October, burned (Andreas vol. 2 pp. 705-706; the fire file's
 * zone `saturday_fire`). The context city leaves them bare and the scene drew nothing on them.
 *
 * WHAT THE ACCOUNTS SAY (data/fire/1871_saturday.json `accounts`, each cited there). The mill's
 * block "was filled with lumber, sheds, outbuildings, and dwelling houses" (Andreas); "Between
 * Canal street and the river were a number of coal yards, and the extensive lumber yard of Chapin
 * & Foss. The piles of coal and lumber burned all day on Sunday, and when night set in the sky
 * reflected the brilliant light of the blazing mass below"; "The neighborhood was visited during
 * the day by thousands of persons. About one hundred families were turned out of their homes"
 * (Sheahan and Upton pp. 63-64).
 *
 * WHAT IS DRAWN, from the fire's own hour (22:30 on the Saturday) to the end of the days After the
 * fire shows, in every roam and jaunt:
 *   GROUND   the lots' earth gone to cinders and ash, and the walks and roadways through them
 *            burnt as the Great Fire's are (fire-ground.js, on the same clock);
 *   RUINS    on each lot of a street front a frame house's heap of ash with its charred sills, its
 *            brick chimney standing on a little more than half of them and fallen on the rest,
 *            sheds down to charred posts, the stumps of the lot fences;
 *   WORKS    a landmark whose middle lies on the burnt ground stands as its ruin: a brick works'
 *            broken walls and its stack, a frame one's heap;
 *   HEAPS    the coal yards' heaps between Canal Street and the river, burnt low, grey with ash and
 *            red in their crevices, and Chapin & Foss's lumber piles burnt down to charred stacks:
 *            alight and smoking through the Sunday and its night, embers and thin smoke after;
 *   PEOPLE   the Sunday's sightseers, stood along the burnt lots' street fronts looking in.
 *
 * This module is the pure part (no three.js, no DOM): the clock, the plan of what lies where
 * (seeded, the same on every device and visit) and the sightseers' grounds. saturday-fire-view.js
 * draws it; main.js wires it. Where each thing stands, how big it is and how many there are is
 * reconstructed (L-1871-saturday-fire-ground-4625); that these blocks burned, what stood on them
 * and that the coal and lumber burned on is the accounts'.
 */
import { minutesOf, hash01 } from './fire-map.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

/** The fire's hour when the data has none (Andreas: "between ten and eleven o'clock, on Saturday night"). */
export const SATURDAY_FROM = '1871-10-07T22:30';
/** The share of the Sunday's smoke the heaps keep in the days after. */
export const SMOKE_AFTER = 0.35;

/** Point in polygon ([[e, n], ...]). */
export function insidePoly(e, n, poly) {
  let res = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi || 1e-12) + xi) res = !res;
  }
  return res;
}

/** The data's clock as minutes (fire-map.js minutesOf: from 1871-10-08T00:00): { from, blazeUntil, smokeUntil, to }. */
export function saturdayClock(doc = null) {
  const c = doc?.clock ?? {};
  const m = (iso, dflt) => { const x = typeof iso === 'string' ? minutesOf(iso) : null; return Number.isFinite(x) ? x : dflt; };
  const from = m(c.from ?? doc?.zone?.burnt_at, minutesOf(SATURDAY_FROM));
  const blazeUntil = m(c.blaze_until, 1440 + 360);
  const to = m(c.to, 5 * 1440 + 1080);
  return { from, blazeUntil, smokeUntil: m(c.smoke_until, to), to };
}

/**
 * What the burnt ground is doing at `minute` (the scene's own minute, from 1871-10-08T00:00):
 *   on     the fire has been (and the scene's day is one of its days): the ruins are drawn
 *   blaze  0..1, the coal and lumber alight: full through the Sunday, out by `blaze_until`
 *   smoke  0..1, their smoke: full while they blaze, thin after, none past `smoke_until`
 *   embers 0..1, the red in the heaps' crevices
 */
export function saturdayState(clock, minute) {
  const off = { on: false, blaze: 0, smoke: 0, embers: 0 };
  if (!clock || !Number.isFinite(minute) || minute < clock.from || minute > clock.to) return off;
  // alight from the first hour; the Sunday's midnight to `blaze_until` it sinks to embers
  const sink = Math.min(1440, clock.blazeUntil);
  const blaze = minute >= clock.blazeUntil ? 0 : minute <= sink ? 1 : 1 - (minute - sink) / Math.max(1, clock.blazeUntil - sink);
  const smoke = minute > clock.smokeUntil ? 0 : Math.max(blaze, SMOKE_AFTER);
  return { on: true, blaze, smoke, embers: Math.max(blaze, 0.6 * smoke) };
}

/** The scene's minute for a day and an hour ('1871-10-08', '16:00'), or null. */
export function sceneMinute(date, hhmm) {
  if (typeof date !== 'string' || typeof hhmm !== 'string') return null;
  const m = minutesOf(`${date.slice(0, 10)}T${hhmm.slice(0, 5)}`);
  return Number.isFinite(m) ? m : null;
}

const FRONTS = Object.freeze({ n: 0, e: 1, s: 2, w: 3 });

/** A block's edge on a street: { a, b, len, ux, uy (along), ix, iy (into the block), yaw }. */
function frontEdge(block, front) {
  const P = block.local, i = FRONTS[front];
  if (!Array.isArray(P) || P.length !== 4 || i === undefined) return null;
  const a = P[i], b = P[(i + 1) % 4];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(len > 1)) return null;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const ce = (P[0][0] + P[1][0] + P[2][0] + P[3][0]) / 4, cn = (P[0][1] + P[1][1] + P[2][1] + P[3][1]) / 4;
  let ix = -uy, iy = ux;
  if ((ce - a[0]) * ix + (cn - a[1]) * iy < 0) { ix = -ix; iy = -iy; }
  return { a, b, len, ux, uy, ix, iy, yaw: Math.atan2(uy, ux) };
}

/** How far (e, n) lies inside the block from its nearest edge (m; negative outside). */
function depthIn(block, e, n) {
  const P = block.local;
  if (!insidePoly(e, n, P)) return -1;
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    best = Math.min(best, Math.abs((b[0] - a[0]) * (a[1] - n) - (a[0] - e) * (b[1] - a[1])) / len);
  }
  return best;
}

/**
 * THE PLAN: what lies where on the burnt ground, seeded from the data alone.
 *
 *   doc      data/fire/1871_saturday.json
 *   works    the landmarks whose middles lie on the burnt ground, as the view reads them:
 *            [{ id, e, n, pts: [[e, n] x4], h, frame: bool, yard: bool, stack: { e, n, r, h } | null }]
 *   isClear  (e, n, r) => false where nothing may lie (water, a deck, a track): the scene's own answer
 *
 * Returns { heaps, chimneys, timbers, posts, coal, lumber, walls, stacks, emitters, clear, census }:
 *   heaps    [{ e, n, sx, sz, h, yaw, tone }]      low mounds: 'ash' | 'char' | 'brick'
 *   chimneys [{ e, n, w, d, h, yaw }]              a frame house's brick chimney, standing alone
 *   timbers  [{ e, n, y, len, thick, yaw, tip }]   charred sills, joists and boards (y over the ground)
 *   posts    [{ e, n, h, lean, yaw }]              charred uprights and fence stumps
 *   coal     [{ e, n, r, h, yaw }]                 a coal heap burnt low
 *   lumber   [{ e, n, w, d, h, yaw }]              a lumber pile burnt down
 *   walls    [{ a, b, t, h: [..], work }]          a brick works' wall, broken, in sections along a -> b (its works' id)
 *   stacks   [{ e, n, r, h }]                      a works' stack, standing
 *   emitters [{ e, n, y, r, kind, k }]             what smokes: 'coal' | 'lumber' | 'ruin'
 *   clear    [[e, n, r], ...]                      where a person may not stand
 */
export function planSaturday(doc, { works = [], isClear = () => true } = {}) {
  const out = { heaps: [], chimneys: [], timbers: [], posts: [], coal: [], lumber: [], walls: [], stacks: [], emitters: [], clear: [] };
  if (!doc || !Array.isArray(doc.blocks)) return { ...out, census: censusOf(out) };
  const zone = doc.zone?.local ?? null;
  const lot = doc.lot ?? {};
  const frontage = lot.frontage_m ?? 7.62;
  const [sb0, sb1] = lot.setback_m ?? [6.5, 9.5];
  const [hw, hd] = lot.house_m ?? [6, 10.5];
  const stands = lot.chimney_stands ?? 0.55;
  const [ch0, ch1] = lot.chimney_h_m ?? [4.2, 7.5];
  // what is already taken: the works' footprints (with a margin), then every house and heap laid
  const taken = [];
  // a work's own plan, with a margin: inside it, or within the margin of one of its sides
  const onWorks = (e, n, r) => works.some((w) => {
    if (insidePoly(e, n, w.pts)) return true;
    for (let i = 0, j = w.pts.length - 1; i < w.pts.length; j = i++) {
      const [ax, ay] = w.pts[j], [bx, by] = w.pts[i], dx = bx - ax, dy = by - ay;
      const t = clamp(((e - ax) * dx + (n - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(e - ax - dx * t, n - ay - dy * t) < r + 2.5) return true;
    }
    return false;
  });
  // a railway track through the burnt ground (the data's `tracks`): nothing on it or beside it
  const trackM = doc.tracks?.clear_m ?? 4.5, trackLines = (doc.tracks?.lines ?? []).map((t) => t.local ?? []);
  const onTrack = (e, n, r) => trackLines.some((L) => {
    for (let i = 1; i < L.length; i++) {
      const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay;
      const t = clamp(((e - ax) * dx + (n - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(e - ax - dx * t, n - ay - dy * t) < r + trackM) return true;
    }
    return false;
  });
  const free = (e, n, r) => (!zone || insidePoly(e, n, zone)) && isClear(e, n, r) && !onWorks(e, n, r) && !onTrack(e, n, r)
    && !taken.some(([te, tn, tr]) => Math.hypot(e - te, n - tn) < r + tr);
  const take = (e, n, r, solid = true) => { taken.push([e, n, r]); if (solid) out.clear.push([e, n, r]); };
  // where nobody stands: circles along each work's long axis, covering its plan
  for (const w of works) {
    if (w.yard) continue;   // a yard's piles are set down one by one, below
    const P = w.pts, m = (i, j) => [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2];
    const s1 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), s2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
    const [a, b] = s1 >= s2 ? [m(3, 0), m(1, 2)] : [m(0, 1), m(2, 3)], half = Math.min(s1, s2) / 2, long = Math.max(s1, s2);
    const k = Math.max(1, Math.ceil(long / (half * 1.4)));
    for (let i = 0; i <= k; i++) out.clear.push([a[0] + (b[0] - a[0]) * (i / k), a[1] + (b[1] - a[1]) * (i / k), half * 1.25 + 1.5]);
  }

  const timber = (key, e, n, yaw, span, y = 0.12) => {
    const r = (k) => hash01(`sat:t:${key}:${k}`);
    out.timbers.push({ e, n, y: y + 0.25 * r('y'), len: span * (0.55 + 0.4 * r('l')), thick: 0.16 + 0.1 * r('t'),
      yaw: yaw + (r('a') - 0.5) * 0.5, tip: (r('p') - 0.5) * 0.28 });
  };
  const post = (key, e, n, h0, h1) => {
    const r = (k) => hash01(`sat:p:${key}:${k}`);
    out.posts.push({ e, n, h: lerp(h0, h1, r('h')), lean: (r('l') - 0.5) * 0.24, yaw: r('a') * Math.PI * 2 });
  };

  for (const block of doc.blocks) {
    const shares = block.lots ?? {};
    // THE STREET FRONTS: a lot every `frontage`, a house, a shed or bare ash
    for (const front of block.fronts ?? []) {
      const f = frontEdge(block, front);
      if (!f) continue;
      const count = Math.floor(f.len / frontage), lead = (f.len - count * frontage) / 2;
      for (let k = 0; k < count; k++) {
        const key = `${block.id}:${front}:${k}`, r = (s) => hash01(`sat:${key}:${s}`);
        const t = lead + (k + 0.5) * frontage;
        const fe = f.a[0] + f.ux * t, fn = f.a[1] + f.uy * t;
        const pick = r('kind');
        if (pick < (shares.house ?? 0.5)) {
          const set = lerp(sb0, sb1, r('set')), w = Math.min(hw, frontage - 1.5) * (0.85 + 0.15 * r('w')), d = lerp(hd * 0.75, hd, r('d'));
          const e = fe + f.ix * (set + d / 2), n = fn + f.iy * (set + d / 2);
          // a house is deeper than its lot is wide: two circles, its front half and its back half,
          // so the next lot's house (a lot's width off) is not turned away
          const q = d / 4, hr = w / 2;
          if (!free(e - f.ix * q, n - f.iy * q, hr) || !free(e + f.ix * q, n + f.iy * q, hr)) continue;
          take(e - f.ix * q, n - f.iy * q, hr + 0.4); take(e + f.ix * q, n + f.iy * q, hr + 0.4);
          // the house: ash and charcoal over its plan, its sills and joists charred on it
          out.heaps.push({ e, n, sx: d * 0.5, sz: w * 0.5, h: 0.32 + 0.4 * r('h'), yaw: Math.atan2(f.iy, f.ix), tone: r('tone') < 0.7 ? 'ash' : 'char' });
          const sills = 2 + Math.floor(r('sills') * 3);
          for (let j = 0; j < sills; j++) {
            const along = r(`sa${j}`) < 0.5;
            const oe = (r(`se${j}`) - 0.5) * w * 0.8, od = (r(`sd${j}`) - 0.5) * d * 0.8;
            timber(`${key}:${j}`, e + f.ux * oe + f.ix * od, n + f.uy * oe + f.iy * od, along ? f.yaw : f.yaw + Math.PI / 2, along ? w : d);
          }
          // its chimney, a third of the way back, off the middle
          const ce = e + f.ux * (r('cx') - 0.5) * w * 0.5 + f.ix * (r('cd') - 0.35) * d * 0.5;
          const cn = n + f.uy * (r('cx') - 0.5) * w * 0.5 + f.iy * (r('cd') - 0.35) * d * 0.5;
          if (r('stands') < stands) {
            out.chimneys.push({ e: ce, n: cn, w: 0.62 + 0.22 * r('cw'), d: 0.5 + 0.14 * r('cdd'), h: lerp(ch0, ch1, r('ch')), yaw: f.yaw });
          } else {
            // fallen: its brick in a heap where it came down, a stump of it left
            const fa = r('fall') * Math.PI * 2;
            out.heaps.push({ e: ce + Math.cos(fa) * 1.1, n: cn + Math.sin(fa) * 1.1, sx: 1.5 + 0.8 * r('fx'), sz: 0.8 + 0.4 * r('fz'), h: 0.4 + 0.3 * r('fh'), yaw: fa, tone: 'brick' });
            out.chimneys.push({ e: ce, n: cn, w: 0.66, d: 0.54, h: 0.7 + 1.1 * r('stump'), yaw: f.yaw });
          }
          // behind it, half the time, its shed or privy down to a patch of ash
          if (r('rear') < 0.5) {
            const back = set + d + 4 + 6 * r('rb');
            const re = fe + f.ix * back + f.ux * (r('rs') - 0.5) * 3, rn = fn + f.iy * back + f.uy * (r('rs') - 0.5) * 3;
            if (free(re, rn, 1.6)) {
              take(re, rn, 1.6, false);
              out.heaps.push({ e: re, n: rn, sx: 1.3 + 0.9 * r('rx'), sz: 1.1 + 0.7 * r('rz'), h: 0.18 + 0.2 * r('rh'), yaw: f.yaw, tone: 'char' });
              timber(`${key}:rear`, re, rn, f.yaw + r('ra') * Math.PI, 2.6);
            }
          }
          // the lot's side fence: a few of its posts left as charred stumps
          for (let j = 0, m = Math.floor(r('fence') * 4); j < m; j++) {
            const dd = set + (d + 8) * r(`fd${j}`), side = (r('fside') < 0.5 ? -1 : 1) * frontage / 2;
            post(`${key}:f${j}`, fe + f.ux * side + f.ix * dd, fn + f.uy * side + f.iy * dd, 0.35, 1.3);
          }
          // one house in six still smokes a little
          if (r('smoke') < 0.16) out.emitters.push({ e, n, y: 0.4, r: 1.2, kind: 'ruin', k: 0.35 });
        } else if (pick < (shares.house ?? 0.5) + (shares.shed ?? 0.25)) {
          const set = lerp(sb0, sb1 + 5, r('set')), sw = 2.4 + 1.6 * r('w'), sd = 3 + 2.4 * r('d');
          const e = fe + f.ix * (set + sd / 2), n = fn + f.iy * (set + sd / 2);
          if (!free(e, n, Math.max(sw, sd) / 2)) continue;
          take(e, n, Math.max(sw, sd) / 2 + 0.3);
          out.heaps.push({ e, n, sx: sd * 0.5, sz: sw * 0.5, h: 0.2 + 0.24 * r('h'), yaw: Math.atan2(f.iy, f.ix), tone: 'char' });
          timber(`${key}:a`, e, n, f.yaw + r('ta') * Math.PI, sd);
          if (r('tb') < 0.6) timber(`${key}:b`, e + (r('tx') - 0.5) * 1.4, n + (r('ty') - 0.5) * 1.4, f.yaw + Math.PI / 2, sw);
          // a shed's corner posts stand longest
          for (let j = 0, m = Math.floor(r('posts') * 3); j < m; j++) {
            const sx = (j % 2 ? 1 : -1) * sw / 2, sy = (j < 2 ? -1 : 1) * sd / 2;
            post(`${key}:c${j}`, e + f.ux * sx + f.ix * sy, n + f.uy * sx + f.iy * sy, 0.9, 2.3);
          }
        }
      }
    }
    // THE BACKS OF THE LOTS: sheds and outbuildings, lumber and (between Canal Street and the river) coal
    const back = block.back ?? {};
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [e, n] of block.local) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    const fronted = new Set(block.fronts ?? []);
    const deepEnough = (e, n, r) => {
      if (depthIn(block, e, n) < r + 3) return false;
      for (const front of fronted) {
        const f = frontEdge(block, front);
        if (f && (e - f.a[0]) * f.ix + (n - f.a[1]) * f.iy < 25 + r) return false;
      }
      return true;
    };
    const scatter = (kind, want, radius, make) => {
      for (let k = 0, laid = 0; laid < want && k < want * 14; k++) {
        const r = (s) => hash01(`sat:${block.id}:${kind}:${k}:${s}`);
        const e = lerp(e0, e1, r('e')), n = lerp(n0, n1, r('n')), rad = radius(r);
        if (!deepEnough(e, n, rad) || !free(e, n, rad + 1.5)) continue;
        take(e, n, rad + 0.6);
        make(e, n, rad, r, `${block.id}:${kind}:${k}`);
        laid++;
      }
    };
    const [cr0, cr1] = doc.coal?.radius_m ?? [5, 8.5], [chh0, chh1] = doc.coal?.height_m ?? [1.3, 2.4];
    scatter('coal', back.coal ?? 0, (r) => lerp(cr0, cr1, r('r')), (e, n, rad, r) => {
      const h = lerp(chh0, chh1, r('h'));
      out.coal.push({ e, n, r: rad, h, yaw: r('a') * Math.PI * 2 });
      out.emitters.push({ e, n, y: h * 0.7, r: rad * 0.45, kind: 'coal', k: 1 });
    });
    const [pm0, pm1] = doc.lumber_yard?.pile_m ?? [5.5, 11], [ph0, ph1] = doc.lumber_yard?.height_m ?? [0.7, 1.7];
    scatter('lumber', back.lumber ?? 0, () => pm1 / 2, (e, n, rad, r, key) => {
      const h = lerp(ph0, ph1, r('h')), yaw = (r('a') < 0.5 ? 0 : Math.PI / 2) + (r('j') - 0.5) * 0.12;
      out.lumber.push({ e, n, w: 2.4 + 1.2 * r('w'), d: lerp(pm0, pm1, r('d')), h, yaw });
      for (let j = 0; j < 3; j++) timber(`${key}:${j}`, e + (r(`x${j}`) - 0.5) * 2.4, n + (r(`y${j}`) - 0.5) * 2.4, yaw + Math.PI / 2 + (r(`a${j}`) - 0.5) * 0.9, 5, h * 0.7);
      out.emitters.push({ e, n, y: h, r: 2.2, kind: 'lumber', k: 0.8 });
    });
    scatter('sheds', back.sheds ?? 0, (r) => 1.6 + 1.6 * r('r'), (e, n, rad, r, key) => {
      out.heaps.push({ e, n, sx: rad * (0.9 + 0.5 * r('x')), sz: rad * (0.7 + 0.4 * r('z')), h: 0.2 + 0.3 * r('h'), yaw: r('a') * Math.PI, tone: 'char' });
      timber(`${key}:a`, e, n, r('ta') * Math.PI, rad * 2);
      timber(`${key}:b`, e + (r('tx') - 0.5) * rad, n + (r('ty') - 0.5) * rad, r('tb') * Math.PI, rad * 1.6);
      for (let j = 0, m = Math.floor(r('posts') * 3); j < m; j++) post(`${key}:${j}`, e + (r(`px${j}`) - 0.5) * rad * 2, n + (r(`py${j}`) - 0.5) * rad * 2, 0.8, 2.2);
    });
  }

  // THE WORKS standing on the burnt ground: a yard's piles burnt down, a frame works' heap, a brick
  // works' broken walls with what fell inside and before them, its stack left standing
  for (const w of works) {
    const P = w.pts, r = (s) => hash01(`sat:works:${w.id}:${s}`);
    const ax = P[1][0] - P[0][0], ay = P[1][1] - P[0][1], bx = P[3][0] - P[0][0], by = P[3][1] - P[0][1];
    const L1 = Math.hypot(ax, ay), L2 = Math.hypot(bx, by), yaw = Math.atan2(ay, ax);
    const at = (u, v) => [P[0][0] + ax * u + bx * v, P[0][1] + ay * u + by * v];
    if (w.yard) {
      // Chapin & Foss's piles: rows across the yard, each burnt down to a charred stack
      const want = doc.lumber_yard?.piles ?? 18, cols = Math.max(1, Math.round(Math.min(L1, L2) / 12)), rows = Math.ceil(want / cols);
      const acrossLong = L2 >= L1;
      const [pm0, pm1] = doc.lumber_yard?.pile_m ?? [5.5, 11], [ph0, ph1] = doc.lumber_yard?.height_m ?? [0.7, 1.7];
      for (let k = 0; k < cols * rows && k < want; k++) {
        const c = k % cols, rw = Math.floor(k / cols);
        const u = acrossLong ? (c + 0.5) / cols : (rw + 0.5) / rows, v = acrossLong ? (rw + 0.5) / rows : (c + 0.5) / cols;
        const [e, n] = at(u + (r(`ju${k}`) - 0.5) * 0.04, v + (r(`jv${k}`) - 0.5) * 0.02);
        if (!isClear(e, n, 3)) continue;
        const h = lerp(ph0, ph1, r(`h${k}`)), d = Math.min(lerp(pm0, pm1, r(`d${k}`)), (acrossLong ? L1 / cols : L2 / cols) - 2.5);
        const pyaw = (acrossLong ? yaw : yaw + Math.PI / 2) + (r(`a${k}`) - 0.5) * 0.1;
        out.lumber.push({ e, n, w: Math.min(3.6, (acrossLong ? L2 / rows : L1 / rows) - 1.6) * (0.8 + 0.2 * r(`w${k}`)), d, h, yaw: pyaw });
        out.clear.push([e, n, d / 2]);
        for (let j = 0; j < 2; j++) timber(`${w.id}:${k}:${j}`, e + (r(`x${k}${j}`) - 0.5) * d * 0.6, n + (r(`y${k}${j}`) - 0.5) * 2, pyaw + (r(`t${k}${j}`) - 0.5) * 0.8, d * 0.7, h * 0.75);
        if (r(`smoke${k}`) < 0.75) out.emitters.push({ e, n, y: h, r: d * 0.3, kind: 'lumber', k: 1 });
      }
      continue;
    }
    if (w.frame) {
      out.heaps.push({ e: w.e, n: w.n, sx: L1 * 0.46, sz: L2 * 0.46, h: 0.5 + 0.5 * r('h'), yaw, tone: 'char' });
      for (let j = 0; j < 6; j++) { const [e, n] = at(0.15 + 0.7 * r(`u${j}`), 0.15 + 0.7 * r(`v${j}`)); timber(`${w.id}:${j}`, e, n, yaw + (r(`a${j}`) - 0.5) * 2.2, Math.min(L1, L2) * 0.8, 0.3); }
      for (let j = 0; j < 4; j++) { const [e, n] = at(j % 2, j < 2 ? 0 : 1); if (r(`post${j}`) < 0.6) post(`${w.id}:${j}`, e, n, 1.2, 3.2); }
      if (r('smoke') < 0.7) out.emitters.push({ e: w.e, n: w.n, y: 0.6, r: 2, kind: 'ruin', k: 0.5 });
      continue;
    }
    // brick: each wall in sections, its top broken (high at the corners, where walls brace each other)
    const H = Math.max(4, w.h ?? 8);
    for (let s = 0; s < 4; s++) {
      const a = P[s], b = P[(s + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(2, Math.round(len / 3.2)), h = [];
      const gap = r(`gap${s}`) < 0.45 ? Math.floor(r(`gapat${s}`) * n) : -1;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, corner = Math.pow(Math.abs(2 * t - 1), 1.6);
        const share = clamp(0.16 + 0.5 * corner + 0.42 * (hash01(`sat:wall:${w.id}:${s}:${Math.floor(k / 2)}`) - 0.35) + 0.16 * (r(`k${s}:${k}`) - 0.5), 0.06, 0.92);
        h.push(k === gap ? 0.5 + 0.6 * r(`gh${s}`) : H * share);
      }
      out.walls.push({ a: [a[0], a[1]], b: [b[0], b[1]], t: 0.42, h, work: w.id });
      // what fell outward lies along the wall's foot
      const me = (a[0] + b[0]) / 2, mn = (a[1] + b[1]) / 2;
      const ox = me - w.e, oy = mn - w.n, ol = Math.hypot(ox, oy) || 1;
      out.heaps.push({ e: me + (ox / ol) * 1.3, n: mn + (oy / ol) * 1.3, sx: len * (0.3 + 0.12 * r(`ox${s}`)), sz: 1.5 + 0.9 * r(`oz${s}`), h: 0.6 + 0.7 * r(`oh${s}`), yaw: Math.atan2(b[1] - a[1], b[0] - a[0]), tone: 'brick' });
    }
    // the floors and roof fallen in
    out.heaps.push({ e: w.e, n: w.n, sx: L1 * 0.4, sz: L2 * 0.4, h: 1.1 + 1.2 * r('in'), yaw, tone: 'brick' });
    for (let j = 0; j < 7; j++) { const [e, n] = at(0.18 + 0.64 * r(`u${j}`), 0.18 + 0.64 * r(`v${j}`)); timber(`${w.id}:${j}`, e, n, yaw + (r(`a${j}`) - 0.5) * 2.6, Math.min(L1, L2) * 0.9, 0.8 + 0.9 * r(`y${j}`)); }
    if (w.stack) out.stacks.push({ e: w.stack.e, n: w.stack.n, r: w.stack.r, h: w.stack.h });
    out.emitters.push({ e: w.e, n: w.n, y: 1.2, r: Math.min(L1, L2) * 0.25, kind: 'ruin', k: 0.7 });
  }
  return { ...out, census: censusOf(out) };
}

function censusOf(p) {
  return { heaps: p.heaps.length, chimneys: p.chimneys.length, timbers: p.timbers.length, posts: p.posts.length, coal: p.coal.length,
    lumber: p.lumber.length, walls: p.walls.length, stacks: p.stacks.length, emitters: p.emitters.length };
}

/**
 * THE SIGHTSEERS' GROUNDS (fire-refuges.js layRefuge reads each): a strip along every street
 * front of the burnt blocks, just inside the lot line, its people looking into the block.
 * [{ id, local, per_m2, look_deg, hours, kind, hold_share }]
 */
export function sightseerGrounds(doc) {
  const S = doc?.sightseers;
  if (!S || !Array.isArray(doc.blocks)) return [];
  const [d0, d1] = S.strip_m ?? [0.6, 5];
  const out = [];
  for (const block of doc.blocks) {
    for (const front of block.fronts ?? []) {
      const f = frontEdge(block, front);
      if (!f) continue;
      // held back from the block's corners, where the next front's strip begins
      const t0 = d1 + 1, t1 = f.len - d1 - 1;
      if (t1 - t0 < 6) continue;
      const pt = (t, d) => [f.a[0] + f.ux * t + f.ix * d, f.a[1] + f.uy * t + f.iy * d];
      out.push({ id: `saturday:${block.id}:${front}`, local: [pt(t0, d0), pt(t1, d0), pt(t1, d1), pt(t0, d1)],
        per_m2: S.per_m2 ?? 0.03, look_deg: ((Math.atan2(f.ix, f.iy) * 180) / Math.PI + 360) % 360,
        hours: S.hours ?? [], kind: 'sightseer', hold_share: S.hold_share ?? 0 });
    }
  }
  return out;
}

/** Whether a landmark's middle lies on the burnt ground (the data's `works.rule`). */
export function onBurntGround(doc, e, n) {
  const poly = doc?.zone?.local;
  return Array.isArray(poly) && poly.length >= 3 && insidePoly(e, n, poly);
}
