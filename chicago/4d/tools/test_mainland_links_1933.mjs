import fs from 'node:fs';
import assert from 'node:assert/strict';
import {register} from 'node:module';
const root = new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createWalker}=await import(new URL('renderers/web/js/walker.js',root));
const data=f=>JSON.parse(fs.readFileSync(new URL('data/'+f+'.json',root)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const {createContext}=await import(new URL('renderers/web/js/context.js',root));
const doc=data('context/1933');
const keys=['michigan_14_16','michigan_20_21','south_side_cermak_east'];
const links=doc.batches.find(b=>b.id==='streets').rows.filter(row=>keys.includes(row[4]));
assert.equal(links.length,7);
assert.equal(new Set(links.map(r=>r[4])).size,3);
// Render the mainland, railway, street approaches and landmark responsible
// for 1933 grade separation. Keep all mainland furnishings and buildings.
for(const key of ['fair_districts','fair_walks','north_bridge','lagoon_bridges'])delete doc[key];
doc.fair_furnishings=doc.fair_furnishings.slice(-doc.mainland_tree_count);
globalThis.window={location:new URL('https://fixture.invalid/1933/')};
globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.fetch=async url=>{
 const path=String(url);
 if(path.endsWith('context/1933.json'))return new Response(JSON.stringify(doc));
 if(path.startsWith('file:')&&path.endsWith('.json'))return new Response(fs.readFileSync(url));
 return new Response(new Uint8Array([1]));
};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
for(const detail of ['full','light']){
 const city=await createContext({dataBase:new URL('data/',root),sceneId:'1933',terrain,detail});
 const camera=new THREE.PerspectiveCamera(50,1,.05,145);
 const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
 walker.setContextFootprints(city.footprintsNear);
 const {state}=walker;
 const here=()=>[state.e,state.n];
 const streets=city.streetLines(), group=city.group;
 group.updateMatrixWorld(true);
 const road=group.getObjectByName('context:fair:streets'), walk=group.getObjectByName('context:fair:south-side-sidewalks');
 let covered=0,hits=0;
 const routes={};
 for(const [e,n,x,y,id,name] of links){
   assert(streets.some(r=>r.e0===e&&r.n0===n&&r.e1===x&&r.n1===y&&r.name===name),id+' missing');
   const len=Math.hypot(x-e,y-n);
   for(const k of [-6.2,0,6.2]){
    const de=k*(y-n)/len,dn=k*(e-x)/len;
    const line=routes[id+' '+k]??=[[e+de,n+dn]];
    line.push([x+de,y+dn]);
    for(let t=.04;t<.98;t+=10/len){
      const u=e+de+t*(x-e),v=n+dn+t*(y-n),g=field.sample(u,v);
      const ray=new THREE.Raycaster(new THREE.Vector3(u,g+2,-v),new THREE.Vector3(0,-1,0));
      const surface=ray.intersectObject(k?walk:road,false)[0];
      assert(surface&&Math.abs(surface.point.y-g)<.25,'missing ground '+[id,k,u,v,g,surface?.point.y]);
      hits++;
    }
   }
 }
 for(const [name,line] of Object.entries(routes)){
  for (const sprint of [false,true]) {
   const path=sprint?[...line].reverse():line;
   walker.teleport({local_e:path[0][0],local_n:path[0][1],yaw_deg:0});
   assert(dist(here(),path[0])<.02,'start');
   for(const b of path.slice(1)){
    const a=here(), length=dist(a,b),steps=Math.ceil(length*20)+20;
    let i=0;
    while(dist(here(),b)>.11&&i++<steps){
     const length=dist(here(),b);
     walker.update(sprint?.012:.025,{forward:(b[1]-state.n)/length,strafe:(b[0]-state.e)/length,yawDelta:0,pitchDelta:0,flying:false,sprint,clearLook(){}});
     assert(!terrain.isWater(...here()),'water');
    }
    assert(i<=steps,'stopped '+name+' at '+here()+' en route to '+b);
    covered+=length;
   }
  }
 }
 console.log(detail,links.length,'map segments',hits,'surface hits',Math.round(covered),'m traversed');
 city.dispose();
}
