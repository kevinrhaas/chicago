// T-4055 and T-4057: the interior plan contract and the anachronism gate.
// node --test tools/test_interiors_plan.mjs   (from chicago/4d)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { exteriorOpenings, storeyBands, bayKind, roofHeight, dormers } from '../interiors/lib/exterior.mjs';
import { checkList, anachronisms } from '../interiors/lib/anachronism.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const kit = read('data/context/1871/kit.json');
const template = (id) => kit.templates.find((t) => t.id === id);
const SAMPLE = 'interiors/samples/commercial_3_attached.plan.json';
const sample = () => read(SAMPLE);
const openings = (p) => exteriorOpenings(template(p.kit), { ...p.footprint, attached: p.attached }).openings;
const check = (p) => validatePlan(p, { openings: openings(p), sourceIds });
const fails = (p, re) => {
  const r = check(p);
  assert.equal(r.ok, false, 'the broken plan passed');
  assert.ok(r.errors.some((e) => re.test(e)), `expected a fault matching ${re}, got:\n${r.errors.join('\n')}`);
};

test('the hand-laid commercial_3 plan meets the contract and answers every drawn opening', () => {
  const r = check(sample());
  assert.deepEqual(r.errors, []);
});

test('overlapping rooms are refused', () => {
  const p = sample();
  p.rooms.find((r) => r.id === 'g_counting').polygon = [[0.5, 1], [4.5, 1], [4.5, 11], [0.5, 11]];
  fails(p, /overlap on level 0/);
});

test('a room with no way in is refused', () => {
  const p = sample();
  p.portals = p.portals.filter((x) => !(x.rooms.includes('f2_back') && x.kind === 'doorway'));
  fails(p, /room f2_back cannot be reached from the street/);
});

test('a stair whose risers are too tall is refused', () => {
  const p = sample();
  p.stairs[0].risers = 12;
  fails(p, /riser is outside/);
});

test('a flight standing over the one below is refused for headroom', () => {
  const p = sample();
  p.stairs[1].polygon = [[-4.5, 1.2], [-3.45, 1.2], [-3.45, 6.8], [-4.5, 6.8]];
  fails(p, /headroom/);
});

test('a window drawn outside with no opening inside is refused', () => {
  const p = sample();
  const i = p.portals.findIndex((x) => x.kind === 'window' && x.exterior?.floor === 2);
  p.portals.splice(i, 1);
  fails(p, /has no opening inside/);
});

test('an opening moved off its drawn bay is refused', () => {
  const p = sample();
  const w = p.portals.find((x) => x.kind === 'window' && x.exterior?.floor === 1);
  w.edge = w.edge.map(([x, z]) => [x + 0.5, z]);
  fails(p, /does not stand where the exterior/);
});

test('a door that does not lie along a wall is refused', () => {
  const p = sample();
  p.portals.find((x) => x.id === 'p0').edge = [[-2.2, 0.5], [-1.2, 0.5]];
  fails(p, /does not lie along a wall of room g_sales/);
});

test('a room graded above reconstructed must name a source that resolves', () => {
  const p = sample();
  p.rooms[0].grade = 'inferred';
  fails(p, /graded inferred but names no source/);
  p.rooms[0].sources = ['no_such_source_record'];
  fails(p, /does not resolve in data\/sources/);
});

test('the exterior rules are the generator\'s own, for every 1871 kit template', (t) => {
  const py = spawnSync('python3', ['-c', `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('cce', 'generators/city_context_emit.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
kit = json.load(open('data/context/1871/kit.json'))
out = {}
for t in kit['templates']:
    rows = []
    for side, cols in ((0, t['front_bays']), (1, t['front_bays']), (2, t['side_bays']), (3, t['side_bays'])):
        for floor in range(t['storeys']):
            rows.append([m.bay_kind(t, side, floor, bay, cols) for bay in range(cols)])
    out[t['id']] = {'bands': m.storey_bands(t), 'kinds': rows}
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8' });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  for (const tp of kit.templates) {
    const rows = [];
    for (const [side, cols] of [[0, tp.front_bays], [1, tp.front_bays], [2, tp.side_bays], [3, tp.side_bays]]) {
      for (let floor = 0; floor < tp.storeys; floor++) rows.push([...Array(cols).keys()].map((bay) => bayKind(tp, side, floor, bay, cols)));
    }
    assert.deepEqual(storeyBands(tp), want[tp.id].bands, `${tp.id}: storey bands`);
    assert.deepEqual(rows, want[tp.id].kinds, `${tp.id}: bay kinds`);
  }
});

test('the roof a plan builds under is the roof the generator draws, for every 1871 kit template (T-4082)', (t) => {
  // Builds each template's mesh and reads its roof back: the height of the roof's outer
  // surface over a grid inside the walls, and the faces of a mansard's dormers.
  const py = spawnSync('python3', ['-c', `
import importlib.util, json, math
spec = importlib.util.spec_from_file_location('cce', 'generators/city_context_emit.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
class Slots(dict):
    def __missing__(self, k):
        v = (len(self) % 8, len(self) // 8); self[k] = v; return v
kit = json.load(open('data/context/1871/kit.json'))
out = {}
for t in kit['templates']:
    slots = Slots(); mesh = m.build_mesh(t, slots)
    name = {v: k for k, v in slots.items()}
    w, d, h, rise = t['width_m'], t['depth_m'], t['eave_m'], t['rise_m']
    roof_tile = 'shingle' if t['material'] in ('timber', 'weathered') else 'slate'
    tris, dorm = [], []
    for i in range(0, len(mesh.idx), 3):
        a, b, c = (mesh.p[j] for j in mesh.idx[i:i + 3])
        u, v = mesh.uv[mesh.idx[i]]
        tile = name.get((int(u * 8), int(v * 8)))
        ys = (a[1], b[1], c[1])
        if tile == roof_tile or (tile == 'dark' and t['roof'] == 'mansard' and max(abs(y - h - rise) for y in ys) < 1e-6):
            tris.append((a, b, c))
        if tile == t['material'] + '_window' and min(ys) > h + 1e-6:
            n = mesh.n[mesh.idx[i]]
            if n[2] < -0.99:
                dorm.append([min(a[0], b[0], c[0]), max(a[0], b[0], c[0]), min(ys), max(ys), a[2]])
    def under(x, z, a, b, c):
        d0 = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d0) < 1e-12: return None
        l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d0
        l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d0
        l3 = 1 - l1 - l2
        if min(l1, l2, l3) < -1e-9: return None
        return l1 * a[1] + l2 * b[1] + l3 * c[1]
    keep = lambda x, z: not any(dm[0] - .1 <= x <= dm[1] + .1 and z <= -d / 2 + 1.0 for dm in dorm) \
        and not (abs(x - w * .29) < 1.0 and abs(z - d * .19) < 1.0)
    grid = []
    for i in range(9):
        for j in range(11):
            x, z = -w / 2 + .05 + (w - .1) * i / 8, -d / 2 + .05 + (d - .1) * j / 10
            if not keep(x, z): continue
            hs = [y for y in (under(x, z, *tr) for tr in tris) if y is not None]
            grid.append([x, z, (max(hs) - h) if hs else None])
    dedup = sorted({tuple(round(v, 4) for v in f) for f in dorm})
    out[t['id']] = {'grid': grid, 'dormers': dedup}
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  for (const tp of kit.templates) {
    const f = roofHeight(tp, {});
    for (const [x, z, y] of want[tp.id].grid) {
      if (tp.roof === 'flat') { assert.equal(f, null, `${tp.id}: a flat roof has no room under it`); break; }
      assert.ok(y !== null, `${tp.id}: the drawn roof covers (${x.toFixed(2)}, ${z.toFixed(2)})`);
      assert.ok(Math.abs(f(x, z) - y) < 0.01, `${tp.id}: roof at (${x.toFixed(2)}, ${z.toFixed(2)}) is drawn ${y.toFixed(3)} m above the eave, ported ${f(x, z).toFixed(3)}`);
    }
    const ours = dormers(tp).map((dm) => [dm.x[0], dm.x[1], dm.y[0], dm.y[1], dm.z[0]].map((v) => Math.round(v * 1e4) / 1e4));
    assert.deepEqual(ours, want[tp.id].dormers, `${tp.id}: dormer front faces`);
  }
});

test('the 1871 anachronism list is well formed and every source resolves', () => {
  const list = read('interiors/anachronisms/1871.json');
  assert.deepEqual(checkList(list), []);
  for (const it of list.items) for (const s of it.sources) assert.ok(sourceIds.has(s), `${it.id}: ${s} does not resolve`);
});

test('the anachronism gate passes the sample and refuses a telephone or an electric lamp in 1871', () => {
  const list = read('interiors/anachronisms/1871.json');
  assert.deepEqual(anachronisms(sample(), list), []);
  const p = sample();
  p.slots.push({ id: 'phone', room: 'g_counting', group: 'wall', at: [4.4, 5], tags: ['telephone'] });
  p.lamps.push({ id: 'bulb', room: 'g_sales', kind: 'pendant', at: [0, 3.9, -3], tags: ['incandescent'] });
  const found = anachronisms(p, list);
  assert.equal(found.length, 2);
  assert.match(found.join('\n'), /telephone, not before 1876/);
  assert.match(found.join('\n'), /incandescent_light, not before 1879/);
});
