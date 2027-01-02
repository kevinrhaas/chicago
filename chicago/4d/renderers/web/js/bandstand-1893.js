// SPDX-License-Identifier: GPL-3.0-or-later
// Official Views, plate 26, Band Stand at Administration Building. All
// dimensions in fractions of overall height. The stair faces local -Z.
const radius=.494, front=radius*Math.cos(Math.PI/8), floor=.278;
const toe=.845, count=17, run=(toe-front)/count, half=.171;
const corners=Array.from({length:8},(_,i)=>{
  const a=(i+.5)*Math.PI/4;
  return [radius*Math.cos(a),radius*Math.sin(a)];
});
const stone='#e6dbc4', white='#f9efd7', wash='#c9bba6', shade='#978972';
const bronze='#70553c', rim='#57524a', tin='#bdb6a6', dark='#393b35', oak='#654732';

export function bandstand1893({quad,pole,box,globe,light}) {
  const course=(y,h,r,color,end=r)=>pole(0,0,y,h,r,color,end/r,8);
  course(-.008,.28,.478,stone);
  for(const [y,h,r,c] of [[0,.012,.503,wash],[.077,.009,.498,white],[.231,.009,.495,wash],
    [.242,.012,.499,stone],[.254,.01,.503,shade],[.264,.014,.511,white]]) course(y,h,r,c);
  for(let i=0;i<8;i++) {
    const [x,z]=corners[i],[u,v]=corners[(i+1)%8];
    const pt=(t,y,r=1)=>[(x+(u-x)*t)*r,y,(z+(v-z)*t)*r];
    const strip=(a,b,l,h,r,c)=>quad(pt(a,l,r),pt(a,h,r),pt(b,h,r),pt(b,l,r),c);
    // Open fretwork. Two crossed runs of diamonds in each framed panel.
    function lattice(l,h,n,r) {
      const y=(l+h)*.5, w=light?.019:.012;
      for(let j=0;j<n;j++) {
        const a=.045+.91*j/n,b=.045+.91*(j+1)/n,m=(a+b)/2;
        for(const f of [l,h]) {
          quad(pt(a-w,y,r),pt(a+w,y,r),pt(m+w,f,r),pt(m-w,f,r),white);
          quad(pt(b-w,y,r),pt(b+w,y,r),pt(m+w,f,r),pt(m-w,f,r),white);
        }
        if(!light)strip(m-.007,m+.007,l,h,r,stone);
      }
    }
    pole(x,z,.01,.234,.029,stone,1,6);
    pole(x,z,floor,.026,.03,wash,1,8);
    pole(x,z,.304,.024,.027,white,.65,8);
    pole(x,z,.328,.218,.017,white,.85,light?6:12);
    pole(x,z,.546,.012,.019,wash,1.16,8);
    pole(x,z,.558,.022,.022,stone,1.42,8);
    pole(x,z,.58,.011,.034,white,1,8);
    strip(0,1,.587,.643,.984,dark);
    if(!light) lattice(.592,.636,17,1);
    for(const j of [0,.33,.66,.96]) strip(j,j+.04,.587,.64,1.01,stone);
    if(!light) for(let j=0;j<19;j++) strip((j+.2)/19,(j+.77)/19,.639,.658,1.042,white);
    if(i===5)continue;
    // Recessed glazed openings, dark reveals, panelled apron and returns.
    strip(.056,.944,.082,.226,.974,shade);
    for(let j=0;j<3;j++) {
      const a=.098+j*.273,b=a+.259;
      // Plate 26. Three large panes behind a dark frame and low rail.
      // The surface shader follows this reveal without a second plane.
      strip(a,b,.093,.211,.978,'#414340');
      strip(a,b,.196,.211,.982,dark);
      strip(a,b,.099,.110,.982,dark);
      strip(a,b,.021,.068,.986,wash);
      strip(a+.014,b-.014,.027,.062,.99,stone);
      strip(a-.022,a+.006,.093,.211,.984,bronze);
    }
    for (const [a,b] of [[.04,.096],[.905,.96]])strip(a,b,.084,.225,1.003,white);
    strip(.075,.925,.215,.228,1.012,white);
    strip(.056,.944,.086,.093,1.01,white);
    for(const y of [floor,.358])strip(0,1,y,y+.013,1.012,white);
    for(const t of [.04,.34,.66,.96])strip(t-.017,t+.017,.29,.359,1.009,stone);
    lattice(.29,.359,light?6:12,1);
  }
  for(let i=0;i<count;i++) {
    const y=floor*(i+1)/count,z=-toe+(i+.5)*run;
    box(0,0,z,half*2,y,run,oak);
    // Light only along the nosing. Recess the dark tread behind it.
    box(0,y-.003,z-run/2+.0005,half*2+.002,.0033,.003,wash);
  }
  for(const x of [-.183,.183]) {
    const s=Math.sign(x);
    box(x,.08,-toe,.023,floor,.017,white,1,0,toe-front);
    box(x,0,-toe,.042,.1,.044,stone);
    pole(x,-toe,.1,.023,.021,white,.72,8);
    globe(x,.133,-toe,.01,stone);
    for(let j=0;j<count;j++){
      const z=-toe+j*run,y=floor*j/count;
      box(x,0,z+run/2,.021,y+.037,run,wash);
      box(x,y+.033,z,.006,.047+floor/count,.006,white,1,0,run);
      box(x+s*.001,y+.033,z+run,.006,.047,.006,stone,1,0,-run);
    }
  }
  course(.577,.012,.516,stone);
  course(.632,.008,.516,white);
  course(.641,.011,.531,wash);
  course(.653,.008,.685,shade);
  course(.661,.009,.689,white);
  course(.670,.009,.68,stone);
  course(.679,.008,.682,white);
  // Plates 17, 23, 24, 25 and 26: a shallow pale eave, and on it a roof that bulges almost
  // straight up from its foot, dark round that edge, and rounds over pale to the lantern.
  course(.687,.022,.659,wash,.49);
  const bulge=light?[[.706,.478],[.748,.49],[.795,.36],[.834,.12]]
    :[[.706,.474],[.718,.49],[.738,.495],[.758,.478],[.777,.437],[.796,.366],[.813,.27],[.826,.18],[.834,.12]];
  for(let i=1;i<bulge.length;i++)course(bulge[i-1][0],bulge[i][0]-bulge[i-1][0],bulge[i-1][1],bulge[i][0]<.76?rim:tin,bulge[i][1]);
  course(.834,.016,.136,stone);
  course(.85,.04,.117,dark);
  for(let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    pole(.118*Math.cos(a),.118*Math.sin(a),.85,.04,.004,stone,1,4);
  }
  course(.89,.013,.132,white);
  course(.903,.017,.12,tin,.106);
  course(.92,.022,.106,tin,.03);
  pole(0,0,.942,.012,.022,bronze);
  globe(0,.976,0,.024,bronze);
}

// Same local corners, nosings, landings and handrail edges as the render.
// Deck heights include the small embedding offset in the furnishing matrix.
export function bandstandWalk(id,matrix,decks,footprints) {
  const m=matrix.elements;
  const en=([x,z])=>[m[12]+x*m[0]+z*m[8],-m[14]-x*m[2]-z*m[10]];
  const level=h=>m[13]+h*m[5];
  function surface(name,poly,h) {
    decks.push({id:id+':'+name,pts:poly.map(en),y:level(h)});
  }
  function barrier(name,[x,z],[u,v],h) {
    const dx=u-x,dz=v-z,t=.009/Math.hypot(dx,dz),a=-dz*t,b=dx*t;
    footprints.push({id:id+':'+name,top:level(h),
      pts:[[x-a,z-b],[x+a,z+b],[u+a,v+b],[u-a,v-b]].map(en)});
  }
  surface('stage',corners,floor);
  for(let i=0;i<8;i++) {
    if(i!==5)barrier('rail'+i,corners[i],corners[(i+1)%8],.371);
  }
  for(let i=0;i<count;i++) {
    const z=-toe+i*run,end=z+run+.00001;
    surface('step'+i,[[-half,z],[half,z],[half,end],[-half,end]],floor*(i+1)/count);
  }
  for(const x of [-.183,.183])barrier('side'+x,[x,-toe],[x,-front],.371);
}
