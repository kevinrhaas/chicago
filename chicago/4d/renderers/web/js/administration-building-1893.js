// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn, Official Guide, pp. 43–45, supplies the dimensions. Official Views
// plates 23 and 25 show the arched sashes, rounded corner bays and panelled dome.
// Repeat those exterior motifs on the unseen sides. The depth of the staff mouldings is inferred.
import * as THREE from 'three';
import { telegraphOffice } from './telegraph-office-1893.js';
import { skin, limb } from './peristyle-figures-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const quarter = Math.PI / 2;
const plaster = 0xf3e9d6, trim = 0xfff8e9, cornice = 0xd5c6ac;
const shade = 0xad9a82, glazing = 0x454446, recess = 0x232224;
const gilt = 0xd9a147, highlight = 0xffde91, bronze = 0x876036;

/**
 * T-4416: where the dome's lamps ran, in the building's own frame (x, y up from the ground, z), as
 * polylines: down each of the eight corner ribs from the neck to the drum, and round the drum's
 * cornice, the rail and the corona ("lights along the cornices, down the dome ribs, and around the
 * corona", Hartford Courant 1893; fair-lighting-1893.js). The same dimensions and profile as the dome
 * drawn below, each line set a little proud of the gilt so a lamp is not buried in it.
 */
export function administrationLampLines(spec) {
  const d = spec.dimensions_m;
  const terrace = d.lower_stage + d.upper_stage, spring = terrace + d.drum_height, crown = d.total_height;
  const cs = Math.cos(quarter / 4);
  const radius = d.dome_diameter / (2 * cs);
  const bottom = spring + 3.63, rise = crown - 2.02 - bottom;
  const profile = [[0, 1], [.16, .974], [.36, .906], [.55, .809], [.69, .712], [.756, .656], [.798, .612], [.89, .48], [.958, .372], [1, .3]];
  const corner = (k) => Math.PI / 8 + k * Math.PI / 4;
  const at = (a, r, y) => [r * Math.sin(a), y, r * Math.cos(a)];
  const ring = (r, y) => Array.from({ length: 9 }, (_, k) => at(corner(k), r, y));
  const lines = [];
  for (let k = 0; k < 8; k++) lines.push(profile.map(([t, r]) => at(corner(k), r * radius + .5, bottom + t * rise)));
  lines.push(ring(radius + .32 + .54 + .25, spring + .2));        // the drum's cornice
  lines.push(ring(.656 * radius + .5, bottom + .756 * rise));       // the rail
  lines.push(ring(radius * .3 + .62, crown - 1.45));                // the corona at the neck
  return lines;
}

export function createAdministrationBuilding(spec, ground, confidence, detail, walk) {
  const groundLevel = Math.min(...spec.footprints[0].pts.map(([e, n]) => ground(e, n)));
  const light = detail === 'light';
  const dimensions = spec.dimensions_m;
  const half = spec.span_m / 2;
  const wing = dimensions.pavilion;
  const core = dimensions.rotunda / 2;
  const parapet = dimensions.lower_stage;
  const terrace = parapet + dimensions.upper_stage;
  const spring = terrace + dimensions.drum_height;
  const crown = dimensions.total_height;

  // Index planar faces together. Single-sided relief strips replace solid
  // boxes wherever a wall conceals the back. The entire building draws once.
  const vertices = [], colors = [], indices = [], palette = new Map();
  const cloth = [];
  let s = 0, c = 1;
  function turn(angle) {
    s = Math.sin(angle);
    c = Math.cos(angle);
  }
  function pointIndex(color, [x, y, z]) {
    if (!palette.has(color)) palette.set(color, new THREE.Color(color).toArray().map(channel => Math.round(255 * channel)));
    vertices.push(x*c + z*s, y, z*c - x*s);
    colors.push(...palette.get(color));
    return vertices.length / 3 - 1;
  }
  function facet(color, ...points) {
    const start = vertices.length / 3;
    for (const p of points) pointIndex(color, p);
    for (let i = 2; i < points.length; i++) indices.push(start, start + i - 1, start + i);
  }
  function panel(x, y, z, w, h, color) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2;
    facet(color, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }
  function block(x, y, z, w, h, d, color, engaged = false) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2, f = z + d/2, a = z - d/2;
    panel(x, y, f, w, h, color);
    if (!engaged) facet(color, [r, b, a], [l, b, a], [l, t, a], [r, t, a]);
    facet(color, [l, b, a], [l, b, f], [l, t, f], [l, t, a]);
    facet(color, [r, b, f], [r, b, a], [r, t, a], [r, t, f]);
    facet(color, [l, t, f], [r, t, f], [r, t, a], [l, t, a]);
    facet(color, [l, b, a], [r, b, a], [r, b, f], [l, b, f]);
  }
  // Low open-ended turned profiles abut the adjoining courses.
  function course(x, z, y, r, top, r2, color, n = 8, cap = false, engaged = false) {
    const pt = (i, h, a) => [x + a*Math.sin((i - .5)*4*quarter/n), h, z + a*Math.cos((i - .5)*4*quarter/n)];
    for (let i = 0; i < n; i++) {
      if (engaged && i > n/4 && i < n*3/4) continue;
      const u = pt(i, top, r2), v = pt(i + 1, top, r2);
      facet(color, pt(i, y, r), pt(i + 1, y, r), v, u);
      if (cap) facet(color, [x, top, z], u, v);
    }
  }
  // Plate 23. Trace the clearer right spandrel across the arch, with the
  // extremities running back into the wall. Each casting bulges along a
  // curved centreline. The height of the relief is an estimate.
  function statuary(k) {
    let wall = core - .006;
    function mould(x, y, u, v, radius, depth, bow, color, steps = 3) {
      const length = Math.hypot(u - x, v - y);
      const nx = (v - y)/length, ny = (x - u)/length;
      const at = (t, r, i) => {
        const a = i*Math.PI/steps;
        const offset = 4*t*(1 - t)*bow + radius*r*Math.cos(a);
        return pointIndex(color, [k*(x + (u - x)*t + offset*nx), y + (v - y)*t + offset*ny,
          wall + r*depth*Math.sin(a)]);
      };
      const bottom = at(0, 0, 0), top = at(1, 0, 0);
      // Share each profile across adjacent strips. The normals follow
      // the curve continuously and stop at the edge of each feather.
      const profile = i => [at(.22, .78, i), at(.5, 1, i), at(.79, .66, i)];
      let left = profile(0);
      for (let i = 0; i < steps; i++) {
        const right = profile(i + 1);
        const [a, b, c] = k > 0 ? left : right;
        const [d, e, f] = k > 0 ? right : left;
        indices.push(bottom, a, d, d, a, b, d, b, e, e, b, c, e, c, f, f, c, top);
        // Preserve the sharp ridge on the narrower arms and hands.
        left = steps === 2 && i === 0 ? profile(1) : right;
      }
    }
    // Fan of feathers behind the shoulder, the outstretched arm,
    // and folds of the robe following the outer curve of the arch.
    for (let i = 0; i < 4; i++) {
      mould(5.7 + i*.24, 16.92 - i*.25, 9.36 - i*.17, 13.49 - i*.64,
        .238, .294, -1.02 + i*.14, i%2 ? cornice : plaster);
    }
    mould(6.44, 14.98, 8.93, 9.54, .42, .43, -.44, cornice);
    mould(6.22, 14.77, 8.52, 10.18, .286, .55, -.37, trim);
    mould(6.52, 15.02, 9.04, 11.31, .33, .62, -.43, plaster);
    mould(6.91, 14.68, 8.84, 12.18, .31, .65, -.29, trim);
    mould(6.09, 16.02, 7.17, 13.61, .612, .83, .18, plaster, 4);
    mould(6.41, 14.83, 8.12, 13, .53, .847, .14, plaster, 4);
    mould(6.47, 15.42, 4.61, 15.82, .236, .68, .1, plaster);
    mould(5.35, 15.64, 3.44, 16.28, .179, .51, .048, trim);
    mould(3.93, 16.14, 3.08, 16.24, .15, .37, -.032, plaster, 2);
    mould(6.01, 15.81, 7.93, 14.56, .251, .79, -.18, trim);
    mould(7.27, 15.26, 8.54, 13.01, .227, .74, -.12, plaster);
    mould(5.84, 16.32, 6.44, 15.15, .27, .573, .04, cornice);
    mould(6.31, 16.71, 5.92, 15.74, .429, .64, .13, trim, 5);
    mould(6.12, 16.87, 6.36, 16.1, .36, .45, -.08, cornice);
    mould(5.73, 16.47, 5.57, 16.04, .116, .59, .034, plaster);

    // Small standing figures on brackets beside the inscription.
    wall = core + 1.01;
    block(k*11.23, 19.96, wall + .11, 1.41, .27, .6, cornice, true);
    mould(11.18, 20, 11.23, 21.81, .38, .52, .086, plaster);
    mould(10.91, 20.04, 11.16, 21.56, .157, .41, -.08, trim);
    mould(11.21, 21.09, 11.22, 22.34, .37, .56, -.049, plaster);
    mould(11.2, 22.04, 11.24, 22.77, .24, .48, -.02, trim);
    for (const d of [-1, 1]) {
      mould(11.32, 22.14, 11.21 + d*.57, 21.57, .137, .38, -.08*d, trim, 2);
      mould(11.23 + d*.47, 21.74, 11.25 + d*.43, 22.66, .102, .37, -.06*d, plaster, 2);
    }
  }

  // The cross light in plate 23 continues around the foreground
  // column. Carry the rectangular sash up into the arched head.
  function entranceSash(x, base, r, z) {
    const y = base + r, rail = base + r*.41;
    // Five uprights. The outer two terminate on the curve. The middle
    // one and the divisions on the obscured side are inferred.
    for (let i = -2; i <= 2; i++) {
      const dx = r*.315*i;
      const top = y + Math.sqrt((r - .32)**2 - dx*dx);
      block(x + dx, (base + top)/2, z + .082, .13, top - base, .164, cornice, true);
    }
    for (const [h, width, depth] of [[rail, 2*r, .33], [y, 2*r, .41],
      [y + .33*r, 1.86*r, .094], [y + .65*r, 1.48*r, .094]]) {
      block(x, h, z + .11, width, depth, .22, plaster, true);
      if (!light && h <= y) panel(x, h + depth*.31, z + .24, width, .06, trim);
    }
    if (!light) {
      panel(x, y - .39*r, z + .17, 2*r, .097, cornice);
      panel(x, y - .11*r, z + .17, 2*r, .084, cornice);
    }
    // A subtle difference across the side panes keeps the rail visible
    // against the dark glass. Its reflected tone is inferred.
    for (const k of [-1, 1]) {
      panel(x + k*.4725*r, y - .29*r, z + .042, r*.307, r*.51, 0x515457);
      panel(x + k*.7875*r, y - .76*r, z + .042, r*.307, r*.37, 0x403e3a);
    }
    // Dark lower panels in the closed reconstruction. Leave the glazed
    // upper halves visible through the reveal from the Court.
    for (const k of [-1, 1]) {
      const mid = x + k*r*.1575;
      const width = r*.315 - .15;
      panel(mid, base + .56, z + .08, width, 1.12, 0x574538);
      panel(mid, base + 1.17, z + .1, width, .1, bronze);
      if (!light) {
        panel(mid, base + .56, z + .11, width - .22, .89, 0x382f29);
        panel(mid, base + 2.19, z + .084, .06, 1.96, bronze);
        block(x + k*.2, base + 1.38, z + .162, .063, .4, .15, highlight, true);
      }
    }
  }
  function arch(x, base, z, w, height, entry = false, office = false) {
    const r = w/2, h = height - r, y = base + h, frame = entry ? .78 : .38;
    const divisions = light ? 8 : 12;
    // Plate 23. The sash sits behind the moulded arch. Turn the
    // soffit inward and slope the outer edge back into the staff.
    const lip = entry ? .71 : .41;
    const arc = (a, t, d = .02) => [x + a*Math.cos(t), y + a*Math.sin(t), z + d];
    const glass = entry ? 0x48474a : glazing;
    const setback = entry ? 1.52 : 0;
    panel(x, base + h/2, z - setback, w, h, glass);
    if (entry) {
      // Cut the opening in the rotunda. The reveal runs to a real
      // threshold behind the pilasters, inside the traced plan.
      for (const k of [-1, 1])
        panel(k*(core + r)/2, parapet/2, core, core - r, parapet, plaster);
      block(x, base/2, z - .54, w, base, 2.54, cornice, true);
    }
    for (let i = 0; i < divisions; i++) {
      const a = Math.PI*i/divisions, b = Math.PI*(i + 1)/divisions;
      const back = .02 - setback;
      facet(glass, [x, y, z + back], arc(r, a, back), arc(r, b, back));
      if (entry) {
        const l = arc(r, b, -.08), t = arc(r, a, -.08);
        facet(plaster, l, t, [t[0], parapet, core], [l[0], parapet, core]);
        const ring = (a, radius) => arc(radius, a, back + .18);
        facet(0x64594d, ring(a, r - .36), ring(a, r), ring(b, r), ring(b, r - .36));
      }
      const R = r + frame, rim = entry || !light ? lip*.84 : .02;
      facet(shade, arc(r, a, back), arc(r, a, lip), arc(r, b, lip), arc(r, b, back));
      facet(trim, arc(r, a, lip), arc(R, a, rim), arc(R, b, rim), arc(r, b, lip));
      if (entry || !light) facet(cornice, arc(R, a, rim), arc(R + .19, a), arc(R + .19, b), arc(R, b, rim));
    }
    for (const k of [-1, 1]) {
      const edge = x + k*r;
      const jamb = (h0, d) => [edge, h0, z + d];
      const u = k > 0 ? base : y, v = k > 0 ? y : base;
      facet(cornice, jamb(u, -setback), jamb(u, lip), jamb(v, lip), jamb(v, -setback));
      const p = edge + k*frame;
      const t = [edge, y, z + lip], end = [p, y, z + lip], back = [p, y, z + .02];
      if (k === 1) facet(cornice, t, end, back);
      else facet(cornice, t, back, end);
      facet(cornice, [p, u, z + lip], [p, u, z], [p, v, z], [p, v, z + lip]);
      panel(edge + k*frame/2, base + h/2, z + lip, frame, h, trim);
    }
    if (entry) {
      entranceSash(x, base, r, z - setback);
      block(x, y + r + .48, z + .41, 1.1, 1.3, .92, trim);
      for (const k of [-1, 1]) {
        const edge = x + k*(r + .29);
        block(edge, y - .21, z + .05, 1.7, .42, 1.84, cornice, true);
        block(edge, y - .03, z + .05, 1.97, .18, 2.04, trim, true);
        block(edge, base + .48, z + .11, 1.52, .96, 1.59, cornice, true);
      }
      // Winged figures flank the arch. Use a few facets in Light.
      for (const k of [-1, 1]) {
        if (!light) {
          statuary(k);
          continue;
        }
        panel(x + 6.33*k, y + 8.47, z + .09, 5.18, .32, cornice);
        for (let i = 0; i < 2; i++) {
          const l = x + k*(4.2 + i*1.12), t = y + 8.19 - i*.91;
          const f = k*.48;
          facet(k > 0 ? shade : trim, [l, t, z + .14], [l + f, t - 1.07, z + .23], [l + f, t - .2, z + .39]);
          facet(k < 0 ? shade : trim, [l + f, t - .2, z + .39], [l + f, t - 1.07, z + .23], [l, t, z + .14]);
        }
      }
    } else {
      // Heavy transom at the spring, separate sash rails and the basement lights.
      for (let i = -1; i <= 1; i++) {
        const dx = i*r/2;
        const rise = h + Math.sqrt(r*r - dx*dx);
        panel(x + dx, base + rise/2, z + .07, .17, rise, cornice);
      }
      if (!light) {
        for (const k of [-1, 1]) {
          panel(x + k*.76*r, base + h*.73, z + .034, r*.45, h*.4, 0x61605e);
          panel(x + k*.24*r, base + h*.245, z + .035, r*.44, h*.42, 0x565251);
        }
      }
      // A broad cross rail at the spring and a second deep rail midway.
      for (const [t, height] of [[y, .72], [base + h*.48, .51]]) {
        const front = z + .31;
        panel(x, t, front, w, height, plaster);
        if (!light) {
          const l = x - r, b = t - height/2;
          facet(shade, [l, b, z + .09], [x + r, b, z + .09], [x + r, b, front], [l, b, front]);
          panel(x, t + height*.3, front + .021, w, .083, trim);
        }
      }
      if (!light) {
        for (const f of [.24, .74]) panel(x, base + h*f, z + .08, w, .1, cornice);
        panel(x, y + r*.5, z + .08, w*.85, .14, cornice);
      }
      if (!light && z > half) {
        // The small hinged lights in plate 23 stand partly open.
        // Preserve the pane behind each narrow, divided vent frame.
        for (let i = 0; i < 3; i++) {
          const u = x + (i - (x < 0 ? 1.5 : .5))*r/2;
          const p = (a, b) => [u + a, base + h*.535 + b, z + (b === 0 ? -.01 : .122 + b*.319)];
          for (const a of [-.77, 0, .77])
            facet(cornice, p(a - .034, .061), p(a + .034, .061), p(a + .034, .934), p(a - .034, .934));
          for (const b of [0, .934])
            facet(trim, p(-.804, b), p(.804, b), p(.804, b + .061), p(-.804, b + .061));
        }
        for (const k of [-1, 1]) {
          block(x + k*r, y, z + .227, .86, .38, .48, cornice, true);
          panel(x + k*r, y + .151, z + .482, .92, .117, trim);
        }
        // The keystone widens toward the crown. Let each side disappear
        // into the archivolt so the join also reads from the promenade.
        const top = y + r;
        const key = (k, upper) => [x + k*(upper ? .267 : .18),
          top + (upper ? .49 : -.04), z + (upper ? .448 : .487)];
        const rim = [key(-1, false), key(1, false), key(1, true), key(-1, true)];
        facet(cornice, ...rim);
        const foot = p => [p[0], p[1], z + .006];
        for (let i = 0; i < 4; i++) {
          const a = rim[i], b = rim[(i + 1)%4];
          facet(i === 0 ? shade : trim, foot(a), foot(b), b, a);
        }
      }
      if (light) panel(x, base - .12, z + lip + .01, w + .85, .45, trim);
      else block(x, base - .12, z + .215, w + .85, .45, .52, trim, true);
      // The sill of each tall sash spans two narrow basement lights
      // flanking a broad one (plate 23, right pavilion).
      if (office) {
        telegraphOffice(spec, walk, groundLevel - .04, x, z - .08,
          {block, panel, facet, course, light, cornice, plaster, recess});
        return;
      }
      panel(x, 1.49, z + .18, w, 1.91, recess);
      for (const k of [-1, 1]) panel(x + k*w*.24, 1.49, z + .22, .34, 1.91, plaster);
    }
  }
  function flag(x, z, base, striped) {
    const h = striped ? 7.16 : 6.54;
    course(x, z, base, .112, base + h, .082, bronze, 5);
    // facet turns each elevation into the building frame. Store the
    // attachment in that same frame, before the building's map bearing.
    const poleX = x*c + z*s, poleZ = z*c - x*s;
    const fly = [x + c*.08 - s*2.79, z + s*.08 + c*2.79];
    flagPanels((color, ...points) => {
      const start = vertices.length / 3;
      points.forEach(({wind}, i) => {
        cloth[start+i] = [poleX, poleZ, wind[2], wind[3]];
      });
      facet(color, ...points.map(p => p.xyz));
    }, [x,z], fly, base + h - .55, striped ? 2 : 2.05, light, striped
      ? {colors:[0xb6463e, trim], bands:13, canton:0x263c58, split:1/3}
      : {colors:[0x374f69, highlight, 0x374f69], tip:.107});
  }

  // T-4576: a turned skin (peristyle-figures-1893.js) enters this building's one indexed
  // mesh in the current face's frame. Its vertices stay shared, so it lights round.
  function carve(geo, color, x, y, z, size) {
    const p = geo.getAttribute('position'), start = vertices.length/3;
    for (let i = 0; i < p.count; i++) pointIndex(color, [x + p.getX(i)*size, y + p.getY(i)*size, z + p.getZ(i)*size]);
    for (const i of geo.index.array) indices.push(start + i);
    geo.dispose();
  }
  // The sculptural groups on the pavilion corners and round the base of the dome
  // (plates 23 and 25): a winged figure standing over two seated ones. They remain
  // stand-ins for Bitter's groups, to the same outline as before: wing tips, stepped
  // heights and bases are unchanged. T-4576 models them in the round in Full (a gowned
  // figure, feathered wings, two seated figures) where they were two flat shards over
  // five-sided cones; Light keeps the abbreviated crest.
  function group(x, y, z, size) {
    const put = (geo, color) => carve(geo, color, x, y, z, size);
    const mass = (rows, n, options) => skin(rows.map(([h, a, b, r, d = r]) => [[a, h, b], [r, 0, 0], [0, 0, d]]), n, options);
    put(mass([[0, 0, .02, .33, .3], [.28, 0, .03, .25, .23], [.5, 0, .01, .2, .17], [.62, 0, 0, .19, .15]],
      16, { sub: 2, dome: .1, poles: 1, folds: 8, depth: .14 }), plaster);
    put(mass([[.53, 0, 0, .22, .185], [.67, 0, .01, .2, .15], [.79, 0, 0, .23, .14], [.85, 0, 0, .09, .085],
      [.9, 0, .01, .065, .07], [.95, 0, .02, .075, .09], [1.02, 0, .02, .085, .095], [1.07, 0, .01, .07, .08]],
      10, { sub: 2, dome: .6 }), trim);
    const tips = [[.8, 1.3, -.07], [1.02, 1.27, -.05], [1.19, 1.13, -.02], [1.2, .9, .03], [1.08, .7, .08], [.86, .54, .12]];
    for (const k of [-1, 1]) {
      put(limb([[k*.23, .79, 0], [k*.36, .62, .07], [k*.33, .47, .17]], [.065, .05, .04], 6, { dome: .8 }), plaster);
      // Each wing: the bone along its leading edge, the coverts, and six flat quills
      // fanned from the old tip (.76, 1.32) round to the old lower edge (.83, .54).
      put(limb([[k*.12, .8, -.1], [k*.45, 1.02, -.12], [k*.76, 1.32, -.08]], [.07, .06, .03], 6, { dome: .6 }), cornice);
      put(limb([[k*.14, .74, -.1], [k*.66, .9, -.05]], [.15, .11], 8, { dome: .8, flat: .35 }), cornice);
      for (const [i, [u, v, w]] of tips.entries()) {
        const t = .95 - i*.14;
        put(limb([[k*(.12 + .64*t), .8 + .52*t - i*.03, -.09], [k*u, v, w]], [.125, .05], 8,
          { dome: .9, poles: 1, flat: .2 }), i%2 ? plaster : trim);
      }
      put(mass([[0, k*.45, .06, .21, .27], [.16, k*.45, .08, .2, .25], [.3, k*.44, 0, .15]],
        12, { sub: 2, dome: .1, poles: 1, folds: 6, depth: .08 }), plaster);
      put(mass([[.24, k*.44, 0, .15, .13], [.4, k*.42, 0, .16, .11], [.455, k*.41, 0, .06], [.5, k*.4, .01, .064, .07],
        [.55, k*.4, .01, .056, .062]], 8, { sub: 2, dome: .7 }), trim);
    }
  }
  // Light: abbreviated raised crests stand in for the groups. Wing profiles
  // and stepped bases remain distinct against the sky at a distance.
  function crest(x, y, z, size) {
    if (!light) return group(x, y, z, size);
    const p = (a, b, d) => [x + a*size, y + b*size, z + d*size];
    for (const k of [-1, 1]) {
      const a = p(0, .1, 0), b = p(k*.83, .54, .13), q = p(k*1.19, 1.19, 0), d = p(0, .52, .34);
      facet(plaster, a, b, q, d);
      facet(cornice, d, q, b, a);
      if (!light) {
        facet(trim, p(0, .34, .41), p(k*.51, .72, .28), p(k*.76, 1.32, -.06));
        facet(cornice, p(k*.76, 1.32, -.06), p(k*.51, .72, .28), p(0, .34, .41));
      }
    }
    course(x, z, y, size*.36, y + size*.68, size*.19, trim, 5);
    course(x, z, y + size*.68, size*.19, y + size*.87, size*.12, plaster, 5, light);
    if (!light) {
      course(x, z, y + size*.87, size*.08, y + size*.98, size*.137, plaster, 5);
      course(x, z, y + size*.98, size*.137, y + size*1.11, size*.075, trim, 5, true);
    }
    if (!light) for (const k of [-1, 1]) {
      course(x + k*.45*size, z, y, .24*size, y + .24*size, .29*size, plaster, 5);
      course(x + k*.45*size, z, y + .24*size, .29*size, y + .59*size, .069*size, cornice, 5, true);
    }
  }

  block(0, parapet/2, 0, 2*core - 3.2, parapet, 2*core - 3.2, plaster);
  const rotunda = core - dimensions.colonnade_depth;
  const base = terrace - 3 - dimensions.column_height;
  block(0, (base + parapet)/2, 0, 2*core, base - parapet, 2*core, plaster);
  block(0, (base + terrace)/2, 0, 2*rotunda, terrace - base, 2*rotunda, recess);
  block(0, base, 0, 2*core + .72, .54, 2*core + .72, trim);
  // Plate 25 looks almost straight into the two-column return between
  // adjacent piers. Wrap the whole entablature around it, including
  // the underside seen from the street. Tangency is an estimate.
  const pierAxis = 17.28, pierWidth = 4.2;
  const tangent = pierAxis + pierWidth/2;
  const bend = core - tangent;
  function entablature() {
    const steps = light ? 3 : 7;
    const edge = (i, y, out) => {
      const a = i*quarter/steps;
      return [i < 0 ? -tangent : tangent + (bend + out)*Math.sin(a),
        terrace + y, i < 0 ? core + out : tangent + (bend + out)*Math.cos(a)];
    };
    const mouldings = light
      ? [[-3, .29, shade], [-2.54, .29, cornice], [-2.48, 0, shade],
        [-.4, 0, plaster], [-.18, .51, shade], [.27, .51, trim]]
      : [[-3, .29, shade], [-2.83, .29, trim], [-2.73, .38, cornice],
        [-2.51, .38, trim], [-2.48, 0, shade], [-1.01, 0, plaster],
        [-.77, .28, cornice], [-.44, .28, trim], [-.23, .54, shade], [.27, .54, trim]];
    for (let i = -1; i < steps; i++) {
      let p = [0, terrace - 3, 0], q = p;
      for (const [h, d, color] of mouldings) {
        const a = edge(i, h, d), b = edge(i + 1, h, d);
        if (p === q) facet(color, p, b, a);
        else facet(color, p, q, b, a);
        p = a;
        q = b;
      }
      facet(plaster, p, q, [0, terrace + .27, 0]);
    }
  }

  for (let face = 0; face < 4; face++) {
    turn(face*quarter);
    const center = half - wing/2;
    // Omit the north return of the southeast pavilion here. Its doorway
    // and remaining wall are built together under the return arch.
    block(center, parapet/2, center, wing, parapet, wing, plaster, face === 0);
    block(center, 1.4, center, wing + .4, 2.8, wing + .4, cornice, face === 0);
    block(center, parapet - 1.1, center, wing + 1.2, .7, wing + 1.2, trim);
    block(center, parapet - 1.75, center, wing + .8, .6, wing + .8, cornice);
    block(center, parapet - 2.39, center, wing + .34, .23, wing + .34, shade);
    for (const side of [-1, 1]) {
      const x = side*center;
      for (const offset of [-4.7, 4.7]) arch(x + offset, 3.1, half + .08, 7.32, 13.4);
      for (const offset of [-10.55, 0, 10.55]) {
        // Engaged round columns flank the paired windows. The outer
        // ones stand beside broad rusticated piers, just inside the bay.
        const shaft = x + Math.sign(offset)*9.08;
        course(shaft, half, 2.8, .62, light ? 17.4 : 17.16, .49, trim, light ? 6 : 10, false, true);
        if (!light) {
          block(shaft, 17.23, half, 1.47, .66, 1.18, trim, true);
          block(shaft, 3.05, half, 1.41, .58, 1.17, cornice, true);
        }
        block(x + offset, parapet + 1.15, half - .5, 1.5, 2.3, 1.5, plaster);
        if (!light) {
          block(x + offset, parapet + 2.21, half - .5, 1.77, .21, 1.76, trim);
          block(x + offset, parapet + .16, half - .5, 1.72, .32, 1.73, cornice);
        }
      }
      for (const k of [-1, 1]) {
        const pier = x + k*11.21;
        block(pier, 10.13, half, 3.17, 14.7, .95, plaster, true);
        for (let j = 0; j < 16; j += light ? 2 : 1) panel(pier, 3.8 + j*.86, half + .49, 3.16, .096, shade);
        if (side === 1 || k === 1) flag(x + k*7.45, half - 2.4, parapet + 1.86, k === side);
      }
      crest(x - side*10.55, parapet + 2.22, half - .53, 1.92);
      // Plate 23 shows two groups of four pierced stars between solid
      // end blocks. Model their dark openings against a continuous wall.
      block(x, parapet + .83, half - .76, wing, 1.68, .6, plaster);
      block(x, parapet + 1.83, half - .55, wing, .33, .9, trim);
      for (const k of [-1, 1]) for (let j = 0; j < 4; j++) {
        const q = x + k*(1.95 + j*2.1), y = parapet + .97;
        panel(q, y, half - .43, 1.88, 1.44, 0x80786e);
        panel(q, y, half - .39, .19, 1.44, trim);
        panel(q, y, half - .36, 1.88, .18, trim);
        for (const d of [-1, 1]) {
          facet(trim, [q - .94, y - d*.65 - .07, half - .33], [q + .94, y + d*.65 - .07, half - .33],
            [q + .94, y + d*.65 + .07, half - .33], [q - .94, y - d*.65 + .07, half - .33]);
        }
      }
      if (!light) {
        // The triglyph frieze continues from the entrance to the corners.
        for (let j = -6; j <= 6; j++) {
          const u = x + j*1.96;
          panel(u, parapet - 1.73, half + .43, .86, .61, plaster);
          for (let i = -1; i <= 1; i++) panel(u + i*.245, parapet - 1.73, half + .46, .105, .52, shade);
        }
        for (const k of [-1, 1]) for (let j = 0; j < 3; j++)
          panel(x + k*10.55, .74 + .72*j, half + .235, 4.32, .083, shade);
      }
      turn((face - side)*quarter);
      // Carry the outer pier's grooves around the recessed return.
      for (let j = 0; j < 16; j += light ? 2 : 1) {
        panel(side*(half - 1.12), 3.8 + j*.86, wing - half + .028, 2.24, .096, shade);
      }
      arch(side*(half + core)/2, 3.1, -(half - wing) + .08, 7.32, 13.4, false, face === 1 && side === -1);
      turn(face*quarter);
    }
    arch(0, .28, core + .08, dimensions.entrance, dimensions.entrance, true);
    for (const side of [-1, 1]) {
      const x = side*10.35;
      course(x, core + .55, 1.43, 1, 16.84, .85, trim, light ? 6 : 10);
      block(x, 17.3, core + .55, 2.6, 1.25, 2.6, trim);
      block(x, .725, core + .55, 2.55, 1.45, 2.55, cornice);
      for (let j = 0; j < 11; j++) panel(side*12.86, 4 + j*1.2, core + .13, 1.97, .12, shade);
    }
    block(0, 18.35, core + .8, 30, 1, 2.3, trim);
    if (!light) for (let j = -9; j <= 9; j++) {
      panel(j*1.29, 18.3, core + 1.97, .56, .72, cornice);
      panel(j*1.29, 18.3, core + 2, .19, .72, plaster);
    }
    panel(0, 19.32, core + .11, 26, .4, shade);
    panel(0, 21.22, core + .07, 19.7, 3.05, cornice);
    panel(0, 21.22, core + .12, 18.84, 2.56, trim);
    // Shallow tablet. The inscription is illegible on the reference print.
    panel(0, 21.22, core + .16, 17.84, 1.93, plaster);
    for (const k of [-1, 1]) {
      panel(k*10.3, 21.24, core + .12, .47, 3.32, shade);
      block(k*11.23, 21.29, core + .52, 1.24, 3.68, .99, trim);
    }
    for (let j = -4; j <= 4; j++) panel(j*2.81, 23.42, core + .12, 1.38, .49, recess);

    // Eight exposed shafts in the central colonnade and a return at each end.
    entablature();
    for (let i = 0; i < 10; i++) {
      const returning = i === 0 || i === 9;
      const a = returning ? Math.sign(i - 4.5)*quarter/4 : 0;
      // Put the Ionic volutes normal to the curve at the two ends.
      if (returning) turn(face*quarter + a);
      const x = returning ? Math.sign(a)*tangent*(Math.cos(a) - Math.sin(Math.abs(a))) : (i - 4.5)*3.79;
      const front = core + tangent*(Math.cos(a) + Math.sin(Math.abs(a)) - 1);
      const r = dimensions.column_diameter/2;
      course(x, front - 1.15, base + .38, r*1.08, terrace - 3.6, r*.9, trim, light ? 6 : 9);
      block(x, terrace - 3.41, front - 1.15, 1.94, .88, 1.94, trim);
      block(x, base + .39, front - 1.15, 1.76, .78, 1.76, cornice);
      if (!light) {
        course(x, front - 1.15, base + .75, .86, base + 1, .61, trim, 6);
        course(x, front - 1.15, terrace - 4.28, .57, terrace - 3.8, .95, cornice, 6);
        for (const k of [-1, 1]) {
          const u = x + k*.69, t = terrace - 3.78;
          const scroll = (j, r, z) => [u + r*Math.cos(j*Math.PI/3), t + r*Math.sin(j*Math.PI/3), front + z];
          for (let j = 0; j < 6; j++) facet(cornice, scroll(j, .32, -.16), scroll(j + 1, .32, -.16), scroll(j, 0, .03));
          panel(u, t, front + .021, .17, .17, trim);
        }
      }
      if (returning) turn(face*quarter);
    }
    for (const k of [-1, 1]) {
      block(k*pierAxis, (base + terrace - 3)/2, core - 1.98, pierWidth, dimensions.column_height, 3.96, plaster);
      if (!light) {
        panel(k*pierAxis, base + 6.1, core + .024, 3.35, 10.88, cornice);
        panel(k*pierAxis, base + 6.1, core + .045, 3.08, 10.59, plaster);
      }
    }
    // Shade the return behind the two shafts. At an oblique angle
    // the opposite colonnade would otherwise show through the recess.
    const inner = core - 3.96;
    facet(recess, [tangent, base, inner], [inner, base, tangent],
      [inner, terrace - 3, tangent], [tangent, terrace - 3, inner]);
    for (const h of [2, 7.8]) panel(0, base + h, rotunda + .21, 2*rotunda, .18, 0x5b5346);
    panel(0, terrace - 1.73, core + .05, 2*tangent, .18, shade);
    for (let j = -4; j <= 4; j++) {
      const x = j*3.4;
      if (!light) block(x, terrace + .94, core - .5, .43, 1.7, .48, plaster);
      panel(x, terrace + 3.14, core - .2, .14, 1.78, recess);
      panel(x, terrace + 3.88, core - .17, .58, .14, recess);
      if (!light) {
        panel(x, terrace + 2.56, core - .18, .26, .23, bronze);
        panel(x, terrace + 1.47, core - .21, .28, 1.37, trim);
      }
    }
    block(0, terrace + 2.33, core - .5, 31, .21, .56, recess);
    block(0, terrace + 1.21, core - .65, 32, 2.12, .62, plaster);
    if (!light) {
      for (let i = -4; i < 4; i++) {
        const x = i*3.4;
        const p = (n, h) => [x + n*3.4/8, terrace + 1.76 - .65*Math.abs(Math.sin(n*Math.PI/4)) + h, core - .1];
        for (let j = 0; j < 8; j++) {
          facet(shade, p(j, 0), p(j + 1, 0), p(j + 1, .32), p(j, .32));
          facet(trim, p(j, .32), p(j + 1, .32), p(j + 1, .51), p(j, .51));
        }
      }
    }
    for (const k of [-1, 1]) {
      block(k*17.27, terrace + 1.45, core - 2.24, 4.9, 2.63, 4.93, plaster);
      crest(k*17.27, terrace + 2.71, core - 1.08, 3.19);
    }
    if (!light) for (let i = -22; i <= 22; i++) panel(i*.85, terrace - 1.1, core + .1, .39, .28, trim);
    // Each small dome sits on a curved parapet between sculptural groups.
    // The caps read darker than the main dome in both views.
    const corner = core - 5.31, n = light ? 8 : 14;
    course(corner, corner, terrace + .2, 4.6, terrace + 2.56, 4.6, plaster, n);
    course(corner, corner, terrace + 2.56, 4.6, terrace + 2.93, 4.83, trim, n, true);
    course(corner, corner, terrace + 2.91, 4.29, terrace + 4.61, 3.76, bronze, n);
    course(corner, corner, terrace + 4.61, 3.76, terrace + 5.87, 2.29, bronze, n);
    course(corner, corner, terrace + 5.87, 2.29, terrace + 6.42, .47, bronze, n, true);
    if (!light) {
      course(corner, corner, terrace + 6.41, .38, terrace + 7.1, .22, trim, 6, true);
      course(corner, corner, terrace + 7.1, .48, terrace + 7.82, .05, cornice, 6, true);
    }
  }

  // Count between the wide ribs rising to the neck, clearest on the
  // north elevation (plate 33). Three sprays, six festoons and three
  // roundels share one face of the octagon on plates 23, 25 and 33.
  const fields = 3, pitch = 2/fields;
  const cs = Math.cos(quarter/4), sn = Math.sin(quarter/4);
  // A diameter across opposite faces fits both photographed outlines
  // better than a span across corners. course() takes the corner radius.
  const radius = dimensions.dome_diameter/(2*cs);
  const drum = radius + .32;
  turn(0);
  course(0, 0, terrace, drum, spring, drum, plaster);
  course(0, 0, spring - 1, drum, spring - .35, drum + .54, cornice);
  course(0, 0, spring - .35, drum + .54, spring + .1, drum + .54, trim, 8, true);
  // The panel sill stands roughly 3½ m over the drum lip on both
  // plates. The festoons occupy the upper part of the dark frieze.
  const bottom = spring + 3.63, rise = crown - 2.02 - bottom;
  course(0, 0, spring, radius, bottom, radius, 0x725131);
  course(0, 0, spring + .08, radius + .12, spring + 1.04, radius + .12, gilt);
  course(0, 0, bottom - .27, radius, bottom + .06, radius + .36, highlight, 8, true);
  // Fractional height and radius estimated from the sky outlines
  // on plates 23 and 33, including the convex neck above the rail.
  const railStart = .756, railEnd = .798, neckRadius = .3;
  const profile = [
    [0, 1], [.16, .974], [.36, .906], [.55, .809], [.69, .712],
    [railStart, .656], [railEnd, .612], [.89, .48], [.958, .372], [1, neckRadius],
  ].filter((_, i) => !light || ![1, 3, 5, 7].includes(i));
  // Mitre the octagon's corner ribs at the panel seams. Let the mouldings
  // stand proud and catch the light independently of the gold fields.
  const collar = radius*neckRadius;
  for (let side = 0; side < 8; side++) {
    turn(side*quarter/2);
    function shell([t, r], u, delta = 0) {
      const arris = Math.abs(u) === 1 ? delta*sn/cs : 0;
      return [u*(sn*r*radius + arris), bottom + t*rise, cs*r*radius + delta];
    }
    // Share each course vertically for a continuous gilded curve. Alternate
    // diagonals so the two ends of a course receive the same balance of
    // adjacent normals. Keep the octagon arrises and rib bevels sharp.
    function ribbon(left, right, delta, end, color, first, last) {
      let l, r;
      for (let i = first; i <= last; i++) {
        const a = pointIndex(color, shell(profile[i], left, delta));
        const b = pointIndex(color, shell(profile[i], right, end));
        if (i > first) {
          if (i % 2) indices.push(l, r, b, l, b, a);
          else indices.push(l, r, a, r, b, a);
        }
        l = a; r = b;
      }
    }
    const top = profile.length - 1, rail = profile.findIndex(([t]) => t === railEnd);
    ribbon(-1, 1, 0, 0, gilt, 0, top - 1);
    ribbon(-1, 1, 0, 0, highlight, top - 1, top);
    for (let j = 0; j <= fields; j++) {
      const seam = j === 0 || j === fields, last = seam ? top : rail;
      const u = j*pitch - 1, w = seam ? .077 : .045;
      // Run each foot back to the shell, even on Light. The crest retains
      // its old clearance under the studs and the corner lamp strings.
      if (j > 0) {
        if (light) ribbon(u - w - .037, u, 0, .26, highlight, 0, last);
        else {
          ribbon(u - w - .037, u - w, 0, .18, gilt, 0, last);
          ribbon(u - w, u, .18, .26, highlight, 0, last);
        }
      }
      if (j < fields) {
        if (light) ribbon(u, u + w + .037, .26, 0, bronze, 0, last);
        else {
          ribbon(u, u + w, .26, .18, highlight, 0, last);
          ribbon(u + w, u + w + .037, .18, 0, bronze, 0, last);
        }
      }
    }
    // Raised bottom border and the shadow beneath the upper rail.
    // Interpolate along the actual facets, including the coarser Light shell.
    function relief(t, u, d) {
      const i = profile.findIndex(p => p[0] >= t);
      const [a, ra] = profile[i - 1], [b, rb] = profile[i];
      return shell([t, ra + (t - a)*(rb - ra)/(b - a)], u, d);
    }
    function border(a, b, d, color) {
      facet(color, relief(a, -1, d), relief(a, 1, d), relief(b, 1, d), relief(b, -1, d));
    }
    border(.004, .039, .09, highlight);
    border(railStart - .021, railStart, .1, bronze);
    border(railStart, railEnd, .28, highlight);
    if (!light) {
      border(.039, .045, .08, bronze);
      // A second frame lies inside the short trapezoid above the rail.
      // Run its edges along the same profile breaks as the neck.
      border(railEnd, railEnd + .022, .08, bronze);
      border(.958, .977, .11, highlight);
      ribbon(-.84, -.78, .09, .09, highlight, rail, top);
      ribbon(.78, .84, .09, .09, bronze, rail, top);
      // Bands of alternating light and shade along the studded ribs.
      for (let j = 0; j < fields; j++) {
        const u = j === 0 ? -.976 : j*pitch - 1;
        for (let i = 0; i < 17; i++) {
          const t = .047 + .043*i;
          const p = (v, a) => relief(t + a, u + v, .304);
          facet(0xb47728, p(-.019, 0), p(.019, 0), p(.019, .019), p(-.019, .019));
          facet(0xffedbe, p(-.019, .019), p(.019, .019), p(0, .031));
        }
      }
    }
    const z = drum*cs, mid = terrace + 5.62;
    if (!light) {
      panel(0, terrace + 3.47, z + .07, 2*drum*sn, .16, cornice);
      panel(0, terrace + 7.76, z + .09, 2*drum*sn, .14, shade);
    }
    for (let j = 0; j < fields; j++) {
      const u = (j + .5)*pitch - 1, x = u*drum*sn;
      panel(x, mid, z + .08, 3.63, 3.79, cornice);
      panel(x, mid, z + .13, 3.29, 3.41, plaster);
      const pier = (u + pitch/2)*drum*sn;
      panel(pier, mid, z + .15, .63, 4.85, cornice);
      if (!light) {
        panel(pier, mid, z + .21, .35, 4.27, trim);
        panel(pier, mid + 2.12, z + .24, .94, .28, trim);
        panel(pier, mid - 1.98, z + .24, .84, .24, trim);
      }
      const n = light ? 8 : 12;
      const medallion = (q, r, d) => [x + Math.cos(q*4*quarter/n)*r, mid + Math.sin(q*4*quarter/n)*r, z + d];
      const disc = [];
      for (let q = 0; q < n; q++) {
        disc.push(medallion(q, .83, .31));
        if (!light) {
          facet(cornice, disc[q], medallion(q, 1.13, .19), medallion(q + 1, 1.13, .19), medallion(q + 1, .83, .31));
          facet(trim, medallion(q, 1.13, .19), medallion(q, 1.27, .34), medallion(q + 1, 1.27, .34), medallion(q + 1, 1.13, .19));
        }
      }
      if (light) facet(0x655749, ...disc);
      else for (let q = 0; q < n; q++) facet(0x716456, disc[q], disc[(q + 1)%n], [x, mid, z + .6]);
      const leaf = (t, v, d = .18) => relief(t, u + v, d);
      // A suspended shield under a narrow spray. The scallops on the
      // casting are too small to trace securely on the photograph.
      const levels = light ? [.39, .47, .54] : [.39, .435, .48, .525];
      for (const t of levels) {
        const w = .132 - (t - .39)*.32;
        for (const k of [-1, 1]) {
          const a = leaf(t - .03, 0, .29), b = leaf(t - .017, k*w*.8, .13);
          const d = leaf(t + .025, k*w, .08), e = leaf(t + .005, k*.011, .39);
          if (k === 1) facet(highlight, a, b, d, e);
          else facet(cornice, a, e, d, b);
        }
      }
      if (!light) {
        for (const [a, b] of [[.25, .36], [.36, .55]]) {
          facet(bronze, leaf(a, -.013), leaf(a, .013), leaf(b, .013), leaf(b, -.013));
        }
        const p = j => leaf(.342 + .041*Math.sin(j*quarter/2), .116*Math.cos(j*quarter/2), .3);
        for (let i = 0; i < 8; i++) {
          facet(i < 4 ? highlight : 0xbc873d, p(i), p(i + 1), leaf(.342, 0, .68));
        }
        facet(highlight, leaf(.25, 0, .3), leaf(.276, .071), leaf(.302, 0, .29), leaf(.276, -.071));
      }
      // Plate 23 resolves two festoons under each field, with a pendant
      // under the rib. Their highlights stand out on a much darker band.
      const steps = light ? 3 : 5;
      const swag = (q, h, d) => {
        const t = u + pitch/2*(q/steps - 1);
        const edge = Math.abs(t) > .999 ? d*sn/cs : 0;
        return [(sn*radius + edge)*t, bottom - .28 - 1.32*Math.abs(Math.sin(q*Math.PI/steps)) + h, cs*radius + d];
      };
      for (let i = 0; i < 2*steps; i++) {
        if (!light) facet(gilt, swag(i, -.19, .18), swag(i + 1, -.19, .18),
          swag(i + 1, .035, .36), swag(i, .035, .36));
        facet(highlight, swag(i, .035, .36), swag(i + 1, .035, .36),
          swag(i + 1, .24, .19), swag(i, .24, .19));
      }
      // Fold the last pendant around the arris instead of leaving its
      // outer edge suspended beyond the octagon in the oblique view.
      const corner = j === fields - 1;
      if (corner) turn((side + .5)*quarter/2);
      const foot = corner ? 0 : (u + pitch/2)*sn*radius;
      const wall = corner ? radius : cs*radius;
      panel(foot, spring + 1.79, wall + .21, .4, 3.3, gilt);
      if (!light) {
        const tip = [foot, spring + .22, wall + .67];
        const l = [foot - .34, spring + 1.07, wall + .23];
        const r = [foot + .34, spring + 1.07, wall + .23];
        const top = [foot, spring + 1.65, wall + .23];
        facet(highlight, tip, r, top);
        facet(gilt, tip, top, l);
      }
      if (corner) turn(side*quarter/2);
    }
    // Finial silhouettes on the crown.
    const tip = crown - 1.25, lip = cs*(collar + .3);
    course(0, lip, tip, .36, tip + .75, .58, bronze, 5);
    course(0, lip, tip + .75, .58, crown, .094, highlight, 5, true);
    for (const k of [-1, 1]) {
      const a = [k*.45, tip, lip], b = [k*1.72, tip + .81, lip + .25], d = [k*1.74, tip + .16, lip + .2];
      facet(gilt, a, b, d);
      facet(highlight, d, b, a);
    }
  }
  turn(0);
  course(0, 0, crown - 2.03, collar, crown - 1.57, collar + .4, highlight);
  course(0, 0, crown - 1.57, collar + .4, crown - 1.24, collar + .48, bronze, 8, true);

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  // Pack the linear palette to keep the denser relief under the prior buffer size.
  geometry.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
  geometry.computeVertexNormals();
  const count = vertices.length/3;
  // Reconstructed exterior on the confidence channel, separately from its
  // attested building identity. No textures or additional render passes.
  geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
  tagFairCloth(geometry, cloth);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:administration-building-1893';
  mesh.rotation.y = -THREE.MathUtils.degToRad(spec.bearing_deg);
  mesh.position.set(spec.e, groundLevel - 0.04, -spec.n);
  mesh.receiveShadow = true;
  return [mesh];
}
