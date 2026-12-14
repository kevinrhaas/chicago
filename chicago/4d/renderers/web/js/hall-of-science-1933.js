/** Paul Cret's Hall of Science. The plan and heights come from the fair context
 * compiler. See docs/RESEARCH/worlds-fairs/1933/HALL-OF-SCIENCE.md for the
 * distinction between mapped walls and the relief suggested by the photographs.
 * A single opaque mesh keeps the same silhouette in Full and Light. */
import * as THREE from 'three';

const ivory = 0xf9f2e3, stone = 0xc8bda9, roof = 0xb1aa99;
const cream = 0xf3ebde, bright = 0xfff8ec, shade = 0x52616a;
const glass = 0x3c5461, silver = 0xbfc8c5, sky = 0x738e9c;
const red = 0xbf4333, blue = 0x356185, dark = 0x253749, steel = 0x719197;

export function createHallOfScience(spec, ground, confidence, detail) {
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
  function sides(part, base, top) {
    const { id, pts } = part;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + 1) % pts.length], b = pts[i];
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
      if (id === 'north_block' && i === 3) {
        // The entrance seen across the circular deck is shadowed between
        // pale projecting uprights. Continue the vertical rhythm down to the doors.
        const deck = base + spec.terrace_height_m;
        panel(0, length - .06, .065, deck, top - .28, blue);
        const bays = 9;
        const span = length / bays;
        for (let j = 0; j < bays; j++) {
          const x = (j + .5 - bays / 2) * span;
          panel(x, span - .9, .15, deck, deck + 3.6, glass);
          panel(x, span - .9, .18, deck + 2.8, deck + 2.92, steel);
          panel(x, .12, .18, deck, deck + 2.8, silver);
          block(x - span * .5, .84, 1.18, 1.22, deck, top, ivory);
          if (!light) {
            panel(x - span * .5, .16, 1.22, deck, top - .39, silver);
            canopy(x, span - .86, .69, deck + 3.61, .13, bright);
          }
        }
        continue;
      }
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

  // The guide's north approach (p. 22) has a low stair in the center
  // and railings at the sides. Keep the steps inside the deck segments.
  // The entire terrace remains an exterior object for walking and picking.
  function terrace(part, base, top) {
    const [a, b, c, d] = part.pts;
    const segment = Number(part.id.slice(5));
    const deck = base + spec.terrace_height_m;
    if (segment >= 6 && segment <= 9) {
      const mix = (v, w, t) => v.map((x, i) => x + (w[i] - x) * t);
      const edge = t => [mix(a, d, t), mix(b, c, t)];
      const steps = light ? 12 : 22;
      for (let j = 0; j < steps; j++) {
        const [l, r] = edge(j * .39 / steps);
        const [p, q] = edge((j + 1) * .39 / steps);
        const riser = base + (deck - base) * (j + 1) / steps;
        prism([l, r, q, p], base - 1, riser, stone, ivory);
        if (!light) {
          const { panel, length } = facade(l, r);
          panel(0, length, .014, riser - .045, riser, ivory);
        }
      }
      prism([...edge(.39), c, d], base - 1, deck, ivory, ivory);
      return;
    }
    prism(part.pts, base - 1, deck, ivory, stone);
    if (part.height_m > spec.terrace_height_m) {
      const { block, length, panel } = facade(b, a);
      const outer = Math.min(segment - 16, 31 - segment);
      const blade = outer < 2 ? 2.4 : 1.26;
      block(0, length + .1, 2.6, 2.65, deck, top - 2.6, blue);
      block(0, blade, 6, 4.4, deck, top, ivory);
      panel(0, .29, 6.04, deck, top - .3, steel);
      panel(0, blade, 6.06, top - .36, top - .22, silver);
      if (outer < 2) {
        block(0, 5.8, 4.3, 2.7, deck, top - 1.45, cream);
        block(0, 4.1, 5.1, 2.2, deck, top - .74, ivory);
      }
    } else {
      const { block, length, panel } = facade(a, b);
      panel(0, length, .03, deck - 1.06, deck - .25, blue);
      panel(0, length, .05, deck - .57, deck - .47, silver);
      for (const rise of [.51, .97]) {
        block(0, length, -.08, .12, deck + rise, deck + rise + .096, silver);
      }
      for (const t of [-.45, 0, .45]) block(length * t, .094, -.09, .11, deck, deck + 1, steel);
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
      prism(pts, base - 1, top, ramp ? stone : ivory, roof);
      if (!ramp) sides(part, base, top);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:hall-of-science-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
