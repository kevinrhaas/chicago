#!/usr/bin/env node
// T-4283. Probe the rendered ends, lamps and display recesses. Walking
// both ways across all three decks is covered by test_hall_of_science_1933.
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
const { lagoonBridge } = await import('../renderers/web/js/north-bridge-1933.js');
const read = async name => JSON.parse(await readFile(new URL('../data/'+name+'/1933.json',import.meta.url)));
const city = await read('context');
const ground = await loadHeightfield((await read('scenes')).terrain_epoch);
const world = ([e,n],h) => new THREE.Vector3(e,h,-n);

for (const spec of [city.north_bridge,...city.lagoon_bridges]) {
  let plan;
  for (const detail of ['light','full']) {
    const {mesh,deck,streets,rails}=lagoonBridge(spec,ground.sample,null,detail);
    const label=spec.label+' '+detail;
    if(plan) assert.deepEqual({deck,streets,rails},plan,label+' keeps the walk');
    plan={deck,streets,rails};
    const hit=(p,d)=>new THREE.Raycaster(p,d).intersectObject(mesh,false)[0];
    const {position,normal,aFairFinish}=mesh.geometry.attributes;
    let lit=0;
    for(let i=0;i<position.count;i+=3) {
      if((aFairFinish.getX(i)>>4) !== 7) continue; // lamp in the night shader
      assert.ok(position.getY(i)>deck.y+3 && Math.abs(normal.getY(i))>.05,
        label+' flared light over the rail');
      lit++;
    }
    assert.ok(lit>0 && lit%24===0,label+' clusters of three lights');

    for(const [a,b] of [[streets[0].a,streets[0].b],[streets.at(-1).b,streets.at(-1).a]]) {
      const inward=world(b,0).sub(world(a,0)).normalize();
      const across=new THREE.Vector3(-inward.z,0,inward.x);
      const end=world(a,deck.y).addScaledVector(inward,-1);
      for(const offset of [-1.4,1.4]) {
        const bank=end.clone().addScaledVector(across,offset);
        const lip=hit(bank.clone().setY(deck.y-.094),inward);
        const closure=hit(bank.clone().setY(deck.y-.39),inward);
        assert.ok(lip && lip.distance<1 && (aFairFinish.getX(lip.face.a)&15)===7,
          label+' metal nosing returns down to the pavement');
        assert.ok(closure && Math.abs(closure.distance-1)<.02,label+' closed end between stringers');
      }
    }

    if(spec.id===city.north_bridge.id && detail==='full') {
      // On the straight crossing a ray parallel to the bent reads the
      // same offset from a pile centre anywhere along an X brace.
      const [a,b]=spec.axis;
      const axis=world(b,0).sub(world(a,0)), bay=axis.length()/spec.bays;
      const forward=axis.normalize(), across=new THREE.Vector3(-forward.z,0,forward.x);
      const firstPile=world(a,deck.y-2.12).addScaledVector(across,spec.width_m/2-.45);
      const brace=hit(firstPile.clone().addScaledVector(forward,bay/2),across);
      const pile=hit(firstPile.clone().addScaledVector(across,1),across.clone().negate());
      assert.ok(pile && brace && Math.abs(1-pile.distance-brace.distance)<.001,
        label+' longitudinal brace sits against pile');
    }
    if(spec.shop_runs) {
      // Scan a straight portion of the mainland shop row. The direction
      // follows the deck end, avoiding the miter displacement at the bend.
      const {a,b}=streets[0], forward=world(b,0).sub(world(a,0)).normalize();
      const across=new THREE.Vector3(-forward.z,0,forward.x);
      const line=spec.width_m/2-3.25;
      let fronts=0,doors=0,cases=0,goods=0;
      for(let i=0;i<65;i++) {
        const p=world(a,deck.y+1.96).addScaledVector(forward,7+i*.2);
        const upper=hit(p,across);
        assert.ok(upper,label+' continuous shop windows');
        const depth=upper.distance-line;
        if(depth<.08) fronts++;
        else if(depth<.34) doors++;
        else {
          assert.ok(depth>.42 && depth<.56,label+' deep display case');
          cases++;
          const low=hit(p.setY(deck.y+.73),across);
          if(low.distance-line>.1 && low.distance-line<.3) goods++;
        }
      }
      assert.ok(fronts && doors && cases && goods,label+' recessed doors and stocked displays behind mullions');

      // Surveyed shop line, first straight reach after the mainland bend.
      // Look in from the lane at the taffy and flower windows. The wall
      // across the staff aisle must be visible through each serving hatch.
      const run=world(streets[1].b,0).sub(world(streets[1].a,0)).normalize();
      const towardShop=new THREE.Vector3(-run.z,0,run.x);
      for(const [east,north,offset,stock] of [[2219.7295,-3813.8282,-.54,1.09],[2225.4643,-3812.6492,-.4,1.2]]) {
        const depth=(dx,h)=>{
          const p=world([east,north],deck.y+h).addScaledVector(run,dx).addScaledVector(towardShop,-2);
          const target=hit(p,towardShop);
          assert.ok(target,label+' counter has a back');
          return target.distance-2;
        };
        assert.ok(depth(1.61,1.4)>2.65,label+' opening and unobstructed staff aisle');
        assert.ok(Math.abs(depth(1.61,.94))<.03,label+' sill stays at the surveyed frontage');
        assert.ok(Math.abs(depth(-.41,1.77)-.51)<.03,label+' shaded display backing');
        const goods=depth(offset,stock);
        assert.ok(goods>.06 && goods<.42,label+' wrapped taffy or flower pail sits inside the display');
      }
    }
    console.log(label,position.count/3,'triangles,',lit/24,'lamp groups');
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
