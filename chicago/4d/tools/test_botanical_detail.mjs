#!/usr/bin/env node
// Calendar continuity, weather and species checks on production templates.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const { buildTreeTemplate } = await import('../renderers/web/js/tree-model.js');
const { flowerStage, groundCalendar, viewingDay, shoreCottonwood } = await import('../renderers/web/js/tree-phenology.js');
const { seasonUniforms, applySeasonLook, plantWeather, seasonForDate } = await import('../renderers/web/js/season.js');
for(const year of [1812,1835,1871,1893,1904,1933]) {
  const target = year+'-07-01';
  let prev = groundCalendar(year+'-12-31');
  for(let day=Date.UTC(year,0,1); day<Date.UTC(year+1,0,1); day+=86400000) {
    const iso = new Date(day).toISOString().slice(0,10);
    assert.equal(viewingDay(iso,target),iso);
    const look = groundCalendar(iso);
    for(const k of ['snow','frost','litter','brown','straw','beds','bloom']) {
      assert(look[k]>=0 && look[k]<=1);
      assert(Math.abs(look[k]-prev[k])<.06,iso+' jump in '+k);
    }
    applySeasonLook(seasonForDate(iso),iso);
    assert.equal(seasonUniforms.uChiSnow.value,look.snow);
    prev=look;
  }
  assert.equal(viewingDay((year+1)+'-07-01',target),null);
  assert.equal(viewingDay(year+'-02-30',target),null);
}
for(const shape of ['head','cup','umbel']) {
  const stage=(m,rank)=>flowerStage(shape,'1904-'+m+'-15',rank);
  assert(stage('06',.1).open<stage('06',.9).open);
  assert(stage('06',.1).open<stage('07',.1).open);
  assert(stage('08',.91).spent>stage('07',.91).spent);
}
applySeasonLook('summer','1904-07-15');
plantWeather({tempF:64,windMps:1},'06:00');
assert(seasonUniforms.uChiDew.value>.6);
plantWeather({tempF:34,windMps:1,falling:true,precip:'snow',intensity:.6},'09:00');
assert.equal(seasonUniforms.uChiDew.value,0);
assert.equal(seasonUniforms.uChiSnow.value,0);
assert.equal(seasonUniforms.uChiBranchSnow.value,.6);
for(const [family,id] of ['ulmus_americana','populus_deltoides','quercus_alba','salix_nigra','acer_saccharinum'].entries()) {
  const spec={speciesId:id,form:'gallery',h:[16,16]};
  const tree=buildTreeTemplate(spec,713,'near',{fullSprays:true,rootLimit:1.25});
  const uv=tree.leaves.attributes.uv;
  const singles=Array.from({length:uv.count},(_,i)=>uv.getX(i)).filter(u=>u<0);
  console.log(id,singles.length/5,'terminal blades');
  assert(singles.length>0);
  assert(singles.every(u=>Math.floor((-u+1.5)/2)===family+4));
  for(const part of [tree.wood,tree.leaves]) {
    assert(part.attributes.position.array.every(Number.isFinite));
    assert(part.index.array.every(i=>i<part.attributes.position.count));
    part.dispose();
  }
}

// Derive every pair from the existing planting records. An unrelated
// planting of the same species must never acquire a shore identity.
{
  const read = id => JSON.parse(readFileSync(
    new URL('../data/flora/plantings/'+id+'.json', import.meta.url), 'utf8'));
  const later = read('shore_cottonwood_grove_1835');
  const seen = new Set();
  for (const record of [read('shore_cottonwood_grove_1812'),read('massacre_cottonwoods_1812')]) {
    for (const young of record.stems) {
      const shape = shoreCottonwood(record.id, young);
      const adult = later.stems.find(t => t.id===shape.id);
      assert(adult && !seen.has(shape.id), shape.id);
      seen.add(shape.id);
      assert.deepEqual(young.at_local_enu_m,adult.at_local_enu_m);
      assert(young.height_m < adult.height_m);
      assert.deepEqual(shape,shoreCottonwood(later.id,adult));
      assert.equal(shoreCottonwood('other',young),null);
    }
  }
  assert.equal(seen.size,60);
}
// A close cottonwood's root collar grows into the trunk. Weld just its UV seam
// by position and count edge uses. Only the buried hem may have an open edge
// below the first trunk node, in either season.
{
  const spec = { speciesId: 'populus_deltoides', form: 'gallery', h: [25,25], dbh: [.6,1] };
  const seed = 1335068046;
  const opts = { fullSprays: true, rootLimit: 1.25 };
  const tree = buildTreeTemplate(spec, seed, 'near', opts);
  const { skeleton } = tree;
  const winter = buildTreeTemplate(spec, seed, 'near', { ...opts, skeleton, leafCover: 0 });
  const ordinary = buildTreeTemplate(spec, seed, 'near', { skeleton });
  const bare = buildTreeTemplate(spec, seed, 'near', { skeleton, leafCover: 0 });
  const p = tree.wood.attributes.position, index = tree.wood.index.array;
  const xyz = (p,i) => [p.getX(i), p.getY(i), p.getZ(i)];
  const key = i => xyz(p,i).map(v => Math.round(v*1e5)).join(',');
  const edges = new Map();
  let widest = 0;
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = index[i+j], b = index[i+(j+1)%3];
    if (Math.min(p.getY(a),p.getY(b)) >= 1) continue;
    assert.deepEqual(xyz(p,a), xyz(winter.wood.attributes.position,a));
    if (p.getY(a) < .2) widest = Math.max(widest, Math.hypot(p.getX(a), p.getZ(a)));
    if (Math.max(p.getY(a), p.getY(b)) < .2) continue;
    const edge = [key(a), key(b)].sort().join(':');
    edges.set(edge, (edges.get(edge) ?? 0) + 1);
  }
  assert(widest > tree.trunkR*2 && widest <= opts.rootLimit + 1e-5);
  assert(edges.size && [...edges.values()].every(n => n === 2), 'no open root shoulders');
  const forks = (bare.wood.index.count - ordinary.wood.index.count) / 3;
  assert(forks > 0 && forks < ordinary.leaves.index.count / 3, 'forks fit the missing foliage');
  const { uv, position } = tree.leaves.attributes;
  let arches = 0;
  for (let i = 4; i < uv.count; i++) {
    if (uv.getX(i) >= 0 || Math.abs(uv.getX(i)%1 + .5) > 1e-6) continue;
    const corners = xyz(position,i).map((_,k) =>
      [1,2,3,4].reduce((a,j) => a + xyz(position,i-j)[k]*.25,0));
    assert(Math.hypot(...xyz(position,i).map((v,k) => v-corners[k])) > .001);
    arches++;
  }
  assert(arches > 0, 'leaf midribs lift away from their margins');
  for (const t of [tree,winter,ordinary,bare]) { t.wood.dispose(); t.leaves.dispose(); }
}
console.log('PASS six calendars, weather, flowers, blades, root collars, winter twigs and 60 shore identities');

// The same four impulses drive nearby grass, crops and their shadows.
{
  const {createPlantPassage}=await import('../renderers/web/js/plant-passage.js');
  const terms=new Float32Array(16), step=createPlantPassage(terms);
  const walker={e:23,n:-89}, pedestrian={position:{e:23,n:-88},root:{parent:{}}};
  const cart={id:'coach',e:25,n:-87,s:0,c:1,z0:-2,z1:3,x0:-1,x1:1,moving:true,v:2};
  const advance=(dt=.1,reduce=false)=>step(dt,walker,[pedestrian],[cart],reduce);
  advance();
  assert([3,7,11,15].every(i=>terms[i]===0),'no impulse on arrival');
  walker.e+=.15; pedestrian.position.n-=.10; cart.n-=.2;
  advance();
  assert([3,7,11,15].every(i=>terms[i]>0),'walker, pedestrian, wheels and team brush plants');
  assert(terms[13]>terms[9] && terms[5]>0,'north is negative scene z');
  const moving=terms.slice();
  advance(0);
  assert.deepEqual(terms,moving,'a paused scene stays still');
  pedestrian.indoors=true; cart.moving=false;
  for (let i=0;i<15;i++) advance();
  assert([3,7,11,15].every(i=>terms[i]<.001),'grass recovers after passage');
  walker.e+=50; advance();
  assert.equal(terms[3],0,'teleport never tramples a path');
  advance(.1,true);
  assert(terms.every(v=>v===0),'reduced motion');
}
{
  const u=seasonUniforms;
  applySeasonLook('summer','1871-07-01');
  assert.equal(u.uChiPlantDay.value,182);
  const hot={tempF:96,windMps:3,wet:0};
  plantWeather(hot,'14:00');
  assert.equal(u.uChiWilt.value,1);
  plantWeather({...hot,wet:1},'14:00');
  assert.equal(u.uChiWilt.value,0);
  plantWeather(hot,'00:00');
  assert.equal(u.uChiWilt.value,0);
  applySeasonLook('winter','1835-01-15');
  plantWeather({tempF:27,windMps:3,wet:.8},'06:00');
  const cold=u.uChiBranchSnow.value;
  assert(u.uChiGlaze.value>.7);
  plantWeather({tempF:46,windMps:3},'14:00');
  assert(u.uChiBranchSnow.value<cold && !u.uChiGlaze.value);
  plantWeather({tempF:27,windMps:3,wet:.8},'06:00');
  assert.equal(u.uChiBranchSnow.value,cold,'reversing the date restores the branch snow');
  applySeasonLook('spring');
  assert.equal(u.uChiPlantDay.value,105);
  assert.equal(u.uChiGlaze.value,0);
}
console.log('PASS passage, heat stress and reversible thaw');

// A heavier tree of the same habit develops its open side more strongly.
// Changing level or dropping foliage must never apply the growth twice.
{
  const spec = { speciesId:'populus_deltoides', form:'gallery', h:[25,25], dbh:[.78,.78],
    crownW:[13,13], lean:0 };
  const seed = 3291414532;
  const young = buildTreeTemplate({...spec,dbh:[.17,.17]},seed,'far');
  const mature = buildTreeTemplate(spec,seed,'near',{fullSprays:true,rootLimit:1.25,leafCover:0});
  const {skeleton} = mature;
  const before = [...skeleton.off];
  const plain = buildTreeTemplate(spec,seed,'near',{skeleton,leafCover:0,fullSprays:true});
  const summer = buildTreeTemplate(spec,seed,'far');
  assert(Math.hypot(...before)>Math.hypot(...young.skeleton.off));
  assert.deepEqual(skeleton.off,before);
  assert.deepEqual(summer.skeleton.off,before);
  assert.deepEqual(summer.skeleton.branches[1].pts,skeleton.branches[1].pts);
  const extra = (mature.wood.index.count-plain.wood.index.count)/3;
  assert.equal(extra,95,'70 root and 25 branch socket faces in close winter view');
  const petalCount = tree => {
    const uv = tree.wood.attributes.uv;
    let count = 0;
    for(let i=0;i<uv.count;i++) if(uv.getX(i)===.375+1/2048 && uv.getY(i)===.25) count++;
    return count;
  };
  const bush = {speciesId:'rosa_spp',form:'edge_shrub',h:[1.2,1.2],crownW:[1.1,1.1]};
  const rose = buildTreeTemplate({...bush,bloom:{shape:'cup',rgb:[214,110,142],
    size_m:[.04,.07],height_frac:.5}},3866,'near');
  assert(petalCount(rose)>0 && petalCount(rose)<rose.wood.attributes.uv.count);
  for (const t of [young,mature,plain,summer,rose]) {
    if (t!==rose) assert.equal(petalCount(t),0);
    t.wood.dispose(); t.leaves.dispose();
  }
}

// The parkway elm keeps one continuous bark surface up the leading arm
// of its fork. Read the actual mesh in both seasons. Each side of the
// last trunk ring belongs to one face below and one above it.
for (const woodK of [.7, 1]) {
  const spec = { speciesId:'ulmus_americana', arch:'ulmus_americana_vase', form:'gallery',
    h:[20,20], dbh:[.53,.53], lean:.05, woodK, barkRun:woodK===1 ? 1.5 : 3.5 };
  const seed = 337;
  const summer = buildTreeTemplate(spec,seed,'near');
  const winter = buildTreeTemplate(spec,seed,'near',{skeleton:summer.skeleton,leafCover:0});
  const trunk = summer.skeleton.branches[0];
  const segments = trunk.pts.length-1;
  const lastRing = 22*segments-11;
  for (const tree of [summer,winter]) {
    const {position,uv} = tree.wood.attributes;
    const xyz = i => [position.getX(i),position.getY(i),position.getZ(i)];
    const index = tree.wood.index.array;
    const uses = Array(10).fill(0);
    for (let i=0; i<segments; i++) {
      const v = uv.getY(i*22), next = uv.getY(i*22+11);
      assert(Math.abs(v-next)>.06, 'a trunk segment must not stretch a sliver of bark');
      if (i) assert.equal(v,uv.getY(i*22-11),'continuous bark between segments');
    }
    for (let i=0; i<=10; i++) {
      const a = lastRing+i, b = a+11;
      assert.deepEqual(xyz(a),xyz(b),'coincident fork rings');
      assert.equal(uv.getY(a),uv.getY(b));
      assert.deepEqual(xyz(a),Array.from(summer.wood.attributes.position.array.slice(3*a,3*a+3)));
    }
    for (let i=0; i<segments*60+17*3; i+=3) {
      for (let j=0; j<3; j++) {
        const a=index[i+j], b=index[i+(j+1)%3];
        for (const start of [lastRing,lastRing+11]) {
          if (Math.abs(a-b)!==1) continue;
          const side=Math.min(a,b)-start;
          if (side>=0 && side<10) uses[side]++;
        }
      }
    }
    assert(uses.every(n=>n===2),'the fork has a closed shoulder');
  }
  for (const tree of [summer,winter]) { tree.wood.dispose(); tree.leaves.dispose(); }
}
console.log('PASS continuous elm forks and bark in leaf and in winter');
