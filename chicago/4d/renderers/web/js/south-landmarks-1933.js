/** South Side landmarks standing on 1 July 1933 (T-4401). Plans and data
 * are in tools/south_landmarks_1933.py; the photograph behind each shape is
 * named in docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md. One opaque
 * mesh per building. Light detail keeps the piers, towers and roofs and
 * drops the smaller trim. Every triangle is turned away from a point inside
 * the solid it bounds, so no face depends on a hand-kept winding. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { declarations as southWallGLSL, varying as southWallVarying } from './south-walls-1933.js';

const glass = 0x2f3a40, stone = 0xd2c7b0, slate = 0x3b3e43;

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const positions = [], colors = [], masonry = [], color = new THREE.Color();
  // T-4437: wall tints laid in brick courses by the South Side's own brick shader
  // (south-walls-1933.js), on the plain brick side and rear walls.
  const bricks = new Set();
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
    const kind = bricks.has(tint) ? 1 : 0;
    for (const p of order) { positions.push(...p); color.toArray(colors, colors.length); masonry.push(kind); }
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

  // gaps-3b. The Michael Reese campus from the 1911 and 1950 insurance maps. No photograph was
  // reached, so every front is the same reconstruction: brick walls, a stone band over the
  // ground storey, a coped parapet and a sash window to each 3.3 m bay on every storey.
  const hospital = () => {
    const stone = 0xcdbfa6, sash = 0x39444a, coping = 0xbfb39b;
    for (const part of building.parts) {
      const H = part.height_m, wall = parseInt(part.wall.slice(1), 16), roof = parseInt(part.roof.slice(1), 16);
      if (part.chimney) {
        // The 1911 sheet's 165 ft concrete chimney: a tapering round stack with a dark cap.
        const [e, n] = centroid(part.pts);
        for (let k = 0; k < 4; k++) prism(ring(e, n, 1.6 - .15 * k, light ? 8 : 12), k * H / 4 - .6, (k + 1) * H / 4, wall, wall, false);
        prism(ring(e, n, 1.0, light ? 8 : 12), H - .8, H, 0x3a3836, 0x1e1e1e);
        continue;
      }
      prism(part.pts, -.6, H, wall, roof);
      const storeys = Math.max(1, part.storeys), first = storeys > 1 ? Math.min(4.6, H / storeys + .6) : H;
      const floor = storeys > 1 ? (H - first - 1.1) / (storeys - 1) : 0;
      for (const f of faces(part.pts)) {
        if (f.len < 4) continue;
        f.box(0, f.len, -.04, .22, H - .2, H + .55, coping);
        if (!light && storeys > 1) f.box(0, f.len, -.04, .16, first - .3, first + .05, stone, false);
        const bays = Math.max(1, Math.round(f.len / 3.3)), w = f.len / bays, hw = Math.min(.75, w / 2 - .5);
        if (hw < .25) continue;
        for (let i = 0; i < bays; i++) {
          const t = (i + .5) * w;
          for (let k = 0; k < storeys; k++) {
            const y0 = k ? first + (k - 1) * floor + .9 : 1.0, y1 = k ? y0 + floor - 1.6 : first - 1.0;
            if (y1 - y0 < .6) continue;
            f.pane(t - hw, t + hw, y0, y1, sash, .05);
            if (!light) f.box(t - hw - .1, t + hw + .1, -.03, .12, y0 - .16, y0, stone, false);
          }
        }
      }
    }
  };

  const draw = {
    michael_reese_hospital_1933: hospital, reese_surgical_building_1933: hospital, reese_nurses_school_1933: hospital,
    reese_dispensary_1933: hospital, reese_hahnemann_home_1933: hospital, reese_power_house_1933: hospital,
    sarah_morris_hospital_1933: hospital, meyer_house_1933: hospital,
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
      // T-4421, refined to its photograph by T-4426. Plan from the 1911 Sanborn sheet (vol. 3
      // sheet 12); every height and every place along the front read through the camera solved
      // on the George R. Lawrence photograph (data/reference_views/chicago_coliseum_1933/).
      const rock = 0x8d877b, rockDark = 0x77716a, brick = 0x8a5a45, roofCol = 0x4d4f52, rib = 0x7a7c78, trim = 0xb3a58c;
      const [front, hall, annex, store] = building.parts;
      // The frame of the plan: a metres south along Wabash from the front's north corner, b east.
      const [o, sw] = front.pts.filter(p => p[0] < Math.min(...front.pts.map(q => q[0])) + 2).sort((p, q) => q[1] - p[1]);
      const len = 92.4, A = [(sw[0] - o[0]) / len, (sw[1] - o[1]) / len];
      const B = [-A[1], A[0]];
      const W = (a, b) => [o[0] + A[0] * a + B[0] * b, o[1] + A[1] * a + B[1] * b];
      // The photograph: the roof meets the west wall at 13.4 m and rises to the clerestory's
      // foot at 22.1 m; the clerestory (the sheet: 7 m wide, 8 to 84 m from the north wall)
      // stands 2.8 m to its top. The sheet's '65' to top' is 4.9 m lower; see the camera's solve.
      const eave = 13.4, top = hall.height_m, crown = top - 2.8, b0 = 4, b1 = 52, mid = 28;
      const roofY = b => { const x = Math.min(1, Math.abs(b - mid) / (mid - b0)); return eave + (crown - eave) * Math.pow(1 - x * x, 0.55); };
      prism(hall.pts, -.6, eave, brick, roofCol, false);
      const inside = P(...W(len / 2, mid), eave);
      const k = light ? 8 : 16, bs = Array.from({ length: k + 1 }, (_, i) => b0 + (b1 - b0) * i / k);
      for (let i = 0; i < k; i++) {
        const [p, q] = [bs[i], bs[i + 1]];
        quad(P(...W(0, p), roofY(p)), P(...W(len, p), roofY(p)), P(...W(len, q), roofY(q)), P(...W(0, q), roofY(q)), roofCol, inside);
        for (const a of [0, len]) tri(P(...W(a, p), eave), P(...W(a, p), roofY(p)), P(...W(a, q), roofY(q)), brick, inside),
          tri(P(...W(a, p), eave), P(...W(a, q), roofY(q)), P(...W(a, q), eave), brick, inside);
      }
      // The pale ribs over the trusses, down the slope, as the photograph shows them.
      if (!light) for (let a = 4.6; a < len - 2; a += 9.2) for (let i = 0; i < k; i++) {
        const [p, q] = [bs[i], bs[i + 1]];
        quad(P(...W(a - .35, p), roofY(p) + .15), P(...W(a + .35, p), roofY(p) + .15), P(...W(a + .35, q), roofY(q) + .15), P(...W(a - .35, q), roofY(q) + .15), rib, P(...W(a, (p + q) / 2), roofY((p + q) / 2) - 1));
      }
      // The glazed clerestory along the ridge.
      const cl = face(W(8.6, mid - 3.5), W(84, mid - 3.5)), cr = face(W(84, mid + 3.5), W(8.6, mid + 3.5));
      cl.box(0, cl.len, -7, 0, crown - .4, top, 0x8a8c8a);
      for (const f of [cl, cr]) for (let t = .8; t < f.len - 1.4; t += 2.3) f.pane(t, t + 1.7, crown + .3, top - .5, glass, .05);
      // The west wall over the stone front, bay by bay: a row of small round-arched windows,
      // a carved band, a great round-arched window and a round gable over it rising past the
      // eave; piers with lamps between. Three bays north of the 60 ft tower, the tall bay over
      // the entrance and three narrower bays south of it.
      const g = face(W(0, b0), W(len, b0));
      const bay = (t, r, spring, smalls, gr, gs) => {
        g.arch(t, gr, gs, brick, .02);                                  // the round gable
        if (!light) g.arch(t, gr - .35, gs, trim, .03);                 // its carved edge
        if (!light) g.arch(t, r + .5, spring, trim, .04);               // the hood moulding
        g.pane(t - r, t + r, 9.6, spring, glass, .06);
        g.arch(t, r, spring, glass, .06);
        if (light) return;
        g.box(t - r - .6, t + r + .6, -.05, .2, 8.2, 9.6, rockDark);     // the carved band
        for (let i = 0; i < smalls; i++) {
          const c = t + (i - (smalls - 1) / 2) * (2 * r + .8) / smalls, w = .3 * (2 * r + .8) / smalls;
          g.pane(c - w, c + w, 6.4, 7.6, glass, .05); g.arch(c, w, 7.6, glass, .05);
        }
      };
      for (const t of [12.5, 19.85, 27.1]) bay(t, 2.2, 10.4, 5, 3.65, 11.35);
      for (const t of [63.5, 68.5, 74.7]) bay(t, 1.75, 10.6, 3, 2.5, 12.5);
      bay(48.7, 2.85, 13.85, 0, 4.2, 15.3);
      if (!light) {
        g.box(48.2, 49.2, -.1, .5, 19.4, 21.8, 0x5d5a52);              // the eagle on its gable
        for (const t of [8.9, 16.2, 23.5, 58.9]) { g.box(t - .3, t + .3, -.2, .4, 6.7, 13.9, rockDark); g.box(t - .4, t + .4, -.3, .5, 13.9, 14.7, 0x3a3836); }
      }
      // The rock-faced front: one storey, its crenellation tops at 6.7 m, two arched doorways.
      prism(front.pts, -.6, front.height_m, rock, rockDark);
      const s = face(W(0, 0), W(len, 0)), H = front.height_m;
      if (!light) for (let t = .4; t < len - .4; t += 1.7) s.box(t, t + .9, -.6, .05, H, H + .75, rock);
      s.box(0, len, -.08, .1, H - .9, H - .6, rockDark);
      for (const t of [10.2, 24.4]) {
        s.pane(t - 1.9, t + 1.9, 0, 2.9, 0x2a2622, .06); s.arch(t, 1.9, 2.9, 0x2a2622, .06);
        if (!light) s.arch(t, 2.4, 2.9, rockDark, .03);
      }
      if (!light) for (let t = 4.2; t < len - 3; t += 3.1)
        if (![10.2, 24.4].some(x => Math.abs(x - t) < 3) && (t < 33 || t > 58) && t < 82) s.pane(t - .45, t + .45, 3.4, 4.9, glass, .06);
      // Towers: rock-faced drums with crenellated or conical tops.
      const tower = (a, b, r, h, cap, roofTo, eaveOut = .25) => {
        const [e, n] = W(a, b);
        prism(ring(e, n, r), -.6, h, rock, rockDark, !roofTo);
        if (cap && !light) for (let i = 0; i < 10; i += 2) { const q0 = 2 * Math.PI * i / 10, q1 = q0 + .45; prism([[e + r * Math.cos(q0), n + r * Math.sin(q0)], [e + r * Math.cos(q1), n + r * Math.sin(q1)], [e + (r - .5) * Math.cos(q1), n + (r - .5) * Math.sin(q1)], [e + (r - .5) * Math.cos(q0), n + (r - .5) * Math.sin(q0)]], h, h + cap, rock); }
        if (roofTo) pyramid(ring(e, n, r + eaveOut), h, roofTo, 0x4a4a4c);
      };
      // The north corner tower: a battered foot, a corbelled ring level with the front's
      // crenellations, two rows of windows and a low conical roof.
      {
        const [e, n] = W(2.2, 2.0);
        prism(ring(e, n, 3.2), -.6, 2.6, rock, rockDark);
        prism(ring(e, n, 3.1), 6.3, 7.2, rockDark, rock);
        tower(2.2, 2.0, 2.8, 10.9, 0, 14.4, .4);
        if (!light) for (const q of [Math.PI * .75, Math.PI, Math.PI * 1.25]) for (const y of [4.2, 8.4]) {
          const f = face([e + 2.85 * Math.cos(q - .14), n + 2.85 * Math.sin(q - .14)], [e + 2.85 * Math.cos(q + .14), n + 2.85 * Math.sin(q + .14)]);
          f.pane(.05, f.len - .05, y, y + 1.2, glass, .03);
        }
      }
      // The 60 ft tower: a slender shaft, corbelled out above 12.7 m, crenellated.
      tower(31.5, 1.0, 1.65, 12.7, 0, 0);
      tower(31.5, 1.0, 1.95, 17.5, .8, 0);
      // North of the entrance, a stepped half-gable rising to the crenellated north turret.
      for (let i = 0; i < 4; i++) {
        const a0 = 33.2 + i * 1.25, y = 7.1 + i * 1.23;
        prism([W(a0, -.3), W(a0 + 1.25, -.3), W(a0 + 1.25, 4), W(a0, 4)], -.6, y, rock, rockDark);
      }
      if (!light) for (const t of [34.3, 36.6]) for (const y of [3.6, 6.4]) s.pane(t - .35, t + .35, y, y + 1.1, glass, .36);
      tower(40.5, 1.4, 2.4, 14.8, .8, 0);
      // The entrance: a crenellated pavilion round the great arch, the name board high on its
      // south part, and the south turret with its conical roof.
      prism([W(42.9, -.6), W(53.0, -.6), W(53.0, 5), W(42.9, 5)], -.6, 7.6, rock, rockDark);
      prism([W(49.6, -.6), W(53.0, -.6), W(53.0, 5), W(49.6, 5)], -.6, 11.0, rock, rockDark);
      const pf = face(W(42.9, -.6), W(53.0, -.6));
      if (!light) for (let t = .3; t < 6.4; t += 1.5) pf.box(t, t + .8, -.05, .5, 7.6, 8.3, rock);
      pf.pane(5.3 - 2.8, 5.3 + 2.8, 0, 2.6, 0x2a2420, .06); pf.arch(5.3, 2.8, 2.6, 0x2a2420, .06);
      if (!light) pf.arch(5.3, 3.3, 2.6, trim, .03);
      pf.box(6.8, 10.0, -.05, .12, 9.6, 10.6, 0x2d2a26);   // the 'COLISEUM' board
      // A steel awning over the entrance (the 1911 sheet; the earlier photograph has none).
      pf.box(5.3 - 3.2, 5.3 + 3.2, .1, 2.2, 3.4, 3.6, 0x3a3836);
      tower(55.4, 1.4, 2.4, 14.7, 0, 19.6);
      tower(80.8, 1.4, 2.4, 11.5, .8, 0);
      // The front's south end: a two-storey block with two rows of windows.
      prism([W(83.6, 0), W(92.4, 0), W(92.4, 4), W(83.6, 4)], -.6, 9.6, rock, rockDark);
      if (!light) for (let t = 84.6; t < 92; t += 1.6) for (const y of [4.6, 7.4]) s.pane(t - .4, t + .4, y, y + 1.3, glass, .06);
      // The boiler-house chimney, read from the photograph: square brick in two stages.
      const [ce, cn] = W(7.0, 28.5);
      prism(square(ce - 1.4, cn - 1.4, ce + 1.4, cn + 1.4), -.6, 27, 0x7d4b3a, 0x2a2a2a);
      prism(square(ce - .9, cn - .9, ce + .9, cn + .9), 27, 32.3, 0x7d4b3a, 0x2a2a2a);
      // The annex (40 ft) and the storage range (20 ft), plain brick with rows of windows.
      for (const part of [annex, store]) prism(part.pts, -.6, part.height_m, brick, 0x4f4b48);
      const an = face(W(len, 0), W(len + 22.5, 0));
      for (let t = 2; t < an.len - 1.5; t += 3) for (const y of [1.2, 5.2, 8.6]) an.pane(t - .7, t + .7, y, y + (y < 2 ? 2.8 : 2.4), glass);
      if (!light) an.box(0, an.len, -.05, .25, 11.7, 12.4, trim);
    },
    binga_arcade_1933: () => {
      // Drawn to the Armour Research Foundation photograph of 1946 (the corner of 35th and State,
      // from the south-east) and the later view of the bank front; plan and storeys from the 1950
      // insurance map. A pale terra cotta skin on the two street fronts over brick side walls:
      // round-headed bays at the street, each holding a shop window, a lattice band and an arched
      // mezzanine light; above, two pairs of windows to each bay between tall piers, the top
      // storey's windows round-headed, a cornice and a panelled parapet. The colours are estimated.
      const tc = 0xd8d1c1, tcDeep = 0xc6bca8, brick = 0x7a5442, shop = 0x2c3539, sash = 0x3a4448, roofc = 0x5a5550;
      bricks.add(brick);
      const [arcade, bank, rear] = building.parts;
      const H = arcade.height_m;
      prism(arcade.pts, -.6, H, brick, roofc);
      prism(rear.pts, -.6, rear.height_m, brick, roofc);
      const e0 = Math.max(...arcade.pts.map(p => p[0])), w0 = Math.min(...arcade.pts.map(p => p[0]));
      const s0 = Math.min(...arcade.pts.map(p => p[1])), n0 = Math.max(...arcade.pts.map(p => p[1]));
      // A shallow segmental head over [t0, t1] springing at y.
      const seg = (f, t0, t1, y, rise, tint, d) => {
        const steps = light ? 3 : 6, ref = P(...f.xy((t0 + t1) / 2, d - 1), y);
        const pt = j => { const u = j / steps; return P(...f.xy(t0 + (t1 - t0) * u, d), y + rise * (1 - (2 * u - 1) ** 2)); };
        for (let j = 0; j < steps; j++) tri(P(...f.xy((t0 + t1) / 2, d), y), pt(j), pt(j + 1), tint, ref);
      };
      const front = (f, arches, door) => {
        const W = f.len / arches;
        f.pane(-.02, f.len + .02, -.6, H, tc, .02);                       // the terra cotta skin
        f.box(-.1, f.len + .1, -.05, .5, 7.4, 7.85, tc);                   // the cornice over the street storeys
        f.box(-.2, f.len + .2, -.05, .55, 18.3, 19.0, tc);                 // the main cornice
        if (!light) f.box(0, f.len, -.04, .12, 7.0, 7.4, tcDeep, false);   // the carved frieze
        for (let i = 0; i < arches; i++) {
          const a = i * W, b = a + W, c = a + W / 2;
          if (i === door) {
            f.pane(c - 1.3, c + 1.3, 0, 3.0, shop, .05); f.arch(c, 1.3, 3.0, shop, .05);
            if (!light) f.box(c - 1.2, c + 1.2, -.03, .1, 4.65, 5.25, tcDeep);   // the name tablet
          } else f.pane(a + .55, b - .55, .4, 3.6, shop, .05);
          f.pane(a + .55, b - .55, 3.6, 4.5, tcDeep, .04);                 // the lattice band
          f.pane(a + .65, b - .65, 4.6, 6.4, sash, .05);                    // the mezzanine light
          seg(f, a + .65, b - .65, 6.4, .55, sash, .05);
          if (!light) seg(f, a + .4, b - .4, 6.55, .65, tcDeep, .03);       // its moulded head
          // Above: two bays, each a pair of windows; storeys three and four square-headed,
          // the fifth tall and round-headed.
          for (const sc of [a + W / 4, a + 3 * W / 4]) for (const dx of [-.55, .55]) {
            const t = sc + dx;
            f.pane(t - .42, t + .42, 8.3, 10.0, sash, .05);
            f.pane(t - .42, t + .42, 11.6, 13.3, sash, .05);
            f.pane(t - .42, t + .42, 15.0, 17.6, sash, .05); f.arch(t, .42, 17.6, sash, .05);
            if (!light) for (const [y0, y1] of [[10.15, 11.45], [13.45, 14.85]]) f.pane(t - .42, t + .42, y0, y1, tcDeep, .04);
          }
          if (!light) for (const sc of [a + W / 4, a + 3 * W / 4]) f.box(sc - .1, sc + .1, -.04, .12, 7.85, 18.3, tc);  // mullions
          f.box(c - .22, c + .22, -.04, .24, 7.85, 18.3, tc);              // the pier between the bays
          if (!light) f.pane(c - .45, c + .45, 19.5, 20.5, tcDeep, .04);   // the parapet panel
        }
        for (let i = 0; i <= arches; i++) {                                // the tall piers, capped above the parapet
          const t = Math.min(f.len - .5, Math.max(.5, i * W)), end = i === 0 || i === arches;
          f.box(t - .5, t + .5, -.04, .38, -.6, 19.0, tc);
          f.box(t - .5, t + .5, -.04, .3, H - .1, H + (end ? .9 : .45), tc);
        }
      };
      front(face([w0, s0], [e0, s0]), 7, 3);   // 35th Street; the arcade's entrance hall in the middle bay
      front(face([e0, s0], [e0, n0]), 3, 1);   // State Street, its entrance in the middle bay
      // The bank: a two-storey stone front with two columns between square antae, a deep
      // entablature and an attic with a round medallion; brick sides.
      const stoneB = 0xcfc6b2, bh = bank.height_m;
      prism(bank.pts, -.6, bh, brick, roofc);
      const bx = Math.max(...bank.pts.map(p => p[0])), bs = Math.min(...bank.pts.map(p => p[1])), bn = Math.max(...bank.pts.map(p => p[1]));
      const bf = face([bx, bs], [bx, bn]), L = bf.len;
      bf.pane(-.02, L + .02, -.6, bh, stoneB, .02);
      bf.pane(.9, L - .9, 1.0, 7.3, 0x2b3236, .04);
      bf.pane(L / 2 - .8, L / 2 + .8, 1.0, 3.6, 0x1f2427, .05);            // the door
      bf.box(-.05, L + .05, -.05, .9, -.6, 1.0, stoneB);                    // plinth and steps
      for (const t of [.45, L - .45]) bf.box(t - .45, t + .45, -.04, .5, 1.0, 7.4, stoneB);
      for (const t of [L / 3, 2 * L / 3]) {
        const [ce, cn] = bf.xy(t, .5);
        prism(ring(ce, cn, .38, light ? 8 : 12), 1.0, 7.0, stoneB, stoneB, false);
        if (!light) { bf.box(t - .5, t + .5, .05, .95, 1.0, 1.35, stoneB); bf.box(t - .5, t + .5, .05, .95, 6.95, 7.4, stoneB); }
      }
      bf.box(-.1, L + .1, -.05, .95, 7.4, 8.7, stoneB);                     // the entablature
      bf.box(-.2, L + .2, -.05, 1.1, 8.7, 9.1, stoneB);                     // the cornice
      bf.box(0, L, -.05, .5, 9.1, bh, stoneB);                              // the attic
      if (!light) { bf.pane(L / 2 - .45, L / 2 + .45, 9.3, 9.75, 0x9a907c, .52); bf.arch(L / 2, .45, 9.75, 0x9a907c, .52); }
    },
    victory_monument_1933: () => {
      // T-4437, from the Commons photograph (commons_victory_monument_2007) and the NR form: a
      // round drum of pale granite on a plain round base and a moulded step; four deep niches
      // holding the bronze reliefs, fluted pilasters between them, a frieze of carved panels and
      // a moulded cornice. Proportions are read off the photograph and scaled to the 8.8 m the
      // monument was already given. The bronze doughboy on top was added in 1936 and is left
      // off. The figures in the reliefs (a soldier, a mother, Columbia) are not modelled: each
      // niche shows its bronze ground only, rather than a figure made of boxes.
      // T-4572: the bronze is statuary brown in a raised bronze frame (it was a blue-grey
      // that read as glass); the drum and base are turned in 32 sides on Light and 48 on Full
      // (16 and 32) and the paving in 48 (12 and 20). The reliefs still wait for a photograph
      // of each panel that may be built from (VICTORY section of SOUTH-LANDMARKS.md).
      const granite = 0xe6e3da, deep = 0xd3cfc2, flute = 0xc2bdb0, bronze = 0x89674b, bronzeDark = 0x453a31, paving = 0xb9b3a6;
      const [e, n] = centroid(building.parts[0].pts);
      const K = light ? 32 : 48, R = 1.54, back = 1.12, y0 = 2.9, y1 = 6.95;
      const ang = i => 2 * Math.PI * (i - .5) / K;   // segment i spans ang(i)..ang(i + 1)
      const at = (q, r, y) => P(e + r * Math.cos(q), n + r * Math.sin(q), y);
      const axis = y => P(e, n, y);
      // The niches face the four points of the compass (the NR form's four plaques).
      const niche = i => { const c = (ang(i) + ang(i + 1)) / 2, d = Math.abs(((c + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4); return d < Math.PI * (light ? .16 : .19); };
      const band = (r, ya, yb, tint, ra = r) => {
        for (let i = 0; i < K; i++) quad(at(ang(i), ra, ya), at(ang(i + 1), ra, ya), at(ang(i + 1), r, yb), at(ang(i), r, yb), tint, axis((ya + yb) / 2));
      };
      const cap = (r, y, tint, up = true) => {
        for (let i = 0; i < K; i++) tri(axis(y), at(ang(i), r, y), at(ang(i + 1), r, y), tint, axis(y + (up ? -1 : 1)));
      };
      const annulus = (r0, r1, y, tint, up = true) => {
        for (let i = 0; i < K; i++) quad(at(ang(i), r0, y), at(ang(i + 1), r0, y), at(ang(i + 1), r1, y), at(ang(i), r1, y), tint, axis(y + (up ? -1 : 1)));
      };
      prism(ring(e, n, 6.2, 48), -.4, .06, paving);
      // The base: a plain cylinder with a joint a third of the way up, a moulded top and the step.
      band(2.32, -.4, 1.62, granite); annulus(2.32, 2.38, 1.62, granite); band(2.38, 1.62, 1.74, granite);
      if (!light) band(2.33, .5, .53, deep);
      annulus(2.05, 2.38, 1.74, granite); band(2.05, 1.74, 2.0, granite); band(1.93, 2.0, 2.36, granite, 2.05);
      annulus(R, 1.93, 2.36, granite);
      // The drum, with the niches cut into it between y0 and y1: each niche has parallel sides
      // and a flat back 0.35 m in from its opening, the bronze relief's ground.
      band(R, 2.36, y0, granite);
      for (let i = 0; i < K; i++) if (!niche(i)) quad(at(ang(i), R, y0), at(ang(i + 1), R, y0), at(ang(i + 1), R, y1), at(ang(i), R, y1), granite, axis((y0 + y1) / 2));
      for (let i = 0; i < K; i++) {
        if (!niche(i) || niche(i - 1)) continue;
        let j = i; while (niche(j + 1)) j++;
        const q0 = ang(i), q1 = ang(j + 1), c = (q0 + q1) / 2, half = R * Math.sin((q1 - q0) / 2);
        const dist = R * Math.cos((q1 - q0) / 2) - .35, d = [Math.cos(c), Math.sin(c)], l = [-Math.sin(c), Math.cos(c)];
        const B = (k, y) => P(e + d[0] * dist + l[0] * k * half, n + d[1] * dist + l[1] * k * half, y);
        const inner = P(e + d[0] * (dist - 1), n + d[1] * (dist - 1), (y0 + y1) / 2);
        quad(B(-1, y0), B(1, y0), B(1, y1), B(-1, y1), bronze, inner);
        {
          // The frame: a flat bronze fillet standing 3 cm off the ground of the relief.
          const F = (k, y) => P(e + d[0] * (dist + .03) + l[0] * k * half, n + d[1] * (dist + .03) + l[1] * k * half, y), w = .1, f = 1 - w / half;
          quad(F(-1, y0), F(-f, y0), F(-f, y1), F(-1, y1), bronzeDark, inner);
          quad(F(f, y0), F(1, y0), F(1, y1), F(f, y1), bronzeDark, inner);
          quad(F(-f, y0), F(f, y0), F(f, y0 + w), F(-f, y0 + w), bronzeDark, inner);
          quad(F(-f, y1 - w), F(f, y1 - w), F(f, y1), F(-f, y1), bronzeDark, inner);
        }
        quad(B(-1, y0), at(q0, R, y0), at(q0, R, y1), B(-1, y1), granite, P(...[e + d[0] * dist - l[0] * (half + .2), n + d[1] * dist - l[1] * (half + .2)], (y0 + y1) / 2));
        quad(B(1, y0), at(q1, R, y0), at(q1, R, y1), B(1, y1), granite, P(...[e + d[0] * dist + l[0] * (half + .2), n + d[1] * dist + l[1] * (half + .2)], (y0 + y1) / 2));
        // The sill and the head: the arc of the opening back to the relief.
        for (const [y, ref] of [[y0, y0 - 1], [y1, y1 + 1]]) {
          const rim = [B(-1, y), ...Array.from({ length: j - i + 2 }, (_, k) => at(ang(i + k), R, y)), B(1, y)];
          for (let k = 1; k + 1 < rim.length; k++) tri(rim[0], rim[k], rim[k + 1], granite, axis(ref));
        }
      }
      band(R, y1, 7.33, granite);
      // The frieze: a carved panel over each niche, plain between.
      for (let i = 0; i < K; i++) quad(at(ang(i), R, 7.33), at(ang(i + 1), R, 7.33), at(ang(i + 1), R, 8.06), at(ang(i), R, 8.06), niche(i) ? deep : granite, axis(7.7));
      annulus(R, 1.66, 8.06, granite, false); band(1.66, 8.06, 8.3, granite);
      annulus(1.66, 1.74, 8.3, granite, false); band(1.74, 8.3, 8.52, granite);
      annulus(1.6, 1.74, 8.52, granite); band(1.6, 8.52, 8.8, granite); cap(1.6, 8.8, granite);
      // Fluted pilasters between the niches; bands round the base of the frieze and the niches.
      for (let k = 0; k < 4; k++) {
        const q = Math.PI / 4 + k * Math.PI / 2, w = .27;
        const f = face([e + R * Math.cos(q - w / R), n + R * Math.sin(q - w / R)], [e + R * Math.cos(q + w / R), n + R * Math.sin(q + w / R)]);
        const lift = R - R * Math.cos(w / R);
        f.box(0, f.len, -lift - .02, .06, y0 - .25, y1 + .12, granite);
        if (!light) for (let j = 1; j < 5; j++) f.pane(j * f.len / 5 - .025, j * f.len / 5 + .025, y0 - .05, y1 - .05, flute, .065);
      }
      if (!light) { band(R + .03, y0 - .3, y0 - .22, deep); band(R + .03, 7.25, 7.33, deep); }
    },
  }[building.id];
  if (!draw) throw new Error('Unexpected South Side landmark ' + building.id);
  draw();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry,[[0,geometry.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  // T-4437: the monument takes the fair's own granite and bronze finishes.
  if (building.id === 'victory_monument_1933') applyFairFinish(geometry, material, building.id);
  else if (bricks.size) {
    geometry.setAttribute('aMasonry', new THREE.Float32BufferAttribute(masonry, 1));
    brickCourses(material, light);
  }
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:city:' + building.id;
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return [mesh];
}

// T-4437: brick courses on a landmark's plain walls, by the shader the South Side's lot
// buildings already use (south-walls-1933.js southMasonry), in metres along each wall and up it.
// Light keeps the plain colour.
function brickCourses(material, light) {
  if (light) return;
  material.customProgramCacheKey = () => 'south-landmark-brick-1';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aMasonry;\nvarying float vMasonry;\nvarying vec3 vMasonryAt;\nvarying vec3 vMasonryN;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vMasonry = aMasonry; vMasonryAt = (modelMatrix * vec4(transformed, 1.)).xyz; vMasonryN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = 'varying float vMasonry;\nvarying vec3 vMasonryAt;\nvarying vec3 vMasonryN;\n'
      + 'float fBox(float x, float h, float aa) { return clamp((h - abs(x)) / max(aa, 1e-4) + 0.5, 0.0, 1.0); }\n'
      + southWallGLSL.slice(southWallVarying.length)
      + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if (vMasonry > .5 && abs(vMasonryN.y) < .5) {
    vec2 along = normalize(vec2(-vMasonryN.z, vMasonryN.x));
    vec2 wallAt = vec2(dot(vMasonryAt.xz, along), vMasonryAt.y);
    diffuseColor.rgb = southMasonry(diffuseColor.rgb, wallAt, max(fwidth(wallAt), vec2(1e-4)), .37, 0.);
  }`);
  };
}
