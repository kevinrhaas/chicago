// Index the same reconstructed room placements the walk prepares. The
// building's world transform is immaterial to the room-local furniture list.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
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
  const { plan, furniture: { models, instances } } = entry;
  const rooms = plan.rooms.map(({ kind, level, polygon, grade }) => ({
    kind, level, polygon, grade, pieces: {},
  }));
  instances.model.forEach((m, i) => {
    const counts = rooms[instances.room[i]]?.pieces;
    if (!counts) return;
    const id = models[m];
    counts[id] = (counts[id] ?? 0) + 1;
  });
  index[plan.building] = { name: plan.label, year: plan.year, rooms };
  console.log(plan.building, rooms.length);
}
const early = read('interiors/library/rooms-1871.json');
for (const { id, plan } of read('interiors/landmarks/1871.json').landmarks) {
  const authored = read('interiors/landmarks/' + plan);
  collect(prepareEntry({ building: { id }, template: null, library: early, kits, authored }));
}
for (const shell of read('interiors/shells/1904.json').houses) {
  const building = houseRecord(shell, identity);
  const mansion = { shell, people: censusOf(inside, roster, shell.id) };
  collect(prepareEntry({ building, template: null, library, kits, mansion }));
}
fs.writeFileSync(new URL('../renderers/web/architecture/rooms.json.gz', import.meta.url), gzipSync(JSON.stringify(index) + '\n', { level: 9 }));
