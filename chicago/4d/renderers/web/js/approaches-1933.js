/** Downtown, 18th Street and the west yard, separate from the exhibition
 * tracks. Survey registration and photographic limits in RAIL-PHOTOS.md. */
import * as THREE from 'three';
import {midcity,silhouette} from './midcity-1933.js';

// East, north in local metres projected from named sites via EPSG:26916.
// Height includes crowns. Width, depth, shoulders, tint and bays are visual
// approximations. S, P, B and C indicate steps, pyramid, bevel or campanile.
export const towers=[
  ['Stevens',1054,-1587,99,99,106,'S'],
  ['Blackstone',1082,-1492,88,50,23,'B'],
  ['Congress',1080,-1297,51,51,100,'S'],
  ['Auditorium',1050,-1192,73,105,51,'C'],
  ['Straus',1077,-980,145,50,46,'P'],
  ['Board of Trade',464,-1001,184,52,65,'P'],
  ['One North LaSalle',490,-493,160,31,51,'S'],
  ['Pittsfield',1012,-426,168,47,34,'B'],
  ['35 East Wacker',926,-29,159,46,40,'B'],
  ['Carbide and Carbon',1075,-30,153,36,39,'S'],
  ['Mather',1040,91,159,30,25,'P'],
  ['Wrigley',1095,316,134,48,71,'C'],
  ['Tribune',1185,400,151,48,44,'B'],
  ['Palmolive',1209,1441,172,56,29,'S']
];

// Beyond the bounded terrain keep true bearings, parallax and elevations.
// Only the distant sky silhouettes reach the draw limit. Saturate clip Z
// there, preserving X/Y/W and every foreground depth. Raised crowns see
// less ground haze. Leave the original fog and camera alone.
function horizon(material) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (gl_Position.w>0.) gl_Position.z=min(gl_Position.z,gl_Position.w*.99999988);`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth*=mix(.84,.35,smoothstep(0.,52.,position.y));
        #endif`);
  };
}

export function parkedCar({block,solid,quad,pos,light},x,y,s,paint) {
  const steel=0x373936,glass=0x243137,soot=0x282625;
  block(x,y,.35,1.54,4.32,.59,paint);
  block(x,y-.52*s,.93,1.63,2.62,.27,paint);
  block(x,y+1.38*s,.92,1.05,1.5,.31,paint,.91);
  block(x,y-.52*s,1.2,1.54,2.46,.55,glass,.92);
  block(x,y-.52*s,1.75,1.55,2.41,.14,paint,.92);
  block(x,y+2.17*s,.54,.79,.07,.61,steel);
  for(const end of [-1,1]) {
    const cy=y+1.43*end;
    block(x,cy,.36,1.81,.97,.21,soot);
    block(x+end*.746,y-.43*s,1.17,.089,.099,.64,paint);
    if(light)block(x,cy,.047,1.82,.64,.56,soot);
    else {
      block(x,cy,.59,1.83,.98,.17,paint,.88);
      block(x,y+2.19*end,.32,1.66,.06,.09,0xada596);
      for(const k of [-1,1]) {
        const wheel=(i,r)=>pos(x+k*.921,cy+k*r*Math.cos(i),.414+r*Math.sin(i));
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4,b=a+Math.PI/4;
          quad(wheel(a,.367),wheel(b,.367),wheel(b,.162),wheel(a,.162),soot);
        }
        block(x+k*.886,cy,.25,.06,.33,.33,0x908775);
      }
    }
  }
  solid(x,y,1.86,4.45,1.89);
}

export function approaches(rail,ground,confidence,detail) {
  const pieces=[],footprints=[],decks=[],light=detail==='light';
  const p=[],c=[],color=new THREE.Color();
  const koss='koss_century_progress_panorama_1933',guide='century_of_progress_1933_official_guide';
  const steel=0x373936,glass=0x243137,soot=0x282625,cream=0xc5b496;
  let pos,id,serial=0;
  // Forward along a surveyed straight, left toward the lake on southbound
  // stretches. Use the existing rail centres, pitch and head elevation.
  function frame(e,n,h,a=1,b=0) {
    pos=(x,y,z)=>[e+x*a-y*b,h+z,-n-x*b-y*a];
  }
  function along(group,segment,offset) {
    const line=rail.groups[group].line;
    const [e,n]=line[segment],[u,v]=line[segment+1];
    const l=Math.hypot(u-e,v-n),a=(u-e)/l,b=(v-n)/l;
    const h=ground(e,n);
    frame(e-offset*b,n+offset*a,h,a,b);
    return h;
  }
  function quad(a,b,d,e,tint) {
    color.setHex(tint);
    for(const v of [a,b,d,d,e,a]) {
      p.push(...v);
      c.push(color.r,color.g,color.b);
    }
  }
  function block(x,y,z,w,d,h,tint,scale=1) {
    const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
    const r=ring(z,1),s=ring(z+h,scale);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(r[i],r[j],s[j],s[i],tint);
    }
    quad(...s,tint);
    if(z>.05)quad(...r.reverse(),tint);
  }
  function plan(x,y,w,d) {
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
      const [e,,v]=pos(x+w*a/2,y+d*b/2,0);
      return [e,-v];
    });
  }
  function solid(x,y,w,d,h) {
    footprints.push({id:id+':'+(++serial),pts:plan(x,y,w,d),top:pos(x,y,h)[1]});
  }
  function finish(label,note,sources,sky=false) {
    const geometry=new THREE.BufferGeometry();
    for(const [name,array] of [['position',p],['color',c]]) geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,3));
    geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
    geometry.computeVertexNormals();
    p.length=c.length=0;
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
    if(sky)horizon(material);
    confidence?.patch(material);
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='context:fair:'+id;
    mesh.castShadow=mesh.receiveShadow=mesh.frustumCulled=!sky;
    pieces.push({mesh,record:{label,note,source_ids:sources,id,confidence:'reconstructed'}});
  }

  id='loop_1933';
  const stone=[0x8d8275,0x776a60,0x918579,0x796d61,0x9b9382,0x978f80,0x666159,0x967968,0x8e8779,0x414943];
  // Far to near for silhouettes sharing a depth at the far clipping plane.
  const skyline=[...towers,...midcity].sort((a,b)=>b[2]-a[2]);
  for(const row of skyline) {
    const [,e,n,h,w,d,form]=row,i=towers.indexOf(row);
    frame(e,n,0);
    if(i<0) {
      silhouette(row,block,quad,pos,light);
      continue;
    }
    const cap=stone[i%stone.length], wall=0x524f4d;
    function tier(x,y,z,width,depth,height) {
      block(x,y,z,width,depth,height,wall);
      block(x,y,z+height-1,width+.65,depth+.65,1.2,cap);
      for(const sign of [-1,1]) {
        if(!light)for(let t=3.6;t<height-2;t+=3.72) {
          const j=depth*.5*sign,k=width*.5*sign;
          const a=y+j+.045*sign,b=x+k+.042*sign;
          quad(pos(x+k,a,z+t),pos(x-k,a,z+t),pos(x-k,a,z+t+.81),pos(x+k,a,z+t+.81),cap);
          quad(pos(b,y-j,z+t),pos(b,y+j,z+t),pos(b,y+j,z+t+.81),pos(b,y-j,z+t+.81),cap);
        }
        const bays=light?4:8;
        for(let j=0;j<=bays;j++) {
          const u=j/bays-.5;
          block(x+u*(width-2),y+sign*depth/2,z,Math.max(.9,width/(bays*2.4)),.75,height,cap);
          block(x+sign*width/2,y+u*(depth-2),z,.75,Math.max(.9,depth/(bays*2.4)),height,cap);
        }
      }
    }
    // The light Mather shaft and the much darker Carbide and Carbon
    // tower are distinct against the sky. See SKYLINE-VIEWS.md for
    // the Koss crop and the nearer 1928 and 1929 views.
    if(row[0]==='Mather') {
      const ivory=0xb8aea0, sash=0x817b75;
      tier(0,0,-4,w,d,.56*h+4);
      // Eight flat faces rise above the rectangular office block. Keep
      // the stepped upper lantern and the thin ribs even in Light.
      const corners=Array.from({length:8},(_,j)=>{
        const a=(j+.5)*Math.PI/4;
        return [Math.cos(a),Math.sin(a)];
      });
      function octagon(bottom,top,radius,tint) {
        const ring=z=>corners.map(([u,v])=>pos(u*radius,v*radius,z*h));
        const lo=ring(bottom),hi=ring(top);
        for(let j=0;j<8;j++) {
          const k=(j+1)%8;
          quad(lo[j],lo[k],hi[k],hi[j],tint);
        }
        quad(hi[0],hi[1],hi[2],hi[3],tint);
        quad(hi[0],hi[3],hi[4],hi[7],tint);
        quad(hi[4],hi[5],hi[6],hi[7],tint);
      }
      octagon(.56,.61,10.7,ivory);
      octagon(.61,.88,9.2,sash);
      octagon(.88,.945,7.65,sash);
      if(!light) for(const sill of [.68,.845,.875]) octagon(sill,sill+.006,9.38,ivory);
      octagon(.945,.978,5.05,ivory);
      octagon(.978,1,2.58,cap);
      for(const [u,v] of corners) {
        block(9.1*u,9.1*v,.60*h,1.58,1.58,.30*h,ivory);
        block(7.6*u,7.6*v,.88*h,1.33,1.33,.077*h,ivory);
        if(!light) block(5*u,5*v,.945*h,.85,.85,.042*h,ivory);
      }
      continue;
    }
    if(row[0]==='Carbide and Carbon') {
      const green=0x34413c, dark=0x232c2b, gilding=0xb39859;
      tier(0,0,-4,w,d,.54*h+4);
      block(0,0,.54*h,19,22,.313*h,dark);
      block(0,0,.853*h,16.6,19.6,.059*h,green);
      block(0,0,.912*h,16.8,19.8,.012*h,gilding);
      for(const sign of [-1,1]) {
        for(let j=-2;j<=2;j++) {
          const rise=h*(Math.abs(j)===2?.334:.369);
          block(j*4,10.3*sign,.54*h,1.62,2.28,rise,green);
          block(8.79*sign,j*4.8,.54*h,2.32,1.71,rise,green);
        }
        for(const k of [-1,1]) block(k*7.62,sign*9.13,.887*h,1.48,1.48,.052*h,gilding);
      }
      block(0,0,.924*h,6.3,6.3,.06*h,green);
      for(const sign of [-1,1]) for(const k of [-1,1])
        block(k*2.8,sign*2.8,.924*h,.9,.9,.06*h,gilding);
      block(0,0,.984*h,6.45,6.45,.016*h,gilding,.71);
      continue;
    }
    const y=form==='C'?-d*.23:0, base=form==='S'?.71:.50;
    tier(0,0,-4,w,d,h*base+4);
    if(form==='C') {
      tier(0,y,h*base,.29*w,.36*d,.36*h);
      block(0,y,.86*h,.23*w,.32*d,.14*h,cap,.44);
    } else {
      const q=form==='P'?.41:.73;
      tier(0,0,h*base,q*w,q*d,(.88-base)*h);
      if(form==='P') {
        block(0,0,.88*h,.42*w,.42*d,.097*h,cap,.11);
        block(0,0,.977*h,1.8,1.8,.023*h,cream);
      } else if(form==='B') {
        block(0,0,.88*h,.68*w,.68*d,.12*h,cap,.49);
      } else {
        block(0,0,.88*h,.54*w,.54*d,.068*h,cap);
        block(0,0,.948*h,.36*w,.36*d,.052*h,wall);
      }
    }
  }
  finish('Downtown Chicago, looking north','The Koss panorama shows tall stepped towers concentrated toward the Loop. The reconstructed Loop includes the low roofline of Printers Row and Old St. Mary’s twin spires. Modern city surveys locate surviving buildings. Their 1933 profiles, heights and haze are estimates.',
    [koss,'chicago_downtown_survey_1933','chicagology_plymouth_old_st_marys','jevne_almini_1866_plymouth_congregational_plate'],true);

  id='ic_coaches_1933';
  for(const [segment,track,n,start] of [[1,1,5,20],[1,5,4,44],[6,1,8,19],[6,3,7,30],[6,6,6,22]]) {
    const group=1, row=rail.groups[group];
    along(group,segment,(track+.5-row.count/2)*rail.pitch_m);
    const z=.087+.003*group+rail.rail_m[1],pitch=23.4;
    solid(start+n*pitch/2,0,n*pitch,3.23,z+4.43);
    for(let i=0;i<n;i++) {
      const x=start+(i+.5)*pitch,tint=track===3?0x534738:0x3c443a;
      block(x,0,z+.91,22.78,3.08,2.63,tint);
      block(x,0,z+.77,22.92,3.11,.2,steel);
      block(x,0,z+.34,9,1.7,.52,soot);
      block(x,0,z+.62,23.4,.44,.25,steel);
      for(const s of [-1,1]) {
        block(x+s*7.58,0,z,3.9,1.8,.83,soot);
        block(x+s*7.58,0,z+.29,4.1,2.26,.34,steel);
        block(x+s*10.52,0,z+1,1.06,3.115,2.36,0x343a32);
        block(x+s*11.4,0,z+1,.082,.91,2.22,steel);
        block(x+s*11.45,0,z+2.16,.06,.58,.84,glass);
        if(!light) for(const end of [-1,1]) {
          const t=x+end*10.51;
          block(t,1.567*s,z+2.05,.62,.046,.91,glass);
          block(t+.48,1.582*s,z+1.2,.04,.059,1.42,cream);
        }
        for(let j=0;j<15;j++) {
          const t=x+s*((j-7)*1.34);
          const y=1.559*s;
          quad(pos(t+.526*s,y,z+1.99),pos(t-.526*s,y,z+1.99),
            pos(t-.526*s,y,z+3.02),pos(t+.526*s,y,z+3.02),j%5===i%4?0x655e50:glass);
        }
        block(x,1.554*s,z+1.89,22.6,.04,.058,0xb0945b);
      }
      block(x,0,z+3.54,22.97,3.15,.34,0x726e65,.96);
      block(x,0,z+3.88,21.72,1.85,.32,0x545752,.98);
      block(x,0,z+4.2,21.57,1.94,.17,0x858074,.97);
      if(!light)for(let j=-5;j<=5;j++)block(x+j*1.78,0,z+4.37,.46,.49,.06,steel);
    }
  }
  finish('Illinois Central passenger yard','The left edge of the 1933 panorama shows parallel cuts of passenger cars with raised roofs and repeated roof vents. These five rows stand on reconstructed sidings. Their car counts, lengths, paint and precise locations are estimates.',rail.source_ids);

  id='ic_platform_1933';
  const h=along(0,6,14.74);
  block(82,0,0,124,4.48,.22,0x837a68);
  decks.push({id,kind:'platform',pts:plan(82,0,124,4.48),y:h+.22});
  for(const sign of [-1,1])block(82,sign*2.125,.173,124,.25,.064,cream);
  for(const x of [57,110]) {
    block(x,0,3.54,43,3.96,.21,steel);
    block(x,0,3.75,43.1,4.05,.29,0x605950,.82);
    block(x,0,3.23,42,.23,.31,0x37332d);
    for(let j=-3;j<=3;j++) {
      const t=x+6.48*j;
      block(t,0,.22,.21,.21,3.08,steel);
      block(t,0,.22,.34,.34,.71,cream);
      block(t,0,3.27,.21,3.7,.27,steel);
      solid(t,0,.34,.34,3.55);
    }
  }
  finish('Illinois Central · 18th Street platforms','The guide describes trains stopping beside the fair. The 18th Street crossing in the Koss photograph has a low, sheltered platform immediately to the south. This reconstructed platform follows the available space beside the tracks. Its width, height and roof spans are estimates.',[...rail.source_ids,guide]);

  id='ic_parking_1933';
  along(0,5,0);
  block(100,41,0,127,42,.047,0x857a66);
  for(let row=0;row<6;row++) {
    const y=25+Math.floor(row/2)*13.2+(row%2)*5.4;
    for(let k=0;k<34;k++) {
      if((k*7+row*3)%19===0 || k===17)continue;
      const x=45+k*3.24+.11*Math.cos(k*21+row);
      const s=row%2?1:-1;
      const paint=[0x2c3533,0x252629,0x634337,0x4b4840,0x2e3543,0x665c45][(k+row*5)%6];
      parkedCar({block,solid,quad,pos,light},x,y,s,paint);
    }
  }
  finish('Fair parking · 16th to 18th Streets','The official guide puts a lot for about 7,000 cars here, east of the Illinois Central. Koss shows rows divided by clear aisles. This small portion represents the arrangement. Car styles, colors and occupancy are estimates.',[koss,guide]);
  return {pieces,footprints,decks};
}
