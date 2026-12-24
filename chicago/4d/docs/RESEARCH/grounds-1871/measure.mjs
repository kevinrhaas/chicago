// T-4476. Run from chicago/4d. Check the five reconstructed approaches in scene metres.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const src=path.resolve('renderers/web/js/street-surfaces-1871.js');
const vendor=pathToFileURL(path.resolve('renderers/web/vendor/three-0.185.1')+'/').href;
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(s,c,next){
    if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
    if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
    return next(s,c);
  }`),import.meta.url);
const {WORKS_GROUND:{walks}}=await import(pathToFileURL(src));
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function model(name){
  const id=name+'_1871',s=read('data/sidecars/1871/'+id+'.json');
  assert.equal(s.target_date,'1871-10-08');
  const p=s.placement,a=p.rotation_deg*Math.PI/180,c=Math.cos(a),d=Math.sin(a);
  const {blocks,steps}=s.attributes.composition.value;
  return {blocks,steps,place:(u,v)=>[p.local_e+u*c+v*d,p.local_n-u*d+v*c]};
}
const tower=model('chicago_water_tower'), pump=model('chicago_pumping_station');
const yard=model('water_tower_grounds'), works=model('pumping_works_grounds');
const flight=tower.steps.find(s=>s.face==='W');
const [u,v,right]=tower.blocks[flight.block].box;
const [left,front,end]=pump.blocks.find(b=>b.name==='the front pavilion').box;
const goals=[tower.place((u+right)/2,v),tower.place(u-flight.n*(flight.tread??.32),v+(flight.s0+flight.s1)/2),pump.place((left+end)/2,front)];
const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b);
assert.equal(walks.length,5);
goals.forEach((goal,i)=>{
  const gap=dist(walks[i].line.at(-1),goal);
  console.log(['Tower south','Tower west','Works pavilion'][i],goal.map(n=>n.toFixed(3)),gap.toFixed(3),'m');
  assert.ok(gap<.06,'walk stops short of its threshold or stair');
});
const trunk=walks[2].line;
for(const {line} of walks.slice(3)){
  const [x,y]=line.at(-1);
  assert.ok(trunk.some(([e,n],i)=>i>0&&e===x&&trunk[i-1][0]===x&&y>=trunk[i-1][1]&&y<=n),'disconnected Pine Street branch');
}
for(const [i,model,axis,pair] of [[0,yard,0,[0,1]],[1,yard,1,[2,3]],[2,works,0,[0,1]],[3,works,1,[2,3]],[4,works,1,[3,4]]]){
  const kerbs=model.blocks.filter(b=>b.name.includes('kerb'));
  const [a,b]=pair.map(index=>kerbs[index].box);
  const lo=model.place(a[2],a[3])[axis],hi=model.place(b[0],b[1])[axis];
  const mid=walks[i].line[0][axis],half=walks[i].width/2;
  console.log('Opening',i+1,(hi-lo).toFixed(2),'m, centre offset',Math.abs(mid-(lo+hi)/2).toFixed(3),'m');
  assert.ok(mid-half>=lo&&mid+half<=hi,'walk clips gate');
}

// Keep the existing building camera fixed when comparing the north rail.
const square=model('court_house_square'), house=model('cook_county_court_house');
const camera=read('data/reference_views/cook_county_court_house_1871/loc_1s12325.json');
const bearing=read('data/sidecars/1871/cook_county_court_house_1871.json').placement.rotation_deg;
const theta=(bearing+camera.yaw_deg)*Math.PI/180;
const [eyeE,eyeN]=house.place(...camera.eye);
function column([e,n]){
  const dx=e-eyeE,dy=n-eyeN;
  return camera.principal_px[0]+camera.focal_px*(dx*Math.cos(theta)-dy*Math.sin(theta))/
    (dx*Math.sin(theta)+dy*Math.cos(theta));
}
const piers=square.blocks.filter(b=>b.name.startsWith("the north gate's"));
const west=piers.find(b=>b.name.endsWith("west pier")).box;
const east=piers.find(b=>b.name.endsWith("east pier")).box;
const center=(west[2]+east[0])/2, fence=west[3];
const stair=house.steps.find(s=>s.face==='N'), portico=house.blocks[stair.block].box;
const axis=portico[2]-(stair.s0+stair.s1)/2;
const foot=house.place(axis,portico[3]+stair.n*stair.tread);
console.log('Randolph opening, px', [east[0],west[2]].map(u=>column(square.place(u,fence)).toFixed(1)));
console.log('Stair centre, px',column(foot).toFixed(1),'gate to foot, m',dist(foot,square.place(center,fence)).toFixed(2));
console.log('Tower to hall centres, m',dist(tower.place(7.65,7.65),pump.place(21.64,9.145)).toFixed(2));
console.log('Door centres, m',dist(tower.place(right,7.65),goals[2]).toFixed(2));
