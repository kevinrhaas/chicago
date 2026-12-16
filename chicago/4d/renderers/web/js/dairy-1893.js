// SPDX-License-Identifier: GPL-3.0-or-later
// Dairy Building, C. D. Arnold, Portfolio of Views (1893).
// The thirteen arches face southwest. The cafe turns the northwest
// corner and its five open bays continue back toward the lake.
export function drawDairy(record, datum, bottom, { light, vertex, strip, slab, stair }) {
  const hall=record.parts[0], [d,c,a,b]=hall.pts;
  const cream=hall.wall, lintel='#f5ecd9', masonry='#cfc7b6', joint='#bfb29c';
  const stone='#cabba5', ash='#a79882', trim='#eadbc0', tan='#b6a489';
  const interior='#554944', reveal='#7d7268', frame='#554740', shadow='#443936';
  const glazing='#9ca9ab', glass='#67787c', bright='#bcc5bf';
  const roofPaint='#b57351', flashing='#995b45', pipe='#5c5b54', iron='#494442';
  const signs=[-1,1], floor=bottom-datum;
  // Interpolate opposing edges independently. The registration is
  // trapezoidal, with less depth at the southeast end of the building.
  const span=58.5, depth=25.6;
  function at(x,z) {
    const u=x/span, v=z/depth;
    const coord=i=>(1-v)*((1-u)*a[i]+u*b[i])+v*((1-u)*c[i]+u*d[i]);
    return [coord(0),coord(1)];
  }
  const left=2.14, right=span-1, near=1.65, far=depth-1.24;
  const xBay=(right-left)/13, zBay=(far-near)/5;
  const eave=7.26, clerestory=10.9, roof=12.73;
  function face(color,p,q,r,s) {
    const put=([x,y,z])=>vertex(at(x,z),datum+y,color);
    put(p); put(q); put(r);
    if(s) { put(r); put(s); put(p); }
  }
  function walls(path,y,h,color,cap) {
    const pts=path.map(p=>at(...p));
    for(let i=0;i<pts.length;i++) strip(pts[i],pts[(i+1)%pts.length],datum+y,datum+h,color);
    if(cap) slab(pts,datum+h,cap);
  }
  const rect=(l,r,f,g)=>[[l,f],[r,f],[r,g],[l,g]];
  function flat(path,h,color) {
    const p=path.map(([x,z])=>[x,h,z]);
    face(color,p[0],p[3],p[2],p[1]);
  }
  function tube(x,z,r,y,h,color) {
    const n=light?4:7;
    walls(Array.from({length:n},(_,i)=>{
      const t=2*i*Math.PI/n;
      return [x+r*Math.cos(t),z+r*Math.sin(t)];
    }),y,h,color);
  }
  // Front coordinates advance to the viewer's right and into the wall.
  function front(x,z,dx,dz) {
    const uv=(u,t)=>[x+dx*u-dz*t,z+dz*u+dx*t];
    function p(u,h,t=0) {
      const [x,z]=uv(u,t);
      return [x,h,z];
    }
    function panel(u,v,y,h,color,t=0) {
      strip(at(...uv(u,t)),at(...uv(v,t)),datum+y,datum+h,color);
    }
    function box(l,r,f,b,y,h,color,cap=color) {
      walls([uv(l,f),uv(r,f),uv(r,b),uv(l,b)],y,h,color,cap);
    }
    function sash(u,v,y,h,t,door=false) {
      const a=at(...uv(u,t)),b=at(...uv(v,t));
      const l=(door?113:1)/256, r=l+109/256;
      const put=(pt,s,z)=>vertex(pt,datum+(z?h:y),door?'#d2bd9f':glazing,s,z);
      put(a,l,0);put(b,r,0);put(b,r,1);
      put(a,l,0);put(b,r,1);put(a,l,1);
    }
    return {uv,p,panel,box,sash};
  }

  function stairs(f,x,r,reach) {
    const y=.804, l=x-r, v=x+r;
    // The two compact service flights need enough run for a boot.
    const landing=Math.min(.49,reach-.78);
    const treads=[];
    f.box(l,v,-landing,.36,floor,y,ash,stone);
    for(let i=0;i<6;i++) {
      const low=-reach+(reach-landing)*i/6;
      const high=-reach+(reach-landing)*(i+1)/6;
      const h=y*(i+1)/6;
      f.box(l,v,low,high+.008,i?y*i/6-.003:floor,h,joint,trim);
      treads.push([low,h]);
    }
    stair?.((u,d)=>at(...f.uv(u,d)),{left:l,right:v,end:.25,treads});
    for(const sign of signs) {
      const a=x+r*sign, b=a+sign*.177;
      const u=Math.min(a,b), v=Math.max(a,b);
      f.box(u,v,-landing,.06,floor,y+.073,ash,stone);
      for (const i of [u,v]) {
        const p=f.p(i,floor,-reach),q=f.p(i,.096,-reach);
        const r=f.p(i,y+.073,-landing),s=f.p(i,floor,-landing);
        if (i===v) face(ash,p,s,r,q); else face(ash,p,q,r,s);
      }
      face(stone,f.p(u,.096,-reach),f.p(v,.096,-reach),f.p(v,y+.073,-landing),f.p(u,y+.073,-landing));
      f.panel(u,v,floor,.096,ash,-reach);
    }
  }
  function archedBay(f,x,bay,door) {
    const r=bay*.306, base=door ? .805 : 1.604;
    const spring=3.72-r-.12, jamb=.121, inset=.309;
    const steps=light?7:12;
    const p=(i,t,R=r)=>{
      const a=Math.PI*i/steps;
      return f.p(x-R*Math.cos(a),spring+R*Math.sin(a),t);
    };
    for(const s of signs) {
      const edge=x+s*r, u=s>0?edge:edge-jamb, v=s>0?edge+jamb:edge;
      f.box(u,v,-.055,inset,base,spring,lintel);
      if(!light) f.panel(edge-.04,edge+.04,spring-.058,spring+.042,trim,-.09);
    }
    // The reveal behind the stone arch shades the glazed transom.
    for(let i=0;i<steps;i++) {
      const a=p(i,-.053), b=p(i+1,-.053);
      const c=p(i+1,inset), d=p(i,inset);
      face(lintel,a,b,p(i+1,-.053,r+jamb),p(i,-.053,r+jamb));
      face(reveal,a,d,c,b);
      face(glass,f.p(x,spring,inset),c,d);
      if (!light) {
        const q=p(i,0,r+jamb), t=p(i+1,0,r+jamb);
        face(cream,p(i,-.053,r+jamb),p(i+1,-.053,r+jamb),t,q);
      }
    }
    // Fill the spandrels with flush plaster. The area below the opening
    // remains solid except where a pair of wooden doors reaches the sill.
    const edge=r+jamb;
    f.panel(x-bay/2,x-edge,floor,4.13,cream);
    f.panel(x+edge,x+bay/2,floor,4.13,cream);
    f.panel(x-edge,x+edge,floor,base,cream);
    for(let i=0;i<steps;i++) {
      const a=p(i,0,edge), b=p(i+1,0,edge);
      face(cream,a,b,[b[0],4.13,b[2]],[a[0],4.13,a[2]]);
    }
    f.box(x-edge-.042,x+edge+.042,-.094,.338,base-.106,base,door?ash:trim,lintel);
    f.panel(x-r,x+r,base,spring,shadow,inset+.012);
    const mid=.677;
    for(const s of signs) {
      const u=s>0?x+mid:x-r, v=s>0?x+r:x-mid;
      if(door) f.panel(u,v,base,spring,glass,inset);
      else f.sash(u,v,base,spring,inset);
      f.panel(u,v,2.149,2.194,trim,inset-.027);
      const a=s>0?x:x-mid, b=a+mid;
      if(door) {
        // Arnold's southwest view shows opaque panels across the bottom
        // of the paired doors and sidelights. The fanlights remain clear.
        const top=spring+.654, waist=1.604;
        f.panel(u,v,base,waist,stone,inset-.034);
        f.panel(a,b,base,top,trim,inset-.034);
        f.panel(a+.07,b-.07,waist,top-.067,glass,inset-.042);
        f.panel(a+.07,b-.07,base+.116,waist-.089,tan,inset-.044);
        if(!light) {
          f.panel(u+.046,v-.046,base+.128,waist-.089,tan,inset-.047);
          f.panel(u+.046,v-.046,waist-.143,waist-.089,ash,inset-.051);
          f.panel(u+.046,v-.046,base+.128,base+.154,trim,inset-.051);
          f.panel(u+.04,u+.071,base+.154,waist-.143,ash,inset-.051);
          f.panel(v-.07,v-.04,base+.154,waist-.143,trim,inset-.051);
          f.panel(a+.066,b-.066,top-.097,top-.067,reveal,inset-.044);
          f.panel(a+.066,a+.093,waist,top-.097,reveal,inset-.044);
          f.panel(u,v,waist-.061,waist+.033,trim,inset-.057);
          // Light catches the bottom edge of each recessed wood panel.
          f.panel(a+.078,b-.078,base+.117,base+.155,stone,inset-.049);
          f.panel(a+.078,b-.078,waist-.138,waist-.089,ash,inset-.049);
          f.panel(a+.076,a+.104,base+.156,waist-.138,ash,inset-.049);
          f.panel(b-.105,b-.076,base+.156,waist-.138,stone,inset-.049);
          const pull=x+s*.121;
          f.panel(pull-.024,pull+.024,1.488,1.592,iron,inset-.068);
        }
      } else {
        f.sash(a,b,base,spring+.654,inset-.034);
      }
      f.panel(x+s*mid-.047,x+s*mid+.047,base,spring+.665,trim,inset-.06);
      if(!light) f.panel(u-.024,u+.024,spring+.654,spring+r*.94,frame,inset-.044);
      if(door||!light) f.panel(a+.04,b-.04,2.137,2.195,trim,inset-.061);
    }
    f.panel(x-r,x+r,spring-.036,spring+.026,frame,inset-.025);
    f.panel(x-mid-.026,x+mid+.026,spring+.625,spring+.709,trim,inset-.092);
    f.panel(x-.039,x+.039,base,spring+.696,trim,inset-.107);
    if(!light) for(const j of [-3,-2,0,2,3]) {
      const u=x+j*mid/2, top=spring+Math.sqrt(r*r-(u-x)**2);
      const y=spring+(Math.abs(j)<2 ? .704 : .024);
      f.panel(u-.031,u+.031,y,top,frame,inset-.048);
    }
  }
  function upstairs(f,x,w) {
    const half=w*.347,l=x-half,r=x+half,y=4.667,h=6.146;
    // Arnold 58. At the café end the right jambs cast broad shadows.
    // Carry the opening back through the plaster to the three sash lights.
    const inset=.227;
    f.panel(x-w/2,l,4.13,6.528,cream);
    f.panel(r,x+w/2,4.13,6.528,cream);
    f.panel(l,r,4.13,y-.023,cream);
    f.panel(l,r,h+.039,6.528,cream);
    face(masonry,f.p(l,y-.023),f.p(l,y-.023,inset),f.p(l,h+.039,inset),f.p(l,h+.039));
    face(stone,f.p(r,y-.023,inset),f.p(r,y-.023),f.p(r,h+.039),f.p(r,h+.039,inset));
    face(reveal,f.p(l,h+.039,-.092),f.p(l,h+.039,inset),f.p(r,h+.039,inset),f.p(r,h+.039,-.092));
    f.panel(l,r,y-.023,h+.039,shadow,inset);
    f.panel(l,r,y,h,glass,inset-.057);
    for(let i=0;i<3;i++) {
      const a=l+i*2*half/3,b=a+2*half/3;
      f.sash(a+.027,b-.027,y+.011,h-.405,inset-.077);
      f.panel(a+.027,b-.027,h-.397,h-.022,glazing,inset-.082);
      if(i) f.panel(a-.037,a+.037,y,h,frame,inset-.101);
      if(!light) {
        // Small diamond transoms are clear on Arnold's western elevation.
        for(let j=0;j<2;j++) {
          const u=a+(b-a)*j/2,v=(a+b)/2+(b-a)*j/2;
          for(const s of signs) {
            const A=s<0?h-.413:h-.011, B=s<0?h-.011:h-.413;
            face(frame,f.p(u,A-.025,inset-.104),f.p(v,B-.025,inset-.104),f.p(v,B+.025,inset-.104),f.p(u,A+.025,inset-.104));
          }
        }
      }
    }
    f.panel(l,r,h-.431,h-.372,frame,inset-.119);
    f.box(l-.119,r+.119,-.183,inset,y-.188,y-.023,lintel);
    f.panel(l-.119,r+.119,h+.039,h+.141,lintel,-.092);
  }
  function balcony(f,x,w) {
    const l=x-w*.394,r=x+w*.394;
    // The first bay facing the camera has about thirty thin pale
    // uprights. Recess the railing and leave the cafe visible behind it.
    const n=light?16:30, half=light?.029:.019;
    f.box(l,r,-.067,.184,4.109,4.218,trim);
    f.box(l,r,.029,.145,4.982,5.053,tan,trim);
    for(let i=0;i<n;i++) {
      const u=l+(i+.5)*(r-l)/n;
      f.panel(u-half,u+half,4.218,4.982,light?tan:stone,.064);
      if(!light) {
        const back=f.p(u,4.218,.103),top=f.p(u,4.982,.103);
        face(frame,f.p(u+half,4.218,.064),back,top,f.p(u+half,4.982,.064));
        face(reveal,back,f.p(u-half,4.218,.064),f.p(u-half,4.982,.064),top);
      }
    }
    f.box(x-w/2,l,.001,.54,4.13,6.53,cream);
    f.box(r,x+w/2,.001,.54,4.13,6.53,cream);
    // Short angled shoulders at the head of each opening.
    for(const side of signs) {
      const u=side<0?l:r,v=u-side*.074;
      const a=f.p(u,6.14,.001), b=f.p(v,6.493,.001);
      const c=f.p(v,6.493,.54), d=f.p(u,6.14,.54);
      if(side<0) {
        face(cream,a,b,f.p(u,6.493,.001));
        face(masonry,a,d,c,b);
      } else {
        face(cream,b,a,f.p(u,6.493,.001));
        face(masonry,b,c,d,a);
      }
    }
  }
  function downpipe(f,u,short) {
    const [x,z]=f.uv(u,-.126);
    tube(x,z,.052,.06,6.572,pipe);
    const pt=(u0,y,t)=>f.p(u+u0,y,t);
    const knee=s=>pt(s*.054,6.491,-.173), eaves=s=>pt(s*.054,6.825,-.696);
    face(pipe,knee(-1),knee(1),eaves(1),eaves(-1));
    for (const s of signs) {
      const a=knee(s), b=eaves(s);
      const c=pt(s*.054,6.918,-.621), d=pt(s*.054,6.598,-.089);
      if (s<0) face(iron,a,b,c,d); else face(iron,d,c,b,a);
    }
    if(short) {
      // The four pipes on the short café front have a short branch
      // immediately below the gallery, visible against the spandrels.
      const a=pt(.015,3.463,-.154),b=pt(.091,3.419,-.154);
      const c=pt(.274,3.741,-.154),d=pt(.198,3.785,-.154);
      face(pipe,a,b,c,d);
      if(!light) {
        const l=pt(.015,3.463,-.085),r=pt(.091,3.419,-.085);
        const v=pt(.274,3.741,-.085),w=pt(.198,3.785,-.085);
        face(iron,b,r,v,c);
        face(pipe,l,a,d,w);
        face(shadow,d,c,v,w);
      }
    }
    if(!light) for(const h of [.61,3.88,6.471]) tube(x,z,.071,h,h+.058,iron);
  }

  // The south projection on p. 503 of the Official Directory has two
  // clipped corners facing the opening. Hassam shows its tall arch.
  // Sink the doorway into the hall to keep the porch inside the survey.
  function serviceEnd(f) {
    const center=zBay*2.5, r=1.82, spring=3.44;
    const front=-.844, jamb=-.219, back=1.1;
    for(const s of signs) {
      const x=center+s*2*zBay;
      archedBay(f,x,zBay,true);
      stairs(f,x,zBay*.301,.927);
      upstairs(f,x,zBay);
      const edge=center+s*(1.5*zBay-.019), mid=center+s*r;
      const a=Math.min(edge,mid), b=Math.max(edge,mid);
      const inside=center+s*1.34;
      const wing=[
        f.uv(mid,front),f.uv(edge,front),f.uv(edge,.061),f.uv(inside,.061),f.uv(inside,jamb),
      ];
      if (s<0) wing.reverse();
      walls(wing,floor,spring,cream);
      f.box(a,b,front,.06,spring,5.751,cream);
      const win=center+s*4.05;
      f.box(win-.95,win+.95,front-.068,front+.024,1.78,3.47,lintel);
      f.sash(win-.84,win+.84,1.872,3.367,front-.081);
      f.panel(win-.036,win+.036,1.891,3.39,frame,front-.096);
      const l=Math.min(center,inside), h=Math.max(center,inside);
      f.sash(l,h,.061,3.143,back-.03,true);
      const d=f.p(inside,floor,0),e=f.p(inside,floor,back);
      const k=f.p(inside,spring,back),g=f.p(inside,spring,0);
      if(s>0) face(reveal,d,g,k,e); else face(reveal,e,k,g,d);
    }
    const steps=light?8:16;
    const point=(i,t,R=r)=>f.p(center-R*Math.cos(Math.PI*i/steps),spring+R*Math.sin(Math.PI*i/steps),t);
    for(let i=0;i<steps;i++) {
      const a=point(i,front), b=point(i+1,front);
      const c=point(i+1,back),d=point(i,back);
      face(reveal,a,d,c,b);
      face(cream,a,b,[b[0],5.751,b[2]],[a[0],5.751,a[2]]);
      face(lintel,point(i,front-.041),point(i+1,front-.041),point(i+1,front-.041,r+.157),point(i,front-.041,r+.157));
    }
    f.panel(center-r,center+r,.02,spring+r,reveal,back);
    f.box(zBay,4*zBay,front-.058,.13,5.721,5.936,lintel);
    f.panel(zBay,4*zBay,5.817,6.535,cream);
    f.panel(center-r,center+r,.002,.188,stone,back-.042);
    f.panel(center-r,center+r,3.081,3.401,frame,back-.075);
    f.panel(center-.058,center+.058,.102,3.174,trim,back-.083);
    for (const s of signs) {
      const x=center+s*4.05;
      f.panel(x-.9,x+.9,2.529,2.597,trim,front-.108);
      f.box(x-1.02,x+1.02,front-.119,front+.039,1.687,1.828,trim);
      f.box(x-1.047,x+1.047,front-.11,front+.044,3.417,3.55,trim);
      f.panel(x-2.165,x+2.165,.171,.34,stone,front-.048);
      if (!light) {
        const u=center+s*.67;
        f.panel(u-.495,u+.495,.234,1.255,tan,back-.117);
        f.panel(u-.384,u+.384,.327,1.147,stone,back-.124);
        f.panel(u-.589,u+.589,1.262,1.387,trim,back-.12);
        f.panel(u-.039,u+.039,1.371,3.099,trim,back-.122);
        f.panel(u-.581,u+.581,2.193,2.274,trim,back-.125);
      }
    }
    if (!light) for (let n=-4;n<=4;n++) {
      const u=n*.319;
      f.panel(center+u-.034,center+u+.034,3.396,spring+Math.sqrt(r*r-u*u),frame,back-.05);
    }
    face(roofPaint,f.p(zBay,5.936,front-.06),f.p(4*zBay,5.936,front-.06),
      f.p(4*zBay-.161,6.325,-.054),f.p(zBay+.161,6.325,-.054));
  }

  function facade(f,count,bay,turn) {
    for(let i=0;i<count;i++) {
      const x=(i+.5)*bay;
      const short=count===5;
      const door=short?i%2===0:i%2===1;
      archedBay(f,x,bay,door);
      if(short?door:i===3||i===9) stairs(f,x,bay*.299,short ? 1.995 : (turn ? 1.546 : 1.195));
      const open=short?turn:turn?i<2:i>=count-2;
      if(open) balcony(f,x,bay);
      else upstairs(f,x,bay);
      if(i>0 && (short || i%2===1)) downpipe(f,i*bay,short);
    }
    f.panel(0,count*bay,.087,.237,masonry,-.013);
    f.panel(0,count*bay,.485,.538,joint,-.024);
    f.panel(0,count*bay,4.096,4.158,stone,-.025);
  }

  facade(front(left,near,1,0),13,xBay,true);
  facade(front(right,far,-1,0),13,xBay,false);
  facade(front(left,far,0,-1),5,zBay,true);
  serviceEnd(front(right,near,0,1));

  // Recessed cafe wall and a continuous ceiling beyond the railing.
  const galleryEnd=left+2*xBay;
  const perimeter=rect(left,right,near,far);
  slab(perimeter.map(p=>at(...p)),datum+4.14,ash);
  flat(perimeter,6.498,interior);
  const gallery=front(galleryEnd,far,0,-1);
  gallery.panel(0,zBay*5,4.14,6.548,reveal);
  for(let j=0;j<5;j++) {
    const x=(j+.5)*zBay;
    gallery.sash(x-1.29,x+1.29,j%2===0?4.187:4.773,6.19,-.073,j%2===0);
    gallery.panel(x-.055,x+.055,4.189,6.206,frame,-.122);
    if(!light) gallery.box(x-1.36,x+1.36,-.192,.009,6.21,6.288,stone);
  }
  for (let i=1;i<5;i++) {
    const z=near+i*zBay;
    walls(rect(left+.34,galleryEnd-.04,z-.076,z+.076),6.222,6.47,interior,frame);
    if (!light) {
      const q=galleryEnd-.79;
      walls(rect(q-.07,q+.07,z-.094,z+.094),4.122,6.26,reveal);
      walls(rect(q-.134,q+.134,z-.133,z+.133),4.122,4.43,stone);
    }
  }
  for(const s of signs) {
    const z=s===1?near+2.92:far-2.92;
    walls(rect(left+.45,galleryEnd,z-.107,z+.107),6.324,6.547,frame);
    walls(rect(galleryEnd-.92,galleryEnd-.69,z-.115,z+.115),4.111,6.419,frame);
  }

  // Hipped sheet-metal roof with deep boxed eaves and a raised lantern.
  const curb=rect(11.45,span-11.45,9.38,depth-9.38);
  const outside=rect(left-.87,right+.87,near-.89,far+.89);
  const band=(margin,y,h,color) => {
    const path=rect(left-margin,right+margin,near-margin,far+margin);
    walls(path,y,h,color);
    flat(path,y,color);
  };
  band(.09,6.518,6.686,trim);
  band(.21,6.672,6.814,masonry);
  band(.76,6.807,6.971,cream);
  band(.856,6.961,7.104,joint);
  band(.879,7.077,eave,lintel);
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    const a=outside[i], b=outside[j], c=curb[j], d=curb[i];
    const atEdge=(u,t,lift=0)=>{
      const k=n=>(1-t)*(a[n]*(1-u)+b[n]*u)+t*(d[n]*(1-u)+c[n]*u);
      return [k(0),eave+(clerestory-eave)*t+lift,k(1)];
    };
    face(roofPaint,atEdge(0,0),atEdge(1,0),atEdge(1,1),atEdge(0,1));
    const seams=light?0:i%2?17:41;
    for(let n=0;n<seams;n++) {
      const u=(n+.5)/seams,w=.026/seams;
      face(flashing,atEdge(u-w,0,.034),atEdge(u+w,0,.034),atEdge(u+w,1,.034),atEdge(u-w,1,.034));
    }
    if(!light && i%2===0) {
      // The offset leader at the foot of the clerestory collects the
      // downspouts above, visible as dark lines against the pale pitch.
      for(let n=0;n<6;n++) {
        const u=(n+.05)/5.2;
        face(pipe,atEdge(u-.0017,.884,.067),atEdge(u+.0017,.884,.067),atEdge(u+.0017,1,.067),atEdge(u-.0017,1,.067));
      }
      face(pipe,atEdge(.014,.877,.061),atEdge(.962,.877,.061),atEdge(.962,.899,.061),atEdge(.014,.899,.061));
    }
  }

  function roofLights(f,w,groups) {
    const n=groups.reduce((a,b)=>a+b,0), pitch=(w-1.04)/n;
    let k=0;
    for(const group of groups) {
      const u=.52+k*pitch,v=u+pitch*group;
      f.panel(u,v,10.958,12.212,frame,-.036);
      f.panel(u+.072,v-.072,10.988,12.144,bright,-.058);
      f.panel(u,v,11.603,11.653,pipe,-.079);
      for (let j=0;j<group;j++) {
        const x=u+j*pitch;
        if(!light) f.panel(x+pitch*.5-.024,x+pitch*.5+.024,10.996,12.171,pipe,-.083);
        if(j) f.panel(x-.047,x+.047,10.93,12.19,frame,-.102);
      }
      if(k) {
        f.box(u-.088,u+.088,-.153,.12,10.924,12.411,stone);
        if(!light && k%2===0) {
          const [a,b]=f.uv(u,-.195);
          tube(a,b,.041,10.916,12.438,pipe);
        }
      }
      k+=group;
    }
    f.panel(0,w,10.903,11,cream,-.072);
  }
  walls(curb,clerestory-.075,12.406,masonry);
  const groups=[2,3,3,3,3,3,3,3,2];
  roofLights(front(11.45,9.38,1,0),span-22.9,groups);
  roofLights(front(span-11.45,depth-9.38,-1,0),span-22.9,groups);
  roofLights(front(11.45,depth-9.38,0,-1),depth-18.76,[2,2,2]);
  roofLights(front(span-11.45,9.38,0,1),depth-18.76,[2,2,2]);
  const rim=rect(11.09,span-11.09,9.024,depth-9.024);
  flat(rim,12.351,reveal);
  walls(rim,12.351,12.536,stone);
  const cap=rect(10.945,span-10.945,8.876,depth-8.876);
  walls(cap,12.519,roof,trim,flashing);
  flat(cap,12.519,joint);
  for(const x of [15.39,span-14.85]) {
    tube(x,depth/2,.054,roof-.09,18.32,pipe);
    tube(x,depth/2,.102,roof-.024,13.183,stone);
  }
}
