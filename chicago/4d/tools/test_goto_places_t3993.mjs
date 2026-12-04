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

// ---- travel goes to a place's stand, facing it, at its tilt ---------------------------------
const travel = read('renderers/web/js/travel.js');
assert(/target\.kind === 'place' && p\) \{\s*teleport\?\.\(\{ local_e: p\.e, local_n: p\.n, yaw_deg: target\.yaw_deg \?\? 0, pitch_deg: target\.pitch_deg \?\? 0 \}\)/.test(travel), 'Go instantly stands at the place');
assert(/r\.kind === 'place'\) && Number\.isFinite\(r\.target\?\.pitch_deg\)/.test(travel), 'a ride settles to the place\'s tilt');
assert(/goto\/\$\{loaded\.scene\.id\}\.json/.test(read('renderers/web/js/main.js')), 'main.js reads the scene\'s places');
assert(/data\/goto\/\*\.json/.test(read('tools/publish.sh')), 'publish copies the places');
console.log(`test_goto_places_t3993: ${places.places.length} 1871 places (tunnels, depots, docks, bridges, parks) in Go to under Places and All, each at its own stand`);
