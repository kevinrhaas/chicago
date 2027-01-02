// SPDX-License-Identifier: GPL-3.0-or-later
// T-4936. LaSalle Street and the blocks west of Dearborn. The fronts are drawn by the
// downtown module. This adds their signs, the walks, the lamps and the Board of Trade's tower.
// tools/downtown_west_1893.py places them. See docs/RESEARCH/worlds-fairs/1893/downtown/WEST.md.
import { createDowntownFronts, createFrontTiles } from './downtown-fronts-1893.js';
import { lettering } from './fair-signs-1893.js';

const PITCHED = new Set(['mansard', 'pavilions', 'palmer', 'music']);
const WALK = .042, CURB = .13, flags = ['#bdb4a2', '#b6ad9b', '#c0b7a6', '#b9b09e'];
const iron = '#37403e', glass = '#e9dfba', gilt = '#ffe2a2', granite = '#a9a294', slate = '#505458';

const mix = (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
const span = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);

/** The carried name on the first street side, over the shop windows. */
function signboard(front, text, light, vertex) {
  const { pts, height_m: height, stories, style, faces, profile } = front;
  const rise = PITCHED.has(style) ? Math.min(height*.16, 4) : 0;
  const eave = height-rise, floors = stories-(rise ? 1 : 0);
  const shops = Math.min(eave*.83, 5.43, eave/floors*1.37);
  const wide = [...faces].sort((i, j) => span(pts[j], pts[(j+1)%4])-span(pts[i], pts[(i+1)%4]));
  for (const index of (light ? wide.slice(0, 1) : faces.length > 2 ? wide.slice(0, 2) : wide)) {
    const a = pts[index], b = pts[(index+1)%4], w = span(a, b);
    const ux = (b[0]-a[0])/w, uy = (b[1]-a[1])/w;
    const face = (color, ...corners) => {
      const order = corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
      for (const i of order) {
        const [x, y, z] = corners[i];
        vertex([a[0]+ux*x-uy*z, a[1]+uy*x+ux*z], y, color);
      }
    };
    const board = Math.min(w-.9, text.length*.56+1), y = shops-(profile ? .8 : .95);
    const z = profile ? -.17 : -.34;
    face('#4a3a2c', [(w-board)/2, y-.1, z], [(w+board)/2, y-.1, z], [(w+board)/2, y+.68, z], [(w-board)/2, y+.68, z]);
    lettering(face, text, w/2, y, z-.015, board-.5, .56, gilt, light ? 'sans' : 'roman');
  }
}

/** Flags from the lot line to the curb, and a low curb stone. */
function walk(block, light, vertex) {
  const { lot, curb } = block;
  const quad = (a, b, c, d, h, color) => { for (const p of [a, b, c, a, c, d]) vertex(p, h, color); };
  for (let i = 0; i < 4; i++) {
    const j = (i+1)%4, run = span(curb[i], curb[j]);
    if (span(curb[i], lot[i]) < .2 && span(curb[j], lot[j]) < .2) continue;
    const pieces = light ? 1 : Math.max(1, Math.round(run/6));
    for (let k = 0; k < pieces; k++) {
      const s = k/pieces, t = (k+1)/pieces;
      quad(mix(curb[i], curb[j], s), mix(curb[i], curb[j], t), mix(lot[i], lot[j], t), mix(lot[i], lot[j], s),
        WALK, flags[(k*3+i+(k>>1))%4]);
    }
    const depth = Math.max(span(curb[i], lot[i]), .5), inner = [mix(curb[i], lot[i], .3/depth), mix(curb[j], lot[j], .3/depth)];
    quad(curb[i], curb[j], inner[1], inner[0], CURB, '#cfc7b2');
    for (const [p, q] of [[curb[i], curb[j]], [inner[1], inner[0]]])
      for (const [v, h] of [[p, 0], [q, 0], [q, CURB], [p, 0], [q, CURB], [p, CURB]]) vertex(v, h, '#938978');
  }
  // The ground inside the block: courts, light wells and yards.
  quad(...lot, .02, '#8a8172');
}

function lathe(vertex, [e, n], rows, color, sides) {
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < sides; i++) {
    const at = (j, [h, r]) => [[e+r*Math.cos(j*2*Math.PI/sides), n+r*Math.sin(j*2*Math.PI/sides)], h];
    const [a, b, c, d] = [at(i, rows[k-1]), at(i+1, rows[k-1]), at(i+1, rows[k]), at(i, rows[k])];
    for (const [p, h] of [a, b, c, a, c, d]) vertex(p, h, color);
  }
}

/** Gas lamps at the corners and the middle of each side, a pace in from the curb. */
function lamps(block, light, vertex) {
  const { lot, curb } = block, sides = light ? 4 : 7;
  for (let i = 0; i < 4; i++) {
    const j = (i+1)%4;
    if (span(curb[i], lot[i]) < .2) continue;
    for (const t of light ? [.1, .55] : [.1, .4, .7]) {
      const edge = mix(curb[i], curb[j], t), back = mix(lot[i], lot[j], t), d = span(edge, back);
      if (d < 2) continue;
      const p = mix(edge, back, .75/d);
      lathe(vertex, p, light ? [[0, .17], [.8, .1], [3.6, .07]] : [[0, .2], [.72, .14], [.85, .09], [3.5, .06], [3.6, .17]], iron, sides);
      lathe(vertex, p, [[3.6, .17], [4.0, .24]], glass, sides);
      lathe(vertex, p, [[4.0, .27], [4.3, 0]], iron, sides);
    }
  }
}

/** Chimneys and a skylight, so that the roofs are not bare from above. Reconstructed. */
function roofPieces(front, index, vertex) {
  const [sw, se, ne, nw] = front.pts, h = front.height_m;
  const rise = PITCHED.has(front.style) ? .3 : .1;
  const at = (x, y) => mix(mix(nw, ne, x), mix(sw, se, x), y);
  const box = (x0, y0, x1, y1, z, color, top) => {
    const r = [at(x0, y1), at(x1, y1), at(x1, y0), at(x0, y0)];
    for (let i = 0; i < 4; i++) { const j = (i+1)%4;
      for (const [p, y] of [[r[i], h], [r[j], h], [r[j], h+z], [r[i], h], [r[j], h+z], [r[i], h+z]]) vertex(p, y, color); }
    for (const i of [0, 1, 2, 0, 2, 3]) vertex(r[i], h+z, top);
  };
  const w = span(nw, ne), d = span(nw, sw), x = rise+.06+.16*(index%3);
  const cx = 1.1/w, cy = .8/d;
  const big = Math.min(w, d) > 24, sx = (big ? .32*w : 2.6)/w/2, sy = (big ? .34*d : 4.2)/d/2;
  for (const y of d > 30 ? [rise+.05, .5, .95-rise-cy] : [rise+.05]) {
    const clear = y+cy < .5-sy || y > .5+sy ? x : Math.min(x, .5-sx-cx-.02);   // Beside the skylight.
    box(clear, y, clear+cx, y+cy, 1.5+.35*(index%3), '#85523c', '#3a3634');
  }
  if (Math.min(w, d) > 11) {
    box(.5-sx, .5-sy, .5+sx, .5+sy, big ? 1.1 : .6, '#6c6a63', '#93a7ab');
  }
}

/** The guide of 1893: a clock tower 322 feet high at the head of LaSalle Street. */
function boardOfTradeTower(front, light, vertex) {
  const [, , ne, nw] = front.pts, sw = front.pts[0], w = span(nw, ne), d = span(nw, sw);
  const top = 322*.3048, half = 5.2, mid = w/2, main = front.height_m;
  const at = (x, y) => [0, 1].map(i => nw[i]+(ne[i]-nw[i])*x/w+(sw[i]-nw[i])*y/d);
  const ring = (r, out = 0) => [at(mid-r, 2*half+r-half), at(mid+r, 2*half+r-half), at(mid+r, half-r-out), at(mid-r, half-r-out)];
  const wall = (ra, ha, rb, hb, color) => {
    const a = ring(ra), b = ring(rb);
    for (let i = 0; i < 4; i++) { const j = (i+1)%4;
      for (const [p, h] of [[a[i], ha], [a[j], ha], [b[j], hb], [a[i], ha], [b[j], hb], [b[i], hb]]) vertex(p, h, color); }
  };
  wall(half, main-4, half, 68, granite); wall(half, 68, half+.7, 68.6, '#c2b8a1'); wall(half+.7, 68.6, half+.7, 69.4, '#c2b8a1');
  wall(half+.7, 69.4, half*.86, 70, slate); wall(half*.86, 70, half*.86, 78, granite); wall(half*.86, 78, half, 78.5, '#c2b8a1');
  wall(half, 78.5, .25, top-4, slate); wall(.12, top-4, .05, top, iron);
  // Clock faces and tall louvred openings on the four sides of the shaft.
  const r = ring(half);
  for (let i = 0; i < 4; i++) {
    const a = r[i], b = r[(i+1)%4], run = span(a, b), ux = (b[0]-a[0])/run, uy = (b[1]-a[1])/run;
    const p = (x, out) => [a[0]+ux*x+uy*out, a[1]+uy*x-ux*out], n = light ? 10 : 20;
    for (let k = 0; k < n; k++) {
      const q = j => { const t = j*2*Math.PI/n; return [p(run/2+2*Math.cos(t), .09), 63.6+2*Math.sin(t)]; };
      for (const [v, h] of [[p(run/2, .09), 63.6], q(k), q(k+1)]) vertex(v, h, '#ece6d2');
    }
    for (const [x0, x1, y0, y1, out] of [[run/2-.07, run/2+.07, 63.6, 65.3, .13], [run/2, run/2+1.1, 63.5, 63.7, .13],
      [run*.16, run*.3, 44, 58, .07], [run*.43, run*.57, 44, 58, .07], [run*.7, run*.84, 44, 58, .07]])
      for (const [x, h] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) vertex(p(x, out), h, '#2f2f30');
  }
}

export function createDowntownWest(doc, ground, confidence, detail) {
  const fronts = doc.west_fronts;
  const built = createDowntownFronts(fronts, ground, confidence, detail);
  for (const { piece } of built.pieces) piece.name = piece.name.replace('downtown-1893', 'downtown-west-1893');
  const byId = new Map(fronts.map(f => [f.id, f]));
  const center = ring => [0, 1].map(i => ring.reduce((sum, p) => sum+p[i], 0)/4);
  const fittings = [
    ...doc.west_walks.map(block => {
      const [e, n] = center(block.lot);
      return { ...doc.west_ground, pts: block.curb, e, n, draw: (light, vertex) => { walk(block, light, vertex); lamps(block, light, vertex); } };
    }),
    ...Object.entries(doc.west_signs).map(([id, text]) => {
      const front = byId.get(id);
      return { ...front, draw: (light, vertex) => signboard(front, text, light, vertex) };
    }),
    ...(detail === 'light' ? [] : fronts.map((front, i) => ({ ...front, draw: (light, vertex) => roofPieces(front, i, vertex) }))),
    ...fronts.filter(f => f.id.endsWith('_board_of_trade'))
      .map(front => ({ ...front, draw: (light, vertex) => boardOfTradeTower(front, light, vertex) })),
  ];
  const fixed = createFrontTiles(fittings, ground, confidence, detail, 'downtown-west-walks',
    (record, base, light, vertex) => { record.draw(light, vertex); return 0; });
  // The walks and signs add nothing to walk into.
  return { ...built, pieces: [...built.pieces, ...fixed.pieces] };
}
