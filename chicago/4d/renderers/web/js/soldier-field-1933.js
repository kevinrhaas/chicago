import { applyFairFinish } from './fair-materials-1933.js';
import { drawTrack } from './soldier-track-1933.js';
import { drawBanks } from './soldier-bowl-1933.js';
import { stadiumWalk } from './soldier-steps-1933.js';
import { smoothRuns } from './smooth-normals.js';
/** The 1933 concrete horseshoe. Sanborn image 1 supplies the outline, heights and
 * colonnade limits. The outer wall and colonnades follow the surviving 1924 front and the
 * 1933 panorama (T-4602, MUSEUM-CAMPUS.md). Rows, counts, sizes and colors are reconstructed.
 * One opaque batch. The pitch stays open all the way to the north end. */
import * as THREE from 'three';

export function createCustom(building, ground, confidence, detail, context) {
  const [bowl, ...colonnades] = building.parts;
  const light = detail === 'light';
  const position = [], color = [], paint = new THREE.Color();
  const shafts = []; // T-4447: column runs shaded round (smooth-normals.js)
  const stone = 0xd4cab6, lightStone = 0xeee5d1, baseStone = 0xb9ab95;
  const trim = 0xc1b7a3, shade = 0x4a4741, under = 0x817665;
  const rise = Math.min(...bowl.pts.map(([e, n]) => ground(e, n)));
  const floor = -1.2;
  const mix = ([e, n], [f, m], k) => [e + (f - e) * k, n + (m - n) * k];
  const len = ([e, n], [f, m]) => Math.hypot(f - e, m - n);

  function vertex([e, n], y, tint) {
    position.push(e, rise + y, -n);
    paint.setHex(tint).toArray(color, color.length);
  }
  // In local east/north, a counterclockwise roof faces upward.
  function lid(a, b, c, d, y, tint) {
    vertex(a, y, tint); vertex(b, y, tint); vertex(c, y, tint);
    vertex(a, y, tint); vertex(c, y, tint); vertex(d, y, tint);
  }
  function wall(a, b, bottom, top, tint) {
    vertex(a, bottom, tint); vertex(b, bottom, tint); vertex(b, top, tint);
    vertex(a, bottom, tint); vertex(b, top, tint); vertex(a, top, tint);
  }
  function box([a, b, c, d], bottom, top, tint, cap = tint) {
    lid(a, b, c, d, top, cap);
    wall(a, b, bottom, top, tint); wall(b, c, bottom, top, tint);
    wall(c, d, bottom, top, tint); wall(d, a, bottom, top, tint);
  }

  // T-4602. The outer wall. The 1933 panorama (kaufmann_fabry_century_progress_panorama_1933)
  // shows a row of tall narrow windows round the bowl; the surviving east front
  // (commons_soldier_field_2023) gives the order: groups of three tall windows with
  // bronze grilles over a string course, and in the base under each group a pair of
  // doors between two small lights. Sizes are scaled from the 12.192 m wall.
  const pane = 0x39474b, grille = 0x4c5657, leaf = 0x4d6a58, joint = 0xb0a48f;
  function run(a, b) {
    const length = len(a, b);
    const at = (x, out = 0) => [a[0] + ((b[0] - a[0]) * x + (b[1] - a[1]) * out) / length,
      a[1] + ((b[1] - a[1]) * x - (b[0] - a[0]) * out) / length];
    const face = (l, r, lo, hi, out, tint) => wall(at(l, out), at(r, out), lo, hi, tint);
    const bar = (l, r, lo, hi, out, tint, cap = tint) => {
      const [p, q, m, k] = [at(l, out), at(r, out), at(r, 0), at(l, 0)];
      lid(p, q, m, k, hi, cap); // open at the back, which stands against the wall
      wall(p, q, lo, hi, tint); wall(q, m, lo, hi, tint); wall(k, p, lo, hi, tint);
      if (lo > 0) { // seen from below
        lid(k, m, q, p, lo, under);
      }
    };
    return { length, at, face, bar };
  }
  // A wall face with openings cut through it, a reveal .42 m deep round each and
  // the glass or the door standing at the back of the reveal.
  function pierced({ at, face }, from, to, lo, hi, holes, tint, plain) {
    const cuts = [from, to];
    for (const h of holes) cuts.push(h.l, h.r);
    cuts.sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) {
      const l = cuts[i - 1], r = cuts[i];
      if (r - l < 1e-6) continue;
      let y = lo;
      for (const h of holes.filter(h => h.l < r - 1e-6 && h.r > l + 1e-6).sort((p, q) => p.lo - q.lo)) {
        if (h.lo > y) face(l, r, y, h.lo, 0, tint);
        y = h.hi;
      }
      if (hi > y) face(l, r, y, hi, 0, tint);
    }
    const deep = -.42;
    for (const h of holes) {
      wall(at(h.l, 0), at(h.l, deep), h.lo, h.hi, baseStone);
      wall(at(h.r, deep), at(h.r, 0), h.lo, h.hi, baseStone);
      lid(at(h.l, 0), at(h.r, 0), at(h.r, deep), at(h.l, deep), h.lo, trim);
      lid(at(h.l, deep), at(h.r, deep), at(h.r, 0), at(h.l, 0), h.hi, under);
      const w = h.r - h.l, tall = h.hi - h.lo;
      if (h.door) {
        face(h.l, h.r, h.lo, h.hi, deep, leaf);
        const mid = (h.l + h.r) / 2;
        face(mid - .02, mid + .02, h.lo, h.hi, deep + .02, 0x24221f);
        for (const [l, r] of [[h.l + .14, mid - .14], [mid + .14, h.r - .14]]) {
          face(l, r, h.lo + .25, h.lo + 1.15, deep + .015, 0x3d5547);
          face(l, r, h.lo + 1.35, h.hi - .25, deep + .015, 0x3d5547);
        }
        continue;
      }
      face(h.l, h.r, h.lo, h.hi, deep, pane);
      if (plain) continue;
      // The bronze grille: a border, uprights and rails; on Full a lozenge in each light.
      const cols = tall > 2 ? 3 : 2, rows = tall > 2 ? (light ? 4 : 5) : 2, g = deep + .1, t = light ? .035 : .025;
      // A phone gets the inner bars alone: the reveal makes the border.
      for (let k = light ? 1 : 0; k <= (light ? cols - 1 : cols); k++) {
        const x = Math.min(h.r - t, Math.max(h.l + t, h.l + w * k / cols));
        face(x - t, x + t, h.lo, h.hi, g, grille);
      }
      for (let k = light ? 1 : 0; k <= (light ? rows - 1 : rows); k++) {
        const y = Math.min(h.hi - t, Math.max(h.lo + t, h.lo + tall * k / rows));
        face(h.l, h.r, y - t, y + t, g + .004, grille);
      }
      if (!light) for (let j = 0; j < cols; j++) for (let k = 0; k < rows; k++) {
        const x = h.l + w * (j + .5) / cols, y = h.lo + tall * (k + .5) / rows, r = .13;
        vertex(at(x - r, g), y, grille); vertex(at(x, g), y - r, grille); vertex(at(x + r, g), y, grille);
        vertex(at(x - r, g), y, grille); vertex(at(x + r, g), y, grille); vertex(at(x, g), y + r, grille);
      }
    }
  }
  // One stretch of the outer wall, seen from outside on the right of a -> b, from
  // the ground to the wall's top. pavilion: metres at each end that stand forward
  // as the base of a corner pavilion. hidden(p) drops bays built over by a colonnade.
  function arcade(a, b, { pavilion = 0, hidden } = {}) {
    const f = run(a, b), { length, at, face, bar } = f;
    // On a phone the west side, seen only from over the railroad tracks, keeps its
    // windows, doors and courses but not the grilles and small trim.
    const plain = light && (a[0] + b[0]) / 2 < middle[0];
    const inner = length - 2 * pavilion;
    const bays = Math.max(1, Math.round(inner / 12.8)), pitch = inner / bays;
    for (let k = 0; k < bays; k++) {
      const x0 = pavilion + k * pitch, x1 = x0 + pitch, c = (x0 + x1) / 2;
      if (hidden?.(at(x0, .3)) && hidden(at(x1, .3))) continue;
      const wide = pitch > 9.4, holes = [];
      for (const d of wide ? [-3.15, 0, 3.15] : pitch > 6.2 ? [-1.575, 1.575] : [0]) {
        holes.push({ l: c + d - .65, r: c + d + .65, lo: 4.78, hi: 8.2 });
      }
      if (wide) holes.push({ l: c - .85, r: c + .85, lo: .12, hi: 3.05, door: true });
      if (!plain) for (const d of wide ? [-3.72, 3.72] : [0]) {
        holes.push({ l: c + d - .42, r: c + d + .42, lo: 1.62, hi: 2.92 });
      }
      pierced(f, x0, x1, floor, top, holes, stone, plain);
      if (!plain) for (const h of holes) if (h.lo > 4) bar(h.l - .12, h.r + .12, 4.6, 4.78, .1, lightStone);
      if (wide && !plain) {
        bar(c - 1.12, c - .85, floor, 3.32, .1, lightStone);
        bar(c + .85, c + 1.12, floor, 3.32, .1, lightStone);
        bar(c - 1.12, c + 1.12, 3.05, 3.32, .12, lightStone);
        // The surviving front carries a globe lamp each side of every door.
        if (!light) for (const d of [-1.55, 1.55]) bar(c + d - .11, c + d + .11, 2.3, 2.62, .3, 0xf7edd2);
      }
      for (const [l, r] of wide ? [[x0, c - 1.12], [c + 1.12, x1]] : [[x0, x1]]) bar(l, r, floor, .62, .14, baseStone, trim);
      if (!light) bar(x0, x1, 4.02, 4.24, .16, trim);
      bar(x0, x1, 4.24, 4.46, .3, lightStone);
      bar(x0, x1, 10.72, 11.02, .28, lightStone);
      bar(x0, x1, 11.7, top, .1, lightStone);
      // Cast-stone courses: fine recessed joints on the plain wall over the windows.
      if (!light) for (const y of [8.62, 9.32, 10.02]) face(x0, x1, y, y + .025, .006, joint);
    }
    if (!pavilion) return;
    for (const [x0, x1] of [[0, pavilion], [length - pavilion, length]]) {
      // The corner pavilion's base stands .7 m forward.
      const out = .7, g = run(at(x0, out), at(x1, out)), w = x1 - x0, c = w / 2;
      const holes = [{ l: c - .72, r: c + .72, lo: 4.5, hi: 8.2 }, { l: c - 1.45, r: c + 1.45, lo: .12, hi: 3.5, door: true }];
      pierced(g, 0, w, floor, top, holes, stone, plain);
      wall(at(x0, 0), at(x0, out), floor, top, stone);
      wall(at(x1, out), at(x1, 0), floor, top, stone);
      lid(at(x0, out), at(x1, out), at(x1, 0), at(x0, 0), top, lightStone);
      for (const [l, r] of [[0, c - 1.85], [c + 1.85, w]]) g.bar(l, r, floor, .62, .14, baseStone, trim);
      for (const d of [-1, 1]) {
        g.bar(c + d * 1.65 - .2, c + d * 1.65 + .2, floor, 3.86, .16, lightStone);
        g.bar(c + d * .92 - .2, c + d * .92 + .2, 4.46, 8.5, .12, lightStone);
      }
      g.bar(c - 1.85, c + 1.85, 3.5, 3.86, .2, lightStone);
      g.bar(c - 1.25, c + 1.25, 8.2, 8.62, .16, lightStone);
      g.bar(c - 1.42, c + 1.42, 8.62, 8.84, .32, lightStone);
      g.bar(0, w, 4.02, 4.24, .16, trim);
      g.bar(-.16, w + .16, 4.24, 4.46, .3, lightStone);
      g.bar(-.16, w + .16, 10.72, 11.02, .28, lightStone);
      g.bar(-.05, w + .05, 11.7, top, .1, lightStone);
      // Five plain discs under the cornice.
      for (let k = 0; k < 5; k++) disc(g, w * (k + .75) / 5.5, 9.72, .42, .1);
    }
  }
  function disc({ at }, x, y, r, out, tint = trim) {
    const n = light ? 8 : 18;
    for (let i = 0; i < n; i++) {
      const p = 2 * Math.PI * i / n, q = 2 * Math.PI * (i + 1) / n;
      const P = [at(x + r * Math.cos(p), out), y + r * Math.sin(p)], Q = [at(x + r * Math.cos(q), out), y + r * Math.sin(q)];
      vertex(at(x, out), y, tint); vertex(...P, tint); vertex(...Q, tint);
      if (light) continue;
      const p0 = at(x + r * Math.cos(p)), q0 = at(x + r * Math.cos(q));
      vertex(...P, baseStone); vertex(p0, P[1], baseStone); vertex(q0, Q[1], baseStone);
      vertex(...P, baseStone); vertex(q0, Q[1], baseStone); vertex(...Q, baseStone);
    }
  }
  const middle = bowl.pts.reduce(([x, y], [e, n]) => [x + e / bowl.pts.length, y + n / bowl.pts.length], [0, 0]);

  // Whether a point lies under a colonnade, whose own front stands there instead.
  const covered = ([e, n]) => colonnades.some(({ pts }) => pts.every(([x, y], i) => {
    const [u, v] = pts[(i + 1) % 4], [g, h] = pts[(i + 2) % 4];
    const turn = (p, q) => (u - x) * (q - y) - (v - y) * (p - x);
    return turn(e, n) * turn(g, h) >= 0;
  }));

  // The trace begins at the outer NE corner, then runs along the inside
  // of the bowl, then back along the outside. Pair corresponding stations.
  const half = bowl.pts.length / 2;
  const inside = bowl.pts.slice(1, half + 1);
  const outside = [bowl.pts[0], ...bowl.pts.slice(half + 1).reverse()];
  const top = bowl.height_m;
  const walk = stadiumWalk(building,context,rise);
  // The 1933 balloon photograph shows small dark openings under the
  // spectators. Use the same reveals as the outer wall, under a cap.
  function apron(a,b,y) {
    const bay=run(a,b), n=Math.floor(bay.length/2.75);
    const cuts=Array.from({length:n},(_,i)=>{
      const x=bay.length*(i+.5)/n;
      return {l:x-.37,r:x+.37,lo:.4,hi:.88};
    });
    pierced(bay,0,bay.length,-1.2,y,cuts,0xb4a892,true);
    bay.bar(0,bay.length,y-.13,y,.09,trim,lightStone);
  }

  // Small open steel lamp frames on the parapet, as seen looking
  // north in 1932 and 1933. The fixtures are unlit in the day scene.
  function floodlights() {
    for (const j of [3,7,11,15,19,23]) {
      const {at,length}=run(outside[j-1],outside[j]);
      const pt=(x,z)=>at(length/2+x,z);
      const steel=0x454746;
      const rail=(x,w,z,d,h,t,c)=>{
        const a=pt(x-w/2,z+d/2),b=pt(x+w/2,z+d/2);
        const f=pt(x+w/2,z-d/2),g=pt(x-w/2,z-d/2);
        box([a,b,f,g],top+h,top+h+t,c);
        lid(g,f,b,a,top+h,c);
      };
      for (const side of [-1,1]) {
        rail(side*.82,.115,.16,.13,.82,5.2,steel);
        for (let k=0;k<3;k++){
          // Diagonal braces seen from the field and the street.
          const a=pt(side*.82,.16+side*.01),b=pt(-side*.82,.16+side*.01);
          const lo=top+.85+k*1.72;
          for(const [u,v,y,h] of [[a,b,lo,lo+1.65],[b,a,lo+1.65,lo]]){
            for(const [p,z] of [[u,y],[v,h],[v,h+.09],[u,y],[v,h+.09],[u,y+.09]]) vertex(p,z,steel);
          }
        }
      }
      for(let k=1;k<=3;k++) rail(0,1.82,.16,.14,.78+k*1.72,.1,steel);
      rail(0,3.15,.14,.62,5.96,1.15,steel);
      for(let col=-2;col<=2;col++)for(let row=0;row<2;row++){
        const x=.62*col, y=top+6.26+.53*row;
        const corner=i=>[pt(x+.225*Math.cos(i*Math.PI/4),.48),y+.225*Math.sin(i*Math.PI/4)];
        for(let i=0;i<8;i++){
          vertex(pt(x,.54),y,0xe2d9ba);
          vertex(...corner(i),0xa7a89e);
          vertex(...corner(i+1),0xa7a89e);
        }
      }
    }
  }
  floodlights();
  drawTrack(inside,{lid,wall,vertex});
  drawBanks(inside,outside,top,{walk,wall,lid,covered,apron});
  for (let j = 1; j < half; ++j) arcade(outside[j],outside[j-1],{hidden:covered});
  // T-4602. The colonnades, to the surviving east front: an open pavilion of four
  // columns to a side at each end under a pediment, a double rank between, a frieze
  // of triglyphs and discs, and a low tiled roof. The 1933 panorama shows the
  // pavilion's open columns and pale cornice. Sanborn's 70 feet is taken as the
  // cornice; the pediments stand on it. Column counts and mouldings are estimates.
  const tile = 0x704337;
  for (const part of colonnades) {
    const { pts: [a, b, c, d], height_m: height } = part;
    const at = (u, v) => mix(mix(a, d, u), mix(b, c, u), v);
    const block = (l, r, front, back, base, y, tint, cap) =>
      box([at(l, front), at(l, back), at(r, back), at(r, front)], base, y, tint, cap);
    // The long face away from the pitch is the stadium's outer wall here.
    const eastward = len(mix(a, d, .5), middle) > len(mix(b, c, .5), middle);
    const outer = eastward ? [d, a] : [b, c];
    const [p, q] = outer, mid = mix(p, q, .5);
    const right = [(q[1] - p[1]), -(q[0] - p[0])];
    const out = right[0] * (mid[0] - middle[0]) + right[1] * (mid[1] - middle[1]) > 0;
    const front = out ? [p, q] : [q, p];
    const ring = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      const s = ring[i], t = ring[(i + 1) % 4];
      if ((s === front[0] && t === front[1]) || (s === front[1] && t === front[0])) continue;
      wall(s, t, floor, top, baseStone);
    }

    const long = len(...front), deep = len(a, b), side = 13 / long; // pavilion's share of the length
    arcade(front[0], front[1], { pavilion: 13 });
    block(0, 1, 0, 1, top, top + .2, lightStone);
    walk.floor([a,b,c,d],top+.2);
    walk.wall([front[0],front[1]], part);
    const base = top + .2, neck = height - 2.62, cap = height - 2.28;
    // Round shafts (T-4447), alternately lit and shaded so the flutes read.
    const sides = light ? 8 : 16;
    const column = (u, v) => {
      const [e, n] = at(u, v);
      const foot = r => Array.from({ length: sides }, (_, j) =>
        [e + r * Math.cos(2 * Math.PI * j / sides), n + r * Math.sin(2 * Math.PI * j / sides)]);
      const rings = [[foot(.8), base], [foot(.64), neck], [foot(.92), cap - .06]];
      const footRing = rings[0][0].filter((_, k) => light || k % 2 === 0);
      walk.wall([...footRing, footRing[0]], part);
      shafts.push([position.length / 3, position.length / 3 + sides * 12, 40]);
      for (let i = 1; i < rings.length; i++) for (let j = 0; j < sides; ++j) {
        const k = (j + 1) % sides, [lo, y0] = rings[i - 1], [hi, y1] = rings[i];
        const tint = i === 2 ? lightStone : j % 2 ? 0xd9cfba : lightStone;
        vertex(lo[j], y0, tint); vertex(lo[k], y0, tint); vertex(hi[k], y1, tint);
        vertex(lo[j], y0, tint); vertex(hi[k], y1, tint); vertex(hi[j], y1, tint);
      }
      const x = .95 / long, z = .95 / deep;
      block(u - x, u + x, v - z, v + z, cap - .06, cap + .22, lightStone);
    };
    for (const end of [0, 1]) {
      const place = t => end ? 1 - side * (1 - t) : side * t;
      for (const t of [.075, .33, .67, .925]) for (const v of [.06, .94]) column(place(t), v);
      for (const v of [.3, .7]) column(place(end ? .925 : .075), v);
    }
    const count = 32 - 2 * 4; // NPS double file of 32, including the two pavilion fronts.
    for (let i = 0; i < count; i++) for (const v of [.1, .9]) column(side + (i + .5) * (1 - 2 * side) / count, v);
    // Architrave, frieze and cornice: the slab's soffit shows between the ranks.
    const beam = (l, r, f0, f1, spread) => {
      block(l, r, f0, f1, cap + .2, height - 1.42, stone);
      block(l, r, f0, f1, height - 1.42, height - .6, trim);
      const x = spread / long, z = spread / deep;
      block(l - x * .35, r + x * .35, f0 - z * .35, f1 + z * .35, height - .6, height - .42, under);
      block(l - x, r + x, f0 - z, f1 + z, height - .42, height, lightStone);
      const under0 = [at(l, f0), at(r, f0), at(r, f1), at(l, f1)];
      lid(...under0, cap + .2, under);
      lid(at(l - x, f0 - z), at(r + x, f0 - z), at(r + x, f1 + z), at(l - x, f1 + z), height - .42, under);
    };
    beam(side, 1 - side, .045, .955, .62);
    beam(0, side, 0, 1, .7);
    beam(1 - side, 1, 0, 1, .7);
    // Triglyphs and discs along the outer front and round the pavilions' ends.
    const order = (s, t, lift) => {
      const f = run(s, t), n = Math.max(2, Math.round(f.length / 1.72)), y0 = height - 1.42, y1 = height - .6;
      f.bar(0, f.length, y0 - .09, y0, lift + .07, lightStone);
      for (let k = 0; k <= n; k++) {
        const x = Math.min(f.length - .3, Math.max(.3, f.length * k / n));
        if (light) f.face(x - .3, x + .3, y0, y1, lift + .07, lightStone);
        else f.bar(x - .3, x + .3, y0, y1, lift + .07, lightStone);
        for (const g of light ? [0] : [-.1, .1]) f.face(x + g - .035, x + g + .035, y0 + .03, y1 - .1, lift + .076, under);
        // On a phone the west front, over the railroad, keeps its triglyphs alone.
        if (k < n && (!light || eastward)) disc({ at: (x, o = 0) => f.at(x, o + lift) }, x + f.length / n / 2 + (k ? 0 : -.15), (y0 + y1) / 2, .3, .05, lightStone);
      }
    };
    const [s, t] = front, along = (k, o = 0) => {
      const f = run(s, t);
      return f.at(k * f.length, o);
    };
    order(along(side), along(1 - side), -.045 * deep);
    order(along(0), along(side), 0);
    order(along(1 - side), along(1), 0);
    const far = o => run(s, t).at(o, -deep);
    order(far(0), along(0), 0);
    order(along(1), far(long), 0);
    // Repeat the order on the face seen from the stands.
    const inward = eastward ? [b,c] : [d,a];
    const inner = run(...inward);
    order(inner.at(side*inner.length),inner.at((1-side)*inner.length),-.045*deep);
    order(inner.at(0),inner.at(side*inner.length),0);
    order(inner.at((1-side)*inner.length),inner.at(inner.length),0);
    // The green rail between the columns.
    const rail = run(along(side, -.1 * deep), along(1 - side, -.1 * deep));
    for (const y of [.14, .92]) rail.face(0, rail.length, base + y, base + y + .09, 0, leaf);
    for (let x = .2; x < rail.length; x += light ? 1.15 : .575) rail.face(x - .035, x + .035, base + .1, base + 1, -.01, leaf);
    // Low roofs: one ridge along the colonnade, and a pediment over each pavilion.
    const ridge = .5, high = height + 1.45;
    // Walk around the perimeter, eave to eave, then back along the
    // ridge. The old crossed diagonal left a half-slope open to the sky.
    const slope = (l, r, f, b, y0, y1, tint) => {
      vertex(l, y0, tint); vertex(r, y0, tint); vertex(f, y1, tint);
      vertex(l, y0, tint); vertex(f, y1, tint); vertex(b, y1, tint);
    };
    const coping = (a,b,y) => {
      const {at,length} = run(a,b);
      const lo=at(0,.13), hi=at(length,.13);
      slope(lo,hi,b,a,y-.025,y+.105,0x8b533b);
      slope(at(length,-.13),at(0,-.13),a,b,y-.025,y+.105,0x8b533b);
    };
    const [m0, m1] = [at(side, ridge), at(1 - side, ridge)];
    slope(at(1 - side, 0), at(side, 0), m0, m1, height, high - .25, tile);
    slope(at(side, 1), at(1 - side, 1), m1, m0, height, high - .25, tile);
    coping(m0,m1,high-.25);
    // The long roof dies against the gables. Close both junctions.
    for (const [u,first] of [[side,true],[1-side,false]]) {
      vertex(at(u,first?0:1),height,tile);
      vertex(at(u,first?1:0),height,tile);
      vertex(at(u,ridge),high-.25,tile);
    }
    for (const [l, r] of [[0, side], [1 - side, 1]]) {
      const h = (l + r) / 2, x = .7 / long, z = .7 / deep;
      const F = at(h, -z), B = at(h, 1 + z);
      coping(F,B,high);
      slope(at(l - x, -z), at(l - x, 1 + z), B, F, height, high, tile);
      slope(at(r + x, 1 + z), at(r + x, -z), F, B, height, high, tile);
      for (const [u, v, w, inset] of [[r, l, F, z], [l, r, B, -z]]) {
        const v0 = w === F ? 0 : 1;
        // The recessed tympanum and the two raking cornices over it.
        const g = run(at(u + (w === F ? x : -x), v0 - inset), at(v + (w === F ? -x : x), v0 - inset));
        const half = g.length / 2, rise = high - height;
        vertex(g.at(0, -.3), height, trim); vertex(g.at(g.length, -.3), height, trim); vertex(g.at(half, -.3), high, trim);
        for (const [q0, q1] of [[0, half], [half, g.length]]) {
          const y = k => height + rise * (1 - Math.abs(k - half) / half);
          const quad = (A, B2, C, D, tint) => { for (const [P, Y] of [A, B2, C, A, C, D]) vertex(P, Y, tint); };
          quad([g.at(q0), y(q0)], [g.at(q1), y(q1)], [g.at(q1), y(q1) + .3], [g.at(q0), y(q0) + .3], lightStone);
          quad([g.at(q0), y(q0) + .3], [g.at(q1), y(q1) + .3], [g.at(q1, -.4), y(q1) + .3], [g.at(q0, -.4), y(q0) + .3], lightStone);
          quad([g.at(q0, -.3), y(q0)], [g.at(q1, -.3), y(q1)], [g.at(q1), y(q1)], [g.at(q0), y(q0)], under);
        }
        // A leaf ornament on the peak and at each foot, in outline only.
        for (const [k, big] of [[.35, .7], [half, 1], [g.length - .35, .7]]) {
          const y = height + rise * (1 - Math.abs(k - half) / half) + .28;
          g.bar(k - .34 * big, k + .34 * big, y, y + .24 * big, 0, lightStone);
          const leafRing = [[-.3, .2], [.3, .2], [.42, .62], [.22, 1.05], [0, 1.3], [-.22, 1.05], [-.42, .62]];
          for (const o of [-.05, -.2]) for (let i = 1; i + 1 < leafRing.length; i++) {
            const tri = [leafRing[0], leafRing[i], leafRing[i + 1]];
            if (o < -.1) tri.reverse();
            for (const [dx, dy] of tri) vertex(g.at(k + dx * big, o), y + dy * big, trim);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(position.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry,[[0,geometry.getAttribute('position').count,32],...shafts]); // T-4447: round parts shade smooth
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:soldier-field-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
