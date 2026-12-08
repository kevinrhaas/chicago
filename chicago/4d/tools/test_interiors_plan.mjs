// T-4055 and T-4057: the interior plan contract and the anachronism gate.
// node --test tools/test_interiors_plan.mjs   (from chicago/4d)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { exteriorOpenings, storeyBands, bayKind, roofHeight, dormers, gableWindows, idShare, levels as storeyLevels, landing, formOf } from '../interiors/lib/exterior.mjs';
import { checkList, anachronisms } from '../interiors/lib/anachronism.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const kit = read('data/context/1871/kit.json');
const template = (id) => kit.templates.find((t) => t.id === id);
// T-4102: every template and its size variants, each drawn as its own mesh
const FORMS = kit.templates.flatMap((t) => [t, ...(t.variants ?? [])]);
const formKey = (t) => t.id + (t.variant ? `.${t.variant}` : '');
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
for t in [f for t0 in kit['templates'] for f in [t0] + t0.get('variants', [])]:
    rows = []
    for side, cols in ((0, t['front_bays']), (1, t['front_bays']), (2, t['side_bays']), (3, t['side_bays'])):
        for floor in range(t['storeys']):
            rows.append([m.bay_kind(t, side, floor, bay, cols) for bay in range(cols)])
    out[m.form_key(t)] = {'bands': m.storey_bands(t), 'levels': m.storey_levels(t), 'kinds': rows}
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8' });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  for (const tp of FORMS) {
    const id = formKey(tp);
    const rows = [];
    for (const [side, cols] of [[0, tp.front_bays], [1, tp.front_bays], [2, tp.side_bays], [3, tp.side_bays]]) {
      for (let floor = 0; floor < tp.storeys; floor++) rows.push([...Array(cols).keys()].map((bay) => bayKind(tp, side, floor, bay, cols)));
    }
    assert.deepEqual(storeyBands(tp), want[id].bands, `${id}: storey bands`);
    const lv = storeyLevels(tp, tp.eave_m);
    want[id].levels.forEach((y, i) => assert.ok(Math.abs(lv[i] - y) < 1e-9, `${id}: floor ${i} at ${lv[i]}, drawn at ${y}`));
    assert.deepEqual(rows, want[id].kinds, `${id}: bay kinds`);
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
for t in [f for t0 in kit['templates'] for f in [t0] + t0.get('variants', [])]:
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
    out[m.form_key(t)] = {'grid': grid, 'dormers': dedup}
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  for (const tp of FORMS) {
    const id = formKey(tp);
    const f = roofHeight(tp, {});
    for (const [x, z, y] of want[id].grid) {
      if (tp.roof === 'flat') { assert.equal(f, null, `${id}: a flat roof has no room under it`); break; }
      assert.ok(y !== null, `${id}: the drawn roof covers (${x.toFixed(2)}, ${z.toFixed(2)})`);
      assert.ok(Math.abs(f(x, z) - y) < 0.01, `${id}: roof at (${x.toFixed(2)}, ${z.toFixed(2)}) is drawn ${y.toFixed(3)} m above the eave, ported ${f(x, z).toFixed(3)}`);
    }
    // a mansard's dormers and a cottage's gable window (T-4102)
    const ours = [...dormers(tp), ...gableWindows(tp)].map((dm) => [dm.x[0], dm.x[1], dm.y[0], dm.y[1], dm.z[0]].map((v) => Math.round(v * 1e4) / 1e4)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.deepEqual(ours, want[id].dormers, `${id}: roof window front faces`);
  }
});

test('every walked door is drawn to the head the plan answers, and a house\'s front door opens off its landing (T-4102)', (t) => {
  // Builds each form's mesh, records every face the generator draws with a door or loading
  // cell on the ground storey, and reads the head of the leaf it shows from how far down the
  // cell the face starts (DOOR_CELL). The stoop's or porch's top is read from entrance().
  const py = spawnSync('python3', ['-c', `
import importlib.util, json
spec = importlib.util.spec_from_file_location('cce', 'generators/city_context_emit.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
class Slots(dict):
    def __missing__(self, k):
        v = (len(self) % 8, len(self) // 8); self[k] = v; return v
faces = []
face = m.Mesh.face
def spy(self, points, tile, centre=None, inward=False, crop=0.0):
    faces.append((tile, [list(p) for p in points], crop))
    return face(self, points, tile, centre, inward, crop)
m.Mesh.face = spy
kit = json.load(open('data/context/1871/kit.json'))
out = {}
for t in [f for t0 in kit['templates'] for f in [t0] + t0.get('variants', [])]:
    faces.clear(); m.build_mesh(t, Slots())
    lv = m.storey_levels(t)
    doors = []
    for tile, pts, crop in faces:
        kind = tile.split('_', 1)[1] if tile.startswith(t['material'] + '_') else None
        ys = [p[1] for p in pts]
        if kind in m.DOOR_CELL and abs(min(ys) - lv[0]) < 1e-9 and abs(max(ys) - lv[1]) < 1e-9:
            c = m.DOOR_CELL[kind]
            doors.append([kind, round(min(m.DOOR_HEAD_M[kind], (lv[1] - lv[0]) * (1 - c['leaf_top']) / (1 - crop)), 6)])
    faces.clear(); m.entrance(m.Mesh(Slots()), t, t['width_m'], t['depth_m'], t['eave_m'], t['material'])
    # the landing: the highest level face against the front wall under 2 m (K07's floors are
    # 0.8-1.8 m up; a porch's roof stands 2.5 m over its deck)
    d = t['depth_m']
    top = max((pts[0][1] for _, pts, _ in faces if len({round(p[1], 9) for p in pts}) == 1 and pts[0][1] < 2
               and abs(max(p[2] for p in pts) + d / 2) < 1e-9), default=None)
    out[m.form_key(t)] = {'doors': sorted(doors), 'stoop': top, 'shop': bool(t.get('shop'))}
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  for (const tp of FORMS) {
    const id = formKey(tp);
    if (want[id].shop) continue;   // a shop's door stands in its recessed entry, drawn to the storefront's head
    const ours = exteriorOpenings(tp, {}).openings
      .filter((o) => o.floor === 0 && (o.kind === 'door' || o.kind === 'loading'))
      .map((o) => [o.kind, Math.round(o.head_m * 1e6) / 1e6]).sort();
    assert.equal(ours.length, want[id].doors.length, `${id}: walked doors drawn`);
    ours.forEach(([k, h], i) => {
      assert.equal(k, want[id].doors[i][0]);
      assert.ok(Math.abs(h - want[id].doors[i][1]) < 0.002, `${id}: a ${k} drawn to ${want[id].doors[i][1]} m, ported ${h} m`);
    });
    const lv = storeyLevels(tp, tp.eave_m);
    if (landing(tp)) assert.ok(Math.abs(want[id].stoop - lv[0]) < 1e-9, `${id}: the stoop lands at ${want[id].stoop} m, the floor is at ${lv[0]} m`);
    else assert.equal(lv[0], 0, `${id}: stands at grade`);
  }
});

test('a building is drawn with the first size variant whose bounds it is under (T-4102)', () => {
  const rows = template('brick_rowhouse');
  assert.equal(formOf(rows, { width_m: 6, eave_m: 7.2 }).variant, 'two');
  assert.equal(formOf(rows, { width_m: 6, eave_m: 12.4 }), rows);
  assert.equal(formOf(template('stable'), { width_m: 5, eave_m: 3.2 }).variant, 'low');
  assert.equal(formOf(template('timber_cottage'), { width_m: 5, eave_m: 3.2 }).id, 'timber_cottage');
  // the renderer chooses the same way (city-context.js formOf)
  const js = fs.readFileSync(path.join(ROOT, 'renderers/web/js/city-context.js'), 'utf8');
  assert.match(js, /T-4102: the size variant/);
  assert.match(js, /share_by_id:idShare\(rowId\)/);
});

test('a variant drawn on a share of a kit is chosen by the building\'s id, the same way everywhere (T-4102)', (t) => {
  const kitT = template('timber_cottage');
  const share = kitT.variants.find((v) => v.variant === 'half').when.share_by_id;
  const ids = ['context1871_core_0000_000_s_02', 'a', 'context1871_west_0123_004_n_11', 'x'.repeat(40)];
  for (const id of ids) {
    assert.equal(formOf(kitT, { id, width_m: 6, eave_m: 3.3 }).variant === 'half', idShare(id) < share);
    assert.equal(idShare(id), idShare(id));
  }
  assert.equal(formOf(kitT, { width_m: 6, eave_m: 3.3 }), kitT, 'a building with no id is in no share');
  // the renderer's copy, the street furniture's and the street view's give the same answer
  const js = fs.readFileSync(path.join(ROOT, 'renderers/web/js/city-context.js'), 'utf8');
  const body = js.slice(js.indexOf('function idShare('), js.indexOf('\n}\n', js.indexOf('function idShare(')) + 2);
  const rendered = new Function(`${body}; return idShare;`)();
  for (const id of ids) assert.equal(rendered(id), idShare(id), id);
  const py = spawnSync('python3', ['-c', `
import importlib.util, json, sys
out = []
for path in ('tools/lay_1871_street_furniture.py', 'tools/kit_street_view.py'):
    spec = importlib.util.spec_from_file_location('m', path)
    src = open(path).read()
    ns = {}
    start = src.index('def id_share(')
    exec(src[start:src.index('\\n\\n\\n', start)], ns)
    out.append([ns['id_share'](i) for i in json.loads(sys.argv[1])])
print(json.dumps(out))
`, JSON.stringify(ids)], { cwd: ROOT, encoding: 'utf8' });
  if (py.status !== 0) { t.skip(`python: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  for (const got of JSON.parse(py.stdout)) assert.deepEqual(got, ids.map(idShare));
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
