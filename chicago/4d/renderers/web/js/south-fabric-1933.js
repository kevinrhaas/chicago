import { bias, sidewalkBias } from './paving-depth-1933.js';
// T-4400. The South Side's yards, alleys, porches and pitched roofs.
// tools/south_fabric_1933.py lays out the lots. Every piece here is a
// reconstruction bounded by the 1938 aerial and the surviving houses.
// Instanced unit boxes, split into bands of the city so the frustum can
// drop what is behind the visitor. T-4596: Light keeps every kind of piece in a cheaper
// form (a porch is its deck, floors and two posts; a post is one board).
import * as T from 'three';
import { applySurface1933, GRAVEL, CONCRETE, BOARDS, CLAY } from './ground-materials-1933.js';
import { southLamps } from './south-lamps-1933.js';
import { ReachField, nearRange, reachOf } from './reach-1933.js';

// [depth, deck height, storey height] of a stoop, a flat's porch, a frame house's porch and a
// rear porch (tools/south_fabric_1933.py PORCH_KINDS).
// T-4596: 4 and 5 are the stoops of a kept masonry house and a kept frame one.
const PORCH_KINDS = [[1.6, 1.3, 0], [2.5, 1.1, 3.2], [2.5, .7, 3.2], [2.6, .9, 3.0], [1.6, 1.1, 0], [1.3, .7, 0]];
const LOT_M = 7.62;
// T-4596. The sidewalk space of a residential street (tools/south_fabric_1933.py SPACE,
// PLAT, PARK): 14 ft from the kerb to the lot line, a grass plat next to the kerb and a
// 6 ft walk one foot short of the lot line. A row of doc.south_fabric.parkway runs along
// the far edge of the model's kerbside walk, which the plat covers.
const KERB_WALK_M = 1.9, PLAT_M = 4.27 - .30 - 1.83, PLAT_WALK_M = 1.83, LINK_M = 1.83;

// Where the public walk stands behind a grass plat: city-people-1933.js asks, so that
// nobody walks on the grass. Empty until the fabric is built (and in headless checks).
const platRuns = new Map(), PLAT_CELL_M = 120;
function platRun(run) {
  const [ea, na, ue, un, L] = run, eb = ea + ue * L, nb = na + un * L;
  for (let x = Math.floor((Math.min(ea, eb) - 6) / PLAT_CELL_M); x <= Math.floor((Math.max(ea, eb) + 6) / PLAT_CELL_M); x++) {
    for (let y = Math.floor((Math.min(na, nb) - 6) / PLAT_CELL_M); y <= Math.floor((Math.max(na, nb) + 6) / PLAT_CELL_M); y++) {
      const key = x + ',' + y;
      if (!platRuns.has(key)) platRuns.set(key, []);
      platRuns.get(key).push(run);
    }
  }
}
/** True where (e, n) lies in the sidewalk space of a frontage with a grass plat. */
export function plattedAt(e, n) {
  for (const [ea, na, ue, un, L, fe, fn] of platRuns.get(Math.floor(e / PLAT_CELL_M) + ',' + Math.floor(n / PLAT_CELL_M)) ?? []) {
    const de = e - ea, dn = n - na, along = de * ue + dn * un, out = de * fe + dn * fn;
    if (along > LINK_M + .6 && along < L - LINK_M - .6 && out < KERB_WALK_M + .2 && out > -(PLAT_M - KERB_WALK_M + PLAT_WALK_M)) return true;
  }
  return false;
}
/** How far from the kerbside walk's middle to the middle of the walk behind the plat. */
export const PLAT_SHIFT_M = PLAT_M + PLAT_WALK_M / 2 - KERB_WALK_M / 2;
const ROOFS = ['#55595d', '#45484c', '#6b5a4a', '#5d4f45', '#4b4540'];
const BAND_M = 700;
const up = new T.Vector3(0, 1, 0);

export const record = {
  id: 'south_fabric_1933', label: 'South Side lots, yards and alleys', confidence: 'reconstructed',
  liberty: 'L-1933-south-fabric',
  source_ids: ['ilhap_cook_1938_bwq_8_55', 'usgs_jackson_park_quadrangle_1929',
    'city_chicago_building_footprints_south_side_sample', 'chicago_landmarks_motor_row_district',
    'nrhp_black_metropolis_thematic_1986'],
  note: 'Lots, alleys, porches, fences, sheds and pitched roofs follow the pattern of the 1938 aerial photograph and surviving houses of the 1880s and 1890s. Each building, its height, roof and yard is a reconstruction, not a property record.',
};

function hash(e, n, k = 0) {
  const s = Math.sin(e * 12.9898 + n * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function unitBox() {
  // A box from y 0 to 1 with no floor, centred in x and z: 10 triangles.
  const g = new T.BoxGeometry(1, 1, 1);
  g.translate(0, .5, 0);
  const index = [...g.index.array];
  // BoxGeometry orders its faces +x, -x, +y, -y, +z, -z with six indices each.
  g.setIndex([...index.slice(0, 18), ...index.slice(24)]);
  return g;
}

function cross() {
  // Two crossed upright quads: a post or a picket line, 4 triangles.
  const p = [];
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0]);
  quad([0, 0, -.5], [0, 0, .5], [0, 1, .5], [0, 1, -.5]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function panel() {
  // One upright quad across x, seen from both sides.
  const g = new T.PlaneGeometry(1, 1);
  g.translate(0, .5, 0);
  return g;
}

function gableRoof() {
  // Two slopes from the eaves at y 0 to the ridge at y 1, the ridge along z.
  const o = .04, p = [];
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5 - o, -o, .5 + o], [0, 1, .5 + o], [0, 1, -.5 - o], [-.5 - o, -o, -.5 - o]);
  quad([0, 1, .5 + o], [.5 + o, -o, .5 + o], [.5 + o, -o, -.5 - o], [0, 1, -.5 - o]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function gableEnds() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(
    [-.5, 0, .5, .5, 0, .5, 0, 1, .5, .5, 0, -.5, -.5, 0, -.5, 0, 1, -.5], 3));
  g.computeVertexNormals();
  return g;
}

// T-4596. A flight of steps up to a landing, in one unit box: the landing is the back
// three tenths (z .2 to .5, against the wall), the flight the slope before it. Eight
// triangles; stepFlight() below draws the treads and risers on the slope.
const LANDING = .3, STEP_RISE_M = .19, STEP_RUN = 1.42;   // 27 cm of tread to 19 of riser
function stoop() {
  const p = [], z = .5 - LANDING;
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5, 1, .5], [.5, 1, .5], [.5, 1, z], [-.5, 1, z]);
  quad([-.5, 1, z], [.5, 1, z], [.5, 0, -.5], [-.5, 0, -.5]);
  quad([.5, 0, -.5], [.5, 1, z], [.5, 1, .5], [.5, 0, .5]);
  quad([-.5, 0, .5], [-.5, 1, .5], [-.5, 1, z], [-.5, 0, -.5]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function stepFlight(material) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|south-steps-1';
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.vertexShader = 'varying vec2 vStep;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vStep = vec2(position.y * length(instanceMatrix[1].xyz), step(.1, -normal.z));`);
    shader.fragmentShader = 'varying vec2 vStep;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    {
      // Each ${STEP_RISE_M} m of the slope is a riser in shade under a tread in the light.
      float stepAt = fract(vStep.x / ${STEP_RISE_M}), stepPx = fwidth(vStep.x / ${STEP_RISE_M});
      float riser = 1. - smoothstep(.42 - stepPx, .42 + stepPx, stepAt);
      float nose = smoothstep(.9 - stepPx, .9 + stepPx, stepAt);
      diffuseColor.rgb *= mix(1., mix(1.06 + .1 * nose, .5, riser), vStep.y * (1. - smoothstep(.35, .9, stepPx)));
    }`);
  };
  material.needsUpdate = true;
  return material;
}

function withConfidence(geo) {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('_confidence', new T.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
  return geo;
}

function ring() {
  // T-4573. Four upright quads round a unit square: a roof's parapet, 8 triangles.
  const p = [];
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]);
  quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]);
  quad([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]);
  quad([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function tank(sides, under = true) {
  // T-4573. A roof water tank: a stave tub of radius 1 and height 1.5 on a 1.6 m steel
  // stand, under a low cone. Round, so `sides` is 28 on Full and 18 on Light.
  const p = [], n = [];
  const tri = (a, b, c, na, nb, nc) => { p.push(...a, ...b, ...c); n.push(...na, ...nb, ...nc); };
  const y0 = 1.6, y1 = 3.1, tip = 3.75, eave = 1.12;
  for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const na = [ca, 0, sa], nb = [cb, 0, sb];
    tri([ca, y0, sa], [cb, y1, sb], [cb, y0, sb], na, nb, nb);
    tri([ca, y0, sa], [ca, y1, sa], [cb, y1, sb], na, na, nb);
    const ra = [ca * .5, .87, sa * .5], rb = [cb * .5, .87, sb * .5];
    tri([ca * eave, y1, sa * eave], [0, tip, 0], [cb * eave, y1, sb * eave], ra, [(ca + cb) * .25, .87, (sa + sb) * .25], rb);
    if (under) tri([cb, y0, sb], [0, y0, 0], [ca, y0, sa], [0, -1, 0], [0, -1, 0], [0, -1, 0]);
  }
  // Four legs and the deck they carry.
  const box = (x0, x1, ya, yb, z0, z1) => {
    const c = [[x0, ya, z0], [x1, ya, z0], [x1, ya, z1], [x0, ya, z1], [x0, yb, z0], [x1, yb, z0], [x1, yb, z1], [x0, yb, z1]];
    for (const [i, j, k, l, nn] of [[0, 1, 5, 4, [0, 0, -1]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 0, 1]], [3, 0, 4, 7, [-1, 0, 0]], [4, 5, 6, 7, [0, 1, 0]]]) {
      tri(c[i], c[k], c[j], nn, nn, nn); tri(c[i], c[l], c[k], nn, nn, nn);
    }
  };
  for (const [x, z] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) box(x - .07, x + .07, 0, y0, z - .07, z + .07);
  box(-.95, .95, y0 - .1, y0, -.95, .95);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}

// T-4573. The ground of the built-up blocks: polygons with holes, triangulated here.
function sheets(list, ground, lift) {
  const p = [];
  for (const rings of list) {
    const pts = rings.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new T.Vector2(r[i], r[i + 1])); return o; });
    const all = pts.flat();
    const ys = all.map((q) => ground(q.x, q.y));
    // Only flat city ground; on a bank the terrain keeps its own cover.
    let low = Infinity, high = -Infinity;
    for (const y of ys) { if (y < low) low = y; if (y > high) high = y; }
    if (!(high - low < .12)) continue;
    const outer = T.ShapeUtils.isClockWise(pts[0]) ? pts[0].slice().reverse() : pts[0];
    const holes = pts.slice(1).map((h) => (T.ShapeUtils.isClockWise(h) ? h : h.slice().reverse()));
    const flat = [outer, ...holes].flat();
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outer, holes)) {
      // Face up: counter-clockwise in (e, n) is clockwise in (x, z = -n).
      for (const q of [flat[a], flat[b], flat[c]]) p.push(q.x, high + lift, -q.y);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
  const nrm = new Float32Array(p.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  return g;
}

// Trodden earth with cinder patches and weeds, over the surface's own grain
// (ground-materials-1933.js gives vS33P, the world metres, and s33Noise).
// T-4596: `lawn` is the same ground the other way round, for the grass plats and front
// lawns: turf, worn through to the earth in patches.
function yardGround(material, lawn = false) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (lawn ? '|south-lawn-1' : '|south-yard-1');
  const cover = lawn ? 'smoothstep(.2, .36,' : 'smoothstep(.4, .58,';
  const turf = lawn ? 'mix(vec3(.1, .17, .05), vec3(.2, .225, .085),' : 'mix(vec3(.075, .115, .04), vec3(.17, .165, .07),';
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
    {
      float yardA = s33Noise(vS33P * .085 + 3.7), yardB = s33Noise(vS33P * .31 + 11.3);
      float yardC = s33Noise(vS33P * 2.3 + 5.1), clod = s33Noise(vS33P * 7.3 + 1.7) - .5;
      float yardPx = max(fwidth(vS33P.x), fwidth(vS33P.y));
      float nearby = 1. - smoothstep(.008, .05, yardPx);
      float weeds = ${cover} .58 * yardA + .42 * yardB + .2 * (yardC - .5) + .22 * clod * nearby);
      float cinder = smoothstep(.55, .75, s33Noise(vS33P * .12 + 23.));
      float grit = s33Hash(floor(vS33P * 43.)) - .5;
      vec3 earth = diffuseColor.rgb * mix(vec3(1.), vec3(.56, .56, .6), cinder * (1. - weeds));
      earth *= 1. + .2 * clod + nearby * .3 * grit;
      // Blades and seed heads close up, so a weed patch is not a green stain.
      float blades = s33Noise(vS33P * vec2(37., 29.) + 3.) * s33Noise(vS33P * vec2(11., 13.) + 9.);
      vec3 green = ${turf} s33Noise(vS33P * .7 + 31.)) * (.7 + .6 * yardC);
      green *= mix(1., .55 + 1.9 * blades, nearby) * mix(1., 2. * s33Tex.r, .6);
      diffuseColor.rgb = mix(earth, green, weeds * .9);
    }
    #include <roughnessmap_fragment>`);
  };
  material.needsUpdate = true;
  return material;
}

// A weed clump: each upright quad cut to a ragged row of stems, darker at the foot, so a
// vacant lot's weeds are not coloured cards.
function tufts(material) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|south-weeds-1';
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.vertexShader = 'varying vec3 vWeed;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vWeed = vec3(position.x + position.z + .5, position.y, fract((instanceMatrix[3].x + instanceMatrix[3].z) * .37));`);
    shader.fragmentShader = 'varying vec3 vWeed;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    {
      float stem = vWeed.x * 13. + vWeed.z * 7.;
      float cell = floor(stem), across = abs(fract(stem) - .5) * 2.;
      float reach = .28 + .72 * fract(sin(cell * 12.9898 + vWeed.z * 78.233) * 43758.5453);
      reach *= 1. - .55 * pow(abs(vWeed.x - .5) * 2., 2.);
      if (vWeed.y > reach * (1. - pow(across, 1.6))) discard;
      diffuseColor.rgb *= (.5 + .75 * vWeed.y / reach) * (.82 + .36 * fract(cell * .618));
    }`);
  };
  material.needsUpdate = true;
  return material;
}

// T-4596. The sheet on a billboard: old paper, not a flat colour. No advertiser is drawn (no
// dated design is on file), so each board is a stale poster seen in its fields of faded
// colour, pasted in sheets, streaked by rain, torn back in places to the poster before it
// and to the boards, or covered with blank paper between bills. Seeded from the board's place.
function posterPaper(material) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|south-poster-1';
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.vertexShader = 'varying vec4 vPoster;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vPoster = vec4((position.x + .5) * length(instanceMatrix[0].xyz), position.y * length(instanceMatrix[1].xyz),
        fract((instanceMatrix[3].x * .731 + instanceMatrix[3].z * .377) * .13), length(instanceMatrix[0].xyz));`);
    shader.fragmentShader = `varying vec4 vPoster;
      float pstHash(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float pstNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(pstHash(i), pstHash(i + vec2(1., 0.)), f.x), mix(pstHash(i + vec2(0., 1.)), pstHash(i + 1.), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    {
      vec2 p = vPoster.xy;
      float seed = vPoster.z, wide = vPoster.w, px = max(fwidth(p.x), fwidth(p.y));
      float near = 1. - smoothstep(.02, .12, px);
      vec3 ink = diffuseColor.rgb;
      // The paper, yellowed; the bill's two fields of colour, bleached by the sun.
      vec3 paper = vec3(.8, .765, .66) * (.93 + .1 * pstNoise(p * 3. + seed * 50.));
      float split = .9 + 1.1 * pstHash(vec2(seed, 3.));
      float field = smoothstep(-.03, .03, p.y - split + .28 * sin(p.x * (.5 + seed) + seed * 40.));
      float disc = 1. - smoothstep(.0, .05, length((p - vec2(wide * (.25 + .5 * pstHash(vec2(seed, 5.))), 1.55)) * vec2(.8, 1.)) - .78);
      vec3 second = mix(ink.gbr, vec3(.75, .7, .55), .45);
      vec3 bill = mix(mix(ink, paper, .28), mix(second, paper, .4), field);
      bill = mix(bill, mix(paper, vec3(.16, .14, .12), step(.6, pstHash(vec2(seed, 7.)))), disc * .85);
      bill = mix(bill, paper, .22 + .2 * pstNoise(p * .8 + seed * 9.));
      // Blank paper over the whole board on about one in three.
      float blank = step(pstHash(vec2(seed, 11.)), .34);
      bill = mix(bill, paper * (.95 + .08 * pstHash(floor(p / vec2(1.02, 1.35)) + seed)), blank);
      // A white margin, the sheets' laps and the rain's streaks.
      float margin = 1. - smoothstep(.0, .03, min(min(p.x, wide - p.x), min(p.y, 2.7 - p.y)) - .16);
      bill = mix(bill, paper * 1.06, margin * (1. - blank));
      vec2 lap = abs(fract(p / vec2(1.02, 1.35)) - .5) * vec2(1.02, 1.35);
      bill *= 1. - near * .16 * (1. - smoothstep(.0, .02, min(lap.x, lap.y)));
      bill *= .86 + .2 * pstNoise(vec2(p.x * 7. + seed * 31., p.y * .35));
      // Torn back to the bill before, and through to the boards.
      float tear = pstNoise(p * vec2(.85, 1.2) + seed * 23.) + .3 * pstNoise(p * 5.3 + seed * 7.) - .2 * p.y / 2.7;
      vec3 older = mix(paper, ink.brg, .3) * (.8 + .25 * pstNoise(p * 2.1 + 5.));
      float board = fract(p.x / .19);
      vec3 boards = vec3(.3, .275, .24) * (.8 + .3 * pstHash(vec2(floor(p.x / .19), seed))) * (1. - near * .3 * step(.93, board));
      bill = mix(bill, older, smoothstep(.72, .76, tear));
      bill = mix(bill, boards, smoothstep(.88, .91, tear));
      // A curled, shadowed edge where the paper is torn.
      bill *= 1. - near * .25 * (smoothstep(.69, .72, tear) - smoothstep(.72, .75, tear));
      // The sheet's own front looks away from the walk: that side is the board's back.
      diffuseColor.rgb = gl_FrontFacing ? boards * .8 : bill;
    }`);
  };
  material.needsUpdate = true;
  return material;
}

// Collect transforms per band of the city, then make one instanced mesh each.
class Batch {
  constructor(name, geo, material, band = BAND_M) {
    this.name = name; this.geo = withConfidence(geo); this.material = material; this.bands = new Map();
    this.band = band;
  }
  add(e, n, y, bearing, sx, sy, sz, colour) {
    const key = Math.floor(n / this.band);
    if (!this.bands.has(key)) this.bands.set(key, []);
    this.bands.get(key).push([e, n, y, bearing, sx, sy, sz, colour]);
  }
  meshes() {
    const out = [], m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color();
    const pos = new T.Vector3(), size = new T.Vector3();
    for (const [key, list] of this.bands) {
      const mesh = new T.InstancedMesh(this.geo, this.material, list.length);
      list.forEach(([e, n, y, bearing, sx, sy, sz, colour], i) => {
        q.setFromAxisAngle(up, -bearing * Math.PI / 180);
        mesh.setMatrixAt(i, m.compose(pos.set(e, y, -n), q, size.set(sx, sy, sz)));
        mesh.setColorAt(i, c.set(colour));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox?.();
      mesh.name = `context:fair:south-fabric:${this.name}:${key}`;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
    return out;
  }
  /** T-4609: the same pieces as one draw, each while it is near enough to see (reach-1933.js).
   *  `reach(w, h, d)` is metres for a piece of that size. */
  pooled(field, reach) {
    const list = [...this.bands.values()].flat();
    if (!list.length) return [];
    const m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color(), pos = new T.Vector3(), size = new T.Vector3();
    const matrices = new Float32Array(list.length * 16), colours = new Float32Array(list.length * 3);
    const reaches = list.map(([e, n, y, bearing, sx, sy, sz, colour], i) => {
      q.setFromAxisAngle(up, -bearing * Math.PI / 180);
      m.compose(pos.set(e, y, -n), q, size.set(sx, sy, sz)).toArray(matrices, i * 16);
      c.set(colour).toArray(colours, i * 3);
      return reach(sx, sy, sz);
    });
    const mesh = field.add(this.geo, this.material, matrices, colours, reaches);
    mesh.name = `context:fair:south-fabric:${this.name}`;
    mesh.receiveShadow = true;
    return [mesh];
  }
}

function ribbon(rows, width, ground, lift, piece = 10) {
  const p = [], conf = [];
  const half = width / 2;
  for (const [e0, n0, e1, n1] of rows) {
    const L = Math.hypot(e1 - e0, n1 - n0);
    if (!(L > 0)) continue;
    const ue = (e1 - e0) / L, un = (n1 - n0) / L;
    const k = Math.max(1, Math.ceil(L / piece));
    const at = (s, side) => {
      const e = e0 + ue * s - un * half * side, n = n0 + un * s + ue * half * side;
      return [e, ground(e, n) + lift, -n];
    };
    for (let i = 0; i < k; i++) {
      const a = L * i / k, b = L * (i + 1) / k;
      const lA = at(a, 1), rA = at(a, -1), lB = at(b, 1), rB = at(b, -1);
      for (const v of [lA, rA, rB, lA, rB, lB]) { p.push(...v); conf.push(1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(conf, 1));
  g.computeVertexNormals();
  return g;
}

function polygons(list, ground, lift) {
  const p = [], conf = [];
  for (let pts of list) {
    // T-4596: a polygon may carry its own lift (pts.lift), so two layers share a mesh.
    const up = pts.lift ?? lift;
    // T-4437: wound counter-clockwise from above, so the face (and its normal) is up. Half the
    // aprons were wound the other way and, seen from above, drew dark brown like bare earth.
    const twice = pts.reduce((a, [e, n], i) => { const [x, y] = pts[(i + 1) % pts.length]; return a + e * y - x * n; }, 0);
    if (twice < 0) pts = pts.slice().reverse();
    const v = pts.map(([e, n]) => [e, ground(e, n) + up, -n]);
    for (let i = 1; i + 1 < v.length; i++) { p.push(...v[0], ...v[i], ...v[i + 1]); conf.push(1, 1, 1); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(conf, 1));
  const nrm = new Float32Array(p.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  return g;
}

// A ground sheet from the 1904 surface library, laid flat in metres; a plain colour until it
// loads, and where it cannot (headless checks). Light keeps its colour (no extra texture).
function surface(mesh, dir, span, light) {
  const position = mesh.geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) { uv[i * 2] = position.getX(i) / span; uv[i * 2 + 1] = -position.getZ(i) / span; }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (light || typeof document === 'undefined') return;
  const material = mesh.material;
  import('./scene-loader.js').then(async ({ resolveBases }) => {
    const file = dir.slice(dir.lastIndexOf('/') + 1) + '_basecolor_web.jpg';
    const map = await new T.TextureLoader().loadAsync(new URL('textures/prairie_1904_' + dir + '/' + file, resolveBases().assetBase).href);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    material.color.set(0xffffff);
    material.map = map;
    material.needsUpdate = true;
    material.addEventListener('dispose', () => map.dispose());
  }).catch(() => {});
}

function bottomOf(m, ground) {
  const t = m.bearing_deg * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]];
  let low = Infinity;
  for (const [su, sv] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const e = m.e + su * u[0] * m.d / 2 + sv * v[0] * m.w / 2;
    const n = m.n + su * u[1] * m.d / 2 + sv * v[1] * m.w / 2;
    low = Math.min(low, ground(e, n));
  }
  return low - .04;
}

// A point in a mass's own frame (a across its width, b along its depth), in (e, n).
function onMass(m, a, b) {
  const t = m.bearing_deg * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]];
  return [m.e + b * u[0] + a * v[0], m.n + b * u[1] + a * v[1]];
}

export function southFabric(doc, ground, confidence, detail) {
  const fabric = doc.south_fabric;
  const pieces = [];
  if (!fabric) return { pieces };
  const light = detail === 'light';
  const mat = (opts) => {
    const material = new T.MeshStandardMaterial({ roughness: .95, metalness: 0, ...opts });
    confidence?.patch(material);
    return material;
  };
  const solid = mat({ color: 0xffffff });
  const sided = mat({ color: 0xffffff, side: T.DoubleSide });

  // Pitched roofs over the gabled houses and row houses, from the eaves.
  // T-4451: the roofs' roll roofing and its mineral grit; their own material, so the
  // gable ends, rails and fences sharing `sided` keep theirs.
  const roofing = applySurface1933(mat({ color: 0xffffff, side: T.DoubleSide }),
    { project: 'object', layer: GRAVEL, light, strength: .75, relief: .6, rough: .5 });
  const roofs = new Batch('roofs', gableRoof(), roofing);
  // ...and the fences', porch posts' and rails' boards, which `sided` also drew.
  const timber = applySurface1933(mat({ color: 0xffffff, side: T.DoubleSide }),
    { project: 'object', layer: BOARDS, light, strength: .85, relief: .8, rough: .6 });
  const ends = new Batch('gable-ends', gableEnds(), sided);
  for (const m of doc.background_massing?.masses ?? []) {
    if (m.roof !== 'gable') continue;
    const y = bottomOf(m, ground) + m.height_m;
    const roof = ROOFS[Math.floor(hash(m.e, m.n, 1) * ROOFS.length)];
    // The ridge runs along d (the unit roof's z axis).
    roofs.add(m.e, m.n, y, m.bearing_deg, m.w + .5, m.rise_m, m.d + .5, roof);
    ends.add(m.e, m.n, y, m.bearing_deg, m.w, m.rise_m, m.d, m.color);
  }

  // Garages and sheds on the alley. T-4573: the frame ones take the fences' boards, the
  // brick ones (with the chimneys and ash pits below) a fired-clay grain; they were bare.
  const boarded = applySurface1933(mat({ color: 0xffffff }),
    { project: 'object', layer: BOARDS, light, strength: .85, relief: .8, rough: .6 });
  const brickwork = applySurface1933(mat({ color: 0xffffff }),
    { project: 'object', layer: CLAY, light, strength: .8, relief: .7, rough: .6 });
  const sheds = new Batch('sheds', unitBox(), boarded);
  const bricks = new Batch('brickwork', unitBox(), brickwork, light ? 2 * BAND_M : BAND_M);
  const shedRoofs = new Batch('shed-roofs', gableRoof(), roofing);
  // Board fences between the back yards and along the alleys. T-4596: Light draws them
  // too, and its porch posts as single boards among them.
  const fences = new Batch('fences', panel(), timber, light ? 2 * BAND_M : BAND_M);

  // Front porches, stoops and the stacked timber porches at the back. T-4596: on Light
  // too (it had none): a porch is its deck, its floors and two front posts, drawn with
  // the sheds' boards and the brickwork, so the phone's streets have fronts and no new batch.
  const steps = new Batch('steps', stoop(), stepFlight(applySurface1933(mat({ color: 0xffffff }),
    { project: 'object', layer: CONCRETE, light, strength: .7, relief: .5, rough: .7 })), 2 * BAND_M);
  // A flight `rise` high whose landing ends `back` metres behind (e, n) along the facing,
  // no longer than `room` on the ground.
  const flight = (e, n, g, face, fwd, back, w, rise, room, tone) => {
    const deep = Math.min(rise * STEP_RUN / (1 - LANDING), room);
    const c = deep / 2 - back;
    steps.add(e + fwd[0] * c, n + fwd[1] * c, g, face, w, rise, deep, tone);
  };
  const parts = new Batch('porches', unitBox(), solid);
  const posts = new Batch('porch-posts', cross(), timber);
  const rails = new Batch('porch-rails', panel(), timber);
  const frontWalks = [], lawns = [];
  for (const [i, [e, n, face, w, kind, levels, run, aside]] of fabric.porches.entries()) {
    // T-4750. A skewed kerb can meet a corner before the centre of the flight.
    const limit = fabric.step_room?.[i];
    const [depth, deck, roofH] = PORCH_KINDS[kind];
    // Light leaves out the back porches, which stand on the alley side of the houses.
    if (light && kind === 3) continue;
    const g = ground(e, n);
    const t = face * Math.PI / 180, fwd = [Math.sin(t), Math.cos(t)], side = [fwd[1], -fwd[0]];
    if (run > .25) {
      // T-4573: the front walk, from the steps out to the public walk.
      const a = depth / 2 - .1, b = depth / 2 + run + .12, half = roofH ? .6 : .5;
      frontWalks.push([[e + fwd[0] * a - side[0] * half, n + fwd[1] * a - side[1] * half], [e + fwd[0] * a + side[0] * half, n + fwd[1] * a + side[1] * half],
        [e + fwd[0] * b + side[0] * half, n + fwd[1] * b + side[1] * half], [e + fwd[0] * b - side[0] * half, n + fwd[1] * b - side[1] * half]]);
    }
    if (run !== undefined && (kind === 1 || kind === 2 || aside !== undefined)) {
      // T-4596: the lot's front lawn, from the house wall out to the public walk.
      const ce = e + side[0] * (aside ?? 0), cn = n + side[1] * (aside ?? 0), a = -depth / 2 + .05, b = depth / 2 + run + .05, half = LOT_M / 2;
      const lawn = [[ce + fwd[0] * a - side[0] * half, cn + fwd[1] * a - side[1] * half], [ce + fwd[0] * a + side[0] * half, cn + fwd[1] * a + side[1] * half],
        [ce + fwd[0] * b + side[0] * half, cn + fwd[1] * b + side[1] * half], [ce + fwd[0] * b - side[0] * half, cn + fwd[1] * b - side[1] * half]];
      lawn.lift = .02;
      lawns.push(lawn);
    }
    const shade = hash(e, n, 2);
    const paint = shade < .45 ? '#d8d2c2' : shade < .7 ? '#8a7a64' : shade < .85 ? '#5f6a5a' : '#6d4a3a';
    const floor = '#7b6a55';
    if (!roofH) {
      // A stoop to the first floor: T-4596, a landing at the door and a flight of steps
      // down to the front walk (it was a block), of stone or, at a frame house, boards.
      flight(e, n, g - .02, face, fwd, depth / 2, w, deck + .02, limit ?? depth + Math.max(0, (run ?? 0) - .3), kind === 5 ? '#8f8676' : '#a39a88');
      continue;
    }
    (light ? sheds : parts).add(e, n, g, face, w, deck, depth, '#8f8676');
    // ...and the steps up to a porch's deck, their landing inside it.
    if (kind !== 3) {
      const tall = deck - .03, room = limit ?? Math.max(.5, (run ?? 0) - .1), slope = Math.min(tall * STEP_RUN, room);
      flight(e, n, g - .02, face, fwd, slope * LANDING / (1 - LANDING) - depth / 2, 1.3, tall + .02, slope / (1 - LANDING), '#8f8676');
    }
    // T-4437: every floor of a porch stands on four corner posts running from the deck to
    // the roof (they had two, on Full only, and the stacked floors read as floating slabs),
    // with a rail round its open sides on Full; Balanced keeps the posts.
    const reach = levels * roofH;
    for (const [f, sd] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
      if (light && f < 0) continue;
      const pe = e + fwd[0] * f * (depth / 2 - .15) + side[0] * sd * (w / 2 - .12);
      const pn = n + fwd[1] * f * (depth / 2 - .15) + side[1] * sd * (w / 2 - .12);
      if (light) fences.add(pe, pn, g + deck, face, .2, reach - .03, 1, paint);
      else posts.add(pe, pn, g + deck, face, .17, reach - .03, .17, paint);
    }
    for (let level = 0; level < levels; level++) {
      const base = g + deck + level * roofH;
      const top = base + roofH - .25;
      (light ? sheds : parts).add(e, n, top, face, w + .3, .22, depth + .25, level === levels - 1 ? '#5d5650' : floor);
      // On Full, the rail between the front posts and along both open sides.
      if (detail !== 'full') continue;
      const re = e + fwd[0] * (depth / 2 - .15), rn = n + fwd[1] * (depth / 2 - .15);
      rails.add(re, rn, base + .1, face, w - .3, .82, 1, paint);
      for (const sd of [-1, 1]) {
        const se = e + side[0] * sd * (w / 2 - .12), sn = n + side[1] * sd * (w / 2 - .12);
        rails.add(se, sn, base + .1, face + 90, depth - .3, .82, 1, paint);
      }
    }
  }

  const noPit = new Set(fabric.no_ash_pit);
  for (const [i, [e, n, face, w, flags]] of fabric.sheds.entries()) {
    const d = 6, hgt = 2.7, brick = flags & 1, gable = flags & 2;
    const g = ground(e, n) - .03;
    const wall = brick ? '#8c5644' : ['#8d8370', '#a49985', '#6f6a5c', '#7d6c58'][Math.floor(hash(e, n, 3) * 4)];
    (brick ? bricks : sheds).add(e, n, g, face, w, hgt, d, wall);
    if (gable) shedRoofs.add(e, n, g + hgt, face + 90, d + .3, 1.2, w + .3, '#4d4a46');
    else if (!light) sheds.add(e, n, g + hgt, face, w + .2, .12, d + .2, '#3f3c39');
    // An ash pit by the alley beside about one garage in three: a low brick box.
    if (!light && !noPit.has(i) && hash(e, n, 5) < .34) {
      const t = (face + 90) * Math.PI / 180, off = w / 2 + .95;
      bricks.add(e + Math.sin(t) * off, n + Math.cos(t) * off, g, face, 1.25, .95, 1.25, '#7b5446');
    }
  }

  // T-4573. What stands on the roofs: a parapet round each flat one, chimneys, the
  // stair and skylight heads of the shops and lofts, and water tanks on the taller
  // lofts. All of it is the period's pattern, seeded from the building's place.
  const parapets = new Batch('parapets', ring(), mat({ color: 0xffffff, side: T.DoubleSide }), light ? 2 * BAND_M : BAND_M);
  const tanks = new Batch('water-tanks', tank(light ? 16 : 24, !light), boarded, 1e6);
  for (const m of doc.background_massing?.masses ?? []) {
    const top = bottomOf(m, ground) + m.height_m, r = hash(m.e, m.n, 6), area = m.w * m.d;
    const flat = m.roof !== 'gable', big = m.style >= 2;
    if (flat && (!light || area >= 200)) {
      const c = new T.Color(m.color).multiplyScalar(.82);
      parapets.add(m.e, m.n, top - .02, m.bearing_deg, m.w - .06, big ? .75 + .5 * r : .4 + .35 * r, m.d - .06, '#' + c.getHexString());
    }
    // A chimney toward the back of a house or flat; a second on the bigger ones.
    const stacks = m.style === 3 ? (r < .4 ? 1 : 0) : light ? (r < .22 ? 1 : 0) : 1;
    for (let k = 0; k < stacks; k++) {
      const side = (hash(m.e, m.n, 7 + k) < .5 ? -1 : 1) * (m.w / 2 - .5), back = (k ? .1 : -.3 + .12 * r) * m.d;
      const [e, n] = onMass(m, side, back);
      const size = m.style === 3 ? 1.3 : .55 + .2 * r, tall = m.style === 3 ? 4 + 5 * r : flat ? 1.5 + .9 * r : m.rise_m * .55 + 1.1;
      bricks.add(e, n, top - .05, m.bearing_deg, size, tall, size * (m.style === 3 ? 1 : 1.35), m.style === 3 ? '#7a4a3a' : '#84594a');
    }
    // The head of the stair or a skylight on a shop or loft roof.
    if (flat && big && !light && r > .35 && Math.min(m.w, m.d) > 9) {
      const [e, n] = onMass(m, (r - .6) * m.w * .5, (hash(m.e, m.n, 9) - .5) * m.d * .5);
      bricks.add(e, n, top - .05, m.bearing_deg, 2.6, 2.3, 3.2, '#6f5348');
    }
    if (m.style === 3 && m.height_m >= 15 && Math.min(m.w, m.d) > 12 && hash(m.e, m.n, 10) < (light ? .3 : .5)) {
      const [e, n] = onMass(m, (hash(m.e, m.n, 11) - .5) * (m.w - 9), (hash(m.e, m.n, 12) - .5) * (m.d - 9));
      const k = 1.9 + .6 * r;
      tanks.add(e, n, top - .05, m.bearing_deg + 45 * r, k, k, k, r < .5 ? '#6b5a48' : '#5a5148');
    }
  }

  // T-4573. A vacant lot drawn as one: rank weeds, on some a board fence along the
  // walk, on some a billboard on posts. Light keeps the fences and billboards.
  const weeds = new Batch('weeds', cross(), tufts(mat({ color: 0xffffff, side: T.DoubleSide })), 1e6);
  const hoardings = new Batch('hoardings', panel(), timber, 1e6);
  // T-4596: the sheet on a billboard is old paper, not a flat colour (posterPaper).
  const posters = new Batch('posters', panel(), posterPaper(mat({ color: 0xffffff, side: T.DoubleSide })), 1e6);
  const POSTER = ['#d8cfae', '#a34f3c', '#41707a', '#c8a44a', '#e6e0cf', '#5d7a4c'];
  for (const [e, n, face] of fabric.vacant ?? []) {
    const g = ground(e, n) - .03, t = face * Math.PI / 180, f = [Math.sin(t), Math.cos(t)], s = [f[1], -f[0]];
    const r = hash(e, n, 14);
    if (r < .34) {
      const tone = ['#7a7062', '#8c8270', '#6b6356'][Math.floor(hash(e, n, 15) * 3)];
      hoardings.add(e, n, g, face, 6.9, 1.75, 1, tone);
    } else if (r < .56) {
      // The poster in a dark frame, on two posts, set a little back from the walk.
      const be = e - f[0] * 1.2, bn = n - f[1] * 1.2;
      hoardings.add(be, bn, g + 1.25, face, 6.4, 3.0, 1, '#2f3b33');
      posters.add(be + f[0] * .05, bn + f[1] * .05, g + 1.4, face, 6.1, 2.7, 1, POSTER[Math.floor(hash(e, n, 16) * POSTER.length)]);
      for (const side of [-2.6, 2.6]) {
        hoardings.add(be - f[0] * .06 + s[0] * side, bn - f[1] * .06 + s[1] * side, g, face, .16, 1.3, 1, '#4a4238');
      }
    }
    for (let k = 0; k < (light ? 3 : 5); k++) {
      const a = (hash(e, n, 20 + k) - .5) * 6.4, b = 1.5 + hash(e, n, 30 + k) * 10.5, tall = .45 + .75 * hash(e, n, 40 + k);
      weeds.add(e + s[0] * a - f[0] * b, n + s[1] * a - f[1] * b, g, hash(e, n, 50 + k) * 180, .9 + tall, tall, .9 + tall,
        ['#5c6b33', '#77793f', '#8a8148', '#4f6030'][Math.floor(hash(e, n, 60 + k) * 4)]);
    }
  }

  for (const [e0, n0, e1, n1, hgt = 1.6] of fabric.fences) {
    const L = Math.hypot(e1 - e0, n1 - n0);
    if (L < .5) continue;
    const e = (e0 + e1) / 2, n = (n0 + n1) / 2;
    const bearing = Math.atan2(e1 - e0, n1 - n0) * 180 / Math.PI;
    const tone = ['#7a7062', '#8c8270', '#6b6356', '#9a8f7c'][Math.floor(hash(e, n, 4) * 4)];
    fences.add(e, n, Math.min(ground(e0, n0), ground(e1, n1)) - .05, bearing + 90, L, hgt, 1, tone);
  }

  // T-4596. The residential streets' sidewalk space: a grass plat by the kerb (over the
  // model's kerbside walk), the public walk behind it, and a strip of the old walk left
  // at each end of a run to join the two. The front lawns share the plats' mesh.
  const plats = [], platWalks = [];
  platRuns.clear();
  for (const [i, [ea, na, eb, nb, face]] of (fabric.parkway ?? []).entries()) {
    const L = Math.hypot(eb - ea, nb - na);
    if (!(L > 1)) continue;
    const ue = (eb - ea) / L, un = (nb - na) / L, t = face * Math.PI / 180, fe = Math.sin(t), fn = Math.cos(t);
    platRun([ea, na, ue, un, L, fe, fn]);
    const strip = (s0, s1, o0, o1, into, lift) => {
      const k = Math.max(1, Math.ceil((s1 - s0) / 24));
      for (let i = 0; i < k; i++) {
        const a = s0 + (s1 - s0) * i / k, b = s0 + (s1 - s0) * (i + 1) / k;
        const quad = [[ea + ue * a + fe * o0, na + un * a + fn * o0], [ea + ue * b + fe * o0, na + un * b + fn * o0],
          [ea + ue * b + fe * o1, na + un * b + fn * o1], [ea + ue * a + fe * o1, na + un * a + fn * o1]];
        if (lift !== undefined) quad.lift = lift;
        into.push(quad);
      }
    };
    const inner = -(PLAT_M - KERB_WALK_M);
    if (L > 2 * LINK_M + 2) strip(LINK_M, L - LINK_M, KERB_WALK_M - .17, inner, plats, .047);
    strip(0, L, inner, inner - PLAT_WALK_M, platWalks);
    // T-4750. Pave the turn across the lot line at each end. The inset
    // walk stops 24 cm short of a straight kerb walk, farther on a skew.
    const turns = fabric.parkway_turns?.[i] ?? 0;
    if (turns & 1) strip(0, LINK_M, KERB_WALK_M - .17, inner, platWalks, .039);
    if (turns & 2) strip(L - LINK_M, L, KERB_WALK_M - .17, inner, platWalks, .039);
  }

  // T-4609: the roofs, gables and tanks make the skyline and are drawn from anywhere; a step, a
  // fence or a chimney only while a visitor could see it.
  const field = new ReachField('context:fair:south-fabric:reach');
  const seen = (w, h, d) => reachOf(Math.max(w, d), h, light), flat = (w, h) => reachOf(w, h, light);
  const stack = (w, h, d) => 1.5 * seen(w, h, d);   // a chimney stands against the sky
  const meshes = [...roofs.meshes(), ...ends.meshes(), ...tanks.meshes(),
    ...parts.pooled(field, seen), ...steps.pooled(field, seen), ...posts.pooled(field, (w, h) => 1.5 * flat(w, h)),
    ...rails.pooled(field, flat), ...sheds.pooled(field, seen), ...bricks.pooled(field, stack), ...parapets.pooled(field, seen),
    ...shedRoofs.pooled(field, seen), ...fences.pooled(field, (w, h) => 1.5 * flat(w, h)), ...weeds.pooled(field, seen),
    ...hoardings.pooled(field, (w, h) => 1.5 * flat(w, h)), ...posters.pooled(field, flat)];
  // Strips a metre or three wide, flat on the ground, a few streets of them at a time.
  const strip = (mesh) => nearRange(mesh, light ? 300 : 520, { perAltitude: 6 });

  // T-4573. The blocks' own ground, under everything else here.
  if (fabric.yards?.length) {
    const mesh = new T.Mesh(sheets(fabric.yards, ground, .012),
      mat({ color: '#716658', ...bias(-.1) }));
    mesh.name = 'context:fair:south-fabric:yards';
    mesh.receiveShadow = true;
    yardGround(applySurface1933(mesh.material, { layer: GRAVEL, light, strength: .7, relief: .6, rough: .8, broad: .2 }));
    meshes.push(mesh);
  }

  // T-4596. The grass plats and the front lawns: worn turf, over the walk and the yard sheet.
  if (plats.length + lawns.length) {
    const mesh = new T.Mesh(polygons([...lawns, ...plats], ground, .02),
      mat({ color: '#5f6b3a', ...sidewalkBias }));
    mesh.name = 'context:fair:south-fabric:plats';
    mesh.receiveShadow = true;
    yardGround(applySurface1933(mesh.material, { layer: GRAVEL, light, strength: .5, relief: .5, rough: .85, broad: .2 }), true);
    meshes.push(strip(mesh));
  }

  // Cinder alleys and the paving in front of the shops. T-4437: each takes the existing 1904
  // surface sheet for its kind (earth and cinders; the Portland cement walk) once it loads.
  if (fabric.alleys.length) {
    const mesh = new T.Mesh(ribbon(fabric.alleys, 4.88, ground, .035),
      mat({ color: '#6e675d', ...sidewalkBias }));
    mesh.name = 'context:fair:south-fabric:alleys';
    mesh.receiveShadow = true;
    surface(mesh, 'pbr/alley/earth_and_cinders', 4, light);
    applySurface1933(mesh.material, { layer: GRAVEL, light, wear: true, strength: .8, crack: 0, oil: .2, seam: 0, broad: .22 });
    meshes.push(strip(mesh));
  }
  if (fabric.aprons.length) {
    const mesh = new T.Mesh(polygons([...fabric.aprons, ...frontWalks, ...platWalks], ground, .03),
      mat({ color: '#b7afa0', ...sidewalkBias }));
    mesh.name = 'context:fair:south-fabric:shop-paving';
    mesh.receiveShadow = true;
    surface(mesh, 'pbr/walk/portland_cement_walk', 3.048, light);
    applySurface1933(mesh.material, { layer: CONCRETE, light, wear: true, strength: .9, crack: .3, oil: .12, seam: .2 });
    meshes.push(strip(mesh));
  }
  // The field packs before its meshes are drawn: it hangs from the first of them.
  meshes[0]?.add(field);
  for (const mesh of meshes) pieces.push({ mesh, record });
  // T-4573: the main streets' lamps (their own record), lit from dusk.
  pieces.push(...southLamps(doc, ground, confidence, detail, field).pieces);
  return { pieces };
}
