// SPDX-License-Identifier: GPL-3.0-or-later
// The Masonic Temple, State and Randolph (Burnham & Root, 1890-92). Spacing and heights are
// measured from the Reynolds photograph of 1892-93 and the published first-floor plan; the great
// entrance follows the Inland Architect's plate. The cameras and the measurements are in
// data/traces/fairgrounds/1893/landmark-views/masonic_temple.json.
import { createFacadeKit, finish, tone, frame, along } from './facade-kit-1893.js';

/** Crown of the glass over the court, which is what a line down the middle meets. */
export const MASONIC_ROOF=92;
const APEX=92.05, RIDGE=90.7, EAVE=80, RUN=7.6;

const granite=finish('#b5ae9f','stone'), dressed=finish('#bab3a5','dressed'), dressedDark=finish('#968e80','dressed');
const brick=finish('#b3aa9a','brick'), brickDark=finish('#978e7e','brick'), terra=finish('#b8b0a1','dressed'), terraDark=finish('#938a7b','dressed');
const slate=finish('#706e6a','slate'), copper=finish('#5f6059','metal'), sash=finish('#3a3027'), bronze=finish('#4a3c2c','metal');
const rear=finish('#a2967e','brick'), crest=finish('#857c6e','dressed'), iron=finish('#3f4344','metal');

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
    if(!overDoor){
      const a=l-.35,b=r+.35,R=(b-a)/2-.12,spring=9.2-R;
      low.push({l:a,r:b,b:.75,t:5.05},{l:c-R,r:c+R,b:6.35,t:9.2});
      const corner=main?i===columns.length-1:i===0;
      put.push(()=>{
        kit.window(F,a,b,.75,5.05,0,{wallFinish:dressedDark,sash:bronze,sill:dressed,lights:1,split:[.24,.52,.24],hung:false,transom:3.85,bar:.07,mullion:.14,depth:.42,blinds:0});
        kit.archedWindow(F,c-R,c+R,6.35,spring,0,{wallFinish:dressedDark,sash,ring:dressed,ringWidth:.42,ringOut:.1,depth:.55,lights:3,blinds:.2});
        if((i*5+(main?1:2))%3===0&&!corner)kit.awning(F,a+.05,b-.05,5.0,1.5,1.7,finish('#a89a78'),0);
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
      put.push(()=>kit.window(F,a,z,b,t,0,{wallFinish:b<15?dressedDark:terraDark,sash,sill:terra,lights:2,mullion:.24,depth:.34}));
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
      kit.archedWindow(F,a,z,arched.b,arched.t-Q,back,{wallFinish:brickDark,sash,lights:2,depth:.22});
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
  const attic=columns.map(([l,r])=>({l:(l+r)/2-1.12,r:(l+r)/2+1.12,b:76.5,t:79.3}));
  const door=main?[{l:DOOR-7.05,r:DOOR+7.05,b:foot,t:13.5,through:true}]:[];
  const levels=[0,...(light?[]:[.02])];
  kit.wall(F,0,F.w,foot,10.75,0,granite,[...low,...door.map(h=>({...h,t:10.75}))],levels);
  kit.wall(F,0,F.w,10.75,15.55,0,dressed,[...holes.filter(h=>h.b<15.5),...door]);
  kit.wall(F,0,F.w,15.55,71.5,0,brick,holes.filter(h=>h.t>15.6));
  kit.wall(F,0,F.w,71.5,76.2,0,brick,pairs);
  kit.wall(F,0,F.w,76.2,EAVE,0,terra,attic);
  put.forEach(f=>f());
  for(const h of pairs)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,sill:h.b>74?terra:null,hung:false,depth:.34,sillOut:.04});
  for(const h of attic)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,sill:terra,depth:.28,lights:2,mullion:.14});
  if(light)return;
  // Raised panels between the attic windows.
  const ends=[0,...columns.flatMap(([l,r])=>[(l+r)/2-1.12,(l+r)/2+1.12]),F.w];
  for(let i=0;i<ends.length;i+=2)if(ends[i+1]-ends[i]>1)kit.box(F,ends[i]+.22,ends[i+1]-.22,76.85,78.95,0,.07,terra);
  // Headers set out from the face make the pattern over the arches and up the belt's piers.
  const stud=(s,y)=>kit.box(F,s-.1,s+.1,y-.07,y+.07,0,.05,terraDark,{foot:false});
  const inArch=(s,y)=>columns.some(([l,r])=>{const c=(l+r)/2,R=(r-l)/2+.56;return Math.hypot(s-c,Math.max(0,y-(70.05-(r-l)/2)))<R;});
  for(let y=68.5,k=0;y<71.2;y+=.34,k++)for(let s=.35+(k%2)*.24;s<F.w-.2;s+=.48)if(!inArch(s,y))stud(s,y);
  const inPair=x=>pairs.some(h=>x>h.l-.16&&x<h.r+.16);
  for(let y=72,k=0;y<75;y+=.34,k++)for(let s=.25+(k%2)*.24;s<F.w-.15;s+=.48)if(!inPair(s))stud(s,y);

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
      if(centre)kit.wall(H,0,H.w,first,15.55,0,dressed);
      else kit.wall(H,0,H.w,first+.9,15.55,0,dressed,wins.filter(h=>h.t<15));
      kit.wall(H,0,H.w,15.55,66.4,0,terra,wins.filter(h=>h.t>15));
      for(const h of wins)kit.window(H,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,depth:.17,lights:1});
      if(!light)for(const y of [61.02,64.85])arcade(H,.08,H.w-.08,y,0);
    }
    if(!light)for(const [b,t] of rows){
      kit.sweep(path,[[0,b-.22],[.06,b-.18],[.1,b-.08],[0,b]],terra,{caps:false});
      kit.sweep(path,[[0,t+.05],[.05,t+.09],[.05,t+.22],[0,t+.26]],terra,{caps:false});
    }
    // The console it stands on, and its own little cornice.
    const steps=light?2:7,from=centre?13.45:first-.25,to=centre?first:first+.9;
    const ring=k=>{const t=k/steps*Math.PI/2,f=.25+.75*Math.sin(t);return plan.map(([s,d],j)=>{
      const mid=(l+r)/2, x=mid+(s-mid)*(.62+.38*Math.sin(t));const p=along(G,x,j===0||j===3?0:d*f);return [p[0],from+(to-from)*(1-Math.cos(t)),p[1]];});};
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
  // The corbelled shaft on the street corner at the third floor.
  const q=along(S,.05,.05);
  kit.turned(q,[[.05,10.1],[.2,10.3],[.24,10.5],[.15,10.7],[.13,10.9],[.13,13],[.2,13.1],[.22,13.3],[.4,13.6],[.48,13.8],[.48,14.5],[.55,14.58],[.55,14.72],[.3,14.95],[.03,15.3]],bronze,{segments:24});
}

// The granite arch, over twelve metres high, with its carved rings and the frieze of emblems.
function entrance({kit,W,foot,light}){
  const c=DOOR,F=W,l=c-7.05,r=c+7.05,top=13.5,d=.12;
  // The frame round the arch stands a hand's breadth out from the wall.
  const arch={l:c-WIDE,r:c+WIDE,b:foot,t:SPRING+WIDE,through:true};
  kit.wall(F,l,r,foot,top,d,granite,[arch],[.02]);
  for(const s of [l,r])kit.face(F,s===l?[[l,foot,0],[l,foot,d],[l,top,d],[l,top,0]]:[[r,foot,d],[r,foot,0],[r,top,0],[r,top,d]],granite);
  kit.face(F,[[l,top,d],[r,top,d],[r,top,0],[l,top,0]],dressed);
  const n=light?10:36, deep=3.1;
  const at=(t,R,o)=>[c-R*Math.cos(t),SPRING+R*Math.sin(t),o];
  for(let i=0;i<n;i++){
    const a=Math.PI*i/n,b=Math.PI*(i+1)/n,A=at(a,WIDE,d),B=at(b,WIDE,d);
    kit.face(F,[A,B,[B[0],arch.t,d],[A[0],arch.t,d]],granite);
    kit.face(F,[A,[A[0],A[1],-deep],[B[0],B[1],-deep],B],dressedDark);
  }
  kit.face(F,[[arch.l,foot,d],[arch.l,foot,-deep],[arch.l,SPRING,-deep],[arch.l,SPRING,d]],granite);
  kit.face(F,[[arch.r,foot,-deep],[arch.r,foot,d],[arch.r,SPRING,d],[arch.r,SPRING,-deep]],granite);
  kit.face(F,[[arch.l,.03,d+.02],[arch.r,.03,d+.02],[arch.r,.03,-deep],[arch.l,.03,-deep]],dressed);
  // Five pairs of bronze doors under lights, a carved rail and the glazed fan.
  const z=-deep,w=WIDE*2/5,rail=4.35;
  for(let i=0;i<5;i++){
    const a=c-WIDE+i*w;
    kit.sashes(F,a,a+w,foot,2.55,z,{sash:bronze,lights:2,hung:false,bar:.16,mullion:.12,blinds:0});
    kit.sashes(F,a,a+w,2.55,rail,z,{sash:bronze,lights:1,hung:false,bar:.08,blinds:0});
  }
  kit.box(F,arch.l,arch.r,rail,rail+.62,z,z+.22,bronze,{ends:false});
  kit.dentils(F,arch.l,arch.r,rail+.12,rail+.46,z+.22,z+.28,.09,.2,bronze);
  kit.sashes(F,arch.l,arch.r,rail+.62,SPRING,z,{sash:bronze,lights:5,hung:false,bar:.06,blinds:0});
  const fan=[];for(let i=0;i<=n;i++)fan.push(at(Math.PI*i/n,WIDE,z));
  kit.face(F,fan.reverse(),finish('#1b1f20'));
  if(!light){
    kit.archRing(F,c,SPRING,2.35,2.35,z+.01,bronze,{width:.16,out:.12,steps:28});
    for(const a of [.25,.5,.75]){const t=Math.PI*a;kit.face(F,[[c-Math.cos(t)*2.5-.05,SPRING+Math.sin(t)*2.5,z+.03],[c-Math.cos(t)*2.5+.05,SPRING+Math.sin(t)*2.5,z+.03],[c-Math.cos(t)*WIDE+.05,SPRING+Math.sin(t)*WIDE*.98,z+.03],[c-Math.cos(t)*WIDE-.05,SPRING+Math.sin(t)*WIDE*.98,z+.03]],bronze);}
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
      const line=y=>1-(y-EAVE)/(APEX-EAVE), L=y=>q[2]-RUN*line(y), R=y=>q[2]+RUN*line(y);
      if(plain||light){kit.face(F,[[q[0],EAVE,0],[q[1],EAVE,0],[q[2],APEX,0]],face);}
      else{
        // The gable is a screen of mullions: three tall lights in the middle, shorter ones beside.
        const holes=[],y0=EAVE+.35;
        const rows=[y0,y0+2.5,y0+4.9,y0+7.1,y0+8.9];
        for(let i=0;i<4;i++){
          const b0=rows[i]+.12,t0=rows[i+1]-.12,half=RUN*line(t0)-1.2,k=Math.floor((half+.02)/1.28);
          for(let j=-k;j<k;j++)holes.push({l:q[2]+j*1.28+.13,r:q[2]+(j+1)*1.28-.13,b:b0,t:t0});
        }
        kit.wall(F,L,R,EAVE,APEX,0,terra,holes,rows);
        for(const h of holes)kit.window(F,h.l,h.r,h.b,h.t,0,{wallFinish:terraDark,sash,hung:false,depth:.3,blinds:.15});
        kit.archRing(F,q[2],89.1,.4,.4,0,terra,{width:.24,out:.16,steps:14});
        for(let i=1;i<4;i++)kit.box(F,q[2]-RUN*line(rows[i])+1,q[2]+RUN*line(rows[i])-1,rows[i]-.09,rows[i]+.09,0,.1,terra);
      }
      // Its back shows above the roof behind.
      kit.face(F,[[q[1],EAVE,-.4],[q[0],EAVE,-.4],[q[2],APEX,-.4]],face);
      // A raised coping with crockets, and ball finials at the foot and the point.
      const C=(s0,y0,s1,y1)=>{
        const l=Math.hypot(s1-s0,y1-y0),u=[(s1-s0)/l,(y1-y0)/l],v=[-u[1],u[0]];
        const p=(t,h,d)=>[s0+u[0]*t+v[0]*h,y0+u[1]*t+v[1]*h,d];
        const h0=-.95,h1=.3,d1=.42,d0=-.42,face=plain?rear:crest;
        kit.face(F,[p(0,h0,d1),p(l,h0,d1),p(l,h1,d1),p(0,h1,d1)],face);
        kit.face(F,[p(0,h1,d1),p(l,h1,d1),p(l,h1,d0),p(0,h1,d0)],face);
        kit.face(F,[p(0,h0,0),p(l,h0,0),p(l,h0,d1),p(0,h0,d1)],face);
        kit.face(F,[p(l,h1,d0),p(l,h0,d0),p(0,h0,d0),p(0,h1,d0)],face);
        kit.face(F,[p(0,h0,d0),p(0,h0,d1),p(0,h1,d1),p(0,h1,d0)],face);
        kit.face(F,[p(l,h0,d1),p(l,h0,d0),p(l,h1,d0),p(l,h1,d1)],face);
        if(!light&&!plain){
          for(let t=.7;t<l-.5;t+=1.05){const c=p(t,h1,-.02),o=along(F,c[0],c[2]);kit.turned(o,[[.2,c[1]-.15],[.33,c[1]+.1],[.24,c[1]+.3],[.3,c[1]+.44],[.03,c[1]+.68]],crest,{segments:9});}
          // A roll along either edge of the band, and a row of bosses between.
          for(const [a,b] of [[h0,h0+.14],[h1-.16,h1-.02]]){kit.face(F,[p(0,a,d1+.07),p(l,a,d1+.07),p(l,b,d1+.07),p(0,b,d1+.07)],terra);
            kit.face(F,[p(0,a,d1),p(l,a,d1),p(l,a,d1+.07),p(0,a,d1+.07)],terra);kit.face(F,[p(0,b,d1+.07),p(l,b,d1+.07),p(l,b,d1),p(0,b,d1)],terra);}
          for(let t=.5;t<l-.3;t+=.52){const c=p(t,-.33,d1),o=along(F,c[0],c[2]);kit.turned(o,[[.02,c[1]-.19],[.15,c[1]-.1],[.19,c[1]+.02],[.12,c[1]+.14],[.02,c[1]+.2]],terra,{segments:8});}
        }
      };
      C(q[0],EAVE,q[2],APEX);C(q[2],APEX,q[1],EAVE);
      if(!light)for(const [s,y,k] of [[q[2],APEX+.1,1.15],[q[0]+.1,EAVE+.1,.9],[q[1]-.1,EAVE+.1,.9]]){
        const o=along(F,s,-.05);kit.turned(o,[[.26*k,y-.25],[.3*k,y],[.18*k,y+.2*k],[.32*k,y+.55*k],[.2*k,y+.9*k],[.02,y+1.15*k]],terra,{segments:12});
      }
    }
    // Slopes either side of the ridge.
    kit.poly([at(b,0,EAVE),at(b,width,EAVE),at(m,width,RIDGE),at(m,0,RIDGE)],slate);
    kit.poly([at(a,width,EAVE),at(a,0,EAVE),at(m,0,RIDGE),at(m,width,RIDGE)],slate);
    if(!light)kit.sweep([along(W,m+.12,-.3),along(W,m+.12,-width+.3)].reverse(),[[0,RIDGE-.12],[.12,RIDGE-.06],[.12,RIDGE+.2],[-.36,RIDGE+.2],[-.36,RIDGE-.06],[-.24,RIDGE-.12]],copper);
  }
  // The middle: a steep slope on State, a flat, and the glass over the court.
  const a=RUN*2,b=W.w-RUN*2,rim=89.2,back=6.2;
  kit.poly([at(a,0,EAVE),at(b,0,EAVE),at(b,back,rim),at(a,back,rim)],slate);
  kit.poly([at(b,width,EAVE),at(a,width,EAVE),at(a,width-back,rim),at(b,width-back,rim)],slate);
  kit.poly([at(a,back,rim),at(b,back,rim),at(b,width-back,rim),at(a,width-back,rim)],copper);
  // Glass vault.
  const n=light?6:18,mid=(a+b)/2,half=5.4,spring=rim+.55,rise=MASONIC_ROOF-.07-spring,x0=back+1,x1=width-back-1;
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
  // Hooded dormers, seven over Randolph and five over State, and five toward the court side.
  const hood=(G,s,base,slope)=>{
    // s along the eave, set where the slope reaches `base`; the hood is a steep tent over a low window.
    const inset=(base-EAVE)/slope, half=1.05, F2=G;
    const P=(x,y,z)=>{const p=along(F2,s+x,-inset+z);return [p[0],y,p[1]];};
    const h=1.35,peak=base+4.3,far=-(peak-base)/slope-.02,out=1.0;
    kit.poly([P(-half,base,0),P(half,base,0),P(half,base+h,0),P(-half,base+h,0)],copper);
    kit.poly([P(-half+.22,base+.2,.02),P(half-.22,base+.2,.02),P(half-.22,base+h-.12,.02),P(-half+.22,base+h-.12,.02)],finish('#22282b'));
    if(!light)kit.poly([P(-.05,base+.2,.04),P(.05,base+.2,.04),P(.05,base+h-.12,.04),P(-.05,base+h-.12,.04)],terra);
    const zs=-h/slope;
    kit.poly([P(half,base,0),P(half,base+h,zs),P(half,base+h,0)],copper);
    kit.poly([P(-half,base,0),P(-half,base+h,0),P(-half,base+h,zs)],copper);
    const e=half+.3,y=base+h-.28;
    const A=P(-e,y,out),B=P(e,y,out),K=P(0,peak,-.75),T=P(0,peak,far),C=P(e,y,(y-base)/-slope-.3),D=P(-e,y,(y-base)/-slope-.3);
    kit.poly([A,B,K],slate);kit.poly([B,C,T,K],slate);kit.poly([D,A,K,T],slate);
    kit.poly([D,C,B,A],copper);
  };
  const south=(RIDGE-EAVE)/RUN, west=(rim-EAVE)/back;
  for(let i=0;i<7;i++)hood(S,2.1+i*4.5,83.9,south);
  for(let i=0;i<5;i++)hood(W,a+(i+.5)*(b-a)/5,83.6,west);
}
