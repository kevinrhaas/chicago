// SPDX-License-Identifier: GPL-3.0-or-later
// Run by test_fair_districts.mjs against the actual Full and Light footprints.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extraId, extraClass } from '../renderers/web/js/stand-ins.js';
import { createFairPeople } from '../renderers/web/js/fair-people-1893.js';
import { createCrowdWalkers } from '../renderers/web/js/crowd-walkers.js';

export async function checkFairPeople({ walker, terrain, dry, detail }) {
  let hour = 9.25;
  const source = createFairPeople(() => hour);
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
  const paths = people.filter(p => p.path);
  assert.equal(paths.length, 237);
  assert.equal(paths[0].path, all().find(p=>p.person === paths[0].person).path);
  assert.deepEqual(source.outdoors(eye, 35, 3), people.slice(0,3));
  assert.ok(source.outdoors(eye, 35, 60).length < 20);
  for (const [role,count] of Object.entries({ticket:5,gate:4,service:1,refreshments:6,grounds:4,visitor:255})) {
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

  const idle = {forward:0,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  let samples = 0;
  for (const p of people) {
    assert.ok(p.person.startsWith('fair1893-') && p.far && source.assetIds.includes(p.asset_id));
    if (p.dress_of) assert.ok(persons[p.dress_of]?.dress, p.dress_of);
    if (p.role==='refreshments' || p.role==='gate') assert.equal(typeof p.outfitPin,'function');
    const [a,b] = p.path ?? [[p.at.e,p.at.n],[p.at.e,p.at.n]];
    const steps = Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.43));
    for (let j=0;j<=steps;j++) {
      const e=a[0]+(b[0]-a[0])*j/steps, n=a[1]+(b[1]-a[1])*j/steps;
      walker.teleport({local_e:e,local_n:n,yaw_deg:0,pitch_deg:0});
      walker.update(.025,idle);
      assert.ok(dry(e,n) && Math.hypot(walker.state.e-e,walker.state.n-n)<.01 &&
        Math.abs(walker.state.groundY-terrain.walkHeight(e,n))<.14, p.person+' at '+e+','+n);
      samples++;
    }
  }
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
