import { signWriter } from './exhibition-signs-1933.js';
import { smoothRuns } from './smooth-normals.js';
import { applyFairFinish } from './fair-materials-1933.js';
/** Paul Cret's Hall of Science. The plan and heights come from the fair context
 * compiler. See docs/RESEARCH/worlds-fairs/1933/HALL-OF-SCIENCE.md for the
 * distinction between mapped walls and the relief suggested by the photographs.
 * The annex and main Hall share a silhouette in Full and Light. */
import * as THREE from 'three';

const ivory = 0xf9f2e3, stone = 0xc8bda9, roof = 0xb1aa99;
const cream = 0xf3ebde, bright = 0xfff8ec, shade = 0x52616a;
const glass = 0x3c5461, silver = 0xbfc8c5, sky = 0x738e9c;
const red = 0xbf4333, oxblood = 0x862a29, blue = 0x356185, dark = 0x253749, steel = 0x719197;

export function createHallOfScience(spec, ground, confidence, detail, walk) {
  const positions = [], colors = [];
  const color = new THREE.Color();
  const light = detail === 'light';

  function vertex([e, n], y, tint) {
    positions.push(e, y, -n);
    color.setHex(tint).toArray(colors, colors.length);
  }

  function upright(l, r, bottom, top, tint) {
    vertex(l, bottom, tint); vertex(r, bottom, tint); vertex(r, top, tint);
    vertex(l, bottom, tint); vertex(r, top, tint); vertex(l, top, tint);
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
      upright(a, b, bottom, top, wall);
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
      upright(l, r, bottom, top, tint);
    }
    function canopy(x, width, reach, y, thick, tint) {
      block(x, width, reach, reach + .06, y, y + thick, tint);
      // A thin soffit reads as a shadow under a cantilever at walking height.
      const l = x - width / 2, r = x + width / 2;
      const a = xy(l, 0), b = xy(r, 0), c = xy(r, reach), d = xy(l, reach);
      for (const p of [a, b, c, a, c, d]) vertex(p, y, shade);
    }
    return { length, block, panel, canopy, xy };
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
    // The light shows through the outside of the belfry on p.21.
    layer(0, 0, 5.2, .711, .759, dark);
    if (!light) {
      // Panel seams wrap the broad blade at the northeast corner.
      for(let k=1;k<24;k++) {
        const z=.23+.021*k;
        layer(corner,corner,4.85,z,z+.0009,stone);
      }
    }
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
        block(x, .5, .74, .81, foot, shoulder, ivory);
        if (!light) panel(x, .39, .759, foot + .4, shoulder - .12, bright);
        if (j < count) {
          panel(x + .53, .25, .06, foot, shoulder, shade);
          if (!light) block(x + .48, .055, .21, .18, foot, shoulder, silver);
        }
        // Narrow mullions expose a dark, recessed belfry below the cap.
        block(x, .155, -.04, .22, shoulder, eave, steel);
        if(!light && j<count) panel(x+.24,.044,-.06,shoulder,eave,silver);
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
    const { block, panel, length, xy } = face;
    const step = (high - low) / rows;
    for (let i = 0; i < 14; i++) {
      const n = -3078 + i * 5.97;
      const x = ((n - a[1]) / (b[1] - a[1]) - .5) * length;
      block(x, 2.54, .33, .4, low, high, ivory);
      panel(x - 1.13, .16, .35, low, high, red);
      panel(x + 1.14, .10, .35, low, high, bright);
      for (let j = 0; j < rows; j++) {
        // Guide p. 21 shows five stepped forks and a separate left
        // stripe. Carry the same motif across the setback in both tiers.
        const at = h => low + (j + h) * step;
        const stroke = (dx, width, foot, head) =>
          panel(x + dx, width, .37, at(foot), at(head), red);
        for (const dx of [-.52, .18]) {
          if (light) {
            stroke(dx, .18, .06, .95);
            continue;
          }
          const left = x + dx - .09, right = left + .18;
          const a = xy(left, .485), b = xy(right, .485);
          const c = xy(right, .33), d = xy(left, .33);
          const bottom = at(.06), top = at(.95);
          // The wall closes the back. Use darker returns so both
          // uprights remain legible in direct light.
          upright(a, b, bottom, top, red);
          upright(d, a, bottom, top, oxblood);
          upright(b, c, bottom, top, oxblood);
          for (const p of [a, b, c, a, c, d]) vertex(p, top, red);
          for (const p of [a, d, c, a, c, b]) vertex(p, bottom, oxblood);
        }
        stroke(-.17, .52, .06, .16);
        stroke(.47, .4, .49, .58);
        stroke(.75, .16, .49, .81);
        if (!light) stroke(-.83, .11, .06, .95);
        stroke(-.16, .13, .33, .64);
        stroke(-.3275, .205, .33, .42);
      }
    }
  }

  // A recessed ribbon of dark glass under a thin, projecting lintel.
  function entrance(face, x, width, base, accent, court) {
    const { panel, canopy, block } = face;
    // The metal-framed glass stays back in the shadow of the lintel.
    if (court) {
      for (const side of [-1, 1])
        block(x + side * (width / 2 + .17), .24, .64, .67, base, base + 3.04, ivory);
      if (!light) {
        block(x, width, .42, .44, base - .06, base + .07, stone);
        block(x, width, .37, .26, base + 2.24, base + 2.36, steel);
      }
    }
    panel(x, width + .4, .153, base - .12, base + 3.05, dark);
    panel(x, width, .173, base + .24, base + 2.89, glass);
    if (!court || light) panel(x, width, .20, base + 2.24, base + 2.36, steel);
    canopy(x, width + 1, .91, base + 3.04, .26, ivory);
    panel(x, width + .94, .924, base + 3.08, base + 3.19, accent);
    const leaves = Math.max(2, Math.round(width / 1.28));
    for (let k = 0; k <= leaves; k++) {
      const post = x + (k / leaves - .5) * width;
      // Under the long hoods on p. 21, separate the paired leaves
      // from the transom with projecting intermediate frames.
      if (court && !light && k % 2 === 0)
        block(post, .115, .33, .21, base, base + 3.04, silver);
      else panel(post, .098, .22, base - .08, base + 2.97, silver);
      if (!light && k !== leaves) {
        const middle = post + width / leaves / 2;
        panel(middle,width/leaves-.12,.18,base+.25,base+.59,dark);
        panel(middle,width/leaves-.12,.183,base+1.76,base+2.23,0x516c7b);
        panel(middle, width / leaves - .12, .204, base + 2.39, base + 2.87, sky);
        panel(middle, width / leaves - .12, .21, base + .97, base + 1.06, steel);
        const handle = post + (court && k % 2 === 0 ? width / leaves - .18 : .18);
        panel(handle, .061, court ? .26 : .22, base + .76, base + 1.38, silver);
      }
    }
  }

  // Guide pp. 197–198 and UIC 44–45. The display faced the inner
  // terrace. The view across the court (guide p. 31) shows its pale back.
  // Heights and widths follow the 603 × 750 front photograph, scaled to
  // fit the existing rostrum. Keep the passage below the board open.
  function arcturus(pts, floor) {
    const e = (pts[1][0] + pts[5][0]) / 2, n = (pts[1][1] + pts[5][1]) / 2;
    const front = facade([e, n + 1], [e, n - 1]);
    const back = facade([e, n - 1], [e, n + 1]);
    const s = .019, at = row => floor + (700 - row) * s;
    const ink = 0x263444;
    const box = (x, w, y, foot, depth, tint) =>
      front.block((x - 306) * s, w * s, depth / 2, depth, at(foot), at(y), tint);
    const paint = (x, w, y, foot, tint, d = .177) =>
      front.panel((x - 306) * s, w * s, d, at(foot), at(y), tint);

    // Paired plinths, outboard posts and three short ties to each jamb.
    for (const side of [-1, 1]) {
      const post = 306 + side * 129;
      box(306 + side * 111, 101, 581, 702, 1.38, cream);
      box(post, 14, 80, 581, .31, ivory);
      box(post, 27, 76, 83, .4, stone);
      box(306 + side * 80, 19, 515, 582, .39, ivory);
      box(306 + side * 93, 13, 46, 519, .44, bright);
      for (const y of [128, 315, 504]) box(306 + side * 111, 25, y, y + 34, .19, stone);
    }
    box(306, 201, 45, 58, .5, cream);
    box(306, 175, 506, 519, .43, ivory);
    front.panel(0, 175 * s, .16, at(507), at(57), ink);
    back.panel(0, 175 * s, .16, at(507), at(57), ivory);
    // The bottom edge over the gap can be seen from the court lawn.
    const half = 87.5 * s;
    for (const [x,d] of [[-half,-1],[half,-1],[half,1],[-half,-1],[half,1],[-half,1]])
      vertex(front.xy(x,d*.215), at(519), stone);
    for (const side of [-1, 1]) back.panel(side * 89 * s, 3 * s, .229, at(518), at(49), shade);

    // Four pairs of unlit signal windows and the central instrument.
    for (let i = 0; i < 4; i++) {
      const x = 242 + i * 42.5;
      paint(x, 12, 163, 175, shade);
      paint(x, 17, 228, 245, steel);
      paint(x, 41, 194, 210, cream);
    }
    paint(306, 34, 98, 145, steel);
    paint(306, 68, 265, 299, shade);
    paint(306, 40, 268, 296, ink, .195);
    if (light) return;

    // The landing rises between the plinths. It is on the closed roof,
    // separate from the walkable north stair.
    for (let i = 0; i < 8; i++)
      front.block(0, 2.31 - i * .07, 2.18 - i * .24, .26, floor + i * .12, floor + (i + 1) * .12, stone);
    front.block(0, 1.86, .29, 1.02, floor, floor + .96, stone);

    // A schematic eastern US map under the four observatory indicators.
    // Keep the names on the main strip. The tiny duplicate labels and
    // the wiring on the actual map are below the scale of this model.
    function diagram(points, d, tint) {
      const outline = points.map(([x, y]) => new THREE.Vector2(x, -y));
      for (const triangle of THREE.ShapeUtils.triangulateShape(outline, [])) {
        for (const i of triangle) {
          const [x, y] = points[i];
          vertex(front.xy((x - 306) * s, d), at(y), tint);
        }
      }
    }
    const outline = [[221,306],[248,305],[285,327],[306,351],[345,323],[375,292],
      [384,301],[372,322],[380,334],[361,353],[348,386],[351,407],[332,431],
      [318,441],[329,499],[318,505],[291,471],[267,469],[254,482],[221,483]];
    diagram(outline, .179, cream);
    diagram(outline.map(([x,y]) => [306 + (x-306)*.975, 400+(y-400)*.985]), .189, shade);
    diagram([[222,319],[252,299],[267,322],[291,327],[278,342],[276,332],
      [260,330],[261,365],[252,358],[249,321]], .197, ivory);
    diagram([[288,363],[303,348],[321,346],[305,358]], .197, ivory);
    for (const [x,y] of [[244,355],[247,393],[323,361],[367,336]])
      paint(x, 5, y-2.5, y+2.5, ink, .207);

    // Painted lettering faces west. The two circular marks and instrument
    // housings are simplified. No assumption about the July lighting cue.
    const word = signWriter(floor, {vertex, light:true});
    const glyphs = {
      3:[[[.04,.94],[.84,.94],[.39,.55],[.7,.5],[.85,.35],[.82,.17],[.64,.05],[.25,.05],[.07,.15]]],
      9:[[[.81,.52],[.59,.39],[.24,.39],[.08,.55],[.08,.8],[.25,.95],[.63,.95],[.81,.8],[.81,.43],[.69,.19],[.43,.04]]]
    };
    const label = (str, y, h, width, gap) => word(front, str, -width * s / 2,
      (700 - y) * s, h * s, bright, {width:width*s, gap:gap*s, depth:.21, glyphs});
    paint(306, 124, 70, 94, steel);
    paint(306, 121, 72, 92, ink, .193);
    label('WESTERN UNION', 88, 12, 113, 1.5);
    label('THE LIGHT OF', 418, 10, 142, 4.2);
    label('ARCTURUS', 441, 13, 139, 4.1);
    label('1893', 465, 13, 68, 6);
    for (const [i, str] of ['YERKES', 'URBANA', 'ALLEGHENY', 'HARVARD'].entries())
      word(front, str, (242 + 42.5 * i - 324.5) * s, 494 * s, .165, ink,
        {width:37 * s, gap:.014, depth:.2});
    for (const x of [255, 356]) {
      const ring = (a, r) => front.xy((x - 306 + Math.cos(a) * r) * s, .19);
      const h = (a, r) => at(122 - Math.sin(a) * r);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, b = (i + 1) * Math.PI / 8;
        for (const [angle, r] of [[a,20],[b,20],[b,17],[a,20],[b,17],[a,17]])
          vertex(ring(angle, r), h(angle, r), silver);
      }
    }
  }

  const stepHeight = spec.footprints.find(p => p.id === 'west').height_m;
  const apronTop = spec.footprints.find(p => p.id === 'terrace_base')?.height_m ?? 7.315;

  // T-4445: the west apron and ramps, a plain stone mass in the Sanborn trace, dressed on their
  // drive side with the circular terrace's own motif (sky reveals under an ivory parapet with a
  // dark coping, a shade plinth) and pale pilasters under the relief bays of the hall above.
  function apron(part, base, top) {
    const { pts } = part;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + 1) % pts.length], b = pts[i];
      const face = facade(a, b);
      const { length, block, panel, xy } = face;
      // Only the faces that look out west over the drive; the rest stand inside the hall's masses.
      const out = xy(0, 1), mid = xy(0, 0);
      if (length < 6 || out[0] - mid[0] > -.6) continue;
      for (const rise of [.6, 1.6, 2.6]) panel(0, length, .03, top - rise, top - rise + .18, sky);
      block(0, length + .025, 0, .27, top, top + .86, ivory);
      block(0, length + .044, .04, .35, top + .86, top + .955, dark);
      panel(0, length, .033, base, base + .23, shade);
      for (let k = 0; k < 14; k++) {
        const n = -3078 + k * 5.97, x = ((n - a[1]) / (b[1] - a[1]) - .5) * length;
        if (Math.abs(x) > length / 2 - .6) continue;
        panel(x, .62, .05, base + .23, top - 2.95, ivory);
      }
    }
  }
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
      // The Annex shares a wall with the north wing, the return blocks
      // meet the Great Hall and the rostrum occupies the middle court bay.
      // Keep the structural prisms. No door furniture on their hidden faces.
      if ((id === 'north_block' && i >= 2) ||
          (id === 'south_block' && i === 2) ||
          (id === 'annex' && i === 3) ||
          (id === 'court' && i === 1) ||
          (id === 'rostrum' && i === 6)) continue;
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
        // T-4445: the west (drive) face, which no picture on file shows, carries the court
        // face's own forked relief (guide p. 21) over the apron, its bays on the same northings.
        if (i === 2) {
          const upper = id === 'great_hall';
          flutedWall(face, a, b, base + (upper ? stepHeight : apronTop + .3), top - 1.2, upper ? 1 : 2);
        }
        continue;
      }
      const count = Math.max(1, Math.floor(length / 17));
      const spacing = length / count;
      for (let j = 0; j < count; j++) {
        const x = (j + .5 - count / 2) * spacing;
        if ((id === 'north' && (i === 0 || i === 4 && face.xy(x, 0)[0] > 2016)) ||
            (id === 'north_return' && i === 5 && j < count - 1) ||
            (id === 'north_block' && i === 1) ||
            (id === 'south_block' && i === 0)) continue;
        const court = id === 'court';
        entrance(face, x, Math.min(spacing - 1.4, court ? 12.4 : 6.4), base, accent, court);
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
    const { block, panel, xy } = facade([tip[0] - Math.sin(angle), tip[1] + Math.cos(angle)],
      [tip[0] + Math.sin(angle), tip[1] - Math.cos(angle)]);
    // The shoulders fall behind the narrow vertical faces. UIC 50 and
    // 1133 show two blades across each reveal, above a deep dark recess.
    const half = .955, back = 5.94, head = deck + 52 * .3048;
    const crest = d => top - 1.46 * (d / back) ** 1.56;
    const count = light ? 2 : 5;
    for (let i = 0; i < count; i++) {
      const near = back * i / count, far = back * (i + 1) / count;
      const a = [xy(-half, -near), crest(near)], b = [xy(half, -near), crest(near)];
      const c = [xy(half, -far), crest(far)], d = [xy(-half, -far), crest(far)];
      for (const p of [a,b,c,a,c,d]) vertex(...p, ivory);
      for (const [l,r] of [[d,a],[b,c]]) {
        vertex(l[0], deck, bright); vertex(r[0], deck, bright); vertex(...r, bright);
        vertex(l[0], deck, bright); vertex(...r, bright); vertex(...l, bright);
      }
    }
    panel(0, 2 * half, 0, deck, top, bright);
    facade(xy(half, -back), xy(-half, -back)).panel(0, 2 * half, 0, deck, crest(back), bright);
    for (const sign of [-1, 1]) {
      panel(sign * .52, .21, .036, deck + .1, top, dark);
      if (!light) block(sign * .37, .094, .115, .127, deck, top, ivory);
    }
    const upper = head - 1.28, lower = head - 2.53;
    for (const y of [upper, lower]) {
      block(0, 3.00, -.52, 3.12, y, y + .12, shade);
      if (!light) block(0, 3.04, -.52, 3.12, y + .12, y + .18, silver);
    }
    if (!light) {
      // NBY 416377 suggests a narrow vertical at the ends of the bars.
      for (const sign of [-1, 1]) block(sign * 1.43, .085, -.53, .08, lower + .18, upper, dark);
    }
    if (segment === 29) return;
    const bay = facade(radial(angle + Math.PI / 16, 2.8), radial(angle, 2.8));
    const w = bay.length, lintel = deck + 2.84;
    // UIC 50 and 1133 show sky through the slender roof rail. Stop the
    // blue panel at the sill. Keep the openings clear from both sides.
    const sill = head - .67;
    bay.block(0, w + .06, 0, 2.67, deck, sill, 0x1f4270);
    bay.block(0, w, .056, .18, head - .09, head, dark);
    const reverse = facade(bay.xy(w / 2, -.055), bay.xy(-w / 2, -.055));
    for (let i = -5; i <= 5; i++) {
      const at = i * .43;
      bay.panel(at, .076, .021, sill, head - .09, steel);
      reverse.panel(-at, .076, 0, sill, head - .09, steel);
    }
    // Keep jambs inside the clear width between fins. At the ends of
    // the chord they would be buried behind the splayed shoulders.
    const jamb = w / 2 - 1.055;
    for (const side of [-1, 1]) {
      if (light) bay.panel(side * jamb, .19, .1, deck, sill, 0x162f51);
      else {
        bay.block(side * jamb, .19, .51, .55, deck, sill, 0x162f51);
        bay.panel(side * jamb, .055, .52, deck, sill, blue);
      }
    }
    bay.panel(0, w, .027, deck, lintel, glass);
    bay.panel(0, w, .046, deck + 2.17, deck + 2.27, silver);
    for (let j = -2; j <= 2; j++) {
      bay.panel(j, .068, .054, deck, lintel, silver);
      if (!light && j < 2) {
        bay.panel(j+.5,.92,.048,deck+.18,deck+.62,dark);
        bay.panel(j+.5,.92,.052,deck+1.53,deck+2.16,0x516c7b);
        bay.panel(j + .5, .92, .057, deck + .91, deck + .98, steel);
        bay.panel(j + .5, .92, .055, deck + 2.3, lintel - .043, sky);
      }
    }
    // View Book, scan 19. The projecting red balcony runs through all
    // eleven door bays. The narrow slots reveal the blue wall behind.
    const apron = deck + 4.04, rail = deck + 4.57;
    const left = bay.xy(-w / 2, .92), right = bay.xy(w / 2, .92);
    const rear = bay.xy(w / 2, 0), backLeft = bay.xy(-w / 2, 0);
    upright(left, right, lintel, apron, red);
    for (const p of [left, backLeft, rear, left, rear, right]) vertex(p, lintel, shade);
    for (const p of [left, right, rear, left, rear, backLeft]) vertex(p, apron, oxblood);
    bay.panel(0, w, .92, rail - .1, rail, red);
    // Six short slots are legible in the right-hand bay of the color plate.
    // Repeat the spacing through the partly obscured sections.
    const pitch = jamb / 3, opening = .29;
    for (let k = -3; k <= 3; k++) {
      const mid = k * pitch, half = (pitch - opening) / 2;
      bay.panel(mid, half * 2, .92, apron, rail - .1, red);
      if (light) continue;
      if (k > -3) upright(bay.xy(mid - half, .84), bay.xy(mid - half, .92), apron, rail - .1, oxblood);
      if (k < 3) upright(bay.xy(mid + half, .92), bay.xy(mid + half, .84), apron, rail - .1, oxblood);
    }
    if (!light) {
      bay.panel(0, w, .94, lintel, lintel + .09, oxblood);
      bay.panel(0, w, .94, rail - .045, rail, 0xda6543);
      for (let j = -1; j <= 1; j++) bay.panel(j * 1.42, .032, .05, deck + 4.6, head - .67, blue);
      for (let y = deck + 6.73; y < head - .67; y += 2.21) bay.panel(0, w, .044, y, y + .031, dark);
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
    block(0, 7.23, -3.04, 8.75, deck, crown - 2.55, cream);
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
    if (!light) {
      // Turn the stepped joints onto the exposed side. The front
      // face and the shoulder have the same inner edge.
      const edge = x - sign * 3.615;
      const near = [edge, y], far = [edge, y - 11.79];
      const wall = sign < 0 ? facade(far, near) : facade(near, far);
      const at = run => sign * (run - wall.length / 2);
      for (const row of [0, 4, 8, 12]) {
        const head = front - row;
        wall.panel(at(1.5), 3, .018, head - 2.07, head - 2, stone);
        wall.panel(at(3), .07, .023, head - 3, head - 2, stone);
        wall.panel(at(5.4), 4.8, .018, head - 3.07, head - 3, stone);
        wall.panel(at(7.8), .07, .023, head - 4, head - 3, stone);
        wall.panel(at(5.895), 11.79, .018, head - 4.07, head - 4, stone);
      }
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
    if (!light) {
      block(sign * 2.58, 2.23, .62, .08, deck + 4.32, deck + 4.41, red);
      for (let j = -3; j <= 3; j++)
        panel(sign * 2.58 + j * .35, .095, .62, deck + 3.99, deck + 4.32, red);
    }
    panel(0, 3.95, .07, deck, deck + 2.91, glass);
    if(!light) {
      for(const side of [-1,1]) block(side*2.035,.12,.56,.6,deck,deck+2.91,ivory);
      panel(0,3.95,.082,deck+2.23,deck+2.82,sky);
      block(0,3.96,.155,.16,deck+2.16,deck+2.23,silver);
    }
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
      // Adjacent courses and the two continuous flank walls enclose
      // the stair sides. Only the tread and the exposed rise face out.
      for (const pt of [p,q,v,p,v,u]) vertex(pt, riser, ivory);
      const prev = rise + (deck - rise) * j / steps;
      for (const [pt,h] of [[p,prev],[q,prev],[q,riser],[p,prev],[q,riser],[p,riser]])
        vertex(pt,h,stone);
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

  // UIC 1131 and NBY 416377 show window groups, then two, six and
  // two doors. Read the four chords in order from the outside in.
  // The far side hidden in the postcard repeats the same arrangement.
  function lowerEntrance({ length, panel, block, canopy }, deck, index, direction) {
    const foot = deck - spec.terrace_height_m;
    const timber = 0x64442a, trim = 0x453a31;
    const pier = .52, left = -length / 2, right = -left;
    canopy(0, length, .43, foot + 2.89, .19, ivory);
    panel(0, length, .46, foot + 2.87, foot + 2.93, dark);
    function post(x) {
      block(direction * x, pier, .31, .34, foot, foot + 2.89, cream);
      if (!light) panel(direction * x, pier - .11, .322, foot + .06, foot + 2.82, ivory);
    }
    function windows(a, b, upper, lower) {
      const x = direction * (a + b) / 2, span = b - a;
      panel(x, span, .064, foot, foot + 2.88, dark);
      function panes(n, low, high, tint) {
        const pitch = span / n;
        for (let i = 0; i < n; i++) {
          const mid = direction * (a + (i + .5) * pitch);
          panel(mid, pitch - .108, .085, foot + low, foot + high, tint);
          if (!light && i > 0) block(direction * (a + i * pitch), .082, .132, .084,
            foot + low, foot + high, dark);
        }
      }
      panes(lower, .19, 1.42, glass);
      panes(upper, 1.53, 2.71, sky);
      if (!light) {
        block(x, span, .15, .095, foot + 1.42, foot + 1.53, dark);
        block(x, span, .18, .14, foot + .065, foot + .19, stone);
      }
    }
    if (index === 1) {
      post(left + pier / 2);
      post(0);
      windows(left + pier, -pier / 2, 2, 2);
      windows(pier / 2, right, 2, 4);
      return;
    }
    if (index === 2) {
      post(left + pier / 2);
      post(right - pier / 2);
      windows(left + pier, right - pier, 3, 4);
      return;
    }
    // The central six leaves cross the bend. Offset the second group
    // by one leaf so the two handles still meet there as a pair.
    function doors(a, b, count, parity = 0) {
      const pitch = (b - a) / count, pane = pitch - .31;
      // In the near view the continuous sill and push rails project
      // beyond the glass. Keep the threshold inside the pier line.
      const center = direction * (a + b) / 2;
      panel(center, b - a, .064, foot, foot + 2.88, timber);
      block(center, b - a, .24, .25, foot - .025, foot + .06, stone);
      if (!light) block(center, b - a, .154, .12, foot + 2.61, foot + 2.68, trim);
      for (let i = 0; i < count; i++) {
        const x = direction * (a + (i + .5) * pitch);
        panel(x, pane, .085, foot + .52, foot + 1.16, glass);
        panel(x, pane, .085, foot + 1.41, foot + 2.56, glass);
        block(x, pitch - .04, .149, .095, foot + 1.22, foot + 1.32, silver);
        if (!light) {
          panel(x,pane,.097,foot+2.14,foot+2.56,0x6b8591);
          panel(x,pane,.098,foot+.52,foot+.77,dark);
          panel(x, pitch - .065, .09, foot + .025, foot + .16, trim);
          panel(x, pitch - .03, .087, foot + 2.66, foot + 2.81, shade);
          const side = (i + parity) % 2 ? -1 : 1;
          block(x + direction * side * (pitch - .21) / 2,
            .049, .19, .13, foot + .98, foot + 1.54, silver);
          for (const sign of [-1, 1]) panel(x + sign * (pane / 2 + .023),
            .046, .116, foot + .46, foot + 2.61, trim);
        }
      }
    }
    const split = length * (index === 3 ? -.095 : .065);
    post(split);
    if (index === 3) {
      doors(left, split - pier / 2, 2);
      doors(split + pier / 2, right, 3);
    } else {
      post(right - pier / 2);
      doors(left, split - pier / 2, 3, 1);
      doors(split + pier / 2, right - pier, 2);
    }
  }

  function terrace(part, base, top) {
    const [a, b, c, d] = part.pts;
    const segment = Number(part.id.slice(5));
    const deck = base + spec.terrace_height_m;
    if (segment >= 6 && segment <= 9) {
      approach(part, segment, base, deck);
    } else prism(part.pts, base - 1, deck, ivory, stone);
    // The well is a closed 32-sided ring. Miter both edges at the
    // common radial seams, omitting buried box ends under each joint.
    const edge = (p, reach) => {
      const length = Math.hypot(p[0] - center[0], p[1] - center[1]);
      return p.map((v, i) => v + (v - center[i]) * reach / (length * Math.cos(Math.PI / 32)));
    };
    const sill = deck + 1.06, cap = deck + 1.19;
    const l = edge(c, -.04), r = edge(d, -.04), u = edge(d, .38), v = edge(c, .38);
    upright(c, d, deck, sill, ivory);
    upright(edge(d, .34), edge(c, .34), deck, sill, ivory);
    upright(l, r, sill, cap, dark);
    upright(u, v, sill, cap, dark);
    for (const p of [l, r, u, l, u, v]) vertex(p, cap, dark);
    if (segment >= 16) {
      if (segment >= 18 && segment <= 29) northBay(segment, deck, top);
      else if (segment === 16 || segment === 31) endTower(segment === 16 ? -1 : 1, deck, top);
    } else if (segment < 6 || segment > 9) {
      const face = facade(a, b);
      const { block, length, panel } = face;
      const index = Math.min(segment, 15 - segment);
      if (index >= 1 && index <= 4) lowerEntrance(face, deck, index, segment < 6 ? 1 : -1);
      for (const rise of [.6, 1.6, 2.6, 3.6]) {
        panel(0, length, .03, deck - rise, deck - rise + .18, sky);
      }
      // The solid parapet in UIC 1131 and NBY 416377 steps down to
      // the middle of the curve. The stair rails are separate above.
      const parapet = deck + [1.09, 1.09, .86, .86, .62, .62][index];
      block(0, length + .025, 0, .27, deck, parapet, ivory);
      block(0, length + .044, .04, .35, parapet, parapet + .095, dark);
      panel(0, length, .035, deck - .01, deck + .12, sky);
      panel(0, length, .033, base, base + .23, shade);
    }
  }

  // Printed pp. 123 and 198 put two runs of booths on the North Terrace,
  // above the annex. Page 201 shows a different passage at street level.
  // Keep both access grades on the mapped annex to clear the bank walk.
  function northTerrace(part, base) {
    const p = part.pts, [e, n] = p[6];
    const length = Math.hypot(p[0][0] - e, p[0][1] - n);
    const u = (p[0][0] - e) / length, v = (p[0][1] - n) / length;
    const at = (x, d) => [e + x*u + d*v, n + x*v - d*u];
    const depth = 4.3, ramp = 22, run = .36, mid = 1.8, count = 24;
    const finish = length - run*count - mid;
    const high = base + spec.terrace_height_m;
    const side = (x, z, x1, z1) => [at(x,z),at(x,z1),at(x1,z1),at(x1,z)];
    const rail = .23;
    const inside = [at(length,depth), ...p.slice(1,6), at(0,depth)];
    // Leave the through lane open at the ends. Keep the shop walls,
    // inner wing and full outside parapet solid on the same mapped part.
    const walls = [{a:p[6], b:p[0], half:rail}];
    inside.forEach((a,i) => walls.push({a, b:inside[(i+1)%inside.length], half:.15}));
    walk?.walls.set(part, walls);
    prism(inside, base - 1, high, ivory, stone);

    // Tops and walking heights use exactly the same edge stations.
    function slice(label, a, b, ha, hb) {
      const pts = side(a,0,b,depth);
      const interpolate = (x, y) => ha + (hb-ha) * ((x-e)*u + (y-n)*v - a)/(b-a);
      walk?.decks.push({id:spec.id + ':north-shops:' + label, kind:'shop-terrace',
        pts, y:hb, heightAt:ha===hb ? undefined : interpolate, noFall:true});
      if (ha === hb) {
        prism(pts, base - .6, ha, ivory, stone);
      } else {
        for (const i of [0,1,2,0,2,3]) vertex(pts[i], i<2 ? ha : hb, stone);
        for (const i of [0,3,2,0,2,1]) {
          vertex(pts[i>0&&i<3?3:0], [base-.6,base-.6,hb,ha][i], ivory);
        }
      }
    }
    slice('incline', 0, ramp, base, high);
    slice('walk', ramp, finish, high, high);
    const half = count/2, drop = spec.terrace_height_m/count;
    for (let i=0; i<count; i++) {
      const a = finish + i*run + (i>=half ? mid : 0);
      const y = high - (i+1)*drop;
      slice(i, a, a+run, y, y);
      if (i+1===half) slice('landing', a+run, a+run+mid, y, y);
      if (!light) prism(side(a+run-.053,.15,a+run,depth-.15), y-.025, y+.004, steel);
    }
    // Sloped copings continue above both stair flights.
    function coping(a, b, y, end, d, h, thick, width, tint) {
      const pts=side(a,d-width/2,b,d+width/2);
      const corner = i => vertex(pts[i%4], ((i%4)<2 ? y : end)+h+(i>=4 ? thick : 0), tint);
      for (const i of [4,5,6,4,6,7,0,3,2,0,2,1]) corner(i);
      for(let i=0; i<4; i++){
        const j=(i+1)%4;
        for(const k of [i,j,j+4,i,j+4,i+4])corner(k);
      }
    }
    const landing = finish+half*run, level = high - drop*half;
    for(const [a,b,y,end] of [[0,ramp,base,high],[ramp,finish,high,high],
       [finish,landing,high,level],[landing,landing+mid,level,level],[landing+mid,length,level,base]]){
      coping(a,b,y,end,.12,-.23,1.12,.22,ivory);
      coping(a,b,y,end,.12,.89,.08,.28,blue);
      coping(a,b,y,end,.12,.97,.067,.3,silver);
      if (a!==ramp) {
        coping(a,b,y,end,depth-.10,.92,.07,.075,steel);
        const spans=Math.ceil((b-a)/(light ? 3.4 : 2));
        for(let i=0; i<spans; i++){
          const x=a+i*(b-a)/spans, top=y+(end-y)*(x-a)/(b-a);
          prism(side(x,depth-.13,x+.052,depth-.07),top-.2,top+.92,steel);
        }
      }
    }
    // The two low returns close the inside of the ramp and the flight.
    for (const [a,b] of [[0,ramp],[finish,length]]) {
      const face = facade(at(b,depth),at(a,depth));
      face.block(0,b-a,.05,.12,high-.12,high+.87,ivory);
      face.block(0,b-a,.09,.23,high+.87,high+.98,steel);
      face.panel(0,b-a,.01,high-.44,high-.3,blue);
    }
    const deck = facade(at(finish,0),at(ramp,0));
    const span=finish-ramp;
    deck.panel(0,span,.024,high-.66,high-.34,blue);
    deck.panel(0,span,.028,base+.13,base+.37,stone);
    for(let i=0; i<3; i++) entrance(deck,(i-1)*span/3,6.35,base,blue);

    // The guide's two booth runs are separated by the head of an
    // internal stair. The public entrances to this exterior study are
    // the western incline and eastern flight. Bay divisions are inferred.
    const gap = 4.0, bay = (span-gap)/5;
    const join = ramp+2*bay;
    const entry = facade(at(join+gap,depth),at(join,depth));
    prism(side(join,depth+.03,join+gap,7.65),high-.04,high+3.2,cream,roof);
    entrance(entry,0,2.95,high,blue);
    const paint = signWriter(high,{light,vertex:(p,y,color) =>
      vertex(p,y,typeof color==='string' ? parseInt(color.slice(1),16) : color)});
    const trades = ['DRUGS','JEWELRY','SOUVENIRS','NOVELTIES','PIPES'];
    for (let i=0; i<trades.length; i++) {
      const a = ramp+bay*i+(i>=2 ? gap : 0), b=a+bay;
      const d=depth+.20;
      const face=facade(at(b,d),at(a,d));
      const trim = [blue,0x235957,red,blue,0x633c35][i];
      const lean = i%2 ? -1 : 1, door = (bay/2-1.22)*lean;
      const display = -lean, width = bay-2.64;
      prism(side(a,d,b,7.65),high-.04,high+3.62,cream,roof);
      // Painted returns, framed transoms and shelf behind the window line.
      face.panel(0,bay,.012,high+.14,high+2.69,dark);
      face.block(0,bay,.243,.29,high,high+.17,shade);
      face.panel(display,width,.03,high+.3,high+2.51,glass);
      face.panel(display,width,.04,high+1.89,high+2.42,sky);
      face.block(display,width,.29,.31,high+.14,high+.55,trim);
      face.block(display,width,.32,.32,high+.55,high+.617,ivory);
      face.panel(door,1.43,.034,high+.24,high+2.58,steel);
      for(const x of [door-.323,door+.323]) {
        face.panel(x,.578,.059,high+.34,high+2.26,glass);
        face.panel(x,.578,.073,high+.34,high+.75,trim);
        if (!light) face.block(x+(door-x)*.68,.041,.135,.08,high+.89,high+1.28,silver);
      }
      for (const x of [-bay/2+.14,lean*(bay/2-2.2),bay/2-.14]) {
        face.block(x,.284,.38,.4,high+.16,high+2.78,ivory);
        face.panel(x,.086,.39,high+.16,high+2.78,trim);
      }
      for (let j=-2; j<=2; j++) {
        face.block(display+width*j/4,.058,.295,.065,high+.619,high+2.61,silver);
      }
      face.block(display,width,.301,.078,high+1.88,high+1.936,silver);
      face.canopy(0,bay,.98,high+2.66,.14,ivory);
      face.block(0,bay,.841,.86,high+2.795,high+3.56,trim);
      face.block(0,bay,.93,.96,high+3.54,high+3.68,bright);
      const label=trades[i], advance=label.length*.46;
      const sign = {xy:(x,offset) => face.xy(x,.840+offset)};
      paint(sign,label,-advance/2,2.957,.443,ivory,{width:advance,gap:.112,depth:.036});
      if (!light) {
        // Stock behind the mullions, in separate groups in each window.
        for(let k=0; k<4; k++) {
          const x=display+width*((k+.5)/4-.5);
          if (i===0) {
            for (let l=-1; l<=1; l++){
              const mid=x+l*.25,h=l ? .88 : 1.03;
              face.block(mid,.154,.213,.122,high+.616,high+h,l ? 0x436f56 : 0x85512f);
              face.block(mid,.091,.188,.073,high+h,high+h+.076,cream);
              face.panel(mid,.117,.219,high+.67,high+.803,cream);
            }
          } else if (i===1) {
            face.block(x,.67,.214,.14,high+.615,high+.824,dark);
            face.panel(x,.57,.22,high+.718,high+.786,0xe6b94b);
          } else if (i===2) {
            // A stack of postcard folders and an upright display copy.
            face.block(x,.76,.215,.16,high+.617,high+.733,cream);
            face.block(x,.58,.151,.06,high+.733,high+1.15,ivory);
            face.panel(x,.52,.155,high+.81,high+1.116,sky);
            face.panel(x,.52,.158,high+.81,high+.86,blue);
            for (let j=0; j<4; j++) {
              const tower=(j+1)%4;
              face.panel(x+(j-1.5)*.109,.085,.161,high+.86,high+.94+tower*.044,
                tower===3 ? trim : bright);
            }
          } else if (i===4) {
            face.block(x,.86,.2,.13,high+.617,high+.765,dark);
            for (const dx of [-.23,.13]) {
              face.block(x+dx,.117,.218,.116,high+.766,high+.93,0x8e5336);
              face.block(x+dx+.136,.222,.177,.044,high+.779,high+.81,0x292822);
            }
          } else {
            for (let l=0;l<3;l++){
              const h=high+.618+.107*l;
              face.block(x,.78-l*.13,.245,.17,h,h+.103,[trim,stone,cream][(l+k)%3]);
            }
          }
        }
      }
    }
  }

  for (const part of spec.footprints) {
    if (part.id === 'annex') continue;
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
      else apron(part, base, top);
      // Main-floor doors at the guide's south viaduct (p. 30). Match
      // the approach deck of General Exhibits, not the apron roof.
      if (id === 'south_ramp') entrance(facade(pts[3],pts[2]),0,4.4,base+3.91,sky,true);
      if (id === 'rostrum') arcturus(pts, top);
    }
  }
  function assemble(name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
      new Float32Array(positions.length / 3).fill(1), 1));
    geometry.computeVertexNormals();
    smoothRuns(geometry,[[0,geometry.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
    applyFairFinish(geometry, material, spec.id);
    confidence?.patch(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const meshes = [assemble('context:fair:hall-of-science-1933')];
  const annex = spec.footprints.find(p => p.id==='annex');
  if (annex) {
    positions.length = colors.length = 0;
    // The inland end holds the approach grade. The lowest survey point
    // belongs to the corner where the bank descends to the water.
    northTerrace(annex, ground(...annex.pts[6]));
    meshes.push(assemble('context:fair:north-terrace-1933'));
  }
  return meshes;
}
