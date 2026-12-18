#!/usr/bin/env node
// T-4233. Count cloth cuts on the actual halls and test the plants' shader inputs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {drawHotel} from '../renderers/web/js/hotel-1893.js';
import {drawAgriculture} from '../renderers/web/js/agriculture-1893.js';
import {drawTransportation} from '../renderers/web/js/transportation-1893.js';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);

const {PATTERNS}=await import('../renderers/web/js/flags.js');
const {applySeasonLook,seasonDate}=await import('../renderers/web/js/season.js');
const {fairPlantSeason}=await import('../renderers/web/js/fair-plant-season.js');
const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const shader={uniforms:{},vertexShader:'',fragmentShader:''};
fairPlantSeason(shader);
for (const year of ['1893','1933']) {
  const {target_date}=read('scenes/'+year+'.json');
  applySeasonLook('winter',seasonDate('winter',target_date));
  assert.equal(shader.uniforms.fairBloom.value,0);
  const july=seasonDate('summer',target_date);
  assert.equal(july,year+'-07-01');
  applySeasonLook('summer',july);
  for (const key of ['fairBeds','fairBloom']) assert.equal(shader.uniforms[key].value,1,key);
  for (const key of ['fairSnow','fairWinter','fairFall','fairFresh']) assert.equal(shader.uniforms[key].value,0,key);
}

// The fair and its Fort Dearborn replica have different period patterns.
for (const [id,stars,stripes] of [['us_flag_48_star',48,13],['us_flag_15_star_15_stripe',15,15]]) {
  const flag=PATTERNS[id];
  assert.equal(flag.stripes,stripes);
  assert.equal(flag.rows.reduce((a,b)=>a+b),stars);
}

const fair=read('context/1893.json');
for (const light of [false,true]) {
  const points=[], poles=new Map();
  const cloth=drawHotel({box(){},rod(){},tri(){},oval(){},
    quad(a,b,c,d){return points.push(a,b,c,d)-4;},
  },light,fair.neighborhood.hotel.parts);
  cloth.forEach(([x,z,reach,span],i)=>{
    if (reach!==span) return;
    const key=[x,z].join();
    if (!poles.has(key)) poles.set(key,new Set());
    poles.get(key).add(points[i][1]);
  });
  assert.ok(poles.size>0);
  for (const edges of poles.values()) assert.equal(edges.size,14,'59th Street hotel needs 13 stripes');
}

const halls=fair.fair_districts.flatMap(d=>d.buildings);
for (const [id,draw,blue,expected] of [
  ['agriculture_hall',drawAgriculture,'#466274',2],
  ['transportation_building',drawTransportation,'#2a4464',3],
]) for (const light of [false,true]) {
  const poles=new Map();
  draw(halls.find(site=>site.id===id),0,0,{light,strip(){},slab(){},
    vertex(point,y,color,roughness,shade,wind) {
      if (!wind) return;
      const [x,z,reach,span]=wind, key=[x,z].join();
      if (!poles.has(key)) poles.set(key,[]);
      poles.get(key).push({u:reach/span,y,color});
    },
  });
  let detailed=0, standards=0;
  for (const cloth of poles.values()) {
    const canton=cloth.filter(p=>p.color===blue);
    if (!canton.length) continue; // alternating ornamental banners
    standards++;
    const edges=new Set(cloth.filter(p=>p.u===1).map(p=>p.y));
    assert.equal(edges.size,14,id+' needs 13 stripes');
    // Deduplicate both sides and the shared triangle diagonal. Each diamond
    // has four pale points strictly inside the blue rectangle.
    const end=Math.max(...canton.map(p=>p.u)), bottom=Math.min(...canton.map(p=>p.y));
    const tips=new Set(cloth.filter(p=>p.color!==blue && p.u<end && p.y>bottom).map(p=>[p.u,p.y].join()));
    if (tips.size) {
      assert.equal(tips.size,44*4,id+' needs 44 stars');
      detailed++;
    }
  }
  assert.ok(standards>=expected);
  assert.equal(detailed,light?0:expected,id);
}
console.log('Fair dates, summer planting and period standards passed.');
