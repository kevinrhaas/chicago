// T-4263. Dimensions and staff finish from Flinn p. 173. The illustration
// reproduced with the May Tribune account guides the two street elevations.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { roofedRange } from './hotel-roof-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';

export function epworthHotel(site,ground,material,light,corners) {
  const {e,n,w,d}=site;
  const g=sculpture(), staff='#e5dbc6', band='#c1a984', trim='#f5e9d1', tile='#5a5049';
  const roof=18.28;   // five storeys: the May print draws four, plates 91 and 98 show five
  const box=(x,y,z,a,b,c,tint)=>g.box([x,y,z],[a,b,c],tint);
  const hw=w/2, hd=d/2;
  const corner=9.6, center=15.8;
  roofedRange(g,0,0,w-1.6,d-1.6,-.24,[
    [roof-.065,staff],[roof+.065,tile,.12,.12],
  ]);

  const cloth=[];
  function clothPanel(tint,...points) {
    const start=g.quad(...points.map(p=>p.xyz),tint);
    points.forEach(({wind},i)=>{cloth[start+i]=wind;});
  }
  // The west flag appears lettered in the print. Work the inferred name
  // directly into its cloth so it folds with the pennant in a gust.
  function houseFlag(x,z,h) {
    const name=[
      '11110 11110 10001 01110 11110 11111 10001',
      '10000 10001 10001 10001 10001 00100 10001',
      '11110 11110 10101 10001 11110 00100 11111',
      '10000 10000 10101 10001 10010 00100 10001',
      '11110 10000 01010 01110 10001 00100 10001',
    ];
    const at=(i,j)=>{
      const u=i/(name[0].length+4);
      return {xyz:[x+4*u,h-1.96*(.5+(j/11-.5)*(1-.48*u)),z],wind:[x,z,4*u,4]};
    };
    for(let i=0;i<name[0].length+4;i++)for(let j=0;j<11;j++) {
      const ink=name[j-3]?.[i-2]==='1';
      clothPanel(ink?'#493831':'#f0dca7',at(i,j+1),at(i+1,j+1),at(i+1,j),at(i,j));
    }
  }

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
      if(apex[i][0]===apex[j][0] && apex[i][2]===apex[j][2])g.tri(base[i],base[j],apex[i],tile);
      else g.quad(base[i],base[j],apex[j],apex[i],tile);
      g.rod(base[i],apex[i],.066,.046,band,5,false);
    }
    if(x===0 && z>0) {
      flagPanels(clothPanel,[x,z],[x+3.6,z],h+7.5,1.87,light,
        {colors:['#ad503e','#efe5cb'],bands:13,canton:'#3e5264',stars:true,split:.5,reverse:false});
      box(x,h+4.56,z,a-b,.09,.11,band);
      for(let j=-4;j<=4;j++) {
        const t=x+j*(a-b)/8;
        box(t,h+4.36,z,.089,.62,.13,band);
        if(!light)g.oval([t,h+4.72,z],[.105,.16,.105],trim,6,4);
      }
    } else if(x<0 && z===0 && !light)houseFlag(x,z,h+7.42);
    else flagPanels(clothPanel,[x,z],[x+3.13,z],h+7.4,1.27,light,
      {colors:['#efdeb1'],tip:.19,reverse:false});
    g.rod([x,h+4,z],[x,h+7.66,z],.074,.04,band,6);
    g.oval([x,h+7.68,z],[.124,.16,.124],'#a98448',6,4);
  }
  for (const s of [-1,1]) {
    for(const t of [-1,1]) pavilion(s*(hw-corner/2),t*(hd-corner/2),corner,corner);
    pavilion(0,s*(hd-corner/2),center,corner);
    pavilion(s*(hw-corner/2),0,corner,center);
  }

  // The great hipped roof on a pale drum behind the fronts, with its ridge cresting and two tall
  // pipes, stands over the middle of the house in both plates. What it covered is not known.
  {
    const x=5,z=-2,a=9,b=11,y=roof+3.6,h=y+5.2,r=3;
    box(x,roof+1.7,z,2*a,3.5,2*b,staff);
    box(x,y-.18,z,2*a+.7,.34,2*b+.7,trim);
    if(!light)for(let j=-3;j<=3;j++)for(const s of [-1,1])box(x+s*a,roof+1.9,z+j*2.9,.12,1.5,1.1,'#394652');
    const p=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,v])=>[x+u*(a+.45),y,z+v*(b+.45)]), q=[[x,h,z+r],[x,h,z-r]];
    g.tri(p[0],p[1],q[0],tile);g.quad(p[1],p[2],q[1],q[0],tile);g.tri(p[2],p[3],q[1],tile);g.quad(p[3],p[0],q[0],q[1],tile);
    box(x,h+.16,z,.9,.5,2*r+.6,trim);
    for(const t of [-1,1])g.rod([x+t*12.4,roof-.1,z-4],[x+t*12.4,roof+8.4,z-4],.42,.42,'#8b8177',8);
  }

  function face(angle,length,depth,show) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const p=(x,y,z)=>[c*x+s*(z+depth),y,-s*x+c*(z+depth)];
    const block=(x,y,z,a,b,t,tint)=>g.box(p(x,y,z),[a,b,t],tint,angle);
    function panel(x,y,z,a,b,tint) {
      g.quad(p(x-a/2,y,z),p(x+a/2,y,z),p(x+a/2,y+b,z),p(x-a/2,y+b,z),tint);
    }
    const outer=length-corner, core=center/2;
    // Groups of 3+4+3 on the long wings, 1+2+1 on the shorter ones.
    const wing=length===hw?[.065,.19,.315,.416,.472,.528,.584,.685,.81,.935]:[.14,.4,.6,.86];
    const ends=[.17,.5,.83];
    for(const [x,w,z,spacing] of [[-length+corner/2,corner,0,ends],[0,center,0,[.11,.31,.437,.563,.69,.89]],
      [length-corner/2,corner,0,ends],[-(outer+core)/2,outer-core,-.8,wing],[(outer+core)/2,outer-core,-.8,wing]]) {
      const bays=spacing.length;
      const portal=show && (x===0 || (z<0 && length===hw));
      const top=z===0?18.92:18.26;
      block(x,top-.37,z+.047,w,.48,.3,band);
      block(x,top-.63,z+.11,w,.1,.36,trim);
      if(!light && show) for(let j=0;j<bays*2;j++) {
        block(x+w*((j+.5)/(bays*2)-.5),top-.36,z+.205,.34,.33,.19,trim);
      }
      if(show && !light) {
        const n=Math.floor(w/.6);
        for(let j=0;j<n;j++)block(x+w*((j+.5)/n-.5),top-.8,z+.16,.21,.27,.19,band);
        if(z<0)for(let j=0;j<4;j++) {
          const t=x+w*((j+.5)/4-.5);
          g.oval(p(t,top-1.16,z+.09),[.22,.22,.22],trim,7,4);
        }
      }
      for(let k=0;k<5;k++) {
        const y=k*3.5;
        block(x,y+.23,z+.058,w,.22,.22,band);
        for(let j=0;j<bays;j++){
          const t=x+w*(spacing[j]-.5);
          if(k===0 && portal && Math.abs(t-x)<2.86) continue;
          panel(t,y+.73,z+.016,1.43,2.27,trim);
          panel(t,y+.83,z+.03,1.095,2.02,(j+k)%3?'#394652':'#657079');
          if(show && !light) {
            panel(t,y+1.83,z+.049,1.17,.079,band);
            panel(t,y+.83,z+.048,.06,2.03,trim);
            for(const u of [-1,1])block(t+u*.59,y+1.84,z+.084,.089,2.16,.145,trim);
            block(t,y+.72,z+.071,1.4,.15,.27,band);
            block(t,y+3.05,z+.06,1.39,.19,.21,trim);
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
      const arch=(k,r,offset)=>p(x+r*Math.cos(k*Math.PI/15),2.2+r*Math.sin(k*Math.PI/15),z+offset);
      for(let j=0;j<15;j++) {
        const r=j===7?2.36:2.10;
        g.quad(arch(j,1.59,.51),arch(j,r,.51),arch(j+1,r,.51),arch(j+1,1.59,.51),j%2?staff:trim);
        g.quad(arch(j,1.59,.32),arch(j,1.59,.51),arch(j+1,1.59,.51),arch(j+1,1.59,.32),band);
        g.tri(p(x,2.2,z+.32),arch(j,1.59,.32),arch(j+1,1.59,.32),'#38454f');
        if(!light && j%3===0 && j>0)g.rod(p(x,2.2,z+.345),arch(j,1.59,.345),.036,.036,band,4);
      }
      for(const u of [-1,1]) {
        block(x+u*1.85,2.2,z+.28,.68,.21,.61,band);
        block(x+u*1.85,.31,z+.28,.68,.57,.59,band);
        if(!light)g.oval(p(x+u*2.35,2.15,z+.37),[.17,.27,.17],'#cfb587',6,4);
      }
    }
  }
  face(0,hw,hd,true);
  face(-Math.PI/2,hd,hw,true);
  face(Math.PI,hw,hd,false);
  face(Math.PI/2,hd,hw,false);
  const mesh=new THREE.Mesh(tagFairCloth(g.geometry(),cloth),material);
  mesh.name='context:fair:'+site.id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(e,ground(e,n),-n);
  // The long front faces Monroe: bearing 90 turns it east.
  const turn=site.bearing_deg??0;
  mesh.rotation.y=turn*Math.PI/180;
  mesh.geometry.computeBoundingBox();
  return {piece:{mesh,owner:site},footprint:{id:site.id,pts:corners(e,n,w,d,turn),
    top:mesh.position.y+mesh.geometry.boundingBox.max.y}};
}
