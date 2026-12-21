// SPDX-License-Identifier: GPL-3.0-or-later
// T-4497. See INCUBATORS.md. The monochrome close view resolves the
// fingerpost. The upper and lower left boards are the least certain.
import * as THREE from 'three';
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#fff2d9', navy='#172a48', iron='#292931';
const half=.022, pitch=.405;
const plaza=[
  {bearing:350, boards:[
    {label:'23 ST CONCOURSE'},
    {label:'GENERAL EXHIBITS',below:'GROUP'},
    {label:'HALL OF SCIENCE'},
    {label:'WALGREEN DRUGS'},
  ]},
  {bearing:264, boards:[
    {label:'23 ST ENTRANCE'},
    {label:'PUBLIC',below:'TELEPHONES'},
    {label:'TOILETS',dark:true},
    {label:'FIRE ALARM',dark:true},
  ]},
];

// Clip the curves to a few corners on these small painted capitals.
// Complete the shared writer's alphabet and numerals for place names and gates.
const caps={
  3:[[[.05,.93],[.82,.93],[.47,.56],[.82,.42],[.82,.16],[.66,.05],[.06,.05]]],
  5:[[[.82,.93],[.08,.93],[.08,.54],[.65,.54],[.82,.39],[.82,.18],[.67,.05],[.08,.05]]],
  7:[[[.05,.93],[.84,.93],[.26,.02]]],
  9:[[[.82,.5],[.22,.5],[.07,.62],[.07,.82],[.22,.95],[.67,.95],[.82,.82],[.82,.17],[.67,.05],[.09,.05]]],
  A:[[[.02,.02],[.39,.93],[.51,.93],[.88,.02]],[[.19,.38],[.71,.38]]],
  N:[[[.08,0],[.08,1]],[[.08,.96],[.82,.04]],[[.82,0],[.82,1]]],
  X:[[[.04,.98],[.86,.02]],[[.04,.02],[.86,.98]]],
  Z:[[[.05,.95],[.84,.95],[.06,.05],[.85,.05]]],
  B:[[[.08,.04],[.08,.96],[.64,.96],[.81,.79],[.64,.52],[.08,.52]],
     [[.64,.52],[.83,.29],[.65,.04],[.08,.04]]],
  C:[[[.84,.82],[.68,.96],[.22,.96],[.06,.79],[.06,.21],[.22,.04],[.68,.04],[.84,.18]]],
  D:[[[.08,.04],[.08,.96],[.57,.96],[.84,.71],[.84,.29],[.57,.04],[.08,.04]]],
  G:[[[.81,.83],[.66,.96],[.24,.96],[.07,.78],[.07,.22],[.24,.04],[.79,.04],[.79,.47],[.46,.47]]],
  O:[[[.24,.04],[.07,.22],[.07,.78],[.24,.96],[.67,.96],[.84,.78],[.84,.22],[.67,.04],[.24,.04]]],
  P:[[[.08,0],[.08,.96],[.64,.96],[.81,.81],[.81,.63],[.64,.48],[.08,.48]]],
  S:[[[.82,.82],[.67,.95],[.22,.95],[.07,.79],[.07,.64],[.81,.36],[.81,.21],[.66,.05],[.2,.05],[.04,.18]]],
  U:[[[.07,1],[.07,.21],[.25,.04],[.65,.04],[.83,.21],[.83,1]]],
};
caps.Q=[...caps.O,[[.51,.3],[.88,-.03]]];
caps.R=[...caps.P,[[.41,.48],[.85,.01]]];

// Squared bowls keep the small counters open on the light mesh.
const block={
  ...caps,
  2:[[[.06,.92],[.81,.92],[.81,.63],[.06,.34],[.06,.06],[.83,.06]]],
  3:[[[.07,.93],[.81,.93],[.81,.06],[.07,.06]],[[.81,.51],[.34,.51]]],
  B:[[[.08,.04],[.08,.96],[.8,.96],[.8,.04],[.08,.04]],[[.08,.49],[.8,.49]]],
  C:[[[.84,.96],[.07,.96],[.07,.04],[.84,.04]]],
  D:[[[.08,.04],[.08,.96],[.65,.96],[.84,.78],[.84,.04],[.08,.04]]],
  G:[[[.84,.96],[.07,.96],[.07,.04],[.84,.04],[.84,.45],[.46,.45]]],
  O:[[[.07,.04],[.07,.96],[.84,.96],[.84,.04],[.07,.04]]],
  P:[[[.08,0],[.08,.96],[.81,.96],[.81,.48],[.08,.48]]],
  S:[[[.82,.95],[.07,.95],[.07,.49],[.81,.49],[.81,.05],[.04,.05]]],
  U:[[[.07,1],[.07,.04],[.83,.04],[.83,1]]],
};
block.Q=[...block.O,[[.51,.3],[.88,-.03]]];
block.R=[...block.P,[[.41,.48],[.85,.01]]];

function standard(datum,api,[e,n],height,paint,finial) {
  const sides=api.light?6:10;
  function ring(y,r) {
    return Array.from({length:sides},(_,i)=>{
      const theta=i*2*Math.PI/sides;
      return [[e+r*Math.cos(theta),n+r*Math.sin(theta)],datum+y];
    });
  }
  let lower=ring(-.09,.17);
  function course(y,r,tint=paint) {
    const upper=ring(y,r);
    lower.forEach(([a,lo],i)=>{
      const j=(i+1)%sides;
      api.strip(a,lower[j][0],lo,datum+y,tint,upper[j][0],upper[i][0]);
    });
    lower=upper;
  }
  course(.09,.17);
  course(.19,.072);
  course(height,.06);
  if(finial) {
    course(height+.055,.11);
    course(height+.09,.055);
    course(height+.14,.072,'#a07b49');
    course(height+.23,.012,'#a07b49');
  }
  api.slab(lower.map(([p])=>p),lower[0][1],paint);
}

// A convex board with two painted faces and a continuous exposed edge.
// Local x runs from the post toward the destination, even on the reverse.
function board(datum,api,origin,bearing,outline,paint) {
  const theta=bearing*Math.PI/180;
  const end=[origin[0]+Math.sin(theta),origin[1]+Math.cos(theta)];
  const frame=facadeFrame(datum,api);
  const front=frame(origin,end), back=frame(end,origin);
  const edge=paint===navy?'#0e1727':'#aa9b84';
  function add([x,y],d,tint) {
    api.vertex(front.xy(x,d),datum+y,tint);
  }
  for(let i=0;i<outline.length;i++) {
    const a=outline[i], b=outline[(i+1)%outline.length];
    if(i>0 && i+1<outline.length) {
      for(const p of [outline[0],a,b]) add(p,half,paint);
      for(const p of [outline[0],b,a]) add(p,-half,paint);
    }
    add(a,half,edge); add(a,-half,edge); add(b,-half,edge);
    add(a,half,edge); add(b,-half,edge); add(b,half,edge);
  }
  const write=api.writeCaption ?? signWriter(datum,api);
  function label(text,x,y,width,size) {
    const ink=paint===navy ? ivory : navy;
    const style={depth:half+.006,width,gap:.014,space:.046,radius:.076,glyphs:api.light ? block : caps,inlay:true};
    write(front,text,x,y,size,ink,style);
    write(back,text,1-x-width,y,size,ink,style);
  }
  function stripe(points) {
    for(let i=1;i+1<points.length;i++) {
      for(const p of [points[0],points[i],points[i+1]]) add(p,half+.006,ivory);
      for(const p of [points[0],points[i+1],points[i]]) add(p,-half-.006,ivory);
    }
  }
  return {label,stripe};
}

// Bearings run clockwise from north. Boards run top to bottom. A null keeps a level empty.
export function drawFairFingerpost(datum,api,origin,stacks) {
  const top=2.13+pitch*Math.max(...stacks.map(s=>s.boards.length));
  standard(datum,api,origin,top,iron,true);
  for(const {bearing,boards} of stacks) boards.forEach((entry,i)=>{
    if (!entry) return;
    const {label,below,dark}=entry;
    const y=top-pitch*(i+.5);
    const plate=board(datum,api,origin,bearing,[
      [.046,y-.181],[1.28,y-.181],[1.41,y],[1.28,y+.181],[.046,y+.181],
    ],dark?navy:ivory);
    if(below) {
      const w=Math.min(1.10,label.length*.089), v=Math.min(1.10,below.length*.089);
      plate.label(label,.67-w/2,y+.032,w,.108);
      plate.label(below,.67-v/2,y-.136,v,.108);
    } else {
      const size=dark ? .184 : .132;
      plate.label(label,.12,y-size/2,1.1,size);
    }
  });
}

export function drawIncubatorDirections(datum,api,main,secondary) {
  drawFairFingerpost(datum,api,main,plaza);
  // The owner's colour view shows GARDENS below a turning arrow. The
  // similar sign in the monochrome view bears a different destination.
  standard(datum,api,secondary,1.96,'#e6d9be',false);
  const gardens=board(datum,api,secondary,270,[
    [-.85,1.96],[.85,1.96],[.85,2.37],[-.48,2.69],[-.59,2.70],[-.69,2.68],[-.79,2.61],[-.85,2.49],
  ],navy);
  gardens.label('GARDENS',-.73,2.045,1.46,.212);
  gardens.stripe([[-.84,2.49],[-.73,2.57],[-.79,2.61]]);
  gardens.stripe([[-.73,2.57],[-.65,2.61],[-.69,2.68],[-.79,2.61]]);
  gardens.stripe([[-.65,2.61],[-.56,2.63],[-.59,2.70],[-.69,2.68]]);
  gardens.stripe([[-.56,2.63],[-.48,2.62],[-.48,2.69],[-.59,2.70]]);
  gardens.stripe([[-.48,2.62],[.38,2.414],[.38,2.48],[-.48,2.69]]);
  gardens.stripe([[.27,2.35],[.79,2.35],[.38,2.48]]);
}

// T-4499. The same destination can occur on many approaches. Lay its strokes out
// once in board coordinates, sharing the joints of adjacent pen strokes.
function captionStamp(text,size,style) {
  const points=[], faces=[], joints=new Map();
  // The shared writer offsets intersecting pieces of raised metal. These
  // are painted letters, so keep every crossbar on the same plane.
  const write=signWriter(0,{vertex([x],y) {
    const key=x+','+y;
    if (!joints.has(key)) {
      joints.set(key,points.length);
      points.push([x,y]);
    }
    faces.push(joints.get(key));
  }});
  write({xy:(x,d)=>[x,d]},text,0,0,size,null,style);
  return {points,faces};
}

// Each cell needs one material pass. The index buffer draws all the metal
// and enamel first, then the lettering, which can drop out independently.
export function createFairDirections(rows,ground,confidence,detail) {
  if (!rows.length) return [];
  const light=detail==='light';
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75});
  confidence?.patch(material);
  const cells=new Map(), stamps=new Map(), palette=new Map(), meshes=[];
  for (const row of rows) {
    const key=Math.floor(row.e/120)+':'+Math.floor(row.n/120);
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(row);
  }
  for (const [key,posts] of cells) {
    const positions=[], colors=[], body=[], lettering=[];
    function point([e,n],y,tint) {
      if (!palette.has(tint)) palette.set(tint,new THREE.Color(tint).toArray().map(v=>Math.round(v*255)));
      positions.push(e,y,-n);
      colors.push(...palette.get(tint));
    }
    function vertex(p,y,tint) {
      body.push(positions.length/3);
      point(p,y,tint);
    }
    function strip(a,b,lo,hi,tint,c,d) {
      vertex(a,lo,tint); vertex(b,lo,tint); vertex(c,hi,tint);
      vertex(a,lo,tint); vertex(c,hi,tint); vertex(d,hi,tint);
    }
    function slab(ring,y,tint) {
      for (let i=1;i+1<ring.length;i++) {
        vertex(ring[0],y,tint); vertex(ring[i],y,tint); vertex(ring[i+1],y,tint);
      }
    }
    for (const {e,n,stacks} of posts) {
      const datum=ground(e,n);
      function writeCaption(face,text,x,y,size,tint,style) {
        const id=text+':'+size+':'+style.width;
        if (!stamps.has(id)) stamps.set(id,captionStamp(text,size,style));
        const {points,faces}=stamps.get(id);
        const start=positions.length/3;
        for (const [u,v] of points) point(face.xy(x+u,style.depth),datum+y+v,tint);
        for (const i of faces) lettering.push(start+i);
      }
      drawFairFingerpost(datum,{light,vertex,strip,slab,writeCaption},[e,n],stacks);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    // Keep metre positions precise and pack the paint, confidence and
    // unit normals. Lettering is by far the largest part of the batch.
    g.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true));
    g.setAttribute('_confidence',new THREE.BufferAttribute(new Uint8Array(positions.length/3).fill(1),1));
    g.setIndex(body.concat(lettering));
    g.computeVertexNormals();
    const unit=g.attributes.normal.array, normals=new Int8Array(unit.length);
    for (let i=0;i<unit.length;i++) normals[i]=Math.round(unit[i]*127);
    g.setAttribute('normal',new THREE.BufferAttribute(normals,3,true));
    g.computeBoundingBox();
    const mesh=new THREE.Mesh(g,material);
    mesh.name='context:fair:directions:1933:'+key;
    mesh.receiveShadow=true;
    mesh.castShadow=!light;
    mesh.userData.bodyCount=body.length;
    mesh.userData.letterRange=light?60:85;
    mesh.userData.postRange=light?280:400;
    meshes.push(mesh);
  }
  return meshes;
}

// Measure from the nearest edge, so a post at a cell boundary retains its
// captions as the visitor approaches from either side of the line.
export function updateFairDirections(meshes,camera) {
  if (!camera?.position) return;
  const {x,y=0,z}=camera.position;
  for (const mesh of meshes) {
    const g=mesh.geometry;
    const {min,max}=g.boundingBox;
    const range=Math.hypot(Math.max(min.x-x,0,x-max.x),Math.max(min.y-y,0,y-max.y),Math.max(min.z-z,0,z-max.z));
    const {postRange,letterRange,bodyCount}=mesh.userData;
    mesh.visible=range<postRange;
    g.setDrawRange(0,range<letterRange?g.index.count:bodyCount);
  }
}
