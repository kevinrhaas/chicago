// T-4658. The two round panorama buildings of the 1933 Midway. The Koss panorama and
// postcard 18 give their outlines, bands, signs and roofs; the sides turned away from both
// pictures, the entrances and every colour are reconstructed. The readings are in
// docs/RESEARCH/worlds-fairs/1933/ROTUNDAS.md. Parts are named by their place in
// data/traces/fairgrounds/1933/midway-rotundas.json. Heights are metres above the datum.
import { signWriter } from './exhibition-signs-1933.js';
import { lampRow } from './night-lamps-1933.js';
import { villageKit } from './village-kit-1933.js';

export const pantheonParts=['drum','entrance hall','pylon','canopy'];
export const gettysburgParts=['drum','entrance','ticket booth'];
const white='#f2eee3', pale='#dcd8cc', dark='#4c5660', iron='#3a3634', bulb='#faedcf';
const room='#2b2624', oak='#6a4a33', glass='#39474b';
const unit=(a,b)=>{ const l=Math.hypot(b[0]-a[0],b[1]-a[1]); return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
const middle=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);

// A pair of panelled doors with small lights, set on a wall.
function doors(f,x,w,h,k) {
  f.ledge(x-w/2-.12,x-w/2,.02,h+.12,white,.1); f.ledge(x+w/2,x+w/2+.12,.02,h+.12,white,.1);
  f.ledge(x-w/2-.12,x+w/2+.12,h,h+.14,white,.12);
  f.panel(x-w/2,x+w/2,.02,h,oak,.03);
  for (const s of [-1,1]) {
    const c=x+s*w/4, q=w/4-.09;
    f.panel(c-q,c+q,1.25,h-.16,glass,.045);
    if (k.light) continue;
    f.panel(c-q,c+q,.2,1.05,'#573b29',.045);
    f.panel(c-.02,c+.02,1.25,h-.16,oak,.055);
    f.panel(c-q,c+q,1.8,1.84,oak,.055);
  }
  f.panel(x-.018,x+.018,.02,h,room,.05);
}

// ---------------------------------------------------------------- Panthéon de la Guerre
export function drawPantheon(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, word=signWriter(datum,api), lit=lampRow(record.id);
  const [drum,hall,pylon,canopy]=record.parts, c=middle(drum.pts), n=drum.pts.length, wall=drum.wall;
  const eave=drum.height_m-.3, out=(p,by)=>{ const u=unit(c,p); return [p[0]+u[0]*by,p[1]+u[1]*by]; };
  // The painted bands under the eave, read off both edges of the drum: a dark strip in the
  // shade of the eave, then white, dark, white and dark over the plain wall.
  const bands=[[low,12.95,wall],[12.95,14.35,dark],[14.35,15.65,white],[15.65,16.95,dark],[16.95,18.2,white],[18.2,eave,'#827e74']];
  for (const [y0,y1,tint] of bands) k.ring(drum.pts,y0,y1,tint);
  const crease=drum.pts.map((p,i)=>k.frame(p,drum.pts[(i+1)%n]));
  if (!light) for (const f of crease) {
    for (const y of [3.3,6.5,9.7]) f.panel(0,f.w,y,y+.05,'#a29d90',.012);
    for (const q of [.25,.5,.75]) f.panel(f.w*q-.025,f.w*q+.025,low,12.95,'#a9a497',.012);
    f.ledge(-.05,.05,low,eave,'#a8a396',.04);
  }
  // Low cone of sixteen seamed sheets, its thin dark edge and the ventilator on a neck.
  const edge=drum.pts.map(p=>out(p,.42)), top=eave+3.75, head=drum.pts.map(p=>k.lerp(c,p,.055));
  k.ring(edge,eave,eave+.3,iron); k.cap(edge,eave,iron,true);
  edge.forEach((p,i)=>{
    const q=edge[(i+1)%n], a=head[i], b=head[(i+1)%n];
    k.quad([...p,eave+.3],[...q,eave+.3],[...b,top],[...a,top],drum.roof);
    if (light) return;
    // A standing seam on each hip.
    const u=unit(c,p), s=[-u[1]*.09,u[0]*.09];
    const P=(v,y,w)=>[v[0]+s[0]*w,v[1]+s[1]*w,y];
    k.quad(P(p,eave+.3,-1),P(p,eave+.42,0),P(a,top+.12,0),P(a,top,-1),pale);
    k.quad(P(p,eave+.42,0),P(p,eave+.3,1),P(a,top,1),P(a,top+.12,0),pale);
  });
  k.turned(c,light ? 14 : 24,[[1.18,top-.1,pale],[.95,top+.5,pale],[.9,top+1.35,pale],[1.55,top+1.6,white],
    [1.6,top+1.72,white],[1.6,top+4.1,white],[1.68,top+4.16,white],[1.6,top+4.3,pale],[0,top+4.38,pale]]);
  // PANTHEON across the four sides toward the city, no letter over a corner. The numbers are
  // each letter's centre, in sides along the wall, and its width in metres.
  const toCity=Math.atan2(.6415,-.7671), turn=f=>Math.atan2(-(f.xy(1)[0]-f.xy(0)[0]),f.xy(1)[1]-f.xy(0)[1]);
  const near=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
  const first=crease.map((f,i)=>[near(turn(f)-(toCity-59.6*Math.PI/180)),i]).sort((a,b)=>a[0]-b[0])[0][1];
  [['P',.68,2.2],['A',1.18,2.5],['N',1.5,2.25],['T',1.82,2.3],['H',2.2,2.5],['E',2.67,2.3],['O',3.21,2.8],['N',3.68,2.5]]
    .forEach(([l,at,w])=>{
      const f=crease[(first+Math.floor(at))%n], x=(at%1)*f.w-w/2, box={width:w,gap:0};
      word(f,l,x,15.65,3.2,white,{...box,radius:.085,depth:.2});
      word(f,l,x,15.65,3.2,'#8d8472',{...box,radius:.045,outerRadius:.085,depth:.24,inlay:true});
    });

  // The entrance hall runs from the drum to the street under a low gable.
  const [backN,streetN,streetS,backS]=hall.pts, h=hall.height_m, ridge=h+2.4;
  const front=k.frame(streetN,streetS), north=k.frame(backN,streetN), south=k.frame(streetS,backS);
  const open=[4.7,16.6], tall=3.95, deep=1.5;
  for (const f of [north,south]) {
    f.panel(0,f.w,low,h,hall.wall,0);
    if (!light) { for (let x=2.4;x<f.w;x+=2.4) f.panel(x-.03,x+.03,low,h,'#d3cec0',.012); f.panel(0,f.w,5.6,5.66,'#d3cec0',.012); }
    f.panel(0,f.w,low,.5,'#8f8a7d',.02);
  }
  front.panel(0,open[0],low,h,hall.wall,0); front.panel(open[1],front.w,low,h,hall.wall,0);
  front.panel(open[0],open[1],tall,h,hall.wall,0);
  k.tri(k.at3(front,0,h),k.at3(front,front.w,h),k.at3(front,front.w/2,ridge),hall.wall);
  front.panel(0,open[0],low,.5,'#8f8a7d',.02); front.panel(open[1],front.w,low,.5,'#8f8a7d',.02);
  {
    // Both slopes run back until they meet the drum.
    const over=.35, drop=over*(ridge-h)/(front.w/2), long=-20, V=(x,y,d)=>k.at3(front,x,y,d);
    const eaves=[[-over,0],[front.w+over,front.w]], mid=front.w/2;
    k.quad(V(eaves[0][0],h-drop,.3),V(mid,ridge,.3),V(mid,ridge,-14.6),V(eaves[0][0],h-drop,long+1.6),hall.roof);
    k.quad(V(mid,ridge,.3),V(eaves[1][0],h-drop,.3),V(eaves[1][0],h-drop,long+2.6),V(mid,ridge,-14.6),hall.roof);
    // The verge and the undersides of the eaves.
    for (const [a,b] of [[eaves[0][0],mid],[mid,eaves[1][0]]]) {
      const ya=a===mid ? ridge : h-drop, yb=b===mid ? ridge : h-drop;
      k.quad(V(a,ya-.28,.3),V(b,yb-.28,.3),V(b,yb,.3),V(a,ya,.3),white);
      k.quad(V(b,yb-.28,.3),V(a,ya-.28,.3),V(a,ya-.28,0),V(b,yb-.28,0),pale);
    }
    k.quad(V(eaves[0][0],h-drop,long+1.6),V(0,h-.02,long+1.6),V(0,h-.02,.3),V(eaves[0][0],h-drop,.3),pale);
    k.quad(V(eaves[1][0],h-drop,.3),V(front.w,h-.02,.3),V(front.w,h-.02,long+2.6),V(eaves[1][0],h-drop,long+2.6),pale);
  }
  // The doors stand back in a porch cut into the front.
  {
    const f=k.frame(front.xy(open[0],-deep),front.xy(open[1],-deep)), side=(x,a,b)=>k.quad(k.at3(front,x,low,a),k.at3(front,x,low,b),k.at3(front,x,tall,b),k.at3(front,x,tall,a),pale);
    side(open[0],0,-deep); side(open[1],-deep,0);
    f.panel(0,f.w,low,tall,'#c9c2b0',0);
    k.quad(k.at3(front,open[0],tall,-deep),k.at3(front,open[1],tall,-deep),k.at3(front,open[1],tall,0),k.at3(front,open[0],tall,0),pale);
    for (const x of [3.35,5.95,8.55]) doors(f,x,1.9,2.5,k);
    // A pay window at each end, and the attraction's full name over the doors.
    for (const x of [1.1,f.w-1.1]) {
      f.panel(x-.6,x+.6,1.05,2.25,glass,.03); f.ledge(x-.75,x+.75,.95,1.05,oak,.32);
      f.ledge(x-.75,x+.75,2.25,2.4,white,.1);
      if (!light) for (const q of [-.3,0,.3]) f.panel(x+q-.02,x+q+.02,1.05,2.25,'#8a6f43',.05);
    }
    f.panel(.5,f.w-.5,2.95,3.7,dark,.04);
    word(f,'PANTHEON DE LA GUERRE',1.1,3.08,.46,white,{width:f.w-2.2,gap:.09,radius:.06,depth:.07});
  }
  // The dark marquee across the whole front, bulbs along its edge and under it.
  {
    const p=canopy.pts, y=canopy.base_m, t=canopy.height_m;
    k.box(p,y,t,canopy.wall,canopy.roof);
    const f=k.frame(p[1],p[2]), m=light ? 9 : 21;
    f.panel(0,f.w,t-.12,t,'#8a6f43',.02);
    for (let i=0;i<m;i++) { const x=(i+.5)*f.w/m; f.ledge(x-.07,x+.07,y+.12,y+.26,bulb,.08); }
    for (const x of [3.4,7.5,10.5,13.5,17.6]) {
      const q=front.xy(x+.5,1.3); k.post(q,.13,y-.14,y,bulb,light ? 6 : 10); lit(...q,{y:datum+y-.1,halo:.5,pool:3});
    }
  }
  // The street front: dark and pale fins stepped round the foot of a tall flat pylon.
  {
    const roof=canopy.height_m, f=k.frame(pylon.pts[1],pylon.pts[2]), mid=front.w/2-1.1;
    const fin=(x,w,y,d,tint)=>front.ledge(mid+x-w/2,mid+x+w/2,roof-.02,y,tint,d);
    for (const s of [-1,1]) {
      fin(s*5.75,.9,8.8,1.3,iron);
      for (const [x,tint] of [[4.75,white],[3.95,iron],[3.15,white],[2.4,iron]]) fin(s*x,.8,8.05,.95,tint);
    }
    k.box(pylon.pts,roof-.02,pylon.height_m,pylon.wall,pale);
    if (!light) for (const x of [.12,f.w-.12]) f.ledge(x-.1,x+.1,roof,pylon.height_m,white,.07);
    f.ledge(-.06,f.w+.06,pylon.height_m-.2,pylon.height_m+.05,white,.08);
    [...'PANTHEON'].forEach((l,i)=>word(f,l,f.w/2-.37,14.75-i*.98,.74,'#4a3f38',{width:.74,gap:0,radius:.1,depth:.1}));
    // Two blades stand on its head.
    for (const x of [1.35,2.65]) {
      const q=[[x-.16,-.95],[x-.16,-.1],[x+.16,-.1],[x+.16,-.95]].map(([a,d])=>f.xy(a,d));
      k.box(q,pylon.height_m,20.2,white);
    }
  }
  // Staffs on the hall's street corners and along its north eave.
  const cloths=['#b8402f','#2f5672',white];
  [[front.xy(5.4,-.6),h+1.1,18.6],[front.xy(front.w-.5,-.6),h+.1,16.2],[north.xy(6,-.4),h+.1,15.6]].forEach(([p,y0,y1],i)=>{
    k.post(p,.055,y0,y1,white,light ? 5 : 8);
    if (api.flags) api.flags.fly(p,datum+y1-.1,1.9,1.15,cloths[i]);
  });
}

// ---------------------------------------------------------------- Battle of Gettysburg
export function drawGettysburg(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, word=signWriter(datum,api), lit=lampRow(record.id);
  const [drum,porch,booth]=record.parts, c=middle(drum.pts), H=drum.height_m, wall=drum.wall;
  const R=Math.hypot(drum.pts[0][0]-c[0],drum.pts[0][1]-c[1])-.02, sides=light ? 48 : 96, N=light ? 32 : 64;
  // A face bent round the drum. x runs from the viewer's left to right, from compass bearing b.
  const bent=(b,r=R)=>({xy:(x,d=0)=>{ const a=Math.PI/2-b*Math.PI/180+x/r; return [c[0]+(r+d)*Math.cos(a),c[1]+(r+d)*Math.sin(a)]; }});
  const flat=(b,w,r=R)=>{ const f=bent(b,r), a=w/2; return k.frame(f.xy(-a),f.xy(a)); };
  k.turned(c,N,[[R,low,wall],[R,.5,wall],[R-.3,1.3,wall],[R-.3,H-3.05,wall]]);
  // Under the cornice, a dark recess behind a row of small brackets.
  const foot=H-3.05, band=H-1.95, B=R+.1;
  k.turned(c,N,[[R-.3,foot,wall],[R-.22,foot,white],[R-.22,foot+.12,white]]);
  k.turned(c,N,[[R-.42,foot+.12,iron],[R-.42,band,iron],[B,band,iron]]);
  for (let i=0;i<sides;i++) {
    const f=flat(i*360/sides,light ? .5 : .34,R-.42);
    f.ledge(0,f.w,foot+.16,band-.02,'#cfc9bb',.42);
  }
  // The plain painted cornice, its coping and the shallow gutter behind it.
  k.turned(c,N,[[B,band,white],[B,H-.12,white]]);
  k.turned(c,N,[[B+.1,H-.14,white],[B+.1,H,white],[B-.3,H,white],[B-.3,H-.55,iron]]);
  // Dark roof, a low ring of louvres and a second, paler cone over it.
  const ring=H+3.55, lip=ring+1.15, top=lip+2.95;
  k.turned(c,N,[[B-.28,H-.5,drum.roof],[7.3,ring,drum.roof]]);
  k.turned(c,light ? 24 : 48,[[7.25,ring-.08,iron],[7.25,lip,iron]]);
  if (!light) for (let i=0;i<40;i++) { const f=flat(i*9,.16,7.25); f.panel(0,f.w,ring,lip,'#b8b2a5',.05); }
  k.turned(c,light ? 24 : 48,[[7.25,lip,iron],[7.95,lip-.06,iron],[7.95,lip+.1,'#a9a59b'],[0,top,'#c3bfb4']]);
  // Sixteen thin staffs round the rim (postcard 18).
  for (let i=0;i<16;i++) k.post(bent(i*22.5+8).xy(0,-.28),.05,H-.3,H+2.5,white,light ? 4 : 6);
  // The downpipe and the two unreadable lines of a smaller sign, on the side to the city.
  { const f=flat(351,.2,R-.3); f.ledge(0,f.w,.2,foot,'#8d897f',.14); }
  { const f=flat(342,3.2,R-.3); f.ledge(0,f.w,8.1,10.1,'#d9d3c5',.1); f.panel(.45,f.w-.75,9.25,9.75,'#4a443e',.12); f.panel(.25,f.w-.25,8.4,9,'#4a443e',.12); }
  word(bent(26,B),'BATTLE OF GETTYSBURG',0,H-1.6,1.22,'#3d3733',{width:20.5,gap:.3,space:.95,radius:.085,depth:.1});

  // The entrance, on the side no picture shows: three pairs of doors under a flat canopy,
  // in a porch that faces the drive.
  {
    const [s0,s1,s2,s3]=porch.pts, g=k.frame(s1,s2), wide=g.w, h=porch.height_m;
    for (const f of [k.frame(s0,s1),g,k.frame(s2,s3)]) f.panel(0,f.w,low,h,porch.wall,0);
    for (const x of [wide/2-2.5,wide/2,wide/2+2.5]) doors(g,x,1.9,2.5,k);
    g.panel(.5,wide-.5,2.95,3.75,dark,.03);
    word(g,'BATTLE OF GETTYSBURG',.9,3.1,.48,white,{width:wide-1.8,gap:.08,space:.3,radius:.06,depth:.06});
    const roof=[g.xy(-.4,-2.1),g.xy(-.4,2.3),g.xy(wide+.4,2.3),g.xy(wide+.4,-2.1)];
    k.box(roof,4.05,4.35,white,'#8c8a84');
    const e=k.frame(roof[1],roof[2]), m=light ? 7 : 15;
    for (let i=0;i<m;i++) { const x=(i+.5)*e.w/m; e.ledge(x-.06,x+.06,4.13,4.25,bulb,.07); }
    for (const x of [0,wide]) k.post(g.xy(x,2),.09,low,4.05,white,light ? 6 : 10);
    for (const x of [1.4,wide/2,wide-1.4]) { const q=g.xy(x,1.2); k.post(q,.12,3.93,4.05,bulb,light ? 6 : 10); lit(...q,{y:datum+3.95,halo:.5,pool:3}); }
  }
  // The white ticket booth by the drive: a dark base, open windows and a flat roof.
  {
    const p=booth.pts, mid=middle(p), h=booth.height_m, big=p.map(q=>k.lerp(mid,q,1.2));
    k.walls(p,1.02,booth.wall,.35); k.walls(p,.35,'#4a4540');
    for (const side of ['W','S','E','N']) {
      const f=k.face(p,side);
      f.panel(0,.14,1.02,h-.3,booth.wall,0); f.panel(f.w-.14,f.w,1.02,h-.3,booth.wall,0); f.panel(.14,f.w-.14,2.35,h-.3,booth.wall,0);
      f.panel(.14,f.w-.14,1.02,2.35,glass,-.05);
      f.ledge(-.04,f.w+.04,1,1.08,white,.24);
      if (!light) f.panel(f.w/2-.03,f.w/2+.03,1.08,2.35,booth.wall,0);
    }
    k.box(big,h-.3,h-.08,booth.wall,booth.roof);
    lit(...mid,{y:datum+2.9,halo:.5,pool:2.5});
  }
}
