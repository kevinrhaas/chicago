// SPDX-License-Identifier: GPL-3.0-or-later
// Two separate concessions on the north side of the street. See
// MIDWAY-BAZAARS.md for the Jarvis stereographs and inferred returns.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const cream='#f0dfba', white='#fff3d8', ochre='#ca974d', brass='#e0ba69';
const red='#af392d', blue='#294860', wine='#74382d', dark='#382920';
// T-4576: the three timber paints are swatches the fair's finish coat knows as wood
// (fair-materials-1893.js), a shade from the ones drawn before. As plain red-browns the
// posts, rails, gables and counters took the brick photograph: a bazaar of brick piers.
const wood='#865c3a', teak='#977654', iron='#3a4042', shade='#292524';
const slate='#605d54', tin='#949081', silk=['#954031','#ded1ac','#526776','#bb874b'];
const pi=Math.PI, signs=[-1,1];

// x along the frontage, z north into the plot. Keep the source corner
// order in the stored footprint and in the pickable ground tile.
function kit(record,y,bottom,{light,strip,slab,vertex,walkEdges,stair},start) {
  const part=record.parts[0], [a,b,d]=[0,1,3].map(i=>part.pts[(i+start)%4]);
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(d[0]-a[0],d[1]-a[1]);
  const at=(x,z)=>[0,1].map(i=>a[i]+(b[i]-a[i])*(.5+x/w)+(d[i]-a[i])*z/depth);
  const put=([x,h,z],c)=>vertex(at(x,z),y+h,c);
  function face(c,p,q,r,s) {
    put(p,c);put(q,c);put(r,c);
    if(s){put(p,c);put(r,c);put(s,c);}
  }
  const wall=(...pts)=>walkEdges(part,pts.map(p=>at(...p)));
  function box(l,r,f,b,low,top,c,cap=c) {
    const pts=[at(l,f),at(r,f),at(r,b),at(l,b)];
    for(let i=0;i<4;i++)strip(pts[i],pts[(i+1)%4],low+y,top+y,c);
    if(cap)slab(pts,top+y,cap);
  }
  const post=(x,z,r,l,h,c)=>box(x-r,x+r,z-r,z+r,l,h,c);
  function ring(x,z,profile,n=light?6:10) {
    let last,h;
    for(const [radius,level,color] of profile) {
      const row=Array.from({length:n},(_,i)=>at(x+radius*Math.cos(2*i*pi/n),z+radius*Math.sin(2*i*pi/n)));
      if(last)for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(last[i],last[j],y+h,y+level,color,row[j],row[i]);
      }
      last=row;h=level;
    }
    slab(last,y+h,profile.at(-1)[2]);
  }
  function side(x,z,dx=1,dz=0) {
    const p=(a,b,t=0)=>[x+dx*a-dz*t,b,z+dz*a+dx*t];
    const panel=(l,r,b,h,c,t=0)=>face(c,p(l,b,t),p(r,b,t),p(r,h,t),p(l,h,t));
    function line(a,b,c,d,s,color,t) {
      const r=s*.5/Math.hypot(c-a,d-b),u=(b-d)*r,v=(c-a)*r;
      face(color,p(a-u,b-v,t),p(c-u,d-v,t),p(c+u,d+v,t),p(a+u,b+v,t));
    }
    function label(text,pos,b,width,height,t,c,style='sans',relief=false) {
      lettering((ink,...pts)=>{
        const row=pts.map(q=>p(...q));
        face(ink,...row);
        if(relief&&!light)for(let i=0;i<pts.length;i++) {
          const j=(i+1)%pts.length,back=([u,v])=>p(u,v,t+.029);
          face(wood,row[j],row[i],back(pts[i]),back(pts[j]));
        }
      },text,pos,b,t,width,height,c,style);
    }
    return {p,panel,line,label};
  }
  const floor=bottom-y;
  // T-4576: the display vessels are thrown ware, so turn them round: a
  // foot ring, a swelling belly, a banded shoulder, a neck, a rolled lip
  // and a dark mouth, on enough sides that the outline is a curve. The
  // glaze colours and the sizes are the ones already here.
  function urn(x,z,h,s,c,trim) {
    // The small ware at the back of a shelf takes the shorter profile.
    const profile=light?[[.19,0],[.17,.09,trim],[.29,.3,c],[.32,.5,c],[.27,.64,trim],[.12,.81,c],[.17,1,trim]]:
      s<.95?[[.2,0],[.17,.1,trim],[.24,.21,c],[.3,.34,c],[.32,.48,c],[.31,.56,c],[.28,.63,trim],
        [.2,.73,c],[.12,.81,c],[.115,.92,c],[.17,1,trim],[.11,.96,shade]]:
      [[.2,0],[.2,.03,trim],[.17,.1,trim],[.225,.19,c],[.275,.28,c],[.308,.38,c],[.32,.48,c],
       [.315,.55,c],[.292,.62,trim],[.24,.69,c],[.175,.75,c],[.125,.8,c],[.108,.86,c],
       [.118,.92,c],[.15,.97,trim],[.17,1,trim],[.135,1,trim],[.11,.95,shade]];
    ring(x,z,profile.map(([r,a,col])=>[s*r,h+s*a,col]),light?8:s<.95?10:s<1.2?12:16);
  }
  function pole(x,z,low,h) {
    post(x,z,.044,low,h,teak);
    post(x,z,.075,h,h+.1,brass);
    return at(x,z);
  }
  return {light,side,box,ring,face,post,floor,wall,at,y,vertex,stair,pole,urn};
}

// Insert the red disk between the white bands, sharing edge stations as
// the cloth bends. Both sides ride the same wind, including in Light.
function sun(k,x,z,low,h) {
  const [e,n]=k.pole(x,z,low,h),span=2.31,H=1.54;
  const N=k.light?6:12;
  const v=(c,[u,a])=>k.vertex([e+u,n],k.y+h-.1-H/2+a,c,.94,.5,[e,-n,u,span]);
  function panel(c,a,b,d,f) {
    for(const p of [a,b,d,a,d,f,a,d,b,a,f,d])v(c,p);
  }
  let prev;
  for(let i=-1;i<=N+1;i++) {
    const u=span*(i<0?0:i>N?1:.3+.4*i/N);
    const r=i>0&&i<N?.46*Math.sqrt(1-(i*2/N-1)**2):.006;
    const now=[[u,-H/2],[u,-r],[u,r],[u,H/2]];
    if(prev)for(let j=0;j<3;j++)panel(j===1&&i>0&&i<=N?red:white,prev[j],now[j],now[j+1],prev[j+1]);
    prev=now;
  }
}

// J. F. Jarvis, LC-DIG-stereo-1s46486. The striped window shades
// are on the west. The minaret behind belongs to the next concession.
function india(record,datum,bottom,api) {
  const k=kit(record,datum,bottom,api,0);
  const {side,face,post,box,ring,light,at,pole,urn,floor}=k;
  const sand='#d7b88d', stone='#edcf9e', tile='#9f5442';
  const f=side(0,0),back=side(0,14,-1);
  const steps=[[0,.147],[.36,.294]];
  box(-6.7,6.7,4.26,14,floor,4.33,cream,tin);
  box(-6.67,6.67,.36,3.51,floor,.294,sand,stone);
  box(-1.79,1.79,0,.36,floor,.147,stone);
  k.stair(at,{left:-1.79,right:1.79,end:3.46,treads:steps});
  // Jarvis shows a second dark opening behind the four posts. The
  // depth and leaf details beyond the porch threshold are inferred.
  const doors=side(0,4.19);
  box(-1.79,1.79,3.46,4.26,.294,.364,teak,stone);
  box(-1.79,1.79,3.49,4.26,3.26,3.83,wood);
  face(dark,[-1.79,3.26,3.49],[-1.79,3.26,4.26],[1.79,3.26,4.26],[1.79,3.26,3.49]);
  f.panel(-1.79,1.79,3.36,3.72,blue,3.46);
  for(let i=-5;i<=5;i++)for(const s of signs)
    f.line(i*.29,3.37,i*.29+s*.145,3.71,.042,brass,3.43);
  for(const s of signs) {
    const inner=1.79*s,outer=6.7*s;
    box(Math.min(inner,outer),Math.max(inner,outer),3.51,4.26,floor,4.33,cream);
    f.panel(s<0?-6.67:inner,s<0?inner:6.67,.31,3.83,shade,3.49);
    post(1.86*s,3.51,.094,.293,3.82,teak);
    const x=s*.88;
    doors.panel(x-.86,x+.86,.32,3.26,wood);
    doors.panel(x-.73,x+.73,.48,1.12,teak,-.012);
    doors.panel(x-.73,x+.73,1.25,3.1,blue,-.012);
    doors.line(x-.71,2.1,x+.71,2.1,.055,brass,-.023);
    if(!light) {
      for(const i of signs)doors.line(x+.28*i,1.27,x+.28*i,3.08,.04,ochre,-.022);
      post(s*.12,4.12,.033,1.28,1.61,brass);
      for(const h of [1.28,1.57])box(s*.12-.027,s*.12+.027,4.12,4.2,h,h+.04,brass);
    }
    const a=4.24*s;
    box(a-2,a+2,3.24,3.43,3.61,3.71,wood);
    box(a-1.7,a+1.7,.62,1.75,floor,1.04,dark,teak);
    f.panel(a-1.62,a+1.62,.31,.99,blue,.6);
    for(let j=0;j<5;j++) {
      const u=a+.64*(j-2);
      urn(u,1.12,1.04,[.61,.9,.42,.68,.77][j],j%2?'#b76a43':ochre,brass);
      if(!light)for(const y of [.45,.82]) {
        f.line(u-.23,y,u,y+.12,.041,brass,.57);
        f.line(u,y+.12,u+.23,y,.041,brass,.57);
      }
    }
    // Shawls, with borders and woven diamond motifs.
    for(let j=0;j<3;j++) {
      const u=a+1.19*(j-1),b=1.34+j*.32;
      f.panel(u-.48,u+.48,b,3.66,silk[j],3.21);
      for(const m of signs) {
        const l=u+m*.48,r=u+m*.57;
        face(silk[j],f.p(l,b,3.21),f.p(r,b+.09,3.34),f.p(r,3.66,3.34),f.p(l,3.66,3.21));
        face(silk[j],f.p(l,3.66,3.21),f.p(r,3.66,3.34),f.p(r,b+.09,3.34),f.p(l,b,3.21));
      }
      if(!light)for(let i=-6;i<=6;i++) {
        const v=u+i*.071;
        face(cream,f.p(v,b-.096,3.2),f.p(v+.023,b,3.21),f.p(v-.023,b,3.21));
      }
      for(const y of [b+.08,3.51])f.panel(u-.51,u+.51,y,y+.06,brass,3.19);
      for(const m of signs) {
        f.line(u+m*.39,2.68,u,3.28,.079,cream,3.18);
        f.line(u+m*.39,2.68,u,2.11,.079,ochre,3.18);
      }
    }
    const w=side(6.7*s,8.65,0,s);
    w.panel(-5.1,5.09,.14,.43,sand,-.02);
    for(const m of signs) {
      const x=2.45*m;
      w.panel(x-1.3,x+1.3,1.1,3.59,dark,-.04);
      w.panel(x-1.4,x+1.4,.99,1.14,sand,-.09);
      if(!light)for(let j=-3;j<=3;j++) {
        w.panel(x+j*.33-.014,x+j*.33+.014,1.14,2.35,wood,-.061);
        w.panel(x-1.3,x+1.3,1.73+j*.14,1.76+j*.14,teak,-.077);
      }
      // The stripes turn down the two triangular ends in the stereo.
      const n=light?12:20;
      for(let i=0;i<n;i++) {
        const u=x+2.8*(i/n-.5),v=u+2.8/n,c=i%2?blue:white;
        face(c,w.p(u,2.37,-1.22),w.p(v,2.37,-1.22),w.p(v,3.6,-.07),w.p(u,3.6,-.07));
        face(c,w.p(u,3.6,-.07),w.p(v,3.6,-.07),w.p(v,2.37,-1.22),w.p(u,2.37,-1.22));
        w.panel(u,v,2.23,2.37,c,-1.22);
        face(c,w.p(u,2.23,-1.22),w.p((u+v)/2,2.17,-1.22),w.p(v,2.23,-1.22));
      }
      for(const t of signs) {
        const u=x+t*1.4;
        const edge=(i,base)=>w.p(u,2.37+(base?0:1.23*i/8),-1.22+1.15*i/8);
        for(let i=0;i<8;i++) {
          const a=edge(i,true),b=edge(i+1,true),c=edge(i+1,false),d=i?edge(i,false):null;
          face(i%2?blue:white,a,b,c,d);
          face(i%2?blue:white,c,b,a,d);
        }
      }
    }
    w.label('EAST INDIAN PALACE',-.4,3.88,6,.31,-.04,dark,'block',s<0);
  }
  for(let j=-2;j<=2;j++) {
    const x=j*2.51;
    back.panel(x-.69,x+.69,.8,3.17,wood,-.03);
    back.panel(x-.61,x+.61,.93,3.05,blue,-.06);
    back.line(x,.93,x,3.05,.076,stone,-.08);
  }
  for(const x of [-6.36,-2.12,2.12,6.36]) {
    post(x,.61,.286,.293,.66,sand);
    post(x,.61,.222,.65,3.64,stone);
    if(!light) {
      post(x,.61,.273,.698,.767,cream);
      post(x,.61,.263,3.34,3.411,cream);
      for(const h of [1.05,3.08])for(const s of signs) {
        f.line(x,h-.192,x+.11*s,h,.033,sand,.361);
        f.line(x+.11*s,h,x,h+.192,.033,sand,.361);
      }
    }
    post(x,.61,.309,3.47,3.68,cream);
    post(x,.61,.431,3.68,3.84,sand);
    for(const s of signs) {
      f.line(x,3.21,x+s*.69,3.85,.122,teak,.57);
      if(!light)f.line(x+s*.155,.78,x+s*.155,3.34,.034,ochre,.37);
    }
  }
  box(-6.69,6.69,.29,3.52,3.83,4.33,stone,null);
  face(dark,[-6.69,3.83,.29],[-6.69,3.83,3.51],[6.69,3.83,3.51],[6.69,3.83,.29]);
  f.label('EAST INDIAN PALACE',0,3.91,6.6,.307,.249,dark,'block',true);
  box(-7.02,7.02,-.12,14.12,4.27,4.41,teak,tile);
  box(-5.36,5.36,1.41,12.6,4.41,4.82,cream,stone);
  // Perforated diamond parapet and four small corner caps.
  for(const q of [side(0,1.48),side(5.27,7,0,1),side(0,12.53,-1),side(-5.27,7,0,-1)]) {
    q.panel(-5,5,5.37,5.48,tile);
    const n=light?11:17;
    for(let j=0;j<n;j++) {
      const a=10*j/n-5,b=10*(j+1)/n-5;
      q.line(a,4.76,b,5.39,.064,sand,0);
      q.line(a,5.4,b,4.77,.064,stone,-.016);
    }
  }
  for(const x of signs)for(const z of signs) {
    const u=x*5.26,v=7+z*5.43;
    post(u,v,.5,4.46,5.43,cream);
    ring(u,v,[[.63,5.43],[.55,5.56,teak],[.5,5.68,tile],[.4,5.82,tile],[.27,5.94,tile],
      [.126,6.03,tile],[.035,6.34,brass]],light?8:16);
    const fly=pole(x*6.31,7+z*6.2,4.32,7.69);
    roofFlag(k.vertex,fly,at(x*6.31+1.49,7+z*6.2),datum+7.62,.91,light,
      {colors:[red,cream],bands:13,canton:blue,split:.39});
  }
  // T-4576: the large dome swells in eight courses on thirty-two sides
  // (four on twenty-four showed its corners against the sky).
  ring(0,7,[[3.36,4.56],[3.44,4.99,stone],[3.38,5.14,teak],...(light?
    [[3.11,6.15],[2.6,7.13],[1.68,7.92]]:
    [[3.3,5.66],[3.11,6.15],[2.9,6.66],[2.6,7.13],[2.19,7.56],[1.68,7.92],[1.22,8.09]])
    .map(([r,h])=>[r,h,cream]),[.75,8.2,stone],[.81,8.27,teak],[.42,8.34,tile],
    [.23,8.68,teak],[.032,9.46,brass]],light?16:32);
}

// The paired Jarvis print shows the open court through the gate.
// Midway Types n177 also shows a large streaming carp above the roof.
function japan(record,datum,bottom,api) {
  const k=kit(record,datum,bottom,api,1);
  const {light,side,post,pole,face,ring,wall,box,floor,urn,at}=k;
  const f=side(0,0),steps=light?4:9;
  function lamp(x,z,y,color) {
    // T-4576: a paper lantern is a round, ribbed globe between two
    // dark hoops, not a seven-sided spindle.
    const rows=light?[[.057,y-.37],[.162,y-.32,dark],[.211,y-.15,color],
      [.157,y-.034,color],[.052,y,wood]]:
      [[.057,y-.37],[.092,y-.34,dark],[.15,y-.29,color],[.196,y-.235,color],
       [.211,y-.17,color],[.198,y-.105,color],[.155,y-.055,color],[.09,y-.025,color],[.052,y,wood]];
    ring(x,z,rows,light?6:10);
    if(!light) {
      ring(x,z,[[.212,y-.19],[.212,y-.168,brass]],10);
      post(x,z,.028,y-.461,y-.35,red);
    }
  }
  function rail(q,w,y,h,n) {
    for(const a of [y,y+h])q.panel(-w,w,a,a+.071,teak);
    const dx=2*w/n;
    for(let j=0;j<=n;j++) {
      const x=j*dx-w;
      q.panel(x-.047,x+.047,y-.058,y+h+.128,wood,-.01);
      if(j<n&&!light)for(const s of signs)
        q.line(x,y+(s>0?h:0),x+dx,y+(s<0?h:0),.038,teak,-.019);
    }
  }
  // Low lateral galleries with peaked ends, light metal seams and
  // lookout lanterns. The depth of the sales ranges is conjectural.
  function range(x,s) {
    const l=x-4.04,r=x+4.04;
    const front=side(x,.21);
    // Midway Types n177. The vases stand within dark openings over a
    // low paneled sill. Keep the stop at the front of the display.
    box(l,r,1.87,34,floor,3.77,teak,null);
    box(l,r,.21,1.87,floor,.48,wood,teak);
    box(l,r,.21,1.87,3.15,3.77,teak,null);
    face(dark,[l,3.15,.21],[l,3.15,1.87],[r,3.15,1.87],[r,3.15,.21]);
    front.panel(-4.04,4.04,.48,3.15,shade,1.64);
    for(const a of signs) {
      const v=x+a*3.96;
      box(v-.08,v+.08,.21,1.87,.48,3.15,wood);
    }
    for(let j=-1;j<=1;j++) {
      const u=j*2.58,mid=x+u;
      front.panel(u-1.17,u+1.17,.11,.386,teak,-.025);
      front.panel(u-1.24,u+1.24,.416,.51,dark,-.068);
      box(mid-.45,mid+.45,.38,1.36,.48,.64,dark,teak);
      urn(mid,.87,.64,[1.28,1.66,1.08][1+j*s],white,blue);
      if(!light)for(const a of signs) {
        urn(mid+.9*a,.77+.17*a,.48,a===s?1.02:.79,blue,cream);
        // A second rank of wares at the back, partly occluded at eye level.
        box(mid+.91*a-.22,mid+.91*a+.22,1.37,1.84,.48,1.18,wood);
        urn(mid+.91*a,1.6,1.18,.64,white,brass);
      }
    }
    for(const a of [-3.89,-1.29,1.29,3.89]) {
      post(x+a,.21,.096,floor,3.59,wood);
      if(Math.abs(a)<2) {
        front.panel(a-.143,a+.143,2.04,2.69,cream,-.117);
        front.panel(a-.143,a+.143,2.48,2.57,red,-.133);
      }
    }
    const surface=side(x-4.04*s,16,0,-s);
    const rear=side(x+4.04*s,16,0,s);
    for(const shop of [surface,rear]) {
      for(let j=0;j<10;j++) {
        const u=j*3.11-14;
        shop.panel(u-1.42,u+1.42,.6,3.1,shop===rear?wood:shade,-.034);
        shop.panel(u-1.43,u+1.43,2.64,3.04,shop===rear?tin:blue,-.057);
        if(!light||shop===surface)for(let a=-1;a<=1;a++) {
          const b=u+a*.91;
          shop.panel(b-.033,b+.033,.58,3.11,teak,-.089);
          shop.panel(u-1.42,u+1.42,2.62+a*.16,2.66+a*.16,teak,-.116);
        }
        if(shop===surface) {
          shop.panel(u-1.51,u+1.51,.51,.7,dark,-.083);
          for(let a=0;a<(light?2:4);a++) {
            const x=u+((a+.5)/(light?2:4)-.5)*2.6,t=.74+.12*(a%3);
            shop.panel(x-.23,x+.23,.73,t+.35,silk[(a+j)%4],-.055);
            shop.panel(x-.23,x+.23,t+.21,t+.26,brass,-.068);
          }
          if(j%2)lamp(x-s*4.32,16-u*s,3.24,j%3?red:cream);
        }
      }
      shop.panel(-15.75,17.96,.02,.34,wood,-.061);
    }
    // Yards contain two taller front gables and deep folding eaves.
    face(teak,[l,3.77,.21],[r,3.77,.21],[x,5.48,.21]);
    face(wood,[r,3.77,34],[l,3.77,34],[x,5.48,34]);
    for(const a of signs) {
      const p=(q,z,lift=0)=>[x+q*a,5.52-.403*q+lift,z];
      const v=x+4.57*a;
      face(a<0?tin:slate,p(a<0?4.57:0,-.16),p(a>0?4.57:0,-.16),p(a>0?4.57:0,34.22),p(a<0?4.57:0,34.22));
      front.line(0,5.5,a*4.57,3.67,.147,wood,-.398);
      const u=a<0?0:4.57,v0=4.57-u;
      face(wood,p(u,-.18,-.04),p(v0,-.18,-.04),p(v0,.25,-.04),p(u,.25,-.04));
      if(!light)for(let j=0;j<6;j++) {
        const b=.63+j*.69;
        face(a<0?slate:leadColor,p(a<0?b+.04:b,-.18,.017),p(a>0?b+.04:b,-.18,.017),
          p(a>0?b+.04:b,34.23,.017),p(a<0?b+.04:b,34.23,.017));
      }
      const p0=[v,3.64,-.09],p1=[v,3.64,34.18];
      face(dark,p0,p1,[v,3.52,34.18],[v,3.52,-.09]);
    }
    box(x-.1,x+.1,-.24,34.24,5.46,5.61,wood);
    face(tin,[x-4.36,3.45,-.84],[x+4.36,3.45,-.84],[r,4.21,.22],[l,4.21,.22]);
    face(wood,[l,4.2,.2],[r,4.2,.2],[x+4.36,3.44,-.84],[x-4.36,3.44,-.84]);
    front.panel(-4.37,4.37,3.34,3.47,wood,-1.052);
    const z=3.23;
    box(x-1.24,x+1.24,z-1.24,z+1.24,4.95,5.75,teak);
    for(const a of signs)for(const b of signs)post(x+1.07*a,z+1.07*b,.077,5.75,7.03,wood);
    for(const q of [side(x,z-1.07),side(x+1.07,z,0,1),side(x,z+1.07,-1),side(x-1.07,z,0,-1)]) {
      rail(q,1.23,5.8,.36,4);
      face(slate,q.p(-1.57,6.89,-.5),q.p(1.57,6.89,-.5),q.p(0,7.99,1.07));
      q.panel(-1.57,1.57,6.8,6.9,wood,-.5);
    }
    sun(k,x,3.22,7.87,10.21);
  }
  const leadColor='#aba592';
  range(-9.48,-1);range(9.48,1);
  // Corridor to the rear range. Only the counters and the wings stop
  // the walker, so all three gate openings stay usable at ground level.
  wall([-5.44,.21],[-13.52,.21],[-13.52,39.45],[13.52,39.45],[13.52,.21],
    [5.44,.21],[5.44,32.44],[-5.44,32.44],[-5.44,.21]);
  // Estimated paving within the boundary clipped from the Midway paths.
  const paving=['#c7b396','#cdbb9f','#cfbda2','#cbb89b'];
  const rows=light?16:32;
  for(let j=0;j<rows;j++) {
    const a=j*32.44/rows,b=(j+1)*32.44/rows;
    const n=light?3:7;
    for(let i=0;i<n;i++) {
      const x=10.88*(i/n-.5),r=x+10.88/n;
      face(paving[(i+3*j+i*j)%4],[x,.027,a],[r,.027,a],[r,.027,b],[x,.027,b]);
    }
  }
  box(-13.52,13.52,32.44,39.45,floor,3.76,teak,null);
  const rear=side(0,32.41);
  for(let j=-2;j<=2;j++) {
    const x=j*2.15;
    rear.panel(x-.96,x+.96,.08,3.38,wood);
    rear.panel(x-.82,x+.82,.95,3.14,j?shade:cream,-.05);
    for(let m=-1;m<=1;m++)rear.panel(x+m*.5-.045,x+m*.5+.045,.94,3.2,wood,-.088);
    if(j!==0)lamp(x,32.14,3.11,cream);
  }
  for(const s of signs) {
    const x=s*13.65,z=35.82-3.82*s;
    face(s>0?tin:slate,[-x,3.73,z],[x,3.73,z],[x,5.36,35.82],[-x,5.36,35.82]);
    face(teak,[x,3.73,z],[x,3.73,35.82+3.82*s],[x,5.36,35.82]);
  }
  box(-13.7,13.7,35.7,35.94,5.33,5.49,wood);
  for(const s of signs) {
    const a=3.14*s;
    wall([a-1.16,0],[a+1.16,0],[a+1.16,3.46],[a-1.16,3.46],[a-1.16,0]);
    box(a-1.14,a+1.14,.11,3.45,floor,.83,wood,cream);
    box(a-1.14,a+1.14,3.31,3.44,.78,3.36,shade);
    for(const i of signs)for(const z of [.11,3.32])
      post(a+1.02*i,z,.117,floor,4.47,teak);
    f.panel(a-.94,a+.94,.11,.77,dark,.08);
    for(let j=-1;j<2;j++) {
      urn(a+j*.56,.53,.83,.28+.11*(j+1),j?teak:blue,brass);
      if(!light)urn(a+j*.52,1.42,.83,.86,cream,blue);
    }
    const q=side(a-s*1.15,1.69,0,-s);
    q.panel(-1.43,1.43,.33,.68,red);
    for(let i=-1;i<=1;i++) {
      const u=1.29*i;
      for(let j=0;j<10;j++) {
        const p=n=>f.p(a+i*.42+.51*Math.sin(n*.18-.9),1.87+.51*Math.cos(n*.18-.9),3.24);
        face(j%2?cream:red,f.p(a+i*.42,1.87,3.24),p(j+1),p(j));
      }
      if(!light)q.panel(u-.09,u+.09,.38,.65,brass,-.04);
    }
    // Upper rail, flank sales notices and the cloth between ranges.
    box(a-1.08,a+1.08,.07,3.39,3.01,4.55,cream);
    face(dark,[a-1.08,3.01,.07],[a-1.08,3.01,3.39],[a+1.08,3.01,3.39],[a+1.08,3.01,.07]);
    f.panel(a-.87,a+.87,3.33,4.17,blue,.04);
    f.label(s>0?'WELCOME':'WORLDS FAIR',a,3.89,1.48,.154,.017,white);
    f.label(s>0?'ADMISSION FREE':'SOUVENIRS',a,3.56,1.53,.203,.017,white);
    const edge=s*4.18,outer=s*5.48;
    const sheet=(x,z)=>[x,3.58,z];
    face(cream,sheet(Math.min(edge,outer),2.2),sheet(Math.max(edge,outer),2.2),
      sheet(Math.max(edge,outer),3.14),sheet(Math.min(edge,outer),3.14));
    face(teak,sheet(Math.min(edge,outer),3.14),sheet(Math.max(edge,outer),3.14),
      sheet(Math.max(edge,outer),2.2),sheet(Math.min(edge,outer),2.2));
  }
  // The tall initial letters and final stop are visible in the Laird
  // close-up. Draw them on the recessed field of the projecting frame.
  box(-2.02,2.02,-.042,.14,3.17,4.48,cream);
  face(dark,[-2.02,3.17,-.042],[-2.02,3.17,.14],[2.02,3.17,.14],[2.02,3.17,-.042]);
  f.panel(-1.96,1.96,3.33,4.39,wood,-.076);
  f.panel(-1.89,1.89,3.38,4.35,ochre,-.095);
  f.panel(-1.864,1.864,3.416,4.314,blue,-.119);
  f.label('J',-1.62,3.57,.23,.627,-.15,white,'sans',true);
  f.label('APANESE',-.75,3.57,1.46,.536,-.15,white,'sans',true);
  f.label('B',.257,3.57,.24,.637,-.15,white,'sans',true);
  f.label('AZAAR.',1.106,3.57,1.27,.536,-.15,white,'sans',true);
  box(-4.32,4.32,-.09,3.58,4.46,4.65,wood);
  face(dark,[-4.31,4.45,-.088],[-4.31,4.45,3.58],[4.31,4.45,3.58],[4.31,4.45,-.088]);
  rail(side(0,-.07),4.23,4.67,.36,6);
  box(-3.76,3.76,3.15,3.32,4.63,6.95,dark);
  for(let j=-3;j<=3;j++) {
    const x=j*1.029;
    f.panel(x-.466,x+.466,4.78,6.67,j%2?shade:wood,3.115);
    if(!light)for(const d of signs) {
      f.panel(x+.17*d-.026,x+.17*d+.026,4.78,6.67,teak,3.09);
      f.panel(x-.46,x+.46,5.69+.29*d,5.74+.29*d,wood,3.072);
    }
  }
  for(const s of signs) {
    rail(side(4.19*s,1.7,0,s),1.68,4.67,.36,3);
    for(const z of [.15,3.26])post(3.76*s,z,.083,4.62,7.33,dark);
    post(3.59*s,3.15,.066,4.64,7.33,wood);
    f.line(s*3.99,6.97,0,4.73,.051,teak,-.071);
    // A pair of fabric swags is draped between the upper posts.
    for(let j=0;j<steps;j++) {
      const pt=(i,u)=>f.p(s*(.28+3.46*i/steps),6.97-.56*Math.sin(i*pi/steps)-u,-.11);
      const a=s<0?j+1:j,b=s<0?j:j+1;
      face(wine,pt(a,.23),pt(b,.23),pt(b,0),pt(a,0));
      face(cream,pt(a,.27),pt(b,.27),pt(b,.23),pt(a,.23));
    }
    const m=pole(2.96*s,2.3,7.93,10.67);
    roofFlag(k.vertex,m,at(2.96*s+1.96,2.3),datum+10.57,1.12,light,
      {colors:[red,white],bands:13,canton:blue});
  }
  box(-3.84,3.84,.01,3.46,6.91,7.44,wood,shade);
  box(-3.83,3.83,.04,3.4,6.89,6.98,dark);
  for(let j=0;j<15;j++) {
    const x=(j-7)*.482,h=6.9-.14*(j%2);
    lamp(x,-.028,h,j%3?cream:red);
    if(!light&&j%3===0)lamp(x,.57,h-.42,red);
  }
  // Swept roof on the upper gallery. Each long eave rises a little
  // toward the ends. Keep the ridge, fascia and soffit in both tiers.
  for(const s of signs) {
    const z=1.8-3.12*s;
    const eave=(i,d)=>[-5.53*s+11.06*s*i/steps,7.38+.36*(2*i/steps-1)**4+d,z];
    const ridge=i=>[-3.92*s+7.84*s*i/steps,8.97,1.8];
    for(let i=0;i<steps;i++) {
      const p=eave(i,0),q=eave(i+1,0),a=eave(i,-.13),b=eave(i+1,-.13);
      face(i%2?tin:leadColor,p,q,ridge(i+1),ridge(i));
      face(cream,a,b,q,p);
      face(dark,b,a,[0,7.31,1.8]);
    }
    const tip=[s*5.53,7.74,1.8+3.12*s],lip=[tip[0],7.61,tip[2]];
    face(slate,eave(steps,0),tip,ridge(steps));
    face(wood,eave(steps,-.13),lip,tip,eave(steps,0));
    face(dark,lip,eave(steps,-.13),[0,7.31,1.8]);
    box(3.75*s-.62,3.75*s+.62,.05,3.44,7.14,7.62,teak);
    box(3.75*s-.95,3.75*s+.95,-.26,3.77,7.48,7.66,wood);
    for(const x of [-3.76,0,3.76])post(x,1.72-s*1.61,.084,7.21,7.57,wood);
  }
  box(-4.03,4.03,1.7,1.9,8.86,9.12,wood,cream);
  for(let i=0;i<steps;i++) {
    const a=(t,h)=>f.p((t/steps-.5)*2.8,h+.47*Math.sin(t*pi/steps),-1.35);
    face(ochre,a(i,7.31),a(i+1,7.31),a(i+1,7.48),a(i,7.48));
    face(wood,f.p((i/steps-.5)*2.8,7.25,-1.343),f.p(((i+1)/steps-.5)*2.8,7.25,-1.343),
      a(i+1,7.31),a(i,7.31));
  }
  // A forked wind streamer, cut into alternating scaled bands. Every
  // panel shares its edge stations so the pattern flexes with the cloth.
  const [e,n]=pole(4.14,3.11,3.9,11.72),count=light?9:16;
  const carp=(i,j)=>{
    const a=i/count,r=.407-.166*a+.055*Math.sin(pi*a);
    const u=4.16*a-(i===count?.34*(1-Math.abs(j)/3):0);
    return [u,11.03+r*j/3];
  };
  function patch(color,...pts) {
    for(const p of [0,1,2,0,2,3,0,2,1,0,3,2]) {
      const [u,h]=pts[p];
      k.vertex([e+u,n],datum+h,color,.94,.5,[e,-n,u,4.16]);
    }
  }
  for(let i=0;i<count;i++)for(let j=-3;j<3;j++) {
    const c=!i?wine:i===1?(j===1?dark:white):i===2?ochre:(i+j)%2?blue:tin;
    patch(c,carp(i,j),carp(i+1,j),carp(i+1,j+1),carp(i,j+1));
  }
}
export const bazaarsMidway=[['midway_25',japan],['midway_42',india]];
