#!/usr/bin/env node
/** T-3654: the actual context casters share the colour pass's confidence controls.
 * Tiny loader fixtures exercise createCityContext itself without a browser or GPU.
 * Shader hooks and live uniforms are checked here; native GLSL/shadow rendering
 * remains a separate published-browser reading. */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const { createCityContext, cityContextCard, cityContextSignHit, cityContextRenderedPlan } = await import('../renderers/web/js/city-context.js');

const texture = () => new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
const mapped = new THREE.MeshStandardMaterial({name:'mapped',map:texture(),alphaMap:texture(),alphaTest:.3,
  displacementMap:texture(),displacementScale:.2,displacementBias:.1,side:THREE.DoubleSide});
mapped.shadowSide=THREE.FrontSide; mapped.clipShadows=true;
mapped.clippingPlanes=[new THREE.Plane(new THREE.Vector3(0,1,0),0)]; mapped.clipIntersection=true;
mapped.wireframeLinewidth=2;
const plain = new THREE.MeshStandardMaterial({name:'plain'}); plain.visible=false;
const leaf = new THREE.MeshStandardMaterial({name:'leaf',map:texture(),alphaTest:.1,alphaToCoverage:true});
const road = new THREE.MeshStandardMaterial({name:'road'});
const box = () => {
  const g=new THREE.BoxGeometry(1,1,1);
  g.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1),1));
  return g;
};
const kit = new THREE.Group(), infrastructure = new THREE.Group();
const template = (id,material,vegetation=false) => {
  const nodes={near:`${id}_near`,far:`${id}_far`};
  for(const name of Object.values(nodes)) {
    const mesh=new THREE.Mesh(box(),material); mesh.name=name; kit.add(mesh);
  }
  return {id,name:id,nodes,width_m:1,depth_m:1,eave_m:1,triangles:{near:12,far:12},vegetation};
};
const definition={templates:[template('house',mapped),template('house_alt',mapped),template('plain',plain)],
  vegetation:[template('tree',leaf,true)],asset_bytes:0};
for(const [material,layer] of [[mapped,'bridges'],[mapped,'bridges'],[road,'streets']]) {
  const mesh=new THREE.Mesh(box(),material);mesh.userData.layer=layer;infrastructure.add(mesh);
}
const building=(id,kit,e)=>({id,kit,e,n:20,width_m:10,depth_m:8,eave_m:9,district:'fixture',base_m:0});
const doc={kit_definition:'kit.json',kit_glb:'kit.glb',infrastructure_glbs:['infrastructure.glb'],tile_m:500,
  buildings:[building('a','house',20),building('b','house',520),building('c','house_alt',40),building('d','plain',70)],
  trees:[{id:'tree',e:90,n:20,height_m:6,crown_m:2,base_m:0}]};
const confidence=createConfidenceView();
const originalFetch=globalThis.fetch, originalLoad=GLTFLoader.prototype.loadAsync;
let city, phone, phoneDoc;
try {
  globalThis.fetch=async url=>{
    assert.equal(new URL(url).pathname,'/kit.json');
    return new Response(JSON.stringify(definition),{headers:{'content-type':'application/json'}});
  };
  GLTFLoader.prototype.loadAsync=async url=>{
    const file=new URL(url).pathname;
    assert(['/kit.glb','/infrastructure.glb'].includes(file));
    return {scene:file==='/kit.glb'?kit:infrastructure};
  };
  city=await createCityContext({doc,dataBase:new URL('https://fixture.invalid/'),
    terrain:{surfaceHeight:()=>0},confidence,detail:'full'});
  phoneDoc={...doc};
  phone=await createCityContext({doc:phoneDoc,
    dataBase:new URL('https://fixture.invalid/'),terrain:{surfaceHeight:()=>0},confidence:null,detail:'light'});
} finally {
  globalThis.fetch=originalFetch; GLTFLoader.prototype.loadAsync=originalLoad;
}
// T-4009: a phone makes a tile's near houses when it first comes near, the first of each kit form at
// boot; the counts, the picture near the eye and what the fire binds are the whole city's still.
{
  const near=()=>{const l=[];phone.group.traverse(o=>{if(o.userData.contextTier==='near')l.push(o);});return l;};
  const ids=()=>near().flatMap(o=>o.userData.rows.map(r=>r.id)).sort();
  assert.equal(phone.nearGroupsWaiting(),1,'the second tile\'s house waits');
  assert.deepEqual(ids(),['a','c','d'],'one group of each kit form stands from boot');
  assert.equal(phone.census.meshes,city.census.meshes);
  assert.equal(phone.census.triangles,city.census.triangles);
  const eye=new THREE.PerspectiveCamera(62,1,.1,28000);
  eye.position.set(-150,2,-20);eye.lookAt(0,2,-20);phone.update(0,eye);
  assert.equal(phone.nearGroupsWaiting(),1,'a tile out of reach is not made');
  eye.position.set(740,2,-20);eye.lookAt(520,2,-20);phone.update(0,eye);
  assert.equal(phone.nearGroupsWaiting(),0,'its tile near, the house is made');
  const b=near().find(o=>o.userData.rows.some(r=>r.id==='b'));
  assert(b.visible && b.castShadow===false,'and shown in the same frame');
  const full=[];city.group.traverse(o=>{if(o.userData.contextTier==='near'&&o.userData.rows.some(r=>r.id==='b'))full.push(o);});
  const at=(o,id)=>{const m=new THREE.Matrix4();o.getMatrixAt(o.userData.rows.findIndex(r=>r.id===id),m);return m.elements;};
  assert.deepEqual(at(b,'b'),at(full[0],'b'),'standing where the whole city stands it');
  phone.makeNearGroups();assert.equal(near().length,4);
  // the walks a planned route keeps to, the same once the records are packed
  phoneDoc.walk_surfaces=[
    {id:'w0',kind:'walk',a:[-5,2],b:[5,2],width_m:1.5,y:.2},{id:'c0',kind:'crossing',a:[5,2],b:[5,9],width_m:2,y:.1},
    {id:'r0',kind:'road',a:[-5,8],b:[5,8],width_m:9,y:0},{id:'w1',kind:'walk',a:[900,2],b:[950,2],width_m:1.5,y:.2}];
  const box={e0:-50,e1:50,n0:-50,n1:50},before=phone.routeFeatures(box);
  assert.equal(before.walks.length,2);
  phone.packWalks();assert.deepEqual(phone.routeFeatures(box),before,'packed walks route as the records did');
  phone.dispose();
}
const camera=new THREE.PerspectiveCamera(62,1,.1,28000);
camera.position.set(300,20,0);camera.lookAt(300,0,-100);city.update(0,camera);
const near=[],bridges=[],far=[],streets=[];
city.group.traverse(o=>{
  if(!o.isMesh)return;
  if(o.userData.contextTier==='near')near.push(o);
  else if(o.userData.contextTier==='far')far.push(o);
  else if(o.userData.layers?.includes('bridges'))bridges.push(o);
  else streets.push(o);
});
assert.equal(near.length,4,'all building instance batches are tested');
assert.equal(bridges.length,1,'the two portable bridge primitives form one material batch');
assert(near.every(o=>o.userData.treeCount===0),'no portable tree crown remains');
// T-4325. The city reuses static transforms, but a nested overlay,
// reparenting and calls through either Three update path must still work.
{
  const group = city.group, block = near[0], sign = new THREE.Object3D();
  assert.equal(block.matrixAutoUpdate, false);
  group.updateMatrixWorld(true);
  const at = block.matrixWorld.clone();
  group.position.x = 7;
  group.updateWorldMatrix(false, true, true);
  assert.notDeepEqual(block.matrixWorld, at);
  group.position.x = 0;
  group.updateMatrixWorld(true);
  assert.deepEqual(block.matrixWorld, at);
  block.add(sign);
  sign.position.y = 3;
  group.updateMatrixWorld(true);
  assert.deepEqual(sign.matrixWorld, at.clone().multiply(sign.matrix));
  sign.position.y = 4;
  group.updateMatrixWorld(true);
  assert.deepEqual(sign.matrixWorld, at.clone().multiply(sign.matrix));
  sign.matrixAutoUpdate = false;
  group.add(sign);
  sign.matrixWorld.makeTranslation(72, 0, 0);
  group.updateMatrixWorld(true);
  assert.deepEqual(sign.matrixWorld, sign.matrix);
  group.remove(sign);
}
// A skipped leaf must rejoin on every supported invalidation path. Exercise
// ordinary mesh and instanced mesh paths, including a live callback that
// changes a later sibling in the middle of a cached pass.
{
  const { fixedStreetMatrices, StreetMesh, StreetInstances } = await import('../renderers/web/js/fixed-street-matrices.js');
  assert(near.every(m => m instanceof StreetInstances) && far.every(m => m instanceof StreetMesh));
  const group = new THREE.Group(), trigger = new THREE.Object3D();
  const mesh = new StreetMesh(box(), plain), instances = new StreetInstances(box(), plain, 1);
  let touch = false, calls = 0, ordinary = 0;
  trigger.updateMatrixWorld = function (force) {
    ordinary++;
    if (touch) { instances.position.y = 16; instances.updateMatrix(); touch = false; }
    THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
  };
  group.add(trigger, mesh, instances);
  fixedStreetMatrices(group);
  group.updateMatrixWorld(true);
  touch = true;
  group.updateMatrixWorld(true);
  assert.equal(instances.matrixWorld.elements[13], 16, 'an earlier live sibling invalidates the rest of this pass');
  group.updateMatrixWorld(true);
  assert.equal(ordinary, 3, 'a custom callback runs on every pass');
  mesh.matrix.makeTranslation(3, 0, 0);
  mesh.matrixWorldNeedsUpdate = true;
  group.updateMatrixWorld(false);
  assert.equal(mesh.matrixWorld.elements[12], 3, 'an explicit matrix edit reaches a clean leaf');
  mesh.matrixAutoUpdate = true;
  for (const x of [4, 5]) {
    mesh.position.x = x;
    group.updateMatrixWorld(true);
    assert.equal(mesh.matrixWorld.elements[12], x, 'an automatic local transform stays live');
  }
  const original = instances.updateMatrixWorld;
  instances.updateMatrixWorld = original;
  group.updateMatrixWorld(true);
  instances.updateMatrixWorld = function (force) { calls++; original.call(this, force); };
  group.updateMatrixWorld(true);
  group.updateMatrixWorld(true);
  assert.equal(calls, 2, 'a late override runs even when the old method had been assigned back');
  const before = mesh.matrixWorld.clone();
  group.remove(mesh);
  const replacement = new THREE.Object3D();
  replacement.position.x = 21;
  group.add(replacement);
  mesh.position.x = 22;
  group.updateMatrixWorld(true);
  assert.equal(replacement.matrixWorld.elements[12], 21);
  assert.deepEqual(mesh.matrixWorld, before, 'a same-size replacement drops the detached mesh');
}
// The renderer sees an ordered subset for just this camera's draw. Keep
// off-screen casters, VSM receivers, sign parents and uncullable uploaders.
{
  const { StreetMesh } = await import('../renderers/web/js/fixed-street-matrices.js');
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(60, 1, .1, 100);
  const group = city.group, all = group.children, original = scene.onBeforeRender;
  const extras = Array.from({length:7}, () => new StreetMesh(box(), road));
  const [behind, caster, ahead, hidden, receiver, parent, always] = extras;
  for (const mesh of extras) mesh.position.z = 8;
  ahead.position.z = hidden.position.z = -8;
  caster.castShadow = true; hidden.visible = false; receiver.receiveShadow = true;
  parent.add(new THREE.Object3D()); always.frustumCulled = false;
  scene.add(new THREE.Group(), group, new THREE.Group());
  group.add(...extras);
  const canonical = all.slice(), renderer = {shadowMap:{type:THREE.PCFShadowMap}};
  const draw = action => {
    const finish = city.prepareDraw(scene);
    try {
      scene.updateMatrixWorld();
      eye.updateMatrixWorld();
      scene.onBeforeRender(renderer, scene, eye);
      const branch = scene.children[1];
      assert.notEqual(branch, group);
      assert.equal(group.children, all);
      assert.deepEqual(group.children, canonical);
      assert(branch.children.every(m => m.parent === group));
      action(branch.children.filter(m => extras.includes(m)));
    } finally {
      finish();
      assert.equal(scene.children[1], group);
      assert.equal(scene.onBeforeRender, original);
    }
  };
  draw(selected => assert.deepEqual(selected, [caster, ahead, parent, always]));
  renderer.shadowMap.type = THREE.VSMShadowMap;
  draw(selected => assert.deepEqual(selected, [caster, ahead, receiver, parent, always]));
  eye.lookAt(0, 0, 8);
  draw(selected => {
    assert.deepEqual(selected, [behind, caster, receiver, parent, always], 'camera moved since the last census');
    scene.updateMatrixWorld();
    assert.equal(scene.children[1], group, 'a nested pass starts from the complete group');
  });
  assert.throws(() => draw(() => { throw Error('interrupted draw'); }), /interrupted draw/);
  const finish = city.prepareDraw(scene);
  scene.onBeforeRender(renderer, scene, new THREE.ArrayCamera());
  assert.equal(scene.children[1], group, 'headset views keep the full group');
  finish();
  scene.onBeforeRender = () => {};
  assert.equal(city.prepareDraw(scene), undefined, 'an existing hook keeps control');
  group.remove(...extras);
  scene.remove(group);
  for (const mesh of extras) mesh.geometry.dispose();
}
const [stem]=city.treeStems();
assert.equal(city.treeStems().length,1,'the tree has exactly one renderer handoff');
assert.deepEqual([stem.id,stem.e,stem.n,stem.y,stem.h,stem.crownW],['context:1871:tree',90,20,0,6,4]);
assert.equal(stem.card().sidecar.name,'Reconstructed deciduous tree');
assert.equal(city.census.handedOffTrees,1);
const casters=[...near,...bridges], depths=new Set(), owners=new Map();
const compileHook = (material,lib) => {
  const shader={uniforms:THREE.UniformsUtils.clone(lib.uniforms),vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader};
  material.onBeforeCompile(shader,{}); return shader;
};
const shaders=[];
for(const mesh of casters) {
  assert(mesh.castShadow,`${mesh.name} is a real Full-detail caster`);
  const material=mesh.material,depth=mesh.customDepthMaterial;
  assert(depth?.isMeshDepthMaterial,`${mesh.name} needs its confidence-patched shadow material`);
  assert.equal(depth.depthPacking,THREE.RGBADepthPacking);
  assert.equal(depth.visible,material.visible,'shadow visibility follows the colour owner');
  assert.equal(depth.side,material.shadowSide??material.side);
  for(const key of ['map','alphaMap','displacementMap','displacementScale','displacementBias','wireframe',
    'wireframeLinewidth','clipShadows','clippingPlanes','clipIntersection']) assert.equal(depth[key],material[key],key);
  assert.equal(depth.alphaTest,material.alphaToCoverage ? .5 : material.alphaTest);
  if(owners.has(material))assert.equal(depth,owners.get(material),'one colour owner reuses its depth across batches');
  owners.set(material,depth);depths.add(depth);
  const grade=mesh.geometry.getAttribute('_confidence');
  assert(grade && grade.count>0);for(let i=0;i<grade.count;i++)assert.equal(grade.getX(i),1);
  const shadow=compileHook(depth,THREE.ShaderLib.depth),colour=compileHook(material,THREE.ShaderLib.standard);
  assert.match(shadow.vertexShader,/attribute float _confidence;/);
  assert.match(shadow.vertexShader,/vConfidence =/);
  assert.match(shadow.fragmentShader,/if \(hide > 0\.0\) discard;/);
  assert.match(shadow.fragmentShader,/chicago_bayer4/);
  for(const key of ['uHideLevel','uConfMode','uGradeMode','uGradeOpacity'])assert.equal(shadow.uniforms[key],colour.uniforms[key],key);
  shaders.push(shadow);
}
assert.equal(depths.size,owners.size,'different colour owners never share cached depth maps');
assert.equal(owners.size,2);
assert.equal(owners.get(plain).map,null,'the unmapped owner cannot inherit another caster’s atlas');
for(const mesh of [...far,...streets]) {
  assert.equal(mesh.castShadow,false);assert.equal(mesh.customDepthMaterial,undefined,'noncasters need no depth owner');
}
confidence.set(false);confidence.setHidden('reconstructed',true);
for(const shader of shaders) {
  assert.equal(shader.uniforms.uConfMode.value,0);
  assert.equal(shader.uniforms.uHideLevel.value.z,1,'Hide reaches the depth pass even with the colour view off');
}
assert.equal(city.pickAt(null,camera),null,'hidden context still cannot intercept inspection');
confidence.setHidden('reconstructed',false);confidence.set(true);
confidence.setGrade('reconstructed',{mode:'dither',opacity:.34});
for(const shader of shaders) {
  assert.equal(shader.uniforms.uHideLevel.value.z,0);
  assert.equal(shader.uniforms.uConfMode.value,1);
  assert.equal(shader.uniforms.uGradeMode.value.z,2);
  assert.equal(shader.uniforms.uGradeOpacity.value.z,.34);
}
city.setDetail('light');city.update(0,camera);
assert(near.every(o=>!o.castShadow),'Light keeps its existing near-shadow policy');
assert(bridges.every(o=>o.castShadow),'bridge casting remains unchanged');
city.setDetail('full');city.update(0,camera);assert(near.every(o=>o.castShadow));
const disposed=new Map([...depths].map(d=>[d,0]));
for(const depth of depths)depth.addEventListener('dispose',()=>disposed.set(depth,disposed.get(depth)+1));
city.dispose();city.dispose();
assert([...disposed.values()].every(n=>n===1),'every owned depth is disposed exactly once');
assert.equal(city.treeStems().length,0,'disposed context releases handoff records');
console.log('PASS 1871 context: building/bridge shadow ownership, confidence/depth map isolation, tier policy and disposal; tree records handed off once with their generic cards and no portable crowns');

// T-3969: deterministic, count-weighted sampling and adjacency exclusion.
const { chooseGenericTrade } = await import('../renderers/web/js/city-signs-1871.js');
const labels=['Grocers','Barbers','Boots and Shoes'];
const counts={Grocers:8,Barbers:1,'Boots and Shoes':1};
const draws=Array.from({length:3000},(_,i)=>chooseGenericTrade('fixture-'+i,labels,counts));
assert.deepEqual(draws,Array.from({length:3000},(_,i)=>chooseGenericTrade('fixture-'+i,labels,counts)));
assert(draws.filter(x=>x==='GROCERS').length>2000,'common trade should dominate');
assert(draws.includes('BARBER SHOP') && draws.includes('BOOTS & SHOES'),'rare trades must remain possible');
assert.equal(chooseGenericTrade('a',labels,counts,new Set(['GROCERS','BARBER SHOP'])),'BOOTS & SHOES');
assert.equal(chooseGenericTrade('a',[],counts),null);
console.log('PASS deterministic weighted generic trade selection');

// T-3968: the same Inspect record distinguishes a named business, an upstairs
// office, generic trade and a wall advertisement without implying exact parcels.
const cardRow={id:'shop',district:'fixture',t:{name:'Shop',storeys:3,roof:'flat',material:'brick'},w:8,d:12,h:9};
const firm={name:'Bassett & Hammond',trade:'hats',address:'124 Lake',listings:[{section:'alphabetical',page:103,line:19223,text:'Bassett & Hammond, hats, caps and furs, 124 Lake'}]};
const upper={...firm,name:'Office fixture',address:'122 Lake'};
const named=cityContextCard(cardRow,{}, {}, {firm,upper,signs:[{kind:'fascia'},{kind:'upper'}]}).sidecar.attributes;
assert.equal(named.firm.confidence,'attested');assert.match(named.firm.note,/p\. 103/);
assert.equal(named.firm_place.confidence,'inferred');assert.match(named.firm_place.note,/not a surveyed parcel/);
assert.equal(named.upstairs.confidence,'attested');assert.equal(named.upstairs_place.confidence,'inferred');
const generic=cityContextCard(cardRow,{}, {}, {trade:'CROCKERY',upper,advertiser:firm,signs:[{kind:'fascia'},{kind:'upper'},{kind:'wall'}]}).sidecar;
assert.equal(generic.name,'CROCKERY');assert.equal(generic.attributes.trade.confidence,'reconstructed');assert.equal(generic.attributes.firm,undefined);
assert.match(generic.attributes.advertisement_place.note,/does not establish/);assert.equal(generic.attributes.advertiser.confidence,'attested');assert.equal(generic.attributes.upstairs.confidence,'attested');
const farBusiness=cityContextCard(cardRow,{}, {}, {firm,upper,signs:[{kind:'fascia'}]}).sidecar.attributes;
assert.equal(farBusiness.upstairs,undefined,'unlettered office is not shown as a visible tenant');
console.log('PASS T-3968 business Inspect evidence grades and advertiser/occupant separation');

// Actual sign triangles resolve to the row and the selected business role;
// a collapsed/burnt far board must never intercept a click.
const signRanges=[{row:cardRow,kind:'upper',v0:0,v1:3},{row:cardRow,kind:'wall',v0:4,v1:7},{row:cardRow,kind:'fascia',v0:8,v1:11,burnt:true}];
const signHitAt=v=>cityContextSignHit({face:{a:v},object:{userData:{signRanges}}});
assert.equal(signHitAt(2).kind,'upper');assert.equal(signHitAt(4).kind,'wall');assert.equal(signHitAt(8),null);assert.equal(signHitAt(20),null);
const wallCard=cityContextCard(cardRow,{}, {}, {trade:'CROCKERY',advertiser:firm,signs:[{kind:'wall'}]},'wall').sidecar;
assert.match(wallCard.name,/wall advertisement/);assert.equal(wallCard.attributes.firm,undefined);
const officeCard=cityContextCard(cardRow,{}, {}, {firm,upper,signs:[{kind:'upper'}]},'upper').sidecar;
assert.match(officeCard.name,/Office fixture — upstairs business/);
const landmark={...cardRow,wall:{building:{name:'Named building fixture',grade:'attested',sources:[],identity:'fixture',place:'fixture',form:'fixture'}}};
assert.equal(cityContextCard(landmark,{}, {}, {firm,signs:[{kind:'frieze'}]},'landmark').sidecar.name,'Named building fixture');
const multiTenantPlan={firm,upper,advertiser:firm,signs:[{kind:'fascia'},{kind:'upper'},{kind:'wall'}]};
const streetRecord=cityContextCard(cardRow,{}, {},multiTenantPlan,'fascia');
const officeRecord=cityContextCard(cardRow,{}, {},multiTenantPlan,'upper');
const advertRecord=cityContextCard(cardRow,{}, {},multiTenantPlan,'wall');
assert.equal(new Set([streetRecord.id,officeRecord.id,advertRecord.id]).size,3,'Navigator must not cache different tenants under one selection ID');
assert.equal(cityContextCard(cardRow,{}, {},multiTenantPlan,'upper').id,officeRecord.id,'repeat inspection retains its selection identity');
console.log('PASS T-3968 actual batched sign selection, upstairs/wall titles, burnt sign exclusion and landmark identity');
// T-4192: a front lettered with its block's name says which block, from the directory's line.
const blockRec={id:'oriental_building',name:'Oriental Building',lettering:'ORIENTAL BUILDING',placed_by:'between',source_id:'edwards_chicago_directory_1871',
  listing:{page:55,line:7340,text:'ORIENTAL BUILDING— West side LaSalle, bet.'}};
const blockCard=cityContextCard(cardRow,{}, {}, {trade:'CROCKERY',block:blockRec,signs:[{kind:'fascia'},{kind:'block'}]}).sidecar.attributes;
assert.equal(blockCard.block_name.value,'Oriental Building');assert.equal(blockCard.block_name.confidence,'attested');
assert.match(blockCard.block_name.note,/inferred/);assert.deepEqual(blockCard.block_name.sources,['edwards_chicago_directory_1871']);
assert.equal(cityContextCard(cardRow,{}, {}, {trade:'CROCKERY',block:blockRec,signs:[{kind:'fascia'}]}).sidecar.attributes.block_name,undefined,'an unlettered block name is not shown');
assert.equal(cityContextRenderedPlan({block:blockRec,signs:[{kind:'fascia'}]},new Set(['fascia'])).block,null);
console.log('PASS T-4192 a block name lettered on the front is on its card, with its directory line');

const planned={firm,upper,advertiser:firm,trade:'HATS',signs:[{kind:'fascia'},{kind:'upper'},{kind:'wall'},{kind:'frieze',landmark:true}]};
assert.equal(cityContextRenderedPlan(planned,new Set()),null,'undrawn plans are not visible businesses');
const upperOnly=cityContextRenderedPlan(planned,new Set(['upper']));assert.equal(upperOnly.firm,null);assert.equal(upperOnly.upper,upper);assert.equal(upperOnly.advertiser,null);
const namedOnly=cityContextRenderedPlan(planned,new Set(['frieze']));assert.equal(namedOnly.firm,null);assert.equal(namedOnly.trade,null);
assert.equal(cityContextRenderedPlan(planned,new Set(['fascia'])).firm,firm);
console.log('PASS T-3968 undrawn businesses and landmark-only lettering are not attributed to storefronts');
// T-4192 (round 3): a block the city record puts east of Wabash stands on block_names.json's own
// lettering face, which only the lettering reads; a front on no face of either keeps no block.
{
  const { matchBlocks } = await import('../renderers/web/js/city-signs-1871.js');
  const { readFileSync } = await import('node:fs');
  const names = JSON.parse(readFileSync(new URL('../data/context/1871/block_names.json', import.meta.url)));
  const face = names.faces.find(f => f.id === 'randolph_n_michigan_wabash');
  assert.ok(face && !face.numbers, 'the lettering face east of Wabash carries no numbers');
  const front = (id, e) => ({ r: { id }, w: 8, storeys: 3, out: [0, -1], centre: [e, face.a[1] + face.half_m + 3] });
  const nearWabash = front('fixture_wabash', face.b[0] + face.cross_half_m[1] + 4.5), middle = front('fixture_middle', (face.a[0] + face.b[0]) / 2 + 0.3);
  const astray = { r: { id: 'fixture_astray' }, w: 8, storeys: 3, out: [0, -1], centre: [face.b[0] - 400.3, face.a[1] + 30] };
  matchBlocks(names.blocks.filter(b => b.face === face.id), [nearWabash, middle, astray], names.faces);
  assert.equal(nearWabash.block?.name, "McKee's Building", "McKee's Building at Randolph's north-east corner of Wabash");
  assert.equal(middle.block?.name, "Bowen's Building", "Bowen's Building between Michigan and Wabash");
  assert.equal(astray.block, undefined, 'a front on no face takes no block');
  const without = front('fixture_no_faces', face.b[0] + face.cross_half_m[1] + 4.5);
  matchBlocks(names.blocks.filter(b => b.face === face.id), [without]);
  assert.equal(without.block, undefined, 'without the lettering faces nothing is placed off the directory faces');
  console.log('PASS T-4192 blocks east of Wabash stand on the lettering faces, by corner and between');
}
