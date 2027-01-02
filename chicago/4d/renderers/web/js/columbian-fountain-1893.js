import { Euler, Matrix4, Vector3 } from 'three';

// MacMonnies' Columbian Fountain. Local +Z points toward the Republic.
// The pool keeps Flinn's 150 ft (Official Guide, pp. 38–40); the steps, balustrade and
// columns follow Official Views plates 15, 17, 23 and 24. Hull sheer,
// poses and ornament are estimates from the south and rear Jackson views.
const STONE = '#ded9ca', WHITE = '#f2ecdc', RECESS = '#b0ac9f';
const STAFF = '#ece6d7', CLOTH = '#d4cebe', HAIR = '#c2bba9';
const POOL = '#48544f';
// The hull reads much darker than the white figures in plates 23 and 24; its hue is an estimate.
const HULL = '#756c5e', HOLLOW = '#5c5448', BAND = '#9c917e';
const LEVEL = 2.35;
const { sin, cos, PI } = Math;
const sides = [-1, 1];

function polar(r, h, a) {
  return [r * sin(a), h, r * cos(a)];
}

// Small modelling frame, with heights measured up from the upper pool.
function frame(x, y, z, angle = 0, scale = 1) {
  const s = sin(angle) * scale, c = cos(angle) * scale;
  return (u, h, w) => [x + c*u + s*w, LEVEL + y + h*scale, z + c*w - s*u];
}

// A continuous strip along a line of paired points, used for trailing fabric,
// feather vanes and blades. Order each pair looking along the strip.
function strip(g, rows, color) {
  for (let i=1; i<rows.length; i++) {
    g.tri(rows[i-1][0], rows[i-1][1], rows[i][1], color);
    g.tri(rows[i-1][0], rows[i][1], rows[i][0], color);
  }
}

// Plan from plates 24 and 115 of the Official Views: the pool is 45.4 m across between the two
// columns but 41 m from front to back. Round its lakeward half go four steps, a broad landing,
// four more steps, a second landing, and a low wall standing in the water. They end against the
// terrace that carries the stags, a little sooner on the south bank than the north.
const ACROSS = 22.7, ALONG = 20.5, OUTER = 6.8, RISE = .155, END = { 1: 8, [-1]: 5 };
const RIMS = [0,.42,.84,1.26,2.95,3.37,3.79,4.21];
/** A point on the pool's outline moved out by d, at angle a from the lakeward axis. */
const rim = (d,h,a) => [(ACROSS+d)*sin(a), h, (ALONG+d)*cos(a)];

function basin(g, light) {
  const count = light ? 20 : 64;
  const ring = (d,h,i) => {
    const from = -Math.acos(END[-1]/(ALONG+d)), to = Math.acos(END[1]/(ALONG+d));
    return rim(d, h, from + (to-from)*i/count);
  };
  // [distance out, height] down the steps, from the lip of the pool to below the water.
  const section = [[-.42,LEVEL-.06],[-.42,LEVEL+.04]], tints = [RECESS];
  let h = LEVEL+.04;
  for (let i=0; i<RIMS.length; i++) {
    const r=RIMS[i];
    if (light) { section.push([r,h],[r,h-RISE]); tints.push(WHITE,STAFF); }
    else {
      // A rounded nosing over each riser, which the thin water darkens toward its foot.
      section.push([r+.03,h],[r+.05,h-.035],[r,h-.055],[r-.03,h-RISE]);
      tints.push(i%4 ? WHITE : STAFF,WHITE,RECESS,STAFF);
    }
    h -= RISE;
  }
  section.push([OUTER,h],[OUTER+.04,h-.05],[OUTER+.04,h-.24],[OUTER-.03,h-.29],[OUTER-.03,-.1],[OUTER-.03,-.55]);
  tints.push(STAFF,WHITE,WHITE,RECESS,STAFF,'#a59f8c');
  for (let j=1; j<section.length; j++) for (let i=0; i<count; i++) {
    const p=section[j-1], q=section[j];
    g.quad(ring(...q,i),ring(...q,i+1),ring(...p,i+1),ring(...p,i),tints[j-1]);
  }
  const sheet = light ? 36 : 72;
  for (let i=0; i<sheet; i++) g.tri(rim(-.3,LEVEL,2*PI*i/sheet),rim(-.3,LEVEL,2*PI*(i+1)/sheet),[0,LEVEL,0],POOL);
  // A dry shelf widens toward each column, between the water and the top step (plate 115).
  for (const s of sides) {
    const shelf=[[21.6,-5.5],[20.1,-4.4],[19.2,-3],[18.9,0],[18.6,4],[18.2,8],[17.4,11.5],[16.3,13.9]];
    for (let i=1; i<shelf.length; i++) {
      const at = ([x,z]) => { const t=Math.atan2(x/ACROSS,z/ALONG), o=rim(-.4,LEVEL+.05,t); return [[s*x,LEVEL+.05,z],[s*o[0],o[1],o[2]],[s*x,LEVEL-.02,z]]; };
      const a=at(shelf[i-1]), b=at(shelf[i]);
      if (s>0) { g.quad(a[0],b[0],b[1],a[1],STAFF); g.quad(a[2],b[2],b[0],a[0],STONE); }
      else { g.quad(a[1],b[1],b[0],a[0],STAFF); g.quad(a[0],b[0],b[2],a[2],STONE); }
    }
  }
  // Arcs of foam where the jets fall.
  if (!light) {
    for (let i=0; i<94; i++) {
      const a = (i+1)*2.98/95 - 1.49;
      const r = 4.3 + 12.9 * ((i*37)%91)/91;
      const w = (.18 + .21 * (1+sin(i*4))) / r;
      g.tri(polar(r, LEVEL+.012, a-w), polar(r, LEVEL+.012, a+w),
        polar(r-.06, LEVEL+.012, a), i%3 ? '#5b6f68' : '#2f4039');
    }
  }

  // Round the west a balustrade stands on the paving, before the pool's own wall (plates 23 and 24).
  const ends = [Math.acos(END[1]/ALONG), 2*PI-Math.acos(END[-1]/ALONG)];
  const n = light ? 20 : 44;
  const arc = (d,h,i) => rim(d, h, ends[0] + (ends[1]-ends[0])*i/n);
  const band = (rows,colors) => {
    for (let i=0; i<n; i++) for (let j=1; j<rows.length; j++) {
      const a=rows[j-1], b=rows[j];
      g.quad(arc(...a,i),arc(...a,i+1),arc(...b,i+1),arc(...b,i),colors[j-1]);
    }
  };
  band([[-.02,1.2],[-.02,LEVEL],[-.06,LEVEL+.07],[-.24,LEVEL+.07],[-.24,LEVEL-.06]],[RECESS,STONE,STONE,RECESS]);
  band([[.56,1],[.56,1.72],[.5,1.76],[-.02,1.76]],[STAFF,WHITE,WHITE]);
  band([[.12,2.5],[.54,2.5],[.54,2.63],[.48,2.68],[.18,2.68],[.12,2.63],[.12,2.5]],[RECESS,WHITE,WHITE,WHITE,WHITE,WHITE]);
  const turns = light ? 2 : 6, posts = light ? 5 : 4;
  for (let i=0; i<n; i++) {
    for (let j=0; j<turns; j++) {
      if (!light && !(i%posts) && !j) continue;
      const at = arc(.33,0,i+j/turns);
      g.lathe(at, light ? [[1.76,.11],[2.5,.08]] : [[1.76,.1],[1.84,.1],[1.98,.125],[2.18,.062],[2.38,.055],[2.5,.1]],STONE,light ? 4 : 6);
    }
    if (i%posts===0) { const t=ends[0]+(ends[1]-ends[0])*i/n; g.box(arc(.33,2.24,i),[.52,1.02,.56],WHITE,Math.atan2(sin(t)*ALONG,cos(t)*ACROSS)); }
  }

  // Perimeter arcs and higher plumes between the horse groups.
  const nq = light ? 10 : 30;
  for (let i=0; i<nq; i++) {
    const a = 2*PI*(i+.5)/nq;
    g.jet(polar(17.82,LEVEL,a),polar(13.25,LEVEL,a+.07),1.15,.043);
  }
  for (let i=0; i<8; i++) {
    const a=i*PI/4;
    g.jet(polar(14.38,LEVEL,a),polar(14.55,LEVEL,a+.014),i%2 ? 4.6 : 5.25,.145);
    if (!light) g.jet(polar(14.34,LEVEL,a),polar(13.65,LEVEL,a-.04),3.5,.078);
  }
}

// The two columns flanking the barge, set out and proportioned from plates 15, 17 and 24.
const COLUMN = [23.6, -1.4];
function columns(g, light) {
  for (const s of sides) {
    const [x,z]=[s*COLUMN[0],COLUMN[1]];
    // Square mouldings: [height, half width] pairs, walked up one shaft of four faces.
    const square = (rows,color) => {
      for (let j=1; j<rows.length; j++) for (let k=0; k<4; k++) {
        const at = ([h,w],q) => [x+w*[1,-1,-1,1][q%4],h,z+w*[1,1,-1,-1][q%4]];
        if (rows[j][1]) g.quad(at(rows[j-1],k+1),at(rows[j-1],k),at(rows[j],k),at(rows[j],k+1),color);
        else g.tri(at(rows[j-1],k+1),at(rows[j-1],k),at(rows[j],k),color);
      }
    };
    square([[1,1.8],[2,1.8],[2.05,1.77],[2.05,1.52]],STAFF);
    square([[2.05,1.52],[2.5,1.52],[2.54,1.5],[2.54,1.3],[3.5,1.3],[3.55,1.38],[3.62,1.38],[3.68,1.27],[4.06,1.27],[4.1,1.34],[4.18,1.34],[4.18,1.02]],STAFF);
    square([[4.18,1.02],[4.42,1],[4.48,.9],[4.64,.9],[4.74,.78],[4.9,.7]],WHITE);
    square([[4.9,.7],[5.98,.61],[6,.66],[6.06,.66],[6.06,.62],[6.48,.62],[6.52,.69],[6.64,.77],[6.72,.77],[6.76,.66],[6.76,0]],STAFF);
    if (!light) {
      for (let k=0; k<4; k++) {
        const a=k*PI/2, out=[sin(a),cos(a)], side=[cos(a),-sin(a)];
        // Wreaths along the frieze of the pedestal and dentils under its cornice.
        for (const u of [-.32,.32]) for (let i=0;i<10;i++) {
          const t=i*PI/5, v=t+PI/5, q=(w)=>[x+out[0]*.63+side[0]*(u+.14*cos(w)),6.27+.16*sin(w),z+out[1]*.63+side[1]*(u+.14*cos(w))];
          g.rod(q(t),q(v),.045,.045,WHITE,5,false);
        }
        for (let i=0;i<11;i++) { const u=(i-5)*.115; g.box([x+out[0]*.69+side[0]*u,6.57,z+out[1]*.69+side[1]*u],[.065,.08,.07],WHITE,a); }
        // A shell stands at each corner of the cornice, round the foot of the shaft.
        const b=a+PI/4, c=[sin(b),cos(b)];
        for (let i=-2;i<=2;i++) g.rod([x+c[0]*.68,6.76,z+c[1]*.68],[x+c[0]*(.84-.03*Math.abs(i))+c[1]*i*.13,7.28-.07*Math.abs(i),z+c[1]*(.84-.03*Math.abs(i))-c[0]*i*.13],.05,.09,WHITE,5);
      }
    }
    // A fluted shaft on a moulded base, its fillets catching the light.
    g.lathe([x,0,z],[[6.76,.52],[6.88,.54],[6.96,.49],[7.04,.44],[7.14,.47],[7.2,.415]],WHITE,light?10:20);
    if (light) g.lathe([x,0,z],[[7.2,.405],[13.48,.355]],STAFF,10);
    else {
      const flutes=20, per=4;
      const flute=(t,k)=>{ const f=(k%per)/per, w=(.405-.05*t)*(f===0||f===.25?1:.925), a=2*PI*(Math.floor(k/per)+(f<=.25?f:f*1.1))/flutes; return [x+w*sin(a),7.2+6.28*t,z+w*cos(a)]; };
      for (let k=0;k<flutes*per;k++) g.quad(flute(0,k),flute(0,k+1),flute(1,k+1),flute(1,k),k%per===0?WHITE:STAFF);
    }
    // The leafy capital: two rows of curling leaves and a volute under each corner.
    g.lathe([x,0,z],[[13.48,.36],[13.52,.42],[13.57,.42],[13.61,.36],[14,.4],[14.22,.5]],STAFF,light?10:18);
    if (!light) for (const [row,y,h,r,m] of [[0,13.61,.32,.37,8],[1,13.62,.54,.38,8]]) for (let i=0;i<m;i++) {
      const a=(i+row/2)*2*PI/m, q=(d,t,v)=>[x+(r+d)*sin(a)+v*cos(a),y+h*t,z+(r+d)*cos(a)-v*sin(a)];
      strip(g,[[0,.0,.13],[.03,.45,.15],[.08,.8,.12],[.19,1,.08],[.22,.86,.03]].map(([d,t,v])=>[q(d,t,-v),q(d,t,v)]),WHITE);
    }
    square([[14.22,.54],[14.29,.58],[14.34,.54],[14.34,0]],WHITE);
    if (!light) for (let k=0;k<4;k++) { const a=k*PI/2+PI/4, c=[sin(a),cos(a)]; for (let i=0;i<7;i++) { const t=i*.95, r=.15-.019*i, q=(w,l)=>[x+c[0]*(.64+l*sin(w)),14.1+l*cos(w),z+c[1]*(.64+l*sin(w))]; g.rod(q(t,r),q(t+.95,r-.019),.045,.045,WHITE,5,false); } }
    square([[14.34,.42],[14.4,.42],[14.45,.34],[14.88,.34],[14.92,.41],[15,.45],[15,0]],STAFF);
    eagle(g,light,[x,15,z],s);
  }
}

/** An eagle alighting on a globe, wings arched over and tail trailing (plate 24). It looks to the lake. */
function eagle(g,light,[x,y,z],s) {
  const q=(u,h,w)=>[x+u,y+h,z+w], n=light?6:10;
  g.lathe([x,y,z],[[0,.4],[.07,.4],[.1,.3]],STONE,light?8:16);
  g.oval(q(0,.37,0),[.33,.31,.33],STONE,n,light?4:7);
  // Breast, back and neck drawn as one rounded form, leaning forward.
  const body=[[-.52,.72,.07],[-.3,.82,.15],[-.08,.97,.23],[.14,1.16,.255],[.27,1.34,.2],[.33,1.49,.12],[.4,1.6,.115],[.47,1.63,.05]];
  for (let i=1;i<body.length;i++) g.rod(q(0,body[i-1][1],body[i-1][0]),q(0,body[i][1],body[i][0]),body[i-1][2],body[i][2],STAFF,n,false);
  g.rod(q(0,1.62,.47),q(-.02*s,1.52,.62),.055,.01,RECESS,5);
  for (const d of sides) {
    g.rod(q(.1*d,.95,.02),q(.12*d,.66,.1),.13,.06,STAFF,n);
    if (!light) for (const t of [-.07,0,.07]) g.rod(q(.12*d,.67,.1),q(.12*d+t,.55,.24),.035,.02,STONE,5);
    // Wing: an arched leading edge from the shoulder, long feathers falling behind it.
    const lead=[[.13,1.28,.2],[.4,1.52,.24],[.72,1.58,.14],[1.0,1.44,-.02],[1.17,1.2,-.14]];
    const trail=[[.1,.96,-.14],[.34,.98,-.3],[.62,.98,-.42],[.9,.93,-.46],[1.13,.98,-.34]];
    strip(g,lead.map((a,i)=>[q(a[0]*d,a[1],a[2]),q(trail[i][0]*d,trail[i][1],trail[i][2])]),STAFF);
    for (let i=1;i<lead.length;i++) { const a=lead[i-1],b=lead[i]; g.rod(q(a[0]*d,a[1],a[2]),q(b[0]*d,b[1],b[2]),.075-.01*i,.065-.01*i,WHITE,light?4:7); }
    if (!light) for (let i=0;i<13;i++) {
      const t=i/12*(lead.length-1), k=Math.min(lead.length-2,Math.floor(t)), f=t-k;
      const mix=(r)=>r[k].map((v,m)=>v*(1-f)+r[k+1][m]*f), a=mix(lead), b=mix(trail);
      const m=a.map((v,j)=>v*.62+b[j]*.38), e=a.map((v,j)=>v+(b[j]-v)*1.12);
      g.rod(q(m[0]*d,m[1]+.02,m[2]+.02),q(e[0]*d,e[1],e[2]),.05,.03,i%2?STONE:WHITE,5);
      const c=a.map((v,j)=>v*.95+b[j]*.05);
      g.rod(q(c[0]*d,c[1]+.02,c[2]+.03),q(m[0]*d,m[1]-.03,m[2]+.03),.045,.04,i%2?WHITE:STONE,5);
    }
  }
  // The tail, a narrow fan.
  const fan=light?2:5;
  for (let i=0;i<fan;i++) { const u=(i/(fan-1)-.5); g.rod(q(u*.12,.78,-.42),q(u*.44,.5,-1.02),.05,.045,i%2?WHITE:STAFF,5); }
}

function stern(g,light,p) {
  const rim=light?6:10;
  const pillar=(a,b,r,w,tint=WHITE)=>g.rod(a,b,r,w,tint,5,false);
  // Elevation of the cartouche. The wider belt carrying the letters is flat.
  const rows=[
    [2.76,.229,-7.74],[2.91,.307,-7.83],[3.13,.44,-8.014],
    [3.41,.529,-8.131],[3.557,.655,-8.24],[3.62,.81,-8.24],
    [3.633,.933,-8.24],[4.09,.933,-8.24],[4.125,.781,-8.24],
    [4.228,.643,-8.24],[4.41,.556,-8.24],[4.687,.442,-8.24],[4.81,.33,-8.24]
  ];
  const edge=rows.map(([h,w,z])=>[p(-w,h,z),p(w,h,z)]);
  strip(g,edge,STONE);
  strip(g,rows.map(([h,w,z])=>[p(w,h,z+.2+.36*w),p(-w,h,z+.2+.36*w)]),STONE);
  for (const [h,w,z] of [rows[0],rows.at(-1)]) {
    g.quad(p(w,h,z),p(-w,h,z),p(-w,h,z+.2+.36*w),p(w,h,z+.2+.36*w),STONE);
  }
  for (const s of sides) {
    const lip = rows.map(([h,w,z])=>[p(s*w,h,z),p(s*w,h,z+.2+.36*w)]);
    strip(g,lip,CLOTH);
    if (!light) {
      for (let i=1;i<rows.length;i++) pillar(lip[i-1][0],lip[i][0],.026,.026);
      const curl=t=>p(s*(.827+(.15-.013*t)*sin(t)),4.202-(.113-.01*t)*cos(t),-8.249);
      for (let i=0;i<9;i++) pillar(curl(.7*i),curl(.7*(i+1)),.031,.027);
    }
  }
  for (const [w,h,z,r] of [[.241,2.783,-7.744,.066],[.391,4.81,-8.265,.123]]) {
    g.rod(p(-w,h,z),p(w,h,z),r,r,STAFF,rim);
    if (!light) for (const s of sides) {
      g.rod(p(s*w,h,z),p(s*(w+.012),h,z),r*.63,r*.53,RECESS,rim);
    }
  }
  // COLUMBIA reads toward -X from the promenade. Each pair is a pen
  // position in a 5 by 6 grid. The last stroke crosses the A.
  const shapes=[
    '5140100105164655','100105164655514010','000656','000516465550',
    '0600235056','060040515243034354554606','2026','060220305256','0454'
  ];
  shapes.forEach((path,i)=>{
    const v=j=>p(.708-Math.min(i,7)*.18-Number(path[j])*.025,3.994-Number(path[j+1])*.045,-8.253);
    for (let j=2;j<path.length;j+=2) {
      const a=v(j-2),b=v(j);
      if (!light) pillar(a,b,.017,.017,RECESS);
      else {
        const dx=b[0]-a[0],dy=b[1]-a[1],k=.016/Math.hypot(dx,dy);
        const side=(q,s)=>[q[0]+s*k*dy,q[1]-s*k*dx,q[2]];
        g.quad(side(a,-1),side(a,1),side(b,1),side(b,-1),RECESS);
      }
    }
  });
  for (const s of sides) {
    const q=(x,y,z)=>p(s*x,y,z);
    // Miniature sea horses above the rail, their tails curled back along it.
    g.oval(q(.899,4.64,-7.659),[.447,.246,.235],STAFF,rim,3,[0,-s*.5,0]);
    pillar(q(.89,4.7,-7.72),q(.674,5.047,-7.95),.216,.141,STAFF);
    pillar(q(.675,5.046,-7.95),q(.56,4.927,-8.122),.148,.078,STAFF);
    for (const v of sides) {
      pillar(q(.686+v*.067,5.082,-7.934),q(.758+v*.092,5.247,-7.946),.048,.006);
      const knee=q(.478+.138*v,4.743,-8.253);
      pillar(q(.817,4.694,-7.839+v*.101),knee,.071,.048,STAFF);
      pillar(knee,q(.416+.121*v,4.501,-8.249),.045,.053,STAFF);
    }
    if (!light) {
      const coil=t=>q(1.232+.166*sin(t),4.652+.168*cos(t),-7.403+.116*sin(t));
      pillar(q(1,4.706,-7.63),coil(0),.127,.089);
      for (let j=0;j<8;j++) pillar(coil(.6*j),coil(.6*(j+1)),.078-.008*j,.07-.008*j,STONE);
      // Loops of cord beneath the name, tied across the fluted sternpost.
      const loop=[q(.062,2.712,-7.686),q(.492,2.853,-7.436),q(.808,2.967,-7.189),
        q(.91,2.887,-7.08),q(.93,2.768,-7.021),q(.744,2.546,-7.072),q(.379,2.336,-7.185),
        q(.062,2.245,-7.375),q(-.453,2.155,-7.092)];
      for (let i=1;i<loop.length;i++) pillar(loop[i-1],loop[i],.043,.047,HAIR);
      for (let i=0;i<3;i++) {
        const t=(i-1)*.078;
        pillar(q(.066,2.712,-7.682),q(.607,2.601+t,-7.314),.032,.042,CLOTH);
        pillar(q(.607,2.601+t,-7.314),q(.826,2.645+t,-7.085),.042,.023,CLOTH);
      }
      // Follow the rake of the sternpost down to the rudder.
      for (const a of [.19,.56,.93,1.3]) {
        pillar(q(.179*sin(a),1.279,-6.801-.179*cos(a)),
          q(.196*sin(a),2.199,-7.105-.196*cos(a)),.019,.019);
      }
    }
  }
  // The blade has a stepped ogee top in Jackson's rear and plaza views.
  // Close its thin edge so it reads as a fin from Administration.
  const blade=[[-9.07,.367],[-9.036,.489],[-8.899,.535],[-8.677,.472],
    [-8.478,.728],[-8.208,1.102],[-7.967,1.247],[-7.772,1.238],[-7.643,1.061],
    [-7.49,.899],[-7.284,.842],[-7.079,.918],[-6.948,1.204],[-6.867,1.39],[-6.609,1.318]];
  for (const s of sides) {
    strip(g,blade.map(([z,h])=>[p(s*.126,-.03,z),p(s*.126,h,z)]),STONE);
    if (!light) {
      strip(g,blade.map(([z,h])=>[p(s*.13,h-.135,z),p(s*.13,h-.157,z)]),RECESS);
      strip(g,blade.map(([z,h])=>[p(s*.135,h-.123,z),p(s*.135,h-.058,z)]),WHITE);
    }
  }
  strip(g,blade.map(([z,h])=>[p(-.126,h,z),p(.126,h,z)]),WHITE);
  const [tip,rise]=blade[0];
  g.quad(p(-.126,-.03,tip),p(.126,-.03,tip),p(.126,rise,tip),p(-.126,rise,tip),STONE);
  for (const [z,h,r] of [[-8.92,.398,.171],[-7.812,1.114,.128],[-6.911,1.3,.158]]) {
    g.rod(p(-.166,h,z),p(.166,h,z),r,r,STAFF,rim);
    if (!light) for (const s of sides) g.rod(p(s*.166,h,z),p(s*.17,h,z),r*.57,r*.51,RECESS,8);
  }
}

// Four circular wreaths along either quarter. Follow the rake of the hull
// instead of hanging the ornaments on a single straight line.
function wreaths(g,light,p,s) {
  for (const [x,h,z,a] of [[.833,4.041,-7.71,1.03],[1.394,3.951,-7.046,.44],
    [1.731,3.893,-6.326,.4],[2.033,3.835,-5.608,.4]]) {
    const n=light?8:14;
    const point=(i,r,d)=>{
      const u=r*cos(2*PI*i/n), v=r*sin(2*PI*i/n);
      return p(s*(x+u*sin(a)+d*cos(a)+.139*v),h+v,z+u*cos(a)-d*sin(a)-.21*v);
    };
    const ring=(r,d,w,b,col)=>{
      for (let i=0;i<n;i++) g.quad(point(i,r,d),point(i+1,r,d),point(i+1,w,b),point(i,w,b),col);
    };
    ring(.318,-.086,.264,.084,WHITE);
    ring(.264,.084,.193,-.045,RECESS);
    if (!light) for (let i=0;i<n;i++) {
      g.tri(point(i,.307,.013),point(i+.48,.274,.117),point(i+1,.227,.056),STAFF);
    }
  }
}

// Jackson's south elevation shows a line of hanging festoons between the
// platform brackets. The end scrolls project below the lower moulding.
function brackets(g,p,s,light) {
  const arc=[[2.08,1.44],[2.35,1.56],[2.52,1.72],[2.61,2.07],[2.84,2.26],[3.04,2.32]];
  for (let i=0;i<6;i++) {
    const z=.36-i*1.03;
    for (const d of sides) {
      strip(g,arc.map(([x,h])=>[p(x*s,h,z+d*.103),p(x*s,2.38,z+d*.103)]),d<0?STONE:CLOTH);
    }
    strip(g,arc.map(([x,h])=>[p(x*s,h,z-.103),p(x*s,h,z+.103)]),STAFF);
    if (light) continue;
    g.rod(p(2.3*s,1.612,z-.136),p(2.3*s,1.612,z+.136),.124,.124,STONE,7);
    g.rod(p(2.91*s,2.297,z-.147),p(2.91*s,2.297,z+.147),.135,.135,STAFF,7);
    if (i===5) continue;
    const swag=(t,j)=>{
      const a=2*PI*j/6, r=.133-.065*t*t;
      return p((2.557+.113*cos(PI*t/2)+r*sin(a))*s,1.459+.344*t*t+r*cos(a),z-.515+.501*t);
    };
    for (let k=-3;k<3;k++) {
      const a=k/3,b=(k+1)/3;
      for (let j=0;j<6;j++) {
        g.quad(swag(a,j),swag(b,j),swag(b,j+1),swag(a,j+1),j%2?STAFF:STONE);
      }
    }
  }
}

// Cross sections run aft to forward. The stern overhangs the keel while
// the prow sweeps back above the water. Half-beams are independent.
function barge(g,light) {
  const stations = [
    [-6.52,.13,-8.06,.21,4.55],[-6.03,1.15,-7.37,1.35,4.44],
    [-4.65,1.93,-5.37,2.19,4.28],[-3.92,2.15,-4.43,2.35,4.18],
    [-3.84,2.17,-3.94,2.42,2.46],[.73,2.17,.71,2.42,2.46],
    [1.73,2.07,1.75,2.2,1.99],[3.04,1.93,3.1,1.98,2.04],
    [4.1,1.7,4,1.7,2.12],[5.2,1.36,4.9,1.32,2.32],[6.2,1,5.7,.93,2.62],
    [7.1,.62,6.35,.58,3.02],[7.95,.32,6.85,.3,3.45],[8.75,.06,7.15,.1,3.85]
  ];
  const p = frame(0,0,0);
  const deck = [];
  for (const [keel, beam, rail, width, h] of stations) {
    deck.push([p(-width,h,rail),p(width,h,rail)]);
  }
  strip(g,deck.reverse(),CLOTH);
  for (const s of sides) {
    const sections = stations.map(([keel, beam, rail, width, h]) => [
      p(s*(beam+.1),-.08,keel+.06),p(s*(beam*.72+width*.28-.05),(h-.92)*.2,rail+(keel-rail)*.72),p(s*(beam*.35+width*.65-.14),(h-.92)*.55,rail+(keel-rail)*.42),p(s*(width-.09),h-.92,rail+(keel-rail)*.26),
      p(s*width,h-.86,rail+(keel-rail)*.26),p(s*width,h-.77,rail+(keel-rail)*.26),
      p(s*(width-.03),h-.73,rail+(keel-rail)*.23),
      p(s*width,h-.21,rail),p(s*(width+.1),h-.15,rail),p(s*(width+.1),h,rail),p(s*width,h,rail)
    ]);
    const colors = [HULL,HULL,HULL,HOLLOW,BAND,HOLLOW,HULL,HOLLOW,BAND,STAFF];
    for (let j=0;j<colors.length;j++) {
      strip(g,sections.map(row=>[row[j],row[j+1]]),colors[j]);
    }
    g.box(p(2.36*s,2.48,-2.21),[1.64,.29,6.37],STONE);
    g.box(p(2.36*s,2.68,-2.21),[1.83,.14,6.53],WHITE);
    brackets(g,p,s,light);
    wreaths(g,light,p,s);
    if (!light) {
      for (let i=6;i<13;i++) {
        const a=sections[i][6], b=sections[i+1][6];
        const m=[(a[0]+b[0])*.5+s*.13,(a[1]+b[1])*.5+.07,(a[2]+b[2])*.5];
        for (const q of [a,b]) g.rod([q[0]+s*.07,q[1]+.4,q[2]],m,.065,.112,STAFF,5,false);
      }
    }
  }
  // Close the narrow end sections.
  for (const i of [0,stations.length-1]) {
    const [k,b,r,w,h]=stations[i];
    g.quad(p(-b,0,k),p(b,0,k),p(w,h,r),p(-w,h,r),STONE);
  }
  // Curled prow and oversize carved steering sweep at the stern.
  // The stem runs up from a foot well forward, back in a hollow curve, to a scroll (plate 24).
  const stem=[[-.05,8.82],[.55,8.38],[1.2,8.02],[1.95,7.72],[2.8,7.46],[3.6,7.28],[4.02,7.3]];
  for (let i=1;i<stem.length;i++) g.rod(p(0,...stem[i-1]),p(0,...stem[i]),.2-.008*i,.2-.008*(i+1),BAND,8);
  let curl;
  for (let i=0;i<=(light?6:14);i++) { const a=i*(light?.85:.42), r=.42*(1-i/(light?8:18)), q=[4.02+r*sin(a+.4),7.55-r*cos(a+.4)]; if (curl) g.rod(p(0,...curl),p(0,...q),.17,.15,STAFF,8); curl=q; }
  g.rod(p(-.34,4.02,7.5),p(.34,4.02,7.5),.17,.17,BAND,10);
  g.rod(p(0,3.95,7.8),p(0,4.16,8.5),.15,.03,STAFF,7);
  g.rod(p(0,.17,-6.43),p(0,4.41,-7.84),.17,.23,STONE,7);
  stern(g,light,p);
}

// Sculptural figures share a few proportions. Positions use the same local
// frame as the things they hold, so wrists can meet shafts and reins.
function sculptor(g,light) {
  const n = light ? 4 : 6;
  function mass(p, dims, color = STAFF, rot) {
    g.oval(p,dims,color,n,light?3:4,rot);
  }
  function link(a,b,ra,rb,shade=STAFF) {
    g.rod(a,b,ra,rb,shade,n,false);
  }
  function joint(a,b,c,r=.144,shade=STAFF) {
    link(a,b,r*1.12,r*.84,shade);
    link(b,c,r*.88,r*.54,shade);
    if (!light) g.oval(b,[r*.87,r*.87,r*.87],shade,5,3);
  }
  function arm(a,b,c,k=1) {
    joint(a,b,c,.137*k);
    g.oval(c,[.102*k,.118*k,.144*k],STAFF,n,3);
  }
  function head([x,y,z],yaw,k=1, bun=false) {
    const p = frame(x,y-LEVEL,z,yaw,k);
    link(p(0,-.66,-.09),p(0,-.08,0),.167*k,.124*k);
    mass(p(0,-.023,0),[.21*k,.306*k,.244*k],STAFF,[0,yaw,0]);
    g.oval(p(0,.124,-.051),[.239*k,.216*k,.264*k],HAIR,n,3,[0,yaw,0]);
    if (bun) mass(p(0,.122,-.252),[.137*k,.153*k,.147*k],HAIR);
    if (!light) {
      for (const d of sides) {
        g.oval(p(.114*d,.243,.046),[.126*k,.094*k,.164*k],CLOTH,5,3,[0,yaw,0]);
      }
      link(p(0,.049,.179),p(0,-.065,.289),.042*k,.052*k);
      link(p(0,-.21,.13),p(0,-.034,.097),.094*k,.146*k);
      for (const s of sides) {
        g.tri(p(s*.038,-.002,.246),p(s*.16,.027,.174),p(s*.091,-.031,.229),RECESS);
        link(p(s*.148,.195,.105),p(s*.197,-.06,-.072),.081*k,.061*k,HAIR);
      }
    }
  }
  function torso(p,tilt=0) {
    // p(0,0,0) is the waist. A cinched tunic over the ribcage.
    link(p(0,-.38,-.09),p(0,0,0),.369,.247,CLOTH);
    link(p(0,-.02,0),p(0,.62,tilt),.247,.388,STONE);
    mass(p(0,.53,tilt),[.481,.309,.316],STAFF);
    link(p(0,-.08,-.019),p(0,.029,.006),.288,.267,WHITE);
  }
  return {mass,link,joint,arm,head,torso};
}

// Shoulder span, bone lengths and arm sections from the neutral female rig
// (lady_1812, CC0). Bend each arm to its grip once, when the stone is built.
// The mesh shares the fountain's material and needs no live skeleton.
export function rowingPose(shoulder, grip, side, outer) {
  const a = new Vector3(...shoulder), c = new Vector3(...grip);
  const scale = .767 / .317823;
  const upper = scale * .240420, fore = scale * .263301;
  const axis = c.clone().sub(a), reach = axis.length();
  if (reach <= Math.abs(upper-fore) || reach >= upper+fore) throw new RangeError('Oar beyond the rower’s reach');
  axis.normalize();
  // The outside elbow sweeps back. The far hand crosses the body higher up.
  const pole = outer ? new Vector3(.55*side,-.65,-1) : new Vector3(-.55*side,-1,.18);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const along = (upper*upper - fore*fore + reach*reach)/(2*reach);
  const b = a.clone().addScaledVector(axis,along)
    .addScaledVector(pole,Math.sqrt(upper*upper-along*along));
  return { a, b, c, scale };
}

function rowingArm(g,light,pose) {
  const {a,b,c,scale} = pose;
  const u = b.clone().sub(a).normalize(), v = c.clone().sub(b).normalize();
  const normal = u.clone().cross(v).normalize();
  const bend = u.clone().add(v).normalize();
  const n = light ? 5 : 9;
  const rings = [];
  // Sections in millimetres. The middle ring bisects the elbow, keeping the
  // inside crease closed and the outside contour continuous on the return.
  function ring(center,dir,width,depth) {
    const cross = dir.clone().cross(normal);
    const row = [];
    for (let i=0; i<n; i++) {
      const t = i*2*PI/n;
      row.push(center.clone().addScaledVector(normal,scale*.001*width*cos(t))
        .addScaledVector(cross,scale*.001*depth*sin(t)).toArray());
    }
    rings.push(row);
  }
  ring(a.clone().lerp(b,-.13),u,38,37);
  ring(a.clone().lerp(b,.10),u,52,59);
  if (!light) ring(a.clone().lerp(b,.35),u,42,44);
  ring(a.clone().lerp(b,.65),u,37,43);
  ring(b,bend,35,34);
  // The palm centre is .263 m from the elbow, with the wrist at .218 m.
  ring(b.clone().lerp(c,.20),v,36,33);
  if (!light) ring(b.clone().lerp(c,.44),v,30,30);
  ring(b.clone().lerp(c,.82),v,18,22);
  ring(b.clone().lerp(c,.96),v,31,32);
  g.loft(rings,STAFF);
  g.oval(c.toArray(),[.093,.091,.105],STAFF,n,light?3:4);
  if (!light) {
    const axis = new Vector3(-1.19*Math.sign(c.x),1,1.42).normalize();
    const thumb = c.clone().addScaledVector(axis,.081).addScaledVector(v,-.045);
    g.oval(thumb.toArray(),[.054,.053,.066],STAFF,6,3);
  }
}

// Cross sections of the same CC0 adult base, from chin to crown. Each
// row gives height and half-head radii in mm. Close the empty eye sockets
// with stone lids and cover the crown with swept hair.
const browAngles = [0,6,12,22,34,49,68,90,117,145,180].map(d=>d*PI/180);
const headSections = [
  [-101,40,39,40,32,33,33,32,39,51,66,70],
  [-94,79,78,76,68,55,42,37,41,52,63,68],
  [-85,82,82,80,74,66,56,44,44,52,62,67],
  [-76,84,84,82,78,70,63,53,47,52,61,66],
  [-68,90,89,85,81,73,67,59,51,53,61,66],
  [-61,87,86,83,82,75,69,62,54,54,62,67],
  [-56,93,91,88,82,77,71,63,57,56,63,68],
  [-50,93,91,87,82,78,73,64,60,57,65,69],
  [-41,91,87,84,82,80,75,66,70,62,70,75],
  [-34,100,95,83,81,81,77,67,70,66,74,80],
  [-27,100,94,82,80,82,78,68,70,70,80,87],
  [-16,92,87,79,78,81,78,70,70,74,87,94],
  [-9,88,83,76,77,79,78,70,72,75,89,96],
  [-1,84,78,73,75,79,78,70,72,77,92,98],
  [6,83,79,76,76,80,77,70,70,78,93,100],
  [16,84,84,83,85,84,76,69,70,78,94,102],
  [30,84,84,84,84,80,74,69,70,78,94,104],
  [48,79,79,79,78,75,71,68,68,76,91,100],
  [71,67,67,67,67,66,63,61,61,70,84,90],
  [91,49,48,48,48,47,49,48,48,55,65,72],
  [106,19,19,19,18,19,20,21,22,27,33,42],
];
function rowerHead(g,light,[x,y,z],yaw,bun) {
  const p = frame(x,y-LEVEL,z,yaw,.0026);
  const n = light ? 6 : 10;
  const angles = light ? [0,2,4,6,7,8,10] : [0,1,2,3,4,5,6,7,8,9,10];
  const rings = [];
  for (const [i,[h,...r]] of headSections.entries()) {
    if (light && ![0,1,4,9,12,15,18,20].includes(i)) continue;
    const row = [];
    for (let j=0;j<2*n;j++) {
      const k=angles[j<=n?j:2*n-j];
      const a=j<=n?browAngles[k]:-browAngles[k];
      row.push(p(r[k]*sin(a),h,r[k]*cos(a)));
    }
    rings.push(row);
  }
  g.loft(rings,STAFF);
  g.rod(p(-9,-233,-45),p(0,-58,-19),.148,.113,STAFF,light?6:10,false);
  g.oval(p(0,58,-9),[.215,.169,.251],HAIR,light?6:10,light?3:5,[0,yaw,0]);
  if (bun) g.oval(p(0,26,-105),[.108,.105,.117],HAIR,light?5:9,light?3:4);
  for (const s of sides) {
    g.oval(p(40*s,51,36),[.114,.087,.154],HAIR,light?5:8,light?3:4,[0,yaw,-.46*s]);
    if (!light) {
      g.oval(p(31*s,0,69),[.034,.012,.013],CLOTH,7,3,[0,yaw+.28*s,0]);
      g.oval(p(70*s,-15,-14),[.018,.068,.042],STAFF,7,3,[0,yaw,0]);
    }
  }
}

function rowers(g,light,f) {
  const {mass,link,torso} = f;
  for (const s of sides) {
    for (let i=0;i<4;i++) {
      const z = -4.39 + i*1.26, x = 2.49*s;
      const tilt = [.54,.35,.42,.32][i];
      const p=frame(x,2.75,z);
      const shoulder = 2.87 - tilt*.38;
      const waist = shoulder-.62;
      torso(frame(x,2.75+waist,z+.12),tilt);
      rowerHead(g,light,p(s*.1,shoulder+.471,.227+tilt),s*[.22,.68,.38,.81][i],i!==1);
      for (const d of sides) {
        const a = p(.19*d,waist-.23,.08), b = p(.25*d,.87,.48*s*d), c = p(.27*d,.135,.47*s*d-.18);
        link(a,b,.237,.156,CLOTH);
        link(b,c,.162,.087,STAFF);
        mass(p(.27*d,.094,.47*s*d-.045),[.136,.13,.297]);
      }
      // Fluted hem blown aft. Two of the figures lift it above one knee.
      const count=light?7:14;
      const folds=[[],[],[]];
      for (let j=0;j<=count;j++) {
        const a = 2*PI*j/count, r = j%2 ? .87 : 1;
        const h = .36+.25*(1+cos(a))+.34*s*sin(a)*(i%2);
        folds[0].push(p(.535*r*sin(a),h,-.24+1.022*r*cos(a)));
        folds[1].push(p(.468*r*sin(a),waist-.42,.021+.589*r*cos(a)));
        folds[2].push(p(.282*sin(a),waist,.123+.28*cos(a)));
        if (j) for (const k of [0,1]) {
          const a=folds[k],b=folds[k+1];
          g.quad(a[j-1],a[j],b[j],b[j-1],j%2 ? STONE : CLOTH);
        }
      }
      // Parameter along the oar is height above the pool.
      const oar = (h,w=0) => [s*(3.46+(4.88-h)*1.19+w*.65), LEVEL+h+w*.76, z+.36+(h-4.88)*1.42];
      rowingArm(g,light,rowingPose(p(s*.393,shoulder,.109+tilt),oar(4.88),s,true));
      rowingArm(g,light,rowingPose(p(-s*.374,shoulder,.12+tilt),oar(5.62),s,false));
      g.rod(oar(1.02),oar(6.21),.082,.051,STONE,light?4:7);
      const blade = [[-.27,.11],[.39,.39],[.868,.306],[.996,.446],
        [1.095,.386],[1.15,.158],[1.32,.083]].map(([h,w])=>[oar(h,-w),oar(h,w)]);
      strip(g,blade,STAFF);
      link(oar(-.08),oar(1.46),.051,.103);
      if (!light) {
        // Raised spiral cheeks at the broad shoulder of each blade.
        // The edges turn in the plane of the blade. The crests rise
        // perpendicular to that plane, hiding seams between segments.
        const relief=(a,b)=>{
          const flank=[];
          for (let i=0;i<=10;i++) {
            const t=.59*i;
            const h=.997+(.114-.014*t)*cos(t);
            const w=a*(.248+(.148-.018*t)*sin(t));
            const edge=v=>oar(h+.02*v*cos(t),w+.049*a*v*sin(t));
            const q=oar(h,w);
            const crest=[q[0]+s*b*.043,q[1]-b*.037,q[2]+b*.062];
            flank.push([edge(-1),crest,edge(1)]);
          }
          for (let j=1;j<flank.length;j++) {
            const v=flank[j-1],w=flank[j];
            g.quad(v[0],w[0],w[1],v[1],STONE);
            g.quad(v[1],w[1],w[2],v[2],WHITE);
          }
        };
        for (const d of sides) {
          relief(d,-1);
          relief(d,1);
          link(oar(.21,d*.27),oar(.94,d*.229),.003,.041,WHITE);
          link(oar(1.046,.128*d),oar(1.369),.094,.065,STAFF);
        }
        link(oar(1.33),oar(1.401),.112,.109,STAFF);
        link(oar(1.406),oar(1.452),.096,.091,RECESS);
        // Loops of gathered cloth framing the folds.
        link(p(.12*s,waist+.043,.18),p(.39*s,waist-.493,.14),.102,.139,CLOTH);
        link(p(.39*s,waist-.493,.14),p(.323*s,.86,-.798),.134,.066,STAFF);
        // Diagonal drapery over the outer shoulder.
        link(p(-.19*s,waist,.36),p(.32*s,shoulder+.036,tilt+.23),.071,.116,WHITE);
        g.oval(p(.303*s,shoulder+.016,tilt+.104),[.206,.137,.165],STAFF,9,4,[0,0,-.49*s]);
      }
    }
  }
}
function throne(g,light,f) {
  const {mass,link,joint,arm,head} = f;
  const p=frame(0,0,-1.91);
  // A round drum in courses, with children standing about it under hanging swags (plates 23 and 24).
  const drum=[[2.42,1.62],[2.9,1.62,STONE],[3.02,1.44,WHITE],[3.34,1.28,STAFF],[3.9,1.14,STAFF],[5.3,1.06,STAFF],[5.5,1.2,WHITE],[5.66,1.46,WHITE],[5.86,1.46,STONE],[5.98,1.2,WHITE],[6.1,1.1,STAFF],
    [7.7,1.06,STAFF],[7.84,1.2,WHITE],[8,1.5,WHITE],[8.22,1.5,STONE],[8.34,1.24,WHITE],[8.52,1.14,STAFF],[8.72,1.3,WHITE],[8.86,1.3,STONE]];
  for (let i=1;i<drum.length;i++) g.rod(p(0,drum[i-1][0],0),p(0,drum[i][0],0),drum[i-1][1],drum[i][1],drum[i][2],light?10:28,false);
  g.rod(p(0,8.8,0),p(0,8.87,0),1.28,1.28,STAFF,light?10:28);
  for (let i=0;i<8;i++) {
    const a=i*PI/4, u=frame(0,0,-1.91,a), n=light?3:8;
    // A child at each place, arms up to the swag on either side.
    mass(u(0,7.62,1.33),[.17,.19,.17]);
    mass(u(0,7.12,1.3),[.185,.31,.17]);
    for (const d of sides) {
      if (!light) joint(u(d*.13,7.3,1.33),u(d*.32,7.36,1.36),u(d*.4,7.62,1.26),.065);
      joint(u(d*.09,6.9,1.32),u(d*.12,6.5,1.38),u(d*.1,6.08,1.34),.1);
    }
    const path=t=>{ const b=a+PI/8+t*PI/8*.8; return [1.3*sin(b),LEVEL+7.15+.42*t*t,-1.91+1.3*cos(b)]; };
    for (let j=0;j<n;j++) link(path(2*j/n-1),path(2*(j+1)/n-1),.11,.11,HAIR);
  }

  // Columbia seated with both arms resting on the crescent-shaped back.
  g.box(p(0,10.01,-.04),[1.46,.194,1.18],STAFF);
  for (const s of sides) {
    for (const d of sides) link(p(s*.61,8.79,d*.47),p(s*.61,9.98,d*.47),.093,.068,STONE);
    link(p(s*.63,9.98,-.44),p(s*1.17,11.37,-.34),.094,.082,STONE);
    const knee=p(.44*s,10.21+.12*s,1.022);
    const ankle=p(.47*s,9.03,.786);
    joint(p(.31*s,10.28,.04),knee,ankle,.328,CLOTH);
    mass(p(.47*s,8.946,.956),[.178,.189,.395]);
    for (let i=0;i<(light?2:5);i++) {
      const x=s*(.19+.112*i);
      link(p(x,10.27+.111*s,1.094),p(x,9.24+.077*i+.15*s,.833),.128,.071,WHITE);
    }
    strip(g,[[p(.036,10.6,.19),p(.698*s,10.46,.19)],[p(0,10.46,1.05),p(s*.74,10.43+.12*s,1.05)],
      [p(0,9.54,.87),p(.76*s,9.79+.14*s,.84)]],STAFF);
  }
  const back=[];
  for (let i=0;i<=12;i++) {
    const a=3.68*(i/12-.5), x=1.49*sin(a), z=-.91*cos(a);
    back.push([p(x,11.02,z),p(x,11.36,z)]);
  }
  strip(g,back,WHITE);
  if (!light) {
    // Swept fabric hanging down the centre of the chair.
    for (const d of sides) {
      link(p(.13*d,11.638,-.341),p(.31*d,10.87,-.674),.154,.218,CLOTH);
      link(p(.31*d,10.87,-.674),p(.28*d,9.74,-.517),.218,.156,STONE);
      link(p(.28*d,9.74,-.517),p(.44*d,8.816,-.625),.156,.261,CLOTH);
    }
  }
  link(p(0,10.18,.07),p(0,10.77,-.061),.568,.351,CLOTH);
  link(p(0,10.75,-.061),p(0,11.54,-.158),.358,.51);
  mass(p(0,11.51,-.147),[.713,.462,.458]);
  link(p(.47,11.81,-.06),p(-.41,10.8,.19),.212,.147,WHITE);
  head(p(0,12.197,-.037),.166,1.39,true);
  arm(p(-.582,11.64,-.17),p(-1.34,11.49,.011),p(-1.365,11.34,.692),1.3);
  arm(p(.582,11.64,-.17),p(1.36,11.49,.011),p(1.895,11.793,.524),1.3);
  g.rod(p(1.04,8.81,-.42),p(1.98,12.194,.634),.048,.041,STONE,6);
  mass(p(2,12.209,.65),[.098,.168,.102]);
  for (const s of sides) link(p(2,12.19,.64),p(2+s*.223,12.44,.551),.081,.009);
  // Wind-blown scarf, following the two long loops visible in profile.
  const scarf=[[.32,11.94,-.34],[.88,11.72,-1.05],[1,11.91,-1.64],[.62,11.67,-1.92],
    [.18,10.91,-1.86],[-.41,10.45,-1.69],[-.48,9.98,-1.42],[-.27,9.66,-1.77]];
  for (const d of sides) {
    const folds=scarf.map(([x,h,z],i)=>[p(x,h,z),p(x+.288*d,h-.146+.095*cos(i),z+.18*d)]);
    strip(g,folds,d>0?CLOTH:STAFF);
  }
}

// Time leans against a curved carving which rises from the stern under his
// folded wings. His wing tips turn down to meet it, unlike Fame's at the bow.
function helm(g,p,light,s) {
  const profile=[[-1.966,-2.136],[-1.83,-1.774],[-1.53,-1.365],[-1.087,-.959],
    [-.62,-.734],[-.245,-.624],[.011,-.659]];
  const outer = profile.map(([z,h])=>[p(s*.33,h,z),p(s*.33,h-.41,z+.164)]);
  strip(g,outer,STONE);
  strip(g,profile.map(([z,h])=>[p(0,h,z),p(s*.33,h,z)]),STAFF);
  strip(g,profile.map(([z,h])=>[p(0,h-.41,z+.164),p(s*.33,h-.41,z+.164)]),CLOTH);
  if (!light) {
    strip(g,profile.map(([z,h])=>[p(s*.336,h-.04,z+.016),p(s*.336,h-.108,z+.043)]),WHITE);
    g.rod(p(s*.286,-.768,-.435),p(s*.377,-.768,-.435),.194,.189,WHITE,8);
    g.rod(p(s*.377,-.768,-.435),p(s*.406,-.768,-.435),.104,.079,CLOTH,8);
  }

  // Feather tips converge toward the back of the seat. Fan the shoulders
  // of the wings just enough to catch light from the rear.
  const feather=(x,y,z)=>p(s*x,y,z);
  const layers=[
    [.112,.407,-.389,.37,.635,-.803,.479,.277,-1.329,.373,-.816,-.906],
    [.249,.621,-.353,.4,.807,-.804,.533,.171,-1.283,.37,-.684,-.915],
    [.364,.446,-.208,.54,.642,-.497,.553,.074,-.903,.319,-.477,-.651]
  ];
  const spans=layers.map(row=>[0,3,6,9].map(k=>feather(...row.slice(k,k+3))));
  for (let i=1;i<spans.length;i++) strip(g,spans[i].map((a,k)=>[a,spans[i-1][k]]),STONE);
  g.oval(feather(.317,.38,-.715),[.18,.385,.431],STAFF,light?5:8,3);
  const n=light?3:7;
  for (let i=0;i<n;i++) {
    const t=i/(n-1), a=feather(.265+.211*t,.547+.101*cos(PI*t),-.914+.308*t);
    const b=feather(.328+.214*t,.063-.189*t,-1.23+.271*t);
    const c=feather(.31+.045*t,-.947+.41*t,-1.02+.277*t);
    g.rod(a,b,.103,.122,STAFF,5,false);
    g.rod(b,c,.122,.034,i%2?STAFF:STONE,5,false);
  }
}

function heralds(g,light,f) {
  const {arm,joint,link,mass,head,torso}=f;
  // Fame, rising off the stem, and Time braced across the stern.
  for (const fame of [true,false]) {
    const z=fame ? 5.63 : -5.39, y=fame ? 5.89 : 6.63;
    const p=frame(0,y,z);
    torso(p,fame?-.16:-.24);
    head(p(0,1.109,fame?-.11:-.214),fame?-.1:-.65,1.11,fame);
    for (const s of sides) {
      if (!fame) {
        helm(g,p,light,s);
        continue;
      }
      const wingpoint = 2.09;
      const rows = [
        [p(.16*s,.42,-.25),p(.29*s,.07,-.29)],
        [p(.53*s,.39,-.94),p(.63*s,-.136,-.63)],
        [p(.85*s,.828,-1.07),p(.99*s,-.128,-1.22)],
        [p(1.24*s,.589+wingpoint*.38,-wingpoint),p(s*1.21,.077,-wingpoint*.86)]
      ];
      strip(g,rows,STONE);
      const n=light?3:10;
      for (let i=0;i<n;i++) {
        const t=i/n;
        link(p(.67*s,.44-.41*t,-.843),p((1.45-.55*t)*s,1.27-1.46*t,-wingpoint*(1.13-.424*t)),
          .132,.016,i%2?STAFF:CLOTH);
      }
    }
    if (fame) {
      g.box(p(0,-3.09,0),[1.08,.85,1.17],STONE);
      link(p(0,-3.015,-.129),p(-.233,-2.697,-.844),.306,.216,STONE);
      mass(p(-.246,-2.911,-.976),[.312,.346,.316],CLOTH);
      mass(p(.301,-2.687,.359),[.243,.307,.363],STONE);
      joint(p(-.15,-.19,0),p(-.234,-1.42,-.27),p(-.246,-2.53,-.912),.247,CLOTH);
      joint(p(.19,-.19,0),p(.269,-.968,.605),p(.31,-2.23,.284),.241);
      mass(p(-.246,-2.61,-.801),[.164,.162,.318]);
      mass(p(.31,-2.35,.384),[.178,.18,.302]);
      for (let i=0;i<(light?3:8);i++) {
        const x=.113*i-.37;
        link(p(x,-.01,0),p(x,-2.57+1.077*i/8,-1.19+.155*i),.153,.076,i%2?STONE:WHITE);
      }
      // Trumpet against the lips, free arm gesturing over the basin.
      arm(p(-.34,.58,-.137),p(-.709,1.203,.194),p(-.071,1.385,.541));
      arm(p(.351,.58,-.107),p(.562,.058,.343),p(.549,.207,.979));
      link(p(0,1.067,.129),p(-.087,1.809,1.399),.038,.063,RECESS);
      g.rod(p(-.087,1.809,1.399),p(-.131,2.047,1.807),.055,.187,STONE,8);
    } else {
      joint(p(-.183,-.26,.016),p(-.424,-1.01,.419),p(-.371,-2.21,-.384),.222);
      joint(p(.183,-.26,.016),p(.428,-1.11,.066),p(.28,-2.04,.678),.222);
      for (const s of sides) mass(p(.306*s,-2.193,.581*s+.132),[.129,.166,.311]);
      const sweep = h=>p(-.687-h*.27,h,.21+1.37*h);
      arm(p(-.403,.597,-.227),p(-.598,.134,-.614),sweep(-.062));
      arm(p(.388,.587,-.189),p(.253,.468,.449),sweep(.469));
      g.rod(sweep(-1.287),sweep(.866),.094,.041,WHITE,6);
      link(sweep(-1.278),sweep(-.637),.213,.09,CLOTH);
      link(p(-.133,1.061,-.052),p(-.327,.611,.083),.159,.035,HAIR);
    }
  }
}
// Four pairs around the forward arc. The stereo cascade view shows fish
// tails breaking the surface, raised hooves and riders leaning hard back.
// A lock of mane or a fin: an oval run from a to b, thin across the body and broad
// in the plane the lock sweeps through.
function lock(g,a,b,across,broad,thin,color,light) {
  const A=new Vector3(...a), B=new Vector3(...b), dir=B.clone().sub(A);
  const len=dir.length();
  if (len<1e-6) return;
  dir.divideScalar(len);
  const z=new Vector3().crossVectors(across,dir).normalize();
  const x=new Vector3().crossVectors(dir,z);
  const e=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x,dir,z),'XYZ');
  // a flat lock needs no more sides than this, whatever its length
  (g.raw ?? g).oval(A.add(B).multiplyScalar(.5).toArray(),[thin,len*.56,broad],color,
    light?6:10,light?3:5,[e.x,e.y,e.z,'XYZ']);
}

// Each pair of horses and riders stood about as high as Columbia's rowers sat, on a low raft
// (plate 24): drawn full, then reduced about its own place on the water.
const TEAM = .68;
function reduced(g) {
  let c=[0,0,0];
  const S=(q)=>q.map((v,i)=>c[i]+(v-c[i])*TEAM), z=(d)=>d.map((v)=>v*TEAM);
  return { ...g, centre:(q)=>{ c=q; }, tri:(a,b,d,t)=>g.tri(S(a),S(b),S(d),t), quad:(a,b,d,e,t)=>g.quad(S(a),S(b),S(d),S(e),t),
    rod:(a,b,r,w,...rest)=>g.rod(S(a),S(b),r*TEAM,w*TEAM,...rest), oval:(a,d,...rest)=>g.oval(S(a),z(d),...rest), box:(a,d,...rest)=>g.box(S(a),z(d),...rest) };
}
function outriders(full,light) {
  const g=reduced(full), {mass,link,joint,arm,head}=sculptor(g,light);
  for (const s of sides) {
    for (const group of [0,1]) {
      const at=s*(PI/8+group*PI/4), centre=polar(14.81,LEVEL,at);
      g.centre(centre);
      full.box([centre[0]-.55*sin(at*.54),LEVEL+.03,centre[2]-.55*cos(at*.54)],[3.3,.42,4],HOLLOW,at*.54);
      for (const d of sides) {
        const a=s*(PI/8+group*PI/4+d*.078), yaw=.54*a+s*d*.133;
        const origin=polar(14.81,0,a);
        const p=frame(...origin,yaw);
        const kick=d*s*(1-group*2);
        const rise=.148*kick;
        g.oval(p(0,.714,0),[.654,.72,1.558],STAFF,light?6:9,light?3:5,[
          -Math.atan2(sin(.653),cos(.653)*cos(yaw)),Math.asin(cos(.653)*sin(yaw)),0]);
        mass(p(0,1.579,.856),[.634,.879,.601]);
        link(p(0,1.537,.832),p(0,2.465,.691),.674,.467);
        link(p(0,2.426,.696),p(0,3.364+rise,.984),.476,.343);
        mass(p(0,2.581,.727),[.447,.676,.493]);
        // Crest and flicked mane: flat, overlapping locks streaming back from the
        // neck (T-4570; round cones read as a row of spikes).
        const across=new Vector3(...p(1,0,0)).sub(new Vector3(...p(0,0,0)));
        for (let i=0;i<(light?3:7);i++) {
          const t=i/(light?3:7);
          const y=3.47+rise-1.39*t;
          const crest=p(.106*sin(i+2),y+.044-.399*t,.019-.134*t);
          lock(g,p(.09*sin(i),y,.791-.15*t),crest,across,.2,.085,i%2?STONE:CLOTH,light);
          lock(g,crest,p(.214*sin(i),y+.32-.514*t,-.281-.084*t),across,.12,.05,STONE,light);
        }
        // A bent neck and long, tapered muzzle.
        const chin = .532+.174*kick;
        const poll = p(0,3.481+rise,1.124);
        const nose = p(.235*d,3.481+rise-chin,1.96);
        mass(poll,[.368,.451,.399]);
        link(poll,nose,.356,.181);
        mass(nose,[.218,.208,.278],STONE);
        if (!light) {
          link(p(0,3.215+rise,1.134),p(.219*d,3.294+rise-chin,1.88),.206,.121,CLOTH);
          link(p(0,3.391+rise,1.368),p(.252*d,3.469+rise-chin,2.117),.076,.066,STONE);
        }
        for (const b of sides) {
          link(p(b*.165,3.739+rise,1.06),p(b*.253,4.116+rise,.933+.114*b),.106,.013);
          if (!light) {
            mass(p(b*.307+.05*d,3.552+rise-.22*chin,1.327),[.048,.054,.074],RECESS);
            g.oval(p(b*.166+.235*d,3.535+rise-chin,2.091),[.045,.047,.054],HAIR,5,3);
          }
          const h=.32*kick*b;
          const knee=p(b*.486,1.918+h,2.043-.328*h);
          const fetlock=p(b*.565,1.342+h,2.411+.53*h);
          joint(p(b*.38,1.336,.874),knee,fetlock,.192);
          if (!light) {
            link(p(.381*b,1.19,1.016),p(.492*b,1.717+h,1.629),.268,.192);
            mass(fetlock,[.132,.139,.125]);
          }
          g.rod(fetlock,p(b*.57,1.122+h,2.515+.53*h),.128,.178,CLOTH,light?4:6);
        }
        // Undulating fish tail with split caudal fin.
        const tail = [[0,.23,-.52,.501],[.304*d,.71,-1.524,.377],[.407*d,.536,-2.132,.291],
          [.187*d,-.09,-2.717,.212],[0,.144,-3.262,.094]];
        for (let i=1;i<tail.length;i++) link(p(...tail[i-1]),p(...tail[i]),tail[i-1][3],tail[i][3]);
        for (const b of sides) {
          strip(g,[
            [p(0,.042,-3.185),p(.087*b,.075,-3.172)],
            [p(0,.293,-3.642),p(.398*b,.219,-3.458)],
            [p(.234*b,.38,-3.773),p(.512*b,.647,-3.685)]
          ],STONE);
        }

        // Rider, seated astride the tail, both hands on the reins.
        const lean=kick*.203;
        link(p(0,.74,-.712),p(0,1.309,-.942),.306,.232,CLOTH);
        link(p(0,1.207,-.933),p(0,1.928,-1.239+lean),.207,.343);
        mass(p(0,1.844,-1.173+lean),[.41,.298,.285]);
        head(p(0,2.357,-1.281+lean),yaw+.47*kick,.927);
        for (const b of sides) {
          joint(p(b*.151,.967,-.783),p(.747*b,.898,-.358),p(b*.828,.126,-.852),.175);
          mass(p(.819*b,.081,-.788),[.129,.103,.228]);
          const hand=p(.363*b,1.843+.116*b,-.082+lean);
          arm(p(.318*b,1.93,-1.211+lean),p(.468*b,1.733,-.674+lean),hand,.902);
          if (!light) {
            const bit=p(.146*b+.203*d,3.399+rise-chin,1.871);
            const mid=p(.61*b,2.254,.841);
            link(hand,mid,.024,.024,RECESS);
            link(mid,bit,.024,.024,RECESS);
          }
        }
      }
    }
  }
}
// Jackson's rear views show tritons lifting children between the sprays.
// Keep the smaller figures grouped close to the water at the stern.
function wake(g, light, f) {
  const {mass,link,head,joint,arm}=f;
  for (const s of sides) {
    const p=frame(s*4.72,0,-13.21,s*1.24);
    mass(p(0,.036,0),[.86,.158,.953],CLOTH);
    link(p(0,.241,-.08),p(0,.97,.964),.297,.387);
    mass(p(0,.881,.859),[.492,.377,.384]);
    head(p(0,1.31,1.016),s*1.24,1.133,true);
    joint(p(0,.266,.01),p(0,.285,-.854),p(0,-.044,-1.847),.283);
    for (const b of sides) {
      arm(p(b*.393,.961,.964),p(b*.46,.768,1.43),p(b*.205,.976,1.801));
      g.tri(p(0,-.038,-1.607),p(.475*b,.328,-2.066),p(0,.057,-2.418),CLOTH);
    }
    for (const j of [0,1]) {
      const u = j ? frame(s*11.83,0,-9.46,-s*1.56) : frame(...p(0,-LEVEL,1.83),-s*1.912);
      const h=j?.27:1.042;
      link(u(0,h-.154,0),u(0,h+.22,.03),.167,.173);
      mass(u(0,h+.41,0),[.17,.191,.174]);
      for (const b of sides) {
        joint(u(b*.15,h+.179,0),u(b*.239,h+.35,.189),u(b*.05,h+.627,.212),.069);
        if (!j) joint(u(.1*b,h-.091,0),u(.146*b,h-.261,.065),u(.234*b,h-.47,-.034),.076);
      }
      link(u(0,h+.452,.141),u(0,h+.769,.284),.049,.105,STONE);
      if (!light) g.jet(u(0,h+.769,.284),u(0,0,2.126),1.309,.037);
    }
    for (let i=0;i<3;i++) {
      const a=PI+s*(.129+i*.523);
      const d=frame(...polar(16.802,0,a),a+PI+.185*s);
      joint(d(0,-.139,-1.216),d(0,.389,-.412),d(0,.472,.393),.295);
      mass(d(0,.412,.367),[.338,.344,.338]);
      link(d(0,.421,.557),d(0,.323,.917),.164,.091);
      g.tri(d(0,.522,-.56),d(0,.844,-.675),d(0,.604,-.066),STONE);
      for (const v of sides) {
        g.tri(d(0,.228,-.889),d(v*.46,.619,-1.34),d(0,.052,-1.287),STONE);
        if (!light) mass(d(v*.238,.51,.565),[.064,.07,.064],CLOTH);
      }
      if (!light) g.jet(d(0,.341,.917),d(0,0,4.618),1.431,.061);
    }
  }
}

// T-4570: the figures were turned from six-sided rods and six-by-four ovals, so limbs read
// as hexagonal sticks and heads as wedges from the basin rim. Every rod and oval of the barge
// and its figures gets at least the sides its girth needs to look round at that distance;
// a count already finer is kept. Light keeps its own, lower floor.
export function roundCount(r, sides, stacks, light) {
  const ring = light ? (r >= .12 ? 8 : 6) : (r >= .3 ? 20 : r >= .12 ? 16 : r >= .05 ? 12 : 8);
  const band = light ? (r >= .12 ? 4 : 3) : (r >= .3 ? 10 : r >= .12 ? 8 : 6);
  return [Math.max(sides, ring), Math.max(stacks, band)];
}
function carved(g, light) {
  return { ...g, raw: g,
    rod: (p, end, r0, r1, color, sides = 8, caps = true) =>
      g.rod(p, end, r0, r1, color, roundCount(Math.max(r0, r1), sides, 0, light)[0], caps),
    oval: (p, dims, color, sides = 10, stacks = 6, rotation) => {
      const [ring, band] = roundCount(Math.max(...dims), sides, stacks, light);
      return g.oval(p, dims, color, ring, band, rotation);
    },
  };
}

export function drawColumbia(g,light) {
  basin(g,light);
  // Everything from here is modelled staff: the fluted columns, the barge and its figures
  // (grand-basin-1893.js marks these vertices carved, so they take no masonry courses).
  g.carvedFrom = g.count();
  columns(g,light);
  const c = carved(g,light);
  barge(c,light);
  const f = sculptor(c,light);
  rowers(c,light,f);
  throne(c,light,f);
  heralds(c,light,f);
  outriders(c,light);
  wake(c,light,f);
}
