/** Downtown, 18th Street and the west yard, separate from the exhibition
 * tracks. Survey registration and photographic limits in RAIL-PHOTOS.md. */
import * as THREE from 'three';
import {nearRange} from './reach-1933.js';
import { smoothRuns } from './smooth-normals.js';
import {midcity,silhouette} from './midcity-1933.js';
import {applySurface1933,ENAMEL} from './ground-materials-1933.js';

// East, north in local metres projected from named sites via EPSG:26916.
// Height includes crowns. Width, depth, shoulders, tint and bays are visual
// approximations. S, P, B and C indicate steps, pyramid, bevel or campanile.
export const towers=[
  ['Stevens',1054,-1587,99,99,106,'S'],
  ['Blackstone',1082,-1492,88,50,23,'B'],
  ['Congress',1080,-1297,51,51,100,'S'],
  ['Auditorium',1050,-1192,73,105,51,'C'],
  ['Straus',1077,-980,145,50,46,'P'],
  ['Board of Trade',464,-1001,184,52,65,'P'],
  ['One North LaSalle',490,-493,160,31,51,'S'],
  ['Pittsfield',1012,-426,168,47,34,'B'],
  ['35 East Wacker',926,-29,159,46,40,'B'],
  ['Carbide and Carbon',1075,-30,153,36,39,'S'],
  ['Mather',1040,91,159,30,25,'P'],
  ['Wrigley',1095,316,134,48,71,'C'],
  ['Tribune',1185,400,151,48,44,'B'],
  ['Palmolive',1209,1441,172,56,29,'S']
];

// Beyond the bounded terrain keep true bearings, parallax and elevations.
// Only the distant sky silhouettes reach the draw limit. Saturate clip Z
// there, preserving X/Y/W and every foreground depth. Raised crowns see
// less ground haze. Leave the original fog and camera alone.
function horizon(material) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (gl_Position.w>0.) gl_Position.z=min(gl_Position.z,gl_Position.w*.99999988);`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth*=mix(.84,.35,smoothstep(0.,52.,position.y));
        #endif`);
  };
}

// T-4436, T-4447, T-4572: a parked car of the early 1930s, for the fair lots, the 1729 Prairie
// lot, the Nash carrier, the motor showrooms and the Chrysler test cars. The envelope is the one
// these callers were laid out to (4.45 m bumper to bumper, 1.83 m across the fenders, wheel
// faces 0.92 m out, axles 1.43 m either side of the middle, 1.89 m to the roof), and so are
// the paint's parts: the body, hood and roof take `paint`; the fenders, running boards and
// tyres are black and the brightwork nickel, as on most cars of 1928-33 whatever their colour.
// T-4447 (the owner, 2026-12-20: the cars were "still pretty blocky"): nothing but the frame,
// the running boards and the small lamps is a box. The body is lofted through rounded
// sections that bulge at the waist and turn in at the belt, its tail rounded in plan; the
// cabin leans in to a crowned roof with rolled edges that rounds down at the back; the hood is
// crowned and runs into a nickel radiator shell with a rounded top and a slight V; each fender
// is a crowned, skirted arc swept down to the running board; the headlamps are bullets and the
// bumpers bow. The proportions follow the low closed cars of 1932-33 in general, not any one
// make.
// T-4572 (the round-7 audit: wheels of 10 and 16 sides, cube tail lamps, windows as flat
// black panels, a flat disc for a spare, a flat back): the car is a two-door coach, the
// commonest closed body of those years. Its side windows are down, as on the Chrysler test
// car, so the cabin is seen into and through: posts with a reveal, a dark lining, two benches
// and the steering wheel on the left; the windscreen and the back light keep their glass. The
// wheels are turned through a tyre's section (a leaning wall, a rounded shoulder, the tread)
// with a painted spoked centre and a domed hub cap, 14 sides on Light and 24 on Full, which the
// callers' 32-degree smoothing shades round; the spare is a wheel with its tyre on the tail;
// the tail lamps are round drums with red lenses; the back panel bows; and Full adds the door
// cuts and handles, the hood louvres, the dash and the lamps' stalks.
// `tri` is optional: callers without it get triangles drawn as quads. `open` ({cabin:[y0,y1]})
// leaves the cabin open for a car a visitor rides in (chrysler-track-1933.js): no glass or body
// over the seats between y0 and y1, no lining or seats, and no road wheels (that car turns its
// own). T-4589: `glazed` winds the side windows up: a pane of the glass tint in each opening,
// for a caller that draws the glass apart, in a transparent draw (edges-1933.js); and the Light
// fender is turned in six chords, not four, so that each turns less than the smoothing's 32
// degrees (four left a facet at the crown that a phone showed at 3 m).
export function parkedCar({block,solid,quad,tri,pos,light,open=null,glazed=false},x,y,s,paint) {
  const black=0x1d1d1c,tyre=0x232322,nickel=0xbdb8ad,glass=0x3a4b55,grille=0x2f302d,
    wheelTint=0x6b665c,lens=0xe6e2d2,tailRed=0x8e2b22,lining=0x151515,mohair=0x5c4a3a,dash=0x4a3426;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mean=pts=>pts.reduce((m,p)=>[m[0]+p[0]/pts.length,m[1]+p[1]/pts.length,m[2]+p[2]/pts.length],[0,0,0]);
  // One face in car-local metres, turned to face away from `inside` (toward it with `inward`).
  // The local frame is right-handed until `s` mirrors it, so the winding is decided from the
  // geometry.
  const face=(pts,inside,tint,inward=false)=>{
    const L=pts.map(([a,b,c])=>[a,s*b,c]),I=[inside[0],s*inside[1],inside[2]];
    const u=sub(L[1],L[0]),v=sub(L[2],L[0]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const c=mean(L);
    const out=(n[0]*(c[0]-I[0])+n[1]*(c[1]-I[1])+n[2]*(c[2]-I[2])>=0)!==inward;
    const W=(out?L:[...L].reverse()).map(([a,b,c])=>pos(x+a,y+b,c));
    if(W.length===4) quad(...W,tint);
    else if(tri) tri(...W,tint);
    else quad(W[0],W[1],W[2],W[2],tint);
  };
  // Rings of equal count joined into a skin, each face turned away from `inside(r)` (by
  // default the middle of the two rings). `tint(r,i)` colours the band from ring r to r+1 at
  // edge i, or leaves it out (null). `closed` joins each ring's last point to its first.
  const loft=(rings,tint,{closed=true,inside=null}={})=>{
    for(let r=0;r+1<rings.length;r++) {
      const a=rings[r],b=rings[r+1],mid=inside?.(r)??mean([mean(a),mean(b)]);
      for(let i=0;i<(closed?a.length:a.length-1);i++) {
        const j=(i+1)%a.length,t=tint(r,i);
        if(t!=null) face([a[i],a[j],b[j],b[i]],mid,t);
      }
    }
  };
  const fan=(pts,inside,tint,c=mean(pts))=>{
    for(let i=0;i<pts.length;i++) face([c,pts[i],pts[(i+1)%pts.length]],inside,tint);
  };
  // A round rod from a to b, `n` sides, its ends left open.
  const rod=(a,b,r,n,tint)=>{
    const d=sub(b,a),l=Math.hypot(...d),w=d.map(v=>v/l),e=Math.abs(w[2])>.9?[1,0,0]:[0,0,1];
    let u=[w[1]*e[2]-w[2]*e[1],w[2]*e[0]-w[0]*e[2],w[0]*e[1]-w[1]*e[0]];
    const ul=Math.hypot(...u); u=u.map(v=>v/ul);
    const v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]];
    const ring=c=>Array.from({length:n},(_,i)=>{ const t=2*Math.PI*i/n,p=Math.cos(t)*r,q=Math.sin(t)*r;
      return [c[0]+u[0]*p+v[0]*q,c[1]+u[1]*p+v[1]*q,c[2]+u[2]*p+v[2]*q]; });
    loft([ring(a),ring(b)],()=>tint,{inside:()=>mean([a,b])});
  };
  const NS=light?1:3,NT=light?2:3,NC=light?1:4;
  // A section across the body at `yy`: bottom z0 and top z1; half widths at the bottom, the
  // waist and the top of the side (the side bulges through them); corner radii rb and rt; the
  // top crowned by `crown`; `vee` pushes the middle forward. Always the same count of points.
  const sideOf=({hb,hw,ht})=>t=>hb+(ht-hb)*t+(hw-(hb+ht)/2)*4*t*(1-t);
  function section(yy,o) {
    const {hb,ht,z0,z1,rb=.06,rt=.06,crown=0,vee=0}=o;
    const pts=[],side=sideOf(o);
    const P=(px,pz)=>pts.push([px,yy+vee*Math.max(0,1-Math.abs(px)/ht),pz]);
    const arc=(cx,cz,r,a0,a1,n,from=0,to=n)=>{ for(let i=from;i<=to;i++){ const a=a0+(a1-a0)*i/n; P(cx+r*Math.cos(a),cz+r*Math.sin(a)); } };
    arc(-hb+rb,z0+rb,rb,-Math.PI/2,-Math.PI,1);
    for(let j=1;j<NS;j++) P(-side(j/NS),z0+rb+(z1-rt-z0-rb)*j/NS);
    arc(-ht+rt,z1-rt,rt,Math.PI,Math.PI/2,NT);
    for(let j=1;j<NC;j++) { const u=-1+2*j/NC; P(u*(ht-rt),z1+crown*(1-u*u)); }
    arc(ht-rt,z1-rt,rt,Math.PI/2,0,NT);
    for(let j=NS-1;j>0;j--) P(side(j/NS),z0+rb+(z1-rt-z0-rb)*j/NS);
    arc(hb-rb,z0+rb,rb,0,-Math.PI/2,1);
    return pts;
  }
  // The cabin over the belt: from the left belt up the glass, over the rolled edge and the
  // crowned roof, down to the right belt. `sx`, `sz` shrink it toward the belt (the rounded
  // back); `rake` leans it back with height (the windscreen).
  const BELT=1.17,GW=.665,GT=1.6,BW=.735;
  function cabin(yy,{sx=1,sz=1,rake=0}={}) {
    const pts=[],rr=.22;
    const P=(px,pz)=>pts.push([px*sx,yy-rake*(pz-BELT),BELT+(pz-BELT)*sz]);
    P(-BW,BELT); P(-GW,GT);
    for(let i=1;i<=NT;i++) { const a=Math.PI-Math.PI/2*i/NT; P(-GW+rr+rr*Math.cos(a),GT+rr*Math.sin(a)); }
    for(let j=1;j<NC;j++) { const u=-1+2*j/NC; P(u*(GW-rr),GT+rr+.06*(1-u*u)); }
    for(let i=0;i<NT;i++) { const a=Math.PI/2-Math.PI/2*i/NT; P(GW-rr+rr*Math.cos(a),GT+rr*Math.sin(a)); }
    P(GW,GT); P(BW,BELT);
    return pts;
  }

  // --- The body: the tail rounded in plan, the waist, the cowl, the hood and the shell.
  const [cr,cf]=open?open.cabin:[-1.9,.55];
  const B={hb:.73,hw:.77,ht:.755,z0:.55,z1:BELT};
  const yr=-2,R=.3;
  const tailAt=phi=>{
    const q=1-Math.sin(phi);
    return [yr+R*(1-Math.cos(phi)),{hb:B.hb-R*q,hw:B.hw-R*q,ht:B.ht-R*q,z0:B.z0+.06*q,z1:B.z1,rt:.06+.1*q}];
  };
  // Three chords to the corner on Light, so that each turns under the smoothing's 32 degrees.
  const tail=(light?[0,Math.PI/6,Math.PI/3,Math.PI/2]:[0,Math.PI/8,Math.PI/4,3*Math.PI/8,Math.PI/2]).map(tailAt);
  const nose=[
    ...(light?[]:[[cf+.15,{hb:.64,hw:.68,ht:.66,z0:.56,z1:1.165,rt:.12}]]),
    [cf+.37,{hb:.56,hw:.58,ht:.55,z0:.6,z1:1.15,rt:.17,crown:.02}],
    ...(light?[]:[[1.45,{hb:.52,hw:.54,ht:.5,z0:.6,z1:1.14,rt:.18,crown:.02}]]),
    [1.95,{hb:.45,hw:.47,ht:.44,z0:.58,z1:1.13,rt:.2,crown:.02}],
    ...(light?[]:[[2.02,{hb:.43,hw:.44,ht:.4,z0:.5,z1:1.17,rb:.05,rt:.26,crown:.03,vee:.03}]]),
    [2.08,{hb:.41,hw:.42,ht:.38,z0:.5,z1:1.19,rb:.05,rt:.26,crown:.03,vee:.03}]];
  const shellFrom=nose.findIndex(([yy])=>yy>1.9);   // the bands from here on are the shell
  const paintOr=(r,from,t)=>r>=from?nickel:t;
  if(open) {
    // Behind the cabin and ahead of it; the cabin's own walls and doors are the caller's.
    const rear=tail.filter(([yy])=>yy<cr);
    const phi=Math.acos(Math.max(-1,1-(cr-yr)/R));
    rear.push(cr<yr+R?[cr,tailAt(phi)[1]]:[cr,B]);
    loft(rear.map(([yy,o])=>section(yy,o)),()=>paint);
    const front=[[cf,B],...nose];
    loft(front.map(([yy,o])=>section(yy,o)),r=>paintOr(r,1+shellFrom,paint));
  } else {
    // No lid under the cabin (it is seen into), and on Light no floor pan: the frame is there.
    const all=[...tail,[cf-.1,B],...nose],rings=all.map(([yy,o])=>section(yy,o)),n=rings[0].length;
    const lid=(r,i)=>r===tail.length-1&&i>NS+NT&&i<=NS+NT+NC;
    loft(rings,(r,i)=>lid(r,i)||light&&i===n-1?null:paintOr(r,tail.length+1+shellFrom,paint));
  }
  {
    // The tail's end panel bows out to its middle; and the grille in its shell: a nickel lip,
    // then the grille recessed behind it, with bars on Full.
    const end=section(...tail[0]),ec=mean(end),back=[0,yr+.4,.86];
    const bow=(k,dy)=>end.map(([a,b,c])=>[ec[0]+(a-ec[0])*k,b-dy,ec[2]+(c-ec[2])*k]);
    const caps=light?[end]:[end,bow(.8,.022),bow(.5,.04)];
    loft(caps,()=>paint,{inside:()=>back});
    fan(caps.at(-1),back,paint,[ec[0],ec[1]-(light?.045:.05),ec[2]]);
    const [fy,fo]=nose.at(-1),rim=section(fy,fo),c=mean(rim);
    const inner=rim.map(([a,b,cc])=>[c[0]+(a-c[0])*.84,b-.012,c[2]+(cc-c[2])*.86]);
    if(!light) loft([rim,inner],()=>nickel,{inside:()=>[0,fy-.4,c[2]]});
    fan(light?rim:inner,[0,fy-.4,c[2]],grille,[c[0],c[1]-.03,c[2]]);
    if(!light) for(let i=-3;i<=3;i++) {
      const bx=i*.075,yb=fy+.03*Math.max(0,1-Math.abs(bx)/.38)-.018;
      face([[bx-.007,yb,.6],[bx+.007,yb,.6],[bx+.007,yb,1.08-.12*(bx/.3)**2],[bx-.007,yb,1.08-.12*(bx/.3)**2]],[bx,yb-.3,.8],nickel);
    }
    if(!light) block(x,y+2.04*s,1.2,.05,.05,.06,nickel);
  }
  if(!light) {
    // Full: the hood's louvres, a rank of dark slits along each side between the cowl and
    // the shell, laid on the lofted side; the door's cuts and its handle.
    const st=nose.filter(([yy])=>yy<2);
    const sideAt=(yy,t)=>{
      let i=0; while(i+2<st.length&&yy>st[i+1][0]) i++;
      const [ya,a]=st[i],[yb,b]=st[i+1],f=(yy-ya)/(yb-ya),mix=(p,q)=>p+(q-p)*f;
      const za=a.z0+.06+(a.z1-(a.rt??.06)-a.z0-.06)*t,zb=b.z0+.06+(b.z1-(b.rt??.06)-b.z0-.06)*t;
      return [mix(sideOf(a)(t),sideOf(b)(t))+.008,mix(za,zb)];
    };
    for(const k of [-1,1]) {
      for(let i=0;i<11;i++) {
        const yy=1.02+i*.075,[x0,z0]=sideAt(yy,.34),[x1,z1]=sideAt(yy,.78);
        face([[k*x0,yy-.012,z0],[k*x0,yy+.012,z0],[k*x1,yy+.012,z1],[k*x1,yy-.012,z1]],[0,yy,.9],black);
      }
      const side=sideOf(B),at=j=>[k*(side(j/NS)+.004),B.z0+.06+(B.z1-.12-B.z0)*j/NS];
      for(const yy of [.43,-.42]) for(let j=0;j<NS;j++) {
        const [xa,za]=at(j),[xb,zb]=at(j+1);
        face([[xa,yy-.006,za],[xa,yy+.006,za],[xb,yy+.006,zb],[xb,yy-.006,zb]],[0,yy,.9],black);
      }
      const [xs,zs]=at(0);
      face([[xs,-.42,zs],[xs,.43,zs],[xs,.43,zs+.012],[xs,-.42,zs+.012]],[0,0,.9],black);
      const hx=k*(side(.8)+.03),hz=1.0;
      rod([k*side(.8),-.345,hz],[hx,-.345,hz],.012,5,nickel);
      rod([hx,-.39,hz],[hx,-.27,hz],.011,6,nickel);
    }
  }

  // --- The cabin: posts and open windows, the roof rounded down at the back, the windscreen
  // raked. The back rounds over in plan and in profile through `round` stations; the front
  // edge of the roof turns down to the windscreen.
  {
    const round=(y0,post)=>(light?[0,Math.PI/2]:[0,Math.PI/6,Math.PI/3,Math.PI/2]).map((phi,i,all)=>{
      const q=1-Math.sin(phi);
      return [y0+.22*(1-Math.cos(phi)),{sx:1-.075*q,sz:1-.26*q},i<all.length-1?1:post];
    });
    // The side between the last rounding station and the windscreen post is one long band,
    // open at the sides (post flag 0); the posts and the lining stand in it below.
    const yq=-1.7,ya=.44;
    const st=open
      ? [...round(cr-.08,0),[cf-.08,{},1],[cf,{rake:.12,sx:.985,sz:.965}]]
      : light
        ? [...round(-1.92,0),[ya,{},1],[cf,{rake:.12,sx:.985,sz:.965}]]
        : [...round(-1.92,0),[ya,{},1],[cf-.05,{rake:.04},1],[cf,{rake:.12,sx:.985,sz:.965}]];
    const rings=st.map(([yy,o])=>cabin(yy,o)),last=rings[0].length-2;
    // Band r's sides are paint where a post stands (st[r][2]) and open between; over the long
    // band the crown of the roof is its black fabric insert.
    const long=st.findIndex(e=>!e[2]),insert=open?null:tyre;
    loft(rings,(r,i)=>i>0&&i<last?(r===long&&insert!=null&&i>NT&&i<last-NT?insert:paint):st[r][2]?paint:null,
      {closed:false,inside:r=>[0,(st[r][0]+st[r+1][0])/2,1.2]});
    const back=rings[0],front=rings.at(-1),yb=st[0][0],yf=cf;
    // The header over the windscreen and over the back light.
    fan(front.slice(1,-1),[0,yf-.4,1.5],paint);
    fan(back.slice(1,-1),[0,yb+.4,1.5],paint);
    if(!open) {
      // The windscreen in its frame, and the back panel with the back light: a small rounded
      // oblong of glass in a raised bead.
      const [f0,f1,f2,f3]=[front[0],front.at(-1),front.at(-2),front[1]],fc=mean([f0,f1,f2,f3]),ahead=[0,yf-.4,1.4];
      if(light) face([f0,f1,f2,f3],ahead,glass);
      else {
        const O=[f0,f1,f2,f3],I=O.map(p=>[fc[0]+(p[0]-fc[0])*.93,p[1]-.012,fc[2]+(p[2]-fc[2])*.86]);
        loft([O,I],()=>paint,{inside:()=>ahead});
        face(I,ahead,glass);
      }
      face([back[0],back.at(-1),back.at(-2),back[1]],[0,yb+.4,1.4],paint);
      const n=light?6:12,oval=(k,dy)=>Array.from({length:n},(_,i)=>{
        const a=2*Math.PI*(i+.5)/n,cx=Math.cos(a),cz=Math.sin(a);
        return [.29*k*Math.sign(cx)*Math.abs(cx)**.45,yb-dy,1.335+.085*k*Math.sign(cz)*Math.abs(cz)**.45];
      });
      if(!light) loft([oval(1.15,0),oval(1.07,.014),oval(1,.004)],()=>paint,{inside:()=>[0,yb+.4,1.335]});
      fan(oval(1,light?.006:.004),[0,yb+.4,1.335],glass);

      // The sides: the quarter and door posts outside, and their lining a reveal's depth
      // inside; on Full the reveal itself round each opening.
      const t=light?.012:.03,posts=[[yq,-1.5],[-.47,-.37]],windows=[[-1.5,-.47],[-.37,ya]];
      const sideQuad=(k,a,b,d=0)=>[[k*(BW-d),a,BELT],[k*(BW-d),b,BELT],[k*(GW-d),b,GT],[k*(GW-d),a,GT]];
      for(const k of [-1,1]) {
        for(const [a,b] of posts) {
          face(sideQuad(k,a,b),[0,(a+b)/2,1.4],paint);
          face(sideQuad(k,a,b,t),[0,(a+b)/2,1.4],lining,true);
        }
        // The windscreen post's lining.
        for(let r=long+1;r+1<rings.length;r++) {
          const [p,q]=k<0?[0,1]:[last+1,last],inn=v=>[v[0]-k*t,v[1],v[2]];
          face([rings[r][p],rings[r+1][p],rings[r+1][q],rings[r][q]].map(inn),[0,st[r][0],1.4],lining,true);
        }
        if(!light) for(const [a,b] of windows) {
          const O=sideQuad(k,a,b),I=sideQuad(k,a,b,t),c=mean(O);
          for(let i=0;i<4;i++) face([O[i],O[(i+1)%4],I[(i+1)%4],I[i]],c,paint,true);
        }
        if(glazed) for(const [a,b] of windows) face(sideQuad(k,a,b,t*.5),[0,(a+b)/2,1.4],glass);
      }
      // The lining: the headlining, the back of the cabin (open at the back light on Full),
      // the door panels, the dash and the floor (on Light the frame's top is the floor).
      const mid=[0,-.6,1.2],zf=.6,bw=BW-t,gw=GW-t,yd=cf-.1;
      face([[-gw,yq,GT],[gw,yq,GT],[gw,cf-.05,GT],[-gw,cf-.05,GT]],mid,lining,true);
      face([[-bw,yq,zf],[bw,yq,zf],[bw,yq,BELT],[-bw,yq,BELT]],mid,lining,true);
      if(light) face([[-bw,yq,BELT],[bw,yq,BELT],[gw,yq,GT],[-gw,yq,GT]],mid,lining,true);
      else {
        const zl=1.25,zh=1.42,hw=.29,xAt=z=>bw+(gw-bw)*(z-BELT)/(GT-BELT);
        face([[-bw,yq,BELT],[bw,yq,BELT],[xAt(zl),yq,zl],[-xAt(zl),yq,zl]],mid,lining,true);
        face([[-xAt(zh),yq,zh],[xAt(zh),yq,zh],[gw,yq,GT],[-gw,yq,GT]],mid,lining,true);
        for(const k of [-1,1]) face([[k*hw,yq,zl],[k*xAt(zl),yq,zl],[k*xAt(zh),yq,zh],[k*hw,yq,zh]],mid,lining,true);
      }
      for(const k of [-1,1]) face([[k*bw,yq,zf],[k*bw,yd,zf],[k*bw,yd,BELT],[k*bw,yq,BELT]],mid,lining,true);
      face([[-bw,yd,zf],[bw,yd,zf],[bw,yd,BELT],[-bw,yd,BELT]],mid,light?lining:dash,true);
      if(!light) face([[-bw,yq,zf],[bw,yq,zf],[bw,yd,zf],[-bw,yd,zf]],mid,lining,true);
      // Two benches. Light: the backs only, which is what shows over the belt.
      const bench=(y0,y1,zt,cushion)=>{
        const w=.63,c=[0,(y0+y1)/2,1];
        if(light) {
          face([[-w,y1,zf],[w,y1,zf],[w,y1,zt],[-w,y1,zt]],c,mohair);
          face([[-w,y0,zt],[w,y0,zt],[w,y1,zt],[-w,y1,zt]],c,mohair);
          if(y0>yq+.1) face([[-w,y0,zf],[w,y0,zf],[w,y0,zt],[-w,y0,zt]],c,mohair);
          return;
        }
        // The back, its top rolled; then the cushion ahead of it.
        const prof=[[y0,zf],[y0,zt-.05],[y0+.035,zt],[y1-.035,zt],[y1,zt-.05],[y1,.84]];
        loft([prof.map(([py,pz])=>[-w,py,pz]),prof.map(([py,pz])=>[w,py,pz])],()=>mohair,{closed:false,inside:()=>c});
        for(const k of [-1,1]) fan(prof.map(([py,pz])=>[k*w,py,pz]),c,mohair);
        const cz=.84,cy=y1+cushion;
        face([[-w,y1,cz],[w,y1,cz],[w,cy,cz-.02],[-w,cy,cz-.02]],[0,y1,zf],mohair);
        face([[-w,cy,cz-.02],[w,cy,cz-.02],[w,cy,zf],[-w,cy,zf]],[0,y1,zf],mohair);
      };
      bench(-.44,-.32,1.3,.42);
      bench(-1.67,-1.55,1.3,.46);
      // The steering wheel on the car's left, its plane leaning back to the driver.
      {
        const H=[-.36*s,.2,1.22],nrm=[0,-.866,.5],e2=[0,.5,.866],Rw=.2;
        const at=(a,r,o=0)=>[H[0]+r*Math.cos(a),H[1]+r*Math.sin(a)*e2[1]+o*nrm[1],H[2]+r*Math.sin(a)*e2[2]+o*nrm[2]];
        const m=light?8:14,toDash=[H[0],H[1]+.3,H[2]-.2];
        if(light) {
          // A leaning band for the rim, seen as a ring from behind and as an arc from the side.
          loft([[Rw,0],[Rw-.034,.022]].map(([r,o])=>Array.from({length:m},(_,i)=>at(2*Math.PI*i/m,r,o))),()=>lining,{inside:()=>toDash});
        } else {
          const tube=[[Rw+.016,0],[Rw,.016],[Rw-.016,0],[Rw,-.016]];
          for(let i=0;i<m;i++) for(let j=0;j<4;j++) {
            const a=2*Math.PI*i/m,b=2*Math.PI*(i+1)/m,[r0,o0]=tube[j],[r1,o1]=tube[(j+1)%4];
            face([at(a,r0,o0),at(b,r0,o0),at(b,r1,o1),at(a,r1,o1)],at((a+b)/2,Rw),lining);
          }
        }
        for(const a of light?[0,Math.PI,-Math.PI/2]:[Math.PI/6,5*Math.PI/6,-Math.PI/2]) {
          const da=.09,p=[at(a-da*4,.03,.01),at(a+da*4,.03,.01),at(a+da,Rw-.01,.006),at(a-da,Rw-.01,.006)];
          face(p,toDash,lining);
          if(!light) face(p,toDash,lining,true);
        }
        if(!light) rod(H,[H[0],yd,H[2]-(yd-H[1])*.5/.866],.02,5,lining);
      }
    } else {
      // The back light's frame; the glass and the windscreen are the caller's.
      for(const k of [-1,1]) {
        const a=k<0?back[0]:back.at(-1),b=k<0?back[1]:back.at(-2);
        face([a,[k*.55,yb,a[2]],[k*.55,yb,b[2]],b],[0,yb+.4,1.4],paint);
      }
    }
    if(!light) for(const k of [-1,1]) block(x+k*.758,y-.575*s,1.08,.012,2.25,.035,nickel);   // belt moulding
  }

  // --- Running gear: frame, running boards, fenders, wheels.
  block(x,y-.05*s,.38,1.24,3.7,.2,black);
  // A fender: a crowned, skirted band over the wheel from its low lip, over the crown and on
  // round, then swept down to the end of the running board.
  const fender=(k,cy,front)=>{
    const Rf=.46,cz=.414,nA=light?6:11,nS=light?3:4;
    const a0=front?-.12:Math.PI+.12,a1=front?Math.PI-.9:.9,dir=Math.sign(a1-a0);
    const path=[];
    for(let i=0;i<=nA;i++) { const a=a0+(a1-a0)*i/nA; path.push([cy+Rf*Math.cos(a),cz+Rf*Math.sin(a)]); }
    const [py,pz]=path.at(-1),end=front?[.58,.47]:[-.81,.47];
    const l=Math.hypot(end[0]-py,end[1]-pz)*.5,ctrl=[py-dir*Math.sin(a1)*l,pz+dir*Math.cos(a1)*l];
    for(let i=1;i<=nS;i++) {
      const t=i/nS,u=1-t;
      path.push([u*u*py+2*u*t*ctrl[0]+t*t*end[0],u*u*pz+2*u*t*ctrl[1]+t*t*end[1]]);
    }
    const across=light?[[.62,0],[.78,.035],[.95,0],[.95,-.08]]:[[.62,-.05],[.62,0],[.77,.04],[.925,.012],[.95,-.09]];
    const rings=path.map((p,i)=>{
      const q=path[Math.min(i+1,path.length-1)],o=path[Math.max(i-1,0)];
      let ny=-(q[1]-o[1]),nz=q[0]-o[0];
      if(ny*(p[0]-cy)+nz*(p[1]-cz+.2)<0) { ny=-ny; nz=-nz; }
      const h=Math.hypot(ny,nz); ny/=h; nz/=h;
      return across.map(([u,v])=>[k*u,p[0]+ny*v,p[1]+nz*v]);
    });
    loft(rings,()=>black,{closed:!light,inside:light?(r=>{const [p0,p1]=[path[r],path[r+1]];return [k*.78,(p0[0]+p1[0])/2-(p0[0]+p1[0]-2*cy)*.5,(p0[1]+p1[1])/2-.4];}):null});
  };
  // A wheel turned about its axle: the domed hub cap, the painted centre with every other
  // sector darker (the spokes), the rim's lip on Full, and the tyre's section: a leaning wall,
  // the shoulder and the tread, each band turning less than the smoothing's 32 degrees from
  // the last. `cx` is the outer face; `dir` is +1 for the right-hand wheels (outer face at
  // +x). The spare lies on the tail, its face to the rear, with the far shoulder as well.
  const wheel=(cx,cy,cz,dir,r,spare=false)=>{
    const n=light?14:24,spoke=light?0x57534b:0x35322d;
    const at=(rad,a,o)=>spare?[cx+rad*Math.cos(a),cy+dir*o,cz+rad*Math.sin(a)]:[cx+dir*o,cy+rad*Math.cos(a),cz+rad*Math.sin(a)];
    // [radius, offset out from the wheel's face, the tint of the band that ends here]
    const prof=light
      ? [...(spare?[[0,.03,wheelTint]]:[[0,.055,nickel],[.3*r,.03,nickel]]),[.62*r,.02,wheelTint],[.85*r,-.014,tyre],[.975*r,-.075,tyre],
        ...(spare?[]:[[r,-.1625,tyre]])]
      : [[0,.06,nickel],[.3*r,.032,nickel],[.6*r,.012,wheelTint],[.66*r,.03,wheelTint],[.82*r,.0196,tyre],[.93*r,-.0108,tyre],[.99*r,-.0559,tyre],
        ...(spare?[[r,-.085,tyre],[.99*r,-.114,tyre],[.93*r,-.159,tyre]]:[[r,-.17,tyre]])];
    const rings=prof.slice(1).map(([rad,o])=>Array.from({length:n},(_,i)=>at(rad,2*Math.PI*i/n,o)));
    const axle=at(0,0,-.08);
    fan(rings[0],axle,prof[0][2],at(0,0,prof[0][1]));
    loft(rings,(b,i)=>prof[b+2][2]===wheelTint&&prof[b+1][2]===nickel&&i%2?spoke:prof[b+2][2],{inside:()=>axle});
  };
  for(const k of [-1,1]) {
    if(light) {
      face([[k*.65,-.89,.47],[k*.95,-.89,.47],[k*.95,.73,.47],[k*.65,.73,.47]],[k*.8,0,0],black);
      face([[k*.95,-.89,.42],[k*.95,.73,.42],[k*.95,.73,.47],[k*.95,-.89,.47]],[0,0,.45],black);
    } else block(x+k*.8,y-.08*s,.42,.3,1.62,.05,black);
    for(const end of [-1,1]) {
      fender(k,1.43*end,end>0);
      if(!open) wheel(k*.92,1.43*end,.414,k,.367);
    }
  }
  wheel(0,-2.17,.78,-1,.36,true);

  // --- Brightwork: bullet headlamps on stalks, round tail lamps, bowed bumpers.
  for(const k of [-1,1]) {
    const lx=k*.58,ly=1.95,lz=1.0,n=light?8:14;
    const prof=light?[[-.1,0],[0,.115],[.06,.115]]:[[-.13,0],[-.1,.06],[-.04,.105],[.04,.12],[.07,.115]];
    const rings=prof.slice(1).map(([dy,rad])=>Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n; return [lx+rad*Math.cos(a),ly+dy,lz+rad*Math.sin(a)];
    }));
    fan(rings[0],[lx,ly,lz],nickel,[lx,ly+prof[0][0],lz]);
    loft(rings,()=>nickel,{inside:()=>[lx,ly,lz]});
    fan(rings.at(-1),[lx,ly,lz],lens,[lx,ly+prof.at(-1)[0]+.015,lz]);
    // The tail lamp: a nickel drum standing off the body's corner, its lens red.
    const tx=k*.6,ty=-2,tz=.8,m=light?8:12,tr=.052;
    const ring=(rad,yy)=>Array.from({length:m},(_,i)=>{ const a=2*Math.PI*i/m; return [tx+rad*Math.cos(a),yy,tz+rad*Math.sin(a)]; });
    const shell=light?[ring(tr,ty),ring(tr,ty-.05)]:[ring(tr*.55,ty+.012),ring(tr,ty-.008),ring(tr,ty-.045),ring(tr*.86,ty-.055)];
    loft(shell,()=>nickel,{inside:()=>[tx,ty-.02,tz]});
    fan(shell.at(-1),[tx,ty,tz],tailRed,[tx,ty-(light?.058:.066),tz]);
    if(light) continue;
    fan(shell[0],[tx,ty-.03,tz],nickel);
    block(x+lx,y+ly*s,.6,.04,.04,.3,nickel);
    rod([tx,ty+.012,tz],[tx-k*.03,ty+.075,tz],.014,5,nickel);
  }
  for(const end of [-1,1]) {
    const m=light?3:8,ring=light?[[-.03,.055],[.03,.055],[.03,-.055]]
      :Array.from({length:6},(_,i)=>[.03*Math.cos(Math.PI*i/3),.055*Math.sin(Math.PI*i/3)]);
    const path=Array.from({length:m+1},(_,i)=>{
      const bx=-.88+1.76*i/m,t=Math.abs(bx)/.88;
      return [bx,end*(2.205+.025*(1-t*t)-.05*Math.max(0,(t-.8)/.2)**2),.42];
    });
    const rings=path.map(([px,py,pz])=>ring.map(([dy,dz])=>[px,py+end*dy,pz+dz]));
    loft(rings,()=>nickel,light?{closed:false,inside:()=>[0,end*1.9,.3]}:{});
    if(light) continue;
    fan(rings[0],[path[1][0],path[1][1],.42],nickel);
    fan(rings.at(-1),[path.at(-2)[0],path.at(-2)[1],.42],nickel);
  }
  solid(x,y,1.86,4.45,1.89);
}

export function approaches(rail,ground,confidence,detail) {
  const pieces=[],footprints=[],decks=[],light=detail==='light';
  const p=[],c=[],color=new THREE.Color();
  const koss='koss_century_progress_panorama_1933',guide='century_of_progress_1933_official_guide';
  const steel=0x373936,glass=0x243137,soot=0x282625,cream=0xc5b496;
  let pos,id,serial=0;
  // Forward along a surveyed straight, left toward the lake on southbound
  // stretches. Use the existing rail centres, pitch and head elevation.
  function frame(e,n,h,a=1,b=0) {
    pos=(x,y,z)=>[e+x*a-y*b,h+z,-n-x*b-y*a];
  }
  function along(group,segment,offset) {
    const line=rail.groups[group].line;
    const [e,n]=line[segment],[u,v]=line[segment+1];
    const l=Math.hypot(u-e,v-n),a=(u-e)/l,b=(v-n)/l;
    const h=ground(e,n);
    frame(e-offset*b,n+offset*a,h,a,b);
    return h;
  }
  function quad(a,b,d,e,tint) {
    color.setHex(tint);
    for(const v of [a,b,d,d,e,a]) {
      p.push(...v);
      c.push(color.r,color.g,color.b);
    }
  }
  function block(x,y,z,w,d,h,tint,scale=1) {
    const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
    const r=ring(z,1),s=ring(z+h,scale);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(r[i],r[j],s[j],s[i],tint);
    }
    quad(...s,tint);
    if(z>.05)quad(...r.reverse(),tint);
  }
  function plan(x,y,w,d) {
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
      const [e,,v]=pos(x+w*a/2,y+d*b/2,0);
      return [e,-v];
    });
  }
  function solid(x,y,w,d,h) {
    footprints.push({id:id+':'+(++serial),pts:plan(x,y,w,d),top:pos(x,y,h)[1]});
  }
  // T-4572: a face of three or four points in the frame's metres, turned away from `inside`.
  function face(pts,inside,tint) {
    const [a,b,d]=pts,u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const out=n[0]*(a[0]-inside[0])+n[1]*(a[1]-inside[1])+n[2]*(a[2]-inside[2])>=0;
    const W=(out?pts:[...pts].reverse()).map(q=>pos(...q));
    if(W.length===4) return quad(...W,tint);
    color.setHex(tint);
    for(const v of W) { p.push(...v); c.push(color.r,color.g,color.b); }
  }
  // T-4572: a steel coach's clerestory roof, lofted: the lower deck curving up from the eave,
  // the raised deck with its dark deck-light band and arched top, the raised deck running
  // down into the hood at each end and the hood rounding down over the vestibule. `level` 2
  // is a car at the station platforms on Full, 0 a far yard car on Light, 1 the rest.
  function coachRoof(x,z,level) {
    const nL=level>1?3:2,nC=level>1?3:1,E=1.575,cw=.93,zl=.36,zt=.83,z0=z+3.54;
    const sec=(sx,f,g)=>{
      const half=k=>{
        const out=[],zw=zl+.24*f,top=zl+(zt-zl)*f;
        for(let i=0;i<=nL;i++) { const t=i/nL*Math.PI/2; out.push([k*(cw+.04+(E-cw-.04)*Math.cos(t)),zl*Math.sin(t)]); }
        for(let i=0;i<nC;i++) { const t=i/nC*Math.PI/2; out.push([k*cw*Math.cos(t),zw+(top-zw)*Math.sin(t)]); }
        return out;
      };
      return [...half(-1),[0,zl+(zt-zl)*f],...half(1).reverse()].map(([yy,zz])=>[x+sx,yy*(1-.05*(1-g)),z0+zz*g]);
    };
    const half=level>1?[[9.7,1,1],[10.3,.6,1],[10.7,0,1],[11.2,0,.8],[11.485,0,.2]]
      :level?[[9.9,1,1],[10.7,0,1],[11.485,0,.3]]:[[10.3,1,1],[11.485,0,.3]];
    const st=[...half.map(([sx,f,g])=>[-sx,f,g]).reverse(),...half],rings=st.map(e=>sec(...e)),m=rings[0].length-1;
    const inside=[x,0,z0-.2];
    for(let r=0;r+1<rings.length;r++) for(let i=0;i<m;i++) {
      const j=Math.min(i,m-1-i),tint=j<nL?0x726e65:j===nL?0x3d403c:0x858074;
      face([rings[r][i],rings[r+1][i],rings[r+1][i+1],rings[r][i+1]],inside,tint);
    }
    for(const ring of [rings[0],rings.at(-1)]) for(let i=0;i<m;i++) face([[ring[0][0],0,z0],ring[i],ring[i+1]],inside,0x726e65);
  }
  // T-4572: a four-wheel truck: the bolster between the wheels, an equalizer bar each side
  // and four round wheels (10 sides on Light, 14 on Full) where a box stood.
  function coachTruck(tx,z,rich) {
    block(tx,0,z+.2,2.1,1.25,.62,soot);
    const n=light?10:14;
    for(const k of [-1,1]) {
      if(light) face([[tx-1.7,k*1.02,z+.36],[tx+1.7,k*1.02,z+.36],[tx+1.7,k*1.02,z+.62],[tx-1.7,k*1.02,z+.62]],[tx,0,z+.5],steel);
      else block(tx,k*1.02,z+.36,3.4,.09,.26,steel);
      for(const dx of [-1.22,1.22]) {
        const cx=tx+dx,cy=k*.93,cz=z+.46,ring=Array.from({length:n},(_,i)=>{ const a=2*Math.PI*i/n; return [cx+.46*Math.cos(a),cy,cz+.46*Math.sin(a)]; });
        for(let i=0;i<n;i++) face([[cx,cy+k*.03,cz],ring[i],ring[(i+1)%n]],[cx,0,cz],0x2b2826);
        if(rich&&!light) block(cx,k*1.06,z+.36,.3,.1,.3,soot);   // the journal box
      }
    }
  }
  // A round tank slung under the floor, along the car.
  function coachTank(cx,cy,cz,r,len) {
    const n=light?8:12,ring=sx=>Array.from({length:n},(_,i)=>{ const a=2*Math.PI*i/n; return [cx+sx,cy+r*Math.cos(a),cz+r*Math.sin(a)]; });
    const a=ring(-len/2),b=ring(len/2),mid=[cx,cy,cz];
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      face([a[i],b[i],b[j],a[j]],mid,soot);
      face([[cx-len/2-.05,cy,cz],a[i],a[j]],mid,soot);
      face([[cx+len/2+.05,cy,cz],b[i],b[j]],mid,soot);
    }
  }
  function finish(label,note,sources,sky=false) {
    const geometry=new THREE.BufferGeometry();
    for(const [name,array] of [['position',p],['color',c]]) geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,3));
    geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
    geometry.computeVertexNormals();
    smoothRuns(geometry,[[0,p.length/3,32]]); // T-4447: cars and round parts shade smooth
    p.length=c.length=0;
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
    if(sky)horizon(material);
    confidence?.patch(material);
    // T-4451: the passenger coaches' painted steel sides, dulled by the yard's smoke.
    if(id==='ic_coaches_1933') applySurface1933(material,{project:'object',layer:ENAMEL,light,rough:.45,strength:.8});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='context:fair:'+id;
    mesh.castShadow=mesh.receiveShadow=mesh.frustumCulled=!sky;
    // T-4609: a mile and a half of standing coaches, whole in the sun's pass (which reaches 120 m on a phone).
    if(id==='ic_coaches_1933') nearRange(mesh,light?1300:2400,{shadow:light?170:320});
    pieces.push({mesh,record:{label,note,source_ids:sources,id,confidence:'reconstructed'}});
  }

  id='loop_1933';
  const stone=[0x8d8275,0x776a60,0x918579,0x796d61,0x9b9382,0x978f80,0x666159,0x967968,0x8e8779,0x414943];
  // Far to near for silhouettes sharing a depth at the far clipping plane.
  const skyline=[...towers,...midcity].sort((a,b)=>b[2]-a[2]);
  for(const row of skyline) {
    const [,e,n,h,w,d,form]=row,i=towers.indexOf(row);
    frame(e,n,0);
    if(i<0) {
      silhouette(row,block,quad,pos,light);
      continue;
    }
    const cap=stone[i%stone.length], wall=0x524f4d;
    function tier(x,y,z,width,depth,height) {
      block(x,y,z,width,depth,height,wall);
      block(x,y,z+height-1,width+.65,depth+.65,1.2,cap);
      for(const sign of [-1,1]) {
        if(!light)for(let t=3.6;t<height-2;t+=3.72) {
          const j=depth*.5*sign,k=width*.5*sign;
          const a=y+j+.045*sign,b=x+k+.042*sign;
          quad(pos(x+k,a,z+t),pos(x-k,a,z+t),pos(x-k,a,z+t+.81),pos(x+k,a,z+t+.81),cap);
          quad(pos(b,y-j,z+t),pos(b,y+j,z+t),pos(b,y+j,z+t+.81),pos(b,y-j,z+t+.81),cap);
        }
        const bays=light?4:8;
        for(let j=0;j<=bays;j++) {
          const u=j/bays-.5;
          block(x+u*(width-2),y+sign*depth/2,z,Math.max(.9,width/(bays*2.4)),.75,height,cap);
          block(x+sign*width/2,y+u*(depth-2),z,.75,Math.max(.9,depth/(bays*2.4)),height,cap);
        }
      }
    }
    // The light Mather shaft and the much darker Carbide and Carbon
    // tower are distinct against the sky. See SKYLINE-VIEWS.md for
    // the Koss crop and the nearer 1928 and 1929 views.
    if(row[0]==='Mather') {
      const ivory=0xb8aea0, sash=0x817b75;
      tier(0,0,-4,w,d,.56*h+4);
      // Eight flat faces rise above the rectangular office block. Keep
      // the stepped upper lantern and the thin ribs even in Light.
      const corners=Array.from({length:8},(_,j)=>{
        const a=(j+.5)*Math.PI/4;
        return [Math.cos(a),Math.sin(a)];
      });
      function octagon(bottom,top,radius,tint) {
        const ring=z=>corners.map(([u,v])=>pos(u*radius,v*radius,z*h));
        const lo=ring(bottom),hi=ring(top);
        for(let j=0;j<8;j++) {
          const k=(j+1)%8;
          quad(lo[j],lo[k],hi[k],hi[j],tint);
        }
        quad(hi[0],hi[1],hi[2],hi[3],tint);
        quad(hi[0],hi[3],hi[4],hi[7],tint);
        quad(hi[4],hi[5],hi[6],hi[7],tint);
      }
      octagon(.56,.61,10.7,ivory);
      octagon(.61,.88,9.2,sash);
      octagon(.88,.945,7.65,sash);
      if(!light) for(const sill of [.68,.845,.875]) octagon(sill,sill+.006,9.38,ivory);
      octagon(.945,.978,5.05,ivory);
      octagon(.978,1,2.58,cap);
      for(const [u,v] of corners) {
        block(9.1*u,9.1*v,.60*h,1.58,1.58,.30*h,ivory);
        block(7.6*u,7.6*v,.88*h,1.33,1.33,.077*h,ivory);
        if(!light) block(5*u,5*v,.945*h,.85,.85,.042*h,ivory);
      }
      continue;
    }
    if(row[0]==='Carbide and Carbon') {
      const green=0x34413c, dark=0x232c2b, gilding=0xb39859;
      tier(0,0,-4,w,d,.54*h+4);
      block(0,0,.54*h,19,22,.313*h,dark);
      block(0,0,.853*h,16.6,19.6,.059*h,green);
      block(0,0,.912*h,16.8,19.8,.012*h,gilding);
      for(const sign of [-1,1]) {
        for(let j=-2;j<=2;j++) {
          const rise=h*(Math.abs(j)===2?.334:.369);
          block(j*4,10.3*sign,.54*h,1.62,2.28,rise,green);
          block(8.79*sign,j*4.8,.54*h,2.32,1.71,rise,green);
        }
        for(const k of [-1,1]) block(k*7.62,sign*9.13,.887*h,1.48,1.48,.052*h,gilding);
      }
      block(0,0,.924*h,6.3,6.3,.06*h,green);
      for(const sign of [-1,1]) for(const k of [-1,1])
        block(k*2.8,sign*2.8,.924*h,.9,.9,.06*h,gilding);
      block(0,0,.984*h,6.45,6.45,.016*h,gilding,.71);
      continue;
    }
    const y=form==='C'?-d*.23:0, base=form==='S'?.71:.50;
    tier(0,0,-4,w,d,h*base+4);
    if(form==='C') {
      tier(0,y,h*base,.29*w,.36*d,.36*h);
      block(0,y,.86*h,.23*w,.32*d,.14*h,cap,.44);
    } else {
      const q=form==='P'?.41:.73;
      tier(0,0,h*base,q*w,q*d,(.88-base)*h);
      if(form==='P') {
        block(0,0,.88*h,.42*w,.42*d,.097*h,cap,.11);
        block(0,0,.977*h,1.8,1.8,.023*h,cream);
      } else if(form==='B') {
        block(0,0,.88*h,.68*w,.68*d,.12*h,cap,.49);
      } else {
        block(0,0,.88*h,.54*w,.54*d,.068*h,cap);
        block(0,0,.948*h,.36*w,.36*d,.052*h,wall);
      }
    }
  }
  finish('Downtown Chicago, looking north','The Koss panorama shows tall stepped towers concentrated toward the Loop. The reconstructed Loop includes the low roofline of Printers Row and Old St. Mary’s twin spires. Modern city surveys locate surviving buildings. Their 1933 profiles, heights and haze are estimates.',
    [koss,'chicago_downtown_survey_1933','chicagology_plymouth_old_st_marys','jevne_almini_1866_plymouth_congregational_plate'],true);

  id='ic_coaches_1933';
  // [group, segment, track, cars, start]. Groups 2, 3, 11 and 12 were added
  // by T-4399 where the reconstructed track groups lie clear of each other.
  for(const [group,segment,track,n,start,plain] of [[1,1,1,5,20],[1,1,5,4,44],[1,6,1,8,19],[1,6,3,7,30],[1,6,6,6,22],
    [1,0,2,10,20],[1,0,6,9,40],[2,1,1,6,175],[2,1,5,6,170],[2,1,8,5,190],[3,1,1,7,20],[3,1,3,6,40],
    [11,1,0,6,30],[12,1,3,5,40],
    // T-4424: trains standing at Central Station's platforms (its stub tracks
    // follow the surveyed groups; see surroundings-1933.js).
    ...(rail.station ? [[1,5,5],[3,5,8],[5,4,12]].map(([k,n,start])=>[rail.station.first_group+k,0,0,n,start]) : []),
    // T-4436: cuts standing on the yard tracks between 16th and 33rd Streets, so the
    // yards beside the fair read as a working railroad. Each lies on its own track,
    // 3.6 m or more from every other track centre, off the 18th Street bridge and
    // clear of the street crossings, and 15 m or more from the electric's run.
    ...(rail.groups.length>12 ? [[2,4,4,8,6],[2,4,6,6,30],[5,3,1,8,6],[5,4,1,8,6],[6,3,0,5,6],
      [2,6,1,7,6],[2,6,3,5,30],[2,7,5,5,6],[5,5,1,6,6],[5,6,0,8,6],[5,6,2,6,30],[9,0,1,4,6],[9,0,3,4,6],
      [11,3,2,8,6],[12,2,1,6,6],[11,5,1,8,6],
      // Opposite Soldier Field the Koss photograph shows parallel coach roofs
      // west of the electric main. The east yard has 131 m of straight track
      // here before the bend. Leave a track between the three estimated cuts.
      [3,2,0,5,4],[3,2,2,5,8],[3,2,4,4,12]].map(cut=>[...cut,true]) : [])]) {
    const row=rail.groups[group];
    along(group,segment,(track+.5-row.count/2)*rail.pitch_m);
    const z=.087+.003*group+rail.rail_m[1],pitch=23.4;
    solid(start+n*pitch/2,0,n*pitch,3.23,z+4.43);
    for(let i=0;i<n;i++) {
      const x=start+(i+.5)*pitch,tint=track===3?0x534738:0x3c443a;
      if(plain) {
        // The yard cuts (T-4436) are seen from the bridges, the lot and the air, never
        // alongside: the same car in its masses, the sash as one dark band a side.
        const paint=(group+track+i)%3?0x3c443a:0x534738;
        block(x,0,z+.91,22.78,3.08,2.63,paint);
        block(x,0,z+.34,light?17:9,1.8,.6,soot);
        if(!light) for(const k of [-1,1]) block(x+k*7.58,0,z,3.9,2.1,.7,soot);
        coachRoof(x,z,light?0:1);
        for(const k of [-1,1]) {
          const y=1.545*k,[a,b]=k>0?[x+10.2,x-10.2]:[x-10.2,x+10.2];
          quad(pos(a,y,z+1.99),pos(b,y,z+1.99),pos(b,y,z+3.02),pos(a,y,z+3.02),0x2a3236);
          if(!light) quad(pos(a,y*1.002,z+1.86),pos(b,y*1.002,z+1.86),pos(b,y*1.002,z+1.92),pos(a,y*1.002,z+1.92),0xb0945b);
        }
        continue;
      }
      // T-4572: the cars at Central Station's platforms, which a visitor walks beside, are
      // `rich`: tanks and battery boxes under the floor, steps under the vestibule doors and,
      // on Full, the sash set back between raised piers.
      const rich=group>=(rail.station?.first_group??Infinity);
      block(x,0,z+.91,22.78,3.08,2.63,tint);
      block(x,0,z+.77,22.92,3.11,.2,steel);
      if(rich) {
        block(x,0,z+.36,8.2,.5,.43,soot);
        for(const k of [-1,1]) {
          block(x-k*1.9,k*1.08,z+.36,1.7,.5,.42,soot);
          coachTank(x+k*1.7,k*1.05,z+.58,.2,2.1);
          for(const end of [-1,1]) {
            block(x+end*10.55,k*1.36,z+.52,.8,.34,.06,steel);
            if(!light) block(x+end*10.55,k*1.5,z+.27,.8,.3,.06,steel);
          }
        }
      } else block(x,0,z+.34,9,1.7,.52,soot);
      block(x,0,z+.62,23.4,.44,.25,steel);
      for(const s of [-1,1]) {
        coachTruck(x+s*7.58,z,rich);
        block(x+s*10.52,0,z+1,1.06,3.115,2.36,0x343a32);
        block(x+s*11.4,0,z+1,.082,.91,2.22,steel);
        block(x+s*11.45,0,z+2.16,.06,.58,.84,glass);
        if(!light) for(const end of [-1,1]) {
          const t=x+end*10.51;
          block(t,1.567*s,z+2.05,.62,.046,.91,glass);
          block(t+.48,1.582*s,z+1.2,.04,.059,1.42,cream);
        }
        const deep=rich&&!light;
        for(let j=0;j<15;j++) {
          const t=x+s*((j-7)*1.34);
          const y=(deep?1.545:1.559)*s;
          quad(pos(t+.526*s,y,z+1.99),pos(t-.526*s,y,z+1.99),
            pos(t-.526*s,y,z+3.02),pos(t+.526*s,y,z+3.02),j%5===i%4?0x655e50:glass);
        }
        if(deep) {
          // The piers between the sash and the header over it stand 3 cm proud of the glass.
          for(let j=0;j<=15;j++) {
            const t=x+(j-7.5)*1.34,a=t-.144,b=t+.144,y0=1.541*s,y1=1.575*s,lo=z+1.95,hi=z+3.06,mid=[t,0,z+2.5];
            face([[a,y1,lo],[b,y1,lo],[b,y1,hi],[a,y1,hi]],mid,tint);
            face([[a,y0,lo],[a,y1,lo],[a,y1,hi],[a,y0,hi]],mid,tint);
            face([[b,y0,lo],[b,y1,lo],[b,y1,hi],[b,y0,hi]],mid,tint);
          }
          face([[x-10.2,1.575*s,z+3.02],[x+10.2,1.575*s,z+3.02],[x+10.2,1.575*s,z+3.1],[x-10.2,1.575*s,z+3.1]],[x,0,z+3],tint);
          face([[x-10.2,1.541*s,z+3.02],[x+10.2,1.541*s,z+3.02],[x+10.2,1.575*s,z+3.02],[x-10.2,1.575*s,z+3.02]],[x,1.56*s,z+3.2],tint);
        }
        block(x,1.554*s,z+1.89,22.6,.04,.058,0xb0945b);
      }
      coachRoof(x,z,rich&&!light?2:1);
      if(!light)for(let j=-5;j<=5;j++)block(x+j*1.78,0,z+4.35,.46,.49,.08,steel);
    }
  }
  finish('Illinois Central passenger yard','The left edge of the 1933 panorama shows parallel cuts of passenger cars with raised roofs and repeated roof vents. These cuts stand on reconstructed sidings and at Central Station’s platforms. Their car counts, lengths, paint and precise locations are estimates.',rail.source_ids);

  id='ic_platform_1933';
  const h=along(0,6,14.74);
  block(82,0,0,124,4.48,.22,0x837a68);
  decks.push({id,kind:'platform',pts:plan(82,0,124,4.48),y:h+.22});
  for(const sign of [-1,1])block(82,sign*2.125,.173,124,.25,.064,cream);
  for(const x of [57,110]) {
    block(x,0,3.54,43,3.96,.21,steel);
    block(x,0,3.75,43.1,4.05,.29,0x605950,.82);
    block(x,0,3.23,42,.23,.31,0x37332d);
    for(let j=-3;j<=3;j++) {
      const t=x+6.48*j;
      block(t,0,.22,.21,.21,3.08,steel);
      block(t,0,.22,.34,.34,.71,cream);
      block(t,0,3.27,.21,3.7,.27,steel);
      solid(t,0,.34,.34,3.55);
    }
  }
  finish('Illinois Central · 18th Street platforms','The guide describes trains stopping beside the fair. The 18th Street crossing in the Koss photograph has a low, sheltered platform immediately to the south. This reconstructed platform follows the available space beside the tracks. Its width, height and roof spans are estimates.',[...rail.source_ids,guide]);

  // The parking fields themselves are built in edges-1933.js (T-4399).
  return {pieces,footprints,decks};
}
