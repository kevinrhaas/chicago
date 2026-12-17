// SPDX-License-Identifier: GPL-3.0-or-later
// Five state-group buildings. See state-houses-three-1893.md for plate
// numbers, print measurements and the treatment of conflicting plans.
import { pavilionShop } from './american-pavilions-1893.js';

const white='#fff7e7', shell='#f1e6cc', ivory='#eee1c2', buff='#d5be98';
const shade='#b19a78', slate='#526067', iron='#303736', brass='#ba894c';
const umber='#493129', bark='#6d4531', pine='#9f7148', oak='#c99865';
const tile='#a95035', gray='#857e72', blue='#273b6c', red='#b13935';
const sides=[-1,1], pi=Math.PI;
const row=(n,a,b)=>Array.from({length:n},(_,i)=>a+(b-a)*(i+.5)/n);
const ring=([x,z],r,n)=>row(n,0,2*pi).map(a=>[x+r*Math.cos(a),z+r*Math.sin(a)]);

function house(args,front) {
  const p=pavilionShop(...args), f=p.frame(front);
  const {light,frame,walls,parts}=p, {xy}=f;
  const rect=(l,r,a,b)=>[xy(l,a),xy(r,a),xy(r,b),xy(l,b)];
  const close=(...loops)=>args[3].walkEdges?.(parts[0],...loops.map(q=>[...q,q[0]]));
  const stars=(pos,y,w)=>p.flag(pos,y,w,[red,white],{bands:13,canton:blue,stars:true});
  function post(x,z,r,y,h,c=white) {
    const q=rect(x-r,x+r,z-r,z+r);
    walls(q,y,h,c);
    if(!light) for(const t of [y,h-.15]) {
      walls(rect(x-r*1.36,x+r*1.36,z-r*1.36,z+r*1.36),t,t+.15,shell,white);
    }
  }
  function beam(g,x,y,u,v,z,d,c) {
    const a=Math.atan2(v-y,u-x), dx=d*.5*Math.sin(a),dy=d*.5*Math.cos(a);
    g.face(c,[x+dx,y-dy,z],[u+dx,v-dy,z],[u-dx,v+dy,z],[x-dx,y+dy,z]);
  }
  function rail(g,l,r,z,y,h,c=white,cross=false) {
    const n=Math.ceil((r-l)/(cross?1.22:light?.53:.29)), d=(r-l)/n;
    for(const b of [y,y+h-.092]) {
      if(light) g.panel(l,r,z,b,b+.092,c);
      else g.ledge(l,r,z-.05,b,b+.092,c,z+.074);
    }
    for(let i=0;i<=n;i++) {
      const x=l+d*i, w=cross?.046:.058;
      if(!light&&(i===0||i===n||i%(cross?4:11)===0)) {
        g.ledge(x-.084,x+.084,z-.065,y,y+h+.069,c,z+.079);
      }
      g.panel(x-w,x+w,z+.01,y+.085,y+h-.081,c);
      if(cross&&i<n) {
        beam(g,x,y+.08,x+d,y+h-.08,z,.068,c);
        beam(g,x,y+h-.08,x+d,y+.08,z-.011,.068,c);
      } else if(!cross&&!light) {
        g.panel(x-.093,x+.093,z,y+.105,y+.24,c);
        g.panel(x-.082,x+.082,z,y+h-.22,y+h-.116,c);
      }
    }
  }
  // Gable ends stand behind the projecting rakes. The dark soffits are
  // visible from the steps. Each pitched plane has its own slate courses.
  function gable(l,r,a,b,y,h,fill,roof,trim) {
    const m=(r+l)/2, d=(r-l)/2, e=y-.55*(h-y)/d;
    for(const [z,t] of [[a,-1],[b,1]]) {
      f.face(fill,[m+t*d,y,z],[m-t*d,y,z],[m,h,z]);
      const g=frame(0,[xy(m+t*d,z),xy(m-t*d,z)]);
      for(const s of sides) {
        beam(g,0,h,s*(d+.55),e,-.69,.29,trim);
        if(!light) beam(g,0,h-.04,s*(d+.55),e-.04,-.712,.061,oak);
      }
      g.panel(-.082,.082,-.04,y,h-.12,trim);
    }
    for(const s of sides) {
      const x=m+s*(d+.55), u=s>0?a-.68:b+.68,v=s>0?b+.68:a-.68;
      f.face(roof,[x,e,u],[x,e,v],[m,h+.1,v],[m,h+.1,u]);
      f.face(umber,[x,e-.14,v],[x,e-.14,u],[m,h-.04,u],[m,h-.04,v]);
      f.face(trim,[x,e-.14,u],[x,e-.14,v],[x,e,v],[x,e,u]);
      if(!light) for(const t of row(Math.ceil(d/.56),0,1)) {
        const a1=x+(m-x)*t,y1=e+(h+.1-e)*t+.018;
        f.face(iron,[a1,y1,u],[a1,y1,v],[a1-s*.034,y1+.017,v],[a1-s*.034,y1+.017,u]);
      }
    }
  }
  // Split timbers. Give the chinks their own shadow, then cut end grain
  // across the alternating overlaps at the corners.
  function logs(g,y,h,count,ends=false) {
    const r=g.w/2, d=(h-y)/count;
    for(let j=0;j<count;j++) {
      const c=j%3===0?'#986641':j%3===1?'#996d49':'#ac7951', b=y+j*d;
      const l=-r-(ends&&j%2?d*.63:0), u=-l;
      if(light) g.panel(l,u,-.043,b,b+d*.88,c);
      else {
        const at=(x,t,z)=>[x,b+d*t,-.018-d*z];
        for(const [t,v,z,w,col] of [[0,.26,.08,.26,bark],[.26,.76,.26,.26,c],[.76,.94,.26,.08,oak]]) {
          g.face(col,at(l,t,z),at(u,t,z),at(u,v,w),at(l,v,w));
        }
        if(ends&&!(j%2)) for(const s of sides) {
          const pt=i=>at(s*r+.43*d*Math.cos(i*pi/3),.48+.43*Math.sin(i*pi/3),.63);
          for(let i=0;i<6;i++) g.face(i%2?oak:'#c8945c',at(s*r,.48,.68),pt(i),pt(i+1));
        }
      }
    }
  }
  return {...p,f,xy,rect,close,post,stars,beam,rail,gable,logs};
}

// Shepp, plate 363. Cameron gives a 24 foot balcony and 26 foot eaves.
// Bring both outside staircases to the upper doors along the east facade.
function drawColorado(...args) {
  const {f,xy,rect,close,base,walls,frame,rail,light,loft,finial,post}=house(args,0);
  const eave=7.9248, floor=4.25, front=4.82, span=3.66;
  const hall=rect(-20.34,20.34,front,17.83);
  // Give the sheltered spaces their own floors. Ground paving is cut off
  // at the traced outline and would otherwise leave grass under the arches.
  f.ledge(-20.33,20.33,.03,base,.037,'#cabc9f',front);
  walls(hall,base,eave,ivory);
  close(hall);
  const rim=rect(-20.9,20.9,4.21,18.36);
  walls(rim,eave-.15,eave,shell);
  const peak=10.48;
  for(const s of sides) {
    const x=20.9*s,u=14.2*s,a=s>0?4.21:18.36,b=s>0?18.36:4.21;
    f.face(tile,[x,eave,a],[x,eave,b],[u,peak,11.28]);
    f.face(s>0?tile:'#9d452e',[-x,eave,a],[x,eave,a],[u,peak,11.28],[-u,peak,11.28]);
    if(!light) for(const p of row(66,-14,14))
      f.face('#c36542',[p,eave+.016,a],[p+.052,eave+.016,a],[p+.052,peak+.016,11.28],[p,peak+.016,11.28]);
  }
  for(let i=0;i<4;i++) {
    const g=frame(i,hall), r=g.w/2;
    g.cornice(7.35,.31);
    if(!light) for(const x of row(Math.ceil(g.w/1.72),-r,r))
      g.ledge(x-.079,x+.079,-.43,7.1,7.78,buff);
    for(const x of row(i%2?3:11,-r,r)) {
      if(!i&&Math.abs(x)<10) continue;
      if(i) g.pane(x,1.48,.85,2.89,'flat');
      g.pane(x,1.28,4.66,6.2,'arch');
      if(!light) {
        g.ledge(x-1.01,x+1.01,-.64,4.29,4.52,shell);
        rail(g,x-.94,x+.94,-.6,4.52,.62,white);
      }
    }
  }
  const back=frame(2,hall);
  back.ledge(-19.9,19.9,-1.24,4,4.22,shell);
  rail(back,-19.85,19.85,-1.18,4.22,.85);
  // Recessed loggia. Actual opening under each archivolt.
  for(const x of [-2.44,0,2.44]) {
    f.pane(x,1.85,0,3.04,'door',front);
    f.pane(x,1.3,4.77,6.36,'flat',front);
    const pt=(t,r,z)=>[x+r*Math.cos(t),2.17+r*Math.sin(t),z];
    const n=light?6:12;
    for(let j=0;j<n;j++) {
      const a=j*pi/n,b=(j+1)*pi/n;
      const u=pt(a,1,0),v=pt(b,1,0);
      f.face(ivory,u,[u[0],3.94,0],[v[0],3.94,0],v);
      f.face(shade,u,v,pt(b,1,.35),pt(a,1,.35));
      f.face(j%2?white:shell,pt(a,1,-.12),pt(a,1.16,-.12),pt(b,1.16,-.12),pt(b,1,-.12));
    }
    f.rosette(x-.83,3.49,.24,-.16);
    f.rosette(x+.83,3.49,.24,-.16);
  }
  for(const x of [-span,-1.22,1.22,span]) {
    post(x,.12,.22,base,3.96);
    close(rect(x-.22,x+.22,-.1,.34));
    f.ledge(x-.31,x+.31,-.24,2.02,2.22,shell,.38);
  }
  f.ledge(-span,span,-.21,3.83,floor,white,front);
  rail(f,-span,span,-.076,floor,.74);
  for(const s of sides) {
    const pole=xy(1.21*s,.06);
    walls(ring(pole,.042,4),4.84,11.74,gray);
    finial(pole,11.74,.084);
    const m=5.54*s,tower=rect(m-1.88,m+1.88,0,front);
    close(tower);
    walls(tower,base,17.06,ivory);
    // The plate shows ornamental frames around round recesses, not dials.
    const lantern=rect(m-1.49,m+1.49,.43,3.41);
    walls(lantern,17.71,21.71,shell);
    for(let i=0;i<4;i++) {
      const g=frame(i,tower), h=frame(i,lantern);
      const r=g.w/2;
      for(const k of sides) {
        for(const y of [4.46,8.22+(s===k?.93:0)]) g.panel(k*.51-.087,k*.51+.087,-.035,y,y+2.01,iron);
        if(!light) for(const y of row(14,9.2,16.7))
          g.panel(k*(r-.16)-.146,k*(r-.16)+.146,-.036,y-.236,y+.236,shell);
        h.pier(k*1.17,.19,17.84,21.35);
        if(!light) finial(g.xy(k*(r-.06),.1),18.18,.157);
      }
      const point=(t,r,z)=>[r*Math.cos(t),14.06+r*Math.sin(t),z];
      const sectors=light?8:16;
      for(let j=0;j<sectors;j++) {
        const a=j*pi*2/sectors,b=(j+1)*pi*2/sectors;
        g.face(gray,[0,14.06,-.024],point(a,.74,-.039),point(b,.74,-.039));
        if(!light) {
          g.face(j%2?shell:buff,point(a,.73,-.063),point(a,.92,-.13),point(b,.92,-.13),point(b,.73,-.063));
          g.face(white,point(a,.92,-.11),point((a+b)/2,j%4?1.14:1.34,-.22),point(b,.92,-.11));
        }
      }
      g.cornice(16.74,.31);
      rail(g,-r,r,-.06,17.11,.99);
      h.panel(-.82,.82,-.049,17.84,19.78,iron);
      h.arch(0,19.78,.82,iron);
      h.cornice(21.26,.37);
    }
    loft(tower,[1,17.03],[1.14,17.27,white]);
    loft(lantern,[1.14,21.65],[1.04,21.86,white],[0,27.19,tile]);
    const top=xy(m,1.92);
    walls(ring(top,.053,4),27.1,29.8704,iron,iron);
    finial(top,27.2,.23);
    f.panel(m-.55,m+.55,1.92,29.03,29.15,brass);
    f.face(brass,[m+.53,29.35,1.92],[m+1,29.09,1.92],[m+.53,28.83,1.92]);

    // Retain the stone cheeks and put a straight run into the available
    // depth. The paired winding returns cannot be read from the print.
    const side=frame(0,[xy(s*7.42,2.51-s*1.53),xy(s*7.42,2.51+s*1.53)]);
    side.steps(3.06,floor,26);
    side.pane(0,1.72,floor,6.49,'door');
    side.arch(0,6.49,.86,iron);
    const a=-9.5;
    for(const k of sides) {
      const l=k>0?1.53:-1.74,r=l+.21;
      const joints=[[a,1.29],[-8.53,1.29],[-4.64,3.36],[-3.78,3.36],[-.95,5.08],[0,5.08]];
      side.face(shell,[l,base,a],[r,base,a],[r,1.31,a],[l,1.31,a]);
      for(let j=1;j<joints.length;j++) {
        const [u,b]=joints[j-1],[v,h]=joints[j];
        side.face(ivory,[r,base,u],[r,base,v],[r,h,v],[r,b,u]);
        side.face(ivory,[l,base,v],[l,base,u],[l,b,u],[l,h,v]);
        side.face(white,[l,b,u],[r,b,u],[r,h,v],[l,h,v]);
      }
    }
    // Keep the 2.5 m gate in front of each stair mouth open at grade.
    const terrace=frame(0,[xy(s*20.29,2.4-s*2.35),xy(s*20.29,2.4+s*2.35)]);
    rail(terrace,-2.32,2.32,0,.08,.91);
    rail(f,s>0?19.42:-20.33,s>0?20.33:-19.42,.16,.08,.91);
    args[3].walkEdges?.(args[0].parts[0],[xy(s*19.42,.16),xy(s*20.29,.16),xy(s*20.29,4.79)]);
    args[3].walkEdges?.(args[0].parts[0],[side.xy(-1.53,a),side.xy(-1.53,0),side.xy(1.53,0),side.xy(1.53,a)]);
  }
}

// Three chalets linked by covered passages. Plate 437 and Cameron p.522
// put the four lookouts at the ends of the middle hall, facing east and west.
function drawWashington(...args) {
  const {xy,close,base,pts,walls,frame,gable,logs,beam,loft,light,stars,flag,rail}=house(args,15);
  const eave=9.144, sill=2.4384;
  const plaster='#e7d9bc', spar='#58392b', ash='#afa28c';
  walls(pts,base,sill,bark);
  walls(pts,sill,eave,plaster);
  close(pts);
  for(let i=0;i<pts.length;i++) {
    const g=frame(i), r=g.w/2;
    const main=i===5||i===15, end=main||[1,9,11,19].includes(i);
    logs(g,base,sill,4);
    if(i===11) {
      // Four tall divisions under a pair of louvred vents at the
      // south end of the east front. Shepp p. 437, left of the mast.
      for(const x of [-4.56,-3.26,-2.08,2.08,3.26,4.56])
        g.panel(x-.078,x+.078,-.094,sill,9.12,spar);
      for(const y of [sill,4.29,7.21,8.62]) g.panel(-r,r,-.12,y,y+.15,bark);
      for(const s of sides) {
        beam(g,s*2.12,2.57,s*4.6,6.85,-.136,.17,spar);
        beam(g,s*2.12,8.63,s*3.23,9.78,-.127,.14,spar);
        const x=s*.56;
        g.panel(x-.52,x+.52,-.154,8.72,10.51,umber);
        for(const y of row(light?6:10,8.74,10.49)) {
          g.face(pine,[x-.52,y-.05,-.23],[x+.52,y-.05,-.23],
            [x+.52,y+.04,-.15],[x-.52,y+.04,-.15]);
        }
        g.ledge(x-.55,x+.55,-.25,10.5,10.61,bark);
      }
      for(const x of [-1.5,-.5,.5,1.5]) {
        for(const [y,h] of [[4.49,7.19],[7.38,8.61]])
          g.pane(x,.84,y,h,'flat',-.11);
      }
      for(const x of [-2,-1,0,1,2])
        g.ledge(x-.078,x+.078,-.241,4.44,8.7,spar);
      g.ledge(-2.21,2.21,-.81,4.25,4.47,umber);
      rail(g,-2.12,2.12,-.76,4.47,.78,bark,true);
      continue;
    }
    const n=main?6:end?4:Math.ceil(g.w/3.8);
    for(let j=0;j<=n;j++) {
      const x=r*(2*j/n-1);
      g.panel(x-.096,x+.096,-.104,sill,eave,spar);
      if(j===n||main) continue;
      const center=x+r/n;
      if(end&&(j===0||j===n-1)) {
        beam(g,x,j?8.36:5.03,x+2*r/n,j?5.03:8.36,-.054,.2,bark);
      } else {
        g.pane(center,Math.min(1.93,g.w/n-.36),2.77,5.58,'flat');
        if(!light||end) g.pane(center,Math.min(1.93,g.w/n-.36),5.94,8.19,'flat');
      }
    }
    for(const y of [sill,5.68,8.38]) g.panel(-r,r,-.12,y,y+.182,spar);
    if(end&&!main) {
      g.ledge(-2.72,2.72,-.84,4.33,4.53,umber);
      rail(g,-2.65,2.65,-.78,4.53,.9,bark,true);
      for(const s of sides) g.panel(2.83*s-.083,2.83*s+.083,-.085,8.38,10.01,spar);
    }
    if(!main) continue;
    for(const k of sides) {
      beam(g,0,9.16,k*4.96,11.76,-.109,.21,spar);
      g.panel(k*2.66-.089,k*2.66+.089,-.06,9.08,12.93,spar);
    }
    g.panel(-9.64,9.64,-.13,8.87,9.16,umber);
    // Shepp p. 437. Striped stone runs up the jambs and turns
    // around three recessed openings. Keep the light sills above grade.
    g.ledge(-5.7,5.7,-.24,base,5.93,ash);
    if(!light) {
      for(let j=0;j<13;j++) {
        const y=j*.445;
        g.panel(-5.7,5.7,-.251,y,y+.023,gray);
        for(let k=1;k<10;k++) {
          const x=-5.7+1.14*(k-(j%2)*.5);
          g.panel(x-.012,x+.012,-.253,y+.023,y+.445,gray);
        }
      }
    }
    for(const x of [-3.67,0,3.67]) {
      const d=x?.89:1.58, floor=x?1.27:0, spring=3.06;
      const n=light?9:15, depth=-.61;
      const pt=(i,r,z)=>[x+r*Math.cos(pi*i/n),spring+r*Math.sin(pi*i/n),z];
      // End the dark inner faces at the door or window. Expose
      // alternating wedges and a projecting stone at the crown.
      g.pane(x,d*2,floor,spring,x?'flat':'door',-.221);
      for(let j=0;j<n;j++) {
        const key=j===(n-1)/2;
        const c=key?buff:j%2?gray:shade, edge=d+(key?.51:.4), z=depth-(key?.09:0);
        g.face(iron,[x,spring,-.282],pt(j,d,-.282),pt(j+1,d,-.282));
        g.face(umber,pt(j+1,d,z),pt(j,d,z),pt(j,d,-.27),pt(j+1,d,-.27));
        g.face(c,pt(j,d,z),pt(j,edge,z),pt(j+1,edge,z),pt(j+1,d,z));
        g.face(c,pt(j,edge,z),pt(j+1,edge,z),pt(j+1,edge,-.24),pt(j,edge,-.24));
        if(key) {
          g.face(shade,pt(j,d,z),pt(j,d,-.24),pt(j,edge,-.24),pt(j,edge,z));
          g.face(shade,pt(j+1,edge,z),pt(j+1,edge,-.24),pt(j+1,d,-.24),pt(j+1,d,z));
        }
      }
      for(const sign of sides) {
        const j=x+sign*(d+.2);
        g.ledge(j-.2,j+.2,depth,floor,spring,gray,-.24);
        g.ledge(j-.242,j+.242,depth-.055,spring-.13,spring,buff,-.24);
        for(let y=spring-.445;y>=floor;y-=.89)
          g.panel(j-.2,j+.2,depth-.009,y,Math.min(y+.445,spring-.13),shade);
      }
      if(x) g.ledge(x-d-.5,x+d+.5,depth-.085,1.06,floor,buff,-.24);
    }
    g.ledge(-5.81,5.81,-.54,5.69,5.94,shell,-.26);
    for(const x of row(5,-5.34,5.34)) g.pane(x,1.68,6.04,8.32,'flat');
    // Stacked fir, light plaster and stained framing continue to the
    // open upper galleries. Four small triangular pennants turn in the wind.
    for(const sign of sides) {
      const x=sign*7.91;
      const box=(d,z=-.32)=>[g.xy(x-d,z),g.xy(x+d,z),g.xy(x+d,z+2*d),g.xy(x-d,z+2*d)];
      const foot=box(2.13), cap=box(2.57,-.76);
      const m=g.xy(x,1.81);
      walls(foot,base,4.2,bark);
      walls(foot,4.2,23.86,plaster);
      walls(cap,23.82,24.16,bark,oak);
      // From the avenue both the gallery and roof show their undersides.
      const soffit=(r,y)=>g.face(umber,[x-r,y,1.81-r],[x+r,y,1.81-r],
        [x+r,y,1.81+r],[x-r,y,1.81+r]);
      soffit(2.57,23.82);
      soffit(2.57*1.08,26.86);
      for(let j=0;j<4;j++) {
        const t=frame(j,foot);
        logs(t,base,4.2,7,true);
        // The visible lookout in Shepp and Werner has four narrow
        // panels, paired lights on its return and a paler gallery rail.
        for(const a of [-2,-1,0,1,2]) {
          if(light) t.panel(a-.096,a+.096,-.12,4.2,23.86,spar);
          else t.ledge(a-.096,a+.096,-.12,4.2,23.86,spar);
        }
        for(const y of [4.21,5.78,8.36,10.58,16.71,20.08,22.91])
          t.panel(-2.1,2.1,-.149,y,y+.23,bark);
        for(const x of [-.5,.5]) {
          for(const [y,h] of [[6.01,8.36],[10.81,16.71]]) {
            t.pane(x,.802,y,h,'flat');
            if(!light) for(const v of row(h-y>3?2:1,y,h)) {
              t.panel(x-.42,x+.42,-.117,v-.048,v+.048,spar);
            }
          }
        }
        if(j===0) {
          // Heavy fir courses stop either side of a single low sash.
          t.pane(0,1.58,1.94,3.73,'flat',-.17);
          for(const s of sides) t.ledge(.91*s-.12,.91*s+.12,-.36,1.83,3.87,spar);
          t.ledge(-1.1,1.1,-.415,1.77,1.94,oak);
          t.ledge(-1.06,1.06,-.36,3.73,3.9,bark);
        }
        const corner=foot[j];
        walls(ring(corner,.239,4),24.14,27.08,shell);
        t.panel(-2.13,2.13,-.21,26.51,26.86,bark);
        for(const s of sides) beam(t,s*2.05,25.56,s*1.23,26.54,-.12,.171,spar);
        const upper=frame(j,cap);
        rail(upper,-2.41,2.41,-.03,24.15,.86,shell,true);
        // Projecting joist ends carry the gallery floor.
        if(!light) for(const x of [-2,-1,0,1,2]) {
          t.ledge(x-.1,x+.1,-.66,23.58,23.82,bark);
        }
      }
      loft(cap,[1.08,26.86],[1.08,27.04,umber],[0,29.2608,slate]);
      flag(m,29.21,1.99,[sign===1?red:blue],{tip:0});
    }
  }
  gable(-30.71,-21.34,0,40.48,eave,11.82,plaster,slate,spar);
  gable(-10.05,9.99,0,40.48,eave,14.44,plaster,slate,spar);
  gable(18.85,32.45,.59,40.48,eave,12.69,plaster,slate,spar);
  for(const [a,b] of [[-21.36,-10],[9.95,18.88]]) {
    // The linking roof runs north to south.
    const mid=20.27;
    for(const s of sides) {
      const z=mid+s*6.57;
      const [l,r]=s===1?[b+2.58,a-2.58]:[a-2.58,b+2.58];
      frame(15).face(slate,[l,eave,z],[r,eave,z],[r,11.37,mid],[l,11.37,mid]);
    }
  }
  // Shepp p. 436 gives both 175 and 215 feet. Use the explicit fir
  // pole dimension. flag() supplies its last 1.32 widths plus .13 m
  // above the top of the cloth. Full adds a brass finial above that.
  const center=xy(-5.31,-5.35), foot=ring(center,1.17,light?6:12);
  const width=4, join=215*.3048-width*1.32-.13;
  close(foot);
  loft(foot,[1,base],[.78,1.96,gray],[.57,2.25,ash],[.09,join,pine]);
  stars(center,join,width);
}

// The last step runs through to the door. The survey contains the porch,
// but the approach and the individual nosings lie outside the outline.
function entry(args,p,r,n,h,end,c) {
  const {f,xy,rect,base,floor}=p;
  const treads=[];
  for(let i=0;i<n;i++) {
    const z=(i-n)*.347, top=h*(i+1)/n, width=r+.07*(n-i-1);
    const back=i===n-1?end:z+.347;
    f.panel(-width,width,z,i?i*h/n:base,top,c);
    for(const s of sides) {
      const x=s*width;
      const [a,b]=s>0?[z,back]:[back,z];
      f.face(c,[x,base,a],[x,base,b],[x,top,b],[x,top,a]);
    }
    floor(rect(-width,width,z,back),top,shell);
    treads.push([z,top]);
  }
  args[3].stair?.(xy,{left:-r,right:r,end,treads});
}

// Plate 365. White weatherboards, double portico, a deep piazza,
// stacked sash windows and a flat deck within the hipped roof.
function drawConnecticut(...args) {
  const p=house(args,2);
  const {f,xy,rect,base,walls,frame,rail,light,post,loft,stars}=p;
  const floor=.96, upper=4.63, eaves=8.23, width=9.68;
  const deck=rect(-10.05,10.05,0,14.78), hall=rect(-width,width,3.36,13.06);
  walls(deck,base,floor,'#75695d');
  for(const s of sides) p.floor(rect(s>0?2.94:-10.05,s>0?10.05:-2.94,0,14.78),floor,ivory);
  p.floor(rect(-2.94,2.94,3.36,14.78),floor,ivory);
  for(const x of row(7,-10,10)) post(x,14.37,.122,floor,upper-.17);
  walls(rect(-9.96,9.96,13.06,14.68),upper-.25,upper,shell,slate);
  walls(hall,floor,eaves,'#f0eadb');
  for(let i=0;i<4;i++) {
    const g=frame(i,hall), r=g.w/2;
    if(!light) {
      for(const y of row(38,floor+.05,eaves-.46)) g.panel(-r,r,-.017,y,y+.029,'#ccbea8');
      for(const x of row(Math.ceil(g.w/.42),-r,r))
        g.panel(x-.061,x+.061,-.198,eaves-.44,eaves-.26,buff);
    }
    g.cornice(eaves-.29,.29);
    for(const x of row(i%2?3:5,-r,r)) {
      if(!x&&!i) continue;
      for(const y of [1.55,5.22]) {
        g.pane(x,1.42,y,y+2.24,'flat');
        for(const s of sides) {
          const u=x+s*.974;
          g.panel(u-.19,u+.19,-.074,y,y+2.24,'#394841');
        }
      }
    }
    const out=frame(i,deck);
    out.cornice(.77,.18);
    if(i) rail(out,-out.w/2,out.w/2,.105,floor,.87);
  }
  for(const y of [floor,upper]) {
    f.pane(0,2.04,y,y+2.71,'door',3.36);
    f.ledge(-1.44,1.44,3.08,y+2.64,y+2.83,shell,3.36);
    for(const s of sides) f.pane(s*1.32,.38,y+.22,y+2.6,'flat',3.36);
  }
  entry(args,p,2.94,6,floor,3.36,gray);
  f.ledge(-10.03,10.03,.21,upper-.29,upper,white,3.36);
  rail(f,-9.93,9.93,.26,upper,.91);
  for(const s of sides) {
    rail(f,s<0?-9.92:3.38,s<0?-3.38:9.92,.13,floor,.88);
    for(const x of [5.04,7.46,9.83]) post(x*s,.38,.111,floor,upper-.26);
    for(const x of [3.36,3.94]) {
      const col=rect(x*s-.21,x*s+.21,.04,.46);
      loft(col,[1.32,floor],[1.32,1.79,shell],[1.48,1.87,white],[1,1.96,shell],
        [.86,7.44,white],[1.09,7.68,buff],[1.42,7.77,white],[1.42,7.91,shell]);
      if(!light) {
        f.panel(s*x-.11,s*x+.11,.012,2.09,7.38,'#e7dfd1');
        f.rosette(x*s,7.61,.184,-.036);
      }
    }
    // Curved side lights and their transoms.
    const bay=Array.from({length:7},(_,j)=>{
      const a=(j/6-.5)*pi;
      return xy(s*(9.64+.48*Math.cos(a)),8.45+s*2.51*Math.sin(a));
    });
    walls(bay,floor,upper,white,slate);
    for(let i=0;i<6;i++) {
      const g=frame(i,bay);
      g.pane(0,g.w-.18,1.49,4.04,'flat');
      g.panel(-g.w/2,g.w/2,-.16,3.72,3.83,shell);
    }
  }
  f.ledge(-4.33,4.33,-.18,7.82,eaves,white,3.36);
  f.pediment(0,4.46,eaves,2.14);
  // Roof over the portico, picked-out cornice and central cartouche.
  for(const s of sides) {
    const [a,b]=s>0?[7.56,.46]:[.46,7.56];
    f.face(slate,[4.46*s,eaves+.04,a],[0,10.41,a],[0,10.41,b],[4.46*s,eaves+.04,b]);
    f.face(shell,[4.46*s,eaves,a],[4.46*s,eaves,b],[4.46*s,eaves+.13,b],[4.46*s,eaves+.13,a]);
    f.rosette(.86*s,9.01,.59,-.48);
  }
  // A shield with three vines occupies the tympanum.
  for(const [r,z,c] of [[.633,-.439,white],[.55,-.48,'#514c42']]) {
    f.panel(-r,r,z,8.79,8.79+1.51*r,c);
    f.face(c,[-r,8.79,z],[0,8.79-r*.66,z],[r,8.79,z]);
  }
  for(const [x,y] of [[-.25,9.16],[.25,9.16],[0,8.73]]) {
    f.panel(x-.024,x+.024,-.51,y,y+.29,white);
    f.panel(x-.14,x+.14,-.519,y+.19,y+.25,white);
    f.rosette(x,y+.17,.126,-.531);
  }
  if(!light) for(const x of row(27,-4.12,4.12))
    f.ledge(x-.084,x+.084,-.39,7.94,8.12,buff,-.16);
  loft(hall,[1.053,eaves],[.574,10.66,slate]);
  const top=rect(-5.56,5.56,5.42,11);
  for(let i=0;i<4;i++) {
    const g=frame(i,top);
    rail(g,-g.w/2,g.w/2,0,10.66,.72);
  }
  for(const [i,x] of [[0,-6.58],[0,6.58],[2,-5.68],[2,0],[2,5.68]]) {
    const g=frame(i,hall);
    const q=[g.xy(x-.82,.5),g.xy(x+.82,.5),g.xy(x+.82,2.24),g.xy(x-.82,2.24)];
    walls(q,8.45,9.81,shell,slate);
    const dormer=frame(0,q);
    dormer.pane(0,1.07,8.64,9.67,'flat');
    dormer.pediment(0,1,9.81,.51);
  }
  stars(xy(0,8.21),10.66,3.36);
}

// Plate 371. A rubble arch below two cross-braced galleries, peeled logs
// and an oversailing gable. The rear part carries an open roof garden.
function drawIdaho(...args) {
  const p=house(args,1);
  const {f,xy,rect,close,base,walls,frame,rail,logs,gable,light,beam}=p;
  const terrace=3.97, upper=7.42, eaves=10.79, d=2.18;
  const stone=rect(-5.27,5.27,d,22.45), body=rect(-5.53,5.53,d,22.45);
  const high=rect(-5.53,5.53,d,15.43), apron=rect(-6.31,6.31,0,22.45);
  close(stone);
  p.floor(apron,.023,'#ad997b');
  walls(stone,base,terrace,'#907d66');
  walls(body,terrace,upper,bark);
  walls(apron,terrace-.22,terrace,umber,pine);
  walls(rect(-5.54,5.54,15.4,22.46),upper-.19,upper,umber,pine);
  walls(high,upper,eaves,bark);
  walls(rect(-5.64,5.64,.14,d),upper-.22,upper,bark,oak);
  for(let i=0;i<4;i++) {
    const g=frame(i,stone), w=g.w;
    if(!light) {
      for(let j=0;j<10;j++) {
        const n=Math.round(w/.8)+(j%2);
        let k=0;
        for(const x of row(n,-w/2,w/2)) {
          const r=w/(2*n)-.021, y=j*.38;
          const c=['#ad9678','#c3ae90','#aa9d8c','#9d8871','#bdab94'][(k++*3+j)%5];
          g.face(c,[x-r,y,-.028],[x+r,y+.024,-.028],[x+r-.013,y+.37,-.031],[x-r+.028,y+.36,-.031]);
        }
      }
    }
    const m=frame(i,body), top=frame(i,high);
    logs(m,terrace,upper,10,true);
    logs(top,upper,eaves,10,true);
    for(const x of row(i%2?5:3,-w/2,w/2)) {
      if(i||Math.abs(x)>1) {
        g.pane(x,1.14,.99,2.45,'flat');
        g.arch(x,2.45,.57,iron);
      }
      m.pane(x,1.34,4.64,6.2,'flat',-.152);
    }
    for(const x of row(3,-top.w/2,top.w/2))
      if(i||Math.abs(x)>1) top.pane(x,1.22,7.94,9.8,'flat',-.137);
    const a=frame(i,apron);
    rail(a,-a.w/2,a.w/2,.084,terrace,.99,oak,true);
    if(i%2) {
      for(const x of row(5,-a.w/2,a.w/2)) {
        a.ledge(x-.127,x+.127,.14,base,terrace,bark,.4);
        close([a.xy(x-.13,.14),a.xy(x+.13,.14),a.xy(x+.13,.4),a.xy(x-.13,.4)]);
      }
    }
    if(i) {
      const b=frame(i,rect(-5.46,5.46,15.42,22.4));
      rail(b,-b.w/2,b.w/2,.035,upper,.92,pine,true);
    }
  }
  // Short arch and keystone. The lettering sits on a shaped shield,
  // raised off the upper log courses under the outer bargeboards.
  f.pane(0,2.1,0,1.91,'door',d-.024);
  f.arch(0,1.91,1.05,iron,d-.112);
  for(const s of sides) {
    for(let i=0;i<5;i++) f.ledge(1.31*s-.21,1.31*s+.21,d-.27,i*.375,i*.375+.359,buff,d);
    f.ledge(5.57*s-.14,5.57*s+.14,.051,base,upper,bark,.33);
    close(rect(5.57*s-.14,5.57*s+.14,.051,.33));
    f.ledge(3.74*s-.106,3.74*s+.106,.107,terrace,upper,oak,.32);
    beam(f,5.56*s,6.26,4.5*s,7.27,.129,.173,pine);
  }
  f.ledge(-.2,.2,d-.26,2.91,3.31,ivory,d);
  rail(f,-5.57,5.57,.199,upper,.93,oak,true);
  for(const s of sides) {
    const g=frame(0,[xy(5.58*s,1.16-s*1),xy(5.58*s,1.16+s*1)]);
    rail(g,-1,1,.013,upper,.93,oak,true);
  }
  // Low planted boxes along the edge of the roof garden, leaving a
  // continuous clear deck behind the third-floor exhibition hall.
  for(const s of sides) {
    const x=4.74*s;
    walls(rect(x-.37,x+.37,16.23,21.66),upper,upper+.37,bark,umber);
    for(const z of row(5,16.23,21.66)) {
      p.loft(ring(xy(x,z),.418,light?4:7),[.64,upper+.37],[1,upper+.76,'#48643b'],[0,upper+1.08,'#68864d']);
      if(!light) for(const a of row(9,0,pi*2)) {
        const tip=[x+.52*Math.cos(a),upper+.91+.16*Math.sin(a*4),z+.52*Math.sin(a)];
        f.face('#7e9649',[x-.102,upper+.48,z],[x+.102,upper+.48,z],tip);
      }
    }
  }
  gable(-5.97,5.97,.13,15.56,eaves,13.17,'#805438',slate,umber);
  for(const x of row(11,-6,6)) {
    const y=12.91-.399*Math.abs(x);
    f.ledge(x-.118,x+.118,-.77,y-.08,y+.12,oak,-.26);
  }
  f.ledge(-1.26,1.26,1.55,8.83,11.67,pine,d);
  for(const [r,z,c] of [[1.16,1.51,umber],[1.04,1.48,ivory]]) {
    f.panel(-r,r,z,9.46,9.46+1.32*r,c);
    f.face(c,[-r,9.46,z],[0,9.46-.54*r,z],[r,9.46,z]);
  }
  f.relief('IDAHO',0,10.16,1.41,1.77,.442);
  if(!light) {
    f.relief('THE GEM OF',0,9.79,1.41,1.57,.158);
    f.relief('THE MOUNTAINS',0,9.48,1.41,1.74,.158);
  }
}

// The long front in plate 427 is folded around the plan's shallow returns.
// Leave both the east gallery and the south end entrance open at grade.
function drawTerritorial(...args) {
  const {f,xy,rect,close,pts,base,frame,walls,floor,loft,rail,light,flag,stars}=house(args,9);
  const cornice=7.13, balcony=3.77, clay='#b76743';
  const a=xy(0,0), b=xy(0,2.27);
  const body=pts.map((p,i)=>[0,7,8,9,10,11].includes(i)?p.map((u,j)=>u+b[j]-a[j]):p);
  walls(body,base,cornice,'#eadcbe',buff);
  close(body);
  floor(pts,.043,'#bfab8b');
  function agave(x,z,y,r) {
    const q=ring(xy(x,z),r,light?5:8);
    loft(q,[.62,y],[1,y+1.21*r,clay],[1.13,y+1.46*r,'#d89168'],[.93,y+1.54*r,umber]);
    const h=y+1.55*r;
    for(const t of row(light?5:13,0,7*pi)) {
      const d=1.2+Math.sin(t*2)*.62;
      const at=(u,v,a)=>[x+r*(u*Math.cos(t)+v*Math.sin(t)),h+r*a,z+r*(u*Math.sin(t)-v*Math.cos(t))];
      const tip=at(d,0,3.6-d), a=at(.38,.32,.73), b=at(.38,-.32,.73), c=at(0,0,0);
      f.face('#43674b',c,a,tip,b);
      f.face('#728450',c,b,tip,a);
    }
  }
  for(let i=0;i<pts.length;i++) {
    const g=frame(i,body), r=g.w/2;
    const porch=[7,9,11].includes(i), end=i===6||i===0;
    const n=porch?(i===9?5:2):end?3:g.w>10?5:g.w>4?1:0;
    g.cornice(.27,.18,shade);
    g.cornice(cornice-.39,.37,shell);
    if(!light) for(const x of row(Math.ceil(g.w/.49),-r,r))
      g.panel(x-.067,x+.067,-.17,cornice-.56,cornice-.39,white);
    rail(g,-r,r,.036,cornice,.89);
    for(const x of row(n,-r,r)) {
      const door=Math.abs(x)<.1&&(i===6||i===9);
      g.pane(x,door?1.73:1.04,door?0:.93,2.81,door?'door':'flat',-.093);
      g.pane(x,1,4.63,6.17,'flat');
      if(!light) g.ledge(x-.67,x+.67,-.227,6.19,6.31,shell);
    }
    if(!porch) continue;
    g.ledge(-r,r,-2.27,balcony-.38,balcony,white);
    rail(g,-r,r,-2.19,balcony,.9);
    for(const x of row(i===9?4:2,-r-.72,r+.72)) {
      g.ledge(x-.39,x+.39,-2.29,0,.92,ivory,-1.82);
      g.ledge(x-.44,x+.44,-2.32,.89,.98,white,-1.79);
      close([g.xy(x-.39,-2.29),g.xy(x+.39,-2.29),g.xy(x+.39,-1.82),g.xy(x-.39,-1.82)]);
      for(const k of sides) {
        const q=x+k*.182;
        // Lower posts follow each set-back of the balustraded gallery.
        const pier=[g.xy(q-.094,-2.16),g.xy(q+.094,-2.16),g.xy(q+.094,-1.97),g.xy(q-.094,-1.97)];
        walls(pier,.97,balcony-.29,white);
        if(!light) loft(pier,[1,3.11],[1.35,3.29,buff],[1.46,3.43,shell]);
      }
    }
    for(const s of sides) {
      const side=frame(0,[g.xy(r*s,-1.16-1.07*s),g.xy(r*s,-1.16+1.07*s)]);
      rail(side,-1.07,1.07,0,balcony,.9);
    }
  }
  // Plant groups on the roof and the tall potted silhouettes along its edge.
  for(const [x,z] of [[-9,10],[-3,15],[4,16],[10,11]]) {
    const bed=rect(x-1.04,x+1.04,z-.75,z+.75);
    walls(bed,cornice,cornice+.41,shade,umber);
    for(const s of sides) agave(x+s*.47,z,cornice+.41,.34);
  }
  for(const x of [-13,-9,-6,-2.2,2.2,6,9,13]) {
    const z=Math.abs(x)>7?7.94:2.68;
    const q=rect(x-.23,x+.23,z-.22,z+.22);
    walls(q,cornice,cornice+1.03,shell,white);
    agave(x,z,cornice+1.03,.209);
  }
  for(const x of [-13.48,-6.95,6.95,13.85]) {
    const pos=xy(x,Math.abs(x)>8?8.07:2.65);
    walls(ring(pos,.056,4),cornice,8.71,gray);
    if(x===-6.95) stars(pos,8.7,2.46);
    else flag(pos,8.7,2.36,[x>8?blue:red,white],{tip:.27});
  }
}

export const stateHousesThree = [
  ['state_connecticut',drawConnecticut],
  ['state_colorado',drawColorado],
  ['state_idaho',drawIdaho],
  ['state_washington',drawWashington],
  ['state_joint_territorial',drawTerritorial],
];
