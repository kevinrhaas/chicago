#!/usr/bin/env node
// T-4598: the 1933 lagoon's banks and the lamps' streaks on its water (shore-1933.js), on the
// real heightfield, in both detail tiers.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {lagoonShore,shoreRuns,lakeRuns,lagoonBank,SHORE_LEVEL,WALL}=await import('../renderers/web/js/shore-1933.js');
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {fairLight}=await import('../renderers/web/js/fair-lighting-1933.js');
const field=await loadHeightfield('e1933_burnham_park');
const ground=field.sample, L=field.meta.water_surface_m;
assert.equal(L,SHORE_LEVEL,'the module stands at the terrain\'s water stage');
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};

// The banks are told apart by where they lie.
ok(lagoonBank(2093,-3000)==='mainland'&&lagoonBank(2257,-3000)==='island','the two banks at the Hall of Science');
ok(lagoonBank(2431,-3000)===null&&lagoonBank(2630,-2900)===null,'the island\'s lake side is left alone');
ok(lagoonBank(2100,-4000)===null&&lagoonBank(2030,-2100)===null,'the lake south of the lagoon and the harbour are left alone');

for(const tier of ['light','full']){
  const shore=lagoonShore(ground,null,tier,[{e:2100,n:-3000,h:2}]);
  const {runs,census,pieces,streaks}=shore;
  ok(pieces.map(p=>p.record.id).join()==='lagoon_shore_1933,lake_shore_1933,jantzen_beach_1933','three pickable pieces');
  ok(pieces[0].record.source_ids.every(id=>['century_of_progress_1933_official_guide','sanborn_1933_century_progress'].includes(id)),'cites sources on file');
  const wall=pieces[0].mesh;
  ok(wall.children.length===3,'shelf, fringe and lights ride with the wall');
  // Every traced point is on the waterline, with dry ground uphill and water downhill.
  let pts=0,odd=0;
  for(const {kind,pts:line} of runs)for(const p of line){
    pts++;
    // Easing the 5 m field's stair-steps rounds a sharp corner of the shore a little.
    assert.ok(Math.abs(ground(p.e,p.n)-L)<1,`${kind} point at the waterline ${[p.e,p.n]}`);
    if(Math.abs(ground(p.e,p.n)-L)>.3){odd++;continue;}
    assert.ok(Math.abs(Math.hypot(p.me,p.mn)-1)<1e-6);
    // An even bank but for a jog or two of the traced shore: count those, allow a few.
    if(!(ground(p.e+p.me*4,p.n+p.mn*4)>L+.4&&ground(p.e-p.me*4,p.n-p.mn*4)<L-.05))odd++;
    assert.equal(lagoonBank(p.e,p.n),kind);
  }
  checks+=pts;
  ok(odd<=pts*.02,tier+' bank rises behind and water lies before all but '+odd+' of '+pts);
  ok(census.wall_m>1700&&census.wall_m<2100,tier+' wall along the island\'s lagoon bank: '+census.wall_m);
  ok(census.fringe_m>1500&&census.fringe_m<1900,tier+' fringe along the mainland\'s: '+census.fringe_m);
  // The wall: finite, lit normals, its coping at one level over the water, its foot under it.
  const wp=wall.geometry.attributes.position, wn=wall.geometry.attributes.normal;
  ok(wp.count===census.triangles.wall*3&&wall.geometry.attributes.aFairFinish?.count===wp.count,'the wall carries the fair finish');
  let top=-Infinity,foot=Infinity;
  for(let i=0;i<wp.count;i++){
    assert.ok(Number.isFinite(wp.getX(i)+wp.getY(i)+wp.getZ(i)));
    assert.ok(Math.hypot(wn.getX(i),wn.getY(i),wn.getZ(i))>.99);
    top=Math.max(top,wp.getY(i)); foot=Math.min(foot,wp.getY(i));
  }
  ok(Math.abs(top-(L+WALL.top))<1e-4&&Math.abs(foot-(L-WALL.foot))<1e-4,'coping '+WALL.top+' m over the water, foot under it');
  // Its copings face up and its face looks out over the water.
  let up=0,out=0,faces=0;
  for(let i=0;i<wp.count;i+=3){
    faces++;
    if(wn.getY(i)>.99)up++;
    else if(Math.abs(wn.getY(i))<.01){
      const e=wp.getX(i)+wn.getX(i)*1.5, n=-(wp.getZ(i)+wn.getZ(i)*1.5);
      if(ground(e,n)<L)out++;
    }
  }
  ok(up>faces*.18&&out>faces*.55,tier+' wall faces the water: '+[up,out,faces]);
  // The shelf lies on or over the ground everywhere it is opaque, and never floats high.
  const [shelf,fringe]=wall.children;
  const sp=shelf.geometry.attributes.position, sc=shelf.geometry.attributes.color;
  // The lawn must be visible from above along the entire wall, even
  // where the shelf folds back at a bend near Science Bridge (T-4720).
  const ids=shelf.geometry.index;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<ids.count;i+=3){
    a.fromBufferAttribute(sp,ids.getX(i));
    b.fromBufferAttribute(sp,ids.getX(i+1));
    c.fromBufferAttribute(sp,ids.getX(i+2));
    assert.ok(b.sub(a).cross(c.sub(a)).y>0,tier+' inverted lagoon shelf at '+a.x+', '+(-a.z));
  }
  checks+=ids.count/3;
  ok(sc.itemSize===4&&shelf.material.transparent,'the shelf feathers out by vertex alpha');
  let feathered=0;
  for(let i=0;i<sp.count;i++){
    const g=ground(sp.getX(i),-sp.getZ(i)), y=sp.getY(i);
    if(sc.getW(i)<.5){feathered++;assert.ok(y-g<.12&&y-g>-.05,'feather on the lawn '+(y-g));continue;}
    assert.ok(y>=Math.min(g,L+WALL.top-.03)-.001,'shelf under the ground '+(y-g));
    assert.ok(y<=Math.max(g+.1,L+WALL.top),'shelf in the air '+(y-g));
  }
  ok(feathered*5===sp.count,'one feather row in five');
  // The fringe stands at the water's edge, a man's waist high at most, and nowhere else.
  const fp=fringe.geometry.attributes.position;
  let tall=0;
  for(let i=0;i<fp.count;i+=2){
    const e=fp.getX(i),n=-fp.getZ(i),h=fp.getY(i+1)-fp.getY(i);
    assert.ok(h>.6&&h<1.3,'fringe height '+h);
    assert.ok(Math.abs(ground(e,n)-L)<1.3,'fringe foot at the waterline '+(ground(e,n)-L));
    assert.equal(lagoonBank(e,n),'mainland');
    tall=Math.max(tall,h);
  }
  ok(tall>1,tier+' fringe '+tall.toFixed(2)+' m at its tallest');
  // Cost.
  const tris=census.triangles.wall+census.triangles.shelf+census.triangles.fringe+2;
  console.log(tier,'shore triangles',tris,JSON.stringify(census));
  ok(tris<=(tier==='light'?12500:19500),tier+' shore budget');
  // The lamps: the landing's own at once; the walk lamps read off the lamplight mesh when drawn.
  const own=1+census.fronts;
  ok(census.fronts===(tier==='light'?24:40)&&streaks.geometry.instanceCount===own&&streaks.visible===false,'own lamp and the lit fronts laid down, dark by day');
  // Only the three Federal pylons have a fluted inner face. From the
  // west-bank comparison two face us, as in the guide's night plate.
  const {aRedFace,aLamp}=streaks.geometry.attributes;
  const facing=[];
  for(let i=0;i<own;i++){
    const x=aRedFace.getX(i),z=aRedFace.getY(i);
    if(!x&&!z)continue;
    ok(Math.abs(Math.hypot(x,z)-1)<.001,'Federal inward normal has unit length');
    const dx=2024-aLamp.getX(i),dz=2740-aLamp.getY(i);
    facing.push((x*dx+z*dz)/Math.hypot(dx,dz));
  }
  ok(facing.length===3 && facing.filter(v=>v>.2).length===2 &&
     facing.filter(v=>v<0).length===1,'two visible red returns and one pale front');
  const group=new T.Group();
  const glow=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(),4);
  glow.name='context:fair:lamplight';
  const m=new T.Matrix4();
  // On the mainland bank, on the island bank, far inland, and out by the lake.
  for(const [i,[e,n]] of [[2085,-3000],[2262,-3000],[1700,-3000],[2600,-2600]].entries()){
    m.makeScale(4,3.6,1.4); m.setPosition(e,ground(e,n),-n); glow.setMatrixAt(i,m);
  }
  group.add(glow,wall);
  fairLight.value=0; wall.onBeforeRender();
  ok(streaks.geometry.instanceCount===own+2&&!streaks.visible,'two bank lamps gathered, still dark by day');
  fairLight.value=1; wall.onBeforeRender(); wall.onBeforeRender();
  ok(streaks.geometry.instanceCount===own+2&&streaks.visible,'lit after dusk, gathered once');
  const lamp=streaks.geometry.attributes.aLamp;
  ok(Math.abs(lamp.getZ(own)-(ground(lamp.getX(own),-lamp.getY(own))+3.6-L))<1e-3,'a streak\'s lamp stands at its head over the water');
  fairLight.value=0;

  // T-4605: the lake side. Stone or sand along the whole of it, on the ground and over the water.
  const {lake}=shore, [,apron,beach]=pieces.map(p=>p.mesh);
  ok(lake.census.stone_m>5000&&lake.census.stone_m<5700,tier+' stone along the lake: '+lake.census.stone_m);
  ok(lake.census.sand_m>240&&lake.census.sand_m<310,tier+' sand at the two beaches: '+lake.census.sand_m);
  for(const {kind,pts:line} of lakeRuns(ground,6))for(const p of line){
    assert.equal(lagoonBank(p.e,p.n),null,'no lake stone on the lagoon '+[p.e,p.n]);
    if(kind==='sand')assert.ok(p.n>-2475&&p.n<-2300||p.n>-3675&&p.n<-3565);
  }
  for(const mesh of [apron,beach,apron.children.find(o=>o.name.endsWith(':wash'))]){
    // Drawn from above: the lake's edge is traced with the land on either hand.
    const up=mesh.geometry.attributes.normal;
    let down=0;
    for(let i=0;i<up.count;i++)if(up.getY(i)<.3)down++;
    ok(down<=up.count*.01,mesh.name+' faces up but for '+down+' of '+up.count);
    if(mesh.name.endsWith(':wash'))continue;
    const q=mesh.geometry.attributes.position,c=mesh.geometry.attributes.color;
    for(let i=0;i<q.count;i++){
      const g=ground(q.getX(i),-q.getZ(i)),y=q.getY(i);
      assert.ok(Number.isFinite(y)&&y>=g-.01,mesh.name+' under the ground '+(y-g));
      if(g>L)assert.ok(y-g<.5,mesh.name+' over the ground '+(y-g));
      if(c.getW(i)===0)assert.ok(y-g<.12,mesh.name+' fades out on the lawn '+(y-g));
    }
  }
  // The blocks are laid round the eye alone, nearest first, and never past their buffer.
  ok(lake.lay(2620,-2900)&&lake.blocks.count>150,tier+' blocks by the picnic grounds '+lake.blocks.count);
  const stone=lake.blocks.geometry.attributes;
  for(let i=0;i<stone.position.count;i+=3){
    const mid=[0,1,2].map(a=>[0,1,2].reduce((t,k)=>t+stone.position.array[(i+k)*3+a],0)/3);
    assert.ok(mid.reduce((t,v,a)=>t+v*stone.normal.array[i*3+a],0)>0,'a block facet faces out');
  }
  ok(!lake.lay(2625,-2900),'laid again only after a few paces');
  lake.lay(2100,-3000);
  const few=lake.blocks.count;
  ok(few===0,'none at the lagoon');
  for(const [e,n] of [[2612,-2430],[2460,-3300],[2330,-4600],[2640,-5600]]){
    lake.lay(e,n);
    assert.ok(lake.blocks.count<=lake.blocks.instanceMatrix.count);
  }
  // Jantzen's Beach: umbrellas and guards' chairs on dry sand, the diving boards over deep water.
  ok(lake.places.umbrellas.length===15&&lake.places.umbrellas.every(p=>ground(...p)>L+.5),'fifteen umbrellas up the sand');
  ok(lake.places.chairs.length===2&&lake.places.chairs.every(p=>ground(...p)>L+.1),'two guards\' chairs');
  ok(ground(...lake.places.stand)<L-2.5,'boards over '+(L-ground(...lake.places.stand)).toFixed(1)+' m of water');
  const lt=lake.census.triangles, sum=Object.values(lt).reduce((a,b)=>a+b);
  console.log(tier,'lake triangles',sum,JSON.stringify(lake.census));
  ok(sum<=(tier==='light'?25500:62000),tier+' lake budget');
}

// Wired through the boats: the banks arrive in the pieces context.js adds, and the landings'
// twelve corner lamps lie on the water.
const lagoon=lagoonBoats(ground,null,'light');
ok(lagoon.pieces.filter(p=>p.record.id==='lagoon_shore_1933').length===1,'the shore rides in the lagoon\'s pieces');
ok(lagoon.shore.streaks.geometry.instanceCount===12+24,'twelve landing lamps and the lit fronts');
const lamp=lagoon.shore.streaks.geometry.attributes.aLamp;
for(let i=0;i<12;i++)assert.ok(ground(lamp.getX(i),-lamp.getY(i))<L-.1,'a landing lamp stands over the water');
console.log('shore 1933:',checks,'checks passed');
