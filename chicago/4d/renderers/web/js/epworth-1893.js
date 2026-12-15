// T-4263. Dimensions and staff finish from Flinn p. 173. The illustration
// reproduced with the May Tribune account guides the two street elevations.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';

export function epworthHotel(site,ground,material,light,corners) {
  const {e,n,w,d}=site;
  const g=sculpture(), staff='#e5dbc6', band='#c1a984', trim='#f5e9d1', tile='#5a5049';
  const roof=14.78;
  const box=(x,y,z,a,b,c,tint)=>g.box([x,y,z],[a,b,c],tint);
  const hw=w/2, hd=d/2;
  const corner=9.6, center=15.8;
  box(0,roof/2-.12,0,w-1.6,roof+.24,d-1.6,staff);
  box(0,roof,0,w-1.48,.13,d-1.48,tile);

  // The two long side bays of the hipped roof leave a short top ridge.
  function pavilion(x,z,a,b) {
    const h=roof+1.03;
    box(x,h/2-.09,z,a,h+.18,b,staff);
    box(x,h-.23,z,a+.52,.37,b+.52,trim);
    const base=[[-1,1],[1,1],[1,-1],[-1,-1]]
      .map(([u,v])=>[x+u*(a/2+.22),h,z+v*(b/2+.22)]);
    const apex=base.map(([X,,Z])=>[x+Math.sign(X-x)*Math.max(0,(a-b)/2),
      h+4.13,z+Math.sign(Z-z)*Math.max(0,(b-a)/2)]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      g.quad(base[i],base[j],apex[j],apex[i],tile);
      g.rod(base[i],apex[i],.066,.046,band,5,false);
    }
    g.rod([x,h+4,z],[x,h+7.66,z],.074,.04,band,6);
    g.oval([x,h+7.68,z],[.124,.16,.124],'#a98448',6,4);
  }
  for (const s of [-1,1]) {
    for(const t of [-1,1]) pavilion(s*(hw-corner/2),t*(hd-corner/2),corner,corner);
    pavilion(0,s*(hd-corner/2),center,corner);
    pavilion(s*(hw-corner/2),0,corner,center);
  }

  function face(angle,length,depth,show) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const p=(x,y,z)=>[c*x+s*(z+depth),y,-s*x+c*(z+depth)];
    const block=(x,y,z,a,b,t,tint)=>g.box(p(x,y,z),[a,b,t],tint,angle);
    function panel(x,y,z,a,b,tint) {
      g.quad(p(x-a/2,y,z),p(x+a/2,y,z),p(x+a/2,y+b,z),p(x-a/2,y+b,z),tint);
    }
    const outer=length-corner, core=center/2;
    for(const [x,w,z,bays] of [[-length+corner/2,corner,0,3],[0,center,0,6],[length-corner/2,corner,0,3],
      [-(outer+core)/2,outer-core,-.8,Math.round((outer-core)/2.8)],
      [(outer+core)/2,outer-core,-.8,Math.round((outer-core)/2.8)]]) {
      const portal=show && (x===0 || (z<0 && length===hw));
      const top=z===0?15.42:14.76;
      block(x,top-.37,z+.047,w,.48,.3,band);
      block(x,top-.63,z+.11,w,.1,.36,trim);
      if(!light && show) for(let j=0;j<bays*2;j++) {
        block(x+w*((j+.5)/(bays*2)-.5),top-.36,z+.205,.34,.33,.19,trim);
      }
      for(let k=0;k<4;k++) {
        const y=k*3.5;
        block(x,y+.23,z+.058,w,.22,.22,band);
        for(let j=0;j<bays;j++){
          const t=x+w*((j+.5)/bays-.5);
          if(k===0 && portal && Math.abs(t-x)<2.36) continue;
          panel(t,y+.73,z+.016,1.43,2.27,trim);
          panel(t,y+.83,z+.03,1.095,2.02,(j+k)%3?'#394652':'#657079');
          if(show && !light) {
            panel(t,y+1.83,z+.049,1.17,.079,band);
            panel(t,y+.83,z+.048,.06,2.03,trim);
            block(t,y+.72,z+.071,1.65,.15,.27,band);
            block(t,y+3.05,z+.06,1.63,.19,.21,trim);
          }
        }
      }
      if(!portal) continue;
      block(x,1.1,z+.24,3.23,2.25,.16,'#513a2c');
      for(const u of [-1,1]) {
        block(x+u*1.85,1.11,z+.211,.51,2.27,.49,trim);
        panel(x+u*.76,.48,z+.33,1.24,1.54,'#273339');
        block(x+u*.17,1.06,z+.391,.071,.38,.089,band);
      }
      for(let j=0;j<15;j++) {
        const arch=(k,r)=>p(x+r*Math.cos(k*Math.PI/15),2.2+r*Math.sin(k*Math.PI/15),z+.466);
        g.quad(arch(j,1.59),arch(j,2.1),arch(j+1,2.1),arch(j+1,1.59),j%2?staff:trim);
        g.tri(p(x,2.2,z+.466),arch(j,1.59),arch(j+1,1.59),'#38454f');
      }
      if(x===0 && length===hw) {
        block(0,4.09,.53,6.24,.73,.17,'#504232');
        lettering((tint,...pts)=>g.quad(...pts.map(a=>p(...a)),tint),'HOTEL EPWORTH',0,3.86,.63,5.72,.46,trim,'roman');
      }
    }
  }
  face(0,hw,hd,true);
  face(-Math.PI/2,hd,hw,true);
  face(Math.PI,hw,hd,false);
  face(Math.PI/2,hd,hw,false);
  const mesh=new THREE.Mesh(g.geometry(),material);
  mesh.name='context:fair:'+site.id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(e,ground(e,n),-n);
  mesh.geometry.computeBoundingBox();
  return {piece:{mesh,owner:site},footprint:{id:site.id,pts:corners(e,n,w,d,0),
    top:mesh.position.y+mesh.geometry.boundingBox.max.y}};
}
