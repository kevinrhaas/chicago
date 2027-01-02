// The Ice Railway's canvas roof, power house, banner and platform pavilion (1893).
// All of it is read off Official Views plate 91 (Columbian Gallery / Official Views, "The
// Ferris Wheel") through that plate's solved camera, docs/RESEARCH/worlds-fairs/1893/
// PHOTO-GAPS.md: white canvas on posts over the whole track, hung down to the trough round
// the west turn and lettered there; a darker canvas vault at the north end of that turn; a
// stick-framed power house with a louvred hut on its roof and a long shingled roof against
// its east side; a tall iron stack; the De La Vergne company's banner on a pole at the east
// end of that roof; and the platform's upper floor, a roofed pavilion.
// Only the letters the plate shows are painted on the hung canvas.
import { lettering } from './fair-signs-1893.js';

const FRAME='#a08a6c', PLANK='#7a6750', ROOF='#75654a', SLAT='#8b7a61', DARK='#2f2b28', BOARD='#857257';
const CANVAS='#f1ece0', CANVAS_LOW='#e2dbcb', TARRED='#5d584f', TARRED_LOW='#4a463f', PAINT='#3c3a3a';

/** The power house's stack: where it stands, its radius and its height over the ground. */
export const ICE_STACK=Object.freeze({e:3122.8,n:-11169.8,r:.53,top:12.35});

/**
 * The canvas over the track. `at(s)` is iceAt: {e, n, t, r, h}, r outward. Posts carry on up
 * from the trestle; the canvas is arched a little across them, and its edge dips between posts.
 */
export function iceCover({k,builder,at,base,light,run,arc,loop,from,to}) {
  const sheet=builder(), p={}, post='#85745a', rail='#8f7e63';
  const spot=(s,l,h)=>{at(s,p);const e=p.e+p.r[0]*l,n=p.n+p.r[1]*l;return [e,n,base(p.e,p.n)+p.h+h];};
  const q3=([e,n,y])=>[e,y,-n];
  const quad=(a,b,c,d,t)=>sheet.quad(q3(a),q3(b),q3(c),q3(d),t,true);
  const turn=s=>(s-run)/arc*180;                        // degrees round the west turn, 0 at its north end
  const pitch=2.45, bays=Math.round((to-from)/pitch), step=(to-from)/bays, cuts=light?1:4;
  const LOW=1.58, CROWN=2.08, HALF=1.3;
  // Round the north-west of the turn the white canvas stands out over the walk beside the track,
  // and the track itself runs under a dark vault whose mouth is at the turn's north end.
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const wide=s=>HALF+1.5*clamp(turn(s)/10)*clamp((112-turn(s))/50);
  const tarred=s=>turn(s)>12 && turn(s)<62;
  const bare=s=>s>run-2.2 && turn(s)<=12;                 // the white lattice beside its mouth
  const hung=s=>turn(s)>=14 && turn(s)<171;
  for(let i=0;i<bays;i++) {
    const s0=from+i*step, mid=s0+step/2;
    if(!light) for(const l of [-1.06,1.06]) {
      // the trough's side rails on the posts that carry the canvas
      for(const h of [.44,.8]) k.timber(spot(s0,l,h),spot(s0+step,l,h),.07,rail);
      k.timber(spot(s0,l,-.16),spot(s0+step,l,-.16),.34,BOARD);
    }
    if(!light || i%3===0) for(const l of [-1.06,1.06]) {
      const a=spot(s0,l,0);
      k.timber([a[0],a[1],a[2]-.3],[a[0],a[1],a[2]+LOW+.02],.13,post);
    }
    if(!light) k.timber(spot(s0,-1.06,LOW-.03),spot(s0,1.06,LOW-.03),.09,post);
    for(let j=0;j<cuts;j++) {
      const a=s0+step*j/cuts, b=s0+step*(j+1)/cuts, dip=x=>-.06*Math.sin(Math.PI*((x-s0)/step));
      const sheetOver=(rows,tint)=>{
        for(let c=0;c<rows(a).length-1;c++) {
          const [l0,h0]=rows(a)[c],[l1,h1]=rows(a)[c+1],[m0,g0]=rows(b)[c],[m1,g1]=rows(b)[c+1];
          quad(spot(a,l0,h0),spot(a,l1,h1),spot(b,m1,g1),spot(b,m0,g0),tint(c));
        }
      };
      const edge=x=>LOW+dip(x), white=()=>CANVAS;
      if(tarred(mid)) {
        sheetOver(x=>[[-1.42,-.3],[-1.4,1.05+dip(x)],[-1,1.68],[-.3,1.98],[.5,2.02],[1.15,1.9]],c=>c%2?TARRED:TARRED_LOW);
        sheetOver(x=>[[1.1,1.96],[1.8,1.86],[wide(x),edge(x)]],white);
        if(j===cuts-1 && !tarred(mid+step)) {              // the vault's far end, closed up to the white canvas
          const A=[[-1.4,-.3],[-1.4,1.05],[-1,1.68],[-.3,1.98]],B=[[-1.3,LOW],[-1.3,LOW],[-1,1.86],[-.3,2.04]];
          for(let c=0;c<3;c++)quad(spot(b,...A[c]),spot(b,...A[c+1]),spot(b,...B[c+1]),spot(b,...B[c]),CANVAS_LOW);
        }
      } else if(!bare(mid)) {
        sheetOver(x=>[[-HALF,edge(x)],[-.62,CROWN-.12],[0,CROWN],[.62,CROWN-.12],[wide(x),edge(x)]],white);
        if(!light) for(const l of hung(mid)?[-HALF]:[-HALF,HALF])      // a hem, in the shade of the roof
          quad(spot(a,l,edge(a)),spot(b,l,edge(b)),spot(b,l*.985,edge(b)-.13),spot(a,l*.985,edge(a)-.13),CANVAS_LOW);
      } else sheetOver(x=>[[-.2,CROWN],[.62,CROWN-.1],[wide(x),edge(x)]],white);
    }
    if(!light && bare(mid)) for(const l of [-1.06,1.06]) for(let x=s0+.1;x<s0+step;x+=.3)
      k.timber(spot(x,l,.1),spot(x,l,1.15),.1,'#ece6d8');
  }
  // The canvas hung round the turn: a smooth lettered sheet to the north-west, then narrow folds.
  const a0=run+arc*12/180, a1=run+arc*72/180, a2=run+arc*171/180;
  const drop=(s0,s1,n,fold)=>{
    for(let i=0;i<n;i++) {
      const s=s0+(s1-s0)*i/n, e=s0+(s1-s0)*(i+1)/n, f=j=>fold && j%2 ? -.07 : .02;
      const tint=fold && i%2 ? '#d5cdbb' : '#e6dfcf';
      quad(spot(s,wide(s)+f(i),LOW),spot(e,wide(e)+f(i+1),LOW),spot(e,wide(e)+f(i+1)+.1,-.62),spot(s,wide(s)+f(i)+.1,-.62),tint);
    }
  };
  drop(a0,a1,light?4:12,false);
  drop(a1,a2,light?6:96,true);
  // The plate reads "...RIAL SHOW" over "... CO" before the sheet turns from the camera.
  const letters=(text,mid,y,w,h)=>lettering((t,...c)=>{
    const g=c.map(([x,v])=>spot(mid+x,wide(mid+x)+.05+.1*(LOW-v)/2.2,v));
    quad(...g,t);
  },text,0,y,0,w,h,PAINT,'sans');
  if(!light) { const m=run+arc*56/180; letters('RIAL SHOW',m,.78,2.7,.46); letters('CO',m+.35,.08,.6,.42); }
  return sheet.done();
}

/** The framed power house, its long shingled roof, the iron stack and the banner on its pole. */
export function icePlant({k,builder,base,light}) {
  const y=base(3130,-11173), W=3124.2,E=3135.7,S=-11176.75,N=-11169.7, top=8.7;
  const ring=[[W,S],[E,S],[E,N],[W,N]];
  for(let i=0;i<4;i++) k.wall(ring[i],ring[(i+1)%4],y,y+top,PLANK);
  k.flat(ring,y+top,'#8b8678');
  const outs=[[0,-1],[1,0],[0,1],[-1,0]];
  const band=[top-1.05,top-2.75,top-3.35,top-5.6,top-6.2,.95];
  for(let i=0;i<4;i++) {
    if(i===1)continue;                                   // the shed stands against this side
    const a=ring[i],b=ring[(i+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/len,(b[1]-a[1])/len],o=outs[i];
    const at=(x,h,d=0)=>[a[0]+u[0]*x+o[0]*d,a[1]+u[1]*x+o[1]*d,y+h];
    const bar=(x0,h0,x1,h1,w=.13,d=.05)=>k.timber(at(x0,h0,d),at(x1,h1,d),w,FRAME);
    const pane=(x0,x1,h0,h1,t,d)=>k.quad3([at(x0,h0,d),at(x1,h0,d),at(x1,h1,d),at(x0,h1,d)],[o[0],o[1],0],t);
    const cells=i===3?7:i===0?9:5, w=len/cells;
    for(const h of [.12,...band,top-.06]) bar(0,h,len,h,.17);
    for(let j=0;j<=cells;j++) {
      bar(j*w,0,j*w,top+(light?0:.34),.15);
      if(light)continue;
      // a turned finial on every post and a small pointed merlon between
      const f=at(j*w,0,.05); k.tube(f[0],f[1],.055,.12,y+top+.34,y+top+.44,FRAME,6);
      k.tube(f[0],f[1],.12,.01,y+top+.44,y+top+.72,FRAME,6);
      if(j<cells) k.quad3([at((j+.3)*w,top,.03),at((j+.7)*w,top,.03),at((j+.5)*w,top+.3,.03)],[o[0],o[1],0],FRAME);
    }
    if(light)continue;
    for(let j=0;j<cells;j++) {
      const x0=j*w,x1=x0+w,m=(x0+x1)/2;
      const cross=(lo,hi)=>{bar(x0,lo,x1,hi,.1);bar(x1,lo,x0,hi,.1);};
      const lozenge=(lo,hi)=>{const c=(lo+hi)/2;bar(x0,c,m,hi,.1);bar(m,hi,x1,c,.1);bar(x1,c,m,lo,.1);bar(m,lo,x0,c,.1);};
      const blank=j%2===1;
      if(!blank) (j%4===2?lozenge:cross)(band[0],top-.1);
      else for(let x=x0+.18;x<x1-.1;x+=.22) k.quad3([at(x-.012,band[0]+.08,.012),at(x+.012,band[0]+.08,.012),at(x+.012,top-.12,.012),at(x-.012,top-.12,.012)],[o[0],o[1],0],DARK);
      for(const [lo,hi] of [[band[2],band[1]],[band[4],band[3]]]) cross(lo,hi);
      for(const [lo,hi] of [[band[1],band[0]],[band[3],band[2]],[band[5],band[4]]]) {
        const p=x0+.13,q=x1-.13,b0=lo+.12,t0=hi-.12;
        if(i===0 && !blank) {                            // louvred openings on the south
          pane(p,q,b0,t0,DARK,.01);
          for(let g=b0+.03;g<t0-.1;g+=.17) k.quad3([at(p,g,.1),at(q,g,.1),at(q,g+.13,.03),at(p,g+.13,.03)],[o[0],o[1],.3],SLAT);
        } else if(blank) {                               // a sash window of four lights
          pane(p,q,b0,t0,DARK,.012);
          for(const x of [p,m,q]) bar(x,b0,x,t0,x===m?.045:.09);
          for(const g of [b0,(b0+t0)/2,t0]) bar(p,g,q,g,g===b0||g===t0?.09:.05);
        } else for(let x=p+.1;x<q;x+=.2) k.quad3([at(x-.012,b0,.012),at(x+.012,b0,.012),at(x+.012,t0,.012),at(x-.012,t0,.012)],[o[0],o[1],0],DARK);
      }
    }
  }
  // The louvred hut on the roof, its gables east and west.
  {
    const c=[3129.7,-11172.9], hl=1.55, hw=.98, y0=y+top, eave=y0+1.35, ridge=y0+2.25;
    k.shed(c[0],c[1],hl,hw,y0,eave,ridge,PLANK,ROOF,FRAME,true);
    if(!light) for(let g=y0+.2;g<eave-.1;g+=.19) {
      for(const s of [-1,1]) {
        k.quad3([[c[0]+s*(hl+.09),c[1]-hw+.1,g],[c[0]+s*(hl+.09),c[1]+hw-.1,g],[c[0]+s*(hl+.02),c[1]+hw-.1,g+.14],[c[0]+s*(hl+.02),c[1]-hw+.1,g+.14]],[s,0,.3],SLAT);
        k.quad3([[c[0]-hl+.1,c[1]+s*(hw+.09),g],[c[0]+hl-.1,c[1]+s*(hw+.09),g],[c[0]+hl-.1,c[1]+s*(hw+.02),g+.14],[c[0]-hl+.1,c[1]+s*(hw+.02),g+.14]],[0,s,.3],SLAT);
      }
    }
  }
  // Two trestle frames standing on the roof, and a pipe run.
  if(!light) {
    for(const [e,n] of [[3126.3,-11170.9],[3133.9,-11175.6]]) {
      const z=y+top;
      for(const s of [-1,1]) for(const d of [-.35,.35]) k.timber([e+s*.55,n+d,z],[e,n+d,z+1.35],.09,FRAME);
      for(const d of [-.35,.35]) k.timber([e-.3,n+d,z+.62],[e+.3,n+d,z+.62],.07,FRAME);
      k.timber([e,n-.5,z+1.35],[e,n+.5,z+1.35],.1,FRAME);
    }
    k.timber([3125,-11174.8,y+top+.35],[3134.9,-11174.8,y+top+.35],.14,'#55504a');
    k.timber([3134.9,-11174.8,y+top+.35],[3134.9,-11174.8,y+top+1.5],.14,'#55504a');
  }
  // The long shingled roof against its east side; its south side is open under the eave.
  const e0=E,e1=3147.5,mid=-11172.1,ridge=10.75,n0=-11176.85,se=6.05,n1=-11168.75,ne=7.45;
  for(const [a,b,h] of [[[e1,n0+.45],[e1,n1-.3],0],[[e1,n1-.3],[e0,n1-.3],ne]]) if(h) k.wall(a,b,y,y+h,PLANK);
  for(const e of [e0+.02,e1]) for(const o of [-1,1]) {
    k.quad3([[e,n0+.45,y+(e===e1?0:top)],[e,n1-.3,y+(e===e1?0:top)],[e,n1-.3,y+ne],[e,mid,y+ridge-.1]],[o,0,0],PLANK);
    k.quad3([[e,n0+.45,y+(e===e1?0:top)],[e,mid,y+ridge-.1],[e,n0+.45,y+Math.max(se+.35,e===e1?0:top)]],[o,0,0],PLANK);
    if(!light) for(let h=ridge-1.75;h<ridge-.75;h+=.2) {
      const w=Math.min(.95,(ridge-.35-h)*.72);
      k.quad3([[e+o*.1,mid-w,y+h],[e+o*.1,mid+w,y+h],[e+o*.03,mid+w,y+h+.15],[e+o*.03,mid-w,y+h+.15]],[o,0,.3],SLAT);
    }
  }
  if(!light) for(let j=0;j<=5;j++) {
    const e=e0+.3+(e1-e0-.5)*j/5;
    k.timber([e,n0+.45,y],[e,n0+.45,y+se+.3],.16,FRAME);
  }
  k.wall([e0,n0+2.6],[e1,n0+2.6],y,y+se+1.6,DARK);
  const rows=light?1:22, x0=e0+.02,x1=e1+.45;
  const slope=(n,h,N2,h2,up)=>{
    for(let i=0;i<rows;i++) {
      const t=i/rows,v=(i+1)/rows,c=light?0:.03,L=(a,b,q)=>a+(b-a)*q, tint=['#75654a','#71614a','#78684d'][i%3];
      k.quad3([[x0,L(n,N2,t),y+L(h,h2,t)+c],[x1,L(n,N2,t),y+L(h,h2,t)+c],[x1,L(n,N2,v),y+L(h,h2,v)],[x0,L(n,N2,v),y+L(h,h2,v)]],up,tint);
      if(!light) k.quad3([[x0,L(n,N2,t),y+L(h,h2,t)-.02],[x1,L(n,N2,t),y+L(h,h2,t)-.02],[x1,L(n,N2,t),y+L(h,h2,t)+c],[x0,L(n,N2,t),y+L(h,h2,t)+c]],[0,up[1],0],DARK);
    }
    k.quad3([[x0,n,y+h-.06],[x1,n,y+h-.06],[x1,N2,y+h2-.06],[x0,N2,y+h2-.06]],[-up[0],-up[1],-up[2]],DARK);
  };
  slope(n0,se,mid,ridge,[0,-.5,1]);
  slope(n1,ne,mid,ridge,[0,.5,1]);
  for(const x of [x0,x1]) { k.timber([x,n0,y+se],[x,mid,y+ridge],.15,FRAME); k.timber([x,n1,y+ne],[x,mid,y+ridge],.15,FRAME); }
  k.stack(ICE_STACK.e,ICE_STACK.n,ICE_STACK.r,base(ICE_STACK.e,ICE_STACK.n),base(ICE_STACK.e,ICE_STACK.n)+ICE_STACK.top,'#1f1c1a',light);
  // A lamp on a tall pole by the shed's south-east corner.
  {
    const e=3149.4,n=-11176.8,g=base(e,n), iron='#3a3733';
    k.tube(e,n,.09,.06,g,g+10.4,iron,light?5:8);
    if(!light) { k.tube(e,n,.1,.24,g+10.4,g+10.9,'#cfd3cd',8); k.tube(e,n,.28,.05,g+10.9,g+11.15,iron,8); }
  }
  // The pole rises from the east end of that roof.
  const pole={e:3147.7,n:-11171.9}, g=base(pole.e,pole.n);
  k.tube(pole.e,pole.n,.13,.07,g,g+25.1,'#2f2b28',light?5:8);
  if(!light) { k.tube(pole.e,pole.n,.02,.13,g+25.3,g+25.42,'#3b3530',8); k.tube(pole.e,pole.n,.13,.02,g+25.42,g+25.54,'#3b3530',8); }
  return {banner:vergneBanner(builder,pole,g,light)};
}

// The banner's two long edges as the plate shows them on the day: [metres out from the pole
// across the view, metres up over the ground], the wind slack and the cloth hanging in a curve.
const UPPER=[[0,25.03],[.08,24.43],[.17,23.83],[.32,23.41],[.59,23.01],[.96,22.6],[1.34,22.27],[1.79,21.94],[2.09,21.72],[2.39,21.31],[2.58,20.86],[2.84,20.41],[3.3,19.6],[3.63,18.92]];
const LOWER=[[0,22.62],[.12,21.72],[.2,21],[.3,20.72],[.6,20.79],[.9,20.49],[1.19,20.16],[1.5,19.75],[1.79,19.48],[2.09,19.31],[2.39,19.28],[2.77,19.1],[3.11,18.86],[3.6,18.5]];
function vergneBanner(builder,pole,g,light) {
  const b=builder(), dir=[.575,-.818], side=[.818,.575];
  const along=[0]; for(let i=1;i<UPPER.length;i++)along.push(along[i-1]+Math.hypot(UPPER[i][0]-UPPER[i-1][0],UPPER[i][1]-UPPER[i-1][1]));
  const total=along.at(-1);
  const edge=(list,d)=>{let i=0;while(i<along.length-2&&d>along[i+1])i++;const t=(d-along[i])/(along[i+1]-along[i]);return [0,1].map(c=>list[i][c]+(list[i+1][c]-list[i][c])*t);};
  // a point at u (0..1 along) and v (0 foot, 1 head), `o` off the cloth, in scene axes
  const at=(u,v,o=0)=>{
    const d=u*total,[x1,y1]=edge(UPPER,d),[x0,y0]=edge(LOWER,d), x=x0+(x1-x0)*v, h=y0+(y1-y0)*v;
    const z=.34*Math.sin(u*9+v*1.4)*Math.min(1,u*4)+o;
    return [pole.e+dir[0]*x+side[0]*z, g+h, -(pole.n+dir[1]*x+side[1]*z)];
  };
  const nu=light?8:40, nv=light?1:6;
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++) {
    const edgeRow=!light && j===nv-1;
    b.quad(at(i/nu,j/nv),at((i+1)/nu,j/nv),at((i+1)/nu,(j+1)/nv),at(i/nu,(j+1)/nv),edgeRow?'#a9a294':'#eee8da',true);
  }
  if(!light) for(const [text,c,w,y,h] of [['DE LA VERGNE MACHINE CO',.5,.9,.5,.24],['POWER HOUSE',.44,.56,.12,.24]])
    for(const s of [-1,1]) lettering((t,...q)=>{
      // small steps follow the cloth; the back reads the right way round too
      const r=q.map(([x,v])=>at(c-s*x,v,s*.03));
      b.quad(...r,t,true);
    },text,0,y,0,w,h,'#2d3038','sans');
  return b.done();
}

/** The platform's upper floor: a pavilion on posts under a hipped roof, over the boarding deck. */
export function iceStation({k,light,y0,deckY,nTrack}) {
  const W=3224.6,E=3238.4,S=nTrack+1.05,N=-11158.8, floor=y0+3.95, eave=y0+6.75, ridge=y0+9.1, post='#5f5144', trim='#a8977a';
  const cols=light?4:6, posts=[];
  for(let i=0;i<cols;i++)for(const n of [S,N])posts.push([W+(E-W)*i/(cols-1),n]);
  if(!light)for(const e of [W,E])posts.push([e,(S+N)/2]);
  for(const [e,n] of posts) k.block(e,n,.09,.09,y0,eave+.02,post);
  const ring=[[W-.5,S-.3],[E+.5,S-.3],[E+.5,N+.5],[W-.5,N+.5]];
  k.flat(ring,floor,'#927e62');k.flat(ring,floor-.3,'#6b5b4b',true);
  for(let i=0;i<4;i++)k.wall(ring[i],ring[(i+1)%4],floor-.3,floor,trim);
  // railing, brackets under the eave
  const rail=[[W,S],[E,S],[E,N],[W,N]];
  for(let i=0;i<4;i++) {
    const a=rail[i],b=rail[(i+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]),at=(x,h)=>[a[0]+(b[0]-a[0])*x/len,a[1]+(b[1]-a[1])*x/len,floor+h];
    k.timber(at(0,1),at(len,1),.09,trim);
    if(light)continue;
    k.timber(at(0,.14),at(len,.14),.07,trim);
    for(let x=.2;x<len;x+=.42){k.timber(at(x,.14),at(Math.min(len,x+.42),1),.035,trim);k.timber(at(Math.min(len,x+.42),.14),at(x,1),.035,trim);}
    const n=i%2?2:cols-1;
    for(let j=0;j<=n;j++)for(const d of [-1,1]){const x=len*j/n,q=x+d*.62;if(q<0||q>len)continue;k.timber(at(x,2.05),at(q,2.72),.08,post);}
  }
  // the hipped roof, its eave board and its underside
  const r=[[W-.95,S-.5],[E+.95,S-.5],[E+.95,N+.95],[W-.95,N+.95]], mid=(r[0][1]+r[2][1])/2, half=(r[2][1]-r[0][1])/2;
  const A=[r[0][0]+half,mid],B=[r[1][0]-half,mid], P=(q,y)=>[q[0],q[1],y], rows=light?1:12;
  for(const [a,b,c,d,o] of [[r[0],r[1],B,A,[0,-1,1]],[r[1],r[2],B,B,[1,0,1]],[r[2],r[3],A,B,[0,1,1]],[r[3],r[0],A,A,[-1,0,1]]])
    for(let i=0;i<rows;i++) {
      const L=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,eave+(ridge-eave)*t], t=i/rows,v=(i+1)/rows;
      k.quad3(i===rows-1&&c===d ? [L(a,d,t),L(b,c,t),L(a,d,v)] : [L(a,d,t),L(b,c,t),L(b,c,v),L(a,d,v)],o,i%2?'#6b5b4b':'#73634f');
    }
  k.flat(r,eave-.02,'#5d5040',true);
  for(let i=0;i<4;i++)k.wall(r[i],r[(i+1)%4],eave-.2,eave,trim);
  return {floor,ring};
}
