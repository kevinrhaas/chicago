// SPDX-License-Identifier: GPL-3.0-or-later
import { postalGallery } from './postal-gallery-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
import { featherWing, limbForm, smoothProfile, turnedForm } from './round-profile-1893.js';
// US Government Building. Werner's Columbian Gallery shows the west
// portal from the lagoon. The shorter fronts have paired square turrets.
export function drawGovernment(record, datum, bottom, { light, strip, vertex, slab, peak, stair, decks, walkEdges }) {
  const [hall,longHall,cross,drum,lantern,...corners]=record.parts;
  const [se,ne,nw,sw]=hall.pts;
  const stone=hall.wall, warm=longHall.wall, roof=cross.roof, shade='#b4a891';
  const ivory='#fff7e4', copper='#65746c', rim='#d9cba6', gold=lantern.roof;
  const black='#343335', shadow='#67564d', sash='#c9d2d1', pane='#69767c';
  const floor=bottom-datum, deck=hall.height_m, pi=Math.PI, signs=[-1,1];
  // The outer rectangle is skewed slightly relative to the project grid.
  const ux=se[0]-sw[0], uy=se[1]-sw[1], vx=nw[0]-sw[0], vy=nw[1]-sw[1];
  const w=Math.hypot(ux,uy)/2, l=Math.hypot(vx,vy)/2;
  const east=(sw[0]+ne[0])/2, north=(sw[1]+ne[1])/2;
  const at=(x,z)=>[east+ux*x/(2*w)+vx*z/(2*l),north+uy*x/(2*w)+vy*z/(2*l)];
  function local([e,n]) {
    const det=ux*vy-uy*vx;
    return [2*w*((e-east)*vy-(n-north)*vx)/det,2*l*((n-north)*ux-(e-east)*uy)/det];
  }
  function bounds(part) {
    const path=part.pts.map(local);
    return [0,1].map(k=>Math.min(...path.map(p=>Math.abs(p[k]))));
  }
  const [shortHalf,shortEnd]=bounds(longHall), [longEnd,longHalf]=bounds(cross);
  function face(color,p,q,r,s) {
    const put=([x,y,z])=>vertex(at(x,z),datum+y,color);
    put(p);put(q);put(r);
    if(s) {put(p);put(r);put(s);}
  }
  function walls(path,y,h,color,cap) {
    const pts=path.map(([x,z])=>at(x,z));
    for(let i=0;i<pts.length;i++) strip(pts[i],pts[(i+1)%pts.length],datum+y,datum+h,color);
    if(cap) slab(pts,datum+h,cap);
  }
  function ring(x,z,rx,rz,count) {
    return Array.from({length:count},(_,i)=>[x+rx*Math.cos(2*pi*i/count),z+rz*Math.sin(2*pi*i/count)]);
  }
  function band(path,upper,y,h,color) {
    for(let i=0;i<path.length;i++) {
      const j=(i+1)%path.length;
      strip(at(...path[i]),at(...path[j]),datum+y,datum+h,color,at(...upper[j]),at(...upper[i]));
    }
  }
  function mast(x,z,r,y,h,color,n=5) {
    walls(ring(x,z,r,r,n),y,h,color);
  }
  // Positive depth points into the building. Each facade uses the shared
  // district atlas for mullions and recessed entries.
  function front(x,z,dx,dz) {
    const uv=(u,d)=>[x+u*dx-d*dz,z+u*dz+d*dx];
    const p=(u,y,d)=>{const [x,z]=uv(u,d);return [x,y,z];};
    function panel(u,v,d,y,h,color) {
      strip(at(...uv(u,d)),at(...uv(v,d)),datum+y,datum+h,color);
    }
    function box(u,v,d,f,y,h,color,cap=color) {
      walls([uv(u,d),uv(v,d),uv(v,f),uv(u,f)],y,h,color,cap);
    }
    // A relief sits against a closed wall. Omit the buried back, and
    // the top of a pilaster where it meets the course above.
    function relief(u,v,d,f,y,h,color,top=true) {
      panel(u,v,d,y,h,color);
      strip(at(...uv(v,d)),at(...uv(v,f)),datum+y,datum+h,color);
      strip(at(...uv(u,f)),at(...uv(u,d)),datum+y,datum+h,color);
      if(top) slab([uv(u,d),uv(v,d),uv(v,f),uv(u,f)].map(q=>at(...q)),datum+h,color);
    }
    function glazed(u,v,d,y,h,door=false) {
      const q=at(...uv(u,d)),r=at(...uv(v,d)),color=door?'#886e55':sash;
      const left=(door?113:1)/256,right=left+109/256;
      const put=(a,b,c)=>vertex(a,datum+(c?h:y),color,b,c);
      put(q,left,0);put(r,right,0);put(r,right,1);
      put(q,left,0);put(r,right,1);put(q,left,1);
    }
    function arch(u,d,y,r,fill,trim=ivory,thick=.16,steps=light?5:10,whole=false) {
      const n=whole?2*steps:steps;
      const pt=(i,t)=>p(u+t*Math.cos(i*pi/steps),y+t*Math.sin(i*pi/steps),d);
      for(let i=0;i<n;i++) {
        // Triangulate from the first point on the rim. This preserves
        // the outline without a redundant centre vertex at the spring.
        if(fill && i>0 && (!whole || i<n-1)) face(fill,pt(0,r),pt(i,r),pt(i+1,r));
        face(trim,pt(i+1,r),pt(i,r),pt(i,r+thick),pt(i+1,r+thick));
      }
    }
    function bullseye(x,y,d,r) {
      if (light) {
        for(let i=1;i<5;i++) {
          const point=a=>p(x+r*Math.cos(a),y+r*Math.sin(a),d);
          face(pane,point(0),point(i*pi/3),point((i+1)*pi/3));
        }
        return;
      }
      arch(x,d,y,r,pane,rim,.16,7,true);
      panel(x-.06,x+.06,d-.022,y-r,y+r,shade);
      panel(x-r,x+r,d-.024,y-.052,y+.052,shade);
    }
    return {uv,p,panel,box,relief,glazed,arch,bullseye};
  }

  function cornice(f,u,v,h) {
    if (!light) f.relief(u,v,.15,1.54,h-.89,h-.34,stone,false);
    f.relief(u,v,.03,1.62,h-.34,h,ivory);
    if (!light) {
      f.panel(u,v,.11,h-.84,h-.65,shade);
      const n=Math.ceil((v-u)/1.08);
      for(let i=0;i<n;i++) {
        const x=u+(v-u)*(i+.5)/n;
        f.panel(x-.19,x+.19,.065,h-.6,h-.35,rim);
      }
    }
  }

  function lights(f,x,d,span,base,spring,rise) {
    const r=span/2;
    f.panel(x-r,x+r,d,base,spring+.02,pane);
    f.arch(x,d,spring,r,pane,ivory,.21);
    for (const s of signs) {
      const q=x+s*r/3;
      f.panel(q-.095,q+.095,d-.04,base,spring+r*.93,rim);
    }
    f.panel(x-r,x+r,d-.06,spring-.13,spring+.06,ivory);
    if (rise>0) {
      for(let j=-1;j<=1;j++) {
        const t=x+2*r*j/3;
        f.glazed(t-r/3+.11,t+r/3-.11,d,1.66,rise);
      }
    }
    if(!light) {
      f.panel(x-.22,x+.22,d-.12,spring+r-.11,spring+r+.48,stone);
      for (const s of signs) {
        const a=x+s*r;
        f.panel(a-.28,a+.28,d-.12,spring-.33,spring+.06,warm);
        for (let j=1;j<=2;j++) {
          const t=s*(.39+j*.19);
          f.panel(x+r*t-.04,x+r*t+.04,d-.063,base+.09,spring+r*Math.sqrt(1-t*t),sash);
        }
      }
      f.panel(x-r-.18,x+r+.18,d-.07,base-.36,base-.11,shade);
    }
  }
  function gallery(f,u,v,count) {
    const bay=(v-u)/count;
    f.box(u,v,.82,2.16,floor,15.61,stone);
    f.relief(u,v,.22,1.18,floor,1.57,warm);
    f.panel(u,v,.19,1.13,1.44,ivory);
    f.relief(u,v,.23,1.17,7.6,8.1,ivory);
    cornice(f,u,v,14.02);
    f.panel(u,v,.72,14.28,15.43,shade);
    f.panel(u,v,.58,15.45,15.82,ivory);
    for (let j=0;j<count;j++) {
      const a=u+j*bay;
      lights(f,a+bay/2,.72,bay-1.18,8.29,9.69,7.6);
      f.relief(a,a+.72,.23,.97,1.39,14.12,stone,false);
      if (!light) {
        f.relief(a-.09,a+.81,.13,1.02,1.44,2.03,ivory);
        f.relief(a-.08,a+.8,.12,1.12,12.66,13.18,ivory);
        f.panel(a+.15,a+.57,.17,2.17,12.55,warm);
        f.relief(a-.05,a+.77,.13,.97,7.44,8.26,ivory);
      }
      f.relief(a,a+.85,.29,1,13.86,16.23,ivory);
      if(!light) {
        f.panel(a-.04,a+.81,.18,12.37,13.14,warm);
        for(let k=0;k<8;k++) {
          const x=a+bay*(k+1)/9;
          f.panel(x-.11,x+.11,.59,14.11,15.51,stone);
        }
      }
    }
  }
  function medallionBay(f,u,v,height) {
    const x=(u+v)/2,r=(v-u)*.245;
    f.box(u,v,.31,2.09,floor,height,stone);
    f.relief(u,v,.04,1.05,floor,1.4,warm);
    f.relief(u,v,.09,1.05,7.57,8.18,ivory);
    f.bullseye(x,6.27,.22,r*.61);
    f.glazed(x-r,x+r,.21,1.52,4.93);
    f.glazed(x-r,x+r,.19,8.52,11.85);
    f.arch(x,.19,11.84,r,pane,warm,.22,light?5:8);
    f.panel(x-r-.16,x+r+.16,.115,4.82,5.13,ivory);
    f.panel(x-.089,x+.089,.12,1.54,4.91,warm);
    if(!light) f.panel(x-.084,x+.084,.11,8.54,12.45,warm);
  }
  function cornerFront(f,u,v,h) {
    u+=.51; v-=.51;
    const wing=(v-u)*.278;
    medallionBay(f,u,u+wing,h);
    medallionBay(f,v-wing,v,h);
    const a=u+wing,b=v-wing;
    f.box(a,b,.62,1.8,floor,h,stone);
    f.relief(a,b,.24,1.77,floor,1.45,warm);
    f.relief(a,b,.23,1.72,7.55,8.15,ivory);
    lights(f,(a+b)/2,.51,b-a-.85,8.37,9.6,7.51);
    // A continuous moulding spans the three adjoining bays.
    cornice(f,u,v,14);
    f.panel(a,b,.36,14.45,16.41,warm);
    if (!light) for(let i=0;i<6;i++) {
      const center=a+(i+.5)*(b-a)/6;
      f.panel(center-.35,center+.35,.25,14.79,15.91,stone);
    }
    cornice(f,u,v,h);
    if (!light) for(const x of [u+.47,a+.16,b-.16,v-.47]) {
      f.panel(x-.23,x+.23,.04,14.05,h-.93,ivory);
    }
  }

  // The corner pavilions have four-sided, rolled metal roofs topped by a
  // glazed square lantern. A rounded square section keeps their broad eaves.
  function pavilionRoof(part) {
    const [a,,b]=part.pts.map(local);
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2, y=part.height_m;
    const square=(rx,rz)=>[[x-rx,z-rz],[x+rx,z-rz],[x+rx,z+rz],[x-rx,z+rz]];
    const r=w-Math.abs(x)-.4, t=l-Math.abs(z)-.4;
    walls(square(r-.6,t-.6),deck-.2,y,stone,shade);
    // T-4576: the coved corner roofs broke twice on the way up; curve them through the
    // same four points (in metres on the pavilion's 6 m half-width), ribs and all.
    const profile=smoothProfile([[0,1],[1.8,.91],[3.21,.68],[3.85,.41]].map(([a,k])=>[a,k*6]),
      light?2:3).map(([a,q])=>[a,q/6]);
    for(let i=1;i<profile.length;i++) {
      const [a,k]=profile[i-1], [b,m]=profile[i];
      band(square(k*r,k*t),square(m*r,m*t),y+a,y+b,roof);
      if(!light) for(const sign of signs) for(const j of [-1,0,1]) {
        const start=(v,s,h)=>[(r+.08)*v*s,y+h,(t+.08)*sign*s];
        const u=j*.78;
        const rib=(v,s,h)=>{
          const [p,q,b]=start(v,s,h);
          return [x+p,q,z+b];
        };
        const p=rib(u-.025,k,a),q=rib(u+.025,k,a),b0=rib(u+.025,m,b),s=rib(u-.025,m,b);
        if(sign<0) face(rim,p,q,b0,s); else face(rim,s,b0,q,p);
        const turn=([a,h,b])=>[x+(b-z)*r/t,h,z+(a-x)*t/r];
        if(sign>0) face(rim,...[p,q,b0,s].map(turn));
        else face(rim,...[s,b0,q,p].map(turn));
      }
    }
    walls(square(2.99,3.4),y+3.82,y+5.36,stone,rim);
    const cap=square(3.43,3.81);
    peak(cap.map(u=>at(...u)),datum+y+5.31,at(x,z),datum+y+6.5,copper);
    for(const s of signs) {
      const f=front(x,z+s*3.42,-s,0);
      const other=front(x+s*3.02,z,0,s);
      for(const i of [-1,0,1]) {
        f.glazed(i*1.72-.6,i*1.72+.6,0,y+3.89,y+5.15);
        other.glazed(i*1.92-.6,i*1.92+.6,0,y+3.89,y+5.15);
      }
    }
    flag(x,z,y+6.37,6.5);
  }

  function flag(x,z,base,height) {
    mast(x,z,.078,base,base+height,shade);
    const tip=base+height;
    const f=front(x,z,.6,-.8);
    roofFlag(vertex,at(x,z),at(...f.uv(-4.53,-.54)),datum+tip-.29,2.21,light,
      {colors:['#a43d36',ivory],bands:13,canton:'#354766',split:.433});
  }
  function eagle(f,x,y,scale=1) {
    const pt=(u,h,d)=>f.p(x+scale*u,y+scale*h,1.16+d*scale);
    // T-4576. The bird was a seven-sided post with a six-sided post for a head and two flat
    // boards for wings. Turn the body, neck and head as one form, hook a beak on it, stand it
    // on two feathered legs with a tail behind, and build each raised wing from an arm bone
    // and overlapping flight feathers. The pose and the wings' outline are the earlier ones
    // (raised wings that read against the sky on the lagoon side); the modelling is a liberty.
    const n=light?6:12;
    const carve=(tint,...ps)=>face(tint,...ps.map(q=>pt(...q)));
    const turned=(rows,sides,color)=>turnedForm(carve,rows,sides,color);
    turned(light?[[0,.6,0,0,0],[0,.8,0,.3,.28],[0,1.4,-.06,.44,.42],[0,1.92,-.02,.26,.26],
      [0,2.25,-.06,.21,.26],[0,2.5,-.05,0,0]]:
      [[0,.6,0,0,0],[0,.68,0,.2,.18],[0,.82,0,.31,.29],[0,1.08,-.03,.41,.39],[0,1.4,-.06,.44,.42],
        [0,1.68,-.05,.39,.36],[0,1.9,-.02,.27,.27],[0,2.06,-.02,.2,.22],[0,2.16,-.05,.2,.25],
        [0,2.28,-.07,.21,.27],[0,2.4,-.06,.16,.21],[0,2.48,-.05,.08,.1],[0,2.5,-.05,0,0]],n,rim);
    // The hooked beak, forward of the head.
    const tip=pt(0,2.1,-.62);
    const jaw=[pt(-.08,2.3,-.3),pt(.08,2.3,-.3),pt(.06,2.17,-.3),pt(-.06,2.17,-.3)];
    for(let i=0;i<4;i++) face(warm,jaw[i],tip,jaw[(i+1)%4]);
    for(const s of signs) {
      // Feathered legs down to the ledge.
      turned([[s*.22,0,-.04,.11,.15],[s*.22,.3,0,.13,.13],[s*.2,.9,.02,.17,.17]],light?4:8,stone);
      if(light) {
        const a=pt(s*.1,.82,.1),b=pt(s*1.88,2.08,0),c=pt(s*2.58,3.98,.47),d=pt(s*.32,2.34,.11);
        face(rim,a,b,c,d);face(warm,d,c,b,a);
        continue;
      }
      // The arm of the wing (shoulder, wrist, tip), and the flight feathers hung from it to
      // the old trailing edge.
      const bone=[[s*.3,1.9,.1],[s*1.25,2.6,.12],[s*2.05,3.3,.3],[s*2.58,3.98,.47]];
      limbForm(carve,bone,[.2,.15,.1,.03],6,rim);
      featherWing(carve,bone,[[s*.1,.82,.1],[s*1.88,2.08,0],[s*2.58,3.98,.47]],9,[rim,warm],stone,s<0);
    }
    // The tail fans down behind the legs.
    const fan=[pt(-.2,.95,.3),pt(.2,.95,.3),pt(.42,.08,.52),pt(-.42,.08,.52)];
    face(stone,...fan);face(rim,...fan.slice().reverse());
  }

  function lagoonEntrance(f) {
    const span=longHalf-.23, r=5.41, y=14.58, h=24.3;
    f.box(-span+.19,span-.19,3.96,7.25,floor,h-.55,shadow,roof);
    f.box(-span,span,.19,6.19,floor,.13,warm);
    for(let i=-1;i<=1;i++) {
      const x=i*3.48;
      f.glazed(x-1.44,x+1.44,3.83,.73,7.16,true);
      f.glazed(x-1.44,x+1.44,3.81,8.11,y);
    }
    f.arch(0,3.92,y,r,black,shade,.18,light?10:16);
    f.panel(-r,r,3.68,7.16,8.1,rim);
    f.panel(-r,r,3.68,13.91,14.5,rim);
    const treads=Array.from({length:4},(_,i)=>[.18+i*.33,.18*(i+1)]);
    for (const [i,[z,h]] of treads.entries()) f.box(-r+i*.48,r-i*.48,z,3.69,floor,h,warm);
    const clear=r-3*.48;
    stair?.((x,z)=>at(...f.uv(x,z)),{left:-clear,right:clear,end:3.69,treads},2);
    for(const s of signs) {
      const u=s<0?-span:r, v=s<0?-r:span, mid=(u+v)/2;
      f.box(u,v,.41,5.96,floor,h-.24,stone);
      f.relief(u,v,.07,1.56,floor,1.28,warm);
      f.relief(u,v,.12,1.56,12.17,12.88,ivory);
      f.glazed(mid-1.9,mid+1.9,.34,1.57,7.19);
      f.panel(mid-.16,mid+.16,.2,1.54,7.27,ivory);
      f.bullseye(mid,9.79,.29,1.47);
      f.glazed(mid-1.85,mid+1.85,.31,14.36,18.35);
      f.arch(mid,.29,18.33,1.84,pane,rim,.24);
      f.panel(mid-.12,mid+.12,.19,14.27,19.99,ivory);
      for (const e of [u+.51,v-.51]) f.relief(e-.33,e+.33,.14,.67,1.3,h-1.31,ivory);
      f.box(u+.41,v-.41,.51,4.82,h,26.15,warm);
      if(!light) {
        f.box(u+.18,v-.18,.35,4.97,25.83,26.31,stone);
        f.box(mid-2.23,mid+2.23,.23,1.34,13.49,14.27,ivory);
        f.panel(mid-2.26,mid+2.26,.16,7.14,7.52,rim);
        for(const s of signs) {
          const a=mid+s*2.28;
          f.panel(a-.17,a+.17,.13,13.15,21.14,rim);
          f.panel(a-.14,a+.14,.12,1.42,7.1,rim);
        }
      }
      f.panel(u+.62,v-.62,.34,24.75,25.77,stone);
      eagle(f,mid,26.15);
    }
    const steps=light?10:20;
    const pt=(i,z,t=r)=>f.p(-t*Math.cos(pi*i/steps),y+t*Math.sin(pi*i/steps),z);
    for(let i=0;i<steps;i++) {
      face(i%2?shade:rim,pt(i+1,.47),pt(i,.47),pt(i,3.93),pt(i+1,3.93));
      const a=pt(i,.47),b=pt(i+1,.47);
      face(stone,a,b,[b[0],h,b[2]],[a[0],h,a[2]]);
    }
    f.arch(0,.28,y,r,null,ivory,.47,steps);
    f.box(-.45,.45,.12,.81,y+r-.36,y+r+.93,warm);
    f.box(-span+.11,span-.11,.31,6.42,21.26,h,stone);
    cornice(f,-span,span,22.67);
    f.panel(-span,span,.15,23.51,h,ivory);
    f.box(-1.23,1.23,.59,3.72,h,25.7,rim);
    if (!light) for(let i=-7;i<=7;i++) {
      const x=i*.79;
      f.panel(x-.19,x+.19,.28,22.84,23.33,warm);
    }
  }

  function towerlet(f,u) {
    const [x,z]=f.uv(u,2.49);
    f.box(u-2.31,u+2.31,.32,4.92,14.04,18.76,stone);
    f.bullseye(u,16.94,.16,1.19);
    f.box(u-2.31,u+2.31,.11,4.98,18.27,19.02,ivory);
    // Brooklyn Museum, north elevation. Each dark cupola rests on a
    // smaller square block and a bright lip above the circular light.
    f.box(u-1.39,u+1.39,1.1,3.88,19.02,19.73,warm);
    const n=light?8:12;
    const edge=ring(x,z,1.58,1.58,n), skirt=ring(x,z,1.44,1.44,n);
    const shoulder=ring(x,z,1.07,1.07,n), crown=ring(x,z,.53,.53,n);
    band(edge,skirt,19.69,19.99,ivory);
    band(skirt,shoulder,19.99,20.89,copper);
    band(shoulder,crown,20.89,21.34,copper);
    peak(crown.map(u=>at(...u)),datum+21.34,at(x,z),datum+21.48,roof);
    if(!light) for(let i=0;i<n;i+=2) {
      const a=2*pi*i/n;
      const rib=(r,h,d)=>[x+r*Math.cos(a)-d*Math.sin(a),h,z+r*Math.sin(a)+d*Math.cos(a)];
      face(ivory,rib(1.46,19.99,-.067),rib(1.46,19.99,.067),rib(1.09,20.89,.056),rib(1.09,20.89,-.056));
      face(ivory,rib(1.09,20.89,-.056),rib(1.09,20.89,.056),rib(.55,21.34,.04),rib(.55,21.34,-.04));
    }
    mast(x,z,.076,21.37,25.39,gold);
  }
  // T-4716. Open only the central light in the south front, through
  // both recessed backing walls. The high transom stays in its bay.
  function entranceWall(f,half,near,far,h,open,cap) {
    if(open) for(const [a,b] of [[-half,-1.46],[1.46,half]])
      f.box(a,b,near,far,floor,3.28,warm);
    f.box(-half,half,near,far,open?3.28:floor,h,warm,cap);
  }
  function shortFront(f,open) {
    const r=shortHalf-.26;
    entranceWall(f,r,1.72,6.38,16,open,roof);
    for(const s of signs) {
      const u=s<0?-r:6.21, v=s<0?-6.21:r;
      cornerFront(f,u,v,15.83);
      towerlet(f,s*(r-2.36));
      towerlet(f,s*8.11);
    }
    f.box(-6.21,6.21,.34,2.19,14.82,17.7,stone);
    f.glazed(-1.69,1.69,1.64,open?3.28:.36,5.47,true);
    f.glazed(-1.69,1.69,1.63,5.51,7.59);
    f.panel(-1.75,1.75,1.55,5.29,5.62,warm);
    for(const s of signs) {
      f.box(s*4.79-1.06,s*4.79+1.06,.38,1.9,floor,14.83,ivory);
      f.box(s*2.74-1.05,s*2.74+1.05,.36,1.89,floor,7.82,stone);
      f.panel(s*2.74-.77,s*2.74+.77,.31,1.07,7.24,warm);
      f.panel(s*2.74-.65,s*2.74+.65,.29,1.22,7.12,stone);
    }
    // Set the opening behind a barrel vault, leaving the ornamental
    // arch and the balcony above the doorway in front of its shadow.
    const steps=light?6:12, radius=3.65, spring=10.66;
    const vault=(i,d)=>f.p(radius*Math.cos(pi*i/steps),spring+radius*Math.sin(pi*i/steps),d);
    for(let i=0;i<steps;i++) {
      const a=vault(i,.33), b=vault(i+1,.33);
      face(i%2?warm:shade,a,b,vault(i+1,1.66),vault(i,1.66));
      face(stone,b,a,[a[0],14.82,a[2]],[b[0],14.82,b[2]]);
    }
    f.arch(0,.27,spring,radius,null,ivory,.31,steps);
    f.arch(0,1.65,spring,radius,black,shadow,.12,steps);
    f.panel(-radius,radius,1.65,7.83,spring,black);
    f.panel(-radius,radius,1.55,10.48,10.79,warm);
    f.box(-3.74,3.74,.18,1.75,7.56,8.1,rim);
    face(shade,f.p(-3.74,7.56,1.75),f.p(3.74,7.56,1.75),f.p(3.74,7.56,.18),f.p(-3.74,7.56,.18));
    for(const s of signs) {
      const x=s*radius;
      const a=s<0?.33:1.65, b=s<0?1.65:.33;
      face(shade,f.p(x,7.9,a),f.p(x,7.9,b),f.p(x,spring,b),f.p(x,spring,a));
      f.panel(x-.15,x+.15,.25,8,spring,ivory);
    }
    for (const s of signs) {
      const x=s*4.78;
      f.bullseye(x,5.09,.23,.79);
      f.glazed(x-.72,x+.72,.22,1.06,3.43);
      f.glazed(x-.73,x+.73,.22,8.26,11.47);
      f.arch(x,.21,11.47,.73,pane);
    }
    f.box(-6.42,6.42,.13,2.88,15.56,16.31,ivory);
    // The raised eagle divides two curved scrolls above a panelled attic.
    f.box(-6.26,6.26,.17,2.46,17.53,17.88,ivory);
    for(const s of signs) {
      const point=(i,y,d)=>f.p(s*(.49+3.47*i),y,d);
      const crest=(i,d,offset=0)=>point(i,19.4-1.54*i*i+offset,d);
      const n=light?3:6;
      for(let j=0;j<n;j++) {
        const a=(s<0?j+1:j)/n, b=a+s/n;
        face(warm,point(a,17.84,.49),point(b,17.84,.49),crest(b,.49),crest(a,.49));
        face(ivory,crest(a,.28),crest(b,.28),crest(b,.28,.27),crest(a,.28,.27));
        face(rim,crest(a,.28,.27),crest(b,.28,.27),crest(b,2.59,.27),crest(a,2.59,.27));
      }
      if(!light) {
        f.arch(s*.98,.24,19.03,.29,shade,ivory,.15,6,true);
        for(const x of [s*1.67,s*4.47]) {
          f.panel(x-1.16,x+1.16,.28,16.46,17.46,shade);
          f.panel(x-1.06,x+1.06,.24,16.59,17.4,stone);
        }
      }
    }
    f.box(-.55,.55,.1,2.86,17.59,19.82,rim);
    eagle(f,0,19.81,.77);
  }

  // At the original survey height the lantern is 55 px low in Werner’s
  // view. Keeping the western wall and camera fixed puts its foot and tip
  // near 50.8 and 61.2 m. See ELEVATIONS.md for the two control points.
  function rotunda() {
    const plan=drum.pts.map(local), count=plan.length;
    const scaled=k=>plan.map(([x,z])=>[x*k,z*k]);
    walls(plan,drum.base_m,31.109,stone);
    // Round-headed lights around the drum, below the projecting cornice.
    for(let i=0;i<count;i++) {
      const [x,z]=plan[i], [a,b]=plan[(i+1)%count];
      const len=Math.hypot(a-x,b-z);
      const f=front(x,z,(a-x)/len,(b-z)/len);
      f.relief(-.27,.28,-.46,.24,15.482,30.435,rim);
      for(const s of signs) {
        const center=len/2+s*1.19;
        f.glazed(center-.92,center+.92,-.075,16.557,26.686);
        f.arch(center,-.08,26.673,.92,pane,rim,.18,light?4:8);
        f.panel(center-.93,center+.93,-.1,25.157,25.501,ivory);
      }
      if(!light) {
        f.panel(.39,len-.39,-.18,28.919,29.429,shade);
        f.relief(-.39,.39,-.61,.3,28.271,29.346,ivory);
      }
    }
    walls(scaled(1.042),29.966,31.0,rim,ivory);
    const cap=50.8;
    // T-4576. Six straight courses broke the outline at every measured point (23 degrees at
    // two of them). Curve the shell through the same points, three courses (Light two) to a span,
    // above the upright copper band; the ribs follow. (Curved in metres on the 18.4 m radius.)
    const profile=[[30.972,1],...smoothProfile([[33.054,.995],[40.701,.909],[44.639,.812],[47.864,.622],
      [50.341,.402],[cap,.235]].map(([y,k])=>[y,k*18.4]),light?2:3).map(([y,r])=>[y,r/18.4])];
    for(let j=1;j<profile.length;j++) {
      const [y,r]=profile[j-1], [h,t]=profile[j];
      band(scaled(r),scaled(t),y,h,j===1?copper:drum.roof);
      for(const [x,z] of plan) {
        const rib=(u,w,k)=>[x*(k+.005)-z*u,w,z*(k+.005)+x*u];
        face(rim,rib(-.011,y,r),rib(.011,y,r),rib(.011,h,t),rib(-.011,h,t));
      }
    }
    // Gabled round vents span the joints between the ribs.
    for(let i=0;i<count;i++) {
      const [x,z]=plan[i], [a,b]=plan[(i+1)%count];
      const len=Math.hypot(a-x,b-z);
      const f=front((x+a)*.456,(z+b)*.456,(a-x)/len,(b-z)/len);
      f.box(-1.69,1.69,-.12,2.45,40.628,43.503,stone);
      f.bullseye(0,42.332,-.23,.88);
      if (!light) f.panel(-1.92,1.92,-.26,40.483,40.906,rim);
      face(warm,f.p(-1.94,43.467,-.18),f.p(1.94,43.467,-.18),f.p(0,45.376,-.18));
      if(!light) {
        const ridge=f.p(0,45.376,-.18), back=f.p(0,45.376,2.66);
        for(const s of signs) {
          const edge=f.p(1.94*s,43.467,-.18), rear=f.p(1.94*s,43.467,2.66);
          if(s>0) face(rim,ridge,edge,rear,back); else face(rim,back,rear,edge,ridge);
        }
      }
    }
    // A narrow colonnaded lantern crowns the dome.
    const upper=lantern.pts.map(local), n=upper.length, top=61.2;
    walls(scaled(.244),cap-.32,cap+.61,shade,ivory);
    walls(ring(0,0,2.29,2.29,n),cap+.52,top-2.78,pane);
    for(const [x,z] of upper) mast(x*.87,z*.87,.216,cap+.54,top-2.81,ivory,light?4:6);
    walls(upper,top-3.03,top-2.47,rim,ivory);
    const lower=ring(0,0,2.81,2.81,n), high=ring(0,0,1.98,1.98,n);
    band(lower,high,top-2.44,top-1.12,copper);
    peak(high.map(u=>at(...u)),datum+top-1.12,at(0,0),datum+top-.21,roof);
    mast(0,0,.17,top-.39,top,gold);
    flag(0,0,top-.05,7.05);
  }

  // The north and south entrances have arcaded connectors under small
  // triangular gables. The shorter return walls close behind their piers.
  function connector(f,u,v) {
    const step=(v-u)/6;
    f.box(u,v,.54,1.52,floor,11.19,stone);
    f.relief(u,v,.29,1.72,floor,1.33,warm);
    for(let j=0;j<6;j++) {
      const x=u+step*(j+.5), r=step*.36;
      f.glazed(x-r,x+r,.41,1.52,7.08);
      f.arch(x,.36,7.07,r,pane,ivory,.22);
      f.panel(x-r,x+r,.24,6.95,7.16,ivory);
    }
    f.panel(u,v,.43,10.05,10.48,rim);
    if (!light) {
      for (const s of signs) for(let i=0;i<4;i++) {
        const a=(u+v)/2+s*(2.13+i*1.04);
        const h=13.23-i*.53;
        f.panel(a-.29,a+.29,.43,11.19,h,pane);
        f.arch(a,.43,h,.29,pane,ivory,.09,4);
      }
    }
    const x=(u+v)/2;
    face(stone,f.p(u,11.18,.53),f.p(v,11.18,.53),f.p(x,15.17,.53));
    f.bullseye(x,12.91,.28,1.1);
    for(const s of signs) {
      const at=x+s*(v-u)/2;
      const a=f.p(at,11.18,.53),b=f.p(x,15.17,.53),c=f.p(x,15.17,4.57),d=f.p(at,11.18,4.57);
      if(s<0) face(roof,a,b,c,d);else face(roof,d,c,b,a);
    }
  }

  const west=front(-w,0,0,-1),eastFace=front(w,0,0,1);
  const south=front(0,-l,1,0),northFace=front(0,l,-1,0);
  const outer=17.24;
  // The four roofs meet over the centre with the same footprint as the
  // shell. Recess the core to keep it clear of the front lights.
  const core=[[-w+1.42,-l+1.46],[w-1.42,-l+1.46],[w-1.42,l-1.46],[-w+1.42,l-1.46]];
  walls(core,3.28,deck,shade,hall.roof);
  const base=[ [1.46,-l+1.46],...core.slice(1),core[0],[-1.46,-l+1.46] ];
  for(let i=1;i<base.length;i++) strip(at(...base[i-1]),at(...base[i]),bottom,datum+3.28,shade);
  for(const s of signs) {
    const side=s<0?west:eastFace, end=s<0?south:northFace;
    for(const k of signs) {
      const a=k<0?-l:l-outer,b=k<0?-w:w-outer;
      cornerFront(side,a,a+outer,corners[0].height_m);
      cornerFront(end,b,b+outer,corners[0].height_m);
      const u=k<0?-l+outer:longHalf,v=k<0?-longHalf:l-outer;
      gallery(side,u,v,4);
      const p=k<0?-w+outer:shortHalf, q=k<0?-shortHalf:w-outer;
      connector(end,p,q);
      for(const j of [1,3]) {
        const [x,z]=side.uv(u+(v-u)*j/4,.78);
        mast(x,z,.047,15.68,21.18,shade,4);
      }
    }
    const wide=front(s*longEnd,0,0,s), small=front(0,s*shortEnd,-s,0);
    wide.box(-longHalf+.25,longHalf-.25,5.74,7.58,floor,cross.height_m,warm,roof);
    entranceWall(small,shortHalf-.27,5.82,7.1,longHall.height_m,s<0,roof);
    if (!light) for (const k of signs) {
      const ret=front(k*shortHalf,s*shortEnd,0,k);
      ret.box(-s*k*2.52-2.16,-s*k*2.52+2.16,.22,.82,floor,14.12,stone);
      const center=-s*k*2.52;
      ret.glazed(center-.95,center+.95,.1,1.52,4.93);
      ret.glazed(center-.95,center+.95,.11,8.52,11.87);
      ret.arch(center,.11,11.86,.95,pane,ivory,.22,7);
      ret.bullseye(center,6.25,.12,.74);
      ret.bullseye(center,16.7,.09,1.14);
      for (const y of [1.04,7.58,13.46]) ret.relief(center-2.07,center+2.07,.03,.7,y,y+.38,ivory);
      const wideReturn=front(s*longEnd,k*longHalf,-k,0);
      const c=k*s*3.04;
      wideReturn.glazed(c-1.24,c+1.24,.09,1.52,6.65);
      wideReturn.bullseye(c,9.75,.13,1.13);
      wideReturn.glazed(c-1.21,c+1.21,.09,14.53,18.14);
      wideReturn.arch(c,.09,18.13,1.21,pane,ivory,.19,7);
      for (const y of [1.04,7.58,12.17,21.99]) wideReturn.relief(c-2.47,c+2.47,.03,.7,y,y+.47,ivory);
    }
    lagoonEntrance(wide);
    shortFront(small,s<0);
    if(s<0) postalGallery(record,datum,floor,small,shortEnd-l,{light,at,face,decks,walkEdges,vertex});
  }
  // Low roofs on the two intersecting halls behind the parapets.
  for (const s of signs) {
    const [south,north]=s===1?[13.6,l-1.1]:[1.1-l,-13.6];
    walls([[-shortHalf,south],[shortHalf,south],[shortHalf,north],[-shortHalf,north]],deck-.2,longHall.height_m-.1,rim,cross.roof);
    const [left,right]=s===1?[12.5,w-1.4]:[1.4-w,-12.5];
    walls([[left,-longHalf],[right,-longHalf],[right,longHalf],[left,longHalf]],deck-.2,cross.height_m-.16,rim,cross.roof);
    if (!light) for (const j of signs) {
      const x=j*16, z=s*34;
      for(let i=0;i<7;i++) {
        const d=z+(i-3)*4.6;
        walls([[x-3,d-2],[x+3,d-2],[x+3,d+2],[x-3,d+2]],15.86,16.14,shade,sash);
      }
    }
  }
  for(const part of corners) pavilionRoof(part);
  rotunda();
}
