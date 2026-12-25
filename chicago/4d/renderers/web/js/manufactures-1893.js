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
  const recess='#514941', dark='#28292b', sash='#73817f', metal='#5a615d';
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
    function arch(x,r,y,rise,head,z,back,n,kind='window') {
      const portal=kind==='main' || kind==='corner';
      const width=portal ? .62 : .24;
      const at=(a,d,k=0)=>[x-(r+k)*cos(a),y+(rise+k)*sin(a),d];
      for (let j=0;j<n;j++) {
        const a=PI*j/n,b=PI*(j+1)/n;
        const p=at(a,z),q=at(b,z),u=at(a,back),v=at(b,back);
        const f=at(a,z,width),t=at(b,z,width);
        if (!light) {
          face(trim,p,q,t,f);
          face(wall,f,t,[t[0],head,z],[f[0],head,z]);
          if (!portal) graded(p,u,v,q,sill,recess);
          if (portal) {
            // Project the archivolt over its shadow line.
            face(shadow,at(a,z-.04,.27),at(b,z-.04,.27),at(b,z-.04,.59),at(a,z-.04,.59));
            face(stone,at(a,z-.05,.38),at(b,z-.05,.38),at(b,z-.21,.53),at(a,z-.21,.53));
            face(trim,at(a,z-.21,.53),at(b,z-.21,.53),at(b,z-.05,.69),at(a,z-.05,.69));
          }
        } else {
          face(wall,p,q,[q[0],head,z],[p[0],head,z]);
          // A level sightline can look out through a missing soffit.
          if (back-z>1) graded(p,u,v,q,sill,recess);
        }
        // A coffer has to follow the chord of the soffit. Sampling
        // a smaller arc instead hides the middle of each panel behind
        // the chord, particularly at the coarser Light resolution.
        if (portal || (kind==='side' && !light)) {
          const rows = kind==='main' ? 3 : 2;
          const carved=portal && !light;
          const cell = (t,k,d) => [
            x - (r-d)*((1-t)*cos(a)+t*cos(b)),
            y + (rise-d)*((1-t)*sin(a)+t*sin(b)),
            z + (back-z)*k/rows
          ];
          for (let k=0;k<rows;k++) {
            const ring = (t,d) => [cell(t,k+t,d),cell(t,k+1-t,d),
              cell(1-t,k+1-t,d),cell(1-t,k+t,d)];
            const inset=ring(.124,carved?-.133:.033);
            face([sill,shadow,recess][k],...inset);
            if (!carved) continue;
            // Join the four bevels to the next coffer at the actual
            // vault radius. Leave the recessed face visible from below.
            const lip=ring(0,0);
            for(let i=0;i<4;i++) {
              const next=(i+1)%4;
              face(i<2?shadow:stone,lip[i],lip[next],inset[next],inset[i]);
            }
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
    const z=2.2, back=light?2.26:3.055, depth=5.82;
    const pitch=length/count, r=pitch*.383, spring=12.956;
    const head=16.39, crown=cap-1.06;
    graded([length,head,z],[length,crown,z],[0,crown,z],[0,head,z],wall,sill);
    panel(0,length,z,5.483,7.128,wall);
    // Plate 3, south of the west gateway. Pale rear piers divide paired
    // lights well behind the front arcade, also visible at an oblique view.
    panel(0,length,depth,low,5.53,shadow);
    band(0,length,z-.411,z+.114,crown-.446,crown,trim);
    panel(0,length,z-.272,crown,cap,stone);
    panel(0,length,z-.213,6.072,6.354,trim);
    panel(0,length,z-.117,5.872,6.072,sill);
    band(0,length,z-.28,z+.09,6.88,7.128,stone);
    if (!light) {
      panel(0,length,z-.191,head,head+.257,stone);
      panel(0,length,z-.182,crown-.781,crown-.399,shadow);
      panel(0,length,z-.217,crown-.947,crown-.775,sill);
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
          panel(u-.237,u+.237,z-.16,4.38,4.57,stone);
        }
      }
      // Window plane continues behind the arch. The masonry masks the
      // upper corners. A horizontal rail crosses it at the spring line.
      window(l,t,back,7.128,spring+r,false,[sash,'#5c6869','#535e5c',sash,'#677273'][j%5]);
      arch(x,r,spring,r,head,z,back,light?4:6);
      panel(l,t,z-.052,spring-.101,spring+.115,trim);
      if (!light) {
        for (const d of sides) panel(x+d*r/3-.061,x+d*r/3+.061,back-.061,7.128,spring+.915*r,trim);
        face(trim,[x-.178,spring+r-.137,z-.064],[x+.178,spring+r-.137,z-.064],
          [x+.277,spring+r+.513,z-.064],[x-.277,spring+r+.513,z-.064]);
      }
      // Recess the ground arcade. Its shallow arch has a broader radius
      // than the round head above. A pier remains at every bay boundary.
      graded([l,low,z],[l,low,depth],[l,4.57,depth],[l,4.57,z],sill,recess);
      graded([t,low,depth],[t,low,z],[t,4.57,z],[t,4.57,depth],recess,sill);
      window(l+.14,t-.14,depth-.045,.091,4.86,false,'#394346');
      panel(x-.476,x+.476,depth-.181,low,4.86,sill);
      if (!light) {
        panel(l+.11,t-.11,depth-.112,3.273,3.438,stone);
        panel(x-.565,x+.565,depth-.217,low,.433,stone);
      }
      const arcs=light?2:6;
      for (let i=0;i<arcs;i++) {
        const at=(j,d)=>[l+2*r*j/arcs,4.57+2.3*(j/arcs)*(1-j/arcs),d];
        const a=at(i,z),b=at(i+1,z);
        face(wall,a,b,[b[0],5.483,z],[a[0],5.483,z]);
        graded(a,at(i,depth),at(i+1,depth),b,sill,recess);
      }
      if (j && !light) {
        panel(k-.511,k+.511,z-.292,crown+.08,cap-.117,trim);
        panel(k-.621,k+.621,z-.105,low,.581,stone);
        panel(k-.743,k+.743,z-.128,spring-.305,spring+.056,stone);
        // Framed ovals between the round heads in plates 3, 5 and 21.
        const oval=i=>[k+.664*cos(i*PI/4),15.158+.917*sin(i*PI/4),z-.153];
        for (let i=0;i<8;i++) {
          face(i<4?shadow:sill,[k,15.158,z-.026],oval(i),oval(i+1));
        }
        graded([k,14.526,z-.181],[k+.451,15.191,z-.167],
          [k,15.802,z-.181],[k-.451,15.191,z-.167],stone,trim);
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
        const u=cap+1.593;
        panel(k-.413,k+.413,z-.31,crown,u-.965,trim);
        face(trim,[k-.189,u-.965,z],[k+.189,u-.965,z],[k+.298,u-.33,z],[k-.298,u-.33,z]);
        face(stone,[k-.298,u-.33,z],[k+.298,u-.33,z],[k+.151,u,z],[k-.151,u,z]);
        // Leave daylight between the paired handles and the urn.
        if (!light) for (const d of sides) {
          const v=(r,h)=>[k+r*d,u-h,z-.074];
          const a=v(.248,.963), b=v(.733,.469), c=v(.527,.483);
          const e=v(.214,.199), g=v(.274,.363);
          if (d>0) {
            face(wall,a,b,c);
            face(trim,c,b,e,g);
          } else {
            face(wall,a,c,b);
            face(trim,c,g,e,b);
          }
        }
        panel(k-.057,k+.057,z,u,u+4.45,metal);
        roofFlag(vertex,xy(k,z),xy(k+2.633,z),datum+u+4.32,.794,light,
          {colors:[metal],tip:0});
      }
    }
  }

  // Plates 2, 3 and 5 show a narrow open gallery rail below the
  // round-headed inner lights. Reconstruct the repeated diagonal bars
  // on the shadowed side of the entrance. The exact count is uncertain.
  function galleryRail(f,l,r,back) {
    const {band,face,panel}=f;
    const d=back-.48, lo=5.81, hi=6.48;
    if (light) {
      panel(l,r,d,lo-.12,hi,shadow);
      panel(l,r,d-.08,hi,hi+.13,trim);
      return;
    }
    band(l,r,d-.09,back-.17,lo-.12,lo,stone);
    band(l,r,d-.08,back-.16,hi,hi+.13,trim);
    const count=Math.round((r-l)/.67);
    const step=(r-l)/count;
    for(let j=0;j<count;j++) {
      const a=l+j*step, b=a+step;
      face(stone,[a,lo,d],[a+.09,lo,d],[b,hi,d],[b-.09,hi,d]);
      face(sill,[b-.09,lo,d-.037],[b,lo,d-.037],[a+.09,hi,d-.037],[a,hi,d-.037]);
      panel(a+.5*step-.066,a+.5*step+.066,d-.064,6.08,6.21,trim);
    }
  }

  // In plate 3 the arch over the inner glazing springs much lower
  // than the vault. Separate its reveal from the open rail and bring
  // the supporting piers forward, leaving a view through the doors.
  function innerBays(f,l,t,back,y,corner) {
    const {panel,band,block,face,graded,window}=f;
    const count=corner?2:3, pitch=(t-l)/count, radius=pitch*.5-.306;
    const front=back-.486, glass=back-.066, spring=corner?8.81:11.47;
    const n=light?4:8, crest=spring+radius;
    const top=y-.748, transom=3.51;
    for (let i=0;i<count;i++) {
      const a=l+i*pitch, b=a+pitch, x=(a+b)/2;
      if (corner) window(a+.162,b-.162,back-.124,.18,5.31,true,'#675842');
      galleryRail(f,a+.306,b-.306,back);
      window(a+.29,b-.29,glass,5.79,crest+.025,false,'#484f4f');
      panel(x-.064,x+.064,glass-.078,6.59,crest-.037,sill);
      if (i) {
        block(a-.306,a+.306,front,back,.024,spring,stone);
        panel(a-.409,a+.409,front-.071,spring-.267,spring+.056,trim);
        if (!light) {
          block(a-.398,a+.398,front-.095,front,low,.667,sill);
          band(a-.447,a+.447,front-.123,front,spring-.185,spring,trim);
          panel(a-.316,a+.316,front-.024,spring-.513,spring-.269,shadow);
          for (let j=-1;j<=1;j++) {
            const u=a+j*.183;
            graded([u,spring-.51,front-.056],[u+.08,spring-.39,front-.118],
              [u,spring-.27,front-.163],[u-.08,spring-.39,front-.118],sill,trim);
          }
        }
      }
      // The plate shows narrow uprights reaching the lintel and
      // transom lights above the door heads. Keep the central door open.
      if (!corner) {
        panel(a+.296,b-.296,glass,transom,5.31,'#393e3b');
        for (const d of sides) {
          const u=x+d*.929;
          panel(u-.071,u+.071,glass-.167,light ? .024 : transom,5.31,sill);
          if (!light) {
            block(u-.079,u+.079,glass-.214,glass-.03,.024,transom,stone);
            panel(u-.139,u+.139,glass-.24,.024,.4,shadow);
          }
        }
      }
      if (!light) {
        panel(x-.055,x+.055,glass-.129,transom,5.31,sill);
        const key=(u,h,d)=>[x+u,crest+h,front-d];
        graded(key(-.109,-.04,.09),key(.109,-.04,.09),
          key(.235,.51,.296),key(-.235,.51,.296),stone,trim);
      }
      for (let j=0;j<n;j++) {
        const at=(k,w,d)=>[x-(radius+w)*cos(PI*k/n),spring+(radius+w)*sin(PI*k/n),d];
        const p=at(j,.306,front),q=at(j+1,.306,front);
        const u=at(j,0,front),v=at(j+1,0,front);
        face(stone,u,v,q,p);
        face(sill,p,q,[q[0],top,front],[p[0],top,front]);
        graded(u,at(j,0,glass),at(j+1,0,glass),v,sill,recess);
      }
      if (!corner && !light) {
        // Paired hanging swags between the key and the next pier.
        for (const d of sides) {
          const at=(j,h,z)=>{
            const v=d<0?1-j/6:j/6;
            return [x+d*(.177+v*(pitch*.5-.25)),crest+.389+v*(1.72*v-1.243)+h,front-z];
          };
          for(let j=0;j<6;j++) {
            face(shadow,at(j,-.104,.062),at(j+1,-.104,.062),at(j+1,0,.228),at(j,0,.228));
            face(stone,at(j,0,.228),at(j+1,0,.228),at(j+1,.097,.124),at(j,.097,.124));
          }
        }
        if (i) {
          graded([a,crest+.05,front-.17],[a+.19,crest+.97,front-.11],
            [a,crest+1.31,front-.34],[a-.19,crest+.97,front-.11],sill,trim);
        }
      }
    }
    for (const x of [l+.153,t-.153]) {
      if (light) panel(x-.153,x+.153,front,.024,spring,stone);
      else {
        block(x-.153,x+.153,front,glass,.024,spring,stone);
        panel(x-.216,x+.216,front-.067,spring-.267,spring+.056,trim);
      }
    }
    panel(l,t,glass-.141,spring-.068,spring+.052,stone);
    if (light) panel(l,t,glass-.184,transom-.058,transom+.082,stone);
    else band(l,t,glass-.225,glass,transom-.058,transom+.082,stone);
    band(l,t,front-.064,back,5.31,5.707,sill);
    panel(l,t,front-.114,5.63,5.778,trim);
    band(l,t,front-.058,back,top-.102,top+.034,stone);
    if (!corner) {
      panel(l,t,front-.04,crest+1.01,crest+1.337,stone);
      panel(l,t,front-.05,top-.536,top-.302,trim);
      if (!light) {
        panel(l,t,front-.026,crest+1.34,top-.54,wall);
        for (let j=1;j<count;j++) {
          const u=l+j*pitch;
          panel(u-.29,u+.29,front-.116,crest+1.38,top-.61,sill);
          graded([u,crest+1.46,front-.13],[u+.211,top-1.46,front-.151],
            [u,top-.727,front-.169],[u-.211,top-1.46,front-.122],stone,trim);
        }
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
    arch(x,r,y,r,head,z,back,light?6:side?8:12,side?'side':corner?'corner':'main');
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
      innerBays(f,l,t,back,y,corner);
    } else {
      // T-4615: two pairs of doors of a person's height under a transom light. One pair of
      // leaves was stretched over the whole 4.3 by 5.3 m opening (audit finding 93-23). The
      // division is ours (L-1893-court-staff-and-doors-4615); plate 5 does not resolve it.
      const a=l+.349,b=t-.349,m=(a+b)/2,doorHead=3.08;
      window(a,m-.07,back-.078,.185,doorHead,true,'#947658');
      window(m+.07,b,back-.078,.185,doorHead,true,'#947658');
      window(a,b,back-.078,doorHead+.16,5.442,false,'#4b5452');
      panel(a,b,back-.14,doorHead,doorHead+.16,stone);
      panel(m-.07,m+.07,back-.14,.185,doorHead,stone);
      window(l+.349,t-.349,back-.078,5.963,h-.27,false,'#4b5452');
      panel(l,t,back-.14,y-.132,y+.041,stone);
      if (!light) panel(x-.085,x+.085,back-.153,5.78,h-.27,stone);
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

  function shaft(f,x,corner,shared) {
    const {post,panel,block,face,graded}=f;
    const z=shared?1.36:1.229, foot=corner?4.014:5.924, top=corner?18.97:25.48;
    const r=corner ? .756 : .909, n=light?5:10;
    const width=shared?z-.164:r+.229;
    block(x-width,x+width,.164,1.983,low,foot,sill);
    // Two fluted faces meet at the outer corner. They share a single
    // column, each with its own capital carving and pedestal face.
    if (shared!=='return') {
      post(x,z,foot,top-1.22,r,r*.872,wall,light?6:32,!light);
      post(x,z,top-1.22,top,r*.821,r*1.241,shadow,n);
      if (!light) post(x,z,foot,foot+.293,r*1.23,r*1.16,stone,8);
    }
    panel(x-1.08,x+1.08,.041,foot-.455,foot,trim);
    panel(x-1.098,x+1.098,.059,top-.198,top,trim);
    if (!light) {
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
    const y=top-(corner?2.046:5.434), z=corner?1.36:1.03;
    if (corner) {
      post(x,z,y,top-.663,.36,.743,trim,light?4:6);
      post(x,z,top-.663,top,.743,.117,stone,light?4:6);
      // Scrolls on the flared foot of the corner staff in plate 2.
      if (!light) {
        post(x,z,y,y+.239,.983,.864,stone,6);
        post(x,z,top-.69,top-.557,.816,.795,metal,6);
        for (let j=0;j<4;j++) {
          const a=PI*(.25+j*.5);
          const scroll=(r,u,h)=>[x+r*sin(a)+u*cos(a),y+h,z-r*cos(a)+u*sin(a)];
          const left=scroll(.891,-.25,.381), right=scroll(.891,.25,.381);
          const tip=scroll(.752,0,1.42), lip=scroll(1.052,0,.563);
          face(stone,left,right,lip);
          face(sill,left,lip,tip);
          face(trim,lip,right,tip);
          face(wall,scroll(.36,0,.231),right,left);
        }
      }
    } else {
      // Plate 3. Each eagle perches above the attic, with raised
      // wings and a dark gap between the head and the primaries.
      panel(x-1.29,x+1.29,.093,y-.3,y+.35,stone);
      post(x,z,y,y+.74,.42,.801,stone,5);
      post(x,z,y+.74,y+1.31,.801,.373,trim,5);
      post(x,z-.29,y+1.18,y+2.22,.589,.305,wall,5);
      for (const d of sides) {
        const p=(u,h,w)=>[x+d*u,y+h,z-w];
        function wing(c,a,b,t,q) {
          if (d>0) face(c,a,b,t,q);
          else if (q) face(c,a,q,t,b);
          else face(c,a,t,b);
        }
        const root=p(.148,1.36,.615), elbow=p(1.322,2.44,.919);
        const tip=p(1.833,4.979,.34), wrist=p(.716,3.412,.807);
        wing(stone,root,elbow,tip,wrist);
        wing(trim,root,wrist,p(.568,2.956,.784),p(.231,1.991,.923));
        if (!light) {
          // Overlap the lower edges. The longest quills point up.
          for (let j=0;j<6;j++) {
            const u=j/5, end=1.001+.791*sin(2.11*u);
            const h=1.77+u*3.18;
            const a=p(.238+.496*u,1.619+u*1.51,.941);
            const b=p(end,h,.992), c=p(end-.07,h+.394,.707);
            wing(sill,a,b,c);
            wing(trim,a,c,p(.318+.325*u,1.885+u*1.51,.944));
          }
          wing(sill,p(.056,2.269,.922),p(.186,2.234,.962),p(.204,2.43,.832));
        }
      }
      post(x,z-.467,y+2.18,y+2.581,.351,.075,trim,light?4:6);
      face(sill,[x-.146,y+2.382,.196],[x,y+2.069,.043],[x+.146,y+2.382,.196]);
    }
    const h=top+(corner?8.77:6.965);
    post(x,z,corner?top:y+1.077,h,.081,.062,metal,light?3:4);
    const dir=corner || index<2?1:-1;
    const tint=index%2?'#79433b':'#415769';
    roofFlag(vertex,f.xy(x,z),f.xy(x+dir*4.73,z+.998),datum+h-.042,2.278,light,light
      ? {colors:[tint]}
      : {colors:[tint,trim,tint],edges:[0,.389,.605,1]});
  }

  function pavilionFace(a,b,top,corner,sharedIndex) {
    const f=frame(a,b);
    const {panel,band,block,face,graded,length}=f, mid=length/2, z=1.73;
    const attic=top-(corner?2.046:5.434);
    const ledge=corner?22.61:27.8, h=corner?17.446:24.384;
    const center=corner?5.116:6.096;
    // Plate 3. The outer shafts stand inside the returns. Centre the
    // minor arches in the clear spans between the four pedestals.
    const outer=1.95, inner=8.39;
    const offset=(mid-outer+inner)*.5;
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
      [outer,mid-inner,mid+inner,length-outer];
    const piers=corner?[list[0],list[3]]:list;
    const half=corner?1.34:1.63;
    for (let i=0;i<4;i++) {
      const x=list[i];
      const shared=i===sharedIndex && (i===3?'return':'front');
      shaft(f,x,corner,shared);
      if (corner && (i===1 || i===2)) continue;
      // Break the main cornice out over the shafts. Above the
      // pairs at the corners, return it flush around the angle.
      const pier=(depth,back,y,h,c)=>{
        const w=corner ? 1.36-depth : half;
        block(x-w,x+w,depth,back,y,h,c);
      };
      pier(.094,z,fascia+.03,ledge-.52,stone);
      pier(.176,.62,ledge,attic,stone);
      if (!light) {
        pier(.023,.527,ledge-.523,ledge+.25,trim);
        panel(x-half+.068,x+half-.068,.07,ledge-1.39,ledge-.523,shadow);
        panel(x-half+.068,x+half-.068,.067,fascia+.321,fascia+.551,sill);
        panel(x-half+.2,x+half-.2,.121,ledge+.412,attic-.576,wall);
        band(x-half,x+half,.051,.31,attic-.62,attic-.43,trim);
        if (corner) {
          // Circular recess on the corner pedestals in plate 2.
          const at=(j,r,d)=>[x+r*cos(j*PI/8),(ledge+attic)/2+r*sin(j*PI/8),d];
          for (let j=0;j<16;j++) {
            graded(at(j,.79,.099),at(j,.912,.043),at(j+1,.912,.043),at(j+1,.79,.099),
              j<8?shadow:trim,j<8?trim:sill);
          }
        }
      }
      if (!corner) finial(f,x,top,false,i);
    }
    panel(0,length,.66,ledge-1.392,ledge-.523,shadow);
    band(0,length,.066,z,ledge-.53,ledge,trim);
    band(0,length,.038,1.092,attic-.313,attic,trim);
    if (!light) {
      band(0,length,.513,z,ledge-1.55,ledge-1.38,stone);
      panel(.451,length-.451,.422,ledge+.758,ledge+1.024,sill);
      panel(.451,length-.451,.419,ledge+1.024,ledge+1.182,trim);
      panel(.451,length-.451,.442,attic-1.49,attic-1.28,sill);
      panel(.451,length-.451,.443,attic-1.36,attic-1.131,stone);
      // Two scales of teeth beneath the projecting lip, visible in
      // the oblique west view and along the northern return.
      const count=corner?20:38;
      for (let i=0;i<count;i++) {
        const x=length*(i+.5)/count;
        const depth=piers.some(u=>Math.abs(u-x)<half) ? .039 : .448;
        panel(x-.182,x+.182,depth,ledge-.918,ledge-.519,trim);
        for (const d of sides) {
          const u=x+d*length/(count*4);
          panel(u-.127,u+.127,depth+.024,ledge-1.33,ledge-.997,wall);
        }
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
    const high=pavilionFace(l,a,part.height_m,true,3);
    pavilionFace(a,r,part.height_m,true,0);
    // One staff at each vertex of the upper square (plates 1 and 2).
    // Two visible fronts must not double the outermost staff.
    const square=[l,a,r,t];
    square.forEach((p,j)=>finial(frame(p,square[(j+1)%4]),1.36,part.height_m,true,j));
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

  // Engineering News, 1 Sept 1892, p. 194 and supplement. The cross
  // section distinguishes the lower gallery ridge, the arched covering
  // and a hipped lantern. Centre the described steel span in the mapped
  // nave rather than carrying it to the edges of the longer plan mark.
  const roof=nave.roof, high=nave.height_m;
  function ring(u,v,part=nave) {
    const [a,b,c,d]=part.pts;
    const at=(s,t)=>blend(blend(a,b,s),blend(d,c,s),t);
    return [at(u,v),at(1-u,v),at(1-u,1-v),at(u,1-v)];
  }
  // The band of lights in plates 1, 3 and 5 runs nearly to the
  // corners. Estimate the set-back from the gallery and corner returns.
  const apron=depth=>ring(depth/len(hall.pts[0],hall.pts[1]),depth/len(hall.pts[0],hall.pts[3]),hall);
  const ft=.3048, court=1275+10/12, span=380, lanternWidth=152;
  const length=len(nave.pts[0],nave.pts[1]), width=len(nave.pts[0],nave.pts[3]);
  // In the half-plan the hip walks run on the diagonal. Express each
  // successive perimeter by its horizontal run inward from the arch foot.
  const section=run=>ring(.5-(court/2-run)*ft/length,.5-(span/2-run)*ft/width);
  const runToLantern=(span-lanternWidth)/2, lantern=section(runToLantern);
  const eave=high-21*ft;
  function rail(a,b,base,top) {
    vertex(a,base,metal); vertex(b,top,metal); vertex(b,top+.101,metal);
    vertex(a,base,metal); vertex(b,top+.101,metal); vertex(a,base+.101,metal);
  }
  function hip(lo,hi,y,h,color,seams=false,walk=false) {
    for (let i=0;i<4;i++) {
      const k=(i+1)%4;
      strip(lo[i],lo[k],datum+y,datum+h,color,hi[k],hi[i]);
      if (!seams) continue;
      const at=(r,t)=>blend(r[i],r[k],t);
      const lower=len(lo[i],lo[k]), upper=len(hi[i],hi[k]);
      const seam=(t,u)=>{
        strip(at(lo,t),at(lo,t+.213/lower),datum+y+.091,datum+h+.091,
          metal,at(hi,u+.213/upper),at(hi,u));
      };
      if (walk && i%2===0) {
        // Purlins span 50 ft between the eighteen main arches, except
        // for a 73 ft 6 in central bay. Keep these marks parallel.
        for (let j=0;j<9;j++) for (const d of sides) {
          const dx=d*(36.75+50*j)*ft;
          seam(.5+dx/lower,.5+dx/upper);
        }
      } else {
        const n=i%2?6:26;
        for (let j=walk?1:0;j<n;j++) seam(j/n,j/n);
      }
      if (walk) {
        // Interpret the dark strips in plates 1 and 21 as railed walks
        // on each curved hip. Centre each across the seam so that
        // successive sections meet even as the slopes narrow.
        const foot=(row,offset)=>{
          const next=row[offset>0?k:(i+3)%4];
          return blend(row[i],next,Math.abs(offset)/len(row[i],next));
        };
        const a=foot(lo,1.19), b=foot(hi,1.19);
        strip(lo[i],a,datum+y+.157,datum+h+.157,'#3e4241',b,hi[i]);
        strip(foot(lo,-1.19),lo[i],datum+y+.157,datum+h+.157,'#3e4241',hi[i],foot(hi,-1.19));
        if (!light) {
          for (const side of sides) {
            const w=1.062*side;
            const p=foot(lo,w), q=foot(hi,w), r=foot(lo,w+.108);
            rail(p,q,datum+y+1.111,datum+h+1.111);
            rail(q,p,datum+h+1.111,datum+y+1.111);
            strip(p,r,datum+y+.136,datum+y+1.214,metal);
            strip(r,p,datum+y+.136,datum+y+1.214,metal);
          }
        }
      }
    }
  }
  function lights(pts,start,h,n,ratio) {
    for (let i=0;i<4;i++) {
      const {panel,length,window}=frame(pts[i],pts[(i+1)%4]);
      const upper=pts===lantern, count=i%2?Math.ceil(n*ratio):n;
      const inset=upper ? 1.22 : 0, edge=upper ? .135 : .056;
      const pitch=(length-2*inset)/count;
      const bottom=start+(upper ? .412 : .159), top=h-(upper ? .816 : .151);
      panel(0,length,0,start,h,stone);
      for (let j=0;j<count;j++) {
        const l=inset+(j+edge)*pitch,r=inset+(j+1-edge)*pitch;
        if (upper || light) panel(l,r,-.043,bottom,top,dark);
        else window(l,r,-.054,start+.142,h-.166,false,'#475458');
      }
      if (upper && !light) {
        // Strong horizontal frame and small repeating blocks immediately
        // over the louvres in Official Views, plates 1 and 21.
        panel(0,length,-.07,h-.807,h-.398,metal);
        for (let j=0;j<count;j++) {
          const x=inset+(j+.5)*pitch;
          panel(x-.236,x+.236,-.105,h-.785,h-.396,stone);
        }
      }
    }
  }
  const belt=apron(15.24), skirt=apron(20.85);
  hip(belt,belt,nave.base_m,20.56,roof);
  hip(belt,skirt,20.56,24.2,metal);
  lights(skirt,24.2,27.1,152,.43);

  // The gallery roof has two slopes. Its hidden valley
  // stops above the continuous gallery slab. Plate 3 shows the joints
  // in the outer slope and the high band of lights immediately below.
  const crest=apron(31.1), heel=apron(47.53), peak=115*ft;
  hip(skirt,crest,27.1,peak,roof,!light);
  if (!light) for (const t of [.24,.49,.74]) {
    const row=k=>skirt.map((p,i)=>blend(p,crest[i],k));
    const y=k=>27.166+(peak-27.1)*k;
    hip(row(t),row(t+.012),y(t),y(t+.012),metal);
  }
  hip(crest,heel,peak,27.1,roof,!light);
  const spring=(96+8/12)*ft, foot=section(0);
  hip(heel,foot,27.1,cap+.31,metal);
  hip(foot,foot,cap+.31,spring,'#687776');

  // Straight lower haunch and curved shoulder of the great roof.
  // Trace the sectional profile in feet up to the lantern sill.
  // The darker strip on the slope follows plates 1 and 21.
  const profile=[[18,115],[39,136],[59,156],[72,169],[85,180],[99,190],[runToLantern,199]];
  let last=foot, y=spring;
  for (const [run,level] of profile) {
    if (light && (run===59 || run===85)) continue;
    const row=run===runToLantern ? lantern : section(run);
    hip(last,row,y,level*ft,run===39?'#677b7d':roof,true,true);
    last=row;
    y=level*ft;
  }
  // About eighteen dark openings across the short face in plate 21.
  lights(lantern,y,eave-.324,108,1/6);
  const ridge=section(runToLantern+.55);
  hip(lantern,ridge,eave-.324,eave,metal);
  if (!light) for (let i=0;i<4;i++) {
    // Dark terminals above the four hip walks in plates 1 and 21.
    const {length,band,post}=frame(lantern[i],lantern[(i+1)%4]);
    band(0,length,-.222,.21,y,y+.296,stone);
    band(0,length,-.269,.218,eave-.704,eave-.36,stone);
    post(.512,.544,eave-.679,eave+.246,.309,.661,metal,6);
    post(.512,.544,eave+.246,eave+1.027,.661,.101,metal,6);
  }
  // The longitudinal section turns the pitch down over both ends.
  const [a,b,c,d]=ridge, inset=len(a,d)/(2*len(a,b));
  const northEnd=blend(a,d,.5), southEnd=blend(b,c,.5);
  const l=blend(northEnd,southEnd,inset), r=blend(southEnd,northEnd,inset);
  strip(a,b,datum+eave,datum+high,roof,r,l);
  strip(c,d,datum+eave,datum+high,roof,l,r);
  for (const [p,q,t] of [[b,c,r],[d,a,l]]) {
    vertex(p,datum+eave,roof); vertex(q,datum+eave,roof); vertex(t,datum+high,roof);
  }
}
