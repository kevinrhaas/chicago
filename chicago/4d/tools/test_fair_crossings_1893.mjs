#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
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
const { bearingToYaw } = await import('../renderers/web/js/terrain.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const { features } = JSON.parse(await readFile(new URL('traces/fairgrounds/1893/honor-walks.json',dataBase)));
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const { canalCrossings } = await import('../renderers/web/js/fair-crossings-1893.js');
const { islandCrossings } = await import('../renderers/web/js/island-crossings-1893.js');
const { deckHeightAt, validateSpanProfile } = await import('../renderers/web/js/deck-surface.js');
const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);
const down = new THREE.Vector3(0,-1,0);
const specs = [...canalCrossings, ...islandCrossings];

for (const detail of ['full','light']) {
  let city;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId:'1893', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const walker = createWalker({camera, terrain, decks: city.decks});
  walker.setContextFootprints((e,n) => city.footprintsNear(e,n));
  const foot = walker.state;
  let triangles = 0, distance = 0;
  for (const spec of specs) {
    const { id, a, b, style, width, banks:[left,right] } = spec;
    const length = Math.hypot(a[0]-b[0], a[1]-b[1]);
    const de = (b[0]-a[0])/length, dn = (b[1]-a[1])/length;
    const en = (x,z=0) => [a[0]+de*x-dn*z,a[1]+dn*x+de*z];
    const along = () => (foot.e-a[0])*de + (foot.n-a[1])*dn;
    const across = () => (foot.n-a[1])*de - (foot.e-a[0])*dn;
    const yaw = Math.atan2(de,dn)*180/Math.PI;
    const mid = (left+right)/2, head = right+(spec.headB ?? 0), tail = left-(spec.headA ?? 0);
    const piece = city.group.getObjectByName('context:fair:crossing:'+style+':'+id);
    assert.ok(piece && city.fairRecord(id).sidecar.name === spec.label, id+' missing from fair');
    triangles += piece.geometry.attributes.position.count/3;
    const deck = city.decks.find(d => d.id===id);
    validateSpanProfile(deck.profile,deck.y);
    assert.ok(!dry(...en(mid)), id+' does not cross water');
    for (const x of [0,length]) {
      assert.ok(dry(...en(x)), id+' wet threshold');
      assert.ok(Math.abs(field.sample(...en(x))-deck.y)<.11, id+' lip');
    }
    for (const x of [left,right]) {
      assert.ok(dry(...en(x + (x<mid ? -4 : 4))), id+' bank misses approach');
      assert.ok(!dry(...en(x + (x<mid ? 4 : -4))), id+' bank misses water');
    }
    if (style==='stone') {
      // Plate 5 shows a high central globe, a pair of lower lights and
      // the date. Plate 3 shows single tall lamps on the roadway of the
      // north canal bridge instead, just inside the animals' pedestals. Check the built geometry at the western lamp pier.
      const pier=left+.26*(right-left), rail=width/2-.22;
      const {position}=piece.geometry.attributes;
      const height=deckHeightAt(deck,...en(pier));
      const stations=[-.41,0,.41];
      for(const side of [-1,1]) {
        const peaks=stations.map(()=>-Infinity);
        let first=0,last=0;
        for(let i=0;i<position.count;i++) {
          const e=position.getX(i)-a[0], n=-position.getZ(i)-a[1];
          const x=e*de+n*dn-pier, z=(n*de-e*dn)*side;
          if(Math.abs(x)>.68 || Math.abs(z-rail)>.7) continue;
          const level=position.getY(i)-height;
          if(Math.abs(z-rail)<.2) {
            for(let j=0;j<3;j++) if(Math.abs(x-stations[j])<.09) peaks[j]=Math.max(peaks[j],level);
          }
          if(level<-.59 && level>-.91 && Math.abs(z-width/2-.344)<.002) {
            // The narrow 1 has fewer vertices than the curved 2. As
            // seen from the water, the narrow digit must be on the left.
            const u=-side*x;
            if(u<-.22) first++;
            if(u>.22) last++;
          }
        }
        if(spec.lamps==='deck') for(const u of [tail+2.4,head-2.4]) {
          let top=-Infinity;
          for(let i=0;i<position.count;i++) {
            const e=position.getX(i)-a[0], n=-position.getZ(i)-a[1];
            if(Math.hypot(e*de+n*dn-u,(n*de-e*dn)*side-(width/2-1.15))<.3) top=Math.max(top,position.getY(i)-deckHeightAt(deck,...en(u)));
          }
          assert.ok(top>3 && top<6,id+' single lamp '+side+' '+top);
        } else assert.ok(peaks[1]>5 && peaks[0]>2 && peaks[2]>2 &&
          peaks[1]-Math.max(peaks[0],peaks[2])>1.5, id+' stepped lanterns '+side);
        if(detail==='full') assert.ok(first>0 && first<last,id+' outward date '+side);
      }
    } else if (style==='iron') {
      // At the arch crown the old lower chord disappeared into the
      // upper girder. Check the rib from the water on both flanks.
      for(const side of [-1,1]) {
        const [e,n]=en(mid,side*(width/2-.22));
        const water=field.meta.water_surface_m;
        const ray=new THREE.Raycaster(new THREE.Vector3(e,water,-n),new THREE.Vector3(0,1,0));
        const hit=ray.intersectObject(piece)[0];
        assert.ok(hit && hit.distance>1.4 && deckHeightAt(deck,e,n)-hit.point.y>1,
          id+' missing open rib or blocked waterway '+side);
      }
    }
    // Compare collision with the drawn surface at the crest, inclined
    // approaches, bank lines and every tread on the stag staircase.
    const samples = [.34,left*.69,left,(left+mid)/2,mid,(mid+right)/2,right,length-.34];
    if (spec.stairsA) {
      const {count,run}=spec.stairsA;
      for (let i=0; i<count; i++) samples.push(run*(i+.5)/count);
    }
    for (const x of samples) {
      const [e,n] = en(x,.08);
      const origin = new THREE.Vector3(e,14,-n);
      const hit = new THREE.Raycaster(origin,down).intersectObject(piece)[0];
      const target = deckHeightAt(deck,e,n);
      assert.ok(hit && Math.abs(hit.point.y-target)<.004, id+' mesh mismatch at '+x);
      assert.ok(Math.abs(walker.surfaceAt(e,n)-target)<.005, id+' floor mismatch at '+x);
    }
    const place = (x,angle) => {
      const [local_e,local_n] = en(x);
      walker.teleport({ local_e,local_n,yaw_deg:angle });
    };
    // No teleport at the far end. Exit onto dry ground, turn and return.
    place(-1,yaw);
    for (const sign of [1,-1]) {
      const goal = sign>0 ? length+1 : -1;
      walker.teleport({yaw_deg:yaw+(sign<0 ? 180 : 0)});
      let crest = -Infinity;
      while (sign*(goal-along())>.11) {
        const x=along(), y=foot.groundY;
        walker.update(.04,move);
        const progress = sign*(along()-x);
        assert.ok(progress>.01 && !foot.flying, id+' blocked at '+x+' heading '+sign);
        assert.ok(Math.abs(across())<.02, id+' veer at '+x);
        assert.ok(Math.abs(foot.groundY-y)<.26, id+' abrupt grade change at '+x);
        distance+=progress;
        crest=Math.max(crest,foot.groundY);
      }
      assert.ok(dry(foot.e,foot.n) && Math.abs(foot.groundY-field.sample(foot.e,foot.n))<.01, id+' incomplete exit');
      assert.ok(Math.abs(crest-deck.y-spec.rise)<.02, id+' missing crest');
    }
    // Walk the lateral steps in both directions. Enter from the bank,
    // turn at the quay, ascend, reverse and return to the same shore.
    for (const {end,sides,width:flight,count,apron} of spec.quayStairs ?? []) {
      const bank=end<0 ? tail : head;
      const center=bank+end*(1.56+flight/2);
      const exit=bank+end*(apron+1);
      for (const side of sides) {
        const floorZ=side*(width/2+count*.425+1.68);
        const [local_e,local_n]=en(exit,floorZ);
        walker.teleport({local_e,local_n});
        assert.ok(dry(local_e,local_n), id+' wet quay exit');
        for (let j=0; j<count; j++) {
          const [e,n]=en(center,side*(width/2+(j+.5)*.425));
          const hit=new THREE.Raycaster(new THREE.Vector3(e,14,-n),down).intersectObject(piece)[0];
          const floor=walker.surfaceAt(e,n);
          assert.ok(Math.abs(floor-deck.y-(count-j-1)*.15)<.003 && Math.abs(floor-hit.point.y)<.004,
            id+' tread '+j+' at '+end+','+side);
        }
        for (const [x,z] of [[center,floorZ],[center,side*(width/2-1.3)],[center,floorZ],[exit,floorZ]]) {
          const [e,n]=en(x,z);
          walker.teleport({yaw_deg:Math.atan2(e-foot.e,n-foot.n)*180/Math.PI});
          const gap=()=>Math.hypot(e-foot.e,n-foot.n);
          while (gap()>.13) {
            const last=gap(), h=foot.groundY;
            walker.update(.04,move);
            assert.ok(last-gap()>.01 && Math.abs(foot.groundY-h)<.25,
              id+' stair blocked at '+[along(),across()]);
          }
        }
      }
    }
    // T-4494. Walk from the Agriculture bank round the rail, across to
    // La Rábida and back to the other side of the west approach. Turning
    // onto the incline used to catch the rail or step off the high side.
    const inlet = id==='south_inlet_bridge';
    if (inlet) {
      const west = features.find(f=>f.name==='Implements and South Pond').line;
      const east = features.find(f=>f.name==='La Rábida inlet bank').line;
      const gaps = west.map(([e,n])=>Math.hypot(e-a[0],n-a[1]));
      const turn = gaps.indexOf(Math.min(...gaps));
      assert.ok(turn>0 && turn+1<west.length && gaps[turn]<1, id+' west turn');
      assert.deepEqual(east.at(-1),b,id+' east turn');
      const paving = city.group.children.filter(m=>m.name.startsWith('context:fair:walk:'));
      for (const [e,n] of [...west.slice(turn-1,turn+2),a,...east]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(e,4,-n),down);
        const hit = ray.intersectObjects(paving,false)[0];
        assert.ok(dry(e,n) && hit && Math.abs(hit.point.y-walker.surfaceAt(e,n))<.15,
          id+' missing bank paving at '+[e,n]);
      }
      const [local_e,local_n] = west[turn-1];
      walker.teleport({local_e,local_n});
      const out = [west[turn],a,...[...east].reverse()];
      for (const [e,n] of [...out,...out.slice(0,-1).reverse(),west[turn+1]]) {
        const gap = ()=>Math.hypot(e-foot.e,n-foot.n);
        while (gap()>.13) {
          const last = gap(), h = foot.groundY;
          foot.yaw = bearingToYaw(Math.atan2(e-foot.e,n-foot.n)*180/Math.PI);
          walker.update(.04,move);
          assert.ok(last-gap()>.01 && Math.abs(foot.groundY-h)<.15 && !foot.flying,
            id+' bank turn blocked at '+[foot.e,foot.n]);
        }
      }
    }
    // Try both rails at the crest and just inside each inlet ramp toe.
    for (const x of inlet ? [1,mid,length-1] : [mid]) for (const side of [-1,1]) {
      place(x,yaw-side*90);
      for (let i=0; i<85; i++) walker.update(.05,move);
      const clearance=width/2-side*across();
      assert.ok(clearance>.2 && clearance<1.3, id+' side rail '+side+' missed');
    }
  }
  console.log('1893 '+detail+': '+specs.length+' bridge round trips, '+distance.toFixed(1)+' m, '+triangles+' triangles');
}
