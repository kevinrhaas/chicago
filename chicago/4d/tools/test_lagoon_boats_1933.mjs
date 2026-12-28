#!/usr/bin/env node
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {setMotionChoice}=await import('../renderers/web/js/motion.js');
const field=await loadHeightfield('e1933_burnham_park'), water=field.meta.water_surface_m;
const isWater=(e,n)=>field.sample(e,n)<water-.1;
const terrain={surfaceHeight:field.sample,isWater,walkHeight:(e,n)=>isWater(e,n)?water+4:field.sample(e,n)};
for(const tier of ['full','light']){
  const flags=[];
  const {pieces:all,decks,rails,update,shore}=lagoonBoats(field.sample,null,tier,{fly(...args){flags.push(args)}});
  // T-4598: the banks ride in the same pieces (context.js adds, counts and picks those) and
  // are checked by tools/test_shore_1933.mjs; the boats and landings are the rest.
  const pieces=all.filter(p=>!shore.pieces.includes(p));
  assert.equal(all.length-pieces.length,shore.pieces.length);
  assert.equal(shore.pieces.length,3); // the lagoon's banks, the lake's stone, the beach (T-4605)
  assert.equal(flags.length,16);
  assert.equal(flags.find(f=>f[5])?.[5].sheet,1);
  const apron={id:'electrical_court:gate:0',kind:'landing',noFall:true,y:water+.76,
    pts:[[2302,-3142],[2306.4,-3142],[2306.4,-3113],[2302,-3113]]};
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks:[apron,...decks]});
  walker.setContextFootprints(()=>rails);
  const landings=pieces.filter(p=>p.record.id.startsWith('lagoon_landing_'));
  assert.equal(landings.length,5);
  assert.equal(new Set(pieces.map(p=>p.mesh.material)).size,1);
  let triangles=0;
  for(const {mesh,record,hulls} of pieces){
    mesh.updateMatrixWorld();
    const {position,normal,aFairFinish}=mesh.geometry.attributes;
    assert.equal(position.count,aFairFinish.count);
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'normal in '+mesh.name);
    triangles+=position.count/3;
    for (const child of mesh.children) {
      assert.ok(child.geometry.attributes.position.array.every(Number.isFinite));
      triangles+=child.geometry.attributes.position.count/3;
    }
    // Reflection input agrees with the actual boat. Cast from above
    // to distinguish the enclosed canopy from the low open launch.
    const moving=record.id.startsWith('lagoon_launch_')||record.id.startsWith('lagoon_gondola_');   // T-4575
    const gate=record.id==='lagoon_gate';
    const shuttle=record.id.startsWith('lagoon_shuttle_');
    assert.equal(hulls.length,gate||shuttle||moving ? 1 : 0);
    for(const hull of hulls){
      const covered=['lagoon_gate','lagoon_shuttle_north','lagoon_shuttle_science','lagoon_shuttle_venetian'];
      assert.equal(hull.canopy>0,covered.includes(record.id));
      const above=mesh.localToWorld(new T.Vector3(hull.canopy?2:0,5,hull.z));
      const top=new T.Raycaster(above,new T.Vector3(0,-1,0),0,5).intersectObject(mesh)[0];
      assert.ok(top && Math.abs(top.point.y-water-(hull.canopy||hull.height))<.005,record.id+' reflection height');
    }
    if(gate||record.id.startsWith('lagoon_landing_')){
      // Two lines of painted strokes above the shoreward float rail.
      let title=0,service=0;
      for(let i=0;i<position.count;i++){
        if(position.getZ(i)<6.62||position.getZ(i)>6.665||position.getX(i)>-1.55)continue;
        const y=position.getY(i);
        if(y>2.16&&y<2.6)title++;
        if(y>1.78&&y<2.1)service++;
      }
      assert.ok(title>90&&service>90,record.id+' boarding sign');
      // T-4685. The reverse carries two painted lines for arrivals.
      // Keep gondola hire distinct and the striped shelter unique to the island.
      let upper=0,lower=0;
      for(let i=0;i<position.count;i++){
        const z=position.getZ(i), y=position.getY(i);
        if(z<6.775||z>6.81||position.getX(i)<-4.05||position.getX(i)>-1.55)continue;
        if(y>2.2&&y<2.62)upper++;
        if(y>1.76&&y<2.17)lower++;
      }
      assert.ok(gate?upper+lower===0:upper>60&&lower>60,record.id+' landing name');
      if(!gate){
        assert.match(record.note,/15 cents per stop.*35 cents.*50 cents.*15 and 25 cents/);
        for(const x of [-.99,.99]){
          const from=mesh.localToWorld(new T.Vector3(x,2,12.5));
          const hit=new T.Raycaster(from,new T.Vector3(0,-1,0),0,1).intersectObject(mesh)[0];
          assert.ok(hit&&Math.abs(hit.point.y-water-1.5435)<.002,record.id+' handhold');
        }
      }
      const island=record.id==='lagoon_landing_enchanted';
      assert.equal(record.source_ids.includes('century_of_progress_1933_official_view_book'),island);
      for(let i=0;i<(island?28:1);i++){
        const x=island?14.4*((i+.7)/28-.5):0;
        const from=mesh.localToWorld(new T.Vector3(x,1.9,9.3));
        const hit=new T.Raycaster(from,new T.Vector3(0,1,0),0,2).intersectObject(mesh)[0];
        if(!island){assert.ok(!hit,record.id+' remains open');continue;}
        assert.ok(hit&&hit.point.y-water>3.18,'shelter height');
        const c=new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,hit.face.a);
        assert.equal(c.getHex(),i%2?0xb7462b:0xf2e6c5,'striped canvas');
      }
    }
  }
  // T-4436: the third excursion launch (one draw) adds 572 triangles on light, 925 on full.
  console.log(tier,'lagoon triangles',triangles);
  // T-4575: five hired gondolas on the water share one hull and one oar geometry; the pin
  // moves from 21500 / 35000 to cover their triangles.
  assert.ok(triangles<=(tier==='light'?26000:39500),tier+' lagoon detail budget');
  const accessible=pieces.filter(p=>!/^lagoon_(launch|shuttle|gondola)_/.test(p.record.id));
  assert.equal(accessible.length,7);
  for(const {mesh,record} of accessible){
    const ship=record.id==='lagoon_byrd_1933';
    const x=ship?-2:0, start=ship?-27.2:record.id==='lagoon_gate'?-.04:-8, end=ship?3:13.4;

    const a=Math.PI-mesh.rotation.y, yaw_deg=a*180/Math.PI;
    const world=(x,z)=>mesh.localToWorld(new T.Vector3(x,0,z));
    const local=()=>mesh.worldToLocal(new T.Vector3(walker.state.e,walker.state.groundY,-walker.state.n));
    const eye=world(x,start-.75);
    if(ship){
      const p=world(x,start);
      assert.ok(Math.hypot(p.x-2088.41,p.z-3652.32)<.5,'Byrd pier approach gap');
      const stern=world(-23.25,0),bow=world(23.25,0);
      assert.ok(Math.hypot(stern.x-2102.503,stern.z-3621.082)<.02);
      assert.ok(Math.hypot(bow.x-2124.515,bow.z-3662.036)<.02);
      // Guide p. 124. The middle two yards are close together on
      // both forward masts. Count actual spars four metres off axis.
      for(const mast of [2,11]){
        const origin=mesh.localToWorld(new T.Vector3(mast,8,4));
        const hits=new T.Raycaster(origin,new T.Vector3(0,1,0),0,20).intersectObject(mesh);
        const heights=[];
        for(const {point,face} of hits){
          // A sloping stay above the spar may cross the same ray.
          if(Math.abs(face.normal.z)>.01)continue;
          if(!heights.length||point.y-heights.at(-1)>.5)heights.push(point.y);
        }
        assert.equal(heights.length,4,'Byrd yards at '+mast);
        assert.ok(heights[2]-heights[1]<1.4,'paired topsail yards');
      }
    }
    for(const sprint of [true,false]){
      walker.teleport({local_e:eye.x,local_n:-eye.z,yaw_deg});
      for(const forward of [1,-1]){
        for(let i=0;i<195;i++){
          if(forward<0&&local().z<start-.4)break;
          walker.update(.05,{forward,strafe:0,sprint,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}});
        }
        const z=local().z;
        assert.ok(forward>0?z>end-.75&&z<end:z<start-.3,record.id+' blocked at '+z);
      }
    }
    for(let i=0;i<60;i++){
      const p=world(x,start+.05+i*(end-start-.4)/60), y=walker.surfaceAt(p.x,-p.z);
      const hit=new T.Raycaster(new T.Vector3(p.x,y+.12,p.z),new T.Vector3(0,-1,0),0,.2)
        .intersectObject(mesh)[0];
      assert.ok(hit&&Math.abs(y-hit.point.y)<.005,record.id+' height at '+i);
      // Collision polygons alone cannot detect a spar through the
      // boarding aisle or a sign jutting out over a gangway.
      for(const dx of [-.55,.55]){
        const foot=world(x+dx,start+.05+i*(end-start-.4)/60);
        foot.y=y+.15;
        const blocking=new T.Raycaster(foot,new T.Vector3(0,1,0),0,1.72).intersectObject(mesh)[0];
        assert.ok(!blocking,record.id+' boarding clearance at '+i);
      }
    }
  }
  const moving=pieces.filter(p=>p.record.id.startsWith('lagoon_launch_'));
  assert.equal(moving.length,3);
  assert.equal(moving[0].mesh.geometry,moving[1].mesh.geometry);
  const first=moving[0].mesh.position.clone();
  setMotionChoice('reduce');update(.1);assert.deepEqual(first,moving[0].mesh.position);
  setMotionChoice('full');
  for(let i=0;i<11600;i++){ // one full round: eight launches at 145 s
    update(.1);
    if(i===300)assert.ok(first.distanceTo(moving[0].mesh.position)>30);
    for(const {mesh} of moving){
      for(const x of [-5.7,0,5.7])for(const side of [-1,0,1]){
        const p=mesh.localToWorld(new T.Vector3(x,0,side*1.4));
        assert.ok(isWater(p.x,-p.z),mesh.name+' stranded');
        if(Math.abs(p.z-2932)<10)assert.ok(Math.abs(p.x-2176.35)<2.25,'Science Bridge');
      }
      const wake=mesh.children[0];
      if(wake.visible)for(const side of [-1,1]){
        const p=wake.localToWorld(new T.Vector3(-9.3,0,side*3.2));
        assert.ok(isWater(p.x,-p.z),mesh.name+' wake ashore '+[p.x,-p.z]);
      }
    }
  }
  assert.ok(first.distanceTo(moving[0].mesh.position)<.01);
  for(const g of new Set(pieces.map(p=>p.mesh.geometry)))g.dispose();
  pieces[0].mesh.material.dispose();
  console.log(tier,triangles,'triangles, five shuttle stops, Water Gate, expedition ship, three excursion launches passed');
}
