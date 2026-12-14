// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn, Official Guide, pp. 43–45, supplies the dimensions. Official Views
// plate 23 shows the arched sashes, terrace, paneled dome and roof flags.
// Repeat those exterior motifs on the unseen sides. No photographic texture.
import * as THREE from 'three';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

const quarter = Math.PI / 2;
const plaster = 0xf3e9d6, trim = 0xfff8e9, cornice = 0xd5c6ac;
const shade = 0xad9a82, glazing = 0x454446, recess = 0x232224;
const gilt = 0xd9a147, highlight = 0xffde91, bronze = 0x876036;

export function createAdministrationBuilding(spec, ground, confidence, detail) {
  const light = detail === 'light';
  const dimensions = spec.dimensions_m;
  const half = spec.span_m / 2;
  const wing = dimensions.pavilion;
  const core = dimensions.rotunda / 2;
  const parapet = dimensions.lower_stage;
  const terrace = parapet + dimensions.upper_stage;
  const spring = terrace + dimensions.drum_height;
  const radius = dimensions.dome_diameter / 2;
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
  function facet(color, ...points) {
    if (!palette.has(color)) palette.set(color, new THREE.Color(color).toArray().map(channel => Math.round(255 * channel)));
    const rgb = palette.get(color);
    const start = vertices.length / 3;
    for (const [x, y, z] of points) {
      vertices.push(x*c + z*s, y, z*c - x*s);
      colors.push(...rgb);
    }
    for (let i = 2; i < points.length; i++) indices.push(start, start + i - 1, start + i);
  }
  function panel(x, y, z, w, h, color) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2;
    facet(color, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }
  function block(x, y, z, w, h, d, color) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2, f = z + d/2, a = z - d/2;
    panel(x, y, f, w, h, color);
    facet(color, [r, b, a], [l, b, a], [l, t, a], [r, t, a]);
    facet(color, [l, b, a], [l, b, f], [l, t, f], [l, t, a]);
    facet(color, [r, b, f], [r, b, a], [r, t, a], [r, t, f]);
    facet(color, [l, t, f], [r, t, f], [r, t, a], [l, t, a]);
    facet(color, [l, b, a], [r, b, a], [r, b, f], [l, b, f]);
  }
  // Low open-ended turned profiles abut the adjoining courses.
  function course(x, z, y, r, top, r2, color, n = 8, cap = false) {
    const pt = (i, h, a) => [x + a*Math.sin((i - .5)*4*quarter/n), h, z + a*Math.cos((i - .5)*4*quarter/n)];
    for (let i = 0; i < n; i++) {
      const u = pt(i, top, r2), v = pt(i + 1, top, r2);
      facet(color, pt(i, y, r), pt(i + 1, y, r), v, u);
      if (cap) facet(color, [x, top, z], u, v);
    }
  }
  function arch(x, base, z, w, height, entry = false) {
    const r = w/2, h = height - r, y = base + h, frame = entry ? .78 : .38;
    const divisions = light ? 8 : 12;
    const arc = (a, t) => [x + a*Math.cos(t), y + a*Math.sin(t), z + .02];
    const glass = entry ? recess : glazing;
    panel(x, base + h/2, z, w, h, glass);
    for (let i = 0; i < divisions; i++) {
      const a = Math.PI*i/divisions, b = Math.PI*(i + 1)/divisions;
      facet(glass, [x, y, z + .02], arc(r, a), arc(r, b));
      facet(i === divisions/2 ? plaster : trim, arc(r, a), arc(r + frame, a), arc(r + frame, b), arc(r, b));
      if (entry || !light) facet(cornice, arc(r + frame, a), arc(r + frame + .19, a), arc(r + frame + .19, b), arc(r + frame, b));
    }
    for (const k of [-1, 1]) panel(x + k*(r + frame/2), base + h/2, z + .04, frame, h, trim);
    // Heavy transom at the spring, separate sash rails and the basement lights.
    for (let i = -1; i <= 1; i++) {
      const dx = i*r/2;
      const rise = entry ? h : h + Math.sqrt(r*r - dx*dx);
      panel(x + dx, base + rise/2, z + .07, .17, rise, cornice);
    }
    if (!light && !entry) {
      for (const k of [-1, 1]) {
        panel(x + k*.76*r, base + h*.73, z + .034, r*.45, h*.4, 0x61605e);
        panel(x + k*.24*r, base + h*.245, z + .035, r*.44, h*.42, 0x565251);
      }
    }
    panel(x, y, z + .09, w + .85, entry ? .41 : .59, plaster);
    panel(x, base + h*.48, z + .09, w, .31, cornice);
    if (!light) {
      for (const f of [.24, .74]) panel(x, base + h*f, z + .08, w, .1, cornice);
      if (!entry) panel(x, y + r*.5, z + .08, w*.85, .14, cornice);
    }
    if (entry) {
      // Dark inner voussoirs of the entrance recess.
      for (let i = 0; i < divisions; i++) {
        const p = (a, t) => [x + a*Math.cos(t), y + a*Math.sin(t), z + .05];
        const a = i*Math.PI/divisions, b = (i + 1)*Math.PI/divisions;
        facet(0x64594d, p(r - .43, a), p(r, a), p(r, b), p(r - .43, b));
      }
      block(x, y + r + .48, z + .15, 1.1, 1.3, .53, trim);
      // Shadowed inner fan and paired glazed doors below the spring.
      for (let i = 1; i < 6; i++) {
        const t = i*Math.PI/6;
        const p = (r, u) => [x + r*Math.cos(t) + u*Math.sin(t), y + r*Math.sin(t) - u*Math.cos(t), z + .094];
        facet(0x504944, p(.23, .08), p(r - .45, .08), p(r - .45, -.08), p(.23, -.08));
      }
      for (const k of [-1, 1]) {
        panel(x + k*r*.87, y - h*.5, z + .13, .79, h, shade);
        panel(x + k*r*.87, y - h*.5, z + .15, .47, h, trim);
        panel(x + k*r*.25, base + 1.11, z + .16, 3.28, 1.81, 0x4f4136);
        panel(x + k*r*.25, base + 1.11, z + .19, 2.66, 1.26, 0x352f2c);
        panel(x + k*r*.14, base + 1.63, z + .2, .11, .5, highlight);
      }
      // Tablets and leaf-like relief in the arch spandrels.
      for (const k of [-1, 1]) {
        panel(x + 6.33*k, y + 8.47, z + .09, 5.18, .32, cornice);
        for (let i = 0; i<(light ? 2 : 4); i++) {
          const l = x + k*(4.2 + i*1.12), t = y + 8.19 - i*.91;
          const f = k*.48;
          facet(k > 0 ? shade : trim, [l, t, z + .14], [l + f, t - 1.07, z + .23], [l + f, t - .2, z + .39]);
          facet(k < 0 ? shade : trim, [l + f, t - .2, z + .39], [l + f, t - 1.07, z + .23], [l, t, z + .14]);
        }
      }
    } else {
      panel(x, base - .12, z + .15, w + .85, .45, trim);
      for (const k of [-1, 1]) panel(x + k*w*.24, 1.52, z + .2, w*.38, 1.62, glazing);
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

  // Abbreviated raised crests stand in for the sculptural groups. Wing
  // profiles and stepped bases remain distinct against the sky at a distance.
  function crest(x, y, z, size) {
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
    course(x, z, y + size*.68, size*.16, y + size*.98, size*.08, cornice, 5, true);
    if (!light) for (const k of [-1, 1]) {
      course(x + k*.45*size, z, y, .24*size, y + .24*size, .29*size, plaster, 5);
      course(x + k*.45*size, z, y + .24*size, .29*size, y + .59*size, .069*size, cornice, 5, true);
    }
  }

  block(0, parapet/2, 0, 2*core, parapet, 2*core, plaster);
  const rotunda = core - dimensions.colonnade_depth;
  const base = terrace - 3 - dimensions.column_height;
  block(0, (base + parapet)/2, 0, 2*core, base - parapet, 2*core, plaster);
  block(0, (base + terrace)/2, 0, 2*rotunda, terrace - base, 2*rotunda, recess);
  block(0, base, 0, 2*core + .72, .54, 2*core + .72, trim);
  block(0, terrace - 1.5, 0, 2*core, 3, 2*core, plaster);
  block(0, terrace - 2.7, 0, 2*core + .8, .45, 2*core + .8, cornice);
  block(0, terrace, 0, 2*core + .98, .55, 2*core + .98, trim);

  for (let face = 0; face < 4; face++) {
    turn(face*quarter);
    const center = half - wing/2;
    block(center, parapet/2, center, wing, parapet, wing, plaster);
    block(center, 1.4, center, wing + .4, 2.8, wing + .4, cornice);
    block(center, parapet - 1.1, center, wing + 1.2, .7, wing + 1.2, trim);
    block(center, parapet - 1.75, center, wing + .8, .6, wing + .8, cornice);
    block(center, parapet - 2.39, center, wing + .34, .23, wing + .34, shade);
    for (const side of [-1, 1]) {
      const x = side*center;
      for (const offset of [-4.7, 4.7]) arch(x + offset, 3.1, half + .08, 7.32, 13.4);
      for (const offset of [-10.55, 0, 10.55]) {
        block(x + offset, 10.25, half + .25, 1.16, 14.9, .55, trim);
        block(x + offset, parapet + 1.15, half - .5, 1.5, 2.3, 1.5, plaster);
      }
      for (const k of [-1, 1]) {
        const pier = x + k*11.92;
        for (let j = 0; j < 16; j += light ? 2 : 1) panel(pier, 3.8 + j*.86, half + .045, 1.71, .085, shade);
        if (side === 1 || k === 1) flag(x + k*7.45, half - 2.4, parapet + 1.86, k === side);
      }
      crest(x - side*10.55, parapet + 2.22, half - .53, 1.92);
      // Pierced attic panels above the paired windows.
      block(x, parapet + 1.83, half - .55, wing, .33, .9, trim);
      for (let j = 0; j < 10; j++) {
        const q = x+(j - 4.5)*2.03;
        panel(q, parapet + .84, half - .49, 1.84, 1.68, shade);
        panel(q, parapet + .84, half - .45, .26, 1.68, trim);
        if (!light) {
          for (const k of [-1, 1]) facet(trim, [q - .91, parapet + .84 - k*.72, half - .43], [q + .91, parapet + .84 + k*.72, half - .43],
            [q + .91, parapet + 1 + k*.72, half - .43], [q - .91, parapet + 1 - k*.72, half - .43]);
        }
      }
      turn((face - side)*quarter);
      arch(side*(half + core)/2, 3.1, -(half - wing) + .08, 7.32, 13.4);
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
    panel(0, (base + terrace - 3)/2, rotunda + .15, 2*core, dimensions.column_height, recess);
    for (let i = 0; i < 10; i++) {
      const x = i === 0 ? -22 : i === 9 ? 22 : (i - 4.5)*3.79;
      const r = dimensions.column_diameter/2;
      course(x, core - 1.15, base + .38, r*1.08, terrace - 3.6, r*.9, trim, light ? 6 : 9);
      block(x, terrace - 3.41, core - 1.15, 1.94, .88, 1.94, trim);
      block(x, base + .39, core - 1.15, 1.76, .78, 1.76, cornice);
      if (!light) {
        course(x, core - 1.15, base + .75, .86, base + 1, .61, trim, 6);
        course(x, core - 1.15, terrace - 4.28, .57, terrace - 3.8, .95, cornice, 6);
        for (const k of [-1, 1]) {
          panel(x + k*.66, terrace - 3.63, core - .12, .39, .59, shade);
          panel(x + k*.66, terrace - 3.59, core - .07, .24, .34, trim);
        }
      }
    }
    for (const k of [-1, 1]) {
      block(k*17.28, (base + terrace - 3)/2, core - 1.98, 4.2, dimensions.column_height, 3.96, plaster);
      block(k*(core - 1.28), (base + terrace - 3)/2, core - 1.28, 2.56, dimensions.column_height, 2.56, plaster);
    }
    panel(0, base + 7.8, rotunda + .21, 2*rotunda, .18, 0x5b5346);
    panel(0, terrace - 1.73, core + .05, 2*core, .18, shade);
    for (let j = -4; j <= 4; j++) {
      const x = j*3.4;
      block(x, terrace + .94, core - .5, .43, 1.7, .48, plaster);
      panel(x, terrace + 1.92, core - .36, .11, 2.41, bronze);
    }
    block(0, terrace + 1.25, core - .5, 29, .28, .56, trim);
    block(0, terrace + .41, core - .47, 32, .58, .66, plaster);
    if (!light) {
      for (let i = -4; i < 4; i++) {
        const x = i*3.4;
        for (let j = 0; j < 3; j++) {
          const p = (n, h) => [x + n*1.13, terrace + 1.71 - .73*Math.sin(n*Math.PI/3) + h, core - .1];
          facet(cornice, p(j, 0), p(j + 1, 0), p(j + 1, .4), p(j, .4));
        }
      }
    }
    for (const k of [-1, 1]) {
      block(k*17.27, terrace + 1, core - 2.24, 4.9, 2.08, 4.93, plaster);
      crest(k*17.27, terrace + 1.98, core - 1.08, 2.8);
    }
    // Deep lintel mouldings and a broken shadow below the colonnade cornice.
    panel(0, terrace - 3.01, core + .25, 2*core, .21, shade);
    panel(0, terrace - .67, core + .06, 2*core, .44, cornice);
    if (!light) for (let i = -21; i <= 21; i++) panel(i*1.21, terrace - 1, core + .1, .48, .33, trim);
    // Small rounded caps back the corner ornaments on plate 23.
    const corner = core - 6.35;
    course(corner, corner, terrace, 4.05, terrace + 1.85, 4.05, plaster);
    course(corner, corner, terrace + 1.85, 4.09, terrace + 3.21, 3.59, gilt);
    course(corner, corner, terrace + 3.21, 3.59, terrace + 4.35, 2.2, gilt);
    course(corner, corner, terrace + 4.35, 2.2, terrace + 4.89, .47, highlight, 8, true);
  }

  // The drum and dome have eight planar faces. Plate 23 shows four
  // recessed gold fields on each, with broad ribs continuing to the cap.
  turn(0);
  const drum = radius + 1.4;
  course(0, 0, terrace, drum, spring, drum, plaster);
  course(0, 0, spring - 1, drum + .4, spring - .35, drum + .8, cornice);
  course(0, 0, spring - .35, drum + .8, spring + .1, drum + .8, trim, 8, true);
  course(0, 0, spring, radius, spring + 2.1, radius, gilt);
  course(0, 0, spring + 1.94, radius + .3, spring + 2.28, radius + .36, highlight, 8, true);
  const profile = [
    [0, 1], [.16, .977], [.36, .917], [.55, .825], [.65, .745], [.725, .647],
    [.766, .585], [.954, .282], [1, .253],
  ].filter((_, i) => !light || ![1, 3, 5].includes(i));
  const bottom = spring + 2.22, rise = crown - 2.02 - bottom;
  const cs = Math.cos(quarter/4), sn = Math.sin(quarter/4);
  for (let side = 0; side < 8; side++) {
    turn(side*quarter/2);
    function shell([t, r], u, delta = 0) {
      return [u*sn*r*radius, bottom + t*rise, cs*r*radius + delta];
    }
    function ribbon(i, left, right, delta, color) {
      const a = profile[i - 1], b = profile[i];
      facet(color, shell(a, left, delta), shell(a, right, delta), shell(b, right, delta), shell(b, left, delta));
    }
    for (let i = 1; i < profile.length; i++) {
      ribbon(i, -1, 1, 0, gilt);
      const neck = profile[i][0] > .767;
      for (let j = -2; j <= 2; j++) {
        if (neck && Math.abs(j) !== 2) continue;
        const u = j*.5, w = Math.abs(j) === 2 ? .061 : .03;
        ribbon(i, Math.max(-1, u - w), Math.min(1, u + w), .15, highlight);
        if (!light && j < 2) ribbon(i, u + w, u + w + .034, .085, bronze);
      }
      if (profile[i][0] === .766) ribbon(i, -1, 1, .17, highlight);
    }
    const z = drum*cs, mid = terrace + 5.14;
    for (let j = 0; j < 4; j++) {
      const u = (j - 1.5)*.5, x = u*drum*sn;
      panel(x, mid, z + .08, 3.13, 4.2, cornice);
      panel(x, mid, z + .13, 2.79, 3.79, trim);
      const disc = [];
      for (let q = 0; q < 8; q++) disc.push([x + Math.cos(q*quarter/2), mid + Math.sin(q*quarter/2), z + .23]);
      facet(bronze, ...disc);
      // Follow each facet exactly so the small leaf sprays stay on
      // the dome, including the more coarsely sampled Light profile.
      function relief(t, v) {
        const i = profile.findIndex(p => p[0] >= t);
        const [a, ra] = profile[i - 1], [b, rb] = profile[i];
        const r = ra+(t - a)*(rb - ra)/(b - a);
        return shell([t, r], u + v, .18);
      }
      const levels = light ? [.36, .55] : [.36, .46, .55, .65];
      for (const t of levels) {
        for (const k of [-1, 1]) {
          const a = relief(t - .047, 0), b = relief(t - .023, k*.081);
          const d = relief(t + .033, k*.109), e = relief(t + .008, k*.011);
          if (k === 1) facet(highlight, a, b, d, e);
          else facet(bronze, a, e, d, b);
        }
      }
      if (!light) {
        for (let q = 0; q < 3; q++) {
          const end = (i, h) => [u*sn*radius+(i - 1.5)*1.16, spring + 1.87 - Math.sin(i*Math.PI/3)*.95 + h, cs*radius + .16];
          facet(bronze, end(q, 0), end(q + 1, 0), end(q + 1, .29), end(q, .29));
        }
      }
    }
    // Finial silhouettes on the crown.
    const tip = crown - 1.25;
    course(0, 4.85, tip, .36, tip + .75, .58, bronze, 5);
    course(0, 4.85, tip + .75, .58, crown, .094, highlight, 5, true);
    for (const k of [-1, 1]) {
      const a = [k*.45, tip, 4.92], b = [k*1.33, tip + .81, 5.21], d = [k*1.34, tip + .16, 5.16];
      facet(gilt, a, b, d);
      facet(highlight, d, b, a);
    }
  }
  turn(0);
  course(0, 0, crown - 2.03, 4.7, crown - 1.57, 5.11, highlight);
  course(0, 0, crown - 1.57, 5.11, crown - 1.24, 5.19, bronze, 8, true);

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
  const groundLevel = Math.min(...spec.footprints[0].pts.map(([e, n]) => ground(e, n)));
  mesh.position.set(spec.e, groundLevel - 0.04, -spec.n);
  mesh.receiveShadow = true;
  return [mesh];
}
