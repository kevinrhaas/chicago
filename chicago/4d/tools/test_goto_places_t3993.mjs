#!/usr/bin/env node
// T-3993: Go to's places drawn by layers. Kevin, 2026-12-04: "I want to make sure that we have
// all of the notable stops in the go to list, like the [tunnel] entrances, and other general
// ones like the docks north of the River, the train station, etc". Reads the generated
// data/goto files, the real destinations inventory, the menu glyphs and travel.js.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDestinations } from '../renderers/web/js/destinations.js';
import { offeredKinds } from '../renderers/web/js/welcome.js';
import { iconSvg } from '../renderers/web/js/menu-icons.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));

// ---- what Kevin named is in 1871's file, and every row is well formed ----------------------
const places = json('data/goto/1871.json');
const ids = new Set(places.places.map((p) => p.id));
for (const id of ['washington_street_tunnel_1871:east_entrance', 'washington_street_tunnel_1871:west_entrance',
  'lasalle_street_tunnel_1871:south_entrance', 'lasalle_street_tunnel_1871:north_entrance',
  'washington_street_tunnel_1871:foot_passage_from', 'washington_street_tunnel_1871:foot_passage_to',
  'lake_tunnel_1871:shore_shaft', 'docks:main_stem_left',
  'landmark:union_depot_west_side_1871', 'landmark:panhandle_kinzie_depot_1871',
  'bridge:clark_street_bridge', 'park:lincoln_park', 'park:lake_park_1871', 'landmark:north_pier_1871']) {
  assert(ids.has(id), `1871 Go to lists ${id}`);
}
assert.equal(places.places.find((p) => p.id === 'docks:main_stem_left').label, 'Docks north of the river', 'the docks named as Kevin named them');
const eye = iconSvg('view');
for (const p of places.places) {
  assert(p.label && p.sub && Number.isFinite(p.e) && Number.isFinite(p.n) && Number.isFinite(p.yaw_deg), `${p.id}: label, line, stand and facing`);
  assert(iconSvg(p.glyph) && (p.glyph === 'view' || iconSvg(p.glyph) !== eye), `${p.id}: a glyph the menu draws (${p.glyph})`);
}
// The structures already listed are not listed twice: the Great Central and Wells Street depots
// are structure records in 1871.
assert(!ids.has('landmark:great_central_depot_1871'), 'a landmark that is a structure record is not a second row');
// 1812 and 1835 draw their notable places as structure records, so their files are empty.
for (const y of ['1812', '1835']) assert.equal(json(`data/goto/${y}.json`).places.length, 0, `${y} needs no layer places`);
assert(json('data/goto/1904.json').places.some((p) => /Sinai/.test(p.label)), '1904 lists Sinai Temple, the one layer landmark in its ground');

// ---- in Go to: under Places and in All, found by a word, gone to at its own stand ----------
const terrain = { surfaceHeight: () => 3, isWater: () => false };
const blocked = new Set();
const router = { blockedAt: (e, n) => blocked.has(`${Math.round(e)},${Math.round(n)}`), standOff: () => null };
const d = createDestinations({ terrain, router, people: null, index: { intersections: [] }, registry: new Map(), scene: { anchors: [] }, places });
assert(offeredKinds(d).some(([id]) => id === 'structure'), 'Places is offered once there are places');
const tunnels = d.search('tunnel', { kind: 'structure' });
assert(tunnels.length >= 7 && tunnels.every((r) => r.kind === 'place'), 'tunnel entrances listed under Places');
assert(d.search('docks north of the river', { kind: 'all' }).length === 1, 'the docks are found from All');
assert(d.search('depot', { kind: 'all' }).some((r) => r.id === 'landmark:union_depot_west_side_1871'), 'a station is found by "depot"');
// T-3996: the Rock Island depot is a building now (michigan_southern_rock_island_depot_1871), found
// under Buildings from the town's registry, so two layer stations remain among the places.
assert(d.search('station', { kind: 'all' }).length >= 2, 'stations are found by "station"');
const row = d.byId('place', 'lasalle_street_tunnel_1871:south_entrance');
const r = d.resolve(row);
assert(r && r.structureId === null && r.standOff.e === row.e && r.standOff.n === row.n && r.local_e === row.e, 'a place resolves to its own stand');
blocked.add(`${Math.round(row.e)},${Math.round(row.n)}`);
const nudged = d.resolve(row);
assert(nudged && Math.hypot(nudged.e - row.e, nudged.n - row.n) >= 1 && !router.blockedAt(nudged.e, nudged.n), 'a stand something now covers moves to the nearest open spot');
for (const sort of ['near', 'far', 'name', 'address', 'owner']) {
  assert.equal(d.search('', { kind: 'all', sort, visitor: { e: 0, n: 0 } }).length, places.places.length, `every place kept in the ${sort} order`);
}

// A photograph is optional at the 1933 fair. Every inspectable building
// group, landmark and bridge has a Place even before Photos is opened.
{
  const ctx = json('data/context/1933.json');
  const {visits} = json('data/traces/fairgrounds/1933/wayfinding.json');
  const sites = [ctx.fair_landmark, ctx.north_bridge, ...ctx.lagoon_bridges,
    ...ctx.fair_districts.flatMap(d => d.buildings), ...ctx.reused_structures, ...visits,
    {id: "outer_drive_1933", label: "Outer Drive (Lake Shore Drive today)"}, {id: "inner_drive_1933", label: "Inner Drive at 31st Street"},   // T-4610: the lakefront drives
    {id: "jantzens_beach_1933", label: "Jantzen\u2019s Beach"}];   // T-4636: the beach, which no building record covers
  const fair = json('data/goto/1933.json');
  let flooded = null;
  const terrain = { surfaceHeight: () => 3, isWater: (e, n) => !!flooded && Math.hypot(e - flooded.e, n - flooded.n) < 1.8 };
  const d = createDestinations({ terrain, router, people: null, index: { intersections: [] },
    registry: new Map(), scene: { id: '1933', anchors: [] }, places: fair });
  assert(offeredKinds(d).some(([id]) => id === 'structure'), '1933 offers Places without a structure registry');
  for (const kind of ['structure', 'all']) {
    assert.deepEqual(d.search('', { kind }).map(t => t.id).sort(), sites.map(s => s.id).sort(), 'all fair sites once in ' + kind);
  }
  for (const site of sites) {
    const t = d.byId('place', site.id);
    assert.equal(t.from, 'fair:' + site.id);
    assert.equal(t.label, site.label);
    assert(t.sub && iconSvg(t.glyph) && iconSvg(t.glyph) !== eye, site.id + ' has a district and icon');
    const r = d.resolve(t);
    assert(r && r.standOff.e === t.e && r.standOff.n === t.n && !r.structureId, site.id + ' uses its fair stand');
    const [e, n] = t.of;
    const yaw = Math.atan2(e - t.e, n - t.n) * 180 / Math.PI;
    assert(Math.hypot(e - t.e, n - t.n) > 1.2 && Math.abs((t.yaw_deg - yaw + 540) % 360 - 180) < 1 && Number.isFinite(t.pitch_deg),
      site.id + ' faces its site from a distance');
  }
  // Service searches must find the actual mapped sites, with a period label
  // on each result even when a modern word was typed.
  const find = query => d.search(query, {kind:'structure'}).map(p => p.id).sort();
  const toilets = ['north_entrance_comfort_rooms','foods_agriculture_toilet','carlsons_amenities',
    'midway_washrooms','planning_toilets','pageant_toilets_north','pageant_toilets_south',
    'rail_display_toilets','south_gate_services'].sort();
  for (const query of ['restroom','bathrooms','washrooms','toilet','comfort station'])
    assert.deepEqual(find(query), toilets, query);
  assert.deepEqual(find('fair bank'), ['administration_1933']);
  for (const term of ['library', 'reading room']) assert.ok(find(term).includes('enchanted_island'));
  assert.deepEqual(find('picnic'), ['picnic_grounds_1933']);
  assert.equal(find('drinking water').length, 5);
  const eating = find('eating areas');
  assert(eating.includes('picnic_grounds_1933'));
  for (const id of ['sears_roebuck','czechoslovak_pavilion','japanese_pavilion','hall_of_science_1933',
      'oriental_village_1933','midway_miniature_village','dance_ship_1933','foods_agriculture',
      'electrical_court','enchanted_island','horticultural_1933','hollywood_beach_1933']) assert(eating.includes(id),id);
  for (const [phrase,id] of [['Toy Town Tavern','enchanted_island'],['Crown Grill','hall_of_science_1933'],
      ['Schlitz Oasis','electrical_court'],['Café de la Paix','streets_paris'],['Lido parasols','time_fortune_terraces_1933']])
    assert(find(phrase).includes(id),phrase);
  assert(!eating.includes('time_fortune_terraces_1933'),'seating alone does not establish a restaurant');
  assert(find('lunch').includes('edwards_rancho'));
  assert(find('café').includes('streets_paris'));
  assert(find('restaurants').includes('blue_ribbon_restaurant'));
  for (const {id,at,kind} of visits) {
    assert.deepEqual(d.byId('place',id).of,at.map(x=>Math.round(x*100)/100),'centimetre target '+id);
    assert(ctx.fair_furnishings.some(([k,e,n]) => k === kind && e === at[0] && n === at[1]),id);
  }
  for (const house of ctx.reused_structures) {
    const address = house.label.split(' — ')[0];
    assert(d.search(address, { kind: 'structure' }).some(t => t.id === house.id), address + ' is searchable');
    const t = d.byId('place', house.id);
    const [a, b] = house.pts.slice(1, 3);
    const mid = a.map((x, i) => (x + b[i]) / 2);
    assert(Math.hypot(t.of[0] - mid[0], t.of[1] - mid[1]) < .02, house.id + ' faces the center of the frontage');
    const outward = (t.e - mid[0]) * (b[1] - a[1]) - (t.n - mid[1]) * (b[0] - a[0]);
    if (['house_2011_prairie_coach_house', 'mayer_house_2009_prairie_coach_house',
          'hanford_house_2008_calumet_coach_house'].includes(house.id)) {
      assert.equal(t.glyph, 'stable');
      assert(Math.abs(outward / Math.hypot(b[0]-a[0], b[1]-a[1]) - 4.6) < .02,
        house.id + ' must stay in its own narrow yard or service lane');
      continue;
    }
    assert(outward / Math.hypot(b[0] - a[0], b[1] - a[1]) > (t.glyph === 'stable' ? 9 : 19),
      house.id + ' looks back at the facade from the opposite verge or stable yard');
  }
  const [wilson] = d.search('Snake Show', { kind: 'structure' });
  assert.equal(wilson.id, 'midway_show_fronts');
  assert.equal(d.search('Ripley', { kind: 'structure' })[0].id, wilson.id);
  const screen = sites.find(s => s.id === wilson.id).parts[1].pts;
  const center = screen[0].map((x, i) => (x + screen[3][i]) / 2);
  assert(Math.hypot(center[0] - wilson.of[0], center[1] - wilson.of[1]) < .02,
    'the visitor faces Wilson’s poles between the two shows');
  // T-4606: the Host House's front is the portico on the Avenue of Flags (guide, p. 90), not its back on the bus lane.
  for (const [id,part,edge] of [['lindy_loop_1933',1,0],['flying_turns_entrance',0,3],['illinois_host_house',0,15]]) {
    const poly = sites.find(s => s.id === id).parts[part].pts;
    const target = d.byId('place',id).of;
    const midpoint = poly[edge].map((v,i) => (v+poly[(edge+1)%poly.length][i])/2);
    assert(Math.hypot(midpoint[0]-target[0],midpoint[1]-target[1])<.02,id+' faces the visitor entrance');
  }
  const sid = 'carters_mystery_show';
  const t = d.byId('place', sid);
  const photo = { id: 'fair-shot', kind: 'PHOTO', creator: 'Photographer', years: [1933, 1933],
    held: { t: 'thumb.jpg', f: 'print.jpg' }, spot: { frame: 'scene', u: 2234, v: -4483, bearing: 228, pitch: 10 } };
  assert.equal(d.addPhotos({ scene: '1933', names: { [sid]: t.label }, by_structure: { [sid]: [photo] } }), 1);
  assert.deepEqual(d.search('mystery', { kind: 'structure' }).map(t => t.id), [sid]);
  assert.equal(d.search('', { kind: 'all' }).length, sites.length, 'a photograph is separate from its Place');
  assert.equal(d.resolve(d.byId('photo', photo.id)).e, photo.spot.u);
  assert.equal(d.resolve(t).e, t.e);
  assert.notEqual(t.e, photo.spot.u, 'the visitor stand is independent of the fitted camera');
  flooded = t;
  const moved = d.resolve(t);
  assert(moved && !terrain.isWater(moved.e, moved.n), 'a newly wet stand moves to open dry ground');
  console.log(`test_goto_places_t3993: ${sites.length} 1933 fair sites, each listed and resolved independently of Photos`);
}

// ---- T-4118: every transit stop, under Stops ----------------------------------------------
// Kevin, 2026-12-09: "I was trying to navigate to one of the marked chicago city railway stops at
// the end of the line and could not find the line ... it would be good to have those stops for
// all lines in your go to".
{
  const transit = json('data/transport/horse_railways_1871.json');
  const stops = places.places.filter((p) => p.id.startsWith('stop:'));
  // Each line's two ends, and each of Edwards' departures, have a row (by where it stands).
  for (const sec of transit.sections.filter((x) => x.centre?.length > 1)) {
    for (const end of [sec.centre[0], sec.centre.at(-1)]) {
      assert(stops.some((p) => p.id.startsWith('stop:horse:') && Math.hypot(p.of[0] - end[0], p.of[1] - end[1]) <= 40), `${sec.id}: its end at ${end} is a stop`);
    }
  }
  for (const dep of transit.departures) assert(ids.has(`stop:horse:${dep.id}`), `Edwards' departure ${dep.id} is a stop`);
  for (const run of transit.omnibus.runs) for (const end of ['hotel', 'depot']) assert(ids.has(`stop:omnibus:${run.id}:${end}`), `${run.id}: its ${end} stand`);
  // Named with the line and the street, and said to be what it is.
  const south = places.places.find((p) => p.id === 'stop:horse:southern_limits');
  assert.equal(south.label, 'State Street line: State Street at the southern limits');
  assert.match(south.sub, /Chicago City Railway/);
  assert(stops.some((p) => /end of the line/.test(p.sub) && /^Archer Road line: /.test(p.label)), 'the Archer road line\'s far end is a stop at the end of the line');
  for (const p of stops) assert(/ line: |^Parmelee's Omnibus Line: /.test(p.label), `${p.id}: named with its line (${p.label})`);
  // Set down within a few steps of it, on the sidewalk (the tool refuses a stand in a wall).
  for (const p of stops) assert(Math.hypot(p.e - p.of[0], p.n - p.of[1]) < 25, `${p.id}: stands beside the stop`);
  // In Go to: the Stops chip, holding the stops and the railway stations, found by line or street.
  assert(offeredKinds(d).some(([id]) => id === 'stop'), 'Stops is offered in 1871');
  const listed = d.search('', { kind: 'stop' });
  assert.equal(listed.filter((r) => r.id.startsWith('stop:')).length, stops.length, 'every stop under Stops');
  assert(listed.some((r) => r.id === 'landmark:union_depot_west_side_1871'), 'and the railway stations');
  assert(d.search('cottage grove', { kind: 'stop' }).length >= 1 && d.search('chicago city railway', { kind: 'stop' }).length >= 4, 'found by street and by company');
  assert(d.search('archer', { kind: 'structure' }).some((r) => r.id.startsWith('stop:')), 'still among Places too');
}

// ---- travel goes to a place's stand, facing it, at its tilt ---------------------------------
const travel = read('renderers/web/js/travel.js');
assert(/target\.kind === 'place' && p\) \{\s*teleport\?\.\(\{ local_e: p\.e, local_n: p\.n, yaw_deg: target\.yaw_deg \?\? 0, pitch_deg: target\.pitch_deg \?\? 0 \}\)/.test(travel), 'Go instantly stands at the place');
assert(/r\.kind === 'place'\) && Number\.isFinite\(r\.target\?\.pitch_deg\)/.test(travel), 'a ride settles to the place\'s tilt');
assert(/goto\/\$\{loaded\.scene\.id\}\.json/.test(read('renderers/web/js/main.js')), 'main.js reads the scene\'s places');
assert(/data\/goto\/\*\.json/.test(read('tools/publish.sh')), 'publish copies the places');
console.log(`test_goto_places_t3993: ${places.places.length} 1871 places (tunnels, depots, docks, bridges, parks, T-4118 every horse car and omnibus stop under Stops) in Go to under Places and All, each at its own stand`);
