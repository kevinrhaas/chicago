/** T-4635. Two eating places by the 23rd Street plaza. The Walgreen drug store
 * follows the Kaufmann & Fabry view of 1933: a pale twelve-sided drum over an
 * open shop front, a deep round canopy with the name standing on it, and a
 * tall lettered shaft. No picture of the restaurant near the diorama is on
 * file, so its open lunch counter, stools, awning and signs are reconstructed.
 * See STALLS.md. Heights are metres above the building's datum. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { SHOWROOM, showroomRoom, showroomPaint, orientedFace } from './showrooms-1933.js';

const cream='#faedcf', chrome='#bfc8c5', steel='#81969e', iron='#453a31';
const goods=['#b44030','#17767b','#e3a639','#f5eacb','#325273','#985329','#406852'];
const rad=Math.PI/180;

// Upright solids stood on a plan point; `sides` sets how round.
function kit(datum,api) {
  const {strip,slab}=api;
  const ring=([e,n],r,sides)=>Array.from({length:sides},(_,i)=>{
    const a=(i+.5)*2*Math.PI/sides;
    return [e+r*Math.cos(a),n+r*Math.sin(a)];
  });
  function tube(c,r,lo,hi,sides,tint,r2=r,cap=tint) {
    const a=ring(c,r,sides), b=ring(c,r2,sides);
    for(let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      strip(a[i],a[j],datum+lo,datum+hi,tint,b[j],b[i]);
    }
    if(cap) slab(b,datum+hi,cap);
  }
  // A closed box in a facade frame, z measured outwards to its middle.
  function box(f,x,z,w,d,lo,hi,tint,top=tint) {
    const p=[f.xy(x-w/2,z+d/2),f.xy(x+w/2,z+d/2),f.xy(x+w/2,z-d/2),f.xy(x-w/2,z-d/2)];
    for(let i=0;i<4;i++) strip(p[i],p[(i+1)%4],datum+lo,datum+hi,tint);
    slab(p,datum+hi,top);
  }
  return {tube,box};
}

function walgreen(record,datum,bottom,api) {
  const {strip,slab,round,light}=api, frame=facadeFrame(datum,api);
  const panes=api.glazing ? facadeFrame(datum,api.glazing) : null;
  const {tube,box}=kit(datum,api), quad=orientedFace(api.vertex);
  const [wing,drum]=record.parts;
  const dark=wing.wall, pale=drum.wall;
  // The dark block behind the drum keeps its plan, height and south door.
  api.draw({...wing,accent:dark},datum,bottom);

  const c=[0,1].map(k=>drum.pts.reduce((s,p)=>s+p[k]/drum.pts.length,0));
  const P=(r,a)=>[c[0]+r*Math.cos(a*rad),c[1]+r*Math.sin(a*rad)];
  const face=(r,a,half)=>frame(P(r/Math.cos(half*rad),a-half),P(r/Math.cos(half*rad),a+half));
  // Angles run counterclockwise from east. The wing covers the south side.
  const FRONT=40, from=-5, bays=12, bay=15, to=from+bays*bay, start=-20, end=190;
  const soffit=2.78, lip=3.2, glass=6.48, edge=8.9, top=drum.height_m;

  // Upper drum. The photograph shows twelve flat faces meeting at sharp
  // arrises, so each face stops a finger short of a slim corner bead.
  const pts=drum.pts, n=pts.length;
  for(let i=0;i<n;i++) {
    const f=frame(pts[i],pts[(i+1)%n]);
    f.panel(.03,f.w-.03,lip-.1,top,pale,0);
    f.panel(0,f.w,top-.12,top+.05,dark,.05);
    f.panel(-.035,.035,lip-.1,top-.12,'#e6cf9f',.012);
  }
  slab(pts,datum+top,drum.roof);
  // Behind the canopy's two ends the wall runs down to the ground.
  for(let a=to;a<215;a+=10)strip(P(6.6,a),P(6.6,a+10),bottom,datum+lip,pale);
  for(let a=from-24;a<from;a+=12)strip(P(6.6,a),P(6.6,a+12),bottom,datum+lip,pale);

  // The shop: a real shallow room, lit at night with the fair's showrooms.
  api.region(SHOWROOM);
  const depth=3.3;
  // Plastered partitions close the room where the wing begins.
  for(const [a,s] of [[from,1],[to,-1]]) {
    const u=[-Math.sin(a*rad)*s,Math.cos(a*rad)*s,0];
    quad([P(glass,a),P(depth,a)].flatMap((v,i)=>i ? [[...v,datum+soffit],[...v,datum+.09]] : [[...v,datum+.09],[...v,datum+soffit]]),u,'#d9c9a6');
  }
  for(let i=0;i<bays;i++) {
    const a=from+i*bay, b=a+bay;
    const [p,q,s,t]=[P(glass,a),P(glass,b),P(depth,b),P(depth,a)];
    const mid=P(1,(a+b)/2), out=[mid[0]-c[0],mid[1]-c[1],0];
    quad([p,q,s,t].map(v=>[...v,datum+.09]),[0,0,1],showroomPaint.floor);
    quad([p,q,s,t].map(v=>[...v,datum+soffit-.02]),[0,0,-1],showroomPaint.ceiling);
    quad([[...t,datum+.09],[...s,datum+.09],[...s,datum+soffit],[...t,datum+soffit]],out,'#d9c9a6');
    if(!light || i%2===0) {
      const l=face(4.9,(a+b)/2,4);
      quad([l.xy(0,.2),l.xy(l.w,.2),l.xy(l.w,-.2),l.xy(0,-.2)].map(v=>[...v,datum+soffit-.05]),[0,0,-1],showroomPaint.lamp);
    }
    // Drug-store shelving round the back wall.
    const wall=face(depth+.02,(a+b)/2,bay/2-.4), rows=light ? 2 : 4, count=light ? 3 : 6;
    for(let k=0;k<rows;k++) {
      const y=1.16+k*(light ? .62 : .36);
      wall.ledge(0,wall.w,y-.04,y,'#75513a',.2);
      for(let j=0;j<count;j++) {
        const w=wall.w/count*.7, h=.17+.1*((i*5+j*3+k)%3)/2;
        wall.ledge(wall.w*(j+.5)/count-w/2,wall.w*(j+.5)/count+w/2,y,y+h,goods[(i*3+j*5+k*2)%7],.13);
      }
    }
    const door=i===2||i===3;
    if(!door) {
      // Show windows: stepped shelves close behind the glass.
      const f=face(5.72,(a+b)/2,bay/2-1.1), steps=light ? 2 : 3, m=light ? 4 : 6;
      for(let k=0;k<steps;k++) {
        const y=.5+k*(light ? .62 : .46), z=.52-.18*k;
        box(f,f.w/2,z-.15,f.w,.3,y-.05,y,cream);
        for(let j=0;j<m;j++) {
          const tint=goods[(i*2+j*3+k)%7], x=f.w*(j+.5)/m, h=.16+.05*((i+j*2+k)%4);
          if(!light && (i+k)%2) {
            const at=f.xy(x,z-.15);
            tube(at,.055,y,y+h*.7,6,tint,.055);
            tube(at,.055,y+h*.7,y+h+.05,6,tint,.02,cream);
          } else box(f,x,z-.15,f.w/m*.62,.15,y,y+h,tint,cream);
        }
      }
    }
  }
  // The soda fountain faces the doors, with a mirror over the back bar.
  for(let a=FRONT-30;a<FRONT+30;a+=light ? 15 : 7.5) {
    const half=light ? 7.5 : 3.75, f=face(4.45,a+half,half);
    f.panel(0,f.w,.09,1.0,'#17767b',0);
    f.panel(0,f.w,.2,.27,chrome,.015);
    f.panel(0,f.w,.82,.88,chrome,.015);
    f.ledge(0,f.w,1,1.06,cream,.12);
    slab([f.xy(0),f.xy(f.w),f.xy(f.w,-.45),f.xy(0,-.45)],datum+1.05,cream);
  }
  for(const a of light ? [22,40,58] : [16,24,32,40,48,56,64]) {
    const seat=P(5.05,a);
    tube(seat,.045,.09,.7,light?4:8,chrome);
    tube(seat,.17,.7,.78,light?8:14,'#b44030');
  }
  for(const a of [30,50]) {
    tube(P(4.2,a),.13,1.06,1.5,light?8:14,chrome);
    tube(P(4.2,a),.13,1.5,1.62,light?8:14,chrome,.03);
  }
  api.region(null);

  for(let i=0;i<bays;i++) {
    const f=face(glass,from+(i+.5)*bay,bay/2), door=i===2||i===3;
    const pane=panes?.(f.xy(0),f.xy(f.w));
    f.panel(0,f.w,2.5,soffit,dark,.02);
    if(door) {
      f.ledge(0,f.w,0,.09,'#cac6b9',.25);
      for(const x of [.03,f.w/2,f.w-.03]) f.ledge(x-.035,x+.035,.09,2.5,chrome,.05,steel);
      f.panel(0,f.w,2.1,2.17,chrome,.04);
      f.panel(0,f.w,.09,.3,chrome,.03);
      if(!light) for(const x of [f.w/2-.16,f.w/2+.16]) f.ledge(x-.02,x+.02,.9,1.3,'#b7924e',.12);
    } else {
      f.panel(0,f.w,0,.4,dark,.02);
      f.ledge(0,f.w,.4,.46,chrome,.08,steel);
      f.ledge(-.03,.03,.46,2.5,chrome,.05,steel);
      f.panel(0,f.w,2.44,2.5,chrome,.04);
    }
    pane?.panel(.04,f.w-.04,door ? .3 : .46,2.44,0,.01);
  }

  // Canopy: pale soffit, dark lip with a bright bead, and a walk-on top.
  const step=light ? 7.5 : 3.75;
  round(()=>{
    for(let a=start;a<end-.01;a+=step) {
      const b=a+step, [p,q]=[P(edge,a),P(edge,b)], [s,t]=[P(glass-.1,b),P(glass-.1,a)];
      strip(p,q,datum+soffit+.06,datum+lip,dark);
      strip(q,p,datum+soffit,datum+soffit,pale,t,s);
      strip(P(edge+.02,a),P(edge+.02,b),datum+soffit,datum+soffit+.06,chrome);
      strip(p,q,datum+lip,datum+lip,drum.roof,s,t);
    }
  });
  for(const [a,s] of [[start,1],[end,-1]]) {
    const [u,v]=[P(edge,a),P(glass-.1,a)];
    strip(s>0?v:u,s>0?u:v,datum+soffit,datum+lip,dark);
  }
  // Two slim posts frame the entrance, each with a squat dark pylon.
  for(const a of [FRONT-23,FRONT+23]) {
    const f=face(8.35,a,2);
    box(f,f.w/2,0,.13,.13,0,soffit,dark);
    box(f,f.w/2+(a<FRONT ? .3 : -.3),-.05,.36,.36,0,1.3,dark);
  }
  // Floodlights on the canopy light the drum above.
  for(let a=start+12;a<end;a+=light ? 42 : 21) {
    const f=face(8.1,a,1.2);
    box(f,f.w/2,0,.05,.05,lip,lip+.16,iron);
    box(f,f.w/2,0,.26,.24,lip+.16,lip+.38,iron,cream);
  }
  const write=signWriter(datum,api);
  // The word stands on the canopy's edge, one letter to a tangent.
  function around(text,r,a0,pitch,y,size,width,style,tint=cream) {
    [...text].forEach((ch,i)=>{
      if(ch===' ') return;
      const f=face(r,a0+i*pitch,Math.asin(width/2/r)/rad);
      write(f,ch,0,y,size,tint,{radius:.085,width:f.w,gap:0,...style});
    });
  }
  const bar=light ? 7.5 : 3.75;
  for(let a=FRONT-22.5;a<FRONT+22.4;a+=bar)
    face(8.62,a+bar/2,bar/2).panel(0,2*8.62*Math.tan(bar/2*rad),lip,lip+.07,iron,0);
  // Pale faces in dark metal troughs, as the photograph's outlines read.
  around('WALGREEN',8.6,FRONT-3.5*5.4,5.4,lip+.03,.95,.7,{depth:.03,radius:.135},iron);
  around('WALGREEN',8.62,FRONT-3.5*5.4,5.4,lip+.07,.86,.6,{depth:.12,radius:.07});

  // The lettered shaft over the drum.
  const shaft=2.25, high=15, band=12.45, sides=light ? 24 : 40;
  tube(c,shaft,top,band,sides,pale,shaft,null);
  tube(c,shaft+.14,band,high,sides,dark,shaft+.14,drum.roof);
  round(()=>{ for(let i=0;i<sides;i++) {
    const f=face(shaft+.16,360*i/sides,180/sides);
    f.panel(0,f.w,band,band+.1,chrome,0);
    f.panel(0,f.w,high-.1,high,chrome,0);
  } });
  around('WALGREEN DRUGS',shaft+.17,FRONT-8*24,24,band+.34,1.8,.8,{depth:.1,radius:.075});

  // A lower round-ended sign breaks out of the canopy on the drive side.
  const west=184, hub=P(7.7,west), R=2.7;
  const Q=(r,a)=>[hub[0]+r*Math.cos(a*rad),hub[1]+r*Math.sin(a*rad)];
  const arc=light ? 15 : 7.5;
  round(()=>{ for(let a=west-90;a<west+89;a+=arc) {
    strip(Q(R,a),Q(R,a+arc),datum+soffit+.04,datum+4.28,dark);
    strip(Q(R+.02,a),Q(R+.02,a+arc),datum+4.2,datum+4.28,chrome);
    quad([[...hub,datum+soffit+.04],[...Q(R,a),datum+soffit+.04],[...Q(R,a+arc),datum+soffit+.04]],[0,0,-1],pale);
    quad([[...hub,datum+4.28],[...Q(R,a),datum+4.28],[...Q(R,a+arc),datum+4.28]],[0,0,1],drum.roof);
  } });
  const [u,v]=[Q(R,west-90),Q(R,west+90)];
  strip(v,u,datum+soffit+.04,datum+4.28,dark);
  [...'DRUGS'].forEach((ch,i)=>{
    const a=west+(i-2)*19, h=Math.asin(.36/R)/rad;
    const f=frame(Q((R+.03)/Math.cos(h*rad),a-h),Q((R+.03)/Math.cos(h*rad),a+h));
    write(f,ch,0,3.12,.9,cream,{radius:.085,width:f.w,gap:0,depth:.08});
  });
}

function lunchRoom(record,datum,bottom,api) {
  const {strip,slab,round,light}=api, frame=facadeFrame(datum,api);
  const panes=api.glazing ? facadeFrame(datum,api.glazing) : null;
  const {tube,box}=kit(datum,api), quad=orientedFace(api.vertex);
  const [hall,drum]=record.parts, h=hall.height_m, wall=hall.wall;
  const blue='#265566', red='#b44030', write=signWriter(datum,api);
  // Counterclockwise: north-west, south-west, south-east, north-east.
  const p=[...hall.pts].reverse();
  const sill=1.0, head=2.72, reach=17.1;
  const bands=(f,l=0,r=f.w)=>{
    for(const y of [h-.62,h-.42]) f.panel(l,r,y,y+.08,blue,.025);
    f.ledge(l,r,h-.14,h,cream,.12,steel);
  };

  // Striped canvas on a light frame with a scalloped hem, seen from both sides.
  function awning(f,l,r,out=1.45) {
    const n=Math.round((r-l)/(light ? .8 : .5)), hi=3.12, lo=2.42;
    for(let i=0;i<n;i++) {
      const a=l+(r-l)*i/n, b=l+(r-l)*(i+1)/n, m=(a+b)/2, tint=i%2 ? '#f5eacb' : red;
      strip(f.xy(a,out),f.xy(b,out),datum+lo,datum+hi,tint,f.xy(b,.03),f.xy(a,.03));
      strip(f.xy(b,out),f.xy(a,out),datum+lo,datum+hi,tint,f.xy(a,.03),f.xy(b,.03));
      const hem=[[a,lo],[a,lo-.17],[m-(b-a)*.2,lo-.25],[m+(b-a)*.2,lo-.25],[b,lo-.17],[b,lo]];
      const {t}={t:f.xy(0,1).map((v,k)=>v-f.xy(0,0)[k])};
      for(const s of [1,-1]) quad(hem.map(([x,y])=>[...f.xy(x,out+.004*s),datum+y]),[s*t[0],s*t[1],0],tint);
    }
    for(const x of [l,r]) quad([[...f.xy(x,.03),datum+hi],[...f.xy(x,.03),datum+lo],[...f.xy(x,out),datum+lo]],
      (([a,b])=>[a[0]-b[0],a[1]-b[1],0])([f.xy(x<(l+r)/2?0:1),f.xy(x<(l+r)/2?1:0)]),red);
  }

  function side(f,x0,x1,counter) {
    // Stop at the rounded end, whose dining room is open inside.
    const L=counter ? 0 : f.w-reach, W=counter ? reach : f.w;
    const bays=5, pitch=(x1-x0)/bays;
    const y0=counter ? sill : .62;
    f.panel(L,x0,bottom-datum,h,wall,0);
    f.panel(x1,W,bottom-datum,h,wall,0);
    f.panel(x0,x1,head,h,wall,0);
    f.panel(x0,x1,bottom-datum,y0,counter ? blue : wall,0);
    f.panel(L,W,.02,.22,counter ? '#343433' : blue,.03);
    bands(f,L,W);
    api.region(SHOWROOM);
    showroomRoom(api,datum,f,{x0,x1,front:-.02,depth:2.2,floor:.1,ceiling:2.9});
    // Back bar: a long shelf of crockery over a steel worktop.
    box(f,(x0+x1)/2,-1.95,x1-x0,.46,.1,.92,'#9a8d79',chrome);
    f.panel(x0,x1,1.0,1.42,'#86adbc',-2.18);
    box(f,(x0+x1)/2,-2.04,x1-x0,.28,1.5,1.54,chrome);
    const cups=light ? 9 : 22;
    for(let i=0;i<cups;i++) {
      const x=x0+(x1-x0)*(i+.5)/cups, k=i%4;
      tube(f.xy(x,-2.04),k===3?.07:.1,1.54,1.62+.06*k,light?6:10,k===3?'#985329':cream);
    }
    for(const x of [x0+pitch*1.2,x0+pitch*1.45,x0+pitch*3.7]) {
      tube(f.xy(x,-1.95),.16,.92,1.4,light?8:14,chrome);
      tube(f.xy(x,-1.95),.16,1.4,1.52,light?8:14,chrome,.04);
    }
    // Menu boards over the shelf.
    for(let i=0;i<bays;i++) {
      const x=x0+pitch*(i+.5), wd=pitch*.36;
      f.panel(x-wd,x+wd,1.8,2.42,'#253439',-2.16);
      const word=['LUNCH','COFFEE','PIE','ICE CREAM','SODA'][i];
      write({xy:(u,d)=>f.xy(u,d-2.15)},word,x-wd*.8,2.13,.19,cream,{radius:.07,width:wd*1.6,gap:.03,space:.12,depth:.01,inlay:true});
      for(const y of light ? [1.94] : [1.9,1.99]) for(const s of [-1,1])
        f.panel(x+(s<0?-wd*.8:wd*.35),x+(s<0?wd*.1:wd*.8),y,y+.035,cream,-2.14);
    }
    api.region(null);
    for(let i=0;i<=bays;i++) {
      const x=x0+pitch*i;
      f.ledge(x-.07,x+.07,y0,head,cream,.07,steel);
      if(!counter && i<bays) {
        f.ledge(x+pitch/2-.025,x+pitch/2+.025,y0,head,chrome,.045,steel);
        f.panel(x,x+pitch,2.12,2.17,chrome,.04);
      }
    }
    f.ledge(x0,x1,head,head+.12,cream,.09,steel);
    if(!counter) {
      f.ledge(x0-.1,x1+.1,y0-.08,y0,cream,.14,steel);
      panes?.(f.xy(0),f.xy(f.w)).panel(x0,x1,y0,head,0,.01);
    } else {
      // The worktop runs through the opening, over chrome-banded enamel.
      slab([f.xy(x0-.06,.42),f.xy(x1+.06,.42),f.xy(x1+.06,-.36),f.xy(x0-.06,-.36)],datum+1.06,'#f5eacb');
      f.ledge(x0-.06,x1+.06,sill,1.059,chrome,.42,steel);
      f.panel(x0,x1,sill-.86,sill-.8,chrome,.02);
      f.panel(x0,x1,sill-.16,sill-.1,chrome,.02);
      strip(f.xy(x1,-.36),f.xy(x0,-.36),datum+.1,datum+1.05,'#9a8d79');
      box(f,(x0+x1)/2,.3,x1-x0,.05,.17,.22,chrome);
      const seats=Math.round((x1-x0)/.78);
      for(let i=0;i<seats;i++) {
        const x=x0+(x1-x0)*(i+.5)/seats, at=f.xy(x,.72);
        tube(at,.17,0,.1,light?6:12,steel,.05);
        tube(at,.04,.1,.68,light?4:8,chrome,.04,null);
        tube(at,.18,.68,.77,light?8:14,red,.165);
      }
      // Place settings, sugar and napkins, a covered cake stand to each bay.
      for(let i=0;i<bays;i++) {
        const x=x0+pitch*(i+.5);
        tube(f.xy(x,-.12),.15,1.06,1.18,light?8:14,cream,.16);
        tube(f.xy(x,-.12),.13,1.18,1.3,light?8:14,['#985329','#e3a639','#b0615a'][i%3],.1);
        box(f,x+.55,-.02,.12,.1,1.06,1.22,chrome,cream);
        if(!light) for(const u of [-.95,-.35,1.0]) {
          tube(f.xy(x+u,.2),.11,1.06,1.075,12,'#f8f1e1',.13);
          tube(f.xy(x+u+.2,.16),.036,1.06,1.15,10,'#f8f1e1',.045,'#633b28');
        }
      }
    }
    awning(f,x0-.35,x1+.35);
    const width=8.2, x=(x0+x1-width)/2;
    write(f,'RESTAURANT',x,3.4,.78,red,{radius:.075,width,gap:.2,depth:.09});
  }

  const west=frame(p[0],p[1]);
  side(west,1.0,15.4,true);
  const east=frame(p[2],p[3]);
  side(east,east.w-15.4,east.w-1.0,false);
  // The kitchen end carries the service door.
  const north=frame(p[3],p[0]), m=north.w/2;
  north.panel(0,north.w,bottom-datum,h,wall,0);
  north.panel(0,north.w,.02,.22,blue,.03);
  bands(north);
  north.ledge(m-.62,m+.62,0,2.35,cream,.08,steel);
  north.panel(m-.5,m+.5,.05,2.25,blue,.09);
  north.panel(m-.34,m+.34,1.25,2.05,'#86adbc',.1);
  north.panel(m-.4,m+.4,.05,.3,'#b7924e',.1);
  north.ledge(m-.95,m+.95,2.5,2.62,cream,.8,red);
  slab(p,datum+h,hall.roof);

  // Rounded dining end: a band of plate glass under an eyebrow canopy.
  const c=[0,1].map(k=>drum.pts.reduce((s,q)=>s+q[k]/drum.pts.length,0));
  const pts=drum.pts, n=pts.length, top=drum.height_m;
  const axis=[p[0][0]-p[1][0],p[0][1]-p[1][1]], len=Math.hypot(...axis);
  const open=(a,b)=>{
    const d=[(a[0]+b[0])/2-c[0],(a[1]+b[1])/2-c[1]];
    return (d[0]*axis[0]+d[1]*axis[1])/len/Math.hypot(...d)<.8;
  };
  const inner=pts.map(q=>[c[0]+(q[0]-c[0])*.985,c[1]+(q[1]-c[1])*.985]);
  api.region(SHOWROOM);
  quad(inner.map(q=>[...q,datum+.1]),[0,0,1],showroomPaint.floor);
  quad(inner.map(q=>[...q,datum+3.0]),[0,0,-1],showroomPaint.ceiling);
  tube(c,.75,.1,3,light?10:18,'#d9c9a6',.75,null);
  for(let i=0;i<n;i++) {
    if(!open(pts[i],pts[(i+1)%n])) {
      // The wall between the dining room and the counter, seen from inside.
      const [u,v]=[inner[i],inner[(i+1)%n]], m=[(u[0]+v[0])/2,(u[1]+v[1])/2];
      quad([[...u,datum+.1],[...v,datum+.1],[...v,datum+3],[...u,datum+3]],[c[0]-m[0],c[1]-m[1],0],'#d9c9a6');
      quad([[...u,datum+.1],[...v,datum+.1],[...v,datum+.9],[...u,datum+.9]].map(([e,n,y])=>[e+(c[0]-e)*.004,n+(c[1]-n)*.004,y]),
        [c[0]-m[0],c[1]-m[1],0],blue);
      continue;
    }
    const q=[(pts[i][0]+pts[(i+1)%n][0])/2,(pts[i][1]+pts[(i+1)%n][1])/2];
    const at=k=>[c[0]+(q[0]-c[0])*k,c[1]+(q[1]-c[1])*k];
    // A table to each window with a pair of chairs and a hanging lamp.
    if(light && i%2) continue;
    tube(at(.68),.05,.1,.76,6,iron,.05,null);
    tube(at(.68),.42,.76,.8,light?10:18,cream);
    tube(at(.68),.06,.8,.98,6,'#b44030',.03);
    tube(at(.5),.2,.1,.56,light?6:10,'#75513a');
    quad([[-.18,-.18],[.18,-.18],[.18,.18],[-.18,.18]].map(([u,v])=>[at(.68)[0]+u,at(.68)[1]+v,datum+2.97]),[0,0,-1],showroomPaint.lamp);
  }
  api.region(null);
  for(let i=0;i<n;i++) {
    const f=frame(pts[i],pts[(i+1)%n]), shown=open(pts[i],pts[(i+1)%n]);
    f.panel(0,f.w,shown ? 2.8 : h-.02,top,wall,0);
    f.panel(0,f.w,top-.16,top,blue,.03);
    if(!shown) continue;
    f.panel(0,f.w,bottom-datum,.62,wall,0);
    f.panel(0,f.w,.02,.22,blue,.03);
    f.ledge(0,f.w,.55,.62,cream,.1,steel);
    for(const x of [0,f.w/2]) f.ledge(x-.04,x+.04,.62,2.8,x?chrome:cream,.06,steel);
    f.panel(0,f.w,2.2,2.25,chrome,.04);
    panes?.(f.xy(0),f.xy(f.w)).panel(.04,f.w-.04,.62,2.8,0,.01);
    f.panel(0,f.w,3.5,3.58,blue,.025);
  }
  const ringAt=r=>Array.from({length:light?24:48},(_,i)=>{
    const a=2*Math.PI*i/(light?24:48);
    return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
  });
  const a=ringAt(4.4), b=ringAt(5.45);
  round(()=>{ for(let i=0;i<a.length;i++) {
    const j=(i+1)%a.length;
    if(!open(b[i],b[j])) continue;
    strip(b[i],b[j],datum+2.86,datum+3.08,red);
    strip(b[j],b[i],datum+2.86,datum+2.86,cream,a[i],a[j]);
    strip(b[i],b[j],datum+3.08,datum+3.08,cream,a[j],a[i]);
  } });
  slab(pts,datum+top,drum.roof);

  // Hold the walker outside the stools, and keep the other walls as traced.
  api.walkEdges(hall,[p[0],west.xy(.9),west.xy(.9,.92),west.xy(15.5,.92),west.xy(15.5),p[1],p[2],p[3],p[0]]);
}

export function drawLunchRoom(record,datum,bottom,api) {
  (record.id==='walgreen_luncheonette' ? walgreen : lunchRoom)(record,datum,bottom,api);
}
