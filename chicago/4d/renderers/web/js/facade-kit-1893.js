// SPDX-License-Identifier: GPL-3.0-or-later
// Parts shared by the downtown landmarks of 1893 that are drawn from their photographs:
// the Monadnock, the Masonic Temple and the Palmer House. Each building keeps one mesh of
// masonry and metal and one of glass. A wall is worked in its own frame: s runs to the right
// as seen from the street, y is up from the ground datum, d is out toward the street.
import * as THREE from 'three';
import { PHOTO_LAYER, patchPhotoSurface } from './photo-surfaces-1871.js';

// The published folder of photographed surfaces is only known in a page. Offline checks draw without it.
const loader = typeof window === 'undefined' ? null : await import('./scene-loader.js').catch(() => null);

const NONE=-1, DRESSED=-2;
const rgb=new Map();
const linear=c=>{
  if(Array.isArray(c))return c;
  if(!rgb.has(c))rgb.set(c,new THREE.Color(c).toArray());
  return rgb.get(c);
};
/** A finish: its colour and the photographed surface it wears. */
export const finish=(color,layer=null)=>({color:linear(color),layer:layer==='dressed'?DRESSED:layer?PHOTO_LAYER[layer]:NONE});
/** The same finish, lighter or darker. */
export const tone=(m,k)=>({color:m.color.map(c=>c*k),layer:m.layer});

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
// A settled number for a window, so that blinds and reflections do not change with each visit.
const chance=(...k)=>{let h=2166136261;for(const x of k){h^=Math.round(x*97)|0;h=Math.imul(h,16777619);}h^=h>>>13;h=Math.imul(h,1274126177);return ((h^h>>>16)>>>0)/4294967296;};

// Terra cotta and tooled stone have no joints of their own to photograph: they take only the fine
// grain of a scanned surface, and the smoke of the city in broad washes and under the ledges.
function patchDressed(material){
  const prior=material.onBeforeCompile, key=String(material.customProgramCacheKey());
  material.onBeforeCompile=(shader,renderer)=>{
    prior.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`
  vec2 dressedUv=photoUv/1.15, dressedX=dFdx(dressedUv), dressedY=dFdy(dressedUv);
  if(vPhotoLayer<-1.5&&uPhotoOn>.5){
    float grain=textureGrad(uPhotoStrip,vec3(dressedUv,${PHOTO_LAYER.stone}.0),dressedX*3.0,dressedY*3.0).r;
    float wash=photoNoise(photoUv*vec2(.33,.19)+1.7)*.6+photoNoise(photoUv*vec2(1.9,.8))*.4;
    diffuseColor.rgb*=(1.0+(grain-.5)*.28)*(1.04-.17*smoothstep(.3,.85,wash));
  }
  #include <alphamap_fragment>`);
  };
  material.customProgramCacheKey=()=>key+'|dressed-1893';
}

// A wall out of the sun is lit by the pale street and the fronts across the way, not by blue sky
// alone. The top of a ledge or an awning sees as much; the underside sees only the shaded wall below.
function patchShade(material){
  const prior=material.onBeforeCompile, key=String(material.customProgramCacheKey());
  material.onBeforeCompile=(shader,renderer)=>{
    prior.call(material,shader,renderer);
    shader.vertexShader='varying vec3 vShadeN;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n  vShadeN=mat3(modelMatrix)*objectNormal;');
    shader.fragmentShader='varying vec3 vShadeN;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
  {
    vec3 own=max(diffuseColor.rgb,vec3(.015)), fill=reflectedLight.indirectDiffuse/own;
    float up=normalize(vShadeN).y, upright=1.0-smoothstep(.45,.75,abs(up));
    float side=clamp(1.0+.42*normalize(vShadeN).z,.6,1.5);
    fill=mix(fill,dot(fill,vec3(.2126,.7152,.0722))*vec3(1.01,1.0,.97),.85);
    reflectedLight.indirectDiffuse=own*fill*mix(up>0.0?2.7:1.0,3.1*side,upright)*(1.0-.5*smoothstep(.3,.9,-up));
  }`);
  };
  material.customProgramCacheKey=()=>key+'|shade-1893';
}

class Buffer {
  constructor(lift){this.lift=lift;this.p=[];this.n=[];this.c=[];this.l=[];this.i=[];}
  vertex(p,n,m){this.p.push(p[0],p[1]+this.lift,p[2]);this.n.push(...n);this.c.push(...m.color);this.l.push(m.layer);return this.l.length-1;}
  mesh(material,name){
    const g=new THREE.BufferGeometry(), count=this.l.length;
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setAttribute('aPhoto',new THREE.Float32BufferAttribute(this.l,1));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(count).fill(1),1));
    g.setIndex(count>65535?new THREE.Uint32BufferAttribute(this.i,1):new THREE.Uint16BufferAttribute(this.i,1));
    g.computeBoundingSphere();
    const mesh=new THREE.Mesh(g,material);
    mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
}

/** A wall's frame from plan point a to b ([x,z] in world axes), street on the right hand of b→a. */
export function frame(a,b){
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]), u=[(b[0]-a[0])/w,(b[1]-a[1])/w];
  return {o:a,u,n:[-u[1],u[0]],w};
}
/** Plan point s along a frame and d out from it. */
export const along=(F,s,d=0)=>[F.o[0]+F.u[0]*s+F.n[0]*d,F.o[1]+F.u[1]*s+F.n[1]*d];

/** `lift` is the height of the ground datum that every y is measured from. */
export function createFacadeKit({light=false,lift=0}={}){
  const solid=new Buffer(lift), glass=new Buffer(lift);
  const at=(F,[s,y,d])=>[F.o[0]+F.u[0]*s+F.n[0]*d,y,F.o[1]+F.u[1]*s+F.n[1]*d];
  /** A polygon of world points, counter-clockwise from outside, fanned from the first. */
  function poly(points,m,normals=null,to=solid){
    if(!normals){
      let n=[0,0,0];
      for(let i=1;i<points.length-1;i++)n=cross(sub(points[i],points[0]),sub(points[i+1],points[0])).map((x,j)=>x+n[j]);
      if(Math.hypot(...n)<1e-9)return;
      n=unit(n);normals=points.map(()=>n);
    }
    const ids=points.map((p,i)=>to.vertex(p,normals[i],Array.isArray(m)?m[i]:m));
    for(let i=1;i<ids.length-1;i++){
      const a=points[0],b=points[i],c=points[i+1];
      if(Math.hypot(...cross(sub(b,a),sub(c,a)))>1e-7)to.i.push(ids[0],ids[i],ids[i+1]);
    }
  }
  /** The same in a wall's own frame. */
  const face=(F,points,m,to=solid)=>poly(points.map(p=>at(F,p)),m,null,to);
  const rect=(F,l,r,b,t,d,m,to=solid)=>{if(r-l>1e-4&&t-b>1e-4)face(F,[[l,b,d],[r,b,d],[r,t,d],[l,t,d]],m,to);};

  /** A wall between s0 and s1 with openings. s0, s1 and d may be functions of height (a wall that
   *  leans or flares); levels are then the extra heights it is cut at. The light setting leaves the
   *  wall whole but for a way `through`, and lays each window's glass just before it. */
  function wall(F,s0,s1,y0,y1,d,m,holes=[],levels=[]){
    if(light)holes=holes.filter(h=>h.through);
    const f=x=>typeof x==='function'?x:()=>x, L=f(s0), R=f(s1), D=f(d);
    const inside=(a,b,x)=>x>a+1e-4&&x<b-1e-4;
    const uniq=a=>[...a].sort((p,q)=>p-q).filter((x,i,v)=>!i||x-v[i-1]>1e-4);
    const ys=uniq([y0,y1,...[...levels,...holes.flatMap(h=>[h.b,h.t])].filter(y=>inside(y0,y1,y))]);
    const shaped=[s0,s1,d].some(x=>typeof x==='function');
    for(let j=0;j<ys.length-1;j++){
      const b=ys[j],t=ys[j+1],mid=(b+t)/2;
      const row=holes.filter(h=>h.b<mid&&h.t>mid).sort((p,q)=>p.l-q.l);
      let left=null;const spans=[];
      for(const h of row){spans.push([left,h.l]);left=h.r;}
      spans.push([left,null]);
      for(const [a,c] of spans){
        const p=(y,s,edge)=>[s??edge(y),y,D(y)];
        const q=[p(b,a,L),p(b,c,R),p(t,c,R),p(t,a,L)];
        if(q[1][0]-q[0][0]<1e-4&&q[2][0]-q[3][0]<1e-4)continue;
        if(!shaped){face(F,q,m);continue;}
        const e=.05, slope=y=>unit([...[0],-(D(Math.min(y1,y+e))-D(Math.max(y0,y-e)))/(Math.min(y1,y+e)-Math.max(y0,y-e)),1]);
        const N=y=>{const [,v,o]=slope(y);return [F.n[0]*o,v,F.n[1]*o];};
        poly(q.map(v=>at(F,v)),m,q.map(v=>N(v[1])));
      }
    }
  }

  const GLASS=['#565f61','#666d6e','#7a807f','#929693','#434c4f'].map(linear);
  const SKY=['#aeb6b7','#c3c8c6','#d8dad4'].map(linear), BLIND=['#b9ae93','#a79b80','#8f866f'].map(linear);
  /** One pane: darker at the foot, the sky in its head, and sometimes a blind drawn part way. */
  function pane(F,l,r,b,t,d,{blinds=.42}={}){
    if(blinds===0){ // a doorway or a shop: the dark of the room, with a little of the street in it
      const k=.3+.2*chance(l,F.o[1],b), a={color:GLASS[4].map(x=>x*k),layer:NONE}, c={color:GLASS[0].map(x=>x*(k+.3)),layer:NONE};
      poly([[l,b,d],[r,b,d],[r,t,d],[l,t,d]].map(p=>at(F,p)),[a,a,c,c],null,glass);return;
    }
    const k=chance(F.o[0]+l,F.o[1]+F.u[0],b), j=chance(b,F.o[1]+l,F.o[0]);
    const low={color:GLASS[Math.floor(k*GLASS.length)],layer:NONE}, high={color:SKY[Math.floor(j*SKY.length)],layer:NONE};
    const drop=k<blinds?t-(t-b)*(.14+.42*j):t;
    const mix={color:low.color.map((c,i)=>c+(high.color[i]-c)*(drop-b)/(t-b)*.7),layer:NONE};
    poly([[l,b,d],[r,b,d],[r,drop,d],[l,drop,d]].map(p=>at(F,p)),[low,low,mix,mix],null,glass);
    if(drop<t)rect(F,l,r,drop,t,d,{color:BLIND[Math.floor(j*3)],layer:NONE},glass);
  }

  /** A square-headed window: the reveal, the sash and the panes. The caller leaves the hole in the
   *  wall. `lights` panes across; `hung` puts a meeting rail across each. */
  function window(F,l,r,b,t,d,{wallFinish,sash,sill=null,depth=.28,lights=1,hung=true,bar=.055,mullion=.1,transom=0,blinds,sillOut=.09,levels=[],split=null}={}){
    // On a leaning wall d is a function of height; `levels` are the heights that wall is cut at.
    const D=typeof d==='function'?d:()=>d, before=light?.045:0, foot=D(b)+before, head=D(t)+before;
    if(light){
      const q=[[l,b,foot],[r,b,foot],[r,t,head],[l,t,head]];
      const k=chance(F.o[0]+l,b), lo={color:GLASS[Math.floor(k*5)],layer:NONE}, hi={color:SKY[Math.floor(k*3)],layer:NONE};
      poly(q.map(p=>at(F,p)),[lo,lo,hi,hi],null,glass);return;
    }
    const z=Math.min(foot,head)-depth;
    const ys=[b,...levels.filter(y=>y>b+1e-4&&y<t-1e-4),t];
    for(let i=0;i<ys.length-1;i++){
      const p=ys[i],q=ys[i+1];
      face(F,[[l,p,D(p)],[l,p,z],[l,q,z],[l,q,D(q)]],wallFinish);
      face(F,[[r,p,z],[r,p,D(p)],[r,q,D(q)],[r,q,z]],wallFinish);
    }
    face(F,[[l,t,head],[l,t,z],[r,t,z],[r,t,head]],wallFinish);
    face(F,[[l,b,foot],[r,b,foot],[r,b,z],[l,b,z]],sill??wallFinish);
    if(sill&&sillOut)box(F,l-.05,r+.05,b-.1,b,foot,foot+sillOut,sill);
    sashes(F,l,r,b,t,z,{sash,lights,hung,bar,mullion,transom,blinds,split});
  }
  /** Sash and panes filling a rectangle at depth z. */
  function sashes(F,l,r,b,t,z,{sash,lights=1,hung=true,bar=.055,mullion=.1,transom=0,blinds,split=null}={}){
    // `split` gives the panes' shares of the width where they are not alike.
    const edge=i=>l+(r-l)*(split?split.slice(0,i).reduce((a,x)=>a+x,0):i/lights), g=z-.045;if(split)lights=split.length;
    for(let i=0;i<lights;i++){
      const a=edge(i)+(i?mullion/2:0)+bar, c=edge(i+1)-(i<lights-1?mullion/2:0)-bar;
      const cuts=[b+bar];
      if(hung)cuts.push((b+(transom||t))/2);
      if(transom)cuts.push(transom);
      cuts.push(t-bar);
      for(let j=0;j<cuts.length-1;j++){
        const lo=cuts[j]+(j?bar*.45:0),hi=cuts[j+1]-(j<cuts.length-2?bar*.45:0);
        pane(F,a,c,lo,hi,g,{blinds:j||!hung?blinds:0});
        // The little returns of the sash give each pane its shadow line.
        face(F,[[a,hi,z],[a,hi,g],[c,hi,g],[c,hi,z]],tone(sash,.7));
        face(F,[[a,lo,z],[a,lo,g],[a,hi,g],[a,hi,z]],tone(sash,.8));
        face(F,[[c,lo,g],[c,lo,z],[c,hi,z],[c,hi,g]],tone(sash,.8));
        face(F,[[a,lo,z],[c,lo,z],[c,lo,g],[a,lo,g]],sash);
      }
      wall(F,edge(i),edge(i+1),b,t,z,sash,cuts.slice(0,-1).map((y,j)=>({l:a,r:c,b:y+(j?bar*.45:0),t:cuts[j+1]-(j<cuts.length-2?bar*.45:0)})));
    }
  }

  /** A box standing on a wall: its front, its ends, its top and its soffit. */
  function box(F,l,r,b,t,d0,d1,m,{top=true,foot=true,ends=true}={}){
    rect(F,l,r,b,t,d1,m);
    if(ends){
      face(F,[[l,b,d0],[l,b,d1],[l,t,d1],[l,t,d0]],m);
      face(F,[[r,b,d1],[r,b,d0],[r,t,d0],[r,t,d1]],m);
    }
    if(top)face(F,[[l,t,d1],[r,t,d1],[r,t,d0],[l,t,d0]],m);
    if(foot)face(F,[[l,b,d0],[r,b,d0],[r,b,d1],[l,b,d1]],m);
  }

  /** Carry a profile of [out, y] points along a plan path of [x,z] points with mitred corners; the
   *  street lies to the path's right-hand frame normal. `soft` rounds the profile, `curved` the plan. */
  function sweep(path,profile,m,{closed=false,soft=false,curved=false,caps=true}={}){
    const n=path.length, count=closed?n:n-1;
    const frames=Array.from({length:count},(_,i)=>frame(path[i],path[(i+1)%n]));
    const mitre=path.map((_,i)=>{
      const a=frames[closed?(i+count-1)%count:Math.max(0,i-1)], b=frames[closed?i%count:Math.min(count-1,i)];
      const v=[a.n[0]+b.n[0],a.n[1]+b.n[1]], k=2/Math.max(.35,v[0]*v[0]+v[1]*v[1]);
      return [v[0]*k,v[1]*k];
    });
    const put=(i,[d,y])=>[path[i][0]+mitre[i][0]*d,y,path[i][1]+mitre[i][1]*d];
    const slopes=profile.slice(1).map((p,i)=>{const [d0,y0]=profile[i];const l=Math.hypot(p[0]-d0,p[1]-y0)||1;return [(p[1]-y0)/l,-(p[0]-d0)/l];});
    const blend=(a,b)=>{const v=[a[0]+b[0],a[1]+b[1]],l=Math.hypot(...v)||1;return v.map(x=>x/l);};
    for(let i=0;i<count;i++){
      const j=(i+1)%n, out=k=>{const v=curved?mitre[k]:frames[i].n,l=Math.hypot(...v);return [v[0]/l,v[1]/l];};
      const A=out(i),B=out(j);
      for(let k=0;k<profile.length-1;k++){
        const e=slopes[k], lo=soft&&k?blend(slopes[k-1],e):e, hi=soft&&k<slopes.length-1?blend(slopes[k+1],e):e;
        const N=(v,q)=>[v[0]*q[0],q[1],v[1]*q[0]];
        const pts=[put(i,profile[k]),put(j,profile[k]),put(j,profile[k+1]),put(i,profile[k+1])];
        poly(pts,Array.isArray(m)?m[k]:m,[N(A,lo),N(B,lo),N(B,hi),N(A,hi)]);
      }
    }
    if(!closed&&caps){
      const flat=Array.isArray(m)?m[0]:m;
      fill(profile.map(p=>put(0,p)),profile,flat,true);fill(profile.map(p=>put(n-1,p)),profile,flat,false);
    }
  }
  /** Close a profile's end against the wall. */
  function fill(points,plan,m,flip){
    const v=plan.map(p=>new THREE.Vector2(...p));
    const area=THREE.ShapeUtils.area(v);
    for(const t of THREE.ShapeUtils.triangulateShape(area<0?[...v].reverse():v,[])){
      const q=t.map(i=>points[area<0?v.length-1-i:i]);
      poly(flip?q.reverse():q,m);
    }
  }

  /** A profile of [out, y] points cut across a width of wall: a bracket, a hood or a corbel. */
  function bracket(F,l,r,profile,m,{soft=true}={}){
    const a=along(F,l),b=along(F,r);
    sweep([a,b],profile,m,{soft});
  }

  /** A turned piece: rows of [radius, y] about a plan point, smooth round its turn. */
  function turned([x,z],rows,m,{segments=light?8:20,from=0,to=Math.PI*2,cap=true}={}){
    const k=Math.max(3,Math.round(segments*(to-from)/(Math.PI*2)));
    for(let j=0;j<rows.length-1;j++){
      const [r0,y0]=rows[j],[r1,y1]=rows[j+1];
      const l=Math.hypot(r1-r0,y1-y0);if(l<1e-5)continue;
      const e=[(y1-y0)/l,-(r1-r0)/l];
      const f=Array.isArray(m)?m[j]:m;
      for(let i=0;i<k;i++){
        const a=from+(to-from)*i/k,b=from+(to-from)*(i+1)/k;
        const P=(t,r,y)=>[x+r*Math.sin(t),y,z+r*Math.cos(t)],N=t=>[Math.sin(t)*e[0],e[1],Math.cos(t)*e[0]];
        poly([P(a,r0,y0),P(b,r0,y0),P(b,r1,y1),P(a,r1,y1)],f,[N(a),N(b),N(b),N(a)]);
      }
    }
    const [r,y]=rows.at(-1);
    if(cap&&r>.01)poly(Array.from({length:k+(to-from<6.28?1:0)},(_,i)=>{const t=from+(to-from)*i/k;return [x+r*Math.sin(t),y,z+r*Math.cos(t)];}),Array.isArray(m)?m.at(-1):m);
  }

  /** Points of an arch from its left springing over to its right one. */
  const arch=(c,spring,r,rise,k)=>Array.from({length:k+1},(_,i)=>{const t=Math.PI*(1-i/k);return [c+r*Math.cos(t),spring+rise*Math.sin(t)];});
  /** An arched opening within the rectangular hole l..r, b..spring+rise: spandrels, reveal, sash,
   *  panes, and a ring of moulding round the head. */
  function archedWindow(F,l,r,b,spring,d,{rise=(r-l)/2,wallFinish,sash,ring=null,ringWidth=.28,ringOut=.1,depth=.3,lights=1,blinds,sill=null,steps=light?4:14,open=false}={}){
    const c=(l+r)/2,R=(r-l)/2,pts=arch(c,spring,R,rise,steps),top=spring+rise,z=light?d+.045:d-depth;
    if(!light)for(let i=0;i<steps;i++){
      const [x0,y0]=pts[i],[x1,y1]=pts[i+1];
      face(F,[[x0,y0,d],[x1,y1,d],[x1,top,d],[x0,top,d]],wallFinish);
      {
        const N=([x,y])=>{const v=unit([(c-x)/(R*R),(spring-y)/(rise*rise),0]);return [F.u[0]*v[0],v[1],F.u[1]*v[0]];};
        poly([[x0,y0,d],[x0,y0,z],[x1,y1,z],[x1,y1,d]].map(p=>at(F,p)),wallFinish,[N(pts[i]),N(pts[i]),N(pts[i+1]),N(pts[i+1])]);
      }
    }
    if(!light){
      face(F,[[l,b,d],[l,b,z],[l,spring,z],[l,spring,d]],wallFinish);
      face(F,[[r,b,z],[r,b,d],[r,spring,d],[r,spring,z]],wallFinish);
      face(F,[[l,b,d],[r,b,d],[r,b,z],[l,b,z]],sill??wallFinish);
      if(sill)box(F,l-.05,r+.05,b-.12,b,d,d+.1,sill);
    }
    if(!open){
      if(light)pane(F,l,r,b,spring,z,{blinds:-1});
      else sashes(F,l,r,b,spring,z,{sash,lights,hung:spring-b>1.1,blinds});
      // The fan above the springing.
      const e=light?0:.07, inner=arch(c,spring+e*.6,R-e,rise-e*1.6,steps), g=light?z:z-.045;
      const k=chance(F.o[0]+l,b,7), low={color:GLASS[Math.floor(k*5)],layer:NONE}, high={color:SKY[Math.floor(k*3)],layer:NONE};
      const mid={color:low.color.map((v,i)=>(v+high.color[i])/2),layer:NONE};
      poly([[c,spring+e*.6,g],...[...inner].reverse().map(([x,y])=>[x,y,g])].map(p=>at(F,p)),[mid,...inner.map(()=>k<.3?high:mid)].map(x=>blinds===0?{color:GLASS[4].map(v=>v*.4),layer:NONE}:x),null,glass);
      if(!light){
        for(let i=0;i<steps;i++)face(F,[[inner[i][0],inner[i][1],z],[inner[i+1][0],inner[i+1][1],z],[pts[i+1][0],pts[i+1][1],z],[pts[i][0],pts[i][1],z]],sash);
        face(F,[[l,spring,z],[r,spring,z],[r-e,spring+e*.6,z],[l+e,spring+e*.6,z]],sash);
        if(lights>1)rect(F,c-.05,c+.05,spring+e,top-e*1.4,z+.004,sash);
      }
    }
    if(ring&&!light)archRing(F,c,spring,R,rise,d,ring,{width:ringWidth,out:ringOut,steps});
  }
  /** A moulded band round an arch; profile rows are [across the band, out]. */
  function archRing(F,c,spring,R,rise,d,m,{width=.28,out=.1,steps=light?6:14,rows=null}={}){
    const prof=rows??(light?[[0,0],[0,out],[width,out],[width,0]]:[[0,0],[0,out*.6],[width*.3,out*.6],[width*.36,out],[width*.84,out],[width,out*.45],[width,0]]);
    const at2=(t,a,o)=>[c-(R+a)*Math.cos(t),spring+(rise+a)*Math.sin(t),d+o];
    for(let i=0;i<steps;i++){
      const t0=Math.PI*i/steps,t1=Math.PI*(i+1)/steps;
      for(let k=0;k<prof.length-1;k++){
        const [a0,o0]=prof[k],[a1,o1]=prof[k+1];
        if(Math.hypot(a1-a0,o1-o0)<1e-5)continue;
        const q=[at2(t0,a0,o0),at2(t1,a0,o0),at2(t1,a1,o1),at2(t0,a1,o1)];
        const l=Math.hypot(a1-a0,o1-o0), radial=-(o1-o0)/l, front=(a1-a0)/l;
        const N=t=>{const v=[-Math.cos(t)*radial,Math.sin(t)*radial];return [F.u[0]*v[0]+F.n[0]*front,v[1],F.u[1]*v[0]+F.n[1]*front];};
        poly(q.map(p=>at(F,p)),Array.isArray(m)?m[k]:m,[N(t0),N(t1),N(t1),N(t0)]);
      }
    }
    for(const s of [0,Math.PI]){
      const q=prof.map(([a,o])=>at(F,at2(s,a,o)));
      fill(q,prof,Array.isArray(m)?m[0]:m,s!==0);
    }
  }

  /** A plain row of dentils or modillions standing under a moulding. */
  function dentils(F,l,r,b,t,d0,d1,width,pitch,m){
    if(light)return;
    const n=Math.max(1,Math.round((r-l)/pitch)),p=(r-l)/n;
    for(let i=0;i<n;i++){const c=l+(i+.5)*p;box(F,c-width/2,c+width/2,b,t,d0,d1,m,{top:false});}
  }

  /** A plain dark body inside the walls, so that no hairline between two faces shows daylight. */
  function core(path,b,t,m){
    path.forEach((p,i)=>{const F=frame(p,path[(i+1)%path.length]);rect(F,0,F.w,b,t,0,m);});
    poly(path.map(p=>[p[0],t,p[1]]),m);
  }

  /** An awning over a shop window: striped or plain canvas with its valance and ends. */
  function awning(F,l,r,y,drop,out,cloth,d=0){
    const t=y,b=y-drop,n=light?1:2;
    for(let i=0;i<n;i++){ // both sides of the cloth are seen from the sidewalk
      const q=[[l,b,d+out],[r,b,d+out],[r,t,d+.06],[l,t,d+.06]].map(([s,v,o])=>[s,v-(i?.012:0),o]);
      face(F,i?q.reverse():q,i?tone(cloth,.55):cloth);
    }
    rect(F,l,r,b-.22,b,d+out,cloth);
    if(light)return;
    face(F,[[r,b-.22,d+out-.01],[l,b-.22,d+out-.01],[l,b,d+out-.01],[r,b,d+out-.01]],tone(cloth,.55));
  }

  function build(name,{confidence=null,detail='full'}={}){
    let base=null;
    try{base=loader?.resolveBases().assetBase??null;}catch{base=null;}
    const masonry=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9});
    patchPhotoSurface(masonry,{assetBase:base,bump:!light&&detail!=='light',soot:true});
    patchDressed(masonry);patchShade(masonry);
    confidence?.patch(masonry);
    const panes=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.22,metalness:.12});
    patchShade(panes);
    confidence?.patch(panes);
    const out=[solid.mesh(masonry,name)];
    if(glass.l.length)out.push(glass.mesh(panes,name+':glass'));
    return out;
  }
  const triangles=()=>(solid.i.length+glass.i.length)/3;
  return {light,poly,face,rect,wall,window,sashes,pane,box,sweep,bracket,turned,arch,archedWindow,archRing,dentils,awning,core,build,triangles,fill,at};
}
