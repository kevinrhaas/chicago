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
// Step 4: everyone in the household named from the directory's own names, reconstructed, stable.
const qn=qcard.attributes.household_names;
assert.ok(qn && qn.confidence==='reconstructed','a quiet home names its household, reconstructed');
assert.equal(cityContextCard({...r,id:pre+quiet[0]},city,{},null,null,null,residentsOf(res,pre+quiet[0])).sidecar.attributes.household_names.value,qn.value,'the same names every time');
const surnames=new Set(doc.name_pool.surnames.map((s)=>s[0]));
assert.ok(qn.value.split(/[;·]/).every((part)=>[...surnames].some((s)=>part.includes(s))),'every family name is one the directory prints');
const heads=doc.houses.map(([id])=>residentsOf(res,id)).filter((p)=>p?.households?.[0]?.names?.[0]?.named);
for (const p of heads.slice(0,2000)) {
  const fam=p.households[0].names, sur=fam[0].name.split(' ').pop();
  assert.ok(fam.slice(1,2).every((x)=>x.role==='boarder' || x.role==='servant' || x.name.endsWith(' '+sur)),`the named head's family shares their surname (${fam.map((x)=>x.name).join(', ')})`);
}
assert.ok(heads.length>1000,`a named resident heads their house's first family (${heads.length})`);
// Step 3: where they worked, on their home's card and on the workplace's.
res.workers=new Map();
for (const [k,w] of Object.entries(doc.works)) { const id=pre+w[0]; if (!res.workers.has(id)) res.workers.set(id,[]); res.workers.get(id).push(Number(k)); }
const [wk,ww]=Object.entries(doc.works).find(([k,w])=>w[1]);
const home=doc.houses.find(([,idx])=>idx.includes(Number(wk)));
const hcard=cityContextCard({...r,id:home[0]},city,{},null,null,null,residentsOf(res,home[0])).sidecar;
assert.ok(hcard.attributes.residents_work?.value.includes(ww[1]),'the firm the calling names is on the home card');
assert.ok(['inferred','reconstructed'].includes(hcard.attributes.residents_work.confidence));
const shop=pre+ww[0];
const scard=cityContextCard({...r,id:shop},city,{},null,null,null,residentsOf(res,shop)).sidecar;
assert.ok(scard.attributes.workers_named?.value.includes(personDisplayName(doc.people[Number(wk)][0])),'and the worker on the workplace card');
const none=cityContextCard({...r,id:'context1871_nowhere'},city,{},null,null,null,residentsOf(res,'context1871_nowhere'));
const before=cityContextCard({...r,id:'context1871_nowhere'},city,{});
assert.deepEqual(none,before,'a house with nobody placed keeps its card');
console.log(`PASS T-4014 residents on the 1871 card: ${doc.people.length} named people in ${doc.houses.length} houses; ${doc.households.stats.families} families drawn for ${doc.households.stats.homes} homes`);
