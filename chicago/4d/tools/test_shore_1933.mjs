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
const {lagoonShore,shoreRuns,lagoonBank,SHORE_LEVEL,WALL}=await import('../renderers/web/js/shore-1933.js');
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
  ok(pieces.length===1&&pieces[0].record.id==='lagoon_shore_1933','one pickable piece');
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
}

// Wired through the boats: the banks arrive in the pieces context.js adds, and the landings'
// twelve corner lamps lie on the water.
const lagoon=lagoonBoats(ground,null,'light');
ok(lagoon.pieces.filter(p=>p.record.id==='lagoon_shore_1933').length===1,'the shore rides in the lagoon\'s pieces');
ok(lagoon.shore.streaks.geometry.instanceCount===12+24,'twelve landing lamps and the lit fronts');
const lamp=lagoon.shore.streaks.geometry.attributes.aLamp;
for(let i=0;i<12;i++)assert.ok(ground(lamp.getX(i),-lamp.getY(i))<L-.1,'a landing lamp stands over the water');
console.log('shore 1933:',checks,'checks passed');
