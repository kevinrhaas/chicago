// T-4055 and T-4057: the interior plan contract and the anachronism gate.
// node --test tools/test_interiors_plan.mjs   (from chicago/4d)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { exteriorOpenings, storeyBands, bayKind } from '../interiors/lib/exterior.mjs';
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
