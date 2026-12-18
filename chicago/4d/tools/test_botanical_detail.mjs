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

// Summer supports stay on the same sockets as the crown thins.
for (const speciesId of ['populus_deltoides','quercus_alba','acer_saccharinum']) {
  const spec={speciesId,form:'gallery',h:[16,16]};
  const tree=buildTreeTemplate(spec,713,'mid');
  const {skeleton}=tree;
  const sparse=buildTreeTemplate(spec,713,'mid',{skeleton,leafCover:.42});
  assert.deepEqual(sparse.wood.attributes.position.array,tree.wood.attributes.position.array);
  const {uv,position,aFlex}=tree.leaves.attributes;
  const wood=tree.wood.attributes;
  const sockets=new Map();
  const key=(x,y,z)=>[x,y,z].map(n=>n.toFixed(4)).join('/');
  for(let i=0;i<wood.position.count;i++) {
    const p=wood.position;
    sockets.set(key(p.getX(i),p.getY(i),p.getZ(i)),wood.aFlex.getX(i));
  }
  const masks=new Set();
  let joined=0, dense=0;
  for(let i=0;i<position.count;i+=4) {
    const u=uv.getX(i)*4;
    masks.add(Math.floor(u)%2);
    // A single shoot starts at the twig. Dense tiles enclose it.
    if (Math.floor(u)%2) {
      // Recover the socket inside a dense mask from its two actual
      // triangles. Interpolate wind on the same face as position.
      const tile=4*Math.floor((1-uv.getY(i))*6)+Math.floor(u)%4;
      const pad=t=>6/512+t*(1-12/512);
      const x=(Math.floor(u)+pad(tile===9 ? .41 : .5)-u)/(4*uv.getX(i+1)-u);
      const v=uv.getY(i)*6;
      const y=(Math.floor(v)+pad(.38)-v)/(6*uv.getY(i+2)-v);
      const weights=[1-Math.max(x,y),Math.max(0,x-y),Math.min(x,y),Math.max(0,y-x)];
      assert(weights.every(k=>k>=0));
      const at=(attr,k)=>weights.reduce((n,w,j)=>n+w*attr[k](i+j),0);
      const pt=['getX','getY','getZ'].map(k=>at(position,k));
      const flex=sockets.get(key(...pt));
      if (flex!==undefined) {
        assert(Math.abs(flex-at(aFlex,'getX'))<1e-5);
        dense++;
      }
      continue;
    }
    const f=(Math.floor(u)+.5-u)/(uv.getX(i+1)*4-u);
    const pt=['getX','getY','getZ'].map(k=>position[k](i)*(1-f)+position[k](i+1)*f);
    const flex=sockets.get(key(...pt));
    if (flex===undefined) continue;
    assert(Math.abs(flex-aFlex.getX(i))<1e-5);
    joined++;
  }
  assert.equal(masks.size,2,speciesId+' keeps both open and dense shoots');
  assert(joined>5,speciesId+' leaf bases ride the supporting twigs');
  assert(dense>5,speciesId+' dense clusters enclose their moving twigs');
  for (const t of [tree,sparse]) { t.wood.dispose(); t.leaves.dispose(); }
}

// T-4391. Where a twig continues inside an elm spray, it must reach
// the painted midrib and have the motion of that point in the face.
{
  const {Vector3}=await import('three');
  const spec={speciesId:'ulmus_americana_vase',form:'gallery',h:[20,20],
    dbh:[.45,.7],lean:.05,spreadK:.85};
  for (const coarse of [false,true]) {
    const tree=buildTreeTemplate(spec,713,'mid',{coarse});
    const {position:p,aFlex,uv}=tree.leaves.attributes, wood=tree.wood.attributes;
    const read=(a,i)=>new Vector3().fromBufferAttribute(a,i);
    const key=v=>v.toArray().map(n=>n.toFixed(4)).join('/');
    const vertices=new Map();
    for (let i=0;i<wood.position.count;i++)
      vertices.set(key(read(wood.position,i)),wood.aFlex.getX(i));
    const buds=new Map(tree.skeleton.clumps.map(c=>[key(new Vector3(...c.at)),c]));
    let upright=0, hanging=0;
    for (let i=0;i<p.count;i+=4) {
      const u=uv.getX(i)*4;
      const f=(Math.floor(u)+.5-u)/(4*uv.getX(i+1)-u);
      const root=read(p,i).lerp(read(p,i+1),f);
      const c=buds.get(key(root));
      if (!c || !vertices.has(key(root))) continue;
      const tip=root.addScaledVector(read(p,i+2).sub(read(p,i)),.39);
      const flex=vertices.get(key(tip));
      if (flex===undefined) continue;
      assert(Math.abs(flex-(aFlex.getX(i)*.61+aFlex.getX(i+2)*.39))<1e-5);
      if (c.shell) upright++;
      if (c.hang) hanging++;
    }
    assert(upright && hanging,'visible tips anchor the dome and hanging sprays');
    assert((tree.wood.index.count+tree.leaves.index.count)/3<=2596);
    tree.leaves.dispose(); tree.wood.dispose();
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

// Rebuild the preceding weather independently of visit order. A dry
// fortnight before the fire must not borrow rain from a future date.
{
  const { recentGrowth } = await import('../renderers/web/js/tree-phenology.js');
  const dry = recentGrowth('1871-10-08');
  assert.equal(dry.soil,0);
  assert(recentGrowth('1871-10-11').soil > .3);
  assert.equal(recentGrowth(null),null);
  const hot = { tempF:89, windMps:3, wet:0 };
  function visit(date) {
    applySeasonLook(seasonForDate(date),date);
    plantWeather(hot,'14:00',date);
    const g = recentGrowth(date);
    assert(g.soil>=0 && g.soil<=1 && g.snow>=0 && g.snow<=1);
    assert(g.frost>=0 && g.frost<=1 && Math.abs(g.heat)<=1);
    return [g,seasonUniforms.uChiWilt.value,seasonUniforms.uChiBranchSnow.value];
  }
  const july=visit('1904-07-15');
  const stress=visit('1871-09-30');
  assert(stress[1]>july[1]);
  for(const year of [1812,1835,1871,1893,1904,1933])
    for(const m of ['01','04','07','10']) visit(year+'-'+m+'-15');
  assert.deepEqual(visit('1904-07-15'),july);
  assert.deepEqual(recentGrowth('1871-10-08'),dry);
}
{
  const { orientCrowns } = await import('../renderers/web/js/crown-exposure.js');
  const stem = {x:0,z:0,h:10,pick:.5,kind:{spec:{}}};
  const flank = x => ({...stem,x,fixedYaw:true});
  orientCrowns([stem,flank(-3),flank(3)]);
  assert(Math.sin(stem.exposure.angle)>.9,'opposing obstructions leave a southern gap');
  orientCrowns([stem],[],(e,n)=>n>3.5);
  assert(Math.sin(stem.exposure.angle)<-.9,'open water to the north');
  orientCrowns([stem]);
  assert.equal(stem.exposure,null,'no stale bias when obstacles are removed');
}
console.log('PASS reversible fortnight, dry spell, canopy competition and water edges');

// Follow secondary forks after bending the crown toward open sky.
// Compare the summer leaf attachments with the same canes in winter.
{
  const {YARD_PLANTS}=await import('../renderers/web/js/front-yards.js');
  const {Vector3}=await import('three');
  const at = p => new Vector3().fromArray(p);
  function gap(p,parents) {
    const v = at(p);
    let best = Infinity;
    for (const {pts} of parents) for (let i=1;i<pts.length;i++) {
      const a=at(pts[i-1]), span=at(pts[i]).sub(a);
      const t=Math.max(0,Math.min(1,v.clone().sub(a).dot(span)/span.lengthSq()));
      best=Math.min(best,v.distanceTo(a.addScaledVector(span,t)));
    }
    return best;
  }
  const retire = t => { t.wood.dispose(); t.leaves.dispose(); };
  for (const key of ['rose','hydrangea','spiraea']) {
    const spec = {...YARD_PLANTS[key], bloom:null};
    const opts = {leafCover:0,fullSprays:true,rootLimit:.39};
    for (let seed=0;seed<8;seed++) {
      const bare=buildTreeTemplate(spec,seed,'near',opts);
      const {branches}=bare.skeleton, main=branches.filter(b=>b.order===0);
      assert(main.length>=6);
      assert(bare.wood.index.count/3<=114*main.length);
      for (const b of main) {
        assert.equal(b.pts[0][1],0);
        assert.equal(b.pts[1][1],.2);
        assert(gap(b.pts[4],[{pts:[b.pts[1],b.pts.at(-1)]}])>.01,'visible cane curvature');
      }
      for (const b of branches) {
        if (b.order) assert(gap(b.pts[0],main)<1e-8,'fork seated on its parent cane');
        assert.equal(b.rad.at(-1),0,'a tapered terminal bud');
      }
      const mid=buildTreeTemplate(spec,seed,'mid',{skeleton:bare.skeleton,leafCover:0});
      assert(mid.wood.index.count/3<=bare.clumps+6);
      for(const t of [bare,mid]) {
        assert(t.wood.attributes.position.array.every(Number.isFinite));
        assert(t.wood.index.array.every(v=>v<t.wood.attributes.position.count));
      }
      // In Full each leaf fan contains four boundary corners plus a lifted
      // midrib. Both opposite blades leave the same node on the curved shoot.
      if (key!=='spiraea' && seed===0) {
        const summer=buildTreeTemplate(spec,seed,'near',{...opts,leafCover:1});
        assert.deepEqual(summer.skeleton.branches,branches);
        const p=summer.leaves.attributes.position, w=summer.wood.attributes.position;
        const root=i=>new Vector3().fromBufferAttribute(p,i).lerp(new Vector3().fromBufferAttribute(p,i+1),.5);
        const center=i=>[0,1,2].reduce((v,j)=>v.add(new Vector3().fromBufferAttribute(w,i+j)),new Vector3()).divideScalar(3);
        const first=bare.wood.attributes.position.count;
        assert(p.count>0 && p.count%15===0);
        for(let i=0;i<p.count;i+=15) {
          const j=first+i/15*16;
          assert(root(i).distanceTo(root(i+5))<1e-6);
          assert(root(i).distanceTo(center(j+4))<1e-6,'paired leaves attached to shoot');
          assert(root(i+10).distanceTo(center(j+12))<1e-6,'tip leaf attached to shoot');
        }
        retire(summer);
      }
      retire(bare); retire(mid);
    }
  }
  for (const speciesId of ['quercus_macrocarpa','populus_deltoides','ulmus_americana_vase']) {
    const spec={speciesId,arch:speciesId,h:[18,18],dbh:[.45,.45],form:'gallery'};
    const t=buildTreeTemplate(spec,792,'near');
    const {branches}=t.skeleton;
    for (let i=0;i<branches.length;i++) if(branches[i].order>=2) {
      assert(gap(branches[i].pts[0],branches.slice(0,i))<1e-7, speciesId+' fork on light-bent parent');
    }
    retire(t);
  }
  console.log('PASS continuous shrub canes, winter budgets, paired leaf attachment and light-bent forks');
  for (let seed=0;seed<12;seed++) {
    const opts={fullSprays:true,rootLimit:.39,season:{name:'summer',date:'1904-07-15'}};
    const rose=buildTreeTemplate(YARD_PLANTS.rose,seed,'near',opts);
    const plain=buildTreeTemplate({...YARD_PLANTS.rose,bloom:null},seed,'near',opts);
    const {position:p,aFlex:f}=rose.wood.attributes;
    const first=plain.wood.attributes.position.count;
    const centre=i=>[0,1,2].reduce((v,j)=>v.add(new Vector3().fromBufferAttribute(p,i+j)),new Vector3()).divideScalar(3);
    assert(gap(centre(first).toArray(),rose.skeleton.branches)<1e-6);
    assert(centre(first+12).distanceTo(new Vector3().fromBufferAttribute(p,first+16))<1e-6);
    assert.equal(f.getX(first+12), f.getX(first+16));
    retire(rose); retire(plain);
  }
  console.log('PASS rose pedicels run from branch to calyx in July');
}

// A pair of planar fans can look dense head-on. Check the actual mesh
// edge-on as well, including the levels seen from across the street.
{
  const spec = { speciesId:'ulmus_americana', arch:'ulmus_americana_vase',
    h:[20,20], dbh:[.45,.7], form:'gallery', spreadK:.85, lean:.05 };
  const THREE = await import('three');
  const point = (p,i) => new THREE.Vector3().fromBufferAttribute(p,i);
  for (const seed of [0,1,2,337]) {
    const near = buildTreeTemplate(spec,seed,'near');
    const {skeleton} = near;
    const [trunk] = skeleton.branches;
    const shoulder = skeleton.branches.find(b=>b.socket?.parent===trunk);
    assert(shoulder && trunk.pts.at(-1)[1]-shoulder.pts[0][1]>.4);
    for (const b of skeleton.branches) {
      if (!b.socket) continue;
      const {parent,k,f} = b.socket;
      const at = new THREE.Vector3(...parent.pts[k]).lerp(new THREE.Vector3(...parent.pts[k+1]),f);
      assert(at.distanceTo(new THREE.Vector3(...b.pts[0]))<1e-6);
    }
    for(const [lod,coarse] of [['near',false],['mid',false],['mid',true],['far',false]]) {
      const tree = lod==='near' ? near : buildTreeTemplate(spec,seed,lod,{skeleton,coarse});
      const p = tree.leaves.attributes.position;
      const stride = 4; // each near fork now has two independently twisted sprays
      assert(p.count>0 && p.count%stride===0);
      let curved = 0;
      for(let i=0;i<p.count;i+=stride) {
        const axis = point(p,i+1).sub(point(p,i)).normalize();
        const end = point(p,i+stride-1).sub(point(p,i+stride-2)).normalize();
        const run = point(p,i+stride-2).sub(point(p,i)).normalize();
        if(Math.abs(axis.cross(end).dot(run))>.15) curved++;
      }
      assert(curved>.95*p.count/stride,lod+' shoots must have depth');
      tree.wood.dispose(); tree.leaves.dispose();
    }
    const bare = buildTreeTemplate(spec,seed,'mid',{skeleton,leafCover:0});
    const empty = bare.leaves.attributes.position;
    assert.equal(empty.count,3);
    assert(point(empty,0).equals(point(empty,1)) && point(empty,0).equals(point(empty,2)),
      'the empty leaf batch contains only its placeholder triangle');
    assert.equal(bare.skeleton.winter.branches[0].leader,trunk.leader);
    bare.wood.dispose(); bare.leaves.dispose();
  }
}
console.log('PASS staggered elm shoulders, attached limbs, twisted foliage and bare winter wood');

// T-4278. The summer fork must reach the crown at both reduced levels.
// A seasonal change can shed a group but must not move the remaining ones.
{
  const spec = {speciesId:'ulmus_americana',arch:'ulmus_americana_vase',form:'gallery',
    h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  const cards = (t) => {
    const p = t.leaves.attributes.position.array;
    assert(p.length && p.length%12===0);
    const keys = [];
    for (let i=0;i<p.length;i+=12) keys.push(p.slice(i,i+12).join(','));
    return keys;
  };
  // The combined wood and leaf counts of these four trees before T-4278.
  for (const [seed,far,distant] of [[0,92,34],[1,108,38],[3,136,42],[5,110,44]]) {
    for (const [lod,budget] of [['far',far],['distant',distant]]) {
      const summer = buildTreeTemplate(spec,seed,lod);
      const {skeleton} = summer;
      const order = skeleton.clumps.slice();
      const full = new Set(cards(summer));
      assert((summer.wood.index.count+summer.leaves.index.count)/3<=budget);
      for (const coarse of [false,true]) {
        const spring = buildTreeTemplate(spec,seed,lod,{coarse,skeleton,leafCover:.6});
        spring.wood.computeBoundingBox();
        assert(spring.wood.boundingBox.max.y>skeleton.H*.70,'the main fork must reach into the crown');
        const partial = cards(spring);
        if (!coarse) assert(partial.length<full.size && partial.every(k=>full.has(k)));
        spring.wood.dispose(); spring.leaves.dispose();
      }
      const winter = buildTreeTemplate(spec,seed,lod,{skeleton,leafCover:0});
      assert.equal(winter.leaves.attributes.position.count,3);
      const repeat = buildTreeTemplate(spec,seed,lod,{skeleton});
      assert(order.every((c,i)=>skeleton.clumps[i]===c));
      assert.deepEqual(cards(repeat),[...full]);
      for (const tree of [summer,winter,repeat]) {
        tree.wood.dispose(); tree.leaves.dispose();
      }
    }
  }
}
console.log('PASS distant elm forks, seasonal shoot positions and triangle budgets');
