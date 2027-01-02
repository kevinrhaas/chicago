// SPDX-License-Identifier: GPL-3.0-or-later
// The Masonic Temple, State and Randolph (Burnham & Root, 1890-92). Spacing and heights are
// measured from the Reynolds photograph of 1892-93 and the published first-floor plan; the great
// entrance follows the Inland Architect's plate. The cameras and the measurements are in
// data/traces/fairgrounds/1893/landmark-views/masonic_temple.json.
import { createFacadeKit, finish, tone, frame, along } from './facade-kit-1893.js';

/** Crown of the glass over the court, which is what a line down the middle meets. */
export const MASONIC_ROOF=92;
const APEX=92.05, RIDGE=90.7, EAVE=80, RUN=7.6;

const granite=finish('#cbc5b7','dressed'), dressed=finish('#d2ccbe'), dressedDark=finish('#8f8778','dressed');
const brick=finish('#c4bdae','brick'), brickDark=finish('#978e7e','brick'), terra=finish('#c2bbac','dressed'), terraDark=finish('#877e6f','dressed');
const slate=finish('#9a9891','slate'), hoodSlate=finish('#55534f','slate'), copper=finish('#5f6059','metal'), sash=finish('#3a3027'), bronze=finish('#4a3c2c','metal');
const rear=finish('#a2967e','brick'), crest=finish('#6a6257'), header=finish('#4f473c'), pale=finish('#d3ccbc'), glazed=finish('#3b3934'), iron=finish('#3f4344','metal');

// The plans' piers and openings in metres from the left-hand corner as seen from the street.
const STATE=51.815/1836, RAND=34.52/1219;
const westColumns=[[165,274,'w'],[322,440,'o'],[488,595,'w'],[685,783,'w'],[825,921,'w'],[965,1080,'o'],[1126,1223,'w'],[1263,1362,'w'],[1449,1558,'w'],[1603,1724,'o'],[1773,1882,'w']].map(([a,b,k])=>[(a-104)*STATE,(b-104)*STATE,k]);
const southColumns=[[1217,1091,'o'],[1041,929,'w'],[879,772,'w'],[726,608,'o'],[561,452,'w'],[399,293,'w'],[241,123,'o']].map(([a,b,k])=>[(1276-a)*RAND,(1276-b)*RAND,k]);
const ROWS=Array.from({length:10},(_,k)=>20.42+4.19*k), HIGH=2.64;
const DOOR=25.96, WIDE=4.2, SPRING=5.35;

export function drawMasonicTemple(record,foot,{light=false,lift=0}={}){
  const kit=createFacadeKit({light,lift});
  const P=record.pts.map(([e,n])=>[e,-n]);
  const S=frame(P[0],P[1]),E=frame(P[1],P[2]),N=frame(P[2],P[3]),W=frame(P[3],P[0]);
  const ctx={kit,S,E,N,W,foot,light};
  front(ctx,S,southColumns,false);
  front(ctx,W,westColumns,true);
  courses(ctx);
  entrance(ctx);
  rears(ctx);
  roof(ctx);
  kit.core([along(S,4.4,-4.4),along(S,S.w-1.6,-4.4),along(N,1.6,-1.6),along(N,N.w-4.4,-1.6)],foot,EAVE-1,brickDark);
  return kit;
}

function front({kit,foot,light},F,columns,main){
  const holes=[],low=[],put=[];
  const nearDoor=(a,b)=>main&&b>DOOR-7&&a<DOOR+7;
  columns.forEach(([l,r,kind],i)=>{
    const c=(l+r)/2, oriel=kind==='o', overDoor=nearDoor(l,r);
    // Street floor: wide shop windows between granite piers, and a round arch over each.
    const beside=main?(i===3?[15.45,18.45]:i===7?[33.47,36.47]:null):null;
    if(!overDoor||beside){
      // The arches stand upright between broad piers, narrower than the windows under them.
      const [a,b]=beside??[l-.1,r+.05],c=(a+b)/2,R=Math.min(1.5,(b-a)/2-.16),spring=9.05-R;
      low.push({l:a,r:b,b:.75,t:5.05},{l:c-R,r:c+R,b:6.2,t:9.05});
      const corner=main?i===columns.length-1:i===0;
      put.push(()=>{
        kit.window(F,a,b,.75,5.05,0,{wallFinish:dressedDark,sash:bronze,sill:dressed,lights:1,split:[.24,.52,.24],hung:false,transom:3.85,bar:.07,mullion:.14,depth:.42,blinds:0});
        kit.archedWindow(F,c-R,c+R,6.2,spring,0,{wallFinish:dressedDark,sash,ring:dressed,ringWidth:.42,ringOut:.1,depth:.6,lights:3,blinds:0});
        if(!light&&(main?[3,7]:[4,6]).includes(i)&&!corner)kit.awning(F,a+.05,b-.05,5.0,1.5,1.7,finish('#d6cfbc'),0);
      });
    }
    // The third and fourth floors, then the tall bays of brick that end in arches at the sixteenth.
    const first=overDoor&&oriel?14.5:10.75;
    if(oriel){
      holes.push({l,r,b:first,t:66.9});
      put.push(()=>bay(F,l,r,first,overDoor));
    }else for(const [b,t] of overDoor?[[16,18.6]]:[[11.9,14.3],[16,18.6]]){
      const a=l+.18,z=r-.18;
      holes.push({l:a,r:z,b,t});
      put.push(()=>{
        kit.window(F,a,z,b,t,0,{wallFinish:b<15?dressedDark:terraDark,sash,sill:terra,lights:2,mullion:.24,depth:.34});
        // Small awnings let down along the fourth floor of State Street in the photograph.
        if(!light&&main&&b>15&&i<8)kit.awning(F,a,z,t-.05,1.05,.75,finish('#cfc8b6'),0);
      });
    }
    const R=(r-l)/2, spring=70.05-R, from=oriel?66.9:20.25;
    holes.push({l,r,b:from,t:70.05});
    put.push(()=>{
      const back=light?0:-.34;
      if(!light)kit.archedWindow(F,l,r,from,spring,0,{wallFinish:brickDark,ring:terra,ringWidth:.5,ringOut:.1,depth:.34,open:true});
      const inner=[], a=l+.14, z=r-.14, Q=(z-a)/2;
      if(!oriel)for(const y of [...ROWS,62])inner.push({l:a+.04,r:z-.04,b:y,t:y+HIGH});
      const arched={l:a,r:z,b:66.2,t:70.05-.16};
      if(oriel)arched.b=66.95;
      // In the light setting only the arch's own shape closes the head.
      if(light){
        for(const h of inner)kit.window(F,h.l,h.r,h.b,h.t,0);
        const pts=kit.arch((l+r)/2,spring,R,R,6);
        kit.face(F,[...pts].reverse().map(([x,y])=>[x,y,.045]),finish('#3a4146'));
        return;
      }
      kit.wall(F,l,r,from,70.06,back,brick,[...inner,arched]);
      for(const h of inner)kit.window(F,h.l,h.r,h.b,h.t,back,{wallFinish:terraDark,sash,sill:terra,lights:2,mullion:.26,depth:.2,sillOut:.08});
      kit.archedWindow(F,a,z,arched.b,arched.t-Q,back,{wallFinish:brickDark,sash,lights:2,depth:.5,blinds:0});
      if(!oriel){
        // Moulded rounds up the jambs, and small arcaded panels under the two top floors.
        const t=Math.atan2(F.n[0],F.n[1]);
        for(const s of [l+.09,r-.09])kit.turned(along(F,s,-.1),[[.09,20.3],[.09,spring]],terra,{segments:10,from:t-Math.PI/2,to:t+Math.PI/2,cap:false});
        for(const y of [61.02,64.92])arcade(F,a,z,y,back);
      }
    });
  });
  // Above the arches a belt of paired windows with stone crosses between patterned brick piers.
  const pairs=[];
  for(const [l,r] of columns){
    const c=(l+r)/2,h=Math.min((r-l)/2+.1,1.68);
    for(const q of [-1,1])for(const [b,t] of [[72.0,73.95],[74.13,75.02]])pairs.push({l:c+(q<0?-h:.17),r:c+(q<0?-.17:h),b,t});
  }
  // The eighteenth floor: a window over each of those pairs, and plain panels between, under the eaves.
  const attic=columns.filter(([l,r])=>!main||((l+r)/2>RUN*2&&(l+r)/2<F.w-RUN*2)).map(([l,r])=>({l:(l+r)/2-.8,r:(l+r)/2+.8,b:76.5,t:79.4}));
  // Under each gable a rank of six tall openings fills that storey.
  if(main)for(const m of [RUN,F.w-RUN])for(let j=-3;j<3;j++)attic.push({l:m+j*2.14+.2,r:m+j*2.14+1.94,b:76.45,t:79.45});
  attic.sort((a,b)=>a.l-b.l);
  const door=main?[{l:DOOR-7.05,r:DOOR+7.05,b:foot,t:13.5,through:true}]:[];
  const levels=[0,...(light?[]:[.02])];
  kit.wall(F,0,F.w,foot,10.75,0,granite,[...low,...door.map(h=>({...h,t:10.75}))],levels);
  // Smooth stone to the course over the fourth floor, on the flat wall and the bays alike.
  kit.wall(F,0,F.w,10.75,19.15,0,dressed,[...holes.filter(h=>h.b<19),...door]);
  kit.wall(F,0,F.w,19.15,71.5,0,brick,holes.filter(h=>h.t>19.2));
  kit.wall(F,0,F.w,71.5,76.2,0,brick,pairs);
  kit.wall(F,0,F.w,76.2,EAVE,0,terra,attic);
  put.forEach(f=>f());
  for(const h of pairs)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,sill:h.b>74?terra:null,hung:false,depth:.5,sillOut:.04,blinds:0});
  for(const h of attic)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,sill:terra,depth:.5,lights:1,hung:false,blinds:0});
  if(light)return;
  // Raised panels between the attic windows.
  const ends=[0,...attic.flatMap(h=>[h.l,h.r]),F.w];
  for(let i=0;i<ends.length;i+=2)if(ends[i+1]-ends[i]>1.5)kit.box(F,ends[i]+.22,ends[i+1]-.22,76.85,78.95,0,.07,terra);
  // Dark headers in rows, every other row shifted half a step, make the pattern over the arches and up the belt's piers.
  const stud=(s,y)=>kit.box(F,s-.24,s+.24,y-.085,y+.085,0,.045,header,{foot:false});
  const inArch=(s,y)=>columns.some(([l,r])=>{const c=(l+r)/2,R=(r-l)/2+.56;return Math.hypot(s-c,Math.max(0,y-(70.05-(r-l)/2)))<R;});
  for(let y=68.3,k=0;y<71.2;y+=.36,k++)for(let s=.4+(k%2)*.36;s<F.w-.25;s+=.72)if(!inArch(s-.24,y)&&!inArch(s+.24,y))stud(s,y);
  const inPair=x=>pairs.some(h=>x>h.l-.34&&x<h.r+.34);
  for(let y=72,k=0;y<75;y+=.36,k++)for(let s=.3+(k%2)*.36;s<F.w-.25;s+=.72)if(!inPair(s))stud(s,y);

  function arcade(G,a,b,y,d){
    // A shelf on little arches: the terra cotta panels below the topmost windows.
    kit.box(G,a,b,y,y+.1,d,d+.1,terra);
    const n=Math.max(4,Math.round((b-a)/.36)),p=(b-a)/n;
    for(let i=0;i<n;i++)kit.box(G,a+(i+.28)*p,a+(i+.72)*p,y+.1,y+.52,d,d+.07,terra,{foot:false,top:false});
    kit.sweep([along(G,a,d),along(G,b,d)],[[0,y+.5],[.1,y+.56],[.16,y+.66],[.16,y+.76],[0,y+.82]],terra);
  }

  function bay(G,l,r,first,centre){
    const deep=.92,side=.92,plan=[[l,0],[l+side,deep],[r-side,deep],[r,0]],path=plan.map(([s,d])=>along(G,s,d));
    const rows=[...(centre?[]:[[11.9,14.3]]),[16,18.6],...ROWS.map(y=>[y,y+HIGH]),[62,64.6]];
    for(let i=0;i<3;i++){
      const H=frame(path[i],path[i+1]),pier=i===1?.2:.17,wins=rows.map(([b,t])=>({l:pier,r:H.w-pier,b,t}));
      kit.wall(H,0,H.w,centre?first:first+.9,19.15,0,dressed,wins.filter(h=>h.t<19));
      kit.wall(H,0,H.w,19.15,66.4,0,terra,wins.filter(h=>h.t>19));
      for(const h of wins)kit.window(H,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,depth:.17,lights:1});
      if(!light)for(const y of [61.02,64.85])arcade(H,.08,H.w-.08,y,0);
    }
    if(!light)for(const [b,t] of rows){
      kit.sweep(path,[[0,b-.22],[.06,b-.18],[.1,b-.08],[0,b]],terra,{caps:false});
      kit.sweep(path,[[0,t+.05],[.05,t+.09],[.05,t+.22],[0,t+.26]],terra,{caps:false});
    }
    // The bands of the street fronts break round the bays as well.
    if(!light)for(const [y,h,o] of [[15.3,.3,.14],[19.05,.28,.14],[19.95,.3,.2]])
      kit.sweep(path,[[0,y],[o*.5,y+h*.12],[o*.6,y+h*.4],[o,y+h*.55],[o,y+h*.85],[0,y+h]],y<16?dressed:terra,{caps:false});
    // The moulded corbel it stands on, and its own little cornice.
    const from=centre?first-.95:first+.02,to=centre?first:first+.9;
    const shape=light?[[.1,0],[1,.8],[1,1]]:[[.1,0],[.3,.06],[.3,.2],[.62,.3],[.7,.4],[.7,.52],[.95,.68],[1.05,.78],[1.05,.92],[1,1]], steps=shape.length-1;
    const ring=k=>{const [f,t]=shape[k];return plan.map(([s,d],j)=>{
      const mid=(l+r)/2,p=along(G,mid+(s-mid)*(.84+.16*Math.min(1,f)),j===0||j===3?0:d*f);return [p[0],from+(to-from)*t,p[1]];});};
    const lowest=ring(0);kit.poly([...lowest].reverse(),dressed);
    for(let k=0;k<steps;k++){const a=ring(k),b=ring(k+1);for(let i=0;i<3;i++)kit.poly([a[i],a[i+1],b[i+1],b[i]],dressed);}
    kit.sweep(path,light?[[0,66.3],[.3,66.7],[0,66.9]]:[[0,66.3],[.07,66.34],[.07,66.44],[.2,66.52],[.28,66.62],[.28,66.76],[.2,66.84],[0,66.9]],terra,{caps:false});
    if(!light)for(let i=0;i<3;i++){const H=frame(path[i],path[i+1]);kit.dentils(H,.03,H.w-.03,66.3,66.45,.07,.2,.1,.22,terra);}
    kit.poly(path.map(p=>[p[0],66.9,p[1]]),copper);
    // Close the wall behind the narrower foot of the console.
    kit.rect(G,l,r,first,to,-.02,dressed);
  }
}

// Bands that run along both street fronts. They stop at the bays, which carry their own.
function courses({kit,S,W,light}){
  const gapsOf=(F,columns,y)=>{
    const out=[];let from=0;
    for(const [l,r,k] of columns)if(k==='o'){out.push([from,l]);from=r;}
    out.push([from,F.w]);return out.filter(([a,b])=>b-a>.2).map(q=>[...q,y]);
  };
  const band=(F,columns,y,h,out,m,skip=null)=>{
    for(const [a,b] of gapsOf(F,columns,y)){
      const parts=skip&&a<skip[1]&&b>skip[0]?[[a,Math.min(b,skip[0])],[Math.max(a,skip[1]),b]]:[[a,b]];
      for(const [p,q] of parts)if(q-p>.05)
        kit.sweep([along(F,p),along(F,q)],light?[[0,y],[out,y+h*.5],[0,y+h]]:[[0,y],[out*.5,y+h*.12],[out*.6,y+h*.4],[out,y+h*.55],[out,y+h*.85],[0,y+h]],m);
    }
  };
  const gate=[DOOR-7.05,DOOR+7.05];
  for(const [F,c,skip] of [[S,southColumns,null],[W,westColumns,gate]]){
    if(!light){
      band(F,c,15.3,.3,.14,dressed);band(F,c,19.05,.28,.14,terra);band(F,c,19.95,.3,.2,terra);
    }
    // Below the bays nothing interrupts the two courses of the shop floors.
    const spans=skip?[[0,skip[0]],[skip[1],F.w]]:[[0,F.w]];
    for(const [a,b] of spans){
      kit.sweep([along(F,a),along(F,b)],light?[[0,5.35],[.16,5.6],[0,6.2]]:[[0,5.35],[.06,5.4],[.06,5.9],[.14,5.96],[.2,6.06],[.2,6.16],[0,6.24]],dressed);
      if(!light)kit.sweep([along(F,a),along(F,b)],[[0,0],[.14,0],[.14,.5],[0,.58]],dressedDark);
    }
  }
  // String course over the arches and the dentilled cornice, round the corner.
  const both=[along(W,0),along(W,W.w),along(S,S.w)];
  kit.sweep(both,light?[[0,71.3],[.2,71.5],[0,71.7]]:[[0,71.3],[.08,71.34],[.2,71.48],[.2,71.6],[0,71.7]],terra);
  kit.sweep(both,light?[[0,75.25],[.7,75.9],[.7,76.15],[0,76.3]]:[[0,75.2],[.06,75.24],[.06,75.5],[.26,75.54],[.3,75.66],[.58,75.78],[.66,75.88],[.66,76.06],[.72,76.12],[.72,76.2],[0,76.34]],terra);
  for(const F of [S,W])kit.dentils(F,.05,F.w-.05,75.28,75.52,.06,.28,.2,.4,terra);
  kit.sweep([along(W,15.2),along(W,36.6)],[[0,EAVE-.35],[.16,EAVE-.25],[.22,EAVE-.08],[.22,EAVE+.12],[0,EAVE+.2]],copper);
  kit.sweep([along(S,0),along(S,S.w)],[[0,EAVE-.35],[.16,EAVE-.25],[.22,EAVE-.08],[.22,EAVE+.12],[0,EAVE+.2]],copper);
  if(light)return;
  // A round shaft runs up the street corner from the pavement, and carries a lantern: a slim stem, a glass bowl and a broad flat cap.
  const q=along(S,.16,-.16);
  kit.turned(q,[[.5,0],[.5,.5],[.42,.62],[.36,.8],[.36,5.3],[.46,5.4],[.46,6.1],[.36,6.24],[.36,9.7],[.48,9.9],[.52,10.15],[.3,10.35]],dressed,{segments:20});
  kit.turned(q,[[.3,10.35],[.34,10.5],[.17,10.7],[.14,12.1],[.3,12.25],[.36,12.4]],bronze,{segments:16});
  kit.turned(q,[[.36,12.4],[.58,12.75],[.7,13.2],[.72,13.75]],finish('#5d6462'),{segments:24});
  for(let i=0;i<6;i++){const t=Math.PI*i/3+.3;kit.turned([q[0]+.69*Math.cos(t),q[1]+.69*Math.sin(t)],[[.045,12.95],[.045,13.8]],bronze,{segments:5,cap:false});}
  kit.turned(q,[[.72,13.72],[1.02,13.78],[1.06,13.9],[1.06,14.16],[.98,14.26],[.3,14.4],[.02,14.42]],bronze,{segments:24});
}

// The granite arch, over twelve metres high, with its carved rings and the frieze of emblems.
function entrance({kit,W,foot,light}){
  const doors=finish('#332a20','metal');
  const c=DOOR,F=W,l=c-7.05,r=c+7.05,top=13.5,d=.06;
  // The frame round the arch stands a hand's breadth out from the wall.
  const arch={l:c-WIDE,r:c+WIDE,b:foot,t:SPRING+WIDE,through:true};
  kit.wall(F,l,r,foot,top,d,granite,[arch],[.02]);
  for(const s of [l,r])kit.face(F,s===l?[[l,foot,0],[l,foot,d],[l,top,d],[l,top,0]]:[[r,foot,d],[r,foot,0],[r,top,0],[r,top,d]],granite);
  kit.face(F,[[l,top,d],[r,top,d],[r,top,0],[l,top,0]],dressed);
  const n=light?10:36, deep=1.2;
  const at=(t,R,o)=>[c-R*Math.cos(t),SPRING+R*Math.sin(t),o];
  for(let i=0;i<n;i++){
    const a=Math.PI*i/n,b=Math.PI*(i+1)/n,A=at(a,WIDE,d),B=at(b,WIDE,d);
    kit.face(F,[A,B,[B[0],arch.t,d],[A[0],arch.t,d]],granite);
    kit.face(F,[A,[A[0],A[1],-deep],[B[0],B[1],-deep],B],dressedDark);
  }
  kit.face(F,[[arch.l,foot,d],[arch.l,foot,-deep],[arch.l,SPRING,-deep],[arch.l,SPRING,d]],dressedDark);
  kit.face(F,[[arch.r,foot,-deep],[arch.r,foot,d],[arch.r,SPRING,d],[arch.r,SPRING,-deep]],dressedDark);
  kit.face(F,[[arch.l,.03,d+.02],[arch.r,.03,d+.02],[arch.r,.03,-deep],[arch.l,.03,-deep]],dressedDark);
  // Five pairs of bronze doors doors under lights, a carved rail and the glazed fan.
  const z=-deep,w=WIDE*2/5,rail=4.35;
  for(let i=0;i<5;i++){
    const a=c-WIDE+i*w;
    kit.sashes(F,a,a+w,foot,2.55,z,{sash:doors,lights:2,hung:false,bar:.16,mullion:.12,blinds:0});
    kit.sashes(F,a,a+w,2.55,rail,z,{sash:doors,lights:1,hung:false,bar:.08,blinds:0});
  }
  kit.box(F,arch.l,arch.r,rail,rail+.62,z,z+.22,doors,{ends:false});
  kit.dentils(F,arch.l,arch.r,rail+.12,rail+.46,z+.22,z+.28,.09,.2,doors);
  kit.sashes(F,arch.l,arch.r,rail+.62,SPRING,z,{sash:doors,lights:5,hung:false,bar:.06,blinds:0});
  const fan=[];for(let i=0;i<=n;i++)fan.push(at(Math.PI*i/n,WIDE,z));
  kit.face(F,fan.reverse(),finish('#1b1f20'));
  if(!light){
    kit.archRing(F,c,SPRING,2.35,2.35,z+.01,doors,{width:.16,out:.12,steps:28});
    for(const a of [.25,.5,.75]){const t=Math.PI*a;kit.face(F,[[c-Math.cos(t)*2.5-.05,SPRING+Math.sin(t)*2.5,z+.03],[c-Math.cos(t)*2.5+.05,SPRING+Math.sin(t)*2.5,z+.03],[c-Math.cos(t)*WIDE+.05,SPRING+Math.sin(t)*WIDE*.98,z+.03],[c-Math.cos(t)*WIDE-.05,SPRING+Math.sin(t)*WIDE*.98,z+.03]],doors);}
  }
  // Rings: a plain inner order, two bands of foliage, a fluted band and a beaded edge.
  kit.archRing(F,c,SPRING,WIDE,WIDE,d,light?dressed:[dressed,dressed,terraDark,dressed,dressed,dressed,dressed,dressed,dressed,dressed,dressed,dressed,dressed],{steps:n,rows:light?[[0,0],[0,.25],[2.45,.45],[2.45,0]]:
    [[0,0],[0,.1],[.5,.12],[.56,.2],[.62,.2],[1.18,.2],[1.24,.3],[1.34,.3],[1.4,.24],[2.1,.24],[2.16,.38],[2.3,.42],[2.45,.36],[2.45,0]]});
  if(light)return;
  // Carving: leaves along the foliage bands, reeds across the fluted one, beads at the edge.
  const radial=(t,R0,R1,o0,o1,half)=>{
    const u=[-Math.cos(t),Math.sin(t)],v=[Math.sin(t),Math.cos(t)];
    const p=(R,q,o)=>[c+u[0]*R+v[0]*q,SPRING+u[1]*R+v[1]*q,d+o];
    const m=(R0+R1)/2,tip=p(m,0,o1),e=[p(R0,0,o0),p(m,half,o0),p(R1,0,o0),p(m,-half,o0)];
    for(let i=0;i<4;i++)kit.face(F,[e[(i+1)%4],e[i],tip],dressed);
  };
  for(let i=0;i<64;i++){
    const t=Math.PI*(i+.5)/64;
    radial(t,WIDE+.08,WIDE+.46,.11,.2,.1);radial(t,WIDE+.66,WIDE+1.16,.195,.3,.13);
  }
  for(let i=0;i<110;i++)radial(Math.PI*(i+.5)/110,WIDE+1.46,WIDE+2.06,.235,.33,.05);
  for(let i=0;i<150;i++)radial(Math.PI*(i+.5)/150,WIDE+2.2,WIDE+2.36,.38,.47,.05);
  // Caps of the two piers, with their bands of crosses.
  for(const q of [-1,1]){
    const a=q<0?c-7.05:c+WIDE-.02,b=q<0?c-WIDE+.02:c+7.05;
    kit.sweep([along(F,a,d),along(F,b,d)],[[0,4.15],[.08,4.2],[.08,4.3],[.03,4.36],[.03,5.1],[.16,5.2],[.2,5.3],[.2,5.4],[0,5.46]],dressed);
    for(let i=0;i<3;i++){
      const s=a+(i+.5)*(b-a)/3,o=d+.03;
      const at2=(p,y,e)=>[s+p,4.73+y,o+e];
      for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]])kit.face(F,[at2(0,0,.09),at2(x*.3-y*.16,y*.3+x*.16,0),at2(x*.3+y*.16,y*.3-x*.16,0)].reverse(),dressed);
    }
  }
  // The band of foliage beside the crown, and four small arches on either side with emblems.
  const ringAt=s=>{const x=Math.abs(s-c),R=WIDE+2.47;return x<R?SPRING+Math.sqrt(R*R-x*x):0;};
  for(const q of [-1,1]){
    const edge=c+q*6.95, in1=c+q*(Math.sqrt((WIDE+2.5)**2-(10.55-SPRING)**2)+.05);
    const a=Math.min(edge,in1),b=Math.max(edge,in1);
    kit.sweep([along(F,a,d),along(F,b,d)],[[0,10.35],[.1,10.42],[.1,10.52],[.03,10.56],[.03,11.16],[.1,11.2],[.16,11.3],[.16,11.4],[0,11.46]],dressed);
    for(let s=a+.15;s<b-.1;s+=.3)for(const y of [10.72,11]){const e=(Math.round((s-a)/.3)%2)*.07;kit.turned(along(F,s,d+.02),[[.09,y-.06+e],[.05,y+.05+e]],dressed,{segments:6});}
    for(let i=0;i<4;i++){
      const s=c+q*(6.35-i*1.34), R=.44, base=Math.max(11.46,ringAt(s-q*.5));
      if(base>12.5)continue;
      kit.archRing(F,s,12.55,R,R,d,dressed,{width:.2,out:.13,steps:12});
      for(const e of [-1,1])kit.turned(along(F,s+e*.56,d),[[.08,Math.max(11.46,ringAt(s+e*.56))],[.07,12.3],[.13,12.42],[.13,12.55]],dressed,{segments:8});
      // The emblem: a raised lozenge within a small shield.
      kit.box(F,s-.18,s+.18,Math.max(base+.15,11.8),12.45,d,d+.05,dressed);
    }
    const s=c+q*6.95;
    kit.box(F,s-.16,s+.16,10.35,13.3,d,d+.16,dressed);
  }
  kit.sweep([along(F,l,d),along(F,r,d)],[[0,13.22],[.1,13.26],[.22,13.38],[.22,13.46],[0,13.52]],dressed);
}

// The two sides away from the streets: plain brick with rows of single windows.
function rears({kit,E,N,foot,light}){
  for(const F of [E,N]){
    const holes=[],n=Math.round(F.w/4.3);
    if(!light)for(const y of [...ROWS,62,66.2])for(let i=0;i<n;i++){const s=(i+.5)*F.w/n;holes.push({l:s-.7,r:s+.7,b:y,t:y+2.2});}
    kit.wall(F,0,F.w,foot,EAVE,0,rear,holes);
    for(const h of holes)kit.pane(F,h.l,h.r,h.b,h.t,-.0);
  }
}

// Two gabled wings along Randolph and the court side, and a lower slope between them.
function roof({kit,S,E,W,light}){
  const gables=[[0,RUN*2,RUN],[W.w-RUN*2,W.w,W.w-RUN]];
  const width=S.w;
  const at=(s,x,y)=>{const p=along(W,s,-x);return [p[0],y,p[1]];}; // s south along State, x east
  for(const [a,b,m] of gables){
    for(const [F,flip] of [[W,false],[E,true]]){
      const q=flip?[E.w-b,E.w-a,E.w-m]:[a,b,m];
      const plain=flip;
      const face=plain?rear:terra;
            if(plain||light){kit.face(F,[[q[0],EAVE,0],[q[1],EAVE,0],[q[2],APEX,0]],face);}
      else{
        // Dark patterned panels behind a light frame: a rail at the eaves, another half-way up,
        // three mullions, and a round window under the point.
        const SL=(APEX-EAVE)/RUN, m0=q[2], foot1=EAVE-.4, half=(top,y)=>(top-y)/SL;
        kit.face(F,[[q[0],EAVE,0],[q[1],EAVE,0],[q[2],APEX,0]],glazed);
        const prism=(pts,d1,m)=>{kit.face(F,pts.map(([x,y])=>[x,y,d1]),m);
          pts.forEach((p,i)=>{const n=pts[(i+1)%pts.length];kit.face(F,[[...p,0],[...n,0],[...n,d1],[...p,d1]],m);});};
        for(const k of [-1,1]){
          const band=[[m0+k*half(86.8,EAVE),EAVE],[m0+k*half(88.7,EAVE),EAVE],[m0,88.7],[m0,86.8]];
          prism(k>0?band:band.reverse(),.3,pale);
          // Bosses up the light band.
          for(let y=EAVE+.5;y<87;y+=.72)kit.turned(along(F,m0+k*half(87.75,y),.3),[[.02,y-.17],[.14,y-.08],[.14,y+.08],[.02,y+.17]],header,{segments:8});
          // Knobs along the dark band outside it.
          for(let y=EAVE+.9;y<90.4;y+=.62)kit.turned(along(F,m0+k*half(90.55,y),.42),[[.02,y-.15],[.13,y-.06],[.13,y+.06],[.02,y+.15]],terra,{segments:7});
        }
        const mid=83.3,wide=half(86.8,mid)+.12;
        kit.box(F,q[0]+.6,q[1]-.6,EAVE-.1,EAVE+.16,0,.36,pale);
        kit.box(F,m0-wide,m0+wide,mid-.13,mid+.13,0,.26,pale);
        for(const x of [-2.2,0,2.2]){const t=Math.min(mid-.13,86.8-Math.abs(x)*SL);kit.box(F,m0+x-.2,m0+x+.2,EAVE+.16,t,0,.24,pale,{top:false});}
        // A cartouche in each panel, and the round window.
        for(const x of [-1.1,1.1]){const y=81.7;kit.turned(along(F,m0+x,.0),[[.04,y-1.15],[.3,y-.75],[.16,y-.35],[.36,y],[.16,y+.35],[.28,y+.75],[.04,y+1.15]],terraDark,{segments:8});}
        for(const k of [1,-1]){const a=[];for(let i=0;i<=12;i++)a.push([m0+.72*Math.cos(Math.PI*i/12),84.75+k*.72*Math.sin(Math.PI*i/12),.06]);kit.face(F,k>0?a:a.reverse(),finish('#14171a'));}
        for(let i=0;i<24;i++){const P=(t,R,d)=>[m0+R*Math.cos(t),84.75+R*Math.sin(t),d],a=Math.PI*i/12,b=Math.PI*(i+1)/12;
          kit.face(F,[P(a,.72,.14),P(a,.92,.14),P(b,.92,.14),P(b,.72,.14)],terraDark);kit.face(F,[P(a,.92,.14),P(a,.92,0),P(b,.92,0),P(b,.92,.14)],terraDark);}
      }
      // Its back shows above the roof behind.
      kit.face(F,[[q[1],EAVE,-.4],[q[0],EAVE,-.4],[q[2],APEX,-.4]],face);
      // A broad dark coping, straight to the point, with a scrolled stop at each foot.
      const slope=(APEX-EAVE)/RUN,skin=plain?rear:crest;
      const strip=(t0,t1,d0,d1,m)=>{for(const k of [-1,1]){
        const reach=t=>q[2]+k*(t-EAVE)/slope, pts=[[reach(t0),EAVE],[reach(t1),EAVE],[q[2],t1],[q[2],t0]];
        if(k<0)pts.reverse();
        kit.face(F,pts.map(([x,y])=>[x,y,d1]),m);
        if(d0<0)kit.face(F,[...pts].reverse().map(([x,y])=>[x,y,d0]),m);
        pts.forEach((p,i)=>{const n=pts[(i+1)%4];if(Math.abs(p[0]-q[2])+Math.abs(n[0]-q[2])>.01)kit.face(F,[[...p,d0],[...n,d0],[...n,d1],[...p,d1]],m);});
      }};
      strip(plain?APEX-1.8:88.7,APEX+.22,-.42,.42,skin);
      // A light roll along either edge.
      if(!light&&!plain){strip(88.78,89.06,.42,.5,pale);strip(APEX-.1,APEX+.16,.42,.5,terra);}
      if(!light&&!plain)for(const [x,k] of [[q[0],-1],[q[1],1]]){
        const w=[[x-k*1.15,EAVE-.35],[x+k*.2,EAVE-.35],[x+k*.34,EAVE+.1],[x+k*.34,EAVE+.5],[x+k*.16,EAVE+.78],[x-k*.15,EAVE+.72],[x-k*.5,EAVE+.5]];
        const pts=k>0?w:[...w].reverse();
        for(const [d,rev] of [[.5,false],[-.42,true]])kit.face(F,(rev?[...pts].reverse():pts).map(([a,b])=>[a,b,d]),crest);
        pts.forEach((p,i)=>{const n=pts[(i+1)%pts.length];kit.face(F,[[...p,-.42],[...n,-.42],[...n,.5],[...p,.5]],crest);});
      }
    }
    // Slopes either side of the ridge.
    kit.poly([at(b,0,EAVE),at(b,width,EAVE),at(m,width,RIDGE),at(m,0,RIDGE)],slate);
    kit.poly([at(a,width,EAVE),at(a,0,EAVE),at(m,0,RIDGE),at(m,width,RIDGE)],slate);
    // A low dark curb along the ridge, begun a little behind the gable.
    const P=(x,y,z)=>at(m+x,z,y),z0=2.6,z1=width-2.6,lo=RIDGE-.9,hi=RIDGE+.55,w=.62;
    kit.poly([P(w,lo,z0),P(w,lo,z1),P(w,hi,z1),P(w,hi,z0)],copper);kit.poly([P(-w,lo,z1),P(-w,lo,z0),P(-w,hi,z0),P(-w,hi,z1)],copper);
    kit.poly([P(-w,hi,z0),P(w,hi,z0),P(w,hi,z1),P(-w,hi,z1)],copper);
    kit.poly([P(-w,lo,z0),P(w,lo,z0),P(w,hi,z0),P(-w,hi,z0)],copper);kit.poly([P(w,lo,z1),P(-w,lo,z1),P(-w,hi,z1),P(w,hi,z1)],copper);
  }
  // The middle: on State a tall slope that stands nearly upright, a flat, and the glass over the court.
  const a=RUN*2,b=W.w-RUN*2,rim=87.9,back=1.3;
  kit.poly([at(a,0,EAVE),at(b,0,EAVE),at(b,back,rim),at(a,back,rim)],slate);
  kit.poly([at(b,width,EAVE),at(a,width,EAVE),at(a,width-back,rim),at(b,width-back,rim)],slate);
  kit.poly([at(a,back,rim),at(b,back,rim),at(b,width-back,rim),at(a,width-back,rim)],copper);
  // A dark edge along the top of the slope.
  for(const [F,l] of [[W,a],[E,E.w-b]])kit.sweep([along(F,l,-back),along(F,l+b-a,-back)],light?[[-.1,rim-.7],[.2,rim-.5],[.2,rim+.3],[-.3,rim+.3]]:[[-.14,rim-.85],[.1,rim-.8],[.16,rim-.1],[.3,rim],[.3,rim+.3],[-.3,rim+.36]],copper);
  // Glass vault.
  const n=light?6:18,mid=(a+b)/2,half=5.4,spring=89.75,rise=MASONIC_ROOF-.07-spring,x0=7.2,x1=width-7.2;
  const V=(i,x)=>{const t=Math.PI*i/n;return at(mid-half*Math.cos(t),x,spring+rise*Math.sin(t));};
  const glass=finish('#a7b4b4');
  for(let i=0;i<n;i++)kit.poly([V(i,x0),V(i+1,x0),V(i+1,x1),V(i,x1)],glass);
  for(const x of [x0,x1]){const q=Array.from({length:n+1},(_,i)=>V(i,x));kit.poly(x===x0?q:q.reverse(),glass);}
  for(const [s,k] of [[mid-half,1],[mid+half,-1]]){const p=[at(s,x0,rim),at(s,x1,rim),at(s,x1,spring),at(s,x0,spring)];kit.poly(k>0?p.reverse():p,copper);}
  for(const x of [x0,x1]){const p=[at(mid-half,x,rim),at(mid+half,x,rim),at(mid+half,x,spring),at(mid-half,x,spring)];kit.poly(x===x0?p:p.reverse(),copper);}
  if(!light)for(let j=0;j<=8;j++)for(let i=0;i<n;i++){ // ribs
    const x=x0+(x1-x0)*j/8,up=v=>[v[0],v[1]+.07,v[2]];
    const w=.05,A=V(i,x-w),B=V(i+1,x-w),C=V(i+1,x+w),D=V(i,x+w);
    kit.poly([A,B,C,D].map(up),iron);
  }
  // Hooded dormers, seven over Randolph and four over State.
  const hood=(G,s,base,slope,h=1.25)=>{
    // s along the eave, set where the slope reaches `base`; the hood is a steep tent over a low window.
    const inset=(base-EAVE)/slope, half=1, F2=G;
    const P=(x,y,z)=>{const p=along(F2,s+x,-inset+z);return [p[0],y,p[1]];};
    const peak=base+4.9,far=-(peak-base)/slope-.02,out=.75;
    kit.poly([P(-half,base,0),P(half,base,0),P(half,base+h,0),P(-half,base+h,0)],copper);
    kit.poly([P(-half+.22,base+.2,.02),P(half-.22,base+.2,.02),P(half-.22,base+h-.12,.02),P(-half+.22,base+h-.12,.02)],finish('#22282b'));
    if(!light)kit.poly([P(-.05,base+.2,.04),P(.05,base+.2,.04),P(.05,base+h-.12,.04),P(-.05,base+h-.12,.04)],terra);
    const zs=-h/slope;
    kit.poly([P(half,base,0),P(half,base+h,zs),P(half,base+h,0)],copper);
    kit.poly([P(-half,base,0),P(-half,base+h,0),P(-half,base+h,zs)],copper);
    const e=half+.3,y=base+h-.28;
    const A=P(-e,y,out),B=P(e,y,out),K=P(0,peak,far*.5),T=P(0,peak,far),C=P(e,y,(y-base)/-slope-.3),D=P(-e,y,(y-base)/-slope-.3);
    kit.poly([A,B,K],hoodSlate);kit.poly([B,C,T,K],hoodSlate);kit.poly([D,A,K,T],hoodSlate);
    kit.poly([D,C,B,A],copper);
  };
  const south=(RIDGE-EAVE)/RUN, west=(rim-EAVE)/back;
  for(let i=0;i<7;i++)hood(S,2.1+i*4.5,84.3,south);
  for(const s of [21.7,25.9,30.1,34.3])hood(W,s,81.6,west,1.85);
}
