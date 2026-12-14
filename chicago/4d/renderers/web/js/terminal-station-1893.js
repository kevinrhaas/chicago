// SPDX-License-Identifier: GPL-3.0-or-later
// Atwood's Terminal Railway Station. Official Views, plate 36, looks
// obliquely across the central loggia. The wide station photograph also
// shows the five bays in each end wing. See the Court of Honor notes.
export function drawTerminal(record, datum, bottom, { light, draw, strip, vertex, slab, peak }) {
  const [hall, north, south, center, platform] = record.parts;
  const wall = hall.wall, roof = hall.roof;
  const glazingColor = '#3d4548';
  const trim = '#fff7e6', stone = '#deceb0', shadow = '#ab9776', bronze = '#7c623d';
  const reveal = '#574b41', dark = '#28292b', sash = '#aab6ae';
  const cap = hall.height_m, wingLimit = Math.min(north.height_m, south.height_m);
  const [a,b,c,d] = hall.pts;
  const span = Math.hypot(d[0]-c[0], d[1]-c[1]);
  const depth = Math.hypot(c[0]-b[0], c[1]-b[1]);
  const half = span/2, base = bottom-datum;
  // x increases to the right as seen from Administration. z goes inward.
  // Interpolate all four surveyed corners to preserve the skew of the plan.
  function xy(x, z) {
    const u = .5+x/span, v = z/depth;
    const at = i => ((1-u)*c[i]+u*d[i])*(1-v)+((1-u)*b[i]+u*a[i])*v;
    return [at(0), at(1)];
  }
  function point([x,y,z], color) {
    vertex(xy(x,z), datum+y, color);
  }
  function face(color, p, q, r, s) {
    point(p,color); point(q,color); point(r,color);
    if (s) { point(p,color); point(r,color); point(s,color); }
  }
  function panel(l, r, z, y, h, color) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,color);
  }
  function rect(l,r,f,t) {
    return [xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
  }
  function solid(path, y, h, color, cover=color) {
    path.forEach((p,i) => strip(p,path[(i+1)%path.length],datum+y,datum+h,color));
    if (cover) slab(path,datum+h,cover);
  }
  function block(l,r,f,t,y,h,color,cover) {
    solid(rect(l,r,f,t),y,h,color,cover);
    if (y>.02) face(color,[l,y,f],[l,y,t],[r,y,t],[r,y,f]);
  }
  // The district atlas has separate sash and entrance strips.
  function glazing(left,right,y,h,door) {
    const tint = door ? '#746452' : sash;
    const u = (door?113:1)/256, v = u+109/256;
    const lo = datum+y, hi = datum+h;
    vertex(left,lo,tint,u,0); vertex(right,lo,tint,v,0); vertex(right,hi,tint,v,1);
    vertex(left,lo,tint,u,0); vertex(right,hi,tint,v,1); vertex(left,hi,tint,u,1);
  }
  function glass(l,r,f,y,h,door=false) {
    glazing(xy(l,f),xy(r,f),y,h,door);
  }
  function post(x,z,y,h,r,tint,scale=1,n=6) {
    const at = (i,w) => xy(x+w*Math.cos(i*2*Math.PI/n),z+w*Math.sin(i*2*Math.PI/n));
    for (let i=0;i<n;i++) strip(at(i,r),at(i+1,r),datum+y,datum+h,tint,at(i+1,r*scale),at(i,r*scale));
  }
  function disc(x,y,z,r,tint) {
    const at = i => [x+r*Math.cos(i*Math.PI/4),y+r*Math.sin(i*Math.PI/4),z];
    for (let i=0;i<8;i++) face(tint,[x,y,z],at(i),at(i+1));
  }
  function balustrade(l,r,z,y,h,count) {
    panel(l,r,z,y,y+.18,stone);
    panel(l,r,z,h-.21,h,trim);
    const dx = (r-l)/count;
    for (let i=0;i<count;i++) {
      const x = l+(i+.5)*dx, w = dx*.22;
      if (light) panel(x-w,x+w,z,y+.18,h-.21,wall);
      else {
        const mid = .53*y+.47*h;
        const at = (u,v) => [x+u*w,v,z];
        face(wall,at(-1,y+.18),at(1,y+.18),at(.55,mid),at(-.55,mid));
        face(trim,at(-.55,mid),at(.55,mid),at(.94,h-.21),at(-.94,h-.21));
      }
    }
  }
  // A recessed semicircular barrel. The intrados leads to a glazed fan
  // set behind the balcony, leaving a deep shadow above the five doors.
  function arch(x,r,spring,top,z,back,divisions) {
    const at = (t,radius,depth) => [x-radius*Math.cos(t),spring+radius*Math.sin(t),depth];
    for (let i=0;i<divisions;i++) {
      const u = i*Math.PI/divisions, v = (i+1)*Math.PI/divisions;
      const p = at(u,r,z), q = at(v,r,z);
      const a = at(u,r+.39,z), b = at(v,r+.39,z);
      face(trim,p,q,b,a);
      face(wall,a,b,[b[0],top,z],[a[0],top,z]);
      face(i%2 ? shadow : stone,p,at(u,r,back),at(v,r,back),q);
      if (!light) {
        const start = u+(v-u)*.12, stop = v-(v-u)*.12;
        for (let j=0;j<3;j++) {
          const z0 = z+(back-z)*(j+.13)/3, z1 = z+(back-z)*(j+.87)/3;
          face(reveal,at(start,r-.06,z0),at(start,r-.06,z1),at(stop,r-.06,z1),at(stop,r-.06,z0));
        }
      }
    }
    for (let i=-3;i<=3;i++) {
      const dx = i*r/4;
      panel(x+dx-.1,x+dx+.1,back-.08,spring,spring+Math.sqrt(r*r-dx*dx),stone);
    }
    panel(x-r*.86,x+r*.86,back-.07,spring+r*.43,spring+r*.46,shadow);
    panel(x-.5,x+.5,z-.05,spring+r-.06,top,stone);
  }
  function loggia(x) {
    const spring = 8.2, r = 6.92;
    slab(rect(x-r,x+r,.08,4.14),datum+.12,stone);
    panel(x-7.35,x+7.35,4.09,0,16.5,dark);
    arch(x,r,spring,16.4,.62,4.08,light?10:18);
    const bay = 2*r/5;
    for (let i=0;i<5;i++) {
      const p = x-r+i*bay;
      glass(p+.08,p+bay-.08,4.04,.1,5.91,true);
      glass(p+.08,p+bay-.08,4.04,6.6,spring);
      if (i>0) {
        post(p,1.12,.1,5.95,.25,trim,.94,light?4:7);
        if (!light) {
          block(p-.36,p+.36,.79,1.47,0,.49,stone);
          block(p-.39,p+.39,.75,1.5,5.55,5.96,wall);
        }
      }
    }
    block(x-r,x+r,.69,4.12,5.91,6.55,stone);
    balustrade(x-r,x+r,.7,6.55,7.54,light?13:26);
    for (let j=-2;j<=2;j++) {
      const p = x+bay*j;
      panel(p-.18,p+.18,.67,6.55,7.59,trim);
      if (!light) {
        panel(p-.05,p+.05,2.31,8.47,12.46,bronze);
        disc(p,8.45,2.29,.19,trim);
      }
    }
  }

  // Station body. The trackside shed keeps its surveyed length, footprint
  // and glazed roof. Its map interval separates it from this head house.
  draw(platform,datum,bottom);
  const edgeInset = .81;
  block(-half+edgeInset,half-edgeInset,4.16,depth-.13,base,16.4,wall,roof);
  const pitch = 16.18;
  for (const x of [-pitch,0,pitch]) loggia(x);
  for (const x of [-1.5*pitch,-.5*pitch,.5*pitch,1.5*pitch]) {
    block(x-1.17,x+1.17,.67,4.18,base,16.4,wall);
    post(x,.64,.62,15.36,.61,trim,.86,light?6:10);
    block(x-.87,x+.87,.01,1.41,0,.79,stone);
    block(x-.92,x+.92,.02,1.39,15.24,16.17,trim);
    if (!light) {
      post(x,.77,14.44,15.31,.52,stone,1.35,10);
      for (const sign of [-1,1]) {
        disc(x+sign*.49,15.34,.015,.255,shadow);
        disc(x+sign*.49,15.34,.005,.147,trim);
        if (Math.abs(x+sign*2.52)<24) {
          disc(x+sign*2.52,14.9,.52,.51,stone);
          disc(x+sign*2.52,14.9,.49,.34,shadow);
          disc(x+sign*2.52,14.9,.45,.19,trim);
        }
      }
    }
  }
  // Repeated side wings: pedimented end windows flank three square bays.
  function wingBay(x,w,end) {
    const left = x-w/2, right = x+w/2;
    if (end) {
      for (const y of [.52,7.13]) {
        glass(x-1.62,x+1.62,.93,y,y+3.76);
        const arc = i => [x+1.62*Math.cos(i*Math.PI/8),y+3.76+1.47*Math.sin(i*Math.PI/8),.92];
        for (let i=0;i<8;i++) face(reveal,[x,y+3.76,.92],arc(i),arc(i+1));
        panel(x-.067,x+.067,.85,y+3.76,y+5.2,trim);
        panel(x-1.68,x+1.68,.85,y+3.72,y+3.89,trim);
        for (const sign of [-1,1]) panel(x+sign*1.9-.17,x+sign*1.9+.17,.82,y-.23,y+4.71,trim);
      }
      face(stone,[x-2.62,12.67,.75],[x+2.62,12.67,.75],[x,13.99,.75]);
      face(reveal,[x-1.9,12.87,.7],[x+1.9,12.87,.7],[x,13.77,.7]);
      panel(x-2.51,x+2.51,.7,12.56,12.83,trim);
    } else {
      glass(left+.82,right-.82,.96,.14,5.86,true);
      glass(left+.82,right-.82,.96,6.68,12.31);
      balustrade(left+.82,right-.82,.57,6.6,7.55,light?6:10);
    }
    glass(left+1.2,right-1.2,.96,14.02,15.57);
    for (const p of [left+.46,right-.46]) {
      panel(p-.44,p+.44,.52,.41,15.5,trim);
      if (!light) {
        block(p-.45,p+.45,.45,1,14.83,15.51,stone);
        panel(p-.23,p+.23,.48,.48,14.75,wall);
      }
    }
  }
  for (const sign of [-1,1]) {
    const outer = 31.75, inner = 1.5*pitch+.90;
    const l = sign>0 ? outer : -half, r = sign>0 ? half : -outer;
    block(l,r,1,4.19,base,16.4,wall);
    block(l,r,.35,1.05,0,.35,stone);
    if (!light) {
      for (let k=0;k<5;k++) {
        const p = l+(k+.5)*(r-l)/5;
        disc(p,16.81,.08,.29,shadow);
        disc(p,16.81,.06,.18,trim);
      }
    }
    for (let j=0;j<5;j++) wingBay(l+(j+.5)*(r-l)/5,(r-l)/5,j===0 || j===4);
    panel(l,r,.61,6.01,6.51,stone);
    panel(l,r,.52,6.44,6.72,trim);
    // Narrow slit windows in the rusticated shoulders of the main arcade.
    const x = sign*(outer+inner)/2, w = (outer-inner)/2;
    block(x-w,x+w,.23,4.21,base,17.68,wall);
    block(x-w,x+w,.17,4.21,17.92,cap+.22,wall);
    block(x-w,x+w,.026,4.24,cap+.19,cap+.56,trim);
    for (const y of [1.61,8.06,13.45]) panel(x-.39,x+.39,.16,y,y+1.24,reveal);
    for (let j=1;j<22;j+=light?2:1) panel(x-w,x+w,.18,j*.73,j*.73+.056,shadow);
    for (const y of [.44,6.36,11.65,15.76]) block(x-w,x+w,.04,.39,y,y+.32,stone);
  }

  // End elevations. The paired giant columns and tall openings are visible
  // in the corner photograph. The plainer track elevation is inferred.
  for (const sign of [-1,1]) {
    const edge = sign*(half-edgeInset);
    const lo = Math.min(edge,sign*half), hi = Math.max(edge,sign*half);
    block(lo,hi,depth-4.19,depth,base,16.37,wall);
    block(lo,hi,4.2,depth-4.2,base,.38,stone);
    const side = (d0,d1,y,h,color,inset=.16) => {
      const x = edge-sign*inset;
      const p = xy(x,d0), q = xy(x,d1);
      strip(sign>0?p:q,sign>0?q:p,datum+y,datum+h,color);
    };
    function sideLight(z,y,h,door) {
      const end = d => xy(edge+sign*.035,z+sign*d);
      glazing(end(-1.7),end(1.7),y,h,door);
    }
    for (const z of [7.8,14.2,20.6,27,33.4]) {
      // Apply the framing to the lateral wall of the main solid.
      sideLight(z,.65,5.96,true);
      sideLight(z,7.28,12.43,false);
      side(z-1.99,z+1.99,13.6,15.46,glazingColor,-.026);
      side(z-.081,z+.081,7.27,12.43,stone,-.045);
      side(z-1.73,z+1.73,10.61,10.76,trim,-.045);
      if (!light) {
        side(z-1.91,z+1.91,6.85,7.13,trim,-.05);
        side(z-2.04,z+2.04,12.43,12.76,trim,-.05);
      }
    }
    side(1,depth,6.12,6.61,stone,-.67);
    side(1,depth,15.72,16.24,stone,-.67);
    // A shallow central pediment frames the end loggia.
    const front = sign*(half-.032);
    const cross = (u,h) => [front,h,depth/2+sign*u];
    face(stone,cross(-10.62,17.95),cross(10.62,17.95),cross(0,21.68));
    face(shadow,cross(-8.2,18.24),cross(8.2,18.24),cross(0,21.09));
    for (const j of [-1,1]) {
      const z = depth/2+j*9.6;
      block(lo,hi,z-.92,z+.92,.26,.76,stone);
      block(lo,hi,z-.87,z+.87,15.73,16.37,trim);
    }
    for (const z of [11,30.2]) {
      post(edge+sign*.09,z,.43,15.95,.54,trim,.87,light?5:8);
      post(edge+sign*.09,z,15.02,15.93,.49,stone,1.36,light?5:8);
    }
  }
  const bays = light?14:20;
  for (let i=0;i<bays;i++) {
    const x = half-span*(i+.5)/bays;
    glass(x+2.13,x-2.13,depth-.076,.63,5.65,true);
    glass(x+2.13,x-2.13,depth-.076,7.27,13.4);
    if (!light) panel(x+.079,x-.079,depth-.055,7.24,13.42,trim);
  }
  // Deep cornice with dentils, then the interrupted stone balustrade.
  block(-half,half,.2,depth,16.36,17.86,wall,roof);
  block(-half,half,.01,depth,17.58,17.93,trim,roof);
  panel(-half,half,.16,16.37,16.62,shadow);
  panel(-half,half,.12,17.03,17.31,stone);
  if (!light) {
    for (let i=0;i<165;i++) {
      const x = (i+.5)*span/165-half;
      panel(x-.22,x+.22,.084,17.16,17.54,trim);
    }
  }
  const railPitch = span/16;
  for (let i=0;i<16;i++) {
    const x = railPitch*i-half;
    balustrade(x+.73,x+railPitch-.73,.58,17.93,cap,light?6:11);
    block(x,x+.77,.31,1.32,17.93,cap,wall);
    block(x+railPitch-.77,x+railPitch,.31,1.32,17.93,cap,wall);
  }
  for (const x of [-half+.34,half-.34]) block(x-.34,x+.34,1,depth,17.93,cap-.12,stone);
  block(-half,half,depth-.73,depth,17.93,cap-.12,stone);
  // Three glazed gable ends under equal shallow pediments. The roof's
  // ridge depth comes from the recorded upper block, with a bay to either side.
  const gableBack = .67*depth, gableFront = .17*depth;
  for (const x of [-pitch,0,pitch]) {
    const l = x-pitch*.5, r = x+pitch*.5;
    const y = 22.04, ridge = 25.78;
    block(l,r,gableFront,gableBack,17.86,y,wall);
    face(wall,[l,y,gableFront],[r,y,gableFront],[x,ridge,gableFront]);
    face(wall,[r,y,gableBack],[l,y,gableBack],[x,ridge,gableBack]);
    face(roof,[l,y,gableFront],[x,ridge,gableFront],[x,ridge,gableBack],[l,y,gableBack]);
    face(roof,[x,ridge,gableFront],[r,y,gableFront],[r,y,gableBack],[x,ridge,gableBack]);
    for (let k=0;k<2;k++) {
      const lo = k===0?l:x, hi = k===0?x:r;
      const yl = k===0?y:ridge, yh = k===0?ridge:y;
      const line = (h,tint,d) => face(tint,
        [lo,yl+h-.29,gableFront-d],[hi,yh+h-.29,gableFront-d],
        [hi,yh+h,gableFront-d],[lo,yl+h,gableFront-d]);
      line(.01,trim,.19);
      line(-.45,shadow,.13);
    }
    // Segmental clerestory lights below each gable.
    const z = gableFront-.07;
    const curve = u => y-1.61+2.28*(1-u*u);
    const count = light?6:12;
    for (let i=0;i<count;i++) {
      const t = 2*i/count-1, u = 2*(i+1)/count-1;
      const p = [x+5.07*t,curve(t),z], q = [x+5.07*u,curve(u),z];
      face(glazingColor,[p[0],18,z],[q[0],18,z],q,p);
      face(trim,p,q,[q[0],q[1]+.26,z],[p[0],p[1]+.26,z]);
    }
    for (const i of [-2,-1,0,1,2]) panel(x+i*1.69-.11,x+i*1.69+.11,z-.06,18,curve(i/3),trim);
    if (!light) {
      for (let i=-6;i<=6;i++) {
        const h = ridge-Math.abs(i)*.56;
        const w = x+i*1.2;
        face('#a2aaa2',[w-.064,h,gableFront],[w+.064,h,gableFront],
          [w+.064,h,gableBack],[w-.064,h,gableBack]);
      }
    }
  }

  function pinnacle(x,z,h) {
    const foot = .59, top = .24;
    const square = size => rect(x-size,x+size,z-size,z+size);
    const lo = square(foot), hi = square(top);
    solid(square(.79),17.91,19.85,stone);
    if (!light) {
      solid(square(.9),19.62,19.94,trim);
      solid(square(.34),h-1.03,h-.75,shadow);
      post(x,z,h-.16,h+.14,.143,bronze,.45,6);
    }
    lo.forEach((p,i) => strip(p,lo[(i+1)%4],datum+19.76,datum+h-.82,wall,hi[(i+1)%4],hi[i]));
    peak(square(.33),datum+h-.84,xy(x,z),datum+h,bronze);
  }
  function flag(x,z,high,striped) {
    post(x,z,17.89,high,.11,bronze,.71,5);
    const bands = striped?13:1;
    const columns = light?2:3;
    const tip = (i,j) => {
      const t = i/columns;
      const drop = (striped?1.87:1.22-1.05*t)*j/bands+.24+t*.81;
      return [x+3.26*t,high-drop,z+.29*Math.sin(i*2.1)];
    };
    for (let i=0;i<columns;i++) {
      for (let j=0;j<bands;j++) {
        const tint = striped?(i===0 && j<7?'#2c4160':j%2?trim:'#a74738'):'#a56d32';
        const p = tip(i,j), q = tip(i+1,j), r = tip(i+1,j+1), s = tip(i,j+1);
        face(tint,s,r,q,p);
        face(tint,p,q,r,s);
      }
    }
  }
  // Small paired silhouettes at the flagstaff feet stand for the carved
  // groups above the arch piers. Their identities are left unresolved.
  function crest(x) {
    block(x-1.16,x+1.16,.28,2.11,17.89,cap+.44,wall);
    block(x-1.28,x+1.28,.17,2.23,cap+.31,cap+.65,stone);
    for (const k of [-1,1]) {
      const p = x+k*.56;
      post(p,1.05,cap+.63,cap+2.13,.45,trim,.42,5);
      post(p,1.05,cap+2.13,cap+2.54,.19,stone,.64,5);
      if (!light) {
        const left = [p,cap+1.99,1], right = [p+k*1.37,cap+.58,.89];
        const mid = [p+k*.51,cap+1.9,.53];
        face(trim,left,mid,right);
        face(stone,left,right,mid);
        post(p,1.05,cap+1.88,cap+2.15,.334,stone,.82,5);
      }
    }
  }
  for (const sign of [-1,1]) {
    crest(sign*pitch*.5);
    crest(sign*pitch*1.5);
    pinnacle(sign*(half-1.32),1.89,26.02);
    pinnacle(sign*(half-1.32),depth-2.46,25.48);
    pinnacle(sign*46,2.05,25.85);
    for (const offset of [-2.04,2.04]) pinnacle(sign*(28.02+offset),1.4,24.6);
    flag(sign*54.24,2.61,wingLimit,true);
    flag(sign*38.52,2.61,26.84,false);
    flag(sign*pitch*1.5,1.29,29.1,false);
    flag(sign*pitch*.5,1.29,29.9,true);
  }
  flag(0,gableBack-1.1,center.height_m,false);
}
