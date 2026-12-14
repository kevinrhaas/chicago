// SPDX-License-Identifier: GPL-3.0-or-later
// Basin face in Official Views, plate 13. Each stroke has two sloping
// facets meeting at a raised ridge. The backs sink into the existing stone.
import * as THREE from 'three';

// Coordinates are x,y digit pairs. A dot denotes a joint under another stroke.
const strokes={
  A:'114981 .2363.', B:'111969876515 .65836111.',
  C:'8769391713316183', D:'11195987835111',
  E:'89191181 .1575', F:'111989 .1575', G:'87693917133161838555',
  H:'1119 8189 .1585.', I:'1119', K:'1119 8914. .3581',
  L:'191181', M:'1119448981', N:'11198189', O:'396987836131131739',
  P:'111969876515.', R:'111969876515. .5581', S:'876939175583613113',
  T:'1989 .4941', U:'191331618389', V:'194189', W:'1921467189',
  Y:'194589 .4541', '-':'1575','.':'1112',
};

export function addDedications(add, attic) {
  const vertices=[];
  function stroke(path, x, y, w, h, z) {
    const points=path.match(/\d\d/g).map(([u,v])=>new THREE.Vector2(+u,+v));
    const last=points.length-1, loop=points[0].equals(points[last]);
    const axis=points.slice(1).map((p,i)=>p.clone().sub(points[i]).normalize());
    const at=(p,r)=>[x+p.x*w,y+p.y*h,z+r];
    let prev;
    for(let i=0;i<=last;i++) {
      const a=axis[i-1]??axis[loop?last-1:0];
      const b=axis[i]??axis[loop?0:last-1];
      const m=new THREE.Vector2(-a.y-b.y,a.x+b.x).multiplyScalar(.76/Math.max(.22,1+a.dot(b))).clampLength(0,1.2);
      const p=points[i];
      const base=(sign)=>{
        const foot=p.clone().addScaledVector(m,sign);
        if(!loop && i===0) foot.addScaledVector(a,-.23);
        if(!loop && i===last) foot.addScaledVector(b,.23);
        return at(foot,-.002);
      };
      const row=[base(1),at(p,.026),base(-1)];
      if(prev) for(let j=0;j<2;j++) {
        vertices.push(...prev[j],...prev[j+1],...row[j+1], ...prev[j],...row[j+1],...row[j]);
      }
      if(!loop && i===0 && !path.startsWith('.')) vertices.push(...row[0],...row[2],...row[1]);
      if(!loop && i===last && !path.endsWith('.')) vertices.push(...row[0],...row[1],...row[2]);
      prev=row;
    }
  }
  function line(text, x, y, z, width, height) {
    const advance=c=>c===' '?6:c==='I'||c==='.'?5:11;
    const w=width/([...text].reduce((n,c)=>n+advance(c),0)-2);
    let left=x-width/2;
    for(const c of text) {
      if(c!==' ') for(const path of strokes[c].split(' ')) stroke(path,left,y-height/2,w,height/10,z);
      left+=w*advance(c);
    }
  }
  line('YE SHALL KNOW THE   TRUTH AND THE   TRUTH SHALL MAKE YOU FREE',0,attic+1.83,5.8,17.17,.49);
  const tablets=[
    [0,.53,.48,[
      ['TO THE PIONEERS OF CIVIL AND RELIGIOUS LIBERTY.',13.3],
      ['BUT BOLDER THEY WHO FIRST OFF-CAST',10.43],
      ['THEIR MOORINGS FROM THE HABITABLE PAST',10.5],
      ['AND VENTURED CHARTLESS ON THE SEA',10.45],
      ['OF STORM-ENGENDERING LIBERTY.',10.03],
    ]],
    [-12.25,.49,.34,[
      ['CIVIL LIBERTY',3.02],['THE MEANS',2.42],['OF BUILDING UP',3.31],
      ['PERSONAL AND',3.16],['NATIONAL CHARACTER',3.78],
    ]],
    [12.25,.49,.34,[
      ['TOLERATION',2.96],['IN RELIGION',3.02],['THE BEST FRUIT',3.63],
      ['OF THE LAST',2.94],['FOUR CENTURIES.',3.76],
    ]],
  ];
  for(const [x,gap,h,lines] of tablets) lines.forEach(([text,w],i)=>{
    line(text,x,attic-3+(2-i)*gap,6.25,w,h);
  });

  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(vertices.length/3*2),2));
  geo.computeVertexNormals();
  add(geo,0,0,0,0x4f4234);
}
