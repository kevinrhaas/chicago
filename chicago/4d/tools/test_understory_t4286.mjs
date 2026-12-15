#!/usr/bin/env node
// T-4286. Inspect the actual triangles and the shared date controls at a tree's foot.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);

const THREE=await import('three');
const { plantGround }=await import('../renderers/web/js/plant-ground.js');
const { applySeasonLook, seasonUniforms }=await import('../renderers/web/js/season.js');
const { YARD_PLANTS }=await import('../renderers/web/js/front-yards.js');
const { releaseAfterUpload }=await import('../renderers/web/js/upload-release.js');
const slope=(e,n)=>.071*e+.027*n;
const stem={ x:4,z:2,y:slope(4,-2),h:12,pick:.612,kind:{spec:{speciesId:'ulmus_americana',conf:.35}} };
const point=(attr,i)=>new THREE.Vector3().fromBufferAttribute(attr,i);
function place(cover,...stems) {
  cover.begin();
  for(const s of stems) cover.consider(s,1);
  cover.finish();
}

for(const [level,budget] of [['full',38],['balanced',36]]) {
  const group=new THREE.Group();
  const cover=plantGround(group,slope,null,level,'test');
  place(cover,stem);
  assert.equal(group.children.length,1);
  assert.equal(cover.triangles,budget);
  const {geometry,material}=group.children[0];
  const {position,uv,petals,_confidence}=geometry.attributes;
  // A phone releases static street-tree buffers once the GPU has them.
  // Walk to the next stem after the first upload, as the 1904 walk does.
  group.name='street-trees';
  releaseAfterUpload(group,{[group.name]:[]});
  for (const attr of [...Object.values(geometry.attributes),geometry.index]) attr.onUploadCallback();
  place(cover,{...stem,x:stem.x+1});
  assert.equal(position.getX(16),stem.x+1);
  place(cover,stem);
  const first=position.array.slice();
  const faces=geometry.index.array.slice(0,geometry.drawRange.count);
  assert(faces.every(i=>Math.abs(_confidence.getX(i)-.35)<1e-6));
  const folded=[...new Set(faces)].filter(i=>uv.getX(i)>7.5);
  assert.equal(folded.length,18);
  for(let j=0;j<folded.length;j+=6) {
    const leaf=folded.slice(j,j+6).map(i=>point(position,i));
    for(const p of leaf) {
      const gap=p.y-slope(p.x,-p.z);
      assert(gap>=.006 && gap<=.04,'the lamina sits just above the sloping ground');
    }
    const plane=new THREE.Plane().setFromCoplanarPoints(leaf[0],leaf[1],leaf[3]);
    assert(Math.abs(plane.distanceToPoint(leaf[5]))>.005,'the margins rise on either side of a crease');
  }
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,
    fragmentShader:THREE.ShaderLib.basic.fragmentShader};
  material.onBeforeCompile(shader);
  for(const [name,key] of [['groundFall','uChiLitter'],['groundSnow','uChiSnow'],
    ['groundBloom','uChiBloom'],['patchDry','uChiDry']]) {
    assert.equal(shader.uniforms[name],seasonUniforms[key]);
  }
  for(const [season,date] of [['fall','10-15'],['winter','01-15'],['spring','04-15'],['summer','07-15']]) {
    applySeasonLook(season,'1904-'+date);
    place(cover,stem);
    assert.deepEqual(position.array,first,'changing dates must not reshuffle resting sites');
    place(cover,{...stem,h:1,kind:{spec:YARD_PLANTS.rose}});
    assert.equal(petals.getX(folded[0])>0,season==='summer'&&shader.uniforms.groundBloom.value>0);
  }
  const spread=speciesId=>{
    place(cover,{...stem,kind:{spec:{speciesId}}});
    return point(position,folded[1]).distanceTo(point(position,folded[5]));
  };
  assert(spread('populus_deltoides')>2*spread('salix_nigra'),'narrow willow and broad cottonwood margins');
  place(cover,{...stem,kind:{spec:YARD_PLANTS.arborvitae}});
  assert(folded.every(i=>petals.getW(i)<0),'evergreens use bark scales');
  place(cover,...['bare','parked','raised'].map(key=>({...stem,[key]:true})));
  assert.equal(cover.triangles,0);
  place(cover,...Array.from({length:71},(_,i)=>({...stem,pick:i/71})));
  assert.equal(cover.triangles,64*budget);
  assert(geometry.index.array.every(i=>i<position.count));
  assert(position.array.every(Number.isFinite));
  cover.dispose();
  assert.equal(group.children.length,0);

  // Put a step through each leaf. No tall strip can bridge its vertical face.
  const edge=plantGround(group,(x,z)=>slope(x,z)+(Math.abs(x-4)>.01?1:0),null,level,'test');
  place(edge,stem);
  const at=group.children[0].geometry.attributes.position;
  assert(folded.every(i=>at.getX(i)===stem.x && at.getZ(i)===stem.z));
  edge.dispose();
}
assert.equal(plantGround(new THREE.Group(),slope,null,'light','test'),null);
assert.equal(plantGround(new THREE.Group(),null,null,'full','test'),null);
// Newly planted exhibition turf has much less broken straw than prairie.
const { grassGrainPixels }=await import('../renderers/web/js/grass-grain.js');
const straw=shortLawn=>grassGrainPixels({surface:true,shortLawn})
  .filter((value,i)=>i%4===3 && value<192).length;
assert(straw(true)>0 && straw(true)<straw(false)/2);
console.log('PASS folded litter, slope and curb response, bloom calendar, evergreen, turf and draw budgets');
