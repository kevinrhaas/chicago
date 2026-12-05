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
const {cityContextCard,occupancyOf}=await import('../renderers/web/js/city-context.js');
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
console.log(`PASS T-4007 occupancy on the 1871 card: ${doc.stats.fillers_listed} listed, ${doc.stats.fillers_estimated} estimated; firm-lettered fronts unchanged`);
