// SPDX-License-Identifier: GPL-3.0-or-later
// Rand McNally (1893), pp. 44–45, 107, 158–159. Positions are in local EN metres.
import * as THREE from 'three';
import { walkMaterial, projectWalk } from './prairie-walks-1893.js';
import { easeShade } from './shade-1893.js';
import { lettering } from './fair-signs-1893.js';
import { sculpture } from './basin-mesh.js';
import { cableRuns } from './cable-run-1893.js';

const iron=0x3f4642, timber=0x6d4933, steel=0x898b83, glass=0x40545b;
const rect=(x,a,b,w)=>[[x-w,a],[x+w,a],[x+w,b],[x-w,b]];

function bridge(g,s,ground,out,full) {
  const {id,e,n,start:a,end:b}=s, span=32;
  const y=Math.max(ground(e,a),ground(e,b))+.08;
  out.decks.push({id,kind:'bridge',pts:rect(e,a,b,6.5),y});
  g.box([e,y-.31,-(a+b)/2],[13,.62,b-a],0x887461);
  g.box([e,y-.22,-(s.approach+a)/2],[12,.38,a-s.approach],0x837e71);
  for(const bank of [a+8,b-8]) g.box([e,(y-2.62)/2,-bank],[12.5,y+1.38,8],0x938977);
  g.lathe([e,0,-n],[[-2,4.6],[y-1,4.25],[y-1,4.45],[y-.62,4.45]],0x766957,18);
  if(full) {
    const boards=160;
    for(let i=0;i<boards;i++) {
      const z=-n+span-(i+.5)*2*span/boards;
      g.quad([e-4.19,y+.002,z],[e+4.19,y+.002,z],[e+4.19,y+.002,z-.025],[e-4.19,y+.002,z-.025],timber);
    }
    for(const dx of [-2.82,-1.38,1.38,2.82])g.box([e+dx,y+.002,-n],[.19,.002,span*2],0x88705a);
  }
  // Low timber cutwaters protect the pivot from vessels approaching from
  // either direction. Each tip lies on the east-west axis of the river.
  g.lathe([e,0,-n],[[y-1.13,4.52],[y-.96,4.52],[y-.94,4.32]],iron,20);
  for(const sign of [-1,1]) {
    const edge=d=>e+sign*d;
    const tip=[edge(14),1.56,-n];
    const plank=(d,w)=>[edge(d),1.56,w-n];
    g.quad(plank(4,3.1),plank(11,3.1),plank(11,-3.1),plank(4,-3.1),0x917656);
    g.tri(plank(11,3.1),tip,plank(11,-3.1),0x917656);
    for(const side of [-1,1]) {
      for(const d of [4.2,6.4,8.6,10.8,12.45,13.83]) {
        const z=side*Math.min(3,14-d)-n;
        g.lathe([edge(d),0,z],[[-2,.26],[1.77,.21],[1.77,0]],timber,7);
      }
      for(const h of [.49,.91,1.34]) {
        g.box([edge(7.5),h,-n+3.1*side],[7,.4,.17],timber);
        g.rod([edge(11),h,-n+3.1*side],[edge(14),h,-n],.23,.23,timber,6);
      }
    }
    if(full)for(let at=a+.5;at<b;at+=.5)
      g.box([e+sign*5.38,y,-at],[1.9,.006,.026],timber);
  }
  // Page 159 shows a nearly level truss at State and a shallow rise at
  // Dearborn. Keep the crossing braces clear of the carriageway.
  const panels=8, panel=span/panels;
  const crown=i=>y+(s.id.endsWith('state_bridge')?6.15:6.88-1.51*(i/panels)**2);
  for(const sign of [-1,1]) {
    const x=e+sign*4.35, rail=e+sign*6.38;
    for(const px of [x,rail]) {
      out.footprints.push({id:id+':'+px,pts:px===x?rect(x,n-span,n+span,.15):rect(rail,a,b,.15),top:y+(px===x?7:1.2)});
      g.box([px,y-.41,-(a+b)/2],[.28,.76,b-a],iron);
    }
    for(const h of [.17,.55,1.08])g.box([rail,y+h,-(a+b)/2],[.094,.082,b-a],iron);
    for(let i=0;i<=48;i++)g.box([rail,y+.55,-a-i*(b-a)/48],[.092,1.1,.092],iron);
    for(let i=-panels;i<=panels;i++) {
      const z=-n-i*panel, p=[x,crown(i),z];
      g.box([x,(p[1]+y)/2,z],[.21,p[1]-y,.22],iron);
      if(full) {
        for(const h of [y+.28,p[1]-.22]) {
          g.box([x,h,z],[.27,.52,.5],iron);
          for(const d of [-.15,.15])g.box([x+.138*sign,h,z+d],[.032,.074,.074],steel);
        }
      }
      if(i===panels)continue;
      const q=[x,crown(i+1),z-panel];
      g.rod(p,q,.16,.16,iron,6,false);
      g.rod(p,[x,y,q[2]],.093,.093,iron,5,false);
      g.rod(q,[x,y,p[2]],.093,.093,iron,5,false);
      if(full)g.rod(p,[e-sign*4.35,q[1],q[2]],.068,.068,iron,5,false);
    }
    if(s.lights)for(const at of [a+1,n,b-1]) {
      g.lathe([rail,y,-at],[[0,.22],[.4,.19],[.55,.1],[4,.06],[4.12,.2]],iron,8);
      g.oval([rail,y+4.36,-at],[.27,.32,.27],0xffefc9);
      g.lathe([rail,y,-at],[[4.58,.24],[4.7,.08],[4.84,0]],iron,8);
    }
  }
  for(let i=-panels;i<=panels;i++) {
    const z=-n-i*panel;
    g.box([e,crown(i),z],[8.9,.2,.28],iron);
    g.box([e,y-.59,z],[12.72,.3,.31],iron);
    if(Math.abs(i)===panels)g.box([e,y+.001,z],[12.74,.006,.16],steel);
  }
  const h=crown(0);
  // Frame the keeper's floor back to both top chords, with ladder
  // access on the carriageway face of the east truss.
  for(const sign of [-1,1]) {
    g.box([e,h,-n+sign*1.84],[8.9,.24,.23],iron);
    g.box([e+4.23,(h+y)/2+.61,sign*.29-n],[.048,h-y+1.22,.055],iron);
    g.box([e+3.14,h+1.2,sign*.54-n],[2.16,.055,.056],iron);
    g.box([e+4.21,h+.7,sign*.54-n],[.065,.92,.068],iron);
  }
  for(let dy=.44;dy<h-y;dy+=.35)g.box([e+4.18,y+dy,-n],[.055,.06,.63],iron);
  g.box([e+3.14,h+.19,-n],[2.18,.2,1.19],iron);
  g.box([e,h+.12,-n],[4.14,.34,4.22],iron);
  g.box([e,h+1.45,-n],[3.49,2.38,3.49],0xbaa17c);
  for(const side of [-1,1]) {
    for(let j=-1;j<=1;j++) {
      g.box([e+side*1.76,h+1.73,j-n],[.06,1.36,.86],glass);
      g.box([e+j,h+1.73,side*1.76-n],[.86,1.36,.06],glass);
    }
    const apex=[e,h+3.55,-n], a1=[e-2.21,h+2.62,side*2.21-n], a2=[e+2.21,h+2.62,side*2.21-n];
    g.tri(a1,apex,a2,0x64483a);
    g.tri([e+side*2.21,h+2.62,-2.21-n],apex,[e+side*2.21,h+2.62,2.21-n],0x785344);
  }
}

function market(g,s,ground,out,full) {
  const {e,id}=s, y=ground(e,41)+.09;
  out.decks.push({id,kind:'wharf',pts:rect(e,41,60,20),y});
  g.box([e,y-.3,-50.5],[40,.6,19],0xa08360);
  for(let i=-19;i<=19;i+=3.8) {
    for(const z of [-59,-53,-47])g.lathe([e+i,0,z],[[-2,.29],[y-.28,.26]],timber,7);
    g.box([e+i,y-.67,-50.5],[.39,.42,19],timber);
  }
  for(const h of [1.24,2.77,y-.64])g.box([e,h,-59.31],[39.8,.25,.26],timber);
  for(let i=-19;i<18;i+=3.8)g.rod([e+i,1.24,-59.43],[e+i+3.8,y-.64,-59.43],.13,.13,timber,6);
  if(full)for(let i=1;i<80;i++)g.box([e-20+i/2,y,-50.5],[.018,.007,19],timber);
  for(const x of [-15,-5,8,14]) {
    g.lathe([e+x,y,-59],[[0,.24],[.56,.19],[.57,.27],[.66,.27],[.66,0]],iron,8);
    out.footprints.push({id:id+':bollard:'+x,pts:rect(e+x,58.73,59.27,.27),top:y+.66});
    for(let i=0;i<5;i++) {
      const p=e+x+i%3-1, h=y+.45+Math.floor(i/3)*.9, z=-49-x%4;
      g.box([p,h,z],[.97,.89,1.26],i%2?0xad7846:0xbf9259);
      for(const dy of [-.35,.35])g.box([p,h+dy,z],[1,.09,1.29],timber);
      if(full)for(const side of [-1,1]) {
        for(const dy of [-.18,0,.18])g.box([p,h+dy,z+side*.64],[.975,.038,.03],timber);
        g.rod([p-.4,h-.35,z+side*.659],[p+.4,h+.35,z+side*.659],.048,.048,0xd9aa69,5,false);
      }
    }
    out.footprints.push({id:id+':crates:'+x,pts:rect(e+x,48.29+x%4,49.71+x%4,1.5),top:y+1.8});
    for(let j=-1;j<=1;j++) {
      const at=[e+x+j*.88,y,-54];
      g.lathe(at,[[0,.29],[.38,.37],[.53,.36],[.53,0]],0xb98850,10);
      g.lathe(at,[[.34,.38],[.41,.38]],timber,10);
      g.lathe(at,[[.51,.32],[.62,.23],[.69,0]],j?0xb24429:0xb59835,10);
      if(full)for(let k=0;k<8;k++) {
        const t=k*Math.PI/4;
        g.oval([at[0]+.21*Math.cos(t),y+.62,at[2]+.21*Math.sin(t)],[.078,.072,.078],j?0xcb4c2b:0xdab643,6,3);
      }
    }
    out.footprints.push({id:id+':baskets:'+x,pts:rect(e+x,53.62,54.38,1.26),top:y+.71});
  }
  // An illustrative fruit boat at the market side. The bows, mast and
  // furled canvas stay inside the tested berth, clear of the passing tug.
  const z=-63.15, rope=0x806746;
  g.lathe([e,0,z],[[-1,8.8,1.53],[.33,11.26,2.38],[1.52,12.08,2.65],[1.52,0]],0x43372c,24);
  g.lathe([e,0,z],[[1.39,12.19,2.69],[1.62,12.19,2.69],[1.62,0]],0xb2956b,24);
  g.lathe([e,0,z],[[1.62,12.19,2.69],[2.01,12.19,2.69],[2.01,11.98,2.51],[1.61,11.98,2.51]],timber,24);
  g.box([e+6.61,2.2,z],[3.68,1.24,2.91],0x844c2a);
  g.box([e+6.61,2.88,z],[3.94,.13,3.23],0xe8d7b2);
  for(const side of [-1,1]) {
    for(let j=-1;j<=1;j++)g.box([e+6.61+j,2.4,z+side*1.46],[.71,.61,.049],glass);
    g.rod([e+side*10.1,1.97,z+.96],[e+(side<0?-15:14),y+.44,-59],.043,.043,rope,6);
    for(let j=0;j<7;j++) {
      const x=e-2.93+j;
      g.box([x,2.06,z+side*.72],[.94,.88,1.31],j%2?0xa07547:0xc79051);
      if(full)for(const dx of [-.35,.35])g.box([x+dx,2.06,z+side*.72],[.09,.92,1.34],timber);
    }
  }
  g.rod([e-4,1.6,z],[e-4,14,z],.19,.097,timber,10);
  g.rod([e-4,3.48,z],[e+7.22,3.48,z],.13,.093,timber,10);
  g.rod([e-4,3.81,z],[e+6.94,3.76,z],.29,.17,0xe7d5ad,10);
  for(const end of [[e-11,1.91,z],[e+10.1,1.91,z],[e-4,2,z-2.4],[e-4,2,z+2.4]])
    g.rod([e-4,13.49,z],end,.029,.029,rope,5,false);
  if(full)for(let x=-3.36;x<=6.4;x+=1.28) {
    const r=.3-(x+4)*.01;
    g.rod([e+x,3.81,z],[e+x+.066,3.81,z],r,r,rope,10,false);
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
export function offset(path,d) {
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
export function turnout(path) {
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

/** T-4414: `wheels:false` leaves the wheels to cable-run-1893.js, which turns them; `only` draws that car alone. */
export function cableTrain(g,s,p,q,ground,out,lift,full,{wheels=true,only=null}={}) {
  const state=s.id.endsWith('state_cable');
  const paint=state?0x792d22:0x255048, brass=0xd4a34a;
  const angle=Math.atan2(q[0]-p[0],p[1]-q[1]), cos=Math.cos(angle), sin=Math.sin(angle);
  // (a line may sign its own grip car: the Cottage Grove cars by the fair, cottage-cable-1893.js)
  const destinations=[s.destination ?? (state?'SIXTY-THIRD ST.':'JACKSON PARK'),...Array(s.trailer_count ?? 0).fill(s.trailer_destination)];
  const spacing=8.16;
  for(const [i,destination] of destinations.entries()) {
    if(only!==null && i!==only) continue;
    const [e,n]=mix(p,q,.5-i*spacing/len(p,q)), y=ground(e,n)+lift;
    const pos=(x,h,z)=>[e+x*cos+z*sin,y+h,-n+z*cos-x*sin];
    const box=(x,h,z,w,b,d,c)=>g.box(pos(x,h,z),[w,b,d],c,angle);
    const closed=state && i>0;
    box(0,.66,0,2.28,.22,7.36,paint);
    box(0,3.04,0,2.64,.2,7.72,0xe8d4ae);
    box(0,3.2,0,1.46,.21,6.8,0x754634);
    box(0,3.35,0,1.69,.13,7.03,0xe3c89d);
    if(i)box(0,.57,spacing/2,.13,.15,1.12,iron);
    if(closed) {
      box(0,1.86,0,2.16,2.2,5.35,paint);
      for(const side of [-1,1]) {
        for(let bay=-3;bay<=3;bay++) {
          box(side*1.084,2.21,bay*.74,.04,1.09,.62,glass);
          if(full)box(side*1.115,2.46,bay*.74,.035,.045,.62,brass);
        }
        box(side*1.1,1.59,0,.06,.079,5.33,brass);
        box(0,1.82,side*2.68,.86,2.13,.06,timber);
        box(0,2.16,side*2.72,.67,1.1,.04,glass);
      }
    }
    for(const sign of [-1,1]) {
      box(sign*.83,.42,0,.105,.19,4.56,iron);
      for(const z of [-2,2]) {
        if(wheels) g.rod(pos(sign*.67,.33,z),pos(sign*.83,.33,z),.33,.33,iron,12);
        box(sign*.92,.34,z,.13,.18,.18,steel);
      }
      for(const z of [-3,-1,1,3])box(sign*1.1,.52,z,.15,.19,.086,iron);
      box(sign*1.17,.44,0,.26,.1,7.17,timber);
      if(full)for(let j=-3;j<=3;j++)box(sign*.735,3.2,j*.84,.023,.128,.68,glass);
      for(const z of closed?[-3.48,3.48]:[-3.48,-2.4,-1.28,1.28,2.4,3.48]) {
        box(sign*1.07,1.82,z,.1,2.28,.12,paint);
        if(full) {
          g.rod(pos(sign*1.07,2.55,z),pos(sign*.69,2.96,z),.038,.038,brass,6);
          g.rod(pos(sign*1.135,1.52,z),pos(sign*1.135,2.23,z),.023,.023,brass,6);
        }
      }
      box(0,1.07,sign*3.5,2.14,.69,.1,paint);
      box(0,1.35,sign*3.5,2.16,.045,.13,brass);
      box(0,3.16,sign*3.86,2.14,.36,.1,paint);
      const face=(color,...v)=>g.quad(...v.map(([x,h,z])=>pos(sign*x,h,sign*z)),color);
      lettering(face,destination,0,3.065,3.92,1.98,.19,0xfce4ad);
      if(i===0) {
        g.rod(pos(0,1.16,sign*3.53),pos(0,1.16,sign*3.71),.24,.24,brass,12);
        g.rod(pos(0,1.16,sign*3.71),pos(0,1.16,sign*3.74),.185,.185,0xffefca,12);
      }
      if(!closed)for(const z of i?[.34,1.38,2.45]:[1.38,2.45]) {
        for(const x of [-.79,.79])box(x,.94,sign*z,.09,.37,.29,timber);
        box(0,1.17,sign*z,2,.11,.45,timber);
        box(0,1.44,sign*(z+.23),2,.55,.1,timber);
        if(full)for(const h of [1.32,1.47,1.62])box(0,h,sign*(z+.17),2,.095,.04,0x99643e);
      }
    }
    if(i===0) {
      // Only the lead car has grip gear down to the continuous cable slot.
      box(0,.34,0,.065,.7,.39,iron);
      for(const [x,z] of [[0,-.32],[.28,.16]]) {
        g.rod(pos(x,.72,0),pos(x,1.82,z),.046,.046,iron);
        g.rod(pos(x-.14,1.82,z),pos(x+.14,1.82,z),.05,.05,brass);
      }
    }
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const [x,,z]=pos(u*1.32,0,v*spacing/2);
      return [x,-z];
    });
    out.footprints.push({id:s.id+(i?':trailer:'+i:':grip'),pts,top:y+3.415});
  }
}

// From the northern turn to Van Buren, use the southbound street axes
// once, regardless of which carrier also uses the opposite side of the street.
// T-4414: and the northbound legs no southbound axis runs along (Wabash north of Randolph,
// Michigan), so every street a cable car stops in has its walks.
export function walkAxes(s,transit=[s]) {
  const south=c=>c.path.slice((c.path.length+1)/2,-1);
  const segs=c=>south(c).slice(1).map((b,i)=>[south(c)[i],b]);
  const own=segs(s).map(([a,b])=>({a,b,width:s.id.endsWith('state_cable')?12.87:10.87}));
  const drawn=transit.filter(c=>c.kind==='cable').flatMap(segs);
  const near=(p,[a,b])=>{
    const l=len(a,b), t=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/(l*l);
    return t>-.05 && t<1.05 && Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/l<8;
  };
  const north=s.path.slice(0,(s.path.length+1)/2);
  const more=north.slice(1).map((b,i)=>[north[i],b]).filter(([a,b])=>
    len(a,b)>=60 && Math.abs(b[1]-a[1])>2*Math.abs(b[0]-a[0]) && !drawn.some(d=>near(a,d) && near(b,d)))
    .map(([a,b])=>{
      // the line's own street further on (State below Van Buren) keeps its width
      const along=([p,q],x)=>Math.abs((x[0]-p[0])*(q[1]-p[1])-(x[1]-p[1])*(q[0]-p[0]))/len(p,q)<8;
      return {a,b,width:own.some(({a:p,b:q})=>along([p,q],a) && along([p,q],b)) ? own[0].width : 10.87};
    });
  // And the cross streets a line turns along (Madison, Randolph, Lake): fronts stand 10.9-11 m
  // from these axes, and the walks stop short of the north-south walks at each end (`inset`), which
  // already cover the corners.
  const cross=s.path.slice(1).map((b,i)=>[s.path[i],b]).filter(([a,b])=>
    len(a,b)>=60 && Math.abs(b[0]-a[0])>2*Math.abs(b[1]-a[1]))
    .map(([a,b])=>({a,b,width:10.87,inset:13.5}));
  return [...own,...more,...cross];
}
function sidewalks(g,s,ground,full,out) {
  const lift=.085;
  const heightAt=(e,n)=>ground(e,n)+lift;
  for(const [run,{a,b,width,inset=6.5}] of walkAxes(s,out.transit).entries()) {
    const length=len(a,b);
    const count=Math.ceil((length-2*inset)/(full?2.1:7));
    const tangent=[(b[0]-a[0])/length,(b[1]-a[1])/length];
    function point(t,d,h=lift) {
      const e=a[0]+t*tangent[0]+d*tangent[1];
      const n=a[1]+t*tangent[1]-d*tangent[0];
      return [e,ground(e,n)+h,-n];
    }
    if(count<=0)continue;
    // T-4752: one walkable strip per side of the block. Preserve the
    // existing cutbacks at intersections and the gap across the tracks.
    for(const sign of [-1,1]) {
      const plan=(t,d)=>{ const [x,,z]=point(t,sign*d); return [x,-z]; };
      const stop=length-inset;
      const pts=[plan(inset,6),plan(stop,6),plan(stop,width),plan(inset,width)];
      out.decks.push({id:s.id+':flags:'+run+':'+sign,pts,y:heightAt(...pts[0]),heightAt});
    }
    for(let j=0;j<count;j++)for(const sign of [-1,1]) {
      const start=inset+j*(length-2*inset)/count, end=inset+(j+1)*(length-2*inset)/count;
      const p=(t,d,h)=>point(t,sign*d,h);
      // Lay the joint within the panel instead of floating it above the flags.
      const flag=full?Math.min(start+.03,end):start;
      if(full) {
        // Split at the curb too, so all three pieces share exact corners.
        g.quad(p(start,6),p(flag,6),p(flag,6.34),p(start,6.34),0x807868);
        g.quad(p(start,6.34),p(flag,6.34),p(flag,width),p(start,width),0x807868);
      }
      g.quad(p(flag,6.34),p(end,6.34),p(end,width),p(flag,width),[0xb1a695,0xb5ab98,0xada393][j%3]);
      g.quad(p(flag,6),p(end,6),p(end,6.34),p(flag,6.34),0x948a79);
      g.quad(p(start,6,-.03),p(end,6,-.03),p(end,6),p(start,6),0x615745);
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
      // (a line laid where the scene draws its own walks, or none, draws none: `walks: false`)
      if(s.walks!==false) sidewalks(g,s,ground,full,out);
      // T-4414: the trains run now (cable-run-1893.js), so none stands parked on the return track.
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

/** The rails and flags lie a few centimetres over the paved street. Draw them in front of it from
 *  far off too, where the depth buffer cannot tell the two apart. */
function overPaving(material) {
  material.polygonOffset=true;
  material.polygonOffsetFactor=material.polygonOffsetUnits=-4;
  return material;
}

export function createDowntownTransit(transit,ground,confidence,detail,streets=[]) {
  const out={pieces:[],footprints:[],decks:[],buildings:0,transit:transit ?? []};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,side:THREE.DoubleSide});
  confidence?.patch(material);
  // T-4414: the cable trains run (cable-run-1893.js), riders aboard.
  if((transit ?? []).some(s=>s.kind==='cable')) {
    out.cable=cableRuns({transit,streets,ground,material,full:detail==='full'});
    const site=transit.find(s=>s.kind==='cable');
    for(const piece of out.cable.meshes) out.pieces.push({piece,pick:()=>transit.find(s=>piece.name.startsWith(s.id)) ?? site});
  }
  let streetMaterial;
  for(const site of transit ?? []) {
    const g=sculpture();
    const draw=site.kind==='bridge'?bridge:site.kind==='quay'?market:tracks;
    draw(g,site,ground,out,detail==='full');
    // The embedded rails and flags share one street mesh. The vehicles,
    // bridge and market keep their own materials.
    const paved=site.kind==='cable' && site.walks!==false;
    const piece=paved
      ? new THREE.Mesh(projectWalk(g.geometry()),streetMaterial ??= overPaving(easeShade(walkMaterial(detail,confidence,THREE.DoubleSide))))
      : new THREE.Mesh(g.geometry(),material);
    piece.name=site.id;
    piece.castShadow=piece.receiveShadow=true;
    out.pieces.push({piece,pick:()=>site});
  }
  return out;
}
