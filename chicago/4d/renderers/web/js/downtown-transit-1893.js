// SPDX-License-Identifier: GPL-3.0-or-later
// Rand McNally (1893), pp. 44–45, 107, 158–159. Positions are in local EN metres.
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';
import { sculpture } from './basin-mesh.js';

const iron=0x3f4642, timber=0x6d4933, steel=0x898b83, glass=0x40545b;
const rect=(x,a,b,w)=>[[x-w,a],[x+w,a],[x+w,b],[x-w,b]];

function bridge(g,s,ground,out,full) {
  const {id,e,n,start:a,end:b}=s;
  const y=Math.max(ground(e,a),ground(e,b))+.08;
  out.decks.push({id,kind:'bridge',pts:rect(e,a,b,6.5),y});
  g.box([e,y-.31,-(a+b)/2],[13,.62,b-a],0x887461);
  g.box([e,y-.22,-(s.approach+a)/2],[12,.38,a-s.approach],0x837e71);
  for(const bank of [a+8,b-8]) g.box([e,(y-2.62)/2,-bank],[12.5,y+1.38,8],0x938977);
  g.lathe([e,0,-n],[[-2,4.6],[y-1,4.25],[y-1,4.45],[y-.62,4.45]],0x766957,18);
  // A short timber fender ahead of the centre pier at either end of the vessel lane.
  for(const sign of [-1,1]) {
    for(let i=0;i<3;i++)g.lathe([e+sign*(5.5+i*1.8),0,-n],[[-2,.26],[1.55,.21],[1.55,0]],timber,8);
    for(const at of [-.25,.25])g.box([e+sign*7.2,.91,at-n],[5.8,.48,.12],timber);
    if(full)for(let at=a+.5;at<b;at+=.5)
      g.box([e+sign*5.38,y,-at],[1.9,.006,.026],timber);
  }
  // The swing trusses rise to the pivot. A clear footway lies outside each truss.
  for(const sign of [-1,1]) {
    const x=e+sign*4.35, rail=e+sign*6.38;
    const span=32, panel=span/6;
    for(const px of [x,rail]) {
      out.footprints.push({id:id+':'+px,pts:px===x?rect(x,n-span,n+span,.15):rect(rail,a,b,.15),top:y+(px===x?7:1.2)});
      g.box([px,y-.41,-(a+b)/2],[.28,.76,b-a],iron);
    }
    g.box([rail,y+1,-(a+b)/2],[.1,.11,b-a],iron);
    g.box([rail,y+.43,-(a+b)/2],[.06,.07,b-a],iron);
    for(let i=0;i<=36;i++)g.box([rail,y+.52,-a-i*(b-a)/36],[.11,1.04,.11],iron);
    const chord=i=>[x,y+6.7-4.8*Math.abs(i/6),-n-i*panel];
    for(let i=-6;i<=6;i++) {
      const p=chord(i);
      g.box([x,(p[1]+y)/2,p[2]],[.21,p[1]-y,.22],iron);
      if(i===6)continue;
      const q=chord(i+1);
      g.rod(p,q,.18,.18,iron,6,false);
      g.rod(i<0?p:q,[x,y,i<0?q[2]:p[2]],.11,.11,iron,5,false);
      if(full)g.rod(i<0?q:p,[x,y,i<0?p[2]:q[2]],.04,.04,steel,5,false);
    }
    if(s.lights)for(const at of [a+1,n,b-1]) {
      g.lathe([rail,y,-at],[[0,.22],[.4,.19],[.55,.1],[4,.06],[4.12,.2]],iron,8);
      g.oval([rail,y+4.36,-at],[.27,.32,.27],0xffefc9);
    }
  }
  for(let i=-2;i<=2;i++)g.box([e,y+6.7-.8*Math.abs(i),-n-i*32/6],[8.9,.2,.28],iron);
}

function market(g,s,ground,out,full) {
  const {e,id}=s, y=ground(e,41)+.09;
  out.decks.push({id,kind:'wharf',pts:rect(e,41,60,20),y});
  g.box([e,y-.3,-50.5],[40,.6,19],0xa08360);
  for(let i=-19;i<=19;i+=3.8) {
    for(const z of [-59,-53,-47])g.lathe([e+i,0,z],[[-2,.29],[y-.28,.26]],timber,7);
    g.box([e+i,y-.67,-50.5],[.39,.42,19],timber);
  }
  if(full)for(let i=1;i<80;i++)g.box([e-20+i/2,y,-50.5],[.018,.007,19],timber);
  for(const x of [-15,-5,8,14]) {
    g.lathe([e+x,y,-59],[[0,.24],[.56,.19],[.57,.27],[.66,.27],[.66,0]],iron,8);
    for(let i=0;i<5;i++) {
      const p=e+x+i%3-1, h=y+.45+Math.floor(i/3)*.9, z=-49-x%4;
      g.box([p,h,z],[.97,.89,1.26],i%2?0xad7846:0xbf9259);
      for(const dy of [-.35,.35])g.box([p,h+dy,z],[1,.09,1.29],timber);
    }
    out.footprints.push({id:id+':crates:'+x,pts:rect(e+x,48.35+x%4,49.65+x%4,1.5),top:y+1.8});
  }
  // Illustrative steam tug on the main stem. Water datum +0.192 m.
  g.lathe([e,0,-70],[[-1,7,1.8],[.38,10,2.72],[1.6,10.8,2.86],[1.6,0]],0x352f2c,20);
  g.lathe([e,0,-70],[[1.5,10.95,3],[1.74,10.95,3],[1.74,0]],timber,20);
  g.box([e,2.5,-70],[11,1.54,3.6],0xb69263);
  g.box([e+2.1,4.16,-70],[3.7,1.8,3.3],0xeadabe);
  for(const sign of [-1,1])for(let i=0;i<4;i++)
    g.box([e+.75+i*.9,4.35,-70+sign*1.66],[.73,1.04,.08],glass);
  g.box([e+2.1,5.13,-70],[4.22,.19,3.75],0x733f2d);
  g.lathe([e-3,3.2,-70],[[0,.62],[4.5,.6],[4.58,.69],[4.84,.69],[4.84,0]],iron,12);
  g.lathe([e-3,3.2,-70],[[3.3,.62],[3.85,.62]],0xc49957,12);
  for(const sign of [-1,1]) {
    g.box([e,3.29,-70+1.85*sign],[11.4,.13,.29],0x6a4234);
    g.box([e+2.1+1.86*sign,4.24,-70],[.08,1.14,2.68],glass);
    for(const z of [-.95,0,.95])
      g.box([e+2.1+1.91*sign,4.24,-70+z],[.06,1.16,.08],0xe9dbb5);
    for(let i=0;i<6;i++)g.box([e-4.46+i*1.76,2.66,-70+sign*1.81],[1.15,.75,.09],glass);
    for(let i=-6;i<=6;i+=2)g.box([e+i,2.06,-70+sign*2.36],[.08,.7,.08],iron);
    g.box([e,2.4,-70+sign*2.36],[12.1,.08,.08],iron);
    g.box([e-7.3,2.2,-70+sign*.47],[.38,.94,.38],iron);
  }
  g.box([e-7.3,2.54,-70],[.2,.19,1.78],timber);
}

const mix=(p,q,t)=>p.map((a,j)=>a+(q[j]-a)*t);
const len=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
function offset(path,d) {
  const normals=path.slice(1).map((p,i)=>{
    const q=path[i], l=len(p,q);
    return [(p[1]-q[1])/l,(q[0]-p[0])/l];
  });
  return path.map(([e,n],i)=>{
    const a=normals[i-1]??normals[0], b=normals[i]??a;
    const k=d/(1+a[0]*b[0]+a[1]*b[1]);
    return [e+k*(a[0]+b[0]),n+k*(a[1]+b[1])];
  });
}
function turnout(path) {
  const curve=[];
  path.forEach((p,i)=>{
    const a=path[i-1],b=path[i+1];
    if(!a||!b||len(a,b)>.94*(len(a,p)+len(p,b))) {curve.push(p);return;}
    const from=mix(p,a,9/len(p,a)),to=mix(p,b,9/len(p,b));
    for(let j=0;j<=8;j++) {
      const t=j/8;
      curve.push(mix(mix(from,p,t),mix(p,to,t),t));
    }
  });
  return curve;
}

function grip(g,s,p,q,ground,out) {
  const [e,n]=mix(p,q,.5), y=ground(e,n)+.12, angle=Math.atan2(p[0]-q[0],q[1]-p[1]);
  const pos=(x,h,z)=>[e+x*Math.cos(angle)+z*Math.sin(angle),y+h,-n+z*Math.cos(angle)-x*Math.sin(angle)];
  const box=(x,h,z,w,b,d,c)=>g.box(pos(x,h,z),[w,b,d],c,angle);
  const state=s.id.endsWith('state_cable');
  const paint=state?0x792d22:0x255048;
  box(0,.66,0,2.28,.22,7.36,paint);
  box(0,3.04,0,2.64,.2,7.72,0xe8d4ae);
  box(0,3.2,0,1.46,.21,6.8,0x754634);
  box(0,3.35,0,1.69,.13,7.03,0xe3c89d);
  for(const sign of [-1,1]) {
    for(const z of [-2,2])g.rod(pos(sign*.63,.33,z),pos(sign*.83,.33,z),.33,.33,iron,12);
    box(sign*1.17,.44,0,.26,.1,7.17,timber);
    for(const z of [-3.48,-2.4,-1.28,1.28,2.4,3.48])box(sign*1.07,1.82,z,.1,2.28,.12,paint);
    box(0,1.07,sign*3.5,2.14,.69,.1,paint);
    box(0,1.35,sign*3.5,2.16,.045,.13,0xd4a34a);
    box(0,2.67,sign*3.5,2.14,.33,.1,paint);
    // Painted destination boards, with direction referring to the outbound service.
    const face=(color,...v)=>g.quad(...v.map(([x,h,z])=>pos(sign*x,h,sign*z)),color);
    lettering(face,state?'SIXTY-THIRD ST.':'JACKSON PARK',0,2.572,3.565,1.98,.19,0xfce4ad);
    for(const z of [1.38,2.45]) {
      box(0,1.17,sign*z,2,.11,.45,timber);
      box(0,1.44,sign*(z+.23),2,.55,.1,timber);
    }
  }
  g.rod(pos(0,.72,0),pos(0,1.82,-.32),.065,.065,iron);
  out.footprints.push({id:s.id+':grip',pts:rect(e,n-3.72,n+3.72,1.38),top:y+3.42});
}

// From the northern turn to Van Buren, use the southbound street axes
// once, regardless of which carrier also uses the opposite side of the street.
function sidewalks(g,s,ground,full) {
  const axis=s.path.slice((s.path.length+1)/2,-1);
  const width=s.id.endsWith('state_cable')?12.87:10.87;
  for(let i=1;i<axis.length;i++) {
    const a=axis[i-1], b=axis[i], length=len(a,b);
    const count=Math.ceil((length-13)/(full?2.1:7));
    const tangent=[(b[0]-a[0])/length,(b[1]-a[1])/length];
    function point(t,d,h=.085) {
      const e=a[0]+t*tangent[0]+d*tangent[1];
      const n=a[1]+t*tangent[1]-d*tangent[0];
      return [e,ground(e,n)+h,-n];
    }
    for(let j=0;j<count;j++)for(const sign of [-1,1]) {
      const start=6.5+j*(length-13)/count, end=6.5+(j+1)*(length-13)/count;
      const p=(t,d,h)=>point(t,sign*d,h);
      g.quad(p(start,6.34),p(end,6.34),p(end,width),p(start,width),[0xb1a695,0xb5ab98,0xada393][j%3]);
      g.quad(p(start,6),p(end,6),p(end,6.34),p(start,6.34),0x948a79);
      g.quad(p(start,6,-.03),p(end,6,-.03),p(end,6),p(start,6),0x615745);
      if(full)g.quad(p(start,6,.09),p(start+.03,6,.09),p(start+.03,width,.09),p(start,width,.09),0x807868);
    }
  }
}

function tracks(g,s,ground,out,full) {
  const cable=s.kind==='cable';
  // Different lifts keep the crossing rails distinct at shared junctions.
  const lift=cable?(s.id.endsWith('state_cable')?.111:.128):.19;
  for(const shift of cable?[1.76]:[-2.12,2.12]) {
    let path=offset(s.path,shift);
    if(cable) {
      sidewalks(g,s,ground,full);
      // Both grips face south in the return tracks between Adams and Monroe.
      grip(g,s,path.at(-5),path.at(-4),ground,out);
      path=turnout(path);
    }
    const points=[path[0]];
    path.slice(1).forEach((p,i)=>{
      const count=Math.ceil(len(path[i],p)/6);
      for(let j=1;j<=count;j++)points.push(mix(path[i],p,j/count));
    });
    function strip(d,w,h,color,base=null) {
      const edge=k=>offset(points,k).map(([e,n])=>[e,ground(e,n)+h,-n]);
      const a=edge(d-w/2), b=edge(d+w/2);
      for(let j=1;j<a.length;j++)g.quad(a[j-1],b[j-1],b[j],a[j],color);
      if(base!==null)for(const side of [a,b]) {
        const low=side.map(([x,y,z])=>[x,y+base-h,z]);
        for(let j=1;j<side.length;j++)g.quad(side[j-1],side[j],low[j],low[j-1],iron);
      }
    }
    if(cable)strip(0,.105,lift-.01,0x332f2d);
    else {
      strip(0,3.66,.05,0x706457);
      for(let i=1;i<points.length;i++) {
        const p=points[i-1],q=points[i], count=Math.round(len(p,q)/(full?.76:1.6));
        for(let k=0;k<count;k++) {
          const [e,n]=mix(p,q,(k+.5)/count);
          g.box([e,ground(e,n)+.095,-n],[2.68,.12,.23],timber,Math.atan2(p[0]-q[0],q[1]-p[1]));
        }
      }
    }
    for(const d of [-.752,.752]) {
      if(cable)strip(d,.12,lift-.016,iron);
      strip(d,.069,lift,steel,cable?null:.139);
    }
  }
}

export function createDowntownTransit(transit,ground,confidence,detail) {
  const out={pieces:[],footprints:[],decks:[],buildings:0};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,side:THREE.DoubleSide});
  confidence?.patch(material);
  for(const site of transit ?? []) {
    const g=sculpture();
    const draw=site.kind==='bridge'?bridge:site.kind==='quay'?market:tracks;
    draw(g,site,ground,out,detail==='full');
    const piece=new THREE.Mesh(g.geometry(),material);
    piece.name=site.id;
    piece.castShadow=piece.receiveShadow=true;
    out.pieces.push({piece,pick:()=>site});
  }
  return out;
}
