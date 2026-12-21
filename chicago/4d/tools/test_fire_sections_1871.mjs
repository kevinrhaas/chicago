#!/usr/bin/env node
// T-4487. Four timed sections across the October fire and its aftermath.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const {createFireMap, minutesOf, isoOf, burnState} = await import('../renderers/web/js/fire-map.js');
const {createFireCrowd} = await import('../renderers/web/js/fire-crowd.js');
const {createFireRefuges,clearOfRefugeWalls} = await import('../renderers/web/js/fire-refuges.js');
const {createSmokeColumns} = await import('../renderers/web/js/fire-front.js');
const {streetKind} = await import('../renderers/web/js/fire-scenes.js');
const {afterDensity, AFTER_CROWD} = await import('../renderers/web/js/after-fire.js');
const read = name => JSON.parse(fs.readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const doc=read('fire/1871'), after=read('fire/1871_after'), city=read('context/1871');
const {people}=read('humans/inside_1871');
const map=createFireMap(doc);
const {stonesOf,OUT_M}=await import('../renderers/web/js/fire-shell-rubble.js');
// Sample the pre-fire epoch at the same water cut as terrain.js.
const base='terrain/epochs/e1871_prefire/';
const hf=read(base+'heightfield');
assert.equal(hf.encoding,'int16');
assert.equal(hf.bin_storage,undefined);
const bytes=fs.readFileSync(new URL('../data/'+base+hf.bin,import.meta.url));
const heights=new Int16Array(bytes.buffer,bytes.byteOffset,hf.rows*hf.cols);
const isWater=(e,n)=>{
  const x=(e-hf.origin_e)/hf.cell_m,y=(n-hf.origin_n)/hf.cell_m;
  const i=Math.floor(x), j=Math.floor(y), t=x-i;
  const row=r=>heights[r*hf.cols+i]*(1-t)+heights[r*hf.cols+i+1]*t;
  return (row(j)*(1-y+j)+row(j+1)*(y-j))*hf.scale+hf.offset<hf.water_surface_m-.10;
};
// Conservative check against the rotated rectangles before landmark culling,
// using the same unpadded 64 m collision bins as city-context.js.
const footprints=new Map(), cell=64;
const cellOf=(e,n)=>Math.floor(e/cell)+','+Math.floor(n/cell);
const additions=read('context/1871/street_walls').fill.map(([id,e,n,width_m,depth_m,_,bearing_deg])=>
  ({id,e,n,width_m,depth_m,bearing_deg}));
const sites=[...city.buildings,...additions,...read('context/1871/river_front_1871').buildings];
for (const {e,n,width_m:w,depth_m:d,bearing_deg:b,id} of sites) {
  const r=Math.hypot(w,d)/2;
  if (n+r<530 || e+r<400 || e-r>1680 || n-r>3470) continue;
  const cos=Math.cos(-b*Math.PI/180),sin=Math.sin(-b*Math.PI/180);
  const record={e,n,w,d,id,cos,sin};
  for(let i=Math.floor((e-r)/cell);i<=Math.floor((e+r)/cell);i++){
    for(let j=Math.floor((n-r)/cell);j<=Math.floor((n+r)/cell);j++){
      const key=i+','+j;
      if(!footprints.has(key))footprints.set(key,[]);
      footprints.get(key).push(record);
    }
  }
}
const nearby=(e,n)=>footprints.get(cellOf(e,n))??[];
const standable=(e,n)=>clearOfRefugeWalls(nearby,e,n);
// An independent check against the closest point on a rotated wall, with
// the full 1.3 m offset and half the maximum 3.8 m yard flame width.
const clearOfFire=(e,n)=>nearby(e,n).every(b=>{
  const de=e-b.e,dn=n-b.n;
  const x=Math.max(0,Math.abs(b.cos*de+b.sin*dn)-b.w/2);
  const y=Math.max(0,Math.abs(b.sin*de-b.cos*dn)-b.d/2);
  return Math.hypot(x,y)>3.2;
});
const clear=doc.goods.flatMap(g=>(g.local_heaps??[]).map(([e,n])=>[e,n,1.8]));
test('the two masonry footprints produce stone outside their walls',()=>{
  for (const id of ['parmelee_stables_1871','cook_county_court_house_1871']) {
    const p=read('structures/'+id).phases[0].footprint.polygon;
    const x=p.map(a=>a[0]),z=p.map(a=>a[1]);
    const box={x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)};
    const stones=stonesOf(id,box,3.2);
    assert.ok(stones.length);
    for (const s of stones) {
      const outside=Math.max(box.x0-s.x,s.x-box.x1,box.z0-s.z,s.z-box.z1);
      assert.ok(outside>=.15-1e-6 && outside<=OUT_M+.15 && s.h>0);
    }
    console.log(id,'stone samples',stones.length);
  }
});
const streets=city.streets.filter(r=>r.a && r.b && r.width_m>0);
assert.equal(city.target_date,'1871-10-08');
const cases=[
  ['oleary_barn','oleary_barn_1871','1871-10-08T21:00'],
  ['parmelee_stables','parmelee_stables_1871','1871-10-08T23:30'],
  ['court_house','cook_county_court_house_1871','1871-10-09T01:30'],
  ['fosters_house',null,'1871-10-09T22:30']
];
test('the surviving structures and protected ground agree',()=>{
  assert.equal(map.controls.length,42);
  assert.equal(map.survivors.size,16);
  for(const id of map.survivors){
    assert.equal(map.fateOf(id),'survives',id);
    assert.ok(!map.pins.has(id),id);
  }
  for(const s of doc.spared){
    assert.ok(map.isSpared(...s.local));
    assert.equal(map.catchAt(...s.local),null,s.id);
  }
  for(const key of ['lind_block','bellinger_cottage','oleary_cottage']){
    assert.ok(map.survivors.has(key+'_1871'),key);
    assert.ok(doc.spared.some(s=>s.id===key),key);
  }
});
for (const detail of ['full','light']) test(detail+' compares four time sequences, streets and refuge crowds',()=>{
  let now,post=null;
  const opts={minute:()=>now,people,tier:()=>detail,after:()=>post};
  const crowd=createFireCrowd({...opts,streets,catchAt:map.catchAt});
  const refuges=createFireRefuges({...opts,refuges:doc.refuges,isWater,clear,standable});
  const wind=new THREE.Vector3(map.wind.e,0,-map.wind.n);
  assert.ok(wind.x>0 && wind.z<0);
  const smoke=createSmokeColumns(new THREE.Group(),{tier:detail,wind});
  // Read the uniform and the per-instance dimensions actually sent to the smoke shader.
  const column = smoke.group.children[0];
  const shader = {...THREE.ShaderLib.standard, uniforms:{}};
  column.material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.uWind.value.distanceTo(wind.clone().normalize())<1e-6);
  for (const [key,id,iso] of cases) {
    const ctrl=map.controls.find(c=>c.id===key);
    const {e,n,m}=ctrl;
    assert.equal(m,minutesOf(iso));
    const streetAt=map.catchAt(e,n);
    const tc=id ? map.catchAt(e,n,id) : m;
    const kind=id ? map.fateOf(id)==='collapses'?'frame':'masonry':'frame';
    if (id) assert.equal(tc+doc.model[kind].rise_min,minutesOf(doc.structures[id].burning_by.t));
    const sample=[];
    for (const [step,minute] of [['before',m-30],['during',m+10],['after',minutesOf(after.clock.start)]]) {
      now=minute;
      post=step==='after'?{density:afterDensity,kinds:AFTER_CROWD.kinds}:null;
      const state=burnState(kind,now-tc,map.model,{rainAfter:now-map.rain});
      if(step==='before')assert.equal(state.heat,0);
      if(step==='during'){
        assert.ok(state.heat>0&&state.smoke>0);
        smoke.begin();
        smoke.column(key,e,3.2,-n,{density:state.smoke});
        smoke.update(.15,new THREE.PerspectiveCamera());
        assert.ok(smoke.count>0);
        const {iBase,iDim,iLook}=column.geometry.attributes;
        assert.ok(Math.abs(iBase.getX(0)-e)<.001 && Math.abs(iBase.getZ(0)+n)<.001);
        const topDrift=shader.uniforms.uWind.value.clone().multiplyScalar(iDim.getX(0)*iDim.getW(0));
        assert.ok(topDrift.x>0 && topDrift.z<0 && iLook.getW(0)>0,key);
        smoke.clear();
      }
      if(step==='after'){
        assert.equal(state.heat,0);
        assert.equal(state.roof,1);
        assert.equal(state.fall,kind==='frame'?1:0);
      }
      const walkers=now<map.start?[]:crowd.outdoors({e,n},110,300);
      assert.ok(walkers.every(p=>p.activity==='walk' && p.pace>0 && p.path?.length>1));
      const watchers=walkers.filter(p=>p.kind==='sightseer');
      const exposed=watchers.filter(p=>{
        const t=map.catchAt(p.at.e,p.at.n);
        return t!==null && t<=now && now-t<20;
      });
      assert.equal(exposed.length,0,key);
      sample.push([step,isoOf(now),state.heat.toFixed(2),state.roof,walkers.length,exposed.length]);
    }
    console.log(detail,key,streetAt===null?'outside':isoOf(streetAt),isoOf(tc),JSON.stringify(sample));
    assert.equal(streetKind(-1,m+10),'fleeing');
    assert.equal(streetKind(-60,m+60),'none');
  }
  smoke.dispose();
  for(const ref of doc.refuges) {
    const [e,n]=ref.local[0];
    post=null;
    now=minutesOf('1871-10-09T01:00');
    assert.equal(refuges.outdoors({e,n},2000,6000).length,0);
    for (const time of ['03:30','07:00','10:00','18:30']) {
      now=minutesOf('1871-10-09T'+time);
      const arrivals=refuges.outdoors({e,n},2000,6000).filter(p=>p.person.startsWith('refuge:'+ref.id+':'));
      assert.ok(arrivals.length>0,ref.id);
      for(const p of arrivals){
        assert.ok(!isWater(p.at.e,p.at.n) && clearOfFire(p.at.e,p.at.n),p.person);
        // The 10:00 sample also clears the interpolated 20-minute front.
        // Earlier the clock crosses open sand where no structure burns.
        if(time==='10:00' && p.activity==='stand'){
          const t=map.catchAt(p.at.e,p.at.n);
          assert.ok(t===null || t>now || now-t>=20,p.person);
        }
      }
      console.log(detail,time,ref.id,arrivals.length);
    }
    let edge=0, walks=0;
    for(const person of refuges.laid(ref.id)){
      if(person.edge)edge++;
      for(const to of [person.edge,person.mill]){
        if(!to)continue;
        walks++;
        const count=Math.ceil(Math.hypot(to.e-person.e,to.n-person.n));
        for(let i=0;i<=count;i++){
          const e=person.e+(to.e-person.e)*i/Math.max(1,count);
          const n=person.n+(to.n-person.n)*i/Math.max(1,count);
          assert.ok(!isWater(e,n) && clearOfFire(e,n),ref.id);
        }
      }
    }
    console.log(ref.id,walks,'short or shore walks,',edge,'to shore');
    if(ref.shore)assert.ok(edge>100);
    assert.ok(walks>0);
    post=AFTER_CROWD;
    assert.equal(refuges.outdoors({e,n},2000,6000).length,0);
  }
});
