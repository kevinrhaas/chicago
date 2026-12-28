import {register} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url), web=new URL('renderers/web/',root);
const vendor=new URL('vendor/three-0.185.1/three.module.js',web).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:new URL(s.slice(6),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(vendor);
const {approaches,towers}=await import(new URL('js/approaches-1933.js',web));
const {railYards}=await import(new URL('js/rail-yards-1933.js',web));
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const city=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const field=await loadHeightfield('e1933_burnham_park');
const {createConfidenceView}=await import(new URL('js/confidence.js',web));
const {createWalker}=await import(new URL('js/walker.js',web));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const camera=new THREE.PerspectiveCamera(62,16/9,.1,3000);
let outlines;
for(const detail of ['full','light']) {
  const {pieces,footprints,decks}=approaches(city.rail_yards,field.sample,createConfidenceView(),detail);
  const [sky,coaches,station]=pieces.map(p=>p.mesh);
  const main=railYards(city.rail_yards,field.sample,null,detail);
  const overhead=main.at(-1).geometry.attributes.position;
  assert.ok(overhead.count/3<(detail==='light'?6500:13000));
  const steel=main[2].geometry.attributes.position;
  const tris=[];
  for(let i=0;i<steel.count;i+=3) {
    const tri=new THREE.Triangle(...[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(steel,i+j)));
    if(tri.a.z>3100 && tri.a.z<3550)tris.push(tri);
  }
  const feet=new Set();
  for(let i=0;i<overhead.count;i++) {
    const x=overhead.getX(i),n=-overhead.getZ(i);
    if(n>-3200||n<-3480 || overhead.getY(i)-field.sample(x,n)>.02)continue;
    const v=new THREE.Vector3(x,field.sample(x,n)+.22,-n);
    feet.add([Math.round(x),Math.round(n)].join());
    for (const t of tris)assert.ok(t.closestPointToPoint(v,new THREE.Vector3()).distanceTo(v)>.5,'support foot on track');
  }
  assert.ok(feet.size>=6);
  assert.equal(pieces.length,3);  // the parking fields moved to edges-1933.js (T-4399)
  for(const {mesh,record} of pieces){
    assert.ok(record.source_ids.includes('koss_century_progress_panorama_1933'));
    for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
    assert.equal(mesh.geometry.attributes.position.count,mesh.geometry.attributes._confidence.count);
  }
  assert.equal(sky.frustumCulled,false);
  const shader={...THREE.ShaderLib.standard,uniforms:{}};
  sky.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vFogDepth\*=/);
  assert.match(shader.vertexShader,/gl_Position.z=min/);
  assert.match(shader.vertexShader,/vConfidence/);
  assert.equal(towers.length,14);
  // Project crowns from the Koss camera, Museum Campus, Adler and 18th.
  // Clip depth may saturate, but angular size and bearing must stay intact.
  for(const [e,n,h] of [[1659,-3705,55],[1891,-2232,4],[2464,-2288,4],[1690,-3205,4]]) {
    camera.position.set(e,h,-n);
    camera.lookAt(1040,94,520);
    camera.updateMatrixWorld();
    let visible=0,distant=0;
    for(const [name,x,y,height,,depth,form] of towers) {
      const point=new THREE.Vector3(x,height-1,-y+(form==='C'?depth*.23:0));
      assert.ok(y>-1960);
      const clip=new THREE.Vector4(...point.toArray(),1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      const ndc=point.clone().project(camera);
      const z=Math.min(clip.z,clip.w*.99999988);
      assert.ok(Math.abs(clip.x/clip.w-ndc.x)<1e-8 && Math.abs(clip.y/clip.w-ndc.y)<1e-8);
      assert.ok(z/clip.w<1);
      if(Math.abs(ndc.x)<1 && Math.abs(ndc.y)<1 && Math.exp(-1*(.00089*.35*clip.w)**2)>.08) {
        visible++;
        if(ndc.z>1)distant++;
      }
      const ray=new THREE.Raycaster(camera.position,point.sub(camera.position).normalize());
      assert.ok(ray.intersectObject(sky).length,name);
    }
    assert.ok(visible>=11 && distant>0,[e,n,visible,distant].join());
  }
  const walker=createWalker({terrain,camera,decks,spawn:scene.spawn,footprints});
  for(const fp of footprints) {
    for(const [e,n] of fp.pts) {
      assert.ok(!terrain.isWater(e,n));
      for(const a of scene.anchors)assert.ok(Math.hypot(a.local_e-e,a.local_n-n)>3);
    }
  }
  // Fourteen cuts in the yards and three at Central Station's platforms (T-4424), and
  // sixteen beside the fair (T-4436) and three across from Soldier Field.
  const cuts=footprints.filter(f=>f.id.startsWith('ic_coaches_'));
  assert.equal(cuts.length,36);
  const eastYard=cuts.filter(f=>f.pts.every(([e,n])=>e>1420&&e<1470&&n<-2665&&n>-2795));
  assert.equal(eastYard.length,3);
  // Cast onto the *rendered* rails under both trucks. An overlong cut
  // straddling the eased bend at the south end would miss the railheads.
  const rail=city.rail_yards,down=new THREE.Vector3(0,-1,0);
  const offsets=[];
  let cars=0;
  for(const {pts,top} of eastYard) {
    const [l,r,,opposite]=pts.map(p=>new THREE.Vector2(...p));
    const start=l.clone().lerp(opposite,.5),side=opposite.sub(l).normalize();
    const axis=r.sub(l),length=axis.length();
    axis.normalize();
    offsets.push(side.dot(start));
    for(let x=11.7;x<length;x+=23.4) {
      cars++;
      for(const truck of [-7.58,7.58]) for(const sign of [-1,1]) {
        const p=start.clone().addScaledVector(axis,x+truck).addScaledVector(side,sign*(rail.gauge_m+rail.rail_m[0])/2);
        const ray=new THREE.Raycaster(new THREE.Vector3(p.x,top,-p.y),down);
        const hit=ray.intersectObject(main[2])[0];
        assert.ok(hit&&Math.abs(hit.distance-4.43)<.01,'coach trucks on level rails beside Soldier Field');
      }
    }
  }
  assert.equal(cars,14);
  offsets.sort((a,b)=>a-b);
  for(let i=1;i<offsets.length;i++)assert.ok(Math.abs(offsets[i]-offsets[i-1]-2*rail.pitch_m)<.01);
  assert.ok(footprints.every(f=>!f.id.startsWith('loop_')));
  assert.equal(decks.length,1);
  const [a,b,,d]=decks[0].pts;
  const walk=t=>a.map((v,i)=>v+t*(b[i]-v)+.23*(d[i]-v));
  for(const t of [.02,.4,.7,.98]) {
    const [x,y]=walk(t);
    const eye=walker.surfaceAt(x,y);
    const hit=new THREE.Raycaster(new THREE.Vector3(x,eye+.7,-y),new THREE.Vector3(0,-1,0)).intersectObject(station)[0];
    assert.ok(hit && Math.abs(eye-hit.point.y)<.003,'station floor');
  }
  if(outlines)assert.deepEqual(outlines,footprints);
  outlines=footprints;
  const n=pieces.reduce((q,r)=>q+r.mesh.geometry.attributes.position.count/3,0);
  // T-4572 moved this ceiling from 48,000 / 90,000 (the meshes were 45,728 / 81,298): every
  // coach now has a lofted clerestory roof with rounded ends and round wheels on its trucks,
  // where each had three boxes for a roof and a box for a truck, and the cars at Central
  // Station's platforms have underframe tanks, steps and set-back sash. Measured 64,608 on
  // Light and 118,770 on Full, in the same three draws.
  assert.ok(n<(detail==='light'?66000:121000),`${detail}: ${n} triangles`);
  console.log(detail,n,'triangles',footprints.length,'obstacles, four camera positions');
}

// T-4572: the parked car's budget. It was 2,574 triangles on Full and 722 on Light; with round
// wheels and tyres, a spare, round lamps and a modelled cabin behind open windows it is 4,192
// and 1,142. The lots draw it by the hundred near the eye, so hold it there.
{
  const {parkedCar}=await import(new URL('js/approaches-1933.js',web));
  for(const light of [false,true]) {
    let n=0;
    parkedCar({block(x,y,z){n+=10+(z>.01?2:0);},solid(){},quad(){n+=2;},tri(){n+=1;},pos:(x,y,z)=>[x,z,-y],light},0,0,1,0xff0000);
    // T-4589: the Light fenders are turned in six chords, not four (72 triangles more: 1,214);
    // the lots now draw at most 150 of it at once, where they drew a whole tile of up to 312.
    assert.ok(n>(light?900:3500)&&n<=(light?1230:4300),`parked car ${light?'light':'full'}: ${n} triangles`);
    console.log('parked car',light?'light':'full',n,'triangles');
  }
}
