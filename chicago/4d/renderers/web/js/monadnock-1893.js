// SPDX-License-Identifier: GPL-3.0-or-later
// The Monadnock Block on Dearborn from Jackson to Van Buren. The north half (Burnham & Root,
// 1891) and the south half (Holabird & Roche, 1893) are different designs and are drawn so.
// Bays, heights and mouldings are measured from the Fuller Company's photograph of the north
// half and the Architectural Record's 1895 photograph of the south half. The measurements and
// the cameras are in data/traces/fairgrounds/1893/landmark-views/monadnock.json.
import { createFacadeKit, finish, tone, frame, along } from './facade-kit-1893.js';

/** Top of the south half's cornice above the walk. */
export const MONADNOCK_TOP=67;
export const MONADNOCK_ROOF=65.2;

const INSET=.46, NORTH=59.83, ARCH=62.55;
const brick=finish('#706662','brick'), brickDark=finish('#615955','brick'), granite=finish('#3d3b3a','stone');
const iron=finish('#47403b','metal'), sash=finish('#33291f'), lead=finish('#55534f','metal');
const southBrick=finish('#786a61','brick'), terra=finish('#7c6e65','dressed'), terraDark=finish('#66594f','dressed'), pale=finish('#8b7f74','dressed'), crown=finish('#4a413b','dressed'), shade=finish('#2b2622'), under=finish('#3a322d','dressed');
const hood=finish('#4c433f','brick'), plain=finish('#5a4f4a','dressed'), shopSash=finish('#8f8778');
const southSash=finish('#3a2c22'), door=finish('#3b2819'), canvas=finish('#d3cab4');

const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// The wall leans out to its base below the second-floor sills' line and rolls out at the parapet.
const leaning=y=>y<4.25?.42:y<7.4?.42*(1-Math.sin((y-4.25)/3.15*Math.PI/2)):y>63.4?.72*(1-Math.cos(Math.min(1,(y-63.4)/1.9)*Math.PI/2)):0;
// A sharp corner at the street, rounded more and more with height.
const turning=y=>.05+.3*smooth(2,60,y)+.6*smooth(61,65.3,y);
// Both are drawn as straight runs between the same heights, so that walls, corners and
// openings meet edge to edge.
const LEVELS=[-2,4.25,4.8,5.4,6,6.7,7.4,20,35,50,63.4,63.9,64.3,64.7,65,65.3];
const COARSE=[-2,4.25,5.6,7.4,63.4,64.5,65.3];
const runs=(f,rows)=>y=>{
  let i=0;while(i<rows.length-2&&rows[i+1]<y)i++;
  const a=rows[i],b=rows[i+1];
  return f(a)+(f(b)-f(a))*Math.max(0,Math.min(1,(y-a)/(b-a)));
};

export function drawMonadnock(record,ground0,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift});
  const P=record.pts.map(([e,n])=>[e,-n]);
  // Draw the wall a little inside the plot line: the spreading base then fills the plot.
  const corner=P.map((p,i)=>{
    const a=frame(P[(i+3)%4],p),b=frame(p,P[(i+1)%4]);
    return [p[0]-(a.n[0]+b.n[0])*INSET,p[1]-(a.n[1]+b.n[1])*INSET];
  });
  const S=frame(corner[0],corner[1]), E=frame(corner[1],corner[2]), N=frame(corner[2],corner[3]), W=frame(corner[3],corner[0]);
  const cut=E.w-NORTH, foot=ground0;
  north(kit,{E,N,W,cut,foot,light});
  south(kit,{S,E,W,cut,foot,light});
  kit.core([along(S,1.8,-1.8),along(S,S.w-1.8,-1.8),along(N,1.8,-1.8),along(N,N.w-1.8,-1.8)],foot,64,brickDark);
  return kit;
}

function north(kit,{E,N,W,cut,foot,light}){
  const unitE=NORTH/1790, unitN=N.w/604;
  const rows=light?COARSE:LEVELS, levels=[foot,...rows.slice(1)], lean=runs(leaning,rows), turn=runs(turning,rows);
  const sill=n=>9.18+3.872*(n-3), high=2.65, floors=Array.from({length:14},(_,i)=>i+3);
  const layout=(F,singles,bays,base,ends,toS)=>{
    const holes=[], put=[];
    const span=(a,b)=>{const x=toS(a),y=toS(b);return x<y?[x,y]:[y,x];};
    const opening=(l,r,b,t,draw)=>{holes.push({l,r,b,t});put.push(draw);};
    const single=(l,r,b,t,o={})=>opening(l,r,b,t,()=>kit.window(F,l,r,b,t,lean,{wallFinish:brickDark,sash,sill:iron,depth:.34,levels,sillOut:.07,...o}));
    for(const [a,b] of singles){
      const [l,r]=span(a,b);
      for(const n of floors)single(l,r,sill(n),sill(n)+high);
      single(l,r,4.72,7);
    }
    for(const {at:[a,b],above,front,deep,lights} of bays){
      const [l,r]=span(a,b), side=(r-l-front)/2;
      // The top floor has small windows over the bay: four close together on the long sides, and on
      // Jackson three spread evenly between the single ones.
      if(lights>1)for(let i=0;i<4;i++){const x=(l+r)/2+(i-1.5)*1.4;single(x-.51,x+.51,sill(16),sill(16)+high);}
      else{const [from,to]=span(...above), pitch=(to-from)/4;for(let i=1;i<4;i++){const x=from+i*pitch;single(x-.5,x+.5,sill(16),sill(16)+high);}}
      holes.push({l,r,b:7.4,t:59.5});
      put.push(()=>bay(F,l,r,side,deep,lights));
      // A wide, deep-silled opening on the battered wall under each bay.
      opening(l+.35,r-.35,4.72,6.9,()=>{
        kit.window(F,l+.35,r-.35,4.72,6.9,lean,{wallFinish:brickDark,sash,depth:.42,lights:lights+1,levels});
      });
    }
    for(const d of base)d(opening,span);
    const [left,right]=ends;
    kit.wall(F,left?y=>turn(y):toS.start??0,right?y=>F.w-turn(y):toS.end??F.w,foot,65.3,lean,brick,holes,levels);
    // The light setting leaves the glass out of the west side, which no street view takes in.
    if(!light||F!==W)put.forEach(f=>f());else for(const {at:[a,b],front,deep,lights} of bays){const [l,r]=span(a,b);bay(F,l,r,(r-l-front)/2,deep,lights,false);}
    // The sill course on top of the base.
    const from=left?0:toS.start??0,to=right?F.w:toS.end??F.w;
    return [from,to];
  };

  function bay(F,l,r,side,deep,lights,glazed=true){
    const plan=[[l,0],[l+side,deep],[r-side,deep],[r,0]];
    const path=plan.map(([s,d])=>along(F,s,d)), R=light?0:.16;
    const facets=[0,1,2].map(i=>frame(path[i],path[i+1]));
    facets.forEach((G,i)=>{
      const a=i?R:0,b=G.w-(i<2?R:0), holes=[], list=[];
      const k=i===1&&!light?lights:1, pier=i===1?(lights>1?.24:.3):lights>1?.12:.26, w=(b-a-2*pier+(k-1)*-.3)/k;
      for(let n=3;n<=15;n++)for(let j=0;j<k;j++){
        const x=a+pier+j*(w+.3);
        const h={l:x,r:x+w,b:sill(n),t:sill(n)+high};holes.push(h);list.push(h);
      }
      kit.wall(G,a,b,8.6,59.1,0,brick,holes);
      if(glazed)for(const h of list)kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:brickDark,sash,sill:iron,depth:i===1?.2:.1,sillOut:.06,...(i===1?{}:{blinds:0})});
      if(i<2&&R){
        // The bay's moulded brick corners.
        const H=facets[i+1], q=path[i+1], bend=Math.acos(G.n[0]*H.n[0]+G.n[1]*H.n[1]), t=Math.tan(bend/2), c=R/t;
        const o=along(G,G.w-R,-c), a0=Math.atan2(G.n[0],G.n[1]),a1=Math.atan2(H.n[0],H.n[1]);
        let d=a1-a0;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;
        kit.turned(o,[[c,8.6],[c,59.1]],brick,{segments:28,from:a0,to:a0+d,cap:false});void q;
      }
    });
    // Rolled out from the wall at the foot.
    const steps=light?2:7, row=k=>{const t=k/steps*Math.PI/2, f=1-Math.cos(t);return plan.map(([s,d])=>{const p=along(F,s,d*f);return [p[0],7.4+1.2*Math.sin(t),p[1]];});};
    for(let k=0;k<steps;k++){const a=row(k),b=row(k+1);for(let i=0;i<3;i++)kit.poly([a[i],a[i+1],b[i+1],b[i]],brick);}
    kit.sweep(path,light?[[0,58.9],[.4,59.4],[0,59.5]]:[[0,58.82],[.06,58.86],[.16,59.02],[.36,59.18],[.42,59.24],[.42,59.44],[0,59.5]],hood,{caps:false});
    kit.poly(path.map(p=>[p[0],59.5,p[1]]),lead);
  }

  // Ground floor: shops under the bays, granite door frames at the entrances.
  const shop=(a,b)=>(opening,span)=>{
    const [l,r]=span(a,b), F=opening.F;
    opening(l,r,.55,3.55,()=>kit.window(F,l,r,.55,3.55,lean,{wallFinish:brickDark,sash:shopSash,sill:pale,depth:.34,lights:3,hung:false,transom:2.85,bar:.06,mullion:.12,blinds:.1}));
  };
  const entry=(a,b)=>(opening,span)=>{
    const [x,y]=span(a,b),c=(x+y)/2,l=c-.95,r=c+.95,F=opening.F,d=lean(1);
    opening(l,r,.12,3.3,()=>{
      kit.window(F,l,r,.12,3.3,lean,{wallFinish:brickDark,sash:door,depth:.9,lights:2,hung:false,transom:2.55,bar:.11,blinds:0});
      if(light)return;
      // Great blocks of dark stone: posts and a deep lintel.
      for(const [p,q] of [[l-.72,l],[r,r+.72]])for(let i=0;i<4;i++)kit.box(F,p,q,i*.83,i*.83+.8,d,d+.12,tone(plain,.95+.04*(i%3)),{foot:!!i});
      kit.box(F,l-.86,r+.86,3.32,4.0,d,d+.2,plain);
      kit.box(F,l,r,0,.1,d-.9,d+.5,granite,{foot:false});
    });
  };
  const small=(a,b)=>(opening,span)=>{
    const [l,r]=span(a,b),F=opening.F;
    opening(l,r,.95,3.15,()=>kit.window(F,l,r,.95,3.15,lean,{wallFinish:brickDark,sash,sill:granite,depth:.34}));
  };
  const bind=(F,list)=>list.map(f=>(o,s)=>{const open=(...k)=>o(...k);open.F=F;f(open,s);});

  const singles=[[69,117],[162,208],[489,532],[817,862],[1153,1211],[1494,1538]];
  // The bays, and the single windows either side between which the top floor's are spaced.
  const bays=[[[260,431],[185,510]],[[586,756],[510,840]],[[935,1092],[840,1182]],[[1273,1428],[1182,1516]],[[1604,1748],[1516,1835]]].map(([at,above])=>({at,above,front:3.1,deep:1.02,lights:2}));
  const shops=bays.map(({at:[a,b]})=>shop(a+6,b-6));
  const east=u=>E.w-u*unitE;east.start=cut;
  const west=u=>u*unitE;west.end=NORTH;
  layout(E,singles,bays,bind(E,[small(69,117),small(162,208),entry(489,532),small(817,862),entry(1153,1211),small(1494,1538),...shops]),[false,true],east);
  layout(W,singles,bays,bind(W,[small(69,117),small(162,208),small(489,532),small(817,862),entry(1153,1211),small(1494,1538),...shops]),[true,false],west);
  const nb=[[[106,270],[72,303]],[[339,503],[303,539]]].map(([at,above])=>({at,above,front:2.05,deep:.8,lights:1}));
  layout(N,[[56,88],[287,319],[523,554]],nb,bind(N,[small(56,88),entry(287,319),small(523,554),shop(112,264),shop(345,497)]),[true,true],u=>u*unitN);

  // The two corners on Jackson, sharp at the walk and round at the top.
  for(const [A,B] of [[E,N],[N,W]]){
    const k=light?2:7, a0=Math.atan2(A.n[0],A.n[1]);let da=Math.atan2(B.n[0],B.n[1])-a0;
    while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;
    const point=(y,i)=>{
      const R=turn(y),t=a0+da*i/k,c=along(A,A.w-R,-R),q=R+lean(y);
      // Land exactly on both walls: the block is not quite square.
      const o=along(B,R,-R), m=[c[0]+(o[0]-c[0])*i/k,c[1]+(o[1]-c[1])*i/k];
      return {p:[m[0]+q*Math.sin(t),y,m[1]+q*Math.cos(t)],n:[Math.sin(t),0,Math.cos(t)]};
    };
    for(let j=0;j<levels.length-1;j++)for(let i=0;i<k;i++){
      const q=[point(levels[j],i),point(levels[j],i+1),point(levels[j+1],i+1),point(levels[j+1],i)];
      kit.poly(q.map(v=>v.p),brick,q.map(v=>v.n));
    }
  }
  // The coping follows the rounded corners; inside it the flat roof lies lower.
  const ring=(y,d)=>{
    const out=[along(E,cut,d)];
    for(const [A,B] of [[E,N],[N,W]]){
      const R=turn(y),k=light?2:7,a=along(A,A.w-R,-R),b=along(B,R,-R),a0=Math.atan2(A.n[0],A.n[1]);
      let da=Math.atan2(B.n[0],B.n[1])-a0;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;
      for(let i=0;i<=k;i++){const t=a0+da*i/k;out.push([a[0]+(b[0]-a[0])*i/k+(R+d)*Math.sin(t),a[1]+(b[1]-a[1])*i/k+(R+d)*Math.cos(t)]);}
    }
    out.push(along(W,NORTH,d));return out;
  };
  const d=lean(65.3);
  kit.sweep(ring(65.3,d),[[0,65.3],[.05,65.36],[.05,65.72],[0,65.8],[-d-.35,65.8],[-d-.35,64.6]],[brick,brick,brick,lead,brickDark],{curved:true,caps:false});
  const inner=ring(65.3,-.35);
  kit.poly(inner.map(p=>[p[0],64.6,p[1]]),lead);
  if(!light)kit.sweep(ring(4.25,lean(4.25)),[[-.02,4.18],[.05,4.2],[.05,4.32],[-.06,4.44]],brickDark,{curved:true,caps:false});
}

function south(kit,{S,E,W,cut,foot,light}){
  const k=cut/62.2, WIDE=S.w, sills=Array.from({length:12},(_,i)=>55.6-3.81*i), high=2.46;
  // Every street front is a row of pieces: flat piers, pairs of sash in a moulded frame, and bays.
  const faces=[
    {F:S,from:0,to:WIDE,mirror:true,groups:[[1.3,6.45,2],[13.75,18.9,2]],bays:[[7.3,12.9]],piers:[[0,1.3],[6.45,7.3],[12.9,13.75],[18.9,WIDE]],doors:[[7.5,12.7]]},
    ...[E,W].map((F,i)=>({F,from:i?NORTH:0,to:i?F.w:cut,mirror:!!i,scale:k,
      groups:[[1.95,4.65,1],[20.5,23.45,1],[40,42.8,1],[59,61.3,1]],
      bays:[[6,12.75],[13.2,20],[24.6,31.4],[32,38.9],[43.4,50.3],[51.2,58.2]],
      piers:[[0,1.95],[4.65,6],[20,20.45],[23.35,24.6],[38.9,40],[42.8,43.4],[58.2,59],[61.3,62.2]],
      // The stone piers of the base stand to their own spacing, with two arched doors side by side.
      stand:[[0,1.3],[3.2,4.6],[11.2,12.5],[19.2,20.5],[22.3,23.4],[28.8,30.1],[35.4,36.7],[41.4,42.7],[50.9,52.2],[60.7,62.2]],
      doors:[[23.4,28.8],[30.1,35.4]]})),
  ];
  for(const f of faces){
    const q=f.scale??1, F=f.F, toS=x=>f.mirror?F.w-x*q:x*q;
    const span=([a,b])=>{const x=toS(a),y=toS(b);return x<y?[x,y]:[y,x];};
    const holes=[],later=[];
    const open=(l,r,b,t,draw)=>{holes.push({l,r,b,t});later.push(draw);};
    for(const g of f.groups){
      const [l,r]=span(g), n=g[2], m=n===1?.2:.56, panes=n===1?Math.max(1,Math.round((r-l-.6)/1.9)):2, back=light?0:n===1?-.06:-.42, gap=.42, w=(r-l-2*m-(panes-1)*gap)/panes, inner=[];
      for(const y of sills)for(let i=0;i<panes;i++)inner.push({l:l+m+i*(w+gap),r:l+m+i*(w+gap)+w,b:y,t:y+high+.12});
      if(light){if(F!==W)for(const h of inner)later.push(()=>kit.window(F,h.l,h.r,h.b,h.t,0));}
      else open(l+.16,r-.16,13.4,58.85,()=>{
        // The windows of a pair stand in one tall panel set back between the piers.
        const a=l+.16,b=r-.16;
        kit.wall(F,a,b,13.4,58.85,back,southBrick,inner);
        kit.face(F,[[a,13.4,0],[a,13.4,back],[a,58.85,back],[a,58.85,0]],terra);
        kit.face(F,[[b,13.4,back],[b,13.4,0],[b,58.85,0],[b,58.85,back]],terra);
        kit.face(F,[[a,58.85,0],[a,58.85,back],[b,58.85,back],[b,58.85,0]],terra);
        kit.face(F,[[a,13.5,0],[b,13.5,0],[b,13.5,back],[a,13.5,back]],lead);
        for(const h of inner)kit.window(F,h.l,h.r,h.b,h.t,back,{wallFinish:terraDark,sash:southSash,depth:.16});
        for(const y of sills)kit.sweep([along(F,a,back),along(F,b,back)],[[0,y-.24],[.05,y-.2],[.12,y-.1],[.12,y-.02],[0,y]],terra,{caps:false});
      });
      arches(F,l+.1,r-.1,n===2?3:2,open);
    }
    for(const b of f.bays){
      const [l,r]=span(b);
      holes.push({l,r,b:13.4,t:58.7});
      arches(F,l+.25,r-.25,f.scale?4:3,open);
      later.push(()=>bow(F,l,r,2));
    }
    kit.wall(F,f.from,f.to,13.4,63.5,0,southBrick,holes);
    later.forEach(x=>x());
    if(!light)for(const p of f.piers){
      // The reeds that edge the piers.
      const [l,r]=span(p);if(r-l<.7)continue;
      const a=Math.atan2(F.n[0],F.n[1]);
      for(const s of [l+.16,r-.16,...(r-l>2?[(l+r)/2-.5,(l+r)/2+.5]:[])])if(s>f.from+.3&&s<f.to-.3)
        kit.turned(along(F,s,-.01),[[.1,13.5],[.1,58.9]],terra,{segments:10,from:a-Math.PI/2,to:a+Math.PI/2,cap:false});
    }
    base(F,f,span);
  }


  function arches(F,l,r,n,open){
    const p=(r-l)/n;
    if(!light||F!==W)for(let i=0;i<n;i++){
      const a=l+i*p+.11,b=l+(i+1)*p-.11,R=(b-a)/2,spring=ARCH-R;
      open(a,b,59.5,ARCH,()=>{
        kit.archedWindow(F,a,b,59.5,spring,0,{wallFinish:shade,sash:southSash,ring:terra,ringWidth:.2,ringOut:.15,depth:.24,blinds:-1});
      });
      if(!light&&i)kit.turned(along(F,l+i*p,.02),[[.1,59.5],[.1,spring-.24],[.15,spring-.1],[.15,spring]],terra,{segments:10});
    }
    if(!light)kit.sweep([along(F,l-.1),along(F,r+.1)],[[0,59.1],[.12,59.16],[.2,59.28],[.2,59.42],[0,59.5]],terra);
  }
  function bow(F,l,r,lights){
    const deep=.72,side=.95,plan=[[l,0],[l+side,deep],[r-side,deep],[r,0]],path=plan.map(([s,d])=>along(F,s,d));
    for(let i=0;i<3;i++){
      const G=frame(path[i],path[i+1]), n=i===1&&!light?lights:1, pier=.15,w=(G.w-2*pier-(n-1)*.2)/n,holes=[];
      for(const y of sills)for(let j=0;j<n;j++){const x=pier+j*(w+.2);holes.push({l:x,r:x+w,b:y,t:y+high});}
      kit.wall(G,0,G.w,13.4,58.7,0,southBrick,holes);
      if(!light||F!==W)for(const h of holes)kit.window(G,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash:southSash,depth:.16});
    }
    // A moulded sill and head band goes round the bay at every floor.
    if(!light)for(const y of sills){
      kit.sweep(path,[[0,y-.2],[.07,y-.16],[.1,y-.06],[0,y]],terra,{caps:false});
      kit.sweep(path,[[0,y+high+.06],[.06,y+high+.1],[.06,y+high+.2],[0,y+high+.24]],terra,{caps:false});
    }
    kit.sweep(path,light?[[0,58.3],[.25,58.6],[0,58.7]]:[[0,58.25],[.08,58.3],[.2,58.5],[.24,58.55],[.24,58.66],[0,58.7]],terra,{caps:false});
    kit.poly(path.map(p=>[p[0],58.7,p[1]]),lead);
    if(!light){ // a light iron rail before the arched windows
      const rail=plan.map(([s,d])=>along(F,s,d*.92));
      for(const y of [59.25,59.95])kit.sweep(rail,[[-.04,y],[.04,y],[.04,y+.08],[-.04,y+.08]],iron,{caps:false});
      for(let i=0;i<3;i++){const G=frame(rail[i],rail[i+1]),n=Math.round(G.w/.3);for(let j=0;j<=n;j++)kit.turned(along(G,G.w*j/n),[[.032,58.7],[.032,59.98]],iron,{segments:5,cap:false});}
    }
  }

  function base(F,f,span){
    // Two tall storeys between coursed stone piers, under a moulded entablature.
    const out=INSET, d=out-.12, piers=(f.stand??f.piers).map(span).sort((a,b)=>a[0]-b[0]);
    const wide=piers.map(([l,r])=>{const m=(l+r)/2,h=Math.max(.62,Math.min(f.stand?.72:1.5,(r-l)/2));return [Math.max(f.from,m-h),Math.min(f.to,m+h)];});
    const doors=f.doors.map(span);
    wide.forEach(([l,r],i)=>{
      const inner=l>f.from+.01||F===S, outer=r<f.to-.01||F===S;
      const courses=light?1:14, h=(10.05-.5)/courses;
      kit.box(F,l-(inner?.06:0),r+(outer?.06:0),foot,.5,-.2,d+.1,terraDark,{foot:false});
      for(let j=0;j<courses;j++){
        const y=.5+j*h;
        kit.box(F,l,r,y+(light?0:.008),y+h-(light?0:.008),-.2,d,j%2?pale:tone(pale,.97),{top:false,foot:false});
        if(!light)kit.rect(F,l+.02,r-.02,y+h-.008,y+h+.008,d-.012,tone(pale,.7));
      }
      const cap=along(F,l,d),cap2=along(F,r,d);
      kit.sweep([along(F,l,-.15),cap,cap2,along(F,r,-.15)],light?[[0,10.05],[.16,10.9],[0,11]]:[[0,10.05],[.06,10.1],[.06,10.25],[.02,10.3],[.02,10.55],[.12,10.72],[.16,10.78],[.16,10.94],[0,11]],pale,{caps:false});
      kit.rect(F,l,r,10.99,11.4,d-.01,pale);
      const next=wide[i+1];if(!next)return;
      const a=r,b=next[0],gate=doors.find(([x,y])=>x<b&&y>a);
      // Long gaps hold two bays side by side with a slender pier between them.
      const gaps=b-a>7?[[a,(a+b)/2-.28],[(a+b)/2+.28,b]]:[[a,b]];
      if(gaps.length>1){const m=(a+b)/2;kit.box(F,m-.28,m+.28,foot,11.4,-.2,d-.06,terraDark,{top:false,foot:false});}
      for(const [l2,r2] of gaps){
        const gated=gate&&(gate[0]+gate[1])/2>l2&&(gate[0]+gate[1])/2<r2;
        const z=d-.34;
        if(gated){
          const c=(l2+r2)/2,R=Math.min(2.4,(r2-l2)/2-.16),spring=7.45-R;
          const hole={l:c-R,r:c+R,b:.1,t:7.45},up={l:l2+.25,r:r2-.25,b:8.95,t:11.1};
          kit.wall(F,l2,r2,foot,11.4,z,pale,[hole,up]);
          kit.archedWindow(F,c-R,c+R,.1,spring,z,{wallFinish:terraDark,sash:door,ring:terra,ringWidth:.15,ringOut:.14,depth:1.5,lights:4,blinds:0});
          kit.window(F,up.l,up.r,up.b,up.t,z,{wallFinish:terraDark,sash:southSash,lights:3,hung:false,depth:.25,blinds:0});
          if(!light){kit.box(F,c-R-.3,c+R+.3,8.25,8.5,z,z+.16,pale);kit.box(F,c-R,c+R,0,.08,z-1.5,z+.5,granite,{foot:false});}
        }else{
          const shop={l:l2+.18,r:r2-.18,b:.6,t:4.35},mid={l:l2+.3,r:r2-.3,b:5.15,t:8.05},up={l:l2+.25,r:r2-.25,b:8.95,t:11.1};
          const n=r2-l2>3?3:r2-l2>1.9?2:1;
          kit.wall(F,l2,r2,foot,11.4,z,pale,[shop,mid,up]);
          kit.window(F,shop.l,shop.r,shop.b,shop.t,z,{wallFinish:terraDark,sash:iron,sill:granite,lights:n,hung:false,transom:3.5,depth:.3,blinds:0});
          kit.window(F,mid.l,mid.r,mid.b,mid.t,z,{wallFinish:terraDark,sash:southSash,sill:terra,lights:1,split:n>1?[.17,.66,.17]:null,hung:n<2,depth:.3,blinds:.12});
          kit.window(F,up.l,up.r,up.b,up.t,z,{wallFinish:terraDark,sash:southSash,sill:terra,lights:n,hung:false,depth:.25,blinds:0});
          // The awnings let down in the 1895 photograph.
          if(F===S?F.w/2<l2:[4.6,12.5,36.7,42.7,46.9].some(x=>Math.abs(l2-span([x,x])[0])<.9||Math.abs(r2-span([x,x])[0])<.9))kit.awning(F,l2+.1,r2-.1,4.75,1.6,2,canvas,z);
        }
      }
    });
  }
  // The entablature over the base, the string course, the attic and the great bracketed cornice
  // all run round three sides.
  const path=[along(W,NORTH),along(S,0),along(S,S.w),along(E,cut)], d=INSET-.12;
  kit.sweep(path,light?[[0,11.4],[d,11.4],[d,12.6],[d+.5,13.15],[0,13.5]]:
    [[-.34,11.4],[d+.03,11.4],[d+.03,11.75],[d+.1,11.78],[d+.1,12.05],[d,12.1],[d,12.55],[d+.12,12.62],[d+.16,12.72],[d+.42,12.84],[d+.5,12.92],[d+.5,13.1],[d+.42,13.18],[0,13.5]],pale,{caps:false});
  kit.sweep(path,light?[[0,63.3],[.24,63.5],[0,63.6]]:[[0,63.15],[.08,63.2],[.2,63.34],[.24,63.4],[.24,63.52],[0,63.6]],terra,{caps:false});
  const attic=[[S,0,S.w],[E,0,cut],[W,NORTH,W.w]];
  for(const [F,a,b] of attic){
    const n=F===S?9:Math.round((b-a)/2.2),p=(b-a)/n,holes=[];
    for(let i=0;i<n;i++)holes.push({l:a+i*p+(i?.42:.72),r:a+(i+1)*p-(i<n-1?.42:.72),b:63.9,t:65.45});
    kit.wall(F,a,b,63.5,66,0,under,holes);
    if(!light||F!==W)for(const h of holes){
      kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash:southSash,depth:.2,hung:false,blinds:0});
      if(!light)kit.sweep([along(F,h.l-.12),along(F,h.r+.12)],[[0,65.55],[.07,65.58],[.07,65.7],[0,65.74]],terra);
    }
    for(let i=0;i<=n;i+=light?2:1){
      // Long scrolled brackets carry the cornice.
      const at=Math.min(b-.15,Math.max(a+.15,a+i*p));
      // The corners carry two together.
      for(const x of light?[at]:i===0?[at,at+.42]:i===n?[at-.42,at]:[at])kit.bracket(F,x-.1,x+.1,light?[[0,63.6],[.4,64.2],[1.25,65.9],[0,66]]:[[0,63.6],[.18,63.64],[.3,63.8],[.28,64.05],[.22,64.35],[.28,64.75],[.5,65.15],[.85,65.42],[1.2,65.52],[1.36,65.66],[1.36,65.9],[0,65.95]],under);
    }
  }
  kit.sweep(path,light?[[0,66],[1.5,66],[1.85,66.8],[1.85,67],[-.4,67],[-.4,65.2]]:
    [[0,65.95],[1.42,65.95],[1.46,66.02],[1.46,66.2],[1.52,66.24],[1.58,66.4],[1.72,66.58],[1.85,66.66],[1.85,66.9],[1.78,67],[-.4,67],[-.4,65.2]],
    light?[crown,crown,crown,lead,southBrick]:[...Array(9).fill(crown),lead,southBrick],{caps:false});
  if(!light)for(const [F,a,b] of attic)kit.dentils(F,a,b,66.2,66.36,1.44,1.56,.13,.27,crown);
  const q=[along(W,NORTH,-.4),along(S,.4,-.4),along(S,S.w-.4,-.4),along(E,cut,-.4)];
  kit.poly(q.map(p=>[p[0],MONADNOCK_ROOF,p[1]]),lead);
  // The side wall that stands above the older, lower roof.
  const G=frame(along(E,cut,0),along(W,NORTH,0));
  kit.wall(G,0,G.w,63.5,67,0,southBrick);
  // The cornice stops here in a flat end on each street.
  const end=[[0,65.95],[1.42,65.95],[1.85,66.66],[1.85,67],[0,67]];
  for(const [F,s,flip] of [[E,cut,false],[W,NORTH,true]])kit.fill(end.map(([o,y])=>{const p=along(F,s,o);return [p[0],y,p[1]];}),end,terra,flip);
  const back=[along(E,cut,-.4),along(W,NORTH,-.4)],B=frame(back[1],back[0]);
  kit.rect(B,0,B.w,MONADNOCK_ROOF,67,0,southBrick);
}
