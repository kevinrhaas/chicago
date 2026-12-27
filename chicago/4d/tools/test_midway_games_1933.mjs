#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4667. Run the game from each real standing point against each target.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';
const root = new URL('../',import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/',root);
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE = await import('three');
const { nearbyGame } = await import('../renderers/web/js/midway-play-1933.js');
const { createMidwayGames } = await import('../renderers/web/js/midway-games-1933.js');
const data = name=>JSON.parse(fs.readFileSync(new URL('data/'+name+'.json',root)));
const site = data('context/1933').fair_districts.flatMap(d=>d.buildings).find(s=>s.id==='midway_games');
const field = await loadHeightfield(data('scenes/1933').terrain_epoch);
const world = new THREE.Group();
const games = createMidwayGames({site,ground:field.sample,world});
assert.equal(games.bays.length,24);
assert.equal(new Set(games.bays.map(b=>b.id)).size,24);
assert.ok(!games.play());
assert.equal(games.update(1),null);
const resources = new Set();
let hits = 0;
for (const bay of games.bays) {
  assert.equal(nearbyGame(games.bays,bay), bay, 'approach offers the game in front');
  assert.equal(nearbyGame(games.bays,bay,'stander:fair1933-'+bay.id), bay, 'operator offers the same game');
  assert.equal(nearbyGame(games.bays,bay,'stander:elsewhere'), null);
  assert.equal(nearbyGame([bay],{...bay,yaw:bay.yaw+Math.PI}), null, 'turned away');
  assert.equal(nearbyGame([bay],{...bay,e:bay.e-3*Math.sin(bay.yaw),
    n:bay.n+3*Math.cos(bay.yaw)}), null, 'behind the counter');
  const cam = new THREE.PerspectiveCamera(59,1.5,.1,20);
  cam.position.set(bay.e,bay.y+1.65,-bay.n);
  cam.rotation.set(-.20,bay.yaw,0,'YXZ');
  cam.updateMatrixWorld();
  const aimPoints = new Set();
  const count = {hoop:5,roll:3,fish:7}[bay.kind];
  for (let attempt=0;attempt<=count;attempt++) {
    assert.ok(games.start(bay));
    assert.equal(world.children.length,1);
    const rig = world.children[0];
    const track = object => {
      resources.add(object);
      object.addEventListener('dispose',()=>resources.delete(object));
    };
    for (const item of rig.children) {
      track(item.geometry);
      if(!resources.has(item.material)) track(item.material);
    }
    const mark = rig.children.filter(m=>m.material.color.getHex()===0xffcf24);
    const target = mark.reduce((s,m)=>s+m.position.x,0)/mark.length;
    if (!attempt) assert.notEqual(target,0,'opening shot needs an aim');
    if (attempt<count) aimPoints.add(target);
    const span = {hoop:1.1,roll:1.12,fish:1.155}[bay.kind];
    const miss = attempt===count;
    const value = miss ? (target>0?-1:1) : target/span;
    const bead = rig.children.find(m=>m.geometry.type==='SphereGeometry' && m.geometry.parameters.radius===.042);
    let prior = -Infinity;
    for(let i=-50;i<=50;i++){
      games.aim(i/50);
      assert.ok(bead.position.x>prior,'continuous left-to-right travel');
      prior=bead.position.x;
    }
    games.aim(value);
    rig.updateMatrixWorld(true);
    if(!miss) {
      const sight = bead.getWorldPosition(new THREE.Vector3()).project(cam);
      const marks = mark.map(m=>m.getWorldPosition(new THREE.Vector3()).project(cam));
      const center = marks.reduce((s,m)=>s+m.x,0)/mark.length;
      assert.ok(Math.abs(sight.x-center)<.01,'the bead lines up with the mark');
      assert.ok(Math.abs(center)<1 && marks.every(m=>Math.abs(m.y)<1),'target in view');
    }
    const before = rig.children.map(m=>m.position.clone());
    assert.equal(games.update(.5),null);
    assert.ok(games.play());
    assert.ok(!games.play(),'no second play during a shot');
    games.aim(-value);
    assert.equal(games.update(.21),null);
    assert.ok(rig.children.some((m,i)=>m.position.distanceTo(before[i])>.06),'prop moves in the scene');
    let result = null;
    for(let frame=0;!result && frame<90;frame++) result = games.update(attempt%2 ? 1/60 : .17);
    assert.equal(result.win,!miss,bay.id);
    assert.ok(result.detail);
    assert.equal(games.update(5),null,'exactly one result');
    assert.ok(!games.play());
    const prize = rig.children.find(m=>m.geometry.parameters.width===.29);
    if (miss) assert.ok(!prize);
    else {
      assert.ok(prize.position.x< -1.3 && prize.position.y===1.09);
      const view = prize.getWorldPosition(new THREE.Vector3()).project(cam);
      assert.ok(Math.abs(view.x)<1 && Math.abs(view.y)<1,'prize on the visible sill');
      hits++;
    }
  }
  assert.equal(aimPoints.size,count,bay.id);
  games.stop();
  assert.equal(world.children.length,0);
  assert.equal(resources.size,0);
}
assert.equal(hits,120);
assert.ok(games.start(games.bays[0]));
assert.ok(games.play());
games.dispose();
assert.equal(world.children.length,0);
assert.equal(games.update(2),null);
assert.ok(!games.start(games.bays[0]));
console.log('Midway 1933: 24 game booths, 120 marked targets won, 24 misses, replay, cancellation and resource disposal');
