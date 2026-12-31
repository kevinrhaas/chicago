// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
import { ballRows, drapedRows, limbForm, smoothProfile, turnedForm } from './round-profile-1893.js';
// W. L. B. Jenney's Horticultural Building. Official Views 43 and 57,
// Jackson's East Entrance, the Brooklyn Museum panorama, and Flinn pp. 79–84.
// Build directly into the district's pickable, vertex-coloured tile.
export function drawHorticulture(record,datum,bottom,{light,strip,vertex,slab,peak}) {
  const [north,south,backN,frontN,backS,frontS,hall,dome,...lights]=record.parts;
  const low=bottom-datum, wall=hall.wall, white='#fff6df', pale='#d9cebb';
  const stone='#c4b79e', shade='#887c65', dark='#373933', iron='#668476', zinc='#47675f';
  const glass=['#9db4ac','#adc2ba','#92ada6','#b3c7c1'], bronze='#796747';
  const {PI,cos,sin}=Math, sides=[-1,1];
  const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  function frame(a,b) {
    const L=len(a,b), c=(b[0]-a[0])/L,s=(b[1]-a[1])/L;
    const xy=(x,z)=>[a[0]+x*c-z*s,a[1]+x*s+z*c];
    function at([x,y,z],color,u,v) { vertex(xy(x,z),datum+y,color,u,v); }
    function face(color,p,q,r,t) {
      at(p,color); at(q,color); at(r,color);
      if (t) { at(p,color); at(r,color); at(t,color); }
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
    function post(x,z,y,h,w,r,color,n=6) {
      const p=(i,r)=>xy(x+r*cos(2*PI*i/n),z+r*sin(2*PI*i/n));
      for (let i=0;i<n;i++) strip(p(i,w),p(i+1,w),datum+y,datum+h,color,p(i+1,r),p(i,r));
    }
    function pane(l,r,z,y,h,door=false) {
      const u=(door?113:1)/256,v=u+109/256;
      const p=[l,y,z],q=[r,y,z],a=[r,h,z],b=[l,h,z];
      const col=door?'#805f46':'#829d91';
      at(p,col,u,0); at(q,col,v,0); at(a,col,v,1);
      at(p,col,u,0); at(a,col,v,1); at(b,col,u,1);
    }
    return {L,xy,face,panel,band,block,post,pane};
  }

  // Half-round glazing over two or three lights. One bay of the curtain
  // is narrower than an arch on the two-storey end pavilions.
  function window(f,x,w,z,base,head,door,detail,flat=false) {
    const {face,pane,panel}=f;
    const r=w*.5, spring=flat?head:head-r;
    pane(x-r,x+r,z,base,spring,door);
    if (!flat) {
      const n=light?4:6;
      const p=(i,t)=>[x+t*cos(PI*i/n),spring+t*sin(PI*i/n),z];
      for (let i=0;i<n;i++) {
        face(dark,[x,spring,z],p(i,r),p(i+1,r));
        if (detail) face(white,p(i,r),p(i,r+.135),p(i+1,r+.135),p(i+1,r));
      }
    }
    if (detail) {
      panel(x-r-.102,x+r+.102,z-.046,base-.127,base,white);
      panel(x-r-.067,x+r+.067,z-.058,spring-.075,spring+.063,pale);
      if (!flat) panel(x-.028,x+.028,z-.049,spring,head-.052,pale);
    }
  }

  function flag(f,x,z,y,h,sign) {
    f.post(x,z,y,h,.054,.034,bronze,light?3:4);
    roofFlag(vertex,f.xy(x,z),f.xy(x+sign*.736,z+.164),datum+h-.075,1.306,light,
      {colors:[zinc],tip:0});
  }

  function crest(f,x,y,z,r) {
    // T-4576: the big wreaths were octagons; twenty sides in Full, the chain links stay cheap.
    const n=light||r<.25?8:r<.5?12:20, {face}=f, p=(i,t)=>[x+t*cos(i*2*PI/n),y+t*sin(i*2*PI/n),z];
    for (let i=0;i<n;i++) face(pale,p(i,r*.642),p(i,r),p(i+1,r),p(i+1,r*.642));
  }

  // Plate 43. The lagoon side has paired lights below a continuous
  // impost, with the displays set back in the shade of the arcade.
  function conservatoryBay(f,x,pitch,z,base,top,index) {
    const {panel,band,face}=f;
    const r=pitch*.386, l=x-r, t=x+r, spring=top-r-.151, back=z+.793;
    panel(x-pitch/2,l,z,base,top,wall);
    panel(t,x+pitch/2,z,base,top,wall);
    panel(l,t,back,base,top,index%3===1?'#3d4548':'#3c413e');
    face(stone,[l,base,z],[l,base,back],[l,spring,back],[l,spring,z]);
    face(stone,[t,base,back],[t,base,z],[t,spring,z],[t,spring,back]);
    band(l-.1,t+.1,z-.196,back,base-.154,base,white);
    const n=light?4:8;
    const arc=(i,d,depth)=>[x+d*cos(PI*i/n),spring+d*sin(PI*i/n),depth];
    for (let i=0;i<n;i++) {
      const a=arc(i,r,z), b=arc(i+1,r,z);
      face(wall,b,a,[a[0],top,z],[b[0],top,z]);
      face(shade,a,b,arc(i+1,r,back),arc(i,r,back));
      if (!light) face(white,arc(i,r,z-.083),arc(i,r+.126,z-.083),
        arc(i+1,r+.126,z-.083),arc(i+1,r,z-.083));
    }
    panel(l,t,z+.117,spring-.084,spring+.056,pale);
    panel(x-.046,x+.046,z+.128,base,spring,pale);
    if (!light) {
      for (const d of sides) {
        const u=x+d*r*.5;
        panel(u-.023,u+.023,z+.141,base,spring,iron);
      }
      panel(l,t,z+.148,spring-.743,spring-.697,iron);
    }

    // A staggered display below the meeting rail. The individual pots
    // and folded foliage are interpretations, not a planting inventory.
    const k=(index+Math.floor(f.L))*PI*(3-Math.sqrt(5));
    const u=x+.357*sin(k), floor=base+.318;
    const height=1.467+.472*cos(k*2), count=light?5:9;
    const soil=z+.466;
    face('#92533a',[u-.223,base,soil],[u+.223,base,soil],
      [u+.308,floor,soil],[u-.308,floor,soil]);
    panel(u-.348,u+.348,soil-.035,floor-.072,floor,'#c8895e');
    for (let i=0;i<count;i++) {
      const a=i/(count-1)*2-1;
      const dx=a*(1.045+.109*cos(k+i)), dy=height*(1-.617*a*a)*(.91+.18*sin(i*4+k));
      const width=.083+.059*cos(i+k)**2, d=soil+.047+.109*sin(i*2+k);
      const foot=[u,floor-.028,soil+.071], tip=[u+dx,floor+dy,d];
      const p=[u+.49*dx,floor+.69*dy];
      const b=[p[0]+width,p[1]-width*a,d+.081], c=[p[0]-width,p[1]+width*a,d+.081];
      if (light) face('#779454',foot,b,tip,c);
      else {
        face(i%2?'#597841':'#446845',foot,b,tip);
        face(i%2?'#92ac5c':'#749448',foot,tip,c);
      }
    }
    if (index%3===1) return;
    // The guide lists begonias among the July flowers. Offset the low
    // flowering plants to the bright side of the taller foliage.
    const side=u>x?-1:1, cx=x+side*.82, near=soil-.125;
    face('#92533a',[cx-.17,base,near],[cx+.17,base,near],
      [cx+.222,base+.246,near],[cx-.222,base+.246,near]);
    const stem=[cx,base+.221,near-.02];
    for (let j=-1;j<=1;j++) {
      const a=cx+.294*j, b=base+.672+.142*sin(k+j*3.71);
      face('#537738',stem,[a+.239,b-.212,near],[a,b,near],[a-.228,b-.152,near]);
      const flower=(u,v,d=0)=>[a+u,b+v,near-.055-d];
      const petals=index%2?'#edccb0':'#da7a60';
      face(petals,flower(0,-.126),flower(.128,.024),flower(-.03,.122),flower(-.124,.022));
      if (!light) face('#ffca76',flower(-.06,-.039,.022),flower(.064,-.049,.022),flower(0,.067,.022));
    }
  }

  // Low arcade with a relief frieze under the open parapet. Plate 43
  // gives six main lights on either side of the central door.
  function gallery(f,l,r,z,n,h,rich,planted=false) {
    const {panel,band,post,face}=f;
    const pitch=(r-l)/n;
    const top=rich?6.468:h-1.198;
    const base=rich ? 2.173 : 1.943;
    if (planted) {
      panel(l,r,z,low,base,wall);
      panel(l,r,z,top,h,wall);
    } else panel(l,r,z,low,h,wall);
    panel(l,r,z-.058,low,.687,stone);
    panel(l,r,z-.089,.682,.948,pale);
    panel(l,r,z-.154,base-.317,base-.196,pale);
    band(l,r,z-.204,z+.024,top+.211,top+.457,white);
    if (rich) {
      panel(l,r,z-.084,top+.533,h-.932,pale);
      panel(l,r,z-.097,top+.664,top+.747,stone);
      panel(l,r,z-.097,h-1.415,h-1.322,stone);
      band(l,r,z-.329,z+.052,h-1.18,h-.865,white);
      panel(l,r,z-.099,h-.866,h-.119,stone);
      panel(l,r,z-.228,h-.178,h,white);
    }
    for (let i=0;i<n;i++) {
      const x=l+(i+.5)*pitch;
      if (planted) conservatoryBay(f,x,pitch,z,base,top,i);
      else window(f,x,pitch*.772,z-.108,base,top-.112,false,!light && rich);
      if (i && rich) {
        const u=x-pitch/2;
        if (light) panel(u-.143,u+.143,z-.173,base-.18,top+.219,white);
        else {
          post(u,z-.166,base-.176,top+.217,.137,.109,white,5);
          panel(u-.239,u+.239,z-.263,top-.105,top+.189,pale);
        }
      }
      if (rich) {
        const y=(top+h-.54)*.5;
        if (!light) {
          const base=z-.191;
          crest(f,x,y,base,.706);
          // Paired garlands sweep from each medallion toward a raised knot.
          for (const sign of sides) {
            const loop=(t,dh)=>[x+sign*(.532+t*(pitch*.5-.536)),y+.63*t-.359*sin(PI*t)+dh,base-.043];
            for (let j=0;j<3;j++) {
              const u=j/3,v=(j+1)/3;
              if (sign>0) face(white,loop(u,-.139),loop(v,-.139),loop(v,.111),loop(u,.111));
              else face(white,loop(v,-.139),loop(u,-.139),loop(u,.111),loop(v,.111));
            }
          }
          panel(x-.377,x+.377,z-.184,1.087,1.603,stone);
          panel(x-.286,x+.286,z-.215,1.149,1.549,pale);
        }
        for (const d of sides) {
          const a=[x,y-.28,z-.214],b=[x+.461*d,y-.395,z-.214],c=[x+.387*d,y+.021,z-.214];
          if (d>0) face(white,a,b,c);
          else face(white,a,c,b);
          const u=x+d*pitch*.254;
          panel(u-.066,u+.066,z-.168,h-.86,h-.139,white);
        }
        panel(x-.132,x+.132,z-.194,h-.867,h-.148,white);
      }
    }
  }

  // The two long exhibition wings leave open courts. The rear (pomology)
  // roofs give less area to glazing than the floriculture wings on the east.
  function curtain(part,front) {
    const [a,b,c,d]=part.pts, h=part.height_m;
    const f=frame(a,b), g=frame(c,d), w=len(a,d);
    const spring=front?7.715:6.895;
    gallery(f,0,f.L,.293,21,spring,false,front);
    gallery(g,0,g.L,.293,21,spring,false);
    for (const [l,r] of [[b,c],[d,a]]) {
      const u=frame(l,r);
      u.panel(0,u.L,.142,low,spring,pale);
      window(u,u.L*.5,2.484,.036,0,5.408,true,false);
    }
    const n=light?4:8;
    const depth=j=>front ? .27*sin(PI*j/n) : 0;
    function profile(i) {
      const t=PI*i/n;
      const z=.293+(w-.586)*i/n;
      const y=spring+(h-spring)*sin(t);
      return [f.xy(0,z),f.xy(f.L,z),y];
    }
    for (let i=0;i<n;i++) {
      const [p,q,y]=profile(i), [s,t,k]=profile(i+1);
      const tint=front || Math.abs(i+.5-n/2)<n*.23?glass[i%4]:zinc;
      // Dark iron shows through the gallery glazing on plate 43.
      // Seat the reflected panes inside the outer hoops. Meet the
      // wall exactly at both ends of the barrel.
      strip(p,q,datum+y-depth(i),datum+k-depth(i+1),tint,t,s);
      if (i>0) {
        strip(p,q,datum+y,datum+y+.067,iron);
        strip(q,p,datum+y,datum+y+.067,iron);
      }
      if (front && i>0) {
        // The shadowed purlin runs below the exposed sash.
        const z=depth(i)*.62;
        strip(p,q,datum+y-z,datum+y-z+.063,dark);
        strip(q,p,datum+y-z,datum+y-z+.063,dark);
      }
      if (i<n-1) {
        vertex(q,datum+y,pale); vertex(t,datum+k,pale); vertex(profile(n)[1],datum+spring,pale);
        vertex(p,datum+y,pale); vertex(profile(n)[0],datum+spring,pale); vertex(s,datum+k,pale);
      }
      // Plate 43 shows intermediate sash bars between the arcade piers.
      const bars=front && !light?42:21;
      for (let j=0;j<bars;j++) {
        const a=j/bars,b=a+(j%2 && bars===42 ? .0009 : .0019);
        strip(mix(p,q,a),mix(p,q,b),datum+y+.036,datum+k+.036,iron,mix(s,t,b),mix(s,t,a));
        if (front && !light && j%2===0) {
          const u=(j+.035)/bars,v=(j+1.965)/bars;
          strip(mix(p,q,u),mix(p,q,u+.00086),datum+y-.72*depth(i),datum+k-.72*depth(i+1),
            dark,mix(s,t,v+.00086),mix(s,t,v));
        }
      }
    }
    if (front) for (let i=1;i<21;i+=2) {
      const x=f.L*i/21;
      f.panel(x-.151,x+.151,.062,spring-.357,spring+.364,white);
      flag(f,x,.141,spring+.283,spring+3.658,1);
    }
  }

  function endHall(part) {
    const {pts,height_m:h}=part;
    for (let i=0;i<4;i++) {
      const edge=frame(pts[i],pts[(i+1)%4]);
      const f=frame(edge.xy(.016,.313),edge.xy(edge.L-.016,.313));
      const {panel,band,L}=f;
      const end=i%2===1;
      const count=end?9:17, pitch=L/count;
      panel(0,L,0,low,h,wall);
      panel(0,L,-.036,low,.787,stone);
      band(0,L,-.226,.014,6.213,6.654,white);
      band(0,L,-.266,.062,h-1.228,h-.946,white);
      panel(0,L,-.045,h-.907,h-.211,pale);
      panel(0,L,-.131,h-.207,h,white);
      for (let k=0;k<count;k++) {
        const x=(k+.5)*pitch;
        const entrance=k===1 || k===count-2;
        window(f,x,pitch*(entrance ? .89 : .721),-.084,entrance ? .047 : 1.118,5.528,entrance,end && !light);
        for (const d of sides) {
          window(f,x+d*.203*pitch,.308*pitch,-.083,7.447,11.243,false,false,true);
        }
        if (k && (!light || end)) {
          panel(x-pitch*.5-.113,x-pitch*.5+.113,-.147,.724,h-1.171,white);
        }
        if (k%3===1 && !light) {
          f.post(x,.346,h-.016,h+.531,.169,.331,pale,5);
          f.post(x,.346,h+.531,h+.804,.33,.068,white,5);
        }
      }
    }
    // A low hipped end roof sits below the four mapped strips of skylight.
    const [a,b,c,d]=pts;
    const m=mix(a,d,.5),n=mix(b,c,.5),l=mix(m,n,.165),r=mix(m,n,.835);
    strip(a,b,datum+h,datum+h+2.633,part.roof,r,l);
    strip(c,d,datum+h,datum+h+2.633,part.roof,l,r);
    for (const [p,q,t] of [[b,c,r],[d,a,l]]) {
      vertex(p,datum+h,part.roof); vertex(q,datum+h,part.roof); vertex(t,datum+h+2.633,part.roof);
    }
  }

  function skylight(part) {
    const [a,b,c,d]=part.pts;
    const base=datum+part.base_m, h=datum+part.height_m;
    const start=mix(a,d,.5), end=mix(b,c,.5);
    for (const [p,q,s,t] of [[a,b,start,end],[c,d,end,start]]) {
      strip(p,q,base,h,part.roof,t,s);
      const n=light?4:11;
      for (let j=0;j<n;j++) {
        const u=j/n,v=u+.006;
        strip(mix(p,q,u),mix(p,q,v),base+.033,h+.033,zinc,mix(s,t,v),mix(s,t,u));
      }
    }
    for (const [p,q,t] of [[b,c,end],[d,a,start]]) {
      vertex(p,base,part.roof); vertex(q,base,part.roof); vertex(t,h,part.roof);
    }
  }

  // The registered ring supplies each of the 24 major divisions. Subdivide
  // the glass *within* these chords, keeping even the ribs inside the ring.
  function crystal() {
    const pts=dome.pts, count=pts.length, summit=dome.height_m;
    const center=pts.reduce((v,p)=>[v[0]+p[0]/count,v[1]+p[1]/count],[0,0]);
    // T-4468. Official Views 43 and 57 show a dark shoulder below the lantern,
    // broad decorated meridians and much finer vertical bars. Approximate
    // the visible seven tiers of lights plus the solid shoulder in Full.
    const courses=light?7:8;
    const panes=light?3:8;
    const glints=['#879f9c','#c1d4ce','#8ba7a7','#dce6db'];
    // T-4576. Between two ribs the glass, its bars and the curbs ran straight, so the
    // dome was a 24-sided pyramid of flat gores, each lit as one plane. In Full every point
    // between ribs now sits on the circle through them, and each gore turns in four.
    const reach=pts.map(p=>len(center,p)), turn=light?1:4;
    const at=(i,t,r)=>{
      const q=mix(pts[i],pts[(i+1)%count],t);
      if (light) return mix(center,q,r);
      return mix(center,q,r*(reach[i]+(reach[(i+1)%count]-reach[i])*t)/len(center,q));
    };
    function ring(y,h,r,s,color) {
      for (let i=0;i<count;i++) for (let k=0;k<turn;k++) {
        const u=k/turn, v=(k+1)/turn;
        strip(at(i,u,r),at(i,v,r),datum+y,datum+h,color,at(i,v,s),at(i,u,s));
      }
    }
    // A broad circular curb carries the glass above the lower hall roof.
    ring(dome.base_m,11.875,1,1,iron);
    ring(11.875,12.865,1,.9,pale);
    ring(12.865,13.27,.9,.9,iron);
    // The iron and the secondary bars in the existing glazing finish
    // sit at different depths. Narrowing the inner arch on both axes
    // brings its foot and crown under the eaves without moving the ribs.
    const arc=(j,inset=0)=>{
      const angle=j*1.288/courses;
      const d=j===0 || j>=courses-1 ? 0 : inset;
      return {r:(.899-d/28.5)*cos(angle), y:13.27+(16.787-d)*sin(angle)};
    };
    for (let j=0;j<courses;j++) {
      const {r:lo,y:a}=arc(j), {r:hi,y:b}=arc(j+1);
      const pane0=arc(j,.42), pane1=arc(j+1,.42);
      const tie0=arc(j,.28), tie1=arc(j+1,.28);
      for (let i=0;i<count;i++) {
        const shoulder=j===courses-1;
        if (shoulder) for (let k=0;k<turn;k++) {
          strip(at(i,k/turn,lo),at(i,(k+1)/turn,lo),datum+a,datum+b,zinc,at(i,(k+1)/turn,hi),at(i,k/turn,hi));
        } else {
          const base=glass[(3*i+j)%4], head=glints[(i+2*j)%4];
          for (let k=0;k<turn;k++) {
            const u=k/turn, v=(k+1)/turn;
            const p=at(i,u,pane0.r), q=at(i,v,pane0.r), s=at(i,u,pane1.r), t=at(i,v,pane1.r);
            vertex(p,datum+pane0.y,base); vertex(q,datum+pane0.y,base); vertex(t,datum+pane1.y,head);
            vertex(p,datum+pane0.y,base); vertex(t,datum+pane1.y,head); vertex(s,datum+pane1.y,head);
          }
          // Plate 43 shows a vertical tie and crossing stays behind
          // the fine bars. Keep each stay on the inner chord, offset
          // from the sash, so their overlap changes along the bank.
          // (A stay that crosses the gore bends round with it, in as many steps.)
          const tie=(u,v,width,color)=>{
            const n=u===v?1:turn;
            for (let k=0;k<n;k++) {
              const e=k/n, g=(k+1)/n, m=u+(v-u)*e, o=u+(v-u)*g;
              const r0=tie0.r+(tie1.r-tie0.r)*e, r1=tie0.r+(tie1.r-tie0.r)*g;
              strip(at(i,m-width,r0),at(i,m+width,r0),datum+tie0.y+(tie1.y-tie0.y)*e,
                datum+tie0.y+(tie1.y-tie0.y)*g,color,at(i,o+width,r1),at(i,o-width,r1));
            }
          };
          tie(.528,.528,.011,dark);
          if (!light && j<5) {
            tie(.042,.986,.005,zinc);
            tie(.986,.042,.005,zinc);
          }
          // Seat both flanks of the main rib on the inner arch.
          for (const u of [0,light ? .059 : .056]) {
            const rise=light ? .034 : .06;
            const face=[[lo+.003,a+rise],[pane0.r,pane0.y],[pane1.r,pane1.y],[hi+.003,b+rise]];
            if (u===0) face.reverse();
            for (const v of [0,1,2,0,2,3]) vertex(at(i,u,face[v][0]),datum+face[v][1],iron);
          }
          for (let k=1;k<panes;k++) {
            const u=k/panes, v=u+(light ? .018 : .010);
            strip(at(i,u,lo+.002),at(i,v,lo+.002),datum+a+.028,datum+b+.028,
              zinc,at(i,v,hi+.002),at(i,u,hi+.002));
          }
        }
        if (light) {
          strip(at(i,0,lo+.003),at(i,.059,lo+.003),datum+a+.034,datum+b+.034,
            iron,at(i,.059,hi+.003),at(i,0,hi+.003));
        } else {
          // Two sloping faces give the main rib a lit arris.
          const rib=(k,r,y)=>vertex(at(i,k*.028,r+(k===1 ? .006 : .003)),
            datum+y+(k===1 ? .15 : .06),k===1?pale:zinc);
          for (let u=0;u<2;u++) {
            const v=u+1;
            rib(u,lo,a); rib(v,lo,a); rib(v,hi,b);
            rib(u,lo,a); rib(v,hi,b); rib(u,hi,b);
          }
          // Relief on each rib, treated as bosses at this scale.
          if (!shoulder) for (const u of [.2,.5,.8]) {
            const petal=(x,t,cap)=>{
              const center=x===.028;
              const offset=cap ? .011 : center ? .006 : .003;
              const rise=cap ? .265 : center ? .15 : .06;
              vertex(at(i,x,lo+(hi-lo)*t+offset),datum+a+(b-a)*t+rise,cap?pale:dark);
            };
            const corners=[[0,u],[.028,u-.099],[.056,u],[.028,u+.099]];
            for (let k=0;k<4;k++) {
              petal(...corners[k],false);
              petal(...corners[(k+1)%4],false);
              petal(.028,u,true);
            }
          }
        }
        const edge=lo+.003+(hi-lo)*.058;
        for (let k=0;k<turn;k++) {
          strip(at(i,k/turn,lo+.003),at(i,(k+1)/turn,lo+.003),datum+a+.046,datum+a+.046+(b-a)*.058,
            dark,at(i,(k+1)/turn,edge),at(i,k/turn,edge));
        }
      }
    }
    const r=.899*cos(1.288);
    ring(13.27+16.787*sin(1.288),30.226,r,.247,zinc);
    ring(30.226,30.773,.247,.203,iron);
    ring(30.773,32.179,.203,.203,dark);
    ring(31.205,31.306,.204,.204,pale);
    ring(32.179,32.368,.203,.209,iron);
    ring(32.368,32.659,.209,.209,zinc);
    ring(32.659,33.966,.209,.093,zinc);
    ring(33.023,33.112,.212,.212,pale);
    peak(pts.map(p=>mix(center,p,.093)),datum+33.966,center,datum+summit,zinc);
    for (let i=0;i<count;i++) {
      strip(at(i,0,.205),at(i,.148,.205),datum+30.772,datum+32.19,pale);
      strip(at(i,0,.209),at(i,.267,.209),datum+32.638,datum+33.096,iron,
        at(i,.191,.212),at(i,.071,.212));
    }
    // The staff rises above the 113-foot dome in both lagoon photographs.
    const f=frame(center,[center[0]+1,center[1]]);
    f.post(0,0,summit-.073,summit+1.321,.672,.18,bronze,8);
    f.post(0,0,summit+1.315,summit+10.723,.091,.056,bronze,6);
    // Approximate the long hanging streamer stretched out by the wind.
    roofFlag(vertex,f.xy(0,0),f.xy(-5.92,1.225),datum+summit+10.553,1.79,light,
      {colors:[zinc],tip:0});
  }

  function cupola(f,x,z) {
    const n=12;
    const at=(i,r)=>f.xy(x+r*cos(i*2*PI/n),z+r*sin(i*2*PI/n));
    // T-4576. Twelve flat sides and three straight slopes drew these small domes as cut
    // gems against the sky. The twelve ribs stay; the shell between two ribs now turns in
    // three (Light two) steps, and the zinc follows a curve through its four measured points.
    const turn=light?2:3;
    const steps=[[10.655,8.676,stone],[12.807,8.676,stone],[13.106,8.892,white],
      ...smoothProfile([[13.106,8.892],[15.506,8.158,zinc],[17.36,6.41,zinc],[18.712,3.3,zinc]],light?2:4).slice(1)];
    for (let j=1;j<steps.length;j++) {
      const [a,r]=steps[j-1], [b,s,color]=steps[j];
      for (let i=0;i<n;i++) {
        for (let k=0;k<turn;k++) {
          const u=i+k/turn, v=i+(k+1)/turn;
          strip(at(u,r),at(v,r),datum+a,datum+b,color,at(v,s),at(u,s));
        }
        if (!light || j>=3) {
          strip(at(i,r+.047),at(i+.054,r+.047),datum+a,datum+b,pale,at(i+.054,s+.047),at(i,s+.047));
        }
      }
    }
    peak(Array.from({length:n*turn},(_,i)=>at(i/turn,3.3)),datum+18.712,f.xy(x,z),datum+19.2,zinc);
    for (let i=0;i<n;i++) {
      strip(at(i,3.3),at(i+.267,3.3),datum+18.691,datum+19.704,pale);
      strip(at(i,3.33),at(i+1,3.33),datum+19.427,datum+19.612,white);
      // Plate 43 shows an openwork crown at the foot of the flag.
      // Keep the near rail as well as the inside face of its far return.
      strip(at(i+1,3.31),at(i,3.31),datum+19.427,datum+19.612,pale);
      strip(at(i+.267,3.29),at(i,3.29),datum+18.691,datum+19.704,stone);
      if (!light) {
        for (const u of [.125,.995]) {
          strip(at(i+u,3.36),at(i+u+.094,3.36),datum+18.867,datum+19.485,pale,
            at(i+1.12-u+.094,3.36),at(i+1.12-u,3.36));
        }
      }
    }
  }

  // The entrance frieze and the year on the attic are legible in Jackson's
  // East Entrance. Letter strokes are part of the same opaque mesh.
  function inscription(f,text,x,y,z,width,h) {
    const strokes={
      H:['0006','4046','0343'],O:['100105163645413010'],
      R:['060040424303','2346'],T:['0040','2026'],I:['0040','2026','0646'],
      C:['401001051646'],U:['000516364540'],L:['000646'],E:['40000646','0333'],
      1:['112026','0646'],8:['104043030110','030516364543'],
      9:['030110404516','0343'],3:['0040451605','2343'],
    };
    const pitch=width/text.length;
    for (let j=0;j<text.length;j++) for (const line of strokes[text[j]]) {
      const point=i=>[x-width/2+pitch*(j+.167+Number(line[i])*.166),y+h*(1-Number(line[i+1])/6)];
      for (let i=2;i<line.length;i+=2) {
        const [a,b]=point(i-2),[c,d]=point(i);
        const scale=.034/Math.hypot(c-a,d-b);
        const u=(d-b)*scale,v=(a-c)*scale;
        f.face(shade,[a+u,b+v,z],[c+u,d+v,z],[c-u,d-v,z],[a-u,b-v,z]);
      }
    }
  }

  function sculpture(f,x,d) {
    // Taft's groups on the pedestals. Drape and gestures are approximate.
    const {block,post,face}=f;
    // Tapered limbs turned at the elbow, bunches of flowers and skirt folds.
    function limb([a,b,c],[u,v,w],r,t) {
      const slope=Math.atan2(v-b,u-a);
      const q=(i,x,y,z,k)=>{
        const angle=2*PI*i/6, reach=k*cos(angle);
        return [x-sin(slope)*reach,y+cos(slope)*reach,z+sin(angle)*k];
      };
      for (let i=0;i<6;i++) {
        face(white,q(i,a,b,c,r),q(i+1,a,b,c,r),q(i+1,u,v,w,t),q(i,u,v,w,t));
      }
    }
    block(x-1.015,x+1.015,.078,1.584,low,2.729,stone);
    block(x-1.116,x+1.116,.015,1.644,2.601,2.877,white);
    if (!light) {
      block(x-1.057,x+1.057,.036,1.61,.004,.29,pale);
      block(x-.859,x+.859,.032,.196,.429,2.413,pale);
      block(x-.747,x+.747,.014,.189,.516,2.305,wall);
    }
    // T-4576. Each figure was a stack of six-sided posts with stick arms. Turn it as one
    // draped body instead: oval in plan, gathered at the waist, the skirt falling in folds
    // that die out toward the girdle, a head and knot of hair, arms bent at the elbow and
    // flowers in the hands. Places, heights and gestures are the earlier ones; a statue is
    // still a liberty of pose (the plates give the groups, not the modelling).
    const turned=(rows,n,color)=>turnedForm(face,rows,n,color);
    const ball=(center,radii,n,stacks,color)=>turned(ballRows(center,radii,stacks),n,color);
    const sleeve=(joints,radii,n,color)=>limbForm(face,joints,radii,n,color);
    for (let j=-1;j<=1;j++) {
      const u=x+j*.619, z=j===0 ? .938 : .663, k=j===0?1.038:.676;
      const y0=2.866, h=y0+2.42*k, side=j || d, n=light?8:24;
      // The weight rests on one hip: the upper rows lean a little toward the raised arm.
      turned(drapedRows([u,y0,z],k,side*.035,light),n,white);
      const head=[u+side*.05*k,y0+2.83*k,z-.02*k];
      ball(head,[.15*k,.2*k,.165*k],light?6:10,light?3:6,white);
      if (!light) ball([head[0],head[1]+.06*k,head[2]+.15*k],[.1*k,.095*k,.09*k],6,4,pale);
      for (const s of sides) {
        const raised=side===s;
        const shoulder=[u+s*.29*k,h-.07*k,z];
        const elbow=[u+s*.5*k,h+(raised ? .17 : -.45)*k,z-.182*k];
        const hand=[u+s*(raised ? .4 : .54)*k,h+(raised ? .6 : -.2)*k,z-.416*k];
        sleeve([shoulder,elbow,hand],[.11*k,.085*k,.055*k],light?4:8,white);
        if (light) continue;
        ball(hand,[.07*k,.08*k,.07*k],6,4,white);
        const [xx,yy,zz]=hand;
        for (let i=0;i<5;i++) {
          const a=i*PI*.4;
          ball([xx+cos(a)*.11*k,yy+.13*k+(i%2)*.04*k,zz+sin(a)*.11*k],
            [.085*k,.07*k,.085*k],5,3,i%2?white:pale);
        }
        ball([xx,yy+.24*k,zz],[.09*k,.075*k,.09*k],5,3,pale);
      }
    }
  }

  // Jackson's East Entrance. Each pair of glazed leaves sits below a
  // square-and-circle transom with four inward-bowed petals.
  function doorPair(f,x,z) {
    const {panel,face}=f, w=1.14, y=3.954;
    panel(x-w,x+w,z,.063,4.713,'#3d4548');
    for (const d of sides) {
      const u=x+d*1.093;
      panel(u-.058,u+.058,z-.064,.053,4.713,pale);
      if (!light) {
        const a=x+d*.536;
        panel(a-.483,a+.483,z-.047,1.393,1.453,bronze);
        panel(a-.483,a+.483,z-.047,2.144,2.181,shade);
        for (let i=0;i<4;i++)
          panel(a-.482,a+.482,z-.04,.459+i*.103,.499+i*.103,bronze);
        f.block(a-.491,a+.491,z-.161,z-.035,1.06,1.14,'#826b4f');
      }
    }
    panel(x-.055,x+.055,z-.081,.067,3.052,pale);
    panel(x-w,x+w,z-.071,.048,.392,shade);
    f.band(x-w,x+w,z-.126,z+.019,3.006,3.196,pale);
    const square=.415;
    for (let i=0;i<4;i++) {
      const c=cos(i*PI/2),s=sin(i*PI/2);
      const a=(u,v)=>[x+c*u-s*v,y+s*u+c*v,z-.035];
      const dx=i%2?.75:1.038, dy=i%2?1.038:.75;
      face(shade,a(-square,square),a(square,square),a(square,square+.036),a(-square,square+.036));
      face(shade,a(-.016,square),a(.016,square),a(.016,dy),a(-.016,dy));
      face(shade,a(square,square-.023),a(dx,dy-.04),a(dx-.03,dy),a(square-.02,square));
      if (!light) {
        const curve=(j,r)=>a(r*cos(j*PI/8),r*sin(j*PI/8));
        const petal=(j,r)=>a(square-r*sin(j*PI/8),square-r*cos(j*PI/8));
        for (let j=0;j<4;j++) {
          face(bronze,curve(j,.386),curve(j,square),curve(j+1,square),curve(j+1,.386));
          face(shade,petal(j,square),petal(j,.386),petal(j+1,.386),petal(j+1,square));
        }
      }
    }
  }

  function fanlight(f,mid,spring,r,back) {
    const {face,band}=f, z=back-.158;
    const p=(angle,r,d=z)=>[mid+r*cos(angle),spring+r*sin(angle),d];
    const count=light?8:16;
    band(mid-r,mid+r,z-.236,back,spring-.275,spring,pale);
    for (let i=0;i<count;i++) {
      const a=i*PI/count,b=(i+1)*PI/count;
      // Glass beyond a solid relief, with a smaller concentric rail.
      face(i%2?'#3d4548':'#3c413e',p(a,2.22),p(a,r-.264),p(b,r-.264),p(b,2.22));
      const ridge=p((a+b)*.5,2.22,z-.142);
      face(bronze,p(0,0,z-.12),p(a,2.22,z-.073),ridge);
      face(shade,p(0,0,z-.12),ridge,p(b,2.22,z-.073));
      const ring=(inner,outer,d,col)=>face(col,p(a,inner,d),p(a,outer,d),p(b,outer,d),p(b,inner,d));
      ring(2.132,2.323,z-.151,bronze);
      ring(r-.287,r-.119,z-.143,stone);
      if (!light) ring(3.26,3.305,z-.06,shade);
      if (i>0) {
        face(bronze,p(a-.032,2.273,z-.135),p(a-.011,r-.249,z-.135),
          p(a+.011,r-.249,z-.135),p(a+.032,2.273,z-.135));
        if (!light) {
          const [x,y]=p(a,2.629);
          crest(f,x,y,z-.173,.158);
        }
      }
    }
  }

  // Flinn p. 81 records rows of giant cacti either side of the approach.
  // Show the ends of both rows in the returns behind the fair walk.
  function cactus(f,x,z,h,side) {
    const {post,xy}=f;
    const n=light?6:10, earth='#533f2c', clay='#b9724e';
    const ring=(u,r)=>Array.from({length:n},(_,i)=>xy(u+r*cos(i*2*PI/n),z+r*sin(i*2*PI/n)));
    post(x,z,low,.528,.268,.388,clay,n);
    post(x,z,.528,.633,.414,.414,'#ce8861',n);
    slab(ring(x,.414),datum+.633,earth);
    function stem(u,y,top,r) {
      const green='#467353', tip='#7d9956';
      post(u,z,y,top-r,r*.81,r,green,n);
      peak(ring(u,r),datum+top-r,xy(u,z),datum+top,tip);
      if (!light) {
        for (let i=0;i<n;i++) {
          const a=i*2*PI/n;
          const rib=(d,k)=>xy(u+d*cos(a+k),z+d*sin(a+k));
          strip(rib(.83*r,0),rib(.83*r,.128),datum+y,datum+top-r,
            tip,rib(1.025*r,.128),rib(1.025*r,0));
        }
      }
    }
    stem(x,.633,h,.192);
    for (const d of sides) {
      const y=.633+(h-.633)*(d===side?.46:.29), branch=x+d*.313;
      // Sweep the elbow from inside the main stem to the side shoot.
      const start=ring(x+d*.075,.061), bend=ring(x+d*.244,.128), end=ring(branch,.108*.81);
      for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(start[i],start[j],datum+y,datum+y+.135,'#467353',bend[j],bend[i]);
        strip(bend[i],bend[j],datum+y+.135,datum+y+.262,'#467353',end[j],end[i]);
      }
      stem(branch,y+.262,h-(d===side?.365:.767),.108);
    }
  }

  function entrance(f) {
    const {L,panel,band,block,post,face}=f;
    const mid=L/2, r=4.416, spring=6.87, l=mid-r, t=mid+r, back=5.153;
    panel(l,t,back,low,spring,stone);
    panel(l,t,back,spring,spring+r+.11,dark);
    for (const d of sides) {
      const u=mid+d*4.006;
      block(u-.296,u+.296,back-.126,back,.261,4.718,pale);
      if (!light) {
        for (const [y,h] of [[.515,2.893],[3.28,4.573]]) {
          panel(u-.227,u+.227,back-.178,y,h,shade);
          panel(u-.173,u+.173,back-.201,y+.076,h-.076,stone);
        }
        for (const dx of [1.258,3.672]) {
          const v=mid+d*dx;
          for (const y of [.274,3.327]) {
            panel(v-.082,v+.082,back-.172,y,y+(y>3?1.309:2.521),bronze);
          }
        }
      }
    }
    for (let j=-1;j<=1;j++) doorPair(f,mid+j*2.516,back-.121);
    fanlight(f,mid,spring,r,back);
    band(l,t,1.144,back,low,.044,stone);
    band(l,t,back-.341,back,4.827,6.066,pale);
    const n=light?10:18;
    const arc=(a,r,z)=>[mid-r*cos(a),spring+r*sin(a),z];
    for (let i=0;i<n;i++) {
      const a=i*PI/n,b=(i+1)*PI/n;
      const p=arc(a,r,1.162),q=arc(b,r,1.162),u=arc(a,r+.526,1.162),v=arc(b,r+.526,1.162);
      face(white,p,q,v,u);
      face(wall,u,v,[v[0],12.131,1.162],[u[0],12.131,1.162]);
      face(stone,p,arc(a,r,back),arc(b,r,back),q);
      if (!light) {
        const aa=a+.021, bb=b-.021;
        face(shade,arc(aa,r-.035,1.832),arc(aa,r-.035,3.582),
          arc(bb,r-.035,3.582),arc(bb,r-.035,1.832));
        face(white,arc(a,r+.255,1.081),arc(b,r+.255,1.081),
          arc(b,r+.321,1.081),arc(a,r+.321,1.081));
        face(shade,arc(aa,r-.036,1.443),arc(aa,r-.036,1.741),
          arc(bb,r-.036,1.741),arc(bb,r-.036,1.443));
      }
    }
    // Projecting key and festoons sit in front of the arch mouldings.
    face(pale,[mid-.211,11.174,.874],[mid+.211,11.174,.874],
      [mid+.392,12.102,.983],[mid-.392,12.102,.983]);
    if (!light) crest(f,mid,11.733,.841,.267);
    for (const d of sides) {
      const x=mid+d*6.68;
      const swag=(t,dy)=>[mid+d*(1.38+3.074*t),11.824-.802*sin(t*PI)+dy,.979];
      const segments=light?4:8;
      for (let j=0;j<segments;j++) {
        const u=d===1?j/segments:(j+1)/segments, v=u+d/segments;
        face(stone,swag(u,-.162),swag(v,-.162),swag(v,.083),swag(u,.083));
        if (!light) {
          const [a,b]=swag((u+v)/2,0);
          crest(f,a,b,.901,.147);
        }
      }
      if (!light) {
        const u=mid+d*4.45;
        crest(f,u,11.683,.938,.29);
        for (let j=0;j<6;j++) {
          crest(f,u+d*.219*sin(j*PI/5),11.32-.34*j,.969,.201-.009*j);
        }
      }
      block(x-1.739,x+1.739,1.13,6.02,low,12.132,wall);
      const edge=mid+d*r;
      panel(edge-.55,edge+.55,1.16,low,spring,pale);
      const z=d<0?1.16:back, q=d<0?back:1.16;
      face(stone,[edge,low,z],[edge,low,q],[edge,spring,q],[edge,spring,z]);
      post(edge,1.443,.057,6.363,.421,.339,white,light?6:10);
      post(edge,1.443,6.355,6.808,.384,.599,pale,6);
      block(edge-.667,edge+.667,.829,2.32,6.77,7.071,white);
      sculpture(f,x,d);
      cactus(f,mid+d*9.081,.473,2.751+d*.158,d);
      cactus(f,mid+d*10.116,1.011,2.219-d*.119,-d);
      if (!light) {
        for (let j=1;j<13;j++) panel(x-1.683,x+1.683,1.101,j*.849,j*.849+.025,stone);
        // Ionic scrolls, paired rosettes, pendants and moulded plinth.
        for (const s of sides) {
          crest(f,edge+s*.376,6.484,.926,.198);
          for (let i=0;i<6;i++) {
            const u=x+s*(.89+.335*sin(i*PI/5));
            crest(f,u,10.072-i*.36,.972,.228);
            const v=x+s*(.976-i*.181);
            post(v,1.022,7.73-i*.183,8.26-i*.184,.014,.139,white,5);
          }
        }
        post(edge,1.443,.004,.378,.593,.568,pale,10);
        post(edge,1.443,.375,.582,.562,.404,white,10);
        crest(f,x,9.16,.975,.912);
        crest(f,x,12.968,.953,.574);
      }
    }
    block(mid-8.411,mid+8.411,1.082,6.891,12.127,15.341,wall);
    panel(mid-8.387,mid+8.387,1.43,11.657,12.128,stone);
    panel(mid+8.411,mid-8.411,6.891,11.652,15.341,pale);
    for (const d of sides) {
      const x=mid+d*9.463;
      block(x-1.122,x+1.122,1.391,4.793,11.357,12.121,pale);
      post(x,1.734,12.12,12.863,.294,.141,white,5);
    }
    for (const y of [12.079,13.667,15.295]) band(mid-8.674,mid+8.674,.81,1.207,y,y+.207,white);
    if (!light) {
      for (let j=0;j<32;j++) {
        const x=mid+(j-15.5)*.512;
        block(x-.138,x+.138,.897,1.108,13.514,13.723,white);
      }
      for (let j=0;j<9;j++) {
        const x=mid+(j-4)*.856;
        crest(f,x,5.438,4.675,.238);
        panel(x-.07,x+.07,4.598,5.271,5.788,stone);
        if (j<8) {
          for (let i=0;i<4;i++) {
            const sweep=(k,dy)=>[x+.214*k,5.497-.276*sin(PI*k/4)+dy,4.631];
            face(white,sweep(i,-.126),sweep(i+1,-.126),sweep(i+1,.051),sweep(i,.051));
          }
        }
      }
      inscription(f,'HORTICULTURE',mid,12.588,.964,10.745,.876);
      inscription(f,'1893',mid,14.339,.952,2.13,.648);
    }
    for (const d of sides) {
      const x=mid+d*7.336;
      post(x,1.414,15.341,16.214,.356,.563,stone,6);
      flag(f,x,1.414,16.213,20.723,d);
    }
  }

  // Curtain walls, courts and the pair of flanking domes are visible in
  // the Brooklyn Museum panorama. The open courts retain the map gaps.
  endHall(north); endHall(south);
  for (const part of lights) skylight(part);
  for (const part of [backN,backS,frontN,frontS]) curtain(part,part===frontN || part===frontS);
  const [a,b,c,d]=hall.pts;
  const f=frame(d,a), mid=f.L/2;
  const front=1.754, eave=11.66;
  gallery(f,0,mid-8.284,front,6,eave,true,true);
  gallery(f,mid+8.284,f.L-.016,front,6,eave,true,true);
  entrance(f);
  for (const x of [9.68,f.L-9.68]) cupola(f,x,12.2);
  for (const x of [1.261,mid-10.06,mid+10.06,f.L-1.261]) {
    f.post(x,1.673,eave-.11,eave+2.433,.371,.128,pale,5);
    flag(f,x,1.673,eave+2.423,eave+6.473,x<mid?1:-1);
  }
  for (const [p,q] of [[a,b],[c,d]]) {
    const u=frame(p,q);
    gallery(u,0,u.L,.351,24,eave,true);
  }
  const rear=frame(b,c);
  gallery(rear,0,rear.L,.329,17,eave,false);
  slab([a,b,c,d],datum+eave,hall.roof);
  crystal();
}
