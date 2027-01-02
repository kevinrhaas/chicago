// SPDX-License-Identifier: GPL-3.0-or-later
// T-4261. Official Views, plates 94 and 98. x right as seen from the
// avenue, y above grade, z towards the rear. Retain both surveyed quads.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const pale='#fff4d8', wall='#ead8b6', shade='#bca888', cream='#f6e6c7';
const base='#aa9376', brick='#994639', ink='#372f2a', dark='#232522';
const roof='#727473', copper='#647675', seam='#535550', brass='#c99c50';
const cos=Math.cos, sin=Math.sin, tau=2*Math.PI, signs=[-1,1];

function shop(record,datum,bottom,{light,vertex,strip,slab},north) {
  const p=record.parts[0].pts;
  const [a,b,c,d]=north?[p[2],p[3],p[0],p[1]]:p;
  const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const w=length(a,b)/2, D=length(a,d), low=bottom-datum;
  function xy(x,z) {
    // Recess the arena facade and its canvas within the registered
    // lot. Keep the hall on its measured stair and facade coordinates.
    const u=.5+x/(2*w+(north?1.55:0)),v=north?(z+4.49)/(D+4.97):z/D;
    const mix=i=>(1-v)*((1-u)*a[i]+u*b[i])+v*((1-u)*d[i]+u*c[i]);
    return [mix(0),mix(1)];
  }
  const put=(t,[x,y,z],u,v)=>vertex(xy(x,z),datum+y,t,u,v);
  function face(t,a,b,c,d) {
    put(t,a);put(t,b);put(t,c);
    if(d){put(t,a);put(t,c);put(t,d);}
  }
  const panel=(t,l,r,b,h,z)=>strip(xy(l,z),xy(r,z),datum+b,datum+h,t);
  function box(t,l,r,b,h,f,k,cap=t) {
    const q=[xy(l,f),xy(r,f),xy(r,k),xy(l,k)];
    for(let i=0;i<4;i++)strip(q[i],q[(i+1)%4],datum+b,datum+h,t);
    if(cap)slab(q,datum+h,cap);
    if(b>0)face(shade,[l,b,f],[l,b,k],[r,b,k],[r,b,f]);
  }
  function turn(x,z,n,courses,cap) {
    const ring=r=>Array.from({length:n},(_,i)=>{
      const a=tau*(i+.5)/n;
      return xy(x+r*cos(a),z+r*sin(a));
    });
    let [y,r]=courses[0],last=ring(r);
    for(let k=1;k<courses.length;k++) {
      const [h,width,t]=courses[k],next=ring(width);
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(last[i],last[j],datum+y,datum+h,t,next[j],next[i]);
      }
      last=next;y=h;
    }
    if(cap)slab(last,datum+y,cap);
  }
  // UVs sample the shared district sash and door atlas on all four faces.
  function sash(l,r,b,h,z,door=false,side=0) {
    const point=(x,y)=>side===1?[w-z,y,x]:side===-1?[-w+z,y,D-x]
      :side===2?[-x,y,D-z]:[x,y,z];
    const a=point(l,b),c=point(r,h),t=door?'#65402e':'#635e50';
    const u=(door?113:1)/256,v=u+109/256;
    put(t,a,u,0);put(t,point(r,b),v,0);put(t,c,v,1);
    put(t,a,u,0);put(t,c,v,1);put(t,point(l,h),u,1);
  }
  function flag(x,z,y,h,t,n=1,out=2.52) {
    turn(x,z,light?4:7,[[y,.065],[h,.035,ink],[h+.12,.08,brass],[h+.22,.02,brass]],brass);
    roofFlag(vertex,xy(x,z),xy(x+out,z+.34),datum+h-.13,1.33,light,
      {colors:[t,pale,t],bands:n,vertical:n>1});
  }
  function post(x,z,b,h,r) {
    const n=light?6:12;
    turn(x,z,n,[[b,r*1.35],[b+.11,r*1.35,shade],[b+.19,r,cream],
      [h-.36,.82*r,cream],[h-.23,r,shade],[h-.11,r*1.34,pale],[h,r*1.34,wall]]);
    box(pale,x-r*1.38,x+r*1.38,h-.1,h+.03,z-r*1.38,z+r*1.38);
  }
  return {light,w,D,low,xy,face,panel,box,turn,sash,flag,post};
}

// Hagenbeck's. A projecting temple portico divides two ranges of three
// paired openings each. The roof rises again behind the eastern range.
function arena(record,datum,bottom,args) {
  const {light,w,D,low,xy,face,panel,box,turn,sash,flag,post}=shop(record,datum,bottom,args,true);
  const boundary=(l,r,f,t)=>args.walkEdges?.(record.parts[0],
    [xy(l,f),xy(r,f),xy(r,t),xy(l,t),xy(l,f)]);
  boundary(-w,w,-.07,D);
  for(const s of signs){
    boundary(s*4.05-1.17,s*4.05+1.17,-1.24,0);
    const x=s*(w-2.3);
    args.walkEdges?.(record.parts[0],Array.from({length:17},(_,i)=>
      xy(x+2.7*cos(tau*i/16),2.13+2.7*sin(tau*i/16))));
  }
  face('#b9a489',[-2.82,.04,-4.48],[2.82,.04,-4.48],[2.82,.04,0],[-2.82,.04,0]);
  const title=(text,x,y,z,len,h,t=ink,style='block')=>lettering(face,text,x,y,z,len,h,t,style);
  box(wall,-w,w,low,9.22,0,D,roof);
  box(shade,-w-.04,w+.04,low,.59,-.04,D+.04,cream);
  for(const [y,h,d,t] of [[8.14,8.25,.09,shade],[9.12,9.3,.15,base],[9.3,9.54,.35,cream],
      [9.54,9.92,.21,wall],[9.92,10.07,.29,pale]])
    box(t,-w-d,w+d,y,h,-d,D+d,h>10?roof:t);
  // Clerestory drum, seamed hip, ventilating lantern and spike.
  const x=-9.65,z=21.8;
  // Sight the drum eave and the louvres separately over the front cornice.
  const lift=y=>y<10?y:y+1.63+1.45*Math.min(1,Math.max(0,(y-12.48)/3.36));
  if(!light)for(let j=0;j<37;j++) {
    const x=-w+1.25+j*1.32;
    face(seam,[x,10.085,.28],[x+.04,10.085,.28],[x+.04,10.085,D-.27],[x,10.085,D-.27]);
  }
  turn(x,z,12,[[9.98,14.6],[12.18,14.6,cream],[12.28,14.81,base],
    [12.48,14.94,pale],[15.84,5.38,'#8a6860'],[16.24,3.45,roof],
    [16.98,3.45,seam],[17.12,3.65,copper],[17.94,1.05,roof],
    [18.18,.68,seam],[19.05,.15,copper],[20.15,.08,brass]].map(([y,r,t])=>[lift(y),r,t]),brass);
  for(let i=0;i<12;i++) {
    const a=i*tau/12;
    const at=(u,r,y)=>[x+cos(a)*r-u*sin(a),lift(y),z+sin(a)*r+u*cos(a)];
    const band=(l,r,b,h,t,d,e=d)=>face(t,at(l,d,b),at(r,d,b),at(r,e,h),at(l,e,h));
    band(-1,1,11.16,11.94,seam,14.13);
    band(-3.7,3.7,8.71,8.86,shade,14.14);
    band(-3.7,3.7,8.86,8.97,pale,14.17);
    for(let j=-2;j<2;j++)band(j*.49+.04,(j+1)*.49,11.23,11.84,'#9caa9f',14.15);
    if(!light) {
      for(let j=1;j<=3;j++)band(-.9,.9,16.23+.18*j,16.3+.18*j,roof,3.36);
      for(const f of [-.249,-.125,0,.125,.249])
        face(copper,at(f*14.94-.04,14.46,12.52),at(f*14.94+.04,14.46,12.52),
          at(f*5.38+.04,5.24,15.88),at(f*5.38-.04,5.24,15.88));
    }
  }
  for(const s of signs) {
    // Open, round belvederes with metal caps on the two front corners.
    const u=s*(w-2.3), v=2.13,n=light?12:24;
    turn(u,v,n,[[low,2.7],[.64,2.7,base],[.74,2.59,pale],[8.12,2.59,wall],
      [8.25,2.72,cream],[9.35,2.72,wall],[9.52,2.96,base],[9.86,2.96,cream],
      [10.08,2.75,pale]],roof);
    for(let i=0;i<8;i++) {
      const a=tau*i/8;
      turn(u+2.24*cos(a),v+2.24*sin(a),light?4:8,[[10,.24],[12.77,.21,cream],[13,.34,pale]]);
      {
        const at=(t,y,r)=>[u+r*cos(t),y,v+r*sin(t)];
        for(const b of [.94,4.82]) for(let j=-1;j<=0;j++) {
          const l=a+j*.25,h=l+.23;
          face(seam,at(l,b,2.61),at(h,b,2.61),at(h,b+2.62,2.61),at(l,b+2.62,2.61));
        }
      }
    }
    // T-4576: the metal cap is a dome, so its swell is drawn as a curve
    // (eight courses through the same four heights, on a third more
    // sides) instead of three straight cones.
    const swell=light?[[13.65,2.48,copper],[14.39,1.75,copper],[14.62,.74,roof]]:
      [[13.29,2.76,copper],[13.65,2.48,copper],[14.04,2.15,copper],[14.39,1.75,copper],
       [14.52,1.5,roof],[14.6,1.16,roof],[14.65,.74,roof]];
    turn(u,v,light?n:32,[[12.18,2.48],[12.56,2.58,wall],[12.72,2.94,pale],[12.88,2.94,shade],
      ...swell,[14.8,.38,base],
      [16.08,.12,brass],[16.14,.2,brass],[16.29,.045,brass]].map(([y,r,t])=>[y+.7,r,t]),brass);
    for(let j=0;j<3;j++) {
      const c=s*(7.67+j*5.33),l=c-1.86,r=c+1.86;
      panel(base,l-.14,r+.14,.69,7.95,-.02);
      for(const [b,h] of [[.76,4.07],[4.91,7.82]]) {
        panel(dark,l,r,b,h,-.045);
        sash(l+.1,c-.06,b+.08,h-.08,-.067);
        sash(c+.06,r-.1,b+.08,h-.08,-.067);
        box(cream,l-.18,r+.18,b-.11,b,-.18,.02);
        if(!light) {
          box(shade,c-.074,c+.074,b,h,-.12,.01);
          for(const t of [l,r])box(cream,t-.058,t+.058,b,h,-.125,.012);
        }
      }
      panel(wall,l,r,4.09,4.76,-.076);
      if(!light && s<0 && j>0)title(j===2?'CAFE AND':'RESTAURANT',c,4.24,-.115,3.47,.32,base,'roman');
      // Plate 94. A large notice and a smaller slip straddle the rail
      // across the first pair of windows on each side of the portico.
      if(!j){
        box(ink,l,r,2.07,2.18,-.23,.01);
        box(base,c-1.08,c+1.08,2.18,3.41,-.18,-.09);
        panel(pale,c-1.02,c+1.02,2.23,3.36,-.19);
        panel(cream,c-.41,c+.41,1.48,1.98,-.15);
        if(!light){
          for(const dx of [-.34,.34])box(ink,c+dx-.02,c+dx+.02,1.48,2.09,-.14,-.09);
          for(const [y,width] of [[1.74,.29],[2.43,.67],[2.68,.84],[3.02,.74]])
            panel(shade,c-width,c+width,y,y+.08,-.204);
        }
      }
    }
    // The printed show bills are separate boards in narrow framing.
    for(let j=0;j<2;j++) {
      const k=s*(10.33+j*5.33);
      panel(base,k-.62,k+.62,1.4,7.52,-.027);
      panel(cream,k-.56,k+.56,1.47,7.46,-.045);
      if(!light&&j===1)for(const [m,text] of ['OPEN','ALL DAY','FOUR','PERFOR-','MANCES','DAILY.'].entries())
        title(text,k,6.5-.85*m,-.065,1,.29,brick,'sans');
    }
    for(let k=0;k<9;k++) {
      const u=5.55+k*4.42;
      for(const y of [1,5.25])sash(u-1.28,u+1.28,y,y+2.32,-.036,false,s);
    }
    for(let j=0;j<6;j++)sash(s*(j*3.7+2)-1.01,s*(j*3.7+2)+1.01,5.13,7.74,-.035,false,2);
  }
  title('LIONS ON HORSEBACK.',-16.48,8.39,-.04,6.93,.59,brick);
  title('TIGERS ON VELOCIPEDES.',-9.06,8.39,-.04,7.15,.59);
  title('DWARF ELEPHANT LILY 35 IN HIGH',13.6,8.39,-.04,12.81,.59,brick);
  if(!light)for(const s of signs) {
    const c=7.58*s;
    box(ink,c-.03,c+.03,5.23,7.84,-.31,-.21);
    box(ink,c-.03,c+.03,7.79,7.85,-.32,.01);
    for(let j=0;j<14;j++) {
      const p=(i,r)=>[c+.69*r*cos(tau*i/14),4.64+.65*r*sin(tau*i/14),-.32];
      face('#514335',[c,4.64,-.32],p(j,.91),p(j+1,.91));
      face(brass,p(j+1,.91),p(j,.91),p(j,1),p(j+1,1));
    }
  }
  const pitch=(u)=>12.51-Math.abs(u)*.404;
  for(const s of signs) {
    const a=s*4.05;
    box(wall,a-1.17,a+1.17,low,9.9,-.45,.1);
    for(const q of [-.49,.49])post(a+q,-.68,.21,8.02,.42);
    box(base,a-1.13,a+1.13,low,.6,-1.22,-.03);
    // Separate dark programme boards in front of the columns. Retain
    // the legible headings without assigning a time or price for July 1.
    box(ink,a-.81,a+.81,.58,5.03,-1.24,-1.158);
    panel('#714038',a-.77,a+.77,.63,4.99,-1.253);
    title('ARENA.',a,4.27,-1.27,1.39,.31,pale);
    title('TO-DAY AT',a,3.67,-1.27,1.25,.18,cream,'sans');
    if(!light){
      title('HAGENBECK’S',a,4.7,-1.27,1.4,.17,pale,'sans');
      title('PERFORMANCES',a,3.97,-1.27,1.39,.17,pale,'sans');
    }
    for(const y of [2.2,2.64,3.23])panel(wall,a-.77,a+.77,y,y+.28,-1.27);
    for(const y of [.91,1.19,1.47,1.75]){
      panel(cream,a-.68,a+.31,y,y+.09,-1.27);
      panel(cream,a+.46,a+.69,y,y+.09,-1.27);
    }
    // Pediment and eave flashings. Run the fold up both raking edges.
    const l=s<0?-5.95:0,r=s<0?0:5.95;
    const slope=(t,b,h,z)=>face(t,[l,pitch(l)+b,z],[r,pitch(r)+b,z],[r,pitch(r)+h,z],[l,pitch(l)+h,z]);
    slope(base,-.43,.02,-1.74);slope(pale,-.18,.05,-1.79);
    face(roof,[l,pitch(l)+.05,-1.8],[r,pitch(r)+.05,-1.8],[r,pitch(r)+.05,7],[l,pitch(l)+.05,7]);
    flag(s*6.24,.58,9.98,16.76,brick,3);
    flag(s*12.87,.85,9.98,15.93,brick);
    flag(s*19.14,.47,9.98,14.98,'#365677',3);
  }
  face(wall,[-5.95,10.106,-1.54],[5.95,10.106,-1.54],[0,12.51,-1.54]);
  face(shade,[5.95,10.106,7],[-5.95,10.106,7],[0,12.51,7]);
  for(const [b,h,t,d]of [[7.88,8.19,cream,1.64],[8.19,9.1,wall,1.47],[9.1,9.36,shade,1.7],
      [9.36,9.89,cream,1.54],[9.89,10.12,pale,1.83]])
    box(t,-5.31,5.31,b,h,-d,.45);
  if(!light)for(let i=-97;i<=97;i++){
    const x=i*.211,k=Math.abs(x)<5.2?-1.74:-.2;
    panel(cream,x-.062,x+.062,9.13,9.32,k);
  }
  // Oval attic light. Its inner bevel sits proud of the tympanum.
  for(let i=0,n=light?10:22;i<n;i++){
    const p=(j,r,z)=>[r*.52*cos(j*tau/n),11.02+r*.73*sin(j*tau/n),z];
    face(dark,p(i,.83,-1.62),p(i+1,.83,-1.62),[0,11.02,-1.62]);
    face(base,p(i+1,.83,-1.62),p(i,.83,-1.62),p(i,1,-1.67),p(i+1,1,-1.67));
    face(shade,p(i,1,-1.67),p(i+1,1,-1.67),p(i+1,1,-1.53),p(i,1,-1.53));
  }
  // Paired scrolls curl back up from the foot of the attic light.
  for(const s of signs){
    const n=light?8:16;
    const curl=(j,inset=0)=>{
      const u=j/n,a=tau*(.5+.91*u),r=.33-.21*u-inset;
      return [s*(.8+r*cos(a)),10.47+r*sin(a),-1.68];
    };
    const front=(...q)=>face(cream,...(s<0?q.reverse():q));
    front(curl(0),curl(0,.085),[s*.55,10.97,-1.68],[s*.45,10.97,-1.68]);
    for(let i=0;i<n;i++){
      front(curl(i),curl(i+1),curl(i+1,.085),curl(i,.085));
      const back=([x,y])=>[x,y,-1.53];
      face(base,curl(i),back(curl(i)),back(curl(i+1)),curl(i+1));
    }
  }
  title('HAGENBECK’S ARENA.',0,8.41,-1.53,5.88,.50,ink,'roman');
  panel(ink,-2.95,2.95,0,7.92,-.036);
  for(let i=-2;i<2;i++)sash(i*1.36+.03,(i+1)*1.36-.03,.04,3.61,-.06,true);
  for(let j=-2;j<2;j++)sash(j*1.4+.05,(j+1)*1.4-.05,5.37,7.78,-.07);
  for(const s of signs){
    // Canvas side piece and iron braces are high enough for the walk.
    const u=s*2.99;
    face('#ae7157',[u,2.94,-4.04],[u,5.39,-.15],[u,2.94,-.15]);
    face('#ae7157',[u,2.94,-.15],[u,5.39,-.15],[u,2.94,-4.04]);
    box(ink,u-.04,u+.04,2.88,2.98,-4.05,-.15);
  }
  for(let j=0,n=light?12:36;j<n;j++) {
    const l=6*(j/n-.5),r=l+6/n,t=j%2?'#c99875':'#e8ccaa';
    face(t,[l,2.94,-4.05],[r,2.94,-4.05],[r,5.39,-.15],[l,5.39,-.15]);
    face(shade,[l,5.38,-.15],[r,5.38,-.15],[r,2.93,-4.05],[l,2.93,-4.05]);
    panel(t,l,r,2.66,2.94,-4.05);
    face(t,[l,2.66,-4.05],[(l+r)/2,2.51,-4.05],[r,2.66,-4.05]);
  }
}

// Muybridge's Zoopraxographical Hall. The view east from the wheel
// shows the flat roof, boarded west return, poles and recessed portico.
// T-4953: the ground plan gives 21 m by 17, not the 49 m once traced, and
// Official Views plate 103 shows its dark boarded east side without a
// window, under a low dentilled cornice about 7 m up. The front keeps the
// parts of the published view, closed up to that width and height.
const settle=y=>y<1.12?y:y<9.7?1.12+(y-1.12)*.675:6.912+(y-9.7)*1.534;
function hall(record,datum,bottom,args) {
  const level=y=>datum+settle(y-datum);
  const {light,w,D,low,xy,face,panel,box,sash,flag,post}=shop(record,datum,bottom,{...args,
    vertex:(p,y,...rest)=>args.vertex(p,level(y),...rest),
    strip:(a,b,y,h,...rest)=>args.strip(a,b,level(y),level(h),...rest),
    slab:(q,h,...rest)=>args.slab(q,level(h),...rest)},false);
  const warm='#d9c09b',board='#8b7e6d',lap='#6f6455',cornice='#6a5e50',gray='#857964',rose='#bc7657',green='#46615b';
  const sill=1.12, opening=5.2,back=3.72;
  box(board,-w,w,low,8.24,back,D);
  box(shade,-w,w,low,sill,0,back);
  box(cornice,-w,w,8.24,9.52,0,D,roof);
  // Recessed landing, checker-glazed doors, transom and jambs.
  box(base,-2.69,2.69,sill,6.83,back-.28,back+.02,cream);
  panel(dark,-2.45,2.45,sill,6.61,back-.31);
  for(let j=-2;j<2;j++) {
    sash(1.2*j+.07,1.2*j+1.13,sill+.03,5.09,back-.34,true);
    sash(1.2*j+.07,1.2*j+1.13,5.24,6.53,back-.34);
  }
  if(!light)for(let j=0;j<11;j++) {
    const v=sill+.63*j;
    for(const s of signs)panel(shade,s<0?-opening:2.74,s<0?-2.74:opening,v,v+.036,back-.035);
  }
  // Keep the centre of the bay open to the doors. Seven nosings carry
  // real deck surfaces while the two side bays have closed stone rails.
  const flight={left:-2.9,right:2.9,end:back-.34,treads:[]};
  for(let i=0;i<7;i++) {
    const z=(i-6)*.345,y=(i+1)*.16;
    flight.treads.push([z,y]);
    if(i<6)box(i%2?warm:wall,flight.left,flight.right,low,y,z,z+.345,cream);
    if(!light)panel(base,-2.89,2.89,y-.085,y-.046,z-.018);
  }
  args.stair?.(xy,flight);
  for(const s of signs) {
    const l=s<0?-w:opening,r=s<0?-opening:w, c=s*(opening+w)/2;
    box(board,l,r,low,8.24,0,back);
    box(base,l,r,low,.22,-.11,.22);
    box(warm,l,r,.22,1.34,-.04,.12);
    box(cream,l-.1,r+.1,1.34,1.52,-.19,.22);
    box(cream,l-.06,r+.06,7.61,7.79,-.15,.12);
    // Boarded like the returns. Break the courses around the windows.
    for(let j=0;j<(light?9:19);j++) {
      const y=1.6+j*(light?.7:.335);
      panel(lap,l,r,y,y+.045,-.02);
    }
    function lightFrame(x) {
      box(base,x-1.47,x+1.47,2.05,6.93,-.18,.02);
      panel(dark,x-1.33,x+1.33,2.18,6.89,-.2);
      for(const u of [-1.23,.06])sash(x+u,x+u+1.17,2.32,6.64,-.224);
      for(const a of [x-1.37,x+1.37]) {
        box(pale,a-.097,a+.097,2.12,6.95,-.306,-.13);
        box(shade,a-.16,a+.16,1.73,1.99,-.29,.01);
      }
      box(cream,x-1.69,x+1.69,1.98,2.18,-.43,.02);
      box(cream,x-1.62,x+1.62,6.81,7.12,-.34,.02);
      box(pale,x-1.83,x+1.83,7.12,7.29,-.46,.02);
    }
    lightFrame(c);
    // The wheel photograph shows pedimented windows on the west clapboard.
    if(s<0)for(let j=0;j<3;j++) {
      const a=2.3+j*4;
      sash(a-.8,a+.8,2.25,6.33,-.11,false,s);
      if(light)continue;
      const p=(x,y)=>[s*(w+.17),y,s>0?x:D-x];
      face(cream,p(a-1.12,6.41),p(a+1.12,6.41),p(a,7.17));
      for(const h of [2.1,6.31])
        face(pale,p(a-1.06,h),p(a+1.06,h),p(a+1.06,h+.17),p(a-1.06,h+.17));
    }
    if(!light)for(let j=0;j<21;j++) {
      const y=1.35+.32*j;
      face(lap,[s*(w+.028),y,s<0?D:0],[s*(w+.028),y,s<0?0:D],
        [s*(w+.028),y+.028,s<0?0:D],[s*(w+.028),y+.028,s<0?D:0]);
    }
    const a=s<0?-opening:flight.right,b=s<0?flight.left:opening;
    box(warm,a,b,.61,2.13,-.13,.87);
    box(pale,a,b,2.11,2.25,-.21,1);
    // Each fluted shaft stands on its own rectangular pedestal.
    for(const u of [4.05*s]) {
      box(cream,u-.715,u+.715,low,2.14,-.22,1.21);
      box(shade,u-.76,u+.76,1.91,2.07,-.29,1.29);
      box(pale,u-.8,u+.8,2.07,2.21,-.34,1.36);
      post(u,.51,2.21,8.27,.46);
      if(!light)for(let j=0;j<7;j++) {
        const a=-Math.PI+.44+j*.38;
        const p=(r,y,t)=>[u+cos(a+t)*r,y,.51+sin(a+t)*r];
        face(warm,p(.467,2.41,0),p(.467,2.41,.08),p(.39,7.88,.08),p(.39,7.88,0));
      }
    }
    if(!light) {
      for(const u of [4.05*s]) {
        panel(shade,u-.52,u+.52,.22,1.76,-.23);
        panel(wall,u-.46,u+.46,.29,1.7,-.25);
        for(const side of signs) {
          const p=(k,r)=>[u+side*.41+r*cos(k*tau/8),8.03+r*sin(k*tau/8),-.216];
          for(let i=0;i<8;i++)face(cream,p(i,.125),p(i+1,.125),p(i+1,.064),p(i,.064));
        }
      }
      box(base,a+.44,b-.44,1.07,1.76,-.165,-.06);
      for(let i=0;i<9;i++) {
        const u=a+.61+i*(b-a-1.32)/8;
        panel(pale,u-.09,u+.09,1.09,1.75,-.18);
      }
    }
    // The outer frieze has repeating festoons in the published view.
    for(let j=0,n=light?3:5;j<n;j++) {
      const left=l+(r-l)*j/n,right=l+(r-l)*(j+1)/n;
      const p=(a,d)=>[left+(right-left)*a,8.88-.51*sin(a*Math.PI)+d,-.19];
      for(let k=0;k<6;k++)
        face(base,p(k/6,0),p((k+1)/6,0),p((k+1)/6,.117),p(k/6,.117));
      if(!light)face(pale,p(.38,.04),p(.5,-.235),p(.62,.04),p(.5,.29));
    }
  }
  box(shade,-opening-.1,opening+.1,8.13,9.36,-.35,.25);
  panel(cream,-opening,opening,8.26,9.27,-.37);
  lettering(face,'ZOOPRAXOGRAPHICAL HALL.',0,8.47,-.406,9.7,.62,ink,'roman');
  box(pale,-w-.37,w+.37,9.32,9.54,-.51,D+.37,roof);
  box(shade,-w-.2,w+.2,9.54,9.7,-.31,D+.2,gray);
  // Dentils under the cornice, along the front and the east return.
  if(!light) {
    for(let x=-w+.12;x<w-.2;x+=.44)panel(cream,x,x+.2,8.98,9.26,-.2);
    for(let z=.12;z<D-.2;z+=.44)face(cream,[w+.02,8.98,z],[w+.02,8.98,z+.2],[w+.02,9.26,z+.2],[w+.02,9.26,z]);
  }
  if(!light)for(let x=-w+1.4;x<w;x+=1.42)box(seam,x,x+.044,9.7,9.74,.47,D-.27);
  box(seam,-8,-3.5,9.7,10,5.5,8.4,'#6c8080');
  for(let j=1;j<=2;j++)box(base,-8+j*1.5,-7.95+j*1.5,10,10.06,5.49,8.41);
  for(let j=0;j<3;j++)sash(j*5.8-6.6,j*5.8-5,3.01,6.37,-.06,false,2);
  for(const x of [-w+.4,0,w-.4])flag(x,x>0?.45:.85,9.65,x===0?14.7:13.4,x===0?green:'#7b2f3a',3,x>0?-2.52:2.52);
}

export const showsMidway=[['midway_26',arena],['midway_38',hall]];
