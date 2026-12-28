// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';
import { waitingRoom } from './terminal-room-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
// Atwood's Terminal Railway Station. Official Views, plate 36, looks
// obliquely across the central loggia. The wide station photograph also
// shows the five bays in each end wing. See the Court of Honor notes.
export function drawTerminal(record, datum, bottom, { light, draw, strip, vertex, slab, peak, decks, walkEdges }) {
  const [hall, north, south, center, platform] = record.parts;
  const wall = hall.wall, roof = hall.roof;
  const glazingColor = '#3d4548';
  const trim = '#fff7e6', stone = '#deceb0', shadow = '#ab9776', bronze = '#7c623d';
  const rim = '#c7b99d', recess = '#817765';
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
  function post(x,z,y,h,r,tint,scale=1,n=6,fluted=false) {
    const at = (i,w) => {
      if (fluted && i%2) w*=.964;
      return xy(x+w*Math.cos(i*2*Math.PI/n),z+w*Math.sin(i*2*Math.PI/n));
    };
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
      // The projecting archivolt casts a thin broken line of shade.
      const e = at(u,r+.25,z-.14), f = at(v,r+.25,z-.14);
      face(stone,p,q,f,e);
      face(trim,e,f,b,a);
      face(wall,a,b,[b[0],top,z],[a[0],top,z]);
      if (!light) face(shadow,at(u,r+.44,z-.01),at(v,r+.44,z-.01),
        at(v,r+.53,z-.01),at(u,r+.53,z-.01));
      face(rim,p,at(u,r,back),at(v,r,back),q);
      const start = u+(v-u)*.12, stop = v-(v-u)*.12;
      const lug = (t,d) => at(t,r-(light ? .13 : .065),d);
      for (let j=0;j<3;j++) {
        const z0 = z+(back-z)*(j+.13)/3, z1 = z+(back-z)*(j+.87)/3;
        face('#756855',lug(start+.021,z0),lug(start+.021,z1),lug(stop,z1),lug(stop,z0));
        if (!light) face(reveal,lug(start,z0),lug(start,z1),lug(start+.021,z1),lug(start+.021,z0));
      }
    }
    for (let i=-3;i<=3;i++) {
      const dx = i*r/4;
      panel(x+dx-.1,x+dx+.1,back-.08,spring,spring+Math.sqrt(r*r-dx*dx),recess);
    }
    panel(x-r*.86,x+r*.86,back-.07,spring+r*.43,spring+r*.46,recess);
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
          // The low columns below the lamp rail are divided into drums.
          for (let k=1;k<=6;k++) {
            const y=.49+k*.72;
            const at=i=>xy(p+(.257-.015*y/5.95)*Math.cos(i*2*Math.PI/7),
              1.12+(.257-.015*y/5.95)*Math.sin(i*2*Math.PI/7));
            for (let i=3;i<7;i++) strip(at(i),at(i+1),datum+y,datum+y+.047,shadow);
          }
        }
      }
    }
    block(x-r,x+r,.69,4.12,5.91,6.55,stone);
    panel(x-r,x+r,.65,6.31,6.55,trim);
    panel(x-r,x+r,.65,5.94,6.05,shadow);
    balustrade(x-r,x+r,.7,6.55,7.54,light?13:26);
    for (let j=-2;j<=2;j++) {
      const p = x+bay*j;
      panel(p-.18,p+.18,.67,6.55,7.59,trim);
      if (!light) {
        // In the enlarged plate the globes stand on the railing piers.
        profile(p,7.55,reveal,4,[[0,0,.71,.18],[.41,0,.71,.081],[2.04,0,.71,.056],
          [2.12,0,.71,.154],[2.28,0,.71,.098]]);
        profile(p,9.79,trim,6,[[0,0,.71,.101],[.126,0,.71,.228],[.318,0,.71,.222],[.448,0,.71,.055]],'top');
      }
    }
  }

  // Simplified leaf clusters on the giant columns and wing pilasters.
  function capital(x,y,z,w) {
    panel(x-w,x+w,z,y-.89,y,recess);
    panel(x-w,x+w,z-.015,y-.24,y-.14,stone);
    panel(x-w,x+w,z-.03,y-.14,y,trim);
    for (let i=-2;i<=2;i+=light?2:1) {
      const p = x+i*w*.38;
      const a=[p,y-.87,z-.02], b=[p,y-.32,z-.19];
      face(stone,a,b,[p-w*.19,y-.31,z-.02]);
      face(trim,a,[p+w*.19,y-.31,z-.02],b);
      if (!light) face(wall,[p-w*.18,y-.31,z-.02],b,[p+w*.18,y-.31,z-.02]);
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
    if (light) post(x,.64,.62,15.36,.61,trim,.86,6);
    else post(x,.75,.62,15.36,.724,trim,.86,48,true);
    block(x-.87,x+.87,.01,1.41,0,.79,stone);
    block(x-.92,x+.92,.24,1.39,15.24,16.17,trim);
    if (light) capital(x,16.13,.225,.94);
    else {
      post(x,.77,14.44,15.31,.66,stone,1.14,10);
      post(x,.77,14.38,14.54,.67,trim,1.085,12);
      block(x-1.06,x+1.06,.075,1.36,15.98,16.16,trim);
      // Twin ranks of carved leaves fan out below the paired scrolls.
      for (const row of [1,0]) {
        const y=14.46+.61*row;
        panel(x-.76,x+.76,.205,y+.21,y+.73,shadow);
        for (let i=-2.5-row*.5;i<=2.5+row*.5;i++) {
          const u=x+.28*i,a=[x+i*.179,y,.17],b=[u,y+.52,.035];
          const l=[u-.138,y+.42,.16],r=[u+.138,y+.42,.16];
          const tip=[u+.039*i,y+.81,.102],rib=[u+.028*i,y+.697,.024];
          face(stone,a,b,l);
          face(trim,a,r,b);
          face(wall,l,b,rib);
          face(stone,b,r,rib);
          face(trim,l,rib,tip);
          face(wall,rib,r,tip);
        }
      }
      for (const sign of [-1,1]) {
        disc(x+sign*.7,15.77,.029,.201,stone);
        disc(x+sign*.7,15.77,.014,.095,shadow);
        if (Math.abs(x+sign*2.52)<24) {
          const p=x+sign*2.52;
          disc(p,14.9,.52,.714,stone);
          disc(p,14.9,.49,.55,rim);
          disc(p,14.9,.237,.189,trim);
          for (let i=0;i<8;i++) {
            const v=(a,r,z)=>[p+r*Math.cos(a),14.9+r*Math.sin(a),z];
            const t=i*Math.PI/4,a=v(t,.081,.27),b=v(t,.586,.39);
            face(stone,a,v(t-.368,.42,.44),b);
            face(trim,a,b,v(t+.368,.42,.44));
          }
        }
      }
    }
  }
  // The corner view shows three deeply shadowed square bays between
  // two narrower, pedimented stacks. Return the courses onto the piers.
  function courses(l,r,z) {
    panel(l,r,z,.37,15.58,stone);
    for (let k=1;k<21;k+=light?2:1) panel(l,r,z-.023,k*.74,k*.74+.063,shadow);
  }
  function wingBay(x,w,end,open) {
    const left=x-w/2, right=x+w/2;
    if (end) {
      for (const y of [.52,7.13]) {
        glass(x-1.62,x+1.62,.93,y,y+3.76);
        const arc = (i,r) => [x+r*Math.cos(i*Math.PI/8),y+3.76+r*.91*Math.sin(i*Math.PI/8),.88];
        for (let i=0;i<8;i++) {
          face(glazingColor,[x,y+3.76,.88],arc(i,1.62),arc(i+1,1.62));
          if (!light) face(trim,arc(i,1.62),arc(i,1.8),arc(i+1,1.8),arc(i+1,1.62));
        }
        panel(x-.067,x+.067,.84,y+3.76,y+5.2,trim);
        panel(x-1.68,x+1.68,.85,y+3.72,y+3.89,trim);
        for (const sign of [-1,1]) {
          const p=x+sign*1.92;
          if (light) panel(p-.19,p+.19,.56,y-.23,y+5.24,trim);
          else block(p-.19,p+.19,.56,1.02,y-.23,y+5.24,trim);
          if (!light) panel(p-.26,p+.26,.51,y+4.92,y+5.23,stone);
        }
      }
      balustrade(x-1.69,x+1.69,.54,6.61,7.52,light?5:9);
      face(stone,[x-2.62,12.67,.22],[x+2.62,12.67,.22],[x,13.99,.22]);
      face(recess,[x-1.9,12.87,.18],[x+1.9,12.87,.18],[x,13.77,.18]);
      block(x-2.51,x+2.51,.13,1.05,12.48,12.82,trim);
      courses(left,left+1.18,.61);
      courses(right-1.18,right,.61);
    } else {
      for (const [lo,hi,door] of [[.14,5.86,true],[6.68,12.61,false]]) {
        const l=left+.85, r=right-.85;
        if(!open || !door) glass(l,r,1.29,lo,hi,door);
        strip(xy(l,.29),xy(l,1.34),datum+lo,datum+hi,recess);
        strip(xy(r,1.34),xy(r,.29),datum+lo,datum+hi,recess);
        const soffit=light?hi:hi-.017;
        face(reveal,[l,soffit,.29],[l,soffit,1.34],[r,soffit,1.34],[r,soffit,.29]);
        panel(l,r,.28,hi,hi+.28,trim);
      }
      balustrade(left+.82,right-.82,.23,6.6,7.55,light?6:10);
    }
    const width=end?1.32:2.64;
    glass(x-width,x+width,1.09,13.83,15.49);
    for (const sign of [-1,1]) {
      const p=x+sign*width*.49;
      panel(p-.067,p+.067,1,13.82,15.51,trim);
    }
  }
  for (const sign of [-1,1]) {
    const outer = 31.75, inner = 1.5*pitch+.90;
    const l = sign>0 ? outer : -half+.13, r = sign>0 ? half-.13 : -outer;
    const spacing=(r-l)/5;
    const publicBay = l+spacing*2.5;
    const left = publicBay-spacing/2+.85, right = publicBay+1.5*spacing-.85;
    if(sign<0) {
      // Plate 36 puts the bureau beneath two signs in the left wing.
      // Open only these bays, up to the existing inner wall at z=4.16.
      block(l,left,1.35,4.19,base,16.4,wall);
      block(right,r,1.35,4.19,base,16.4,wall);
      block(left,right,1.35,4.19,5.86,16.4,wall);
      waitingRoom(record,datum,base,publicBay,spacing,{light,xy,vertex,face,block,panel,post,walkEdges,decks});
    } else block(l,r,1.35,4.19,base,16.4,wall);
    for (const [y,h,z] of [[base,.32,.35],[5.86,6.68,.47],[12.61,13.86,.41],[15.49,16.4,.19]]) {
      if(sign<0 && y===base) {
        block(l,left,z,2.01,y,h,wall);
        block(right,r,z,2.01,y,h,wall);
      } else block(l,r,z,2.01,y,h,wall);
    }
    for (const a of [l,r-spacing]) block(a,a+spacing,1,2.01,.3,12.61,wall);
    for (let j=0;j<=5;j++) {
      const p = l+j*spacing;
      const a=Math.max(l,p-.83), b=Math.min(r,p+.83);
      if (!j || j===5) continue;
      block(a,b,.29,1.38,.21,15.55,trim);
      if (!light) {
        block(a,b,.16,.49,.21,.8,stone);
        panel(a+.15,b-.15,.25,.8,14.58,wall);
      }
      capital(p,15.46,.265,.83);
    }
    if (!light) {
      for (let k=0;k<5;k++) {
        const p = l+(k+.5)*(r-l)/5;
        disc(p,16.81,.08,.29,shadow);
        disc(p,16.81,.06,.18,trim);
      }
    }
    for (let j=0;j<5;j++) wingBay(l+(j+.5)*spacing,spacing,j===0 || j===4,sign<0 && (j===2 || j===3));
    panel(l,r,.38,6.01,6.51,stone);
    panel(l,r,.32,6.44,6.72,trim);
    // Lettered rail and two fascia bays in the left wing of plate 36.
    if (sign<0) {
      const p=publicBay;
      block(p-2.39,p+2.39,.136,.244,6.68,7.59,bronze);
      panel(p-2.34,p+2.34,.12,6.74,7.5,dark);
      lettering(face,'RESTAURANT',p,6.88,.092,4.38,.463,trim,'roman');
      for (const x of [p,p+spacing]) block(x-2.63,x+2.63,.197,.39,5.96,6.425,stone);
      lettering(face,'PUBLIC',p,6.026,.17,3.26,.322,reveal,'roman');
      lettering(face,'COMFORT',p+spacing,6.026,.17,3.79,.322,reveal,'roman');
    }
    // Narrow slit windows in the rusticated shoulders of the main arcade.
    const x = sign*(outer+inner)/2, w = (outer-inner)/2;
    block(x-w,x+w,.23,4.21,base,17.68,wall);
    block(x-w,x+w,.17,4.21,17.92,cap+.22,wall);
    block(x-w,x+w,.026,4.24,cap+.19,cap+.56,trim);
    for (const y of [1.61,8.06,13.45]) {
      panel(x-.39,x+.39,.16,y,y+1.24,reveal);
      // The enlarged left shoulder shows small diamond screens.
      if (!light) for (let j=-2;j<=5;j++) for (const k of [-1,1]) {
        const l=Math.max(0,-j), r=Math.min(3,6-j);
        const p=(u,v)=>[x-.39+u*.26,y+.61+k*((u+j)*.201-.603)+v,.134+k*.007];
        face(rim,p(l,-.015),p(r,-.015),p(r,.015),p(l,.015));
      }
    }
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
      const end=z===7.8 || z===33.4;
      sideLight(z,.65,end?4.51:5.96,!end);
      sideLight(z,7.28,end?10.92:12.43,false);
      side(z-1.99,z+1.99,13.6,15.46,glazingColor,-.026);
      side(z-.081,z+.081,7.27,12.43,stone,-.09);
      side(z-1.73,z+1.73,10.61,10.76,trim,-.045);
      if (!light) {
        side(z-1.91,z+1.91,6.85,7.13,trim,-.05);
        side(z-2.04,z+2.04,12.43,12.76,trim,-.05);
      }
    }
    side(1,depth,6.12,6.61,stone,-.67);
    side(1,depth,15.72,16.24,stone,-.67);
    // The rusticated corner turns onto a tall pedimented sash.
    for (const z of [7.8,33.4]) {
      const at=(u,h,d=0)=>[sign*(half-.09+d),h,z+sign*u];
      face(stone,at(-2.48,12.87),at(2.48,12.87),at(0,14.31));
      face(recess,at(-1.74,13.04,.05),at(1.74,13.04,.05),at(0,14.06,.05));
      side(z-2.52,z+2.52,12.57,12.91,trim,-.75);
      for (const y of [4.51,10.92]) {
        const arc=i=>[edge+sign*.056,y+1.5*Math.sin(i*Math.PI/8),z+sign*1.7*Math.cos(i*Math.PI/8)];
        for (let i=0;i<8;i++) face(glazingColor,[edge+sign*.056,y,z],arc(i),arc(i+1));
        side(z-1.77,z+1.77,y-.11,y+.09,trim,-.14);
      }
      if (!light) {
        side(z-2.15,z+2.15,6.67,6.94,trim,-.65);
        for (const k of [-1,1]) {
          const p=z+1.82*k;
          side(p-.12,p+.12,.26,12.58,trim,-.63);
        }
      }
    }
    side(.64,5.28,.32,16.34,stone,-.76);
    side(.47,5.4,6.11,6.58,trim,-.807);
    side(.47,5.4,12.67,12.96,trim,-.807);
    for (let j=1;j<22;j+=light?2:1) side(.64,5.28,j*.74,j*.74+.065,shadow,-.79);
    side(.62,depth,16.5,17.57,stone,-.69);
    side(.62,depth,17.08,17.49,shadow,-.78);
    for (const l of [1.17,depth-10.63]) {
      side(l,l+9.46,18,18.16,trim,-.754);
      side(l,l+9.46,19.28,cap,trim,-.754);
      const count=light?9:15;
      for(let k=0;k<count;k++) {
        const p=l+(k+.5)*9.46/count,w=2.31/count;
        side(p-w,p+w,18.17,19.26,trim,-.738);
        if (!light) side(p-w*1.55,p+w*1.55,18.44,18.82,trim,-.777);
      }
    }
    if (!light) {
      for (let j=0;j<50;j++) side(j*.82+.1,j*.82+.51,17.22,17.57,trim,-.805);
    }
    // A shallow central pediment frames the end loggia.
    const front = sign*(half-.032);
    const cross = (u,h,d=0) => [front+sign*d,h,depth/2+sign*u];
    face(stone,cross(-10.62,17.95),cross(10.62,17.95),cross(0,21.68));
    face(shadow,cross(-8.2,18.24,.022),cross(8.2,18.24,.022),cross(0,21.09,.022));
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
  block(-half+.17,half-.17,.2,depth,16.36,17.86,wall,roof);
  block(-half,half,.01,depth,17.58,17.93,trim,roof);
  panel(-half,half,.16,16.37,16.62,shadow);
  panel(-half,half,.12,17.03,17.58,shadow);
  panel(-half,half,.09,16.92,17.04,trim);
  if (!light) {
    for (let i=0;i<165;i++) {
      const x = (i+.5)*span/165-half;
      panel(x-.22,x+.22,.084,17.16,17.54,trim);
    }
  }
  if (!light) for (const x of [-pitch,0,pitch]) {
    // Long framed panels on the frieze over the entrance vaults.
    panel(x-4.96,x+4.96,.137,16.2,16.918,shadow);
    panel(x-4.88,x+4.88,.115,16.26,16.853,trim);
    panel(x-4.79,x+4.79,.094,16.32,16.795,stone);
    for (const k of [-1,1]) {
      const p=x+6.43*k;
      disc(p,16.61,.12,.294,shadow);
      disc(p,16.61,.08,.222,trim);
    }
  }
  const railPitch = span/16;
  for (let i=0;i<16;i++) {
    const x = railPitch*i-half;
    balustrade(x+.73,x+railPitch-.73,.58,17.93,cap,light?6:11);
    block(i ? x-.77 : x,x+.77,.31,1.32,17.93,cap,wall);
    if (!light) panel(i ? x-.85 : x,x+.85,.25,cap-.18,cap+.03,trim);
  }
  block(half-.77,half,.31,1.32,17.93,cap,wall);
  for (const x of [-half+.53,half-.53]) block(x-.29,x+.29,.93,depth,17.93,cap-.12,shadow);
  block(-half,half,depth-.73,depth,17.93,cap-.12,stone);
  // Plate 36 and the opposite corner view give five readable peaks.
  // Fit their front plane together. Retain the estimated rear roof line.
  const gableBack = .67*depth, gableFront = 14.8;
  for (const x of [-pitch,0,pitch]) {
    const l = x-pitch*.5, r = x+pitch*.5;
    const y = 25.6, ridge = 28.3;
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
      line(-1.16,shadow,.13);
      if (!light) {
        line(-.42,stone,.17);
        line(-.86,trim,.15);
        for(let j=0;j<13;j++){
          const p=lo+(j+.5)*(hi-lo)/13, h=yl+(j+.5)*(yh-yl)/13;
          panel(p-.085,p+.085,gableFront-.18,h-1.43,h-1.17,trim);
        }
      }
    }
    // Each segmental head in plate 36 spans three lights. The two
    // large mullions cross a finer horizontal sash just below the spring.
    const z = gableFront-.07, width = 3.8;
    const curve = u => ridge-4.05-u*u;
    const count = light?6:12;
    for (let i=0;i<count;i++) {
      const t = 2*i/count-1, u = 2*(i+1)/count-1;
      const p = [x+width*t,curve(t),z], q = [x+width*u,curve(u),z];
      face(dark,[p[0],18,z],[q[0],18,z],q,p);
      face(stone,p,q,[q[0],q[1]+.27,z],[p[0],p[1]+.27,z]);
      if (!light) face(shadow,[p[0],p[1]+.27,z],[q[0],q[1]+.27,z],
        [q[0],q[1]+.39,z],[p[0],p[1]+.39,z]);
    }
    panel(x-width,x+width,z-.02,22.54,22.65,reveal);
    for (const side of [-1,1]) {
      const p = x+side*width/3, edge = x+side*(width+.13);
      panel(p-.21,p+.21,z-.11,18,curve(1/3)+.06,stone);
      panel(edge-.13,edge+.13,z,18,curve(1)+.26,stone);
    }
    if (!light) {
      for (let i=-6;i<=6;i++) {
        const h = ridge-Math.abs(i)*1.2*(ridge-y)/(pitch*.5)+.047;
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
      post(x,z,h-.66,h-.34,.083,bronze,2.7,5);
      post(x,z,h-.34,h+.14,.224,bronze,.11,5);
    }
    lo.forEach((p,i) => strip(p,lo[(i+1)%4],datum+19.76,datum+h-.82,wall,hi[(i+1)%4],hi[i]));
    peak(square(.33),datum+h-.84,xy(x,z),datum+h-(light?0:.53),bronze);
  }
  function flag(x,z,high,striped) {
    post(x,z,17.89,high,.11,bronze,.71,5);
    roofFlag(vertex,xy(x,z),xy(x+3.26,z),datum+high-.24,striped?1.87:1.22,light,striped
      ? {colors:['#a74738',trim],bands:13,canton:'#2c4160',split:1/3}
      : {colors:['#a56d32'],tip:.14});
  }
  // The standing figures in plate 36 are in front of the flagstaffs.
  // The diagonal braces behind them are clearest on the corner view.
  function crest(x) {
    block(x-1.16,x+1.16,.28,2.11,17.89,cap+.44,wall);
    block(x-1.28,x+1.28,.17,2.23,cap+.31,cap+.65,stone);
    if (light) {
      for (const k of [-1,1]) {
        const p=x+k*.56;
        post(p,1.05,cap+.63,cap+2.13,.45,trim,.42,5);
        post(p,1.05,cap+2.13,cap+2.54,.19,stone,.64,5);
      }
      return;
    }
    const b=cap+.65, draped=Math.abs(x)<pitch;
    block(x-.69,x+.69,.09,1.19,b-.02,b+.28,rim);
    const y=b+.28;
    for (const k of [-1,1]) {
      const p=k*.23;
      const leg=[[0,p,.459,.177],[.22,p,.58,.122]];
      if (!draped) leg.push([.59,p,.61,.175],[.93,p+.072,.52,.168],[1.59,p,.67,.286]);
      profile(x,y,stone,5,leg);
      const reach=k<0 && draped;
      const fingers=reach ? [2.23,-.14,.198,.074] : [1.85,p*3.34,.208,.061];
      const palm=reach ? [2.41,-.312,.181,.124] : [2.08,p*3.13,.293,.127];
      profile(x,y,stone,5,[fingers,palm,[2.72,p*2.73,.569,.139],[3.35,p*1.84,.66,.19]],'base');
      profile(x,y,reveal,4,[[-.28,k*1.07,1.88,.041],[2.99,0,1.25,.041]]);
    }
    profile(x,y,stone,8,[[draped ? .19 : 1.39,-.04,.66,.58],[1.93,0,.66,.49],
      [2.51,.02,.67,.35],[3.18,-.04,.66,.48],[3.37,-.04,.67,.42],
      [3.57,-.09,.63,.164],[3.68,-.12,.54,.228],[4.01,-.12,.58,.278],[4.14,-.11,.59,.204],
      [4.21,-.11,.6,.043]],'both');
    const p=(u,h,z)=>[x+u,y+h,z];
    const nose=p(-.142,3.82,.225);
    face(stone,p(-.224,3.77,.351),nose,p(-.154,3.978,.302));
    face(trim,nose,p(-.058,3.784,.344),p(-.154,3.978,.302));
    // The sash crosses the body from the far shoulder to the hip.
    for (let i=0;i<3;i++) {
      const v=i*.135;
      const a=p(-.44+v,2.173-v,.32),b=p(.282+v*.45,3.407-v,.417);
      const m=p(.091+v,2.788-v,.146);
      face(stone,a,m,b);
      face(trim,a,p(.21+v,2.67-v,.31),m);
      face(wall,m,p(.21+v,2.67-v,.31),b);
    }
    // Wedges of cloth turn toward the hip.
    for (let j=-2;j<=2;j++) {
      const u=j*.191,v=draped ? .23 : 1.45;
      const l=p(u-.1,v,.39),r=p(u+.1,v,.39);
      const a=p(.32*u,2.56,.22),m=p(u,v-.04,.032+u*u*.87);
      face(rim,l,m,a);
      face(trim,m,r,a);
    }
  }
  // Circular sections with independently offset centres.
  function profile(x,y,color,n,rings,caps) {
    const p=(i,[,u,z,r])=>xy(x+u+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n));
    if (caps==='both' || caps==='top') {
      const top=rings.at(-1);
      slab(Array.from({length:n},(_,i)=>p(i,top)),datum+y+top[0],color);
    }
    if (caps==='both' || caps==='base') {
      const b=rings[0];
      for (let i=1;i<n-1;i++) for (const k of [0,i+1,i]) vertex(p(k,b),datum+y+b[0],color);
    }
    for (let j=1;j<rings.length;j++) {
      const l=rings[j-1],h=rings[j];
      for (let i=0;i<n;i++)
        strip(p(i,l),p(i+1,l),datum+y+l[0],datum+y+h[0],color,p(i+1,h),p(i,h));
    }
  }
  for (const sign of [-1,1]) {
    crest(sign*pitch*.5);
    crest(sign*pitch*1.5);
    pinnacle(sign*(half-1.32),1.89,26.02);
    pinnacle(sign*(half-1.32),depth-2.46,25.48);
    // Three obelisks turn each front corner, as in the low corner view.
    pinnacle(sign*(half-1.32),8.37,25.66);
    pinnacle(sign*57.6,2.05,25.85);
    for (const offset of [-2.04,2.04]) pinnacle(sign*(28.02+offset),1.4,24.6);
    flag(sign*54.24,2.61,wingLimit,true);
    flag(sign*38.52,2.61,26.84,false);
    flag(sign*pitch*1.5,1.29,29.1,false);
    flag(sign*pitch*.5,1.29,29.9,true);
  }
  flag(0,gableBack-1.1,center.height_m,false);
}
