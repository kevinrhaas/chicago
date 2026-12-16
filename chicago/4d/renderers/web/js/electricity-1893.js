// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
// Van Brunt & Howe. Jackson's southeast view, Official Views 28 and 29
// and the Official Guide, pp. 66–68 and 72. Heights are from grade.
// Local x increases east along the south portico, z goes toward the lagoon.
export function drawElectricity(record, datum, bottom, { light, strip, vertex, slab, stair }) {
  const [hall,nave,cross,...lanterns] = record.parts;
  const [a,b,c] = hall.pts;
  const length = (p,q) => Math.hypot(q[0]-p[0],q[1]-p[1]);
  const w=length(b,c), l=length(b,a), half=w/2, eave=hall.height_m;
  const floor=bottom-datum, deck=18.9, pi=Math.PI, signs=[-1,1];
  const ivory=hall.wall, trim='#fff6df', stone='#deceb2', relief='#bfad90';
  const recess='#796750', glass='#a7b5b1', dark='#383531', bronze='#997444';
  const metal='#565959', gold='#d8b162', slate='#697679', shadow='#554338';
  // Affine frame of the registered parallelogram. Keep the original slopes
  // and use the centres of the existing tower and lantern footprints.
  const xy = ([x,z]) => [0,1].map(i=>b[i]+(c[i]-b[i])*(x/w+.5)+(a[i]-b[i])*z/l);
  function local([e,n]) {
    const u=c[0]-b[0], v=c[1]-b[1], s=a[0]-b[0], t=a[1]-b[1];
    const det=u*t-v*s;
    return [w*((t*(e-b[0])-s*(n-b[1]))/det-.5), l*(u*(n-b[1])-v*(e-b[0]))/det];
  }
  function face(color,p,q,r,s) {
    const put = ([x,y,z]) => vertex(xy([x,z]),datum+y,color);
    put(p); put(q); put(r);
    if (s) { put(p); put(r); put(s); }
  }
  function shell(path,lo,hi,color,cap=color) {
    const pts=path.map(xy);
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+lo,datum+hi,color));
    if (cap) slab(pts,datum+hi,cap);
  }
  function spindle(x,z,lo,hi,r,t,color,n=light?5:8) {
    const ring=(i,w)=>xy([x+Math.cos(i*2*pi/n)*w,z+Math.sin(i*2*pi/n)*w]);
    for(let i=0;i<n;i++) strip(ring(i,r),ring(i+1,r),datum+lo,datum+hi,color,ring(i+1,t),ring(i,t));
  }
  // A facade's positive depth is always inward. Place the wall behind
  // the colonnade so that its openings shade the portico in oblique views.
  function facade([x,z],end) {
    const size=length([x,z],end), dx=(end[0]-x)/size, dz=(end[1]-z)/size;
    const at=(u,d)=>[x+dx*u-dz*d,z+dz*u+dx*d];
    function p(u,y,d) { const [e,n]=at(u,d); return [e,y,n]; }
    function panel(u,v,d,y,h,color) {
      strip(xy(at(u,d)),xy(at(v,d)),datum+y,datum+h,color);
    }
    function block(u,v,d,f,y,h,color,cap=color,soffit=!light && y>2) {
      shell([at(u,d),at(v,d),at(v,f),at(u,f)],y,h,color,cap);
      // Close the undersides of projecting cornices above the walk.
      if (soffit) face(color,p(u,y,d),p(u,y,f),p(v,y,f),p(v,y,d));
    }
    function window(u,v,d,y,h,door=false) {
      const left=xy(at(u,d)),right=xy(at(v,d)),tint=door?'#8b7159':glass;
      const s=(door?113:1)/256, t=s+109/256;
      function put(q,a,b) { vertex(q,datum+(b?h:y),tint,a,b); }
      put(left,s,0);put(right,t,0);put(right,t,1);
      put(left,s,0);put(right,t,1);put(left,s,1);
    }
    // Segment the top lights separately from the moulding. The large
    // south arch has a genuine reveal and a recessed half-dome behind it.
    function arch(u,y,d,r,width,color,fill,n,top=0,back=0) {
      const ring=(i,s,f=d)=>p(u-s*Math.cos(i*pi/n),y+s*Math.sin(i*pi/n),f);
      for (let i=0;i<n;i++) {
        const s=ring(i,r), t=ring(i+1,r);
        if (fill) face(fill,p(u,y,d),t,s);
        if (width) face(color,s,t,ring(i+1,r+width),ring(i,r+width));
        if (top) {
          const h=r+width;
          face(ivory,ring(i,h),ring(i+1,h),p(u-h*Math.cos((i+1)*pi/n),top,d),p(u-h*Math.cos(i*pi/n),top,d));
        }
        if (back) face(i%2?relief:stone,t,s,ring(i,r,back),ring(i+1,r,back));
      }
    }
    function pediment(u,d,y,r,rise) {
      const tri=(depth,lo,span,h,tint)=>face(tint,p(u-span,lo,depth),p(u+span,lo,depth),p(u,lo+h,depth));
      tri(d,y,r,rise,trim);
      tri(d-.055,y+.27,r*.84,rise*.76,relief);
      if (!light) tri(d-.11,y+.51,r*.66,rise*.5,stone);
    }
    function column(u,d,y,h,r) {
      const [x,z]=at(u,d);
      spindle(x,z,y,h,r,r*.8,trim,light?4:6);
      if (!light) {
        spindle(x,z,y,y+.35,r*1.33,r*1.1,stone,6);
        spindle(x,z,h-.5,h,r*.84,r*1.42,bronze,6);
      }
    }
    return {size,p,at,panel,block,window,arch,pediment,column};
  }
  const south=facade([0,0],[1,0]), north=facade([0,l],[-1,l]);
  const east=facade([half,0],[half,l]), west=facade([-half,l],[-half,0]);

  function order(f,u,v,open=false) {
    if (!open) f.block(u,v,.17,1.55,floor,2.34,stone);
    f.block(u,v,.19,1.6,15.18,17.98,ivory,ivory,!light || open);
    f.block(u,v,.01,1.66,17.98,18.6,trim,trim,!light || open);
    f.block(u,v,.52,1.7,18.6,eave,stone,trim);
    if (f===south || !light) {
      f.block(u,v,.08,.72,16.08,16.47,trim);
      face(relief,f.p(u,16.08,.08),f.p(u,16.08,.21),f.p(v,16.08,.21),f.p(v,16.08,.08));
      if (light || f!==south) f.panel(u,v,.36,20.06,20.33,relief);
      if (!light) for(let x=u+.3;x<v-.16;x+=.64) f.panel(x-.14,x+.14,.06,17.31,17.78,stone);
    }
    if (!light) {
      f.panel(u,v,.15,16.43,16.93,relief);
      f.panel(u,v,.14,17.65,17.95,shadow);
      f.panel(u,v,.49,19.12,20.35,ivory);
      f.panel(u,v,.48,20.55,eave,trim);
      if (!open) f.panel(u,v,.13,2.02,2.28,trim);
    }
  }
  function pier(f,x) {
    f.block(x-.53,x+.53,.14,1.26,2.27,15.25,ivory);
    if (!light) {
      f.block(x-.7,x+.7,.05,1.25,2.25,2.88,trim);
      f.block(x-.73,x+.73,.04,1.26,14.48,15.29,stone);
      f.panel(x-.73,x+.73,.02,15.12,15.29,trim);
      for (const dx of [-.41,-.19,.19,.41]) f.panel(x+dx-.06,x+dx+.06,.015,14.61,15.13,bronze);
      for (const dx of [-.31,0,.31]) f.panel(x+dx-.036,x+dx+.036,.08,3.08,14.14,stone);
      f.panel(x-.39,x+.39,.1,2.91,14.38,trim);
      f.panel(x-.23,x+.23,.08,14.56,15.07,relief);
      if(f===south) {
        f.panel(x-.53,x+.53,.06,13.74,14.52,relief);
        f.panel(x-.58,x+.58,.03,13.64,13.81,stone);
        for(let i=-2;i<=2;i++) {
          const u=x+i*.23;
          face(trim,f.p(u,13.76,.05),f.p(u+.135,14.27,.025),f.p(u,14.56,.01),f.p(u-.135,14.27,.025));
        }
        f.panel(x-.75,x+.75,.03,16.23,17.32,ivory);
        f.panel(x-.29,x+.29,.02,16.54,16.93,relief);
        f.block(x-.44,x+.44,.17,.62,18.6,eave,ivory);
        f.panel(x-.24,x+.24,.14,19.32,20.54,relief);
        f.panel(x-.19,x+.19,.09,19.47,20.39,stone);
      }
    }
  }
  // Two swags between the uprights. Their relief and the carved
  // leaves on the pilasters are simplified from the entrance detail.
  function southBay(u,v) {
    const f=south, x=(u+v)/2;
    for(const s of signs) {
      const mid=x+s*(v-u)/4;
      const point=(k,h)=>f.p(mid+(k/6-.5)*(v-u)*.4,20.27-.4*Math.sin(k*pi/6)+h,.29);
      for(let k=0;k<6;k++) face(relief,point(k,0),point(k+1,0),point(k+1,.15),point(k,.15));
    }
    f.panel(x-.16,x+.16,.24,19.71,20.38,stone);
    f.panel(x-.12,x+.12,.19,19.98,20.29,relief);
  }
  // Plates 28 and 29. Two shafts flank each open bay on the Court.
  // Around the lagoon a single shaft divides the lower glazing instead.
  function ionic(f,x,y,h) {
    f.column(x,.81,y,h-.15,.27);
    f.panel(x-.49,x+.49,.45,h-.18,h,stone);
    if (light) return;
    for(const s of signs) {
      const u=x+s*.33, v=h-.27;
      const edge=i=>f.p(u+.15*Math.cos(i*pi/4),v+.15*Math.sin(i*pi/4),.43);
      for(let i=0;i<8;i++) face(i<4?trim:stone,edge(i),edge(i+1),f.p(u,v,.56));
    }
    f.panel(x-.31,x+.31,.52,h-.54,h-.45,trim);
  }

  // Return the two jambs and the sill, with faces toward the opening.
  function reveal(f,x,y,h,r,front,back,color) {
    const l=x-r,u=x+r;
    face(color,f.p(l,y,front),f.p(l,y,back),f.p(l,h,back),f.p(l,h,front));
    face(color,f.p(u,y,back),f.p(u,y,front),f.p(u,h,front),f.p(u,h,back));
    face(stone,f.p(l,y,front),f.p(u,y,front),f.p(u,y,back),f.p(l,y,back));
  }

  // The narrow projecting sash in each three-part light is hinged
  // separately. Diamond leading shows most clearly against the dark panes.
  function fanlight(f,x,r,tilt) {
    const glassBack=.96, j=r*.34, n=light?6:10;
    const pane='#4d514f';
    f.panel(x-r,x+r,glassBack,9.52,11.4,pane);
    f.arch(x,11.4,glassBack,r,0,null,pane,n);
    f.arch(x,11.4,.33,r,.21,trim,null,n,0,glassBack);
    reveal(f,x,9.52,11.4,r,.33,glassBack,stone);
    for(const s of signs) {
      const t=x+s*j;
      f.panel(t-.068,t+.068,.83,9.52,11.4+r*.94,relief);
    }
    f.panel(x-r,x+r,.81,11.28,11.47,glass);
    const h=9.59+tilt;
    const leaf=(u,v,d=0)=>f.p(x+j*u,h+(11.28-h)*v,.29+.5*v-d);
    face(tilt>.75?glass:slate,leaf(-1,0),leaf(1,0),leaf(1,1),leaf(-1,1));
    f.panel(x-j,x+j,.25,h-.1,h,stone);
    if(light) return;
    // Clip the diamond leading to each of the three separate panes.
    function lattice(pane,tint) {
      for(const s of signs) for(let i=-2;i<=2;i++) {
        const a=Math.max(-1,i*.5-.5), b=Math.min(1,i*.5+.5);
        const point=(u,d)=>pane(u,.5+s*(u-i*.5)*.94+d,.035);
        face(tint,point(a,-.018),point(b,-.018),point(b,.018),point(a,.018));
      }
    }
    lattice(leaf,metal);
    for(const s of signs) {
      const a=s*.98-.028, b=s*.98+.028;
      face(stone,leaf(a,0,.02),leaf(b,0,.02),leaf(b,1,.02),leaf(a,1,.02));
      const mid=x+s*(r+j)/2;
      lattice((u,v)=>f.p(mid+(r-j)*u/2,9.52+1.76*v,.92),slate);
    }
  }

  function arcades(f,u,v,count,lagoon=false) {
    const open=f===south;
    const stride=(v-u)/count;
    order(f,u,v,open);
    f.panel(u,v,1.46,floor,15.23,open?dark:shadow);
    for(let k=0;k<count;k++) {
      const left=u+k*stride, right=left+stride, x=(left+right)/2, r=stride/2-.66;
      if (k) pier(f,left);
      if(open && !light) southBay(left,right);
      f.panel(left,right,open||lagoon?1.05:.65,9.05,15.21,ivory);
      f.panel(left,right,.33,9,9.43,stone);
      if(open || lagoon) {
        const tilt=lagoon ? .15+.31*k : Math.abs(x)>38 ? 1.15 : Math.abs(x)>26 ? .6 : .12;
        fanlight(f,x,r,tilt);
      } else {
        f.panel(x-r,x+r,.6,9.52,11.41,'#4d514f');
        f.arch(x,11.4,.59,r,.21,trim,'#4d514f',light?5:10);
        f.panel(x-.095,x+.095,.53,9.52,11.4+r,glass);
        f.panel(x-r,x+r,.51,11.28,11.47,glass);
      }
      const j=r-.57;
      if (open) {
        // The close view shows open passages between separate plinths.
        for (const s of signs) {
          const a=x+s*(stride/2-.84);
          f.block(a-.84,a+.84,.17,1.55,floor,2.12,stone);
          f.block(a-.84,a+.84,.04,1.52,2.12,2.41,trim);
        }
        f.panel(x-r,x+r,.82,8.23,9.04,stone);
        f.panel(x-r,x+r,.59,8.2,8.41,trim);
        f.panel(x-r,x+r,.79,8.54,8.74,relief);
        for(const s of signs) ionic(f,x+s*j,2.41,8.23);
      } else if(lagoon) {
        f.window(x-r,x+r,1.41,2.32,8.57);
        f.panel(x-r,x+r,1.28,7.04,7.2,metal);
        f.panel(x-r,x+r,.62,8.56,9.05,stone);
        ionic(f,x,2.34,8.56);
      } else f.window(x-j,x+j,1.41,2.32,9.02);
      if (!light) {
        f.panel(x-r-.17,x+r+.17,.29,9.36,9.61,trim);
        f.panel(x-r-.05,x+r+.05,.28,9.15,9.29,relief);
        if (open || lagoon) {
          f.arch(x,11.4,.31,r+.22,.13,stone,null,12);
          f.arch(x,11.4,.25,r+.39,.1,trim,null,12);
        }
        for (const s of signs) {
          const base=x+s*r*.64;
          f.panel(base-.31,base+.31,.48,15.36,15.91,stone);
        }
        f.panel(x-.19,x+.19,.27,11.26+r,11.89+r,stone);
        if(!open && !lagoon) for(const s of signs) {
          f.column(x+s*j,.84,2.31,9.04,.23);
          const t=x+s*r*.56;
          f.panel(t-.06,t+.06,.5,9.55,11.38+r*.8,relief);
        }
      } else if(!open && !lagoon) f.panel(x-.13,x+.13,.92,2.3,9.04,trim);
    }
  }
  // Segmental hoods on the upper windows and at the ends of the arcade.
  function hood(g,x,y,d) {
    for(let i=-5;i<5;i++) {
      const arc=(j,h)=>g.p(x+.29*j,y+(.15+.48*(1-(j/5)**2))*h,d);
      face(trim,arc(i,.54),arc(i+1,.54),arc(i+1,1),arc(i,1));
      face(stone,arc(i,0),arc(i+1,0),arc(i+1,.54),arc(i,.54));
    }
  }
  function pavilion(f,u,v) {
    const x=(u+v)/2;
    order(f,u,v);
    f.block(u,v,.55,2.96,2.28,15.29,ivory);
    f.window(x-1.03,x+1.03,.44,2.39,6.19,true);
    f.window(x-1.08,x+1.08,.44,9.68,13.15);
    f.pediment(x,.29,eave,(v-u)/2,1.98);
    if(f===south) {
      // Plate 28, the two narrow end bays. Return the rail on the
      // brackets and place the window inside the balcony, under its hood.
      for(const t of [u+.77,v-.77]) pier(f,t);
      f.block(x-2.15,x+2.15,.02,1.1,8.43,8.82,stone);
      f.panel(x-2.15,x+2.15,0,9.52,9.69,trim);
      f.panel(x-2.15,x+2.15,.1,8.82,9.52,shadow);
      if(!light) {
        southBay(u+.77,v-.77);
        hood(f,x,13.55,.21);
        f.panel(x-1.12,x+1.12,.35,11.66,11.8,stone);
        f.panel(x-1.03,x+1.03,.35,12.86,13.09,relief);
        for(const s of signs) {
          const t=x+s*1.05;
          f.block(t-.13,t+.13,.23,.62,9.23,13.36,stone);
          f.block(t-.23,t+.23,.14,.61,13.11,13.48,trim);
          f.block(t-.15,t+.15,.16,.63,7.87,8.45,ivory);
          f.block(t-.12,t+.12,.32,.6,7.28,7.94,relief);
          f.block(t-.13,t+.13,.19,.61,2.35,6.21,stone);
          const e=x+s*2;
          f.block(e-.13,e+.13,.02,.63,8.8,9.69,ivory);
        }
        for(let i=-8;i<=8;i++) f.panel(x+i*.22-.046,x+i*.22+.046,.04,8.79,9.52,trim);
      }
      return;
    }
    f.block(x-1.84,x+1.84,.02,.74,9.08,9.67,stone);
    if (!light) {
      f.panel(x-1.7,x+1.7,.37,13.16,13.49,stone);
      f.panel(x-1.6,x+1.6,.33,6.26,6.55,stone);
      f.panel(x-1.72,x+1.72,0,9.28,9.57,shadow);
      for(let i=-5;i<=5;i++) f.panel(x+i*.3-.07,x+i*.3+.07,0,9.11,9.62,trim);
    }
  }

  // Rohl-Smith's sixteen-foot Franklin stands on a stepped pedestal.
  function franklin() {
    // Estimate the setback separately from the entry photograph.
    const z=8;
    function plinth(y,h,w,color) {
      south.block(-w,w,z-w,z+w,y,h,color);
    }
    plinth(.1,1.08,1.95,stone);
    plinth(1.08,4.05,1.52,ivory);
    plinth(4.05,4.45,1.64,trim);
    plinth(4.45,6.73,1.19,stone);
    plinth(6.73,7.12,1.39,trim);
    south.panel(-.81,.81,z-1.22,4.78,6.51,relief);
    if(light) {
      for (const s of signs) spindle(.34*s,z,7.1,8.76,.19,.24,ivory);
      spindle(0,z,8.26,9.8,.89,.51,stone);
      spindle(0,z,9.8,10.98,.54,.71,ivory);
      spindle(0,z,10.98,11.22,.71,.22,trim);
      spindle(0,z,11.2,11.84,.36,.43,ivory);
      spindle(0,z,11.84,12,.43,.18,stone);
    }
    function sleeve(x,y,u,v,r,t) {
      const n=light?4:8;
      const point=(x,y,h,i)=>[x+h*Math.cos(i*2*pi/n),y,z-.14+h*Math.sin(i*2*pi/n)];
      for(let i=0;i<n;i++) face(ivory,point(x,y,r,i),point(x,y,r,i+1),point(u,v,t,i+1),point(u,v,t,i));
    }
    sleeve(-.97,9.19,-.91,10.02,.16,.24);
    sleeve(-.91,10.02,-.54,10.94,.24,.32);
    sleeve(.97,10.37,.54,10.94,.25,.32);
    sleeve(1.59,10.1,.97,10.37,.16,.25);
    if(light) return;
    // Breeches, cutaway coat, waistcoat, collar and swept hair.
    for(const [y,h,r,t] of [[8.85,9.64,.48,.58],[9.64,10.96,.58,.7],
      [10.96,11.2,.7,.2],[11.2,11.31,.2,.22],[11.31,11.5,.22,.3],
      [11.5,11.8,.3,.29],[11.8,11.95,.29,.18],[11.95,12,.18,.02]]) {
      spindle(0,z,y,h,r,t,ivory,12);
    }
    for(let j=0;j<12;j++) {
      const coat=(k,h)=>{
        const a=(k-6)*(h ? .46 : .39), r=h ? .62 : .82;
        return [r*Math.sin(a),h?9.87:8.15+.47*Math.abs(a/2.16),z+r*Math.cos(a)];
      };
      face(j%2?stone:ivory,coat(j+1,0),coat(j,0),coat(j,1),coat(j+1,1));
      face(relief,coat(j,0),coat(j+1,0),coat(j+1,1),coat(j,1));
    }
    for(let j=0;j<6;j++) spindle(0,z-.54-j*.017,9.38+j*.19,9.46+j*.19,.055,.05,relief,5);
    spindle(0,z-.61,10.48,11.02,.072,.18,trim,7);
    spindle(0,z-.54,10.98,11.18,.19,.083,ivory);
    spindle(0,z-.265,11.41,11.45,.067,.07,stone);
    spindle(0,z-.25,11.44,11.68,.092,.029,stone,5);
    plinth(1.06,1.32,1.7,trim);
    plinth(3.69,3.85,1.61,stone);
    plinth(4.48,4.7,1.29,trim);
    plinth(6.54,6.76,1.31,ivory);
    spindle(1.62,z-.14,9.07,10.14,.035,.035,bronze,4);
    south.block(1.48,1.65,z-.2,z-.08,9.13,9.27,bronze);
    for(const s of signs) {
      const hand=s<0?-.97:1.62, wrist=s<0?9.19:10.1;
      spindle(hand,z-.14,wrist-.27,wrist-.19,.028,.119,stone);
      spindle(hand,z-.14,wrist-.19,wrist+.03,.119,.165,stone);
      spindle(hand,z-.14,wrist-.04,wrist+.07,.16,.189,trim);
      const x=.25*s;
      spindle(x,z-.1,7.11,7.36,.23,.18,stone);
      spindle(x,z,7.26,7.94,.13,.18,ivory);
      spindle(x,z,7.94,8.29,.18,.23,ivory);
      spindle(x,z,8.29,8.42,.23,.23,trim);
      spindle(x,z,8.42,9.33,.22,.32,stone);
      for(let j=0;j<3;j++) {
        const k=z+.18-j*.13;
        spindle(s*.29,k,11.08+.12*j,11.49,.14,.11,stone);
        spindle(s*.29,k,11.49,11.8,.11,.045,trim);
      }
      spindle(.11*s,z-.26,11.61,11.65,.061,.051,relief,5);
      const a=[.48*s,11.04,z-.57], b=[.09*s,10.11,z-.69], c=[.02*s,11.1,z-.74];
      if(s>0) face(trim,a,c,b); else face(trim,b,c,a);
    }
  }

  // In the oblique entrance print the two jamb windows sit well
  // behind a pair of corbels and a segmental hood. The setback is
  // estimated. Stop at the face of the deeper structural pier.
  function jambWindow(f,s) {
    const mid=s*14.71, x=s*14.37, lo=10.14, hi=13.72;
    const l=mid-2.54,r=mid+2.54, left=x-1,right=x+1;
    f.block(l,left,.74,1.49,2.52,15.22,ivory);
    f.block(right,r,.74,1.49,2.52,15.22,ivory);
    f.panel(left,right,.74,2.52,lo,ivory);
    f.panel(left,right,.74,hi,15.22,ivory);
    f.window(left,right,1.39,lo,hi);
    f.block(x-1.29,x+1.29,.31,1.48,lo-.16,lo+.08,trim,trim,true);
    f.block(x-1.32,x+1.32,.35,1.48,hi-.04,14.14,stone,stone,true);
    hood(f,x,14.09,.31);
    for(const t of signs) {
      const u=x+t;
      f.block(u-.11,u+.11,.47,.82,lo+.08,hi,stone);
      if(light) continue;
      f.block(u-.16,u+.16,.28,.78,hi-.52,hi-.15,relief);
      f.block(u-.2,u+.2,.23,.78,hi-.2,hi,trim);
      f.block(u-.073,u+.073,.29,.76,hi-.88,hi-.47,stone);
      f.panel(u-.08,u+.08,.2,hi-.13,hi-.07,relief);
    }
    f.panel(left,right,1.31,lo+.71,lo+.82,stone);
    if(!light) {
      // Plate 28. A short tilted sash rises above the lower rail in
      // the right window. Its projection and the opposite one are inferred.
      const leaf=(u,t,d=0)=>f.p(x+u,lo+.77+.52*t,1.26-.52*t-d);
      face(metal,leaf(-.86,0),leaf(.86,0),leaf(.86,1),leaf(-.86,1));
      for(const u of [-.84,-.28,.28,.84])
        face(stone,leaf(u-.029,0,.024),leaf(u+.029,0,.024),leaf(u+.029,1,.024),leaf(u-.029,1,.024));
      f.panel(left,right,.71,lo+1.28,lo+1.34,relief);
      f.panel(left,right,1.32,hi-.39,hi-.29,relief);
      f.panel(x-1.25,x+1.25,.294,lo-.084,lo,stone);
      f.panel(x-1.31,x+1.31,.29,14.01,14.1,trim);
    }
  }

  function hemicycle() {
    const f=south, spring=18.15, radius=9.25, back=3.4, steps=light?12:24;
    f.block(-radius,radius,0,13,floor,.12,stone);
    const wallPoint=i=>[-radius*Math.cos(i*pi/8),back+radius*Math.sin(i*pi/8)];
    for(let i=0;i<8;i++) {
      const g=facade(wallPoint(i),wallPoint(i+1)), span=g.size;
      // Deep openings follow the eight chords of the hemicycle.
      // Narrow the upper windows slightly under the curved hoods.
      for (const [margin,lo,hi,d,door] of [[.58,.17,7.3,.93,true],[.63,9.14,13.56,.46,false]]) {
        const a=margin,b=span-margin;
        g.panel(0,a,0,lo,hi,shadow);
        g.panel(b,span,0,lo,hi,shadow);
        face(recess,g.p(a,lo,0),g.p(a,lo,d),g.p(a,hi,d),g.p(a,hi,0));
        face(recess,g.p(b,lo,d),g.p(b,lo,0),g.p(b,hi,0),g.p(b,hi,d));
        face(stone,g.p(a,lo,0),g.p(b,lo,0),g.p(b,lo,d),g.p(a,lo,d));
        face(shadow,g.p(a,hi,d),g.p(b,hi,d),g.p(b,hi,0),g.p(a,hi,0));
        g.window(a,b,d,lo,hi,door);
        if(!light && door) {
          g.block(a,b,d-.14,d+.03,3.5,3.7,bronze);
          g.panel(span/2-.045,span/2+.045,d-.1,lo,hi,bronze);
        }
      }
      g.panel(0,span,0,.12,.17,stone);
      g.panel(0,span,0,7.3,9.14,shadow);
      g.panel(0,span,0,13.56,spring,shadow);
      g.panel(.45,span-.45,-.15,13.62,13.94,stone);
      g.panel(0,span,-.15,7.61,8.43,relief);
      g.panel(0,span,-.11,15.31,16.74,recess);
      g.panel(0,span,-.19,16.74,17.15,relief);
      hood(g,span/2,13.94,-.15);
      if (!light) {
        g.block(0,.56,-.27,.04,.12,15.28,relief);
        for(const u of [.65,span-.65]) {
          g.block(u-.09,u+.09,-.18,.03,8.94,13.65,stone);
          g.block(u-.18,u+.18,-.22,.03,13.24,13.56,ivory);
        }
        for(const h of [9.05,10.71,12.64]) g.panel(.59,span-.59,h<9.14?-.15:.39,h,h+.12,relief);
        g.panel(.57,span-.57,-.19,8.8,9.13,ivory);
        g.panel(0,span,-.16,16.48,16.65,relief);
        g.panel(0,span,-.21,8.29,8.53,stone);
        g.panel(0,span,-.18,15.03,15.22,stone);
      }
    }
    // Facets of the half dome face down and toward the plaza.
    const rings=light?3:6;
    const shellPoint=(i,j)=>{
      const s=radius*Math.sin(i*pi/steps), theta=j*pi/(2*rings);
      return [-radius*Math.cos(i*pi/steps),spring+s*Math.sin(theta),back+s*Math.cos(theta)];
    };
    for(let i=0;i<steps;i++) for(let j=0;j<rings;j++) {
      const p=shellPoint(i,j), q=shellPoint(i+1,j), r=shellPoint(i+1,j+1), s=shellPoint(i,j+1);
      const tint=j===0?'#705445':(i%2?'#50413b':'#55453d');
      if (i+1<steps) face(tint,p,q,r);
      if (i) face(tint,p,r,s);
    }
    f.arch(0,spring,.52,radius,1.05,trim,null,steps,31.45,back);
    f.arch(0,spring,.39,radius+.26,.26,relief,null,steps,0,light?0:.52);
    f.arch(0,spring,.15,radius+.65,.31,trim,null,steps,0,.51);
    // Coffered soffit of the arch. Pairs of facets share a recessed
    // square and a small boss, as seen above the eastern impost.
    if (!light) for(let i=1;i<steps;i+=2) {
      const a=i*pi/steps, c=Math.cos(a), s=Math.sin(a);
      const pt=(x,z,r)=>[x*s-r*c,spring+x*c+r*s,1.96+z];
      const rim=(w,r)=>[pt(w,-w,r),pt(-w,-w,r),pt(-w,w,r),pt(w,w,r)];
      let prev=rim(1.21,9.26);
      for(const [w,r,color] of [[1.09,9,trim],[.93,9,stone],[.8,9.15,relief]]) {
        const next=rim(w,r);
        for(let j=0;j<4;j++) face(color,prev[j],prev[(j+1)%4],next[(j+1)%4],next[j]);
        prev=next;
      }
      face(stone,...prev);
      const leaf=j=>pt(.55*Math.cos(j*pi/4),.55*Math.sin(j*pi/4),9.12);
      for(let j=0;j<8;j++) face(j%2?relief:ivory,leaf(j+1),leaf(j),pt(0,0,8.81));
    }
    f.block(-11.82,11.82,.25,.79,29.91,30.37,stone);
    f.block(-11.82,11.82,.18,.76,30.42,30.67,trim);
    f.block(-.52,.52,.13,1.05,27.25,28.83,stone);
    f.block(-.64,.64,.03,.58,28.55,28.88,trim);
    f.arch(0,28.03,.07,.37,.09,trim,relief,8);
    f.panel(-17,17,12.84,deck-.1,28.11,stone);
    f.block(-10.34,10.34,.63,9.12,28.39,31.5,ivory);
    // The projecting pediment needs its underside in both detail tiers.
    f.block(-12.85,12.85,.08,9.02,31.44,32.79,ivory,ivory,true);
    if (!light) {
      f.panel(-12.85,12.85,.05,32.11,32.44,recess);
      // Plate 28 resolves the frieze immediately above the keystone.
      inscription(f,'DEPARTMENT OF ELECTRICITY',0,30.76,.63,.58,.15,recess);
      for(const s of signs) for(const x of [8.83,10.24,11.63]) {
        const petal=i=>f.p(x*s+.19*Math.cos(i*pi/4),31.05+.19*Math.sin(i*pi/4),.29);
        for(let i=0;i<8;i++) face(i%2?relief:stone,petal(i),petal(i+1),f.p(x*s,31.05,.09));
      }
    }
    f.panel(-12.93,12.93,.01,31.72,32.04,relief);
    if (!light) for(let j=-22;j<=22;j++) {
      f.panel(j*.56-.18,j*.56+.18,.03,32.17,32.49,trim);
    }
    f.block(-11.65,11.65,1.63,9.03,32.79,43.26,ivory);
    f.block(-11.87,11.87,1.33,9.03,41.97,42.47,stone);
    f.block(-11.49,11.49,1.76,8.74,43.26,43.88,stone);
    f.pediment(0,.41,32.75,12.9,5.46);
    for (const s of signs) {
      if (!light) for(let j=2;j<15;j++) {
        const x=2.41+.54*j, y=37.56-.423*x;
        f.block(s*x-.14,s*x+.14,.27,.43,y-.32,y,stone);
      }
      const g=facade([11.65*s,5.27],[11.65*s,5.27+s]);
      g.panel(-2.9,2.9,-.08,34.31,40.2,relief);
      g.panel(-2.6,2.6,-.12,34.59,39.89,ivory);
      g.block(-3.7,3.7,-.33,.22,40.19,40.54,stone);
    }
    f.panel(-11.36,11.36,1.53,40.43,41.67,stone);
    for (let j=-5;j<=5;j++) {
      const x=j*2;
      for (let i=0;i<6;i++) {
        const garland=(i,h)=>f.p(x+(i/3-1),41.51-.68*Math.sin(i*pi/6)+h,1.29);
        face(relief,garland(i,0),garland(i+1,0),garland(i+1,.2),garland(i,.2));
      }
    }
    // Central cartouche in the pediment.
    for(const [r,d,color] of [[.99,.21,stone],[.78,.12,trim]]) {
      f.arch(0,34.17,d,r,0,null,color,9);
      f.panel(-r,r,d,33.59,34.17,color);
    }
    // Wall thickness and paired orders at the sides of the opening.
    for (const s of signs) {
      const outer=s>0?9.25:-17.25, end=outer+8;
      // Stop the jamb between the plinth and the frieze to avoid coincident faces.
      f.block(outer,end,1.49,9.7,light?floor:2.52,light?20.66:15.22,ivory);
      jambWindow(f,s);
      f.block(outer,end,.08,9.9,floor,2.52,stone);
      f.block(outer,end,.13,9.9,15.22,17.6,stone);
      f.block(outer,end,.04,1.4,15.61,15.94,trim);
      f.panel(outer,end,.07,16.76,17.13,light?relief:recess);
      if (!light) for(let i=0;i<14;i++) f.panel(outer+i*.57,outer+i*.57+.29,.04,16.81,17.43,ivory);
      f.block(outer,end,.33,9.9,18.16,eave,ivory);
      f.block(outer,end,.01,1.7,2.29,2.53,trim);
      f.panel(outer,end,.005,.38,.52,relief);
      f.block(outer,end,.03,9.96,17.6,18.19,trim);
      f.panel(outer,end,.012,16.31,16.63,relief);
      f.panel(outer,end,.09,17.13,17.54,relief);
      f.panel(outer,end,.01,18.13,18.44,stone);
      for(const x of [10.06*s,11.4*s]) {
        spindle(x,.86,2.52,15.22,.62,.49,trim,light?6:12);
        f.block(x-.65,x+.65,.09,1.55,2.45,2.79,trim);
        f.block(x-.66,x+.66,.09,1.55,14.99,15.31,trim);
        if(!light) {
          spindle(x,.86,14.09,14.99,.47,.71,relief,12);
          spindle(x,.86,13.9,14.11,.52,.59,stone,12);
          spindle(x,.86,2.78,3.02,.71,.62,stone,12);
          for(let i=-2;i<=2;i++) {
            const p=(k,y,r)=>f.p(x+r*Math.sin(k),y,.86-r*Math.cos(k));
            const t=i*.54;
            face(trim,p(t,14.08,.51),p(t+.2,14.87,.71),p(t,15.06,.79),p(t-.2,14.87,.71));
          }
        }
      }
      const mid=11.13*s;
      f.block(mid-1.04,mid+1.04,.64,8.5,spring,31.43,ivory);
      f.block(mid-.65,mid+.65,.35,1.08,18.16,31.23,trim);
      f.block(mid-.89,mid+.89,.18,.76,21.14,21.67,stone);
      f.panel(mid-.85,mid+.85,.23,29.03,29.9,relief);
      for(let i=-2;i<=2;i++) {
        const v=mid+i*.29;
        f.panel(v-.09,v+.09,.15,29.28,29.87,trim);
        if(!light) f.panel(v-.046,v+.046,.29,21.88,28.88,stone);
      }
      // The returning scrolls above the circular reliefs.
      const medallion=14.69*s, center=21.4;
      f.block(medallion-2.47,medallion+2.47,.32,8.17,eave,24.54,stone);
      f.block(medallion-2.52,medallion+2.52,.18,1.27,23.31,23.53,trim);
      for(const [r,d,tint] of [[1.48,.24,trim],[1.14,.18,relief],[.68,.12,stone]]) {
        f.arch(medallion,center,d,r,0,null,tint,8);
        const pt=angle=>f.p(medallion+r*Math.cos(angle),center-r*Math.sin(angle),d);
        for(let i=0;i<8;i++) face(tint,f.p(medallion,center,d),pt((i+1)*pi/8),pt(i*pi/8));
      }
      if(!light) for(let i=0;i<16;i++) {
        const pt=(j,r,d)=>f.p(medallion+r*Math.cos(j*pi/8),center+r*Math.sin(j*pi/8),d);
        for(const [a,b,d,h,tint] of [[.94,1.07,.16,.05,stone],[1.07,1.18,.05,.05,trim],
          [1.18,1.32,.05,.23,ivory],[1.43,1.58,.23,.32,stone]]) {
          face(tint,pt(i,a,d),pt(i,b,h),pt(i+1,b,h),pt(i+1,a,d));
        }
        face(i%2?ivory:stone,pt(i,.62,.1),pt(i+1,.62,.1),pt(i,0,.015));
      }
      const coords=[[12,24.54],[12,31.17],[12.88,30.08],[13.58,28.15],[16.51,26.47],[17.06,25.39],[16.86,24.5]];
      if (s>0) coords.reverse();
      // The entrance view shows a second volute behind the first.
      for(const z of light?[0]:[0,5.92]) {
        const point=(i,d=.68,h=0)=>f.p(coords[i][0]*s,coords[i][1]+h,z+d);
        for(let j=1;j<coords.length-1;j++) face(stone,point(0),point(j),point(j+1));
        if (light) continue;
        for(let j=1;j<coords.length-1;j++) face(stone,point(0,2),point(j+1,2),point(j,2));
        for(let i=1;i<coords.length;i++) {
          const j=i-1;
          face(ivory,point(j),point(j,2),point(i,2),point(i));
          if (coords[j][0]!==coords[i][0]) {
            face(trim,point(j,.44,.19),point(i,.44,.19),point(i,.44,-.13),point(j,.44,-.13));
            face(stone,point(j,.44,-.13),point(i,.44,-.13),point(i,1),point(j,1));
          }
        }
        for (let i=0;i<19;i++) {
          const arc=(j,r)=>{
            const t=j*.35;
            const k=(1.2-.048*j)*r;
            return f.p(s*(15.64-k*Math.sin(t)),25.38+k*Math.cos(t),z+.49);
          };
          const a=arc(i,1), b=arc(i+1,1), c=arc(i+1,.69), d=arc(i,.69);
          if(s>0) face(relief,a,b,c,d); else face(relief,d,c,b,a);
        }
      }
      if (!light) {
        spindle(s*11.5,2.23,32.78,35.23,.61,.37,ivory);
        spindle(s*11.5,2.23,35.2,35.75,.37,.25,stone);
      }
      // Winged reliefs flanking the arch and within the pediment.
      // Tapered folds catch the light along their middle ridge.
      for (const upper of [false,true]) {
        const x=upper?2.12:7.24, y=upper?34.53:27.16, reclined=upper||light;
        const bar=(a,b,r,h,k,t)=>{
          const point=(u,v,d)=>upper ? f.p(s*(x+1.25*u),y+1.15*v,d)
            : light ? f.p(s*(x+.81*u),y+v-.56*u,1.7*d+.05)
            : f.p(s*(x+u),y+v-.37*u,1.7*d+.02);
          const angle=Math.atan2(k-b,h-a), dx=Math.sin(angle), dy=-Math.cos(angle);
          const lo=(n,d)=>point(a+n*dx,b+n*dy,d), hi=(n,d)=>point(h+n*dx,k+n*dy,d);
          const facet=(color,a,b,c,d)=>s>0?face(color,a,b,c,d):face(color,d,c,b,a);
          facet(stone,lo(-r,.29),lo(0,.08),hi(0,.08),hi(-t,.29));
          facet(trim,lo(0,.08),lo(r,.29),hi(t,.29),hi(0,.08));
        };
        bar(-.15,.57,.57,.28,-.82,.69);
        bar(-.49,.32,.21,-1.24,.55,.17);
        bar(-1.24,.55,.17,reclined ? -1.61 : -2.67,1.22,.12);
        bar(.08,.32,.19,.9,.08,.15);
        bar(.9,.08,.15,reclined ? 1.91 : 2.52,reclined ? .46 : 1.83,.1);
        bar(.08,-.63,.58,1.44,-.53,.47);
        if (reclined) bar(1.44,-.53,.51,3.26,-1.28,.21);
        else {
          bar(1.44,-.53,.51,2.12,.16,.41);
          bar(2.12,.16,.41,2.39,-2.35,.22);
          bar(2.39,-2.35,.22,2.06,-3.14,.13);
        }
        if(!light) for(let j=0;j<6;j++) {
          bar(-.22+j*.16,-.43,.17,upper?1.69+j*.32:1.54+j*.19,
            upper?-1.28+j*.12:-2.54+j*.49,.19);
        }
        if (light) bar(.2,.4,.27,1.82,.44,.18);
        else for(let j=0;j<8;j++) bar(.22,.43,.2,2.61-j*.29,.55+j*.17,.14);
        const cx=(x-.24)*s;
        spindle(cx,.44,y+.48,y+1.09,.19,.405,ivory);
        spindle(cx,.44,y+1.09,y+1.47,.405,.14,stone);
      }
    }
    franklin();
  }

  // Plates 28 and 29 distinguish the tall arched corner openings
  // from the flat lintels and paired shafts at the three entrances.
  function tower(x,z,start,top,corner=false) {
    const base=corner?3.55:2.86, r=corner?2.58:2.74;
    const crown=top-(corner?6.72:7.08), sill=crown-(corner?9.92:6.28);
    const block=(a,b,width,color)=>shell([[x-width,z-width],[x+width,z-width],[x+width,z+width],[x-width,z+width]],a,b,color);
    block(start,sill,base,ivory);
    block(sill-.36,sill+.1,base+.19,stone);
    block(crown-.64,crown+.12,r+.15,ivory);
    block(crown+.12,crown+.55,r+.43,stone);
    block(crown+.55,crown+(light?2.61:2.3),1.82,ivory);
    if (!light) {
      block(crown+2.3,crown+2.61,1.96,stone);
      block(sill-1.04,sill-.88,base+.09,stone);
      block(crown-.87,crown-.63,r+.23,trim);
      block(crown+.48,crown+.68,r+.5,trim);
    }
    const inner=corner?1.14:1.76;
    for(const sx of signs) for(const sz of signs) {
      const a=x+sx*r, b=z+sz*r, c=x+sx*inner, d=z+sz*inner;
      const post=[[a,b],[c,b],[c,d],[a,d]];
      shell(sx===sz?post:post.reverse(),sill,crown,ivory,null);
      const u=x+sx*(base-.28), v=z+sz*(base-.28);
      if(corner) {
        spindle(u,v,sill,sill+1.52,.45,.34,ivory,4);
        spindle(u,v,sill+1.52,sill+4.48,.31,.14,stone,5);
        if(!light) {
          spindle(u,v,sill+1.5,sill+2.26,.46,.21,trim,6);
          spindle(u,v,sill+4.34,sill+4.62,.19,.46,trim,6);
          spindle(u,v,sill+4.62,sill+4.72,.46,.04,stone,6);
        }
      } else if(!light) {
        // Urns on the entrance lanterns, below their domes.
        spindle(u,v,crown+.65,crown+1.45,.12,.43,stone,6);
        spindle(u,v,crown+1.45,crown+2.04,.43,.1,trim,6);
      }
    }
    const roof=crown+2.6, spring=top-2.54, n=light?8:12;
    spindle(x,z,roof,spring,1.9,1.71,ivory,n);
    spindle(x,z,spring,top-1.41,1.71,1.34,metal,n);
    spindle(x,z,top-1.41,top-.68,1.34,.23,metal,n);
    spindle(x,z,top-.71,top,.17,.06,gold,5);
    const corners=[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]];
    face(recess,...corners.map(([u,v])=>[u,crown-.64,v]).reverse());
    for(let k=0;k<4;k++) {
      const f=facade(corners[k],corners[(k+1)%4]);
      if(corner) f.arch(r,crown-2.78,-.04,inner,.22,trim,null,light?4:8,crown-.63,light?0:1.44);
      const d=r-base, rail=sill+(corner?1.23:.94);
      f.panel(d,2*r-d,d,sill+.1,rail,light?stone:shadow);
      if (light) continue;
      f.panel(d,2*r-d,d-.1,rail-.18,rail+.03,trim);
      if(!corner) f.block(r-inner,r+inner,d-.04,.63,rail-.18,rail+.02,stone);
      for(let i=0;i<15;i++) {
        const u=d+(i+.5)*2*base/15;
        f.panel(u-.1,u+.1,d-.06,sill+.1,rail-.18,ivory);
      }
      for(const s of signs) {
        const u=r+s*(r-.34);
        f.block(u-.44,u+.44,-.12,.52,sill,rail+.35,stone);
        f.block(u-.43,u+.43,-.13,.57,crown-1.75,crown-1.3,stone);
        f.panel(u-.24,u+.24,-.06,rail+.35,crown-1.75,trim);
        if(!corner) f.column(r+s*1.43,.36,rail,crown-.67,.19);
      }
      const v=(a,y,h)=>[x+h*Math.cos(a),y,z+h*Math.sin(a)];
      for(const [y,t,h,g] of [[spring,top-1.41,1.75,1.38],[top-1.41,top-.68,1.38,.25]]) {
        const a=k*pi/2;
        face(trim,v(a-.12,y,h),v(a+.12,y,h),v(a+.12,t,g),v(a-.12,t,g));
      }
    }
  }
  function cupola(part,x,z) {
    const y=part.height_m, r=4.47;
    const square=(w,h,t,c)=>shell([[x-w,z-w],[x+w,z-w],[x+w,z+w],[x-w,z+w]],h,t,c);
    square(r,eave-.59,y-4.57,ivory);
    square(r+.22,y-5.18,y-4.55,stone);
    spindle(x,z,y-4.53,y-2.83,r,r-.46,part.roof,12);
    spindle(x,z,y-2.83,y-1.52,r-.46,r-1.96,part.roof,12);
    spindle(x,z,y-1.52,y-.97,r-1.96,.46,part.roof,12);
    spindle(x,z,y-.97,y,.3,.13,bronze,5);
    if(!light) for(const sx of signs) for(const sz of signs) {
      spindle(x+sx*3.99,z+sz*3.99,y-4.57,y-3.41,.22,.08,trim,5);
    }
  }

  function restaurant(f) {
    // Plate 29. A deep valance shades a balustrade over the five arches.
    const a=f.p(-17,12.25,.12), b=f.p(17,12.25,.12);
    const c=f.p(17,14.72,3.66), d=f.p(-17,14.72,3.66);
    face(trim,a,b,c,d);
    face(recess,d,c,b,a);
    f.panel(-17,17,.12,11.13,12.25,shadow);
    f.panel(-17,17,.28,10.23,11.22,dark);
    for(let i=-2;i<=2;i++) {
      const x=i*6.9;
      f.panel(x-2.87,x+2.87,.21,10.96,11.13,trim);
      if(light) continue;
      for(let j=-12;j<=12;j++) {
        const u=x+j*.23;
        f.panel(u-.057,u+.057,.24,10.26,10.96,stone);
      }
      for(let j=0;j<7;j++) {
        const u=x+(j-3)*.88;
        f.panel(u-.045,u+.045,.09,11.13,12.25,recess);
      }
    }
    if(light) return;
    for(let i=0;i<6;i++) {
      const x=(i-2.5)*6.62;
      f.panel(x-.44,x+.44,.18,10.26,11.1,ivory);
    }
    // The visible board is off centre. Only its large line is legible.
    f.block(-11.92,-5.64,.01,.19,9.95,11.22,ivory);
    inscription(f,'RESTAURANT',-8.78,10.23,.59,.63,0,dark);
  }

  // Approximate the two readable inscriptions with strokes in the same
  // district mesh, including the taller R on the restaurant board.
  function inscription(f,text,mid,y,step,height,depth,ink) {
    const letters={
      D:[[[0,0],[0,1],[.61,1],[1,.76],[1,.24],[.61,0],[0,0]]],
      P:[[[0,0],[0,1],[.74,1],[1,.82],[1,.6],[.75,.44],[0,.44]]],
      M:[[[0,0],[0,1],[.5,.32],[1,1],[1,0]]],
      O:[[[.27,0],[0,.24],[0,.76],[.27,1],[.73,1],[1,.76],[1,.24],[.73,0],[.27,0]]],
      F:[[[0,0],[0,1],[1,1]],[[0,.5],[.84,.5]]],
      L:[[[0,1],[0,0],[1,0]]],
      C:[[[1,.81],[.77,1],[.29,1],[0,.76],[0,.24],[.27,0],[.77,0],[1,.19]]],
      I:[[[.5,0],[.5,1]],[[.16,0],[.84,0]],[[.16,1],[.84,1]]],
      Y:[[[0,1],[.5,.5],[1,1]],[[.5,.5],[.5,0]]],
      R:[[[0,0],[0,1],[.74,1],[1,.82],[1,.6],[.75,.44],[0,.44]],[[.44,.44],[1,0]]],
      E:[[[1,0],[0,0],[0,1],[1,1]],[[0,.5],[.84,.5]]],
      S:[[[1,1],[.19,1],[0,.78],[.13,.57],[.83,.45],[1,.22],[.77,0],[0,0]]],
      T:[[[0,1],[1,1]],[[.5,1],[.5,0]]],
      A:[[[0,0],[.5,1],[1,0]],[[.19,.37],[.81,.37]]],
      U:[[[0,1],[0,.22],[.23,0],[.77,0],[1,.22],[1,1]]],
      N:[[[0,0],[0,1],[1,0],[1,1]]],
    };
    for(const [i,letter] of [...text].entries()) {
      if(letter===' ') continue;
      const left=mid+step*(i+.15-text.length/2), rise=height*(i===0 && letter==='R' ? 1.3 : 1);
      const point=([a,b])=>[left+a*.7*step,y+b*rise];
      const halfStroke=ink===dark ? .055 : .038;
      for(const stroke of letters[letter]) for(let j=1;j<stroke.length;j++) {
        const [x,h]=point(stroke[j-1]), [u,v]=point(stroke[j]);
        const t=Math.atan2(v-h,u-x), dx=halfStroke*Math.cos(t), dy=halfStroke*Math.sin(t);
        face(ink,f.p(x-dx*.54+dy,h-dy*.54-dx,depth),f.p(u+dx*.54+dy,v+dy*.54-dx,depth),
          f.p(u+dx*.54-dy,v+dy*.54+dx,depth),f.p(x-dx*.54-dy,h-dy*.54+dx,depth));
      }
    }
  }

  function northernEnd() {
    const f=north;
    // Plate 29 and the lagoon stereograph show a separate restaurant
    // arcade of five arches below a single large glazed lunette.
    f.block(-17.3,17.3,3.7,10.9,floor,31.14,ivory);
    f.block(-17.3,17.3,.38,5.7,8.81,10.07,stone);
    f.block(-17.25,17.25,.1,5.72,9.65,10.29,ivory);
    for(let i=-2;i<=2;i++) {
      // The dark screens belong at the back of the arcade. Continue the
      // intrados and jambs to them, with one impost on each side.
      const x=i*6.9, back=3.56, n=light?6:10;
      f.arch(x,5.44,.52,2.72,.23,trim,null,n,8.91,back);
      reveal(f,x,.1,5.44,2.72,.52,back,recess);
      f.panel(x-2.72,x+2.72,back,.1,5.44,dark);
      f.arch(x,5.44,back,2.72,0,null,dark,n);
      f.panel(x-2.72,x+2.72,back-.1,5.22,5.42,shadow);
      if(!light) {
        f.arch(x,5.44,.27,2.72,.16,ivory,null,n,0,.52);
        f.panel(x-.21,x+.21,.17,8.01,8.71,stone);
        f.panel(x-2.52,x+2.52,back-.08,4.66,4.88,metal);
        for(const s of signs) {
          const t=x+s*2.93;
          f.panel(x+s*.88-.06,x+s*.88+.06,back-.11,.16,7.95,metal);
          f.block(t-.22,t+.22,.24,.57,.12,5.28,trim);
          f.block(t-.29,t+.29,.17,.59,5.17,5.42,stone);
          f.panel(t-.18,t+.18,.21,.14,1.42,stone);
        }
      }
    }
    for(let i=0;i<=5;i++) {
      const x=-17.25+i*6.9;
      f.block(x-.58,x+.58,.33,4.03,floor,8.92,ivory);
      f.panel(x-.64,x+.64,.18,4.93,5.41,stone);
    }
    restaurant(f);
    // The lunette starts above a separate row of short rectangular lights.
    for(const x of [-6.13,0,6.13]) f.panel(x-2.76,x+2.76,3.56,15.03,16.63,dark);
    f.block(-9.84,9.84,3.09,3.76,17.07,17.65,stone);
    f.arch(0,17.65,3.59,9.32,.68,stone,dark,light?12:24);
    f.panel(-8.06,8.06,3.34,21.97,22.63,ivory);
    for(const x of [-3.07,3.07]) f.panel(x-.35,x+.35,3.33,17.65,26.41,ivory);
    if(!light) {
      f.arch(0,17.65,3.18,9.32,.18,trim,null,24,0,3.59);
      f.arch(0,17.65,3.24,9.64,.27,ivory,null,24);
      f.arch(0,17.65,3.17,10.02,.31,trim,null,24);
      for(let i=-5;i<=5;i++) {
        const x=i*1.54;
        f.panel(x-.05,x+.05,3.51,17.65,17.65+Math.sqrt(9.32**2-x*x),metal);
        if(Math.abs(i)!==2) f.panel(x-.05,x+.05,3.52,15.03,16.63,metal);
      }
      f.panel(-8.11,8.11,3.28,22.48,22.7,stone);
      f.panel(-10.46,10.46,3.28,16.73,17.1,relief);
      f.panel(-10.83,10.83,3.28,28.17,28.48,stone);
    }
    f.block(-17.34,17.34,3.15,8.9,29.61,30.24,stone);
    // Low roof spanning the gap between the entrance lanterns.
    face(metal,f.p(-11,31.12,3.66),f.p(11,31.12,3.66),f.p(10.5,33.08,6.67),f.p(-10.5,33.08,6.67));
    face(metal,f.p(-10.5,33.08,6.67),f.p(10.5,33.08,6.67),f.p(11,31.12,10.8),f.p(-11,31.12,10.8));
    const bend=12.7, wing=half-bend;
    for(const s of signs) {
      f.pediment(s*13.65,3.33,29.77,3.8,2.09);
      f.window(s*13.5-.96,s*13.5+.96,3.17,22,24.29);
      tower(s*13.64,l-6.72,30.39,46.18);
      const u=s<0?-wing:17.25, v=s<0?-17.25:wing;
      arcades(f,u,v,3,true);
      pier(f,s*17.71);
      for(const t of [19.04,31.21]) flag(f,s*t);
      const arc=i=>f.at(s*(wing+bend*Math.sin(i*pi/6)),bend*(1-Math.cos(i*pi/6)));
      for(let j=0;j<3;j++) {
        const k=s>0?j:3-j;
        const corner=facade(arc(k),arc(k+s));
        arcades(corner,0,corner.size,1,true);
        pier(corner,.82);
      }
    }
  }

  function transept(f) {
    const center=l/2, span=length(cross.pts[0],cross.pts[1])/2;
    const u=center-span, v=center+span;
    // The central stair bay looks through the transept to the exhibits.
    f.block(u,v,4.52,9.24,10.7,31.17,ivory);
    f.panel(u,v,4.52,floor,.8,ivory);
    for(const [a,b] of [[u,center-1.42],[center+1.42,v]]) {
      f.block(a,b,4.52,5.03,.8,10.7,ivory);
      f.panel(Math.max(a,u+2),Math.min(b,v-2),4.25,.28,10.7,shadow);
    }
    f.panel(u+2,v-2,4.25,10.7,16.6,shadow);
    hallInterior('electricity',{vertex,light,xy:(x,z)=>xy(f.at(x,z)),datum},center,.8,4.59,1.42,9.9);
    f.block(u,v,.26,5.12,16,18.54,ivory);
    f.block(u-.28,v+.28,.05,5.12,18,18.74,trim);
    f.panel(u,v,.07,17.19,17.73,relief);
    for(let i=-2;i<=2;i++) {
      const x=center+i*4.12;
      if(i) f.window(x-1.42,x+1.42,4.17,.37,10.7,true);
      f.window(x-1.24,x+1.24,4.14,11.27,15.19);
      f.window(x-1.42,x+1.42,4.19,21.13,27.16);
    }
    for(let i=0;i<6;i++) {
      const x=center+(i-2.5)*4.12;
      f.column(x,1.18,.89,16.01,.72);
      f.block(x-.79,x+.79,.3,3.31,.08,.94,stone);
    }
    const treads=Array.from({length:5},(_,i)=>[.08+i*.24,.16*(i+1)]);
    for(const [i,[z,h]] of treads.entries()) f.block(center-11+i*.51,center+11-i*.51,z,4.59,floor,h,stone);
    // Leave both square plinths and the projecting column bases solid.
    for (let i=-2;i<=2;i++) {
      const x=center+i*4.12, clear=Math.min(2.06-.72*1.33,11-4*.51-Math.abs(i*4.12));
      stair?.((u,z)=>xy(f.at(u,z)),{left:x-clear,right:x+clear,end:4.17,treads});
    }
    for(const s of signs) {
      const t=center+s*(span-3.23);
      f.block(t-3.19,t+3.19,.37,5.76,floor,31.18,ivory);
      f.window(t-.89,t+.89,.25,21.77,24.02);
      f.window(t-1.31,t+1.31,.24,2.56,8.3,true);
      f.pediment(t,.21,30.71,3.3,1.99);
      const [x,z]=f.at(t,4.69);
      tower(x,z,31.14,46.2);
    }
    f.pediment(center,3.95,27.89,11.61,6.71);
    f.panel(center-11.71,center+11.71,3.92,27.48,27.95,stone);
    f.panel(center-11.7,center+11.7,4.06,20.14,20.68,stone);
    for(let j=-2;j<=2;j++) {
      const x=center+j*4.12;
      f.panel(x-1.53,x+1.53,4.03,20.85,21.25,relief);
    }
  }

  function pitchedRoof(part) {
    const path=part.pts.map(local);
    if(length(path[0],path[1])<length(path[1],path[2])) path.push(path.shift());
    const hi=part.height_m, y=26.73, bottom=part.base_m;
    // Stop the clerestory at the backs of the four entrance pavilions.
    // Closing a gable across the hemicycle would cut through its vault.
    const inset=part===nave?5.56:5.85;
    const edge=length(path[0],path[1]);
    for (const i of [0,2]) {
      const side=facade(path[i],path[i+1]);
      path[i]=side.at(inset,0);
      path[i+1]=side.at(edge-inset,0);
    }
    for(const i of [0,2]) {
      const a=path[i], b=path[i+1], f=facade(a,b);
      const pitch=length(b,path[(i+2)%4])/2;
      f.panel(0,f.size,0,deck-.1,bottom,part.wall);
      f.panel(0,f.size,0,bottom,y,part.wall);
      const n=Math.round(f.size/6.6);
      const slope=(x,z,raise=0)=>f.p(x,y+(hi-y)*z/pitch+raise,z);
      face(hall.roof,slope(0,0),slope(f.size,0),slope(f.size,pitch),slope(0,pitch));
      for(let j=0;j<n;j++) {
        const u=(j+.058)*f.size/n, v=(j+.942)*f.size/n;
        if (Math.abs((u+v-f.size)/2)<17) continue;
        f.window(u,v,-.07,21.35,25.83);
        face(slate,slope(u,.42,.12),slope(v,.42,.12),slope(v,5.72,.12),slope(u,5.72,.12));
        if(!light) {
          const m=(u+v)/2;
          face(part.roof,slope(m-.09,.42,.16),slope(m+.09,.42,.16),slope(m+.09,5.72,.16),slope(m-.09,5.72,.16));
        }
      }
      f.panel(0,f.size,-.1,26.12,26.64,stone);
      face(part.wall,slope(f.size,0),f.p(f.size,y,pitch*2),slope(f.size,pitch));
    }
  }
  function flag(f,u) {
    const [x,z]=f.at(u,1.13);
    spindle(x,z,eave,28.45,.085,.055,bronze,4);
    roofFlag(vertex,xy([x,z]),xy(f.at(u-2.65,1.48)),datum+28.22,1.94,light,
      {colors:[u%3>1?'#8a4840':'#3e5363']});
    if(!light) {
      spindle(x,z,28.42,28.75,.13,.07,gold,5);
      f.block(u-.27,u+.27,.52,1.62,eave-.13,eave+.72,trim);
    }
  }

  // The deck stops at the south vault. Chamfer the northern ends
  // under the two curved ranges instead of drawing a rectangular cap.
  const out=half-.98, reach=l-.98;
  const platform=[[-out,1],[-12,1],[-12,13],[12,13],[12,1],[out,1],
    [out,l-12.7],[out-1.58,l-6.87],[out-5.93,l-2.61],[half-12.7,reach],
    [12.83-half,reach],[-out+5.93,l-2.61],[-out+1.58,l-6.87],[-out,l-12.7]];
  slab(platform.map(xy),datum+deck,hall.roof);
  for(const s of signs) {
    const u=s<0?-half:17.25;
    const v=s<0?-17.25:half;
    const left=u+(s<0?7:0), right=v-(s>0?7:0);
    arcades(south,left,right,4);
    pavilion(south,s<0?u:right,s<0?left:v);
    for(let i=0;i<=4;i++) {
      const x=left+i*(right-left)/4;
      flag(south,x);
    }
    for(const x of [s*24.46,s*35.89]) for(const z of [29,76,137,182]) {
      shell([[x-3,z-11],[x+3,z-11],[x+3,z+11],[x-3,z+11]],deck-.04,deck+.45,metal,nave.roof);
    }
  }
  hemicycle();
  northernEnd();
  for(const f of [west,east]) {
    const a=f===east?7:12.7, b=l-(f===east?12.7:7);
    // Keep the end of the side wall behind the projecting south cornice.
    // Its former return across the corner concealed half the balcony.
    if(f===east) pavilion(f,1.36,a);
    else pavilion(f,b,l-1.36);
    arcades(f,a,48,f===east?6:5);
    pavilion(f,48,58.4);
    arcades(f,58.4,88.54,4);
    transept(f);
    arcades(f,l-88.54,l-58.4,4);
    pavilion(f,l-58.4,l-48);
    arcades(f,l-48,b,f===east?5:6);
    for (const u of [17,32,61,76,134,151,171,188]) flag(f,u);
  }
  pitchedRoof(nave);
  pitchedRoof(cross);
  for(const part of lanterns) {
    const [p,,q]=part.pts.map(local);
    const x=(p[0]+q[0])/2, z=(p[1]+q[1])/2;
    if (part.style==='tower') {
      // Use a slender standard to reconcile the guide height with the photographed silhouette.
      tower(x,z,deck,42.38,true);
      spindle(x,z,42.36,part.height_m,.052,.025,bronze,5);
    } else cupola(part,x,z);
  }
}
