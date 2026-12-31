// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';
import { smoothProfile } from './round-profile-1893.js';

// The Illinois Building, from the lagoon and the southeast lawn.
// Dimensions follow Flinn, pp. 151–152. C. D. Arnold, view 72, supplies
// the east entrance, lantern, rib spacing and the south corner turrets.
export function drawIllinois(record, datum, bottom, {light, strip, vertex, slab}) {
  const [hall,west,,north,south,,rotunda,lantern]=record.parts;
  const [,nw,sw,se]=hall.pts;
  const W=Math.hypot(se[0]-sw[0],se[1]-sw[1]);
  const D=Math.hypot(nw[0]-sw[0],nw[1]-sw[1]);
  const base=bottom-datum, pi=Math.PI, signs=[-1,1];
  const wall=west.wall, cream=hall.wall, white='#fff6da', shade='#b99d7e', bronze='#af844b';
  const slate='#565654', dark='#282323', lead='#383e40', blue='#a3aba9', recess='#625144';
  const terrace=1.219, eave=hall.height_m, end=west.height_m, parapet=south.height_m;

  // Local x points east on the south face. Positive z goes behind it.
  // Rotate the construction frame for the other three elevations.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    return [sw[0]+u*(se[0]-sw[0])+v*(nw[0]-sw[0]),sw[1]+u*(se[1]-sw[1])+v*(nw[1]-sw[1])];
  }
  function put([x,z,y],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if (s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function shell(pts,y,h,tint,cover=tint) {
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+y,datum+h,tint));
    if (cover) slab(pts,datum+h,cover);
  }
  function block(l,r,f,t,y,h,tint,cover) {
    shell([xy(l,f),xy(r,f),xy(r,t),xy(l,t)],y,h,tint,cover);
    if (y>.01) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function glass(l,r,z,y,h,door=false,tint=blue) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z), q=xy(r,z);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+y,tint,v,0);vertex(q,datum+h,tint,v,1);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+h,tint,v,1);vertex(p,datum+h,tint,u,1);
  }
  function ring(x,z,r,n) {
    const row=[];
    for (let i=0;i<n;i++) {
      const theta=(2*i+1)*pi/n;
      row.push(xy(x+r*Math.cos(theta),z+r*Math.sin(theta)));
    }
    return row;
  }
  function profile(x,z,n,courses,cap=false) {
    let row;
    courses.forEach(([h,r,color],k)=>{
      const next=ring(x,z,r,n);
      if (row) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(row[i],row[j],datum+courses[k-1][0],datum+h,color,next[j],next[i]);
      }
      row=next;
    });
    if (cap) slab(row,datum+courses.at(-1)[0],cap);
  }

  // The four nested lips of the terminal arch in Arnold 72. Section
  // samples give the radius and the distance back from the end terrace.
  const terminal=[[7.44,.18],[7.49,.37],[7.67,.37],[7.71,.23],
    [7.91,.23],[7.95,.1],[8.17,.1],[8.21,.82]];
  function arch(x,z,r,y,spring,depth,trim,door=false,section=null) {
    const steps=light?7:11;
    const m=section?(light?16:28):r<.9?(light?3:5):steps;
    // A recessed fanlight, keystone and projecting archivolt.
    const point=(i,w,f)=>[x+Math.cos(i*pi/m)*w,f,spring+Math.sin(i*pi/m)*w];
    glass(x-r,x+r,z+depth,y,spring,door,door?'#805a42':'#676c69');
    for(const s of signs) {
      const u=x+s*r;
      strip(xy(u,s<0?z:z+depth),xy(u,s<0?z+depth:z),datum+y,datum+spring,shade);
      panel(s<0?u-trim:u,s<0?u:u+trim,z,y,spring,wall);
      const outer=u+s*trim, back=z+depth+.12;
      strip(xy(outer,s<0?back:z),xy(outer,s<0?z:back),datum+y,datum+spring,cream);
      if(!light) panel(u-trim*1.48,u+trim*1.48,z-.05,spring-.14,spring+.12,white);
    }
    for(let i=0;i<m;i++) {
      const p=point(i,r,z), q=point(i+1,r,z);
      const a=point(i,r,z+depth), b=point(i+1,r,z+depth);
      face(dark,[x,z+depth,spring],a,b);
      face(shade,p,q,b,a);
      face(i===(m-1)/2?cream:white,q,p,point(i,r+trim,z),point(i+1,r+trim,z));
      if(section) {
        for(let k=1;k<section.length;k++) {
          const [inner,f]=section[k-1], [outer,t]=section[k];
          face(k%2?recess:white,point(i+1,inner,f),point(i,inner,f),
            point(i,outer,t),point(i+1,outer,t));
        }
      } else {
        face(shade,point(i+1,r+trim,z),point(i,r+trim,z),
          point(i,r+trim,z+depth+.12),point(i+1,r+trim,z+depth+.12));
      }
    }
  }
  function courses(l,r,z,high,low=terrace) {
    if (light) return;
    for(let h=low+.5;h<high;h+=.49) panel(l,r,z,h-.055,h,shade);
  }
  function sill(l,r,z,h) {
    block(l,r,z,z+.85,h-.2,h+.19,wall,white);
    panel(l,r,z+.16,h-.38,h-.19,shade);
  }
  function gable(x,z,w,h,top) {
    face(cream,[x-w,z,h],[x+w,z,h],[x,z,top]);
    face(shade,[x-w*.82,z-.065,h+.26],[x+w*.82,z-.065,h+.26],[x,z-.065,top-.53]);
    face(wall,[x-w*.63,z-.094,h+.42],[x+w*.63,z-.094,h+.42],[x,z-.094,top-.93]);
    for(const s of signs) {
      const l=s<0?x-w:x, r=s<0?x:x+w;
      const a=s<0?h:top,b=s<0?top:h;
      face(white,[l,z-.17,a],[r,z-.17,b],[r,z-.17,b+.23],[l,z-.17,a+.23]);
    }
    sill(x-w,x+w,z-.18,h);
  }

  // Plate 47 shows sky between the balusters. Leave the spaces open
  // all the way to the terrace and tie each run into square end piers.
  function rail(l,r,f,y,h,bays) {
    block(l,r,f,f+.48,y,y+.17,cream,white);
    block(l,r,f-.045,f+.52,h-.17,h,wall,white);
    const span=(r-l)/bays, count=Math.round((span-.52)/.36);
    for(let j=0;j<=bays;j++) {
      const u=l+span*j;
      block(u-.28,u+.28,f-.1,f+.57,y,h+.03,wall,white);
      if(j===bays)break;
      for(let i=0;i<count;i++) {
        const v=u+.26+(span-.52)*(i+.5)/count;
        if(light) panel(v-.082,v+.082,f+.12,y+.16,h-.16,cream);
        else {
          const left=xy(v-.083,f+.11),right=xy(v+.083,f+.11);
          strip(left,right,datum+y+.16,datum+h-.16,wall);
          strip(right,xy(v+.083,f+.34),datum+y+.16,datum+h-.16,shade);
          strip(xy(v-.083,f+.34),left,datum+y+.16,datum+h-.16,cream);
          panel(v-.117,v+.117,f+.075,y+.26,y+.48,white);
        }
      }
    }
  }

  // The straight north bank clears both east corners of the terrace.
  shell(hall.pts,base,terrace,shade,cream);
  shell(north.pts,base,terrace-.018,shade,cream);
  // Sink the south flight into the four-foot terrace, entirely inside
  // its traced outline. The old treads started on top of the terrace.
  const stairLeft=58.56, stairRight=80.22, toe=-21.268, threshold=-19.33;
  const run=(threshold-toe)/7;
  const outlineSouth=south.pts.slice();
  outlineSouth.splice(5,0,xy(stairLeft,toe),xy(stairLeft,threshold),
    xy(stairRight,threshold),xy(stairRight,toe));
  shell(outlineSouth,base,terrace,shade,cream);
  for(let i=0;i<7;i++) {
    const front=toe+i*run;
    block(stairLeft,stairRight,front,front+run,
      base,terrace*(i+1)/7,cream,wall);
  }
  const outline=[[.89,.96],[W-.89,.96],[W-.89,D-.96],[.89,D-.96]];
  const plan=pts=>pts.map(p=>xy(...p));
  const ledge=eave-1.2;
  shell(plan(outline),terrace-.03,ledge,cream,slate);
  // Keep the cornice behind the two recessed terminal fanlights.
  shell(plan(outline.map(([x,z])=>[x,z+(z<D/2?-.39:.39)])),ledge-.52,ledge,wall,slate);
  const belt=[[2.15,4.45],[W-2.15,4.45],[W-2.15,D-4.45],[2.15,D-4.45]];
  shell(plan(belt),ledge-.07,end+.39,wall,slate);
  // A glazed monitor runs behind the small round-headed clerestory.
  const mid=24.45, half=10.71;
  block(.81,W-.81,mid-half,mid+half,terrace,19.2,cream,slate);
  for (const s of signs) {
    const z=mid+s*half;
    const l=s<0?.75:W-.75,r=s<0?W-.75:.75;
    face(slate,[l,z,19.2],[r,z,19.2],[r,mid,22.73],[l,mid,22.73]);
    for(let j=0;j<18;j++){
      const u=l+(j+.19)*(r-l)/18, v=l+(j+.82)*(r-l)/18;
      face(blue,[u,z-s*2.7,20.15],[v,z-s*2.7,20.15],[v,mid+s*.9,22.53],[u,mid+s*.9,22.53]);
      if(!light) for(let k=0;k<4;k++) {
        const a=u+(v-u)*k/4;
        face(lead,[a,z-s*2.7,20.19],[a-s*.12,z-s*2.7,20.19],
          [a-s*.12,mid+s*.9,22.57],[a,mid+s*.9,22.57]);
      }
    }
  }

  for (side of [0,2]) {
    const front=side===0;
    const stop=front?50.99:W-80;
    const ranges=[[1.6,stop],[front?87.16:W-56.12,W-1.6]];
    for(const [l,r] of ranges){
      const n=Math.round((r-l)/6.45), w=(r-l)/n;
      for(let i=0;i<n;i++){
        const x=l+(i+.5)*w;
        arch(x,.34,w*.374,terrace+.68,8.06,.52,.32);
        panel(x-w*.4,x+w*.4,.29,7.81,8.14,wall);
        if(!light) {
          panel(x-.12,x+.12,.68,terrace+.62,8.11,cream);
          panel(x-w*.37,x+w*.37,.61,6.27,6.55,wall);
          panel(x-w*.5,x-w*.453,.58,terrace,8.03,shade);
        }
      }
      sill(l,r,.20,2.07);
      sill(l,r,.19,12.63);
      rail(l,r,.44,ledge,eave,n);
      // Two oval lights turn each end of the upper gallery in Shepp.
      const start=l<2?l+6.7:l, last=r>W-2?r-6.7:r;
      const count=Math.round((last-start)/2.14);
      for(let i=0;i<count;i++){
        const x=start+(i+.5)*(last-start)/count;
        arch(x,4.08,.59,14.47,15.42,.31,.13);
      }
      for(let k=0;k<2;k++) oculus(l<2?l+2.24+2.74*k:r-2.24-2.74*k,4.06,1.04);
      panel(l,r,4.02,16.29,16.57,white);
    }
  }
  function oculus(u,z,width) {
    const m=light?8:12;
    const oval=(j,r)=>[u+width*r*Math.cos(j*2*pi/m),z,15.36+.66*r*Math.sin(j*2*pi/m)];
    for(let j=0;j<m;j++) {
      face(dark,[u,z,15.36],oval(j,1),oval(j+1,1));
      face(shade,oval(j+1,1),oval(j,1),oval(j,1.22),oval(j+1,1.22));
    }
  }
  for (side of [1,3]) {
    const x=side===1?mid:D-mid, w=half;
    // Paired stepped surrounds of the terminal arches and deep pediments.
    gable(x,.51,w+.11,19.18,22.73);
    arch(x,.18,6.9,terrace,8.6,.58,.54,true,terminal);
    block(x-6.91,x+6.91,.12,.79,7.93,8.68,wall,white);
    for(const s of signs) {
      const u=x+s*7.38;
      block(u-.46,u+.46,.11,.78,terrace,8.66,cream);
      courses(u-.46,u+.46,.08,8.62);
      block(u-.58,u+.58,.07,.81,8.33,8.72,wall,white);
    }
    if(!light) {
      for(let j=-2;j<=2;j++) block(x+2.75*j-.18,x+2.75*j+.18,.15,.77,terrace,8.1,wall);
      for(let j=1;j<12;j++) {
        const p=k=>[x+6.81*Math.cos(pi*k/12),.24,8.6+6.81*Math.sin(pi*k/12)];
        face(shade,[x,.24,8.6],p(j-.04),p(j+.04));
      }
    }
    for(const s of signs){
      arch(x+s*9.04,.25,1.22,terrace+.11,8.83,.44,.25);
    }
    for(const s of signs) {
      const left=s<0?1.2:x+w+.54, right=s<0?x-w-.54:D-1.2;
      rail(left,right,.52,ledge,eave,2);
      // The short gallery starts 4.45 m back from the long wall.
      // Keep the four ovals over solid masonry on each side.
      for(let i=0;i<4;i++){
        const u=5.64+2.26*i;
        oculus(s<0?u:D-u,1.87,.85);
      }
    }
    for (let i=0;i<8;i++) {
      const u=4.11+6.11*i;
      if (Math.abs(u-x)<w)continue;
      arch(u,.26,2.35,terrace+.63,8.21,.56,.32);
    }
  }
  // The three recessed doors and triple windows align with three
  // semicircular openings. The projecting turrets have shallow cupolas.
  side=0;
  const axis=69.39;
  block(52.43,86.35,-19.25,1.01,terrace-.11,20.33,cream,slate);
  block(53.13,85.65,-16.7,1.01,20.33,parapet,cream,slate);
  for(side of [1,3]) {
    const f=side===1?W-86.35:52.43;
    rail(side===1?-14:D,side===1?0:D+14,f,20.33,parapet,3);
  }
  side=0;
  rail(58.72,80.06,-19.48,20.33,parapet,4);
  for (const [h,top,tint] of [[8.22,8.58,white],[13.7,14.19,wall],[19.5,19.83,shade],[19.83,20.33,wall]]) {
    block(51.94,86.88,-19.59,.91,h,top,tint);
  }
  courses(52.43,86.35,-19.29,13.69);
  // Shallow frieze, dentils and cornice above the three lunettes.
  block(58.46,80.32,-19.52,-19.2,18.05,18.22,wall,white);
  if(!light) for(let j=0;j<52;j++) {
    const u=58.79+j*.415;
    block(u-.115,u+.115,-19.56,-19.22,19.27,19.52,wall);
  }
  for(let j=-1;j<=1;j++) {
    const x=axis+j*6.86;
    arch(x,-20.33,2.19,terrace,5.55,.94,.47,true);
    if(!light) {
      for(const s of signs) {
        const u=x+s*2.96;
        panel(u-.21,u+.21,-19.51,8.53,13.62,wall);
        panel(u-.34,u+.34,-19.61,10.88,11.32,white);
      }
    }
    arch(x,-19.84,2.72,14.18,14.52,.49,.38);
    for(const sign of signs) {
      const u=x+sign*2.425;
      block(u-.285,u+.285,-20.36,-19.33,.59,1.51,wall,cream);
    }
    if(!light) {
      // Shaded vertical glazing bars below each semicircular head.
      for(let i=-2;i<=2;i++) {
        const u=x+i*.86;
        panel(u-.052,u+.052,-19.41,14.24,14.52+Math.sqrt(2.64**2-(i*.86)**2),lead);
      }
      for(const u of [x-1.06,x,x+1.06]) panel(u-.056,u+.056,-19.48,terrace,5.55,recess);
      panel(x-2.18,x+2.18,-19.5,4.42,4.6,recess);
    }
    for(let i=-1;i<=1;i++) {
      const u=x+i*1.53;
      glass(u-.57,u+.57,-19.43,8.65,13.11,false,'#4d4b48');
    }
    // The pale jambs and paired dividing piers stand clear of the sash.
    for(const s of signs) {
      const u=x+s*.765;
      panel(x+s*2.27-.1,x+s*2.27+.1,-19.51,8.65,13.12,wall);
      block(u-.127,u+.127,-19.68,-19.24,8.58,13.11,white);
      if(!light) {
        block(u-.19,u+.19,-19.72,-19.24,12.88,13.11,wall,white);
        block(u-.18,u+.18,-19.71,-19.24,8.58,8.77,wall,white);
      }
    }
    sill(x-2.46,x+2.46,-20.03,13.28);
  }

  // Plate 47 shows carved spandrels and a repeating band over the
  // lunettes. Model the branching masses in relief. The smaller motifs
  // and the exact carving are unresolved in the photograph.
  function relief(u,y,dx,dy,w) {
    const scale=w/Math.hypot(dx,dy);
    const p=(t,k)=>[u+dx*t-dy*k*scale,-19.24,y+dy*t+dx*k*scale];
    const ridge=[u+dx*.61,-19.45,y+dy*.61];
    const outline=[p(0,0),p(.56,-1),p(.87,-.72),p(1,0),p(.87,.72),p(.56,1)];
    if(!light) {
      outline.splice(1,0,p(.32,-.39));
      outline.push(p(.32,.39));
    }
    const tints=light?[shade,cream,wall,white,wall,cream]
      :[cream,shade,cream,wall,white,wall,white,cream];
    outline.forEach((a,i)=>face(tints[i],a,outline[(i+1)%outline.length],ridge));
  }
  for(const j of [-3,-1,1,3]) {
    const u=axis+j*3.43;
    panel(u-.22,u+.22,-19.36,14.19,15.55,wall);
    block(u-.36,u+.36,-19.58,-19.24,15.39,15.57,cream,white);
    relief(u,15.53,0,2.37,.34);
    for(const s of signs) {
      if(j*s===3) continue; // The outer spandrels end at the turrets.
      relief(u,15.57,s*1.75,2.32,.33);
      if(!light) {
        relief(u+s*.18,15.7,s*1.24,1.53,.18);
        relief(u+s*.27,16.39,s*.35,1.49,.17);
        relief(u+s*1.17,17.19,s*1.05,.56,.14);
      }
    }
  }
  for(let j=-9;j<=9;j++) {
    const u=axis+j*1.09;
    relief(u,18.31,0,.86,.31);
    if(!light) for(const s of signs) relief(u,18.44,s*.53,.55,.13);
  }
  // The enlargement of plate 47 resolves three words above the
  // triple windows. Letter positions use (east, height, depth).
  block(59.21,79.57,-19.91,-19.24,13.48,14.18,wall,white);
  const titleFace=(tint,...pts)=>face(tint,...pts.map(([u,h,v])=>[u,v,h]));
  lettering(titleFace,'ILLINOIS    STATE    BUILDING',axis,13.62,-19.95,9.18,.36,dark,'block');

  function turret(x,z) {
    block(x-3.18,x+3.18,z-3.11,z+3.11,terrace,21.96,wall);
    block(x-3.39,x+3.39,z-3.34,z+3.34,13.16,13.82,cream);
    block(x-3.53,x+3.53,z-3.51,z+3.51,21.58,22.19,wall);
    const u=x,v=z;
    for(side of [0,1,3]){
      const center=side===0?u:side===1?v:D-v;
      const f=(side===0?v:side===1?W-u:u)-(side===0?3.24:3.18);
      courses(center-3.08,center+3.08,f-.021,13.21);
      for(const h of [2.9,9.1]){
        glass(center-.88,center+.88,f-.06,h,h+3.26,false,'#6b6255');
        block(center-1.01,center+1.01,f-.22,f+.12,h-.13,h,wall,white);
        if(!light) {
          panel(center-.039,center+.039,f-.09,h,h+3.26,lead);
          panel(center-.88,center+.88,f-.09,h+1.56,h+1.66,lead);
        }
      }
      // The east turret in plate 47 has a partly lowered striped
      // canvas blind. Keep the lower panes exposed under the valance.
      if(side===0 && x>axis) {
        const count=light?16:32, edge=f-.41;
        for(let i=0;i<count;i++) {
          const l=center-.91+1.82*i/count, r=center-.91+1.82*(i+1)/count;
          const tint=i%2?'#c4b28e':white;
          face(tint,[l,edge,10.06],[r,edge,10.06],[r,f-.12,12.36],[l,f-.12,12.36]);
          panel(l,r,edge,9.92,10.06,i%2?shade:cream);
        }
        block(center-.97,center+.97,f-.22,f,12.35,12.48,recess,wall);
        for(const s of signs) {
          const u=center+s*.88;
          strip(xy(u,f-.09),xy(u,edge),datum+10,datum+10.06,lead);
        }
      }
      arch(center,f-.27,1.11,14.5,18.22,.25,.29);
      block(center-2.58,center+2.58,f-.79,f+.14,13.58,13.83,wall,white);
      rail(center-2.22,center+2.22,f-.68,13.82,15.04,1);
      gable(center,f-.10,2.23,19.81,21.37);
      if(!light) {
        // Two hanging swags beneath the turret cornice.
        for(const sign of signs) {
          const swag=(j,dh)=>[center+sign*.87+.78*Math.cos(j*pi/6),f-.11,21.55-.5*Math.sin(j*pi/6)+dh];
          for(let j=0;j<6;j++)face(shade,swag(j+1,0),swag(j,0),swag(j,.13),swag(j+1,.13));
        }
        panel(center-.052,center+.052,f-.11,14.98,18.3,lead);
        for(let j=1;j<4;j++)panel(center-1.09,center+1.09,f-.1,15+j*.81,15.08+j*.81,lead);
        for(const s of signs) {
          const x0=center+s*2.54;
          panel(x0-.26,x0+.26,f-.08,13.76,21.59,white);
          panel(x0-.36,x0+.36,f-.11,20.78,21.21,shade);
        }
      }
    }
    side=0;
    // Bell-shaped caps, a projecting lip and a narrow stem under
    // the urn, visible above the triangular window pediments.
    // T-4576. Sixteen sides (eight in Light) showed their corners against the sky and the
    // bell broke at each measured point: more sides, and a curve through the bell's four.
    profile(x,z,light?12:24,[[22.1,3.05],[22.91,3.41,cream],[23.12,3.59,white],
      [23.28,3.57,lead],...smoothProfile([[23.86,3.08,cream],[25.49,2.56,wall],[26.14,2.18,wall],
        [26.61,1.27,cream]],light?2:4),[26.74,.86,lead],[26.99,.6,cream],[27.17,.21,shade],
      [27.39,.21,bronze],[27.76,.46,bronze],[28.21,.48,shade],
      [28.26,.56,bronze],[28.42,.56,bronze]],bronze);
  }
  // Staffs are bare here, as in Arnold. Keep them below the corner urns.
  for(let i=0;i<5;i++) {
    const x=axis+(i-2)*5.335;
    profile(x,-19.24,4,[[21.6,.22],[22.36,.19,white],[22.67,.085,bronze],[27.18,.061,lead]]);
  }
  for(let i=0;i<3;i++){
    for(const x of [52.67,86.11])profile(x,-14+14*i/3,4,[[21.67,.11],[26.61,.064,lead]]);
    for(const x of [12.6+14.47*i,W-12.6-14.47*i])profile(x,.68,4,[[14.2,.094],[20.61,.056,lead]]);
  }
  turret(55.39,-17.57);
  turret(83.39,-17.57);
  for(side of [1,3]){
    const f=side===1?W-86.35:52.43;
    for(const j of [-10,-4]){
      const x=side===1?j:D-j;
      arch(x,f-.27,2.15,14.24,14.49,.19,.31);
      for(let i=-1;i<=1;i++) {
        const u=x+1.51*i;
        glass(u-.58,u+.58,f-.09,8.72,13.16,false,'#4d4b48');
        if(!light) panel(u-.7,u-.6,f-.15,8.64,13.18,white);
      }
      sill(x-2.45,x+2.45,f-.41,13.41);
      for(const s of signs) {
        glass(x+s*.81-.53,x+s*.81+.53,f-.09,2.74,6.24);
      }
    }
    courses(side===1?-14:D,side===1?0:D+14,f-.04,13.16);
  }
  side=0;
  for (const s of signs) {
    const l=s<0?52.43:axis,r=s<0?axis:86.37;
    const a=s<0?parapet:23.77,b=s<0?23.77:parapet;
    face(slate,[l,-16.7,a],[r,-16.7,b],[r,16.9,b],[l,16.9,a]);
    face(shade,[l,-16.7,parapet],[r,-16.7,parapet],[axis,-16.7,23.77]);
  }
  side=2;
  const back=W-68.2;
  block(back-11.62,back+11.62,-12.7,1,terrace,15,wall,slate);
  for(let j=-1;j<=1;j++)arch(back+j*6.41,-13.38,2.38,terrace,8.35,.54,.42,true);
  gable(back,-13.06,11.72,14.87,18.54);
  for(const s of signs) {
    const l=s<0?back-11.72:back, r=s<0?back:back+11.72;
    const a=s<0?14.91:18.59,b=s<0?18.59:14.91;
    face(slate,[l,-13.03,a],[r,-13.03,b],[r,3,b],[l,3,a]);
  }

  // Flinn gives 72 ft across the dome proper and the 80 ft lookout,
  // 175 ft lantern and 200 ft total. Arnold shows paired columns and
  // radial metal ribs returning in a much smaller glazed crown.
  side=0;
  const x=69.09,z=24.22, lookout=24.384, cap=rotunda.height_m, top=lantern.height_m;
  const stations=16, n=light?16:32;
  const polar=(a,r)=>[x+r*Math.cos(a),z+r*Math.sin(a)];
  const at=(a,r,h)=>[...polar(a,r),h];
  // Course changes at the two horizontal glazing bars, the eaves of
  // the smaller cap and the pale band under the dark panels (plate 47).
  const ribs=[[41.74,10.97],[43.7,10.86],[44.04,10.83,cream],[46.53,10.47],
    [48.17,9.93],[48.49,9.79,cream],[49.98,8.86],[50.12,9.17,lead],
    [50.39,9.19,wall],[50.52,8.43,shade],[52.45,5.48],[cap,2.02]];
  profile(x,z,n,[[17.46,13.32],[lookout-.45,13.32,wall],[lookout,13.56,white],
    [lookout+.24,13.17,shade],[26.22,12.01,slate],[26.48,11.84,lead],
    [26.85,10.96,wall],[27.04,11.28,white],[29.81,10.75,cream],[30.12,11.37,shade],
    [30.53,11.41,white],[30.82,10.06,wall],[37.88,10.06,dark],
    [38.17,11.31,shade],[38.72,11.56,white],[39.26,11.84,wall],[39.44,10.98,lead],
    [41.12,10.96,cream],[41.25,11.15,lead],[41.49,11.15,wall],
    [41.74,10.97,shade],...ribs.slice(1).map(([h,r,color])=>[h,r,color??(h>50.6?blue:slate)])]);

  // Each round-headed opening sits behind a pair of columns. Reuse the
  // arch and transom at the smaller scale of the crowning lantern.
  function lightBay(a,r,y,spring,half) {
    const unit=r*half;
    const point=(dx,h,d=0)=>at(a+dx*half,r+d*unit,h);
    const arc=(j,k)=>point(k*Math.cos(pi*j/6),spring+unit*k*Math.sin(pi*j/6),.08);
    face(recess,point(-1,y),point(1,y),point(1,spring),point(-1,spring));
    for(let j=0;j<6;j++) {
      face(dark,point(0,spring,.08),arc(j,1),arc(j+1,1));
      face(cream,arc(j+1,1),arc(j,1),arc(j,1.18),arc(j+1,1.18));
    }
    const bar=(l,u,lo,hi,depth,paint)=>face(paint,point(l,lo,depth),point(u,lo,depth),
      point(u,hi,depth),point(l,hi,depth));
    bar(-.76,.76,y+.25*unit,spring-.26*unit,.05,'#777e7e');
    bar(-1.08,1.08,spring-.18*unit,spring+.04*unit,.14,cream);
    if(!light) {
      bar(-.06,.06,y+.19*unit,spring,.11,lead);
      for(const t of [.35,.7]) {
        const h=y+(spring-y)*t;
        bar(-.78,.78,h,h+.1*unit,.12,lead);
      }
    }
  }

  for(let i=0;i<stations;i++) {
    const a=i*2*pi/stations;
    const b=a+pi/stations;
    lightBay(b,10.23,31.06,35.93,.099);
    for (const delta of [-.045,.045]) {
      const [u,v]=polar(a+delta,10.57);
      profile(u,v,light?4:6,light?[[30.54,.38],[37.4,.32,wall],[38.13,.52,cream]]:
        [[30.54,.46],[31.09,.45,white],[31.24,.32,cream],[37.2,.28,wall],
          [37.87,.5,cream],[38.1,.45,white]]);
    }
    // The radiating ribs lap the roof and project past the curved
    // glazing. Stop at the cornice and restart above the lip.
    for (let j=1;j<ribs.length;j++) {
      const [low,r]=ribs[j-1], [high,s]=ribs[j];
      if(high>49.98 && high<=50.52) continue;
      const edge=(sign,rad,h,d)=>at(a+sign*.032,rad+d,h);
      const outer=(sign,rad,h)=>edge(sign,rad,h,.16);
      face(wall,outer(-1,r,low),outer(1,r,low),outer(1,s,high),outer(-1,s,high));
      if(!light) {
        face(shade,outer(1,r,low),edge(1,r,low,-.12),edge(1,s,high,-.12),outer(1,s,high));
        face(shade,outer(-1,s,high),edge(-1,s,high,-.12),edge(-1,r,low,-.12),outer(-1,r,low));
      }
    }
    // Dark drop ornaments and small bosses in line with the ribs.
    const drop=(offset,y)=>at(a+offset,11.08,y);
    face(bronze,drop(0,39.57),drop(.041,40.17),drop(0,41.13),drop(-.041,40.17));
    if(!light) {
      for(const h of [27.43,28.35,29.22]) {
        const a0=(c,k)=>at(b+c,11.14,k);
        face(shade,a0(-.19,h),a0(0,h),a0(0,h+.077),a0(-.19,h+.077));
        face(shade,a0(0,h),a0(.19,h),a0(.19,h+.077),a0(0,h+.077));
      }
      profile(...polar(a,11.02),5,[[41.06,.22],[41.55,.35,bronze],[42.51,.18,lead],[42.83,.27,shade]]);
    }
  }
  profile(x,z,16,[[cap-.14,2.16],[cap+.19,2.22,cream],[cap+.38,1.76,lead],
    [54.21,1.77,slate],[54.34,1.99,wall],[54.53,1.99,lead],[54.68,1.65,bronze],
    [57.72,1.65,dark],[57.91,2.2,bronze],[58.19,2.27,lead],[58.38,1.95,wall],
    [59.65,1.56,slate],[60.12,.9,lead],[60.27,.41,bronze],[60.52,.25,lead],
    [60.7,.38,bronze],[top,.16,bronze]],bronze);
  for(let i=0;i<8;i++) {
    const a=i*pi/4;
    lightBay(a+pi/8,1.73,54.76,56.61,.232);
    profile(...polar(a,1.71),5,[[54.48,.19],[57.39,.15,shade],[57.87,.23,bronze]]);
  }
  // The flagstaff above the lantern appears bare in the lawn photograph.
  profile(x,z,5,[[top-.18,.102],[top+9.48,.068,lead]],bronze);
}
