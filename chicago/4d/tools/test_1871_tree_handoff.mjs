#!/usr/bin/env node
// T-3760: current-data preservation and the context-to-grown
// renderer contract. Only image decoding is stubbed; all tree geometry is real.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {TreeInstances}=await import('../renderers/web/js/tree-instances.js');
const {createStreetTrees}=await import('../renderers/web/js/street-trees.js');
const {createConfidenceView}=await import('../renderers/web/js/confidence.js');
const {cityContextCard}=await import('../renderers/web/js/city-context.js');
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const doc=read('data/context/1871.json');
const streetDoc=read('data/street_trees/1871.json');
// T-3896: the North Division's platted streets replant its blocks (3543 -> 3440 context trees,
// 6693 -> 6698 street trees); every street tree outside it keeps its place, its number moved on
// by the North Side's walks sorting in among the others (.01161/.01162 are now .01167/.01168).
// T-3888: 20 trees planted by hand on the University's grounds (plan.json hand_trees), and two
// street trees kept off the new landmarks' grounds and fronts (3440 -> 3460, 6698 -> 6696).
// T-3868: the two context trees standing on Cottage Grove Avenue's course are left out (3460 -> 3458).
// T-3947/T-3944 (2026-12-01): North Water Street, laid from the 1870 map, replants the walks on its
// course (6696 -> 6685 street trees), and the trees on its course and on the railways' laid track
// are left out (3458 -> 3454 context trees); its new walks sort in ahead of the probe pair
// (.01167/.01168 are now .01174/.01175, same places).
// T-3984: Michigan Avenue's west walk from Washington to Twelfth fronts houses, not shops, and
// takes the street trees a house walk gets (6685 -> 6692); the cleared shop walks behind it no
// longer sort in ahead of the probe pair (.01174/.01175 are now .01159/.01160, same places).
// T-3985: the parks laid on their blocks plant their own trees (data/context/1871/parks_1871_trees.json), so
// the scattered context trees on them are left out (3454 -> 3428); the streets they closed lose their
// walks' trees and Washington Square's and Vernon Park's houses their walks (6692 -> 6679); fewer walks
// sort in ahead of the probe pair (.01159/.01160 are now .01153/.01154, same places). The Wabash
// Avenue side of the blocks behind Michigan's houses fronts houses too, whose walks take a house
// walk's trees (6679 -> 6802) and sort in ahead of the pair (now .01182/.01183, same places).
// T-3996: the Rock Island line, re-laid up LaSalle Street's line to its depot, leaves the Griswold
// Street walk without houses, and no street tree stands on a laid track (6802 -> 6746); the trees
// taken off the track sort ahead of the probe pair (.01182/.01183 are now .01158/.01159, same places).
// T-4005: Lake Park's basin ends in a rounded head below the ball ground, so the one scattered
// context tree that stood where its water now is is left out (3428 -> 3427).
// T-4015: the West Side's streets drawn from the 1870 map meet the core at Halsted Street; a few
// trees at that edge move along their walks, the diagonal walk just east of Halsted at Milwaukee
// Avenue loses six, and the walks beside the West Side churches and works moved off the new streets
// replant; net 6746 -> 6748.
// T-4014: the city's house lots re-cut at 25 ft fill every division to its 1871 count of buildings,
// and the West Side between the river and Halsted is homes: more house walks, so more walk and yard
// trees (6746 -> 9521) and context trees (3427 -> 3473). The probe pair keep their places under new
// numbers (.01951 where it stood; .01952 moved 1.2 m along its walk, out of a 25 ft house's way in).
// With T-4015's West Side streets the West's lots are refitted to its count: 9561 and 3445.
// T-4016: the streets below Twenty-second Street drawn from the 1870 map, and the South Side's
// lots filled ward by ward, replant the trees there: 3419 and 9583. The new walks sort in ahead of
// the probe pair (.01951/.01952 are now .01977/.01978, same places).
// T-4017: the Northwest Side's streets drawn from the 1870 map replace its lattice; its context
// trees and street trees replant along the drawn walks: 3383 and 9588 (the probe pair unchanged).
// T-4117: a walk tree's trunk stands 2.5 m from every wall and its crown out of the walls above:
// 70 stems too near a house front go, 9518 (the probe pair keep their places as .01962/.01963).
// T-4117: Archer Road drawn across its gap and State Street past Thirty-first take three context
// trees off the new carriageways: 3380.
// T-4158: Wabash Avenue's west walk planted before its churches and open frontage from the 1860s
// photographs (eight trees), and the two before the Drake Block's front taken off: 9524.
// T-4139: no street tree stands inside a rail yard's ground; the one on Harrison's south walk in
// the Michigan Southern yard goes: 9523.
// T-4160: Fassett's gallery and the house beside First Presbyterian replace shop-row fronts on
// the avenue's west walk, so the walk before them is planted by the same rule: 9525.
// T-4166: the Adams House, Trinity Church's neighbours and the other new landmarks stand on
// their walks' frontage, and the walk trees too near their walls go: 9517 (the probe pair
// keep their places as .01959/.01960).
// T-4167: Pine Street drawn through the works and named buildings set back off the walks re-lay the
// town, so the context planting reads 3390 and the walks 9522 (the probe pair keep their places as
// .01973/.01974).
// T-4192..T-4195: the Haymarket widening of Randolph and the new landmarks' grounds re-lay the town,
// so the context planting reads 3387 and the walks 9559 (the probe pair keep their places as
// .01977/.01978).
// T-4183: the town drawn to the 1868-9 Sanborn sheets takes the context tree an added building
// stands on, and the walks before its redrawn and added fronts are planted by the same rule:
// 3386 and 9556 (the probe pair keep their places as .01984/.01985).
// T-4422: more blocks fitted to the sheets, their rows pushed back, re-plant the walks: 9567 (the
// probe pair keep their places as .01974/.01975).
// T-4092: a walk tree's crown keeps wholly clear of a landmark a visitor walks into; the one too
// near the O'Leary cottage goes: 9566 (the probe pair keep their places as .01973/.01974).
// 2026-12-26: 3,382 of 3,386: four stood where houses were laid again along North Clark and LaSalle Streets, now on their own lines.
assert.equal(doc.trees.length,3382,'the current context planting is preserved');
// 2026-12-25: 9,565, one street tree fewer now that North Clark Street is drawn past the cemetery and the hacks and drays moved (the pair keep their places as .01972/.01973).
// 2026-12-26: 9,560, the planting along that street laid again on its own line.
assert.equal(streetDoc.trees.length,9560,'the current street planting is preserved');
assert.equal(streetDoc.withdrawn?.length ?? 0,0,'superseded prototype deletions are absent');
// T-3740 moves .01162 1.2 m along its walk, out of the house's way in;
// both formerly withdrawn IDs still stand, with their original identities.
for (const [id,e,n] of [['tree.01972',301.1,811.53],['tree.01973',292.07,811.43]])
  assert(streetDoc.trees.some(t=>t.id===id&&t.e===e&&t.n===n),'reassigned valid tree IDs must not be withdrawn');
assert(!doc.trees.some(t=>t.id==='tree1871_8387'),'the old pumping-works tree is not reintroduced');
const row=doc.trees.find(r=>r.id==='tree1871_9715');assert(row,'the current generic context probe remains in data');
const r={id:row.id,e:row.e,n:row.n,h:row.height_m,isTree:true};
const id=`context:1871:${r.id}`;
const card=()=>cityContextCard(r,doc,{vegetation_note:'Fixture uses the unchanged city planting record.'});
const stem={id,e:r.e,n:r.n,y:2,h:r.h,crownW:row.crown_m*2,card};
const originals={fetch:globalThis.fetch,window:globalThis.window,bitmap:globalThis.createImageBitmap,add:TreeInstances.prototype.add};
const additions=[];
let trees;
let holdBuild=false;
const heldBuilds=[];
const checkpoint=()=>holdBuild?new Promise(resolve=>heldBuilds.push(resolve)):null;
try {
  globalThis.window={location:new URL('https://fixture.invalid/1871/')};
  globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
  globalThis.fetch=async url=>String(url).endsWith('/street_trees/1871.json')
    ? new Response(JSON.stringify({scene:'1871',trees:[],placement:{variants:1}}),{headers:{'content-type':'application/json'}})
    : new Response(new Uint8Array([1]));
  TreeInstances.prototype.add=function(spec,x,y,z,scale,opts) {
    const h=originals.add.call(this,spec,x,y,z,scale,opts);
    additions.push({spec,x,y,z,h,opts});return h;
  };
  const confidence=createConfidenceView(),problems=[];
  trees=await createStreetTrees({dataBase:new URL('https://fixture.invalid/'),sceneId:'1871',
    terrain:{surfaceHeight:()=>0},confidence,problems,detail:'full',lowSpec:false,
    contextTrees:()=>[stem],levelAt:()=>-.1,checkpoint});
  assert.deepEqual(problems,[]);
  assert.equal(trees.stats.context,1);assert.equal(trees.stats.grown.stems,1,'context-only planting still draws');
  assert.equal(additions.length,1);const grown=additions[0];
  assert.deepEqual([grown.x,grown.y,grown.z],[r.e,1.9,-r.n]);
  assert(Math.abs(grown.h-r.h)<1e-10,'the context keeps its nominal record height');
  assert.equal(grown.opts.crownW,stem.crownW);assert.equal(grown.spec.speciesId,'context_deciduous');
  assert.equal(trees.cardFor(id).sidecar.name,'Reconstructed deciduous tree');
  assert(trees.cardFor(id).libertyIds.includes('L-1871-grown-context-3760'),'the proxy is declared on its own card');
  const camera=new THREE.PerspectiveCamera(60,1,.1,1000);
  camera.position.set(r.e,3,-r.n+6);camera.lookAt(r.e,3,-r.n);camera.updateMatrixWorld();
  assert.equal(trees.pickAt(null,camera)?.id,id,'the real bole opens its own generic card');
  confidence.setHidden('reconstructed',true);assert.equal(trees.pickAt(null,camera),null);
  confidence.setHidden('reconstructed',false);
  const relief = trees.materials.leafMat.bumpMap;
  assert(relief, 'capable Full starts with the existing atlas as leaf relief');
  await trees.setDetail('light');
  assert.equal(trees.materials.leafMat.bumpMap, null, 'switching to Light removes the extra relief sampling');
  await trees.setDetail('full');
  assert.equal(trees.materials.leafMat.bumpMap, relief, 'returning to Full reuses the same atlas');
  const visibleSlots = role => {
    let count=0;
    trees.group.traverse(o=>{
      if(!o.isBatchedMesh||!o.name.endsWith('-'+role))return;
      for(const [i,slot] of o._instanceInfo.entries())if(slot.active&&o.getVisibleAt(i))count++;
    });
    return count;
  };
  const settle=()=>{trees.update(0,camera);trees.settle();};
  assert.equal(trees.setBurnt(()=>true),1);settle();
  assert.equal(visibleSlots('leaves'),0);assert(visibleSlots('wood')>0);
  await trees.setMode('spring');settle();
  assert.equal(visibleSlots('leaves'),0,'burnt context trees stay bare through a season rebuild');
  holdBuild=true;
  const clearing=trees.setMode('summer');
  await Promise.resolve();await Promise.resolve();
  assert(heldBuilds.length>0,'the replacement is actually pending');
  trees.setBurnt(null);settle();
  assert(visibleSlots('leaves')>0,'clearing the fire updates the retained live forest');
  holdBuild=false;for(const resolve of heldBuilds.splice(0))resolve();
  await clearing;settle();
  assert(visibleSlots('leaves')>0,'the candidate uses the latest cleared fire state');
  assert.equal(trees.stats.burnt,0);
  holdBuild=true;
  const charring=trees.setDetail('light');
  await Promise.resolve();await Promise.resolve();assert(heldBuilds.length>0);
  trees.setBurnt(()=>true);settle();
  assert.equal(visibleSlots('leaves'),0,'fire updates the live forest during a detail rebuild');
  holdBuild=false;for(const resolve of heldBuilds.splice(0))resolve();
  await charring;settle();
  assert.equal(visibleSlots('leaves'),0,'the mounted candidate receives the latest burnt state');
  assert.equal(trees.stats.burnt,1);assert(visibleSlots('wood')>0);
  trees.setBurnt(null);await trees.setDetail('full');settle();
  assert(visibleSlots('leaves')>0);
  for (const mode of ['spring','fall','winter']) {
    await trees.setMode(mode);trees.update(0,camera);trees.settle();
    assert.equal(trees.stats.grown.stems,1);assert.equal(trees.stats.context,1);
    assert.equal(trees.cardFor(id).id,id,'season rebuild retains inspection identity');
    if (mode==='winter') {
      let leafArea=0;
      trees.group.traverse(o=>{
        if(o.isBatchedMesh&&o.material.name==='timber-leaves') {
          // A bare template carries one degenerate triangle for the batch.
          // Measure support area, rather than mistaking that slot for a leaf.
          const p=o.geometry.attributes.position,ix=o.geometry.index;
          const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
          for (let i=0;i<ix.count;i+=3) {
            a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));
            leafArea+=b.sub(a).cross(c.sub(a)).length()/2;
          }
        }
      });
      assert.equal(leafArea,0,'winter handoff draws wood, with no solid portable crown or leaf area');
    }
  }
  const prior=trees.group.children[0];
  holdBuild=true;
  const rebuilding=trees.setMode('summer');
  await Promise.resolve();
  assert.equal(trees.group.children[0],prior,'the live forest stays mounted while its replacement grows');
  let duplicateDone=false;
  const duplicate=trees.setMode('summer').then(()=>{duplicateDone=true;});
  await Promise.resolve();await Promise.resolve();
  assert.equal(duplicateDone,false,'a repeated choice joins the pending rebuild');
  holdBuild=false;for(const resolve of heldBuilds.splice(0))resolve();
  await Promise.all([rebuilding,duplicate]);
  assert.notEqual(trees.group.children[0],prior);
  assert.equal(trees.group.children.length,1);
  await Promise.all([trees.setMode('summer'),trees.setMode('winter')]);
  assert.equal(trees.group.children.length,1,'only the latest concurrent seasonal forest is attached');
  assert.equal(trees.stats.mode,'winter');
  await trees.setMode('hidden');assert.equal(trees.group.visible,false);
  assert.equal(trees.pickAt(null,camera),null);assert.equal(trees.cardFor(id).id,id,'Hide retains card metadata');
  trees.setBurnt(()=>true);
  await trees.setMode('summer');settle();
  assert.equal(visibleSlots('leaves'),0,'a fire choice made while hidden applies on show');
  assert(visibleSlots('wood')>0);assert.equal(trees.stats.burnt,1);
  trees.setBurnt(null);settle();assert(visibleSlots('leaves')>0);
  await trees.setMode('hidden');
  let released=0;trees.materials.leafMat.addEventListener('dispose',()=>released++);
  const late=trees.setMode('summer');trees.dispose();await late;trees.dispose();
  assert.equal(released,1,'owned materials are released once');
  assert.equal(trees.group.children.length,0,'a late rebuild cannot remount disposed trees');
  trees=null;
} finally {
  trees?.dispose();TreeInstances.prototype.add=originals.add;
  globalThis.fetch=originals.fetch;globalThis.window=originals.window;globalThis.createImageBitmap=originals.bitmap;
}
console.log('PASS 1871 current planting, real generic growth/picking/confidence, winter wood, pending/latest fire and detail state, disposal and hidden cards');
