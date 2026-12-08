/**
 * landmark-dress.js — a landmark with a picture of it, built to the picture (T-3879).
 *
 * The owner, 2026-11-29, on the 1871 Union Depot drawn as plain masses beside C. R. Clark's
 * photograph of it: "you need to do photo matches here, the windows are definitely off, the
 * brick surface etc." and "look at the 1904 architecture kit". So a landmark record may carry
 * a `dress` (data/landmarks/research.json, passed through by tools/build_landmarks.py), and
 * this module builds it at load in place of its plain parts:
 *
 *  * WALLS of the 1904 kit's stone (K02, assets/textures/prairie_1904_stone): its web base
 *    colour and normal maps, metric UVs, each block on its own window of the tile. The K02
 *    rule is kept: the maps carry what lies inside one stone's face, and the courses, the
 *    blocks, the rock-faced projection and the arrises are GEOMETRY — every course its own
 *    height, every block its own length, tone and projection, its beds chamfered so the
 *    courses read in a raking sun as the photograph's do.
 *  * OPENINGS as the K06 window kit makes them: a true hole through the wall, a reveal on
 *    every edge, a stone sill, a voussoir ring or a lintel, a frame, sash bars and the glass
 *    set back in the reveal; doors as panelled leaves under a fanlight; a carriage arch as a
 *    deep dark passage; an oculus as a ring of stone round a round light.
 *  * THE FRONT'S LINES: a plinth, string courses, pilaster strips, a corbel table under a
 *    crenellated parapet, a tower's machicolated battlement and its corner turrets.
 *  * THE YARD before it: barrels, crates and cases (street-furniture.js's own goods) and the
 *    telegraph pole of the photograph.
 *
 * What is ours is the liberty the record names (L-union-depot-3879): every dimension is read
 * from the print by eye, the stone's colour is not in a sepia print, and the faces the print
 * does not show repeat the ones it does.
 *
 * Detail: `full` lays every block with its chamfered beds; `balanced` every block flat;
 * `light` each wall run as one textured face. The openings and the lines are the same on all.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { weather } from './weathering.js';
import { resolveBases } from './scene-loader.js';
import { barrelGeometry, crateGeometry, packingCaseGeometry, poleGeometry } from './street-furniture.js';

const SHEET_DIR = 'textures/prairie_1904_stone/';
const ARC = { full: 12, balanced: 10, light: 8 };
const BEVEL_M = 0.05;           // the arris chamfer a course bed reads by
const HEAD_JOINT_M = 0.007;     // half a head joint
const REVEAL_M = 0.24;          // outer face to the frame: a masonry wall's outer leaf
const DOOR_REVEAL_M = 0.36;
const ARCH_DEPTH_M = 1.4;       // a carriage arch's passage, dark beyond

const lin = (rgb) => { const c = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
const PAINT = {
  sash: [0.78, 0.75, 0.67], frame: [0.7, 0.67, 0.6], door: [0.18, 0.13, 0.1], doorRail: [0.24, 0.18, 0.13],
  dark: [0.035, 0.033, 0.03], glass: [0.07, 0.08, 0.085], roof: [0.2, 0.2, 0.21], mortar: [0.3, 0.28, 0.25],
};

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** One merged mesh's arrays; `poly` winds a convex polygon to face `normal`. */
class Buf {
  constructor(uv = true) { this.p = []; this.n = []; this.uv = uv ? [] : null; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  poly(pts, uvs, normal, color) {
    if (pts.length < 3) return;
    const [a, b, c] = pts;
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const flip = nx * normal[0] + ny * normal[1] + nz * normal[2] < 0;
    const base = this.count;
    for (let k = 0; k < pts.length; k++) {
      this.p.push(pts[k][0], pts[k][1], pts[k][2]);
      this.n.push(normal[0], normal[1], normal[2]);
      if (this.uv) this.uv.push(uvs ? uvs[k][0] : 0, uvs ? uvs[k][1] : 0);
      const col = Array.isArray(color[0]) ? color[k] : color;
      this.c.push(col[0], col[1], col[2]);
    }
    for (let k = 1; k + 1 < pts.length; k++) {
      if (flip) this.i.push(base, base + k + 1, base + k); else this.i.push(base, base + k, base + k + 1);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(this.count).fill(1), 1));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** The web maps and tile of one K02 fabric. */
async function loadSheet(id, assetBase, max = 0) {
  const here = new URL(`${SHEET_DIR}${id}/`, assetBase);
  const res = await fetch(new URL('material.json', here), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} — ${new URL('material.json', here)}`);
  const doc = await res.json();
  const loader = new THREE.TextureLoader();
  const file = (map) => new URL(`${id}_${map}_web.jpg`, here).href;
  const [map, normalMap] = await Promise.all([loader.loadAsync(file('basecolor')), loader.loadAsync(file('normal_gl'))]);
  for (const t of [map, normalMap]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; }
  // 2026-12-01 (1871 dying on the owner's phone): Light draws the stone at `max` px, a quarter of its bytes
  if (max > 0 && typeof document !== 'undefined') for (const t of [map, normalMap]) {
    const img = t.image; const w = img?.width ?? 0, h = img?.height ?? 0;
    if (!(Math.max(w, h) > max)) continue;
    const k = max / Math.max(w, h), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    t.image = c; t.needsUpdate = true; paintedOnce(t);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  const tile = Array.isArray(doc.tile_m) ? Number(doc.tile_m[0]) : Number(doc.tile_m ?? 1.2);
  return { id, map, normalMap, tile: Number.isFinite(tile) && tile > 0 ? tile : 1.2 };
}

/** The fabrics every dressed landmark of a scene names, loaded once. A failed sheet is null:
 *  that landmark is still dressed, in its tint alone. */
export async function loadDressSheets(landmarks, { assetBase = null, problems = [], max = 0 } = {}) {
  const ids = new Set();
  for (const L of landmarks ?? []) if (L.dress) { ids.add(L.dress.stone ?? 'limestone_lemont'); ids.add(L.dress.trim ?? 'dressed_trim'); }
  const out = {};
  const at = assetBase ?? resolveBases().assetBase;
  await Promise.all([...ids].map(async (id) => {
    try { out[id] = await loadSheet(id, at, max); } catch (err) { out[id] = null; problems.push(`landmark stone ${id}: ${err.message}`); }
  }));
  return out;
}

/**
 * The faces of one mass in the landmark's frame (x across, z along, y up). A face runs
 * left to right as a person outside it sees it: `o` its origin on the wall line, `A` the
 * unit run along it, `N` the unit out of it.
 */
function sideFrame(m, side) {
  const [x0, x1] = m.x; const [z0, z1] = m.z;
  switch (side) {
    case '+x': return { o: [x1, z0], A: [0, 1], N: [1, 0], len: z1 - z0 };
    case '-x': return { o: [x0, z1], A: [0, -1], N: [-1, 0], len: z1 - z0 };
    case '+z': return { o: [x1, z1], A: [-1, 0], N: [0, 1], len: x1 - x0 };
    default: return { o: [x0, z0], A: [1, 0], N: [0, -1], len: x1 - x0 };
  }
}

/**
 * Build one dressed landmark. `L` is the built record (e, n, bearing, dress), `base` the
 * height its ground stands at, `sheets` the loaded fabrics, `terrain` for the yard's goods.
 * Returns the meshes (stone, trim, joinery, glass, goods) and a census.
 */
export function buildDress(L, { base, sheets = {}, detail = 'full', terrain = null, confidence = null }) {
  const D = L.dress;
  const t = (L.bearing * Math.PI) / 180;
  const u = [Math.sin(t), Math.cos(t)]; const v = [u[1], -u[0]];
  const W = (x, y, z) => [L.e + x * v[0] + z * u[0], base + y, -(L.n + x * v[1] + z * u[1])];
  const WN = (x, y, z) => [x * v[0] + z * u[0], y, -(x * v[1] + z * u[1])];
  const UP = [0, 1, 0]; const DOWN = [0, -1, 0];
  const arcK = ARC[detail] ?? 12;
  const blocks = detail !== 'light'; const chamfer = detail === 'full';
  const stoneSheet = sheets[D.stone ?? 'limestone_lemont'] ?? null;
  const trimSheet = sheets[D.trim ?? 'dressed_trim'] ?? null;
  const stoneTile = stoneSheet?.tile ?? 1.2; const trimTile = trimSheet?.tile ?? 0.9;
  const stoneTint = lin(D.stone_tint ?? [0.92, 0.86, 0.74]);
  const trimTint = lin(D.trim_tint ?? [0.96, 0.92, 0.84]);
  const sash = lin(D.sash ?? PAINT.sash); const frameCol = lin(D.frame ?? PAINT.frame);
  // a weathered course reads no paler than the wall it runs across (the print shows no light bands)
  const bandTint = trimTint.map((c) => c * 0.8);
  const stone = new Buf(); const trim = new Buf(); const joinery = new Buf(false); const glass = new Buf(false);
  const census = { blocks: 0, openings: 0, faces: 0 };
  const courseRange = D.course_m ?? [0.26, 0.46];
  const blockRange = D.block_m ?? [0.5, 1.25];

  // ---- the face being built -------------------------------------------------------------
  let F = null;
  const setFace = (fr, key) => {
    const { o, A, N, len } = fr;
    F = {
      len, key,
      P: (a, y, off) => W(o[0] + A[0] * a + N[0] * off, y, o[1] + A[1] * a + N[1] * off),
      OUT: WN(N[0], 0, N[1]), RIGHT: WN(A[0], 0, A[1]), LEFT: WN(-A[0], 0, -A[1]), IN: WN(-N[0], 0, -N[1]),
    };
    // Courses: each its own height, high and low alternating as the print lays them.
    const r = rng(hashStr(`${L.id}:${key}`));
    F.courses = [0];
    let y = 0; let hi = r() < 0.5;
    while (y < 60) {
      const [c0, c1] = courseRange; const mid = (c0 + c1) / 2;
      const h = hi ? mid + r() * (c1 - mid) : c0 + r() * (mid - c0);
      y += h; F.courses.push(y); hi = r() < 0.7 ? !hi : hi;
    }
    F.joints = F.courses.map(() => { const js = [-r() * blockRange[1]]; while (js[js.length - 1] < len + 2) js.push(js[js.length - 1] + blockRange[0] + r() * (blockRange[1] - blockRange[0])); return js; });
    F.seed = hashStr(`${L.id}:${key}:b`);
    census.faces++;
  };
  const blockLook = (ci, bi) => {
    const r = rng(F.seed ^ Math.imul(ci + 1, 73856093) ^ Math.imul(bi + 7, 19349663));
    const k = 0.58 + r() * 0.56; const warm = (r() - 0.5) * 0.12;
    return { col: [stoneTint[0] * k * (1 + warm), stoneTint[1] * k, stoneTint[2] * k * (1 - warm)],
      du: r(), dv: r(), proud: 0.01 + r() * 0.04, tilt: [(r() - 0.5) * 0.36, (r() - 0.5) * 0.3], pitch: 0.03 + r() * 0.06, rim: [r(), r(), r(), r()] };
  };
  const sUV = (a, y, du = 0, dv = 0) => [a / stoneTile + du, y / stoneTile + dv];

  /** A run of coursed wall from a0 to a1, y0 to y1, `off` out of the face line. */
  const wall = (a0, a1, y0, y1, off = 0) => {
    if (a1 - a0 < 0.01 || y1 - y0 < 0.01) return;
    const P = F.P;
    if (!blocks) {
      stone.poly([P(a0, y0, off), P(a1, y0, off), P(a1, y1, off), P(a0, y1, off)],
        [sUV(a0, y0), sUV(a1, y0), sUV(a1, y1), sUV(a0, y1)], F.OUT, stoneTint);
      return;
    }
    // the mortar behind the head joints
    stone.poly([P(a0, y0, off - 0.004), P(a1, y0, off - 0.004), P(a1, y1, off - 0.004), P(a0, y1, off - 0.004)],
      [sUV(a0, y0), sUV(a1, y0), sUV(a1, y1), sUV(a0, y1)], F.OUT, lin(PAINT.mortar));
    const C = F.courses;
    for (let ci = 0; ci + 1 < C.length && C[ci] < y1; ci++) {
      const cy0 = C[ci]; const cy1 = C[ci + 1];
      if (cy1 <= y0) continue;
      const by0 = Math.max(y0, cy0); const by1 = Math.min(y1, cy1);
      const js = F.joints[ci];
      for (let bi = 0; bi + 1 < js.length && js[bi] < a1; bi++) {
        const ja = js[bi]; const jb = js[bi + 1];
        if (jb <= a0) continue;
        const ba0 = Math.max(a0, ja + (ja > a0 ? HEAD_JOINT_M : 0)); const ba1 = Math.min(a1, jb - (jb < a1 ? HEAD_JOINT_M : 0));
        if (ba1 - ba0 < 0.01) continue;
        const look = blockLook(ci, bi);
        const p = off + look.proud;
        const bot = by0 === cy0 && chamfer ? BEVEL_M : 0; const top = by1 === cy1 && chamfer ? BEVEL_M : 0;
        const fy0 = by0 + bot; const fy1 = by1 - top;
        // a rock-faced stone's face is pitched, never a plane square to the wall: each block
        // leans its own way, so the courses catch the light block by block as in the print
        const nf = chamfer ? [F.OUT[0] + F.RIGHT[0] * look.tilt[0], look.tilt[1], F.OUT[2] + F.RIGHT[2] * look.tilt[0]] : F.OUT;
        const lf = Math.hypot(nf[0], nf[1], nf[2]);
        if (chamfer && ba1 - ba0 > 0.12 && fy1 - fy0 > 0.08) {
          // full: the pitched face itself, four facets rising to a crown off the stone's
          // centre, so each stone breaks the light into a lit and a shaded half
          const ca = ba0 + (ba1 - ba0) * (0.3 + look.du * 0.4); const cy = fy0 + (fy1 - fy0) * (0.3 + look.dv * 0.4);
          const crown = P(ca, cy, p + look.pitch);
          const cc = look.col.map((c) => c * 1.08); const ce = look.col.map((c) => c * 0.88);
          // the long edges break once each, the break standing a little proud, so no two
          // stones pitch alike
          const m0 = ba0 + (ba1 - ba0) * (0.25 + look.rim[0] * 0.5); const m1 = ba0 + (ba1 - ba0) * (0.25 + look.rim[1] * 0.5);
          const rim = [[ba0, fy0, 0], [m0, fy0, look.rim[2]], [ba1, fy0, 0], [ba1, fy1, 0], [m1, fy1, look.rim[3]], [ba0, fy1, 0]];
          for (let q = 0; q < rim.length; q++) {
            const [qa0, qy0, qd0] = rim[q]; const [qa1, qy1, qd1] = rim[(q + 1) % rim.length];
            const A = P(qa0, qy0, p + qd0 * look.pitch * 0.45); const B = P(qa1, qy1, p + qd1 * look.pitch * 0.45);
            const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]; const e2 = [crown[0] - A[0], crown[1] - A[1], crown[2] - A[2]];
            let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            if (n[0] * F.OUT[0] + n[1] * F.OUT[1] + n[2] * F.OUT[2] < 0) n = n.map((c) => -c);
            const ln = Math.hypot(...n);
            stone.poly([A, B, crown], [sUV(qa0, qy0, look.du, look.dv), sUV(qa1, qy1, look.du, look.dv), sUV(ca, cy, look.du, look.dv)],
              [n[0] / ln, n[1] / ln, n[2] / ln], [ce, ce, cc]);
          }
        } else {
          stone.poly([P(ba0, fy0, p), P(ba1, fy0, p), P(ba1, fy1, p), P(ba0, fy1, p)],
            [sUV(ba0, fy0, look.du, look.dv), sUV(ba1, fy0, look.du, look.dv), sUV(ba1, fy1, look.du, look.dv), sUV(ba0, fy1, look.du, look.dv)], [nf[0] / lf, nf[1] / lf, nf[2] / lf], look.col);
        }
        census.blocks++;
        if (bot) {
          const shade = look.col.map((c) => c * 0.5);
          const nb = [F.OUT[0] * BEVEL_M, -p, F.OUT[2] * BEVEL_M]; const lb = Math.hypot(...nb);
          stone.poly([P(ba0, by0, off), P(ba1, by0, off), P(ba1, fy0, p), P(ba0, fy0, p)],
            [sUV(ba0, by0, look.du, look.dv), sUV(ba1, by0, look.du, look.dv), sUV(ba1, fy0, look.du, look.dv), sUV(ba0, fy0, look.du, look.dv)],
            [nb[0] / lb, nb[1] / lb, nb[2] / lb], [shade, shade, look.col, look.col]);
        }
        if (top) {
          const lit = look.col.map((c) => c * 0.9);
          const nt = [F.OUT[0] * BEVEL_M, p, F.OUT[2] * BEVEL_M]; const lt = Math.hypot(...nt);
          stone.poly([P(ba0, fy1, p), P(ba1, fy1, p), P(ba1, by1, off), P(ba0, by1, off)],
            [sUV(ba0, fy1, look.du, look.dv), sUV(ba1, fy1, look.du, look.dv), sUV(ba1, by1, look.du, look.dv), sUV(ba0, by1, look.du, look.dv)],
            [nt[0] / lt, nt[1] / lt, nt[2] / lt], [look.col, look.col, lit, lit]);
        }
      }
    }
  };
  /** A plain stone face in any orientation (reveals, returns, backs), UVs from its own metres. */
  const plain = (pts, uvs, normal, col = stoneTint) => stone.poly(pts, uvs, normal, col);
  const tUV = (a, y) => [a / trimTile, y / trimTile];
  /** A dressed-stone box in the face frame: a0..a1, y0..y1, out o0..o1; `faces` picks f t b l r k(back). */
  const tbox = (a0, a1, y0, y1, o0, o1, faces = 'ftblr', col = trimTint) => {
    const P = F.P;
    if (faces.includes('f')) trim.poly([P(a0, y0, o1), P(a1, y0, o1), P(a1, y1, o1), P(a0, y1, o1)], [tUV(a0, y0), tUV(a1, y0), tUV(a1, y1), tUV(a0, y1)], F.OUT, col);
    if (faces.includes('k')) trim.poly([P(a0, y0, o0), P(a1, y0, o0), P(a1, y1, o0), P(a0, y1, o0)], [tUV(a0, y0), tUV(a1, y0), tUV(a1, y1), tUV(a0, y1)], F.IN, col);
    if (faces.includes('t')) trim.poly([P(a0, y1, o0), P(a1, y1, o0), P(a1, y1, o1), P(a0, y1, o1)], [tUV(a0, o0), tUV(a1, o0), tUV(a1, o1), tUV(a0, o1)], UP, col.map((c) => c * 1.04));
    if (faces.includes('b')) trim.poly([P(a0, y0, o0), P(a1, y0, o0), P(a1, y0, o1), P(a0, y0, o1)], [tUV(a0, o0), tUV(a1, o0), tUV(a1, o1), tUV(a0, o1)], DOWN, col.map((c) => c * 0.8));
    if (faces.includes('l')) trim.poly([P(a0, y0, o0), P(a0, y0, o1), P(a0, y1, o1), P(a0, y1, o0)], [tUV(o0, y0), tUV(o1, y0), tUV(o1, y1), tUV(o0, y1)], F.LEFT, col.map((c) => c * 0.92));
    if (faces.includes('r')) trim.poly([P(a1, y0, o0), P(a1, y0, o1), P(a1, y1, o1), P(a1, y1, o0)], [tUV(o0, y0), tUV(o1, y0), tUV(o1, y1), tUV(o0, y1)], F.RIGHT, col.map((c) => c * 0.92));
  };
  /** A joinery quad (sash bar, frame, door) in the face frame at depth `o` (negative = in). */
  const jq = (a0, a1, y0, y1, o, col, normal = F.OUT) => {
    const P = F.P;
    joinery.poly([P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)], null, normal, col);
  };

  // ---- openings ----------------------------------------------------------------------------
  /** An opening's outline in (a, y): its rect up to the spring, then its head's arc. */
  const arcPts = (op, r = 0) => {
    const R = (op.a1 - op.a0) / 2 + r; const cx = (op.a0 + op.a1) / 2;
    const pts = [];
    for (let k = 0; k <= arcK; k++) { const f = Math.PI - (Math.PI * k) / arcK; pts.push([cx + R * Math.cos(f), op.yt + R * Math.sin(f)]); }
    return pts;
  };
  const outline = (op) => (op.head === 'round'
    ? [[op.a0, op.ys], [op.a1, op.ys], ...arcPts(op).reverse()]
    : [[op.a0, op.ys], [op.a1, op.ys], [op.a1, op.yt], [op.a0, op.yt]]);
  const topOf = (op) => (op.kind === 'oculus' ? op.cy + op.r : op.head === 'round' ? op.yt + (op.a1 - op.a0) / 2 : op.yt);
  const botOf = (op) => (op.kind === 'oculus' ? op.cy - op.r : op.ys);

  /** The wall round a round head: the corners of its box above the arc. */
  const spandrels = (op, off = 0) => {
    const arc = arcPts(op); const crown = topOf(op); const P = F.P;
    for (let k = 0; k < arcK; k++) {
      const corner = k < arcK / 2 ? [op.a0, crown] : [op.a1, crown];
      const tri = [corner, arc[k], arc[k + 1]];
      plain(tri.map(([a, y]) => P(a, y, off + 0.012)), tri.map(([a, y]) => sUV(a, y)), F.OUT);
    }
  };
  /** The voussoir ring over a round head, its keystone proud: separate stones, as the print shows. */
  const voussoirs = (op, band = 0.26) => {
    const P = F.P;
    const n = Math.max(7, Math.round(((op.a1 - op.a0) / 2 + band / 2) * Math.PI / 0.32)) | 1;
    const cx = (op.a0 + op.a1) / 2; const R0 = (op.a1 - op.a0) / 2; const R1 = R0 + band;
    for (let s = 0; s < n; s++) {
      const f0 = Math.PI - (Math.PI * s) / n + 0.006; const f1 = Math.PI - (Math.PI * (s + 1)) / n - 0.006;
      const key = s === (n - 1) / 2; const R1k = key ? R1 + 0.08 : R1; const pr = key ? 0.07 : 0.045;
      const q = [[cx + R0 * Math.cos(f0), op.yt + R0 * Math.sin(f0)], [cx + R0 * Math.cos(f1), op.yt + R0 * Math.sin(f1)],
        [cx + R1k * Math.cos(f1), op.yt + R1k * Math.sin(f1)], [cx + R1k * Math.cos(f0), op.yt + R1k * Math.sin(f0)]];
      const tone = 0.93 + 0.12 * ((s * 7919) % 11) / 11; const col = trimTint.map((c) => c * tone);
      trim.poly(q.map(([a, y]) => P(a, y, pr)), q.map(([a, y]) => tUV(a, y)), F.OUT, col);
      // its outer edge, so the ring stands proud of the wall
      const fm = (f0 + f1) / 2;
      const radial = [F.RIGHT[0] * Math.cos(fm), Math.sin(fm), F.RIGHT[2] * Math.cos(fm)];
      trim.poly([P(q[3][0], q[3][1], 0), P(q[2][0], q[2][1], 0), P(q[2][0], q[2][1], pr), P(q[3][0], q[3][1], pr)],
        [tUV(0, 0), tUV(0.3, 0), tUV(0.3, 0.1), tUV(0, 0.1)], radial, col.map((c) => c * 0.88));
    }
  };
  /** Reveals: jambs, the arch soffit or head, the sill's floor. */
  const reveals = (op, depth) => {
    const P = F.P; const d = -depth;
    plain([P(op.a0, op.ys, 0), P(op.a0, op.ys, d), P(op.a0, op.yt, d), P(op.a0, op.yt, 0)],
      [sUV(0, op.ys), sUV(depth, op.ys), sUV(depth, op.yt), sUV(0, op.yt)], F.RIGHT, stoneTint.map((c) => c * 0.86));
    plain([P(op.a1, op.ys, 0), P(op.a1, op.ys, d), P(op.a1, op.yt, d), P(op.a1, op.yt, 0)],
      [sUV(0, op.ys), sUV(depth, op.ys), sUV(depth, op.yt), sUV(0, op.yt)], F.LEFT, stoneTint.map((c) => c * 0.86));
    plain([P(op.a0, op.ys, 0), P(op.a1, op.ys, 0), P(op.a1, op.ys, d), P(op.a0, op.ys, d)],
      [sUV(op.a0, 0), sUV(op.a1, 0), sUV(op.a1, depth), sUV(op.a0, depth)], UP, stoneTint.map((c) => c * 0.9));
    if (op.head === 'round') {
      const arc = arcPts(op); const cx = (op.a0 + op.a1) / 2;
      for (let k = 0; k < arcK; k++) {
        const [a, y] = arc[k]; const [b, z] = arc[k + 1];
        const ma = (a + b) / 2 - cx; const my = (y + z) / 2 - op.yt; const l = Math.hypot(ma, my) || 1;
        const inward = [-F.RIGHT[0] * ma / l, -my / l, -F.RIGHT[2] * ma / l];
        plain([P(a, y, 0), P(b, z, 0), P(b, z, d), P(a, y, d)], [sUV(k * 0.3, 0), sUV((k + 1) * 0.3, 0), sUV((k + 1) * 0.3, depth), sUV(k * 0.3, depth)], inward, stoneTint.map((c) => c * 0.8));
      }
    } else {
      plain([P(op.a0, op.yt, 0), P(op.a1, op.yt, 0), P(op.a1, op.yt, d), P(op.a0, op.yt, d)],
        [sUV(op.a0, 0), sUV(op.a1, 0), sUV(op.a1, depth), sUV(op.a0, depth)], DOWN, stoneTint.map((c) => c * 0.7));
    }
  };
  /** The glass (or a door's leaves) filling an outline at depth o. */
  const fill = (op, o, col, buf = glass) => {
    const pts = outline(op); const P = F.P;
    buf.poly(pts.map(([a, y]) => P(a, y, o)), null, F.OUT, col);
  };
  /** A window: frame, two sashes of two lights each, an arched head's fanlight bars. */
  const sashes = (op) => {
    const o = -REVEAL_M; const w = op.a1 - op.a0; const fr = 0.06; const cx = (op.a0 + op.a1) / 2;
    fill(op, o - 0.04, lin(PAINT.glass));
    if (detail === 'light') return;
    const col = sash; const fcol = frameCol;
    jq(op.a0, op.a0 + fr, op.ys, op.yt, o, fcol); jq(op.a1 - fr, op.a1, op.ys, op.yt, o, fcol);
    jq(op.a0, op.a1, op.ys, op.ys + 0.09, o, fcol);
    const mid = op.ys + (op.yt - op.ys) * (op.head === 'round' ? 0.52 : 0.5);
    jq(op.a0 + fr, op.a1 - fr, mid - 0.035, mid + 0.035, o - 0.01, col);           // meeting rails
    jq(op.a0 + fr, op.a1 - fr, op.ys + 0.09, op.ys + 0.15, o - 0.005, col);       // bottom rail
    if (w > 0.55) jq(cx - 0.018, cx + 0.018, op.ys + 0.1, op.yt, o - 0.012, col); // the muntin, two lights a sash
    if (op.head === 'round') {
      jq(op.a0 + fr, op.a1 - fr, op.yt - 0.03, op.yt + 0.03, o - 0.012, col);    // the spring bar
      const arc = arcPts(op); const inner = arcPts(op, -fr);
      for (let k = 0; k < arcK; k++) {
        const q = [arc[k], arc[k + 1], inner[k + 1], inner[k]];
        joinery.poly(q.map(([a, y]) => F.P(a, y, o)), null, F.OUT, fcol);
      }
      if (w > 0.55) jq(cx - 0.018, cx + 0.018, op.yt, op.yt + w / 2 - fr, o - 0.012, col);
    } else {
      jq(op.a0, op.a1, op.yt - fr, op.yt, o, fcol);
    }
  };
  /** A door: two panelled leaves to the spring, a fanlight over them. */
  const doorLeaves = (op) => {
    const o = -DOOR_REVEAL_M; const cx = (op.a0 + op.a1) / 2; const dc = lin(PAINT.door); const rc = lin(PAINT.doorRail);
    const leafTop = op.yt;
    jq(op.a0, op.a1, op.ys, leafTop, o, dc);
    if (op.head === 'round') fill({ ...op, ys: op.yt }, o - 0.02, lin(PAINT.glass));
    if (detail === 'light') return;
    jq(cx - 0.025, cx + 0.025, op.ys, leafTop, o + 0.01, rc);
    for (const y of [0.15, (leafTop - op.ys) * 0.45, leafTop - op.ys - 0.18]) jq(op.a0 + 0.05, op.a1 - 0.05, op.ys + y, op.ys + y + 0.1, o + 0.01, rc);
    if (op.head === 'round') {
      jq(op.a0, op.a1, op.yt - 0.04, op.yt + 0.05, o + 0.005, frameCol);
      const R = (op.a1 - op.a0) / 2;
      for (let k = 1; k < 5; k++) {
        const f = Math.PI - (Math.PI * k) / 5; const ex = cx + R * Math.cos(f); const ey = op.yt + R * Math.sin(f);
        const dx = ex - cx; const dy = ey - op.yt; const l = Math.hypot(dx, dy); const nx = -dy / l * 0.02; const ny = dx / l * 0.02;
        joinery.poly([[cx - nx, op.yt - ny], [cx + nx, op.yt + ny], [ex + nx, ey + ny], [ex - nx, ey - ny]].map(([a, y]) => F.P(a, y, o + 0.006)), null, F.OUT, frameCol);
      }
    }
  };
  /** An oculus: a round light in a ring of dressed stone. */
  const oculus = (op) => {
    const P = F.P; const K = Math.max(16, arcK + 4); const { cx, cy, r } = op;
    const sq = (f) => { const c = Math.cos(f); const s = Math.sin(f); const m = Math.max(Math.abs(c), Math.abs(s)); return [cx + (r * c) / m, cy + (r * s) / m]; };
    for (let k = 0; k < K; k++) {
      const f0 = (2 * Math.PI * k) / K; const f1 = (2 * Math.PI * (k + 1)) / K;
      const c0 = [cx + r * Math.cos(f0), cy + r * Math.sin(f0)]; const c1 = [cx + r * Math.cos(f1), cy + r * Math.sin(f1)];
      const q = [c0, c1, sq(f1), sq(f0)];
      plain(q.map(([a, y]) => P(a, y, 0.01)), q.map(([a, y]) => sUV(a, y)), F.OUT);
      // the reveal
      const fm = (f0 + f1) / 2; const inward = [-F.RIGHT[0] * Math.cos(fm), -Math.sin(fm), -F.RIGHT[2] * Math.cos(fm)];
      plain([P(c0[0], c0[1], 0), P(c1[0], c1[1], 0), P(c1[0], c1[1], -REVEAL_M), P(c0[0], c0[1], -REVEAL_M)], [sUV(0, 0), sUV(0.3, 0), sUV(0.3, 0.2), sUV(0, 0.2)], inward, stoneTint.map((c) => c * 0.8));
      // the ring
      const R1 = r + 0.24; const rq = [c0, c1, [cx + R1 * Math.cos(f1), cy + R1 * Math.sin(f1)], [cx + R1 * Math.cos(f0), cy + R1 * Math.sin(f0)]];
      trim.poly(rq.map(([a, y]) => P(a, y, 0.06)), rq.map(([a, y]) => tUV(a, y)), F.OUT, trimTint.map((c) => c * (0.95 + 0.08 * (k % 3) / 2)));
    }
    const disc = []; for (let k = 0; k < K; k++) { const f = (2 * Math.PI * k) / K; disc.push(P(cx + r * Math.cos(f), cy + r * Math.sin(f), -REVEAL_M)); }
    glass.poly(disc, null, F.OUT, lin(PAINT.glass));
    if (detail !== 'light') { jq(cx - 0.02, cx + 0.02, cy - r, cy + r, -REVEAL_M + 0.01, sash); jq(cx - r, cx + r, cy - 0.02, cy + 0.02, -REVEAL_M + 0.01, sash); }
  };

  /** Cut a face's wall round its openings: columns between every opening's edges, each
   *  filled where no opening stands. */
  const wallAround = (from, to, y0, y1, ops) => {
    const xs = new Set([from, to]);
    for (const op of ops) { xs.add(Math.max(from, Math.min(to, op.a0))); xs.add(Math.max(from, Math.min(to, op.a1))); }
    const cols = [...xs].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cols.length; i++) {
      const xa = cols[i]; const xb = cols[i + 1];
      if (xb - xa < 0.005) continue;
      const holes = ops.filter((op) => op.a0 <= xa + 1e-4 && op.a1 >= xb - 1e-4).map((op) => [botOf(op), topOf(op)]).sort((p, q) => p[0] - q[0]);
      let y = y0;
      for (const [h0, h1] of holes) { if (h0 > y) wall(xa, xb, y, Math.min(h0, y1)); y = Math.max(y, h1); }
      if (y < y1) wall(xa, xb, y, y1);
    }
  };

  // ---- the bays: one token per storey -----------------------------------------------------
  /** Lay a face's bays out into openings. */
  const layBays = (face, mass) => {
    const ops = []; const piers = [];
    const items = face.bays ?? [];
    const span = (face.to ?? F.len) - (face.from ?? 0);
    const sum = items.reduce((s, b) => s + (b.pier ?? b.w ?? 0), 0) || 1;
    const k = span / sum;
    let a = face.from ?? 0;
    for (const b of items) {
      if (b.pier != null) { piers.push({ a0: a, a1: a + b.pier * k, proud: b.proud ?? 0.16, cap: b.cap ?? null }); a += b.pier * k; continue; }
      const bw = (b.w ?? 3) * k; const cx = a + bw / 2;
      (b.s ?? []).forEach((tok, si) => {
        const st = mass.storeys?.[si];
        if (!st || !tok || tok === '-') return;
        const m = /^([a-z]+)(\d?)$/.exec(tok);
        if (!m) return;
        const kind = m[1]; const n = Number(m[2] || 1);
        if (kind === 'o') { ops.push({ kind: 'oculus', cx, cy: st.oculus ?? (st.y0 + st.y1) / 2, r: st.oculus_r ?? 0.7, a0: cx - (st.oculus_r ?? 0.7), a1: cx + (st.oculus_r ?? 0.7) }); return; }
        if (kind === 'c') { const w = st.arch_w ?? 3.4; ops.push({ kind: 'arch', head: 'round', a0: cx - w / 2, a1: cx + w / 2, ys: 0, yt: (st.arch_crown ?? 4.6) - w / 2 }); return; }
        if (kind === 'd' || kind === 'df') {
          const w = st.door_w ?? 1.5; const round = kind === 'd';
          ops.push({ kind: 'door', head: round ? 'round' : 'flat', a0: cx - w / 2, a1: cx + w / 2, ys: 0, yt: round ? (st.door_crown ?? 4.3) - w / 2 : (st.door_h ?? 3.4) });
          return;
        }
        if (kind === 's') { ops.push({ kind: 'window', head: 'flat', a0: cx - 0.11, a1: cx + 0.11, ys: st.sill + 0.3, yt: st.sill + 1.3, slit: true }); return; }
        const round = kind === 'w'; const lw = (n > 1 ? st.group_w ?? st.light_w * 0.75 : st.light_w) ?? 1.1; const mull = st.mullion ?? 0.26;
        const crown = (n > 1 ? st.group_crown : null) ?? st.crown; const total = n * lw + (n - 1) * mull;
        const group = [];
        for (let j = 0; j < n; j++) {
          const a0 = cx - total / 2 + j * (lw + mull);
          const op = round ? { kind: 'window', head: 'round', a0, a1: a0 + lw, ys: st.sill, yt: crown - lw / 2 }
            : { kind: 'window', head: 'flat', a0, a1: a0 + lw, ys: st.sill, yt: st.head ?? crown };
          ops.push(op); group.push(op);
        }
        if (n > 1) { for (const op of group) op.inGroup = true; group[0].group = group; }
      });
      a += bw;
    }
    return { ops, piers };
  };

  const dressOpening = (op) => {
    census.openings++;
    if (op.kind === 'oculus') { oculus(op); return; }
    if (op.head === 'round') spandrels(op);
    if (op.kind === 'arch') {
      reveals(op, ARCH_DEPTH_M);
      fill(op, -ARCH_DEPTH_M, lin(PAINT.dark), joinery);
      voussoirs(op, 0.34);
      return;
    }
    if (op.kind === 'door') {
      reveals(op, DOOR_REVEAL_M); doorLeaves(op);
      if (op.head === 'round') voussoirs(op, 0.3); else tbox(op.a0 - 0.2, op.a1 + 0.2, op.yt, op.yt + 0.38, 0, 0.05, 'fb');
      return;
    }
    reveals(op, REVEAL_M);
    if (op.slit) { fill(op, -REVEAL_M, lin(PAINT.dark), joinery); return; }
    sashes(op);
    if (op.head === 'round') voussoirs(op, op.a1 - op.a0 > 1.2 ? 0.3 : 0.24);
    // a sill under each light, one long sill under a group
    if (op.group) {
      const g = op.group;
      tbox(g[0].a0 - 0.12, g[g.length - 1].a1 + 0.12, op.ys - 0.16, op.ys, -0.02, 0.09, 'ftblr');
      if (op.head !== 'round') tbox(g[0].a0 - 0.18, g[g.length - 1].a1 + 0.18, op.yt, op.yt + 0.36, 0, 0.05, 'ftblr');
    } else if (!op.inGroup) {
      tbox(op.a0 - 0.12, op.a1 + 0.12, op.ys - 0.16, op.ys, -0.02, 0.09, 'ftblr');
      if (op.head !== 'round') tbox(op.a0 - 0.18, op.a1 + 0.18, op.yt, op.yt + 0.36, 0, 0.05, 'ftblr');
    }
  };

  // ---- a parapet over a face: a corbel table, then a crenellated wall ---------------------
  const parapet = (pp, from, to) => {
    const out = pp.out ?? 0.28; const y0 = pp.y0; const cb = pp.corbel ?? 0.6; const band = 0.26;
    const yb = y0 + cb; const yp = yb + band; const top = yp + (pp.h ?? 1.2);
    const merlon = pp.merlon ?? 1.1; const crenel = pp.crenel ?? 0.65; const cd = pp.crenel_h ?? 0.5;
    // corbels, and the small arches the print shows between them, as a band of stone
    const pitch = pp.pitch ?? 0.78; const cc = stoneTint.map((c) => c * 1.02);
    for (let a = from + pitch / 2; a < to - 0.1; a += pitch) {
      tbox(a - 0.11, a + 0.11, y0, yb, 0, out, 'fblr', cc);
      tbox(a - 0.11, a + 0.11, y0 - 0.18, y0, 0, out * 0.4, 'fblr', cc);
    }
    wall(from, to, y0, yb, 0);
    tbox(from - out, to + out, yb, yp, -0.05, out + 0.05, 'ftb', cc);
    // the parapet wall: its merlons and crenels, coursed on the face, plain behind
    const n = Math.max(1, Math.round((to - from + crenel) / (merlon + crenel)));
    const m = (to - from - (n - 1) * crenel) / n;
    for (let j = 0; j < n; j++) {
      const a0 = from + j * (m + crenel); const a1 = a0 + m;
      wall(a0, a1, yp, top, out);
      plain([F.P(a0, yp, out - 0.42), F.P(a1, yp, out - 0.42), F.P(a1, top, out - 0.42), F.P(a0, top, out - 0.42)], [sUV(a0, yp), sUV(a1, yp), sUV(a1, top), sUV(a0, top)], F.IN, stoneTint.map((c) => c * 0.85));
      tbox(a0 - 0.04, a1 + 0.04, top, top + 0.14, out - 0.46, out + 0.06, 'ftblr');
      if (j + 1 < n) {
        const c0 = a1; const c1 = a1 + crenel;
        wall(c0, c1, yp, top - cd, out);
        plain([F.P(c0, yp, out - 0.42), F.P(c1, yp, out - 0.42), F.P(c1, top - cd, out - 0.42), F.P(c0, top - cd, out - 0.42)], [sUV(c0, yp), sUV(c1, yp), sUV(c1, top), sUV(c0, top)], F.IN, stoneTint.map((c) => c * 0.85));
        tbox(c0, c1, top - cd, top - cd + 0.1, out - 0.46, out + 0.04, 'ftb');
        // the merlons' cheeks either side of the crenel
        for (const [a, nrm] of [[c0, F.RIGHT], [c1, F.LEFT]]) plain([F.P(a, top - cd, out - 0.42), F.P(a, top - cd, out), F.P(a, top, out), F.P(a, top, out - 0.42)], [sUV(0, 0), sUV(0.4, 0), sUV(0.4, cd), sUV(0, cd)], nrm, stoneTint.map((c) => c * 0.9));
      }
    }
    return top;
  };

  // ---- the masses ----------------------------------------------------------------------------
  for (const mass of D.masses ?? []) {
    const my0 = mass.y0 ?? 0; const top = mass.top;
    const sides = mass.sides ?? ['+x', '-x', '+z', '-z'];
    for (const side of sides) {
      const face = (mass.faces ?? []).find((f) => f.side === side) ?? { side };
      const fr = sideFrame(mass, side);
      setFace(fr, `${mass.id}:${side}`);
      const from = face.from ?? 0; const to = face.to ?? fr.len;
      const fy0 = face.y0 ?? my0;
      const { ops, piers } = layBays(face, mass);
      wallAround(from, to, fy0, top, ops);
      for (const op of ops) dressOpening(op);
      // the plinth (broken at doors) and the string courses
      if (mass.plinth && fy0 === 0) {
        const doors = ops.filter((op) => op.ys < 0.1).map((op) => [op.a0, op.a1]).sort((p, q) => p[0] - q[0]);
        let a = from;
        for (const [d0, d1] of [...doors, [to, to]]) {
          if (d0 > a) { wall(a, d0, 0, mass.plinth, 0.08); tbox(a, d0, mass.plinth, mass.plinth + 0.1, -0.02, 0.12, 'ftb'); }
          a = Math.max(a, d1);
        }
      }
      for (const sc of mass.string_courses ?? []) if (sc > fy0) tbox(from - 0.06, to + 0.06, sc, sc + 0.22, -0.02, 0.06, 'ftblr', bandTint);
      for (const p of piers) {
        wall(p.a0, p.a1, fy0, top, p.proud);
        for (const [a, nrm] of [[p.a0, F.LEFT], [p.a1, F.RIGHT]]) plain([F.P(a, fy0, 0), F.P(a, fy0, p.proud), F.P(a, top, p.proud), F.P(a, top, 0)], [sUV(0, fy0), sUV(p.proud, fy0), sUV(p.proud, top), sUV(0, top)], nrm, stoneTint.map((c) => c * 0.9));
      }
      let crown = top;
      if (mass.parapet && face.parapet !== false) crown = parapet(mass.parapet, from, to);
      for (const p of piers) if (p.cap) {
        // a pier carried up through the parapet as a pinnacle, capped
        wall(p.a0 - 0.1, p.a1 + 0.1, crown - 0.3, crown + p.cap, (mass.parapet?.out ?? 0.28) + 0.05);
        tbox(p.a0 - 0.2, p.a1 + 0.2, crown + p.cap, crown + p.cap + 0.18, (mass.parapet?.out ?? 0.28) - 0.5, (mass.parapet?.out ?? 0.28) + 0.2, 'ftblr');
      }
      if (face.dentils) {
        const [y, h] = face.dentils;
        for (let a = from + 0.3; a < to - 0.2; a += 0.42) tbox(a - 0.1, a + 0.1, y, y + h, 0, 0.12, 'fblr', stoneTint);
      }
    }
    // the roof inside the walls
    const r = mass.roof ?? top - 0.2;
    const [x0, x1] = mass.x; const [z0, z1] = mass.z;
    joinery.poly([W(x0, r, z0), W(x1, r, z0), W(x1, r, z1), W(x0, r, z1)], null, UP, lin(PAINT.roof));
    if (mass.corbelled_from != null) {
      // a bartizan's foot: stepped courses of dressed stone, each a little less wide
      for (let s = 0; s < 4; s++) {
        const inset = 0.18 * (s + 1); const y = my0 - 0.32 * (s + 1);
        for (const side of ['+x', '-x', '+z', '-z']) {
          setFace(sideFrame({ x: [x0 + inset, x1 - inset], z: [z0 + inset, z1 - inset] }, side), `${mass.id}:foot${s}:${side}`);
          tbox(0, F.len, y, y + 0.32, 0, 0, 'f');
        }
        joinery.poly([W(x0 + inset, y, z0 + inset), W(x1 - inset, y, z0 + inset), W(x1 - inset, y, z1 - inset), W(x0 + inset, y, z1 - inset)], null, DOWN, trimTint.map((c) => c * 0.6));
      }
    }
  }

  // ---- the meshes --------------------------------------------------------------------------
  const meshes = [];
  const add = (buf, material, name, shadow = true) => {
    if (!buf.count) return;
    confidence?.patch(material);
    const mesh = new THREE.Mesh(buf.geometry(), material);
    mesh.name = `landmark-dress:${L.id}:${name}`;
    mesh.castShadow = shadow && detail !== 'light'; mesh.receiveShadow = true;
    mesh.userData = { layer: 'context', confidence: 'reconstructed', triangles: buf.i.length / 3, landmark: L.id };
    meshes.push(mesh);
  };
  const stoneMat = new THREE.MeshStandardMaterial({ name: 'landmark-dress-stone', color: 0xffffff, vertexColors: true, roughness: 0.93, metalness: 0,
    map: stoneSheet?.map ?? null, normalMap: stoneSheet?.normalMap ?? null });
  const trimMat = new THREE.MeshStandardMaterial({ name: 'landmark-dress-trim', color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0,
    map: trimSheet?.map ?? null, normalMap: trimSheet?.normalMap ?? null });
  const joineryMat = new THREE.MeshStandardMaterial({ name: 'landmark-dress-joinery', color: 0xffffff, vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshStandardMaterial({ name: 'landmark-dress-glass', color: 0xffffff, vertexColors: true, roughness: 0.18, metalness: 0.1, envMapIntensity: 0.5 });
  add(stone, stoneMat, 'stone'); add(trim, trimMat, 'trim'); add(joinery, joineryMat, 'joinery'); add(glass, glassMat, 'glass', false);

  // ---- the yard's goods and the pole ---------------------------------------------------------
  const goods = D.yard ?? [];
  if (goods.length) {
    const geos = { barrel: barrelGeometry(), crate: crateGeometry(), packing_case: packingCaseGeometry() };
    const parts = [];
    const matrix = new THREE.Matrix4(); const q = new THREE.Quaternion(); const s = new THREE.Vector3(1, 1, 1);
    for (const g of goods) {
      if (g.kind === 'pole') continue;
      const geo = geos[g.kind]; if (!geo) continue;
      const r = rng(hashStr(`${L.id}:${g.at}`));
      const count = g.n ?? 1;
      for (let k = 0; k < count; k++) {
        const ox = g.row ? (k - (count - 1) / 2) * (g.row ?? 0.62) : 0;
        const x = g.at[0] + ox * Math.cos(((g.rot ?? 0) * Math.PI) / 180); const z = g.at[1] + ox * Math.sin(((g.rot ?? 0) * Math.PI) / 180);
        const [e, , nz] = W(x, 0, z);
        const ground = terrain ? terrain.surfaceHeight(e, -nz) : base;
        const yaw = -t + ((g.rot ?? 0) + (r() - 0.5) * 24) * Math.PI / 180;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        matrix.compose(new THREE.Vector3(e, ground + (g.lift ?? 0), nz), q, s);
        const c = geo.clone().applyMatrix4(matrix);
        const tint = 0.86 + r() * 0.22; const col = c.attributes.color.array; for (let i = 0; i < col.length; i++) col[i] *= tint;
        parts.push(c);
      }
    }
    if (parts.length) {
      let n = 0; for (const p of parts) n += p.attributes.position.count;
      const pos = new Float32Array(n * 3); const nor = new Float32Array(n * 3); const col = new Float32Array(n * 3);
      let o = 0;
      for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; p.dispose(); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mat = new THREE.MeshStandardMaterial({ name: 'landmark-dress-goods', vertexColors: true, roughness: 0.8, metalness: 0 });
      weather(mat, 'goods');        // grime, faded paint, rusted hoops (weathering.js)
      confidence?.patch(mat);
      const mesh = new THREE.Mesh(g, mat); mesh.name = `landmark-dress:${L.id}:goods`; mesh.castShadow = detail !== 'light'; mesh.receiveShadow = true;
      mesh.userData = { layer: 'context', confidence: 'reconstructed', triangles: n / 3, landmark: L.id };
      meshes.push(mesh);
    }
    for (const g of goods) {
      if (g.kind !== 'pole') continue;
      const geo = poleGeometry({ height_m: g.h ?? 12.5, butt_d_m: 0.32, top_d_m: 0.2, arms: g.arms ?? 8, arm_len_m: g.arm ?? 2.1, arm_step_m: 0.55, arm_below_top_m: 0.35, pins: g.pins ?? 6 });
      // The yard's reconstructed pole uses the street furniture shapes as ordinary
      // meshes, so its grade belongs to each vertex instead of a street instance.
      for (const geometry of [geo.near.wood, geo.near.glass]) {
        if (!geometry) continue;
        const count = geometry.getAttribute('position').count;
        geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Uint8Array(count).fill(1), 1));
      }
      const [e, , nz] = W(g.at[0], 0, g.at[1]);
      const ground = terrain ? terrain.surfaceHeight(e, -nz) : base;
      const wood = new THREE.Mesh(geo.near.wood, new THREE.MeshStandardMaterial({ name: 'landmark-dress-pole', color: 0x6a5a48, roughness: 0.9 }));
      wood.position.set(e, ground, nz); wood.rotation.y = -t + ((g.rot ?? 0) * Math.PI) / 180;
      wood.castShadow = detail !== 'light'; wood.receiveShadow = true; wood.name = `landmark-dress:${L.id}:pole`;
      confidence?.patch(wood.material);
      wood.userData = { layer: 'context', confidence: 'reconstructed', triangles: geo.near.wood.index ? geo.near.wood.index.count / 3 : geo.near.wood.attributes.position.count / 3, landmark: L.id };
      meshes.push(wood);
      if (geo.near.glass) {
        const ins = new THREE.Mesh(geo.near.glass, new THREE.MeshStandardMaterial({ name: 'landmark-dress-insulators', color: 0x6f9a92, roughness: 0.3 }));
        ins.position.copy(wood.position); ins.rotation.copy(wood.rotation); ins.name = `landmark-dress:${L.id}:insulators`;
        confidence?.patch(ins.material);
        ins.userData = { layer: 'context', confidence: 'reconstructed', landmark: L.id };
        meshes.push(ins);
      }
    }
  }
  census.triangles = meshes.reduce((s, m) => s + (m.userData.triangles ?? 0), 0);
  return { meshes, census };
}
