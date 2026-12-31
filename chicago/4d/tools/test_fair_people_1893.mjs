// SPDX-License-Identifier: GPL-3.0-or-later
// Run by test_fair_districts.mjs against the actual Full and Light footprints.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extraId, extraClass } from '../renderers/web/js/stand-ins.js';
import * as THREE from 'three';
import { insideDeck } from '../renderers/web/js/deck-surface.js';
import { createFairPeople, fairFooting } from '../renderers/web/js/fair-people-1893.js';
import { createCrowdWalkers } from '../renderers/web/js/crowd-walkers.js';

export async function checkFairPeople({ walker, terrain, dry, detail, city }) {
  let hour = 9.25;
  // Ground clearance still covers the entire lane register.
  const source = createFairPeople(() => hour, {survey:true});
  const live = createFairPeople(() => hour).outdoors({e:3199,n:-11086},10000,1000);
  assert.equal(live.filter(p=>p.role!=='visitor').length,22);
  assert.ok(Math.abs(live.filter(p=>p.path).length/237-.5)<.06);
  const eye = {e:3199, n:-11086};
  const all = () => source.outdoors(eye, 10000, 1000);
  const people = all();
  assert.equal(new Set(people.map(p => p.person)).size, people.length);
  const { persons } = JSON.parse(await readFile(new URL('../assets/humans/web/hm08_variation_persons.json',import.meta.url)));
  for (const asset of source.assetIds) {
    const kind = extraClass(extraId('fair1893-test',asset));
    assert.equal(kind.child, asset.startsWith('child_'));
    const female = /frances|christine|ryan_kate|reynolds_mary|child_girl/.test(asset);
    assert.equal(kind.sex, female ? 'f' : 'm', asset);
  }
  assert.ok(people.every(p=>p.wholeNear), 'no simplified figures up close, including attendants');
  const paths = people.filter(p => p.path);
  assert.equal(paths.length, 237);
  assert.ok(people.filter(p => !p.path).every(p => !p.sightAt), 'leave workers and families in place');
  const { sightAt } = paths[0];
  assert.equal(sightAt({ e: 3195, n: -11083, heading: 90 })?.height, 25);
  assert.equal(sightAt({ e: 3195, n: -11083, heading: 270 }), null, 'already past the Wheel');
  assert.equal(sightAt({ e: 4803, n: -11965, heading: 180 })?.height, 7);
  assert.equal(sightAt({ e: 5160, n: -11914, heading: 63 })?.height, 16);
  assert.equal(sightAt({ e: 4480, n: -11392, heading: 180 }), null, 'no attraction on the island path');
  assert.equal(paths[0].path, all().find(p=>p.person === paths[0].person).path);
  assert.deepEqual(source.outdoors(eye, 35, 3), people.slice(0,3));
  assert.ok(source.outdoors(eye, 35, 60).length < 20);
  for (const [role,count] of Object.entries({ticket:5,gate:4,service:1,refreshments:8,grounds:4,visitor:255})) {
    assert.equal(people.filter(p=>p.role === role).length, count, role);
  }
  const children = people.filter(p=>p.asset_id.startsWith('child_'));
  assert.equal(children.length, 6);
  for (const child of children) {
    const adult = people.find(p=>p.person === child.person.replace('companion','party'));
    assert.ok(Math.hypot(adult.at.e-child.at.e, adult.at.n-child.at.n)<1.2);
  }
  hour = 7.49;
  assert.equal(all().length, 0);
  hour = 7.5;
  assert.ok(all().some(p=>p.role==='ticket'));
  hour = 20;
  assert.ok(all().some(p=>p.path) && all().every(p=>!p.north && !p.asset_id.startsWith('child_')));
  hour = 23;
  assert.equal(all().length, 0);

  // Cross-check the fast sampler against the rendered triangles. These
  // include indexed courts, unindexed streets and uncovered soil.
  const surfaces = city.group.children.filter(m=>/^context:fair:(walk:|midway$|streets$)/.test(m.name));
  const ray = new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  let paved = 0;
  for (const p of people.filter(p=>!p.path)) {
    const {e,n} = p.at;
    ray.ray.origin.set(e,12,-n);
    const hit = ray.intersectObjects(surfaces,false)[0];
    const height = fairFooting(city,e,n);
    if (hit) {
      assert.ok(Math.abs(height-hit.point.y)<.001,p.person);
      paved++;
    } else assert.equal(height,null,p.person);
  }
  assert.ok(paved>=20);
  assert.equal(fairFooting(city,0,0),null);
  const idle = {forward:0,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  // These two posts are behind the service rail, inside the public collision
  // boundary. Check their footing, headroom and line of sight over the counter
  // instead of trying to teleport a customer through the wall.
  const staff = new Map([
    ['fair1893-comfort-lunch','comfort_bicycle:1'],
    ['fair1893-popcorn','popcorn_lemonade_1893']
  ]);
  const counters = city.group.children.filter(m=>m.name.startsWith('context:fair:district:') ||
    m.name==='context:fair:popcorn_lemonade_1893');
  let samples = 0;
  for (const p of people) {
    assert.ok(p.person.startsWith('fair1893-') && p.far && source.assetIds.includes(p.asset_id));
    if (p.dress_of) assert.ok(persons[p.dress_of]?.dress, p.dress_of);
    if (p.role==='refreshments' || p.role==='gate') assert.equal(typeof p.outfitPin,'function');
    if (staff.has(p.person)) {
      const {e,n,heading_deg}=p.at;
      const fp=city.footprintsNear(e,n).find(f=>f.id===staff.get(p.person));
      assert.ok(fp && insideDeck(e,n,fp.pts) && dry(e,n),p.person);
      // Match the height used by the live figure on a paved court.
      const a=heading_deg*Math.PI/180, y=fairFooting(city,e,n) ?? terrain.walkHeight(e,n);
      if (p.person==='fair1893-popcorn') assert.ok(y>terrain.walkHeight(e,n)+.07,'counter paving');
      const look=new THREE.Vector3(Math.sin(a),0,-Math.cos(a));
      const cast=(h,dir)=> {
        ray.set(new THREE.Vector3(e,y+h,-n),dir);
        return ray.intersectObjects(counters,false)[0]?.distance ?? Infinity;
      };
      assert.ok(cast(1.55,look)>2,p.person+' window');
      const rail=cast(.72,look);
      assert.ok(rail>.34 && rail<1.35,p.person+' counter '+rail);
      assert.ok(cast(1.8,new THREE.Vector3(0,-1,0))>1.70,p.person+' clear');
      staff.delete(p.person);
      continue;
    }
    const [a,b] = p.path ?? [[p.at.e,p.at.n],[p.at.e,p.at.n]];
    const steps = Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.43));
    for (let j=0;j<=steps;j++) {
      const e=a[0]+(b[0]-a[0])*j/steps, n=a[1]+(b[1]-a[1])*j/steps;
      walker.teleport({local_e:e,local_n:n,yaw_deg:0,pitch_deg:0});
      walker.update(.025,idle);
      // T-4612: on the Grand Basin's terrace a fairgoer walks its paving, over the bank beneath.
      const quay = city.decks.find(d=>d.kind==='terrace' && String(d.id).startsWith('basin-quay') && insideDeck(e,n,d.pts));
      assert.ok(dry(e,n) && Math.hypot(walker.state.e-e,walker.state.n-n)<.01 &&
        Math.abs(walker.state.groundY-(quay ? quay.y : terrain.walkHeight(e,n)))<.14, p.person+' at '+e+','+n);
      samples++;
    }
  }
  assert.equal(staff.size,0);
  // When a worker gets a rig, it must keep the job and release any
  // costume detail on both a body replacement and final removal.
  const humans = { createActor(instance, {identity}) {
    assert.equal(identity.personId, null);
    return { body:{}, instance, update(){}, setState(s){this.state=s;}, setTask(t){this.task=t;} };
  }};
  const near = createCrowdWalkers({humans,scene:'1893',tier:()=>detail});
  let pins = 0;
  for (const [role,task] of [['grounds','sweep'],['service','inspect'],['gate','inspect']]) {
    const p = people.find(p=>p.role===role);
    const {actor} = near.stand({key:p.person, assetId:p.asset_id, ...p.at, task:p.task,
      outfitPin(){ pins++; return ()=>pins--; }});
    assert.equal(actor.state,'working');
    assert.equal(actor.task,task);
    near.update(.01,eye);
    actor.body = {};
    near.update(.01,eye);
    assert.equal(pins,1);
    near.clear();
    assert.equal(pins,0);
  }
  console.log('1893', detail, people.length, 'fairgoers and staff,', samples, 'ground samples');
}
