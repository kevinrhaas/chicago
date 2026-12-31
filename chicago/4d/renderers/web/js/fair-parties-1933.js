// SPDX-License-Identifier: GPL-3.0-or-later
import { VISITOR_SHARE, bow, chance } from './fair-parties.js';

// The circuit runs counterclockwise. Bend only to its inside, easing
// back to the surveyed centreline before a hairpin. The drive, court and
// bridge decks have fixed edges. Keep the ends and every short leg intact.
function course(path, turn, sway, inside) {
  const out = [path[0]];
  for (let j = 1; j < path.length; j++) {
    const a = path[j-1], b = path[j];
    const l = Math.hypot(b[0]-a[0], b[1]-a[1]);
    if (l < 7) { out.push(b); continue; }
    const k = Math.min(1, l / 15);
    out.push(...bow(a,b,turn*k,sway*k,inside*k).slice(1));
  }
  return out;
}

// The promenade survey checks the two walking lines, not necessarily
// the strip between. These runs cross a paving edge if bent inward
// (quarter-metre samples in test_fair_strollers_1933). Stagger there.
// Match the surveyed start in centimetres. Regenerating the Saturday
// walks can shift circuit numbers even in an unrelated district.
const holdLine = new Set([
  '2031.39,-3475.08', // Hall of Religion and Firestone
  '2076.34,-3078.57', // Hall of Science court
  '2053.85,-3002.69', // Court of Honor
  '2060.12,-3033.11', // Court of Honor
  '2512.78,-5414.92', // General Motors and Chrysler forecourts
  '2150.14,-4029.91', // Midway and the amusement court
  '1765.13,-2219.32', // Roosevelt Road to the Field Museum
]);

// A random start and unequal intervals *between parties*. A short loop
// may carry one person. On a longer one allow abreast pairs and trailing
// thirds. Keep a common circuit speed to avoid catching the next party.
function promenade(rows, out) {
  const path = rows[0].path, key = rows[0].id;
  // Narrow village walks have only a metre between opposing files.
  const narrow = key.startsWith('circuit_') ? holdLine.has(path[0].map(v => v.toFixed(2)).join(','))
    : key.startsWith('place_') && Math.hypot(path[1][0]-path[7][0],path[1][1]-path[7][1]) < 1.7;
  const count = Math.max(1, Math.floor(rows.length * VISITOR_SHARE + chance(key)));
  const groups = [];
  let sum = 0;
  for (let i = 0; i < count;) {
    const id = rows[i].id, r = chance('size'+id);
    const size = Math.min(count-i, r < .16 ? 1 : r < .78 ? 2 : 3);
    const weight = .52 + chance('gap'+id);
    groups.push({i,id,size,weight});
    sum += weight;
    i += size;
  }
  let length = 0;
  for (let i = 1; i < path.length; i++)
    length += Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
  let along = 0;
  for (const {i,id,size,weight} of groups) {
    const span = length * weight / sum;
    // Leave room behind the leader even at the seam of the first lap.
    const start = along + span * (.38 + .49 * chance('start'+id));
    const turn = .08 + .07*chance('bow'+id), sway = .14*chance('sway'+id)-.07;
    const gap = .82 + .25*chance('lag'+id);
    for (let j = 0; j < size; j++) {
      const r = rows[i+j], behind = j*gap;
      const lane = narrow ? path : course(path,turn,sway,j===1 ? .42 : 0);
      out.push({...r, path:lane, phase:(start-behind)/length,
        ...(size>1 ? {walkingParty:{id, order:j, behind}} : {})});
    }
    along += span;
  }
}

// Run before assigning clothes, indexing routes or allocating live actors.
// Preserve the surveyed outings with children, actual ticket lines, scouts,
// demonstrations and workers. Sample a standing party as a unit.
export function fairOutings1933(records) {
  const out = [], loops = new Map();
  for (const r of records) {
    if (r.role !== 'visitor') { out.push(r); continue; }
    if (r.circuit && /^(circuit|drive|place|bridge)_1933_/.test(r.id)) {
      let group = loops.get(r.path);
      if (!group) loops.set(r.path, group = []);
      group.push(r);
    } else if (/^(knot|stand|watch|place|bridge)_1933_/.test(r.id)) {
      const key = r.knot != null ? 'knot'+r.knot : r.party ?? r.id;
      if (chance(String(key)) < VISITOR_SHARE) out.push(r);
    } else if (r.id.startsWith('stroll_1933_') && r.companion) {
      out.push({...r, walkingParty:{id:r.id.slice(0,-1), order:Number(r.id.at(-1)), behind:0}});
    } else out.push(r);
  }
  for (const group of loops.values()) promenade(group, out);
  return out;
}
