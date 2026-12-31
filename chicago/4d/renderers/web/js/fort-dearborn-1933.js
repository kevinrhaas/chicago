// The Fort Dearborn replica of 1933 (T-4604). Sanborn image 3 gives the plan
// and heights; the Official Guide's plate on p. 128 gives everything a visitor
// sees from the yard. See LINCOLN.md for what the plate shows and what is
// inferred on the sides it does not.
import { facadeFrame } from './exhibition-facades-1933.js';
import { logWork } from './log-walls-1933.js';
import { lampRow } from './night-lamps-1933.js';

const mix=(a,b,t=.5)=>a.map((x,i)=>x+(b[i]-x)*t);
const centre=pts=>pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const logs=['#9b7d5c','#8c6e4f','#a68862','#85694d','#957555','#7d6248'];
const chink='#e2d8c3', oak='#5b4534', iron='#2c2a28', bark='#6f5945';
const shakes=['#6d5a48','#62503f','#776250','#5a4a3b'];
const stones=['#efe6d4','#e2d7c2','#f4ecdc','#d6c9b2'], bed='#b7ab95';

function edges(pts,visit) {
  pts.forEach((p,i)=>visit(p,pts[(i+1)%pts.length],i));
}
const anticlockwise=pts=>pts.reduce((s,[x,y],i)=>{
  const [u,v]=pts[(i+1)%pts.length];
  return s+x*v-y*u;
},0)>0 ? pts : [...pts].reverse();
const ringOf=(e,n,r,count,turn=0)=>Array.from({length:count},(_,j)=>{
  const t=turn+j*2*Math.PI/count;
  return [e+r*Math.cos(t),n+r*Math.sin(t)];
});

export function drawFortDearborn(record,datum,bottom,api) {
  const {parts}=record, {strip,slab,vertex,light}=api;
  const frame=facadeFrame(datum,api), kit=logWork(datum,api,lampRow(record.id));
  const {box,wall,opening,fit,slope,rubble,pale,round,hash}=kit;
  const PITCH=light ? .292 : .262;
  const base=bottom-datum, mast=[2295.2,-4515.6];
  const spec=side=>({pitch:PITCH,half:side%2===1,tones:logs,chink,foot:base});
  // Is this the face that looks on the parade ground?
  const facesYard=(a,b,c)=>{
    const m=mix(a,b);
    return (m[0]-c[0])*(mast[0]-m[0])+(m[1]-c[1])*(mast[1]-m[1]);
  };
  const hole=(side,x,w,y0,y1,extra={})=>({x0:x-w/2,x1:x+w/2,y0:y0>.1 ? fit(y0,spec(side)) : .03,y1:fit(y1,spec(side)),...extra});

  // An overhanging hipped roof. The soffit closes it and the rafter ends show.
  function eaves(pts,out,y,top,high,seed) {
    const c=centre(pts);
    const skirt=pts.map((p,i)=>{
      const q=pts[(i+3)%4], s=pts[(i+1)%4];
      const u=span(p,q),v=span(p,s);
      return [0,1].map(k=>p[k]+(p[k]-q[k])/u*out+(p[k]-s[k])/v*out);
    });
    edges(skirt,(a,b,i)=>{
      const j=(i+1)%4, f=frame(a,b);
      slope(a,b,top[j],top[i],y,high,shakes,{gauge:.19,seed:seed+i});
      strip(a,b,datum+y-.1,datum+y+.01,'#4a392c');
      // Underside, dark where it meets the wall.
      const P=(p,t)=>vertex(p,datum+y-.1,t);
      P(b,'#5b4736');P(a,'#5b4736');P(pts[i],'#2e241c');
      P(b,'#5b4736');P(pts[i],'#2e241c');P(pts[j],'#2e241c');
      const n=Math.round(f.w/(light ? 1.15 : .62));
      for (let k=0;k<n;k++) {
        const x=(k+.5)*f.w/n;
        box(f,x-.055,x+.055,y-.2,y-.1,-out*.92,-.05,'#6a5240','#46362a');
      }
    });
    return c;
  }

  function range(p,i) {
    const pts=anticlockwise(p.pts), c=centre(pts), eave=4.19, ridge=5.95;
    const long=[0,1,2,3].filter(k=>span(pts[k],pts[(k+1)%4])>span(pts[(k+1)%4],pts[(k+2)%4]));
    const court=long.sort((a,b)=>facesYard(pts[b],pts[(b+1)%4],c)-facesYard(pts[a],pts[(a+1)%4],c))[0];
    edges(pts,(a,b,k)=>{
      const f=frame(a,b), w=f.w, yard=k===court, holes=[];
      if (yard) {
        // The east range on the plate: doors near both ends, a window beside
        // each, four windows above, every sash with one shutter laid back
        // toward the nearer end. The longer ranges repeat the bay.
        const units=w>13 ? 2 : 1, U=w/units;
        for (let u=0;u<units;u++) {
          const at=t=>U*(u+t);
          for (const t of [.165,.815]) holes.push(hole(k,at(t),.86,0,1.98,{kind:'door'}));
          for (const [t,s] of [[.36,-1],[.595,1]]) holes.push(hole(k,at(t),.58,.8,1.75,{shutter:s}));
          for (const [t,s] of [[.2,-1],[.38,-1],[.6,1],[.79,1]]) holes.push(hole(k,at(t),.58,2.9,3.85,{shutter:s}));
        }
      } else if (long.includes(k)) {
        const n=Math.max(2,Math.round(w/3.8));
        for (let j=0;j<n;j++) holes.push(hole(k,(j+.5)*w/n,.5,2.9,3.7,{shutter:j<n/2 ? -1 : 1}));
      }
      wall(f,{...spec(k),to:eave,holes,seed:i*7+k});
      for (const h of holes) opening(f,h);
      if (!yard) return;
      // Ends of the floor beams, over the doors.
      const joists=Math.round(w/1.22);
      round(()=>{
        for (let j=0;j<joists;j++) {
          const x=(j+.5)*w/joists, r=.115, y=2.38, n=light ? 6 : 9;
          const at=(q,d,s=1)=>[x+r*s*Math.cos(q),y+r*s*Math.sin(q),d];
          for (let q=0;q<n;q++) {
            const u=q*2*Math.PI/n, v=(q+1)*2*Math.PI/n;
            kit.quad(f,at(v,.05),at(v,.3),at(u,.3),at(u,.05),oak);
            kit.tri(f,[x,y,.3],at(u,.3),at(v,.3),'#a98a63','#54402f');
          }
        }
      },50,50);
      // The plate shows long settles under the windows.
      for (let u=0;u<(w>13 ? 2 : 1);u++) {
        const U=w>13 ? w/2 : w, x=U*(u+.49), r=Math.min(1.25,U*.17);
        box(f,x-r,x+r,.4,.47,.16,.5,'#8d7254','#5f4a37');
        for (const s of [-1,1]) box(f,x+s*(r-.2)-.05,x+s*(r-.2)+.05,0,.4,.2,.46,'#6f5842','#4f3e2f');
      }
    });
    const [u,v]=long.includes(0) ? [0,1] : [1,2];
    const w=span(pts[u],pts[v]), d=span(pts[v],pts[(v+1)%4]);
    const half=(w-d*.82)/2/w, m0=mix(pts[(u+3)%4],pts[u]), m1=mix(pts[v],pts[(v+1)%4]);
    const ends=[mix(c,m0,2*half),mix(c,m1,2*half)];
    const top=[];top[u]=top[(u+3)%4]=ends[0];top[v]=top[(v+1)%4]=ends[1];
    eaves(pts,.62,eave,top,ridge,i*5);
    cap(top,ridge);
    // Rubble stack a little off the middle of the ridge.
    const s=mix(c,ends[1],.18);
    stack(s,pts[u],pts[v],ridge-.55,ridge+1.02);
  }
  // Two boards along the ridge.
  function cap(top,y) {
    const [a,b]=[top[0],top.find(p=>span(p,top[0])>.1)];
    const f=frame(a,b);
    box(f,-.1,f.w+.1,y-.03,y+.045,-.11,.11,'#5c4b3d','#43362b');
    const g=frame(b,a);
    g.panel(-.1,g.w+.1,y-.03,y+.045,'#43362b',.11);
  }
  function stack([x,n],a,b,lo,hi) {
    const u=span(a,b), dx=(b[0]-a[0])/u, dn=(b[1]-a[1])/u;
    const P=(s,t)=>[x+s*dx-t*dn,n+s*dn+t*dx];
    const count=light ? 5 : 9;
    for (let k=0;k<count;k++) {
      const r=.4+.035*(hash(k+x)-.3)+(k===count-1 ? .05 : 0);
      const pts=[P(-r,-r),P(r,-r),P(r,r),P(-r,r)];
      const y=lo+(hi-lo)*k/count, h=lo+(hi-lo)*(k+1)/count;
      edges(pts,(p,q,j)=>{
        const f=frame(p,q);
        rubble(f,f.w/2,()=>f.w/2,y,h,{tints:stones,bed,course:h-y,length:.3,seed:k*4+j,d:.03});
      });
      slab(pts,datum+h,k===count-1 ? '#2a241f' : '#b7ab95');
    }
  }

  function blockhouse(p,i) {
    // One plumb box of logs to the eaves, a low hipped roof and a square log
    // lookout with a long slit in each side, as the plate has it.
    const pts=anticlockwise(p.pts), c=centre(pts), eave=4.45, shoulder=6.0, lookout=7.12, peak=8.1;
    const faces=pts.map((a,k)=>facesYard(a,pts[(k+1)%4],c));
    const court=faces.indexOf(Math.max(...faces));
    edges(pts,(a,b,k)=>{
      const f=frame(a,b), w=f.w, holes=[hole(k,w*.5,.5,2.95,3.72,{shutter:k%2 ? 1 : -1})];
      if (k===court) holes.push(hole(k,w*.5,.98,0,2.02,{kind:'door'}));
      else for (const t of [.25,.75]) holes.push(hole(k,w*t,.5,1.25,1.5,{open:true}));
      wall(f,{...spec(k),to:eave,holes,seed:60+i*9+k});
      for (const h of holes) opening(f,h,{trim:h.open ? .045 : .075});
    });
    const drum=pts.map(v=>mix(c,v,.64));
    eaves(pts,.66,eave,drum,shoulder,70+i*5);
    edges(drum,(a,b,k)=>{
      const f=frame(a,b), w=f.w, o={...spec(k),from:shoulder-.12,foot:shoulder-.2,pitch:.235};
      const slit={x0:w*.2,x1:w*.8,y0:fit(6.45,o),y1:fit(6.72,o),open:true};
      wall(f,{...o,to:lookout,holes:[slit],seed:90+i*9+k,ext:.2});
      opening(f,slit,{trim:.04,deep:.8});
    });
    eaves(drum,.42,lookout,[c,c,c,c],peak,80+i*5);
  }

  function magazine(p) {
    // Pale rubble under a stone barrel vault, not a gable: the plate looks
    // straight at the arched end, its door, two slits and one high opening.
    const pts=anticlockwise(p.pts), c=centre(pts), spring=2.3, crown=4.85;
    // The arch spans the longer way: its end looks west over the grass and the
    // low side wall runs off to the right, as they stand on the plate.
    const faces=pts.map((a,k)=>span(a,pts[(k+1)%4])>6 ? facesYard(a,pts[(k+1)%4],c) : -Infinity);
    const court=faces.indexOf(Math.max(...faces));
    edges(pts,(a,b,k)=>{
      const f=frame(a,b), w=f.w, arched=(k-court)%2===0, x=w/2;
      const reach=y=>!arched||y<=spring ? w/2 : w/2*Math.sqrt(Math.max(0,1-((y-spring)/(crown-spring))**2));
      const holes=k===court ? [{x0:x-.42,x1:x+.42,y0:.03,y1:1.87,kind:'door'},
        {x0:x-1.45,x1:x-1.31,y0:.95,y1:1.72,open:true},{x0:x+1.31,x1:x+1.45,y0:.95,y1:1.72,open:true},
        {x0:x-.21,x1:x+.21,y0:3.05,y1:3.5,open:true}] : [];
      strip(a,b,bottom,datum+.02,bed);
      rubble(f,x,reach,.02,arched ? crown-.02 : spring,{tints:stones,bed,course:.165,length:.34,holes,seed:200+k});
      for (const h of holes) opening(f,h,{jamb:h.kind==='door' ? '#8f7758' : '#b7ab95',proud:.06,trim:h.kind==='door' ? .08 : .03,deep:.9});
      if (k===court) {
        box(f,x+.72,x+2.2,.4,.47,.14,.48,'#8d7254','#5f4a37');
        for (const t of [.88,2.0]) box(f,x+t,x+t+.09,0,.4,.18,.44,'#6f5842','#4f3e2f');
      }
    });
    // The vault, laid in rows of stone that shade as one curve.
    const a=pts[court], b=pts[(court+1)%4], d=pts[(court+2)%4], e=pts[(court+3)%4];
    const rows=light ? 12 : 20, along=light ? 5 : 11;
    const point=(t,s)=>{
      const q=Math.PI*t, x=(1+Math.cos(q))/2;   // from the right wall over to the left
      const over=1.012;
      return [mix(mix(a,b,.5+(x-.5)*over),mix(e,d,.5+(x-.5)*over),-.015+1.03*s),spring+(crown-spring)*Math.sin(q)*over];
    };
    round(()=>{
      for (let j=0;j<rows;j++) for (let s=0;s<along;s++) {
        const shift=j%2 ? .4/along : 0, u0=s ? (s+0)/along+shift : 0, u1=s===along-1 ? 1 : (s+1)/along+shift;
        const tint=stones[Math.floor(hash(j*23+s)*4)];
        const [p,q,r,t]=[point(j/rows,u0),point(j/rows,u1),point((j+1)/rows,u1),point((j+1)/rows,u0)];
        for (const [xy,y] of [p,q,r,p,r,t]) vertex(xy,datum+y,tint);
      }
    },34,60);
  }

  function palisade(p,i) {
    // Sharpened posts, the two faces of one row. The plate looks away from it.
    const pts=anticlockwise(p.pts), h=p.height_m;
    edges(pts,(a,b,k)=>{
      const f=frame(a,b);
      strip(a,b,bottom,datum+h-.5,'#3e3126');
      if (f.w<1) return;
      const n=Math.round(f.w/(light ? .3 : .235)), r=f.w/n*.52;
      round(()=>{
        for (let j=0;j<n;j++) {
          const id=i*400+(k%2 ? n-1-j : j);
          pale(f,(j+.5)*f.w/n,r,h-.42+.14*hash(id),logs[Math.floor(hash(id+.5)*logs.length)],-.06);
        }
      },66,66);
    });
    slab(pts,datum+h-.5,'#3e3126');
  }

  parts.forEach((p,i)=>i<2 ? blockhouse(p,i) : i<6 ? range(p,i) : i===6 ? magazine(p) : palisade(p,i));
  yard();

  function yard() {
    const [e,n]=mast, top=datum+21.336;
    // The fair's paving stands 0.082 m over the ground and is drawn biased toward
    // the eye. At 0.105 m the grass lost to it and the yard looked paved over.
    const turf=.16;
    const foot=ringOf(e,n,.565,12);
    // Stone-edged square of grass, set square with the ranges.
    const q=parts[2].pts, along=frame(q[1],q[0]);
    const spot=(x,z)=>along.xy(x,z).map((v,i)=>v-q[1][i]+mast[i]);
    const grass=[spot(-8,-8),spot(-8,8),spot(8,8),spot(8,-8)];
    strip(grass[0],grass[1],bottom,datum+turf,bed);
    edges(anticlockwise(grass),(a,b)=>strip(a,b,bottom,datum+turf,bed));
    slab(grass,datum+turf,'#697442');
    api.decks.push({id:'fort_dearborn_1933:lawn',kind:'terrace',noFall:true,pts:grass,y:datum+turf});
    const stone=(pts,y,h,id)=>{
      const tint=stones[Math.floor(hash(id)*4)], sorted=anticlockwise(pts);
      edges(sorted,(a,b)=>strip(a,b,datum+y,datum+h,bed,mix(b,centre(sorted),.06),mix(a,centre(sorted),.06)));
      slab(sorted.map(p=>mix(p,centre(sorted),.06)),datum+h,tint);
    };
    edges(anticlockwise(grass),(a,b,k)=>{
      const f=frame(a,b), m=light ? 24 : 52;
      for (let j=0;j<m;j++) {
        const id=k*100+j, x=j*f.w/m, w=f.w/m*.93;
        const o=.03+.08*hash(id+.2), z=-.17-.1*hash(id+.4);
        stone([f.xy(x,o),f.xy(x+w,o+.03),f.xy(x+w,z),f.xy(x,z-.03)],.02,turf+.05+.05*hash(id+.6),id);
      }
    });
    // Two rough courses of flat stones round the staff and dark earth inside.
    const rim=ringOf(e,n,2.53,light ? 16 : 32);
    edges(rim,(a,b)=>strip(a,b,bottom,datum+turf+.008,bed));
    slab(rim,datum+turf+.008,'#4b4a30');
    api.decks.push({id:'fort_dearborn_1933:circle',kind:'terrace',noFall:true,pts:rim,y:datum+turf+.008});
    for (let c=0;c<2;c++) {
      const m=light ? 14 : 22;
      for (let j=0;j<m;j++) {
        const id=c*50+j, a0=(j+c*.5)*2*Math.PI/m, a1=a0+2*Math.PI/m*.95;
        const r=2.56+.09*hash(id), s=2.16-.1*hash(id+.3)+c*.04;
        const P=(t,l)=>[e+l*Math.cos(t),n+l*Math.sin(t)];
        stone([P(a0,r),P(a1,r-.03),P(a1,s),P(a0,s)],.03+c*.13,turf+.05+c*.095+.02*hash(id+.8),id+7);
      }
    }
    // Upright planks round the foot of the staff, with an iron band.
    const f=frame(spot(-8.75,5.1),spot(-8.55,5.1));
    const post=[f.xy(0,0),f.xy(.2,0),f.xy(.2,-.2),f.xy(0,-.2)];
    api.walkEdges(parts[6],[...parts[6].pts,parts[6].pts[0]],[...foot,foot[0]],[...post,post[0]]);
    const planks=ringOf(e,n,.565,light ? 12 : 18);
    round(()=>edges(planks,(a,b,k)=>{
      const f=frame(a,b), t=logs[k%logs.length];
      strip(a,b,bottom,datum+1.5+.07*hash(k),t);
      if (!light) f.panel(f.w-.02,f.w,.05,1.5,oak,.004);
    }),20,20);
    slab(planks,datum+1.5,oak);
    round(()=>edges(ringOf(e,n,.583,light ? 12 : 18),(a,b)=>strip(a,b,datum+1.27,datum+1.36,iron)),40,40);
    const collar=ringOf(e,n,.4,light ? 10 : 14);
    round(()=>edges(collar,(a,b)=>strip(a,b,datum+1.5,datum+1.78,'#a98f6c')),40,40);
    slab(collar,datum+1.78,'#7d6248');
    // A peeled tree with its knots left on, drawn down toward the truck.
    const sides=light ? 8 : 12, joints=light ? 9 : 17;
    const radius=t=>.165-.08*t;
    round(()=>{
      for (let j=0;j<joints;j++) {
        const t=j/joints, u=(j+1)/joints, y=datum+1.7+(21.336-1.7)*t, h=datum+1.7+(21.336-1.7)*u;
        const a=ringOf(e,n,radius(t),sides), b=ringOf(e,n,radius(u),sides);
        const knot=y+(h-y)*.93, k=a.map((p,i)=>mix(p,b[i],.93));
        for (let i=0;i<sides;i++) {
          const l=(i+1)%sides;
          strip(a[i],a[l],y,knot,j%3===1 ? '#a48b69' : '#b39a76',k[l],k[i]);
          strip(k[i],k[l],knot,h,'#6b5540',b[l],b[i]);
        }
      }
    },50,50);
    const ball=ringOf(e,n,.16,sides);
    edges(ball,(a,b)=>strip(a,b,top-.02,top+.1,'#c9a75e',b,a));slab(ball,top+.1,'#c9a75e');
    // The yard bell on its post, in the foreground of the plate.
    edges(anticlockwise(post),(a,b)=>strip(a,b,bottom,datum+2.75,bark));
    slab(post,datum+2.75,oak);
    const yoke=light ? 8 : 14;
    for (let j=0;j<yoke;j++) {
      const at=(k,r)=>{const t=Math.PI*(1+k/yoke);return [.1+r*Math.cos(t),3.02+r*Math.sin(t)];};
      const [a,b,c,d]=[at(j,.3),at(j+1,.3),at(j+1,.24),at(j,.24)];
      for (const [g,s] of [[-.07,-1],[-.13,1]]) {
        const o=s<0 ? [a,b,c,d] : [d,c,b,a];
        kit.quad(f,...o.map(([x,y])=>[x,y,g]),iron);
      }
      kit.quad(f,[...a,-.13],[...b,-.13],[...b,-.07],[...a,-.07],iron);
      kit.quad(f,[...d,-.07],[...c,-.07],[...c,-.13],[...d,-.13],iron);
    }
    const [be,bn]=f.xy(.1,-.1), profile=[[3.02,.29],[3.07,.255],[3.17,.2],[3.33,.165],[3.42,.1],[3.45,.03]];
    round(()=>{
      for (let j=1;j<profile.length;j++) {
        const m=light ? 10 : 16, a=ringOf(be,bn,profile[j-1][1],m), b=ringOf(be,bn,profile[j][1],m);
        edges(a,(p,q,i)=>strip(p,q,datum+profile[j-1][0],datum+profile[j][0],'#3d3a35',b[(i+1)%m],b[i]));
      }
    },50,60);
    const mouth=ringOf(be,bn,.29,light ? 10 : 16).reverse();
    slab(mouth,datum+3.02,'#1c1a18');
    if (!light) {
      const halyard=ringOf(e+.41,n,.018,4), head=ringOf(e+.115,n,.018,4);
      edges(halyard,(a,b,k)=>strip(a,b,datum+1.55,top-.18,oak,head[(k+1)%4],head[k]));
    }
    api.flags?.fly([e,n],top-.18,4.3,2.25,'#fff0cc',{sheet:2});
  }
}
