// SPDX-License-Identifier: GPL-3.0-or-later
// Three independent elevations on their Union News plans, drawn in the
// district batch. Flinn pp.129, 130, 132, Official Views plates 71 and 75
// and J. F. Jarvis's Canadian Government Building (LOC 2022654069).
export const commonwealth = new Map([
  ['foreign_canada', drawCanada],
  ['foreign_new_south_wales', drawNSW],
  ['foreign_great_britain', drawBritain],
]);

const pi=Math.PI, sides=[-1,1];
const ivory='#fff1d5', sand='#d2b594', joint='#896f59', wood='#432e28', lead='#535861';

// x runs right along the entrance, z into the building. Use both traced
// vectors, including the small skew in these ostensibly rectangular plans.
function shop(record,datum,bottom,{light,strip,vertex,stair,walkEdges},i,j,k,w,d) {
  const part=record.parts[0], [a,b,c]=[i,j,k].map(u=>part.pts[u]);
  const base=bottom-datum, stone=part.wall;
  let X=0,Z=0,C=1,S=0;
  function turn(angle=0,x=0,z=0) {
    X=x; Z=z; C=Math.cos(angle); S=Math.sin(angle);
  }
  function xy(x,z) {
    const u=.5+(X+x*C-z*S)/w, v=(Z+x*S+z*C)/d;
    return [a[0]+(b[0]-a[0])*u+(c[0]-b[0])*v,
      a[1]+(b[1]-a[1])*u+(c[1]-b[1])*v];
  }
  function wall(...path) { walkEdges?.(part,path.map(p=>xy(...p))); }
  function put([x,z,h],tint,u=.94,v=.5) { vertex(xy(x,z),datum+h,tint,u,v); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if(s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) { strip(xy(l,z),xy(r,z),datum+y,datum+h,tint); }
  function box(l,r,f,t,y,h,tint,soffit=false) {
    const pts=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let m=0;m<4;m++) strip(pts[m],pts[(m+1)%4],datum+y,datum+h,tint);
    face(tint,[l,f,h],[r,f,h],[r,t,h],[l,t,h]);
    if(soffit) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  // Radius to the flats. Each row closes the preceding course.
  function ring(x,z,n,rows) {
    for(let m=0;m<n;m++) {
      const c=Math.cos(2*pi*m/n), s=Math.sin(2*pi*m/n);
      const pt=([h,r],side)=>{
        const u=side*r*Math.tan(pi/n);
        return [x+u*c+r*s,z+u*s-r*c,h];
      };
      for(let p=1;p<rows.length;p++) {
        const lo=rows[p-1],hi=rows[p];
        face(hi[2],pt(lo,-1),pt(lo,1),pt(hi,1),hi[1]?pt(hi,-1):null);
      }
    }
  }
  function sash(x,z,y,w,h,n=1,frame=ivory,door=false) {
    if(light&&n>3) n=3;
    const l=x-w/2,r=x+w/2;
    panel(l-.11,r+.11,z-.03,y-.08,y+h+.12,frame);
    const u=(door?113:1)/256, tint=door?'#925a38':'#677782';
    for(let m=0;m<n;m++) {
      const putPane=(j,k)=>put([l+(m+j)*w/n+(j?-.04:.04),z-.055,y+k*h],tint,u+j*109/256,k);
      putPane(0,0); putPane(1,0); putPane(1,1);
      putPane(0,0); putPane(1,1); putPane(0,1);
    }
    if(!door) {
      panel(l,r,z-.078,y+.64*h,y+.64*h+.07,frame);
      if(!light) {
        box(l-.19,r+.19,z-.2,z,y-.16,y-.05,sand,true);
        panel(l-.15,r+.15,z-.048,y+h+.12,y+h+.19,joint);
      }
    }
  }
  function flight(left,right,front,end,count) {
    const treads=[];
    for(let m=0;m<count;m++) {
      const z=front+.31*(m+1-count), high=.16*(m+1);
      box(left,right,z,m===count-1?end:z+.31,base,high,m%2?ivory:'#e8d4b6');
      if(!light) panel(left,right,z-.009,high-.08,high-.035,sand);
      treads.push([z,high]);
    }
    stair?.(xy,{left,right,treads,end});
  }
  // Shared wind attachments keep the separate red and white saltires
  // together on the folds. Both sides use exactly the same cloth vertices.
  function flag(x,z,y,top,length,pennant=false) {
    ring(x,z,5,[[y,.041],[top,.041,wood],[top+.05,.094,sand],[top+.17,0,sand]]);
    const [e,n]=xy(x,z), red='#ba3033', blue='#213659', white='#fff7e7';
    function piece(x0,x1,y0,y1,y2,y3,tint) {
      function at(u,v) {
        const run=u*length;
        vertex([e,n+run],datum+top-.09-v*length/2,tint,.94,.5,[e,-n,run,length]);
      }
      if(y1-y0>1e-6) {
        at(x0,y0); at(x0,y1); at(x1,y2);
        at(x0,y1); at(x0,y0); at(x1,y2);
      }
      if(y3-y2>1e-6) {
        at(x1,y2); at(x1,y3); at(x0,y1);
        at(x1,y3); at(x1,y2); at(x0,y1);
      }
    }
    if(pennant) {
      const n=light?5:11;
      for(let i=0;i<n;i++) {
        const u=i/n,v=(i+1)/n, h=.46*(1-u),k=.46*(1-v);
        piece(u,v,0,h,0,k,blue);
        piece(u,v,h,1.14*h,k,1.14*k,ivory);
      }
      return;
    }
    for(let j=0;j<2;j++) {
      const u=x=>j?1-x:x;
      const breaks=light?[0,2/9,5/12,.45,.5]:[0,1/9,2/9,1/3,5/12,.45,.5];
      for(let m=1;m<breaks.length;m++) {
        const a=breaks[m-1],b=breaks[m];
        function band(c,d,tint) { piece(u(a),u(b),c,d,c,d,tint); }
        if(a>=.45) { band(0,1,red); continue; }
        band(1/3,.4,white); band(.4,.6,red); band(.6,2/3,white);
        for(let k=0;k<2;k++) {
          const swatch=x=>{
            const line=j===k?[x,x+.074]:[x-.074,x];
            const clip=v=>Math.max(0,Math.min(1/3,v));
            const cuts=[0,x-1/9,...line,x+1/9,1/3].map(clip);
            return k?cuts.reverse().map(v=>1-v):cuts;
          };
          if(a>=5/12) { band(k?2/3:0,k?1:1/3,white); continue; }
          const p=swatch(a),q=swatch(b);
          [blue,white,red,white,blue].forEach((t,i)=>{
            piece(u(a),u(b),p[i],p[i+1],q[i],q[i+1],t);
          });
        }
      }
    }
  }
  // Stepped plaque and shield relief. The arms are too small to read.
  function plaque(x,z,y,r) {
    const p=(u,v)=>[x+u*r,z-.045,y+v*r];
    box(x-r,x+r,z,z+.14,y-r,y+r,sand);
    box(x-.38*r,x+.38*r,z+.01,z+.12,y+r,y+1.23*r,ivory);
    panel(x-.88*r,x+.88*r,z-.014,y-.88*r,y+.88*r,ivory);
    face(sand,p(-.47,-.17),p(0,-.64),p(.47,-.17));
    face(sand,p(-.47,-.17),p(.47,-.17),p(.47,.52),p(-.47,.52));
    if(!light) for(const side of sides) {
      const u=x+side*r*.68;
      panel(u-.035,u+.035,z-.04,y-.51*r,y+.38*r,sand);
      panel(u-.072,u+.072,z-.05,y+.38*r,y+.54*r,joint);
    }
  }
  return {base,stone,turn,xy,wall,face,panel,box,ring,sash,flight,flag,plaque};
}

// New South Wales. Plate 75 resolves the date and the six plain columns.
// The shallow faceted dome and the side windows follow Flinn's elevation.
function drawNSW(record,datum,bottom,batch) {
  const {base,stone,turn,wall,face,panel,box,ring,sash,flight,flag}=shop(
    record,datum,bottom,batch,3,0,1,17.868,18.314);
  const {light}=batch;
  const w=8.934, d=18.314, porch=3.82;
  box(-w,w,porch,d,base,5.78,stone);
  wall([-w,porch],[-w,d],[w,d],[w,porch],[-w,porch]);
  flight(-w,w,.04,porch,4);
  for(let i=0;i<6;i++) {
    const x=(i-2.5)*3.27;
    const r=.5,z=.83;
    box(x-.6,x+.6,z-.6,z+.6,.64,.8,sand);
    ring(x,z,light?7:10,light?[[.8,.52],[1,.47,stone],[5.24,.41,ivory],
      [5.61,.54,sand]]:[[.8,.54],[.9,.54,ivory],[1,r,stone],[5.12,.4,ivory],
      [5.17,.46,sand],[5.23,.46,ivory],[5.26,.43,stone],
      [5.43,.43,ivory],[5.55,.54,sand],[5.61,.54,ivory]]);
    box(x-.56,x+.56,z-.56,z+.56,5.61,5.78,ivory,true);
    wall([x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r],[x-r,z-r]);
  }
  for(const [y,h,p,tint] of [[5.78,6.06,0,sand],[6.06,6.89,.04,stone],
    [6.89,7.04,.29,joint],[7.04,7.18,.34,ivory],[7.18,7.94,.12,stone],
    [7.94,8.04,.23,ivory]]) {
    box(-w-p,w+p,-p,d+p,y,h,tint,true);
  }
  for(let m=0;m<4;m++) {
    const end=m%2===0, span=end?w:(d-porch)/2;
    turn(m*pi/2,[0,w,0,-w][m],[porch,d-span,d,d-span][m]);
    const n=end?6:5;
    for(let i=0;i<n;i++) {
      if(m===0&&(i===2||i===3)) continue;
      const x=(2*i+1-n)*span/n;
      sash(x,0,1.67,1.44,2.64);
      if(!light) panel(x-.94,x+.94,-.064,4.49,4.63,ivory);
    }
    const f=m===0?-porch:0, l=m===1?-span-porch:-span;
    for(let i=0;i<(light?11:21);i++) {
      const x=l+.18+(end?w*2:d)*i/(light?11:21);
      panel(x,x+.049,f-.064,6.07,6.88,sand);
      if(!light) {
        panel(x+.08,x+.11,f-.064,6.07,6.88,ivory);
        panel(x-.07,x+.18,f-.072,5.99,6.08,joint);
      }
    }
    if(m) box(-span,span,-.1,0,base,1.01,sand);
  }
  turn();
  box(-1.83,1.83,porch-.34,porch,.64,4.12,sand);
  sash(0,porch-.34,.64,2.81,3.13,2,ivory,true);
  box(-2,2,porch-.5,porch,4.25,4.38,sand,true);
  ring(0,10.91,light?10:16,[[8,4.62],[8.35,4.62,sand],[8.47,4.71,ivory],
    [8.88,4.03,lead],[9.59,3.42,'#607d75'],[10.12,2.47,record.parts[0].roof],
    [10.47,1.23,'#648079'],[10.55,0,lead]]);
  // Plate 75 shows the attic date and the first letters of the name
  // behind the columns. A narrow return gives each stroke actual relief.
  const paths={
    M:'0600132026', D:'06001021251606', C:'211001051625', X:'0026 0620',
    I:'0020 1016 0626', N:'06002620', E:'20000626 0313', W:'0006132620',
    S:'211001021324251606', O:'10010516252110', U:'0005162520',
    T:'0020 1016', H:'0006 0323 2026', A:'061026 0424', L:'000626',
  };
  function inscription(text,z,y,w,h) {
    const unit=w/(text.length*3.4-1.4), r=unit*.22;
    for(let i=0;i<text.length;i++) {
      const origin=-w/2+3.4*i*unit;
      if(text[i]===' ') continue;
      for(const path of paths[text[i]].split(' ')) for(let j=2;j<path.length;j+=2) {
        const [a,b,c,d]=[...path.slice(j-2,j+2)].map(Number);
        const u=origin+a*unit,v=origin+c*unit,l=y-b*h/6,m=y-d*h/6;
        const len=Math.hypot(v-u,m-l), dx=(l-m)*r/len, dy=(v-u)*r/len;
        const p=[u-dx,z,l-dy],q=[v-dx,z,m-dy],s=[v+dx,z,m+dy],t=[u+dx,z,l+dy];
        face(wood,p,q,s,t);
        if(!light) {
          const rear=([x,z,y])=>[x,z+.028,y];
          face(joint,q,p,rear(p),rear(q));
          face(joint,t,s,rear(s),rear(t));
        }
      }
    }
  }
  inscription('MDCCCXCIII',-.144,7.78,3.23,.45);
  box(-1.9,1.9,porch-.41,porch,3.85,4.25,ivory);
  inscription('NEW SOUTH WALES',porch-.435,4.185,3.38,.27);
  if(!light) for(const s of sides) for(const r of [.35,.245,.073]) {
    const p=k=>[s*1.51+r*Math.cos(k*pi/6),porch-.13+r*.22,4.91+r*Math.sin(k*pi/6)];
    for(let j=1;j<11;j++) face(r===.245?wood:sand,p(0),p(j),p(j+1));
  }
  flag(0,.9,8,12.92,3.11,true);
}

// Jarvis, US Library of Congress stereo.1s46488. Spain and Germany rise
// behind the house across the plaza. The principal front looks southeast.
function drawCanada(record,datum,bottom,batch) {
  const {base,stone,turn,wall,xy,face,panel,box,ring,sash,flag,plaque}=shop(
    record,datum,bottom,batch,2,3,0,20.74,13.07);
  const {light,stair}=batch;
  const w=10.37,d=13.07,a=w-2.55;
  // The full-width flights meet in stepped returns at all four corners.
  // Keep the gallery open all the way round, except for its slender posts.
  const treads=[];
  for(let i=0;i<5;i++) {
    const z=(i-4)*.31, y=.16*(i+1);
    treads.push([z,y]);
    box(-w+z,w-z,z,d-z,i?y-.16:base,y,i%2?ivory:stone);
  }
  box(-a,a,2.55,d-2.55,.8,8.31,stone);
  wall([-a,2.55],[a,2.55],[a,d-2.55],[-a,d-2.55],[-a,2.55]);
  box(-w-.11,w+.11,-.11,d+.11,3.93,4.22,sand,true);
  box(-w-.19,w+.19,-.19,d+.19,4.22,4.39,ivory,true);
  box(-a-.29,a+.29,2.26,d-2.26,7.89,8.04,joint,true);
  box(-a-.34,a+.34,2.21,d-2.21,8.04,8.23,ivory,true);
  box(-a-.08,a+.08,2.47,d-2.47,8.31,8.57,sand);
  // Hipped roof behind the parapet, with two chimney stacks at the rear.
  for(const s of sides) {
    const roof=record.parts[0].roof, y=8.56,h=9.21;
    const p=[-s*a,s===1?2.55:d-2.55,y],q=[s*a,p[1],y],r=[s*4,d/2,h];
    face(roof,p,q,r,[-s*4,d/2,h]);
    face(roof,q,[s*a,d-p[1],y],r);
    const x=s*5.9;
    box(x-.51,x+.51,7.21,7.96,y,9.46,stone);
    box(x-.65,x+.65,7.06,8.11,9.46,9.63,sand,true);
  }
  function rail(u,v,z,y) {
    panel(u,v,z,y,y+.11,ivory);
    panel(u,v,z,y+.58,y+.69,sand);
    panel(v,u,z,y,y+.11,ivory);
    panel(v,u,z,y+.58,y+.69,sand);
    const n=Math.floor((v-u)/(light ? .45 : .24));
    for(let i=0;i<n;i++) {
      const x=u+(v-u)*(i+.5)/n;
      panel(x-.044,x+.044,z,y+.11,y+.58,ivory);
      panel(x+.044,x-.044,z,y+.11,y+.58,ivory);
      if(!light) panel(x-.077,x+.077,z-.016,y+.18,y+.33,sand);
    }
  }
  // Both the guide drawing and the Directory photograph show the
  // balcony edge bowing over the entrance. Carry the rail along it.
  // Only the cantilever moves. All stairs and post footprints stay put.
  const bow=x=>Math.abs(x)<=1?.51:Math.abs(x)<=2.82?.2:0;
  function cantilever(x,u,h) {
    const v=bow(x),w=bow(u);
    for(const [f,y,top,tint] of [[-.11,3.93,4.22,sand],[-.19,4.22,4.39,ivory]]) {
      const a=[x,f-v,y], b=[u,f-w,y], c=[u,f-w,top], d=[x,f-v,top];
      face(tint,a,b,c,d);
      const floor=[x,f,y], end=[u,f,y], cap=[x,f,top], last=[u,f,top];
      // At the tangent the upper and lower faces reduce to triangles.
      if(w) face(tint,d,c,last);
      if(v) face(tint,d,last,cap);
      if(v) face(tint,a,floor,end);
      if(w) face(tint,a,end,b);
    }
    const angle=Math.atan2(v-w,u-x);
    turn(angle,x,.37-v);
    rail(0,Math.hypot(u-x,v-w),0,h);
    turn();
  }
  // Handy, p.109, and the Conkey plate opposite p.108. Three separate
  // doorways face the plaza. There is also an entrance on each end.
  // The frames step out from the closed leaves, inside the column line.
  function doors(x) {
    const glass='#3d4548', cedar='#523125';
    for(const sign of sides) {
      const u=x+sign*.66;
      box(u-.065,u+.065,2.36,2.55,.8,3.39,stone);
      panel(u-.045,u+.045,2.35,.8,3.39,sand);
    }
    box(x-.78,x+.78,2.31,2.55,3.39,3.49,ivory,true);
    panel(x-.6,x+.6,2.53,.8,3.39,cedar);
    panel(x-.535,x+.535,2.507,2.87,3.32,glass);
    for(const sign of sides) {
      const u=x+sign*.282;
      panel(u-.21,u+.21,2.501,1.48,2.705,glass);
      const bar=x+sign*.182;
      panel(bar-.026,bar+.026,2.48,2.87,3.32,wood);
      if(!light) {
        box(u-.211,u+.211,2.483,2.54,.94,1.34,wood);
        panel(u-.166,u+.166,2.475,.99,1.29,'#774b35');
        const pull=x+sign*.06;
        box(pull-.029,pull+.029,2.424,2.54,1.62,1.79,'#b48c47');
      }
    }
    panel(x-.575,x+.575,2.472,2.76,2.85,wood);
    panel(x-.026,x+.026,2.47,.8,2.76,wood);
  }
  for(let m=0;m<4;m++) {
    const long=m%2===0, l=long?w:d/2, b=l-2.55;
    turn(m*pi/2,[0,w,0,-w][m],[0,d/2,d,d/2][m]);
    // Widen each corner tread to the diagonal joint with the next flight.
    stair?.((x,z)=>xy(x*(1-Math.min(0,z)/l),z),{left:-l,right:l,end:2.55,treads});
    // Official Directory, p. 109. Count shared corner shafts only once.
    const posts=long?[-10,-6.91,-3.92,-2.82,-1,1,2.82,3.92,6.91,10]:[-6.165,-3.699,-1.233,1.233,3.699,6.165];
    for(let i=0;i<posts.length-1;i++) {
      const x=posts[i],r=light?4:6;
      ring(x,.37,r,light?[[.8,.17],[3.78,.13,ivory],[3.93,.2,sand]]:[[.8,.21],[.94,.21,ivory],[1.03,.15,sand],[3.72,.12,ivory],
        [3.8,.2,sand],[3.93,.2,ivory]]);
      wall([x-.17,.37],[x,.2],[x+.17,.37],[x,.54],[x-.17,.37]);
      const offset=m===0?bow(x):0;
      box(x-.13,x+.13,.22-offset,.52-offset,4.39,5.21,stone);
      if(!light) box(x-.17,x+.17,.2-offset,.54-offset,5.19,5.28,sand);
      if(m===0&&(offset||bow(posts[i+1])))cantilever(x,posts[i+1],4.39);
      else rail(x,posts[i+1],.37,4.39);
      if(i===0||(!light&&i===2))
        ring(x,.37,4,[[5.21,.026],[8.56,.026,joint],[8.64,0,sand]]);
    }
    if(m===0) for(const x of [-1.94,0,1.94]) doors(x);
    if(!long) doors(0);
    if(m===2) sash(0,2.55,1.44,2.75,1.94,3);
    for(const x of long?[-6.15,-4.27,4.27,6.15]:[-2.36,0,2.36]) {
      if(long||x!==0) sash(x,2.55,1.44,1.18,1.94);
      sash(x,2.55,5.06,1.17,1.89);
    }
    if(m===2) sash(0,2.55,5.06,2.75,1.89,3);
    panel(-b,b,2.52,7.5,7.67,sand);
    if(!light) for(let x=-b+.15;x<b-.08;x+=.24)
      panel(x,x+.098,2.446,7.69,7.89,ivory);
  }
  // The projecting upper bay continues into a two-stage drum. Square
  // panels alternate with pilasters below the circular rooftop railing.
  turn();
  const z=3.94,n=12;
  ring(0,z,10,[[4.39,2.34],[7.78,2.34,stone],[7.93,2.53,sand],[8.14,2.53,ivory],
    [8.25,2.34,joint],[8.56,2.34,stone],[8.65,2.48,ivory],[8.81,2.48,sand],[8.86,0,stone]]);
  for(const s of [-1,0,1]) {
    turn(2*pi*s/10,0,z);
    sash(0,-2.34,5.06,1.14,1.89);
  }
  turn();
  ring(0,z,n,[[8.74,2.28],[10.22,2.28,stone],[10.29,2.42,joint],[10.48,2.42,ivory],
    [10.52,2.29,sand],[11.72,2.29,stone],[11.92,2.71,sand],[12.06,2.71,ivory],
    [12.06,2.29,lead],[12.18,2.29,sand],[12.18,2.19,ivory],[12.61,1.34,record.parts[0].roof],
    [12.81,.91,lead],[13.61,.91,stone],[13.78,1.09,sand],[13.87,1.09,ivory],[14.06,.84,lead],[14.14,0,lead]]);
  for(let i=0;i<n;i++) {
    turn(2*pi*i/n,0,z);
    // Short dark windows between the detached pilasters. The directory
    // records twelve square fields and a dentil cornice above this stage.
    panel(-.355,.355,-2.294,9.22,9.93,'#3d4548');
    box(-.435,.435,-2.39,-2.28,9.91,9.995,ivory,true);
    if(!light) {
      box(-.417,.417,-2.383,-2.28,9.165,9.22,sand,true);
      for(const side of sides) {
        const p=.373*side;
        panel(p-.034,p+.034,-2.325,9.22,9.91,sand);
      }
    }
    panel(-.39,.39,-2.31,10.61,11.52,joint);
    panel(-.31,.31,-2.33,10.74,11.37,stone);
    box(-.325,.325,-2.4,-2.29,11.4,11.49,ivory,true);
    box(-.325,.325,-2.4,-2.29,10.64,10.73,sand,true);
    for(const side of sides) {
      const x=.364*side;
      box(x-.039,x+.039,-2.385,-2.29,10.64,11.49,ivory);
    }
    if(!light)for(let j=-2;j<=2;j++) {
      const x=j*.25;
      box(x-.06,x+.06,-2.49,-2.29,11.61,11.81,ivory,true);
    }
    const half=2.2*Math.tan(pi/n);
    rail(-half,half,-2.2,12.18);
    if(i%2===0&&!light) {
      const pts=(j,r)=>[r*Math.cos(pi*j/4),r>.2?-.94:-.97,13.22+r*Math.sin(pi*j/4)];
      for(const r of [.24,.165]) for(let j=1;j<7;j++)
        face(r>.2?ivory:joint,pts(0,r),pts(j,r),pts(j+1,r));
    }
    // Face the joint between adjacent facets so each shaft is shared.
    turn(2*pi*(i+.5)/n,0,z);
    box(-.107,.107,-2.497,-2.313,8.84,10.22,stone);
    box(-.155,.155,-2.53,-2.31,10.12,10.245,ivory,true);
    if(!light) box(-.15,.15,-2.531,-2.312,8.85,9.045,sand);
  }
  turn();
  plaque(0,.18-bow(0),4.83,.5);
  flag(0,z,14.07,20.1,2.96);
}

// Victoria House. The photograph (Official Views, pl.71) shows three
// small gables between two large ones, blind arcade at the centre sill,
// striped sunshades, and an open lookout with three arches to each face.
function drawBritain(record,datum,bottom,batch) {
  const {base,stone,turn,xy,wall,face,panel,box,ring,sash,flight,flag,plaque}=shop(
    record,datum,bottom,batch,1,6,7,26,20.25);
  const {light}=batch, mid=-.59, bay=14.18/3;
  const roof=record.parts[0].roof, oak='#4b3026', plaster='#f1dfbc', brick='#9a523c';
  function beam(u,y,v,h,z,r,tint=oak) {
    const len=Math.hypot(v-u,h-y), x=(y-h)*r/len,b=(v-u)*r/len;
    face(tint,[u-x,z,y-b],[v-x,z,h-b],[v+x,z,h+b],[u+x,z,y+b]);
  }
  function gable(x,f,t,r,y,h,decor=true,through=false) {
    for(const s of sides) {
      const u=x+s*r,a=s<0?t:f,b=s<0?f:t;
      const p=(k,z)=>[u+(x-u)*k,z,y+(h-y)*k];
      face(roof,p(0,a),p(0,b),p(1,b),p(1,a));
      face(oak,[u,a,y-.17],[u,b,y-.17],p(0,b),p(0,a));
      if(!light) for(let j=1;j<(h-y)*4-.14;j++) {
        const k=j*.25/(h-y),q=k+.031/(h-y);
        const top=(k,z)=>{const w=p(k,z); w[2]+=.015; return w;};
        face('#413c3a',top(k,a),top(k,b),top(q,b),top(q,a));
      }
      const z=s<0?t:f;
      face(plaster,[x-r*s,z,y-.17],[x+r*s,z,y-.17],[x,z,h]);
    }
    if(!decor) return;
    // The large gables have close vertical studs below a fan. The
    // smaller dormers use chevrons right down to the sill.
    for(const side of (through?sides:[1])) {
      const z=side>0?f:t, wide=r>2.8, rise=h-y;
      const strip=(l,r,a,b)=>panel(side>0?l:r,side>0?r:l,z-side*.028,a,b,oak);
      const a=x-side*r,b=x+side*r,back=z+side*.53;
      face(wood,[a,z,y-.17],[a,back,y-.17],[b,back,y-.17],[b,z,y-.17]);
      strip(x-r,x+r,y-.17,y+.035);
      strip(x-.087,x+.087,y,h);
      if(wide) strip(x-r*.58,x+r*.58,y+.41*rise,y+.46*rise);
      for(const s of sides) {
        beam(x+s*r,y-.06,x,h-.06,z-side*.046,side*.158);
        if(!light) beam(x+s*r,y-.04,x,h-.04,z-side*.075,side*.071,wood);
        if(wide) for(let i=1;i<r/(light ? .56 : .37);i++) {
          const u=i*(light ? .56 : .37);
          strip(x+s*u-.07,x+s*u+.07,y,y+rise*Math.min(.43,1-u/r));
        }
        for(const k of (wide?[.61,.8]:[.28,.49,.72])) {
          beam(x,y+rise*(Math.max(0,k-(1-k)*.64)),x+s*r*(1-k),y+rise*k,z-side*.036,side*.087);
        }
      }
    }
  }
  function courses(l,r,z) {
    panel(l,r,z-.02,.54,.81,sand);
    for(let i=1;i<=5;i++) panel(l,r,z-.023,.63+.79*i,.87+.79*i,plaster);
    for(const x of [l,r-.28]) panel(x,x+.28,z-.044,.8,4.89,ivory);
    panel(l,r,z-.054,4.86,5.14,oak);
    panel(l,r,z-.054,8.01,8.24,oak);
  }
  function studs(l,r,z) {
    const n=Math.ceil((r-l)/(light ? .53 : .39));
    for(let j=0;j<=n;j++) {
      const x=l+(r-l)*j/n;
      panel(x-.071,x+.071,z-.044,5.13,8.03,oak);
    }
  }
  function shade(x,z,y,r,fall) {
    const n=light?8:17;
    for(let i=0;i<n;i++) {
      const u=x-r+2*r*i/n,v=u+2*r/n;
      const tint=i%2?'#d19367':ivory;
      const f=z-.19-fall, b=z-.19;
      face(tint,[u,f,y-fall],[v,f,y-fall],[v,b,y],[u,b,y]);
      face(tint,[u,f,y-fall],[v,b,y],[v,f,y-fall]);
      face(tint,[u,f,y-fall],[u,b,y],[v,b,y]);
      if(!light) face(tint,[u,f,y-fall],[(u+v)/2,f,y-fall-.14],[v,f,y-fall]);
    }
  }
  function oriel(x,z,r,sun=false) {
    panel(x-r,x+r,z-.06,5.15,7.99,plaster);
    sash(x,z-.08,6.27,2*r-.27,1.38,4,oak);
    const n=light?3:4;
    for(let i=0;i<n;i++) {
      const u=x-r+(1+2*i)*r/n;
      for(const s of sides) {
        beam(u-s*r/n,5.17,u+s*r/n,6.18,z-.09,.066);
        if(!light) beam(u+s*r/n,5.51,u+s*r/n,5.79,z-.1,.079);
      }
    }
    panel(x-r,x+r,z-.125,6.11,6.26,oak);
    panel(x-r,x+r,z-.125,5.12,5.22,oak);
    for(const s of sides) panel(x+s*r-.054,x+s*r+.054,z-.134,5.1,8.03,oak);
    if(sun) shade(x,z,7.89,r+.06,.65);
  }
  // Brick below the sill beam and close studding above it.
  function mass(l,r,f,t) {
    box(l,r,f,t,base,5,stone);
    box(l,r,f,t,5,8.16,plaster);
  }
  mass(-13,-7.68,0,14.89);
  mass(-12.47,-7.68,14.89,20.84);
  mass(-14.78,-13,8.34,14.89);
  mass(6.5,13,0,20.25);
  mass(-7.68,6.5,3.57,10.72);
  box(-7.68,6.5,0,3.57,4.86,8.16,plaster,true);
  const pts=record.parts[0].pts;
  batch.walkEdges?.(record.parts[0],[...pts.slice(5),...pts.slice(0,6)]);
  // One continuous deck behind the masonry screen joins both entrances.
  batch.decks?.push({id:record.id+':porch',pts:[xy(-7.68,.48),xy(6.5,.48),
    xy(6.5,3.57),xy(-7.68,3.57)],y:datum+.64});
  wall([-7.68,-.93],[-7.68,3.57],[6.5,3.57],[6.5,-.93]);
  // Recessed central porch. Two working stairways flank the low screen.
  function arch(x,z,y,r,rise,h,depth,tint) {
    const n=light?4:9;
    const at=(i,v)=>[x-r*Math.cos(pi*i/n),z+v,y+rise*Math.sin(pi*i/n)];
    for(let i=0;i<n;i++) {
      const a=at(i,0),b=at(i+1,0);
      face(tint,a,b,[b[0],z,h],[a[0],z,h]);
      face(joint,a,at(i,depth),at(i+1,depth),b);
      if(y>10) face(oak,at(i+1,depth),at(i,depth),[a[0],z+depth,h],[b[0],z+depth,h]);
      if(!light&&y<10) beam(a[0],a[2],b[0],b[2],z-.027,.045,sand);
    }
  }
  const r=bay/2-.25;
  turn(0,0,3.57);
  courses(-7.68,6.5,0);
  turn();
  panel(-7.68,6.5,-.026,4.93,5.12,oak);
  panel(-7.68,6.5,-.026,7.97,8.16,oak);
  for(const i of [-1,0,1]) {
    const x=mid+i*bay;
    if(i) {
      flight(x-r,x+r,0,3.57,4);
      sash(x,3.52,.64,2.21,2.82,2,ivory,true);
    } else {
      box(x-r,x+r,0,.45,base,1.52,plaster);
      if(!light) for(let j=-7;j<=7;j++) {
        const u=j*.251;
        panel(x+u-.061,x+u+.061,-.034,1.16,1.4,sand);
      }
      box(x-r,x+r,-.08,.51,1.52,1.67,ivory);
      box(x-r,x+r,.45,3.57,base,.64,sand);
      sash(x,3.52,1.51,1.71,2.4,2);
    }
    arch(x,0,3.71,r,.82,4.86,.48,plaster);
    gable(x,-.36,5.32,bay*.5,8.19,10.69);
    if(i) oriel(x,0,1.96,true);
    else {
      panel(x-1.89,x+1.89,-.045,5.17,7.82,wood);
      arch(x,-.08,7.04,1.89,.64,7.84,.08,oak);
      panel(x-1.89,x+1.89,-.11,5.84,5.96,oak);
      for(let j=-10;j<=10;j++) panel(x+j*.18-.036,x+j*.18+.036,-.11,5,5.88,oak);
      plaque(x,-.24,5.32,.93);
    }
  }
  wall([mid-bay/2-.25,.47],[mid-bay/2-.25,-.1],[mid+bay/2+.25,-.1],[mid+bay/2+.25,.47]);
  for(let m=0;m<=3;m++) {
    const x=-7.68+m*bay;
    box(x-.25,x+.25,0,.48,base,4.86,plaster);
    box(x-.25,x+.25,.48,3.57,base,.64,sand);
    box(x-.29,x+.29,-.06,.56,3.42,3.66,sand);
    box(x-.36,x+.36,-.08,.6,1.41,1.58,ivory);
    panel(x-.13,x+.13,-.08,5,8.19,oak);
    if(!light && (m===1||m===2)) {
      box(x-.06,x+.06,-.52,0,3.68,3.77,wood);
      ring(x,-.42,6,[[3.03,.085],[3.19,.18,wood],[3.49,.21,ivory],
        [3.55,.23,wood],[3.73,.067,wood]]);
    }
  }
  // Cross wings and their large end gables.
  for(const s of sides) {
    const x=s<0?-10.34:9.75, w=s<0?2.66:3.25, t=s<0?20.84:20.25;
    turn();
    gable(x,-.43,t+.4,w+.21,8.19,11.85,true,true);
    for(let b=0;b<=1;b++) {
      turn(pi*b,x,t*b);
      const l=-w,r=(s<0&&b)?w-.53:w;
      courses(l,r,0);
      studs(l+.09,r-.09,0);
      sash(0,-.036,1.74,2.87,2.33,4);
      oriel(0,0,1.48,!b);
      if(!b) shade(0,0,4.26,1.61,1.03);
    }
    turn(s*pi/2,13*s,0);
    if(s<0) {
      for(const [u,v,z] of [[-8.34,0,0],[-14.89,-8.34,-1.78],[-t,-14.89,.53]]) {
        const m=(u+v)/2;
        courses(u,v,z);
        studs(u+.06,v-.06,z);
        oriel(m,z,1.58);
        sash(m,z-.036,1.72,2.82,2.23,4);
      }
      gable(-11.615,-2.21,2.66,3.51,8.19,11.54);
      gable(-4.05,-.33,2.63,2.13,8.19,10.91);
    } else {
      courses(0,t,0);
      studs(.08,t-.08,0);
      for(const u of [2.81,7.38,12.15,17.27]) {
        oriel(u,0,1.61);
        sash(u,-.036,1.74,2.8,2.31,4);
        if(u!==12.15) gable(u,-.36,3.07,2.24,8.19,10.83);
      }
    }
    if(s<0) for(const d of [-1,1]) {
      turn(d<0?0:pi,-13.89,d<0?8.34:14.89);
      courses(-.89,.89,0);
      studs(-.8,.8,0);
    }
    turn(-s*pi/2,s>0?6.5:-7.68,0);
    const a=s>0?-t:10.72, b=s>0?-10.72:t;
    courses(a,b,0);
    studs(a+.1,b-.1,0);
    for(const u of [a+2.51,b-2.51]) {
      oriel(u,0,1.44);
      sash(u,-.036,1.76,2.64,2.23,3);
    }
  }
  turn(pi,mid,10.72);
  courses(-7.09,7.09,0);
  studs(-7,7,0);
  for(const u of [-4.42,0,4.42]) {
    oriel(u,0,1.49);
    sash(u,-.036,1.69,2.72,2.3,4);
  }
  turn(pi/2,0,0);
  gable(5.46,-9.75,10.34,5.43,8.15,11.21,false);
  turn();
  for(const [x,z] of [[-6,6.3],[4.76,6.3],[-11.82,11.6],[11.76,11.6]]) {
    for(const s of sides) {
      const u=x+s*.51;
      box(u-.47,u+.47,z-.61,z+.61,8.14,12.65,brick);
      box(u-.55,u+.55,z-.68,z+.68,12.65,12.82,ivory,true);
      box(u-.45,u+.45,z-.58,z+.58,12.82,13.49,sand);
      box(u-.51,u+.51,z-.64,z+.64,13.49,13.65,plaster);
      if(!light) box(u-.34,u+.34,z-.38,z+.38,13.64,13.68,wood);
    }
  }
  const z=5.74;
  ring(mid,z,4,[[9.64,2.04],[12.28,1.74,roof],[12.53,1.89,oak],
    [12.53,0,wood]]);
  for(let i=0;i<4;i++) {
    turn(i*pi/2,mid,z);
    for(let j=-1;j<=1;j++) {
      const x=j*1.16;
      arch(x,-1.74,13.76,.51,.42,14.37,.14,wood);
      box(x-.65,x-.51,-1.74,-1.6,12.53,14.37,oak);
      panel(x-.51,x+.51,-1.74,13.01,13.11,wood);
      for(let m=-2;m<=2;m++) panel(x+m*.19-.03,x+m*.19+.03,-1.74,12.5,13.01,oak);
    }
  }
  turn();
  face(wood,[mid-2.04,z-2.04,14.36],[mid-2.04,z+2.04,14.36],
    [mid+2.04,z+2.04,14.36],[mid+2.04,z-2.04,14.36]);
  ring(mid,z,4,[[14.36,2.04],[14.52,2.04,oak],[16.43,.69,roof],
    [16.48,.77,wood],[16.93,.77,oak],[17.08,.86,sand],[17.08,0,lead]]);
  if(!light) for(let m=0;m<4;m++) {
    turn(m*pi/2,mid,z);
    for(let i=1;i<=8;i++) {
      const y=14.52+i*.21, w=2.04-i*1.35*.21/1.91;
      panel(-w,w,-w-.021,y,y+.04,wood);
    }
    for(let j=-3;j<=3;j++) panel(.2*j-.052,.2*j+.052,-.79,16.49,16.88,sand);
  }
  turn();
  flag(mid,z,17,21.51,3.25);
}
