// SPDX-License-Identifier: GPL-3.0-or-later
// George B. Post's Manufactures and Liberal Arts Building. Official Views
// plates 1–3, 5, 21 and 56, and Flinn, Official Guide (1893), pp. 91–93.
// A face runs counterclockwise round the mapped plan. Positive z goes in.
export function drawManufactures(record,datum,bottom,{light,strip,vertex,slab}) {
  const [hall,nave,nw,ne,sw,se,north,south,west,east]=record.parts;
  const wall=hall.wall, cap=hall.height_m, low=bottom-datum;
  const trim='#fff5e3', stone='#dfd2bc', sill='#c4b69e', shadow='#938674';
  const recess='#514941', dark='#28292b', sash='#97a39e', metal='#5a615d';
  const {cos,sin,PI}=Math;
  const sides=[-1,1];
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const blend=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];

  function frame(a,b) {
    const length=len(a,b);
    const c=(b[0]-a[0])/length, s=(b[1]-a[1])/length;
    const xy=(x,z)=>[a[0]+x*c-z*s,a[1]+x*s+z*c];
    function point([x,y,z],color,u,v) { vertex(xy(x,z),datum+y,color,u,v); }
    function face(color,p,q,r,t) {
      point(p,color); point(q,color); point(r,color);
      if (t) { point(p,color); point(r,color); point(t,color); }
    }
    function panel(l,r,z,y,h,color) {
      strip(xy(l,z),xy(r,z),datum+y,datum+h,color);
    }
    function band(l,r,z,back,y,h,color) {
      panel(l,r,z,y,h,color);
      face(color,[l,y,back],[r,y,back],[r,y,z],[l,y,z]);
      face(color,[l,h,z],[r,h,z],[r,h,back],[l,h,back]);
    }
    function block(l,r,z,back,y,h,color) {
      band(l,r,z,back,y,h,color);
      strip(xy(l,back),xy(l,z),datum+y,datum+h,color);
      strip(xy(r,z),xy(r,back),datum+y,datum+h,color);
    }
    // The shared district atlas carries the glazing bars and door panels.
    function window(l,r,z,y,h,door=false,tint=sash) {
      const u=(door?113:1)/256,v=u+109/256;
      const p=[l,y,z],q=[r,y,z],a=[r,h,z],b=[l,h,z];
      point(p,tint,u,0); point(q,tint,v,0); point(a,tint,v,1);
      point(p,tint,u,0); point(a,tint,v,1); point(b,tint,u,1);
    }
    function post(x,z,y,h,r,t,color,n) {
      const at=(i,w)=>xy(x+w*cos(2*PI*i/n),z+w*sin(2*PI*i/n));
      for (let i=0;i<n;i++) {
        strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,t),at(i,t));
      }
    }
    // The opening has a barrel soffit, with the fanlight at the back.
    // The front arch and its spandrels follow exactly the same chords.
    function arch(x,r,y,rise,head,z,back,n,portal=false) {
      const width=portal ? .62 : .24;
      const at=(a,d,k=0)=>[x-(r+k)*cos(a),y+(rise+k)*sin(a),d];
      for (let j=0;j<n;j++) {
        const a=PI*j/n,b=PI*(j+1)/n;
        const p=at(a,z),q=at(b,z),u=at(a,back),v=at(b,back);
        const f=at(a,z,width),t=at(b,z,width);
        if (!light || portal) {
          face(trim,p,q,t,f);
          face(wall,f,t,[t[0],head,z],[f[0],head,z]);
          face(portal?stone:shadow,p,u,v,q);
        } else face(wall,p,q,[q[0],head,z],[p[0],head,z]);
        if (portal && !light) {
          const aa=a+(b-a)*.095, bb=b-(b-a)*.095;
          for (let k=0;k<3;k++) {
            const d=z+(back-z)*(k+.105)/3,e=z+(back-z)*(k+.897)/3;
            face(k%2?sill:shadow,at(aa,d,-.047),at(aa,e,-.047),at(bb,e,-.047),at(bb,d,-.047));
          }
        }
      }
    }
    return {length,xy,point,face,panel,band,block,window,post,arch};
  }

  // The west and south photographs show a segmental ground arcade under
  // taller half-round windows. The large opening is split in three lights.
  function arcade(a,b,count) {
    const {length,panel,band,face,window,arch}=frame(a,b);
    const z=2.2, back=light?2.26:3.055;
    const pitch=length/count, r=pitch*.383, spring=12.956;
    const head=16.39, crown=cap-1.06;
    panel(0,length,z,head,crown,wall);
    panel(0,length,z,5.483,7.128,wall);
    band(0,length,z-.411,z+.114,crown-.446,crown,trim);
    panel(0,length,z-.272,crown,cap,stone);
    panel(0,length,z-.213,6.072,6.354,trim);
    if (!light) {
      panel(0,length,z-.191,head,head+.257,stone);
      panel(0,length,z-.182,crown-.579,crown-.399,shadow);
      band(0,length,z-.38,z+.122,cap-.173,cap,trim);
    }
    for (let j=0;j<count;j++) {
      const x=(j+.5)*pitch, l=x-r, t=x+r, k=j*pitch;
      const edge=light?r:r+.24;
      panel(k,x-edge,z,low,head,wall);
      panel(x+edge,k+pitch,z,low,head,wall);
      if (!light) {
        for (const d of sides) {
          const u=x+d*r;
          panel(Math.min(u,u+d*.24),Math.max(u,u+d*.24),z,low,5.483,trim);
          panel(Math.min(u,u+d*.24),Math.max(u,u+d*.24),z,7.128,spring,trim);
          const front=d<0?z:back, rear=d<0?back:z;
          face(stone,[u,7.128,front],[u,7.128,rear],[u,spring,rear],[u,spring,front]);
          face(shadow,[u,low,d<0?z:5.82],[u,low,d<0?5.82:z],[u,4.57,d<0?5.82:z],[u,4.57,d<0?z:5.82]);
        }
      }
      // Window plane continues behind the arch. The masonry masks the
      // upper corners. A horizontal rail crosses it at the spring line.
      window(l,t,back,7.128,spring+r);
      arch(x,r,spring,r,head,z,back,light?4:6);
      panel(l,t,z-.052,spring-.073,spring+.084,trim);
      if (!light) {
        for (const d of sides) panel(x+d*r/3-.061,x+d*r/3+.061,back-.061,7.128,spring+.915*r,stone);
        face(trim,[x-.178,spring+r-.137,z-.064],[x+.178,spring+r-.137,z-.064],
          [x+.277,spring+r+.513,z-.064],[x-.277,spring+r+.513,z-.064]);
      }
      // Recess the ground arcade. Its shallow arch has a broader radius
      // than the round head above. A pier remains at every bay boundary.
      const depth=light?2.284:5.82;
      panel(l,t,depth,low,5.53,dark);
      if (!light) {
        window(l+.231,t-.231,depth-.045,.14,4.31,true,'#685e50');
      }
      const arcs=light?2:6;
      for (let i=0;i<arcs;i++) {
        const at=(j,d)=>[l+2*r*j/arcs,4.57+2.3*(j/arcs)*(1-j/arcs),d];
        const a=at(i,z),b=at(i+1,z);
        face(wall,a,b,[b[0],5.483,z],[a[0],5.483,z]);
        if (!light) face(shadow,a,at(i,depth),at(i+1,depth),b);
      }
      if (j && !light) {
        panel(k-.511,k+.511,z-.292,crown+.08,cap-.117,trim);
        panel(k-.621,k+.621,z-.105,low,.581,stone);
        panel(k-.743,k+.743,z-.128,spring-.305,spring+.056,stone);
        face(stone,[k,14.583,z-.075],[k+.556,15.313,z-.075],[k,16.045,z-.075],[k-.556,15.313,z-.075]);
      }
      if (!light) {
        // Shallow diamond relief along the openwork parapet.
        for (let i=0;i<5;i++) {
          const u=k+pitch*(i+.5)/5;
          face(sill,[u,crown+.131,z-.31],[u+.281,crown+.47,z-.31],
            [u,crown+.807,z-.31],[u-.281,crown+.47,z-.31]);
        }
      }
      if (j && (!light || j%2===1)) {
        // Roof-line urns and the narrow forked pennants of plate 5.
        const u=cap+1.174;
        panel(k-.413,k+.413,z-.31,crown,u-.965,trim);
        face(trim,[k-.189,u-.965,z],[k+.189,u-.965,z],[k+.53,u-.33,z],[k-.53,u-.33,z]);
        face(stone,[k-.53,u-.33,z],[k+.53,u-.33,z],[k+.151,u,z],[k-.151,u,z]);
        panel(k-.057,k+.057,z,u,u+4.45,metal);
        face(metal,[k,u+3.526,z],[k+2.633,u+3.144,z],[k,u+4.32,z]);
      }
    }
  }

  // Four great portals. The 40 by 80 ft main opening, smaller side
  // entrances and two pairs of shafts repeat on each face. A corner has
  // a single vaulted entrance on each of its two street elevations.
  function portal(f,x,r,h,corner,side=false) {
    const {face,panel,window,arch}=f;
    const z=1.73, back=corner?4.76:side?4.12:9.42;
    const y=h-r, head=h+1.12;
    const l=x-r,t=x+r;
    arch(x,r,y,r,head,z,back,light?6:side?8:12,!light && !side);
    panel(l,t,back,low,h+.039,side?recess:dark);
    face(sill,[l,low,z],[l,low,back],[l,y,back],[l,y,z]);
    face(sill,[t,low,back],[t,low,z],[t,y,z],[t,y,back]);
    face(stone,[l,.024,z],[t,.024,z],[t,.024,back],[l,.024,back]);
    for (const d of sides) {
      const u=x+d*r;
      panel(u-.09,u+.09,z-.167,.06,y,trim);
      panel(u-.31,u+.31,z-.185,y-.493,y,stone);
    }
    if (!side) {
      const n=corner?2:3;
      for (let i=0;i<n;i++) {
        const a=l+2*r*i/n, b=l+2*r*(i+1)/n;
        window(a+.162,b-.162,back-.124,.18,5.31,true,'#947658');
        window(a+.162,b-.162,back-.124,5.79,y-.985);
        if (i) panel(a-.157,a+.157,back-.246,.13,y-.975,stone);
      }
      panel(l,t,back-.23,5.312,5.791,sill);
      panel(l,t,back-.23,y-.99,y-.726,sill);
    } else {
      window(l+.349,t-.349,back-.078,.185,5.442,true,'#947658');
      window(l+.349,t-.349,back-.078,5.963,y-.49);
    }
    if (!light && !side) {
      // Painted lunette behind the coffered soffit, seen in plate 5.
      const at=a=>[x-r*.913*cos(a),y+r*.913*sin(a),back-.102];
      for (let i=0;i<10;i++) {
        face(i%2?'#726042':'#635341',[x,y,back-.102],at((i+1)*PI/10),at(i*PI/10));
      }
      for (const d of sides) {
        const a=x+d*(r-.11), b=x+d*(r-2.472);
        const relief=(u,v)=>[u,h+v,z-.102];
        const p=relief(a,.48), q=relief(b,.481), s=relief(a,-1.24);
        if (d>0) face(sill,p,q,s);
        else face(sill,p,s,q);
      }
      face(trim,[x-.32,h-.162,z-.116],[x+.32,h-.162,z-.116],
        [x+.535,h+.949,z-.116],[x-.535,h+.949,z-.116]);
    }
  }

  function shaft(f,x,corner) {
    const {post,panel,block,face}=f;
    const z=1.229, foot=corner?4.014:5.924, top=corner?18.97:25.48;
    const r=corner ? .756 : .909, n=light?5:10;
    block(x-r-.229,x+r+.229,.164,1.983,low,foot,sill);
    post(x,z,foot,top-1.22,r,r*.872,trim,n);
    post(x,z,top-1.22,top,r*.821,r*1.241,stone,n);
    panel(x-1.08,x+1.08,.041,foot-.455,foot,trim);
    panel(x-1.098,x+1.098,.059,top-.198,top,trim);
    if (!light) {
      post(x,z,foot,foot+.293,r*1.23,r*1.16,stone,8);
      panel(x-.764,x+.764,.141,.761,foot-.646,stone);
      // A folded leaf and scalloped tips pick out each Corinthian bell.
      for (let j=-2;j<=2;j++) {
        const a=j*.516;
        const v=(b,h,k)=>[x+k*r*sin(a+b),top+h,z-k*r*cos(a+b)];
        face(trim,v(0,-1.074,.927),v(.205,-.374,1.169),v(0,-.166,1.285),v(-.205,-.374,1.169));
      }
    }
  }

  function finial(f,x,top,corner,index) {
    const {post,panel,face}=f;
    const y=top-(corner?2.046:5.434), z=1.38;
    if (corner) {
      post(x,z,y,top-.663,.36,.743,trim,light?4:6);
      post(x,z,top-.663,top,.743,.117,stone,light?4:6);
    } else {
      // High relief eagles with upright wings against the attic.
      panel(x-1.291,x+1.291,.382,y-.873,y+.45,stone);
      post(x,z,y-.027,y+1.293,.439,.898,trim,5);
      post(x,z,y+1.293,y+2.123,.898,.27,trim,5);
      for (const d of sides) {
        const p=(dx,h,dz)=>[x+d*dx,y+h,z+dz];
        const a=p(.172,.85,-.217), b=p(1.37,2.714,-.588);
        const c=p(1.83,4.709,-.167), t=p(.283,2.63,-.642);
        if (d>0) face(trim,a,b,c,t);
        else face(trim,a,t,c,b);
        if (!light) for (let i=0;i<4;i++) {
          const q=p(.392+.221*i,1.455+.331*i,-.695);
          const r=p(1.141+.167*i,3.118+.482*i,-.744);
          const s=p(.328+.219*i,2.258+.218*i,-.721);
          if (d>0) face(stone,q,r,s);
          else face(stone,q,s,r);
        }
      }
    }
    const h=top+(corner?8.77:6.965);
    post(x,z,corner?top:y+1.077,h,.081,.062,metal,light?3:4);
    // Short strips, folded about the pole and turned into the prevailing
    // wind. Keep fabric within the plan even on the last bay.
    const dir=index<2?1:-1;
    const flag=(l,r,a,b,c)=>{
      const wave=u=>u===0?z:z+u*.211;
      const at=(u,v)=>[x+dir*u,h-v-.18*sin(u*1.97),wave(u)];
      const p=at(l,b),q=at(r,b),s=at(r,a),t=at(l,a);
      face(c,p,q,s,t); face(c,t,s,q,p);
    };
    const tint=index%2?'#79433b':'#415769';
    flag(0,4.73,.042,2.32,tint);
    if (!light) {
      const point=(u,v)=>[x+dir*u,h-v-.18*sin(u*1.97),z+u*.211-.051];
      const a=point(0,1.419),b=point(4.73,1.419),c=point(4.73,.927),d=point(0,.927);
      if (dir>0) face(trim,a,b,c,d);
      else face(trim,a,d,c,b);
    }
  }

  function pavilionFace(a,b,top,corner) {
    const f=frame(a,b);
    const {panel,band,face,length}=f, mid=length/2, z=1.73;
    const attic=top-(corner?2.046:5.434);
    const ledge=corner?22.61:27.8, h=corner?17.446:24.384;
    const center=corner?5.116:6.096;
    const offset=(mid+9.084)*.5;
    const open=corner?[[mid,center,h]]:[
      [mid-offset,2.507,14.394],[mid,center,h],[mid+offset,2.507,14.394],
    ];
    let start=0;
    for (const [x,r,high] of open) {
      const side=x!==mid, spring=high-r;
      const edge=r+(light ? 0 : side ? .24 : .62);
      const end=x-edge;
      panel(start,end,z,low,h+1.12,wall);
      if (edge>r) {
        panel(end,x-r,z,low,spring,wall);
        panel(x+r,x+edge,z,low,spring,wall);
      }
      portal(f,x,r,high,corner,side);
      if (side) {
        panel(end,x+edge,z,high+1.12,h+1.12,wall);
        panel(end,x+edge,z-.127,high+1.871,h-1.783,sill);
        panel(end+.292,x+edge-.292,z-.173,high+2.23,h-2.123,stone);
        if (!light) {
          for (let i=0;i<4;i++) {
            const y=high+3.682+i*.83;
            panel(x-1.781,x+1.781,z-.201,y,y+.168,sill);
          }
        }
      }
      start=x+edge;
    }
    panel(start,length,z,low,h+1.12,wall);
    panel(0,length,z,h+1.12,ledge,wall);
    panel(0,length,.574,ledge,attic,wall);
    const list=corner?[1.36,3.431,length-3.431,length-1.36]:
      [mid-2*offset+8.5,mid-8.39,mid+8.39,mid+2*offset-8.5];
    for (let i=0;i<4;i++) {
      const x=list[i];
      shaft(f,x,corner);
      if (corner && (i===1 || i===2)) continue;
      panel(x-1.188,x+1.188,.336,ledge,attic,stone);
      if (!light) panel(x-.976,x+.976,.224,ledge+.412,attic-.512,wall);
      finial(f,x,top,corner,i);
    }
    panel(0,length,.694,ledge-.899,ledge-.611,shadow);
    band(0,length,.066,z,ledge-.53,ledge,trim);
    band(0,length,.038,1.092,attic-.313,attic,trim);
    if (!light) {
      panel(0,length,1.329,ledge-1.46,ledge-1.168,stone);
      panel(.451,length-.451,.422,ledge+.758,ledge+1.024,sill);
      panel(.451,length-.451,.443,attic-1.36,attic-1.131,stone);
      const count=corner?20:34;
      for (let i=0;i<count;i++) {
        const x=length*(i+.5)/count;
        panel(x-.164,x+.164,.448,ledge-.884,ledge-.488,trim);
      }
    }
    // Close the head above the vestibule without laying the low gallery
    // slab across the inside of the 80-foot arch.
    if (!corner) face(sill,[0,ledge,1.73],[0,ledge,9.52],[length,ledge,9.52],[length,ledge,1.73]);
    return attic;
  }

  function gateway(part,i,depth) {
    const pts=part.pts, a=pts[i], b=pts[(i+1)%4];
    const c=blend(b,pts[(i+2)%4],depth),d=blend(a,pts[(i+3)%4],depth);
    const top=pavilionFace(a,b,part.height_m,false);
    const back=[b,c,d,a];
    back.slice(0,3).forEach((p,k)=>{
      const f=frame(p,back[k+1]), {panel,length}=f;
      const floor=k===1?cap:low;
      panel(0,length,0,floor,top,wall);
      panel(.136,length-.136,-.114,27.314,27.8,stone);
      panel(.136,length-.136,-.117,top-.367,top,trim);
      if (!light) {
        panel(1.495,length-1.495,-.064,29.192,top-1.462,stone);
        panel(1.752,length-1.752,-.122,29.471,top-1.798,wall);
      }
    });
    slab([a,b,c,d],datum+top,part.roof);
  }

  function corner(part,i) {
    // The upper square is noticeably narrower than the pavilion's plan
    // in plates 1 and 21. Keep the remaining width as a gallery return.
    const a=part.pts[i], b=part.pts[(i+1)%4], d=part.pts[(i+3)%4];
    const l=blend(a,d,20/len(a,d)),r=blend(a,b,20/len(a,b));
    const t=[l[0]+r[0]-a[0],l[1]+r[1]-a[1]];
    const high=pavilionFace(l,a,part.height_m,true);
    pavilionFace(a,r,part.height_m,true);
    for (const [a,b] of [[r,t],[t,l]]) {
      const {length,panel}=frame(a,b);
      panel(0,length,0,low,high,wall);
      panel(0,length,-.068,22.228,22.61,stone);
      panel(0,length,-.091,high-.267,high,trim);
    }
    slab([l,a,r,t],datum+high,part.roof);
    return [l,r];
  }

  const edges=[[nw,0],[sw,1],[se,2],[ne,3]];
  const gates=[[west,0,.667],[south,1,.465],[east,2,.667],[north,3,.465]];
  const corners=edges.map(([part,i])=>corner(part,i));
  const plan=[];
  gates.forEach(([part,i,depth])=>{
    const a=part.pts[i], b=part.pts[(i+1)%4];
    const count=i%2?11:29;
    const start=corners[i][1], stop=corners[(i+1)%4][0];
    arcade(start,a,count);
    arcade(b,stop,count);
    gateway(part,i,depth);
    const first=frame(start,a),last=frame(b,stop),middle=frame(a,b);
    plan.push(first.xy(0,2.2),first.xy(first.length,2.2),
      middle.xy(0,9.52),middle.xy(middle.length,9.52),
      last.xy(0,2.2),last.xy(last.length,2.2));
  });
  slab(plan,datum+cap,hall.roof);

  // The nave rises in separate stages. A shallow skirt, a dark band of
  // clerestory lights, a brighter hip above it, and a much narrower raised
  // ridge lantern appear in the views from Wooded Island and the Colonnade.
  const roof=nave.roof, high=nave.height_m;
  function ring(u,v) {
    const [a,b,c,d]=nave.pts;
    const at=(s,t)=>blend(blend(a,b,s),blend(d,c,s),t);
    return [at(u,v),at(1-u,v),at(1-u,1-v),at(u,1-v)];
  }
  const belt=ring(0,0), lantern=ring(.118,.29);
  function hip(lo,hi,y,h,color,seams=false) {
    for (let i=0;i<4;i++) {
      const k=(i+1)%4;
      strip(lo[i],lo[k],datum+y,datum+h,color,hi[k],hi[i]);
      if (!seams) continue;
      // Flinn counts 27 trusses. Use that rhythm along each long slope.
      const n=i%2?6:26;
      const at=(r,t)=>blend(r[i],r[k],t);
      for (let j=0;j<n;j++) {
        const t=j/n,w=(j===0?1.16:.296)/len(hi[i],hi[k]);
        strip(at(lo,t),at(lo,t+w),datum+y+.091,datum+h+.091,metal,at(hi,t+w),at(hi,t));
      }
    }
  }
  function lights(pts,start,h,n) {
    for (let i=0;i<4;i++) {
      const {panel,length,window}=frame(pts[i],pts[(i+1)%4]);
      const count=i%2?Math.ceil(n*.26):n;
      const pitch=length/count;
      panel(0,length,0,start,h,stone);
      for (let j=0;j<count;j++) {
        const l=(j+.04)*pitch,r=(j+.96)*pitch;
        if (light) panel(l,r,-.043,start+.159,h-.151,dark);
        else window(l,r,-.054,start+.142,h-.166,false,'#475458');
      }
    }
  }
  hip(belt,belt,nave.base_m,22.32,roof);
  const skirt=ring(.007,.018);
  hip(belt,skirt,22.32,24.69,metal);
  lights(skirt,24.69,29.12,130);
  const toe=ring(.022,.037), glass=ring(.037,.066);
  hip(skirt,toe,29.12,34.45,roof,!light);
  hip(toe,glass,34.45,39.617,'#788f90',true);
  let last=glass,y=39.617;
  const sections=light?5:10;
  for (let i=1;i<=sections;i++) {
    const t=i/sections;
    const r=ring(.037+.081*t,.066+.224*t);
    const h=y+(high-5.89-39.617)*(sin(t*1.16)-sin((i-1)/sections*1.16))/sin(1.16);
    hip(last,r,y,h,roof,true);
    last=r; y=h;
  }
  lights(lantern,y,high-1.613,108);
  const ridge=ring(.119,.296);
  hip(lantern,ridge,high-1.613,high-1.164,metal);
  const [a,b,c,d]=ridge, l=blend(a,d,.5), r=blend(b,c,.5);
  strip(a,b,datum+high-1.164,datum+high,roof,r,l);
  strip(c,d,datum+high-1.164,datum+high,roof,l,r);
  for (const [p,q,t] of [[b,c,r],[d,a,l]]) {
    vertex(p,datum+high-1.164,roof); vertex(q,datum+high-1.164,roof); vertex(t,datum+high,roof);
  }
}
