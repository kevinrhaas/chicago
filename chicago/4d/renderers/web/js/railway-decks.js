/**
 * railway-decks.js — where an 1871 track crosses water, what it stands on (T-3944).
 *
 * data/railway/1871.json gives each track its `deck` ranges (tools/lay_railways_1871.py finds
 * them where the heightfield is under the land grade) and `deck_spec` the trestle's sizes.
 * railway.js lays no ballast there and grades the track on its own `bed_m` heights; this
 * draws the timber under it:
 *
 *   a trestle (the Illinois Central's across the lake, which Carbutt photographed standing in
 *   the basin): a bent every `bent_spacing_m`, its round piles driven into the bed, a cap across
 *   them, an X of sway braces, and the two stringers under the rails from bent to bent;
 *   a bridge (a river crossing): two deep timber girders under the rails, a pivot pier of
 *   timber crib at mid-span and a pile bent at each end. The swing bridges themselves are the
 *   river-front's (T-3947); this keeps the track from standing on air where none is drawn.
 *
 * Every piece is one of five InstancedMeshes, so the whole is five draws wherever one stands.
 * The forms and sizes are reconstructed (docs/LIBERTIES.md L-1871-railways-3944).
 */
import * as THREE from 'three';
import { fixedStreetMatrices, StreetMesh, StreetInstances } from './fixed-street-matrices.js';

const wx = (e) => e;
const wz = (n) => -n;

/**
 * T-4001 (the owner's phone, 2026-12-04): the decks, cribs and ends were one mesh each for the
 * whole lakefront, so any glimpse of one drew all of it, in the view and in the sun's pass: at
 * the downtown stands on a phone at `light`, about 530,000 triangles of piles, braces, rock and
 * cross-tie ends from 1.5 km of shore. Each kind is now laid in CELL_M cells, one mesh a cell,
 * so the frustum and the sun's box skip the cells they do not hold (every tier: the same
 * triangles where a cell is seen), and `update` hides a kind's cells past its reach at `light`
 * only (REACH below); `full` and `balanced` have none and draw every cell in view.
 */
export const CELL_M = 160;
/** T-4154: the length of each walk-deck piece laid along a trestle (m). */
export const WALK_DECK_STEP_M = 6;
/** Per tier, how far from the eye each kind's cells draw (metres; past it the cell is hidden). */
export const REACH = {
  full: {},
  balanced: {},
  // `light`: the timber face, fill and top of the crib wall, and the trestle's caps and
  // stringers, keep the edge and the deck line at every distance; the parts under or before
  // them (piles in the water, sway braces, dumped rock, cross-tie ends) are a few pixels past these.
  light: { 'railway-deck-piles': 320, 'railway-deck-braces': 200, 'railway-deck-piers': 450,
    'railway-crib-headers': 160, 'railway-crib-piles': 240, 'railway-crib-riprap': 160 },
};
/** T-4630: what a crib's top multiplies its made-ground photograph by (linear): the yard's warm
 *  earth, so the top meets the fill laid round the depots in its tone; a breakwater's top is left
 *  the photograph's own grey stone. Read off the two side by side at the river mouth. The earth
 *  tint is the stand-in for a caller with no `earth` material (see buildCribs). */
const MADE_TOP_EARTH = Object.freeze([3.4, 2.3, 1.25]);
const MADE_TOP_STONE = Object.freeze([1, 1, 1]);
/**
 * The 1871 smooth sweep, second round (the owner, 2026-12-20: "anything that's supposed to be
 * rounded and is faceted blocky, please improve the fidelity of it"). A pile is a round log: the
 * trestles' are turned in seven sides and the crib wall's fenders in eight, which is right for the
 * thousands that stand hundreds of metres off, and shows where one meets the water or its sawn
 * head stands a few metres from the eye. The cells of piles within PILE_CLOSE_M of the eye (by the
 * cell's own box on the ground) are drawn with a pile of PILE_FINE_SIDES; the nearest
 * PILE_CLOSE_CAP cells at most. `light` (phones) has none and draws the triangles it drew.
 */
export const PILE_FINE_SIDES = 12;
export const PILE_CLOSE_M = { full: 30, balanced: 20, light: 0 };
export const PILE_CLOSE_CAP = 2;
const cellKey = (e, n) => `${Math.floor(e / CELL_M)},${Math.floor(n / CELL_M)}`;

/** `list` split into cells by `at(item) -> [e, n]`, each cell's items in their order. */
function byCell(list, at) {
  const cells = new Map();
  for (const it of list) {
    const [e, n] = at(it); const k = cellKey(e, n);
    let c = cells.get(k); if (!c) cells.set(k, c = []);
    c.push(it);
  }
  return cells;
}

/**
 * Per frame: each cell mesh shown within its kind's reach for `tier` (by its own sphere's near
 * side, the eye's height over 30 m counted in, as the zones are), hidden past it.
 */
export function updateCells(meshes, camera, tier) {
  const reach = REACH[tier] ?? REACH.full;
  const cx = camera.position.x; const cy = camera.position.y; const cz = camera.position.z;
  for (const m of meshes) {
    const r = reach[m.userData.cellKind];
    if (r === undefined) { m.visible = true; continue; }
    const s = m.boundingSphere ?? m.geometry.boundingSphere;
    const d = Math.max(0, Math.hypot(s.center.x - cx, s.center.z - cz) - s.radius);
    m.visible = Math.hypot(d, Math.max(0, cy - 30)) < r;
  }
  closePiles(meshes, cx, cy, cz, PILE_CLOSE_M[tier] ?? 0);
}

const closeList = [];
/** The piles' cells nearest the eye wear the finer pile (PILE_CLOSE_M, PILE_CLOSE_CAP); the rest the plain one. */
function closePiles(meshes, cx, cy, cz, close) {
  closeList.length = 0;
  for (const m of meshes) {
    const u = m.userData;
    if (!u.fineGeometry) continue;
    u.closeD = Infinity;
    if (!(close > 0) || !m.visible) continue;
    const [x0, z0, x1, z1] = u.cellBox;
    const d = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1), Math.max(0, cy - 30));
    if (d < close) { u.closeD = d; closeList.push(m); }
  }
  if (closeList.length > PILE_CLOSE_CAP) { closeList.sort((a, b) => a.userData.closeD - b.userData.closeD); closeList.length = PILE_CLOSE_CAP; }
  for (const m of closeList) m.userData.closeD = -1;
  for (const m of meshes) {
    const u = m.userData;
    if (!u.fineGeometry) continue;
    const want = u.closeD === -1 ? u.fineGeometry : u.plainGeometry;
    if (m.geometry !== want) m.geometry = want;
  }
  closeList.length = 0;
}

/** A cell of piles takes a second, finer pile for the eye's near side (closePiles): the same log, more sides. */
function finePiles(mesh, plain, fine, items, at) {
  let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity;
  for (const it of items) { const [x, z] = at(it); x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  mesh.userData.plainGeometry = plain; mesh.userData.fineGeometry = fine; mesh.userData.cellBox = [x0, z0, x1, z1];
}

function material(name, colour, lib) {
  const m = new THREE.MeshStandardMaterial({ color: lib ? 0xffffff : colour, roughness: 0.9, metalness: 0 });
  if (lib) { m.map = lib.map; m.normalMap = lib.normalMap ?? null; m.roughnessMap = lib.orm ?? null; }
  m.name = name;
  return m;
}

/**
 * @param {object} o
 * @param {Array}  o.tracks  the data file's tracks
 * @param {Array}  o.paths   railway.js's trackPath for each (at(s) → {e, n, te, tn, y})
 * @param {object} o.spec    the data file (deck_spec, ties, ballast)
 * @param {object} o.terrain surfaceHeight(e, n)
 * @param {Map}    o.maps    railway.js's map library (tie_timber, cap_timber)
 */
export function buildDecks({ tracks, paths, spec, terrain, maps, confidence = null, liftSeat = 0.049 }) {
  const group = new THREE.Group();
  group.name = 'railway-decks';
  const ds = spec.deck_spec ?? {};
  const tr = ds.trestle ?? {};
  const spacing = tr.bent_spacing_m ?? 4.6;
  const nPiles = tr.piles ?? 4;
  const pileR = (tr.pile_d_m ?? 0.32) / 2;
  const [capW, capH] = tr.cap_m ?? [0.3, 0.3];
  const [strW, strH] = tr.stringer_m ?? [0.25, 0.4];
  const tieDepth = Math.min(spec.ties?.depth_m ?? 0.15, 0.12);
  const piles = []; const caps = []; const braces = []; const stringers = []; const piers = [];
  const gauge = (spec.gauge_m ?? 1.435) / 2 + 0.03;
  const half = 1.9;   // half the bent's width across the track
  const walkDecks = [];
  tracks.forEach((t, i) => {
    const p = paths[i];
    for (const d of t.deck ?? []) {
      const s0 = Math.max(0, d.from_s); const s1 = Math.min(p.length, d.to_s);
      if (s1 - s0 < 2) continue;
      const topAt = (s) => { const a = p.at(s); return { a, top: a.y + liftSeat - tieDepth }; };
      // T-4154 (the owner, 2026-12-11, out on the Illinois Central's trestle off Madison Street:
      // "i could not walk out on the rail tracks"; he went down among its caps and piles): a
      // trestle's ties are a floor. Its length is laid as walk decks a tie long across the track,
      // each piece's height the ties' tops along it (walker.js's `heightAt` contract), so a
      // visitor walks out over the lake on the ties. A bridge's deck is the swing span's
      // (swing-bridges-1871.js), which opens, and is not walked here.
      if (d.kind !== 'bridge') {
        const tieHalf = (spec.ties?.length_m ?? 2.6) / 2;
        const step = WALK_DECK_STEP_M;
        for (let sa = s0; sa < s1 - 1e-6; sa += step) {
          const sb = Math.min(s1, sa + step);
          const A = p.at(sa); const B = p.at(sb);
          const ya = A.y + liftSeat; const yb = B.y + liftSeat;
          const ue = B.e - A.e; const un = B.n - A.n; const L2 = ue * ue + un * un;
          if (!(L2 > 1e-6)) continue;
          // across: each end's own normal, so the pieces meet on a curve
          const pts = [[A.e + A.tn * tieHalf, A.n - A.te * tieHalf], [B.e + B.tn * tieHalf, B.n - B.te * tieHalf],
            [B.e - B.tn * tieHalf, B.n + B.te * tieHalf], [A.e - A.tn * tieHalf, A.n + A.te * tieHalf]];
          walkDecks.push({ id: `railway-deck:${t.id ?? i}:${Math.round(sa)}`, y: Math.max(ya, yb), pts, kind: 'trestle',
            heightAt: (e, n) => { const f = Math.max(0, Math.min(1, ((e - A.e) * ue + (n - A.n) * un) / L2)); return ya + (yb - ya) * f; } });
        }
      }
      const bents = [];
      if (d.kind === 'bridge') {
        bents.push(s0 + 1, s1 - 1);
        const mid = topAt((s0 + s1) / 2);
        const bed = terrain.surfaceHeight(mid.a.e, mid.a.n);
        piers.push({ e: mid.a.e, n: mid.a.n, yaw: Math.atan2(mid.a.tn, mid.a.te), y0: Math.min(bed, -1) - 0.5, y1: mid.top - 1.1 });
        // two deep girders under the rails, end to end
        for (const side of [-1, 1]) {
          for (let s = s0; s < s1 - 0.5; s += 6) {
            const e0 = topAt(s); const e1 = topAt(Math.min(s1, s + 6));
            stringers.push({ a: e0, b: e1, side: side * gauge, h: 1.1, w: 0.35 });
          }
        }
      } else {
        for (let s = s0 + (((s1 - s0) % spacing) / 2); s <= s1 + 1e-6; s += spacing) bents.push(s);
        for (let k = 0; k + 1 < bents.length; k += 1) {
          const A = topAt(bents[k]); const B = topAt(bents[k + 1]);
          for (const side of [-1, 1]) stringers.push({ a: A, b: B, side: side * gauge, h: strH, w: strW });
        }
      }
      for (const s of bents) {
        const { a, top } = topAt(s);
        const capTop = top - (d.kind === 'bridge' ? 1.1 : strH);
        const yaw = Math.atan2(a.tn, a.te);      // the cap runs across the track
        caps.push({ e: a.e, n: a.n, y: capTop - capH / 2, yaw, len: half * 2 + 0.4 });
        let lowest = capTop;
        for (let k = 0; k < nPiles; k += 1) {
          const off = -half + 0.2 + ((half * 2 - 0.4) * k) / Math.max(1, nPiles - 1);
          const e = a.e + a.tn * off; const n = a.n - a.te * off;
          const bed = Math.min(terrain.surfaceHeight(e, n), capTop - 0.5);
          piles.push({ e, n, y0: bed - 0.6, y1: capTop - capH, k });
          lowest = Math.min(lowest, bed);
        }
        // an X of sway braces across the bent, from the cap to just over the water
        const lo = Math.max(lowest + 0.2, 0.35); const hi = capTop - capH - 0.15;
        if (tr.brace !== false && hi - lo > 0.8) {
          const span = half * 2 - 0.4; const rise = hi - lo;
          const len = Math.hypot(span, rise); const tilt = Math.atan2(rise, span);
          for (const sgn of [-1, 1]) braces.push({ e: a.e + a.te * 0.2 * sgn, n: a.n + a.tn * 0.2 * sgn, y: (lo + hi) / 2, yaw, len, tilt: tilt * sgn });
        }
      }
    }
  });

  const timber = maps?.get?.('cap_timber') ?? null;
  const tieLib = maps?.get?.('tie_timber') ?? null;
  const mats = {
    pile: material('railway-deck-piles', 0x5e574e, timber),
    cap: material('railway-deck-caps', 0x6a6055, tieLib),
    crib: material('railway-deck-piers', 0x5a5248, timber),
  };
  for (const m of Object.values(mats)) confidence?.patch(m);
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v3 = new THREE.Vector3(); const s3 = new THREE.Vector3();
  const e3 = new THREE.Euler();
  const census = { piles: piles.length, bents: caps.length, stringers: stringers.length, piers: piers.length };
  const meshes = [];
  const geos = [];
  const add = (name, geo, mat, list, place, at = (it) => [it.e, it.n], fine = null) => {
    if (!list.length) return;
    for (const g of fine ? [geo, fine] : [geo]) {
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      geos.push(g);
    }
    for (const [key, items] of byCell(list, at)) {
      const mesh = new StreetInstances(geo, mat, items.length);
      items.forEach((it, k) => { place(it); mesh.setMatrixAt(k, m4); });
      mesh.computeBoundingSphere();
      mesh.name = `${name}:${key}`; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.railwayStaticMatrix = true; mesh.userData.cellKind = name;
      if (fine) finePiles(mesh, geo, fine, items, (it) => [wx(it.e), wz(it.n)]);
      group.add(mesh); meshes.push(mesh);
    }
  };
  const pileOf = (sides) => { const g = new THREE.CylinderGeometry(pileR, pileR * 1.05, 1, sides, 1, true); g.translate(0, 0.5, 0); return g; };
  const pileGeo = pileOf(7);
  add('railway-deck-piles', pileGeo, mats.pile, piles, (p) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.k * 2.399) % 6.28);
    m4.compose(v3.set(wx(p.e), p.y0, wz(p.n)), q, s3.set(1, Math.max(0.2, p.y1 - p.y0), 1));
  }, undefined, pileOf(PILE_FINE_SIDES));   // the near cells' piles (closePiles)
  const boxGeo = () => new THREE.BoxGeometry(1, 1, 1);
  add('railway-deck-caps', boxGeo(), mats.cap, caps, (c) => {
    // yaw is the track's heading in plan (atan2(tn, te)); the cap lies across it
    q.setFromEuler(e3.set(0, -c.yaw + Math.PI / 2, 0, 'YXZ'));
    m4.compose(v3.set(wx(c.e), c.y, wz(c.n)), q, s3.set(c.len, capH, capW));
  });
  add('railway-deck-braces', boxGeo(), mats.cap, braces, (b) => {
    q.setFromEuler(e3.set(0, -b.yaw + Math.PI / 2, b.tilt, 'YXZ'));
    m4.compose(v3.set(wx(b.e), b.y, wz(b.n)), q, s3.set(b.len, 0.2, 0.08));
  });
  add('railway-deck-stringers', boxGeo(), mats.cap, stringers, (st) => {
    const A = st.a.a; const B = st.b.a;
    const ea = A.e + A.tn * st.side; const na = A.n - A.te * st.side;
    const eb = B.e + B.tn * st.side; const nb = B.n - B.te * st.side;
    const L = Math.hypot(eb - ea, nb - na) + 0.3;
    const yaw = Math.atan2(nb - na, eb - ea);
    const ya = st.a.top - st.h / 2; const yb = st.b.top - st.h / 2;
    q.setFromEuler(e3.set(0, yaw, Math.atan2(yb - ya, L), 'YXZ'));
    m4.compose(v3.set(wx((ea + eb) / 2), (ya + yb) / 2, wz((na + nb) / 2)), q, s3.set(L, st.h, st.w));
  }, (st) => [(st.a.a.e + st.b.a.e) / 2, (st.a.a.n + st.b.a.n) / 2]);
  add('railway-deck-piers', boxGeo(), mats.crib, piers, (pr) => {
    q.setFromEuler(e3.set(0, -pr.yaw, 0, 'YXZ'));
    m4.compose(v3.set(wx(pr.e), (pr.y0 + pr.y1) / 2, wz(pr.n)), q, s3.set(7, Math.max(1, pr.y1 - pr.y0), 7));
  });
  // T-4009: the lists are in the instance matrices now; `update` shares this scope, so let go.
  for (const list of [piles, caps, braces, stringers, piers]) list.length = 0;
  census.walkDecks = walkDecks.length;
  // T-4325. The same fixed piers and piles stand behind both levels of
  // detail. Swapping their geometry leaves the cells' transforms in place.
  fixedStreetMatrices(group);
  return {
    group, census, meshes, walkDecks,
    update(camera, tier) { updateCells(meshes, camera, tier); },
    dispose() { for (const g of geos) g.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}

/**
 * T-4916. A station's cross section says which side to build on; it can be
 * almost parallel to a return in the wall. Measure width square to each
 * actual segment. The intersection of the two offset lines at a joint is
 * the sum of the unit normals divided by 1 + their dot product.
 * Positive widths run towards the guides, negative widths behind them.
 */
export function timberSections(line, guides, width) {
  const normals = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [e, n] = line[i], [ee, nn] = line[i + 1];
    const de = ee - e, dn = nn - n, length = Math.hypot(de, dn);
    const a = guides[i], b = guides[i + 1];
    const hand = dn * (a[0] + b[0]) - de * (a[1] + b[1]) < 0 ? -1 : 1;
    normals.push(length ? [hand * dn / length, -hand * de / length] : a);
  }
  const offsets = line.map((_, i) => {
    const a = normals[i - 1] ?? normals[0], b = normals[i] ?? a;
    const d = 1 + a[0] * b[0] + a[1] * b[1];
    // A hairpin must not throw a spike more than four widths beyond the face.
    return d < .125 ? [...a] : [(a[0] + b[0]) / d, (a[1] + b[1]) / d];
  });
  // A sample just before the bend (64 mm on the 1904 shore) can fall
  // beyond the inside corner. Slide its inner joint back along the timber
  // so the back edge runs forward too. The surveyed front never moves.
  for (let i = 0; i < normals.length; i++) {
    const de = line[i+1][0] - line[i][0], dn = line[i+1][1] - line[i][1];
    const len = Math.hypot(de, dn);
    if (!len) continue;
    const a = offsets[i], b = offsets[i+1];
    const back = len + width * ((b[0] - a[0]) * de + (b[1] - a[1]) * dn) / len;
    if (back <= 0) {
      const move = (back - len) / (len * width);
      a[0] += move * de;
      a[1] += move * dn;
    }
  }
  return { normals, offsets };
}

/**
 * The made ground's edge against the lake (T-3944, the owner's 2026-12-01 note): a wall of
 * timber cribs filled with stone along the line tools/lay_railways_1871.py traces as `face`,
 * its top level with the yard back to `inner`, so the heightfield's raw bank is behind it and
 * under the water. Its face is squared timbers in courses with the stone fill between them and
 * the cross-ties' ends standing out of the gaps; a cap timber on top; a fender pile at every
 * station before it; quarry stone dumped at its foot. Three merged meshes and three instanced
 * ones for the whole edge. RECONSTRUCTED (docs/LIBERTIES.md L-1871-railways-3944).
 *
 * `earth` (landmarks.js cribEarth) is the depot grounds' own fill, { material, color, layer }. The
 * owner's outer pier, 2026-12-25: a crib's top is up to 24 m wide there, and one photograph
 * repeated every 4 m over it read as a spotted pattern with the yard's plain fill left as a
 * hard-edged patch in its middle. The made land's tops wear the fill itself, whose shader is laid
 * in world metres, so top and yard are one ground; a breakwater keeps its stone.
 */
export function buildCribs({ edge, maps, confidence = null, earth = null }) {
  const group = new THREE.Group();
  group.name = 'railway-cribs';
  const runs = (edge?.runs ?? []).filter((r) => (r.face ?? []).length >= 2);
  const census = { cribs_m: 0, piles: 0, headers: 0, riprap: 0 };
  if (!runs.length) return { group, census, dispose() {} };
  const topAll = edge.top_m ?? 3.25; const toe = edge.toe_m ?? -1.1;
  const course = edge.course_m ?? 0.32; const gap = edge.gap_m ?? 0.3;
  const pitch = course + gap;
  const lib = (id) => maps?.get?.(id) ?? null;
  const timberLib = lib('cap_timber'); const stoneLib = lib('riprap_limestone');
  const madeLib = lib('made_ground'); const tieLib = lib('tie_timber'); const blockLib = lib('limestone_block');
  const span = (l, d) => l?.along ?? d;
  const B = () => ({ pos: [], nrm: [], uv: [], col: [] });
  // T-4001: each segment's faces go to its cell's buffers (by the segment's first corner)
  const cellBufs = new Map();
  let timber = null; let stone = null; let made = null; let land = null;
  const toCell = (e, n) => {
    const k = cellKey(e, n);
    let c = cellBufs.get(k); if (!c) cellBufs.set(k, c = { timber: B(), stone: B(), made: B(), land: B() });
    ({ timber, stone, made, land } = c);
  };
  // T-4630 (the owner's walk, 2026-12-24: the river mouth's "dock wall has rows of black square
  // holes"): a face is wound to look out over the water whichever way its run was traced. The runs
  // round the slips and the made ground at the mouth, and the breakwater's west side, are traced
  // with the water on their left, so their timbers, fill and tops were wound away from the eye and
  // culled: only the cross-ties' ends and the fender piles drew, standing free before the raw bank.
  let flip = false;
  const quad = (b, P, n, U) => {
    for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { b.pos.push(...P[k]); b.nrm.push(...n); b.uv.push(...U[k]); }
  };
  // The top's pieces cross where the wall turns a corner (the owner's outer pier, 2026-12-25: "not
  // sure what those x shapes are"), and at the basin's head the face doubles back half a metre, so
  // no one hand is right for a run: each of its triangles is wound to the sky by its own corners.
  const lid = (b, P, U) => {
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const up = (P[j][2] - P[i][2]) * (P[k][0] - P[i][0]) - (P[j][0] - P[i][0]) * (P[k][2] - P[i][2]) >= 0;
      for (const c of up ? [i, j, k] : [i, k, j]) { b.pos.push(...P[c]); b.nrm.push(0, 1, 0); b.uv.push(...U[c]); }
    }
  };
  const headers = []; const piles = []; const rocks = [];
  let seed = 18710708;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (const r of runs) {
    const F = r.face; const I = r.inner; const O = r.outward;
    const { normals, offsets } = timberSections(F, O, -0.36);
    // T-4005: a run may carry its own top (the breakwater's, below the rails)
    const top = r.top_m ?? topAll;
    let run = 0;
    for (let i = 0; i + 1 < F.length; i += 1) {
      const [ea, na] = F[i]; const [eb, nb] = F[i + 1];
      const seg = Math.hypot(eb - ea, nb - na);
      if (seg < 0.05) continue;
      toCell(ea, na);
      const oa = offsets[i]; const ob = offsets[i + 1];
      const on = normals[i];
      const nOut = [on[0], 0, -on[1]];            // three's z is -n
      flip = on[0] * (nb - na) - on[1] * (eb - ea) < 0;   // the face's own right hand is not the water's side
      const at = (e, n, back, o, y) => [e - o[0] * back, y, -(n - o[1] * back)];
      const u0 = run / span(timberLib, 3); const u1 = (run + seg) / span(timberLib, 3);
      // the stone fill, set back between the courses
      const su0 = run / span(stoneLib, 4); const su1 = (run + seg) / span(stoneLib, 4); const sv = span(stoneLib, 4);
      quad(stone, [at(ea, na, 0.14, oa, toe), at(eb, nb, 0.14, ob, toe), at(eb, nb, 0.14, ob, top - course), at(ea, na, 0.14, oa, top - course)],
        nOut, [[su0, toe / sv], [su1, toe / sv], [su1, (top - course) / sv], [su0, (top - course) / sv]]);
      // the courses of squared timber, front and top, the cap first
      for (let y = top, k = 0; y - course > toe - 0.05; y -= pitch, k += 1) {
        const h = k === 0 ? course + 0.04 : course;
        const across = timberLib?.across ?? 0.3;
        const v0 = (k % 3) * 0.33; const v1 = v0 + h / across;
        quad(timber, [at(ea, na, 0, oa, y - h), at(eb, nb, 0, ob, y - h), at(eb, nb, 0, ob, y), at(ea, na, 0, oa, y)],
          nOut, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        quad(timber, [at(ea, na, 0, oa, y), at(eb, nb, 0, ob, y), at(eb, nb, 0.36, ob, y), at(ea, na, 0.36, oa, y)],
          [0, 1, 0], [[u0, v0], [u1, v0], [u1, v0 + 0.36 / across], [u0, v0 + 0.36 / across]]);
        // a cross-tie's end in the gap under this course, at every station
        if (y - h - gap > toe) headers.push({ e: ea, n: na, o: O[i], y: y - h - gap / 2 });
      }
      // the made ground on the crib's top, back to where the yard is at grade
      const [ia, ja] = I[i]; const [ib, jb] = I[i + 1];
      const mv = span(madeLib, 4);
      const asYard = !!earth && r.kind !== 'breakwater';
      lid(asYard ? land : made, [at(ea, na, 0.36, oa, top - 0.01), at(eb, nb, 0.36, ob, top - 0.01), [ib, top - 0.01, -jb], [ia, top - 0.01, -ja]],
        [[ea / mv, na / mv], [eb / mv, nb / mv], [ib / mv, jb / mv], [ia / mv, ja / mv]]);
      // T-4630: the yard's made land is warm earth (landmarks.js draws the fill round the depots
      // so); a breakwater's top is its stone. One tint a corner, so the top meets the yard in its tone.
      if (!asYard) for (let k = 0; k < 6; k++) made.col.push(...(r.kind === 'breakwater' ? MADE_TOP_STONE : MADE_TOP_EARTH));
      piles.push({ e: ea + O[i][0] * 0.32, n: na + O[i][1] * 0.32, k: piles.length, top });
      // The dumped stone keeps its original scatter along the surveyed cross sections.
      const rockE = (O[i][0] + O[i+1][0]) / 2, rockN = (O[i][1] + O[i+1][1]) / 2;
      for (let c = Math.round(seg * (edge.riprap_per_m ?? 0.8) * (0.6 + rand() * 0.8)); c > 0; c -= 1) {
        const f = rand(); const out = 0.5 + rand() * 2.6;
        const e = ea + (eb - ea) * f + rockE * out; const n = na + (nb - na) * f + rockN * out;
        rocks.push({ e, n, y: -0.35 + rand() * 0.55 - out * 0.12, s: 0.45 + rand() ** 1.5 * 0.75, yaw: rand() * 6.283, tilt: (rand() - 0.5) * 0.6, tone: 0.72 + rand() * 0.28 });
      }
      run += seg;
    }
    census.cribs_m += Math.round(run);
  }
  const meshes = []; const mats = [];
  const mat = (name, l, colour, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: l ? 0xffffff : colour, roughness: 0.92, metalness: 0, ...extra });
    if (l) { m.map = l.map; m.normalMap = l.normalMap ?? null; m.roughnessMap = l.orm ?? null; }
    m.name = name; confidence?.patch(m); mats.push(m); return m;
  };
  const merged = (name, b, m, ground = null) => {
    if (!b.pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    if (!ground) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    else {   // the ground's shader reads a colour and a photograph's layer a corner, as the yard's cells carry them
      const n = b.pos.length / 3; const col = new Uint8Array(n * 4); const lay = new Int8Array(n).fill(ground.layer);
      for (let k = 0; k < n; k++) col.set(ground.color, k * 4);
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
      g.setAttribute('aPhoto', new THREE.BufferAttribute(lay, 1));
    }
    if (b.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(b.pos.length / 3).fill(1), 1));
    g.computeBoundingSphere();
    const mesh = new StreetMesh(g, m);
    mesh.name = name; mesh.receiveShadow = true; mesh.castShadow = false;
    mesh.userData.cellKind = name.split(':')[0];
    group.add(mesh); meshes.push(mesh); geos.push(g);
  };
  const geos = [];
  // The yard crosses the timber at tight returns. Give both the same
  // depth bias so the fill 10 mm below cannot advance through the top
  // as the view tilts. The yard's cribEarth uses the same settings.
  const topBias = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const timberMat = mat('railway-crib-timber', timberLib, 0x6b6153, { ...topBias, color: timberLib ? 0xcfc6b8 : 0x6b6153 });
  const fillMat = mat('railway-crib-fill', stoneLib, 0x8a8476, { color: stoneLib ? 0x9a958c : 0x8a8476 });
  const topMat = mat('railway-crib-top', madeLib, 0x7d7566, { ...topBias, vertexColors: true });
  if (earth) mats.push(earth.material);
  for (const [key, c] of cellBufs) {
    merged(`railway-crib-timber:${key}`, c.timber, timberMat);
    merged(`railway-crib-fill:${key}`, c.stone, fillMat);
    merged(`railway-crib-top:${key}`, c.made, topMat);
    if (earth) merged(`railway-crib-earth:${key}`, c.land, earth.material, earth);
  }
  // T-4009: the cells' plain-number buffers are copied into the geometries above; `update`'s
  // closure shares this scope, so unless they are let go of here a phone keeps them all (about
  // 1.3 million numbers, 12 MB of its script heap) for as long as the railway stands.
  const cellCount = cellBufs.size;
  cellBufs.clear(); timber = null; stone = null; made = null; land = null;
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v3 = new THREE.Vector3(); const s3 = new THREE.Vector3();
  const e3 = new THREE.Euler(); const col = new THREE.Color();
  const inst = (name, geo, m, list, place, colour = null, fine = null) => {
    if (!list.length) return;
    for (const g of fine ? [geo, fine] : [geo]) {
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      geos.push(g);
    }
    for (const [key, items] of byCell(list, (it) => [it.e, it.n])) {
      const mesh = new StreetInstances(geo, m, items.length);
      items.forEach((it, k) => { place(it); mesh.setMatrixAt(k, m4); if (colour) mesh.setColorAt(k, colour(it)); });
      mesh.computeBoundingSphere();
      mesh.name = `${name}:${key}`; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.userData.railwayStaticMatrix = true; mesh.userData.cellKind = name;
      if (fine) finePiles(mesh, geo, fine, items, (it) => [it.e, -it.n]);
      group.add(mesh); meshes.push(mesh);
    }
  };
  const hGeo = new THREE.BoxGeometry(1, 1, 1);
  inst('railway-crib-headers', hGeo, mat('railway-crib-headers', tieLib, 0x5f564a), headers, (h) => {
    q.setFromEuler(e3.set(0, Math.atan2(h.o[1], h.o[0]), 0, 'YXZ'));
    m4.compose(v3.set(h.e + h.o[0] * 0.02, h.y, -(h.n + h.o[1] * 0.02)), q, s3.set(0.5, gap * 0.92, 0.3));
  });
  const pr = (edge.pile_d_m ?? 0.3) / 2;
  // Carry the same upright grain through both pile levels. Darken the
  // foot and leave the cut head lighter, without adding another draw.
  const fender = (sides) => {
    const g = new THREE.CylinderGeometry(pr * 0.92, pr, 1, sides, 1, false);
    g.translate(0, 0.5, 0);
    const { position, normal, uv } = g.attributes;
    const colour = new Uint8Array(3 * position.count);
    for (let i = 0; i < position.count; i++) {
      const end = Math.abs(normal.getY(i)) > 0.99;
      if (!end) uv.setXY(i, position.getY(i) * (topAll + 2.78) / span(timberLib, 3), 3 * uv.getX(i));
      const tint = end ? 255 : position.getY(i) > 0 ? 198 : 56;
      colour.fill(tint, i * 3, i * 3 + 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3, true));
    return g;
  };
  const pGeo = fender(8);
  inst('railway-crib-piles', pGeo, mat('railway-crib-piles', timberLib, 0x5a5146, { vertexColors: true }), piles, (p) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.k * 2.399) % 6.283);
    m4.compose(v3.set(p.e, -2.5, -p.n), q, s3.set(1, p.top + 2.5 + 0.22 + ((p.k * 7) % 5) * 0.03, 1));
  }, null, fender(PILE_FINE_SIDES));   // the near cells' fenders (closePiles)
  const rGeo = new THREE.DodecahedronGeometry(0.5, 0);
  inst('railway-crib-riprap', rGeo, mat('railway-crib-riprap', blockLib, 0x8f897d), rocks, (r) => {
    q.setFromEuler(e3.set(r.tilt, r.yaw, r.tilt * 0.5, 'YXZ'));
    m4.compose(v3.set(r.e, r.y, -r.n), q, s3.set(r.s, r.s * 0.62, r.s * 0.9));
  }, (r) => col.setScalar(r.tone));
  census.piles = piles.length; census.headers = headers.length; census.riprap = rocks.length;
  census.cells = cellCount;
  headers.length = 0; piles.length = 0; rocks.length = 0;
  fixedStreetMatrices(group);
  return {
    group, census, meshes,
    update(camera, tier) { updateCells(meshes, camera, tier); },
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); },
  };
}

/**
 * Where a track stops (T-3944; the owner, 2026-12-01: "the train ends at a wall?"): every
 * `buffer` end gets its bumper, a timber buffer stop of the period: a head block across the
 * rails on two posts, braced back along the rails; every turntable its pit, a coped stone ring
 * with the timber bridge across it and its rails. The forms are reconstructed
 * (L-1871-railways-3944). Two instanced meshes and one merged.
 */
export function buildEnds({ tracks, paths, turntables = [], switches = [], maps, confidence = null, gauge = 1.435 }) {
  const group = new THREE.Group();
  group.name = 'railway-ends';
  const posts = []; const heads = []; const struts = [];
  // T-4139 (the owner: the yards "empty plains"): every switch its stand, a switchman's upright
  // lever beside the points on the side away from the turnout, its target board on top, painted.
  // The period's stand is reconstructed (L-1871-rail-yards-4139): Vose (1857) gives the switch,
  // two rails moved about their heels, and the switchmen who threw them, not the stand's form.
  const stands = [];
  const ids = new Map(tracks.map((t, i) => [t.id, i]));
  for (const sw of switches) {
    const i = ids.get(sw.through);
    const p = i == null ? null : paths[i];
    if (!p || !Number.isFinite(sw.through_s)) continue;
    const a = p.at(Math.min(Math.max(sw.through_s, 0), p.length));
    const o = (sw.hand === 'left' ? 1 : -1) * (gauge / 2 + 1.75);   // + is the right of travel
    stands.push({ e: a.e + a.tn * o, n: a.n - a.te * o, y: a.y + 0.05, yaw: Math.atan2(a.tn, a.te) });
  }
  tracks.forEach((t, i) => {
    const p = paths[i];
    (t.ends ?? []).forEach((end, k) => {
      if (end !== 'buffer' || p.length < 4) return;
      const s = k === 0 ? 0.8 : p.length - 0.8;
      const a = p.at(s);
      const dir = k === 0 ? -1 : 1;                 // out past the end
      const te = a.te * dir; const tn = a.tn * dir;
      const y = a.y + 0.05;
      const yaw = Math.atan2(tn, te);
      heads.push({ e: a.e, n: a.n, y: y + 0.95, yaw });
      for (const side of [-1, 1]) {
        const o = side * (gauge / 2 + 0.05);
        const e = a.e + tn * o; const n = a.n - te * o;
        posts.push({ e, n, y, yaw });
        // a raking strut back along the rail, from the head block to the rail 2.2 m behind
        struts.push({ e: e - te * 1.05, n: n - tn * 1.05, y: y + 0.5, yaw, tilt: Math.atan2(0.95, 2.1) });
      }
    });
  });
  const tie = maps?.get?.('tie_timber') ?? null; const cap = maps?.get?.('cap_timber') ?? null;
  const mats = [];
  const mat = (name, l, colour) => {
    const m = new THREE.MeshStandardMaterial({ color: l ? 0xd0c8bc : colour, roughness: 0.9, metalness: 0 });
    if (l) { m.map = l.map; m.normalMap = l.normalMap ?? null; m.roughnessMap = l.orm ?? null; }
    m.name = name; confidence?.patch(m); mats.push(m); return m;
  };
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v3 = new THREE.Vector3(); const s3 = new THREE.Vector3();
  const e3 = new THREE.Euler();
  const parts = [
    ...posts.map((p) => ({ ...p, sx: 0.3, sy: 1.25, sz: 0.3, cy: p.y + 0.62, tilt: 0 })),
    // a switch stand: its timber foot across two ties, the upright and its lever
    ...stands.map((p) => ({ ...p, sx: 0.5, sy: 0.25, sz: 1.3, cy: p.y + 0.12, tilt: 0 })),
    ...stands.map((p) => ({ ...p, sx: 0.12, sy: 1.75, sz: 0.12, cy: p.y + 1.1, tilt: 0 })),
    ...stands.map((p) => ({ ...p, sx: 0.06, sy: 0.06, sz: 0.9, cy: p.y + 0.75, tilt: 0 })),
    ...heads.map((h) => ({ ...h, sx: 0.36, sy: 0.38, sz: 2.7, cy: h.y, tilt: 0 })),
    ...struts.map((st) => ({ ...st, sx: Math.hypot(2.1, 0.95), sy: 0.2, sz: 0.2, cy: st.y })),
  ];
  const meshes = [];
  if (parts.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
    const mesh = new THREE.InstancedMesh(geo, mat('railway-bumpers', cap ?? tie, 0x5f564a), parts.length);
    parts.forEach((p, k) => {
      // x along the track, z across it; a strut leans down toward the rail behind
      q.setFromEuler(e3.set(0, p.yaw, p.tilt || 0, 'YXZ'));
      m4.compose(v3.set(p.e, p.cy, -p.n), q, s3.set(p.sx, p.sy, p.sz));
      mesh.setMatrixAt(k, m4);
    });
    mesh.computeBoundingSphere(); mesh.name = 'railway-bumpers';
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.railwayStaticMatrix = true;
    group.add(mesh); meshes.push(mesh);
  }
  if (stands.length) {
    // the target: a board across the top of the upright, painted red, turned square to the track
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
    const m = mat('railway-switch-targets', null, 0x8c2b1b); m.roughness = 0.6;
    const mesh = new THREE.InstancedMesh(geo, m, stands.length * 2);
    stands.forEach((p, k) => {
      q.setFromEuler(e3.set(0, p.yaw, 0, 'YXZ'));
      m4.compose(v3.set(p.e, p.y + 2.05, -p.n), q, s3.set(0.62, 0.42, 0.05)); mesh.setMatrixAt(2 * k, m4);
      m4.compose(v3.set(p.e, p.y + 2.05, -p.n), q, s3.set(0.05, 0.42, 0.62)); mesh.setMatrixAt(2 * k + 1, m4);
    });
    mesh.computeBoundingSphere(); mesh.name = 'railway-switch-targets';
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.railwayStaticMatrix = true;
    group.add(mesh); meshes.push(mesh);
  }
  // turntables: the pit's stone ring and dark floor, the bridge and its rails
  const stone = maps?.get?.('limestone_block') ?? null; const ground = maps?.get?.('made_ground') ?? null;
  for (const tt of turntables) {
    const [e, n] = tt.at; const r = (tt.diameter_m ?? 15.2) / 2;
    const y = 3.2;
    const ring = new THREE.CylinderGeometry(r + 0.45, r + 0.45, 1.1, 40, 1, true); ring.translate(0, y - 0.5, 0);
    const wall = new THREE.CylinderGeometry(r, r, 1.1, 40, 1, true); wall.translate(0, y - 0.5, 0);
    const coping = new THREE.RingGeometry(r, r + 0.5, 40, 1); coping.rotateX(-Math.PI / 2); coping.translate(0, y + 0.05, 0);
    const floor = new THREE.CircleGeometry(r, 40); floor.rotateX(-Math.PI / 2); floor.translate(0, y - 1.0, 0);
    for (const [g, m, name] of [[coping, mat('railway-turntable-coping', stone, 0x8f897d), 'coping'],
      [wall, mat('railway-turntable-wall', stone, 0x7d776b), 'wall'], [floor, mat('railway-turntable-pit', ground, 0x4a4540), 'pit']]) {
      if (name === 'wall') m.side = THREE.BackSide;
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      const mesh = new THREE.Mesh(g, m); mesh.position.set(e, 0, -n); mesh.name = `railway-turntable-${name}`;
      mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh);
    }
    ring.dispose();
    // the bridge: a deep timber girder each side under the rails, a deck across, at grade
    const yaw = ((tt.bridge_bearing_deg ?? 90) * Math.PI) / 180;
    const bridge = new THREE.Group(); bridge.position.set(e, 0, -n); bridge.rotation.y = -yaw + Math.PI / 2;
    const bm = mat('railway-turntable-bridge', tie, 0x5f564a);
    for (const [sx, sy, sz, x, yy, z] of [[2 * r - 0.3, 0.9, 0.35, 0, y - 0.45, -0.85], [2 * r - 0.3, 0.9, 0.35, 0, y - 0.45, 0.85], [2 * r - 0.3, 0.12, 2.6, 0, y + 0.02, 0], [0.9, 0.9, 0.9, 0, y - 0.55, 0]]) {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      const mesh = new THREE.Mesh(g, bm); mesh.position.set(x, yy, z); mesh.castShadow = true; mesh.receiveShadow = true;
      bridge.add(mesh); meshes.push(mesh);
    }
    const im = mat('railway-turntable-rails', null, 0x3a3836); im.metalness = 0.5; im.roughness = 0.5;
    for (const z of [-gauge / 2, gauge / 2]) {
      const g = new THREE.BoxGeometry(2 * r - 0.4, 0.12, 0.07);
      g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      const mesh = new THREE.Mesh(g, im); mesh.position.set(0, y + 0.14, z); bridge.add(mesh); meshes.push(mesh);
    }
    bridge.name = 'railway-turntable-bridge';
    group.add(bridge);
  }
  return {
    group, census: { bumpers: heads.length, turntables: turntables.length, switch_stands: stands.length },
    dispose() { for (const m of meshes) m.geometry.dispose(); for (const m of mats) m.dispose(); },
  };
}
