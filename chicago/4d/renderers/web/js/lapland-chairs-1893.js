// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';

// Official Views 111. The line by the grass faces the gate. The shorter
// runs beneath the painted wing look back across the same court.
export function laplandChairs(part,ground,confidence,detail) {
  const {cos,sin,PI}=Math, light=detail==='light';
  // From the middle of the gate, positive x is west and positive z
  // goes south into the exhibit. Use orthogonal axes for the chairs.
  const [a,,,b]=part.pts;
  const width=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const dx=(a[0]-b[0])/width,dy=(a[1]-b[1])/width;
  const point=(x,z)=>[(a[0]+b[0])/2+x*dx-z*dy,(a[1]+b[1])/2+x*dy+z*dx];
  const vertices=[], colors=[], palette=new Map(), footprints=[];
  function face(color,p,q,r,s) {
    if(!palette.has(color))palette.set(color,new THREE.Color(color).toArray());
    for(const [x,y,z] of [p,q,r,p,r,s]) {
      const [e,n]=point(x,z);
      vertices.push(e,y,-n);
      colors.push(...palette.get(color));
    }
  }
  const wood='#694630', cane='#b38f62', iron='#484540';
  const grade=(u,z)=>ground(...point(u,z));
  // A squared rail running between corresponding rings. Coordinates
  // here follow the frontage, so the top of a seat winds from left to
  // right on the near edge and returns along the far edge.
  function join(a,b,c) {
    for(let i=0;i<4;i++) {
      const k=(i+1)%4;
      face(c,a[i],a[k],b[k],b[i]);
    }
  }
  function chair(u,z,yaw) {
    const y=grade(u,z), cs=cos(yaw), sn=sin(yaw);
    const p=(x,h,d)=>[u+x*cs-d*sn,y+h,z+x*sn+d*cs];
    const ring=(x,h,z,r,s=r)=>[p(x-r,h,z-s),p(x+r,h,z-s),p(x+r,h,z+s),p(x-r,h,z+s)];
    const low=ring(0,.413,0,.227,.211), high=ring(0,.455,0,.227,.211);
    join(low,high,wood);
    face(cane,...high);
    const rung=(a,b,h,r)=> {
      const end=([x,z])=>[p(x,h-r,z-r),p(x,h+r,z-r),p(x,h+r,z+r),p(x,h-r,z+r)];
      join(end(a),end(b),wood);
    };
    for(const s of [-1,1]) {
      for(const d of [-1,1]) {
        join(ring(s*.194,-.013,d*.213,.016),ring(s*.169,.417,d*.17,.022),wood);
      }
      for(const h of light?[.196]:[.109,.231]) {
        const t=.213-.1*h;
        rung([-.184,s*t],[.184,s*t],h,.011);
      }
      if(!light) {
        const end=d=>[p(s*.184-.012,.147,d),p(s*.184-.012,.171,d),
          p(s*.184+.012,.171,d),p(s*.184+.012,.147,d)];
        join(end(-.198),end(.198),wood);
      }
    }
    // Bent hoop with a rake above the seat, thin open spindles below it.
    const arch=(x,h)=>p(x,h,-.17-(h-.455)*.135);
    const rail=(x,h,dx,dy)=>[-.015,.015].flatMap((b,i)=>
      (i?[1,-1]:[-1,1]).map(s=>{
        const pt=arch(x+s*dx,h+s*dy);
        pt[0]-=b*sn;
        pt[2]+=b*cs;
        return pt;
      }));
    let prev=rail(-.2,.45,.015,0);
    const n=light?4:10;
    for(let i=0;i<=n;i++) {
      const a=i*PI/n;
      const next=rail(-.2*cos(a),.768+.147*sin(a),.015*cos(a),-.015*sin(a));
      join(prev,next,wood);
      prev=next;
    }
    join(prev,rail(.2,.45,-.015,0),wood);
    for(const x of light?[-.065,.065]:[-.12,0,.12]) {
      const h=.768+.147*Math.sqrt(1-(x/.2)**2);
      join(ring(x,.451,-.17,.009),ring(x,h,-.17-(h-.455)*.135,.009),wood);
    }
  }
  // Section the foreground arc at its open break. Both the short iron
  // posts and their chain end before the approach, as do the collisions.
  const bend=u=>-12.18+.015*(u+7)**2;
  function row(start,count,front) {
    const z=u=>front?bend(u):-2.58;
    for(let i=0;i<count;i++) {
      const u=start+.52*i;
      chair(u,z(u),front?Math.atan(.03*(u+7)):PI);
    }
    const l=start-.26, r=start+.52*(count-1)+.26;
    const pairs=front?Math.ceil((r-l)/2.52):1;
    for(let i=0;i<pairs;i++) {
      const a=l+(r-l)*i/pairs,b=l+(r-l)*(i+1)/pairs;
      const f=front?-.39:-.25;
      const outline=[[a,z(a)+f],[b,z(b)+f],[b,z(b)+.25],[a,z(a)+.25]];
      const pts=outline.map(([u,v])=>point(u,v));
      footprints.push({id:'lapland_chairs:'+footprints.length,pts,top:grade(a,z(a))+.93});
      if(!front)continue;
      for(const x of i?[b]:[a,b]){
        const y=grade(x,z(x)+f);
        const ring=h=>[-1,1].flatMap(s=>(s===-1?[-1,1]:[1,-1]).map(t=>[x+t*.026,y+h,z(x)+f+s*.026]));
        const top=ring(.557);
        join(ring(-.014),top,iron);
        face(iron,...top);
      }
      const chain=t=>{
        const x=a+t*(b-a),v=z(a)+f+t*(z(b)-z(a));
        const y=grade(x,v)+.529-.426*t*(1-t);
        return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([h,d])=>[x,y+h*.009,v+d*.009]);
      };
      const steps=light?3:8;
      for(let j=0;j<steps;j++)join(chain(j/steps),chain((j+1)/steps),iron);
    }
  }
  row(-12.12,12,true);
  row(-3.93,4,true);
  row(-4.91,6,false);
  row(-9.88,3,false);
  row(-7.62,1,false);

  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88});
  confidence?.patch(material);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.name='context:fair:lapland-court';
  return {mesh,footprints};
}
