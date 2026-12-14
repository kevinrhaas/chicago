import { applyFairFinish } from './fair-materials-1933.js';
/** Paul Cret's Hall of Science. The plan and heights come from the fair context
 * compiler. See docs/RESEARCH/worlds-fairs/1933/HALL-OF-SCIENCE.md for the
 * distinction between mapped walls and the relief suggested by the photographs.
 * A single opaque mesh keeps the same silhouette in Full and Light. */
import * as THREE from 'three';

const ivory = 0xf9f2e3, stone = 0xc8bda9, roof = 0xb1aa99;
const cream = 0xf3ebde, bright = 0xfff8ec, shade = 0x52616a;
const glass = 0x3c5461, silver = 0xbfc8c5, sky = 0x738e9c;
const red = 0xbf4333, blue = 0x356185, dark = 0x253749, steel = 0x719197;

export function createHallOfScience(spec, ground, confidence, detail, walk) {
  const positions = [], colors = [];
  const color = new THREE.Color();
  const light = detail === 'light';

  function vertex([e, n], y, tint) {
    positions.push(e, y, -n);
    color.setHex(tint).toArray(colors, colors.length);
  }

  // Counterclockwise in ENU. Omit buried floors and triangulate re-entrant roofs.
  function prism(points, bottom, top, wall, cap = wall) {
    const path = points.map(([e, n]) => new THREE.Vector2(e, n));
    const pts = THREE.ShapeUtils.isClockWise(path) ? points.slice().reverse() : points;
    const triangles = pts.length === 4 && wall === cap
      ? [[0, 1, 2], [2, 3, 0]]
      : THREE.ShapeUtils.triangulateShape(pts.map(([e, n]) => new THREE.Vector2(e, n)), []);
    for (const triangle of triangles) for (const i of triangle) vertex(pts[i], top, cap);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      vertex(a, bottom, wall); vertex(b, bottom, wall); vertex(b, top, wall);
      vertex(a, bottom, wall); vertex(b, top, wall); vertex(a, top, wall);
    }
  }

  // Local coordinates along a facade and outward, relative to its midpoint.
  function facade([e0, n0], [e1, n1]) {
    const length = Math.hypot(e1 - e0, n1 - n0);
    const de = (e1 - e0) / length, dn = (n1 - n0) / length;
    const xy = (x, d) => [(e0 + e1) / 2 + x * de + d * dn, (n0 + n1) / 2 + x * dn - d * de];
    const block = (x, width, d, depth, base, top, tint) => {
      const l = x - width / 2, r = x + width / 2;
      prism([xy(l, d), xy(r, d), xy(r, d - depth), xy(l, d - depth)], base, top, tint);
    };
    // Paint, glazing and panel joints are rectangles on a facade. Only the
    // elements that actually change its profile need solid geometry.
    function panel(x, width, d, bottom, top, tint) {
      const l = xy(x - width / 2, d), r = xy(x + width / 2, d);
      vertex(l, bottom, tint); vertex(r, bottom, tint); vertex(r, top, tint);
      vertex(l, bottom, tint); vertex(r, top, tint); vertex(l, top, tint);
    }
    function canopy(x, width, reach, y, thick, tint) {
      block(x, width, reach, reach + .06, y, y + thick, tint);
      // A thin soffit reads as a shadow under a cantilever at walking height.
      const l = x - width / 2, r = x + width / 2;
      const a = xy(l, 0), b = xy(r, 0), c = xy(r, reach), d = xy(l, reach);
      for (const p of [a, b, c, a, c, d]) vertex(p, y, shade);
    }
    return { length, block, panel, canopy };
  }

  // The corner mast, trays and deep eaves follow the views on pp. 21, 27,
  // 31 and 79. Only the overall height is given by the guide.
  function carillon(pts, base, height) {
    const at = fraction => base + height * fraction;
    const foot = at(.229), shoulder = at(.711), eave = at(.767);
    const e = (pts[0][0] + pts[2][0]) / 2, n = (pts[0][1] + pts[2][1]) / 2;
    const core = facade([e - 1, n], [e + 1, n]).block;
    const layer = (x, y, size, lo, hi, tint) =>
      core(x, size, size / 2 - y, size, at(lo), at(hi), tint);

    prism(pts, base - 1, shoulder, cream, roof);
    // A wide flat blade runs up the northeast corner beside the flutes.
    // The finial and three small canopies rise from that same corner.
    const corner = 3.72;
    layer(corner, corner, 4.82, .20, .808, ivory);
    layer(0, 0, 7.8, .706, .768, dark);
    for (let i = 0; i < 4; i++) {
      const { block, length, panel, canopy } = facade(pts[(i + 1) % 4], pts[i]);
      const w = length * .5;
      // The deep horizontal blades under the shaft are visible on p. 21.
      if (i === 0 || i === 3) {
        panel(0, length, .1, base + 5, foot - .53, glass);
        canopy(0, length + .42, 1.42, foot - 1.96, .22, ivory);
        canopy(0, length + .18, 1.01, foot - .67, .26, bright);
        for (const q of [-.39, -.13, .13, .39]) {
          block(length * q, .21, .37, .47, base + 5, foot - .65, steel);
        }
      }
      const left = -w + (i === 3 ? 4.4 : .47);
      const right = w - (i === 0 ? 4.4 : .47);
      const count = i === 0 || i === 3 ? 5 : 7;
      panel((left + right) / 2, right - left + .85, .04, foot, shoulder, steel);
      for (let j = 0; j <= count; j++) {
        const x = left + (right - left) * j / count;
        block(x, .5, .62, .69, foot, shoulder, ivory);
        if (!light) panel(x, .39, .65, foot + .4, shoulder - .12, bright);
        if (j < count) {
          panel(x + .53, .25, .06, foot, shoulder, shade);
          if (!light) block(x + .48, .055, .21, .18, foot, shoulder, silver);
        }
        // Narrow mullions expose a dark, recessed belfry below the cap.
        block(x, .125, -.04, .18, shoulder, eave, steel);
      }
      if (!light) {
        for (let j = 0; j < 14; j++) {
          const y = foot + (shoulder - foot) * j / 14;
          panel((left + right) / 2, right - left, .08, y, y + .041, shade);
        }
      }
    }
    layer(0, 0, 12.85, .758, .768, shade);
    layer(0, 0, 13.23, .767, .775, ivory);
    layer(corner, corner, 3.65, .805, .836, ivory);
    for (const z of [.76, .782, .804]) {
      layer(corner, corner, 6.15, z, z + .005, dark);
      layer(corner, corner, 6.32, z + .005, z + .009, silver);
    }
    layer(corner, corner, 1.56, .835, .87, steel);
    layer(corner, corner, .54, .87, .91, dark);
    layer(corner, corner, 1.55, .88, .887, silver);
    layer(corner, corner, 1.12, .895, .904, steel);
    layer(corner, corner, .19, .905, 1, dark);
    layer(corner, corner, .43, .987, .996, steel);
  }

  // Repeated forked relief, visible behind the rostrum on printed page 21.
  // The mapped hall has two setback planes. Align the bays by northing so the
  // pattern reads through the step even though the two walls have different lengths.
  function flutedWall(face, a, b, low, high, rows) {
    const { block, panel, length } = face;
    const step = (high - low) / rows;
    for (let i = 0; i < 14; i++) {
      const n = -3078 + i * 5.97;
      const x = ((n - a[1]) / (b[1] - a[1]) - .5) * length;
      block(x, 2.54, .33, .4, low, high, ivory);
      panel(x - 1.13, .16, .35, low, high, red);
      panel(x + 1.14, .10, .35, low, high, bright);
      for (let j = 0; j < rows; j++) {
        const line = (offset, width, bottom, top) => panel(x + offset, width, .37,
          low + (j + bottom) * step, low + (j + top) * step, red);
        line(-.52, .16, .08, .92);
        line(-.09, .71, .08, .16);
        line(.18, .16, .16, .94);
        line(.47, .42, .47, .55);
        line(.76, .16, .47, .84);
        if (!light) {
          line(-.85, .085, .08, .99);
          line(-.14, .12, .34, .75);
          line(-.33, .26, .34, .41);
          line(.76, .3, .84, .92);
        }
      }
    }
  }

  // A recessed ribbon of dark glass under a thin, projecting lintel.
  function entrance(face, x, width, base, accent) {
    const { panel, canopy } = face;
    panel(x, width + .4, .153, base - .12, base + 3.05, dark);
    panel(x, width, .173, base + .24, base + 2.89, glass);
    panel(x, width, .20, base + 2.24, base + 2.36, steel);
    canopy(x, width + 1, .91, base + 3.04, .26, ivory);
    panel(x, width + .94, .924, base + 3.08, base + 3.19, accent);
    const leaves = Math.max(2, Math.round(width / 1.28));
    for (let k = 0; k <= leaves; k++) {
      const post = x + (k / leaves - .5) * width;
      panel(post, .098, .22, base - .08, base + 2.97, silver);
      if (!light && k !== leaves) {
        const middle = post + width / leaves / 2;
        panel(middle, width / leaves - .12, .204, base + 2.39, base + 2.87, sky);
        panel(middle, width / leaves - .12, .21, base + .97, base + 1.06, steel);
        panel(post + .18, .061, .22, base + .76, base + 1.38, silver);
      }
    }
  }

  const stepHeight = spec.footprints.find(p => p.id === 'west').height_m;
  function sides(part, base, top, recess) {
    const { id, pts } = part;
    for (let i = 0; i < pts.length; i++) {
      const next = (i + 1) % pts.length;
      const a = recess?.corner === next ? recess.start : pts[next];
      const b = recess?.corner === i ? recess.end : pts[i];
      const face = facade(a, b);
      const { length, block, panel, canopy } = face;
      const hall = id === 'great_hall' || id === 'west';
      const wing = id === 'north' || id === 'south';
      const east = id === 'court' || hall || (wing && i < 2) || id === 'rostrum';
      const accent = east ? red : blue;
      if (hall && i === 0) {
        const upper = id === 'great_hall';
        const sill = base + (upper ? stepHeight : 6.95);
        flutedWall(face, a, b, sill, top - .17, upper ? 2 : 3);
        if (!upper) {
          panel(0, 87, .08, base + 4.72, base + 6.83, dark);
          canopy(0, 89, 1.35, base + 6.68, .26, ivory);
          for (let j = -16; j <= 16; j++) {
            panel(j * 2.6, .1, .11, base + 4.72, base + 6.7, steel);
          }
        }
        continue;
      }
      // Shared walls and doorway backs hidden by the two returns.
      if (length < 2 || (id === 'court' && i >= 3) ||
          (id === 'north_return' && i >= 6) ||
          (id === 'south_return' && i >= 5 && i <= 7) ||
          (id === 'annex' && i === 4)) continue;
      if (id === 'north_block' && i === 3) continue;
      if (id === 'rostrum') {
        block(0, length, .15, .2, base - .28, base + .52, stone);
        panel(0, length, .09, base + .52, top - .55, shade);
        for (const y of [.66, .83, 3.86]) panel(0, length, .11, base + y, base + y + .09, silver);
        canopy(0, length + .14, .56, top - .39, .32, ivory);
        panel(0, length, .579, top - .28, top - .17, red);
        continue;
      }
      if (!light && !hall) {
        // Printed p. 197 specifies plywood over a steel frame.
        const sheets = Math.ceil(length / 3.3);
        const w = length / sheets;
        for (let j = 0; j < sheets; j++) {
          const x = (j + .5) * w - length / 2;
          panel(x, w - .038, .026, base + .66, top - .33, j % 3 ? cream : bright);
        }
        for (let y = base + 2.37; y < top - .46; y += 2.37) {
          panel(0, length, .038, y, y + .038, stone);
        }
      }
      panel(0, length, .11, base - .2, base + .61, stone);
      if (light) panel(0, length, .09, top - .24, top, ivory);
      else block(0, length, .19, .23, top - .24, top, ivory);
      panel(0, length, .08, top - .53, top - .24, accent);
      // Slim horizontal band around each of the curved returns.
      if (length < 8) {
        if (id.endsWith('_return')) {
          panel(0, length, .07, base + 4.25, base + 5.46, glass);
          panel(0, length, .08, base + 5.46, base + 5.62, ivory);
        }
        continue;
      }
      if (hall) {
        // The long outer face has a thin horizontal band above the ramp.
        panel(0, length, .09, top - 1.07, top - .73, shade);
        continue;
      }
      const count = Math.max(1, Math.floor(length / 17));
      const spacing = length / count;
      for (let j = 0; j < count; j++) {
        const x = (j + .5 - count / 2) * spacing;
        entrance(face, x, Math.min(spacing - 1.4, id === 'court' ? 12.4 : 6.4), base, accent);
      }
      if (id === 'north_return' || id === 'south_return' || wing) {
        // Recessed strips, deep shade below a blade and an unbroken wall above.
        panel(0, length, .07, base + 4.25, base + 5.46, glass);
        canopy(0, length, .67, base + 5.46, .16, ivory);
        const bays = Math.floor(length / 2.2);
        for (let j = 1; j < bays; j++) {
          panel((j / bays - .5) * length, .087, .096, base + 4.25, base + 5.46, silver);
        }
      }
    }
  }

  const rings = spec.footprints.filter(p => p.id.startsWith('ring_'));
  const west = rings[16].pts[0], east = rings[0].pts[0];
  const center = [(west[0] + east[0]) / 2, west[1]];
  const radius = (east[0] - west[0]) / 2;
  const radial = (angle, setback) => [
    center[0] + (radius - setback) * Math.cos(angle),
    center[1] + (radius - setback) * Math.sin(angle),
  ];

  // Three wing corners overlap the terrace in the survey trace. A straight
  // wall through the deck would close the entrance. Trim the visible returns
  // to the back of the curved wall, retaining the underlying plan and well.
  function setBack({ id, pts }) {
    const corner = { west: 0, north_block: 3, north: 4 }[id];
    if (corner === undefined) return;
    const inside = pts[corner];
    const cut = outside => {
      const dx = outside[0] - inside[0], dy = outside[1] - inside[1];
      const x = inside[0] - center[0], y = inside[1] - center[1];
      const a = dx * dx + dy * dy, b = x * dx + y * dy;
      const c = x * x + y * y - (radius - 1) ** 2;
      const t = (Math.sqrt(b * b - a * c) - b) / a;
      return [inside[0] + dx * t, inside[1] + dy * t];
    };
    const start = cut(pts[(corner + pts.length - 1) % pts.length]);
    const end = cut(pts[(corner + 1) % pts.length]);
    const angle = ([x, y]) => Math.atan2(y - center[1], x - center[0]);
    const arc = [start], step = Math.PI / 16;
    for (let i = Math.ceil(angle(start) / step); i * step < angle(end); i++) {
      arc.push(radial(i * step, 1));
    }
    return { corner, start, end, outline: [...pts.slice(0, corner), ...arc, end, ...pts.slice(corner + 1)] };
  }

  // UIC 1131 and 1133 give twelve fins and eleven glazed bays. Both heights
  // above the terrace are from p. 25 of the Official Book (59 and 52 ft).
  function northBay(segment, deck, top) {
    const angle = (segment + .5) * Math.PI / 16;
    const tip = radial(angle, 6.25);
    const { block, panel } = facade([tip[0] - Math.sin(angle), tip[1] + Math.cos(angle)],
      [tip[0] + Math.sin(angle), tip[1] - Math.cos(angle)]);
    block(0, 1.91, 0, 5.94, deck, top, bright);
    for (const sign of [-1, 1]) {
      panel(sign * .52, .21, .036, deck + .1, top, dark);
      if (!light) block(sign * .37, .094, .115, .127, deck, top, ivory);
    }
    if (segment === 29) return;
    const bay = facade(radial(angle + Math.PI / 16, 2.8), radial(angle, 2.8));
    const w = bay.length, lintel = deck + 2.84, head = deck + 52 * .3048;
    bay.block(0, w + .06, 0, 2.67, deck, head, 0x224878);
    bay.panel(0, w, .027, deck, lintel, glass);
    bay.panel(0, w, .046, deck + 2.17, deck + 2.27, silver);
    for (let j = -2; j <= 2; j++) {
      bay.panel(j, .068, .054, deck, lintel, silver);
      if (!light && j < 2) {
        bay.panel(j + .5, .92, .057, deck + .91, deck + .98, steel);
        bay.panel(j + .5, .92, .055, deck + 2.3, lintel - .043, sky);
      }
    }
    bay.block(0, w, .18, .2, lintel, deck + 4.59, cream);
    bay.panel(0, w, .20, deck + 4.46, deck + 4.59, shade);
    bay.panel(0, w, .046, head - .67, head, dark);
    bay.panel(0, w, .064, head - .58, head - .1, silver);
    if (!light) {
      for (let i = -5; i <= 5; i++) bay.panel(i * .46, .08, .08, head - .59, head, dark);
      for (let j = -1; j <= 1; j++) bay.panel(j * 1.42, .032, .05, deck + 4.6, head - .67, blue);
    }
  }

  // Stepped ends facing the approach. The right-angled joints turn across
  // successive planes. NBY 416377 shows red on the small projecting hoods.
  function endTower(sign, deck, top) {
    const x = center[0] + sign * 31.44, y = center[1] - .88;
    const { block, panel } = facade([x + 1, y], [x - 1, y]);
    // The terminal crowns stand higher than the twelve fins in both the
    // side and head-on views. Only this additional relief is estimated.
    const crown = top + 3.6;
    block(0, 7.36, -3.04, 8.75, deck, crown - 2.55, cream);
    for (let i = 0; i < 3; i++) {
      const offset = sign * (.78 - i * .78);
      block(offset, 5.67, -i * 1.22, 3.31, deck, crown - (2 - i) * 1.2, ivory);
    }
    const front = crown - 2.4;
    // Narrow joints turn down twice, then meet the vertical next to the
    // three small projecting bars. Read from the front of NBY 416377.
    const h = (a, b, y) => panel(sign * ((a + b) / 2 - 2.05), b - a, .042, front - y - .077, front - y, shade);
    const v = (x, a, b) => panel(sign * (x - 2.05), .078, .034, front - b, front - a, shade);
    v(2, 0, 16.18);
    v(4, 0, 16.18);
    v(3, 0, 1);
    h(3, 4, 1);
    for (const row of [0, 4, 8, 12]) {
      h(0, 2, row + 1);
      h(0, 1, row + 2);
      h(2, 5.66, row + 2);
      v(1, row + 2, row + 3);
      h(1, 3, row + 3);
      v(3, row + 3, row + 4);
      h(3, 5.66, row + 4);
    }
    for (let j = 0; j < 2; j++) {
      const y = front + j * 1.2, d = .052 - j * 1.22;
      panel(sign * (.78 - j * .78), 5.67, d, y - .102, y, shade);
      block(sign * 2.58, .14, d + .07, .16, j ? front : deck + 4, y, dark);
    }
    for (let k = 0; k < 3; k++) {
      block(sign * 2.58, .89, .37, .51, front - .63 - k * .24, front - .49 - k * .24, shade);
    }
    block(-sign * 3.71, 2.21, -2.53, 5.56, deck, crown - 5.4, cream);
    panel(-sign * 3.74, .91, -2.48, deck + 6, crown - 6.04, dark);
    block(0, 6.44, 1.7, 2.97, deck + 2.91, deck + 3.12, red);
    block(sign * 2.58, 2.38, 1.18, 1.34, deck + 6.29, deck + 6.51, red);
    block(sign * 2.58, 2.23, .62, .73, deck + 3.15, deck + 3.99, red);
    for (let j = -1; j <= 1; j++) {
      block(sign * 2.58 + j * .91, .084, .48, .095, deck + 3.96, deck + 6.3, shade);
    }
    panel(0, 3.95, .07, deck, deck + 2.91, glass);
    for (let j = -1; j <= 1; j++) panel(j, .09, .094, deck, deck + 2.91, silver);
  }

  // The long approach in the guide continues beyond the mapped deck.
  // Show only the final incline and steps, compressed to the four wedges.
  function approach(part, segment, base, deck) {
    const [a, b, c, d] = part.pts;
    const surface = (label, pts, y, heightAt) => walk?.decks.push({
      id: spec.id + ':' + part.id + ':' + label, pts, y, heightAt,
      noFall: true, kind: typeof label === 'number' ? 'hall-step' : 'hall-terrace',
    });
    const mix = (v, w, t) => v.map((x, i) => x + (w[i] - x) * t);
    const edge = t => [mix(a, d, t), mix(b, c, t)];
    const rise = deck - 2.16;
    const [l, r] = edge(.61);
    if (walk) {
      // Interpolate perpendicular to this wedge's outer edge. The well
      // parapet and two outside rails stop a walker. Radial joins stay open.
      const de = b[0] - a[0], dn = b[1] - a[1];
      const run = (e, n) => de * (n - a[1]) - dn * (e - a[0]);
      const slope = (rise - base) / run(...l);
      surface('incline', [a, b, r, l], rise, (e, n) => base + run(e, n) * slope);
      const walls = [{ a: c, b: d, half: .38 }];
      if (segment === 6) walls.push({ a, b: d, half: .286 });
      if (segment === 9) walls.push({ a: b, b: c, half: .286 });
      walk.walls.set(part, walls);
    }
    // Neighbouring deck segments close both sides of the inclined paving.
    for (const p of [a, b, r, a, r, l]) {
      vertex(p, p === a || p === b ? base : rise, segment === 7 || segment === 8 ? stone : cream);
    }
    const steps = 12;
    for (let j = 0; j < steps; j++) {
      const [p, q] = edge(.61 + j * .2 / steps);
      const [u, v] = edge(.61 + (j + 1) * .2 / steps);
      const riser = rise + (deck - rise) * (j + 1) / steps;
      const tread = [p, q, v, u];
      prism(tread, base - 1, riser, stone, ivory);
      surface(j + 1, tread, riser);
      if (!light) {
        const { panel, length } = facade(p, q);
        panel(0, length, .014, riser - .045, riser, ivory);
      }
    }
    const landing = [...edge(.81), c, d];
    prism(landing, base - 1, deck, ivory, ivory);
    surface('landing', landing, deck);
    if (segment === 6 || segment === 9) {
      const side = segment === 6 ? facade(d, a) : facade(b, c);
      const run = side.length * .81, mid = (segment === 6 ? 1 : -1) * (side.length - run) / 2;
      side.block(mid, run, .01, .28, deck, deck + .24, ivory);
      side.block(mid, run, .024, .31, deck + .24, deck + .32, shade);
      for (const h of [.51, .74, .97]) side.block(mid, run, -.065, .07, deck + h, deck + h + .06, silver);
      const posts = light ? 8 : 13;
      for (let j = 0; j <= posts; j++) {
        side.block(mid + (run - .16) * (j / posts - .5), .076, -.06, .08, deck + .32, deck + 1.03, steel);
      }
    }
  }

  // Window groups and pairs of doors below the terrace in UIC 1131
  // and NBY 416377. Their exact divisions and extent are approximate.
  function lowerEntrance({ length, panel, block }, deck, index) {
    const foot = deck - spec.terrace_height_m;
    const frame = 0x64442a, doors = index > 2, units = doors ? 5 : 4;
    const bay = (length - .82) / units;
    panel(0, length - .74, .064, foot, foot + 2.88, doors ? frame : dark);
    block(0, length, .43, .49, foot + 2.89, foot + 3.08, ivory);
    panel(0, length, .46, foot + 2.87, foot + 2.93, dark);
    for (let i = 0; i < units; i++) {
      const x = (i + .5 - units / 2) * bay;
      panel(x, bay - (doors ? .23 : .12), .081, foot + (doors ? .51 : .19), foot + 2.77, glass);
      if (!light) {
        panel(x, bay - (doors ? .24 : .13), .092, foot + 1.62, foot + 2.68, sky);
        panel(x, bay - .08, .115, foot + 1.21, foot + 1.34, doors ? frame : dark);
        if (!doors) panel(x, .076, .106, foot + .19, foot + 1.21, dark);
        if (doors) panel(x + (i % 2 ? -.34 : .34), .065, .132, foot + .91, foot + 1.29, silver);
      }
    }
    if (!light) {
      for (const side of [-1, 1]) block(side * (length / 2 - .23), .39, .29, .32, foot, foot + 2.89, cream);
    }
  }

  function terrace(part, base, top) {
    const [a, b, c, d] = part.pts;
    const segment = Number(part.id.slice(5));
    const deck = base + spec.terrace_height_m;
    if (segment >= 6 && segment <= 9) {
      approach(part, segment, base, deck);
    } else prism(part.pts, base - 1, deck, ivory, stone);
    const well = facade(c, d);
    well.block(0, well.length + .08, 0, .34, deck, deck + 1.06, ivory);
    well.block(0, well.length + .1, .04, .42, deck + 1.06, deck + 1.19, dark);
    if (segment >= 16) {
      if (segment >= 18 && segment <= 29) northBay(segment, deck, top);
      else if (segment === 16 || segment === 31) endTower(segment === 16 ? -1 : 1, deck, top);
    } else if (segment < 6 || segment > 9) {
      const face = facade(a, b);
      const { block, length, panel } = face;
      const index = Math.min(segment, 15 - segment);
      if (index >= 1 && index <= 4) lowerEntrance(face, deck, index);
      for (const rise of [.6, 1.6, 2.6, 3.6]) {
        panel(0, length, .03, deck - rise, deck - rise + .18, sky);
      }
      for (const rise of [.31, .54, .77, 1]) {
        block(0, length, -.08, .12, deck + rise, deck + rise + .06, silver);
      }
      const posts = light ? 3 : 5;
      for (let i = 0; i < posts; i++) {
        block(length * ((i + .5) / posts - .5), .083, -.09, .11, deck, deck + 1.03, steel);
      }
    }
  }

  for (const part of spec.footprints) {
    const { pts, id, height_m } = part;
    const base = Math.min(...pts.map(([e, n]) => ground(e, n)));
    const top = base + height_m;
    if (id === 'tower') {
      carillon(pts, base, height_m);
    } else if (id.startsWith('ring_')) {
      terrace(part, base, top);
    } else {
      const ramp = id.includes('ramp') || id === 'terrace_base';
      const recess = setBack(part);
      prism(recess?.outline ?? pts, base - 1, top, ramp ? stone : ivory, roof);
      if (!ramp) sides(part, base, top, recess);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  applyFairFinish(geometry, material, spec.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:hall-of-science-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
