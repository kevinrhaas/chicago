// SPDX-License-Identifier: GPL-3.0-or-later
// Midway lot 10, the Volcano of Kilauea, at the left of Official Views 105 (the café is vienna-cafe-1893.js).
// See WEST-FORK.md for the photographed faces and the conjectural returns.
import { lettering } from './fair-signs-1893.js';
import { viennaCafe } from './vienna-cafe-1893.js';

const timber='#643b27', shade='#342728', trim='#d09a59', cream='#faebc9';
const glass='#3d484c', slate='#544d44', linen='#e7d4ac';
const {sin,cos,PI,hypot}=Math;

// x runs along the street face and z into the lot. Use both traced end
// depths so the roof and the steps stay within the original plan.
function frame({vertex,strip,light},part,datum) {
  const [a,b,c,d]=part.pts;
  const dist=(p,q)=>hypot(p[0]-q[0],p[1]-q[1]);
  const width=dist(a,b), depth=(dist(a,d)+dist(b,c))/2;
  function xy(x,z) {
    const u=x/width+.5, v=z/depth;
    return [0,1].map(i=>(1-v)*(a[i]+u*(b[i]-a[i]))+v*(d[i]+u*(c[i]-d[i])));
  }
  const at=([x,y,z],t)=>vertex(xy(x,z),datum+y,t);
  function face(t,p,q,r,s) {
    at(p,t); at(q,t); at(r,t);
    if(s){ at(p,t); at(r,t); at(s,t); }
  }
  function panel(l,r,z,y,h,t) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,t);
  }
  function box(l,r,f,b,y,h,t) {
    const pts=[xy(l,f),xy(r,f),xy(r,b),xy(l,b)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,t);
    face(t,[l,h,f],[r,h,f],[r,h,b],[l,h,b]);
    if(y>0) face(t,[l,y,b],[r,y,b],[r,y,f],[l,y,f]);
  }
  // Reverse one reflected side, retaining the exposed face after a flip.
  function side(sign,t,...points) {
    if(sign<0) points.reverse();
    face(t,...points);
  }
  function beam(x,y,u,v,z,w,t) {
    const k=w*.5/hypot(v-y,u-x),dx=k*(v-y),dy=k*(x-u);
    face(t,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  return {xy,face,panel,box,beam,side,width,depth};
}

// The Dream City, "The Volcano of Kilauea", IIT 00034041. The two
// advertisements occupy successive facets to the right of the statue.
// Use the drum itself as the ground for the sign painter's strokes.
function volcanoSigns(walls,vertex,datum,light) {
  // Rows were measured with a lower camera; plate 105's visitors set its eye five metres higher.
  const lift=y=>5.5+(y-2.6)*1.06;
  const ink='#44302b', outline='#ffefc6';
  function paint(i) {
    const [e,n]=walls[i],dx=walls[i+1][0]-e,dn=walls[i+1][1]-n;
    const w=hypot(dx,dn);
    // Horizontal positions are fractions of one face. Offsets follow
    // the normal rather than the drum radius, even across the wide words.
    const face=(color,a,b,c,d)=>{
      function put([u,y,z]) {
        vertex([e+u*dx+z*dn/w,n+u*dn-z*dx/w],datum+lift(y),color);
      }
      put(a); put(b); put(c);
      if(d) { put(a); put(c); put(d); }
    };
    function line(word,l,r,y,h) {
      lettering(face,word,(l+r)/2,y,.037,r-l,h,ink);
    }
    // Narrow triangular A, long initial H and P, bent L and flared K
    // in the display lettering. Each word has a different silhouette.
    function title(word,x,y,w,h) {
      const advance={H:12,A:12,W:15,I:5,K:11,L:9,U:11,E:10,P:10};
      const scale=w/([...word].reduce((s,c)=>s+advance[c]+1,0)-1);
      function glyph(c,x,y,z,color) {
        const p=(u,v)=>[x+u*scale,y+h*v/10,z];
        function bar(l,r,b,t) { face(color,p(l,b),p(r,b),p(r,t),p(l,t)); }
        switch(c) {
          case 'H':
            face(color,p(0,-3),p(3.4,-2.6),p(3.4,12.7),p(.8,12));
            bar(8.5,12,-1.6,12); bar(2.5,9.5,6.4,8.9);
            break;
          case 'A':
            face(color,p(0,0),p(3,0),p(7.5,10),p(4.3,10));
            face(color,p(8.7,0),p(12,0),p(8.1,10),p(5,10));
            bar(2,10,1.6,3.6);
            break;
          case 'K':
            bar(.3,3.5,0,10);
            face(color,p(1.2,4),p(10,9),p(7.7,10.7),p(1.2,7));
            face(color,p(7.8,0),p(11,0),p(7,8),p(4.1,7));
            break;
          case 'I': bar(.5,4.5,0,10); break;
          case 'L':
            bar(0,3.2,0,10); bar(1,8.8,0,2);
            face(color,p(6.6,2),p(8.8,1),p(8.7,3.5));
            break;
          case 'E':
            bar(0,3.2,0,10); bar(1,9.5,7.9,10);
            bar(1,8,4.6,6.3); bar(1,9.7,0,2.2);
            break;
          case 'P':
            bar(.1,2.74,-2.6,8.7);
            lettering(face,c,x+5*scale,y,z,10*scale,h,color);
            break;
          default: lettering(face,c,x+advance[c]*scale/2,y,z,advance[c]*scale,h,color);
        }
      }
      for(const c of word) {
        if(!light) glyph(c,x-.01,y-.105,.022,outline);
        glyph(c,x,y,.042,ink);
        x+=scale*(advance[c]+1);
      }
    }
    function smallCaps(word,l,r,y,h) {
      const split=l+(r-l)*1.21/(word.length+.21);
      line(word[0],l,split,y,h);
      line(word.slice(1),split+.005,r,y,h*.72);
    }
    // The f in both 'of' groups descends below the running line.
    function of(l,y,h) {
      line('O',l,l+.049,y,h);
      const p=(u,v)=>[l+.01*u,y+v*h,.037];
      face(ink,p(6.6,-.33),p(7.7,-.47),p(7.7,1.25),p(6.6,1.23));
      face(ink,p(6.6,1.18),p(7.7,1.14),p(8.65,1.55),p(7.7,1.74));
      face(ink,p(5.39,.84),p(8.56,.84),p(8.56,1.06),p(5.39,1.06));
    }
    function dimensions(y) {
      line('9',.131,.172,y,.355);
      smallCaps('MILES',.191,.344,y,.429);
      smallCaps('AROUND.',.363,.544,y,.417);
      line('1000',.579,.69,y,.328);
      smallCaps('FT.',.705,.775,y,.424);
      smallCaps('DEEP.',.787,.929,y,.41);
    }
    // Plate 105, the two faces nearest the photographer. The word before CRATER is cut by the
    // plate's edge, and so are the first letters of HAWAII and KILAUEA.
    if(i===10) {
      title('HAWAII',.2,12.35,.5,1.5);
      smallCaps('BURNING',.14,.5,10.95,.72); smallCaps('CRATER',.53,.84,10.95,.72);
      title('KILAUEA',.16,8.66,.74,1.4);
      smallCaps('AROUND',.2,.5,7.28,.44); line('1000',.58,.69,7.28,.42); smallCaps('FT.',.705,.775,7.28,.44); smallCaps('DEEP.',.787,.9,7.28,.44);
    } else if(i===11) {
      title('PELE',.1,13.95,.24,1.05); smallCaps('GODDESS',.37,.57,14.1,.6); of(.585,14.1,.4);
      smallCaps('FIRE',.68,.92,13.85,1.25);
    } else if(i===13) {
      title('HAWAII',.145,12.97,.553,1.155);
      title('KILAUEA',.293,11.022,.573,1.139);
      smallCaps('GREATEST',.11,.351,9.79,.47);
      smallCaps('VOLCANO',.373,.641,9.79,.56);
      line('ON',.661,.713,9.79,.215);
      smallCaps('EARTH.',.74,.925,9.79,.44);
      line('IN',.21,.286,8.571,.389);
      line('ACTION.',.304,.872,8.383,.743);
      dimensions(7.291);
    } else {
      title('HAWAII',.163,12.68,.527,1.208);
      smallCaps('PALACE',.122,.402,11.226,.818);
      of(.423,11.207,.378);
      title('PELE',.526,10.843,.353,1.09);
      smallCaps('BURNING',.175,.512,9.675,.637);
      smallCaps('LAKES',.539,.782,9.675,.639);
      of(.17,8.11,.471);
      title('KILAUEA',.28,7.87,.613,1.124);
      dimensions(6.828);
    }
  }
  for(const i of [10,11,13,14]) paint(i);
}

// Plate 105 shows the drum from the west: smooth, dark and unbroken, its name painted straight on
// the plaster, over a low base with a garlanded band and a looped moulding along its top. A great
// figure of Pele crouches on lava rock against the south side, one arm down and the other raised.
// The south face of the rock, the doors under it and the figure's far side are ours.
function panorama(record,datum,bottom,api) {
  const [drum,part]=record.parts, {strip,light,peak}=api;
  const {xy,face,panel,box,width,depth}=frame(api,part,datum);
  const plaster='#a59a84', pale='#e6d8bd', stone='#cdb08a', ledge='#6a5e50';
  const low=bottom-datum,H=drum.height_m,base=part.height_m-12.9;
  const center=[0,1].map(j=>drum.pts.reduce((sum,p)=>sum+p[j],0)/drum.pts.length);
  const ring=k=>drum.pts.map(p=>p.map((v,j)=>center[j]+k*(v-center[j])));
  const walls=ring(.985), eaves=drum.pts, skirting=ring(.9925), crest=ring(.992);
  const swags=(a,b,y,out)=>garland((u,v,d)=>[a[0]+u*(b[0]-a[0])+d*out[0],datum+y+v,a[1]+u*(b[1]-a[1])+d*out[1]],hypot(b[0]-a[0],b[1]-a[1]));
  // One bay of the base's ornament: two festoons and a rosette below, and along the top the looped
  // moulding, rising to a shell over every other loop. `at(u,y,d)` is a point on that stretch of wall.
  function garland(at,length) {
    const put=(t,p,q,r,s)=>{ for(const v of [p,q,r,p,r,s]) api.vertex([v[0],v[2]],v[1],t); };
    const bays=Math.max(1,Math.round(length/(light?3.4:1.7))), n=light?4:10;
    for(let i=0;i<bays;i++) {
      const u=t=>(i+t)/bays;
      for(let k=0;k<n;k++) {
        const a=k/n,b=(k+1)/n, loop=t=>.34+.26*Math.abs(sin(PI*2*t))+(Math.abs(t-.5)<.13?.14:0), dip=t=>-.42-.5*sin(PI*t);
        put(pale,at(u(a),0,.01),at(u(b),0,.01),at(u(b),loop(b),.01),at(u(a),loop(a),.01));
        put(ledge,at(u(a),loop(a)-.1,.05),at(u(b),loop(b)-.1,.05),at(u(b),loop(b),.05),at(u(a),loop(a),.05));
        if(light) continue;
        put(stone,at(u(a),loop(a),.05),at(u(b),loop(b),.05),at(u(b),loop(b),-.05),at(u(a),loop(a),-.05));
        put(ledge,at(u(a),dip(a),.04),at(u(b),dip(b),.04),at(u(b),dip(b)+.13,.03),at(u(a),dip(a)+.13,.03));
      }
      if(light) continue;
      for(let k=0;k<9;k++) {
        const a=2*PI*k/9,b=2*PI*(k+1)/9, c=at(u(.5),-.55,.07), r=.19, w=length;
        const p=q=>at(u(.5)+r*cos(q)/w,-.55+r*sin(q),.02);
        for(const v of [c,p(a),p(b)]) api.vertex([v[0],v[2]],v[1],k%2?ledge:stone);
      }
    }
  }
  for(let i=0;i<walls.length;i++) {
    const j=(i+1)%walls.length, a=walls[i], b=walls[j], p=skirting[i], q=skirting[j];
    strip(a,b,bottom,datum+H-1.5,plaster);
    // the plain board under the roof's edge leans out like a shallow cove
    const w=(t,u,v,y,Y)=>{ for(const [s,h] of [[u[0],y],[u[1],y],[v[1],Y],[u[0],y],[v[1],Y],[v[0],Y]]) api.vertex(s,datum+h,t); };
    w(ledge,[a,b],[eaves[i],eaves[j]],H-1.5,H-.95);
    strip(eaves[i],eaves[j],datum+H-.95,datum+H-.72,pale);
    strip(p,q,bottom,datum+base,plaster);
    for(const [y,Y] of [[base-.12,base],[base-1.5,base-1.4]]) strip(crest[i],crest[j],datum+y,datum+Y,ledge);
    const out=[(q[1]-p[1]),-(q[0]-p[0])], L=hypot(...out);
    swags(p,q,base,out.map(v=>v/L));
    // one framed window to a facet in the base, as plate 105 shows on the nearest
    const at=(x,d)=>[0,1].map(k=>(p[k]+q[k])/2+x*(q[k]-p[k])/L+d*out[k]/L);
    for(const [w,y,Y,d,t] of [[.92,.72,3.02,.04,ledge],[.72,.9,2.84,.055,glass]]) strip(at(-w,d),at(w,d),datum+y,datum+Y,t);
    if(!light) { strip(at(-.72,.075),at(.72,.075),datum+1.84,datum+1.94,pale); strip(at(-1,.12),at(1,.12),datum+.6,datum+.72,pale); strip(at(-1,.12),at(1,.12),datum+3.02,datum+3.14,pale); }
  }
  peak(eaves,datum+H-.72,center,datum+H,drum.roof);
  volcanoSigns(walls,api.vertex,datum,light);

  // The pedestal carries the base's mouldings round under the rock.
  const h=width/2, back=depth-.02;
  box(-h+.05,h-.05,.1,back,low,base,plaster);
  for(const [l,r,f,b] of [[-h+.02,h-.02,.05,back]]) for(const [y,Y] of [[base-.12,base],[base-1.5,base-1.4],[low,.34]]) box(l,r,f,b,y,Y,y>0?ledge:stone);
  const south=[xy(-h+.05,.1),xy(h-.05,.1)], west=[xy(-h+.05,back),xy(-h+.05,.1)], east=[xy(h-.05,.1),xy(h-.05,back)];
  swags(...south,base,[0,-1].map((v,k)=>k?-.05:0)); swags(...west,base,[-.05,0]); swags(...east,base,[.05,0]);
  api.walkEdges?.(part,[...part.pts,part.pts[0]]);
  // doors under the figure, windows either side
  for(const x of [-9.1,-7.2,-5.3,5.3,7.2,9.1]) {
    panel(x-.62,x+.62,.085,.34,base-1.56,ledge); panel(x-.54,x+.54,.07,.4,base-1.62,glass);
    if(!light) { panel(x-.03,x+.03,.06,.4,base-1.62,pale); box(x-.68,x+.68,.02,.1,.3,.38,pale); }
  }
  panel(-3.4,3.4,.06,.02,base-.2,shade);
  for(const x of [-3.5,-1.75,0,1.75,3.5]) box(x-.14,x+.14,.01,.16,0,base-.2,pale);
  panel(-3.6,3.6,.03,base-.66,base-.14,timber);
  lettering(face,'KILAUEA',0,base-.58,.012,4.6,.36,cream,'roman');

  // Lava rock in rough plaster, one tint with the drum. Plate 105 gives its outline from the west:
  // high against the wall, a hollow under a ledge, then lower and broken toward the front.
  const X=8.8, nx=light?16:72, nz=light?5:20, high=part.height_m;
  const noise=(x,z)=>.46*sin(x*1.3+z*1.9)+.31*sin(x*3.1-z*2.7+1.4)+.2*sin(x*6.7+z*5.1+.6)+.13*sin(x*11.3-z*9.1+2.2);
  const crag=(x,z)=>.5-Math.abs(sin(x*1.9+.8*noise(x*.6,z)))*.9;
  const line=[[0,-10.9],[.5,-10.5],[1.1,-10.2],[1.7,-9.9],[2.2,-9],[2.8,-8.5],[3.4,-8.35],[back,-7.9]];
  const top=z=>{ let k=1; while(k<line.length-1&&z>line[k][0]) k++; const [a,h]=line[k-1],[b,H]=line[k], t=Math.min(1,Math.max(0,(z-a)/(b-a))); return high+h+(H-h)*t*t*(3-2*t); };
  function rock(i,j) {
    const x=-X+2*X*i/nx, v=j/nz, z=.08+(back-.08)*Math.max(0,(v-.3)/.7);
    if(!i||i===nx) return [x,base,.08+(back-.08)*v];
    const k=Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/X,2.6)),.8), full=(top(z)-base)*k+(.34*noise(x,z)+.3*crag(x,z))*Math.min(1,k*2.5);
    // the front third of the rows is the broken face that rises from the pedestal
    if(v<.3) { const u=v/.3; return [x+.14*noise(x*2,u*4)*u,base+Math.max(0,full)*u,Math.max(.06,.1+u*(.12+.3*Math.max(0,noise(x*1.4,u*5)+crag(x,u*3))))]; }
    return [x+.13*noise(z*3,x),base+Math.max(.02,full),Math.min(back,Math.max(.06,z+(v>.34&&j<nz?.1*noise(x*2,z+4):.1)))];
  }
  for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
    const a=rock(i,j),b=rock(i+1,j),c=rock(i+1,j+1),d=rock(i,j+1);
    const good=(p,q,r)=>hypot((q[1]-p[1])*(r[2]-p[2])-(q[2]-p[2])*(r[1]-p[1]),(q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2]),(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))>1e-4;
    if(good(a,b,c)) face(lavaRock,a,b,c);
    if(good(a,c,d)) face(lavaRock,a,c,d);
  }
  pele(face,light,part.height_m,back);
}

const lavaRock='#b0a48c';

// The goddess: a round, continuous figure of staff that grows out of the rock. Plate 105 gives her
// from the west, leaning out from the wall with her head bowed: a bare shoulder, a heavy arm that
// hangs and turns in at the wrist, a gown gathered in swags at the waist, hair blown back against
// the wall, one knee over the ledge, and a far arm that lifts a flame of lava. A tree hides the
// rest. `high` is the flame's tip.
function pele(face,light,high,back) {
  const skin='#d9d0ba', cloth='#d2c8b0', hair='#a8997e', lava='#9b8e77', folds='#c0b398';
  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=(a)=>{ const l=hypot(...a)||1; return a.map(v=>v/l); };
  // A limb: a smooth curve through [x, y, z, r, flat] points, y down from the flame, round in section
  // (`flat` squeezes it front to back). Both ends are closed.
  function limb(rows,tint,{n=12,step=3,ripple=0,wave=0}={}) {
    if(light) { n=5; step=1; }
    const R=rows.map(([x,y,z,r,f=1])=>[x,high+y,z,r,f]), path=[];
    for(let i=0;i<R.length-1;i++) for(let k=0;k<step;k++) {
      const [a,b,c,d]=[R[Math.max(0,i-1)],R[i],R[i+1],R[Math.min(R.length-1,i+2)]], t=k/step;
      path.push(b.map((v,j)=>.5*(2*v+(c[j]-a[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(3*v-a[j]-3*c[j]+d[j])*t*t*t)));
    }
    path.push(R.at(-1));
    let side=[1,0,0];
    const rings=path.map((p,i)=>{
      const way=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]).slice(0,3));
      side=unit(sub(side,way.map(v=>v*dot(side,way))));
      const up=cross(way,side);
      return Array.from({length:n},(_,k)=>{
        const a=2*PI*k/n, r=Math.max(.012,p[3])*(1+ripple*sin(a*(wave||5)+i*.35)), c=cos(a)*r, s=sin(a)*r*p[4];
        const q=[0,1,2].map(j=>p[j]+side[j]*c+up[j]*s);
        q[2]=Math.min(back,Math.max(.06,q[2])); q[1]=Math.min(high,q[1]); return q;
      });
    });
    const put=(mid,...q)=>{
      const c=cross(sub(q[1],q[0]),sub(q[2],q[0]));
      if(hypot(...c)<2e-5) return;
      const m=q.reduce((s,v)=>s.map((u,j)=>u+v[j]/3),[0,0,0]);
      face(tint,...(dot(c,sub(m,mid))<0?q:[q[0],q[2],q[1]]));
    };
    for(let i=1;i<rings.length;i++) for(let k=0;k<n;k++) {
      const a=rings[i-1][k],b=rings[i-1][(k+1)%n],c=rings[i][(k+1)%n],d=rings[i][k], m=path[i-1].slice(0,3).map((v,j)=>(v+path[i][j])/2);
      put(m,a,b,c); put(m,a,c,d);
    }
    for(const [i,o] of [[0,1],[rings.length-1,rings.length-2]]) for(let k=1;k<n-1;k++) put(path[o].slice(0,3),rings[i][0],rings[i][k],rings[i][k+1]);
  }
  const many=light?0:1;
  // trunk, from hips sunk in the rock up into the neck
  limb([[0,-8.9,2.5,1,.9],[0,-8.2,2.5,1.1,.86],[0,-7.5,2.55,.98,.82],[0,-6.9,2.55,.8,.84],[0,-6.3,2.42,.86,.84],[0,-5.7,2.22,1,.82],[0,-5.2,2.12,1.06,.74],[0,-4.75,2.16,.98,.6],[0,-4.4,2.12,.58,.72],[0,-4.1,1.98,.33,1],[0,-3.7,1.82,.3,1]],skin,{n:22});
  for(const x of [-.43,.43]) limb([[x*.9,-4.75,1.72,.16],[x*.98,-5.05,1.6,.34],[x*1.02,-5.42,1.52,.44],[x*1,-5.78,1.62,.4],[x*.95,-6.15,1.82,.24]],cloth,{n:16,ripple:.02,wave:7});
  limb([[-.5,-5.5,1.5,.1],[-.2,-5.56,1.36,.2],[.2,-5.56,1.36,.2],[.5,-5.5,1.5,.1]],cloth,{n:10});
  // the gown, gathered over the breast and held by one cord across the shoulder
  limb([[0,-7.3,2.55,.97,.86],[0,-6.9,2.55,.86,.88],[0,-6.3,2.42,.92,.88],[0,-5.75,2.22,1.05,.86],[0,-5.35,2.1,1.1,.77],[0,-5.05,2.1,1.08,.66],[0,-5,2.1,1,.6]],cloth,{n:40,ripple:.03,wave:19});
  limb([[-.5,-5.1,1.32,.05],[-.66,-4.66,1.6,.055],[-.7,-4.3,2.1,.06],[-.72,-4.62,2.6,.055],[-.7,-5.2,2.95,.05]],folds,{n:6});
  // swags of the gown slung round the waist, deepest under the near arm
  for(let k=0;k<(light?2:5);k++) {
    const arc=[], from=-.5+.17*sin(k*2.3), turn=PI*(1.25+.2*sin(k*1.7)), y0=-6.15-.24*k+.06*sin(k*3.1), sag=.22+.16*Math.abs(sin(k*1.3+.4));
    for(let i=0;i<=10;i++) { const t=i/10, a=from+turn*t, r=.86+.045*k+.05*sin(PI*t); arc.push([-sin(a)*r,y0-sag*sin(PI*t)+.1*t,2.5+cos(a)*r*.84,.03+.085*sin(PI*t)]); }
    limb(arc,k%2?folds:cloth,{n:7,step:2,ripple:.1,wave:3});
  }
  // the head, bowed out over the ledge: one ovoid, with jaw, brow, nose and lips drawn on it
  limb([[0,-4.16,1.52,.06,.9],[0,-4.08,1.47,.19,1.05],[0,-3.9,1.47,.31,1.12],[0,-3.66,1.56,.41,1.16],[0,-3.38,1.66,.47,1.18],[0,-3.08,1.76,.49,1.16],[0,-2.8,1.86,.43,1.1],[0,-2.6,1.93,.28,1],[0,-2.52,1.96,.03]],skin,{n:20});
  limb([[0,-3.2,1.2,.03],[0,-3.38,1.1,.075,1.2],[0,-3.56,1.02,.1,1.1],[0,-3.64,1.09,.045]],skin,{n:9,step:2});
  if(many) {
    limb([[-.34,-3.2,1.33,.02],[-.2,-3.12,1.22,.06],[-.06,-3.19,1.17,.03]],skin,{n:7,step:2}); limb([[.34,-3.2,1.33,.02],[.2,-3.12,1.22,.06],[.06,-3.19,1.17,.03]],skin,{n:7,step:2});
    for(const x of [-.19,.19]) limb([[x-.12,-3.33,1.27,.012],[x,-3.31,1.185,.045,.7],[x+.12,-3.33,1.27,.012]],folds,{n:7,step:2});
    limb([[-.15,-3.79,1.17,.012],[-.05,-3.77,1.09,.035],[.05,-3.77,1.09,.035],[.15,-3.79,1.17,.012]],folds,{n:6,step:2}); limb([[-.11,-3.85,1.16,.012],[0,-3.87,1.1,.04],[.11,-3.85,1.16,.012]],skin,{n:6,step:2});
  }
  // hair: a mass over the crown and nape, and heavy waved locks blown back to the wall
  limb([[0,-4.05,2.2,.24],[0,-3.75,2.14,.46,1.05],[0,-3.35,2.06,.55,1.06],[0,-2.95,2.03,.58,1],[0,-2.64,2,.48,.95],[0,-2.44,1.98,.27],[0,-2.38,1.98,.03]],hair,{n:34,ripple:.05,wave:13});
  for(let k=0;k<(light?5:19);k++) {
    const a=k/(light?4:18), side=(k%2?1:-1), x=side*(.1+.5*Math.abs(sin(a*7.3))), y0=-2.5-1.35*a, lift=.16*sin(k*2.1), w=.13+.07*Math.abs(sin(k*1.7));
    limb([[x*.5,y0+.02,1.62+.4*a,.05],[x*.95,y0+.06,2.1,w],[x*1.2,y0-.14+lift,2.62,w*1.25],[x*1.35,y0-.2-lift*.6,3.05,w*1.1],[x*1.5,y0-.46+lift,3.45,w*.95],[x*1.5,y0-.5-lift,3.85,w*.6],[x*1.7,y0-.72+lift,4.1,.03]],hair,{n:9,ripple:.14,wave:3});
  }
  // broken lava behind the hair, where the relief meets the drum
  for(const [x,y,r] of [[-.5,-4.7,.42],[.2,-4,.5],[.8,-4.6,.45],[-.1,-3.2,.34]]) limb([[x,y-1,4.1,r*.7],[x-.1,y-.5,3.95,r],[x+.1,y,4.02,r*.9],[x,y+.6,4.06,r*.6],[x+.05,y+1,4.15,.05]],lavaRock,{n:11,ripple:.2,wave:4});
  // the near arm: a full shoulder, an elbow against the wall, and a wrist turned in
  limb([[-.5,-4.72,2.24,.3],[-.86,-4.62,2.44,.46],[-1.1,-4.95,2.78,.47],[-1.2,-5.5,3.16,.41],[-1.26,-6.05,3.5,.36],[-1.27,-6.5,3.62,.33],[-1.24,-6.95,3.6,.27],[-1.18,-7.35,3.48,.19],[-1.14,-7.55,3.36,.17,.8],[-1.1,-7.74,3.14,.23,.6],[-1.08,-7.84,2.92,.18,.6]],skin,{n:16});
  for(let k=0;k<4;k++) limb([[-1.24+k*.09,-7.74,3.02,.06],[-1.27+k*.1,-7.8,2.76,.06],[-1.25+k*.1,-7.72,2.58,.052],[-1.2+k*.09,-7.6,2.53,.016]],skin,{n:6,step:2});
  limb([[-1,-7.6,3.2,.07],[-.92,-7.56,2.98,.065],[-.92,-7.5,2.84,.018]],skin,{n:6,step:2});
  // the far arm lifted out over the rock, and the flame of lava in its hand
  limb([[.5,-4.72,2.24,.3],[.88,-4.6,2.3,.46],[1.12,-4.45,1.95,.4],[1.2,-4.15,1.46,.33],[1.16,-3.6,1.05,.29],[1.02,-3,.76,.23],[.92,-2.55,.62,.17],[.88,-2.34,.56,.16],[.85,-2.12,.52,.22,.7],[.82,-1.92,.5,.18,.7]],skin,{n:16});
  for(let k=0;k<4;k++) limb([[.69+k*.09,-2,.44,.055],[.65+k*.11,-1.8,.34,.06],[.68+k*.1,-1.62,.42,.05],[.72+k*.09,-1.56,.5,.014]],skin,{n:6,step:2});
  limb([[.82,-2,.52,.14],[.84,-1.6,.42,.31],[.78,-1.2,.3,.33],[.86,-.8,.24,.27],[.8,-.46,.2,.18],[.86,-.14,.22,.02]],lava,{n:13,ripple:.24,wave:5});
  limb([[.8,-1.9,.6,.12],[.74,-1.45,.74,.24],[.82,-1,.8,.2],[.72,-.5,.92,.14],[.78,0,1.06,.014]],lava,{n:11,ripple:.26,wave:4}); limb([[.94,-1.8,.4,.1],[1.06,-1.3,.34,.2],[1,-.85,.4,.16],[1.08,-.4,.36,.02]],lava,{n:9,ripple:.25,wave:3});
  // the near knee drawn up over the ledge, the far one lower, both under wet drapery
  limb([[-.5,-8.1,2.3,.66],[-.6,-7.86,1.6,.68],[-.66,-7.7,.98,.56],[-.66,-7.86,.66,.5],[-.64,-8.5,.68,.42],[-.6,-9.4,.84,.4],[-.56,-10.4,1,.42]],cloth,{n:22,ripple:.045,wave:8});
  limb([[.5,-8.3,2.3,.68],[.66,-8.3,1.7,.68],[.78,-8.3,1.15,.56],[.82,-8.6,.84,.48],[.84,-9.3,.84,.42],[.84,-10.5,1,.42]],cloth,{n:22,ripple:.045,wave:8});
  // the skirt spreads and sinks into the rock
  limb([[0,-7.2,2.56,.9,.86],[0,-7.7,2.5,1.22,.86],[0,-8.3,2.3,1.5,.8],[0,-9.1,2,1.75,.78],[.05,-10,1.75,2,.7],[.1,-10.9,1.7,2.3,.62]],folds,{n:44,ripple:.055,wave:13});
}

export const westForkMidway=[['midway_41',viennaCafe],['midway_10',panorama]];
