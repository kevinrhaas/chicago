#!/usr/bin/env node
// Inspect the actual geometry and its wind weights after seasonal thinning.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const { Vector3 } = await import('three');
const { buildTreeTemplate } = await import('../renderers/web/js/tree-model.js');
const { YARD_PLANTS } = await import('../renderers/web/js/front-yards.js');
const read = (p,i) => new Vector3().fromBufferAttribute(p,i);
const centre = (p,i) => read(p,i).add(read(p,i+1)).add(read(p,i+2)).divideScalar(3);
const retire = t => { t.wood.dispose(); t.leaves.dispose(); };

for (const [speciesId,family] of [['ulmus_americana_vase',4],['populus_deltoides',5],
  ['quercus_alba',6],['salix_nigra',7],['acer_saccharinum',8]]) {
  const spec = {speciesId,arch:speciesId,form:'gallery',h:[18,18],dbh:[.56,.56]};
  const seed = 713;
  const tree = buildTreeTemplate(spec,seed,'near',{fullSprays:true});
  const {skeleton} = tree;
  const live = skeleton.clumps.filter(c=>!c.spent);
  const w = tree.wood.attributes, l = tree.leaves.attributes;
  // Two tapered tubes, four textured sprays and one arched scale leaf.
  assert.equal(tree.leaves.index.count/3,12*live.length);
  assert.equal(l.position.count,21*live.length);
  const first = w.position.count - 16*live.length;
  for (let n=0;n<live.length;n++) {
    const i = first + n*16, j = n*21;
    const from = centre(w.position,i), tip = read(w.position,i+4);
    const joint = centre(w.position,i+8), end = read(w.position,i+12);
    const f = joint.distanceTo(from)/tip.distanceTo(from);
    assert(f>.04 && f<.70 && joint.distanceTo(from.lerp(tip,f))<.00001,'lateral rooted in the first shoot');
    const motion = (1-f)*w.aFlex.getX(i)+f*w.aFlex.getX(i+4);
    assert(Math.abs(w.aFlex.getX(i+8)-motion)<.00001,'the fork cannot split in the wind');
    assert(Math.abs(l.aFlex.getX(j+16)-w.aFlex.getX(i+12))<.00001);
    assert(read(l.position,j+16).lerp(read(l.position,j+17),.5).distanceTo(end)<.00001);
    assert.equal(l.uv.getX(j+16),-2*family);
  }
  // The old mid sprays on non-elms were planar even in the full tier.
  for (const coarse of [false,true]) {
    const mid = buildTreeTemplate(spec,seed,'mid',{coarse,skeleton});
    const p = mid.leaves.attributes.position;
    let bent = 0;
    for (let i=0;i<p.count;i+=4) {
      const axis = read(p,i+1).sub(read(p,i)).normalize();
      const end = read(p,i+2).sub(read(p,i+3)).normalize();
      const rise = read(p,i+3).sub(read(p,i)).normalize();
      if (Math.abs(axis.cross(end).dot(rise))>.04) bent++;
    }
    assert(bent>.95*p.count/4, speciesId+' mid shoots must turn in depth');
    retire(mid);
  }
  const old = skeleton.branches.filter(b=>b.dieback);
  if (family===4) assert(old.length>0 && live.length<skeleton.clumps.length,'weathered shoots have bare ends');
  assert(old.every(b=>b.order===3),'dieback must be confined to terminal wood');
  const young = buildTreeTemplate({...spec,dbh:[.14,.14]},seed,'far');
  assert(!young.skeleton.clumps.some(c=>c.spent));
  const repeat = buildTreeTemplate(spec,seed,'near',{fullSprays:true,skeleton});
  assert.deepEqual(repeat.leaves.attributes.position.array,l.position.array);
  console.log(speciesId,live.length,'forks,',old.length,'weathered twigs');
  retire(young); retire(repeat); retire(tree);
}
const season = {name:'summer',date:'1904-07-15'};
for (const lod of ['near','mid']) {
  const rose = buildTreeTemplate(YARD_PLANTS.rose,1,lod,{season});
  assert(rose.flowerTips.length && rose.flowerTips.length<=6);
  assert(rose.flowerTips.every(p=>p.length===3 && p.every(Number.isFinite)));
  const bare = buildTreeTemplate(YARD_PLANTS.rose,1,lod,{season,leafCover:0});
  assert.deepEqual(bare.flowerTips,[]);
  const hips = buildTreeTemplate({...YARD_PLANTS.rose,
    bloom:{...YARD_PLANTS.rose.bloom,size_m:[.018,.026]}},1,lod,{season});
  assert.deepEqual(hips.flowerTips,[]);
  retire(rose); retire(bare); retire(hips);
}
console.log('PASS broadleaf forks, wind continuity, terminal blades, reduced trees and blossom anchors');

// T-4341. Repeated near-level laterals form shelves even if their leaf
// masks twist. Measure height along the actual wood before meshing it.
{
  const spec = {speciesId:'ulmus_americana',arch:'ulmus_americana_vase',form:'gallery',
    h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  let flat=0, rising=0, falling=0, total=0;
  for (let seed=0;seed<10;seed++) {
    const tree = buildTreeTemplate(spec,seed,'mid');
    const {skeleton} = tree;
    const bare = buildTreeTemplate(spec,seed,'mid',{leafCover:0,skeleton});
    for (const b of skeleton.branches) {
      if (b.order!==2) continue;
      const {parent,k,f}=b.socket;
      const seat=new Vector3(...parent.pts[k]).lerp(new Vector3(...parent.pts[k+1]),f);
      assert(seat.distanceTo(new Vector3(...b.pts[0]))<1e-6,'the lateral stays on its parent');
      const dy=b.pts.at(-1)[1]-seat.y;
      total++;
      if (Math.abs(dy)<.2) flat++;
      if (dy>.4) rising++;
      if (dy<-.4) falling++;
      assert(b.pts.every(p=>p.every(Number.isFinite) && p[1]<=skeleton.H));
    }
    const wood=skeleton.branches.filter(b=>b.order<2);
    assert(wood.every(b=>skeleton.winter.branches.includes(b)),'the winter scaffold retains its elevations');
    const fringe = skeleton.winter.fringe.flat();
    const buds = fringe.filter(b=>b.sideBud);
    const seats = new Set(fringe.map(b=>b.pts[1]));
    assert(buds.length>fringe.length*.18 && buds.every(b=>seats.has(b.pts[0])),
      'fine side twigs grow from nodes partway along the parent');
    retire(tree); retire(bare);
  }
  assert(total>500 && flat<total*.15 && rising>total*.3 && falling>total*.1,
    JSON.stringify({total,flat,rising,falling}));
  console.log('PASS attached, staggered elm branches', {total,flat,rising,falling});
}

// T-4381. Track the root of each textured spray at both levels.
// Its U midpoint lies on the twig even when the tile crop is asymmetric.
{
  const elm = {speciesId:'ulmus_americana',arch:'ulmus_americana_vase',form:'gallery',
    h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  const vein = ({position:p,uv},i) => {
    const u = uv.getX(i), mid = (Math.floor(u*4)+.5)/4;
    return read(p,i).lerp(read(p,i+1),(mid-u)/(uv.getX(i+1)-u));
  };
  for (const seed of [0,713]) {
    const near = buildTreeTemplate(elm,seed,'near');
    const {skeleton} = near;
    const live = skeleton.clumps.filter(c=>!c.spent);
    const a = near.leaves.attributes, p = a.position, flex = a.aFlex;
    assert.equal(p.count,live.length*8);
    assert.equal(near.leaves.index.count,live.length*12,'two shoots in four triangles');
    let split=0, staggered=0;
    const primary = [];
    for (let i=0;i<p.count;i+=8) {
      const base = vein(a,i), tip = vein(a,i+2);
      assert(base.distanceTo(new Vector3(...live[i/8].at))<1e-5);
      const joint = vein(a,i+4), end = vein(a,i+6);
      const edge = read(p,i+2).sub(read(p,i));
      const f = joint.clone().sub(base).dot(edge)/edge.lengthSq();
      assert(f>.20 && f<.42 && base.clone().addScaledVector(edge,f).distanceTo(joint)<1e-5,
        'the fork leaves the twisted face on its centre vein');
      const motion = flex.getX(i)*(1-f)+flex.getX(i+2)*f;
      assert(Math.abs(flex.getX(i+4)-motion)<1e-5,'secondary shoot inherits its joint motion');
      if (Math.abs(tip.y-end.y)>.1*tip.distanceTo(base)) staggered++;
      const dir = tip.sub(base).normalize();
      if (dir.dot(end.sub(joint).normalize())<.91) split++;
      primary.push({base,dir});
    }
    assert(split>.94*live.length && staggered>.74*live.length,'forks diverge in space and height');
    const mid = buildTreeTemplate(elm,seed,'mid',{skeleton});
    const b = mid.leaves.attributes;
    const summerWood = mid.wood.attributes;
    // Even the slender secondary arms carry visible buds. Their ends used
    // to vanish above the 1871 street while the blue-sky gaps stayed open.
    let connected=0;
    for (const arm of skeleton.branches) {
      if (arm.order!==2 || arm.rad[0]>=.045 || !(arm.socket?.parent.rad[0]>=.045)) continue;
      const tip = new Vector3(...arm.pts.at(-1));
      let distance=Infinity;
      for (let j=0;j<summerWood.position.count;j++) {
        distance=Math.min(distance,read(summerWood.position,j).distanceTo(tip));
      }
      assert(distance<.022,'the mid crown keeps the tip of a thin arm');
      connected++;
    }
    assert(connected>0);
    let k=0;
    for (let i=0;i<b.position.count;i+=4) {
      const base=vein(b,i);
      while (k<primary.length && base.distanceTo(primary[k].base)>1e-5) k++;
      assert(k<primary.length,'mid shoot grows on the same bud');
      if (live[k].shell) {
        let dist=Infinity, nearest=-1;
        for (let j=0;j<summerWood.position.count;j++) {
          const d=read(summerWood.position,j).distanceTo(base);
          if (d<dist) {dist=d; nearest=j;}
        }
        if (dist<.021) assert(Math.abs(summerWood.aFlex.getX(nearest)-b.aFlex.getX(i))<.002,
          'a supported dome bud must move with its twig');
      }
      assert(vein(b,i+2).sub(base).normalize().dot(primary[k++].dir)>.9999,
        'mid retains the direction of each surviving primary shoot');
    }
    // Read the mid triangle mesh back, including its decimated secondaries.
    // The first ring of each sprout must be centred on the actual chord.
    const bare=buildTreeTemplate(elm,seed,'mid',{skeleton,leafCover:0});
    const wood=bare.wood.attributes.position;
    const segments=new Map();
    let offset=0;
    for (const b of skeleton.winter.branches) {
      if (b.fringe) continue;
      segments.set(b,offset);
      offset+=Math.ceil((b.pts.length-1)/2)*2*([6,4,3][b.order]+1);
    }
    const roots=[];
    let tapered=0;
    for (let j=offset;j<wood.count;j+=8) {
      roots.push(centre(wood,j));
      if (read(wood,j+4).equals(read(wood,j+5))) tapered++;
    }
    assert(tapered>roots.length*.3,'winter shoots taper even on incomplete levels');
    for (const [shoot] of skeleton.winter.fringe) {
      if (!shoot.socket) continue;
      const {parent,k,f}=shoot.socket;
      const step=Math.floor(k/2);
      const j=segments.get(parent)+step*8;
      const t=(k+f-step*2)/Math.min(2,parent.pts.length-1-step*2);
      const at=centre(wood,j).lerp(centre(wood,j+4),t);
      assert(roots.some(p=>p.distanceTo(at)<1e-5),'bare bud seated on reduced wood');
    }
    retire(bare); retire(mid); retire(near);
  }
  console.log('PASS rooted and staggered summer sprays, site continuity and winter taper');
}

// T-4345. On a walk around the tree at least one side of each reduced
// leaf group should stay in view. Read the indexed faces, including the
// winding that the shaders use, rather than the smoothed lighting normals.
const bearings = Array.from({length:36}, (_,i) =>
  new Vector3(Math.cos(i*Math.PI/18), 0, Math.sin(i*Math.PI/18)));
for (const speciesId of ['ulmus_americana_vase','ulmus_americana','populus_deltoides',
  'quercus_alba','salix_nigra','acer_saccharinum']) {
  const spec = {speciesId,arch:speciesId,form:'gallery',h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  for (const seed of [0,1,3,5]) {
    for (const lod of ['far','distant']) {
      const tree = buildTreeTemplate(spec,seed,lod);
      const {position,uv} = tree.leaves.attributes;
      const indices = tree.leaves.index.array;
      assert(indices.length>0 && indices.length%6===0);
      assert.equal(position.count,4*indices.length/6,'both halves share the wind-bent ridge');
      const face = j => {
        const a = read(position,indices[j]);
        return read(position,indices[j+1]).sub(a).cross(read(position,indices[j+2]).sub(a)).normalize();
      };
      for (let j=0; j<indices.length; j+=6) {
        const a = face(j), b = face(j+3);
        for (const eye of bearings) {
          assert(Math.max(Math.abs(a.dot(eye)),Math.abs(b.dot(eye)))>.3,
            speciesId+' '+lod+' loses both sides to an edge-on view');
        }
      }
      let varied=0;
      for (let k=0;k<uv.count;k+=4) {
        if (Math.abs(uv.getY(k)-uv.getY(k+3))>.0001) varied++;
      }
      assert(varied>.8*uv.count/4,'paired masks vary across each ridge');
      for (let k=0;k<uv.count;k++) assert(uv.getX(k)>2 && uv.getX(k)<3,'paired atlas coordinates');
      // T-4387. Leaf fall can uncover a bough, but the surviving
      // leaves must retain their summer position and painted mask.
      const shoots = ({position,uv}) => {
        const keys = [];
        for (let k=0;k<position.count;k+=4) {
          keys.push([...position.array.slice(3*k,3*k+12), ...uv.array.slice(2*k,2*k+8)].join(','));
        }
        return keys;
      };
      const full = new Set(shoots(tree.leaves.attributes));
      const autumn = buildTreeTemplate(spec,seed,lod,{skeleton:tree.skeleton,leafCover:.34,
        season:{name:'fall',date:'1904-10-27'}});
      const left = shoots(autumn.leaves.attributes);
      assert(left.length>0 && left.length<full.size && left.every(key=>full.has(key)),
        speciesId+' '+lod+' moves its leaves when shedding');
      const cost = t=>t.wood.index.count+t.leaves.index.count;
      assert(cost(autumn)<=cost(tree),'supporting wood fits the summer triangle budget');
      retire(autumn);
      retire(tree);
    }
  }
}
console.log('PASS paired distant broadleaf sprays across 36 bearings');

// Project the outer edges as an observer circles summer and thinning
// autumn elms. The same 20 m trees are measured at each detail level.
for (const leafCover of [1,.34]) {
  const spec = {speciesId:'ulmus_americana_vase',arch:'ulmus_americana_vase',form:'gallery',
    h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  let far=0, distant=0;
  const count=10, views=16;
  for(let seed=0;seed<count;seed++) {
    const mid = buildTreeTemplate(spec,seed,'mid',{leafCover});
    const trees = [mid,...['far','distant'].map(lod=>buildTreeTemplate(spec,seed,lod,{leafCover,skeleton:mid.skeleton}))];
    for(let m=0;m<views;m++) {
      const x=Math.cos(m*2*Math.PI/views), z=Math.sin(m*2*Math.PI/views);
      const edges = trees.map(t=>{
        const p=t.leaves.attributes.position;
        let edge=-Infinity;
        for(let i=0;i<p.count;i++) edge=Math.max(edge,p.getX(i)*x+p.getZ(i)*z);
        return edge;
      });
      far+=Math.abs(edges[0]-edges[1]);
      distant+=Math.abs(edges[0]-edges[2]);
    }
    trees.forEach(retire);
  }
  far/=count*views;
  distant/=count*views;
  assert(far<.95 && distant<(leafCover===1 ? 1.1 : 1.8),JSON.stringify({far,distant,leafCover}));
  console.log('PASS projected elm edge, mean shift from mid (m)',{leafCover,far,distant});
}

// On this oak the farthest level retained only a leaning trunk. After
// shedding, read each exposed support back from the tapered triangles.
// Its root must be on the actual drawn trunk and its tip on a live ridge.
{
  const spec = {speciesId:'quercus_alba',arch:'quercus_alba',form:'gallery',
    h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  const summer = buildTreeTemplate(spec,713,'distant');
  const fall = buildTreeTemplate(spec,713,'distant',{skeleton:summer.skeleton,leafCover:.34});
  const old = summer.wood.attributes.position, wood = fall.wood.attributes.position;
  const p = fall.leaves.attributes.position;
  assert(wood.count>old.count,'leaf fall reveals the support of the isolated oak shoots');
  for (let i=old.count;i<wood.count;i+=8) {
    const base = centre(wood,i), tip = read(wood,i+4);
    let foot = Infinity, reach = Infinity;
    for (let k=0;k<old.count;k+=8) {
      const a = centre(old,k), d = centre(old,k+4).sub(a);
      const t = Math.max(0,Math.min(1,base.clone().sub(a).dot(d)/d.lengthSq()));
      foot = Math.min(foot,base.distanceTo(a.addScaledVector(d,t)));
    }
    for (let k=0;k<p.count;k+=4) {
      const join = read(p,k+1).lerp(read(p,k+2),.5);
      reach = Math.min(reach,tip.distanceTo(join));
    }
    assert(foot<1e-5 && reach<1e-5,'support joins the trunk to a surviving leaf cluster');
  }
  retire(summer);
  retire(fall);
}
console.log('PASS attached distant oak supports after autumn leaf fall');

// The hanging spray at the lower right of this elm used to hang in air.
// Look for a real wood tip inside its low side, well away from the ridge.
{
  const spec = {speciesId:'ulmus_americana_vase',arch:'ulmus_americana_vase',
    form:'gallery',h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  const tree = buildTreeTemplate(spec,713,'far');
  const w = tree.wood.attributes.position, p = tree.leaves.attributes.position;
  let lowest = Infinity, ridge, wing;
  for (let k=0;k<p.count;k+=4) {
    for (const i of [k,k+3]) {
      if (p.getX(i)<4 || p.getY(i)>=lowest) continue;
      lowest = p.getY(i);
      ridge = read(p,k+1).lerp(read(p,k+2),.5);
      wing = read(p,i);
    }
  }
  assert(ridge && wing);
  const axis = wing.sub(ridge);
  let supported = false;
  for (let i=0;i<w.count;i++) {
    const d = read(w,i).sub(ridge);
    const f = d.dot(axis)/axis.lengthSq();
    if (f>.2 && f<.5 && d.addScaledVector(axis,-f).length()<1e-5) supported = true;
  }
  assert(supported,'a fine elm fork meets the pendant shoot');
  assert((tree.wood.index.count+tree.leaves.index.count)/3<=129);
  retire(tree);
}
console.log('PASS pendant elm shoot seated within the far triangle budget');

// T-4391. Estimate the painted crown, excluding the clear corners
// around each distant tuft. From 36 directions a tree crossing the
// mid to far boundary should keep most of its lateral spread.
for (const speciesId of ['quercus_alba','salix_nigra','populus_deltoides','acer_saccharinum']) {
  const spec = {speciesId,arch:speciesId,form:'gallery',h:[20,20],dbh:[.45,.7],lean:.05,spreadK:.85};
  const edge = (t,coarse) => {
    const p = t.leaves.attributes.position, points=[];
    for (let i=0;i<p.count;i+=4) {
      const ridge = read(p,i+1).lerp(read(p,i+2),.5);
      for (let k=i;k<i+4;k++) points.push(read(p,k).lerp(ridge,coarse ? .38 : 0));
    }
    return bearings.map(eye=>points.reduce((max,v)=>Math.max(max,v.dot(eye)),-Infinity));
  };
  const seeds = [0,1,3,5,713];
  const drift = {far:0,distant:0};
  for (const seed of seeds) {
    const mid = buildTreeTemplate(spec,seed,'mid');
    const reference = edge(mid,false);
    for (const lod of ['far','distant']) {
      const t = buildTreeTemplate(spec,seed,lod,{skeleton:mid.skeleton});
      // Include clear corners. The river census measures the entire
      // mesh, even where the texture has faded to transparent.
      const p=t.leaves.attributes.position, {off,R}=mid.skeleton;
      for (let i=0;i<p.count;i+=4) {
        for (const j of [i,i+3]) {
          const reach=Math.hypot(p.getX(j)-off[0],p.getZ(j)-off[2]);
          assert(reach<1.45*R,speciesId+' '+lod+' extends beyond the crown');
        }
      }
      // The oak formerly stopped at one stem, the willow at four.
      // Each stem used three eight-vertex spans and every end ring
      // is now spent on a visible fork within the old triangle cap.
      if (seed===713 && lod==='distant' && ['quercus_alba','salix_nigra'].includes(speciesId)) {
        const oak = speciesId==='quercus_alba';
        assert(t.wood.attributes.position.count>24*(oak ? 1 : 4),'summer crown needs supporting wood');
        assert((t.wood.index.count+t.leaves.index.count)/3<=(oak ? 42 : 98));
      }
      edge(t,true).forEach((d,i)=>drift[lod]+=Math.abs(d-reference[i]));
      retire(t);
    }
    retire(mid);
  }
  for (const [lod,total] of Object.entries(drift)) {
    const metres=total/(bearings.length*seeds.length);
    assert(metres<1.5,speciesId+' '+lod+' mean crown shift '+metres+' m');
  }
}
console.log('PASS distant broadleaf spread around the middle crown');
