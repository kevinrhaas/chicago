/** T-4623. The South Side's hospitals and homes on 1 July 1933: the eight Michael Reese
 * buildings, Mercy Hospital and St. Joseph's Home (the old Soldiers' Home). Plans, storeys and
 * heights are in tools/south_landmarks_1933.py and tools/care_1933.py; the pictures behind each
 * front, and what is estimated, are in docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md.
 *
 * Every wall is a grid of cells, one to a bay and storey, so no pane or band lies over another
 * face. The masonry, the sash, the reveals and the carving are drawn in the fragment shader in
 * metres, and Light gets the same fronts as Full: it drops the projecting sills, balusters and
 * brackets. One opaque mesh and one draw call to a building. */
import * as THREE from 'three';
import { declarations as southGLSL, varying as southVarying, uniforms as southNight } from './south-walls-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const BRICK = 1, ASHLAR = 2, WINDOW = 3, ARCHED = 4, DOOR = 5, TAR = 6, SLATE = 7, PLAIN = 8,
  CONCRETE = 9, MEDALLION = 10, LATTICE = 11, DENTIL = 12;
// How a window is dressed: two sashes to an opening, a stone head, dark sash, two lights
// over two, steel lights, and the home's tan hoods. Added together.
const PAIR = 1, STONE_HEAD = 2, DARK = 4, TWO_LIGHT = 8, STEEL = 16, TAN = 32;
const lime = 0xcbbfa8, limeDark = 0xb3a78f, slate = 0x59626a, tar = 0x55514c, copper = 0x4d4a44;

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const inside = (ring, x, y) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) odd = !odd;
  }
  return odd;
};

export function createCustom(building, ground, confidence, detail, access = {}) {
  const light = detail === 'light';
  const pos = [], nor = [], col = [], hosp = [], win = [], color = new THREE.Color();
  const heights = building.parts.flatMap(p => p.pts).map(([e, n]) => ground(e, n));
  const datum = Math.max(...heights), foot = Math.min(...heights) - datum - .4;

  // Corners are given counter-clockwise as seen from outside: [e, n, y].
  function face(points, tint, kind, style = 0, seed = 0, cell = null) {
    const [a, b, c] = points;
    const u = [b[0] - a[0], b[2] - a[2], a[1] - b[1]], v = [c[0] - a[0], c[2] - a[2], a[1] - c[1]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    color.setHex(tint);
    for (let i = 1; i < points.length - 1; i++) for (const k of [0, i, i + 1]) {
      const p = points[k];
      pos.push(p[0], datum + p[2], -p[1]);
      nor.push(n[0] / l, n[1] / l, n[2] / l);
      col.push(color.r, color.g, color.b);
      hosp.push(kind, seed, style);
      if (cell) win.push(cell.at[k][0], cell.at[k][1], cell.hw, cell.hh); else win.push(0, 0, 0, 0);
    }
  }
  // A frame on the wall a to b of a counter-clockwise plan: t along it, d out from it.
  function frame(a, b, part) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const at = (t, d, y) => [a[0] + u[0] * t + u[1] * d, a[1] + u[1] * t - u[0] * d, y];
    return { a, len, part, at, xy: (t, d) => at(t, d, 0).slice(0, 2) };
  }
  const frames = part => part.pts.map((a, i, r) => frame(a, r[(i + 1) % r.length], part));
  // How high a neighbouring wing stands against this wall at t: no window opens into it.
  function against(f, t) {
    const [x, y] = f.xy(t, .4);
    return Math.max(-9, ...building.parts.filter(p => p !== f.part && inside(p.pts, x, y)).map(p => p.height_m));
  }
  const wall = (f, t0, t1, y0, y1, tint, kind, d = 0, style = 0) => {
    if (t1 - t0 > .01 && y1 - y0 > .01) face([f.at(t0, d, y0), f.at(t1, d, y0), f.at(t1, d, y1), f.at(t0, d, y1)], tint, kind, style);
  };
  // A projecting course: front, top, soffit and the two ends. It has no back, so nothing of it
  // shows from behind its wall (the dashes over Michael Reese were the backs of sills).
  function course(f, t0, t1, y0, y1, d, tint = lime, kind = PLAIN, back = 0, style = 0) {
    wall(f, t0, t1, y0, y1, tint, kind, d, style);
    face([f.at(t0, d, y1), f.at(t1, d, y1), f.at(t1, back, y1), f.at(t0, back, y1)], tint, PLAIN);
    face([f.at(t0, back, y0), f.at(t1, back, y0), f.at(t1, d, y0), f.at(t0, d, y0)], tint, PLAIN);
    face([f.at(t0, back, y0), f.at(t0, d, y0), f.at(t0, d, y1), f.at(t0, back, y1)], tint, PLAIN);
    face([f.at(t1, d, y0), f.at(t1, back, y0), f.at(t1, back, y1), f.at(t1, d, y1)], tint, PLAIN);
  }
  const block = (f, t0, t1, d0, d1, y0, y1, tint, kind = PLAIN) => {
    course(f, t0, t1, y0, y1, d1, tint, kind, d0);
    wall({ at: (t, d, y) => f.at(t0 + t1 - t, d, y) }, t0, t1, y0, y1, tint, kind, d0);
  };
  // One cell of wall with an opening in it. The brick round it is the wall's own.
  function opening(f, t0, t1, y0, y1, o) {
    const { hw, sill, head, kind = WINDOW, style = 0, tint, d = 0, tc = (t0 + t1) / 2 } = o;
    const hh = (head - sill) / 2, yc = (head + sill) / 2, seed = .001 + .998 * hash(f.at(tc, 0, 0)[0], f.at(tc, 0, 0)[1] + yc * 3.7);
    face([f.at(t0, d, y0), f.at(t1, d, y0), f.at(t1, d, y1), f.at(t0, d, y1)], tint, kind, style, seed,
      { hw, hh, at: [[t0 - tc, y0 - yc], [t1 - tc, y0 - yc], [t1 - tc, y1 - yc], [t0 - tc, y1 - yc]] });
    if (!light && kind !== DOOR && hw > .3 && d === 0) {
      const tone = style & TAN ? 0xb39a70 : lime;
      const l = tc - hw - .1, r = tc + hw + .1, y = sill;
      face([f.at(l, .1, y - .15), f.at(r, .1, y - .15), f.at(r, .1, y), f.at(l, .1, y)], tone, PLAIN);
      face([f.at(l, .1, y), f.at(r, .1, y), f.at(r, 0, y), f.at(l, 0, y)], tone, PLAIN);
      face([f.at(l, 0, y - .15), f.at(r, 0, y - .15), f.at(r, .1, y - .15), f.at(l, .1, y - .15)], tone, PLAIN);
    }
  }
  // Door cases are set down before their wall, which then opens no window behind them.
  const cases = [];
  const behind = (f, t, hw, sill) => cases.some(c => c.a === f.a && Math.abs(c.t - t) < c.w / 2 + hw && sill < c.h);
  // A storey of equal bays between t0 and t1.
  function storey(f, t0, t1, y0, y1, bays, o) {
    const w = (t1 - t0) / bays;
    for (let i = 0; i < bays; i++) {
      const a = t0 + i * w;
      if (against(f, a + w / 2) > o.sill + .3 || behind(f, a + w / 2, Math.min(o.hw, w / 2 - .28), o.sill)) wall(f, a, a + w, y0, y1, o.tint, o.wall ?? BRICK);
      else opening(f, a, a + w, y0, y1, { ...o, hw: Math.min(o.hw, w / 2 - .28) });
    }
  }
  function roof(pts, y, tint = tar, kind = TAR) {
    for (const t of THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(...p)), [])) {
      const p = t.map(i => [...pts[i], y]);
      const turn = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
      face(turn > 0 ? p : [p[0], p[2], p[1]], tint, kind);
    }
  }
  const letters = signWriter(0, { light, vertex(p, y, tint) { sign.push([[p[0], p[1], y], tint]); } });
  const sign = [];
  function name(f, text, t, y, size, width, d) {
    letters({ xy: f.xy }, text, t - width / 2, y, size, 0x3a352d, { width, gap: size * .28, depth: .015, frontOffset: d, inlay: true, radius: .055 });
    for (let i = 0; i < sign.length; i += 3) face([sign[i][0], sign[i + 1][0], sign[i + 2][0]], sign[i][1], PLAIN);
    sign.length = 0;
  }
  // A stone door case, one step up, with the name over it where a picture shows one.
  function entrance(f, t, { w = 3.4, h = 4, hw = .95, d = .4, label, width, size = .3, lamps = true }) {
    const l = t - w / 2, r = t + w / 2, head = label ? h - .95 : h - .5;
    cases.push({ a: f.a, t, w, h });
    course(f, l - .12, r + .12, h - .3, h, d + .14, lime);
    opening(f, l, r, -.1, h - .3, { hw, sill: .15, head, kind: DOOR, style: 0, tint: lime, d });
    for (const [a, b, c, e] of [[l, 0, l, d], [r, d, r, 0]]) face([f.at(a, b, foot), f.at(c, e, foot), f.at(c, e, h - .3), f.at(a, b, h - .3)], lime, ASHLAR);
    wall(f, l, r, foot, -.1, lime, ASHLAR, d);
    course(f, l - .3, r + .3, foot, .15, d + .75, limeDark, ASHLAR, d);
    if (label) name(f, label, t, h - .78, size, width, d);
    if (lamps && !light) for (const s of [-1, 1]) block(f, t + s * (hw + .32) - .1, t + s * (hw + .32) + .1, d, d + .24, 2, 2.55, copper);
  }
  // Sarah Morris: the iron balconies of the private rooms.
  function balcony(f, t, y, w) {
    const k = 6, ring = Array.from({ length: k + 1 }, (_, i) => { const q = Math.PI * i / k; return [t - w / 2 * Math.cos(q), .95 * Math.sin(q)]; });
    face([f.at(ring[k][0], 0, y), f.at(ring[0][0], 0, y), ...ring.slice(1, k).map(([a, d]) => f.at(a, d, y))], copper, PLAIN);
    face([f.at(ring[0][0], 0, y - .14), f.at(ring[k][0], 0, y - .14), ...ring.slice(1, k).reverse().map(([a, d]) => f.at(a, d, y - .14))], copper, PLAIN);
    const band = (y0, y1, z) => {
      for (let i = 0; i < k; i++) {
        const [p, q] = [ring[i], ring[i + 1]];
        face([f.at(p[0], p[1], y0), f.at(q[0], q[1], y0), f.at(q[0], q[1], y1), f.at(p[0], p[1], y1)], z, PLAIN);
      }
    };
    band(y - .14, y, copper); band(y + .98, y + 1.05, copper);
    for (let i = 0; i < k; i++) for (let j = 0; j < (light ? 1 : 4); j++) {
      const s = j / (light ? 1 : 4), [p, q] = [ring[i], ring[i + 1]], x = p[0] + s * (q[0] - p[0]), d = p[1] + s * (q[1] - p[1]);
      const g = .016, h = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / h * g, dd = (q[1] - p[1]) / h * g;
      face([f.at(x - dx, d - dd, y), f.at(x + dx, d + dd, y), f.at(x + dx, d + dd, y + 1), f.at(x - dx, d - dd, y + 1)], copper, PLAIN);
    }
  }

  /** The common front: a stone base, a deeper ground storey under a string course, equal storeys,
   * a cornice and a brick parapet with a stone coping. `skip` leaves a stretch to the caller. */
  function ward(part, o) {
    const H = part.height_m, tint = parseInt(part.wall.slice(1), 16), n = o.storeys;
    const base = o.base ?? .9, top = H - (o.parapet ?? 1.1), frieze = o.frieze ?? 0;
    const upper = n > 1 ? (top - frieze - base - (o.first ?? 0)) / (n - 1) : 0;
    const first = n > 1 ? (o.first ?? (top - frieze - base) / n) : top - frieze - base;
    const pitch = n > 1 ? (o.first ? upper : first) : 0;
    for (const [i, f] of frames(part).entries()) {
      const spec = o.faces?.[i] ?? {};
      const bays = f.len < 2.2 ? 0 : Math.max(1, Math.round((spec.bays ?? f.len / o.bay)));
      const put = (y0, y1, p) => (bays ? storey(f, 0, f.len, y0, y1, bays, { hw: o.hw, tint, style: o.style ?? 0, ...p }) : wall(f, 0, f.len, y0, y1, tint, BRICK));
      if (o.cellar && bays) { wall(f, 0, f.len, foot, .1, lime, ASHLAR); put(.1, base, { hw: o.hw * .8, sill: base * .3, head: base - .35, tint: lime, wall: ASHLAR, style: DARK }); }
      else wall(f, 0, f.len, foot, base, lime, ASHLAR);
      for (let k = 0; k < n; k++) {
        const y0 = base + (k ? first + (k - 1) * pitch : 0), h = k ? pitch : first;
        put(y0, y0 + h, { sill: y0 + (o.low ?? .85), head: y0 + h - (o.over ?? .42), kind: o.kind ?? WINDOW, ...(k ? {} : o.ground) });
        // The raised brick courses under each row of sills in the hospital's postcard.
        if (o.courses && k > 1 && !light) course(f, 0, f.len, y0 + .5, y0 + .62, .05, tint, BRICK);
      }
      if (frieze) put(top - frieze, top, { hw: .3, sill: top - frieze * .62, head: top - frieze * .62 + .6, style: DARK });
      wall(f, 0, f.len, top, H - .05, tint, BRICK);
      if (against(f, f.len / 2) > H - 2) continue;
      if (n > 1 && o.string !== false) course(f, -.12, f.len + .12, base + first - .16, base + first + .18, .14, lime);
      if (frieze) course(f, -.1, f.len + .1, top - frieze - .12, top - frieze + .12, .12, o.courseTint ?? lime);
      if (o.cornice !== 0) {
        const d = o.cornice ?? .3;
        wall(f, 0, f.len, top - .34, top - .02, lime, DENTIL, .05, 4);
        course(f, -d, f.len + d, top - .02, top + .2, d, lime);
      }
      course(f, -.1, f.len + .1, H - .1, H + .18, .1, lime, PLAIN, -.34);
      face([f.at(f.len + .1, -.34, H - .1), f.at(-.1, -.34, H - .1), f.at(-.1, -.34, H + .18), f.at(f.len + .1, -.34, H + .18)], lime, PLAIN);
    }
    roof(part.pts, H - .05);
    return { base, first, pitch, top, frieze, tint, H };
  }

  const at = [...building.parts];
  // The 1920s blocks: concrete frames in brick, sash in pairs, a stone base.
  const modern = { base: 1, bay: 3.7, hw: 1.08, style: PAIR + STONE_HEAD, parapet: 1.3 };
  const draw = {
    michael_reese_hospital_1933: () => {
      // The Curt Teich card (Library of Congress) taken from the 29th and Ellis corner: six rows of
      // single sash over a stone base, a heavy course over the ground storey, thin courses at the
      // sills, small square lights in the frieze, a pale coping, and in the court between the
      // splayed wings a three-bay pavilion with carved panels over a stone porch.
      const part = at[0], court = frames(part)[2];
      entrance(frames(part)[7], 24, { w: 3.2 });
      cases.push({ a: court.a, t: court.len / 2, w: 9.4, h: 4.95 });
      const m = ward(part, { storeys: 6, base: 1, first: 4, bay: 2.75, hw: .58, frieze: 2.5, parapet: 1, courses: true, cornice: .22, faces: { 2: { bays: 7 } } });
      const f = court, c = f.len / 2, l = c - 3.5, y0 = m.base + m.first, y1 = m.top - m.frieze;
      for (let j = 0; j < 3; j++) for (let k = 0; k < 5; k++) {
        const t0 = l + .35 + j * 2.1, y = y0 + k * m.pitch;
        opening(f, t0, t0 + 2.1, y + .75, y + m.pitch, { hw: .62, sill: y + .95, head: y + m.pitch - .15, tint: m.tint, d: .06 });
        wall(f, t0, t0 + 2.1, y, y + .75, lime, k ? MEDALLION : PLAIN, .06);
      }
      for (let j = 0; j < 4; j++) course(f, l + j * 2.1, l + j * 2.1 + .7, y0, y1, .42, m.tint, BRICK);
      wall(f, l - .1, l + 7.1, y1 + .15, m.top - .4, 0xb58d43, LATTICE, .12);
      course(f, l - .3, l + 7.3, m.top - .4, m.top - .1, .3, lime); course(f, l - .3, l + 7.3, y1 - .15, y1 + .15, .46, lime);
      // The porch: four square piers, dark doors behind, the name on the lintel.
      const w = 4.5, d = 1.1;
      course(f, c - w - .2, c + w + .2, 4.55, 4.95, d + .25, lime);
      course(f, c - w, c + w, 3.35, 4.55, d, lime, ASHLAR);
      name(f, 'MICHAEL REESE HOSPITAL', c, 3.75, .42, 7.2, d);
      for (const s of [-1, -.36, .36, 1]) block(f, c + s * (w - .4) - .4, c + s * (w - .4) + .4, .5, d, .15, 3.35, lime, ASHLAR);
      for (let j = 0; j < 3; j++) opening(f, c - w + j * 3, c - w + (j + 1) * 3, .15, 3.35, { hw: 1, sill: .15, head: 3, kind: j === 1 ? DOOR : WINDOW, style: DARK, tint: lime, d: .07 });
      course(f, c - w - .4, c + w + .4, foot, .15, d + .5, limeDark, ASHLAR);
    },
    sarah_morris_hospital_1933: () => {
      // The photograph in Gordon's history of the hospital: pale rough brick over a tall stone
      // base, single sash, a string course over the ground storey, iron balconies to the top-floor
      // rooms, a deep bracketed cornice and a high plain parapet. Its door stood on a cut corner
      // that the insurance sheet's outline does not show; it is set beside the corner here.
      const [, , , , north, west] = frames(at[0]);
      entrance(north, north.len - 2.6, { w: 4.6, h: 5.6, hw: 1.05, d: .55, label: 'SARAH MORRIS HOSPITAL', width: 3.5, size: .27 });
      const m = ward(at[0], { storeys: 4, base: 2.2, cellar: true, first: 3.9, bay: 2.55, hw: .55, parapet: 1.9, cornice: .55, faces: { 4: { bays: 11 } } });
      ward(at[1], { ...modern, storeys: 2, first: 4 });
      const y = m.base + m.first + 2 * m.pitch + .32;
      for (const [f, list] of [[north, [2, 4, 5, 7, 8]], [west, [1, 2, 6, 7, 11, 12]]]) {
        const bays = f === north ? 11 : Math.round(f.len / 2.55), w = f.len / bays;
        for (const i of list) balcony(f, (i + .5) * w, y, 2);
      }
      for (let k = 1; k < 4; k++) balcony(north, north.len - 2.6, m.base + m.first + (k - 1) * m.pitch + .32, 2.9);
    },
    reese_surgical_building_1933: () => {
      entrance(frames(at[0])[3], 10.25, { label: 'SURGICAL BUILDING', width: 3.3, size: .24, w: 4.2, h: 4.4 });
      ward(at[0], { ...modern, storeys: 3, first: 4.4 });
    },
    reese_nurses_school_1933: () => {
      entrance(frames(at[0])[2], 19.5, { label: 'SCHOOL FOR NURSES', width: 3.3, size: .24, w: 4.2, h: 4.4 });
      entrance(frames(at[1])[2], 13.3, {});
      ward(at[0], { ...modern, storeys: 7, first: 4.2 }); ward(at[1], { ...modern, storeys: 8, first: 4.2 }); ward(at[2], { ...modern, storeys: 8, first: 4.2 });
      ward(at[3], { ...modern, storeys: 1, base: .9, bay: 4, hw: 1.1, kind: ARCHED, low: .9, over: .55, style: STONE_HEAD + DARK });
    },
    reese_dispensary_1933: () => {
      entrance(frames(at[0])[0], 16.9, { label: 'DISPENSARY', width: 2.4, size: .26, w: 4, h: 4.3 });
      ward(at[0], { ...modern, storeys: 2, first: 4.1, ground: { hw: 1.25 } });
    },
    meyer_house_1933: () => {
      entrance(frames(at[0])[4], 13, { label: 'MEYER HOUSE', width: 2.5, size: .26, w: 4, h: 4.3 });
      ward(at[0], { ...modern, storeys: 5, first: 4.2 });
    },
    reese_hahnemann_home_1933: () => {
      const old = { base: 1.1, bay: 2.5, hw: .52, style: STONE_HEAD + DARK + TWO_LIGHT, parapet: .9 };
      entrance(frames(at[0])[3], 7.8, { w: 3, h: 3.6 });
      ward(at[0], { ...old, storeys: 3, frieze: 1.5, kind: ARCHED }); ward(at[1], { ...old, storeys: 2, cornice: .16 });
    },
    reese_power_house_1933: () => {
      const old = { base: .7, hw: .58, style: DARK + TWO_LIGHT, parapet: .9, cornice: .16 };
      entrance(frames(at[0])[0], 14, { w: 2.8, h: 3.3, lamps: false }); entrance(frames(at[2])[0], 27.5, { w: 4, h: 3.8, hw: 1.5, lamps: false });
      ward(at[0], { ...old, storeys: 4, bay: 2.8 });
      ward(at[1], { ...old, storeys: 3, bay: 3.1, hw: .9, style: STEEL + DARK });
      ward(at[2], { ...old, storeys: 1, bay: 4.2, hw: 1.25, kind: ARCHED, low: 1, over: 1.6, style: STEEL + DARK + STONE_HEAD });
      // The 1911 sheet's 165 ft concrete chimney, tapering, marked by its lifts.
      const p = at[3], H = p.height_m, k = light ? 12 : 20;
      const [e, n] = p.pts.reduce(([x, y], [a, b]) => [x + a / p.pts.length, y + b / p.pts.length], [0, 0]);
      const lathe = (r0, r1, y0, y1, tint, kind) => {
        for (let i = 0; i < k; i++) {
          const [a, b] = [i, i + 1].map(j => 2 * Math.PI * j / k), q = (r, t, y) => [e + r * Math.cos(t), n + r * Math.sin(t), y];
          const from = nor.length;
          face([q(r0, a, y0), q(r0, b, y0), q(r1, b, y1), q(r1, a, y1)], tint, kind);
          if (y1 - y0 > .1) [a, b, b, a, b, a].forEach((t, j) => { nor[from + 3 * j] = Math.cos(t); nor[from + 3 * j + 1] = 0; nor[from + 3 * j + 2] = -Math.sin(t); });
        }
      };
      lathe(1.6, 1.05, foot, H - 1.6, parseInt(p.wall.slice(1), 16), CONCRETE);
      lathe(1.05, 1.32, H - 1.6, H - 1.2, 0x8f897d, CONCRETE); lathe(1.32, 1.28, H - 1.2, H, 0x6b665d, CONCRETE);
      lathe(1.28, .8, H, H + .02, 0x3a3836, PLAIN); lathe(.8, .01, H + .01, H - .4, 0x17171a, PLAIN);
    },
    mercy_hospital_1933: mercy, soldiers_home_1933: home,
  }[building.id];
  if (!draw) throw new Error('No South Side hospital drawing for ' + building.id);

  // A gable standing on the eave: an attic light or three, raked stone copings, a slate roof
  // running back into the mansard.
  function gable(f, t, w, y, wallH, rise, tint, { lights = 3, back = 3, cope = lime, roofed = true } = {}) {
    const l = t - w / 2, r = t + w / 2, d = .1, top = y + wallH, tip = top + rise;
    if (lights) storey(f, l, r, y, top, lights, { hw: .42, sill: y + .55, head: top - .3, tint, style: STONE_HEAD, d });
    else wall(f, l, r, y, top, tint, BRICK, d);
    face([f.at(l, d, top), f.at(r, d, top), f.at(t, d, tip)], tint, BRICK);
    for (const s of [-1, 1]) {
      const e = t + s * w / 2, k = .26;
      const p = [f.at(e, d + .1, top - .05), f.at(t, d + .1, tip + .05), f.at(t, d + .1, tip + .05 + k), f.at(e + s * k, d + .1, top - .05)];
      face(s < 0 ? p : [...p].reverse(), cope, PLAIN);
      const q = [f.at(e + s * k, d + .1, top - .05), f.at(t, d + .1, tip + .05 + k), f.at(t, -.25, tip + .05 + k), f.at(e + s * k, -.25, top - .05)];
      face(s < 0 ? q : [...q].reverse(), cope, PLAIN);
      if (!roofed) continue;
      const sl = [f.at(e, .1, top), f.at(t, .1, tip), f.at(t, -back, tip), f.at(e, -back, top)];
      face(s < 0 ? sl : [...sl].reverse(), slate, SLATE);
      const ch = [f.at(e, -back, y), f.at(e, d, y), f.at(e, d, top), f.at(e, -back, top)];
      face(s < 0 ? ch : [...ch].reverse(), tint, BRICK);
    }
    if (roofed) face([f.at(r, -back, y), f.at(l, -back, y), f.at(l, -back, top), f.at(t, -back, tip), f.at(r, -back, top)], tint, BRICK);
  }
  function dormer(f, t, y, w = 1.7) {
    const l = t - w / 2, r = t + w / 2, top = y + 2.05, d = -.05, b = -1.6;
    opening(f, l, r, y, top, { hw: w / 2 - .28, sill: y + .35, head: top - .22, tint: lime, style: DARK, d });
    face([f.at(l, b, y), f.at(l, d, y), f.at(l, d, top), f.at(l, b, top)], slate, SLATE);
    face([f.at(r, d, y), f.at(r, b, y), f.at(r, b, top), f.at(r, d, top)], slate, SLATE);
    course(f, l - .16, r + .16, top, top + .16, d + .16, lime, PLAIN, b);
    face([f.at(l - .16, d + .16, top + .16), f.at(r + .16, d + .16, top + .16), f.at(t, d - .5, top + .75)], slate, SLATE);
    face([f.at(r + .16, d + .16, top + .16), f.at(r + .16, b, top + .16), f.at(t, b, top + .75), f.at(t, d - .5, top + .75)], slate, SLATE);
    face([f.at(l - .16, b, top + .16), f.at(l - .16, d + .16, top + .16), f.at(t, d - .5, top + .75), f.at(t, b, top + .75)], slate, SLATE);
  }

  /** Mercy: the 1869 building on 26th Street and Calumet Avenue from its postcard, and the
   * wings behind it, dated on the 1950 sheet, as plainer fronts of their time. */
  function mercy() {
    const old = parseInt(at[0].wall.slice(1), 16);
    // The sheet's height is to the roof and takes in the attic, so the eave is a mansard lower.
    const mansard = 3.05, cellar = 2.3;
    const calumet = frames(at[0])[2];
    cases.push({ a: calumet.a, t: calumet.len / 2, w: 2.8, h: 5.7 });
    for (const i of [0, 1, 2, 3]) {
      const part = at[i], tower = i === 2, eave = part.height_m - mansard, pitch = (eave - .9 - cellar) / 3;
      const fs = frames(part);
      for (const [side, f] of fs.entries()) {
        const bays = Math.max(1, Math.round(f.len / 2.5));
        wall(f, 0, f.len, foot, .1, limeDark, ASHLAR);
        const o = { hw: .55, tint: old, kind: ARCHED, style: STONE_HEAD + DARK };
        storey(f, 0, f.len, .1, cellar, bays, { ...o, kind: WINDOW, hw: .5, sill: .55, head: 1.75, tint: limeDark, wall: ASHLAR, style: DARK });
        for (let k = 0; k < 3; k++) storey(f, 0, f.len, cellar + k * pitch, cellar + (k + 1) * pitch, tower && side === 2 ? 3 : bays,
          { ...o, hw: tower && side === 2 ? .82 : .55, style: o.style + (tower && side === 2 ? PAIR : 0), sill: cellar + k * pitch + .95, head: cellar + (k + 1) * pitch - .55 });
        wall(f, 0, f.len, eave - .9, eave, old, BRICK);
        if (against(f, f.len / 2) > eave) continue;
        course(f, 0, f.len, cellar - .1, cellar + .14, .08, lime);
        wall(f, 0, f.len, eave - .75, eave - .3, lime, PLAIN, .06);
        course(f, -.35, f.len + .35, eave - .3, eave, .38, copper);
        // The end piers of each pavilion, with their stone caps.
        if (!tower) for (const t of [.45, f.len - .45]) {
          const lo = t < 1 ? .24 : 0, hi = t < 1 ? 0 : .24;
          course(f, t - .45 - lo, t + .45 + hi, foot, eave - .3, .24, old, BRICK);
          course(f, t - .45 - lo * 1.17, t + .45 + hi * 1.17, cellar + pitch + .1, cellar + pitch + .4, .28, lime);
          course(f, t - .5 - lo * 1.42, t + .5 + hi * 1.42, eave, eave + .75, .34, lime, PLAIN, -.5);
        }
      }
      const ring = part.pts, c = [0, 1].map(j => ring.reduce((s, p) => s + p[j] / ring.length, 0));
      if (tower) {
        // The belvedere: five open arches to Calumet Avenue under a hipped slate roof and cross.
        const y = eave, z = y + 3.9;
        for (const [side, f] of fs.entries()) {
          storey(f, 0, f.len, y, z, side % 2 ? 4 : 5, { hw: .62, sill: y + .7, head: z - .75, tint: old, kind: ARCHED, style: STONE_HEAD + DARK });
          course(f, -.4, f.len + .4, z - .35, z, .45, copper);
          face([f.at(-.4, .45, z), f.at(f.len + .4, .45, z), [...c, z + 4.6]], slate, SLATE);
        }
        gable(fs[2], fs[2].len / 2, 2.9, z, 1.5, 2, old, { lights: 2, back: 2.2 });
        const top = z + 4.4, g = frame([c[0], c[1] - .5], [c[0], c[1] + .5], {});
        block(g, .45, .55, -.05, .05, top, top + 1.5, copper); block(g, .15, .85, -.05, .05, top + .9, top + 1, copper);
        continue;
      }
      // The mansard: steep slate sides, a flat deck.
      const inset = 1.5, inner = ring.map(([x, y]) => [x + Math.sign(c[0] - x) * inset, y + Math.sign(c[1] - y) * inset]);
      for (let k = 0; k < 4; k++) face([[...ring[k], eave], [...ring[(k + 1) % 4], eave], [...inner[(k + 1) % 4], part.height_m], [...inner[k], part.height_m]], slate, SLATE);
      roof(inner, part.height_m);
      if (i === 0) {
        gable(fs[2], fs[2].len / 2, 4.7, eave, 2.5, 3.6, old);
        for (const t of [2.2, fs[2].len - 2.2]) dormer(fs[2], t, eave + .1);
        for (const t of [5.4, fs[1].len - 4.6]) gable(fs[1], t, 4.7, eave, 2.5, 3.6, old);
        for (const t of [11.5, 15.8, 20.1]) dormer(fs[1], t, eave + .1);
        // Its porch on Calumet Avenue: slender columns, a dark entablature and a flight of steps.
        const f = fs[2], t = f.len / 2, d = 1.7;
        course(f, t - 1.75, t + 1.75, 5.7, 6.25, d + .15, copper);
        opening(f, t - 1.4, t + 1.4, cellar, 5.7, { hw: .85, sill: cellar + .05, head: 5.1, kind: DOOR, tint: old, d: .05 });
        for (const s of [-1.45, 1.45]) block(f, t + s - .13, t + s + .13, d - .3, d - .04, cellar, 5.7, lime);
        const run = light ? 5 : 10;
        for (let j = 0; j < run; j++) course(f, t - 1.7, t + 1.7, foot, cellar * (1 - j / run), d + (j + 1) * 2.6 / run - .26, limeDark, ASHLAR, j ? d + j * 2.6 / run - .26 : 0);
        for (const s of [-1.8, 1.8]) block(f, t + s - .12, t + s + .12, .05, d + 2, foot, 1.1, limeDark, ASHLAR);
        const q = (x, y) => f.xy(t + x, y);
        access.footprints?.push({ id: building.id + ':porch', pts: [q(-1.95, 0), q(-1.95, 4.1), q(1.95, 4.1), q(1.95, 0)], top: datum + 1.1 });
      } else for (const t of [fs[2].len * .27, fs[2].len * .73]) dormer(fs[2], t, eave + .1);
      // Chimneys, as the postcard counts them along the ridge.
      for (const [a, b] of i ? [[.5, .5]] : [[.22, .5], [.8, .42]]) {
        const f = fs[1], t = a * f.len, d = -b * fs[0].len;
        block(f, t - .55, t + .55, d - .4, d + .4, part.height_m, part.height_m + 1.9, old, BRICK); block(f, t - .65, t + .65, d - .5, d + .5, part.height_m + 1.9, part.height_m + 2.15, limeDark);
      }
    }
    const count = h => Math.max(1, Math.round((h - 2.4) / 4));
    const west = frames(at[11])[0];
    entrance(west, west.len / 2, { w: 4.6, h: 4.9, hw: 1.1, d: .5, label: 'MERCY HOSPITAL', width: 3.8, size: .34 });
    entrance(frames(at[17])[0], 11.2, {});
    for (let i = 4; i < at.length; i++) {
      const h = at[i].height_m, low = h < 10;
      // 1890s and 1908: stone heads and a bold cornice; 1932: the X-ray building's steel sash.
      const late = i >= 17, tile = i >= 11 && i < 17;
      ward(at[i], { storeys: low ? (h > 7 ? 2 : 1) : count(h), base: low ? .6 : 1.5, first: low ? undefined : 4.3, bay: late ? 3.5 : tile ? 3.1 : 2.7,
        hw: late ? 1 : tile ? .92 : .56, style: late ? STEEL + DARK : tile ? PAIR + STONE_HEAD : STONE_HEAD + DARK, kind: !late && !tile && !low ? ARCHED : WINDOW,
        parapet: low ? .6 : 1.2, cornice: low ? 0 : tile ? .5 : .3 });
    }
  }

  /** St. Joseph's Home, the old Soldiers' Home on 35th Street, from the City's landmark page:
   * pale painted brick, arched windows under tan hoods, tall chapel windows on the first floor of the
   * front wing, a corbelled frieze and bracketed cornice, and a low gable with a cross. */
  function home() {
    const style = STONE_HEAD + TAN + DARK;
    for (const [i, part] of at.entries()) {
      const h = part.height_m, tint = parseInt(part.wall.slice(1), 16), n = [4, 3, 3, 3, 3, 2][i], front = i < 4;
      const top = h - 1.35, chapel = i === 3;
      const levels = chapel ? [.75, 4.35, 9.75, top] : Array.from({ length: n + 1 }, (_, k) => .75 + k * (top - .75) / n);
      for (const [side, f] of frames(part).entries()) {
        wall(f, 0, f.len, foot, .75, limeDark, ASHLAR);
        const bays = f.len < 1.8 ? 0 : side === 3 && front ? [3, 2, 1, 3][i] : Math.max(1, Math.round(f.len / 3.4));
        for (let k = 0; k < n; k++) {
          const y0 = levels[k], y1 = levels[k + 1], tall = chapel && k === 1;
          if (bays) storey(f, 0, f.len, y0, y1, bays, { hw: tall ? .78 : .56, sill: y0 + (tall ? .55 : .85), head: y1 - (tall ? .55 : .6), kind: ARCHED, tint, style: style + (tall ? PAIR : 0) });
          else wall(f, 0, f.len, y0, y1, tint, BRICK);
          if (k && against(f, f.len / 2) < y0) course(f, 0, f.len, y0 - .06, y0 + .08, .05, 0xc7b89a);
        }
        wall(f, 0, f.len, top, h, tint, BRICK);
        if (against(f, f.len / 2) > h - 1) continue;
        // Corbel table, brackets and the oversailing cornice.
        wall(f, 0, f.len, top + .1, top + .62, tint, DENTIL, .07, 3);
        const d = front ? .62 : .3;
        course(f, -d, f.len + d, h - .28, h, d, 0x7a6f5e);
        if (!light && front) for (let t = .5; t < f.len; t += .95) block(f, t - .09, t + .09, .02, d - .12, h - .75, h - .28, 0x7a6f5e);
        if (chapel && side === 3) {
          gable(f, f.len / 2, 4.2, h - .28, .28, 1.5, tint, { lights: 0, back: 4, cope: 0x7a6f5e });
          block(f, f.len / 2 - .06, f.len / 2 + .06, -.1, .02, h + 1.6, h + 3, copper); block(f, f.len / 2 - .4, f.len / 2 + .4, -.1, .02, h + 2.35, h + 2.47, copper);
        }
      }
      if (i < 2) {
        const c = [0, 1].map(j => part.pts.reduce((s, p) => s + p[j] / 4, 0));
        for (let k = 0; k < 4; k++) face([[...part.pts[k], h], [...part.pts[(k + 1) % 4], h], [...c, h + 1.3]], slate, SLATE);
      } else roof(part.pts, h);
    }
    // The door in the narrow bay between the two fronts, under a flat hood.
    const f = frames(at[2])[3];
    opening(f, .15, f.len - .15, 0, 3.6, { hw: .75, sill: .15, head: 3.1, kind: DOOR, tint: 0xb39a70, d: .08 });
    course(f, .05, f.len - .05, 3.6, 3.85, .8, 0x7a6f5e); course(f, 0, f.len, foot, .15, 1.1, limeDark, ASHLAR);
  }
  draw();

  const geometry = new THREE.BufferGeometry();
  const set = (key, list, size) => geometry.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aHosp', hosp, 3); set('aWin', win, 4);
  set('_confidence', new Float32Array(pos.length / 3).fill(1), 1);
  geometry.computeBoundingSphere();
  // Both sides are drawn, so an eye set down inside a block sees its walls and not the loose
  // courses of the far fronts against the sky.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  hospitalSurface(material, datum);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:city:' + building.id;
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return [mesh];
}

const vertex = `attribute vec3 aHosp;
attribute vec4 aWin;
varying vec3 vHosp, vHospAt, vHospN;
varying vec4 vWin;
`;
const helpers = `varying vec3 vHosp, vHospAt, vHospN;
varying vec4 vWin;
uniform float uHospBase;
float fBox(float x, float h, float aa) { return clamp((h - abs(x)) / max(aa, 1e-4) + 0.5, 0.0, 1.0); }
` + southGLSL.slice(southVarying.length) + `
float hospNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(southHash(i), southHash(i + vec2(1., 0.)), f.x), mix(southHash(i + vec2(0., 1.)), southHash(i + 1.), f.x), f.y);
}
bool hospHas(float style, float bit) { return mod(floor(style / bit), 2.) > .5; }
// Common-bond brick: single bricks close to, the header rows every sixth course and the broad
// patches of darker firing further off, so a wall across the street is still a brick wall.
vec3 hospBrick(vec3 tint, vec2 p, vec2 aa) {
  vec3 c = southMasonry(tint, p, aa, 0., 0.);
  float px = max(aa.x, aa.y);
  c *= .84 + .2 * hospNoise(p * vec2(.55, .8)) + .12 * hospNoise(p * vec2(2.3, 5.1) + 7.) * (1. - smoothstep(.12, .5, px));
  float header = fBox(abs(fract(p.y / .414) - .5) * .414 - .207, .034, aa.y);
  return c * (1. - .07 * header * (1. - smoothstep(.07, .3, px)));
}
vec3 hospAshlar(vec3 tint, vec2 p, vec2 aa) {
  vec2 size = vec2(.92, .46), grid = p / size;
  grid.x += .5 * mod(floor(grid.y), 2.);
  vec2 d = (.5 - abs(fract(grid) - .5)) * size;
  float joint = max(1. - smoothstep(.004, .012 + aa.x, d.x), 1. - smoothstep(.004, .012 + aa.y, d.y));
  float px = max(aa.x, aa.y);
  float grain = hospNoise(p * 31.) * (1. - smoothstep(.01, .05, px)) + hospNoise(p * vec2(3., 4.));
  return tint * (.8 + .16 * southHash(floor(grid)) + .1 * grain) * (1. - .42 * joint * (1. - smoothstep(.03, .14, px)));
}
float hospOpen(vec2 p, vec2 e, float arched, vec2 aa) {
  float spring = e.y - e.x;
  if (arched < .5 || p.y < spring) return fBox(p.x, e.x, aa.x) * fBox(p.y, e.y, aa.y);
  return clamp((e.x - length(vec2(p.x, p.y - spring))) / max(aa.x, aa.y) + .5, 0., 1.);
}
`;
const paint = `#include <color_fragment>
float hospGlass = 0.;
vec3 hospGlow = vec3(0.);
{
  float kind = floor(vHosp.x + .5), uid = vHosp.y, style = floor(vHosp.z + .5);
  vec3 n = normalize(vHospN), tint = diffuseColor.rgb, c = tint;
  vec3 across = normalize(vec3(n.z, 0., -n.x) + vec3(1e-5, 0., 0.));
  vec2 at = vec2(dot(vHospAt, across), vHospAt.y - uHospBase);
  vec2 aa = max(fwidth(at), vec2(1e-4)), plan = vHospAt.xz;
  float px = max(aa.x, aa.y), planPx = max(fwidth(plan.x), fwidth(plan.y));
  float up = at.y;
  if (kind == 1.) c = hospBrick(tint, at, aa);
  else if (kind == 2.) c = hospAshlar(tint, at, aa);
  else if (kind == 6.) {
    float lap = 1. - smoothstep(.012, .02 + planPx, abs(fract(plan.x / .914) - .5) * .914);
    c = tint * (.62 + .5 * hospNoise(plan * .4) + .2 * hospNoise(plan * 19.) * (1. - smoothstep(.03, .2, planPx))) * (1. - .25 * lap * (1. - smoothstep(.05, .3, planPx)));
  } else if (kind == 7.) {
    float row = floor(at.y / .2), u = at.x / .26 + .5 * mod(row, 2.), v = fract(at.y / .2);
    float near = 1. - smoothstep(.05, .22, px);
    float edge = max(1. - smoothstep(.0, .16 + aa.y / .2, v), 1. - smoothstep(.02, .07 + aa.x / .26, .5 - abs(fract(u) - .5)));
    c = tint * (.8 + near * (.34 * southHash(vec2(floor(u), row)) - .12 - .4 * edge) + .2 * hospNoise(at * vec2(.7, 1.3)));
  } else if (kind == 9.) {
    float lift = 1. - smoothstep(.01, .02 + aa.y, abs(fract(at.y / 1.52) - .5) * 1.52);
    c = tint * (.78 + .3 * hospNoise(vec2(atan(n.x, n.z) * 3., at.y * .35)) + .12 * hospNoise(at * vec2(9., 3.))) * (1. - .3 * lift);
  } else if (kind == 10.) {
    // A square of carved terra cotta with a roundel, one under each of the pavilion's windows.
    vec2 g = vec2(fract((at.x) / .9) - .5, fract(at.y / .75) - .5);
    float r = length(g * vec2(.9, .75)), near = 1. - smoothstep(.03, .15, px);
    c = tint * (.74 + near * (.24 * sin(r * 46.) + .12 * sin(8. * atan(g.y, g.x))));
  } else if (kind == 11.) {
    // The interlaced screen in the frieze.
    vec2 g = at / .62, a = abs(fract(vec2(g.x + g.y, g.x - g.y)) - .5);
    float bars = 1. - smoothstep(.07, .1 + 1.4 * px, min(a.x, a.y)), ring = 1. - smoothstep(.04, .08 + 1.4 * px, abs(length(fract(g) - .5) - .34));
    c = tint * mix(.34, 1.12, max(bars, ring) * (1. - smoothstep(.12, .4, px)) + .5 * smoothstep(.12, .4, px));
  } else if (kind == 12.) {
    float pitch = style * .1, u = abs(fract(at.x / pitch) - .5) * pitch;
    c = tint * mix(.42, 1., mix(fBox(u, .28 * pitch, aa.x), .6, smoothstep(.1, .4, px)));
  } else if (kind == 8.) {
    c = tint * (.86 + .14 * hospNoise(at * vec2(2.1, 3.)) + .1 * hospNoise(at * 37.) * (1. - smoothstep(.01, .05, px)));
  } else {
    // A bay of wall with its opening. The sash stands a hand's depth in: the ray from the eye is
    // carried back to it, so the jamb hides the near side of the glass from an oblique view.
    vec2 p = vWin.xy, e = vWin.zw;
    float arched = kind == 4. ? 1. : 0.;
    bool door = kind == 5., pairs = hospHas(style, 1.), stoneHead = hospHas(style, 2.), dark = hospHas(style, 4.);
    vec3 trim = hospHas(style, 32.) ? vec3(.42, .315, .175) : vec3(.6, .53, .4);
    c = tint.g > tint.r * .8 ? hospAshlar(tint, at, aa) : hospBrick(tint, at, aa);
    if (hospHas(style, 32.)) c = hospBrick(tint, at, aa);
    float open = hospOpen(p, e, arched, aa);
    if (!door) {
      // Sill, its shadow, and the head: brick on end, a stone lintel, or a stone hood.
      float sill = fBox(p.x, e.x + .1, aa.x) * fBox(p.y + e.y + .075, .075, aa.y);
      c *= 1. - .34 * fBox(p.x, e.x + .1, aa.x) * fBox(p.y + e.y + .21, .06, aa.y);
      c = mix(c, trim * (.9 + .12 * hospNoise(at * 9.)), sill);
      float head;
      if (arched > .5) head = hospOpen(p, e + (stoneHead ? .19 : .13), 1., aa) * smoothstep(e.y - e.x - .06, e.y - e.x, p.y);
      else head = fBox(p.x, e.x + (stoneHead ? .14 : .02), aa.x) * fBox(p.y - e.y - .13, .13, aa.y);
      float on = floor(p.x / .076), tone = .8 + .3 * southHash(vec2(on, 3.));
      vec3 brickHead = tint * mix(.92, tone, 1. - smoothstep(.03, .1, px));
      c = mix(c, stoneHead ? trim * (.92 + .1 * hospNoise(at * 7.)) : brickHead, head);
    }
    // Reese's square frieze lights and the other small ones keep a flat stone frame.
    vec3 eye = cameraPosition - vHospAt;
    vec2 slope = clamp(vec2(dot(eye, across), eye.y) / max(abs(dot(eye, n)), .2), vec2(-14.), vec2(14.));
    vec2 q = p - slope * .15;
    float sight = hospOpen(q, e, arched, aa);
    vec3 jamb = mix(tint, trim, stoneHead ? .3 : 0.) * (p.y < -e.y + .1 ? .7 : .4);
    float bars, fade = 1. - smoothstep(.05, .2, px);
    float frameW = 1. - hospOpen(q, e - vec2(.065), arched, aa);
    if (door) {
      float leafTop = min(e.y - .6, -e.y + 2.35), leaf = q.y < leafTop ? 1. : 0.;
      float half_ = abs(q.x) - e.x * .5;
      bars = max(frameW, max(fBox(q.x, .035, aa.x), fBox(q.y - leafTop, .06, aa.y)));
      float lights = fBox(half_, e.x * .5 - .16, aa.x) * fBox(q.y - mix(-e.y, leafTop, .66), (leafTop + e.y) * .25, aa.y);
      bars = max(bars, leaf * (1. - lights));
    } else {
      bars = max(frameW, fBox(q.y - (arched > .5 ? -.1 * e.y : 0.), .034, aa.y));
      if (pairs) bars = max(bars, fBox(q.x, .075, aa.x));
      if (hospHas(style, 8.)) bars = max(bars, fBox(q.x, .017, aa.x) * fade);
      if (hospHas(style, 16.)) {
        vec2 lightAt = abs(fract(q / vec2(.42, .52) + .5) - .5) * vec2(.42, .52);
        bars = max(bars, max(fBox(lightAt.x, .016, aa.x), fBox(lightAt.y, .016, aa.y)) * fade);
      }
    }
    vec3 wood = door ? mix(vec3(.07, .035, .018), vec3(.03, .045, .035), step(.5, uid)) : dark ? vec3(.055, .05, .042) : vec3(.5, .47, .4);
    // The glass: sky where the pane looks up, the fronts across the way below, wavy with age.
    vec3 ray = reflect(-normalize(eye), n);
    float wave = .03 * sin(q.x * 5. + uid * 60.) + .025 * sin(q.y * 4. + uid * 23.);
    float sky = smoothstep(-.06, .5, ray.y + wave + .1 * (uid - .5));
    vec3 glass = mix(vec3(.035, .04, .043), mix(vec3(.17, .23, .29), vec3(.27, .32, .36), hospNoise(at * .3 + uid)), sky);
    // Roller blinds, each drawn to its own height; some rooms have none down.
    float pull = fract(uid * 7.31) > .28 ? .16 + .62 * fract(uid * 13.7) : 0.;
    float wing = pairs ? step(0., q.x) * .25 * (fract(uid * 29.) - .5) : 0.;
    float blind = door || hospHas(style, 16.) || pull == 0. ? 0. : smoothstep(-aa.y, aa.y, q.y - e.y + 2. * e.y * clamp(pull + wing, .05, .95));
    vec3 cloth = mix(vec3(.4, .345, .235), vec3(.47, .44, .36), fract(uid * 5.7)) * (.86 + .14 * smoothstep(-e.y, e.y, q.y));
    glass = mix(glass, mix(cloth, glass, .3), blind);
    vec3 within = mix(glass, wood, bars);
    within *= .6 + .4 * smoothstep(0., .22, min(e.x - abs(q.x), e.y - q.y));
    hospGlass = open * sight * (1. - bars) * (1. - .6 * blind);
    c = mix(c, mix(jamb, within, sight), open);
    float day = 1. - uSouthNight;
    hospGlow += day * hospGlass * vec3(.030, .040, .050) * sky;
    // By night a share of the wards and rooms is lit, on the South Side's own clock.
    if (uSouthNight > 0.) {
      float lit = step(fract(uid * 91.7), door ? .8 : uSouthShare * .65 + .05);
      hospGlow += uSouthNight * lit * open * sight * (1. - bars) * mix(vec3(1., .5, .17), vec3(1., .62, .28), uid) * mix(.15, .1, blind) * (.8 + .4 * smoothstep(-e.y, e.y, q.y));
    }
  }
  // Soot at grade and under the ledges, and rain down the face.
  if (abs(n.y) < .5) {
    c *= .8 + .2 * smoothstep(-.1, 1.3, up);
    float rain = hospNoise(vec2(at.x * 1.7, at.y * .12)) - .5;
    c *= 1. - .16 * max(0., rain) * (1. - hospGlass);
  }
  diffuseColor.rgb = c;
}`;

function hospitalSurface(material, base) {
  material.customProgramCacheKey = () => 'south-hospital-1933-1';
  material.onBeforeCompile = shader => {
    shader.uniforms.uHospBase = { value: base };
    for (const key of ['uSouthNight', 'uSouthShare', 'uSouthShop']) shader.uniforms[key] = southNight[key];
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vHosp = aHosp; vWin = aWin; vHospAt = (modelMatrix * vec4(transformed, 1.)).xyz; vHospN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = helpers + shader.fragmentShader.replace('#include <color_fragment>', paint)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .3, hospGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += hospGlow;');
  };
}
