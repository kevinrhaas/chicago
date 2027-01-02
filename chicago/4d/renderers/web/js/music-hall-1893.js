// SPDX-License-Identifier: GPL-3.0-or-later
// T-4615. Music Hall and the Casino, the matched pair at the ends of the Peristyle (Charles
// B. Atwood). They were drawn by the shared hall style: a box of tall slot windows under a
// flat lid (walkthrough audit of 2026-12-24, finding 93-20).
//
// Read from two photographs of Music Hall (docs/RESEARCH/worlds-fairs/1893/MUSIC-HALL.md):
//  - "Music Hall, World's Columbian Exposition", a halftone in Abbott, Musical Instruments at
//    the World's Columbian Exposition (Presto Co.), p. 258: the north side and the Court end.
//    Three storeys under one giant Corinthian order; nine bays between two three-bay end
//    pavilions; arched openings below, tall arched windows over balustraded balconies on the
//    principal floor, square attic lights between the capitals; a modillion cornice; a
//    balustrade carrying a figure over each pilaster and obelisks at the pavilions' corners.
//  - Field Museum Library GN90799d_CON_014w, from the roof of Manufactures: the Court end is
//    a loggia of four columns in antis between two solid bays, and behind the balustrade a
//    low roof carries a raised lantern with a round end and a band of lights under its eave.
// and two of the Casino, which show it Music Hall's twin, so one drawer serves both:
//  - Official Views of the World's Columbian Exposition, plate 16 ("A View near the
//    Peristyle"): its Court end close to. Four columns, three doors behind them, a hooded
//    window over each door; an arched window under a pediment in each flanking bay; a figure
//    over each column and obelisks at the loggia's edges and, in pairs, at the corners.
//  - plate 27 ("View from Electricity Building, looking southeast"): the same end with the
//    north side beside it, and a pitched roof behind the balustrade.
// The traced footprints are kept. The heights come from plates 12, 14 and 115, where both parapets
// run level with the Peristyle's.
//
// Not read from a picture, and recorded in LIBERTIES.md (L-1893-music-hall-casino-4615): the
// lake end and the Peristyle side repeat the Court end and the north side; every dimension
// below the recorded height is scaled from the halftone; the figures are plain draped forms.
import { ballRows, drapedRows, turnedForm } from './round-profile-1893.js';

/** Heights in metres for a hall 21 m to the top of its parapet (the recorded height). */
export const MUSIC_HALL_LEVELS = Object.freeze({
  plinth: .9, belt: 6.5, floor: 6.95, string: 13.3, attic: 13.55,
  architrave: 15.6, frieze: 16.3, cornice: 17.2, coping: 18.3, block: 18.75, rail: 20.6, cap: 21,
});
/** Bays on a long side: three to each end pavilion, nine between. */
export const MUSIC_HALL_BAYS = Object.freeze({ pavilion: 3, centre: 9 });
/** The loggia's share of the Court end, and its columns. */
export const MUSIC_HALL_LOGGIA = Object.freeze({ share: .45, columns: 4, depth: 5 });

const signedArea = (pts) => pts.reduce((s, p, i) => {
  const q = pts[(i + 1) % pts.length];
  return s + (p[0] * q[1] - q[0] * p[1]) / 2;
}, 0);

/** The rectangle's corners counter-clockwise, starting so that side 0 is the Court (west) end. */
export function courtFirst(ring) {
  const pts = signedArea(ring) > 0 ? ring.slice() : ring.slice().reverse();
  const len = (i) => Math.hypot(pts[(i + 1) % 4][0] - pts[i][0], pts[(i + 1) % 4][1] - pts[i][1]);
  const short = len(0) < len(1) ? [0, 2] : [1, 3];
  const west = (i) => (pts[i][0] + pts[(i + 1) % 4][0]) / 2;
  const first = west(short[0]) < west(short[1]) ? short[0] : short[1];
  return [0, 1, 2, 3].map((i) => pts[(first + i) % 4]);
}

export function drawMusicHall(record, datum, bottom, { light, strip, vertex }) {
  const [body, lantern] = record.parts;
  const ring = courtFirst(body.pts);
  const k = body.height_m / MUSIC_HALL_LEVELS.cap, L = MUSIC_HALL_LEVELS;
  const Y = (h) => datum + h * k, foot = (bottom - datum) / k;
  const wall = body.wall ?? '#f3e9ce', trim = '#fbf5e4', shade = '#e2d6ba', soffit = '#cfc3a8';
  const pane = '#789198', leaf = '#574b38';

  // One side's frame: x along the wall (counter-clockwise), d out from it, heights at scale.
  function frame(a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], o = [t[1], -t[0]];
    const P = (x, d = 0) => [a[0] + t[0] * x + o[0] * d, a[1] + t[1] * x + o[1] * d];
    const f = { len, P };
    f.panel = (l, r, lo, hi, tint, d = 0) => strip(P(l, d), P(r, d), Y(lo), Y(hi), tint);
    f.up = (l, r, h, back, front, tint) => strip(P(l, front), P(r, front), Y(h), Y(h), tint, P(r, back), P(l, back));
    f.down = (l, r, h, back, front, tint) => strip(P(l, back), P(r, back), Y(h), Y(h), tint, P(r, front), P(l, front));
    f.left = (x, back, front, lo, hi, tint) => strip(P(x, back), P(x, front), Y(lo), Y(hi), tint);   // faces -x
    f.right = (x, back, front, lo, hi, tint) => strip(P(x, front), P(x, back), Y(lo), Y(hi), tint);  // faces +x
    f.block = (l, r, back, front, lo, hi, tint, under = false) => {
      f.panel(l, r, lo, hi, tint, front);
      f.left(l, back, front, lo, hi, tint); f.right(r, back, front, lo, hi, tint);
      f.up(l, r, hi, back, front, tint);
      if (under) f.down(l, r, lo, back, front, tint);
    };
    // A moulding swept along the whole side through [height, projection] points, mitred with
    // its neighbours at the corners (each end reaches out by its own projection).
    f.sweep = (profile, tint) => {
      for (let i = 1; i < profile.length; i++) {
        const [h0, d0] = profile[i - 1], [h1, d1] = profile[i];
        strip(P(-d0, d0), P(len + d0, d0), Y(h0), Y(h1), tint, P(len + d1, d1), P(-d1, d1));
      }
    };
    f.face = (tint, ...ps) => { // [along, up, in] points, for the turned figures
      const put = ([x, h, z]) => vertex(P(x, -z), Y(h), tint);
      put(ps[0]); put(ps[1]); put(ps[2]);
      if (ps[3]) { put(ps[0]); put(ps[2]); put(ps[3]); }
    };
    return f;
  }

  // A sash or a pair of door leaves from the shared opening atlas.
  function glazing(f, l, r, lo, hi, d, door) {
    const tint = door ? leaf : pane, u0 = (door ? 113 : 1) / 256, u1 = u0 + 109 / 256;
    const at = (x, h, u, v) => vertex(f.P(x, d), Y(h), tint, u, v);
    at(l, lo, u0, 0); at(r, lo, u1, 0); at(r, hi, u1, 1);
    at(l, lo, u0, 0); at(r, hi, u1, 1); at(l, hi, u0, 1);
  }

  // A band of wall between two heights with at most one opening cut through it. The opening
  // keeps its reveals, so a raking view sees depth and the sun can shade the sash.
  function storey(f, l, r, lo, hi, d, op, tint = wall) {
    if (!op) return f.panel(l, r, lo, hi, tint, d);
    const { x, w, y0, y1, arch = false, door = false, rec = .34 } = op;
    const a = x - w, b = x + w, g = d - rec, spring = arch ? y1 - w : y1;
    f.panel(l, a, lo, hi, tint, d); f.panel(b, r, lo, hi, tint, d);
    if (y0 > lo) f.panel(a, b, lo, y0, tint, d);
    f.right(a, g, d, y0, spring, shade); f.left(b, g, d, y0, spring, shade);
    f.up(a, b, y0, g, d, trim);
    const head = door ? Math.min(spring, y0 + 3.05) : spring;
    glazing(f, a, b, y0, head, g, door);
    if (head < spring) glazing(f, a, b, head, spring, g, false);
    if (!arch) {
      f.down(a, b, y1, g, d, shade);
      if (hi > y1) f.panel(a, b, y1, hi, tint, d);
      return;
    }
    const steps = light ? 4 : 8;
    const fan = (i) => {
      const c = Math.cos(i * Math.PI / steps), s = Math.sin(i * Math.PI / steps);
      return { x: x + w * c, h: spring + w * s, u: (1 + 54.5 * (1 + c)) / 256, v: s };
    };
    for (let i = 0, p = fan(0); i < steps; i++) {
      const q = fan(i + 1);
      vertex(f.P(x, g), Y(spring), pane, 55.5 / 256, 0);
      vertex(f.P(p.x, g), Y(p.h), pane, p.u, p.v); vertex(f.P(q.x, g), Y(q.h), pane, q.u, q.v);
      strip(f.P(p.x, d), f.P(q.x, d), Y(p.h), Y(q.h), shade, f.P(q.x, g), f.P(p.x, g));
      vertex(f.P(q.x, d), Y(q.h), tint); vertex(f.P(p.x, d), Y(p.h), tint);
      vertex(f.P(i < steps / 2 ? b : a, d), Y(hi), tint);
      p = q;
    }
    vertex(f.P(x, d), Y(y1), tint); vertex(f.P(b, d), Y(hi), tint); vertex(f.P(a, d), Y(hi), tint);
  }

  // A triangular hood over a window head: a lintel and a low pediment.
  function hood(f, x, w, h, d) {
    f.block(x - w - .22, x + w + .22, d, d + .2, h, h + .2, trim, true);
    const l = f.P(x - w - .22, d + .14), r = f.P(x + w + .22, d + .14), top = f.P(x, d + .14);
    vertex(l, Y(h + .2), trim); vertex(r, Y(h + .2), trim); vertex(top, Y(h + .72), trim);
  }
  const balcony = (f, x, w, d) => {
    f.block(x - w - .3, x + w + .3, d, d + .42, L.floor, L.floor + .22, trim, true);
    f.block(x - w - .3, x + w + .3, d + .26, d + .4, L.floor + .22, L.floor + .98, trim);
  };

  // One bay of the three storeys. `kind` is 'arch' (arched openings, a door or a window
  // below) or 'hood' (the pavilions' smaller windows under pediments).
  function bay(f, l, r, d, kind, door = false, pediment = false) {
    const x = (l + r) / 2;
    if (kind === 'arch') {
      if (pediment && !light) hood(f, x, 1.15, 12.75, d);
      storey(f, l, r, foot, L.belt, d, { x, w: 1.15, y0: door ? .16 : 1.7, y1: 5.65, arch: true, door });
      storey(f, l, r, L.floor, L.string, d, { x, w: 1.15, y0: 8, y1: 12.6, arch: true });
      storey(f, l, r, L.attic, L.architrave, d, { x, w: .82, y0: 14.05, y1: 15.25 });
      balcony(f, x, 1.15, d);
    } else {
      storey(f, l, r, foot, L.belt, d, { x, w: .68, y0: 2.1, y1: 4.7 });
      storey(f, l, r, L.floor, L.string, d, { x, w: .68, y0: 8.5, y1: 11.5 });
      storey(f, l, r, L.attic, L.architrave, d, { x, w: .55, y0: 14.15, y1: 15.15 });
      if (!light) { hood(f, x, .68, 4.7, d); hood(f, x, .68, 11.5, d); }
      f.block(x - .95, x + .95, d, d + .16, 8.3, 8.5, trim, true);
    }
    f.block(l, r, d, d + .14, L.belt, L.floor, trim, true);
    f.block(l, r, d, d + .08, L.string, L.attic, trim, true);
    f.block(l, r, d, d + .1, foot, L.plinth, trim);
  }

  // A giant pilaster: base, shaft, a flared capital and its abacus.
  function pilaster(f, x, d, half = .48) {
    f.block(x - half - .14, x + half + .14, d, d + .52, L.plinth, L.plinth + .55, trim);
    f.block(x - half, x + half, d, d + .4, L.plinth + .55, 14.1, trim);
    const lo = [f.P(x - half, d + .4), f.P(x + half, d + .4), f.P(x + half, d), f.P(x - half, d)];
    const hi = [f.P(x - half - .24, d + .62), f.P(x + half + .24, d + .62), f.P(x + half + .24, d), f.P(x - half - .24, d)];
    strip(lo[0], lo[1], Y(14.1), Y(15.3), shade, hi[1], hi[0]);
    strip(lo[3], lo[0], Y(14.1), Y(15.3), shade, hi[0], hi[3]);
    strip(lo[1], lo[2], Y(14.1), Y(15.3), shade, hi[2], hi[1]);
    f.block(x - half - .27, x + half + .27, d, d + .66, 15.3, L.architrave, trim, true);
  }
  const quoin = (f, l, r) => f.block(l, r, 0, .12, L.plinth, L.architrave, trim);

  // A round column of the loggia, standing on its pedestal.
  function column(f, x, d) {
    const n = light ? 8 : 14;
    f.block(x - .98, x + .98, d - .98, d + .98, foot, 1.3, trim);
    const rows = [[1.3, 1.02], [1.55, 1], [1.7, .92], [6, .9], [10.5, .85], [14, .78],
      [14.15, .82], [14.6, .84], [15.05, .95], [15.3, 1.01]];
    const at = (r, i) => f.P(x + r * Math.cos(-2 * Math.PI * i / n), d + r * Math.sin(-2 * Math.PI * i / n));
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) {
      const [h0, r0] = rows[j - 1], [h1, r1] = rows[j];
      strip(at(r0, i), at(r0, i + 1), Y(h0), Y(h1), j > 6 ? shade : trim, at(r1, i + 1), at(r1, i));
    }
    f.block(x - 1.02, x + 1.02, d - 1.02, d + 1.02, 15.3, L.architrave, trim, true);
  }

  // The crowning figures and obelisks, each on its pedestal in the balustrade.
  function obelisk(f, x) {
    const d = -.2, rows = [[L.cap, .42], [L.cap + .4, .42], [L.cap + .5, .32], [L.cap + 5.1, .13], [L.cap + 5.6, 0]];
    for (let j = 1; j < rows.length; j++) {
      const [h0, r0] = rows[j - 1], [h1, r1] = rows[j];
      const c0 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => f.P(x + u * r0, d + v * r0));
      const c1 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => f.P(x + u * r1, d + v * r1));
      for (let i = 0; i < 4; i++) {
        if (r1) { strip(c0[i], c0[(i + 1) % 4], Y(h0), Y(h1), trim, c1[(i + 1) % 4], c1[i]); continue; }
        vertex(c0[i], Y(h0), trim); vertex(c0[(i + 1) % 4], Y(h0), trim); vertex(c1[0], Y(h1), trim);
      }
    }
  }
  function figure(f, x, turn) {
    const n = light ? 6 : 10, z = .2, s = 1.22; // about twelve feet, by the balustrade in the halftone
    turnedForm(f.face, drapedRows([x, L.cap, z], s, turn * .04, light), n, trim);
    turnedForm(f.face, ballRows([x + turn * .04, L.cap + 2.8 * s, z - .02], [.15 * s, .2 * s, .165 * s], light ? 3 : 5), light ? 6 : 8, trim);
  }
  // Entablature and parapet along the whole side, then the balustrade between pedestals.
  function crown(f, pedestals) {
    f.sweep([[L.architrave, 0], [L.architrave, .1], [L.frieze, .1], [L.frieze, .05], [L.cornice, .05], [L.cornice, .28],
      [L.cornice + .3, .3], [L.cornice + .3, .9], [L.cornice + .8, .92], [L.coping, 1.05]], trim);
    f.sweep([[L.coping, 1.05], [L.coping, .08], [L.block, .08], [L.block, -.5], [L.coping - .1, -.5]], trim);
    if (!light) for (let x = .45; x < f.len; x += .9) f.block(x - .16, x + .16, .3, .82, L.cornice + .04, L.cornice + .3, trim, true);
    const xs = pedestals.map(([x]) => x);
    for (const [x, top] of pedestals) {
      f.block(x - .55, x + .55, -.5, .1, L.block, L.cap, trim);
      f.left(x - .55, -.5, .1, L.block, L.cap, trim);
      strip(f.P(x + .55, -.5), f.P(x - .55, -.5), Y(L.block), Y(L.cap), trim);
      if (top === 'obelisk') obelisk(f, x);
      else if (top) figure(f, x, top);
    }
    for (let i = 1; i < xs.length; i++) {
      const l = xs[i - 1] + .55, r = xs[i] - .55;
      if (r - l < .3) continue;
      f.block(l, r, -.38, -.02, L.rail - .28, L.rail, trim, true);
      strip(f.P(r, -.38), f.P(l, -.38), Y(L.rail - .28), Y(L.rail), trim);
      if (light) {
        f.panel(l, r, L.block, L.rail - .28, shade, -.2);
        strip(f.P(r, -.2), f.P(l, -.2), Y(L.block), Y(L.rail - .28), shade);
        continue;
      }
      const count = Math.max(1, Math.round((r - l) / .42));
      for (let j = 0; j < count; j++) {
        const c = l + (j + .5) * (r - l) / count;
        const rows = [[L.block, .11], [L.block + .45, .15], [L.block + .95, .07], [L.rail - .28, .1]];
        for (let m = 1; m < rows.length; m++) {
          const [h0, r0] = rows[m - 1], [h1, r1] = rows[m];
          const c0 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => f.P(c + u * r0, -.2 + v * r0));
          const c1 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => f.P(c + u * r1, -.2 + v * r1));
          for (let q = 0; q < 4; q++) strip(c0[q], c0[(q + 1) % 4], Y(h0), Y(h1), trim, c1[(q + 1) % 4], c1[q]);
        }
      }
    }
  }

  // A long side: a three-bay pavilion at each end and nine bays set back between them, a
  // giant pilaster at every division of the nine.
  function longSide(f) {
    const n = 2 * MUSIC_HALL_BAYS.pavilion + MUSIC_HALL_BAYS.centre, w = f.len / n, back = -.6;
    const c0 = MUSIC_HALL_BAYS.pavilion * w, c1 = f.len - c0;
    for (const [l, flip] of [[0, false], [c1, true]]) {
      for (let j = 0; j < 3; j++) bay(f, l + j * w, l + (j + 1) * w, 0, j === 1 ? 'arch' : 'hood', j === 1, true);
      quoin(f, flip ? f.len - .9 : 0, flip ? f.len : .9);
      quoin(f, flip ? c1 : c0 - .9, flip ? c1 + .9 : c0);
    }
    f.right(c0, back, 0, foot, L.architrave, wall); f.left(c1, back, 0, foot, L.architrave, wall);
    f.down(c0, c1, L.architrave, back, 0, soffit);
    const mid = (MUSIC_HALL_BAYS.centre - 1) / 2;
    for (let i = 0; i < MUSIC_HALL_BAYS.centre; i++) {
      bay(f, c0 + i * w, c0 + (i + 1) * w, back, 'arch', Math.abs(i - mid) <= 1);
    }
    for (let i = 0; i <= MUSIC_HALL_BAYS.centre; i++) {
      const x = c0 + i * w;
      pilaster(f, i === 0 ? x + .48 : i === MUSIC_HALL_BAYS.centre ? x - .48 : x, back);
    }
    const pedestals = [[.5, 'obelisk'], [2.1, 'obelisk'], [w, 1], [2 * w, -1], [c0 - .5, 'obelisk']];
    for (let i = 1; i < MUSIC_HALL_BAYS.centre; i++) pedestals.push([c0 + i * w, i % 2 ? 1 : -1]);
    pedestals.push([c1 + .5, 'obelisk'], [c1 + w, 1], [c1 + 2 * w, -1], [f.len - 2.1, 'obelisk'], [f.len - .5, 'obelisk']);
    crown(f, pedestals);
  }

  // An end: a loggia of four columns in antis between two solid bays (Official Views, plates
  // 16 and 27, show the Casino's: three doors behind the columns, hooded windows over them).
  function endSide(f) {
    const wide = f.len * MUSIC_HALL_LOGGIA.share, l0 = (f.len - wide) / 2, r0 = f.len - l0;
    const deep = -MUSIC_HALL_LOGGIA.depth, cols = MUSIC_HALL_LOGGIA.columns;
    const back = '#cabb9c', first = l0 + 1.02, gap = (wide - 2.04) / (cols - 1);
    for (const [l, r] of [[0, l0], [r0, f.len]]) {
      bay(f, l, r, 0, 'arch', false, true);
      quoin(f, l, l + .9); quoin(f, r - .9, r);
    }
    // the recess: its returns, three steps, floor, ceiling and back wall
    f.right(l0, deep, 0, foot, L.architrave, wall); f.left(r0, deep, 0, foot, L.architrave, wall);
    f.down(l0, r0, L.architrave, deep, 0, soffit);
    for (let s = 0; s < 3; s++) {
      f.panel(l0, r0, s ? s * .3 : foot, (s + 1) * .3, trim, -s * .36);
      f.up(l0, r0, (s + 1) * .3, s === 2 ? deep : -(s + 1) * .36, -s * .36, s === 2 ? shade : trim);
    }
    f.panel(l0, first, L.plinth, L.architrave, wall, deep); f.panel(first + (cols - 1) * gap, r0, L.plinth, L.architrave, wall, deep);
    for (let i = 0; i < cols - 1; i++) {
      const l = first + i * gap, r = l + gap, x = (l + r) / 2;
      // Plate 115 shows these openings nearly filling the space between the columns.
      storey(f, l, r, L.plinth, L.belt, deep, { x, w: 1.95, y0: L.plinth + .02, y1: 5.8, door: true }, back);
      storey(f, l, r, L.floor, L.string, deep, { x, w: 1.35, y0: 8.3, y1: 11.9 }, back);
      storey(f, l, r, L.attic, L.architrave, deep, { x, w: 1.95, y0: 13.85, y1: 15.4 }, back);
      if (!light) hood(f, x, 1.35, 12, deep);
      f.block(x - 2, x + 2, deep, deep + .5, L.floor + .1, L.floor + 1.12, trim, true);
    }
    f.block(l0, r0, deep, deep + .14, L.belt, L.floor, trim, true);
    f.block(l0, r0, deep, deep + .08, L.string, L.attic, trim, true);
    for (let i = 0; i < cols; i++) column(f, first + i * gap, -.98);
    const pedestals = [[.5, 'obelisk'], [2.1, 'obelisk'], [l0 - .5, 'obelisk']];
    for (let i = 0; i < cols; i++) pedestals.push([first + i * gap, i % 2 ? 1 : -1]);
    pedestals.push([r0 + .5, 'obelisk'], [f.len - 2.1, 'obelisk'], [f.len - .5, 'obelisk']);
    crown(f, pedestals);
  }

  const sides = ring.map((p, i) => frame(p, ring[(i + 1) % 4]));
  endSide(sides[0]); longSide(sides[1]); endSide(sides[2]); longSide(sides[3]);

  // The roof: a low slope from behind the parapet up to the lantern, whose Court end is
  // round, with a band of lights under its eave and a hipped lid.
  const inset = (i) => sides[i].P(.5, -.5);
  const q = courtFirst(lantern.pts), base = lantern.base_m / k, eave = base + .55 * (lantern.height_m - lantern.base_m) / k;
  const ridge = lantern.height_m / k, tin = body.roof ?? '#869a94', lid = lantern.roof ?? '#7b806c';
  for (let i = 0; i < 4; i++) strip(inset(i), inset((i + 1) % 4), Y(L.coping - .1), Y(base), tin, q[(i + 1) % 4], q[i]);
  const along = [q[2][0] - q[1][0], q[2][1] - q[1][1]], run = Math.hypot(...along), u = along.map((c) => c / run);
  const across = [q[0][0] - q[1][0], q[0][1] - q[1][1]], R = Math.hypot(...across) / 2, v = across.map((c) => c / (2 * R));
  const A = [q[1][0] + R * u[0], q[1][1] + R * u[1]], B = [q[0][0] + R * u[0], q[0][1] + R * u[1]];
  const C = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const E = [(q[2][0] + q[3][0]) / 2 - R * u[0], (q[2][1] + q[3][1]) / 2 - R * u[1]];
  // The Casino's roof is pitched, with a low pediment toward the Court (plates 27 and 115).
  if (record.id === 'exposition_casino') {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], low = base + .24 * (ridge - base);
    const over = (p, c, d) => [p[0] + u[0] * d + (p[0] - c[0]) * .03, p[1] + u[1] * d + (p[1] - c[1]) * .03];
    const W = mid(q[0], q[1]), F = mid(q[2], q[3]);
    for (let i = 0; i < 4; i++) strip(q[i], q[(i + 1) % 4], Y(base), Y(low), wall);
    for (const [l, r, top, d] of [[q[0], q[1], W, -.7], [q[2], q[3], F, .7]]) {
      vertex(l, Y(low), trim); vertex(r, Y(low), trim); vertex(top, Y(ridge - .3), trim);
      // Raking cornice: a lip standing out from the pediment, and the shelf at its foot.
      const L0 = over(l, top, d), R0 = over(r, top, d), T = over(top, top, d);
      strip(L0, R0, Y(low - .3), Y(low + .15), trim);
      strip(l, r, Y(low + .15), Y(low + .15), trim, over(r, top, 0), over(l, top, 0));
      strip(L0, R0, Y(low + .15), Y(low + .15), trim, r, l);
      strip(l, r, Y(low - .3), Y(low - .3), shade, R0, L0);
      for (const [p0, p1] of [[L0, T], [T, R0]]) {
        const h = (z) => z === T ? ridge : low;
        vertex(p0, Y(h(p0) - .05), trim); vertex(p1, Y(h(p1) - .05), trim); vertex(p1, Y(h(p1) + .4), trim);
        vertex(p0, Y(h(p0) - .05), trim); vertex(p1, Y(h(p1) + .4), trim); vertex(p0, Y(h(p0) + .4), trim);
      }
    }
    const e = [over(q[0], W, -.7), over(q[1], W, -.7), over(q[2], F, .7), over(q[3], F, .7)], w0 = over(W, W, -.7), f0 = over(F, F, .7);
    strip(e[1], e[2], Y(low + .4), Y(ridge + .4), lid, f0, w0);
    strip(e[3], e[0], Y(low + .4), Y(ridge + .4), lid, w0, f0);
    return;
  }
  const turns = light ? 6 : 12, outline = [A, q[2], q[3], B];
  for (let i = 1; i < turns; i++) {
    const a = i * Math.PI / turns;
    outline.push([C[0] + R * (Math.cos(a) * v[0] - Math.sin(a) * u[0]), C[1] + R * (Math.cos(a) * v[1] - Math.sin(a) * u[1])]);
  }
  const sill = base + .25 * (eave - base), head = base + .82 * (eave - base);
  outline.forEach((p, i) => {
    const n = outline[(i + 1) % outline.length], len = Math.hypot(n[0] - p[0], n[1] - p[1]);
    const lights = i === 1 ? 0 : Math.max(1, Math.round(len / 2.6));
    strip(p, n, Y(base), Y(lights ? sill : eave), wall);
    if (!lights) return;
    strip(p, n, Y(head), Y(eave), trim);
    for (let j = 0; j < lights; j++) {
      const l = [p[0] + (n[0] - p[0]) * j / lights, p[1] + (n[1] - p[1]) * j / lights];
      const r = [p[0] + (n[0] - p[0]) * (j + 1) / lights, p[1] + (n[1] - p[1]) * (j + 1) / lights];
      vertex(l, Y(sill), pane, 1 / 256, 0); vertex(r, Y(sill), pane, 110 / 256, 0); vertex(r, Y(head), pane, 110 / 256, 1);
      vertex(l, Y(sill), pane, 1 / 256, 0); vertex(r, Y(head), pane, 110 / 256, 1); vertex(l, Y(head), pane, 1 / 256, 1);
    }
  });
  strip(A, q[2], Y(eave), Y(ridge), lid, E, C);
  vertex(q[2], Y(eave), lid); vertex(q[3], Y(eave), lid); vertex(E, Y(ridge), lid);
  strip(q[3], B, Y(eave), Y(ridge), lid, C, E);
  for (let i = 3; i < outline.length; i++) {
    vertex(outline[i], Y(eave), lid); vertex(outline[(i + 1) % outline.length], Y(eave), lid); vertex(C, Y(ridge), lid);
  }
}
