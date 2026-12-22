// Architecture-only furniture studies. The walk's occupants, entrances and
// room assignments stay in their own years. Coordinates are metres, Y up.
import fs from 'node:fs';
import { sharedArea } from '../interiors/lib/geometry.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL('../data/' + path, import.meta.url)));
const round = x => Math.round(x * 1000) / 1000;

// Each row describes one grouping, with the piece's front facing +Z at 0.
// A clock rests on a table. All other items stand on the floor.
const parlor = [['settee', 0, -1], ['center_table', 0, 0.35], ['easy_chair', -1.5, 0.4, 90],
  ['footstool', -0.85, 1.15], ['shelf_clock', 0, 0.35, 0, 'center_table']];
const lounge = [['sofa', 0, -1], ['center_table', 0, 0.3], ['easy_chair', -1.45, 0.35, 90], ['cabinet', 1.45, 0.3, -90]];
const office = [['office_desk', 0, -0.4], ['office_chair', 0, 0.65, 180], ['bookcase', -1.4, -0.2, 90]];
const exhibit = [['show_case', -1.4, -1], ['show_case', 1.4, -1], ['bench', 0, 1, 180]];
const desk = [['desk', 0, -0.5], ['chair', 0, 0.35, 180], ['bookcase', -1.1, -0.35, 90]];
const dining = [['dining_table', 0, 0], ['dining_chair', -0.5, -0.94], ['dining_chair', 0.5, -0.94],
  ['dining_chair', -0.5, 0.94, 180], ['dining_chair', 0.5, 0.94, 180], ['sideboard', -1.6, 0, 90]];
const kitchen = [['kitchen_table', 0, 0.45], ['ice_box', -1.1, -1], ['cook_stove', 0, -1], ['chair', 0.8, 0.45, -90]];
const collections = {
  1893: {
    parlor, library: office, concession_office: office, exhibition_gallery: exhibit, rotunda: exhibit,
    reception_hall: [['chair', -0.65, 0], ['chair', 0.65, 0]],
    reading_room: [['bookcase', 0, -1], ['easy_chair', -0.95, 0.5, 90], ['table', 0, 0.5]],
    bedroom: [['bedstead', -0.65, -0.25], ['table', 0.9, -1], ['dresser', 1.45, 0.35, -90], ['wardrobe', 0, 1.8, 180]],
    sitting_room: [['rocking_chair', -0.85, 0], ['sewing_table', 0.65, 0], ['parlor_stove', 0, -1.2]],
    dining_room: [['sideboard', 0, -0.6], ['chair', -1.1, -0.55], ['chair', 1.1, -0.55]],
    confectionery: [['show_case', 0, -0.8], ['show_case', -1.55, 0.35, 90], ['chair', 1.2, -0.6]],
    waiting_room: [['bench', -1, 0, 90], ['bench', 1, 0, -90]],
  },
  1933: {
    living_room: lounge, club_lounge: lounge, recreation_room: lounge, sunroom: [['easy_chair', -1, 0, 90], ['center_table', 0, 0], ['chair', 1, 0, -90]],
    dining_room: dining, kitchen, study: desk, library: desk, newsroom: office, club_office: office,
    bedroom: [['bedstead', -0.7, -0.25], ['dresser', 0.95, -0.8], ['wardrobe', 1.1, 0.85, -90]],
    sitting_room: [['easy_chair', -0.7, 0, 90], ['cabinet', 0.8, 0, -90]],
    reception_hall: [['chair', -0.55, 0], ['chair', 0.55, 0]],
    waiting_room: [['bench', 0, -0.5], ['chair', -1.6, 0.15, 90]],
    soda_fountain: [-1.5, -0.5, 0.5, 1.5].map(x => ['high_stool', x, 0, 180]),
  },
};

function bounds(poly) {
  return [0,1].map(axis => {
    const values = poly.map(p => p[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
}

// Clip a measured fair outline to the requested bays. The divisions, use of
// each bay and furniture are conjectural. Keep the angled outer edges.
function clip(poly, axis, cut, sign) {
  const result = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const d = sign * (a[axis] - cut), e = sign * (b[axis] - cut);
    if (d >= 0) result.push(a);
    if (d * e < 0) result.push(a.map((x, j) => x + (b[j] - x) * d / (d - e)));
  });
  return result;
}
function bays(points, rows) {
  const [x, z] = points[0];
  const angle = Math.atan2(points[1][1] - z, points[1][0] - x);
  const c = Math.cos(angle), s = Math.sin(angle);
  const outline = points.map(([u,v]) => [(u-x)*c + (v-z)*s, (v-z)*c - (u-x)*s]);
  const [[l,r],[t,b]] = bounds(outline);
  return rows.flatMap((row, i) => {
    const strip = clip(clip(outline, 1, t + (b-t)*i/rows.length, 1), 1, t + (b-t)*(i+1)/rows.length, -1);
    return row.map((kind, j) => {
      const bay = clip(clip(strip, 0, l + (r-l)*j/row.length, 1), 0, l + (r-l)*(j+1)/row.length, -1);
      return { kind, polygon: bay.map(p => p.map(round)) };
    });
  });
}

// Fit a whole arrangement in the room when possible. Drop optional pieces
// in reverse priority before sacrificing clearance. Never shrink the models.
function furnish(room, layouts, models) {
  const recipe = layouts[room.kind];
  if (!recipe) return null;
  const [[l,r],[t,b]] = bounds(room.polygon);
  const layout = recipe.map(([key,x,z,turn=0,on]) => {
    const {id,size} = models.get(key);
    const [w,,d] = size;
    return { id, x, z, turn, on, w: turn % 180 ? d : w, d: turn % 180 ? w : d };
  });
  while (layout.length) {
    const [[x0,x1],[z0,z1]] = bounds(layout.flatMap(({x,z,w,d}) => [[x-w/2,z-d/2],[x+w/2,z+d/2]]));
    for (const rotate of [false,true]) {
      const w = (rotate ? z1-z0 : x1-x0)/2 + 0.08, d = (rotate ? x1-x0 : z1-z0)/2 + 0.08;
      if (w*2 > r-l || d*2 > b-t) continue;
      for (const u of [0.5,0.25,0.75,0.05,0.95]) for (const v of [0.5,0.25,0.75,0.05,0.95]) {
        const cx = l+w+(r-l-w*2)*u, cz = t+d+(b-t-d*2)*v;
        const box = [[cx-w,cz-d],[cx+w,cz-d],[cx+w,cz+d],[cx-w,cz+d]];
        if (sharedArea(room.polygon, box) < 4*w*d - 1e-6) continue;
        const pieces = {};
        const positions = layout.map(({id,x,z,turn,on}) => {
          pieces[id] = (pieces[id] ?? 0) + 1;
          x -= (x0+x1)/2;
          z -= (z0+z1)/2;
          const position = [id, round(cx+(rotate ? z : x)), round(cz+(rotate ? -x : z)), turn+(rotate ? 90 : 0)];
          if (on) position.push(models.get(on).id);
          return position;
        });
        return { ...room, grade: 'reconstructed', pieces, positions };
      }
    }
    layout.pop();
  }
  return null;
}

const living = [['living_room'], ['dining_room','kitchen']];
const upper = [['bedroom','study'], ['bedroom','sitting_room']];
// One entry per floor, starting at the first furnished level. These are
// selected rooms, not circulation plans. The glass sunroom has its own trace.
const venues = [
  [1893,'north','womans_building', [['exhibition_gallery'],['rotunda'],['exhibition_gallery']]],
  [1893,'north','state_new_jersey', [['parlor','reading_room'],['reception_hall','sitting_room']]],
  [1893,'north','rolling_chair_office', [['concession_office','waiting_room']]],
  [1893,'honor','lowney_pavilion', [['confectionery']]],
  [1893,'honor','leather_exhibit', [['exhibition_gallery','exhibition_gallery','exhibition_gallery']]],
  [1933,'south','house_of_tomorrow', [['living_room','dining_room'],['bedroom','kitchen']], [['sunroom']]],
  [1933,'south','florida_tropical_house', [['living_room','dining_room'],['bedroom','kitchen']]],
  [1933,'lagoon','armco_ferro_house', living, upper],
  [1933,'lagoon','general_houses', [['living_room','kitchen'],['bedroom','study','dining_room']]],
  [1933,'lagoon','design_for_living', [['living_room','kitchen'],['dining_room']], upper],
  [1933,'lagoon','stransteel_house', living, [['recreation_room','bedroom']]],
  [1933,'lagoon','common_brick_house', living, [['bedroom','study']], [['bedroom','sitting_room']]],
  [1933,'lagoon','walgreen_luncheonette', [['soda_fountain'],['waiting_room']]],
  [1933,'lagoon','press_publishers_club', [['club_lounge','newsroom'],['waiting_room','club_office']]],
];

export function periodStudies(plans, kit) {
  const studies = {};
  const byYear = new Map();
  for (const year of [1893,1933]) {
    const models = new Map();
    for (const [id, {glb}] of Object.entries(kit.models)) {
      if (!glb?.file.startsWith(year + '/')) continue;
      const key = glb.file.split('/')[1].replace(/_(met|d)\d+\.glb$/, '');
      if (models.has(key)) throw new Error('Ambiguous study model ' + key);
      models.set(key, { id, size: glb.size });
    }
    byYear.set(year, models);
  }
  function add(id, year, name, record, note, rooms, exterior) {
    const models = byYear.get(year);
    const furnished = rooms.map(room => furnish(room, collections[year], models)).filter(Boolean);
    const key = id + '_' + year;
    if (!furnished.length || plans[key] || studies[key]) throw new Error('Invalid study ' + key);
    studies[key] = { year, name, record, note, exterior, rooms: furnished };
  }
  for (const [year, district, id, ...levels] of venues) {
    const record = `traces/fairgrounds/${year}/${district}.json`;
    const site = read(record).buildings.find(b => b.id === id);
    const rooms = levels.flatMap((rows, i) => {
      const tomorrow = id === 'house_of_tomorrow';
      const part = site.parts[tomorrow ? i : 0];
      return bays(part.pts, rows).map(room => ({ ...room, level: i + (tomorrow ? 2 : 1) }));
    });
    add(id, year, site.label, record, site.note, rooms);
  }

  // Use the 1904 room polygons only. Never carry furniture, names of
  // occupants or room grades across years. Keep only furnished rooms.
  function prairie(id, year, record, note, title, uses = {}) {
    const side = read(`sidecars/${year === 1893 && !title ? '1893_downtown' : '1904'}/${id}.json`);
    const rooms = plans[id].rooms.map(({ polygon, level, kind }) => ({
      polygon, level, kind: Object.hasOwn(uses, kind) ? uses[kind] : kind,
    }));
    add(id, year, title || side.called || side.name, record, note, rooms, id);
  }
  const frontage = 'traces/fairgrounds/1893/prairie-models.json';
  for (const {id,note,address} of read(frontage).models) {
    // Match the 1893 map's address labels. A 1904 title can name a later
    // occupant or restoration, so keep that title only as a search alias.
    const name = /^\d+$/.test(address) ? address + ' Prairie Avenue' : address;
    if (plans[id]?.year === 1904) prairie(id, 1893, frontage, note, name);
  }
  for (const id of read('scenes/1893_downtown.json').structure_ids) {
    if (plans[id]?.year === 1904) prairie(id, 1893, `sidecars/1893_downtown/${id}.json`, 'The downtown scene places this house on Prairie Avenue in July 1893.');
  }
  const history = 'traces/structure_history/1933.json';
  const evidence = read(history).evidence;
  const uses = {
    kimball_house_1801_prairie: ['Architects Club of Chicago · 1801 Prairie Avenue', { parlor:'club_lounge', library:'club_office', bedroom:null, kitchen:null }],
    edson_keith_house_1906_prairie: ['Esther Club · 1906 Prairie Avenue', { parlor:'living_room' }],
    rees_house_2110_prairie: ['Rees House · Furnished rooms at 2110 Prairie Avenue', { parlor:'sitting_room' }],
    high_house_2021_prairie: [], otis_house_2033_prairie: [],
  };
  for (const [id,[title, changes]] of Object.entries(uses)) {
    if (evidence[id].status !== 'direct') throw new Error('Review 1933 use of ' + id);
    prairie(id, 1933, history, evidence[id].note, title, { parlor:'living_room', ...changes });
  }
  return studies;
}
