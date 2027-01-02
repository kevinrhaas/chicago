#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4284, T-4333. Use --json for the first stopping point in each direction.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { insideDeck, deckHeightAt } = await import('../renderers/web/js/deck-surface.js');
const { createWalker, WALK } = await import('../renderers/web/js/walker.js');

const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));

const required = new Set([
  'Electricity canal promenade', 'South Canal east landing', 'Implements and South Pond',
  'Casino south terrace', 'North Canal east bank', 'La Rábida inlet bank',
  'East wing forecourt', 'Spanish court approach', 'Fine Arts viewpoint walk',
  'Swedish approach', 'Fifty-ninth Street entrance boulevard', 'Western concessions',
  'Choral Hall south entrance', 'Swedish restaurant', 'Fisheries lagoon walk',
  'Federal approach from the inlet', 'North Lagoon promenade', 'North Lagoon federal landing',
  'Island central loop', 'Island south landing path', 'Germany, oriel end to the avenue'
]);
const paths = [], stops = [];
for (const district of ['honor','north','midway']) {
  const url = new URL('traces/fairgrounds/1893/'+district+'-walks.json',dataBase);
  // Use district and row, since the names need not be unique. Keep polygons
  // out of the pedestrian test. They describe paving, not directed walks.
  const {features} = JSON.parse(await readFile(url));
  features.forEach(({name,line,start_at,end_at},row)=>{
    if (start_at) stops.push({name,point:line[0],target:start_at});
    if (end_at) stops.push({name,point:line.at(-1),target:end_at});
    if (line) paths.push({district,row:row+1,name,line});
  });
}
assert.ok(paths.length>=483);
// T-4491 through T-4495. The short gate walks every line that stopped
// on the December 20 audit build. Keep the full, unfiltered run as the
// default. Use names so adding a polygon doesn't change the selection.
const audit = new Set([
  'honor:Implements and South Pond',
  'honor:Casino south terrace',
  'honor:Leather north crossing',
  'honor:La Rábida inlet bank',
  'north:Stony Island gate walk',
  'north:North entrance',
  'north:States at the northwest bend',
  'north:Northern pier entrance',
  'north:Great Britain walk',
  'north:Sixty-second Street approach',
  'north:Service quarter link',
  'north:Intramural 62nd Street station stair path, second platform',
  'midway:Cottage Grove entrance to the Midway',
  'midway:East viaduct alignment',
  'midway:South entrance passage at Irish Industries',
  'midway:South entrance by the bonded warehouse',
  'midway:67th Street service walk',
]);
const audited = paths.filter(p=>audit.has(p.district+':'+p.name));
assert.deepEqual(new Set(audited.map(p=>p.district+':'+p.name)),audit);
assert.equal(audited.length,17);
const routes = process.argv.includes('--audit') ? audited : paths;

assert.ok(stops.length>=57);
assert.ok(stops.filter(s=>s.target.includes(':stairs:')).length>=13);
assert.deepEqual(new Set(paths.map(p=>p.name).filter(n=>required.has(n))),required);
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e,n) => field.contains(e,n) && field.sample(e,n)>field.meta.water_surface_m;
const terrain = {surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!dry(e,n)};
const {bearingToYaw}=await import('../renderers/web/js/terrain.js');
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};

// T-4498. Check both the survey direction and the actual meshes at the
// verge. A correct destination printed on the wrong side is a wrong turn.
const { boards, pails } = await import('../renderers/web/js/fair-verges-1893.js');
const { notices, vessels } = await import('../renderers/web/js/fair-directions-1893.js');
const { pavingOf } = await import('../renderers/web/js/fair-throng-1893.js');
const { SOUTH_LINES } = await import('../renderers/web/js/overhead-lamps-1893.js');
const { visitorBoards } = await import('../renderers/web/js/visitor-notes-1893.js');
function checkVerges(city) {
  const pavement=pavingOf(city.doc.fair_walks);
  const seen=new Set();
  const ray=new THREE.Raycaster();
  function verify(id,e,n,name,angle=0,height=1.5,onPavement=false) {
    assert.ok(!seen.has(id),id);
    seen.add(id);
    const fp=city.footprintsNear(e,n).find(f=>f.id===id);
    assert.ok(fp,id+' missing from walking index');
    for(const [x,y] of [[e,n],...fp.pts]){
      assert.ok(dry(x,y),id+' in water');
      assert.equal(pavement.at(x,y)>0,onPavement,id+' ground finish');
    }
    const mesh=city.group.getObjectByName('context:fair:'+name);
    assert.ok(mesh,name);
    const base=field.sample(e,n);
    const a=angle*Math.PI/180, towards=new THREE.Vector3(-Math.sin(a),0,-Math.cos(a));
    ray.set(new THREE.Vector3(e,base+height,-n).addScaledVector(towards,-1),towards);
    const hit=ray.intersectObject(mesh,false)[0];
    assert.ok(hit && hit.distance<1.35 && hit.point.y<=fp.top+.02,id+' missing or displaced');
  }
  for(const [key,metres,side,e,n,angle,back,onward] of boards) {
    const walk=paths.find(p=>p.district[0]+p.row===key);
    assert.ok(walk && back && onward && back!==onward,key);
    const line=new THREE.CurvePath();
    const v=walk.line.map(p=>new THREE.Vector2(...p));
    for(let i=1;i<v.length;i++) line.add(new THREE.LineCurve(v[i-1],v[i]));
    const at=m=>line.getPoint(m/line.getLength());
    const theta=angle*Math.PI/180, right=new THREE.Vector2(Math.cos(theta),Math.sin(theta));
    const ahead=at(metres+3).sub(at(metres-3)).normalize();
    const toWalk=at(metres).sub(new THREE.Vector2(e,n)).normalize();
    assert.ok(right.dot(ahead)*side>.999 && right.cross(toWalk)<-.999,key+' turned away from route');
    verify('direction_'+key+'_'+metres,e,n,'fair_directions_1893:'+key[0],angle,1.605);
  }
  for(const [site,,e,n,angle,,,,top] of notices) verify(site.id,e,n,site.id,angle,top>1 ? top-.15 : .42);
  for(const [id,e,n] of pails) verify('pail_'+id,e,n,'fair_pails_1893',0,.55);
  vessels.forEach(([site,,e,n,angle],i)=>{
    const id=site.id+':'+i;
    verify(id,e,n,id,angle,.4,true);
  });
  SOUTH_LINES.forEach(([e,n,de,dn,count],line)=>{
    for(let i=0;i<count;i++) verify('supply_pole_'+line+'_'+i,e+i*de,n+i*dn,'overhead-supply:'+line);
  });
  assert.equal(boards.length,57);
  assert.equal(pails.length,45);
  assert.equal(seen.size,128);

  // T-4503. Test the signs on the actual verges, including both faces.
  const buildings=city.doc.fair_districts.flatMap(d=>d.buildings);
  const hosts=buildings.filter(b=>city.fairRecord(b.id).sidecar.research_note!==b.note);
  assert.equal(hosts.length,82);
  const serviceNote = id => city.fairRecord(id).sidecar.research_note;
  for (const [id, count] of Object.entries({
    palace_fine_arts: 12, manufactures_liberal_arts: 8, electricity_building: 4,
    fair_railway_terminal: 4, agriculture_hall: 2, fisheries: 2,
  })) {
    assert.ok(serviceNote(id).includes(`lists ${count} parcel checkrooms here`), id);
    assert.match(serviceNote(id), /ten cents.*at pickup/);
  }
  assert.match(serviceNote('service_building'), /Emergency Hospital.*four wards.*slept upstairs.*overnight.*ambulances.*telephone/);
  assert.match(serviceNote('transportation_building'), /Golden Door.*north end.*chair or litter.*17 stretchers/);
  assert.match(serviceNote('machinery_hall'), /ambulance.*Midway.*Flinn.*two land stations.*medical launch.*Western Union/);
  for (const id of ['army_hospital','ducker_hospital','terminal_fire_guard'])
    assert.doesNotMatch(serviceNote(id), /Emergency Hospital/);
  assert.match(serviceNote('forestry_building'), /railway station.*colored transfer check/);
  assert.match(serviceNote('comfort_bicycle'), /home and temporary addresses for free/);
  assert.doesNotMatch(serviceNote('exposition_casino'), /\d+ parcel checkrooms/);
  assert.match(serviceNote('administration_building_1893'), /southeast pavilion.*four counters.*72 operators.*Postal Telegraph/);
  assert.match(serviceNote('manufactures_liberal_arts'), /lunch counters.*two branch offices/);
  for (const id of ['electricity_building','machinery_hall','agriculture_hall','exposition_casino',
    'fair_railway_terminal','ferris_wheel']) assert.match(serviceNote(id), /Western Union branch/);
  assert.doesNotMatch(serviceNote('ferris_power_house'), /Western Union/);
  assert.match(city.fairRecord('hygeia_cooling_plant').sidecar.research_note,
    /167 booths.*372 taps.*100 Pasteur-Chamberland filters/);
  assert.match(city.fairRecord('womans_building').sidecar.research_note,/Free toilets.*southeast stairs/);
  assert.match(city.fairRecord('comfort_bicycle').sidecar.research_note,/likely but unconfirmed/);
  assert.doesNotMatch(city.fairRecord('state_utah').sidecar.research_note,/free toilets/i);
  for(const [host,title,sub,key,m,e,n,angle,side] of visitorBoards) {
    const id='visitor_board_'+host;
    assert.ok(title && sub && Math.abs(side)===1 && Number.isFinite(m));
    // The Columbian Fountain, set where the photographs show it, covers the verge by Electricity;
    // that one board stands on the gravel beside the path.
    verify(id,e,n,id,angle,1.61,host==='electricity_building');
    const path=paths.find(p=>p.district[0]+p.row===key);
    const route=new THREE.CurvePath();
    for(let i=1;i<path.line.length;i++) route.add(new THREE.LineCurve(
      new THREE.Vector2(...path.line[i-1]),new THREE.Vector2(...path.line[i])));
    const post=new THREE.Vector2(e,n);
    const theta=angle*Math.PI/180;
    const right=new THREE.Vector2(Math.cos(theta),Math.sin(theta));
    const approach=route.getPoint(m/route.getLength()).sub(post).normalize();
    assert.ok(right.cross(approach)<-.999,id+' turned away from the path');
    const b=hosts.find(b=>b.id===host);
    const box=new THREE.Box2().setFromPoints(b.parts[0].pts.map(p=>new THREE.Vector2(...p)));
    const bearing=box.getCenter(new THREE.Vector2()).sub(post).normalize();
    assert.ok(right.dot(bearing)*side>.65,id+' pointing away from its host');
    const mesh=city.group.getObjectByName('context:fair:'+id);
    const normal=new THREE.Vector3(Math.sin(theta),0,Math.cos(theta));
    const origin=new THREE.Vector3(e,field.sample(e,n)+1.61,-n);
    ray.set(origin.addScaledVector(normal,-1),normal);
    assert.ok(ray.intersectObject(mesh,false)[0]?.distance<1,id+' reverse');
  }
  assert.equal(visitorBoards.length,22);
  verify('popcorn_lemonade_1893',4526,-11977,'popcorn_lemonade_1893',23,3.85,true);
  const ciderId='orange_cider_1893';
  verify(ciderId,4647.1,-11217.9,ciderId,-102.5,.6,true);
  assert.equal(city.footprintsNear(4647.1,-11217.9).find(f=>f.id===ciderId).pts.length,8);
  // T-4505. Only the lawn dividers stand off the paved counter approach.
  verify('terminal_bench_1893',4523.784,-11984.372,'terminal_bench_1893',102,.72,true);
  verify('terminal_box_1893',4528.858,-11991.539,'terminal_box_1893',12,.66,true);
  for (const [side,e,n] of [['south',4528.927,-11981.538],['north',4523.272,-11971.292]]) {
    const id='terminal_lawn_1893:'+side;
    verify(id,e,n,id,23,.41);
  }
  for (const [e,n] of [[4528.094,-11991.863],[4521.098,-11980.167],[4514.997,-11967.765]]) {
    assert.ok(city.doc.fair_furnishings.some(([kind,x,y,h])=>kind==='lantern'&&x===e&&y===n&&h===6.2));
    assert.ok(city.footprintsNear(e,n).some(f=>f.id==='terminal_lamp_'+e));
    assert.ok(pavement.at(e,n)>0 && dry(e,n),'arc lamp on dry paving');
  }

}

for(const detail of ['full','light']){
  const original=globalThis.fetch;
  let city;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url));
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  }finally{globalThis.fetch=original;}
  checkVerges(city);
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  if (routes === paths) {
    const { checkFairPeople } = await import("./test_fair_people_1893.mjs");
    await checkFairPeople({walker,terrain,dry,detail,city});
  }
  const {state}=walker;

  const idle = {...move,forward:0};
  function walk(line) {
    assert.ok(line.length>=2 && line.every(p=>p.every(Number.isFinite)));
    const [x,y] = line[0];
    const location = () => [state.e,state.n].map(x=>+x.toFixed(2));
    if (!dry(x,y)) return {reason:'wet start',at:line[0]};
    walker.teleport({local_e:x,local_n:y});
    walker.update(.05,idle);
    if (Math.hypot(x-state.e,y-state.n)>.01) return {reason:'displaced start',at:location()};
    for (const [e,n] of line) {
      const distance = () => Math.hypot(e-state.e,n-state.n);
      while (distance()>.19) {
        const before = distance(), grade = state.groundY;
        state.yaw = bearingToYaw(Math.atan2(e-state.e,n-state.n)*180/Math.PI);
        walker.update(.05,move);
        if (!dry(state.e,state.n)) return {reason:'wet',at:location()};
        if (state.flying || Math.abs(grade-state.groundY)>.35) return {reason:'height',at:location()};
        if (distance()>before-.005) return {reason:'stalled',at:location()};
      }
    }
    return null;
  }
  // Reach the counter from the Transportation walk and return around
  // the west wall without ever having to cross the low lawn cord.
  const window=[4525.826,-11981.094];
  const approach=[[4514.485,-11985.907],[4523.764,-11981.969],window,
    [4523.626,-11982.028],[4520.343,-11974.295],[4513.118,-11977.362]];
  const court=pavingOf(city.doc.fair_walks);
  for (let i=1;i<approach.length;i++){
    const [a,b]=approach[i-1],[c,d]=approach[i];
    for (let j=0;j<=50;j++) assert.ok(court.at(a+(c-a)*j/50,b+(d-b)*j/50)>0,
      detail+' gap in the Terminal counter approach, leg '+i+' sample '+j);
  }
  assert.equal(walk(approach),null,detail+' west approach');
  assert.equal(walk([...approach].reverse()),null,detail+' return from the counter');
  assert.equal(walk([[4526.98,-11983.55],window])?.reason,'stalled',detail+' south lawn cord');

  // Approach each angled counter from the North Lagoon promenade, then
  // check that walking further would hit the wall below the serving bay.
  for(const angle of [-102.5,-57.5]){
    const a=angle*Math.PI/180;
    const at=r=>[4647.1+r*Math.sin(a),-11217.9-r*Math.cos(a)];
    const window=at(2.1),start=at(6);
    assert.equal(walk([start,window]),null,detail+' cider approach');
    assert.equal(walk([window,start]),null,detail+' cider return');
    assert.equal(walk([window,at(0)])?.reason,'stalled',detail+' cider counter');
  }

  // Keep the visitor at the named facade. Moving an endpoint far down
  // the walk could make a round trip pass while losing the approach.
  const paving = city.group.children.filter(m=>m.name.startsWith('context:fair:walk:'));
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0,-1,0);
  for (const {name,point:[e,n],target} of stops) {
    const id = target.split(':stairs:')[0];
    const fp = city.footprintsNear(e,n).find(f=>f.id===id);
    assert.ok(fp,name+' missing '+id);
    const faces = fp.walls ?? fp.pts.map((a,i)=>({a,b:fp.pts[(i+1)%fp.pts.length]}));
    const gap = Math.min(...faces.map(({a,b,half=0})=>{
      const p = new THREE.Vector2(e,n), start = new THREE.Vector2(...a);
      const span = new THREE.Vector2(...b).sub(start);
      const delta = p.sub(start);
      const t = THREE.MathUtils.clamp(delta.dot(span)/(span.lengthSq() || 1),0,1);
      return delta.addScaledVector(span,-t).length()-half;
    }));
    assert.ok(gap>WALK.radius && gap<1,name+' wall clearance '+gap);
    if (target!==id) {
      const top = city.decks.find(d=>d.id===target);
      assert.ok(top && insideDeck(e,n,top.pts),name+' off the landing');
      walker.teleport({local_e:e,local_n:n});
      assert.ok(Math.abs(state.groundY-deckHeightAt(top,e,n))<.01,name+' landing height');
    } else {
      ray.ray.origin.set(e,field.sample(e,n)+1,-n);
      assert.ok(ray.intersectObjects(paving,false).length,name+' off the paving');
    }
  }

  // The pond shoulder came through a 2 m paving triangle here in Light.
  // Check the rendered surface against grade, independently of the walker.
  const crest = field.sample(4195,-10595);
  ray.ray.origin.set(4195,crest+1,10595);
  const [hit] = ray.intersectObjects(paving,false);
  assert.ok(hit && hit.point.y > crest+.04 && hit.point.y < crest+.1,
    detail+' Stony Island paving at the pond shoulder');

  const misses = [];
  for (const {line,...p} of routes) {
    const forward = walk(line), reverse = walk([...line].reverse());
    if (forward || reverse) misses.push({...p,forward,reverse});
  }
  const result = {detail,total:routes.length,clear:routes.length-misses.length,
    checkedStops:stops.length,misses};
  if (process.argv.includes('--json')) console.log(JSON.stringify(result));
  else console.log(detail, result.clear, 'of', result.total, 'complete lines in both directions,',
    stops.length, 'wall and landing checks');
  assert.deepEqual(misses,[],detail+' complete routes');
  city.dispose();
}
