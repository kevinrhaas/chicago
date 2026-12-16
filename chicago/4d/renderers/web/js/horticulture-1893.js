// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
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
    const {face}=f, p=(i,t)=>[x+t*cos(i*PI/4),y+t*sin(i*PI/4),z];
    for (let i=0;i<8;i++) face(pale,p(i,r*.642),p(i,r),p(i+1,r),p(i+1,r*.642));
  }

  // Low arcade with a relief frieze under the open parapet. Plate 43
  // gives six main lights on either side of the central door.
  function gallery(f,l,r,z,n,h,rich) {
    const {panel,band,post,face}=f;
    const pitch=(r-l)/n;
    const top=rich?6.468:h-1.198;
    const base=rich ? 2.173 : 1.943;
    panel(l,r,z,low,h,wall);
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
      window(f,x,pitch*.772,z-.108,base,top-.112,false,!light && rich);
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
    gallery(f,0,f.L,.293,21,spring,false);
    gallery(g,0,g.L,.293,21,spring,false);
    for (const [l,r] of [[b,c],[d,a]]) {
      const u=frame(l,r);
      u.panel(0,u.L,.142,low,spring,pale);
      window(u,u.L*.5,2.484,.036,0,5.408,true,false);
    }
    const n=light?4:8;
    function profile(i) {
      const t=PI*i/n;
      const z=.293+(w-.586)*i/n;
      const y=spring+(h-spring)*sin(t);
      return [f.xy(0,z),f.xy(f.L,z),y];
    }
    for (let i=0;i<n;i++) {
      const [p,q,y]=profile(i), [s,t,k]=profile(i+1);
      const tint=front || Math.abs(i+.5-n/2)<n*.23?glass[i%4]:zinc;
      strip(p,q,datum+y,datum+k,tint,t,s);
      if (i>0) {
        strip(p,q,datum+y,datum+y+.067,iron);
        strip(q,p,datum+y,datum+y+.067,iron);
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
    // Official Views 43 and 57 show a dark shoulder below the lantern,
    // broad decorated meridians and much finer vertical bars. Approximate
    // the visible seven tiers of lights plus the solid shoulder in Full.
    const courses=light?7:8;
    const panes=light?2:11;
    const glints=['#abc0bc','#c1d4ce','#bad0ce','#dce6db'];
    const at=(i,t,r)=>mix(center,mix(pts[i],pts[(i+1)%count],t),r);
    function ring(y,h,r,s,color) {
      for (let i=0;i<count;i++) {
        strip(at(i,0,r),at(i,1,r),datum+y,datum+h,color,at(i,1,s),at(i,0,s));
      }
    }
    // A broad circular curb carries the glass above the lower hall roof.
    ring(dome.base_m,11.875,1,1,iron);
    ring(11.875,12.865,1,.9,pale);
    ring(12.865,13.27,.9,.9,iron);
    for (let j=0;j<courses;j++) {
      const start=j*1.288/courses, end=(j+1)*1.288/courses;
      const lo=.899*cos(start), hi=.899*cos(end);
      const a=13.27+16.787*sin(start), b=13.27+16.787*sin(end);
      for (let i=0;i<count;i++) {
        const shoulder=j===courses-1;
        // Graduate each pane group in the batch's vertex colours. The
        // photographs constrain contrast but not the hue of the glass.
        const base=glass[(3*i+j)%4], head=glints[(i+2*j)%4];
        const p=at(i,0,lo), q=at(i,1,lo), s=at(i,0,hi), t=at(i,1,hi);
        if (shoulder) strip(p,q,datum+a,datum+b,zinc,t,s);
        else {
          vertex(p,datum+a,base); vertex(q,datum+a,base); vertex(t,datum+b,head);
          vertex(p,datum+a,base); vertex(t,datum+b,head); vertex(s,datum+b,head);
          for (let k=1;k<panes;k++) {
            const u=k/panes, v=u+(light ? .011 : .008);
            strip(at(i,u,lo+.002),at(i,v,lo+.002),datum+a+.028,datum+b+.028,
              zinc,at(i,v,hi+.002),at(i,u,hi+.002));
          }
        }
        if (light) {
          strip(at(i,0,lo+.003),at(i,.059,lo+.003),datum+a+.034,datum+b+.034,
            iron,at(i,.059,hi+.003),at(i,0,hi+.003));
        } else {
          // Two sloping faces give the main rib a lit arris. Seat the
          // crossbar along the chord so it stays above steep and flat panes.
          const rib=(k,r,y)=>vertex(at(i,k*.028,r+(k===1 ? .006 : .003)),
            datum+y+(k===1 ? .15 : .06),k===1?pale:zinc);
          for (let u=0;u<2;u++) {
            const v=u+1;
            rib(u,lo,a); rib(v,lo,a); rib(v,hi,b);
            rib(u,lo,a); rib(v,hi,b); rib(u,hi,b);
          }
          const edge=lo+.003+(hi-lo)*.047;
          strip(at(i,0,lo+.003),at(i,1,lo+.003),datum+a+.046,datum+a+.046+(b-a)*.047,
            zinc,at(i,1,edge),at(i,0,edge));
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
    peak(pts.map(p=>mix(center,p,.093)),datum+33.966,center,datum+summit,zinc);
    for (let i=0;i<count;i++) {
      strip(at(i,0,.205),at(i,.148,.205),datum+30.772,datum+32.19,pale);
      if (!light) {
        strip(at(i,0,.212),at(i,.267,.212),datum+32.638,datum+33.096,iron,
          at(i,.191,.212),at(i,.071,.212));
      }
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
    const steps=[[10.655,8.676],[12.807,8.676],[13.106,8.892],[15.506,8.158],[17.36,6.41],[18.712,3.3]];
    for (let j=1;j<steps.length;j++) {
      const [a,r]=steps[j-1], [b,s]=steps[j];
      for (let i=0;i<n;i++) {
        strip(at(i,r),at(i+1,r),datum+a,datum+b,j===1?stone:j===2?white:zinc,at(i+1,s),at(i,s));
        if (!light || j>=3) {
          strip(at(i,r+.047),at(i+.054,r+.047),datum+a,datum+b,pale,at(i+.054,s+.047),at(i,s+.047));
        }
      }
    }
    peak(Array.from({length:n},(_,i)=>at(i,3.3)),datum+18.712,f.xy(x,z),datum+19.2,zinc);
    for (let i=0;i<n;i++) {
      strip(at(i,3.3),at(i+.267,3.3),datum+18.691,datum+19.704,pale);
      strip(at(i,3.33),at(i+1,3.33),datum+19.427,datum+19.612,white);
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
    for (let j=-1;j<=1;j++) {
      const u=x+j*.619, z=j===0 ? .938 : .663, k=j===0?1.038:.676;
      const h=2.87+k*2.559;
      post(u,z,2.866,h-.89*k,.417*k,.226*k,pale,6);
      post(u,z,h-.893*k,h,.216*k,.309*k,white,6);
      post(u,z,h,h+.318*k,.121*k,.192*k,pale,5);
      post(u,z,h+.318*k,h+.468*k,.192*k,.043*k,white,5);
      if (!light) {
        for (let i=0;i<7;i++) {
          const a=PI*(i+1)/8;
          limb([u-.385*cos(a)*k,2.888,z-.386*sin(a)*k],[u-.244*cos(a+.347)*k,h-.803*k,z-.21*sin(a)*k],.084*k,.026*k);
        }
        const side=j || d;
        post(u-.067*side,z+.012,h+.189*k,h+.411*k,.221*k,.134*k,stone,8);
        post(u-.084*side,z+.039,h+.382*k,h+.53*k,.137*k,.035*k,white,7);
        for (const s of sides) {
          const raised=side===s;
          const elbow=[u+s*.441*k,h+(raised ? .073 : -.533)*k,z-.182*k];
          const hand=[u+s*(raised ? .355 : .507)*k,h+(raised ? .457 : -.283)*k,z-.416*k];
          limb([u+s*.195*k,h-.14*k,z],elbow,.146*k,.108*k);
          limb(elbow,hand,.108*k,.066*k);
          const [xx,yy,zz]=hand;
          for (let i=0;i<5;i++) {
            const a=i*PI*.4;
            post(xx+cos(a)*.108*k,zz+sin(a)*.108*k,yy-.078*k,yy+.141*k,.135*k,.038*k,i%2?white:pale,5);
          }
        }
        continue;
      }
      for (const s of sides) {
        const end=h+(s===d ? .303 : -.504)*k, reach=u+s*.579*k;
        const a=[u-.105,h-.312*k,z-.217],b=[u+.095,h-.067*k,z-.217];
        const c=[reach,end,z-.339],e=[reach,end+.148*k,z-.339];
        if (s>0) face(white,a,c,e,b);
        else face(white,b,e,c,a);
      }
    }
  }

  function entrance(f) {
    const {L,panel,band,block,post,face,pane}=f;
    const mid=L/2, r=4.416, spring=6.87, l=mid-r, t=mid+r, back=5.153;
    panel(l,t,back,low,spring+r+.11,dark);
    for (let j=0;j<3;j++) {
      const x=mid+(j-1)*2.516;
      pane(x-1.14,x+1.14,back-.121,.049,3.02,true);
      pane(x-1.14,x+1.14,back-.132,3.195,4.713);
    }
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
        face(bronze,[mid,spring,back-.109],arc(b,r-.318,back-.109),arc(a,r-.318,back-.109));
      }
    }
    for (const d of sides) {
      const x=mid+d*6.68;
      block(x-1.739,x+1.739,1.13,6.02,low,12.132,wall);
      const edge=mid+d*r;
      panel(edge-.55,edge+.55,1.16,low,spring,pale);
      const z=d<0?1.16:back, q=d<0?back:1.16;
      face(stone,[edge,low,z],[edge,low,q],[edge,spring,q],[edge,spring,z]);
      post(edge,1.443,.057,6.363,.421,.339,white,light?6:10);
      post(edge,1.443,6.355,6.808,.384,.599,pale,6);
      block(edge-.667,edge+.667,.829,2.32,6.77,7.071,white);
      sculpture(f,x,d);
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
        crest(f,mid+(j-4)*.856,5.438,4.675,.43);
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
  gallery(f,0,mid-8.284,front,6,eave,true);
  gallery(f,mid+8.284,f.L-.016,front,6,eave,true);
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
