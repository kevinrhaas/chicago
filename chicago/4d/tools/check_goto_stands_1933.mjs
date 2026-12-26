#!/usr/bin/env node
/**
 * check_goto_stands_1933.mjs — what a visitor sees from each Go to stand of the fair (T-4606).
 *
 * data/goto/1933.json sets the visitor down at a point, facing a way. This measures, from the
 * scene as it is built (createContext, no browser), for every fair place:
 *
 *   ground  the walker, set down there, stays put (no wall, deck edge or water moves it);
 *   wall    how far the first wall is along the line of sight, and whose it is;
 *   view    a small software picture of the built geometry, 96 x 60, and in its middle half:
 *           `plain`   the largest share held by one face plane in one colour,
 *           `opening` the share of doors and glazing: the shared atlas's openings, the
 *                     showrooms' panes, and any other upright face that is dark or tinted as glass.
 *
 * A view is BLANK when one plain plane fills most of the middle and hardly a door or window shows.
 * What the data cannot tell: which side is the entrance. The fair records carry no doors (only the
 * comfort stations name a front, `comfort_front`), so a rich side wall passes as well as the true
 * front, and a dark painted panel counts as an opening. The picture is for that: --sheet writes a
 * contact sheet to look at.
 *
 *   node tools/check_goto_stands_1933.mjs                 every fair place, worst first; exits 1 on a bad one
 *   … --id states_building,air_show                       only these
 *   … --try id:e,n,yaw[,pitch]  (repeatable)              a stand proposed for a place
 *   … --around home_planning_hall                         one stand off each long wall of a place, best first
 *   … --sheet out.ppm                                     the pictures, eight to a row
 *   … --full                                              the Full tier (Light is what a phone gets)
 */
import { readFile, writeFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { bearingToYaw } = await import('../renderers/web/js/terrain.js');

/** The middle of the view this share plain or more, with this little opening in it, is blank. */
const PLAIN = 0.5, OPENINGS = 0.05;
/** Nearer than this (m) to the wall ahead, a visitor is against it. */
const TOO_NEAR_M = 3.5;
const W = 96, H = 60, FOV = 62, EYE = 1.7, FAR = 170, NEAR = 0.15;

const argv = process.argv.slice(2);
const after = (flag) => argv.flatMap((a, i) => (a === flag ? [argv[i + 1]] : []));
const detail = argv.includes('--full') ? 'full' : 'light';
const dataBase = new URL('../data/', import.meta.url);
const read = async (rel) => JSON.parse(await readFile(new URL(rel, dataBase), 'utf8'));
const scene = await read('scenes/1933.json');
const { places } = await read('goto/1933.json');
const field = await loadHeightfield(scene.terrain_epoch);
const level = field.meta.water_surface_m;
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > level;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };

const native = globalThis.fetch;
globalThis.fetch = async (url) => new Response(await readFile(url));
const city = await createContext({ sceneId: '1933', dataBase, terrain, detail });
globalThis.fetch = native;
const walker = createWalker({ camera: new THREE.PerspectiveCamera(), terrain, decks: city.decks, spawn: scene.spawn });
walker.setContextFootprints((e, n) => city.footprintsNear(e, n).filter((f) => !f.moving));

// ---- the built geometry ------------------------------------------------------------------
city.group.updateMatrixWorld(true);
const solids = [];
city.group.traverse((mesh) => {
  if (!mesh.isMesh || !mesh.visible || !mesh.geometry?.getAttribute('position')) return;
  for (let p = mesh.parent; p; p = p.parent) if (!p.visible) return;
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const count = (g.index ?? g.getAttribute('position')).count / 3;
  if (mesh.isInstancedMesh && count > 4000) return;
  const mats = [mesh.material].flat();
  solids.push({ mesh, g, mats, glass: mats[0]?.transparent === true || mats[0]?.transmission > 0 });
});
/** The shared openings atlas: u under .4375 is glazing, on to .875 the door (fair-districts.js). */
const isAtlas = (m) => m?.map?.isDataTexture && m.map.image?.width >= 256;

function view(e, n, eye, yaw, pitch) {
  const cy = Math.cos(yaw * Math.PI / 180), sy = Math.sin(yaw * Math.PI / 180);
  const cp = Math.cos(pitch * Math.PI / 180), sp = Math.sin(pitch * Math.PI / 180);
  const f = (H / 2) / Math.tan(FOV * Math.PI / 360);
  const depth = new Float32Array(W * H).fill(Infinity), shade = new Uint8Array(W * H * 3);
  const key = new Int32Array(W * H).fill(-1), open = new Uint8Array(W * H), wall = new Uint8Array(W * H);
  const keys = new Map(), pane = [];
  const horizon = H / 2 + f * Math.tan(pitch * Math.PI / 180);
  for (let i = 0; i < W * H; i++) shade.set(Math.floor(i / W) < horizon ? [150, 178, 206] : [96, 122, 70], i * 3);
  const mvs = new THREE.Matrix4(), v = new THREE.Vector3(), ball = new THREE.Vector3(), tint = new THREE.Color();
  // Camera space: right, up, ahead, from three's x = e, y = up, z = -n.
  const cam = (x, y, z) => {
    const de = x - e, dn = -z - n, du = y - eye, ahead = de * sy + dn * cy;
    return [de * cy - dn * sy, du * cp - ahead * sp, ahead * cp + du * sp];
  };
  const drawn = (s, matrix, own) => {
    const { g, mats, glass } = s, pos = g.getAttribute('position'), col = g.getAttribute('color'), uv = g.getAttribute('uv');
    const ix = g.index, total = (ix ?? pos).count, atlas = isAtlas(mats[0]) ? mats[0].map : null;
    // T-4623: the South Side hospitals draw their sash in the fragment shader. Each wall cell carries
    // the point's place about its opening and the opening's half size (aWin), so read the opening from that.
    const cell = g.getAttribute('aWin');
    const start = Math.max(0, g.drawRange.start), end = Math.min(total, start + g.drawRange.count);
    const base = own ?? mats[0]?.color ?? new THREE.Color(1, 1, 1);
    for (let t = start; t + 2 < end; t += 3) {
      const k = [0, 1, 2].map((q) => (ix ? ix.getX(t + q) : t + q));
      const w = k.map((q) => { v.fromBufferAttribute(pos, q).applyMatrix4(matrix); return [v.x, v.y, v.z]; });
      const c = w.map((p) => cam(...p));
      if (c.every((p) => p[2] < NEAR) || c.every((p) => p[2] > FAR)) continue;
      const a = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]], b = [w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]];
      const m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], L = Math.hypot(...m);
      if (L < 1e-9) continue;
      for (let q = 0; q < 3; q++) m[q] /= L;
      const rgb = [base.r, base.g, base.b];
      if (col) { rgb[0] *= col.getX(k[0]); rgb[1] *= col.getY(k[0]); rgb[2] *= col.getZ(k[0]); }
      const off = m[0] * (w[0][0] - e) + m[1] * (w[0][1] - eye) + m[2] * (w[0][2] + n), sg = off > 0 ? -1 : 1;
      if (sg < 0 && mats[0]?.side === THREE.FrontSide) continue;
      const light = 0.5 + 0.5 * Math.max(0, sg * (m[0] * 0.55 + m[1] * 0.6 + m[2] * 0.58));
      const name = [Math.round(m[0] * 20), Math.round(m[1] * 20), Math.round(m[2] * 20), Math.round(off * 4), ...rgb.map((q) => Math.round(q * 40))].join();
      if (!keys.has(name)) {
        pane.push(Math.max(...rgb) < 0.09 || (rgb[2] > rgb[0] * 1.25 && Math.max(...rgb) < 0.4));
        keys.set(name, keys.size);
      }
      const id = keys.get(name), upright = Math.abs(m[1]) < 0.4;
      const tex = cell ? k.map((q) => [cell.getX(q), cell.getY(q)]) : uv && k.map((q) => [uv.getX(q), uv.getY(q)]);
      const half = cell && cell.getZ(k[0]) > 0 ? [cell.getZ(k[0]), cell.getW(k[0])] : null;
      // Clip at the near plane, then fan.
      let poly = c.map((p, q) => [...p, ...(tex ? tex[q] : [2, 2])]);
      if (poly.some((p) => p[2] < NEAR)) {
        const out = [];
        for (let q = 0; q < poly.length; q++) {
          const A = poly[q], B = poly[(q + 1) % poly.length];
          if (A[2] >= NEAR) out.push(A);
          if ((A[2] < NEAR) !== (B[2] < NEAR)) { const s2 = (NEAR - A[2]) / (B[2] - A[2]); out.push(A.map((x, r) => x + (B[r] - x) * s2)); }
        }
        poly = out;
      }
      const P = poly.map((p) => [W / 2 + f * p[0] / p[2], H / 2 - f * p[1] / p[2], 1 / p[2], p[3] / p[2], p[4] / p[2]]);
      for (let q = 1; q + 1 < P.length; q++) {
        const [A, B, C] = [P[0], P[q], P[q + 1]];
        const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - 0.5));
        const y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1]) - 0.5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const u = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area;
          const r = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area, z = 1 - u - r;
          if (u < -1e-6 || r < -1e-6 || z < -1e-6) continue;
          const inv = u * A[2] + r * B[2] + z * C[2], d = 1 / inv, i = y * W + x;
          if (d >= depth[i] - 1e-3) continue;
          if (glass) { open[i] = 1; for (let h = 0; h < 3; h++) shade[i * 3 + h] = (shade[i * 3 + h] + [90, 120, 140][h]) / 2; continue; }
          depth[i] = d; key[i] = id; wall[i] = upright ? 1 : 0; open[i] = 0;
          let lum = light;
          if (half) {
            const uu = (u * A[3] + r * B[3] + z * C[3]) * d, vv = (u * A[4] + r * B[4] + z * C[4]) * d;
            if (Math.abs(uu) < half[0] && Math.abs(vv) < half[1]) { open[i] = 1; lum *= 0.35; }
          }
          if (atlas) {
            const uu = (u * A[3] + r * B[3] + z * C[3]) * d, vv = (u * A[4] + r * B[4] + z * C[4]) * d;
            const im = atlas.image, X = ((Math.floor(uu * atlas.repeat.x * im.width) % im.width) + im.width) % im.width, Y = ((Math.floor(vv * atlas.repeat.y * im.height) % im.height) + im.height) % im.height;
            if (uu >= 0 && uu < 0.87) open[i] = 1;
            lum *= im.data[(Y * im.width + X) * 4] / 255;
          }
          tint.setRGB(rgb[0] * lum, rgb[1] * lum, rgb[2] * lum).convertLinearToSRGB();
          shade[i * 3] = Math.min(255, tint.r * 255); shade[i * 3 + 1] = Math.min(255, tint.g * 255); shade[i * 3 + 2] = Math.min(255, tint.b * 255);
        }
      }
    }
  };
  for (const s of [...solids].sort((p, q) => p.glass - q.glass)) {
    const { mesh, g } = s, sphere = g.boundingSphere;
    const each = (matrix, own, far) => {
      ball.copy(sphere.center).applyMatrix4(matrix);
      const c = cam(ball.x, ball.y, ball.z), R = sphere.radius * matrix.getMaxScaleOnAxis();
      if (c[2] < -R || Math.hypot(...c) - R > far || Math.abs(c[0]) > Math.abs(c[2]) + 1.5 * R) return;
      drawn(s, matrix, own);
    };
    if (!mesh.isInstancedMesh) { each(mesh.matrixWorld, null, FAR); continue; }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, mvs); mvs.premultiply(mesh.matrixWorld);
      each(mvs.clone(), mesh.instanceColor ? new THREE.Color().fromArray(mesh.instanceColor.array, i * 3) : null, 60);
    }
  }
  // The middle half of the width, from just under the horizon up.
  const tally = new Map(), ahead = depth[(H >> 1) * W + (W >> 1)];
  let all = 0, opening = 0;
  for (let y = Math.floor(H * 0.12); y < Math.min(H, horizon + 6); y++) for (let x = W / 4; x < W * 3 / 4; x++) {
    const i = y * W + x; all++;
    if (open[i]) opening++;
    else if (wall[i] && depth[i] < 60) tally.set(key[i], (tally.get(key[i]) ?? 0) + 1);
  }
  const [face, plain] = [...tally].reduce((p, q) => (q[1] > p[1] ? q : p), [-1, 0]);
  for (const [k, count] of tally) if (k !== face && pane[k]) opening += count;
  return { plain: plain / all, opening: opening / all, ahead, shade };
}

// ---- the stands --------------------------------------------------------------------------
const inside = (e, n, p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > n) !== (p[j][1] > n)
    && e < (p[j][0] - p[i][0]) * (n - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
function stand({ id, e, n, yaw_deg, pitch_deg = 0 }) {
  walker.teleport({ local_e: e, local_n: n, yaw_deg });
  const { state } = walker;
  const still = { forward: 0, strafe: 0, yawDelta: 0, pitchDelta: 0, flying: false, clearLook() {} };
  walker.update(0.05, still);
  const moved = Math.hypot(state.e - e, state.n - n);
  const s = Math.sin(yaw_deg * Math.PI / 180), c = Math.cos(yaw_deg * Math.PI / 180);
  let wall = null;
  for (let r = 0; r < 60 && !wall; r += 0.25) {
    const x = e + s * r, y = n + c * r;
    for (const p of city.footprintsNear(x, y)) if (!p.ground && !p.moving && !/^furnishing/.test(p.id) && inside(x, y, p.pts)) { wall = { id: p.id.replace(/:\d+$/, ''), d: r }; break; }
  }
  const seen = view(e, n, state.groundY + EYE, yaw_deg, pitch_deg);
  const bad = [];
  if (!dry(e, n) && !(state.groundY > level + 0.15)) bad.push('in the water');
  if (moved > 0.05) bad.push(`not clear ground (pushed ${moved.toFixed(1)} m)`);
  if (Math.min(wall?.d ?? Infinity, seen.ahead) < TOO_NEAR_M) bad.push(`${Math.min(wall?.d ?? Infinity, seen.ahead).toFixed(1)} m off a wall`);
  if (seen.plain > PLAIN && seen.opening < OPENINGS) bad.push('blank wall');
  return { id, e, n, yaw_deg, wall, ...seen, bad };
}

const only = after('--id').flatMap((s) => s.split(','));
const tries = after('--try').map((s) => {
  const [id, rest] = s.split(':'), [e, n, yaw_deg, pitch_deg] = rest.split(',').map(Number);
  return { id: id + ' (try)', e, n, yaw_deg, pitch_deg: pitch_deg ?? 0 };
});
// A stand opposite the middle and the quarters of every wall over 5 m of a place's ground parts.
const context = await read('context/1933.json');
const around = after('--around').flatMap((id) => {
  const site = context.fair_districts.flatMap((d) => d.buildings).find((b) => b.id === id)
    ?? (context.fair_landmark.id === id ? { parts: context.fair_landmark.footprints } : null);
  if (!site) throw new Error('No fair building ' + id);
  const parts = site.parts.filter((p) => p.pts && !p.base_m && !p.walkable), out = [];
  for (const [k, p] of parts.entries()) for (const [i, a] of p.pts.entries()) {
    const b = p.pts[(i + 1) % p.pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 5) continue;
    for (const t of len > 60 ? [0.25, 0.5, 0.75] : [0.5]) for (const side of [1, -1]) for (const far of [Math.max(12, Math.min(26, p.height_m * 1.6))]) {
      const q = [side * (b[1] - a[1]) / len, side * (a[0] - b[0]) / len], at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (parts.some((o) => inside(at[0] + q[0] * 0.3, at[1] + q[1] * 0.3, o.pts))) continue;
      const e = +(at[0] + q[0] * far).toFixed(1), n = +(at[1] + q[1] * far).toFixed(1);
      if (!dry(e, n) || city.footprintsNear(e, n).some((f) => !f.ground && inside(e, n, f.pts))) continue;
      const yaw_deg = +((Math.atan2(at[0] - e, at[1] - n) * 180 / Math.PI + 360) % 360).toFixed(1);
      out.push({ id: `${id} p${k} e${i} ${e},${n},${yaw_deg}`, e, n, yaw_deg, pitch_deg: 5 });
    }
  }
  return out;
});
tries.push(...around);
const list = tries.length && !only.length ? tries
  : [...places.filter((p) => (only.length ? only.includes(p.id) : p.from?.startsWith('fair:'))), ...tries];
const rows = list.map(stand);
const pc = (x) => String(Math.round(x * 100)).padStart(3) + '%';
const order = [...rows].sort((a, b) => b.bad.length - a.bad.length || b.plain - a.plain);
for (const r of order) console.log([r.id.padEnd(34), 'plain', pc(r.plain), 'opening', pc(r.opening),
  'ahead', (Number.isFinite(r.ahead) ? r.ahead.toFixed(0) : '-').padStart(3), 'wall', `${r.wall?.id ?? '-'} ${r.wall ? r.wall.d.toFixed(1) : ''}`.padEnd(34), r.bad.join('; ')].join(' '));
const sheet = after('--sheet')[0];
if (sheet) {
  const cols = Math.min(8, rows.length), lines = Math.ceil(rows.length / cols), px = Buffer.alloc(cols * W * lines * H * 3, 20);
  rows.forEach((r, i) => {
    const X = (i % cols) * W, Y = Math.floor(i / cols) * H;
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) for (let k = 0; k < 3; k++) px[((Y + y) * cols * W + X + x) * 3 + k] = r.shade[(y * W + x) * 3 + k];
  });
  await writeFile(sheet, Buffer.concat([Buffer.from(`P6\n${cols * W} ${lines * H}\n255\n`), px]));
  await writeFile(sheet + '.txt', rows.map((r, i) => `${i} ${r.id}`).join('\n') + '\n');
}
const bad = rows.filter((r) => r.bad.length);
console.log(`goto stands 1933 (${detail}): ${rows.length} stands, ${bad.length} bad`);
city.dispose();
process.exitCode = bad.length ? 1 : 0;
