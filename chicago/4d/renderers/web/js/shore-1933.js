// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * shore-1933.js — the edge of the 1933 lagoons, and the fair's lamps lying on their water (T-4598).
 *
 * The fair's ground (terrain epoch e1933_burnham_park) runs down to the lagoon as one even
 * slope, so lawn met water in a ruled line with nothing at the edge. The terrain and the water
 * sheet are shared and are not touched here: this module traces the waterline off the same
 * heightfield the ground is drawn from and draws the edge along it, as its own meshes.
 *
 * What the pictures on file show (docs/RESEARCH/worlds-fairs/1933/LAGOON.md § "The banks"):
 *  - Official Guide p. 56, across the lagoon to the Electrical Group on Northerly Island: a pale,
 *    low, upright wall follows the island's bank in long straight runs, with planting above it.
 *  - Official Guide p. 31, the mainland bank below the court of the Hall of Science: a grassed
 *    slope with a continuous fringe of tall pale grass standing in the water's edge.
 *  - Official Guide p. 28, the lagoon by night: every bright thing on a bank lies on the water as
 *    a long broken streak towards the camera.
 * So the island's lagoon bank gets the wall (a face, a coping and a grassed shelf behind it up to
 * the ground), the mainland's gets the fringe, and each fair lamp near either bank gets its
 * streak. How far either treatment ran beyond the two photographs, the wall's height and
 * section, and the fringe's height are reconstructed (L-1933-lagoon-banks-4598). The lake
 * side of the island and the shore south of the lagoon are lake-shore-1933.js (T-4605).
 *
 * Wired through lagoon-boats-1933.js, whose pieces context.js already adds, counts and picks.
 */
import * as T from 'three';
import { GRASS_GRAIN_M, GRASS_GRAIN_PX, grassGrainPixels } from './grass-grain.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { fairLight, fairGain } from './fair-lighting-1933.js';
import { ULTRA_WATER } from './ultra.js';
import { lakeShore, lakeEdge, LAKE_BOX } from './lake-shore-1933.js';

/** The July 1933 lake stage the lagoon stands at (terrain_spec.json water_surface_m). */
export const SHORE_LEVEL = -.589;
/** The ground the lagoons lie in: Northerly Island and the mainland bank facing it. */
const BOX = { e0: 1930, e1: 2700, n0: -3920, n1: -2180 };
/** The lagoon's reach: north of this it is the harbour by the Shedd, south of it the lake. */
const NORTH = -2222, SOUTH = -3835;
/** Northerly Island's spine, east by northing: a bank west of it faces the lagoon. */
const SPINE = [[-3835, 2400], [-3700, 2400], [-3500, 2390], [-3350, 2397], [-3120, 2370], [-3000, 2344],
  [-2960, 2400], [-2900, 2443], [-2700, 2445], [-2500, 2430], [-2222, 2440]];
/** The wall: its face stands this far out from the waterline, and its coping this high over the water. */
export const WALL = { out: .55, top: .74, coping: .48, lip: .08, foot: .5 };

/**
 * The floodlit fronts that face the lagoon: [east, north, light's height over the water, half
 * width, optional XZ normal of the red face], brightest first. Worked out from the surveyed footprints by tools/shore_fronts_1933.mjs
 * (`--check` holds this table to them); the lit buildings are merged into district tiles in the
 * scene, so they cannot be read off it as the lamps are.
 */
// electrical_court 6, federal_building 3, hall_of_science_1933 6, horticultural_1933 6, electrical_radio 6, administration_1933 4, hall_of_religion 2, sears_roebuck 1, dairy_exhibit 2, streets_paris 1, time_fortune_1933 2, john_g_shedd_aquarium 1
export const FRONTS = [
  [2306.8, -3131.8, 18.7, 2.8],
  [2306.4, -3119.8, 18.9, 2.8],
  [2348.3, -2741.1, 30.4, 3.1, 0.995, -0.102],
  [2368.4, -2724.4, 30.4, 3.1, -0.285, 0.959],
  [2315.7, -3126.2, 12.8, 7.7],
  [2371.4, -2751.8, 30.4, 3.1, -0.523, -0.853],
  [2316.7, -3144.4, 13.2, 7.7],
  [2324.8, -3159.1, 13.2, 7.9],
  [2086.4, -2961.5, 7.7, 5.3],
  [2336.9, -3496.6, 11.4, 6.4],
  [2339.1, -3481.6, 11.4, 6.4],
  [2341.3, -3466.7, 11.4, 6.4],
  [2355.4, -3052.6, 21.3, 3],
  [2039.1, -2428, 11.2, 8.2],
  [2355.9, -3034.9, 21.3, 3],
  [2373, -3052.7, 21.3, 3],
  [2068.7, -3542.6, 8.4, 4],
  [2372.9, -3033.5, 21.3, 3],
  [2091.5, -3123.3, 8.9, 4.7],
  [2079.7, -3128.3, 8.9, 7.6],
  [1931.9, -2516.6, 20.6, 5],
  [2024.9, -2474.2, 9.4, 5.1],
  [2313.5, -2421.8, 9.4, 2.6],
  [2361.8, -3127.1, 14, 9],
  [2323.9, -3106.8, 8.9, 8],
  [2210.7, -3836.1, 6.2, 6.4],
  [2334.5, -3514.1, 8.5, 8.5],
  [2331.9, -3534.1, 8.5, 8.5],
  [2014.2, -3216.9, 10.7, 2.7],
  [2343.7, -3448.7, 8.5, 8.9],
  [2317.8, -3052.1, 11.2, 7.2],
  [2006.7, -2945.2, 16.3, 3.1],
  [2061.7, -3128.7, 8.9, 7.6],
  [2013.9, -3201, 10.7, 2.7],
  [2324.1, -2428.3, 9.4, 2.8],
  [1999.9, -2958, 16.3, 3.1],
  [2057, -3533.4, 7, 8.4],
  [2001, -2437.1, 11.2, 7.7],
  [2000.9, -2418.8, 11.2, 7.7],
  [1984.1, -2186.5, 10.3, 6.7],
];

function spine(n) {
  for (let i = 1; i < SPINE.length; i++) {
    if (n <= SPINE[i][0]) {
      const [a, x] = SPINE[i - 1], [b, y] = SPINE[i];
      return x + (y - x) * (n - a) / (b - a);
    }
  }
  return SPINE.at(-1)[1];
}
/** Which lagoon bank a waterline point belongs to: 'mainland', 'island', or null (the lake, the harbour). */
export function lagoonBank(e, n) {
  if (n > NORTH || n < SOUTH) return null;
  if (e < 2200) return 'mainland';
  return e < spine(n) ? 'island' : null;
}

/** The waterline as polylines, by marching squares over the heightfield (step in metres). */
export function traceShore(ground, step = 4, level = SHORE_LEVEL, box = BOX) {
  const nx = Math.round((box.e1 - box.e0) / step), ny = Math.round((box.n1 - box.n0) / step), row = nx + 1;
  const v = new Float32Array(row * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const h = ground(box.e0 + i * step, box.n0 + j * step) - level;
    v[j * row + i] = h === 0 ? 1e-4 : h;
  }
  const at = (i, j) => v[j * row + i];
  // An edge's crossing, keyed by the edge so neighbouring cells share one point.
  const points = new Map(), links = new Map();
  function crossing(i, j, across) {
    const id = 2 * (j * row + i) + (across ? 0 : 1);
    if (!points.has(id)) {
      const a = at(i, j), b = across ? at(i + 1, j) : at(i, j + 1), t = a / (a - b);
      points.set(id, [box.e0 + (i + (across ? t : 0)) * step, box.n0 + (j + (across ? 0 : t)) * step]);
    }
    return id;
  }
  function link(a, b) {
    for (const [p, q] of [[a, b], [b, a]]) { if (!links.has(p)) links.set(p, []); links.get(p).push(q); }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j) > 0, b = at(i + 1, j) > 0, c = at(i + 1, j + 1) > 0, d = at(i, j + 1) > 0;
    const S = a !== b ? crossing(i, j, true) : null, E = b !== c ? crossing(i + 1, j, false) : null;
    const N = d !== c ? crossing(i, j + 1, true) : null, W = a !== d ? crossing(i, j, false) : null;
    const cut = [S, E, N, W].filter(k => k !== null);
    if (cut.length === 2) link(cut[0], cut[1]);
    else if (cut.length === 4) {
      // A saddle: the cell's mean says which pair of corners the land joins.
      const land = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) > 0;
      if (a === land) { link(S, E); link(N, W); } else { link(S, W); link(N, E); }
    }
  }
  const used = new Set(), lines = [];
  function walk(start) {
    const ids = [start];
    used.add(start);
    for (let at = start; ;) {
      const next = links.get(at).find(k => !used.has(k));
      if (next === undefined) break;
      used.add(next); ids.push(next); at = next;
    }
    return ids;
  }
  for (const [id, to] of links) if (to.length === 1 && !used.has(id)) lines.push({ pts: walk(id).map(k => points.get(k)), closed: false });
  for (const id of links.keys()) if (!used.has(id)) lines.push({ pts: walk(id).map(k => points.get(k)), closed: true });
  return lines;
}

// The 5 m field leaves stair-steps in a traced line: ease them, then pace the line out evenly.
function eased(pts, closed, passes = 3) {
  let p = pts;
  for (let k = 0; k < passes; k++) {
    p = p.map((q, i) => {
      if (!closed && (i === 0 || i === p.length - 1)) return q;
      const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
      return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
    });
  }
  return p;
}
function paced(pts, closed, pace) {
  const src = closed ? [...pts, pts[0]] : pts, out = [src[0]];
  let need = pace;
  for (let i = 1; i < src.length; i++) {
    let [ae, an] = src[i - 1];
    const [be, bn] = src[i];
    let left = Math.hypot(be - ae, bn - an);
    while (left >= need) {
      const t = need / left;
      ae += (be - ae) * t; an += (bn - an) * t;
      out.push([ae, an]);
      left -= need; need = pace;
    }
    need -= left;
  }
  return out;
}

/**
 * The lagoon's banks as runs of evenly paced waterline points, each with the unit direction
 * uphill (me, mn) and its distance along the run (s): [{ kind: 'mainland'|'island', pts }].
 */
export function shoreRuns(ground, pace = 3, level = SHORE_LEVEL) {
  return pacedRuns(ground, pace, level, BOX, lagoonBank);
}
/** The lake's edge, the same way: [{ kind: 'stone'|'sand', pts }]. */
export function lakeRuns(ground, pace = 4, level = SHORE_LEVEL) {
  return pacedRuns(ground, pace, level, LAKE_BOX, (e, n) => lakeEdge(e, n, lagoonBank(e, n)));
}
function pacedRuns(ground, pace, level, box, kindAt) {
  const runs = [];
  for (const { pts, closed } of traceShore(ground, 4, level, box)) {
    if (pts.length < 6) continue;
    const line = paced(eased(pts, closed), closed, pace);
    let run = null, before = null;
    for (const [e, n] of line) {
      const kind = kindAt(e, n);
      if (!kind) { run = before = null; continue; }
      // Uphill is landward. Read over 3 m each way, wider than a cell's crease.
      let me = ground(e + 3, n) - ground(e - 3, n), mn = ground(e, n + 3) - ground(e, n - 3);
      const len = Math.hypot(me, mn);
      if (len < .05) { run = before = null; continue; }
      me /= len; mn /= len;
      if (!run || run.kind !== kind) {
        runs.push(run = { kind, pts: [] });
        // Where one lake edge turns into the other they share the point between them.
        if (before && box === LAKE_BOX) run.pts.push({ ...before, s: 0 });
      }
      const last = run.pts.at(-1);
      run.pts.push(before = { e, n, me, mn, s: last ? last.s + Math.hypot(e - last.e, n - last.n) : 0 });
    }
  }
  return runs.filter(r => r.pts.length >= 4);
}

// A small steady hash for the fringe's ragged top and its gaps.
const hash = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

function canvasTexture(width, height, paint) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  paint(c.getContext('2d'), width, height);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
// Tall grass against clear: a thick foot, blades thinning to the top, a few seed heads.
function fringeTexture() {
  return canvasTexture(512, 128, (g, w, h) => {
    const tones = ['#7f8f4a', '#98a05a', '#b3ad6c', '#6c8040', '#c6bd82', '#8a9650', '#a7a763'];
    for (let i = 0; i < 520; i++) {
      const x = hash(i, 1) * w, tall = i < 300 ? .3 + .3 * hash(i, 2) : .55 + .45 * hash(i, 2);
      const top = h * (1 - tall), lean = (hash(i, 3) - .5) * 26 * tall, foot = 1.6 + 2.2 * hash(i, 4);
      g.fillStyle = tones[i % tones.length];
      for (const shift of [-w, 0, w]) {
        g.beginPath();
        g.moveTo(x + shift - foot, h); g.lineTo(x + shift + foot, h);
        g.quadraticCurveTo(x + shift + lean * .4 + .8, (h + top) / 2, x + shift + lean + .5, top);
        g.quadraticCurveTo(x + shift + lean * .4 - .8, (h + top) / 2, x + shift - foot, h);
        g.fill();
        if (i % 9 === 0 && tall > .7) g.fillRect(x + shift + lean - 1.2, top - 1, 2.6, 9);
      }
    }
  });
}
// Use the same short July lawn and metre scale as the rising bank. The
// terrain packs grain height in R, normal components in GB and blade marks
// in A. Decode once so only the shelf's vertex alpha feathers its edge.
function lawnTexture() {
  const grain = grassGrainPixels({ surface: true, shortLawn: true });
  for (let i = 0; i < grain.length; i += 4) {
    const value = 65 + 1.4 * grain[i];
    const shoot = (grain[i+3] - 192) / 63;
    grain[i] = value + 32 * Math.max(0, -shoot);
    grain[i+1] = value + 24 * Math.max(0, shoot);
    grain[i+2] = value;
    grain[i+3] = 255;
  }
  const tex = new T.DataTexture(new Uint8Array(grain.buffer), GRASS_GRAIN_PX, GRASS_GRAIN_PX);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * The lamps' streaks: one instanced draw, laid on the water towards whoever is looking.
 * A light h above the water, seen from an eye c above it at a ground distance D, mirrors at
 * D·h/(h+c) from its foot. A ripple tipped by half the difference between the eye's depression
 * and the light's elevation sends the light to the eye from anywhere else on that line, so the
 * glint is drawn out into a path, bright where little tip is needed (Official Guide p. 28). It
 * narrows towards the eye as the light's own picture does. Land, hulls and decks hide it by depth.
 */
function streakMesh(capacity, confidence, light) {
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const lamp = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const hue = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const redFace = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  geo.setAttribute('aRedFace', redFace);
  geo.setAttribute('aLamp', lamp);
  geo.setAttribute('aHue', hue);
  geo.instanceCount = 0;
  const uniforms = {
    uFairLight: fairLight, uFairGain: fairGain, uWater: { value: SHORE_LEVEL }, uShimmer: { value: 0 },
    uPixel: { value: .003 }, uReach: { value: 520 }, uUltra: ULTRA_WATER,
    // The lagoon's ripples, as a slope: a calm evening's, so the paths stand long and narrow.
    uRipple: { value: .07 },
    uHidden: confidence?.uniforms?.uHideLevel ?? { value: new T.Vector3() },
  };
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aLamp;
      attribute vec3 aHue;
      attribute vec2 aRedFace;
      uniform float uWater, uPixel, uReach, uRipple;
      varying vec3 vHue;
      varying vec4 vPath;
      varying vec3 vAt;
      varying float vHigh;
      void main(){
        vec2 to=cameraPosition.xz-aLamp.xy;
        float D=max(length(to),1.);
        vec2 dir=to/D, side=vec2(-dir.y,dir.x);
        float eye=max(cameraPosition.y-uWater,.4), h=aLamp.z;
        // The mirror point lies where the eye's depression equals the light's elevation.
        // Ripples of slope uRipple carry the glint to either side of it: the path runs
        // from where the light stands five slopes higher to where the eye looks five lower.
        float edge=min(1.45,atan(h+eye,D)+5.*uRipple);
        float s=mix(h/tan(edge),D-eye/tan(edge),position.y);
        float r=D-s, range=length(vec2(r,eye));
        // The picture of a light of this width, at this point on its way to the eye.
        float true_w=aLamp.w*r/D+.1;
        // Official Guide, scan 124. The two inward faces seen from
        // the west bank cast broken red columns beside the pale shaft.
        // Allow some lateral scatter in the reflected flutes, tapering
        // to zero at the light and the eye. Other fronts keep their width.
        vec3 hue=aHue;
        if(dot(aRedFace,aRedFace)>.5){
          float red=smoothstep(0.,.44,dot(dir,aRedFace));
          hue=mix(vec3(.61,.59,.54),vec3(1.,.034,.019),red);
          true_w+=.047*s*r/D;
        }
        float half_w=max(true_w,.85*uPixel*range);
        vec2 p=aLamp.xy+dir*s+side*(position.x*half_w);
        vAt=vec3(p,1.-smoothstep(.72*uReach,uReach,D));
        vHue=hue*(true_w/half_w);
        vPath=vec4(position.x,s,r,eye);
        vHigh=h;
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,uWater+.03,p.y,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float uFairLight,uFairGain,uShimmer,uUltra,uRipple;
      uniform vec3 uHidden;
      varying vec3 vHue;
      varying vec4 vPath;
      varying vec3 vAt;
      varying float vHigh;
      void main(){
        if(uHidden.z>.5)discard;
        // How far a ripple must tip to send the light to the eye from here.
        float tilt=.5*(atan(vPath.w,max(vPath.z,.01))-atan(vHigh,max(vPath.y,.01)));
        float along=exp(-tilt*tilt/(uRipple*uRipple));
        // Wavelets break the path into short dashes with ragged sides, never quite dark
        // between; where a pixel spans more than a dash the far water takes an even share.
        vec2 w=vAt.xy*2.3;
        float calm=smoothstep(.5,2.4,length(fwidth(w)));
        float dash=sin(dot(w,vec2(1.31,.47))+1.7*sin(dot(w,vec2(.23,-.61))+uShimmer))
                  *sin(dot(w,vec2(-.39,1.73))+1.3*sin(dot(w,vec2(.71,.19))-.7*uShimmer));
        // T-4842. Short cross-waves scatter the reflected lamps into
        // bright slivers. Restore the average as their width falls below
        // a pixel and narrow the path at the crests between glints.
        float chop=sin(dot(w,vec2(-1.33,3.42))+2.6*uShimmer+dash);
        float resolved=1.-smoothstep(.2,1.3,length(fwidth(w)));
        float crest=smoothstep(.14,.87,.66*chop+.67*dash);
        float broken=mix(.45+.8*smoothstep(-.3,.55,dash),.85,calm);
        broken*=1.+resolved*(2.1*crest-.45);
        float u=vPath.x+(1.-calm)*.3*sin(dot(w,vec2(.83,2.9))+uShimmer);
        u=u*(1.+resolved*(.18-.52*crest))+.22*chop*resolved;
        float amount=along*exp(-3.2*u*u)*broken*vAt.z*uFairLight*uFairGain*(1.-.6*uUltra);
        gl_FragColor=vec4(vHue,min(1.,amount));
      }`,
  });
  mat.forceSinglePass = true;
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'context:fair:lagoon_shore_1933:lights';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.raycast = () => {};
  mesh.visible = false;
  let count = 0;
  /** Lay down lights: [{ e, n, h (m above the water), w (half width, m), rgb }]. */
  mesh.userData.add = (lights) => {
    for (const { e, n, h, w = .34, rgb = [.8, .6, .33], nx = 0, nz = 0 } of lights) {
      if (count >= capacity) break;
      lamp.setXYZW(count, e, -n, h, w);
      hue.setXYZ(count, ...rgb);
      redFace.setXY(count, nx, nz);
      count++;
    }
    geo.instanceCount = count;
    lamp.needsUpdate = hue.needsUpdate = redFace.needsUpdate = true;
  };
  mesh.userData.count = () => count;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const height = renderer.getDrawingBufferSize(size).y || 800;
    uniforms.uPixel.value = 2 / (Math.abs(camera.projectionMatrix.elements[5]) * height);
  };
  return mesh;
}
const size = new T.Vector2();

/**
 * Build the banks. `lights` are the module's own lamps (the landings'), laid down at once; the
 * fair's walk lamps are read off the lamplight mesh fair-lighting-1933.js draws, the first time
 * this is drawn beside it, so the streaks stand under the very lamps that are lit.
 * Returns { pieces: [{ mesh, record, hulls }], runs, census }.
 */
export function lagoonShore(ground, confidence, detail, lights = []) {
  const full = detail !== 'light';
  const runs = shoreRuns(ground, full ? 2.5 : 4);
  const L = SHORE_LEVEL;
  const tint = new T.Color();
  // The shelf's lawn, close to the terrain's own mown sward under the same sun.
  const lawn = new T.Color(0x6a743a);

  // ---- the island's wall: face, wet foot, coping ------------------------- //
  const wp = [], wc = [];
  function quad(a, b, c, d, color, out) {
    // Wind so the face looks along `out` (given east, up, north; north is drawn as -z, which
    // turns the winding over).
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const flip = ((uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2]) > 0;
    tint.set(color);
    for (const p of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) { wp.push(p[0], p[1], -p[2]); wc.push(tint.r, tint.g, tint.b); }
  }
  // ---- the shelf behind it, feathered into the lawn ---------------------- //
  const sp = [], sc = [], su = [], si = [];
  // T-4720. The order of the shore points doesn't tell us which way
  // is up. Even the two triangles of a row can disagree on tight bends
  // where the landward normals converge. Wind each in world X/Z.
  function shelfFace(a, b, c) {
    const i = a * 3, j = b * 3, k = c * 3;
    const up = (sp[j+2] - sp[i+2]) * (sp[k] - sp[i])
             - (sp[j] - sp[i]) * (sp[k+2] - sp[i+2]);
    if (up < 0) si.push(a, c, b);
    else si.push(a, b, c);
  }
  // ---- the mainland's fringe --------------------------------------------- //
  const fp = [], fc = [], fu = [], fn = [], fi = [];
  let wallM = 0, fringeM = 0;

  for (const run of runs) {
    const { pts } = run;
    if (run.kind === 'island') {
      wallM += pts.at(-1).s;
      const at = (p, d, y) => [p.e + p.me * d, y, p.n + p.mn * d];
      const rows = [];
      for (const p of pts) {
        // The shelf lies level behind the coping till the slope overtakes it, then rides the
        // ground, and its last metre fades out over the lawn.
        const lift = d => Math.max(ground(p.e + p.me * d, p.n + p.mn * d) + .07, L + WALL.top - .03);
        const turf = d => Math.max(ground(p.e + p.me * d, p.n + p.mn * d), L) + .06;
        rows.push([[-.1, L + WALL.top - .03, 1], [1.5, lift(1.5), 1], [3.2, lift(3.2), 1], [4.6, turf(4.6), 1], [5.9, turf(5.9), 0]]
          .map(([d, y, a]) => ({ at: at(p, d, y), a })));
      }
      const base = sp.length / 3;
      for (const [k, row] of rows.entries()) for (const { at: [e, y, n], a } of row) {
        sp.push(e, y, -n);
        const shade = .92 + .16 * hash(k, 11);
        sc.push(lawn.r * shade, lawn.g * shade, lawn.b * shade, a);
        su.push(e / GRASS_GRAIN_M, n / GRASS_GRAIN_M);
      }
      for (let k = 1; k < rows.length; k++) for (let j = 1; j < 5; j++) {
        const a = base + (k - 1) * 5 + j - 1, b = base + k * 5 + j - 1;
        shelfFace(a, b, b + 1);
        shelfFace(a, b + 1, a + 1);
      }
      for (let k = 1; k < pts.length; k++) {
        const p = pts[k - 1], q = pts[k];
        const out = [-(p.me + q.me) / 2, 0, -(p.mn + q.mn) / 2], up = [0, 1, 0];
        const face = -WALL.out, lip = face - WALL.lip, back = face + WALL.coping;
        const under = L + WALL.top - .11;
        // A darker wet foot at the waterline, the face, then the coping standing proud of it.
        quad(at(p, face, L - WALL.foot), at(q, face, L - WALL.foot), at(q, face, L + .09), at(p, face, L + .09), k % 2 ? 0x8b8676 : 0x868170, out);
        quad(at(p, face, L + .09), at(q, face, L + .09), at(q, face, under), at(p, face, under), k % 3 ? 0xcbc4b1 : 0xc4bda9, out);
        quad(at(p, lip, under), at(q, lip, under), at(q, face, under), at(p, face, under), 0xa9a391, [0, -1, 0]);
        quad(at(p, lip, under), at(q, lip, under), at(q, lip, L + WALL.top), at(p, lip, L + WALL.top), 0xdbd5c4, out);
        quad(at(p, lip, L + WALL.top), at(q, lip, L + WALL.top), at(q, back, L + WALL.top), at(p, back, L + WALL.top), k % 2 ? 0xdfd9c9 : 0xd8d2c1, up);
      }
    } else {
      fringeM += pts.at(-1).s;
      // Two ragged ribbons: one standing in the water's edge and leaning over it, one a pace up the bank.
      for (const [d, tall, lean, key] of [[-.3, 1, .26, 0], [.55, .85, .1, 1]]) {
        let base = -1;
        for (const [k, p] of pts.entries()) {
          const gap = hash(Math.floor(p.s / 7) + 400 * key, 21) < .1;
          if (gap) { base = -1; continue; }
          const e = p.e + p.me * d, n = p.n + p.mn * d;
          const foot = Math.max(L, ground(e, n)) - .06, h = tall * (.82 + .42 * hash(k, 31 + key));
          const first = fp.length / 3;
          fp.push(e, foot, -n, e - p.me * lean * h, foot + h, -(n - p.mn * lean * h));
          const shade = .86 + .2 * hash(k, 41 + key);
          fc.push(shade, shade, shade, shade, shade, shade);
          fu.push(p.s / 2.6 + .37 * key, 0, p.s / 2.6 + .37 * key, 1);
          // Lit as standing grass from either side: the normal leans up and out over the water.
          for (let j = 0; j < 2; j++) fn.push(-p.me * .45, .89, p.mn * .45);
          if (base >= 0) fi.push(base, first, first + 1, base, first + 1, base + 1, base, first + 1, first, base, base + 1, first + 1);
          base = first;
        }
      }
    }
  }

  const pieces = [];
  const record = {
    id: 'lagoon_shore_1933', label: 'Lagoon bank', confidence: 'reconstructed',
    note: 'The Official Guide’s photographs show a pale low wall along the island’s lagoon bank below the Electrical Group (p. 56) and a fringe of tall grass in the water’s edge below the Hall of Science (p. 31). The waterline is the April 1933 Sanborn shore. How far each ran, and the wall’s height and section, are reconstructed.',
    source_ids: ['century_of_progress_1933_official_guide', 'sanborn_1933_century_progress'],
  };
  const flat = n => new T.BufferAttribute(new Float32Array(n).fill(.5), 1);

  const wallGeo = new T.BufferGeometry();
  wallGeo.setAttribute('position', new T.Float32BufferAttribute(wp, 3));
  wallGeo.setAttribute('color', new T.Float32BufferAttribute(wc, 3));
  wallGeo.setAttribute('_confidence', flat(wp.length / 3));
  wallGeo.computeVertexNormals();
  const wallMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  if (wp.length) applyFairFinish(wallGeo, wallMat, 'lagoon_shore_1933');
  confidence?.patch(wallMat);
  const wall = new T.Mesh(wallGeo, wallMat);
  wall.name = 'context:fair:lagoon_shore_1933';
  wall.castShadow = wall.receiveShadow = true;
  pieces.push({ mesh: wall, record, hulls: [] });

  const shelfGeo = new T.BufferGeometry();
  shelfGeo.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  shelfGeo.setAttribute('color', new T.Float32BufferAttribute(sc, 4));
  shelfGeo.setAttribute('uv', new T.Float32BufferAttribute(su, 2));
  shelfGeo.setAttribute('_confidence', flat(sp.length / 3));
  shelfGeo.setIndex(si);
  shelfGeo.computeVertexNormals();
  const shelfMat = new T.MeshStandardMaterial({
    vertexColors: true, map: lawnTexture(), roughness: 1, transparent: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  confidence?.patch(shelfMat);
  const shelf = new T.Mesh(shelfGeo, shelfMat);
  shelf.name = 'context:fair:lagoon_shore_1933:shelf';
  shelf.receiveShadow = true;
  shelf.raycast = () => {};
  wall.add(shelf);

  const fringeGeo = new T.BufferGeometry();
  fringeGeo.setAttribute('position', new T.Float32BufferAttribute(fp, 3));
  fringeGeo.setAttribute('color', new T.Float32BufferAttribute(fc, 3));
  fringeGeo.setAttribute('uv', new T.Float32BufferAttribute(fu, 2));
  fringeGeo.setAttribute('normal', new T.Float32BufferAttribute(fn, 3));
  fringeGeo.setAttribute('_confidence', flat(fp.length / 3));
  fringeGeo.setIndex(fi);
  const fringeMap = fringeTexture();
  const fringeMat = new T.MeshStandardMaterial({
    vertexColors: true, map: fringeMap, color: fringeMap ? 0xffffff : 0x98a05a, roughness: 1, alphaTest: .4,
  });
  confidence?.patch(fringeMat);
  const fringe = new T.Mesh(fringeGeo, fringeMat);
  fringe.name = 'context:fair:lagoon_shore_1933:fringe';
  fringe.receiveShadow = true;
  fringe.raycast = () => {};
  wall.add(fringe);

  const streaks = streakMesh(full ? 180 : 110, confidence, !full);
  streaks.userData.add(lights);
  // The floodlit fronts lie on the water as broad pale columns, the nearer and taller first.
  const fronts = FRONTS.slice(0, full ? 40 : 24);
  streaks.userData.add(fronts.map(([e, n, h, w, nx, nz]) => ({ e, n, h, w, nx, nz, rgb: [.2, .185, .155] })));
  wall.add(streaks);

  // The walk lamps, once: those within a short cast of either bank, nearest first.
  let tries = 0, gathered = false;
  const banks = runs.flatMap(r => r.pts.filter((p, i) => i % 2 === 0));
  function gather() {
    const glow = wall.parent?.getObjectByName('context:fair:lamplight');
    if (!glow?.isInstancedMesh) return ++tries > 900;
    const m = glow.instanceMatrix.array, near = [];
    for (let i = 0; i < glow.count; i++) {
      const e = m[i * 16 + 12], y = m[i * 16 + 13], n = -m[i * 16 + 14], head = m[i * 16 + 5];
      if (!lagoonBankReach(e, n)) continue;
      let best = Infinity;
      for (const p of banks) { const d = (p.e - e) ** 2 + (p.n - n) ** 2; if (d < best) best = d; }
      if (best < 46 ** 2) near.push({ e, n, h: y + head - L, w: .34, d: best });
    }
    near.sort((a, b) => a.d - b.d);
    streaks.userData.add(near);
    return true;
  }
  wall.onBeforeRender = () => {
    if (!gathered) gathered = gather();
    streaks.visible = fairLight.value > 0 && streaks.userData.count() > 0;
  };
  // An empty wall (a field with no island bank) would never be drawn, so never gather.
  wall.frustumCulled = false;

  const census = {
    wall_m: Math.round(wallM), fringe_m: Math.round(fringeM),
    triangles: { wall: wp.length / 9, shelf: si.length / 3, fringe: fi.length / 3, lights: 2 },
    fronts: fronts.length,
    draws: { day: 3, night: 4 },
  };
  // T-4605: the lake side.
  const lake = lakeShore(ground, confidence, detail, lakeRuns(ground, full ? 4 : 6), L);
  pieces.push(...lake.pieces);
  return { pieces, runs, census, streaks, lake };
}
// A lamp can only lie on the lagoon from between the mainland drive and the island's lake side.
function lagoonBankReach(e, n) {
  return n < NORTH + 60 && n > SOUTH - 60 && e > 1960 && e < spine(Math.min(NORTH, Math.max(SOUTH, n))) + 40;
}
