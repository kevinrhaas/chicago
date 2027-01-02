// SPDX-License-Identifier: GPL-3.0-or-later
// Three buildings that stand beside the landmarks in the photographs they were matched to: the
// Central Music Hall and the Shields block in the Reynolds view of the Masonic Temple (1892-93), and
// the Leader store in the 1888 view of the Palmer House. Heights and window spacing are read from
// those photographs with the cameras in data/traces/fairgrounds/1893/landmark-views/; each shows one
// front, and the sides that it does not show repeat it or are plain brick.
import { createFacadeKit, finish, frame, along } from './facade-kit-1893.js';
import { letters } from './palmer-house-1893.js';

const limestone=finish('#cdc6b7','dressed'), moulding=finish('#d6d0c2'), reveal=finish('#8c8477','dressed');
const metal=finish('#4b473f','metal'), dark=finish('#3c3831'), slate=finish('#6d6a64','slate'), gravel=finish('#77716a');
const brick=finish('#9a8b75','brick'), sash=finish('#39322a'), canvas=finish('#e6e0d1'), glassDark=finish('#16191b');
const PI=Math.PI;
const centres=(a,pitch,n)=>Array.from({length:n},(_,i)=>a+pitch*i);

/** Rows of openings in a flat wall: `rows` are {b,t,w,head}, with a round, segmental or square head. */
function grid(kit,F,a,b,y0,y1,cols,rows,wall,{glass=.2}={}){
  const {light}=kit,holes=[];
  for(const r of rows)for(const x of cols)holes.push({l:x-r.w/2,r:x+r.w/2,b:r.b,t:r.t});
  kit.wall(F,a,b,y0,y1,0,wall,holes);
  for(const r of rows)for(const x of cols){
    const l=x-r.w/2,z=x+r.w/2;
    if(r.head==='round')kit.archedWindow(F,l,z,r.b,r.t-r.w/2,0,{wallFinish:reveal,sash,ring:moulding,ringWidth:.22,ringOut:.1,depth:.4,blinds:glass});
    else kit.window(F,l,z,r.b,r.t,0,{wallFinish:reveal,sash,sill:moulding,lights:r.lights??1,mullion:.2,depth:.38,blinds:glass});
    if(light)continue;
    if(r.head==='hood'){ // a curved stone lintel
      const k=6,h=i=>r.t+.34+.18*Math.sin(PI*i/k),s=i=>l-.16+(r.w+.32)*i/k;
      for(let i=0;i<k;i++){kit.face(F,[[s(i),r.t-.02,.12],[s(i+1),r.t-.02,.12],[s(i+1),h(i+1),.12],[s(i),h(i),.12]],moulding);
        kit.face(F,[[s(i),h(i),.12],[s(i+1),h(i+1),.12],[s(i+1),h(i+1),0],[s(i),h(i),0]],moulding);}
      kit.face(F,[[l-.16,r.t-.02,0],[z+.16,r.t-.02,0],[z+.16,r.t-.02,.12],[l-.16,r.t-.02,.12]],reveal);
    }
    if(r.shade)kit.awning(F,l,z,r.t-.05,.75,.3,canvas,0);
  }
}
/** A string course or cornice from s=a to s=b. */
const band=(kit,F,a,b,y,h,out,m)=>kit.sweep([along(F,a),along(F,b)],kit.light?[[0,y],[out,y+h*.7],[0,y+h]]:
  [[0,y],[out*.35,y+h*.06],[out*.35,y+h*.3],[out*.55,y+h*.36],[out*.6,y+h*.55],[out*.92,y+h*.66],[out,y+h*.8],[out,y+h*.94],[0,y+h]],m);
/** Iron shopfronts between slim piers, with a pale awning over some. */
function shopfronts(kit,F,a,b,n,top,{awnings=()=>false,pier=metal,stallriser=.5}={}){
  const p=(b-a)/n,holes=[];
  for(let i=0;i<n;i++)holes.push({l:a+i*p+.2,r:a+(i+1)*p-.2,b:stallriser,t:top});
  return {holes,draw(){holes.forEach((h,i)=>{
    kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:dark,sash:dark,lights:2,hung:false,transom:top-.9,mullion:.1,depth:i%3===1?.55:.28,blinds:0});
    if(awnings(i))kit.awning(F,h.l-.1,h.r+.1,top+.1,1.6,2.2,canvas,.05);
  });if(!kit.light)for(let i=0;i<=n;i++){const s=Math.min(b-.16,Math.max(a+.16,a+i*p));kit.turned(along(F,s,.1),[[.2,0],[.2,.3],[.12,.4],[.11,top-.3],[.2,top-.05],[.22,top+.2]],pier,{segments:8,cap:false});}}};
}

// ---- the Central Music Hall ------------------------------------------------------------------

/** The roof over the offices on State Street. */
export const MUSIC_HALL_TOP=31.6;
// The photograph puts the Randolph Street wall this far inside the plot's north line.
const INSET=3.4;

export function drawCentralMusicHall(record,foot,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift}),P=record.pts.map(([e,n])=>[e,-n]);
  const S=frame(P[0],P[1]),E0=frame(P[1],P[2]),N0=frame(P[2],P[3]),W0=frame(P[3],P[0]);
  const N=frame(along(N0,0,-INSET),along(N0,N0.w,-INSET)),W=frame(along(W0,INSET),along(W0,W0.w)),E=frame(along(E0,0),along(E0,E0.w-INSET));
  // Four windows, a broad pier, and the rest of the front on the same spacing.
  const end=centres(3.35,2.57,4),west=[...end,W.w/2-1.3,W.w/2+1.3,...end.map(x=>W.w-x).reverse()],wp=[1,13.25,W.w-13.25,W.w-1];
  const k=Math.round((N.w-6.7)/2.57),north=centres(3.35,(N.w-6.7)/k,k+1),np=[1,N.w*.27,N.w*.5,N.w*.73,N.w-1];
  const rows=[{b:14.1,t:16.9,w:1.36},{b:18.3,t:20.7,w:1.36,head:'hood'},{b:22.6,t:25,w:1.36,shade:true},{b:26.1,t:28.5,w:1.36,head:'round'}];
  for(const [F,cols,piers] of [[W,west,wp],[N,north,np]]){
    grid(kit,F,0,F.w,12.9,29.6,cols,rows,limestone);
    // Dark iron shop storeys, with a low row of windows under the heavy course.
    const n=Math.round(F.w/3.7),shop=shopfronts(kit,F,.5,F.w-.5,n,4.4,{awnings:i=>i%4!==2});
    const upper=Array.from({length:n},(_,i)=>({l:.5+(i+.5)*(F.w-1)/n-1.3,r:.5+(i+.5)*(F.w-1)/n+1.3}));
    const low=upper.flatMap(h=>[{...h,b:5.9,t:8.7},{...h,b:9.75,t:12}]);
    kit.wall(F,0,F.w,foot,12.9,0,metal,[...shop.holes,...low]);shop.draw();
    for(const h of low)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:dark,sash:dark,lights:2,mullion:.24,depth:.3,blinds:h.b>9?.5:.1});
    band(kit,F,0,F.w,4.85,.55,.3,metal);band(kit,F,0,F.w,9.05,.45,.25,metal);
    band(kit,F,0,F.w,12.2,1.2,.45,dark);band(kit,F,0,F.w,21.3,.55,.3,dark);
    if(!light){
      // Courses join the lintels and the springing of the arches.
      for(const [y,h,m] of [[13.75,.2,moulding],[17.5,.22,moulding],[22.2,.2,moulding],[25.5,.24,moulding],[28.95,.25,moulding]])band(kit,F,0,F.w,y,h,.12,m);
      const edges=[0,...cols.flatMap(x=>[x-.95,x+.95]),F.w];
      for(let i=0;i<edges.length;i+=2)if(edges[i+1]-edges[i]>.3)for(const y of [19.9,27.5])band(kit,F,edges[i],edges[i+1],y,.3,.14,moulding);
      for(const s of piers)kit.box(F,s-.36,s+.36,13.4,29.5,0,.2,limestone,{foot:false});
    }
    // The dark cornice on paired blocks, and a low parapet.
    kit.wall(F,0,F.w,29.6,31.6,0,dark);
    band(kit,F,0,F.w,29.95,1.15,.85,dark);
    if(!light)for(let s=.4;s<F.w-.2;s+=.86)kit.bracket(F,s-.13,s+.13,[[.02,29.75],[.3,29.85],[.42,30.1],[.66,30.4],[.66,30.52],[0,30.52]],moulding);
  }
  kit.wall(S,0,S.w,foot,MUSIC_HALL_TOP,0,brick);kit.wall(E,0,E.w,foot,MUSIC_HALL_TOP,0,brick);
  const roof=[along(W,0),along(W,W.w),along(E,0),along(E,E.w)];
  kit.poly([...roof].map(p=>[p[0],MUSIC_HALL_TOP,p[1]]),gravel);
  // A slate slope climbs to the clock tower behind the State Street front.
  const at=(s,x,y)=>{const p=along(W,s,-x);return [p[0],y,p[1]];};
  const ring=(s0,s1,x0,x1,y)=>[at(s0,x0,y),at(s1,x0,y),at(s1,x1,y),at(s0,x1,y)];
  const skirt=(A,B,m)=>{for(let i=0;i<4;i++){const j=(i+1)%4;kit.poly([A[i],A[j],B[j],B[i]],m);}};
  const T=[1.13,4.1,6,10];
  skirt(ring(.3,15.5,.35,17,31.62),ring(T[0]-1.1,T[1]+1.6,T[2]-1.1,T[3]+1.5,36.6),slate);
  const low=ring(T[0]-1.1,T[1]+1.6,T[2]-1.1,T[3]+1.5,36.6);kit.poly(low,slate);
  const plan=[along(W,T[0],-T[2]),along(W,T[1],-T[2]),along(W,T[1],-T[3]),along(W,T[0],-T[3])];
  const body=finish('#62584c','dressed');
  plan.forEach((p,i)=>{
    const F=frame(p,plan[(i+1)%4]),m=F.w/2;
    kit.wall(F,0,F.w,36.6,41.2,0,body);
    const disc=(q,d,n=light?10:28)=>Array.from({length:n},(_,j)=>[m+q*Math.cos(2*PI*j/n),39.45+q*Math.sin(2*PI*j/n),d]);
    kit.face(F,disc(1.16,.05),moulding);kit.face(F,disc(1.06,.07),glassDark);
    if(light)return;
    for(let j=0;j<12;j++){const t=PI*j/6,u=[Math.sin(t),Math.cos(t)],v=[u[1],-u[0]],q=(r,w)=>[m+u[0]*r+v[0]*w,39.45+u[1]*r+v[1]*w,.085];kit.face(F,[q(.7,-.07),q(.7,.07),q(1.03,.1),q(1.03,-.1)],moulding);}
    for(const [t,l] of [[PI*.3,.55],[PI*1.28,.85]]){const u=[Math.sin(t),Math.cos(t)],v=[u[1],-u[0]],q=(r,w)=>[m+u[0]*r+v[0]*w,39.45+u[1]*r+v[1]*w,.09];kit.face(F,[q(-.14,-.075),q(-.14,.075),q(l,.045),q(l,-.045)],moulding);}
    for(const s of [.17,F.w-.17])kit.box(F,s-.16,s+.16,37.8,40.9,0,.14,body,{foot:false});
  });
  for(const [y,h,o] of light?[[40.6,.6,.35]]:[[36.6,.5,.4],[37.4,.35,.3],[40.45,.75,.45]])kit.sweep(plan,[[0,y],[o*.5,y+h*.2],[o,y+h*.7],[o,y+h*.92],[0,y+h]],body,{closed:true});
  const e=.75,eaves=ring(T[0]-e,T[1]+e,T[2]-e,T[3]+e,41.2),tip=at((T[0]+T[1])/2,(T[2]+T[3])/2,46.4);
  for(let i=0;i<4;i++)kit.poly([eaves[i],eaves[(i+1)%4],tip],slate);
  kit.poly([...eaves].reverse(),dark);
  kit.turned([tip[0],tip[2]],[[.5,45.35],[.48,45.5],[.26,46.1],[.2,46.5],[.26,46.7],[.03,47.2]],dark,{segments:light?5:10});
  for(const [s,x] of [[.9,3],[12.6,4]]){const q=[along(W,s-.5,-x+.5),along(W,s+.5,-x+.5),along(W,s+.5,-x-.5),along(W,s-.5,-x-.5)];
    kit.sweep(q,[[0,31.6],[0,35.7],[.2,35.85],[.2,36.2],[-.1,36.3]],body,{closed:true});kit.poly(q.map(p=>[p[0],36.25,p[1]]),dark);}
  // The strip between the wall and the edge of the plot is sidewalk.
  kit.poly([along(W0,0),along(W0,INSET),along(E0,E0.w-INSET),along(E0,E0.w)].map(p=>[p[0],.03,p[1]]),finish('#9b958a','stone'));
  return kit;
}

// ---- the block north of the Masonic Temple ----------------------------------------------------

export const SHIELDS_TOP=26.8;
// The tall row stops here, well short of the temple.
const ROW=29.2, FENCE=2.6;

export function drawShields(record,foot,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift}),P=record.pts.map(([e,n])=>[e,-n]);
  const S=frame(P[0],P[1]),E=frame(P[1],P[2]),N=frame(P[2],P[3]),W=frame(P[3],P[0]);
  const wall=finish('#a6997f','brick'),paint=finish('#dcd6c8','brick');
  const rows=[{b:7.6,t:11},{b:12.7,t:16.1},{b:17.9,t:21},{b:22.6,t:25.3}].map(r=>({...r,w:1.2,head:'round'}));
  const n=14,cols=centres(ROW/n/2,ROW/n,n),across=centres(1.1,(N.w-2.2)/9,10);
  for(const [F,a,cs] of [[W,ROW,cols],[N,N.w,across]]){
    grid(kit,F,0,a,6.9,SHIELDS_TOP,cs,rows,wall,{glass:0});
    const shop=shopfronts(kit,F,.3,a-.3,Math.round(a/3.6),5,{awnings:i=>F===W&&[4,6].includes(i)});
    kit.wall(F,0,a,foot,6.9,0,dark,shop.holes);shop.draw();
    band(kit,F,0,a,6.1,.9,.55,dark);band(kit,F,0,a,25.75,1.15,.85,dark);
    if(!light){for(const r of rows.slice(1))band(kit,F,0,a,r.b-.55,.22,.1,moulding);
      for(let s=.5;s<a;s+=1.05)kit.bracket(F,s-.1,s+.1,[[0,25.2],[.2,25.3],[.3,25.6],[.6,25.95],[0,25.95]],dark);}
  }
  const back=E.w-ROW,inner=[along(W,ROW),along(E,back)];
  const G=frame(...inner),B=frame(along(E,back),along(E,E.w));
  kit.wall(G,0,G.w,foot,SHIELDS_TOP,0,paint);kit.wall(B,0,B.w,foot,SHIELDS_TOP,0,brick);
  kit.poly([P[3],inner[0],inner[1],P[2]].map(p=>[p[0],SHIELDS_TOP,p[1]]),gravel);
  // The painted end wall. The photograph shows a ring of letters over lines of trade lettering;
  // COMPANY, CONFECTION- and SUPPL- can be read, and the name is the one in the 1892 directory.
  const ink='#57524a',m=G.w/2;
  if(!light){
    const ring=(q0,q1,y,k)=>{for(let i=0;i<k;i++){const a=2*PI*i/k,b=2*PI*(i+1)/k,p=(t,q)=>[m+q*Math.cos(t),y+q*Math.sin(t),.03];kit.face(G,[p(a,q0),p(a,q1),p(b,q1),p(b,q0)],finish(ink));}};
    ring(2.15,2.3,21.6,32);
    letters(kit,G,'M. SHIELDS',m,24.6,.03,9,1.25,ink);letters(kit,G,'& COMPANY',m,17.6,.03,9,1.2,ink);
  }else kit.face(G,[[m-4.5,24.6,.03],[m+4.5,24.6,.03],[m+4.5,25.7,.03],[m-4.5,25.7,.03]],finish('#a49d8f'));
  for(const [t,y,h,w] of light?[]:[['CONFECTIONERY',14.9,1.25,15],['THE',12.6,1.2,4],['SUPPLIES',9.2,1.3,11]])letters(kit,G,t,m,y,.03,w,h,ink);
  // Flues on the ridge.
  for(const [s,h,w] of [[20,4,1],[25.5,5,.55]]){const q=[[s-w,-3],[s+w,-3],[s+w,-4.4],[s-w,-4.4]].map(([a,d])=>along(W,a,d));kit.sweep(q,[[0,SHIELDS_TOP],[0,SHIELDS_TOP+h-.5],[.15,SHIELDS_TOP+h-.35],[.15,SHIELDS_TOP+h]],brick,{closed:true});kit.poly(q.map(p=>[p[0],SHIELDS_TOP+h,p[1]]),dark);}
  // The photograph shows open ground from the painted wall to the temple. A board fence closes the plot.
  kit.poly([inner[0],P[0],P[1],inner[1]].map(p=>[p[0],.03,p[1]]),finish('#9b958a','stone'));
  const board=finish('#8d7f6a');
  for(const [F,a,b] of [[W,ROW,W.w],[S,0,S.w],[E,0,back]]){
    for(const [d,f] of [[0,false],[-.08,true]])kit.face(F,f?[[b,foot,d],[a,foot,d],[a,FENCE,d],[b,FENCE,d]]:[[a,foot,d],[b,foot,d],[b,FENCE,d],[a,FENCE,d]],board);
    kit.box(F,a,b,FENCE,FENCE+.08,-.12,.05,dark);
    if(!light)for(let s=a+.2;s<b;s+=2.2)kit.box(F,s-.06,s+.06,foot,FENCE,0,.07,dark);
  }
  return kit;
}

// ---- the Leader ------------------------------------------------------------------------------

export const LEADER_TOP=18.6;

export function drawLeader(record,foot,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift}),P=record.pts.map(([e,n])=>[e,-n]);
  const S=frame(P[0],P[1]),E=frame(P[1],P[2]),N=frame(P[2],P[3]),W=frame(P[3],P[0]);
  const wall=finish('#c9c1b1','dressed'),carved=finish('#6a6357');
  for(const F of [W,S]){
    const pairs=Math.round(F.w/2.75),p=F.w/pairs,cols=Array.from({length:pairs},(_,i)=>[(i+.5)*p-.62,(i+.5)*p+.62]).flat();
    grid(kit,F,0,F.w,5.6,17,cols,[{b:6.2,t:9.1,w:.98},{b:10.2,t:13,w:.98},{b:14.3,t:16.9,w:.98,head:'round'}],wall,{glass:0});
    const shop=shopfronts(kit,F,.3,F.w-.3,Math.round(F.w/3.4),4.2,{awnings:()=>true});
    kit.wall(F,0,F.w,foot,5.6,0,dark,shop.holes);shop.draw();
    band(kit,F,0,F.w,5,.55,.3,carved);
    // Two dark carved bands and a deep cornice run the length of the front.
    for(const y of [9.45,13.3]){kit.box(F,0,F.w,y,y+.6,0,.14,carved);if(!light)for(let s=.9;s<F.w-.2;s+=1.8)kit.turned(along(F,s,.13),[[.02,y+.1],[.2,y+.22],[.2,y+.38],[.02,y+.5]],wall,{segments:6});}
    kit.wall(F,0,F.w,17,18.6,0,carved);band(kit,F,0,F.w,17,1.6,.8,carved);
    if(!light){
      for(let i=0;i<=pairs;i++){const s=Math.min(F.w-.16,Math.max(.16,i*p));
        for(const [b,t] of [[5.65,9.4],[10.1,13.25],[14,16.9]])kit.turned(along(F,s,.02),[[.2,b],[.2,b+.15],[.14,b+.25],[.13,t-.35],[.22,t-.1],[.22,t]],moulding,{segments:8,cap:false});}
      for(let s=.5;s<F.w;s+=1)kit.bracket(F,s-.12,s+.12,[[0,17.05],[.25,17.1],[.4,17.5],[.62,17.9],[0,17.95]],moulding);
    }
    // Gablets stand on the cornice.
    for(const t of [.25,.5,.75]){const m=t*F.w,q=[[m-1.1,18.6],[m+1.1,18.6],[m,20.4]];
      kit.face(F,q.map(([s,y])=>[s,y,.2]),carved);kit.face(F,[...q].reverse().map(([s,y])=>[s,y,-.25]),carved);
      kit.face(F,[[m+1.1,18.6,.2],[m+1.1,18.6,-.25],[m,20.4,-.25],[m,20.4,.2]],carved);kit.face(F,[[m-1.1,18.6,-.25],[m-1.1,18.6,.2],[m,20.4,.2],[m,20.4,-.25]],carved);
      if(!light)kit.turned(along(F,m,-.02),[[.12,20.2],[.16,20.5],[.05,20.7],[.02,21.2]],carved,{segments:7});}
  }
  kit.wall(E,0,E.w,foot,LEADER_TOP,0,brick);kit.wall(N,0,N.w,foot,LEADER_TOP,0,brick);
  kit.poly(P.map(p=>[p[0],LEADER_TOP,p[1]]),gravel);
  // The open-work sign on the roof, held between posts.
  const G=frame(along(W,5,-3),along(W,26.5,-3));
  for(const s of [0,G.w/2,G.w])kit.turned(along(G,s),[[.07,LEADER_TOP],[.05,25]],dark,{segments:5});
  for(const y of [19.9,22.2])kit.box(G,0,G.w,y,y+.08,-.04,.04,dark);
  if(!light){letters(kit,G,'THE LEADER',G.w/2,22.5,.06,16,1.6,'#3a352d');letters(kit,G,'DRY GOODS',G.w/2,20.15,.06,18,1.85,'#3a352d');}
  return kit;
}
