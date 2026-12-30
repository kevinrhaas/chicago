// SPDX-License-Identifier: GPL-3.0-or-later
// T-4286. Short, local visits to living plantings. Directions, dates,
// colours and flight timings are reconstructions (L-plant-visits).
import * as THREE from 'three';
import { visitNearbyPlants, crownsEpoch } from './tree-instances.js';
import { treeDay } from './tree-phenology.js';
import { seasonUniforms as life } from './season.js';
import { uTownWind, uBranchVisit, gustAtScene } from './wind-gust.js';

const fract = x => x - Math.floor(x);
const smooth = THREE.MathUtils.smoothstep;
const TAU = 2*Math.PI;
const V = THREE.Vector3;
const sourceKey = p => fract(Math.sin(1.913*p.x+3.258*p.z)*796.13);

export function driftKind(spec, day, key) {
  if (day == null || spec.dead || spec.evergreen) return null;
  const id = spec.speciesId ?? spec.arch ?? '';
  // Small differences in ripening date belong to the parent.
  const d = day + 12*(key-.5);
  if (id === 'populus_deltoides' && d>=141 && d<182 && key<.55) return 'down';
  if ((id === 'acer_saccharinum' && d>=129 && d<160) ||
      (id === 'acer_saccharum' && d>=254 && d<291)) return 'key';
  if (d>=269 && d<310) return 'leaf';
  if (d>=103 && d<133 && /^(quercus|acer|ulmus)_/.test(id)) return 'pollen';
  return null;
}

// Inspect only the fair flower batches. Read the compact, local centre
// already used by the petal shader. Never retain a plant's vertex array.
const heads = new WeakMap();
function flowerCentres(g) {
  if (heads.has(g)) return heads.get(g);
  const {position, fairPlant, garden, gardenLeaf} = g.attributes;
  const uv = gardenLeaf ?? garden;
  const list = [];
  if (!position?.array || !fairPlant?.array || !uv?.array) return list;
  for (let i=0; i<position.count && list.length<6; i++) {
    const z=uv.getZ(i), w=uv.getW(i);
    if (fairPlant.getX(i)<2 || z<=0) continue;
    const point = new V().fromBufferAttribute(position,i);
    point.x -= ((z%1024)-512)/1024;
    point.y -= ((w%1024)-512)/1024;
    point.z -= (Math.floor(z/1024)-512)/1024;
    if (list.some(h=>h.point.distanceToSquared(point)<.0004)) continue;
    list.push({point,cohort:fract(Math.floor(w/1024)/256), advance:Math.floor(w/262144)-32,
      late:fairPlant.getX(i)<2.5});
  }
  heads.set(g,list);
  return list;
}

export function fairFlowers(mesh, eye, accept) {
  const matrix = new THREE.Matrix4(), origin = new V();
  const centres = flowerCentres(mesh.geometry);
  if (!centres.length) return;
  for (let i=0;i<mesh.count;i++) {
    mesh.getMatrixAt(i,matrix);
    origin.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
    if (origin.distanceToSquared(eye)>81) continue;
    const rank = fract(matrix.elements[12]*.581+matrix.elements[14]*.793);
    if (life.uChiBeds.value<.1+.76*rank || life.uChiBloom.value<rank*.82) continue;
    for (const h of centres) {
      const phase = life.uChiPlantDay.value+h.advance+(fract(h.cohort+rank)-.5)*59-(h.late?11:0);
      if (phase>=164 && phase<231) accept(h.point.clone().applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld));
    }
  }
}

// A single small, opaque draw. The wings rotate about the thorax. Hinge
// the outer feathers separately so they trail the stroke on takeoff.
// At most 72 drifting triangles, 38 for insects and 18 for a bird.
function flightMesh() {
  const g=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(new Float32Array(144*9),3).setUsage(THREE.DynamicDrawUsage);
  const tint=new THREE.BufferAttribute(new Float32Array(pos.array.length),3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',pos);
  g.setAttribute('color',tint);
  // The loader compiles this mesh before its first visitor. Give it the
  // same layout computeVertexNormals will fill when the wings start moving.
  g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(pos.array.length),3).setUsage(THREE.DynamicDrawUsage));
  const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.name='plant-visitors';
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.raycast=()=>{};
  const colour=new THREE.Color();
  let count=0;
  function triangle(a,b,c,hex) {
    colour.setHex(hex);
    for (const p of [a,b,c]) {
      pos.setXYZ(count,p.x,p.y,p.z);
      tint.setXYZ(count++,colour.r,colour.g,colour.b);
    }
  }
  function finish() {
    mesh.visible=count>0;
    g.setDrawRange(0,count);
    if (count) {
      pos.needsUpdate=tint.needsUpdate=true;
      g.computeVertexNormals();
    }
    count=0;
  }
  return {mesh,triangle,finish};
}

function visitor(tri, centre, heading, size, flap, kind) {
  const bird=kind==='bird', bee=kind==='bee';
  const ink=bird?0x383733:0x3a261b;
  const upper=bird?0x695e50:bee?0xe7bb38:0xffad38;
  const dx=Math.cos(heading), dz=Math.sin(heading);
  const p=(x,y,z)=>new V(centre.x+size*(dx*x-dz*z), centre.y+y*size,centre.z+size*(dz*x+dx*z));
  const nose=p(.57,.12,0), back=p(0,.21,0), belly=p(0,-.18,0), tail=p(-.58,-.03,0);
  const width=bee ? .22 : bird ? .18 : .063;
  for (const hand of [-1,1]) {
    const side=p(.04,0,width*hand), root=p(0,.12,width*.65*hand);
    tri(nose,side,back,ink);
    tri(nose,belly,side,bird?0xb05a31:ink);
    tri(side,tail,back,upper);
    tri(side,belly,tail,ink);
    if (bee) {
      tri(p(-.16,.01,.16*hand),p(-.16,.162,0),back,ink);
      tri(p(-.16,.01,.16*hand),back,side,ink);
    }
    if (bird) {
      tri(tail,p(-.9,-.11,.13*hand),side,ink);
      tri(nose,p(.47,.23,.07*hand),p(.76,.13,0),0xe1b25e);
    }
    const angle=bird ? .83*flap : bee ? .68*flap+.24 : .77+.70*flap;
    const reach=bird?1.12:bee ? .77 : 1.38;
    const wing=(x,r,a)=>p(x,.12+reach*r*Math.sin(a),hand*(width*.65+reach*r*Math.cos(a)));
    const elbow=wing(.12,.56,angle), joint=wing(-.32,.38,angle);
    const tip=wing(bird?-.17:bee?-.55:.58,1,angle-.17);
    const trailing=wing(bird?-.43:-.56,.81,angle-.21);
    const wingTint=bee?0xc7c0a5:upper;
    tri(root,elbow,joint,wingTint);
    tri(elbow,joint,tip,wingTint);
    tri(joint,tip,trailing,bird?ink:wingTint);
    if (!bird && !bee) {
      tri(tip,trailing,wing(.04,1.05,angle-.22),ink);
      tri(joint,root,wing(-.67,.59,angle),0xd47319);
      tri(root,p(.89,.43,.29*hand),nose,ink);
    }
  }
}

function drift(tri,at,spin,tilt,kind,r) {
  const down=kind==='down'||kind==='pollen', key=kind==='key';
  const point=(x,z,h)=>new V(at.x+r*(Math.cos(spin)*x-Math.sin(spin)*z*Math.cos(tilt)),
    at.y+r*(h+Math.sin(tilt)*z),at.z+r*(Math.sin(spin)*x+Math.cos(spin)*z*Math.cos(tilt)));
  const tip=point(1,0,.12), root=point(key?0:-1,0,0), middle=point(.04,0,.14);
  if (down) {
    const c=kind==='down'?0xfffae1:0xeac461;
    tri(root,point(.3,.6,.42),point(.12,-.66,-.33),c);
    tri(tip,point(-.3,-.28,.76),point(-.56,.1,-.72),c);
  } else if (key) {
    tri(root,tip,point(.81,.41,.01),0xb9ac60);
    tri(root,point(-.2,0,.18),point(-.17,.19,0),0x78612b);
  } else for(const side of [-1,1]) {
    const edge=point(-.22,side*.49,-.08);
    tri(root,middle,edge,0xb76423);
    tri(middle,edge,tip,0xd6912e);
  }
}

function visible(o) {
  while (o && o.visible) {
    if (o.isScene) return true;
    o=o.parent;
  }
  return false;
}

export function createPlantVisitors(scene,terrain,prairieAt=null) {
  const {mesh,triangle,finish}=flightMesh();
  scene.add(mesh);
  let clock=0, next=0, last='', day=null, flowers=[], sources=[], perch=null;
  let prairie=null;
  const beds=new Set();
  const origin=new V(Infinity,0,0);
  const kick=uBranchVisit.value;
  function survey(eye, date, forage, light) {
    day=treeDay(date);
    prairie=null;
    // The July habitat accounts describe a butterfly patrolling grassland
    // in 1835. Keep the path over one fixed patch of wet or mesic prairie.
    if (forage && prairieAt && date.startsWith('1835-07')) {
      const x=4*Math.round(eye.x/4), z=4*Math.round(eye.z/4);
      if ([[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([a,b])=>prairieAt(x+a,-z-b))) {
        const y=terrain.surfaceHeight(x,-z);
        if (Number.isFinite(y)) prairie=new V(x,y+1.06,z);
      }
    }
    flowers=[]; sources=[]; perch=null;
    const accept=p=>{
      if (p.distanceToSquared(eye)<36) flowers.push(p);
    };
    visitNearbyPlants(scene,(s,matrix,group)=>{
      const spec=s.kind.spec;
      if (spec.dead || spec.evergreen) return;
      const world=p=>new V(...p).applyMatrix4(matrix).applyMatrix4(group.matrixWorld);
      if (forage && (s.level==='near'||s.level==='close'||s.level==='mid')) {
        for (const tip of s.v.tips??[]) accept(world(tip));
      }
      if (s.h<3 || !s.v.twig) return;
      const key=sourceKey(s), point=world(s.v.twig);
      const d=(point.x-eye.x)**2+(point.z-eye.z)**2;
      if (d>16*16) return;
      const kind=driftKind(spec,day,key);
      if (kind) sources.push({point,key,kind,ground:s.y,d,group});
      if (!light && /^(1812|1835|1904)/.test(date) && day>=103 && day<=270 && s.h>4 && key<.34 && (!perch || d<perch.d))
        perch={point,key,d,group};
    });
    if (forage && /^(1893|1933)/.test(date)) {
      if (!beds.size) scene.traverse(m=>{
        if (m.isInstancedMesh && m.geometry.attributes.fairPlant &&
          (m.geometry.attributes.gardenLeaf || m.geometry.attributes.garden)) beds.add(m);
      });
      for (const bed of beds) if (visible(bed)) fairFlowers(bed,eye,accept);
    }
    sources.sort((a,b)=>a.d-b.d);
    sources.length=Math.min(sources.length,light?2:6);
    flowers.sort((a,b)=>a.distanceToSquared(eye)-b.distanceToSquared(eye));
    flowers.length=Math.min(2,flowers.length);
    origin.copy(eye);
  }
  function update(dt,eye,date,hour,weather,detail,hidden) {
    kick.w=0;
    const light=detail==='light';
    if (hidden || !date || !weather || life.uChiBare.value>.5 || life.uChiSnow.value>.5 || hour<6 || hour>19 || weather.precip!=='none' || weather.windMps>10) {
      mesh.visible=false;
      next=0;
      return;
    }
    clock+=dt;
    const forage=hour>=8 && hour<=18 && weather.tempF>=57 && weather.windMps<7 &&
      life.uChiBloom.value>.35 && life.uChiSpringView.value===0 && life.uChiLitter.value<.5;
    const stamp=date+detail+forage+crownsEpoch();
    if (last!==stamp || origin.distanceToSquared(eye)>9 || clock>=next) {
      if (last!==stamp) beds.clear();
      survey(eye,date,forage,light);
      last=stamp; next=clock+.8;
    }
    if (prairie && forage && !flowers.length) {
      const p=prairie.clone(), a=clock*1.18;
      p.x+=Math.cos(a); p.z+=.64*Math.sin(a*2);
      p.y+=.17*Math.sin(a*1.7)+.041*Math.sin(3.6*a);
      visitor(triangle,p,Math.atan2(1.28*Math.cos(2*a),-Math.sin(a)),.026,Math.sin(31*clock),'butterfly');
    }
    if (flowers.length && forage) {
      const a=flowers[0], b=flowers[1]??a;
      for (let i=0;i<(light?1:2);i++) {
        const phase=fract(clock/(i?8:5)+.5*i), t=1-Math.abs(phase*2-1);
        const arch=Math.sin(Math.PI*t);
        const centre=a.clone().lerp(b,smooth(t,.1,.9));
        centre.x+=arch*(i ? .37:.16)*Math.cos(TAU*phase);
        centre.z+=arch*(i ? .4:.14)*Math.sin(TAU*phase);
        centre.y+=.028+i*.056+arch*(i ? .33:.14)+.009*Math.sin(clock*4.4);
        visitor(triangle,centre,phase*TAU,i ? .024:.016,Math.sin(clock*(i?28:96)),i?'butterfly':'bee');
      }
    }
    if (perch && visible(perch.group) && weather.windMps<7) {
      const {point,key}=perch;
      const t=fract(clock/41+key)*41;
      if (t<5.4) {
        const entry=1-smooth(t,0,1.55), leave=smooth(t,3.7,5.4);
        const fly=entry+leave;
        const impulse=Math.max(0,t-1.55);
        const bend=.046*smooth(t,1.35,1.55)*(1-leave)+.028*Math.sin(impulse*19)*Math.exp(-4*impulse);
        kick.x=point.x; kick.y=point.y; kick.z=point.z; kick.w=bend;
        const p=point.clone();
        p.x+=2.8*(leave-entry); p.z+=1.6*fly; p.y+=.04+fly*fly-bend;
        visitor(triangle,p,leave-entry,.143*(1-smooth(fly,.72,1)),fly?Math.sin(45*clock):-.49,'bird');
      }
    }
    for (const s of sources) {
      if (!visible(s.group)) continue;
      const {point,key,kind}=s;
      const fluff=kind==='down'||kind==='pollen';
      const wind=uTownWind.value;
      const gust=gustAtScene(point.x,point.z);
      for (let i=0;i<(fluff?6:3);i++) {
        const t=fract(clock/(fluff?16:9)+key+i*.317);
        const fall=t*t*(2-t);
        const p=point.clone();
        const spin=clock*(kind==='key'?29:4)+i*2;
        const run=fall*Math.min(3.4,weather.windMps*.64)*(.55+.45*gust);
        p.x+=wind.x*run+Math.sin(spin*.48)*.34*t;
        p.z+=wind.y*run+Math.cos(spin*.38)*.29*t;
        const ground=terrain.surfaceHeight(p.x,-p.z)??s.ground;
        p.y+=(ground+.025-p.y)*fall+.13*Math.sin(spin*.52)*Math.sin(t*Math.PI);
        const size=kind==='leaf' ? .058:kind==='key' ? .052:kind==='down' ? .014:.003;
        drift(triangle,p,spin,kind==='key' ? .25:spin*.61,kind,size*smooth(t,0,.09)*(1-smooth(t,.89,1)));
      }
    }
    finish();
  }
  return {update, mesh, dispose() {
    scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); beds.clear(); kick.w=0;
  }};
}
