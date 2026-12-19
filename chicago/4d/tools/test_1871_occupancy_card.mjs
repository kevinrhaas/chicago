#!/usr/bin/env node
// T-4007: an 1871 context building's card carries its occupancy from the committed
// data/context/1871/occupancy.json: a listed business attested with its page and line and its
// building graded by its street's numbering; an estimate reconstructed and saying so; a front
// the directory signs letter with a firm keeps its firm alone (T-3803's behaviour unchanged).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {cityContextCard,occupancyOf,roomsOf}=await import('../renderers/web/js/city-context.js');
const doc=JSON.parse(fs.readFileSync(new URL('../data/context/1871/occupancy.json',import.meta.url),'utf8'));
const occ={doc,byId:new Map(doc.fillers.map(r=>[r[0],r])),tradeKeys:Object.keys(doc.trades)};
const r={id:null,t:{name:'Frame shop',storeys:2,roof:'flat',material:'timber'},w:8,d:18,h:6,district:'west_residential'};
const city={districts:{west_residential:{name:'West Division working neighborhoods',sources:['mitchell_1870_chicago_map']}}};
const listed=doc.fillers.find(f=>f[2]==='L' && f[3].length);
const estimated=doc.fillers.find(f=>f[2]==='E');
assert.ok(listed && estimated, 'the file carries listed and estimated buildings');

const o=occupancyOf(occ,listed[0]);
const card=cityContextCard({...r,id:listed[0]},city,{},null,null,o).sidecar;
const l=doc.listings[listed[3][0]];
assert.equal(card.attributes.occupant.confidence,'attested');
assert.ok(card.attributes.occupant.value.startsWith(l[0]),'the occupant is the listing named');
assert.match(card.attributes.occupant.note,new RegExp(`p\\. ${l[8]} \\(OCR line ${l[9]}\\)`),'page and line on the card');
assert.equal(card.attributes.occupant_place.confidence,{anchors:'inferred',anchor_origin:'inferred',corner:'inferred',rate:'reconstructed'}[l[10]]);
assert.equal(card.attributes.workers.confidence,'reconstructed');
assert.equal(card.name,l[0],'a listed building is titled by its business');

const e=occupancyOf(occ,estimated[0]);
const ecard=cityContextCard({...r,id:estimated[0]},city,{},null,null,e);
assert.equal(ecard.sidecar.attributes.use.confidence,'reconstructed');
assert.match(ecard.sidecar.attributes.use.value,/\(estimated\)$/);
assert.ok(!ecard.sidecar.attributes.occupant,'an estimate names no business');
assert.ok(ecard.libertyIds.includes('L-1871-occupancy-4007'));

// Printed directory addresses with unresolved buildings must have no named card.
for (const [line, numbers, formerBuilding] of [
  [260040, [46, 48], 'context1871_core_0228_003_s_r01'],
  [272137, [192, 192], 'context1871_core_0236_004_n_r03'],
]) {
  const matches = doc.listings.filter(row => row[9] === line);
  assert.equal(matches.length, 1);
  const [listing] = matches;
  assert.deepEqual(listing.slice(4, 6), numbers);
  assert.equal(listing[10], 'address_only');
  const idx = doc.listings.indexOf(listing);
  assert.ok(doc.fillers.every(row => !row[3].includes(idx) && !row[4].includes(idx)));
  const use = occupancyOf(occ, formerBuilding);
  const oldCard = cityContextCard({...r, id: formerBuilding}, city, {}, null, null, use).sidecar;
  for (const field of ['occupant', 'upstairs_offices']) {
    const note = oldCard.attributes[field]?.note ?? '';
    assert.ok(!note.includes(`(OCR line ${line})`));
  }
  for (const other of use?.listings ?? []) {
    assert.ok(oldCard.attributes.occupant.value.includes(other.name));
    assert.ok(oldCard.attributes.occupant.note.includes(`(OCR line ${other.line})`));
  }
}

// A front the signs letter with a firm: unchanged by the occupancy.
const firm={name:'Bassett & Hammond',trade:'hats, caps and furs',address:'124 Lake',listings:[]};
const signed=cityContextCard({...r,id:listed[0]},city,{},{firm,signs:[{kind:'fascia'}]},null,o).sidecar;
const before=cityContextCard({...r,id:listed[0]},city,{},{firm,signs:[{kind:'fascia'}]}).sidecar;
assert.deepEqual(signed,before,'a firm-lettered front keeps its card');
// A front with a sign's generic trade takes no estimate.
const generic=cityContextCard({...r,id:estimated[0]},city,{},{trade:'SALOON',signs:[{kind:'fascia'}]},null,e).sidecar;
assert.ok(!generic.attributes.use,'no estimate beside a sign’s trade');
// A building with no occupancy row: no occupancy attributes, as before.
const none=cityContextCard({...r,id:'context1871_nowhere'},city,{},null,null,occupancyOf(occ,'context1871_nowhere')).sidecar;
assert.ok(!none.attributes.use && !none.attributes.workers);
// T-4196: a reviewed line of the alphabetical list (C. V. Watson's boarding house, 441 Clark): the
// listing attested with its printed line and page image, its building reconstructed with its sources,
// the 1894 account on its own row (inferred), and the T-4196 liberty on the card.
const alphaRows=Object.keys(doc.alphabetical ?? {});
assert.ok(alphaRows.length>=1,'the file carries the reviewed alphabetical lines');
for (const k of alphaRows) {
  const idx=Number(k), at=doc.fillers.find(f=>f[3].includes(idx));
  assert.ok(at,`alphabetical listing ${k} stands in a building`);
  const wo=occupancyOf(occ,at[0]);
  const wc=cityContextCard({...r,id:at[0]},city,{},null,null,wo);
  const a=wc.sidecar.attributes, note=doc.alphabetical[k];
  assert.equal(a.occupant.confidence,'attested');
  assert.match(a.occupant.note,/alphabetical directory/);
  assert.ok(a.occupant.note.includes(note.printed),'the printed line on the card');
  assert.ok(a.occupant.note.includes(note.image),'the page image on the card');
  assert.equal(a.occupant_place.confidence,'reconstructed');
  assert.ok(a.occupant_place.value.startsWith(note.place));
  for (const sid of note.place_sources) assert.ok(a.occupant_place.sources.includes(sid));
  if (note.later) {
    assert.equal(a.in_later_years.confidence,note.later.confidence);
    assert.notEqual(a.in_later_years.confidence,'attested');
    assert.ok(a.in_later_years.sources.length);
  }
  assert.ok(wc.libertyIds.includes('L-1871-vice-4196'));
  assert.equal(wc.sidecar.name,doc.listings[idx][0],'titled by the listing');
  // every source the card cites for it is named by its title, not its id
  for (const sid of [...note.place_sources,...(note.later?.sources ?? [])]) {
    const c=wc.sidecar.citations.find(x=>x.source_id===sid);
    assert.ok(c?.citation && c.url,`${sid}: cited by title and link on the card`);
  }
}
// ...and its building takes no residence by the street's numbering (two addresses that disagree)
const residentsDoc=JSON.parse(fs.readFileSync(new URL('../data/context/1871/residents.json',import.meta.url),'utf8'));
for (const k of alphaRows) {
  const at=doc.fillers.find(f=>f[3].includes(Number(k)));
  const short=at[0].slice(residentsDoc.id_prefix.length);
  assert.ok(!residentsDoc.houses.some(h=>h[0]===short),`${at[0]}: no residents placed by number`);
}
// T-4193: the named rooms. Each placed room is on its building's card: its name and what it was, the
// printed line, page and page image (attested), its building inferred with its place note, the rooms
// liberty on the card, and a sign's firm and the occupancy left as they were.
const rooms=doc.rooms;
assert.ok(rooms && rooms.placed.length>=10 && rooms.not_placed.length>=1,'the file carries placed and not-placed rooms');
occ.roomsById=new Map();
for (const x of rooms.placed) { if (!occ.roomsById.has(x.building)) occ.roomsById.set(x.building,[]); occ.roomsById.get(x.building).push(x); }
for (const x of rooms.placed) {
  const here=roomsOf(occ,x.building);
  assert.ok(here.includes(x));
  const rc=cityContextCard({...r,id:x.building},city,{},null,null,occupancyOf(occ,x.building),null,here);
  const a=rc.sidecar.attributes;
  // T-4192 round 4: a hotel named as the whole building has its own rows, and heads the card
  const key=x.whole ? 'hotel' : 'rooms_and_offices';
  assert.equal(a[key].confidence,'attested');
  assert.ok(a[key].value.includes(`${x.name} — ${x.what}`),`${x.id}: name and what it was on the card`);
  assert.ok(a[key].note.includes(x.printed) && a[key].note.includes(`p. ${x.page}`) && a[key].note.includes(x.image),`${x.id}: printed line, page and page image`);
  assert.notEqual(a[`${key}_place`].confidence,'attested',`${x.id}: the building is never attested`);
  assert.ok(a[`${key}_place`].note.includes(x.place_note));
  assert.ok(rc.libertyIds.includes(x.liberty ?? 'L-1871-rooms-4193'),`${x.id}: its liberty on the card`);
  if (x.whole) {
    assert.equal(rc.sidecar.name,x.name,`${x.id}: the hotel heads its building's card`);
    const o2=occupancyOf(occ,x.building);
    if (o2 && o2.kind!=='L') assert.ok(!a.use,`${x.id}: a hotel's building takes no estimated trade`);
  }
  for (const c of x.citations ?? []) assert.ok(rc.sidecar.citations.some(y=>y.source_id===c.source_id),`${x.id}: ${c.source_id} cited`);
  // a firm-lettered front keeps its firm and title, and gains the room row
  const fc=cityContextCard({...r,id:x.building},city,{},{firm,signs:[{kind:'fascia'}]},null,null,null,here).sidecar;
  assert.equal(fc.name,firm.name);
  assert.ok(fc.attributes.firm && (fc.attributes.rooms_and_offices || fc.attributes.hotel));
}
// a hotel named as the whole building (no hotel line qualifies yet): its own rows, its name heading the
// card, and no estimated trade beside it
{
  const card0=y=>cityContextCard({...r,id:y.building},city,{},null,null,occupancyOf(occ,y.building),null,[y]).sidecar;
  const x=rooms.placed.find(y=>card0(y).attributes.use);
  assert.ok(x,'a room building with an estimated trade to test against');
  const hc=cityContextCard({...r,id:x.building},city,{},null,null,occupancyOf(occ,x.building),null,[{...x,whole:true}]).sidecar;
  assert.ok(hc.attributes.hotel && hc.attributes.hotel_place && !hc.attributes.rooms_and_offices,'a whole hotel has its own rows');
  assert.equal(hc.name,x.name,'a whole hotel heads its building\'s card');
  assert.ok(!hc.attributes.use,'a whole hotel\'s building takes no estimated trade');
}
// with no rooms, nothing changes
const plain=cityContextCard({...r,id:listed[0]},city,{},null,null,o,null,[]).sidecar;
assert.deepEqual(plain,card,'no rooms, no change to the card');
// a building whose only listing is a room is titled by it
const lone=rooms.placed.find(x=>!x.whole && !roomsOf(occ,x.building)[0].whole && (!occupancyOf(occ,x.building) || occupancyOf(occ,x.building).kind!=='L'));
if (lone) assert.equal(cityContextCard({...r,id:lone.building},city,{},null,null,occupancyOf(occ,lone.building),null,roomsOf(occ,lone.building)).sidecar.name,roomsOf(occ,lone.building)[0].name);
console.log(`PASS T-4193 rooms on the 1871 card: ${rooms.placed.length} placed, ${rooms.not_placed.length} not placed with their reasons`);
console.log(`PASS T-4007 occupancy on the 1871 card: ${doc.stats.fillers_listed} listed, ${doc.stats.fillers_estimated} estimated; firm-lettered fronts unchanged`);
