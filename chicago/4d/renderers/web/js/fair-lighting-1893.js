// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-lighting-1893.js — the World's Columbian Exposition after dark (T-4416).
 *
 * The owner, 2026-12-18: "No sound and no night lighting for 1893 at all." Until now only the two
 * electric fountains played at night (grand-basin-1893.js); the arc posts, the buildings and the
 * Basin stood dark. This layer draws the illumination as the period accounts give it:
 *
 *   arc posts    1,434 outside arc lamps "operated nightly", on posts about 75 ft apart along the
 *                walks (Barrett, Electricity at the Columbian Exposition, 1894, pp. 29-31): every
 *                drawn lamp post (fair_furnishings 'lantern', 'globe') burns, a white arc globe and a
 *                pool on the walk below.
 *   cornices     incandescent lamps outlining the cornices of the palaces round the Court of Honor
 *                (Barrett p. 7: Administration exterior 1,824 lamps; Machinery Hall east and north
 *                cornices 400 and 545; Agricultural Building north and west 511 and 275; Mines 196;
 *                Manufactures cornice; Music Hall and Casino 4,368), the Administration dome "in lines
 *                of brightness curving to its radiance-crowned summit" (Lanneau 1893): its eight ribs,
 *                drum, rail and corona.
 *   the Basin    a line of lamps at the foot of the Basin's balustrade, doubled in the water (Barrett
 *                p. 7, "Main Basin (Decorative) 6212"; Lanneau, "a line of lights around the base of the
 *                Basin's balustrade").
 *   the Midway   "the glare of lights" (Report of the President, 1898, p. 248): a string of lamps along
 *                the Midway fronts (1,947 incandescent and 253 arc lamps for Midway concessionaires,
 *                Barrett p. 9). Which fronts and where the strings hung is ours.
 *   searchlights the great Schuckert projector at the north-west corner of the Manufactures middle roof,
 *                230 ft up, three more Schuckert lights on that roof, General Electric's 60-inch on the
 *                Colonnade's middle roof, and the small tinted lights on the Casino, the Music Hall and
 *                the north-west corner of the Agricultural Building, "drilled to play the colors in
 *                harmony with the colors in the electric fountains" (Barrett pp. 27-28, 63-64).
 *   Ferris Wheel T-4428: "two outer circles, one on each side, 250 feet in diameter, carrying 360 lamps",
 *                two circles of 170 ft "carrying 200 lamps each", "twelve radial arms - six on each side",
 *                "a large star near the axle on each side and a spiral of lamps around the axle, together
 *                using 210 lamps": 1,540 16-c.p. lamps on the wheel, "eighteen inches apart", "at an angle
 *                of 45 degrees just within the outer rim". The two pillars' four stanchions each lit "from
 *                the ground up", the connecting arches at the bottom with "two rows of lamps", and "three
 *                braces at equal intervals up the pillar" (Barrett pp. 19-21). Lit from the wheel's
 *                opening, 21 June. The star's shape, the spiral's turns and the arms' lamp counts are ours.
 *
 * WHEN: the park was "practically closed at nightfall" in early May, "occasionally kept open in the
 * evening" later in May, and "kept open every evening" from June (Report of the President, printed
 * pp. 246-247); the search-lights were "operated on every open evening" (Barrett p. 455). So the
 * illumination burns from 1 June, after the sun is 3 degrees down (as the electric fountains already
 * did), until 23:00 (`ILLUMINATION_1893`). Lamp spacing, colours, which faces carry lamps beyond
 * Barrett's list, the beams' sweep and the Midway strings are reconstructed (L-1893-illumination-4416).
 *
 * Priced for a phone: every lamp is one point of one draw, the posts one instanced draw, the beams one;
 * all hidden by day, so the day frame is unchanged.
 *
 * T-4622 (the walkthrough audit, 2026-12-24): the Basin's line runs along its balustrades (it was
 * laid across them, in dashes), the arc lamps' pools are drawn on the walks (the walks' polygon
 * offset hid them) and a glass roof shows its lamps and bars instead of an even sheet of light
 * (HALL_GLOW, ARC_POOL; L-1893-night-glass-4622).
 */
import * as THREE from 'three';
import {poolVertex, poolFragment} from './fair-lamp-pools.js';
import { reducedMotion } from './motion.js';
import { peristyleLampLines } from './peristyle-frame-1893.js';
import { administrationLampLines } from './administration-building-1893.js';
import { FERRIS_FRAME, ferrisPost } from './ferris-wheel-1893.js';
import { GIRDER, TOWER } from './ferris-steel-1893.js';

/**
 * T-4441: the lamps inside the halls, seen through their windows and glass roofs after dark. Barrett
 * pp. 36-39 gives each hall's evening arc lights and the floor each one lit ("square feet per light"):
 * Transportation 291 at 1,296; Agriculture 416 at 1,684; Manufactures 414 in the nave at 1,048 and 714
 * on the side floors and galleries at 1,687-1,828, with 70 in the loggias; Horticulture 186 at 951;
 * Mines 174 at 1,964; Fisheries 40 at 1,910; Machinery Hall 326 at 1,505; the Illinois Building 60 at
 * 898; Forestry 50 at 1,483; Leather 69 at 1,712; Anthropology 77 at 1,743; and Electricity 700 arcs
 * of 2,000 c.p. Incandescent service lighting (pp. 7-10): the Woman's Building's three floors, the Fine
 * Arts galleries (14.9 sq ft a lamp in the large gallery, "the most brilliant"), the Government
 * Building and the Music Hall and Casino, at the standard 40 sq ft to a 16-c.p. lamp. Every other
 * building had its share of the totals for the States, foreign governments and concessionaires
 * (p. 9). `k` is how bright a hall's glass glows, from those figures (1,300 sq ft a light = 1); the
 * glow's colour and the scale are ours (L-1893-hall-lamps-4441).
 */
const ARC_HALL = (sqft) => Math.max(0.6, Math.min(1.4, 1300 / sqft));
export const HALL_LAMPS_1893 = Object.freeze({
  transportation_building: ARC_HALL(1296), agriculture_hall: ARC_HALL(1684), manufactures_liberal_arts: ARC_HALL(1300),
  horticulture: ARC_HALL(951), mines_mining: ARC_HALL(1964), fisheries: ARC_HALL(1910), machinery_hall: ARC_HALL(1505),
  illinois_building: ARC_HALL(898), forestry_building: ARC_HALL(1483), leather_exhibit: ARC_HALL(1712),
  anthropology: ARC_HALL(1743), electricity_building: 1.4,
  womans_building: 1, palace_fine_arts: 1.3, us_government: 1, exposition_music_hall: 1, exposition_casino: 1,
});
/** Any other building's glass: its share of the States', foreign and concessionaires' lamps. */
export const HALL_LAMPS_OTHER = 0.4;

/**
 * Where the halls glow: each listed building's footprint as a box in world x/z with its `k`, and the
 * glass roofs (parts styled 'glass') as boxes with the height band their glazing spans.
 */
export function hallGlowZones(doc, ground) {
  const halls = [], roofs = [];
  for (const d of doc?.fair_districts ?? []) for (const b of d.buildings ?? []) {
    const k = HALL_LAMPS_1893[b.id];
    if (k == null) continue;
    const pts = b.parts.flatMap((p) => p.pts);
    const es = pts.map((p) => p[0]), ns = pts.map((p) => p[1]);
    halls.push([Math.min(...es) - 1.5, -Math.max(...ns) - 1.5, Math.max(...es) + 1.5, -Math.min(...ns) + 1.5, k]);
    const datum = Math.max(...pts.map(([e, n]) => ground(e, n)));
    for (const part of b.parts) {
      if (part.style !== 'glass') continue;
      const pe = part.pts.map((p) => p[0]), pn = part.pts.map((p) => p[1]);
      roofs.push([Math.min(...pe) - .5, -Math.max(...pn) - .5, Math.max(...pe) + .5, -Math.min(...pn) + .5,
        datum + part.height_m * 0.66, datum + part.height_m + 1, k]);
    }
  }
  return { halls, roofs };
}

/**
 * T-4622: how a hall's glass glows. A glass roof: `between` everywhere and `under` more right over a
 * lamp, the lamps `lamp_m` apart (Barrett's 1,048 to 1,964 sq ft a light is one to every 10 to 13 m),
 * glazing bars every `bar_m`. A window: `window` (it was 0.3, which the night's exposure took to
 * flat white), brighter by `rise` toward its head, and by `bays` from one
 * bay of `bay_m` to the next. The mean roof glow is about a fifth of the even 0.1 it replaces.
 * The levels, the bars' spacing and the windows' unevenness are ours (L-1893-night-glass-4622).
 */
export const HALL_GLOW = Object.freeze({ window: 0.22, between: 0.007, under: 0.11, lamp_m: 11, spot: 30, bar_m: 2.4, rise: 0.3, bays: 0.5, bay_m: 7.3 });

/**
 * Let the halls' window glass (the first 112 x 256 atlas texels and door lights) and glass roofs
 * glow at night with `on`. Patches the fair districts' material in place, once.
 */
const hallPatched = new WeakSet();
export function patchHallGlow(material, zones, on) {
  if (!material || hallPatched.has(material) || !zones.halls.length) return false;
  hallPatched.add(material);
  const H = zones.halls.length, R = Math.max(1, zones.roofs.length);
  const box = zones.halls.map(([a, b, c, d]) => new THREE.Vector4(a, b, c, d));
  const kk = zones.halls.map((h) => h[4]);
  const rbox = zones.roofs.length ? zones.roofs.map(([a, b, c, d]) => new THREE.Vector4(a, b, c, d)) : [new THREE.Vector4(0, 0, -1, -1)];
  const ry = zones.roofs.length ? zones.roofs.map(([, , , , y0, y1, k]) => new THREE.Vector3(y0, y1, k)) : [new THREE.Vector3(0, -1, 0)];
  const prior = material.onBeforeCompile, stable = material.customProgramCacheKey();
  material.customProgramCacheKey = () => stable + '|1893-hall-glow-4-' + H + '-' + R + ':opening';
  material.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer);
    Object.assign(shader.uniforms, { uHallOn: on, uHallBox: { value: box }, uHallK: { value: kk }, uRoofBox: { value: rbox }, uRoofY: { value: ry } });
    shader.vertexShader = 'varying vec3 vHallWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vHallWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    const hook = '#include <emissivemap_fragment>';
    shader.fragmentShader = `#define HALL_COUNT ${H}\n#define ROOF_COUNT ${R}\nvarying vec3 vHallWorld;\nuniform float uHallOn;\n`
      + `uniform vec4 uHallBox[HALL_COUNT];\nuniform float uHallK[HALL_COUNT];\nuniform vec4 uRoofBox[ROOF_COUNT];\nuniform vec3 uRoofY[ROOF_COUNT];\n`
      + shader.fragmentShader.replace(hook, hook + `
    if (uHallOn > 0.) {
      float hallGlow = 0.;
      #ifdef USE_MAP
      // T-4857. The postal pictures extend the 256-square sheet to 768 x 512.
      // The transformed UV already includes the repeat. Read the actual opening
      // strip so the door leaves and postal pictures do not light up like glass.
      vec2 opening = vMapUv * vec2(textureSize(map, 0));
      vec2 span = max(fwidth(opening), vec2(.01));
      if (opening.x >= 0. && opening.x < 224. && opening.y >= 0. && opening.y <= 256.) {
        float k = ${HALL_LAMPS_OTHER.toFixed(2)};
        for (int i = 0; i < HALL_COUNT; i++) {
          vec4 b = uHallBox[i];
          if (vHallWorld.x > b.x && vHallWorld.x < b.z && vHallWorld.z > b.y && vHallWorld.z < b.w) k = uHallK[i];
        }
        // Match openingAtlas and the daytime hall finish. A door has two
        // lights above the kick panel, a window three across its full height.
        bool door = opening.x >= 112.;
        if (door) opening.x -= 112.;
        float glass = door ? .52 * smoothstep(62. - span.y, 65. + span.y, opening.y) : 1.;
        vec2 pitch = vec2(door ? 56. : 112. / 3., 40.);
        vec2 cell = abs(mod(opening - vec2(0., 1.) + .5 * pitch, pitch) - .5 * pitch);
        vec2 edge = min(opening - vec2(4., 5.), vec2(108., 250.) - opening);
        vec2 clear = smoothstep(-span, span, min(edge, cell - vec2(1.5, 1.)));
        // Shade the reveals. The lamp is high, the strongest light a little
        // above centre. At a distance let the bars soften into the mean.
        vec2 uv = opening / vec2(112., 256.);
        vec2 lamp = (uv - vec2(.5, .64)) * vec2(2., 1.8);
        float reach = 1.38 / (1. + 1.7 * dot(lamp, lamp));
        float detail = 1. - smoothstep(8., 30., max(span.x, span.y * .5));
        hallGlow = ${HALL_GLOW.window.toFixed(2)} * k * glass * mix(.68, clear.x * clear.y * reach, detail);
        // T-4622: not one even sheet of light. The arcs hang high, so a tall window is brighter
        // toward its head, and one bay is nearer a lamp than the next.
        float bay = (vHallWorld.x + vHallWorld.z) / ${HALL_GLOW.bay_m.toFixed(1)};
        hallGlow *= (${(1 - HALL_GLOW.rise).toFixed(2)} + ${HALL_GLOW.rise.toFixed(2)} * 2. * uv.y)
          * (${(1 - HALL_GLOW.bays / 2).toFixed(2)} + ${HALL_GLOW.bays.toFixed(2)} * (.5 + .5 * sin(bay * 3.14159)));
      }
      #endif
      // T-4622 (audit 93-90, "the whole roofs glow as flat cream slabs"): a glass roof at night is
      // dark glass in its bars with the arc lamps showing under it, one to every eleven metres or
      // so, and a faint light between them. Only the faces that look up are roof.
      float roofUp = dot(normal, viewMatrix[1].xyz);
      vec2 px = fwidth(vHallWorld.xz);
      for (int i = 0; i < ROOF_COUNT; i++) {
        vec4 b = uRoofBox[i]; vec3 y = uRoofY[i];
        if (vHallWorld.x > b.x && vHallWorld.x < b.z && vHallWorld.z > b.y && vHallWorld.z < b.w && vHallWorld.y > y.x && vHallWorld.y < y.y) {
          vec2 cell = fract(vHallWorld.xz / ${HALL_GLOW.lamp_m.toFixed(1)} + .5) - .5;
          float lamp = exp(-dot(cell, cell) * ${HALL_GLOW.spot.toFixed(1)});
          vec2 pane = abs(fract(vHallWorld.xz / ${HALL_GLOW.bar_m.toFixed(1)}) - .5) * ${HALL_GLOW.bar_m.toFixed(1)};
          vec2 inBar = smoothstep(vec2(${(HALL_GLOW.bar_m / 2 - 0.09).toFixed(2)}) - px, vec2(${(HALL_GLOW.bar_m / 2 - 0.09).toFixed(2)}) + px, pane);
          // past the distance where a bar is a pixel wide the bars fade to their share of the glass
          float bars = mix(max(inBar.x, inBar.y), ${(2 * 0.18 / HALL_GLOW.bar_m).toFixed(3)}, clamp(max(px.x, px.y) / .5, 0., 1.));
          float roof = (${HALL_GLOW.between.toFixed(3)} + ${HALL_GLOW.under.toFixed(3)} * lamp) * (1. - .75 * bars) * smoothstep(.12, .35, roofUp);
          hallGlow = max(hallGlow, roof * y.z);
        }
      }
      totalEmissiveRadiance += vec3(1., .8, .55) * hallGlow * uHallOn;
    }`);
  };
  material.needsUpdate = true;
  return true;
}

/** When the fair is lit: from 1 June, sun 3 degrees down, until 23:00 (see the header). */
export const ILLUMINATION_1893 = Object.freeze({ from: '1893-06-01', to: '1893-10-30', sunBelowDeg: -3, start: '16:00', end: '23:00' });

/** Whether the 1893 illumination burns at sun elevation `sun` (deg), local time `hhmm`, on `date`. */
export function illuminatedAt(sun, hhmm, date = null) {
  if (!Number.isFinite(sun) || typeof hhmm !== 'string') return false;
  const day = typeof date === 'string' ? date.slice(0, 10) : null;
  if (day && /^1893-/.test(day) && (day < ILLUMINATION_1893.from || day > ILLUMINATION_1893.to)) return false;
  return sun < ILLUMINATION_1893.sunBelowDeg && hhmm >= ILLUMINATION_1893.start && hhmm < ILLUMINATION_1893.end;
}

/** Lamp spacing along a cornice, metres. Barrett's 511 lamps on Agriculture's ~245 m north cornice
 *  is about one lamp to 0.48 m. */
export const LAMP_STEP = Object.freeze({ cornice: 0.5, dome: 0.55, basin: 0.32, midway: 1.1 });

/** Colours (linear, pre-multiplied into additive light). Incandescent carbon filament lamps are warm;
 *  the open arcs a violet-white. */
const WARM = [1.0, 0.62, 0.26], ARC = [0.82, 0.86, 1.0];

/**
 * Which cornices are lit, as the face of the building's main block (`parts[0]`) that looks most
 * toward each target point [e, n]: Barrett's "east cornice", "north cornice" and so on, named here by
 * what they face. `all: true` lights every face. Custom cornices supply their own world lines.
 */
export const CORNICES = Object.freeze({
  machinery_hall: { toward: [[4760, -12040], [4930, -12150]] },      // north (the Court), east (the canal)
  agriculture_hall: { toward: [[5050, -11930], [4905, -12090]] },    // north (the Basin), west (the canal)
  mines_mining: { toward: [[4705, -11990]] },                         // the Administration plaza
  electricity_building: { toward: [[4715, -12030]], plus: [[4790, -11760]] }, // the plaza, the North Canal
  manufactures_liberal_arts: { toward: [[5010, -11905], [4790, -11760]] }, // the Basin, the North Canal
  exposition_music_hall: { all: true },
  exposition_casino: { all: true },
  peristyle: { lines: peristyleLampLines },
});

const finite = Number.isFinite;

/** Points every `step` metres along a 3D polyline [[x,y,z], ...] (not closed). */
export function along(points, step) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

function centroid(pts) {
  let e = 0, n = 0;
  for (const [x, y] of pts) { e += x; n += y; }
  return [e / pts.length, n / pts.length];
}

/** The edges of a plan polygon [[e,n]...] with their outward normals. */
function edges(pts) {
  const [ce, cn] = centroid(pts), out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
    if (!(len > 0.5)) continue;
    let ue = dn / len, un = -de / len;
    const me = (a[0] + b[0]) / 2, mn = (a[1] + b[1]) / 2;
    if ((me - ce) * ue + (mn - cn) * un < 0) { ue = -ue; un = -un; }
    out.push({ a, b, len, ue, un, me, mn });
  }
  return out;
}

/** The face of `pts` that looks most toward [e, n]. */
export function faceToward(pts, [e, n]) {
  let best = null, score = -Infinity;
  for (const f of edges(pts)) {
    const de = e - f.me, dn = n - f.mn, d = Math.hypot(de, dn) || 1;
    const s = (de * f.ue + dn * f.un) / d;
    if (s > score) { score = s; best = f; }
  }
  return best;
}

/** The direction a balustrade (or any wide furnishing) of this bearing runs, as [east, north]. */
export function balustradeRun(bearingDeg) {
  const a = bearingDeg * Math.PI / 180;
  return [Math.cos(a), -Math.sin(a)];
}

/**
 * The lamp positions, world [x, y, z] (y up, z = -n), and a tint per lamp. Pure but for `ground`.
 * `doc` is the 1893 context document; `ground(e, n)` the ground height.
 */
export function illuminationLamps(doc, ground, standing = null) {
  // The furnishings as they stand: on the Grand Basin's quay where the scene builds it (`standing`).
  const rows = standing?.rows ?? doc?.fair_furnishings ?? [], stand = standing?.ground ?? ground;
  const lamps = [], tints = [], groups = {};
  const add = (group, pts, tint) => {
    for (const p of pts) { lamps.push(p); tints.push(tint); }
    groups[group] = (groups[group] ?? 0) + pts.length;
  };
  const buildings = new Map();
  for (const d of doc?.fair_districts ?? []) for (const b of d.buildings ?? []) buildings.set(b.id, b);
  // Cornices round the Court.
  for (const [id, spec] of Object.entries(CORNICES)) {
    const b = buildings.get(id);
    if (!b?.parts?.length) continue;
    if (spec.lines) {
      for (const line of spec.lines(b, ground)) add(`cornice:${id}`, along(line, LAMP_STEP.cornice), WARM);
      continue;
    }
    const parts = spec.all ? b.parts.filter((p) => p.style === 'hall' && !finite(p.base_m)) : [b.parts[0]];
    for (const part of parts) {
      const pts = part.pts, base = Math.min(...pts.map(([e, n]) => ground(e, n)));
      const y = base + part.height_m + 0.15;
      const faces = spec.all ? edges(pts) : [...(spec.toward ?? []), ...(spec.plus ?? [])].map((t) => faceToward(pts, t)).filter(Boolean);
      const seen = new Set();
      for (const f of faces) {
        const key = `${f.me.toFixed(1)},${f.mn.toFixed(1)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // A little proud of the wall, so the line sits on the cornice's lip and not inside it.
        const o = 0.35;
        add(`cornice:${id}`, along([[f.a[0] + f.ue * o, y, -(f.a[1] + f.un * o)], [f.b[0] + f.ue * o, y, -(f.b[1] + f.un * o)]], LAMP_STEP.cornice), WARM);
      }
    }
  }
  // The Administration Building: its lower cornice, dome ribs, drum, rail and corona.
  const admin = doc?.fair_landmark;
  if (admin?.dimensions_m && admin.footprints?.[0]?.pts) {
    const pts = admin.footprints[0].pts, base = Math.min(...pts.map(([e, n]) => ground(e, n))) - 0.04;
    const y = base + admin.dimensions_m.lower_stage + 0.15;
    for (const f of edges(pts)) add('administration', along([[f.a[0] + f.ue * .35, y, -(f.a[1] + f.un * .35)], [f.b[0] + f.ue * .35, y, -(f.b[1] + f.un * .35)]], LAMP_STEP.cornice), WARM);
    const phi = -admin.bearing_deg * Math.PI / 180, c = Math.cos(phi), s = Math.sin(phi);
    for (const line of administrationLampLines(admin)) {
      const world = line.map(([x, yy, z]) => [admin.e + x * c + z * s, base + yy, -admin.n + (-x * s + z * c)]);
      add('administration', along(world, LAMP_STEP.dome), WARM);
    }
  }
  // The Basin: the foot of its balustrade on the water's side, inside the Court.
  const sites = doc?.fair_basin?.sites ?? [];
  const site = (m) => sites.find((x) => x.model === m);
  const west = site('columbia'), east = site('republic');
  if (west && east) {
    const ax = [west.e, west.n], bx = [east.e, east.n];
    const nearestAxis = (e, n) => {
      const de = bx[0] - ax[0], dn = bx[1] - ax[1], t = Math.max(0, Math.min(1, ((e - ax[0]) * de + (n - ax[1]) * dn) / (de * de + dn * dn)));
      return [ax[0] + de * t, ax[1] + dn * t];
    };
    // On the masonry quay the line follows the wall itself, under its coping (`standing.lampLine`).
    for (const line of standing?.lampLine ?? []) add('basin', along(line, LAMP_STEP.basin), WARM);
    for (const row of standing?.lampLine ? [] : rows) {
      if (row[0] !== 'balustrade') continue;
      const [, e, n, , bearing, , length, depth] = row;
      const [qe, qn] = nearestAxis(e, n);
      if (Math.hypot(qe - e, qn - n) > 85) continue; // the Basin's banks, not the lagoons'
      // T-4622: a furnishing's length lies across its bearing (fair-furnishings.js turns the
      // piece's long axis by -bearing about the vertical: east cos, north -sin). The line was laid
      // along the bearing instead, so every six-metre length of lamps crossed its balustrade.
      const [te, tn] = balustradeRun(bearing);
      let ue = tn, un = -te;
      if ((qe - e) * ue + (qn - n) * un < 0) { ue = -ue; un = -un; }
      const off = (depth ?? 0.42) / 2 + 0.06, h = Math.max(stand(e, n), (doc.fair_basin.water_m ?? 0) + 1.0) + 0.12;
      const half = (length ?? 6) / 2;
      const p0 = [e - te * half + ue * off, h, -(n - tn * half + un * off)];
      const p1 = [e + te * half + ue * off, h, -(n + tn * half + un * off)];
      add('basin', along([p0, p1], LAMP_STEP.basin), WARM);
    }
  }
  // The Midway's fronts: the face of each Midway concession looking onto the Plaisance's middle.
  const MIDWAY_N = -11110;
  for (const [id, b] of buildings) {
    if (!/^midway_\d+$/.test(id) || !b.parts?.[0]?.pts) continue;
    const part = b.parts[0], [ce] = centroid(part.pts);
    const f = faceToward(part.pts, [ce, MIDWAY_N]);
    if (!f || Math.abs(f.mn - MIDWAY_N) > 90) continue;
    const base = Math.min(...part.pts.map(([e, n]) => ground(e, n)));
    const y = base + Math.min(part.height_m ?? 6, 9) - 0.6;
    add('midway', along([[f.a[0] + f.ue * .3, y, -(f.a[1] + f.un * .3)], [f.b[0] + f.ue * .3, y, -(f.b[1] + f.un * .3)]], LAMP_STEP.midway), WARM);
  }
  return { lamps, tints, groups };
}

/**
 * The searchlights: where each stands (e, n, up from the ground) and what it does. `home` is the
 * bearing its sweep centres on, `tint` true for the small lights that play colours with the fountains.
 * Heights: Barrett p. 63 gives 230 ft (70.1 m) for the great light; it stands on the lantern's corner
 * as the photographs measure it, 67.2 m up. The rest stand on the roofs drawn.
 */
export function searchlightSites(doc, ground) {
  const buildings = new Map();
  for (const d of doc?.fair_districts ?? []) for (const b of d.buildings ?? []) buildings.set(b.id, b);
  const out = [];
  const top = (id, pick, inset = 0) => {
    const b = buildings.get(id); if (!b) return null;
    const part = b.parts.find(pick) ?? b.parts[0];
    const base = Math.min(...part.pts.map(([e, n]) => ground(e, n)));
    return { part, base };
  };
  const man = top('manufactures_liberal_arts', (p) => p.style === 'glass');
  if (man) {
    const pts = man.part.pts, [ce, cn] = centroid(pts);
    // The north-west corner: the corner farthest north-west of the middle roof.
    const nw = pts.reduce((best, p) => (p[1] - p[0] > best[1] - best[0] ? p : best), pts[0]);
    const inward = (p, k) => [p[0] + (ce - p[0]) * k, p[1] + (cn - p[1]) * k];
    const [e0, n0] = inward(nw, 0.04);
    out.push({ id: 'manufactures-great', e: e0, n: n0, y: man.base + 67.2, length: 2400, width: 1.6, power: 1, home: 250, sweep: 70, speed: 0.045 });
    // The three other Schuckert lights on the middle roof: at its other corners.
    let k = 0;
    for (const p of pts) {
      if (p === nw) continue;
      const [e, n] = inward(p, 0.05);
      out.push({ id: `manufactures-${++k}`, e, n, y: man.base + man.part.height_m + 1.5, length: 1500, width: 1.0, power: .62,
        home: [215, 160, 300][k - 1] ?? 200, sweep: 55, speed: 0.06 + 0.012 * k });
    }
  }
  const col = top('agricultural_colonnade', (p) => p.style === 'hall');
  if (col) {
    const [e, n] = centroid(col.part.pts);
    out.push({ id: 'colonnade-ge-60in', e, n, y: col.base + col.part.height_m + 3.2, length: 2000, width: 1.5, power: .9, home: 320, sweep: 80, speed: 0.05 });
  }
  // The small tinted lights, aimed on the Court and its fountains.
  const aims = { casino: null, music: null, agri: null };
  for (const [id, key] of [['exposition_casino', 'casino'], ['exposition_music_hall', 'music']]) {
    const t = top(id, (p) => p.style !== 'hall');
    if (t) { const [e, n] = centroid(t.part.pts); aims[key] = { e, n, y: t.base + t.part.height_m + 1 }; }
  }
  const agri = top('agriculture_hall', (p) => p.style === 'hall');
  if (agri) {
    const pts = agri.part.pts, nw = pts.reduce((best, p) => (p[1] - p[0] > best[1] - best[0] ? p : best), pts[0]);
    aims.agri = { e: nw[0], n: nw[1], y: agri.base + agri.part.height_m + 1.2 };
  }
  for (const [key, a] of Object.entries(aims)) {
    if (!a) continue;
    out.push({ id: `court-${key}`, ...a, length: 520, width: .55, power: .5, tint: true, aim: true });
  }
  return out;
}

/** T-4428: the Ferris Wheel's lamps burn from its opening (Report: the wheel opened 21 June 1893). */
export const FERRIS_LIT_FROM = '1893-06-21';
/** Barrett's lamp spacing on the wheel's ironwork: "as nearly as possible eighteen inches apart". */
export const FERRIS_LAMP_STEP = 18 * 0.0254;

/**
 * The Ferris Wheel's lamps (Barrett pp. 19-21; see the header). `wheel`: points in the wheel's own turning
 * frame (metres from the axle's middle: x east, y up, z the axle), so they turn with it; `station`: the
 * pillars' points in the station's frame (from the wheel's base, as ferris-wheel-1893.js draws them).
 * `counts` by part. Light detail keeps every other lamp.
 */
export function ferrisWheelLamps(detail = 'full') {
  const { rim, inside, side } = FERRIS_FRAME;
  const wheel = [], station = [], counts = {};
  const keep = detail === 'light' ? 2 : 1;
  const add = (list, key, pts) => { counts[key] = (counts[key] ?? 0) + pts.length; pts.forEach((p, i) => { if (i % keep === 0) list.push(p); }); };
  const ring = (r, k, z, phase = 0) => Array.from({ length: k }, (_, i) => {
    const a = phase + (i / k) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r, z];
  });
  // Set at 45 degrees on the faces of the trusses, a hand's breadth outside them.
  for (const sign of [-1, 1]) {
    const z = sign * (side + 0.36);
    add(wheel, 'outer', ring(rim - 0.35, 360, z));
    add(wheel, 'inner', ring(inside, 200, z));
    // Six arms joining the circles: 210 lamps over the twelve (17 or 18 each).
    for (let j = 0; j < 6; j++) {
      const a = (6 * j + 0.5) * (2 * Math.PI / FERRIS_FRAME.cars), k = sign < 0 ? 18 : 17;
      add(wheel, 'arms', Array.from({ length: k }, (_, i) => {
        const r = inside + (rim - 0.35 - inside) * (i + 1) / (k + 1);
        return [Math.sin(a) * r, Math.cos(a) * r, z];
      }));
    }
    // The star near the axle: six points, 72 lamps on its outline, outside the hub's 16 ft flange.
    const star = [];
    for (let j = 0; j < 12; j++) {
      const a0 = j * Math.PI / 6, a1 = (j + 1) * Math.PI / 6, r0 = j % 2 ? 4.2 : 8.4, r1 = j % 2 ? 8.4 : 4.2;
      for (let i = 0; i < 6; i++) {
        const f = i / 6, a = a0 + (a1 - a0) * f, r = r0 + (r1 - r0) * f;
        star.push([Math.sin(a) * r, Math.cos(a) * r, z + sign * 0.2]);
      }
    }
    add(wheel, 'star', star);
  }
  // The spiral round the axle, between the two faces: 66 lamps, four turns.
  add(wheel, 'spiral', Array.from({ length: 66 }, (_, i) => {
    const f = i / 65, a = f * 8 * Math.PI, r = 2.9;
    return [Math.sin(a) * r, Math.cos(a) * r, -side + 2 * side * f];
  }));
  // The pillars: four stanchions each, lit from the ground to the bearing, the arches at the bottom in
  // two rows, three braces at equal heights.
  const line = (a, b) => {
    const k = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / FERRIS_LAMP_STEP));
    return Array.from({ length: k + 1 }, (_, i) => a.map((v, c) => v + (b[c] - v) * i / k));
  };
  const out = (p, sign) => [p[0], p[1], p[2] + sign * 0.35];
  for (const sign of [-1, 1]) {
    for (const xSide of [-1, 1]) for (const outer of [0, 1]) {
      add(station, 'pillars', line(ferrisPost(sign, xSide, outer, 0.01), ferrisPost(sign, xSide, outer, 0.985)).map((p) => out(p, sign)));
    }
    // along the arch and along the pitched top of each base girder, on both faces
    for (const outer of [0, 1]) for (const edge of [(u) => GIRDER.arch(u) + 0.25, (u) => GIRDER.top(u) - 0.2]) {
      const k = 24, at = (i) => { const u = (i / k * 2 - 1) * 0.93, y = edge(u), p = ferrisPost(sign, 1, outer, y / (140 * 0.3048)); return [p[0] * u, y, p[2] + sign * 0.35]; };
      add(station, 'arches', Array.from({ length: k + 1 }, (_, i) => at(i)));
    }
    for (const t of TOWER.rings) for (const outer of [0, 1]) {
      add(station, 'braces', line(ferrisPost(sign, -1, outer, t), ferrisPost(sign, 1, outer, t)).map((p) => out(p, sign)));
    }
  }
  return { wheel, station, counts };
}

const POST_KINDS = new Set(['lantern', 'globe']);
/**
 * T-4622: the pool of light an arc lamp throws on the walk. Its radius is `reach` times the post's
 * height, at most `most_m` (a 2,000 c.p. arc on a post of 6 m lights the ground usefully to about
 * twice its height: the posts stood about 75 ft, 23 m, apart, so the pools nearly meet along a
 * walk); `bright` at the foot, falling by `fall`; `offset` is the polygon offset that lays it on
 * the walk. The reach and the brightness are ours.
 */
export const ARC_POOL = Object.freeze({ reach: 2.1, most_m: 13, bright: 0.3, fall: 1.7, offset: -6 });

/**
 * Build the layer. Returns { meshes, update(dt, sun, hhmm, date, camera), state }.
 */
export function createFairIllumination1893({ doc, ground, detail = 'full', confidence = null, fountainTargets = [], bridgeLamps = [], ferris = null,
  extraLamps = null, extraSearchlights = [], hallMaterials = [], standing = null }) {
  const light = detail === 'light';
  const on = { value: 0 };
  const meshes = [];
  // T-4441: the lamps inside the halls, through their windows and glass roofs.
  const hallZones = hallGlowZones(doc, ground);
  let hallGlass = 0;
  for (const m of new Set(hallMaterials)) if (patchHallGlow(m, hallZones, on)) hallGlass++;
  // The lamps: one Points draw.
  // The Basin's balustrades and the posts beside them stand on its masonry quay (basin-quay-1893.js,
  // T-4612), a pace nearer the water and up on its terrace; `standing` is { rows, ground } as the
  // scene set them there. Without it the Basin's lamp line and those posts' glare lay under the terrace.
  const { lamps, tints, groups } = illuminationLamps(doc, ground, standing);
  const stand = standing?.ground ?? ground;
  const keep = light ? lamps.filter((_, i) => i % 2 === 0) : lamps;
  const keepTint = light ? tints.filter((_, i) => i % 2 === 0) : tints;
  // T-4441: lamps the scene draws elsewhere (the Wooded Island's posts), each with its own glass's tint;
  // every one kept at every detail, since each has its post.
  // (T-4441 also: the battleship Illinois's Ardois lanterns; one set or a list of them.)
  // A set with `signal(clock)` changes its lamps' tints as it goes (the Illinois's Ardois lanterns
  // spelling their messages; a dark lamp's tint is black).
  const signalling = [];
  for (const set of [extraLamps ?? []].flat()) {
    if (typeof set.signal === 'function' && set.lamps?.length) signalling.push({ start: keep.length, set });
    for (const [i, p] of (set.lamps ?? []).entries()) { keep.push(p); keepTint.push(set.tints?.[i] ?? WARM); }
    if (set.lamps?.length) groups[set.group ?? 'extra'] = (groups[set.group ?? 'extra'] ?? 0) + set.lamps.length;
  }
  const scale = { value: 600 };
  let lampTint = null, signalClock = 0;
  function signal(dt) {
    if (!lampTint || !signalling.length) return;
    signalClock += Math.min(dt || 0, .1);
    for (const { start, set } of signalling) {
      set.signal(signalClock).forEach((c, i) => lampTint.setXYZ(start + i, c[0], c[1], c[2]));
    }
    lampTint.needsUpdate = true;
  }
  function lampMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { uOn: on, uScale: scale },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec3 aTint;
        uniform float uScale;
        varying vec3 vTint;
        varying float vK;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv;
          float px = .6 * uScale / max(1., -mv.z);
          // Far lamps stay a fine point of light, dimmer, never a blob.
          vK = clamp(px / 2.2, .45, 1.);
          gl_PointSize = clamp(px * 2.4, 2.6, 26.);
          vTint = aTint;
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn;
        varying vec3 vTint;
        varying float vK;
        void main() {
          #include <clipping_planes_fragment>
          // A lamp put out (an Ardois lamp between figures) has a black tint: no glow, no white core.
          if (vTint.r + vTint.g + vTint.b < .001) discard;
          vec2 p = gl_PointCoord * 2. - 1.;
          float r = dot(p, p);
          if (r > 1.) discard;
          float a = .45 * exp(-4.5 * r) + 1.4 * exp(-24. * r);
          gl_FragColor = vec4(mix(vTint, vec3(1.), .55 * exp(-30. * r)) * a * vK * uOn, 1.);
        }`,
    });
  }
  const sizeFromCamera = (renderer, camera) => {
    const h = renderer.getDrawingBufferSize?.(new THREE.Vector2())?.y ?? 800;
    scale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 60) / 2)));
  };
  if (keep.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(keep.flat(), 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(keepTint.flat(), 3));
    const mat = lampMaterial();
    const points = new THREE.Points(geo, mat);
    lampTint = geo.getAttribute('aTint');
    points.name = 'context:fair:illumination-lamps';
    points.frustumCulled = false;
    points.visible = false;
    points.onBeforeRender = (renderer, _scene, camera) => sizeFromCamera(renderer, camera);
    meshes.push(reconstructed(points, confidence));
  }
  // T-4428: the Ferris Wheel's own lamps, hung on the wheel (they turn with it) and its pillars.
  const ferrisPoints = [];
  const ferrisLamps = ferris ? ferrisWheelLamps(detail) : null;
  for (const [key, host] of [['wheel', ferris?.wheel], ['station', ferris?.station]]) {
    const pts = ferrisLamps?.[key];
    if (!host || !pts?.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(pts.flatMap(() => WARM), 3));
    const points = new THREE.Points(geo, lampMaterial());
    points.name = `context:fair:ferris-lamps:${key}`;
    points.frustumCulled = false;
    points.visible = false;
    // Light, not a thing to pick: a click passes through to the wheel.
    points.raycast = () => {};
    points.onBeforeRender = (renderer, _scene, camera) => sizeFromCamera(renderer, camera);
    host.add(reconstructed(points, confidence));
    ferrisPoints.push(points);
  }
  // The arc posts: a globe's glare and a pool on the walk, instanced.
  // The posts: the walks' lanterns and globes, and the bridges' own lamps ([e, n, y] at the globe).
  const posts = (standing?.rows ?? doc?.fair_furnishings ?? []).filter((r) => POST_KINDS.has(r[0]))
    .map(([kind, e, n, h]) => { const g = stand(e, n); return [e, n, g, g + h * (kind === 'globe' ? .942 : .865), Math.min(ARC_POOL.most_m, h * ARC_POOL.reach)]; })
    // A bridge lamp stands on its pier's pedestal, over the parapet: glare only, no pool on the deck.
    .concat(bridgeLamps.map(([e, n, y]) => [e, n, y - 3, y, 0]));
  if (posts.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
      -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOn: on, uReach: { value: light ? 220 : 380 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      // T-4622: the walks are drawn pulled toward the eye (polygon offset -2, fair-walks.js), which
      // at any slant is more than the pool's 0.22 m over the ground: every pool was hidden under
      // its own pavement. Pulled further than the walk, it lies on it.
      polygonOffset: true, polygonOffsetFactor: ARC_POOL.offset, polygonOffsetUnits: ARC_POOL.offset,
      vertexShader: /* glsl */`
        uniform float uReach;
        varying vec4 vGlow;
        ${poolVertex}
        void main() {
          vFairPoolScale = fairPoolScale();
          vec4 centre = instanceMatrix[3];
          float d = length(cameraPosition - centre.xyz);
          float fade = 1. - smoothstep(.7 * uReach, uReach, d);
          if (position.z < .5) { centre.xz += position.xy * instanceMatrix[0].x; centre.y += .22; }
          else centre.y += instanceMatrix[1].y;
          vec4 view = modelViewMatrix * centre;
          // The globe's glare keeps a few pixels' size far off.
          // It sits a little toward the eye, so the lantern's own housing never hides it.
          if (position.z > .5) { view.xy += position.xy * max(instanceMatrix[2].z, -view.z * .011); view.z += .7; }
          gl_Position = projectionMatrix * view;
          vGlow = vec4(position.xy, position.z, fade);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn;
        varying vec4 vGlow;
        ${poolFragment}
        void main() {
          #include <clipping_planes_fragment>
          float r = dot(vGlow.xy, vGlow.xy);
          if (r > 1.) discard;
          float k = vGlow.z > .5 ? .5 * exp(-4. * r) + 1.3 * exp(-30. * r) : fairPostLight(r) * ${ARC_POOL.bright.toFixed(2)} * pow(1. - r, ${ARC_POOL.fall.toFixed(1)});
          gl_FragColor = vec4(vec3(.86, .9, 1.) * k * vGlow.w * uOn, 1.);
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, posts.length);
    mesh.name = 'context:fair:arc-posts';
    mesh.frustumCulled = false;
    mesh.visible = false;
    const m = new THREE.Matrix4();
    posts.forEach(([e, n, floor, y, pool], i) => {
      // x: the pool's radius; y: the globe's height over the floor; z: the glare's radius.
      m.makeScale(pool || 1e-4, y - floor, .9);
      m.setPosition(e, floor, -n);
      mesh.setMatrixAt(i, m);
    });
    meshes.push(reconstructed(mesh, confidence));
  }
  // The searchlights: one strip per beam, turned to face the eye about its axis.
  // T-4441: lights the scene draws on their own owners (the battleship Illinois's two) join the rest.
  const sites = [...searchlightSites(doc, ground), ...extraSearchlights];
  const targets = fountainTargets.length ? fountainTargets : (doc?.fair_basin?.sites ?? [])
    .filter((s) => ['republic', 'columbia', 'electric'].includes(s.model))
    .map((s) => ({ e: s.e, n: s.n, y: (doc.fair_basin.water_m ?? 0) + (s.model === 'republic' ? 18 : 9) }));
  let beams = null;
  if (sites.length) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOn: on },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec3 instanceTint;
        varying vec4 vBeam;
        varying vec3 vTint;
        void main() {
          vec3 origin = instanceMatrix[3].xyz;
          vec3 axis = instanceMatrix[0].xyz;
          float width = instanceMatrix[1].y, power = instanceMatrix[2].z;
          vec3 delta = cameraPosition - origin;
          vec3 side = cross(normalize(axis), normalize(delta));
          float t = uv.y, x = 2. * uv.x - 1.;
          float edgeOn = smoothstep(.03, .2, length(side));
          vec3 p = origin + t * axis + side / max(.001, length(side)) * x * (width + t * length(axis) * .03);
          vBeam = vec4(x, t, edgeOn * power, length(axis));
          vTint = instanceTint;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn;
        varying vec4 vBeam;
        varying vec3 vTint;
        void main() {
          #include <clipping_planes_fragment>
          float r = vBeam.x * vBeam.x;
          float air = exp(-2.6 * r) * (.6 + .4 * exp(-12. * r));
          float reach = exp(-2.6 * vBeam.y) * (1. - smoothstep(.75, 1., vBeam.y));
          air += .6 * exp(-40. * vBeam.y - 3. * r);
          gl_FragColor = vec4(vTint * air * reach * vBeam.z * uOn * .8, 1.);
        }`,
    });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0), mat, sites.length);
    mesh.geometry.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(sites.length * 3).fill(1), 3));
    mesh.name = 'context:fair:searchlights';
    mesh.frustumCulled = false;
    mesh.visible = false;
    beams = { mesh, sites, tint: mesh.geometry.getAttribute('instanceTint') };
    meshes.push(reconstructed(mesh, confidence));
  }
  const groupsOut = { ...groups, posts: posts.length - bridgeLamps.length, bridgeLamps: bridgeLamps.length, searchlights: sites.length,
    hallsLit: hallGlass ? hallZones.halls.length : 0, glassRoofs: hallGlass ? hallZones.roofs.length : 0 };
  let clock = 0, lit = false;
  const m = new THREE.Matrix4(), dir = new THREE.Vector3(), up = new THREE.Vector3(), zz = new THREE.Vector3();
  // The fountains' screens: red, blue, yellow, green, purple, white (Barrett p. 72, six colours).
  const PLAY = [[1, .25, .22], [.35, .5, 1], [1, .9, .35], [.4, 1, .5], [.8, .4, 1], [1, 1, 1]];
  function aimBeams(dt) {
    if (!beams) return;
    const still = reducedMotion();
    if (!still) clock += Math.min(dt || 0, .1);
    beams.sites.forEach((s, i) => {
      const y = s.y;
      let yaw, pitch;
      if (s.aim && targets.length) {
        // Each small light rests on one of the Court's pieces for a while, then moves to the next.
        const slot = Math.floor(clock / 14 + i * 1.7), a = targets[slot % targets.length], b = targets[(slot + 1) % targets.length];
        const f = still ? 0 : Math.max(0, Math.min(1, ((clock / 14 + i * 1.7) % 1 - .8) / .2));
        const te = a.e + (b.e - a.e) * f, tn = a.n + (b.n - a.n) * f, ty = a.y + (b.y - a.y) * f;
        dir.set(te - s.e, ty - y, -(tn - s.n)).normalize();
        const c = PLAY[(slot + i) % PLAY.length], k = s.tint ? 1 : 0;
        beams.tint.setXYZ(i, 1 - k + k * c[0], 1 - k + k * c[1], 1 - k + k * c[2]);
      } else {
        // The great lights swing slowly about their bearing, now low over the buildings, now high.
        const ph = clock * s.speed * Math.PI * 2 + i * 1.3;
        yaw = (s.home + s.sweep * Math.sin(ph)) * Math.PI / 180;
        // A site may give its own [lowest, rise] in degrees: the battleship's lights swept the horizon.
        const [lo, rise] = s.pitch ?? [9, 14];
        pitch = (lo + rise * (0.5 + 0.5 * Math.sin(ph * 0.61 + i))) * Math.PI / 180;
        dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        beams.tint.setXYZ(i, .9, .93, 1);
      }
      const len = s.length;
      // Basis: x = the beam (its length), y = (width), z = (power); the shader reads them.
      zz.set(0, 0, s.power);
      up.set(0, s.width, 0);
      m.makeBasis(dir.clone().multiplyScalar(len), up, zz).setPosition(s.e, y, -s.n);
      beams.mesh.setMatrixAt(i, m);
    });
    beams.mesh.instanceMatrix.needsUpdate = true;
    beams.tint.needsUpdate = true;
  }
  function update(dt, sun, hhmm, date) {
    const now = illuminatedAt(sun, hhmm, date);
    // Lit lamps come up over a few seconds, as circuits were switched on, and go out the same way.
    const target = now ? 1 : 0;
    on.value += (target - on.value) * Math.min(1, (dt > 0 ? dt : 1) * 1.5);
    if (Math.abs(on.value - target) < .003) on.value = target;
    const show = on.value > 0;
    if (show !== lit) { lit = show; for (const mesh of meshes) mesh.visible = show; }
    const wheelLit = show && !(typeof date === 'string' && /^1893-/.test(date) && date.slice(0, 10) < FERRIS_LIT_FROM);
    for (const p of ferrisPoints) p.visible = wheelLit;
    if (show) { aimBeams(dt); signal(dt); }
  }
  return {
    meshes, update,
    get state() {
      return { on: +on.value.toFixed(3), lamps: keep.length, groups: groupsOut, visible: lit,
        ferris: ferrisPoints.length ? { lamps: ferrisPoints.reduce((k, p) => k + p.geometry.attributes.position.count, 0), lit: ferrisPoints.some((p) => p.visible) } : null };
    },
  };
}

function reconstructed(mesh, confidence) {
  const count = mesh.geometry.attributes.position.count;
  mesh.geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(count).fill(1), 1));
  confidence?.patch(mesh.material);
  return mesh;
}
