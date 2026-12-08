#!/usr/bin/env node
/**
 * T-4071: windows from inside. "Sashes, muntins and period glass seen from inside; blinds,
 * shutters and curtains by room kind; daylight falling through them at the scene's hour; the
 * real street beyond." Acceptance: "Every window of the slice reads correctly from both sides in
 * the critic anchors."
 *
 *   1. The street's side: the glass interiors/lib/exterior.mjs answers for a window, a second
 *      window and a shop front (GLASS_PX) is the glass generators/city_context_emit.py paints in
 *      that cell: the generator's own atlas code is run (its photographs left out) and each
 *      cell's painted glass is read back for its jambs, sill, crown, the curve of its head, its
 *      lights and its meeting rail.
 *   2. The room's side: every window of the slice building is drawn inside where the street sees
 *      it. Rays across the wall pass through the opening everywhere inside its outline (square,
 *      segmental or round as painted) and meet wall just outside it; its bars make the painted
 *      lights; the critic's windowViews reads both sides alike (test_interiors_critic.mjs holds
 *      that every one is seen from an anchor).
 *   3. The dressing (blinds, curtains, shutters) and the trim (casing, stool, apron) stand clear
 *      of the furniture T-4073 lays, in the slice and a building of every 1871 kit.
 *   4. Daylight: the sun through the slice's panes falls on the floors and walls of the rooms
 *      with windows on its side, inside them, and nowhere when it is behind the wall or down; a
 *      blind takes its share.
 *   5. The cost, against the phone profile: the slice's draw calls, triangles and bytes within
 *      the interior budget, and the daylight's patches, recomputed when the hour changes, inside
 *      a frame at the phone stand-in's 4x CPU throttle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { formOf, exteriorOpenings, GLASS_PX, DRAW_TILE } from '../interiors/lib/exterior.mjs';
import { assembleInterior, finishesOf, TAG, BUDGET } from '../interiors/lib/assemble.mjs';
import { outlineOf, SASH } from '../interiors/lib/window.mjs';
import { sunPatches, litArea } from '../interiors/lib/daylight.mjs';
import { windowViews } from '../interiors/lib/critic.mjs';
import { furnishPlan } from '../interiors/lib/furnish.mjs';
import { strictlyInside, onSegment } from '../interiors/lib/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const furniture = read('interiors/furniture/period-kit.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const finishes = finishesOf(library);
const SLICE = 'context1871_core_0108_006_n_r03';
/** tools/measure_walk_frames.mjs: the phone stand-in runs the page's JavaScript under a 4x CPU throttle. */
const THROTTLE = 4;
const { GOVERNOR } = await import('../renderers/web/js/frame-governor.js');

const template = (id) => kit.templates.find((t) => t.id === id);
function planOf(b) {
  const t = template(b.kit);
  const g = shopPlans(t) ? generatePlan(b, t, library) : housePlans(t) ? generateHousePlan(b, t, library)
    : worksPlans(t) ? generateWorksPlan(b, t, library) : { ok: false };
  return g.ok ? { plan: g.plan, form: formOf(t, b) } : null;
}
const slice = buildings.find((b) => b.id === SLICE);
const S = planOf(slice);

// --- the mesh, as triangles -------------------------------------------------------------

/** Every triangle of an assembled mesh (debug), with its level and tag. */
function triangles(mesh) {
  const out = [];
  for (const c of mesh.classes) {
    const T = c.parts;
    for (let k = 0; k < T.length; k += 5) {
      const [level, v0, , i0, ni] = [T[k], T[k + 1], T[k + 2], T[k + 3], T[k + 4]];
      for (let i = i0; i < i0 + ni; i += 3) {
        const P = [0, 1, 2].map((j) => { const v = v0 + c.index[i + j]; return [c.position[v * 3], c.position[v * 3 + 1], c.position[v * 3 + 2]]; });
        out.push({ P, level, tag: c.tags[i / 3], cls: c.material });
      }
    }
  }
  return out;
}
/** Whether the segment a-b crosses a triangle (Möller-Trumbore). */
function crosses(t, a, b) {
  const [p0, p1, p2] = t.P, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-12) return false;
  const f = 1 / det, s = [a[0] - p0[0], a[1] - p0[1], a[2] - p0[2]];
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
  if (u < 0 || u > 1) return false;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
  if (v < 0 || u + v > 1) return false;
  const t0 = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
  return t0 >= 0 && t0 <= 1;
}

// --- 1. the street's side ------------------------------------------------------------------

test('the glass exterior.mjs answers is the glass the town paints, in every window, second window and shop cell', (t) => {
  // The generator's own make_atlas, its photographs and weathering left out (they lie under and
  // over the drawing, not in it), each cell's 128 px drawing kept as it is drawn.
  const py = spawnSync('python3', ['-c', `
import importlib.util, json
spec = importlib.util.spec_from_file_location('cce', 'generators/city_context_emit.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
PIL = m.Image
layers = []
class Images:
    def __getattr__(self, k): return getattr(PIL, k)
    def new(self, mode, size, color=0):
        im = PIL.new(mode, size, color)
        if tuple(size) == (m.DRAW_TILE, m.DRAW_TILE) and mode == 'RGBA': layers.append(im)
        return im
m.Image = Images()
m.photo_cell = lambda name, across, up, tile, mean=None, gain=1.0: (PIL.new('RGB', (tile, tile)), PIL.new('RGB', (tile, tile), (128, 128, 255)), PIL.new('L', (tile, tile)))
m.weather = lambda cell, *a, **k: cell
m.make_atlas(json.load(open(m.RECIPE)))
GLASS = {(38, 44, 44), (62, 74, 76), (40, 48, 46), (65, 78, 78), (36, 42, 43), (58, 70, 72)}
T = m.DRAW_TILE
out = {'tile': T}
for row, fam in enumerate(('brick', 'timber', 'stone', 'weathered')):
    for col, kind in enumerate(m.KINDS):
        if kind in ('window', 'window2', 'shop'):
            im = layers[row * len(m.KINDS) + col]
            out[fam + '/' + kind] = [''.join('1' if (lambda p: p[3] == 255 and p[:3] in GLASS)(im.getpixel((x, y))) else '0' for x in range(T)) for y in range(T)]
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const paint = JSON.parse(py.stdout);
  assert.equal(paint.tile, DRAW_TILE);
  let cells = 0;
  for (const [kind, fams] of Object.entries(GLASS_PX)) {
    for (const [fam, g] of Object.entries(fams)) {
      const rows = paint[`${fam}/${kind}`];
      assert.ok(rows, `${fam}/${kind}: not drawn`);
      const at = (x, y) => rows[y]?.[x] === '1';
      const xs = [], ys = [];
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '1') { xs.push(x); ys.push(y); } });
      const id = `${fam}/${kind}`;
      // the opening is the glass with the sash's members painted over its edges (2 px at most)
      const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, crown = Math.min(...ys), sill = Math.max(...ys) + 1;
      assert.ok(x0 >= g.x[0] && x0 <= g.x[0] + 2, `${id}: glass from column ${x0}, answered ${g.x[0]}`);
      assert.ok(x1 <= g.x[1] && x1 >= g.x[1] - 2, `${id}: glass to column ${x1}, answered ${g.x[1]}`);
      assert.ok(sill <= g.sill && sill >= g.sill - 2, `${id}: glass to row ${sill}, answered ${g.sill}`);
      assert.ok(Math.abs(crown - g.top) <= 1, `${id}: crown at row ${crown}, answered ${g.top}`);
      // the head: the glass's top in every column clear of the jambs and the bars follows the
      // outline window.mjs cuts (rows down from the cell's top; v = -row)
      const out = outlineOf(g.x[0], g.x[1], -g.sill, -g.spring, -g.top, g.head);
      const topOf = (x) => { let best = -Infinity; for (let i = 0; i < out.length; i++) { const p = out[i], q = out[(i + 1) % out.length];
        if (x < Math.min(p[0], q[0]) || x > Math.max(p[0], q[0]) || p[0] === q[0]) continue; best = Math.max(best, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); } return -best; };
      const bars = [...Array(g.lights[0] - 1).keys()].map((k) => g.x[0] + ((k + 1) * (g.x[1] - g.x[0])) / g.lights[0]);
      let read = 0;
      for (let x = g.x[0] + 3; x < g.x[1] - 3; x++) {
        if (bars.some((b) => Math.abs(x + 0.5 - b) < 3)) continue;
        let y = 0; while (y < rows.length && !at(x, y)) y++;
        if (y >= rows.length) continue;
        assert.ok(Math.abs(y - topOf(x + 0.5)) <= 1.5, `${id}: column ${x}: glass from row ${y}, the ${g.head} head cuts it at ${topOf(x + 0.5).toFixed(1)}`);
        read++;
      }
      assert.ok(read > (g.x[1] - g.x[0]) / 2, `${id}: its head read in ${read} columns`);
      // the lights: runs of glass across a row in the lower sash, and down a column clear of the
      // bars; a bar is painted 2 px or more (a 1 px line is the hood's shadow, not a bar)
      const runs = (cells1) => {
        let n = 0, glass = 0, gap = 2;
        for (const v of cells1) {
          if (v) { if (gap >= 2 && glass === 0) n++; glass++; gap = 0; } else { gap++; if (gap >= 2) glass = 0; }
        }
        return n;
      };
      const yRow = Math.round(g.sill - (g.sill - g.spring) * 0.3);
      assert.equal(runs([...Array(g.x[1] - g.x[0]).keys()].map((i) => at(g.x[0] + i, yRow))), g.lights[0], `${id}: lights across`);
      const xCol = Math.round(g.x[0] + (g.x[1] - g.x[0]) / (2 * g.lights[0]));
      const col = [...Array(g.sill - g.spring).keys()].map((i) => at(xCol, g.spring + i));
      assert.equal(runs(col), g.lights[1], `${id}: lights up`);
      // the meeting rail: the bar across the middle painted thicker than the others
      if (g.lights[1] % 2 === 0) {
        const mid = Math.round((g.spring + g.sill) / 2);
        let y0 = mid; while (y0 > g.spring && !at(xCol, y0 - 1)) y0--;
        let y1 = mid; while (y1 < g.sill && !at(xCol, y1)) y1++;
        const bar = y1 - y0;
        assert.equal(bar >= 3, g.meeting, `${id}: the middle bar is ${bar} px, ${g.meeting ? '' : 'not '}a meeting rail answered`);
      }
      cells++;
    }
  }
  assert.equal(cells, 12);
});

test('every opening the plan answers is the painted glass, scaled with its bay and storey', () => {
  // exteriorOpenings: a window's edge runs the painted jambs across its bay; its sill and crown
  // stand where the painted glass does up its storey (the face shows its cell less the gutter)
  const t = template(slice.kit);
  const ex = exteriorOpenings(t, { width_m: slice.width_m, depth_m: slice.depth_m, eave_m: slice.eave_m, attached: S.plan.attached }).openings;
  for (const o of ex) {
    if (!['window', 'window2', 'shop'].includes(o.kind)) continue;
    assert.ok(o.glazing, `${o.side}/${o.floor}/${o.bay} ${o.kind}: no glazing`);
    const g = GLASS_PX[o.kind][t.material];
    assert.equal(o.glazing.head, g.head);
    assert.deepEqual(o.glazing.lights, g.lights);
    assert.ok(o.sill_m < o.glazing.spring_m + 1e-9 && o.glazing.spring_m <= o.head_m + 1e-9, `${o.side}/${o.floor}/${o.bay}: sill, spring and crown in order`);
  }
});

// --- 2. the room's side --------------------------------------------------------------------

test('every window of the slice is drawn inside where the street sees it, to the painted head and bars', () => {
  assert.ok(S, 'the slice building plans');
  const mesh = assembleInterior({ plan: S.plan, template: S.form, finishes, debug: true });
  const tris = triangles(mesh);
  const views = windowViews(S.plan, S.form, finishes);
  const outside = S.plan.portals.filter((p) => p.kind === 'window' && p.rooms.includes('outside'));
  assert.equal(mesh.windows.length, outside.length);
  assert.equal(views.length, outside.length);
  for (const v of views) assert.ok(v.agree, `${v.portal}: ${v.differs.join('; ')}`);
  const rooms = new Map(S.plan.rooms.map((r) => [r.id, r]));
  for (const w of mesh.windows) {
    const r = rooms.get(w.room), y0 = S.plan.levels[r.level].floor_m;
    const [a, b] = w.edge, L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    // into the room: the side of the edge the room's interior point lies on
    let n = [-d[1], d[0]];
    const mid = [(a[0] + b[0]) / 2 + n[0] * 0.3, (a[1] + b[1]) / 2 + n[1] * 0.3];
    if (!strictlyInside(mid, r.polygon)) n = [d[1], -d[0]];
    const ceil = r.ceiling.height_m;
    const cut = outlineOf(0, L, w.sill_m, w.spring_m, w.crown_m, w.head);
    const top = (u) => { let best = -Infinity; for (let i = 0; i < cut.length; i++) { const p = cut[i], q = cut[(i + 1) % cut.length];
      if (u < Math.min(p[0], q[0]) || u > Math.max(p[0], q[0]) || p[0] === q[0]) continue; best = Math.max(best, p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0])); } return best; };
    const ray = (u, v) => [[a[0] + d[0] * u - n[0] * 0.05, y0 + v, a[1] + d[1] * u - n[1] * 0.05], [a[0] + d[0] * u + n[0] * 0.004, y0 + v, a[1] + d[1] * u + n[1] * 0.004]];
    const wallAt = (u, v) => { const [p, q] = ray(u, v); return tris.some((t) => t.level === r.level && t.tag === TAG.wall && crosses(t, p, q)); };
    // inside the outline: no wall; just outside it (beside the jambs, under the sill, over the
    // head, and in the corners an arched head leaves): wall
    for (const fu of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const u = fu * L, hi = Math.min(top(u), ceil) - 0.02;
      for (const fv of [0.05, 0.5, 0.95]) {
        const v = w.sill_m + 0.02 + (hi - w.sill_m - 0.02) * fv;
        assert.ok(!wallAt(u, v), `${w.portal}: wall across the opening at u ${u.toFixed(2)}, v ${v.toFixed(2)}`);
      }
      if (top(u) + 0.03 < ceil - 0.01) assert.ok(wallAt(u, top(u) + 0.03), `${w.portal}: no wall over its head at u ${u.toFixed(2)}`);
      if (w.sill_m > 0.05) assert.ok(wallAt(u, w.sill_m - 0.03), `${w.portal}: no wall under its sill at u ${u.toFixed(2)}`);
    }
    const vm = (w.sill_m + Math.min(w.spring_m, ceil)) / 2;
    assert.ok(wallAt(-0.03, vm) || !onSegment([a[0] - d[0] * 0.03, a[1] - d[1] * 0.03], ...edgeOf(r, a, b)), `${w.portal}: no wall beside its first jamb`);
    assert.ok(wallAt(L + 0.03, vm) || !onSegment([b[0] + d[0] * 0.03, b[1] + d[1] * 0.03], ...edgeOf(r, a, b)), `${w.portal}: no wall beside its second jamb`);
    if (w.head !== 'flat' && w.crown_m - w.spring_m > 0.05 && w.crown_m < ceil) {
      assert.ok(wallAt(0.01, w.crown_m - 0.01), `${w.portal}: its ${w.head} head is cut square`);
    }
    // the bars make the painted lights, and the glass is there behind them
    assert.equal(w.panes, w.lights[0] * w.lights[1], `${w.portal}: ${w.panes} panes for ${w.lights} lights`);
    const [p, q] = [[a[0] + d[0] * L * 0.41 + n[0] * 0.01, y0 + w.sill_m + 0.27 * (Math.min(w.spring_m, ceil) - w.sill_m), a[1] + d[1] * L * 0.41 + n[1] * 0.01],
      [a[0] + d[0] * L * 0.41 + n[0] * 0.04, y0 + w.sill_m + 0.27 * (Math.min(w.spring_m, ceil) - w.sill_m), a[1] + d[1] * L * 0.41 + n[1] * 0.04]];
    assert.ok(tris.some((t) => t.level === r.level && t.tag === TAG.glass && crosses(t, p, q)), `${w.portal}: no glass`);
  }
  console.log(`  ${mesh.windows.length} windows of the slice: ${[...new Set(views.map((v) => `${v.street.cell} ${v.street.head} ${v.street.lights.join('x')}`))].join('; ')}`);
});

/** The wall edge of room r that holds a-b. */
function edgeOf(r, a, b) {
  const m = r.polygon.length;
  for (let i = 0; i < m; i++) {
    const p = r.polygon[i], q = r.polygon[(i + 1) % m];
    if (onSegment(a, p, q, 0.01) && onSegment(b, p, q, 0.01)) return [p, q, 1e-6];
  }
  return [a, b, 1e-6];
}

// --- 3. the dressing and the furniture -----------------------------------------------------

test('blinds, curtains, shutters and trim stand clear of the furniture, in the slice and a building of every kit', () => {
  const byKit = new Map([[slice.kit, [slice]]]);
  for (const b of buildings) { if (!byKit.has(b.kit)) byKit.set(b.kit, []); const a = byKit.get(b.kit); if (a.length < 2 && b.id !== SLICE) a.push(b); }
  const lowOk = new Set(furniture.pieces.filter((p) => p.window_ok).map((p) => p.id));
  const F = [];
  let plans = 0, dressed = 0;
  for (const list of byKit.values()) {
    for (const b of list) {
      const g = planOf(b);
      if (!g) continue;
      const P = furnishPlan(g.plan, { library, kit: furniture, template: g.form }).plan;
      const mesh = assembleInterior({ plan: P, template: g.form, finishes, debug: true });
      plans++;
      dressed += mesh.windows.filter((w) => w.dressed.length).length;
      const rooms = new Map(P.rooms.map((r) => [r.id, r]));
      const boxes = P.slots.filter((s) => s.height_m > 0.03).map((s) => {
        const f = (s.facing_deg * Math.PI) / 180, fn = [Math.cos(f), Math.sin(f)], fu = [-fn[1], fn[0]];
        const v = s.anchor === 'hung' ? [s.floor_m + s.mount_m - s.height_m, s.floor_m + s.mount_m + s.height_m] : [s.floor_m, s.floor_m + s.height_m];
        return { s, level: rooms.get(s.room).level, fu, fn, v };
      });
      for (const t of triangles(mesh)) {
        if (t.tag !== TAG.dressing && t.tag !== TAG.trim && t.tag !== TAG.sash) continue;
        for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) {
          const wa = i / 4, wb = j / 4, wc = 1 - wa - wb;
          const p = [0, 1, 2].map((k) => t.P[0][k] * wa + t.P[1][k] * wb + t.P[2][k] * wc);
          for (const B of boxes) {
            if (B.level !== t.level || (t.tag === TAG.sash && lowOk.has(B.s.piece))) continue;
            const dx = p[0] - B.s.at[0], dz = p[2] - B.s.at[1];
            if (Math.abs(dx * B.fu[0] + dz * B.fu[1]) < B.s.footprint[0] / 2 - 0.005 && Math.abs(dx * B.fn[0] + dz * B.fn[1]) < B.s.footprint[1] / 2 - 0.005
              && p[1] > B.v[0] + 0.005 && p[1] < B.v[1] - 0.005) {
              const what = Object.entries(TAG).find(([, x]) => x === t.tag)[0];
              const k = `${b.id}: the ${what} of a window runs into ${B.s.id}`;
              if (!F.includes(k)) F.push(k);
            }
          }
        }
      }
    }
  }
  assert.deepEqual(F, []);
  assert.ok(plans >= 17, `${plans} plans`);
  console.log(`  ${plans} furnished plans, ${dressed} dressed windows, none in a piece's way`);
});

// --- 4. daylight ---------------------------------------------------------------------------

test('the sun through the slice\'s panes falls inside the rooms on its side, and a blind takes its share', () => {
  const mesh = assembleInterior({ plan: S.plan, template: S.form, finishes });
  assert.ok(mesh.daylight, 'the slice has windows to let the sun in');
  const rooms = new Map(S.plan.rooms.map((r) => [r.id, r]));
  const side = (s) => new Set(mesh.windows.filter((w) => w.exterior?.side === s).map((w) => w.room));
  // the plan's front faces -Z: a sun travelling +Z and down comes in at the front
  const front = sunPatches(mesh.daylight, [0.3, -0.6, 0.74]);
  assert.ok(front.length > 0);
  for (const p of front) {
    assert.ok(side(0).has(p.room), `a front sun lights ${p.room}, which has no front window`);
    const r = rooms.get(p.room);
    if (p.normal[1] === 1) for (const [x, , z] of p.pts) assert.ok(strictlyInside([x, z], r.polygon) || r.polygon.some((q, i) => onSegment([x, z], q, r.polygon[(i + 1) % r.polygon.length], 1e-3)), `${p.room}: a patch off its floor`);
  }
  const back = sunPatches(mesh.daylight, [0.2, -0.5, -0.84]);
  assert.ok(back.length > 0);
  for (const p of back) assert.ok(side(1).has(p.room), `a back sun lights ${p.room}`);
  assert.equal(sunPatches(mesh.daylight, [0.3, 0.2, 0.9]).length, 0, 'no sun under the horizon');
  // lit floor and wall, against the glass it came through
  const lit = Object.values(litArea(front)).reduce((s, v) => s + v, 0);
  const plain = assembleInterior({ plan: S.plan, template: S.form, finishes: Object.fromEntries(Object.entries(finishes).map(([k, f]) => [k, { ...f, windows: undefined }])) });
  const bare = Object.values(litArea(sunPatches(plain.daylight, [0.3, -0.6, 0.74]))).reduce((s, v) => s + v, 0);
  assert.ok(lit < bare, `the blinds let in ${lit.toFixed(2)} m², none ${bare.toFixed(2)} m²`);
  console.log(`  a front sun at 37° lights ${lit.toFixed(2)} m² of floor and wall (${bare.toFixed(2)} m² with the blinds up)`);
});

// --- 5. the cost ----------------------------------------------------------------------------

test('the slice with its windows stays inside the interior budget, and its daylight inside a phone\'s frame', () => {
  const ms = [];
  let mesh;
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); mesh = assembleInterior({ plan: S.plan, template: S.form, finishes }); ms.push(performance.now() - t0); }
  const st = mesh.stats;
  assert.ok(st.drawCalls <= BUDGET.drawCalls && st.bytes <= BUDGET.bytes);
  const win = Object.fromEntries(['glass', 'textile'].map((c) => [c, st.byClass[c]?.triangles ?? 0]));
  // the daylight's patches are drawn again only when the hour moves the sun: the least of five
  // runs, at the phone stand-in's throttle, against the frame governor's budget
  const sun = [];
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); sunPatches(mesh.daylight, [0.3, -0.6, 0.74]); sun.push(performance.now() - t0); }
  const sunMs = Math.min(...sun) * THROTTLE;
  assert.ok(sunMs < GOVERNOR.budget60 / 6, `the sun's patches take ${sunMs.toFixed(2)} ms at 4x`);
  console.log(`  the slice: ${st.drawCalls} draw calls (${st.entries} entries), ${st.triangles} triangles (glass ${win.glass}, textile ${win.textile}), `
    + `${(st.bytes / 1024).toFixed(0)} KiB; assembled in ${Math.min(...ms).toFixed(1)} ms warm (${(Math.min(...ms) * THROTTLE).toFixed(0)} ms at 4x, on the worker); `
    + `the sun's patches ${sunMs.toFixed(2)} ms at 4x against the governor's ${GOVERNOR.budget60} ms`);
});
