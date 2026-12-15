// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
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
    // Grade the returns into shadow. Alternate the grooves of a shaft
    // in the same vertex stream so they catch light as the visitor moves.
    function graded(p,q,r,t,left,right) {
      point(p,left); point(q,right); point(r,right);
      point(p,left); point(r,right); point(t,left);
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
    function post(x,z,y,h,r,t,color,n,fluted=false) {
      const at=(i,w)=>xy(x+w*cos(2*PI*i/n),z+w*sin(2*PI*i/n));
      const edge=(j,v,w)=>{
        const a=2*PI*j/n, k=w*(j%2 ? .968 : 1);
        return [x+k*cos(a),v,z+k*sin(a)];
      };
      const shade=j=>j%2 ? '#b6ab99' : color;
      for (let i=0;i<n;i++) {
        if (fluted) {
          graded(edge(i,y,r),edge(i+1,y,r),edge(i+1,h,t),edge(i,h,t),shade(i),shade(i+1));
        } else strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,t),at(i,t));
      }
    }
    // The opening has a barrel soffit, with the fanlight at the back.
    // The front arch and its spandrels follow exactly the same chords.
    function arch(x,r,y,rise,head,z,back,n,portal=false,side=false) {
      const width=portal ? .62 : .24;
      const at=(a,d,k=0)=>[x-(r+k)*cos(a),y+(rise+k)*sin(a),d];
      for (let j=0;j<n;j++) {
        const a=PI*j/n,b=PI*(j+1)/n;
        const p=at(a,z),q=at(b,z),u=at(a,back),v=at(b,back);
        const f=at(a,z,width),t=at(b,z,width);
        if (!light || portal) {
          face(trim,p,q,t,f);
          face(wall,f,t,[t[0],head,z],[f[0],head,z]);
          graded(p,u,v,q,portal?stone:sill,portal?shadow:recess);
          if (portal) {
            // Project the archivolt over its shadow line.
            face(shadow,at(a,z-.04,.27),at(b,z-.04,.27),at(b,z-.04,.59),at(a,z-.04,.59));
            face(stone,at(a,z-.05,.38),at(b,z-.05,.38),at(b,z-.21,.53),at(a,z-.21,.53));
            face(trim,at(a,z-.21,.53),at(b,z-.21,.53),at(b,z-.05,.69),at(a,z-.05,.69));
          }
        } else {
          face(wall,p,q,[q[0],head,z],[p[0],head,z]);
          // Light omits the coffers but the deep entrance still needs
          // its soffit. A level sightline can look out through this gap.
          if (back-z>1) graded(p,u,v,q,sill,recess);
        }
        if (!light && (portal || side)) {
          const aa=a+(b-a)*.095, bb=b-(b-a)*.095;
          const rows=side?2:3;
          for (let k=0;k<rows;k++) {
            const d=z+(back-z)*(k+.105)/rows,e=z+(back-z)*(k+.897)/rows;
            face([sill,shadow,recess][k],at(aa,d,-.047),at(aa,e,-.047),at(bb,e,-.047),at(bb,d,-.047));
          }
        }
      }
    }
    return {length,xy,point,face,graded,panel,band,block,window,post,arch};
  }

  // The west and south photographs show a segmental ground arcade under
  // taller half-round windows. The large opening is split in three lights.
  function arcade(a,b,count) {
    const {length,xy,panel,band,face,graded,window,arch}=frame(a,b);
    const z=2.2, back=light?2.26:3.055;
    const pitch=length/count, r=pitch*.383, spring=12.956;
    const head=16.39, crown=cap-1.06;
    graded([length,head,z],[length,crown,z],[0,crown,z],[0,head,z],wall,sill);
    panel(0,length,z,5.483,7.128,wall);
    band(0,length,z-.411,z+.114,crown-.446,crown,trim);
    panel(0,length,z-.272,crown,cap,stone);
    panel(0,length,z-.213,6.072,6.354,trim);
    panel(0,length,z-.117,5.872,6.072,sill);
    band(0,length,z-.28,z+.09,6.88,7.128,stone);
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
          graded([u,low,d<0?z:5.82],[u,low,d<0?5.82:z],[u,4.57,d<0?5.82:z],[u,4.57,d<0?z:5.82],
            d<0?sill:recess,d<0?recess:sill);
        }
      }
      // Window plane continues behind the arch. The masonry masks the
      // upper corners. A horizontal rail crosses it at the spring line.
      window(l,t,back,7.128,spring+r,false,[sash,'#83908e','#768480',sash,'#879590'][j%5]);
      arch(x,r,spring,r,head,z,back,light?4:6);
      panel(l,t,z-.052,spring-.101,spring+.115,trim);
      if (!light) {
        for (const d of sides) panel(x+d*r/3-.061,x+d*r/3+.061,back-.061,7.128,spring+.915*r,trim);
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
        if (!light) graded(a,at(i,depth),at(i+1,depth),b,sill,recess);
      }
      if (j && !light) {
        panel(k-.511,k+.511,z-.292,crown+.08,cap-.117,trim);
        panel(k-.621,k+.621,z-.105,low,.581,stone);
        panel(k-.743,k+.743,z-.128,spring-.305,spring+.056,stone);
        graded([k,14.583,z-.138],[k+.556,15.313,z-.075],[k,16.045,z-.075],[k-.556,15.313,z-.138],sill,trim);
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
        roofFlag(vertex,xy(k,z),xy(k+2.633,z),datum+u+4.32,.794,light,
          {colors:[metal],tip:0});
      }
    }
  }

  // Four great portals. The 40 by 80 ft main opening, smaller side
  // entrances and two pairs of shafts repeat on each face. A corner has
  // a single vaulted entrance on each of its two street elevations.
  function portal(f,x,r,h,corner,side=false) {
    const {face,graded,panel,window,arch}=f;
    const z=1.73, back=corner?4.76:side?4.12:9.42;
    const y=h-r, head=h+1.12;
    const l=x-r,t=x+r;
    arch(x,r,y,r,head,z,back,light?6:side?8:12,!light && !side,side);
    if (!side && !corner) {
      panel(l,t,back,low,.024,dark);
      panel(l,t,back,5.31,h+.039,dark);
      hallInterior('manufactures',{vertex,light,xy:f.xy,datum},x,.024,back,r,5.286);
    } else panel(l,t,back,low,h+.039,side?recess:dark);
    graded([l,low,z],[l,low,back],[l,y,back],[l,y,z],stone,shadow);
    graded([t,low,back],[t,low,z],[t,y,z],[t,y,back],shadow,stone);
    face(stone,[l,.024,z],[t,.024,z],[t,.024,back],[l,.024,back]);
    for (const d of sides) {
      const u=x+d*r;
      panel(u-.09,u+.09,z-.167,.06,y,trim);
      panel(u-.31,u+.31,z-.185,y-.493,y,stone);
      if (!light) {
        const at=(w,k,offset)=>[u-offset*d,k,(back+z+d*w*(back-z))*.5];
        function inset(offset,a,b,color,w) {
          face(color,at(w,a,offset),at(-w,a,offset),at(-w,b,offset),at(w,b,offset));
        }
        inset(.055,1.08,y-1.222,shadow,.77);
        inset(.103,1.32,y-1.436,stone,.677);
        if (!side) {
          // The jamb ornaments in plate 5 survive here as relief silhouettes.
          inset(.137,y-4.38,y-4.04,shadow,.424);
          inset(.163,y-4.26,y-4.07,trim,.48);
          const fold=(k,width,h,c)=>{
            const a=at(0,y-k,.13), b=at(0,y-k+.72*h,.278), t=at(0,y-k+h,.13);
            face(c,at(-width,y-k+.41*h,.13),t,b,a);
            face(sill,at(width,y-k+.41*h,.13),a,b,t);
          };
          // The niche has a narrow figure above a projecting console.
          fold(4.04,.222,1.213,wall);
          fold(3.151,.182,.79,trim);
          fold(2.482,.102,.48,wall);
          fold(5.57,.231,1.19,shadow);
          const k=corner ? .49 : .293;
          for (const dir of sides) {
            const a=at(.109*dir,y-2.888,.34),b=at(.136*dir,y-4.017,.294);
            const t=at(k*dir,y-3.97,.155);
            if (dir>0) face(stone,a,t,b);
            else face(wall,a,b,t);
          }
          inset(.198,y-.903,y-.724,trim,.99);
          inset(.182,y-.712,y-.349,shadow,.996);
          for (let j=-3;j<=3;j++) {
            const a=j*.265;
            face(stone,at(a+.072,y-.691,.282),at(a-.072,y-.691,.282),
              at(a-.089,y-.327,.238),at(a+.089,y-.327,.238));
          }
        }
      }
    }
    if (!side) {
      const n=corner?2:3;
      for (let i=0;i<n;i++) {
        const a=l+2*r*i/n, b=l+2*r*(i+1)/n;
        if (corner) window(a+.162,b-.162,back-.124,.18,5.31,true,'#947658');
        // Plates 2 and 5 show a second tier of round arches under
        // the painted half-moon at the rear of the entrance vault.
        const radius=(b-a)*.5-.19, base=y-radius-1, m=light?4:6;
        window(a+.162,b-.162,back-.124,5.79,y-.975,false,'#707b7a');
        if (i) panel(a-.19,a+.19,back-.246,.13,base,sill);
        for(let j=0;j<m;j++) {
          const arc=(v,w)=>[(a+b)*.5-(radius+w)*cos(v*PI/m),base+(radius+w)*sin(v*PI/m),back-.246];
          const p=arc(j,.19),q=arc(j+1,.19);
          face(stone,arc(j,0),arc(j+1,0),q,p);
          face(shadow,p,q,[q[0],y-.726,q[2]],[p[0],y-.726,p[2]]);
        }
      }
      const rail=y-r/n-.81;
      panel(l,t,back-.31,rail-.116,rail+.034,sill);
      panel(l,t,back-.23,5.312,5.791,sill);
      panel(l,t,back-.23,y-.99,y-.726,sill);
    } else {
      window(l+.349,t-.349,back-.078,.185,5.442,true,'#947658');
      window(l+.349,t-.349,back-.078,5.963,y-.49);
    }
    if (!side) {
      // Painted lunette behind the coffered soffit, seen in plate 5.
      const m=light?6:12;
      const at=(i,w)=>[x-r*w*cos(i*PI/m),y+r*w*sin(i*PI/m),back-.102];
      for (let i=0;i<m;i++) {
        face(i%2?'#544738':'#564030',[x,y,back-.102],at(i+1,.904),at(i,.904));
        if (!light) face('#927c58',at(i,.904),at(i+1,.904),at(i+1,.943),at(i,.943));
      }
      if (light) return;
      // A beaded frieze runs around from one reveal to the next,
      // just beneath the lunette and above the smaller round arches.
      panel(l,t,back-.17,y-.747,y-.121,shadow);
      panel(l,t,back-.325,y-.128,y+.07,stone);
      const beads=corner?13:17;
      for (let i=0;i<beads;i++) {
        const u=l+r*(2*i+1)/beads;
        graded([u,y-.712,back-.213],[u+.217,y-.411,back-.226],
          [u,y-.149,back-.347],[u-.217,y-.411,back-.297],sill,trim);
      }
      // Plates 3 and 5. Model the figures on the spandrels as
      // shallow folds, with one arm reaching up beside the crown.
      for (const d of sides) {
        const p=(u,v,w=.12)=>[x+d*(u+r),h+v,z-w];
        function relief(c,a,b,t,q) {
          function triangle(u,v,w) {
            const ccw=(v[0]-u[0])*(w[1]-u[1])>(w[0]-u[0])*(v[1]-u[1]);
            if (ccw) face(c,u,v,w);
            else face(c,u,w,v);
          }
          triangle(a,b,t);
          if (q) triangle(a,t,q);
        }
        const hip=p(-.47,-.72,.42), neck=p(-.68,.07,.44);
        relief('#aea18d',p(.53,.73),p(-3.49,.64),p(-1.39,-.45),p(.53,-2.54));
        relief(trim,p(-.93,.16,.42),neck,p(-.61,.45,.48),p(-.97,.48,.47));
        relief(wall,p(-.93,.16,.42),p(-1.03,.25,.46),p(-.96,.43,.49));
        relief(stone,p(-.36,.18,.27),p(-.78,.52,.43),p(-.61,-.19,.36));
        relief(stone,hip,p(-.25,-.07,.33),neck);
        relief(trim,p(-.96,-.36,.37),hip,neck);
        relief(wall,neck,p(-1.54,-.08,.39),p(-1.47,.14,.44));
        relief(trim,p(-1.54,-.08,.39),p(-2.38,.49,.37),p(-2.09,.48,.43),p(-1.47,.14,.44));
        relief(stone,p(-2.56,.32,.28),p(-2.49,.63,.49),p(-2.14,.49,.36));
        relief(wall,p(-.23,-.04,.46),p(-.58,-.28,.43),p(-.28,-1.06,.38),p(-.09,-.72,.52));
        const knee=p(-.62,-1.21,.51),toe=p(.33,-2.28,.41);
        relief(stone,hip,knee,p(-.15,-1.88,.41),p(-.04,-1.52,.46));
        relief(trim,knee,toe,p(.23,-1.98,.51));
        for (let i=0;i<4;i++) {
          const u=-.84+i*.213;
          relief(i%2?stone:trim,p(u,-1.12,.33),p(u+.23,-1.35,.39),hip);
          relief(wall,p(-.37,-.56,.36),p(.44,-.96+i*.39,.39),p(.13,-.57+i*.39,.27));
        }
      }
      panel(l-.51,t+.51,z-.15,h+.827,h+1,shadow);
      face(shadow,[x-.32,h-.162,z-.17],[x+.32,h-.162,z-.17],
        [x+.535,h+.949,z-.31],[x-.535,h+.949,z-.31]);
      for (const d of sides) {
        const edge=x+d*.26;
        graded([edge-.205,h-.08,z-.23],[edge+.205,h-.08,z-.23],
          [edge+.26,h+.933,z-.37],[edge-.26,h+.933,z-.37],stone,trim);
      }
    }
  }

  function shaft(f,x,corner) {
    const {post,panel,block,face,graded}=f;
    const z=1.229, foot=corner?4.014:5.924, top=corner?18.97:25.48;
    const r=corner ? .756 : .909, n=light?5:10;
    block(x-r-.229,x+r+.229,.164,1.983,low,foot,sill);
    post(x,z,foot,top-1.22,r,r*.872,wall,light?6:32,!light);
    post(x,z,top-1.22,top,r*.821,r*1.241,shadow,n);
    panel(x-1.08,x+1.08,.041,foot-.455,foot,trim);
    panel(x-1.098,x+1.098,.059,top-.198,top,trim);
    if (!light) {
      post(x,z,foot,foot+.293,r*1.23,r*1.16,stone,8);
      panel(x-1.02,x+1.02,.108,.24,.583,stone);
      panel(x-1.06,x+1.06,.106,foot-.643,foot-.435,shadow);
      panel(x-.904,x+.904,.135,.667,foot-.703,wall);
      graded([x+.824,.783,.112],[x+.824,foot-.809,.112],
        [x-.824,foot-.809,.112],[x-.824,.783,.112],wall,sill);
      // Two ranks of acanthus with a projecting curl under each corner.
      const v=(a,h,k)=>[x+k*r*sin(a),top+h,z-k*r*cos(a)];
      for (let j=-2;j<=2;j++) {
        const a=j*.537;
        const root=v(a,-1.15,.97),tip=v(a,-.21,1.312);
        face(trim,root,v(a+.241,-.503,1.273),tip);
        face(sill,root,tip,v(a-.241,-.503,1.273));
        face(trim,v(a-.25,-1.16,.971),v(a,-.686,1.32),v(a-.38,-.777,1.286));
      }
      for (const d of sides) {
        const a=d*.822;
        const curl=i=>v(a+.204*cos(i*PI/3),-.346+.18*sin(i*PI/3),1.344);
        for (let j=0;j<6;j++) {
          face(j<3?trim:sill,v(a,-.346,1.29),curl(j),curl(j+1));
        }
      }
      for (let j=-1;j<=1;j++) {
        face(wall,v(j*.48-.252,-.564,1.14),v(j*.48+.252,-.564,1.14),v(j*.48,-.423,1.31));
      }
      panel(x-r*.904,x+r*.904,z-r*.93,top-1.324,top-1.157,trim);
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
    const dir=index<2?1:-1;
    const tint=index%2?'#79433b':'#415769';
    roofFlag(vertex,f.xy(x,z),f.xy(x+dir*4.73,z+.998),datum+h-.042,2.278,light,light
      ? {colors:[tint]}
      : {colors:[tint,trim,tint],edges:[0,.389,.605,1]});
  }

  function pavilionFace(a,b,top,corner) {
    const f=frame(a,b);
    const {panel,band,face,graded,length}=f, mid=length/2, z=1.73;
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
        if (light) {
          panel(end,x+edge,z-.127,high+1.871,h-1.783,sill);
          panel(end+.292,x+edge-.292,z-.173,high+2.23,h-2.123,stone);
        } else {
          // Flinn mentions inscriptions, but the plate does not resolve
          // lettering. Keep the pale field above the dentil course.
          const y=high+3.79;
          panel(x-3.86,x+3.86,z-.105,y,h+.793,sill);
          graded([x+3.68,y+.14,z-.148],[x+3.68,h+.58,z-.148],
            [x-3.68,h+.58,z-.148],[x-3.68,y+.14,z-.148],wall,stone);
          band(x-3.98,x+3.98,z-.45,z-.02,y-.28,y,trim);
          panel(x-3.89,x+3.89,z-.15,y-.58,y-.28,shadow);
          for (let j=-7;j<=7;j++) panel(x+j*.5-.139,x+j*.5+.139,z-.38,y-.641,y-.26,stone);
          panel(x-3.89,x+3.89,z-.09,high+1.23,high+1.44,sill);
          panel(x-3.89,x+3.89,z-.13,y-.84,y-.68,trim);
          face(trim,[x-.21,high-.17,z-.17],[x+.21,high-.17,z-.17],
            [x+.41,high+.86,z-.54],[x-.41,high+.86,z-.54]);
          for (const d of sides) {
            const p=(u,v,w)=>[x+d*u,high+v,z-w];
            const bow=i=>p(.33+i*.356,.86-.048*i*(8-i),.373);
            for (let j=0;j<8;j++) {
              const a=bow(j),b=bow(j+1),c=[b[0],b[1]+.22,z-.138],e=[a[0],a[1]+.22,z-.138];
              const l=[a[0],a[1]-.093,z-.213],r=[b[0],b[1]-.093,z-.213];
              if (d>0) {
                face(trim,a,b,c,e);
                face(sill,l,r,b,a);
              } else {
                face(trim,b,a,e,c);
                face(sill,r,l,a,b);
              }
            }
            const u=x+3.12*d;
            graded([u,high+.74,z-.48],[u+.352,high+1.63,z-.39],
              [u,high+2.12,z-.55],[u-.352,high+1.63,z-.18],sill,trim);
            graded([u,high-.78,z-.18],[u+.226,high+.74,z-.12],
              [u,high+1.24,z-.37],[u-.226,high+.74,z-.12],shadow,trim);
            for (let j=0;j<5;j++) {
              const a=p(3.12,1.79,.43),b=p(2.716+j*.2,2.26,.173),c=p(2.553+j*.2,2.11,.32);
              if (d>0) face(j%2?trim:sill,a,b,c);
              else face(j%2?trim:sill,a,c,b);
            }
          }
        }
      }
      start=x+edge;
    }
    panel(start,length,z,low,h+1.12,wall);
    graded([length,h+1.12,z],[length,ledge,z],[0,ledge,z],[0,h+1.12,z],wall,sill);
    const fascia=corner?18.97:25.48;
    band(0,length,.53,z,fascia,fascia+.337,trim);
    panel(0,length,.61,fascia+.337,fascia+.543,shadow);
    face(stone,[0,fascia+.543,.61],[length,fascia+.543,.61],[length,fascia+.543,z],[0,fascia+.543,z]);
    graded([length,ledge,.574],[length,attic,.574],[0,attic,.574],[0,ledge,.574],wall,stone);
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
  function ring(u,v,part=nave) {
    const [a,b,c,d]=part.pts;
    const at=(s,t)=>blend(blend(a,b,s),blend(d,c,s),t);
    return [at(u,v),at(1-u,v),at(1-u,1-v),at(u,1-v)];
  }
  // The band of lights in plates 1, 3 and 5 runs nearly to the
  // corners. Estimate the set-back from the gallery and corner returns.
  const apron=depth=>ring(depth/len(hall.pts[0],hall.pts[1]),depth/len(hall.pts[0],hall.pts[3]),hall);
  const belt=apron(15.24), lantern=ring(.118,.29);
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
  function lights(pts,start,h,n,ratio) {
    for (let i=0;i<4;i++) {
      const {panel,length,window}=frame(pts[i],pts[(i+1)%4]);
      const count=i%2?Math.ceil(n*ratio):n;
      const pitch=length/count;
      panel(0,length,0,start,h,stone);
      for (let j=0;j<count;j++) {
        const l=(j+.04)*pitch,r=(j+.96)*pitch;
        if (light) panel(l,r,-.043,start+.159,h-.151,dark);
        else window(l,r,-.054,start+.142,h-.166,false,'#475458');
      }
    }
  }
  hip(belt,belt,nave.base_m,20.56,roof);
  const skirt=apron(20.85);
  hip(belt,skirt,20.56,24.2,metal);
  lights(skirt,24.2,27.1,152,.43);
  const toe=ring(.022,.037), glass=ring(.037,.066);
  hip(skirt,toe,27.1,34.45,roof,!light);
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
  lights(lantern,y,high-1.613,light?78:108,.26);
  const ridge=ring(.119,.296);
  hip(lantern,ridge,high-1.613,high-1.164,metal);
  const [a,b,c,d]=ridge, l=blend(a,d,.5), r=blend(b,c,.5);
  strip(a,b,datum+high-1.164,datum+high,roof,r,l);
  strip(c,d,datum+high-1.164,datum+high,roof,l,r);
  for (const [p,q,t] of [[b,c,r],[d,a,l]]) {
    vertex(p,datum+high-1.164,roof); vertex(q,datum+high-1.164,roof); vertex(t,datum+high,roof);
  }
}
