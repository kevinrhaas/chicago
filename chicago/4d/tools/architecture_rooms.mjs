// Index the same reconstructed room placements the walk prepares. The
// building's world transform is immaterial to the room-local furniture list.
import fs from 'node:fs';
import { periodStudies } from './architecture_studies.mjs';
import { gzipSync } from 'node:zlib';
import { generateEarlyPlan } from '../interiors/lib/early.mjs';
import { bakeWalk } from '../interiors/lib/walk.mjs';
import { furnishPlan } from '../interiors/lib/furnish.mjs';
import { dressPlan } from '../interiors/lib/dress.mjs';
import { instancesOf } from '../interiors/lib/models.mjs';
import { prepareEntry } from '../interiors/lib/door.mjs';
import { houseRecord, censusOf } from '../interiors/lib/prairie-1904.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL('../' + path, import.meta.url)));
const library = read('interiors/library/rooms-1904.json');
const inside = read('data/humans/inside_1904.json');
const roster = read('data/humans/prairie_1904.json');
const kits = {
  period: read('interiors/furniture/period-kit.json'),
  dressing: read('interiors/furniture/dressing-kit.json'),
  models: read('interiors/furniture/models.json'),
};
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// Run node tools/architecture_rooms.mjs after changes to the interior plans or
// furnishing rules. Avoid preparing every building during each site publish.
const index = {};
function collect(entry) {
  if (!entry.ok) throw new Error(entry.building + ': ' + entry.errors.join(', '));
  collectPlan(entry.plan, entry.furniture);
}
function collectPlan(plan, { models, instances }) {
  const rooms = plan.rooms.map(({ kind, level, polygon, grade }) => ({
    kind, level, polygon, grade, pieces: {},
  }));
  instances.model.forEach((m, i) => {
    const counts = rooms[instances.room[i]]?.pieces;
    if (!counts) return;
    const id = models[m];
    counts[id] = (counts[id] ?? 0) + 1;
  });
  if (index[plan.building]) throw new Error('Duplicate plan ' + plan.building);
  index[plan.building] = { name: plan.label, year: plan.year, rooms };
  console.log(plan.building, rooms.length);
}
// Early exteriors use the town planner, not the walk's 1871 template generator.
// Keep only the room shapes and placements. No walk meshes are published here.
for (const year of [1812, 1835]) {
  const library = read(`interiors/library/rooms-${year}.json`);
  for (const building of read(`interiors/exteriors/${year}.json`).buildings) {
    const result = generateEarlyPlan(building, library);
    if (!result.ok && result.drawn) {
      console.log('Omitted', building.id, result.drawn);
      continue;
    }
    if (!result.ok) throw new Error(building.id + ': ' + result.errors.join(', '));
    const side = read(`data/sidecars/${year}/${building.id}.json`);
    // The open livestock pen has no published building model.
    if (!side.asset) continue;
    const { plan } = result;
    const bake = bakeWalk(plan);
    const furnished = furnishPlan(plan, { library, kit: kits.period, bake });
    const dressed = dressPlan(furnished.plan, { library, kit: kits.dressing, bake });
    collectPlan({ ...plan, label: side.name }, instancesOf(dressed.plan, kits.models));
  }
}
const landmarks = read('interiors/library/rooms-1871.json');
for (const { id, plan } of read('interiors/landmarks/1871.json').landmarks) {
  const authored = read('interiors/landmarks/' + plan);
  collect(prepareEntry({ building: { id }, template: null, library: landmarks, kits, authored }));
}
for (const shell of read('interiors/shells/1904.json').houses) {
  const building = houseRecord(shell, identity);
  const mansion = { shell, people: censusOf(inside, roster, shell.id) };
  collect(prepareEntry({ building, template: null, library, kits, mansion }));
}
// The fair-year studies are library exhibits, separate from walkable rooms.
Object.assign(index, periodStudies(index, kits.models));
fs.writeFileSync(new URL('../renderers/web/architecture/rooms.json.gz', import.meta.url), gzipSync(JSON.stringify(index) + '\n', { level: 9 }));
