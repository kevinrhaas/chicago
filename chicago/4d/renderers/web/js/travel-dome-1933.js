// SPDX-License-Identifier: GPL-3.0-or-later
/** The Travel and Transport dome, T-4661. Sanborn sheets 4 and 5 draw a tall folded wall
 * (126 feet, dashed) standing well inside a wide low base (15 feet, solid) with twelve
 * projecting buttresses, three to a quarter. The first season's Official Guide, p. 45, and the
 * June 1934 colour plate agree with that plan; TRAVEL-VIEWS.md gives the measurements and says
 * which heights, colours and fittings are read from a photograph and which are estimates.
 *
 * Everything is placed from the dome part's own corners: `at(a, r)` is a bearing in degrees
 * clockwise from the east entrance and a radius, `bay(k)` a frame facing out of quarter k. */

export const DOME_PAINT = {
  green: 0x5a9672, shade: 0x4a8161, edge: 0xb9d2b4, navy: 0x34457f, blade: 0xc3d0da,
  gold: 0xffce78, joint: 0xd8a75c, tan: 0xdd8f4c, flute: 0xb96d35, stripe: 0x4257a6,
  roof: 0xb4b9b7, seam: 0x969d9c, pane: 0x26405a, dark: 0x315264, bronze: 0x6b5a4a,
  yellow: 0xe9c24c, orange: 0xd98238, leaf: 0x5c9a55,
};
// Metres, from the plan at two pixels to the foot and from the photographs' solved cameras.
export const DOME = {
  ridge: 31.9, valley: 25.9, recess: 25, base: 50.3, buttress: 51.6, door: 43.4,
  parapet: 8.3, head: 34.3, fascia: 36.5, crown: 38.1, mast: 46.8, fanFoot: 15, fanHead: 30.4,
  fanHalf: 4.35, towers: [23, 45, 67], valleys: [33.5, 56.5],
};

export function drawTravelDome({ vertex, prism, round, parts, light }) {
  const P = DOME_PAINT, D = DOME, plan = parts[5].pts;
  const ridges = [0, 1, 2, 3].flatMap(k => [0, 2, 4].map(j => plan[k * 7 + j]));
  const center = [0, 1].map(j => ridges.reduce((s, p) => s + p[j], 0) / ridges.length);
  const first = Math.atan2(ridges[0][0] - center[0], ridges[0][1] - center[1]);
  const axis = first - D.towers[0] * Math.PI / 180;
  const at = (a, r) => {
    const t = axis + a * Math.PI / 180;
    return [center[0] + r * Math.sin(t), center[1] + r * Math.cos(t)];
  };
  const lerp = (p, q, t) => p.map((v, j) => v + (q[j] - v) * t);
  // One flat face from a to b, seen from outside when a to b runs clockwise in plan.
  function quad(a, b, la, lb, ha, hb, tint) {
    vertex(b, lb, tint); vertex(a, la, tint); vertex(a, ha, tint);
    vertex(b, lb, tint); vertex(a, ha, tint); vertex(b, hb, tint);
  }
  const off = (a, b, d) => {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = -(b[1] - a[1]) / w * d, v = (b[0] - a[0]) / w * d;
    return [[a[0] + u, a[1] + v], [b[0] + u, b[1] + v]];
  };
  // A slab standing d proud of the line a to b.
  function slab(a, b, back, front, low, high, tint, top = tint) {
    const [p, q] = off(a, b, back), [r, s] = off(a, b, front);
    prism([p, q, s, r], low, high, tint, top);
  }
  // A round bar between two points, each [e, n] and a height.
  const rod = light ? 4 : 6;
  function bar(p, y, q, z, radius, tint, end = radius) {
    const d = [q[0] - p[0], z - y, -(q[1] - p[1])], w = Math.hypot(...d), g = d.map(v => v / w);
    const flat = Math.hypot(g[0], g[2]);
    const u = flat < 1e-4 ? [1, 0, 0] : [-g[2] / flat, 0, g[0] / flat];
    const v = [g[1] * u[2] - g[2] * u[1], g[2] * u[0] - g[0] * u[2], g[0] * u[1] - g[1] * u[0]];
    const put = (o, h, r, i) => {
      const a = i * 2 * Math.PI / rod, c = r * Math.cos(a), s = r * Math.sin(a);
      vertex([o[0] + u[0] * c + v[0] * s, o[1] - u[2] * c - v[2] * s], h + u[1] * c + v[1] * s, tint);
    };
    round(() => {
      for (let i = 0; i < rod; i++) {
        put(p, y, radius, i); put(p, y, radius, i + 1); put(q, z, end, i + 1);
        put(p, y, radius, i); put(q, z, end, i + 1); put(q, z, end, i);
      }
    }, 70, 180);
  }

  // The long gallery wing stands across the west side, and hides whatever falls behind its face.
  const inside = (p, poly) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x, y] = poly[i], [u, v] = poly[j];
      if (y > p[1] !== v > p[1] && p[0] < (u - x) * (p[1] - y) / (v - y) + x) hit = !hit;
    }
    return hit;
  };
  const wing = p => [1, 2].some(i => inside(p, parts[i].pts));

  /* The low base: plain gold walls between the buttresses. */
  prism(parts[0].pts, -1, D.parapet - .7, P.gold, P.roof);
  function wall(a, b, low = -.6, joints = true) {
    if (wing(a) && wing(b)) return;
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    slab(a, b, -.42, .02, low, D.parapet, P.gold);
    slab(a, b, -.46, .1, D.parapet - .34, D.parapet + .06, P.gold);
    slab(a, b, 0, .09, -.6, .35, P.joint);
    const n = joints ? Math.round(w / (light ? 4.88 : 2.44)) : 0;
    for (let k = 1; k < n; k++) slab(lerp(a, b, k / n - .03 / w), lerp(a, b, k / n + .03 / w), 0, .045, .35, D.parapet - .34, P.joint);
  }
  // A buttress: battered face, shouldered head, two pale stripes carried over it.
  function buttress(a) {
    const half = 3.1, l = at(a - half, D.base), r = at(a + half, D.base);
    if (wing(at(a, D.buttress))) return;
    const profile = [[-4.4, 7.6], [-.5, 9.5], [.95, 8.1], [1.75, -.6]];
    const place = (p, d) => off(l, r, d)[p];
    for (let j = 1; j < profile.length; j++) {
      const [d, y] = profile[j - 1], [e, z] = profile[j];
      const a0 = place(0, d), b0 = place(1, d), a1 = place(0, e), b1 = place(1, e);
      vertex(b1, z, P.gold); vertex(a1, z, P.gold); vertex(a0, y, P.gold);
      vertex(b1, z, P.gold); vertex(a0, y, P.gold); vertex(b0, y, P.gold);
    }
    for (const [side, flip] of [[0, false], [1, true]]) {
      const ring = [...profile, [-4.4, -.6]].map(([d, y]) => [place(side, d), y]);
      for (let j = 2; j < ring.length; j++) {
        const t = flip ? [ring[0], ring[j - 1], ring[j]] : [ring[0], ring[j], ring[j - 1]];
        for (const [p, y] of t) vertex(p, y, P.gold);
      }
    }
    // The stripes: page 47 shows two, nested, turning at the shoulder on the buttress's cheek.
    const n = light ? 1 : 2;
    for (const side of [0, 1]) for (let s = 1; s <= n; s++) {
      const inset = s * .85, line = [[-4.4 + inset, 7.6 - inset * .5], [-.5 - inset * .2, 9.5 - inset], [.95 - inset * .75, 8.1 - inset], [1.75 - inset, -.3]];
      const out = side ? .05 : -.05;
      const shift = p => { const [x, y] = [r[0] - l[0], r[1] - l[1]], w = Math.hypot(x, y); return [p[0] + x / w * out, p[1] + y / w * out]; };
      for (let j = 1; j < line.length; j++) {
        bar(shift(place(side, line[j - 1][0])), line[j - 1][1], shift(place(side, line[j][0])), line[j][1], .075, P.edge);
      }
    }
  }

  /* The folded wall. */
  function plane(a, b, low, high, tint, sheets) {
    quad(a, b, low, low, high, high, tint);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 1; k < sheets; k++) slab(lerp(a, b, k / sheets - .025 / w), lerp(a, b, k / sheets + .025 / w), 0, .03, low, high - 1.3, P.shade);
    // The band along the head stands proud and throws a shadow, as both photographs show.
    slab(a, b, -.5, .24, high - 1.25, high, tint, P.roof);
  }
  const foot = D.parapet - .8, deck = D.head - .35;
  const frame = k => {
    const o = center, f = axis + k * Math.PI / 2, s = Math.sin(f), c = Math.cos(f);
    return (x, d) => [o[0] + s * d + c * x, o[1] + c * d - s * x];   // x to the right, looking in: left
  };
  const rim = [];
  for (let k = 0; k < 4; k++) {
    const q = 90 * k;
    const xy = frame(k), box = (x0, x1, d0, d1, low, high, tint, top) =>
      prism([xy(x0, d0), xy(x1, d0), xy(x1, d1), xy(x0, d1)], low, high, tint, top);
    // Towers and valleys between this entrance's right-hand ridge and the next one's left.
    const fold = [at(q + 23, D.ridge), at(q + 33.5, D.valley), at(q + 45, D.ridge), at(q + 56.5, D.valley), at(q + 67, D.ridge)];
    for (let j = 1; j < fold.length; j++) plane(fold[j - 1], fold[j], foot, D.head, P.green, light ? 2 : 4);
    // The bay beside each fan: the wall turns in from the ridge, then runs flat to the piers.
    const wallTo = side => [[side * 12.47, 29.36], [side * 9.7, 27], [side * 6.7, 25.6]].map(p => xy(...p));
    const right = wallTo(1).reverse(), left = wallTo(-1);   // both clockwise in plan
    for (const run of [left, right]) for (let j = 1; j < run.length; j++) {
      plane(run[j - 1], run[j], foot, D.head, P.green, light ? 1 : 2);
    }
    rim.push(...left, ...right, ...fold.slice(1, -1));
    // Two flat piers each side of the glass, the inner one taller and farther forward.
    for (const s of [-1, 1]) {
      const pier = (a, b, front, high, tint, low = foot) => box(...[s * a, s * b].sort((m, n) => m - n), 23.6, front, low, high, tint, tint);
      pier(5.65, 7.05, 26, D.head + .75, P.green);
      pier(D.fanHalf, 5.75, 26.5, D.head + 1.25, P.green);
      pier(D.fanHalf - .04, D.fanHalf + .1, 26.56, D.head + 1.2, P.edge);
      if (!light) for (const x of [6.35]) round(() => {
        const n = 6, c = xy(s * x, 25.9);
        const turn = i => { const a = axis + k * Math.PI / 2 - Math.PI / 2 + Math.PI * i / n; return [c[0] + .42 * Math.sin(a), c[1] + .42 * Math.cos(a)]; };
        for (let i = 0; i < n; i++) quad(turn(i), turn(i + 1), foot, foot, D.head + .7, D.head + .7, P.green);
      }, 40);
      // Stepped slabs at the foot of the fan, lowest toward the middle.
      for (const [a, b, front, high] of [[3.7, 7.2, 27, 16.6], [2.5, 4.8, 27.7, 15.5], [1.5, 3.5, 28.4, 14.4]]) {
        pier(a, b, front, high, P.green);
                if (!light) for (const [u, v, l] of [[a, b, high - .09], [a, a + .09, 8.6], [b - .09, b, 8.6]]) pier(u, v, front + .07, high + .06, P.edge, l);
      }
    }
    box(-1.7, 1.7, 23.6, 28, foot, 13.6, P.green, P.roof);
    // The fan: glass, thirteen blades from one low centre, and cross rails swept round it.
    const h = D.fanHalf, y0 = D.fanFoot, y1 = D.fanHead, face = 25.2;
    box(-h, h, 23.8, face, foot, y1 + 2.5, P.pane);
    const reach = a => {   // how far a blade runs before it meets a jamb or the head
      const t = a * Math.PI / 180, s = Math.abs(Math.sin(t)), c = Math.cos(t);
      return Math.min(s > 1e-6 ? h / s : 1e9, c > 1e-6 ? (y1 - y0) / c : 1e9);
    };
    const ray = (a, r, d) => [xy(r * Math.sin(a * Math.PI / 180), d), y0 + r * Math.cos(a * Math.PI / 180)];
    const blades = [0, 5.5, 11.5, 18.5, 28, 41, 60];
    for (const a of blades.flatMap(v => v ? [-v, v] : [0])) {
      const [p, y] = ray(a, .5, face + .16), [q, z] = ray(a, reach(a), face + .16);
      bar(p, y, q, z, .07, P.navy, .17);
      if (!light) { const [m, v] = ray(a, .5, face + .23), [n, w] = ray(a, reach(a), face + .33); bar(m, v, n, w, .025, P.blade, .06); }
    }
    // Sweep a continuous channel over the glass. Clip both edges of each
    // rail to the jambs separately, or tuck a short arc into the stepped
    // sill. Fixed angular samples used to leave the outer rails hanging.
    const w = light ? .06 : .04;
    for (let r = 2.4; r < y1 - y0; r += light ? 2.4 : 1.2) {
      const limit = radius => radius > h ? Math.asin(h / radius) : Math.acos(-.7 / radius);
      const steps = 2 * Math.ceil(limit(r) * r / (light ? 1.1 : .8));
      let prev;
      for (let i = 0; i <= steps; i++) {
        const point = (radius, depth) => {
          const a = (2 * i / steps - 1) * limit(radius);
          return [xy(radius * Math.sin(a), face + depth), y0 + radius * Math.cos(a)];
        };
        // A single ridge replaces the flat front and two returns on Light.
        const row = light ? [point(r - w, 0), point(r, .11), point(r + w, 0)] :
          [point(r - w, 0), point(r - w, .09), point(r + w, .09), point(r + w, 0)];
        if (prev) for (let j = 0; j < row.length - 1; j++) {
          for (const [v, y] of [prev[j], prev[j + 1], row[j + 1], prev[j], row[j + 1], row[j]]) vertex(v, y, P.navy);
        }
        prev = row;
      }
    }
    round(() => {   // the half-round plate over the blades' roots
      const n = light ? 8 : 14;
      for (let i = 0; i < n; i++) {
        const a = -90 + 180 * i / n, b = a + 180 / n, o = [xy(0, face + .42), y0 - .02], p = ray(a, 1.3, face + .42), q = ray(b, 1.3, face + .42);
        for (const [v, y] of [q, p, o]) vertex(v, y, P.navy);
      }
    }, 40);
    // Above it the crossed bracing, a dark band of glass, and the ribbed fascia.
    box(-h, h, 23.8, face + .08, y1 - .12, y1 + .12, P.navy);
    box(-h, h, 23.8, face + .08, y1 + 2.4, y1 + 2.64, P.navy);
    const bays = light ? 4 : 8;
    for (let i = 0; i < bays; i++) {
      const a = -h + 2 * h * i / bays, b = a + 2 * h / bays, m = (a + b) / 2;
      bar(xy(a, face + .14), y1 + .1, xy(m, face + .14), y1 + 2.4, .07, P.navy);
      bar(xy(m, face + .14), y1 + 2.4, xy(b, face + .14), y1 + .1, .07, P.navy);
    }
    box(-h, h, 23.8, face, y1 + 2.6, D.fascia, P.dark);
    box(-5.7, 5.7, 23.4, 25.7, D.head, D.fascia, P.navy, P.roof);
    if (!light) for (let i = 0; i <= 20; i++) {
      const x = -5.6 + 11.2 * i / 20;
      box(x - .06, x + .06, 25.7, 25.8, D.head + .1, D.fascia - .1, i % 5 ? P.navy : P.blade);
    }

    /* The three public entrances. The fourth quarter opens into the gallery wing. */
    if (k !== 2) {
      const half = 9.9, door = D.door;
      box(-half, half, 36, door, -1, D.parapet + .9, P.tan, P.roof);
      box(-half - .3, half + .3, 36.5, 41.2, D.parapet, 11, P.tan, P.roof);
      box(-half - .32, half + .32, 36.4, 41.26, 10.72, 11.05, P.gold);
      // The fluted band below the parapet and three blue courses under it.
      box(-half, half, door - .1, door + .34, 7.85, D.parapet + .95, P.flute, P.tan);
      const teeth = light ? 20 : 40;
      for (let i = 0; i < teeth; i++) {
        const x = -half + 2 * half * (i + .5) / teeth;
        box(x - .11, x + .11, door + .3, door + .44, 7.95, D.parapet + .72, P.tan);
      }
      for (const y of [4.95, 6.05, 7.15]) box(-half, half, door - .1, door + .2, y, y + .42, P.stripe);
      if (!light) for (const y of [5.72, 6.82]) box(-half, half, door - .1, door + .1, y, y + .07, P.edge);
      // Doors under the canopy: eight pairs, the number of leaves an estimate.
      box(-half, half, door - .1, door + .05, .02, 4.1, P.dark);
      const pairs = light ? 8 : 16;
      for (let i = 0; i <= pairs; i++) {
        const x = -half + 2 * half * i / pairs, w = i % 2 ? .05 : .11;
        box(x - w, x + w, door, door + .15, .02, 4.1, P.bronze);
      }
      box(-half, half, door, door + .14, 2.42, 2.6, P.bronze);
      box(-half, half, door, door + .12, .02, .28, P.bronze);
      if (!light) for (let i = 1; i < 16; i += 2) for (const s of [-.14, .14]) {
        const x = -half + 2 * half * i / 16 + s;
        box(x - .02, x + .02, door + .12, door + .19, .85, 1.3, P.blade);
      }
      // The canopy reaches past the curled ends of the base wall.
      box(-11.2, 11.2, door - .2, 48.6, 4.12, 4.62, P.bronze, P.roof);
      box(-11.24, 11.24, 48.56, 48.68, 4.2, 4.54, P.edge);
      const eaves = [xy(-11.2, door), xy(11.2, door), xy(11.2, 48.6), xy(-11.2, 48.6)];
      for (const i of [0, 2, 1, 0, 3, 2]) vertex(eaves[i], 4.12, P.edge);
      // The fin on the axis climbs from the walk, over the canopy and back to the parapet.
      const fin = [[50.1, -.6], [49.9, 2.4], [49.55, 4.7], [49, 6.7], [48.1, 8.7], [46.8, 10.5], [45.1, 12], [43.2, 13.1]];
      const band = y => y < 4.5 ? P.stripe : y < 8.6 ? P.leaf : y < 11.8 ? P.yellow : P.orange;
      for (const [x, w, lift] of light ? [[0, .85, 0]] : [[-.57, .27, 0], [0, .3, .16], [.57, .27, 0]]) for (let j = 1; j < fin.length; j++) {
        const [d, y] = fin[j - 1], [e, z] = fin[j], tint = band((y + z) / 2);
        const a = xy(x - w, d + lift), b = xy(x + w, d + lift), c = xy(x + w, e + lift), f = xy(x - w, e + lift);
        for (const [p, v] of [[b, y], [a, y], [f, z], [b, y], [f, z], [c, z]]) vertex(p, v, tint);
        // Its cheeks close back to one point behind the parapet.
        if (y >= 4.7) for (const [u, flip] of [[x - w, false], [x + w, true]]) {
          const t = [[xy(u, d + lift), y], [xy(u, 42.2), D.parapet - 1], [xy(u, e + lift), z]];
          for (const [v, m] of flip ? t.reverse() : t) vertex(v, m, tint);
        }
        if (y < 4.7) box(x - w, x + w, 48.7, Math.min(d, e) + lift - .02, y, z, tint);
      }
      // The base wall curls in to the doors.
      for (const s of [1, -1]) {
        const curl = [[13.2, 43.9], [14.2, 47.1], [15.3, 49.35], [19.9, 49.35]].map(([a, r]) => at(q + s * a, r));
        if (s < 0) curl.reverse();
        round(() => { for (let j = 1; j < curl.length; j++) wall(curl[j - 1], curl[j], -.6, false); }, 35);
      }
    }
    for (const a of D.towers) buttress(q + a);
    wall(at(q + 26.1, D.base), at(q + 41.9, D.base));
    wall(at(q + 48.1, D.base), at(q + 63.9, D.base));

    /* Twelve masts stand on the ridges and hold the roof up from outside. */
    for (const a of D.towers) {
      const deg = q + a, p = r => at(deg, r), tip = p(D.ridge - .35), top = D.mast;
      const edge = (r, y) => [p(r), y];
      // A tapering plate up the ridge, dark on its sides and pale on its edge.
      const across = (r, w) => { const c = p(r), t = axis + deg * Math.PI / 180; return [[c[0] - Math.cos(t) * w, c[1] + Math.sin(t) * w], [c[0] + Math.cos(t) * w, c[1] - Math.sin(t) * w]]; };
      const cut = [[foot, D.ridge + .5, D.ridge - .5], [D.head, D.ridge + .5, D.ridge - .5], [top - .3, D.ridge - .12, D.ridge - .5]];
      for (let j = 1; j < cut.length; j++) {
        const [y, f, b] = cut[j - 1], [z, g, c] = cut[j], w = .13;
        const [l0, r0] = across(f, w), [l1, r1] = across(g, w), [m0, s0] = across(b, w), [m1, s1] = across(c, w);
        const face4 = (u, v, m, n, tint) => { for (const [e, h2] of [[v, y], [u, y], [m, z], [v, y], [m, z], [n, z]]) vertex(e, h2, tint); };
        face4(l0, r0, l1, r1, P.blade); face4(r0, s0, r1, s1, P.navy);
        face4(s0, m0, s1, m1, P.navy); face4(m0, l0, m1, l1, P.navy);
      }
      prism([...across(D.ridge + .02, .24), ...across(D.ridge - .52, .24).reverse()], D.head - .4, top - .3, P.navy);
      // Two raked legs stand back on the wings of the fold.
      const legs = [-1, 1].map(s => { const c = p(D.ridge - 3.1), t = axis + deg * Math.PI / 180; return [c[0] + s * 3 * Math.cos(t), c[1] - s * 3 * Math.sin(t)]; });
      const post = p(D.ridge - .28), y = t => D.head + (top - .4 - D.head) * t;
      for (const leg of legs) {
        bar(leg, D.head - .4, tip, top - .4, .17, P.navy, .12);
        const m = lerp(leg, tip, .42);
        bar(post, y(.42), m, y(.42), .09, P.navy);
        bar(post, y(.02), m, y(.42), .09, P.navy);
      }
      if (!light) bar(lerp(legs[0], tip, .42), y(.42), lerp(legs[1], tip, .42), y(.42), .08, P.navy);
      prism([...across(D.ridge + .1, .36), ...across(D.ridge - .8, .36).reverse()], top - .4, top + .12, P.navy);
      // Cables in to the hanging roof, and out over the base to the buttress that anchors them.
      const roofAt = r => D.head + .75 + (D.crown - D.head - .75) * (1 - (r / 24) ** 2) + .1;
      bar(tip, top, at(deg, 3), roofAt(3), .05, P.navy);
      for (const s of light ? [0] : [-3, 3]) bar(tip, top, at(deg + s, 17), roofAt(17), .045, P.navy);
      const west = wing(at(deg, D.buttress)), end = west ? 47.5 : D.base - .9, low = west ? parts[1].height_m : 9.2;
      for (const s of light ? [-1, 1] : [-1.8, -.6, .6, 1.8]) bar(tip, top - .1, at(deg + s, end), low, .042, P.navy);
    }
    // A slender mast on its own block stands out of each valley.
    for (const a of D.valleys) {
      const deg = q + a, c = r => at(deg, r), w = 1.9 / 29.4 * 90 / Math.PI;
      prism([at(deg - w, 28.4), at(deg + w, 28.4), at(deg + w, 30.4), at(deg - w, 30.4)], foot, 16.6, P.green, P.roof);
      bar(c(29.9), 16.5, c(29.9), D.head + 1.7, .24, P.navy, .2);
      prism([at(deg - .55, 29.62), at(deg + .55, 29.62), at(deg + .55, 30.18), at(deg - .55, 30.18)], D.head + 1.6, D.head + 2.1, P.navy);
    }
  }

  /* The roof hangs inside the wall's head: a deck out to the folds, a low ring, a shallow dome. */
  prism(rim.concat(), D.head - .8, deck, P.shade, P.roof);
  const n = light ? 36 : 72, rings = light ? [24, 14, 5] : [24, 19, 13, 7, 2];
  const rise = r => D.head + .75 + (D.crown - D.head - .75) * (1 - (r / 24) ** 2);
  round(() => {
    for (let i = 0; i < n; i++) {
      const a = 360 * i / n, b = 360 * (i + 1) / n;
      quad(at(a, 24), at(b, 24), deck - .1, deck - .1, rise(24), rise(24), P.navy);
      for (let j = 0; j <= rings.length; j++) {
        if (j === rings.length) { for (const [p, y] of [[at(b, rings[j - 1]), rise(rings[j - 1])], [at(a, rings[j - 1]), rise(rings[j - 1])], [center, D.crown]]) vertex(p, y, P.roof); continue; }
        if (!j) continue;
        const r = rings[j - 1], s = rings[j];
        for (const [p, y] of [[at(b, r), rise(r)], [at(a, r), rise(r)], [at(a, s), rise(s)], [at(b, r), rise(r)], [at(a, s), rise(s)], [at(b, s), rise(s)]]) vertex(p, y, P.roof);
      }
    }
  }, 30);
}
