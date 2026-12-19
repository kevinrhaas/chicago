/** South Side landmarks standing on 1 July 1933 (T-4401). Plans and data
 * are in tools/south_landmarks_1933.py; the photograph behind each shape is
 * named in docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md. One opaque
 * mesh per building. Light detail keeps the piers, towers and roofs and
 * drops the smaller trim. Every triangle is turned away from a point inside
 * the solid it bounds, so no face depends on a hand-kept winding. */
import * as THREE from 'three';

const glass = 0x2f3a40, stone = 0xd2c7b0, slate = 0x3b3e43;

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const positions = [], colors = [], color = new THREE.Color();
  const pts = building.parts.flatMap(part => part.pts);
  const base = Math.min(...pts.map(([e, n]) => ground(e, n)));
  const P = (e, n, y) => [e, base + y, -n];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  function tri(a, b, c, tint, ref) {
    const u = sub(b, a), v = sub(c, a);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const m = [(a[0] + b[0] + c[0]) / 3 - ref[0], (a[1] + b[1] + c[1]) / 3 - ref[1], (a[2] + b[2] + c[2]) / 3 - ref[2]];
    const order = nx * m[0] + ny * m[1] + nz * m[2] < 0 ? [a, c, b] : [a, b, c];
    color.setHex(tint);
    for (const p of order) { positions.push(...p); color.toArray(colors, colors.length); }
  }
  const quad = (a, b, c, d, tint, ref) => { tri(a, b, c, tint, ref); tri(a, c, d, tint, ref); };
  const centroid = ring => ring.reduce(([x, y], [e, n]) => [x + e / ring.length, y + n / ring.length], [0, 0]);
  function ccw(ring) {
    return THREE.ShapeUtils.isClockWise(ring.map(([x, y]) => new THREE.Vector2(x, y))) ? ring.slice().reverse() : ring;
  }
  // Walls and a flat top. The inside point for each wall sits just behind
  // that wall, so a re-entrant corner (the press tower) is still correct.
  function prism(ring, y0, y1, wall, roof = wall, top = true) {
    ring = ccw(ring);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ref = P((a[0] + b[0]) / 2 - (b[1] - a[1]) / len * .05, (a[1] + b[1]) / 2 + (b[0] - a[0]) / len * .05, (y0 + y1) / 2);
      quad(P(...a, y0), P(...b, y0), P(...b, y1), P(...a, y1), wall, ref);
    }
    if (!top) return;
    const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), []);
    const [ce, cn] = centroid(ring);
    for (const [i, j, k] of tris) tri(P(...ring[i], y1), P(...ring[j], y1), P(...ring[k], y1), roof, P(ce, cn, y1 - 1));
  }
  // A facade frame on the wall a→b of a counter-clockwise plan: t runs
  // along the wall, d outward, y up from the building's base.
  function face(a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out = [u[1], -u[0]];
    const xy = (t, d) => [a[0] + u[0] * t + out[0] * d, a[1] + u[1] * t + out[1] * d];
    const pane = (t0, t1, y0, y1, tint, d = .04) => {
      const ref = P(...xy((t0 + t1) / 2, d - 1), (y0 + y1) / 2);
      quad(P(...xy(t0, d), y0), P(...xy(t1, d), y0), P(...xy(t1, d), y1), P(...xy(t0, d), y1), tint, ref);
    };
    const box = (t0, t1, d0, d1, y0, y1, tint, top = true) =>
      prism([xy(t0, d0), xy(t1, d0), xy(t1, d1), xy(t0, d1)], y0, y1, tint, tint, top);
    // A round head over an opening, as a fan of glass in the wall plane.
    const arch = (t, r, y, tint, d = .04) => {
      const steps = light ? 3 : 6, ref = P(...xy(t, d - 1), y);
      for (let j = 0; j < steps; j++) {
        const p = q => P(...xy(t + r * Math.cos(q * Math.PI / steps), d), y + r * Math.sin(q * Math.PI / steps));
        tri(P(...xy(t, d), y), p(j), p(j + 1), tint, ref);
      }
    };
    // A pointed head: two chords meeting at the apex.
    const point = (t0, t1, y, rise, tint, d = .04) =>
      tri(P(...xy(t0, d), y), P(...xy(t1, d), y), P(...xy((t0 + t1) / 2, d), y + rise), tint, P(...xy((t0 + t1) / 2, d - 1), y));
    return { len, xy, pane, box, arch, point };
  }
  const faces = ring => ccw(ring).map((a, i, r) => face(a, r[(i + 1) % r.length]));
  // A pitched roof over a rectangle with its ridge parallel to the first
  // side of the counter-clockwise ring (square() starts east-west).
  function gable(ring, eave, ridge, roof, wall) {
    const [a, b, c, d] = ccw(ring);
    const m1 = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2], m2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const [ce, cn] = centroid([a, b, c, d]), ref = P(ce, cn, eave);
    quad(P(...a, eave), P(...b, eave), P(...m2, ridge), P(...m1, ridge), roof, ref);
    quad(P(...c, eave), P(...d, eave), P(...m1, ridge), P(...m2, ridge), roof, ref);
    tri(P(...b, eave), P(...c, eave), P(...m2, ridge), wall, ref);
    tri(P(...d, eave), P(...a, eave), P(...m1, ridge), wall, ref);
  }
  function pyramid(ring, y, apex, roof) {
    const [ce, cn] = centroid(ring), ref = P(ce, cn, y - .5);
    for (let i = 0; i < ring.length; i++) tri(P(...ring[i], y), P(...ring[(i + 1) % ring.length], y), P(ce, cn, apex), roof, ref);
  }
  const square = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
  const ring = (e, n, r, k = light ? 10 : 16) =>
    Array.from({ length: k }, (_, i) => [e + r * Math.cos(2 * Math.PI * i / k), n + r * Math.sin(2 * Math.PI * i / k)]);

  const draw = {
    lakeside_press_1933: () => {
      // NR form and the Commons series: eight storeys of red brick piers
      // over a limestone ground storey, a fourteen-storey corner tower.
      const brick = 0x8a4a3c, pier = 0x7d4134, sash = 0x52695f, spandrel = 0x5d7a6c;
      const [main, tower] = building.parts;
      const H = main.height_m, first = 5.8, floor = (H - first - 1.2) / 7;
      prism(main.pts, -.6, H, brick, 0x5d5754);
      for (const f of faces(main.pts)) {
        if (f.len < 8) continue;
        const bays = Math.max(1, Math.round(f.len / 6.1)), w = f.len / bays;
        f.box(0, f.len, 0, .3, -.6, first, stone, false);
        f.box(0, f.len, -.05, .35, H - .4, H + .35, stone);
        for (let i = 0; i < bays; i++) {
          const t = (i + .5) * w, half = w / 2 - .85;
          f.pane(t - half, t + half, 1.1, first - 1.1, glass, .34);
          if (!light) f.box(t - .55, t + .55, .3, .48, first - .8, first - .2, stone);
          f.pane(t - half, t + half, first + .2, H - 1.6, sash, .06);
          for (let k = 0; k < 7; k++) {
            const y = first + k * floor;
            if (k) f.pane(t - half, t + half, y - .55, y + .25, spandrel, .1);
            if (!light && k < 6) for (const [l, r] of [[t - half + .2, t - .1], [t + .1, t + half - .2]])
              f.pane(l, r, y + .5, y + floor - .7, 0x34423f, .12);
          }
          // Photo B: the top-floor lights end in round heads under the parapet.
          if (!light) { f.pane(t - half, t + half, H - 2.6 - half, H - .9, brick, .12); f.arch(t, half, H - 2.6 - half, sash, .13); }
        }
        for (let i = 0; i <= bays; i++) {
          const t = Math.min(f.len - .6, Math.max(.6, i * w));
          f.box(t - .62, t + .62, 0, .5, first, H - .6, pier);
          f.box(t - .5, t + .5, 0, .62, H - .9, H + .6, stone);
        }
      }
      // The tower: four tall bays on each face, stone-capped corner piers,
      // a carved balcony course and a two-storey limestone base.
      const T = tower.height_m;
      prism(tower.pts, -.6, T, brick, 0x5d5754);
      for (const f of faces(tower.pts)) {
        f.box(0, f.len, 0, .35, -.6, 9.6, stone, false);
        f.box(-.3, f.len + .3, 0, .9, 40.2, 41.2, stone);
        // Photo A: one wide window stack in the middle of each face,
        // a narrow slit either side, tall pointed heads in the top stage.
        for (const [t, half] of [[f.len / 2, 1.5], [f.len * .27, .38], [f.len * .73, .38]]) {
          f.pane(t - half, t + half, 10.6, T - 4.5, sash, .06);
          if (!light && half > 1) for (let y = 13; y < T - 5; y += 4.1) f.pane(t - half, t + half, y, y + .6, spandrel, .1);
          f.point(t - half, t + half, T - 4.5, half > 1 ? 2.2 : .6, sash, .06);
        }
        for (const t of [1, f.len - 1]) {
          f.box(t - 1, t + 1, 0, .55, 9.6, T + 1.6, pier);
          f.box(t - .7, t + .7, .1, .65, T + 1.6, T + 3.2, stone);
        }
        f.box(0, f.len, -.1, .4, T - .5, T + .5, stone);
      }
    },
    eighth_regiment_armory_1933: () => {
      // Chicago Daily News, 25 June 1915: a three-storey brown brick front
      // with stone bands, a striped round-arched ground storey and
      // crenellated towers; the taller, plain drill hall shows its
      // pilastered gable end to the south, close behind the front.
      const brick = 0x6e4a38, hall = 0xb9a98e, band = 0xd6c9ad;
      const [front, range, drill] = building.parts;
      const h = front.height_m, H = drill.height_m;
      const west = Math.min(...front.pts.map(p => p[0])), back = Math.min(...drill.pts.map(p => p[0]));
      const hallNorth = Math.max(...drill.pts.map(p => p[1]));
      prism(front.pts, -.6, h, brick, 0x4f4b48);
      prism(range.pts, -.6, h, brick, 0x4f4b48);
      prism(drill.pts, -.6, H, hall, 0x555150, false);
      const d = ccw(drill.pts);
      // Trusses span east-west; the gable ends face north and south.
      const ns = Math.abs(d[1][1] - d[0][1]) > Math.abs(d[1][0] - d[0][0]) ? d : [d[1], d[2], d[3], d[0]];
      gable(ns, H, H + 6, 0x555150, hall);
      for (const f of faces(drill.pts)) {
        // The west and north walls stand against the brick; the others are pilastered.
        const [me, mn] = f.xy(f.len / 2, 0);
        if (light || Math.abs(me - back) < 1 || Math.abs(mn - hallNorth) < 1) continue;
        const n = Math.max(2, Math.round(f.len / 10)), w = f.len / n;
        for (let i = 1; i < n; i++) f.box(i * w - .4, i * w + .4, 0, .4, 0, H - .3, 0xa8987d);
      }
      const bands = f => {
        f.box(0, f.len, 0, .12, 4.2, 4.7, band);
        f.box(0, f.len, 0, .12, 8.8, 9.2, band);
        f.box(0, f.len, -.05, .3, h - .5, h + .2, band);
      };
      for (const f of [...faces(front.pts), ...faces(range.pts)]) {
        const me = f.xy(f.len / 2, 0)[0];
        if (Math.abs(me - west) > 1 && Math.abs(me - back) > 1) bands(f);
      }
      // The Giles Avenue front runs the whole length, in front of the hall.
      const ys = [...front.pts, ...range.pts].map(p => p[1]);
      const g = face([west, Math.max(...ys)], [west, Math.min(...ys)]);
      bands(g);
      const towers = [2.4, g.len / 2 - 4.2, g.len / 2 + 4.2, g.len - 2.4];
      if (!light) for (const y of [.9, 1.8, 2.7]) g.box(0, g.len, 0, .1, y, y + .35, band);
      for (let t = 6; t < g.len - 5; t += 4.6) {
        if (towers.some(x => Math.abs(x - t) < 3)) continue;
        g.pane(t - 1.05, t + 1.05, .9, 3.2, glass, .14); g.arch(t, 1.05, 3.2, glass, .14);
        for (const y of [5.3, 9.8]) {
          g.pane(t - 1.2, t - .15, y, y + 2.5, glass); g.pane(t + .15, t + 1.2, y, y + 2.5, glass);
        }
      }
      // Central entrance arch between the two short towers.
      g.box(g.len / 2 - 2.6, g.len / 2 + 2.6, 0, .35, 0, 6.3, band);
      g.pane(g.len / 2 - 1.6, g.len / 2 + 1.6, 0, 3.8, 0x2a2420, .4); g.arch(g.len / 2, 1.6, 3.8, 0x2a2420, .4);
      for (const t of towers) {
        const top = h + (Math.abs(t - g.len / 2) < 6 ? 2.4 : 3.8);
        g.box(t - 2.2, t + 2.2, 0, 1.2, -.6, top, brick);
        g.box(t - 2.3, t + 2.3, -.05, 1.3, top - .4, top, band);
        if (!light) for (const k of [-1.65, 0, 1.65]) g.box(t + k - .4, t + k + .4, 0, 1.2, top, top + .9, brick);
        if (!light) g.box(t - .4, t + .4, 1.2, 1.25, 4.9, 12.5, glass);
      }
    },
    overton_hygienic_1933: () => {
      // Commons photograph of the restored building: red-brown brick, white
      // terra-cotta window frames and sill band, crests on the parapet.
      const brick = 0x84412f, tc = 0xece6d6, sash = 0xe7e3da;
      const [p] = building.parts, h = p.height_m;
      prism(p.pts, -.6, h, brick, 0x4f4b48);
      const fs = faces(p.pts);
      for (const f of fs) {
        const street = Math.abs(f.xy(f.len / 2, 0)[0] - 917.3) < 1 || Math.abs(f.xy(f.len / 2, 0)[1] + 6434.3) < 1;
        f.box(0, f.len, -.05, .2, h - .45, h + .15, tc);
        if (!street) continue;
        f.box(0, f.len, 0, .25, 4.3, 4.85, tc);
        // Shopfronts between narrow brick piers.
        const shops = Math.max(2, Math.round(f.len / 5.5)), sw = f.len / shops;
        for (let i = 0; i < shops; i++) {
          f.pane(i * sw + .45, (i + 1) * sw - .45, .5, 3.9, glass);
          if (!light) f.pane(i * sw + .45, (i + 1) * sw - .45, .2, .5, tc, .06);
        }
        // Grouped upper windows in white frames: pairs and triples.
        const groups = f.len > 30 ? [2, 2, 3, 3, 3, 2, 2] : [2, 3, 2];
        const gw = f.len / groups.length;
        groups.forEach((n, g) => {
          const c = (g + .5) * gw, half = Math.min(gw * .42, n * .72);
          f.box(c - half - .18, c + half + .18, 0, .14, 5.4, h - 1.1, tc);
          for (let k = 0; k < 3; k++) {
            const y = 5.8 + k * 3.65;
            for (let j = 0; j < n; j++) {
              const l = c - half + j * 2 * half / n + .12, r = c - half + (j + 1) * 2 * half / n - .12;
              f.pane(l, r, y, y + 2.35, light ? 0x6d7275 : sash, .16);
              if (!light) for (const [lo, hi] of [[y + .12, y + 1.1], [y + 1.25, y + 2.23]]) f.pane(l + .1, r - .1, lo, hi, 0x3a4448, .17);
            }
            if (k < 2) f.pane(c - half, c + half, y + 2.55, y + 3.45, brick, .16);
          }
        });
        // The photograph: a tall scrolled crest over the corner bays at
        // 36th Place, smaller crests at the other corners and a plain white
        // name panel on the State Street parapet.
        const corner = f.len > 30 ? f.len - 4.5 : 4.5, wide = f.len > 30 ? 4.5 : 4.5;
        f.box(corner - wide, corner + wide, -.1, .3, h, h + 1.7, brick);
        f.box(corner - wide - .1, corner + wide + .1, -.1, .35, h + 1.7, h + 1.95, tc);
        if (!light) f.box(corner - .6, corner + .6, -.15, .4, h + .6, h + 2.3, tc);
        const far = f.len > 30 ? 1.6 : f.len - 1.6;
        f.box(far - 1.6, far + 1.6, -.1, .3, h, h + 1.1, brick);
        f.box(far - 1.7, far + 1.7, -.1, .35, h + 1.1, h + 1.35, tc);
        if (f.len > 30) f.box(f.len * .28, f.len * .5, -.05, .22, h - .2, h + .7, tc);
      }
    },
    chicago_bee_1933: () => {
      // Commons 2007 elevation: pale green glazed terra cotta, darker green
      // panels and reeded pilasters, paired windows on two floors, a black
      // band edged in gold over the shops, a stepped parapet. A plain brick
      // two-storey building shares the footprint at the south end.
      const black = 0x16181a, gold = 0xc9a24a, pale = 0xc9dcc0, green = 0x5f8a6a, brick = 0x8b4a3a;
      const [front, annex, rear] = building.parts, h = front.height_m;
      prism(rear.pts, -.6, rear.height_m, brick, 0x4f4b48);
      prism(annex.pts, -.6, annex.height_m, brick, 0x4f4b48);
      prism(front.pts, -.6, h, pale, 0x4f4b48);
      const west = f => f.len > 6 && Math.abs(f.xy(f.len / 2, 0)[0] - 918.7) < 1;
      for (const f of faces(annex.pts).filter(west)) {
        f.pane(.6, f.len - .6, .4, 3.4, glass);
        f.box(.4, f.len - .4, 0, .15, 3.6, 4.3, 0xd8cfbd);
        for (const t of [f.len * .25, f.len * .5, f.len * .75]) f.pane(t - .55, t + .55, 5.2, 7.4, glass);
        f.box(0, f.len, -.05, .25, annex.height_m - .3, annex.height_m + .4, brick);
      }
      for (const f of faces(front.pts).filter(west)) {
        f.box(0, f.len, 0, .22, 3.7, 4.9, black);
        f.pane(0, f.len, 3.62, 3.8, gold, .23);
        f.box(0, .9, 0, .25, -.6, 3.7, black); f.box(f.len - .9, f.len, 0, .25, -.6, 3.7, black);
        if (!light) { f.box(.75, .85, .25, .3, .2, 3.5, gold); f.box(f.len - .85, f.len - .75, .25, .3, .2, 3.5, gold); }
        const shops = 4, sw = (f.len - 1.8) / shops;
        for (let i = 0; i < shops; i++) {
          const l = .9 + i * sw;
          f.pane(l + .25, l + sw - .25, .5, 2.9, glass, .1);
          f.pane(l + .25, l + sw - .25, 3.0, 3.55, 0x8fa3a6, .1);
        }
        const bays = 8, w = f.len / bays;
        for (let i = 0; i < bays; i++) {
          const c = (i + .5) * w;
          for (const y of [5.5, 9.0]) for (const k of [-1, 1]) {
            f.pane(c + k * .75 - .5, c + k * .75 + .5, y, y + 2.1, 0x101214, .05);
            if (!light) f.pane(c + k * .75 - .38, c + k * .75 + .38, y + .1, y + 2.0, glass, .06);
          }
          if (!light) f.pane(c - 1.4, c + 1.4, 7.75, 8.75, green, .05);
        }
        for (let i = 0; i <= bays; i++) {
          const t = Math.min(f.len - .35, Math.max(.35, i * w));
          f.box(t - .3, t + .3, 0, .22, 4.9, h - .4, pale);
          if (!light) f.box(t - .1, t + .1, .22, .27, 5.2, h - 1.4, green);
          if (!light) f.box(t - .32, t + .32, .02, .25, h - 1.3, h - .7, green);
        }
        f.box(0, f.len, -.05, .3, h - .25, h + .2, pale);
        // Raised end pavilions and the higher middle of the stepped parapet.
        for (const [t0, t1, top] of [[0, 2.6, h + .7], [f.len - 2.6, f.len, h + .7], [f.len * .33, f.len * .67, h + 1.7]]) {
          f.box(t0, t1, -.1, .3, h + .2, top, pale);
          if (!light) f.pane(t0 + .5, t0 + 1.1, top - .7, top - .2, green, .31);
        }
      }
    },
    quinn_chapel_1933: () => {
      // NR form and the 2013 photograph: grey rusticated stone, a taller
      // north-west belfry, a front gable with arched glass, slate roofs.
      const rock = 0xa8a291, dark = 0x2c3034, red = 0x7a2f2a;
      const [body] = building.parts, eave = body.height_m;
      const [e0, e1] = [1029.8, 1057.5], [n0, n1] = [-4198.9, -4176.1];
      prism(body.pts, -.6, eave, rock, slate, false);
      gable(square(e0, n0, e1, n1), eave, 19.5, slate, rock);
      const porch = square(1024.6, -4192.5, 1029.8, -4183.6);
      prism(porch, -.6, eave, rock, slate, false);
      gable(porch, eave, 15.8, slate, rock);
      const west = face([1024.6, -4183.6], [1024.6, -4192.5]);
      for (let j = 0; j < 5; j++) west.pane(1.1 + j * 1.45, 2.05 + j * 1.45, 2.4, 5.6, dark);
      west.pane(2.3, 6.6, 6.4, 9.6, dark); west.arch(4.45, 2.15, 9.6, dark);
      const gableWest = face([e0, n1], [e0, n0]);
      for (let j = 0; j < 5; j++) {
        const t = 7.2 + j * 1.75, top = 14.6 - Math.abs(j - 2) * 1.2;
        gableWest.pane(t, t + 1.1, 11.2, top, dark, .05); gableWest.point(t, t + 1.1, top, .9, dark, .05);
      }
      const north = face([e1, n1], [e0, n1]);
      for (let j = 0; j < 5; j++) {
        const t = 4 + j * 4.6;
        north.pane(t - .7, t + .7, 1.4, 3.6, dark); north.pane(t - .55, t + .55, 4.6, 8.8, dark); north.point(t - .55, t + .55, 8.8, .9, dark);
        if (!light) north.box(t + 1.8, t + 2.6, 0, .7, -.6, 6.5, rock);
        if (!light) { north.box(t - 1, t + 1, -1.2, .2, eave + 1.6, eave + 3, rock); north.box(t - 1.1, t + 1.1, -1.2, .3, eave + 3, eave + 3.3, slate); }
      }
      // Towers: the belfry at 24th and Wabash and the lower south-west tower.
      const nw = square(1021.8, -4183.6, 1029.8, -4176.1), sw = square(1023.0, -4198.9, 1029.8, -4192.5);
      prism(nw, -.6, 26.5, rock, slate, false); pyramid(nw.map(([e, n]) => [e + (e < 1025 ? -.4 : .4), n + (n < -4180 ? -.4 : .4)]), 26.5, 34, slate);
      prism(sw, -.6, 19, rock, slate, false); pyramid(sw.map(([e, n]) => [e + (e < 1026 ? -.35 : .35), n + (n < -4195 ? -.35 : .35)]), 19, 24.2, slate);
      for (const f of faces(nw)) {
        for (const t of [f.len * .3, f.len * .7]) { f.pane(t - .55, t + .55, 21.4, 24.2, dark); f.arch(t, .55, 24.2, dark); }
        if (!light) f.pane(f.len / 2 - .35, f.len / 2 + .35, 9, 16, dark);
      }
      for (const f of faces(sw)) for (const t of [f.len * .3, f.len * .5, f.len * .7]) {
        f.pane(t - .32, t + .32, 15.4, 17.2, dark); f.arch(t, .32, 17.2, dark);
      }
      // Gabled porches with red doors at the two tower bases.
      for (const [f, t] of [[face([1021.8, -4176.1], [1021.8, -4183.6]), 3.75], [face([1023.0, -4192.5], [1023.0, -4198.9]), 3.2]]) {
        f.box(t - 1.9, t + 1.9, 0, 1.3, -.6, 4.2, rock);
        f.pane(t - .8, t + .8, 0, 2.6, red, 1.34); f.arch(t, .8, 2.6, red, 1.34);
        f.point(t - 2, t + 2, 4.2, 1.9, rock, 1.3);
      }
    },
    olivet_baptist_1933: () => {
      // The 1922 plate in The Negro in Chicago: rock-faced Gothic church,
      // corner tower with an octagonal belfry and faceted spire (about 160
      // ft), three tall windows in the gable, a lower south-west tower.
      const rock = 0x9b9480, dark = 0x2a2d31, trim = 0xb8ad94;
      const [body] = building.parts, eave = body.height_m;
      const e0 = 1715.0, e1 = 1755.6, n0 = -5419.2, n1 = -5387.2;
      prism(body.pts, -.6, eave, rock, slate, false);
      gable(square(e0, n0, e1, n1), eave, 25, slate, rock);
      const front = square(1708.6, -5413.0, e0, -5394.6);
      prism(front, -.6, eave - 1, rock, slate, false);
      gable(front, eave - 1, 21.5, slate, rock);
      const west = face([1708.6, -5394.6], [1708.6, -5413.0]);
      for (const t of [5.2, 9.2, 13.2]) { west.pane(t - 1.3, t + 1.3, 3.2, 12.6, dark); west.point(t - 1.3, t + 1.3, 12.6, 1.8, dark); }
      west.box(1, 17.4, 0, .25, 15.2, 15.6, trim);
      const north = face([e1, n1], [e0, n1]);
      for (let t = 4; t < north.len - 2; t += 5.6) {
        north.pane(t - .9, t + .9, 2.4, 9.8, dark); north.point(t - .9, t + .9, 9.8, 1.4, dark);
        if (!light) north.box(t + 2.2, t + 3, 0, .8, -.6, 9, rock);
      }
      // North-west tower, belfry and spire.
      const tw = square(1706.6, -5394.6, 1714.6, -5386.4), [ce, cn] = centroid(tw);
      prism(tw, -.6, 23, rock, slate, false);
      for (const f of faces(tw)) {
        f.box(-.3, f.len + .3, 0, .45, 22.4, 23.4, trim);
        f.pane(f.len / 2 - 1.2, f.len / 2 + 1.2, 15.5, 20.4, dark); f.point(f.len / 2 - 1.2, f.len / 2 + 1.2, 20.4, 1.6, dark);
        f.pane(f.len / 2 - .9, f.len / 2 + .9, 2.6, 5.6, dark); f.arch(f.len / 2, .9, 5.6, dark);
        for (const t of [.4, f.len - .4]) f.box(t - .4, t + .4, 0, .4, 23.4, 26.4, trim);
      }
      // Octagonal belfry, a ring of gablets and the tall faceted spire.
      const oct = ring(ce, cn, 3.2, 8), spire = ring(ce, cn, 2.7, 8);
      prism(oct, 23, 30, rock, slate, false);
      for (const f of faces(oct)) { f.pane(f.len / 2 - .5, f.len / 2 + .5, 24.4, 28.2, dark); f.point(f.len / 2 - .5, f.len / 2 + .5, 28.2, .6, dark); }
      prism(oct, 30, 30.6, trim, slate, false);
      pyramid(spire, 30.6, 48.8, slate);
      // South-west tower with its steep roof.
      const sw = square(1707.0, -5419.2, 1713.4, -5413.0);
      prism(sw, -.6, 19, rock, slate, false);
      pyramid(sw, 19, 27.5, slate);
      for (const f of faces(sw)) { f.pane(f.len / 2 - .55, f.len / 2 + .55, 13.5, 16.6, dark); f.point(f.len / 2 - .55, f.len / 2 + .55, 16.6, .8, dark); }
    },
    chicago_coliseum_1933: () => {
      // T-4421. Sanborn 1911 vol. 3 sheet 12 for the plan and heights (hall 65 ft to the top,
      // annex 40 ft, storage 20 ft); the George R. Lawrence photograph (c. 1906) for the
      // rock-faced front, its towers and entrance, the hall's arched windows and curved roof.
      const rock = 0x8d877b, rockDark = 0x77716a, brick = 0x8a5a45, roofCol = 0x4d4f52, rib = 0x3a3c3f;
      const [front, hall, annex, store] = building.parts;
      // The frame of the plan: a metres south along Wabash from the front's north corner, b east.
      // The front's two corners on Wabash: north (a = 0) and south (a = 92.4).
      const [o, sw] = front.pts.filter(p => p[0] < Math.min(...front.pts.map(q => q[0])) + 2).sort((p, q) => q[1] - p[1]);
      const len = 92.4, A = [(sw[0] - o[0]) / len, (sw[1] - o[1]) / len];
      const B = [-A[1], A[0]];
      const W = (a, b) => [o[0] + A[0] * a + B[0] * b, o[1] + A[1] * a + B[1] * b];
      const eave = 12.5, top = hall.height_m, crown = top - 1.8, b0 = 4, b1 = 52, mid = 28;
      const roofY = b => { const x = Math.min(1, Math.abs(b - mid) / (mid - b0)); return eave + (crown - eave) * Math.pow(1 - x * x, 0.55); };
      // The hall: brick walls to the eave, the curved roof over trusses spanning east-west.
      prism(hall.pts, -.6, eave, brick, roofCol, false);
      const inside = P(...W(len / 2, mid), eave);
      const k = light ? 8 : 16, bs = Array.from({ length: k + 1 }, (_, i) => b0 + (b1 - b0) * i / k);
      for (let i = 0; i < k; i++) {
        const [p, q] = [bs[i], bs[i + 1]];
        quad(P(...W(0, p), roofY(p)), P(...W(len, p), roofY(p)), P(...W(len, q), roofY(q)), P(...W(0, q), roofY(q)), roofCol, inside);
        for (const a of [0, len]) tri(P(...W(a, p), eave), P(...W(a, p), roofY(p)), P(...W(a, q), roofY(q)), brick, inside),
          tri(P(...W(a, p), eave), P(...W(a, q), roofY(q)), P(...W(a, q), eave), brick, inside);
      }
      // Ribs over the trusses, down the slope.
      if (!light) for (let a = 4.6; a < len - 2; a += 9.2) for (let i = 0; i < k; i++) {
        const [p, q] = [bs[i], bs[i + 1]];
        quad(P(...W(a - .25, p), roofY(p) + .12), P(...W(a + .25, p), roofY(p) + .12), P(...W(a + .25, q), roofY(q) + .12), P(...W(a - .25, q), roofY(q) + .12), rib, P(...W(a, (p + q) / 2), roofY((p + q) / 2) - 1));
      }
      // The glazed clerestory along the ridge, raised six feet (the sheet's 'raised 6'').
      const cl = face(W(3, mid - 2.2), W(len - 3, mid - 2.2)), cr = face(W(len - 3, mid + 2.2), W(3, mid + 2.2));
      cl.box(0, cl.len, -4.4, 0, crown - .4, top, 0x5a5d60);
      for (const f of [cl, cr]) for (let t = 1; t < f.len - 1; t += 2.2) f.pane(t, t + 1.6, crown + .1, top - .3, glass, .05);
      // The west wall above the stone front: big round-arched windows rising through the eave
      // into round-headed gables (the photograph's arched hoods, each with a finial), three
      // north of the tall tower and three smaller south of the entrance.
      const g = face(W(0, b0), W(len, b0));
      const spring = eave - 2.4;
      for (const [t, r] of [[9, 3.3], [18, 3.3], [27, 3.3], [62, 2.4], [71, 2.4], [80, 2.4]]) {
        g.arch(t, r + 1.1, spring, brick, .02);                       // the gable's round head
        if (!light) g.arch(t, r + .45, spring, 0xb3a58c, .03);        // its stone hood moulding
        g.pane(t - r, t + r, 7.4, spring, glass);
        g.arch(t, r, spring, glass);
        if (!light) g.box(t - .25, t + .25, -.05, .3, spring + r + 1.1, spring + r + 2.0, 0xb3a58c);   // the finial
      }
      if (!light) g.box(0, len, -.1, .3, 7.0, 7.4, 0xb3a58c);
      // The rock-faced front: one storey, crenellated, with arched doorways and windows.
      prism(front.pts, -.6, front.height_m, rock, rockDark);
      const s = face(W(0, 0), W(len, 0)), H = front.height_m;
      if (!light) for (let t = .4; t < len - .4; t += 1.7) s.box(t, t + .9, -.6, .05, H, H + .75, rock);
      s.box(0, len, -.08, .1, H - .9, H - .6, rockDark);
      for (const t of [9.5, 22]) { s.pane(t - 1.9, t + 1.9, 0, 2.9, 0x2a2622, .06); s.arch(t, 1.9, 2.9, 0x2a2622, .06); }
      if (!light) for (let t = 4; t < len - 3; t += 3.1) if (![9.5, 22].some(x => Math.abs(x - t) < 3) && (t < 37 || t > 57)) s.pane(t - .45, t + .45, 3.4, 4.9, glass, .06);
      // Towers: the round north corner tower with its conical roof, the tall slender tower
      // (the sheet's 'tower 60' high'), the entrance pavilion with its stepped gable and
      // turrets, and the south tower.
      const tower = (a, b, r, h, cap, roofTo) => {
        const [e, n] = W(a, b);
        prism(ring(e, n, r), -.6, h, rock, rockDark, !roofTo);
        if (!light) for (let i = 0; i < 10; i += 2) { const q0 = 2 * Math.PI * i / 10, q1 = q0 + .45; prism([[e + r * Math.cos(q0), n + r * Math.sin(q0)], [e + r * Math.cos(q1), n + r * Math.sin(q1)], [e + (r - .5) * Math.cos(q1), n + (r - .5) * Math.sin(q1)], [e + (r - .5) * Math.cos(q0), n + (r - .5) * Math.sin(q0)]], h, h + cap, rock); }
        if (roofTo) pyramid(ring(e, n, r + .25), h, roofTo, 0x4a4a4c);
      };
      tower(3.2, 1.6, 3.6, 10.8, 0, 15.8);
      tower(31.5, 1.2, 2.1, 18.3, .8);
      tower(80, 1.4, 2.4, 10.5, .8);
      const ent = [W(39, -.6), W(55, -.6), W(55, 7.5), W(39, 7.5)];
      prism(ent, -.6, 10.5, rock, rockDark);
      const pf = face(W(39, -.6), W(55, -.6));
      // Stepped gable over the entrance, facing the street.
      for (let i = 0; i < 4; i++) pf.box(2 + i * 1.5, pf.len - 2 - i * 1.5, -1.2, 0, 10.5 + i * 1.3, 11.8 + i * 1.3, rock);
      pf.pane(pf.len / 2 - 2.6, pf.len / 2 + 2.6, 0, 4.6, 0x2a2420, .06); pf.arch(pf.len / 2, 2.6, 4.6, 0x2a2420, .06);
      pf.box(pf.len / 2 - 2.4, pf.len / 2 + 2.4, -.05, .12, 8.0, 9.0, 0x2d2a26);   // the 'COLISEUM' board
      if (!light) for (const t of [3, pf.len - 3]) pf.pane(t - .6, t + .6, 5.2, 8.6, glass, .06);
      for (const [a, b] of [[39.6, 0], [54.4, 0]]) tower(a, b, 1.5, 13.5, 0, 17.5);
      // A steel awning over the entrance (the sheet's 'steel awning').
      pf.box(pf.len / 2 - 3.2, pf.len / 2 + 3.2, .1, 2.2, 4.9, 5.1, 0x3a3836);
      // The boiler-house chimney at the north-east corner (the sheet's engines and dynamos).
      const [ce, cn] = W(5.5, 47.5);
      prism(square(ce - 1.4, cn - 1.4, ce + 1.4, cn + 1.4), -.6, 30, 0x7d4b3a, 0x2a2a2a);
      // The annex (40 ft) and the storage range (20 ft), plain brick with rows of windows.
      for (const part of [annex, store]) prism(part.pts, -.6, part.height_m, brick, 0x4f4b48);
      const an = face(W(len, 0), W(len + 22.5, 0));
      for (let t = 2; t < an.len - 1.5; t += 3) for (const y of [1.2, 5.2, 8.6]) an.pane(t - .7, t + .7, y, y + (y < 2 ? 2.8 : 2.4), glass);
      if (!light) an.box(0, an.len, -.05, .25, 11.7, 12.4, 0xb3a58c);
    },
    victory_monument_1933: () => {
      // NR form: a granite drum on a stepped base with bronze reliefs. The
      // doughboy was added in 1936 and is left off.
      const granite = 0xdcd8cc, bronze = 0x3d4a40, paving = 0xb9b3a6;
      const [e, n] = centroid(building.parts[0].pts);
      prism(ring(e, n, 6.2, 16), -.4, .06, paving);
      prism(ring(e, n, 3.0), -.4, 1.3, granite);
      prism(ring(e, n, 2.6), 1.3, 1.75, granite);
      prism(ring(e, n, 1.8), 1.75, 7.6, granite);
      prism(ring(e, n, 2.0), 7.6, 8.45, granite);
      prism(ring(e, n, 1.8), 8.45, 8.8, granite);
      for (let k = 0; k < 3; k++) {
        const q = Math.PI / 2 + k * 2 * Math.PI / 3;
        const f = face([e + 1.8 * Math.cos(q - .42), n + 1.8 * Math.sin(q - .42)], [e + 1.8 * Math.cos(q + .42), n + 1.8 * Math.sin(q + .42)]);
        f.box(.1, f.len - .1, -.05, .25, 2.3, 6.4, bronze);
        if (!light) f.box(-.25, f.len + .25, -.05, .3, 6.8, 7.3, granite);
      }
    },
  }[building.id];
  if (!draw) throw new Error('Unexpected South Side landmark ' + building.id);
  draw();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:city:' + building.id;
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return [mesh];
}
