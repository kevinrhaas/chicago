#!/usr/bin/env node
// Calendar continuity, weather and species checks on production templates.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const { buildTreeTemplate } = await import('../renderers/web/js/tree-model.js');
const { flowerStage, groundCalendar, viewingDay } = await import('../renderers/web/js/tree-phenology.js');
const { seasonUniforms, applySeasonLook, plantWeather, seasonForDate } = await import('../renderers/web/js/season.js');
for(const year of [1812,1835,1871,1893,1904,1933]) {
  const target = year+'-07-01';
  let prev = groundCalendar(year+'-12-31');
  for(let day=Date.UTC(year,0,1); day<Date.UTC(year+1,0,1); day+=86400000) {
    const iso = new Date(day).toISOString().slice(0,10);
    assert.equal(viewingDay(iso,target),iso);
    const look = groundCalendar(iso);
    for(const k of ['snow','frost','litter','brown','straw','beds','bloom']) {
      assert(look[k]>=0 && look[k]<=1);
      assert(Math.abs(look[k]-prev[k])<.06,iso+' jump in '+k);
    }
    applySeasonLook(seasonForDate(iso),iso);
    assert.equal(seasonUniforms.uChiSnow.value,look.snow);
    prev=look;
  }
  assert.equal(viewingDay((year+1)+'-07-01',target),null);
  assert.equal(viewingDay(year+'-02-30',target),null);
}
for(const shape of ['head','cup','umbel']) {
  const stage=(m,rank)=>flowerStage(shape,'1904-'+m+'-15',rank);
  assert(stage('06',.1).open<stage('06',.9).open);
  assert(stage('06',.1).open<stage('07',.1).open);
  assert(stage('08',.91).spent>stage('07',.91).spent);
}
applySeasonLook('summer','1904-07-15');
plantWeather({tempF:64,windMps:1},'06:00');
assert(seasonUniforms.uChiDew.value>.6);
plantWeather({tempF:34,windMps:1,falling:true,precip:'snow',intensity:.6},'09:00');
assert.equal(seasonUniforms.uChiDew.value,0);
assert.equal(seasonUniforms.uChiSnow.value,0);
assert.equal(seasonUniforms.uChiBranchSnow.value,.6);
for(const [family,id] of ['ulmus_americana','populus_deltoides','quercus_alba','salix_nigra','acer_saccharinum'].entries()) {
  const spec={speciesId:id,form:'gallery',h:[16,16]};
  const tree=buildTreeTemplate(spec,713,'near',{fullSprays:true,rootLimit:1.25});
  const uv=tree.leaves.attributes.uv;
  const singles=Array.from({length:uv.count},(_,i)=>uv.getX(i)).filter(u=>u<0);
  console.log(id,singles.length/4,'terminal blades');
  assert(singles.length>0);
  assert(singles.every(u=>Math.floor((-u+1.5)/2)===family+4));
  for(const part of [tree.wood,tree.leaves]) {
    assert(part.attributes.position.array.every(Number.isFinite));
    assert(part.index.array.every(i=>i<part.attributes.position.count));
    part.dispose();
  }
}
console.log('PASS all six calendars, weather, individual flowers and terminal blades');
