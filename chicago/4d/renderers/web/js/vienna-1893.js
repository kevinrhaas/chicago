// SPDX-License-Identifier: GPL-3.0-or-later
// Old Vienna, Austrian Village, Midway no. 7. Official Views 106–108
// and 109, Graham's colour view and the detailed Midway plan.
// Local x follows the photographed face left to right, z runs into the lot.
import { lettering } from './fair-signs-1893.js';

export function drawVienna(record,datum,bottom,{light,vertex,strip}) {
  // Additional gate collision polygons are represented by the arch below.
  const [west,south,east]=record.parts;
  const {sin,cos,PI,hypot}=Math, low=bottom-datum;
  const shadow='#382e2c', oak='#654437', beam='#77503c', brass='#c29349';
  const soot='#292723', tile=east.roof, ridge='#72372c', cap='#845041';
  const paper='#ffeacd', chalk='#ead8ae', lime='#d9bd94';
  const ash='#b9a489', rust='#a35039', green='#44534a';
  const ashlar=['#ad947c','#aa9076','#a18a74','#ad957b','#a28c78'];
  const plaster=[east.wall,'#d2ad79','#e6cf9e','#ce9d75','#f2d495','#d7c9a7'];
  const sides=[-1,1];
  const dist=(p,q)=>hypot(q[0]-p[0],q[1]-p[1]);

  function frame(a,b,d,offset=0) {
    const L=dist(a,b),D=dist(a,d);
    const xy=(x,z)=>[a[0]+(b[0]-a[0])*(x+offset)/L+(d[0]-a[0])*z/D,
      a[1]+(b[1]-a[1])*(x+offset)/L+(d[1]-a[1])*z/D];
    const at=([x,y,z],t,u,v)=>vertex(xy(x,z),datum+y,t,u,v);
    function face(t,p,q,r,s) {
      at(p,t); at(q,t); at(r,t);
      if (s) { at(p,t); at(r,t); at(s,t); }
    }
    function panel(l,r,z,y,h,t) {
      strip(xy(l,z),xy(r,z),datum+y,datum+h,t);
    }
    function walls(l,r,z,b,y,h,t) {
      panel(l,r,z,y,h,t);
      panel(r,l,b,y,h,t);
      strip(xy(r,z),xy(r,b),datum+y,datum+h,t);
      strip(xy(l,b),xy(l,z),datum+y,datum+h,t);
    }
    function box(l,r,z,b,y,h,t) {
      walls(l,r,z,b,y,h,t);
      face(t,[l,h,z],[r,h,z],[r,h,b],[l,h,b]);
      if (y>0) face(t,[l,y,b],[r,y,b],[r,y,z],[l,y,z]);
    }
    function stroke(u,v,x,y,z,w,t) {
      const k=w*.5/hypot(x-u,y-v), j=k*(y-v), i=k*(u-x);
      face(t,[u+j,v+i,z],[x+j,y+i,z],[x-j,y-i,z],[u-j,v-i,z]);
    }
    // Profile of a clipped gable. The ridge may follow either axis.
    function hip(l,r,z,b,y,h,cut,t,across=false) {
      const dx=across?cut:(r-l)*.5,dz=across?(b-z)*.5:cut;
      const p=[l,y,z],q=[r,y,z],u=[r,y,b],v=[l,y,b];
      const s=[l+dx,h,z+dz],a=[r-dx,h,b-dz];
      if (across) {
        face(t,p,q,a,s); face(t,q,u,a);
        face(t,u,v,s,a); face(t,v,p,s);
      } else {
        face(t,p,q,s); face(t,q,u,a,s);
        face(t,u,v,a); face(t,v,p,s,a);
      }
    }
    function window(x,z,w,y,h,door=false,trim=false) {
      const l=x-w*.5,r=x+w*.5;
      const u=(door?113:1)/256,v=u+109/256,t=door?'#b98058':'#b8b7a0';
      const a=[l,y,z],b=[r,y,z],p=[r,h,z],q=[l,h,z];
      at(a,t,u,0); at(b,t,v,0); at(p,t,v,1);
      at(a,t,u,0); at(p,t,v,1); at(q,t,u,1);
      if (trim) {
        panel(l-.108,r+.108,z+.018,y-.096,h+.116,oak);
        panel(l-.161,r+.161,z-.041,y-.118,y+.031,chalk);
        if (!door) panel(x-.032,x+.032,z-.023,y,h,beam);
      }
    }
    function top(x,z,y,h,r1,r2,t,n=8) {
      const p=(i,r)=>xy(x+r*cos(i*PI*2/n),z+r*sin(i*PI*2/n));
      for (let i=0;i<n;i++) strip(p(i,r1),p(i+1,r1),datum+y,datum+h,t,p(i+1,r2),p(i,r2));
    }
    function chimney(x,z,y,h,t) {
      walls(x-.307,x+.307,z-.253,z+.253,y,h-.27,t);
      box(x-.37,x+.37,z-.324,z+.324,h-.311,h,cap);
      if (!light) {
        panel(x-.309,x+.309,z-.281,h-.587,h-.501,ash);
        for (const d of sides) panel(x+d*.132-.058,x+d*.132+.058,z-.289,h-.436,h-.322,shadow);
      }
    }
    return {L,D,xy,at,face,panel,walls,box,stroke,window,hip,top,chimney};
  }

  // The left wall bill in plate 106 uses a broken script. These are pen
  // paths drawn for that text, in a grid with 8-unit bodies, 13-unit
  // ascenders and up to 3 units below the baseline.
  function fraktur(f,text,x,y,z,w,h) {
    const normal=[[1,7,2,8,3,7,3,1,4,0]];
    const bowl=[2,7,5,8,7,7,7,1,4,0,2,1,2,7];
    const a=[[2,6,4,8,7,7,7,1,8,0],[7,6,2,4,2,1,4,0,7,2]];
    const paths={
      A:[[1,9,1,11,3,13,6,13,11,10,11,1,12,0],[2,1,4,0,6,2,6,12],[3,6,11,6]],
      B:[[1,11,3,13,8,12,10,10,6,7,10,5,10,2,7,0,2,1,4,3,4,11],[4,6,7,7]],
      F:[[1,9,2,12,6,13,10,12,8,11],[4,11,7,7,7,2,5,0,2,1,1,3],[3,6,9,7]],
      H:[[2,11,5,13,3,9,5,6,4,2,1,0,1,2],[5,6,8,10,9,8,9,4,6,0,7,-2]],
      E:[[10,11,7,13,3,12,1,8,1,4,4,1,8,0,11,2],[6,12,4,9,6,4,4,1],[5,7,10,8]],
      G:[[10,10,8,13,5,13,2,10,1,7,2,3,5,0,9,0,12,3,12,6,11,8,7,7],[7,12,5,9,7,4,5,1],[9,7,9,1]],
      J:[[2,9,1,11,3,13,7,13,11,12,9,10,9,3,6,0,2,0,1,2,3,4,5,3],[6,12,6,4]],
      S:[[11,11,8,13,4,13,2,11,2,9,5,7,9,6,11,4,11,2,8,0,4,0,1,2,2,4,4,4],[6,13,4,10,6,8],[6,6,8,4,6,1]],
      W:[[1,11,2,13,5,13,7,11,5,6,5,4,8,0,11,4,10,10,12,12,13,11],
        [11,4,15,0,18,4,18,9,16,11,18,13,20,12],[1,6,5,7]],
      a,ä:[...a,[3,10,4,11],[6,10,7,11]],
      b:[[4,13,2,11,2,1,5,0,8,2,8,7,6,8,2,6]],
      c:[[7,6,5,8,2,7,2,1,5,0,7,2]],
      d:[[2,12,4,13,8,9,8,1,5,0,2,1,2,7,6,8,8,7]],
      e:[[2,4,7,6,5,8,2,7,2,1,5,0,7,1]],
      g:[bowl,[7,2,8,-1,6,-3,3,-3,1,-2,3,-1]],
      h:[[4,13,2,11,2,1,3,0],[2,6,6,8,8,7,8,1,6,-2,4,-3]],
      i:[...normal,[2,10,3,11,4,10,3,9,2,10]],
      k:[[4,13,2,11,2,1,3,0],[2,6,6,8,8,7,3,4,6,4,8,1,9,0]],
      l:[[4,13,2,11,2,1,4,0,5,1]],
      n:[...normal,[3,6,6,8,8,7,8,1,9,0]],
      o:[bowl],
      r:[...normal,[3,6,6,8,8,6]],
      s:[[8,7,5,8,2,6,2,5,7,3,7,1,4,0,1,1],[2,1,7,7]],
      t:[[4,11,3,9,3,1,5,0,7,2],[1,7,7,7]],
      u:[...normal,[4,0,8,2],[7,8,8,7,8,1,9,0]],
      v:[...normal,[4,0,8,2,8,7,6,8]],
      ß:[[1,-2,2,0,2,11,5,13,8,12,8,10,5,7,8,6,9,2,6,0,4,1]],
      '-':[[1,5,5,5]], '.':[[1,1,2,0,3,1,2,2,1,1]],
      ':':[[1,1,2,0,3,1,2,2,1,1],[1,5,2,4,3,5,2,6,1,5]],
      ' ':[],
    };
    const width=c=>({A:14,E:13,G:14,J:13,S:13,W:22,i:6,l:6,e:9,c:9,t:9,' ':6,'.':5,':':5,'-':6}[c]||11);
    const sx=w/[...text].reduce((n,c)=>n+width(c),0),sy=h/13;
    let left=x-w/2;
    for (const c of text) {
      for (const path of paths[c]) for (let k=2;k<path.length;k+=2) {
        const a=path[k-2],b=path[k-1],u=path[k],v=path[k+1];
        const dx=u-a,dy=v-b;
        const weight=.32+.77*Math.abs(dy)/hypot(dx,dy);
        const s=weight/hypot(dx,dy),j=dy*s,i=-dx*s;
        const p=(l,t,d)=>[left+(l+d*j)*sx,y+(t+d*i)*sy,z];
        f.face(soot,p(a,b,1),p(u,v,1),p(u,v,-1),p(a,b,-1));
      }
      left+=sx*width(c);
    }
  }

  // Scrolls and shaded turnover at the edges of the painted cloth.
  function flourish(f,x,y,z,rx,ry,d) {
    const p=(t,w)=> {
      const curve=PI*(.19+t*2.44),r=1.03-.82*t+w;
      return [x+d*rx*r*cos(curve),y+ry*r*sin(curve),z];
    };
    const n=light?9:18;
    for (let i=0;i<n;i++) {
      const a=i/n,b=(i+1)/n;
      const q=[p(a,-.17),p(a,.124),p(b,.124),p(b,-.17)];
      f.face(i<n*.47?ash:oak,...(d<0?q.reverse():q));
    }
  }

  function altWien(f,c) {
    const {panel,face}=f;
    const sheet='#f0e2c9';
    // The irregular cut edges expand at the middle and curl at the foot.
    const ends=[[.791,1.373],[.984,1.654],[1.354,1.598],[1.753,1.483],
      [2.059,1.583],[2.412,1.727],[2.687,1.642],[2.837,1.493],
      [3.163,1.652],[3.49,1.467],[3.797,1.277],[4.142,1.221]];
    for (let i=1;i<ends.length;i++) {
      const [a,r]=ends[i-1],[b,s]=ends[i];
      face(sheet,[c-r,a,.047],[c+r,a,.047],[c+s,b,.047],[c-s,b,.047]);
    }
    for (const d of sides) {
      flourish(f,c+d*1.414,3.824,.038,.324,.229,-d);
      flourish(f,c+d*1.586,1.017,.038,.277,.303,d);
      flourish(f,c+d*1.067,1.614,.036,.28,.23,d);
      if (!light) {
        flourish(f,c+d*.739,1.477,.035,.343,.141,-d);
        f.stroke(c+d*1.582,1.241,c+d*1.575,2.016,.033,.048,ash);
        f.stroke(c+d*1.297,3.778,c+d*1.506,3.561,.033,.041,ash);
      }
    }
    panel(c-.658,c+.658,.038,1.754,1.781,beam);
    if (!light) {
      // The curled ribbon under the city name has a dark central fold.
      for (const d of sides) {
        const ribbon=(a,b,c,e,t)=>face(t,...(d===1?[a,b,c,e]:[e,c,b,a]));
        const p=(v,b)=>[c+d*v,b,.028];
        for (let i=0;i<7;i++) {
          const a=.74*i/7,b=.74*(i+1)/7;
          const edge=t=>1.387+.146*(1-sin(t*PI/.74));
          ribbon(p(a,edge(a)),p(b,edge(b)),p(b,edge(b)+.078),p(a,edge(a)+.078),oak);
        }
        f.stroke(c+d*.02,1.489,c+d*.02,1.76,.032,.023,shadow);
      }
    }
    fraktur(f,'Alt-Wien.',c,3.521,.022,1.987,.361);
    fraktur(f,'Wien',c,1.891,.021,1.183,.344);
    fraktur(f,'vor',c-.951,.982,.021,.509,.264);
    lettering(face,'200',c-.132,.979,.018,.744,.311,soot,'roman');
    fraktur(f,'Jahren.',c+.806,.979,.021,.908,.271);
    if (!light) {
      fraktur(f,'Eine genaue architektonische',c,3.105,.024,2.875,.307);
      fraktur(f,'Wiedergabe von Straßen u.',c,2.693,.024,2.942,.308);
      fraktur(f,'Gebäuden von:',c-.385,2.262,.024,2.178,.301);
      flourish(f,c+1.12,2.131,.031,.308,.223,1);
    }
  }

  // Plate 108 gives the English version on the opposite side of the gate.
  function englishBill(f,x) {
    const {face,panel}=f;
    const paper='#e7d5b1';
    panel(x-1.465,x+1.465,.462,.827,4.18,oak);
    panel(x-1.425,x+1.425,.441,.898,4.117,paper);
    for (const d of sides) {
      flourish(f,x+d*1.527,4.121,.407,.263,.313,d);
      flourish(f,x+d*1.216,.801,.409,.367,.267,-d);
      f.stroke(x+d*1.394,1.132,x+d*1.397,3.703,.42,.044,ash);
    }
    flourish(f,x-.148,.682,.413,.355,.28,1);
    lettering(face,'OLD VIENNA',x,3.509,.391,2.544,.386,soot,'roman');
    lettering(face,'VIENNA',x,2.018,.393,1.772,.311,soot,'roman');
    lettering(face,'200 YEARS AGO.',x,1.052,.393,2.316,.318,soot,'roman');
    if (!light) {
      lettering(face,'AN EXACT ARCHITECTURAL',x,3.087,.394,2.613,.268,soot);
      lettering(face,'REPRODUCTION OF STREETS',x,2.721,.394,2.627,.247,soot);
      lettering(face,'AND BUILDINGS OF',x-.386,2.379,.394,1.833,.231,soot);
      lettering(face,'AS IT ACTUALLY APPEARED',x,1.572,.394,2.614,.255,soot);
    }
  }

  // The double-headed eagle is an applied relief, with a breast shield
  // and outstretched pinions. Keep its outline readable in both modes.
  function arms(f) {
    const {panel,face,stroke}=f,x=.075,y=7.503;
    const ink='#534033';
    for (const s of sides) {
      const p=(u,v,z=2.273)=>[x+s*u,y+v,z];
      const plume=(a,b,c,d)=>{
        if (s===1) face(ink,a,b,c,d);
        else if (d) face(ink,d,c,b,a);
        else face(ink,c,b,a);
      };
      plume(p(0,-.518),p(1.17,.045),p(1.403,.917),p(.263,.342));
      for (let i=0;i<(light?4:8);i++) {
        const a=1-i/(light?4:8);
        plume(p(.257,a-.779,2.251),p(.851+.64*a,a*1.71-.871,2.251),p(1.185,a*1.274-.468,2.251));
      }
      for (let i=0;i<3;i++) {
        const u=i*.18;
        plume(p(.006,-.378,2.241),p(.064+u,-1.261+u,2.241),p(.243+u,-.727+u,2.241));
      }
      stroke(x+s*.093,y+.088,x+s*.297,y+.783,2.257,.183,ink);
      plume(p(.226,.626),p(.656,.661),p(.539,.863),p(.242,.896));
      if (!light) {
        panel(x+s*.351-.042,x+s*.351+.042,2.221,y+.742,y+.819,brass);
        stroke(x+s*.324,y-.344,x+s*.847,y-1.035,2.259,.081,ink);
        stroke(x+s*.682,y-1.084,x+s*1.087,y-.886,2.257,.074,ink);
        for (let i=0;i<4;i++)
          stroke(x+s*.627,y+i*.175-.297,x+s*(.955+.09*i),y+i*.262-.459,2.189,.038,brass);
      }
    }
    panel(x-.228,x+.228,2.19,y-.285,y+.175,cap);
    panel(x-.195,x+.195,2.174,y-.163,y+.094,rust);
    panel(x-.195,x+.195,2.164,y-.067,y+.019,paper);
    face(cap,[x,y-.459,2.19],[x+.228,y-.285,2.19],[x-.228,y-.285,2.19]);
  }

  function arch(f) {
    const {face,panel,walls,stroke}=f, z=2.343,b=9.083,r=1.605;
    const spring=3.824, height=4.402;
    for (const d of sides) {
      const l=d<0?-3.493:r, end=d<0?-r:3.493;
      walls(l,end,z,b,low,5.953,ashlar[2]);
      panel(l,end,z-.021,low,.46,ashlar[4]);
      if (!light) {
        for (let j=0;j<14;j++) {
          const p=l+(j%2 ? .713 : 1.177);
          for (const [i,k] of [[l,p],[p,end]]) {
            panel(i+.012,k-.013,z-.024,.464+.389*j,.83+.389*j,ashlar[(j+(i===l?1:3))%5]);
          }
        }
      }
      const key=d*2.209;
      panel(key-.287,key+.287,z-.048,5.051,5.991,ash);
      panel(key-.048,key+.048,z-.059,5.186,5.764,shadow);
      panel(key-.119,key+.119,z-.064,5.632,5.831,shadow);
    }
    const n=light?9:17;
    function curve(i,k,depth) {
      const u=i/n*2-1;
      return [u*(r+k*.622),spring+(height-spring)*(1-u*u)+k,depth];
    }
    for (let i=0;i<n;i++) {
      const p=curve(i,0,z),q=curve(i+1,0,z);
      const a=curve(i,0,b),c=curve(i+1,0,b);
      face(shadow,p,a,c,q);
      face(ashlar[3],p,q,[q[0],5.955,z],[p[0],5.955,z]);
      face(ashlar[3],c,a,[a[0],5.955,b],[c[0],5.955,b]);
      for (const depth of [z-.05,b+.052]) {
        const l=curve(i+.017,0,depth),s=curve(i+.983,0,depth);
        const u=curve(i+.017,.561,depth),v=curve(i+.983,.561,depth);
        if (depth<z) face(ashlar[i%4],l,s,v,u);
        else face(ashlar[i%4],s,l,u,v);
      }
    }
    // Short portcullis hanging inside the vault. Leave the walk through open.
    panel(-r,r,z+.35,3.374,3.481,oak);
    panel(-r,r,z+.371,3.656,3.721,oak);
    for (let j=-6;j<=6;j++) {
      const x=j*.245;
      panel(x-.037,x+.037,z+.379,3.171,4.434,shadow);
    }
    if (!light) {
      for (const d of sides) {
        for (let j=0;j<7;j++) {
          const u=z+(b-z)*(j+.5)/7;
          const u0=u+.371*d,u1=u-.371*d;
          face(ashlar[j%5],[d*(r-.002),3.186,u0],[d*(r-.002),3.186,u1],
            [d*(r-.002),3.682,u1],[d*(r-.002),3.682,u0]);
        }
      }
    }
    if (!light) for (let i=0;i<5;i++)
      stroke(-r+i*.649,3.37,-r+.472+i*.649,4.02,z+.327,.054,oak);
  }

  function gate(f) {
    arch(f);
    const {xy,face,panel,box,walls,stroke}=f;
    const floor=[[-1.895,2.343],[2.114,2.343],[3.493,4.331],[3.493,7.485],
      [1.928,9.083],[-1.928,9.083],[-3.493,7.485],[-3.493,4.331]];
    const skirt=[[-1.953,1.935],[2.521,1.935],[3.997,4.304],[3.997,7.711],
      [2.433,9.511],[-2.433,9.511],[-4.138,7.711],[-4.138,4.304]];
    const inset=skirt.map(([x,z])=>[x*.788,5.605+(z-5.605)*.794]);
    const finial=[[-1.294,5.08],[1.294,5.08],[1.294,5.08],[1.294,5.08],
      [1.294,5.08],[-1.294,5.08],[-1.294,5.08],[-1.294,5.08]];
    const p=(loop,i,y)=>[loop[i][0],y,loop[i][1]];
    for (let i=0;i<8;i++) {
      const k=(i+1)%8;
      const a=p(floor,i,5.951),b=p(floor,k,5.951);
      face(ashlar[2],a,b,p(floor,k,9.485),p(floor,i,9.485));
      face(shadow,p(floor,i,9.471),p(floor,k,9.471),p(skirt,k,9.474),p(skirt,i,9.474));
      face(oak,p(skirt,i,9.474),p(skirt,k,9.474),p(skirt,k,9.598),p(skirt,i,9.598));
      face(tile,p(skirt,i,9.598),p(skirt,k,9.598),p(inset,k,10.735),p(inset,i,10.735));
      const top=p(finial,k,17.718);
      face(i%3===0?tile:'#a15641',p(inset,i,10.735),p(inset,k,10.735),top,
        i===0 || i===4?p(finial,i,17.718):null);
      const g=frame(xy(a[0],a[2]),xy(b[0],b[2]),xy(floor[(i+6)%8][0],floor[(i+6)%8][1]));
      if (!light) {
        for (let j=0;j<9;j++) {
          const n=Math.ceil(g.L/.81),pitch=g.L/n;
          for (let u=0;u<n+j%2;u++) {
            const l=Math.max(.033,pitch*(u-j%2*.5)),r=Math.min(g.L-.033,pitch*(u+1-j%2*.5));
            g.panel(l+.01,r-.01,-.014,5.964+j*.387,6.326+j*.387,ashlar[(i+u*3+j*4)%5]);
          }
        }
        // Tile seams stay on the true hip plane, even at triangular ends.
        const course=(u,t)=> {
          const x=inset[i][0]*(1-u)+inset[k][0]*u,z=inset[i][1]*(1-u)+inset[k][1]*u;
          const dx=finial[i][0]*(1-u)+finial[k][0]*u;
          return [x*(1-t)+dx*t,10.794+6.983*t,z*(1-t)+5.08*t];
        };
        for (let j=1;j<24;j++) {
          const t=j/24;
          face(j%4===0?ridge:cap,course(0,t),course(1,t),course(1,t+.005),course(0,t+.005));
        }
      }
      if (i!==0 && i!==4) {
        const x=g.L/2;
        g.panel(x-.261,x+.261,-.039,7.736,8.844,ash);
        g.panel(x-.208,x+.208,-.062,7.791,8.799,soot);
        g.panel(x-.321,x+.321,-.084,7.648,7.771,chalk);
      }
    }
    box(-1.34,1.34,5.013,5.14,17.62,17.718,ridge);
    if (!light) {
      // Weathered heads of the arch stones and the two bevelled returns.
      for (let j=0;j<3;j++) {
        const z=2.322-j*.002;
        for (let i=0;i<4;i++) {
          const x=-1.602+i*.801;
          panel(x+.009,x+.783,z,4.851+.359*j,5.187+.359*j,ashlar[(j*2+i)%5]);
        }
      }
      for (const d of sides) {
        const x=d*2.448;
        panel(x-.787,x+.787,2.319,5.774,5.964,ashlar[4]);
        panel(x-.834,x+.834,2.302,5.891,5.948,ash);
      }
    }
    arms(f);
    // Projecting timber watch-box, crenellated lower fringe and steep cap.
    walls(-1.321,1.011,.711,2.54,9.133,11.562,beam);
    box(-1.336,1.024,.681,2.57,10.304,10.433,shadow);
    for (let j=0;j<5;j++) {
      const x=-1.081+j*.461;
      panel(x-.147,x+.147,.67,10.423,11.366,soot);
    }
    for (let j=0;j<9;j++) {
      const x=-1.319+j*.259;
      panel(x,x+.242,.671,9.133,10.312,j%2?oak:beam);
      face(j%2?oak:beam,[x+.122,8.973,.671],[x+.242,9.133,.671],[x,9.133,.671]);
    }
    for (const d of sides) {
      const x=-.155+d*.916;
      face(oak,[x,8.355,2.371],[x,9.125,.776],[x,9.341,.799],[x,8.615,2.378]);
      face(oak,[x,8.615,2.378],[x,9.341,.799],[x,9.125,.776],[x,8.355,2.371]);
    }
    const tip=[0,13.864,1.314], rear=[0,13.169,2.913];
    const a=[-1.068,11.607,.165],b=[1.277,11.607,.165],c=[1.302,11.555,2.927],d=[-1.503,11.555,2.927];
    face(rust,a,b,tip); face(tile,b,c,rear,tip); face(cap,c,d,rear); face(tile,d,a,tip,rear);
    box(-1.483,1.302,.16,2.831,11.446,11.625,oak);
    if (!light) {
      for (let j=0;j<5;j++) {
        const x=-1.081+j*.461;
        panel(x-.176,x+.176,.62,11.282,11.36,shadow);
        panel(x-.027,x+.027,.637,10.476,11.32,oak);
      }
      for (let j=0;j<12;j++) {
        const x=-1.283+j*.211;
        panel(x-.023,x+.023,.631,9.233,10.276,j%2===0?oak:shadow);
        panel(x-.035,x+.035,.621,9.394,9.443,brass);
      }
    }
    for (const s of sides) {
      const x=s*.851;
      stroke(x,10.418,x+s*1.115,12.067,.663,.068,oak);
      const l=x+s*.616,r=l+s*.516;
      face(rust,[l,11.331,.663],[r,12.101,.663],[r,10.357,.876],[l,10.027,.625]);
      face(rust,[l,10.027,.625],[r,10.357,.876],[r,12.101,.663],[l,11.331,.663]);
    }
  }

  // Plate 107. The gate pier at left and the wall returning beyond the
  // painted bill suggest this bay, but the exact court wall is unresolved.
  function sausageWindow(f) {
    const {panel,box,face,stroke}=f;
    const cloth='#f9eed8', frame='#553a2c', ink='#27201b';
    const l=.632,r=1.818,m=1.225,corner=2.705;
    const sill=.993,head=1.968;
    // Cut the court face around the opening and set the adjoining wall
    // back. The entire recess lies inside the existing shop collision.
    panel(0,l,0,low,3.39,lime);
    panel(r,corner,0,low,3.39,lime);
    panel(l,r,0,low,sill,ash);
    panel(l,r,0,head,3.39,lime);
    panel(corner,f.L,1.372,low,3.39,ash);
    face(ashlar[3],[corner,low,0],[corner,low,1.372],[corner,3.39,1.372],[corner,3.39,0]);
    for(let i=0;i<7;i++) {
      const x=3.41+.081*(i%2);
      panel(x,x+.354,1.355,.063+i*.339,.387+i*.339,ashlar[(i+3)%5]);
    }
    // Low rope and the leafy shoot visible next to the wall sign.
    box(2.74,2.778,.003,.042,low,.568,shadow);
    face(soot,[2.751,.543,.026],[3.679,.393,1.356],[3.679,.405,1.356],[2.751,.555,.026]);
    if(!light) {
      for(const d of sides){
        const u=2.758+d*.071;
        stroke(2.758,.527,u,1.282,-.006,.006,green);
        for(let i=0;i<11;i++) {
          const t=i/11,y=.549+t*.755,x=2.758+t*(u-2.758);
          const w=(i%2?1:-1)*(.046+.019*sin(i));
          face(green,[x,y,-.008],[x+w*.45,y+.036,-.025],
            [x+w,y+.053,-.011],[x+w*.55,y+.011,-.035]);
        }
      }
    }
    panel(0,f.L,0,3.39,7.334,lime);
    box(0,f.L,-.538,1.379,3.263,3.415,beam);
    for(const x of [.316,2.117,3.948]) {
      box(x-.081,x+.081,-.47,.016,3.142,3.264,frame);
      face(oak,[x-.076,2.888,0],[x-.076,3.146,-.369],[x+.076,3.146,-.369],[x+.076,2.888,0]);
    }
    // A real reveal with the far wall, worktop and right-hand boards
    // visible in shadow. No guess at apparatus or a menu inside.
    panel(l,r,1.285,sill,head,'#261d19');
    for (const x of [l,r]) {
      const a=x===l?0:1.285,b=1.285-a;
      face(shadow,[x,sill,a],[x,sill,b],[x,head,b],[x,head,a]);
      box(x-.052,x+.052,-.064,.017,.924,2.063,frame);
    }
    face(shadow,[l,head,1.285],[r,head,1.285],[r,head,0],[l,head,0]);
    box(l-.059,r+.059,-.074,.026,head,2.067,oak);
    box(l-.104,r+.104,-.178,1.285,.89,sill,frame);
    if(!light) for(let i=0;i<6;i++)
      panel(r-.171,r-.008,.402,sill+.141*i,sill+.141*i+.136,i%2?beam:oak);
    box(l,r,-.111,-.009,low,.89,cloth);
    for(const y of [.103,.781]) {
      box(l-.004,r+.004,-.131,-.107,y,y+.101,paper);
      if(!light) for(let i=0;i<6;i++) {
        const x=l+.042+i*.22;
        panel(x-.006,x+.006,-.136,y+.044,y+.057,ash);
      }
    }
    box(l,r,-.189,-.17,.884,.989,cloth);
    box(m-.021,m+.021,-.148,-.103,.029,.074,shadow);
    // The English price and the two lines of broken script occupy a
    // second board just to the right of the opening.
    const c=2.289;
    box(1.894,2.684,-.034,.014,1.181,1.868,cloth);
    panel(1.907,2.671,-.041,1.194,1.855,oak);
    panel(1.913,2.665,-.048,1.201,1.849,cloth);
    lettering(face,'FINE VIENNA',c,1.707,-.057,.694,.106,ink);
    lettering(face,'SAUSAGES 10¢',c,1.559,-.057,.702,.109,ink);
    fraktur(f,'Feine Wiener',c,1.397,-.057,.708,.123);
    fraktur(f,'Brenn Heiße',c,1.239,-.057,.708,.119);
    // Steep side folds and a scalloped cloth edge. The valance is
    // shorter than the canopy and hangs clear of a visitor's head.
    const a=.408,b=2.202,z=-.471,top=2.925;
    face(cloth,[a,top,z],[b,top,z],[b,3.094,.004],[a,3.094,.004]);
    face(ash,[a,3.094,.004],[b,3.094,.004],[b,top,z],[a,top,z]);
    panel(a,b,z,2.595,top,cloth);
    const n=13,step=(b-a)/n,N=light?4:8;
    for(let i=0;i<n;i++){
      const p=j=>[a+step*(i+.5-.5*cos(j*PI/N)),2.595-.106*sin(j*PI/N),z];
      for(let j=0;j<N;j++) face(cloth,[a+(i+.5)*step,2.595,z],p(j),p(j+1));
    }
    lettering(face,'5',.494,2.663,z-.009,.104,.178,ink);
    lettering(face,'VIENNA SAUSAGES',1.274,2.651,z-.009,1.302,.115,ink,'roman');
    lettering(face,'10¢',2.081,2.652,z-.009,.201,.117,ink);
    for(const x of [a,b]) {
      const d=x===a?-1:1;
      const edge=i=>[x+d*.026*sin(i*2),top-.135*i,z+.043*i];
      const inner=i=>[x-d*.066,top-.135*i,z+.043*i+.023];
      for(let i=0;i<8;i++) {
        const col=i%2?paper:cloth;
        const [u,y,v]=edge(i);
        const p=[u+d*.055,y-.111,v-.019];
        // A folded strip joins the points even looking straight on.
        if(d===1) {
          face(col,edge(i+1),edge(i),inner(i),inner(i+1));
          face(col,edge(i),edge(i+1),p);
          face(ash,edge(i),[x,3.094,0],edge(i+1));
        } else {
          face(col,edge(i),edge(i+1),inner(i+1),inner(i));
          face(col,edge(i+1),edge(i),p);
          face(ash,edge(i+1),[x,3.094,0],edge(i));
        }
      }
    }
    // Plate 107 shows a pull cord on the left side of the hatch.
    if(!light) {
      stroke(.586,2.94,.566,1.195,-.086,.009,paper);
      stroke(.566,1.195,.587,1.433,-.091,.009,paper);
      // Staggered courses on the adjoining arch pier.
      for(let j=0;j<7;j++){
        const u=-.566-(j%2)*.217;
        panel(u,-.007,-.779,.069+j*.561,.614+j*.561,ashlar[j%5]);
      }
    }
  }

  function entrance(f) {
    const {panel,box,face,hip,window,walls,chimney,stroke}=f;
    // Clipped gable and two high-set windows to either side of the tower.
    panel(-8.235,-3.493,3.236,low,7.334,lime);
    // The court side is pierced by the serving window.
    for(const x of [-8.235,-3.493]){
      const z=x===-8.235?8.312:3.236,b=x===-8.235?3.236:8.312;
      face(lime,[x,low,z],[x,low,b],[x,7.334,b],[x,7.334,z]);
    }
    face(lime,[-8.235,7.334,3.236],[-3.493,7.334,3.236],[-5.012,10.086,3.236],[-7.588,10.086,3.236]);
    face(lime,[-3.493,7.334,8.312],[-8.235,7.334,8.312],[-7.588,10.086,8.312],[-5.012,10.086,8.312]);
    for (const d of sides) {
      const x=d<0?-8.235:-3.493,t=d<0?-7.588:-5.012;
      const a=d>0?3.236:8.312,b=d>0?8.312:3.236;
      face(tile,[x,7.334,a],[x,7.334,b],[t,10.086,b],[t,10.086,a]);
      stroke(x,7.334,t,10.086,3.19,.106,chalk);
    }
    hip(-7.588,-5.012,3.236,8.312,10.086,11.697,.205,tile);
    panel(-8.235,-3.493,3.211,7.216,7.378,chalk);
    panel(-7.596,-5.012,3.21,9.945,10.107,chalk);
    for (let j=0;j<3;j++) window(-7.421+j*.849,3.157,.686,4.641,5.823,false,true);
    walls(3.493,8.082,3.049,8.312,low,5.307,ash);
    hip(3.493,8.082,3.049,8.312,5.307,7.24,.497,tile,true);
    walls(8.082,18.198,1.525,8.312,low,8.913,chalk);
    face(chalk,[8.082,8.913,1.525],[18.198,8.913,1.525],[13.045,12.895,1.525]);
    face(chalk,[18.198,8.913,8.312],[8.082,8.913,8.312],[13.045,12.895,8.312]);
    face(tile,[8.082,8.913,8.312],[8.082,8.913,1.423],[13.045,12.895,1.423],[13.045,12.895,8.312]);
    face(tile,[18.198,8.913,1.423],[18.198,8.913,8.312],[13.045,12.895,8.312],[13.045,12.895,1.423]);
    for (const x of [8.082,18.198]) stroke(x,8.913,13.045,12.895,1.34,.197,oak);
    panel(8.082,18.198,1.429,8.637,8.931,beam);
    panel(8.082,18.198,1.432,5.902,6.193,beam);
    for (let j=0;j<3;j++) window(10.794+j*2.96,1.36,1.172,6.503,7.581,false,true);
    for (const x of [12.355,13.701]) window(x,1.354,.887,9.469,10.078,false,true);
    chimney(11.718,5.477,10.875,12.89,lime);

    // Screen wall and wall-walk. Plate 108 shows the merlons continuing
    // in front of the other buildings along the Midway.
    for (const [l,r] of [[-8.237,-3.493],[3.493,18.198]]) {
      box(l,r,.541,3.337,low,3.706,ashlar[2]);
      box(l,r,.518,3.341,3.638,3.781,cap);
      const n=Math.round((r-l)/1.125),w=(r-l)/n;
      for (let j=0;j<n;j++) {
        const x=l+w*(j+.5);
        box(x-w*.306,x+w*.306,.552,1.262,3.766,4.304,ashlar[j%4]);
        box(x-w*.341,x+w*.341,.519,1.298,4.29,4.383,cap);
      }
    }
    if (!light) {
      for (const [l,r] of [[-8.234,-3.505],[3.51,18.196]]) {
        const n=Math.round((r-l)/1.266);
        for (let j=0;j<8;j++) for (let k=0;k<n+(j%2);k++) {
          const a=l+(k-j%2*.5)*(r-l)/n,b=a+(r-l)/n;
          panel(Math.max(l,a)+.008,Math.min(r,b)-.008,.504,.453*j,.453*j+.437,ashlar[(j+3*k)%5]);
        }
      }
    }
    englishBill(f,14.392);
    for (const d of sides) {
      const l=d<0?-3.493:1.784,r=d<0?-1.784:3.493;
      box(l,r,.552,2.343,low,2.71,oak);
      hip(l,r,.552,2.343,2.71,3.21,.596,green);
      panel(l+.159,r-.159,.51,1.12,2.266,soot);
      panel(l+.128,r-.128,.494,1.046,1.129,brass);
      panel(l+.096,r-.096,.5,.246,.958,green);
      const x=(l+r)*.5;
      panel(l+.115,r-.115,.477,1.037,2.395,green);
      if (d<0) {
        // The arched lettering is on the small booth, separate from
        // the large drop-shadow capitals on the canopy.
        const curved=(t,...ps)=>face(t,...ps.map(([u,v,z])=>[u,v-.424*(u-x)**2,z]));
        lettering(curved,'ENTREE',x,1.831,.424,1.242,.248,paper);
        stroke(x+.317,2.096,x+.421,2.166,.416,.039,paper);
      } else {
        panel(l+.145,l+.567,.434,1.474,2.208,soot);
        panel(l+.154,l+.576,.419,2.194,2.291,paper);
      }
      lettering(face,'25',x+(d>0 ? .205 : -.035),1.341,.411,.545,.379,paper,'roman');
      if (!light) {
        for (let j=0;j<3;j++) {
          const h=.217*j+.298;
          panel(l+.15,r-.15,.461,h,h+.079,oak);
        }
        for (const u of [l+.133,r-.133]) panel(u-.046,u+.046,.392,.329,2.512,oak);
      }
    }
    if (!light) {
      // The number is legible on the small square over the passage.
      panel(-.269,.269,2.165,3.742,4.233,paper);
      lettering(face,'34',0,3.805,2.13,.363,.235,shadow,'block');
    }
    box(1.808,1.921,.241,.654,2.685,3.981,oak);
    box(3.277,3.395,.241,.654,2.685,3.981,oak);
    box(.573,3.415,.216,.493,3.695,4.381,shadow);
    panel(.687,3.112,.188,3.845,4.282,ash);
    box(.548,3.462,.111,.558,4.315,4.39,paper);
    panel(.598,3.378,.165,3.771,3.839,brass);
    lettering(face,'OLD VIENNA',1.853,3.886,.126,2.174,.306,soot,'block');
    lettering(face,'OLD VIENNA',1.893,3.92,.102,2.174,.306,paper,'block');
    // Counter-shutters and bays on the court side of the bridge.
    for (const [l,r] of [[-8.235,-3.493],[3.493,8.082],[8.082,18.198]]) {
      const g=frame(f.xy(r,8.312),f.xy(l,8.312),f.xy(r,3.337));
      if(l<0) sausageWindow(g);
      else ground(g,.021,g.L-.021,0,1,false);
      if (l!==3.493) windows(g,.021,g.L-.021,0,l<0?7.333:8.91,3,l<0?1:2,true);
    }
  }
  // Shops facing the two courts. The tower, shutters, clipped gables,
  // onion dome and striped canopies are clear in plate 109 and in Graham.
  function canopy(f,l,r,z,y,t) {
    const {face}=f;
    const n=light?1:11;
    for (let i=0;i<n;i++) {
      const x=l+(r-l)*i/n,u=l+(r-l)*(i+1)/n;
      const col=i%2?t:paper;
      face(col,[x,y-.485,z-.954],[u,y-.485,z-.954],[u,y,z],[x,y,z]);
      face(col,[x,y,z],[u,y,z],[u,y-.485,z-.954],[x,y-.485,z-.954]);
      f.panel(x,u,z-.954,y-.625,y-.484,col);
    }
    if (!light) for (const x of [l+.051,r-.051]) f.top(x,z-.868,.041,y-.411,.042,.03,oak,5);
  }
  function cupola(f,x,z,y,r) {
    const {top}=f;
    const rings=[[0,.97],[.18,1.06],[.39,1.06],[.67,.985],[1.09,.78],
      [1.345,.51],[1.594,.213],[1.99,.081],[2.104,.155],[2.223,.064],[2.371,.021]];
    for (let i=1;i<rings.length;i++) {
      const [u,a]=rings[i-1],[v,b]=rings[i];
      top(x,z,y+r*u,y+r*v,r*a,r*b,i<3?oak:i>7?brass:green,light?6:10);
    }
  }
  function ground(f,l,r,z,variant,court) {
    const {panel,window,face}=f;
    const w=r-l,n=Math.max(2,Math.round(w/2.951)),pitch=w/n;
    panel(l,r,z-.026,low,.464,ash);
    panel(l,r,z-.051,3.172,3.397,variant%2===0?beam:cap);
    for (let j=0;j<n;j++) {
      const x=l+pitch*(j+.5),door=j===variant%n;
      const radius=Math.min(pitch*.347,.932);
      window(x,z-.09,radius*2,door ? .028 : 1.062,2.306,door,!light);
      if (!light || door) {
        const m=light?4:7;
        const p=(i,s)=>[x+s*radius*cos(PI*i/m),2.306+s*.613*sin(PI*i/m),z-.112];
        for (let i=0;i<m;i++) {
          face(shadow,[x,2.306,z-.112],p(i,1),p(i+1,1));
          if (!light) face(chalk,p(i,1),p(i,1.154),p(i+1,1.154),p(i+1,1));
        }
        panel(x-radius,x+radius,z-.136,2.244,2.346,oak);
      }
    }
    if (court && variant%3!==1) canopy(f,l+.304,r-.304,z,3.286,variant%2===0?rust:green);
  }

  function windows(f,l,r,z,h,variant,rows,detail) {
    const {panel,window,stroke}=f;
    const n=Math.max(2,Math.round((r-l)/2.484)),pitch=(r-l)/n;
    const step=(h-3.219)/rows, half=Math.min(.522,pitch*.204);
    for (let j=0;j<rows;j++) {
      const y=3.219+j*step;
      if (j) panel(l,r,z-.073,y-.063,y+.084,variant%2===0?oak:cap);
      for (let i=0;i<n;i++) {
        const x=l+(i+.5)*pitch;
        const a=y+.242*step,b=y+.764*step;
        window(x,z-.109,2*half,a,b,false,detail && !light);
        if (detail && variant%3===0) {
          for (const d of sides) {
            const u=x+d*half*1.607;
            panel(u-.326*half,u+.326*half,z-.114,a,b,variant%2===0?green:rust);
            if (!light) for (const v of [a+.159,b-.182])
              panel(u-.31*half,u+.31*half,z-.121,v,v+.072,beam);
          }
        }
        if (detail && variant%4===1) {
          const u=x-pitch*.5;
          panel(u,u+.118,z-.074,y,y+step,beam);
          if (i && !light) {
            stroke(u-.429,y+.16,u+.476,y+step-.172,z-.063,.09,oak);
            stroke(u+.476,y+.16,u-.429,y+step-.172,z-.062,.09,oak);
          }
        }
      }
    }
    panel(l,r,z-.059,h-.241,h,oak);
  }

  function shop(f,l,r,b,h,high,v,court,kind,outer=false) {
    const {panel,walls,box,window,stroke,face,hip,chimney}=f;
    const z=court?1.237:.736, width=r-l,mid=(l+r)*.5;
    const t=plaster[v%plaster.length];
    const roof=[tile,cap,'#b46042','#a54b34',rust][v%5];
    walls(l,r,z,b,low,h,t);
    // Kind 3 has a custom gable, roof stacks and uncovered shop window.
    ground(f,l,r,z,v,court && kind!==3);
    windows(f,l,r,z,h,v,h>8.11?2:1,true);
    // The clerestory on the south side is conjectural. Break the blind
    // rear into occupied strips without repeating the court shopfronts.
    if (outer) {
      const g=frame(f.xy(r,b),f.xy(l,b),f.xy(r,z));
      windows(g,0,g.L,0,h,v+1,h>8.11?2:1,false);
      for (let j=0;j<3;j++) g.window(g.L*(j+.5)/3,-.048,1.273,j===1 ? .04 : .978,2.796,j===1);
    }
    const rise=high-h;
    if (kind===0 || kind===3) {
      hip(l,r,z-.148,b,h,high,.341,roof,true);
      if (!light && kind===0) {
        const x=mid+width*.192,u=z+(b-z)*.202;
        const y=h+rise*.328;
        box(x-.642,x+.642,u,u+(b-z)*.202,y,y+.766,t);
        window(x,u-.044,.702,y+.109,y+.668);
        hip(x-.691,x+.691,u-.067,u+(b-z)*.197,y+.766,y+1.382,.16,roof);
      }
    } else {
      // End-on half hip, with either a clipped triangular front or a
      // curved Flemish gable built proud of the pitch.
      const cut=kind===1 ? .75 : .465, eave=h+rise*cut;
      const dx=width*cut*.5,u=l+dx,p=r-dx;
      face(t,[l,h,z],[r,h,z],[p,eave,z],[u,eave,z]);
      face(t,[r,h,b],[l,h,b],[u,eave,b],[p,eave,b]);
      face(roof,[l,h,b],[l,h,z],[u,eave,z],[u,eave,b]);
      face(roof,[r,h,z],[r,h,b],[p,eave,b],[p,eave,z]);
      hip(u,p,z,b,eave,high,Math.min(1.528,(b-z)*.218),roof);
      if (kind===2) {
        const edge=[[0,.5],[.197,.379],[.296,.286],[.654,.189],[.81,.175],[.831,.211],[1,0]];
        for (let j=1;j<edge.length;j++) {
          const [base,dx]=edge[j-1],[top,up]=edge[j];
          const a=h+rise*base,b=h+rise*top,l=mid-width*dx,r=mid+width*dx;
          const q=mid-width*up,s=mid+width*up;
          face(t,[l,a,z-.083],[r,a,z-.083],[s,b,z-.083],up?[q,b,z-.083]:null);
          stroke(l,a,q,b,z-.113,.144,cap);
          stroke(r,a,s,b,z-.113,.144,cap);
        }
        panel(mid-width*.175,mid+width*.175,z-.152,h+rise*.716,h+rise*.748,ridge);
        window(mid,z-.193,.768,h+rise*.272,h+rise*.559,false,!light);
      } else {
        stroke(l+.065,h,u,eave,z-.044,.132,oak);
        stroke(r-.065,h,p,eave,z-.044,.132,oak);
        panel(u,p,z-.061,eave-.117,eave+.062,ridge);
        window(mid,z-.096,1.07,h+.418,h+.997,false,!light);
      }
    }
    if (v%4!==2) chimney(mid+.142*width,z+(b-z)*.426,h-.038,high+.543+.361*(v%3),t);
  }

  function rampart(f,l,r) {
    const {box,panel}=f;
    box(l,r,.134,1.862,low,4.073,ashlar[2]);
    box(l,r,.071,1.874,3.994,4.188,cap);
    if (!light) {
      const n=Math.round((r-l)/1.47);
      for (let j=0;j<7;j++) for (let k=0;k<n+(j%2);k++) {
        const a=l+(k-j%2*.5)*(r-l)/n,b=a+(r-l)/n;
        panel(Math.max(l,a)+.01,Math.min(r,b)-.01,.104,.564*j,.564*j+.557,ashlar[(j*3+k)%5]);
      }
    }
  }
  // Plate 109, east court. The oval between the shop and casement
  // windows reads THONETS / BENT-WOOD / FURNITURE. The upper and lower
  // lines follow the rim. Keep this legible when the scrolls simplify.
  function thonetBill(f,x,y) {
    const {face,stroke}=f, n=light?16:32;
    const p=(i,r,z)=>[x+.69*r*cos(i*2*PI/n),y+.438*r*sin(i*2*PI/n),z];
    for(let i=0;i<n;i++) {
      face(i<n/2?brass:oak,p(i,1,.728),p(i,1.13,.79),p(i+1,1.13,.79),p(i+1,1,.728));
      face(paper,[x,y,.728],p(i,1,.728),p(i+1,1,.728));
      if(!light)face(ridge,p(i,.935,.718),p(i,.98,.718),p(i+1,.98,.718),p(i+1,.935,.718));
    }
    function row(text,width,lift,curve) {
      const bend=([u,v,z])=>[u,v+curve*(u-x)**2,z];
      lettering((t,...points)=>face(t,...points.map(bend)),text,x,y+lift,.696,width,.117,soot);
    }
    row('THONETS',.748,.149,-.586);
    row('BENT-WOOD',.99,-.062,0);
    row('FURNITURE',.882,-.273,.454);
    for(const d of sides) {
      flourish(f,x+d*.935,y+.061,.752,.19,.245,d);
      stroke(x+d*.476,y+.334,x+d*.851,y+.584,.788,.04,oak);
      stroke(x+d*.543,y-.349,x+d*.901,y-.547,.78,.043,oak);
      if(!light) {
        flourish(f,x+d*.671,y+.462,.758,.156,.127,-d);
        flourish(f,x+d*.545,y-.481,.756,.156,.114,d);
        for(let j=0;j<5;j++) {
          const u=x+d*.936,v=y-.3,t=.25+j*.63;
          stroke(u,v,u+d*.188*cos(t),v-.233*sin(t),.754,.047,green);
        }
      }
    }
  }

  function furnitureShop(f,x) {
    const {box,face,panel,stroke,window}=f;
    const stucco=plaster[3];
    // A shallow curve over the broad shop window. The striped awning
    // belongs to the next shop, leaving the painted sign uncovered.
    box(x-1.65,x+1.65,.837,1.511,low,7.823,stucco);
    panel(x-1.084,x+1.084,.77,.356,2.107,oak);
    window(x,.748,1.941,.462,2.018);
    for(const d of sides) {
      const u=x+d*1.464;
      panel(u-.184,u+.184,.804,low,6.683,ashlar[2]);
      if(!light)for(let i=1;i<21;i++)panel(u-.181,u+.181,.789,i*.315,i*.315+.021,chalk);
      panel(x+d*.408-.042,x+d*.408+.042,.722,.456,2.045,oak);
    }
    box(x-1.132,x+1.132,.671,.859,.294,.382,chalk);
    const arch=(i,r)=>[x+r*1.085*cos(i*PI/10),2.106+.241*r*sin(i*PI/10),.758];
    for(let i=0;i<10;i++) {
      face(shadow,[x,2.106,.758],arch(i,.905),arch(i+1,.905));
      face(beam,arch(i,.905),arch(i,1),arch(i+1,1),arch(i+1,.905));
    }
    thonetBill(f,x,3.098);
    // Open casement and recessed loading door below a projecting hood.
    box(x-.593,x+.593,.697,.855,5.096,5.194,cap);
    panel(x-.531,x+.531,.778,3.794,5.092,oak);
    panel(x-.466,x+.466,.759,3.876,5.016,soot);
    for(const d of sides) {
      const a=x+d*.453,b=x+d*.548;
      const edge=(t,h)=>[a+t*(b-a),h,.738-t*.379];
      const pane=(l,r,y,h,col)=>{
        const u=edge(l,y),v=edge(r,y),p=edge(r,h),q=edge(l,h);
        face(col,u,v,p,q);
        face(col,q,p,v,u);
      };
      if(light)pane(0,1,3.883,5.014,'#636567');
      else {
        const bars=[3.876,4.268,4.634,4.971];
        for(const [i,y] of bars.entries()) {
          pane(0,.94,y,y+.049,oak);
          if(i) pane(0,.94,bars[i-1]+.049,y,'#636567');
        }
        pane(.94,1.04,3.87,5.024,beam);
      }
      const u=x+d*.984;
      panel(u-.502,u+.502,.792,6.666,7.775,cap);
      panel(u-.421,u+.421,.762,6.749,7.687,chalk);
    }
    panel(x-.529,x+.529,.778,6.632,8.392,oak);
    panel(x-.463,x+.463,.755,6.689,8.271,shadow);
    panel(x-.029,x+.029,.722,6.687,8.287,beam);
    box(x-1.687,x+1.687,.702,.885,6.564,6.659,cap);
    box(x-.585,x+.585,.279,.872,6.557,6.666,oak);
    box(x-.783,x+.783,.201,.853,8.348,8.409,oak);
    face(cap,[x-.783,8.409,.201],[x+.783,8.409,.201],[x+.619,8.541,.84],[x-.619,8.541,.84]);
    // The rounded shoulders end in a short straight neck and a
    // triangular cap. The image leaves the return depth uncertain.
    const edge=[[7.823,1.65],[8.492,1.576],[9.035,1.45],[9.537,1.251],
      [9.958,.966],[10.166,.846],[10.775,.846]];
    for(let j=1;j<edge.length;j++) {
      const [y,a]=edge[j-1],[h,b]=edge[j];
      face(stucco,[x-a,y,.837],[x+a,y,.837],[x+b,h,.837],[x-b,h,.837]);
      for(const d of sides) {
        stroke(x+d*(a-.064),y,x+d*(b-.064),h,.776,.145,cap);
        const side=(u,v)=>[[x+d*u,v,.837],[x+d*u,v,1.511+Math.max(0,v-8.489)*1.57]];
        const [l,r]=side(a,y),[q,p]=side(b,h);
        if(d>0) face(ash,l,r,p,q);
        else face(ash,r,l,q,p);
      }
    }
    box(x-1.041,x+1.041,.623,5.244,10.717,10.858,cap);
    face(chalk,[x-.993,10.858,.77],[x+.993,10.858,.77],[x,12.045,.77]);
    f.hip(x-1.021,x+1.021,.823,6.905,10.857,12.029,.06,cap);
    for(const d of sides) {
      f.chimney(x+d*1.516,4.372,10.284,12.817,ash);
      stroke(x+d*.986,10.852,x,12.045,.731,.148,oak);
      if(!light)stroke(x+d*.674,10.943,x,11.795,.696,.051,cap);
    }
  }

  function eastCourt() {
    const [a,b,c,d]=east.pts;
    const front=frame(c,d,b),end=front.L-.063,start=end-8.583;
    const {walls,window,chimney,panel,hip}=front;
    for (let j=0;j<4;j++) shop(front,.076+(start-.076)*j/4+.009,.076+(start-.076)*(j+1)/4,
      9.472,[7.139,8.429,6.919,8.49][j],[11.64,13.23,10.87,12.96][j],j+1,false,[1,0,2,1][j]);
    walls(start+.006,end,1.662,9.472,low,9.638,plaster[5]);
    panel(start+.011,end,1.612,6.033,6.298,ash);
    panel(start+.011,end,1.604,9.411,9.632,oak);
    window(end-2.58,1.568,1.143,7.036,8.278,false,true);
    hip(start,end,1.662,9.472,9.638,13.378,.787,tile,true);
    chimney(end-4.718,3.702,11.241,14.579,lime);
    if (!light) {
      for (let j=1;j<17;j++) {
        const t=j/17;
        const x=start+t*.787,r=end-t*.787,z=1.662+t*3.905,y=9.66+t*3.74;
        front.face(cap,[x,y,z],[r,y,z],[r-.018,y+.041,z+.04],[x+.018,y+.041,z+.04]);
      }
    }
    rampart(front,.029,end);
    // The scroll-framed Alt-Wien bill appears on the left of plate 106.
    altWien(front,end-3.168);
    // Plate 108 shows a second long nameboard further down the wall.
    panel(end-15.934,end-9.807,.068,2.162,3.279,paper);
    lettering(front.face,'OLD VIENNA',end-12.871,2.355,.034,5.644,.689,soot,'roman');

    const g=frame(d,a,c);
    shop(g,9.486,16.736,14.261,8.489,12.68,6,true,3);
    shop(g,16.749,g.L-.072,14.261,8.076,12.23,3,true,1);
    const x=10.794,z=1.397;
    g.top(x,z,low,3.643,1.142,1.142,plaster[4]);
    g.top(x,z,3.644,3.989,1.155,1.318,cap);
    g.top(x,z,3.985,8.844,1.291,1.291,plaster[4]);
    for (const [a,b] of [[4.424,5.984],[6.742,8.153]]) {
      g.window(x,.076,.819,a,b,false,!light);
      for (const d of sides) g.panel(x+d*.573-.097,x+d*.573+.097,.184,a,b,green);
    }
    g.top(x,z,8.819,9.138,1.289,1.311,oak);
    cupola(g,x,z,9.135,1.268);
    // The narrow west-facing gable and its projecting neighbour.
    furnitureShop(g,14.242);
    for(const d of sides)g.top(21.041+d*1.026,2.847,9.228,11.984,.049,.021,brass,5);
    const v=20.797;
    g.box(v-2.074,v+2.074,.484,1.582,3.211,8.448,plaster[0]);
    g.box(v-2.151,v+2.151,.401,1.601,5.472,5.698,ridge);
    for (const y of [3.623,6.184]) for (const d of sides) {
      const x=v+d*1.047;
      g.window(x,.428,.911,y,y+1.451,false,!light);
      for (const s of sides) g.panel(x+.714*s-.145,x+.714*s+.145,.379,y,y+1.451,green);
    }
    g.face(chalk,[v-2.074,8.448,.484],[v+2.074,8.448,.484],[v+.866,10.179,.484],[v-.866,10.179,.484]);
    g.hip(v-2.152,v+2.152,.425,2.785,8.447,10.287,1.127,tile);
    for (const d of sides)
      g.stroke(v+2.11*d,8.429,v+.893*d,10.173,.427,.163,ridge);
    const pane=(j,r)=>[v+r*cos(j*PI/6),9.227+r*.584*sin(j*PI/6),.411];
    for (let i=0;i<12;i++) {
      g.face(green,[v,9.227,.411],pane(i,.51),pane(i+1,.51));
      g.face(oak,pane(i,.51),pane(i,.603),pane(i+1,.603),pane(i+1,.51));
    }
    g.panel(v-.038,v+.038,.387,8.949,9.497,oak);
    g.panel(v-.456,v+.456,.372,9.2,9.257,oak);
    const back=frame(a,b,d);
    for (let j=0;j<3;j++) {
      const w=(back.L-14.424)/3;
      shop(back,14.297+j*w,14.288+(j+1)*w,back.D-9.536,
        6.747+(j%2)*1.617,9.621+(j%2)*2.142,j+4,false,j);
    }
    // The blank return alongside the ice concession.
    const side=frame(b,c,a);
    windows(side,.662,side.L-.632,.112,6.718,1,1,false);
  }

  function westCourt() {
    const [a,b,c,d]=west.pts;
    const front=frame(d,a,c),rear=frame(b,c,a);
    for (let j=0;j<4;j++) {
      const w=(front.L-.164)/4;
      const l=.073+j*w,r=l+w-.009;
      shop(front,l,r,10.285,[8.621,7.031,9.424,6.911][j],[13.32,11.672,13.76,10.621][j],
        5+j,false,[1,2,0,1][j]);
      shop(rear,l,r,10.353,[6.211,6.927,8.552,6.966][j],[11.632,10.799,13.697,11.342][j],
        2+j,false,j%3);
    }
    rampart(front,.055,front.L-.073);
    const inner=frame(c,d,b),outer=frame(a,b,d);
    for (let j=0;j<3;j++) {
      const l=10.416+j*(inner.L-20.736)/3;
      const r=l+(inner.L-20.736)/3-.016;
      shop(inner,l,r,inner.D*.5,7.476+(j%2)*1.527,12.11+j*.426,2+j,true,[2,1,0][j]);
      shop(outer,l,r,outer.D*.5,6.926+(j%2)*1.617,10.43+j*.542,1+j,false,j%2);
    }
    for (const start of [.499,inner.L-9.987]) {
      ground(inner,start,start+9.213,.153,3,false);
      ground(outer,start,start+9.213,.159,2,false);
      windows(inner,start,start+9.213,.142,6.09,3,1,false);
      windows(outer,start,start+9.213,.143,6.479,2,1,false);
    }
  }

  function southCourt() {
    const [a,b,c,d]=south.pts;
    const f=frame(c,d,b);
    const bounds=[.068,9.674,18.726,28.416,35.241,43.553,52.153,61.73,72.48,80.15,88.54,96.19,f.L-.074];
    for (let j=0;j<bounds.length-1;j++) {
      const h=[6.488,8.342,7.134,6.281,7.413,8.56,6.713,8.78,6.462,7.148,6.591,8.34][j];
      shop(f,bounds[j],bounds[j+1]-.014,f.D-.166,h,h+3.174+.654*(j%3),j+1,true,
        [1,0,2,1,0,1,0,2,1,0,1,2][j],true);
    }
    const x=57.087,z=3.53;
    f.walls(x-2.067,x+2.067,z-2.753,z+2.17,6.517,11.699,plaster[1]);
    f.box(x-2.128,x+2.128,z-2.866,z+2.12,6.454,6.908,cap);
    f.box(x-2.211,x+2.211,z-2.954,z+2.12,10.682,10.927,oak);
    f.panel(x-1.808,x+1.808,.723,7.084,8.628,ash);
    f.panel(x-1.657,x+1.657,.685,7.204,8.468,lime);
    f.panel(x-1.302,x+1.302,.622,7.58,7.937,cap);
    for (const x0 of [x-1.29,x,x+1.29]) f.window(x0,z-2.816,.719,9.205,11.026,false,!light);
    f.box(x-2.221,x+2.221,z-2.871,z+2.25,11.497,11.775,oak);
    cupola(f,x,z-.297,11.728,2.135);
  }

  const [a,,c,d]=east.pts;
  const tower=frame(d,[2*d[0]-c[0],2*d[1]-c[1]],a,8.248);
  westCourt(); southCourt(); eastCourt();
  gate(tower);
  entrance(tower);
}
