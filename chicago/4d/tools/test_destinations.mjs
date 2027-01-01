import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDestinations, sortRows, addressOf, ownerKey, SORTS } from '../renderers/web/js/destinations.js';
import { createRouter } from '../renderers/web/js/route.js';

const terrain = { surfaceHeight: () => 2, isWater: () => false };
const footprints = [{ id: 'peck_store', pts: [[-3,-3],[3,-3],[3,3],[-3,3]] }];
const router = createRouter({ terrain, footprints });
const record = (name, fn, e, n, confidence = 'attested') => ({ sidecar: {
  name, attributes: { function: { value: fn } }, documented_range: { confidence },
  ...(e === undefined ? {} : { placement: { local_e: e, local_n: n, position_confidence: confidence } }),
} });
const registry = new Map([
  ['peck_store', record("Peck's Store", 'store', 0, 0)],
  ['sauganash_hotel', record('Sauganash Hotel', 'tavern_inn', 70, 60)],
  ['workshop', record('A workshop', 'cooper_shop', 80, 70, 'reconstructed')],
  ['missing', record('Unplaced store', 'store')],
]);
const scene = { anchors: [{ id: 'sauganash', label: 'Sauganash viewpoint', local_e: 30, local_n: 30, yaw_deg: 270 }] };
const index = { intersections: [{ id: 'kinzie_canal', label: 'Kinzie & Canal', local_e: 40, local_n: 40 }] };
const people = { people: [
  { id: 'peck', name: 'Philip Peck', lives_at: { value: 'peck_store' } },
  { id: 'unknown', name: 'Émile Unknown', lives_at: 'absent' },
  { id: 'worker', name: 'A worker', works_at: 'sauganash_hotel' },
] };
const args = { scene, index, registry, people, router, terrain };
const d = createDestinations(args);
assert.deepEqual(d.search('peck').map(t => t.kind).sort(), ['business','person','structure']);
assert.equal(d.byId('business','peck_store').derived_from, 'structure');
assert.equal(d.byId('business','missing').limit, 'No known address');
assert.equal(d.search('kinzie & canal')[0].id, 'kinzie_canal');
assert.deepEqual(d.search('sauganash').map(t => t.kind).sort(), ['anchor','business','person','structure']);
assert.match(d.search('emile')[0].sub, /No known address/);
for (const t of [d.byId('person','unknown'), d.byId('structure','missing'), {kind:'structure',id:'absent'}, null]) assert.equal(d.resolve(t), null);
assert.equal(d.search('workshop').length, 0);
assert.equal(d.search('workshop', {includeReconstructed:true}).length, 2);
assert.ok(d.search('', {kind:'taverns'}).every(t => t.kind === 'structure'));
assert.ok(router.blockedAt(0,0), 'fixture really blocks the building centre');
for (const [kind,id] of [['structure','peck_store'],['intersection','kinzie_canal'],['anchor','sauganash'],['person','peck'],['business','peck_store']]) {
  const target = d.byId(kind,id), r = d.resolve(target);
  assert.ok(r); assert.equal(router.blockedAt(r.standOff.e,r.standOff.n),false);
  assert.equal(r.standOff.y,terrain.surfaceHeight(r.standOff.e,r.standOff.n));
  assert.deepEqual(d.resolve(target),r);
}
const businesses = { businesses: [
  {id:'firm',name:'Peck & Company',people:[{name:'Philip Peck'}],present_at_scene_date:true,where:{kind:'premises',structure_id:'peck_store',from:'1833'}},
  {id:'unlocated',name:'Street firm',where:{kind:'street_only',street:'Lake Street',limit_reason:'Only street known'}},
  {id:'nearby',name:'Opposite firm',where:{kind:'anchored',structure_id:'peck_store',limit_reason:'Opposite, not premises'}},
  {id:'later',name:'Later firm',present_at_scene_date:false,where:{kind:'premises',structure_id:'peck_store'}},
] };
const authored = createDestinations({...args,businesses});
assert.equal(authored.search('',{kind:'business'}).length,4);
assert.ok(authored.search('Philip Peck').some(t => t.id === 'firm'));
assert.equal(authored.resolve(authored.byId('business','firm')).structureId,'peck_store');
for (const id of ['unlocated','nearby','later']) { assert.equal(authored.resolve(authored.byId('business',id)),null); assert.ok(authored.byId('business',id).limit); }
assert.equal(createDestinations({...args,businesses:{businesses:[]}}).search('',{kind:'business'}).length,0);
const blocked = createDestinations({...args,standFor:()=>({e:0,n:0})});
assert.equal(blocked.resolve(blocked.byId('structure','peck_store')),null);
// T-2740: Go to's orders. Address is street then number, numerically; a row with nothing to
// sort on goes last in every order; the owner is whose house the record says it is.
assert.deepEqual(SORTS.map(s => s.id), ['near', 'far', 'address', 'name', 'owner']);
assert.deepEqual(addressOf('1616-1620 S. Prairie Avenue — the alley building'), { number: 1616, street: 'prairie avenue', text: '1616-1620 S. Prairie Avenue' });
assert.equal(addressOf('Sauganash Hotel'), null);
assert.equal(ownerKey('John J. Glessner'), 'glessner john j. glessner');
assert.equal(ownerKey('Armour/Corwith'), 'armour armour/corwith');
const prairie = new Map([
  ['sherman_house_2100_prairie', record('2100 Prairie Avenue — Sherman Victorian Gothic', 'residence', 0, 200)],
  ['sherman_house_2100_prairie_coach_house', record('2100 S. Prairie Avenue — the alley building of the house at 2100', 'coach house', 10, 200)],
  ['stone_house_2035_prairie', record('2035 Prairie Avenue — Corner of limestone row', 'residence', 0, 50)],
  ['house_1600_prairie', record('1600 Prairie Avenue — brick corner house', 'residence', 0, 20)],
  ['glessner_house', record('John J. Glessner House', 'residence', 0, 100)],
  ['house_2001_indiana', record('2001 Indiana Avenue — brick house', 'residence', 0, 1000)],
]);
prairie.get('glessner_house').sidecar.aka = ['1800 S. Prairie Avenue'];
const pd = createDestinations({ scene: { anchors: [{ id: 'corner', label: 'Prairie at Eighteenth', local_e: 0, local_n: 99 }] }, registry: prairie,
  people: { people: [{ id: 'fmg', name: 'Frances M. Glessner', relationship: 'wife', lives_at: 'glessner_house' },
    { id: 'jjg', name: 'John J. Glessner', relationship: 'head', lives_at: 'glessner_house' }] } });
const ids = (sort, v = { e: 0, n: 0 }) => pd.search('', { kind: 'structure', includeReconstructed: true, sort, visitor: v }).map(t => t.id);
assert.deepEqual(ids('near'), ['house_1600_prairie', 'stone_house_2035_prairie', 'glessner_house', 'sherman_house_2100_prairie', 'sherman_house_2100_prairie_coach_house', 'house_2001_indiana']);
assert.deepEqual(ids('far'), [...ids('near')].reverse());
assert.deepEqual(ids('address'), ['house_2001_indiana', 'house_1600_prairie', 'glessner_house', 'stone_house_2035_prairie',
  'sherman_house_2100_prairie', 'sherman_house_2100_prairie_coach_house']);
// Named buildings A to Z, then the ones whose title only describes them, in title order.
assert.deepEqual(ids('name'), ['stone_house_2035_prairie', 'glessner_house', 'sherman_house_2100_prairie',
  'house_1600_prairie', 'house_2001_indiana', 'sherman_house_2100_prairie_coach_house']);
assert.deepEqual(ids('owner').slice(0, 3), ['glessner_house', 'sherman_house_2100_prairie', 'sherman_house_2100_prairie_coach_house']);
assert.equal(pd.byId('structure', 'glessner_house').owner, 'John J. Glessner');
assert.equal(pd.byId('structure', 'stone_house_2035_prairie').owner, null, 'limestone is not a family');
assert.equal(pd.byId('structure', 'sherman_house_2100_prairie_coach_house').owner, 'Sherman');
assert.equal(pd.byId('person', 'jjg').address.number, 1800);
const all = pd.search('', { includeReconstructed: true, sort: 'address', visitor: { e: 0, n: 0 } });
assert.equal(all.at(-1).kind, 'anchor', 'a viewpoint has no address, so it sorts last');
assert.equal(pd.search('', { includeReconstructed: true, sort: 'near' }).length, all.length, 'no position: every row still listed');
assert.deepEqual(pd.sorts.map(s => s.id), ['near', 'far', 'address', 'name', 'owner']);
assert.deepEqual(d.sorts.map(s => s.id), ['near', 'far', 'name', 'owner'], 'no house numbers, no Address order');
assert.equal(d.search('', { includeReconstructed: true, sort: 'name' }).at(-1).limit, 'No known address', 'a row with nowhere to stand goes last');
const goto = fs.readFileSync(new URL('../renderers/web/js/goto.js',import.meta.url),'utf8');
assert.ok(!goto.includes('targets.push')); assert.ok(goto.includes('destinations.search'));
console.log('PASS shared destinations: fallback/authored search, unknown addresses, real-router safe ground, one inventory, five orders');

// Exercise the same inventory in Go to's grouped order and Welcome's nearest order.
{
  const read = file => JSON.parse(fs.readFileSync(new URL('../data/' + file + '.json', import.meta.url)));
  const scene = read('scenes/1871');
  const park = 'white_stockings_ball_grounds_1871';
  const depot = 'great_central_depot_1871';
  const registry = new Map([park, depot].map(id => [id, { sidecar: read('sidecars/1871/' + id) }]));
  const town = createDestinations({ scene, registry, places: read('goto/1871') });
  const ball = scene.anchors.find(a => a.id === 'start_ball_grounds');
  const view = town.byId('anchor', ball.id);
  assert.equal(view.label, ball.short);
  assert.equal(view.title, ball.label);
  assert.deepEqual(town.resolve(view).standOff, { e: ball.local_e, n: ball.local_n });
  for (const [queries, anchor, building] of [
    [['baseball', 'Base Ball', 'base-ball', 'ballpark', 'Lake Park', 'White Stockings', 'baseball game'], ball.id, park],
    [['train station', 'railroad station'], 'start_great_central', depot],
    [['harbor', 'harbour', 'docks'], 'start_river_mouth'],
    [['swing bridge'], 'start_clark_bridge'],
  ]) {
    for (const q of queries) {
      for (const opts of [{}, { sort: 'near', visitor: view, includeReconstructed: true }]) {
        const rows = town.search(q, opts);
        assert.ok(rows.includes(town.byId('anchor', anchor)), q);
        if (building) assert.ok(rows.includes(town.byId('structure', building)), q);
      }
    }
  }
  const other = createDestinations({ scene: { id: '1904', anchors: [ball] } });
  assert.equal(other.search('ballpark').length, 0, 'aliases belong to 1871 alone');
}

const { directoryBusinesses, directoryRecord } = await import('../renderers/web/js/directory-businesses-1871.js');
const directory = JSON.parse(fs.readFileSync(new URL('../data/context/1871/directory_fronts.json', import.meta.url)));
const dual = directory.firms.filter(f => f.name === 'B. F. Norris & Co.');
assert.equal(dual.length, 2);
const rendered = new Map([[dual[0].id, { e: 0, n: 0, roleId: 'context:1871:example' }]]);
const rowset = directoryBusinesses(directory, { firms: [{ id:'unplaced_example', name:'Unplaced example', address:'12 Lake', trade:'example', listings:[{line:1,page:1,text:'fixture'}] }] }, null, rendered);
const historical = createDestinations({ ...args, directoryRows:rowset });
assert.equal(historical.search('B. F. Norris', {kind:'business'}).length, 2);
assert.equal(historical.search('35 Clark', {kind:'business'}).some(t => t.id === 'b_f_norris_co_35_clark'), true);
assert.ok(historical.search('upstairs', {kind:'business'}).length);
assert.equal(historical.search('absent fixture trade', {kind:'business'}).length, 0);
assert.equal(historical.resolve(historical.byId('business','unplaced_example')), null);
assert.ok(directoryRecord(historical.byId('business','unplaced_example')).sidecar.attributes.listing.note.includes('fixture'));
const resolvedFirm = historical.resolve(historical.byId('business',dual[0].id));
assert.ok(resolvedFirm && !router.blockedAt(resolvedFirm.e,resolvedFirm.n));
assert.equal(historical.byId('business','peck_store'), null);
assert.equal(createDestinations({...args,businesses:[{id:'imagined',name:'Imagined firm',grade:'reconstructed'}]}).search('imagined').length,0);

const { parseNavLink } = await import('../renderers/web/js/nav-link.js');
const shared = directoryRecord(historical.byId('business', dual[0].id)).id;
assert.equal(parseNavLink('?nav=inspect:' + shared).id, shared);

const directional = directoryBusinesses(null, {firms:[
  {id:'clarendon',name:'Clarendon House',address:'152 North Clark',trade:'hotel'},
  {id:'west_lake',name:'Lake merchant',address:'57 West Lake'},
  {id:'lake',name:'W. Norris',address:'57 Lake'}
]}, null, null);
const directionalIndex = createDestinations({directoryRows:directional});
for (const query of ['152 N. Clark', '152 N Clark', '152 North Clark']) {
  assert.deepEqual(directionalIndex.search(query).map(row=>row.id),['clarendon']);
}
assert.deepEqual(directionalIndex.search('57 W. Lake').map(row=>row.id),['west_lake']);
assert.deepEqual(directionalIndex.search('57 Lake').map(row=>row.id).sort(),['lake']);

const correctionId = 'dewitt_c_poole_57_randolph';
const oldFirm = directory.firms.find(f=>f.id === correctionId);
const [corrected] = directoryBusinesses({firms:[oldFirm]}, {firms:[{ ...oldFirm, name:'Dewitt C. Foote',
  aliases:['Dewitt C. Poole'], name_note:'Both printed entries read Foote. Indexed OCR form: Dewitt C. Poole.', listings:[{page:325,scan_image:318},{page:996,scan_image:993}] }]},null,null);
assert.equal(corrected.id,oldFirm.id);
const correctedIndex = createDestinations({directoryRows:[corrected]});
for (const name of ['Dewitt C. Foote','Dewitt C. Poole']) assert.equal(correctedIndex.search(name)[0].label,'Dewitt C. Foote');
assert.equal(directoryRecord(corrected).sidecar.citations.length,2);
assert.match(directoryRecord(corrected).sidecar.attributes.name_reading.note,/Indexed OCR form: Dewitt C. Poole/);

const directoryCatalog = JSON.parse(fs.readFileSync(new URL('../data/context/1871/business_catalog.json', import.meta.url)));
// The directory and the modeled stable each keep their card. A generated sign
// is never a second walking destination for the same identified premises.
for (const [firmId, stableId, address] of [
  ['w_w_egleston_co_147_state', 'egleston_stable_1871', '147 State'],
  ['william_newton_co_54_madison', 'newton_stable_1871', '54 Madison'],
]) {
  const stable = JSON.parse(fs.readFileSync(new URL('../data/sidecars/1871/' + stableId + '.json', import.meta.url)));
  const advertised = new Map([[firmId, {e: 1, n: 2, roleId: 'context:example'}]]);
  const row = directoryBusinesses(directory, directoryCatalog, null, advertised).find(r => r.id === firmId);
  assert.equal(row.roleId, undefined);
  assert.equal(row.address.text, address);
  assert.equal(row.mapE, undefined);
  assert.equal(directoryRecord(row).sidecar.attributes.modeled_premises.confidence, 'reconstructed');
  const stand = {e: 11, n: 12};
  const options = {directoryRows: [row], registry: new Map([[stableId, {sidecar: stable}]]), router,
    standFor: id => id === stableId ? stand : null};
  const paired = createDestinations(options);
  const target = paired.byId('business', firmId);
  assert.equal(target.at, stableId);
  assert.deepEqual([target.mapE, target.mapN], [stable.placement.local_e, stable.placement.local_n]);
  assert.deepEqual([paired.resolve(target).local_e, paired.resolve(target).local_n], [stand.e, stand.n]);
  assert.ok(paired.byId('structure', stableId));
  assert.equal(createDestinations({...options, router: null}).resolve(target), null);
  assert.equal(createDestinations({directoryRows: [row]}).resolve(target), null);
}
const hotels = directoryBusinesses(null, directoryCatalog).filter(row => row.search.includes('DuPage House'));
assert.equal(hotels.length, 1);
const [hotel] = hotels;
assert.equal(hotel.id, 'edwards_1871_c_272137');
assert.equal(hotel.mapE, undefined);
assert.equal(hotel.e, undefined);
const hotelEvidence = directoryRecord(hotel).sidecar;
assert.equal(hotelEvidence.attributes.directory_reading.confidence, 'attested');
assert.match(hotelEvidence.attributes.directory_reading.note, /misreads 192 as 102/);
assert.equal(hotelEvidence.attributes.block_evidence.confidence, 'inferred');
assert.ok(hotelEvidence.attributes.block_evidence.sources.every(id => hotelEvidence.citations.some(c => c.source_id === id)));
