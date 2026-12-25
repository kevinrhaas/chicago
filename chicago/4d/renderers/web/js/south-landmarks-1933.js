/** South Side landmarks standing on 1 July 1933 (T-4401). Plans and data
 * are in tools/south_landmarks_1933.py; the photograph behind each shape is
 * named in docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md. One opaque
 * mesh per building. Light detail keeps the piers, towers and roofs and
 * drops the smaller trim. Every triangle is turned away from a point inside
 * the solid it bounds, so no face depends on a hand-kept winding. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { isChurch, createChurch } from './south-churches-1933.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { createCustom as createHospital } from './south-hospitals-1933.js';
import { declarations as southWallGLSL, varying as southWallVarying } from './south-walls-1933.js';
import { createSouthHall, isSouthHall } from './south-halls-1933.js';

const glass = 0x2f3a40, stone = 0xd2c7b0, slate = 0x3b3e43;

export function createCustom(building, ground, confidence, detail) {
  // T-4623: Quinn Chapel and Olivet are drawn from their photographs in their own module.
  if (isChurch(building.id)) return createChurch(building, ground, confidence, detail);
  // T-4623. The Michael Reese campus is drawn with the South Side's other hospitals.
  if (/reese|sarah_morris|meyer_house/.test(building.id)) return createHospital(building, ground, confidence, detail);
  // T-4623: the Coliseum, the armory, the Lakeside Press and the Overton building.
  if (isSouthHall(building.id)) return createSouthHall(building, ground, confidence, detail);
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

  const draw = {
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
