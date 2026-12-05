#!/usr/bin/env node
// T-4014: an 1871 house's card names the people Edwards' 1871 alphabetical directory prints at its
// number, from the committed data/context/1871/residents.json: the names attested with their page
// and line, the house graded by how its street's numbers were fitted, the card titled by its first
// resident; a house with nobody placed keeps its card as before.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {cityContextCard,residentsOf,personDisplayName,householdWords}=await import('../renderers/web/js/city-context.js');
const doc=JSON.parse(fs.readFileSync(new URL('../data/context/1871/residents.json',import.meta.url),'utf8'));
const pre=doc.id_prefix ?? '';
const res={doc,byId:new Map(doc.houses.map(([id,idx])=>[pre+id,idx])),homes:new Map((doc.households?.homes ?? []).map(([id,...s])=>[pre+id,s]))};
doc.houses=doc.houses.map(([id,idx])=>[pre+id,idx]);
const r={id:null,t:{name:'Timber house',storeys:2,roof:'gable',material:'timber'},w:7,d:12,h:6,district:'west_residential'};
const city={districts:{west_residential:{name:'West Division working neighborhoods',sources:['mitchell_1870_chicago_map']}}};

assert.equal(personDisplayName('Cole George W.'),'George W. Cole');
const one=doc.houses.find(([,idx])=>idx.length===1);
const many=doc.houses.find(([,idx])=>idx.length>9);
assert.ok(one && many,'the file holds houses with one and with many residents');

const p1=residentsOf(res,one[0]);
const card=cityContextCard({...r,id:one[0]},city,{},null,null,null,p1);
const row=doc.people[one[1][0]];
assert.equal(card.sidecar.attributes.residents.confidence,'attested');
assert.ok(card.sidecar.attributes.residents.value.startsWith(personDisplayName(row[0])),'the resident is named');
assert.match(card.sidecar.attributes.residents.note,new RegExp(`p\\. ${row[5]} \\(OCR line ${row[6]}\\)`),'page and line on the card');
assert.equal(card.sidecar.attributes.residents_place.confidence,doc.grades[row[7]].confidence,'the house graded by its placement');
assert.ok(['inferred','reconstructed'].includes(card.sidecar.attributes.residents_place.confidence),'never attested: which house is not printed');
assert.equal(card.sidecar.name,`Home of ${personDisplayName(row[0])}`);
assert.ok(card.libertyIds.includes('L-1871-residents-4014'));

const pm=residentsOf(res,many[0]);
const mcard=cityContextCard({...r,id:many[0]},city,{},null,null,null,pm).sidecar;
assert.match(mcard.attributes.residents.value,new RegExp(`and ${pm.length-8} more$`),'a crowded house lists eight and counts the rest');
assert.match(mcard.name,new RegExp(` and ${pm.length-1} others$`));

// Every home has its household drawn from the 1870 shapes, reconstructed and saying so.
assert.equal(householdWords({head_sex:1,spouse:true,children_under_15:2,children_15_up:0,other_relatives:0,boarders:1,servants:0,others:0}),
  'a man and his wife, two children under 15 and one boarder (5 people)');
assert.equal(card.sidecar.attributes.household.confidence,'reconstructed');
assert.deepEqual(card.sidecar.attributes.household.sources,['ipums_usa_full_count_1870']);
const quiet=doc.households.homes.find(([id])=>!res.byId.has(pre+id));
const qcard=cityContextCard({...r,id:pre+quiet[0]},city,{},null,null,null,residentsOf(res,pre+quiet[0])).sidecar;
assert.ok(qcard.attributes.household && !qcard.attributes.residents,'a home nobody is listed at still has its household');
assert.equal(qcard.name,r.t.name,'and keeps its own title');
const none=cityContextCard({...r,id:'context1871_nowhere'},city,{},null,null,null,residentsOf(res,'context1871_nowhere'));
const before=cityContextCard({...r,id:'context1871_nowhere'},city,{});
assert.deepEqual(none,before,'a house with nobody placed keeps its card');
console.log(`PASS T-4014 residents on the 1871 card: ${doc.people.length} named people in ${doc.houses.length} houses; ${doc.households.stats.families} families drawn for ${doc.households.stats.homes} homes`);
