import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
const root=pathToFileURL(process.cwd()+'/'), web=new URL('renderers/web/',root), vendor=new URL('vendor/three-0.185.1/',web);
registerHooks({resolve(spec,ctx,next){
  if(spec==='three')return {url:new URL('three.module.js',vendor).href,shortCircuit:true};
  if(spec.startsWith('three/addons/'))return {url:new URL(spec.slice(6),vendor).href,shortCircuit:true};
  return next(spec,ctx);
}});
const read=f=>JSON.parse(readFileSync(new URL(f,root)));
const mod=async name=>import(new URL('js/'+name+'.js',web));
// A near-body test on a horizontal plane, with the town's real walk cycles.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const THREE=await import('three');
const {HumanActor}=await mod('humans');
const {parseVariationKit}=await mod('human-variation');
const {createHorseGait,clipFromJson,attachHorseLods}=await mod('horse-rig');
const {footSamples,isShoe}=await import(new URL('tools/human_walk_contacts.mjs',root));
const {geometryOnly,gltfLoader,PARAMS}=await import(new URL('tools/horse_walk_v2.mjs',root));
const loader=await gltfLoader();
const mesh=async name=>loader.parseAsync(geometryOnly(readFileSync(new URL(name,root))),'');
const model=read('data/transport/driven/loops.json').horse_models.current26_walk_v2;
const horse=await mesh('renderers/web/'+model.file);
const walk=clipFromJson(read('renderers/web/'+model.walk_clip_file));
assert.equal(model.stride_m,PARAMS.cycle_m);
const gait=createHorseGait(horse.scene,{walk,walkCycle_m:model.stride_m});
const hooves={};
horse.scene.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const {skinIndex,skinWeight}=m.geometry.attributes;
  for(let v=0;v<skinIndex.count;v++)for(let k=0;k<4;k++){
    const name=m.skeleton.bones[skinIndex.getComponent(v,k)].name;
    if(name.endsWith('_hoof')&&skinWeight.getComponent(v,k)>0){
      (hooves[name]??=[]).push([m,v]);break;
    }
  }
});
assert.equal(Object.keys(hooves).length,4);
const round=x=>Number(x.toFixed(5)),p=new THREE.Vector3();
function support(vertices){
  assert(vertices.length);
  let low=Infinity;
  for(const [m,v] of vertices){
    m.getVertexPosition(v,p).applyMatrix4(m.matrixWorld);
    low=Math.min(low,p.y);
  }
  return round(low);
}
function sample(groups){return Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,support(v)]));}
function summary(items){
  const supportY=items.map(f=>Math.min(...Object.values(f.support)));
  return {min:Math.min(...supportY),max:Math.max(...supportY),samples:items.length,
    deeperThan1cm:supportY.filter(y=>y<-.01).length,clearBy1cm:supportY.filter(y=>y>.01).length};
}
const dt=1/30,horseFrames=[];
for(let i=0;i<90;i++){
  gait.advance(dt*1.3,1.3,dt);
  horse.scene.updateMatrixWorld(true);
  horseFrames.push({t:round((i+1)*dt),metres:round(gait.distance),support:sample(hooves)});
}
console.log('hooves',summary(horseFrames));
const templates={};
for(const kind of ['mid','far'])templates[kind]=await mesh('renderers/web/transport/driven/horse-current26-'+kind+'.glb');
const lod=attachHorseLods(horse.scene,templates,{sourceSha256:model.sha256});
const levels=[15,21,23,21,18,30,54,56,54,51,18].map(d=>[d,lod.update(d)]);
console.log('levels',levels);
const folder='assets/humans/web/';
const {buffer,byteOffset,byteLength}=readFileSync(new URL(folder+'hm08_variation_kit.bin',root));
const variation={kit:parseVariationKit(read(folder+'hm08_variation_kit.json'),buffer.slice(byteOffset,byteOffset+byteLength)),persons:read(folder+'hm08_variation_persons.json').persons};
const person=read('data/humans/inside_1871.json').people.find(r=>r.near&&r.home.includes('state_madison')&&r.asset_id);
const asset=person.asset_id;
const instance={id:'t4486_walk_probe',scene:'1871',appearance:{asset_id:asset},lod:{policy:'fixed',fixed:0},
  placement:{local_e:-10,local_n:0,heading_deg:90,anchor:'terrain'},
  animation:{clip:'idle',loop:true,phase:0},behaviour:{state:'standing'},display:'shown'};
const human=new HumanActor({instance,assets:{release(){}}});
human.show(human.build(await mesh(folder+asset+'.lod0.glb'),0,variation));
const eye=new THREE.Vector3(-10,1.65,8);
human.update(0,eye);
const vertices=footSamples(human.body.meshes);
const shoes={left:vertices.l.filter(isShoe),right:vertices.r.filter(isShoe)};
human.walkPath([{e:-10,n:0},{e:10,n:0}],{speed:null});
const humanFrames=[];
for(let i=0;i<120;i++){
  human.update(dt,eye);
  human.root.updateMatrixWorld(true);
  if(i>=30)humanFrames.push({t:round((i+1)*dt),x:round(human.root.position.x),support:sample(shoes)});
}
console.log('shoes',asset,summary(humanFrames));
// The same near bodies on each sampled corridor for a repeatable location control.
// Their placement is synthetic, including the horse on the bridge.
const circuit=JSON.parse(readFileSync(new URL('circuit.json',import.meta.url)));
// Horizontal motion of a specific contact vertex on the same synthetic paths.
// Start with the lowest vertex of each foot and keep a step only while that
// same vertex remains within 2 mm of the floor on both frames.
function trackSupport(groups,surface,horse=false) {
  const previous=new Map(), dist=[],stance=[],transition=[];
  return {
    tick(){
      for(const [key,vertices] of Object.entries(groups)){
        const prior=previous.get(key);
        const leg=key.replace(/_hoof$/, '');
        const planted=horse && (gait.phase-PARAMS.phase[leg]+1)%1<PARAMS.duty;
        if(prior){
          prior.m.getVertexPosition(prior.v,p).applyMatrix4(prior.m.matrixWorld);
          if(Math.abs(p.y-surface)<=.002){
            const shift=Math.hypot(p.x-prior.x,p.z-prior.z);
            dist.push(shift);
            if(horse)(prior.planted && planted ? stance : transition).push(shift);
          }
        }
        previous.delete(key);
        let low=Infinity;
        for(const [m,v] of vertices){
          m.getVertexPosition(v,p).applyMatrix4(m.matrixWorld);
          if(p.y<low && Math.abs(p.y-surface)<=.002) {
            low=p.y;previous.set(key,{m,v,x:p.x,z:p.z,planted});
          }
        }
      }
    },
    summary(){
      assert(dist.length>0);
      dist.sort((a,b)=>a-b);
      if(horse)assert(stance.length>0);
      const breakdown=horse?{stanceSteps:stance.length,stanceMax:round(Math.max(...stance)),
        otherSteps:transition.length,otherMax:transition.length?round(Math.max(...transition)):null}:{};
      return {...breakdown,steps:dist.length,median:round(dist[Math.floor(dist.length/2)]),
        p95:round(dist[Math.floor(dist.length*.95)]),max:round(dist.at(-1))};
    },
  };
}
const controls=[];
const carrier=new THREE.Group();
carrier.add(horse.scene);
for(const {site,tier,hhmm,trace} of circuit.results){
  const [a,b]=trace,dx=(b.x-a.x)/1.45,dy=(b.y-a.y)/1.45;
  const way=trace.map(r=>({e:r.x,n:r.y,y:r.surface}));
  assert(way.every(p=>Number.isFinite(p.y)));
  human.heading=(Math.atan2(dx,dy)*180/Math.PI+360)%360;
  assert(human.walkPath(way));
  const frames=[];
  const feet=trackSupport(shoes,a.surface), team=trackSupport(hooves,a.surface,true);
  for(let step=0;step<=45;step++){
    const t=step/15;
    const x=a.x+dx*t*1.45,y=a.y+dy*t*1.45;
    eye.set(x-dx*5,a.surface+1.65,-y+dy*5);
    human.update(1/15,eye);
    human.root.updateMatrixWorld(true);
    gait.advance(1.3/15,1.3,1/15);
    carrier.position.set(a.x+dx*t*1.3-2*dy,a.surface,-(a.y+dy*t*1.3+2*dx));
    carrier.rotation.y=Math.atan2(dx,-dy);
    carrier.updateMatrixWorld(true);
    if(step>=15){feet.tick();team.tick();}
    if(step>=15&&step%3===0){
      const relative=group=>round(Math.min(...Object.values(sample(group)))-a.surface);
      frames.push({t:round(t),human:[round(human.e),round(human.n)],shoe:relative(shoes),hoof:relative(hooves)});
    }
  }
  const p=frames.at(0).human,q=frames.at(-1).human;
  const moved=round(Math.hypot(p[0]-q[0],p[1]-q[1]));
  const shoe=Math.max(...frames.map(f=>Math.abs(f.shoe))),hoof=Math.max(...frames.map(f=>Math.abs(f.hoof)));
  console.log(site,tier,hhmm,moved,shoe,hoof);
  assert(moved>2.7 && moved<2.8 && shoe<.001 && hoof<.001);
  const shoeMotion=feet.summary(),hoofMotion=team.summary();
  console.log('level contact',JSON.stringify({shoeMotion,hoofMotion}));
  controls.push({site,tier,hhmm,moved,shoe,hoof,shoeMotion,hoofMotion,frames});
}

assert.equal(controls.length,16);
human.dispose();
writeFileSync(new URL('contact.json',import.meta.url),JSON.stringify({units:'metres',asset,horse:model.file,levels,
  hooves:summary(horseFrames),shoes:summary(humanFrames),horseFrames,humanFrames,controls},null,2)+'\n');
